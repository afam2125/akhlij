import React from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Cloud,
  CloudDownload,
  Scale,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { CloudSyncSnapshot, Language } from '@/types/gym';
import type { Translations } from '@/lib/i18n';
import { formatDateTime, formatDisplayDate, formatMAD } from '@/lib/business-logic';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface CloudReportPanelProps {
  snapshot: CloudSyncSnapshot | null;
  loading: boolean;
  fromDate: string;
  toDate: string;
  lang: Language;
  t: Translations;
  onRefresh: () => void;
}

export const CloudReportPanel: React.FC<CloudReportPanelProps> = ({
  snapshot,
  loading,
  fromDate,
  toDate,
  lang,
  t,
  onRefresh,
}) => {
  if (!snapshot) {
    return (
      <Card className="border-[var(--accent-cyan-border)] p-10 text-center space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent-cyan-soft)] border border-[var(--accent-cyan-border)] text-[var(--accent-cyan)]">
          <Cloud className="h-7 w-7" />
        </div>
        <div className="space-y-1 max-w-md mx-auto">
          <p className="text-lg font-extrabold text-[var(--text-primary)]">
            {t.cloudSync.cloudBannerTitle}
          </p>
          <p className="text-sm text-[var(--text-muted)] leading-relaxed">
            {t.cloudSync.cloudEmptyHint}
          </p>
        </div>
        <Button size="lg" onClick={onRefresh} disabled={loading}>
          <CloudDownload className={cn('h-4.5 w-4.5', loading && 'animate-pulse')} />
          <span>{loading ? t.cloudSync.statusSyncing : t.cloudSync.refreshCloudBtn}</span>
        </Button>
      </Card>
    );
  }

  const totalRevenue = snapshot.transactions
    .filter((tx) => tx.type === 'payment')
    .reduce((sum, tx) => sum + Number(tx.amountMAD || 0), 0);
  const totalExpenses = snapshot.transactions
    .filter((tx) => tx.type === 'expense')
    .reduce((sum, tx) => sum + Number(tx.amountMAD || 0), 0);
  const netCash = totalRevenue - totalExpenses;
  const cumulativeVariance = snapshot.closeouts.reduce(
    (sum, c) => sum + (Number(c.realCashMAD || 0) - Number(c.expectedCashMAD || 0)),
    0
  );

  const varianceState: 'balanced' | 'amber' | 'shortage' =
    cumulativeVariance === 0 ? 'balanced' : cumulativeVariance < -20 ? 'shortage' : 'amber';

  return (
    <div className="space-y-5">
      {/* Cloud Live Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)]/60 px-4 py-3.5">
        <div className="flex items-center gap-3 min-w-0">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-cyan)] text-[#090D14]">
            <Cloud className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-[var(--text-primary)] truncate">
              {t.cloudSync.cloudBannerTitle} — {snapshot.gymName || snapshot.gymId}
            </p>
            <p className="text-xs font-semibold text-[var(--text-secondary)] font-num tabular-nums">
              {t.cloudSync.cloudBannerSubtitle.replace(
                '{time}',
                formatDateTime(snapshot.fetchedAt, lang)
              )}{' '}
              · {formatDisplayDate(fromDate, lang)} → {formatDisplayDate(toDate, lang)}
            </p>
          </div>
        </div>
        <Button size="sm" variant="outline" onClick={onRefresh} disabled={loading}>
          <CloudDownload className={cn('h-4 w-4 text-[var(--accent-cyan)]', loading && 'animate-pulse')} />
          <span>{loading ? t.cloudSync.statusSyncing : t.cloudSync.refreshCloudBtn}</span>
        </Button>
      </div>

      {/* Cloud KPI Bento Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <Card className="p-4 border-t-2 border-t-[var(--accent-volt)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[var(--text-muted)]">{t.reports.kpiRevenue}</span>
            <TrendingUp className="h-4 w-4 text-[var(--accent-volt)]" />
          </div>
          <p className="font-num tabular-nums text-2xl font-extrabold text-[var(--accent-volt)] mt-2">
            {formatMAD(totalRevenue)}
          </p>
        </Card>

        <Card className="p-4 border-t-2 border-t-[var(--accent-rose)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[var(--text-muted)]">{t.reports.kpiExpenses}</span>
            <TrendingDown className="h-4 w-4 text-[var(--accent-rose)]" />
          </div>
          <p className="font-num tabular-nums text-2xl font-extrabold text-[var(--accent-rose)] mt-2">
            {formatMAD(totalExpenses)}
          </p>
        </Card>

        <Card className="p-4 border-t-2 border-t-[var(--accent-cyan)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[var(--text-muted)]">{t.reports.kpiNetCash}</span>
            <Wallet className="h-4 w-4 text-[var(--accent-cyan)]" />
          </div>
          <p
            className={cn(
              'font-num tabular-nums text-2xl font-extrabold mt-2',
              netCash >= 0 ? 'text-[var(--text-primary)]' : 'text-[var(--accent-rose)]'
            )}
          >
            {netCash < 0 ? '−' : ''}
            {formatMAD(Math.abs(netCash))}
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[var(--text-muted)]">{t.reports.kpiVariance}</span>
            {varianceState === 'balanced' ? (
              <CheckCircle2 className="h-4 w-4 text-[var(--accent-volt)]" />
            ) : (
              <Scale
                className={cn(
                  'h-4 w-4',
                  varianceState === 'shortage' ? 'text-[var(--accent-rose)]' : 'text-[var(--accent-amber)]'
                )}
              />
            )}
          </div>
          <p
            className={cn(
              'font-num tabular-nums text-2xl font-extrabold mt-2',
              varianceState === 'balanced'
                ? 'text-[var(--accent-volt)]'
                : varianceState === 'shortage'
                  ? 'text-[var(--accent-rose)]'
                  : 'text-[var(--accent-amber)]'
            )}
          >
            {cumulativeVariance > 0 ? '+' : cumulativeVariance < 0 ? '−' : ''}
            {formatMAD(Math.abs(cumulativeVariance))}
          </p>
        </Card>
      </div>

      {/* Cloud Closeouts */}
      <Card className="overflow-hidden">
        <CardHeader className="border-b border-[var(--border-line)] pb-3">
          <CardTitle className="flex items-center justify-between gap-2 text-base">
            <span>{t.reports.tabCloseouts}</span>
            <span className="font-num tabular-nums rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-strong)] px-2.5 py-0.5 text-xs font-extrabold text-[var(--text-secondary)]">
              {snapshot.closeouts.length}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {snapshot.closeouts.length === 0 ? (
            <div className="py-10 text-center text-sm font-semibold text-[var(--text-muted)]">
              {t.reports.emptyCloseouts}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[var(--bg-surface-2)] border-b border-[var(--border-line)] text-xs text-[var(--text-muted)]">
                  <tr>
                    <th className="py-3 px-4 text-start font-bold">{t.reports.colDate}</th>
                    <th className="py-3 px-4 text-end font-bold">{t.reports.colOpeningFloat}</th>
                    <th className="py-3 px-4 text-end font-bold">{t.reports.colExpected}</th>
                    <th className="py-3 px-4 text-end font-bold">{t.reports.colReal}</th>
                    <th className="py-3 px-4 text-center font-bold">{t.reports.colVariance}</th>
                    <th className="py-3 px-4 text-start font-bold">{t.reports.colNotes}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-line)]">
                  {snapshot.closeouts.map((c) => {
                    const variance = Number(c.realCashMAD || 0) - Number(c.expectedCashMAD || 0);
                    const pillClass =
                      variance === 0
                        ? 'bg-[var(--accent-volt-soft)] text-[var(--accent-volt)] border-[var(--accent-volt-border)]'
                        : variance < -20
                          ? 'bg-[var(--accent-rose-soft)] text-[var(--accent-rose)] border-[var(--accent-rose-border)]'
                          : 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] border-[var(--accent-amber-border)]';
                    return (
                      <tr key={c.id} className="hover:bg-[var(--bg-surface-hover)]/70">
                        <td className="py-3 px-4 font-num tabular-nums font-bold text-[var(--text-primary)] whitespace-nowrap">
                          {formatDateTime(c.closedAt, lang)}
                        </td>
                        <td className="py-3 px-4 font-num tabular-nums text-[var(--text-secondary)] text-end whitespace-nowrap">
                          {formatMAD(c.openingFloatMAD)}
                        </td>
                        <td className="py-3 px-4 font-num tabular-nums text-[var(--text-secondary)] text-end whitespace-nowrap">
                          {formatMAD(c.expectedCashMAD)}
                        </td>
                        <td className="py-3 px-4 font-num tabular-nums font-extrabold text-[var(--text-primary)] text-end whitespace-nowrap">
                          {formatMAD(c.realCashMAD)}
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <span
                            className={cn(
                              'inline-flex rounded-full border px-2.5 py-0.5 font-num tabular-nums text-xs font-extrabold',
                              pillClass
                            )}
                          >
                            {variance > 0 ? '+' : variance < 0 ? '−' : ''}
                            {formatMAD(Math.abs(variance))}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-[var(--text-muted)] max-w-[220px] truncate">
                          {c.note || '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Cloud Payments & Expenses Ledger */}
      <Card className="overflow-hidden">
        <CardHeader className="border-b border-[var(--border-line)] pb-3">
          <CardTitle className="flex items-center justify-between gap-2 text-base">
            <span>{t.reports.tabLedger}</span>
            <span className="font-num tabular-nums rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-strong)] px-2.5 py-0.5 text-xs font-extrabold text-[var(--text-secondary)]">
              {snapshot.transactions.length}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {snapshot.transactions.length === 0 ? (
            <div className="py-10 text-center text-sm font-semibold text-[var(--text-muted)]">
              {t.reports.emptyLedger}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[var(--bg-surface-2)] border-b border-[var(--border-line)] text-xs text-[var(--text-muted)]">
                  <tr>
                    <th className="py-3 px-4 text-start font-bold">{t.reports.colDate}</th>
                    <th className="py-3 px-4 text-start font-bold">{t.reports.colType}</th>
                    <th className="py-3 px-4 text-start font-bold">{t.reports.colDescription}</th>
                    <th className="py-3 px-4 text-start font-bold">{t.reports.colSportCategory}</th>
                    <th className="py-3 px-4 text-end font-bold">{t.reports.colAmount}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-line)]">
                  {snapshot.transactions.map((tx) => {
                    const isPay = tx.type === 'payment';
                    return (
                      <tr key={tx.id} className="hover:bg-[var(--bg-surface-hover)]/70">
                        <td className="py-3 px-4 font-num tabular-nums text-xs text-[var(--text-muted)] whitespace-nowrap">
                          {formatDateTime(tx.createdAt, lang)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold',
                              isPay
                                ? 'bg-[var(--accent-volt-soft)] text-[var(--accent-volt)] border-[var(--accent-volt-border)]'
                                : 'bg-[var(--accent-rose-soft)] text-[var(--accent-rose)] border-[var(--accent-rose-border)]'
                            )}
                          >
                            {isPay ? (
                              <ArrowDownLeft className="h-3.5 w-3.5" />
                            ) : (
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            )}
                            <span>{isPay ? t.reports.typeIn : t.reports.typeOut}</span>
                          </span>
                        </td>
                        <td className="py-3 px-4 font-bold text-[var(--text-primary)] max-w-[240px] truncate">
                          {tx.description}
                        </td>
                        <td className="py-3 px-4 text-[var(--text-secondary)] whitespace-nowrap">
                          {tx.category || '—'}
                        </td>
                        <td
                          className={cn(
                            'py-3 px-4 font-num tabular-nums font-extrabold text-end whitespace-nowrap',
                            isPay ? 'text-[var(--accent-volt)]' : 'text-[var(--accent-rose)]'
                          )}
                        >
                          {isPay ? '+' : '−'}
                          {formatMAD(tx.amountMAD)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
