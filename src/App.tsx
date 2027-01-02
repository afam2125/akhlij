import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Toaster, toast } from 'sonner';
import {
  AlertTriangle,
  BarChart3,
  Eye,
  KeyRound,
  LayoutDashboard,
  Menu,
  MessageCircle,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Settings as SettingsIcon,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
  UserCog,
  Users,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  AppView,
  CashCloseout,
  CheckIn,
  DemoCounts,
  Expense,
  Language,
  Member,
  MemberFilterPreset,
  MemberWithSummary,
  Payment,
  SportPlan,
  UserRole,
} from '@/types/gym';
import { formatRemainingLabel, translations } from '@/lib/i18n';
import {
  buildMemberSummaries,
  buildWhatsAppReminderUrl,
  getSportDisplayName,
  isToday,
  normalizePhoneForCompare,
  todayISO,
} from '@/lib/business-logic';
import {
  DEFAULT_SPORTS_PLANS,
  D1UnauthorizedError,
  clearAccessKey,
  clearCachedGymState,
  fetchAllFromD1,
  fetchCurrentUser,
  getCachedGymState,
  getCachedRole,
  getSavedAccessKey,
  getSavedLanguage,
  saveAccessKey,
  saveCachedRole,
  saveCheckInWithGuardToD1,
  saveLanguage,
} from '@/lib/d1-api';
import { useTheme } from '@/hooks/useTheme';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/select-native';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PWAInstallButton } from '@/components/shared/PWAInstallButton';
import { MemberAvatar } from '@/components/shared/MemberAvatar';
import { StatusText } from '@/components/shared/StatusText';
import { DashboardView } from '@/components/views/DashboardView';
import { MembersView } from '@/components/views/MembersView';
import { QuickCheckInView } from '@/components/views/QuickCheckInView';
import { PaymentsBackupView } from '@/components/views/PaymentsBackupView';
import { HistoryReportsView } from '@/components/views/HistoryReportsView';
import { StaffView } from '@/components/views/StaffView';
import { AuditLogView } from '@/components/views/AuditLogView';
import { SportsPlansView } from '@/components/views/SportsPlansView';
import { MemberFormModal } from '@/components/modals/MemberFormModal';
import { RenewModal } from '@/components/modals/RenewModal';
import { CollectInstallmentModal } from '@/components/modals/CollectInstallmentModal';
import { InsurancePaymentModal } from '@/components/modals/InsurancePaymentModal';
import { ExpenseDrawer, type ExpenseDrawerPrefill } from '@/components/modals/ExpenseDrawer';
import { CashCloseoutDrawer } from '@/components/modals/CashCloseoutDrawer';
import { ReceiptModal } from '@/components/modals/ReceiptModal';
import { MemberCardModal } from '@/components/modals/MemberCardModal';
import { MemberDetailModal } from '@/components/modals/MemberDetailModal';
import { ProfileMenu } from '@/components/layout/ProfileMenu';
import { OwnerAppShell } from '@/components/owner/OwnerAppShell';
import { LoginHub } from '@/components/auth/LoginHub';
import { GymSettingsModal } from '@/components/modals/GymSettingsModal';
import { GerantMobileShell } from '@/components/gerant/GerantMobileShell';
import { AkhlijLogo } from '@/components/shared/AkhlijLogo';
import { useAccentTheme } from '@/hooks/useAccentTheme';
import { cn } from '@/lib/utils';

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const [lang, setLang] = useState<Language>(() => getSavedLanguage());
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [membersFilterPreset, setMembersFilterPreset] = useState<MemberFilterPreset>('all');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [gymSettingsOpen, setGymSettingsOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // Hydrate instantly from localStorage cache so the shell renders on frame 1
  const initialCachedKeyRef = useRef<string | null>(null);
  const initialCachedStateRef = useRef<ReturnType<typeof getCachedGymState> | undefined>(undefined);
  if (initialCachedKeyRef.current === null) {
    initialCachedKeyRef.current = getSavedAccessKey();
    initialCachedStateRef.current = initialCachedKeyRef.current ? getCachedGymState() : null;
  }
  const hasSavedKey = Boolean(initialCachedKeyRef.current);
  const bootCache = initialCachedStateRef.current ?? null;

  // Live Cloudflare D1 state (single source of truth, hydrated from cache for instant frame-1 shell)
  const [sportsPlans, setSportsPlans] = useState<SportPlan[]>(
    () => bootCache?.sportsPlans ?? DEFAULT_SPORTS_PLANS
  );
  const [rawMembers, setRawMembers] = useState<Member[]>(() => bootCache?.members ?? []);
  const [rawPayments, setRawPayments] = useState<Payment[]>(() => bootCache?.payments ?? []);
  const [rawCheckins, setRawCheckins] = useState<CheckIn[]>(() => bootCache?.checkins ?? []);
  const [rawExpenses, setRawExpenses] = useState<Expense[]>(() => bootCache?.expenses ?? []);
  const [rawCashCloseouts, setRawCashCloseouts] = useState<CashCloseout[]>(
    () => bootCache?.cashCloseouts ?? []
  );
  const [openingFloatMAD, setOpeningFloatMAD] = useState<number>(
    () => bootCache?.openingFloatMAD ?? 0
  );
  const [demoCounts, setDemoCounts] = useState<DemoCounts>(
    () =>
      bootCache?.demoCounts ?? {
        members: 0,
        payments: 0,
        expenses: 0,
        checkins: 0,
        closeouts: 0,
        total: 0,
      }
  );

  const [initialLoaded, setInitialLoaded] = useState<boolean>(() => Boolean(bootCache));
  const [refreshing, setRefreshing] = useState<boolean>(() => hasSavedKey);
  const [lastLoadedAt, setLastLoadedAt] = useState<string | null>(() => bootCache?.loadedAt ?? null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Simple two-key auth (instant restore from localStorage cache; verified non-blockingly in background)
  const [authenticated, setAuthenticated] = useState<boolean>(() => hasSavedKey);
  const [userRole, setUserRole] = useState<UserRole>(() => getCachedRole() ?? 'gerant');
  const [accessKeyInput, setAccessKeyInput] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginSubmitting, setLoginSubmitting] = useState(false);
  const roleResolvedRef = useRef(Boolean(getCachedRole()));
  const isOwner = userRole === 'owner';
  const { accent, setAccent } = useAccentTheme(authenticated ? userRole : null);

  // Browser offline detection (only show subtle warning banner when truly offline)
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  useEffect(() => {
    const goOnline = () => setIsOffline(false);
    const goOffline = () => setIsOffline(true);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  // Command header instant search
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const [commandQuery, setCommandQuery] = useState('');
  const [commandOpen, setCommandOpen] = useState(false);

  // Shared Modals / Drawers state
  const [memberFormOpen, setMemberFormOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [renewMember, setRenewMember] = useState<MemberWithSummary | null>(null);
  const [collectMember, setCollectMember] = useState<MemberWithSummary | null>(null);
  const [insuranceMember, setInsuranceMember] = useState<MemberWithSummary | null>(null);
  const [quickRenewPickerOpen, setQuickRenewPickerOpen] = useState(false);
  const [quickRenewSelectedId, setQuickRenewSelectedId] = useState<string>('');
  const [expenseDrawerOpen, setExpenseDrawerOpen] = useState(false);
  const [expensePrefill, setExpensePrefill] = useState<ExpenseDrawerPrefill | null>(null);
  const [closeoutDrawerOpen, setCloseoutDrawerOpen] = useState(false);
  const [detailMemberId, setDetailMemberId] = useState<number | null>(null);
  const [cardMember, setCardMember] = useState<MemberWithSummary | null>(null);
  const [receiptState, setReceiptState] = useState<{
    payment: Payment;
    member: Member;
  } | null>(null);

  const t = translations[lang];

  const refreshFromD1 = useCallback(async () => {
    setRefreshing(true);
    try {
      const state = await fetchAllFromD1();
      setSportsPlans(state.sportsPlans);
      setRawMembers(state.members);
      setRawPayments(state.payments);
      setRawCheckins(state.checkins);
      setRawExpenses(state.expenses);
      setRawCashCloseouts(state.cashCloseouts);
      setOpeningFloatMAD(state.openingFloatMAD);
      setDemoCounts(state.demoCounts);
      setLastLoadedAt(state.loadedAt);
      setLoadError(null);
    } catch (err) {
      if (err instanceof D1UnauthorizedError) {
        clearAccessKey();
        clearCachedGymState();
        setAuthenticated(false);
        setLoginError(lang === 'ar' ? 'مفتاح الدخول غير صالح' : 'Clé d’accès invalide');
        setLoadError(null);
      } else {
        const message = err instanceof Error ? err.message : 'Erreur de connexion';
        console.error('[sync] failed to fetch live data:', message);
        setLoadError(message);
      }
    } finally {
      setRefreshing(false);
      setInitialLoaded(true);
    }
  }, [lang]);

  // Verify saved akhlij_access_key & sync D1 in parallel (non-blocking — shell is already rendered!)
  const bootedRef = useRef(false);
  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    if (!getSavedAccessKey()) {
      setRefreshing(false);
      setInitialLoaded(true);
      return;
    }

    void refreshFromD1();
    fetchCurrentUser()
      .then((user) => {
        setUserRole(user.role);
        setAuthenticated(true);
        setLoginError(null);
        if (user.role === 'owner' && !roleResolvedRef.current) {
          setActiveView('dashboard');
        }
        roleResolvedRef.current = true;
      })
      .catch((err) => {
        if (err instanceof D1UnauthorizedError) {
          clearAccessKey();
          clearCachedGymState();
          setAuthenticated(false);
          setInitialLoaded(true);
          setRefreshing(false);
          setLoginError(lang === 'ar' ? 'مفتاح الدخول غير صالح' : 'Clé d’accès invalide');
        }
      });
  }, [refreshFromD1, lang]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = accessKeyInput.trim();
    if (!candidate) return;
    setLoginSubmitting(true);
    setLoginError(null);
    try {
      const user = await fetchCurrentUser(candidate);
      saveAccessKey(candidate);
      saveCachedRole(user.role);
      setUserRole(user.role);
      setAuthenticated(true);
      setAccessKeyInput('');
      setActiveView('dashboard');
      roleResolvedRef.current = true;
      void refreshFromD1();
    } catch (err) {
      if (err instanceof D1UnauthorizedError) {
        setLoginError(lang === 'ar' ? 'مفتاح الدخول غير صحيح' : 'Clé d’accès incorrecte');
      } else {
        setLoginError(err instanceof Error ? err.message : 'Erreur de connexion');
      }
    } finally {
      setLoginSubmitting(false);
    }
  };

  const handleLogout = () => {
    clearAccessKey();
    clearCachedGymState();
    setAuthenticated(false);
    setUserRole('gerant');
    roleResolvedRef.current = false;
    setAccessKeyInput('');
    setLoginError(null);
    setLoadError(null);
    setMobileMenuOpen(false);
  };

  // Keep <html lang dir> synchronized for full Arabic RTL / French LTR
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  // Global keyboard shortcut: `/` or `Ctrl+K` / `Cmd+K` focuses command search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setCommandOpen(true);
        return;
      }
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;
      if (!isTyping && e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setCommandOpen(true);
      } else if (e.key === 'Escape' && commandOpen) {
        setCommandOpen(false);
        searchInputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [commandOpen]);

  // Close command dropdown on outside click
  useEffect(() => {
    if (!commandOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setCommandOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [commandOpen]);

  const memberSummaries = useMemo(
    () => buildMemberSummaries(rawMembers, rawPayments, rawCheckins, sportsPlans),
    [rawMembers, rawPayments, rawCheckins, sportsPlans]
  );

  // Shared live cash figures for CashCloseoutDrawer
  const todayDate = todayISO();
  const cashPaymentsTodayMAD = useMemo(
    () =>
      rawPayments
        .filter((p) => !p.voidedAt && p.paymentMethod === 'cash' && isToday(p.paidAt))
        .reduce((sum, p) => sum + Number(p.amountMAD || 0), 0),
    [rawPayments]
  );
  const expensesTodayMAD = useMemo(
    () =>
      rawExpenses
        .filter((e) => !e.voidedAt && e.date === todayDate)
        .reduce((sum, e) => sum + Number(e.amountMAD || 0), 0),
    [rawExpenses, todayDate]
  );

  // Live all-time available caisse balance (excludes demo and soft-voided records)
  const availableCaisseBalanceMAD = useMemo(() => {
    const baseFloat = Number.isFinite(openingFloatMAD) && openingFloatMAD >= 0 ? openingFloatMAD : 0;
    const realCashIn = rawPayments
      .filter((p) => !p.voidedAt && !p.isDemo && (p.paymentMethod || 'cash') === 'cash')
      .reduce((sum, p) => sum + Number(p.amountMAD || 0), 0);
    const realCashOut = rawExpenses
      .filter((e) => !e.voidedAt && !e.isDemo)
      .reduce((sum, e) => sum + Number(e.amountMAD || 0), 0);
    return Math.round((baseFloat + realCashIn - realCashOut + Number.EPSILON) * 100) / 100;
  }, [openingFloatMAD, rawPayments, rawExpenses]);

  const commandResults = useMemo(() => {
    const q = commandQuery.trim().toLowerCase();
    if (!q) return memberSummaries.slice(0, 5);
    const qPhone = normalizePhoneForCompare(commandQuery);
    return memberSummaries
      .filter((m) => {
        const sportName = getSportDisplayName(m.sportPlan, lang).toLowerCase();
        return (
          m.fullName.toLowerCase().includes(q) ||
          m.memberCode.toLowerCase().includes(q) ||
          m.phone.toLowerCase().includes(q) ||
          sportName.includes(q) ||
          (qPhone.length >= 3 && normalizePhoneForCompare(m.phone).includes(qPhone))
        );
      })
      .slice(0, 6);
  }, [commandQuery, memberSummaries, lang]);

  const activeDetailMember = useMemo(
    () => memberSummaries.find((m) => m.id === detailMemberId) ?? null,
    [memberSummaries, detailMemberId]
  );

  const switchLanguage = (next: Language) => {
    if (next === lang) return;
    setLang(next);
    saveLanguage(next);
  };

  const allNavItems: Array<{
    id: AppView;
    label: string;
    shortLabel: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'dashboard', label: t.nav.dashboard, shortLabel: t.nav.dashboard, Icon: LayoutDashboard },
    { id: 'members', label: t.nav.members, shortLabel: t.nav.members, Icon: Users },
    { id: 'checkin', label: t.nav.checkin, shortLabel: lang === 'ar' ? 'الحضور' : 'Pointage', Icon: QrCode },
    { id: 'payments', label: t.nav.payments, shortLabel: lang === 'ar' ? 'الصندوق' : 'Caisse', Icon: Wallet },
    { id: 'reports', label: t.nav.reports, shortLabel: lang === 'ar' ? 'التقارير' : 'Rapports', Icon: BarChart3 },
    { id: 'staff', label: lang === 'ar' ? 'الطاقم والرواتب' : 'Équipe & Salaires', shortLabel: lang === 'ar' ? 'الطاقم' : 'Équipe', Icon: UserCog },
    { id: 'audit', label: t.nav.audit, shortLabel: lang === 'ar' ? 'التدقيق' : 'Audit', Icon: ShieldCheck },
    { id: 'settings', label: t.nav.settings, shortLabel: lang === 'ar' ? 'الأثمنة' : 'Tarifs', Icon: SlidersHorizontal },
  ];
  const navItems = isOwner
    ? allNavItems.filter((item) => item.id === 'dashboard')
    : allNavItems.filter((item) => item.id !== 'audit');

  // Mobile sticky frosted-glass bottom tab bar (1-thumb views)
  const bottomNavItems = navItems.filter((item) => item.id !== 'settings' && item.id !== 'staff');

  const viewMeta: Record<AppView, { title: string; subtitle: string }> = {
    dashboard: { title: t.dashboard.title, subtitle: t.dashboard.subtitle },
    members: { title: t.members.title, subtitle: t.members.subtitle },
    checkin: { title: t.checkin.title, subtitle: t.checkin.subtitle },
    payments: { title: t.payments.title, subtitle: t.payments.subtitle },
    reports: { title: t.reports.title, subtitle: t.reports.subtitle },
    staff: {
      title: lang === 'ar' ? 'الطاقم والرواتب' : 'Équipe & Salaires',
      subtitle:
        lang === 'ar'
          ? 'متابعة الأجور الشهرية والتسبيقات المرتبطة مباشرة بالمصاريف'
          : 'Suivi des salaires mensuels et avances liés aux dépenses',
    },
    audit: {
      title: lang === 'ar' ? 'سجل التدقيق' : 'Journal d’audit',
      subtitle:
        lang === 'ar'
          ? 'تتبع غير قابل للتعديل لجميع العمليات والتغييرات'
          : 'Traçabilité en lecture seule de toutes les opérations',
    },
    settings: { title: t.settings.title, subtitle: t.settings.subtitle },
  };

  const handleOpenAddMember = () => {
    if (isOwner) return;
    setEditingMember(null);
    setMemberFormOpen(true);
  };

  const handleNavigate = (view: AppView, preset?: MemberFilterPreset) => {
    if (view === 'members' && preset) {
      setMembersFilterPreset(preset);
    } else if (view === 'members') {
      setMembersFilterPreset('all');
    }
    setActiveView(view);
    setMobileMenuOpen(false);
  };

  const handleOpenQuickRenew = () => {
    if (isOwner || memberSummaries.length === 0) return;
    setQuickRenewSelectedId(String(memberSummaries[0].id));
    setQuickRenewPickerOpen(true);
  };

  const handleConfirmQuickRenewPick = () => {
    if (isOwner) return;
    const found = memberSummaries.find((m) => String(m.id) === quickRenewSelectedId);
    if (!found) return;
    setQuickRenewPickerOpen(false);
    setRenewMember(found);
  };

  const handleCommandCheckIn = useCallback(
    async (member: MemberWithSummary) => {
      if (isOwner) return;
      const sportName = getSportDisplayName(member.sportPlan, lang);
      const isExpiredOrNone =
        member.computedStatus === 'expired' || member.computedStatus === 'none';
      try {
        const result = await saveCheckInWithGuardToD1(
          member,
          rawCheckins,
          sportName,
          isExpiredOrNone
        );
        setCommandOpen(false);
        setCommandQuery('');
        if (!result.ok && result.reason === 'duplicate_cooldown') {
          toast.warning(t.checkin.cooldownWarningTitle, {
            description: t.checkin.cooldownWarningBody
              .replace('{name}', member.fullName)
              .replace('{m}', String(result.minutesSinceLast ?? 1)),
          });
          return;
        }
        await refreshFromD1();
        if (isExpiredOrNone) {
          toast.error(t.checkin.alertExpiredTitle, {
            description: `${member.fullName} · ${formatRemainingLabel(member.daysRemaining, t)}`,
          });
        } else {
          toast.success(
            t.dashboard.checkedInShortToast.replace(
              '{info}',
              formatRemainingLabel(member.daysRemaining, t)
            ),
            { description: member.fullName }
          );
        }
      } catch {
        toast.error(lang === 'ar' ? 'تعذر تسجيل الدخول' : 'Erreur de pointage');
      }
    },
    [isOwner, lang, rawCheckins, refreshFromD1, t]
  );

  const showFirstLoadSkeleton =
    !initialLoaded && refreshing && rawMembers.length === 0 && rawPayments.length === 0;

  // Branded Gym Hub login screen (ONLY shown when no key is saved or server returns 401)
  if (!authenticated) {
    return (
      <>
        <LoginHub
          lang={lang}
          theme={theme}
          accessKeyInput={accessKeyInput}
          loginError={loginError}
          loginSubmitting={loginSubmitting}
          onChangeAccessKey={(val) => {
            setAccessKeyInput(val);
            if (loginError) setLoginError(null);
          }}
          onSubmit={handleLoginSubmit}
          onSwitchLanguage={switchLanguage}
          onToggleTheme={toggleTheme}
        />
        <Toaster
          theme={theme}
          richColors
          position="bottom-center"
          dir={lang === 'ar' ? 'rtl' : 'ltr'}
          className="no-print"
        />
      </>
    );
  }

  // Dedicated mobile-first Owner shell (leaves Gerant shell 100% untouched)
  if (isOwner) {
    return (
      <>
        <OwnerAppShell
          lang={lang}
          theme={theme}
          t={t}
          onSwitchLanguage={switchLanguage}
          onToggleTheme={toggleTheme}
          onLogout={handleLogout}
          members={memberSummaries}
          payments={rawPayments}
          expenses={rawExpenses}
          cashCloseouts={rawCashCloseouts}
          demoCounts={demoCounts}
          loadError={loadError}
          refreshing={refreshing}
          initialLoading={showFirstLoadSkeleton}
          onRefresh={() => refreshFromD1()}
          isOffline={isOffline}
        />
        <Toaster
          theme={theme}
          richColors
          position="bottom-center"
          dir={lang === 'ar' ? 'rtl' : 'ltr'}
          className="no-print"
        />
      </>
    );
  }

  return (
    <>
      {/* Mobile-First Gérant Floor Experience (< 768px) */}
      <div className="no-print md:hidden min-h-screen w-full overflow-x-hidden">
        <GerantMobileShell
          lang={lang}
          theme={theme}
          t={t}
          onSwitchLanguage={switchLanguage}
          onToggleTheme={toggleTheme}
          onLogout={handleLogout}
          onOpenGymSettings={() => setGymSettingsOpen(true)}
          members={memberSummaries}
          payments={rawPayments}
          expenses={rawExpenses}
          checkins={rawCheckins}
          cashCloseouts={rawCashCloseouts}
          openingFloatMAD={openingFloatMAD}
          demoCounts={demoCounts}
          loadError={loadError}
          isOffline={isOffline}
          onRefresh={refreshFromD1}
          onAddMember={handleOpenAddMember}
          onQuickRenew={handleOpenQuickRenew}
          onRenewMember={(m) => setRenewMember(m)}
          onPayInsurance={(m) => setInsuranceMember(m)}
          onOpenMemberDetail={(m) => setDetailMemberId(m.id)}
          onOpenReceipt={(payment, member) => setReceiptState({ payment, member })}
          onOpenExpense={(chip) => {
            setExpensePrefill({ chip });
            setExpenseDrawerOpen(true);
          }}
          onOpenCloseout={() => setCloseoutDrawerOpen(true)}
        />
      </div>

      {/* Desktop Office View (>= 768px) — kept 100% intact for thermal ticket printing */}
      <div className="hidden md:flex min-h-screen overflow-x-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)] text-[15px] sm:text-base">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="no-print fixed inset-0 z-40 bg-[var(--bg-overlay)] backdrop-blur-[2px] lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Slim Collapsible Desktop Sidebar / Mobile Drawer */}
      <aside
        className={cn(
          'no-print fixed inset-y-0 start-0 z-50 flex flex-col border-e border-[var(--border-line)] bg-[var(--bg-surface)] shadow-[var(--shadow-popover)] lg:shadow-none transition-all duration-200 lg:static lg:translate-x-0',
          sidebarCollapsed ? 'lg:w-[78px]' : 'lg:w-[258px]',
          'w-[268px]',
          mobileMenuOpen
            ? 'translate-x-0'
            : lang === 'ar'
              ? 'translate-x-full lg:translate-x-0'
              : '-translate-x-full lg:translate-x-0'
        )}
      >
        {/* Brand Lockup */}
        <div className="flex items-center justify-between gap-2 px-4 h-[70px] border-b border-[var(--border-line)] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <AkhlijLogo size={40} variant="badge" />
            {!sidebarCollapsed && (
              <div className="min-w-0 leading-tight">
                <p className="text-[15px] font-extrabold text-[var(--text-primary)] truncate">
                  {t.brandName}
                </p>
                <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                  {t.brandSubtitle}
                </p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden rounded-xl p-2 text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            aria-label={t.common.close}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation with Framer Motion active Volt pill */}
        <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto">
          {navItems.map(({ id, label, Icon }) => {
            const active = activeView === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleNavigate(id)}
                title={sidebarCollapsed ? label : undefined}
                className={cn(
                  'relative w-full min-h-[46px] flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[15px] font-bold transition-colors cursor-pointer',
                  active
                    ? 'text-[var(--nav-active-ink)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]',
                  sidebarCollapsed && 'lg:justify-center lg:px-2'
                )}
              >
                {active && (
                  <motion.span
                    layoutId="sidebar-active-pill"
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute inset-0 rounded-xl border border-[var(--nav-active-border)] bg-[var(--nav-active-bg)] shadow-[var(--shadow-card)]"
                  />
                )}
                <Icon
                  className={cn(
                    'relative z-10 h-5 w-5 shrink-0',
                    active ? 'text-[var(--nav-active-ink)]' : 'text-[var(--text-muted)]'
                  )}
                />
                <span
                  className={cn(
                    'relative z-10 truncate whitespace-nowrap',
                    sidebarCollapsed && 'lg:hidden'
                  )}
                >
                  {label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer */}
        <div
          className={cn(
            'p-3.5 border-t border-[var(--border-line)] space-y-2.5 shrink-0',
            sidebarCollapsed && 'lg:hidden'
          )}
        >
          <PWAInstallButton t={t} />
          <p className="px-1 text-xs font-medium text-[var(--text-muted)] leading-snug">
            {t.location}
          </p>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Command Header */}
        <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-2.5 sm:gap-3 h-[70px] px-3.5 sm:px-6 lg:px-8 bg-[var(--bg-header)] backdrop-blur-md border-b border-[var(--border-line)]">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
              aria-label="Menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              className="hidden lg:inline-flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
              aria-label="Toggle sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="min-w-0 hidden sm:block lg:me-4">
              <h1 className="text-[17px] font-extrabold tracking-tight text-[var(--text-primary)] truncate leading-tight">
                {viewMeta[activeView].title}
              </h1>
              <p className="hidden xl:block text-xs text-[var(--text-muted)] truncate">
                {viewMeta[activeView].subtitle}
              </p>
            </div>

            {/* Global Command Search (`/` or `Ctrl+K`) — hidden on Owner executive overview */}
            {!isOwner && (
            <div ref={searchBoxRef} role="search" className="relative flex-1 max-w-md min-w-0">
              <Search className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                ref={searchInputRef}
                id="akhlij-header-filter"
                name="akhlij_header_filter"
                type="search"
                inputMode="search"
                enterKeyHint="search"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                data-lpignore="true"
                data-1p-ignore="true"
                data-form-type="other"
                aria-label={t.common.commandPlaceholder}
                value={commandQuery}
                onFocus={() => setCommandOpen(true)}
                onChange={(e) => {
                  setCommandQuery(e.target.value);
                  setCommandOpen(true);
                }}
                placeholder={t.common.commandPlaceholder}
                className="w-full h-11 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] ps-10 pe-3 sm:pe-12 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none transition-all focus:border-[var(--accent-volt)] focus:ring-2 focus:ring-[var(--accent-volt)]/20 [&::-webkit-search-cancel-button]:hidden"
              />
              <kbd
                dir="ltr"
                className="pointer-events-none hidden sm:inline-flex items-center gap-0.5 absolute top-1/2 end-2.5 -translate-y-1/2 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--text-muted)]"
              >
                /
              </kbd>

              {/* Command Search Dropdown */}
              <AnimatePresence>
                {commandOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="fixed top-[74px] inset-x-3 z-[60] max-w-[calc(100vw-1.5rem)] sm:absolute sm:top-full sm:inset-x-0 sm:mt-2 sm:min-w-[340px] sm:max-w-none rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-[var(--shadow-popover)] overflow-hidden"
                  >
                    {commandResults.length === 0 ? (
                      <div className="py-7 px-4 text-center text-sm text-[var(--text-muted)]">
                        {t.common.noCommandMatches}
                      </div>
                    ) : (
                      <div className="divide-y divide-[var(--border-line)] max-h-[min(60dvh,20rem)] overflow-y-auto">
                        {commandResults.map((member) => {
                          const sportLabel = getSportDisplayName(member.sportPlan, lang);
                          const waUrl = buildWhatsAppReminderUrl(
                            member.phone,
                            member.fullName,
                            member.computedStatus,
                            member.latestPayment?.endDate ?? null,
                            member.daysRemaining,
                            sportLabel,
                            lang
                          );
                          return (
                            <div
                              key={member.id}
                              className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 px-3.5 py-3 bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] transition-colors"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setDetailMemberId(member.id);
                                  setCommandOpen(false);
                                  setCommandQuery('');
                                }}
                                className="flex items-center gap-2.5 min-w-0 flex-1 text-start cursor-pointer"
                              >
                                <MemberAvatar
                                  name={member.fullName}
                                  photoBase64={member.photoBase64}
                                  colorBadge={member.sportPlan?.colorBadge ?? 'emerald'}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <p className="text-[15px] font-bold text-[var(--text-primary)] truncate">
                                      {member.fullName}
                                    </p>
                                    <StatusText status={member.computedStatus} t={t} pill />
                                  </div>
                                  <p className="font-num tabular-nums text-xs text-[var(--text-muted)] truncate mt-0.5">
                                    {member.memberCode} · {member.phone}
                                  </p>
                                </div>
                              </button>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {!isOwner && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleCommandCheckIn(member)}
                                      title={t.checkin.checkInBtn}
                                      className="h-9 w-9 inline-flex items-center justify-center rounded-xl border border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] text-[var(--accent-volt)] hover:bg-[var(--accent-volt)] hover:text-[var(--accent-volt-ink)] transition-colors cursor-pointer"
                                    >
                                      <UserCheck className="h-4 w-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRenewMember(member);
                                        setCommandOpen(false);
                                        setCommandQuery('');
                                      }}
                                      title={t.common.renew}
                                      className="h-9 w-9 inline-flex items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:border-[var(--accent-cyan-border)] hover:text-[var(--accent-cyan)] transition-colors cursor-pointer"
                                    >
                                      <RefreshCw className="h-4 w-4" />
                                    </button>
                                  </>
                                )}
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={t.common.whatsapp}
                                  className="h-9 w-9 inline-flex items-center justify-center rounded-xl border border-[#25D366]/35 bg-[#25D366]/12 text-[#25D366] hover:bg-[#25D366]/20 transition-colors"
                                >
                                  <MessageCircle className="h-4 w-4" />
                                </a>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDetailMemberId(member.id);
                                    setCommandOpen(false);
                                    setCommandQuery('');
                                  }}
                                  title={t.members.detailTitle}
                                  className="h-9 w-9 inline-flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-surface-2)] hover:text-[var(--text-primary)] cursor-pointer"
                                >
                                  <Eye className="h-4 w-4" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isOwner ? (
              <span
                className="hidden sm:inline-flex items-center gap-1.5 h-10 px-3 rounded-xl border border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)] text-xs font-extrabold text-[var(--accent-cyan)] whitespace-nowrap"
              >
                <Eye className="h-4 w-4 shrink-0" />
                <span>{lang === 'ar' ? 'المالك' : 'Propriétaire'}</span>
              </span>
            ) : (
              <Button
                size="sm"
                className="min-h-[40px] h-10 px-2.5 sm:px-4 rounded-xl text-xs sm:text-sm font-extrabold"
                onClick={handleOpenAddMember}
                aria-label={t.common.addMember}
              >
                <Plus className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">{t.common.addMember}</span>
              </Button>
            )}

            <button
              type="button"
              onClick={() => setGymSettingsOpen(true)}
              aria-label={lang === 'ar' ? 'إعدادات القاعة' : 'Paramètres du club'}
              title={lang === 'ar' ? 'إعدادات القاعة' : 'Paramètres du club'}
              className="hidden md:inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
            >
              <SettingsIcon className="h-4.5 w-4.5" />
            </button>

            <ProfileMenu
              role={userRole}
              lang={lang}
              theme={theme}
              accent={accent}
              onToggleTheme={toggleTheme}
              onChangeAccent={setAccent}
              onSwitchLanguage={switchLanguage}
              onLogout={handleLogout}
            />
          </div>
        </header>

        {/* Active View Viewport */}
        <main className={cn("no-print flex-1 min-w-0 overflow-x-hidden p-4 sm:p-6 lg:p-8 max-w-[1460px] w-full mx-auto", isOwner ? "pb-6" : "pb-mobile-nav")}>
          {isOffline && (
            <div
              role="status"
              className="mb-4 flex items-center gap-2.5 rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] px-4 py-2.5 text-xs sm:text-sm font-bold text-[var(--accent-amber)]"
            >
              <WifiOff className="h-4 w-4 shrink-0" />
              <span>
                {lang === 'ar'
                  ? 'أنت غير متصل بالإنترنت حالياً — قد لا تُحفظ التغييرات الجديدة حتى يعود الاتصال.'
                  : 'Vous êtes hors ligne — les modifications ne seront pas enregistrées tant que la connexion n’est pas rétablie.'}
              </span>
            </div>
          )}

          {loadError && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] px-4 py-3 text-sm text-[var(--accent-rose)]">
              <div className="flex items-center gap-2 font-bold min-w-0">
                <AlertTriangle className="h-4.5 w-4.5 shrink-0" />
                <span className="truncate">
                  {lang === 'ar'
                    ? `تعذر الاتصال بالخادم: ${loadError}`
                    : `Erreur de connexion au serveur : ${loadError}`}
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  void refreshFromD1();
                }}
                disabled={refreshing}
                className="shrink-0 h-8 rounded-lg border-[var(--accent-rose-border)] text-[var(--accent-rose)] hover:bg-[var(--accent-rose)] hover:text-white"
              >
                <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
                <span>{lang === 'ar' ? 'إعادة المحاولة' : 'Réessayer'}</span>
              </Button>
            </div>
          )}

          {!(isOwner && activeView === 'dashboard') && (
            <div className="sm:hidden mb-4">
              <h1 className="text-xl font-extrabold tracking-tight text-[var(--text-primary)] leading-tight">
                {viewMeta[activeView].title}
              </h1>
              <p className="text-sm text-[var(--text-muted)] mt-0.5">{viewMeta[activeView].subtitle}</p>
            </div>
          )}

          {activeView === 'dashboard' && (
            <DashboardView
              members={memberSummaries}
              payments={rawPayments}
              checkins={rawCheckins}
              expenses={rawExpenses}
              openingFloatMAD={openingFloatMAD}
              sportsPlans={sportsPlans}
              lang={lang}
              t={t}
              readOnly={isOwner}
              onAddMember={handleOpenAddMember}
              onQuickRenew={handleOpenQuickRenew}
              onOpenExpense={() => {
                if (!isOwner) setExpenseDrawerOpen(true);
              }}
              onOpenCloseout={() => {
                if (!isOwner) setCloseoutDrawerOpen(true);
              }}
              onRenew={(m) => {
                if (!isOwner) setRenewMember(m);
              }}
              onCollectPayment={(m) => {
                if (!isOwner) setCollectMember(m);
              }}
              onOpenMemberDetail={(m) => setDetailMemberId(m.id)}
              onNavigateCheckIn={() => handleNavigate(isOwner ? 'reports' : 'checkin')}
              onNavigateMembers={(preset) => handleNavigate('members', preset)}
              onDataChanged={refreshFromD1}
            />
          )}

          {activeView === 'members' && (
            <MembersView
              members={memberSummaries}
              sportsPlans={sportsPlans}
              initialFilterPreset={membersFilterPreset}
              lang={lang}
              t={t}
              readOnly={isOwner}
              onAddMember={handleOpenAddMember}
              onRenew={(m) => {
                if (!isOwner) setRenewMember(m);
              }}
              onCollectPayment={(m) => {
                if (!isOwner) setCollectMember(m);
              }}
              onPrintCard={(m) => setCardMember(m)}
              onOpenDetail={(m) => setDetailMemberId(m.id)}
            />
          )}

          {activeView === 'checkin' && (
            <QuickCheckInView
              members={memberSummaries}
              checkins={rawCheckins}
              lang={lang}
              t={t}
              readOnly={isOwner}
              onRenew={(m) => {
                if (!isOwner) setRenewMember(m);
              }}
              onDataChanged={refreshFromD1}
            />
          )}

          {activeView === 'payments' && (
            <PaymentsBackupView
              members={memberSummaries}
              payments={rawPayments}
              expenses={rawExpenses}
              cashCloseouts={rawCashCloseouts}
              checkins={rawCheckins}
              openingFloatMAD={openingFloatMAD}
              sportsPlans={sportsPlans}
              lang={lang}
              t={t}
              readOnly={isOwner}
              isOwner={isOwner}
              demoCounts={demoCounts}
              onPrintReceipt={(payment, member) => setReceiptState({ payment, member })}
              onOpenRenewForMember={(m) => {
                if (!isOwner) setRenewMember(m);
              }}
              onOpenExpenseDrawer={() => {
                if (!isOwner) setExpenseDrawerOpen(true);
              }}
              onOpenCloseoutDrawer={() => {
                if (!isOwner) setCloseoutDrawerOpen(true);
              }}
              onDataChanged={refreshFromD1}
              loading={refreshing}
              loadError={loadError}
              lastLoadedAt={lastLoadedAt}
            />
          )}

          {activeView === 'reports' && (
            <HistoryReportsView
              members={memberSummaries}
              payments={rawPayments}
              expenses={rawExpenses}
              cashCloseouts={rawCashCloseouts}
              checkins={rawCheckins}
              openingFloatMAD={openingFloatMAD}
              sportsPlans={sportsPlans}
              lang={lang}
              t={t}
              readOnly={isOwner}
              isOwner={isOwner}
              demoCounts={demoCounts}
              onDataChanged={refreshFromD1}
              onPrintReceipt={(payment, member) => setReceiptState({ payment, member })}
            />
          )}

          {activeView === 'staff' && (
            <StaffView
              lang={lang}
              canManageStaff={isOwner}
              canRecordPayout={!isOwner}
              refreshKey={`${lastLoadedAt ?? ""}:${rawExpenses.length}`}
              onRecordPayout={(member) => {
                if (isOwner) return;
                setExpensePrefill({
                  chip: 'salary',
                  staffId: member.id,
                  staffName: member.name,
                });
                setExpenseDrawerOpen(true);
              }}
            />
          )}

          {activeView === 'audit' && isOwner && (
            <AuditLogView lang={lang} />
          )}

          {activeView === 'settings' && (
            <SportsPlansView
              sportsPlans={sportsPlans}
              lang={lang}
              t={t}
              readOnly={isOwner}
              onDataChanged={refreshFromD1}
              loading={refreshing}
              loadError={loadError}
              lastLoadedAt={lastLoadedAt}
              closeoutsCount={rawCashCloseouts.length}
              transactionsCount={rawPayments.length + rawExpenses.length}
              onOpenStaff={() => handleNavigate('staff')}
            />
          )}
        </main>
      </div>

      {/* Frosted-Glass Sticky Bottom Tab Bar for Mobile (Gérant only) */}
      {bottomNavItems.length > 1 && (
      <nav
        aria-label="Mobile navigation"
        className={cn(
          'no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--bg-header)] backdrop-blur-md border-t border-[var(--border-line)] shadow-[var(--shadow-card)] grid px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]',
          bottomNavItems.length === 4 ? 'grid-cols-4' : 'grid-cols-5'
        )}
      >
        {bottomNavItems.map(({ id, shortLabel, Icon }) => {
          const active = activeView === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleNavigate(id)}
              className={cn(
                'min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl py-1 text-xs font-bold transition-colors cursor-pointer',
                active
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              )}
            >
              <span
                className={cn(
                  'flex h-7 w-12 items-center justify-center rounded-xl transition-colors',
                  active
                    ? 'border border-[var(--nav-active-border)] bg-[var(--nav-active-bg)] text-[var(--nav-active-ink)]'
                    : 'bg-transparent'
                )}
              >
                <Icon className="h-4.5 w-4.5" />
              </span>
              <span className="truncate max-w-full leading-none">{shortLabel}</span>
            </button>
          );
        })}
      </nav>
      )}

      </div>

      {/* Quick Renew Member Picker Dialog */}
      <Dialog open={quickRenewPickerOpen} onOpenChange={setQuickRenewPickerOpen}>
        <DialogContent className="no-print max-w-sm">
          <DialogHeader>
            <DialogTitle>{t.renewal.selectMemberTitle}</DialogTitle>
            <DialogDescription>{t.renewal.selectMemberDesc}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="quick-renew-member">{t.receipt.member}</Label>
            <NativeSelect
              id="quick-renew-member"
              value={quickRenewSelectedId}
              onChange={(e) => setQuickRenewSelectedId(e.target.value)}
            >
              {memberSummaries.map((m) => (
                <option key={m.id} value={String(m.id)}>
                  {m.memberCode} — {m.fullName}
                </option>
              ))}
            </NativeSelect>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setQuickRenewPickerOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button onClick={handleConfirmQuickRenewPick} disabled={!quickRenewSelectedId}>
              {t.common.renew}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Slide-Over Drawers (Gerant only) */}
      {!isOwner && (
        <>
          <MemberFormModal
            open={memberFormOpen}
            onOpenChange={setMemberFormOpen}
            editingMember={editingMember}
            allMembers={rawMembers}
            sportsPlans={sportsPlans}
            lang={lang}
            t={t}
            onSaved={async (savedMember, createdPayment) => {
              await refreshFromD1();
              if (createdPayment) {
                setReceiptState({ payment: createdPayment, member: savedMember });
              }
            }}
          />

          <RenewModal
            open={!!renewMember}
            onOpenChange={(open) => !open && setRenewMember(null)}
            member={renewMember}
            sportsPlans={sportsPlans}
            lang={lang}
            t={t}
            onRenewed={async (payment, member) => {
              await refreshFromD1();
              setReceiptState({ payment, member });
            }}
          />

          <CollectInstallmentModal
            open={!!collectMember}
            onOpenChange={(open) => !open && setCollectMember(null)}
            member={collectMember}
            sportsPlans={sportsPlans}
            lang={lang}
            t={t}
            onCollected={async (payment, member) => {
              await refreshFromD1();
              setReceiptState({ payment, member });
            }}
          />

          <ExpenseDrawer
            open={expenseDrawerOpen}
            onOpenChange={(open) => {
              setExpenseDrawerOpen(open);
              if (!open) setExpensePrefill(null);
            }}
            lang={lang}
            t={t}
            availableBalanceMAD={availableCaisseBalanceMAD}
            initialPrefill={expensePrefill}
            onSaved={() => {
              void refreshFromD1();
            }}
          />

          <CashCloseoutDrawer
            open={closeoutDrawerOpen}
            onOpenChange={setCloseoutDrawerOpen}
            openingFloatMAD={openingFloatMAD}
            cashPaymentsTodayMAD={cashPaymentsTodayMAD}
            expensesTodayMAD={expensesTodayMAD}
            lang={lang}
            t={t}
            onClosed={() => {
              void refreshFromD1();
            }}
          />
        </>
      )}

      {/* Detail / Print Modals */}
      <MemberDetailModal
        open={!!activeDetailMember}
        onOpenChange={(open) => !open && setDetailMemberId(null)}
        member={activeDetailMember}
        payments={rawPayments}
        checkins={rawCheckins}
        sportsPlans={sportsPlans}
        lang={lang}
        t={t}
        readOnly={isOwner}
        isOwner={isOwner}
        onEdit={(m) => {
          if (isOwner) return;
          setEditingMember(m);
          setMemberFormOpen(true);
        }}
        onRenew={(m) => {
          if (!isOwner) setRenewMember(m);
        }}
        onCollectPayment={(m) => {
          if (!isOwner) setCollectMember(m);
        }}
        onPayInsurance={(m) => setInsuranceMember(m)}
        onPrintCard={(m) => setCardMember(m)}
        onPrintReceipt={(payment, member) => setReceiptState({ payment, member })}
        onDeleted={refreshFromD1}
      />

      <InsurancePaymentModal
        open={!!insuranceMember}
        onOpenChange={(open) => !open && setInsuranceMember(null)}
        member={insuranceMember}
        lang={lang}
        onSaved={async () => {
          await refreshFromD1();
        }}
        onSendReceipt={(payment, updatedMember) => {
          setReceiptState({ payment, member: updatedMember });
        }}
      />

      <GymSettingsModal
        open={gymSettingsOpen}
        onOpenChange={setGymSettingsOpen}
        lang={lang}
      />

      <ReceiptModal
        open={!!receiptState}
        onOpenChange={(open) => !open && setReceiptState(null)}
        payment={receiptState?.payment ?? null}
        member={receiptState?.member ?? null}
        sportsPlans={sportsPlans}
        lang={lang}
        t={t}
      />

      <MemberCardModal
        open={!!cardMember}
        onOpenChange={(open) => !open && setCardMember(null)}
        member={cardMember}
        lang={lang}
        t={t}
      />



      <Toaster
        theme={theme}
        richColors
        position="bottom-center"
        offset={82}
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
        className="no-print"
      />
    </>
  );
}
