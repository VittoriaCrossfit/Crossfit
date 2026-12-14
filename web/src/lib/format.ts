// Formatos en español de México. Las fechas "YYYY-MM-DD" se interpretan como fechas locales
// (sin zona horaria) para que no se recorran un día.

const LOCALE = 'es-MX';

export function parseDate(d: string): Date {
  const [y, m, day] = d.slice(0, 10).split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, day ?? 1);
}

export function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const todayIso = (): string => toIsoDate(new Date());

export function addDays(iso: string, days: number): string {
  const d = parseDate(iso);
  d.setDate(d.getDate() + days);
  return toIsoDate(d);
}

/** Lunes de la semana de la fecha. */
export function weekStart(iso: string): string {
  const d = parseDate(iso);
  const offset = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - offset);
  return toIsoDate(d);
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((parseDate(toIso).getTime() - parseDate(fromIso).getTime()) / 86_400_000);
}

export function fmtDate(d?: string | null): string {
  if (!d) return '—';
  return parseDate(d).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function fmtDateShort(d?: string | null): string {
  if (!d) return '—';
  return parseDate(d).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
}

export function fmtDateLong(d?: string | null): string {
  if (!d) return '—';
  const text = parseDate(d).toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function fmtWeekday(d: string, style: 'short' | 'long' = 'short'): string {
  const text = parseDate(d).toLocaleDateString(LOCALE, { weekday: style });
  return text.charAt(0).toUpperCase() + text.slice(1).replace('.', '');
}

export function fmtDateTime(iso?: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(LOCALE, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/** "HH:mm:ss" → "7:00 am" */
export function fmtTime(t?: string | null): string {
  if (!t) return '—';
  const [hRaw, m] = t.split(':');
  const h = Number(hRaw);
  const suffix = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${suffix}`;
}

/** "07:30" → "07:30:00" (formato que espera la API para TimeOnly). */
export function toApiTime(t: string): string {
  return t.length === 5 ? `${t}:00` : t;
}

export function fmtMoney(n?: number | null, currency = 'MXN'): string {
  if (n === null || n === undefined) return '—';
  return new Intl.NumberFormat(LOCALE, { style: 'currency', currency, maximumFractionDigits: n % 1 === 0 ? 0 : 2 }).format(n);
}

export function fmtNumber(n?: number | null, digits = 1): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return n.toLocaleString(LOCALE, { maximumFractionDigits: digits });
}

/** Número compacto para ejes y tarjetas: 1,284 · 12.9 K · 4.2 M */
/** "1 pago", "3 pagos". `plural` por defecto agrega una "s". */
export function countLabel(n: number, singular: string, plural = `${singular}s`): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

export function fmtCompact(n: number): string {
  if (Math.abs(n) < 10_000) return n.toLocaleString(LOCALE, { maximumFractionDigits: 0 });
  return new Intl.NumberFormat(LOCALE, { notation: 'compact', maximumFractionDigits: 1 }).format(n);
}

export function fmtSigned(n?: number | null, digits = 1, unit = ''): string {
  if (n === null || n === undefined) return '—';
  const sign = n > 0 ? '+' : n < 0 ? '−' : '';
  return `${sign}${Math.abs(n).toLocaleString(LOCALE, { maximumFractionDigits: digits })}${unit}`;
}

export function fmtSeconds(total?: number | null): string {
  if (total === null || total === undefined) return '—';
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

/** "12:34" o "1:02:03" → segundos */
export function parseClock(text: string): number | null {
  const parts = text.trim().split(':').map((p) => Number(p));
  if (parts.some((p) => Number.isNaN(p))) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 1) return parts[0] * 60;
  return null;
}

export function timeAgo(iso: string): string {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'hace un momento';
  if (diff < 3600) return `hace ${Math.floor(diff / 60)} min`;
  if (diff < 86_400) return `hace ${Math.floor(diff / 3600)} h`;
  const days = Math.floor(diff / 86_400);
  return days === 1 ? 'ayer' : `hace ${days} días`;
}

export function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Buenos días';
  if (h < 19) return 'Buenas tardes';
  return 'Buenas noches';
}
