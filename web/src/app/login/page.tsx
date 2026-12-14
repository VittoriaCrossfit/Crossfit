'use client';

import { Eye, EyeOff, LogIn } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState, type FormEvent } from 'react';
import { AuthLayout } from '@/components/auth-layout';
import { Button, Field, Input, Loading } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';

const DEMO_PASSWORD = 'Vittoria2026!';
const DEMO_ACCOUNTS = [
  { email: 'admin@vittoria.test', label: 'Administrador' },
  { email: 'coach@vittoria.test', label: 'Coach · Juan Pérez' },
  { email: 'nutriologa@vittoria.test', label: 'Nutrióloga · Ana Torres' },
  { email: 'carlos@vittoria.test', label: 'Atleta · Carlos Ramírez' },
  { email: 'mariana@vittoria.test', label: 'Atleta · Mariana López' },
];
// Panel de cuentas demo: visible en desarrollo; en producción solo si NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS=true
// (p. ej. un servidor de demostración). Nunca debe aparecer en el sistema real del box.
const SHOW_DEMO =
  process.env.NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS === 'true' ||
  (process.env.NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS !== 'false' && process.env.NODE_ENV !== 'production');

function safeNext(next: string | null): string {
  // Solo rutas internas (evita redirecciones abiertas).
  if (!next || !next.startsWith('/') || next.startsWith('//')) return '/dashboard';
  return next;
}

function LoginForm() {
  const { login, user, ready } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get('next'));

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (ready && user) router.replace(next);
  }, [ready, user, router, next]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(email.trim(), password);
      router.replace(next);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Iniciar sesión" subtitle="Accede con tu correo y contraseña del box.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Correo electrónico">
          <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tucorreo@ejemplo.com" />
        </Field>
        <Field label="Contraseña">
          <div className="relative">
            <Input
              type={show ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pr-10"
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-slate-500 hover:text-slate-200"
              aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            >
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </Field>
        {error && <p className="rounded-xl border border-status-critical/40 bg-status-critical/10 px-3 py-2 text-sm text-red-200">{error}</p>}
        <Button type="submit" size="lg" className="w-full" loading={loading} icon={<LogIn className="h-4 w-4" />}>
          Entrar
        </Button>
        <div className="text-center">
          <Link href="/forgot-password" className="text-sm text-slate-400 hover:text-brand">
            ¿Olvidaste tu contraseña?
          </Link>
        </div>
      </form>

      {SHOW_DEMO && (
        <div className="mt-8 rounded-2xl border border-white/[0.06] bg-ink-900 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Cuentas de demostración</p>
          <p className="mt-1 text-xs text-slate-500">
            Contraseña para todas: <span className="font-mono text-slate-300">{DEMO_PASSWORD}</span>
          </p>
          <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
            {DEMO_ACCOUNTS.map((a) => (
              <button
                key={a.email}
                type="button"
                onClick={() => {
                  setEmail(a.email);
                  setPassword(DEMO_PASSWORD);
                }}
                className="rounded-lg border border-white/[0.06] px-3 py-2 text-left text-xs transition hover:border-brand/40 hover:bg-brand/5"
              >
                <span className="block font-medium text-slate-200">{a.label}</span>
                <span className="block truncate text-slate-500">{a.email}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </AuthLayout>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<Loading className="min-h-screen" />}>
      <LoginForm />
    </Suspense>
  );
}
