import React from 'react';
import {
  AlertCircle,
  Cloud,
  CloudOff,
  CloudUpload,
  CheckCircle2,
  Clock,
  RefreshCw,
} from 'lucide-react';
import type { CloudSyncMeta, CloudSyncStatus, Language } from '@/types/gym';
import type { Translations } from '@/lib/i18n';
import { formatDateTime } from '@/lib/business-logic';
import { CLOUD_GYM_ID } from '@/lib/cloud-sync';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface CloudSyncBadgeProps {
  status: CloudSyncStatus;
  pendingCount: number;
  lastSyncedAt: string | null;
  errorCode?: string | null;
  errorMessage?: string | null;
  lang: Language;
  t: Translations;
  onSyncNow: () => void;
}

export const CloudSyncBadge: React.FC<CloudSyncBadgeProps> = ({
  status,
  pendingCount,
  lastSyncedAt,
  errorCode = null,
  errorMessage = null,
  lang,
  t,
  onSyncNow,
}) => {
  const formatClockHHMM = (iso: string | null): string | null => {
    if (!iso) return null;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleTimeString(lang === 'ar' ? 'ar-MA-u-nu-latn' : 'fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  };

  const syncedClock = formatClockHHMM(lastSyncedAt);
  const statusLabel =
    status === 'syncing'
      ? t.cloudSync.statusSyncing
      : status === 'error'
        ? `Sync error: ${errorCode || 'ERR'}`
        : status === 'offline'
          ? pendingCount > 0
            ? lang === 'ar'
              ? 'بدون إنترنت (معلق)'
              : 'Offline (pending)'
            : t.cloudSync.statusOffline
          : status === 'pending'
            ? t.cloudSync.statusPending
            : syncedClock
              ? `${t.cloudSync.statusSynced} (${syncedClock})`
              : t.cloudSync.statusSynced;

  const badgeTone =
    status === 'synced'
      ? 'border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] text-[var(--accent-volt)]'
      : status === 'error'
        ? 'border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]'
        : status === 'pending'
          ? 'border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
          : status === 'syncing'
            ? 'border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)] text-[var(--accent-cyan)]'
            : 'border-[var(--border-strong)] bg-[var(--bg-surface-2)] text-[var(--text-muted)]';

  const StatusIcon =
    status === 'synced'
      ? CheckCircle2
      : status === 'error'
        ? AlertCircle
        : status === 'pending'
          ? Clock
          : status === 'syncing'
            ? RefreshCw
            : CloudOff;

  const tooltip =
    status === 'error' && errorMessage
      ? `${statusLabel} — ${errorMessage}`
      : lastSyncedAt
        ? t.cloudSync.lastSyncedAt.replace('{time}', formatDateTime(lastSyncedAt, lang))
        : t.cloudSync.neverSynced;

  return (
    <div className="inline-flex items-center gap-1.5 shrink-0">
      <span
        title={tooltip}
        className={cn(
          'hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-extrabold whitespace-nowrap',
          badgeTone
        )}
      >
        <StatusIcon
          className={cn('h-3.5 w-3.5 shrink-0', status === 'syncing' && 'animate-spin')}
        />
        <span>{statusLabel}</span>
        {status === 'pending' && pendingCount > 0 && (
          <span className="font-num tabular-nums opacity-90">({pendingCount})</span>
        )}
      </span>

      <button
        type="button"
        onClick={onSyncNow}
        disabled={status === 'syncing' || status === 'offline'}
        title={`${t.cloudSync.syncToCloudBtn} — ${tooltip}`}
        aria-label={t.cloudSync.syncToCloudBtn}
        className={cn(
          'inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border px-2.5 sm:px-3 text-xs font-extrabold transition-colors cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed',
          status === 'pending'
            ? 'border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] text-[var(--accent-volt)] hover:bg-[var(--accent-volt)] hover:text-[var(--accent-volt-ink)]'
            : 'border-[var(--border-strong)] bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:border-[var(--accent-cyan-border)] hover:text-[var(--accent-cyan)]'
        )}
      >
        <CloudUpload
          className={cn('h-4 w-4 shrink-0', status === 'syncing' && 'animate-pulse')}
        />
        <span className="hidden lg:inline whitespace-nowrap">{t.cloudSync.syncNowBtn}</span>
      </button>
    </div>
  );
};

interface CloudSyncSettingsCardProps {
  meta: CloudSyncMeta;
  status: CloudSyncStatus;
  pendingCount: number;
  closeoutsCount: number;
  transactionsCount: number;
  lang: Language;
  t: Translations;
  onSyncNow: () => void;
}

export const CloudSyncSettingsCard: React.FC<CloudSyncSettingsCardProps> = ({
  meta,
  status,
  pendingCount,
  closeoutsCount,
  transactionsCount,
  lang,
  t,
  onSyncNow,
}) => {
  const statusLabel =
    status === 'syncing'
      ? t.cloudSync.statusSyncing
      : status === 'offline'
        ? t.cloudSync.statusOffline
        : status === 'pending'
          ? t.cloudSync.statusPending
          : t.cloudSync.statusSynced;

  const toneClass =
    status === 'synced'
      ? 'border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] text-[var(--accent-volt)]'
      : status === 'pending'
        ? 'border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
        : status === 'syncing'
          ? 'border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)] text-[var(--accent-cyan)]'
          : 'border-[var(--border-strong)] bg-[var(--bg-surface-2)] text-[var(--text-muted)]';

  return (
    <Card className="border-t-[3px] border-t-[var(--accent-cyan)] overflow-hidden">
      <CardHeader className="pb-4 border-b border-[var(--border-line)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Cloud className="h-5 w-5 text-[var(--accent-cyan)]" />
              <span>{t.cloudSync.cardTitle}</span>
            </CardTitle>
            <CardDescription>{t.cloudSync.cardSubtitle}</CardDescription>
          </div>
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold whitespace-nowrap',
              toneClass
            )}
          >
            {status === 'synced' ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : status === 'offline' ? (
              <CloudOff className="h-3.5 w-3.5" />
            ) : status === 'syncing' ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Clock className="h-3.5 w-3.5" />
            )}
            <span>{statusLabel}</span>
          </span>
        </div>
      </CardHeader>

      <CardContent className="p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
          <div className="rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface-2)]/70 p-3.5">
            <p className="text-xs font-bold text-[var(--text-muted)]">{t.cloudSync.gymIdLabel}</p>
            <p className="font-mono font-extrabold text-[var(--text-primary)] mt-1" dir="ltr">
              {CLOUD_GYM_ID}
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface-2)]/70 p-3.5">
            <p className="text-xs font-bold text-[var(--text-muted)]">
              {t.cloudSync.lastSyncedAt.replace(
                '{time}',
                meta.lastSyncedAt ? formatDateTime(meta.lastSyncedAt, lang) : '—'
              )}
            </p>
            <p className="font-num tabular-nums text-xs font-bold text-[var(--accent-volt)] mt-1">
              {pendingCount > 0
                ? t.cloudSync.pendingCountHint.replace('{n}', String(pendingCount))
                : t.cloudSync.statusSynced}
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface-2)]/70 p-3.5">
            <p className="text-xs font-bold text-[var(--text-muted)]">{t.payments.title}</p>
            <p className="font-num tabular-nums text-sm font-extrabold text-[var(--text-primary)] mt-1">
              {t.cloudSync.recordsSummary
                .replace('{c}', String(closeoutsCount))
                .replace('{t}', String(transactionsCount))}
            </p>
            {meta.lastSyncedAt && (
              <p className="font-num tabular-nums text-xs font-semibold text-[var(--accent-cyan)] mt-1">
                {t.cloudSync.lastSyncedCountsLabel
                  .replace('{c}', String(meta.lastSyncedCloseouts))
                  .replace('{t}', String(meta.lastSyncedTransactions))}
              </p>
            )}
          </div>
        </div>

        {meta.lastError && (
          <p className="rounded-xl border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] px-3.5 py-2.5 text-xs font-bold text-[var(--accent-rose)]">
            {meta.lastError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-[var(--text-muted)]">{t.cloudSync.pinMemoryNote}</p>
          <Button
            size="lg"
            onClick={onSyncNow}
            disabled={status === 'syncing' || status === 'offline'}
          >
            <CloudUpload className={cn('h-4.5 w-4.5', status === 'syncing' && 'animate-pulse')} />
            <span>{status === 'syncing' ? t.cloudSync.statusSyncing : t.cloudSync.syncToCloudBtn}</span>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};
