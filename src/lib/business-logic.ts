import type {
  BadgeColor,
  CheckIn,
  Language,
  Member,
  MemberPaymentStatus,
  MemberStatus,
  MemberWithSummary,
  Payment,
  PlanDuration,
  SportPlan,
} from '@/types/gym';
import { GYM_CONTACT, GYM_NAMES } from '@/config/gym';

export const DURATION_ORDER: PlanDuration[] = [
  'monthly',
  'quarterly',
  'semiannual',
  'annual',
  'day_pass',
];

export const BADGE_COLORS: BadgeColor[] = [
  'emerald',
  'teal',
  'indigo',
  'violet',
  'amber',
  'rose',
  'sky',
];

export const BADGE_COLOR_STYLES: Record<
  BadgeColor,
  { bg: string; text: string; border: string; dot: string; hex: string }
> = {
  // Bodybuilding -> Electric Volt / Lime
  emerald: {
    bg: 'bg-[var(--accent-volt-soft)]',
    text: 'text-[var(--accent-volt)]',
    border: 'border-[var(--accent-volt-border)]',
    dot: 'bg-[var(--accent-volt)]',
    hex: '#A3E635',
  },
  teal: {
    bg: 'bg-[var(--accent-cyan-soft)]',
    text: 'text-[var(--accent-cyan)]',
    border: 'border-[var(--accent-cyan-border)]',
    dot: 'bg-[var(--accent-cyan)]',
    hex: '#22D3EE',
  },
  // Martial Arts / Kickboxing -> Rose
  indigo: {
    bg: 'bg-[var(--accent-rose-soft)]',
    text: 'text-[var(--accent-rose)]',
    border: 'border-[var(--accent-rose-border)]',
    dot: 'bg-[var(--accent-rose)]',
    hex: '#FB7185',
  },
  violet: {
    bg: 'bg-[var(--accent-volt-soft)]',
    text: 'text-[var(--accent-volt)]',
    border: 'border-[var(--accent-volt-border)]',
    dot: 'bg-[var(--accent-volt)]',
    hex: '#A3E635',
  },
  // Kids / Fitness -> Cyan
  amber: {
    bg: 'bg-[var(--accent-cyan-soft)]',
    text: 'text-[var(--accent-cyan)]',
    border: 'border-[var(--accent-cyan-border)]',
    dot: 'bg-[var(--accent-cyan)]',
    hex: '#22D3EE',
  },
  rose: {
    bg: 'bg-[var(--accent-rose-soft)]',
    text: 'text-[var(--accent-rose)]',
    border: 'border-[var(--accent-rose-border)]',
    dot: 'bg-[var(--accent-rose)]',
    hex: '#FB7185',
  },
  sky: {
    bg: 'bg-[var(--accent-cyan-soft)]',
    text: 'text-[var(--accent-cyan)]',
    border: 'border-[var(--accent-cyan-border)]',
    dot: 'bg-[var(--accent-cyan)]',
    hex: '#22D3EE',
  },
};

export const DOUBLE_CHECKIN_COOLDOWN_MS = 30 * 60 * 1000; // 30 minutes

/** Look up the configured MAD price for a given sport plan & duration. */
export function getPriceForDuration(
  plan: SportPlan | null | undefined,
  duration: PlanDuration
): number {
  if (!plan) return 0;
  switch (duration) {
    case 'day_pass':
      return Number(plan.dayPassPriceMAD) || 0;
    case 'monthly':
      return Number(plan.monthlyPriceMAD) || 0;
    case 'quarterly':
      return Number(plan.quarterlyPriceMAD) || 0;
    case 'semiannual':
      return Number(plan.semiannualPriceMAD) || 0;
    case 'annual':
      return Number(plan.annualPriceMAD) || 0;
    default:
      return Number(plan.monthlyPriceMAD) || 0;
  }
}

/** Return localized display name for a sport plan. */
export function getSportDisplayName(
  plan: SportPlan | null | undefined,
  lang: Language
): string {
  if (!plan) return '—';
  return lang === 'ar' ? plan.nameAr : plan.nameFr;
}

