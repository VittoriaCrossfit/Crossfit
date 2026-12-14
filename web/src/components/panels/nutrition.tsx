'use client';

import { Camera, FileDown, FileText, GitCompareArrows, LineChart, ListChecks, MessageSquareText, Pencil, Plus, Power, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { MiniTrend } from '@/components/charts';
import { useToast } from '@/components/toast';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorBox, Field, Input, Loading, Modal, Select, StatTile, TableWrap, Tabs, Textarea, cn } from '@/components/ui';
import { api, del, post, qs, useApi } from '@/lib/api';
import { assetUrl } from '@/lib/config';
import { fmtDate, fmtDateShort, fmtNumber, fmtSigned, timeAgo, todayIso } from '@/lib/format';
import type { Comparison, Diet, Evaluation, NutritionNote, WeightPoint } from '@/lib/types';
import { numOrNull } from '@/lib/validation';
import { PhotosPanel } from './photos';

type Tab = 'summary' | 'evaluations' | 'compare' | 'photos' | 'diet' | 'notes';

/**
 * Nutrición de un atleta: evolución, evaluaciones corporales, comparación, fotos, dieta y observaciones.
 * canEdit = nutrióloga o administrador. canUploadPhotos = además el propio atleta.
 */
export function NutritionPanel({ athleteId, canEdit = false, canUploadPhotos = false }: { athleteId?: string; canEdit?: boolean; canUploadPhotos?: boolean }) {
  const [tab, setTab] = useState<Tab>('summary');
  return (
    <div className="space-y-4">
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'summary', label: 'Evolución', icon: <LineChart className="h-4 w-4" /> },
          { id: 'evaluations', label: 'Evaluaciones', icon: <ListChecks className="h-4 w-4" /> },
          { id: 'compare', label: 'Comparar', icon: <GitCompareArrows className="h-4 w-4" /> },
          { id: 'photos', label: 'Fotos', icon: <Camera className="h-4 w-4" /> },
          { id: 'diet', label: 'Plan de alimentación', icon: <FileText className="h-4 w-4" /> },
          { id: 'notes', label: 'Observaciones', icon: <MessageSquareText className="h-4 w-4" /> },
        ]}
      />
      {tab === 'summary' && <SummaryTab athleteId={athleteId} />}
      {tab === 'evaluations' && <EvaluationsTab athleteId={athleteId} canEdit={canEdit} />}
      {tab === 'compare' && <CompareTab athleteId={athleteId} />}
      {tab === 'photos' && <PhotosPanel athleteId={athleteId} canUpload={canUploadPhotos} canDelete={canUploadPhotos} />}
      {tab === 'diet' && <DietTab athleteId={athleteId} canEdit={canEdit} />}
      {tab === 'notes' && <NotesTab athleteId={athleteId} canEdit={canEdit} />}
    </div>
  );
}

