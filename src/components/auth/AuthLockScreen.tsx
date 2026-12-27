import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Delete,
  Dumbbell,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Moon,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sun,
  UserCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import type { Language, LocalAuthConfig, UserRole } from '@/types/gym';
import type { Translations } from '@/lib/i18n';
import {
  MAX_FAILED_ATTEMPTS,
  MAX_PIN_LENGTH,
  MIN_PIN_LENGTH,
  clearFailedAttempts,
  getLockoutState,
  isValidPinFormat,
  recordFailedAttempt,
  resetPinConfigOnly,
  saveNewPinConfig,
  skipPinSetupForPilot,
  verifyRecoveryCode,
  verifyRolePin,
} from '@/lib/auth';
import { fetchCloudSnapshot, type CloudGymProbeResult } from '@/lib/cloud-sync';
import { todayISO } from '@/lib/business-logic';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { useTheme } from '@/hooks/useTheme';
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

type ScreenMode = 'unlock' | 'setup' | 'recoveryDisplay' | 'forgot';

export interface SessionPins {
  pin: string;
  ownerPin?: string;
  gerantPin?: string;
}

interface AuthLockScreenProps {
  authConfig: LocalAuthConfig | null;
  initialMode: 'unlock' | 'setup';
  isFirstRun?: boolean;
  cloudGymStatus?: CloudGymProbeResult;
  lang: Language;
  t: Translations;
  onSwitchLang: (lang: Language) => void;
  onUnlock: (role: UserRole, updatedConfig?: LocalAuthConfig, sessionPins?: SessionPins) => void;
  onConfigChange: (config: LocalAuthConfig | null) => void;
  onCancelSetup?: () => void;
}

