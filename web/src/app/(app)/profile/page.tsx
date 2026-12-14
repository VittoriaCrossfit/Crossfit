'use client';

import { Camera, HeartPulse, KeyRound, LogOut, Mail, Phone, ShieldCheck, UserRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { AthleteProfileForm, MedicalForm } from '@/components/panels/profile-forms';
import { useToast } from '@/components/toast';
import { Avatar, Badge, Button, Card, CardHeader, ErrorBox, Field, Input, Loading, PageHeader, Spinner } from '@/components/ui';
import { api, useApi } from '@/lib/api';
import { useAuth, useUser } from '@/lib/auth';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { roleLabel } from '@/lib/labels';
import type { AthleteProfile, AuthResponse } from '@/lib/types';
import { passwordProblem } from '@/lib/validation';

function AvatarUploader() {
  const user = useUser();
  const { refreshUser } = useAuth();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const upload = async (file: File) => {
    if (file.size > 5 * 1024 * 1024) {
      toast.error(new Error('La imagen debe pesar menos de 5 MB.'));
      return;
    }
    const form = new FormData();
    form.append('file', file);
    setUploading(true);
    try {
      await api(`/api/athletes/${user.id}/avatar`, { method: 'POST', form });
      await refreshUser();
      toast.success('Foto actualizada');
    } catch (err) {
      toast.error(err);
    } finally {
      setUploading(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <div className="relative">
      <Avatar name={user.fullName} url={user.avatarUrl} size={96} />
      <button
        type="button"
        onClick={() => input.current?.click()}
        className="absolute -bottom-1 -right-1 flex h-9 w-9 items-center justify-center rounded-full bg-brand text-[#0b0b0b] shadow-lg ring-4 ring-ink-900 transition hover:bg-brand-300"
        aria-label="Cambiar foto de perfil"
        title="Cambiar foto"
        disabled={uploading}
      >
        {uploading ? <Spinner className="h-4 w-4 text-[#0b0b0b]" /> : <Camera className="h-4 w-4" />}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void upload(f);
        }}
      />
    </div>
  );
}

function ChangePasswordCard() {
  const { setSession } = useAuth();
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [touched, setTouched] = useState(false);
  const problem = next || confirm ? passwordProblem(next, confirm) : null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!current || passwordProblem(next, confirm)) return;
    setSaving(true);
    try {
      const res = await api<AuthResponse>('/api/auth/change-password', { method: 'POST', body: { currentPassword: current, newPassword: next } });
      setSession(res);
      setCurrent('');
      setNext('');
      setConfirm('');
      setTouched(false);
      toast.success('Contraseña actualizada', 'Se cerraron tus sesiones en otros dispositivos.');
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader title="Cambiar contraseña" subtitle="Mínimo 8 caracteres, con letras y números" icon={<KeyRound className="h-4 w-4" />} />
      <form onSubmit={submit} className="grid gap-4 p-4 sm:p-5">
        <Field label="Contraseña actual">
          <Input type="password" required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </Field>
        <Field label="Nueva contraseña">
          <Input type="password" required autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        </Field>
        <Field label="Confirmar nueva contraseña" error={touched || confirm.length >= next.length ? (problem ?? undefined) : undefined}>
          <Input type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </Field>
        <div className="flex justify-end">
          <Button type="submit" loading={saving}>
            Actualizar contraseña
          </Button>
        </div>
      </form>
    </Card>
  );
}

