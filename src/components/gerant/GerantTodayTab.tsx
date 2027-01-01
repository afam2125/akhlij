import React, { useMemo } from 'react';
import {
  Banknote,
  CheckCircle2,
  Clock,
  MessageCircle,
  RefreshCw,
  ShieldAlert,
  UserPlus,
} from 'lucide-react';
import type {
  CashCloseout,
  Language,
  MemberWithSummary,
  Payment,
} from '@/types/gym';
import {
  buildWhatsAppReminderUrl,
  formatMAD,
  formatMoroccanPhoneForWhatsApp,
  getSportDisplayName,
  isToday,
  todayISO,
} from '@/lib/business-logic';
import { getInsuranceStatus } from '@/lib/insurance';
import { useGymSettings, type GymSettings } from '@/lib/gym-settings';
import { getRecordDateKey } from '@/lib/owner-utils';
import { cn } from '@/lib/utils';

interface GerantTodayTabProps {
  members: MemberWithSummary[];
  payments: Payment[];
  cashCloseouts: CashCloseout[];
  lang: Language;
  onAddMember: () => void;
  onQuickRenew: () => void;
  onOpenMemberDetail: (member: MemberWithSummary) => void;
  onGoToMembers: (preset?: 'expiring' | 'uninsured') => void;
  onGoToCaisse: () => void;
}

function buildInsuranceReminderUrl(
  phone: string,
  fullName: string,
  lang: Language,
  gymSettings?: GymSettings
): string {
  const waPhone = formatMoroccanPhoneForWhatsApp(phone);
  const firstName = fullName.trim().split(/\s+/)[0] || fullName;
  const targetLang = gymSettings?.whatsapp_lang || lang;
  const gymPhone = (gymSettings?.phone || '').trim();
  const footerNote = (gymSettings?.footer_note || '').trim();

  const buildOne = (l: Language): string => {
    const extra: string[] = [];
    if (footerNote) extra.push(footerNote);
    if (gymPhone) extra.push(l === 'fr' ? `Tél : ${gymPhone}` : `الهاتف: ${gymPhone}`);
    const suffix = extra.length > 0 ? `\n\n${extra.join('\n')}` : '';
    return l === 'fr'
      ? `Bonjour ${firstName},\n\nPetit rappel de la Salle de sport Akhlij : votre assurance annuelle (50 MAD) n’est pas encore à jour. Merci de passer à l’accueil lors de votre prochaine séance.${suffix}`
      : `السلام عليكم ${firstName}،\n\nتذكير من\nSalle de sport Akhlij\nبخصوص التأمين السنوي (50 درهم). المرجو تسويته في أقرب حصة، وشكراً.${suffix}`;
  };

  const msg =
    targetLang === 'both'
      ? `${buildOne('ar')}\n\n──────────\n\n${buildOne('fr')}`
      : buildOne(targetLang);
  return `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`;
}

