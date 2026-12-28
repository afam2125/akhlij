import React, { useEffect, useState } from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { DemoCounts, Language } from '@/types/gym';
import { purgeDemoDataInD1 } from '@/lib/d1-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface PurgeDemoDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  demoCounts: DemoCounts;
  lang: Language;
  onPurged: () => Promise<void>;
}

export const PurgeDemoDialog: React.FC<PurgeDemoDialogProps> = ({
  open,
  onOpenChange,
  demoCounts,
  lang,
  onPurged,
}) => {
  const isAr = lang === 'ar';
  const [typedCount, setTypedCount] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) setTypedCount('');
  }, [open]);

  const expected = demoCounts.total;
  const matchesCount = expected > 0 && Number(typedCount.trim()) === expected;

  const handlePurge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchesCount) return;
    setSubmitting(true);
    try {
      const result = await purgeDemoDataInD1(expected);
      toast.success(
        isAr
          ? `تم مسح ${result.deleted.total} سجل تدريبي بأمان`
          : `${result.deleted.total} enregistrement(s) de test supprimé(s) avec succès`
      );
      onOpenChange(false);
      await onPurged();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر مسح البيانات التدريبية'
            : 'Erreur lors de la purge'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const rows: Array<{ label: string; count: number }> = [
    { label: isAr ? 'منخرطو التجربة' : 'Adhérents de test', count: demoCounts.members },
    { label: isAr ? 'أداءات التجربة' : 'Paiements de test', count: demoCounts.payments },
    { label: isAr ? 'مصاريف التجربة' : 'Dépenses de test', count: demoCounts.expenses },
    { label: isAr ? 'حضور التجربة' : 'Pointages de test', count: demoCounts.checkins },
    { label: isAr ? 'إغلاقات التجربة' : 'Clôtures de test', count: demoCounts.closeouts },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="no-print max-w-md" dir={isAr ? 'rtl' : 'ltr'}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[var(--accent-amber)]">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <span>
              {isAr ? 'مسح البيانات التدريبية (TEST)' : 'Purger les données de test'}
            </span>
          </DialogTitle>
          <DialogDescription>
            {isAr
              ? 'سيتم حذف السجلات المعلّمة كتجريبية فقط مع الحفاظ التام على جميع البيانات الحقيقية للقاعة.'
              : 'Seules les lignes marquées comme données de test seront supprimées. Les données réelles de la salle ne seront jamais touchées.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handlePurge} className="space-y-4">
          <div className="rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface-2)] divide-y divide-[var(--border-line)] text-sm">
            {rows.map((r) => (
              <div key={r.label} className="flex items-center justify-between px-3.5 py-2">
                <span className="text-[var(--text-secondary)]">{r.label}</span>
                <span className="font-num tabular-nums font-bold text-[var(--text-primary)]">
                  {r.count}
                </span>
              </div>
            ))}
            <div className="flex items-center justify-between px-3.5 py-2.5 bg-[var(--accent-amber-soft)]/50">
              <span className="font-extrabold text-[var(--text-primary)]">
                {isAr ? 'المجموع المراد حذفه' : 'Total à supprimer'}
              </span>
              <span className="font-num tabular-nums text-base font-extrabold text-[var(--accent-amber)]">
                {expected}
              </span>
            </div>
          </div>

          {expected === 0 ? (
            <p className="text-sm font-semibold text-[var(--text-muted)] text-center py-2">
              {isAr ? 'لا توجد أي بيانات تدريبية حالياً.' : 'Aucune donnée de test à purger.'}
            </p>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="purge-confirm-count">
                {isAr
                  ? `للتأكيد، اكتب الرقم ${expected} بالضبط`
                  : `Pour confirmer, saisissez exactement ${expected}`}
              </Label>
              <Input
                id="purge-confirm-count"
                type="number"
                dir="ltr"
                value={typedCount}
                onChange={(e) => setTypedCount(e.target.value)}
                placeholder={String(expected)}
                className="font-num tabular-nums text-start font-extrabold text-lg"
                autoFocus
                required
              />
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              {isAr ? 'إلغاء' : 'Annuler'}
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={submitting || !matchesCount}
            >
              <Trash2 className="h-4 w-4" />
              <span>
                {submitting
                  ? isAr
                    ? 'جاري المسح...'
                    : 'Suppression...'
                  : isAr
                    ? 'مسح بيانات التجربة'
                    : 'Purger les données test'}
              </span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
