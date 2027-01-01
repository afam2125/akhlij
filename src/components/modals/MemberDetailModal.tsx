import React, { useState } from 'react';
import {
  Banknote,
  MessageCircle,
  Pencil,
  QrCode,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import type {
  CheckIn,
  Language,
  MemberWithSummary,
  Payment,
  SportPlan,
} from '@/types/gym';
import { formatRemainingLabel, type Translations } from '@/lib/i18n';
import {
  buildWhatsAppReminderMessage,
  buildWhatsAppReminderUrl,
  formatDateTime,
  formatDisplayDate,
  formatMAD,
  getSportDisplayName,
  isPlausiblePhone,
} from '@/lib/business-logic';
import { useGymSettings } from '@/lib/gym-settings';
import { deleteMemberFromD1 } from '@/lib/d1-api';
import { getInsuranceStatus } from '@/lib/insurance';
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
import {
  AgeBadge,
  InsuranceBadge,
  PaymentStatusBadge,
  PaymentTypeBadge,
  SportBadge,
  StatusText,
} from '@/components/shared/StatusText';

interface MemberDetailModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: MemberWithSummary | null;
  payments: Payment[];
  checkins: CheckIn[];
  sportsPlans: SportPlan[];
  lang: Language;
  t: Translations;
  readOnly?: boolean;
  isOwner?: boolean;
  onEdit: (member: MemberWithSummary) => void;
  onRenew: (member: MemberWithSummary) => void;
  onCollectPayment?: (member: MemberWithSummary) => void;
  onPayInsurance?: (member: MemberWithSummary) => void;
  onPrintCard: (member: MemberWithSummary) => void;
  onPrintReceipt: (payment: Payment, member: MemberWithSummary) => void;
  onDeleted?: () => Promise<void>;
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
  readOnly = false,
  isOwner = false,
  onEdit,
  onRenew,
  onCollectPayment,
  onPayInsurance,
  onPrintCard,
  onPrintReceipt,
  onDeleted,
}) => {
  const isAr = lang === 'ar';
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { settings: gymSettings } = useGymSettings();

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

  const hasPhone = isPlausiblePhone(member.phone || '');
  const waMessage = buildWhatsAppReminderMessage(
    member.fullName,
    member.computedStatus,
    member.latestPayment?.endDate ?? null,
    member.daysRemaining,
    sportLabel,
    lang,
    gymSettings
  );
  const waUrl = buildWhatsAppReminderUrl(
    member.phone,
    member.fullName,
    member.computedStatus,
    member.latestPayment?.endDate ?? null,
    member.daysRemaining,
    sportLabel,
    lang,
    gymSettings
  );

  const handleCopyReminder = async () => {
    try {
      await navigator.clipboard.writeText(waMessage);
      toast.success(
        isAr
          ? 'لا يوجد رقم هاتف — تم نسخ رسالة التذكير'
          : 'Pas de téléphone — message de rappel copié'
      );
    } catch {
      toast.error(isAr ? 'تعذر نسخ الرسالة' : 'Impossible de copier le message');
    }
  };

  const handleDelete = async () => {
    try {
      await deleteMemberFromD1(member.id);
      toast.success(t.members.deletedToast);
      setConfirmDelete(false);
      onOpenChange(false);
      await onDeleted?.();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر حذف المنخرط'
            : 'Impossible de supprimer'
      );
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
                {member.isDemo && (
                  <span className="rounded-md border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-amber)]">
                    TEST
                  </span>
                )}
                <AgeBadge ageGroup={member.ageGroup} t={t} />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <SportBadge
                  label={sportLabel}
                  colorBadge={member.sportPlan?.colorBadge ?? 'emerald'}
                />
                <StatusText status={member.computedStatus} t={t} pill />
                <PaymentStatusBadge
                  status={member.paymentStatus}
                  balanceDueMAD={member.balanceDueMAD}
                  lang={lang}
                />
                <InsuranceBadge
                  insurancePaidUntil={member.insurancePaidUntil}
                  lang={lang}
                />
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
            {!readOnly && member.balanceDueMAD > 0 && onCollectPayment && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onCollectPayment(member)}
                className="border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] hover:bg-[var(--accent-amber-soft)]/80 font-extrabold"
              >
                <Banknote className="h-3.5 w-3.5" />
                <span>{isAr ? 'تحصيل دفعة' : 'Encaisser'}</span>
              </Button>
            )}
            {!readOnly && (
              <Button size="sm" onClick={() => onRenew(member)}>
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{t.common.renew}</span>
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => onPrintCard(member)}>
              <QrCode className="h-3.5 w-3.5" />
              <span>{t.common.qrCard}</span>
            </Button>
            {showWhatsApp &&
              (hasPhone ? (
                <Button variant="whatsapp" size="sm" asChild>
                  <a href={waUrl} target="_blank" rel="noopener noreferrer">
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>{t.common.whatsapp}</span>
                  </a>
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="whatsapp"
                  size="sm"
                  onClick={() => void handleCopyReminder()}
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>{isAr ? 'نسخ تذكير واتساب' : 'Copier rappel WA'}</span>
                </Button>
              ))}
            {!readOnly && (
              <Button variant="outline" size="sm" onClick={() => onEdit(member)}>
                <Pencil className="h-3.5 w-3.5" />
                <span>{t.common.edit}</span>
              </Button>
            )}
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

        {/* Annual Insurance Card (visible for both Owner & Gérant) */}
        {(() => {
          const ins = getInsuranceStatus(member.insurancePaidUntil);
          const cardClass =
            ins.status === "valid"
              ? "border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)]/35"
              : ins.status === "expiring"
                ? "border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)]/45"
                : "border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)]/40";
          const iconClass =
            ins.status === "valid"
              ? "text-[var(--accent-emerald)]"
              : ins.status === "expiring"
                ? "text-[var(--accent-amber)]"
                : "text-[var(--accent-rose)]";
          return (
            <div
              className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${cardClass}`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <ShieldCheck className={`h-5 w-5 shrink-0 mt-0.5 ${iconClass}`} />
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold text-[var(--text-primary)]">
                      {isAr ? "التأمين السنوي" : "Assurance annuelle"}
                    </span>
                    <InsuranceBadge
                      insurancePaidUntil={member.insurancePaidUntil}
                      lang={lang}
                      showDate
                    />
                  </div>
                  <p className="text-xs font-semibold text-[var(--text-secondary)]">
                    {ins.formattedDate
                      ? ins.status === "expired"
                        ? isAr
                          ? `منتهي منذ ${ins.formattedDate}`
                          : `Expirée depuis le ${ins.formattedDate}`
                        : isAr
                          ? `صالح إلى غاية ${ins.formattedDate}${ins.daysRemaining !== null ? ` (${ins.daysRemaining} يوم)` : ""}`
                          : `Valide jusqu’au ${ins.formattedDate}${ins.daysRemaining !== null ? ` (${ins.daysRemaining} j)` : ""}`
                      : isAr
                        ? "لم يتم أداء التأمين السنوي بعد"
                        : "Aucune assurance annuelle payée"}
                  </p>
                </div>
              </div>
              {onPayInsurance && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onPayInsurance(member)}
                  className="shrink-0 rounded-xl bg-[var(--bg-surface)] font-extrabold border-[var(--border-strong)] hover:border-[var(--accent-emerald-border)] hover:text-[var(--accent-emerald)]"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>
                    {isAr
                      ? "دفع / تجديد التأمين"
                      : "Payer / Renouveler l’assurance"}
                  </span>
                </Button>
              )}
            </div>
          );
        })()}

        {/* Active Subscription Balance Strip when balance due > 0 */}
        {member.balanceDueMAD > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)]/50 px-4 py-3 text-sm">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-num tabular-nums">
              <span className="font-bold text-[var(--text-primary)]">
                {isAr ? 'الاشتراك الحالي:' : 'Abonnement actuel :'}{' '}
                {formatMAD(member.activePlanPriceMAD)}
              </span>
              <span className="font-bold text-[var(--accent-volt)]">
                {isAr ? 'مدفوع:' : 'Payé :'} {formatMAD(member.activeAmountPaidMAD)}
              </span>
              <span className="font-extrabold text-[var(--accent-rose)]">
                {isAr ? 'الباقي:' : 'Reste :'} {formatMAD(member.balanceDueMAD)}
              </span>
            </div>
            {!readOnly && onCollectPayment && (
              <Button size="sm" onClick={() => onCollectPayment(member)}>
                <Banknote className="h-3.5 w-3.5" />
                <span>{isAr ? 'تحصيل دفعة' : 'Encaisser'}</span>
              </Button>
            )}
          </div>
        )}

        {/* Payment History */}
        <div className="space-y-2.5 pt-2">
          <h4 className="text-base font-extrabold text-[var(--text-primary)]">
            {t.members.paymentHistory}
          </h4>
          {memberPayments.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)] py-3">{t.members.noPayments}</p>
          ) : (
            <>
              {!readOnly && (
                <div className="sm:hidden space-y-2">
                  {memberPayments.map((p) => {
                    const sp = planMap.get(p.sportPlanId);
                    const isVoided = Boolean(p.voidedAt);
                    return (
                      <div
                        key={`m-${p.id}`}
                        className={`rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface-2)]/45 p-3 space-y-2 ${
                          isVoided ? "opacity-65" : ""
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`text-sm font-extrabold text-[var(--text-primary)] ${isVoided ? "line-through" : ""}`}>
                                {p.isInsurance
                                  ? isAr
                                    ? "التأمين السنوي"
                                    : "Assurance annuelle"
                                  : getSportDisplayName(sp, lang)}
                              </span>
                              {p.isDemo && (
                                <span className="rounded-md border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-amber)]">
                                  TEST
                                </span>
                              )}
                              {p.isInsurance ? (
                                <span className="rounded-md border border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent-emerald)]">
                                  {isAr ? "تأمين" : "Assurance"}
                                </span>
                              ) : (
                                <PaymentTypeBadge paymentType={p.paymentType} lang={lang} />
                              )}
                              {isVoided && (
                                <span className="rounded-md border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-rose)]">
                                  {isAr ? "ملغى / ANNULÉ" : "ANNULÉ"}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                              {t.plans[p.planDuration]} ·{" "}
                              <span className="font-num tabular-nums" dir="ltr">
                                {formatDisplayDate(p.startDate, lang)} → {formatDisplayDate(p.endDate, lang)}
                              </span>
                            </p>
                          </div>
                          <span
                            dir="ltr"
                            className={`font-num tabular-nums text-sm font-black shrink-0 ${
                              isVoided ? "line-through text-[var(--text-muted)]" : "text-[var(--accent-volt)]"
                            }`}
                          >
                            {formatMAD(p.amountMAD)}
                          </span>
                        </div>
                        <div className="flex justify-end pt-1 border-t border-[var(--border-line)]">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => onPrintReceipt(p, member)}
                            className="h-9 px-3 rounded-xl text-xs font-extrabold text-[var(--accent-volt)]"
                          >
                            <Receipt className="h-3.5 w-3.5" />
                            <span>{isAr ? "إرسال الوصل" : "Envoyer le reçu"}</span>
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            <div className={`${!readOnly ? "hidden sm:block " : ""}rounded-xl border border-[var(--border-line)] overflow-x-auto bg-[var(--bg-surface-2)]/40`}>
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
                    const isVoided = Boolean(p.voidedAt);
                    return (
                      <tr
                        key={p.id}
                        className={`hover:bg-[var(--bg-surface-hover)]/70 transition-colors ${
                          isVoided ? 'opacity-60' : ''
                        }`}
                      >
                        <td className="py-3 px-3 font-bold text-[var(--text-primary)] whitespace-nowrap">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={isVoided ? 'line-through' : ''}>
                              {p.isInsurance
                                ? isAr
                                  ? 'التأمين السنوي'
                                  : 'Assurance annuelle'
                                : getSportDisplayName(sp, lang)}
                            </span>
                            {p.isDemo && (
                              <span className="rounded-md border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-amber)]">
                                TEST
                              </span>
                            )}
                            {p.isInsurance ? (
                              <span className="rounded-md border border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent-emerald)]">
                                {isAr ? 'تأمين' : 'Assurance'}
                              </span>
                            ) : (
                              <PaymentTypeBadge paymentType={p.paymentType} lang={lang} />
                            )}
                            {isVoided && (
                              <span className="rounded-md border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-rose)]">
                                {isAr ? 'ملغى' : 'Annulé'}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-[var(--text-secondary)] whitespace-nowrap">
                          {t.plans[p.planDuration]}
                        </td>
                        <td className="py-3 px-3 font-num tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                          {formatDisplayDate(p.startDate, lang)} → {formatDisplayDate(p.endDate, lang)}
                        </td>
                        <td
                          className={`py-3 px-3 font-num tabular-nums font-extrabold text-end whitespace-nowrap ${
                            isVoided
                              ? 'line-through text-[var(--text-muted)]'
                              : 'text-[var(--accent-volt)]'
                          }`}
                        >
                          {formatMAD(p.amountMAD)}
                        </td>
                        <td className="py-3 px-3 text-end whitespace-nowrap">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => onPrintReceipt(p, member)}
                            title={isAr ? 'إرسال الوصل' : 'Envoyer le reçu'}
                            aria-label={isAr ? 'إرسال الوصل' : 'Envoyer le reçu'}
                            className="h-8 px-2.5 text-xs font-bold text-[var(--accent-volt)]"
                          >
                            <Receipt className="h-3.5 w-3.5" />
                            <span>{isAr ? 'إرسال الوصل' : 'Envoyer le reçu'}</span>
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </>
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

        {/* Delete Guard — only OWNER_KEY can hard-delete demo members */}
        <div className="pt-3 border-t border-[var(--border-line)]">
          {!(isOwner && member.isDemo) ? (
            <div className="flex items-center justify-end">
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
