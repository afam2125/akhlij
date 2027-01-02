import type {
  AuditLogEntry,
  BackupPayload,
  CashCloseout,
  CheckIn,
  DemoCounts,
  Expense,
  ExpenseCategory,
  Language,
  Member,
  MemberPaymentStatus,
  MemberWithSummary,
  Payment,
  PaymentMethod,
  PaymentType,
  PlanDuration,
  SportPlan,
  StaffMember,
  UserRole,
} from '@/types/gym';
import {
  DOUBLE_CHECKIN_COOLDOWN_MS,
  formatLocalDate,
  getSportDisplayName,
  todayISO,
} from './business-logic';

export const SYNC_ENDPOINT = '/api/sync';
const LANG_STORAGE_KEY = 'akhlij_lang';

export const DEFAULT_SPORTS_PLANS: SportPlan[] = [
  {
    id: 1,
    nameAr: 'كمال الأجسام - كبار',
    nameFr: 'Musculation - Adultes',
    category: 'adults',
    dayPassPriceMAD: 20,
    monthlyPriceMAD: 150,
    quarterlyPriceMAD: 400,
    semiannualPriceMAD: 750,
    annualPriceMAD: 1400,
    colorBadge: 'emerald',
    isActive: true,
  },
  {
    id: 2,
    nameAr: 'فنون القتال - كبار',
    nameFr: 'Arts Martiaux - Adultes',
    category: 'adults',
    dayPassPriceMAD: 25,
    monthlyPriceMAD: 160,
    quarterlyPriceMAD: 430,
    semiannualPriceMAD: 800,
    annualPriceMAD: 1500,
    colorBadge: 'indigo',
    isActive: true,
  },
  {
    id: 3,
    nameAr: 'فنون القتال - صغار',
    nameFr: 'Arts Martiaux - Enfants',
    category: 'kids',
    dayPassPriceMAD: 15,
    monthlyPriceMAD: 100,
    quarterlyPriceMAD: 270,
    semiannualPriceMAD: 500,
    annualPriceMAD: 950,
    colorBadge: 'amber',
    isActive: true,
  },
  {
    id: 4,
    nameAr: 'اشتراك شامل: كمال الأجسام + فنون القتال',
    nameFr: 'Accès Complet : Musculation + Arts Martiaux',
    category: 'adults',
    dayPassPriceMAD: 35,
    monthlyPriceMAD: 240,
    quarterlyPriceMAD: 650,
    semiannualPriceMAD: 1200,
    annualPriceMAD: 2200,
    colorBadge: 'violet',
    isActive: true,
  },
];

const VALID_EXPENSE_CATEGORIES = new Set<ExpenseCategory>([
  'electricity',
  'water',
  'cleaning',
  'equipment',
  'other',
]);

const VALID_DURATIONS = new Set<PlanDuration>([
  'day_pass',
  'monthly',
  'quarterly',
  'semiannual',
  'annual',
]);

const VALID_METHODS = new Set<PaymentMethod>(['cash', 'transfer', 'association_fee']);
const VALID_PAYMENT_TYPES = new Set<PaymentType>(['FULL', 'PARTIAL', 'BALANCE_SETTLEMENT']);
const VALID_PAYMENT_STATUSES = new Set<MemberPaymentStatus>(['PAID', 'PARTIAL', 'UNPAID']);

function asNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function asStr(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

function toLocalOccurredAt(iso: string, fallbackDay?: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    const day =
      fallbackDay && /^\d{4}-\d{2}-\d{2}$/.test(fallbackDay)
        ? fallbackDay
        : formatLocalDate(new Date());
    return `${day}T00:00:00`;
  }
  const day = formatLocalDate(d);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${day}T${hh}:${mm}:${ss}`;
}

function isoToLocalDay(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10) || todayISO();
  return formatLocalDate(d);
}

/** Deterministic positive integer from a string ID so React keys and member/payment links stay stable. */
function numericIdFromCloudId(cloudId: string, prefix: string, fallbackIndex: number): number {
  const match = new RegExp(`^${prefix}(\\d+)$`).exec(cloudId);
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isSafeInteger(parsed) && parsed > 0) return parsed;
  }
  let hash = 0;
  for (let i = 0; i < cloudId.length; i++) {
    hash = (hash * 31 + cloudId.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) || fallbackIndex + 1;
}

const ACCESS_KEY_STORAGE_KEY = 'akhlij_access_key';
const ROLE_CACHE_KEY = 'akhlij_cached_role';
const STATE_CACHE_KEY = 'akhlij_cached_state_v1';

export const READ_TIMEOUT_MS = 2800;
export const WRITE_TIMEOUT_MS = 8000;

export function getSavedAccessKey(): string {
  try {
    return (window.localStorage.getItem(ACCESS_KEY_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function getCachedRole(): UserRole | null {
  try {
    const val = window.localStorage.getItem(ROLE_CACHE_KEY);
    return val === 'owner' || val === 'gerant' ? val : null;
  } catch {
    return null;
  }
}

export function saveCachedRole(role: UserRole): void {
  try {
    window.localStorage.setItem(ROLE_CACHE_KEY, role);
  } catch {
    // ignore storage quota errors
  }
}

export function getCachedGymState(): D1GymState | null {
  try {
    const raw = window.localStorage.getItem(STATE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<D1GymState>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      sportsPlans:
        Array.isArray(parsed.sportsPlans) && parsed.sportsPlans.length > 0
          ? parsed.sportsPlans
          : DEFAULT_SPORTS_PLANS,
      members: Array.isArray(parsed.members) ? parsed.members : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      checkins: Array.isArray(parsed.checkins) ? parsed.checkins : [],
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
      cashCloseouts: Array.isArray(parsed.cashCloseouts) ? parsed.cashCloseouts : [],
      openingFloatMAD:
        typeof parsed.openingFloatMAD === 'number' && Number.isFinite(parsed.openingFloatMAD)
          ? Math.max(0, parsed.openingFloatMAD)
          : 0,
      demoCounts: parsed.demoCounts ?? {
        members: 0,
        payments: 0,
        expenses: 0,
        checkins: 0,
        closeouts: 0,
        total: 0,
      },
      loadedAt: typeof parsed.loadedAt === 'string' ? parsed.loadedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveCachedGymState(state: D1GymState): void {
  try {
    // Strip heavy base64 avatars before caching to avoid blowing localStorage quota
    const compact: D1GymState = {
      ...state,
      members: state.members.map((m) =>
        m.photoBase64 ? { ...m, photoBase64: undefined } : m
      ),
    };
    window.localStorage.setItem(STATE_CACHE_KEY, JSON.stringify(compact));
  } catch {
    // ignore storage quota errors on mobile browsers
  }
}

export function clearCachedGymState(): void {
  try {
    window.localStorage.removeItem(ROLE_CACHE_KEY);
    window.localStorage.removeItem(STATE_CACHE_KEY);
  } catch {
    // ignore
  }
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit | undefined,
  timeoutMs: number
): Promise<Response> {
  if (typeof AbortController === 'undefined') {
    return fetch(url, options);
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const externalSignal = options?.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      window.clearTimeout(timer);
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Connexion lente (délai dépassé)');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export function saveAccessKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (trimmed) {
      window.localStorage.setItem(ACCESS_KEY_STORAGE_KEY, trimmed);
    } else {
      window.localStorage.removeItem(ACCESS_KEY_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function clearAccessKey(): void {
  try {
    window.localStorage.removeItem(ACCESS_KEY_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export class D1UnauthorizedError extends Error {
  constructor(message = 'Unauthorized') {
    super(message);
    this.name = 'D1UnauthorizedError';
  }
}

export class ApiError extends Error {
  status: number;
  availableBalance?: number;

  constructor(message: string, status: number, availableBalance?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.availableBalance = availableBalance;
  }
}

export function getSavedLanguage(): Language {
  try {
    return window.localStorage.getItem(LANG_STORAGE_KEY) === 'fr' ? 'fr' : 'ar';
  } catch {
    return 'ar';
  }
}

export function saveLanguage(lang: Language): void {
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // ignore storage errors
  }
}

export interface D1GymState {
  sportsPlans: SportPlan[];
  members: Member[];
  payments: Payment[];
  checkins: CheckIn[];
  expenses: Expense[];
  cashCloseouts: CashCloseout[];
  openingFloatMAD: number;
  demoCounts: DemoCounts;
  loadedAt: string;
}

async function apiRequest<T = Record<string, unknown>>(
  url: string,
  options?: RequestInit
): Promise<T> {
  const accessKey = getSavedAccessKey();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options?.body ? { 'Content-Type': 'application/json' } : {}),
    ...(accessKey ? { 'x-access-key': accessKey } : {}),
  };

  const method = (options?.method || 'GET').toUpperCase();
  const timeoutMs = method === 'GET' || method === 'HEAD' ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS;
  const res = await fetchWithTimeout(
    url,
    {
      ...options,
      headers: {
        ...headers,
        ...(options?.headers as Record<string, string> | undefined),
      },
    },
    timeoutMs
  );

  const rawText = await res.text();
  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : null;
  } catch {
    parsed = null;
  }

  if (res.status === 401) {
    const errMsg =
      (parsed && typeof parsed.error === 'string' && parsed.error) || 'Unauthorized';
    throw new D1UnauthorizedError(errMsg);
  }

  if (!res.ok || !parsed) {
    const errMsg =
      (parsed && typeof parsed.error === 'string' && parsed.error) ||
      `HTTP ${res.status}${rawText ? `: ${rawText.slice(0, 120)}` : ''}`;
    const rawAvail =
      parsed && typeof parsed.availableBalance !== 'undefined'
        ? Number(parsed.availableBalance)
        : NaN;
    const availableBalance = Number.isFinite(rawAvail) ? rawAvail : undefined;
    throw new ApiError(errMsg, res.status, availableBalance);
  }

  return parsed as T;
}

/** Validate access key against `/api/me` and return the role (`owner` or `gerant`). */
export async function fetchCurrentUser(keyOverride?: string): Promise<{
  role: 'owner' | 'gerant';
}> {
  const accessKey = keyOverride !== undefined ? keyOverride.trim() : getSavedAccessKey();
  const res = await fetchWithTimeout(
    '/api/me',
    {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        ...(accessKey ? { 'x-access-key': accessKey } : {}),
      },
    },
    READ_TIMEOUT_MS
  );

  if (res.status === 401) {
    throw new D1UnauthorizedError('Invalid or missing access key');
  }
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  const data = (await res.json()) as { role?: unknown };
  const role: 'owner' | 'gerant' = data.role === 'owner' ? 'owner' : 'gerant';
  saveCachedRole(role);
  return { role };
}

/** Fetch live gym state from server (`GET /api/sync`). */
export async function fetchAllFromD1(): Promise<D1GymState> {
  const data = await apiRequest<Record<string, unknown>>(SYNC_ENDPOINT, {
    method: 'GET',
    cache: 'no-store',
  });

  const rawCloseouts = Array.isArray(data.closeouts) ? data.closeouts : [];
  const rawTransactions = Array.isArray(data.transactions) ? data.transactions : [];
  const rawPlans = Array.isArray(data.sportsPlans) ? (data.sportsPlans as SportPlan[]) : [];
  const rawMembersInput = Array.isArray(data.members) ? data.members : [];
  const rawMembers: Member[] = rawMembersInput
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((m) => {
      const base = m as unknown as Member;
      const planPriceRaw =
        m.planPrice !== undefined ? m.planPrice : m.plan_price !== undefined ? m.plan_price : undefined;
      const amountPaidRaw =
        m.amountPaid !== undefined ? m.amountPaid : m.amount_paid !== undefined ? m.amount_paid : undefined;
      const balanceDueRaw =
        m.balanceDue !== undefined ? m.balanceDue : m.balance_due !== undefined ? m.balance_due : undefined;
      const statusRaw = asStr(m.paymentStatus ?? m.payment_status).toUpperCase();
      const rawIns = m.insurancePaidUntil ?? m.insurance_paid_until;
      const insurancePaidUntil =
        typeof rawIns === "string" && rawIns.trim() ? rawIns.trim().slice(0, 10) : null;
      return {
        ...base,
        planPrice: planPriceRaw !== undefined ? asNum(planPriceRaw, 0) : undefined,
        amountPaid: amountPaidRaw !== undefined ? asNum(amountPaidRaw, 0) : undefined,
        balanceDue: balanceDueRaw !== undefined ? asNum(balanceDueRaw, 0) : undefined,
        paymentStatus: VALID_PAYMENT_STATUSES.has(statusRaw as MemberPaymentStatus)
          ? (statusRaw as MemberPaymentStatus)
          : undefined,
        insurancePaidUntil,
      };
    });
  const rawCheckins = Array.isArray(data.checkins) ? (data.checkins as CheckIn[]) : [];
  const paymentMetaMap =
    data.paymentMeta && typeof data.paymentMeta === 'object'
      ? (data.paymentMeta as Record<string, Record<string, unknown>>)
      : {};

  const sportsPlans: SportPlan[] = rawPlans.length > 0 ? rawPlans : DEFAULT_SPORTS_PLANS;

  const cashCloseouts: CashCloseout[] = rawCloseouts
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const cloudId = asStr(item.id, `closeout-${idx + 1}`);
      const opening = asNum(item.opening_float);
      const cashPay = asNum(item.cash_payments);
      const exp = asNum(item.expenses);
      const expected = asNum(item.expected_cash, opening + cashPay - exp);
      const real = asNum(item.actual_cash);
      const closedAt = asStr(item.updated_at ?? item.date, new Date().toISOString());
      const isDemo = item.is_demo === 1 || item.is_demo === true || item.isDemo === true;
      const demoBatch =
        typeof item.demo_batch === 'string'
          ? item.demo_batch
          : typeof item.demoBatch === 'string'
            ? item.demoBatch
            : null;
      const voidedAt = typeof item.voided_at === 'string' ? item.voided_at : null;
      const voidedByRole: UserRole | null =
        item.voided_by_role === 'owner' || item.voided_by_role === 'gerant'
          ? item.voided_by_role
          : null;
      const voidReason = typeof item.void_reason === 'string' ? item.void_reason : null;
      return {
        id: numericIdFromCloudId(cloudId, 'closeout-', idx),
        cloudId,
        date: asStr(item.date, isoToLocalDay(closedAt)),
        openingFloatMAD: opening,
        cashPaymentsMAD: cashPay,
        expensesMAD: exp,
        expectedCashMAD: expected,
        realCashMAD: real,
        varianceMAD: asNum(item.variance, real - expected),
        note: asStr(item.notes) || undefined,
        closedAt,
        isDemo,
        demoBatch,
        voidedAt,
        voidedByRole,
        voidReason,
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.closedAt.localeCompare(a.closedAt));

  const payments: Payment[] = [];
  const expenses: Expense[] = [];

  const planIdByName = new Map<string, number>();
  for (const sp of sportsPlans) {
    if (typeof sp.id === 'number') {
      planIdByName.set(sp.nameAr.trim().toLowerCase(), sp.id);
      planIdByName.set(sp.nameFr.trim().toLowerCase(), sp.id);
    }
  }

  rawTransactions.forEach((rawItem, idx) => {
    if (!rawItem || typeof rawItem !== 'object') return;
    const item = rawItem as Record<string, unknown>;
    const cloudId = asStr(item.id, `tx-${idx + 1}`);
    const type = asStr(item.type).toLowerCase();
    const occurredAt = asStr(item.occurred_at, new Date().toISOString());
    const localDay = isoToLocalDay(occurredAt);
    const amount = Math.abs(asNum(item.amount));
    const isDemo = item.is_demo === 1 || item.is_demo === true || item.isDemo === true;
    const demoBatch =
      typeof item.demo_batch === 'string'
        ? item.demo_batch
        : typeof item.demoBatch === 'string'
          ? item.demoBatch
          : null;
    const voidedAt = typeof item.voided_at === 'string' ? item.voided_at : null;
    const voidedByRole: UserRole | null =
      item.voided_by_role === 'owner' || item.voided_by_role === 'gerant'
        ? item.voided_by_role
        : null;
    const voidReason = typeof item.void_reason === 'string' ? item.void_reason : null;

    if (type === 'expense') {
      const rawCat = asStr(item.category, 'other');
      expenses.push({
        id: numericIdFromCloudId(cloudId, 'expense-', idx),
        cloudId,
        date: localDay,
        category: VALID_EXPENSE_CATEGORIES.has(rawCat as ExpenseCategory)
          ? (rawCat as ExpenseCategory)
          : 'other',
        amountMAD: amount,
        note: asStr(item.label) || undefined,
        spentAt: occurredAt,
        staffId:
          item.staff_id !== null && item.staff_id !== undefined && item.staff_id !== ""
            ? (typeof item.staff_id === "number" ? item.staff_id : String(item.staff_id))
            : item.staffId !== null && item.staffId !== undefined && item.staffId !== ""
              ? (typeof item.staffId === "number" ? item.staffId : String(item.staffId))
              : null,
        isDemo,
        demoBatch,
        voidedAt,
        voidedByRole,
        voidReason,
      });
    } else {
      const meta = paymentMetaMap[cloudId];
      const rawMethod = asStr(item.payment_method, 'cash');
      const rawDuration = meta && asStr(meta.planDuration);
      const catName = asStr(item.category).trim().toLowerCase();
      const rawPaymentType = asStr(item.payment_type ?? (meta && meta.paymentType), 'FULL').toUpperCase();
      const paymentType: PaymentType = VALID_PAYMENT_TYPES.has(rawPaymentType as PaymentType)
        ? (rawPaymentType as PaymentType)
        : 'FULL';
      const subscriptionId = meta && asStr(meta.subscriptionId) ? asStr(meta.subscriptionId) : undefined;
      const planPriceMAD =
        meta && meta.planPriceMAD !== undefined && Number.isFinite(Number(meta.planPriceMAD))
          ? Number(meta.planPriceMAD)
          : undefined;
      const standardPlanPriceMAD =
        meta &&
        meta.standardPlanPriceMAD !== undefined &&
        Number.isFinite(Number(meta.standardPlanPriceMAD))
          ? Number(meta.standardPlanPriceMAD)
          : undefined;
      const priceOverrideReason =
        meta && asStr(meta.priceOverrideReason) ? asStr(meta.priceOverrideReason) : undefined;
      const isInsurance = Boolean(
        (meta && (meta.isInsurance === true || meta.kind === 'insurance')) ||
        catName === 'assurance annuelle' ||
        catName === 'التأمين السنوي'
      );

      payments.push({
        id: numericIdFromCloudId(cloudId, 'payment-', idx),
        cloudId,
        memberId: meta ? asNum(meta.memberId, 0) : 0,
        sportPlanId: meta
          ? asNum(meta.sportPlanId, planIdByName.get(catName) ?? 0)
          : (planIdByName.get(catName) ?? 0),
        planDuration: VALID_DURATIONS.has(rawDuration as PlanDuration)
          ? (rawDuration as PlanDuration)
          : 'monthly',
        amountMAD: amount,
        paymentMethod: VALID_METHODS.has(rawMethod as PaymentMethod)
          ? (rawMethod as PaymentMethod)
          : 'cash',
        startDate: (meta && asStr(meta.startDate)) || localDay,
        endDate: (meta && asStr(meta.endDate)) || localDay,
        paidAt: occurredAt,
        notes: (meta && asStr(meta.notes)) || asStr(item.label) || undefined,
        paymentType,
        subscriptionId,
        planPriceMAD,
        standardPlanPriceMAD,
        priceOverrideReason,
        isInsurance,
        isDemo,
        demoBatch,
        voidedAt,
        voidedByRole,
        voidReason,
      });
    }
  });

  payments.sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  expenses.sort((a, b) => b.spentAt.localeCompare(a.spentAt));

  const rawDemoCounts =
    data.demoCounts && typeof data.demoCounts === 'object'
      ? (data.demoCounts as Record<string, unknown>)
      : null;
  const computedDemoCounts: DemoCounts = rawDemoCounts
    ? {
        members: asNum(rawDemoCounts.members),
        payments: asNum(rawDemoCounts.payments),
        expenses: asNum(rawDemoCounts.expenses),
        checkins: asNum(rawDemoCounts.checkins),
        closeouts: asNum(rawDemoCounts.closeouts),
        total: asNum(rawDemoCounts.total),
      }
    : {
        members: rawMembers.filter((m) => m.isDemo).length,
        payments: payments.filter((p) => p.isDemo).length,
        expenses: expenses.filter((e) => e.isDemo).length,
        checkins: rawCheckins.filter((c) => c.isDemo).length,
        closeouts: cashCloseouts.filter((c) => c.isDemo).length,
        total:
          rawMembers.filter((m) => m.isDemo).length +
          payments.filter((p) => p.isDemo).length +
          expenses.filter((e) => e.isDemo).length +
          rawCheckins.filter((c) => c.isDemo).length +
          cashCloseouts.filter((c) => c.isDemo).length,
      };

  const snapshot: D1GymState = {
    sportsPlans,
    members: rawMembers,
    payments,
    checkins: rawCheckins,
    expenses,
    cashCloseouts,
    openingFloatMAD: Math.max(0, asNum(data.openingFloatMAD, 0)),
    demoCounts: computedDemoCounts,
    loadedAt: new Date().toISOString(),
  };
  saveCachedGymState(snapshot);
  return snapshot;
}

export async function saveCloseoutToD1(closeout: CashCloseout): Promise<CashCloseout & { id: number }> {
  const idNum = closeout.id ?? Date.now();
  const cloudId = closeout.cloudId || `closeout-${idNum}`;
  const day =
    closeout.date && /^\d{4}-\d{2}-\d{2}$/.test(closeout.date)
      ? closeout.date
      : isoToLocalDay(closeout.closedAt);

  await apiRequest(SYNC_ENDPOINT, {
    method: 'POST',
    body: JSON.stringify({
      kind: 'closeout',
      record: {
        id: cloudId,
        date: day,
        opening_float: Number(closeout.openingFloatMAD || 0),
        cash_payments: Number(closeout.cashPaymentsMAD || 0),
        expenses: Number(closeout.expensesMAD || 0),
        expected_cash: Number(closeout.expectedCashMAD || 0),
        actual_cash: Number(closeout.realCashMAD || 0),
        variance: Number(closeout.varianceMAD || 0),
        notes: closeout.note?.trim() || '',
        is_demo: closeout.isDemo ? 1 : 0,
        demo_batch: closeout.isDemo ? closeout.demoBatch || 'manual' : null,
      },
    }),
  });

  return { ...closeout, id: idNum, cloudId, date: day };
}

export async function deleteCloseoutFromD1(cloudIdOrId: string | number): Promise<void> {
  const id = typeof cloudIdOrId === 'string' ? cloudIdOrId : `closeout-${cloudIdOrId}`;
  await apiRequest(
    `${SYNC_ENDPOINT}?id=${encodeURIComponent(id)}&kind=closeout`,
    { method: 'DELETE' }
  );
}

export async function saveExpenseToD1(expense: Expense): Promise<Expense & { id: number }> {
  const idNum = expense.id ?? Date.now();
  const cloudId = expense.cloudId || `expense-${idNum}`;

  await apiRequest(SYNC_ENDPOINT, {
    method: 'POST',
    body: JSON.stringify({
      kind: 'transaction',
      record: {
        id: cloudId,
        type: 'expense',
        category: expense.category,
        amount: Number(expense.amountMAD || 0),
        payment_method: 'cash',
        label: expense.note?.trim() || expense.category,
        occurred_at: toLocalOccurredAt(expense.spentAt, expense.date),
        staff_id:
          expense.staffId !== null && expense.staffId !== undefined && String(expense.staffId).trim() !== ""
            ? expense.staffId
            : null,
        is_demo: expense.isDemo ? 1 : 0,
        demo_batch: expense.isDemo ? expense.demoBatch || 'manual' : null,
      },
    }),
  });

  return { ...expense, id: idNum, cloudId };
}

export async function deleteExpenseFromD1(cloudIdOrId: string | number): Promise<void> {
  const id = typeof cloudIdOrId === 'string' ? cloudIdOrId : `expense-${cloudIdOrId}`;
  await apiRequest(
    `${SYNC_ENDPOINT}?id=${encodeURIComponent(id)}&kind=transaction`,
    { method: 'DELETE' }
  );
}

export async function savePaymentToD1(
  payment: Payment,
  member: Member | null | undefined,
  sportPlan: SportPlan | null | undefined,
  lang: Language
): Promise<Payment & { id: number }> {
  const idNum = payment.id ?? Date.now();
  const cloudId = payment.cloudId || `payment-${idNum}`;
  const label = member
    ? payment.notes?.trim()
      ? `${member.fullName} (${member.memberCode}) — ${payment.notes.trim()}`
      : `${member.fullName} (${member.memberCode})`
    : payment.notes?.trim() || `#${payment.memberId}`;

  const amountVal = Number(payment.amountMAD || 0);
  const planPriceVal =
    payment.planPriceMAD !== undefined && Number.isFinite(Number(payment.planPriceMAD))
      ? Number(payment.planPriceMAD)
      : amountVal;
  const stdPlanPriceVal =
    payment.standardPlanPriceMAD !== undefined &&
    Number.isFinite(Number(payment.standardPlanPriceMAD))
      ? Number(payment.standardPlanPriceMAD)
      : planPriceVal;
  const paymentType: PaymentType =
    payment.paymentType || (amountVal < planPriceVal ? 'PARTIAL' : 'FULL');
  const subscriptionId = payment.subscriptionId || `sub-${cloudId}`;

  const res = await apiRequest<{
    ok: boolean;
    record?: Record<string, unknown>;
  }>(SYNC_ENDPOINT, {
    method: 'POST',
    body: JSON.stringify({
      kind: 'transaction',
      record: {
        id: cloudId,
        type: 'payment',
        payment_type: paymentType,
        category: sportPlan ? getSportDisplayName(sportPlan, lang) : '',
        amount: amountVal,
        payment_method: payment.paymentMethod || 'cash',
        label,
        occurred_at: toLocalOccurredAt(payment.paidAt),
        is_demo: payment.isDemo ? 1 : 0,
        demo_batch: payment.isDemo ? payment.demoBatch || 'manual' : null,
        subscriptionId,
        planPriceMAD: planPriceVal,
        standardPlanPriceMAD: stdPlanPriceVal,
        priceOverrideReason: payment.priceOverrideReason?.trim() || '',
        meta: {
          memberId: payment.memberId,
          sportPlanId: payment.sportPlanId,
          planDuration: payment.planDuration,
          startDate: payment.startDate,
          endDate: payment.endDate,
          notes: payment.notes?.trim() || '',
          paymentType,
          subscriptionId,
          planPriceMAD: planPriceVal,
          standardPlanPriceMAD: stdPlanPriceVal,
          priceOverrideReason: payment.priceOverrideReason?.trim() || '',
        },
      },
    }),
  });

  const serverType =
    res.record && typeof res.record.payment_type === 'string'
      ? (res.record.payment_type as PaymentType)
      : paymentType;

  return {
    ...payment,
    id: idNum,
    cloudId,
    paymentType: VALID_PAYMENT_TYPES.has(serverType) ? serverType : paymentType,
    subscriptionId,
    planPriceMAD: planPriceVal,
    standardPlanPriceMAD: stdPlanPriceVal,
  };
}

