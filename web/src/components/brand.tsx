// clsx directo (no desde './ui', que es 'use client'): este archivo también se usa en componentes de servidor como not-found.
import cn from 'clsx';

/** Marca: "V" amarilla sobre negro (colores del flyer de Vittoria CrossFit). */
export function LogoMark({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className={cn('shrink-0', className)} aria-hidden>
      <rect x="0" y="0" width="40" height="40" rx="10" fill="#ffc21a" />
      <path d="M8 9h7.2l4.8 14.2L24.8 9H32L23.4 31h-6.8z" fill="#0b0b0b" />
      <path d="M27 27.5h5v3.5h-5z" fill="#0b0b0b" />
    </svg>
  );
}

export function Logo({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <LogoMark />
      {!compact && (
        <div className="leading-none">
          <p className="font-display text-lg font-bold uppercase tracking-[0.12em] text-white">Vittoria</p>
          <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.42em] text-brand">CrossFit</p>
        </div>
      )}
    </div>
  );
}
