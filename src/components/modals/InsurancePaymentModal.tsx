import React, { useEffect, useState } from 'react';
import { CheckCircle2, Receipt, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import type { Language, Member, MemberWithSummary, Payment } from '@/types/gym';
import { formatMAD, roundMAD, todayISO } from '@/lib/business-logic';
import {
  DEFAULT_INSURANCE_FEE_MAD,
  computeNextInsurancePaidUntil,
  formatInsuranceDateSlash,
  getInsuranceStatus,
} from '@/lib/insurance';
import { recordInsurancePaymentInD1 } from '@/lib/d1-api';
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

interface InsurancePaymentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: MemberWithSummary | null;
  lang: Language;
  onSaved: (payment: Payment, updatedMember: Member) => Promise<void> | void;
  onSendReceipt: (payment: Payment, updatedMember: Member) => void;
}

export const InsurancePaymentModal: React.FC<InsurancePaymentModalProps> = ({
  open,
  onOpenChange,
  member,
  lang,
  onSaved,
  onSendReceipt,
}) => {
  const isAr = lang === 'ar';
  const [amountInput, setAmountInput] = useState<string>(String(DEFAULT_INSURANCE_FEE_MAD));
  const [paymentDate, setPaymentDate] = useState<string>(todayISO());
  const [note, setNote] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [savedResult, setSavedResult] = useState<{
    payment: Payment;
    updatedMember: Member;
    insurancePaidUntil: string;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    setAmountInput(String(DEFAULT_INSURANCE_FEE_MAD));
    setPaymentDate(todayISO());
    setNote('');
    setSavedResult(null);
  }, [open, member?.id]);

  if (!member) return null;

  const statusInfo = getInsuranceStatus(member.insurancePaidUntil);
  const nextExpiry = computeNextInsurancePaidUntil(member.insurancePaidUntil, paymentDate);
  const nextExpirySlash = formatInsuranceDateSlash(nextExpiry) ?? nextExpiry;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = Number(amountInput);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      toast.error(
        isAr
          ? 'المرجو إدخال مبلغ تأمين صحيح'
          : 'Veuillez saisir un montant valide'
      );
      return;
    }

    setSaving(true);
    try {
      const result = await recordInsurancePaymentInD1({
        memberId: member.id,
        amountMAD: roundMAD(parsedAmount),
        paymentDate: paymentDate || todayISO(),
        note: note.trim() || undefined,
        isDemo: Boolean(member.isDemo),
      });

      const updatedMember: Member = {
        ...member,
        insurancePaidUntil: result.insurancePaidUntil,
      };

      toast.success(
        isAr ? 'تم تسجيل التأمين السنوي بنجاح' : 'Assurance annuelle enregistrée',
        {
          description: `${member.fullName} · ${formatMAD(result.payment.amountMAD)}`,
        }
      );

      setSavedResult({
        payment: result.payment,
        updatedMember,
        insurancePaidUntil: result.insurancePaidUntil,
      });

      await onSaved(result.payment, updatedMember);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر تسجيل التأمين السنوي'
            : 'Erreur lors de l’enregistrement'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir={isAr ? 'rtl' : 'ltr'} className="no-print max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[var(--accent-emerald)] shrink-0" />
            <span>
              {isAr ? 'دفع / تجديد التأمين السنوي' : 'Payer / Renouveler l’assurance'}
            </span>
          </DialogTitle>
          <DialogDescription>
            {member.fullName}{' '}
            <span className="font-num tabular-nums font-semibold" dir="ltr">
              ({member.memberCode})
            </span>
          </DialogDescription>
        </DialogHeader>

        {savedResult ? (
          <div className="space-y-4 py-1">
            <div className="rounded-2xl border border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)]/50 p-4 space-y-2 text-center">
              <CheckCircle2 className="h-9 w-9 mx-auto text-[var(--accent-emerald)]" />
              <p className="text-base font-extrabold text-[var(--text-primary)]">
                {isAr
                  ? 'تم تحديث التأمين السنوي بنجاح'
                  : 'Assurance annuelle mise à jour'}
              </p>
              <p className="text-xs sm:text-sm font-bold text-[var(--text-secondary)]">
                {isAr ? 'صالح إلى غاية' : 'Valide jusqu’au'}:{' '}
                <span
                  dir="ltr"
                  className="font-num tabular-nums font-extrabold text-[var(--accent-emerald)]"
                >
                  {formatInsuranceDateSlash(savedResult.insurancePaidUntil)}
                </span>
              </p>
            </div>

            <DialogFooter className="gap-2 sm:justify-between">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                {isAr ? 'إغلاق' : 'Fermer'}
              </Button>
              <Button
                type="button"
                onClick={() => {
                  onOpenChange(false);
                  onSendReceipt(savedResult.payment, savedResult.updatedMember);
                }}
              >
                <Receipt className="h-4 w-4" />
                <span>{isAr ? 'إرسال الوصل' : 'Envoyer le reçu'}</span>
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="ins-amount">
                  {isAr ? 'المبلغ (DH)' : 'Montant (DH)'} *
                </Label>
                <Input
                  id="ins-amount"
                  type="number"
                  min="0"
                  step="any"
                  dir="ltr"
                  className="font-num tabular-nums text-start text-lg font-extrabold h-11"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ins-date">
                  {isAr ? 'تاريخ الأداء' : 'Date de paiement'} *
                </Label>
                <Input
                  id="ins-date"
                  type="date"
                  dir="ltr"
                  className="font-num tabular-nums text-start h-11"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ins-note">
                {isAr ? 'ملاحظة' : 'Note'}{' '}
                <span className="text-[var(--text-muted)]">
                  ({isAr ? 'اختياري' : 'optionnel'})
                </span>
              </Label>
              <Input
                id="ins-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  isAr ? 'مثال: تأمين موسم جديد' : 'Ex : Assurance nouvelle saison'
                }
              />
            </div>

            <div className="rounded-xl border border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)]/40 px-3.5 py-2.5 text-xs sm:text-sm space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[var(--text-secondary)]">
                  {isAr ? 'التاريخ الحالي:' : 'Échéance actuelle :'}
                </span>
                <span dir="ltr" className="font-num tabular-nums font-bold text-[var(--text-primary)]">
                  {statusInfo.formattedDate ?? (isAr ? 'غير مسجل' : 'Non enregistrée')}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[var(--accent-emerald)]">
                  {isAr ? 'الصلاحية الجديدة (+1 سنة):' : 'Nouvelle échéance (+1 an) :'}
                </span>
                <span
                  dir="ltr"
                  className="font-num tabular-nums font-extrabold text-[var(--accent-emerald)]"
                >
                  {nextExpirySlash}
                </span>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                {isAr ? 'إلغاء' : 'Annuler'}
              </Button>
              <Button type="submit" disabled={saving}>
                {saving
                  ? isAr
                    ? 'جاري الحفظ...'
                    : 'Enregistrement...'
                  : isAr
                    ? 'تأكيد وحفظ التأمين'
                    : 'Confirmer le paiement'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
};
