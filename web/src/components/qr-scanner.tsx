'use client';

import { CameraOff } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

interface ScannerInstance {
  start: (
    camera: { facingMode: string },
    config: { fps: number; qrbox: { width: number; height: number }; aspectRatio?: number },
    onSuccess: (text: string) => void,
    onError: (message: string) => void,
  ) => Promise<unknown>;
  stop: () => Promise<void>;
  clear: () => void;
  isScanning: boolean;
}

/**
 * Lector de QR con la cámara (html5-qrcode, cargado solo en el navegador).
 * Ignora lecturas repetidas del mismo código durante `cooldownMs`.
 */
export function QrScanner({ onScan, paused = false, cooldownMs = 3500 }: { onScan: (text: string) => void; paused?: boolean; cooldownMs?: number }) {
  const rawId = useId();
  const elementId = `qr-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [error, setError] = useState<string | null>(null);
  const onScanRef = useRef(onScan);
  const pausedRef = useRef(paused);
  const lastRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    let cancelled = false;
    let scanner: ScannerInstance | null = null;

    (async () => {
      try {
        const mod = await import('html5-qrcode');
        if (cancelled) return;
        scanner = new mod.Html5Qrcode(elementId) as unknown as ScannerInstance;
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 240, height: 240 }, aspectRatio: 1 },
          (text) => {
            if (pausedRef.current) return;
            const now = Date.now();
            if (text === lastRef.current.text && now - lastRef.current.at < cooldownMs) return;
            lastRef.current = { text, at: now };
            onScanRef.current(text);
          },
          () => undefined,
        );
        if (cancelled && scanner.isScanning) await scanner.stop();
      } catch (e) {
        if (!cancelled) {
          const msg = e instanceof Error ? e.message : String(e);
          setError(
            /permission|denied|NotAllowed/i.test(msg)
              ? 'No se dio permiso para usar la cámara. Actívalo en el navegador o usa el registro manual.'
              : 'No se pudo abrir la cámara en este dispositivo. Usa el registro manual.',
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      const s = scanner;
      if (s && s.isScanning) {
        s.stop()
          .then(() => s.clear())
          .catch(() => undefined);
      }
    };
  }, [elementId, cooldownMs]);

  if (error) {
    return (
      <div className="flex aspect-square w-full flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-white/15 bg-ink-900 p-6 text-center">
        <CameraOff className="h-8 w-8 text-slate-500" aria-hidden />
        <p className="text-sm text-slate-300">{error}</p>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-2xl border border-brand/30 bg-black">
      <div id={elementId} className="aspect-square w-full [&_video]:!h-full [&_video]:!w-full [&_video]:object-cover" />
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="h-[62%] w-[62%] rounded-2xl border-2 border-brand/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
      </div>
    </div>
  );
}
