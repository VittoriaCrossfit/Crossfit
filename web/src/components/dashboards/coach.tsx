'use client';

import { CalendarClock, ClipboardList, Dumbbell, HeartPulse, Plus, ScanLine, Sparkles, Trophy, UserCheck, UserX } from 'lucide-react';
import Link from 'next/link';
import { BarList, ChartCard, ColumnChart, toTable } from '@/components/charts';
import { Avatar, Button, Card, CardHeader, EmptyState, ErrorBox, Loading, PageHeader, StatTile } from '@/components/ui';
import { AlertList, ClassesTodayList, RecentPrList, SectionLink, WodBoardCard } from '@/components/widgets';
import { useApi } from '@/lib/api';
import { fmtDateShort, greeting } from '@/lib/format';
import type { CoachDashboard as CoachDashboardDto } from '@/lib/types';

export function CoachDashboard({ firstName }: { firstName: string }) {
  const { data, error, isLoading, mutate } = useApi<CoachDashboardDto>('/api/dashboard/coach', { refreshInterval: 120_000 });

  if (isLoading) return <Loading />;
  if (error || !data) return <ErrorBox error={error} retry={() => mutate()} />;

  const weekly = data.weeklyAttendance.map((w) => ({ label: w.label, value: w.count }));

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${greeting()}, coach ${firstName}`}
        subtitle="Tus atletas, el WOD del día y lo que necesita atención."
        actions={
          <>
            <Link href="/kiosk">
              <Button variant="secondary" icon={<ScanLine className="h-4 w-4" />}>
                Check-in
              </Button>
            </Link>
            <Link href="/ai/wod-generator">
              <Button variant="secondary" icon={<Sparkles className="h-4 w-4" />}>
                Generar WOD con IA
              </Button>
            </Link>
            <Link href="/wods?new=1">
              <Button icon={<Plus className="h-4 w-4" />}>Nuevo WOD</Button>
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatTile label="Atletas activos" value={data.activeAthletes} icon={<UserCheck className="h-4 w-4" />} hint="entrenaron en 30 días" />
        <StatTile label="Atletas inactivos" value={data.inactiveAthletes} icon={<UserX className="h-4 w-4" />} hint="sin asistir en 30 días" />
        <StatTile
          label="Asistencia promedio"
          value={data.averageAttendancePerWeek.toLocaleString('es-MX', { maximumFractionDigits: 1 })}
          unit="/semana"
          icon={<CalendarClock className="h-4 w-4" />}
        />
        <StatTile label="PRs del mes" value={data.prsThisMonth} icon={<Trophy className="h-4 w-4" />} />
        <StatTile label="Evaluaciones pendientes" value={data.pendingEvaluations} icon={<HeartPulse className="h-4 w-4" />} hint={<Link href="/tests" className="hover:text-brand">ver lista</Link>} />
        <StatTile label="Check-ins hoy" value={data.checkInsToday} icon={<ClipboardList className="h-4 w-4" />} />
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <div className="space-y-4 xl:col-span-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold uppercase tracking-wide text-white">WOD de hoy</h2>
            <SectionLink href="/wods">Pizarra semanal</SectionLink>
          </div>
          {data.todayWods.length === 0 ? (
            <Card>
              <EmptyState
                icon={<Dumbbell className="h-6 w-6" />}
                title="No hay WOD publicado para hoy."
                action={
                  <Link href="/wods?new=1">
                    <Button size="sm" icon={<Plus className="h-4 w-4" />}>
                      Programar WOD
                    </Button>
                  </Link>
                }
              />
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
              {data.todayWods.map((w) => (
                <WodBoardCard key={w.id} wod={w} href={`/wods/${w.id}`} />
              ))}
            </div>
          )}
        </div>
        <Card className="xl:col-span-2">
          <CardHeader title="Clases de hoy" subtitle={`${data.classesToday.length} clases`} action={<SectionLink href="/classes">Ver horario</SectionLink>} />
          <div className="mt-2">
            <ClassesTodayList classes={data.classesToday} />
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Asistencia semanal"
          subtitle="Check-ins de tus atletas · últimas 12 semanas"
          table={toTable(weekly, 'label', 'value', ['Semana', 'Check-ins'], (v) => String(v))}
        >
          <ColumnChart data={weekly} format={(v) => String(v)} unitLabel="check-ins" ariaLabel="Check-ins por semana" />
        </ChartCard>
        <Card>
          <CardHeader title="PRs recientes" subtitle="Últimos récords personales" action={<SectionLink href="/prs">Ver PRs</SectionLink>} />
          <div className="mt-2">
            <RecentPrList prs={data.recentPrs} />
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader title="Más constantes" subtitle="Asistencias en los últimos 30 días" />
          <div className="px-2 pb-4 pt-3 sm:px-3">
            <BarList items={data.topAttendance.map((a) => ({ label: a.athleteName, value: a.count }))} format={(v) => `${v}`} emptyText="Sin asistencias registradas" />
          </div>
        </Card>
        <Card>
          <CardHeader title="Atletas inactivos" subtitle="Más de 2 semanas sin asistir" action={<SectionLink href="/athletes?status=inactive">Ver todos</SectionLink>} />
          {data.inactive.length === 0 ? (
            <EmptyState title="Todos tus atletas están entrenando." />
          ) : (
            <ul className="mt-2 divide-y divide-white/[0.04]">
              {data.inactive.map((a) => (
                <li key={a.athleteId}>
                  <Link href={`/athletes/${a.athleteId}`} className="flex items-center gap-3 px-4 py-2.5 transition hover:bg-white/[0.02] sm:px-5">
                    <Avatar name={a.athleteName} url={a.avatarUrl} size={32} />
                    <span className="min-w-0 flex-1 truncate text-sm text-slate-200">{a.athleteName}</span>
                    <span className="text-xs text-slate-500">{a.lastAttendance ? `Última: ${fmtDateShort(a.lastAttendance)}` : 'Nunca ha asistido'}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="Alertas inteligentes" subtitle={`${data.openAlerts} abiertas`} action={<SectionLink href="/alerts">Ver todas</SectionLink>} />
          <div className="mt-2">
            <AlertList alerts={data.alerts} />
          </div>
        </Card>
      </div>
    </div>
  );
}
