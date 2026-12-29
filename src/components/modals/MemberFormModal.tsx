import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Camera, RotateCcw, ShieldCheck, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import type {
  AgeGroup,
  Language,
  Member,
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
  generateNextMemberCode,
  getPriceForDuration,
  getSportDisplayName,
  isPlausiblePhone,
  normalizePhoneForCompare,
  roundMAD,
  todayISO,
} from '@/lib/business-logic';
import { compressImageToBase64, cn } from '@/lib/utils';
import { recordInsurancePaymentInD1, saveMemberToD1, savePaymentToD1 } from '@/lib/d1-api';
import { DEFAULT_INSURANCE_FEE_MAD, computeNextInsurancePaidUntil } from '@/lib/insurance';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/select-native';
import { Drawer } from '@/components/ui/drawer';
import { MemberAvatar } from '@/components/shared/MemberAvatar';

interface MemberFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingMember?: Member | null;
  allMembers: Member[];
  sportsPlans: SportPlan[];
  lang: Language;
  t: Translations;
  onSaved?: (
    member: Member & { id: number },
    createdPayment?: Payment & { id: number }
  ) => void | Promise<void>;
}

export const MemberFormModal: React.FC<MemberFormModalProps> = ({
  open,
  onOpenChange,
  editingMember,
  allMembers,
  sportsPlans,
  lang,
  t,
  onSaved,
}) => {
  const isAr = lang === 'ar';
  const isEditing = !!editingMember?.id;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activePlans = useMemo(
    () => sportsPlans.filter((p) => p.isActive || p.id === editingMember?.sportPlanId),
    [sportsPlans, editingMember?.sportPlanId]
  );

  const [memberCode, setMemberCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [ageGroup, setAgeGroup] = useState<AgeGroup>('adults');
  const [sportPlanId, setSportPlanId] = useState<number>(activePlans[0]?.id ?? 0);
  const [cinOrGuardianNote, setCinOrGuardianNote] = useState('');
  const [insurancePaidUntil, setInsurancePaidUntil] = useState('');
  const [collectInsuranceNow, setCollectInsuranceNow] = useState(false);
  const [insuranceFeeInput, setInsuranceFeeInput] = useState<string>(String(DEFAULT_INSURANCE_FEE_MAD));
  const [photoBase64, setPhotoBase64] = useState<string | undefined>(undefined);

  const [includePlan, setIncludePlan] = useState(true);
  const [planDuration, setPlanDuration] = useState<PlanDuration>('monthly');
  const [planPriceInput, setPlanPriceInput] = useState<string>('150');
  const [priceOverrideReason, setPriceOverrideReason] = useState<string>('');
  const [paidNowInput, setPaidNowInput] = useState<string>('150');
  const [paidNowTouched, setPaidNowTouched] = useState(false);
  const [paymentNotes, setPaymentNotes] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [startDate, setStartDate] = useState(todayISO());

  const [isDemo, setIsDemo] = useState(false);
  const [demoTouched, setDemoTouched] = useState(false);
  const [duplicateMatch, setDuplicateMatch] = useState<Member | null>(null);
  const [allowDuplicate, setAllowDuplicate] = useState(false);
  const [saving, setSaving] = useState(false);

  const sortedPlansForSelect = useMemo(() => {
    const exact = activePlans.filter((p) => p.category === ageGroup);
    const others = activePlans.filter((p) => p.category !== ageGroup);
    return [...exact, ...others];
  }, [activePlans, ageGroup]);

  const selectedPlan = useMemo(
    () => activePlans.find((p) => p.id === sportPlanId) ?? activePlans[0] ?? null,
    [activePlans, sportPlanId]
  );

  const officialPrice = roundMAD(getPriceForDuration(selectedPlan, planDuration));
  const effectivePlanPrice = Math.max(
    0,
    Number.isFinite(Number(planPriceInput)) ? roundMAD(Number(planPriceInput)) : 0
  );
  const priceOverridden = effectivePlanPrice !== officialPrice;
  const paidNowNum = Number(paidNowInput);
  const safePaidNow = Number.isFinite(paidNowNum) ? roundMAD(paidNowNum) : 0;
  const remainingDue = Math.max(0, roundMAD(effectivePlanPrice - Math.max(0, safePaidNow)));
  const isPartialOrUnpaid = includePlan && remainingDue > 0;

  useEffect(() => {
    if (!open) return;
    if (editingMember) {
      setMemberCode(editingMember.memberCode);
      setFullName(editingMember.fullName);
      setPhone(editingMember.phone);
      setAgeGroup(editingMember.ageGroup);
      setSportPlanId(editingMember.sportPlanId);
      setCinOrGuardianNote(editingMember.cinOrGuardianNote ?? '');
      setInsurancePaidUntil(editingMember.insurancePaidUntil ? editingMember.insurancePaidUntil.slice(0, 10) : '');
      setPhotoBase64(editingMember.photoBase64);
      setIncludePlan(false);
      setIsDemo(Boolean(editingMember.isDemo));
      setDemoTouched(true);
    } else {
      const nextCode = generateNextMemberCode(allMembers.map((m) => m.memberCode));
      const defaultPlan =
        activePlans.find((p) => p.category === 'adults') ?? activePlans[0] ?? null;
      const defaultPrice = String(getPriceForDuration(defaultPlan, 'monthly'));
      setMemberCode(nextCode);
      setFullName('');
      setPhone('');
      setAgeGroup('adults');
      setSportPlanId(defaultPlan?.id ?? 0);
      setCinOrGuardianNote('');
      setInsurancePaidUntil('');
      setCollectInsuranceNow(false);
      setInsuranceFeeInput(String(DEFAULT_INSURANCE_FEE_MAD));
      setPhotoBase64(undefined);
      setIncludePlan(true);
      setPlanDuration('monthly');
      setPlanPriceInput(defaultPrice);
      setPriceOverrideReason('');
      setPaidNowInput(defaultPrice);
      setPaidNowTouched(false);
      setPaymentNotes('');
      setPaymentMethod('cash');
      setStartDate(todayISO());
      setIsDemo(false);
      setDemoTouched(false);
    }
    setDuplicateMatch(null);
    setAllowDuplicate(false);
  }, [open, editingMember, allMembers, activePlans]);

  useEffect(() => {
    const normalized = normalizePhoneForCompare(phone);
    if (normalized.length < 9) {
      setDuplicateMatch(null);
      return;
    }
    const found = allMembers.find(
      (m) =>
        m.id !== editingMember?.id &&
        normalizePhoneForCompare(m.phone) === normalized
    );
    setDuplicateMatch(found ?? null);
    if (!found) setAllowDuplicate(false);
  }, [phone, allMembers, editingMember?.id]);

  const applyPlanPrice = (price: number) => {
    const str = String(roundMAD(price));
    setPlanPriceInput(str);
    setPriceOverrideReason('');
    setPaidNowInput(str);
    setPaidNowTouched(false);
  };

  const handleAgeGroupChange = (nextAge: AgeGroup) => {
    setAgeGroup(nextAge);
    const matchingPlan = activePlans.find((p) => p.category === nextAge);
    if (matchingPlan?.id) {
      setSportPlanId(matchingPlan.id);
      if (!priceOverridden && !paidNowTouched) {
        applyPlanPrice(getPriceForDuration(matchingPlan, planDuration));
      }
    }
  };

  const handleSportPlanChange = (nextPlanId: number) => {
    setSportPlanId(nextPlanId);
    const plan = activePlans.find((p) => p.id === nextPlanId);
    applyPlanPrice(getPriceForDuration(plan, planDuration));
  };

  const handleDurationChange = (nextDur: PlanDuration) => {
    setPlanDuration(nextDur);
    applyPlanPrice(getPriceForDuration(selectedPlan, nextDur));
  };

  const handlePlanPriceChange = (val: string) => {
    setPlanPriceInput(val);
    const nextPrice = Number(val);
    if (Number.isFinite(nextPrice) && nextPrice >= 0) {
      if (!paidNowTouched) {
        setPaidNowInput(String(roundMAD(nextPrice)));
      }
    }
  };

  const endDate = calculateEndDate(startDate, planDuration);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToBase64(file, 256, 0.8);
      setPhotoBase64(compressed);
    } catch {
      toast.error(isAr ? 'تعذرت قراءة الصورة' : 'Impossible de lire l’image');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = fullName.trim();
    const trimmedPhone = phone.trim();

    if (!trimmedName) {
      toast.error(t.members.nameRequired);
      return;
    }
    if (!isPlausiblePhone(trimmedPhone)) {
      toast.error(t.members.phoneRequired);
      return;
    }
    if (duplicateMatch && !allowDuplicate) {
      toast.warning(`${t.members.duplicatePhoneWarning}: ${duplicateMatch.fullName}`);
      return;
    }

    if (!isEditing && includePlan) {
      const parsedPlanPrice = Number(planPriceInput);
      const parsedPaid = Number(paidNowInput);
      if (!Number.isFinite(parsedPlanPrice) || parsedPlanPrice < 0) {
        toast.error(isAr ? 'ثمن الاشتراك غير صالح' : 'Prix de l’abonnement invalide');
        return;
      }
      if (!Number.isFinite(parsedPaid) || parsedPaid < 0) {
        toast.error(isAr ? 'المبلغ المدفوع لا يمكن أن يكون سالباً' : 'Le montant payé ne peut pas être négatif');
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
      if (roundMAD(parsedPaid) < roundMAD(parsedPlanPrice) && !paymentNotes.trim()) {
        toast.error(
          isAr
            ? 'يرجى كتابة ملاحظة أو سبب عند الدفع الجزئي أو غير المدفوع'
            : 'Une note/motif est obligatoire en cas de paiement partiel ou non payé'
        );
        return;
      }
    }

    const finalPlanId = selectedPlan?.id ?? sportPlanId;

    setSaving(true);
    try {
      if (isEditing && editingMember?.id) {
        const updated = await saveMemberToD1({
          ...editingMember,
          id: editingMember.id,
          fullName: trimmedName,
          phone: trimmedPhone,
          ageGroup,
          sportPlanId: finalPlanId,
          cinOrGuardianNote: cinOrGuardianNote.trim() || undefined,
          insurancePaidUntil: insurancePaidUntil.trim() || null,
          photoBase64,
          isDemo,
          demoBatch: isDemo ? editingMember.demoBatch || `manual-${todayISO()}` : null,
        });
        toast.success(t.members.updatedToast);
        await onSaved?.(updated);
        onOpenChange(false);
      } else {
        const finalCode =
          memberCode.trim() || generateNextMemberCode(allMembers.map((m) => m.memberCode));
        const batchLabel = isDemo ? `manual-${todayISO()}` : null;
        const savedMember = await saveMemberToD1({
          memberCode: finalCode,
          fullName: trimmedName,
          phone: trimmedPhone,
          ageGroup,
          sportPlanId: finalPlanId,
          cinOrGuardianNote: cinOrGuardianNote.trim() || undefined,
          insurancePaidUntil: collectInsuranceNow ? null : insurancePaidUntil.trim() || null,
          photoBase64,
          status: includePlan ? 'active' : 'none',
          createdAt: new Date().toISOString(),
          isDemo,
          demoBatch: batchLabel,
        });
        let createdPayment: (Payment & { id: number }) | undefined;

        if (includePlan) {
          const finalPlanPrice = roundMAD(Number(planPriceInput));
          const finalPaid = roundMAD(Number(paidNowInput));
          const paymentId = Date.now();
          const paymentCloudId = `payment-${paymentId}`;
          const subscriptionId = `sub-${savedMember.id}-${paymentId}`;

          const paymentPayload: Payment = {
            id: paymentId,
            cloudId: paymentCloudId,
            memberId: savedMember.id,
            sportPlanId: finalPlanId,
            planDuration,
            amountMAD: finalPaid,
            paymentMethod,
            startDate,
            endDate,
            paidAt: new Date().toISOString(),
            notes: paymentNotes.trim() || undefined,
            paymentType: finalPaid >= finalPlanPrice ? 'FULL' : 'PARTIAL',
            subscriptionId,
            planPriceMAD: finalPlanPrice,
            standardPlanPriceMAD: officialPrice,
            priceOverrideReason: priceOverridden ? priceOverrideReason.trim() : undefined,
            isDemo,
            demoBatch: batchLabel,
          };
          createdPayment = await savePaymentToD1(paymentPayload, savedMember, selectedPlan, lang);
        }

        let finalMember: Member & { id: number } = savedMember;
        if (collectInsuranceNow) {
          const insFee = Math.max(0, roundMAD(Number(insuranceFeeInput) || 0));
          const insRes = await recordInsurancePaymentInD1({
            memberId: savedMember.id,
            amountMAD: insFee,
            paymentDate: todayISO(),
            isDemo,
          });
          finalMember = { ...savedMember, insurancePaidUntil: insRes.insurancePaidUntil };
          if (!createdPayment) createdPayment = insRes.payment;
        }

        toast.success(t.members.savedToast, {
          description: `${finalCode} · ${trimmedName}`,
        });
        await onSaved?.(finalMember, createdPayment);
        onOpenChange(false);
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isAr
            ? 'حدث خطأ أثناء الحفظ'
            : 'Erreur lors de l’enregistrement'
      );
    } finally {
      setSaving(false);
    }
  };

  const quickPaidChips = [
    { label: '0 DH', value: 0 },
    { label: '50%', value: Math.round(effectivePlanPrice * 0.5) },
    { label: '100%', value: effectivePlanPrice },
  ];

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      dir={isAr ? 'rtl' : 'ltr'}
      size="lg"
      title={isEditing ? t.members.editTitle : t.members.addTitle}
      description={
        <span>
          {t.common.memberCode}:{' '}
          <span className="font-num tabular-nums font-bold text-[var(--accent-volt)]">
            {memberCode}
          </span>
        </span>
      }
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <Button type="button" variant="outline" size="touch" onClick={() => onOpenChange(false)}>
            {t.common.cancel}
          </Button>
          <Button
            type="submit"
            form="member-form-drawer"
            size="touch"
            disabled={saving || (!!duplicateMatch && !allowDuplicate)}
          >
            {t.common.save}
          </Button>
        </div>
      }
    >
      <form id="member-form-drawer" onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center gap-4">
          <MemberAvatar
            name={fullName || 'AK'}
            photoBase64={photoBase64}
            colorBadge={selectedPlan?.colorBadge ?? 'emerald'}
            size="lg"
          />
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold text-[var(--text-secondary)]">
              {t.members.photoLabel}{' '}
              <span className="text-[var(--text-muted)]">({t.common.optional})</span>
            </span>
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handlePhotoUpload}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              >
                <Camera className="h-4 w-4" />
                <span>{t.members.uploadPhoto}</span>
              </Button>
              {photoBase64 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setPhotoBase64(undefined)}
                  className="text-[var(--accent-rose)] hover:bg-[var(--accent-rose-soft)]"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>{t.members.removePhoto}</span>
                </Button>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="member-fullname">{t.common.fullName} *</Label>
            <Input
              id="member-fullname"
              value={fullName}
              onChange={(e) => {
                const next = e.target.value;
                setFullName(next);
                if (!demoTouched && next.trim().toUpperCase().startsWith('TEST-')) {
                  setIsDemo(true);
                }
              }}
              placeholder={isAr ? 'مثال: محمد الإدريسي' : 'Ex: Mohamed El Idrissi'}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="member-phone">{t.common.phone} *</Label>
            <Input
              id="member-phone"
              dir="ltr"
              className="font-num tabular-nums text-start"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="06 12 34 56 78"
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <Label>{t.common.category}</Label>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-line)] p-1">
              {(['adults', 'kids'] as AgeGroup[]).map((group) => (
                <button
                  key={group}
                  type="button"
                  onClick={() => handleAgeGroupChange(group)}
                  className={`min-h-[38px] rounded-lg py-1.5 text-sm font-bold transition-all cursor-pointer ${
                    ageGroup === group
                      ? 'bg-[var(--accent-volt)] text-[var(--accent-volt-ink)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t.ageGroups[group]}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="member-sport">{t.common.sport}</Label>
            <NativeSelect
              id="member-sport"
              value={selectedPlan?.id ?? sportPlanId}
              onChange={(e) => handleSportPlanChange(Number(e.target.value))}
            >
              {sortedPlansForSelect.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {getSportDisplayName(plan, lang)} ({t.ageGroups[plan.category]})
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>

        {duplicateMatch && (
          <div className="rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] p-3.5 space-y-2">
            <div className="flex items-start gap-2 text-sm text-[var(--accent-amber)]">
              <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">
                  {t.members.duplicatePhoneWarning}: {duplicateMatch.fullName}{' '}
                  (<span className="font-num tabular-nums">{duplicateMatch.memberCode}</span>)
                </p>
                <p className="mt-0.5 text-[var(--text-secondary)] text-xs">
                  {t.members.duplicatePhoneKidsHint}
                </p>
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={allowDuplicate}
                onChange={(e) => setAllowDuplicate(e.target.checked)}
                className="h-4.5 w-4.5 rounded accent-[var(--accent-amber)]"
              />
              <span>{t.members.duplicatePhoneConfirm}</span>
            </label>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="member-notes">
            {ageGroup === 'kids' ? t.members.guardianLabelKids : t.members.cinLabelAdult}{' '}
            <span className="text-[var(--text-muted)]">({t.common.optional})</span>
          </Label>
          <Input
            id="member-notes"
            value={cinOrGuardianNote}
            onChange={(e) => setCinOrGuardianNote(e.target.value)}
            placeholder={
              ageGroup === 'kids'
                ? t.members.guardianPlaceholderKids
                : t.members.cinPlaceholderAdult
            }
          />
        </div>

        <div className="space-y-1.5 rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface-2)]/50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label htmlFor="member-insurance" className="inline-flex items-center gap-1.5 font-bold">
              <ShieldCheck className="h-4 w-4 text-[var(--accent-emerald)]" />
              <span>
                {isAr ? 'التأمين السنوي (صالح إلى غاية)' : 'Assurance annuelle (valide jusqu’au)'}
              </span>
              <span className="text-[var(--text-muted)] font-normal">({t.common.optional})</span>
            </Label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setInsurancePaidUntil(computeNextInsurancePaidUntil(insurancePaidUntil))}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)] px-2.5 py-1 text-xs font-extrabold text-[var(--accent-emerald)] hover:opacity-90 cursor-pointer"
              >
                <span>{isAr ? '+1 سنة' : '+1 an'}</span>
              </button>
              {insurancePaidUntil && (
                <button
                  type="button"
                  onClick={() => setInsurancePaidUntil('')}
                  aria-label={isAr ? 'مسح التاريخ' : 'Effacer la date'}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--accent-rose)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
          <Input
            id="member-insurance"
            type="date"
            dir="ltr"
            className="font-num tabular-nums text-start bg-[var(--bg-surface)]"
            value={insurancePaidUntil}
            onChange={(e) => setInsurancePaidUntil(e.target.value)}
          />
          {!isEditing && (
            <div className="pt-1.5 flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={collectInsuranceNow}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setCollectInsuranceNow(checked);
                    if (checked && !insurancePaidUntil) {
                      setInsurancePaidUntil(computeNextInsurancePaidUntil(null));
                    }
                  }}
                  className="h-4 w-4 rounded accent-[var(--accent-emerald)]"
                />
                <span>
                  {isAr
                    ? "تحصيل واجب التأمين السنوي الآن"
                    : "Encaisser l’assurance annuelle maintenant"}
                </span>
              </label>
              {collectInsuranceNow && (
                <div className="flex items-center gap-1.5">
                  <Input
                    type="number"
                    min="0"
                    step="any"
                    dir="ltr"
                    value={insuranceFeeInput}
                    onChange={(e) => setInsuranceFeeInput(e.target.value)}
                    className="h-8 w-24 font-num tabular-nums text-start font-extrabold bg-[var(--bg-surface)]"
                    aria-label={isAr ? "مبلغ التأمين (DH)" : "Montant assurance (DH)"}
                  />
                  <span className="text-xs font-bold text-[var(--text-muted)]">DH</span>
                </div>
              )}
            </div>
          )}
        </div>

        <label className="flex items-start gap-3 rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)]/50 px-3.5 py-3 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={isDemo}
            onChange={(e) => {
              setIsDemo(e.target.checked);
              setDemoTouched(true);
            }}
            className="mt-0.5 h-4.5 w-4.5 rounded accent-[var(--accent-amber)] shrink-0"
          />
          <span className="space-y-0.5">
            <span className="block font-bold text-[var(--text-primary)]">
              {isAr ? 'بيانات تدريبية / تجربة (TEST)' : 'Donnée de test / formation (TEST)'}
            </span>
            <span className="block text-xs text-[var(--text-muted)]">
              {isAr
                ? 'يمكن للمالك تصفيتها ومسحها بأمان لاحقاً دون المساس بالبيانات الحقيقية. يتفعّل تلقائياً إذا بدأ الاسم بـ TEST-'
                : 'Peut être filtrée et purgée par le propriétaire sans toucher aux vraies données. Auto-coché si le nom commence par TEST-'}
            </span>
          </span>
        </label>

        {!isEditing && (
          <div className="pt-4 border-t border-[var(--border-line)] space-y-3.5">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-base font-extrabold text-[var(--text-primary)]">
                {t.members.initialPlanSection}
              </span>
              <span className="inline-flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={includePlan}
                  onChange={(e) => setIncludePlan(e.target.checked)}
                  className="h-5 w-5 rounded accent-[var(--accent-volt)]"
                />
                <span>{t.members.includeInitialPlan}</span>
              </span>
            </label>

            {includePlan && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                <div className="space-y-1.5">
                  <Label htmlFor="init-duration">{t.renewal.planLabel}</Label>
                  <NativeSelect
                    id="init-duration"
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

                {/* Standard Plan Price (editable with required override reason) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="init-plan-price">
                      {isAr ? 'ثمن الاشتراك (DH)' : 'Tarif abonnement (DH)'}
                    </Label>
                    {priceOverridden ? (
                      <button
                        type="button"
                        onClick={() => applyPlanPrice(officialPrice)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent-cyan)] hover:underline cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>{t.renewal.resetToAutoPrice}</span>
                      </button>
                    ) : (
                      <span className="text-xs text-[var(--accent-volt)] font-semibold">
                        {t.members.priceAutoFilled}
                      </span>
                    )}
                  </div>
                  <Input
                    id="init-plan-price"
                    type="number"
                    min="0"
                    step="any"
                    dir="ltr"
                    className="font-num tabular-nums text-start font-extrabold text-base"
                    value={planPriceInput}
                    onChange={(e) => handlePlanPriceChange(e.target.value)}
                  />
                </div>

                {priceOverridden && (
                  <div className="sm:col-span-2 space-y-1.5">
                    <Label htmlFor="init-override-reason" className="text-[var(--accent-amber)]">
                      {isAr
                        ? 'سبب تعديل الثمن الرسمي *'
                        : 'Motif de modification du tarif officiel *'}
                    </Label>
                    <Input
                      id="init-override-reason"
                      value={priceOverrideReason}
                      onChange={(e) => setPriceOverrideReason(e.target.value)}
                      placeholder={
                        isAr
                          ? 'مثال: تخفيض عائلي أو خصم طالب'
                          : 'Ex : Remise famille ou tarif étudiant'
                      }
                      required
                    />
                  </div>
                )}

                {/* Flexible Paid Now input + quick chips */}
                <div className="sm:col-span-2 space-y-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-2)]/60 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label htmlFor="init-paid-now" className="font-extrabold">
                      {isAr
                        ? 'المبلغ المدفوع الآن (DH)'
                        : 'Montant payé maintenant (DH)'}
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
                    id="init-paid-now"
                    type="number"
                    min="0"
                    max={effectivePlanPrice}
                    step="any"
                    dir="ltr"
                    className="font-num tabular-nums text-start font-extrabold text-xl h-12"
                    value={paidNowInput}
                    onChange={(e) => {
                      setPaidNowInput(e.target.value);
                      setPaidNowTouched(true);
                    }}
                  />
                  {/* Live remaining balance indicator */}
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
                    <span>
                      {isAr ? 'الباقي في الذمة' : 'Reste à payer'}
                    </span>
                    <span className="font-num tabular-nums text-sm sm:text-base font-extrabold" dir="ltr">
                      {Math.round(remainingDue).toLocaleString('en-US')} DH
                    </span>
                  </div>

                  {isPartialOrUnpaid && (
                    <div className="space-y-1.5 pt-1">
                      <Label htmlFor="init-payment-notes" className="text-[var(--accent-rose)]">
                        {isAr
                          ? 'ملاحظة / سبب عدم الدفع الكامل *'
                          : 'Note / motif du paiement partiel ou différé *'}
                      </Label>
                      <Input
                        id="init-payment-notes"
                        value={paymentNotes}
                        onChange={(e) => setPaymentNotes(e.target.value)}
                        placeholder={
                          isAr
                            ? 'مثال: سيكمل الباقي الأسبوع المقبل'
                            : 'Ex : Complétera le solde la semaine prochaine'
                        }
                        required
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="init-method">{t.renewal.methodLabel}</Label>
                  <NativeSelect
                    id="init-method"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  >
                    <option value="cash">{t.methods.cash}</option>
                    <option value="transfer">{t.methods.transfer}</option>
                    <option value="association_fee">{t.methods.association_fee}</option>
                  </NativeSelect>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="init-start">{t.renewal.startDateLabel}</Label>
                  <Input
                    id="init-start"
                    type="date"
                    dir="ltr"
                    className="font-num tabular-nums text-start"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </div>

                <div className="sm:col-span-2 flex items-center justify-between rounded-xl bg-[var(--accent-volt-soft)] px-4 py-3 text-sm border border-[var(--accent-volt-border)]">
                  <span className="text-[var(--text-primary)] font-semibold">
                    {t.renewal.endDateLabel}
                  </span>
                  <span className="font-num tabular-nums text-base font-extrabold text-[var(--accent-volt)]">
                    {formatDisplayDate(endDate, lang)}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </form>
    </Drawer>
  );
};
