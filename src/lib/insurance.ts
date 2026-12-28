import { diffDaysFromDate, todayISO } from './business-logic';

export const DEFAULT_INSURANCE_FEE_MAD = 50;
export const INSURANCE_CATEGORY = 'Assurance annuelle';
export const INSURANCE_EXPIRING_DAYS = 30;

export type InsuranceStatusKind = 'valid' | 'expiring' | 'expired';

export interface InsuranceStatusInfo {
  status: InsuranceStatusKind;
  date: string | null;
  formattedDate: string | null;
  daysRemaining: number | null;
}

/** Normalize a date string to YYYY-MM-DD or null. */
export function normalizeInsuranceDate(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

/** Format YYYY-MM-DD as YYYY/MM/DD for consistent AR/FR display. */
export function formatInsuranceDateSlash(raw?: string | null): string | null {
  const clean = normalizeInsuranceDate(raw);
  if (!clean) return null;
  return clean.replace(/-/g, '/');
}

/** Add 1 calendar year to YYYY-MM-DD, safely clamping Feb 29 -> Feb 28. */
export function addOneYearClamped(dateStr: string): string {
  const clean = normalizeInsuranceDate(dateStr) ?? todayISO();
  const [y, m, d] = clean.split('-').map(Number);
  const nextYear = y + 1;
  const maxDay = new Date(nextYear, m, 0).getDate();
  const clampedDay = Math.min(d || 1, maxDay);
  return `${nextYear}-${String(m).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

/**
 * Compute next insurance_paid_until:
 * - +1 year from current valid insurance_paid_until (if still active >= today)
 * - OR +1 year from baseDate (payment date) / today if expired or missing.
 */
export function computeNextInsurancePaidUntil(
  currentPaidUntil?: string | null,
  baseDate?: string | null
): string {
  const today = todayISO();
  const current = normalizeInsuranceDate(currentPaidUntil);
  if (current && current >= today) {
    return addOneYearClamped(current);
  }
  const fallback = normalizeInsuranceDate(baseDate) ?? today;
  return addOneYearClamped(fallback);
}

/**
 * Classify annual insurance status:
 * - valid: > 30 days remaining
 * - expiring: 0 to 30 days remaining
 * - expired: missing or past today (< 0 days)
 */
export function getInsuranceStatus(insurancePaidUntil?: string | null): InsuranceStatusInfo {
  const date = normalizeInsuranceDate(insurancePaidUntil);
  if (!date) {
    return { status: 'expired', date: null, formattedDate: null, daysRemaining: null };
  }
  const daysRemaining = diffDaysFromDate(date);
  const formattedDate = formatInsuranceDateSlash(date);
  if (daysRemaining < 0) {
    return { status: 'expired', date, formattedDate, daysRemaining };
  }
  if (daysRemaining <= INSURANCE_EXPIRING_DAYS) {
    return { status: 'expiring', date, formattedDate, daysRemaining };
  }
  return { status: 'valid', date, formattedDate, daysRemaining };
}
