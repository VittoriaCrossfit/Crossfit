'use client';

import { AlertTriangle, BadgeDollarSign, CalendarCheck2, Clock, CreditCard, ScanLine, UserPlus, Users } from 'lucide-react';
import Link from 'next/link';
import { BarList, ChartCard, ColumnChart, toTable } from '@/components/charts';
import { Button, Card, CardHeader, ErrorBox, Loading, PageHeader, StatTile } from '@/components/ui';
import { AlertList, ClassesTodayList, SectionLink } from '@/components/widgets';
import { useApi } from '@/lib/api';
import { countLabel, fmtCompact, fmtMoney, greeting } from '@/lib/format';
import type { AdminDashboard as AdminDashboardDto } from '@/lib/types';

export function AdminDashboard({ firstName }: { firstName: string }) {
  const { data, error, isLoading, mutate } = useApi<AdminDashboardDto>('/api/dashboard/admin', { refreshInterval: 120_000 });

  if (isLoading) return <Loading />;
  if (error || !data) return <ErrorBox error={error} retry={() => mutate()} />;

  const money = (n: number) => fmtMoney(n, data.currency);
  const revenueDelta = data.revenueLastMonth > 0 ? ((data.revenueThisMonth - data.revenueLastMonth) / data.revenueLastMonth) * 100 : null;
  const attendance = data.attendanceLast30Days.map((d) => ({ label: d.label, value: d.count }));
  const revenue = data.revenue.map((m) => ({ label: m.label, value: m.amount }));

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${greeting()}, ${firstName}`}
        subtitle="Resumen general del box: atletas, ingresos, asistencia y alertas."
        actions={
          <>
            <Link href="/kiosk">
              <Button variant="secondary" icon={<ScanLine className="h-4 w-4" />}>
                Check-in
              </Button>
            </Link>
            <Link href="/payments?new=1">
              <Button variant="secondary" icon={<CreditCard className="h-4 w-4" />}>
                Registrar pago
              </Button>
            </Link>
            <Link href="/users?new=1">
              <Button icon={<UserPlus className="h-4 w-4" />}>Nuevo atleta</Button>
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatTile
          label="Atletas activos"
          value={data.activeAthletes}
          icon={<Users className="h-4 w-4" />}
          hint={`de ${data.totalAthletes} · ${data.newAthletesThisMonth} nuevos este mes`}
        />
        <StatTile
          label="Ingresos del mes"
          value={money(data.revenueThisMonth)}
          icon={<BadgeDollarSign className="h-4 w-4" />}
          delta={revenueDelta === null ? null : Math.round(revenueDelta)}
          deltaLabel="% vs mes anterior"
        />
        <StatTile label="Membresías activas" value={data.activeMemberships} icon={<CalendarCheck2 className="h-4 w-4" />} hint={`${data.expiringSoon} vencen en 7 días`} />
        <StatTile label="Check-ins hoy" value={data.checkInsToday} icon={<ScanLine className="h-4 w-4" />} hint={`${data.checkInsThisWeek} esta semana · ${data.averageDailyAttendance.toLocaleString('es-MX', { maximumFractionDigits: 1 })}/día`} />
        <StatTile label="Pagos pendientes" value={money(data.pendingAmount)} icon={<Clock className="h-4 w-4" />} hint={countLabel(data.pendingCount, 'pago')} />
        <StatTile
          label="Pagos vencidos"
          value={money(data.overdueAmount)}
          icon={<AlertTriangle className="h-4 w-4" />}
          hint={<span className={data.overdueCount > 0 ? 'text-red-300' : undefined}>{data.overdueCount} vencidos</span>}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Asistencia de los últimos 30 días"
          subtitle="Check-ins por día"
          table={toTable(attendance, 'label', 'value', ['Día', 'Check-ins'], (v) => String(v))}
        >
          <ColumnChart data={attendance} unitLabel="check-ins" format={(v) => String(v)} ariaLabel="Check-ins por día en los últimos 30 días" />
        </ChartCard>
        <Card>
          <CardHeader title="Membresías por plan" subtitle="Atletas con membresía activa" />
          <div className="px-2 pb-4 pt-3 sm:px-3">
            <BarList
              items={data.membershipsByPlan.map((p) => ({
                label: p.label,
                value: p.count,
                hint: data.activeMemberships > 0 ? `${Math.round((p.count / data.activeMemberships) * 100)}%` : undefined,
              }))}
              format={(v) => `${v}`}
              emptyText="Sin membresías activas"
            />
            <div className="mt-4 grid grid-cols-2 gap-2 px-2 text-xs">
              <div className="rounded-xl bg-white/[0.03] p-3">
                <p className="text-slate-500">Sin membresía</p>
                <p className="mt-0.5 text-lg font-semibold text-white">{data.withoutMembership}</p>
              </div>
              <div className="rounded-xl bg-white/[0.03] p-3">
                <p className="text-slate-500">Personal</p>
                <p className="mt-0.5 text-lg font-semibold text-white">
                  {data.coaches + data.nutritionists}
                  <span className="ml-1 text-xs font-normal text-slate-500">
                    {data.coaches} coaches · {data.nutritionists} nutrición
                  </span>
                </p>
              </div>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard title="Ingresos cobrados" subtitle="Últimos 6 meses" table={toTable(revenue, 'label', 'value', ['Mes', 'Cobrado'], money)} action={<SectionLink href="/payments">Ver pagos</SectionLink>}>
          <ColumnChart data={revenue} format={(v) => `$${fmtCompact(v)}`} ariaLabel="Ingresos cobrados por mes" />
        </ChartCard>
        <Card>
          <CardHeader title="Clases de hoy" subtitle={`${data.classesToday.length} clases`} action={<SectionLink href="/classes">Ver horario</SectionLink>} />
          <div className="mt-2">
            <ClassesTodayList classes={data.classesToday} />
          </div>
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
