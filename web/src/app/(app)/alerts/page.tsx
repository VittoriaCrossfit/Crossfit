'use client';

import { BellRing, CheckCheck, CheckCircle2, Eye, Info, Sparkles, Trophy } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { AiAnalysisPanel } from '@/components/panels/ai-analysis';
import { useToast } from '@/components/toast';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorBox, Loading, PageHeader, Select, StatTile, Tabs, cn } from '@/components/ui';
import { AiTag, SeverityBadge, SeverityIcon } from '@/components/widgets';
import { post, qs, useApi } from '@/lib/api';
import { isStaff, useUser } from '@/lib/auth';
import { fmtDateTime, timeAgo } from '@/lib/format';
import { alertTypeLabel, enumOptions, severityLabel } from '@/lib/labels';
import type { AiStatus, AlertItem, AlertSeverity, AlertType } from '@/lib/types';

type StatusFilter = 'open' | 'resolved' | 'all';

const audienceText: Record<AlertItem['audience'], string> = { All: 'Todos', Coach: 'Coaches', Nutritionist: 'Nutrición', Admin: 'Administración' };

function AlertRow({ alert, staff, onChanged }: { alert: AlertItem; staff: boolean; onChanged: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState<'read' | 'resolve' | null>(null);

  const act = async (kind: 'read' | 'resolve') => {
    setBusy(kind);
    try {
      await post(`/api/ai/alerts/${alert.id}/${kind}`);
      if (kind === 'resolve') toast.success('Alerta resuelta');
      onChanged();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(null);
    }
  };

  return (
    <li className={cn('flex gap-3 px-4 py-4 sm:px-5', !alert.isRead && !alert.resolvedAt && 'bg-white/[0.02]')}>
      <SeverityIcon severity={alert.severity} className="mt-0.5 h-5 w-5 shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className={cn('text-sm', alert.isRead ? 'text-slate-200' : 'font-semibold text-white')}>{alert.title}</p>
          {!alert.isRead && !alert.resolvedAt && <span className="h-2 w-2 rounded-full bg-brand" aria-label="No leída" />}
        </div>
        <p className="mt-1 text-sm text-slate-400">{alert.message}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <SeverityBadge severity={alert.severity} />
          <Badge>{alertTypeLabel[alert.type]}</Badge>
          {staff && alert.athleteId && alert.athleteName && (
            <Link href={`/athletes/${alert.athleteId}`} className="font-medium text-slate-300 hover:text-brand">
              {alert.athleteName}
            </Link>
          )}
          {staff && <span>· Para: {audienceText[alert.audience]}</span>}
          <span title={fmtDateTime(alert.createdAt)}>· {timeAgo(alert.createdAt)}</span>
          {alert.resolvedAt && (
            <Badge tone="good" icon={<CheckCircle2 className="h-3 w-3" />}>
              Resuelta {timeAgo(alert.resolvedAt)}
            </Badge>
          )}
        </div>
      </div>
      {!alert.resolvedAt && (
        <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-start">
          {!alert.isRead && (
            <Button size="sm" variant="ghost" icon={<Eye className="h-3.5 w-3.5" />} loading={busy === 'read'} onClick={() => act('read')}>
              Leída
            </Button>
          )}
          {staff && (
            <Button size="sm" variant="secondary" icon={<CheckCircle2 className="h-3.5 w-3.5" />} loading={busy === 'resolve'} onClick={() => act('resolve')}>
              Resolver
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

function StaffAlerts() {
  const toast = useToast();
  const [status, setStatus] = useState<StatusFilter>('open');
  const [type, setType] = useState<AlertType | ''>('');
  const [severity, setSeverity] = useState<AlertSeverity | ''>('');
  const [running, setRunning] = useState(false);
  const { data, error, isLoading, mutate } = useApi<AlertItem[]>(`/api/ai/alerts${qs({ status, type, take: 300 })}`, { keepPreviousData: true });
  const open = useApi<AlertItem[]>('/api/ai/alerts?status=open&take=500');
  const ai = useApi<AiStatus>('/api/ai/status');

  const list = useMemo(() => (data ?? []).filter((a) => !severity || a.severity === severity), [data, severity]);
  const counts = useMemo(() => {
    const c: Record<AlertSeverity, number> = { Critical: 0, Warning: 0, Info: 0, Positive: 0 };
    for (const a of open.data ?? []) c[a.severity] += 1;
    return c;
  }, [open.data]);
  const unread = (open.data ?? []).filter((a) => !a.isRead).length;

  const refresh = () => {
    void mutate();
    void open.mutate();
  };

  const run = async () => {
    setRunning(true);
    try {
      const res = await post<{ created: number }>('/api/ai/alerts/run');
      toast.success('Análisis completado', res.created === 0 ? 'No se detectaron alertas nuevas.' : `${res.created} alertas nuevas.`);
      refresh();
    } catch (err) {
      toast.error(err);
    } finally {
      setRunning(false);
    }
  };

  const readAll = async () => {
    try {
      await post('/api/ai/alerts/read-all');
      refresh();
    } catch (err) {
      toast.error(err);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Alertas inteligentes"
        subtitle="El sistema revisa asistencia, composición corporal, fuerza y pagos cada 6 horas y te avisa de lo que requiere atención."
        actions={
          <>
            <Button variant="secondary" icon={<CheckCheck className="h-4 w-4" />} onClick={readAll} disabled={unread === 0}>
              Marcar todas como leídas
            </Button>
            <Button icon={<Sparkles className="h-4 w-4" />} loading={running} onClick={run}>
              Analizar ahora
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatTile label="Críticas" value={counts.Critical} icon={<SeverityIcon severity="Critical" className="h-4 w-4" />} hint="abiertas" />
        <StatTile label="Atención" value={counts.Warning} icon={<SeverityIcon severity="Warning" className="h-4 w-4" />} hint="abiertas" />
        <StatTile label="Informativas" value={counts.Info} icon={<SeverityIcon severity="Info" className="h-4 w-4" />} hint="abiertas" />
        <StatTile label="Logros" value={counts.Positive} icon={<SeverityIcon severity="Positive" className="h-4 w-4" />} hint="para reconocer" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <Card>
          <div className="flex flex-col gap-3 p-4 sm:p-5 lg:flex-row lg:items-center">
            <Tabs
              value={status}
              onChange={setStatus}
              tabs={[
                { id: 'open', label: `Abiertas${open.data ? ` (${open.data.length})` : ''}` },
                { id: 'resolved', label: 'Resueltas' },
                { id: 'all', label: 'Todas' },
              ]}
            />
            <div className="flex flex-1 gap-2 lg:justify-end">
              <Select className="lg:w-44" value={type} onChange={(e) => setType(e.target.value as AlertType | '')} placeholder="Todos los tipos" options={enumOptions(alertTypeLabel)} aria-label="Tipo" />
              <Select className="lg:w-44" value={severity} onChange={(e) => setSeverity(e.target.value as AlertSeverity | '')} placeholder="Toda severidad" options={enumOptions(severityLabel)} aria-label="Severidad" />
            </div>
          </div>
          {isLoading && !data ? (
            <Loading />
          ) : error ? (
            <div className="px-5 pb-5">
              <ErrorBox error={error} retry={() => mutate()} />
            </div>
          ) : list.length === 0 ? (
            <EmptyState icon={<BellRing className="h-6 w-6" />} title={status === 'open' ? 'No hay alertas abiertas. ¡Todo en orden!' : 'Sin alertas con esos filtros.'} />
          ) : (
            <ul className="divide-y divide-white/[0.04] border-t border-white/[0.04]">
              {list.map((a) => (
                <AlertRow key={a.id} alert={a} staff onChanged={refresh} />
              ))}
            </ul>
          )}
        </Card>

        <Card className="h-fit">
          <CardHeader title="¿Qué detecta el sistema?" icon={<Info className="h-4 w-4" />} action={<AiTag source={ai.data?.engine} />} />
          <ul className="space-y-3 p-4 text-sm text-slate-300 sm:p-5">
            <li>
              <span className="font-medium text-white">Asistencia:</span> atletas que dejan de venir o bajan su frecuencia semanal.
            </li>
            <li>
              <span className="font-medium text-white">Composición corporal:</span> aumento de % de grasa, pérdida de masa muscular o cambios bruscos de peso entre evaluaciones.
            </li>
            <li>
              <span className="font-medium text-white">Fuerza:</span> nuevos PRs (para reconocerlos) y estancamientos prolongados.
            </li>
            <li>
              <span className="font-medium text-white">Pagos y membresías:</span> pagos vencidos y membresías por terminar.
            </li>
            <li className="text-xs text-slate-500">
              Cada alerta se dirige al rol que puede actuar: coaches (asistencia y fuerza), nutrición (composición) y administración (pagos). Al resolverla deja de mostrarse en los paneles.
            </li>
          </ul>
        </Card>
      </div>
    </div>
  );
}

function AthleteInsights() {
  const toast = useToast();
  const { data, isLoading, mutate } = useApi<AlertItem[]>('/api/ai/alerts?status=all&take=50');
  const items = data ?? [];
  const achievements = items.filter((a) => a.severity === 'Positive');
  const others = items.filter((a) => a.severity !== 'Positive');
  const unread = items.filter((a) => !a.isRead).length;

  const readAll = async () => {
    try {
      await post('/api/ai/alerts/read-all');
      void mutate();
    } catch (err) {
      toast.error(err);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Logros e insights"
        subtitle="Tus logros recientes y el análisis de tu rendimiento y evolución física."
        actions={
          unread > 0 ? (
            <Button variant="secondary" icon={<CheckCheck className="h-4 w-4" />} onClick={readAll}>
              Marcar como leídos
            </Button>
          ) : undefined
        }
      />
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Logros" subtitle="PRs y mejoras detectadas" icon={<Trophy className="h-4 w-4" />} />
          {isLoading ? (
            <Loading />
          ) : achievements.length === 0 ? (
            <EmptyState icon={<Trophy className="h-6 w-6" />} title="Tus logros aparecerán aquí." text="Registra tus levantamientos y resultados para que el sistema detecte tus PRs." />
          ) : (
            <ul className="mt-2 divide-y divide-white/[0.04]">
              {achievements.map((a) => (
                <AlertRow key={a.id} alert={a} staff={false} onChanged={() => mutate()} />
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="Avisos para ti" subtitle="Recordatorios sobre asistencia, membresía y pagos" icon={<BellRing className="h-4 w-4" />} />
          {isLoading ? (
            <Loading />
          ) : others.length === 0 ? (
            <EmptyState title="Sin avisos pendientes." />
          ) : (
            <ul className="mt-2 divide-y divide-white/[0.04]">
              {others.map((a) => (
                <AlertRow key={a.id} alert={a} staff={false} onChanged={() => mutate()} />
              ))}
            </ul>
          )}
        </Card>
      </div>
      <AiAnalysisPanel />
    </div>
  );
}

export default function AlertsPage() {
  const user = useUser();
  return isStaff(user.role) ? <StaffAlerts /> : <AthleteInsights />;
}
