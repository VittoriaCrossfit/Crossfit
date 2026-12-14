'use client';

import { Dumbbell, Plus, Trash2, Trophy } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ChartCard, TrendChart, toTable } from '@/components/charts';
import { useToast } from '@/components/toast';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorBox, Field, Input, Loading, Modal, Select, TableWrap, Textarea, cn } from '@/components/ui';
import { fmtPrValue } from '@/components/widgets';
import { api, del, qs, useApi } from '@/lib/api';
import { fmtDate, fmtDateShort, fmtNumber, todayIso } from '@/lib/format';
import type { CurrentPr, Exercise, LogEntry, LogLiftResponse, PrHistoryItem } from '@/lib/types';
import { numOrNull } from '@/lib/validation';

const PERCENTS = [100, 95, 90, 85, 80, 75, 70, 65, 60, 55, 50, 45, 40];
const sourceLabel: Record<string, string> = { Log: 'Bitácora', WodResult: 'Resultado de WOD', MaxRepTest: 'Prueba de máx. reps', Manual: 'Manual' };

/** Redondea a la placa más cercana (0.5 kg). */
const roundPlate = (kg: number) => Math.round(kg * 2) / 2;

/**
 * PRs de un atleta: lista de los 17 movimientos, detalle con tabla de porcentajes (estilo pizarra),
 * máximos por repeticiones, historial y bitácora. `athleteId` vacío = el propio atleta.
 */
export function PrsPanel({ athleteId, canLog = true, canDelete = false }: { athleteId?: string; canLog?: boolean; canDelete?: boolean }) {
  const toast = useToast();
  const exercises = useApi<Exercise[]>('/api/exercises');
  const current = useApi<CurrentPr[]>(`/api/prs${qs({ athleteId })}`);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [logOpen, setLogOpen] = useState(false);

  const prByExercise = useMemo(() => new Map((current.data ?? []).map((p) => [p.exerciseId, p])), [current.data]);
  const list = exercises.data ?? [];
  const selected = list.find((e) => e.id === selectedId) ?? list[0];
  const selectedPr = selected ? prByExercise.get(selected.id) : undefined;

  if (exercises.isLoading || current.isLoading) return <Loading />;
  if (exercises.error || current.error) return <ErrorBox error={exercises.error ?? current.error} retry={() => void current.mutate()} />;

  const strength = list.filter((e) => e.category === 'Strength');
  const gymnastics = list.filter((e) => e.category === 'Gymnastics');

  const renderItem = (e: Exercise) => {
    const pr = prByExercise.get(e.id);
    const value = e.unit === 'Kg' ? pr?.oneRepMax ?? null : pr?.maxReps ?? null;
    const est = e.unit === 'Kg' && !pr?.oneRepMax ? pr?.estimatedOneRepMax ?? null : null;
    const active = selected?.id === e.id;
    return (
      <li key={e.id}>
        <button
          type="button"
          onClick={() => setSelectedId(e.id)}
          className={cn(
            'flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm transition',
            active ? 'bg-brand/10 text-white ring-1 ring-brand/40' : 'text-slate-300 hover:bg-white/[0.03]',
          )}
        >
          <span className="truncate">{e.name}</span>
          <span className={cn('num shrink-0 text-xs', value !== null ? 'font-semibold text-slate-100' : 'text-slate-500')}>
            {value !== null ? (e.unit === 'Kg' ? `${fmtNumber(value)} kg` : `${value} reps`) : est !== null ? `~${fmtNumber(est)} kg` : '—'}
          </span>
        </button>
      </li>
    );
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
      <Card className="h-fit">
        <CardHeader
          title="Movimientos"
          subtitle="Toca uno para ver el detalle"
          action={
            canLog ? (
              <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setLogOpen(true)}>
                Registrar
              </Button>
            ) : undefined
          }
        />
        <div className="space-y-4 p-3">
          <div>
            <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">Fuerza · 1RM</p>
            <ul className="space-y-0.5">{strength.map(renderItem)}</ul>
          </div>
          <div>
            <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">Gimnásticos · máx. reps</p>
            <ul className="space-y-0.5">{gymnastics.map(renderItem)}</ul>
          </div>
        </div>
      </Card>

      {selected ? (
        <ExerciseDetail
          key={`${selected.id}-${athleteId ?? 'me'}`}
          athleteId={athleteId}
          exercise={selected}
          pr={selectedPr}
          canDelete={canDelete}
          onChanged={() => void current.mutate()}
        />
      ) : (
        <Card>
          <EmptyState title="No hay movimientos configurados." />
        </Card>
      )}

      {canLog && (
        <LogLiftModal
          open={logOpen}
          onClose={() => setLogOpen(false)}
          exercises={list}
          defaultExerciseId={selected?.id}
          athleteId={athleteId}
          onSaved={(res) => {
            setLogOpen(false);
            void current.mutate();
            if (res.newPr) {
              const prev = res.newPr.previousValue;
              toast.pr(
                `¡Nuevo PR en ${res.newPr.exercise}!`,
                `${fmtPrValue(res.newPr.value, res.newPr.unit, res.newPr.reps)}${prev ? ` (antes ${fmtNumber(prev)})` : ''}`,
              );
            } else {
              toast.success('Registro guardado');
            }
          }}
        />
      )}
    </div>
  );
}

