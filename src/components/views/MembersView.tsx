import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Banknote,
  Eye,
  MessageCircle,
  QrCode,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import type {
  AgeGroup,
  Language,
  MemberFilterPreset,
  MemberWithSummary,
  SportPlan,
} from '@/types/gym';
import { formatRemainingLabel, type Translations } from '@/lib/i18n';
import {
  buildWhatsAppReminderMessage,
  buildWhatsAppReminderUrl,
  formatDisplayDate,
  getSportDisplayName,
  isPlausiblePhone,
  normalizePhoneForCompare,
} from '@/lib/business-logic';
import { useGymSettings } from '@/lib/gym-settings';
import { getInsuranceStatus } from '@/lib/insurance';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/select-native';
import { MemberAvatar } from '@/components/shared/MemberAvatar';
import {
  AgeBadge,
  InsuranceBadge,
  PaymentStatusBadge,
  SportBadge,
  StatusText,
} from '@/components/shared/StatusText';
import { cn } from '@/lib/utils';

interface MembersViewProps {
  members: MemberWithSummary[];
  sportsPlans: SportPlan[];
  initialFilterPreset?: MemberFilterPreset;
  lang: Language;
  t: Translations;
  readOnly?: boolean;
  onAddMember?: () => void;
  onRenew: (member: MemberWithSummary) => void;
  onCollectPayment?: (member: MemberWithSummary) => void;
  onPrintCard: (member: MemberWithSummary) => void;
  onOpenDetail: (member: MemberWithSummary) => void;
}

