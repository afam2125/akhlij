import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowDownLeft, ArrowUpRight, CheckCircle2, AlertTriangle, Scale } from 'lucide-react';
import { toast } from 'sonner';
import type { CashCloseout, Language } from '@/types/gym';
import type { Translations } from '@/lib/i18n';
import { formatMAD, todayISO } from '@/lib/business-logic';
import { saveCloseoutToD1, saveOpeningFloatToD1 } from '@/lib/d1-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Drawer } from '@/components/ui/drawer';
import { cn } from '@/lib/utils';

interface CashCloseoutDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  openingFloatMAD: number;
  cashPaymentsTodayMAD: number;
  expensesTodayMAD: number;
  lang: Language;
  t: Translations;
  onClosed?: (closeout: CashCloseout & { id: number }) => void;
}

export const CashCloseoutDrawer: React.FC<CashCloseoutDrawerProps> = ({
  open,
  onOpenChange,
  openingFloatMAD,
  cashPaymentsTodayMAD,
  expensesTodayMAD,
  lang,
  t,
  onClosed,
}) => {
  const [floatInput, setFloatInput] = useState<string>(String(openingFloatMAD));
  const [realCashInput, setRealCashInput] = useState<string>('');
  const [carryForward, setCarryForward] = useState<boolean>(true);
  const [note, setNote] = useState<string>('');
  const [isDemo, setIsDemo] = useState<boolean>(false);
  const [demoTouched, setDemoTouched] = useState<boolean>(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFloatInput(String(openingFloatMAD));
    const expected = openingFloatMAD + cashPaymentsTodayMAD - expensesTodayMAD;
    setRealCashInput(String(Math.max(0, Math.round(expected))));
    setCarryForward(true);
    setNote('');
    setIsDemo(false);
    setDemoTouched(false);
  }, [open, openingFloatMAD, cashPaymentsTodayMAD, expensesTodayMAD]);

  const parsedFloat = Math.max(0, Number(floatInput) || 0);
  const expectedCash = parsedFloat + cashPaymentsTodayMAD - expensesTodayMAD;
  const parsedRealCash = Math.max(0, Number(realCashInput) || 0);
  const hasRealInput = realCashInput.trim() !== '';
  const variance = hasRealInput ? parsedRealCash - expectedCash : 0;

  const varianceState: 'balanced' | 'amber' | 'shortage' =
    variance === 0 ? 'balanced' : variance < -20 ? 'shortage' : 'amber';

  const varianceLabel =
    variance === 0
      ? t.cashDrawer.varianceBalanced
      : variance > 0
        ? t.cashDrawer.varianceSurplus
        : variance < -20
          ? t.cashDrawer.varianceShortage
          : t.cashDrawer.varianceSmallDiff;

  const varianceCardClasses =
    varianceState === 'balanced'
      ? 'border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] text-[var(--accent-volt)]'
      : varianceState === 'shortage'
        ? 'border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]'
        : 'border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]';

  const meterBarColor =
    varianceState === 'balanced'
      ? 'bg-[var(--accent-volt)]'
      : varianceState === 'shortage'
        ? 'bg-[var(--accent-rose)]'
        : 'bg-[var(--accent-amber)]';

  // Position along variance meter: 50% = balanced (0), clamped ±200 MAD
  const meterPct = Math.max(6, Math.min(94, 50 + (variance / 200) * 44));

  const VarianceIcon =
    varianceState === 'balanced'
      ? CheckCircle2
      : varianceState === 'shortage'
        ? AlertTriangle
        : Scale;

  const handleSaveFloatOnly = async () => {
    try {
      await saveOpeningFloatToD1(parsedFloat);
    } catch {
      // ignore transient error
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasRealInput) {
      toast.error(
        lang === 'ar'
          ? 'المرجو إدخال المبلغ الفعلي المحسوب'
          : 'Veuillez saisir le montant réel compté'
      );
      return;
    }

    setSaving(true);
    try {
      const payload: CashCloseout = {
        date: todayISO(),
        openingFloatMAD: parsedFloat,
        cashPaymentsMAD: cashPaymentsTodayMAD,
        expensesMAD: expensesTodayMAD,
        expectedCashMAD: expectedCash,
        realCashMAD: parsedRealCash,
        varianceMAD: variance,
        note: note.trim() || undefined,
        closedAt: new Date().toISOString(),
        isDemo,
        demoBatch: isDemo ? `manual-${todayISO()}` : null,
      };
      const saved = await saveCloseoutToD1(payload);
      await saveOpeningFloatToD1(carryForward ? parsedRealCash : parsedFloat);

      toast.success(t.cashDrawer.closeoutSavedToast, {
        description: `${t.cashDrawer.varianceLabel}: ${variance > 0 ? '+' : ''}${formatMAD(variance)}`,
      });
      await onClosed?.(saved);
      onOpenChange(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('closed period')) {
        toast.error(
          lang === 'ar'
            ? 'تم إغلاق صندوق هذا اليوم مسبقاً ولا يمكن تعديله إلا من طرف المالك.'
            : 'La caisse de cette journée est déjà clôturée et ne peut plus être modifiée.'
        );
      } else {
        toast.error(
          lang === 'ar' ? 'حدث خطأ أثناء إغلاق الصندوق' : 'Erreur lors de la clôture'
        );
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      size="xl"
      title={t.cashDrawer.closeoutTitle}
      description={t.cashDrawer.closeoutSubtitle}
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <Button type="button" variant="outline" size="touch" onClick={() => onOpenChange(false)}>
            {t.common.cancel}
          </Button>
          <Button type="submit" form="cash-closeout-form" size="touch" disabled={saving || !hasRealInput}>
            {t.cashDrawer.confirmCloseoutBtn}
          </Button>
        </div>
      }
    >
      <form id="cash-closeout-form" onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Expected Cash Breakdown */}
          <div className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface-2)] p-4 space-y-4">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
              {t.cashDrawer.expectedColumnTitle}
            </h4>

            <div className="space-y-1.5">
              <Label htmlFor="opening-float-input">{t.cashDrawer.openingFloatLabel}</Label>
              <Input
                id="opening-float-input"
                type="number"
                min="0"
                step="1"
                dir="ltr"
                className="font-num tabular-nums text-start text-lg font-bold h-12"
                value={floatInput}
                onChange={(e) => setFloatInput(e.target.value)}
                onBlur={handleSaveFloatOnly}
              />
            </div>

            <div className="space-y-2.5 pt-1 text-[15px]">
              <div className="flex items-center justify-between gap-2 text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                  <ArrowDownLeft className="h-4 w-4 text-[var(--accent-volt)] shrink-0" />
                  <span>{t.cashDrawer.cashPaymentsTodayLabel}</span>
                </span>
                <span className="font-num tabular-nums font-bold text-[var(--accent-volt)]">
                  +{formatMAD(cashPaymentsTodayMAD)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                  <ArrowUpRight className="h-4 w-4 text-[var(--accent-rose)] shrink-0" />
                  <span>{t.cashDrawer.expensesTodayLabel}</span>
                </span>
                <span className="font-num tabular-nums font-bold text-[var(--accent-rose)]">
                  −{formatMAD(expensesTodayMAD)}
                </span>
              </div>
            </div>

            <div className="border-t border-[var(--border-line)] pt-3 flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-[var(--text-secondary)]">
                {t.cashDrawer.expectedCashLabel}
              </span>
              <span className="font-num tabular-nums text-2xl font-extrabold text-[var(--text-primary)]">
                {formatMAD(expectedCash)}
              </span>
            </div>
          </div>

          {/* Real Cash Counted + Live Variance Meter */}
          <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                {t.cashDrawer.realColumnTitle}
              </h4>

              <div className="space-y-1.5">
                <Label htmlFor="real-cash-input">{t.cashDrawer.realCashInputLabel}</Label>
                <Input
                  id="real-cash-input"
                  type="number"
                  min="0"
                  step="1"
                  dir="ltr"
                  className="font-num tabular-nums text-start text-3xl font-extrabold h-16"
                  value={realCashInput}
                  onChange={(e) => setRealCashInput(e.target.value)}
                  autoFocus
                  required
                />
              </div>
            </div>

            {/* Live Variance Display & Animated Meter Bar */}
            <div
              className={cn(
                'rounded-xl border px-4 py-3.5 transition-colors duration-200 space-y-3',
                varianceCardClasses
              )}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <VarianceIcon className="h-5 w-5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold opacity-80">{t.cashDrawer.varianceLabel}</p>
                    <p className="text-sm font-extrabold truncate">{varianceLabel}</p>
                  </div>
                </div>
                <span className="font-num tabular-nums text-2xl font-extrabold shrink-0">
                  {variance > 0 ? '+' : ''}
                  {formatMAD(variance)}
                </span>
              </div>

              {/* Smooth Cash Variance Meter */}
              <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-input)] border border-[var(--border-line)]">
                {/* Center balance tick */}
                <div
                  className="absolute top-0 bottom-0 left-1/2 w-0.5 -translate-x-1/2 bg-[var(--text-muted)]/60 z-10"
                  aria-hidden="true"
                />
                <motion.div
                  animate={{
                    width: variance === 0 ? '100%' : `${meterPct}%`,
                  }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className={cn(
                    'h-full rounded-full transition-colors duration-200',
                    meterBarColor
                  )}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Carry Forward */}
        <label className="flex min-h-[48px] items-center gap-3 rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface-2)] px-4 py-3 text-sm font-semibold text-[var(--text-secondary)] cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors">
          <input
            type="checkbox"
            checked={carryForward}
            onChange={(e) => setCarryForward(e.target.checked)}
            className="h-5 w-5 rounded accent-[var(--accent-volt)] shrink-0"
          />
          <span>{t.cashDrawer.carryForwardLabel}</span>
        </label>

        <div className="space-y-1.5">
          <Label htmlFor="closeout-note">
            {t.common.notes}{' '}
            <span className="text-[var(--text-muted)]">({t.common.optional})</span>
          </Label>
          <Input
            id="closeout-note"
            className="h-12"
            value={note}
            onChange={(e) => {
              const next = e.target.value;
              setNote(next);
              if (!demoTouched && next.trim().toUpperCase().startsWith('TEST-')) {
                setIsDemo(true);
              }
            }}
            placeholder={t.cashDrawer.closeoutNotePlaceholder}
          />
        </div>

        <label className="flex items-center gap-2.5 rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)]/50 px-3.5 py-2.5 text-xs font-bold text-[var(--text-primary)] cursor-pointer">
          <input
            type="checkbox"
            checked={isDemo}
            onChange={(e) => {
              setIsDemo(e.target.checked);
              setDemoTouched(true);
            }}
            className="h-4 w-4 rounded accent-[var(--accent-amber)] shrink-0"
          />
          <span>
            {lang === 'ar'
              ? 'إغلاق تدريبي / تجربة (TEST)'
              : 'Clôture de test / formation (TEST)'}
          </span>
        </label>
      </form>
    </Drawer>
  );
};
