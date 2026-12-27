import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { motion } from 'framer-motion';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  Cloud,
  CloudDownload,
  Database,
  Download,
  FileSpreadsheet,
  Receipt,
  Scale,
  Search,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Wallet,
} from 'lucide-react';
import {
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
  CloudSyncSnapshot,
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
import { createFullBackupPayload, db } from '@/lib/db';
import { downloadCsv, downloadJson, cn } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AnimatedNumber } from '@/components/shared/AnimatedNumber';
import { AgeBadge, SportBadge } from '@/components/shared/StatusText';
import { CloudReportPanel } from '@/components/reports/CloudReportPanel';

type DatePreset =
  | 'today'
  | '7days'
  | 'thisMonth'
  | 'lastMonth'
  | 'thisYear'
  | 'all'
  | 'custom';

type ReportTab = 'closeouts' | 'ledger' | 'checkins';

interface HistoryReportsViewProps {
  members: MemberWithSummary[];
  sportsPlans: SportPlan[];
  lang: Language;
  t: Translations;
  onPrintReceipt: (payment: Payment, member: MemberWithSummary) => void;
  cloudSnapshot?: CloudSyncSnapshot | null;
  cloudLoading?: boolean;
  hasOwnerPin?: boolean;
  onRefreshFromCloud?: (fromDate: string, toDate: string) => void;
  onAutoRefreshFromCloud?: (fromDate: string, toDate: string) => void;
}

function getPresetRange(preset: Exclude<DatePreset, 'custom'>): {
  start: string;
  end: string;
} {
  const now = new Date();
  const today = todayISO();
  switch (preset) {
    case 'today':
      return { start: today, end: today };
    case '7days':
      return { start: addDays(today, -6), end: today };
    case 'thisMonth': {
      const start = formatLocalDate(new Date(now.getFullYear(), now.getMonth(), 1));
      const end = formatLocalDate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
      return { start, end };
    }
    case 'lastMonth': {
      const start = formatLocalDate(new Date(now.getFullYear(), now.getMonth() - 1, 1));
      const end = formatLocalDate(new Date(now.getFullYear(), now.getMonth(), 0));
      return { start, end };
    }
    case 'thisYear': {
      const start = `${now.getFullYear()}-01-01`;
      const end = `${now.getFullYear()}-12-31`;
      return { start, end };
    }
    case 'all': {
      return { start: '2020-01-01', end: `${now.getFullYear() + 1}-12-31` };
    }
  }
}

function isoToLocalDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return formatLocalDate(d);
}