// ---------------------------------------------------------------- Evolución
function SummaryTab({ athleteId }: { athleteId?: string }) {
  const evals = useApi<Evaluation[]>(`/api/nutrition/evaluations${qs({ athleteId })}`);
  const history = useApi<WeightPoint[]>(`/api/nutrition/weight-history${qs({ athleteId, months: 12 })}`);

  if (evals.isLoading || history.isLoading) return <Loading />;
  if (evals.error) return <ErrorBox error={evals.error} />;
  const last = evals.data?.[0];
  if (!last) return <Card><EmptyState title="Sin evaluaciones corporales" text="La nutrióloga registrará aquí peso, composición corporal y medidas." /></Card>;

  const points = (history.data ?? []).map((p) => ({
    label: fmtDateShort(p.date),
    weight: p.weightKg,
    fat: p.bodyFatPct ?? null,
    muscle: p.muscleMassKg ?? null,
    bmi: p.bmi ?? null,
  }));
  const first = history.data?.[0];
  const ch = (a?: number | null, b?: number | null) => (a != null && b != null ? Math.round((b - a) * 10) / 10 : null);

  const measures: [string, number | null | undefined][] = [
    ['Cuello', last.neckCm],
    ['Pecho', last.chestCm],
    ['Cintura', last.waistCm],
    ['Abdomen', last.abdomenCm],
    ['Cadera', last.hipCm],
    ['Brazo', last.armCm],
    ['Muslo', last.thighCm],
    ['Pantorrilla', last.calfCm],
  ];

  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-500">
        Última evaluación: {fmtDate(last.evaluationDate)} {last.nutritionistName ? `· ${last.nutritionistName}` : ''}
      </p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatTile label="Peso" value={fmtNumber(last.weightKg)} unit="kg" hint={last.weightDelta != null ? `${fmtSigned(last.weightDelta, 1, ' kg')} vs anterior` : undefined} />
        <StatTile label="IMC" value={last.bmi != null ? fmtNumber(last.bmi) : '—'} hint={last.bmiCategory ?? undefined} />
        <StatTile label="Grasa corporal" value={last.bodyFatPct != null ? fmtNumber(last.bodyFatPct) : '—'} unit="%" delta={last.bodyFatDelta} upIsGood={false} deltaLabel="pp" />
        <StatTile label="Masa muscular" value={last.muscleMassKg != null ? fmtNumber(last.muscleMassKg) : '—'} unit="kg" delta={last.muscleDelta} deltaLabel="kg" />
        <StatTile label="Grasa visceral" value={last.visceralFat != null ? fmtNumber(last.visceralFat) : '—'} hint="nivel" />
        <StatTile label="Agua corporal" value={last.bodyWaterPct != null ? fmtNumber(last.bodyWaterPct) : '—'} unit="%" />
      </div>

      <Card className="card-pad">
        <h3 className="text-sm font-semibold text-slate-100">Evolución de los últimos 12 meses</h3>
        <p className="mb-3 text-xs text-slate-400">Una gráfica por métrica, cada una con su propia escala</p>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <MiniTrend title="Peso" data={points} dataKey="weight" unit="kg" current={last.weightKg} change={ch(first?.weightKg, last.weightKg)} lowerIsBetter />
          <MiniTrend title="Grasa corporal" data={points} dataKey="fat" unit="%" current={last.bodyFatPct} change={ch(first?.bodyFatPct, last.bodyFatPct)} lowerIsBetter />
          <MiniTrend title="Masa muscular" data={points} dataKey="muscle" unit="kg" current={last.muscleMassKg} change={ch(first?.muscleMassKg, last.muscleMassKg)} />
          <MiniTrend title="IMC" data={points} dataKey="bmi" current={last.bmi} change={ch(first?.bmi, last.bmi)} lowerIsBetter />
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Medidas corporales" subtitle="Última evaluación (cm)" />
          <div className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-4">
            {measures.map(([label, v]) => (
              <div key={label} className="rounded-lg bg-white/[0.03] px-3 py-2">
                <p className="text-[11px] text-slate-500">{label}</p>
                <p className="num text-sm font-semibold text-slate-100">{v != null ? fmtNumber(v) : '—'}</p>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <CardHeader title="Otros datos" />
          <div className="grid grid-cols-2 gap-2 p-4">
            <div className="rounded-lg bg-white/[0.03] px-3 py-2">
              <p className="text-[11px] text-slate-500">Masa ósea</p>
              <p className="num text-sm font-semibold text-slate-100">{last.boneMassKg != null ? `${fmtNumber(last.boneMassKg)} kg` : '—'}</p>
            </div>
            <div className="rounded-lg bg-white/[0.03] px-3 py-2">
              <p className="text-[11px] text-slate-500">Metabolismo basal</p>
              <p className="num text-sm font-semibold text-slate-100">{last.basalMetabolismKcal != null ? `${last.basalMetabolismKcal.toLocaleString('es-MX')} kcal` : '—'}</p>
            </div>
            <div className="rounded-lg bg-white/[0.03] px-3 py-2">
              <p className="text-[11px] text-slate-500">Estatura</p>
              <p className="num text-sm font-semibold text-slate-100">{last.heightCm != null ? `${fmtNumber(last.heightCm)} cm` : '—'}</p>
            </div>
            <div className="rounded-lg bg-white/[0.03] px-3 py-2">
              <p className="text-[11px] text-slate-500">Evaluaciones</p>
              <p className="num text-sm font-semibold text-slate-100">{evals.data?.length ?? 0}</p>
            </div>
          </div>
          {last.observations && <p className="mx-4 mb-4 rounded-lg border border-white/[0.06] p-3 text-sm text-slate-300">{last.observations}</p>}
        </Card>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Evaluaciones (CRUD)
function EvaluationsTab({ athleteId, canEdit }: { athleteId?: string; canEdit: boolean }) {
  const toast = useToast();
  const { data, error, isLoading, mutate } = useApi<Evaluation[]>(`/api/nutrition/evaluations${qs({ athleteId })}`);
  const [editing, setEditing] = useState<Evaluation | null>(null);
  const [open, setOpen] = useState(false);

  if (isLoading) return <Loading />;
  if (error) return <ErrorBox error={error} retry={() => mutate()} />;

  const remove = async (e: Evaluation) => {
    if (!window.confirm(`¿Eliminar la evaluación del ${fmtDate(e.evaluationDate)}?`)) return;
    try {
      await del(`/api/nutrition/evaluations/${e.id}`);
      toast.success('Evaluación eliminada');
      void mutate();
    } catch (err) {
      toast.error(err);
    }
  };

  const deltaCell = (v: number | null | undefined, lowerIsBetter: boolean, unit: string) => {
    if (v == null || v === 0) return <span className="text-slate-500">—</span>;
    const good = v < 0 === lowerIsBetter;
    return (
      <span className={cn('text-xs font-medium', good ? 'text-status-goodText' : 'text-red-300')}>
        {v < 0 ? '▼' : '▲'} {fmtSigned(v, 1, unit)}
      </span>
    );
  };

  return (
    <Card>
      <CardHeader
        title="Evaluaciones corporales"
        subtitle={`${data?.length ?? 0} registros`}
        action={
          canEdit && athleteId ? (
            <Button
              size="sm"
              icon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setEditing(null);
                setOpen(true);
              }}
            >
              Nueva evaluación
            </Button>
          ) : undefined
        }
      />
      {(data ?? []).length === 0 ? (
        <EmptyState title="Sin evaluaciones" />
      ) : (
        <TableWrap>
          <table className="table-base mt-3">
            <thead>
              <tr>
                <th>Fecha</th>
                <th className="text-right">Peso</th>
                <th className="text-right">Δ</th>
                <th className="text-right">IMC</th>
                <th className="text-right">% Grasa</th>
                <th className="text-right">Δ</th>
                <th className="text-right">Músculo</th>
                <th className="text-right">Δ</th>
                <th className="text-right">Cintura</th>
                <th>Nutrióloga</th>
                {canEdit && <th />}
              </tr>
            </thead>
            <tbody>
              {(data ?? []).map((e) => (
                <tr key={e.id} title={e.observations ?? undefined}>
                  <td className="num whitespace-nowrap">{fmtDate(e.evaluationDate)}</td>
                  <td className="num text-right font-medium text-white">{fmtNumber(e.weightKg)} kg</td>
                  <td className="text-right">{deltaCell(e.weightDelta, true, ' kg')}</td>
                  <td className="num text-right">{e.bmi != null ? fmtNumber(e.bmi) : '—'}</td>
                  <td className="num text-right">{e.bodyFatPct != null ? `${fmtNumber(e.bodyFatPct)}%` : '—'}</td>
                  <td className="text-right">{deltaCell(e.bodyFatDelta, true, ' pp')}</td>
                  <td className="num text-right">{e.muscleMassKg != null ? `${fmtNumber(e.muscleMassKg)} kg` : '—'}</td>
                  <td className="text-right">{deltaCell(e.muscleDelta, false, ' kg')}</td>
                  <td className="num text-right">{e.waistCm != null ? `${fmtNumber(e.waistCm)} cm` : '—'}</td>
                  <td className="text-xs text-slate-400">{e.nutritionistName ?? '—'}</td>
                  {canEdit && (
                    <td className="whitespace-nowrap text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(e);
                          setOpen(true);
                        }}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-white"
                        aria-label="Editar evaluación"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={() => remove(e)} className="rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-red-300" aria-label="Eliminar evaluación">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
      {canEdit && athleteId && open && (
        <EvaluationModal
          athleteId={athleteId}
          evaluation={editing}
          lastHeight={data?.[0]?.heightCm ?? null}
          onClose={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            void mutate();
            toast.success(editing ? 'Evaluación actualizada' : 'Evaluación registrada', 'El atleta recibió una notificación.');
          }}
        />
      )}
    </Card>
  );
}

const EVAL_FIELDS = [
  { key: 'bodyFatPct', label: '% Grasa corporal', step: 0.1, group: 'comp' },
  { key: 'muscleMassKg', label: 'Masa muscular (kg)', step: 0.1, group: 'comp' },
  { key: 'visceralFat', label: 'Grasa visceral (nivel)', step: 0.5, group: 'comp' },
  { key: 'bodyWaterPct', label: 'Agua corporal (%)', step: 0.1, group: 'comp' },
  { key: 'boneMassKg', label: 'Masa ósea (kg)', step: 0.1, group: 'comp' },
  { key: 'basalMetabolismKcal', label: 'Metabolismo basal (kcal)', step: 1, group: 'comp' },
  { key: 'neckCm', label: 'Cuello', step: 0.1, group: 'cm' },
  { key: 'chestCm', label: 'Pecho', step: 0.1, group: 'cm' },
  { key: 'waistCm', label: 'Cintura', step: 0.1, group: 'cm' },
  { key: 'abdomenCm', label: 'Abdomen', step: 0.1, group: 'cm' },
  { key: 'hipCm', label: 'Cadera', step: 0.1, group: 'cm' },
  { key: 'armCm', label: 'Brazo', step: 0.1, group: 'cm' },
  { key: 'thighCm', label: 'Muslo', step: 0.1, group: 'cm' },
  { key: 'calfCm', label: 'Pantorrilla', step: 0.1, group: 'cm' },
] as const;

type EvalKey = (typeof EVAL_FIELDS)[number]['key'];

function EvaluationModal({
  athleteId,
  evaluation,
  lastHeight,
  onClose,
  onSaved,
}: {
  athleteId: string;
  evaluation: Evaluation | null;
  lastHeight: number | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const str = (v: number | null | undefined) => (v == null ? '' : String(v));
  const [date, setDate] = useState(evaluation?.evaluationDate ?? todayIso());
  const [weight, setWeight] = useState(str(evaluation?.weightKg));
  const [height, setHeight] = useState(str(evaluation?.heightCm ?? lastHeight));
  const [values, setValues] = useState<Record<EvalKey, string>>(() => {
    const init = {} as Record<EvalKey, string>;
    EVAL_FIELDS.forEach((f) => {
      init[f.key] = str(evaluation ? evaluation[f.key] : null);
    });
    return init;
  });
  const [observations, setObservations] = useState(evaluation?.observations ?? '');
  const [saving, setSaving] = useState(false);

  const w = numOrNull(weight);
  const h = numOrNull(height);
  const bmi = w && h ? w / ((h / 100) * (h / 100)) : null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const body: Record<string, unknown> = {
      athleteId,
      evaluationDate: date,
      weightKg: w,
      heightCm: h,
      observations: observations.trim() || null,
    };
    EVAL_FIELDS.forEach((f) => {
      const n = numOrNull(values[f.key]);
      body[f.key] = f.key === 'basalMetabolismKcal' && n !== null ? Math.round(n) : n;
    });
    try {
      if (evaluation) await api(`/api/nutrition/evaluations/${evaluation.id}`, { method: 'PUT', body });
      else await api('/api/nutrition/evaluations', { method: 'POST', body });
      onSaved();
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  const renderGroup = (group: 'comp' | 'cm') => (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {EVAL_FIELDS.filter((f) => f.group === group).map((f) => (
        <Field key={f.key} label={f.label}>
          <Input type="number" step={f.step} min={0} value={values[f.key]} onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))} />
        </Field>
      ))}
    </div>
  );

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={evaluation ? `Editar evaluación del ${fmtDate(evaluation.evaluationDate)}` : 'Nueva evaluación corporal'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="eval-form" loading={saving}>
            Guardar evaluación
          </Button>
        </>
      }
    >
      <form id="eval-form" onSubmit={submit} className="space-y-5">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Fecha">
            <Input type="date" max={todayIso()} required value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Peso (kg)">
            <Input type="number" step={0.1} min={20} max={350} required value={weight} onChange={(e) => setWeight(e.target.value)} />
          </Field>
          <Field label="Estatura (cm)">
            <Input type="number" step={0.1} min={100} max={250} value={height} onChange={(e) => setHeight(e.target.value)} />
          </Field>
          <div className="flex items-end">
            <div className="w-full rounded-xl border border-brand/30 bg-brand/5 px-3 py-2">
              <p className="text-[11px] text-slate-400">IMC calculado</p>
              <p className="text-lg font-semibold text-white">{bmi ? fmtNumber(bmi) : '—'}</p>
            </div>
          </div>
        </div>
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-brand">Composición corporal</p>
          {renderGroup('comp')}
        </div>
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-brand">Medidas corporales (cm)</p>
          {renderGroup('cm')}
        </div>
        <Field label="Observaciones">
          <Textarea rows={3} value={observations} onChange={(e) => setObservations(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- Comparación
function CompareTab({ athleteId }: { athleteId?: string }) {
  const evals = useApi<Evaluation[]>(`/api/nutrition/evaluations${qs({ athleteId })}`);
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const enough = (evals.data?.length ?? 0) >= 2;
  const cmp = useApi<Comparison>(enough ? `/api/nutrition/compare${qs({ athleteId, fromId, toId })}` : null);

  if (evals.isLoading) return <Loading />;
  if (!enough) return <Card><EmptyState icon={<GitCompareArrows className="h-6 w-6" />} title="Se necesitan al menos dos evaluaciones para comparar." /></Card>;

  const options = (evals.data ?? []).map((e) => ({ value: e.id, label: `${fmtDate(e.evaluationDate)} · ${fmtNumber(e.weightKg)} kg` }));
  const c = cmp.data;

  return (
    <Card>
      <CardHeader title="Comparación entre evaluaciones" subtitle={c ? `${c.days} días entre ${fmtDate(c.from.evaluationDate)} y ${fmtDate(c.to.evaluationDate)}` : undefined} />
      <div className="grid gap-3 p-4 sm:grid-cols-2 sm:p-5">
        <Field label="Evaluación inicial">
          <Select value={fromId || c?.from.id || ''} onChange={(e) => setFromId(e.target.value)} options={options} />
        </Field>
        <Field label="Evaluación final">
          <Select value={toId || c?.to.id || ''} onChange={(e) => setToId(e.target.value)} options={options} />
        </Field>
      </div>
      {cmp.isLoading ? (
        <Loading />
      ) : cmp.error ? (
        <div className="px-5 pb-5">
          <ErrorBox error={cmp.error} />
        </div>
      ) : c ? (
        <TableWrap>
          <table className="table-base">
            <thead>
              <tr>
                <th>Métrica</th>
                <th className="text-right">Inicial</th>
                <th className="text-right">Final</th>
                <th className="text-right">Cambio</th>
                <th className="text-right">%</th>
                <th>Lectura</th>
              </tr>
            </thead>
            <tbody>
              {c.metrics.map((m) => {
                const good = m.change == null || m.change === 0 ? null : m.change < 0 === m.lowerIsBetter;
                return (
                  <tr key={m.key}>
                    <td className="font-medium">{m.label}</td>
                    <td className="num text-right text-slate-400">{m.from != null ? `${fmtNumber(m.from)} ${m.unit}` : '—'}</td>
                    <td className="num text-right text-white">{m.to != null ? `${fmtNumber(m.to)} ${m.unit}` : '—'}</td>
                    <td className="num text-right">{m.change != null ? fmtSigned(m.change, 1, m.unit ? ` ${m.unit}` : '') : '—'}</td>
                    <td className="num text-right text-slate-400">{m.changePct != null ? fmtSigned(m.changePct, 1, '%') : '—'}</td>
                    <td>
                      {good === null ? (
                        <Badge>Sin cambio</Badge>
                      ) : good ? (
                        <Badge tone="good">▲ Mejora</Badge>
                      ) : (
                        <Badge tone="critical">▼ Retroceso</Badge>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
      ) : null}
    </Card>
  );
}

// ---------------------------------------------------------------- Dieta
function DietTab({ athleteId, canEdit }: { athleteId?: string; canEdit: boolean }) {
  const toast = useToast();
  const { data, error, isLoading, mutate } = useApi<Diet[]>(`/api/nutrition/diets${qs({ athleteId })}`);
  const [open, setOpen] = useState(false);

  if (isLoading) return <Loading />;
  if (error) return <ErrorBox error={error} retry={() => mutate()} />;

  const toggle = async (d: Diet) => {
    try {
      await post(`/api/nutrition/diets/${d.id}/toggle`);
      void mutate();
    } catch (err) {
      toast.error(err);
    }
  };
  const remove = async (d: Diet) => {
    if (!window.confirm(`¿Eliminar el plan "${d.title}"?`)) return;
    try {
      await del(`/api/nutrition/diets/${d.id}`);
      toast.success('Plan eliminado');
      void mutate();
    } catch (err) {
      toast.error(err);
    }
  };

  const list = data ?? [];
  return (
    <div className="space-y-4">
      {canEdit && athleteId && (
        <div className="flex justify-end">
          <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setOpen(true)}>
            Asignar plan
          </Button>
        </div>
      )}
      {list.length === 0 ? (
        <Card>
          <EmptyState icon={<FileText className="h-6 w-6" />} title="No hay planes de alimentación asignados." />
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {list.map((d) => (
            <Card key={d.id} className={cn('card-pad', d.isActive && 'ring-1 ring-brand/40')}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate text-base font-semibold text-white">{d.title}</h3>
                    {d.isActive ? <Badge tone="good">Activo</Badge> : <Badge>Inactivo</Badge>}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {fmtDate(d.startDate)}
                    {d.endDate ? ` – ${fmtDate(d.endDate)}` : ' · sin fecha de fin'}
                    {d.nutritionistName ? ` · ${d.nutritionistName}` : ''}
                  </p>
                </div>
                {canEdit && (
                  <div className="flex shrink-0 gap-1">
                    <button type="button" onClick={() => toggle(d)} className="rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-white" aria-label={d.isActive ? 'Desactivar' : 'Activar'} title={d.isActive ? 'Desactivar' : 'Activar'}>
                      <Power className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={() => remove(d)} className="rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-red-300" aria-label="Eliminar plan">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
              {d.description && <p className="mt-3 whitespace-pre-line text-sm text-slate-300">{d.description}</p>}
              {d.fileUrl && (
                <a
                  href={assetUrl(d.fileUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-sm text-slate-200 transition hover:border-brand/40 hover:text-brand"
                >
                  <FileDown className="h-4 w-4" aria-hidden /> {d.fileName ?? 'Descargar plan'}
                </a>
              )}
            </Card>
          ))}
        </div>
      )}
      {canEdit && athleteId && (
        <DietModal
          open={open}
          athleteId={athleteId}
          onClose={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            void mutate();
            toast.success('Plan asignado', 'El atleta recibió una notificación.');
          }}
        />
      )}
    </div>
  );
}

function DietModal({ open, athleteId, onClose, onSaved }: { open: boolean; athleteId: string; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [start, setStart] = useState(todayIso());
  const [end, setEnd] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const form = new FormData();
      form.append('AthleteId', athleteId);
      form.append('Title', title.trim());
      if (description.trim()) form.append('Description', description.trim());
      form.append('StartDate', start);
      if (end) form.append('EndDate', end);
      if (file) form.append('File', file);
      await api('/api/nutrition/diets', { method: 'POST', form });
      setTitle('');
      setDescription('');
      setFile(null);
      onSaved();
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
      title="Asignar plan de alimentación"
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="diet-form" loading={saving}>
            Asignar
          </Button>
        </>
      }
    >
      <form id="diet-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Título" className="sm:col-span-2">
          <Input required maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ej. Déficit moderado · 2,100 kcal" />
        </Field>
        <Field label="Indicaciones" className="sm:col-span-2">
          <Textarea rows={5} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Distribución de macros, horarios, suplementación…" />
        </Field>
        <Field label="Inicio">
          <Input type="date" required value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field label="Fin (opcional)">
          <Input type="date" min={start} value={end} onChange={(e) => setEnd(e.target.value)} />
        </Field>
        <Field label="Archivo (PDF, Word o imagen)" className="sm:col-span-2" hint="Al asignarlo, el plan activo anterior se desactiva.">
          <Input type="file" accept=".pdf,.doc,.docx,image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </Field>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- Observaciones
function NotesTab({ athleteId, canEdit }: { athleteId?: string; canEdit: boolean }) {
  const toast = useToast();
  const { data, error, isLoading, mutate } = useApi<NutritionNote[]>(`/api/nutrition/notes${qs({ athleteId })}`);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  if (isLoading) return <Loading />;
  if (error) return <ErrorBox error={error} retry={() => mutate()} />;

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!note.trim() || !athleteId) return;
    setSaving(true);
    try {
      await api('/api/nutrition/notes', { method: 'POST', body: { athleteId, note: note.trim(), noteDate: todayIso() } });
      setNote('');
      void mutate();
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (n: NutritionNote) => {
    if (!window.confirm('¿Eliminar esta observación?')) return;
    try {
      await del(`/api/nutrition/notes/${n.id}`);
      void mutate();
    } catch (err) {
      toast.error(err);
    }
  };

  return (
    <Card>
      <CardHeader title="Observaciones nutricionales" subtitle="Seguimiento, hábitos y acuerdos con el atleta" />
      {canEdit && athleteId && (
        <form onSubmit={add} className="flex flex-col gap-2 p-4 sm:flex-row sm:p-5">
          <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Escribe una observación…" className="flex-1" />
          <Button type="submit" loading={saving} disabled={!note.trim()} className="sm:self-end">
            Agregar
          </Button>
        </form>
      )}
      {(data ?? []).length === 0 ? (
        <EmptyState title="Sin observaciones" />
      ) : (
        <ul className="divide-y divide-white/[0.04]">
          {(data ?? []).map((n) => (
            <li key={n.id} className="flex gap-3 px-4 py-3 sm:px-5">
              <div className="min-w-0 flex-1">
                <p className="whitespace-pre-line text-sm text-slate-200">{n.note}</p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {fmtDate(n.noteDate)} · {n.authorName ?? 'Nutrición'} · {timeAgo(n.createdAt)}
                </p>
              </div>
              {canEdit && (
                <button type="button" onClick={() => remove(n)} className="self-start rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-red-300" aria-label="Eliminar observación">
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
