import type { AuditLogEntry, Language } from '@/types/gym';

export type AuditAlertTone = 'danger' | 'warning' | 'neutral';

export interface AuditDisplayMeta {
  target: string | null;
  amountText: string | null;
  noteText: string | null;
}

const PAIR_LABELS: Record<string, { ar: string; fr: string }> = {
  'void:expense': { ar: 'إلغاء مصروف', fr: 'Annulation de dépense' },
  'update:staff': { ar: 'تعديل بيانات عضو الطاقم', fr: 'Modification fiche personnel' },
  'void:staff': { ar: 'إزالة عضو من الطاقم', fr: 'Retrait membre du personnel' },
  'create:expense': { ar: 'إضافة مصروف', fr: 'Ajout de dépense' },
  'update:expense': { ar: 'تعديل مصروف', fr: 'Modification de dépense' },
  'create:payment': { ar: 'تسجيل دفعة', fr: 'Encaissement' },
  'update:payment': { ar: 'تعديل دفعة', fr: 'Modification d’encaissement' },
  'price_override:payment': { ar: 'تعديل سعر الدفعة', fr: 'Modification de tarif' },
  'void:payment': { ar: 'إلغاء دفعة', fr: "Annulation d'encaissement" },
  'partial:payment': { ar: 'دفعة جزئية', fr: 'Paiement partiel' },
  'unpaid:payment': { ar: 'تسجيل غير مدفوع', fr: 'Impayé enregistré' },
  'balance_settlement:payment': { ar: 'تسوية رصيد متبقي', fr: 'Règlement de solde' },
  'create:staff': { ar: 'إضافة عضو للطاقم', fr: 'Ajout membre du personnel' },
  'create:closeout': { ar: 'إغلاق الصندوق', fr: 'Clôture de caisse' },
  'closeout:closeout': { ar: 'إغلاق الصندوق', fr: 'Clôture de caisse' },
  'void:closeout': { ar: 'إلغاء إغلاق الصندوق', fr: 'Annulation de clôture' },
  'create:member': { ar: 'تسجيل منخرط جديد', fr: 'Nouvel adhérent' },
  'update:member': { ar: 'تعديل بيانات منخرط', fr: 'Modification adhérent' },
  'void:member': { ar: 'أرشفة منخرط', fr: 'Archivage adhérent' },
  'create:checkin': { ar: 'تسجيل حضور', fr: 'Pointage entrée' },
  'create:sport_plan': { ar: 'إضافة اشتراك', fr: 'Ajout de formule' },
  'update:sport_plan': { ar: 'تعديل اشتراك', fr: 'Modification de formule' },
  'update:setting': { ar: 'تحديث الإعدادات', fr: 'Mise à jour des paramètres' },
  'create:setting': { ar: 'حفظ الإعدادات', fr: 'Enregistrement des paramètres' },
  'demo_purge:demo_batch': { ar: 'مسح البيانات التجريبية', fr: 'Suppression données test' },
  'json_export:export': { ar: 'تصدير نسخة احتياطية', fr: 'Export sauvegarde JSON' },
  'excel_export:export': { ar: 'تصدير جدول Excel', fr: 'Export Excel' },
  'csv_export:export': { ar: 'تصدير ملف CSV', fr: 'Export CSV' },
};

const ACTION_FALLBACKS: Record<string, { ar: string; fr: string }> = {
  create: { ar: 'إضافة عملية', fr: 'Ajout' },
  update: { ar: 'تعديل بيانات', fr: 'Modification' },
  void: { ar: 'إلغاء عملية', fr: 'Annulation' },
  unpaid: { ar: 'دفعة غير مؤداة', fr: 'Impayé' },
  partial: { ar: 'دفعة جزئية', fr: 'Paiement partiel' },
  balance_settlement: { ar: 'تسوية رصيد', fr: 'Règlement de solde' },
  price_override: { ar: 'تعديل السعر', fr: 'Modification de tarif' },
  demo_purge: { ar: 'مسح البيانات التجريبية', fr: 'Purge données test' },
  closeout: { ar: 'إغلاق الصندوق', fr: 'Clôture de caisse' },
  json_export: { ar: 'تصدير نسخة احتياطية', fr: 'Export sauvegarde JSON' },
  excel_export: { ar: 'تصدير جدول Excel', fr: 'Export Excel' },
  csv_export: { ar: 'تصدير ملف CSV', fr: 'Export CSV' },
};

