'use client';

import { CheckCircle2, Info, Trophy, XCircle } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { errorMessage } from '@/lib/api';
import { cn } from './ui';

type ToastKind = 'success' | 'error' | 'info' | 'pr';
interface ToastItem {
  id: number;
  kind: ToastKind;
  title: string;
  text?: string;
}

interface ToastApi {
  success: (title: string, text?: string) => void;
  error: (err: unknown, title?: string) => void;
  info: (title: string, text?: string) => void;
  pr: (title: string, text?: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const push = useCallback((kind: ToastKind, title: string, text?: string) => {
    const id = Date.now() + Math.random();
    setItems((prev) => [...prev.slice(-3), { id, kind, title, text }]);
    window.setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), kind === 'pr' ? 7000 : 4500);
  }, []);

  const value = useMemo<ToastApi>(
    () => ({
      success: (title, text) => push('success', title, text),
      error: (err, title) => push('error', title ?? 'No se pudo completar', errorMessage(err)),
      info: (title, text) => push('info', title, text),
      pr: (title, text) => push('pr', title, text),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:right-4 sm:items-end" aria-live="polite">
        {items.map((t) => {
          const Icon = t.kind === 'success' ? CheckCircle2 : t.kind === 'error' ? XCircle : t.kind === 'pr' ? Trophy : Info;
          return (
            <div
              key={t.id}
              className={cn(
                'pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border px-4 py-3 shadow-card backdrop-blur',
                t.kind === 'error' && 'border-status-critical/40 bg-[#2a1215]/95',
                t.kind === 'success' && 'border-status-good/40 bg-[#0e2414]/95',
                t.kind === 'info' && 'border-white/10 bg-ink-800/95',
                t.kind === 'pr' && 'border-brand/50 bg-[#2a2108]/95',
              )}
            >
              <Icon
                className={cn(
                  'mt-0.5 h-5 w-5 shrink-0',
                  t.kind === 'error' && 'text-red-300',
                  t.kind === 'success' && 'text-status-goodText',
                  t.kind === 'info' && 'text-sky-300',
                  t.kind === 'pr' && 'text-brand',
                )}
                aria-hidden
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">{t.title}</p>
                {t.text && <p className="mt-0.5 text-xs text-slate-300">{t.text}</p>}
              </div>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast debe usarse dentro de <ToastProvider>.');
  return ctx;
}
