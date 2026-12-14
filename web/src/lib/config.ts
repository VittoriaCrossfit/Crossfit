export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5080').replace(/\/$/, '');

export const APP_NAME = 'Vittoria CrossFit';

/** Imagen por defecto de la propaganda del box (también se sirve desde la API en /promos). */
export const DEFAULT_PROMO = '/promos/vittoria-flyer.jpg';

/**
 * Las URLs firmadas del almacenamiento local llegan como "/api/files/..." y viven en la API;
 * las rutas como "/promos/..." viven en este sitio. Las URLs absolutas (Azure SAS) se usan tal cual.
 */
export function assetUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('/api/')) return `${API_URL}${url}`;
  return url;
}
