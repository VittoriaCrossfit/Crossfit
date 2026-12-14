'use client';

import { Suspense, useState } from 'react';
import { PrsPanel } from '@/components/panels/prs';
import { StaffAthleteView } from '@/components/staff-athlete-view';
import { Card, CardHeader, Loading, PageHeader, Select } from '@/components/ui';
import { RecentPrList } from '@/components/widgets';
import { useApi } from '@/lib/api';
import { canCoach, useUser } from '@/lib/auth';
import type { RecentPr } from '@/lib/types';

function RecentPrs() {
  const [days, setDays] = useState('30');
  const { data, isLoading } = useApi<RecentPr[]>(`/api/prs/recent?days=${days}`);
  return (
    <Card>
      <CardHeader
        title="PRs recientes del box"
        subtitle={`${data?.length ?? 0} récords personales`}
        action={
          <Select
            className="h-9 py-1.5 text-xs"
            value={days}
            onChange={(e) => setDays(e.target.value)}
            options={[
              { value: '7', label: 'Última semana' },
              { value: '30', label: 'Últimos 30 días' },
              { value: '90', label: 'Últimos 90 días' },
            ]}
          />
        }
      />
      <div className="mt-2">{isLoading ? <Loading /> : <RecentPrList prs={data ?? []} />}</div>
    </Card>
  );
}

function PrsContent() {
  const user = useUser();
  if (user.role === 'Athlete') {
    return (
      <div className="space-y-5">
        <PageHeader title="Mis PRs" subtitle="Tus récords personales en 12 movimientos de fuerza y 5 gimnásticos. Se detectan solos al registrar levantamientos y resultados." />
        <PrsPanel canLog />
      </div>
    );
  }
  const coach = canCoach(user.role);
  return (
    <div className="space-y-5">
      <PageHeader title="PRs" subtitle="Récords personales por atleta con tabla de porcentajes y progresión." />
      <StaffAthleteView basePath="/prs" overview={<RecentPrs />}>
        {(id) => <PrsPanel athleteId={id} canLog={coach} canDelete={coach} />}
      </StaffAthleteView>
    </div>
  );
}

export default function PrsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <PrsContent />
    </Suspense>
  );
}
