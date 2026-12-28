import React, { useCallback, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Calculator,
  Check,
  CheckCircle2,
  MessageCircle,
  MinusCircle,
  RefreshCw,
  Search,
  UserCheck,
  Wallet,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';
import type {
  CheckIn,
  Expense,
  Language,
  MemberFilterPreset,
  MemberWithSummary,
  Payment,
  SportPlan,
} from '@/types/gym';
import { formatRemainingLabel, type Translations } from '@/lib/i18n';
import {
  BADGE_COLOR_STYLES,
  buildWhatsAppReminderUrl,
  formatDisplayDate,
  formatMAD,
  formatTimeOnly,
  getSportDisplayName,
  isToday,
  normalizePhoneForCompare,
  roundMAD,
  todayISO,
} from '@/lib/business-logic';
import { saveCheckInWithGuardToD1 } from '@/lib/d1-api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { MemberAvatar } from '@/components/shared/MemberAvatar';
import {
  AgeBadge,
  PaymentStatusBadge,
  SportBadge,
  StatusText,
} from '@/components/shared/StatusText';
import { AnimatedNumber } from '@/components/shared/AnimatedNumber';
import { OwnerMobileOverview } from '@/components/views/OwnerMobileOverview';
import { cn } from '@/lib/utils';

interface DashboardViewProps {
  members: MemberWithSummary[];
  payments: Payment[];
  checkins: CheckIn[];
  expenses: Expense[];
  openingFloatMAD: number;
  sportsPlans: SportPlan[];
  lang: Language;
  t: Translations;
  readOnly?: boolean;
  onAddMember?: () => void;
  onQuickRenew: () => void;
  onOpenExpense: () => void;
  onOpenCloseout: () => void;
  onRenew: (member: MemberWithSummary) => void;
  onCollectPayment?: (member: MemberWithSummary) => void;
  onOpenMemberDetail: (member: MemberWithSummary) => void;
  onNavigateCheckIn: () => void;
  onNavigateMembers: (preset?: MemberFilterPreset) => void;
  onDataChanged: () => Promise<void>;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  members,
  payments,
  checkins,
  expenses,
  openingFloatMAD,
  sportsPlans,
  lang,
  t,
  readOnly = false,
  onAddMember,
  onQuickRenew,
  onOpenExpense,
  onOpenCloseout,
  onRenew,
  onCollectPayment,
  onOpenMemberDetail,
  onNavigateCheckIn,
  onNavigateMembers,
  onDataChanged,
}) => {
  const isAr = lang === 'ar';
  const [feedQuery, setFeedQuery] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [flashedIds, setFlashedIds] = useState<Record<number, boolean>>({});
  const [shakenIds, setShakenIds] = useState<Record<number, boolean>>({});

  const todayDate = todayISO();

  const activeCount = useMemo(
    () => members.filter((m) => m.computedStatus === 'active').length,
    [members]
  );

  const unpaidSummary = useMemo(() => {
    const debtors = members.filter((m) => m.balanceDueMAD > 0);
    const totalDue = roundMAD(debtors.reduce((sum, m) => sum + m.balanceDueMAD, 0));
    return { count: debtors.length, totalDue };
  }, [members]);

  const paidMembershipsTodayMAD = useMemo(
    () =>
      payments
        .filter((p) => !p.voidedAt && isToday(p.paidAt))
        .reduce((sum, p) => sum + Number(p.amountMAD || 0), 0),
    [payments]
  );

  const cashPaymentsTodayMAD = useMemo(
    () =>
      payments
        .filter((p) => !p.voidedAt && p.paymentMethod === 'cash' && isToday(p.paidAt))
        .reduce((sum, p) => sum + Number(p.amountMAD || 0), 0),
    [payments]
  );

  const expensesTodayMAD = useMemo(
    () =>
      expenses
        .filter((e) => !e.voidedAt && e.date === todayDate)
        .reduce((sum, e) => sum + Number(e.amountMAD || 0), 0),
    [expenses, todayDate]
  );

  const expectedCashMAD = openingFloatMAD + cashPaymentsTodayMAD - expensesTodayMAD;

  const todayCheckins = useMemo(
    () =>
      checkins
        .filter((c) => isToday(c.checkedInAt))
        .sort((a, b) => b.checkedInAt.localeCompare(a.checkedInAt)),
    [checkins]
  );

  const checkInProgressPct = useMemo(() => {
    const denom = Math.max(activeCount, 1);
    return Math.min(100, Math.round((todayCheckins.length / denom) * 100));
  }, [todayCheckins.length, activeCount]);

  const priorityQueue = useMemo(
    () =>
      members
        .filter((m) => m.computedStatus === 'expiring' || m.computedStatus === 'expired')
        .sort((a, b) => {
          if (a.computedStatus !== b.computedStatus) {
            return a.computedStatus === 'expiring' ? -1 : 1;
          }
          return (a.daysRemaining ?? -9999) - (b.daysRemaining ?? -9999);
        }),
    [members]
  );

  const feedMembers = useMemo(() => {
    const q = feedQuery.trim().toLowerCase();
    const qPhone = normalizePhoneForCompare(feedQuery);
    const list = members.filter((m) => {
      if (!q) return true;
      const sportName = getSportDisplayName(m.sportPlan, lang).toLowerCase();
      return (
        m.fullName.toLowerCase().includes(q) ||
        m.memberCode.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q) ||
        sportName.includes(q) ||
        (qPhone.length >= 3 && normalizePhoneForCompare(m.phone).includes(qPhone))
      );
    });
    return list
      .slice()
      .sort((a, b) => {
        const aTime = a.lastCheckInAt ?? '';
        const bTime = b.lastCheckInAt ?? '';
        if (bTime !== aTime) return bTime.localeCompare(aTime);
        return a.memberCode.localeCompare(b.memberCode);
      })
      .slice(0, 8);
  }, [members, feedQuery, lang]);

  const revenueBySport = useMemo(() => {
    const planMap = new Map<number, SportPlan>();
    for (const sp of sportsPlans) {
      if (typeof sp.id === 'number') planMap.set(sp.id, sp);
    }
    const totals = new Map<number, number>();
    for (const p of payments) {
      if (p.voidedAt) continue;
      totals.set(p.sportPlanId, (totals.get(p.sportPlanId) ?? 0) + Number(p.amountMAD || 0));
    }
    return Array.from(totals.entries())
      .map(([planId, total]) => {
        const sp = planMap.get(planId);
        const fullName = getSportDisplayName(sp, lang);
        const shortName = fullName.length > 18 ? fullName.slice(0, 16) + '…' : fullName;
        const hex = sp ? (BADGE_COLOR_STYLES[sp.colorBadge]?.hex ?? '#A3E635') : '#A3E635';
        return { name: shortName, fullName, revenue: total, color: hex };
      })
      .sort((a, b) => b.revenue - a.revenue);
  }, [payments, sportsPlans, lang]);

  const handleOneClickCheckIn = useCallback(
    async (member: MemberWithSummary) => {
      if (readOnly) return;
      setBusyId(member.id);
      try {
        const sportName = getSportDisplayName(member.sportPlan, lang);
        const isExpiredOrNone =
          member.computedStatus === 'expired' || member.computedStatus === 'none';

        const result = await saveCheckInWithGuardToD1(member, checkins, sportName, isExpiredOrNone);
        if (result.ok) {
          await onDataChanged();
        }

        if (!result.ok && result.reason === 'duplicate_cooldown') {
          const mins = result.minutesSinceLast ?? 1;
          toast.warning(t.checkin.cooldownWarningTitle, {
            description: t.checkin.cooldownWarningBody
              .replace('{name}', member.fullName)
              .replace('{m}', String(mins)),
          });
          return;
        }

        if (isExpiredOrNone) {
          setShakenIds((prev) => ({ ...prev, [member.id]: true }));
          setTimeout(() => {
            setShakenIds((prev) => {
              const copy = { ...prev };
              delete copy[member.id];
              return copy;
            });
          }, 280);

          toast.error(
            member.computedStatus === 'none'
              ? t.checkin.alertNoPlanTitle
              : t.checkin.alertExpiredTitle,
            {
              description: `${member.fullName} · ${formatRemainingLabel(member.daysRemaining, t)}`,
            }
          );
        } else {
          setFlashedIds((prev) => ({ ...prev, [member.id]: true }));
          setTimeout(() => {
            setFlashedIds((prev) => {
              const copy = { ...prev };
              delete copy[member.id];
              return copy;
            });
          }, 1000);

          const info = formatRemainingLabel(member.daysRemaining, t);
          toast.success(t.dashboard.checkedInShortToast.replace('{info}', info), {
            description: `${member.fullName} · ${sportName}`,
          });
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : (isAr ? 'خطأ في الحفظ' : 'Erreur serveur'));
      } finally {
        setBusyId(null);
      }
    },
    [readOnly, lang, isAr, t, checkins, onDataChanged]
  );

  const currencyLabel = t.common.currency;

  return (
    <>
      {readOnly && (
        <div className="md:hidden">
          <OwnerMobileOverview
            members={members}
            payments={payments}
            expenses={expenses}
            sportsPlans={sportsPlans}
            lang={lang}
            t={t}
            onOpenMemberDetail={onOpenMemberDetail}
            onNavigateMembers={onNavigateMembers}
          />
        </div>
      )}
      <div className={cn("space-y-5", readOnly && "hidden md:block")}>
      {/* HERO REVENUE & CASH DRAWER BANNER */}
      <motion.section
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="relative overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-[var(--shadow-panel)]"
      >
        {/* Subtle Electric Volt corner glow */}
        <div
          className="pointer-events-none absolute -top-20 -end-16 h-60 w-60 rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(163,230,53,0.16) 0%, rgba(163,230,53,0) 70%)',
          }}
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-16 start-10 h-44 w-44 rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(34,211,238,0.1) 0%, rgba(34,211,238,0) 70%)',
          }}
          aria-hidden="true"
        />

        <div className="relative flex flex-col gap-5">
          {/* Top Metrics Row inside Hero Banner */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
            {/* Revenue Collected Today */}
            <div className="space-y-2 border-b md:border-b-0 md:border-e border-[var(--border-line)] pb-4 md:pb-0 md:pe-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[var(--text-secondary)]">
                  {t.dashboard.heroCashToday}
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-volt-soft)] text-[var(--accent-volt)] border border-[var(--accent-volt-border)]">
                  <Wallet className="h-4.5 w-4.5" />
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <AnimatedNumber
                  value={cashPaymentsTodayMAD}
                  className="text-3xl sm:text-[36px] font-extrabold tracking-tight text-[var(--accent-volt)] leading-none"
                />
                <span className="text-sm font-bold text-[var(--text-muted)]">{currencyLabel}</span>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm font-semibold">
                <span className="inline-flex items-center gap-1 text-[var(--accent-volt)] font-num tabular-nums">
                  <ArrowDownLeft className="h-3.5 w-3.5" />
                  <span>{t.dashboard.heroPaidLabel}:</span>
                  <span>{Math.round(paidMembershipsTodayMAD).toLocaleString('en-US')}</span>
                </span>
                <span className="inline-flex items-center gap-1 text-[var(--accent-rose)] font-num tabular-nums">
                  <ArrowUpRight className="h-3.5 w-3.5" />
                  <span>{t.dashboard.heroExpensesLabel}:</span>
                  <span>{Math.round(expensesTodayMAD).toLocaleString('en-US')}</span>
                </span>
              </div>
            </div>

            {/* Expected Cash in Drawer */}
            <button
              type="button"
              onClick={readOnly ? undefined : onOpenCloseout}
              disabled={readOnly}
              className={cn(
                'text-start space-y-2 border-b xl:border-b-0 xl:border-e border-[var(--border-line)] pb-4 xl:pb-0 xl:pe-5 group',
                readOnly ? 'cursor-default' : 'cursor-pointer'
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={cn('text-sm font-bold text-[var(--text-secondary)]', !readOnly && 'group-hover:text-[var(--text-primary)] transition-colors')}>
                  {t.dashboard.kpiDrawerExpected}
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-cyan-soft)] text-[var(--accent-cyan)] border border-[var(--accent-cyan-border)]">
                  <Calculator className="h-4.5 w-4.5" />
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <AnimatedNumber
                  value={expectedCashMAD}
                  className="text-3xl sm:text-[34px] font-extrabold tracking-tight text-[var(--text-primary)] leading-none"
                />
                <span className="text-sm font-bold text-[var(--text-muted)]">{currencyLabel}</span>
              </div>
              <p className="text-xs sm:text-sm text-[var(--text-muted)] truncate">
                {readOnly
                  ? (isAr ? 'الرصيد المتوقع بالصندوق' : 'Solde théorique de caisse')
                  : t.dashboard.kpiDrawerHint}
              </p>
            </button>

            {/* Today's Check-Ins */}
            <div className="space-y-2 border-b md:border-b-0 md:border-e border-[var(--border-line)] pb-4 md:pb-0 md:pe-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[var(--text-secondary)]">
                  {t.dashboard.kpiTodayCheckins}
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-surface-2)] text-[var(--accent-cyan)] border border-[var(--border-strong)]">
                  <UserCheck className="h-4.5 w-4.5" />
                </span>
              </div>
              <div className="flex items-baseline gap-2.5">
                <AnimatedNumber
                  value={todayCheckins.length}
                  className="text-3xl sm:text-[34px] font-extrabold tracking-tight text-[var(--text-primary)] leading-none"
                />
                <span className="font-num tabular-nums text-sm font-bold text-[var(--accent-cyan)]">
                  {checkInProgressPct}%
                </span>
              </div>
              <div className="space-y-1.5">
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-input)] border border-[var(--border-line)]">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${checkInProgressPct}%` }}
                    transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                    className="h-full rounded-full bg-[var(--accent-cyan)]"
                  />
                </div>
                <p className="font-num text-xs sm:text-sm text-[var(--text-muted)]">
                  {t.dashboard.kpiActiveTarget.replace('{n}', String(activeCount))}
                </p>
              </div>
            </div>

            {/* Expiring Soon / Overdue */}
            <button
              type="button"
              onClick={() => onNavigateMembers('attention')}
              className="text-start space-y-2 cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] transition-colors">
                  {t.dashboard.kpiExpiringOverdue}
                </span>
                <span
                  className={cn(
                    'flex h-9 w-9 items-center justify-center rounded-xl border',
                    priorityQueue.length > 0
                      ? 'bg-[var(--accent-rose-soft)] text-[var(--accent-rose)] border-[var(--accent-rose-border)]'
                      : 'bg-[var(--accent-volt-soft)] text-[var(--accent-volt)] border-[var(--accent-volt-border)]'
                  )}
                >
                  <AlertCircle className="h-4.5 w-4.5" />
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <AnimatedNumber
                  value={priorityQueue.length}
                  className={cn(
                    'text-3xl sm:text-[34px] font-extrabold tracking-tight leading-none',
                    priorityQueue.length > 0
                      ? 'text-[var(--accent-rose)]'
                      : 'text-[var(--accent-volt)]'
                  )}
                />
              </div>
              <p className="text-xs sm:text-sm font-semibold text-[var(--accent-amber)] truncate">
                {t.dashboard.kpiExpiringClickHint}
              </p>
            </button>
          </div>

          {/* Unpaid Balances Callout (strictly separate from real cash totals) */}
          {unpaidSummary.count > 0 && (
            <button
              type="button"
              onClick={() => onNavigateMembers('unpaid_balance')}
              className="inline-flex items-center gap-2 self-start rounded-full border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] px-3.5 py-1.5 text-xs sm:text-sm font-bold text-[var(--accent-amber)] hover:opacity-90 transition-opacity cursor-pointer"
            >
              <Banknote className="h-4 w-4 shrink-0" />
              <span>
                {isAr
                  ? `مستحقات غير مدفوعة (خارج الصندوق): ${unpaidSummary.count} منخرط`
                  : `Reste à recouvrer (hors caisse) : ${unpaidSummary.count} adhérent(s)`}
              </span>
              <span dir="ltr" className="font-num tabular-nums font-extrabold">
                · {Math.round(unpaidSummary.totalDue).toLocaleString('en-US')} DH
              </span>
            </button>
          )}

          {/* Instant 48px Command Action Bar (Gerant only) */}
          {!readOnly && (
            <div className="flex flex-wrap items-center gap-2.5 pt-4 border-t border-[var(--border-line)]">
              <Button size="touch" onClick={onNavigateCheckIn} className="px-5">
                <Zap className="h-5 w-5" />
                <span>{t.dashboard.quickCheckIn}</span>
              </Button>

              <Button
                variant="outline"
                size="touch"
                onClick={onQuickRenew}
                disabled={members.length === 0}
              >
                <RefreshCw className="h-5 w-5 text-[var(--accent-cyan)]" />
                <span>{t.dashboard.quickRenew}</span>
              </Button>

              <Button variant="outline" size="touch" onClick={onOpenExpense}>
                <MinusCircle className="h-5 w-5 text-[var(--accent-rose)]" />
                <span>{t.dashboard.quickExpense}</span>
              </Button>

              <Button variant="outline" size="touch" onClick={onOpenCloseout}>
                <Calculator className="h-5 w-5 text-[var(--accent-amber)]" />
                <span>{t.dashboard.quickCloseout}</span>
              </Button>
            </div>
          )}
        </div>
      </motion.section>

      {/* Main 65% / 35% Live Front-Desk Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Live Check-In Feed (8/12) */}
        <Card className="lg:col-span-8 overflow-hidden">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border-line)] pb-4">
            <div className="space-y-0.5 min-w-0">
              <CardTitle>{t.dashboard.liveFeedTitle}</CardTitle>
              <CardDescription>{t.dashboard.liveFeedSubtitle}</CardDescription>
            </div>
            <div className="relative w-full sm:w-72 shrink-0">
              <Search className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <Input
                value={feedQuery}
                onChange={(e) => setFeedQuery(e.target.value)}
                placeholder={t.dashboard.liveFeedFilterPlaceholder}
                className="ps-10 h-11 rounded-xl"
              />
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {feedMembers.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-14 px-6 text-center gap-2">
                <p className="text-base text-[var(--text-muted)]">{t.dashboard.liveFeedEmpty}</p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-line)]">
                {feedMembers.map((member) => {
                  const sportLabel = getSportDisplayName(member.sportPlan, lang);
                  const sportHex =
                    BADGE_COLOR_STYLES[member.sportPlan?.colorBadge ?? 'emerald']?.hex ?? '#A3E635';
                  const isFlashed = !!flashedIds[member.id];
                  const isShaken = !!shakenIds[member.id];
                  const isExpiredOrNone =
                    member.computedStatus === 'expired' || member.computedStatus === 'none';
                  const showWA =
                    member.computedStatus === 'expiring' ||
                    member.computedStatus === 'expired';
                  const waUrl = buildWhatsAppReminderUrl(
                    member.phone,
                    member.fullName,
                    member.computedStatus,
                    member.latestPayment?.endDate ?? null,
                    member.daysRemaining,
                    sportLabel,
                    lang
                  );

                  return (
                    <div
                      key={member.id}
                      style={{ borderInlineStartColor: sportHex }}
                      className={cn(
                        'flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-s-[3px] transition-colors hover:bg-[var(--bg-surface-hover)]',
                        isFlashed && 'animate-row-flash',
                        isShaken && 'animate-micro-shake'
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => onOpenMemberDetail(member)}
                        className="flex items-center gap-3.5 min-w-0 text-start cursor-pointer"
                      >
                        <MemberAvatar
                          name={member.fullName}
                          photoBase64={member.photoBase64}
                          colorBadge={member.sportPlan?.colorBadge ?? 'emerald'}
                          size="md"
                        />
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-[17px] font-extrabold text-[var(--text-primary)] truncate">
                              {member.fullName}
                            </p>
                            {member.isDemo && (
                              <span className="rounded-md border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-amber)]">
                                TEST
                              </span>
                            )}
                            <StatusText status={member.computedStatus} t={t} pill />
                            <PaymentStatusBadge
                              status={member.paymentStatus}
                              balanceDueMAD={member.balanceDueMAD}
                              lang={lang}
                            />
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-sm text-[var(--text-muted)]">
                            <SportBadge
                              label={sportLabel}
                              colorBadge={member.sportPlan?.colorBadge ?? 'emerald'}
                            />
                            <span className="font-num tabular-nums font-semibold text-[var(--text-secondary)]">
                              {member.memberCode}
                            </span>
                            <span
                              className={cn(
                                'font-num tabular-nums font-bold',
                                member.computedStatus === 'expired'
                                  ? 'text-[var(--accent-rose)]'
                                  : member.computedStatus === 'expiring'
                                    ? 'text-[var(--accent-amber)]'
                                    : 'text-[var(--accent-volt)]'
                              )}
                            >
                              · {formatRemainingLabel(member.daysRemaining, t)}
                            </span>
                          </div>
                        </div>
                      </button>

                      <div className="flex flex-wrap items-center gap-2 shrink-0 sm:ms-3">
                        {!readOnly && member.balanceDueMAD > 0 && onCollectPayment && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => onCollectPayment(member)}
                            className="h-12 px-3 rounded-xl border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] hover:bg-[var(--accent-amber-soft)]/80 font-extrabold text-xs"
                          >
                            <Banknote className="h-4 w-4" />
                            <span>{isAr ? 'تحصيل' : 'Encaisser'}</span>
                          </Button>
                        )}
                        {showWA && (
                          <Button
                            variant="whatsapp"
                            size="icon"
                            asChild
                            title={t.common.whatsapp}
                            className="h-12 w-12 rounded-xl"
                          >
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={t.common.whatsapp}
                            >
                              <MessageCircle className="h-5 w-5" />
                            </a>
                          </Button>
                        )}

                        {!readOnly && (
                          <Button
                            size="touch"
                            variant={
                              isFlashed
                                ? 'default'
                                : isExpiredOrNone
                                  ? 'destructive'
                                  : 'outline'
                            }
                            disabled={busyId === member.id}
                            onClick={() => handleOneClickCheckIn(member)}
                            className="min-w-[132px] text-[15px] font-extrabold"
                          >
                            {isFlashed ? (
                              <Check className="h-5 w-5 animate-check-pop" />
                            ) : (
                              <UserCheck className="h-5 w-5" />
                            )}
                            <span>{t.checkin.checkInBtn}</span>
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {todayCheckins.length > 0 && (
              <div className="border-t border-[var(--border-line)] bg-[var(--bg-surface-2)] px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-[var(--text-secondary)] min-w-0">
                  <span className="font-bold text-[var(--accent-volt)]">
                    {t.dashboard.recentCheckinsTitle}:
                  </span>
                  {todayCheckins.slice(0, 3).map((c) => (
                    <span
                      key={c.id ?? `${c.memberId}-${c.checkedInAt}`}
                      className="inline-flex items-center gap-1.5"
                    >
                      <span className="font-bold text-[var(--text-primary)]">{c.fullName}</span>
                      <span className="font-num tabular-nums text-xs text-[var(--text-muted)]">
                        {formatTimeOnly(c.checkedInAt)}
                      </span>
                    </span>
                  ))}
                </div>
                {!readOnly && (
                  <Button variant="ghost" size="sm" onClick={onNavigateCheckIn}>
                    {t.dashboard.viewAllMembers}
                  </Button>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Priority Queue (4/12) */}
        <Card className="lg:col-span-4 overflow-hidden">
          <CardHeader className="flex flex-row items-start justify-between gap-2 border-b border-[var(--border-line)] pb-4">
            <div className="space-y-0.5 min-w-0">
              <CardTitle className="flex items-center gap-2">
                <span>{t.dashboard.priorityQueueTitle}</span>
                {priorityQueue.length > 0 && (
                  <span className="font-num tabular-nums rounded-full bg-[var(--accent-rose-soft)] border border-[var(--accent-rose-border)] px-2.5 py-0.5 text-xs font-extrabold text-[var(--accent-rose)]">
                    {priorityQueue.length}
                  </span>
                )}
              </CardTitle>
              <CardDescription>{t.dashboard.priorityQueueSubtitle}</CardDescription>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onNavigateMembers('attention')}
              className="shrink-0"
            >
              {t.dashboard.viewAllMembers}
            </Button>
          </CardHeader>

          <CardContent className="p-0">
            {priorityQueue.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 px-6 text-center gap-2">
                <CheckCircle2 className="h-9 w-9 text-[var(--accent-volt)]" />
                <p className="text-sm font-semibold text-[var(--text-secondary)]">
                  {t.dashboard.priorityQueueEmpty}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-line)]">
                {priorityQueue.slice(0, 6).map((member) => {
                  const sportLabel = getSportDisplayName(member.sportPlan, lang);
                  const waUrl = buildWhatsAppReminderUrl(
                    member.phone,
                    member.fullName,
                    member.computedStatus,
                    member.latestPayment?.endDate ?? null,
                    member.daysRemaining,
                    sportLabel,
                    lang
                  );
                  return (
                    <div
                      key={member.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-3.5 sm:py-4 hover:bg-[var(--bg-surface-hover)] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenMemberDetail(member)}
                        className="flex items-center gap-3 min-w-0 text-start cursor-pointer"
                      >
                        <MemberAvatar
                          name={member.fullName}
                          photoBase64={member.photoBase64}
                          colorBadge={member.sportPlan?.colorBadge ?? 'amber'}
                          size="sm"
                        />
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-[15px] font-bold text-[var(--text-primary)] truncate">
                              {member.fullName}
                            </p>
                            <AgeBadge ageGroup={member.ageGroup} t={t} />
                            <PaymentStatusBadge
                              status={member.paymentStatus}
                              balanceDueMAD={member.balanceDueMAD}
                              lang={lang}
                            />
                          </div>
                          <p className="font-num tabular-nums text-xs sm:text-sm truncate">
                            <span
                              className={
                                member.computedStatus === 'expired'
                                  ? 'text-[var(--accent-rose)] font-bold'
                                  : 'text-[var(--accent-amber)] font-bold'
                              }
                            >
                              {formatRemainingLabel(member.daysRemaining, t)}
                            </span>
                            {member.latestPayment?.endDate && (
                              <span className="ms-1 text-[var(--text-muted)]">
                                · {formatDisplayDate(member.latestPayment.endDate, lang)}
                              </span>
                            )}
                          </p>
                        </div>
                      </button>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0 self-end sm:self-auto">
                        {!readOnly && member.balanceDueMAD > 0 && onCollectPayment && (
                          <Button
                            size="icon"
                            variant="outline"
                            onClick={() => onCollectPayment(member)}
                            title={isAr ? 'تحصيل دفعة' : 'Encaisser'}
                            aria-label={isAr ? 'تحصيل دفعة' : 'Encaisser'}
                            className="h-11 w-11 rounded-xl border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] hover:bg-[var(--accent-amber-soft)]/80"
                          >
                            <Banknote className="h-4.5 w-4.5" />
                          </Button>
                        )}
                        <Button
                          variant="whatsapp"
                          size="icon"
                          asChild
                          className="h-11 w-11 rounded-xl"
                          title={t.common.whatsapp}
                        >
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={t.common.whatsapp}
                          >
                            <MessageCircle className="h-4.5 w-4.5" />
                          </a>
                        </Button>
                        {!readOnly && (
                          <Button
                            size="sm"
                            onClick={() => onRenew(member)}
                            className="min-h-[44px] px-3 text-sm font-bold"
                          >
                            <RefreshCw className="h-4 w-4" />
                            <span>{t.common.renew}</span>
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
      </div>

      {/* Compact Athletic Analytics Strip */}
      {revenueBySport.length > 0 && (
        <Card className="overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              {isAr ? 'المداخيل حسب الرياضة' : 'Chiffre d’affaires par sport'}
            </CardTitle>
            <CardDescription>
              {isAr
                ? 'إجمالي الأداءات المقبوضة فعلياً بالدرهم'
                : 'Total des paiements réellement encaissés en MAD'}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-1">
            <div className="h-[190px] w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={revenueBySport}
                  margin={{ top: 10, right: 10, left: -10, bottom: 2 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="var(--chart-grid)"
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 12, fill: 'var(--chart-tick)' }}
                    axisLine={false}
                    tickLine={false}
                    interval={0}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: 'var(--chart-tick)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value: unknown) => [formatMAD(Number(value)), t.receipt.amountPaid]}
                    contentStyle={{
                      backgroundColor: 'var(--tooltip-bg)',
                      border: '1px solid var(--tooltip-border)',
                      color: 'var(--tooltip-text)',
                      borderRadius: '12px',
                      fontSize: '13px',
                    }}
                  />
                  <Bar dataKey="revenue" radius={[7, 7, 3, 3]} maxBarSize={48}>
                    {revenueBySport.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}
      </div>
    </>
  );
};
