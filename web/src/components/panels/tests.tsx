'use client';

import { HeartPulse, Plus, Repeat, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { ChartCard, TrendChart, toTable } from '@/components/charts';
import { useToast } from '@/components/toast';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorBox, Field, Input, Loading, Modal, Select, TableWrap, Textarea, cn, type Tone } from '@/components/ui';
import { api, del, qs, useApi } from '@/lib/api';
import { fmtDate, fmtDateShort, fmtNumber, fmtSeconds, todayIso } from '@/lib/format';
import { enumOptions, maxRepLabel } from '@/lib/labels';
import type { HarvardClassification, HarvardPreview, HarvardTest, MaxRepExercise, MaxRepSummary, MaxRepTest } from '@/lib/types';
import { numOrNull } from '@/lib/validation';

export const harvardTone: Record<HarvardClassification, Tone> = {
  Excellent: 'good',
  Good: 'good',
  Average: 'info',
  LowAverage: 'warning',
  Poor: 'critical',
};

/** Pruebas físicas: test de Harvard y pruebas de repeticiones máximas. */
export function TestsPanel({ athleteId, canEdit = false }: { athleteId?: string; canEdit?: boolean }) {
  return (
    <div className="space-y-6">
      <HarvardSection athleteId={athleteId} canEdit={canEdit} />
      <MaxRepsSection athleteId={athleteId} canEdit={canEdit} />
    </div>
  );
}

