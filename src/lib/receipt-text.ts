import type { Language, Member, Payment, PlanDuration, SportPlan } from '@/types/gym';
import type { GymSettings, WhatsappLang } from './gym-settings';
import {
  formatMoroccanPhoneForWhatsApp,
  getSportDisplayName,
  todayISO,
} from './business-logic';
import { GYM_NAMES } from '@/config/gym';

const LRI = '\u2066';
const PDI = '\u2069';

/** Wrap an LTR token (code, date, amount, Latin brand) in Unicode isolates for WhatsApp bidi safety. */
export function isolateLTR(value: string | number): string {
  return `${LRI}${String(value)}${PDI}`;
}

/** Format any ISO date or YYYY-MM-DD string consistently as YYYY/MM/DD. */
export function formatReceiptDate(value?: string | null): string {
  if (!value) return '—';
  const trimmed = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (match) return `${match[1]}/${match[2]}/${match[3]}`;
  const slashMatch = /^(\d{4})\/(\d{2})\/(\d{2})/.exec(trimmed);
  if (slashMatch) return `${slashMatch[1]}/${slashMatch[2]}/${slashMatch[3]}`;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed.slice(0, 10);
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}/${m}/${d}`;
}

/** Clean reference code without a leading '#' (e.g. AKH-1042). */
export function buildReceiptRefCode(payment: Payment, member?: Member | null): string {
  const memberCode = (member?.memberCode || '').replace(/^#+/, '').trim();
  if (payment.id !== undefined && payment.id !== null) {
    const numStr = String(payment.id).replace(/\D/g, '');
    if (numStr.length > 0 && numStr.length <= 6) {
      return `AKH-${numStr.padStart(4, '0')}`;
    }
    if (numStr.length > 6) {
      return `AKH-${numStr.slice(-4)}`;
    }
  }
  if (memberCode) return memberCode;
  if (payment.cloudId) {
    const tail = payment.cloudId.replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase();
    return `AKH-${tail || '0000'}`;
  }
  return 'AKH-0000';
}

/** Format numeric amount cleanly without extra decimals for whole numbers. */
export function formatReceiptAmount(amount: number): string {
  const safe = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  const rounded = Math.round(safe * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

function getDurationLabel(duration: PlanDuration, lang: Language): string {
  const isAr = lang === 'ar';
  switch (duration) {
    case 'day_pass':
      return isAr ? 'حصة يومية' : 'Séance unique';
    case 'monthly':
      return isAr ? 'اشتراك شهري' : '1 mois';
    case 'quarterly':
      return isAr ? '3 أشهر' : '3 mois';
    case 'semiannual':
      return isAr ? '6 أشهر' : '6 mois';
    case 'annual':
      return isAr ? 'اشتراك سنوي' : '1 an';
    default:
      return isAr ? 'اشتراك' : 'Abonnement';
  }
}

export interface ReceiptData {
  lang: Language;
  isVoided: boolean;
  memberName: string;
  gymName: string;
  refCode: string;
  txDate: string;
  serviceLabel: string;
  amountText: string;
  planEndDate: string;
  insuranceText: string;
  paymentTypeLabel: string | null;
  gymPhone: string;
  gymAddress: string;
  gymHours: string;
  gymFooterNote: string;
}

export function buildReceiptData(
  payment: Payment,
  member: Member,
  sportPlan: SportPlan | null,
  lang: Language,
  gymSettings?: Partial<GymSettings>
): ReceiptData {
  const isAr = lang === 'ar';
  const isVoided = Boolean(payment.voidedAt);
  const memberName = member.fullName.trim();
  const refCode = buildReceiptRefCode(payment, member);
  const txDate = formatReceiptDate(payment.paidAt);
  const planEndDate = formatReceiptDate(payment.endDate);
  const amountText = formatReceiptAmount(payment.amountMAD);

  const sportName = sportPlan
    ? getSportDisplayName(sportPlan, lang)
    : isAr
      ? 'اشتراك القاعة'
      : 'Abonnement';
  const durLabel = getDurationLabel(payment.planDuration, lang);

  let paymentTypeLabel: string | null = null;
  if (payment.isInsurance) {
    paymentTypeLabel = isAr ? 'التأمين السنوي' : 'Assurance annuelle';
  } else if (payment.paymentType === 'BALANCE_SETTLEMENT') {
    paymentTypeLabel = isAr ? 'تسوية الرصيد' : 'Règlement du solde';
  } else if (payment.paymentType === 'PARTIAL') {
    paymentTypeLabel = isAr ? 'دفعة جزئية' : 'Paiement partiel';
  }

  const serviceLabel = payment.isInsurance
    ? isAr
      ? 'التأمين السنوي'
      : 'Assurance annuelle'
    : paymentTypeLabel
      ? `${paymentTypeLabel} — ${sportName}`
      : `${sportName} (${durLabel})`;

  const rawIns = member.insurancePaidUntil?.trim().slice(0, 10) || '';
  const today = todayISO();
  let insuranceText: string;
  if (rawIns && rawIns >= today) {
    const formattedIns = formatReceiptDate(rawIns);
    insuranceText = isAr
      ? `صالح إلى غاية ${isolateLTR(formattedIns)}`
      : `Valide jusqu’au ${formattedIns}`;
  } else if (rawIns) {
    const formattedIns = formatReceiptDate(rawIns);
    insuranceText = isAr
      ? `منتهي (${isolateLTR(formattedIns)})`
      : `Expirée (${formattedIns})`;
  } else {
    insuranceText = isAr ? 'غير مدفوع' : 'Non payée';
  }

  return {
    lang,
    isVoided,
    memberName,
    gymName: GYM_NAMES.fr,
    refCode,
    txDate,
    serviceLabel,
    amountText,
    planEndDate,
    insuranceText,
    paymentTypeLabel,
    gymPhone: (gymSettings?.phone || '').trim(),
    gymAddress: (gymSettings?.address || '').trim(),
    gymHours: (gymSettings?.hours || '').trim(),
    gymFooterNote: (gymSettings?.footer_note || '').trim(),
  };
}

/**
 * Build WhatsApp-safe receipt text with Unicode LTR isolates around codes, dates,
 * amounts, and Latin brand name so RTL/LTR lines never scramble.
 * Strictly excludes internal notes, void reasons, audit logs, and staff salaries.
 */
function buildSingleLangShareText(
  payment: Payment,
  member: Member,
  sportPlan: SportPlan | null,
  lang: Language,
  gymSettings?: Partial<GymSettings>
): string {
  const d = buildReceiptData(payment, member, sportPlan, lang, gymSettings);

  if (lang === 'ar') {
    const gymLine = isolateLTR(d.gymName);
    const refLine = `${isolateLTR(d.refCode)} • ${isolateLTR(d.txDate)}`;
    const amountIsolated = isolateLTR(d.amountText);
    const endDateIsolated = isolateLTR(d.planEndDate);
    const hasLatinService = /[A-Za-z]/.test(d.serviceLabel);
    const serviceValue = hasLatinService ? isolateLTR(d.serviceLabel) : d.serviceLabel;
    const footerLines: string[] = [];
    if (d.gymFooterNote) footerLines.push(d.gymFooterNote);
    if (d.gymPhone) footerLines.push(`الهاتف: ${isolateLTR(d.gymPhone)}`);

    if (d.isVoided) {
      return [
        'إشعار إلغاء وصل — ملغى',
        gymLine,
        '',
        `السلام عليكم ${d.memberName}،`,
        'هاد الوصل تم إلغاؤه وما بقاش صالح كإثبات للأداء.',
        '',
        `• الخدمة: ${serviceValue}`,
        `• المبلغ الملغى: ${amountIsolated} درهم`,
        `• الحالة: ملغى`,
        `• المرجع: ${refLine}`,
        '',
        'لأي استفسار، مرحبا بك فمكتب الاستقبال.',
        ...footerLines,
      ].join('\n');
    }

    return [
      `السلام عليكم ${d.memberName}،`,
      'توصلنا بأداء الاشتراك ديالك في:',
      gymLine,
      '',
      `• الخدمة: ${serviceValue}`,
      `• المبلغ: ${amountIsolated} درهم`,
      `• صالح إلى غاية: ${endDateIsolated}`,
      `• التأمين السنوي: ${d.insuranceText}`,
      `• المرجع: ${refLine}`,
      '',
      'مرحبا بك فالقاعة فأي وقت!',
      ...footerLines,
    ].join('\n');
  }

  // French (LTR)
  const refLineFr = `${d.refCode} • ${d.txDate}`;
  const footerLinesFr: string[] = [];
  if (d.gymFooterNote) footerLinesFr.push(d.gymFooterNote);
  if (d.gymPhone) footerLinesFr.push(`Tél : ${d.gymPhone}`);

  if (d.isVoided) {
    return [
      'AVIS D’ANNULATION — Annulé',
      d.gymName,
      '',
      `Bonjour ${d.memberName},`,
      'Ce reçu a été annulé et n’est plus valable comme justificatif de paiement.',
      '',
      `• Service : ${d.serviceLabel}`,
      `• Montant annulé : ${d.amountText} DH`,
      `• Statut : Annulé`,
      `• Référence : ${refLineFr}`,
      '',
      'Pour toute information, veuillez passer à l’accueil.',
      ...footerLinesFr,
    ].join('\n');
  }

  return [
    `Bonjour ${d.memberName},`,
    'Nous avons bien reçu votre paiement à :',
    d.gymName,
    '',
    `• Service : ${d.serviceLabel}`,
    `• Montant : ${d.amountText} DH`,
    `• Valide jusqu’au : ${d.planEndDate}`,
    `• Assurance annuelle : ${d.insuranceText}`,
    `• Référence : ${refLineFr}`,
    '',
    'Bienvenue à la salle à tout moment !',
    ...footerLinesFr,
  ].join('\n');
}

export function buildReceiptShareText(
  payment: Payment,
  member: Member,
  sportPlan: SportPlan | null,
  lang: WhatsappLang,
  gymSettings?: Partial<GymSettings>
): string {
  if (lang === 'both') {
    const arText = buildSingleLangShareText(payment, member, sportPlan, 'ar', gymSettings);
    const frText = buildSingleLangShareText(payment, member, sportPlan, 'fr', gymSettings);
    return `${arText}\n\n──────────\n\n${frText}`;
  }
  return buildSingleLangShareText(payment, member, sportPlan, lang, gymSettings);
}

/** Build a normalized WhatsApp deep link (06/07 -> 2126/2127, spaces stripped). */
export function buildReceiptWhatsAppUrl(phone: string, text: string): string {
  const waPhone = formatMoroccanPhoneForWhatsApp(phone || '');
  const encoded = encodeURIComponent(text);
  return waPhone
    ? `https://wa.me/${waPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}
