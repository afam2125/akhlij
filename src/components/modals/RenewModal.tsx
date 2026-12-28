import React, { useEffect, useMemo, useState } from 'react';
import { CalendarCheck2, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import type {
  Language,
  MemberWithSummary,
  Payment,
  PaymentMethod,
  PlanDuration,
  SportPlan,
} from '@/types/gym';
import type { Translations } from '@/lib/i18n';
import {
  DURATION_ORDER,
  calculateEndDate,
  formatDisplayDate,
  getPriceForDuration,
  getSmartRenewalStartDate,
  getSportDisplayName,
  roundMAD,
  todayISO,
} from '@/lib/business-logic';
import { saveMemberToD1, savePaymentToD1 } from '@/lib/d1-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/select-native';
import { Drawer } from '@/components/ui/drawer';
import { MemberAvatar } from '@/components/shared/MemberAvatar';
import { AgeBadge, StatusText } from '@/components/shared/StatusText';
import { cn } from '@/lib/utils';

interface RenewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: MemberWithSummary | null;
  sportsPlans: SportPlan[];
  lang: Language;
  t: Translations;
  onRenewed?: (payment: Payment & { id: number }, member: MemberWithSummary) => void | Promise<void>;
}

export const RenewModal: React.FC<RenewModalProps> = ({
  open,
  onOpenChange,
  member,
  sportsPlans,
  lang,
  t,
  onRenewed,
}) => {
  const isAr = lang === 'ar';
  const availablePlans = useMemo(
    () => sportsPlans.filter((p) => p.isActive || p.id === member?.sportPlanId),
    [sportsPlans, member?.sportPlanId]
  );

  const [sportPlanId, setSportPlanId] = useState<number>(availablePlans[0]?.id ?? 0);
  const [planDuration, setPlanDuration] = useState<PlanDuration>('monthly');
  const [planPriceInput, setPlanPriceInput] = useState<string>('150');
  const [priceOverrideReason, setPriceOverrideReason] = useState<string>('');
  const [paidNowInput, setPaidNowInput] = useState<string>('150');
  const [paidNowTouched, setPaidNowTouched] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [startDate, setStartDate] = useState(todayISO());
  const [notes, setNotes] = useState('');
  const [isDemo, setIsDemo] = useState(false);
  const [saving, setSaving] = useState(false);

  const isCurrentlyActiveOrExpiring =
    member?.latestPayment?.endDate ? member.latestPayment.endDate >= todayISO() : false;

  useEffect(() => {
    if (!open || !member) return;
    const defaultPlan =
      availablePlans.find((p) => p.id === (member.latestPayment?.sportPlanId ?? member.sportPlanId)) ??
      availablePlans[0] ??
      null;
    const defaultPrice = String(getPriceForDuration(defaultPlan, 'monthly'));
    setSportPlanId(defaultPlan?.id ?? member.sportPlanId);
    setPlanDuration('monthly');
    setPlanPriceInput(defaultPrice);
    setPriceOverrideReason('');
    setPaidNowInput(defaultPrice);
    setPaidNowTouched(false);
    setPaymentMethod('cash');
    setStartDate(getSmartRenewalStartDate(member.latestPayment?.endDate));
    setNotes('');
    setIsDemo(Boolean(member.isDemo));
  }, [open, member, availablePlans]);

  const selectedPlan = useMemo(
    () => availablePlans.find((p) => p.id === sportPlanId) ?? availablePlans[0] ?? null,
    [availablePlans, sportPlanId]
  );

  if (!member) return null;

  const officialPrice = roundMAD(getPriceForDuration(selectedPlan, planDuration));
  const effectivePlanPrice = Math.max(
    0,
    Number.isFinite(Number(planPriceInput)) ? roundMAD(Number(planPriceInput)) : 0
  );
  const priceOverridden = effectivePlanPrice !== officialPrice;
  const paidNowNum = Number(paidNowInput);
  const safePaidNow = Number.isFinite(paidNowNum) ? roundMAD(paidNowNum) : 0;
  const remainingDue = Math.max(0, roundMAD(effectivePlanPrice - Math.max(0, safePaidNow)));
  const isPartialOrUnpaid = remainingDue > 0;
  const endDate = calculateEndDate(startDate, planDuration);

  const applyPlanPrice = (price: number) => {
    const str = String(roundMAD(price));
    setPlanPriceInput(str);
    setPriceOverrideReason('');
    setPaidNowInput(str);
    setPaidNowTouched(false);
  };

  const handlePlanChange = (nextPlanId: number) => {
    setSportPlanId(nextPlanId);
    const plan = availablePlans.find((p) => p.id === nextPlanId);
    applyPlanPrice(getPriceForDuration(plan, planDuration));
  };

  const handleDurationChange = (nextDur: PlanDuration) => {
    setPlanDuration(nextDur);
    applyPlanPrice(getPriceForDuration(selectedPlan, nextDur));
  };

  const handlePlanPriceChange = (val: string) => {
    setPlanPriceInput(val);
    const nextPrice = Number(val);
    if (Number.isFinite(nextPrice) && nextPrice >= 0 && !paidNowTouched) {
      setPaidNowInput(String(roundMAD(nextPrice)));
    }
  };

  const quickPaidChips = [
    { label: '0 DH', value: 0 },
    { label: '50%', value: Math.round(effectivePlanPrice * 0.5) },
    { label: '100%', value: effectivePlanPrice },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPlanPrice = Number(planPriceInput);
    const parsedPaid = Number(paidNowInput);

    if (!Number.isFinite(parsedPlanPrice) || parsedPlanPrice < 0) {
      toast.error(isAr ? 'ثمن الاشتراك غير صالح' : 'Prix de l’abonnement invalide');
      return;
    }
    if (!Number.isFinite(parsedPaid) || parsedPaid < 0) {
      toast.error(
        isAr ? 'المبلغ المدفوع لا يمكن أن يكون سالباً' : 'Le montant payé ne peut pas être négatif'
      );
      return;
    }
    if (roundMAD(parsedPaid) > roundMAD(parsedPlanPrice)) {
      toast.error(
        isAr
          ? `المبلغ المدفوع لا يمكن أن يتجاوز ثمن الاشتراك (${roundMAD(parsedPlanPrice)} DH)`
          : `Le montant payé ne peut pas dépasser le prix convenu (${roundMAD(parsedPlanPrice)} DH)`
      );
      return;
    }
    if (roundMAD(parsedPlanPrice) !== officialPrice && !priceOverrideReason.trim()) {
      toast.error(
        isAr
          ? 'يرجى كتابة سبب تعديل الثمن الرسمي للاشتراك'
          : 'Veuillez indiquer le motif de modification du tarif'
      );
      return;
    }
    if (roundMAD(parsedPaid) < roundMAD(parsedPlanPrice) && !notes.trim()) {
      toast.error(
        isAr
          ? 'يرجى كتابة ملاحظة أو سبب عند الدفع الجزئي أو غير المدفوع'
          : 'Une note/motif est obligatoire en cas de paiement partiel ou non payé'
      );
      return;
    }

    setSaving(true);
    try {
      const finalPlanId = selectedPlan?.id ?? member.sportPlanId;
      const finalPlanPrice = roundMAD(parsedPlanPrice);
      const finalPaid = roundMAD(parsedPaid);
      const paymentId = Date.now();
      const paymentCloudId = `payment-${paymentId}`;
      const subscriptionId = `sub-${member.id}-${paymentId}`;

      const payment: Payment = {
        id: paymentId,
        cloudId: paymentCloudId,
        memberId: member.id,
        sportPlanId: finalPlanId,
        planDuration,
        amountMAD: finalPaid,
        paymentMethod,
        startDate,
        endDate,
        paidAt: new Date().toISOString(),
        notes: notes.trim() || undefined,
        paymentType: finalPaid >= finalPlanPrice ? 'FULL' : 'PARTIAL',
        subscriptionId,
        planPriceMAD: finalPlanPrice,
        standardPlanPriceMAD: officialPrice,
        priceOverrideReason: priceOverridden ? priceOverrideReason.trim() : undefined,
        isDemo,
        demoBatch: isDemo ? member.demoBatch || `manual-${todayISO()}` : null,
      };
      const savedPayment = await savePaymentToD1(payment, member, selectedPlan, lang);
      await saveMemberToD1({ ...member, sportPlanId: finalPlanId, status: 'active' });
      toast.success(t.renewal.renewedToast, {
        description: `${member.fullName} · ${formatDisplayDate(startDate, lang)} → ${formatDisplayDate(endDate, lang)}`,
      });
      await onRenewed?.(savedPayment, member);
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isAr
            ? 'حدث خطأ أثناء تجديد الاشتراك'
            : 'Erreur lors du renouvellement'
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
      title={t.renewal.title}
      description={t.renewal.subtitle}
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <Button type="button" variant="outline" size="touch" onClick={() => onOpenChange(false)}>
            {t.common.cancel}
          </Button>
          <Button type="submit" form="renew-drawer-form" size="touch" disabled={saving}>
            {t.renewal.confirmRenewal}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-line)] p-3.5">
          <MemberAvatar
            name={member.fullName}
            photoBase64={member.photoBase64}
            colorBadge={selectedPlan?.colorBadge ?? 'emerald'}
            size="md"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2">
              <p className="text-base font-extrabold text-[var(--text-primary)] truncate">
                {member.fullName}
              </p>
              <AgeBadge ageGroup={member.ageGroup} t={t} />
            </div>
            <div className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
              <span className="font-num tabular-nums">{member.memberCode}</span>
              <span aria-hidden="true">·</span>
              <StatusText status={member.computedStatus} t={t} />
            </div>
          </div>
        </div>

        <div
          className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm leading-relaxed ${
            isCurrentlyActiveOrExpiring
              ? 'border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] text-[var(--text-primary)]'
              : 'border-[var(--border-strong)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)]'
          }`}
        >
          <CalendarCheck2 className="h-5 w-5 shrink-0 mt-0.5 text-[var(--accent-volt)]" />
          <span>
            {isCurrentlyActiveOrExpiring
              ? t.renewal.smartNoticeActive.replace(
                  '{date}',
                  formatDisplayDate(member.latestPayment?.endDate, lang)
                )
              : t.renewal.smartNoticeExpired}
          </span>
        </div>

        <form id="renew-drawer-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="renew-sport">{t.renewal.sportLabel}</Label>
            <NativeSelect
              id="renew-sport"
              value={selectedPlan?.id ?? sportPlanId}
              onChange={(e) => handlePlanChange(Number(e.target.value))}
            >
              {availablePlans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {getSportDisplayName(plan, lang)} ({t.ageGroups[plan.category]})
                </option>
              ))}
            </NativeSelect>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="renew-duration">{t.renewal.planLabel}</Label>
              <NativeSelect
                id="renew-duration"
                value={planDuration}
                onChange={(e) => handleDurationChange(e.target.value as PlanDuration)}
              >
                {DURATION_ORDER.map((dur) => (
                  <option key={dur} value={dur}>
                    {t.plans[dur]}
                  </option>
                ))}
              </NativeSelect>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-1">
                <Label htmlFor="renew-plan-price">
                  {isAr ? 'ثمن الاشتراك (DH)' : 'Tarif abonnement (DH)'}
                </Label>
                {priceOverridden && (
                  <button
                    type="button"
                    onClick={() => applyPlanPrice(officialPrice)}
                    className="inline-flex items-center gap-0.5 text-xs font-bold text-[var(--accent-cyan)] hover:underline cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>{t.renewal.resetToAutoPrice}</span>
                  </button>
                )}
              </div>
              <Input
                id="renew-plan-price"
                type="number"
                min="0"
                step="any"
                dir="ltr"
                className="font-num tabular-nums text-start text-base font-extrabold"
                value={planPriceInput}
                onChange={(e) => handlePlanPriceChange(e.target.value)}
                required
              />
            </div>

            {priceOverridden && (
              <div className="sm:col-span-2 space-y-1.5">
                <Label htmlFor="renew-override-reason" className="text-[var(--accent-amber)]">
                  {isAr
                    ? 'سبب تعديل الثمن الرسمي *'
                    : 'Motif de modification du tarif officiel *'}
                </Label>
                <Input
                  id="renew-override-reason"
                  value={priceOverrideReason}
                  onChange={(e) => setPriceOverrideReason(e.target.value)}
                  placeholder={
                    isAr
                      ? 'مثال: تخفيض عائلي أو عرض خاص'
                      : 'Ex : Remise famille ou offre spéciale'
                  }
                  required
                />
              </div>
            )}

            {/* Flexible Paid Now section */}
            <div className="sm:col-span-2 space-y-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-2)]/60 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="renew-paid-now" className="font-extrabold">
                  {isAr ? 'المبلغ المدفوع الآن (DH)' : 'Montant payé maintenant (DH)'}
                </Label>
                <div className="flex items-center gap-1.5">
                  {quickPaidChips.map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => {
                        setPaidNowInput(String(chip.value));
                        setPaidNowTouched(true);
                      }}
                      className={cn(
                        'rounded-lg border px-2.5 py-1 text-xs font-extrabold transition-colors cursor-pointer font-num tabular-nums',
                        roundMAD(safePaidNow) === roundMAD(chip.value)
                          ? 'border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] text-[var(--accent-volt)]'
                          : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      )}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>
              <Input
                id="renew-paid-now"
                type="number"
                min="0"
                max={effectivePlanPrice}
                step="any"
                dir="ltr"
                className="font-num tabular-nums text-start text-xl font-extrabold h-12"
                value={paidNowInput}
                onChange={(e) => {
                  setPaidNowInput(e.target.value);
                  setPaidNowTouched(true);
                }}
                required
              />
              <div
                className={cn(
                  'flex items-center justify-between rounded-lg border px-3 py-2 text-xs sm:text-sm font-bold',
                  remainingDue === 0
                    ? 'border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] text-[var(--accent-volt)]'
                    : safePaidNow <= 0
                      ? 'border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]'
                      : 'border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
                )}
              >
                <span>{isAr ? 'الباقي في الذمة' : 'Reste à payer'}</span>
                <span className="font-num tabular-nums text-sm sm:text-base font-extrabold" dir="ltr">
                  {Math.round(remainingDue).toLocaleString('en-US')} DH
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="renew-method">{t.renewal.methodLabel}</Label>
              <NativeSelect
                id="renew-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              >
                <option value="cash">{t.methods.cash}</option>
                <option value="transfer">{t.methods.transfer}</option>
                <option value="association_fee">{t.methods.association_fee}</option>
              </NativeSelect>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="renew-start">{t.renewal.startDateLabel}</Label>
              <Input
                id="renew-start"
                type="date"
                dir="ltr"
                className="font-num tabular-nums text-start"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-[var(--accent-volt-soft)] border border-[var(--accent-volt-border)] px-4 py-3 text-sm">
            <span className="text-[var(--text-primary)] font-semibold">{t.renewal.endDateLabel}</span>
            <span className="font-num tabular-nums text-base font-extrabold text-[var(--accent-volt)]">
              {formatDisplayDate(endDate, lang)}
            </span>
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="renew-notes"
              className={isPartialOrUnpaid ? 'text-[var(--accent-rose)] font-bold' : undefined}
            >
              {isPartialOrUnpaid
                ? isAr
                  ? 'ملاحظة / سبب عدم الدفع الكامل *'
                  : 'Note / motif du paiement partiel ou différé *'
                : t.common.notes}{' '}
              {!isPartialOrUnpaid && (
                <span className="text-[var(--text-muted)]">({t.common.optional})</span>
              )}
            </Label>
            <Input
              id="renew-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                isPartialOrUnpaid
                  ? isAr
                    ? 'مثال: سيكمل الباقي نهاية الأسبوع'
                    : 'Ex : Solde prévu en fin de semaine'
                  : t.renewal.notesPlaceholder
              }
              required={isPartialOrUnpaid}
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
