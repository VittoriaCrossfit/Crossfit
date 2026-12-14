import useSWR, { type SWRConfiguration } from 'swr';
import { API_URL } from './config';
import type { AuthResponse } from './types';

const STORAGE_KEY = 'vcf.session';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type SessionListener = (session: AuthResponse | null) => void;

let session: AuthResponse | null = null;
let loaded = false;
let refreshing: Promise<AuthResponse | null> | null = null;
const listeners = new Set<SessionListener>();

export function loadSession(): AuthResponse | null {
  if (typeof window === 'undefined') return null;
  if (!loaded) {
    loaded = true;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      session = raw ? (JSON.parse(raw) as AuthResponse) : null;
    } catch {
      session = null;
    }
  }
  return session;
}

export function saveSession(next: AuthResponse | null): void {
  session = next;
  loaded = true;
  if (typeof window !== 'undefined') {
    if (next) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    else window.localStorage.removeItem(STORAGE_KEY);
  }
  listeners.forEach((listener) => listener(next));
}

export function onSessionChange(listener: SessionListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Renueva el access token con el refresh token (una sola petición aunque varias lo pidan a la vez). */
async function refreshSession(): Promise<AuthResponse | null> {
  const current = loadSession();
  if (!current?.refreshToken) return null;
  if (!refreshing) {
    refreshing = (async (): Promise<AuthResponse | null> => {
      try {
        const res = await fetch(`${API_URL}/api/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: current.refreshToken }),
        });
        if (!res.ok) {
          saveSession(null);
          return null;
        }
        const next = (await res.json()) as AuthResponse;
        saveSession(next);
        return next;
      } catch {
        return null;
      } finally {
        refreshing = null;
      }
    })();
  }
  return refreshing;
}

async function readError(res: Response): Promise<string> {
  if (res.status === 429) return 'Demasiados intentos. Espera un minuto e intenta de nuevo.';
  try {
    const data = (await res.json()) as { title?: string; detail?: string; errors?: Record<string, string[]> };
    if (data.errors) {
      const first = Object.values(data.errors)[0]?.[0];
      if (first) return first;
    }
    return data.detail ?? data.title ?? `Error ${res.status}`;
  } catch {
    if (res.status === 403) return 'No tienes permiso para realizar esta acción.';
    if (res.status === 404) return 'No encontrado.';
    return `Error ${res.status}`;
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  form?: FormData;
  /** false = no enviar token (login, recuperación de contraseña). */
  auth?: boolean;
  signal?: AbortSignal;
}

export async function api<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const useAuth = opts.auth !== false;

  const send = (token?: string): Promise<Response> => {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    let body: BodyInit | undefined;
    if (opts.form) {
      body = opts.form;
    } else if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(opts.body);
    }
    return fetch(`${API_URL}${path}`, {
      method: opts.method ?? (body !== undefined ? 'POST' : 'GET'),
      headers,
      body,
      signal: opts.signal,
    });
  };

  let current = useAuth ? loadSession() : null;
  // Renovación preventiva si el token está por vencer.
  if (current && new Date(current.expiresAt).getTime() - Date.now() < 30_000) {
    current = (await refreshSession()) ?? null;
  }

  let res: Response;
  try {
    res = await send(current?.accessToken);
  } catch {
    throw new ApiError(0, 'No se pudo conectar con el servidor. Revisa tu conexión.');
  }

  if (res.status === 401 && useAuth && current) {
    const renewed = await refreshSession();
    if (renewed) res = await send(renewed.accessToken);
    if (res.status === 401) saveSession(null);
  }

  if (!res.ok) throw new ApiError(res.status, await readError(res));
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

/** Atajos */
export const post = <T>(path: string, body?: unknown) => api<T>(path, { method: 'POST', body: body ?? {} });
export const put = <T>(path: string, body?: unknown) => api<T>(path, { method: 'PUT', body: body ?? {} });
export const del = (path: string) => api<void>(path, { method: 'DELETE' });

/** Construye un query string ignorando valores vacíos. */
export function qs(params: Record<string, string | number | boolean | null | undefined>): string {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return parts.length ? `?${parts.join('&')}` : '';
}

/** Lectura con caché (SWR). Pasa null para no consultar todavía. */
export function useApi<T>(path: string | null, config?: SWRConfiguration<T, ApiError>) {
  return useSWR<T, ApiError>(path, (p: string) => api<T>(p), { revalidateOnFocus: false, ...config });
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return 'Ocurrió un error inesperado.';
}
