'use client';

import {
  Activity,
  Apple,
  BadgeDollarSign,
  Bell,
  BrainCircuit,
  CalendarDays,
  ChevronDown,
  ClipboardCheck,
  CreditCard,
  Dumbbell,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  ScanLine,
  Settings,
  ShieldAlert,
  Sparkles,
  Trophy,
  UserCog,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { post, useApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDateLong, timeAgo, todayIso } from '@/lib/format';
import { roleLabel } from '@/lib/labels';
import type { NotificationList, Role } from '@/lib/types';
import { Logo } from './brand';
import { PromoBanner } from './promo';
import { Avatar, EmptyState, Loading, cn } from './ui';

// ---------------------------------------------------------------- Navegación por rol
interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}
interface NavGroup {
  title: string;
  items: NavItem[];
}

function navFor(role: Role): NavGroup[] {
  const dashboard: NavItem = { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard };
  const alerts: NavItem = { href: '/alerts', label: 'Alertas IA', icon: ShieldAlert };
  const athletes: NavItem = { href: '/athletes', label: 'Atletas', icon: Users };
  const attendance: NavItem = { href: '/attendance', label: 'Asistencia', icon: ClipboardCheck };
  const kiosk: NavItem = { href: '/kiosk', label: 'Kiosco check-in', icon: ScanLine };
  const classes: NavItem = { href: '/classes', label: 'Clases', icon: CalendarDays };
  const wods: NavItem = { href: '/wods', label: 'WODs', icon: Dumbbell };
  const generator: NavItem = { href: '/ai/wod-generator', label: 'Generador de WOD (IA)', icon: Sparkles };
  const prs: NavItem = { href: '/prs', label: 'PRs', icon: Trophy };
  const tests: NavItem = { href: '/tests', label: 'Pruebas físicas', icon: HeartPulse };
  const nutrition: NavItem = { href: '/nutrition', label: 'Nutrición', icon: Apple };

  switch (role) {
    case 'Admin':
      return [
        { title: 'General', items: [dashboard, alerts] },
        { title: 'Atletas', items: [athletes, attendance, kiosk, classes] },
        { title: 'Entrenamiento', items: [wods, generator, prs, tests] },
        { title: 'Salud', items: [nutrition] },
        {
          title: 'Negocio',
          items: [
            { href: '/memberships', label: 'Membresías', icon: BadgeDollarSign },
            { href: '/payments', label: 'Pagos', icon: CreditCard },
          ],
        },
        {
          title: 'Sistema',
          items: [
            { href: '/users', label: 'Usuarios y roles', icon: UserCog },
            { href: '/settings', label: 'Configuración', icon: Settings },
          ],
        },
      ];
    case 'Coach':
      return [
        { title: 'General', items: [dashboard, alerts] },
        { title: 'Atletas', items: [athletes, attendance, kiosk, classes] },
        { title: 'Entrenamiento', items: [wods, generator, prs, tests] },
      ];
    case 'Nutritionist':
      return [
        { title: 'General', items: [dashboard, alerts] },
        { title: 'Atletas', items: [athletes, classes] },
        { title: 'Nutrición', items: [{ href: '/nutrition', label: 'Evaluaciones y dietas', icon: Apple }] },
      ];
    default:
      return [
        {
          title: 'Mi box',
          items: [
            { href: '/dashboard', label: 'Inicio', icon: LayoutDashboard },
            { href: '/wods', label: 'WOD del día', icon: Dumbbell },
            { href: '/classes', label: 'Reservar clase', icon: CalendarDays },
            { href: '/attendance', label: 'Mi QR y asistencia', icon: QrCode },
          ],
        },
        {
          title: 'Mi progreso',
          items: [
            { href: '/prs', label: 'Mis PRs', icon: Trophy },
            { href: '/tests', label: 'Pruebas físicas', icon: HeartPulse },
            { href: '/nutrition', label: 'Evolución física', icon: Activity },
            { href: '/alerts', label: 'Logros e insights', icon: BrainCircuit },
          ],
        },
        {
          title: 'Mi cuenta',
          items: [
            { href: '/memberships', label: 'Membresía', icon: BadgeDollarSign },
            { href: '/payments', label: 'Mis pagos', icon: CreditCard },
            { href: '/profile', label: 'Mi perfil', icon: UserRound },
          ],
        },
      ];
  }
}

function isActive(pathname: string, href: string): boolean {
  if (href === '/dashboard') return pathname === '/dashboard';
  return pathname === href || pathname.startsWith(`${href}/`);
}

