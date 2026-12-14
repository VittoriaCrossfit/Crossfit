'use client';

import clsx from 'clsx';
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Inbox, Loader2, Minus, X } from 'lucide-react';
import { useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { assetUrl } from '@/lib/config';
import { errorMessage } from '@/lib/api';
import { initials } from '@/lib/format';

export const cn = clsx;

// ---------------------------------------------------------------- Botones
type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: ReactNode;
}

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-brand text-[#0b0b0b] hover:bg-brand-300 font-semibold',
  secondary: 'bg-ink-800 text-slate-100 border border-white/10 hover:border-white/20 hover:bg-ink-700',
  ghost: 'text-slate-300 hover:bg-white/5 hover:text-white',
  danger: 'bg-status-critical/15 text-red-300 border border-status-critical/40 hover:bg-status-critical/25',
};

const sizes = { sm: 'h-8 px-3 text-xs gap-1.5', md: 'h-10 px-4 text-sm gap-2', lg: 'h-12 px-5 text-base gap-2' };

export function Button({ variant = 'primary', size = 'md', loading, icon, className, children, disabled, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center rounded-xl transition disabled:cursor-not-allowed disabled:opacity-60',
        variants[variant],
        sizes[size],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
}

export function IconButton({ label, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn('inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-300 transition hover:bg-white/5 hover:text-white', className)}
      {...rest}
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------- Tarjetas y encabezados
export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn('card', className)}>{children}</section>;
}

export function CardHeader({ title, subtitle, action, icon }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 px-4 pt-4 sm:px-5 sm:pt-5">
      <div className="flex min-w-0 items-start gap-3">
        {icon && <div className="mt-0.5 rounded-lg bg-brand/10 p-2 text-brand">{icon}</div>}
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-slate-100">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-display text-2xl font-semibold uppercase tracking-wide text-white sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

// ---------------------------------------------------------------- Formularios
export function Field({ label, hint, error, children, className }: { label: string; hint?: string; error?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn('block', className)}>
      <span className="label">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-red-300">{error}</span>}
    </label>
  );
}

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn('input', className)} {...rest} />;
}

