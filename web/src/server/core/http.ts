import { AppError, badRequest, forbidden, problem, unauthorized } from './errors';
import type { Role } from './models';

/** Usuario autenticado (claims del JWT). */
export interface Principal {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export class Ctx {
  readonly url: URL;
  user?: Principal;
  private bodyCache?: Promise<unknown>;

  constructor(
    readonly req: Request,
    readonly params: Record<string, string>,
  ) {
    this.url = new URL(req.url);
  }

  get query(): URLSearchParams {
    return this.url.searchParams;
  }

  /** IP del cliente para el límite de intentos (detrás del balanceador de Google llega en X-Forwarded-For). */
  get ip(): string {
    const xff = this.req.headers.get('x-forwarded-for');
    return xff?.split(',')[0]?.trim() || 'anon';
  }

  /** Origen público (para enlaces en correos) cuando WEB_URL no está definido. */
  get origin(): string {
    const host = this.req.headers.get('x-forwarded-host') ?? this.req.headers.get('host');
    const proto = this.req.headers.get('x-forwarded-proto') ?? this.url.protocol.replace(':', '');
    return host ? `${proto}://${host}` : this.url.origin;
  }

  /** Cuerpo JSON como objeto (vacío si no hay cuerpo). */
  json(): Promise<Record<string, unknown>> {
    this.bodyCache ??= this.req.text().then((text) => {
      if (!text.trim()) return {};
      try {
        const value: unknown = JSON.parse(text);
        if (value && typeof value === 'object' && !Array.isArray(value)) return value;
      } catch {
        /* cae abajo */
      }
      throw badRequest('Solicitud inválida.');
    });
    return this.bodyCache as Promise<Record<string, unknown>>;
  }

  form(): Promise<FormData> {
    return this.req.formData().catch(() => {
      throw badRequest('Solicitud inválida.');
    });
  }

  /** Usuario autenticado; lanza 401 si no hay sesión. */
  get me(): Principal {
    if (!this.user) throw unauthorized();
    return this.user;
  }

  get isStaff(): boolean {
    return !!this.user && this.user.role !== 'Athlete';
  }

  get isAthlete(): boolean {
    return this.user?.role === 'Athlete';
  }

  hasRole(...roles: Role[]): boolean {
    return !!this.user && roles.includes(this.user.role);
  }

  /** El personal ve a cualquier atleta; un atleta solo a sí mismo. */
  ensureAthleteAccess(athleteId: string): void {
    if (!this.isStaff && this.me.id !== athleteId) throw forbidden('No tienes acceso a la información de este atleta.');
  }

  /** Para atletas devuelve su propio Id; para el personal exige el athleteId solicitado. */
  resolveAthleteId(requested?: string | null): string {
    if (this.isAthlete) {
      if (requested && requested !== this.me.id) throw forbidden('No tienes acceso a la información de este atleta.');
      return this.me.id;
    }
    if (!requested) throw badRequest('Debes indicar el atleta (athleteId).', 'athleteId');
    return requested;
  }
}

export type Handler = (ctx: Ctx) => unknown;
export type Method = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
/** 'anon' = sin sesión; 'user' = cualquier usuario con sesión; o una lista de roles. */
export type Access = 'anon' | 'user' | Role[];

export interface Route {
  method: Method;
  /** Ruta sin el prefijo /api/, con parámetros ":nombre". Ej: "athletes/:id/notes". */
  path: string;
  access: Access;
  handler: Handler;
  /** Límite de intentos por IP (10 por minuto), como la política "auth" de la API .NET. */
  rateLimit?: boolean;
}

export const route = (method: Method, path: string, access: Access, handler: Handler, rateLimit = false): Route => ({
  method,
  path,
  access,
  handler,
  rateLimit,
});

/** Convierte el resultado del handler en respuesta: undefined → 204, Response → tal cual, otro → JSON. */
export function toResponse(result: unknown): Response {
  if (result instanceof Response) return result;
  if (result === undefined) return new Response(null, { status: 204 });
  return Response.json(result);
}

export function errorResponse(err: unknown, path: string): Response {
  if (err instanceof AppError) return problem(err.status, err.message, err.errors);
  console.error(`Error no controlado en ${path}`, err);
  return problem(500, 'Ocurrió un error inesperado. Intenta de nuevo.');
}

// ---------- Límite de intentos (en memoria de cada instancia) ----------

const windows = new Map<string, { start: number; count: number }>();

/** true si se permite; false si ya se pasó del límite en la ventana. */
export function allow(key: string, limit = 10, windowMs = 60_000): boolean {
  const now = Date.now();
  const w = windows.get(key);
  if (!w || now - w.start >= windowMs) {
    windows.set(key, { start: now, count: 1 });
    if (windows.size > 10_000) {
      for (const [k, v] of windows) if (now - v.start >= windowMs) windows.delete(k);
    }
    return true;
  }
  w.count++;
  return w.count <= limit;
}

export const tooManyRequests = () => new AppError(429, 'Demasiados intentos. Espera un minuto e intenta de nuevo.');
