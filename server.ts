import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_GYM_ID = 'akhlij';
const DATA_DIR = path.resolve(__dirname, '.data');
const DATA_FILE = path.join(DATA_DIR, 'akhlij-db.json');

type AccessRole = 'owner' | 'gerant';

interface CloseoutRow {
  id: string;
  gym_id: string;
  date: string;
  opening_float: number;
  cash_payments: number;
  expenses: number;
  expected_cash: number;
  actual_cash: number;
  variance: number;
  notes: string;
  is_demo: number;
  demo_batch: string | null;
  voided_at: string | null;
  voided_by_role: AccessRole | null;
  void_reason: string | null;
  updated_at: string;
}

interface TransactionRow {
  id: string;
  gym_id: string;
  type: 'payment' | 'expense';
  category: string;
  amount: number;
  payment_method: string;
  payment_type: 'FULL' | 'PARTIAL' | 'BALANCE_SETTLEMENT';
  label: string;
  occurred_at: string;
  is_demo: number;
  demo_batch: string | null;
  staff_id?: string | number | null;
  voided_at: string | null;
  voided_by_role: AccessRole | null;
  void_reason: string | null;
  updated_at: string;
}

interface StaffRow {
  id: number;
  gym_id: string;
  name: string;
  role: string;
  monthly_salary: number;
  is_active: 0 | 1;
  created_at: string;
  updated_at: string;
}

interface AuditLogRow {
  id: number;
  created_at: string;
  actor_role: AccessRole;
  action: string;
  entity_type: string;
  entity_id: string | null;
  is_demo: number;
  summary_json: string | null;
  ip_or_ua: string | null;
}

interface StoreShape {
  closeouts: CloseoutRow[];
  transactions: TransactionRow[];
  sportsPlans: Array<Record<string, unknown> & { id: number }>;
  members: Array<Record<string, unknown> & { id: number; isDemo?: boolean; demoBatch?: string | null }>;
  checkins: Array<
    Record<string, unknown> & {
      id: number;
      memberId?: number;
      checkedInAt?: string;
      isDemo?: boolean;
      demoBatch?: string | null;
    }
  >;
  staff: StaffRow[];
  paymentMeta: Record<string, Record<string, unknown>>;
  settings: Record<string, unknown>;
  auditLogs: AuditLogRow[];
}

function createEmptyStore(): StoreShape {
  return {
    closeouts: [],
    transactions: [],
    sportsPlans: [],
    members: [],
    checkins: [],
    staff: [],
    paymentMeta: {},
    settings: {},
    auditLogs: [],
  };
}

function asFiniteNum(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function asStr(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asBoolInt(value: unknown): 0 | 1 {
  return value === true || value === 1 || value === '1' ? 1 : 0;
}

function getClientMeta(req: Request): string {
  const rawIp = req.header('cf-connecting-ip') || req.header('x-forwarded-for')?.split(',')[0] || req.ip || '';
  const ip = rawIp.trim().slice(0, 64);
  const ua = (req.header('user-agent') || '').trim().slice(0, 120);
  if (ip && ua) return `${ip} | ${ua}`;
  return ip || ua || 'unknown';
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

function resolveAccessRole(req: Request): AccessRole | null {
  const gerantKey = typeof process.env.GERANT_KEY === 'string' ? process.env.GERANT_KEY.trim() : '';
  const ownerKey = typeof process.env.OWNER_KEY === 'string' ? process.env.OWNER_KEY.trim() : '';

  // Local preview convenience: only bypass when neither key is configured in env.
  if (!gerantKey && !ownerKey) {
    return 'gerant';
  }

  const header = req.header('x-access-key');
  const provided = typeof header === 'string' ? header.trim() : '';
  if (!provided) return null;

  if (gerantKey && timingSafeEqual(provided, gerantKey)) {
    return 'gerant';
  }
  if (ownerKey && timingSafeEqual(provided, ownerKey)) {
    return 'owner';
  }
  return null;
}

function readStore(): StoreShape {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      return createEmptyStore();
    }
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreShape>;
    return {
      closeouts: Array.isArray(parsed.closeouts)
        ? parsed.closeouts.map((c) => ({
            ...c,
            is_demo: asBoolInt((c as unknown as Record<string, unknown>).is_demo ?? (c as unknown as Record<string, unknown>).isDemo),
            demo_batch:
              typeof c.demo_batch === 'string' ? c.demo_batch : null,
            voided_at: typeof c.voided_at === 'string' ? c.voided_at : null,
            voided_by_role:
              c.voided_by_role === 'owner' || c.voided_by_role === 'gerant'
                ? c.voided_by_role
                : null,
            void_reason: typeof c.void_reason === 'string' ? c.void_reason : null,
          }))
        : [],
      transactions: Array.isArray(parsed.transactions)
        ? parsed.transactions.map((t) => {
            const rawPT = asStr((t as unknown as Record<string, unknown>).payment_type, 'FULL').toUpperCase();
            const payment_type: TransactionRow['payment_type'] =
              rawPT === 'PARTIAL' || rawPT === 'BALANCE_SETTLEMENT' ? rawPT : 'FULL';
            return {
              ...t,
              payment_type,
              is_demo: asBoolInt((t as unknown as Record<string, unknown>).is_demo ?? (t as unknown as Record<string, unknown>).isDemo),
              demo_batch:
                typeof t.demo_batch === 'string' ? t.demo_batch : null,
              voided_at: typeof t.voided_at === 'string' ? t.voided_at : null,
              voided_by_role:
                t.voided_by_role === 'owner' || t.voided_by_role === 'gerant'
                  ? t.voided_by_role
                  : null,
              void_reason: typeof t.void_reason === 'string' ? t.void_reason : null,
            };
          })
        : [],
      sportsPlans: Array.isArray(parsed.sportsPlans) ? parsed.sportsPlans : [],
      members: Array.isArray(parsed.members) ? parsed.members : [],
      checkins: Array.isArray(parsed.checkins) ? parsed.checkins : [],
      staff: Array.isArray(parsed.staff) ? parsed.staff : [],
      paymentMeta:
        parsed.paymentMeta && typeof parsed.paymentMeta === 'object' ? parsed.paymentMeta : {},
      settings: parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {},
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    };
  } catch (err) {
    console.error('[server] failed to read store:', err);
    return createEmptyStore();
  }
}

function writeStore(store: StoreShape): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpFile, DATA_FILE);
}

function appendAudit(
  store: StoreShape,
  req: Request,
  input: {
    actorRole: AccessRole;
    action: string;
    entityType: string;
    entityId?: string | number | null;
    isDemo?: boolean | number;
    summary?: Record<string, unknown> | null;
  }
): void {
  const nextId =
    store.auditLogs.length > 0 ? Math.max(...store.auditLogs.map((l) => l.id || 0)) + 1 : 1;
  store.auditLogs.push({
    id: nextId,
    created_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
    actor_role: input.actorRole,
    action: input.action.slice(0, 60),
    entity_type: input.entityType.slice(0, 60),
    entity_id:
      input.entityId === null || input.entityId === undefined ? null : String(input.entityId),
    is_demo: asBoolInt(input.isDemo),
    summary_json: input.summary ? JSON.stringify(input.summary).slice(0, 2000) : null,
    ip_or_ua: getClientMeta(req),
  });
}

