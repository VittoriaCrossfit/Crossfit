'use client';

import { AlertTriangle, CheckCircle2, Clock, CreditCard, XCircle } from 'lucide-react';
import { useState } from 'react';
import { useToast } from './toast';
import { Badge, Button, Modal } from './ui';
import { api, useApi } from '@/lib/api';
import { fmtMoney } from '@/lib/format';
import { paymentStatusLabel } from '@/lib/labels';
import type { CheckoutSession, PaymentStatus, Providers } from '@/lib/types';

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const map = {
    Paid: { tone: 'good', icon: <CheckCircle2 className="h-3 w-3" /> },
    Pending: { tone: 'warning', icon: <Clock className="h-3 w-3" /> },
    Overdue: { tone: 'critical', icon: <AlertTriangle className="h-3 w-3" /> },
    Cancelled: { tone: 'neutral', icon: <XCircle className="h-3 w-3" /> },
  } as const;
  const m = map[status];
  return (
    <Badge tone={m.tone} icon={m.icon}>
      {paymentStatusLabel[status]}
    </Badge>
  );
}

/**
 * Elegir pasarela (Stripe / Mercado Pago) y redirigir al checkout.
 * `start` crea la sesión de pago en la API y devuelve la URL de la pasarela.
 */
export function CheckoutModal({
  open,
  onClose,
  title,
  amount,
  currency = 'MXN',
  start,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  amount: number;
  currency?: string;
  start: (provider: 'stripe' | 'mercadopago') => Promise<CheckoutSession>;
}) {
  const toast = useToast();
  const providers = useApi<Providers>(open ? '/api/payments/providers' : null);
  const [busy, setBusy] = useState<string | null>(null);

  const go = async (provider: 'stripe' | 'mercadopago') => {
    setBusy(provider);
    try {
      const session = await start(provider);
      window.location.href = session.url;
    } catch (err) {
      toast.error(err);
      setBusy(null);
    }
  };

  const p = providers.data;
  const none = p && !p.stripe && !p.mercadoPago;

  return (
    <Modal open={open} onClose={onClose} title="Pagar en línea" size="sm">
      <p className="text-sm text-slate-300">{title}</p>
      <p className="mt-1 text-3xl font-semibold text-white">{fmtMoney(amount, currency)}</p>
      <div className="mt-5 space-y-2">
        {providers.isLoading && <p className="text-sm text-slate-400">Cargando métodos de pago…</p>}
        {p?.mercadoPago && (
          <Button className="w-full !bg-[#00b1ea] !text-white hover:!bg-[#009ee3]" size="lg" loading={busy === 'mercadopago'} onClick={() => go('mercadopago')}>
            Pagar con Mercado Pago
          </Button>
        )}
        {p?.stripe && (
          <Button className="w-full !bg-[#635bff] !text-white hover:!bg-[#5249f0]" size="lg" icon={<CreditCard className="h-4 w-4" />} loading={busy === 'stripe'} onClick={() => go('stripe')}>
            Pagar con tarjeta (Stripe)
          </Button>
        )}
        {none && (
          <p className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm text-slate-300">
            El pago en línea no está habilitado. Puedes pagar en recepción en efectivo, transferencia o tarjeta.
          </p>
        )}
      </div>
      <p className="mt-4 text-[11px] text-slate-500">Serás redirigido a la página segura de la pasarela. Tu membresía se activa automáticamente al confirmarse el pago.</p>
    </Modal>
  );
}

export const startPaymentCheckout = (paymentId: string) => (provider: 'stripe' | 'mercadopago') =>
  api<CheckoutSession>(`/api/payments/${paymentId}/checkout`, { method: 'POST', body: { provider } });
