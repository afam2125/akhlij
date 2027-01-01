import React, { useEffect, useId, useRef, useState } from 'react';
import { Camera, CameraOff, Search } from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import type { Language } from '@/types/gym';
import type { Translations } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface QrScannerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  t: Translations;
  lang?: Language;
  onScan: (decodedText: string) => void;
  onManualFallback?: () => void;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  open,
  onOpenChange,
  t,
  lang = 'ar',
  onScan,
  onManualFallback,
}) => {
  const isAr = lang === 'ar';
  const rawId = useId().replace(/:/g, '');
  const containerId = `akhlij-qr-${rawId}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const handledRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const handleManualSearch = () => {
    onOpenChange(false);
    if (onManualFallback) {
      window.setTimeout(() => onManualFallback(), 60);
    }
  };

  useEffect(() => {
    if (!open) return;
    handledRef.current = false;
    setError(null);
    setStarting(true);

    let cancelled = false;
    const startScanner = async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          setError(t.checkin.cameraNotSupported);
          setStarting(false);
          return;
        }
        // Wait a frame so dialog DOM container is mounted
        await new Promise((r) => setTimeout(r, 120));
        if (cancelled) return;

        const scanner = new Html5Qrcode(containerId);
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText) => {
            if (handledRef.current) return;
            handledRef.current = true;
            onScan(decodedText.trim());
            onOpenChange(false);
          },
          () => {
            // Ignore per-frame decode misses
          }
        );
        if (!cancelled) setStarting(false);
      } catch {
        if (!cancelled) {
          setError(t.checkin.cameraError);
          setStarting(false);
        }
      }
    };

    startScanner();

    return () => {
      cancelled = true;
      const instance = scannerRef.current;
      scannerRef.current = null;
      if (instance) {
        instance
          .stop()
          .catch(() => {})
          .finally(() => {
            try {
              instance.clear();
            } catch {
              // ignore cleanup errors
            }
          });
      }
    };
  }, [open, containerId, onOpenChange, onScan, t.checkin.cameraError, t.checkin.cameraNotSupported]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="no-print max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Camera className="h-5 w-5 text-emerald-600" />
            <span>{t.checkin.cameraTitle}</span>
          </DialogTitle>
          <DialogDescription>{t.checkin.scannerHint}</DialogDescription>
        </DialogHeader>

        <div className="relative overflow-hidden rounded-2xl border border-[var(--border-line)] bg-[#0d1024] min-h-[260px] flex items-center justify-center">
          <div id={containerId} className="w-full" />
          {starting && !error && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#0d1024]/85 text-xs font-semibold text-white">
              {t.common.loading}
            </div>
          )}
          {error && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[var(--bg-surface-2)] p-6 text-center text-xs text-[var(--accent-rose)]">
              <CameraOff className="h-7 w-7 text-[var(--accent-rose)]" />
              <p className="leading-relaxed font-semibold">{error}</p>
              {onManualFallback && (
                <Button
                  type="button"
                  size="sm"
                  onClick={handleManualSearch}
                  className="mt-1 gap-1.5"
                >
                  <Search className="h-3.5 w-3.5" />
                  <span>
                    {isAr
                      ? 'البحث بالاسم أو الهاتف'
                      : 'Rechercher par nom ou téléphone'}
                  </span>
                </Button>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="flex flex-col-reverse sm:flex-row gap-2">
          {onManualFallback && (
            <Button
              type="button"
              variant="secondary"
              onClick={handleManualSearch}
              className="w-full gap-1.5"
            >
              <Search className="h-4 w-4" />
              <span>
                {isAr ? 'بحث يدوي' : 'Recherche manuelle'}
              </span>
            </Button>
          )}
          <Button variant="outline" onClick={() => onOpenChange(false)} className="w-full">
            {t.checkin.stopCameraQr}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