export const GerantTodayTab: React.FC<GerantTodayTabProps> = ({
  members,
  payments,
  cashCloseouts,
  lang,
  onAddMember,
  onQuickRenew,
  onOpenMemberDetail,
  onGoToMembers,
  onGoToCaisse,
}) => {
  const isAr = lang === 'ar';
  const today = todayISO();
  const { settings: gymSettings } = useGymSettings();

  const todaySummary = useMemo(() => {
    const validToday = payments.filter((p) => !p.voidedAt && isToday(p.paidAt));
    const collectedMAD = validToday.reduce((sum, p) => sum + Number(p.amountMAD || 0), 0);
    const cashCount = validToday.length;
    const todayCloseout = cashCloseouts.find(
      (c) => !c.voidedAt && getRecordDateKey(c.date || c.closedAt) === today
    );
    return { collectedMAD, cashCount, isClosed: Boolean(todayCloseout) };
  }, [payments, cashCloseouts, today]);

  const expiringMembers = useMemo(
    () =>
      members
        .filter((m) => m.computedStatus === 'expiring')
        .sort((a, b) => (a.daysRemaining ?? 999) - (b.daysRemaining ?? 999)),
    [members]
  );

  const uninsuredMembers = useMemo(
    () =>
      members.filter((m) => {
        const isSubActive = m.computedStatus === 'active' || m.computedStatus === 'expiring';
        return isSubActive && getInsuranceStatus(m.insurancePaidUntil).status === 'expired';
      }),
    [members]
  );

  const priorityReminders = useMemo(() => {
    const seen = new Set<number>();
    const items: Array<{
      member: MemberWithSummary;
      kind: 'expiring' | 'uninsured';
      waUrl: string;
      badge: string;
    }> = [];

    for (const m of expiringMembers) {
      if (items.length >= 8) break;
      seen.add(m.id);
      const sport = getSportDisplayName(m.sportPlan, lang);
      const days = m.daysRemaining ?? 0;
      items.push({
        member: m,
        kind: 'expiring',
        waUrl: buildWhatsAppReminderUrl(
          m.phone,
          m.fullName,
          m.computedStatus,
          m.latestPayment?.endDate ?? null,
          m.daysRemaining,
          sport,
          lang,
          gymSettings
        ),
        badge:
          days <= 0
            ? isAr
              ? 'ينتهي اليوم'
              : 'Aujourd’hui'
            : isAr
              ? `باقي ${days} يوم`
              : `${days} j restants`,
      });
    }

    for (const m of uninsuredMembers) {
      if (items.length >= 10) break;
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      items.push({
        member: m,
        kind: 'uninsured',
        waUrl: buildInsuranceReminderUrl(m.phone, m.fullName, lang, gymSettings),
        badge: isAr ? 'بدون تأمين' : 'Sans assurance',
      });
    }

    return items;
  }, [expiringMembers, uninsuredMembers, lang, isAr, gymSettings]);

  return (
    <div className="space-y-4 w-full">
      {/* Two prominent thumb-friendly primary floor actions */}
      <div className="grid grid-cols-1 gap-2.5">
        <button
          type="button"
          onClick={onAddMember}
          className="flex w-full min-h-[58px] items-center justify-center gap-2.5 rounded-2xl border border-[#D4AF37]/55 bg-[#12153B] px-4 py-3.5 text-[16px] font-black text-[#F5DC7F] shadow-[var(--shadow-panel)] hover:bg-[#191d4f] active:scale-[0.99] transition-all cursor-pointer"
        >
          <UserPlus className="h-5 w-5 shrink-0" strokeWidth={2.5} />
          <span className="truncate">
            {isAr ? '+ مشترك جديد' : '+ Nouveau membre'}
          </span>
        </button>

        <button
          type="button"
          onClick={onQuickRenew}
          className="flex w-full min-h-[54px] items-center justify-center gap-2.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-3 text-[15px] font-black text-[var(--text-primary)] shadow-[var(--shadow-panel)] hover:bg-[var(--bg-surface-2)] active:scale-[0.99] transition-all cursor-pointer"
        >
          <RefreshCw className="h-4.5 w-4.5 shrink-0 text-[#8C6D14] dark:text-[#D4AF37]" strokeWidth={2.4} />
          <span className="truncate">
            {isAr ? '+ دفع / تجديد اشتراك' : '+ Paiement / Renouvellement'}
          </span>
        </button>
      </div>

      {/* Compact Daily Cash Summary Card */}
      <button
        type="button"
        onClick={onGoToCaisse}
        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)] px-4 py-4 text-start active:scale-[0.995] transition-transform cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/12 text-[#8C6D14] dark:text-[#F5DC7F]">
            <Banknote className="h-5 w-5" />
          </span>
          <div className="min-w-0 leading-tight">
            <p className="text-[11px] font-bold text-[var(--text-muted)] truncate">
              {isAr ? 'مداخيل اليوم' : 'Encaissé aujourd’hui'}
            </p>
            <p
              dir="ltr"
              className="mt-0.5 font-num tabular-nums text-[19px] font-black text-[var(--text-primary)] truncate"
            >
              {formatMAD(todaySummary.collectedMAD)}
            </p>
          </div>
        </div>

        <div className="flex flex-col items-end gap-1 shrink-0">
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold whitespace-nowrap',
              todaySummary.isClosed
                ? 'border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                : 'border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
            )}
          >
            {todaySummary.isClosed ? (
              <CheckCircle2 className="h-3 w-3 shrink-0" />
            ) : (
              <Clock className="h-3 w-3 shrink-0" />
            )}
            <span>
              {todaySummary.isClosed
                ? isAr
                  ? 'مغلقة'
                  : 'Clôturée'
                : isAr
                  ? 'مفتوحة'
                  : 'Ouverte'}
            </span>
          </span>
          <span className="text-[10px] font-bold text-[var(--text-muted)] font-num tabular-nums">
            {isAr
              ? `${todaySummary.cashCount} عملية`
              : `${todaySummary.cashCount} opération${todaySummary.cashCount > 1 ? 's' : ''}`}
          </span>
        </div>
      </button>

      {/* Alert Count Chips — uniform hairline cards, accent confined to small icon badge */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onGoToMembers('expiring')}
          className="flex items-center justify-between gap-2.5 rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)] px-4 py-4 text-start cursor-pointer min-w-0 active:scale-[0.98] transition-transform"
        >
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[var(--text-secondary)] truncate">
              {isAr ? 'تنتهي قريباً' : 'Expirent bientôt'}
            </p>
            <p className="mt-1 font-num tabular-nums text-[22px] font-black leading-none text-[var(--text-primary)]">
              {expiringMembers.length}
            </p>
          </div>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]">
            <Clock className="h-4.5 w-4.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onGoToMembers('uninsured')}
          className="flex items-center justify-between gap-2.5 rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)] px-4 py-4 text-start cursor-pointer min-w-0 active:scale-[0.98] transition-transform"
        >
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[var(--text-secondary)] truncate">
              {isAr ? 'بدون تأمين' : 'Sans assurance'}
            </p>
            <p className="mt-1 font-num tabular-nums text-[22px] font-black leading-none text-[var(--text-primary)]">
              {uninsuredMembers.length}
            </p>
          </div>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]">
            <ShieldAlert className="h-4.5 w-4.5" />
          </span>
        </button>
      </div>

      {/* Slim Strip: Expiring Soon & Missing Insurance with 1-Tap WhatsApp Reminder */}
      <section className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)] overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-4 py-3.5 border-b border-[var(--border-line)]">
          <h2 className="text-sm font-black text-[var(--text-primary)] truncate">
            {isAr ? 'تذكيرات سريعة (واتساب)' : 'Rappels rapides (WhatsApp)'}
          </h2>
          <span className="font-num tabular-nums rounded-md bg-[var(--bg-surface-2)] px-2 py-0.5 text-[11px] font-bold text-[var(--text-muted)] shrink-0">
            {priorityReminders.length}
          </span>
        </div>

        {priorityReminders.length === 0 ? (
          <p className="px-4 py-5 text-center text-xs font-semibold text-[var(--text-muted)]">
            {isAr
              ? 'جميع الاشتراكات والتأمينات في حالة جيدة'
              : 'Tous les abonnements et assurances sont à jour'}
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-line)]">
            {priorityReminders.map(({ member, kind, waUrl, badge }) => (
              <div
                key={`${kind}-${member.id}`}
                className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 min-w-0"
              >
                <button
                  type="button"
                  onClick={() => onOpenMemberDetail(member)}
                  className="min-w-0 flex-1 text-start cursor-pointer"
                >
                  <p className="text-[14px] font-extrabold text-[var(--text-primary)] truncate">
                    {member.fullName}
                  </p>
                  <div className="mt-0.5 flex items-center gap-1.5 min-w-0">
                    <span
                      className={cn(
                        'inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap',
                        kind === 'expiring'
                          ? 'border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
                          : 'border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]'
                      )}
                    >
                      {badge}
                    </span>
                    <span className="text-[11px] font-semibold text-[var(--text-muted)] truncate">
                      {getSportDisplayName(member.sportPlan, lang)}
                    </span>
                  </div>
                </button>

                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={isAr ? `تذكير واتساب لـ ${member.fullName}` : `Rappel WhatsApp pour ${member.fullName}`}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[#25D366]/40 bg-[#25D366]/14 px-3 text-xs font-black text-[#25D366] active:scale-95 transition-transform"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" />
                  <span>{isAr ? 'تذكير' : 'Rappel'}</span>
                </a>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