export const HistoryReportsView: React.FC<HistoryReportsViewProps> = ({
  members,
  sportsPlans,
  lang,
  t,
  onPrintReceipt,
  cloudSnapshot = null,
  cloudLoading = false,
  hasOwnerPin = false,
  onRefreshFromCloud,
  onAutoRefreshFromCloud,
}) => {
  const initialRange = getPresetRange('thisMonth');
  const [preset, setPreset] = useState<DatePreset>('thisMonth');
  const [startDate, setStartDate] = useState<string>(initialRange.start);
  const [endDate, setEndDate] = useState<string>(initialRange.end);
  const [activeTab, setActiveTab] = useState<ReportTab>('closeouts');
  const [checkinQuery, setCheckinQuery] = useState('');
  const [viewSource, setViewSource] = useState<'local' | 'cloud'>('local');
  const lastCloudTabRef = useRef<'local' | 'cloud'>('local');

  // Keep valid chronological range
  const safeStart = startDate <= endDate ? startDate : endDate;
  const safeEnd = startDate <= endDate ? endDate : startDate;

  // Auto-pull when opening Cloud (Live Mobile) tab, and every 60s while tab is visible
  useEffect(() => {
    const justOpenedCloud = viewSource === 'cloud' && lastCloudTabRef.current !== 'cloud';
    lastCloudTabRef.current = viewSource;

    if (viewSource !== 'cloud') return;

    if (justOpenedCloud) {
      if (hasOwnerPin && onAutoRefreshFromCloud) {
        onAutoRefreshFromCloud(safeStart, safeEnd);
      } else if (onRefreshFromCloud && !hasOwnerPin) {
        onRefreshFromCloud(safeStart, safeEnd);
      }
    }

    if (!hasOwnerPin || !onAutoRefreshFromCloud) return;

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        onAutoRefreshFromCloud(safeStart, safeEnd);
      }
    }, 60_000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [viewSource, hasOwnerPin, safeStart, safeEnd, onAutoRefreshFromCloud, onRefreshFromCloud]);

  // Widened UTC-buffered bounds for ISO timestamp indexes (guarantees zero midnight timezone loss)
  const isoQueryMin = useMemo(() => `${addDays(safeStart, -1)}T00:00:00.000Z`, [safeStart]);
  const isoQueryMax = useMemo(() => `${addDays(safeEnd, 1)}T23:59:59.999Z`, [safeEnd]);

  // Efficient live Dexie.js indexed range queries
  const periodPayments = useLiveQuery(
    async (): Promise<Payment[]> => {
      const rows = await db.payments
        .where('paidAt')
        .between(isoQueryMin, isoQueryMax, true, true)
        .toArray();
      return rows.filter((p) => {
        const localDay = isoToLocalDate(p.paidAt);
        return localDay >= safeStart && localDay <= safeEnd;
      });
    },
    [isoQueryMin, isoQueryMax, safeStart, safeEnd],
    []
  );

  const periodExpenses = useLiveQuery(
    async (): Promise<Expense[]> => {
      return db.expenses
        .where('date')
        .between(safeStart, safeEnd, true, true)
        .toArray();
    },
    [safeStart, safeEnd],
    []
  );

  const periodCloseouts = useLiveQuery(
    async (): Promise<CashCloseout[]> => {
      return db.cashCloseouts
        .where('date')
        .between(safeStart, safeEnd, true, true)
        .toArray();
    },
    [safeStart, safeEnd],
    []
  );

  const periodCheckins = useLiveQuery(
    async (): Promise<CheckIn[]> => {
      const rows = await db.checkins
        .where('checkedInAt')
        .between(isoQueryMin, isoQueryMax, true, true)
        .toArray();
      return rows.filter((c) => {
        const localDay = isoToLocalDate(c.checkedInAt);
        return localDay >= safeStart && localDay <= safeEnd;
      });
    },
    [isoQueryMin, isoQueryMax, safeStart, safeEnd],
    []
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

  // Pure computed totals directly from recorded DB amounts (never mutates records)
  const totalRevenue = useMemo(
    () => periodPayments.reduce((sum, p) => sum + Number(p.amountMAD || 0), 0),
    [periodPayments]
  );

  const totalExpenses = useMemo(
    () => periodExpenses.reduce((sum, e) => sum + Number(e.amountMAD || 0), 0),
    [periodExpenses]
  );

  const netCash = totalRevenue - totalExpenses;

  const cumulativeVariance = useMemo(
    () =>
      periodCloseouts.reduce(
        (sum, c) => sum + (Number(c.realCashMAD || 0) - Number(c.expectedCashMAD || 0)),
        0
      ),
    [periodCloseouts]
  );

  const varianceState: 'balanced' | 'amber' | 'shortage' =
    cumulativeVariance === 0
      ? 'balanced'
      : cumulativeVariance < -20
        ? 'shortage'
        : 'amber';

  // Chart granularity: daily for <= 31 days, monthly for > 31 days
  const rangeSpanDays = Math.max(0, diffDaysFromDate(safeEnd, safeStart)) + 1;
  const isMonthlyChart = rangeSpanDays > 31;

  const chartData = useMemo(() => {
    const locale = lang === 'ar' ? 'ar-MA-u-nu-latn' : 'fr-FR';

    if (!isMonthlyChart) {
      const revByDay = new Map<string, number>();
      const expByDay = new Map<string, number>();

      for (const p of periodPayments) {
        const key = isoToLocalDate(p.paidAt);
        revByDay.set(key, (revByDay.get(key) ?? 0) + Number(p.amountMAD || 0));
      }
      for (const e of periodExpenses) {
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

    for (const p of periodPayments) {
      const key = isoToLocalDate(p.paidAt).slice(0, 7);
      revByMonth.set(key, (revByMonth.get(key) ?? 0) + Number(p.amountMAD || 0));
    }
    for (const e of periodExpenses) {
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
    periodPayments,
    periodExpenses,
    lang,
  ]);

  const hasChartActivity = totalRevenue > 0 || totalExpenses > 0;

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
        description: member?.fullName ?? `#${p.memberId}`,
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

  const handleSelectPreset = (nextPreset: DatePreset) => {
    setPreset(nextPreset);
    if (nextPreset !== 'custom') {
      const range = getPresetRange(nextPreset);
      setStartDate(range.start);
      setEndDate(range.end);
      if (viewSource === 'cloud' && hasOwnerPin && onAutoRefreshFromCloud) {
        onAutoRefreshFromCloud(range.start, range.end);
      }
    }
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
      paymentsCount: periodPayments.length,
      expensesCount: periodExpenses.length,
      checkinsCount: periodCheckins.length,
      closeouts: sortedCloseouts,
      ledgerRows: unifiedLedger.map((r) => ({
        timestamp: r.timestamp,
        kind: r.kind,
        description: r.description,
        categoryLabel: r.categoryLabel,
        detailLabel: r.sublabel,
        amountMAD: Number(r.amountMAD || 0),
        notes: r.kind === 'in' ? (r.payment.notes ?? '') : (r.expense.note ?? ''),
      })),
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
        c.note ?? '',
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
      const rows = unifiedLedger.map((r) => [
        formatDateTime(r.timestamp, lang),
        r.kind === 'in' ? t.reports.typeIn : t.reports.typeOut,
        r.description,
        r.categoryLabel,
        r.kind === 'in' ? Number(r.amountMAD || 0) : -Number(r.amountMAD || 0),
        r.kind === 'in' ? (r.payment.notes ?? r.sublabel) : (r.expense.note ?? ''),
      ]);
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
    toast.success(t.reports.csvExportedToast);
  };

  const handleExportCsv = () => exportCsvForTab(activeTab);

  const handleExportJsonBackup = async () => {
    const payload = await createFullBackupPayload();
    downloadJson(`salle-akhlij-backup-${todayISO()}.json`, payload);
    toast.success(t.reports.jsonExportedToast);
  };

  const presetItems: Array<{ key: DatePreset; label: string }> = [
    { key: 'today', label: t.reports.presetToday },
    { key: '7days', label: t.reports.preset7Days },
    { key: 'thisMonth', label: t.reports.presetThisMonth },
    { key: 'lastMonth', label: t.reports.presetLastMonth },
    { key: 'thisYear', label: t.reports.presetThisYear },
    { key: 'all', label: lang === 'ar' ? 'عرض الكل' : 'Voir tout' },
    { key: 'custom', label: t.reports.presetCustom },
  ];

  const subTabs: Array<{ key: ReportTab; label: string; count: number }> = [
    { key: 'closeouts', label: t.reports.tabCloseouts, count: sortedCloseouts.length },
    { key: 'ledger', label: t.reports.tabLedger, count: unifiedLedger.length },
    { key: 'checkins', label: t.reports.tabCheckins, count: periodCheckins.length },
  ];

  const currencyLabel = t.common.currency;

  return (
    <div className="space-y-5">
      {/* Global Date Range Bar + Export/Backup Controls */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Preset Pills */}
          <div className="flex items-center gap-1 overflow-x-auto max-w-full rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-line)] p-1 w-fit">
            {presetItems.map((item) => {
              const active = preset === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleSelectPreset(item.key)}
                  className={cn(
                    'relative min-h-[40px] rounded-lg px-3.5 py-1.5 text-sm font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer',
                    active
                      ? 'text-[var(--accent-volt-ink)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="reports-range-pill"
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute inset-0 rounded-lg bg-[var(--accent-volt)]"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Export CSV + Full JSON Backup */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)] me-1">
              <Calendar className="h-4 w-4 text-[var(--accent-cyan)]" />
              <span className="font-num tabular-nums">
                {formatDisplayDate(safeStart, lang)} → {formatDisplayDate(safeEnd, lang)}
              </span>
            </span>

            <Button variant="outline" size="sm" onClick={handleExportJsonBackup} className="min-h-[42px] h-10.5 rounded-xl">
              <Database className="h-4 w-4 text-[var(--accent-cyan)]" />
              <span>{t.reports.exportJsonBtn}</span>
            </Button>

            <Button variant="outline" size="sm" onClick={handleExportCsv} className="min-h-[42px] h-10.5 rounded-xl">
              <Download className="h-4 w-4" />
              <span>{t.reports.exportCsvBtn}</span>
            </Button>

            <Button size="sm" onClick={handleExportExcel} className="min-h-[42px] h-10.5 rounded-xl">
              <FileSpreadsheet className="h-4 w-4" />
              <span>{t.reports.exportExcelBtn}</span>
            </Button>
          </div>
        </div>

        {/* Owner Data Source Toggle (Local PC vs Cloud D1 Mobile View) */}
        {onRefreshFromCloud && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-[var(--border-line)]">
            <div className="inline-flex items-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-2)] p-0.5">
              <button
                type="button"
                onClick={() => setViewSource('local')}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors cursor-pointer',
                  viewSource === 'local'
                    ? 'bg-[var(--accent-volt)] text-[var(--accent-volt-ink)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                )}
              >
                {t.cloudSync.sourceLocal}
              </button>
              <button
                type="button"
                onClick={() => setViewSource('cloud')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors cursor-pointer',
                  viewSource === 'cloud'
                    ? 'bg-[var(--accent-cyan)] text-[#090D14]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                )}
              >
                <Cloud className="h-3.5 w-3.5" />
                <span>{t.cloudSync.sourceCloud}</span>
              </button>
            </div>

            <Button
              variant="outline"
              size="sm"
              disabled={cloudLoading}
              onClick={() => {
                setViewSource('cloud');
                onRefreshFromCloud(safeStart, safeEnd);
              }}
              className="min-h-[38px] rounded-xl border-[var(--accent-cyan-border)] text-[var(--accent-cyan)] hover:bg-[var(--accent-cyan-soft)]"
            >
              <CloudDownload className={cn('h-4 w-4', cloudLoading && 'animate-pulse')} />
              <span>{cloudLoading ? t.cloudSync.statusSyncing : t.cloudSync.refreshCloudBtn}</span>
            </Button>
          </div>
        )}

        {/* Custom Range Date Inputs */}
        {preset === 'custom' && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-wrap items-center gap-3 pt-3 border-t border-[var(--border-line)]"
          >
            <div className="flex items-center gap-2">
              <label htmlFor="report-from-date" className="text-sm font-bold text-[var(--text-secondary)]">
                {t.reports.fromDate}
              </label>
              <Input
                id="report-from-date"
                type="date"
                dir="ltr"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-10.5 w-44 font-num tabular-nums rounded-xl"
              />
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="report-to-date" className="text-sm font-bold text-[var(--text-secondary)]">
                {t.reports.toDate}
              </label>
              <Input
                id="report-to-date"
                type="date"
                dir="ltr"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-10.5 w-44 font-num tabular-nums rounded-xl"
              />
            </div>
          </motion.div>
        )}
      </Card>

      {viewSource === 'cloud' && onRefreshFromCloud ? (
        <CloudReportPanel
          snapshot={cloudSnapshot}
          loading={cloudLoading}
          fromDate={safeStart}
          toDate={safeEnd}
          lang={lang}
          t={t}
          onRefresh={() => onRefreshFromCloud(safeStart, safeEnd)}
        />
      ) : (
        <>
      {/* KPI Bento Row (4 Clean Cards) */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 sm:gap-4"
      >
        {/* 1. Total Revenue */}
        <Card className="p-5 flex flex-col justify-between min-h-[146px] border-t-2 border-t-[var(--accent-volt)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-[var(--text-secondary)]">{t.reports.kpiRevenue}</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-volt-soft)] text-[var(--accent-volt)]">
              <TrendingUp className="h-4.5 w-4.5" />
            </span>
          </div>
          <div className="my-2 flex items-baseline gap-1.5">
            <AnimatedNumber
              value={totalRevenue}
              className="text-3xl sm:text-[34px] font-extrabold tracking-tight text-[var(--accent-volt)]"
            />
            <span className="text-xs font-bold text-[var(--text-muted)]">{currencyLabel}</span>
          </div>
          <p className="font-num tabular-nums text-xs text-[var(--text-muted)] font-semibold">
            {t.reports.kpiRevenueCount.replace('{n}', String(periodPayments.length))}
          </p>
        </Card>

        {/* 2. Total Expenses */}
        <Card className="p-5 flex flex-col justify-between min-h-[146px] border-t-2 border-t-[var(--accent-rose)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-[var(--text-secondary)]">{t.reports.kpiExpenses}</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]">
              <TrendingDown className="h-4.5 w-4.5" />
            </span>
          </div>
          <div className="my-2 flex items-baseline gap-1.5">
            <AnimatedNumber
              value={totalExpenses}
              className="text-3xl sm:text-[34px] font-extrabold tracking-tight text-[var(--accent-rose)]"
            />
            <span className="text-xs font-bold text-[var(--text-muted)]">{currencyLabel}</span>
          </div>
          <p className="font-num tabular-nums text-xs text-[var(--text-muted)] font-semibold">
            {t.reports.kpiExpensesCount.replace('{n}', String(periodExpenses.length))}
          </p>
        </Card>

        {/* 3. Net Cash (Hero Athletic Command Card) */}
        <div className="relative overflow-hidden rounded-2xl border border-[var(--accent-volt-border)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-panel)] flex flex-col justify-between min-h-[146px]">
          <div
            className="pointer-events-none absolute -top-10 -end-10 h-36 w-36 rounded-full"
            style={{
              background:
                netCash >= 0
                  ? 'radial-gradient(circle, rgba(163,230,53,0.22) 0%, rgba(163,230,53,0) 70%)'
                  : 'radial-gradient(circle, rgba(251,113,133,0.24) 0%, rgba(251,113,133,0) 70%)',
            }}
            aria-hidden="true"
          />
          <div className="relative flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-[var(--text-primary)]">{t.reports.kpiNetCash}</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-volt)] text-[var(--accent-volt-ink)]">
              <Wallet className="h-4.5 w-4.5" />
            </span>
          </div>
          <div className="relative my-2 flex items-baseline gap-1.5">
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
          <p className="relative text-xs font-medium text-[var(--text-muted)]">
            {t.reports.kpiNetSubtitle}
          </p>
        </div>

        {/* 4. Cumulative Cash Variance */}
        <Card className="p-5 flex flex-col justify-between min-h-[146px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-[var(--text-secondary)]">{t.reports.kpiVariance}</span>
            <span
              className={cn(
                'flex h-9 w-9 items-center justify-center rounded-xl',
                varianceState === 'balanced'
                  ? 'bg-[var(--accent-volt-soft)] text-[var(--accent-volt)]'
                  : varianceState === 'shortage'
                    ? 'bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]'
                    : 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
              )}
            >
              {varianceState === 'balanced' ? (
                <CheckCircle2 className="h-4.5 w-4.5" />
              ) : (
                <Scale className="h-4.5 w-4.5" />
              )}
            </span>
          </div>
          <div className="my-2 flex items-baseline gap-1.5">
            <AnimatedNumber
              value={cumulativeVariance}
              format={(n) => {
                const rounded = Math.round(n);
                return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${Math.abs(rounded).toLocaleString('en-US')}`;
              }}
              className={cn(
                'text-3xl sm:text-[34px] font-extrabold tracking-tight',
                varianceState === 'balanced'
                  ? 'text-[var(--accent-volt)]'
                  : varianceState === 'shortage'
                    ? 'text-[var(--accent-rose)]'
                    : 'text-[var(--accent-amber)]'
              )}
            />
            <span className="text-xs font-bold text-[var(--text-muted)]">{currencyLabel}</span>
          </div>
          <p className="font-num tabular-nums text-xs font-semibold text-[var(--text-muted)]">
            {t.reports.kpiCloseoutsCount.replace('{n}', String(periodCloseouts.length))}
          </p>
        </Card>
      </motion.div>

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
            <span aria-hidden="true">→</span>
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
        <div className="inline-flex items-center gap-1 overflow-x-auto max-w-full rounded-xl bg-[var(--bg-surface)] border border-[var(--border-line)] p-1 w-fit">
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
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-line)]">
                    {sortedCloseouts.map((c) => {
                      const variance =
                        Number(c.realCashMAD || 0) - Number(c.expectedCashMAD || 0);
                      const pillClass =
                        variance === 0
                          ? 'bg-[var(--accent-volt-soft)] text-[var(--accent-volt)] border-[var(--accent-volt-border)]'
                          : variance < -20
                            ? 'bg-[var(--accent-rose-soft)] text-[var(--accent-rose)] border-[var(--accent-rose-border)]'
                            : 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] border-[var(--accent-amber-border)]';
                      const dotClass =
                        variance === 0
                          ? 'bg-[var(--accent-volt)]'
                          : variance < -20
                            ? 'bg-[var(--accent-rose)]'
                            : 'bg-[var(--accent-amber)]';
                      return (
                        <tr
                          key={c.id ?? c.closedAt}
                          className="hover:bg-[var(--bg-surface-hover)]/75 transition-colors"
                        >
                          <td className="py-3.5 px-4 font-num tabular-nums text-sm font-bold text-[var(--text-primary)] whitespace-nowrap">
                            {formatDateTime(c.closedAt, lang)}
                          </td>
                          <td className="py-3.5 px-4 font-num tabular-nums text-sm text-[var(--text-secondary)] text-end whitespace-nowrap">
                            {formatMAD(c.openingFloatMAD)}
                          </td>
                          <td className="py-3.5 px-4 font-num tabular-nums text-sm font-bold text-[var(--text-secondary)] text-end whitespace-nowrap">
                            {formatMAD(c.expectedCashMAD)}
                          </td>
                          <td className="py-3.5 px-4 font-num tabular-nums text-sm font-extrabold text-[var(--text-primary)] text-end whitespace-nowrap">
                            {formatMAD(c.realCashMAD)}
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 font-num tabular-nums text-xs font-extrabold',
                                pillClass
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
                          <td className="py-3.5 px-4 text-sm text-[var(--text-muted)] max-w-[240px] truncate">
                            {c.note || '—'}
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

        {/* Tab 2: Unified Payments & Expenses Ledger */}
        {activeTab === 'ledger' && (
          <Card className="overflow-hidden">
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
                    {unifiedLedger.map((row) => (
                      <tr key={row.id} className="hover:bg-[var(--bg-surface-hover)]/75 transition-colors">
                        <td className="py-3.5 px-4 font-num tabular-nums text-xs text-[var(--text-muted)] whitespace-nowrap">
                          {formatDateTime(row.timestamp, lang)}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold',
                              row.kind === 'in'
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
                          <p className="text-[15px] font-extrabold text-[var(--text-primary)] truncate max-w-[230px]">
                            {row.description}
                          </p>
                          <p className="text-xs text-[var(--text-muted)] font-num tabular-nums">
                            {row.sublabel}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {row.kind === 'in' ? (
                            <SportBadge
                              label={row.categoryLabel}
                              colorBadge={row.colorBadge ?? 'emerald'}
                            />
                          ) : (
                            <span className="inline-flex items-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-2.5 py-0.5 text-xs font-bold text-[var(--text-secondary)]">
                              {row.categoryLabel}
                            </span>
                          )}
                        </td>
                        <td
                          className={cn(
                            'py-3.5 px-4 font-num tabular-nums text-base font-extrabold text-end whitespace-nowrap',
                            row.kind === 'in'
                              ? 'text-[var(--accent-volt)]'
                              : 'text-[var(--accent-rose)]'
                          )}
                        >
                          {row.kind === 'in' ? '+' : '−'}
                          {formatMAD(row.amountMAD)}
                        </td>
                        <td className="py-3.5 px-4 text-end whitespace-nowrap">
                          {row.kind === 'in' && row.member ? (
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-9 px-3 text-xs font-bold rounded-xl"
                              onClick={() => onPrintReceipt(row.payment, row.member!)}
                            >
                              <Receipt className="h-3.5 w-3.5" />
                              <span>{t.payments.receiptBtn}</span>
                            </Button>
                          ) : (
                            <span className="text-sm text-[var(--text-muted)]">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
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
                            {c.fullName}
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
        </>
      )}
    </div>
  );
};
