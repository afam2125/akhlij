import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import type { AuditLogEntry, Language } from '@/types/gym';
import { formatDateTime } from '@/lib/business-logic';
import { fetchAuditLogsFromD1 } from '@/lib/d1-api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/select-native';
import { cn } from '@/lib/utils';

interface AuditLogViewProps {
  lang: Language;
}

function summarizeJson(raw: string | null): string {
  if (!raw) return '—';
  try {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    const entries = Object.entries(obj)
      .filter(([, v]) => v !== null && v !== undefined && v !== '')
      .slice(0, 5)
      .map(([k, v]) => `${k}: ${String(v)}`);
    return entries.length > 0 ? entries.join(' · ') : '—';
  } catch {
    return raw.slice(0, 140);
  }
}

export const AuditLogView: React.FC<AuditLogViewProps> = ({ lang }) => {
  const isAr = lang === 'ar';
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
            ? 'تعذر تحميل سجل التدقيق'
            : 'Impossible de charger le journal d’audit'
      );
    } finally {
      setLoading(false);
    }
  }, [actionFilter, roleFilter, demoFilter, fromDate, toDate, isAr]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const actionLabel = (action: string): string => {
    const map: Record<string, { ar: string; fr: string }> = {
      create: { ar: 'إنشاء', fr: 'Création' },
      update: { ar: 'تعديل', fr: 'Modification' },
      void: { ar: 'إلغاء', fr: 'Annulation' },
      unpaid: { ar: 'غير مدفوع', fr: 'Non payé' },
      partial: { ar: 'دفع جزئي', fr: 'Paiement partiel' },
      balance_settlement: { ar: 'تسوية رصيد', fr: 'Règlement solde' },
      price_override: { ar: 'تعديل ثمن', fr: 'Tarif modifié' },
      demo_purge: { ar: 'مسح تجريبي', fr: 'Purge test' },
      closeout: { ar: 'إغلاق صندوق', fr: 'Clôture' },
      json_export: { ar: 'تصدير JSON', fr: 'Export JSON' },
      excel_export: { ar: 'تصدير Excel', fr: 'Export Excel' },
      csv_export: { ar: 'تصدير CSV', fr: 'Export CSV' },
    };
    const found = map[action.toLowerCase()];
    return found ? (isAr ? found.ar : found.fr) : action;
  };

  const actionTone = (action: string): string => {
    const a = action.toLowerCase();
    if (a === 'void' || a === 'demo_purge' || a === 'unpaid') {
      return 'border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]';
    }
    if (a === 'balance_settlement' || a === 'closeout') {
      return 'border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)] text-[var(--accent-cyan)]';
    }
    if (a === 'partial' || a === 'price_override' || a.includes('export')) {
      return 'border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]';
    }
    return 'border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] text-[var(--accent-volt)]';
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-4 border-b border-[var(--border-line)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[var(--accent-cyan)]" />
                <span>{isAr ? 'سجل التدقيق (للقراءة فقط)' : 'Journal d’audit (lecture seule)'}</span>
              </CardTitle>
              <CardDescription className="mt-1">
                {isAr
                  ? 'سجل غير قابل للتعديل يوثق كل عملية إنشاء أو تعديل أو دفع جزئي أو تسوية رصيد أو تغيير ثمن أو إلغاء أو إغلاق صندوق.'
                  : 'Historique immuable retraçant chaque création, modification, paiement partiel, règlement, modification de tarif, annulation et clôture.'}
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void loadLogs();
              }}
              disabled={loading}
              className="h-10 rounded-xl"
            >
              <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
              <span>{isAr ? 'تحديث' : 'Actualiser'}</span>
            </Button>
          </div>
        </CardHeader>

        <CardContent className="pt-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <NativeSelect
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="w-44 rounded-xl"
              aria-label="Action"
            >
              <option value="all">{isAr ? 'كل الإجراءات' : 'Toutes actions'}</option>
              <option value="create">{actionLabel('create')}</option>
              <option value="update">{actionLabel('update')}</option>
              <option value="partial">{actionLabel('partial')}</option>
              <option value="unpaid">{actionLabel('unpaid')}</option>
              <option value="balance_settlement">{actionLabel('balance_settlement')}</option>
              <option value="price_override">{actionLabel('price_override')}</option>
              <option value="void">{actionLabel('void')}</option>
              <option value="closeout">{actionLabel('closeout')}</option>
              <option value="demo_purge">{actionLabel('demo_purge')}</option>
              <option value="json_export">{actionLabel('json_export')}</option>
              <option value="excel_export">{actionLabel('excel_export')}</option>
              <option value="csv_export">{actionLabel('csv_export')}</option>
            </NativeSelect>

            <NativeSelect
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'all' | 'owner' | 'gerant')}
              className="w-36 rounded-xl"
              aria-label="Role"
            >
              <option value="all">{isAr ? 'كل الأدوار' : 'Tous rôles'}</option>
              <option value="gerant">{isAr ? 'المسيّر' : 'Gérant'}</option>
              <option value="owner">{isAr ? 'المالك' : 'Propriétaire'}</option>
            </NativeSelect>

            <NativeSelect
              value={demoFilter}
              onChange={(e) => setDemoFilter(e.target.value as 'all' | '0' | '1')}
              className="w-40 rounded-xl"
              aria-label="Scope"
            >
              <option value="all">{isAr ? 'الكل (حقيقية وتجربة)' : 'Tout (réel + test)'}</option>
              <option value="0">{isAr ? 'بيانات حقيقية فقط' : 'Réelles uniquement'}</option>
              <option value="1">{isAr ? 'بيانات تدريبية فقط' : 'Test uniquement'}</option>
            </NativeSelect>

            <Input
              type="date"
              dir="ltr"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-40 h-10 rounded-xl font-num tabular-nums"
              aria-label="From date"
            />
            <Input
              type="date"
              dir="ltr"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-40 h-10 rounded-xl font-num tabular-nums"
              aria-label="To date"
            />
          </div>
        </CardContent>
      </Card>

      {error && (
        <div className="rounded-xl border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] px-4 py-3 text-sm font-bold text-[var(--accent-rose)]">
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
            {isAr ? 'لا توجد أحداث مطابقة في سجل التدقيق.' : 'Aucun événement correspondant.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[var(--bg-surface-2)] border-b border-[var(--border-line)] text-xs uppercase tracking-wide text-[var(--text-muted)]">
                <tr>
                  <th className="py-3 px-4 text-start font-bold">{isAr ? 'التاريخ' : 'Date'}</th>
                  <th className="py-3 px-4 text-start font-bold">{isAr ? 'الدور' : 'Rôle'}</th>
                  <th className="py-3 px-4 text-start font-bold">{isAr ? 'الإجراء' : 'Action'}</th>
                  <th className="py-3 px-4 text-start font-bold">{isAr ? 'النوع' : 'Entité'}</th>
                  <th className="py-3 px-4 text-start font-bold">{isAr ? 'التفاصيل' : 'Résumé'}</th>
                  <th className="py-3 px-4 text-start font-bold">{isAr ? 'الجهاز / IP' : 'Client'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-line)]">
                {logs.map((entry) => (
                  <tr
                    key={entry.id}
                    className="hover:bg-[var(--bg-surface-hover)]/70 transition-colors"
                  >
                    <td className="py-3 px-4 font-num tabular-nums text-xs text-[var(--text-secondary)] whitespace-nowrap">
                      {formatDateTime(entry.createdAt, lang)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap font-bold">
                      {entry.actorRole === 'owner'
                        ? isAr
                          ? 'المالك'
                          : 'Propriétaire'
                        : isAr
                          ? 'المسيّر'
                          : 'Gérant'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold',
                            actionTone(entry.action)
                          )}
                        >
                          {actionLabel(entry.action)}
                        </span>
                        {entry.isDemo && (
                          <span className="rounded-md border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-amber)]">
                            TEST
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-xs font-semibold text-[var(--text-secondary)]">
                      {entry.entityType}
                      {entry.entityId ? ` #${entry.entityId}` : ''}
                    </td>
                    <td className="py-3 px-4 text-xs text-[var(--text-muted)] max-w-[300px] truncate">
                      {summarizeJson(entry.summaryJson)}
                    </td>
                    <td
                      className="py-3 px-4 text-[11px] font-mono text-[var(--text-muted)] max-w-[200px] truncate"
                      dir="ltr"
                    >
                      {entry.ipOrUa || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};
