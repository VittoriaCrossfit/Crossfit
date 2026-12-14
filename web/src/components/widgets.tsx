'use client';

import { AlertOctagon, AlertTriangle, CheckCircle2, Clock, Info, Sparkles, TrendingUp, Trophy, Users } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { fmtDateShort, fmtTime, timeAgo } from '@/lib/format';
import { alertTypeLabel, scoreTypeLabel, severityLabel, wodLevelLabel, wodTypeLabel } from '@/lib/labels';
import type { AlertBrief, AlertSeverity, ClassToday, RecentPr, WodToday } from '@/lib/types';
import { Badge, EmptyState, Meter, cn, type Tone } from './ui';

// ---------------------------------------------------------------- Severidad (siempre icono + texto)
export const severityTone: Record<AlertSeverity, Tone> = { Positive: 'good', Info: 'info', Warning: 'warning', Critical: 'critical' };

export function SeverityIcon({ severity, className }: { severity: AlertSeverity; className?: string }) {
  const Icon = severity === 'Positive' ? TrendingUp : severity === 'Warning' ? AlertTriangle : severity === 'Critical' ? AlertOctagon : Info;
  return <Icon className={cn('h-3.5 w-3.5', className)} aria-hidden />;
}

export function SeverityBadge({ severity }: { severity: AlertSeverity }) {
  return (
    <Badge tone={severityTone[severity]} icon={<SeverityIcon severity={severity} />}>
      {severityLabel[severity]}
    </Badge>
  );
}