const KEYPAD_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export const AuthLockScreen: React.FC<AuthLockScreenProps> = ({
  authConfig,
  initialMode,
  isFirstRun = false,
  cloudGymStatus = 'unavailable',
  lang,
  t,
  onSwitchLang,
  onUnlock,
  onConfigChange,
  onCancelSetup,
}) => {
  const isOnline = useOnlineStatus();
  const { theme, toggleTheme } = useTheme();
  const isRtl = lang === 'ar';

  const [screenMode, setScreenMode] = useState<ScreenMode>(initialMode);
  const [selectedRole, setSelectedRole] = useState<UserRole>('gerant');
  const [pin, setPin] = useState('');
  const [lastTypedIndex, setLastTypedIndex] = useState<number | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [verifying, setVerifying] = useState(false);
  const [unlockTick, setUnlockTick] = useState(false);

  // Lockout countdown state
  const [lockoutState, setLockoutState] = useState(() => getLockoutState());
  const [remainingSeconds, setRemainingSeconds] = useState(() => {
    const s = getLockoutState();
    return s.lockedUntilMs > Date.now() ? Math.ceil((s.lockedUntilMs - Date.now()) / 1000) : 0;
  });

  // 2-step setup state
  const [setupStep, setSetupStep] = useState<1 | 2>(1);
  const [gerantPin, setGerantPin] = useState('');
  const [gerantPinConfirm, setGerantPinConfirm] = useState('');
  const [ownerPin, setOwnerPin] = useState('');
  const [ownerPinConfirm, setOwnerPinConfirm] = useState('');
  const [showSetupPins, setShowSetupPins] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [savingSetup, setSavingSetup] = useState(false);
  const [generatedRecoveryCode, setGeneratedRecoveryCode] = useState('');
  const [pendingSavedConfig, setPendingSavedConfig] = useState<LocalAuthConfig | null>(null);
  const [pendingSetupPins, setPendingSetupPins] = useState<SessionPins | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Skip for pilot dialog
  const [skipDialogOpen, setSkipDialogOpen] = useState(false);
  const [skipConfirmed, setSkipConfirmed] = useState(false);

  // Forgot / Recovery state
  const [forgotTab, setForgotTab] = useState<'code' | 'reset'>('code');
  const [recoveryInput, setRecoveryInput] = useState('');
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [resetKeyword, setResetKeyword] = useState('');
  const [resetAck, setResetAck] = useState(false);

  useEffect(() => {
    setScreenMode(initialMode);
  }, [initialMode]);

  // Live lockout ticker
  useEffect(() => {
    if (remainingSeconds <= 0) return;
    const id = window.setInterval(() => {
      const next = getLockoutState();
      setLockoutState(next);
      if (next.lockedUntilMs > Date.now()) {
        setRemainingSeconds(Math.ceil((next.lockedUntilMs - Date.now()) / 1000));
      } else {
        setRemainingSeconds(0);
        setPinError(null);
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [remainingSeconds]);

  const isLockedOut = remainingSeconds > 0;

  const triggerShake = useCallback((message: string) => {
    setPinError(message);
    setShakeKey((k) => k + 1);
  }, []);

  const handleDigit = useCallback(
    (digit: string) => {
      if (isLockedOut || verifying || unlockTick) return;
      setPinError(null);
      setPin((prev) => {
        if (prev.length >= MAX_PIN_LENGTH) return prev;
        setLastTypedIndex(prev.length);
        return prev + digit;
      });
    },
    [isLockedOut, verifying, unlockTick]
  );

  const handleBackspace = useCallback(() => {
    if (isLockedOut || verifying || unlockTick) return;
    setPinError(null);
    setPin((prev) => prev.slice(0, -1));
    setLastTypedIndex(null);
  }, [isLockedOut, verifying, unlockTick]);

  const handleClear = useCallback(() => {
    if (verifying || unlockTick) return;
    setPinError(null);
    setPin('');
    setLastTypedIndex(null);
  }, [verifying, unlockTick]);

  const handleSubmitPin = useCallback(async () => {
    if (isLockedOut || verifying || unlockTick) return;
    if (!isValidPinFormat(pin)) {
      triggerShake(t.auth.setupPinInvalid);
      return;
    }

    // Fresh device where gym already exists in D1 (no local auth hashes yet): verify Owner PIN against GET /api/sync
    if (!authConfig?.configured) {
      if (selectedRole !== 'owner') {
        triggerShake(
          lang === 'ar'
            ? 'على جهاز جديد، يرجى الدخول أولاً برمز المالك (Owner PIN).'
            : 'Sur un nouvel appareil, connectez-vous d’abord avec le PIN Owner.'
        );
        return;
      }
      setVerifying(true);
      try {
        const today = todayISO();
        const res = await fetchCloudSnapshot(pin, today, today, lang);
        if (res.ok) {
          clearFailedAttempts();
          setLockoutState({ failedCount: 0, lockedUntilMs: 0 });
          setPinError(null);
          setUnlockTick(true);
          const verifiedPin = pin;
          window.setTimeout(() => {
            onUnlock('owner', undefined, { pin: verifiedPin, ownerPin: verifiedPin });
          }, 200);
        } else if (res.unauthorized) {
          const nextLock = recordFailedAttempt();
          setLockoutState(nextLock);
          setPin('');
          setLastTypedIndex(null);
          if (nextLock.lockedUntilMs > Date.now()) {
            const secs = Math.ceil((nextLock.lockedUntilMs - Date.now()) / 1000);
            setRemainingSeconds(secs);
            triggerShake(t.auth.lockoutBanner.replace('{s}', String(secs)));
          } else {
            const left = Math.max(0, MAX_FAILED_ATTEMPTS - nextLock.failedCount);
            triggerShake(`${t.auth.wrongPinError} · ${t.auth.attemptsLeft.replace('{n}', String(left))}`);
          }
        } else {
          triggerShake(
            res.error ||
              (lang === 'ar'
                ? 'تعذر التحقق من الرمز عبر السحابة.'
                : 'Impossible de vérifier le PIN via le cloud.')
          );
        }
      } finally {
        setVerifying(false);
      }
      return;
    }

    setVerifying(true);
    try {
      const valid = await verifyRolePin(authConfig, selectedRole, pin);
      if (valid) {
        clearFailedAttempts();
        setLockoutState({ failedCount: 0, lockedUntilMs: 0 });
        setPinError(null);
        setUnlockTick(true);
        const verifiedPin = pin;
        // 180ms Volt confirmation tick fading straight into dashboard
        window.setTimeout(() => {
          onUnlock(
            selectedRole,
            undefined,
            selectedRole === 'owner'
              ? { pin: verifiedPin, ownerPin: verifiedPin }
              : { pin: verifiedPin, gerantPin: verifiedPin }
          );
        }, 200);
      } else {
        const nextLock = recordFailedAttempt();
        setLockoutState(nextLock);
        setPin('');
        setLastTypedIndex(null);
        if (nextLock.lockedUntilMs > Date.now()) {
          const secs = Math.ceil((nextLock.lockedUntilMs - Date.now()) / 1000);
          setRemainingSeconds(secs);
          triggerShake(t.auth.lockoutBanner.replace('{s}', String(secs)));
        } else {
          const left = Math.max(0, MAX_FAILED_ATTEMPTS - nextLock.failedCount);
          triggerShake(`${t.auth.wrongPinError} · ${t.auth.attemptsLeft.replace('{n}', String(left))}`);
        }
      }
    } finally {
      setVerifying(false);
    }
  }, [authConfig, isLockedOut, verifying, unlockTick, pin, selectedRole, triggerShake, t, onUnlock, lang]);

  // Full physical keyboard support in Unlock mode
  useEffect(() => {
    if (screenMode !== 'unlock' || skipDialogOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT'
      ) {
        return;
      }
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleClear();
      } else if (e.key === 'Enter' && pin.length >= MIN_PIN_LENGTH) {
        e.preventDefault();
        void handleSubmitPin();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screenMode, skipDialogOpen, handleDigit, handleBackspace, handleClear, handleSubmitPin, pin.length]);

  const handleRoleSelect = (role: UserRole) => {
    if (verifying || unlockTick) return;
    setSelectedRole(role);
    setPin('');
    setPinError(null);
    setLastTypedIndex(null);
  };

  // Setup step handlers
  const handleSetupStep1Next = (e: React.FormEvent) => {
    e.preventDefault();
    setSetupError(null);
    if (!isValidPinFormat(gerantPin)) {
      setSetupError(t.auth.setupPinInvalid);
      return;
    }
    if (gerantPin !== gerantPinConfirm) {
      setSetupError(t.auth.setupPinMismatch);
      return;
    }
    setSetupStep(2);
  };

  const handleSetupSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSetupError(null);
    if (!isValidPinFormat(ownerPin)) {
      setSetupError(t.auth.setupPinInvalid);
      return;
    }
    if (ownerPin !== ownerPinConfirm) {
      setSetupError(t.auth.setupPinMismatch);
      return;
    }
    setSavingSetup(true);
    try {
      const { config, recoveryCode } = await saveNewPinConfig(
        gerantPin,
        ownerPin,
        authConfig?.autoLockMinutes ?? 15
      );
      onConfigChange(config);
      setPendingSavedConfig(config);
      setPendingSetupPins({ pin: ownerPin, ownerPin, gerantPin });
      setGeneratedRecoveryCode(recoveryCode);
      setGerantPin('');
      setGerantPinConfirm('');
      setOwnerPin('');
      setOwnerPinConfirm('');
      setCopiedCode(false);
      setScreenMode('recoveryDisplay');
    } finally {
      setSavingSetup(false);
    }
  };

  const handleCopyRecovery = async () => {
    try {
      await navigator.clipboard.writeText(generatedRecoveryCode);
      setCopiedCode(true);
      toast.success(t.auth.copiedCodeToast);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      toast.error(lang === 'ar' ? 'انسخ الرمز يدوياً' : 'Copiez le code manuellement');
    }
  };

  const handleConfirmSkipPilot = async () => {
    if (!skipConfirmed) return;
    const cfg = await skipPinSetupForPilot();
    onConfigChange(cfg);
    setSkipDialogOpen(false);
    onUnlock('owner', cfg);
  };

  const handleVerifyRecoveryCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(null);
    if (!authConfig?.configured) return;
    const ok = await verifyRecoveryCode(authConfig, recoveryInput);
    if (!ok) {
      setForgotError(t.auth.invalidRecoveryCode);
      setShakeKey((k) => k + 1);
      return;
    }
    setRecoveryInput('');
    setSetupStep(1);
    setSetupError(null);
    setScreenMode('setup');
  };

  const handleConfirmLocalReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetKeyword.trim().toUpperCase() !== 'AKHLIJ' || !resetAck) return;
    await resetPinConfigOnly();
    onConfigChange(null);
    setResetKeyword('');
    setResetAck(false);
    setForgotError(null);
    setLockoutState({ failedCount: 0, lockedUntilMs: 0 });
    setRemainingSeconds(0);
    setSetupStep(1);
    setScreenMode('setup');
    toast.success(t.auth.resetSuccessToast);
  };

  const activeRoleLabel = selectedRole === 'owner' ? t.auth.roleOwner : t.auth.roleGerant;
  const NextArrow = isRtl ? ArrowLeft : ArrowRight;
  const BackArrow = isRtl ? ArrowRight : ArrowLeft;

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="relative min-h-screen flex flex-col items-center justify-center p-4 sm:p-6 overflow-x-hidden"
    >
      {/* Subtle athletic radial glow behind card (low opacity) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[540px] w-[540px] rounded-full bg-[var(--accent-volt)] opacity-[0.06] blur-[110px]" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full max-w-[468px] space-y-4"
      >
        {/* Top utility bar: Offline Ready badge + Theme + AR/FR */}
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-line)] bg-[var(--bg-surface)]/90 backdrop-blur px-3 py-1.5 text-xs font-bold text-[var(--text-secondary)]">
            <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
              <span
                className={cn(
                  'animate-ping absolute inline-flex h-full w-full rounded-full opacity-60',
                  isOnline ? 'bg-[var(--accent-volt)]' : 'bg-[var(--accent-amber)]'
                )}
              />
              <span
                className={cn(
                  'relative inline-flex rounded-full h-2.5 w-2.5',
                  isOnline ? 'bg-[var(--accent-volt)]' : 'bg-[var(--accent-amber)]'
                )}
              />
            </span>
            <span className="whitespace-nowrap">
              {isOnline ? t.auth.offlineBadge : t.common.offlineMode}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Light mode' : 'Dark mode'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-volt-border)] transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-[var(--accent-amber)]" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <div
              role="group"
              aria-label="Language switch"
              className="inline-flex items-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5"
            >
              {(['ar', 'fr'] as Language[]).map((code) => {
                const selected = lang === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => onSwitchLang(code)}
                    className={cn(
                      'relative px-2.5 py-1 text-xs font-extrabold font-num rounded-lg transition-colors cursor-pointer',
                      selected
                        ? 'text-[var(--accent-volt-ink)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    )}
                  >
                    {selected && (
                      <motion.span
                        layoutId="auth-lang-pill"
                        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute inset-0 rounded-lg bg-[var(--accent-volt)]"
                      />
                    )}
                    <span className="relative z-10 uppercase">{code}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Main Elevated Dark Athletic Glass Card */}
        <div className="relative overflow-hidden rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-md shadow-[0_24px_70px_rgba(0,0,0,0.45)] p-5 sm:p-6">
          {/* Volt Top Accent Stripe */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[var(--accent-volt)] via-[var(--accent-cyan)] to-[var(--accent-volt)] opacity-85"
          />

          {/* Brand Header */}
          <div className="flex items-center gap-3.5 pb-4 mb-4 border-b border-[var(--border-line)]">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-volt)] text-[var(--accent-volt-ink)] shadow-[0_0_24px_rgba(163,230,53,0.28)]">
              <Dumbbell className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-lg font-extrabold tracking-tight text-[var(--text-primary)] truncate leading-tight">
                {t.brandName}
              </h1>
              <p className="text-xs font-medium text-[var(--text-muted)] truncate mt-0.5">
                {t.location}
              </p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-2)] text-[var(--accent-volt)]">
              <Lock className="h-4 w-4" />
            </div>
          </div>

          <AnimatePresence mode="wait">
            {/* ==================== UNLOCK TICK OVERLAY ==================== */}
            {unlockTick ? (
              <motion.div
                key="unlock-tick"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-col items-center justify-center py-14 gap-4 text-center"
              >
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[var(--accent-volt-soft)] border-2 border-[var(--accent-volt)] text-[var(--accent-volt)] shadow-[0_0_32px_rgba(163,230,53,0.35)] animate-check-pop">
                  <CheckCircle2 className="h-10 w-10" />
                </div>
                <div className="space-y-1">
                  <p className="text-xl font-extrabold text-[var(--text-primary)]">
                    {t.auth.unlockSuccess}
                  </p>
                  <p className="text-sm font-semibold text-[var(--accent-volt)]">
                    {activeRoleLabel}
                  </p>
                </div>
              </motion.div>
            ) : screenMode === 'unlock' ? (
              /* ==================== UNLOCK MODE ==================== */
              <motion.div
                key="mode-unlock"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="space-y-4"
              >
                {/* Role Selector Cards */}
                <div className="grid grid-cols-2 gap-2.5">
                  {(
                    [
                      {
                        role: 'gerant' as UserRole,
                        title: t.auth.roleGerant,
                        desc: t.auth.roleGerantDesc,
                        Icon: UserCheck,
                        accentBg: 'bg-[var(--accent-cyan-soft)]',
                        accentText: 'text-[var(--accent-cyan)]',
                        accentBorder: 'border-[var(--accent-cyan-border)]',
                      },
                      {
                        role: 'owner' as UserRole,
                        title: t.auth.roleOwner,
                        desc: t.auth.roleOwnerDesc,
                        Icon: ShieldCheck,
                        accentBg: 'bg-[var(--accent-amber-soft)]',
                        accentText: 'text-[var(--accent-amber)]',
                        accentBorder: 'border-[var(--accent-amber-border)]',
                      },
                    ] as const
                  ).map(({ role, title, desc, Icon, accentBg, accentText, accentBorder }) => {
                    const active = selectedRole === role;
                    return (
                      <button
                        key={role}
                        type="button"
                        onClick={() => handleRoleSelect(role)}
                        className={cn(
                          'relative rounded-2xl border p-3.5 text-start transition-colors cursor-pointer flex flex-col gap-2',
                          active
                            ? 'border-transparent bg-[var(--bg-surface-2)]'
                            : 'border-[var(--border-line)] bg-[var(--bg-input)]/60 hover:border-[var(--border-strong)]'
                        )}
                      >
                        {active && (
                          <motion.span
                            layoutId="auth-role-highlight"
                            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                            className="absolute inset-0 rounded-2xl border-2 border-[var(--accent-volt)] bg-[var(--accent-volt-soft)]/50 shadow-[0_0_20px_rgba(163,230,53,0.12)] pointer-events-none"
                          />
                        )}
                        <div className="relative z-10 flex items-center justify-between gap-2">
                          <span
                            className={cn(
                              'inline-flex h-9 w-9 items-center justify-center rounded-xl border',
                              accentBg,
                              accentText,
                              accentBorder
                            )}
                          >
                            <Icon className="h-4.5 w-4.5" />
                          </span>
                          {active && (
                            <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent-volt)] shadow-[0_0_8px_var(--accent-volt)]" />
                          )}
                        </div>
                        <div className="relative z-10 space-y-0.5">
                          <p className="text-[15px] font-extrabold text-[var(--text-primary)] leading-tight">
                            {title}
                          </p>
                          <p className="text-[11px] leading-snug text-[var(--text-muted)] line-clamp-2">
                            {desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* PIN Prompt & Dots */}
                <div className="text-center space-y-2.5 pt-1">
                  <div>
                    <p className="text-sm font-bold text-[var(--text-secondary)]">
                      {t.auth.enterPinPrompt.replace('{role}', activeRoleLabel)}
                    </p>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      {t.auth.pinHintLength}
                    </p>
                  </div>

                  {/* Shaking Dot Indicator Bar */}
                  <div
                    key={shakeKey}
                    className={cn(
                      'flex items-center justify-center gap-3 py-3 px-4 rounded-2xl border bg-[var(--bg-input)] transition-colors',
                      pinError
                        ? 'border-[var(--accent-rose)] animate-pin-shake'
                        : isLockedOut
                          ? 'border-[var(--accent-rose-border)]'
                          : pin.length >= MIN_PIN_LENGTH
                            ? 'border-[var(--accent-volt-border)]'
                            : 'border-[var(--border-strong)]'
                    )}
                    dir="ltr"
                  >
                    {Array.from({ length: MAX_PIN_LENGTH }).map((_, idx) => {
                      const filled = idx < pin.length;
                      const isOptionalSlot = idx >= MIN_PIN_LENGTH;
                      const pop = lastTypedIndex === idx && filled;
                      return (
                        <span
                          key={`${idx}-${filled ? 'f' : 'e'}`}
                          className={cn(
                            'rounded-full transition-colors duration-100',
                            filled
                              ? cn(
                                  'h-4 w-4 bg-[var(--accent-volt)] shadow-[0_0_12px_rgba(163,230,53,0.65)]',
                                  pop && 'animate-dot-pop'
                                )
                              : isOptionalSlot
                                ? 'h-3 w-3 border border-dashed border-[var(--border-strong)]'
                                : 'h-3.5 w-3.5 border-2 border-[var(--border-strong)]'
                          )}
                        />
                      );
                    })}
                  </div>

                  {/* Error / Cooldown Message */}
                  <div className="min-h-[22px] flex items-center justify-center">
                    {isLockedOut ? (
                      <p className="text-xs font-extrabold text-[var(--accent-rose)] font-num tabular-nums flex items-center gap-1.5">
                        <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                        <span>{t.auth.lockoutBanner.replace('{s}', String(remainingSeconds))}</span>
                      </p>
                    ) : pinError ? (
                      <p className="text-xs font-extrabold text-[var(--accent-rose)]">
                        {pinError}
                      </p>
                    ) : lockoutState.failedCount > 0 && lockoutState.failedCount < MAX_FAILED_ATTEMPTS ? (
                      <p className="text-xs font-semibold text-[var(--accent-amber)]">
                        {t.auth.attemptsLeft.replace(
                          '{n}',
                          String(MAX_FAILED_ATTEMPTS - lockoutState.failedCount)
                        )}
                      </p>
                    ) : null}
                  </div>
                </div>

                {/* Tactile 56px+ Numeric Keypad */}
                <div className="grid grid-cols-3 gap-2.5" dir="ltr">
                  {KEYPAD_DIGITS.map((digit) => (
                    <button
                      key={digit}
                      type="button"
                      disabled={isLockedOut || verifying}
                      onClick={() => handleDigit(digit)}
                      className="min-h-[58px] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-2)] font-num tabular-nums text-2xl font-extrabold text-[var(--text-primary)] hover:border-[var(--accent-volt-border)] hover:bg-[var(--bg-surface-hover)] active:scale-[0.96] transition-all disabled:opacity-40 cursor-pointer"
                    >
                      {digit}
                    </button>
                  ))}

                  <button
                    type="button"
                    disabled={isLockedOut || verifying || pin.length === 0}
                    onClick={handleClear}
                    aria-label={t.auth.keyClear}
                    className="min-h-[58px] rounded-2xl border border-[var(--border-line)] bg-[var(--bg-input)] text-sm font-bold text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] active:scale-[0.96] transition-all disabled:opacity-40 cursor-pointer"
                  >
                    {t.auth.keyClear}
                  </button>

                  <button
                    type="button"
                    disabled={isLockedOut || verifying}
                    onClick={() => handleDigit('0')}
                    className="min-h-[58px] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-2)] font-num tabular-nums text-2xl font-extrabold text-[var(--text-primary)] hover:border-[var(--accent-volt-border)] hover:bg-[var(--bg-surface-hover)] active:scale-[0.96] transition-all disabled:opacity-40 cursor-pointer"
                  >
                    0
                  </button>

                  <button
                    type="button"
                    disabled={isLockedOut || verifying || pin.length === 0}
                    onClick={handleBackspace}
                    aria-label={t.auth.keyBackspace}
                    className="min-h-[58px] rounded-2xl border border-[var(--border-line)] bg-[var(--bg-input)] inline-flex items-center justify-center text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] active:scale-[0.96] transition-all disabled:opacity-40 cursor-pointer"
                  >
                    <Delete className="h-5 w-5" />
                  </button>
                </div>

                {/* Submit Button */}
                <Button
                  size="lg"
                  disabled={isLockedOut || verifying || pin.length < MIN_PIN_LENGTH}
                  onClick={() => void handleSubmitPin()}
                  className="w-full min-h-[52px] rounded-2xl text-base font-extrabold"
                >
                  <KeyRound className="h-5 w-5" />
                  <span>{verifying ? t.common.loading : t.auth.keySubmit}</span>
                </Button>

                {/* Forgot / Reset PIN link + optional offline initial setup trigger */}
                <div className="flex flex-col items-center gap-2 pt-1">
                  {!authConfig?.configured && cloudGymStatus === 'unavailable' && (
                    <button
                      type="button"
                      onClick={() => setScreenMode('setup')}
                      className="text-xs font-extrabold text-[var(--accent-cyan)] hover:text-[var(--accent-volt)] underline-offset-4 hover:underline transition-colors cursor-pointer"
                    >
                      {t.auth.setupPinsCta}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setForgotError(null);
                      setForgotTab('code');
                      setScreenMode('forgot');
                    }}
                    className="text-xs font-bold text-[var(--text-muted)] hover:text-[var(--accent-volt)] underline-offset-4 hover:underline transition-colors cursor-pointer"
                  >
                    {t.auth.forgotPinLink}
                  </button>
                </div>
              </motion.div>
            ) : screenMode === 'setup' ? (
              /* ==================== 2-STEP FIRST-RUN / RECONFIG SETUP ==================== */
              <motion.div
                key="mode-setup"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="space-y-4"
              >
                <div className="space-y-1">
                  <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
                    {t.auth.setupTitle}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                    {t.auth.setupSubtitle}
                  </p>
                </div>

                {/* 2-Step Progress Strip */}
                <div className="grid grid-cols-2 gap-2">
                  <div
                    className={cn(
                      'rounded-xl border px-3 py-2 text-xs font-extrabold flex items-center gap-2',
                      setupStep === 1
                        ? 'border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)] text-[var(--accent-cyan)]'
                        : 'border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] text-[var(--accent-volt)]'
                    )}
                  >
                    <span className="font-num tabular-nums inline-flex h-5 w-5 items-center justify-center rounded-full bg-current/15">
                      {setupStep === 2 ? <Check className="h-3 w-3" /> : '1'}
                    </span>
                    <span className="truncate">{t.auth.roleGerant}</span>
                  </div>
                  <div
                    className={cn(
                      'rounded-xl border px-3 py-2 text-xs font-extrabold flex items-center gap-2',
                      setupStep === 2
                        ? 'border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
                        : 'border-[var(--border-line)] bg-[var(--bg-surface-2)] text-[var(--text-muted)]'
                    )}
                  >
                    <span className="font-num tabular-nums inline-flex h-5 w-5 items-center justify-center rounded-full bg-current/15">
                      2
                    </span>
                    <span className="truncate">{t.auth.roleOwner}</span>
                  </div>
                </div>

                {setupStep === 1 ? (
                  <form onSubmit={handleSetupStep1Next} className="space-y-4">
                    <div className="rounded-2xl border border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)]/50 p-3.5 space-y-0.5">
                      <p className="text-sm font-extrabold text-[var(--text-primary)]">
                        {t.auth.setupStep1Title}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {t.auth.setupStep1Desc}
                      </p>
                    </div>

                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="setup-gerant-pin">{t.auth.setupNewPinLabel}</Label>
                          <button
                            type="button"
                            onClick={() => setShowSetupPins((v) => !v)}
                            className="inline-flex items-center gap-1 text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            {showSetupPins ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                        <Input
                          id="setup-gerant-pin"
                          type={showSetupPins ? 'text' : 'password'}
                          inputMode="numeric"
                          maxLength={MAX_PIN_LENGTH}
                          dir="ltr"
                          value={gerantPin}
                          onChange={(e) => setGerantPin(e.target.value.replace(/\D/g, '').slice(0, MAX_PIN_LENGTH))}
                          placeholder="••••"
                          className="font-num tabular-nums text-center tracking-[0.4em] text-xl font-extrabold h-12"
                          required
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="setup-gerant-pin-confirm">{t.auth.setupConfirmPinLabel}</Label>
                        <Input
                          id="setup-gerant-pin-confirm"
                          type={showSetupPins ? 'text' : 'password'}
                          inputMode="numeric"
                          maxLength={MAX_PIN_LENGTH}
                          dir="ltr"
                          value={gerantPinConfirm}
                          onChange={(e) =>
                            setGerantPinConfirm(e.target.value.replace(/\D/g, '').slice(0, MAX_PIN_LENGTH))
                          }
                          placeholder="••••"
                          className="font-num tabular-nums text-center tracking-[0.4em] text-xl font-extrabold h-12"
                          required
                        />
                      </div>
                    </div>

                    {setupError && (
                      <p className="text-xs font-extrabold text-[var(--accent-rose)]">{setupError}</p>
                    )}

                    <Button type="submit" size="lg" className="w-full min-h-[50px] rounded-2xl">
                      <span>{t.auth.setupNextStep}</span>
                      <NextArrow className="h-4.5 w-4.5" />
                    </Button>
                  </form>
                ) : (
                  <form onSubmit={handleSetupSave} className="space-y-4">
                    <div className="rounded-2xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)]/50 p-3.5 space-y-0.5">
                      <p className="text-sm font-extrabold text-[var(--text-primary)]">
                        {t.auth.setupStep2Title}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {t.auth.setupStep2Desc}
                      </p>
                    </div>

                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="setup-owner-pin">{t.auth.setupNewPinLabel}</Label>
                          <button
                            type="button"
                            onClick={() => setShowSetupPins((v) => !v)}
                            className="inline-flex items-center gap-1 text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            {showSetupPins ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                        <Input
                          id="setup-owner-pin"
                          type={showSetupPins ? 'text' : 'password'}
                          inputMode="numeric"
                          maxLength={MAX_PIN_LENGTH}
                          dir="ltr"
                          value={ownerPin}
                          onChange={(e) => setOwnerPin(e.target.value.replace(/\D/g, '').slice(0, MAX_PIN_LENGTH))}
                          placeholder="••••"
                          className="font-num tabular-nums text-center tracking-[0.4em] text-xl font-extrabold h-12"
                          required
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="setup-owner-pin-confirm">{t.auth.setupConfirmPinLabel}</Label>
                        <Input
                          id="setup-owner-pin-confirm"
                          type={showSetupPins ? 'text' : 'password'}
                          inputMode="numeric"
                          maxLength={MAX_PIN_LENGTH}
                          dir="ltr"
                          value={ownerPinConfirm}
                          onChange={(e) =>
                            setOwnerPinConfirm(e.target.value.replace(/\D/g, '').slice(0, MAX_PIN_LENGTH))
                          }
                          placeholder="••••"
                          className="font-num tabular-nums text-center tracking-[0.4em] text-xl font-extrabold h-12"
                          required
                        />
                      </div>
                    </div>

                    {ownerPin.length >= 4 && ownerPin === gerantPin && (
                      <p className="text-xs font-semibold text-[var(--accent-amber)] flex items-center gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>{t.auth.setupSamePinWarning}</span>
                      </p>
                    )}

                    {setupError && (
                      <p className="text-xs font-extrabold text-[var(--accent-rose)]">{setupError}</p>
                    )}

                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="lg"
                        onClick={() => {
                          setSetupError(null);
                          setSetupStep(1);
                        }}
                        className="rounded-2xl"
                      >
                        <BackArrow className="h-4 w-4" />
                        <span>{t.auth.setupBackStep}</span>
                      </Button>
                      <Button
                        type="submit"
                        size="lg"
                        disabled={savingSetup}
                        className="flex-1 min-h-[50px] rounded-2xl"
                      >
                        <ShieldCheck className="h-4.5 w-4.5" />
                        <span>{savingSetup ? t.common.loading : t.auth.setupSavePins}</span>
                      </Button>
                    </div>
                  </form>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-line)]">
                  {onCancelSetup ? (
                    <button
                      type="button"
                      onClick={onCancelSetup}
                      className="text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      {t.auth.setupCancelBtn}
                    </button>
                  ) : (
                    <span />
                  )}

                  {isFirstRun && (
                    <button
                      type="button"
                      onClick={() => {
                        setSkipConfirmed(false);
                        setSkipDialogOpen(true);
                      }}
                      className="text-xs font-bold text-[var(--text-muted)] hover:text-[var(--accent-amber)] underline-offset-4 hover:underline cursor-pointer"
                    >
                      {t.auth.skipPilotLink}
                    </button>
                  )}
                </div>
              </motion.div>
            ) : screenMode === 'recoveryDisplay' ? (
              /* ==================== ONE-TIME RECOVERY CODE ==================== */
              <motion.div
                key="mode-recovery-display"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="space-y-4 text-center"
              >
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent-amber-soft)] border border-[var(--accent-amber-border)] text-[var(--accent-amber)]">
                  <KeyRound className="h-7 w-7" />
                </div>

                <div className="space-y-1">
                  <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
                    {t.auth.recoveryDisplayTitle}
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {t.auth.recoveryDisplayDesc}
                  </p>
                </div>

                <div
                  dir="ltr"
                  className="rounded-2xl border-2 border-[var(--accent-volt-border)] bg-[var(--bg-input)] py-4 px-5 flex items-center justify-between gap-3"
                >
                  <code className="font-mono font-num tabular-nums text-xl sm:text-2xl font-extrabold tracking-widest text-[var(--accent-volt)] select-all">
                    {generatedRecoveryCode}
                  </code>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void handleCopyRecovery()}
                    className="shrink-0 rounded-xl"
                  >
                    {copiedCode ? (
                      <Check className="h-4 w-4 text-[var(--accent-volt)]" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                    <span>{t.auth.copyCodeBtn}</span>
                  </Button>
                </div>

                <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                  {t.auth.recoveryDisplayWarning}
                </p>

                <Button
                  size="lg"
                  onClick={() => {
                    const pins = pendingSetupPins ?? undefined;
                    setPendingSetupPins(null);
                    onUnlock('owner', pendingSavedConfig ?? undefined, pins);
                  }}
                  className="w-full min-h-[52px] rounded-2xl text-base font-extrabold"
                >
                  <CheckCircle2 className="h-5 w-5" />
                  <span>{t.auth.recoveryContinueBtn}</span>
                </Button>
              </motion.div>
            ) : (
              /* ==================== FORGOT / RESET PIN ==================== */
              <motion.div
                key="mode-forgot"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="space-y-4"
              >
                <div className="space-y-1">
                  <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
                    {t.auth.forgotTitle}
                  </h2>
                  <p className="text-xs font-semibold text-[var(--accent-volt)]">
                    {t.auth.forgotSubtitle}
                  </p>
                </div>

                {/* Switch between Recovery Code and Confirmed Local Reset */}
                <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--border-line)] bg-[var(--bg-input)] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setForgotError(null);
                      setForgotTab('code');
                    }}
                    className={cn(
                      'rounded-lg py-2 px-3 text-xs font-extrabold transition-colors cursor-pointer',
                      forgotTab === 'code'
                        ? 'bg-[var(--bg-surface-2)] text-[var(--accent-volt)] border border-[var(--accent-volt-border)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    )}
                  >
                    {t.auth.forgotTabCode}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotError(null);
                      setForgotTab('reset');
                    }}
                    className={cn(
                      'rounded-lg py-2 px-3 text-xs font-extrabold transition-colors cursor-pointer',
                      forgotTab === 'reset'
                        ? 'bg-[var(--accent-rose-soft)] text-[var(--accent-rose)] border border-[var(--accent-rose-border)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    )}
                  >
                    {t.auth.forgotTabReset}
                  </button>
                </div>

                {forgotTab === 'code' ? (
                  <form onSubmit={handleVerifyRecoveryCode} className="space-y-3.5">
                    <div className="space-y-1.5">
                      <Label htmlFor="recovery-code-input">{t.auth.recoveryCodeLabel}</Label>
                      <Input
                        key={shakeKey}
                        id="recovery-code-input"
                        dir="ltr"
                        value={recoveryInput}
                        onChange={(e) => setRecoveryInput(e.target.value.toUpperCase())}
                        placeholder={t.auth.recoveryCodePlaceholder}
                        className={cn(
                          'font-mono font-num text-center uppercase tracking-widest h-12 text-base font-extrabold',
                          forgotError && 'border-[var(--accent-rose)] animate-pin-shake'
                        )}
                        required
                      />
                    </div>
                    {forgotError && (
                      <p className="text-xs font-extrabold text-[var(--accent-rose)]">{forgotError}</p>
                    )}
                    <Button type="submit" size="lg" className="w-full min-h-[50px] rounded-2xl">
                      <KeyRound className="h-4.5 w-4.5" />
                      <span>{t.auth.verifyCodeBtn}</span>
                    </Button>
                  </form>
                ) : (
                  <form onSubmit={handleConfirmLocalReset} className="space-y-3.5">
                    <div className="rounded-2xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] p-3.5 text-xs leading-relaxed text-[var(--text-primary)] flex items-start gap-2.5">
                      <AlertTriangle className="h-4.5 w-4.5 shrink-0 text-[var(--accent-amber)] mt-0.5" />
                      <span>{t.auth.resetWarningBox}</span>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="reset-keyword-input">{t.auth.resetTypePrompt}</Label>
                      <Input
                        id="reset-keyword-input"
                        dir="ltr"
                        value={resetKeyword}
                        onChange={(e) => setResetKeyword(e.target.value.toUpperCase())}
                        placeholder={t.auth.resetTypePlaceholder}
                        className="font-mono font-num text-center uppercase tracking-widest h-11 font-extrabold"
                      />
                    </div>

                    <label className="flex items-start gap-2.5 text-xs font-semibold text-[var(--text-secondary)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={resetAck}
                        onChange={(e) => setResetAck(e.target.checked)}
                        className="h-4 w-4 mt-0.5 rounded accent-[var(--accent-rose)] shrink-0"
                      />
                      <span>{t.auth.resetAckCheckbox}</span>
                    </label>

                    <Button
                      type="submit"
                      variant="destructive"
                      size="lg"
                      disabled={resetKeyword.trim().toUpperCase() !== 'AKHLIJ' || !resetAck}
                      className="w-full min-h-[50px] rounded-2xl"
                    >
                      <RotateCcw className="h-4.5 w-4.5" />
                      <span>{t.auth.resetPinsBtn}</span>
                    </Button>
                  </form>
                )}

                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setForgotError(null);
                      setScreenMode('unlock');
                    }}
                    className="text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <BackArrow className="h-3.5 w-3.5" />
                    <span>{t.auth.backToUnlock}</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer note */}
        <p className="text-center text-xs font-medium text-[var(--text-muted)] px-2">
          {t.auth.dataSafeNote}
        </p>
      </motion.div>

      {/* Explicit Pilot Skip Confirmation Dialog */}
      <Dialog open={skipDialogOpen} onOpenChange={setSkipDialogOpen}>
        <DialogContent className="no-print max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[var(--accent-amber)]">
              <AlertTriangle className="h-5 w-5" />
              <span>{t.auth.skipConfirmTitle}</span>
            </DialogTitle>
            <DialogDescription>{t.auth.skipConfirmBody}</DialogDescription>
          </DialogHeader>

          <label className="flex items-start gap-2.5 text-sm font-semibold text-[var(--text-secondary)] cursor-pointer py-1">
            <input
              type="checkbox"
              checked={skipConfirmed}
              onChange={(e) => setSkipConfirmed(e.target.checked)}
              className="h-4.5 w-4.5 mt-0.5 rounded accent-[var(--accent-amber)] shrink-0"
            />
            <span>{t.auth.skipConfirmCheckbox}</span>
          </label>

          <DialogFooter>
            <Button variant="outline" onClick={() => setSkipDialogOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button
              disabled={!skipConfirmed}
              onClick={() => void handleConfirmSkipPilot()}
            >
              {t.auth.skipConfirmBtn}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
