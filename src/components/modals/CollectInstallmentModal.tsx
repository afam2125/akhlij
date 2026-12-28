import React, { useEffect, useMemo, useState } from 'react';
import { Banknote, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import type {
  Language,
  MemberWithSummary,
  Payment,
  PaymentMethod,
  SportPlan,
} from '@/types/gym';
import type { Translations } from '@/lib/i18n';
import { formatMAD, roundMAD } from '@/lib/business-logic';
import { saveBalanceSettlementToD1 } from '@/lib/d1-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/select-native';
import { Drawer } from '@/components/ui/drawer';
import { MemberAvatar } from '@/components/shared/MemberAvatar';
import { PaymentStatusBadge } from '@/components/shared/StatusText';
import { cn } from '@/lib/utils';

interface CollectInstallmentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: MemberWithSummary | null;
  sportsPlans: SportPlan[];
  lang: Language;
  t: Translations;
  onCollected?: (
    payment: Payment & { id: number },
    member: MemberWithSummary
  ) => void | Promise<void>;
}

export const CollectInstallmentModal: React.FC<CollectInstallmentModalProps> = ({
  open,
  onOpenChange,
  member,
  sportsPlans,
  lang,
  t,
  onCollected,
}) => {
  const isAr = lang === 'ar';
  const [amountInput, setAmountInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [notes, setNotes] = useState('');
  const [isDemo, setIsDemo] = useState(false);
  const [saving, setSaving] = useState(false);

  const balanceDue = Math.max(0, roundMAD(member?.balanceDueMAD ?? 0));

  useEffect(() => {
    if (!open || !member) return;
    setAmountInput(String(balanceDue));
    setPaymentMethod('cash');
    setNotes('');
    setIsDemo(Boolean(member.isDemo));
  }, [open, member, balanceDue]);

  const linkedPlan = useMemo(() => {
    if (!member) return null;
    return (
      member.sportPlan ??
      sportsPlans.find((p) => p.id === (member.latestPayment?.sportPlanId ?? member.sportPlanId)) ??
      null
    );
  }, [member, sportsPlans]);

  if (!member) return null;

  const parsedAmount = Number(amountInput);
  const validNumber = Number.isFinite(parsedAmount) && parsedAmount > 0;
  const exceedsBalance = validNumber && roundMAD(parsedAmount) > balanceDue;
  const remainingAfter = validNumber
    ? Math.max(0, roundMAD(balanceDue - parsedAmount))
    : balanceDue;

  const chips: Array<{ label: string; value: number }> = [
    { label: '25%', value: Math.max(1, Math.round(balanceDue * 0.25)) },
    { label: '50%', value: Math.max(1, Math.round(balanceDue * 0.5)) },
    { label: '100%', value: balanceDue },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      toast.error(
        isAr
          ? 'يرجى إدخال مبلغ صحيح أكبر من 0 درهم'
          : 'Veuillez saisir un montant valide supérieur à 0 DH'
      );
      return;
    }
    if (roundMAD(parsedAmount) > balanceDue) {
      toast.error(
        isAr
          ? `لا يمكن تحصيل أكثر من الباقي في الذمة (${balanceDue} DH)`
          : `Le montant ne peut pas dépasser le reste à payer (${balanceDue} DH)`
      );
      return;
    }

    setSaving(true);
    try {
      const saved = await saveBalanceSettlementToD1({
        member,
        sportPlan: linkedPlan,
        amountMAD: roundMAD(parsedAmount),
        paymentMethod,
        notes: notes.trim() || undefined,
        isDemo,
        lang,
      });
      toast.success(
        isAr ? 'تم تحصيل الدفعة بنجاح' : 'Versement encaissé avec succès',
        {
          description: `${member.fullName} · ${formatMAD(parsedAmount)}`,
        }
      );
      await onCollected?.(saved, member);
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر تسجيل الدفعة'
            : 'Erreur lors de l’encaissement'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      dir={isAr ? 'rtl' : 'ltr'}
      size="md"
      title={isAr ? 'تحصيل دفعة / تسوية الرصيد' : 'Encaisser un versement'}
      description={
        isAr
          ? 'سجّل أي مبلغ جزئي أو كامل من الباقي في الذمة.'
          : 'Enregistrez n’importe quel acompte partiel ou le solde complet.'
      }
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <Button type="button" variant="outline" size="touch" onClick={() => onOpenChange(false)}>
            {t.common.cancel}
          </Button>
          <Button
            type="submit"
            form="collect-installment-form"
            size="touch"
            disabled={saving || !validNumber || exceedsBalance || balanceDue <= 0}
          >
            <Banknote className="h-4.5 w-4.5" />
            <span>{isAr ? 'تأكيد التحصيل' : 'Confirmer l’encaissement'}</span>
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Member summary card */}
        <div className="flex items-center gap-3.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-line)] p-3.5">
          <MemberAvatar
            name={member.fullName}
            photoBase64={member.photoBase64}
            colorBadge={linkedPlan?.colorBadge ?? 'amber'}
            size="md"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-base font-extrabold text-[var(--text-primary)] truncate">
                {member.fullName}
              </p>
              <PaymentStatusBadge
                status={member.paymentStatus}
                balanceDueMAD={balanceDue}
                lang={lang}
              />
            </div>
            <p className="text-xs font-num tabular-nums text-[var(--text-muted)]">
              {member.memberCode}
            </p>
          </div>
        </div>

        {/* Balance breakdown */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-line)] px-3 py-2.5">
            <p className="text-[11px] font-bold text-[var(--text-muted)]">
              {isAr ? 'ثمن الاشتراك' : 'Prix convenu'}
            </p>
            <p className="font-num tabular-nums text-sm sm:text-base font-extrabold text-[var(--text-primary)] mt-0.5">
              {formatMAD(member.activePlanPriceMAD)}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-line)] px-3 py-2.5">
            <p className="text-[11px] font-bold text-[var(--text-muted)]">
              {isAr ? 'المدفوع مسبقاً' : 'Déjà payé'}
            </p>
            <p className="font-num tabular-nums text-sm sm:text-base font-extrabold text-[var(--accent-volt)] mt-0.5">
              {formatMAD(member.activeAmountPaidMAD)}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--accent-rose-soft)] border border-[var(--accent-rose-border)] px-3 py-2.5">
            <p className="text-[11px] font-bold text-[var(--accent-rose)]">
              {isAr ? 'الباقي في الذمة' : 'Reste à payer'}
            </p>
            <p className="font-num tabular-nums text-sm sm:text-base font-extrabold text-[var(--accent-rose)] mt-0.5">
              {formatMAD(balanceDue)}
            </p>
          </div>
        </div>

        <form id="collect-installment-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="collect-amount">
                {isAr ? 'المبلغ المحصّل الآن (DH)' : 'Montant encaissé maintenant (DH)'}
              </Label>
              <div className="flex items-center gap-1.5">
                {chips.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => setAmountInput(String(Math.min(balanceDue, chip.value)))}
                    className={cn(
                      'rounded-lg border px-2.5 py-1 text-xs font-extrabold transition-colors cursor-pointer font-num tabular-nums',
                      roundMAD(Number(amountInput)) === Math.min(balanceDue, chip.value)
                        ? 'border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] text-[var(--accent-volt)]'
                        : 'border-[var(--border-strong)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    )}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>
            <Input
              id="collect-amount"
              type="number"
              min="0.01"
              max={balanceDue}
              step="any"
              dir="ltr"
              className="font-num tabular-nums text-start text-xl font-extrabold h-12"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              required
            />
            {exceedsBalance && (
              <p className="text-xs font-bold text-[var(--accent-rose)]">
                {isAr
                  ? `المبلغ يتجاوز الباقي في الذمة (${balanceDue} DH)`
                  : `Le montant dépasse le reste dû (${balanceDue} DH)`}
              </p>
            )}
          </div>

          {/* Live remaining balance indicator */}
          <div
            className={cn(
              'flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-bold',
              remainingAfter === 0 && validNumber && !exceedsBalance
                ? 'border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] text-[var(--accent-volt)]'
                : 'border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
            )}
          >
            <span className="inline-flex items-center gap-2">
              {remainingAfter === 0 && validNumber && !exceedsBalance && (
                <CheckCircle2 className="h-4.5 w-4.5 shrink-0" />
              )}
              <span>
                {remainingAfter === 0 && validNumber && !exceedsBalance
                  ? isAr
                    ? 'الحالة بعد الدفعة: خالص بالكامل'
                    : 'Statut après versement : Soldé'
                  : isAr
                    ? 'الباقي بعد هذه الدفعة'
                    : 'Reste après ce versement'}
              </span>
            </span>
            <span className="font-num tabular-nums text-base font-extrabold" dir="ltr">
              {Math.round(remainingAfter).toLocaleString('en-US')} DH
            </span>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="collect-method">{t.renewal.methodLabel}</Label>
            <NativeSelect
              id="collect-method"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
            >
              <option value="cash">{t.methods.cash}</option>
              <option value="transfer">{t.methods.transfer}</option>
              <option value="association_fee">{t.methods.association_fee}</option>
            </NativeSelect>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="collect-notes">
              {t.common.notes}{' '}
              <span className="text-[var(--text-muted)]">({t.common.optional})</span>
            </Label>
            <Input
              id="collect-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={isAr ? 'مثال: الدفعة الثانية نقداً' : 'Ex: 2e tranche en espèces'}
            />
          </div>

          <label className="flex items-center gap-2.5 rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)]/50 px-3.5 py-2.5 text-xs font-bold text-[var(--text-primary)] cursor-pointer">
            <input
              type="checkbox"
              checked={isDemo}
              onChange={(e) => setIsDemo(e.target.checked)}
              className="h-4 w-4 rounded accent-[var(--accent-amber)] shrink-0"
            />
            <span>
              {isAr
                ? 'عملية تدريبية / تجربة (TEST)'
                : 'Opération de test / formation (TEST)'}
            </span>
          </label>
        </form>
      </div>
    </Drawer>
  );
};