/** Format a local Date into YYYY-MM-DD without UTC timezone drift. */
export function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Return today's date as local YYYY-MM-DD. */
export function todayISO(): string {
  return formatLocalDate(new Date());
}

/** Parse a YYYY-MM-DD string as local midnight Date. */
export function parseLocalDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

/** Add N calendar days to a YYYY-MM-DD date string. */
export function addDays(isoDate: string, days: number): string {
  const date = parseLocalDate(isoDate);
  date.setDate(date.getDate() + days);
  return formatLocalDate(date);
}

/**
 * Add N months safely clamping end-of-month dates (e.g., Jan 31 + 1 month -> Feb 28/29).
 */
export function addMonthsClamped(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const totalMonths = m - 1 + months;
  const targetYear = y + Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  const lastDayOfTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
  const targetDay = Math.min(d, lastDayOfTargetMonth);
  return formatLocalDate(new Date(targetYear, targetMonth, targetDay));
}

/**
 * Difference in whole local days between isoDate and reference date (defaults to today).
 * Positive = future, 0 = today, negative = past.
 */
export function diffDaysFromDate(targetISO: string, refISO: string = todayISO()): number {
  const target = parseLocalDate(targetISO).getTime();
  const ref = parseLocalDate(refISO).getTime();
  return Math.round((target - ref) / (24 * 60 * 60 * 1000));
}

/**
 * Accurately calculate subscription endDate from startDate and planDuration:
 * - day_pass: same day
 * - monthly: +1 month
 * - quarterly: +3 months
 * - semiannual: +6 months
 * - annual: +1 year
 */
export function calculateEndDate(startDate: string, planDuration: PlanDuration): string {
  switch (planDuration) {
    case 'day_pass':
      return startDate;
    case 'monthly':
      return addMonthsClamped(startDate, 1);
    case 'quarterly':
      return addMonthsClamped(startDate, 3);
    case 'semiannual':
      return addMonthsClamped(startDate, 6);
    case 'annual':
      return addMonthsClamped(startDate, 12);
    default:
      return addMonthsClamped(startDate, 1);
  }
}

/**
 * Smart renewal startDate:
 * - If member's current subscription is still active (endDate >= today), start the day AFTER endDate so zero days are lost.
 * - If expired or no prior payment, default to today.
 */
export function getSmartRenewalStartDate(latestEndDate?: string | null): string {
  const today = todayISO();
  if (!latestEndDate) return today;
  if (latestEndDate >= today) {
    return addDays(latestEndDate, 1);
  }
  return today;
}

/**
 * Dynamic status calculation strictly from latest payment endDate vs today:
 * - active: endDate is > 5 days away
 * - expiring: endDate is today or within 1–5 days
 * - expired: endDate is in the past (< 0 days)
 * - none: no payment on record
 */
export function computeMemberStatus(latestEndDate?: string | null): {
  status: MemberStatus;
  daysRemaining: number | null;
} {
  if (!latestEndDate) {
    return { status: 'none', daysRemaining: null };
  }
  const daysRemaining = diffDaysFromDate(latestEndDate);
  if (daysRemaining > 5) {
    return { status: 'active', daysRemaining };
  }
  if (daysRemaining >= 0) {
    return { status: 'expiring', daysRemaining };
  }
  return { status: 'expired', daysRemaining };
}

