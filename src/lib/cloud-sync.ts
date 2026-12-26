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

const DEFAULT_SYNC_META: CloudSyncMeta = {
  gymId: CLOUD_GYM_ID,
  gymRegistered: false,
  lastSyncedAt: null,
  lastSyncedCloseouts: 0,
  lastSyncedTransactions: 0,
  lastError: null,
};

export async function getCloudSyncMeta(): Promise<CloudSyncMeta> {
  const entry = await db.settings.get(SETTING_KEYS.CLOUD_SYNC_META);
  if (!entry || !entry.value || typeof entry.value !== 'object') {
    return { ...DEFAULT_SYNC_META };
  }
  const raw = entry.value as Partial<CloudSyncMeta>;
  return {
    gymId: typeof raw.gymId === 'string' && raw.gymId ? raw.gymId : CLOUD_GYM_ID,
    gymRegistered: Boolean(raw.gymRegistered),
    lastSyncedAt: typeof raw.lastSyncedAt === 'string' ? raw.lastSyncedAt : null,
    lastSyncedCloseouts:
      typeof raw.lastSyncedCloseouts === 'number' && Number.isFinite(raw.lastSyncedCloseouts)
        ? Math.max(0, raw.lastSyncedCloseouts)
        : 0,
    lastSyncedTransactions:
      typeof raw.lastSyncedTransactions === 'number' && Number.isFinite(raw.lastSyncedTransactions)
        ? Math.max(0, raw.lastSyncedTransactions)
        : 0,
    lastError: typeof raw.lastError === 'string' ? raw.lastError : null,
  };
}

export async function saveCloudSyncMeta(meta: CloudSyncMeta): Promise<void> {
  await db.settings.put({ key: SETTING_KEYS.CLOUD_SYNC_META, value: meta });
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
  closeouts: CashCloseout[];
  payments: Payment[];
  expenses: Expense[];
  members: Member[];
  sportsPlans: SportPlan[];
}

export interface PushSyncResult {
  ok: boolean;
  meta: CloudSyncMeta;
  error?: string;
  needsPinSetup?: boolean;
  unauthorized?: boolean;
}

/** Build deterministic payloads from Dexie records for POST /api/sync. */
function buildSyncPayload(input: PushSyncInput) {
  const memberMap = new Map<number, Member>();
  for (const m of input.members) {
    if (typeof m.id === 'number') memberMap.set(m.id, m);
  }
  const planMap = new Map<number, SportPlan>();
  for (const sp of input.sportsPlans) {
    if (typeof sp.id === 'number') planMap.set(sp.id, sp);
  }

  const closeouts: CloudCloseoutRecord[] = input.closeouts.map((c) => ({
    id: `closeout-${c.id ?? c.closedAt}`,
    date: c.date || isoToLocalDay(c.closedAt),
    openingFloatMAD: Number(c.openingFloatMAD || 0),
    cashPaymentsMAD: Number(c.cashPaymentsMAD || 0),
    expensesMAD: Number(c.expensesMAD || 0),
    expectedCashMAD: Number(c.expectedCashMAD || 0),
    realCashMAD: Number(c.realCashMAD || 0),
    varianceMAD: Number(c.realCashMAD || 0) - Number(c.expectedCashMAD || 0),
    note: c.note?.trim() || '',
    closedAt: c.closedAt,
  }));

  const paymentTxs: CloudTransactionRecord[] = input.payments.map((p) => {
    const member = memberMap.get(p.memberId);
    const sp = planMap.get(p.sportPlanId);
    return {
      id: `payment-${p.id ?? p.paidAt}`,
      type: 'payment',
      date: isoToLocalDay(p.paidAt),
      amountMAD: Number(p.amountMAD || 0),
      category: getSportDisplayName(sp, input.lang),
      description: member ? `${member.fullName} (${member.memberCode})` : `#${p.memberId}`,
      paymentMethod: p.paymentMethod,
      notes: p.notes?.trim() || '',
      createdAt: p.paidAt,
    };
  });

  const expenseTxs: CloudTransactionRecord[] = input.expenses.map((e) => ({
    id: `expense-${e.id ?? e.spentAt}`,
    type: 'expense',
    date: e.date || isoToLocalDay(e.spentAt),
    amountMAD: Number(e.amountMAD || 0),
    category: e.category,
    description: e.note?.trim() || e.category,
    notes: e.note?.trim() || '',
    createdAt: e.spentAt,
  }));

  const transactions = [...paymentTxs, ...expenseTxs].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt)
  );

  return { closeouts, transactions };
}

