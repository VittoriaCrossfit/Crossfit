'use client';

import { AlertOctagon, AlertTriangle, BrainCircuit, CheckCircle2, Lightbulb, RefreshCw, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '@/components/toast';
import { Badge, Button, Card, EmptyState, ErrorBox, Loading, Tabs } from '@/components/ui';
import { AiTag } from '@/components/widgets';
import { api, qs, useApi } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import type { AiAnalysis, InsightKind } from '@/lib/types';

function RiskBadge({ level }: { level: string }) {
  const l = level.toLowerCase();
  if (l === 'alto')
    return (
      <Badge tone="critical" icon={<AlertOctagon className="h-3.5 w-3.5" />}>
        Riesgo alto
      </Badge>
    );
  if (l === 'medio')
    return (
      <Badge tone="warning" icon={<AlertTriangle className="h-3.5 w-3.5" />}>
        Riesgo medio
      </Badge>
    );
  return (
    <Badge tone="good" icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
      Riesgo bajo
    </Badge>
  );
}

/** Análisis inteligente de rendimiento y nutrición (Azure OpenAI o motor de reglas local). */
export function AiAnalysisPanel({ athleteId, kinds = ['Performance', 'Nutrition'] }: { athleteId?: string; kinds?: InsightKind[] }) {
  const [kind, setKind] = useState<InsightKind>(kinds[0] ?? 'Performance');
  const toast = useToast();
  const path = `/api/ai/analysis${qs({ athleteId, kind })}`;
  const { data, error, isLoading, mutate } = useApi<AiAnalysis>(path);
  const [refreshing, setRefreshing] = useState(false);

  const regenerate = async () => {
    setRefreshing(true);
    try {
      const fresh = await api<AiAnalysis>(`/api/ai/analysis${qs({ athleteId, kind, refresh: true })}`);
      await mutate(fresh, { revalidate: false });
    } catch (err) {
      toast.error(err);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <Card>
      <div className="flex flex-col gap-3 border-b border-white/[0.06] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-brand/10 p-2 text-brand">
            <BrainCircuit className="h-5 w-5" aria-hidden />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-100">Análisis inteligente</h3>
            <p className="text-xs text-slate-400">Interpretación automática de asistencia, PRs, pruebas y composición corporal</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {kinds.length > 1 && (
            <Tabs
              value={kind}
              onChange={setKind}
              tabs={[
                { id: 'Performance' as InsightKind, label: 'Rendimiento' },
                { id: 'Nutrition' as InsightKind, label: 'Nutrición' },
              ].filter((t) => kinds.includes(t.id))}
            />
          )}
          <Button variant="secondary" size="sm" loading={refreshing} icon={<RefreshCw className="h-3.5 w-3.5" />} onClick={regenerate}>
            Regenerar
          </Button>
        </div>
      </div>

      {isLoading ? (
        <Loading text="Analizando datos…" />
      ) : error ? (
        <div className="p-5">
          <ErrorBox error={error} retry={() => mutate()} />
        </div>
      ) : !data ? (
        <EmptyState title="Sin análisis disponible" />
      ) : (
        <div className="space-y-5 p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <RiskBadge level={data.riskLevel} />
            <AiTag source={data.source} />
            <span className="text-[11px] text-slate-500">Generado {timeAgo(data.generatedAt)}</span>
          </div>
          <p className="text-sm leading-relaxed text-slate-200">{data.summary}</p>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Sparkles className="h-3.5 w-3.5 text-brand" aria-hidden /> Hallazgos
              </p>
              {data.highlights.length === 0 ? (
                <p className="text-sm text-slate-500">Sin hallazgos relevantes.</p>
              ) : (
                <ul className="space-y-2">
                  {data.highlights.map((h, i) => (
                    <li key={i} className="flex gap-2 rounded-lg bg-white/[0.03] px-3 py-2 text-sm text-slate-200">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" aria-hidden />
                      {h}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Lightbulb className="h-3.5 w-3.5 text-brand" aria-hidden /> Recomendaciones
              </p>
              {data.recommendations.length === 0 ? (
                <p className="text-sm text-slate-500">Sin recomendaciones por ahora.</p>
              ) : (
                <ol className="space-y-2">
                  {data.recommendations.map((r, i) => (
                    <li key={i} className="flex gap-2 rounded-lg border border-white/[0.06] px-3 py-2 text-sm text-slate-200">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand text-[11px] font-bold text-[#0b0b0b]">{i + 1}</span>
                      {r}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
          <p className="text-[11px] text-slate-500">El análisis es orientativo y no sustituye el criterio del coach ni de la nutrióloga.</p>
        </div>
      )}
    </Card>
  );
}
