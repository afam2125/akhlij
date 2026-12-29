import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Ban,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Printer,
  Receipt,
  Scale,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Users,
  UserX,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';
import type {
  CashCloseout,
  CheckIn,
  DataScopeFilter,
  DemoCounts,
  Expense,
  Language,
  MemberWithSummary,
  Payment,
  SportPlan,
} from '@/types/gym';
import type { Translations } from '@/lib/i18n';
import {
  addDays,
  diffDaysFromDate,
  formatDateTime,
  formatDisplayDate,
  formatLocalDate,
  formatMAD,
  getSportDisplayName,
  parseLocalDate,
  todayISO,
} from '@/lib/business-logic';
import { buildBackupPayloadFromState, logExportEventInD1 } from '@/lib/d1-api';
import { downloadCsv, downloadJson, cn } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AnimatedNumber } from '@/components/shared/AnimatedNumber';
import { AgeBadge, SportBadge } from '@/components/shared/StatusText';
import { VoidRecordDialog, type VoidTarget } from '@/components/modals/VoidRecordDialog';
import { PurgeDemoDialog } from '@/components/modals/PurgeDemoDialog';
import {
  ReportsPeriodBar,
  formatMonthYear,
  getMonthBounds,
  type ReportsDatePreset,
} from '@/components/reports/ReportsPeriodBar';
import { ReportsGamificationStrip } from '@/components/reports/ReportsGamificationStrip';
import { ExpenseReportA4Modal } from '@/components/modals/ExpenseReportA4Modal';
import { classifyExpenseBucket, getExpenseBucketMeta } from '@/lib/expense-buckets';

type ReportTab = 'closeouts' | 'ledger' | 'checkins';

interface HistoryReportsViewProps {
  members: MemberWithSummary[];
  payments: Payment[];
  expenses: Expense[];
  cashCloseouts: CashCloseout[];
  checkins: CheckIn[];
  openingFloatMAD: number;
  sportsPlans: SportPlan[];
  lang: Language;
  t: Translations;
  readOnly?: boolean;
  isOwner?: boolean;
  gymId?: string;
  demoCounts?: DemoCounts;
  onDataChanged?: () => Promise<void>;
  onPrintReceipt: (payment: Payment, member: MemberWithSummary) => void;
}

function getPresetRange(
  preset: Exclude<ReportsDatePreset, 'custom' | 'month'>
): {
  start: string;
  end: string;
} {
  const now = new Date();
  const today = todayISO();
  switch (preset) {
    case 'today':
      return { start: today, end: today };
    case 'yesterday': {
      const y = addDays(today, -1);
      return { start: y, end: y };
    }
    case '7days':
      return { start: addDays(today, -6), end: today };
    case 'thisMonth':
      return getMonthBounds(now.getFullYear(), now.getMonth());
    case 'all':
      return { start: '2020-01-01', end: `${now.getFullYear() + 1}-12-31` };
  }
}

type DeltaValue = number | 'new' | 'none' | null;

function computeDelta(curr: number, prev: number): DeltaValue {
  if (!Number.isFinite(curr) || !Number.isFinite(prev)) return 'none';
  if (prev === 0 && curr > 0) return 'new';
  if (prev === 0) return 'none';
  const pct = Math.round(((curr - prev) / Math.abs(prev)) * 100);
  return Number.isFinite(pct) ? pct : 'none';
}

const DeltaPill: React.FC<{
  delta: DeltaValue;
  invertPolarity?: boolean;
  isAr: boolean;
}> = ({ delta, invertPolarity = false, isAr }) => {
  if (delta === null) return null;
  if (delta === 'none') {
    return (
      <span
        title={isAr ? 'لا توجد بيانات للفترة السابقة' : 'Aucune donnée sur la période précédente'}
        className="inline-flex items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-2 py-0.5 font-num text-[10px] font-extrabold text-[var(--text-muted)] whitespace-nowrap"
      >
        —
      </span>
    );
  }
  if (delta === 'new') {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap',
          invertPolarity
            ? 'border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]'
            : 'border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] text-[var(--accent-volt)]'
        )}
      >
        {isAr ? 'جديد' : 'Nouveau'}
      </span>
    );
  }
  const isPositive = delta > 0;
  const isZero = delta === 0;
  const isGood = isZero ? null : invertPolarity ? !isPositive : isPositive;
  const colorCls =
    isGood === null
      ? 'border-[var(--border-strong)] bg-[var(--bg-surface-2)] text-[var(--text-muted)]'
      : isGood
        ? 'border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] text-[var(--accent-volt)]'
        : 'border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 font-num tabular-nums text-[10px] font-extrabold whitespace-nowrap',
        colorCls
      )}
    >
      {isPositive ? (
        <TrendingUp className="h-3 w-3 shrink-0" />
      ) : delta < 0 ? (
        <TrendingDown className="h-3 w-3 shrink-0" />
      ) : null}
      <span>
        {isPositive ? '+': delta < 0 ? '−' : ''}
        {Math.abs(delta)}%
      </span>
    </span>
  );
};

function isoToLocalDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return formatLocalDate(d);
}