function computeDemoCounts(store: StoreShape) {
  const members = store.members.filter((m) => m.isDemo === true).length;
  const payments = store.transactions.filter(
    (t) => t.gym_id === DEFAULT_GYM_ID && t.is_demo === 1 && t.type !== 'expense'
  ).length;
  const expenses = store.transactions.filter(
    (t) => t.gym_id === DEFAULT_GYM_ID && t.is_demo === 1 && t.type === 'expense'
  ).length;
  const checkins = store.checkins.filter((c) => c.isDemo === true).length;
  const closeouts = store.closeouts.filter(
    (c) => c.gym_id === DEFAULT_GYM_ID && c.is_demo === 1
  ).length;
  return {
    members,
    payments,
    expenses,
    checkins,
    closeouts,
    total: members + payments + expenses + checkins + closeouts,
  };
}

function memberExists(store: StoreShape, memberId: number): boolean {
  if (!Number.isSafeInteger(memberId) || memberId <= 0) return false;
  return store.members.some((m) => m.id === memberId);
}

function roundMAD(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

type MemberPaymentStatus = 'PAID' | 'PARTIAL' | 'UNPAID';

function derivePaymentStatus(planPrice: number, amountPaid: number): MemberPaymentStatus {
  const balanceDue = Math.max(0, roundMAD(planPrice - amountPaid));
  if (planPrice > 0 && amountPaid <= 0) return 'UNPAID';
  if (balanceDue > 0) return 'PARTIAL';
  return 'PAID';
}

interface MemberBalanceSnapshot {
  subscriptionId: string | null;
  planPrice: number;
  amountPaid: number;
  balanceDue: number;
  paymentStatus: MemberPaymentStatus;
}

function computeMemberBalance(store: StoreShape, memberId: number): MemberBalanceSnapshot {
  const memberTxs: Array<{
    id: string;
    amount: number;
    occurredAt: string;
    paymentType: string;
    meta: Record<string, unknown>;
  }> = [];

  for (const tx of store.transactions) {
    if (tx.gym_id !== DEFAULT_GYM_ID || tx.type === 'expense' || tx.voided_at) continue;
    const meta = store.paymentMeta[tx.id];
    if (!meta || asFiniteNum(meta.memberId, 0) !== memberId) continue;
    memberTxs.push({
      id: tx.id,
      amount: Math.max(0, asFiniteNum(tx.amount, 0)),
      occurredAt: tx.occurred_at,
      paymentType: asStr(tx.payment_type || meta.paymentType, 'FULL').toUpperCase(),
      meta,
    });
  }

  if (memberTxs.length === 0) {
    return {
      subscriptionId: null,
      planPrice: 0,
      amountPaid: 0,
      balanceDue: 0,
      paymentStatus: 'PAID',
    };
  }

  const rootPayments = memberTxs
    .filter((tx) => tx.paymentType !== 'BALANCE_SETTLEMENT')
    .sort((a, b) => {
      const endA = asStr(a.meta.endDate);
      const endB = asStr(b.meta.endDate);
      if (endB !== endA) return endB.localeCompare(endA);
      return b.occurredAt.localeCompare(a.occurredAt);
    });

  const activeRoot = rootPayments[0] ?? memberTxs[0];
  const subId = asStr(activeRoot.meta.subscriptionId).trim() || activeRoot.id;
  const planPrice = roundMAD(
    Math.max(0, asFiniteNum(activeRoot.meta.planPriceMAD, activeRoot.amount))
  );

  const linkedSum = memberTxs
    .filter((tx) => (asStr(tx.meta.subscriptionId).trim() || tx.id) === subId)
    .reduce((sum, tx) => sum + tx.amount, 0);

  const amountPaid = roundMAD(linkedSum);
  const balanceDue = Math.max(0, roundMAD(planPrice - amountPaid));
  return {
    subscriptionId: subId,
    planPrice,
    amountPaid,
    balanceDue,
    paymentStatus: derivePaymentStatus(planPrice, amountPaid),
  };
}

function recomputeAndPersistMemberBalance(
  store: StoreShape,
  memberId: number
): MemberBalanceSnapshot | null {
  const member = store.members.find((m) => m.id === memberId);
  if (!member) return null;
  const snap = computeMemberBalance(store, memberId);
  member.planPrice = snap.planPrice;
  member.amountPaid = snap.amountPaid;
  member.balanceDue = snap.balanceDue;
  member.paymentStatus = snap.paymentStatus;
  member.activeSubscriptionId = snap.subscriptionId;
  return snap;
}

function upsertCloseout(
  store: StoreShape,
  c: Record<string, unknown>,
  role: AccessRole
): { status: number; error?: string; record?: CloseoutRow } {
  const id = asStr(c.id).trim() || `closeout-${Date.now()}`;
  const date = asStr(c.date).trim() || new Date().toISOString().slice(0, 10);

  const existingById = store.closeouts.find((r) => r.id === id && r.gym_id === DEFAULT_GYM_ID);
  const existingByDate = store.closeouts.find(
    (r) => r.gym_id === DEFAULT_GYM_ID && r.date === date && !r.voided_at && r.id !== id
  );
  if (role === 'gerant' && (existingById || existingByDate)) {
    return { status: 403, error: 'Closed period cannot be modified by gerant' };
  }

  const openingFloat = asFiniteNum(c.opening_float, 0);
  const cashPayments = asFiniteNum(c.cash_payments, 0);
  const expenses = asFiniteNum(c.expenses, 0);
  const expectedCash = asFiniteNum(c.expected_cash, openingFloat + cashPayments - expenses);
  const actualCash = asFiniteNum(c.actual_cash, 0);
  const variance = asFiniteNum(c.variance, actualCash - expectedCash);
  const notes = asStr(c.notes, '').slice(0, 500);
  const isDemo = asBoolInt(c.is_demo ?? c.isDemo);
  const demoBatch = isDemo
    ? asStr(c.demo_batch ?? c.demoBatch, 'manual').trim().slice(0, 80) || 'manual'
    : null;

  const saved: CloseoutRow = {
    id,
    gym_id: DEFAULT_GYM_ID,
    date,
    opening_float: openingFloat,
    cash_payments: cashPayments,
    expenses,
    expected_cash: expectedCash,
    actual_cash: actualCash,
    variance,
    notes,
    is_demo: isDemo,
    demo_batch: demoBatch,
    voided_at: null,
    voided_by_role: null,
    void_reason: null,
    updated_at: new Date().toISOString(),
  };

  const idx = store.closeouts.findIndex((r) => r.id === id && r.gym_id === DEFAULT_GYM_ID);
  if (idx >= 0) store.closeouts[idx] = saved;
  else store.closeouts.push(saved);

  return { status: 200, record: saved };
}

interface AuditEventItem {
  action: string;
  entityType: string;
  entityId: string;
  isDemo: 0 | 1;
  summary: Record<string, unknown>;
}

function computeAvailableCaisseBalance(store: StoreShape): number {
  const rawFloat = Number(store.settings.openingFloatMAD);
  const openingFloat = Number.isFinite(rawFloat) && rawFloat >= 0 ? rawFloat : 0;
  let cashIn = 0;
  let cashOut = 0;
  for (const tx of store.transactions) {
    if (tx.gym_id !== DEFAULT_GYM_ID || tx.voided_at || tx.is_demo === 1) continue;
    const amt = asFiniteNum(tx.amount, 0);
    if (tx.type === 'expense') {
      cashOut += amt;
    } else if (String(tx.payment_method || 'cash').toLowerCase() === 'cash') {
      cashIn += amt;
    }
  }
  return roundMAD(openingFloat + cashIn - cashOut);
}

function normalizeStaffId(raw: unknown): string | number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
  const s = asStr(raw).trim();
  if (!s) return null;
  return /^\d+$/.test(s) ? Number(s) : s.slice(0, 80);
}

