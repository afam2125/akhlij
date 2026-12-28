import React, { useEffect, useState } from 'react';
import { Ban } from 'lucide-react';
import { toast } from 'sonner';
import type { Language } from '@/types/gym';
import { voidRecordInD1 } from '@/lib/d1-api';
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

export interface VoidTarget {
  entityType: 'payment' | 'expense' | 'closeout';
  id: string;
  label: string;
}

interface VoidRecordDialogProps {
  target: VoidTarget | null;
  lang: Language;
  onOpenChange: (open: boolean) => void;
  onVoided: () => Promise<void>;
}

export const VoidRecordDialog: React.FC<VoidRecordDialogProps> = ({
  target,
  lang,
  onOpenChange,
  onVoided,
}) => {
  const isAr = lang === 'ar';
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (target) setReason('');
  }, [target]);

  if (!target) return null;

  const entityLabel =
    target.entityType === 'payment'
      ? isAr
        ? 'عملية الأداء'
        : 'paiement'
      : target.entityType === 'expense'
        ? isAr
          ? 'المصروف'
          : 'dépense'
        : isAr
          ? 'إغلاق الصندوق'
          : 'clôture de caisse';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed) return;
    setSubmitting(true);
    try {
      await voidRecordInD1({
        entityType: target.entityType,
        id: target.id,
        reason: trimmed,
      });
      toast.success(
        isAr
          ? 'تم إلغاء العملية وتسجيلها في سجل التدقيق'
          : 'Opération annulée et tracée dans le journal d’audit'
      );
      onOpenChange(false);
      await onVoided();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      toast.error(
        msg ||
          (isAr ? 'تعذر إلغاء العملية' : 'Impossible d’annuler cette opération')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={Boolean(target)} onOpenChange={onOpenChange}>
      <DialogContent className="no-print max-w-md" dir={isAr ? 'rtl' : 'ltr'}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[var(--accent-rose)]">
            <Ban className="h-5 w-5 shrink-0" />
            <span>
              {isAr ? `إلغاء ${entityLabel}` : `Annuler : ${entityLabel}`}
            </span>
          </DialogTitle>
          <DialogDescription>
            {isAr
              ? 'لا تُحذف العمليات المالية نهائياً. ستبقى ظاهرة كملغاة في السجل وتُستثنى من المجاميع المالية.'
              : 'Les opérations financières ne sont jamais supprimées définitivement. Elles restent visibles comme annulées et sont exclues des totaux.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface-2)] px-3.5 py-2.5 text-sm font-bold text-[var(--text-primary)]">
            {target.label}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="void-reason-input">
              {isAr ? 'سبب الإلغاء (إجباري)' : 'Motif d’annulation (obligatoire)'} *
            </Label>
            <Input
              id="void-reason-input"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                isAr
                  ? 'مثال: إدخال مكرر أو مبلغ خاطئ...'
                  : 'Ex : doublon ou erreur de montant...'
              }
              autoFocus
              required
              maxLength={300}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              {isAr ? 'تراجع' : 'Annuler'}
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={submitting || !reason.trim()}
            >
              {submitting
                ? isAr
                  ? 'جاري التنفيذ...'
                  : 'Validation...'
                : isAr
                  ? 'تأكيد الإلغاء'
                  : 'Confirmer l’annulation'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