const ENTITY_FALLBACKS: Record<string, { ar: string; fr: string }> = {
  expense: { ar: 'مصروف', fr: 'dépense' },
  payment: { ar: 'دفعة', fr: 'encaissement' },
  transaction: { ar: 'عملية مالية', fr: 'opération' },
  staff: { ar: 'عضو الطاقم', fr: 'personnel' },
  member: { ar: 'منخرط', fr: 'adhérent' },
  closeout: { ar: 'الصندوق', fr: 'caisse' },
  checkin: { ar: 'الحضور', fr: 'présence' },
  sport_plan: { ar: 'اشتراك', fr: 'formule' },
  setting: { ar: 'الإعدادات', fr: 'paramètres' },
  demo_batch: { ar: 'بيانات تجريبية', fr: 'données test' },
  export: { ar: 'ملف تصدير', fr: 'export' },
  batch: { ar: 'دفعة عمليات', fr: 'lot d’opérations' },
};

const EXPENSE_CATEGORY_LABELS: Record<string, { ar: string; fr: string }> = {
  rent: { ar: 'الكراء', fr: 'Loyer' },
  electricity: { ar: 'الكهرباء', fr: 'Électricité' },
  water: { ar: 'الماء', fr: 'Eau' },
  cleaning: { ar: 'النظافة', fr: 'Nettoyage' },
  maintenance: { ar: 'الصيانة', fr: 'Maintenance' },
  equipment: { ar: 'المعدات', fr: 'Équipement' },
  salary: { ar: 'أجر الطاقم', fr: 'Salaire' },
  salaries: { ar: 'أجور الطاقم', fr: 'Salaires' },
  advance: { ar: 'تسبقة أجر', fr: 'Avance salaire' },
  staff_advance: { ar: 'تسبقة أجر', fr: 'Avance salaire' },
  owner_withdrawal: { ar: 'سحب المالك', fr: 'Retrait propriétaire' },
  internet: { ar: 'الإنترنت', fr: 'Internet' },
  supplies: { ar: 'مستلزمات', fr: 'Fournitures' },
  other: { ar: 'مصروف آخر', fr: 'Autre dépense' },
};

export function formatAuditActionLabel(
  action: string,
  entityType: string,
  lang: Language
): string {
  const a = (action || '').toLowerCase().trim();
  const e = (entityType || '').toLowerCase().trim();
  const pair = PAIR_LABELS[`${a}:${e}`];
  if (pair) return lang === 'ar' ? pair.ar : pair.fr;

  const actionInfo = ACTION_FALLBACKS[a];
  if (actionInfo) {
    if (e === 'batch' || e === 'export' || !e) {
      return lang === 'ar' ? actionInfo.ar : actionInfo.fr;
    }
    const entityInfo = ENTITY_FALLBACKS[e];
    if (entityInfo && (a === 'create' || a === 'update' || a === 'void')) {
      return lang === 'ar'
        ? `${actionInfo.ar} (${entityInfo.ar})`
        : `${actionInfo.fr} (${entityInfo.fr})`;
    }
    return lang === 'ar' ? actionInfo.ar : actionInfo.fr;
  }

  return lang === 'ar' ? 'عملية محاسبية' : 'Opération comptable';
}

export function formatAuditActionFilterLabel(action: string, lang: Language): string {
  const a = (action || '').toLowerCase().trim();
  const info = ACTION_FALLBACKS[a];
  return info ? (lang === 'ar' ? info.ar : info.fr) : action;
}

