import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '@/hooks/usePWAInstall';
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

interface PWAInstallButtonProps {
  t: Translations;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ t }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <Button
        variant="outline"
        size="sm"
        onClick={install}
        className="w-full justify-start border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] text-[var(--accent-volt)] hover:bg-[var(--accent-volt)] hover:text-[var(--accent-volt-ink)]"
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>{t.common.installApp}</span>
      </Button>
    );
  }

  if (isIOS) {
    return (
      <>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setShowIOSGuide(true)}
          className="w-full justify-start"
        >
          <Download className="h-4 w-4 shrink-0" />
          <span>{t.common.installIOS}</span>
        </Button>

        <Dialog open={showIOSGuide} onOpenChange={setShowIOSGuide}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>{t.common.iosInstallTitle}</DialogTitle>
              <DialogDescription>{t.brandName}</DialogDescription>
            </DialogHeader>
            <div className="space-y-2 text-[15px] text-[var(--text-secondary)] leading-relaxed">
              <p>{t.common.iosInstallStep1}</p>
              <p>{t.common.iosInstallStep2}</p>
            </div>
            <DialogFooter>
              <Button variant="secondary" onClick={() => setShowIOSGuide(false)}>
                {t.common.close}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  return null;
};