export const MembersView: React.FC<MembersViewProps> = ({
  members,
  sportsPlans,
  initialFilterPreset = 'all',
  lang,
  t,
  readOnly = false,
  onAddMember,
  onRenew,
  onCollectPayment,
  onPrintCard,
  onOpenDetail,
}) => {
  const isAr = lang === 'ar';
  const { settings: gymSettings } = useGymSettings();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<MemberFilterPreset>(initialFilterPreset);
  const [ageFilter, setAgeFilter] = useState<'all' | AgeGroup>('all');
  const [sportFilter, setSportFilter] = useState<string>('all');

  const handleCopyReminder = async (member: MemberWithSummary, sportLabel: string) => {
    const message = buildWhatsAppReminderMessage(
      member.fullName,
      member.computedStatus,
      member.latestPayment?.endDate ?? null,
      member.daysRemaining,
      sportLabel,
      lang,
      gymSettings
    );
    try {
      await navigator.clipboard.writeText(message);
      toast.success(
        isAr
          ? 'لا يوجد رقم هاتف — تم نسخ رسالة التذكير'
          : 'Pas de téléphone — message de rappel copié'
      );
    } catch {
      toast.error(isAr ? 'تعذر نسخ الرسالة' : 'Impossible de copier le message');
    }
  };

  useEffect(() => {
    setStatusFilter(initialFilterPreset);
  }, [initialFilterPreset]);

  const counts = useMemo(
    () => ({
      all: members.length,
      attention: members.filter(
        (m) => m.computedStatus === 'expiring' || m.computedStatus === 'expired'
      ).length,
      unpaid_balance: members.filter((m) => m.balanceDueMAD > 0).length,
      uninsured: members.filter((m) => getInsuranceStatus(m.insurancePaidUntil).status === 'expired').length,
      active: members.filter((m) => m.computedStatus === 'active').length,
      expiring: members.filter((m) => m.computedStatus === 'expiring').length,
      expired: members.filter((m) => m.computedStatus === 'expired').length,
    }),
    [members]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qPhone = normalizePhoneForCompare(query);
    return members
      .filter((m) => {
        if (statusFilter === 'attention') {
          if (m.computedStatus !== 'expiring' && m.computedStatus !== 'expired') return false;
        } else if (statusFilter === 'unpaid_balance') {
          if (m.balanceDueMAD <= 0) return false;
        } else if (statusFilter === 'uninsured') {
          if (getInsuranceStatus(m.insurancePaidUntil).status !== 'expired') return false;
        } else if (statusFilter !== 'all' && m.computedStatus !== statusFilter) {
          return false;
        }
        if (ageFilter !== 'all' && m.ageGroup !== ageFilter) return false;
        if (sportFilter !== 'all' && String(m.sportPlanId) !== sportFilter) return false;
        if (!q) return true;
        const sportName = getSportDisplayName(m.sportPlan, lang).toLowerCase();
        return (
          m.fullName.toLowerCase().includes(q) ||
          m.memberCode.toLowerCase().includes(q) ||
          m.phone.toLowerCase().includes(q) ||
          sportName.includes(q) ||
          (qPhone.length >= 3 && normalizePhoneForCompare(m.phone).includes(qPhone)) ||
          (m.cinOrGuardianNote?.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => b.memberCode.localeCompare(a.memberCode));
  }, [members, query, statusFilter, ageFilter, sportFilter, lang]);

  const filterTabs: Array<{ key: MemberFilterPreset; label: string; count: number }> = [
    { key: 'all', label: t.common.all, count: counts.all },
    { key: 'attention', label: t.members.filterAttention, count: counts.attention },
    {
      key: 'unpaid_balance',
      label: isAr ? 'مدينون' : 'Impayés',
      count: counts.unpaid_balance,
    },
    {
      key: 'uninsured',
      label: isAr ? 'بدون تأمين' : 'Sans assurance',
      count: counts.uninsured,
    },
    { key: 'active', label: t.status.active, count: counts.active },
    { key: 'expiring', label: t.status.expiring, count: counts.expiring },
    { key: 'expired', label: t.status.expired, count: counts.expired },
  ];

  const resetAllFilters = () => {
    setQuery('');
    setStatusFilter('all');
    setAgeFilter('all');
    setSportFilter('all');
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 start-3.5 h-4.5 w-4.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.members.searchPlaceholder}
              className="ps-10 min-h-[46px] h-11.5 rounded-xl"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <NativeSelect
              value={ageFilter}
              onChange={(e) => setAgeFilter(e.target.value as 'all' | AgeGroup)}
              className="flex-1 sm:w-40 min-h-[46px] h-11.5 rounded-xl"
              aria-label={t.common.category}
            >
              <option value="all">{t.members.allAges}</option>
              <option value="adults">{t.ageGroups.adults}</option>
              <option value="kids">{t.ageGroups.kids}</option>
            </NativeSelect>

            <NativeSelect
              value={sportFilter}
              onChange={(e) => setSportFilter(e.target.value)}
              className="flex-1 sm:w-48 min-h-[46px] h-11.5 rounded-xl"
              aria-label={t.common.sport}
            >
              <option value="all">{t.members.allSports}</option>
              {sportsPlans.map((sp) => (
                <option key={sp.id} value={String(sp.id)}>
                  {getSportDisplayName(sp, lang)}
                </option>
              ))}
            </NativeSelect>


          </div>
        </div>

        {/* Sliding Status Filter Tabs (Framer Motion layoutId) */}
        <div className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-line)] p-1 overflow-x-auto max-w-full w-fit">
          {filterTabs.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={cn(
                  'relative min-h-[40px] inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer',
                  active
                    ? 'text-[var(--accent-volt-ink)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                )}
              >
                {active && (
                  <motion.span
                    layoutId="members-status-pill"
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute inset-0 rounded-lg bg-[var(--accent-volt)]"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
                <span
                  className={cn(
                    'relative z-10 font-num tabular-nums text-xs',
                    active ? 'text-[var(--accent-volt-ink)]/80' : 'text-[var(--text-muted)]'
                  )}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Empty DB State */}
      {members.length === 0 ? (
        <Card className="flex flex-col items-center justify-center py-16 px-6 text-center gap-3.5">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-line)] text-[var(--accent-volt)]">
            <Users className="h-7 w-7" />
          </div>
          <h3 className="text-lg font-extrabold text-[var(--text-primary)]">
            {t.members.emptyTitle}
          </h3>
          <p className="text-sm text-[var(--text-muted)] max-w-sm leading-relaxed">
            {t.members.emptyDescription}
          </p>

        </Card>
      ) : filtered.length === 0 ? (
        <Card className="flex flex-col items-center justify-center py-14 px-6 text-center gap-3.5">
          <p className="text-base font-bold text-[var(--text-secondary)]">{t.members.noMatches}</p>
          <Button variant="outline" size="sm" onClick={resetAllFilters}>
            {t.members.resetFilters}
          </Button>
        </Card>
      ) : (
        <>
          {/* Mobile card list (no sideways table scrolling, clear PARTIAL/UNPAID & Encaisser actions) */}
          <div className="md:hidden space-y-2.5">
            {filtered.map((member) => {
              const sportLabel = getSportDisplayName(member.sportPlan, lang);
              const showWA =
                member.computedStatus === 'expiring' ||
                member.computedStatus === 'expired';
              const colorKey = member.sportPlan?.colorBadge ?? 'emerald';
              const startBorderClass =
                colorKey === 'indigo' || colorKey === 'rose'
                  ? 'border-s-[3px] border-s-[var(--accent-rose)]'
                  : colorKey === 'teal' || colorKey === 'amber' || colorKey === 'sky'
                    ? 'border-s-[3px] border-s-[var(--accent-cyan)]'
                    : 'border-s-[3px] border-s-[var(--accent-volt)]';
              const hasPhone = isPlausiblePhone(member.phone || '');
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
              return (
                <Card
                  key={`m-${member.id}`}
                  className={cn('p-3.5 space-y-3', startBorderClass)}
                >
                  <button
                    type="button"
                    onClick={() => onOpenDetail(member)}
                    className="w-full flex items-start gap-3 text-start cursor-pointer"
                  >
                    <MemberAvatar
                      name={member.fullName}
                      photoBase64={member.photoBase64}
                      colorBadge={colorKey}
                      size="md"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-[15px] font-extrabold text-[var(--text-primary)] truncate">
                          {member.fullName}
                        </p>
                        {member.isDemo && (
                          <span className="rounded-md border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-amber)]">
                            TEST
                          </span>
                        )}
                        <AgeBadge ageGroup={member.ageGroup} t={t} />
                      </div>
                      <p className="text-xs text-[var(--text-muted)] font-num tabular-nums truncate">
                        <span className="font-bold text-[var(--text-secondary)]">
                          {member.memberCode}
                        </span>
                        {member.phone ? (
                          <span className="ms-1.5" dir="ltr">· {member.phone}</span>
                        ) : null}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <SportBadge label={sportLabel} colorBadge={colorKey} />
                        <StatusText status={member.computedStatus} t={t} pill size="sm" />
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
                      <p className="font-num tabular-nums text-[11px] font-semibold text-[var(--text-muted)] pt-0.5">
                        {formatDisplayDate(member.latestPayment?.endDate, lang)}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        {formatRemainingLabel(member.daysRemaining, t)}
                      </p>
                    </div>
                  </button>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[var(--border-line)]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!readOnly && member.balanceDueMAD > 0 && onCollectPayment && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => onCollectPayment(member)}
                          className="min-h-[40px] h-10 px-3 text-xs font-extrabold rounded-xl border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] hover:bg-[var(--accent-amber-soft)]/80"
                        >
                          <Banknote className="h-3.5 w-3.5" />
                          <span>{isAr ? 'تحصيل دفعة' : 'Encaisser'}</span>
                        </Button>
                      )}
                      {!readOnly && (
                        <Button
                          size="sm"
                          onClick={() => onRenew(member)}
                          className="min-h-[40px] h-10 px-3 text-xs font-extrabold rounded-xl"
                        >
                          {t.common.renew}
                        </Button>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      {showWA &&
                        (hasPhone ? (
                          <Button
                            variant="whatsapp"
                            size="icon"
                            asChild
                            className="h-10 w-10 rounded-xl"
                            title={t.common.whatsapp}
                          >
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={t.common.whatsapp}
                            >
                              <MessageCircle className="h-4 w-4" />
                            </a>
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="whatsapp"
                            size="icon"
                            onClick={() => void handleCopyReminder(member, sportLabel)}
                            className="h-10 w-10 rounded-xl"
                            title={isAr ? 'نسخ رسالة التذكير' : 'Copier le rappel'}
                            aria-label={isAr ? 'نسخ رسالة التذكير' : 'Copier le rappel'}
                          >
                            <MessageCircle className="h-4 w-4" />
                          </Button>
                        ))}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-10 w-10"
                        onClick={() => onPrintCard(member)}
                        title={t.common.qrCard}
                        aria-label={t.common.qrCard}
                      >
                        <QrCode className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-10 w-10"
                        onClick={() => onOpenDetail(member)}
                        title={t.members.detailTitle}
                        aria-label={t.members.detailTitle}
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          <Card className="hidden md:block overflow-hidden">
            <div className="overflow-x-auto">
            <table className="w-full text-[15px]">
              <thead className="bg-[var(--bg-surface-2)] border-b border-[var(--border-line)] text-xs uppercase tracking-wide text-[var(--text-muted)]">
                <tr>
                  <th className="py-3.5 px-4 text-start font-bold">{t.common.fullName}</th>
                  <th className="py-3.5 px-4 text-start font-bold">{t.common.sport}</th>
                  <th className="py-3.5 px-4 text-start font-bold">{t.common.phone}</th>
                  <th className="py-3.5 px-4 text-start font-bold">{t.card.validUntil}</th>
                  <th className="py-3.5 px-4 text-start font-bold">{t.status.active}</th>
                  <th className="py-3.5 px-4 text-end font-bold">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-line)]">
                {filtered.map((member) => {
                  const sportLabel = getSportDisplayName(member.sportPlan, lang);
                  const showWA =
                    member.computedStatus === 'expiring' ||
                    member.computedStatus === 'expired';
                  const colorKey = member.sportPlan?.colorBadge ?? 'emerald';
                  const startBorderClass =
                    colorKey === 'indigo' || colorKey === 'rose'
                      ? 'border-s-[3px] border-s-[var(--accent-rose)]'
                      : colorKey === 'teal' || colorKey === 'amber' || colorKey === 'sky'
                        ? 'border-s-[3px] border-s-[var(--accent-cyan)]'
                        : 'border-s-[3px] border-s-[var(--accent-volt)]';
                  const hasPhone = isPlausiblePhone(member.phone || '');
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
                  return (
                    <tr
                      key={member.id}
                      className={cn(
                        'hover:bg-[var(--bg-surface-hover)]/75 transition-colors',
                        startBorderClass
                      )}
                    >
                      <td className="py-4 px-4">
                        <button
                          type="button"
                          onClick={() => onOpenDetail(member)}
                          className="flex items-center gap-3 text-start cursor-pointer min-w-[210px]"
                        >
                          <MemberAvatar
                            name={member.fullName}
                            photoBase64={member.photoBase64}
                            colorBadge={colorKey}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="text-[16px] font-extrabold text-[var(--text-primary)] truncate">
                                {member.fullName}
                              </p>
                              {member.isDemo && (
                                <span className="rounded-md border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-amber)]">
                                  TEST
                                </span>
                              )}
                              <AgeBadge ageGroup={member.ageGroup} t={t} />
                            </div>
                            <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                              <span className="font-num tabular-nums font-bold text-[var(--text-secondary)]">
                                {member.memberCode}
                              </span>
                              {member.cinOrGuardianNote && (
                                <>
                                  <span className="mx-1.5" aria-hidden="true">·</span>
                                  <span>{member.cinOrGuardianNote}</span>
                                </>
                              )}
                            </p>
                          </div>
                        </button>
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <SportBadge
                          label={sportLabel}
                          colorBadge={colorKey}
                        />
                      </td>
                      <td
                        className="py-4 px-4 font-num tabular-nums text-sm font-semibold text-[var(--text-secondary)] whitespace-nowrap"
                        dir="ltr"
                      >
                        <span className="block text-start">{member.phone}</span>
                      </td>
                      <td className="py-4 px-4 font-num tabular-nums text-sm font-semibold text-[var(--text-secondary)] whitespace-nowrap">
                        {formatDisplayDate(member.latestPayment?.endDate, lang)}
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <div className="flex flex-col gap-1 items-start">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusText status={member.computedStatus} t={t} pill size="md" />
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
                          <span className="font-num tabular-nums text-xs font-semibold text-[var(--text-muted)] px-1">
                            {formatRemainingLabel(member.daysRemaining, t)}
                          </span>
                        </div>
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {!readOnly && member.balanceDueMAD > 0 && onCollectPayment && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => onCollectPayment(member)}
                              className="min-h-[42px] h-10 px-3 text-xs font-extrabold rounded-xl border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] hover:bg-[var(--accent-amber-soft)]/80"
                            >
                              <Banknote className="h-3.5 w-3.5" />
                              <span>{isAr ? 'تحصيل دفعة' : 'Encaisser'}</span>
                            </Button>
                          )}
                          {showWA &&
                            (hasPhone ? (
                              <Button
                                variant="whatsapp"
                                size="icon"
                                asChild
                                className="h-10 w-10 rounded-xl"
                                title={t.common.whatsapp}
                              >
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={t.common.whatsapp}
                                >
                                  <MessageCircle className="h-4 w-4" />
                                </a>
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                variant="whatsapp"
                                size="icon"
                                onClick={() => void handleCopyReminder(member, sportLabel)}
                                className="h-10 w-10 rounded-xl"
                                title={isAr ? 'نسخ رسالة التذكير' : 'Copier le rappel'}
                                aria-label={isAr ? 'نسخ رسالة التذكير' : 'Copier le rappel'}
                              >
                                <MessageCircle className="h-4 w-4" />
                              </Button>
                            ))}
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-10 w-10"
                            onClick={() => onPrintCard(member)}
                            title={t.common.qrCard}
                            aria-label={t.common.qrCard}
                          >
                            <QrCode className="h-4.5 w-4.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-10 w-10"
                            onClick={() => onOpenDetail(member)}
                            title={t.members.detailTitle}
                            aria-label={t.members.detailTitle}
                          >
                            <Eye className="h-4.5 w-4.5" />
                          </Button>
                          {!readOnly && (
                            <Button
                              size="sm"
                              onClick={() => onRenew(member)}
                              className="min-h-[42px] h-10 px-3.5 text-sm font-extrabold rounded-xl"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              <span>{t.common.renew}</span>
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
          </Card>
        </>
      )}
    </div>
  );
};