function upsertTransaction(
  store: StoreShape,
  t: Record<string, unknown>
): {
  status: number;
  error?: string;
  availableBalance?: number;
  record?: TransactionRow;
  existed?: boolean;
  auditEvents?: AuditEventItem[];
} {
  const rawType = asStr(t.type).toLowerCase();
  const type: 'payment' | 'expense' = rawType === 'expense' ? 'expense' : 'payment';
  const id = asStr(t.id).trim() || `${type}-${Date.now()}`;
  const amount = roundMAD(asFiniteNum(t.amount, NaN));
  if (!Number.isFinite(amount) || amount < 0) {
    return { status: 400, error: 'Invalid transaction amount (cannot be negative)' };
  }

  const existing = store.transactions.find((r) => r.id === id && r.gym_id === DEFAULT_GYM_ID);
  if (existing && existing.voided_at) {
    return { status: 409, error: 'Voided transactions cannot be modified' };
  }

  const isDemo = asBoolInt(t.is_demo ?? t.isDemo);
  const demoBatch = isDemo
    ? asStr(t.demo_batch ?? t.demoBatch, 'manual').trim().slice(0, 80) || 'manual'
    : null;

  if (type === 'expense' && isDemo === 0) {
    const baseAvailable = computeAvailableCaisseBalance(store);
    const prevAmount =
      existing && existing.type === 'expense' && existing.is_demo === 0 && !existing.voided_at
        ? asFiniteNum(existing.amount, 0)
        : 0;
    const effectiveAvailable = roundMAD(baseAvailable + prevAmount);
    if (amount > effectiveAvailable + 0.001) {
      const safeAvail = Math.max(0, effectiveAvailable);
      return {
        status: 400,
        availableBalance: safeAvail,
        error: `Solde de caisse insuffisant (disponible : ${safeAvail} MAD)`,
      };
    }
  }

  const paymentMethod = asStr(t.payment_method, 'cash').slice(0, 40);
  const category = asStr(t.category, '').slice(0, 120);
  const label = asStr(t.label, '').slice(0, 300);

  let paymentType: TransactionRow['payment_type'] = 'FULL';
  let metaToStore: Record<string, unknown> | null = null;
  let memberIdForMeta = 0;
  let beforeSnap: MemberBalanceSnapshot | null = null;
  let planPriceForAudit = amount;
  let standardPriceForAudit = amount;
  let priceOverrideReason = '';
  let noteForAudit = '';
  let subscriptionIdForAudit = '';

  if (type === 'payment' && t.meta && typeof t.meta === 'object') {
    const meta = { ...(t.meta as Record<string, unknown>) };
    memberIdForMeta = asFiniteNum(meta.memberId, 0);
    if (memberIdForMeta > 0) {
      if (!memberExists(store, memberIdForMeta)) {
        return { status: 400, error: 'Referenced member does not exist' };
      }
      beforeSnap = computeMemberBalance(store, memberIdForMeta);
    }

    const rawPT = asStr(t.payment_type ?? t.paymentType ?? meta.paymentType, '').toUpperCase();
    noteForAudit = asStr(meta.notes).trim().slice(0, 300);
    priceOverrideReason = asStr(meta.priceOverrideReason).trim().slice(0, 300);

    if (rawPT === 'BALANCE_SETTLEMENT') {
      paymentType = 'BALANCE_SETTLEMENT';
      if (memberIdForMeta <= 0 || !beforeSnap) {
        return { status: 400, error: 'Member required for balance settlement' };
      }
      if (amount <= 0) {
        return { status: 400, error: 'Installment amount must be greater than 0' };
      }
      if (beforeSnap.balanceDue <= 0) {
        return { status: 400, error: 'This subscription has no remaining balance due' };
      }
      if (amount > beforeSnap.balanceDue + 0.001) {
        return {
          status: 400,
          error: `Amount exceeds remaining balance due (${beforeSnap.balanceDue} MAD)`,
        };
      }
      subscriptionIdForAudit = asStr(meta.subscriptionId).trim() || beforeSnap.subscriptionId || id;
      planPriceForAudit = beforeSnap.planPrice;
      standardPriceForAudit = beforeSnap.planPrice;
      meta.paymentType = paymentType;
      meta.subscriptionId = subscriptionIdForAudit;
      meta.planPriceMAD = beforeSnap.planPrice;
    } else {
      const rawPlanPrice = meta.planPriceMAD;
      const planPrice =
        rawPlanPrice !== undefined && rawPlanPrice !== null && rawPlanPrice !== ''
          ? roundMAD(asFiniteNum(rawPlanPrice, NaN))
          : amount;
      if (!Number.isFinite(planPrice) || planPrice < 0) {
        return { status: 400, error: 'Invalid plan price' };
      }
      if (amount > planPrice + 0.001) {
        return {
          status: 400,
          error: `Paid amount cannot exceed subscription price (${planPrice} MAD)`,
        };
      }
      const rawStd = meta.standardPlanPriceMAD;
      const standardPrice =
        rawStd !== undefined && rawStd !== null && rawStd !== ''
          ? roundMAD(asFiniteNum(rawStd, planPrice))
          : planPrice;

      if (Math.abs(planPrice - standardPrice) > 0.001 && !priceOverrideReason) {
        return {
          status: 400,
          error: 'A reason is required when overriding the standard plan price',
        };
      }
      if (amount < planPrice - 0.001 && !noteForAudit) {
        return {
          status: 400,
          error: 'A note/reason is required when paying less than the full plan price',
        };
      }

      paymentType = amount < planPrice - 0.001 ? 'PARTIAL' : 'FULL';
      subscriptionIdForAudit = asStr(meta.subscriptionId).trim() || `sub-${id}`;
      planPriceForAudit = planPrice;
      standardPriceForAudit = standardPrice;
      meta.paymentType = paymentType;
      meta.subscriptionId = subscriptionIdForAudit;
      meta.planPriceMAD = planPrice;
      meta.standardPlanPriceMAD = standardPrice;
      if (priceOverrideReason) meta.priceOverrideReason = priceOverrideReason;
    }
    metaToStore = meta;
  }

  const staffId = type === 'expense' ? normalizeStaffId(t.staff_id ?? t.staffId) : null;

  const saved: TransactionRow = {
    id,
    gym_id: DEFAULT_GYM_ID,
    type,
    category,
    amount,
    payment_method: paymentMethod,
    payment_type: paymentType,
    label,
    occurred_at: asStr(t.occurred_at).trim() || new Date().toISOString().slice(0, 19),
    is_demo: isDemo,
    demo_batch: demoBatch,
    staff_id: staffId,
    voided_at: null,
    voided_by_role: null,
    void_reason: null,
    updated_at: new Date().toISOString(),
  };

  const idx = store.transactions.findIndex((r) => r.id === id && r.gym_id === DEFAULT_GYM_ID);
  if (idx >= 0) store.transactions[idx] = saved;
  else store.transactions.push(saved);

  if (metaToStore) {
    store.paymentMeta[id] = metaToStore;
  }

  const afterSnap =
    memberIdForMeta > 0 ? recomputeAndPersistMemberBalance(store, memberIdForMeta) : null;

  const auditEvents: AuditEventItem[] = [];
  if (type === 'payment') {
    if (paymentType === 'BALANCE_SETTLEMENT') {
      auditEvents.push({
        action: 'balance_settlement',
        entityType: 'payment',
        entityId: id,
        isDemo,
        summary: {
          memberId: memberIdForMeta,
          subscriptionId: subscriptionIdForAudit,
          amount,
          planPrice: planPriceForAudit,
          beforePaid: beforeSnap?.amountPaid ?? 0,
          afterPaid: afterSnap?.amountPaid ?? amount,
          beforeBalance: beforeSnap?.balanceDue ?? 0,
          afterBalance: afterSnap?.balanceDue ?? 0,
          paymentStatus: afterSnap?.paymentStatus ?? 'PAID',
          payment_method: paymentMethod,
          note: noteForAudit,
        },
      });
    } else {
      const isUnpaid = planPriceForAudit > 0 && amount <= 0;
      const isPartial = amount > 0 && amount < planPriceForAudit - 0.001;
      const mainAction = isUnpaid
        ? 'unpaid'
        : isPartial
          ? 'partial'
          : existing
            ? 'update'
            : 'create';
      auditEvents.push({
        action: mainAction,
        entityType: 'payment',
        entityId: id,
        isDemo,
        summary: {
          memberId: memberIdForMeta,
          subscriptionId: subscriptionIdForAudit,
          amount,
          planPrice: planPriceForAudit,
          beforePaid: beforeSnap?.amountPaid ?? 0,
          afterPaid: afterSnap?.amountPaid ?? amount,
          beforeBalance: beforeSnap?.balanceDue ?? 0,
          afterBalance: afterSnap?.balanceDue ?? Math.max(0, planPriceForAudit - amount),
          paymentStatus:
            afterSnap?.paymentStatus ?? derivePaymentStatus(planPriceForAudit, amount),
          payment_method: paymentMethod,
          note: noteForAudit,
          label,
        },
      });
      if (Math.abs(planPriceForAudit - standardPriceForAudit) > 0.001) {
        auditEvents.push({
          action: 'price_override',
          entityType: 'payment',
          entityId: id,
          isDemo,
          summary: {
            memberId: memberIdForMeta,
            subscriptionId: subscriptionIdForAudit,
            standardPlanPrice: standardPriceForAudit,
            planPrice: planPriceForAudit,
            difference: roundMAD(planPriceForAudit - standardPriceForAudit),
            reason: priceOverrideReason,
          },
        });
      }
    }
  } else {
    auditEvents.push({
      action: existing ? 'update' : 'create',
      entityType: 'expense',
      entityId: id,
      isDemo,
      summary: {
        amount,
        category,
        payment_method: paymentMethod,
        label,
      },
    });
  }

  return { status: 200, existed: Boolean(existing), record: saved, auditEvents };
}

