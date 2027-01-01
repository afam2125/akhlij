import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Ban,
  CheckCircle2,
  ClipboardCheck,
  Receipt as ReceiptIcon,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import type {
  CashCloseout,
  Expense,
  Language,
  MemberWithSummary,
  Payment,
} from '@/types/gym';
import type { ExpenseQuickChip } from '@/lib/expense-buckets';
import { classifyExpenseBucket } from '@/lib/expense-buckets';
import {
  formatDateTime,
  formatMAD,
  isToday,
  roundMAD,
  todayISO,
} from '@/lib/business-logic';
import { voidRecordInD1 } from '@/lib/d1-api';
import { getRecordDateKey } from '@/lib/owner-utils';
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
import { cn } from '@/lib/utils';

type VoidTarget = {
  entityType: 'payment' | 'expense';
  id: string;
  label: string;
  amountMAD: number;
};

interface GerantTreasuryTabProps {
  members: MemberWithSummary[];
  payments: Payment[];
  expenses: Expense[];
  cashCloseouts: CashCloseout[];
  openingFloatMAD: number;
  lang: Language;
  onOpenExpense: (chip: ExpenseQuickChip) => void;
  onOpenCloseout: () => void;
  onOpenReceipt: (payment: Payment, member: MemberWithSummary) => void;
  onDataChanged: () => Promise<void>;
}

