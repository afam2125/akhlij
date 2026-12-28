import React from 'react';
import { Cloud, CloudOff, RefreshCw } from 'lucide-react';
import type { Language } from '@/types/gym';
import { formatDateTime } from '@/lib/business-logic';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface CloudSyncBadgeProps {
  loading: boolean;
  error: string | null;
  lastLoadedAt: string | null;
  lang: Language;
  onRefresh: () => void;
}

export const CloudSyncBadge: React.FC<CloudSyncBadgeProps> = ({
  loading,
  error,
  lastLoadedAt,
  lang,
  onRefresh,
}) => {
  const isAr = lang === 'ar';
  const statusLabel = loading
    ? isAr
      ? 'جاري...'
      : 'Chargement...'
    : error
      ? isAr
        ? 'غير متصل'
        : 'Hors ligne'
      : isAr
        ? 'متصل بالخادم'
        : 'Connecté';

  const toneClass = loading
    ? 'border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)] text-[var(--accent-cyan)]'
    : error
      ? 'border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]'
      : 'border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] text-[var(--accent-volt)]';

  const Icon = loading ? RefreshCw : error ? CloudOff : Cloud;

  const tooltip = error
    ? error
    : lastLoadedAt
      ? `${isAr ? 'آخر تحديث' : 'Actualisé'} : ${formatDateTime(lastLoadedAt, lang)}`
      : isAr
        ? 'البيانات محفوظة ومزامَنة تلقائياً مع حساب القاعة.'
        : 'Les données sont enregistrées et synchronisées automatiquement.';

  return (
    <button
      type="button"
      onClick={onRefresh}
      disabled={loading}
      title={tooltip}
      aria-label={isAr ? 'تحديث البيانات' : 'Actualiser les données'}
      className={cn(
        'inline-flex h-10 items-center gap-1.5 rounded-full border px-3 text-xs font-extrabold whitespace-nowrap transition-opacity cursor-pointer shrink-0 hover:opacity-85 disabled:opacity-60 disabled:cursor-not-allowed',
        toneClass
      )}
    >
      <Icon className={cn('h-3.5 w-3.5 shrink-0', loading && 'animate-spin')} />
      <span>{statusLabel}</span>
    </button>
  );
};

interface D1StatusCardProps {
  loading: boolean;
  error: string | null;
  lastLoadedAt: string | null;
  closeoutsCount: number;
  transactionsCount: number;
  lang: Language;
  showDiagnostics?: boolean;
  onRefresh: () => void;
}

export const D1StatusCard: React.FC<D1StatusCardProps> = ({
  loading,
  error,
  lastLoadedAt,
  closeoutsCount,
  transactionsCount,
  lang,
  showDiagnostics = false,
  onRefresh,
}) => {
  const isAr = lang === 'ar';

  return (
    <Card className="border-t-[3px] border-t-[var(--accent-cyan)] overflow-hidden">
      <CardHeader className="pb-4 border-b border-[var(--border-line)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Cloud className="h-5 w-5 text-[var(--accent-cyan)]" />
              <span>{isAr ? 'متصل بالخادم' : 'Connecté'}</span>
            </CardTitle>
            <CardDescription>
              {isAr
                ? 'البيانات محفوظة ومزامَنة تلقائياً مع حساب القاعة.'
                : 'Les données sont enregistrées et synchronisées automatiquement.'}
            </CardDescription>
          </div>
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold whitespace-nowrap',
              error
                ? 'border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]'
                : 'border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] text-[var(--accent-volt)]'
            )}
          >
            {loading ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : error ? (
              <CloudOff className="h-3.5 w-3.5" />
            ) : (
              <Cloud className="h-3.5 w-3.5" />
            )}
            <span>
              {loading
                ? isAr ? 'جاري التحديث...' : 'Chargement...'
                : error
                  ? isAr ? 'تعذر الاتصال' : 'Indisponible'
                  : isAr ? 'متصل بالخادم' : 'Connecté'}
            </span>
          </span>
        </div>
      </CardHeader>

      <CardContent className="p-5 space-y-4">
        {showDiagnostics && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <div className="rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface-2)]/70 p-3.5">
              <p className="text-xs font-bold text-[var(--text-muted)]">
                {isAr ? 'حساب القاعة' : 'Compte salle'}
              </p>
              <p className="font-mono font-extrabold text-[var(--text-primary)] mt-1" dir="ltr">
                akhlij
              </p>
            </div>

            <div className="rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface-2)]/70 p-3.5">
              <p className="text-xs font-bold text-[var(--text-muted)]">
                {isAr ? 'آخر تحديث' : 'Dernière actualisation'}
              </p>
              <p className="font-num tabular-nums text-xs font-bold text-[var(--accent-volt)] mt-1">
                {lastLoadedAt ? formatDateTime(lastLoadedAt, lang) : '—'}
              </p>
            </div>

            <div className="rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface-2)]/70 p-3.5">
              <p className="text-xs font-bold text-[var(--text-muted)]">
                {isAr ? 'ملخص السجلات' : 'Résumé des données'}
              </p>
              <p className="font-num tabular-nums text-sm font-extrabold text-[var(--text-primary)] mt-1">
                {closeoutsCount} {isAr ? 'إغلاق' : 'clôtures'} · {transactionsCount} {isAr ? 'عملية' : 'opérations'}
              </p>
            </div>
          </div>
        )}

        {error && (
          <p className="rounded-xl border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] px-3.5 py-2.5 text-xs font-bold text-[var(--accent-rose)]">
            {error}
          </p>
        )}

        <div className="flex justify-end pt-1">
          <Button size="lg" onClick={onRefresh} disabled={loading}>
            <RefreshCw className={cn('h-4.5 w-4.5', loading && 'animate-spin')} />
            <span>{isAr ? 'تحديث الآن' : 'Actualiser maintenant'}</span>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};