/** Round MAD currency amounts to 2 decimals to avoid floating point drift. */
export function roundMAD(value: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

/** Derive payment status from total plan price and total non-voided cash paid. */
export function derivePaymentStatus(
  planPrice: number,
  amountPaid: number
): MemberPaymentStatus {
  const price = Math.max(0, roundMAD(planPrice));
  const paid = Math.max(0, roundMAD(amountPaid));
  if (price === 0 || paid >= price) return 'PAID';
  if (paid <= 0) return 'UNPAID';
  return 'PARTIAL';
}

/**
 * Enrich member records with live computed status, latest payment, linked sport plan, totals,
 * active subscription balance/status, and check-in history.
 */
export function buildMemberSummaries(
  members: Member[],
  payments: Payment[],
  checkins: CheckIn[],
  sportsPlans: SportPlan[]
): MemberWithSummary[] {
  const planMap = new Map<number, SportPlan>();
  for (const plan of sportsPlans) {
    if (typeof plan.id === 'number') planMap.set(plan.id, plan);
  }

  const paymentsByMember = new Map<number, Payment[]>();
  for (const p of payments) {
    if (p.voidedAt) continue;
    const arr = paymentsByMember.get(p.memberId) ?? [];
    arr.push(p);
    paymentsByMember.set(p.memberId, arr);
  }

  const checkinsByMember = new Map<number, CheckIn[]>();
  for (const c of checkins) {
    const arr = checkinsByMember.get(c.memberId) ?? [];
    arr.push(c);
    checkinsByMember.set(c.memberId, arr);
  }

  return members
    .filter((m): m is Member & { id: number } => typeof m.id === 'number')
    .map((m) => {
      const mPayments = paymentsByMember.get(m.id) ?? [];
      const subPayments = mPayments.filter((p) => !p.isInsurance);
      const sortedPayments = [...subPayments].sort((a, b) => {
        if (b.endDate !== a.endDate) return b.endDate.localeCompare(a.endDate);
        return b.paidAt.localeCompare(a.paidAt);
      });
      const rootPayments = sortedPayments.filter(
        (p) => p.paymentType !== 'BALANCE_SETTLEMENT'
      );
      const latestRoot = rootPayments[0] ?? null;
      const latestPayment = latestRoot ?? sortedPayments[0] ?? null;

      let activeSubscriptionId: string | null = null;
      let activePlanPriceMAD = 0;
      let activeAmountPaidMAD = 0;
      let balanceDueMAD = 0;
      let paymentStatus: MemberPaymentStatus = 'PAID';

      if (latestRoot) {
        const subId =
          latestRoot.subscriptionId ||
          (latestRoot.cloudId ? `sub-${latestRoot.cloudId}` : `sub-payment-${latestRoot.id ?? m.id}`);
        activeSubscriptionId = subId;

        const linkedPayments = mPayments.filter((p) => {
          if (p.subscriptionId && p.subscriptionId === subId) return true;
          if (latestRoot.cloudId && p.cloudId === latestRoot.cloudId) return true;
          if (latestRoot.id !== undefined && p.id === latestRoot.id) return true;
          return false;
        });

        activePlanPriceMAD =
          typeof latestRoot.planPriceMAD === 'number' && Number.isFinite(latestRoot.planPriceMAD)
            ? Math.max(0, roundMAD(latestRoot.planPriceMAD))
            : Math.max(0, roundMAD(latestRoot.amountMAD || 0));

        activeAmountPaidMAD = roundMAD(
          linkedPayments.reduce((sum, p) => sum + Math.max(0, Number(p.amountMAD || 0)), 0)
        );
        balanceDueMAD = Math.max(0, roundMAD(activePlanPriceMAD - activeAmountPaidMAD));
        paymentStatus = derivePaymentStatus(activePlanPriceMAD, activeAmountPaidMAD);
      } else if (typeof m.balanceDue === 'number' && m.balanceDue > 0 && typeof m.planPrice === 'number') {
        activeSubscriptionId = m.activeSubscriptionId ?? null;
        activePlanPriceMAD = Math.max(0, roundMAD(m.planPrice));
        activeAmountPaidMAD = Math.max(0, roundMAD(m.amountPaid ?? 0));
        balanceDueMAD = Math.max(0, roundMAD(m.balanceDue));
        paymentStatus = m.paymentStatus ?? derivePaymentStatus(activePlanPriceMAD, activeAmountPaidMAD);
      }

      const { status, daysRemaining } = computeMemberStatus(latestPayment?.endDate);
      const totalPaymentsMAD = roundMAD(
        mPayments.reduce((sum, p) => sum + Math.max(0, Number(p.amountMAD || 0)), 0)
      );

      const mCheckins = checkinsByMember.get(m.id) ?? [];
      const sortedCheckins = [...mCheckins].sort((a, b) =>
        b.checkedInAt.localeCompare(a.checkedInAt)
      );

      const linkedPlan =
        planMap.get(latestPayment?.sportPlanId ?? m.sportPlanId) ??
        planMap.get(m.sportPlanId) ??
        null;

      return {
        ...m,
        computedStatus: status,
        daysRemaining,
        latestPayment,
        sportPlan: linkedPlan,
        totalPaymentsMAD,
        checkInCount: mCheckins.length,
        lastCheckInAt: sortedCheckins[0]?.checkedInAt ?? null,
        activeSubscriptionId,
        activePlanPriceMAD,
        activeAmountPaidMAD,
        balanceDueMAD,
        paymentStatus,
      };
    });
}

/** Auto-generate next sequential member code (AKH-001, AKH-002, ...). */
export function generateNextMemberCode(existingCodes: string[]): string {
  let maxNum = 0;
  for (const code of existingCodes) {
    const match = code.toUpperCase().match(/AKH-(\d+)/);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > maxNum) maxNum = num;
    }
  }
  return `AKH-${String(maxNum + 1).padStart(3, '0')}`;
}

