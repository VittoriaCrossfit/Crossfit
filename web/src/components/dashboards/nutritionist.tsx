'use client';

import { Apple, ClipboardList, Plus, TrendingDown, TrendingUp, UserCheck, Users } from 'lucide-react';
import Link from 'next/link';
import { ChartCard, ColumnChart, toTable } from '@/components/charts';
import { Avatar, Button, Card, CardHeader, EmptyState, ErrorBox, Loading, PageHeader, StatTile, TableWrap } from '@/components/ui';
import { AlertList, SectionLink } from '@/components/widgets';
import { useApi } from '@/lib/api';
import { fmtDateShort, fmtNumber, fmtSigned, greeting } from '@/lib/format';
import type { NutritionistDashboard as NutritionistDashboardDto } from '@/lib/types';

/** Cambio con color según si es bueno (icono + signo, nunca solo color). */
function Change({ from, to, unit, lowerIsBetter }: { from?: number | null; to?: number | null; unit: string; lowerIsBetter: boolean }) {
  if (from === null || from === undefined || to === null || to === undefined) return <span className="text-slate-500">—</span>;
  const diff = Math.round((to - from) * 10) / 10;
  const good = diff === 0 ? null : diff < 0 === lowerIsBetter;
  return (
    <span className="num whitespace-nowrap">
      <span className="text-slate-400">{fmtNumber(from)}</span>
      <span className="mx-1 text-slate-600">→</span>
      <span className="font-medium text-slate-100">{fmtNumber(to)}</span>
      <span className={good === null ? 'ml-1.5 text-slate-500' : good ? 'ml-1.5 text-status-goodText' : 'ml-1.5 text-red-300'}>
        {diff === 0 ? '=' : `${diff < 0 ? '▼' : '▲'} ${fmtSigned(diff, 1, ` ${unit}`)}`}
      </span>
    </span>
  );
}

export function NutritionistDashboard({ firstName }: { firstName: string }) {
  const { data, error, isLoading, mutate } = useApi<NutritionistDashboardDto>('/api/dashboard/nutritionist', { refreshInterval: 120_000 });

  if (isLoading) return <Loading />;
  if (error || !data) return <ErrorBox error={error} retry={() => mutate()} />;

  const byWeek = data.evaluationsByWeek.map((d) => ({ label: d.label, value: d.count }));

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${greeting()}, ${firstName}`}
        subtitle="Composición corporal, evaluaciones pendientes y evolución de tus atletas."
        actions={
          <Link href="/nutrition">
            <Button icon={<Plus className="h-4 w-4" />}>Registrar evaluación</Button>
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatTile label="Con plan nutricional" value={data.athletesWithPlan} icon={<Apple className="h-4 w-4" />} />
        <StatTile label="Asignados a mí" value={data.assignedToMe} icon={<Users className="h-4 w-4" />} />
        <StatTile label="Evaluaciones pendientes" value={data.pendingEvaluations} icon={<ClipboardList className="h-4 w-4" />} hint="evaluación vencida" />
        <StatTile label="Evaluaciones este mes" value={data.evaluationsThisMonth} icon={<UserCheck className="h-4 w-4" />} />
        <StatTile
          label="Bajaron % de grasa"
          value={data.improvingFat}
          icon={<TrendingDown className="h-4 w-4 text-status-goodText" />}
          hint={data.averageFatChange !== null && data.averageFatChange !== undefined ? `promedio ${fmtSigned(data.averageFatChange, 1, ' pp')}` : undefined}
        />
        <StatTile
          label="Subieron % de grasa"
          value={data.worseningFat}
          icon={<TrendingUp className="h-4 w-4 text-red-300" />}
          hint={data.averageMuscleChange !== null && data.averageMuscleChange !== undefined ? `músculo prom. ${fmtSigned(data.averageMuscleChange, 1, ' kg')}` : undefined}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Evaluaciones realizadas"
          subtitle="Por semana"
          table={toTable(byWeek, 'label', 'value', ['Semana', 'Evaluaciones'], (v) => String(v))}
        >
          <ColumnChart data={byWeek} format={(v) => String(v)} unitLabel="evaluaciones" ariaLabel="Evaluaciones por semana" />
        </ChartCard>
        <Card>
          <CardHeader title="Evaluaciones pendientes" subtitle="Sin evaluación reciente" action={<SectionLink href="/nutrition">Ir a nutrición</SectionLink>} />
          {data.pending.length === 0 ? (
            <EmptyState title="Todas las evaluaciones están al día." />
          ) : (
            <ul className="mt-2 divide-y divide-white/[0.04]">
              {data.pending.map((p) => (
                <li key={p.athleteId}>
                  <Link href={`/nutrition?athlete=${p.athleteId}`} className="flex items-center gap-3 px-4 py-2.5 transition hover:bg-white/[0.02] sm:px-5">
                    <Avatar name={p.athleteName} size={30} />
                    <span className="min-w-0 flex-1 truncate text-sm text-slate-200">{p.athleteName}</span>
                    <span className="text-xs text-slate-500">{p.lastEvaluation ? `hace ${p.daysSince} días` : 'Sin evaluación'}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Cambios recientes en composición corporal" subtitle="Primera vs. última evaluación de los últimos 90 días" />
          {data.changes.length === 0 ? (
            <EmptyState title="Aún no hay suficientes evaluaciones para comparar." />
          ) : (
            <TableWrap>
              <table className="table-base mt-3">
                <thead>
                  <tr>
                    <th>Atleta</th>
                    <th>Periodo</th>
                    <th>Peso (kg)</th>
                    <th>Grasa (%)</th>
                    <th>Músculo (kg)</th>
                  </tr>
                </thead>
                <tbody>
                  {data.changes.map((c) => (
                    <tr key={c.athleteId}>
                      <td>
                        <Link href={`/nutrition?athlete=${c.athleteId}`} className="flex items-center gap-2 hover:text-brand">
                          <Avatar name={c.athleteName} url={c.avatarUrl} size={26} />
                          <span className="truncate">{c.athleteName}</span>
                        </Link>
                      </td>
                      <td className="whitespace-nowrap text-xs text-slate-400">
                        {fmtDateShort(c.from)} – {fmtDateShort(c.to)}
                      </td>
                      <td>
                        <Change from={c.weightFrom} to={c.weightTo} unit="kg" lowerIsBetter />
                      </td>
                      <td>
                        <Change from={c.fatFrom} to={c.fatTo} unit="pp" lowerIsBetter />
                      </td>
                      <td>
                        <Change from={c.muscleFrom} to={c.muscleTo} unit="kg" lowerIsBetter={false} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Card>
        <Card>
          <CardHeader title="Alertas nutricionales" subtitle={`${data.openAlerts} abiertas`} action={<SectionLink href="/alerts">Ver todas</SectionLink>} />
          <div className="mt-2">
            <AlertList alerts={data.alerts} />
          </div>
        </Card>
      </div>
    </div>
  );
}
