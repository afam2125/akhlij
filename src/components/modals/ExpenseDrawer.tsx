import React, { useEffect, useState } from 'react';
import { Droplets, Sparkles, Wrench, Zap, MoreHorizontal } from 'lucide-react';
import { toast } from 'sonner';
import type { Expense, ExpenseCategory, Language } from '@/types/gym';
import type { Translations } from '@/lib/i18n';
import { formatMAD, todayISO } from '@/lib/business-logic';
import { saveExpenseToD1 } from '@/lib/d1-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Drawer } from '@/components/ui/drawer';
import { cn } from '@/lib/utils';

interface ExpenseDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lang: Language;
  t: Translations;
  onSaved?: (expense: Expense & { id: number }) => void;
}

const EXPENSE_CATEGORIES: {
  key: ExpenseCategory;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: 'electricity', Icon: Zap },
  { key: 'water', Icon: Droplets },
  { key: 'cleaning', Icon: Sparkles },
  { key: 'equipment', Icon: Wrench },
  { key: 'other', Icon: MoreHorizontal },
];

export const ExpenseDrawer: React.FC<ExpenseDrawerProps> = ({
  open,
  onOpenChange,
  lang,
  t,
  onSaved,
}) => {
  const [category, setCategory] = useState<ExpenseCategory>('cleaning');
  const [amountMAD, setAmountMAD] = useState<string>('');
  const [date, setDate] = useState<string>(todayISO());
  const [note, setNote] = useState<string>('');
  const [isDemo, setIsDemo] = useState<boolean>(false);
  const [demoTouched, setDemoTouched] = useState<boolean>(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCategory('cleaning');
    setAmountMAD('');
    setDate(todayISO());
    setNote('');
    setIsDemo(false);
    setDemoTouched(false);
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amountMAD);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      toast.error(
        lang === 'ar'
          ? 'المرجو إدخال مبلغ مصروف صحيح'
          : 'Veuillez saisir un montant valide'
      );
      return;
    }

    setSaving(true);
    try {
      const payload: Expense = {
        date: date || todayISO(),
        category,
        amountMAD: Math.round(numericAmount * 100) / 100,
        note: note.trim() || undefined,
        spentAt: new Date().toISOString(),
        isDemo,
        demoBatch: isDemo ? `manual-${todayISO()}` : null,
      };
      const saved = await saveExpenseToD1(payload);
      toast.success(t.cashDrawer.expenseSavedToast, {
        description: `${t.expenseCategories[category]} · ${formatMAD(saved.amountMAD)}`,
      });
      await onSaved?.(saved);
      onOpenChange(false);
    } catch {
      toast.error(
        lang === 'ar' ? 'حدث خطأ أثناء حفظ المصروف' : 'Erreur lors de l’enregistrement'
      );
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
      title={t.cashDrawer.expenseTitle}
      description={t.cashDrawer.expenseSubtitle}
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <Button type="button" variant="outline" size="touch" onClick={() => onOpenChange(false)}>
            {t.common.cancel}
          </Button>
          <Button type="submit" form="expense-drawer-form" size="touch" disabled={saving}>
            {t.cashDrawer.saveExpenseBtn}
          </Button>
        </div>
      }
    >
      <form id="expense-drawer-form" onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-2">
          <Label>{t.cashDrawer.expenseCategoryLabel}</Label>
          <div className="grid grid-cols-2 gap-2.5">
            {EXPENSE_CATEGORIES.map(({ key, Icon }) => {
              const selected = category === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setCategory(key)}
                  className={cn(
                    'flex min-h-[48px] items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-start text-sm font-bold transition-all cursor-pointer active:scale-[0.98]',
                    selected
                      ? 'border-[var(--accent-volt)] bg-[var(--accent-volt)] text-[var(--accent-volt-ink)]'
                      : 'border-[var(--border-strong)] bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]',
                    key === 'other' && 'col-span-2'
                  )}
                >
                  <Icon
                    className={cn(
                      'h-4.5 w-4.5 shrink-0',
                      selected ? 'text-[var(--accent-volt-ink)]' : 'text-[var(--text-muted)]'
                    )}
                  />
                  <span className="truncate">{t.expenseCategories[key]}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="expense-amount">{t.cashDrawer.expenseAmountLabel} *</Label>
            <Input
              id="expense-amount"
              type="number"
              min="1"
              step="1"
              dir="ltr"
              placeholder="0"
              className="font-num tabular-nums text-start text-xl font-extrabold h-12"
              value={amountMAD}
              onChange={(e) => setAmountMAD(e.target.value)}
              autoFocus
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="expense-date">{t.common.date}</Label>
            <Input
              id="expense-date"
              type="date"
              dir="ltr"
              className="font-num tabular-nums text-start h-12"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="expense-note">
            {t.common.notes}{' '}
            <span className="text-[var(--text-muted)]">({t.common.optional})</span>
          </Label>
          <Input
            id="expense-note"
            className="h-12"
            value={note}
            onChange={(e) => {
              const next = e.target.value;
              setNote(next);
              if (!demoTouched && next.trim().toUpperCase().startsWith('TEST-')) {
                setIsDemo(true);
              }
            }}
            placeholder={t.cashDrawer.expenseNotePlaceholder}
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
              ? 'مصروف تدريبي / تجربة (TEST)'
              : 'Dépense de test / formation (TEST)'}
          </span>
        </label>
      </form>
    </Drawer>
  );
};
