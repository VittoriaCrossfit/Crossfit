'use client';

import { Ban, CalendarX2, CheckCircle2, ChevronLeft, ChevronRight, Clock, ListOrdered, UserPlus, Users, XCircle } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { AthletePicker } from '@/components/athlete-picker';
import { useToast } from '@/components/toast';
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, ErrorBox, Loading, Meter, Modal, PageHeader, cn } from '@/components/ui';
import { api, post, qs, useApi } from '@/lib/api';
import { canCoach, isStaff, useUser } from '@/lib/auth';
import { addDays, fmtDateLong, fmtDateShort, fmtTime, fmtWeekday, todayIso, weekStart } from '@/lib/format';
import { reservationStatusLabel } from '@/lib/labels';
import type { CheckInResult, ClassSession, Reservation, RosterItem } from '@/lib/types';

function ClassesWeek() {
  const user = useUser();
  const toast = useToast();
  const params = useSearchParams();
  const staff = isStaff(user.role);
  const today = todayIso();
  const [start, setStart] = useState(weekStart(today));
  const end = addDays(start, 6);
  const sessions = useApi<ClassSession[]>(`/api/classes${qs({ from: start, to: end })}`, { keepPreviousData: true });
  const mine = useApi<Reservation[]>(staff ? null : '/api/reservations?upcoming=true');
  const [rosterId, setRosterId] = useState<string | null>(params.get('session'));
  const [busy, setBusy] = useState<string | null>(null);

  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const refresh = () => {
    void sessions.mutate();
    void mine.mutate();
  };

  const reserve = async (s: ClassSession) => {
    setBusy(s.id);
    try {
      const r = await api<Reservation>(`/api/classes/${s.id}/reserve`, { method: 'POST', body: {} });
      if (r.status === 'Pending') toast.info('Estás en lista de espera', `Posición #${r.waitlistPosition}. Te avisaremos si se libera un lugar.`);
      else toast.success('Clase reservada', `${s.name} · ${fmtWeekday(s.date, 'long')} ${fmtTime(s.startTime)}`);
      refresh();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(null);
    }
  };

  const cancel = async (reservationId: string, label: string) => {
    if (!window.confirm(`¿Cancelar tu reservación de ${label}?`)) return;
    setBusy(reservationId);
    try {
      await post(`/api/reservations/${reservationId}/cancel`);
      toast.success('Reservación cancelada');
      refresh();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(null);
    }
  };

  const rosterSession = (sessions.data ?? []).find((s) => s.id === rosterId) ?? null;

  return (
    <div className="space-y-5">
      <PageHeader
        title={staff ? 'Clases y reservaciones' : 'Reservar clase'}
        subtitle={staff ? 'Ocupación, lista de espera y lista de asistentes de cada clase.' : 'Aparta tu lugar. Si la clase está llena entras a la lista de espera automáticamente.'}
      />

      {!staff && (mine.data ?? []).length > 0 && (
        <Card>
          <CardHeader title="Mis próximas reservaciones" icon={<ListOrdered className="h-4 w-4" />} />
          <ul className="mt-2 divide-y divide-white/[0.04]">
            {(mine.data ?? []).map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-5">
                <div className="w-20 shrink-0">
                  <p className="text-sm font-semibold text-white">{fmtTime(r.startTime)}</p>
                  <p className="text-[11px] text-slate-500">{fmtWeekday(r.date)} {fmtDateShort(r.date)}</p>
                </div>
                {/* min-w evita que el nombre se corte en celular: estado y botón bajan a otra línea. */}
                <p className="min-w-[7rem] flex-1 truncate text-sm text-slate-200">{r.className}</p>
                <div className="ml-auto flex items-center gap-2">
                  <Badge tone={r.status === 'Confirmed' ? 'good' : 'warning'} icon={r.status === 'Confirmed' ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}>
                    {reservationStatusLabel[r.status]}
                    {r.status === 'Pending' && r.waitlistPosition ? ` #${r.waitlistPosition}` : ''}
                  </Badge>
                  <Button size="sm" variant="ghost" loading={busy === r.id} onClick={() => cancel(r.id, r.className)}>
                    Cancelar
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Button variant="secondary" size="sm" onClick={() => setStart(addDays(start, -7))} aria-label="Semana anterior">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setStart(weekStart(today))}>
            Hoy
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setStart(addDays(start, 7))} aria-label="Semana siguiente">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <p className="text-sm font-medium text-slate-300">
          Semana del {fmtDateShort(start)} al {fmtDateShort(end)}
        </p>
      </div>

      {sessions.error && <ErrorBox error={sessions.error} retry={() => sessions.mutate()} />}
      {sessions.isLoading && !sessions.data ? (
        <Loading />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-7">
          {days.map((d) => {
            const list = (sessions.data ?? []).filter((s) => s.date === d).sort((a, b) => a.startTime.localeCompare(b.startTime));
            const isToday = d === today;
            return (
              <section key={d} className={cn('rounded-2xl border p-2', isToday ? 'border-brand/50 bg-brand/[0.04]' : 'border-white/[0.06] bg-ink-900/60')}>
                <div className="mb-2 px-1.5 pt-1">
                  <p className={cn('text-xs font-bold uppercase tracking-wider', isToday ? 'text-brand' : 'text-slate-300')}>{fmtWeekday(d, 'long')}</p>
                  <p className="text-[11px] text-slate-500">{fmtDateShort(d)}</p>
                </div>
                <div className="space-y-2">
                  {list.length === 0 && <p className="px-1.5 py-4 text-center text-[11px] text-slate-600">Sin clases</p>}
                  {list.map((s) => {
                    const full = s.confirmed >= s.capacity;
                    const cancelled = s.status === 'Cancelled';
                    const my = s.myReservation;
                    return (
                      <div key={s.id} className={cn('rounded-xl border border-white/[0.06] bg-ink-850 p-3', (s.isPast || cancelled) && 'opacity-60')}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-white">{fmtTime(s.startTime)}</p>
                            <p className="truncate text-xs text-slate-300">{s.name}</p>
                            <p className="truncate text-[11px] text-slate-500">{s.coachName ?? 'Coach por asignar'}</p>
                          </div>
                          {cancelled && <Badge tone="critical">Cancelada</Badge>}
                        </div>
                        <div className="mt-2 flex items-center gap-2">
                          <Meter value={s.confirmed} max={s.capacity} tone={full ? 'warning' : 'brand'} label={`Ocupación ${s.name}`} />
                          <span className="num shrink-0 text-[11px] text-slate-400">
                            {s.confirmed}/{s.capacity}
                          </span>
                        </div>
                        {s.waitlist > 0 && <p className="mt-1 text-[11px] text-slate-500">{s.waitlist} en lista de espera</p>}
                        <div className="mt-2">
                          {staff ? (
                            <Button size="sm" variant="secondary" className="w-full" icon={<Users className="h-3.5 w-3.5" />} onClick={() => setRosterId(s.id)}>
                              Lista
                            </Button>
                          ) : cancelled || s.isPast ? null : my && my.status !== 'Cancelled' ? (
                            <div className="space-y-1.5">
                              <Badge tone={my.status === 'Confirmed' ? 'good' : 'warning'} icon={my.status === 'Confirmed' ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}>
                                {my.status === 'Confirmed' ? 'Reservada' : `En espera #${my.waitlistPosition ?? ''}`}
                              </Badge>
                              <Button size="sm" variant="ghost" className="w-full" loading={busy === my.id} onClick={() => cancel(my.id, s.name)}>
                                Cancelar
                              </Button>
                            </div>
                          ) : (
                            <Button size="sm" variant={full ? 'secondary' : 'primary'} className="w-full" loading={busy === s.id} onClick={() => reserve(s)}>
                              {full ? 'Lista de espera' : 'Reservar'}
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {staff && rosterId && (
        <RosterModal
          sessionId={rosterId}
          session={rosterSession}
          canCancel={canCoach(user.role)}
          onClose={() => setRosterId(null)}
          onChanged={() => void sessions.mutate()}
        />
      )}
    </div>
  );
}

function RosterModal({ sessionId, session, canCancel, onClose, onChanged }: { sessionId: string; session: ClassSession | null; canCancel: boolean; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const { data, error, isLoading, mutate } = useApi<RosterItem[]>(`/api/classes/${sessionId}/roster`);
  const [athleteId, setAthleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = () => {
    void mutate();
    onChanged();
  };

  const add = async () => {
    if (!athleteId) return;
    setBusy('add');
    try {
      const r = await api<Reservation>(`/api/classes/${sessionId}/reserve`, { method: 'POST', body: { athleteId } });
      toast.success(r.status === 'Pending' ? 'Agregado a la lista de espera' : 'Lugar reservado', r.athleteName);
      setAthleteId(null);
      refresh();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(null);
    }
  };

  const cancelReservation = async (item: RosterItem) => {
    if (!window.confirm(`¿Cancelar la reservación de ${item.athleteName}?`)) return;
    setBusy(item.reservationId);
    try {
      await post(`/api/reservations/${item.reservationId}/cancel`);
      refresh();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(null);
    }
  };

  const checkIn = async (item: RosterItem) => {
    setBusy(`ci-${item.athleteId}`);
    try {
      const res = await api<CheckInResult>('/api/attendance/check-in/manual', { method: 'POST', body: { athleteId: item.athleteId, sessionId, date: session?.date ?? null } });
      if (res.membershipOk) toast.success(res.message);
      else toast.info(res.message, 'Revisa su membresía.');
      refresh();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(null);
    }
  };

  const cancelClass = async () => {
    if (!window.confirm('¿Cancelar esta clase? Se avisará a todos los atletas con reservación.')) return;
    setBusy('cancel-class');
    try {
      await post(`/api/classes/${sessionId}/cancel`);
      toast.success('Clase cancelada', 'Se notificó a los atletas.');
      onChanged();
      onClose();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(null);
    }
  };

  const confirmed = (data ?? []).filter((r) => r.status === 'Confirmed');
  const waitlist = (data ?? []).filter((r) => r.status === 'Pending').sort((a, b) => (a.waitlistPosition ?? 0) - (b.waitlistPosition ?? 0));
  const canCheckIn = session ? session.date <= todayIso() : true;

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={session ? `${session.name} · ${fmtDateLong(session.date)} ${fmtTime(session.startTime)}` : 'Lista de la clase'}
      footer={
        canCancel && session && session.status !== 'Cancelled' && !session.isPast ? (
          <Button variant="danger" icon={<Ban className="h-4 w-4" />} loading={busy === 'cancel-class'} onClick={cancelClass}>
            Cancelar clase
          </Button>
        ) : undefined
      }
    >
      {session?.status !== 'Cancelled' && (
        <div className="mb-4 flex flex-col gap-2 sm:flex-row">
          <AthletePicker value={athleteId} onChange={(id) => setAthleteId(id)} placeholder="Agregar atleta a la clase" className="flex-1" />
          <Button icon={<UserPlus className="h-4 w-4" />} disabled={!athleteId} loading={busy === 'add'} onClick={add}>
            Agregar
          </Button>
        </div>
      )}
      {isLoading ? (
        <Loading />
      ) : error ? (
        <ErrorBox error={error} />
      ) : (data ?? []).length === 0 ? (
        <EmptyState icon={<CalendarX2 className="h-6 w-6" />} title="Nadie ha reservado esta clase." />
      ) : (
        <div className="space-y-4">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Confirmados ({confirmed.length}
              {session ? `/${session.capacity}` : ''})
            </p>
            <ul className="divide-y divide-white/[0.04] rounded-xl border border-white/[0.06]">
              {confirmed.map((r) => (
                <li key={r.reservationId} className="flex items-center gap-3 px-3 py-2">
                  <Avatar name={r.athleteName} url={r.avatarUrl} size={30} />
                  <span className="min-w-0 flex-1 truncate text-sm text-slate-100">{r.athleteName}</span>
                  {r.checkedIn ? (
                    <Badge tone="good" icon={<CheckCircle2 className="h-3 w-3" />}>
                      Asistió
                    </Badge>
                  ) : canCheckIn ? (
                    <Button size="sm" variant="secondary" loading={busy === `ci-${r.athleteId}`} onClick={() => checkIn(r)}>
                      Check-in
                    </Button>
                  ) : null}
                  <button type="button" onClick={() => cancelReservation(r)} className="rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-red-300" aria-label="Cancelar reservación">
                    <XCircle className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
          {waitlist.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Lista de espera ({waitlist.length})</p>
              <ul className="divide-y divide-white/[0.04] rounded-xl border border-white/[0.06]">
                {waitlist.map((r) => (
                  <li key={r.reservationId} className="flex items-center gap-3 px-3 py-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-status-warning/15 text-[11px] font-bold text-status-warning">{r.waitlistPosition}</span>
                    <Avatar name={r.athleteName} url={r.avatarUrl} size={28} />
                    <span className="min-w-0 flex-1 truncate text-sm text-slate-200">{r.athleteName}</span>
                    <button type="button" onClick={() => cancelReservation(r)} className="rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-red-300" aria-label="Quitar de la lista de espera">
                      <XCircle className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

export default function ClassesPage() {
  return (
    <Suspense fallback={<Loading />}>
      <ClassesWeek />
    </Suspense>
  );
}
