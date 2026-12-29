import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Calculator,
  Database,
  Download,
  FileSpreadsheet,
  MinusCircle,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import type {
  BackupPayload,
  CashCloseout,
  CheckIn,
  DemoCounts,
  Expense,
  Language,
  MemberWithSummary,
  Payment,
  PaymentMethod,
  SportPlan,
} from '@/types/gym';
import type { Translations } from '@/lib/i18n';
import {
  formatDateTime,
  formatDisplayDate,
  formatMAD,
  getSportDisplayName,
  todayISO,
} from '@/lib/business-logic';
import {
  buildBackupPayloadFromState,
  logExportEventInD1,
  saveCheckInRawToD1,
  saveCloseoutToD1,
  saveExpenseToD1,
  saveMemberToD1,
  saveOpeningFloatToD1,
  savePaymentToD1,
  saveSportPlanToD1,
  validateBackupJson,
} from '@/lib/d1-api';
import { downloadCsv, downloadJson, cn } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/select-native';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { AgeBadge, SportBadge } from '@/components/shared/StatusText';
import { D1StatusCard } from '@/components/shared/CloudSyncBadge';
import { VoidRecordDialog, type VoidTarget } from '@/components/modals/VoidRecordDialog';
import { PurgeDemoDialog } from '@/components/modals/PurgeDemoDialog';
import { ExpenseReportA4Modal } from '@/components/modals/ExpenseReportA4Modal';
import {
  classifyExpenseBucket,
  computeExpenseBucketsSummary,
  getExpenseBucketMeta,
} from '@/lib/expense-buckets';

interface PaymentsBackupViewProps {
  members: MemberWithSummary[];
  payments: Payment[];
  expenses: Expense[];
  cashCloseouts: CashCloseout[];
  checkins: CheckIn[];
  openingFloatMAD: number;
  sportsPlans: SportPlan[];
  lang: Language;
  t: Translations;
  readOnly?: boolean;
  isOwner?: boolean;
  demoCounts?: DemoCounts;
  onPrintReceipt: (payment: Payment, member: MemberWithSummary) => void;
  onOpenRenewForMember: (member: MemberWithSummary) => void;
  onOpenExpenseDrawer: () => void;
  onOpenCloseoutDrawer: () => void;
  onDataChanged: () => Promise<void>;
  loading?: boolean;
  loadError?: string | null;
  lastLoadedAt?: string | null;
}

