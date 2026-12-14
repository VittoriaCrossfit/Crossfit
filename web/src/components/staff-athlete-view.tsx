'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { AthletePicker } from './athlete-picker';
import { Avatar, Card } from './ui';
import { useApi } from '@/lib/api';
import type { AthleteListItem } from '@/lib/types';

/**
 * Para páginas de módulo vistas por el personal: selector de atleta sincronizado con ?athlete=ID
 * y, debajo, el contenido del atleta elegido (o un contenido general si no hay selección).
 */
export function StaffAthleteView({
  basePath,
  overview,
  children,
}: {
  basePath: string;
  overview: ReactNode;
  children: (athleteId: string) => ReactNode;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const athleteId = params.get('athlete');
  const { data } = useApi<AthleteListItem[]>('/api/athletes');
  const selected = data?.find((a) => a.id === athleteId);

  return (
    <div className="space-y-5">
      <Card className="card-pad">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="flex-1">
            <AthletePicker
              value={athleteId}
              allowClear
              placeholder="Selecciona un atleta…"
              onChange={(id) => router.replace(id ? `${basePath}?athlete=${id}` : basePath, { scroll: false })}
            />
          </div>
          {selected && (
            <Link href={`/athletes/${selected.id}`} className="flex items-center gap-2 text-sm text-slate-300 hover:text-brand">
              <Avatar name={selected.fullName} url={selected.avatarUrl} size={28} />
              Ver perfil completo
            </Link>
          )}
        </div>
      </Card>
      {athleteId ? <div key={athleteId}>{children(athleteId)}</div> : overview}
    </div>
  );
}
