import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Pencil,
  RotateCcw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  DataScopeFilter,
  Expense,
  Language,
  MemberFilterPreset,
  MemberWithSummary,
  Payment,
  SportPlan,
} from '@/types/gym';
import { formatRemainingLabel, type Translations } from '@/lib/i18n';
import {
  BADGE_COLOR_STYLES,
  formatLocalDate,
  formatMAD,
  getSportDisplayName,
  normalizePhoneForCompare,
  roundMAD,
  todayISO,
} from '@/lib/business-logic';
import { computeExpenseBucketsSummary } from '@/lib/expense-buckets';
import { getInsuranceStatus } from '@/lib/insurance';
import {
  getSavedMonthlyCashGoal,
  saveMonthlyCashGoal,
} from '@/components/reports/ReportsGamificationStrip';
import { Drawer } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/select-native';
import { MemberAvatar } from '@/components/shared/MemberAvatar';
import { AnimatedNumber } from '@/components/shared/AnimatedNumber';
import { cn } from '@/lib/utils';

const DEFAULT_GYM_SCOPE_ID = 'salle-akhlij';

const AR_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'ماي',
  'يونيو',
  'يوليوز',
  'غشت',
  'شتنبر',
  'أكتوبر',
  'نونبر',
  'دجنبر',
];

const FR_MONTHS = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

function formatMonthLabel(monthKey: string, lang: Language): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const year = match[1];
  const monthIdx = Math.max(0, Math.min(11, Number(match[2]) - 1));
  return lang === 'ar' ? `${AR_MONTHS[monthIdx]} ${year}` : `${FR_MONTHS[monthIdx]} ${year}`;
}

