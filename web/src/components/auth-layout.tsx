'use client';

import { MapPin, Phone } from 'lucide-react';
import type { ReactNode } from 'react';
import { useApi } from '@/lib/api';
import { DEFAULT_PROMO, assetUrl } from '@/lib/config';
import type { Promotion } from '@/lib/types';
import { Logo } from './brand';

/** Pantallas públicas (login, recuperación): flyer del box a la izquierda y formulario a la derecha. */
export function AuthLayout({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  const { data } = useApi<Promotion[]>('/api/promotions/active', { shouldRetryOnError: false });
  const promo = (data ?? []).find((p) => p.imageUrl);
  const src = assetUrl(promo?.imageUrl) ?? DEFAULT_PROMO;

  return (
    <div className="grid min-h-screen bg-ink-950 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <aside className="relative hidden overflow-hidden bg-black lg:block">
        <img src={src} alt={promo?.title ?? 'Vittoria CrossFit'} className="absolute inset-0 h-full w-full object-contain object-center" />
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-ink-950/60" />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/80 to-transparent p-8 pt-24">
          <p className="font-display text-3xl font-semibold uppercase tracking-wide text-white">
            Entrena. Mide. <span className="text-brand">Progresa.</span>
          </p>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-brand" aria-hidden /> 134 C P° San Joaquín, Los Fresnos
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Phone className="h-4 w-4 text-brand" aria-hidden /> 462 346 6507
            </span>
          </div>
        </div>
      </aside>

      <main className="flex min-h-screen flex-col justify-center px-5 py-10 sm:px-10">
        <div className="mx-auto w-full max-w-md">
          <Logo className="mb-8" />
          {/* En móvil el flyer se muestra arriba del formulario */}
          <img src={src} alt="" aria-hidden className="mb-6 max-h-56 w-full rounded-2xl object-cover object-top lg:hidden" />
          <h1 className="font-display text-3xl font-semibold uppercase tracking-wide text-white">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm text-slate-400">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </div>
      </main>
    </div>
  );
}
