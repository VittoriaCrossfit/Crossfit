'use client';

import { AlertTriangle, CheckCircle2, Keyboard, ScanLine, XCircle } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { AthletePicker } from '@/components/athlete-picker';
import { QrScanner } from '@/components/qr-scanner';
import { RequireRole } from '@/components/shell';
import { Avatar, Button, Card, CardHeader, Input, PageHeader, cn } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { fmtDateShort, fmtTime, todayIso } from '@/lib/format';
import type { CheckInResult } from '@/lib/types';

interface ScanEntry {
  id: number;
  ok: boolean;
  warning: boolean;
  name: string;
  avatarUrl?: string | null;
  message: string;
  time: string;
}

function Kiosk() {
  const [current, setCurrent] = useState<ScanEntry | null>(null);
  const [history, setHistory] = useState<ScanEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [athleteId, setAthleteId] = useState<string | null>(null);
  const hideTimer = useRef<number | null>(null);

  const show = useCallback((entry: ScanEntry) => {
    setCurrent(entry);
    setHistory((h) => [entry, ...h].slice(0, 30));
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setCurrent(null), 4500);
  }, []);

  useEffect(
    () => () => {
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
    },
    [],
  );

  const register = useCallback(
    async (request: () => Promise<CheckInResult>) => {
      setBusy(true);
      const now = new Date();
      const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      try {
        const res = await request();
        const membership = res.membership ? ` · ${res.membership.plan}, ${res.membership.daysLeft} días` : '';
        show({
          id: Date.now(),
          ok: true,
          warning: !res.membershipOk,
          name: res.attendance.athleteName,
          avatarUrl: res.avatarUrl,
          message: `${res.message}${membership}`,
          time,
        });
      } catch (err) {
        show({ id: Date.now(), ok: false, warning: false, name: 'No registrado', message: errorMessage(err), time });
      } finally {
        setBusy(false);
      }
    },
    [show],
  );

  const onScan = useCallback(
    (text: string) => {
      void register(() => api<CheckInResult>('/api/attendance/check-in/qr', { method: 'POST', body: { code: text } }));
    },
    [register],
  );

  const submitCode = (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    const value = code.trim();
    setCode('');
    onScan(value);
  };

  const manual = () => {
    if (!athleteId) return;
    const id = athleteId;
    setAthleteId(null);
    void register(() => api<CheckInResult>('/api/attendance/check-in/manual', { method: 'POST', body: { athleteId: id } }));
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Kiosco de check-in" subtitle="Escanea el QR personal del atleta. También funciona con lectores QR USB: el código se escribe en el campo y se envía con Enter." />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <div className="mx-auto w-full max-w-md">
            <QrScanner onScan={onScan} paused={busy} />
          </div>
          <Card className="card-pad">
            <form onSubmit={submitCode} className="flex gap-2">
              <div className="relative flex-1">
                <Keyboard className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden />
                <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Código del QR (lector USB o manual)" className="pl-9 font-mono" autoFocus />
              </div>
              <Button type="submit" loading={busy}>
                Registrar
              </Button>
            </form>
            <div className="mt-3 flex gap-2">
              <AthletePicker value={athleteId} onChange={(id) => setAthleteId(id)} placeholder="…o busca al atleta por nombre" className="flex-1" />
              <Button variant="secondary" disabled={!athleteId || busy} onClick={manual}>
                Check-in
              </Button>
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <div
            className={cn(
              'flex min-h-[220px] flex-col items-center justify-center gap-3 rounded-3xl border p-6 text-center transition',
              !current && 'border-dashed border-white/15 bg-ink-900',
              current?.ok && !current.warning && 'border-status-good/50 bg-status-good/10',
              current?.ok && current.warning && 'border-status-warning/50 bg-status-warning/10',
              current && !current.ok && 'border-status-critical/50 bg-status-critical/10',
            )}
            aria-live="assertive"
          >
            {!current ? (
              <>
                <ScanLine className="h-10 w-10 text-slate-600" aria-hidden />
                <p className="text-sm text-slate-400">Esperando código…</p>
              </>
            ) : (
              <>
                {current.ok ? <Avatar name={current.name} url={current.avatarUrl} size={84} /> : <XCircle className="h-16 w-16 text-red-300" aria-hidden />}
                <p className="font-display text-3xl font-semibold uppercase tracking-wide text-white">{current.name}</p>
                <p className={cn('flex items-center gap-2 text-sm font-medium', current.ok ? (current.warning ? 'text-status-warning' : 'text-status-goodText') : 'text-red-200')}>
                  {current.ok ? current.warning ? <AlertTriangle className="h-4 w-4" aria-hidden /> : <CheckCircle2 className="h-4 w-4" aria-hidden /> : null}
                  {current.message}
                </p>
              </>
            )}
          </div>

          <Card>
            <CardHeader title="Registros de esta sesión" subtitle={`${history.filter((h) => h.ok).length} check-ins · ${fmtDateShort(todayIso())}`} />
            {history.length === 0 ? (
              <p className="px-5 py-6 text-center text-xs text-slate-500">Aún no hay registros.</p>
            ) : (
              <ul className="mt-2 max-h-96 divide-y divide-white/[0.04] overflow-y-auto">
                {history.map((h) => (
                  <li key={h.id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                    <span className="num w-12 text-xs text-slate-500">{fmtTime(`${h.time}:00`)}</span>
                    {h.ok ? (
                      h.warning ? (
                        <AlertTriangle className="h-4 w-4 shrink-0 text-status-warning" aria-label="Con aviso" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-status-goodText" aria-label="Correcto" />
                      )
                    ) : (
                      <XCircle className="h-4 w-4 shrink-0 text-red-300" aria-label="Error" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-slate-100">{h.name}</p>
                      <p className="truncate text-[11px] text-slate-500">{h.message}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function KioskPage() {
  return (
    <RequireRole roles={['Admin', 'Coach', 'Nutritionist']}>
      <Kiosk />
    </RequireRole>
  );
}
