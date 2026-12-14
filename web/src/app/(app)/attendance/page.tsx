'use client';

import { CheckCircle2, ClipboardCheck, ScanLine, Trash2, UserCheck } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { AthletePicker } from '@/components/athlete-picker';
import { AttendancePanel } from '@/components/panels/attendance';
import { CheckInQrCard } from '@/components/panels/qr';
import { QrScanner } from '@/components/qr-scanner';
import { useToast } from '@/components/toast';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorBox, Field, Input, Loading, Modal, PageHeader, TableWrap } from '@/components/ui';
import { api, del, useApi } from '@/lib/api';
import { canCoach, useUser } from '@/lib/auth';
import { fmtDateLong, fmtTime, toApiTime, todayIso } from '@/lib/format';
import { checkInMethodLabel } from '@/lib/labels';
import type { Attendance, AthleteProfile, CheckInResult } from '@/lib/types';

// ---------------------------------------------------------------- Atleta
function AthleteAttendance() {
  const toast = useToast();
  const me = useApi<AthleteProfile>('/api/athletes/me');
  const [scanOpen, setScanOpen] = useState(false);
  const [result, setResult] = useState<CheckInResult | null>(null);
  const [key, setKey] = useState(0);

  const onScan = async (code: string) => {
    setScanOpen(false);
    try {
      const res = await api<CheckInResult>('/api/attendance/check-in/self', { method: 'POST', body: { code } });
      setResult(res);
      setKey((k) => k + 1);
    } catch (err) {
      toast.error(err, 'No se registró tu asistencia');
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Mi QR y asistencia"
        subtitle="Haz check-in mostrando tu QR en recepción o escaneando el QR de la entrada del box."
        actions={
          <Button icon={<ScanLine className="h-4 w-4" />} onClick={() => setScanOpen(true)}>
            Escanear QR de la entrada
          </Button>
        }
      />
      {result && (
        <div className={`flex items-start gap-3 rounded-2xl border p-4 ${result.membershipOk ? 'border-status-good/40 bg-status-good/10' : 'border-status-warning/40 bg-status-warning/10'}`}>
          <CheckCircle2 className={`h-5 w-5 shrink-0 ${result.membershipOk ? 'text-status-goodText' : 'text-status-warning'}`} aria-hidden />
          <div>
            <p className="text-sm font-semibold text-white">{result.alreadyRegistered ? 'Ya tenías asistencia registrada hoy' : '¡Asistencia registrada!'}</p>
            <p className="text-xs text-slate-300">{result.message}</p>
          </div>
        </div>
      )}
      <div className="grid gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
        <div>
          {me.isLoading ? <Loading /> : me.data ? <CheckInQrCard athleteId={me.data.id} name={me.data.fullName} code={me.data.checkInCode} onRegenerated={() => void me.mutate()} /> : <ErrorBox error={me.error} />}
        </div>
        <AttendancePanel key={key} />
      </div>
      <Modal open={scanOpen} onClose={() => setScanOpen(false)} title="Escanea el QR de la entrada">
        {scanOpen && <QrScanner onScan={onScan} />}
        <p className="mt-3 text-center text-xs text-slate-400">Apunta la cámara al código impreso en la recepción del box.</p>
      </Modal>
    </div>
  );
}

// ---------------------------------------------------------------- Personal
function StaffAttendance() {
  const user = useUser();
  const toast = useToast();
  const [date, setDate] = useState(todayIso());
  const today = useApi<Attendance[]>(`/api/attendance/today?date=${date}`, { refreshInterval: 30_000 });
  const [manualOpen, setManualOpen] = useState(false);
  const [lookup, setLookup] = useState<string | null>(null);

  const remove = async (a: Attendance) => {
    if (!window.confirm(`¿Eliminar la asistencia de ${a.athleteName}?`)) return;
    try {
      await del(`/api/attendance/${a.id}`);
      toast.success('Asistencia eliminada');
      void today.mutate();
    } catch (err) {
      toast.error(err);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Asistencia"
        subtitle="Check-ins del día, registro manual e indicadores por atleta."
        actions={
          <>
            <Link href="/kiosk">
              <Button variant="secondary" icon={<ScanLine className="h-4 w-4" />}>
                Abrir kiosco QR
              </Button>
            </Link>
            <Button icon={<UserCheck className="h-4 w-4" />} onClick={() => setManualOpen(true)}>
              Check-in manual
            </Button>
          </>
        }
      />

      <Card>
        <CardHeader
          title={`Check-ins · ${fmtDateLong(date)}`}
          subtitle={`${today.data?.length ?? 0} atletas`}
          icon={<ClipboardCheck className="h-4 w-4" />}
          action={<Input type="date" max={todayIso()} value={date} onChange={(e) => setDate(e.target.value || todayIso())} className="h-9 py-1.5 text-xs" />}
        />
        {today.isLoading ? (
          <Loading />
        ) : today.error ? (
          <div className="p-5">
            <ErrorBox error={today.error} />
          </div>
        ) : (today.data ?? []).length === 0 ? (
          <EmptyState title="Sin check-ins registrados en esta fecha." />
        ) : (
          <TableWrap>
            <table className="table-base mt-3">
              <thead>
                <tr>
                  <th>Hora</th>
                  <th>Atleta</th>
                  <th>Clase</th>
                  <th>Método</th>
                  {canCoach(user.role) && <th />}
                </tr>
              </thead>
              <tbody>
                {(today.data ?? []).map((a) => (
                  <tr key={a.id}>
                    <td className="num">{fmtTime(a.time)}</td>
                    <td>
                      <Link href={`/athletes/${a.athleteId}`} className="font-medium text-slate-100 hover:text-brand">
                        {a.athleteName}
                      </Link>
                    </td>
                    <td className="text-slate-400">{a.className ?? '—'}</td>
                    <td>
                      <Badge tone={a.method === 'QR' ? 'brand' : 'neutral'}>{checkInMethodLabel[a.method]}</Badge>
                    </td>
                    {canCoach(user.role) && (
                      <td className="text-right">
                        <button type="button" onClick={() => remove(a)} className="rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-red-300" aria-label="Eliminar asistencia">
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

      <Card className="card-pad">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Field label="Indicadores de un atleta" className="flex-1">
            <AthletePicker value={lookup} onChange={(id) => setLookup(id)} placeholder="Selecciona un atleta para ver su asistencia" allowClear />
          </Field>
        </div>
      </Card>
      {lookup && <AttendancePanel key={lookup} athleteId={lookup} />}

      {manualOpen && (
        <ManualCheckInModal
          onClose={() => setManualOpen(false)}
          onDone={() => {
            setManualOpen(false);
            void today.mutate();
          }}
        />
      )}
    </div>
  );
}

function ManualCheckInModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [athleteId, setAthleteId] = useState<string | null>(null);
  const [date, setDate] = useState(todayIso());
  const [time, setTime] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!athleteId) return;
    setSaving(true);
    try {
      const res = await api<CheckInResult>('/api/attendance/check-in/manual', {
        method: 'POST',
        body: { athleteId, date, time: time ? toApiTime(time) : null, sessionId: null },
      });
      if (res.alreadyRegistered) toast.info('Ya tenía asistencia ese día', res.message);
      else if (res.membershipOk) toast.success('Asistencia registrada', res.message);
      else toast.info('Asistencia registrada', res.message);
      onDone();
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Check-in manual"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="manual-ci" loading={saving} disabled={!athleteId}>
            Registrar
          </Button>
        </>
      }
    >
      <form id="manual-ci" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Atleta" className="sm:col-span-2">
          <AthletePicker value={athleteId} onChange={(id) => setAthleteId(id)} />
        </Field>
        <Field label="Fecha">
          <Input type="date" max={todayIso()} required value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Hora" hint="Vacío = hora actual">
          <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}

export default function AttendancePage() {
  const user = useUser();
  return user.role === 'Athlete' ? <AthleteAttendance /> : <StaffAttendance />;
}
