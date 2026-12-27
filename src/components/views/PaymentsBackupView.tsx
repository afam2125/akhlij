import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Clock,
  CloudOff,
  CloudUpload,
  Database,
  Download,
  FileSpreadsheet,
  MinusCircle,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import type {
  BackupPayload,
  CashCloseout,
  CloudSyncMeta,
  CloudSyncStatus,
  Expense,
  Language,
  MemberWithSummary,
  Payment,
  PaymentMethod,
  SportPlan,
  UserRole,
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
  clearAllMemberData,
  createFullBackupPayload,
  db,
  restoreFullBackup,
  seedDemoData,
  validateBackupJson,
} from '@/lib/db';
import { downloadCsv, downloadJson } from '@/lib/utils';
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
import { CloudSyncSettingsCard } from '@/components/shared/CloudSyncBadge';
import { cn } from '@/lib/utils';

interface PaymentsBackupViewProps {
  members: MemberWithSummary[];
  payments: Payment[];
  expenses: Expense[];
  cashCloseouts: CashCloseout[];
  sportsPlans: SportPlan[];
  lang: Language;
  t: Translations;
  userRole?: UserRole;
  onPrintReceipt: (payment: Payment, member: MemberWithSummary) => void;
  onOpenRenewForMember: (member: MemberWithSummary) => void;
  onOpenExpenseDrawer: () => void;
  onOpenCloseoutDrawer: () => void;
  cloudSyncMeta?: CloudSyncMeta;
  cloudSyncStatus?: CloudSyncStatus;
  cloudPendingCount?: number;
  onSyncNow?: () => void;
}

