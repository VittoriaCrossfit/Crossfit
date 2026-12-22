import { badRequest } from './errors';

/**
 * Lectura y validación de campos del cuerpo JSON, con mensajes en español.
 * Cada función lanza 400 con { errors: { campo: [mensaje] } }, como la validación de ASP.NET.
 */
type Body = Record<string, unknown>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function str(body: Body, key: string, label: string, opts: { max?: number; email?: boolean } = {}): string {
  const value = optStr(body, key, label, opts);
  if (!value) throw badRequest(`${label} es obligatorio.`, key);
  return value;
}

export function optStr(body: Body, key: string, label: string, opts: { max?: number; email?: boolean } = {}): string | null {
  const raw = body[key];
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') throw badRequest(`${label} no es válido.`, key);
  const value = raw.trim();
  if (!value) return null;
  if (opts.max && value.length > opts.max) throw badRequest(`${label} admite máximo ${opts.max} caracteres.`, key);
  if (opts.email && !EMAIL.test(value)) throw badRequest('Escribe un correo válido.', key);
  return value;
}

/** Texto tal cual (sin recortar), p. ej. contraseñas. */
export function rawStr(body: Body, key: string, label: string): string {
  const raw = body[key];
  if (typeof raw !== 'string' || raw.length === 0) throw badRequest(`${label} es obligatorio.`, key);
  return raw;
}

export function num(body: Body, key: string, label: string, opts: { min?: number; max?: number; int?: boolean } = {}): number {
  const value = optNum(body, key, label, opts);
  if (value === null) throw badRequest(`${label} es obligatorio.`, key);
  return value;
}

export function optNum(body: Body, key: string, label: string, opts: { min?: number; max?: number; int?: boolean } = {}): number | null {
  const raw = body[key];
  if (raw === undefined || raw === null || raw === '') return null;
  const value = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN;
  if (!Number.isFinite(value) || (opts.int && !Number.isInteger(value))) throw badRequest(`${label} no es válido.`, key);
  if (opts.min !== undefined && value < opts.min) throw badRequest(`${label} debe ser al menos ${opts.min}.`, key);
  if (opts.max !== undefined && value > opts.max) throw badRequest(`${label} debe ser máximo ${opts.max}.`, key);
  return value;
}

export function optBool(body: Body, key: string): boolean | null {
  const raw = body[key];
  if (raw === undefined || raw === null || raw === '') return null;
  if (typeof raw === 'boolean') return raw;
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  throw badRequest(`El campo ${key} no es válido.`, key);
}

export function oneOf<T extends string>(body: Body, key: string, label: string, values: readonly T[]): T {
  const value = optOneOf(body, key, label, values);
  if (value === null) throw badRequest(`${label} es obligatorio.`, key);
  return value;
}

export function optOneOf<T extends string>(body: Body, key: string, label: string, values: readonly T[]): T | null {
  const raw = body[key];
  if (raw === undefined || raw === null || raw === '') return null;
  const match = values.find((v) => typeof raw === 'string' && v.toLowerCase() === raw.toLowerCase());
  if (!match) throw badRequest(`${label} no es válido.`, key);
  return match;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Fecha "yyyy-MM-dd" (acepta también ISO completa y toma la parte de la fecha). */
export function optDate(body: Body, key: string, label: string): string | null {
  const raw = body[key];
  if (raw === undefined || raw === null || raw === '') return null;
  const value = typeof raw === 'string' ? raw.slice(0, 10) : '';
  if (!DATE.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) throw badRequest(`${label} no es una fecha válida.`, key);
  return value;
}

export function date(body: Body, key: string, label: string): string {
  const value = optDate(body, key, label);
  if (!value) throw badRequest(`${label} es obligatoria.`, key);
  return value;
}

/** Hora "HH:mm:ss" (acepta "HH:mm"). */
export function optTime(body: Body, key: string, label: string): string | null {
  const raw = body[key];
  if (raw === undefined || raw === null || raw === '') return null;
  const m = typeof raw === 'string' ? /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(raw) : null;
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59 || Number(m[3] ?? 0) > 59) throw badRequest(`${label} no es una hora válida.`, key);
  return `${m[1].padStart(2, '0')}:${m[2]}:${m[3] ?? '00'}`;
}

export function time(body: Body, key: string, label: string): string {
  const value = optTime(body, key, label);
  if (!value) throw badRequest(`${label} es obligatoria.`, key);
  return value;
}

export const normalizeEmail = (email: string) => email.trim().toLowerCase();
