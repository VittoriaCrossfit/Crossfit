'use client';

import { ArrowLeft, Mail } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { AuthLayout } from '@/components/auth-layout';
import { Button, Field, Input } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import type { MessageResponse } from '@/lib/types';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<MessageResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await api<MessageResponse>('/api/auth/forgot-password', { method: 'POST', body: { email: email.trim() }, auth: false });
      setResult(res);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  // En desarrollo la API devuelve el enlace (sin SMTP). Se convierte en ruta interna si es de este sitio.
  const devLink = (() => {
    if (!result?.devResetLink) return null;
    try {
      const url = new URL(result.devResetLink);
      return `${url.pathname}${url.search}`;
    } catch {
      return result.devResetLink;
    }
  })();

  return (
    <AuthLayout title="Recuperar contraseña" subtitle="Te enviaremos un enlace para crear una contraseña nueva.">
      {result ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-status-good/30 bg-status-good/10 p-4 text-sm text-slate-200">
            <p className="flex items-center gap-2 font-medium text-status-goodText">
              <Mail className="h-4 w-4" aria-hidden /> Revisa tu correo
            </p>
            <p className="mt-1 text-slate-300">{result.message}</p>
          </div>
          {devLink && (
            <div className="rounded-2xl border border-brand/30 bg-brand/5 p-4 text-sm">
              <p className="font-medium text-brand">Modo desarrollo</p>
              <p className="mt-1 text-slate-400">El correo no está configurado; usa este enlace directo:</p>
              <Link href={devLink} className="mt-2 inline-block break-all text-sm font-medium text-slate-100 underline">
                Restablecer contraseña
              </Link>
            </div>
          )}
          <Link href="/login" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-brand">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Volver a iniciar sesión
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Correo electrónico">
            <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          {error && <p className="rounded-xl border border-status-critical/40 bg-status-critical/10 px-3 py-2 text-sm text-red-200">{error}</p>}
          <Button type="submit" size="lg" className="w-full" loading={loading}>
            Enviar enlace
          </Button>
          <Link href="/login" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-brand">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Volver a iniciar sesión
          </Link>
        </form>
      )}
    </AuthLayout>
  );
}
