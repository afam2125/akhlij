import React, { useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Timer,
  UserCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import type { AutoLockMinutes, Language, LocalAuthConfig, UserRole } from '@/types/gym';
import type { Translations } from '@/lib/i18n';
import {
  MAX_PIN_LENGTH,
  isValidPinFormat,
  regenerateRecoveryCode,
  updateAutoLockTimer,
  updateRolePin,
  verifyRolePin,
} from '@/lib/auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import { cn } from '@/lib/utils';

interface PinSecurityCardProps {
  authConfig: LocalAuthConfig | null;
  lang: Language;
  t: Translations;
  onConfigChange: (config: LocalAuthConfig) => void;
  onOpenPinSetup: () => void;
  onLockNow: () => void;
}

const AUTO_LOCK_OPTIONS: AutoLockMinutes[] = [0, 5, 15, 30];

export const PinSecurityCard: React.FC<PinSecurityCardProps> = ({
  authConfig,
  lang,
  t,
  onConfigChange,
  onOpenPinSetup,
  onLockNow,
}) => {
  const isConfigured = Boolean(authConfig?.configured);

  // Change PIN modal state
  const [changeRole, setChangeRole] = useState<UserRole | null>(null);
  const [currentOwnerPin, setCurrentOwnerPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Regenerate recovery modal state
  const [regenOpen, setRegenOpen] = useState(false);
  const [regenOwnerPin, setRegenOwnerPin] = useState('');
  const [regenError, setRegenError] = useState<string | null>(null);
  const [newRecoveryCode, setNewRecoveryCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleTimerChange = async (minutes: AutoLockMinutes) => {
    if (!authConfig) return;
    const updated = await updateAutoLockTimer(authConfig, minutes);
    onConfigChange(updated);
    toast.success(t.auth.autoLockSavedToast);
  };

  const openChangePinModal = (role: UserRole) => {
    setChangeRole(role);
    setCurrentOwnerPin('');
    setNewPin('');
    setConfirmPin('');
    setFormError(null);
  };

  const handleSaveChangedPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authConfig || !changeRole) return;
    setFormError(null);

    if (!isValidPinFormat(newPin)) {
      setFormError(t.auth.setupPinInvalid);
      return;
    }
    if (newPin !== confirmPin) {
      setFormError(t.auth.setupPinMismatch);
      return;
    }

    setSubmitting(true);
    try {
      const ok = await verifyRolePin(authConfig, 'owner', currentOwnerPin);
      if (!ok) {
        setFormError(t.auth.wrongOwnerPinError);
        return;
      }
      const updated = await updateRolePin(authConfig, changeRole, newPin);
      onConfigChange(updated);
      toast.success(t.auth.pinUpdatedToast);
      setChangeRole(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegenerateRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authConfig) return;
    setRegenError(null);
    const ok = await verifyRolePin(authConfig, 'owner', regenOwnerPin);
    if (!ok) {
      setRegenError(t.auth.wrongOwnerPinError);
      return;
    }
    const { config, recoveryCode } = await regenerateRecoveryCode(authConfig);
    onConfigChange(config);
    setNewRecoveryCode(recoveryCode);
    setRegenOwnerPin('');
    setCopied(false);
    toast.success(t.auth.regenRecoveryToast);
  };

  const handleCopy = async () => {
    if (!newRecoveryCode) return;
    try {
      await navigator.clipboard.writeText(newRecoveryCode);
      setCopied(true);
      toast.success(t.auth.copiedCodeToast);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(lang === 'ar' ? 'انسخ الرمز يدوياً' : 'Copiez le code manuellement');
    }
  };

  return (
    <>
      <Card className="border-t-[3px] border-t-[var(--accent-amber)] overflow-hidden">
        <CardHeader className="pb-4 border-b border-[var(--border-line)]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-lg">
                <ShieldCheck className="h-5 w-5 text-[var(--accent-amber)]" />
                <span>{t.auth.settingsCardTitle}</span>
              </CardTitle>
              <CardDescription>{t.auth.settingsCardSubtitle}</CardDescription>
            </div>
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold whitespace-nowrap',
                isConfigured
                  ? 'border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] text-[var(--accent-volt)]'
                  : 'border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
              )}
            >
              <Lock className="h-3.5 w-3.5" />
              <span>{isConfigured ? t.auth.statusActive : t.auth.statusPilot}</span>
            </span>
          </div>
        </CardHeader>

        <CardContent className="p-5 space-y-5">
          {!isConfigured ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)]/50 p-4">
              <p className="text-sm font-semibold text-[var(--text-primary)] leading-relaxed">
                {t.auth.dataSafeNote}
              </p>
              <Button size="lg" onClick={onOpenPinSetup} className="shrink-0">
                <Lock className="h-4.5 w-4.5" />
                <span>{t.auth.enableLockBtn}</span>
              </Button>
            </div>
          ) : (
            <>
              {/* Auto-lock selector */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface-2)]/60 p-4">
                <div className="flex items-center gap-2.5">
                  <Timer className="h-5 w-5 text-[var(--accent-cyan)] shrink-0" />
                  <span className="text-sm font-extrabold text-[var(--text-primary)]">
                    {t.auth.autoLockLabel}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {AUTO_LOCK_OPTIONS.map((minutes) => {
                    const selected = (authConfig?.autoLockMinutes ?? 15) === minutes;
                    const label =
                      minutes === 0
                        ? t.auth.autoLockOff
                        : t.auth.autoLockMinutes.replace('{m}', String(minutes));
                    return (
                      <button
                        key={minutes}
                        type="button"
                        onClick={() => void handleTimerChange(minutes)}
                        className={cn(
                          'min-h-[38px] rounded-xl border px-3.5 text-xs font-extrabold font-num transition-colors cursor-pointer',
                          selected
                            ? 'border-[var(--accent-volt)] bg-[var(--accent-volt)] text-[var(--accent-volt-ink)]'
                            : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent-volt-border)] hover:text-[var(--text-primary)]'
                        )}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Action Buttons Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <Button
                  variant="outline"
                  onClick={() => openChangePinModal('gerant')}
                  className="justify-start h-11"
                >
                  <UserCheck className="h-4 w-4 text-[var(--accent-cyan)]" />
                  <span className="truncate">{t.auth.changeGerantPinTitle}</span>
                </Button>

                <Button
                  variant="outline"
                  onClick={() => openChangePinModal('owner')}
                  className="justify-start h-11"
                >
                  <ShieldCheck className="h-4 w-4 text-[var(--accent-amber)]" />
                  <span className="truncate">{t.auth.changeOwnerPinTitle}</span>
                </Button>

                <Button
                  variant="outline"
                  onClick={() => {
                    setRegenOwnerPin('');
                    setRegenError(null);
                    setNewRecoveryCode(null);
                    setCopied(false);
                    setRegenOpen(true);
                  }}
                  className="justify-start h-11"
                >
                  <RefreshCw className="h-4 w-4 text-[var(--accent-volt)]" />
                  <span className="truncate">{t.auth.regenRecoveryTitle}</span>
                </Button>

                <Button
                  variant="secondary"
                  onClick={onLockNow}
                  className="justify-start h-11"
                >
                  <Lock className="h-4 w-4 text-[var(--accent-rose)]" />
                  <span className="truncate">{t.auth.lockDesk}</span>
                </Button>
              </div>

              <p className="text-xs font-medium text-[var(--text-muted)]">
                {t.auth.dataSafeNote}
              </p>
            </>
          )}
        </CardContent>
      </Card>

      {/* Change PIN Dialog */}
      <Dialog open={changeRole !== null} onOpenChange={(o) => !o && setChangeRole(null)}>
        <DialogContent className="no-print max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {changeRole === 'owner' ? t.auth.changeOwnerPinTitle : t.auth.changeGerantPinTitle}
            </DialogTitle>
            <DialogDescription>{t.auth.dataSafeNote}</DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveChangedPin} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="change-current-owner">{t.auth.currentOwnerPinLabel}</Label>
              <Input
                id="change-current-owner"
                type="password"
                inputMode="numeric"
                maxLength={MAX_PIN_LENGTH}
                dir="ltr"
                value={currentOwnerPin}
                onChange={(e) => setCurrentOwnerPin(e.target.value.replace(/\D/g, '').slice(0, MAX_PIN_LENGTH))}
                placeholder="••••"
                className="font-num tabular-nums text-center tracking-[0.35em] text-lg font-extrabold"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="change-new-pin">{t.auth.newPinInputLabel}</Label>
              <Input
                id="change-new-pin"
                type="password"
                inputMode="numeric"
                maxLength={MAX_PIN_LENGTH}
                dir="ltr"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, MAX_PIN_LENGTH))}
                placeholder="••••"
                className="font-num tabular-nums text-center tracking-[0.35em] text-lg font-extrabold"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="change-confirm-pin">{t.auth.confirmNewPinLabel}</Label>
              <Input
                id="change-confirm-pin"
                type="password"
                inputMode="numeric"
                maxLength={MAX_PIN_LENGTH}
                dir="ltr"
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, MAX_PIN_LENGTH))}
                placeholder="••••"
                className="font-num tabular-nums text-center tracking-[0.35em] text-lg font-extrabold"
                required
              />
            </div>

            {formError && (
              <p className="text-xs font-extrabold text-[var(--accent-rose)]">{formError}</p>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setChangeRole(null)}>
                {t.common.cancel}
              </Button>
              <Button type="submit" disabled={submitting}>
                {t.auth.updatePinBtn}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Regenerate Recovery Code Dialog */}
      <Dialog open={regenOpen} onOpenChange={setRegenOpen}>
        <DialogContent className="no-print max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-[var(--accent-amber)]" />
              <span>{t.auth.regenRecoveryTitle}</span>
            </DialogTitle>
            <DialogDescription>{t.auth.regenRecoveryDesc}</DialogDescription>
          </DialogHeader>

          {!newRecoveryCode ? (
            <form onSubmit={handleRegenerateRecovery} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="regen-owner-pin">{t.auth.currentOwnerPinLabel}</Label>
                <Input
                  id="regen-owner-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={MAX_PIN_LENGTH}
                  dir="ltr"
                  value={regenOwnerPin}
                  onChange={(e) =>
                    setRegenOwnerPin(e.target.value.replace(/\D/g, '').slice(0, MAX_PIN_LENGTH))
                  }
                  placeholder="••••"
                  className="font-num tabular-nums text-center tracking-[0.35em] text-lg font-extrabold"
                  required
                />
              </div>
              {regenError && (
                <p className="text-xs font-extrabold text-[var(--accent-rose)]">{regenError}</p>
              )}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setRegenOpen(false)}>
                  {t.common.cancel}
                </Button>
                <Button type="submit">{t.auth.regenRecoveryBtn}</Button>
              </DialogFooter>
            </form>
          ) : (
            <div className="space-y-4">
              <p className="text-xs text-[var(--text-secondary)]">
                {t.auth.recoveryDisplayDesc}
              </p>
              <div
                dir="ltr"
                className="rounded-xl border border-[var(--accent-volt-border)] bg-[var(--bg-input)] p-3.5 flex items-center justify-between gap-2"
              >
                <code className="font-mono font-num text-lg font-extrabold tracking-widest text-[var(--accent-volt)] select-all">
                  {newRecoveryCode}
                </code>
                <Button variant="outline" size="sm" onClick={() => void handleCopy()}>
                  {copied ? (
                    <Check className="h-4 w-4 text-[var(--accent-volt)]" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </Button>
              </div>
              <DialogFooter>
                <Button className="w-full" onClick={() => setRegenOpen(false)}>
                  {t.common.close}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};
