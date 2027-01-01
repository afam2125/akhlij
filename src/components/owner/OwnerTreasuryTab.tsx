import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Ban,
  ChevronDown,
  FileCheck2,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import type {
  AuditLogEntry,
  CashCloseout,
  Expense,
  Language,
  Payment,
} from '@/types/gym';
import { formatDateTime, formatMAD, roundMAD } from '@/lib/business-logic';
import {
  classifyExpenseBucket,
  computeExpenseBucketsSummary,
} from '@/lib/expense-buckets';
import { fetchAuditLogsFromD1 } from '@/lib/d1-api';
import {
  formatAuditActionLabel,
  formatAuditRoleLabel,
  formatAuditTargetAmount,
  formatRawAuditJson,
  getAuditAlertTone,
  hasRawAuditDetails,
} from '@/lib/audit-format';
import {
  formatMonthLabel,
  formatMonthShort,
  getRecordMonthKey,
  shiftMonthKey,
} from '@/lib/owner-utils';
import { cn } from '@/lib/utils';

interface OwnerTreasuryTabProps {
  selectedMonth: string;
  payments: Payment[];
  expenses: Expense[];
  cashCloseouts: CashCloseout[];
  lang: Language;
}

export const OwnerTreasuryTab: React.FC<OwnerTreasuryTabProps> = ({
  selectedMonth,
  payments,
  expenses,
  cashCloseouts,
  lang,
}) => {
  const isAr = lang === 'ar';
  const monthLabel = formatMonthLabel(selectedMonth, lang);

  const [auditOpen, setAuditOpen] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [expandedAuditId, setExpandedAuditId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setAuditLoading(true);
    fetchAuditLogsFromD1({ limit: 80 })
      .then((logs) => {
        if (!cancelled) setAuditLogs(logs);
      })
      .catch(() => {
        if (!cancelled) setAuditLogs([]);
      })
      .finally(() => {
        if (!cancelled) setAuditLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedMonth]);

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

  const withdrawalRows = useMemo(
    () =>
      monthExpenses
        .filter((e) => classifyExpenseBucket(e) === 'owner_withdrawal')
        .sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [monthExpenses]
  );

  const totalExpensesOut = roundMAD(finance.operatingMAD + finance.staffMAD);

  // Closeout & void counts (prefer audit_logs scoped to selectedMonth, plus closeout rows fallback)
  const monthAuditLogs = useMemo(
    () => auditLogs.filter((log) => getRecordMonthKey(log.createdAt) === selectedMonth),
    [auditLogs, selectedMonth]
  );

  const auditCounts = useMemo(() => {
    const closeoutsFromAudit = monthAuditLogs.filter((l) => l.action === 'closeout').length;
    const voidsFromAudit = monthAuditLogs.filter((l) => l.action === 'void').length;
    const closeoutsFromData = cashCloseouts.filter(
      (c) => !c.voidedAt && getRecordMonthKey(c.date || c.closedAt) === selectedMonth
    ).length;
    return {
      closeouts: Math.max(closeoutsFromAudit, closeoutsFromData),
      voids: voidsFromAudit,
    };
  }, [monthAuditLogs, cashCloseouts, selectedMonth]);

  // Last 6 months trend series for lightweight SVG charts
  const trendSeries = useMemo(() => {
    const months: string[] = [];
    for (let i = -5; i <= 0; i += 1) {
      months.push(shiftMonthKey(selectedMonth, i));
    }
    return months.map((mKey) => {
      const mp = payments.filter((p) => !p.voidedAt && getRecordMonthKey(p.paidAt) === mKey);
      const me = expenses.filter((e) => !e.voidedAt && getRecordMonthKey(e.date) === mKey);
      const bucket = computeExpenseBucketsSummary(mp, me);
      const totalExp = roundMAD(bucket.operatingMAD + bucket.staffMAD + bucket.ownerWithdrawalMAD);
      return {
        month: mKey,
        shortLabel: formatMonthShort(mKey, lang),
        revenue: bucket.collectedCashMAD,
        expenses: totalExp,
        net: bucket.cashRemainingInDrawerMAD,
      };
    });
  }, [selectedMonth, payments, expenses, lang]);

  const maxBarValue = useMemo(
    () => Math.max(100, ...trendSeries.flatMap((d) => [d.revenue, d.expenses])),
    [trendSeries]
  );

  const netBounds = useMemo(() => {
    const vals = trendSeries.map((d) => d.net);
    const min = Math.min(0, ...vals);
    const max = Math.max(100, ...vals);
    return { min, max, span: Math.max(100, max - min) };
  }, [trendSeries]);

  // SVG coordinates for Net Cashflow line/area chart (viewBox 320 x 120)
  const linePoints = useMemo(() => {
    const w = 320;
    const h = 110;
    const padX = 18;
    const padY = 14;
    return trendSeries.map((d, i) => {
      const x = padX + (i / Math.max(1, trendSeries.length - 1)) * (w - padX * 2);
      const ratio = (d.net - netBounds.min) / netBounds.span;
      const y = h - padY - ratio * (h - padY * 2);
      return { ...d, x, y };
    });
  }, [trendSeries, netBounds]);

  const zeroLineY = useMemo(() => {
    const h = 110;
    const padY = 14;
    const ratio = (0 - netBounds.min) / netBounds.span;
    return h - padY - ratio * (h - padY * 2);
  }, [netBounds]);

  const linePath = linePoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    linePoints.length > 0
      ? `${linePath} L ${linePoints[linePoints.length - 1].x.toFixed(1)} ${zeroLineY.toFixed(1)} L ${linePoints[0].x.toFixed(1)} ${zeroLineY.toFixed(1)} Z`
      : '';

  return (
    <div className="space-y-4 w-full max-w-3xl mx-auto">
      {/* Collected vs. Expenses Summary */}
      <div className="grid grid-cols-2 gap-3 sm:gap-3.5">
        <div className="min-w-0 rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)] p-4 sm:p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-extrabold text-[var(--text-secondary)] truncate">
              {isAr ? 'المداخيل' : 'Encaissements'}
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]">
              <ArrowDownLeft className="h-4 w-4" />
            </span>
          </div>
          <div>
            <p
              dir="ltr"
              className="font-num tabular-nums text-[19px] sm:text-[22px] font-black leading-none text-[var(--text-primary)] truncate"
            >
              {formatMAD(finance.collectedCashMAD)}
            </p>
            <p className="mt-1.5 text-[10px] font-semibold text-[var(--text-muted)] truncate">
              {monthLabel}
            </p>
          </div>
        </div>

        <div className="min-w-0 rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)] p-4 sm:p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-extrabold text-[var(--text-secondary)] truncate">
              {isAr ? 'المصاريف والرواتب' : 'Charges & Salaires'}
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
          <div>
            <p
              dir="ltr"
              className="font-num tabular-nums text-[19px] sm:text-[22px] font-black leading-none text-[var(--text-primary)] truncate"
            >
              {formatMAD(totalExpensesOut)}
            </p>
            <p className="mt-1.5 text-[10px] font-semibold text-[var(--text-muted)] truncate" dir="ltr">
              {isAr ? 'تشغيل:' : 'Ch.'} {formatMAD(finance.operatingMAD)} ·{' '}
              {isAr ? 'طاقم:' : 'Éq.'} {formatMAD(finance.staffMAD)}
            </p>
          </div>
        </div>
      </div>

      {/* Embedded Lightweight SVG Charts: Revenue vs Expenses & Net Cashflow Trend */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* Chart 1: Revenue vs Expenses Bars */}
        <section className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-black text-[var(--text-primary)] truncate">
              {isAr ? 'المداخيل مقابل المصاريف' : 'Revenus vs Dépenses'}
            </h2>
            <div className="flex items-center gap-2 text-[10px] font-bold text-[var(--text-muted)] shrink-0">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-xs bg-emerald-500" />
                {isAr ? 'مداخيل' : 'Rev.'}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-xs bg-rose-500" />
                {isAr ? 'مصاريف' : 'Dép.'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-6 gap-2 items-end h-[126px] pt-2" dir="ltr">
            {trendSeries.map((item) => {
              const revPct = item.revenue > 0 ? Math.max(6, (item.revenue / maxBarValue) * 100) : 0;
              const expPct = item.expenses > 0 ? Math.max(6, (item.expenses / maxBarValue) * 100) : 0;
              const isCurrent = item.month === selectedMonth;
              return (
                <div key={item.month} className="flex flex-col items-center gap-1.5 h-full justify-end min-w-0">
                  <div className="flex items-end justify-center gap-1 w-full flex-1">
                    <div
                      title={`${item.shortLabel} — ${formatMAD(item.revenue)}`}
                      className={cn(
                        'w-2.5 rounded-t-sm bg-emerald-500 transition-all duration-300',
                        !isCurrent && 'opacity-70'
                      )}
                      style={{ height: `${revPct}%` }}
                    />
                    <div
                      title={`${item.shortLabel} — ${formatMAD(item.expenses)}`}
                      className={cn(
                        'w-2.5 rounded-t-sm bg-rose-500 transition-all duration-300',
                        !isCurrent && 'opacity-70'
                      )}
                      style={{ height: `${expPct}%` }}
                    />
                  </div>
                  <span
                    className={cn(
                      'text-[10px] font-bold truncate max-w-full',
                      isCurrent ? 'text-[var(--text-primary)] font-black' : 'text-[var(--text-muted)]'
                    )}
                  >
                    {item.shortLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Chart 2: Net Cashflow Trend (SVG Line/Area) */}
        <section className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-black text-[var(--text-primary)] truncate">
              {isAr ? 'اتجاه صافي السيولة' : 'Tendance trésorerie'}
            </h2>
            <span
              dir="ltr"
              className={cn(
                'font-num tabular-nums text-xs font-black shrink-0',
                finance.cashRemainingInDrawerMAD >= 0
                  ? 'text-[var(--accent-emerald)]'
                  : 'text-[var(--accent-rose)]'
              )}
            >
              {finance.cashRemainingInDrawerMAD < 0 ? '−' : '+'}
              {formatMAD(Math.abs(finance.cashRemainingInDrawerMAD))}
            </span>
          </div>

          <div className="w-full" dir="ltr">
            <svg viewBox="0 0 320 130" className="w-full h-[126px] overflow-visible">
              {/* Zero baseline */}
              <line
                x1="12"
                y1={zeroLineY}
                x2="308"
                y2={zeroLineY}
                stroke="var(--border-strong)"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              {areaPath && (
                <path
                  d={areaPath}
                  fill="var(--accent-volt)"
                  fillOpacity="0.14"
                />
              )}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="var(--accent-volt)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {linePoints.map((pt) => (
                <g key={pt.month}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={pt.month === selectedMonth ? 4.5 : 3}
                    fill={pt.net < 0 ? '#f43f5e' : '#10b981'}
                    stroke="var(--bg-surface)"
                    strokeWidth="1.5"
                  />
                  <text
                    x={pt.x}
                    y="124"
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight={pt.month === selectedMonth ? '800' : '600'}
                    fill={pt.month === selectedMonth ? 'var(--text-primary)' : 'var(--text-muted)'}
                  >
                    {pt.shortLabel}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </section>
      </div>

      {/* Owner Withdrawals Total & History */}
      <section className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)] overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-4 py-3.5 border-b border-[var(--border-line)]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)] text-[var(--accent-cyan)]">
              <Wallet className="h-4 w-4" />
            </span>
            <h2 className="text-sm font-black text-[var(--text-primary)] truncate">
              {isAr ? 'سحوبات المالك' : 'Retraits propriétaire'}
            </h2>
          </div>
          <span
            dir="ltr"
            className="font-num tabular-nums text-base font-black text-[var(--accent-cyan)] shrink-0"
          >
            {formatMAD(finance.ownerWithdrawalMAD)}
          </span>
        </div>

        {withdrawalRows.length === 0 ? (
          <p className="px-4 py-5 text-center text-xs font-semibold text-[var(--text-muted)]">
            {isAr
              ? 'لا توجد سحوبات للمالك خلال هذا الشهر'
              : 'Aucun retrait propriétaire ce mois-ci'}
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-line)]">
            {withdrawalRows.map((w) => (
              <div
                key={w.cloudId ?? w.id ?? `${w.date}-${w.amountMAD}`}
                className="flex items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                    {w.note || (isAr ? 'سحب المالك' : 'Retrait propriétaire')}
                  </p>
                  <p className="text-[11px] font-semibold text-[var(--text-muted)] font-num tabular-nums" dir="ltr">
                    {w.date.replace(/-/g, '/')}
                  </p>
                </div>
                <span
                  dir="ltr"
                  className="font-num tabular-nums text-sm font-black text-[var(--accent-cyan)] shrink-0"
                >
                  −{formatMAD(w.amountMAD)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Closeout & Void Counts + Collapsed Audit Logs Accordion */}
      <section className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)] overflow-hidden">
        <div className="grid grid-cols-2 divide-x divide-[var(--border-line)]">
          <div className="flex items-center justify-center gap-2 px-3 py-3.5">
            <FileCheck2 className="h-4 w-4 text-[var(--accent-emerald)] shrink-0" />
            <div className="min-w-0">
              <p className="font-num tabular-nums text-lg font-black leading-none text-[var(--text-primary)]">
                {auditCounts.closeouts}
              </p>
              <p className="mt-1 text-[10px] font-bold text-[var(--text-muted)] truncate">
                {isAr ? 'إغلاقات الصندوق' : 'Clôtures'}
              </p>
            </div>
          </div>
          <div className="flex items-center justify-center gap-2 px-3 py-3.5">
            <Ban className="h-4 w-4 text-[var(--accent-rose)] shrink-0" />
            <div className="min-w-0">
              <p className="font-num tabular-nums text-lg font-black leading-none text-[var(--text-primary)]">
                {auditCounts.voids}
              </p>
              <p className="mt-1 text-[10px] font-bold text-[var(--text-muted)] truncate">
                {isAr ? 'عمليات ملغاة' : 'Annulations'}
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setAuditOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-2 border-t border-[var(--border-line)] bg-[var(--bg-surface-2)]/50 px-4 py-3 text-start cursor-pointer"
        >
          <span className="inline-flex items-center gap-2 text-xs font-extrabold text-[var(--text-secondary)]">
            <ShieldCheck className="h-4 w-4 text-[var(--accent-volt)] shrink-0" />
            <span>
              {isAr
                ? `سجل التدقيق (${monthAuditLogs.length})`
                : `Journal d’audit (${monthAuditLogs.length})`}
            </span>
          </span>
          <ChevronDown
            className={cn(
              'h-4 w-4 text-[var(--text-muted)] transition-transform duration-200',
              auditOpen && 'rotate-180'
            )}
          />
        </button>

        {auditOpen && (
          <div className="border-t border-[var(--border-line)] divide-y divide-[var(--border-line)]">
            {auditLoading ? (
              <p className="px-4 py-4 text-center text-xs font-semibold text-[var(--text-muted)]">
                {isAr ? 'جاري التحميل...' : 'Chargement...'}
              </p>
            ) : monthAuditLogs.length === 0 ? (
              <p className="px-4 py-4 text-center text-xs font-semibold text-[var(--text-muted)]">
                {isAr
                  ? 'لا توجد سجلات خلال هذا الشهر'
                  : 'Aucune entrée pour ce mois'}
              </p>
            ) : (
              monthAuditLogs.slice(0, 25).map((log) => {
                const tone = getAuditAlertTone(log.action);
                const actionText = formatAuditActionLabel(log.action, log.entityType, lang);
                const roleText = formatAuditRoleLabel(log.actorRole, lang);
                const { target, amountText, noteText } = formatAuditTargetAmount(log, lang);
                const isExpanded = expandedAuditId === log.id;
                const canExpand = hasRawAuditDetails(log);

                return (
                  <div
                    key={log.id}
                    className={cn(
                      'px-4 py-3 transition-colors',
                      tone === 'danger' && 'bg-[var(--accent-rose-soft)]/35',
                      tone === 'warning' && 'bg-[var(--accent-amber-soft)]/35'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] leading-snug">
                          <span
                            className={cn(
                              'font-extrabold',
                              tone === 'danger'
                                ? 'text-[var(--accent-rose)]'
                                : tone === 'warning'
                                  ? 'text-[var(--accent-amber)]'
                                  : 'text-[var(--text-primary)]'
                            )}
                          >
                            {actionText}
                          </span>
                          {target && (
                            <span className="font-semibold text-[var(--text-secondary)] truncate max-w-[200px]">
                              — {target}
                            </span>
                          )}
                          {amountText && (
                            <span
                              dir="ltr"
                              className="font-num tabular-nums text-[12px] font-black text-[var(--text-primary)]"
                            >
                              {amountText}
                            </span>
                          )}
                          {log.isDemo && (
                            <span className="rounded-md border border-[var(--border-line)] bg-[var(--bg-surface-2)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-muted)]">
                              {isAr ? 'تجريبي' : 'Test'}
                            </span>
                          )}
                        </div>

                        {noteText && (
                          <p className="text-[11px] font-medium text-[var(--text-secondary)] truncate">
                            {noteText}
                          </p>
                        )}

                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <p
                            className="text-[11px] font-medium text-[var(--text-muted)] font-num tabular-nums"
                            dir="ltr"
                          >
                            {formatDateTime(log.createdAt, lang)}
                          </p>

                          {canExpand && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedAuditId((curr) => (curr === log.id ? null : log.id))
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                            >
                              <span>{isAr ? 'التفاصيل' : 'Détails'}</span>
                              <ChevronDown
                                className={cn(
                                  'h-3 w-3 transition-transform duration-150',
                                  isExpanded && 'rotate-180'
                                )}
                              />
                            </button>
                          )}
                        </div>
                      </div>

                      <span className="shrink-0 rounded-md border border-[var(--border-line)] bg-[var(--bg-surface-2)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                        {roleText}
                      </span>
                    </div>

                    {isExpanded && canExpand && (
                      <div
                        dir="ltr"
                        className="mt-2.5 rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface-2)]/80 p-3 space-y-1.5 text-[11px] text-[var(--text-secondary)]"
                      >
                        <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[10px] text-[var(--text-muted)]">
                          <span>
                            {log.action} · {log.entityType}
                            {log.entityId ? ` #${log.entityId}` : ''}
                          </span>
                          {log.ipOrUa && <span className="truncate max-w-full">{log.ipOrUa}</span>}
                        </div>
                        {log.summaryJson && (
                          <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all font-mono text-[10px] leading-relaxed text-[var(--text-secondary)]">
                            {formatRawAuditJson(log.summaryJson)}
                          </pre>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </section>
    </div>
  );
};