function AthleteSections() {
  const { data, error, isLoading, mutate } = useApi<AthleteProfile>('/api/athletes/me');
  if (isLoading) return <Loading />;
  if (error || !data) return <ErrorBox error={error} retry={() => mutate()} />;
  return (
    <>
      <Card>
        <CardHeader title="Datos personales" subtitle="Tu información de contacto, contacto de emergencia y objetivo" icon={<UserRound className="h-4 w-4" />} />
        <div className="p-4 sm:p-5">
          <AthleteProfileForm profile={data} staff={false} onSaved={(p) => void mutate(p, { revalidate: false })} />
        </div>
      </Card>
      <Card>
        <CardHeader title="Información médica" subtitle="Lesiones, restricciones, alergias y medicamentos. Solo la ve el equipo del box." icon={<HeartPulse className="h-4 w-4" />} />
        <div className="p-4 sm:p-5">
          <MedicalForm athleteId={data.id} medical={data.medical} onSaved={(m) => void mutate({ ...data, medical: m }, { revalidate: false })} />
        </div>
      </Card>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card card-pad">
          <p className="text-xs text-slate-400">Miembro desde</p>
          <p className="mt-1 text-lg font-semibold text-white">{fmtDate(data.joinedOn)}</p>
        </div>
        <div className="card card-pad">
          <p className="text-xs text-slate-400">Coach</p>
          <p className="mt-1 text-lg font-semibold text-white">{data.coachName ?? 'Sin asignar'}</p>
        </div>
        <div className="card card-pad">
          <p className="text-xs text-slate-400">Nutrióloga</p>
          <p className="mt-1 text-lg font-semibold text-white">{data.nutritionistName ?? 'Sin asignar'}</p>
        </div>
      </div>
    </>
  );
}

export default function ProfilePage() {
  const user = useUser();
  const { logout } = useAuth();
  const router = useRouter();

  const signOut = async () => {
    await logout();
    router.replace('/login');
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Mi perfil"
        subtitle="Tu foto, tus datos y la seguridad de tu cuenta."
        actions={
          <Button variant="secondary" icon={<LogOut className="h-4 w-4" />} onClick={signOut}>
            Cerrar sesión
          </Button>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[340px_1fr]">
        <div className="space-y-5">
          <Card className="card-pad">
            <div className="flex flex-col items-center text-center">
              <AvatarUploader />
              <h2 className="mt-4 font-display text-xl font-semibold uppercase tracking-wide text-white">{user.fullName}</h2>
              <Badge tone="brand" className="mt-1" icon={<ShieldCheck className="h-3 w-3" />}>
                {roleLabel[user.role]}
              </Badge>
            </div>
            <ul className="mt-5 space-y-2 text-sm text-slate-300">
              <li className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-slate-500" aria-hidden /> {user.email}
              </li>
              {user.phone && (
                <li className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-slate-500" aria-hidden /> {user.phone}
                </li>
              )}
            </ul>
            <p className="mt-4 text-[11px] text-slate-500">
              Cuenta creada el {fmtDate(user.createdAt.slice(0, 10))}
              {user.lastLoginAt && ` · último acceso ${fmtDateTime(user.lastLoginAt)}`}
            </p>
            {user.role !== 'Athlete' && <p className="mt-2 text-[11px] text-slate-500">Para cambiar tu nombre, correo o teléfono pide a administración que actualice tu cuenta.</p>}
          </Card>
          <ChangePasswordCard />
        </div>
        <div className="space-y-5">{user.role === 'Athlete' ? <AthleteSections /> : <StaffHelp />}</div>
      </div>
    </div>
  );
}

function StaffHelp() {
  const user = useUser();
  const tips: Record<string, string[]> = {
    Admin: ['Administra usuarios y roles en Usuarios.', 'Planes, membresías y cobros en Membresías y Pagos.', 'Sucursales, horarios, flyers y bitácora en Configuración.'],
    Coach: ['Publica el WOD del día en WODs o genéralo con IA.', 'Registra pruebas físicas (Harvard y repeticiones máximas) en Pruebas.', 'Consulta la evolución y los PRs de tus atletas en Atletas.'],
    Nutritionist: ['Registra evaluaciones corporales y medidas en Nutrición.', 'Sube dietas en PDF/Word y fotos de progreso.', 'Compara evaluaciones y revisa las alertas de composición corporal.'],
  };
  return (
    <Card>
      <CardHeader title="Tu espacio de trabajo" subtitle={`Accesos de ${roleLabel[user.role].toLowerCase()}`} />
      <ul className="space-y-2 p-4 text-sm text-slate-300 sm:p-5">
        {(tips[user.role] ?? []).map((t) => (
          <li key={t} className="flex gap-2">
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" aria-hidden />
            {t}
          </li>
        ))}
      </ul>
    </Card>
  );
}
