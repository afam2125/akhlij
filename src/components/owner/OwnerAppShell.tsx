import React, { useEffect, useState } from 'react';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Globe,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  Settings as SettingsIcon,
  Sun,
  Users,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  CashCloseout,
  DemoCounts,
  Expense,
  Language,
  MemberWithSummary,
  Payment,
} from '@/types/gym';
import type { Translations } from '@/lib/i18n';
import { todayISO } from '@/lib/business-logic';
import { formatMonthLabel, shiftMonthKey } from '@/lib/owner-utils';
import { AkhlijLogo } from '@/components/shared/AkhlijLogo';
import { OwnerTodayTab } from '@/components/owner/OwnerTodayTab';
import { OwnerTreasuryTab } from '@/components/owner/OwnerTreasuryTab';
import { OwnerPeopleTab } from '@/components/owner/OwnerPeopleTab';
import { GymSettingsModal } from '@/components/modals/GymSettingsModal';
import { cn } from '@/lib/utils';

type OwnerTab = 'today' | 'treasury' | 'people';

interface OwnerAppShellProps {
  lang: Language;
  theme: 'dark' | 'light';
  t: Translations;
  onSwitchLanguage: (next: Language) => void;
  onToggleTheme: () => void;
  onLogout: () => void;
  members: MemberWithSummary[];
  payments: Payment[];
  expenses: Expense[];
  cashCloseouts: CashCloseout[];
  demoCounts: DemoCounts;
  loadError: string | null;
  refreshing: boolean;
  initialLoading?: boolean;
  onRefresh: () => void;
  isOffline: boolean;
}

