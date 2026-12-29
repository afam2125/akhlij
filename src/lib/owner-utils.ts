import type { DataScopeFilter, Language } from '@/types/gym';
import { formatLocalDate, todayISO } from '@/lib/business-logic';

export const AR_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'ماي',
  'يونيو',
  'يوليوز',
  'غشت',
  'شتنبر',
  'أكتوبر',
  'نونبر',
  'دجنبر',
];

export const AR_MONTHS_SHORT = [
  'ينا',
  'فبر',
  'مار',
  'أبر',
  'ماي',
  'يون',
  'يول',
  'غشت',
  'شتن',
  'أكت',
  'نون',
  'دجن',
];

export const FR_MONTHS = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

export const FR_MONTHS_SHORT = [
  'Jan',
  'Fév',
  'Mar',
  'Avr',
  'Mai',
  'Jun',
  'Jul',
  'Aoû',
  'Sep',
  'Oct',
  'Nov',
  'Déc',
];

export function formatMonthLabel(monthKey: string, lang: Language): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const year = match[1];
  const monthIdx = Math.max(0, Math.min(11, Number(match[2]) - 1));
  return lang === 'ar' ? `${AR_MONTHS[monthIdx]} ${year}` : `${FR_MONTHS[monthIdx]} ${year}`;
}

export function formatMonthShort(monthKey: string, lang: Language): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const monthIdx = Math.max(0, Math.min(11, Number(match[2]) - 1));
  return lang === 'ar' ? AR_MONTHS_SHORT[monthIdx] : FR_MONTHS_SHORT[monthIdx];
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return todayISO().slice(0, 7);
  const d = new Date(Number(match[1]), Number(match[2]) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function getRecordDateKey(rawDate?: string | null): string {
  if (!rawDate) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(rawDate) && !rawDate.includes('T')) {
    return rawDate.slice(0, 10);
  }
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) {
    return rawDate.slice(0, 10);
  }
  return formatLocalDate(parsed);
}

export function getRecordMonthKey(rawDate?: string | null): string {
  return getRecordDateKey(rawDate).slice(0, 7);
}

export function matchesScope(isDemo: boolean | undefined, scope: DataScopeFilter): boolean {
  if (scope === 'real') return !isDemo;
  if (scope === 'demo') return Boolean(isDemo);
  return true;
}

export function isGerantRoleLabel(roleText: string): boolean {
  const norm = roleText
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return (
    norm.includes('gerant') ||
    norm.includes('gerance') ||
    norm.includes('manager') ||
    norm.includes('مسير') ||
    norm.includes('مدير')
  );
}