/** Normalize phone digits for duplicate comparison. */
export function normalizePhoneForCompare(phone: string): string {
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('00212')) {
    digits = '0' + digits.slice(5);
  } else if (digits.startsWith('212') && digits.length >= 11) {
    digits = '0' + digits.slice(3);
  }
  return digits;
}

/** Format Moroccan phone numbers for wa.me links (06/07 -> 2126/2127). */
export function formatMoroccanPhoneForWhatsApp(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('00212')) return digits.slice(2);
  if (digits.startsWith('212')) return digits;
  if (digits.startsWith('06') || digits.startsWith('07') || digits.startsWith('05')) {
    return `212${digits.slice(1)}`;
  }
  if (digits.length === 9 && (digits.startsWith('6') || digits.startsWith('7'))) {
    return `212${digits}`;
  }
  return digits;
}

/**
 * Build the localized Arabic/French/bilingual WhatsApp renewal nudge message
 * containing the member name, active pack, expiry date, and club contact info.
 */
export function buildWhatsAppReminderMessage(
  fullName: string,
  status: MemberStatus,
  endDate: string | null,
  daysRemaining: number | null,
  sportName?: string,
  lang: Language = 'ar',
  gymSettings?: { phone?: string; footer_note?: string; whatsapp_lang?: 'ar' | 'fr' | 'both' }
): string {
  const firstName = fullName.trim().split(/\s+/)[0] || fullName;
  const sportLabel = sportName && sportName !== '—' ? sportName : '';
  const targetLang = gymSettings?.whatsapp_lang || lang;
  const gymPhone = (gymSettings?.phone || '').trim() || GYM_CONTACT.whatsappDisplay;
  const footerNote = (gymSettings?.footer_note || '').trim();

  const buildSingle = (l: Language): string => {
    const extra: string[] = [];
    if (footerNote) extra.push(footerNote);
    if (gymPhone) extra.push(l === 'fr' ? `Tél / WhatsApp : ${gymPhone}` : `واتساب / الهاتف: ${gymPhone}`);
    const suffix = extra.length > 0 ? `\n\n${extra.join('\n')}` : '';

    if (l === 'fr') {
      const sportText = sportLabel ? ` (${sportLabel})` : '';
      if (status === 'expiring') {
        const when =
          daysRemaining === 0
            ? 'aujourd’hui'
            : daysRemaining === 1
              ? 'demain'
              : `dans ${daysRemaining} jours`;
        return `Bonjour ${firstName},\n\nPetit rappel de la ${GYM_NAMES.fr} : votre abonnement${sportText} arrive à échéance ${when} (${endDate ?? ''}).\n\nPassez à l’accueil pour le renouveler !${suffix}`;
      }
      const dateInfo = endDate ? ` le ${endDate}` : '';
      return `Bonjour ${firstName},\n\nVotre abonnement${sportText} à la ${GYM_NAMES.fr} a expiré${dateInfo}.\n\nPassez quand vous voulez pour renouveler et continuer vos séances !${suffix}`;
    }

    const sportText = sportLabel ? ` (${sportLabel})` : '';
    if (status === 'expiring') {
      const dayPhrase =
        daysRemaining === 0
          ? 'اليوم'
          : daysRemaining === 1
            ? 'غدا'
            : `بعد ${daysRemaining} أيام`;
      return `السلام عليكم ${firstName}،\n\nتذكير ودي من\n${GYM_NAMES.fr}\nالاشتراك ديالك${sportText} غادي يسالي ${dayPhrase} (${endDate ?? ''}).\n\nمرحبا بك في أي وقت باش تجدد الاشتراك!${suffix}`;
    }
    const dateInfo = endDate ? ` نهار ${endDate}` : '';
    return `السلام عليكم ${firstName}،\n\nكنخبروك بلي الاشتراك ديالك${sportText} في\n${GYM_NAMES.fr}\nسالا${dateInfo}.\n\nمرحبا بك ديما ترجع وتجدد الاشتراك ديالك فالقاعة!${suffix}`;
  };

  return targetLang === 'both'
    ? `${buildSingle('ar')}\n\n──────────\n\n${buildSingle('fr')}`
    : buildSingle(targetLang);
}

