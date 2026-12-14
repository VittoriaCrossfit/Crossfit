'use client';

import { CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';
import { AuthLayout } from '@/components/auth-layout';
import { Button, Field, Input, Loading } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import type { MessageResponse } from '@/lib/types';
import { passwordProblem } from '@/lib/validation';

function ResetForm() {
  const token = useSearchParams().get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = passwordProblem(password, confirm);
    if (problem) {
      setError(problem);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api<MessageResponse>('/api/auth/reset-password', { method: 'POST', body: { token, newPassword: password }, auth: false });
      setDone(res.message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <AuthLayout title="Enlace inválido" subtitle="El enlace no contiene un código de recuperación.">
        <Link href="/forgot-password" className="text-sm font-medium text-brand hover:underline">
          Solicitar un enlace nuevo
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Nueva contraseña" subtitle="Usa al menos 8 caracteres con letras y números.">
      {done ? (
        <div className="space-y-4">
          <p className="flex items-center gap-2 rounded-2xl border border-status-good/30 bg-status-good/10 p-4 text-sm text-slate-200">
            <CheckCircle2 className="h-5 w-5 text-status-goodText" aria-hidden /> {done}
          </p>
          <Link href="/login" className="inline-flex h-11 items-center rounded-xl bg-brand px-5 text-sm font-semibold text-[#0b0b0b] hover:bg-brand-300">
            Iniciar sesión
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Nueva contraseña">
            <Input type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Field label="Confirmar contraseña">
            <Input type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
          {error && <p className="rounded-xl border border-status-critical/40 bg-status-critical/10 px-3 py-2 text-sm text-red-200">{error}</p>}
          <Button type="submit" size="lg" className="w-full" loading={loading}>
            Guardar contraseña
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<Loading className="min-h-screen" />}>
      <ResetForm />
    </Suspense>
  );
}
