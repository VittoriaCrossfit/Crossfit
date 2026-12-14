'use client';

import { HeartPulse, Save, UserRound } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useToast } from '@/components/toast';
import { Button, Card, CardHeader, Field, Input, Select, Textarea } from '@/components/ui';
import { api, useApi } from '@/lib/api';
import { fmtDateTime, todayIso } from '@/lib/format';
import { enumOptions, genderLabel, levelLabel } from '@/lib/labels';
import type { AthleteLevel, AthleteProfile, Gender, MedicalInfo, StaffMember } from '@/lib/types';
import { numOrNull } from '@/lib/validation';

const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

/** Datos personales del atleta. `staff` habilita nivel y asignación de coach/nutrióloga. */
export function AthleteProfileForm({ profile, staff, readOnly = false, onSaved }: { profile: AthleteProfile; staff: boolean; readOnly?: boolean; onSaved: (p: AthleteProfile) => void }) {
  const toast = useToast();
  const coaches = useApi<StaffMember[]>(staff ? '/api/staff?role=Coach' : null);
  const nutritionists = useApi<StaffMember[]>(staff ? '/api/staff?role=Nutritionist' : null);
  const [f, setF] = useState({
    firstName: profile.firstName,
    lastName: profile.lastName,
    phone: profile.phone ?? '',
    birthDate: profile.birthDate ?? '',
    gender: (profile.gender ?? '') as Gender | '',
    address: profile.address ?? '',
    emergencyContactName: profile.emergencyContactName ?? '',
    emergencyContactPhone: profile.emergencyContactPhone ?? '',
    emergencyContactRelation: profile.emergencyContactRelation ?? '',
    bloodType: profile.bloodType ?? '',
    heightCm: profile.heightCm != null ? String(profile.heightCm) : '',
    level: profile.level as AthleteLevel,
    goal: profile.goal ?? '',
    coachId: profile.coachId ?? '',
    nutritionistId: profile.nutritionistId ?? '',
  });
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((prev) => ({ ...prev, [k]: v }));
  const nil = (s: string) => (s.trim() === '' ? null : s.trim());

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const saved = await api<AthleteProfile>(`/api/athletes/${profile.id}`, {
        method: 'PUT',
        body: {
          firstName: f.firstName.trim(),
          lastName: f.lastName.trim(),
          phone: nil(f.phone),
          birthDate: nil(f.birthDate),
          gender: f.gender || null,
          address: nil(f.address),
          emergencyContactName: nil(f.emergencyContactName),
          emergencyContactPhone: nil(f.emergencyContactPhone),
          emergencyContactRelation: nil(f.emergencyContactRelation),
          bloodType: nil(f.bloodType),
          heightCm: numOrNull(f.heightCm),
          level: staff ? f.level : null,
          goal: nil(f.goal),
          coachId: staff ? f.coachId || null : profile.coachId ?? null,
          nutritionistId: staff ? f.nutritionistId || null : profile.nutritionistId ?? null,
        },
      });
      toast.success('Datos guardados');
      onSaved(saved);
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader title="Datos personales" icon={<UserRound className="h-4 w-4" />} subtitle={`Correo: ${profile.email} · miembro desde ${profile.joinedOn}`} />
      <form onSubmit={submit} className="space-y-5 p-4 sm:p-5">
        <fieldset disabled={readOnly} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Nombre(s)">
            <Input required maxLength={80} value={f.firstName} onChange={(e) => set('firstName', e.target.value)} />
          </Field>
          <Field label="Apellidos">
            <Input required maxLength={120} value={f.lastName} onChange={(e) => set('lastName', e.target.value)} />
          </Field>
          <Field label="Teléfono">
            <Input maxLength={30} value={f.phone} onChange={(e) => set('phone', e.target.value)} />
          </Field>
          <Field label="Fecha de nacimiento">
            <Input type="date" max={todayIso()} value={f.birthDate} onChange={(e) => set('birthDate', e.target.value)} />
          </Field>
          <Field label="Sexo">
            <Select value={f.gender} onChange={(e) => set('gender', e.target.value as Gender | '')} placeholder="Sin especificar" options={enumOptions(genderLabel)} />
          </Field>
          <Field label="Estatura (cm)">
            <Input type="number" step={0.1} min={80} max={250} value={f.heightCm} onChange={(e) => set('heightCm', e.target.value)} />
          </Field>
          <Field label="Tipo de sangre">
            <Select value={f.bloodType} onChange={(e) => set('bloodType', e.target.value)} placeholder="Desconocido" options={BLOOD_TYPES.map((b) => ({ value: b, label: b }))} />
          </Field>
          <Field label="Dirección" className="sm:col-span-2">
            <Input maxLength={300} value={f.address} onChange={(e) => set('address', e.target.value)} />
          </Field>
          <Field label="Objetivo" className="sm:col-span-2 lg:col-span-3">
            <Input maxLength={300} value={f.goal} onChange={(e) => set('goal', e.target.value)} placeholder="Ej. bajar 5 kg de grasa y lograr mi primer muscle-up" />
          </Field>
        </fieldset>

        <fieldset disabled={readOnly}>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-brand">Contacto de emergencia</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Nombre">
              <Input maxLength={150} value={f.emergencyContactName} onChange={(e) => set('emergencyContactName', e.target.value)} />
            </Field>
            <Field label="Teléfono">
              <Input maxLength={30} value={f.emergencyContactPhone} onChange={(e) => set('emergencyContactPhone', e.target.value)} />
            </Field>
            <Field label="Parentesco">
              <Input maxLength={60} value={f.emergencyContactRelation} onChange={(e) => set('emergencyContactRelation', e.target.value)} />
            </Field>
          </div>
        </fieldset>

        {staff && (
          <fieldset disabled={readOnly}>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-brand">Entrenamiento</p>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Nivel">
                <Select value={f.level} onChange={(e) => set('level', e.target.value as AthleteLevel)} options={enumOptions(levelLabel)} />
              </Field>
              <Field label="Coach asignado">
                <Select value={f.coachId} onChange={(e) => set('coachId', e.target.value)} placeholder="Sin asignar" options={(coaches.data ?? []).map((c) => ({ value: c.id, label: c.fullName }))} />
              </Field>
              <Field label="Nutrióloga asignada">
                <Select
                  value={f.nutritionistId}
                  onChange={(e) => set('nutritionistId', e.target.value)}
                  placeholder="Sin asignar"
                  options={(nutritionists.data ?? []).map((c) => ({ value: c.id, label: c.fullName }))}
                />
              </Field>
            </div>
          </fieldset>
        )}

        {!readOnly && (
          <div className="flex justify-end">
            <Button type="submit" loading={saving} icon={<Save className="h-4 w-4" />}>
              Guardar cambios
            </Button>
          </div>
        )}
      </form>
    </Card>
  );
}

