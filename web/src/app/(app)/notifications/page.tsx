'use client';

import { Bell, CheckCheck, ChevronRight, Megaphone, Send } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useToast } from '@/components/toast';
import { Button, Card, CardHeader, EmptyState, ErrorBox, Field, Input, Loading, Modal, PageHeader, Select, Tabs, Textarea, cn } from '@/components/ui';
import { post, useApi } from '@/lib/api';
import { useUser } from '@/lib/auth';
import { fmtDateTime, timeAgo } from '@/lib/format';
import type { NotificationItem, NotificationList, Role } from '@/lib/types';

const rolePlural: Record<Role, string> = { Athlete: 'Atletas', Coach: 'Coaches', Nutritionist: 'Nutriólogas', Admin: 'Administradores' };

const typeLabel: Record<string, string> = {
  Broadcast: 'Aviso del box',
  Payment: 'Pago',
  Membership: 'Membresía',
  Reservation: 'Reservación',
  PR: 'PR',
  Alert: 'Alerta',
  Nutrition: 'Nutrición',
  Test: 'Prueba física',
};

/** Solo se navega a rutas internas (los enlaces vienen del servidor, pero igual se validan). */
const internalLink = (link?: string | null) => (link && link.startsWith('/') && !link.startsWith('//') ? link : null);

function NotificationRow({ n, onRead }: { n: NotificationItem; onRead: (n: NotificationItem) => void }) {
  const href = internalLink(n.link);
  const content = (
    <>
      <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.isRead ? 'bg-transparent' : 'bg-brand')} aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2">
          <p className={cn('text-sm', n.isRead ? 'text-slate-300' : 'font-semibold text-white')}>{n.title}</p>
          <span className="text-[11px] text-slate-500">{typeLabel[n.type] ?? n.type}</span>
        </div>
        <p className="mt-0.5 whitespace-pre-line text-sm text-slate-400">{n.body}</p>
        <p className="mt-1 text-[11px] text-slate-500" title={fmtDateTime(n.createdAt)}>
          {timeAgo(n.createdAt)}
        </p>
      </div>
      {href && <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-500" aria-hidden />}
      {!n.isRead && <span className="sr-only">No leída</span>}
    </>
  );
  const cls = 'flex w-full items-start gap-3 px-4 py-3.5 text-left transition hover:bg-white/[0.02] sm:px-5';
  return (
    <li>
      {href ? (
        <Link href={href} className={cls} onClick={() => onRead(n)}>
          {content}
        </Link>
      ) : (
        <button type="button" className={cls} onClick={() => onRead(n)}>
          {content}
        </button>
      )}
    </li>
  );
}

function BroadcastModal({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [role, setRole] = useState<Role | ''>('Athlete');
  const [link, setLink] = useState('');
  const [sending, setSending] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const target = role ? `los ${rolePlural[role].toLowerCase()}` : 'todos los usuarios';
    if (!window.confirm(`¿Enviar este aviso a ${target}? También llega como notificación push a la app.`)) return;
    setSending(true);
    try {
      const res = await post<{ sent: number }>('/api/notifications/broadcast', {
        title: title.trim(),
        body: body.trim(),
        role: role || null,
        link: internalLink(link.trim()),
      });
      toast.success('Aviso enviado', `${res.sent} destinatarios.`);
      onClose();
    } catch (err) {
      toast.error(err);
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Enviar aviso general"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="broadcast-form" loading={sending} icon={<Send className="h-4 w-4" />}>
            Enviar
          </Button>
        </>
      }
    >
      <form id="broadcast-form" onSubmit={submit} className="space-y-4">
        <Field label="Destinatarios">
          <Select
            value={role}
            onChange={(e) => setRole(e.target.value as Role | '')}
            placeholder="Todos los usuarios"
            options={(['Athlete', 'Coach', 'Nutritionist', 'Admin'] as Role[]).map((r) => ({ value: r, label: rolePlural[r] }))}
          />
        </Field>
        <Field label="Título">
          <Input required maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ej. Mañana no hay clase de 6:00 am" />
        </Field>
        <Field label="Mensaje">
          <Textarea required rows={4} maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} />
        </Field>
        <Field label="Enlace (opcional)" hint="Ruta interna del sistema, p. ej. /classes o /memberships">
          <Input maxLength={300} value={link} onChange={(e) => setLink(e.target.value)} placeholder="/classes" />
        </Field>
      </form>
    </Modal>
  );
}

export default function NotificationsPage() {
  const user = useUser();
  const toast = useToast();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [broadcast, setBroadcast] = useState(false);
  const { data, error, isLoading, mutate } = useApi<NotificationList>(`/api/notifications?take=200${filter === 'unread' ? '&unreadOnly=true' : ''}`, { keepPreviousData: true });

  const markRead = async (n: NotificationItem) => {
    if (n.isRead) return;
    try {
      await post(`/api/notifications/${n.id}/read`);
      void mutate();
    } catch {
      /* no bloquea la navegación */
    }
  };

  const readAll = async () => {
    try {
      await post('/api/notifications/read-all');
      void mutate();
    } catch (err) {
      toast.error(err);
    }
  };

  const items = data?.items ?? [];
  return (
    <div className="space-y-5">
      <PageHeader
        title="Notificaciones"
        subtitle="Reservaciones, pagos, PRs, alertas y avisos del box."
        actions={
          <>
            <Button variant="secondary" icon={<CheckCheck className="h-4 w-4" />} onClick={readAll} disabled={!data || data.unread === 0}>
              Marcar todas como leídas
            </Button>
            {user.role === 'Admin' && (
              <Button icon={<Megaphone className="h-4 w-4" />} onClick={() => setBroadcast(true)}>
                Enviar aviso
              </Button>
            )}
          </>
        }
      />
      <Card>
        <CardHeader
          title={data ? `${data.unread} sin leer` : 'Bandeja'}
          icon={<Bell className="h-4 w-4" />}
          action={
            <Tabs
              value={filter}
              onChange={setFilter}
              tabs={[
                { id: 'all', label: 'Todas' },
                { id: 'unread', label: 'Sin leer' },
              ]}
            />
          }
        />
        {isLoading && !data ? (
          <Loading />
        ) : error ? (
          <div className="p-5">
            <ErrorBox error={error} retry={() => mutate()} />
          </div>
        ) : items.length === 0 ? (
          <EmptyState icon={<Bell className="h-6 w-6" />} title={filter === 'unread' ? 'No tienes notificaciones sin leer.' : 'Aún no tienes notificaciones.'} />
        ) : (
          <ul className="mt-3 divide-y divide-white/[0.04] border-t border-white/[0.04]">
            {items.map((n) => (
              <NotificationRow key={n.id} n={n} onRead={markRead} />
            ))}
          </ul>
        )}
      </Card>
      {broadcast && <BroadcastModal onClose={() => setBroadcast(false)} />}
    </div>
  );
}