export const PaymentsBackupView: React.FC<PaymentsBackupViewProps> = ({
  members,
  payments,
  expenses,
  cashCloseouts,
  sportsPlans,
  lang,
  t,
  userRole = 'owner',
  onPrintReceipt,
  onOpenRenewForMember,
  onOpenExpenseDrawer,
  onOpenCloseoutDrawer,
  cloudSyncMeta,
  cloudSyncStatus = 'pending',
  cloudPendingCount = 0,
  onSyncNow,
}) => {
  const isOwner = userRole === 'owner';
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

  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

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
    () => filteredPayments.reduce((sum, p) => sum + Number(p.amountMAD || 0), 0),
    [filteredPayments]
  );

  const totalExpensesMAD = useMemo(
    () => sortedExpenses.reduce((sum, e) => sum + Number(e.amountMAD || 0), 0),
    [sortedExpenses]
  );

  const handleDeleteExpense = async (id?: number) => {
    if (!isOwner || !id) return;
    await db.expenses.delete(id);
    toast.success(t.cashDrawer.expenseDeletedToast);
  };

  const handleExportJson = async () => {
    const payload = await createFullBackupPayload();
    downloadJson(`salle-akhlij-backup-${todayISO()}.json`, payload);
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
    if (!isOwner || !pendingBackup) return;
    try {
      await restoreFullBackup(pendingBackup.payload);
      toast.success(t.payments.restoreSuccessToast);
      setPendingBackup(null);
    } catch {
      toast.error(t.payments.invalidBackupToast);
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
    toast.success(t.payments.csvExportedToast);
  };

  const handleClearDemo = async () => {
    if (!isOwner) return;
    await clearAllMemberData();
    setClearConfirmOpen(false);
    toast.success(t.payments.clearDemoSuccessToast);
  };

  const handleLoadDemo = async () => {
    if (!isOwner) return;
    await seedDemoData();
    toast.success(t.payments.loadDemoSuccessToast);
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
            {isOwner && (
              <TabsTrigger value="backup" className="rounded-lg">
                {t.payments.tabBackup}
              </TabsTrigger>
            )}
          </TabsList>

          {onSyncNow && (
            <div className="flex flex-wrap items-center gap-2">
              {cloudSyncMeta?.lastSyncedAt && (
                <span
                  className={cn(
                    'hidden sm:inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold font-num tabular-nums whitespace-nowrap',
                    cloudSyncStatus === 'synced'
                      ? 'border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] text-[var(--accent-volt)]'
                      : cloudSyncStatus === 'offline'
                        ? 'border-[var(--border-strong)] bg-[var(--bg-surface-2)] text-[var(--text-muted)]'
                        : 'border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
                  )}
                >
                  {cloudSyncStatus === 'synced' ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  ) : cloudSyncStatus === 'offline' ? (
                    <CloudOff className="h-3.5 w-3.5 shrink-0" />
                  ) : cloudSyncStatus === 'syncing' ? (
                    <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" />
                  ) : (
                    <Clock className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>
                    {t.cloudSync.lastSyncedCountsLabel
                      .replace('{c}', String(cloudSyncMeta.lastSyncedCloseouts))
                      .replace('{t}', String(cloudSyncMeta.lastSyncedTransactions))}
                  </span>
                </span>
              )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onSyncNow}
                disabled={cloudSyncStatus === 'syncing' || cloudSyncStatus === 'offline'}
                className={cn(
                  'h-10 rounded-xl px-3.5 font-extrabold border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)] text-[var(--accent-cyan)] hover:bg-[var(--accent-cyan)] hover:text-[#041016]',
                  cloudSyncStatus === 'pending' &&
                    'border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] text-[var(--accent-volt)] hover:bg-[var(--accent-volt)] hover:text-[var(--accent-volt-ink)]'
                )}
              >
                {cloudSyncStatus === 'syncing' ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <CloudUpload className="h-4 w-4" />
                )}
                <span>
                  {cloudSyncStatus === 'syncing'
                    ? t.cloudSync.statusSyncing
                    : t.cloudSync.syncToCloudBtn}
                </span>
              </Button>
            </div>
          )}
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
            </div>
          </div>

          <Card className="overflow-hidden">
            {filteredPayments.length === 0 ? (
              <div className="py-14 text-center text-base font-semibold text-[var(--text-muted)]">
                {t.payments.emptyLedger}
              </div>
            ) : (
              <div className="overflow-x-auto">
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
                      return (
                        <tr key={p.id} className="hover:bg-[var(--bg-surface-hover)]/75 transition-colors">
                          <td className="py-3.5 px-4 font-num tabular-nums text-xs font-bold text-[var(--text-secondary)] whitespace-nowrap">
                            {receiptNo}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <p className="text-[15px] font-extrabold text-[var(--text-primary)]">
                                {member?.fullName ?? '—'}
                              </p>
                              {member && <AgeBadge ageGroup={member.ageGroup} t={t} />}
                            </div>
                            {member && (
                              <p className="font-num tabular-nums text-xs text-[var(--text-muted)]">
                                {member.memberCode}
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
                          <td className="py-3.5 px-4 font-num tabular-nums text-base font-extrabold text-[var(--accent-volt)] text-end whitespace-nowrap">
                            {formatMAD(p.amountMAD)}
                          </td>
                          <td className="py-3.5 px-4 text-end whitespace-nowrap">
                            {member && (
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-9 px-3 text-xs font-bold rounded-xl"
                                onClick={() => onPrintReceipt(p, member)}
                              >
                                <Receipt className="h-3.5 w-3.5" />
                                <span>{t.payments.receiptBtn}</span>
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </TabsContent>

        {/* Tab 2: Daily Expenses & Cash Closeout History */}
        <TabsContent value="expenses" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm text-[var(--text-secondary)] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-line)] px-4 py-2.5">
              <span>
                {t.dashboard.heroExpensesLabel}:{' '}
                <strong className="font-num tabular-nums text-base font-extrabold text-[var(--accent-rose)]">
                  {formatMAD(totalExpensesMAD)}
                </strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleExportExpensesCsv}>
                <FileSpreadsheet className="h-4 w-4 text-[var(--accent-volt)]" />
                <span>{t.cashDrawer.exportExpensesCsvBtn}</span>
              </Button>
              <Button variant="outline" size="sm" onClick={onOpenCloseoutDrawer}>
                <Calculator className="h-4 w-4 text-[var(--accent-cyan)]" />
                <span>{t.dashboard.quickCloseout}</span>
              </Button>
              <Button size="sm" onClick={onOpenExpenseDrawer}>
                <MinusCircle className="h-4 w-4" />
                <span>{t.dashboard.quickExpense}</span>
              </Button>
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
                    {sortedExpenses.map((exp) => (
                      <div
                        key={exp.id ?? exp.spentAt}
                        className="flex items-center justify-between gap-3 px-5 py-4 hover:bg-[var(--bg-surface-hover)]/70 transition-colors"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-[15px] font-extrabold text-[var(--text-primary)]">
                              {t.expenseCategories[exp.category]}
                            </span>
                            <span className="font-num tabular-nums text-xs text-[var(--text-muted)]">
                              {formatDisplayDate(exp.date, lang)}
                            </span>
                          </div>
                          {exp.note && (
                            <p className="text-sm text-[var(--text-muted)] truncate">{exp.note}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-num tabular-nums text-base font-extrabold text-[var(--accent-rose)]">
                            −{formatMAD(exp.amountMAD)}
                          </span>
                          {isOwner && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-9 w-9 text-[var(--text-muted)] hover:text-[var(--accent-rose)] hover:bg-[var(--accent-rose-soft)]"
                              onClick={() => handleDeleteExpense(exp.id)}
                              aria-label={t.common.delete}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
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
                      const varClass =
                        c.varianceMAD === 0
                          ? 'bg-[var(--accent-volt-soft)] text-[var(--accent-volt)] border-[var(--accent-volt-border)]'
                          : c.varianceMAD < -20
                            ? 'bg-[var(--accent-rose-soft)] text-[var(--accent-rose)] border-[var(--accent-rose-border)]'
                            : 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] border-[var(--accent-amber-border)]';
                      return (
                        <div key={c.id ?? c.closedAt} className="px-5 py-4 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-num tabular-nums text-sm font-bold text-[var(--text-primary)]">
                              {formatDateTime(c.closedAt, lang)}
                            </span>
                            <span
                              className={cn(
                                'font-num tabular-nums rounded-full border px-3 py-0.5 text-xs font-extrabold',
                                varClass
                              )}
                            >
                              {c.varianceMAD > 0 ? '+' : ''}
                              {formatMAD(c.varianceMAD)}
                            </span>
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
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Tab 3: Backup, CSV Exports & Clear Demo Data (Owner only) */}
        {isOwner && (
        <TabsContent value="backup" className="space-y-5 max-w-3xl">
          {cloudSyncMeta && onSyncNow && (
            <CloudSyncSettingsCard
              meta={cloudSyncMeta}
              status={cloudSyncStatus}
              pendingCount={cloudPendingCount}
              closeoutsCount={cashCloseouts.length}
              transactionsCount={payments.length + expenses.length}
              lang={lang}
              t={t}
              onSyncNow={onSyncNow}
            />
          )}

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

          <Card>
            <CardHeader>
              <CardTitle>{t.payments.demoSectionTitle}</CardTitle>
              <CardDescription>{t.payments.demoSectionBody}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-3">
              <Button
                variant="outline"
                onClick={() => setClearConfirmOpen(true)}
                className="text-[var(--accent-rose)] border-[var(--accent-rose-border)] hover:bg-[var(--accent-rose-soft)] hover:text-[var(--accent-rose)]"
              >
                <Trash2 className="h-4 w-4" />
                <span>{t.payments.clearDemoBtn}</span>
              </Button>

              {members.length === 0 && (
                <Button variant="secondary" onClick={handleLoadDemo}>
                  <RotateCcw className="h-4 w-4" />
                  <span>{t.payments.loadDemoBtn}</span>
                </Button>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        )}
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
            <Button variant="destructive" onClick={handleConfirmRestore}>
              {t.payments.restoreConfirmBtn}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Clear Demo Data Confirmation Modal */}
      <Dialog open={clearConfirmOpen} onOpenChange={setClearConfirmOpen}>
        <DialogContent className="no-print max-w-md">
          <DialogHeader>
            <DialogTitle>{t.payments.clearDemoConfirmTitle}</DialogTitle>
            <DialogDescription>{t.payments.clearDemoConfirmBody}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClearConfirmOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button variant="destructive" onClick={handleClearDemo}>
              {t.payments.clearDemoBtn}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
