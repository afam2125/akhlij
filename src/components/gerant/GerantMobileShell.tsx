import React, { useEffect, useMemo, useState } from 'react';
import {
  Globe,
  Home,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings as SettingsIcon,
  Sun,
  Users,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  CashCloseout,
  CheckIn,
  DemoCounts,
  Expense,
  Language,
  MemberWithSummary,
  Payment,
} from '@/types/gym';
import type { Translations } from '@/lib/i18n';
import type { ExpenseQuickChip } from '@/lib/expense-buckets';
import { todayISO } from '@/lib/business-logic';
import { formatMonthShort } from '@/lib/owner-utils';
import { AkhlijLogo } from '@/components/shared/AkhlijLogo';
import { GerantTodayTab } from '@/components/gerant/GerantTodayTab';
import {
  GerantMembersTab,
  type GerantMemberFilter,
} from '@/components/gerant/GerantMembersTab';
import { GerantTreasuryTab } from '@/components/gerant/GerantTreasuryTab';
import { cn } from '@/lib/utils';

type GerantMobileTab = 'today' | 'members' | 'caisse';

interface GerantMobileShellProps {
  lang: Language;
  theme: 'dark' | 'light';
  t: Translations;
  onSwitchLanguage: (next: Language) => void;
  onToggleTheme: () => void;
  onLogout: () => void;
  onOpenGymSettings: () => void;
  members: MemberWithSummary[];
  payments: Payment[];
  expenses: Expense[];
  checkins: CheckIn[];
  cashCloseouts: CashCloseout[];
  openingFloatMAD: number;
  demoCounts: DemoCounts;
  loadError: string | null;
  isOffline: boolean;
  onRefresh: () => Promise<void>;
  onAddMember: () => void;
  onQuickRenew: () => void;
  onRenewMember: (member: MemberWithSummary) => void;
  onPayInsurance: (member: MemberWithSummary) => void;
  onOpenMemberDetail: (member: MemberWithSummary) => void;
  onOpenReceipt: (payment: Payment, member: MemberWithSummary) => void;
  onOpenExpense: (chip: ExpenseQuickChip) => void;
  onOpenCloseout: () => void;
}

