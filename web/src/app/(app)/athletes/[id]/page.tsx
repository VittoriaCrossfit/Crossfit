'use client';

import {
  Activity,
  Apple,
  ArrowLeft,
  BrainCircuit,
  CalendarCheck2,
  ClipboardList,
  HeartPulse,
  LayoutGrid,
  QrCode,
  Ruler,
  Scale,
  Target,
  Trophy,
  UserRound,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { ChartCard, ColumnChart, MiniTrend, toTable } from '@/components/charts';
import { AiAnalysisPanel } from '@/components/panels/ai-analysis';
import { AttendancePanel } from '@/components/panels/attendance';
import { NutritionPanel } from '@/components/panels/nutrition';
import { AthleteProfileForm, MedicalForm } from '@/components/panels/profile-forms';
import { PrsPanel } from '@/components/panels/prs';
import { CheckInQrCard } from '@/components/panels/qr';
import { ResultsHistory } from '@/components/panels/results';
import { TestsPanel, harvardTone } from '@/components/panels/tests';
import { RequireRole } from '@/components/shell';
import { Avatar, Badge, Card, ErrorBox, Loading, Tabs } from '@/components/ui';
import { fmtPrValue } from '@/components/widgets';
import { useApi } from '@/lib/api';
import { canCoach, canNutrition, useUser } from '@/lib/auth';
import { fmtDate, fmtDateShort, fmtNumber } from '@/lib/format';
import { membershipStatusLabel } from '@/lib/labels';
import type { AthleteProfile, AthleteSummary, MonthPoint } from '@/lib/types';

type Tab = 'summary' | 'profile' | 'results' | 'prs' | 'tests' | 'nutrition' | 'attendance' | 'qr' | 'ai';

function Fact({ icon, label, value }: { icon: ReactNode; label: string; value: ReactNode }) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl bg-white/[0.03] px-3 py-2.5">
      <span className="text-brand">{icon}</span>
      <div className="min-w-0">
        <p className="text-[11px] text-slate-500">{label}</p>
        <p className="truncate text-sm font-semibold text-slate-100">{value}</p>
      </div>
    </div>
  );
}

