import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Droplets,
  Sparkles,
  Wrench,
  X,
  Zap,
  MoreHorizontal,
  Users,
  Wallet,
  Receipt,
} from 'lucide-react';
import { toast } from 'sonner';
import type { Expense, ExpenseCategory, Language, StaffMember } from '@/types/gym';
import type { Translations } from '@/lib/i18n';
import { formatMAD, todayISO } from '@/lib/business-logic';
import { ApiError, fetchStaffFromD1, saveExpenseToD1 } from '@/lib/d1-api';
import type { ExpenseQuickChip } from '@/lib/expense-buckets';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/select-native';
import { Drawer } from '@/components/ui/drawer';
import { cn } from '@/lib/utils';

export interface ExpenseDrawerPrefill {
  chip?: ExpenseQuickChip;
  staffId?: number | string | null;
  staffName?: string;
}

interface ExpenseDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lang: Language;
  t: Translations;
  availableBalanceMAD?: number;
  initialPrefill?: ExpenseDrawerPrefill | null;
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
  availableBalanceMAD,
  initialPrefill = null,
  onSaved,
}) => {
  const isAr = lang === 'ar';
  const noteInputRef = useRef<HTMLInputElement>(null);
  const billInputRef = useRef<HTMLInputElement>(null);
  const [quickChip, setQuickChip] = useState<ExpenseQuickChip>('operating');
  const [category, setCategory] = useState<ExpenseCategory>('cleaning');
  const [amountMAD, setAmountMAD] = useState<string>('');
  const [date, setDate] = useState<string>(todayISO());
  const [note, setNote] = useState<string>('');
  const [isDemo, setIsDemo] = useState<boolean>(false);
  const [demoTouched, setDemoTouched] = useState<boolean>(false);
  const [saving, setSaving] = useState(false);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [staffLoading, setStaffLoading] = useState(false);
  const [selectedStaffId, setSelectedStaffId] = useState<string>('');
  const [billPreviewUrl, setBillPreviewUrl] = useState<string | null>(null);
  const [billFileName, setBillFileName] = useState<string>('');
  const [serverAvailOverride, setServerAvailOverride] = useState<number | null>(null);

  const isStaffPayout = quickChip === 'salary' || quickChip === 'advance';
  const hasLiveBalance =
    typeof availableBalanceMAD === 'number' && Number.isFinite(availableBalanceMAD);
  const effectiveAvailableMAD =
    serverAvailOverride !== null
      ? serverAvailOverride
      : hasLiveBalance
        ? Math.max(0, availableBalanceMAD)
        : null;
  const numericAmount = Number(amountMAD);
  const isInsufficientBalance =
    !isDemo &&
    effectiveAvailableMAD !== null &&
    Number.isFinite(numericAmount) &&
    numericAmount > 0 &&
    numericAmount > effectiveAvailableMAD + 0.001;

  const formatInsufficientMsg = (avail: number): string => {
    const clean = Math.max(0, Math.round((avail + Number.EPSILON) * 100) / 100);
    const numStr = clean.toLocaleString(isAr ? 'ar-MA' : 'fr-FR', {
      maximumFractionDigits: 2,
    });
    return isAr
      ? `رصيد الصندوق غير كافٍ (المتاح: ${numStr} درهم)`
      : `Solde de caisse insuffisant (disponible : ${numStr} MAD)`;
  };

  useEffect(() => {
    return () => {
      if (billPreviewUrl) URL.revokeObjectURL(billPreviewUrl);
    };
  }, [billPreviewUrl]);

  useEffect(() => {
    if (!open) return;
    setAmountMAD('');
    setDate(todayISO());
    setIsDemo(false);
    setDemoTouched(false);
    setServerAvailOverride(null);
    setBillFileName('');
    setBillPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    if (billInputRef.current) billInputRef.current.value = '';

    if (initialPrefill && (initialPrefill.chip === 'salary' || initialPrefill.chip === 'advance')) {
      const chip = initialPrefill.chip;
      const prefix =
        chip === 'salary'
          ? isAr
            ? 'راتب - '
            : 'Salaire - '
          : isAr
            ? 'تسبيق - '
            : 'Avance - ';
      setQuickChip(chip);
      setCategory('other');
      setSelectedStaffId(
        initialPrefill.staffId !== null && initialPrefill.staffId !== undefined
          ? String(initialPrefill.staffId)
          : ''
      );
      setNote(
        initialPrefill.staffName
          ? `${prefix}${initialPrefill.staffName}`
          : prefix
      );
    } else if (initialPrefill?.chip === 'owner_withdrawal') {
      setQuickChip('owner_withdrawal');
      setCategory('other');
      setSelectedStaffId('');
      setNote('سحب المالك / Retrait propriétaire');
    } else {
      setQuickChip('operating');
      setCategory('cleaning');
      setNote('');
      setSelectedStaffId('');
    }
  }, [open, initialPrefill, isAr]);

  useEffect(() => {
    if (!open || !isStaffPayout) return;
    let cancelled = false;
    const month = (date || todayISO()).slice(0, 7);
    setStaffLoading(true);
    fetchStaffFromD1(month)
      .then((res) => {
        if (!cancelled) setStaffList(res.staff);
      })
      .catch(() => {
        if (!cancelled) setStaffList([]);
      })
      .finally(() => {
        if (!cancelled) setStaffLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, isStaffPayout, date]);

  const handleSelectStaff = (staffIdStr: string) => {
    setSelectedStaffId(staffIdStr);
    const found = staffList.find((s) => String(s.id) === staffIdStr);
    const prefix =
      quickChip === 'salary'
        ? isAr
          ? 'راتب - '
          : 'Salaire - '
        : isAr
          ? 'تسبيق - '
          : 'Avance - ';
    if (found) {
      setNote(`${prefix}${found.name}`);
    } else if (!note.trim() || note.trim().endsWith('-')) {
      setNote(prefix);
    }
  };

  const handleSelectQuickChip = (chip: ExpenseQuickChip) => {
    setQuickChip(chip);
    if (chip === 'salary') {
      setCategory('other');
      const prefix = isAr ? 'راتب - ' : 'Salaire - ';
      const found = staffList.find((s) => String(s.id) === selectedStaffId);
      setNote(found ? `${prefix}${found.name}` : prefix);
      window.setTimeout(() => noteInputRef.current?.focus(), 0);
    } else if (chip === 'advance') {
      setCategory('other');
      const prefix = isAr ? 'تسبيق - ' : 'Avance - ';
      const found = staffList.find((s) => String(s.id) === selectedStaffId);
      setNote(found ? `${prefix}${found.name}` : prefix);
      window.setTimeout(() => noteInputRef.current?.focus(), 0);
    } else if (chip === 'owner_withdrawal') {
      setSelectedStaffId('');
      setCategory('other');
      setNote('سحب المالك / Retrait propriétaire');
    } else {
      setSelectedStaffId('');
      if (category === 'other') setCategory('cleaning');
      const trimmed = note.trim();
      if (
        trimmed === 'راتب -' ||
        trimmed === 'تسبيق -' ||
        trimmed === 'Salaire -' ||
        trimmed === 'Avance -' ||
        trimmed === 'سحب المالك / Retrait propriétaire'
      ) {
        setNote('');
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amountMAD);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error(
        lang === 'ar'
          ? 'المرجو إدخال مبلغ مصروف صحيح'
          : 'Veuillez saisir un montant valide'
      );
      return;
    }

    if (!isDemo && effectiveAvailableMAD !== null && amt > effectiveAvailableMAD + 0.001) {
      toast.error(formatInsufficientMsg(effectiveAvailableMAD));
      return;
    }

    setSaving(true);
    try {
      const parsedStaffId =
        isStaffPayout && selectedStaffId.trim()
          ? /^\d+$/.test(selectedStaffId.trim())
            ? Number(selectedStaffId.trim())
            : selectedStaffId.trim()
          : null;
      const payload: Expense = {
        date: date || todayISO(),
        category,
        amountMAD: Math.round(amt * 100) / 100,
        note: note.trim() || undefined,
        spentAt: new Date().toISOString(),
        staffId: parsedStaffId,
        isDemo,
        demoBatch: isDemo ? `manual-${todayISO()}` : null,
      };
      const saved = await saveExpenseToD1(payload);
      toast.success(t.cashDrawer.expenseSavedToast, {
        description: `${t.expenseCategories[category]} · ${formatMAD(saved.amountMAD)}`,
      });
      await onSaved?.(saved);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.availableBalance !== undefined) {
        setServerAvailOverride(err.availableBalance);
        toast.error(formatInsufficientMsg(err.availableBalance));
      } else {
        toast.error(
          lang === 'ar' ? 'حدث خطأ أثناء حفظ المصروف' : 'Erreur lors de l’enregistrement'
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
      size="md"
      title={t.cashDrawer.expenseTitle}
      description={t.cashDrawer.expenseSubtitle}
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <Button type="button" variant="outline" size="touch" onClick={() => onOpenChange(false)}>
            {t.common.cancel}
          </Button>
          <Button
            type="submit"
            form="expense-drawer-form"
            size="touch"
            disabled={saving || isInsufficientBalance}
          >
            {t.cashDrawer.saveExpenseBtn}
          </Button>
        </div>
      }
    >
      <form id="expense-drawer-form" onSubmit={handleSubmit} className="space-y-5">
        {effectiveAvailableMAD !== null && !isDemo && (
          <div
            className={cn(
              'flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm transition-colors',
              isInsufficientBalance
                ? 'border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)]/70 text-[var(--accent-rose)]'
                : 'border-[var(--border-line)] bg-[var(--bg-surface-2)] text-[var(--text-primary)]'
            )}
          >
            <span className="flex items-center gap-2 font-bold">
              <Wallet className="h-4 w-4 shrink-0" />
              <span>{isAr ? 'الرصيد المتاح في الصندوق' : 'Solde disponible en caisse'}</span>
            </span>
            <span className="font-num tabular-nums font-black whitespace-nowrap">
              {formatMAD(effectiveAvailableMAD)}
            </span>
          </div>
        )}
        {/* Quick Category Chips (pure UI tagging via standard note prefixes) */}
        <div className="space-y-2">
          <Label>{isAr ? 'تصنيف سريع' : 'Type rapide'}</Label>
          <div className="flex flex-wrap gap-2">
            {([
              {
                key: 'operating',
                label: isAr ? 'مصروف عادي' : 'Charge courante',
                Icon: Receipt,
                activeCls: 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]',
              },
              {
                key: 'salary',
                label: isAr ? 'راتب' : 'Salaire',
                Icon: Users,
                activeCls: 'border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)] text-[var(--accent-cyan)]',
              },
              {
                key: 'advance',
                label: isAr ? 'تسبيق' : 'Avance',
                Icon: Users,
                activeCls: 'border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)] text-[var(--accent-cyan)]',
              },
              {
                key: 'owner_withdrawal',
                label: isAr ? 'سحب المالك' : 'Retrait propriétaire',
                Icon: Wallet,
                activeCls: 'border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]',
              },
            ] as const).map(({ key, label, Icon, activeCls }) => {
              const selected = quickChip === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleSelectQuickChip(key)}
                  className={cn(
                    'inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-all cursor-pointer active:scale-[0.98]',
                    selected
                      ? activeCls
                      : 'border-[var(--border-strong)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {isStaffPayout && (
          <div className="space-y-1.5 rounded-xl border border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)]/50 p-3">
            <Label htmlFor="expense-staff-select" className="text-[var(--accent-cyan)] font-extrabold">
              {isAr ? 'عضو الطاقم (من قاعدة البيانات)' : 'Membre de l’équipe'}
            </Label>
            <NativeSelect
              id="expense-staff-select"
              value={selectedStaffId}
              onChange={(e) => handleSelectStaff(e.target.value)}
              disabled={staffLoading}
              className="h-11 bg-[var(--bg-surface)]"
            >
              <option value="">
                {staffLoading
                  ? isAr
                    ? 'جاري التحميل...'
                    : 'Chargement...'
                  : isAr
                    ? '— اختر عضو الطاقم (اختياري) —'
                    : '— Sélectionner un membre (optionnel) —'}
              </option>
              {staffList.map((st) => (
                <option key={String(st.id)} value={String(st.id)}>
                  {st.name}
                  {st.role ? ` · ${st.role}` : ""}
                  {st.remainingToPay > 0
                    ? isAr
                      ? ` (متبقي: ${Math.round(st.remainingToPay)} DH)`
                      : ` (Reste : ${Math.round(st.remainingToPay)} DH)`
                    : ""}
                </option>
              ))}
            </NativeSelect>
            {!staffLoading && staffList.length === 0 && (
              <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                {isAr
                  ? 'يمكنك إضافة أعضاء الطاقم من صفحة الإعدادات لربط الرواتب والتسبيقات.'
                  : 'Ajoutez des membres dans Paramètres pour lier les salaires et avances.'}
              </p>
            )}
          </div>
        )}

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

        {isInsufficientBalance && effectiveAvailableMAD !== null && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] px-3.5 py-2.5 text-xs font-extrabold text-[var(--accent-rose)]"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{formatInsufficientMsg(effectiveAvailableMAD)}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="expense-note">
            {t.common.notes}{' '}
            <span className="text-[var(--text-muted)]">({t.common.optional})</span>
          </Label>
          <Input
            ref={noteInputRef}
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
            placeholder={
              quickChip === 'salary' || quickChip === 'advance'
                ? isAr
                  ? 'اكتب اسم الموظف أو المدرب...'
                  : 'Saisir le nom du membre de l’équipe...'
                : t.cashDrawer.expenseNotePlaceholder
            }
          />
        </div>

        {/* Optional bill/receipt photo attachment via native file picker (no eager camera request) */}
        <div className="space-y-2">
          <Label htmlFor="expense-bill-photo">
            {isAr ? 'صورة الفاتورة / الوصل' : 'Photo de facture / reçu'}{' '}
            <span className="text-[var(--text-muted)]">({t.common.optional})</span>
          </Label>
          <input
            ref={billInputRef}
            id="expense-bill-photo"
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const url = URL.createObjectURL(file);
              setBillFileName(file.name);
              setBillPreviewUrl((prev) => {
                if (prev) URL.revokeObjectURL(prev);
                return url;
              });
            }}
          />
          {billPreviewUrl ? (
            <div className="flex items-center gap-3 rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface-2)] p-2.5">
              <img
                src={billPreviewUrl}
                alt={isAr ? 'معاينة الفاتورة' : 'Aperçu du reçu'}
                className="h-12 w-12 shrink-0 rounded-xl object-cover border border-[var(--border-line)]"
              />
              <span className="min-w-0 flex-1 truncate text-xs font-bold text-[var(--text-primary)]">
                {billFileName}
              </span>
              <button
                type="button"
                aria-label={isAr ? 'إزالة الصورة' : 'Supprimer la photo'}
                onClick={() => {
                  setBillFileName('');
                  setBillPreviewUrl((prev) => {
                    if (prev) URL.revokeObjectURL(prev);
                    return null;
                  });
                  if (billInputRef.current) billInputRef.current.value = '';
                }}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <Button
              type="button"
              variant="outline"
              onClick={() => billInputRef.current?.click()}
              className="w-full justify-center gap-2 rounded-xl h-11"
            >
              <Camera className="h-4 w-4 shrink-0" />
              <span>
                {isAr ? 'إرفاق صورة فاتورة أو إيصال' : 'Joindre une photo de facture / reçu'}
              </span>
            </Button>
          )}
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
