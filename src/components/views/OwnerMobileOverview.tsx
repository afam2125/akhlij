import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Lock,
  Pencil,
  RotateCcw,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import type {
  DataScopeFilter,
  Expense,
  Language,
  MemberWithSummary,
  Payment,
  SportPlan,
  StaffMember,
} from '@/types/gym';
import type { Translations } from '@/lib/i18n';
import {
  formatLocalDate,
  formatMAD,
  getSportDisplayName,
  roundMAD,
  todayISO,
} from '@/lib/business-logic';
import { computeExpenseBucketsSummary } from '@/lib/expense-buckets';
import { getInsuranceStatus } from '@/lib/insurance';
import {
  createStaffInD1,
  fetchStaffFromD1,
  updateStaffInD1,
} from '@/lib/d1-api';
import {
  getSavedMonthlyCashGoal,
  saveMonthlyCashGoal,
} from '@/components/reports/ReportsGamificationStrip';
import { Drawer } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/select-native';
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

function isGerantRole(roleText: string): boolean {
  const norm = roleText
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return (
    norm.includes('gerant') ||
    norm.includes('gerance') ||
    norm.includes('manager') ||
    norm.includes('مسير') ||
    norm.includes('مدير')
  );
}

interface OwnerMobileOverviewProps {
  members: MemberWithSummary[];
  payments: Payment[];
  expenses: Expense[];
  sportsPlans: SportPlan[];
  lang: Language;
  t: Translations;
}