export const GerantTreasuryTab: React.FC<GerantTreasuryTabProps> = ({
  members,
  payments,
  expenses,
  cashCloseouts,
  openingFloatMAD,
  lang,
  onOpenExpense,
  onOpenCloseout,
  onOpenReceipt,
  onDataChanged,
}) => {
  const isAr = lang === 'ar';
  const today = todayISO();

  const [voidTarget, setVoidTarget] = useState<VoidTarget | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidSubmitting, setVoidSubmitting] = useState(false);

  const memberById = useMemo(() => {
    const map = new Map<number, MemberWithSummary>();
    for (const m of members) map.set(m.id, m);
    return map;
  }, [members]);

  const todayPayments = useMemo(
    () =>
      payments
        .filter((p) => isToday(p.paidAt))
        .sort((a, b) => (b.paidAt || '').localeCompare(a.paidAt || '')),
    [payments]
  );

  const todayExpenses = useMemo(
    () =>
      expenses
        .filter((e) => getRecordDateKey(e.date) === today)
        .sort((a, b) => (b.spentAt || b.date || '').localeCompare(a.spentAt || a.date || '')),
    [expenses, today]
  );

  const shiftStats = useMemo(() => {
    const cashInMAD = roundMAD(
      todayPayments
        .filter((p) => !p.voidedAt && p.paymentMethod === 'cash')
        .reduce((sum, p) => sum + Number(p.amountMAD || 0), 0)
    );
    const totalInMAD = roundMAD(
      todayPayments
        .filter((p) => !p.voidedAt)
        .reduce((sum, p) => sum + Number(p.amountMAD || 0), 0)
    );
    const totalOutMAD = roundMAD(
      todayExpenses
        .filter((e) => !e.voidedAt)
        .reduce((sum, e) => sum + Number(e.amountMAD || 0), 0)
    );
    const expectedDrawerMAD = roundMAD(openingFloatMAD + cashInMAD - totalOutMAD);
    const todayCloseout =
      cashCloseouts.find(
        (c) => !c.voidedAt && getRecordDateKey(c.date || c.closedAt) === today
      ) ?? null;

    return { cashInMAD, totalInMAD, totalOutMAD, expectedDrawerMAD, todayCloseout };
  }, [todayPayments, todayExpenses, openingFloatMAD, cashCloseouts, today]);

  const feedRows = useMemo(() => {
    const rows: Array<{
      key: string;
      kind: 'payment' | 'expense';
      sortTime: string;
      amountMAD: number;
      title: string;
      subtitle: string;
      voided: boolean;
      recordId: string;
      payment?: Payment;
      member?: MemberWithSummary | null;
      bucket?: 'operating' | 'staff' | 'owner_withdrawal';
    }> = [];

    for (const p of todayPayments) {
      const m = memberById.get(p.memberId) ?? null;
      rows.push({
        key: `p-${p.cloudId ?? p.id}`,
        kind: 'payment',
        sortTime: p.paidAt || '',
        amountMAD: Number(p.amountMAD || 0),
        title: m ? m.fullName : isAr ? 'مشترك' : 'Membre',
        subtitle: p.isInsurance
          ? isAr
            ? 'التأمين السنوي'
            : 'Assurance annuelle'
          : formatDateTime(p.paidAt, lang),
        voided: Boolean(p.voidedAt),
        recordId: String(p.cloudId ?? p.id ?? ''),
        payment: p,
        member: m,
      });
    }

    for (const e of todayExpenses) {
      const bucket = classifyExpenseBucket(e);
      const defaultLabel =
        bucket === 'owner_withdrawal'
          ? isAr
            ? 'سحب المالك'
            : 'Retrait propriétaire'
          : bucket === 'staff'
            ? isAr
              ? 'تسبيق / صرف طاقم'
              : 'Avance / Salaire'
            : isAr
              ? 'مصروف تشغيل'
              : 'Dépense';
      rows.push({
        key: `e-${e.cloudId ?? e.id}`,
        kind: 'expense',
        sortTime: e.spentAt || e.date || '',
        amountMAD: Number(e.amountMAD || 0),
        title: e.note?.trim() || defaultLabel,
        subtitle: formatDateTime(e.spentAt || e.date, lang),
        voided: Boolean(e.voidedAt),
        recordId: String(e.cloudId ?? e.id ?? ''),
        bucket,
      });
    }

    return rows.sort((a, b) => b.sortTime.localeCompare(a.sortTime));
  }, [todayPayments, todayExpenses, memberById, isAr, lang]);

  const handleConfirmVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget) return;
    const reason = voidReason.trim();
    if (!reason) {
      toast.error(isAr ? 'سبب الإلغاء إجباري' : 'Le motif d’annulation est obligatoire');
      return;
    }
    setVoidSubmitting(true);
    try {
      await voidRecordInD1({
        entityType: voidTarget.entityType,
        id: voidTarget.id,
        reason,
      });
      toast.success(isAr ? 'تم إلغاء العملية وتسجيلها' : 'Opération annulée et journalisée');
      setVoidTarget(null);
      setVoidReason('');
      await onDataChanged();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر إلغاء العملية'
            : 'Erreur lors de l’annulation'
      );
    } finally {
      setVoidSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 w-full">
      {/* Quick-log buttons: uniform hairline cards with soft icon badges */}
      <div className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => onOpenExpense('operating')}
          className="flex min-h-[82px] flex-col items-center justify-center gap-2 rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)] px-2 py-3.5 text-[var(--text-primary)] active:scale-95 transition-transform cursor-pointer"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]">
            <Wrench className="h-4.5 w-4.5 shrink-0" />
          </span>
          <span className="text-[11px] font-extrabold leading-tight text-center">
            {isAr ? 'مصروف' : 'Dépense'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onOpenExpense('advance')}
          className="flex min-h-[82px] flex-col items-center justify-center gap-2 rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)] px-2 py-3.5 text-[var(--text-primary)] active:scale-95 transition-transform cursor-pointer"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#12153B]/15 bg-[#12153B]/8 text-[#12153B] dark:border-[#D4AF37]/35 dark:bg-[#D4AF37]/12 dark:text-[#F5DC7F]">
            <Users className="h-4.5 w-4.5 shrink-0" />
          </span>
          <span className="text-[11px] font-extrabold leading-tight text-center">
            {isAr ? 'تسبيق / صرف' : 'Avance'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onOpenExpense('owner_withdrawal')}
          className="flex min-h-[82px] flex-col items-center justify-center gap-2 rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)] px-2 py-3.5 text-[var(--text-primary)] active:scale-95 transition-transform cursor-pointer"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/12 text-[#8C6D14] dark:text-[#F5DC7F]">
            <Wallet className="h-4.5 w-4.5 shrink-0" />
          </span>
          <span className="text-[11px] font-extrabold leading-tight text-center">
            {isAr ? 'سحب المالك' : 'Retrait'}
          </span>
        </button>
      </div>

      {/* Evening Shift Closeout Card */}
      <section className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)] p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <ClipboardCheck className="h-5 w-5 text-[#8C6D14] dark:text-[#D4AF37] shrink-0" />
            <h2 className="text-sm font-black text-[var(--text-primary)] truncate">
              {isAr ? 'إغلاق الوردية' : 'Clôture de caisse'}
            </h2>
          </div>
          {shiftStats.todayCloseout && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)] px-2.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-emerald)] shrink-0">
              <CheckCircle2 className="h-3 w-3" />
              <span>{isAr ? 'تم اليوم' : 'Clôturée'}</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 rounded-xl bg-[var(--bg-surface-2)]/70 p-2.5 text-center">
          <div className="min-w-0">
            <p className="text-[10px] font-bold text-[var(--text-muted)] truncate">
              {isAr ? 'المداخيل' : 'Entrées'}
            </p>
            <p
              dir="ltr"
              className="mt-0.5 font-num tabular-nums text-[13px] font-black text-[var(--accent-emerald)] truncate"
            >
              +{formatMAD(shiftStats.totalInMAD)}
            </p>
          </div>
          <div className="min-w-0 border-x border-[var(--border-line)] px-1">
            <p className="text-[10px] font-bold text-[var(--text-muted)] truncate">
              {isAr ? 'المصاريف' : 'Sorties'}
            </p>
            <p
              dir="ltr"
              className="mt-0.5 font-num tabular-nums text-[13px] font-black text-[var(--accent-rose)] truncate"
            >
              −{formatMAD(shiftStats.totalOutMAD)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-bold text-[var(--text-muted)] truncate">
              {isAr ? 'المتوقع' : 'Attendu'}
            </p>
            <p
              dir="ltr"
              className="mt-0.5 font-num tabular-nums text-[13px] font-black text-[var(--text-primary)] truncate"
            >
              {formatMAD(shiftStats.expectedDrawerMAD)}
            </p>
          </div>
        </div>

        <Button
          type="button"
          onClick={onOpenCloseout}
          className="h-11 w-full rounded-xl border border-[#D4AF37]/50 bg-[#12153B] text-[#F5DC7F] hover:bg-[#191d4f] font-black text-sm"
        >
          {shiftStats.todayCloseout
            ? isAr
              ? 'إعادة إغلاق / تعديل الجرد'
              : 'Nouvelle clôture de caisse'
            : isAr
              ? 'إغلاق الوردية الآن'
              : 'Clôturer la journée'}
        </Button>
      </section>

      {/* Today's Transaction Feed with Soft-Void & Receipt Trigger */}
      <section className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)] overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-4 py-3.5 border-b border-[var(--border-line)]">
          <h2 className="text-sm font-black text-[var(--text-primary)] truncate">
            {isAr ? 'عمليات اليوم' : 'Opérations du jour'}
          </h2>
          <span className="font-num tabular-nums rounded-md bg-[var(--bg-surface-2)] px-2 py-0.5 text-[11px] font-bold text-[var(--text-muted)] shrink-0">
            {feedRows.length}
          </span>
        </div>

        {feedRows.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs font-semibold text-[var(--text-muted)]">
            {isAr
              ? 'لا توجد عمليات مسجلة اليوم بعد'
              : 'Aucune opération enregistrée aujourd’hui'}
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-line)]">
            {feedRows.map((row) => (
              <div
                key={row.key}
                className={cn(
                  'px-3.5 py-3 space-y-2',
                  row.voided && 'opacity-55 bg-[var(--bg-surface-2)]/40'
                )}
              >
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <span
                      className={cn(
                        'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
                        row.kind === 'payment'
                          ? 'border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                          : 'border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]'
                      )}
                    >
                      {row.kind === 'payment' ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p
                          className={cn(
                            'text-[14px] font-extrabold text-[var(--text-primary)] truncate',
                            row.voided && 'line-through'
                          )}
                        >
                          {row.title}
                        </p>
                        {row.voided && (
                          <span className="rounded-md border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] px-1.5 py-0.5 text-[9px] font-black text-[var(--accent-rose)]">
                            {isAr ? 'ملغى' : 'ANNULÉ'}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-semibold text-[var(--text-muted)] truncate">
                        {row.subtitle}
                      </p>
                    </div>
                  </div>

                  <span
                    dir="ltr"
                    className={cn(
                      'font-num tabular-nums text-[14px] font-black shrink-0',
                      row.voided
                        ? 'text-[var(--text-muted)] line-through'
                        : row.kind === 'payment'
                          ? 'text-[var(--accent-emerald)]'
                          : 'text-[var(--accent-rose)]'
                    )}
                  >
                    {row.kind === 'payment' ? '+' : '−'}
                    {formatMAD(row.amountMAD)}
                  </span>
                </div>

                {/* Actions row (Receipt + Soft-void) */}
                {(!row.voided || row.kind === 'payment') && (
                  <div className="flex items-center justify-end gap-2">
                    {row.kind === 'payment' && row.payment && row.member && (
                      <button
                        type="button"
                        onClick={() => onOpenReceipt(row.payment!, row.member!)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-2.5 text-[11px] font-extrabold text-[var(--text-primary)] cursor-pointer"
                      >
                        <ReceiptIcon className="h-3.5 w-3.5 text-[var(--accent-volt)] shrink-0" />
                        <span>{isAr ? 'إرسال الوصل' : 'Reçu'}</span>
                      </button>
                    )}

                    {!row.voided && row.recordId && (
                      <button
                        type="button"
                        onClick={() => {
                          setVoidReason('');
                          setVoidTarget({
                            entityType: row.kind,
                            id: row.recordId,
                            label: row.title,
                            amountMAD: row.amountMAD,
                          });
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)]/50 px-2.5 text-[11px] font-extrabold text-[var(--accent-rose)] cursor-pointer"
                      >
                        <Ban className="h-3.5 w-3.5 shrink-0" />
                        <span>{isAr ? 'إلغاء' : 'Annuler'}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Soft-Void Reason Dialog (records in audit_logs via /api/sync PATCH) */}
      <Dialog
        open={Boolean(voidTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setVoidTarget(null);
            setVoidReason('');
          }
        }}
      >
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-black text-[var(--accent-rose)]">
              {isAr ? 'إلغاء العملية (تسجيل في التدقيق)' : 'Annuler l’opération'}
            </DialogTitle>
            <DialogDescription>
              {voidTarget
                ? `${voidTarget.label} · ${formatMAD(voidTarget.amountMAD)}`
                : ''}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleConfirmVoid} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="gerant-void-reason" className="text-xs font-extrabold">
                {isAr ? 'سبب الإلغاء (إجباري)' : 'Motif d’annulation (obligatoire)'}
              </Label>
              <Input
                id="gerant-void-reason"
                type="text"
                autoComplete="off"
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder={
                  isAr ? 'مثال: خطأ في المبلغ' : 'Ex : Erreur de saisie du montant'
                }
                className="h-11 rounded-xl"
                required
              />
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setVoidTarget(null)}
                disabled={voidSubmitting}
                className="rounded-xl"
              >
                {isAr ? 'رجوع' : 'Retour'}
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={voidSubmitting || !voidReason.trim()}
                className="rounded-xl font-extrabold"
              >
                {voidSubmitting
                  ? isAr
                    ? 'جاري الإلغاء...'
                    : 'Annulation...'
                  : isAr
                    ? 'تأكيد الإلغاء'
                    : 'Confirmer'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
