'use client';

import { ArrowLeft, Clock, Medal, Pencil, Sparkles, Trash2, Trophy } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { AthletePicker } from '@/components/athlete-picker';
import { useToast } from '@/components/toast';
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, ErrorBox, Field, Input, Loading, Tabs, Textarea, cn } from '@/components/ui';
import { WodFormModal } from '@/components/wod-form';
import { fmtPrValue } from '@/components/widgets';
import { api, del, useApi } from '@/lib/api';
import { canCoach, useUser } from '@/lib/auth';
import { fmtDateLong, fmtNumber, fmtSeconds, parseClock, todayIso } from '@/lib/format';
import { scoreTypeLabel, wodLevelLabel, wodTypeLabel } from '@/lib/labels';
import type { Division, RegisterResultResponse, Wod, WodResult } from '@/lib/types';
import { numOrNull } from '@/lib/validation';

type DivisionFilter = 'all' | Division;

function WodDetail({ id }: { id: string }) {
  const user = useUser();
  const toast = useToast();
  const staff = canCoach(user.role);
  const wod = useApi<Wod>(`/api/wods/${id}`);
  const board = useApi<WodResult[]>(`/api/wods/${id}/results`);
  const [filter, setFilter] = useState<DivisionFilter>('all');
  const [editOpen, setEditOpen] = useState(false);

  if (wod.isLoading) return <Loading />;
  if (wod.error || !wod.data) return <ErrorBox error={wod.error} retry={() => wod.mutate()} />;
  const w = wod.data;
  const results = (board.data ?? []).filter((r) => filter === 'all' || r.division === filter);
  const canRegister = user.role !== 'Nutritionist' && w.scoreType !== 'None' && (staff || (w.isPublished && w.date <= todayIso()));

  const removeResult = async (r: WodResult) => {
    if (!window.confirm(`¿Eliminar el resultado de ${r.athleteName}?`)) return;
    try {
      await del(`/api/results/${r.id}`);
      toast.success('Resultado eliminado');
      void board.mutate();
      void wod.mutate();
    } catch (err) {
      toast.error(err);
    }
  };

  return (
    <div className="space-y-5">
      <Link href="/wods" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-brand">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Pizarra semanal
      </Link>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        {/* Pizarra */}
        <article className="whiteboard overflow-hidden self-start xl:sticky xl:top-20">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#111827] px-5 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-brand px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-[#0b0b0b]">{wodTypeLabel[w.type]}</span>
              <span className="text-xs font-medium uppercase tracking-wide text-slate-300">{wodLevelLabel[w.level]}</span>
              {w.aiGenerated && (
                <span className="inline-flex items-center gap-1 text-xs text-slate-300">
                  <Sparkles className="h-3.5 w-3.5 text-brand" aria-hidden /> Generado con IA
                </span>
              )}
              {!w.isPublished && <Badge tone="warning">Borrador</Badge>}
            </div>
            <span className="text-xs font-medium text-slate-300">{fmtDateLong(w.date)}</span>
          </div>
          <div className="px-6 py-6">
            <h1 className="marker text-4xl font-bold uppercase leading-tight text-[#111827]">{w.name}</h1>
            <pre className="marker mt-4 whitespace-pre-wrap text-lg leading-8 text-[#1f2937]">{w.description}</pre>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-black/10 bg-white/60 px-6 py-3 text-sm text-[#374151]">
            <span>
              <strong>Puntuación:</strong> {scoreTypeLabel[w.scoreType]}
            </span>
            {w.timeCapMinutes && (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-4 w-4" aria-hidden /> Time cap {w.timeCapMinutes} min
              </span>
            )}
            {w.exerciseName && (
              <span className="inline-flex items-center gap-1">
                <Trophy className="h-4 w-4" aria-hidden /> Cuenta para PR: {w.exerciseName}
                {w.repScheme && w.repScheme > 1 ? ` (${w.repScheme}RM)` : ''}
              </span>
            )}
            {w.createdByName && <span className="text-[#6b7280]">Programó: {w.createdByName}</span>}
            {staff && (
              <Button size="sm" variant="secondary" className="ml-auto !bg-[#111827] !text-white" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => setEditOpen(true)}>
                Editar
              </Button>
            )}
          </div>
        </article>

        <div className="space-y-5">
          {canRegister && (
            <ResultForm
              wod={w}
              staff={staff}
              onSaved={(res) => {
                void board.mutate();
                void wod.mutate();
                if (res.newPr) {
                  toast.pr(`¡Nuevo PR en ${res.newPr.exercise}!`, fmtPrValue(res.newPr.value, res.newPr.unit, res.newPr.reps));
                } else {
                  toast.success('Resultado guardado', res.result.score);
                }
              }}
            />
          )}

          <Card>
            <CardHeader
              title="Ranking del día"
              subtitle={`${board.data?.length ?? 0} resultados · RX primero`}
              icon={<Medal className="h-4 w-4" />}
              action={
                <Tabs<DivisionFilter>
                  value={filter}
                  onChange={setFilter}
                  tabs={[
                    { id: 'all', label: 'Todos' },
                    { id: 'RX', label: 'RX' },
                    { id: 'Scaled', label: 'Scaled' },
                  ]}
                />
              }
            />
            {board.isLoading ? (
              <Loading />
            ) : results.length === 0 ? (
              <EmptyState icon={<Medal className="h-6 w-6" />} title="Aún no hay resultados." text="¡Sé el primero en registrar tu marca!" />
            ) : (
              <ol className="mt-2 divide-y divide-white/[0.04]">
                {results.map((r, i) => {
                  const pos = filter === 'all' ? r.rank ?? i + 1 : i + 1;
                  const mine = r.athleteId === user.id;
                  return (
                    <li key={r.id} className={cn('flex items-center gap-3 px-4 py-2.5 sm:px-5', mine && 'bg-brand/[0.06]')}>
                      <span
                        className={cn(
                          'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                          pos === 1 ? 'bg-brand text-[#0b0b0b]' : pos <= 3 ? 'bg-white/15 text-white' : 'bg-white/5 text-slate-400',
                        )}
                      >
                        {pos}
                      </span>
                      <Avatar name={r.athleteName} size={30} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-100">
                          {staff ? (
                            <Link href={`/athletes/${r.athleteId}`} className="hover:text-brand">
                              {r.athleteName}
                            </Link>
                          ) : (
                            r.athleteName
                          )}
                          {mine && <span className="ml-1.5 text-[11px] text-brand">(tú)</span>}
                        </p>
                        {r.notes && <p className="truncate text-[11px] text-slate-500">{r.notes}</p>}
                      </div>
                      <Badge tone={r.division === 'RX' ? 'brand' : 'neutral'}>{r.division}</Badge>
                      <span className="num w-24 text-right text-sm font-semibold text-white">{r.score}</span>
                      {(staff || mine) && (
                        <button type="button" onClick={() => removeResult(r)} className="rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-red-300" aria-label="Eliminar resultado">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>
        </div>
      </div>

      {staff && editOpen && (
        <WodFormModal
          open
          wod={w}
          onClose={() => setEditOpen(false)}
          onSaved={() => {
            setEditOpen(false);
            void wod.mutate();
          }}
        />
      )}
    </div>
  );
}

function ResultForm({ wod, staff, onSaved }: { wod: Wod; staff: boolean; onSaved: (res: RegisterResultResponse) => void }) {
  const toast = useToast();
  const mine = wod.myResult;
  const [athleteId, setAthleteId] = useState<string | null>(null);
  const [time, setTime] = useState(mine?.timeSeconds ? fmtSeconds(mine.timeSeconds) : '');
  const [capped, setCapped] = useState(!!mine && !mine.timeSeconds && mine.reps != null && wod.scoreType === 'ForTime');
  const [weight, setWeight] = useState(mine?.weightKg != null ? String(mine.weightKg) : '');
  const [rounds, setRounds] = useState(mine?.rounds != null ? String(mine.rounds) : '');
  const [reps, setReps] = useState(mine?.reps != null ? String(mine.reps) : '');
  const [division, setDivision] = useState<Division>(mine?.division ?? 'RX');
  const [notes, setNotes] = useState(mine?.notes ?? '');
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (staff && !athleteId) {
      toast.error(new Error('Selecciona al atleta.'));
      return;
    }
    let timeSeconds: number | null = null;
    if (wod.scoreType === 'ForTime' && !capped) {
      timeSeconds = parseClock(time);
      if (!timeSeconds) {
        toast.error(new Error('Escribe el tiempo como mm:ss (ej. 7:45).'));
        return;
      }
    }
    setSaving(true);
    try {
      const res = await api<RegisterResultResponse>(`/api/wods/${wod.id}/results`, {
        method: 'POST',
        body: {
          athleteId: staff ? athleteId : null,
          timeSeconds,
          weightKg: wod.scoreType === 'Load' ? numOrNull(weight) : null,
          rounds: wod.scoreType === 'Amrap' ? numOrNull(rounds) : null,
          reps: wod.scoreType === 'Amrap' || wod.scoreType === 'Reps' || (wod.scoreType === 'ForTime' && capped) ? numOrNull(reps) : null,
          division,
          notes: notes.trim() || null,
        },
      });
      onSaved(res);
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader title={staff ? 'Registrar resultado de un atleta' : mine ? 'Tu resultado' : 'Registra tu resultado'} subtitle={mine && !staff ? `Actual: ${mine.score} · puedes corregirlo` : scoreTypeLabel[wod.scoreType]} icon={<Trophy className="h-4 w-4" />} />
      <form onSubmit={submit} className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
        {staff && (
          <Field label="Atleta" className="sm:col-span-2">
            <AthletePicker value={athleteId} onChange={(id) => setAthleteId(id)} />
          </Field>
        )}

        {wod.scoreType === 'ForTime' && (
          <>
            {!capped ? (
              <Field label="Tiempo (mm:ss)">
                <Input inputMode="numeric" placeholder="7:45" value={time} onChange={(e) => setTime(e.target.value)} required />
              </Field>
            ) : (
              <Field label="Repeticiones al time cap">
                <Input type="number" min={0} value={reps} onChange={(e) => setReps(e.target.value)} required />
              </Field>
            )}
            <label className="flex items-end gap-2 pb-2.5 text-sm text-slate-300">
              <input type="checkbox" className="h-4 w-4 accent-[#ffc21a]" checked={capped} onChange={(e) => setCapped(e.target.checked)} />
              No terminé en el time cap
            </label>
          </>
        )}
        {wod.scoreType === 'Amrap' && (
          <>
            <Field label="Rondas completas">
              <Input type="number" min={0} value={rounds} onChange={(e) => setRounds(e.target.value)} required />
            </Field>
            <Field label="Repeticiones extra">
              <Input type="number" min={0} value={reps} onChange={(e) => setReps(e.target.value)} />
            </Field>
          </>
        )}
        {wod.scoreType === 'Load' && (
          <Field label={`Peso (kg)${wod.repScheme && wod.repScheme > 1 ? ` · ${wod.repScheme}RM` : ''}`}>
            <Input type="number" step={0.5} min={0} value={weight} onChange={(e) => setWeight(e.target.value)} required />
          </Field>
        )}
        {wod.scoreType === 'Reps' && (
          <Field label="Repeticiones">
            <Input type="number" min={0} value={reps} onChange={(e) => setReps(e.target.value)} required />
          </Field>
        )}

        <Field label="División">
          <div className="flex gap-2">
            {(['RX', 'Scaled'] as Division[]).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDivision(d)}
                className={cn('h-10 flex-1 rounded-xl border text-sm font-semibold transition', division === d ? 'border-brand bg-brand text-[#0b0b0b]' : 'border-white/10 text-slate-300 hover:bg-white/5')}
              >
                {d}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Notas" className="sm:col-span-2">
          <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Escalamientos, pesos usados, sensaciones…" />
        </Field>
        {wod.scoreType === 'Load' && !!numOrNull(weight) && !!wod.exerciseName && (
          <p className="text-xs text-slate-400 sm:col-span-2">
            Si {fmtNumber(numOrNull(weight) ?? 0)} kg supera tu marca en {wod.exerciseName}, se registrará como PR automáticamente.
          </p>
        )}
        <div className="flex justify-end sm:col-span-2">
          <Button type="submit" loading={saving}>
            {mine && !staff ? 'Actualizar resultado' : 'Guardar resultado'}
          </Button>
        </div>
      </form>
    </Card>
  );
}

export default function WodDetailPage() {
  const { id } = useParams<{ id: string }>();
  return <WodDetail key={id} id={id} />;
}
