import type {
  CashCloseout,
  CloudCloseoutRecord,
  CloudSyncMeta,
  CloudSyncSnapshot,
  CloudTransactionRecord,
  Expense,
  Language,
  Member,
  Payment,
  SportPlan,
} from '@/types/gym';
import { formatLocalDate, getSportDisplayName, parseLocalDate } from './business-logic';
import { SETTING_KEYS, db } from './db';

export const CLOUD_GYM_ID = 'akhlij';
export const CLOUD_GYM_NAME = 'Salle de sport Akhlij';
export const SYNC_ENDPOINT = '/api/sync';
export const LAST_SYNCED_STORAGE_KEY = `akhlij_last_synced_at_${CLOUD_GYM_ID}`;

function readLastSyncedAtFromLocalStorage(): string | null {
  try {
    const val = window.localStorage.getItem(LAST_SYNCED_STORAGE_KEY);
    return val && val.length > 0 ? val : null;
  } catch {
    return null;
  }
}

function writeLastSyncedAtToLocalStorage(iso: string | null): void {
  try {
    if (iso) {
      window.localStorage.setItem(LAST_SYNCED_STORAGE_KEY, iso);
    } else {
      window.localStorage.removeItem(LAST_SYNCED_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}

const DEFAULT_SYNC_META: CloudSyncMeta = {
  gymId: CLOUD_GYM_ID,
  gymRegistered: false,
  lastSyncedAt: null,
  lastSyncedCloseouts: 0,
  lastSyncedTransactions: 0,
  lastError: null,
  lastErrorCode: null,
};

export type CloudGymProbeResult = 'exists' | 'not_found' | 'unavailable';

/**
 * Lightweight startup probe to check whether the gym is already initialized in D1.
 * Returns 'not_found' ONLY when GET /api/sync returns a JSON 404 response.
 */
export async function probeCloudGymStatus(
  gymId: string = CLOUD_GYM_ID,
  timeoutMs = 4000
): Promise<CloudGymProbeResult> {
  if (!navigator.onLine) return 'unavailable';
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const params = new URLSearchParams({ gymId });
    const res = await fetch(`${SYNC_ENDPOINT}?${params.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (res.status === 401 || res.status === 403 || res.status === 200) {
      return 'exists';
    }
    if (res.status === 404) {
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('application/json')) return 'not_found';
    }
    return 'unavailable';
  } catch {
    return 'unavailable';
  } finally {
    window.clearTimeout(timer);
  }
}

export async function getCloudSyncMeta(): Promise<CloudSyncMeta> {
  const entry = await db.settings.get(SETTING_KEYS.CLOUD_SYNC_META);
  const lsLastSyncedAt = readLastSyncedAtFromLocalStorage();
  if (!entry || !entry.value || typeof entry.value !== 'object') {
    return { ...DEFAULT_SYNC_META, lastSyncedAt: lsLastSyncedAt };
  }
  const raw = entry.value as Partial<CloudSyncMeta>;
  const lastSyncedAt =
    typeof raw.lastSyncedAt === 'string' && raw.lastSyncedAt
      ? raw.lastSyncedAt
      : lsLastSyncedAt;
  if (lastSyncedAt && lastSyncedAt !== lsLastSyncedAt) {
    writeLastSyncedAtToLocalStorage(lastSyncedAt);
  }
  return {
    gymId: typeof raw.gymId === 'string' && raw.gymId ? raw.gymId : CLOUD_GYM_ID,
    gymRegistered: Boolean(raw.gymRegistered),
    lastSyncedAt,
    lastSyncedCloseouts:
      typeof raw.lastSyncedCloseouts === 'number' && Number.isFinite(raw.lastSyncedCloseouts)
        ? Math.max(0, raw.lastSyncedCloseouts)
        : 0,
    lastSyncedTransactions:
      typeof raw.lastSyncedTransactions === 'number' && Number.isFinite(raw.lastSyncedTransactions)
        ? Math.max(0, raw.lastSyncedTransactions)
        : 0,
    lastError: typeof raw.lastError === 'string' ? raw.lastError : null,
    lastErrorCode: typeof raw.lastErrorCode === 'string' ? raw.lastErrorCode : null,
  };
}

export async function saveCloudSyncMeta(meta: CloudSyncMeta): Promise<void> {
  await db.settings.put({ key: SETTING_KEYS.CLOUD_SYNC_META, value: meta });
  if (meta.lastSyncedAt) {
    writeLastSyncedAtToLocalStorage(meta.lastSyncedAt);
  }
}

function isoToLocalDay(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return formatLocalDate(d);
}

/**
 * Computes how many local financial records are pending upload since last successful sync.
 * Pure read-only check; never modifies IndexedDB.
 */
export function computePendingSyncCount(
  meta: CloudSyncMeta,
  closeouts: CashCloseout[],
  payments: Payment[],
  expenses: Expense[]
): number {
  const totalTx = payments.length + expenses.length;
  if (!meta.lastSyncedAt) {
    return closeouts.length + totalTx;
  }

  const lastMs = new Date(meta.lastSyncedAt).getTime();
  let newCount = 0;

  for (const c of closeouts) {
    if (new Date(c.closedAt).getTime() > lastMs) newCount++;
  }
  for (const p of payments) {
    if (new Date(p.paidAt).getTime() > lastMs) newCount++;
  }
  for (const e of expenses) {
    if (new Date(e.spentAt).getTime() > lastMs) newCount++;
  }

  // Also detect deletions or restored backups where counts shifted
  const countDelta =
    Math.abs(closeouts.length - meta.lastSyncedCloseouts) +
    Math.abs(totalTx - meta.lastSyncedTransactions);

  return Math.max(newCount, countDelta);
}

export interface PushSyncInput {
  pin: string;
  ownerPin?: string;
  gerantPin?: string;
  lang: Language;
  closeouts?: CashCloseout[];
  payments?: Payment[];
  expenses?: Expense[];
  members?: Member[];
  sportsPlans?: SportPlan[];
}

export interface PushSyncResult {
  ok: boolean;
  meta: CloudSyncMeta;
  syncedCloseouts?: number;
  syncedTransactions?: number;
  error?: string;
  needsPinSetup?: boolean;
  unauthorized?: boolean;
}

/** Exact closeout row shape expected by functions/api/sync.ts POST */
interface ApiCloseoutPayload {
  id: string;
  date: string;
  opening_float: number;
  cash_payments: number;
  expenses: number;
  expected_cash: number;
  actual_cash: number;
  variance: number;
  notes: string;
}

/** Exact transaction row shape expected by functions/api/sync.ts POST */
interface ApiTransactionPayload {
  id: string;
  type: 'payment' | 'expense';
  category: string;
  amount: number;
  payment_method: string;
  label: string;
  occurred_at: string;
}

/** Format any ISO string into consistent local YYYY-MM-DDTHH:MM:SS so PC and D1 date filters match exactly. */
function toLocalOccurredAt(iso: string, fallbackDay?: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    const day = fallbackDay && /^\d{4}-\d{2}-\d{2}$/.test(fallbackDay) ? fallbackDay : formatLocalDate(new Date());
    return `${day}T00:00:00`;
  }
  const day = formatLocalDate(d);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${day}T${hh}:${mm}:${ss}`;
}

/** Build deterministic payloads from Dexie records matching functions/api/sync.ts exactly. */
function buildSyncPayload(input: {
  lang: Language;
  closeouts: CashCloseout[];
  payments: Payment[];
  expenses: Expense[];
  members: Member[];
  sportsPlans: SportPlan[];
}): {
  closeouts: ApiCloseoutPayload[];
  transactions: ApiTransactionPayload[];
} {
  const memberMap = new Map<number, Member>();
  for (const m of input.members) {
    if (typeof m.id === 'number') memberMap.set(m.id, m);
  }
  const planMap = new Map<number, SportPlan>();
  for (const sp of input.sportsPlans) {
    if (typeof sp.id === 'number') planMap.set(sp.id, sp);
  }

  const closeouts: ApiCloseoutPayload[] = input.closeouts.map((c) => {
    const opening = Number(c.openingFloatMAD || 0);
    const cashPay = Number(c.cashPaymentsMAD || 0);
    const exp = Number(c.expensesMAD || 0);
    const expected = Number(c.expectedCashMAD || 0);
    const actual = Number(c.realCashMAD || 0);
    const day = c.date && /^\d{4}-\d{2}-\d{2}$/.test(c.date) ? c.date : isoToLocalDay(c.closedAt);
    return {
      id: `closeout-${c.id ?? day}`,
      date: day,
      opening_float: opening,
      cash_payments: cashPay,
      expenses: exp,
      expected_cash: expected,
      actual_cash: actual,
      variance: actual - expected,
      notes: c.note?.trim() || '',
    };
  });

  const paymentTxs: ApiTransactionPayload[] = input.payments.map((p) => {
    const member = memberMap.get(p.memberId);
    const sp = planMap.get(p.sportPlanId);
    const memberLabel = member ? `${member.fullName} (${member.memberCode})` : `#${p.memberId}`;
    const label = p.notes?.trim() ? `${memberLabel} — ${p.notes.trim()}` : memberLabel;
    return {
      id: `payment-${p.id ?? p.paidAt}`,
      type: 'payment',
      category: getSportDisplayName(sp, input.lang),
      amount: Number(p.amountMAD || 0),
      payment_method: p.paymentMethod || 'cash',
      label,
      occurred_at: toLocalOccurredAt(p.paidAt),
    };
  });

  const expenseTxs: ApiTransactionPayload[] = input.expenses.map((e) => ({
    id: `expense-${e.id ?? e.spentAt}`,
    type: 'expense',
    category: e.category,
    amount: Number(e.amountMAD || 0),
    payment_method: 'cash',
    label: e.note?.trim() || e.category,
    occurred_at: toLocalOccurredAt(e.spentAt, e.date),
  }));

  const transactions = [...paymentTxs, ...expenseTxs].sort((a, b) =>
    a.occurred_at.localeCompare(b.occurred_at)
  );

  return { closeouts, transactions };
}

async function readJsonWithRaw(
  res: Response
): Promise<{ rawText: string; data: Record<string, unknown> | null }> {
  let rawText = '';
  try {
    rawText = await res.text();
  } catch {
    return { rawText: '', data: null };
  }
  try {
    const parsed: unknown = rawText ? JSON.parse(rawText) : null;
    return {
      rawText,
      data: parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null,
    };
  } catch {
    return { rawText, data: null };
  }
}

export async function pushSyncToCloud(input: PushSyncInput): Promise<PushSyncResult> {
  const prevMeta = await getCloudSyncMeta();

  if (!navigator.onLine) {
    return {
      ok: false,
      meta: prevMeta,
      error: input.lang === 'ar' ? 'لا يوجد اتصال بالإنترنت حالياً.' : 'Aucune connexion internet.',
    };
  }

  // Always read the latest committed records directly from Dexie if not explicitly supplied
  const [closeoutsRaw, paymentsRaw, expensesRaw, membersRaw, sportsPlansRaw] = await Promise.all([
    input.closeouts ? Promise.resolve(input.closeouts) : db.cashCloseouts.toArray(),
    input.payments ? Promise.resolve(input.payments) : db.payments.toArray(),
    input.expenses ? Promise.resolve(input.expenses) : db.expenses.toArray(),
    input.members ? Promise.resolve(input.members) : db.members.toArray(),
    input.sportsPlans ? Promise.resolve(input.sportsPlans) : db.sportsPlans.toArray(),
  ]);

  const { closeouts, transactions } = buildSyncPayload({
    lang: input.lang,
    closeouts: closeoutsRaw,
    payments: paymentsRaw,
    expenses: expensesRaw,
    members: membersRaw,
    sportsPlans: sportsPlansRaw,
  });
  const body: Record<string, unknown> = {
    gymId: CLOUD_GYM_ID,
    gymName: CLOUD_GYM_NAME,
    pin: input.pin,
    closeouts,
    transactions,
  };
  if (input.ownerPin) body.ownerPin = input.ownerPin;
  if (input.gerantPin) body.gerantPin = input.gerantPin;

  try {
    const res = await fetch(SYNC_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
    });

    const { rawText, data } = await readJsonWithRaw(res);

    if (!res.ok) {
      // Log status + response body cleanly (NEVER log PINs or request headers/body)
      console.error('[cloud-sync] POST /api/sync failed:', res.status, rawText || '(empty body)');
    }

    if (res.status === 401 || res.status === 403) {
      const msg =
        (typeof data?.error === 'string' && data.error) ||
        (input.lang === 'ar' ? 'رمز PIN غير صحيح للمزامنة السحابية.' : 'Code PIN refusé par le serveur.');
      const nextMeta: CloudSyncMeta = {
        ...prevMeta,
        lastError: msg,
        lastErrorCode: String(res.status),
      };
      await saveCloudSyncMeta(nextMeta);
      return { ok: false, meta: nextMeta, error: msg, unauthorized: true };
    }

    if (res.status === 404 || res.status === 405) {
      const msg =
        input.lang === 'ar'
          ? 'خدمة /api/sync غير متاحة على هذا الرابط بعد (تعمل عند النشر على Cloudflare Pages).'
          : 'Point /api/sync introuvable sur cet environnement (disponible après déploiement Cloudflare Pages).';
      const nextMeta: CloudSyncMeta = {
        ...prevMeta,
        lastError: msg,
        lastErrorCode: String(res.status),
      };
      await saveCloudSyncMeta(nextMeta);
      return { ok: false, meta: nextMeta, error: msg };
    }

    if (!res.ok) {
      const serverErr = typeof data?.error === 'string' ? data.error : '';
      const needsPinSetup =
        res.status === 400 && /ownerPin|gerantPin|register|setup|first/i.test(serverErr);
      const msg =
        serverErr ||
        (input.lang === 'ar'
          ? `فشلت المزامنة (خطأ ${res.status}).`
          : `Échec de synchronisation (HTTP ${res.status}).`);
      const nextMeta: CloudSyncMeta = {
        ...prevMeta,
        lastError: msg,
        lastErrorCode: String(res.status),
      };
      await saveCloudSyncMeta(nextMeta);
      return { ok: false, meta: nextMeta, error: msg, needsPinSetup };
    }

    const syncedCloseouts =
      typeof data?.syncedCloseouts === 'number' && Number.isFinite(data.syncedCloseouts)
        ? data.syncedCloseouts
        : closeouts.length;
    const syncedTransactions =
      typeof data?.syncedTransactions === 'number' && Number.isFinite(data.syncedTransactions)
        ? data.syncedTransactions
        : transactions.length;

    const syncedAt = new Date().toISOString();
    const nextMeta: CloudSyncMeta = {
      gymId: CLOUD_GYM_ID,
      gymRegistered: true,
      lastSyncedAt: syncedAt,
      lastSyncedCloseouts: syncedCloseouts,
      lastSyncedTransactions: syncedTransactions,
      lastError: null,
      lastErrorCode: null,
    };
    await saveCloudSyncMeta(nextMeta);
    return {
      ok: true,
      meta: nextMeta,
      syncedCloseouts,
      syncedTransactions,
    };
  } catch (err) {
    console.error('[cloud-sync] POST /api/sync network error:', err instanceof Error ? err.message : err);
    const msg =
      input.lang === 'ar'
        ? 'تعذر الوصول إلى خادم المزامنة السحابية.'
        : 'Impossible de joindre /api/sync.';
    const nextMeta: CloudSyncMeta = { ...prevMeta, lastError: msg, lastErrorCode: 'NET' };
    await saveCloudSyncMeta(nextMeta);
    return { ok: false, meta: nextMeta, error: msg };
  }
}

export interface FetchCloudResult {
  ok: boolean;
  snapshot?: CloudSyncSnapshot;
  error?: string;
  unauthorized?: boolean;
}

function asNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function asStr(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

/** Normalize cloud closeout rows defensively from D1 JSON response (supports functions/api/sync.ts snake_case columns). */
function normalizeCloseouts(raw: unknown): CloudCloseoutRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const opening = asNum(
        item.opening_float ?? item.openingFloatMAD ?? item.opening_float_mad ?? item.openingFloat
      );
      const cashPay = asNum(
        item.cash_payments ?? item.cashPaymentsMAD ?? item.cash_payments_mad ?? item.cashPayments
      );
      const exp = asNum(item.expenses ?? item.expensesMAD ?? item.expenses_mad);
      const expected = asNum(
        item.expected_cash ?? item.expectedCashMAD ?? item.expected_cash_mad ?? item.expectedCash,
        opening + cashPay - exp
      );
      const real = asNum(
        item.actual_cash ?? item.realCashMAD ?? item.real_cash_mad ?? item.realCash
      );
      const closedAt = asStr(
        item.updated_at ?? item.closedAt ?? item.closed_at ?? item.createdAt ?? item.date,
        new Date().toISOString()
      );
      return {
        id: asStr(item.id, `cloud-c-${idx}`),
        date: asStr(item.date, isoToLocalDay(closedAt)),
        openingFloatMAD: opening,
        cashPaymentsMAD: cashPay,
        expensesMAD: exp,
        expectedCashMAD: expected,
        realCashMAD: real,
        varianceMAD: asNum(item.variance ?? item.varianceMAD ?? item.variance_mad, real - expected),
        note: asStr(item.notes ?? item.note, ''),
        closedAt,
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.closedAt.localeCompare(a.closedAt));
}

/** Normalize cloud transactions defensively (supports unified `transactions` from functions/api/sync.ts or split `payments`/`expenses`). */
function normalizeTransactions(data: Record<string, unknown>): CloudTransactionRecord[] {
  const unified: CloudTransactionRecord[] = [];

  if (Array.isArray(data.transactions)) {
    for (let i = 0; i < data.transactions.length; i++) {
      const item = data.transactions[i] as Record<string, unknown> | null;
      if (!item || typeof item !== 'object') continue;
      const rawType = asStr(item.type ?? item.kind).toLowerCase();
      const isExpense = rawType === 'expense' || rawType === 'out' || rawType === 'depense';
      const createdAt = asStr(
        item.occurred_at ?? item.createdAt ?? item.created_at ?? item.paidAt ?? item.spentAt ?? item.date,
        new Date().toISOString()
      );
      unified.push({
        id: asStr(item.id, `cloud-tx-${i}`),
        type: isExpense ? 'expense' : 'payment',
        date: asStr(item.date, isoToLocalDay(createdAt)),
        amountMAD: Math.abs(asNum(item.amount ?? item.amountMAD ?? item.amount_mad)),
        category: asStr(item.category, isExpense ? 'other' : ''),
        description: asStr(item.label ?? item.description ?? item.memberName, isExpense ? 'Dépense' : 'Paiement'),
        paymentMethod: asStr(item.payment_method ?? item.paymentMethod, ''),
        notes: asStr(item.notes ?? item.note, ''),
        createdAt,
      });
    }
  } else {
    if (Array.isArray(data.payments)) {
      data.payments.forEach((rawItem, idx) => {
        const item = rawItem as Record<string, unknown> | null;
        if (!item || typeof item !== 'object') return;
        const createdAt = asStr(item.paidAt ?? item.createdAt ?? item.date, new Date().toISOString());
        unified.push({
          id: asStr(item.id, `cloud-pay-${idx}`),
          type: 'payment',
          date: asStr(item.date, isoToLocalDay(createdAt)),
          amountMAD: Math.abs(asNum(item.amountMAD ?? item.amount)),
          category: asStr(item.category ?? item.sportName, ''),
          description: asStr(item.description ?? item.memberName, 'Paiement'),
          paymentMethod: asStr(item.paymentMethod, ''),
          notes: asStr(item.notes, ''),
          createdAt,
        });
      });
    }
    if (Array.isArray(data.expenses)) {
      data.expenses.forEach((rawItem, idx) => {
        const item = rawItem as Record<string, unknown> | null;
        if (!item || typeof item !== 'object') return;
        const createdAt = asStr(item.spentAt ?? item.createdAt ?? item.date, new Date().toISOString());
        unified.push({
          id: asStr(item.id, `cloud-exp-${idx}`),
          type: 'expense',
          date: asStr(item.date, isoToLocalDay(createdAt)),
          amountMAD: Math.abs(asNum(item.amountMAD ?? item.amount)),
          category: asStr(item.category, 'other'),
          description: asStr(item.note ?? item.description ?? item.category, 'Dépense'),
          notes: asStr(item.note ?? item.notes, ''),
          createdAt,
        });
      });
    }
  }

  return unified.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function fetchCloudSnapshot(
  ownerPin: string,
  fromDate: string,
  toDate: string,
  lang: Language
): Promise<FetchCloudResult> {
  if (!navigator.onLine) {
    return {
      ok: false,
      error: lang === 'ar' ? 'لا يوجد اتصال بالإنترنت.' : 'Aucune connexion internet.',
    };
  }

  const safeFrom = parseLocalDate(fromDate) ? fromDate : toDate;
  const safeTo = parseLocalDate(toDate) ? toDate : fromDate;

  const params = new URLSearchParams({
    gymId: CLOUD_GYM_ID,
    from: safeFrom,
    to: safeTo,
  });

  try {
    const res = await fetch(`${SYNC_ENDPOINT}?${params.toString()}`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'x-owner-pin': ownerPin,
      },
    });

    const { rawText, data } = await readJsonWithRaw(res);

    if (!res.ok) {
      console.error('[cloud-sync] GET /api/sync failed:', res.status, rawText || '(empty body)');
    }

    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        unauthorized: true,
        error:
          (typeof data?.error === 'string' && data.error) ||
          (lang === 'ar' ? 'رمز المالك غير صحيح.' : 'PIN Owner incorrect.'),
      };
    }

    if (res.status === 404 || res.status === 405) {
      return {
        ok: false,
        error:
          lang === 'ar'
            ? 'خدمة /api/sync غير متاحة على هذا الرابط بعد.'
            : 'Point /api/sync introuvable sur cet environnement.',
      };
    }

    if (!res.ok || !data) {
      return {
        ok: false,
        error:
          (typeof data?.error === 'string' && data.error) ||
          (lang === 'ar'
            ? `تعذر جلب بيانات السحابة (خطأ ${res.status}).`
            : `Impossible de charger les données cloud (HTTP ${res.status}).`),
      };
    }

    const closeouts = normalizeCloseouts(data.closeouts);
    const transactions = normalizeTransactions(data);

    return {
      ok: true,
      snapshot: {
        gymId: asStr(data.gymId, CLOUD_GYM_ID),
        gymName: asStr(data.gymName, CLOUD_GYM_NAME),
        from: safeFrom,
        to: safeTo,
        fetchedAt: new Date().toISOString(),
        closeouts,
        transactions,
      },
    };
  } catch {
    return {
      ok: false,
      error:
        lang === 'ar'
          ? 'تعذر الاتصال بخادم السحابة.'
          : 'Impossible de contacter le serveur cloud.',
    };
  }
}