export function formatAuditRoleLabel(role: string, lang: Language): string {
  const r = (role || '').toLowerCase().trim();
  if (r === 'owner') return lang === 'ar' ? 'المالك' : 'Propriétaire';
  if (r === 'gerant') return lang === 'ar' ? 'المسيّر' : 'Gérant';
  return lang === 'ar' ? 'المسيّر' : 'Gérant';
}

export function formatAuditCurrency(amount: number, lang: Language): string {
  const rounded = Math.round(amount).toLocaleString('en-US');
  return lang === 'ar' ? `${rounded} درهم` : `${rounded} MAD`;
}

export function getAuditAlertTone(action: string): AuditAlertTone {
  const a = (action || '').toLowerCase().trim();
  if (a === 'void' || a === 'demo_purge' || a === 'unpaid') return 'danger';
  if (a === 'price_override' || a === 'partial') return 'warning';
  return 'neutral';
}

export function parseAuditSummary(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function formatCategoryLabel(rawCategory: string | null, lang: Language): string | null {
  if (!rawCategory) return null;
  const key = rawCategory.toLowerCase().trim();
  const mapped = EXPENSE_CATEGORY_LABELS[key];
  if (mapped) return lang === 'ar' ? mapped.ar : mapped.fr;
  return null;
}

export function formatAuditTargetAmount(
  entry: AuditLogEntry,
  lang: Language
): AuditDisplayMeta {
  const obj = parseAuditSummary(entry.summaryJson);
  if (!obj) {
    return { target: null, amountText: null, noteText: null };
  }

  const action = (entry.action || '').toLowerCase().trim();
  const categoryText = formatCategoryLabel(asNonEmptyString(obj.category), lang);
  const target =
    asNonEmptyString(obj.name) ||
    asNonEmptyString(obj.fullName) ||
    asNonEmptyString(obj.nameFr) ||
    asNonEmptyString(obj.label) ||
    asNonEmptyString(obj.memberCode) ||
    categoryText;

  let amountText: string | null = null;
  const planPrice = asFiniteNumber(obj.planPrice);
  const standardPrice = asFiniteNumber(obj.standardPlanPrice);
  const amount = asFiniteNumber(obj.amount);
  const monthlySalary = asFiniteNumber(obj.monthlySalary);
  const actualCash = asFiniteNumber(obj.actual_cash);
  const expectedCash = asFiniteNumber(obj.expected_cash);

  if (action === 'price_override' && planPrice !== null) {
    amountText =
      standardPrice !== null && Math.abs(standardPrice - planPrice) > 0.001
        ? lang === 'ar'
          ? `${formatAuditCurrency(planPrice, lang)} بدل ${formatAuditCurrency(standardPrice, lang)}`
          : `${formatAuditCurrency(planPrice, lang)} au lieu de ${formatAuditCurrency(standardPrice, lang)}`
        : formatAuditCurrency(planPrice, lang);
  } else if (amount !== null) {
    amountText = formatAuditCurrency(amount, lang);
  } else if (monthlySalary !== null) {
    amountText = formatAuditCurrency(monthlySalary, lang);
  } else if (actualCash !== null) {
    amountText = formatAuditCurrency(actualCash, lang);
  } else if (expectedCash !== null) {
    amountText = formatAuditCurrency(expectedCash, lang);
  } else if (planPrice !== null) {
    amountText = formatAuditCurrency(planPrice, lang);
  }

  const rawReason = asNonEmptyString(obj.reason);
  const rawNote = asNonEmptyString(obj.note);
  const noteCandidate = rawReason || rawNote;
  const noteText =
    noteCandidate && noteCandidate !== target ? noteCandidate.slice(0, 90) : null;

  return { target, amountText, noteText };
}

export function formatRawAuditJson(raw: string | null): string {
  if (!raw) return '';
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export function hasRawAuditDetails(entry: AuditLogEntry): boolean {
  return Boolean(entry.summaryJson || entry.entityType || entry.entityId || entry.ipOrUa);
}