export const GerantMobileShell: React.FC<GerantMobileShellProps> = ({
  lang,
  theme,
  t,
  onSwitchLanguage,
  onToggleTheme,
  onLogout,
  onOpenGymSettings,
  members,
  payments,
  expenses,
  checkins,
  cashCloseouts,
  openingFloatMAD,
  demoCounts,
  loadError,
  isOffline,
  onRefresh,
  onAddMember,
  onQuickRenew,
  onRenewMember,
  onPayInsurance,
  onOpenMemberDetail,
  onOpenReceipt,
  onOpenExpense,
  onOpenCloseout,
}) => {
  const isAr = lang === 'ar';

  const [activeTab, setActiveTab] = useState<GerantMobileTab>('today');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [memberFilter, setMemberFilter] = useState<GerantMemberFilter>('all');
  const [focusSearchToken, setFocusSearchToken] = useState(0);

  const compactDateLabel = useMemo(() => {
    const iso = todayISO();
    const day = Number(iso.slice(8, 10));
    const monthShort = formatMonthShort(iso.slice(0, 7), lang);
    return `${day} ${monthShort}`;
  }, [lang]);

  // Lock body scroll ONLY while the slide-out drawer is open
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

  const handleQuickSearch = () => {
    setActiveTab('members');
    setMemberFilter('all');
    setFocusSearchToken((n) => n + 1);
  };

  const handleSelectLanguage = (next: Language) => {
    onSwitchLanguage(next);
    setDrawerOpen(false);
  };

  const handleDrawerLogout = () => {
    setDrawerOpen(false);
    onLogout();
  };

  const tabs: Array<{
    id: GerantMobileTab;
    label: string;
    Icon: React.ComponentType<{ className?: string; fill?: string; strokeWidth?: number }>;
  }> = [
    { id: 'today', label: isAr ? 'اليوم' : 'Accueil', Icon: Home },
    { id: 'members', label: isAr ? 'المشتركون' : 'Membres', Icon: Users },
    { id: 'caisse', label: isAr ? 'الصندوق' : 'Caisse', Icon: Wallet },
  ];

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      {/* Slim Sticky Top Bar */}
      <header className="sticky top-0 z-30 h-[58px] w-full shrink-0 border-b border-[var(--border-line)] bg-[var(--bg-header)] backdrop-blur-md">
        <div className="flex h-full w-full items-center justify-between gap-2 px-3">
          {/* Leading: hamburger + compact role/date label */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={isAr ? 'فتح القائمة' : 'Ouvrir le menu'}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--text-primary)] active:scale-95 transition-transform cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>

            <AkhlijLogo size={32} variant="badge" />

            <div className="min-w-0 leading-tight">
              <p className="truncate text-[14px] font-black text-[var(--text-primary)]">
                {isAr ? 'المسيّر' : 'Gérant'}
              </p>
              <p className="truncate text-[11px] font-bold text-[var(--text-muted)]">
                {compactDateLabel}
              </p>
            </div>
          </div>

          {/* Trailing: quick search icon */}
          <button
            type="button"
            onClick={handleQuickSearch}
            aria-label={isAr ? 'بحث سريع' : 'Recherche rapide'}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--text-primary)] active:scale-95 transition-transform cursor-pointer"
          >
            <Search className="h-4.5 w-4.5" />
          </button>
        </div>
      </header>

      {/* Minimal Mobile Slide-Out Sidebar Drawer (secondary controls only, NO duplicate tab links) */}
      <div
        className={cn(
          'fixed inset-0 z-50 transition-opacity duration-200',
          drawerOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        )}
        aria-hidden={!drawerOpen}
      >
        <div
          className="absolute inset-0 bg-[var(--bg-overlay)] backdrop-blur-[2px]"
          onClick={() => setDrawerOpen(false)}
        />

        {/* Slide edge: RIGHT in AR (RTL), LEFT in FR (LTR) */}
        <aside
          role="dialog"
          aria-modal="true"
          aria-label={isAr ? 'الإعدادات السريعة' : 'Options rapides'}
          className={cn(
            'absolute inset-y-0 flex w-[272px] max-w-[82vw] flex-col bg-[var(--bg-surface)] shadow-[var(--shadow-popover)] transition-transform duration-200 ease-out',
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
          <div className="flex h-[58px] items-center justify-between gap-2 border-b border-[var(--border-line)] px-4 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <AkhlijLogo size={32} variant="badge" />
              <div className="min-w-0 leading-tight">
                <p className="truncate text-xs font-black text-[var(--text-primary)]" dir="ltr">
                  Salle de sport Akhlij
                </p>
                <p className="truncate text-[10px] font-semibold text-[var(--text-muted)]">
                  {isAr ? 'واجهة المسيّر' : 'Espace Gérant'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label={t.common.close}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex-1 px-4 py-4 space-y-5">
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

            {/* 2. Theme Toggle (Dark / Light) */}
            <div className="space-y-2">
              <p className="flex items-center gap-1.5 text-[11px] font-extrabold text-[var(--text-muted)]">
                {theme === 'dark' ? (
                  <Moon className="h-3.5 w-3.5" />
                ) : (
                  <Sun className="h-3.5 w-3.5" />
                )}
                <span>{isAr ? 'المظهر' : 'Thème'}</span>
              </p>
              <button
                type="button"
                onClick={() => {
                  onToggleTheme();
                  setDrawerOpen(false);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-3 py-2.5 text-xs font-extrabold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="h-4 w-4 shrink-0" />
                    <span>{isAr ? 'الوضع الفاتح' : 'Mode clair'}</span>
                  </>
                ) : (
                  <>
                    <Moon className="h-4 w-4 shrink-0" />
                    <span>{isAr ? 'الوضع الداكن' : 'Mode sombre'}</span>
                  </>
                )}
              </button>
            </div>

            {/* 3. is_demo Data Indicator Badge (if active) */}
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

            {/* Gym & Receipt Settings */}
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                onOpenGymSettings();
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-3 py-2.5 text-xs font-extrabold text-[var(--text-primary)] cursor-pointer"
            >
              <SettingsIcon className="h-4 w-4 shrink-0 text-[var(--accent-volt)]" />
              <span>{isAr ? 'إعدادات القاعة' : 'Paramètres'}</span>
            </button>

            {/* 3. Sign Out / Switch Role */}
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

          <div className="border-t border-[var(--border-line)] px-4 py-3 text-center shrink-0">
            <p className="text-[11px] font-semibold text-[var(--text-muted)]" dir="ltr">
              Salle de sport Akhlij · v2.4
            </p>
          </div>
        </aside>
      </div>

      {/* Single Vertical Scroll Container (<main>) */}
      <main className="flex-1 w-full min-w-0 overflow-x-hidden px-3.5 pt-3.5 pb-[calc(6rem+env(safe-area-inset-bottom,0px))]">
        {isOffline && (
          <div className="mb-3 flex items-center gap-2 rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] px-3 py-2 text-xs font-bold text-[var(--accent-amber)]">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>
              {isAr
                ? 'أنت غير متصل بالإنترنت حالياً.'
                : 'Vous êtes actuellement hors ligne.'}
            </span>
          </div>
        )}

        {loadError && (
          <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] px-3 py-2 text-xs font-bold text-[var(--accent-rose)]">
            <span className="truncate">{loadError}</span>
            <button
              type="button"
              onClick={() => void onRefresh()}
              className="shrink-0 underline font-extrabold cursor-pointer"
            >
              {isAr ? 'إعادة' : 'Réessayer'}
            </button>
          </div>
        )}

        {activeTab === 'today' && (
          <GerantTodayTab
            members={members}
            payments={payments}
            cashCloseouts={cashCloseouts}
            lang={lang}
            onAddMember={onAddMember}
            onQuickRenew={onQuickRenew}
            onOpenMemberDetail={onOpenMemberDetail}
            onGoToMembers={(preset) => {
              setMemberFilter(preset ?? 'all');
              setActiveTab('members');
            }}
            onGoToCaisse={() => setActiveTab('caisse')}
          />
        )}

        {activeTab === 'members' && (
          <GerantMembersTab
            members={members}
            payments={payments}
            checkins={checkins}
            lang={lang}
            t={t}
            filter={memberFilter}
            onChangeFilter={setMemberFilter}
            focusSearchToken={focusSearchToken}
            onRenew={onRenewMember}
            onPayInsurance={onPayInsurance}
            onOpenDetail={onOpenMemberDetail}
            onOpenReceipt={onOpenReceipt}
            onDataChanged={onRefresh}
          />
        )}

        {activeTab === 'caisse' && (
          <GerantTreasuryTab
            members={members}
            payments={payments}
            expenses={expenses}
            cashCloseouts={cashCloseouts}
            openingFloatMAD={openingFloatMAD}
            lang={lang}
            onOpenExpense={onOpenExpense}
            onOpenCloseout={onOpenCloseout}
            onOpenReceipt={onOpenReceipt}
            onDataChanged={onRefresh}
          />
        )}
      </main>

      {/* Fixed 3-Tab Bottom Navigation Bar */}
      <nav
        aria-label={isAr ? 'شريط التنقل السفلي' : 'Navigation inférieure'}
        className="fixed bottom-0 inset-x-0 z-40 min-h-[64px] border-t border-[var(--border-line)] bg-[var(--bg-header)] backdrop-blur-md pb-[env(safe-area-inset-bottom,0px)]"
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
                    fill={active ? 'currentColor' : 'none'}
                    strokeWidth={active ? 2.4 : 1.9}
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
    </div>
  );
};