function ExerciseDetail({
  athleteId,
  exercise,
  pr,
  canDelete,
  onChanged,
}: {
  athleteId?: string;
  exercise: Exercise;
  pr?: CurrentPr;
  canDelete: boolean;
  onChanged: () => void;
}) {
  const toast = useToast();
  const history = useApi<PrHistoryItem[]>(`/api/prs/history${qs({ athleteId, exerciseId: exercise.id })}`);
  const logs = useApi<LogEntry[]>(`/api/prs/logs${qs({ athleteId, exerciseId: exercise.id })}`);
  const isKg = exercise.unit === 'Kg';
  const base = isKg ? pr?.oneRepMax ?? pr?.estimatedOneRepMax ?? null : null;
  const baseIsEstimate = isKg && !pr?.oneRepMax && !!pr?.estimatedOneRepMax;

  const chartData = (history.data ?? [])
    .filter((h) => (isKg ? (h.reps ?? 1) === 1 : true))
    .slice()
    .sort((a, b) => a.achievedOn.localeCompare(b.achievedOn))
    .map((h) => ({ label: fmtDateShort(h.achievedOn), value: h.value }));

  const remove = async (item: PrHistoryItem) => {
    if (!window.confirm(`¿Eliminar el PR de ${fmtPrValue(item.value, item.unit, item.reps)} del ${fmtDate(item.achievedOn)}?`)) return;
    try {
      await del(`/api/prs/${item.id}`);
      toast.success('PR eliminado');
      void history.mutate();
      onChanged();
    } catch (err) {
      toast.error(err);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="card-pad">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400">{isKg ? 'Fuerza' : 'Gimnásticos'}</p>
            <h2 className="font-display text-2xl font-semibold uppercase tracking-wide text-white">{exercise.name}</h2>
            {pr && <p className="mt-1 text-xs text-slate-500">Último PR: {fmtDate(pr.lastAchievedOn)}</p>}
          </div>
          <div className="flex gap-6">
            <div>
              <p className="text-xs text-slate-400">{isKg ? '1RM' : 'Máximo'}</p>
              <p className="text-3xl font-semibold text-white">
                {isKg ? (pr?.oneRepMax ? fmtNumber(pr.oneRepMax) : '—') : pr?.maxReps ?? '—'}
                <span className="ml-1 text-sm font-normal text-slate-400">{isKg ? 'kg' : 'reps'}</span>
              </p>
            </div>
            {isKg && (
              <div>
                <p className="text-xs text-slate-400">1RM estimado (Epley)</p>
                <p className="text-3xl font-semibold text-slate-300">
                  {pr?.estimatedOneRepMax ? fmtNumber(pr.estimatedOneRepMax) : '—'}
                  <span className="ml-1 text-sm font-normal text-slate-400">kg</span>
                </p>
              </div>
            )}
          </div>
        </div>
      </Card>

      {isKg && (
        <div className="grid gap-4 xl:grid-cols-2">
          <Card>
            <CardHeader
              title="Tabla de porcentajes"
              subtitle={base ? `Basada en ${baseIsEstimate ? 'el 1RM estimado' : 'tu 1RM'} de ${fmtNumber(base)} kg · redondeo a 0.5 kg` : 'Registra un 1RM para calcular tus cargas'}
            />
            {base ? (
              <div className="grid grid-cols-2 gap-px p-4 sm:grid-cols-3">
                {PERCENTS.map((p) => (
                  <div key={p} className={cn('flex items-baseline justify-between rounded-lg px-3 py-2', p === 100 ? 'bg-brand/10' : 'bg-white/[0.02]')}>
                    <span className={cn('text-xs font-semibold', p === 100 ? 'text-brand' : 'text-slate-400')}>{p}%</span>
                    <span className="num text-sm font-semibold text-slate-100">{fmtNumber(roundPlate((base * p) / 100))} kg</span>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState icon={<Dumbbell className="h-6 w-6" />} title="Sin 1RM registrado" />
            )}
          </Card>
          <Card>
            <CardHeader title="Máximos por repeticiones" subtitle="Mejor carga para cada número de reps" />
            {pr && pr.repMaxes.length > 0 ? (
              <TableWrap>
                <table className="table-base mt-2">
                  <thead>
                    <tr>
                      <th>Reps</th>
                      <th className="text-right">Carga</th>
                      <th className="text-right">Fecha</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pr.repMaxes.map((r) => (
                      <tr key={r.reps}>
                        <td className="font-medium">{r.reps}RM</td>
                        <td className="num text-right font-semibold text-white">{fmtNumber(r.value)} kg</td>
                        <td className="num text-right text-xs text-slate-400">{fmtDate(r.achievedOn)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            ) : (
              <EmptyState title="Sin registros todavía" />
            )}
          </Card>
        </div>
      )}

      <ChartCard
        title={isKg ? 'Progresión del 1RM' : 'Progresión de repeticiones máximas'}
        subtitle="Cada punto es un nuevo récord"
        table={toTable(chartData, 'label', 'value', ['Fecha', isKg ? 'kg' : 'reps'], (v) => fmtNumber(v))}
      >
        {chartData.length > 0 ? (
          <TrendChart data={chartData} unitLabel={isKg ? 'kg' : 'reps'} format={(v) => fmtNumber(v)} ariaLabel={`Progresión de ${exercise.name}`} />
        ) : (
          <EmptyState icon={<Trophy className="h-6 w-6" />} title="Aún no hay récords para graficar." />
        )}
      </ChartCard>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Historial de PRs" />
          {history.isLoading ? (
            <Loading />
          ) : (history.data ?? []).length === 0 ? (
            <EmptyState title="Sin PRs" />
          ) : (
            <ul className="mt-2 divide-y divide-white/[0.04]">
              {(history.data ?? []).map((h) => {
                const deletable = canDelete || h.source === 'Log' || h.source === 'Manual';
                return (
                  <li key={h.id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                    <Trophy className="h-4 w-4 shrink-0 text-brand" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-100">
                        {fmtPrValue(h.value, h.unit, h.reps)}
                        {h.previousValue != null && <span className="ml-2 text-xs font-normal text-status-goodText">+{fmtNumber(h.value - h.previousValue)}</span>}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {fmtDate(h.achievedOn)} · {sourceLabel[h.source] ?? h.source}
                      </p>
                    </div>
                    {deletable && (
                      <button type="button" onClick={() => remove(h)} className="rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-red-300" aria-label="Eliminar PR">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="Bitácora de levantamientos" subtitle="Todos los registros, sean PR o no" />
          {(logs.data ?? []).length === 0 ? (
            <EmptyState title="Sin registros en la bitácora" />
          ) : (
            <TableWrap>
              <table className="table-base mt-2">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th className="text-right">Reps</th>
                    {isKg && <th className="text-right">Carga</th>}
                    {isKg && <th className="text-right">1RM est.</th>}
                  </tr>
                </thead>
                <tbody>
                  {(logs.data ?? []).slice(0, 25).map((l) => (
                    <tr key={l.id} title={l.notes ?? undefined}>
                      <td className="num text-xs text-slate-400">{fmtDate(l.performedOn)}</td>
                      <td className="num text-right">{l.reps}</td>
                      {isKg && <td className="num text-right font-medium text-white">{l.weightKg != null ? `${fmtNumber(l.weightKg)} kg` : '—'}</td>}
                      {isKg && <td className="num text-right text-slate-400">{l.estimatedOneRepMax != null ? fmtNumber(l.estimatedOneRepMax) : '—'}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Card>
      </div>
    </div>
  );
}

function LogLiftModal({
  open,
  onClose,
  exercises,
  defaultExerciseId,
  athleteId,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  exercises: Exercise[];
  defaultExerciseId?: number;
  athleteId?: string;
  onSaved: (res: LogLiftResponse) => void;
}) {
  const toast = useToast();
  const [exerciseId, setExerciseId] = useState<string>(defaultExerciseId ? String(defaultExerciseId) : '');
  const [reps, setReps] = useState('1');
  const [weight, setWeight] = useState('');
  const [date, setDate] = useState(todayIso());
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const effectiveId = exerciseId || (defaultExerciseId ? String(defaultExerciseId) : '');
  const exercise = exercises.find((e) => String(e.id) === effectiveId);
  const isKg = exercise?.unit !== 'Reps';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!exercise) return;
    setSaving(true);
    try {
      const res = await api<LogLiftResponse>('/api/prs/log', {
        method: 'POST',
        body: {
          athleteId: athleteId ?? null,
          exerciseId: exercise.id,
          reps: Number(reps),
          weightKg: isKg ? numOrNull(weight) : null,
          date,
          notes: notes.trim() || null,
        },
      });
      setWeight('');
      setNotes('');
      onSaved(res);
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
      title="Registrar levantamiento"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="log-lift" loading={saving}>
            Guardar
          </Button>
        </>
      }
    >
      <form id="log-lift" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Movimiento" className="sm:col-span-2">
          <Select
            required
            value={effectiveId}
            onChange={(e) => setExerciseId(e.target.value)}
            placeholder="Selecciona…"
            options={exercises.map((x) => ({ value: String(x.id), label: `${x.name} (${x.unit === 'Kg' ? 'kg' : 'reps'})` }))}
          />
        </Field>
        <Field label={isKg ? 'Repeticiones' : 'Repeticiones máximas'}>
          <Input type="number" min={1} max={1000} required value={reps} onChange={(e) => setReps(e.target.value)} />
        </Field>
        {isKg && (
          <Field label="Carga (kg)">
            <Input type="number" min={0} max={1000} step={0.5} required value={weight} onChange={(e) => setWeight(e.target.value)} />
          </Field>
        )}
        <Field label="Fecha">
          <Input type="date" max={todayIso()} required value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Notas" className="sm:col-span-2">
          <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Opcional: sensaciones, técnica, equipo…" />
        </Field>
        {isKg && Number(reps) > 1 && !!numOrNull(weight) && (
          <p className="sm:col-span-2">
            <Badge tone="info">1RM estimado: {fmtNumber((numOrNull(weight) ?? 0) * (1 + Number(reps) / 30))} kg</Badge>
          </p>
        )}
      </form>
    </Modal>
  );
}