function handleSoftVoid(
  store: StoreShape,
  req: Request,
  role: AccessRole,
  body: Record<string, unknown>
): { status: number; payload: Record<string, unknown> } {
  const entityType = asStr(body.entityType ?? body.targetKind ?? body.type).toLowerCase();
  const id = asStr(body.id).trim();
  const reason = asStr(body.reason ?? body.void_reason).trim().slice(0, 300);

  if (!id) return { status: 400, payload: { ok: false, error: 'Missing record id' } };
  if (!reason) return { status: 400, payload: { ok: false, error: 'Void reason is required' } };

  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);

  if (entityType === 'closeout') {
    if (role !== 'owner') {
      return {
        status: 403,
        payload: { ok: false, error: 'Only OWNER_KEY can void a closed period' },
      };
    }
    const row = store.closeouts.find((c) => c.id === id && c.gym_id === DEFAULT_GYM_ID);
    if (!row) return { status: 404, payload: { ok: false, error: 'Closeout not found' } };
    if (row.voided_at) {
      return { status: 409, payload: { ok: false, error: 'Closeout is already voided' } };
    }
    row.voided_at = now;
    row.voided_by_role = role;
    row.void_reason = reason;
    row.updated_at = now;
    appendAudit(store, req, {
      actorRole: role,
      action: 'void',
      entityType: 'closeout',
      entityId: id,
      isDemo: row.is_demo,
      summary: {
        date: row.date,
        expected_cash: row.expected_cash,
        actual_cash: row.actual_cash,
        variance: row.variance,
        reason,
      },
    });
    return { status: 200, payload: { ok: true, id, record: row } };
  }

  if (entityType === 'transaction' || entityType === 'payment' || entityType === 'expense') {
    const row = store.transactions.find((t) => t.id === id && t.gym_id === DEFAULT_GYM_ID);
    if (!row) return { status: 404, payload: { ok: false, error: 'Transaction not found' } };
    if (row.voided_at) {
      return { status: 409, payload: { ok: false, error: 'Transaction is already voided' } };
    }
    row.voided_at = now;
    row.voided_by_role = role;
    row.void_reason = reason;
    row.updated_at = now;
    if (row.type !== 'expense') {
      const meta = store.paymentMeta[id];
      const memberId = meta ? asFiniteNum(meta.memberId, 0) : 0;
      if (memberId > 0) {
        recomputeAndPersistMemberBalance(store, memberId);
      }
    }
    appendAudit(store, req, {
      actorRole: role,
      action: 'void',
      entityType: row.type,
      entityId: id,
      isDemo: row.is_demo,
      summary: {
        amount: row.amount,
        category: row.category,
        label: row.label,
        occurred_at: row.occurred_at,
        reason,
      },
    });
    return { status: 200, payload: { ok: true, id, record: row } };
  }

  return { status: 400, payload: { ok: false, error: 'Unsupported entity type for void' } };
}