function AthleteDetail({ id }: { id: string }) {
  const user = useUser();
  const [tab, setTab] = useState<Tab>('summary');
  const summary = useApi<AthleteSummary>(`/api/athletes/${id}/summary`);
  const profile = useApi<AthleteProfile>(`/api/athletes/${id}`);
  const evolution = useApi<MonthPoint[]>(tab === 'summary' ? `/api/athletes/${id}/evolution?months=6` : null);

  if (summary.isLoading || profile.isLoading) return <Loading />;
  if (summary.error || !summary.data) return <ErrorBox error={summary.error} retry={() => summary.mutate()} />;
  const s = summary.data;
  const p = profile.data;
  const coach = canCoach(user.role);
  const nutri = canNutrition(user.role);

  const evo = (evolution.data ?? []).map((m) => ({
    label: m.label,
    attendance: m.attendance,
    workouts: m.workouts,
    prs: m.prs,
    weight: m.weightKg ?? null,
    fat: m.bodyFatPct ?? null,
    muscle: m.muscleMassKg ?? null,
    harvard: m.harvard ?? null,
  }));

  return (
    <div className="space-y-5">
      <Link href="/athletes" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-brand">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Atletas
      </Link>

      {/* Tarjeta de perfil */}
      <Card className="overflow-hidden">
        <div className="h-20 bg-gradient-to-r from-brand/30 via-brand/10 to-transparent" />
        <div className="-mt-10 flex flex-col gap-5 px-5 pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex items-end gap-4">
            <Avatar name={s.fullName} url={s.avatarUrl} size={88} className="ring-4 ring-ink-850" />
            <div className="pb-1">
              <h1 className="font-display text-2xl font-semibold uppercase tracking-wide text-white sm:text-3xl">{s.fullName}</h1>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <Badge tone="brand">{s.levelLabel}</Badge>
                {s.coachName && <span>Coach: {s.coachName}</span>}
                {s.nutritionistName && <span>· Nutrióloga: {s.nutritionistName}</span>}
                {p && !p.isActive && <Badge tone="critical">Cuenta inactiva</Badge>}
              </div>
            </div>
          </div>
          <div>
            {s.membership ? (
              <div className="text-right text-xs">
                <Badge tone={s.membership.status === 'Active' ? 'good' : 'warning'}>{membershipStatusLabel[s.membership.status]}</Badge>
                <p className="mt-1 text-slate-400">
                  {s.membership.plan} · {s.membership.daysLeft} días restantes
                </p>
              </div>
            ) : (
              <Badge tone="critical">Sin membresía activa</Badge>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 border-t border-white/[0.06] p-4 sm:grid-cols-3 lg:grid-cols-6">
          <Fact icon={<UserRound className="h-4 w-4" />} label="Edad" value={s.age != null ? `${s.age} años` : '—'} />
          <Fact icon={<Ruler className="h-4 w-4" />} label="Estatura" value={s.heightCm != null ? `${fmtNumber(s.heightCm)} cm` : '—'} />
          <Fact icon={<Scale className="h-4 w-4" />} label="Peso" value={s.body ? `${fmtNumber(s.body.weightKg)} kg` : '—'} />
          <Fact icon={<Activity className="h-4 w-4" />} label="% Grasa" value={s.body?.bodyFatPct != null ? `${fmtNumber(s.body.bodyFatPct)}%` : '—'} />
          <Fact icon={<CalendarCheck2 className="h-4 w-4" />} label="Asistencias este mes" value={s.attendanceThisMonth} />
          <Fact icon={<Target className="h-4 w-4" />} label="Objetivo" value={s.goal ?? '—'} />
        </div>
      </Card>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'summary', label: 'Resumen', icon: <LayoutGrid className="h-4 w-4" /> },
          { id: 'profile', label: 'Datos y salud', icon: <UserRound className="h-4 w-4" /> },
          { id: 'results', label: 'Resultados', icon: <ClipboardList className="h-4 w-4" /> },
          { id: 'prs', label: 'PRs', icon: <Trophy className="h-4 w-4" /> },
          { id: 'tests', label: 'Pruebas físicas', icon: <HeartPulse className="h-4 w-4" /> },
          { id: 'nutrition', label: 'Nutrición', icon: <Apple className="h-4 w-4" /> },
          { id: 'attendance', label: 'Asistencia', icon: <CalendarCheck2 className="h-4 w-4" /> },
          { id: 'qr', label: 'QR', icon: <QrCode className="h-4 w-4" /> },
          { id: 'ai', label: 'Análisis IA', icon: <BrainCircuit className="h-4 w-4" /> },
        ]}
      />

      {tab === 'summary' && (
        <div className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-3">
            <Card className="card-pad">
              <p className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <Trophy className="h-4 w-4 text-brand" aria-hidden /> PRs principales
              </p>
              {s.topPrs.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">Sin PRs registrados.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {s.topPrs.map((pr) => (
                    <li key={pr.exercise} className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-3 py-2 text-sm">
                      <span className="truncate text-slate-300">{pr.exercise}</span>
                      <span className="num font-semibold text-white">{fmtPrValue(pr.value, pr.unit)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card className="card-pad">
              <p className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <HeartPulse className="h-4 w-4 text-brand" aria-hidden /> Último test de Harvard
              </p>
              {s.lastHarvard ? (
                <div className="mt-3">
                  <p className="text-3xl font-semibold text-white">{fmtNumber(s.lastHarvard.result)}</p>
                  <Badge tone={harvardTone[s.lastHarvard.classification]} className="mt-1">
                    {s.lastHarvard.classificationLabel}
                  </Badge>
                  <p className="mt-2 text-xs text-slate-500">{fmtDate(s.lastHarvard.date)}</p>
                </div>
              ) : (
                <p className="mt-3 text-sm text-slate-500">Sin tests registrados.</p>
              )}
            </Card>
            <Card className="card-pad">
              <p className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <ClipboardList className="h-4 w-4 text-brand" aria-hidden /> Último WOD
              </p>
              {s.lastWod ? (
                <Link href={`/wods/${s.lastWod.wodId}`} className="mt-3 block rounded-lg bg-white/[0.03] px-3 py-2 hover:bg-white/[0.05]">
                  <p className="text-sm font-semibold text-white">{s.lastWod.name}</p>
                  <p className="text-xs text-slate-400">
                    {fmtDateShort(s.lastWod.date)} · <span className="font-semibold text-slate-200">{s.lastWod.score}</span> · {s.lastWod.division}
                  </p>
                </Link>
              ) : (
                <p className="mt-3 text-sm text-slate-500">Sin resultados registrados.</p>
              )}
            </Card>
          </div>

          {evolution.isLoading ? (
            <Loading />
          ) : (
            <>
              <div className="grid gap-4 xl:grid-cols-3">
                <ChartCard title="Asistencias por mes" table={toTable(evo, 'label', 'attendance', ['Mes', 'Asistencias'], (v) => String(v))}>
                  <ColumnChart data={evo} dataKey="attendance" format={(v) => String(v)} unitLabel="asistencias" height={190} ariaLabel="Asistencias por mes" />
                </ChartCard>
                <ChartCard title="WODs registrados por mes" table={toTable(evo, 'label', 'workouts', ['Mes', 'WODs'], (v) => String(v))}>
                  <ColumnChart data={evo} dataKey="workouts" format={(v) => String(v)} unitLabel="WODs" height={190} ariaLabel="WODs registrados por mes" />
                </ChartCard>
                <ChartCard title="PRs por mes" table={toTable(evo, 'label', 'prs', ['Mes', 'PRs'], (v) => String(v))}>
                  <ColumnChart data={evo} dataKey="prs" format={(v) => String(v)} unitLabel="PRs" height={190} ariaLabel="PRs por mes" />
                </ChartCard>
              </div>
              <Card className="card-pad">
                <h3 className="text-sm font-semibold text-slate-100">Evolución física y cardiovascular</h3>
                <p className="mb-3 text-xs text-slate-400">Últimos 6 meses · una gráfica por métrica</p>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                  <MiniTrend title="Peso" data={evo} dataKey="weight" unit="kg" current={s.body?.weightKg} change={s.body?.weightDelta} lowerIsBetter />
                  <MiniTrend title="Grasa corporal" data={evo} dataKey="fat" unit="%" current={s.body?.bodyFatPct} change={s.body?.bodyFatDelta} lowerIsBetter />
                  <MiniTrend title="Masa muscular" data={evo} dataKey="muscle" unit="kg" current={s.body?.muscleMassKg} change={s.body?.muscleDelta} />
                  <MiniTrend title="Índice de Harvard" data={evo} dataKey="harvard" current={s.lastHarvard?.result} />
                </div>
              </Card>
            </>
          )}
        </div>
      )}

      {tab === 'profile' && p && (
        <div className="space-y-4">
          <AthleteProfileForm profile={p} staff={user.role !== 'Nutritionist'} readOnly={user.role === 'Nutritionist'} onSaved={() => void Promise.all([profile.mutate(), summary.mutate()])} />
          <MedicalForm athleteId={id} medical={p.medical} />
        </div>
      )}
      {tab === 'results' && <ResultsHistory athleteId={id} canDelete={coach} />}
      {tab === 'prs' && <PrsPanel athleteId={id} canLog={coach} canDelete={coach} />}
      {tab === 'tests' && <TestsPanel athleteId={id} canEdit={coach} />}
      {tab === 'nutrition' && <NutritionPanel athleteId={id} canEdit={nutri} canUploadPhotos={nutri} />}
      {tab === 'attendance' && <AttendancePanel athleteId={id} />}
      {tab === 'qr' && p && (
        <div className="max-w-sm">
          <CheckInQrCard athleteId={id} name={p.fullName} code={p.checkInCode} onRegenerated={() => void profile.mutate()} />
        </div>
      )}
      {tab === 'ai' && <AiAnalysisPanel athleteId={id} kinds={user.role === 'Nutritionist' ? ['Nutrition', 'Performance'] : ['Performance', 'Nutrition']} />}
    </div>
  );
}

export default function AthleteDetailPage() {
  const params = useParams<{ id: string }>();
  return (
    <RequireRole roles={['Admin', 'Coach', 'Nutritionist']}>
      <AthleteDetail key={params.id} id={params.id} />
    </RequireRole>
  );
}
