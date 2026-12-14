'use client';

import { BadgeDollarSign, CalendarDays, Dumbbell, Flame, HeartPulse, QrCode, Target, Trophy } from 'lucide-react';
import Link from 'next/link';
import { ChartCard, ColumnChart, MiniTrend, toTable } from '@/components/charts';
import { PromoBanner } from '@/components/promo';
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, ErrorBox, Loading, Meter, StatTile } from '@/components/ui';
import { AlertList, SectionLink, WodBoardCard, fmtPrValue } from '@/components/widgets';
import { useApi } from '@/lib/api';
import { fmtDateLong, fmtDateShort, fmtNumber, fmtSigned, fmtTime, greeting } from '@/lib/format';
import { membershipStatusLabel } from '@/lib/labels';
import type { AthleteDashboard as AthleteDashboardDto } from '@/lib/types';

export function AthleteDashboard() {
  const { data, error, isLoading, mutate } = useApi<AthleteDashboardDto>('/api/dashboard/athlete');

  if (isLoading) return <Loading />;
  if (error || !data) return <ErrorBox error={error} retry={() => mutate()} />;

  const evo = data.evolution.map((m) => ({
    label: m.label,
    attendance: m.attendance,
    weight: m.weightKg ?? null,
    fat: m.bodyFatPct ?? null,
    muscle: m.muscleMassKg ?? null,
  }));
  const att = data.attendance;
  const body = data.body;
  const ms = data.membership;
  const msTone = !ms ? 'critical' : ms.daysLeft <= 7 ? 'warning' : 'brand';

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <Avatar name={data.fullName} url={data.avatarUrl} size={60} />
          <div>
            <h1 className="font-display text-2xl font-semibold uppercase tracking-wide text-white sm:text-3xl">
              {greeting()}, {data.firstName}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-400">
              <Badge tone="brand">{data.levelLabel}</Badge>
              {data.goal && (
                <span className="inline-flex items-center gap-1">
                  <Target className="h-3.5 w-3.5 text-brand" aria-hidden /> {data.goal}
                </span>
              )}
            </div>
          </div>
        </div>
        <Link href="/attendance">
          <Button icon={<QrCode className="h-4 w-4" />}>Mi QR de check-in</Button>
        </Link>
      </div>

      <PromoBanner />

      {/* WOD + próxima clase + membresía */}
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-3 xl:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold uppercase tracking-wide text-white">WOD de hoy</h2>
            <SectionLink href="/wods">Ver semana</SectionLink>
          </div>
          {data.todayWods.length === 0 ? (
            <Card>
              <EmptyState icon={<Dumbbell className="h-6 w-6" />} title="Tu coach aún no publica el WOD de hoy." text="Vuelve más tarde o revisa la pizarra de la semana." />
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {data.todayWods.map((w) => (
                <WodBoardCard
                  key={w.id}
                  wod={w}
                  action={
                    <Link href={`/wods/${w.id}`} className="rounded-lg bg-brand px-3 py-1.5 font-semibold text-[#0b0b0b] transition hover:bg-brand-300">
                      {w.myScore ? 'Ver ranking' : 'Registrar resultado'}
                    </Link>
                  }
                />
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <Card className="card-pad">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <CalendarDays className="h-4 w-4 text-brand" aria-hidden /> Próxima clase
              </p>
              <SectionLink href="/classes">Reservar</SectionLink>
            </div>
            {data.nextClass ? (
              <div className="mt-3">
                <p className="text-lg font-semibold text-white">
                  {fmtTime(data.nextClass.startTime)} · {data.nextClass.name}
                </p>
                <p className="text-sm text-slate-400">
                  {fmtDateLong(data.nextClass.date)}
                  {data.nextClass.coachName ? ` · ${data.nextClass.coachName}` : ''}
                </p>
                {data.nextClass.status === 'Pending' && (
                  <Badge tone="warning" className="mt-2">
                    Lista de espera #{data.nextClass.waitlistPosition}
                  </Badge>
                )}
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-400">No tienes clases reservadas.</p>
            )}
          </Card>

          <Card className="card-pad">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <BadgeDollarSign className="h-4 w-4 text-brand" aria-hidden /> Membresía
              </p>
              <SectionLink href="/memberships">{ms ? 'Detalles' : 'Contratar'}</SectionLink>
            </div>
            {ms ? (
              <div className="mt-3 space-y-2">
                <div className="flex items-baseline justify-between">
                  <p className="text-lg font-semibold text-white">{ms.plan}</p>
                  <Badge tone={ms.status === 'Active' ? 'good' : 'warning'}>{membershipStatusLabel[ms.status]}</Badge>
                </div>
                <Meter value={ms.daysLeft} max={30} tone={msTone === 'warning' ? 'warning' : 'brand'} label="Días restantes" />
                <p className="text-xs text-slate-400">
                  {ms.daysLeft} días restantes · vence {fmtDateShort(ms.endDate)}
                </p>
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-400">No tienes una membresía activa.</p>
            )}
          </Card>

          {data.lastHarvard && (
            <Card className="card-pad">
              <p className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <HeartPulse className="h-4 w-4 text-brand" aria-hidden /> Último test de Harvard
              </p>
              <p className="mt-2 text-2xl font-semibold text-white">{fmtNumber(data.lastHarvard.result)}</p>
              <p className="text-xs text-slate-400">
                Condición {data.lastHarvard.classificationLabel.toLowerCase()} · {fmtDateShort(data.lastHarvard.date)}
              </p>
            </Card>
          )}
        </div>
      </div>

      {/* Indicadores */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <StatTile label="Asistencias semana" value={att.week} icon={<CalendarDays className="h-4 w-4" />} />
        <StatTile label="Asistencias mes" value={att.month} />
        <StatTile label="Asistencias año" value={att.year} />
        <StatTile label="Racha" value={att.streakWeeks} unit="semanas" icon={<Flame className="h-4 w-4" />} />
        <StatTile label="Peso" value={body ? fmtNumber(body.weightKg) : '—'} unit={body ? 'kg' : undefined} hint={body?.weightDelta != null ? `${fmtSigned(body.weightDelta, 1, ' kg')} vs anterior` : undefined} />
        <StatTile label="Grasa corporal" value={body?.bodyFatPct != null ? fmtNumber(body.bodyFatPct) : '—'} unit={body?.bodyFatPct != null ? '%' : undefined} delta={body?.bodyFatDelta} upIsGood={false} deltaLabel="pp" />
        <StatTile label="Masa muscular" value={body?.muscleMassKg != null ? fmtNumber(body.muscleMassKg) : '—'} unit={body?.muscleMassKg != null ? 'kg' : undefined} delta={body?.muscleDelta} deltaLabel="kg" />
      </div>

      {/* Evolución: gráficas pequeñas separadas (una métrica cada una) */}
      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard title="Asistencia por mes" subtitle="Últimos 6 meses" table={toTable(evo, 'label', 'attendance', ['Mes', 'Asistencias'], (v) => String(v))}>
          <ColumnChart data={evo} dataKey="attendance" format={(v) => String(v)} unitLabel="asistencias" ariaLabel="Asistencias por mes" />
        </ChartCard>
        <Card className="card-pad xl:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">Evolución física</h3>
              <p className="text-xs text-slate-400">Promedio mensual de tus evaluaciones</p>
            </div>
            <SectionLink href="/nutrition">Ver detalle</SectionLink>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <MiniTrend title="Peso" data={evo} dataKey="weight" unit="kg" current={body?.weightKg} change={body?.weightDelta} lowerIsBetter />
            <MiniTrend title="Grasa corporal" data={evo} dataKey="fat" unit="%" current={body?.bodyFatPct} change={body?.bodyFatDelta} lowerIsBetter />
            <MiniTrend title="Masa muscular" data={evo} dataKey="muscle" unit="kg" current={body?.muscleMassKg} change={body?.muscleDelta} />
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Mis últimos PRs" icon={<Trophy className="h-4 w-4" />} action={<SectionLink href="/prs">Ver todos</SectionLink>} />
          {data.latestPrs.length === 0 ? (
            <EmptyState icon={<Trophy className="h-6 w-6" />} title="Aún no tienes PRs registrados." text="Registra tus levantamientos y resultados de WOD: el sistema detecta tus récords automáticamente." />
          ) : (
            <ul className="mt-2 divide-y divide-white/[0.04]">
              {data.latestPrs.map((p, i) => {
                const gain = p.previousValue != null ? p.value - p.previousValue : null;
                return (
                  <li key={`${p.exercise}-${p.achievedOn}-${i}`} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand/10 text-brand">
                      <Trophy className="h-4 w-4" aria-hidden />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-100">
                        {p.exercise}
                        {p.reps && p.reps > 1 && p.unit === 'kg' ? ` · ${p.reps}RM` : ''}
                      </p>
                      <p className="text-xs text-slate-500">{fmtDateShort(p.achievedOn)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold text-white">{fmtPrValue(p.value, p.unit)}</p>
                      {gain !== null && gain > 0 && <p className="text-[11px] font-medium text-status-goodText">+{fmtNumber(gain)}</p>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="Logros e insights" subtitle="Detectados por el análisis inteligente" action={<SectionLink href="/alerts">Ver análisis</SectionLink>} />
          <div className="mt-2">
            <AlertList alerts={data.highlights} empty="Sigue entrenando: aquí aparecerán tus logros." linkAthletes={false} />
          </div>
        </Card>
      </div>
    </div>
  );
}
