import { createHmac } from 'node:crypto';
import { safeEqual } from './security';

/**
 * URLs firmadas para leer archivos subidos (fotos, planes, imágenes): /api/files/{key}?exp=&sig=
 * Los archivos viven en Cloud Storage for Firebase, privados; solo se sirven a través de esta URL.
 * La clave de firma se deriva de la clave de sesiones (igual en todas las instancias); la fija el
 * despachador de la API antes de atender cada petición (initFilesKey).
 */
const TTL_SECONDS = 3600;
let filesKey: string | undefined;

export function initFilesKey(jwtKey: string): void {
  filesKey ??= createHmac('sha256', jwtKey).update('vittoria-files').digest('base64url');
}

function signature(key: string, exp: number): string {
  if (!filesKey) throw new Error('Clave de archivos sin inicializar.');
  return createHmac('sha256', filesKey).update(`${key}|${exp}`).digest('base64url');
}

export function fileUrl(key: string, now = Date.now()): string {
  const exp = Math.floor(now / 1000) + TTL_SECONDS;
  return `/api/files/${key.split('/').map(encodeURIComponent).join('/')}?exp=${exp}&sig=${signature(key, exp)}`;
}

export function isValidFileSignature(key: string, exp: string | null, sig: string | null, now = Date.now()): boolean {
  const expNum = Number(exp);
  if (!sig || !Number.isInteger(expNum) || expNum < now / 1000) return false;
  return safeEqual(sig, signature(key, expNum));
}