async function safeReadJson(res: Response): Promise<Record<string, unknown> | null> {
  try {
    const data: unknown = await res.json();
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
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

  const { closeouts, transactions } = buildSyncPayload(input);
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

    const data = await safeReadJson(res);

    if (res.status === 401 || res.status === 403) {
      const msg =
        (typeof data?.error === 'string' && data.error) ||
        (input.lang === 'ar' ? 'رمز PIN غير صحيح للمزامنة السحابية.' : 'Code PIN refusé par le serveur.');
      const nextMeta: CloudSyncMeta = { ...prevMeta, lastError: msg };
      await saveCloudSyncMeta(nextMeta);
      return { ok: false, meta: nextMeta, error: msg, unauthorized: true };
    }

    if (res.status === 404 || res.status === 405) {
      const msg =
        input.lang === 'ar'
          ? 'خدمة /api/sync غير متاحة على هذا الرابط بعد (تعمل عند النشر على Cloudflare Pages).'
          : 'Point /api/sync introuvable sur cet environnement (disponible après déploiement Cloudflare Pages).';
      const nextMeta: CloudSyncMeta = { ...prevMeta, lastError: msg };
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
      const nextMeta: CloudSyncMeta = { ...prevMeta, lastError: msg };
      await saveCloudSyncMeta(nextMeta);
      return { ok: false, meta: nextMeta, error: msg, needsPinSetup };
    }

    const syncedAt = new Date().toISOString();
    const nextMeta: CloudSyncMeta = {
      gymId: CLOUD_GYM_ID,
      gymRegistered: true,
      lastSyncedAt: syncedAt,
      lastSyncedCloseouts: closeouts.length,
      lastSyncedTransactions: transactions.length,
      lastError: null,
    };
    await saveCloudSyncMeta(nextMeta);
    return { ok: true, meta: nextMeta };
  } catch {
    const msg =
      input.lang === 'ar'
        ? 'تعذر الوصول إلى خادم المزامنة السحابية.'
        : 'Impossible de joindre /api/sync.';
    const nextMeta: CloudSyncMeta = { ...prevMeta, lastError: msg };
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

/** Normalize cloud closeout rows defensively from D1 JSON response. */
function normalizeCloseouts(raw: unknown): CloudCloseoutRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const opening = asNum(item.openingFloatMAD ?? item.opening_float_mad ?? item.openingFloat);
      const cashPay = asNum(item.cashPaymentsMAD ?? item.cash_payments_mad ?? item.cashPayments);
      const exp = asNum(item.expensesMAD ?? item.expenses_mad ?? item.expenses);
      const expected = asNum(
        item.expectedCashMAD ?? item.expected_cash_mad ?? item.expectedCash,
        opening + cashPay - exp
      );
      const real = asNum(item.realCashMAD ?? item.real_cash_mad ?? item.realCash);
      const closedAt = asStr(item.closedAt ?? item.closed_at ?? item.createdAt ?? item.date, new Date().toISOString());
      return {
        id: asStr(item.id, `cloud-c-${idx}`),
        date: asStr(item.date, isoToLocalDay(closedAt)),
        openingFloatMAD: opening,
        cashPaymentsMAD: cashPay,
        expensesMAD: exp,
        expectedCashMAD: expected,
        realCashMAD: real,
        varianceMAD: asNum(item.varianceMAD ?? item.variance_mad ?? item.variance, real - expected),
        note: asStr(item.note ?? item.notes, ''),
        closedAt,
      };
    })
    .sort((a, b) => b.closedAt.localeCompare(a.closedAt));
}

/** Normalize cloud transactions defensively (supports unified `transactions` or split `payments`/`expenses`). */
function normalizeTransactions(data: Record<string, unknown>): CloudTransactionRecord[] {
  const unified: CloudTransactionRecord[] = [];

  if (Array.isArray(data.transactions)) {
    for (let i = 0; i < data.transactions.length; i++) {
      const item = data.transactions[i] as Record<string, unknown> | null;
      if (!item || typeof item !== 'object') continue;
      const rawType = asStr(item.type ?? item.kind).toLowerCase();
      const isExpense = rawType === 'expense' || rawType === 'out' || rawType === 'depense';
      const createdAt = asStr(
        item.createdAt ?? item.created_at ?? item.paidAt ?? item.spentAt ?? item.date,
        new Date().toISOString()
      );
      unified.push({
        id: asStr(item.id, `cloud-tx-${i}`),
        type: isExpense ? 'expense' : 'payment',
        date: asStr(item.date, isoToLocalDay(createdAt)),
        amountMAD: Math.abs(asNum(item.amountMAD ?? item.amount_mad ?? item.amount)),
        category: asStr(item.category, isExpense ? 'other' : ''),
        description: asStr(item.description ?? item.label ?? item.memberName, isExpense ? 'Dépense' : 'Paiement'),
        paymentMethod: asStr(item.paymentMethod ?? item.payment_method, ''),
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

    const data = await safeReadJson(res);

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