// ---------------------------------------------------------------- Shell
export function AppShell({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (ready && !user) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [ready, user, router, pathname]);

  useEffect(() => setMobileOpen(false), [pathname]);

  if (!ready || !user) return <Loading className="min-h-screen" text="Verificando sesión…" />;

  const groups = navFor(user.role);

  const sidebar = (
    <nav className="flex h-full flex-col gap-4 overflow-y-auto px-3 pb-4 pt-5">
      <Link href="/dashboard" className="px-2">
        <Logo />
      </Link>
      <div className="flex-1 space-y-5">
        {groups.map((g) => (
          <div key={g.title}>
            <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">{g.title}</p>
            <ul className="space-y-0.5">
              {g.items.map((item) => {
                const active = isActive(pathname, item.href);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={cn(
                        'group flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition',
                        active ? 'bg-brand text-[#0b0b0b] font-semibold shadow-[0_6px_20px_-8px_rgba(255,194,26,0.6)]' : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-100',
                      )}
                    >
                      <Icon className={cn('h-[18px] w-[18px] shrink-0', active ? 'text-[#0b0b0b]' : 'text-slate-500 group-hover:text-brand')} aria-hidden />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <PromoBanner variant="side" />
    </nav>
  );

  return (
    <div className="min-h-screen bg-ink-950">
      {/* Menú lateral fijo (escritorio) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-white/[0.06] bg-ink-900 lg:block">{sidebar}</aside>

      {/* Menú lateral móvil */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/70" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-white/[0.06] bg-ink-900">
            <button type="button" onClick={() => setMobileOpen(false)} className="absolute right-3 top-4 rounded-lg p-2 text-slate-400 hover:bg-white/5" aria-label="Cerrar menú">
              <X className="h-5 w-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="app-content lg:pl-64">
        <header className="no-print sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-white/[0.06] bg-ink-950/85 px-4 backdrop-blur sm:px-6">
          <button type="button" onClick={() => setMobileOpen(true)} className="rounded-lg p-2 text-slate-300 hover:bg-white/5 lg:hidden" aria-label="Abrir menú">
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-300">{fmtDateLong(todayIso())}</p>
            <p className="hidden text-xs text-slate-500 sm:block">{roleLabel[user.role]} · Vittoria CrossFit</p>
          </div>
          <NotificationsBell />
          <UserMenu />
        </header>
        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:py-8">{children}</main>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Restricción por rol dentro de una página
export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user } = useAuth();
  if (!user) return null;
  if (!roles.includes(user.role)) {
    return (
      <div className="card">
        <EmptyState icon={<ShieldAlert className="h-6 w-6" />} title="No tienes acceso a esta sección" text="Si crees que es un error, pide al administrador que revise tu rol." />
      </div>
    );
  }
  return <>{children}</>;
}

// ---------------------------------------------------------------- Menús desplegables
function useClickOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, close]);
  return ref;
}

function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const ref = useClickOutside(open, () => setOpen(false));
  const { data, mutate } = useApi<NotificationList>('/api/notifications?take=8', { refreshInterval: 60_000 });
  const unread = data?.unread ?? 0;

  const openItem = async (id: string, isRead: boolean, link?: string | null) => {
    if (!isRead) {
      await post(`/api/notifications/${id}/read`).catch(() => undefined);
      void mutate();
    }
    setOpen(false);
    if (link) router.push(link);
  };

  const readAll = async () => {
    await post('/api/notifications/read-all').catch(() => undefined);
    void mutate();
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-300 transition hover:bg-white/5 hover:text-white"
        aria-label={unread > 0 ? `Notificaciones: ${unread} sin leer` : 'Notificaciones'}
      >
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-bold text-[#0b0b0b]">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-[min(92vw,360px)] overflow-hidden rounded-2xl border border-white/10 bg-ink-850 shadow-card">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
            <p className="text-sm font-semibold text-white">Notificaciones</p>
            {unread > 0 && (
              <button type="button" onClick={readAll} className="text-xs font-medium text-brand hover:underline">
                Marcar todas como leídas
              </button>
            )}
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {(data?.items ?? []).length === 0 && <li className="px-4 py-8 text-center text-xs text-slate-500">No tienes notificaciones.</li>}
            {(data?.items ?? []).map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => openItem(n.id, n.isRead, n.link)}
                  className={cn('flex w-full gap-3 px-4 py-3 text-left transition hover:bg-white/[0.03]', !n.isRead && 'bg-brand/[0.04]')}
                >
                  <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.isRead ? 'bg-transparent' : 'bg-brand')} aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-slate-100">{n.title}</span>
                    <span className="mt-0.5 line-clamp-2 block text-xs text-slate-400">{n.body}</span>
                    <span className="mt-1 block text-[11px] text-slate-500">{timeAgo(n.createdAt)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <Link href="/notifications" onClick={() => setOpen(false)} className="block border-t border-white/[0.06] px-4 py-2.5 text-center text-xs font-medium text-slate-300 hover:bg-white/[0.03]">
            Ver todas
          </Link>
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(open, () => setOpen(false));
  if (!user) return null;

  const signOut = async () => {
    setOpen(false);
    await logout();
    router.replace('/login');
  };

  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex items-center gap-2 rounded-xl py-1 pl-1 pr-2 transition hover:bg-white/5">
        <Avatar name={user.fullName} url={user.avatarUrl} size={34} />
        <span className="hidden text-left md:block">
          <span className="block max-w-[160px] truncate text-sm font-medium text-slate-100">{user.fullName}</span>
          <span className="block text-[11px] text-slate-500">{roleLabel[user.role]}</span>
        </span>
        <ChevronDown className="hidden h-4 w-4 text-slate-500 md:block" aria-hidden />
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-56 overflow-hidden rounded-2xl border border-white/10 bg-ink-850 py-1 shadow-card">
          <div className="border-b border-white/[0.06] px-4 py-3">
            <p className="truncate text-sm font-medium text-white">{user.fullName}</p>
            <p className="truncate text-xs text-slate-500">{user.email}</p>
          </div>
          <Link href="/profile" onClick={() => setOpen(false)} className="flex items-center gap-2 px-4 py-2.5 text-sm text-slate-300 hover:bg-white/[0.04]">
            <UserRound className="h-4 w-4" aria-hidden /> Mi perfil y contraseña
          </Link>
          <Link href="/notifications" onClick={() => setOpen(false)} className="flex items-center gap-2 px-4 py-2.5 text-sm text-slate-300 hover:bg-white/[0.04]">
            <Bell className="h-4 w-4" aria-hidden /> Notificaciones
          </Link>
          <button type="button" onClick={signOut} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-red-300 hover:bg-white/[0.04]">
            <LogOut className="h-4 w-4" aria-hidden /> Cerrar sesión
          </button>
        </div>
      )}
    </div>
  );
}
