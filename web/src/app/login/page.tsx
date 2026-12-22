'use client';

import { ArrowRight, Eye, EyeOff, LogIn, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState, type FormEvent } from 'react';
import { AuthLayout } from '@/components/auth-layout';
import { Button, Field, Input, Loading } from '@/components/ui';
import { errorMessage, useApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';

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
  // Primer uso: todavía no hay administrador.
  const setup = useApi<{ needsAdmin: boolean }>('/api/setup/status', { shouldRetryOnError: false });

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
      {setup.data?.needsAdmin && (
        <Link
          href="/setup"
          className="mb-6 flex items-center gap-3 rounded-2xl border border-brand/40 bg-brand/10 p-4 text-sm text-slate-200 transition hover:bg-brand/15"
        >
          <ShieldCheck className="h-5 w-5 shrink-0 text-brand" aria-hidden />
          <span className="flex-1">
            <span className="block font-semibold text-white">Primer uso</span>
            Todavía no hay administrador. Crea la cuenta principal del box.
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-brand" aria-hidden />
        </Link>
      )}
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