// ---------------------------------------------------------------- Harvard
function HarvardSection({ athleteId, canEdit }: { athleteId?: string; canEdit: boolean }) {
  const toast = useToast();
  const { data, error, isLoading, mutate } = useApi<HarvardTest[]>(`/api/tests/harvard${qs({ athleteId })}`);
  const [open, setOpen] = useState(false);

  if (isLoading) return <Loading />;
  if (error) return <ErrorBox error={error} retry={() => mutate()} />;

  const tests = (data ?? []).slice().sort((a, b) => b.testDate.localeCompare(a.testDate));
  const last = tests[0];
  const prev = tests[1];
  const chart = tests
    .slice()
    .reverse()
    .map((t) => ({ label: fmtDateShort(t.testDate), value: t.result }));

  const remove = async (t: HarvardTest) => {
    if (!window.confirm(`¿Eliminar el test del ${fmtDate(t.testDate)}?`)) return;
    try {
      await del(`/api/tests/harvard/${t.id}`);
      toast.success('Test eliminado');
      void mutate();
    } catch (err) {
      toast.error(err);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold uppercase tracking-wide text-white">Test de Harvard (escalón)</h2>
          <p className="text-xs text-slate-400">Índice de recuperación cardiovascular: subir y bajar un escalón hasta 5 minutos y medir el pulso en la recuperación.</p>
        </div>
        {canEdit && athleteId && (
          <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setOpen(true)}>
            Nuevo test
          </Button>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="card-pad">
          <p className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <HeartPulse className="h-4 w-4 text-brand" aria-hidden /> Último resultado
          </p>
          {last ? (
            <div className="mt-3 space-y-2">
              <p className="text-4xl font-semibold text-white">{fmtNumber(last.result)}</p>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={harvardTone[last.classification]}>Condición {last.classificationLabel.toLowerCase()}</Badge>
                {prev && (
                  <span className={cn('text-xs font-medium', last.result >= prev.result ? 'text-status-goodText' : 'text-red-300')}>
                    {last.result >= prev.result ? '▲' : '▼'} {fmtNumber(Math.abs(last.result - prev.result))} vs anterior
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                {fmtDate(last.testDate)} · duración {fmtSeconds(last.durationSeconds)}
              </p>
              <p className="rounded-lg bg-white/[0.03] px-3 py-2 font-mono text-[11px] text-slate-400">{last.formula}</p>
              <ul className="grid grid-cols-5 gap-1 pt-1 text-center text-[10px] text-slate-500">
                <li>&lt;55 Mala</li>
                <li>55–64 Baja</li>
                <li>65–79 Prom.</li>
                <li>80–89 Buena</li>
                <li>≥90 Excel.</li>
              </ul>
            </div>
          ) : (
            <EmptyState title="Sin tests registrados" />
          )}
        </Card>
        <ChartCard className="xl:col-span-2" title="Evolución del índice" subtitle="Más alto = mejor recuperación" table={toTable(chart, 'label', 'value', ['Fecha', 'Índice'], (v) => fmtNumber(v))}>
          {chart.length > 0 ? <TrendChart data={chart} format={(v) => fmtNumber(v)} ariaLabel="Evolución del índice de Harvard" /> : <EmptyState title="Sin datos para graficar" />}
        </ChartCard>
      </div>

      {tests.length > 0 && (
        <Card>
          <TableWrap>
            <table className="table-base">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th className="text-right">Duración</th>
                  <th className="text-right">Pulsos (lpm)</th>
                  <th className="text-right">Índice</th>
                  <th>Clasificación</th>
                  <th>Notas</th>
                  {canEdit && <th />}
                </tr>
              </thead>
              <tbody>
                {tests.map((t) => (
                  <tr key={t.id}>
                    <td className="num whitespace-nowrap">{fmtDate(t.testDate)}</td>
                    <td className="num text-right">{fmtSeconds(t.durationSeconds)}</td>
                    <td className="num whitespace-nowrap text-right text-slate-400">{[t.heartRate, t.heartRateSecond, t.heartRateThird].filter((x) => x != null).join(' · ')}</td>
                    <td className="num text-right font-semibold text-white">{fmtNumber(t.result)}</td>
                    <td>
                      <Badge tone={harvardTone[t.classification]}>{t.classificationLabel}</Badge>
                    </td>
                    <td className="max-w-[240px] truncate text-xs text-slate-400">{t.notes ?? '—'}</td>
                    {canEdit && (
                      <td className="text-right">
                        <button type="button" onClick={() => remove(t)} className="rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-red-300" aria-label="Eliminar test">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </Card>
      )}

      {canEdit && athleteId && (
        <HarvardModal
          open={open}
          athleteId={athleteId}
          onClose={() => setOpen(false)}
          onSaved={(t) => {
            setOpen(false);
            void mutate();
            toast.success('Test registrado', `Índice ${fmtNumber(t.result)} · ${t.classificationLabel}`);
          }}
        />
      )}
    </section>
  );
}

function HarvardModal({ open, athleteId, onClose, onSaved }: { open: boolean; athleteId: string; onClose: () => void; onSaved: (t: HarvardTest) => void }) {
  const toast = useToast();
  const [date, setDate] = useState(todayIso());
  const [duration, setDuration] = useState('300');
  const [hr1, setHr1] = useState('');
  const [hr2, setHr2] = useState('');
  const [hr3, setHr3] = useState('');
  const [notes, setNotes] = useState('');
  const [preview, setPreview] = useState<HarvardPreview | null>(null);
  const [saving, setSaving] = useState(false);

  // Vista previa del cálculo con la misma fórmula del servidor.
  useEffect(() => {
    const d = numOrNull(duration);
    const p1 = numOrNull(hr1);
    if (!open || !d || !p1 || d < 30 || p1 < 30) {
      setPreview(null);
      return;
    }
    const t = window.setTimeout(() => {
      api<HarvardPreview>('/api/tests/harvard/preview', {
        method: 'POST',
        body: { durationSeconds: d, heartRate: p1, heartRateSecond: numOrNull(hr2), heartRateThird: numOrNull(hr3) },
      })
        .then(setPreview)
        .catch(() => setPreview(null));
    }, 350);
    return () => window.clearTimeout(t);
  }, [open, duration, hr1, hr2, hr3]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const t = await api<HarvardTest>('/api/tests/harvard', {
        method: 'POST',
        body: {
          athleteId,
          testDate: date,
          durationSeconds: Number(duration),
          heartRate: Number(hr1),
          heartRateSecond: numOrNull(hr2),
          heartRateThird: numOrNull(hr3),
          notes: notes.trim() || null,
        },
      });
      setHr1('');
      setHr2('');
      setHr3('');
      setNotes('');
      onSaved(t);
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nuevo test de Harvard"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="harvard-form" loading={saving}>
            Guardar test
          </Button>
        </>
      }
    >
      <form id="harvard-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Fecha">
          <Input type="date" max={todayIso()} required value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Duración del ejercicio (s)" hint="Máximo 300 s (5 min). Si se detuvo antes, anota los segundos.">
          <Input type="number" min={30} max={600} required value={duration} onChange={(e) => setDuration(e.target.value)} />
        </Field>
        <Field label="Pulso 1:00–1:30 (lpm)">
          <Input type="number" min={30} max={250} required value={hr1} onChange={(e) => setHr1(e.target.value)} />
        </Field>
        <Field label="Pulso 2:00–2:30 (lpm)" hint="Opcional (fórmula completa)">
          <Input type="number" min={30} max={250} value={hr2} onChange={(e) => setHr2(e.target.value)} />
        </Field>
        <Field label="Pulso 3:00–3:30 (lpm)" hint="Opcional (fórmula completa)">
          <Input type="number" min={30} max={250} value={hr3} onChange={(e) => setHr3(e.target.value)} />
        </Field>
        <div className="flex flex-col justify-end">
          {preview ? (
            <div className="rounded-xl border border-brand/30 bg-brand/5 p-3">
              <p className="text-xs text-slate-400">Resultado</p>
              <p className="text-2xl font-semibold text-white">{fmtNumber(preview.result)}</p>
              <Badge tone={harvardTone[preview.classification]}>{preview.classificationLabel}</Badge>
              <p className="mt-1 font-mono text-[10px] text-slate-500">{preview.formula}</p>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Captura la duración y el primer pulso para ver el cálculo.</p>
          )}
        </div>
        <Field label="Observaciones" className="sm:col-span-2">
          <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- Máximo de repeticiones
function MaxRepsSection({ athleteId, canEdit }: { athleteId?: string; canEdit: boolean }) {
  const toast = useToast();
  const summary = useApi<MaxRepSummary[]>(`/api/tests/max-reps/summary${qs({ athleteId })}`);
  const [exercise, setExercise] = useState<MaxRepExercise>('PullUps');
  const history = useApi<MaxRepTest[]>(`/api/tests/max-reps${qs({ athleteId, exercise })}`);
  const [open, setOpen] = useState(false);

  const chart = (history.data ?? [])
    .slice()
    .sort((a, b) => a.testDate.localeCompare(b.testDate))
    .map((t) => ({ label: fmtDateShort(t.testDate), value: t.reps }));

  const refresh = () => {
    void summary.mutate();
    void history.mutate();
  };

  const remove = async (t: MaxRepTest) => {
    if (!window.confirm(`¿Eliminar la prueba de ${t.exerciseLabel} del ${fmtDate(t.testDate)}?`)) return;
    try {
      await del(`/api/tests/max-reps/${t.id}`);
      toast.success('Prueba eliminada');
      refresh();
    } catch (err) {
      toast.error(err);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold uppercase tracking-wide text-white">Máximo de repeticiones</h2>
          <p className="text-xs text-slate-400">Pull ups, push ups, sit ups, burpees, air squats y dips. Los récords de pull ups, push ups y dips actualizan los PRs.</p>
        </div>
        {canEdit && athleteId && (
          <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setOpen(true)}>
            Nueva prueba
          </Button>
        )}
      </div>

      {summary.isLoading ? (
        <Loading />
      ) : summary.error ? (
        <ErrorBox error={summary.error} />
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {(summary.data ?? []).map((s) => {
            const change = s.last != null && s.previous != null ? s.last - s.previous : null;
            return (
              <button
                key={s.exercise}
                type="button"
                onClick={() => setExercise(s.exercise)}
                className={cn('card card-pad text-left transition', exercise === s.exercise ? 'ring-1 ring-brand/60' : 'hover:border-white/15')}
              >
                <p className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
                  <Repeat className="h-3.5 w-3.5" aria-hidden /> {s.exerciseLabel}
                </p>
                <p className="mt-2 text-2xl font-semibold text-white">
                  {s.best ?? '—'}
                  <span className="ml-1 text-xs font-normal text-slate-400">mejor</span>
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Última: {s.last ?? '—'}
                  {change !== null && change !== 0 && (
                    <span className={cn('ml-1 font-medium', change > 0 ? 'text-status-goodText' : 'text-red-300')}>
                      {change > 0 ? `▲ +${change}` : `▼ ${change}`}
                    </span>
                  )}
                </p>
              </button>
            );
          })}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard className="xl:col-span-2" title={`Evolución · ${maxRepLabel[exercise]}`} subtitle="Repeticiones por prueba" table={toTable(chart, 'label', 'value', ['Fecha', 'Reps'], (v) => String(v))}>
          {chart.length > 0 ? <TrendChart data={chart} format={(v) => String(v)} unitLabel="reps" ariaLabel={`Evolución de ${maxRepLabel[exercise]}`} /> : <EmptyState title="Sin pruebas de este ejercicio" />}
        </ChartCard>
        <Card>
          <CardHeader title="Historial" subtitle={maxRepLabel[exercise]} />
          {(history.data ?? []).length === 0 ? (
            <EmptyState title="Sin registros" />
          ) : (
            <ul className="mt-2 divide-y divide-white/[0.04]">
              {(history.data ?? []).map((t) => (
                <li key={t.id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-100">
                      {t.reps} reps
                      {t.durationSeconds ? <span className="ml-1 text-xs font-normal text-slate-500">en {fmtSeconds(t.durationSeconds)}</span> : null}
                      {t.isBest && (
                        <Badge tone="brand" className="ml-2">
                          Mejor marca
                        </Badge>
                      )}
                    </p>
                    <p className="text-[11px] text-slate-500">{fmtDate(t.testDate)}</p>
                  </div>
                  {canEdit && (
                    <button type="button" onClick={() => remove(t)} className="rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-red-300" aria-label="Eliminar prueba">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {canEdit && athleteId && (
        <MaxRepModal
          open={open}
          athleteId={athleteId}
          defaultExercise={exercise}
          onClose={() => setOpen(false)}
          onSaved={(t) => {
            setOpen(false);
            setExercise(t.exercise);
            refresh();
            if (t.isBest && t.previousBest != null) toast.pr(`¡Nueva mejor marca en ${t.exerciseLabel}!`, `${t.reps} reps (antes ${t.previousBest})`);
            else toast.success('Prueba registrada');
          }}
        />
      )}
    </section>
  );
}

function MaxRepModal({
  open,
  athleteId,
  defaultExercise,
  onClose,
  onSaved,
}: {
  open: boolean;
  athleteId: string;
  defaultExercise: MaxRepExercise;
  onClose: () => void;
  onSaved: (t: MaxRepTest) => void;
}) {
  const toast = useToast();
  const [exercise, setExercise] = useState<MaxRepExercise>(defaultExercise);
  const [date, setDate] = useState(todayIso());
  const [reps, setReps] = useState('');
  const [duration, setDuration] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setExercise(defaultExercise);
  }, [open, defaultExercise]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const t = await api<MaxRepTest>('/api/tests/max-reps', {
        method: 'POST',
        body: { athleteId, testDate: date, exercise, reps: Number(reps), durationSeconds: numOrNull(duration), notes: notes.trim() || null },
      });
      setReps('');
      setDuration('');
      setNotes('');
      onSaved(t);
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nueva prueba de repeticiones máximas"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="maxrep-form" loading={saving}>
            Guardar
          </Button>
        </>
      }
    >
      <form id="maxrep-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Ejercicio">
          <Select value={exercise} onChange={(e) => setExercise(e.target.value as MaxRepExercise)} options={enumOptions(maxRepLabel)} />
        </Field>
        <Field label="Fecha">
          <Input type="date" max={todayIso()} required value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Repeticiones">
          <Input type="number" min={0} max={5000} required value={reps} onChange={(e) => setReps(e.target.value)} />
        </Field>
        <Field label="Tiempo límite (s)" hint="Opcional, p. ej. 60 s para burpees">
          <Input type="number" min={10} max={3600} value={duration} onChange={(e) => setDuration(e.target.value)} />
        </Field>
        <Field label="Notas" className="sm:col-span-2">
          <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}
