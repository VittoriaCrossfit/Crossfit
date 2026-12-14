'use client';

import { ClipboardList } from 'lucide-react';
import Link from 'next/link';
import { Suspense } from 'react';
import { TestsPanel } from '@/components/panels/tests';
import { StaffAthleteView } from '@/components/staff-athlete-view';
import { Badge, Card, CardHeader, EmptyState, Loading, PageHeader, TableWrap } from '@/components/ui';
import { useApi } from '@/lib/api';
import { canCoach, useUser } from '@/lib/auth';
import { fmtDate } from '@/lib/format';
import type { PendingEvaluation } from '@/lib/types';

function PendingTests() {
  const { data, isLoading } = useApi<PendingEvaluation[]>('/api/tests/pending');
  return (
    <Card>
      <CardHeader title="Evaluaciones físicas pendientes" subtitle="Atletas con la evaluación física vencida según la frecuencia configurada" icon={<ClipboardList className="h-4 w-4" />} />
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
                <th>Coach</th>
                <th>Último Harvard</th>
                <th>Últimas máx. reps</th>
                <th>Motivo</th>
              </tr>
            </thead>
            <tbody>
              {(data ?? []).map((p) => (
                <tr key={p.athleteId}>
                  <td>
                    <Link href={`/tests?athlete=${p.athleteId}`} className="font-medium text-slate-100 hover:text-brand">
                      {p.athleteName}
                    </Link>
                  </td>
                  <td className="text-slate-400">{p.coachName ?? '—'}</td>
                  <td className="num text-xs">{p.lastHarvard ? fmtDate(p.lastHarvard) : 'Nunca'}</td>
                  <td className="num text-xs">{p.lastMaxReps ? fmtDate(p.lastMaxReps) : 'Nunca'}</td>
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

function TestsContent() {
  const user = useUser();
  if (user.role === 'Athlete') {
    return (
      <div className="space-y-5">
        <PageHeader title="Pruebas físicas" subtitle="Tus resultados del test de Harvard y de las pruebas de repeticiones máximas." />
        <TestsPanel />
      </div>
    );
  }
  const coach = canCoach(user.role);
  return (
    <div className="space-y-5">
      <PageHeader title="Pruebas físicas" subtitle="Test de Harvard (condición cardiovascular) y pruebas de repeticiones máximas." />
      <StaffAthleteView basePath="/tests" overview={coach ? <PendingTests /> : <Card><EmptyState title="Selecciona un atleta para ver sus pruebas." /></Card>}>
        {(id) => <TestsPanel athleteId={id} canEdit={coach} />}
      </StaffAthleteView>
    </div>
  );
}

export default function TestsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <TestsContent />
    </Suspense>
  );
}