export function AlertList({ alerts, empty = 'Sin alertas abiertas.', linkAthletes = true }: { alerts: AlertBrief[]; empty?: string; linkAthletes?: boolean }) {
  if (alerts.length === 0) return <EmptyState icon={<CheckCircle2 className="h-6 w-6" />} title={empty} />;
  return (
    <ul className="divide-y divide-white/[0.04]">
      {alerts.map((a) => (
        <li key={a.id} className={cn('flex gap-3 px-4 py-3 sm:px-5', !a.isRead && 'bg-brand/[0.025]')}>
          <div
            className={cn(
              'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
              a.severity === 'Positive' && 'bg-status-good/15 text-status-goodText',
              a.severity === 'Info' && 'bg-sky-400/10 text-sky-300',
              a.severity === 'Warning' && 'bg-status-warning/15 text-status-warning',
              a.severity === 'Critical' && 'bg-status-critical/15 text-red-300',
            )}
          >
            <SeverityIcon severity={a.severity} className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <p className="text-sm font-medium text-slate-100">{a.title}</p>
              <SeverityBadge severity={a.severity} />
            </div>
            <p className="mt-0.5 text-xs text-slate-400">{a.message}</p>
            <p className="mt-1 text-[11px] text-slate-500">
              {alertTypeLabel[a.type]}
              {a.athleteName && (
                <>
                  {' · '}
                  {linkAthletes && a.athleteId ? (
                    <Link href={`/athletes/${a.athleteId}`} className="text-slate-300 hover:text-brand">
                      {a.athleteName}
                    </Link>
                  ) : (
                    a.athleteName
                  )}
                </>
              )}
              {' · '}
              {timeAgo(a.createdAt)}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------- Clases del día
export function ClassesTodayList({ classes, linkRoster = true }: { classes: ClassToday[]; linkRoster?: boolean }) {
  if (classes.length === 0) return <EmptyState icon={<Clock className="h-6 w-6" />} title="No hay clases programadas hoy." />;
  return (
    <ul className="divide-y divide-white/[0.04]">
      {classes.map((c) => {
        const full = c.confirmed >= c.capacity;
        const body = (
          <div className="flex items-center gap-4 px-4 py-3 sm:px-5">
            <div className="w-16 shrink-0">
              <p className="text-sm font-semibold text-white">{fmtTime(c.startTime)}</p>
              <p className="text-[11px] text-slate-500">{fmtTime(c.endTime)}</p>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="truncate text-sm font-medium text-slate-100">{c.name}</p>
                {c.status === 'Cancelled' && <Badge tone="critical">Cancelada</Badge>}
              </div>
              <p className="truncate text-xs text-slate-500">{c.coachName ?? 'Sin coach asignado'}</p>
              <div className="mt-2 flex items-center gap-3">
                <Meter value={c.confirmed} max={c.capacity} tone={full ? 'warning' : 'brand'} label={`Ocupación de ${c.name}`} />
                <span className="num shrink-0 text-xs text-slate-300">
                  {c.confirmed}/{c.capacity}
                </span>
              </div>
            </div>
            <div className="hidden shrink-0 text-right text-[11px] text-slate-400 sm:block">
              <p className="flex items-center justify-end gap-1">
                <CheckCircle2 className="h-3.5 w-3.5 text-status-goodText" aria-hidden /> {c.checkedIn} llegaron
              </p>
              {c.waitlist > 0 && (
                <p className="mt-0.5 flex items-center justify-end gap-1">
                  <Users className="h-3.5 w-3.5" aria-hidden /> {c.waitlist} en espera
                </p>
              )}
            </div>
          </div>
        );
        return (
          <li key={c.id}>
            {linkRoster ? (
              <Link href={`/classes?session=${c.id}`} className="block transition hover:bg-white/[0.02]">
                {body}
              </Link>
            ) : (
              body
            )}
          </li>
        );
      })}
    </ul>
  );
}

// ---------------------------------------------------------------- WOD en pizarra
export function WodBoardCard({ wod, href, action, className }: { wod: WodToday; href?: string; action?: ReactNode; className?: string }) {
  return (
    <article className={cn('whiteboard flex flex-col overflow-hidden', className)}>
      <div className="flex items-center justify-between gap-2 border-b border-black/10 bg-[#111827] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-brand px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#0b0b0b]">{wodTypeLabel[wod.type]}</span>
          <span className="text-[11px] font-medium uppercase tracking-wide text-slate-300">{wodLevelLabel[wod.level]}</span>
        </div>
        {wod.timeCapMinutes && (
          <span className="flex items-center gap-1 text-[11px] font-medium text-slate-300">
            <Clock className="h-3.5 w-3.5" aria-hidden /> Cap {wod.timeCapMinutes} min
          </span>
        )}
      </div>
      <div className="flex-1 px-5 py-4">
        <h3 className="marker text-2xl font-bold uppercase leading-tight text-[#111827]">{wod.name}</h3>
        <pre className="marker mt-2 whitespace-pre-wrap text-[15px] leading-8 text-[#1f2937]">{wod.description}</pre>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/10 bg-white/60 px-4 py-2.5 text-xs text-[#374151]">
        <span>
          {scoreTypeLabel[wod.scoreType]}
          {wod.exerciseName ? ` · ${wod.exerciseName}` : ''} · {wod.resultsCount} resultados
        </span>
        <div className="flex items-center gap-2">
          {wod.myScore && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#111827] px-2 py-0.5 font-semibold text-brand">
              <Trophy className="h-3 w-3" aria-hidden /> {wod.myScore}
            </span>
          )}
          {action}
          {href && (
            <Link href={href} className="rounded-lg bg-[#111827] px-3 py-1.5 font-semibold text-white transition hover:bg-black">
              Ver pizarra
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}

// ---------------------------------------------------------------- PRs recientes
export function fmtPrValue(value: number, unit: string, reps?: number | null): string {
  const v = value.toLocaleString('es-MX', { maximumFractionDigits: 1 });
  if (unit === 'Reps' || unit === 'reps') return `${v} reps`;
  return reps && reps > 1 ? `${v} kg × ${reps}` : `${v} kg`;
}

export function RecentPrList({ prs, showAthlete = true }: { prs: RecentPr[]; showAthlete?: boolean }) {
  if (prs.length === 0) return <EmptyState icon={<Trophy className="h-6 w-6" />} title="Aún no hay PRs en este periodo." />;
  return (
    <ul className="divide-y divide-white/[0.04]">
      {prs.map((p) => {
        const gain = p.previousValue !== null && p.previousValue !== undefined ? p.value - p.previousValue : null;
        return (
          <li key={p.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
              <Trophy className="h-4 w-4" aria-hidden />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-100">
                {p.exercise}
                {p.reps && p.reps > 1 && p.unit === 'kg' ? ` · ${p.reps}RM` : ''}
              </p>
              <p className="truncate text-xs text-slate-500">
                {showAthlete ? (
                  <Link href={`/athletes/${p.athleteId}`} className="hover:text-brand">
                    {p.athleteName}
                  </Link>
                ) : null}
                {showAthlete ? ' · ' : ''}
                {fmtDateShort(p.achievedOn)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-sm font-semibold text-white">{fmtPrValue(p.value, p.unit)}</p>
              {gain !== null && gain > 0 && (
                <p className="text-[11px] font-medium text-status-goodText">+{gain.toLocaleString('es-MX', { maximumFractionDigits: 1 })}</p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// ---------------------------------------------------------------- Encabezado de sección con enlace
export function SectionLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="text-xs font-medium text-slate-400 transition hover:text-brand">
      {children}
    </Link>
  );
}

export function AiTag({ source }: { source?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-brand/30 bg-brand/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand">
      <Sparkles className="h-3 w-3" aria-hidden /> {source ?? 'IA'}
    </span>
  );
}