/** Información médica: lesiones, restricciones, alergias, medicamentos y observaciones. */
export function MedicalForm({ athleteId, medical, onSaved }: { athleteId: string; medical?: MedicalInfo | null; onSaved?: (m: MedicalInfo) => void }) {
  const toast = useToast();
  const [f, setF] = useState({
    injuries: medical?.injuries ?? '',
    physicalRestrictions: medical?.physicalRestrictions ?? '',
    allergies: medical?.allergies ?? '',
    medications: medical?.medications ?? '',
    observations: medical?.observations ?? '',
  });
  const [updatedAt, setUpdatedAt] = useState(medical?.updatedAt ?? null);
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const nil = (s: string) => (s.trim() === '' ? null : s.trim());
      const saved = await api<MedicalInfo>(`/api/athletes/${athleteId}/medical`, {
        method: 'PUT',
        body: {
          injuries: nil(f.injuries),
          physicalRestrictions: nil(f.physicalRestrictions),
          allergies: nil(f.allergies),
          medications: nil(f.medications),
          observations: nil(f.observations),
        },
      });
      setUpdatedAt(saved.updatedAt ?? null);
      toast.success('Información médica guardada');
      onSaved?.(saved);
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  const area = (key: keyof typeof f, label: string, placeholder: string) => (
    <Field label={label}>
      <Textarea rows={3} value={f[key]} onChange={(e) => setF((p) => ({ ...p, [key]: e.target.value }))} placeholder={placeholder} />
    </Field>
  );

  return (
    <Card>
      <CardHeader
        title="Información médica"
        icon={<HeartPulse className="h-4 w-4" />}
        subtitle={updatedAt ? `Actualizada ${fmtDateTime(updatedAt)}` : 'Confidencial: solo la ve el personal del box y el atleta'}
      />
      <form onSubmit={submit} className="grid gap-4 p-4 sm:p-5 md:grid-cols-2">
        {area('injuries', 'Lesiones', 'Lesiones actuales o pasadas relevantes')}
        {area('physicalRestrictions', 'Restricciones físicas', 'Movimientos a evitar o adaptar')}
        {area('allergies', 'Alergias', 'Alimentos, medicamentos, látex…')}
        {area('medications', 'Medicamentos', 'Tratamientos actuales')}
        <div className="md:col-span-2">{area('observations', 'Observaciones', 'Otra información útil para el coach')}</div>
        <div className="flex justify-end md:col-span-2">
          <Button type="submit" loading={saving} icon={<Save className="h-4 w-4" />}>
            Guardar información médica
          </Button>
        </div>
      </form>
    </Card>
  );
}