function upsertByNumericId<T extends Record<string, unknown> & { id: number }>(
  list: T[],
  rec: Record<string, unknown>
): { record: T; existed: boolean } {
  const id =
    typeof rec.id === 'number' && Number.isSafeInteger(rec.id) && rec.id > 0 ? rec.id : Date.now();
  const isDemo = Boolean(asBoolInt(rec.isDemo ?? rec.is_demo));
  const demoBatch = isDemo
    ? asStr(rec.demoBatch ?? rec.demo_batch, 'manual').trim().slice(0, 80) || 'manual'
    : null;
  const saved = { ...rec, id, isDemo, demoBatch } as unknown as T;
  const idx = list.findIndex((item) => item.id === id);
  if (idx >= 0) {
    list[idx] = saved;
    return { record: saved, existed: true };
  }
  list.push(saved);
  return { record: saved, existed: false };
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/me', (req: Request, res: Response) => {
    const role = resolveAccessRole(req);
    res.setHeader('Cache-Control', 'no-store');
    if (!role) {
      res.status(401).json({ ok: false, error: 'Invalid or missing access key' });
      return;
    }
    res.json({ ok: true, role });
  });

  app.get('/api/audit', (req: Request, res: Response) => {
    const role = resolveAccessRole(req);
    res.setHeader('Cache-Control', 'no-store');
    if (!role) {
      res.status(401).json({ ok: false, error: 'Invalid or missing access key' });
      return;
    }
    if (role !== 'owner') {
      res.status(403).json({ ok: false, error: 'Audit log is restricted to OWNER_KEY' });
      return;
    }
    const store = readStore();
    const action = asStr(req.query.action).trim().toLowerCase();
    const actorRole = asStr(req.query.role).trim().toLowerCase();
    const isDemoParam = asStr(req.query.is_demo).trim().toLowerCase();
    const from = asStr(req.query.from).trim();
    const to = asStr(req.query.to).trim();
    const rawLimit = Number(req.query.limit || 200);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 500) : 200;

    const logs = store.auditLogs
      .slice()
      .sort((a, b) => b.id - a.id)
      .filter((row) => {
        if (action && action !== 'all' && row.action.toLowerCase() !== action) return false;
        if ((actorRole === 'owner' || actorRole === 'gerant') && row.actor_role !== actorRole)
          return false;
        if ((isDemoParam === '1' || isDemoParam === 'true') && row.is_demo !== 1) return false;
        if ((isDemoParam === '0' || isDemoParam === 'false') && row.is_demo !== 0) return false;
        const day = row.created_at.slice(0, 10);
        if (/^\d{4}-\d{2}-\d{2}$/.test(from) && day < from) return false;
        if (/^\d{4}-\d{2}-\d{2}$/.test(to) && day > to) return false;
        return true;
      })
      .slice(0, limit)
      .map((r) => ({
        id: r.id,
        createdAt: r.created_at,
        actorRole: r.actor_role,
        action: r.action,
        entityType: r.entity_type,
        entityId: r.entity_id,
        isDemo: r.is_demo === 1,
        summaryJson: r.summary_json,
        ipOrUa: r.ip_or_ua,
      }));

    res.json({ ok: true, logs });
  });

  app.all('/api/audit', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(405).json({ ok: false, error: 'Audit log is append-only' });
  });

  // /api/staff — mirrors Cloudflare Pages functions/api/staff.ts
  const normalizeMonthParam = (raw: unknown): string => {
    const trimmed = asStr(raw).trim();
    if (/^\d{4}-\d{2}$/.test(trimmed)) return trimmed;
    return new Date().toISOString().slice(0, 7);
  };

  const formatStaffResponse = (row: StaffRow, paidByStaffId: Map<string, number>) => {
    const monthlySalary = roundMAD(Math.max(0, asFiniteNum(row.monthly_salary, 0)));
    const paidThisMonth = roundMAD(Math.max(0, paidByStaffId.get(String(row.id)) ?? 0));
    const remainingToPay = roundMAD(Math.max(0, monthlySalary - paidThisMonth));
    return {
      id: row.id,
      name: asStr(row.name).trim(),
      role: asStr(row.role).trim(),
      monthlySalary,
      isActive: row.is_active === 1,
      paidThisMonth,
      remainingToPay,
    };
  };

  app.get('/api/staff', (req: Request, res: Response) => {
    const role = resolveAccessRole(req);
    res.setHeader('Cache-Control', 'no-store');
    if (!role) {
      res.status(401).json({ ok: false, error: 'Invalid or missing access key' });
      return;
    }

    const store = readStore();
    const month = normalizeMonthParam(req.query.month);
    const includeInactive = req.query.include_inactive === '1';

    const paidByStaffId = new Map<string, number>();
    for (const tx of store.transactions) {
      if (
        tx.gym_id !== DEFAULT_GYM_ID ||
        tx.voided_at ||
        tx.type !== 'expense' ||
        tx.staff_id === null ||
        tx.staff_id === undefined
      ) {
        continue;
      }
      if (!String(tx.occurred_at || '').startsWith(month)) continue;
      const key = String(tx.staff_id).trim();
      if (!key) continue;
      paidByStaffId.set(key, (paidByStaffId.get(key) ?? 0) + asFiniteNum(tx.amount, 0));
    }

    const staff = store.staff
      .filter((s) => s.gym_id === DEFAULT_GYM_ID && (includeInactive || s.is_active === 1))
      .slice()
      .sort((a, b) => {
        if (includeInactive && a.is_active !== b.is_active) return b.is_active - a.is_active;
        return a.name.localeCompare(b.name) || a.id - b.id;
      })
      .map((s) => formatStaffResponse(s, paidByStaffId));

    res.json({ ok: true, month, staff });
  });

  app.post('/api/staff', (req: Request, res: Response) => {
    const role = resolveAccessRole(req);
    res.setHeader('Cache-Control', 'no-store');
    if (!role) {
      res.status(401).json({ ok: false, error: 'Invalid or missing access key' });
      return;
    }
    if (role !== 'owner') {
      res.status(403).json({ ok: false, error: 'Only OWNER_KEY can create staff members' });
      return;
    }

    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ ok: false, error: 'Invalid JSON payload' });
      return;
    }

    const name = asStr(body.name).trim().slice(0, 120);
    const staffRole = asStr(body.role).trim().slice(0, 80);
    const monthlySalary = roundMAD(asFiniteNum(body.monthly_salary ?? body.monthlySalary, NaN));

    if (!name) {
      res.status(400).json({ ok: false, error: 'Staff name is required' });
      return;
    }
    if (!Number.isFinite(monthlySalary) || monthlySalary < 0) {
      res.status(400).json({ ok: false, error: 'Invalid monthly salary' });
      return;
    }

    const store = readStore();
    const nextId =
      store.staff.length > 0 ? Math.max(...store.staff.map((s) => Number(s.id) || 0)) + 1 : 1;
    const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const created: StaffRow = {
      id: nextId,
      gym_id: DEFAULT_GYM_ID,
      name,
      role: staffRole,
      monthly_salary: monthlySalary,
      is_active: 1,
      created_at: now,
      updated_at: now,
    };
    store.staff.push(created);
    appendAudit(store, req, {
      actorRole: role,
      action: 'create',
      entityType: 'staff',
      entityId: String(nextId),
      isDemo: false,
      summary: { name, role: staffRole, monthlySalary },
    });
    writeStore(store);

    res.status(201).json({ ok: true, staff: formatStaffResponse(created, new Map()) });
  });

  const handleUpdateStaffExpress = (req: Request, res: Response): void => {
    const role = resolveAccessRole(req);
    res.setHeader('Cache-Control', 'no-store');
    if (!role) {
      res.status(401).json({ ok: false, error: 'Invalid or missing access key' });
      return;
    }
    if (role !== 'owner') {
      res.status(403).json({ ok: false, error: 'Only OWNER_KEY can edit staff base salaries' });
      return;
    }

    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ ok: false, error: 'Invalid JSON payload' });
      return;
    }

    const rawId = body.id;
    if (rawId === undefined || rawId === null || String(rawId).trim() === '') {
      res.status(400).json({ ok: false, error: 'Missing staff id' });
      return;
    }
    const targetId = String(rawId).trim();

    const store = readStore();
    const existing = store.staff.find(
      (s) => s.gym_id === DEFAULT_GYM_ID && String(s.id) === targetId
    );
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Staff member not found' });
      return;
    }

    const prevName = existing.name;
    const prevRole = existing.role;
    const prevSalary = existing.monthly_salary;
    let changed = false;
    let nextIsActive: 0 | 1 | undefined;

    if (body.name !== undefined) {
      const name = asStr(body.name).trim().slice(0, 120);
      if (!name) {
        res.status(400).json({ ok: false, error: 'Staff name cannot be empty' });
        return;
      }
      existing.name = name;
      changed = true;
    }
    if (body.role !== undefined) {
      existing.role = asStr(body.role).trim().slice(0, 80);
      changed = true;
    }
    if (body.monthly_salary !== undefined || body.monthlySalary !== undefined) {
      const salary = roundMAD(asFiniteNum(body.monthly_salary ?? body.monthlySalary, NaN));
      if (!Number.isFinite(salary) || salary < 0) {
        res.status(400).json({ ok: false, error: 'Invalid monthly salary' });
        return;
      }
      existing.monthly_salary = salary;
      changed = true;
    }
    if (body.is_active !== undefined || body.isActive !== undefined) {
      const rawActive = body.is_active ?? body.isActive;
      nextIsActive = rawActive === false || rawActive === 0 || rawActive === '0' ? 0 : 1;
      existing.is_active = nextIsActive;
      changed = true;
    }

    if (!changed) {
      res.status(400).json({ ok: false, error: 'No fields provided to update' });
      return;
    }

    existing.updated_at = new Date().toISOString().replace('T', ' ').slice(0, 19);
    appendAudit(store, req, {
      actorRole: role,
      action: nextIsActive === 0 ? 'void' : 'update',
      entityType: 'staff',
      entityId: targetId,
      isDemo: false,
      summary: {
        name: existing.name,
        previousName: prevName,
        role: existing.role,
        previousRole: prevRole,
        monthlySalary: existing.monthly_salary,
        previousMonthlySalary: prevSalary,
        isActive: existing.is_active === 1,
      },
    });
    writeStore(store);

    res.json({ ok: true, staff: formatStaffResponse(existing, new Map()) });
  };

  app.put('/api/staff', handleUpdateStaffExpress);
  app.patch('/api/staff', handleUpdateStaffExpress);

  app.delete('/api/staff', (req: Request, res: Response) => {
    const role = resolveAccessRole(req);
    res.setHeader('Cache-Control', 'no-store');
    if (!role) {
      res.status(401).json({ ok: false, error: 'Invalid or missing access key' });
      return;
    }
    if (role !== 'owner') {
      res
        .status(403)
        .json({ ok: false, error: 'Only OWNER_KEY can remove or deactivate staff members' });
      return;
    }
    res.status(403).json({
      ok: false,
      error:
        'Hard delete is disabled for staff. Use PATCH with is_active = 0 to preserve payroll history.',
    });
  });

  app.post('/api/demo-purge', (req: Request, res: Response) => {
    const role = resolveAccessRole(req);
    res.setHeader('Cache-Control', 'no-store');
    if (!role) {
      res.status(401).json({ ok: false, error: 'Invalid or missing access key' });
      return;
    }
    if (role !== 'owner') {
      res.status(403).json({ ok: false, error: 'Demo purge is restricted to OWNER_KEY' });
      return;
    }
    const body = req.body as { confirmCount?: unknown } | null;
    const store = readStore();
    const counts = computeDemoCounts(store);
    const confirmNum = Number(body?.confirmCount);
    if (!Number.isInteger(confirmNum) || confirmNum !== counts.total) {
      res.status(400).json({
        ok: false,
        error: 'Confirmation count does not match the number of demo records.',
        expectedCount: counts.total,
        demoCounts: counts,
      });
      return;
    }
    if (counts.total === 0) {
      res.json({ ok: true, deleted: counts });
      return;
    }

    const demoTxIds = new Set(
      store.transactions
        .filter((t) => t.gym_id === DEFAULT_GYM_ID && t.is_demo === 1)
        .map((t) => t.id)
    );
    const demoMemberIds = new Set(
      store.members.filter((m) => m.isDemo === true).map((m) => m.id)
    );

    let paymentMetaCleared = 0;
    for (const txId of demoTxIds) {
      if (txId in store.paymentMeta) {
        delete store.paymentMeta[txId];
        paymentMetaCleared++;
      }
    }

    store.checkins = store.checkins.filter(
      (c) => c.isDemo !== true && !(typeof c.memberId === 'number' && demoMemberIds.has(c.memberId))
    );
    store.transactions = store.transactions.filter(
      (t) => !(t.gym_id === DEFAULT_GYM_ID && t.is_demo === 1)
    );
    store.closeouts = store.closeouts.filter(
      (c) => !(c.gym_id === DEFAULT_GYM_ID && c.is_demo === 1)
    );
    store.members = store.members.filter((m) => m.isDemo !== true);

    appendAudit(store, req, {
      actorRole: role,
      action: 'demo_purge',
      entityType: 'demo_batch',
      entityId: null,
      isDemo: true,
      summary: { ...counts, paymentMetaCleared },
    });

    writeStore(store);
    res.json({ ok: true, deleted: counts });
  });

  app.get('/api/sync', (req: Request, res: Response) => {
    const role = resolveAccessRole(req);
    res.setHeader('Cache-Control', 'no-store');
    if (!role) {
      res.status(401).json({ ok: false, error: 'Invalid or missing access key' });
      return;
    }

    const store = readStore();
    const closeouts = store.closeouts
      .filter((c) => c.gym_id === DEFAULT_GYM_ID)
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date) || b.updated_at.localeCompare(a.updated_at));
    const transactions = store.transactions
      .filter((tx) => tx.gym_id === DEFAULT_GYM_ID)
      .slice()
      .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
    const checkins = store.checkins
      .slice()
      .sort((a, b) => asStr(b.checkedInAt).localeCompare(asStr(a.checkedInAt)));

    const rawFloat = Number(store.settings.openingFloatMAD);
    const openingFloatMAD = Number.isFinite(rawFloat) && rawFloat >= 0 ? rawFloat : 0;

    res.json({
      ok: true,
      gymId: DEFAULT_GYM_ID,
      closeouts,
      transactions,
      sportsPlans: store.sportsPlans.slice().sort((a, b) => a.id - b.id),
      members: store.members.slice().sort((a, b) => a.id - b.id),
      checkins,
      paymentMeta: store.paymentMeta,
      openingFloatMAD,
      demoCounts: computeDemoCounts(store),
    });
  });

  app.patch('/api/sync', (req: Request, res: Response) => {
    const role = resolveAccessRole(req);
    res.setHeader('Cache-Control', 'no-store');
    if (!role) {
      res.status(401).json({ ok: false, error: 'Invalid or missing access key' });
      return;
    }
    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ ok: false, error: 'Invalid JSON payload' });
      return;
    }
    const store = readStore();
    const result = handleSoftVoid(store, req, role, body);
    if (result.status === 200) writeStore(store);
    res.status(result.status).json(result.payload);
  });

  app.post('/api/sync', (req: Request, res: Response) => {
    const role = resolveAccessRole(req);
    res.setHeader('Cache-Control', 'no-store');
    if (!role) {
      res.status(401).json({ ok: false, error: 'Invalid or missing access key' });
      return;
    }

    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ ok: false, error: 'Invalid JSON payload' });
      return;
    }

    const store = readStore();
    const kind = asStr(body.kind).toLowerCase();

    try {
      if (kind === 'export_log') {
        const rawExport = asStr(body.exportType).toLowerCase();
        const action =
          rawExport === 'excel_export' || rawExport === 'csv_export' ? rawExport : 'json_export';
        appendAudit(store, req, {
          actorRole: role,
          action,
          entityType: 'export',
          entityId: new Date().toISOString().slice(0, 10),
          isDemo: false,
          summary:
            body.summary && typeof body.summary === 'object'
              ? (body.summary as Record<string, unknown>)
              : {},
        });
        writeStore(store);
        res.json({ ok: true, logged: action });
        return;
      }

      if (kind === 'void') {
        const result = handleSoftVoid(store, req, role, body);
        if (result.status === 200) writeStore(store);
        res.status(result.status).json(result.payload);
        return;
      }

      if (role !== 'gerant') {
        res.status(403).json({ ok: false, error: 'Owner account is read-only' });
        return;
      }

      if (kind === 'closeout' || (body.closeout && typeof body.closeout === 'object')) {
        const target = (body.record ?? body.closeout) as Record<string, unknown>;
        const result = upsertCloseout(store, target, role);
        if (result.status !== 200 || !result.record) {
          res.status(result.status).json({ ok: false, error: result.error });
          return;
        }
        appendAudit(store, req, {
          actorRole: role,
          action: 'closeout',
          entityType: 'closeout',
          entityId: result.record.id,
          isDemo: result.record.is_demo,
          summary: {
            date: result.record.date,
            expected_cash: result.record.expected_cash,
            actual_cash: result.record.actual_cash,
            variance: result.record.variance,
          },
        });
        writeStore(store);
        res.json({ ok: true, record: result.record, closeout: result.record });
        return;
      }

      if (kind === 'transaction' || (body.transaction && typeof body.transaction === 'object')) {
        const target = (body.record ?? body.transaction) as Record<string, unknown>;
        const result = upsertTransaction(store, target);
        if (result.status !== 200 || !result.record) {
          res.status(result.status).json({
            ok: false,
            error: result.error,
            ...(result.availableBalance !== undefined
              ? { availableBalance: result.availableBalance }
              : {}),
          });
          return;
        }
        for (const evt of result.auditEvents ?? []) {
          appendAudit(store, req, {
            actorRole: role,
            action: evt.action,
            entityType: evt.entityType,
            entityId: evt.entityId,
            isDemo: evt.isDemo,
            summary: evt.summary,
          });
        }
        writeStore(store);
        res.json({ ok: true, record: result.record, transaction: result.record });
        return;
      }

      if (kind === 'member' && body.record && typeof body.record === 'object') {
        const incoming = body.record as Record<string, unknown>;
        const existingMember =
          typeof incoming.id === 'number'
            ? store.members.find((m) => m.id === incoming.id)
            : undefined;
        const mergedIncoming = existingMember
          ? {
              ...incoming,
              planPrice: existingMember.planPrice ?? incoming.planPrice ?? 0,
              amountPaid: existingMember.amountPaid ?? incoming.amountPaid ?? 0,
              balanceDue: existingMember.balanceDue ?? incoming.balanceDue ?? 0,
              paymentStatus: existingMember.paymentStatus ?? incoming.paymentStatus ?? 'PAID',
              activeSubscriptionId:
                existingMember.activeSubscriptionId ?? incoming.activeSubscriptionId ?? null,
            }
          : incoming;
        const { record, existed } = upsertByNumericId(store.members, mergedIncoming);
        appendAudit(store, req, {
          actorRole: role,
          action: existed ? 'update' : 'create',
          entityType: 'member',
          entityId: record.id,
          isDemo: record.isDemo,
          summary: { memberCode: record.memberCode, fullName: record.fullName },
        });
        writeStore(store);
        res.json({ ok: true, record });
        return;
      }

      if (kind === 'checkin' && body.record && typeof body.record === 'object') {
        const rec = body.record as Record<string, unknown>;
        const memberId = asFiniteNum(rec.memberId, 0);
        if (!memberExists(store, memberId)) {
          res.status(400).json({ ok: false, error: 'Referenced member does not exist' });
          return;
        }
        const { record } = upsertByNumericId(store.checkins, rec);
        appendAudit(store, req, {
          actorRole: role,
          action: 'create',
          entityType: 'checkin',
          entityId: record.id,
          isDemo: record.isDemo,
          summary: {
            memberId,
            memberCode: record.memberCode,
            fullName: record.fullName,
            wasExpired: Boolean(record.wasExpired),
          },
        });
        writeStore(store);
        res.json({ ok: true, record });
        return;
      }

      if (kind === 'sport_plan' && body.record && typeof body.record === 'object') {
        const { record, existed } = upsertByNumericId(
          store.sportsPlans,
          body.record as Record<string, unknown>
        );
        appendAudit(store, req, {
          actorRole: role,
          action: existed ? 'update' : 'create',
          entityType: 'sport_plan',
          entityId: record.id,
          isDemo: false,
          summary: { nameFr: record.nameFr, monthlyPriceMAD: record.monthlyPriceMAD },
        });
        writeStore(store);
        res.json({ ok: true, record });
        return;
      }

      if (kind === 'setting') {
        const key = asStr(body.key).trim();
        if (!key) {
          res.status(400).json({ ok: false, error: 'Setting key required' });
          return;
        }
        store.settings[key] = body.value ?? null;
        appendAudit(store, req, {
          actorRole: role,
          action: 'update',
          entityType: 'setting',
          entityId: key,
          isDemo: false,
          summary: { key, value: body.value ?? null },
        });
        writeStore(store);
        res.json({ ok: true, key, value: body.value ?? null });
        return;
      }

      const closeoutsInput = Array.isArray(body.closeouts)
        ? (body.closeouts as Array<Record<string, unknown>>)
        : [];
      const transactionsInput = Array.isArray(body.transactions)
        ? (body.transactions as Array<Record<string, unknown>>)
        : [];

      if (closeoutsInput.length === 0 && transactionsInput.length === 0) {
        res.status(400).json({ ok: false, error: 'No valid record supplied' });
        return;
      }

      const savedCloseouts: CloseoutRow[] = [];
      for (const c of closeoutsInput) {
        if (c && typeof c === 'object') {
          const result = upsertCloseout(store, c, role);
          if (result.status !== 200 || !result.record) {
            res.status(result.status).json({ ok: false, error: result.error });
            return;
          }
          savedCloseouts.push(result.record);
        }
      }

      const savedTransactions: TransactionRow[] = [];
      for (const t of transactionsInput) {
        if (t && typeof t === 'object') {
          const result = upsertTransaction(store, t);
          if (result.status !== 200 || !result.record) {
            res.status(result.status).json({
              ok: false,
              error: result.error,
              ...(result.availableBalance !== undefined
                ? { availableBalance: result.availableBalance }
                : {}),
            });
            return;
          }
          savedTransactions.push(result.record);
        }
      }

      appendAudit(store, req, {
        actorRole: role,
        action: 'update',
        entityType: 'batch',
        entityId: null,
        isDemo: false,
        summary: {
          closeouts: savedCloseouts.length,
          transactions: savedTransactions.length,
        },
      });
      writeStore(store);
      res.json({
        ok: true,
        closeouts: savedCloseouts.length,
        transactions: savedTransactions.length,
        records: { closeouts: savedCloseouts, transactions: savedTransactions },
      });
    } catch (err) {
      console.error('[server] POST /api/sync error:', err);
      res.status(500).json({ ok: false, error: 'Database write error' });
    }
  });

  app.delete('/api/sync', (req: Request, res: Response) => {
    const role = resolveAccessRole(req);
    res.setHeader('Cache-Control', 'no-store');
    if (!role) {
      res.status(401).json({ ok: false, error: 'Invalid or missing access key' });
      return;
    }
    if (role !== 'owner') {
      res.status(403).json({
        ok: false,
        error: 'Hard delete is disabled for gerant. Use soft-void with a reason instead.',
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const id = asStr(req.query.id ?? body.id).trim();
    const kind = asStr(req.query.kind ?? req.query.type ?? body.kind ?? body.type).toLowerCase();

    if (!id) {
      res.status(400).json({ ok: false, error: 'Missing record id' });
      return;
    }

    if (
      kind === 'closeout' ||
      kind === 'transaction' ||
      kind === 'payment' ||
      kind === 'expense' ||
      !kind
    ) {
      res.status(403).json({
        ok: false,
        error: 'Financial records cannot be hard-deleted. Use soft-void or demo purge.',
      });
      return;
    }

    const store = readStore();
    if (kind === 'member') {
      const numericId = Number(id);
      if (!Number.isSafeInteger(numericId)) {
        res.status(400).json({ ok: false, error: 'Invalid member id' });
        return;
      }
      const existing = store.members.find((m) => m.id === numericId);
      if (!existing) {
        res.status(404).json({ ok: false, error: 'Member not found' });
        return;
      }
      if (existing.isDemo !== true) {
        res.status(403).json({
          ok: false,
          error: 'Only demo/training members can be permanently deleted.',
        });
        return;
      }
      store.members = store.members.filter((m) => m.id !== numericId);
      store.checkins = store.checkins.filter((c) => c.memberId !== numericId);
      appendAudit(store, req, {
        actorRole: role,
        action: 'demo_purge',
        entityType: 'member',
        entityId: numericId,
        isDemo: true,
        summary: { memberCode: existing.memberCode },
      });
      writeStore(store);
      res.json({ ok: true, id, deleted: true });
      return;
    }

    if (kind === 'sport_plan') {
      const numericId = Number(id);
      if (!Number.isSafeInteger(numericId)) {
        res.status(400).json({ ok: false, error: 'Invalid sport plan id' });
        return;
      }
      store.sportsPlans = store.sportsPlans.filter((sp) => sp.id !== numericId);
      appendAudit(store, req, {
        actorRole: role,
        action: 'void',
        entityType: 'sport_plan',
        entityId: numericId,
        isDemo: false,
        summary: { removedPlanId: numericId },
      });
      writeStore(store);
      res.json({ ok: true, id, deleted: true });
      return;
    }

    res.status(400).json({ ok: false, error: 'Unsupported delete kind' });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    process.env.DISABLE_HMR = 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });

    // HMR is disabled in preview; replace /@vite/client so it never tries to open a dead WebSocket.
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`
const styleMap = new Map();
export function updateStyle(id, content) {
  let style = styleMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    styleMap.set(id, style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = styleMap.get(id);
  if (style) {
    style.remove();
    styleMap.delete(id);
  }
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const [pathname, searchAndHash = ''] = url.split('?');
  const [search = '', hash = ''] = searchAndHash.split('#');
  return pathname + '?' + queryToInject + (search ? '&' + search : '') + (hash ? '#' + hash : '');
}
export function createHotContext() {
  const data = {};
  return {
    get data() { return data; },
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`[akhlij] server running on http://0.0.0.0:${port}`);
  });
}

void startServer();
