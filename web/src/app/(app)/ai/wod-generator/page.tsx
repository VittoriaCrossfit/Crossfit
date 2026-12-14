'use client';

import { CalendarPlus, Clock, Pencil, RefreshCw, Sparkles, Wand2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { RequireRole } from '@/components/shell';
import { useToast } from '@/components/toast';
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, PageHeader, Select } from '@/components/ui';
import { WodFormModal, type WodDraft } from '@/components/wod-form';
import { AiTag } from '@/components/widgets';
import { api, useApi } from '@/lib/api';
import { addDays, todayIso } from '@/lib/format';
import { enumOptions, goalLabel, scoreTypeLabel, wodLevelLabel, wodTypeLabel } from '@/lib/labels';
import type { AiStatus, GenerateWodResponse, Wod, WodGoal, WodLevel, WodType } from '@/lib/types';

function Generator() {
  const toast = useToast();
  const router = useRouter();
  const status = useApi<AiStatus>('/api/ai/status');
  const [level, setLevel] = useState<WodLevel>('All');
  const [minutes, setMinutes] = useState('20');
  const [goal, setGoal] = useState<WodGoal>('General');
  const [type, setType] = useState<WodType | ''>('');
  const [equipment, setEquipment] = useState('');
  const [date, setDate] = useState(addDays(todayIso(), 1));
  const [result, setResult] = useState<GenerateWodResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editOpen, setEditOpen] = useState(false);

  const generate = async (e?: FormEvent) => {
    e?.preventDefault();
    setLoading(true);
    try {
      const res = await api<GenerateWodResponse>('/api/ai/wod-generator', {
        method: 'POST',
        body: { level, durationMinutes: Number(minutes), goal, type: type || null, equipment: equipment.trim() || null, date },
      });
      setResult(res);
    } catch (err) {
      toast.error(err);
    } finally {
      setLoading(false);
    }
  };

  const draft: WodDraft | null = result
    ? {
        date,
        name: result.wod.name,
        type: result.wod.type,
        description: `${result.wod.description}${result.wod.coachNotes ? `\n\nNotas del coach:\n${result.wod.coachNotes}` : ''}`,
        timeCapMinutes: result.wod.timeCapMinutes ?? null,
        level: result.wod.level,
        scoreType: result.wod.scoreType,
        exerciseId: result.exerciseId ?? null,
        repScheme: result.wod.repScheme ?? null,
        sortOrder: 0,
        isPublished: false,
        aiGenerated: true,
      }
    : null;

  const saveDirect = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      const saved = await api<Wod>('/api/wods', { method: 'POST', body: draft });
      toast.success('WOD guardado como borrador', 'Revísalo y publícalo desde la pizarra.');
      router.push(`/wods/${saved.id}`);
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Generador de WOD con IA"
        subtitle="Propone un entrenamiento según nivel, tiempo y objetivo. Siempre se guarda como borrador para que el coach lo revise."
        actions={status.data ? <Badge tone={status.data.azureOpenAi ? 'brand' : 'neutral'} icon={<Sparkles className="h-3 w-3" />}>Motor: {status.data.engine}</Badge> : undefined}
      />

      <div className="grid gap-5 xl:grid-cols-[380px_minmax(0,1fr)]">
        <Card className="h-fit">
          <CardHeader title="Parámetros" icon={<Wand2 className="h-4 w-4" />} />
          <form onSubmit={generate} className="space-y-4 p-4 sm:p-5">
            <Field label="Nivel de los atletas">
              <Select value={level} onChange={(e) => setLevel(e.target.value as WodLevel)} options={enumOptions(wodLevelLabel)} />
            </Field>
            <Field label="Duración (minutos)" hint="Entre 5 y 90 minutos">
              <Input type="number" min={5} max={90} required value={minutes} onChange={(e) => setMinutes(e.target.value)} />
            </Field>
            <Field label="Objetivo">
              <Select value={goal} onChange={(e) => setGoal(e.target.value as WodGoal)} options={enumOptions(goalLabel)} />
            </Field>
            <Field label="Tipo de WOD">
              <Select value={type} onChange={(e) => setType(e.target.value as WodType | '')} placeholder="Que decida la IA" options={enumOptions(wodTypeLabel)} />
            </Field>
            <Field label="Equipo disponible" hint="Opcional. Ej. barras, kettlebells, remo, sin cuerdas">
              <Input maxLength={300} value={equipment} onChange={(e) => setEquipment(e.target.value)} />
            </Field>
            <Field label="Fecha del WOD">
              <Input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Button type="submit" className="w-full" loading={loading} icon={<Sparkles className="h-4 w-4" />}>
              Generar WOD
            </Button>
          </form>
        </Card>

        <div>
          {!result ? (
            <Card>
              <EmptyState
                icon={<Sparkles className="h-6 w-6" />}
                title="Configura los parámetros y genera una propuesta."
                text="Puedes regenerar cuantas veces quieras, editarla antes de guardarla y luego publicarla en la pizarra."
              />
            </Card>
          ) : (
            <div className="space-y-4">
              <article className="whiteboard overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-[#111827] px-5 py-3">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-brand px-2 py-0.5 text-xs font-bold uppercase text-[#0b0b0b]">{wodTypeLabel[result.wod.type]}</span>
                    <span className="text-xs uppercase text-slate-300">{wodLevelLabel[result.wod.level]}</span>
                  </div>
                  <AiTag source={result.wod.source} />
                </div>
                <div className="px-6 py-5">
                  <h2 className="marker text-3xl font-bold uppercase text-[#111827]">{result.wod.name}</h2>
                  <pre className="marker mt-3 whitespace-pre-wrap text-lg leading-8 text-[#1f2937]">{result.wod.description}</pre>
                </div>
                <div className="flex flex-wrap gap-x-5 gap-y-1 border-t border-black/10 bg-white/60 px-6 py-3 text-sm text-[#374151]">
                  <span>
                    <strong>Puntuación:</strong> {scoreTypeLabel[result.wod.scoreType]}
                  </span>
                  {result.wod.timeCapMinutes && (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-4 w-4" aria-hidden /> {result.wod.timeCapMinutes} min
                    </span>
                  )}
                  {result.wod.exerciseName && <span>PR: {result.wod.exerciseName}</span>}
                </div>
              </article>
              {result.wod.coachNotes && (
                <Card className="card-pad">
                  <p className="text-xs font-semibold uppercase tracking-wider text-brand">Notas para el coach</p>
                  <p className="mt-2 whitespace-pre-line text-sm text-slate-300">{result.wod.coachNotes}</p>
                </Card>
              )}
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" icon={<RefreshCw className="h-4 w-4" />} loading={loading} onClick={() => generate()}>
                  Generar otra opción
                </Button>
                <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => setEditOpen(true)}>
                  Editar antes de guardar
                </Button>
                <Button icon={<CalendarPlus className="h-4 w-4" />} loading={saving} onClick={saveDirect}>
                  Guardar como borrador
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {editOpen && draft && (
        <WodFormModal
          open
          draft={draft}
          onClose={() => setEditOpen(false)}
          onSaved={(saved) => {
            setEditOpen(false);
            router.push(`/wods/${saved.id}`);
          }}
        />
      )}
    </div>
  );
}

export default function WodGeneratorPage() {
  return (
    <RequireRole roles={['Admin', 'Coach']}>
      <Generator />
    </RequireRole>
  );
}