export const PaymentsBackupView: React.FC<PaymentsBackupViewProps> = ({
  members,
  payments,
  expenses,
  cashCloseouts,
  checkins,
  openingFloatMAD,
  sportsPlans,
  lang,
  t,
  readOnly = false,
  isOwner = false,
  demoCounts = { members: 0, payments: 0, expenses: 0, checkins: 0, closeouts: 0, total: 0 },
  onPrintReceipt,
  onOpenRenewForMember,
  onOpenExpenseDrawer,
  onOpenCloseoutDrawer,
  onDataChanged,
  loading = false,
  loadError = null,
  lastLoadedAt = null,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [methodFilter, setMethodFilter] = useState<string>('all');
  const [sportFilter, setSportFilter] = useState<string>('all');

  const [newPaymentDialogOpen, setNewPaymentDialogOpen] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');

  const [pendingBackup, setPendingBackup] = useState<{
    payload: BackupPayload;
    sportsPlansCount: number;
    membersCount: number;
    paymentsCount: number;
    expensesCount: number;
    checkinsCount: number;
    exportedAt: string;
  } | null>(null);

  const [restoring, setRestoring] = useState(false);
  const [voidTarget, setVoidTarget] = useState<VoidTarget | null>(null);
  const [purgeOpen, setPurgeOpen] = useState(false);
  const [expenseReportOpen, setExpenseReportOpen] = useState(false);

  const memberMap = useMemo(() => {
    const map = new Map<number, MemberWithSummary>();
    for (const m of members) map.set(m.id, m);
    return map;
  }, [members]);

  const planMap = useMemo(() => {
    const map = new Map<number, SportPlan>();
    for (const sp of sportsPlans) {
      if (typeof sp.id === 'number') map.set(sp.id, sp);
    }
    return map;
  }, [sportsPlans]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const p of payments) {
      const m = p.paidAt.slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(m)) set.add(m);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [payments]);

  const filteredPayments = useMemo(() => {
    return payments
      .filter((p) => {
        if (monthFilter !== 'all' && !p.paidAt.startsWith(monthFilter)) return false;
        if (methodFilter !== 'all' && p.paymentMethod !== methodFilter) return false;
        if (sportFilter !== 'all' && String(p.sportPlanId) !== sportFilter) return false;
        return true;
      })
      .sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  }, [payments, monthFilter, methodFilter, sportFilter]);

  const sortedExpenses = useMemo(
    () =>
      expenses
        .slice()
        .sort((a, b) => b.spentAt.localeCompare(a.spentAt)),
    [expenses]
  );

  const sortedCloseouts = useMemo(
    () =>
      cashCloseouts
        .slice()
        .sort((a, b) => b.closedAt.localeCompare(a.closedAt)),
    [cashCloseouts]
  );

  const totalShownMAD = useMemo(
    () =>
      filteredPayments
        .filter((p) => !p.voidedAt)
        .reduce((sum, p) => sum + Number(p.amountMAD || 0), 0),
    [filteredPayments]
  );

  const totalExpensesMAD = useMemo(
    () =>
      sortedExpenses
        .filter((e) => !e.voidedAt)
        .reduce((sum, e) => sum + Number(e.amountMAD || 0), 0),
    [sortedExpenses]
  );

  const expenseBuckets = useMemo(
    () => computeExpenseBucketsSummary(payments, expenses),
    [payments, expenses]
  );

  const handleOpenVoidPayment = (p: Payment, label: string) => {
    const id = p.cloudId || (p.id !== undefined ? `payment-${p.id}` : '');
    if (!id) return;
    setVoidTarget({ entityType: 'payment', id, label });
  };

  const handleOpenVoidExpense = (expense: Expense) => {
    const id = expense.cloudId || (expense.id !== undefined ? `expense-${expense.id}` : '');
    if (!id) return;
    setVoidTarget({
      entityType: 'expense',
      id,
      label: `${t.expenseCategories[expense.category]} · ${formatMAD(expense.amountMAD)}${expense.note ? ` — ${expense.note}` : ''}`,
    });
  };

  const handleOpenVoidCloseout = (closeout: CashCloseout) => {
    const id = closeout.cloudId || (closeout.id !== undefined ? `closeout-${closeout.id}` : '');
    if (!id) return;
    setVoidTarget({
      entityType: 'closeout',
      id,
      label: `${formatDateTime(closeout.closedAt, lang)} · ${formatMAD(closeout.realCashMAD)}`,
    });
  };

  const handleExportJson = () => {
    const payload = buildBackupPayloadFromState({
      sportsPlans,
      members,
      payments,
      checkins,
      expenses,
      cashCloseouts,
      openingFloatMAD,
    });
    downloadJson(`salle-akhlij-backup-${todayISO()}.json`, payload);
    void logExportEventInD1('json_export', {
      members: members.length,
      payments: payments.length,
      expenses: expenses.length,
      closeouts: cashCloseouts.length,
    });
    toast.success(t.payments.jsonExportedToast);
  };

  const handleImportJsonChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const text = await file.text();
    const validation = validateBackupJson(text);
    if (!validation.valid || !validation.payload || !validation.summary) {
      toast.error(t.payments.invalidBackupToast, {
        description: validation.error,
      });
      return;
    }

    setPendingBackup({
      payload: validation.payload,
      sportsPlansCount: validation.summary.sportsPlans,
      membersCount: validation.summary.members,
      paymentsCount: validation.summary.payments,
      expensesCount: validation.summary.expenses ?? 0,
      checkinsCount: validation.summary.checkins,
      exportedAt: validation.summary.exportedAt,
    });
  };

  const handleConfirmRestore = async () => {
    if (!pendingBackup) return;
    setRestoring(true);
    try {
      const d = pendingBackup.payload.data;
      const backupPlans = new Map<number, SportPlan>();
      for (const sp of d.sportsPlans) {
        const saved = await saveSportPlanToD1(sp);
        backupPlans.set(saved.id, saved);
      }
      const backupMembers = new Map<number, MemberWithSummary>();
      for (const m of d.members) {
        const saved = await saveMemberToD1(m);
        backupMembers.set(saved.id, saved as MemberWithSummary);
      }
      for (const p of d.payments) {
        await savePaymentToD1(
          p,
          backupMembers.get(p.memberId) ?? null,
          backupPlans.get(p.sportPlanId) ?? null,
          lang
        );
      }
      for (const c of d.checkins) {
        await saveCheckInRawToD1(c);
      }
      for (const exp of d.expenses) {
        await saveExpenseToD1(exp);
      }
      for (const cl of d.cashCloseouts) {
        await saveCloseoutToD1(cl);
      }
      await saveOpeningFloatToD1(d.openingFloatMAD ?? 0);
      await onDataChanged();
      toast.success(t.payments.restoreSuccessToast);
      setPendingBackup(null);
    } catch {
      toast.error(t.payments.invalidBackupToast);
    } finally {
      setRestoring(false);
    }
  };

  const handleExportMembersCsv = () => {
    const headers = [
      'Code',
      'Full Name',
      'Phone',
      'Age Group',
      'Sport',
      'Status',
      'Latest Duration',
      'End Date',
      'Total Paid (MAD)',
      'Check-Ins',
      'CIN / Guardian Notes',
      'Created At',
    ];
    const rows = members.map((m) => [
      m.memberCode,
      m.fullName,
      m.phone,
      m.ageGroup,
      getSportDisplayName(m.sportPlan, lang),
      m.computedStatus,
      m.latestPayment?.planDuration ?? '',
      m.latestPayment?.endDate ?? '',
      m.totalPaymentsMAD,
      m.checkInCount,
      m.cinOrGuardianNote ?? '',
      m.createdAt.slice(0, 10),
    ]);
    downloadCsv(`akhlij-members-${todayISO()}.csv`, headers, rows);
    void logExportEventInD1('csv_export', { scope: 'members', count: rows.length });
    toast.success(t.payments.csvExportedToast);
  };

  const handleExportPaymentsCsv = () => {
    const headers = [
      'Receipt No',
      'Member Code',
      'Member Name',
      'Age Group',
      'Sport',
      'Duration',
      'Amount (MAD)',
      'Method',
      'Start Date',
      'End Date',
      'Paid At',
      'Notes',
    ];
    const rows = payments
      .slice()
      .sort((a, b) => b.paidAt.localeCompare(a.paidAt))
      .map((p) => {
        const m = memberMap.get(p.memberId);
        const sp = planMap.get(p.sportPlanId);
        return [
          `AKH-R${String(p.id ?? 0).padStart(4, '0')}`,
          m?.memberCode ?? '',
          m?.fullName ?? '',
          m?.ageGroup ?? '',
          getSportDisplayName(sp, lang),
          p.planDuration,
          p.amountMAD,
          p.paymentMethod,
          p.startDate,
          p.endDate,
          p.paidAt,
          p.notes ?? '',
        ];
      });
    downloadCsv(`akhlij-payments-${todayISO()}.csv`, headers, rows);
    void logExportEventInD1('csv_export', { scope: 'payments', count: rows.length });
    toast.success(t.payments.csvExportedToast);
  };

  const handleExportExpensesCsv = () => {
    const headers = ['Date', 'Category', 'Amount (MAD)', 'Note', 'Recorded At'];
    const rows = sortedExpenses.map((e) => [
      e.date,
      t.expenseCategories[e.category],
      e.amountMAD,
      e.note ?? '',
      e.spentAt,
    ]);
    downloadCsv(`akhlij-expenses-${todayISO()}.csv`, headers, rows);
    void logExportEventInD1('csv_export', { scope: 'expenses', count: rows.length });
    toast.success(t.payments.csvExportedToast);
  };



  const handleStartNewPayment = () => {
    const target = memberMap.get(Number(selectedMemberId));
    if (!target) return;
    setNewPaymentDialogOpen(false);
    setSelectedMemberId('');
    onOpenRenewForMember(target);
  };

  return (
    <div className="space-y-5">
      <Tabs defaultValue="ledger" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="ledger" className="rounded-lg">
              {t.payments.tabLedger}
            </TabsTrigger>
            <TabsTrigger value="expenses" className="rounded-lg">
              {t.payments.tabExpenses}
            </TabsTrigger>
            <TabsTrigger value="backup" className="rounded-lg">
              {t.payments.tabBackup}
            </TabsTrigger>
          </TabsList>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void onDataChanged();
            }}
            disabled={loading}
            className="h-10 rounded-xl px-3.5 font-extrabold border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)] text-[var(--accent-cyan)] hover:bg-[var(--accent-cyan)] hover:text-[#041016]"
          >
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
            <span>{lang === 'ar' ? 'تحديث' : 'Actualiser'}</span>
          </Button>
        </div>

        {/* Tab 1: Payments Ledger */}
        <TabsContent value="ledger" className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <NativeSelect
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                className="w-40 rounded-xl"
                aria-label="Month filter"
              >
                <option value="all">{t.payments.monthFilterAll}</option>
                {availableMonths.map((ym) => (
                  <option key={ym} value={ym}>
                    {ym}
                  </option>
                ))}
              </NativeSelect>

              <NativeSelect
                value={sportFilter}
                onChange={(e) => setSportFilter(e.target.value)}
                className="w-48 rounded-xl"
                aria-label={t.common.sport}
              >
                <option value="all">{t.members.allSports}</option>
                {sportsPlans.map((sp) => (
                  <option key={sp.id} value={String(sp.id)}>
                    {getSportDisplayName(sp, lang)}
                  </option>
                ))}
              </NativeSelect>

              <NativeSelect
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value)}
                className="w-44 rounded-xl"
                aria-label="Payment method filter"
              >
                <option value="all">{t.common.all}</option>
                {(['cash', 'transfer', 'association_fee'] as PaymentMethod[]).map((m) => (
                  <option key={m} value={m}>
                    {t.methods[m]}
                  </option>
                ))}
              </NativeSelect>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2.5 text-sm text-[var(--text-secondary)] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-line)] px-4 py-2.5">
                <span>
                  {t.payments.paymentsCount}:{' '}
                  <strong className="font-num tabular-nums text-[var(--text-primary)]">
                    {filteredPayments.length}
                  </strong>
                </span>
                <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                <span>
                  {t.payments.totalShown}:{' '}
                  <strong className="font-num tabular-nums text-base font-extrabold text-[var(--accent-volt)]">
                    {formatMAD(totalShownMAD)}
                  </strong>
                </span>
              </div>

              {!readOnly && (
                <Button
                  size="lg"
                  onClick={() => {
                    setSelectedMemberId(members[0] ? String(members[0].id) : '');
                    setNewPaymentDialogOpen(true);
                  }}
                  disabled={members.length === 0}
                >
                  <Plus className="h-4.5 w-4.5" />
                  <span>{t.payments.addPaymentBtn}</span>
                </Button>
              )}
            </div>
          </div>

          <Card className="overflow-hidden">
            {filteredPayments.length === 0 ? (
              <div className="py-14 text-center text-base font-semibold text-[var(--text-muted)]">
                {t.payments.emptyLedger}
              </div>
            ) : (
              <>
                {!readOnly && (
                  <div className="sm:hidden divide-y divide-[var(--border-line)]">
                    {filteredPayments.map((p) => {
                      const member = memberMap.get(p.memberId);
                      const sp = planMap.get(p.sportPlanId);
                      const receiptNo = `AKH-R${String(p.id ?? 0).padStart(4, "0")}`;
                      const isVoided = Boolean(p.voidedAt);
                      const payLabel = `${receiptNo} — ${member?.fullName ?? (p.notes?.trim() || "—")} (${formatMAD(p.amountMAD)})`;
                      return (
                        <div
                          key={`mp-${p.id}`}
                          className={cn("p-3.5 space-y-2.5", isVoided && "opacity-65")}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className={cn("text-sm font-extrabold text-[var(--text-primary)]", isVoided && "line-through")}>
                                  {member?.fullName ?? (p.notes?.trim() || "—")}
                                </p>
                                {p.isDemo && (
                                  <span className="rounded-md border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-amber)]">
                                    TEST
                                  </span>
                                )}
                                {isVoided && (
                                  <span className="rounded-md border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-rose)]">
                                    {lang === "ar" ? "ملغى / ANNULÉ" : "ANNULÉ"}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                                <span className="font-num tabular-nums" dir="ltr">{receiptNo}</span>
                                {" · "}
                                {p.isInsurance
                                  ? lang === "ar"
                                    ? "التأمين السنوي"
                                    : "Assurance annuelle"
                                  : getSportDisplayName(sp, lang)}
                                {" · "}
                                {t.methods[p.paymentMethod]}
                              </p>
                            </div>
                            <span
                              dir="ltr"
                              className={cn(
                                "font-num tabular-nums text-sm font-black shrink-0",
                                isVoided ? "line-through text-[var(--text-muted)]" : "text-[var(--accent-volt)]"
                              )}
                            >
                              {formatMAD(p.amountMAD)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-line)]">
                            <span className="font-num tabular-nums text-[11px] text-[var(--text-muted)]">
                              {formatDateTime(p.paidAt, lang)}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {member && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-9 px-3 text-xs font-extrabold rounded-xl"
                                  onClick={() => onPrintReceipt(p, member)}
                                >
                                  <Receipt className="h-3.5 w-3.5" />
                                  <span>{lang === "ar" ? "إرسال الوصل" : "Envoyer le reçu"}</span>
                                </Button>
                              )}
                              {!isVoided && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-9 w-9 text-[var(--text-muted)] hover:text-[var(--accent-rose)] hover:bg-[var(--accent-rose-soft)]"
                                  onClick={() => handleOpenVoidPayment(p, payLabel)}
                                  aria-label={lang === "ar" ? "إلغاء العملية" : "Annuler"}
                                >
                                  <Ban className="h-4 w-4" />
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              <div className={cn("overflow-x-auto", !readOnly && "hidden sm:block")}>
                <table className="w-full text-[15px]">
                  <thead className="bg-[var(--bg-surface-2)] border-b border-[var(--border-line)] text-xs uppercase tracking-wide text-[var(--text-muted)]">
                    <tr>
                      <th className="py-3.5 px-4 text-start font-bold">{t.receipt.receiptNumber}</th>
                      <th className="py-3.5 px-4 text-start font-bold">{t.receipt.member}</th>
                      <th className="py-3.5 px-4 text-start font-bold">{t.receipt.sport}</th>
                      <th className="py-3.5 px-4 text-start font-bold">{t.receipt.period}</th>
                      <th className="py-3.5 px-4 text-start font-bold">{t.receipt.method}</th>
                      <th className="py-3.5 px-4 text-start font-bold">{t.receipt.paidAt}</th>
                      <th className="py-3.5 px-4 text-end font-bold">{t.receipt.amountPaid}</th>
                      <th className="py-3.5 px-4 text-end font-bold">{t.common.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-line)]">
                    {filteredPayments.map((p) => {
                      const member = memberMap.get(p.memberId);
                      const sp = planMap.get(p.sportPlanId);
                      const receiptNo = `AKH-R${String(p.id ?? 0).padStart(4, '0')}`;
                      const isVoided = Boolean(p.voidedAt);
                      const payLabel = `${receiptNo} — ${member?.fullName ?? (p.notes?.trim() || '—')} (${formatMAD(p.amountMAD)})`;
                      return (
                        <tr
                          key={p.id}
                          className={cn(
                            'hover:bg-[var(--bg-surface-hover)]/75 transition-colors',
                            isVoided && 'opacity-60'
                          )}
                        >
                          <td className="py-3.5 px-4 font-num tabular-nums text-xs font-bold text-[var(--text-secondary)] whitespace-nowrap">
                            {receiptNo}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p
                                className={cn(
                                  'text-[15px] font-extrabold text-[var(--text-primary)]',
                                  isVoided && 'line-through'
                                )}
                              >
                                {member?.fullName ?? (p.notes?.trim() || '—')}
                              </p>
                              {p.isDemo && (
                                <span className="rounded-md border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-amber)]">
                                  TEST
                                </span>
                              )}
                              {isVoided && (
                                <span className="rounded-md border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-rose)]">
                                  {lang === 'ar' ? 'ملغى' : 'Annulé'}
                                </span>
                              )}
                              {member && <AgeBadge ageGroup={member.ageGroup} t={t} />}
                            </div>
                            {member && (
                              <p className="font-num tabular-nums text-xs text-[var(--text-muted)]">
                                {member.memberCode}
                              </p>
                            )}
                            {isVoided && p.voidReason && (
                              <p className="text-[11px] text-[var(--accent-rose)] mt-0.5">
                                {p.voidReason} {p.voidedByRole ? `(${p.voidedByRole})` : ''}
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="space-y-0.5">
                              <SportBadge
                                label={getSportDisplayName(sp, lang)}
                                colorBadge={sp?.colorBadge ?? 'emerald'}
                              />
                              <p className="text-xs text-[var(--text-muted)] px-1">
                                {t.plans[p.planDuration]}
                              </p>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-num tabular-nums text-xs font-semibold text-[var(--text-secondary)] whitespace-nowrap">
                            {formatDisplayDate(p.startDate, lang)} →{' '}
                            {formatDisplayDate(p.endDate, lang)}
                          </td>
                          <td className="py-3.5 px-4 text-sm text-[var(--text-secondary)] whitespace-nowrap">
                            {t.methods[p.paymentMethod]}
                          </td>
                          <td className="py-3.5 px-4 font-num tabular-nums text-xs text-[var(--text-muted)] whitespace-nowrap">
                            {formatDateTime(p.paidAt, lang)}
                          </td>
                          <td
                            className={cn(
                              'py-3.5 px-4 font-num tabular-nums text-base font-extrabold text-end whitespace-nowrap',
                              isVoided
                                ? 'line-through text-[var(--text-muted)]'
                                : 'text-[var(--accent-volt)]'
                            )}
                          >
                            {formatMAD(p.amountMAD)}
                          </td>
                          <td className="py-3.5 px-4 text-end whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {member && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-9 px-3 text-xs font-bold rounded-xl"
                                  onClick={() => onPrintReceipt(p, member)}
                                  title={lang === 'ar' ? 'إرسال الوصل' : 'Envoyer le reçu'}
                                  aria-label={lang === 'ar' ? 'إرسال الوصل' : 'Envoyer le reçu'}
                                >
                                  <Receipt className="h-3.5 w-3.5" />
                                  <span>{lang === 'ar' ? 'إرسال الوصل' : 'Envoyer le reçu'}</span>
                                </Button>
                              )}
                              {!isVoided && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-9 w-9 text-[var(--text-muted)] hover:text-[var(--accent-rose)] hover:bg-[var(--accent-rose-soft)]"
                                  onClick={() => handleOpenVoidPayment(p, payLabel)}
                                  title={lang === 'ar' ? 'إلغاء العملية' : 'Annuler'}
                                  aria-label={lang === 'ar' ? 'إلغاء العملية' : 'Annuler'}
                                >
                                  <Ban className="h-4 w-4" />
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </Card>
        </TabsContent>

        {/* Tab 2: Daily Expenses & Cash Closeout History */}
        <TabsContent value="expenses" className="space-y-5">
          {/* Expenses Buckets Summary Bar: Operating, Staff, Owner Withdrawals, Real Profit, Cash Remaining */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-line)] p-3.5 space-y-1">
              <p className="text-[11px] font-bold text-[var(--text-muted)]">
                {lang === 'ar' ? 'مصاريف التسيير' : 'Charges d’exploitation'}
              </p>
              <p className="font-num tabular-nums text-lg font-extrabold text-[var(--accent-rose)]">
                {formatMAD(expenseBuckets.operatingMAD)}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--accent-cyan-border)] p-3.5 space-y-1">
              <p className="text-[11px] font-bold text-[var(--accent-cyan)]">
                {lang === 'ar' ? 'رواتب وتسبيقات الطاقم' : 'Salaires & avances'}
              </p>
              <p className="font-num tabular-nums text-lg font-extrabold text-[var(--text-primary)]">
                {formatMAD(expenseBuckets.staffMAD)}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--accent-amber-border)] p-3.5 space-y-1">
              <p className="text-[11px] font-bold text-[var(--accent-amber)]">
                {lang === 'ar' ? 'سحب المالك' : 'Retraits propriétaire'}
              </p>
              <p className="font-num tabular-nums text-lg font-extrabold text-[var(--text-primary)]">
                {formatMAD(expenseBuckets.ownerWithdrawalMAD)}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--accent-emerald-border)] p-3.5 space-y-1">
              <p className="text-[11px] font-extrabold text-[var(--accent-emerald)]">
                {lang === 'ar' ? 'الربح الحقيقي' : 'Bénéfice réel'}
              </p>
              <p className="font-num tabular-nums text-lg font-extrabold text-[var(--accent-emerald)]">
                {expenseBuckets.realProfitMAD < 0 ? '−' : ''}
                {formatMAD(Math.abs(expenseBuckets.realProfitMAD))}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--accent-primary-border)] p-3.5 space-y-1 sm:col-span-2 lg:col-span-1">
              <p className="text-[11px] font-extrabold text-[var(--accent-primary)]">
                {lang === 'ar' ? 'المتبقي في الصندوق' : 'Reste en caisse'}
              </p>
              <p className="font-num tabular-nums text-lg font-extrabold text-[var(--text-primary)]">
                {expenseBuckets.cashRemainingInDrawerMAD < 0 ? '−' : ''}
                {formatMAD(Math.abs(expenseBuckets.cashRemainingInDrawerMAD))}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm text-[var(--text-secondary)] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-line)] px-4 py-2">
              <span>
                {t.dashboard.heroExpensesLabel}:{' '}
                <strong className="font-num tabular-nums text-base font-extrabold text-[var(--accent-rose)]">
                  {formatMAD(totalExpensesMAD)}
                </strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setExpenseReportOpen(true)}>
                <Printer className="h-4 w-4 text-[var(--accent-primary)]" />
                <span>{lang === 'ar' ? 'طباعة تقرير A4' : 'Imprimer A4'}</span>
              </Button>
              <Button variant="outline" size="sm" onClick={handleExportExpensesCsv}>
                <FileSpreadsheet className="h-4 w-4 text-[var(--accent-emerald)]" />
                <span>{t.cashDrawer.exportExpensesCsvBtn}</span>
              </Button>
              {!readOnly && (
                <>
                  <Button variant="outline" size="sm" onClick={onOpenCloseoutDrawer}>
                    <Calculator className="h-4 w-4 text-[var(--accent-cyan)]" />
                    <span>{t.dashboard.quickCloseout}</span>
                  </Button>
                  <Button size="sm" onClick={onOpenExpenseDrawer}>
                    <MinusCircle className="h-4 w-4" />
                    <span>{t.dashboard.quickExpense}</span>
                  </Button>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Expenses List */}
            <Card className="lg:col-span-7 overflow-hidden">
              <CardHeader className="border-b border-[var(--border-line)] pb-3">
                <CardTitle>{t.dashboard.heroExpensesLabel}</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {sortedExpenses.length === 0 ? (
                  <div className="py-12 text-center text-sm text-[var(--text-muted)]">
                    {t.cashDrawer.emptyExpenses}
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border-line)]">
                    {sortedExpenses.map((exp) => {
                      const isVoided = Boolean(exp.voidedAt);
                      const bucketMeta = getExpenseBucketMeta(classifyExpenseBucket(exp), lang);
                      return (
                        <div
                          key={exp.id ?? exp.spentAt}
                          className={cn(
                            'flex items-center justify-between gap-3 px-5 py-4 hover:bg-[var(--bg-surface-hover)]/70 transition-colors',
                            isVoided && 'opacity-60'
                          )}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={cn(
                                  'text-[15px] font-extrabold text-[var(--text-primary)]',
                                  isVoided && 'line-through'
                                )}
                              >
                                {t.expenseCategories[exp.category]}
                              </span>
                              <span
                                className={cn(
                                  'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap',
                                  bucketMeta.badgeClass
                                )}
                              >
                                <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', bucketMeta.dotClass)} aria-hidden="true" />
                                <span>{bucketMeta.shortLabel}</span>
                              </span>
                              {exp.isDemo && (
                                <span className="rounded-md border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-amber)]">
                                  TEST
                                </span>
                              )}
                              {isVoided && (
                                <span className="rounded-md border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-rose)]">
                                  {lang === 'ar' ? 'ملغى' : 'Annulé'}
                                </span>
                              )}
                              <span className="font-num tabular-nums text-xs text-[var(--text-muted)]">
                                {formatDisplayDate(exp.date, lang)}
                              </span>
                            </div>
                            {exp.note && (
                              <p className="text-sm text-[var(--text-muted)] truncate">{exp.note}</p>
                            )}
                            {isVoided && exp.voidReason && (
                              <p className="text-[11px] text-[var(--accent-rose)]">
                                {exp.voidReason} {exp.voidedByRole ? `(${exp.voidedByRole})` : ''}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={cn(
                                'font-num tabular-nums text-base font-extrabold',
                                isVoided
                                  ? 'line-through text-[var(--text-muted)]'
                                  : 'text-[var(--accent-rose)]'
                              )}
                            >
                              −{formatMAD(exp.amountMAD)}
                            </span>
                            {!isVoided && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-9 w-9 text-[var(--text-muted)] hover:text-[var(--accent-rose)] hover:bg-[var(--accent-rose-soft)]"
                                onClick={() => handleOpenVoidExpense(exp)}
                                title={lang === 'ar' ? 'إلغاء المصروف' : 'Annuler'}
                                aria-label={lang === 'ar' ? 'إلغاء المصروف' : 'Annuler'}
                              >
                                <Ban className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Cash Closeout History */}
            <Card className="lg:col-span-5 overflow-hidden">
              <CardHeader className="border-b border-[var(--border-line)] pb-3">
                <CardTitle>{t.cashDrawer.recentCloseoutsTitle}</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {sortedCloseouts.length === 0 ? (
                  <div className="py-12 text-center text-sm text-[var(--text-muted)]">
                    {t.cashDrawer.emptyCloseouts}
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border-line)]">
                    {sortedCloseouts.map((c) => {
                      const isVoided = Boolean(c.voidedAt);
                      const varClass = isVoided
                        ? 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-line)]'
                        : c.varianceMAD === 0
                          ? 'bg-[var(--accent-volt-soft)] text-[var(--accent-volt)] border-[var(--accent-volt-border)]'
                          : c.varianceMAD < -20
                            ? 'bg-[var(--accent-rose-soft)] text-[var(--accent-rose)] border-[var(--accent-rose-border)]'
                            : 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] border-[var(--accent-amber-border)]';
                      return (
                        <div
                          key={c.id ?? c.closedAt}
                          className={cn('px-5 py-4 space-y-2', isVoided && 'opacity-60')}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={cn(
                                  'font-num tabular-nums text-sm font-bold text-[var(--text-primary)]',
                                  isVoided && 'line-through'
                                )}
                              >
                                {formatDateTime(c.closedAt, lang)}
                              </span>
                              {c.isDemo && (
                                <span className="rounded-md border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-amber)]">
                                  TEST
                                </span>
                              )}
                              {isVoided && (
                                <span className="rounded-md border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-rose)]">
                                  {lang === 'ar' ? 'ملغى' : 'Annulé'}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span
                                className={cn(
                                  'font-num tabular-nums rounded-full border px-3 py-0.5 text-xs font-extrabold',
                                  varClass,
                                  isVoided && 'line-through'
                                )}
                              >
                                {c.varianceMAD > 0 ? '+' : ''}
                                {formatMAD(c.varianceMAD)}
                              </span>
                              {isOwner && !isVoided && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-[var(--text-muted)] hover:text-[var(--accent-rose)] hover:bg-[var(--accent-rose-soft)]"
                                  onClick={() => handleOpenVoidCloseout(c)}
                                  title={lang === 'ar' ? 'إلغاء الإغلاق' : 'Annuler la clôture'}
                                  aria-label={lang === 'ar' ? 'إلغاء الإغلاق' : 'Annuler la clôture'}
                                >
                                  <Ban className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-xs text-[var(--text-muted)]">
                            <span>
                              {t.cashDrawer.expectedCashLabel}:{' '}
                              <strong className="font-num tabular-nums text-[var(--text-secondary)]">
                                {formatMAD(c.expectedCashMAD)}
                              </strong>
                            </span>
                            <span className="text-end">
                              {t.cashDrawer.realColumnTitle}:{' '}
                              <strong className="font-num tabular-nums text-[var(--text-primary)]">
                                {formatMAD(c.realCashMAD)}
                              </strong>
                            </span>
                          </div>
                          {c.note && (
                            <p className="text-xs text-[var(--text-muted)] italic">{c.note}</p>
                          )}
                          {isVoided && c.voidReason && (
                            <p className="text-[11px] text-[var(--accent-rose)]">
                              {c.voidReason} {c.voidedByRole ? `(${c.voidedByRole})` : ''}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Tab 3: Backup & CSV Exports */}
        <TabsContent value="backup" className="space-y-5 max-w-3xl">
          <D1StatusCard
            loading={loading}
            error={loadError}
            lastLoadedAt={lastLoadedAt}
            closeoutsCount={cashCloseouts.length}
            transactionsCount={payments.length + expenses.length}
            lang={lang}
            showDiagnostics={isOwner}
            onRefresh={() => {
              void onDataChanged();
            }}
          />

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Database className="h-5 w-5 text-[var(--accent-volt)]" />
                <span>{t.payments.backupTitle}</span>
              </CardTitle>
              <CardDescription>{t.payments.backupSubtitle}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Button onClick={handleExportJson} size="lg" className="justify-start">
                  <Download className="h-4.5 w-4.5" />
                  <span>{t.payments.exportJsonBtn}</span>
                </Button>

                {!readOnly && (
                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/json,.json"
                      className="hidden"
                      onChange={handleImportJsonChange}
                    />
                    <Button
                      variant="outline"
                      size="lg"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full justify-start"
                    >
                      <Upload className="h-4.5 w-4.5" />
                      <span>{t.payments.importJsonBtn}</span>
                    </Button>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-[var(--border-line)] grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Button
                  variant="secondary"
                  onClick={handleExportMembersCsv}
                  className="justify-start h-11 text-sm"
                >
                  <FileSpreadsheet className="h-4 w-4 text-[var(--accent-volt)]" />
                  <span>{t.payments.exportMembersCsvBtn}</span>
                </Button>

                <Button
                  variant="secondary"
                  onClick={handleExportPaymentsCsv}
                  className="justify-start h-11 text-sm"
                >
                  <FileSpreadsheet className="h-4 w-4 text-[var(--accent-volt)]" />
                  <span>{t.payments.exportPaymentsCsvBtn}</span>
                </Button>

                <Button
                  variant="secondary"
                  onClick={handleExportExpensesCsv}
                  className="justify-start h-11 text-sm"
                >
                  <FileSpreadsheet className="h-4 w-4 text-[var(--accent-volt)]" />
                  <span>{t.cashDrawer.exportExpensesCsvBtn}</span>
                </Button>
              </div>
            </CardContent>
          </Card>

          {isOwner && (
            <Card className="border-[var(--accent-amber-border)]">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-[var(--accent-amber)]">
                  <Trash2 className="h-5 w-5" />
                  <span>
                    {lang === 'ar'
                      ? 'البيانات التدريبية (للمالك فقط)'
                      : 'Données de test / formation (Propriétaire)'}
                  </span>
                </CardTitle>
                <CardDescription>
                  {lang === 'ar'
                    ? `يوجد حالياً ${demoCounts.total} سجل تجريبي. يمكنك مسحها بأمان دون المساس بالبيانات الحقيقية.`
                    : `${demoCounts.total} enregistrement(s) de test détecté(s). Purge sécurisée sans toucher aux vraies données.`}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button
                  variant="destructive"
                  size="lg"
                  disabled={demoCounts.total === 0}
                  onClick={() => setPurgeOpen(true)}
                >
                  <Trash2 className="h-4.5 w-4.5" />
                  <span>
                    {lang === 'ar'
                      ? `مسح بيانات التجربة (${demoCounts.total})`
                      : `Purger les données de test (${demoCounts.total})`}
                  </span>
                </Button>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      {/* Select Member for New Payment */}
      <Dialog open={newPaymentDialogOpen} onOpenChange={setNewPaymentDialogOpen}>
        <DialogContent className="no-print max-w-sm">
          <DialogHeader>
            <DialogTitle>{t.payments.addPaymentTitle}</DialogTitle>
            <DialogDescription>{t.payments.selectMember}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="select-member-pay">{t.receipt.member}</Label>
            <NativeSelect
              id="select-member-pay"
              value={selectedMemberId}
              onChange={(e) => setSelectedMemberId(e.target.value)}
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.memberCode} — {m.fullName}
                </option>
              ))}
            </NativeSelect>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewPaymentDialogOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button onClick={handleStartNewPayment} disabled={!selectedMemberId}>
              {t.common.renew}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Overwrite Confirmation Modal for JSON Restore */}
      <Dialog
        open={!!pendingBackup}
        onOpenChange={(open) => !open && setPendingBackup(null)}
      >
        <DialogContent className="no-print max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[var(--accent-amber)]">
              <AlertTriangle className="h-5 w-5" />
              <span>{t.payments.restoreModalTitle}</span>
            </DialogTitle>
            <DialogDescription>{t.payments.restoreModalBody}</DialogDescription>
          </DialogHeader>

          {pendingBackup && (
            <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-2)] p-4 text-sm space-y-1">
              <p className="font-bold text-[var(--text-primary)]">
                {t.payments.restoreSummaryLabel
                  .replace('{s}', String(pendingBackup.sportsPlansCount))
                  .replace('{m}', String(pendingBackup.membersCount))
                  .replace('{p}', String(pendingBackup.paymentsCount))
                  .replace('{e}', String(pendingBackup.expensesCount))
                  .replace('{c}', String(pendingBackup.checkinsCount))}
              </p>
              <p className="font-num tabular-nums text-[var(--text-muted)]">
                {formatDateTime(pendingBackup.exportedAt, lang)}
              </p>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setPendingBackup(null)}>
              {t.common.cancel}
            </Button>
            <Button variant="destructive" onClick={handleConfirmRestore} disabled={restoring}>
              {restoring ? t.common.loading : t.payments.restoreConfirmBtn}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <VoidRecordDialog
        target={voidTarget}
        lang={lang}
        onOpenChange={(open) => !open && setVoidTarget(null)}
        onVoided={onDataChanged}
      />

      <ExpenseReportA4Modal
        open={expenseReportOpen}
        onOpenChange={setExpenseReportOpen}
        payments={payments}
        expenses={expenses}
        periodLabel={lang === 'ar' ? 'السجل الكامل للصندوق' : 'Historique complet de la caisse'}
        lang={lang}
        t={t}
      />

      {isOwner && (
        <PurgeDemoDialog
          open={purgeOpen}
          onOpenChange={setPurgeOpen}
          demoCounts={demoCounts}
          lang={lang}
          onPurged={onDataChanged}
        />
      )}
    </div>
  );
};
