'use client';

import { Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useToast } from '@/components/toast';
import { Badge, Card, CardHeader, EmptyState, ErrorBox, Loading, Select, TableWrap } from '@/components/ui';
import { del, qs, useApi } from '@/lib/api';
import { addDays, fmtDate, todayIso } from '@/lib/format';
import { enumOptions, wodTypeLabel } from '@/lib/labels';
import type { WodResult, WodType } from '@/lib/types';

/** Historial de resultados de WODs de un atleta, con filtro por tipo y periodo. */
export function ResultsHistory({ athleteId, canDelete = false }: { athleteId?: string; canDelete?: boolean }) {
  const toast = useToast();
  const [type, setType] = useState<WodType | ''>('');
  const [days, setDays] = useState('90');
  const today = todayIso();
  const { data, error, isLoading, mutate } = useApi<WodResult[]>(`/api/results${qs({ athleteId, type, from: addDays(today, -Number(days)), to: today })}`);

  const remove = async (r: WodResult) => {
    if (!window.confirm(`¿Eliminar el resultado de "${r.wodName}"?`)) return;
    try {
      await del(`/api/results/${r.id}`);
      toast.success('Resultado eliminado');
      void mutate();
    } catch (err) {
      toast.error(err);
    }
  };

  return (
    <Card>
      <CardHeader
        title="Resultados de WODs"
        subtitle={`${data?.length ?? 0} resultados`}
        action={
          <div className="flex gap-2">
            <Select className="h-9 py-1.5 text-xs" value={type} onChange={(e) => setType(e.target.value as WodType | '')} placeholder="Todos los tipos" options={enumOptions(wodTypeLabel)} />
            <Select
              className="h-9 py-1.5 text-xs"
              value={days}
              onChange={(e) => setDays(e.target.value)}
              options={[
                { value: '30', label: '30 días' },
                { value: '90', label: '90 días' },
                { value: '180', label: '6 meses' },
                { value: '365', label: '1 año' },
              ]}
            />
          </div>
        }
      />
      {isLoading ? (
        <Loading />
      ) : error ? (
        <div className="p-5">
          <ErrorBox error={error} retry={() => mutate()} />
        </div>
      ) : (data ?? []).length === 0 ? (
        <EmptyState title="Sin resultados en este periodo" />
      ) : (
        <TableWrap>
          <table className="table-base mt-3">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>WOD</th>
                <th>Tipo</th>
                <th className="text-right">Resultado</th>
                <th>División</th>
                <th>Notas</th>
                {canDelete && <th />}
              </tr>
            </thead>
            <tbody>
              {(data ?? []).map((r) => (
                <tr key={r.id}>
                  <td className="num whitespace-nowrap">{fmtDate(r.date)}</td>
                  <td>
                    <Link href={`/wods/${r.wodId}`} className="font-medium text-slate-100 hover:text-brand">
                      {r.wodName}
                    </Link>
                  </td>
                  <td className="text-xs text-slate-400">{wodTypeLabel[r.wodType]}</td>
                  <td className="num text-right font-semibold text-white">{r.score}</td>
                  <td>
                    <Badge tone={r.division === 'RX' ? 'brand' : 'neutral'}>{r.division}</Badge>
                  </td>
                  <td className="max-w-[220px] truncate text-xs text-slate-400">{r.notes ?? '—'}</td>
                  {canDelete && (
                    <td className="text-right">
                      <button type="button" onClick={() => remove(r)} className="rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-red-300" aria-label="Eliminar resultado">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </Card>
  );
}
