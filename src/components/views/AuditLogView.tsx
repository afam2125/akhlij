import React, { useCallback, useEffect, useState } from 'react';
import { ChevronDown, RefreshCw, ShieldCheck } from 'lucide-react';
import type { AuditLogEntry, Language } from '@/types/gym';
import { formatDateTime } from '@/lib/business-logic';
import { fetchAuditLogsFromD1 } from '@/lib/d1-api';
import {
  formatAuditActionFilterLabel,
  formatAuditActionLabel,
  formatAuditRoleLabel,
  formatAuditTargetAmount,
  formatRawAuditJson,
  getAuditAlertTone,
  hasRawAuditDetails,
} from '@/lib/audit-format';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/select-native';
import { cn } from '@/lib/utils';

interface AuditLogViewProps {
  lang: Language;
}

export const AuditLogView: React.FC<AuditLogViewProps> = ({ lang }) => {
  const isAr = lang === 'ar';
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const [actionFilter, setActionFilter] = useState<string>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | 'owner' | 'gerant'>('all');
  const [demoFilter, setDemoFilter] = useState<'all' | '0' | '1'>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchAuditLogsFromD1({
        action: actionFilter,
        role: roleFilter,
        isDemo: demoFilter,
        from: fromDate || undefined,
        to: toDate || undefined,
        limit: 200,
      });
      setLogs(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر تحميل سجل العمليات'
            : 'Impossible de charger le journal des opérations'
      );
    } finally {
      setLoading(false);
    }
  }, [actionFilter, roleFilter, demoFilter, fromDate, toDate, isAr]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-4 border-b border-[var(--border-line)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[var(--accent-volt)] shrink-0" />
                <span>{isAr ? 'سجل العمليات المحاسبية' : 'Journal comptable'}</span>
              </CardTitle>
              <CardDescription className="mt-1">
                {isAr
                  ? 'سجل للقراءة فقط يوثق جميع المداخيل والمصاريف والتعديلات والإلغاءات وإغلاقات الصندوق.'
                  : 'Historique en lecture seule retraçant les encaissements, dépenses, modifications, annulations et clôtures.'}
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void loadLogs();
              }}
              disabled={loading}
              className="h-10 rounded-xl shrink-0"
            >
              <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
              <span>{isAr ? 'تحديث' : 'Actualiser'}</span>
            </Button>
          </div>
        </CardHeader>

        <CardContent className="pt-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-center gap-2.5">
            <NativeSelect
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="w-full lg:w-48 rounded-xl"
              aria-label={isAr ? 'نوع العملية' : 'Type d’opération'}
            >
              <option value="all">{isAr ? 'كل العمليات' : 'Toutes les opérations'}</option>
              <option value="create">{formatAuditActionFilterLabel('create', lang)}</option>
              <option value="update">{formatAuditActionFilterLabel('update', lang)}</option>
              <option value="partial">{formatAuditActionFilterLabel('partial', lang)}</option>
              <option value="unpaid">{formatAuditActionFilterLabel('unpaid', lang)}</option>
              <option value="balance_settlement">
                {formatAuditActionFilterLabel('balance_settlement', lang)}
              </option>
              <option value="price_override">
                {formatAuditActionFilterLabel('price_override', lang)}
              </option>
              <option value="void">{formatAuditActionFilterLabel('void', lang)}</option>
              <option value="closeout">{formatAuditActionFilterLabel('closeout', lang)}</option>
              <option value="demo_purge">{formatAuditActionFilterLabel('demo_purge', lang)}</option>
              <option value="json_export">{formatAuditActionFilterLabel('json_export', lang)}</option>
              <option value="excel_export">
                {formatAuditActionFilterLabel('excel_export', lang)}
              </option>
              <option value="csv_export">{formatAuditActionFilterLabel('csv_export', lang)}</option>
            </NativeSelect>

            <NativeSelect
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'all' | 'owner' | 'gerant')}
              className="w-full lg:w-40 rounded-xl"
              aria-label={isAr ? 'الدور' : 'Rôle'}
            >
              <option value="all">{isAr ? 'كل الأدوار' : 'Tous les rôles'}</option>
              <option value="gerant">{formatAuditRoleLabel('gerant', lang)}</option>
              <option value="owner">{formatAuditRoleLabel('owner', lang)}</option>
            </NativeSelect>

            <NativeSelect
              value={demoFilter}
              onChange={(e) => setDemoFilter(e.target.value as 'all' | '0' | '1')}
              className="w-full lg:w-44 rounded-xl"
              aria-label={isAr ? 'نطاق البيانات' : 'Périmètre'}
            >
              <option value="all">{isAr ? 'الكل (حقيقية وتجريبية)' : 'Tout (réel et test)'}</option>
              <option value="0">{isAr ? 'بيانات حقيقية فقط' : 'Données réelles'}</option>
              <option value="1">{isAr ? 'بيانات تجريبية فقط' : 'Données test'}</option>
            </NativeSelect>

            <Input
              type="date"
              dir="ltr"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full lg:w-40 h-10 rounded-xl font-num tabular-nums"
              aria-label={isAr ? 'من تاريخ' : 'Du'}
            />
            <Input
              type="date"
              dir="ltr"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full lg:w-40 h-10 rounded-xl font-num tabular-nums"
              aria-label={isAr ? 'إلى تاريخ' : 'Au'}
            />
          </div>
        </CardContent>
      </Card>

      {error && (
        <div className="rounded-2xl border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] px-4 py-3 text-sm font-bold text-[var(--accent-rose)]">
          {error}
        </div>
      )}

      <Card className="overflow-hidden">
        {loading && logs.length === 0 ? (
          <div className="py-14 text-center text-sm font-semibold text-[var(--text-muted)]">
            {isAr ? 'جاري التحميل...' : 'Chargement...'}
          </div>
        ) : logs.length === 0 ? (
          <div className="py-14 text-center text-sm font-semibold text-[var(--text-muted)]">
            {isAr ? 'لا توجد عمليات مطابقة في السجل.' : 'Aucune opération correspondante.'}
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-line)]">
            {logs.map((entry) => {
              const tone = getAuditAlertTone(entry.action);
              const actionText = formatAuditActionLabel(entry.action, entry.entityType, lang);
              const roleText = formatAuditRoleLabel(entry.actorRole, lang);
              const { target, amountText, noteText } = formatAuditTargetAmount(entry, lang);
              const isExpanded = expandedId === entry.id;
              const canExpand = hasRawAuditDetails(entry);

              return (
                <div
                  key={entry.id}
                  className={cn(
                    'px-4 sm:px-5 py-3.5 transition-colors',
                    tone === 'danger' && 'bg-[var(--accent-rose-soft)]/35',
                    tone === 'warning' && 'bg-[var(--accent-amber-soft)]/35',
                    tone === 'neutral' && 'hover:bg-[var(--bg-surface-hover)]/50'
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm leading-snug">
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
                          <span className="font-semibold text-[var(--text-secondary)] break-words">
                            — {target}
                          </span>
                        )}
                        {amountText && (
                          <span
                            dir="ltr"
                            className="font-num tabular-nums text-[13px] font-black text-[var(--text-primary)]"
                          >
                            {amountText}
                          </span>
                        )}
                        {entry.isDemo && (
                          <span className="rounded-md border border-[var(--border-line)] bg-[var(--bg-surface-2)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-muted)]">
                            {isAr ? 'تجريبي' : 'Test'}
                          </span>
                        )}
                      </div>

                      {noteText && (
                        <p className="text-xs font-medium text-[var(--text-secondary)] break-words">
                          {noteText}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 pt-0.5">
                        <p
                          className="text-xs font-medium text-[var(--text-muted)] font-num tabular-nums"
                          dir="ltr"
                        >
                          {formatDateTime(entry.createdAt, lang)}
                        </p>

                        {canExpand && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedId((curr) => (curr === entry.id ? null : entry.id))
                            }
                            className="inline-flex items-center gap-1 text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                          >
                            <span>{isAr ? 'التفاصيل' : 'Détails'}</span>
                            <ChevronDown
                              className={cn(
                                'h-3.5 w-3.5 transition-transform duration-150',
                                isExpanded && 'rotate-180'
                              )}
                            />
                          </button>
                        )}
                      </div>
                    </div>

                    <span className="shrink-0 rounded-md border border-[var(--border-line)] bg-[var(--bg-surface-2)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-secondary)]">
                      {roleText}
                    </span>
                  </div>

                  {isExpanded && canExpand && (
                    <div
                      dir="ltr"
                      className="mt-3 rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface-2)]/80 p-3 space-y-1.5 text-xs text-[var(--text-secondary)]"
                    >
                      <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-[var(--text-muted)]">
                        <span>
                          {entry.action} · {entry.entityType}
                          {entry.entityId ? ` #${entry.entityId}` : ''}
                        </span>
                        {entry.ipOrUa && (
                          <span className="break-all">{entry.ipOrUa}</span>
                        )}
                      </div>
                      {entry.summaryJson && (
                        <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-all font-mono text-[11px] leading-relaxed text-[var(--text-secondary)]">
                          {formatRawAuditJson(entry.summaryJson)}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
};
