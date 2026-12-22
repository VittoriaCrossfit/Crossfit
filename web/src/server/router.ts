import { forbidden, unauthorized } from './core/errors';
import { initFilesKey } from './core/files';
import { allow, Ctx, errorResponse, toResponse, tooManyRequests, type Method, type Route } from './core/http';
import { settings } from './core/settings';
import { authenticate, getJwtKey } from './core/tokens';
import { authRoutes } from './modules/auth';
import { setupRoutes } from './modules/setup';

/**
 * API del sistema sobre Firebase. Mismas rutas, cuerpos y respuestas que la API .NET (backend/),
 * para que la web y la app del celular sigan funcionando sin cambios.
 * Avance de la migración: docs/firebase-migracion.md
 */
const routes: Route[] = [...setupRoutes, ...authRoutes];

interface Compiled extends Route {
  segments: string[];
  params: number;
}

// Las rutas con menos parámetros ganan: "payments/summary" antes que "payments/:id".
const compiled: Compiled[] = routes
  .map((r) => {
    const segments = r.path.split('/');
    return { ...r, segments, params: segments.filter((s) => s.startsWith(':')).length };
  })
  .sort((a, b) => a.params - b.params);

function match(method: string, parts: string[]): { route: Compiled; params: Record<string, string> } | 'method' | null {
  let pathMatched = false;
  for (const r of compiled) {
    if (r.segments.length !== parts.length) continue;
    const params: Record<string, string> = {};
    let ok = true;
    for (let i = 0; i < parts.length; i++) {
      const seg = r.segments[i];
      if (seg.startsWith(':')) params[seg.slice(1)] = parts[i];
      else if (seg.toLowerCase() !== parts[i].toLowerCase()) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;
    pathMatched = true;
    if (r.method === method) return { route: r, params };
  }
  return pathMatched ? 'method' : null;
}

/** Solo en desarrollo: reenvía a la API .NET lo que todavía no se migra. */
async function proxyLegacy(req: Request, url: URL): Promise<Response> {
  const headers = new Headers(req.headers);
  headers.delete('host');
  const init: RequestInit & { duplex?: 'half' } = { method: req.method, headers, redirect: 'manual' };
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    init.body = req.body;
    init.duplex = 'half';
  }
  const res = await fetch(`${settings.legacyApiUrl}${url.pathname}${url.search}`, init);
  const out = new Headers(res.headers);
  out.delete('content-encoding');
  out.delete('content-length');
  return new Response(res.body, { status: res.status, headers: out });
}

export async function dispatch(req: Request, pathParts: string[]): Promise<Response> {
  const parts = pathParts.map((p) => decodeURIComponent(p));
  const path = `/api/${parts.join('/')}`;
  try {
    const found = match(req.method as Method, parts);
    if (found === null || found === 'method') {
      if (settings.legacyApiUrl) return await proxyLegacy(req, new URL(req.url));
      return Response.json(
        { status: found ? 405 : 404, title: found ? 'Método no permitido.' : 'No encontrado.' },
        { status: found ? 405 : 404 },
      );
    }

    const { route, params } = found;
    const ctx = new Ctx(req, params);
    if (route.rateLimit && !allow(`ip:${ctx.ip}`)) throw tooManyRequests();

    initFilesKey(await getJwtKey());
    ctx.user = await authenticate(req);
    if (route.access !== 'anon') {
      if (!ctx.user) throw unauthorized();
      if (Array.isArray(route.access) && !route.access.includes(ctx.user.role)) throw forbidden();
    }
    return toResponse(await route.handler(ctx));
  } catch (err) {
    return errorResponse(err, path);
  }
}
