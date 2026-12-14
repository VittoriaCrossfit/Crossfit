'use client';

import { ChevronLeft, ChevronRight, ExternalLink, Megaphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApi } from '@/lib/api';
import { DEFAULT_PROMO, assetUrl } from '@/lib/config';
import type { Promotion } from '@/lib/types';
import { Modal, cn } from './ui';

/** Propaganda por defecto: el flyer de Vittoria CrossFit. */
const FALLBACK: Promotion = {
  id: 'default',
  title: 'Vittoria CrossFit',
  description: 'Entrena con nosotros. Clases para todos los niveles, coaches certificados y seguimiento nutricional.',
  imageUrl: DEFAULT_PROMO,
  linkUrl: null,
  audience: 'All',
  isActive: true,
  sortOrder: 0,
};

function usePromotions(): Promotion[] {
  const { data } = useApi<Promotion[]>('/api/promotions/active', { shouldRetryOnError: false });
  const list = (data ?? []).filter((p) => p.imageUrl);
  return list.length > 0 ? list : [FALLBACK];
}

function useRotation(count: number, ms = 8000) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (count <= 1) return;
    const t = window.setInterval(() => setIndex((i) => (i + 1) % count), ms);
    return () => window.clearInterval(t);
  }, [count, ms]);
  const safe = count > 0 ? index % count : 0;
  return { index: safe, setIndex, next: () => setIndex((safe + 1) % count), prev: () => setIndex((safe - 1 + count) % count) };
}

/**
 * Banner de propaganda (flyer). variant:
 *  - "hero": tarjeta grande con imagen y texto (inicio del atleta, login).
 *  - "side": miniatura para el menú lateral.
 */
export function PromoBanner({ variant = 'hero', className }: { variant?: 'hero' | 'side'; className?: string }) {
  const promos = usePromotions();
  const { index, setIndex, next, prev } = useRotation(promos.length);
  const [open, setOpen] = useState(false);
  const promo = promos[index] ?? FALLBACK;
  const src = assetUrl(promo.imageUrl) ?? DEFAULT_PROMO;

  if (variant === 'side') {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={cn('group relative block w-full overflow-hidden rounded-xl border border-brand/30 text-left', className)}
          aria-label={`Ver promoción: ${promo.title}`}
        >
          <img src={src} alt={promo.title} className="h-28 w-full object-cover object-top transition duration-300 group-hover:scale-[1.03]" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-brand">
              <Megaphone className="h-3 w-3" aria-hidden /> Promoción
            </p>
            <p className="truncate text-xs font-semibold text-white">{promo.title}</p>
          </div>
        </button>
        <PromoModal promo={promo} src={src} open={open} onClose={() => setOpen(false)} />
      </>
    );
  }

  return (
    <section className={cn('card relative overflow-hidden', className)}>
      <div className="grid gap-0 md:grid-cols-[minmax(0,260px)_1fr]">
        <button type="button" onClick={() => setOpen(true)} className="relative block bg-black" aria-label="Ver flyer completo">
          <img src={src} alt={promo.title} className="h-56 w-full object-cover object-top md:h-full md:max-h-80" />
        </button>
        <div className="relative flex flex-col justify-between gap-4 bg-gradient-to-br from-[#1a1505] via-ink-850 to-ink-850 p-5 sm:p-6">
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-brand">
              <Megaphone className="h-3.5 w-3.5" aria-hidden /> Vittoria CrossFit
            </p>
            <h3 className="mt-2 font-display text-2xl font-semibold uppercase leading-tight text-white sm:text-3xl">{promo.title}</h3>
            {promo.description && <p className="mt-2 max-w-xl whitespace-pre-line text-sm text-slate-300">{promo.description}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand px-4 text-sm font-semibold text-[#0b0b0b] transition hover:bg-brand-300"
            >
              Ver flyer
            </button>
            {promo.linkUrl && (
              <a
                href={promo.linkUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/10 px-4 text-sm text-slate-200 transition hover:bg-white/5"
              >
                Más información <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              </a>
            )}
            {promos.length > 1 && (
              <div className="ml-auto flex items-center gap-1">
                <button type="button" onClick={prev} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white" aria-label="Anterior">
                  <ChevronLeft className="h-4 w-4" />
                </button>
                {promos.map((p, i) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setIndex(i)}
                    className={cn('h-1.5 rounded-full transition-all', i === index ? 'w-5 bg-brand' : 'w-1.5 bg-white/25')}
                    aria-label={`Promoción ${i + 1}`}
                  />
                ))}
                <button type="button" onClick={next} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white" aria-label="Siguiente">
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      <PromoModal promo={promo} src={src} open={open} onClose={() => setOpen(false)} />
    </section>
  );
}

function PromoModal({ promo, src, open, onClose }: { promo: Promotion; src: string; open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title={promo.title} size="lg">
      <img src={src} alt={promo.title} className="mx-auto max-h-[70vh] w-auto rounded-xl" />
      {promo.description && <p className="mt-3 whitespace-pre-line text-sm text-slate-300">{promo.description}</p>}
      {promo.linkUrl && (
        <a href={promo.linkUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline">
          Más información <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      )}
    </Modal>
  );
}