/** Record an annual insurance payment via /api/insurance (allowed for Owner & Gérant). */
export async function recordInsurancePaymentInD1(params: {
  memberId: number;
  amountMAD: number;
  paymentDate: string;
  note?: string;
  isDemo?: boolean;
}): Promise<{ payment: Payment & { id: number }; insurancePaidUntil: string }> {
  const data = await apiRequest<{
    ok: boolean;
    insurancePaidUntil: string;
    payment: Payment & { id: number };
  }>("/api/insurance", {
    method: "POST",
    body: JSON.stringify({
      memberId: params.memberId,
      amountMAD: Number(params.amountMAD) || 0,
      paymentDate: params.paymentDate,
      note: params.note?.trim() || "",
      isDemo: Boolean(params.isDemo),
    }),
  });
  return {
    payment: data.payment,
    insurancePaidUntil: data.insurancePaidUntil,
  };
}

/** Save a partial or full installment settlement against an active subscription's remaining balance. */
export async function saveBalanceSettlementToD1(params: {
  member: MemberWithSummary;
  sportPlan: SportPlan | null | undefined;
  amountMAD: number;
  paymentMethod: PaymentMethod;
  notes?: string;
  isDemo?: boolean;
  lang: Language;
}): Promise<Payment & { id: number }> {
  const { member, sportPlan, amountMAD, paymentMethod, notes, isDemo, lang } = params;
  const latest = member.latestPayment;
  const idNum = Date.now();
  const cloudId = `payment-${idNum}`;
  const paidAt = new Date().toISOString();
  const subscriptionId =
    member.activeSubscriptionId ||
    (latest?.subscriptionId
      ? latest.subscriptionId
      : latest?.cloudId
        ? `sub-${latest.cloudId}`
        : `sub-payment-${latest?.id ?? member.id}`);
  const startDate = latest?.startDate || todayISO();
  const endDate = latest?.endDate || todayISO();
  const sportPlanId = latest?.sportPlanId ?? member.sportPlanId;
  const planDuration: PlanDuration = latest?.planDuration ?? 'monthly';
  const effectiveDemo = isDemo !== undefined ? isDemo : Boolean(member.isDemo);

  const payment: Payment = {
    id: idNum,
    cloudId,
    memberId: member.id,
    sportPlanId,
    planDuration,
    amountMAD: Number(amountMAD || 0),
    paymentMethod,
    startDate,
    endDate,
    paidAt,
    notes: notes?.trim() || (lang === 'ar' ? 'تسوية الرصيد' : 'Règlement du solde'),
    paymentType: 'BALANCE_SETTLEMENT',
    subscriptionId,
    planPriceMAD: member.activePlanPriceMAD,
    standardPlanPriceMAD: latest?.standardPlanPriceMAD ?? member.activePlanPriceMAD,
    isDemo: effectiveDemo,
    demoBatch: effectiveDemo ? member.demoBatch || 'manual' : null,
  };

  return savePaymentToD1(payment, member, sportPlan, lang);
}

