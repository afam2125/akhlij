import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  MessageCircle,
  Receipt as ReceiptIcon,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import type {
  CheckIn,
  Language,
  MemberWithSummary,
  Payment,
} from '@/types/gym';
import type { Translations } from '@/lib/i18n';
import { formatRemainingLabel } from '@/lib/i18n';
import {
  buildWhatsAppReminderMessage,
  buildWhatsAppReminderUrl,
  getSportDisplayName,
  isPlausiblePhone,
  normalizePhoneForCompare,
} from '@/lib/business-logic';
import { useGymSettings } from '@/lib/gym-settings';
import { saveCheckInWithGuardToD1 } from '@/lib/d1-api';
import { formatInsuranceDateSlash, getInsuranceStatus } from '@/lib/insurance';
import { InsuranceBadge, StatusText } from '@/components/shared/StatusText';
import { cn } from '@/lib/utils';

export type GerantMemberFilter = 'all' | 'active' | 'expiring' | 'expired' | 'uninsured';

interface GerantMembersTabProps {
  members: MemberWithSummary[];
  payments: Payment[];
  checkins: CheckIn[];
  lang: Language;
  t: Translations;
  filter: GerantMemberFilter;
  onChangeFilter: (next: GerantMemberFilter) => void;
  focusSearchToken: number;
  onRenew: (member: MemberWithSummary) => void;
  onPayInsurance: (member: MemberWithSummary) => void;
  onOpenDetail: (member: MemberWithSummary) => void;
  onOpenReceipt: (payment: Payment, member: MemberWithSummary) => void;
  onDataChanged: () => Promise<void>;
}

