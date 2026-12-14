'use client';

import { AlertTriangle, Banknote, CheckCircle2, Clock, CreditCard, Plus, Search, Wallet, X, XCircle } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';
import { AthletePicker } from '@/components/athlete-picker';
import { BarList, ChartCard, ColumnChart, toTable } from '@/components/charts';
import { CheckoutModal, PaymentStatusBadge, startPaymentCheckout } from '@/components/payments';
import { useToast } from '@/components/toast';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorBox, Field, Input, Loading, Modal, PageHeader, Pagination, Select, StatTile, TableWrap, Textarea, cn } from '@/components/ui';
import { api, post, qs, useApi } from '@/lib/api';
import { useUser } from '@/lib/auth';
import { countLabel, fmtCompact, fmtDate, fmtDateTime, fmtMoney, todayIso } from '@/lib/format';
import { useDebounced } from '@/lib/hooks';
import { enumOptions, paymentMethodLabel, paymentStatusLabel } from '@/lib/labels';
import type { Membership, Paged, Payment, PaymentMethod, PaymentStatus, PaymentSummary } from '@/lib/types';
import { numOrNull } from '@/lib/validation';

/** Métodos que se registran en recepción (los en línea se generan desde la pasarela). */
const MANUAL_METHODS: PaymentMethod[] = ['Cash', 'Transfer', 'Card'];
const manualMethodOptions = MANUAL_METHODS.map((m) => ({ value: m, label: paymentMethodLabel[m] }));