export async function deletePaymentFromD1(cloudIdOrId: string | number): Promise<void> {
  const id = typeof cloudIdOrId === 'string' ? cloudIdOrId : `payment-${cloudIdOrId}`;
  await apiRequest(
    `${SYNC_ENDPOINT}?id=${encodeURIComponent(id)}&kind=transaction`,
    { method: 'DELETE' }
  );
}

export async function saveMemberToD1(member: Member): Promise<Member & { id: number }> {
  const idNum = member.id ?? Date.now();
  const record: Member & { id: number } = {
    ...member,
    id: idNum,
    insurancePaidUntil: member.insurancePaidUntil?.trim() ? member.insurancePaidUntil.trim().slice(0, 10) : null,
  };
  await apiRequest(SYNC_ENDPOINT, {
    method: 'POST',
    body: JSON.stringify({ kind: 'member', record }),
  });
  return record;
}

export async function deleteMemberFromD1(memberId: number): Promise<void> {
  await apiRequest(
    `${SYNC_ENDPOINT}?id=${encodeURIComponent(String(memberId))}&kind=member`,
    { method: 'DELETE' }
  );
}

export async function saveCheckInWithGuardToD1(
  member: Member & { id: number },
  existingCheckins: CheckIn[],
  sportName: string,
  wasExpired: boolean
): Promise<{
  ok: boolean;
  reason?: 'duplicate_cooldown';
  minutesSinceLast?: number;
  checkIn?: CheckIn & { id: number };
}> {
  const recent = existingCheckins
    .filter((c) => c.memberId === member.id)
    .sort((a, b) => b.checkedInAt.localeCompare(a.checkedInAt));

  const last = recent[0];
  if (last) {
    const elapsedMs = Date.now() - new Date(last.checkedInAt).getTime();
    if (elapsedMs >= 0 && elapsedMs < DOUBLE_CHECKIN_COOLDOWN_MS) {
      return {
        ok: false,
        reason: 'duplicate_cooldown',
        minutesSinceLast: Math.max(1, Math.floor(elapsedMs / 60000)),
      };
    }
  }

  const idNum = Date.now();
  const isDemo = Boolean(member.isDemo);
  const record: CheckIn & { id: number } = {
    id: idNum,
    memberId: member.id,
    memberCode: member.memberCode,
    fullName: member.fullName,
    sportName,
    ageGroup: member.ageGroup,
    checkedInAt: new Date().toISOString(),
    wasExpired,
    isDemo,
    demoBatch: isDemo ? member.demoBatch || 'manual' : null,
  };

  await apiRequest(SYNC_ENDPOINT, {
    method: 'POST',
    body: JSON.stringify({ kind: 'checkin', record }),
  });

  return { ok: true, checkIn: record };
}