export function Textarea({ className, rows = 3, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={rows} className={cn('input resize-y', className)} {...rest} />;
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  options: { value: string | number; label: string }[];
  placeholder?: string;
}

export function Select({ options, placeholder, className, ...rest }: SelectProps) {
  return (
    <select className={cn('input', className)} {...rest}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={String(o.value)} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-300">
      <input type="checkbox" className="h-4 w-4 rounded border-white/20 bg-ink-800 accent-[#ffc21a]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

// ---------------------------------------------------------------- Indicadores
export type Tone = 'neutral' | 'brand' | 'good' | 'warning' | 'serious' | 'critical' | 'info';

const tones: Record<Tone, string> = {
  neutral: 'bg-white/5 text-slate-300 border-white/10',
  brand: 'bg-brand/10 text-brand border-brand/30',
  good: 'bg-status-good/10 text-status-goodText border-status-good/30',
  warning: 'bg-status-warning/10 text-status-warning border-status-warning/30',
  serious: 'bg-status-serious/10 text-status-serious border-status-serious/30',
  critical: 'bg-status-critical/15 text-red-300 border-status-critical/40',
  info: 'bg-sky-400/10 text-sky-300 border-sky-400/30',
};

export function Badge({ tone = 'neutral', children, className, icon }: { tone?: Tone; children: ReactNode; className?: string; icon?: ReactNode }) {
  return (
    <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium', tones[tone], className)}>
      {icon}
      {children}
    </span>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('h-5 w-5 animate-spin text-brand', className)} aria-label="Cargando" />;
}

export function Loading({ text = 'Cargando…', className }: { text?: string; className?: string }) {
  return (
    <div className={cn('flex items-center justify-center gap-3 py-10 text-sm text-slate-400', className)}>
      <Spinner /> {text}
    </div>
  );
}

export function EmptyState({ title, text, action, icon }: { title: string; text?: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      <div className="rounded-2xl bg-white/5 p-3 text-slate-400">{icon ?? <Inbox className="h-6 w-6" />}</div>
      <p className="text-sm font-medium text-slate-200">{title}</p>
      {text && <p className="max-w-sm text-xs text-slate-400">{text}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorBox({ error, retry }: { error: unknown; retry?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-status-critical/40 bg-status-critical/10 px-4 py-3 text-sm text-red-200">
      <span className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
        {errorMessage(error)}
      </span>
      {retry && (
        <Button size="sm" variant="secondary" onClick={retry}>
          Reintentar
        </Button>
      )}
    </div>
  );
}

export function Avatar({ name, url, size = 40, className }: { name: string; url?: string | null; size?: number; className?: string }) {
  const src = assetUrl(url);
  return src ? (
    <img src={src} alt={name} width={size} height={size} className={cn('shrink-0 rounded-full object-cover ring-2 ring-white/10', className)} style={{ width: size, height: size }} />
  ) : (
    <div
      aria-hidden
      className={cn('flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand/30 to-brand/5 font-semibold text-brand ring-2 ring-white/10', className)}
      style={{ width: size, height: size, fontSize: Math.max(11, size * 0.36) }}
    >
      {initials(name)}
    </div>
  );
}

/**
 * Tarjeta de indicador: etiqueta · valor · variación opcional (con signo, icono y color según si subir es bueno).
 * Las cifras grandes usan dígitos proporcionales (sin tabular-nums).
 */
export function StatTile({
  label,
  value,
  unit,
  delta,
  deltaLabel,
  upIsGood = true,
  icon,
  hint,
  className,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  delta?: number | null;
  deltaLabel?: string;
  upIsGood?: boolean;
  icon?: ReactNode;
  hint?: ReactNode;
  className?: string;
}) {
  const d: number | null = delta ?? null;
  const good: boolean | null = d === null || d === 0 ? null : d > 0 === upIsGood;
  const DeltaIcon = d === null || d === 0 ? Minus : d > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <div className={cn('card card-pad flex flex-col gap-2', className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-400">{label}</span>
        {icon && <span className="text-slate-500">{icon}</span>}
      </div>
      <div className="flex items-baseline gap-1.5">
        <span className="text-2xl font-semibold text-white sm:text-[28px]">{value}</span>
        {unit && <span className="text-sm text-slate-400">{unit}</span>}
      </div>
      {(d !== null || hint) && (
        <div className="flex items-center gap-2 text-xs">
          {d !== null && (
            <span className={cn('inline-flex items-center gap-0.5 font-medium', good === null ? 'text-slate-400' : good ? 'text-status-goodText' : 'text-red-300')}>
              <DeltaIcon className="h-3.5 w-3.5" aria-hidden />
              {d > 0 ? '+' : d < 0 ? '−' : ''}
              {Math.abs(d).toLocaleString('es-MX', { maximumFractionDigits: 1 })}
            </span>
          )}
          {deltaLabel && <span className="text-slate-500">{deltaLabel}</span>}
          {hint && <span className="text-slate-500">{hint}</span>}
        </div>
      )}
    </div>
  );
}

/** Barra de progreso (ocupación de clase, membresía). El riel es un tono más claro del mismo color. */
export function Meter({ value, max, tone = 'brand', label }: { value: number; max: number; tone?: 'brand' | 'warning' | 'critical'; label?: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  const fill = tone === 'critical' ? 'bg-status-critical' : tone === 'warning' ? 'bg-status-warning' : 'bg-brand';
  const track = tone === 'critical' ? 'bg-status-critical/20' : tone === 'warning' ? 'bg-status-warning/20' : 'bg-brand/15';
  return (
    <div className={cn('h-2 w-full overflow-hidden rounded-full', track)} role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-label={label}>
      <div className={cn('h-full rounded-full transition-all', fill)} style={{ width: `${pct}%` }} />
    </div>
  );
}

// ---------------------------------------------------------------- Tabs y segmentos
export function Tabs<T extends string>({ tabs, value, onChange, className }: { tabs: { id: T; label: string; icon?: ReactNode }[]; value: T; onChange: (id: T) => void; className?: string }) {
  return (
    <div role="tablist" className={cn('flex gap-1 overflow-x-auto rounded-xl border border-white/[0.06] bg-ink-900 p-1', className)}>
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          type="button"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={cn(
            'inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm transition',
            value === t.id ? 'bg-brand text-[#0b0b0b] font-semibold' : 'text-slate-400 hover:bg-white/5 hover:text-slate-100',
          )}
        >
          {t.icon}
          {t.label}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- Modal
export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  size = 'md',
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;
  const width = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' }[size];
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className={cn('card flex max-h-[92vh] w-full flex-col rounded-b-none sm:rounded-2xl', width)}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
          <h2 className="text-base font-semibold text-white">{title}</h2>
          <IconButton label="Cerrar" onClick={onClose}>
            <X className="h-4 w-4" />
          </IconButton>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-white/[0.06] px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

/** Contenedor de tabla con desplazamiento horizontal en móvil. */
export function TableWrap({ children }: { children: ReactNode }) {
  return <div className="-mx-px overflow-x-auto">{children}</div>;
}

export function Pagination({ page, pageSize, total, onChange }: { page: number; pageSize: number; total: number; onChange: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-2 px-4 py-3 text-xs text-slate-400">
      <span>
        {total.toLocaleString('es-MX')} registros · página {page} de {pages}
      </span>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          Anterior
        </Button>
        <Button size="sm" variant="secondary" disabled={page >= pages} onClick={() => onChange(page + 1)}>
          Siguiente
        </Button>
      </div>
    </div>
  );
}
