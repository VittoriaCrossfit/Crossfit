'use client';

import { Camera, Columns2, ImageOff, SlidersHorizontal, Trash2, Upload } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { useToast } from '@/components/toast';
import { Button, Card, CardHeader, EmptyState, ErrorBox, Field, Input, Loading, Modal, Select, Tabs } from '@/components/ui';
import { api, del, qs, useApi } from '@/lib/api';
import { assetUrl } from '@/lib/config';
import { daysBetween, fmtDate, todayIso } from '@/lib/format';
import { angleLabel, enumOptions } from '@/lib/labels';
import type { PhotoAngle, PhotoSet } from '@/lib/types';

const ANGLES: PhotoAngle[] = ['Front', 'LeftProfile', 'RightProfile', 'Back'];

/** Fotos de progreso: galería por fecha y comparación antes/después (lado a lado o con deslizador). */
export function PhotosPanel({ athleteId, canUpload = false, canDelete = false }: { athleteId?: string; canUpload?: boolean; canDelete?: boolean }) {
  const toast = useToast();
  const { data, error, isLoading, mutate } = useApi<PhotoSet[]>(`/api/photos${qs({ athleteId })}`);
  const sets = useMemo(() => (data ?? []).slice().sort((a, b) => a.date.localeCompare(b.date)), [data]);
  const [beforeDate, setBeforeDate] = useState<string>('');
  const [afterDate, setAfterDate] = useState<string>('');
  const [angle, setAngle] = useState<PhotoAngle>('Front');
  const [mode, setMode] = useState<'side' | 'slider'>('side');
  const [slider, setSlider] = useState(50);
  const [uploadOpen, setUploadOpen] = useState(false);

  if (isLoading) return <Loading />;
  if (error) return <ErrorBox error={error} retry={() => mutate()} />;

  const before = sets.find((s) => s.date === beforeDate) ?? sets[0];
  const after = sets.find((s) => s.date === afterDate) ?? sets[sets.length - 1];
  const beforePhoto = before?.photos.find((p) => p.angle === angle);
  const afterPhoto = after?.photos.find((p) => p.angle === angle);
  const dateOptions = sets.map((s) => ({ value: s.date, label: fmtDate(s.date) }));

  const remove = async (id: string) => {
    if (!window.confirm('¿Eliminar esta foto?')) return;
    try {
      await del(`/api/photos/${id}`);
      toast.success('Foto eliminada');
      void mutate();
    } catch (err) {
      toast.error(err);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title="Comparación antes / después"
          subtitle={before && after && before.date !== after.date ? `${daysBetween(before.date, after.date)} días entre las fotos` : 'Elige dos fechas para comparar'}
          icon={<Camera className="h-4 w-4" />}
          action={
            canUpload ? (
              <Button size="sm" icon={<Upload className="h-4 w-4" />} onClick={() => setUploadOpen(true)}>
                Subir fotos
              </Button>
            ) : undefined
          }
        />
        {sets.length === 0 ? (
          <EmptyState icon={<ImageOff className="h-6 w-6" />} title="Aún no hay fotos de progreso." text="Toma fotos de frente, perfiles y espalda con la misma luz y ropa para comparar tu evolución." />
        ) : (
          <div className="space-y-4 p-4 sm:p-5">
            <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
              <Field label="Antes">
                <Select value={before?.date ?? ''} onChange={(e) => setBeforeDate(e.target.value)} options={dateOptions} />
              </Field>
              <Field label="Después">
                <Select value={after?.date ?? ''} onChange={(e) => setAfterDate(e.target.value)} options={dateOptions} />
              </Field>
              <div className="flex items-end gap-1">
                <Button variant={mode === 'side' ? 'primary' : 'secondary'} size="md" icon={<Columns2 className="h-4 w-4" />} onClick={() => setMode('side')}>
                  Lado a lado
                </Button>
                <Button variant={mode === 'slider' ? 'primary' : 'secondary'} size="md" icon={<SlidersHorizontal className="h-4 w-4" />} onClick={() => setMode('slider')}>
                  Deslizar
                </Button>
              </div>
            </div>
            <Tabs tabs={ANGLES.map((a) => ({ id: a, label: angleLabel[a] }))} value={angle} onChange={setAngle} />

            {mode === 'side' ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  { title: 'Antes', set: before, photo: beforePhoto },
                  { title: 'Después', set: after, photo: afterPhoto },
                ].map(({ title, set, photo }) => (
                  <figure key={title} className="overflow-hidden rounded-xl border border-white/[0.06] bg-black">
                    {photo ? (
                      <img src={assetUrl(photo.url)} alt={`${title} · ${angleLabel[angle]}`} className="aspect-[3/4] w-full object-cover" />
                    ) : (
                      <div className="flex aspect-[3/4] items-center justify-center text-xs text-slate-500">Sin foto de {angleLabel[angle].toLowerCase()}</div>
                    )}
                    <figcaption className="flex items-center justify-between px-3 py-2 text-xs">
                      <span className="font-semibold uppercase tracking-wide text-brand">{title}</span>
                      <span className="text-slate-400">{set ? fmtDate(set.date) : '—'}</span>
                    </figcaption>
                  </figure>
                ))}
              </div>
            ) : beforePhoto && afterPhoto ? (
              <div className="mx-auto max-w-md">
                <div className="relative overflow-hidden rounded-xl border border-white/[0.06] bg-black">
                  <img src={assetUrl(afterPhoto.url)} alt="Después" className="aspect-[3/4] w-full object-cover" />
                  <img
                    src={assetUrl(beforePhoto.url)}
                    alt="Antes"
                    className="absolute inset-0 aspect-[3/4] h-full w-full object-cover"
                    style={{ clipPath: `inset(0 ${100 - slider}% 0 0)` }}
                  />
                  <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-brand" style={{ left: `${slider}%` }} />
                  <span className="absolute left-2 top-2 rounded bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-brand">Antes · {before ? fmtDate(before.date) : ''}</span>
                  <span className="absolute right-2 top-2 rounded bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-brand">Después · {after ? fmtDate(after.date) : ''}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={slider}
                  onChange={(e) => setSlider(Number(e.target.value))}
                  className="mt-3 w-full accent-[#ffc21a]"
                  aria-label="Deslizar entre antes y después"
                />
              </div>
            ) : (
              <p className="py-8 text-center text-sm text-slate-500">Falta la foto de {angleLabel[angle].toLowerCase()} en alguna de las fechas.</p>
            )}
          </div>
        )}
      </Card>

      {sets.length > 0 && (
        <Card>
          <CardHeader title="Galería" subtitle={`${sets.length} sesiones de fotos`} />
          <div className="space-y-5 p-4 sm:p-5">
            {sets
              .slice()
              .reverse()
              .map((s) => (
                <div key={s.date}>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">{fmtDate(s.date)}</p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {ANGLES.map((a) => {
                      const p = s.photos.find((x) => x.angle === a);
                      return (
                        <div key={a} className="group relative overflow-hidden rounded-lg border border-white/[0.06] bg-black">
                          {p ? (
                            <img src={assetUrl(p.url)} alt={angleLabel[a]} className="aspect-[3/4] w-full object-cover" loading="lazy" />
                          ) : (
                            <div className="flex aspect-[3/4] items-center justify-center text-[11px] text-slate-600">—</div>
                          )}
                          <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] text-slate-200">{angleLabel[a]}</span>
                          {p && canDelete && (
                            <button
                              type="button"
                              onClick={() => remove(p.id)}
                              className="absolute right-1 top-1 rounded bg-black/70 p-1 text-slate-300 opacity-0 transition hover:text-red-300 group-hover:opacity-100"
                              aria-label="Eliminar foto"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
          </div>
        </Card>
      )}

      {canUpload && (
        <UploadPhotoModal
          open={uploadOpen}
          athleteId={athleteId}
          onClose={() => setUploadOpen(false)}
          onUploaded={() => {
            void mutate();
          }}
        />
      )}
    </div>
  );
}

function UploadPhotoModal({ open, athleteId, onClose, onUploaded }: { open: boolean; athleteId?: string; onClose: () => void; onUploaded: () => void }) {
  const toast = useToast();
  const [date, setDate] = useState(todayIso());
  const [angle, setAngle] = useState<PhotoAngle>('Front');
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [inputKey, setInputKey] = useState(0);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setSaving(true);
    try {
      const form = new FormData();
      if (athleteId) form.append('AthleteId', athleteId);
      form.append('Date', date);
      form.append('Angle', angle);
      form.append('File', file);
      await api('/api/photos', { method: 'POST', form });
      toast.success('Foto guardada', `${angleLabel[angle]} · ${fmtDate(date)}`);
      onUploaded();
      // Avanza al siguiente ángulo para subir la serie completa rápido.
      const next = ANGLES[(ANGLES.indexOf(angle) + 1) % ANGLES.length];
      setAngle(next);
      setFile(null);
      setInputKey((k) => k + 1);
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
      title="Subir foto de progreso"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cerrar
          </Button>
          <Button type="submit" form="photo-form" loading={saving} disabled={!file}>
            Subir
          </Button>
        </>
      }
    >
      <form id="photo-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Fecha">
          <Input type="date" max={todayIso()} required value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Ángulo">
          <Select value={angle} onChange={(e) => setAngle(e.target.value as PhotoAngle)} options={enumOptions(angleLabel)} />
        </Field>
        <Field label="Imagen (JPG, PNG o WebP)" className="sm:col-span-2" hint="Si ya existe una foto del mismo ángulo en esa fecha, se reemplaza.">
          <Input key={inputKey} type="file" accept="image/jpeg,image/png,image/webp" required onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </Field>
      </form>
    </Modal>
  );
}