export async function saveSportPlanToD1(plan: SportPlan): Promise<SportPlan & { id: number }> {
  const idNum = plan.id ?? Date.now();
  const record: SportPlan & { id: number } = { ...plan, id: idNum };
  await apiRequest(SYNC_ENDPOINT, {
    method: 'POST',
    body: JSON.stringify({ kind: 'sport_plan', record }),
  });
  return record;
}

export async function deleteSportPlanFromD1(planId: number): Promise<void> {
  await apiRequest(
    `${SYNC_ENDPOINT}?id=${encodeURIComponent(String(planId))}&kind=sport_plan`,
    { method: 'DELETE' }
  );
}

export async function saveOpeningFloatToD1(amount: number): Promise<void> {
  const safeVal = Math.max(0, Number(amount) || 0);
  await apiRequest(SYNC_ENDPOINT, {
    method: 'POST',
    body: JSON.stringify({
      kind: 'setting',
      key: 'openingFloatMAD',
      value: safeVal,
    }),
  });
}

export function buildBackupPayloadFromState(state: {
  sportsPlans: SportPlan[];
  members: Member[];
  payments: Payment[];
  checkins: CheckIn[];
  expenses: Expense[];
  cashCloseouts: CashCloseout[];
  openingFloatMAD: number;
}): BackupPayload {
  return {
    app: 'salle-de-sport-akhlij',
    version: 3,
    exportedAt: new Date().toISOString(),
    data: {
      sportsPlans: state.sportsPlans,
      members: state.members,
      payments: state.payments,
      checkins: state.checkins,
      expenses: state.expenses,
      cashCloseouts: state.cashCloseouts,
      openingFloatMAD: state.openingFloatMAD,
    },
  };
}

