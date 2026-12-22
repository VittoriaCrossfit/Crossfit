/** Ajustes del servidor leídos de variables de entorno (en Firebase App Hosting: web/apphosting.yaml). */
const num = (value: string | undefined, fallback: number) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export const settings = {
  appName: process.env.APP_NAME ?? 'Vittoria CrossFit',
  /** Dirección pública de la web. Si no se define, se toma de la petición. */
  webUrl: process.env.WEB_URL?.replace(/\/$/, ''),
  timeZone: process.env.TIME_ZONE ?? 'America/Mexico_City',
  currency: process.env.CURRENCY ?? 'MXN',
  jwt: {
    /** Si no se define, se genera una al primer arranque y se guarda en Firestore (config/jwt). */
    key: process.env.JWT_KEY,
    issuer: 'vittoria-api',
    audience: 'vittoria-clients',
    accessTokenMinutes: num(process.env.ACCESS_TOKEN_MINUTES, 60),
    refreshTokenDays: num(process.env.REFRESH_TOKEN_DAYS, 14),
  },
  maxUploadMb: num(process.env.MAX_UPLOAD_MB, 10),
  isProduction: process.env.NODE_ENV === 'production',
  /**
   * Solo para desarrollo durante la migración: las rutas que todavía no existen aquí se reenvían a la API .NET.
   * En Firebase no se define.
   */
  legacyApiUrl: process.env.LEGACY_API_URL?.replace(/\/$/, ''),
};
