import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Check,
  Clock,
  Pencil,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  Expense,
  Language,
  MemberWithSummary,
  Payment,
} from '@/types/gym';
import type { Translations } from '@/lib/i18n';
import { formatMAD, todayISO } from '@/lib/business-logic';
import { computeExpenseBucketsSummary } from '@/lib/expense-buckets';
import { getInsuranceStatus } from '@/lib/insurance';
import {
  formatMonthLabel,
  getRecordDateKey,
  getRecordMonthKey,
} from '@/lib/owner-utils';
import {
  getSavedMonthlyCashGoal,
  saveMonthlyCashGoal,
} from '@/components/reports/ReportsGamificationStrip';
import { Drawer } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { AnimatedNumber } from '@/components/shared/AnimatedNumber';
import { OwnerKpiSkeletonGrid } from '@/components/shared/AkhlijSkeleton';
import { cn } from '@/lib/utils';

const DEFAULT_GYM_SCOPE_ID = 'salle-akhlij';

type KpiKey = 'profit' | 'drawer' | 'members' | 'collected';

interface OwnerTodayTabProps {
  selectedMonth: string;
  members: MemberWithSummary[];
  payments: Payment[];
  expenses: Expense[];
  lang: Language;
  t: Translations;
  loading?: boolean;
}