export interface BackupValidationResult {
  valid: boolean;
  error?: string;
  payload?: BackupPayload;
  summary?: {
    sportsPlans: number;
    members: number;
    payments: number;
    checkins: number;
    expenses: number;
    cashCloseouts: number;
    exportedAt: string;
  };
}

/** Strictly validate an imported JSON backup file (supports v3, v2, and legacy v1). */
export function validateBackupJson(rawText: string): BackupValidationResult {
  try {
    const parsed = JSON.parse(rawText) as {
      exportedAt?: string;
      data?: {
        sportsPlans?: SportPlan[];
        members?: Array<Record<string, unknown>>;
        payments?: Array<Record<string, unknown>>;
        checkins?: Array<Record<string, unknown>>;
        expenses?: Array<Record<string, unknown>>;
        cashCloseouts?: Array<Record<string, unknown>>;
        openingFloatMAD?: number;
      };
    };
    const data = parsed?.data;
    if (
      !data ||
      !Array.isArray(data.members) ||
      !Array.isArray(data.payments) ||
      !Array.isArray(data.checkins)
    ) {
      return { valid: false, error: 'Missing required tables (members, payments, checkins)' };
    }

    const plans: SportPlan[] =
      Array.isArray(data.sportsPlans) && data.sportsPlans.length > 0
        ? data.sportsPlans
        : DEFAULT_SPORTS_PLANS;

    const fallbackPlanId = plans[0]?.id ?? 1;

    const normalizedMembers: Member[] = data.members.map((raw) => {
      if (!raw || typeof raw.memberCode !== 'string' || typeof raw.fullName !== 'string') {
        throw new Error('Malformed member record');
      }
      return {
        id: typeof raw.id === 'number' ? raw.id : undefined,
        memberCode: raw.memberCode,
        fullName: raw.fullName,
        phone: typeof raw.phone === 'string' ? raw.phone : '',
        ageGroup: raw.ageGroup === 'kids' ? 'kids' : 'adults',
        sportPlanId: typeof raw.sportPlanId === 'number' ? raw.sportPlanId : fallbackPlanId,
        photoBase64: typeof raw.photoBase64 === 'string' ? raw.photoBase64 : undefined,
        cinOrGuardianNote:
          typeof raw.cinOrGuardianNote === 'string'
            ? raw.cinOrGuardianNote
            : typeof raw.cinOrNotes === 'string'
              ? raw.cinOrNotes
              : undefined,
        status:
          raw.status === 'active' ||
          raw.status === 'expiring' ||
          raw.status === 'expired' ||
          raw.status === 'none'
            ? raw.status
            : 'none',
        createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
      };
    });

    const normalizedPayments: Payment[] = data.payments.map((raw) => {
      const duration = (raw.planDuration ?? raw.planType) as PlanDuration;
      if (
        !raw ||
        typeof raw.memberId !== 'number' ||
        typeof raw.amountMAD !== 'number' ||
        !VALID_DURATIONS.has(duration) ||
        typeof raw.startDate !== 'string' ||
        typeof raw.endDate !== 'string'
      ) {
        throw new Error('Malformed payment record');
      }
      return {
        id: typeof raw.id === 'number' ? raw.id : undefined,
        memberId: raw.memberId,
        sportPlanId: typeof raw.sportPlanId === 'number' ? raw.sportPlanId : fallbackPlanId,
        planDuration: duration,
        amountMAD: raw.amountMAD,
        paymentMethod:
          raw.paymentMethod === 'transfer' || raw.paymentMethod === 'association_fee'
            ? raw.paymentMethod
            : 'cash',
        startDate: raw.startDate,
        endDate: raw.endDate,
        paidAt: typeof raw.paidAt === 'string' ? raw.paidAt : new Date().toISOString(),
        notes: typeof raw.notes === 'string' ? raw.notes : undefined,
      };
    });

    const normalizedCheckins: CheckIn[] = data.checkins.map((raw) => {
      if (!raw || typeof raw.memberId !== 'number' || typeof raw.checkedInAt !== 'string') {
        throw new Error('Malformed check-in record');
      }
      return {
        id: typeof raw.id === 'number' ? raw.id : undefined,
        memberId: raw.memberId,
        memberCode: typeof raw.memberCode === 'string' ? raw.memberCode : '',
        fullName: typeof raw.fullName === 'string' ? raw.fullName : '',
        sportName: typeof raw.sportName === 'string' ? raw.sportName : plans[0].nameAr,
        ageGroup: raw.ageGroup === 'kids' ? 'kids' : 'adults',
        checkedInAt: raw.checkedInAt,
        wasExpired: Boolean(raw.wasExpired),
      };
    });

    const normalizedExpenses: Expense[] = Array.isArray(data.expenses)
      ? data.expenses
          .filter((raw) => raw && typeof raw.amountMAD === 'number')
          .map((raw) => ({
            id: typeof raw.id === 'number' ? raw.id : undefined,
            date: typeof raw.date === 'string' ? raw.date : todayISO(),
            category: VALID_EXPENSE_CATEGORIES.has(raw.category as ExpenseCategory)
              ? (raw.category as ExpenseCategory)
              : 'other',
            amountMAD: Number(raw.amountMAD),
            note: typeof raw.note === 'string' ? raw.note : undefined,
            spentAt: typeof raw.spentAt === 'string' ? raw.spentAt : new Date().toISOString(),
          }))
      : [];

    const normalizedCloseouts: CashCloseout[] = Array.isArray(data.cashCloseouts)
      ? data.cashCloseouts
          .filter((raw) => raw && typeof raw.expectedCashMAD === 'number')
          .map((raw) => ({
            id: typeof raw.id === 'number' ? raw.id : undefined,
            date: typeof raw.date === 'string' ? raw.date : todayISO(),
            openingFloatMAD: Number(raw.openingFloatMAD) || 0,
            cashPaymentsMAD: Number(raw.cashPaymentsMAD) || 0,
            expensesMAD: Number(raw.expensesMAD) || 0,
            expectedCashMAD: Number(raw.expectedCashMAD) || 0,
            realCashMAD: Number(raw.realCashMAD) || 0,
            varianceMAD: Number(raw.varianceMAD) || 0,
            note: typeof raw.note === 'string' ? raw.note : undefined,
            closedAt: typeof raw.closedAt === 'string' ? raw.closedAt : new Date().toISOString(),
          }))
      : [];

    const payload: BackupPayload = {
      app: 'salle-de-sport-akhlij',
      version: 3,
      exportedAt:
        typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
      data: {
        sportsPlans: plans,
        members: normalizedMembers,
        payments: normalizedPayments,
        checkins: normalizedCheckins,
        expenses: normalizedExpenses,
        cashCloseouts: normalizedCloseouts,
        openingFloatMAD:
          typeof data.openingFloatMAD === 'number' && data.openingFloatMAD >= 0
            ? data.openingFloatMAD
            : 0,
      },
    };

    return {
      valid: true,
      payload,
      summary: {
        sportsPlans: plans.length,
        members: normalizedMembers.length,
        payments: normalizedPayments.length,
        checkins: normalizedCheckins.length,
        expenses: normalizedExpenses.length,
        cashCloseouts: normalizedCloseouts.length,
        exportedAt: payload.exportedAt,
      },
    };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'File is not valid JSON',
    };
  }
}

