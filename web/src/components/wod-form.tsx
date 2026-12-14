'use client';

import { useState, type FormEvent } from 'react';
import { useToast } from './toast';
import { Button, Checkbox, Field, Input, Modal, Select, Textarea } from './ui';
import { api, useApi } from '@/lib/api';
import { todayIso } from '@/lib/format';
import { enumOptions, scoreTypeLabel, wodLevelLabel, wodTypeLabel } from '@/lib/labels';
import type { Exercise, SaveWodRequest, ScoreType, Wod, WodLevel, WodType } from '@/lib/types';
import { numOrNull } from '@/lib/validation';

export type WodDraft = Partial<SaveWodRequest> & { exerciseName?: string | null };

/** Alta / edición de WOD. Si se pasa `wod` se edita; si se pasa `draft` se precarga (p. ej. desde el generador IA). */
export function WodFormModal({
  open,
  onClose,
  onSaved,
  wod,
  draft,
  defaultDate,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (wod: Wod) => void;
  wod?: Wod | null;
  draft?: WodDraft | null;
  defaultDate?: string;
}) {
  const toast = useToast();
  const exercises = useApi<Exercise[]>(open ? '/api/exercises' : null);
  const src: WodDraft = wod ?? draft ?? {};
  const [date, setDate] = useState(src.date ?? defaultDate ?? todayIso());
  const [name, setName] = useState(src.name ?? '');
  const [type, setType] = useState<WodType>(src.type ?? 'Metcon');
  const [description, setDescription] = useState(src.description ?? '');
  const [timeCap, setTimeCap] = useState(src.timeCapMinutes != null ? String(src.timeCapMinutes) : '');
  const [level, setLevel] = useState<WodLevel>(src.level ?? 'All');
  const [scoreType, setScoreType] = useState<ScoreType>(src.scoreType ?? 'ForTime');
  const [exerciseId, setExerciseId] = useState(src.exerciseId != null ? String(src.exerciseId) : '');
  const [repScheme, setRepScheme] = useState(src.repScheme != null ? String(src.repScheme) : '');
  const [sortOrder, setSortOrder] = useState(String(src.sortOrder ?? 0));
  const [isPublished, setIsPublished] = useState(src.isPublished ?? true);
  const [saving, setSaving] = useState(false);

  const exerciseOptions = (exercises.data ?? [])
    .filter((e) => (scoreType === 'Load' ? e.unit === 'Kg' : scoreType === 'Reps' ? e.unit === 'Reps' : true))
    .map((e) => ({ value: String(e.id), label: `${e.name} (${e.unit === 'Kg' ? 'kg' : 'reps'})` }));
  const linkable = scoreType === 'Load' || scoreType === 'Reps';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const body: SaveWodRequest = {
      date,
      name: name.trim(),
      type,
      description: description.trim(),
      timeCapMinutes: numOrNull(timeCap),
      level,
      scoreType,
      exerciseId: linkable && exerciseId ? Number(exerciseId) : null,
      repScheme: scoreType === 'Load' ? numOrNull(repScheme) : null,
      sortOrder: Number(sortOrder) || 0,
      isPublished,
      aiGenerated: wod?.aiGenerated ?? draft?.aiGenerated ?? false,
    };
    try {
      const saved = wod ? await api<Wod>(`/api/wods/${wod.id}`, { method: 'PUT', body }) : await api<Wod>('/api/wods', { method: 'POST', body });
      toast.success(wod ? 'WOD actualizado' : 'WOD programado', `${saved.name} · ${saved.date}`);
      onSaved(saved);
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
      size="xl"
      title={wod ? `Editar WOD · ${wod.name}` : 'Programar WOD'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="wod-form" loading={saving}>
            {wod ? 'Guardar cambios' : 'Guardar WOD'}
          </Button>
        </>
      }
    >
      <form id="wod-form" onSubmit={submit} className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Fecha">
              <Input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label="Orden en el día" hint="0 = primero">
              <Input type="number" min={0} max={20} value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
            </Field>
          </div>
          <Field label="Nombre">
            <Input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder='Ej. "Fran", "Back Squat 5×3"' />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tipo">
              <Select value={type} onChange={(e) => setType(e.target.value as WodType)} options={enumOptions(wodTypeLabel)} />
            </Field>
            <Field label="Nivel">
              <Select value={level} onChange={(e) => setLevel(e.target.value as WodLevel)} options={enumOptions(wodLevelLabel)} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Puntuación">
              <Select value={scoreType} onChange={(e) => setScoreType(e.target.value as ScoreType)} options={enumOptions(scoreTypeLabel)} />
            </Field>
            <Field label="Time cap (min)">
              <Input type="number" min={1} max={240} value={timeCap} onChange={(e) => setTimeCap(e.target.value)} />
            </Field>
          </div>
          {linkable && (
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-brand/20 bg-brand/[0.04] p-3">
              <Field label="Movimiento para PR" hint="Detecta PRs automáticamente" className="col-span-2 sm:col-span-1">
                <Select value={exerciseId} onChange={(e) => setExerciseId(e.target.value)} placeholder="Ninguno" options={exerciseOptions} />
              </Field>
              {scoreType === 'Load' && (
                <Field label="Esquema (RM)" hint="1 = 1RM, 3 = 3RM…" className="col-span-2 sm:col-span-1">
                  <Input type="number" min={1} max={20} value={repScheme} onChange={(e) => setRepScheme(e.target.value)} placeholder="1" />
                </Field>
              )}
            </div>
          )}
          <Checkbox label="Publicado (visible para los atletas)" checked={isPublished} onChange={setIsPublished} />
        </div>
        <Field label="Descripción (como en la pizarra)">
          <Textarea
            required
            rows={14}
            maxLength={5000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="marker !bg-[#f4f4ef] text-[15px] leading-7 !text-[#111827]"
            placeholder={'21-15-9\nThrusters (43/30 kg)\nPull-ups'}
          />
        </Field>
      </form>
    </Modal>
  );
}
