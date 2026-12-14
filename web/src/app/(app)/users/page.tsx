'use client';

import { Copy, KeyRound, Pencil, Plus, Search, ShieldCheck, Trash2, UserCog, Users } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent, type ReactNode } from 'react';
import { RequireRole } from '@/components/shell';
import { useToast } from '@/components/toast';
import { Avatar, Badge, Button, Card, Checkbox, EmptyState, ErrorBox, Field, Input, Loading, Modal, PageHeader, Pagination, Select, StatTile, TableWrap, Textarea, type Tone } from '@/components/ui';
import { api, del, qs, useApi } from '@/lib/api';
import { useUser } from '@/lib/auth';
import { fmtDate, timeAgo } from '@/lib/format';
import { useDebounced } from '@/lib/hooks';
import { enumOptions, genderLabel, levelLabel, roleLabel } from '@/lib/labels';
import type { AthleteLevel, Branch, CreateUserResponse, Gender, Paged, Role, StaffMember, User } from '@/lib/types';
import { numOrNull, passwordProblem } from '@/lib/validation';

const roleTone: Record<Role, Tone> = { Admin: 'brand', Coach: 'info', Nutritionist: 'good', Athlete: 'neutral' };
const ROLES: Role[] = ['Admin', 'Coach', 'Nutritionist', 'Athlete'];

function RoleCount({ role, icon }: { role: Role; icon: ReactNode }) {
  const { data } = useApi<Paged<User>>(`/api/users?role=${role}&pageSize=1`);
  const label = { Admin: 'Administradores', Coach: 'Coaches', Nutritionist: 'Nutriólogas', Athlete: 'Atletas' }[role];
  return <StatTile label={label} value={data ? data.total : '—'} icon={icon} />;
}