export const GerantMembersTab: React.FC<GerantMembersTabProps> = ({
  members,
  payments,
  checkins,
  lang,
  t,
  filter,
  onChangeFilter,
  focusSearchToken,
  onRenew,
  onPayInsurance,
  onOpenDetail,
  onOpenReceipt,
  onDataChanged,
}) => {
  const isAr = lang === 'ar';
  const { settings: gymSettings } = useGymSettings();
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [checkingId, setCheckingId] = useState<number | null>(null);
  const [flashMap, setFlashMap] = useState<Record<number, 'green' | 'amber' | 'red'>>({});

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
    if (focusSearchToken > 0) {
      window.setTimeout(() => searchRef.current?.focus(), 60);
    }
  }, [focusSearchToken]);

  // Latest valid payment per member for 1-tap Receipt modal trigger
  const latestPaymentByMember = useMemo(() => {
    const map = new Map<number, Payment>();
    const sorted = [...payments]
      .filter((p) => !p.voidedAt)
      .sort((a, b) => (b.paidAt || '').localeCompare(a.paidAt || ''));
    for (const p of sorted) {
      if (!map.has(p.memberId)) {
        map.set(p.memberId, p);
      }
    }
    return map;
  }, [payments]);

  const counts = useMemo(() => {
    const active = members.filter(
      (m) => m.computedStatus === 'active' || m.computedStatus === 'expiring'
    ).length;
    const expired = members.filter((m) => m.computedStatus === 'expired').length;
    const uninsured = members.filter(
      (m) => getInsuranceStatus(m.insurancePaidUntil).status === 'expired'
    ).length;
    return { all: members.length, active, expired, uninsured };
  }, [members]);

  const filteredMembers = useMemo(() => {
    const rawQ = query.trim().toLowerCase();
    // Apply text filter at 2+ characters (or phone digits >= 2)
    const shouldMatchQuery = rawQ.length >= 2;
    const qPhone = normalizePhoneForCompare(query);

    return members
      .filter((m) => {
        if (filter === 'active') {
          if (m.computedStatus !== 'active' && m.computedStatus !== 'expiring') return false;
        } else if (filter === 'expiring') {
          if (m.computedStatus !== 'expiring') return false;
        } else if (filter === 'expired') {
          if (m.computedStatus !== 'expired') return false;
        } else if (filter === 'uninsured') {
          if (getInsuranceStatus(m.insurancePaidUntil).status !== 'expired') return false;
        }

        if (!shouldMatchQuery) return true;
        const sportName = getSportDisplayName(m.sportPlan, lang).toLowerCase();
        return (
          m.fullName.toLowerCase().includes(rawQ) ||
          m.memberCode.toLowerCase().includes(rawQ) ||
          sportName.includes(rawQ) ||
          m.phone.toLowerCase().includes(rawQ) ||
          (qPhone.length >= 2 && normalizePhoneForCompare(m.phone).includes(qPhone))
        );
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName, lang === 'ar' ? 'ar' : 'fr'));
  }, [members, filter, query, lang]);

  const handleCheckIn = async (member: MemberWithSummary) => {
    if (checkingId === member.id) return;
    setCheckingId(member.id);
    const sportName = getSportDisplayName(member.sportPlan, lang);
    const isExpiredOrNone =
      member.computedStatus === 'expired' || member.computedStatus === 'none';
    const isMissingInsurance =
      getInsuranceStatus(member.insurancePaidUntil).status === 'expired';
    const feedbackTone: 'green' | 'amber' | 'red' = isExpiredOrNone
      ? 'red'
      : member.computedStatus === 'expiring' || isMissingInsurance
        ? 'amber'
        : 'green';

    try {
      const result = await saveCheckInWithGuardToD1(
        member,
        checkins,
        sportName,
        isExpiredOrNone
      );
      if (!result.ok && result.reason === 'duplicate_cooldown') {
        toast.warning(t.checkin.cooldownWarningTitle, {
          description: t.checkin.cooldownWarningBody
            .replace('{name}', member.fullName)
            .replace('{m}', String(result.minutesSinceLast ?? 1)),
        });
        return;
      }

      setFlashMap((prev) => ({ ...prev, [member.id]: feedbackTone }));
      window.setTimeout(() => {
        setFlashMap((prev) => {
          const next = { ...prev };
          delete next[member.id];
          return next;
        });
      }, 2400);

      await onDataChanged();

      if (feedbackTone === 'red') {
        toast.error(isAr ? 'اشتراك منتهي!' : 'Abonnement expiré !', {
          description: `${member.fullName} · ${formatRemainingLabel(member.daysRemaining, t)}`,
        });
      } else if (feedbackTone === 'amber') {
        toast.warning(
          isMissingInsurance
            ? isAr
              ? 'تم تسجيل الحضور — التأمين غير مؤدى'
              : 'Présence enregistrée — Assurance expirée'
            : isAr
              ? 'تم تسجيل الحضور — قريب الانتهاء'
              : 'Présence enregistrée — Expire bientôt',
          { description: member.fullName }
        );
      } else {
        toast.success(isAr ? 'تم تسجيل الحضور ✓' : 'Présence enregistrée ✓', {
          description: `${member.fullName} · ${formatRemainingLabel(member.daysRemaining, t)}`,
        });
      }
    } catch {
      toast.error(isAr ? 'تعذر تسجيل الحضور' : 'Erreur de pointage');
    } finally {
      setCheckingId(null);
    }
  };

  const pills: Array<{ id: GerantMemberFilter; label: string; count: number }> = [
    { id: 'all', label: isAr ? 'الكل' : 'Tous', count: counts.all },
    { id: 'active', label: isAr ? 'نشط' : 'Actifs', count: counts.active },
    { id: 'expired', label: isAr ? 'منتهي' : 'Expirés', count: counts.expired },
    { id: 'uninsured', label: isAr ? 'بدون تأمين' : 'Sans ass.', count: counts.uninsured },
  ];

  return (
    <div className="space-y-3 w-full">
      {/* Fast Search Bar — Android autofill safe */}
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
        <input
          ref={searchRef}
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          data-lpignore="true"
          data-1p-ignore="true"
          name="gerant-mobile-member-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            isAr
              ? 'ابحث بحرفين أو أكثر (الاسم، الهاتف، الرمز)...'
              : 'Rechercher (2+ lettres : nom, tél, code)...'
          }
          className="h-12 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] ps-10 pe-10 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent-volt)] focus:ring-2 focus:ring-[var(--accent-volt)]/20 [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label={isAr ? 'مسح' : 'Effacer'}
            className="absolute top-1/2 end-2.5 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-xl text-[var(--text-muted)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Simple Status Filter Pills */}
      <div className="grid grid-cols-4 gap-1.5 w-full">
        {pills.map((pill) => {
          const active = filter === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() => onChangeFilter(pill.id)}
              className={cn(
                'flex flex-col items-center justify-center rounded-xl border px-1.5 py-2 text-center transition-colors cursor-pointer min-w-0',
                active
                  ? 'border-[var(--accent-volt)] bg-[var(--accent-volt)] text-[var(--accent-volt-ink)]'
                  : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
              )}
            >
              <span className="text-[11px] font-extrabold leading-tight truncate max-w-full">
                {pill.label}
              </span>
              <span
                className={cn(
                  'mt-0.5 font-num tabular-nums text-[10px] font-black',
                  active ? 'opacity-90' : 'text-[var(--text-muted)]'
                )}
              >
                {pill.count}
              </span>
            </button>
          );
        })}
      </div>

      {query.trim().length === 1 && (
        <p className="px-1 text-[11px] font-semibold text-[var(--text-muted)]">
          {isAr
            ? 'أدخل حرفين على الأقل لتصفية النتائج'
            : 'Saisissez au moins 2 caractères pour filtrer'}
        </p>
      )}

      {/* Stacked Member Cards (zero tables, zero inner scroll traps) */}
      {filteredMembers.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-6 text-center text-sm font-semibold text-[var(--text-muted)]">
          {isAr ? 'لا توجد نتائج مطابقة' : 'Aucun membre trouvé'}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredMembers.map((member) => {
            const flash = flashMap[member.id];
            const isExpiredOrNone =
              member.computedStatus === 'expired' || member.computedStatus === 'none';
            const isMissingInsurance =
              getInsuranceStatus(member.insurancePaidUntil).status === 'expired';
            const latestPayment = latestPaymentByMember.get(member.id) ?? null;
            const expirySlash = member.latestPayment?.endDate
              ? formatInsuranceDateSlash(member.latestPayment.endDate)
              : null;

            const checkInColorClass = isExpiredOrNone
              ? 'border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]'
              : member.computedStatus === 'expiring' || isMissingInsurance
                ? 'border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
                : 'border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]';

            const flashBorderClass =
              flash === 'green'
                ? 'border-emerald-500 ring-2 ring-emerald-500/25'
                : flash === 'amber'
                  ? 'border-amber-500 ring-2 ring-amber-500/25'
                  : flash === 'red'
                    ? 'border-rose-500 ring-2 ring-rose-500/25'
                    : 'border-[var(--border-line)]';

            return (
              <article
                key={member.id}
                className={cn(
                  'rounded-2xl border bg-[var(--bg-surface)] p-3.5 space-y-3 transition-all',
                  flashBorderClass
                )}
              >
                {/* Header row: name, sport, status + 1-tap Check-In button */}
                <div className="flex items-start justify-between gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenDetail(member)}
                    className="min-w-0 flex-1 text-start cursor-pointer"
                  >
                    <p className="text-[15px] font-black text-[var(--text-primary)] truncate">
                      {member.fullName}
                    </p>
                    <p className="mt-0.5 text-[11px] font-semibold text-[var(--text-muted)] truncate">
                      {getSportDisplayName(member.sportPlan, lang)}
                      {expirySlash ? ` · ${expirySlash}` : ''}
                    </p>
                    <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                      <StatusText
                        status={member.computedStatus}
                        t={t}
                        pill
                        className="text-[10px] px-2 py-0.5"
                      />
                      <InsuranceBadge
                        insurancePaidUntil={member.insurancePaidUntil}
                        lang={lang}
                      />
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCheckIn(member)}
                    disabled={checkingId === member.id}
                    className={cn(
                      'flex h-12 min-w-[76px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl border px-2.5 font-black active:scale-95 transition-transform cursor-pointer disabled:opacity-60',
                      checkInColorClass
                    )}
                  >
                    {flash ? (
                      <CheckCircle2 className="h-4.5 w-4.5 shrink-0" />
                    ) : (
                      <UserCheck className="h-4.5 w-4.5 shrink-0" />
                    )}
                    <span className="text-[10px] leading-none whitespace-nowrap">
                      {isAr ? 'حضور' : 'Présent'}
                    </span>
                  </button>
                </div>

                {/* Direct Quick Actions Row */}
                <div className="grid grid-cols-4 gap-1.5 pt-1 border-t border-[var(--border-line)]">
                  <button
                    type="button"
                    onClick={() => onRenew(member)}
                    className="flex min-h-[40px] flex-col items-center justify-center gap-0.5 rounded-xl bg-[var(--bg-surface-2)] px-1 py-1.5 text-[var(--text-primary)] active:scale-95 transition-transform cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-[var(--accent-emerald)] shrink-0" />
                    <span className="text-[10px] font-extrabold leading-none truncate max-w-full">
                      {isAr ? 'تجديد' : 'Payer'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onPayInsurance(member)}
                    className="flex min-h-[40px] flex-col items-center justify-center gap-0.5 rounded-xl bg-[var(--bg-surface-2)] px-1 py-1.5 text-[var(--text-primary)] active:scale-95 transition-transform cursor-pointer"
                  >
                    <ShieldCheck
                      className={cn(
                        'h-3.5 w-3.5 shrink-0',
                        isMissingInsurance
                          ? 'text-[var(--accent-rose)]'
                          : 'text-[var(--accent-cyan)]'
                      )}
                    />
                    <span className="text-[10px] font-extrabold leading-none truncate max-w-full">
                      {isAr ? 'التأمين' : 'Assur.'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (latestPayment) {
                        onOpenReceipt(latestPayment, member);
                      } else {
                        onOpenDetail(member);
                      }
                    }}
                    disabled={!latestPayment}
                    className="flex min-h-[40px] flex-col items-center justify-center gap-0.5 rounded-xl bg-[var(--bg-surface-2)] px-1 py-1.5 text-[var(--text-primary)] active:scale-95 transition-transform cursor-pointer disabled:opacity-40"
                  >
                    <ReceiptIcon className="h-3.5 w-3.5 text-[var(--accent-volt)] shrink-0" />
                    <span className="text-[10px] font-extrabold leading-none truncate max-w-full">
                      {isAr ? 'الوصل' : 'Reçu'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenDetail(member)}
                    className="flex min-h-[40px] flex-col items-center justify-center gap-0.5 rounded-xl bg-[var(--bg-surface-2)] px-1 py-1.5 text-[var(--text-secondary)] active:scale-95 transition-transform cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5 shrink-0" />
                    <span className="text-[10px] font-extrabold leading-none truncate max-w-full">
                      {isAr ? 'الملف' : 'Fiche'}
                    </span>
                  </button>
                </div>

                {/* 1-Tap WhatsApp Renewal Nudge for Expiring / Expired Members */}
                {(member.computedStatus === 'expiring' ||
                  member.computedStatus === 'expired') && (() => {
                  const sportLabel = getSportDisplayName(member.sportPlan, lang);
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
                  return hasPhone ? (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-[#25D366]/40 bg-[#25D366]/14 px-3 text-xs font-extrabold text-[#15803D] [.dark_&]:text-[#4ADE80] active:scale-[0.99] transition-transform"
                    >
                      <MessageCircle className="h-4 w-4 shrink-0" />
                      <span>
                        {isAr ? 'تذكير واتساب بالتجديد' : 'Rappel WhatsApp de renouvellement'}
                      </span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleCopyReminder(member, sportLabel)}
                      className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-[#25D366]/40 bg-[#25D366]/14 px-3 text-xs font-extrabold text-[#15803D] [.dark_&]:text-[#4ADE80] active:scale-[0.99] transition-transform cursor-pointer"
                    >
                      <MessageCircle className="h-4 w-4 shrink-0" />
                      <span>
                        {isAr ? 'نسخ تذكير واتساب للتجديد' : 'Copier le rappel WhatsApp'}
                      </span>
                    </button>
                  );
                })()}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
