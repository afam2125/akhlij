import React, { useEffect, useState } from 'react';
import { CloudDownload, CloudUpload, Lock } from 'lucide-react';
import type { Translations } from '@/lib/i18n';
import { MAX_PIN_LENGTH } from '@/lib/auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export interface SyncPinSubmitValues {
  pin: string;
  ownerPin?: string;
  gerantPin?: string;
}

interface CloudSyncPinDialogProps {
  open: boolean;
  mode: 'push' | 'pull';
  firstRegistration: boolean;
  busy?: boolean;
  t: Translations;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: SyncPinSubmitValues) => void | Promise<void>;
}

export const CloudSyncPinDialog: React.FC<CloudSyncPinDialogProps> = ({
  open,
  mode,
  firstRegistration,
  busy = false,
  t,
  onOpenChange,
  onSubmit,
}) => {
  const [pin, setPin] = useState('');
  const [ownerPin, setOwnerPin] = useState('');
  const [gerantPin, setGerantPin] = useState('');
  const [registerGym, setRegisterGym] = useState(firstRegistration);

  useEffect(() => {
    if (open) {
      setPin('');
      setOwnerPin('');
      setGerantPin('');
      setRegisterGym(firstRegistration);
    }
  }, [open, firstRegistration]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'pull') {
      if (ownerPin.length < 4) return;
      void onSubmit({ pin: ownerPin, ownerPin });
      return;
    }

    if (registerGym) {
      if (ownerPin.length < 4 || gerantPin.length < 4) return;
      void onSubmit({ pin: ownerPin, ownerPin, gerantPin });
    } else {
      if (pin.length < 4) return;
      void onSubmit({ pin });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="no-print max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {mode === 'pull' ? (
              <CloudDownload className="h-5 w-5 text-[var(--accent-cyan)]" />
            ) : (
              <CloudUpload className="h-5 w-5 text-[var(--accent-volt)]" />
            )}
            <span>
              {mode === 'pull' ? t.cloudSync.pinDialogPullTitle : t.cloudSync.pinDialogPushTitle}
            </span>
          </DialogTitle>
          <DialogDescription>
            {mode === 'pull' ? t.cloudSync.pinDialogPullDesc : t.cloudSync.pinDialogPushDesc}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'pull' ? (
            <div className="space-y-1.5">
              <Label htmlFor="cloud-pull-owner-pin">{t.cloudSync.ownerPinLabel}</Label>
              <Input
                id="cloud-pull-owner-pin"
                type="password"
                inputMode="numeric"
                maxLength={MAX_PIN_LENGTH}
                dir="ltr"
                value={ownerPin}
                onChange={(e) => setOwnerPin(e.target.value.replace(/\D/g, '').slice(0, MAX_PIN_LENGTH))}
                placeholder="••••"
                className="font-num tabular-nums text-center tracking-[0.35em] text-lg font-extrabold"
                autoFocus
                required
              />
            </div>
          ) : (
            <>
              {registerGym ? (
                <div className="space-y-3">
                  <p className="rounded-xl border border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] leading-relaxed">
                    {t.cloudSync.pinDialogFirstRegHint}
                  </p>
                  <div className="space-y-1.5">
                    <Label htmlFor="cloud-reg-owner-pin">{t.cloudSync.ownerPinLabel}</Label>
                    <Input
                      id="cloud-reg-owner-pin"
                      type="password"
                      inputMode="numeric"
                      maxLength={MAX_PIN_LENGTH}
                      dir="ltr"
                      value={ownerPin}
                      onChange={(e) =>
                        setOwnerPin(e.target.value.replace(/\D/g, '').slice(0, MAX_PIN_LENGTH))
                      }
                      placeholder="••••"
                      className="font-num tabular-nums text-center tracking-[0.35em] text-lg font-extrabold"
                      autoFocus
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="cloud-reg-gerant-pin">{t.cloudSync.gerantPinLabel}</Label>
                    <Input
                      id="cloud-reg-gerant-pin"
                      type="password"
                      inputMode="numeric"
                      maxLength={MAX_PIN_LENGTH}
                      dir="ltr"
                      value={gerantPin}
                      onChange={(e) =>
                        setGerantPin(e.target.value.replace(/\D/g, '').slice(0, MAX_PIN_LENGTH))
                      }
                      placeholder="••••"
                      className="font-num tabular-nums text-center tracking-[0.35em] text-lg font-extrabold"
                      required
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label htmlFor="cloud-push-pin">{t.cloudSync.currentPinLabel}</Label>
                  <Input
                    id="cloud-push-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={MAX_PIN_LENGTH}
                    dir="ltr"
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, MAX_PIN_LENGTH))}
                    placeholder="••••"
                    className="font-num tabular-nums text-center tracking-[0.35em] text-lg font-extrabold"
                    autoFocus
                    required
                  />
                </div>
              )}

              <label className="flex items-start gap-2.5 text-xs font-semibold text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={registerGym}
                  onChange={(e) => setRegisterGym(e.target.checked)}
                  className="h-4 w-4 mt-0.5 rounded accent-[var(--accent-cyan)] shrink-0"
                />
                <span>{t.cloudSync.firstRegToggle}</span>
              </label>
            </>
          )}

          <p className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>{t.cloudSync.pinMemoryNote}</span>
          </p>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={busy}>
              {mode === 'pull' ? (
                <CloudDownload className="h-4 w-4" />
              ) : (
                <CloudUpload className="h-4 w-4" />
              )}
              <span>
                {busy
                  ? t.cloudSync.statusSyncing
                  : mode === 'pull'
                    ? t.cloudSync.confirmRefreshBtn
                    : t.cloudSync.confirmSyncBtn}
              </span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