function UsersContent() {
  const me = useUser();
  const toast = useToast();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [role, setRole] = useState<Role | ''>('');
  const [active, setActive] = useState<'' | 'true' | 'false'>('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const term = useDebounced(search.trim());
  const { data, error, isLoading, mutate } = useApi<Paged<User>>(`/api/users${qs({ role, active, search: term, page, pageSize: 25 })}`, { keepPreviousData: true });
  const [createOpen, setCreateOpen] = useState(params.get('new') === '1');
  const [editing, setEditing] = useState<User | null>(null);
  const [created, setCreated] = useState<CreateUserResponse | null>(null);

  const closeCreate = () => {
    setCreateOpen(false);
    if (params.get('new')) router.replace(pathname);
  };

  const remove = async (u: User) => {
    if (!window.confirm(`¿Eliminar a ${u.fullName}? Se desactiva su acceso; su historial (pagos, resultados, evaluaciones) se conserva.`)) return;
    try {
      await del(`/api/users/${u.id}`);
      toast.success('Usuario eliminado');
      void mutate();
    } catch (err) {
      toast.error(err);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Usuarios y roles"
        subtitle="Cuentas de administración, coaches, nutrióloga y atletas."
        actions={
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
            Nuevo usuario
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <RoleCount role="Athlete" icon={<Users className="h-4 w-4" />} />
        <RoleCount role="Coach" icon={<UserCog className="h-4 w-4" />} />
        <RoleCount role="Nutritionist" icon={<UserCog className="h-4 w-4" />} />
        <RoleCount role="Admin" icon={<ShieldCheck className="h-4 w-4" />} />
      </div>

      <Card>
        <div className="flex flex-col gap-3 p-4 sm:p-5 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Nombre, correo o teléfono"
              className="pl-9"
              aria-label="Buscar usuarios"
            />
          </div>
          <Select
            className="md:w-48"
            value={role}
            onChange={(e) => {
              setRole(e.target.value as Role | '');
              setPage(1);
            }}
            placeholder="Todos los roles"
            options={enumOptions(roleLabel)}
            aria-label="Rol"
          />
          <Select
            className="md:w-40"
            value={active}
            onChange={(e) => {
              setActive(e.target.value as '' | 'true' | 'false');
              setPage(1);
            }}
            placeholder="Todos"
            options={[
              { value: 'true', label: 'Activos' },
              { value: 'false', label: 'Inactivos' },
            ]}
            aria-label="Estado"
          />
        </div>

        {isLoading && !data ? (
          <Loading />
        ) : error ? (
          <div className="px-5 pb-5">
            <ErrorBox error={error} retry={() => mutate()} />
          </div>
        ) : (data?.items ?? []).length === 0 ? (
          <EmptyState title="No hay usuarios con esos filtros." />
        ) : (
          <>
            <TableWrap>
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Usuario</th>
                    <th>Rol</th>
                    <th>Teléfono</th>
                    <th>Estado</th>
                    <th>Último acceso</th>
                    <th>Alta</th>
                    <th className="text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.items ?? []).map((u) => (
                    <tr key={u.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <Avatar name={u.fullName} url={u.avatarUrl} size={34} />
                          <div className="min-w-0">
                            {u.role === 'Athlete' ? (
                              <Link href={`/athletes/${u.id}`} className="block truncate font-medium text-slate-100 hover:text-brand">
                                {u.fullName}
                              </Link>
                            ) : (
                              <p className="truncate font-medium text-slate-100">{u.fullName}</p>
                            )}
                            <p className="truncate text-xs text-slate-500">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td>
                        <Badge tone={roleTone[u.role]}>{roleLabel[u.role]}</Badge>
                      </td>
                      <td className="num text-xs text-slate-400">{u.phone ?? '—'}</td>
                      <td>{u.isActive ? <Badge tone="good">Activo</Badge> : <Badge>Inactivo</Badge>}</td>
                      <td className="text-xs text-slate-400">{u.lastLoginAt ? timeAgo(u.lastLoginAt) : 'Nunca'}</td>
                      <td className="num text-xs text-slate-400">{fmtDate(u.createdAt.slice(0, 10))}</td>
                      <td className="whitespace-nowrap text-right">
                        <button type="button" onClick={() => setEditing(u)} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white" aria-label={`Editar ${u.fullName}`} title="Editar">
                          <Pencil className="h-4 w-4" />
                        </button>
                        {u.id !== me.id && (
                          <button type="button" onClick={() => remove(u)} className="rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-red-300" aria-label={`Eliminar ${u.fullName}`} title="Eliminar">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
            <Pagination page={data?.page ?? 1} pageSize={data?.pageSize ?? 25} total={data?.total ?? 0} onChange={setPage} />
          </>
        )}
      </Card>

      {createOpen && (
        <CreateUserModal
          onClose={closeCreate}
          onCreated={(res) => {
            closeCreate();
            void mutate();
            if (res.temporaryPassword) setCreated(res);
            else toast.success('Usuario creado', res.user.email);
          }}
        />
      )}
      {editing && (
        <EditUserModal
          key={editing.id}
          user={editing}
          isMe={editing.id === me.id}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void mutate();
          }}
        />
      )}
      {created && <TemporaryPasswordModal result={created} onClose={() => setCreated(null)} />}
    </div>
  );
}

function useBranches() {
  return useApi<Branch[]>('/api/branches');
}

function CreateUserModal({ onClose, onCreated }: { onClose: () => void; onCreated: (res: CreateUserResponse) => void }) {
  const toast = useToast();
  const branches = useBranches();
  const coaches = useApi<StaffMember[]>('/api/staff?role=Coach');
  const nutritionists = useApi<StaffMember[]>('/api/staff?role=Nutritionist');
  const [role, setRole] = useState<Role>('Athlete');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [branchId, setBranchId] = useState('');
  const [password, setPassword] = useState('');
  const [sendWelcome, setSendWelcome] = useState(true);
  const [birthDate, setBirthDate] = useState('');
  const [gender, setGender] = useState<Gender | ''>('');
  const [height, setHeight] = useState('');
  const [level, setLevel] = useState<AthleteLevel>('Beginner');
  const [goal, setGoal] = useState('');
  const [coachId, setCoachId] = useState('');
  const [nutritionistId, setNutritionistId] = useState('');
  const [saving, setSaving] = useState(false);
  const pwError = password ? passwordProblem(password) : null;
  const athlete = role === 'Athlete';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (pwError) return;
    setSaving(true);
    try {
      const res = await api<CreateUserResponse>('/api/users', {
        method: 'POST',
        body: {
          email: email.trim(),
          password: password || null,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          phone: phone.trim() || null,
          role,
          branchId: branchId || null,
          isActive: true,
          sendWelcomeEmail: !password && sendWelcome,
          birthDate: athlete && birthDate ? birthDate : null,
          gender: athlete && gender ? gender : null,
          heightCm: athlete ? numOrNull(height) : null,
          level: athlete ? level : null,
          goal: athlete && goal.trim() ? goal.trim() : null,
          coachId: athlete && coachId ? coachId : null,
          nutritionistId: athlete && nutritionistId ? nutritionistId : null,
        },
      });
      onCreated(res);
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
      title="Nuevo usuario"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="user-form" loading={saving}>
            Crear usuario
          </Button>
        </>
      }
    >
      <form id="user-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Rol">
          <Select value={role} onChange={(e) => setRole(e.target.value as Role)} options={ROLES.map((r) => ({ value: r, label: roleLabel[r] }))} />
        </Field>
        <Field label="Sucursal">
          <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} placeholder="Sin asignar" options={(branches.data ?? []).map((b) => ({ value: b.id, label: b.name }))} />
        </Field>
        <Field label="Nombre(s)">
          <Input required maxLength={80} value={firstName} onChange={(e) => setFirstName(e.target.value)} />
        </Field>
        <Field label="Apellidos">
          <Input required maxLength={120} value={lastName} onChange={(e) => setLastName(e.target.value)} />
        </Field>
        <Field label="Correo">
          <Input type="email" required maxLength={150} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
        </Field>
        <Field label="Teléfono">
          <Input type="tel" maxLength={30} value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
        <Field label="Contraseña" hint="Déjala vacía para generar una temporal segura" error={pwError ?? undefined} className="sm:col-span-2">
          <Input type="text" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" placeholder="Generar automáticamente" />
        </Field>
        {!password && (
          <div className="sm:col-span-2">
            <Checkbox label="Enviar correo de bienvenida con la contraseña temporal" checked={sendWelcome} onChange={setSendWelcome} />
          </div>
        )}

        {athlete && (
          <>
            <div className="sm:col-span-2 mt-1 border-t border-white/[0.06] pt-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Datos del atleta</p>
            </div>
            <Field label="Fecha de nacimiento">
              <Input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />
            </Field>
            <Field label="Género">
              <Select value={gender} onChange={(e) => setGender(e.target.value as Gender | '')} placeholder="—" options={enumOptions(genderLabel)} />
            </Field>
            <Field label="Estatura (cm)">
              <Input type="number" min={100} max={230} step="0.1" value={height} onChange={(e) => setHeight(e.target.value)} />
            </Field>
            <Field label="Nivel">
              <Select value={level} onChange={(e) => setLevel(e.target.value as AthleteLevel)} options={enumOptions(levelLabel)} />
            </Field>
            <Field label="Coach">
              <Select value={coachId} onChange={(e) => setCoachId(e.target.value)} placeholder="Sin asignar" options={(coaches.data ?? []).map((c) => ({ value: c.id, label: c.fullName }))} />
            </Field>
            <Field label="Nutrióloga">
              <Select value={nutritionistId} onChange={(e) => setNutritionistId(e.target.value)} placeholder="Sin asignar" options={(nutritionists.data ?? []).map((c) => ({ value: c.id, label: c.fullName }))} />
            </Field>
            <Field label="Objetivo" className="sm:col-span-2">
              <Textarea rows={2} maxLength={300} value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Ej. bajar % de grasa y lograr mi primer muscle up" />
            </Field>
          </>
        )}
      </form>
    </Modal>
  );
}

function EditUserModal({ user, isMe, onClose, onSaved }: { user: User; isMe: boolean; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const branches = useBranches();
  const [firstName, setFirstName] = useState(user.firstName);
  const [lastName, setLastName] = useState(user.lastName);
  const [email, setEmail] = useState(user.email);
  const [phone, setPhone] = useState(user.phone ?? '');
  const [branchId, setBranchId] = useState(user.branchId ?? '');
  const [isActive, setIsActive] = useState(user.isActive);
  const [role, setRole] = useState<Role>(user.role);
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [savingRole, setSavingRole] = useState(false);
  const [savingPw, setSavingPw] = useState(false);
  const pwError = newPassword ? passwordProblem(newPassword) : null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api(`/api/users/${user.id}`, {
        method: 'PUT',
        body: { email: email.trim(), firstName: firstName.trim(), lastName: lastName.trim(), phone: phone.trim() || null, branchId: branchId || null, isActive },
      });
      toast.success('Usuario actualizado');
      onSaved();
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  const changeRole = async () => {
    if (role === user.role) return;
    if (!window.confirm(`¿Cambiar el rol de ${user.fullName} a ${roleLabel[role]}? Se cerrarán sus sesiones abiertas para aplicar los nuevos permisos.`)) return;
    setSavingRole(true);
    try {
      await api(`/api/users/${user.id}/role`, { method: 'PUT', body: { role } });
      toast.success('Rol actualizado', `${user.fullName} ahora es ${roleLabel[role]}.`);
      onSaved();
    } catch (err) {
      toast.error(err);
    } finally {
      setSavingRole(false);
    }
  };

  const setPassword = async () => {
    if (!newPassword || pwError) return;
    setSavingPw(true);
    try {
      await api(`/api/users/${user.id}/password`, { method: 'PUT', body: { newPassword } });
      toast.success('Contraseña restablecida', 'Se cerraron sus sesiones abiertas.');
      setNewPassword('');
    } catch (err) {
      toast.error(err);
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`Editar · ${user.fullName}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cerrar
          </Button>
          <Button type="submit" form="edit-user-form" loading={saving}>
            Guardar datos
          </Button>
        </>
      }
    >
      <form id="edit-user-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre(s)">
          <Input required maxLength={80} value={firstName} onChange={(e) => setFirstName(e.target.value)} />
        </Field>
        <Field label="Apellidos">
          <Input required maxLength={120} value={lastName} onChange={(e) => setLastName(e.target.value)} />
        </Field>
        <Field label="Correo">
          <Input type="email" required maxLength={150} value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Teléfono">
          <Input type="tel" maxLength={30} value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
        <Field label="Sucursal">
          <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} placeholder="Sin asignar" options={(branches.data ?? []).map((b) => ({ value: b.id, label: b.name }))} />
        </Field>
        <div className="flex items-end pb-2">
          {isMe ? <p className="text-xs text-slate-500">No puedes desactivar tu propia cuenta.</p> : <Checkbox label="Cuenta activa (puede iniciar sesión)" checked={isActive} onChange={setIsActive} />}
        </div>
      </form>

      <div className="mt-6 grid gap-4 border-t border-white/[0.06] pt-5 sm:grid-cols-2">
        <div>
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-100">
            <ShieldCheck className="h-4 w-4 text-brand" aria-hidden /> Rol y permisos
          </p>
          <div className="flex gap-2">
            <Select value={role} onChange={(e) => setRole(e.target.value as Role)} options={ROLES.map((r) => ({ value: r, label: roleLabel[r] }))} disabled={isMe} aria-label="Rol" />
            <Button variant="secondary" onClick={changeRole} loading={savingRole} disabled={role === user.role || isMe}>
              Aplicar
            </Button>
          </div>
          {isMe && <p className="mt-1 text-xs text-slate-500">No puedes cambiar tu propio rol.</p>}
        </div>
        <div>
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-100">
            <KeyRound className="h-4 w-4 text-brand" aria-hidden /> Restablecer contraseña
          </p>
          <div className="flex gap-2">
            <Input type="text" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Nueva contraseña" autoComplete="new-password" aria-label="Nueva contraseña" />
            <Button variant="secondary" onClick={setPassword} loading={savingPw} disabled={!newPassword || !!pwError}>
              Guardar
            </Button>
          </div>
          {pwError && <p className="mt-1 text-xs text-red-300">{pwError}</p>}
        </div>
      </div>
    </Modal>
  );
}

function TemporaryPasswordModal({ result, onClose }: { result: CreateUserResponse; onClose: () => void }) {
  const toast = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`Usuario: ${result.user.email}\nContraseña temporal: ${result.temporaryPassword}`);
      toast.success('Datos copiados');
    } catch {
      toast.info('Copia los datos manualmente');
    }
  };
  return (
    <Modal open onClose={onClose} size="sm" title="Usuario creado">
      <p className="text-sm text-slate-300">
        Comparte estos datos con <span className="font-semibold text-white">{result.user.fullName}</span>. La contraseña temporal solo se muestra una vez; podrá cambiarla desde su perfil.
      </p>
      <dl className="mt-4 space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-slate-400">Usuario</dt>
          <dd className="font-medium text-white">{result.user.email}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-slate-400">Contraseña temporal</dt>
          <dd className="num font-mono font-semibold text-brand">{result.temporaryPassword}</dd>
        </div>
      </dl>
      <Button className="mt-4 w-full" icon={<Copy className="h-4 w-4" />} onClick={copy}>
        Copiar datos
      </Button>
    </Modal>
  );
}

export default function UsersPage() {
  return (
    <RequireRole roles={['Admin']}>
      <Suspense fallback={<Loading />}>
        <UsersContent />
      </Suspense>
    </RequireRole>
  );
}
