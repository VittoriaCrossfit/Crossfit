'use client';

import { KeyRound, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { AuthLayout } from '@/components/auth-layout';
import { Button, Field, Input, Loading } from '@/components/ui';
import { api, errorMessage, useApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { passwordProblem } from '@/lib/validation';

type SetupStatus = { needsAdmin: boolean };

// Primer uso: crea la cuenta del administrador con el código que muestra la ventana del sistema
// (la API lo escribe en su registro al arrancar mientras no hay ningún administrador).
export default function SetupPage() {
  const { login } = useAuth();
  const router = useRouter();
  const status = useApi<SetupStatus>('/api/setup/status', { revalidateOnFocus: false });

  const [code, setCode] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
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
      await api<void>('/api/setup/admin', {
        method: 'POST',
        auth: false,
        body: { code: code.trim(), firstName: firstName.trim(), lastName: lastName.trim(), email: email.trim(), password },
      });
      await login(email.trim(), password);
      router.replace('/dashboard');
    } catch (err) {
      setError(errorMessage(err));
      setLoading(false);
    }
  };

  if (status.isLoading) return <Loading className="min-h-screen" />;

  if (status.error) {
    return (
      <AuthLayout title="Sin conexión" subtitle="No se pudo consultar el sistema.">
        <p className="text-sm text-slate-400">{errorMessage(status.error)}</p>
        <Button className="mt-4" onClick={() => void status.mutate()}>
          Reintentar
        </Button>
      </AuthLayout>
    );
  }

  if (!status.data?.needsAdmin) {
    return (
      <AuthLayout title="Todo listo" subtitle="El administrador ya fue creado.">
        <Link href="/login" className="inline-flex h-11 items-center rounded-xl bg-brand px-5 text-sm font-semibold text-[#0b0b0b] hover:bg-brand-300">
          Iniciar sesión
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Crear administrador" subtitle="Primer uso: crea la cuenta principal del box.">
      <form onSubmit={submit} className="space-y-4">
        <p className="flex gap-2 rounded-2xl border border-brand/30 bg-brand/5 p-3 text-sm text-slate-300">
          <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden />
          <span>Escribe el código de 8 letras y números que aparece en la ventana del sistema, en la computadora donde corre.</span>
        </p>
        <Field label="Código de primer uso">
          <Input
            required
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="ABCD-EFGH"
            className="font-mono uppercase tracking-widest"
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre">
            <Input required autoComplete="given-name" maxLength={80} value={firstName} onChange={(e) => setFirstName(e.target.value)} />
          </Field>
          <Field label="Apellidos">
            <Input required autoComplete="family-name" maxLength={80} value={lastName} onChange={(e) => setLastName(e.target.value)} />
          </Field>
        </div>
        <Field label="Correo electrónico" hint="Con este correo vas a iniciar sesión.">
          <Input type="email" required autoComplete="email" maxLength={150} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tucorreo@ejemplo.com" />
        </Field>
        <Field label="Contraseña" hint="Al menos 8 caracteres, con letras y números.">
          <Input type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Field label="Confirmar contraseña">
          <Input type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </Field>
        {error && <p className="rounded-xl border border-status-critical/40 bg-status-critical/10 px-3 py-2 text-sm text-red-200">{error}</p>}
        <Button type="submit" size="lg" className="w-full" loading={loading} icon={<ShieldCheck className="h-4 w-4" />}>
          Crear administrador y entrar
        </Button>
      </form>
    </AuthLayout>
  );
}