function shiftMonthKey(monthKey: string, delta: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return todayISO().slice(0, 7);
  const d = new Date(Number(match[1]), Number(match[2]) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getRecordMonthKey(rawDate?: string | null): string {
  if (!rawDate) return '';
  if (/^\d{4}-\d{2}/.test(rawDate) && !rawDate.includes('T')) {
    return rawDate.slice(0, 7);
  }
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) {
    return rawDate.slice(0, 7);
  }
  return formatLocalDate(parsed).slice(0, 7);
}

function matchesScope(isDemo: boolean | undefined, scope: DataScopeFilter): boolean {
  if (scope === 'real') return !isDemo;
  if (scope === 'demo') return Boolean(isDemo);
  return true;
}

interface OwnerMobileOverviewProps {
  members: MemberWithSummary[];
  payments: Payment[];
  expenses: Expense[];
  sportsPlans: SportPlan[];
  lang: Language;
  t: Translations;
  onOpenMemberDetail: (member: MemberWithSummary) => void;
  onNavigateMembers: (preset?: MemberFilterPreset) => void;
}

export const OwnerMobileOverview: React.FC<OwnerMobileOverviewProps> = ({
  members,
  payments,
  expenses,
  sportsPlans,
  lang,
  t,
  onOpenMemberDetail,
  onNavigateMembers,
}) => {
  const isAr = lang === 'ar';
  const currentMonth = useMemo(() => todayISO().slice(0, 7), []);
  const currencyLabel = t.common.currency;

  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonth);
  const [sportFilter, setSportFilter] = useState<string>('all');
  const [scopeFilter, setScopeFilter] = useState<DataScopeFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterOpen, setFilterOpen] = useState<boolean>(false);
  const [showBreakdown, setShowBreakdown] = useState<boolean>(false);

  // Configurable monthly goal synced with ReportsGamificationStrip storage key
  const [goalMAD, setGoalMAD] = useState<number>(() =>
    getSavedMonthlyCashGoal(DEFAULT_GYM_SCOPE_ID, 'all')
  );
  const [editingGoal, setEditingGoal] = useState<boolean>(false);
  const [goalDraft, setGoalDraft] = useState<string>(() =>
    String(getSavedMonthlyCashGoal(DEFAULT_GYM_SCOPE_ID, 'all'))
  );

  useEffect(() => {
    const saved = getSavedMonthlyCashGoal(DEFAULT_GYM_SCOPE_ID, scopeFilter);
    setGoalMAD(saved);
    setGoalDraft(String(saved));
    setEditingGoal(false);
  }, [scopeFilter]);

  const handleSaveGoal = () => {
    const numeric = Number(goalDraft.replace(',', '.'));
    if (!Number.isFinite(numeric) || numeric < 100) {
      setGoalDraft(String(goalMAD));
      setEditingGoal(false);
      return;
    }
    const rounded = Math.round(numeric);
    saveMonthlyCashGoal(rounded, DEFAULT_GYM_SCOPE_ID, scopeFilter);
    setGoalMAD(rounded);
    setGoalDraft(String(rounded));
    setEditingGoal(false);
  };

  const hasNonDefaultFilters =
    selectedMonth !== currentMonth ||
    sportFilter !== 'all' ||
    scopeFilter !== 'all' ||
    searchQuery.trim().length > 0;

  const activeFilterCount =
    (selectedMonth !== currentMonth ? 1 : 0) +
    (sportFilter !== 'all' ? 1 : 0) +
    (scopeFilter !== 'all' ? 1 : 0) +
    (searchQuery.trim().length > 0 ? 1 : 0);

  const scopedMembers = useMemo(() => {
    return members.filter((m) => {
      if (!matchesScope(m.isDemo, scopeFilter)) return false;
      if (sportFilter !== 'all' && String(m.sportPlanId) !== sportFilter) return false;
      return true;
    });
  }, [members, scopeFilter, sportFilter]);

  const memberSportMap = useMemo(() => {
    const map = new Map<number, number>();
    for (const m of members) {
      if (m.id != null) map.set(m.id, m.sportPlanId);
    }
    return map;
  }, [members]);

  const monthPayments = useMemo(() => {
    return payments.filter((p) => {
      if (p.voidedAt) return false;
      if (!matchesScope(p.isDemo, scopeFilter)) return false;
      if (getRecordMonthKey(p.paidAt) !== selectedMonth) return false;
      if (sportFilter !== 'all') {
        const spId = p.sportPlanId ?? memberSportMap.get(p.memberId);
        if (String(spId) !== sportFilter) return false;
      }
      return true;
    });
  }, [payments, scopeFilter, selectedMonth, sportFilter, memberSportMap]);

  const monthExpenses = useMemo(() => {
    return expenses.filter((e) => {
      if (e.voidedAt) return false;
      if (!matchesScope(e.isDemo, scopeFilter)) return false;
      if (getRecordMonthKey(e.date) !== selectedMonth) return false;
      return true;
    });
  }, [expenses, scopeFilter, selectedMonth]);

  // Existing financial bucket formulas (exact single source of truth)
  const finance = useMemo(
    () => computeExpenseBucketsSummary(monthPayments, monthExpenses),
    [monthPayments, monthExpenses]
  );

  // Member counts & deltas
  const memberStats = useMemo(() => {
    const activeCount = scopedMembers.filter((m) => m.computedStatus === 'active').length;
    const newThisMonth = scopedMembers.filter(
      (m) => getRecordMonthKey(m.createdAt) === selectedMonth
    ).length;
    const expiredCount = scopedMembers.filter((m) => m.computedStatus === 'expired').length;
    const expiringCount = scopedMembers.filter((m) => m.computedStatus === 'expiring').length;
    const uninsuredCount = scopedMembers.filter(
      (m) => getInsuranceStatus(m.insurancePaidUntil).status === 'expired'
    ).length;
    const debtorsCount = scopedMembers.filter((m) => m.balanceDueMAD > 0).length;

    return {
      activeCount,
      newThisMonth,
      expiredCount,
      expiringCount,
      uninsuredCount,
      debtorsCount,
    };
  }, [scopedMembers, selectedMonth]);

  // Gym Health meter calculation
  const goalPctRaw = goalMAD > 0 ? Math.round((finance.collectedCashMAD / goalMAD) * 100) : 0;
  const goalPctClamped = Math.max(0, Math.min(100, goalPctRaw));

  const healthTier = useMemo<'excellent' | 'good' | 'attention'>(() => {
    if (finance.realProfitMAD < 0) return 'attention';
    if (goalPctRaw >= 80) return 'excellent';
    if (goalPctRaw >= 50) return 'good';
    return 'attention';
  }, [finance.realProfitMAD, goalPctRaw]);

  const healthMeta = useMemo(() => {
    if (healthTier === 'excellent') {
      return {
        dot: 'bg-emerald-500',
        ringStroke: '#10b981',
        badgeClass:
          'bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)] border-[var(--accent-emerald-border)]',
        label: isAr ? 'أداء ممتاز' : 'Excellent',
      };
    }
    if (healthTier === 'good') {
      return {
        dot: 'bg-amber-500',
        ringStroke: '#f59e0b',
        badgeClass:
          'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] border-[var(--accent-amber-border)]',
        label: isAr ? 'في المسار' : 'En bonne voie',
      };
    }
    return {
      dot: 'bg-rose-500',
      ringStroke: '#f43f5e',
      badgeClass:
        'bg-[var(--accent-rose-soft)] text-[var(--accent-rose)] border-[var(--accent-rose-border)]',
      label: isAr ? 'يحتاج متابعة' : 'Attention',
    };
  }, [healthTier, isAr]);

  // Revenue by sport (compact stacked horizontal bars, zero sideways scroll)
  const revenueBySport = useMemo(() => {
    const totals = new Map<number, number>();
    for (const p of monthPayments) {
      const spId = p.sportPlanId ?? memberSportMap.get(p.memberId);
      if (!spId) continue;
      totals.set(spId, roundMAD((totals.get(spId) ?? 0) + Number(p.amountMAD || 0)));
    }
    const items = sportsPlans
      .map((plan) => {
        const amount = plan.id != null ? (totals.get(plan.id) ?? 0) : 0;
        const badgeStyle = BADGE_COLOR_STYLES[plan.colorBadge] ?? BADGE_COLOR_STYLES.emerald;
        return {
          id: plan.id,
          name: getSportDisplayName(plan, lang),
          amount,
          color: badgeStyle.hex,
        };
      })
      .filter((x) => x.amount > 0)
      .sort((a, b) => b.amount - a.amount);

    const maxAmount = items.reduce((m, x) => Math.max(m, x.amount), 0);
    return items.map((item) => ({
      ...item,
      pct: maxAmount > 0 ? Math.max(6, Math.round((item.amount / maxAmount) * 100)) : 0,
    }));
  }, [monthPayments, memberSportMap, sportsPlans, lang]);

  // Stacked expense breakdown bars
  const maxExpenseBucket = Math.max(
    finance.operatingMAD,
    finance.staffMAD,
    finance.ownerWithdrawalMAD,
    1
  );

  // Compact attention list (no horizontal scrolling table)
  const attentionList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qPhone = normalizePhoneForCompare(searchQuery);

    return scopedMembers
      .filter((m) => {
        const needsAttention =
          m.computedStatus === 'expiring' ||
          m.computedStatus === 'expired' ||
          m.balanceDueMAD > 0;
        if (!q && !needsAttention) return false;
        if (!q) return true;
        const sportName = getSportDisplayName(m.sportPlan, lang).toLowerCase();
        return (
          m.fullName.toLowerCase().includes(q) ||
          m.memberCode.toLowerCase().includes(q) ||
          m.phone.toLowerCase().includes(q) ||
          sportName.includes(q) ||
          (qPhone.length >= 3 && normalizePhoneForCompare(m.phone).includes(qPhone))
        );
      })
      .sort((a, b) => {
        const rank = (m: MemberWithSummary) =>
          m.balanceDueMAD > 0 ? 0 : m.computedStatus === 'expired' ? 1 : m.computedStatus === 'expiring' ? 2 : 3;
        const r = rank(a) - rank(b);
        if (r !== 0) return r;
        return (a.daysRemaining ?? 999) - (b.daysRemaining ?? 999);
      })
      .slice(0, 5);
  }, [scopedMembers, searchQuery, lang]);

  const monthLabel = formatMonthLabel(selectedMonth, lang);
  const activeSportName =
    sportFilter !== 'all'
      ? (() => {
          const sp = sportsPlans.find((s) => String(s.id) === sportFilter);
          return sp ? getSportDisplayName(sp, lang) : '';
        })()
      : '';

  const ringRadius = 34;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - goalPctClamped / 100);

  const resetFilters = () => {
    setSelectedMonth(currentMonth);
    setSportFilter('all');
    setScopeFilter('all');
    setSearchQuery('');
  };

  return (
    <div className="w-full max-w-full overflow-x-hidden space-y-4 pb-2">
      {/* Top Row: Clean 2-line Greeting + Month Pill + Compact Filter Button */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <h1 className="text-[19px] font-black tracking-tight text-[var(--text-primary)] leading-snug truncate">
            {isAr ? 'مرحباً، المالك' : 'Bonjour, Propriétaire'}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFilterOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-line)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-extrabold text-[var(--text-secondary)] active:scale-[0.98] transition-transform cursor-pointer"
            >
              <Calendar className="h-3 w-3 text-[var(--accent-volt)] shrink-0" />
              <span>{monthLabel}</span>
            </button>
            {scopeFilter !== 'all' && (
              <span className="inline-flex items-center rounded-full border border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--accent-volt)]">
                {scopeFilter === 'real'
                  ? isAr
                    ? 'حقيقي'
                    : 'Réel'
                  : isAr
                    ? 'تجربة'
                    : 'Démo'}
              </span>
            )}
            {activeSportName && (
              <span className="inline-flex items-center max-w-[140px] truncate rounded-full border border-[var(--border-line)] bg-[var(--bg-surface-2)] px-2 py-0.5 text-[11px] font-bold text-[var(--text-secondary)]">
                {activeSportName}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setFilterOpen(true)}
          aria-label={isAr ? 'تصفية' : 'Filtres'}
          className={cn(
            'relative shrink-0 inline-flex items-center gap-1.5 min-h-[40px] h-10 rounded-xl border px-3 text-xs font-extrabold transition-colors active:scale-[0.97] cursor-pointer',
            hasNonDefaultFilters
              ? 'border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] text-[var(--accent-volt)]'
              : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
          )}
        >
          <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
          <span>{isAr ? 'تصفية' : 'Filtres'}</span>
          {activeFilterCount > 0 && (
            <span
              className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent-volt)] px-1 text-[10px] font-black text-[var(--accent-volt-ink)]"
              dir="ltr"
            >
              {activeFilterCount}
            </span>
          )}
        </button>
      </div>

      {/* 2x2 Native App Owner KPI Grid (immediately above the fold) */}
      <div className="grid grid-cols-2 gap-3 w-full">
        {/* 1. Real Net Profit */}
        <button
          type="button"
          onClick={() => setShowBreakdown((v) => !v)}
          className={cn(
            'min-w-0 text-start rounded-2xl border p-3.5 transition-all active:scale-[0.98] cursor-pointer flex flex-col justify-between gap-2',
            finance.realProfitMAD >= 0
              ? 'border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)]/50'
              : 'border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)]/60'
          )}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-extrabold leading-tight text-[var(--text-secondary)] line-clamp-2">
              {isAr ? 'صافي الربح الحقيقي' : 'Bénéfice réel'}
            </span>
            <span
              className={cn(
                'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border',
                finance.realProfitMAD >= 0
                  ? 'border-[var(--accent-emerald-border)] bg-[var(--bg-surface)] text-[var(--accent-emerald)]'
                  : 'border-[var(--accent-rose-border)] bg-[var(--bg-surface)] text-[var(--accent-rose)]'
              )}
            >
              {finance.realProfitMAD >= 0 ? (
                <TrendingUp className="h-3.5 w-3.5" />
              ) : (
                <TrendingDown className="h-3.5 w-3.5" />
              )}
            </span>
          </div>
          <div className="min-w-0">
            <p
              dir="ltr"
              className={cn(
                'font-num tabular-nums text-[19px] font-black leading-none tracking-tight truncate',
                finance.realProfitMAD >= 0
                  ? 'text-[var(--accent-emerald)]'
                  : 'text-[var(--accent-rose)]'
              )}
            >
              {finance.realProfitMAD < 0 ? '−' : ''}
              <AnimatedNumber value={Math.abs(finance.realProfitMAD)} />
              <span className="ms-1 text-[10px] font-bold opacity-80">{currencyLabel}</span>
            </p>
            <p className="mt-1.5 text-[10px] font-semibold text-[var(--text-muted)] truncate">
              {isAr ? 'بعد المصاريف والرواتب' : 'Après charges & salaires'}
            </p>
          </div>
        </button>

        {/* 2. Cash Remaining in Drawer */}
        <button
          type="button"
          onClick={() => setShowBreakdown((v) => !v)}
          className={cn(
            'min-w-0 text-start rounded-2xl border p-3.5 transition-all active:scale-[0.98] cursor-pointer flex flex-col justify-between gap-2',
            finance.cashRemainingInDrawerMAD >= 0
              ? 'border-[var(--border-line)] bg-[var(--bg-surface)]'
              : 'border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)]/50'
          )}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-extrabold leading-tight text-[var(--text-secondary)] line-clamp-2">
              {isAr ? 'رصيد الصندوق' : 'Solde caisse'}
            </span>
            <span
              className={cn(
                'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border',
                finance.cashRemainingInDrawerMAD >= 0
                  ? 'border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)] text-[var(--accent-cyan)]'
                  : 'border-[var(--accent-rose-border)] bg-[var(--bg-surface)] text-[var(--accent-rose)]'
              )}
            >
              <Wallet className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="min-w-0">
            <p
              dir="ltr"
              className={cn(
                'font-num tabular-nums text-[19px] font-black leading-none tracking-tight truncate',
                finance.cashRemainingInDrawerMAD >= 0
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--accent-rose)]'
              )}
            >
              {finance.cashRemainingInDrawerMAD < 0 ? '−' : ''}
              <AnimatedNumber value={Math.abs(finance.cashRemainingInDrawerMAD)} />
              <span className="ms-1 text-[10px] font-bold text-[var(--text-muted)]">
                {currencyLabel}
              </span>
            </p>
            <p className="mt-1.5 text-[10px] font-semibold text-[var(--text-muted)] truncate">
              {finance.ownerWithdrawalMAD > 0
                ? isAr
                  ? `سحوبات: ${formatMAD(finance.ownerWithdrawalMAD)}`
                  : `Retraits : ${formatMAD(finance.ownerWithdrawalMAD)}`
                : isAr
                  ? 'بعد سحوبات المالك'
                  : 'Après retraits'}
            </p>
          </div>
        </button>

        {/* 3. Active Members + Monthly Deltas */}
        <button
          type="button"
          onClick={() => onNavigateMembers('active')}
          className="min-w-0 text-start rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-3.5 transition-all active:scale-[0.98] cursor-pointer flex flex-col justify-between gap-2"
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-extrabold leading-tight text-[var(--text-secondary)] line-clamp-2">
              {isAr ? 'المشتركون النشطون' : 'Membres actifs'}
            </span>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] text-[var(--accent-volt)]">
              <Users className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="min-w-0">
            <p
              dir="ltr"
              className="font-num tabular-nums text-[22px] font-black leading-none tracking-tight text-[var(--text-primary)]"
            >
              <AnimatedNumber value={memberStats.activeCount} />
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-bold">
              <span className="text-[var(--accent-emerald)]" dir="ltr">
                +{memberStats.newThisMonth}{' '}
                <span className="font-semibold">{isAr ? 'هذا الشهر' : 'ce mois'}</span>
              </span>
              {memberStats.expiredCount > 0 && (
                <span className="text-[var(--accent-rose)]" dir="ltr">
                  −{memberStats.expiredCount}{' '}
                  <span className="font-semibold">{isAr ? 'منتهي' : 'exp.'}</span>
                </span>
              )}
            </div>
          </div>
        </button>

        {/* 4. Collected Cash (Selected Month) */}
        <button
          type="button"
          onClick={() => setShowBreakdown((v) => !v)}
          className="min-w-0 text-start rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-3.5 transition-all active:scale-[0.98] cursor-pointer flex flex-col justify-between gap-2"
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-extrabold leading-tight text-[var(--text-secondary)] line-clamp-2">
              {isAr ? 'المداخيل المحصّلة' : 'Encaissements'}
            </span>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]">
              <Banknote className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="min-w-0">
            <p
              dir="ltr"
              className="font-num tabular-nums text-[19px] font-black leading-none tracking-tight text-[var(--text-primary)] truncate"
            >
              <AnimatedNumber value={finance.collectedCashMAD} />
              <span className="ms-1 text-[10px] font-bold text-[var(--text-muted)]">
                {currencyLabel}
              </span>
            </p>
            <p className="mt-1.5 text-[10px] font-semibold text-[var(--text-muted)] truncate">
              {monthPayments.length}{' '}
              {isAr
                ? monthPayments.length === 1
                  ? 'عملية دفع'
                  : 'عمليات دفع'
                : monthPayments.length <= 1
                  ? 'paiement'
                  : 'paiements'}
            </p>
          </div>
        </button>
      </div>

      {/* Subtle Monthly Health Gamification Card ("صحة القاعة / Santé du club") */}
      <div className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-4 space-y-3.5">
        <div className="flex items-center gap-3.5">
          {/* SVG Circular Progress Ring */}
          <div className="relative h-[82px] w-[82px] shrink-0">
            <svg className="h-full w-full -rotate-90" viewBox="0 0 84 84" aria-hidden="true">
              <circle
                cx="42"
                cy="42"
                r={ringRadius}
                fill="none"
                stroke="var(--bg-surface-2)"
                strokeWidth="7"
              />
              <circle
                cx="42"
                cy="42"
                r={ringRadius}
                fill="none"
                stroke={healthMeta.ringStroke}
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                className="transition-all duration-500 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span
                dir="ltr"
                className="font-num tabular-nums text-[17px] font-black text-[var(--text-primary)] leading-none"
              >
                {goalPctRaw}%
              </span>
              <span className="mt-0.5 text-[9px] font-bold text-[var(--text-muted)]">
                {isAr ? 'الهدف' : 'Objectif'}
              </span>
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-black text-[var(--text-primary)] truncate">
                {isAr ? 'صحة القاعة' : 'Santé du club'}
              </h2>
              {!editingGoal && (
                <button
                  type="button"
                  onClick={() => {
                    setGoalDraft(String(goalMAD));
                    setEditingGoal(true);
                  }}
                  aria-label={isAr ? 'تعديل الهدف الشهري' : 'Modifier l’objectif mensuel'}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Pencil className="h-3 w-3" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold',
                  healthMeta.badgeClass
                )}
              >
                <span className={cn('h-1.5 w-1.5 rounded-full', healthMeta.dot)} />
                <span>{healthMeta.label}</span>
              </span>
            </div>

            {editingGoal ? (
              <div className="flex items-center gap-1.5 pt-0.5">
                <Input
                  type="number"
                  min={100}
                  step={500}
                  dir="ltr"
                  value={goalDraft}
                  onChange={(e) => setGoalDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveGoal();
                    if (e.key === 'Escape') setEditingGoal(false);
                  }}
                  className="h-8 text-xs font-num tabular-nums px-2 rounded-lg"
                  aria-label={isAr ? 'الهدف الشهري بالدرهم' : 'Objectif mensuel (DH)'}
                />
                <button
                  type="button"
                  onClick={handleSaveGoal}
                  aria-label={isAr ? 'حفظ' : 'Enregistrer'}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-volt)] text-[var(--accent-volt-ink)] cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingGoal(false)}
                  aria-label={isAr ? 'إلغاء' : 'Annuler'}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-line)] text-[var(--text-muted)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <p className="text-[11px] font-semibold text-[var(--text-muted)] truncate" dir="ltr">
                <span className="font-num font-bold text-[var(--text-secondary)]">
                  {formatMAD(finance.collectedCashMAD)}
                </span>{' '}
                / {formatMAD(goalMAD)}
              </p>
            )}
          </div>
        </div>

        {/* Actionable Quick Next-Step Strip */}
        <div className="border-t border-[var(--border-line)] pt-3 space-y-2">
          <p className="text-[11px] font-extrabold text-[var(--text-muted)]">
            {isAr ? 'الخطوة التالية' : 'Action rapide'}
          </p>

          {memberStats.expiringCount === 0 &&
          memberStats.uninsuredCount === 0 &&
          memberStats.debtorsCount === 0 ? (
            <div className="flex items-center gap-2 rounded-xl border border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)]/50 px-3 py-2 text-xs font-bold text-[var(--accent-emerald)]">
              <Check className="h-3.5 w-3.5 shrink-0" />
              <span>
                {isAr
                  ? 'كل الاشتراكات والتأمينات في وضع جيد'
                  : 'Tous les abonnements et assurances sont à jour'}
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {memberStats.expiringCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigateMembers('expiring')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] px-2.5 py-2 text-[11px] font-extrabold text-[var(--accent-amber)] active:scale-[0.97] transition-transform cursor-pointer"
                >
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {isAr
                      ? `${memberStats.expiringCount} اشتراكات ستنتهي قريباً`
                      : `${memberStats.expiringCount} expirent bientôt`}
                  </span>
                </button>
              )}

              {memberStats.uninsuredCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigateMembers('uninsured')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] px-2.5 py-2 text-[11px] font-extrabold text-[var(--accent-rose)] active:scale-[0.97] transition-transform cursor-pointer"
                >
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {isAr
                      ? `${memberStats.uninsuredCount} بدون تأمين`
                      : `${memberStats.uninsuredCount} sans assurance`}
                  </span>
                </button>
              )}

              {memberStats.debtorsCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigateMembers('unpaid_balance')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-2.5 py-2 text-[11px] font-extrabold text-[var(--text-primary)] active:scale-[0.97] transition-transform cursor-pointer"
                >
                  <AlertTriangle className="h-3.5 w-3.5 text-[var(--accent-rose)] shrink-0" />
                  <span>
                    {isAr
                      ? `${memberStats.debtorsCount} مدينون`
                      : `${memberStats.debtorsCount} impayés`}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Collapsible Expense Buckets Summary (also toggled when tapping profit/cash KPIs) */}
      <div className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] overflow-hidden">
        <button
          type="button"
          onClick={() => setShowBreakdown((v) => !v)}
          className="flex w-full items-center justify-between gap-2 px-4 py-3 text-start cursor-pointer"
        >
          <div className="min-w-0">
            <h2 className="text-sm font-black text-[var(--text-primary)] truncate">
              {isAr ? 'ملخص المصاريف والتوزيع' : 'Détail des sorties'}
            </h2>
            <p className="text-[11px] text-[var(--text-muted)]" dir="ltr">
              {formatMAD(
                finance.operatingMAD + finance.staffMAD + finance.ownerWithdrawalMAD)}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--text-muted)] shrink-0">
            <span>{showBreakdown ? (isAr ? 'إخفاء' : 'Masquer') : isAr ? 'عرض' : 'Voir'}</span>
            {isAr ? (
              <ChevronLeft
                className={cn('h-4 w-4 transition-transform', showBreakdown && '-rotate-90')}
              />
            ) : (
              <ChevronRight
                className={cn('h-4 w-4 transition-transform', showBreakdown && 'rotate-90')}
              />
            )}
          </span>
        </button>

        {showBreakdown && (
          <div className="border-t border-[var(--border-line)] px-4 py-3.5 space-y-3">
            {[
              {
                label: isAr ? 'مصاريف تشغيلية' : 'Charges courantes',
                amount: finance.operatingMAD,
                barClass: 'bg-[var(--accent-rose)]',
              },
              {
                label: isAr ? 'رواتب وتسبيقات' : 'Salaires & Avances',
                amount: finance.staffMAD,
                barClass: 'bg-[var(--accent-amber)]',
              },
              {
                label: isAr ? 'سحوبات المالك' : 'Retraits propriétaire',
                amount: finance.ownerWithdrawalMAD,
                barClass: 'bg-[var(--accent-cyan)]',
              },
            ].map((row) => {
              const pct =
                row.amount > 0 ? Math.max(5, Math.round((row.amount / maxExpenseBucket) * 100)) : 0;
              return (
                <div key={row.label} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[var(--text-secondary)] truncate">
                      {row.label}
                    </span>
                    <span
                      dir="ltr"
                      className="font-num tabular-nums font-extrabold text-[var(--text-primary)] shrink-0"
                    >
                      {formatMAD(row.amount)}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[var(--bg-surface-2)] overflow-hidden">
                    <div
                      className={cn('h-full rounded-full transition-all duration-300', row.barClass)}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Stacked Revenue by Sport Bars (zero sideways scroll) */}
      {revenueBySport.length > 0 && (
        <div className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-4 space-y-3">
          <h2 className="text-sm font-black text-[var(--text-primary)]">
            {isAr ? 'المداخيل حسب الرياضة' : 'Revenus par discipline'}
          </h2>
          <div className="space-y-2.5">
            {revenueBySport.map((item) => (
              <div key={item.id} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[var(--text-secondary)] truncate">
                    {item.name}
                  </span>
                  <span
                    dir="ltr"
                    className="font-num tabular-nums font-extrabold text-[var(--text-primary)] shrink-0"
                  >
                    {formatMAD(item.amount)}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[var(--bg-surface-2)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${item.pct}%`, backgroundColor: item.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Compact Stacked Attention Rows (replaces wide multi-column tables on mobile) */}
      <div className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[var(--border-line)]">
          <h2 className="text-sm font-black text-[var(--text-primary)] truncate">
            {searchQuery.trim()
              ? isAr
                ? 'نتائج البحث'
                : 'Résultats'
              : isAr
                ? 'منخرطون للمتابعة'
                : 'Membres à suivre'}
          </h2>
          <button
            type="button"
            onClick={() => onNavigateMembers(searchQuery.trim() ? 'all' : 'attention')}
            className="text-xs font-extrabold text-[var(--accent-volt)] shrink-0 cursor-pointer"
          >
            {isAr ? 'عرض الكل' : 'Tout voir'}
          </button>
        </div>

        {attentionList.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs font-bold text-[var(--text-muted)]">
            {searchQuery.trim()
              ? isAr
                ? 'لا توجد نتائج مطابقة'
                : 'Aucun membre trouvé'
              : isAr
                ? 'لا توجد حالات عاجلة حالياً'
                : 'Aucune alerte urgente'}
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-line)]">
            {attentionList.map((member) => {
              const sportName = getSportDisplayName(member.sportPlan, lang);
              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => onOpenMemberDetail(member)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-start transition-colors hover:bg-[var(--bg-surface-hover)] active:bg-[var(--bg-surface-2)] cursor-pointer"
                >
                  <MemberAvatar
                    name={member.fullName}
                    photoBase64={member.photoBase64}
                    colorBadge={member.sportPlan?.colorBadge ?? "emerald"}
                    size="sm"
                    className="shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-extrabold text-[var(--text-primary)] truncate">
                      {member.fullName}
                    </p>
                    <p className="text-[11px] font-semibold text-[var(--text-muted)] truncate">
                      {sportName}
                    </p>
                  </div>
                  <div className="shrink-0 text-end space-y-1">
                    {member.balanceDueMAD > 0 ? (
                      <span
                        dir="ltr"
                        className="inline-flex items-center rounded-md border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] px-2 py-0.5 font-num tabular-nums text-[10px] font-extrabold text-[var(--accent-rose)]"
                      >
                        −{formatMAD(member.balanceDueMAD)}
                      </span>
                    ) : member.computedStatus === 'expired' ? (
                      <span className="inline-flex items-center rounded-md border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] px-2 py-0.5 text-[10px] font-extrabold text-[var(--accent-rose)]">
                        {t.status.expired}
                      </span>
                    ) : member.computedStatus === 'expiring' ? (
                      <span className="inline-flex items-center rounded-md border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] px-2 py-0.5 text-[10px] font-extrabold text-[var(--accent-amber)]">
                        {formatRemainingLabel(member.daysRemaining, t)}
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-md border border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)] px-2 py-0.5 text-[10px] font-extrabold text-[var(--accent-emerald)]">
                        {t.status.active}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Collapsible Bottom Sheet Filter Drawer ("تصفية / Filtres") */}
      <Drawer
        open={filterOpen}
        onOpenChange={setFilterOpen}
        size="md"
        dir={isAr ? 'rtl' : 'ltr'}
        title={isAr ? 'تصفية لوحة المالك' : 'Filtres du tableau de bord'}
        description={
          isAr
            ? 'اختر الشهر أو الرياضة أو نطاق البيانات دون ازدحام الشاشة الرئيسية.'
            : 'Choisissez le mois, la discipline ou la portée des données.'
        }
        footer={
          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={resetFilters}
              className="flex-1 min-h-[44px] rounded-xl font-bold"
            >
              <RotateCcw className="h-4 w-4 shrink-0" />
              <span>{isAr ? 'إعادة ضبط' : 'Réinitialiser'}</span>
            </Button>
            <Button
              type="button"
              onClick={() => setFilterOpen(false)}
              className="flex-1 min-h-[44px] rounded-xl font-extrabold"
            >
              <Check className="h-4 w-4 shrink-0" />
              <span>{isAr ? 'تطبيق' : 'Appliquer'}</span>
            </Button>
          </div>
        }
      >
        <div className="space-y-5">
          {/* Month Picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="owner-mobile-month" className="text-sm font-extrabold">
                {isAr ? 'الشهر' : 'Mois'}
              </Label>
              {selectedMonth !== currentMonth && (
                <button
                  type="button"
                  onClick={() => setSelectedMonth(currentMonth)}
                  className="text-xs font-extrabold text-[var(--accent-volt)] cursor-pointer"
                >
                  {isAr ? 'الشهر الحالي' : 'Ce mois'}
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
                aria-label={isAr ? 'الشهر السابق' : 'Mois précédent'}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface-2)] text-[var(--text-primary)] cursor-pointer"
              >
                {isAr ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
              </button>
              <Input
                id="owner-mobile-month"
                type="month"
                value={selectedMonth}
                onChange={(e) => {
                  if (e.target.value) setSelectedMonth(e.target.value);
                }}
                dir="ltr"
                className="h-11 flex-1 rounded-xl text-center font-num font-bold"
              />
              <button
                type="button"
                onClick={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
                aria-label={isAr ? 'الشهر التالي' : 'Mois suivant'}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface-2)] text-[var(--text-primary)] cursor-pointer"
              >
                {isAr ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Sport Filter */}
          <div className="space-y-2">
            <Label htmlFor="owner-mobile-sport" className="text-sm font-extrabold">
              {isAr ? 'الرياضة / الصنف' : 'Discipline'}
            </Label>
            <NativeSelect
              id="owner-mobile-sport"
              value={sportFilter}
              onChange={(e) => setSportFilter(e.target.value)}
              className="w-full h-11 rounded-xl"
            >
              <option value="all">{t.common.all}</option>
              {sportsPlans.map((sp) => (
                <option key={sp.id} value={String(sp.id)}>
                  {getSportDisplayName(sp, lang)}
                </option>
              ))}
            </NativeSelect>
          </div>

          {/* Data Scope Toggle */}
          <div className="space-y-2">
            <Label className="text-sm font-extrabold">
              {isAr ? 'نطاق البيانات' : 'Portée des données'}
            </Label>
            <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface-2)] p-1">
              {(
                [
                  { key: 'all', label: isAr ? 'الكل' : 'Tout' },
                  { key: 'real', label: isAr ? 'حقيقي' : 'Réel' },
                  { key: 'demo', label: isAr ? 'تجربة' : 'Démo' },
                ] as Array<{ key: DataScopeFilter; label: string }>
              ).map((opt) => {
                const active = scopeFilter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setScopeFilter(opt.key)}
                    className={cn(
                      'min-h-[38px] rounded-lg text-xs font-extrabold transition-colors cursor-pointer',
                      active
                        ? 'bg-[var(--accent-volt)] text-[var(--accent-volt-ink)] shadow-sm'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Member Search (anti-autofill attributes for Android/Gboard) */}
          <div className="space-y-2">
            <Label htmlFor="owner-mobile-member-lookup" className="text-sm font-extrabold">
              {isAr ? 'بحث في قائمة المتابعة' : 'Filtrer la liste à suivre'}
            </Label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <Input
                id="owner-mobile-member-lookup"
                name="owner_dashboard_filter_q"
                type="search"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isAr ? 'اسم، هاتف أو رمز المنخرط...' : 'Nom, tél. ou code...'}
                className="ps-10 h-11 rounded-xl"
              />
            </div>
          </div>
        </div>
      </Drawer>
    </div>
  );
};