export const OwnerMobileOverview: React.FC<OwnerMobileOverviewProps> = ({
  members,
  payments,
  expenses,
  sportsPlans,
  lang,
  t,
}) => {
  const isAr = lang === 'ar';
  const currentMonth = useMemo(() => todayISO().slice(0, 7), []);
  const currencyLabel = t.common.currency;

  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonth);
  const [sportFilter, setSportFilter] = useState<string>('all');
  const [scopeFilter, setScopeFilter] = useState<DataScopeFilter>('all');
  const [filterOpen, setFilterOpen] = useState<boolean>(false);

  // Configurable monthly goal synced with ReportsGamificationStrip storage key
  const [goalMAD, setGoalMAD] = useState<number>(() =>
    getSavedMonthlyCashGoal(DEFAULT_GYM_SCOPE_ID, 'all')
  );
  const [editingGoal, setEditingGoal] = useState<boolean>(false);
  const [goalDraft, setGoalDraft] = useState<string>(() =>
    String(getSavedMonthlyCashGoal(DEFAULT_GYM_SCOPE_ID, 'all'))
  );

  // Gérant base salary state (fetched from D1 /api/staff — zero localStorage)
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [staffLoading, setStaffLoading] = useState<boolean>(false);
  const [staffError, setStaffError] = useState<string | null>(null);
  const [selectedGerantId, setSelectedGerantId] = useState<string>('');
  const [editingSalary, setEditingSalary] = useState<boolean>(false);
  const [salaryDraft, setSalaryDraft] = useState<string>('');
  const [newGerantName, setNewGerantName] = useState<string>('');
  const [newGerantSalary, setNewGerantSalary] = useState<string>('');
  const [savingSalary, setSavingSalary] = useState<boolean>(false);

  useEffect(() => {
    const saved = getSavedMonthlyCashGoal(DEFAULT_GYM_SCOPE_ID, scopeFilter);
    setGoalMAD(saved);
    setGoalDraft(String(saved));
    setEditingGoal(false);
  }, [scopeFilter]);

  const loadStaff = useCallback(
    async (monthKey: string) => {
      setStaffLoading(true);
      setStaffError(null);
      try {
        const res = await fetchStaffFromD1(monthKey);
        setStaffList(res.staff);
      } catch (err) {
        setStaffError(
          err instanceof Error
            ? err.message
            : isAr
              ? 'تعذر تحميل راتب المسير'
              : 'Impossible de charger le salaire du gérant'
        );
      } finally {
        setStaffLoading(false);
      }
    },
    [isAr]
  );

  useEffect(() => {
    void loadStaff(selectedMonth);
  }, [selectedMonth, loadStaff]);

  const gerantMember = useMemo(() => {
    if (staffList.length === 0) return null;
    if (selectedGerantId) {
      const explicit = staffList.find((s) => String(s.id) === selectedGerantId);
      if (explicit) return explicit;
    }
    return staffList.find((s) => isGerantRole(s.role)) ?? staffList[0] ?? null;
  }, [staffList, selectedGerantId]);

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

  const handleSaveGerantSalary = async () => {
    if (!gerantMember) return;
    const numeric = Number(salaryDraft.replace(',', '.'));
    if (!Number.isFinite(numeric) || numeric < 0) {
      toast.error(isAr ? 'مبلغ الراتب غير صالح' : 'Montant du salaire invalide');
      return;
    }
    setSavingSalary(true);
    try {
      await updateStaffInD1({
        id: gerantMember.id,
        monthlySalary: roundMAD(numeric),
      });
      toast.success(
        isAr ? 'تم تحديث راتب المسير الأساسي' : 'Salaire de base du gérant mis à jour'
      );
      setEditingSalary(false);
      await loadStaff(selectedMonth);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر تحديث الراتب'
            : 'Erreur lors de la mise à jour'
      );
    } finally {
      setSavingSalary(false);
    }
  };

  const handleCreateGerant = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newGerantName.trim();
    const numeric = Number(newGerantSalary.replace(',', '.'));
    if (!trimmedName) {
      toast.error(isAr ? 'اسم المسير مطلوب' : 'Le nom du gérant est requis');
      return;
    }
    if (!Number.isFinite(numeric) || numeric < 0) {
      toast.error(isAr ? 'مبلغ الراتب غير صالح' : 'Montant du salaire invalide');
      return;
    }
    setSavingSalary(true);
    try {
      const created = await createStaffInD1({
        name: trimmedName,
        role: isAr ? 'مسير' : 'Gérant',
        monthlySalary: roundMAD(numeric),
      });
      setSelectedGerantId(String(created.id));
      setNewGerantName('');
      setNewGerantSalary('');
      toast.success(
        isAr ? 'تم تحديد راتب المسير الأساسي' : 'Salaire de base du gérant enregistré'
      );
      await loadStaff(selectedMonth);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر حفظ راتب المسير'
            : 'Erreur lors de l’enregistrement'
      );
    } finally {
      setSavingSalary(false);
    }
  };

  const hasNonDefaultFilters =
    selectedMonth !== currentMonth || sportFilter !== 'all' || scopeFilter !== 'all';

  const activeFilterCount =
    (selectedMonth !== currentMonth ? 1 : 0) +
    (sportFilter !== 'all' ? 1 : 0) +
    (scopeFilter !== 'all' ? 1 : 0);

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

  // Aggregate counts only (zero member names exposed on Owner home)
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

    return {
      activeCount,
      newThisMonth,
      expiredCount,
      expiringCount,
      uninsuredCount,
    };
  }, [scopedMembers, selectedMonth]);

  // Gym Health meter calculation
  const goalPctRaw = goalMAD > 0 ? Math.round((finance.collectedCashMAD / goalMAD) * 100) : 0;
  const goalPctClamped = Math.max(0, Math.min(100, goalPctRaw));

  const healthTier = useMemo<'excellent' | 'good' | 'attention'>(() => {
    if (finance.realProfitMAD < 0) return 'attention';
    if (goalPctRaw >= 80 && finance.realProfitMAD > 0) return 'excellent';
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

  const monthLabel = formatMonthLabel(selectedMonth, lang);
  const activeSportName =
    sportFilter !== 'all'
      ? (() => {
          const sp = sportsPlans.find((s) => String(s.id) === sportFilter);
          return sp ? getSportDisplayName(sp, lang) : '';
        })()
      : '';

  const ringRadius = 33;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - goalPctClamped / 100);

  const gerantPaidPct =
    gerantMember && gerantMember.monthlySalary > 0
      ? Math.max(
          0,
          Math.min(100, Math.round((gerantMember.paidThisMonth / gerantMember.monthlySalary) * 100))
        )
      : 0;

  const resetFilters = () => {
    setSelectedMonth(currentMonth);
    setSportFilter('all');
    setScopeFilter('all');
  };

  return (
    <div className="w-full max-w-xl mx-auto overflow-x-hidden space-y-3.5 pb-4">
      {/* Compact Top Bar: Greeting + Month Pill + Single Filter Button */}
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
              <span className="inline-flex items-center max-w-[130px] truncate rounded-full border border-[var(--border-line)] bg-[var(--bg-surface-2)] px-2 py-0.5 text-[11px] font-bold text-[var(--text-secondary)]">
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

      {/* Above-the-Fold 2x2 KPI Grid */}
      <div className="grid grid-cols-2 gap-3 w-full">
        {/* 1. Real Net Profit */}
        <div
          className={cn(
            'min-w-0 rounded-2xl border p-3.5 flex flex-col justify-between gap-2',
            finance.realProfitMAD >= 0
              ? 'border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)]/50'
              : 'border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)]/60'
          )}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-extrabold leading-tight text-[var(--text-secondary)]">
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
                'font-num tabular-nums text-[20px] font-black leading-none tracking-tight truncate',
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
        </div>

        {/* 2. Cash Remaining in Drawer */}
        <div
          className={cn(
            'min-w-0 rounded-2xl border p-3.5 flex flex-col justify-between gap-2',
            finance.cashRemainingInDrawerMAD >= 0
              ? 'border-[var(--border-line)] bg-[var(--bg-surface)]'
              : 'border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)]/50'
          )}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-extrabold leading-tight text-[var(--text-secondary)]">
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
                'font-num tabular-nums text-[20px] font-black leading-none tracking-tight truncate',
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
        </div>

        {/* 3. Active Members (+X / -X monthly delta) */}
        <div className="min-w-0 rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-3.5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-extrabold leading-tight text-[var(--text-secondary)]">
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
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-extrabold font-num tabular-nums">
              <span className="text-[var(--accent-emerald)]" dir="ltr">
                +{memberStats.newThisMonth}
              </span>
              <span className="text-[var(--accent-rose)]" dir="ltr">
                −{memberStats.expiredCount}
              </span>
            </div>
          </div>
        </div>

        {/* 4. Collected Cash (current month) */}
        <div className="min-w-0 rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-3.5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-extrabold leading-tight text-[var(--text-secondary)]">
              {isAr ? 'المداخيل المحصّلة' : 'Encaissements'}
            </span>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]">
              <Banknote className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="min-w-0">
            <p
              dir="ltr"
              className="font-num tabular-nums text-[20px] font-black leading-none tracking-tight text-[var(--text-primary)] truncate"
            >
              <AnimatedNumber value={finance.collectedCashMAD} />
              <span className="ms-1 text-[10px] font-bold text-[var(--text-muted)]">
                {currencyLabel}
              </span>
            </p>
            <p className="mt-1.5 text-[10px] font-semibold text-[var(--text-muted)] truncate">
              {monthLabel}
            </p>
          </div>
        </div>
      </div>

      {/* Sleek "صحة القاعة / Santé du club" Health Meter (grid-cols-1, counts only) */}
      <section className="grid grid-cols-1 rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-4 gap-3">
        <div className="flex items-center gap-3.5">
          {/* SVG Progress Ring */}
          <div className="relative h-[78px] w-[78px] shrink-0">
            <svg className="h-full w-full -rotate-90" viewBox="0 0 80 80" aria-hidden="true">
              <circle
                cx="40"
                cy="40"
                r={ringRadius}
                fill="none"
                stroke="var(--bg-surface-2)"
                strokeWidth="7"
              />
              <circle
                cx="40"
                cy="40"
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
                className="font-num tabular-nums text-[16px] font-black text-[var(--text-primary)] leading-none"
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
                  aria-label={isAr ? 'تعديل الهدف الشهري' : 'Modifier l’objectif'}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Pencil className="h-3 w-3" />
                </button>
              )}
            </div>

            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold',
                healthMeta.badgeClass
              )}
            >
              <span className={cn('h-1.5 w-1.5 rounded-full', healthMeta.dot)} />
              <span>{healthMeta.label}</span>
            </span>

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

        {/* Compact Summary Strip: Counts ONLY (no member names) */}
        <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 border-t border-[var(--border-line)] pt-2.5 text-xs font-extrabold">
          <span className="text-[var(--accent-amber)] font-num tabular-nums">
            {isAr
              ? `${memberStats.expiringCount} تنتهي قريباً`
              : `${memberStats.expiringCount} expirent bientôt`}
          </span>
          <span aria-hidden="true" className="text-[var(--text-muted)]">
            •
          </span>
          <span className="text-[var(--accent-rose)] font-num tabular-nums">
            {isAr
              ? `${memberStats.uninsuredCount} بدون تأمين`
              : `${memberStats.uninsuredCount} sans assurance`}
          </span>
        </div>
      </section>

      {/* Dedicated Gérant Base Salary Card (Owner-only authority) */}
      <section className="grid grid-cols-1 rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-4 gap-3">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] text-[var(--accent-volt)]">
              <UserCog className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[15px] font-black text-[var(--text-primary)] truncate">
                {isAr ? 'راتب المسير الأساسي' : 'Salaire de base du gérant'}
              </h2>
              <p className="flex items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)]">
                <Lock className="h-3 w-3 shrink-0" />
                <span className="truncate">
                  {isAr ? 'تعديل الراتب متاح للمالك فقط' : 'Modifiable par le propriétaire uniquement'}
                </span>
              </p>
            </div>
          </div>

          {gerantMember && !editingSalary && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 px-2.5 rounded-lg text-xs font-extrabold shrink-0"
              onClick={() => {
                setSalaryDraft(String(gerantMember.monthlySalary));
                setEditingSalary(true);
              }}
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>{isAr ? 'تعديل' : 'Modifier'}</span>
            </Button>
          )}
        </div>

        {staffLoading ? (
          <p className="py-3 text-center text-xs font-semibold text-[var(--text-muted)]">
            {t.common.loading}
          </p>
        ) : staffError ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] px-3 py-2 text-xs font-bold text-[var(--accent-rose)]">
            <span className="truncate">{staffError}</span>
            <button
              type="button"
              onClick={() => void loadStaff(selectedMonth)}
              className="shrink-0 underline cursor-pointer"
            >
              {isAr ? 'إعادة' : 'Réessayer'}
            </button>
          </div>
        ) : !gerantMember ? (
          <form onSubmit={handleCreateGerant} className="space-y-3 pt-1">
            <p className="text-xs font-semibold text-[var(--text-muted)]">
              {isAr
                ? 'لم يتم تسجيل المسير بعد. أضفه لتحديد راتبه الشهري الأساسي.'
                : 'Aucun gérant enregistré. Ajoutez-le pour fixer son salaire mensuel.'}
            </p>
            <div className="grid grid-cols-1 gap-2.5">
              <div className="space-y-1">
                <Label htmlFor="owner-gerant-name" className="text-xs font-bold">
                  {isAr ? 'اسم المسير' : 'Nom du gérant'}
                </Label>
                <Input
                  id="owner-gerant-name"
                  value={newGerantName}
                  onChange={(e) => setNewGerantName(e.target.value)}
                  placeholder={isAr ? 'مثال: أحمد' : 'Ex : Ahmed'}
                  className="h-10 rounded-xl"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="owner-gerant-salary" className="text-xs font-bold">
                  {isAr ? 'الراتب الشهري الأساسي (DH)' : 'Salaire de base (DH)'}
                </Label>
                <Input
                  id="owner-gerant-salary"
                  type="number"
                  min={0}
                  step="any"
                  dir="ltr"
                  value={newGerantSalary}
                  onChange={(e) => setNewGerantSalary(e.target.value)}
                  placeholder="3000"
                  className="h-10 rounded-xl font-num tabular-nums font-extrabold text-start"
                  required
                />
              </div>
            </div>
            <Button
              type="submit"
              disabled={savingSalary}
              className="w-full h-10 rounded-xl text-xs font-extrabold"
            >
              <Check className="h-4 w-4" />
              <span>
                {savingSalary
                  ? t.common.loading
                  : isAr
                    ? 'حفظ راتب المسير'
                    : 'Enregistrer le salaire'}
              </span>
            </Button>
          </form>
        ) : (
          <div className="space-y-3">
            {staffList.length > 1 && (
              <NativeSelect
                value={String(gerantMember.id)}
                onChange={(e) => {
                  setSelectedGerantId(e.target.value);
                  setEditingSalary(false);
                }}
                aria-label={isAr ? 'اختيار المسير' : 'Choisir le gérant'}
                className="w-full h-9 rounded-xl text-xs font-bold"
              >
                {staffList.map((st) => (
                  <option key={st.id} value={String(st.id)}>
                    {st.name} {st.role ? `— ${st.role}` : ''}
                  </option>
                ))}
              </NativeSelect>
            )}

            {editingSalary ? (
              <div className="space-y-2.5">
                <Label htmlFor="edit-gerant-salary" className="text-xs font-bold">
                  {isAr
                    ? `الراتب الشهري الأساسي (${gerantMember.name})`
                    : `Salaire de base (${gerantMember.name})`}
                </Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="edit-gerant-salary"
                    type="number"
                    min={0}
                    step="any"
                    dir="ltr"
                    value={salaryDraft}
                    onChange={(e) => setSalaryDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleSaveGerantSalary();
                      if (e.key === 'Escape') setEditingSalary(false);
                    }}
                    className="h-10 flex-1 rounded-xl font-num tabular-nums text-base font-black text-start"
                    autoFocus
                  />
                  <Button
                    type="button"
                    size="sm"
                    disabled={savingSalary}
                    onClick={() => void handleSaveGerantSalary()}
                    className="h-10 px-3.5 rounded-xl font-extrabold"
                  >
                    <Check className="h-4 w-4" />
                    <span>{isAr ? 'حفظ' : 'OK'}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    disabled={savingSalary}
                    onClick={() => setEditingSalary(false)}
                    className="h-10 w-10 rounded-xl shrink-0"
                    aria-label={t.common.cancel}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-baseline justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[var(--text-secondary)] truncate">
                      {gerantMember.name}
                    </p>
                    <p className="text-[10px] font-semibold text-[var(--text-muted)] truncate">
                      {gerantMember.role || (isAr ? 'مسير' : 'Gérant')}
                    </p>
                  </div>
                  <p
                    dir="ltr"
                    className="font-num tabular-nums text-[22px] font-black text-[var(--text-primary)] shrink-0 leading-none"
                  >
                    {formatMAD(gerantMember.monthlySalary)}
                  </p>
                </div>

                {/* Paid vs Remaining slim progress bar */}
                <div className="space-y-1.5">
                  <div className="h-2 w-full rounded-full bg-[var(--bg-surface-2)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--accent-volt)] transition-all duration-300"
                      style={{ width: `${gerantPaidPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                    <span className="text-[var(--accent-emerald)] font-num tabular-nums" dir="ltr">
                      {isAr ? 'مدفوع:' : 'Payé :'} {formatMAD(gerantMember.paidThisMonth)}
                    </span>
                    <span className="text-[var(--text-muted)] font-num tabular-nums" dir="ltr">
                      {isAr ? 'متبقي:' : 'Reste :'} {formatMAD(gerantMember.remainingToPay)}
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </section>

      {/* Collapsible Bottom Sheet Filter Drawer (Month, Sport, Scope ONLY — no member search) */}
      <Drawer
        open={filterOpen}
        onOpenChange={setFilterOpen}
        size="md"
        dir={isAr ? 'rtl' : 'ltr'}
        title={isAr ? 'تصفية الملخص' : 'Filtres de synthèse'}
        description={
          isAr
            ? 'اختر الشهر أو الرياضة أو نطاق البيانات.'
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
        </div>
      </Drawer>
    </div>
  );
};