export async function saveCheckInRawToD1(checkIn: CheckIn): Promise<CheckIn & { id: number }> {
  const idNum = checkIn.id ?? Date.now();
  const record: CheckIn & { id: number } = { ...checkIn, id: idNum };
  await apiRequest(SYNC_ENDPOINT, {
    method: 'POST',
    body: JSON.stringify({ kind: 'checkin', record }),
  });
  return record;
}

/** Anti-fraud soft-void for payments, expenses, or closeouts (reason mandatory). */
export async function voidRecordInD1(params: {
  entityType: 'payment' | 'expense' | 'closeout' | 'transaction';
  id: string;
  reason: string;
}): Promise<void> {
  await apiRequest(SYNC_ENDPOINT, {
    method: 'PATCH',
    body: JSON.stringify({
      entityType: params.entityType,
      id: params.id,
      reason: params.reason.trim(),
    }),
  });
}

/** OWNER_KEY-only bulk purge of rows marked is_demo = 1. */
export async function purgeDemoDataInD1(confirmCount: number): Promise<{ deleted: DemoCounts }> {
  return apiRequest<{ ok: boolean; deleted: DemoCounts }>('/api/demo-purge', {
    method: 'POST',
    body: JSON.stringify({ confirmCount }),
  });
}

export interface AuditLogFilters {
  action?: string;
  role?: 'all' | 'owner' | 'gerant';
  isDemo?: 'all' | '0' | '1';
  from?: string;
  to?: string;
  limit?: number;
}

