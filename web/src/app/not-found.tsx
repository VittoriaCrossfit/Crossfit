import Link from 'next/link';
import { LogoMark } from '@/components/brand';

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-5 px-6 text-center">
      <LogoMark size={56} />
      <p className="font-display text-6xl font-bold text-brand">404</p>
      <h1 className="font-display text-2xl font-semibold uppercase tracking-wide text-white">Esta página no existe</h1>
      <p className="max-w-sm text-sm text-slate-400">Revisa la dirección o vuelve al inicio para seguir entrenando.</p>
      <Link href="/dashboard" className="inline-flex h-10 items-center rounded-xl bg-brand px-5 text-sm font-semibold text-[#0b0b0b] hover:bg-brand-300">
        Ir al inicio
      </Link>
    </main>
  );
}