// ---------------------------------------------------------------- Aviso al volver de la pasarela
function CheckoutBanner({ confirmed }: { confirmed?: boolean }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const result = params.get('checkout');
  if (!result) return null;

  const close = () => router.replace(pathname);
  const config =
    result === 'success'
      ? confirmed
        ? { tone: 'border-status-good/40 bg-status-good/10 text-status-goodText', icon: <CheckCircle2 className="h-5 w-5" />, title: '¡Pago confirmado!', text: 'Tu membresía ya está activa. Gracias por entrenar en Vittoria.' }
        : { tone: 'border-status-good/40 bg-status-good/10 text-status-goodText', icon: <Clock className="h-5 w-5" />, title: 'Pago recibido', text: 'Estamos esperando la confirmación de la pasarela; esta página se actualiza sola en unos segundos.' }
      : result === 'pending'
        ? { tone: 'border-status-warning/40 bg-status-warning/10 text-status-warning', icon: <Clock className="h-5 w-5" />, title: 'Pago en proceso', text: 'Mercado Pago está procesando tu pago (p. ej. OXXO o transferencia). Tu membresía se activará al acreditarse.' }
        : { tone: 'border-white/10 bg-white/[0.03] text-slate-300', icon: <XCircle className="h-5 w-5" />, title: 'Pago cancelado', text: 'No se realizó ningún cargo. Puedes intentarlo de nuevo cuando quieras.' };

  return (
    <div role="status" className={cn('mb-5 flex items-start gap-3 rounded-2xl border px-4 py-3', config.tone)}>
      <span className="mt-0.5 shrink-0">{config.icon}</span>
      <div className="flex-1">
        <p className="text-sm font-semibold">{config.title}</p>
        <p className="text-sm opacity-90">{config.text}</p>
      </div>
      <button type="button" onClick={close} className="rounded-lg p-1 opacity-70 hover:bg-white/5 hover:opacity-100" aria-label="Cerrar aviso">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- Atleta
function AthletePayments() {
  const params = useSearchParams();
  const returningId = params.get('checkout') === 'success' ? params.get('payment') : null;
  const { data, error, isLoading, mutate } = useApi<Paged<Payment>>('/api/payments?pageSize=60', {
    // Al volver de la pasarela se consulta cada 4 s hasta que el webhook marque el pago como cobrado.
    refreshInterval: (latest) => {
      if (!returningId) return 0;
      const p = latest?.items.find((x) => x.id === returningId);
      return p && p.status === 'Paid' ? 0 : 4000;
    },
  });
  const [paying, setPaying] = useState<Payment | null>(null);

  const items = data?.items ?? [];
  const open = items.filter((p) => p.status === 'Pending' || p.status === 'Overdue');
  const overdue = items.filter((p) => p.status === 'Overdue');
  const lastPaid = items.find((p) => p.status === 'Paid');
  const confirmed = returningId ? items.find((p) => p.id === returningId)?.status === 'Paid' : undefined;

  return (
    <div className="space-y-5">
      <PageHeader title="Mis pagos" subtitle="Consulta tus pagos y liquida en línea lo pendiente con tarjeta o Mercado Pago." />
      <CheckoutBanner confirmed={confirmed} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile label="Por pagar" value={fmtMoney(open.reduce((s, p) => s + p.amount, 0))} icon={<Wallet className="h-4 w-4" />} hint={`${open.length} ${open.length === 1 ? 'concepto' : 'conceptos'}`} />
        <StatTile
          label="Vencido"
          value={fmtMoney(overdue.reduce((s, p) => s + p.amount, 0))}
          icon={<AlertTriangle className={cn('h-4 w-4', overdue.length > 0 && 'text-red-300')} />}
          hint={overdue.length > 0 ? 'Págalo para no perder tus clases' : 'Sin adeudos vencidos'}
        />
        <StatTile label="Último pago" value={lastPaid ? fmtMoney(lastPaid.amount, lastPaid.currency) : '—'} icon={<CheckCircle2 className="h-4 w-4" />} hint={lastPaid ? fmtDateTime(lastPaid.paidAt) : undefined} />
      </div>

      {open.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2">
          {open.map((p) => (
            <div key={p.id} className={cn('card card-pad flex items-center gap-4', p.status === 'Overdue' && 'ring-1 ring-status-critical/50')}>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-100">{p.concept}</p>
                <p className="mt-0.5 text-xs text-slate-400">Vence {fmtDate(p.dueDate)}</p>
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-xl font-semibold text-white">{fmtMoney(p.amount, p.currency)}</span>
                  <PaymentStatusBadge status={p.status} />
                </div>
              </div>
              <Button icon={<CreditCard className="h-4 w-4" />} onClick={() => setPaying(p)}>
                Pagar en línea
              </Button>
            </div>
          ))}
        </div>
      )}

      <Card>
        <CardHeader title="Historial" subtitle="Todos tus pagos registrados" />
        {isLoading ? (
          <Loading />
        ) : error ? (
          <div className="p-5">
            <ErrorBox error={error} retry={() => mutate()} />
          </div>
        ) : items.length === 0 ? (
          <EmptyState icon={<Banknote className="h-6 w-6" />} title="Aún no tienes pagos registrados." />
        ) : (
          <TableWrap>
            <table className="table-base mt-2">
              <thead>
                <tr>
                  <th>Concepto</th>
                  <th>Fecha</th>
                  <th>Método</th>
                  <th className="text-right">Monto</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {items.map((p) => (
                  <tr key={p.id}>
                    <td className="font-medium">{p.concept}</td>
                    <td className="num text-xs">{p.paidAt ? fmtDateTime(p.paidAt) : `Vence ${fmtDate(p.dueDate)}`}</td>
                    <td className="text-slate-400">{p.methodLabel}</td>
                    <td className="num text-right">{fmtMoney(p.amount, p.currency)}</td>
                    <td>
                      <PaymentStatusBadge status={p.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Card>

      {paying && <CheckoutModal open onClose={() => setPaying(null)} title={paying.concept} amount={paying.amount} currency={paying.currency} start={startPaymentCheckout(paying.id)} />}
    </div>
  );
}

// ---------------------------------------------------------------- Administrador
function RevenueSummary() {
  const { data, error, isLoading, mutate } = useApi<PaymentSummary>('/api/payments/summary');
  if (isLoading) return <Loading />;
  if (error || !data) return <ErrorBox error={error} retry={() => mutate()} />;

  const change = data.paidLastMonth > 0 ? Math.round(((data.paidThisMonth - data.paidLastMonth) / data.paidLastMonth) * 1000) / 10 : null;
  const monthly = data.monthly.map((m) => ({ label: m.label, value: m.paid }));
  const totalMethods = data.byMethod.reduce((s, m) => s + m.amount, 0);

  return (
    <>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatTile label="Cobrado este mes" value={fmtMoney(data.paidThisMonth)} icon={<Banknote className="h-4 w-4" />} delta={change} deltaLabel={change !== null ? '% vs. mes anterior' : undefined} />
        <StatTile label="Mes anterior" value={fmtMoney(data.paidLastMonth)} icon={<CheckCircle2 className="h-4 w-4" />} />
        <StatTile label="Pendiente" value={fmtMoney(data.pendingAmount)} icon={<Clock className="h-4 w-4 text-status-warning" />} hint={countLabel(data.pendingCount, 'pago')} />
        <StatTile label="Vencido" value={fmtMoney(data.overdueAmount)} icon={<AlertTriangle className="h-4 w-4 text-red-300" />} hint={countLabel(data.overdueCount, 'pago')} />
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Ingresos cobrados"
          subtitle="Últimos 12 meses (MXN)"
          table={toTable(monthly, 'label', 'value', ['Mes', 'Cobrado'], (v) => fmtMoney(v))}
        >
          <ColumnChart data={monthly} format={(v) => fmtMoney(v)} unitLabel="cobrado" ariaLabel="Ingresos cobrados por mes" />
        </ChartCard>
        <Card>
          <CardHeader title="Cobrado por método" subtitle="Mes en curso" />
          <div className="p-4 sm:p-5">
            <BarList
              items={data.byMethod.map((m) => ({
                label: m.label,
                value: m.amount,
                hint: `${countLabel(m.count, 'pago')} · ${totalMethods > 0 ? Math.round((m.amount / totalMethods) * 100) : 0}%`,
              }))}
              format={(v) => `$${fmtCompact(v)}`}
              emptyText="Aún no hay cobros este mes"
            />
          </div>
        </Card>
      </div>
    </>
  );
}

function AdminPaymentsContent() {
  const toast = useToast();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [status, setStatus] = useState<PaymentStatus | ''>('');
  const [method, setMethod] = useState<PaymentMethod | ''>('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const term = useDebounced(search.trim());
  const { data, error, isLoading, mutate } = useApi<Paged<Payment>>(`/api/payments${qs({ status, method, from, to, search: term, page })}`, { keepPreviousData: true });
  const summary = useApi<PaymentSummary>('/api/payments/summary');
  const [createOpen, setCreateOpen] = useState(params.get('new') === '1');
  const [markPaid, setMarkPaid] = useState<Payment | null>(null);
  const [linkFor, setLinkFor] = useState<Payment | null>(null);

  const refresh = () => {
    void mutate();
    void summary.mutate();
  };

  const closeCreate = () => {
    setCreateOpen(false);
    if (params.get('new')) router.replace(pathname);
  };

  const cancel = async (p: Payment) => {
    if (!window.confirm(`¿Cancelar el cobro "${p.concept}" de ${p.athleteName} por ${fmtMoney(p.amount)}?`)) return;
    try {
      await post(`/api/payments/${p.id}/cancel`);
      toast.success('Cobro cancelado');
      refresh();
    } catch (err) {
      toast.error(err);
    }
  };

  const setFilter = (fn: () => void) => {
    fn();
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pagos"
        subtitle="Cobros en efectivo, transferencia y tarjeta; pagos en línea con Stripe y Mercado Pago."
        actions={
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
            Registrar pago
          </Button>
        }
      />
      <CheckoutBanner />
      <RevenueSummary />

      <Card>
        <div className="grid gap-3 p-4 sm:p-5 md:grid-cols-2 xl:grid-cols-[1fr_170px_170px_150px_150px]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden />
            <Input value={search} onChange={(e) => setFilter(() => setSearch(e.target.value))} placeholder="Atleta, concepto o referencia" className="pl-9" aria-label="Buscar pagos" />
          </div>
          <Select value={status} onChange={(e) => setFilter(() => setStatus(e.target.value as PaymentStatus | ''))} placeholder="Todos los estados" options={enumOptions(paymentStatusLabel)} aria-label="Estado" />
          <Select value={method} onChange={(e) => setFilter(() => setMethod(e.target.value as PaymentMethod | ''))} placeholder="Todos los métodos" options={enumOptions(paymentMethodLabel)} aria-label="Método" />
          <Input type="date" value={from} onChange={(e) => setFilter(() => setFrom(e.target.value))} aria-label="Desde" title="Desde" />
          <Input type="date" value={to} onChange={(e) => setFilter(() => setTo(e.target.value))} aria-label="Hasta" title="Hasta" />
        </div>

        {isLoading && !data ? (
          <Loading />
        ) : error ? (
          <div className="px-5 pb-5">
            <ErrorBox error={error} retry={() => mutate()} />
          </div>
        ) : (data?.items ?? []).length === 0 ? (
          <EmptyState title="No hay pagos con esos filtros." />
        ) : (
          <>
            <TableWrap>
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Atleta</th>
                    <th>Concepto</th>
                    <th>Método</th>
                    <th className="text-right">Monto</th>
                    <th>Vence</th>
                    <th>Estado</th>
                    <th className="text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.items ?? []).map((p) => {
                    const isOpen = p.status === 'Pending' || p.status === 'Overdue';
                    return (
                      <tr key={p.id}>
                        <td className="num whitespace-nowrap text-xs">{fmtDateTime(p.paidAt ?? p.createdAt)}</td>
                        <td className="font-medium text-slate-100">{p.athleteName}</td>
                        <td>
                          <span className="block max-w-[220px] truncate" title={p.concept}>
                            {p.concept}
                          </span>
                          {p.reference && <span className="block text-[11px] text-slate-500">Ref. {p.reference}</span>}
                        </td>
                        <td className="text-slate-400">{p.methodLabel}</td>
                        <td className="num text-right font-medium">{fmtMoney(p.amount, p.currency)}</td>
                        <td className="num text-xs">{fmtDate(p.dueDate)}</td>
                        <td>
                          <PaymentStatusBadge status={p.status} />
                        </td>
                        <td className="whitespace-nowrap text-right">
                          {isOpen && (
                            <div className="inline-flex gap-1">
                              <Button size="sm" variant="secondary" icon={<CheckCircle2 className="h-3.5 w-3.5" />} onClick={() => setMarkPaid(p)}>
                                Cobrar
                              </Button>
                              <Button size="sm" variant="ghost" icon={<CreditCard className="h-3.5 w-3.5" />} onClick={() => setLinkFor(p)} title="Generar link de pago en línea">
                                Link
                              </Button>
                              <button type="button" onClick={() => cancel(p)} className="rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-red-300" aria-label="Cancelar cobro" title="Cancelar cobro">
                                <XCircle className="h-4 w-4" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableWrap>
            <Pagination page={data?.page ?? 1} pageSize={data?.pageSize ?? 25} total={data?.total ?? 0} onChange={setPage} />
          </>
        )}
      </Card>

      {createOpen && (
        <CreatePaymentModal
          defaultAthleteId={params.get('athlete')}
          onClose={closeCreate}
          onCreated={() => {
            closeCreate();
            refresh();
          }}
        />
      )}
      {markPaid && (
        <MarkPaidModal
          payment={markPaid}
          onClose={() => setMarkPaid(null)}
          onDone={() => {
            setMarkPaid(null);
            refresh();
          }}
        />
      )}
      {linkFor && <PaymentLinkModal payment={linkFor} onClose={() => setLinkFor(null)} />}
    </div>
  );
}

function CreatePaymentModal({ defaultAthleteId, onClose, onCreated }: { defaultAthleteId: string | null; onClose: () => void; onCreated: () => void }) {
  const toast = useToast();
  const [athleteId, setAthleteId] = useState<string | null>(defaultAthleteId);
  const [concept, setConcept] = useState('Mensualidad');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('Cash');
  const [status, setStatus] = useState<PaymentStatus>('Paid');
  const [dueDate, setDueDate] = useState(todayIso());
  const [membershipId, setMembershipId] = useState('');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const memberships = useApi<Paged<Membership>>(athleteId ? `/api/memberships${qs({ athleteId, pageSize: 20 })}` : null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const value = numOrNull(amount);
    if (!athleteId || !value || value <= 0) return;
    setSaving(true);
    try {
      await api('/api/payments', {
        method: 'POST',
        body: {
          athleteId,
          amount: value,
          method,
          status,
          concept: concept.trim(),
          dueDate: dueDate || null,
          membershipId: membershipId || null,
          reference: reference.trim() || null,
          notes: notes.trim() || null,
        },
      });
      toast.success(status === 'Paid' ? 'Pago registrado' : 'Cobro pendiente registrado', `${fmtMoney(value)} · ${paymentMethodLabel[method]}`);
      onCreated();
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
      title="Registrar pago"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="payment-form" loading={saving} disabled={!athleteId}>
            Guardar
          </Button>
        </>
      }
    >
      <form id="payment-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Atleta" className="sm:col-span-2">
          <AthletePicker
            value={athleteId}
            onChange={(id) => {
              setAthleteId(id);
              setMembershipId('');
            }}
          />
        </Field>
        <Field label="Concepto" className="sm:col-span-2">
          <Input required maxLength={200} value={concept} onChange={(e) => setConcept(e.target.value)} />
        </Field>
        <Field label="Monto (MXN)">
          <Input type="number" min={1} step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Método">
          <Select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} options={manualMethodOptions} />
        </Field>
        <Field label="Estado">
          <Select
            value={status}
            onChange={(e) => setStatus(e.target.value as PaymentStatus)}
            options={(['Paid', 'Pending', 'Overdue'] as PaymentStatus[]).map((s) => ({ value: s, label: paymentStatusLabel[s] }))}
          />
        </Field>
        <Field label="Fecha límite">
          <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </Field>
        <Field label="Membresía relacionada" className="sm:col-span-2" hint="Al cobrarse, activa la membresía si estaba pendiente de pago">
          <Select
            value={membershipId}
            onChange={(e) => setMembershipId(e.target.value)}
            placeholder="Ninguna"
            disabled={!athleteId}
            options={(memberships.data?.items ?? []).map((m) => ({ value: m.id, label: `${m.planName} · ${fmtDate(m.startDate)} – ${fmtDate(m.endDate)}` }))}
          />
        </Field>
        <Field label="Referencia" className="sm:col-span-2" hint="Folio de transferencia, últimos 4 dígitos de la tarjeta, etc.">
          <Input maxLength={120} value={reference} onChange={(e) => setReference(e.target.value)} />
        </Field>
        <Field label="Notas" className="sm:col-span-2">
          <Textarea rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}

function MarkPaidModal({ payment, onClose, onDone }: { payment: Payment; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [method, setMethod] = useState<PaymentMethod>(MANUAL_METHODS.includes(payment.method) ? payment.method : 'Cash');
  const [reference, setReference] = useState(payment.reference ?? '');
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await post(`/api/payments/${payment.id}/mark-paid`, { method, reference: reference.trim() || null });
      toast.success('Pago cobrado', `${payment.athleteName} · ${fmtMoney(payment.amount, payment.currency)}`);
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
      size="sm"
      title="Registrar cobro"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="mark-paid-form" loading={saving}>
            Marcar como pagado
          </Button>
        </>
      }
    >
      <form id="mark-paid-form" onSubmit={submit} className="space-y-4">
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <p className="text-sm text-slate-300">
            {payment.athleteName} · {payment.concept}
          </p>
          <p className="mt-1 text-2xl font-semibold text-white">{fmtMoney(payment.amount, payment.currency)}</p>
          {payment.status === 'Overdue' && (
            <Badge tone="critical" className="mt-2" icon={<AlertTriangle className="h-3 w-3" />}>
              Vencido desde {fmtDate(payment.dueDate)}
            </Badge>
          )}
        </div>
        <Field label="Método">
          <Select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} options={manualMethodOptions} />
        </Field>
        <Field label="Referencia">
          <Input maxLength={120} value={reference} onChange={(e) => setReference(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}

/** Genera un link de pago (Stripe / Mercado Pago) para enviarlo al atleta por WhatsApp o correo. */
function PaymentLinkModal({ payment, onClose }: { payment: Payment; onClose: () => void }) {
  const toast = useToast();
  const providers = useApi<{ stripe: boolean; mercadoPago: boolean }>('/api/payments/providers');
  const [busy, setBusy] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);

  const generate = async (provider: 'stripe' | 'mercadopago') => {
    setBusy(provider);
    try {
      const session = await startPaymentCheckout(payment.id)(provider);
      setUrl(session.url);
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(null);
    }
  };

  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link copiado');
    } catch {
      toast.info('Copia el link manualmente');
    }
  };

  const p = providers.data;
  return (
    <Modal open onClose={onClose} size="sm" title="Link de pago en línea">
      <p className="text-sm text-slate-300">
        {payment.athleteName} · {payment.concept}
      </p>
      <p className="mt-1 text-2xl font-semibold text-white">{fmtMoney(payment.amount, payment.currency)}</p>
      {url ? (
        <div className="mt-4 space-y-3">
          <Input readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Link de pago" />
          <div className="flex gap-2">
            <Button className="flex-1" onClick={copy}>
              Copiar link
            </Button>
            <a
              className="inline-flex h-10 flex-1 items-center justify-center rounded-xl border border-white/10 bg-ink-800 px-4 text-sm text-slate-100 transition hover:border-white/20 hover:bg-ink-700"
              href={`https://wa.me/?text=${encodeURIComponent(`Hola ${payment.athleteName.split(' ')[0]}, aquí puedes pagar "${payment.concept}" de Vittoria CrossFit: ${url}`)}`}
              target="_blank"
              rel="noreferrer"
            >
              Enviar por WhatsApp
            </a>
          </div>
          <p className="text-[11px] text-slate-500">Al completarse el pago, el cobro se marca como pagado automáticamente.</p>
        </div>
      ) : (
        <div className="mt-4 space-y-2">
          {providers.isLoading && <p className="text-sm text-slate-400">Cargando pasarelas…</p>}
          {p?.mercadoPago && (
            <Button className="w-full" variant="secondary" loading={busy === 'mercadopago'} onClick={() => generate('mercadopago')}>
              Generar link de Mercado Pago
            </Button>
          )}
          {p?.stripe && (
            <Button className="w-full" variant="secondary" loading={busy === 'stripe'} onClick={() => generate('stripe')}>
              Generar link de Stripe
            </Button>
          )}
          {p && !p.stripe && !p.mercadoPago && <p className="text-sm text-slate-400">No hay pasarelas configuradas. Agrega las llaves de Stripe o Mercado Pago en la configuración del servidor.</p>}
        </div>
      )}
    </Modal>
  );
}

function PaymentsContent() {
  const user = useUser();
  if (user.role === 'Athlete') return <AthletePayments />;
  if (user.role === 'Admin') return <AdminPaymentsContent />;
  return (
    <Card>
      <EmptyState title="Sección exclusiva de administración." />
    </Card>
  );
}

export default function PaymentsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <PaymentsContent />
    </Suspense>
  );
}
