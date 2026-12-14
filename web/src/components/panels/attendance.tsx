'use client';

import { CalendarCheck2, Flame } from 'lucide-react';
import { ChartCard, ColumnChart, toTable } from '@/components/charts';
import { Badge, Card, CardHeader, EmptyState, ErrorBox, Loading, StatTile, TableWrap, cn } from '@/components/ui';
import { qs, useApi } from '@/lib/api';
import { addDays, fmtDate, fmtTime, fmtWeekday, todayIso, weekStart } from '@/lib/format';
import { checkInMethodLabel } from '@/lib/labels';
import type { Attendance, AttendanceStats } from '@/lib/types';

const DAY_LABELS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

/** Indicadores de asistencia (semana, mes, año, racha), serie semanal y calendario de 12 semanas. */
export function AttendancePanel({ athleteId }: { athleteId?: string }) {
  const today = todayIso();
  const firstWeek = addDays(weekStart(today), -7 * 11);
  const stats = useApi<AttendanceStats>(`/api/attendance/stats${qs({ athleteId })}`);
  const list = useApi<Attendance[]>(`/api/attendance${qs({ athleteId, from: addDays(today, -365), to: today })}`);

  if (stats.isLoading) return <Loading />;
  if (stats.error || !stats.data) return <ErrorBox error={stats.error} retry={() => stats.mutate()} />;

  const s = stats.data;
  const weekly = s.weekly.map((w) => ({ label: w.label, value: w.count }));
  const attended = new Set((list.data ?? []).map((a) => a.date));

  // Calendario: 12 columnas (semanas) × 7 filas (lunes a domingo).
  const weeks = Array.from({ length: 12 }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(firstWeek, w * 7 + d)));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatTile label="Esta semana" value={s.week} unit="clases" icon={<CalendarCheck2 className="h-4 w-4" />} />
        <StatTile label="Este mes" value={s.month} unit="clases" />
        <StatTile label="Este año" value={s.year} unit="clases" />
        <StatTile label="Promedio semanal" value={s.averagePerWeek.toLocaleString('es-MX', { maximumFractionDigits: 1 })} hint="últimas 12 semanas" />
        <StatTile label="Racha" value={s.streakWeeks} unit="semanas" icon={<Flame className="h-4 w-4" />} hint="semanas seguidas" />
        <StatTile label="Última asistencia" value={s.lastAttendance ? fmtDate(s.lastAttendance) : '—'} />
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <ChartCard className="xl:col-span-3" title="Asistencia semanal" subtitle="Últimas 12 semanas" table={toTable(weekly, 'label', 'value', ['Semana', 'Clases'], (v) => String(v))}>
          <ColumnChart data={weekly} format={(v) => String(v)} unitLabel="clases" ariaLabel="Clases por semana" />
        </ChartCard>
        <Card className="xl:col-span-2">
          <CardHeader title="Calendario" subtitle="Días con check-in en las últimas 12 semanas" />
          <div className="flex gap-2 overflow-x-auto p-4 sm:p-5">
            <div className="grid shrink-0 grid-rows-7 gap-1 pt-0 text-[10px] text-slate-500">
              {DAY_LABELS.map((d, i) => (
                <span key={i} className="flex h-4 items-center">
                  {d}
                </span>
              ))}
            </div>
            {weeks.map((days, wi) => (
              <div key={wi} className="grid shrink-0 grid-rows-7 gap-1">
                {days.map((d) => {
                  const future = d > today;
                  const on = attended.has(d);
                  return (
                    <span
                      key={d}
                      title={`${fmtWeekday(d, 'long')} ${fmtDate(d)}${on ? ' · asistió' : ''}`}
                      className={cn('h-4 w-4 rounded-[4px]', future ? 'bg-transparent' : on ? 'bg-brand' : 'bg-white/[0.06]', d === today && 'ring-1 ring-white/60')}
                    />
                  );
                })}
              </div>
            ))}
          </div>
          <div className="flex items-center gap-3 px-5 pb-4 text-[11px] text-slate-500">
            <span className="flex items-center gap-1">
              <span className="h-3 w-3 rounded-[3px] bg-brand" /> Asistió
            </span>
            <span className="flex items-center gap-1">
              <span className="h-3 w-3 rounded-[3px] bg-white/[0.06]" /> Sin asistencia
            </span>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader title="Historial de check-ins" subtitle="Último año" />
        {list.isLoading ? (
          <Loading />
        ) : (list.data ?? []).length === 0 ? (
          <EmptyState title="Sin asistencias registradas" />
        ) : (
          <TableWrap>
            <table className="table-base mt-2">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Hora</th>
                  <th>Clase</th>
                  <th>Método</th>
                </tr>
              </thead>
              <tbody>
                {(list.data ?? []).slice(0, 60).map((a) => (
                  <tr key={a.id}>
                    <td className="num whitespace-nowrap">
                      {fmtWeekday(a.date)} {fmtDate(a.date)}
                    </td>
                    <td className="num">{fmtTime(a.time)}</td>
                    <td className="text-slate-400">{a.className ?? '—'}</td>
                    <td>
                      <Badge tone={a.method === 'QR' ? 'brand' : 'neutral'}>{checkInMethodLabel[a.method]}</Badge>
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
