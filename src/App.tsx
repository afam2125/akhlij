import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AnimatePresence, motion } from 'framer-motion';
import { Toaster, toast } from 'sonner';
import {
  BarChart3,
  Dumbbell,
  Eye,
  LayoutDashboard,
  Lock,
  Menu,
  MessageCircle,
  Moon,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AppView,
  CloudSyncMeta,
  CloudSyncSnapshot,
  CloudSyncStatus,
  Language,
  LocalAuthConfig,
  Member,
  MemberFilterPreset,
  MemberWithSummary,
  Payment,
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
  SETTING_KEYS,
  db,
  ensureSeeded,
  getSavedLanguage,
  logCheckInWithGuard,
  saveLanguage,
} from '@/lib/db';
import {
  clearSavedOwnerPin,
  clearSessionUnlockState,
  getLocalAuthConfig,
  getSavedOwnerPin,
  getUnlockedAt,
  saveOwnerPinLocal,
  saveUnlockedAt,
} from '@/lib/auth';
import { promptOwnerPin, resolveOwnerPinPrompt } from '@/lib/owner-pin-prompt';
import {
  CLOUD_GYM_ID,
  computePendingSyncCount,
  fetchCloudSnapshot,
  getCloudSyncMeta,
  probeCloudGymStatus,
  pushSyncToCloud,
  type CloudGymProbeResult,
} from '@/lib/cloud-sync';
import { useAutoLock } from '@/hooks/useAutoLock';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { useTheme } from '@/hooks/useTheme';
import { Button } from '@/components/ui/button';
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
import { OfflineIndicator } from '@/components/shared/OfflineIndicator';
import { MemberAvatar } from '@/components/shared/MemberAvatar';
import { StatusText } from '@/components/shared/StatusText';
import { DashboardView } from '@/components/views/DashboardView';
import { MembersView } from '@/components/views/MembersView';
import { QuickCheckInView } from '@/components/views/QuickCheckInView';
import { PaymentsBackupView } from '@/components/views/PaymentsBackupView';
import { HistoryReportsView } from '@/components/views/HistoryReportsView';
import { SportsPlansView } from '@/components/views/SportsPlansView';
import { MemberFormModal } from '@/components/modals/MemberFormModal';
import { RenewModal } from '@/components/modals/RenewModal';
import { ExpenseDrawer } from '@/components/modals/ExpenseDrawer';
import { CashCloseoutDrawer } from '@/components/modals/CashCloseoutDrawer';
import { ReceiptModal } from '@/components/modals/ReceiptModal';
import { MemberCardModal } from '@/components/modals/MemberCardModal';
import { MemberDetailModal } from '@/components/modals/MemberDetailModal';
import { CloudSyncBadge } from '@/components/shared/CloudSyncBadge';
import { CloudSyncPinDialog, type SyncPinSubmitValues } from '@/components/modals/CloudSyncPinDialog';
import { AuthLockScreen, type SessionPins } from '@/components/auth/AuthLockScreen';
import { cn } from '@/lib/utils';

