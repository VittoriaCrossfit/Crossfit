'use client';

import { Apple, BadgeDollarSign, Check, Pencil, Plus, Search, Trash2, XCircle } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { AthletePicker } from '@/components/athlete-picker';
import { CheckoutModal } from '@/components/payments';
import { useToast } from '@/components/toast';
import { Badge, Button, Card, CardHeader, Checkbox, EmptyState, ErrorBox, Field, Input, Loading, Meter, Modal, PageHeader, Pagination, Select, TableWrap, Tabs, Textarea, cn, type Tone } from '@/components/ui';
import { api, del, post, qs, useApi } from '@/lib/api';
import { useUser } from '@/lib/auth';
import { fmtDate, fmtMoney, todayIso } from '@/lib/format';
import { useDebounced } from '@/lib/hooks';
import { enumOptions, membershipStatusLabel, paymentMethodLabel, periodLabel } from '@/lib/labels';
import type { CheckoutSession, Membership, MembershipBrief, MembershipPeriod, MembershipStatus, Paged, PaymentMethod, Plan } from '@/lib/types';
import { numOrNull } from '@/lib/validation';

const statusTone: Record<MembershipStatus, Tone> = { Active: 'good', Expired: 'neutral', Cancelled: 'critical', PendingPayment: 'warning' };

