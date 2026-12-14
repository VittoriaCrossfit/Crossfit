'use client';

import { Apple, ClipboardList } from 'lucide-react';
import Link from 'next/link';
import { Suspense, useState } from 'react';
import { AiAnalysisPanel } from '@/components/panels/ai-analysis';
import { NutritionPanel } from '@/components/panels/nutrition';
import { StaffAthleteView } from '@/components/staff-athlete-view';
import { Badge, Card, CardHeader, Checkbox, EmptyState, Loading, PageHeader, TableWrap } from '@/components/ui';
import { useApi } from '@/lib/api';
import { canNutrition, useUser } from '@/lib/auth';
import { fmtDate } from '@/lib/format';
import type { PendingBodyEvaluation } from '@/lib/types';

function PendingBody() {
  const user = useUser();
  const [mine, setMine] = useState(user.role === 'Nutritionist');
  const { data, isLoading } = useApi<PendingBodyEvaluation[]>(`/api/nutrition/pending${mine ? '?mine=true' : ''}`);
  return (
    <Card>
      <CardHeader
        title="Evaluaciones corporales pendientes"
        subtitle="Atletas con la evaluación corporal vencida según la frecuencia configurada"
        icon={<ClipboardList className="h-4 w-4" />}
        action={user.role === 'Nutritionist' ? <Checkbox label="Solo mis atletas" checked={mine} onChange={setMine} /> : undefined}
      />
      {isLoading ? (
        <Loading />
      ) : (data ?? []).length === 0 ? (
        <EmptyState title="Todas las evaluaciones están al día." />
      ) : (
        <TableWrap>
          <table className="table-base mt-2">
            <thead>
              <tr>
                <th>Atleta</th>
                <th>Nutrióloga</th>
                <th>Última evaluación</th>
                <th>Plan nutricional</th>
                <th>Motivo</th>
              </tr>
            </thead>
            <tbody>
              {(data ?? []).map((p) => (
                <tr key={p.athleteId}>
                  <td>
                    <Link href={`/nutrition?athlete=${p.athleteId}`} className="font-medium text-slate-100 hover:text-brand">
                      {p.athleteName}
                    </Link>
                  </td>
                  <td className="text-slate-400">{p.nutritionistName ?? '—'}</td>
                  <td className="num text-xs">{p.lastEvaluation ? `${fmtDate(p.lastEvaluation)} · hace ${p.daysSince} días` : 'Nunca'}</td>
                  <td>{p.hasNutritionPlan ? <Badge tone="brand">Incluido</Badge> : <Badge>No incluido</Badge>}</td>
                  <td>
                    <Badge tone="warning">{p.reason}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </Card>
  );
}

function NutritionContent() {
  const user = useUser();
  if (user.role === 'Athlete') {
    return (
      <div className="space-y-5">
        <PageHeader title="Evolución física" subtitle="Peso, composición corporal, medidas, fotos de progreso y tu plan de alimentación." />
        <NutritionPanel canUploadPhotos />
        <AiAnalysisPanel kinds={['Nutrition']} />
      </div>
    );
  }
  const nutri = canNutrition(user.role);
  return (
    <div className="space-y-5">
      <PageHeader title="Nutrición" subtitle="Evaluaciones corporales, comparaciones, fotos de progreso, dietas y observaciones." />
      <StaffAthleteView basePath="/nutrition" overview={<PendingBody />}>
        {(id) => (
          <div className="space-y-5">
            <NutritionPanel athleteId={id} canEdit={nutri} canUploadPhotos={nutri} />
            <AiAnalysisPanel athleteId={id} kinds={['Nutrition']} />
          </div>
        )}
      </StaffAthleteView>
      {!nutri && (
        <p className="flex items-center gap-2 text-xs text-slate-500">
          <Apple className="h-3.5 w-3.5" aria-hidden /> Como coach puedes consultar la información nutricional; solo la nutrióloga o el administrador la modifican.
        </p>
      )}
    </div>
  );
}

export default function NutritionPage() {
  return (
    <Suspense fallback={<Loading />}>
      <NutritionContent />
    </Suspense>
  );
}