export const OwnerTodayTab: React.FC<OwnerTodayTabProps> = ({
  selectedMonth,
  members,
  payments,
  expenses,
  lang,
  t,
  loading = false,
}) => {
  const isAr = lang === 'ar';
  const currencyLabel = t.common.currency;
  const today = useMemo(() => todayISO(), []);
  const monthLabel = formatMonthLabel(selectedMonth, lang);

  const [activeKpi, setActiveKpi] = useState<KpiKey | null>(null);
  const [goalMAD, setGoalMAD] = useState<number>(() =>
    getSavedMonthlyCashGoal(DEFAULT_GYM_SCOPE_ID, 'all')
  );
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState<string>(() =>
    String(getSavedMonthlyCashGoal(DEFAULT_GYM_SCOPE_ID, 'all'))
  );

  useEffect(() => {
    const saved = getSavedMonthlyCashGoal(DEFAULT_GYM_SCOPE_ID, 'all');
    setGoalMAD(saved);
    setGoalDraft(String(saved));
  }, []);

  const handleSaveGoal = () => {
    const num = Number(goalDraft.replace(',', '.'));
    if (!Number.isFinite(num) || num < 100) {
      setGoalDraft(String(goalMAD));
      setEditingGoal(false);
      return;
    }
    const rounded = Math.round(num);
    saveMonthlyCashGoal(rounded, DEFAULT_GYM_SCOPE_ID, 'all');
    setGoalMAD(rounded);
    setGoalDraft(String(rounded));
    setEditingGoal(false);
  };

  const monthPayments = useMemo(
    () => payments.filter((p) => !p.voidedAt && getRecordMonthKey(p.paidAt) === selectedMonth),
    [payments, selectedMonth]
  );

  const monthExpenses = useMemo(
    () => expenses.filter((e) => !e.voidedAt && getRecordMonthKey(e.date) === selectedMonth),
    [expenses, selectedMonth]
  );

  const finance = useMemo(
    () => computeExpenseBucketsSummary(monthPayments, monthExpenses),
    [monthPayments, monthExpenses]
  );

  const stats = useMemo(() => {
    const activeCount = members.filter((m) => m.computedStatus === 'active').length;
    const newThisMonth = members.filter(
      (m) => getRecordMonthKey(m.createdAt) === selectedMonth
    ).length;
    const newToday = members.filter((m) => getRecordDateKey(m.createdAt) === today).length;
    const expiredCount = members.filter((m) => m.computedStatus === 'expired').length;
    const expiringCount = members.filter((m) => m.computedStatus === 'expiring').length;
    const uninsuredCount = members.filter(
      (m) => getInsuranceStatus(m.insurancePaidUntil).status === 'expired'
    ).length;
    const totalOutflows = finance.operatingMAD + finance.staffMAD + finance.ownerWithdrawalMAD;

    return {
      activeCount,
      newThisMonth,
      newToday,
      expiredCount,
      expiringCount,
      uninsuredCount,
      totalOutflows,
    };
  }, [members, selectedMonth, today, finance]);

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
        bar: 'bg-emerald-500',
        badge:
          'border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]',
        label: isAr ? 'أداء ممتاز' : 'Excellent',
      };
    }
    if (healthTier === 'good') {
      return {
        dot: 'bg-amber-500',
        bar: 'bg-amber-500',
        badge:
          'border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]',
        label: isAr ? 'في المسار' : 'En bonne voie',
      };
    }
    return {
      dot: 'bg-rose-500',
      bar: 'bg-rose-500',
      badge:
        'border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]',
      label: isAr ? 'يحتاج متابعة' : 'Attention',
    };
  }, [healthTier, isAr]);

  const kpiSheetContent = useMemo(() => {
    if (!activeKpi) return null;
    if (activeKpi === 'profit') {
      return {
        title: isAr ? 'صافي الربح الحقيقي' : 'Bénéfice réel',
        formula: isAr
          ? 'المداخيل المحصّلة − المصاريف التشغيلية − الرواتب والتسبيقات'
          : 'Encaissements − Charges courantes − Salaires & Avances',
        rows: [
          {
            label: isAr ? 'المداخيل المحصّلة' : 'Encaissements',
            value: finance.collectedCashMAD,
            sign: '+',
            tone: 'text-[var(--accent-emerald)]',
          },
          {
            label: isAr ? 'مصاريف تشغيلية' : 'Charges courantes',
            value: finance.operatingMAD,
            sign: '−',
            tone: 'text-[var(--accent-rose)]',
          },
          {
            label: isAr ? 'رواتب وتسبيقات' : 'Salaires & Avances',
            value: finance.staffMAD,
            sign: '−',
            tone: 'text-[var(--accent-amber)]',
          },
        ],
        totalLabel: isAr ? 'الصافي الحقيقي' : 'Bénéfice net',
        totalValue: finance.realProfitMAD,
      };
    }
    if (activeKpi === 'drawer') {
      return {
        title: isAr ? 'رصيد الصندوق' : 'Solde caisse',
        formula: isAr
          ? 'صافي الربح الحقيقي − سحوبات المالك'
          : 'Bénéfice réel − Retraits propriétaire',
        rows: [
          {
            label: isAr ? 'صافي الربح الحقيقي' : 'Bénéfice réel',
            value: finance.realProfitMAD,
            sign: finance.realProfitMAD < 0 ? '−' : '+',
            tone:
              finance.realProfitMAD >= 0
                ? 'text-[var(--accent-emerald)]'
                : 'text-[var(--accent-rose)]',
          },
          {
            label: isAr ? 'سحوبات المالك' : 'Retraits propriétaire',
            value: finance.ownerWithdrawalMAD,
            sign: '−',
            tone: 'text-[var(--accent-cyan)]',
          },
        ],
        totalLabel: isAr ? 'المتبقي في الصندوق' : 'Reste en caisse',
        totalValue: finance.cashRemainingInDrawerMAD,
      };
    }
    if (activeKpi === 'members') {
      return {
        title: isAr ? 'المشتركون النشطون' : 'Membres actifs',
        formula: isAr
          ? 'إجمالي الاشتراكات النشطة مع تغيّر الشهر المحدد'
          : 'Total des abonnements actifs et évolution mensuelle',
        rows: [
          {
            label: isAr ? 'نشطون حالياً' : 'Actifs',
            value: stats.activeCount,
            sign: '',
            tone: 'text-[var(--text-primary)]',
            isCount: true,
          },
          {
            label: isAr ? 'جدد هذا الشهر' : 'Nouveaux ce mois',
            value: stats.newThisMonth,
            sign: '+',
            tone: 'text-[var(--accent-emerald)]',
            isCount: true,
          },
          {
            label: isAr ? 'منتهية صلاحيتهم' : 'Expirés',
            value: stats.expiredCount,
            sign: '−',
            tone: 'text-[var(--accent-rose)]',
            isCount: true,
          },
        ],
        totalLabel: isAr ? 'المشتركون الجدد اليوم' : 'Nouveaux aujourd’hui',
        totalValue: stats.newToday,
        isCountTotal: true,
      };
    }
    return {
      title: isAr ? 'المداخيل المحصّلة' : 'Encaissements',
      formula: isAr
        ? `مجموع جميع الأداءات المؤكدة غير الملغاة خلال ${monthLabel}`
        : `Total des paiements valides (non annulés) sur ${monthLabel}`,
      rows: [
        {
          label: isAr ? 'عدد العمليات' : 'Nombre de paiements',
          value: monthPayments.length,
          sign: '',
          tone: 'text-[var(--text-primary)]',
          isCount: true,
        },
        {
          label: isAr ? 'الهدف الشهري' : 'Objectif mensuel',
          value: goalMAD,
          sign: '',
          tone: 'text-[var(--text-secondary)]',
        },
        {
          label: isAr ? 'إجمالي المصاريف والسحوبات' : 'Total sorties',
          value: stats.totalOutflows,
          sign: '−',
          tone: 'text-[var(--accent-rose)]',
        },
      ],
      totalLabel: isAr ? 'إجمالي المداخيل' : 'Total encaissé',
      totalValue: finance.collectedCashMAD,
    };
  }, [activeKpi, isAr, finance, stats, monthLabel, monthPayments.length, goalMAD]);

  if (loading) {
    return <OwnerKpiSkeletonGrid />;
  }

  return (
    <div className="space-y-4 w-full max-w-2xl mx-auto">
      {/* 2x2 KPI Grid — uniform calm surfaces; tap any card for formula breakdown */}
      <div className="grid grid-cols-2 gap-3 sm:gap-3.5 w-full">
        {/* 1. Net Profit */}
        <button
          type="button"
          onClick={() => setActiveKpi('profit')}
          className="min-w-0 text-start rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)] p-4 sm:p-5 flex flex-col justify-between gap-3 active:scale-[0.98] transition-transform cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-extrabold leading-snug text-[var(--text-secondary)]">
              {isAr ? 'صافي الربح الحقيقي' : 'Bénéfice réel'}
            </span>
            <span
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border',
                finance.realProfitMAD >= 0
                  ? 'border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                  : 'border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]'
              )}
            >
              {finance.realProfitMAD >= 0 ? (
                <TrendingUp className="h-4 w-4" />
              ) : (
                <TrendingDown className="h-4 w-4" />
              )}
            </span>
          </div>
          <div className="min-w-0">
            <p
              dir="ltr"
              className={cn(
                'font-num tabular-nums text-[19px] sm:text-[22px] font-black leading-none truncate',
                finance.realProfitMAD >= 0
                  ? 'text-[var(--accent-emerald)]'
                  : 'text-[var(--accent-rose)]'
              )}
            >
              {finance.realProfitMAD < 0 ? '−' : ''}
              <AnimatedNumber value={Math.abs(finance.realProfitMAD)} />
              <span className="ms-1 text-[10px] font-bold text-[var(--text-muted)]">
                {currencyLabel}
              </span>
            </p>
            <p className="mt-1.5 text-[10px] font-semibold text-[var(--text-muted)] truncate">
              {isAr ? 'اضغط لعرض التفاصيل' : 'Voir le calcul'}
            </p>
          </div>
        </button>

        {/* 2. Drawer Balance */}
        <button
          type="button"
          onClick={() => setActiveKpi('drawer')}
          className="min-w-0 text-start rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)] p-4 sm:p-5 flex flex-col justify-between gap-3 active:scale-[0.98] transition-transform cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-extrabold leading-snug text-[var(--text-secondary)]">
              {isAr ? 'رصيد الصندوق' : 'Solde caisse'}
            </span>
            <span
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border',
                finance.cashRemainingInDrawerMAD >= 0
                  ? 'border-[#D4AF37]/35 bg-[#D4AF37]/12 text-[#12153B] dark:text-[#F5DC7F]'
                  : 'border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]'
              )}
            >
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <div className="min-w-0">
            <p
              dir="ltr"
              className={cn(
                'font-num tabular-nums text-[19px] sm:text-[22px] font-black leading-none truncate',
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
              {isAr ? 'اضغط لعرض التفاصيل' : 'Voir le calcul'}
            </p>
          </div>
        </button>

        {/* 3. Active Members + Monthly Delta */}
        <button
          type="button"
          onClick={() => setActiveKpi('members')}
          className="min-w-0 text-start rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)] p-4 sm:p-5 flex flex-col justify-between gap-3 active:scale-[0.98] transition-transform cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-extrabold leading-snug text-[var(--text-secondary)]">
              {isAr ? 'المشتركون النشطون' : 'Membres actifs'}
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#12153B]/15 bg-[#12153B]/8 text-[#12153B] dark:border-[#D4AF37]/35 dark:bg-[#D4AF37]/12 dark:text-[#F5DC7F]">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <div className="min-w-0">
            <p
              dir="ltr"
              className="font-num tabular-nums text-[21px] sm:text-[24px] font-black leading-none text-[var(--text-primary)]"
            >
              <AnimatedNumber value={stats.activeCount} />
            </p>
            <div className="mt-1.5 flex items-center gap-2 text-[11px] font-extrabold font-num tabular-nums">
              <span className="text-[var(--accent-emerald)]" dir="ltr">
                +{stats.newThisMonth}
              </span>
              <span className="text-[var(--accent-rose)]" dir="ltr">
                −{stats.expiredCount}
              </span>
            </div>
          </div>
        </button>

        {/* 4. Collected Cash */}
        <button
          type="button"
          onClick={() => setActiveKpi('collected')}
          className="min-w-0 text-start rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)] p-4 sm:p-5 flex flex-col justify-between gap-3 active:scale-[0.98] transition-transform cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-extrabold leading-snug text-[var(--text-secondary)]">
              {isAr ? 'المداخيل المحصّلة' : 'Encaissements'}
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/12 text-[#8C6D14] dark:text-[#F5DC7F]">
              <Banknote className="h-4 w-4" />
            </span>
          </div>
          <div className="min-w-0">
            <p
              dir="ltr"
              className="font-num tabular-nums text-[19px] sm:text-[22px] font-black leading-none truncate text-[var(--text-primary)]"
            >
              <AnimatedNumber value={finance.collectedCashMAD} />
              <span className="ms-1 text-[10px] font-bold text-[var(--text-muted)]">
                {currencyLabel}
              </span>
            </p>
            <p className="mt-1.5 text-[10px] font-semibold text-[var(--text-muted)] truncate">
              {monthPayments.length}{' '}
              {isAr ? 'عملية' : monthPayments.length <= 1 ? 'paiement' : 'paiements'}
            </p>
          </div>
        </button>
      </div>

      {/* Gym Health Progress Bar + 1-Line Status Badge */}
      <section className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)] p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-[15px] font-black text-[var(--text-primary)] truncate">
              {isAr ? 'صحة القاعة' : 'Santé du club'}
            </h2>
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap shrink-0',
                healthMeta.badge
              )}
            >
              <span className={cn('h-1.5 w-1.5 rounded-full', healthMeta.dot)} />
              <span>{healthMeta.label}</span>
            </span>
          </div>
          {!editingGoal && (
            <button
              type="button"
              onClick={() => {
                setGoalDraft(String(goalMAD));
                setEditingGoal(true);
              }}
              aria-label={isAr ? 'تعديل الهدف الشهري' : 'Modifier l’objectif'}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="space-y-2">
          <div className="h-2.5 w-full rounded-full bg-[var(--bg-surface-2)] overflow-hidden">
            <div
              className={cn('h-full rounded-full transition-all duration-500 ease-out', healthMeta.bar)}
              style={{ width: `${goalPctClamped}%` }}
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span dir="ltr" className="font-num tabular-nums font-black text-[var(--text-primary)]">
              {goalPctRaw}%
            </span>
            {editingGoal ? (
              <div className="flex items-center gap-1.5">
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
                  className="h-8 w-24 text-xs font-num tabular-nums px-2 rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleSaveGoal}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#12153B] text-[#F5DC7F] border border-[#D4AF37]/50 cursor-pointer"
                  aria-label={isAr ? 'حفظ' : 'Enregistrer'}
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingGoal(false)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-line)] text-[var(--text-muted)] cursor-pointer"
                  aria-label={isAr ? 'إلغاء' : 'Annuler'}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <span dir="ltr" className="font-num tabular-nums text-[11px] font-semibold text-[var(--text-muted)]">
                {formatMAD(finance.collectedCashMAD)} / {formatMAD(goalMAD)}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* New Members Today Counter + Counts-Only Alert Strip */}
      <section className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)] overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-4 sm:px-5">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/12 text-[#12153B] dark:text-[#F5DC7F]">
              <UserPlus className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-black text-[var(--text-primary)] truncate">
                {isAr ? 'جدد اليوم' : 'Nouveaux aujourd’hui'}
              </p>
              <p className="text-[11px] font-semibold text-[var(--text-muted)]" dir="ltr">
                {today.replace(/-/g, '/')}
              </p>
            </div>
          </div>
          <span
            dir="ltr"
            className="font-num tabular-nums text-2xl font-black text-[var(--text-primary)] shrink-0"
          >
            +<AnimatedNumber value={stats.newToday} />
          </span>
        </div>

        <div className="grid grid-cols-2 divide-x divide-[var(--border-line)] border-t border-[var(--border-line)] bg-[var(--bg-surface-2)]/40">
          <div className="flex items-center justify-center gap-1.5 px-2.5 py-3 text-xs font-extrabold text-[var(--accent-amber)]">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span className="font-num tabular-nums truncate">
              {isAr
                ? `${stats.expiringCount} تنتهي قريباً`
                : `${stats.expiringCount} expirent bientôt`}
            </span>
          </div>
          <div className="flex items-center justify-center gap-1.5 px-2 py-2.5 text-xs font-extrabold text-[var(--accent-rose)]">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
            <span className="font-num tabular-nums truncate">
              {isAr
                ? `${stats.uninsuredCount} بدون تأمين`
                : `${stats.uninsuredCount} sans assurance`}
            </span>
          </div>
        </div>
      </section>

      {/* Formula Breakdown Bottom Sheet */}
      <Drawer
        open={Boolean(activeKpi)}
        onOpenChange={(open) => !open && setActiveKpi(null)}
        size="md"
        dir={isAr ? 'rtl' : 'ltr'}
        title={kpiSheetContent?.title ?? ''}
        description={kpiSheetContent?.formula}
      >
        {kpiSheetContent && (
          <div className="space-y-3">
            <div className="divide-y divide-[var(--border-line)] rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface-2)]/40 overflow-hidden">
              {kpiSheetContent.rows.map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <span className="font-bold text-[var(--text-secondary)]">{row.label}</span>
                  <span
                    dir="ltr"
                    className={cn('font-num tabular-nums font-black shrink-0', row.tone)}
                  >
                    {row.sign}
                    {row.isCount ? row.value : formatMAD(Math.abs(row.value))}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-3.5">
              <span className="text-sm font-black text-[var(--text-primary)]">
                {kpiSheetContent.totalLabel}
              </span>
              <span
                dir="ltr"
                className="font-num tabular-nums text-lg font-black text-[var(--accent-volt)] shrink-0"
              >
                {kpiSheetContent.isCountTotal
                  ? kpiSheetContent.totalValue
                  : `${kpiSheetContent.totalValue < 0 ? '−' : ''}${formatMAD(Math.abs(kpiSheetContent.totalValue))}`}
              </span>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
};
