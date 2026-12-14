'use client';

import { CalendarClock, Image as ImageIcon, Mail, MapPin, Pencil, Phone, Plus, Printer, QrCode, RefreshCw, ScrollText, Store, Trash2, Upload } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { LogoMark } from '@/components/brand';
import { RequireRole } from '@/components/shell';
import { useToast } from '@/components/toast';
import { Badge, Button, Card, CardHeader, Checkbox, EmptyState, ErrorBox, Field, Input, Loading, Modal, PageHeader, Pagination, Select, TableWrap, Tabs, Textarea, cn } from '@/components/ui';
import { api, del, post, useApi } from '@/lib/api';
import { assetUrl } from '@/lib/config';
import { fmtDate, fmtDateTime, fmtTime, toApiTime } from '@/lib/format';
import { audienceLabel, dayNames, enumOptions } from '@/lib/labels';
import type { AuditLog, Branch, Paged, Promotion, PromotionAudience, Schedule, StaffMember, User } from '@/lib/types';

type Section = 'branches' | 'schedules' | 'promotions' | 'audit';

// ================================================================ Sucursales
function BranchesSection() {
  const toast = useToast();
  const { data, error, isLoading, mutate } = useApi<Branch[]>('/api/branches');
  const [editing, setEditing] = useState<Branch | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [qrFor, setQrFor] = useState<Branch | null>(null);

  const remove = async (b: Branch) => {
    if (!window.confirm(`¿Eliminar la sucursal ${b.name}? Si ya tiene clases o asistencias registradas solo se desactiva.`)) return;
    try {
      await del(`/api/branches/${b.id}`);
      toast.success('Sucursal eliminada o desactivada');
      void mutate();
    } catch (err) {
      toast.error(err);
    }
  };

  if (isLoading) return <Loading />;
  if (error) return <ErrorBox error={error} retry={() => mutate()} />;
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button
          icon={<Plus className="h-4 w-4" />}
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
        >
          Nueva sucursal
        </Button>
      </div>
      {(data ?? []).length === 0 ? (
        <Card>
          <EmptyState icon={<Store className="h-6 w-6" />} title="Aún no hay sucursales." />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {(data ?? []).map((b) => (
            <div key={b.id} className={cn('card card-pad', !b.isActive && 'opacity-60')}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-semibold uppercase tracking-wide text-white">{b.name}</h3>
                  {b.isActive ? <Badge tone="good">Activa</Badge> : <Badge>Inactiva</Badge>}
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white"
                    onClick={() => {
                      setEditing(b);
                      setFormOpen(true);
                    }}
                    aria-label={`Editar ${b.name}`}
                    title="Editar"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button type="button" className="rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-red-300" onClick={() => remove(b)} aria-label={`Eliminar ${b.name}`} title="Eliminar">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <ul className="mt-3 space-y-1.5 text-sm text-slate-300">
                {b.address && (
                  <li className="flex gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden /> {b.address}
                  </li>
                )}
                {b.phone && (
                  <li className="flex gap-2">
                    <Phone className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden /> {b.phone}
                  </li>
                )}
                {b.email && (
                  <li className="flex gap-2">
                    <Mail className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden /> {b.email}
                  </li>
                )}
              </ul>
              {b.checkInQr && (
                <Button className="mt-4" variant="secondary" size="sm" icon={<QrCode className="h-4 w-4" />} onClick={() => setQrFor(b)}>
                  QR de entrada (auto check-in)
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
      {formOpen && (
        <BranchModal
          branch={editing}
          onClose={() => setFormOpen(false)}
          onSaved={() => {
            setFormOpen(false);
            void mutate();
          }}
        />
      )}
      {qrFor && (
        <BranchQrModal
          branch={qrFor}
          onClose={() => setQrFor(null)}
          onRotated={(b) => {
            setQrFor(b);
            void mutate();
          }}
        />
      )}
    </div>
  );
}

function BranchModal({ branch, onClose, onSaved }: { branch: Branch | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(branch?.name ?? '');
  const [address, setAddress] = useState(branch?.address ?? '');
  const [phone, setPhone] = useState(branch?.phone ?? '');
  const [email, setEmail] = useState(branch?.email ?? '');
  const [isActive, setIsActive] = useState(branch?.isActive ?? true);
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const body = { name: name.trim(), address: address.trim() || null, phone: phone.trim() || null, email: email.trim() || null, isActive };
    try {
      if (branch) await api(`/api/branches/${branch.id}`, { method: 'PUT', body });
      else await api('/api/branches', { method: 'POST', body });
      toast.success('Sucursal guardada');
      onSaved();
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={branch ? `Editar ${branch.name}` : 'Nueva sucursal'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="branch-form" loading={saving}>
            Guardar
          </Button>
        </>
      }
    >
      <form id="branch-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre" className="sm:col-span-2">
          <Input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Dirección" className="sm:col-span-2">
          <Input maxLength={300} value={address} onChange={(e) => setAddress(e.target.value)} />
        </Field>
        <Field label="Teléfono">
          <Input type="tel" maxLength={30} value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
        <Field label="Correo">
          <Input type="email" maxLength={150} value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Checkbox label="Sucursal activa" checked={isActive} onChange={setIsActive} />
      </form>
    </Modal>
  );
}

function BranchQrModal({ branch, onClose, onRotated }: { branch: Branch; onClose: () => void; onRotated: (b: Branch) => void }) {
  const toast = useToast();
  const [rotating, setRotating] = useState(false);

  const rotate = async () => {
    if (!window.confirm('¿Generar un QR nuevo? El QR impreso actualmente dejará de funcionar y tendrás que imprimir el nuevo.')) return;
    setRotating(true);
    try {
      const updated = await post<Branch>(`/api/branches/${branch.id}/rotate-qr`);
      toast.success('QR renovado', 'Imprime el nuevo QR y reemplaza el anterior.');
      onRotated(updated);
    } catch (err) {
      toast.error(err);
    } finally {
      setRotating(false);
    }
  };

  return (
    <Modal open onClose={onClose} title="QR de entrada" size="sm">
      <p className="no-print text-sm text-slate-400">Imprímelo y colócalo en la entrada. Los atletas lo escanean desde la app (Mi QR → Escanear entrada) para registrar su asistencia.</p>
      <div className="print-area mt-4 flex flex-col items-center gap-3 rounded-2xl bg-white p-6 text-[#0b0b0b]">
        <div className="flex items-center gap-2">
          <LogoMark size={32} />
          <span className="font-display text-xl font-bold uppercase tracking-wide">Vittoria CrossFit</span>
        </div>
        <QRCodeSVG value={branch.checkInQr ?? ''} size={240} level="M" marginSize={2} bgColor="#ffffff" fgColor="#0b0b0b" />
        <p className="text-center font-display text-lg font-semibold uppercase">Escanea para registrar tu asistencia</p>
        <p className="text-xs text-neutral-600">{branch.name}</p>
      </div>
      <div className="no-print mt-4 flex gap-2">
        <Button className="flex-1" icon={<Printer className="h-4 w-4" />} onClick={() => window.print()}>
          Imprimir
        </Button>
        <Button variant="secondary" icon={<RefreshCw className="h-4 w-4" />} loading={rotating} onClick={rotate}>
          Renovar
        </Button>
      </div>
    </Modal>
  );
}

// ================================================================ Horarios
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

function SchedulesSection() {
  const toast = useToast();
  const branches = useApi<Branch[]>('/api/branches');
  const [branchId, setBranchId] = useState('');
  const { data, error, isLoading, mutate } = useApi<Schedule[]>(`/api/schedules${branchId ? `?branchId=${branchId}` : ''}`);
  const [editing, setEditing] = useState<Schedule | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [defaultDay, setDefaultDay] = useState(1);

  const byDay = useMemo(() => {
    const map = new Map<number, Schedule[]>();
    for (const d of WEEK_ORDER) map.set(d, []);
    for (const s of data ?? []) map.get(s.dayOfWeek)?.push(s);
    return map;
  }, [data]);

  const remove = async (s: Schedule) => {
    if (!window.confirm(`¿Desactivar el horario ${s.name} (${dayNames[s.dayOfWeek]} ${fmtTime(s.startTime)})? Las clases futuras sin reservaciones se eliminan.`)) return;
    try {
      await del(`/api/schedules/${s.id}`);
      toast.success('Horario desactivado');
      void mutate();
    } catch (err) {
      toast.error(err);
    }
  };

  const open = (s: Schedule | null, day = 1) => {
    setEditing(s);
    setDefaultDay(day);
    setFormOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-slate-400">Los horarios generan automáticamente las clases de las próximas semanas para que los atletas reserven.</p>
        <div className="flex gap-2">
          {(branches.data ?? []).length > 1 && (
            <Select className="w-48" value={branchId} onChange={(e) => setBranchId(e.target.value)} placeholder="Todas las sucursales" options={(branches.data ?? []).map((b) => ({ value: b.id, label: b.name }))} aria-label="Sucursal" />
          )}
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => open(null)}>
            Nuevo horario
          </Button>
        </div>
      </div>
      {isLoading ? (
        <Loading />
      ) : error ? (
        <ErrorBox error={error} retry={() => mutate()} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-7">
          {WEEK_ORDER.map((d) => (
            <div key={d} className="card flex flex-col">
              <div className="flex items-center justify-between border-b border-white/[0.06] px-3 py-2.5">
                <p className="font-display text-sm font-semibold uppercase tracking-wide text-white">{dayNames[d]}</p>
                <button type="button" className="rounded-md p-1 text-slate-500 hover:bg-white/5 hover:text-brand" onClick={() => open(null, d)} aria-label={`Agregar horario el ${dayNames[d]}`} title="Agregar">
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <ul className="flex-1 space-y-2 p-2">
                {(byDay.get(d) ?? []).length === 0 && <li className="px-1 py-3 text-center text-xs text-slate-600">Sin clases</li>}
                {(byDay.get(d) ?? []).map((s) => (
                  <li key={s.id} className={cn('group rounded-xl border border-white/[0.06] bg-ink-900 p-2.5', !s.isActive && 'opacity-50')}>
                    <div className="flex items-start justify-between gap-1">
                      <p className="num text-sm font-semibold text-brand">{fmtTime(s.startTime)}</p>
                      <div className="flex opacity-70 group-hover:opacity-100">
                        <button type="button" className="rounded p-0.5 text-slate-400 hover:text-white" onClick={() => open(s, s.dayOfWeek)} aria-label="Editar horario" title="Editar">
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {s.isActive && (
                          <button type="button" className="rounded p-0.5 text-slate-500 hover:text-red-300" onClick={() => remove(s)} aria-label="Desactivar horario" title="Desactivar">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs font-medium text-slate-200">{s.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {fmtTime(s.startTime)}–{fmtTime(s.endTime)} · cupo {s.capacity}
                    </p>
                    {s.coachName && <p className="text-[11px] text-slate-500">{s.coachName}</p>}
                    {!s.isActive && <p className="text-[11px] text-slate-500">Inactivo</p>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      {formOpen && (
        <ScheduleModal
          schedule={editing}
          defaultDay={defaultDay}
          branches={branches.data ?? []}
          onClose={() => setFormOpen(false)}
          onSaved={() => {
            setFormOpen(false);
            void mutate();
          }}
        />
      )}
    </div>
  );
}

function ScheduleModal({ schedule, defaultDay, branches, onClose, onSaved }: { schedule: Schedule | null; defaultDay: number; branches: Branch[]; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const coaches = useApi<StaffMember[]>('/api/staff?role=Coach');
  const [branchId, setBranchId] = useState(schedule?.branchId ?? branches.find((b) => b.isActive)?.id ?? '');
  const [name, setName] = useState(schedule?.name ?? 'CrossFit');
  const [day, setDay] = useState(String(schedule?.dayOfWeek ?? defaultDay));
  const [start, setStart] = useState(schedule?.startTime.slice(0, 5) ?? '07:00');
  const [end, setEnd] = useState(schedule?.endTime.slice(0, 5) ?? '08:00');
  const [capacity, setCapacity] = useState(String(schedule?.capacity ?? 16));
  const [coachId, setCoachId] = useState(schedule?.coachId ?? '');
  const [isActive, setIsActive] = useState(schedule?.isActive ?? true);
  const [saving, setSaving] = useState(false);
  const timeError = start && end && end <= start ? 'La hora de fin debe ser posterior al inicio.' : undefined;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (timeError || !branchId) return;
    setSaving(true);
    const body = {
      branchId,
      name: name.trim(),
      dayOfWeek: Number(day),
      startTime: toApiTime(start),
      endTime: toApiTime(end),
      capacity: Number(capacity),
      coachId: coachId || null,
      isActive,
    };
    try {
      if (schedule) await api(`/api/schedules/${schedule.id}`, { method: 'PUT', body });
      else await api('/api/schedules', { method: 'POST', body });
      toast.success('Horario guardado', schedule ? 'Las clases futuras de este horario se actualizaron.' : 'Las clases se generarán para las próximas semanas.');
      onSaved();
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={schedule ? 'Editar horario' : 'Nuevo horario'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="schedule-form" loading={saving} disabled={!branchId}>
            Guardar
          </Button>
        </>
      }
    >
      <form id="schedule-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Clase" className="sm:col-span-2">
          <Input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="CrossFit, Halterofilia, Open Box…" />
        </Field>
        <Field label="Sucursal">
          <Select required value={branchId} onChange={(e) => setBranchId(e.target.value)} placeholder="Selecciona" options={branches.map((b) => ({ value: b.id, label: b.name }))} />
        </Field>
        <Field label="Día">
          <Select value={day} onChange={(e) => setDay(e.target.value)} options={WEEK_ORDER.map((d) => ({ value: String(d), label: dayNames[d] }))} />
        </Field>
        <Field label="Inicio">
          <Input type="time" required value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field label="Fin" error={timeError}>
          <Input type="time" required value={end} onChange={(e) => setEnd(e.target.value)} />
        </Field>
        <Field label="Cupo">
          <Input type="number" min={1} max={200} required value={capacity} onChange={(e) => setCapacity(e.target.value)} />
        </Field>
        <Field label="Coach">
          <Select value={coachId} onChange={(e) => setCoachId(e.target.value)} placeholder="Sin asignar" options={(coaches.data ?? []).map((c) => ({ value: c.id, label: c.fullName }))} />
        </Field>
        <Checkbox label="Horario activo" checked={isActive} onChange={setIsActive} />
      </form>
    </Modal>
  );
}

// ================================================================ Promociones
function PromotionsSection() {
  const toast = useToast();
  const { data, error, isLoading, mutate } = useApi<Promotion[]>('/api/promotions');
  const [editing, setEditing] = useState<Promotion | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const remove = async (p: Promotion) => {
    if (!window.confirm(`¿Eliminar la promoción "${p.title}"?`)) return;
    try {
      await del(`/api/promotions/${p.id}`);
      toast.success('Promoción eliminada');
      void mutate();
    } catch (err) {
      toast.error(err);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-slate-400">Los flyers activos se muestran en el inicio de sesión, en el panel del atleta y en la barra lateral del sistema.</p>
        <Button
          icon={<Plus className="h-4 w-4" />}
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
        >
          Nueva promoción
        </Button>
      </div>
      {isLoading ? (
        <Loading />
      ) : error ? (
        <ErrorBox error={error} retry={() => mutate()} />
      ) : (data ?? []).length === 0 ? (
        <Card>
          <EmptyState icon={<ImageIcon className="h-6 w-6" />} title="Sin promociones" text="Mientras no haya promociones activas se muestra el flyer de Vittoria por defecto." />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {(data ?? []).map((p) => (
            <div key={p.id} className={cn('card overflow-hidden', !p.isActive && 'opacity-60')}>
              <div className="aspect-[4/5] bg-ink-900">
                {p.imageUrl ? <img src={assetUrl(p.imageUrl)} alt={p.title} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-slate-600">Sin imagen</div>}
              </div>
              <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-medium text-white">{p.title}</h3>
                  {p.isActive ? <Badge tone="good">Activa</Badge> : <Badge>Inactiva</Badge>}
                </div>
                {p.description && <p className="mt-1 line-clamp-2 text-xs text-slate-400">{p.description}</p>}
                <p className="mt-2 text-[11px] text-slate-500">
                  {audienceLabel[p.audience]}
                  {(p.startDate || p.endDate) && ` · ${p.startDate ? fmtDate(p.startDate) : 'Sin inicio'} – ${p.endDate ? fmtDate(p.endDate) : 'Sin fin'}`}
                </p>
                <div className="mt-3 flex gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<Pencil className="h-3.5 w-3.5" />}
                    onClick={() => {
                      setEditing(p);
                      setFormOpen(true);
                    }}
                  >
                    Editar
                  </Button>
                  <Button size="sm" variant="ghost" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => remove(p)}>
                    Eliminar
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      {formOpen && (
        <PromotionModal
          promo={editing}
          onClose={() => setFormOpen(false)}
          onSaved={() => {
            setFormOpen(false);
            void mutate();
          }}
        />
      )}
    </div>
  );
}

function PromotionModal({ promo, onClose, onSaved }: { promo: Promotion | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [title, setTitle] = useState(promo?.title ?? '');
  const [description, setDescription] = useState(promo?.description ?? '');
  const [linkUrl, setLinkUrl] = useState(promo?.linkUrl ?? '');
  const [audience, setAudience] = useState<PromotionAudience>(promo?.audience ?? 'All');
  const [startDate, setStartDate] = useState(promo?.startDate ?? '');
  const [endDate, setEndDate] = useState(promo?.endDate ?? '');
  const [isActive, setIsActive] = useState(promo?.isActive ?? true);
  const [sortOrder, setSortOrder] = useState(String(promo?.sortOrder ?? 0));
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const dateError = startDate && endDate && endDate < startDate ? 'La fecha final debe ser posterior a la inicial.' : undefined;
  const shown = preview ?? assetUrl(promo?.imageUrl);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (dateError) return;
    if (!promo && !file) {
      toast.error(new Error('Sube la imagen del flyer.'));
      return;
    }
    const form = new FormData();
    form.append('Title', title.trim());
    if (description.trim()) form.append('Description', description.trim());
    if (linkUrl.trim()) form.append('LinkUrl', linkUrl.trim());
    form.append('Audience', audience);
    if (startDate) form.append('StartDate', startDate);
    if (endDate) form.append('EndDate', endDate);
    form.append('IsActive', String(isActive));
    form.append('SortOrder', String(Number(sortOrder) || 0));
    if (file) form.append('Image', file);
    else if (promo?.imageUrl && promo.imageUrl.startsWith('/promos/')) form.append('ImageUrl', promo.imageUrl);

    setSaving(true);
    try {
      if (promo) await api(`/api/promotions/${promo.id}`, { method: 'PUT', form });
      else await api('/api/promotions', { method: 'POST', form });
      toast.success('Promoción guardada');
      onSaved();
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={promo ? 'Editar promoción' : 'Nueva promoción'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="promo-form" loading={saving}>
            Guardar
          </Button>
        </>
      }
    >
      <form id="promo-form" onSubmit={submit} className="grid gap-5 sm:grid-cols-[200px_1fr]">
        <div>
          <div className="aspect-[4/5] overflow-hidden rounded-xl border border-white/10 bg-ink-900">
            {shown ? <img src={shown} alt="Vista previa del flyer" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center p-4 text-center text-xs text-slate-500">Vista previa del flyer</div>}
          </div>
          <label className="mt-2 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/10 bg-ink-800 px-3 py-2 text-sm text-slate-100 hover:border-white/20">
            <Upload className="h-4 w-4" aria-hidden />
            {file ? 'Cambiar imagen' : promo ? 'Reemplazar imagen' : 'Subir imagen'}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
          <p className="mt-1 text-[11px] text-slate-500">JPG, PNG o WebP. Formato vertical recomendado (4:5).</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Título" className="sm:col-span-2">
            <Input required maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Descripción" className="sm:col-span-2">
            <Textarea rows={3} maxLength={4000} value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <Field label="Enlace (opcional)" className="sm:col-span-2" hint="https://, tel:, mailto: o una ruta del sistema (/memberships)">
            <Input maxLength={500} value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://wa.me/52..." />
          </Field>
          <Field label="Mostrar a" className="sm:col-span-2">
            <Select value={audience} onChange={(e) => setAudience(e.target.value as PromotionAudience)} options={enumOptions(audienceLabel)} />
          </Field>
          <Field label="Desde">
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </Field>
          <Field label="Hasta" error={dateError}>
            <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </Field>
          <Field label="Orden">
            <Input type="number" min={0} value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
          </Field>
          <div className="flex items-end pb-2">
            <Checkbox label="Activa" checked={isActive} onChange={setIsActive} />
          </div>
        </div>
      </form>
    </Modal>
  );
}

// ================================================================ Bitácora
const auditLabel: Record<string, string> = {
  'user.create': 'Alta de usuario',
  'user.update': 'Edición de usuario',
  'user.role': 'Cambio de rol',
  'user.password': 'Restablecimiento de contraseña',
  'user.delete': 'Baja de usuario',
  'athlete.update': 'Edición de perfil de atleta',
  'athlete.medical': 'Edición de información médica',
  'athlete.qr': 'Nuevo QR de atleta',
  'branch.create': 'Alta de sucursal',
  'branch.update': 'Edición de sucursal',
  'branch.rotate-qr': 'Renovación de QR de entrada',
  'branch.delete': 'Baja de sucursal',
  'schedule.create': 'Alta de horario',
  'schedule.update': 'Edición de horario',
  'schedule.delete': 'Baja de horario',
  'plan.create': 'Alta de plan',
  'plan.update': 'Edición de plan',
  'plan.delete': 'Baja de plan',
  'membership.create': 'Alta de membresía',
  'membership.cancel': 'Cancelación de membresía',
  'payment.create': 'Registro de pago',
  'payment.mark-paid': 'Cobro de pago',
  'payment.cancel': 'Cancelación de cobro',
  'promotion.create': 'Alta de promoción',
  'promotion.update': 'Edición de promoción',
  'promotion.delete': 'Baja de promoción',
  'nutrition.evaluation.create': 'Evaluación corporal registrada',
  'nutrition.evaluation.update': 'Evaluación corporal editada',
  'nutrition.evaluation.delete': 'Evaluación corporal eliminada',
  'nutrition.diet.create': 'Dieta asignada',
  'nutrition.diet.delete': 'Dieta eliminada',
  'wod.create': 'WOD creado',
  'wod.update': 'WOD editado',
  'wod.copy': 'WOD copiado',
  'wod.delete': 'WOD eliminado',
};

function useStaffNames() {
  const admins = useApi<Paged<User>>('/api/users?role=Admin&pageSize=100');
  const coaches = useApi<Paged<User>>('/api/users?role=Coach&pageSize=100');
  const nutri = useApi<Paged<User>>('/api/users?role=Nutritionist&pageSize=100');
  return useMemo(() => {
    const map = new Map<string, string>();
    for (const list of [admins.data, coaches.data, nutri.data]) for (const u of list?.items ?? []) map.set(u.id, u.fullName);
    return map;
  }, [admins.data, coaches.data, nutri.data]);
}

function AuditSection() {
  const [page, setPage] = useState(1);
  const { data, error, isLoading, mutate } = useApi<Paged<AuditLog>>(`/api/audit?page=${page}&pageSize=50`, { keepPreviousData: true });
  const names = useStaffNames();

  return (
    <Card>
      <CardHeader title="Bitácora de cambios" subtitle="Registro de las acciones administrativas realizadas en el sistema" icon={<ScrollText className="h-4 w-4" />} />
      {isLoading && !data ? (
        <Loading />
      ) : error ? (
        <div className="p-5">
          <ErrorBox error={error} retry={() => mutate()} />
        </div>
      ) : (data?.items ?? []).length === 0 ? (
        <EmptyState title="Aún no hay movimientos registrados." />
      ) : (
        <>
          <TableWrap>
            <table className="table-base mt-3">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Usuario</th>
                  <th>Acción</th>
                  <th>Detalle</th>
                  <th>IP</th>
                </tr>
              </thead>
              <tbody>
                {(data?.items ?? []).map((a) => (
                  <tr key={a.id}>
                    <td className="num whitespace-nowrap text-xs">{fmtDateTime(a.createdAt)}</td>
                    <td className="text-slate-300">{a.userId ? (names.get(a.userId) ?? `${a.userId.slice(0, 8)}…`) : 'Sistema'}</td>
                    <td>
                      <span className="text-slate-100">{auditLabel[a.action] ?? a.action}</span>
                      <span className="block text-[11px] text-slate-500">{a.entity}</span>
                    </td>
                    <td className="max-w-[280px] truncate text-xs text-slate-400" title={a.details ?? undefined}>
                      {a.details ?? '—'}
                    </td>
                    <td className="num text-xs text-slate-500">{a.ip ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          <Pagination page={data?.page ?? 1} pageSize={data?.pageSize ?? 50} total={data?.total ?? 0} onChange={setPage} />
        </>
      )}
    </Card>
  );
}

// ================================================================ Página
function SettingsContent() {
  const [section, setSection] = useState<Section>('branches');
  return (
    <div className="space-y-5">
      <PageHeader title="Configuración" subtitle="Sucursales, horarios de clases, promociones y bitácora del sistema." />
      <Tabs
        value={section}
        onChange={setSection}
        tabs={[
          { id: 'branches', label: 'Sucursales', icon: <Store className="h-4 w-4" /> },
          { id: 'schedules', label: 'Horarios', icon: <CalendarClock className="h-4 w-4" /> },
          { id: 'promotions', label: 'Promociones', icon: <ImageIcon className="h-4 w-4" /> },
          { id: 'audit', label: 'Bitácora', icon: <ScrollText className="h-4 w-4" /> },
        ]}
      />
      {section === 'branches' && <BranchesSection />}
      {section === 'schedules' && <SchedulesSection />}
      {section === 'promotions' && <PromotionsSection />}
      {section === 'audit' && <AuditSection />}
    </div>
  );
}

export default function SettingsPage() {
  return (
    <RequireRole roles={['Admin']}>
      <SettingsContent />
    </RequireRole>
  );
}
