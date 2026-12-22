import { createHash, createHmac, pbkdf2, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { badRequest } from './errors';

const pbkdf2Async = promisify(pbkdf2);

// ---------- Contraseñas: PBKDF2-SHA256, mismo formato que la API .NET ----------
// PBKDF2-SHA256$iteraciones$salBase64$hashBase64

const PREFIX = 'PBKDF2-SHA256';
const ITERATIONS = 100_000;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await pbkdf2Async(password, salt, ITERATIONS, 32, 'sha256');
  return [PREFIX, ITERATIONS, salt.toString('base64'), key.toString('base64')].join('$');
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  const iterations = Number(parts[1]);
  if (parts.length !== 4 || parts[0] !== PREFIX || !Number.isInteger(iterations) || iterations < 1) return false;
  const salt = Buffer.from(parts[2], 'base64');
  const expected = Buffer.from(parts[3], 'base64');
  if (salt.length === 0 || expected.length === 0) return false;
  const actual = await pbkdf2Async(password, salt, iterations, expected.length, 'sha256');
  return timingSafeEqual(actual, expected);
}

/** Hash de referencia para igualar el tiempo de respuesta cuando el correo no existe. */
export const DUMMY_HASH = `${PREFIX}$${ITERATIONS}$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=`;

// ---------- Tokens aleatorios ----------

/** Token aleatorio seguro, apto para URL. */
export const randomToken = (bytes = 48) => randomBytes(bytes).toString('base64url');

/** En la base solo se guarda el hash SHA-256 de los tokens. */
export const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex').toUpperCase();

/** Compara textos en tiempo constante. */
export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a, 'utf8');
  const y = Buffer.from(b, 'utf8');
  return x.length === y.length && timingSafeEqual(x, y);
}

// ---------- JWT (HS256), mismos claims que la API .NET ----------

export interface JwtClaims {
  sub: string;
  email: string;
  name: string;
  role: string;
  jti: string;
  iss: string;
  aud: string;
  iat: number;
  nbf: number;
  exp: number;
}

const b64url = (value: string | Buffer) => Buffer.from(value).toString('base64url');

export function signJwt(claims: JwtClaims, key: string): string {
  const head = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify(claims));
  const sig = createHmac('sha256', key).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}

/** Devuelve los claims si el token es válido (firma, emisor, audiencia y vigencia); si no, null. */
export function verifyJwt(token: string, key: string, issuer: string, audience: string, nowSeconds = Date.now() / 1000): JwtClaims | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [head, body, sig] = parts;
  try {
    const header = JSON.parse(Buffer.from(head, 'base64url').toString('utf8')) as { alg?: string };
    if (header.alg !== 'HS256') return null;
    const expected = createHmac('sha256', key).update(`${head}.${body}`).digest('base64url');
    if (!safeEqual(sig, expected)) return null;
    const claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as JwtClaims;
    const skew = 30;
    if (claims.iss !== issuer || claims.aud !== audience) return null;
    if (typeof claims.exp !== 'number' || claims.exp + skew < nowSeconds) return null;
    if (typeof claims.nbf === 'number' && claims.nbf - skew > nowSeconds) return null;
    if (!claims.sub || !claims.role) return null;
    return claims;
  } catch {
    return null;
  }
}

// ---------- Política de contraseñas ----------

export function validatePassword(password: unknown, field = 'password'): string {
  const p = typeof password === 'string' ? password : '';
  if (p.trim().length === 0 || p.length < 8) throw badRequest('La contraseña debe tener al menos 8 caracteres.', field);
  if (!/\p{L}/u.test(p) || !/\p{Nd}/u.test(p)) throw badRequest('La contraseña debe incluir letras y números.', field);
  if (p.length > 128) throw badRequest('La contraseña es demasiado larga.', field);
  return p;
}

/** Contraseña temporal legible (sin caracteres ambiguos). */
export function generatePassword(): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  let out = '';
  for (let i = 0; i < 10; i++) {
    const source = i % 3 === 2 ? digits : letters;
    out += source[randomInt(source.length)];
  }
  return `${out}!`;
}
