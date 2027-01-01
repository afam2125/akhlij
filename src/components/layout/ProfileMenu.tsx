import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  ChevronDown,
  Globe,
  LogOut,
  Moon,
  ShieldCheck,
  Sun,
  UserRound,
} from 'lucide-react';
import type { Language, UserRole } from '@/types/gym';
import type { ThemeMode } from '@/hooks/useTheme';
import { ACCENT_THEME_OPTIONS, type AccentTheme } from '@/hooks/useAccentTheme';
import { cn } from '@/lib/utils';

interface ProfileMenuProps {
  role: UserRole;
  lang: Language;
  theme: ThemeMode;
  accent: AccentTheme;
  onToggleTheme: () => void;
  onChangeAccent: (accent: AccentTheme) => void;
  onSwitchLanguage: (lang: Language) => void;
  onLogout: () => void;
}

export const ProfileMenu: React.FC<ProfileMenuProps> = ({
  role,
  lang,
  theme,
  accent,
  onToggleTheme,
  onChangeAccent,
  onSwitchLanguage,
  onLogout,
}) => {
  const isAr = lang === 'ar';
  const isOwner = role === 'owner';
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocMouseDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const roleLabel = isOwner
    ? isAr
      ? 'المالك'
      : 'Propriétaire'
    : isAr
      ? 'المسير'
      : 'Gérant';

  const roleSub = isOwner
    ? isAr
      ? 'مراقبة وتقارير فقط'
      : 'Lecture seule'
    : isAr
      ? 'صلاحية كاملة'
      : 'Accès complet';

  const RoleIcon = isOwner ? ShieldCheck : UserRound;

  return (
    <div ref={menuRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={roleLabel}
        className={cn(
          'inline-flex h-10 sm:h-10.5 items-center gap-2 rounded-xl border px-2.5 sm:px-3 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap',
          open
            ? 'border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
            : 'border-[var(--border-strong)] bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:border-[var(--accent-primary-border)]'
        )}
      >
        <span
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[var(--accent-primary-ink)]"
          style={{ backgroundColor: 'var(--accent-primary)' }}
        >
          <RoleIcon className="h-3.5 w-3.5" />
        </span>
        <span className="hidden sm:inline">{roleLabel}</span>
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 opacity-70 transition-transform duration-150 shrink-0',
            open && 'rotate-180'
          )}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="absolute top-full mt-2 end-0 z-50 w-[min(272px,calc(100vw-1.5rem))] rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-2 shadow-[var(--shadow-popover)] space-y-1.5"
          >
            {/* Account Header */}
            <div className="flex items-center gap-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-line)] px-3 py-2.5">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--accent-primary-ink)]"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                <RoleIcon className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-[var(--text-primary)] truncate leading-tight">
                  {roleLabel}
                </p>
                <p className="text-[11px] font-semibold text-[var(--text-muted)] truncate mt-0.5">
                  {roleSub}
                </p>
              </div>
            </div>

            {/* 1. Dark / Light Mode Toggle */}
            <button
              type="button"
              role="menuitem"
              onClick={onToggleTheme}
              className="w-full min-h-[42px] flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                {theme === 'dark' ? (
                  <Moon className="h-4 w-4 text-[var(--accent-primary)]" />
                ) : (
                  <Sun className="h-4 w-4 text-[var(--accent-amber)]" />
                )}
                <span>{isAr ? 'المظهر' : 'Apparence'}</span>
              </span>
              <span className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-2.5 py-1 text-[11px] font-extrabold text-[var(--text-secondary)]">
                {theme === 'dark'
                  ? isAr
                    ? 'داكن'
                    : 'Sombre'
                  : isAr
                    ? 'فاتح'
                    : 'Clair'}
              </span>
            </button>

            {/* 2. 3-Dot Accent Theme Switcher (Role-Scoped) */}
            <div className="rounded-xl px-3 py-2 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold text-[var(--text-muted)]">
                <span>{isAr ? 'لون الواجهة' : 'Couleur du thème'}</span>
                <span className="text-[10px] font-semibold">
                  {isAr ? (isOwner ? 'خاص بالمالك' : 'خاص بالمسير') : roleLabel}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                {ACCENT_THEME_OPTIONS.map((opt) => {
                  const selected = accent === opt.key;
                  const label = isAr ? opt.labelAr : opt.labelFr;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      role="menuitemradio"
                      aria-checked={selected}
                      onClick={() => onChangeAccent(opt.key)}
                      title={label}
                      className={cn(
                        'flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl border px-2 text-[11px] font-bold transition-all cursor-pointer',
                        selected
                          ? 'border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--text-primary)]'
                          : 'border-[var(--border-line)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-4 w-4 shrink-0 items-center justify-center rounded-full',
                          selected && 'ring-2 ring-[var(--text-primary)]/25'
                        )}
                        style={{ backgroundColor: opt.swatchHex }}
                        aria-hidden="true"
                      >
                        {selected && (
                          <Check
                            className={cn(
                              'h-2.5 w-2.5 stroke-[3]',
                              opt.key === 'gold' ? 'text-[#090d14]' : 'text-white'
                            )}
                          />
                        )}
                      </span>
                      <span className="truncate">{opt.labelFr}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. AR / FR Language Switcher */}
            <div className="flex items-center justify-between gap-2 rounded-xl px-3 py-2">
              <span className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                <Globe className="h-4 w-4 text-[var(--text-muted)]" />
                <span>{isAr ? 'اللغة' : 'Langue'}</span>
              </span>
              <div
                role="group"
                aria-label={isAr ? 'تبديل اللغة' : 'Changer de langue'}
                className="inline-flex items-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-2)] p-0.5"
              >
                {(['ar', 'fr'] as Language[]).map((code) => {
                  const selected = lang === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => onSwitchLanguage(code)}
                      className={cn(
                        'px-2.5 py-1 text-[11px] font-extrabold font-num rounded-md transition-colors cursor-pointer uppercase',
                        selected
                          ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-ink)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      )}
                    >
                      {code}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. Logout */}
            <div className="pt-1 border-t border-[var(--border-line)]">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onLogout();
                }}
                className="w-full min-h-[42px] flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-extrabold text-[var(--accent-rose)] hover:bg-[var(--accent-rose-soft)] transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>{isAr ? 'خروج' : 'Déconnexion'}</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
