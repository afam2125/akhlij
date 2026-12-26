import React, { useState } from 'react';
import {
  Lock,
  MessageCircle,
  Pencil,
  QrCode,
  Receipt,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import type {
  CheckIn,
  Language,
  MemberWithSummary,
  Payment,
  SportPlan,
  UserRole,
} from '@/types/gym';
import { formatRemainingLabel, type Translations } from '@/lib/i18n';
import {
  buildWhatsAppReminderUrl,
  formatDateTime,
  formatDisplayDate,
  formatMAD,
  getSportDisplayName,
} from '@/lib/business-logic';
import { db } from '@/lib/db';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { MemberAvatar } from '@/components/shared/MemberAvatar';
import { AgeBadge, SportBadge, StatusText } from '@/components/shared/StatusText';

interface MemberDetailModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: MemberWithSummary | null;
  payments: Payment[];
  checkins: CheckIn[];
  sportsPlans: SportPlan[];
  lang: Language;
  t: Translations;
  userRole?: UserRole;
  onEdit: (member: MemberWithSummary) => void;
  onRenew: (member: MemberWithSummary) => void;
  onPrintCard: (member: MemberWithSummary) => void;
  onPrintReceipt: (payment: Payment, member: MemberWithSummary) => void;
}

export const MemberDetailModal: React.FC<MemberDetailModalProps> = ({
  open,
  onOpenChange,
  member,
  payments,
  checkins,
  sportsPlans,
  lang,
  t,
  userRole = 'owner',
  onEdit,
  onRenew,
  onPrintCard,
  onPrintReceipt,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const isOwner = userRole === 'owner';

  if (!member) return null;

  const planMap = new Map<number, SportPlan>();
  for (const sp of sportsPlans) {
    if (typeof sp.id === 'number') planMap.set(sp.id, sp);
  }

  const memberPayments = payments
    .filter((p) => p.memberId === member.id)
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt));

  const memberCheckins = checkins
    .filter((c) => c.memberId === member.id)
    .sort((a, b) => b.checkedInAt.localeCompare(a.checkedInAt))
    .slice(0, 10);

  const showWhatsApp =
    member.computedStatus === 'expiring' || member.computedStatus === 'expired';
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

  const handleDelete = async () => {
    if (!isOwner) return;
    try {
      await db.transaction('rw', [db.members, db.payments, db.checkins], async () => {
        await db.payments.where('memberId').equals(member.id).delete();
        await db.checkins.where('memberId').equals(member.id).delete();
        await db.members.delete(member.id);
      });
      toast.success(t.members.deletedToast);
      setConfirmDelete(false);
      onOpenChange(false);
    } catch {
      toast.error(lang === 'ar' ? 'تعذر حذف المنخرط' : 'Impossible de supprimer');
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(val) => {
        setConfirmDelete(false);
        onOpenChange(val);
      }}
    >
      <DialogContent className="no-print max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t.members.detailTitle}</DialogTitle>
          <DialogDescription>
            <span className="font-num font-semibold">{member.memberCode}</span> · {t.members.joinedAt}{' '}
            <span className="font-num">{formatDisplayDate(member.createdAt.slice(0, 10), lang)}</span>
          </DialogDescription>
        </DialogHeader>

        {/* Top Profile Strip */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--border-line)]">
          <div className="flex items-center gap-3.5 min-w-0">
            <MemberAvatar
              name={member.fullName}
              photoBase64={member.photoBase64}
              colorBadge={member.sportPlan?.colorBadge ?? 'emerald'}
              size="lg"
            />
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xl font-extrabold text-[var(--text-primary)] truncate">
                  {member.fullName}
                </h3>
                <AgeBadge ageGroup={member.ageGroup} t={t} />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <SportBadge
                  label={sportLabel}
                  colorBadge={member.sportPlan?.colorBadge ?? 'emerald'}
                />
                <StatusText status={member.computedStatus} t={t} pill />
              </div>
              <div className="flex flex-wrap items-center gap-x-2 text-sm text-[var(--text-secondary)]">
                <span className="font-num tabular-nums" dir="ltr">
                  {member.phone}
                </span>
                <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                <span className="font-num tabular-nums font-bold text-[var(--text-primary)]">
                  {formatRemainingLabel(member.daysRemaining, t)}
                </span>
              </div>
              {member.cinOrGuardianNote && (
                <p className="text-sm text-[var(--text-muted)]">{member.cinOrGuardianNote}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button size="sm" onClick={() => onRenew(member)}>
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{t.common.renew}</span>
            </Button>
            <Button variant="outline" size="sm" onClick={() => onPrintCard(member)}>
              <QrCode className="h-3.5 w-3.5" />
              <span>{t.common.qrCard}</span>
            </Button>
            {showWhatsApp && (
              <Button variant="whatsapp" size="sm" asChild>
                <a href={waUrl} target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>{t.common.whatsapp}</span>
                </a>
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => onEdit(member)}>
              <Pencil className="h-3.5 w-3.5" />
              <span>{t.common.edit}</span>
            </Button>
          </div>
        </div>

        {/* Summary Figures */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 py-1">
          <div className="rounded-xl bg-[var(--bg-surface-2)] px-4 py-3 border border-[var(--border-line)]">
            <p className="text-xs font-bold text-[var(--text-muted)]">{t.members.totalPaid}</p>
            <p className="font-num tabular-nums text-lg font-extrabold text-[var(--accent-volt)] mt-0.5">
              {formatMAD(member.totalPaymentsMAD)}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--bg-surface-2)] px-4 py-3 border border-[var(--border-line)]">
            <p className="text-xs font-bold text-[var(--text-muted)]">{t.members.totalVisits}</p>
            <p className="font-num tabular-nums text-lg font-extrabold text-[var(--accent-cyan)] mt-0.5">
              {member.checkInCount}
            </p>
          </div>
          <div className="col-span-2 sm:col-span-1 rounded-xl bg-[var(--bg-surface-2)] px-4 py-3 border border-[var(--border-line)]">
            <p className="text-xs font-bold text-[var(--text-muted)]">{t.card.validUntil}</p>
            <p className="font-num tabular-nums text-lg font-extrabold text-[var(--text-primary)] mt-0.5">
              {formatDisplayDate(member.latestPayment?.endDate, lang)}
            </p>
          </div>
        </div>

        {/* Payment History */}
        <div className="space-y-2.5 pt-2">
          <h4 className="text-base font-extrabold text-[var(--text-primary)]">
            {t.members.paymentHistory}
          </h4>
          {memberPayments.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)] py-3">{t.members.noPayments}</p>
          ) : (
            <div className="rounded-xl border border-[var(--border-line)] overflow-x-auto bg-[var(--bg-surface-2)]/40">
              <table className="w-full text-sm">
                <thead className="bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-b border-[var(--border-line)]">
                  <tr>
                    <th className="py-2.5 px-3 text-start font-bold">{t.common.sport}</th>
                    <th className="py-2.5 px-3 text-start font-bold">{t.renewal.planLabel}</th>
                    <th className="py-2.5 px-3 text-start font-bold">{t.receipt.period}</th>
                    <th className="py-2.5 px-3 text-end font-bold">{t.renewal.amountLabel}</th>
                    <th className="py-2.5 px-3 text-end font-bold">{t.common.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-line)]">
                  {memberPayments.map((p) => {
                    const sp = planMap.get(p.sportPlanId);
                    return (
                      <tr key={p.id} className="hover:bg-[var(--bg-surface-hover)]/70 transition-colors">
                        <td className="py-3 px-3 font-bold text-[var(--text-primary)] whitespace-nowrap">
                          {getSportDisplayName(sp, lang)}
                        </td>
                        <td className="py-3 px-3 text-[var(--text-secondary)] whitespace-nowrap">
                          {t.plans[p.planDuration]}
                        </td>
                        <td className="py-3 px-3 font-num tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                          {formatDisplayDate(p.startDate, lang)} → {formatDisplayDate(p.endDate, lang)}
                        </td>
                        <td className="py-3 px-3 font-num tabular-nums font-extrabold text-[var(--accent-volt)] text-end whitespace-nowrap">
                          {formatMAD(p.amountMAD)}
                        </td>
                        <td className="py-3 px-3 text-end whitespace-nowrap">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onPrintReceipt(p, member)}
                            className="h-8 px-2.5 text-xs font-bold text-[var(--accent-volt)]"
                          >
                            <Receipt className="h-3.5 w-3.5" />
                            <span>{t.payments.receiptBtn}</span>
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Recent Check-Ins */}
        <div className="space-y-2.5 pt-2">
          <h4 className="text-base font-extrabold text-[var(--text-primary)]">
            {t.members.checkinHistory}
          </h4>
          {memberCheckins.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)] py-2">{t.members.noCheckins}</p>
          ) : (
            <div className="divide-y divide-[var(--border-line)] rounded-xl border border-[var(--border-line)] overflow-hidden">
              {memberCheckins.map((c) => (
                <div
                  key={c.id ?? c.checkedInAt}
                  className="flex items-center justify-between px-3.5 py-2.5 text-sm bg-[var(--bg-surface-2)]/30"
                >
                  <div>
                    <span className="font-num tabular-nums font-bold text-[var(--text-primary)]">
                      {formatDateTime(c.checkedInAt, lang)}
                    </span>
                    <span className="text-[var(--text-muted)] mx-1.5">·</span>
                    <span className="text-[var(--text-secondary)]">{c.sportName}</span>
                  </div>
                  <span
                    className={`font-bold text-xs ${
                      c.wasExpired ? 'text-[var(--accent-rose)]' : 'text-[var(--accent-volt)]'
                    }`}
                  >
                    {c.wasExpired ? t.checkin.loggedWithWarning : t.status.active}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Delete Guard */}
        <div className="pt-3 border-t border-[var(--border-line)]">
          {!isOwner ? (
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)]">
                <Lock className="h-3.5 w-3.5" />
                <span>{t.auth.ownerOnlyHint}</span>
              </span>
              <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
                {t.common.close}
              </Button>
            </div>
          ) : !confirmDelete ? (
            <div className="flex items-center justify-between">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmDelete(true)}
                className="text-[var(--accent-rose)] hover:bg-[var(--accent-rose-soft)] hover:text-[var(--accent-rose)]"
              >
                <Trash2 className="h-4 w-4" />
                <span>{t.common.delete}</span>
              </Button>
              <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
                {t.common.close}
              </Button>
            </div>
          ) : (
            <div className="rounded-xl border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-sm text-[var(--text-primary)]">
                <p className="font-extrabold text-[var(--accent-rose)]">
                  {t.members.deleteConfirmTitle}
                </p>
                <p className="text-[var(--text-secondary)] mt-0.5">{t.members.deleteConfirmBody}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button variant="outline" size="sm" onClick={() => setConfirmDelete(false)}>
                  {t.common.cancel}
                </Button>
                <Button variant="destructive" size="sm" onClick={handleDelete}>
                  {t.common.delete}
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
