'use client';

import { ChevronLeft, ChevronRight, Copy, EyeOff, Pencil, Plus, Sparkles, Trash2, Trophy } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useToast } from '@/components/toast';
import { Badge, Button, ErrorBox, Loading, PageHeader, cn } from '@/components/ui';
import { WodFormModal } from '@/components/wod-form';
import { api, del, qs, useApi } from '@/lib/api';
import { canCoach, useUser } from '@/lib/auth';
import { addDays, fmtDateShort, fmtWeekday, todayIso, weekStart } from '@/lib/format';
import { scoreTypeLabel, wodLevelLabel, wodTypeLabel } from '@/lib/labels';
import type { Wod } from '@/lib/types';

function WodsWeek() {
  const user = useUser();
  const toast = useToast();
  const params = useSearchParams();
  const staff = canCoach(user.role);
  const today = todayIso();
  const [start, setStart] = useState(weekStart(today));
  const end = addDays(start, 6);
  const { data, error, isLoading, mutate } = useApi<Wod[]>(`/api/wods${qs({ from: start, to: end })}`, { keepPreviousData: true });
  const [form, setForm] = useState<{ open: boolean; wod?: Wod | null; date?: string; key: number }>({
    open: staff && params.get('new') === '1',
    key: 0,
  });

  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const byDay = (d: string) => (data ?? []).filter((w) => w.date === d).sort((a, b) => a.sortOrder - b.sortOrder);

  const openForm = (wod: Wod | null, date?: string) => setForm((f) => ({ open: true, wod, date, key: f.key + 1 }));

  const remove = async (w: Wod) => {
    if (!window.confirm(`¿Eliminar el WOD "${w.name}"?`)) return;
    try {
      await del(`/api/wods/${w.id}`);
      toast.success('WOD eliminado');
      void mutate();
    } catch (err) {
      toast.error(err);
    }
  };

  const copy = async (w: Wod) => {
    const target = window.prompt('¿A qué fecha copiar el WOD? (AAAA-MM-DD)', addDays(w.date, 7));
    if (!target) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(target)) {
      toast.error(new Error('Usa el formato AAAA-MM-DD.'));
      return;
    }
    try {
      await api<Wod>(`/api/wods/${w.id}/copy`, { method: 'POST', body: { date: target } });
      toast.success('WOD copiado', `Programado para el ${fmtDateShort(target)}`);
      void mutate();
    } catch (err) {
      toast.error(err);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={staff ? 'Programación de WODs' : 'WOD del día'}
        subtitle={staff ? 'Pizarra semanal: crea, edita, copia y publica los entrenamientos.' : 'Entrenamientos publicados por tus coaches. Registra tu resultado para entrar al ranking.'}
        actions={
          staff ? (
            <>
              <Link href="/ai/wod-generator">
                <Button variant="secondary" icon={<Sparkles className="h-4 w-4" />}>
                  Generar con IA
                </Button>
              </Link>
              <Button icon={<Plus className="h-4 w-4" />} onClick={() => openForm(null, today)}>
                Nuevo WOD
              </Button>
            </>
          ) : undefined
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Button variant="secondary" size="sm" onClick={() => setStart(addDays(start, -7))} aria-label="Semana anterior">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setStart(weekStart(today))}>
            Hoy
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setStart(addDays(start, 7))} aria-label="Semana siguiente">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <p className="text-sm font-medium text-slate-300">
          Semana del {fmtDateShort(start)} al {fmtDateShort(end)}
        </p>
      </div>

      {error && <ErrorBox error={error} retry={() => mutate()} />}
      {isLoading && !data ? (
        <Loading />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-7">
          {days.map((d) => {
            const wods = byDay(d);
            const isToday = d === today;
            return (
              <section key={d} className={cn('flex min-h-[180px] flex-col rounded-2xl border p-2', isToday ? 'border-brand/50 bg-brand/[0.04]' : 'border-white/[0.06] bg-ink-900/60')}>
                <div className="mb-2 flex items-center justify-between px-1.5 pt-1">
                  <div>
                    <p className={cn('text-xs font-bold uppercase tracking-wider', isToday ? 'text-brand' : 'text-slate-300')}>{fmtWeekday(d, 'long')}</p>
                    <p className="text-[11px] text-slate-500">{fmtDateShort(d)}</p>
                  </div>
                  {staff && (
                    <button type="button" onClick={() => openForm(null, d)} className="rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-brand" aria-label={`Agregar WOD el ${fmtDateShort(d)}`}>
                      <Plus className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <div className="flex flex-1 flex-col gap-2">
                  {wods.length === 0 && <p className="px-1.5 py-4 text-center text-[11px] text-slate-600">{staff ? 'Sin programar' : 'Descanso / sin publicar'}</p>}
                  {wods.map((w) => (
                    <article key={w.id} className="whiteboard overflow-hidden !rounded-xl">
                      <Link href={`/wods/${w.id}`} className="block px-3 pb-2 pt-2.5">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="rounded bg-[#111827] px-1.5 py-0.5 text-[10px] font-bold uppercase text-brand">{wodTypeLabel[w.type]}</span>
                          {!w.isPublished && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-slate-300 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                              <EyeOff className="h-3 w-3" aria-hidden /> Borrador
                            </span>
                          )}
                          {w.aiGenerated && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-[#111827] px-1.5 py-0.5 text-[10px] font-semibold text-slate-200">
                              <Sparkles className="h-3 w-3 text-brand" aria-hidden /> IA
                            </span>
                          )}
                        </div>
                        <h3 className="marker mt-1.5 text-lg font-bold uppercase leading-tight text-[#111827]">{w.name}</h3>
                        <p className="marker mt-1 line-clamp-6 whitespace-pre-line text-[13px] leading-6 text-[#1f2937]">{w.description}</p>
                        <p className="mt-1.5 text-[10px] font-medium uppercase tracking-wide text-[#4b5563]">
                          {scoreTypeLabel[w.scoreType]}
                          {w.timeCapMinutes ? ` · cap ${w.timeCapMinutes}'` : ''} · {wodLevelLabel[w.level]}
                        </p>
                      </Link>
                      <div className="flex items-center justify-between gap-1 border-t border-black/10 bg-white/60 px-2 py-1.5">
                        {w.myResult ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#111827]">
                            <Trophy className="h-3 w-3" aria-hidden /> {w.myResult.score}
                          </span>
                        ) : (
                          <span className="text-[11px] text-[#4b5563]">{w.resultsCount} resultados</span>
                        )}
                        {staff && (
                          <div className="flex">
                            <button type="button" onClick={() => openForm(w)} className="rounded p-1 text-[#374151] hover:bg-black/5" aria-label="Editar WOD">
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button type="button" onClick={() => copy(w)} className="rounded p-1 text-[#374151] hover:bg-black/5" aria-label="Copiar WOD">
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            <button type="button" onClick={() => remove(w)} className="rounded p-1 text-[#374151] hover:bg-black/5 hover:text-red-700" aria-label="Eliminar WOD">
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {!staff && (
        <p className="text-center text-xs text-slate-500">
          <Badge tone="neutral">Tip</Badge> Toca un WOD para ver la pizarra completa, registrar tu resultado y ver el ranking del día.
        </p>
      )}

      {staff && form.open && (
        <WodFormModal
          key={form.key}
          open
          wod={form.wod}
          defaultDate={form.date}
          onClose={() => setForm((f) => ({ ...f, open: false }))}
          onSaved={(saved) => {
            setForm((f) => ({ ...f, open: false }));
            setStart(weekStart(saved.date));
            void mutate();
          }}
        />
      )}
    </div>
  );
}

export default function WodsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <WodsWeek />
    </Suspense>
  );
}
