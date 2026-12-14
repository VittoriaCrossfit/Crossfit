'use client';

import { CheckCircle2, CircleSlash, Search, UserPlus, Users } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { RequireRole } from '@/components/shell';
import { Avatar, Badge, Button, Card, Checkbox, EmptyState, ErrorBox, Input, Loading, PageHeader, Select, TableWrap } from '@/components/ui';
import { qs, useApi } from '@/lib/api';
import { useUser } from '@/lib/auth';
import { fmtDate, timeAgo } from '@/lib/format';
import { useDebounced } from '@/lib/hooks';
import { enumOptions, levelLabel } from '@/lib/labels';
import type { AthleteLevel, AthleteListItem } from '@/lib/types';

function AthletesList() {
  const user = useUser();
  const router = useRouter();
  const params = useSearchParams();
  const [search, setSearch] = useState('');
  const [level, setLevel] = useState<AthleteLevel | ''>('');
  const [status, setStatus] = useState(params.get('status') ?? '');
  const [mine, setMine] = useState(user.role !== 'Admin');
  const term = useDebounced(search.trim());

  const { data, error, isLoading, mutate } = useApi<AthleteListItem[]>(`/api/athletes${qs({ search: term, level, status, mine: mine || undefined })}`, {
    keepPreviousData: true,
  });
  const list = data ?? [];
  const activeCount = list.filter((a) => a.trainingActive).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Atletas"
        subtitle="Perfiles, nivel, coach y nutrióloga asignados, asistencia y membresía."
        actions={
          user.role === 'Admin' ? (
            <Link href="/users?new=1">
              <Button icon={<UserPlus className="h-4 w-4" />}>Nuevo atleta</Button>
            </Link>
          ) : undefined
        }
      />

      <Card className="card-pad">
        <div className="grid gap-3 md:grid-cols-[1fr_200px_200px_auto] md:items-center">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por nombre o correo" className="pl-9" />
          </div>
          <Select value={level} onChange={(e) => setLevel(e.target.value as AthleteLevel | '')} placeholder="Todos los niveles" options={enumOptions(levelLabel)} />
          <Select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            placeholder="Activos e inactivos"
            options={[
              { value: 'active', label: 'Entrenando (30 días)' },
              { value: 'inactive', label: 'Inactivos' },
            ]}
          />
          {user.role !== 'Admin' && <Checkbox label="Solo mis atletas" checked={mine} onChange={setMine} />}
        </div>
      </Card>

      <Card>
        <div className="flex items-center justify-between px-4 pt-4 text-xs text-slate-400 sm:px-5">
          <span>
            {list.length} atletas · {activeCount} entrenando
          </span>
        </div>
        {isLoading && !data ? (
          <Loading />
        ) : error ? (
          <div className="p-5">
            <ErrorBox error={error} retry={() => mutate()} />
          </div>
        ) : list.length === 0 ? (
          <EmptyState icon={<Users className="h-6 w-6" />} title="No se encontraron atletas con esos filtros." />
        ) : (
          <TableWrap>
            <table className="table-base mt-2">
              <thead>
                <tr>
                  <th>Atleta</th>
                  <th>Nivel</th>
                  <th>Coach</th>
                  <th>Nutrióloga</th>
                  <th>Última asistencia</th>
                  <th>Estado</th>
                  <th>Membresía</th>
                </tr>
              </thead>
              <tbody>
                {list.map((a) => (
                  <tr key={a.id} onClick={() => router.push(`/athletes/${a.id}`)} className="cursor-pointer">
                    <td>
                      <div className="flex items-center gap-3">
                        <Avatar name={a.fullName} url={a.avatarUrl} size={34} />
                        <div className="min-w-0">
                          <Link href={`/athletes/${a.id}`} className="block truncate font-medium text-slate-100 hover:text-brand" onClick={(e) => e.stopPropagation()}>
                            {a.fullName}
                          </Link>
                          <p className="truncate text-xs text-slate-500">{a.email}</p>
                        </div>
                      </div>
                    </td>
                    <td>
                      <Badge tone="brand">{levelLabel[a.level]}</Badge>
                    </td>
                    <td className="text-slate-300">{a.coachName ?? '—'}</td>
                    <td className="text-slate-300">{a.nutritionistName ?? '—'}</td>
                    <td className="whitespace-nowrap text-xs text-slate-400">{a.lastAttendance ? `${fmtDate(a.lastAttendance)} · ${timeAgo(`${a.lastAttendance}T12:00:00`)}` : 'Nunca'}</td>
                    <td>
                      {!a.isActive ? (
                        <Badge icon={<CircleSlash className="h-3 w-3" />}>Cuenta inactiva</Badge>
                      ) : a.trainingActive ? (
                        <Badge tone="good" icon={<CheckCircle2 className="h-3 w-3" />}>
                          Entrenando
                        </Badge>
                      ) : (
                        <Badge tone="warning" icon={<CircleSlash className="h-3 w-3" />}>
                          Inactivo
                        </Badge>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-xs">
                      {a.hasActiveMembership ? (
                        <span className="text-slate-300">Vigente al {fmtDate(a.membershipEndDate)}</span>
                      ) : (
                        <Badge tone="critical">Sin membresía</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Card>
    </div>
  );
}

export default function AthletesPage() {
  return (
    <RequireRole roles={['Admin', 'Coach', 'Nutritionist']}>
      <Suspense fallback={<Loading />}>
        <AthletesList />
      </Suspense>
    </RequireRole>
  );
}