/**
 * Build a WhatsApp reminder URL with a warm Arabic or French renewal message
 * mentioning Salle de sport Akhlij, the member's sport, and expiry date.
 */
export function buildWhatsAppReminderUrl(
  phone: string,
  fullName: string,
  status: MemberStatus,
  endDate: string | null,
  daysRemaining: number | null,
  sportName?: string,
  lang: Language = 'ar',
  gymSettings?: { phone?: string; footer_note?: string; whatsapp_lang?: 'ar' | 'fr' | 'both' }
): string {
  const waPhone = formatMoroccanPhoneForWhatsApp(phone);
  const message = buildWhatsAppReminderMessage(
    fullName,
    status,
    endDate,
    daysRemaining,
    sportName,
    lang,
    gymSettings
  );

  return waPhone
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;
}

/** Format MAD amount cleanly with western tabular digits. */
export function formatMAD(amount: number): string {
  return `${Math.round(amount).toLocaleString('en-US')} MAD`;
}

/** Format YYYY-MM-DD date nicely for display while keeping Latin digits for tabular clarity. */
export function formatDisplayDate(isoDate: string | null | undefined, lang: Language): string {
  if (!isoDate) return '—';
  const date = parseLocalDate(isoDate);
  const locale = lang === 'ar' ? 'ar-MA-u-nu-latn' : 'fr-FR';
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

/** Format an ISO timestamp into short date + time (24h, Latin digits). */
export function formatDateTime(iso: string | null | undefined, lang: Language): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const locale = lang === 'ar' ? 'ar-MA-u-nu-latn' : 'fr-FR';
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

/** Format an ISO timestamp into HH:mm (24h). */
export function formatTimeOnly(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** Check if an ISO timestamp falls on today's local date. */
export function isToday(iso: string): boolean {
  const d = new Date(iso);
  return formatLocalDate(d) === todayISO();
}

/** Check if a YYYY-MM-DD date or ISO timestamp belongs to the current local month. */
export function isCurrentMonth(dateOrIso: string): boolean {
  const today = new Date();
  const y = today.getFullYear();
  const m = String(today.getMonth() + 1).padStart(2, '0');
  const prefix = `${y}-${m}`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateOrIso)) {
    return dateOrIso.startsWith(prefix);
  }
  const d = new Date(dateOrIso);
  if (Number.isNaN(d.getTime())) return false;
  return d.getFullYear() === y && d.getMonth() === today.getMonth();
}

/** Validate a Moroccan phone number loosely (allows spaces/+212/06/07/05). */
export function isPlausiblePhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 9 && digits.length <= 15;
}