export const OwnerAppShell: React.FC<OwnerAppShellProps> = ({
  lang,
  theme,
  t,
  onSwitchLanguage,
  onToggleTheme,
  onLogout,
  members,
  payments,
  expenses,
  cashCloseouts,
  demoCounts,
  loadError,
  refreshing,
  initialLoading = false,
  onRefresh,
  isOffline,
}) => {
  const isAr = lang === 'ar';
  const currentMonthKey = todayISO().slice(0, 7);

  const [activeTab, setActiveTab] = useState<OwnerTab>('today');
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const monthLabel = formatMonthLabel(selectedMonth, lang);

  // Lock body scroll ONLY while the mobile slide-out drawer is open
  useEffect(() => {
    if (!drawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [drawerOpen]);

  // Close drawer on Escape
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const tabs: Array<{
    id: OwnerTab;
    label: string;
    Icon: React.ComponentType<{ className?: string; fill?: string; strokeWidth?: number }>;
  }> = [
    { id: 'today', label: isAr ? 'اليوم' : 'Vue', Icon: Activity },
    { id: 'treasury', label: isAr ? 'الصندوق' : 'Caisse', Icon: Wallet },
    { id: 'people', label: isAr ? 'الأشخاص' : 'Personnes', Icon: Users },
  ];

  const tabHeaderTitle =
    activeTab === 'today'
      ? isAr
        ? 'مرحباً، السيد أقبلي'
        : 'Bonjour, M. Akabli'
      : activeTab === 'treasury'
        ? isAr
          ? 'الصندوق والاتجاهات'
          : 'Caisse & Tendances'
        : isAr
          ? 'الطاقم والمشتركون'
          : 'Équipe & Membres';

  const handleSelectLanguage = (next: Language) => {
    onSwitchLanguage(next);
    setDrawerOpen(false);
  };

  const handleMonthStep = (delta: number) => {
    setSelectedMonth((prev) => shiftMonthKey(prev, delta));
  };

  const handleMonthInput = (val: string) => {
    if (/^\d{4}-\d{2}$/.test(val)) {
      setSelectedMonth(val);
      setDrawerOpen(false);
    }
  };

  const handleJumpCurrentMonth = () => {
    setSelectedMonth(currentMonthKey);
    setDrawerOpen(false);
  };

  const handleDrawerLogout = () => {
    setDrawerOpen(false);
    onLogout();
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      {/* Slim Sticky Top Bar */}
      <header className="sticky top-0 z-30 h-[60px] w-full shrink-0 border-b border-[var(--border-line)] bg-[var(--bg-header)] backdrop-blur-md">
        <div className="mx-auto flex h-full w-full max-w-5xl items-center justify-between gap-2 px-3 sm:px-5">
          {/* Leading cluster: hamburger (mobile) + compact greeting/title */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={isAr ? 'فتح القائمة' : 'Ouvrir le menu'}
              className="md:hidden flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--text-primary)] active:scale-95 transition-transform cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <AkhlijLogo size={32} variant="badge" />
            <div className="min-w-0 leading-tight">
              <h1 className="truncate text-[15px] sm:text-base font-black text-[var(--text-primary)]">
                {tabHeaderTitle}
              </h1>
              <p className="hidden sm:block truncate text-[11px] font-semibold text-[var(--text-muted)]">
                {t.brandName}
              </p>
            </div>
          </div>

          {/* Desktop 3-tab horizontal navigation */}
          <nav
            aria-label={isAr ? 'التنقل الرئيسي' : 'Navigation principale'}
            className="hidden md:flex items-center gap-1 rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-1 shrink-0"
          >
            {tabs.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={cn(
                    'flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition-colors cursor-pointer',
                    active
                      ? 'border border-[#D4AF37]/50 bg-[#12153B] text-[#F5DC7F]'
                      : 'border border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={active ? 2.6 : 2} />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          {/* Trailing cluster: Month pill + desktop utility controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Month pill (taps open drawer on mobile; steppers on desktop) */}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="md:hidden inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-extrabold text-[var(--text-primary)] whitespace-nowrap cursor-pointer"
            >
              <span>{monthLabel}</span>
            </button>

            <div className="hidden md:flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1 py-0.5">
              <button
                type="button"
                onClick={() => handleMonthStep(isAr ? 1 : -1)}
                aria-label={isAr ? 'الشهر التالي' : 'Mois précédent'}
                className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-1.5 text-xs font-extrabold text-[var(--text-primary)] whitespace-nowrap">
                {monthLabel}
              </span>
              <button
                type="button"
                onClick={() => handleMonthStep(isAr ? -1 : 1)}
                aria-label={isAr ? 'الشهر السابق' : 'Mois suivant'}
                className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              aria-label={isAr ? 'تحديث البيانات' : 'Actualiser'}
              className="hidden md:flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isAr ? 'تبديل المظهر' : 'Changer le thème'}
              className="hidden md:flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => onSwitchLanguage(isAr ? 'fr' : 'ar')}
              className="hidden md:inline-flex h-9 items-center justify-center rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface)] px-2.5 text-xs font-extrabold uppercase text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {isAr ? 'FR' : 'AR'}
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label={isAr ? 'إعدادات القاعة' : 'Paramètres du club'}
              title={isAr ? 'إعدادات القاعة' : 'Paramètres du club'}
              className="hidden md:flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <SettingsIcon className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onLogout}
              aria-label={isAr ? 'تسجيل الخروج' : 'Déconnexion'}
              className="hidden md:flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--accent-rose)] hover:bg-[var(--accent-rose-soft)] cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Minimal Mobile Slide-Out Sidebar Drawer (secondary controls only, NO duplicate tab links) */}
      <div
        className={cn(
          'md:hidden fixed inset-0 z-50 transition-opacity duration-200',
          drawerOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        )}
        aria-hidden={!drawerOpen}
      >
        {/* Darkened Backdrop */}
        <div
          className="absolute inset-0 bg-[var(--bg-overlay)] backdrop-blur-[2px]"
          onClick={() => setDrawerOpen(false)}
        />

        {/* Slide Panel: right edge in AR (RTL), left edge in FR (LTR) */}
        <aside
          role="dialog"
          aria-modal="true"
          aria-label={isAr ? 'الإعدادات السريعة' : 'Options rapides'}
          className={cn(
            'absolute inset-y-0 flex w-[280px] max-w-[82vw] flex-col bg-[var(--bg-surface)] shadow-2xl transition-transform duration-200 ease-out',
            isAr
              ? 'right-0 border-l border-[var(--border-line)]'
              : 'left-0 border-r border-[var(--border-line)]',
            drawerOpen
              ? 'translate-x-0'
              : isAr
                ? 'translate-x-full'
                : '-translate-x-full'
          )}
        >
          {/* Drawer Header */}
          <div className="flex h-[60px] items-center justify-between gap-2 border-b border-[var(--border-line)] px-4 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <AkhlijLogo size={32} variant="badge" />
              <div className="min-w-0 leading-tight">
                <p className="truncate text-xs font-black text-[var(--text-primary)]">
                  {isAr ? 'مرحباً، السيد أقبلي' : 'Bonjour, M. Akabli'}
                </p>
                <p className="truncate text-[10px] font-semibold text-[var(--text-muted)]" dir="ltr">
                  Salle de sport Akhlij
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label={t.common.close}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Drawer Body: Secondary Controls Only */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
            {/* 1. Language Switch */}
            <div className="space-y-2">
              <p className="flex items-center gap-1.5 text-[11px] font-extrabold text-[var(--text-muted)]">
                <Globe className="h-3.5 w-3.5" />
                <span>{isAr ? 'اللغة' : 'Langue'}</span>
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleSelectLanguage('ar')}
                  className={cn(
                    'rounded-xl border px-3 py-2.5 text-xs font-extrabold transition-colors cursor-pointer',
                    lang === 'ar'
                      ? 'border-[var(--accent-volt)] bg-[var(--accent-volt)] text-[var(--accent-volt-ink)]'
                      : 'border-[var(--border-strong)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)]'
                  )}
                >
                  العربية (RTL)
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectLanguage('fr')}
                  className={cn(
                    'rounded-xl border px-3 py-2.5 text-xs font-extrabold transition-colors cursor-pointer',
                    lang === 'fr'
                      ? 'border-[var(--accent-volt)] bg-[var(--accent-volt)] text-[var(--accent-volt-ink)]'
                      : 'border-[var(--border-strong)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)]'
                  )}
                >
                  Français (LTR)
                </button>
              </div>
            </div>

            {/* 2. Quick Month / Date Selector */}
            <div className="space-y-2">
              <p className="text-[11px] font-extrabold text-[var(--text-muted)]">
                {isAr ? 'الشهر المحدد' : 'Mois sélectionné'}
              </p>
              <div className="flex items-center justify-between gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-2)] p-1.5">
                <button
                  type="button"
                  onClick={() => handleMonthStep(isAr ? 1 : -1)}
                  aria-label={isAr ? 'الشهر التالي' : 'Mois précédent'}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-surface)] text-[var(--text-primary)] cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="truncate text-xs font-black text-[var(--text-primary)]">
                  {monthLabel}
                </span>
                <button
                  type="button"
                  onClick={() => handleMonthStep(isAr ? -1 : 1)}
                  aria-label={isAr ? 'الشهر السابق' : 'Mois suivant'}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-surface)] text-[var(--text-primary)] cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <input
                type="month"
                dir="ltr"
                value={selectedMonth}
                onChange={(e) => handleMonthInput(e.target.value)}
                aria-label={isAr ? 'اختر شهراً' : 'Choisir un mois'}
                className="h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-3 text-xs font-bold text-[var(--text-primary)]"
              />

              {selectedMonth !== currentMonthKey && (
                <button
                  type="button"
                  onClick={handleJumpCurrentMonth}
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-extrabold text-[var(--accent-volt)] cursor-pointer"
                >
                  {isAr ? 'العودة إلى الشهر الحالي' : 'Revenir au mois en cours'}
                </button>
              )}
            </div>

            {/* 3. Theme + Refresh compact row */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  onToggleTheme();
                  setDrawerOpen(false);
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-3 py-2.5 text-xs font-extrabold text-[var(--text-secondary)] cursor-pointer"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="h-3.5 w-3.5 shrink-0" />
                    <span>{isAr ? 'فاتح' : 'Clair'}</span>
                  </>
                ) : (
                  <>
                    <Moon className="h-3.5 w-3.5 shrink-0" />
                    <span>{isAr ? 'داكن' : 'Sombre'}</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  onRefresh();
                  setDrawerOpen(false);
                }}
                disabled={refreshing}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-3 py-2.5 text-xs font-extrabold text-[var(--text-secondary)] cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={cn('h-3.5 w-3.5 shrink-0', refreshing && 'animate-spin')} />
                <span>{isAr ? 'تحديث' : 'Actualiser'}</span>
              </button>
            </div>

            {/* 4. is_demo Data Indicator Badge (if active) */}
            {demoCounts.total > 0 && (
              <div className="rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] px-3.5 py-2.5 space-y-0.5">
                <p className="text-xs font-black text-[var(--accent-amber)]">
                  {isAr ? 'بيانات تجريبية نشطة' : 'Données de démonstration'}
                </p>
                <p className="text-[11px] font-semibold text-[var(--text-secondary)] font-num tabular-nums">
                  {isAr
                    ? `${demoCounts.total} سجل تجريبي (is_demo)`
                    : `${demoCounts.total} enregistrements test (is_demo)`}
                </p>
              </div>
            )}

            {/* 5. Gym & Receipt Settings */}
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                setSettingsOpen(true);
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-3 py-2.5 text-xs font-extrabold text-[var(--text-primary)] cursor-pointer"
            >
              <SettingsIcon className="h-4 w-4 shrink-0 text-[var(--accent-volt)]" />
              <span>{isAr ? 'إعدادات القاعة' : 'Paramètres'}</span>
            </button>

            {/* 5. Sign Out / Switch Role */}
            <button
              type="button"
              onClick={handleDrawerLogout}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] px-3 py-3 text-xs font-black text-[var(--accent-rose)] cursor-pointer"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span>
                {isAr ? 'تسجيل الخروج / تغيير الحساب' : 'Déconnexion / Changer de rôle'}
              </span>
            </button>
          </div>

          {/* Drawer Footer: Lightweight App Version */}
          <div className="border-t border-[var(--border-line)] px-4 py-3 text-center shrink-0">
            <p className="text-[11px] font-semibold text-[var(--text-muted)]" dir="ltr">
              Salle de sport Akhlij · v2.4
            </p>
          </div>
        </aside>
      </div>

      {/* Single Vertical Scroll Container (<main>) */}
      <main className="flex-1 w-full min-w-0 overflow-x-hidden px-3.5 sm:px-6 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] md:pb-8">
        {/* Subtle offline / error alerts */}
        {(isOffline || loadError) && (
          <div className="mx-auto mb-3.5 w-full max-w-3xl space-y-2">
            {isOffline && (
              <div className="flex items-center gap-2 rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] px-3.5 py-2.5 text-xs font-bold text-[var(--accent-amber)]">
                <WifiOff className="h-4 w-4 shrink-0" />
                <span>
                  {isAr
                    ? 'أنت غير متصل بالإنترنت — البيانات المعروضة قد لا تكون محدثة.'
                    : 'Hors ligne — les données affichées peuvent ne pas être à jour.'}
                </span>
              </div>
            )}
            {loadError && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] px-3.5 py-2.5 text-xs font-bold text-[var(--accent-rose)]">
                <span className="truncate">{loadError}</span>
                <button
                  type="button"
                  onClick={onRefresh}
                  className="shrink-0 underline font-extrabold cursor-pointer"
                >
                  {isAr ? 'إعادة' : 'Réessayer'}
                </button>
              </div>
            )}
          </div>
        )}

        {activeTab === 'today' && (
          <OwnerTodayTab
            selectedMonth={selectedMonth}
            members={members}
            payments={payments}
            expenses={expenses}
            lang={lang}
            t={t}
            loading={initialLoading}
          />
        )}

        {activeTab === 'treasury' && (
          <OwnerTreasuryTab
            selectedMonth={selectedMonth}
            payments={payments}
            expenses={expenses}
            cashCloseouts={cashCloseouts}
            lang={lang}
          />
        )}

        {activeTab === 'people' && (
          <OwnerPeopleTab
            selectedMonth={selectedMonth}
            members={members}
            lang={lang}
            t={t}
          />
        )}
      </main>

      {/* Fixed 3-Tab Bottom Navigation Bar (mobile only, mirrored in RTL/LTR) */}
      <nav
        aria-label={isAr ? 'شريط التنقل السفلي' : 'Navigation inférieure'}
        className="md:hidden fixed bottom-0 inset-x-0 z-40 min-h-[64px] border-t border-[var(--border-line)] bg-[var(--bg-header)] backdrop-blur-md pb-[env(safe-area-inset-bottom,0px)]"
      >
        <div className="grid grid-cols-3 h-[64px] w-full">
          {tabs.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex flex-col items-center justify-center gap-1 px-2 transition-colors cursor-pointer min-w-0',
                  active
                    ? 'text-[#12153B] dark:text-[#F5DC7F]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                )}
              >
                {/* Subtle top active indicator */}
                {active && (
                  <span
                    className="absolute top-0 inset-x-6 h-[3px] rounded-b-full bg-[#D4AF37]"
                    aria-hidden="true"
                  />
                )}
                <span
                  className={cn(
                    'flex h-8 w-12 items-center justify-center rounded-full transition-colors',
                    active && 'bg-[#D4AF37]/16'
                  )}
                >
                  <Icon
                    className="h-5 w-5"
                    fill={active && id !== 'today' ? 'currentColor' : 'none'}
                    strokeWidth={active ? 2.5 : 1.9}
                  />
                </span>
                <span
                  className={cn(
                    'text-[11px] leading-none truncate max-w-full',
                    active ? 'font-black' : 'font-semibold'
                  )}
                >
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <GymSettingsModal
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        lang={lang}
      />
    </div>
  );
};