export default function App() {
  const isOnline = useOnlineStatus();
  const { theme, toggleTheme } = useTheme();
  const [lang, setLang] = useState<Language>('ar');
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [membersFilterPreset, setMembersFilterPreset] = useState<MemberFilterPreset>('all');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [dbReady, setDbReady] = useState(false);
  // Local Auth state: sessionRole stays strictly in memory (never persisted to localStorage)
  const [authConfig, setAuthConfig] = useState<LocalAuthConfig | null>(null);
  const [sessionRole, setSessionRole] = useState<UserRole | null>(null);
  const [showPinSetup, setShowPinSetup] = useState(false);
  const [cloudGymStatus, setCloudGymStatus] = useState<CloudGymProbeResult>('unavailable');
  // Plain-text PINs strictly in memory for /api/sync requests; cleared immediately on lock
  const [sessionPins, setSessionPins] = useState<SessionPins | null>(null);
  const [cloudSyncMeta, setCloudSyncMeta] = useState<CloudSyncMeta>({
    gymId: CLOUD_GYM_ID,
    gymRegistered: false,
    lastSyncedAt: null,
    lastSyncedCloseouts: 0,
    lastSyncedTransactions: 0,
    lastError: null,
  });
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudSnapshot, setCloudSnapshot] = useState<CloudSyncSnapshot | null>(null);
  const [cloudLoading, setCloudLoading] = useState(false);
  const cloudLoadingRef = useRef(false);
  const autoPushTimerRef = useRef<number | null>(null);
  const autoPushInFlightRef = useRef(false);
  const lastAutoPushedSignatureRef = useRef<string | null>(null);
  const [pinDialogState, setPinDialogState] = useState<{
    open: boolean;
    mode: 'push' | 'pull';
    forceFirstReg: boolean;
    pendingRange: { from: string; to: string } | null;
  }>({ open: false, mode: 'push', forceFirstReg: false, pendingRange: null });

  // Command header instant search
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const [commandQuery, setCommandQuery] = useState('');
  const [commandOpen, setCommandOpen] = useState(false);

  // Shared Modals / Drawers state
  const [memberFormOpen, setMemberFormOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [renewMember, setRenewMember] = useState<MemberWithSummary | null>(null);
  const [quickRenewPickerOpen, setQuickRenewPickerOpen] = useState(false);
  const [quickRenewSelectedId, setQuickRenewSelectedId] = useState<string>('');
  const [expenseDrawerOpen, setExpenseDrawerOpen] = useState(false);
  const [closeoutDrawerOpen, setCloseoutDrawerOpen] = useState(false);
  const [detailMemberId, setDetailMemberId] = useState<number | null>(null);
  const [cardMember, setCardMember] = useState<MemberWithSummary | null>(null);
  const [receiptState, setReceiptState] = useState<{
    payment: Payment;
    member: Member;
  } | null>(null);

  const t = translations[lang];

  // Bootstrap DB: read existing Dexie records & local auth config first (NO auto demo seeding)
  useEffect(() => {
    let mounted = true;
    (async () => {
      await ensureSeeded();
      const [savedLang, savedAuth, savedSyncMeta] = await Promise.all([
        getSavedLanguage(),
        getLocalAuthConfig(CLOUD_GYM_ID),
        getCloudSyncMeta(),
      ]);

      // Only probe GET /api/sync if NO local gym auth config exists yet
      let probe: CloudGymProbeResult = 'unavailable';
      if (!savedAuth?.configured && !savedAuth?.pilotSkipped) {
        probe = await probeCloudGymStatus(CLOUD_GYM_ID);
      } else if (savedSyncMeta.gymRegistered) {
        probe = 'exists';
      }

      const savedOwnerPin = getSavedOwnerPin();
      const savedUnlockedAt = getUnlockedAt();

      if (mounted) {
        setLang(savedLang);
        setAuthConfig(savedAuth);
        setCloudSyncMeta(savedSyncMeta);
        setCloudGymStatus(probe);
        if (savedOwnerPin) {
          setSessionPins({ pin: savedOwnerPin, ownerPin: savedOwnerPin });
        }
        if (savedAuth?.pilotSkipped || (savedUnlockedAt && (savedAuth?.configured || savedOwnerPin))) {
          setSessionRole('owner');
        } else {
          setSessionRole(null);
        }
        setDbReady(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const handleLockDesk = useCallback(() => {
    if (autoPushTimerRef.current !== null) {
      window.clearTimeout(autoPushTimerRef.current);
      autoPushTimerRef.current = null;
    }
    lastAutoPushedSignatureRef.current = null;
    resolveOwnerPinPrompt(null);
    clearSessionUnlockState();
    setSessionPins(null);
    setCloudSnapshot(null);
    setPinDialogState((prev) => ({ ...prev, open: false, pendingRange: null }));
    if (authConfig?.configured || cloudGymStatus === 'exists') {
      setSessionRole(null);
      setShowPinSetup(false);
      setCommandOpen(false);
      setMobileMenuOpen(false);
    } else {
      setShowPinSetup(true);
    }
  }, [authConfig, cloudGymStatus]);

  // Optional inactivity auto-lock timer
  useAutoLock(
    dbReady && Boolean(authConfig?.configured) && sessionRole !== null,
    authConfig?.autoLockMinutes ?? 15,
    handleLockDesk
  );

  // Guard restricted views when signed in as Gérant
  useEffect(() => {
    if (sessionRole === 'gerant' && (activeView === 'reports' || activeView === 'settings')) {
      setActiveView('dashboard');
    }
  }, [sessionRole, activeView]);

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

  // Live Dexie subscriptions
  const sportsPlans = useLiveQuery(() => db.sportsPlans.toArray(), [], []);
  const rawMembers = useLiveQuery(() => db.members.toArray(), [], []);
  const rawPayments = useLiveQuery(() => db.payments.toArray(), [], []);
  const rawCheckins = useLiveQuery(() => db.checkins.toArray(), [], []);
  const rawExpenses = useLiveQuery(() => db.expenses.toArray(), [], []);
  const rawCashCloseouts = useLiveQuery(() => db.cashCloseouts.toArray(), [], []);
  const openingFloatEntry = useLiveQuery(
    () => db.settings.get(SETTING_KEYS.OPENING_FLOAT),
    [],
    undefined
  );

  const openingFloatMAD = useMemo(() => {
    const val = Number(openingFloatEntry?.value);
    return Number.isFinite(val) && val >= 0 ? val : 0;
  }, [openingFloatEntry]);

  const memberSummaries = useMemo(
    () => buildMemberSummaries(rawMembers, rawPayments, rawCheckins, sportsPlans),
    [rawMembers, rawPayments, rawCheckins, sportsPlans]
  );

  // Shared live cash figures for CashCloseoutDrawer
  const todayDate = todayISO();
  const cashPaymentsTodayMAD = useMemo(
    () =>
      rawPayments
        .filter((p) => p.paymentMethod === 'cash' && isToday(p.paidAt))
        .reduce((sum, p) => sum + Number(p.amountMAD || 0), 0),
    [rawPayments]
  );
  const expensesTodayMAD = useMemo(
    () =>
      rawExpenses
        .filter((e) => e.date === todayDate)
        .reduce((sum, e) => sum + Number(e.amountMAD || 0), 0),
    [rawExpenses, todayDate]
  );

  // Derived cloud sync status (computed locally, zero network blocking)
  const pendingSyncCount = useMemo(
    () => computePendingSyncCount(cloudSyncMeta, rawCashCloseouts, rawPayments, rawExpenses),
    [cloudSyncMeta, rawCashCloseouts, rawPayments, rawExpenses]
  );

  const cloudSyncStatus: CloudSyncStatus = useMemo(() => {
    if (!isOnline) return 'offline';
    if (cloudSyncing) return 'syncing';
    if (cloudSyncMeta.lastErrorCode) return 'error';
    if (pendingSyncCount > 0 || !cloudSyncMeta.lastSyncedAt) return 'pending';
    return 'synced';
  }, [isOnline, cloudSyncing, cloudSyncMeta.lastErrorCode, pendingSyncCount, cloudSyncMeta.lastSyncedAt]);

  const runPushSync = useCallback(
    async (pins: SessionPins): Promise<boolean> => {
      setCloudSyncing(true);
      try {
        const res = await pushSyncToCloud({
          pin: pins.pin,
          ownerPin: pins.ownerPin,
          gerantPin: pins.gerantPin,
          lang,
        });
        setCloudSyncMeta(res.meta);

        if (res.ok) {
          toast.success(
            t.cloudSync.syncedCountsToast
              .replace('{c}', String(res.syncedCloseouts ?? 0))
              .replace('{t}', String(res.syncedTransactions ?? 0))
          );
          return true;
        }

        toast.error(res.error || t.cloudSync.statusOffline);
        if (res.needsPinSetup) {
          setPinDialogState({
            open: true,
            mode: 'push',
            forceFirstReg: true,
            pendingRange: null,
          });
        } else if (res.unauthorized) {
          clearSavedOwnerPin();
          setSessionPins(null);
          void promptOwnerPin(() => {
            setPinDialogState({
              open: true,
              mode: 'push',
              forceFirstReg: false,
              pendingRange: null,
            });
          });
        }
        return false;
      } finally {
        setCloudSyncing(false);
      }
    },
    [lang, t]
  );

  const handleSyncNow = useCallback(() => {
    if (!isOnline) {
      toast.error(t.cloudSync.statusOffline);
      return;
    }
    const savedOwner = getSavedOwnerPin();
    const activePin = sessionPins?.pin || savedOwner || '';
    const activeOwnerPin = sessionPins?.ownerPin || savedOwner || undefined;
    const canPushDirectly =
      Boolean(activePin) &&
      (cloudSyncMeta.gymRegistered || Boolean(activeOwnerPin && sessionPins?.gerantPin));

    if (canPushDirectly) {
      void runPushSync({
        pin: activePin,
        ownerPin: activeOwnerPin,
        gerantPin: sessionPins?.gerantPin,
      });
      return;
    }

    void promptOwnerPin(() => {
      setPinDialogState({
        open: true,
        mode: 'push',
        forceFirstReg: !cloudSyncMeta.gymRegistered,
        pendingRange: null,
      });
    });
  }, [isOnline, sessionPins, cloudSyncMeta.gymRegistered, runPushSync, t]);

  const runPullCloud = useCallback(
    async (ownerPin: string, fromDate: string, toDate: string): Promise<boolean> => {
      setCloudLoading(true);
      try {
        const res = await fetchCloudSnapshot(ownerPin, fromDate, toDate, lang);
        if (res.ok && res.snapshot) {
          saveOwnerPinLocal(ownerPin);
          setCloudSnapshot(res.snapshot);
          toast.success(t.cloudSync.cloudRefreshedToast);
          return true;
        }
        toast.error(res.error || t.cloudSync.statusOffline);
        if (res.unauthorized) {
          clearSavedOwnerPin();
          setSessionPins((prev) => (prev ? { ...prev, ownerPin: undefined } : null));
          void promptOwnerPin(() => {
            setPinDialogState({
              open: true,
              mode: 'pull',
              forceFirstReg: false,
              pendingRange: { from: fromDate, to: toDate },
            });
          });
        }
        return false;
      } finally {
        setCloudLoading(false);
      }
    },
    [lang, t]
  );

  const handleRefreshFromCloud = useCallback(
    (fromDate: string, toDate: string) => {
      if (!isOnline) {
        toast.error(t.cloudSync.statusOffline);
        return;
      }
      const ownerPin = sessionPins?.ownerPin || getSavedOwnerPin();
      if (ownerPin) {
        void runPullCloud(ownerPin, fromDate, toDate);
        return;
      }
      // Mutex-locked prompt: opens only once even across concurrent calls / Strict Mode double-effects
      void promptOwnerPin(() => {
        setPinDialogState({
          open: true,
          mode: 'pull',
          forceFirstReg: false,
          pendingRange: { from: fromDate, to: toDate },
        });
      });
    },
    [isOnline, sessionPins, runPullCloud, t]
  );

  // Silent background auto-pull for Owner Cloud tab (open + 60s visibility polling)
  const handleAutoRefreshFromCloud = useCallback(
    async (fromDate: string, toDate: string) => {
      const ownerPin = sessionPins?.ownerPin || getSavedOwnerPin();
      if (!navigator.onLine || !ownerPin || cloudLoadingRef.current) return;
      cloudLoadingRef.current = true;
      setCloudLoading(true);
      try {
        const res = await fetchCloudSnapshot(ownerPin, fromDate, toDate, lang);
        if (res.ok && res.snapshot) {
          setCloudSnapshot(res.snapshot);
        } else if (res.unauthorized) {
          clearSavedOwnerPin();
        }
      } finally {
        cloudLoadingRef.current = false;
        setCloudLoading(false);
      }
    },
    [sessionPins, lang]
  );

  // Deterministic fingerprint of financial tables to detect saves/edits/deletes automatically
  const syncDataSignature = useMemo(() => {
    const latestCloseout = rawCashCloseouts.reduce(
      (max, c) => (c.closedAt > max ? c.closedAt : max),
      ''
    );
    const latestPayment = rawPayments.reduce(
      (max, p) => (p.paidAt > max ? p.paidAt : max),
      ''
    );
    const latestExpense = rawExpenses.reduce(
      (max, e) => (e.spentAt > max ? e.spentAt : max),
      ''
    );
    return `${rawCashCloseouts.length}:${latestCloseout}|${rawPayments.length}:${latestPayment}|${rawExpenses.length}:${latestExpense}`;
  }, [rawCashCloseouts, rawPayments, rawExpenses]);

  const runSilentAutoPush = useCallback(async () => {
    if (!navigator.onLine || autoPushInFlightRef.current) return;
    const savedOwner = getSavedOwnerPin();
    const activePin = sessionPins?.pin || savedOwner;
    const activeOwnerPin = sessionPins?.ownerPin || savedOwner || undefined;
    if (!activePin) return; // Never prompt during background auto-sync if PIN isn't saved
    const canPush =
      cloudSyncMeta.gymRegistered || Boolean(activeOwnerPin && sessionPins?.gerantPin);
    if (!canPush) return;

    autoPushInFlightRef.current = true;
    setCloudSyncing(true);
    try {
      const res = await pushSyncToCloud({
        pin: activePin,
        ownerPin: activeOwnerPin,
        gerantPin: sessionPins?.gerantPin,
        lang,
      });
      setCloudSyncMeta(res.meta);
      if (res.ok) {
        lastAutoPushedSignatureRef.current = syncDataSignature;
      } else if (res.unauthorized) {
        clearSavedOwnerPin();
      }
    } catch (err) {
      console.error('[cloud-sync] auto-push unexpected error:', err instanceof Error ? err.message : err);
    } finally {
      autoPushInFlightRef.current = false;
      setCloudSyncing(false);
    }
  }, [sessionPins, cloudSyncMeta.gymRegistered, lang, syncDataSignature]);

  const scheduleDebouncedAutoPush = useCallback(
    (delayMs = 2000) => {
      if (autoPushTimerRef.current !== null) {
        window.clearTimeout(autoPushTimerRef.current);
      }
      autoPushTimerRef.current = window.setTimeout(() => {
        autoPushTimerRef.current = null;
        void runSilentAutoPush();
      }, delayMs);
    },
    [runSilentAutoPush]
  );

  // Auto-push once on login/startup AND 2s debounced after any payment/expense/closeout save
  useEffect(() => {
    const hasPin = Boolean(sessionPins?.pin || getSavedOwnerPin());
    if (!dbReady || sessionRole === null || !hasPin || !isOnline) return;
    const canPush =
      cloudSyncMeta.gymRegistered ||
      Boolean((sessionPins?.ownerPin || getSavedOwnerPin()) && sessionPins?.gerantPin);
    if (!canPush) return;
    if (lastAutoPushedSignatureRef.current === syncDataSignature) return;

    scheduleDebouncedAutoPush(2000);
    return () => {
      if (autoPushTimerRef.current !== null) {
        window.clearTimeout(autoPushTimerRef.current);
        autoPushTimerRef.current = null;
      }
    };
  }, [
    dbReady,
    sessionRole,
    sessionPins,
    isOnline,
    cloudSyncMeta.gymRegistered,
    syncDataSignature,
    scheduleDebouncedAutoPush,
  ]);

  // Auto-push whenever internet connectivity returns
  useEffect(() => {
    const onOnline = () => {
      if (dbReady && sessionRole !== null && (sessionPins?.pin || getSavedOwnerPin())) {
        scheduleDebouncedAutoPush(2000);
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [dbReady, sessionRole, sessionPins, scheduleDebouncedAutoPush]);

  const handlePinDialogSubmit = useCallback(
    async (values: SyncPinSubmitValues) => {
      if (pinDialogState.mode === 'pull') {
        const range = pinDialogState.pendingRange ?? { from: todayDate, to: todayDate };
        const ownerPin = values.ownerPin || values.pin;
        const ok = await runPullCloud(ownerPin, range.from, range.to);
        if (ok) {
          saveOwnerPinLocal(ownerPin);
          setSessionPins((prev) => ({
            pin: prev?.pin || ownerPin,
            gerantPin: prev?.gerantPin,
            ownerPin,
          }));
          setPinDialogState((prev) => ({ ...prev, open: false, pendingRange: null }));
          resolveOwnerPinPrompt(ownerPin);
        }
        return;
      }

      const nextPins: SessionPins = {
        pin: values.pin,
        ownerPin: values.ownerPin,
        gerantPin: values.gerantPin,
      };
      setPinDialogState((prev) => ({ ...prev, open: false, pendingRange: null }));
      const ok = await runPushSync(nextPins);
      if (ok) {
        if (nextPins.ownerPin) saveOwnerPinLocal(nextPins.ownerPin);
        setSessionPins((prev) => ({
          pin: nextPins.pin,
          ownerPin: nextPins.ownerPin ?? prev?.ownerPin,
          gerantPin: nextPins.gerantPin ?? prev?.gerantPin,
        }));
        resolveOwnerPinPrompt(nextPins.ownerPin ?? nextPins.pin);
      } else {
        resolveOwnerPinPrompt(null);
      }
    },
    [pinDialogState, todayDate, runPullCloud, runPushSync]
  );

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

  const switchLanguage = async (next: Language) => {
    if (next === lang) return;
    setLang(next);
    await saveLanguage(next);
  };

  const isOwner = sessionRole === 'owner';

  const allNavItems: Array<{
    id: AppView;
    label: string;
    shortLabel: string;
    Icon: React.ComponentType<{ className?: string }>;
    ownerOnly?: boolean;
  }> = [
    { id: 'dashboard', label: t.nav.dashboard, shortLabel: t.nav.dashboard, Icon: LayoutDashboard },
    { id: 'members', label: t.nav.members, shortLabel: t.nav.members, Icon: Users },
    { id: 'checkin', label: t.nav.checkin, shortLabel: lang === 'ar' ? 'الحضور' : 'Pointage', Icon: QrCode },
    { id: 'payments', label: t.nav.payments, shortLabel: lang === 'ar' ? 'الصندوق' : 'Caisse', Icon: Wallet },
    { id: 'reports', label: t.nav.reports, shortLabel: lang === 'ar' ? 'التقارير' : 'Rapports', Icon: BarChart3, ownerOnly: true },
    { id: 'settings', label: t.nav.settings, shortLabel: lang === 'ar' ? 'الأثمنة' : 'Tarifs', Icon: SlidersHorizontal, ownerOnly: true },
  ];

  const navItems = allNavItems.filter((item) => !item.ownerOnly || isOwner);

  // Mobile sticky frosted-glass bottom tab bar (1-thumb views filtered by role)
  const bottomNavItems = navItems.filter((item) => item.id !== 'settings');

  const viewMeta: Record<AppView, { title: string; subtitle: string }> = {
    dashboard: { title: t.dashboard.title, subtitle: t.dashboard.subtitle },
    members: { title: t.members.title, subtitle: t.members.subtitle },
    checkin: { title: t.checkin.title, subtitle: t.checkin.subtitle },
    payments: { title: t.payments.title, subtitle: t.payments.subtitle },
    reports: { title: t.reports.title, subtitle: t.reports.subtitle },
    settings: { title: t.settings.title, subtitle: t.settings.subtitle },
  };

  const handleOpenAddMember = () => {
    setEditingMember(null);
    setMemberFormOpen(true);
  };

  const handleNavigate = (view: AppView, preset?: MemberFilterPreset) => {
    if (!isOwner && (view === 'reports' || view === 'settings')) {
      toast.warning(t.auth.restrictedViewNotice);
      return;
    }
    if (view === 'members' && preset) {
      setMembersFilterPreset(preset);
    } else if (view === 'members') {
      setMembersFilterPreset('all');
    }
    setActiveView(view);
    setMobileMenuOpen(false);
  };

  const handleOpenQuickRenew = () => {
    if (memberSummaries.length === 0) return;
    setQuickRenewSelectedId(String(memberSummaries[0].id));
    setQuickRenewPickerOpen(true);
  };

  const handleConfirmQuickRenewPick = () => {
    const found = memberSummaries.find((m) => String(m.id) === quickRenewSelectedId);
    if (!found) return;
    setQuickRenewPickerOpen(false);
    setRenewMember(found);
  };

  const handleCommandCheckIn = useCallback(
    async (member: MemberWithSummary) => {
      const sportName = getSportDisplayName(member.sportPlan, lang);
      const isExpiredOrNone =
        member.computedStatus === 'expired' || member.computedStatus === 'none';
      const result = await logCheckInWithGuard(member, sportName, isExpiredOrNone);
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
    },
    [lang, t]
  );

  // Wait for IndexedDB bootstrap before choosing Lock vs Setup vs App
  if (!dbReady) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center">
        <p className="text-base font-bold text-[var(--text-muted)]">{t.common.loading}</p>
      </div>
    );
  }

  // Only show the initial PIN setup screen if no local gym config exists AND GET /api/sync returned 404
  const hasLocalConfig = Boolean(authConfig?.configured) || Boolean(authConfig?.pilotSkipped);
  const needsSetupScreen = showPinSetup || (!hasLocalConfig && cloudGymStatus === 'not_found');
  const needsUnlockScreen =
    (Boolean(authConfig?.configured) || (!authConfig?.pilotSkipped && cloudGymStatus !== 'not_found')) &&
    sessionRole === null;

  if (needsSetupScreen || needsUnlockScreen) {
    return (
      <>
        <AuthLockScreen
          authConfig={authConfig}
          initialMode={needsSetupScreen ? 'setup' : 'unlock'}
          isFirstRun={!hasLocalConfig && cloudGymStatus === 'not_found' && !showPinSetup}
          cloudGymStatus={cloudGymStatus}
          lang={lang}
          t={t}
          onSwitchLang={(next) => void switchLanguage(next)}
          onConfigChange={(cfg) => setAuthConfig(cfg)}
          onCancelSetup={
            showPinSetup && sessionRole !== null ? () => setShowPinSetup(false) : undefined
          }
          onUnlock={(role, updatedConfig, unlockedPins) => {
            if (updatedConfig) setAuthConfig(updatedConfig);
            saveUnlockedAt();
            if (unlockedPins?.ownerPin) {
              saveOwnerPinLocal(unlockedPins.ownerPin);
            }
            setSessionPins(unlockedPins ?? null);
            setSessionRole(role);
            setShowPinSetup(false);
            if (role === 'gerant') {
              setActiveView((prev) =>
                prev === 'reports' || prev === 'settings' ? 'dashboard' : prev
              );
            }
          }}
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
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex text-[15px] sm:text-base">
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
          'no-print fixed inset-y-0 start-0 z-50 flex flex-col border-e border-[var(--border-line)] bg-[var(--bg-surface)] shadow-2xl lg:shadow-none transition-all duration-200 lg:static lg:translate-x-0',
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
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-volt)] text-[var(--accent-volt-ink)] shadow-[0_0_20px_rgba(163,230,53,0.25)]">
              <Dumbbell className="h-5 w-5" />
            </div>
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
                    ? 'text-[var(--accent-volt-ink)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]',
                  sidebarCollapsed && 'lg:justify-center lg:px-2'
                )}
              >
                {active && (
                  <motion.span
                    layoutId="sidebar-active-pill"
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute inset-0 rounded-xl bg-[var(--accent-volt)] shadow-[0_2px_14px_rgba(163,230,53,0.22)]"
                  />
                )}
                <Icon
                  className={cn(
                    'relative z-10 h-5 w-5 shrink-0',
                    active ? 'text-[var(--accent-volt-ink)]' : 'text-[var(--text-muted)]'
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

            {/* Global Command Search (`/` or `Ctrl+K`) */}
            <div ref={searchBoxRef} className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                ref={searchInputRef}
                type="text"
                value={commandQuery}
                onFocus={() => setCommandOpen(true)}
                onChange={(e) => {
                  setCommandQuery(e.target.value);
                  setCommandOpen(true);
                }}
                placeholder={t.common.commandPlaceholder}
                className="w-full h-11 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] ps-10 pe-12 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none transition-all focus:border-[var(--accent-volt)] focus:ring-2 focus:ring-[var(--accent-volt)]/20"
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
                    className="absolute top-full mt-2 inset-x-0 z-50 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden"
                  >
                    {commandResults.length === 0 ? (
                      <div className="py-7 px-4 text-center text-sm text-[var(--text-muted)]">
                        {t.common.noCommandMatches}
                      </div>
                    ) : (
                      <div className="divide-y divide-[var(--border-line)] max-h-80 overflow-y-auto">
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
                              className="flex items-center justify-between gap-2 px-3.5 py-3 hover:bg-[var(--bg-surface-hover)] transition-colors"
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
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Compact Local / Offline Status Pill */}
            <div
              className="hidden 2xl:inline-flex items-center gap-2 rounded-full border border-[var(--border-line)] bg-[var(--bg-surface-2)] px-3 py-1.5 text-xs font-bold text-[var(--text-secondary)]"
              title={t.common.offlineBadge}
            >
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
                {isOnline ? t.common.localReady : t.common.offlineMode}
              </span>
            </div>

            {/* Cloud Sync Status Badge + Sync Now Button */}
            <CloudSyncBadge
              status={cloudSyncStatus}
              pendingCount={pendingSyncCount}
              lastSyncedAt={cloudSyncMeta.lastSyncedAt}
              errorCode={cloudSyncMeta.lastErrorCode}
              errorMessage={cloudSyncMeta.lastError}
              lang={lang}
              t={t}
              onSyncNow={handleSyncNow}
            />

            {/* Real Dark / Light Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'dark' ? (lang === 'ar' ? 'الوضع الفاتح' : 'Mode clair') : (lang === 'ar' ? 'الوضع الداكن' : 'Mode sombre')}
              aria-label={theme === 'dark' ? (lang === 'ar' ? 'الوضع الفاتح' : 'Mode clair') : (lang === 'ar' ? 'الوضع الداكن' : 'Mode sombre')}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:border-[var(--accent-volt-border)] hover:text-[var(--accent-volt)] transition-colors cursor-pointer shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="h-4.5 w-4.5 text-[var(--accent-amber)]" />
              ) : (
                <Moon className="h-4.5 w-4.5" />
              )}
            </button>

            {/* Sliding Segmented AR | FR Toggle */}
            <div
              role="group"
              aria-label="Language switch"
              className="inline-flex items-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-2)] p-0.5"
            >
              {(['ar', 'fr'] as Language[]).map((code) => {
                const selected = lang === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => switchLanguage(code)}
                    className={cn(
                      'relative px-3 py-1.5 text-xs font-extrabold font-num rounded-lg transition-colors cursor-pointer',
                      selected
                        ? 'text-[var(--accent-volt-ink)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    )}
                  >
                    {selected && (
                      <motion.span
                        layoutId="header-lang-pill"
                        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute inset-0 rounded-lg bg-[var(--accent-volt)]"
                      />
                    )}
                    <span className="relative z-10 uppercase">{code}</span>
                  </button>
                );
              })}
            </div>

            {/* Compact Role Pill */}
            {authConfig?.configured && sessionRole && (
              <span
                className={cn(
                  'hidden xl:inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-extrabold whitespace-nowrap',
                  sessionRole === 'owner'
                    ? 'border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
                    : 'border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)] text-[var(--accent-cyan)]'
                )}
              >
                {sessionRole === 'owner' ? (
                  <ShieldCheck className="h-3.5 w-3.5" />
                ) : (
                  <UserCheck className="h-3.5 w-3.5" />
                )}
                <span>{sessionRole === 'owner' ? t.auth.roleOwner : t.auth.roleGerant}</span>
              </span>
            )}

            {/* 1-Click Lock Desk / Enable PIN Button */}
            <button
              type="button"
              onClick={handleLockDesk}
              title={authConfig?.configured ? t.auth.lockDesk : t.auth.setupPinsCta}
              aria-label={authConfig?.configured ? t.auth.lockDesk : t.auth.setupPinsCta}
              className={cn(
                'inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border px-2.5 sm:px-3 text-xs font-extrabold transition-colors cursor-pointer shrink-0',
                authConfig?.configured
                  ? 'border-[var(--border-strong)] bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:border-[var(--accent-rose-border)] hover:text-[var(--accent-rose)]'
                  : 'border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] hover:bg-[var(--accent-amber-soft)]/80'
              )}
            >
              <Lock className="h-4 w-4" />
              <span className="hidden md:inline whitespace-nowrap">
                {authConfig?.configured ? t.auth.lockDesk : t.auth.setupPinsCta}
              </span>
            </button>

            <Button
              size="sm"
              className="hidden sm:inline-flex min-h-[42px] h-10.5 px-4 rounded-xl text-sm font-extrabold"
              onClick={handleOpenAddMember}
            >
              <Plus className="h-4 w-4" />
              <span>{t.common.addMember}</span>
            </Button>
          </div>
        </header>

        {/* Active View Viewport */}
        <main className="no-print pb-mobile-nav flex-1 p-4 sm:p-6 lg:p-8 max-w-[1460px] w-full mx-auto">
          {!dbReady ? (
            <div className="flex items-center justify-center py-24 text-base font-semibold text-[var(--text-muted)]">
              {t.common.loading}
            </div>
          ) : (
            <>
              <div className="sm:hidden mb-4">
                <h1 className="text-xl font-extrabold tracking-tight text-[var(--text-primary)] leading-tight">
                  {viewMeta[activeView].title}
                </h1>
                <p className="text-sm text-[var(--text-muted)] mt-0.5">{viewMeta[activeView].subtitle}</p>
              </div>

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
                  onAddMember={handleOpenAddMember}
                  onQuickRenew={handleOpenQuickRenew}
                  onOpenExpense={() => setExpenseDrawerOpen(true)}
                  onOpenCloseout={() => setCloseoutDrawerOpen(true)}
                  onRenew={(m) => setRenewMember(m)}
                  onOpenMemberDetail={(m) => setDetailMemberId(m.id)}
                  onNavigateCheckIn={() => handleNavigate('checkin')}
                  onNavigateMembers={(preset) => handleNavigate('members', preset)}
                />
              )}

              {activeView === 'members' && (
                <MembersView
                  members={memberSummaries}
                  sportsPlans={sportsPlans}
                  initialFilterPreset={membersFilterPreset}
                  lang={lang}
                  t={t}
                  onAddMember={handleOpenAddMember}
                  onRenew={(m) => setRenewMember(m)}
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
                  onRenew={(m) => setRenewMember(m)}
                />
              )}

              {activeView === 'payments' && (
                <PaymentsBackupView
                  members={memberSummaries}
                  payments={rawPayments}
                  expenses={rawExpenses}
                  cashCloseouts={rawCashCloseouts}
                  sportsPlans={sportsPlans}
                  lang={lang}
                  t={t}
                  userRole={sessionRole ?? 'gerant'}
                  onPrintReceipt={(payment, member) => setReceiptState({ payment, member })}
                  onOpenRenewForMember={(m) => setRenewMember(m)}
                  onOpenExpenseDrawer={() => setExpenseDrawerOpen(true)}
                  onOpenCloseoutDrawer={() => setCloseoutDrawerOpen(true)}
                  cloudSyncMeta={cloudSyncMeta}
                  cloudSyncStatus={cloudSyncStatus}
                  cloudPendingCount={pendingSyncCount}
                  onSyncNow={handleSyncNow}
                />
              )}

              {activeView === 'reports' && isOwner && (
                <HistoryReportsView
                  members={memberSummaries}
                  sportsPlans={sportsPlans}
                  lang={lang}
                  t={t}
                  onPrintReceipt={(payment, member) => setReceiptState({ payment, member })}
                  cloudSnapshot={cloudSnapshot}
                  cloudLoading={cloudLoading}
                  hasOwnerPin={Boolean(sessionPins?.ownerPin)}
                  onRefreshFromCloud={handleRefreshFromCloud}
                  onAutoRefreshFromCloud={handleAutoRefreshFromCloud}
                />
              )}

              {activeView === 'settings' && isOwner && (
                <SportsPlansView
                  sportsPlans={sportsPlans}
                  lang={lang}
                  t={t}
                  authConfig={authConfig}
                  onAuthConfigChange={(cfg) => setAuthConfig(cfg)}
                  onOpenPinSetup={() => setShowPinSetup(true)}
                  onLockNow={handleLockDesk}
                  cloudSyncMeta={cloudSyncMeta}
                  cloudSyncStatus={cloudSyncStatus}
                  cloudPendingCount={pendingSyncCount}
                  cloudCloseoutsCount={rawCashCloseouts.length}
                  cloudTransactionsCount={rawPayments.length + rawExpenses.length}
                  onSyncNow={handleSyncNow}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Frosted-Glass Sticky Bottom Tab Bar for Mobile */}
      <nav
        aria-label="Mobile navigation"
        className={cn(
          'no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--bg-header)] backdrop-blur-md border-t border-[var(--border-line)] shadow-[0_-6px_24px_rgba(0,0,0,0.3)] grid px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]',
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
                  ? 'text-[var(--accent-volt)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              )}
            >
              <span
                className={cn(
                  'flex h-7 w-12 items-center justify-center rounded-xl transition-colors',
                  active
                    ? 'bg-[var(--accent-volt)] text-[var(--accent-volt-ink)] shadow-[0_0_12px_rgba(163,230,53,0.25)]'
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

      {/* Slide-Over Drawers */}
      <MemberFormModal
        open={memberFormOpen}
        onOpenChange={setMemberFormOpen}
        editingMember={editingMember}
        allMembers={rawMembers}
        sportsPlans={sportsPlans}
        lang={lang}
        t={t}
        onSaved={(savedMember, createdPayment) => {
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
        onRenewed={(payment, member) => {
          setReceiptState({ payment, member });
        }}
      />

      <ExpenseDrawer
        open={expenseDrawerOpen}
        onOpenChange={setExpenseDrawerOpen}
        lang={lang}
        t={t}
      />

      <CashCloseoutDrawer
        open={closeoutDrawerOpen}
        onOpenChange={setCloseoutDrawerOpen}
        openingFloatMAD={openingFloatMAD}
        cashPaymentsTodayMAD={cashPaymentsTodayMAD}
        expensesTodayMAD={expensesTodayMAD}
        lang={lang}
        t={t}
      />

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
        userRole={sessionRole ?? 'gerant'}
        onEdit={(m) => {
          setEditingMember(m);
          setMemberFormOpen(true);
        }}
        onRenew={(m) => setRenewMember(m)}
        onPrintCard={(m) => setCardMember(m)}
        onPrintReceipt={(payment, member) => setReceiptState({ payment, member })}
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

      <CloudSyncPinDialog
        open={pinDialogState.open}
        mode={pinDialogState.mode}
        firstRegistration={pinDialogState.forceFirstReg || !cloudSyncMeta.gymRegistered}
        busy={cloudSyncing || cloudLoading}
        t={t}
        onOpenChange={(open) => {
          if (!open) resolveOwnerPinPrompt(null);
          setPinDialogState((prev) => ({
            ...prev,
            open,
            pendingRange: open ? prev.pendingRange : null,
          }));
        }}
        onSubmit={handlePinDialogSubmit}
      />

      <OfflineIndicator t={t} />
      <Toaster
        theme={theme}
        richColors
        position="bottom-center"
        offset={82}
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
        className="no-print"
      />
    </div>
  );
}