export const HistoryReportsView: React.FC<HistoryReportsViewProps> = ({
  members,
  payments,
  expenses,
  cashCloseouts,
  checkins,
  openingFloatMAD,
  sportsPlans,
  lang,
  t,
  readOnly = false,
  isOwner = false,
  gymId = 'salle-akhlij',
  demoCounts,
  onDataChanged,
  onPrintReceipt,
}) => {
  const isAr = lang === 'ar';
  const nowDate = new Date();
  const initialRange = getPresetRange('thisMonth');
  const [preset, setPreset] = useState<ReportsDatePreset>('thisMonth');
  const [selectedYear, setSelectedYear] = useState<number>(nowDate.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(nowDate.getMonth());
  const [startDate, setStartDate] = useState<string>(initialRange.start);
  const [endDate, setEndDate] = useState<string>(initialRange.end);
  const [activeTab, setActiveTab] = useState<ReportTab>('closeouts');
  const [checkinQuery, setCheckinQuery] = useState('');
  const [dataScope, setDataScope] = useState<DataScopeFilter>('all');
  const [voidTarget, setVoidTarget] = useState<VoidTarget | null>(null);
  const [purgeOpen, setPurgeOpen] = useState(false);
  const [expenseReportOpen, setExpenseReportOpen] = useState(false);

  const effectiveScope: DataScopeFilter = isOwner ? dataScope : 'all';
  const matchesScope = (row: { isDemo?: boolean }) =>
    effectiveScope === 'all'
      ? true
      : effectiveScope === 'demo'
        ? Boolean(row.isDemo)
        : !row.isDemo;

  // Keep valid chronological range
  const safeStart = startDate <= endDate ? startDate : endDate;
  const safeEnd = startDate <= endDate ? endDate : startDate;

  // Filter live server data directly in memory for the selected period & scope
  const periodPayments = useMemo(
    () =>
      payments.filter((p) => {
        if (!matchesScope(p)) return false;
        const localDay = isoToLocalDate(p.paidAt);
        return localDay >= safeStart && localDay <= safeEnd;
      }),
    [payments, safeStart, safeEnd, effectiveScope]
  );

  const periodExpenses = useMemo(
    () =>
      expenses.filter(
        (e) => matchesScope(e) && e.date >= safeStart && e.date <= safeEnd
      ),
    [expenses, safeStart, safeEnd, effectiveScope]
  );

  const periodCloseouts = useMemo(
    () =>
      cashCloseouts.filter(
        (c) => matchesScope(c) && c.date >= safeStart && c.date <= safeEnd
      ),
    [cashCloseouts, safeStart, safeEnd, effectiveScope]
  );

  const periodCheckins = useMemo(
    () =>
      checkins.filter((c) => {
        if (!matchesScope(c)) return false;
        const localDay = isoToLocalDate(c.checkedInAt);
        return localDay >= safeStart && localDay <= safeEnd;
      }),
    [checkins, safeStart, safeEnd, effectiveScope]
  );

  const scopedMembers = useMemo(
    () => members.filter(matchesScope),
    [members, effectiveScope]
  );

  // Active (non-voided) subsets for accurate financial KPIs & charts
  const activePayments = useMemo(
    () => periodPayments.filter((p) => !p.voidedAt),
    [periodPayments]
  );
  const activeExpenses = useMemo(
    () => periodExpenses.filter((e) => !e.voidedAt),
    [periodExpenses]
  );
  const activeCloseouts = useMemo(
    () => periodCloseouts.filter((c) => !c.voidedAt),
    [periodCloseouts]
  );

  const memberMap = useMemo(() => {
    const map = new Map<number, MemberWithSummary>();
    for (const m of members) map.set(m.id, m);
    return map;
  }, [members]);

  const planMap = useMemo(() => {
    const map = new Map<number, SportPlan>();
    for (const sp of sportsPlans) {
      if (typeof sp.id === 'number') map.set(sp.id, sp);
    }
    return map;
  }, [sportsPlans]);

  // Pure computed totals excluding voided operations
  const totalRevenue = useMemo(
    () => activePayments.reduce((sum, p) => sum + Number(p.amountMAD || 0), 0),
    [activePayments]
  );

  const totalExpenses = useMemo(
    () => activeExpenses.reduce((sum, e) => sum + Number(e.amountMAD || 0), 0),
    [activeExpenses]
  );

  const netCash = totalRevenue - totalExpenses;

  const cumulativeVariance = useMemo(
    () =>
      activeCloseouts.reduce(
        (sum, c) => sum + (Number(c.realCashMAD || 0) - Number(c.expectedCashMAD || 0)),
        0
      ),
    [activeCloseouts]
  );

  const varianceState: 'balanced' | 'amber' | 'shortage' =
    cumulativeVariance === 0
      ? 'balanced'
      : cumulativeVariance < -20
        ? 'shortage'
        : 'amber';

  // Member health breakdown (Active vs. Expiring vs. Expired/None)
  const memberStats = useMemo(() => {
    const active = scopedMembers.filter((m) => m.computedStatus === 'active').length;
    const expiring = scopedMembers.filter((m) => m.computedStatus === 'expiring').length;
    const expired = scopedMembers.filter(
      (m) => m.computedStatus === 'expired' || m.computedStatus === 'none'
    ).length;
    const total = scopedMembers.length;
    const activePct = total > 0 ? Math.round((active / total) * 100) : 0;
    const expiringPct = total > 0 ? Math.round((expiring / total) * 100) : 0;
    const expiredPct = total > 0 ? Math.max(0, 100 - activePct - expiringPct) : 0;
    return { active, expiring, expired, total, activePct, expiringPct, expiredPct };
  }, [scopedMembers]);

  // Collection ratio indicator (paid vs. remaining balance, strictly visual separation)
  const collectionRatio = useMemo(() => {
    let collectedMAD = 0;
    let remainingMAD = 0;
    for (const m of scopedMembers) {
      collectedMAD += Math.max(0, Number(m.activeAmountPaidMAD || 0));
      remainingMAD += Math.max(0, Number(m.balanceDueMAD || 0));
    }
    const totalMAD = collectedMAD + remainingMAD;
    const ratioPct = totalMAD > 0 ? Math.round((collectedMAD / totalMAD) * 100) : 100;
    return { collectedMAD, remainingMAD, totalMAD, ratioPct };
  }, [scopedMembers]);

  // Chart granularity: daily for <= 31 days, monthly for > 31 days
  const rangeSpanDays = Math.max(0, diffDaysFromDate(safeEnd, safeStart)) + 1;
  const isMonthlyChart = rangeSpanDays > 31;

  const chartData = useMemo(() => {
    const locale = lang === 'ar' ? 'ar-MA-u-nu-latn' : 'fr-FR';

    if (!isMonthlyChart) {
      const revByDay = new Map<string, number>();
      const expByDay = new Map<string, number>();

      for (const p of activePayments) {
        const key = isoToLocalDate(p.paidAt);
        revByDay.set(key, (revByDay.get(key) ?? 0) + Number(p.amountMAD || 0));
      }
      for (const e of activeExpenses) {
        expByDay.set(e.date, (expByDay.get(e.date) ?? 0) + Number(e.amountMAD || 0));
      }

      const buckets: Array<{ key: string; label: string; revenue: number; expenses: number }> = [];
      let cursor = safeStart;
      let guard = 0;
      while (cursor <= safeEnd && guard < 40) {
        const d = parseLocalDate(cursor);
        const label =
          rangeSpanDays <= 10
            ? new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short' }).format(d)
            : String(d.getDate()).padStart(2, '0');
        buckets.push({
          key: cursor,
          label,
          revenue: Math.round(revByDay.get(cursor) ?? 0),
          expenses: Math.round(expByDay.get(cursor) ?? 0),
        });
        cursor = addDays(cursor, 1);
        guard++;
      }
      return buckets;
    }

    // Monthly buckets for > 31 days
    const revByMonth = new Map<string, number>();
    const expByMonth = new Map<string, number>();

    for (const p of activePayments) {
      const key = isoToLocalDate(p.paidAt).slice(0, 7);
      revByMonth.set(key, (revByMonth.get(key) ?? 0) + Number(p.amountMAD || 0));
    }
    for (const e of activeExpenses) {
      const key = e.date.slice(0, 7);
      expByMonth.set(key, (expByMonth.get(key) ?? 0) + Number(e.amountMAD || 0));
    }

    const startParts = safeStart.slice(0, 7).split('-').map(Number);
    const endParts = safeEnd.slice(0, 7).split('-').map(Number);
    let y = startParts[0];
    let m = startParts[1] - 1;
    const endY = endParts[0];
    const endM = endParts[1] - 1;

    const buckets: Array<{ key: string; label: string; revenue: number; expenses: number }> = [];
    let guard = 0;
    while ((y < endY || (y === endY && m <= endM)) && guard < 36) {
      const key = `${y}-${String(m + 1).padStart(2, '0')}`;
      const label = new Intl.DateTimeFormat(locale, { month: 'short', year: '2-digit' }).format(
        new Date(y, m, 1)
      );
      buckets.push({
        key,
        label,
        revenue: Math.round(revByMonth.get(key) ?? 0),
        expenses: Math.round(expByMonth.get(key) ?? 0),
      });
      m++;
      if (m > 11) {
        m = 0;
        y++;
      }
      guard++;
    }
    return buckets;
  }, [
    isMonthlyChart,
    rangeSpanDays,
    safeStart,
    safeEnd,
    activePayments,
    activeExpenses,
    lang,
  ]);

  const hasChartActivity = totalRevenue > 0 || totalExpenses > 0;

  // Period-over-period comparison deltas (client-side only from existing data)
  const deltaStats = useMemo(() => {
    if (preset === 'all') return null;

    let prevStart: string;
    let prevEnd: string;
    if (preset === 'thisMonth' || preset === 'month') {
      let py = selectedYear;
      let pm = selectedMonth - 1;
      if (pm < 0) {
        pm = 11;
        py -= 1;
      }
      const prevBounds = getMonthBounds(py, pm);
      prevStart = prevBounds.start;
      prevEnd = prevBounds.end;
    } else {
      prevEnd = addDays(safeStart, -1);
      prevStart = addDays(prevEnd, -(rangeSpanDays - 1));
    }

    const prevRev = payments.reduce((sum, p) => {
      if (p.voidedAt || !matchesScope(p)) return sum;
      const d = isoToLocalDate(p.paidAt);
      return d >= prevStart && d <= prevEnd ? sum + Number(p.amountMAD || 0) : sum;
    }, 0);

    const prevExp = expenses.reduce((sum, e) => {
      if (e.voidedAt || !matchesScope(e)) return sum;
      return e.date >= prevStart && e.date <= prevEnd ? sum + Number(e.amountMAD || 0) : sum;
    }, 0);

    const prevNet = prevRev - prevExp;

    return {
      revenue: computeDelta(totalRevenue, prevRev),
      expenses: computeDelta(totalExpenses, prevExp),
      netCash: computeDelta(netCash, prevNet),
    };
  }, [
    preset,
    selectedYear,
    selectedMonth,
    safeStart,
    rangeSpanDays,
    payments,
    expenses,
    effectiveScope,
    totalRevenue,
    totalExpenses,
    netCash,
  ]);

  // Soft bottom sparkline series (uses chartData when >= 2 points, else 7-day rolling ending at safeEnd)
  const sparklineData = useMemo(() => {
    if (chartData.length >= 2) {
      return chartData.map((b) => ({
        key: b.key,
        revenue: b.revenue,
        expenses: b.expenses,
      }));
    }
    const revByDay = new Map<string, number>();
    const expByDay = new Map<string, number>();
    const sStart = addDays(safeEnd, -6);

    for (const p of payments) {
      if (p.voidedAt || !matchesScope(p)) continue;
      const d = isoToLocalDate(p.paidAt);
      if (d >= sStart && d <= safeEnd) {
        revByDay.set(d, (revByDay.get(d) ?? 0) + Number(p.amountMAD || 0));
      }
    }
    for (const e of expenses) {
      if (e.voidedAt || !matchesScope(e)) continue;
      if (e.date >= sStart && e.date <= safeEnd) {
        expByDay.set(e.date, (expByDay.get(e.date) ?? 0) + Number(e.amountMAD || 0));
      }
    }

    const pts: Array<{ key: string; revenue: number; expenses: number }> = [];
    let cursor = sStart;
    for (let i = 0; i < 7; i++) {
      pts.push({
        key: cursor,
        revenue: Math.round(revByDay.get(cursor) ?? 0),
        expenses: Math.round(expByDay.get(cursor) ?? 0),
      });
      cursor = addDays(cursor, 1);
    }
    return pts;
  }, [chartData, safeEnd, payments, expenses, effectiveScope]);

  // Monthly collected cash goal metric (real cash only, never unpaid balances)
  const goalMonth = useMemo(() => {
    const now = new Date();
    const useSelected = preset === 'thisMonth' || preset === 'month';
    const year = useSelected ? selectedYear : now.getFullYear();
    const month = useSelected ? selectedMonth : now.getMonth();
    const prefix = `${year}-${String(month + 1).padStart(2, '0')}`;
    const collectedCashMAD = payments.reduce((sum, p) => {
      if (p.voidedAt || !matchesScope(p)) return sum;
      return isoToLocalDate(p.paidAt).startsWith(prefix) ? sum + Number(p.amountMAD || 0) : sum;
    }, 0);
    return {
      year,
      month,
      label: formatMonthYear(year, month, lang),
      collectedCashMAD,
    };
  }, [preset, selectedYear, selectedMonth, payments, effectiveScope, lang]);

  // Closeout streak badge (non-demo, non-voided consecutive closeout days)
  const closeoutStreak = useMemo(() => {
    const closedDates = new Set<string>();
    for (const c of cashCloseouts) {
      if (!c.isDemo && !c.voidedAt && c.date) {
        closedDates.add(c.date);
      }
    }
    const today = todayISO();
    const closedToday = closedDates.has(today);
    let cursor = closedToday ? today : addDays(today, -1);
    let days = 0;
    while (closedDates.has(cursor) && days < 365) {
      days += 1;
      cursor = addDays(cursor, -1);
    }
    return { days, closedToday };
  }, [cashCloseouts]);

  // Sorted audit datasets
  const sortedCloseouts = useMemo(
    () => periodCloseouts.slice().sort((a, b) => b.closedAt.localeCompare(a.closedAt)),
    [periodCloseouts]
  );

  type LedgerRow =
    | {
        id: string;
        kind: 'in';
        timestamp: string;
        dateISO: string;
        description: string;
        sublabel: string;
        categoryLabel: string;
        colorBadge?: SportPlan['colorBadge'];
        amountMAD: number;
        payment: Payment;
        member?: MemberWithSummary;
      }
    | {
        id: string;
        kind: 'out';
        timestamp: string;
        dateISO: string;
        description: string;
        sublabel: string;
        categoryLabel: string;
        amountMAD: number;
        expense: Expense;
      };

  const unifiedLedger = useMemo<LedgerRow[]>(() => {
    const rows: LedgerRow[] = [];

    for (const p of periodPayments) {
      const member = memberMap.get(p.memberId);
      const sp = planMap.get(p.sportPlanId);
      rows.push({
        id: `in-${p.id ?? p.paidAt}`,
        kind: 'in',
        timestamp: p.paidAt,
        dateISO: isoToLocalDate(p.paidAt),
        description: member?.fullName ?? (p.notes?.trim() || `#${p.memberId}`),
        sublabel: `${member?.memberCode ? member.memberCode + ' · ' : ''}${t.methods[p.paymentMethod]}`,
        categoryLabel: getSportDisplayName(sp, lang),
        colorBadge: sp?.colorBadge ?? 'emerald',
        amountMAD: Number(p.amountMAD || 0),
        payment: p,
        member,
      });
    }

    for (const e of periodExpenses) {
      rows.push({
        id: `out-${e.id ?? e.spentAt}`,
        kind: 'out',
        timestamp: e.spentAt,
        dateISO: e.date,
        description: e.note?.trim() || t.expenseCategories[e.category],
        sublabel: t.cashDrawer.expenseTitle,
        categoryLabel: t.expenseCategories[e.category],
        amountMAD: Number(e.amountMAD || 0),
        expense: e,
      });
    }

    return rows.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }, [periodPayments, periodExpenses, memberMap, planMap, lang, t]);

  const filteredCheckins = useMemo(() => {
    const q = checkinQuery.trim().toLowerCase();
    return periodCheckins
      .filter((c) => {
        if (!q) return true;
        return (
          c.fullName.toLowerCase().includes(q) ||
          c.memberCode.toLowerCase().includes(q) ||
          c.sportName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.checkedInAt.localeCompare(a.checkedInAt));
  }, [periodCheckins, checkinQuery]);

  const handleSelectPreset = (nextPreset: Exclude<ReportsDatePreset, 'custom' | 'month'>) => {
    setPreset(nextPreset);
    const range = getPresetRange(nextPreset);
    setStartDate(range.start);
    setEndDate(range.end);
    if (nextPreset === 'thisMonth') {
      const now = new Date();
      setSelectedYear(now.getFullYear());
      setSelectedMonth(now.getMonth());
    }
  };

  const handleSelectMonth = (year: number, monthIndex: number) => {
    const now = new Date();
    const isCurrentMonth = year === now.getFullYear() && monthIndex === now.getMonth();
    setSelectedYear(year);
    setSelectedMonth(monthIndex);
    setPreset(isCurrentMonth ? 'thisMonth' : 'month');
    const bounds = getMonthBounds(year, monthIndex);
    setStartDate(bounds.start);
    setEndDate(bounds.end);
  };

  const handleApplyCustomRange = (s: string, e: string) => {
    setPreset('custom');
    setStartDate(s);
    setEndDate(e);
  };

  const hasAnyPeriodData =
    periodPayments.length > 0 ||
    periodExpenses.length > 0 ||
    periodCloseouts.length > 0 ||
    periodCheckins.length > 0;

  // Export formatted 3-sheet Excel workbook (.xlsx) for the selected period
  const handleExportExcel = async () => {
    if (!hasAnyPeriodData) {
      toast.warning(t.reports.emptyExportAll, {
        description: t.reports.emptyExportHint,
      });
      return;
    }

    const { downloadFormattedExcelReport } = await import('@/lib/excel-export');
    downloadFormattedExcelReport({
      startDate: safeStart,
      endDate: safeEnd,
      lang,
      totalRevenue,
      totalExpenses,
      netCash,
      cumulativeVariance,
      paymentsCount: activePayments.length,
      expensesCount: activeExpenses.length,
      checkinsCount: periodCheckins.length,
      closeouts: activeCloseouts.slice().sort((a, b) => b.closedAt.localeCompare(a.closedAt)),
      ledgerRows: unifiedLedger
        .filter((r) => (r.kind === 'in' ? !r.payment.voidedAt : !r.expense.voidedAt))
        .map((r) => ({
          timestamp: r.timestamp,
          kind: r.kind,
          description: r.description,
          categoryLabel: r.categoryLabel,
          detailLabel: r.sublabel,
          amountMAD: Number(r.amountMAD || 0),
          notes: r.kind === 'in' ? (r.payment.notes ?? '') : (r.expense.note ?? ''),
        })),
    });
    void logExportEventInD1('excel_export', {
      startDate: safeStart,
      endDate: safeEnd,
      scope: effectiveScope,
      payments: activePayments.length,
      expenses: activeExpenses.length,
    });
    toast.success(t.reports.excelExportedToast);
  };

  // Export semicolon-delimited UTF-8 BOM CSV for a specific report tab (Excel FR/MA ready)
  const exportCsvForTab = (tab: ReportTab) => {
    const rangeTag = `${safeStart}_${safeEnd}`;

    if (tab === 'closeouts') {
      if (sortedCloseouts.length === 0) {
        const hasLedger = unifiedLedger.length > 0;
        toast.warning(t.reports.emptyExportCloseouts, {
          description: t.reports.emptyExportHint,
          duration: 7000,
          action: hasLedger
            ? {
                label: t.reports.switchExportLedgerBtn,
                onClick: () => {
                  setActiveTab('ledger');
                  exportCsvForTab('ledger');
                },
              }
            : hasAnyPeriodData
              ? {
                  label: t.reports.switchExportExcelBtn,
                  onClick: () => handleExportExcel(),
                }
              : undefined,
        });
        return;
      }

      const headers = [
        t.reports.colDate,
        t.reports.colOpeningFloat,
        t.reports.colExpected,
        t.reports.colReal,
        t.reports.colVariance,
        t.reports.colNotes,
      ];
      const rows = sortedCloseouts.map((c) => [
        formatDateTime(c.closedAt, lang),
        Number(c.openingFloatMAD || 0),
        Number(c.expectedCashMAD || 0),
        Number(c.realCashMAD || 0),
        Number(c.realCashMAD || 0) - Number(c.expectedCashMAD || 0),
        c.voidedAt
          ? `[${isAr ? 'ملغى' : 'ANNULÉ'}: ${c.voidReason || ''}] ${c.note ?? ''}`.trim()
          : (c.note ?? ''),
      ]);
      downloadCsv(`akhlij-closeouts-${rangeTag}.csv`, headers, rows);
    } else if (tab === 'ledger') {
      if (unifiedLedger.length === 0) {
        toast.warning(t.reports.emptyExportLedger, {
          description: t.reports.emptyExportHint,
          duration: 7000,
          action: hasAnyPeriodData
            ? {
                label: t.reports.switchExportExcelBtn,
                onClick: () => handleExportExcel(),
              }
            : undefined,
        });
        return;
      }

      const headers = [
        t.reports.colDate,
        t.reports.colType,
        t.reports.colDescription,
        t.reports.colSportCategory,
        t.reports.colAmount,
        t.reports.colNotes,
      ];
      const rows = unifiedLedger.map((r) => {
        const voidedAt = r.kind === 'in' ? r.payment.voidedAt : r.expense.voidedAt;
        const voidReason = r.kind === 'in' ? r.payment.voidReason : r.expense.voidReason;
        const baseNote = r.kind === 'in' ? (r.payment.notes ?? r.sublabel) : (r.expense.note ?? '');
        return [
          formatDateTime(r.timestamp, lang),
          r.kind === 'in' ? t.reports.typeIn : t.reports.typeOut,
          r.description,
          r.categoryLabel,
          r.kind === 'in' ? Number(r.amountMAD || 0) : -Number(r.amountMAD || 0),
          voidedAt
            ? `[${isAr ? 'ملغى' : 'ANNULÉ'}: ${voidReason || ''}] ${baseNote}`.trim()
            : baseNote,
        ];
      });
      downloadCsv(`akhlij-ledger-${rangeTag}.csv`, headers, rows);
    } else {
      if (filteredCheckins.length === 0) {
        const hasLedger = unifiedLedger.length > 0;
        toast.warning(t.reports.emptyExportCheckins, {
          description: t.reports.emptyExportHint,
          duration: 7000,
          action: hasLedger
            ? {
                label: t.reports.switchExportLedgerBtn,
                onClick: () => {
                  setActiveTab('ledger');
                  exportCsvForTab('ledger');
                },
              }
            : hasAnyPeriodData
              ? {
                  label: t.reports.switchExportExcelBtn,
                  onClick: () => handleExportExcel(),
                }
              : undefined,
        });
        return;
      }

      const headers = [
        t.reports.colDate,
        t.common.memberCode,
        t.common.fullName,
        t.common.sport,
        t.common.category,
        t.checkin.loggedWithWarning,
      ];
      const rows = filteredCheckins.map((c) => [
        formatDateTime(c.checkedInAt, lang),
        c.memberCode,
        c.fullName,
        c.sportName,
        t.ageGroups[c.ageGroup],
        c.wasExpired ? t.common.yes : t.common.no,
      ]);
      downloadCsv(`akhlij-checkins-${rangeTag}.csv`, headers, rows);
    }
    void logExportEventInD1('csv_export', {
      tab,
      startDate: safeStart,
      endDate: safeEnd,
      scope: effectiveScope,
    });
    toast.success(t.reports.csvExportedToast);
  };

  const handleExportCsv = () => exportCsvForTab(activeTab);

  const handleExportJsonBackup = () => {
    const payload = buildBackupPayloadFromState({
      sportsPlans,
      members,
      payments,
      checkins,
      expenses,
      cashCloseouts,
      openingFloatMAD,
    });
    downloadJson(`salle-akhlij-backup-${todayISO()}.json`, payload);
    void logExportEventInD1('json_export', {
      members: members.length,
      payments: payments.length,
      expenses: expenses.length,
      closeouts: cashCloseouts.length,
    });
    toast.success(t.reports.jsonExportedToast);
  };

  const subTabs: Array<{ key: ReportTab; label: string; count: number }> = [
    { key: 'closeouts', label: t.reports.tabCloseouts, count: sortedCloseouts.length },
    { key: 'ledger', label: t.reports.tabLedger, count: unifiedLedger.length },
    { key: 'checkins', label: t.reports.tabCheckins, count: periodCheckins.length },
  ];

  const currencyLabel = t.common.currency;

  return (
    <div className="space-y-5">
      {/* Period Navigation, Month Stepper, Custom Popover & Export Bar */}
      <ReportsPeriodBar
        preset={preset}
        selectedYear={selectedYear}
        selectedMonth={selectedMonth}
        startDate={startDate}
        endDate={endDate}
        safeStart={safeStart}
        safeEnd={safeEnd}
        rangeSpanDays={rangeSpanDays}
        lang={lang}
        readOnly={readOnly}
        labels={{
          today: isAr ? 'اليوم' : 'Aujourd’hui',
          yesterday: isAr ? 'أمس' : 'Hier',
          last7Days: isAr ? 'آخر 7 أيام' : '7 derniers jours',
          thisMonth: isAr ? 'هذا الشهر' : 'Ce mois',
          all: isAr ? 'عرض الكل' : 'Tout voir',
          custom: isAr ? 'فترة مخصصة' : 'Personnalisée',
          fromDate: t.reports.fromDate,
          toDate: t.reports.toDate,
          apply: isAr ? 'تطبيق' : 'Appliquer',
          readOnly: isAr ? 'قراءة فقط' : 'Lecture seule',
          exportJson: t.reports.exportJsonBtn,
          exportCsv: t.reports.exportCsvBtn,
          exportExcel: t.reports.exportExcelBtn,
        }}
        onSelectPreset={handleSelectPreset}
        onSelectMonth={handleSelectMonth}
        onApplyCustomRange={handleApplyCustomRange}
        onExportJson={handleExportJsonBackup}
        onExportCsv={handleExportCsv}
        onExportExcel={handleExportExcel}
      >
        {/* OWNER_KEY-only Data Scope Filter & Safe Demo Purge */}
        {isOwner && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-[var(--border-line)]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[var(--text-muted)]">
                {isAr ? 'نطاق البيانات:' : 'Portée :'}
              </span>
              <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface-2)] p-1">
                {([
                  { key: 'all', label: isAr ? 'الكل' : 'Tout' },
                  { key: 'real', label: isAr ? 'حقيقية فقط' : 'Réelles' },
                  { key: 'demo', label: isAr ? 'تدريبية (TEST)' : 'Test / Démo' },
                ] as Array<{ key: DataScopeFilter; label: string }>).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setDataScope(opt.key)}
                    className={cn(
                      'rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap',
                      dataScope === opt.key
                        ? opt.key === 'demo'
                          ? 'bg-[var(--accent-amber)] text-black'
                          : 'bg-[var(--accent-volt)] text-[var(--accent-volt-ink)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPurgeOpen(true)}
              className="h-9 rounded-xl border-[var(--accent-amber-border)] text-[var(--accent-amber)] hover:bg-[var(--accent-amber-soft)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>
                {isAr
                  ? `مسح بيانات التجربة (${demoCounts?.total ?? 0})`
                  : `Purger test (${demoCounts?.total ?? 0})`}
              </span>
            </Button>
          </div>
        )}
      </ReportsPeriodBar>

      {/* KPI Bento Row (4 Clean Cards with deltas, sparklines & hover-lift) */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4"
      >
        {/* 1. Total Revenue */}
        <Card className="relative overflow-hidden p-4 pb-8 sm:p-5 sm:pb-11 flex flex-col justify-between min-h-[132px] sm:min-h-[158px] border-t-2 border-t-[var(--accent-volt)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--accent-volt-border)]">
          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-[var(--text-secondary)]">{t.reports.kpiRevenue}</span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-volt-soft)] text-[var(--accent-volt)]">
              <TrendingUp className="h-4.5 w-4.5" />
            </span>
          </div>
          <div className="relative z-10 my-2 flex flex-wrap items-baseline gap-2">
            <div className="flex items-baseline gap-1.5">
              <AnimatedNumber
                value={totalRevenue}
                className="text-3xl sm:text-[34px] font-extrabold tracking-tight text-[var(--accent-volt)]"
              />
              <span className="text-xs font-bold text-[var(--text-muted)]">{currencyLabel}</span>
            </div>
            {deltaStats && <DeltaPill delta={deltaStats.revenue} isAr={isAr} />}
          </div>
          <p className="relative z-10 font-num tabular-nums text-xs text-[var(--text-muted)] font-semibold">
            {t.reports.kpiRevenueCount.replace('{n}', String(activePayments.length))}
            {periodPayments.length > activePayments.length
              ? ` · ${periodPayments.length - activePayments.length} ${isAr ? 'ملغى' : 'annulé'}`
              : ''}
          </p>
          {/* Soft bottom sparkline */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 sm:h-11 opacity-75" dir="ltr" aria-hidden="true">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sparklineData} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="kpi-rev-spark" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent-primary)" stopOpacity={0.34} />
                    <stop offset="100%" stopColor="var(--accent-primary)" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="key" hide reversed={false} />
                <YAxis hide domain={[0, 'auto']} />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="var(--accent-primary)"
                  strokeWidth={1.75}
                  fill="url(#kpi-rev-spark)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* 2. Total Expenses */}
        <Card className="relative overflow-hidden p-4 pb-8 sm:p-5 sm:pb-11 flex flex-col justify-between min-h-[132px] sm:min-h-[158px] border-t-2 border-t-[var(--accent-rose)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--accent-rose-border)]">
          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-[var(--text-secondary)]">{t.reports.kpiExpenses}</span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]">
              <TrendingDown className="h-4.5 w-4.5" />
            </span>
          </div>
          <div className="relative z-10 my-2 flex flex-wrap items-baseline gap-2">
            <div className="flex items-baseline gap-1.5">
              <AnimatedNumber
                value={totalExpenses}
                className="text-3xl sm:text-[34px] font-extrabold tracking-tight text-[var(--accent-rose)]"
              />
              <span className="text-xs font-bold text-[var(--text-muted)]">{currencyLabel}</span>
            </div>
            {deltaStats && <DeltaPill delta={deltaStats.expenses} invertPolarity isAr={isAr} />}
          </div>
          <p className="relative z-10 font-num tabular-nums text-xs text-[var(--text-muted)] font-semibold">
            {t.reports.kpiExpensesCount.replace('{n}', String(activeExpenses.length))}
            {periodExpenses.length > activeExpenses.length
              ? ` · ${periodExpenses.length - activeExpenses.length} ${isAr ? 'ملغى' : 'annulé'}`
              : ''}
          </p>
          {/* Soft bottom sparkline */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 sm:h-11 opacity-75" dir="ltr" aria-hidden="true">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sparklineData} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="kpi-exp-spark" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#FB7185" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="#FB7185" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="key" hide reversed={false} />
                <YAxis hide domain={[0, 'auto']} />
                <Area
                  type="monotone"
                  dataKey="expenses"
                  stroke="#FB7185"
                  strokeWidth={1.75}
                  fill="url(#kpi-exp-spark)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* 3. Net Cash (Hero Athletic Command Card — Primary lime halo anchored here) */}
        <div className="relative overflow-hidden rounded-2xl border border-[var(--accent-volt-border)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-[var(--shadow-panel)] flex flex-col justify-between min-h-[126px] sm:min-h-[158px] transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--accent-volt)]">
          <div
            className="pointer-events-none absolute -top-10 -end-10 h-36 w-36 rounded-full"
            style={{
              background:
                netCash >= 0
                  ? 'radial-gradient(circle, var(--accent-primary-glow) 0%, transparent 70%)'
                  : 'radial-gradient(circle, rgba(251,113,133,0.24) 0%, rgba(251,113,133,0) 70%)',
            }}
            aria-hidden="true"
          />
          <div className="relative flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-[var(--text-primary)]">{t.reports.kpiNetCash}</span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-volt)] text-[var(--accent-volt-ink)]">
              <Wallet className="h-4.5 w-4.5" />
            </span>
          </div>
          <div className="relative my-2 flex flex-wrap items-baseline gap-2">
            <div className="flex items-baseline gap-1.5">
              <AnimatedNumber
                value={netCash}
                format={(n) => `${n < 0 ? '−' : ''}${Math.abs(Math.round(n)).toLocaleString('en-US')}`}
                className={cn(
                  'text-3xl sm:text-[34px] font-extrabold tracking-tight',
                  netCash >= 0 ? 'text-[var(--text-primary)]' : 'text-[var(--accent-rose)]'
                )}
              />
              <span className="text-xs font-bold text-[var(--text-muted)]">{currencyLabel}</span>
            </div>
            {deltaStats && <DeltaPill delta={deltaStats.netCash} isAr={isAr} />}
          </div>
          <p className="relative text-xs font-medium text-[var(--text-muted)]">
            {t.reports.kpiNetSubtitle}
          </p>
        </div>

        {/* 4. Cumulative Cash Variance */}
        <Card className="p-4 sm:p-5 flex flex-col justify-between min-h-[126px] sm:min-h-[158px] transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--border-strong)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-[var(--text-secondary)]">{t.reports.kpiVariance}</span>
            <span
              className={cn(
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                activeCloseouts.length === 0
                  ? 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
                  : varianceState === 'balanced'
                    ? 'bg-[var(--accent-volt-soft)] text-[var(--accent-volt)]'
                    : varianceState === 'shortage'
                      ? 'bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]'
                      : 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
              )}
            >
              {activeCloseouts.length === 0 ? (
                <Clock className="h-4.5 w-4.5" />
              ) : varianceState === 'balanced' ? (
                <CheckCircle2 className="h-4.5 w-4.5" />
              ) : (
                <Scale className="h-4.5 w-4.5" />
              )}
            </span>
          </div>
          <div className="my-2 flex flex-wrap items-baseline gap-2">
            <div className="flex items-baseline gap-1.5">
              <AnimatedNumber
                value={cumulativeVariance}
                format={(n) => {
                  const rounded = Math.round(n);
                  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${Math.abs(rounded).toLocaleString('en-US')}`;
                }}
                className={cn(
                  'text-3xl sm:text-[34px] font-extrabold tracking-tight',
                  activeCloseouts.length === 0
                    ? 'text-[var(--text-muted)]'
                    : varianceState === 'balanced'
                      ? 'text-[var(--accent-volt)]'
                      : varianceState === 'shortage'
                        ? 'text-[var(--accent-rose)]'
                        : 'text-[var(--accent-amber)]'
                )}
              />
              <span className="text-xs font-bold text-[var(--text-muted)]">{currencyLabel}</span>
            </div>
            {activeCloseouts.length === 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] px-2 py-0.5 text-[10px] font-extrabold text-[var(--accent-amber)] whitespace-nowrap">
                <Clock className="h-3 w-3 shrink-0" />
                <span>{isAr ? 'لم يُغلق الصندوق بعد' : 'Clôture non effectuée'}</span>
              </span>
            )}
          </div>
          <p className="font-num tabular-nums text-xs font-semibold text-[var(--text-muted)]">
            {t.reports.kpiCloseoutsCount.replace('{n}', String(activeCloseouts.length))}
            {periodCloseouts.length > activeCloseouts.length
              ? ` · ${periodCloseouts.length - activeCloseouts.length} ${isAr ? 'ملغى' : 'annulé'}`
              : ''}
          </p>
        </Card>
      </motion.div>

      {/* Light Gamification Strip: Monthly Collected Cash Goal & Closeout Streak */}
      <ReportsGamificationStrip
        gymId={gymId}
        scope={effectiveScope}
        monthLabel={goalMonth.label}
        collectedCashMAD={goalMonth.collectedCashMAD}
        closeoutStreakDays={closeoutStreak.days}
        closedToday={closeoutStreak.closedToday}
        lang={lang}
        currencyLabel={currencyLabel}
      />

      {/* Active vs. Expiring / Expired Members Summary Strip */}
      <Card className="p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-line)] text-[var(--accent-cyan)]">
              <Users className="h-4.5 w-4.5" />
            </span>
            <div>
              <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
                {lang === 'ar' ? 'وضعية المنخرطين' : 'État des adhérents'}
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                {lang === 'ar'
                  ? `إجمالي المسجلين: ${memberStats.total}`
                  : `Total enregistrés : ${memberStats.total}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] px-3 py-1.5 text-xs font-extrabold text-[var(--accent-volt)]">
              <UserCheck className="h-3.5 w-3.5 shrink-0" />
              <span>{t.status.active}</span>
              <span className="font-num tabular-nums text-sm">{memberStats.active}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] px-3 py-1.5 text-xs font-extrabold text-[var(--accent-amber)]">
              <Clock className="h-3.5 w-3.5 shrink-0" />
              <span>{t.status.expiring}</span>
              <span className="font-num tabular-nums text-sm">{memberStats.expiring}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] px-3 py-1.5 text-xs font-extrabold text-[var(--accent-rose)]">
              <UserX className="h-3.5 w-3.5 shrink-0" />
              <span>{t.status.expired}</span>
              <span className="font-num tabular-nums text-sm">{memberStats.expired}</span>
            </span>
            {/* Compact Collection Ratio indicator (Paid vs Remaining Balance) */}
            <div
              className="flex flex-col gap-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-3 py-1.5 w-full sm:w-auto sm:min-w-[168px]"
              title={isAr ? 'نسبة تحصيل الاشتراكات الجارية (دون خلطها بسيولة الصندوق)' : 'Taux de recouvrement des abonnements en cours'}
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                <span className="text-[var(--text-secondary)]">
                  {isAr ? 'نسبة التحصيل' : 'Recouvrement'}
                </span>
                <span
                  className={cn(
                    'font-num tabular-nums font-extrabold',
                    collectionRatio.remainingMAD > 0
                      ? 'text-[var(--accent-amber)]'
                      : 'text-[var(--accent-volt)]'
                  )}
                >
                  {collectionRatio.ratioPct}%
                </span>
              </div>
              <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-input)]">
                <div
                  style={{ width: `${collectionRatio.ratioPct}%` }}
                  className="h-full bg-[var(--accent-volt)] transition-all duration-300"
                />
                {collectionRatio.remainingMAD > 0 && (
                  <div
                    style={{ width: `${Math.max(0, 100 - collectionRatio.ratioPct)}%` }}
                    className="h-full bg-[var(--accent-amber)] transition-all duration-300"
                  />
                )}
              </div>
              <div className="flex items-center justify-between gap-2 font-num tabular-nums text-[10px] font-bold">
                <span className="text-[var(--accent-volt)]">
                  {isAr ? 'المدفوع' : 'Payé'}: {formatMAD(collectionRatio.collectedMAD)}
                </span>
                <span className={collectionRatio.remainingMAD > 0 ? 'text-[var(--accent-amber)]' : 'text-[var(--text-muted)]'}>
                  {isAr ? 'الباقي' : 'Reste'}: {formatMAD(collectionRatio.remainingMAD)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Proportional Status Bar */}
        {memberStats.total > 0 && (
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-input)] border border-[var(--border-line)]">
            {memberStats.activePct > 0 && (
              <div
                style={{ width: `${memberStats.activePct}%` }}
                className="h-full bg-[var(--accent-volt)] transition-all duration-300"
                title={`${t.status.active}: ${memberStats.activePct}%`}
              />
            )}
            {memberStats.expiringPct > 0 && (
              <div
                style={{ width: `${memberStats.expiringPct}%` }}
                className="h-full bg-[var(--accent-amber)] transition-all duration-300"
                title={`${t.status.expiring}: ${memberStats.expiringPct}%`}
              />
            )}
            {memberStats.expiredPct > 0 && (
              <div
                style={{ width: `${memberStats.expiredPct}%` }}
                className="h-full bg-[var(--accent-rose)] transition-all duration-300"
                title={`${t.status.expired}: ${memberStats.expiredPct}%`}
              />
            )}
          </div>
        )}
      </Card>

      {/* Revenue vs Expenses Responsive Bar Chart */}
      <Card className="overflow-hidden">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-[var(--accent-volt)]" />
              <span>{t.reports.chartTitle}</span>
            </CardTitle>
            <CardDescription>
              {isMonthlyChart ? t.reports.chartSubtitleMonthly : t.reports.chartSubtitleDaily}
            </CardDescription>
          </div>
          <span className="font-num tabular-nums inline-flex items-center gap-2 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-line)] px-3.5 py-1 text-xs font-bold text-[var(--text-secondary)] w-fit">
            <span>{formatDisplayDate(safeStart, lang)}</span>
            <span aria-hidden="true">{isAr ? '←' : '→'}</span>
            <span>{formatDisplayDate(safeEnd, lang)}</span>
          </span>
        </CardHeader>
        <CardContent className="pt-2">
          {!hasChartActivity ? (
            <div className="flex flex-col items-center justify-center py-12 text-center gap-2 text-[var(--text-muted)]">
              <BarChart3 className="h-9 w-9 opacity-40" />
              <p className="text-sm font-semibold">{t.reports.chartEmpty}</p>
            </div>
          ) : (
            <div className="h-[260px] w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 10, right: 10, left: -10, bottom: 2 }}
                  barGap={4}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--chart-grid)" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: 'var(--chart-tick)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: 'var(--chart-tick)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value: unknown, name: unknown) => [
                      formatMAD(Number(value)),
                      name === 'revenue' ? t.reports.chartRevenue : t.reports.chartExpenses,
                    ]}
                    contentStyle={{
                      backgroundColor: 'var(--tooltip-bg)',
                      border: '1px solid var(--tooltip-border)',
                      color: 'var(--tooltip-text)',
                      borderRadius: '12px',
                      fontSize: '13px',
                      boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
                    }}
                    labelStyle={{ color: 'var(--tooltip-text)', fontWeight: 700 }}
                  />
                  <Legend
                    formatter={(value) => (
                      <span style={{ color: 'var(--text-secondary)', fontWeight: 700 }}>
                        {value === 'revenue' ? t.reports.chartRevenue : t.reports.chartExpenses}
                      </span>
                    )}
                    wrapperStyle={{ fontSize: '13px', paddingTop: '8px' }}
                  />
                  <Bar
                    dataKey="revenue"
                    fill="#A3E635"
                    radius={[5, 5, 2, 2]}
                    maxBarSize={28}
                  />
                  <Bar
                    dataKey="expenses"
                    fill="#FB7185"
                    radius={[5, 5, 2, 2]}
                    maxBarSize={28}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 3 Audit Sub-Tabs */}
      <div className="space-y-3.5">
        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-line)] p-1 w-full sm:w-fit">
          {subTabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={cn(
                  'relative min-h-[42px] inline-flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer',
                  active
                    ? 'text-[var(--accent-volt-ink)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                )}
              >
                {active && (
                  <motion.span
                    layoutId="reports-subtab-pill"
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute inset-0 rounded-lg bg-[var(--accent-volt)]"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
                <span
                  className={cn(
                    'relative z-10 font-num tabular-nums text-xs',
                    active ? 'text-[var(--accent-volt-ink)]/80' : 'text-[var(--text-muted)]'
                  )}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Tab 1: Cash Closeouts Table */}
        {activeTab === 'closeouts' && (
          <Card className="overflow-hidden">
            {sortedCloseouts.length === 0 ? (
              <div className="py-14 px-6 text-center space-y-3">
                <Scale className="h-9 w-9 text-[var(--text-muted)] opacity-40 mx-auto" />
                <p className="text-base font-bold text-[var(--text-secondary)]">
                  {t.reports.emptyCloseouts}
                </p>
                {hasAnyPeriodData && (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    {unifiedLedger.length > 0 && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setActiveTab('ledger');
                          exportCsvForTab('ledger');
                        }}
                      >
                        <Download className="h-4 w-4" />
                        <span>{t.reports.switchExportLedgerBtn}</span>
                      </Button>
                    )}
                    <Button size="sm" onClick={handleExportExcel}>
                      <FileSpreadsheet className="h-4 w-4" />
                      <span>{t.reports.switchExportExcelBtn}</span>
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[15px]">
                  <thead className="bg-[var(--bg-surface-2)] border-b border-[var(--border-line)] text-xs uppercase tracking-wide text-[var(--text-muted)]">
                    <tr>
                      <th className="py-3.5 px-4 text-start font-bold">{t.reports.colDate}</th>
                      <th className="py-3.5 px-4 text-end font-bold">{t.reports.colOpeningFloat}</th>
                      <th className="py-3.5 px-4 text-end font-bold">{t.reports.colExpected}</th>
                      <th className="py-3.5 px-4 text-end font-bold">{t.reports.colReal}</th>
                      <th className="py-3.5 px-4 text-center font-bold">{t.reports.colVariance}</th>
                      <th className="py-3.5 px-4 text-start font-bold">{t.reports.colNotes}</th>
                      {isOwner && (
                        <th className="py-3.5 px-4 text-end font-bold">{t.common.actions}</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-line)]">
                    {sortedCloseouts.map((c) => {
                      const isVoided = Boolean(c.voidedAt);
                      const variance =
                        Number(c.realCashMAD || 0) - Number(c.expectedCashMAD || 0);
                      const pillClass = isVoided
                        ? 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-line)]'
                        : variance === 0
                          ? 'bg-[var(--accent-volt-soft)] text-[var(--accent-volt)] border-[var(--accent-volt-border)]'
                          : variance < -20
                            ? 'bg-[var(--accent-rose-soft)] text-[var(--accent-rose)] border-[var(--accent-rose-border)]'
                            : 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] border-[var(--accent-amber-border)]';
                      const dotClass = isVoided
                        ? 'bg-[var(--text-muted)]'
                        : variance === 0
                          ? 'bg-[var(--accent-volt)]'
                          : variance < -20
                            ? 'bg-[var(--accent-rose)]'
                            : 'bg-[var(--accent-amber)]';
                      return (
                        <tr
                          key={c.id ?? c.closedAt}
                          className={cn(
                            'hover:bg-[var(--bg-surface-hover)]/75 transition-colors',
                            isVoided && 'opacity-60'
                          )}
                        >
                          <td className="py-3.5 px-4 font-num tabular-nums text-sm font-bold text-[var(--text-primary)] whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <span className={cn(isVoided && 'line-through')}>
                                {formatDateTime(c.closedAt, lang)}
                              </span>
                              {c.isDemo && (
                                <span className="rounded bg-[var(--accent-amber-soft)] border border-[var(--accent-amber-border)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-amber)]">
                                  TEST
                                </span>
                              )}
                              {isVoided && (
                                <span className="rounded bg-[var(--accent-rose-soft)] border border-[var(--accent-rose-border)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-rose)]">
                                  {isAr ? 'ملغى' : 'Annulé'}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className={cn('py-3.5 px-4 font-num tabular-nums text-sm text-[var(--text-secondary)] text-end whitespace-nowrap', isVoided && 'line-through')}>
                            {formatMAD(c.openingFloatMAD)}
                          </td>
                          <td className={cn('py-3.5 px-4 font-num tabular-nums text-sm font-bold text-[var(--text-secondary)] text-end whitespace-nowrap', isVoided && 'line-through')}>
                            {formatMAD(c.expectedCashMAD)}
                          </td>
                          <td className={cn('py-3.5 px-4 font-num tabular-nums text-sm font-extrabold text-[var(--text-primary)] text-end whitespace-nowrap', isVoided && 'line-through')}>
                            {formatMAD(c.realCashMAD)}
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 font-num tabular-nums text-xs font-extrabold',
                                pillClass,
                                isVoided && 'line-through'
                              )}
                            >
                              <span
                                className={cn('h-2 w-2 rounded-full shrink-0', dotClass)}
                                aria-hidden="true"
                              />
                              <span>
                                {variance > 0 ? '+' : variance < 0 ? '−' : ''}
                                {formatMAD(Math.abs(variance))}
                              </span>
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-sm text-[var(--text-muted)] max-w-[260px]">
                            <p className="truncate">{c.note || '—'}</p>
                            {isVoided && c.voidReason && (
                              <p className="text-[11px] font-semibold text-[var(--accent-rose)] truncate">
                                {c.voidReason} ({c.voidedByRole || 'owner'})
                              </p>
                            )}
                          </td>
                          {isOwner && (
                            <td className="py-3.5 px-4 text-end whitespace-nowrap">
                              {!isVoided ? (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-8 px-2.5 text-xs font-bold rounded-lg border-[var(--accent-rose-border)] text-[var(--accent-rose)] hover:bg-[var(--accent-rose-soft)]"
                                  onClick={() =>
                                    setVoidTarget({
                                      entityType: 'closeout',
                                      id: c.cloudId || `closeout-${c.id}`,
                                      label: `${c.date} — ${formatMAD(c.realCashMAD)}`,
                                    })
                                  }
                                >
                                  <Ban className="h-3.5 w-3.5" />
                                  <span>{isAr ? 'إلغاء' : 'Annuler'}</span>
                                </Button>
                              ) : (
                                <span className="text-xs text-[var(--text-muted)]">—</span>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        )}

        {/* Tab 2: Unified Payments & Expenses Ledger */}
        {activeTab === 'ledger' && (
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] px-4 py-2.5">
              <span className="text-xs font-bold text-[var(--text-muted)]">
                {isAr ? 'فصل المصاريف، رواتب الطاقم، وسحب المالك' : 'Ventilation charges, salaires et retraits'}
              </span>
              <Button variant="outline" size="sm" onClick={() => setExpenseReportOpen(true)} className="h-8 rounded-lg text-xs">
                <Printer className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                <span>{isAr ? 'طباعة تقرير A4' : 'Imprimer A4'}</span>
              </Button>
            </div>
            {unifiedLedger.length === 0 ? (
              <div className="py-14 px-6 text-center space-y-2">
                <Wallet className="h-9 w-9 text-[var(--text-muted)] opacity-40 mx-auto" />
                <p className="text-base font-bold text-[var(--text-secondary)]">
                  {t.reports.emptyLedger}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[15px]">
                  <thead className="bg-[var(--bg-surface-2)] border-b border-[var(--border-line)] text-xs uppercase tracking-wide text-[var(--text-muted)]">
                    <tr>
                      <th className="py-3.5 px-4 text-start font-bold">{t.reports.colDate}</th>
                      <th className="py-3.5 px-4 text-start font-bold">{t.reports.colType}</th>
                      <th className="py-3.5 px-4 text-start font-bold">{t.reports.colDescription}</th>
                      <th className="py-3.5 px-4 text-start font-bold">{t.reports.colSportCategory}</th>
                      <th className="py-3.5 px-4 text-end font-bold">{t.reports.colAmount}</th>
                      <th className="py-3.5 px-4 text-end font-bold">{t.common.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-line)]">
                    {unifiedLedger.map((row) => {
                      const isDemo = row.kind === 'in' ? Boolean(row.payment.isDemo) : Boolean(row.expense.isDemo);
                      const voidedAt = row.kind === 'in' ? row.payment.voidedAt : row.expense.voidedAt;
                      const voidReason = row.kind === 'in' ? row.payment.voidReason : row.expense.voidReason;
                      const voidedByRole = row.kind === 'in' ? row.payment.voidedByRole : row.expense.voidedByRole;
                      const isVoided = Boolean(voidedAt);
                      return (
                        <tr
                          key={row.id}
                          className={cn(
                            'hover:bg-[var(--bg-surface-hover)]/75 transition-colors',
                            isVoided && 'opacity-60'
                          )}
                        >
                          <td className="py-3.5 px-4 font-num tabular-nums text-xs text-[var(--text-muted)] whitespace-nowrap">
                            {formatDateTime(row.timestamp, lang)}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold',
                                isVoided
                                  ? 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-line)]'
                                  : row.kind === 'in'
                                    ? 'bg-[var(--accent-volt-soft)] text-[var(--accent-volt)] border-[var(--accent-volt-border)]'
                                    : 'bg-[var(--accent-rose-soft)] text-[var(--accent-rose)] border-[var(--accent-rose-border)]'
                              )}
                            >
                              {row.kind === 'in' ? (
                                <ArrowDownLeft className="h-3.5 w-3.5" />
                              ) : (
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              )}
                              <span>{row.kind === 'in' ? t.reports.typeIn : t.reports.typeOut}</span>
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className={cn('text-[15px] font-extrabold text-[var(--text-primary)] truncate max-w-[230px]', isVoided && 'line-through')}>
                                {row.description}
                              </p>
                              {isDemo && (
                                <span className="rounded bg-[var(--accent-amber-soft)] border border-[var(--accent-amber-border)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-amber)]">
                                  TEST
                                </span>
                              )}
                              {isVoided && (
                                <span className="rounded bg-[var(--accent-rose-soft)] border border-[var(--accent-rose-border)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-rose)]">
                                  {isAr ? 'ملغى' : 'Annulé'}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[var(--text-muted)] font-num tabular-nums">
                              {row.sublabel}
                            </p>
                            {isVoided && voidReason && (
                              <p className="text-[11px] font-semibold text-[var(--accent-rose)]">
                                {voidReason} ({voidedByRole || 'owner'})
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {row.kind === 'in' ? (
                              <SportBadge
                                label={row.categoryLabel}
                                colorBadge={row.colorBadge ?? 'emerald'}
                              />
                            ) : (
                              <div className="inline-flex flex-wrap items-center gap-1.5">
                                <span className="inline-flex items-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-2.5 py-0.5 text-xs font-bold text-[var(--text-secondary)]">
                                  {row.categoryLabel}
                                </span>
                                {(() => {
                                  const meta = getExpenseBucketMeta(classifyExpenseBucket(row.expense), lang);
                                  return (
                                    <span
                                      className={cn(
                                        'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap',
                                        meta.badgeClass
                                      )}
                                    >
                                      <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', meta.dotClass)} aria-hidden="true" />
                                      <span>{meta.shortLabel}</span>
                                    </span>
                                  );
                                })()}
                              </div>
                            )}
                          </td>
                          <td
                            className={cn(
                              'py-3.5 px-4 font-num tabular-nums text-base font-extrabold text-end whitespace-nowrap',
                              isVoided
                                ? 'text-[var(--text-muted)] line-through'
                                : row.kind === 'in'
                                  ? 'text-[var(--accent-volt)]'
                                  : 'text-[var(--accent-rose)]'
                            )}
                          >
                            {row.kind === 'in' ? '+' : '−'}
                            {formatMAD(row.amountMAD)}
                          </td>
                          <td className="py-3.5 px-4 text-end whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {row.kind === 'in' && row.member && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-9 px-3 text-xs font-bold rounded-xl"
                                  onClick={() => onPrintReceipt(row.payment, row.member!)}
                                  title={isAr ? 'إرسال الوصل' : 'Envoyer le reçu'}
                                  aria-label={isAr ? 'إرسال الوصل' : 'Envoyer le reçu'}
                                >
                                  <Receipt className="h-3.5 w-3.5" />
                                  <span>{t.payments.receiptBtn}</span>
                                </Button>
                              )}
                              {isOwner && !isVoided && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-9 px-2.5 text-xs font-bold rounded-xl border-[var(--accent-rose-border)] text-[var(--accent-rose)] hover:bg-[var(--accent-rose-soft)]"
                                  onClick={() =>
                                    setVoidTarget({
                                      entityType: row.kind === 'in' ? 'payment' : 'expense',
                                      id:
                                        row.kind === 'in'
                                          ? row.payment.cloudId || `payment-${row.payment.id}`
                                          : row.expense.cloudId || `expense-${row.expense.id}`,
                                      label: `${row.description} — ${formatMAD(row.amountMAD)}`,
                                    })
                                  }
                                >
                                  <Ban className="h-3.5 w-3.5" />
                                  <span>{isAr ? 'إلغاء' : 'Annuler'}</span>
                                </Button>
                              )}
                              {!(row.kind === 'in' && row.member) && !(isOwner && !isVoided) && (
                                <span className="text-sm text-[var(--text-muted)]">—</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        )}

        {/* Tab 3: Check-In History */}
        {activeTab === 'checkins' && (
          <Card className="overflow-hidden">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border-line)] pb-4">
              <div className="flex items-center gap-2.5">
                <CardTitle className="text-base">{t.reports.totalVisits}</CardTitle>
                <span className="font-num tabular-nums rounded-full bg-[var(--accent-volt)] px-3 py-0.5 text-xs font-extrabold text-[var(--accent-volt-ink)]">
                  {periodCheckins.length}
                </span>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <Input
                  value={checkinQuery}
                  onChange={(e) => setCheckinQuery(e.target.value)}
                  placeholder={t.reports.searchCheckinsPlaceholder}
                  className="h-10 ps-9 text-sm rounded-xl"
                />
              </div>
            </CardHeader>

            <CardContent className="p-0">
              {filteredCheckins.length === 0 ? (
                <div className="py-14 px-6 text-center space-y-2">
                  <UserCheck className="h-9 w-9 text-[var(--text-muted)] opacity-40 mx-auto" />
                  <p className="text-base font-bold text-[var(--text-secondary)]">
                    {t.reports.emptyCheckins}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-[15px]">
                    <thead className="bg-[var(--bg-surface-2)] border-b border-[var(--border-line)] text-xs uppercase tracking-wide text-[var(--text-muted)]">
                      <tr>
                        <th className="py-3.5 px-4 text-start font-bold">{t.reports.colDate}</th>
                        <th className="py-3.5 px-4 text-start font-bold">{t.common.memberCode}</th>
                        <th className="py-3.5 px-4 text-start font-bold">{t.common.fullName}</th>
                        <th className="py-3.5 px-4 text-start font-bold">{t.common.sport}</th>
                        <th className="py-3.5 px-4 text-center font-bold">{t.common.category}</th>
                        <th className="py-3.5 px-4 text-end font-bold">{t.status.active}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-line)]">
                      {filteredCheckins.map((c) => (
                        <tr
                          key={c.id ?? `${c.memberId}-${c.checkedInAt}`}
                          className="hover:bg-[var(--bg-surface-hover)]/75 transition-colors"
                        >
                          <td className="py-3.5 px-4 font-num tabular-nums text-sm text-[var(--text-secondary)] whitespace-nowrap">
                            {formatDateTime(c.checkedInAt, lang)}
                          </td>
                          <td className="py-3.5 px-4 font-num tabular-nums text-xs font-bold text-[var(--text-muted)] whitespace-nowrap">
                            {c.memberCode}
                          </td>
                          <td className="py-3.5 px-4 text-[15px] font-extrabold text-[var(--text-primary)] whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <span>{c.fullName}</span>
                              {c.isDemo && (
                                <span className="rounded bg-[var(--accent-amber-soft)] border border-[var(--accent-amber-border)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-amber)]">
                                  TEST
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-sm text-[var(--text-secondary)] whitespace-nowrap">
                            {c.sportName}
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <AgeBadge ageGroup={c.ageGroup} t={t} />
                          </td>
                          <td className="py-3.5 px-4 text-end whitespace-nowrap">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-bold',
                                c.wasExpired
                                  ? 'bg-[var(--accent-rose-soft)] text-[var(--accent-rose)] border-[var(--accent-rose-border)]'
                                  : 'bg-[var(--accent-volt-soft)] text-[var(--accent-volt)] border-[var(--accent-volt-border)]'
                              )}
                            >
                              <span
                                className={cn(
                                  'h-2 w-2 rounded-full',
                                  c.wasExpired
                                    ? 'bg-[var(--accent-rose)]'
                                    : 'bg-[var(--accent-volt)]'
                                )}
                                aria-hidden="true"
                              />
                              <span>
                                {c.wasExpired ? t.checkin.loggedWithWarning : t.status.active}
                              </span>
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      <VoidRecordDialog
        target={voidTarget}
        lang={lang}
        onOpenChange={(open) => !open && setVoidTarget(null)}
        onVoided={async () => {
          if (onDataChanged) await onDataChanged();
        }}
      />

      <ExpenseReportA4Modal
        open={expenseReportOpen}
        onOpenChange={setExpenseReportOpen}
        payments={periodPayments}
        expenses={periodExpenses}
        periodLabel={`${formatDisplayDate(safeStart, lang)} ${isAr ? '←' : '→'} ${formatDisplayDate(safeEnd, lang)}`}
        lang={lang}
        t={t}
      />

      {isOwner && demoCounts && (
        <PurgeDemoDialog
          open={purgeOpen}
          onOpenChange={setPurgeOpen}
          demoCounts={demoCounts}
          lang={lang}
          onPurged={async () => {
            if (onDataChanged) await onDataChanged();
          }}
        />
      )}
    </div>
  );
};
