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
  const availablePlans = useMemo(
    () => sportsPlans.filter((p) => p.isActive || p.id === member?.sportPlanId),
    [sportsPlans, member?.sportPlanId]
  );

  const [sportPlanId, setSportPlanId] = useState<number>(availablePlans[0]?.id ?? 0);
  const [planDuration, setPlanDuration] = useState<PlanDuration>('monthly');
  const [amountMAD, setAmountMAD] = useState<string>('150');
  const [priceOverridden, setPriceOverridden] = useState(false);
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
    setSportPlanId(defaultPlan?.id ?? member.sportPlanId);
    setPlanDuration('monthly');
    setAmountMAD(String(getPriceForDuration(defaultPlan, 'monthly')));
    setPriceOverridden(false);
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

  const officialPrice = getPriceForDuration(selectedPlan, planDuration);
  const endDate = calculateEndDate(startDate, planDuration);

  const handlePlanChange = (nextPlanId: number) => {
    setSportPlanId(nextPlanId);
    const plan = availablePlans.find((p) => p.id === nextPlanId);
    setAmountMAD(String(getPriceForDuration(plan, planDuration)));
    setPriceOverridden(false);
  };

  const handleDurationChange = (nextDur: PlanDuration) => {
    setPlanDuration(nextDur);
    setAmountMAD(String(getPriceForDuration(selectedPlan, nextDur)));
    setPriceOverridden(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const finalPlanId = selectedPlan?.id ?? member.sportPlanId;
      const payment: Payment = {
        memberId: member.id,
        sportPlanId: finalPlanId,
        planDuration,
        amountMAD: Math.max(0, Number(amountMAD) || 0),
        paymentMethod,
        startDate,
        endDate,
        paidAt: new Date().toISOString(),
        notes: notes.trim() || undefined,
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
    } catch {
      toast.error(lang === 'ar' ? 'حدث خطأ أثناء تجديد الاشتراك' : 'Erreur lors du renouvellement');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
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
                <Label htmlFor="renew-amount">{t.renewal.amountLabel}</Label>
                {priceOverridden && (
                  <button
                    type="button"
                    onClick={() => {
                      setAmountMAD(String(officialPrice));
                      setPriceOverridden(false);
                    }}
                    className="inline-flex items-center gap-0.5 text-xs font-bold text-[var(--accent-cyan)] hover:underline cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>{t.renewal.resetToAutoPrice}</span>
                  </button>
                )}
              </div>
              <Input
                id="renew-amount"
                type="number"
                min="0"
                step="1"
                dir="ltr"
                className="font-num tabular-nums text-start text-lg font-extrabold"
                value={amountMAD}
                onChange={(e) => {
                  setAmountMAD(e.target.value);
                  setPriceOverridden(Number(e.target.value) !== officialPrice);
                }}
                required
              />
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
            <Label htmlFor="renew-notes">
              {t.common.notes}{' '}
              <span className="text-[var(--text-muted)]">({t.common.optional})</span>
            </Label>
            <Input
              id="renew-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t.renewal.notesPlaceholder}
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
              {lang === 'ar'
                ? 'عملية تدريبية / تجربة (TEST)'
                : 'Opération de test / formation (TEST)'}
            </span>
          </label>
        </form>
      </div>
    </Drawer>
  );
};
