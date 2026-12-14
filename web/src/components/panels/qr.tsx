'use client';

import { Printer, QrCode, RefreshCw } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import { LogoMark } from '@/components/brand';
import { useToast } from '@/components/toast';
import { Button, Card } from '@/components/ui';
import { post } from '@/lib/api';

/**
 * QR personal de check-in del atleta: se muestra en recepción (kiosco) para registrar la asistencia.
 * Regenerarlo invalida el anterior (por ejemplo, si se compartió por error).
 */
export function CheckInQrCard({ athleteId, name, code, onRegenerated }: { athleteId: string; name: string; code: string; onRegenerated?: (code: string) => void }) {
  const toast = useToast();
  const [current, setCurrent] = useState(code);
  const [busy, setBusy] = useState(false);

  const regenerate = async () => {
    if (!window.confirm('Se generará un código nuevo y el anterior dejará de funcionar. ¿Continuar?')) return;
    setBusy(true);
    try {
      const res = await post<{ checkInCode: string }>(`/api/athletes/${athleteId}/check-in-code`);
      setCurrent(res.checkInCode);
      onRegenerated?.(res.checkInCode);
      toast.success('Código QR regenerado');
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="card-pad">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
        <QrCode className="h-4 w-4 text-brand" aria-hidden /> Mi QR de check-in
      </div>
      <p className="mt-1 text-xs text-slate-400">Muéstralo en recepción al llegar. También puedes escanear el QR de la entrada desde la app.</p>
      <div className="print-area mt-4 flex flex-col items-center gap-3 rounded-2xl bg-white p-5 text-[#0b0b0b]">
        <div className="flex items-center gap-2">
          <LogoMark size={26} />
          <span className="font-display text-sm font-bold uppercase tracking-[0.18em]">Vittoria CrossFit</span>
        </div>
        <QRCodeSVG value={current} size={220} level="M" marginSize={2} bgColor="#ffffff" fgColor="#0b0b0b" />
        <p className="text-center text-sm font-semibold">{name}</p>
        <p className="font-mono text-[11px] tracking-widest text-slate-500">{current}</p>
      </div>
      <div className="no-print mt-4 flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" icon={<Printer className="h-4 w-4" />} onClick={() => window.print()}>
          Imprimir
        </Button>
        <Button variant="ghost" size="sm" loading={busy} icon={<RefreshCw className="h-4 w-4" />} onClick={regenerate}>
          Regenerar código
        </Button>
      </div>
    </Card>
  );
}
