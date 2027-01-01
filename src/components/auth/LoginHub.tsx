import React, { useState } from 'react';
import {
  KeyRound,
  Moon,
  ShieldCheck,
  Sun,
  UserCheck,
} from 'lucide-react';
import type { Language } from '@/types/gym';
import type { ThemeMode } from '@/hooks/useTheme';
import { AkhlijLogo } from '@/components/shared/AkhlijLogo';
import { GYM_NAMES } from '@/config/gym';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

type RoleHint = 'owner' | 'gerant';

interface LoginHubProps {
  lang: Language;
  theme: ThemeMode;
  accessKeyInput: string;
  loginError: string | null;
  loginSubmitting: boolean;
  onChangeAccessKey: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onSwitchLanguage: (next: Language) => void;
  onToggleTheme: () => void;
}

export const LoginHub: React.FC<LoginHubProps> = ({
  lang,
  theme,
  accessKeyInput,
  loginError,
  loginSubmitting,
  onChangeAccessKey,
  onSubmit,
  onSwitchLanguage,
  onToggleTheme,
}) => {
  const isAr = lang === 'ar';
  const isDark = theme === 'dark';
  const [roleHint, setRoleHint] = useState<RoleHint>('gerant');

  return (
    <div
      className={cn(
        'relative min-h-screen w-full max-w-full overflow-x-hidden flex flex-col justify-between p-4 sm:p-6 transition-colors duration-300',
        isDark
          ? 'bg-gradient-to-b from-[#0B0E14] via-[#12153B] to-[#0B0E14] text-[#F8FAFC]'
          : 'bg-gradient-to-b from-[#F5F6FA] via-[#FFFFFF] to-[#EAEFF8] text-[#12153B]'
      )}
    >
      {/* Pure CSS/SVG subtle athletic geometric background + radial gold glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div
          className={cn(
            'absolute -top-28 left-1/2 h-[380px] w-[520px] -translate-x-1/2 rounded-full blur-3xl',
            isDark ? 'bg-[#D4AF37]/16' : 'bg-[#D4AF37]/14'
          )}
        />
        <div
          className={cn(
            'absolute -bottom-32 right-0 h-[300px] w-[360px] rounded-full blur-3xl',
            isDark ? 'bg-[#10B981]/10' : 'bg-[#10B981]/10'
          )}
        />
        <svg
          className={cn(
            'absolute inset-0 h-full w-full',
            isDark ? 'opacity-[0.045]' : 'opacity-[0.055]'
          )}
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <pattern
              id="akhlij-auth-grid"
              width="36"
              height="36"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M36 0H0V36"
                fill="none"
                stroke={isDark ? '#10B981' : '#0F172A'}
                strokeWidth="0.9"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#akhlij-auth-grid)" />
        </svg>
      </div>

      {/* Top Corner Controls: Language Switch + Dark/Light Toggle */}
      <header className="relative z-10 flex w-full items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => onSwitchLanguage(isAr ? 'fr' : 'ar')}
          aria-label={isAr ? 'تبديل اللغة إلى الفرنسية' : 'Passer en arabe'}
          className={cn(
            'inline-flex h-9 items-center justify-center rounded-xl border px-3 text-xs font-extrabold uppercase backdrop-blur-md transition-colors cursor-pointer',
            isDark
              ? 'border-[#334155] bg-[#1E293B]/75 text-[#CBD5E1] hover:border-[#10B981]/60 hover:text-white'
              : 'border-[#CBD5E1] bg-white/80 text-[#334155] hover:border-[#10B981] hover:text-[#0F172A]'
          )}
        >
          {isAr ? 'FR' : 'AR'}
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isAr ? 'تبديل المظهر' : 'Changer le thème'}
          className={cn(
            'inline-flex h-9 w-9 items-center justify-center rounded-xl border backdrop-blur-md transition-colors cursor-pointer',
            isDark
              ? 'border-[#334155] bg-[#1E293B]/75 text-[#CBD5E1] hover:border-[#10B981]/60 hover:text-white'
              : 'border-[#CBD5E1] bg-white/80 text-[#334155] hover:border-[#10B981] hover:text-[#0F172A]'
          )}
        >
          {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </header>

      {/* Center Frosted Glass Hero Auth Card */}
      <main className="relative z-10 mx-auto my-auto flex w-full max-w-[390px] flex-col items-center py-6">
        <div
          className={cn(
            'w-full rounded-3xl border p-6 sm:p-7 backdrop-blur-md shadow-2xl space-y-5',
            isDark
              ? 'border-[#D4AF37]/30 bg-[#151936]/82 shadow-black/50'
              : 'border-[#E4E7F0] bg-white/95 shadow-[#12153B]/10'
          )}
        >
          {/* Logo & Brand Wordmark */}
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="rounded-2xl shadow-[0_0_28px_rgba(212,175,55,0.28)]">
              <AkhlijLogo size={80} variant="badge" />
            </div>

            <div className="space-y-1">
              <h1
                dir="ltr"
                className={cn(
                  'text-[22px] font-black tracking-tight leading-tight',
                  isDark ? 'text-[#F8FAFC]' : 'text-[#12153B]'
                )}
              >
                {GYM_NAMES.fr}
              </h1>
              <p
                dir="rtl"
                className={cn(
                  'text-[15px] font-extrabold leading-tight',
                  isDark ? 'text-[#D4AF37]' : 'text-[#9E7812]'
                )}
              >
                {GYM_NAMES.ar}
              </p>
              <p
                className={cn(
                  'pt-0.5 text-xs font-semibold',
                  isDark ? 'text-[#94A3B8]' : 'text-[#64748B]'
                )}
              >
                {isAr ? 'نظام تدبير القاعة' : 'Gestion du club'}
              </p>
            </div>
          </div>

          {/* Segmented Role Pills (visual selector — server verifies OWNER_KEY / GERANT_KEY) */}
          <div
            role="radiogroup"
            aria-label={isAr ? 'اختيار الصفة' : 'Choisir le rôle'}
            className={cn(
              'grid grid-cols-2 gap-1.5 rounded-2xl border p-1',
              isDark
                ? 'border-[#334155] bg-[#0F172A]/85'
                : 'border-[#CBD5E1] bg-[#F1F5F9]'
            )}
          >
            <button
              type="button"
              role="radio"
              aria-checked={roleHint === 'gerant'}
              onClick={() => setRoleHint('gerant')}
              className={cn(
                'flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs font-extrabold transition-all cursor-pointer min-w-0',
                roleHint === 'gerant'
                  ? 'bg-[#D4AF37] text-[#12153B] shadow-sm'
                  : isDark
                    ? 'text-[#94A3B8] hover:text-white'
                    : 'text-[#64748B] hover:text-[#12153B]'
              )}
            >
              <UserCheck className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{isAr ? 'المسيّر' : 'Gérant'}</span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={roleHint === 'owner'}
              onClick={() => setRoleHint('owner')}
              className={cn(
                'flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs font-extrabold transition-all cursor-pointer min-w-0',
                roleHint === 'owner'
                  ? 'bg-[#D4AF37] text-[#12153B] shadow-sm'
                  : isDark
                    ? 'text-[#94A3B8] hover:text-white'
                    : 'text-[#64748B] hover:text-[#12153B]'
              )}
            >
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{isAr ? 'المالك' : 'Propriétaire'}</span>
            </button>
          </div>

          {/* Access Key Login Form */}
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label
                htmlFor="access-key-input"
                className={cn(
                  'flex items-center gap-1.5 text-xs font-extrabold',
                  isDark ? 'text-[#CBD5E1]' : 'text-[#334155]'
                )}
              >
                <KeyRound className="h-3.5 w-3.5 text-[#D4AF37] shrink-0" />
                <span>
                  {roleHint === 'owner'
                    ? isAr
                      ? 'مفتاح دخول المالك'
                      : 'Clé d’accès Propriétaire'
                    : isAr
                      ? 'مفتاح دخول المسيّر'
                      : 'Clé d’accès Gérant'}
                </span>
              </Label>
              <Input
                id="access-key-input"
                type="password"
                dir="ltr"
                value={accessKeyInput}
                onChange={(e) => onChangeAccessKey(e.target.value)}
                placeholder="••••••••"
                autoFocus
                required
                className={cn(
                  'h-12 rounded-xl text-base font-mono focus-visible:border-[#D4AF37] focus-visible:ring-[#D4AF37]/25',
                  isDark
                    ? 'border-[#2E3666] bg-[#0D1024] text-[#F8FAFC]'
                    : 'border-[#CDD3E3] bg-[#F8F9FC] text-[#12153B]'
                )}
              />
              {loginError && (
                <p className="text-xs font-bold text-[#EF4444]">{loginError}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={!accessKeyInput.trim() || loginSubmitting}
              className="flex h-12 w-full items-center justify-center rounded-xl bg-[#12153B] border border-[#D4AF37]/75 px-4 text-[15px] font-black text-[#F5DC7F] shadow-[0_8px_24px_rgba(18,21,59,0.32)] transition-colors hover:bg-[#1B2058] active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {loginSubmitting
                ? isAr
                  ? 'جاري التحقق...'
                  : 'Vérification...'
                : isAr
                  ? 'تسجيل الدخول'
                  : 'Connexion'}
            </button>
          </form>

          <p
            className={cn(
              'text-center text-[11px] font-semibold',
              isDark ? 'text-[#94A3B8]' : 'text-[#64748B]'
            )}
          >
            {isAr
              ? 'يُحفظ المفتاح على هذا الجهاز للدخول السريع.'
              : 'La clé reste enregistrée sur cet appareil.'}
          </p>
        </div>
      </main>

      {/* Lightweight Footer Note */}
      <footer className="relative z-10 py-2 text-center">
        <p
          dir="ltr"
          className={cn(
            'text-[11px] font-bold tracking-wide',
            isDark ? 'text-[#64748B]' : 'text-[#64748B]'
          )}
        >
          Salle de sport Akhlij · PWA
        </p>
      </footer>
    </div>
  );
};