// ---------------------------------------------------------------- Tarjeta de plan
function PlanCard({ plan, action, highlight }: { plan: Plan; action?: ReactNode; highlight?: boolean }) {
  return (
    <div className={cn('card flex flex-col p-5', highlight && 'ring-1 ring-brand/60', !plan.isActive && 'opacity-60')}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand">{periodLabel[plan.period]}</p>
          <h3 className="mt-1 font-display text-xl font-semibold uppercase tracking-wide text-white">{plan.name}</h3>
        </div>
        {plan.includesNutrition && (
          <Badge tone="brand" icon={<Apple className="h-3 w-3" />}>
            Nutrición
          </Badge>
        )}
      </div>
      <p className="mt-3 text-3xl font-semibold text-white">
        {fmtMoney(plan.price, plan.currency)}
        <span className="ml-1 text-sm font-normal text-slate-400">/ {plan.durationMonths === 1 ? 'mes' : `${plan.durationMonths} meses`}</span>
      </p>
      {plan.durationMonths > 1 && <p className="text-xs text-slate-400">Equivale a {fmtMoney(plan.monthlyEquivalent, plan.currency)} al mes</p>}
      {plan.description && <p className="mt-3 text-sm text-slate-300">{plan.description}</p>}
      {plan.benefits.length > 0 && (
        <ul className="mt-3 flex-1 space-y-1.5">
          {plan.benefits.map((b) => (
            <li key={b} className="flex gap-2 text-sm text-slate-300">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden /> {b}
            </li>
          ))}
        </ul>
      )}
      {!plan.isActive && <p className="mt-2 text-xs text-slate-500">Plan inactivo</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

// ---------------------------------------------------------------- Atleta
function AthleteMemberships() {
  const current = useApi<MembershipBrief | undefined>('/api/memberships/current');
  const plans = useApi<Plan[]>('/api/plans');
  const history = useApi<Paged<Membership>>('/api/memberships?pageSize=50');
  const [buying, setBuying] = useState<Plan | null>(null);

  const c = current.data;
  return (
    <div className="space-y-6">
      <PageHeader title="Mi membresía" subtitle="Consulta tu plan, renueva o cambia de plan y paga en línea." />

      <Card className="card-pad">
        {current.isLoading ? (
          <Loading />
        ) : c ? (
          <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-2xl font-semibold uppercase tracking-wide text-white">{c.plan}</h2>
                <Badge tone={statusTone[c.status]}>{membershipStatusLabel[c.status]}</Badge>
                {c.includesNutrition && (
                  <Badge tone="brand" icon={<Apple className="h-3 w-3" />}>
                    Incluye nutrición
                  </Badge>
                )}
              </div>
              <p className="mt-1 text-sm text-slate-400">
                Del {fmtDate(c.startDate)} al {fmtDate(c.endDate)}
              </p>
              <div className="mt-3 max-w-md">
                <Meter value={c.daysLeft} max={30} tone={c.daysLeft <= 7 ? 'warning' : 'brand'} label="Días restantes" />
                <p className="mt-1 text-xs text-slate-400">{c.daysLeft} días restantes</p>
              </div>
            </div>
            {c.daysLeft <= 7 && <Badge tone="warning">Renueva pronto para no perder tus clases</Badge>}
          </div>
        ) : (
          <EmptyState icon={<BadgeDollarSign className="h-6 w-6" />} title="No tienes una membresía activa." text="Elige un plan y págalo en línea o en recepción." />
        )}
      </Card>

      <div>
        <h2 className="mb-3 font-display text-lg font-semibold uppercase tracking-wide text-white">Planes</h2>
        {plans.isLoading ? (
          <Loading />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {(plans.data ?? []).map((p) => (
              <PlanCard
                key={p.id}
                plan={p}
                highlight={c?.plan === p.name}
                action={
                  <Button className="w-full" onClick={() => setBuying(p)}>
                    {c ? 'Renovar / cambiar a este plan' : 'Contratar'}
                  </Button>
                }
              />
            ))}
          </div>
        )}
      </div>

      <Card>
        <CardHeader title="Historial de membresías" />
        {(history.data?.items ?? []).length === 0 ? (
          <EmptyState title="Sin historial" />
        ) : (
          <TableWrap>
            <table className="table-base mt-2">
              <thead>
                <tr>
                  <th>Plan</th>
                  <th>Inicio</th>
                  <th>Fin</th>
                  <th className="text-right">Precio</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {(history.data?.items ?? []).map((m) => (
                  <tr key={m.id}>
                    <td className="font-medium">{m.planName}</td>
                    <td className="num">{fmtDate(m.startDate)}</td>
                    <td className="num">{fmtDate(m.endDate)}</td>
                    <td className="num text-right">{fmtMoney(m.price)}</td>
                    <td>
                      <Badge tone={statusTone[m.status]}>{membershipStatusLabel[m.status]}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Card>

      {buying && (
        <CheckoutModal
          open
          onClose={() => setBuying(null)}
          title={`Plan ${buying.name} · ${periodLabel[buying.period].toLowerCase()}`}
          amount={buying.price}
          currency={buying.currency}
          start={async (provider) => {
            const res = await api<{ paymentId: string; checkout: CheckoutSession }>('/api/payments/purchase', { method: 'POST', body: { planId: buying.id, provider } });
            return res.checkout;
          }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Administrador
function AdminMemberships() {
  const [tab, setTab] = useState<'memberships' | 'plans'>('memberships');
  return (
    <div className="space-y-5">
      <PageHeader title="Membresías" subtitle="Planes mensual, trimestral y anual; altas, renovaciones y cancelaciones." />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'memberships', label: 'Membresías' },
          { id: 'plans', label: 'Planes' },
        ]}
      />
      {tab === 'memberships' ? <MembershipsTable /> : <PlansAdmin />}
    </div>
  );
}

function MembershipsTable() {
  const toast = useToast();
  const [status, setStatus] = useState<MembershipStatus | ''>('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const term = useDebounced(search.trim());
  const { data, error, isLoading, mutate } = useApi<Paged<Membership>>(`/api/memberships${qs({ status, search: term, page })}`, { keepPreviousData: true });
  const [createOpen, setCreateOpen] = useState(false);

  const cancel = async (m: Membership) => {
    if (!window.confirm(`¿Cancelar la membresía ${m.planName} de ${m.athleteName}? Sus pagos pendientes también se cancelan.`)) return;
    try {
      await post(`/api/memberships/${m.id}/cancel`);
      toast.success('Membresía cancelada');
      void mutate();
    } catch (err) {
      toast.error(err);
    }
  };

  return (
    <Card>
      <div className="flex flex-col gap-3 p-4 sm:p-5 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar atleta"
            className="pl-9"
          />
        </div>
        <Select
          className="md:w-52"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as MembershipStatus | '');
            setPage(1);
          }}
          placeholder="Todos los estados"
          options={enumOptions(membershipStatusLabel)}
        />
        <Button icon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
          Nueva membresía
        </Button>
      </div>
      {isLoading && !data ? (
        <Loading />
      ) : error ? (
        <div className="px-5 pb-5">
          <ErrorBox error={error} retry={() => mutate()} />
        </div>
      ) : (data?.items ?? []).length === 0 ? (
        <EmptyState title="Sin membresías" />
      ) : (
        <>
          <TableWrap>
            <table className="table-base">
              <thead>
                <tr>
                  <th>Atleta</th>
                  <th>Plan</th>
                  <th>Inicio</th>
                  <th>Fin</th>
                  <th className="text-right">Días</th>
                  <th className="text-right">Precio</th>
                  <th>Estado</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {(data?.items ?? []).map((m) => (
                  <tr key={m.id}>
                    <td className="font-medium text-slate-100">{m.athleteName}</td>
                    <td>
                      {m.planName}
                      {m.includesNutrition && <Apple className="ml-1 inline h-3.5 w-3.5 text-brand" aria-label="Incluye nutrición" />}
                    </td>
                    <td className="num text-xs">{fmtDate(m.startDate)}</td>
                    <td className="num text-xs">{fmtDate(m.endDate)}</td>
                    <td className={cn('num text-right', m.status === 'Active' && m.daysLeft <= 7 && 'font-semibold text-status-warning')}>{m.status === 'Active' ? m.daysLeft : '—'}</td>
                    <td className="num text-right">{fmtMoney(m.price)}</td>
                    <td>
                      <Badge tone={statusTone[m.status]}>{membershipStatusLabel[m.status]}</Badge>
                    </td>
                    <td className="text-right">
                      {(m.status === 'Active' || m.status === 'PendingPayment') && (
                        <button type="button" onClick={() => cancel(m)} className="rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-red-300" aria-label="Cancelar membresía" title="Cancelar">
                          <XCircle className="h-4 w-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          <Pagination page={data?.page ?? 1} pageSize={data?.pageSize ?? 25} total={data?.total ?? 0} onChange={setPage} />
        </>
      )}
      {createOpen && (
        <CreateMembershipModal
          onClose={() => setCreateOpen(false)}
          onCreated={() => {
            setCreateOpen(false);
            void mutate();
          }}
        />
      )}
    </Card>
  );
}

function CreateMembershipModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const toast = useToast();
  const plans = useApi<Plan[]>('/api/plans');
  const [athleteId, setAthleteId] = useState<string | null>(null);
  const [planId, setPlanId] = useState('');
  const [start, setStart] = useState(todayIso());
  const [method, setMethod] = useState<PaymentMethod>('Cash');
  const [markAsPaid, setMarkAsPaid] = useState(true);
  const [reference, setReference] = useState('');
  const [saving, setSaving] = useState(false);
  const plan = (plans.data ?? []).find((p) => p.id === planId);
  const online = method === 'Stripe' || method === 'MercadoPago';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!athleteId || !planId) return;
    setSaving(true);
    try {
      await api('/api/memberships', {
        method: 'POST',
        body: { athleteId, planId, startDate: start, method, markAsPaid: online ? false : markAsPaid, reference: reference.trim() || null },
      });
      toast.success('Membresía registrada', markAsPaid && !online ? 'Pago registrado como cobrado.' : 'Pago pendiente generado.');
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
      title="Nueva membresía / renovación"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="membership-form" loading={saving} disabled={!athleteId || !planId}>
            Registrar
          </Button>
        </>
      }
    >
      <form id="membership-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Atleta" className="sm:col-span-2">
          <AthletePicker value={athleteId} onChange={(id) => setAthleteId(id)} />
        </Field>
        <Field label="Plan" className="sm:col-span-2">
          <Select
            required
            value={planId}
            onChange={(e) => setPlanId(e.target.value)}
            placeholder="Selecciona un plan"
            options={(plans.data ?? []).map((p) => ({ value: p.id, label: `${p.name} · ${fmtMoney(p.price, p.currency)}` }))}
          />
        </Field>
        <Field label="Inicio" hint="Si tiene una vigente, la nueva inicia al terminar la actual">
          <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field label="Método de pago">
          <Select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} options={enumOptions(paymentMethodLabel)} />
        </Field>
        <Field label="Referencia" className="sm:col-span-2" hint="Folio de transferencia, últimos 4 dígitos, etc.">
          <Input maxLength={120} value={reference} onChange={(e) => setReference(e.target.value)} />
        </Field>
        <div className="sm:col-span-2">
          {online ? (
            <p className="text-xs text-slate-400">Se generará un pago pendiente que el atleta puede pagar en línea desde su cuenta.</p>
          ) : (
            <Checkbox label={`Cobrado ahora${plan ? ` (${fmtMoney(plan.price, plan.currency)})` : ''}`} checked={markAsPaid} onChange={setMarkAsPaid} />
          )}
        </div>
      </form>
    </Modal>
  );
}

function PlansAdmin() {
  const toast = useToast();
  const { data, isLoading, mutate } = useApi<Plan[]>('/api/plans?all=true');
  const [editing, setEditing] = useState<Plan | null>(null);
  const [open, setOpen] = useState(false);

  const remove = async (p: Plan) => {
    if (!window.confirm(`¿Eliminar el plan ${p.name}? Si ya tiene membresías solo se desactiva.`)) return;
    try {
      await del(`/api/plans/${p.id}`);
      toast.success('Plan eliminado o desactivado');
      void mutate();
    } catch (err) {
      toast.error(err);
    }
  };

  if (isLoading) return <Loading />;
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button
          icon={<Plus className="h-4 w-4" />}
          onClick={() => {
            setEditing(null);
            setOpen(true);
          }}
        >
          Nuevo plan
        </Button>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(data ?? []).map((p) => (
          <PlanCard
            key={p.id}
            plan={p}
            action={
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Pencil className="h-3.5 w-3.5" />}
                  onClick={() => {
                    setEditing(p);
                    setOpen(true);
                  }}
                >
                  Editar
                </Button>
                <Button variant="ghost" size="sm" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => remove(p)}>
                  Eliminar
                </Button>
              </div>
            }
          />
        ))}
      </div>
      {open && (
        <PlanModal
          plan={editing}
          onClose={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            void mutate();
          }}
        />
      )}
    </div>
  );
}

function PlanModal({ plan, onClose, onSaved }: { plan: Plan | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(plan?.name ?? '');
  const [period, setPeriod] = useState<MembershipPeriod>(plan?.period ?? 'Monthly');
  const [months, setMonths] = useState(String(plan?.durationMonths ?? 1));
  const [price, setPrice] = useState(plan ? String(plan.price) : '');
  const [nutrition, setNutrition] = useState(plan?.includesNutrition ?? false);
  const [description, setDescription] = useState(plan?.description ?? '');
  const [benefits, setBenefits] = useState((plan?.benefits ?? []).join('\n'));
  const [isActive, setIsActive] = useState(plan?.isActive ?? true);
  const [sortOrder, setSortOrder] = useState(String(plan?.sortOrder ?? 0));
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const body = {
      name: name.trim(),
      period,
      durationMonths: Number(months),
      price: numOrNull(price) ?? 0,
      currency: plan?.currency ?? 'MXN',
      includesNutrition: nutrition,
      description: description.trim() || null,
      benefits: benefits
        .split('\n')
        .map((b) => b.trim())
        .filter(Boolean),
      isActive,
      sortOrder: Number(sortOrder) || 0,
    };
    try {
      if (plan) await api(`/api/plans/${plan.id}`, { method: 'PUT', body });
      else await api('/api/plans', { method: 'POST', body });
      toast.success('Plan guardado');
      onSaved();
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
      title={plan ? `Editar plan ${plan.name}` : 'Nuevo plan'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="plan-form" loading={saving}>
            Guardar
          </Button>
        </>
      }
    >
      <form id="plan-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre" className="sm:col-span-2">
          <Input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Periodo">
          <Select
            value={period}
            onChange={(e) => {
              const v = e.target.value as MembershipPeriod;
              setPeriod(v);
              setMonths(v === 'Monthly' ? '1' : v === 'Quarterly' ? '3' : '12');
            }}
            options={enumOptions(periodLabel)}
          />
        </Field>
        <Field label="Duración (meses)">
          <Input type="number" min={1} max={36} required value={months} onChange={(e) => setMonths(e.target.value)} />
        </Field>
        <Field label="Precio (MXN)">
          <Input type="number" min={0} step={1} required value={price} onChange={(e) => setPrice(e.target.value)} />
        </Field>
        <Field label="Orden">
          <Input type="number" min={0} value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
        </Field>
        <Field label="Descripción" className="sm:col-span-2">
          <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field label="Beneficios (uno por línea)" className="sm:col-span-2">
          <Textarea rows={4} value={benefits} onChange={(e) => setBenefits(e.target.value)} placeholder={'Clases ilimitadas\nApp con seguimiento de PRs'} />
        </Field>
        <Checkbox label="Incluye seguimiento nutricional" checked={nutrition} onChange={setNutrition} />
        <Checkbox label="Plan activo (visible para contratar)" checked={isActive} onChange={setIsActive} />
      </form>
    </Modal>
  );
}

export default function MembershipsPage() {
  const user = useUser();
  if (user.role === 'Athlete') return <AthleteMemberships />;
  if (user.role === 'Admin') return <AdminMemberships />;
  return (
    <Card>
      <EmptyState title="Sección exclusiva de administración y atletas." />
    </Card>
  );
}