/** OWNER_KEY-only append-only audit log reader. */
export async function fetchAuditLogsFromD1(filters: AuditLogFilters = {}): Promise<AuditLogEntry[]> {
  const qs = new URLSearchParams();
  if (filters.action && filters.action !== 'all') qs.set('action', filters.action);
  if (filters.role && filters.role !== 'all') qs.set('role', filters.role);
  if (filters.isDemo && filters.isDemo !== 'all') qs.set('is_demo', filters.isDemo);
  if (filters.from) qs.set('from', filters.from);
  if (filters.to) qs.set('to', filters.to);
  if (filters.limit) qs.set('limit', String(filters.limit));
  const query = qs.toString();
  const data = await apiRequest<{ ok: boolean; logs: AuditLogEntry[] }>(
    `/api/audit${query ? `?${query}` : ''}`,
    { method: 'GET', cache: 'no-store' }
  );
  return Array.isArray(data.logs) ? data.logs : [];
}

/** List active staff members with their monthly payouts from D1. */
export async function fetchStaffFromD1(
  month?: string,
  options?: { includeInactive?: boolean }
): Promise<{ month: string; staff: StaffMember[] }> {
  const params = new URLSearchParams();
  if (month) params.set("month", month);
  if (options?.includeInactive) params.set("include_inactive", "1");
  const qs = params.toString();
  const data = await apiRequest<{ ok: boolean; month: string; staff: StaffMember[] }>(
    `/api/staff${qs ? `?${qs}` : ""}`,
    { method: "GET", cache: "no-store" }
  );
  return {
    month: data.month || month || todayISO().slice(0, 7),
    staff: Array.isArray(data.staff) ? data.staff : [],
  };
}

/** Add a new active staff member in D1. */
export async function createStaffInD1(payload: {
  name: string;
  role?: string;
  monthlySalary: number;
}): Promise<StaffMember> {
  const data = await apiRequest<{ ok: boolean; staff: StaffMember }>("/api/staff", {
    method: "POST",
    body: JSON.stringify({
      name: payload.name.trim(),
      role: (payload.role || "").trim(),
      monthly_salary: Number(payload.monthlySalary) || 0,
    }),
  });
  return data.staff;
}

/** Update or soft-deactivate a staff member in D1. */
export async function updateStaffInD1(payload: {
  id: number | string;
  name?: string;
  role?: string;
  monthlySalary?: number;
  isActive?: boolean;
}): Promise<StaffMember | null> {
  const body: Record<string, unknown> = { id: payload.id };
  if (payload.name !== undefined) body.name = payload.name.trim();
  if (payload.role !== undefined) body.role = payload.role.trim();
  if (payload.monthlySalary !== undefined) body.monthly_salary = Number(payload.monthlySalary) || 0;
  if (payload.isActive !== undefined) body.is_active = payload.isActive ? 1 : 0;
  const data = await apiRequest<{ ok: boolean; staff?: StaffMember | null }>("/api/staff", {
    method: "PATCH",
    body: JSON.stringify(body),
  });
  return data.staff ?? null;
}

/** Record an export event (JSON / Excel / CSV) in the append-only audit log. */
export async function logExportEventInD1(
  exportType: 'json_export' | 'excel_export' | 'csv_export',
  summary: Record<string, unknown> = {}
): Promise<void> {
  try {
    await apiRequest(SYNC_ENDPOINT, {
      method: 'POST',
      body: JSON.stringify({
        kind: 'export_log',
        exportType,
        summary,
      }),
    });
  } catch {
    // Do not block the user's download if logging fails transiently
  }
}
