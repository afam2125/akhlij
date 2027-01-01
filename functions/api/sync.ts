import {
  appendAuditLog,
  asBoolInt,
  asFiniteNum,
  asStr,
  DEFAULT_GYM_ID,
  ensureSchema,
  getDemoCounts,
  type GymEnv,
  json,
  resolveAccessRole,
} from "./_helpers";

function parseJsonRowsWithDemo<T extends Record<string, unknown>>(rows: unknown): T[] {
  if (!Array.isArray(rows)) return [];
  const out: T[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const rec = row as Record<string, unknown>;
    const raw = rec.data_json;
    if (typeof raw !== "string") continue;
    try {
      const parsed = JSON.parse(raw) as T;
      const isDemo =
        rec.is_demo === 1 || rec.is_demo === true || parsed.isDemo === true;
      const demoBatch =
        typeof rec.demo_batch === "string"
          ? rec.demo_batch
          : typeof parsed.demoBatch === "string"
            ? parsed.demoBatch
            : null;
      out.push({ ...parsed, isDemo, demoBatch });
    } catch {
      // skip malformed row
    }
  }
  return out;
}

interface AuxColumnsShape {
  checked: boolean;
  hasMemberInsurance: boolean;
  hasTxStaffId: boolean;
}

let cachedAuxCols: AuxColumnsShape | null = null;

async function inspectAuxColumns(db: D1Database): Promise<AuxColumnsShape> {
  if (cachedAuxCols?.checked) return cachedAuxCols;
  let hasMemberInsurance = false;
  let hasTxStaffId = false;
  try {
    const [mInfo, tInfo] = await Promise.all([
      db.prepare("PRAGMA table_info(gym_members)").all<{ name: string }>(),
      db.prepare("PRAGMA table_info(transactions)").all<{ name: string }>(),
    ]);
    hasMemberInsurance = (Array.isArray(mInfo.results) ? mInfo.results : []).some(
      (c) => String(c.name || "").toLowerCase() === "insurance_paid_until"
    );
    hasTxStaffId = (Array.isArray(tInfo.results) ? tInfo.results : []).some(
      (c) => String(c.name || "").toLowerCase() === "staff_id"
    );
    cachedAuxCols = { checked: true, hasMemberInsurance, hasTxStaffId };
    return cachedAuxCols;
  } catch (err) {
    console.warn("[api/sync] PRAGMA inspectAuxColumns failed:", err);
    return { checked: false, hasMemberInsurance, hasTxStaffId };
  }
}

function normalizeDateOnly(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(trimmed);
  return match ? match[1] : null;
}

function normalizeStaffId(raw: unknown): number | string | null {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw === "number") {
    return Number.isSafeInteger(raw) && raw > 0 ? raw : null;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (/^\d+$/.test(trimmed)) {
      const num = Number(trimmed);
      if (Number.isSafeInteger(num) && num > 0) return num;
    }
    return trimmed.slice(0, 80);
  }
  return null;
}

function parseMemberRowsWithMeta(rows: unknown): Record<string, unknown>[] {
  if (!Array.isArray(rows)) return [];
  const out: Record<string, unknown>[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const rec = row as Record<string, unknown>;
    const raw = rec.data_json;
    if (typeof raw !== "string") continue;
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const isDemo =
        rec.is_demo === 1 || rec.is_demo === true || parsed.isDemo === true;
      const demoBatch =
        typeof rec.demo_batch === "string"
          ? rec.demo_batch
          : typeof parsed.demoBatch === "string"
            ? parsed.demoBatch
            : null;
      const planPrice =
        rec.plan_price !== undefined && rec.plan_price !== null
          ? asFiniteNum(rec.plan_price, asFiniteNum(parsed.planPrice, 0))
          : asFiniteNum(parsed.planPrice, 0);
      const amountPaid =
        rec.amount_paid !== undefined && rec.amount_paid !== null
          ? asFiniteNum(rec.amount_paid, asFiniteNum(parsed.amountPaid, 0))
          : asFiniteNum(parsed.amountPaid, 0);
      const balanceDue =
        rec.balance_due !== undefined && rec.balance_due !== null
          ? Math.max(0, asFiniteNum(rec.balance_due, asFiniteNum(parsed.balanceDue, 0)))
          : Math.max(0, asFiniteNum(parsed.balanceDue, 0));
      const rawStatus = asStr(rec.payment_status || parsed.paymentStatus, "PAID").toUpperCase();
      const paymentStatus =
        rawStatus === "UNPAID" || rawStatus === "PARTIAL" ? rawStatus : "PAID";
      const insurancePaidUntil = normalizeDateOnly(
        rec.insurance_paid_until ?? parsed.insurancePaidUntil ?? parsed.insurance_paid_until
      );
      out.push({
        ...parsed,
        isDemo,
        demoBatch,
        planPrice,
        amountPaid,
        balanceDue,
        paymentStatus,
        insurancePaidUntil,
      });
    } catch {
      // skip malformed row
    }
  }
  return out;
}

// GET /api/sync — single source of truth from Cloudflare D1 (akhlij-db)
export const onRequestGet: PagesFunction<GymEnv> = async ({ request, env }) => {
  const role = resolveAccessRole(request, env);
  if (!role) {
    return json({ ok: false, error: "Invalid or missing access key" }, 401);
  }

  try {
    await ensureSchema(env.DB);
    const gymId = DEFAULT_GYM_ID;

    const [closeoutsRes, transactionsRes] = await Promise.all([
      env.DB.prepare(
        "SELECT * FROM closeouts WHERE gym_id = ? ORDER BY date DESC, updated_at DESC"
      )
        .bind(gymId)
        .all(),
      env.DB.prepare(
        "SELECT * FROM transactions WHERE gym_id = ? ORDER BY occurred_at DESC"
      )
        .bind(gymId)
        .all(),
    ]);

    let sportsPlans: unknown[] = [];
    let members: unknown[] = [];
    let checkins: unknown[] = [];
    let paymentMeta: Record<string, unknown> = {};
    let openingFloatMAD = 0;

    try {
      const auxCols = await inspectAuxColumns(env.DB);
      const memberSelectSql = auxCols.hasMemberInsurance
        ? "SELECT data_json, is_demo, demo_batch, plan_price, amount_paid, balance_due, payment_status, insurance_paid_until FROM gym_members WHERE gym_id = ? ORDER BY id ASC"
        : "SELECT data_json, is_demo, demo_batch, plan_price, amount_paid, balance_due, payment_status FROM gym_members WHERE gym_id = ? ORDER BY id ASC";
      const [plansRes, membersRes, checkinsRes, metaRes, settingRes] = await Promise.all([
        env.DB.prepare(
          "SELECT data_json FROM gym_sports_plans WHERE gym_id = ? ORDER BY id ASC"
        )
          .bind(gymId)
          .all(),
        env.DB.prepare(memberSelectSql)
          .bind(gymId)
          .all(),
        env.DB.prepare(
          "SELECT data_json, is_demo, demo_batch FROM gym_checkins WHERE gym_id = ? ORDER BY checked_in_at DESC"
        )
          .bind(gymId)
          .all(),
        env.DB.prepare(
          "SELECT tx_id, data_json FROM gym_payment_meta WHERE gym_id = ?"
        )
          .bind(gymId)
          .all(),
        env.DB.prepare(
          "SELECT value_json FROM gym_settings WHERE gym_id = ? AND key = ?"
        )
          .bind(gymId, "openingFloatMAD")
          .first<{ value_json: string }>(),
      ]);

      sportsPlans = Array.isArray(plansRes.results)
        ? plansRes.results
            .map((r) => {
              const raw = (r as Record<string, unknown>)?.data_json;
              if (typeof raw !== "string") return null;
              try {
                return JSON.parse(raw);
              } catch {
                return null;
              }
            })
            .filter(Boolean)
        : [];
      members = parseMemberRowsWithMeta(membersRes.results);
      checkins = parseJsonRowsWithDemo(checkinsRes.results);

      if (Array.isArray(metaRes.results)) {
        for (const r of metaRes.results) {
          if (!r || typeof r !== "object") continue;
          const row = r as Record<string, unknown>;
          if (typeof row.tx_id === "string" && typeof row.data_json === "string") {
            try {
              paymentMeta[row.tx_id] = JSON.parse(row.data_json);
            } catch {
              // skip invalid JSON
            }
          }
        }
      }

      if (settingRes && typeof settingRes.value_json === "string") {
        const parsed = JSON.parse(settingRes.value_json);
        const num = Number(parsed);
        if (Number.isFinite(num) && num >= 0) openingFloatMAD = num;
      }
    } catch {
      // Optional aux tables unavailable — closeouts & transactions remain intact
    }

    const demoCounts = await getDemoCounts(env.DB, gymId);

    return json({
      ok: true,
      gymId,
      closeouts: Array.isArray(closeoutsRes.results) ? closeoutsRes.results : [],
      transactions: Array.isArray(transactionsRes.results) ? transactionsRes.results : [],
      sportsPlans,
      members,
      checkins,
      paymentMeta,
      openingFloatMAD,
      demoCounts,
    });
  } catch (err) {
    console.error("[api/sync] GET failed:", err);
    return json({ ok: false, error: "Database read error" }, 500);
  }
};

interface CloseoutBody {
  id?: unknown;
  date?: unknown;
  opening_float?: unknown;
  cash_payments?: unknown;
  expenses?: unknown;
  expected_cash?: unknown;
  actual_cash?: unknown;
  variance?: unknown;
  notes?: unknown;
  is_demo?: unknown;
  isDemo?: unknown;
  demo_batch?: unknown;
  demoBatch?: unknown;
}

interface TransactionBody {
  id?: unknown;
  type?: unknown;
  category?: unknown;
  amount?: unknown;
  payment_method?: unknown;
  payment_type?: unknown;
  paymentType?: unknown;
  label?: unknown;
  occurred_at?: unknown;
  staff_id?: unknown;
  staffId?: unknown;
  meta?: unknown;
  is_demo?: unknown;
  isDemo?: unknown;
  demo_batch?: unknown;
  demoBatch?: unknown;
}

type MemberPaymentStatus = "PAID" | "PARTIAL" | "UNPAID";
type PaymentType = "FULL" | "PARTIAL" | "BALANCE_SETTLEMENT";

function roundMAD(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function derivePaymentStatus(planPrice: number, amountPaid: number): MemberPaymentStatus {
  const balanceDue = Math.max(0, roundMAD(planPrice - amountPaid));
  if (planPrice > 0 && amountPaid <= 0) return "UNPAID";
  if (balanceDue > 0) return "PARTIAL";
  return "PAID";
}

interface MemberBalanceSnapshot {
  subscriptionId: string | null;
  planPrice: number;
  amountPaid: number;
  balanceDue: number;
  paymentStatus: MemberPaymentStatus;
}

async function computeMemberBalance(
  db: D1Database,
  gymId: string,
  memberId: number
): Promise<MemberBalanceSnapshot> {
  const txRes = await db
    .prepare(
      `SELECT t.id, t.amount, t.occurred_at, t.voided_at, t.payment_type, m.data_json AS meta_json
       FROM transactions t
       LEFT JOIN gym_payment_meta m ON m.tx_id = t.id AND m.gym_id = t.gym_id
       WHERE t.gym_id = ? AND lower(t.type) != 'expense' AND t.voided_at IS NULL`
    )
    .bind(gymId)
    .all<{
      id: string;
      amount: number;
      occurred_at: string;
      voided_at: string | null;
      payment_type: string | null;
      meta_json: string | null;
    }>();

  const rows = Array.isArray(txRes.results) ? txRes.results : [];
  const memberTxs: Array<{
    id: string;
    amount: number;
    occurredAt: string;
    paymentType: string;
    meta: Record<string, unknown>;
  }> = [];

  for (const r of rows) {
    if (!r.meta_json) continue;
    try {
      const meta = JSON.parse(r.meta_json) as Record<string, unknown>;
      if (meta.isInsurance === true || meta.kind === "insurance") continue;
      if (asFiniteNum(meta.memberId, 0) !== memberId) continue;
      memberTxs.push({
        id: r.id,
        amount: Math.max(0, asFiniteNum(r.amount, 0)),
        occurredAt: asStr(r.occurred_at),
        paymentType: asStr(r.payment_type || meta.paymentType, "FULL").toUpperCase(),
        meta,
      });
    } catch {
      // skip invalid JSON
    }
  }

  if (memberTxs.length === 0) {
    return {
      subscriptionId: null,
      planPrice: 0,
      amountPaid: 0,
      balanceDue: 0,
      paymentStatus: "PAID",
    };
  }

  // Latest active root subscription payment (FULL or PARTIAL)
  const rootPayments = memberTxs
    .filter((tx) => tx.paymentType !== "BALANCE_SETTLEMENT")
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

  // Sum all non-voided transactions belonging to this active subscription
  const linkedSum = memberTxs
    .filter((tx) => {
      const txSubId = asStr(tx.meta.subscriptionId).trim() || tx.id;
      return txSubId === subId;
    })
    .reduce((sum, tx) => sum + tx.amount, 0);

  const amountPaid = roundMAD(linkedSum);
  const balanceDue = Math.max(0, roundMAD(planPrice - amountPaid));
  const paymentStatus = derivePaymentStatus(planPrice, amountPaid);

  return {
    subscriptionId: subId,
    planPrice,
    amountPaid,
    balanceDue,
    paymentStatus,
  };
}

async function recomputeAndPersistMemberBalance(
  db: D1Database,
  gymId: string,
  memberId: number
): Promise<MemberBalanceSnapshot | null> {
  if (!Number.isSafeInteger(memberId) || memberId <= 0) return null;
  const row = await db
    .prepare("SELECT data_json FROM gym_members WHERE id = ? AND gym_id = ?")
    .bind(memberId, gymId)
    .first<{ data_json: string }>();
  if (!row) return null;

  const snap = await computeMemberBalance(db, gymId, memberId);
  let nextJson = row.data_json;
  try {
    const parsed = JSON.parse(row.data_json) as Record<string, unknown>;
    nextJson = JSON.stringify({
      ...parsed,
      planPrice: snap.planPrice,
      amountPaid: snap.amountPaid,
      balanceDue: snap.balanceDue,
      paymentStatus: snap.paymentStatus,
      activeSubscriptionId: snap.subscriptionId,
    });
  } catch {
    // keep existing JSON
  }

  await db
    .prepare(
      `UPDATE gym_members
       SET plan_price = ?, amount_paid = ?, balance_due = ?, payment_status = ?, data_json = ?, updated_at = datetime('now')
       WHERE id = ? AND gym_id = ?`
    )
    .bind(
      snap.planPrice,
      snap.amountPaid,
      snap.balanceDue,
      snap.paymentStatus,
      nextJson,
      memberId,
      gymId
    )
    .run();

  return snap;
}

async function memberExists(db: D1Database, gymId: string, memberId: number): Promise<boolean> {
  if (!Number.isSafeInteger(memberId) || memberId <= 0) return false;
  const row = await db
    .prepare("SELECT id FROM gym_members WHERE id = ? AND gym_id = ?")
    .bind(memberId, gymId)
    .first<{ id: number }>();
  return Boolean(row && row.id === memberId);
}

async function upsertCloseout(
  db: D1Database,
  gymId: string,
  c: CloseoutBody,
  role: "owner" | "gerant"
): Promise<{ status: number; error?: string; record?: unknown; existed?: boolean }> {
  const id = asStr(c.id).trim() || `closeout-${Date.now()}`;
  const date = asStr(c.date).trim() || new Date().toISOString().slice(0, 10);

  // Prevent gerant from overwriting an already-closed period (same id or same active date)
  const existingById = await db
    .prepare("SELECT id, date, voided_at FROM closeouts WHERE id = ? AND gym_id = ?")
    .bind(id, gymId)
    .first<{ id: string; date: string; voided_at: string | null }>();

  const existingByDate = await db
    .prepare(
      "SELECT id, date, voided_at FROM closeouts WHERE gym_id = ? AND date = ? AND voided_at IS NULL AND id != ?"
    )
    .bind(gymId, date, id)
    .first<{ id: string; date: string; voided_at: string | null }>();

  if (role === "gerant" && (existingById || existingByDate)) {
    return {
      status: 403,
      error: "Closed period cannot be modified by gerant",
    };
  }

  const openingFloat = asFiniteNum(c.opening_float, 0);
  const cashPayments = asFiniteNum(c.cash_payments, 0);
  const expenses = asFiniteNum(c.expenses, 0);
  const expectedCash = asFiniteNum(c.expected_cash, openingFloat + cashPayments - expenses);
  const actualCash = asFiniteNum(c.actual_cash, 0);
  const variance = asFiniteNum(c.variance, actualCash - expectedCash);
  const notes = asStr(c.notes, "").slice(0, 500);
  const isDemo = asBoolInt(c.is_demo ?? c.isDemo);
  const demoBatch = isDemo
    ? asStr(c.demo_batch ?? c.demoBatch, "manual").trim().slice(0, 80) || "manual"
    : null;

  await db
    .prepare(
      `INSERT OR REPLACE INTO closeouts
       (id, gym_id, date, opening_float, cash_payments, expenses, expected_cash, actual_cash, variance, notes, is_demo, demo_batch, voided_at, voided_by_role, void_reason, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, datetime('now'))`
    )
    .bind(
      id,
      gymId,
      date,
      openingFloat,
      cashPayments,
      expenses,
      expectedCash,
      actualCash,
      variance,
      notes,
      isDemo,
      demoBatch
    )
    .run();

  const saved = await db
    .prepare("SELECT * FROM closeouts WHERE id = ? AND gym_id = ?")
    .bind(id, gymId)
    .first();

  return {
    status: 200,
    existed: Boolean(existingById),
    record: saved ?? {
      id,
      gym_id: gymId,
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
    },
  };
}

interface UpsertTransactionResult {
  status: number;
  error?: string;
  availableBalance?: number;
  record?: unknown;
  existed?: boolean;
  auditEvents?: Array<{
    action: string;
    entityType: string;
    entityId: string;
    isDemo: 0 | 1;
    summary: Record<string, unknown>;
  }>;
}

async function computeAvailableCaisseBalance(
  db: D1Database,
  gymId: string
): Promise<number> {
  let openingFloat = 0;
  try {
    const settingRes = await db
      .prepare("SELECT value_json FROM gym_settings WHERE gym_id = ? AND key = ?")
      .bind(gymId, "openingFloatMAD")
      .first<{ value_json: string }>();
    if (settingRes && typeof settingRes.value_json === "string") {
      const parsed = JSON.parse(settingRes.value_json);
      const num = Number(parsed);
      if (Number.isFinite(num) && num >= 0) openingFloat = num;
    }
  } catch {
    // fallback to 0 if setting table is empty
  }

  const agg = await db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN lower(type) != 'expense' AND lower(COALESCE(payment_method, 'cash')) = 'cash' THEN amount ELSE 0 END), 0) AS cash_in,
         COALESCE(SUM(CASE WHEN lower(type) = 'expense' THEN amount ELSE 0 END), 0) AS cash_out
       FROM transactions
       WHERE gym_id = ?
         AND is_demo = 0
         AND voided_at IS NULL`
    )
    .bind(gymId)
    .first<{ cash_in: unknown; cash_out: unknown }>();

  const cashIn = asFiniteNum(agg?.cash_in, 0);
  const cashOut = asFiniteNum(agg?.cash_out, 0);
  return roundMAD(openingFloat + cashIn - cashOut);
}

async function upsertTransaction(
  db: D1Database,
  gymId: string,
  t: TransactionBody
): Promise<UpsertTransactionResult> {
  const rawType = asStr(t.type).toLowerCase();
  const type: "payment" | "expense" = rawType === "expense" ? "expense" : "payment";
  const id = asStr(t.id).trim() || `${type}-${Date.now()}`;
  const amount = roundMAD(asFiniteNum(t.amount, NaN));
  if (!Number.isFinite(amount) || amount < 0) {
    return { status: 400, error: "Invalid transaction amount (cannot be negative)" };
  }

  const existing = await db
    .prepare("SELECT id, type, amount, is_demo, voided_at FROM transactions WHERE id = ? AND gym_id = ?")
    .bind(id, gymId)
    .first<{
      id: string;
      type: string;
      amount: number;
      is_demo: number;
      voided_at: string | null;
    }>();

  if (existing && existing.voided_at) {
    return {
      status: 409,
      error: "Voided transactions cannot be modified",
    };
  }

  const category = asStr(t.category, "").slice(0, 120);
  const paymentMethod = asStr(t.payment_method, "cash").slice(0, 40);
  const label = asStr(t.label, "").slice(0, 300);
  const occurredAt = asStr(t.occurred_at).trim() || new Date().toISOString().slice(0, 19);
  const isDemo = asBoolInt(t.is_demo ?? t.isDemo);
  const demoBatch = isDemo
    ? asStr(t.demo_batch ?? t.demoBatch, "manual").trim().slice(0, 80) || "manual"
    : null;

  if (type === "expense" && isDemo === 0) {
    const baseAvailable = await computeAvailableCaisseBalance(db, gymId);
    const prevAmount =
      existing &&
      String(existing.type || "").toLowerCase() === "expense" &&
      asBoolInt(existing.is_demo) === 0 &&
      !existing.voided_at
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

  let paymentType: PaymentType = "FULL";
  let metaToStore: Record<string, unknown> | null = null;
  let memberIdForMeta = 0;
  let beforeSnap: MemberBalanceSnapshot | null = null;
  let planPriceForAudit = amount;
  let standardPriceForAudit = amount;
  let priceOverrideReason = "";
  let noteForAudit = "";
  let subscriptionIdForAudit = "";

  if (type === "payment" && t.meta && typeof t.meta === "object") {
    const meta = { ...(t.meta as Record<string, unknown>) };
    memberIdForMeta = asFiniteNum(meta.memberId, 0);
    if (memberIdForMeta > 0) {
      const exists = await memberExists(db, gymId, memberIdForMeta);
      if (!exists) {
        return {
          status: 400,
          error: "Referenced member does not exist",
        };
      }
      beforeSnap = await computeMemberBalance(db, gymId, memberIdForMeta);
    }

    const rawPaymentType = asStr(t.payment_type ?? t.paymentType ?? meta.paymentType, "").toUpperCase();
    noteForAudit = asStr(meta.notes).trim().slice(0, 300);
    priceOverrideReason = asStr(meta.priceOverrideReason).trim().slice(0, 300);

    if (rawPaymentType === "BALANCE_SETTLEMENT") {
      paymentType = "BALANCE_SETTLEMENT";
      if (memberIdForMeta <= 0 || !beforeSnap) {
        return { status: 400, error: "Member required for balance settlement" };
      }
      if (amount <= 0) {
        return { status: 400, error: "Installment amount must be greater than 0" };
      }
      if (beforeSnap.balanceDue <= 0) {
        return { status: 400, error: "This subscription has no remaining balance due" };
      }
      if (amount > beforeSnap.balanceDue + 0.001) {
        return {
          status: 400,
          error: `Amount exceeds remaining balance due (${beforeSnap.balanceDue} MAD)`,
        };
      }
      subscriptionIdForAudit =
        asStr(meta.subscriptionId).trim() || beforeSnap.subscriptionId || id;
      planPriceForAudit = beforeSnap.planPrice;
      standardPriceForAudit = beforeSnap.planPrice;
      meta.paymentType = paymentType;
      meta.subscriptionId = subscriptionIdForAudit;
      meta.planPriceMAD = beforeSnap.planPrice;
    } else {
      const rawPlanPrice = meta.planPriceMAD;
      const planPrice =
        rawPlanPrice !== undefined && rawPlanPrice !== null && rawPlanPrice !== ""
          ? roundMAD(asFiniteNum(rawPlanPrice, NaN))
          : amount;
      if (!Number.isFinite(planPrice) || planPrice < 0) {
        return { status: 400, error: "Invalid plan price" };
      }
      if (amount > planPrice + 0.001) {
        return {
          status: 400,
          error: `Paid amount cannot exceed subscription price (${planPrice} MAD)`,
        };
      }
      const rawStd = meta.standardPlanPriceMAD;
      const standardPrice =
        rawStd !== undefined && rawStd !== null && rawStd !== ""
          ? roundMAD(asFiniteNum(rawStd, planPrice))
          : planPrice;

      if (Math.abs(planPrice - standardPrice) > 0.001 && !priceOverrideReason) {
        return {
          status: 400,
          error: "A reason is required when overriding the standard plan price",
        };
      }
      if (amount < planPrice - 0.001 && !noteForAudit) {
        return {
          status: 400,
          error: "A note/reason is required when paying less than the full plan price",
        };
      }

      paymentType = amount < planPrice - 0.001 ? "PARTIAL" : "FULL";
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
  } else if (type === "expense") {
    paymentType = "FULL";
  }

  const staffId = type === "expense" ? normalizeStaffId(t.staff_id ?? t.staffId) : null;
  const auxCols = await inspectAuxColumns(db);

  if (auxCols.hasTxStaffId) {
    await db
      .prepare(
        `INSERT OR REPLACE INTO transactions
         (id, gym_id, type, category, amount, payment_method, payment_type, label, occurred_at, staff_id, is_demo, demo_batch, voided_at, voided_by_role, void_reason, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, datetime('now'))`
      )
      .bind(
        id,
        gymId,
        type,
        category,
        amount,
        paymentMethod,
        paymentType,
        label,
        occurredAt,
        staffId,
        isDemo,
        demoBatch
      )
      .run();
  } else {
    await db
      .prepare(
        `INSERT OR REPLACE INTO transactions
         (id, gym_id, type, category, amount, payment_method, payment_type, label, occurred_at, is_demo, demo_batch, voided_at, voided_by_role, void_reason, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, datetime('now'))`
      )
      .bind(
        id,
        gymId,
        type,
        category,
        amount,
        paymentMethod,
        paymentType,
        label,
        occurredAt,
        isDemo,
        demoBatch
      )
      .run();
  }

  if (metaToStore) {
    try {
      await db
        .prepare(
          `INSERT OR REPLACE INTO gym_payment_meta (tx_id, gym_id, data_json, updated_at)
           VALUES (?, ?, ?, datetime('now'))`
        )
        .bind(id, gymId, JSON.stringify(metaToStore))
        .run();
    } catch {
      // non-fatal aux meta write
    }
  }

  const afterSnap =
    memberIdForMeta > 0
      ? await recomputeAndPersistMemberBalance(db, gymId, memberIdForMeta)
      : null;

  const auditEvents: UpsertTransactionResult["auditEvents"] = [];
  if (type === "payment") {
    if (paymentType === "BALANCE_SETTLEMENT") {
      auditEvents.push({
        action: "balance_settlement",
        entityType: "payment",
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
          paymentStatus: afterSnap?.paymentStatus ?? "PAID",
          payment_method: paymentMethod,
          note: noteForAudit,
        },
      });
    } else {
      const isUnpaid = planPriceForAudit > 0 && amount <= 0;
      const isPartial = amount > 0 && amount < planPriceForAudit - 0.001;
      const mainAction = isUnpaid
        ? "unpaid"
        : isPartial
          ? "partial"
          : existing
            ? "update"
            : "create";
      auditEvents.push({
        action: mainAction,
        entityType: "payment",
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
          action: "price_override",
          entityType: "payment",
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
      action: existing ? "update" : "create",
      entityType: "expense",
      entityId: id,
      isDemo,
      summary: {
        amount,
        category,
        payment_method: paymentMethod,
        label,
        ...(staffId !== null ? { staff_id: staffId } : {}),
      },
    });
  }

  const saved = await db
    .prepare("SELECT * FROM transactions WHERE id = ? AND gym_id = ?")
    .bind(id, gymId)
    .first();

  return {
    status: 200,
    existed: Boolean(existing),
    auditEvents,
    record: saved ?? {
      id,
      gym_id: gymId,
      type,
      category,
      amount,
      payment_method: paymentMethod,
      payment_type: paymentType,
      label,
      occurred_at: occurredAt,
      ...(staffId !== null ? { staff_id: staffId } : { staff_id: null }),
      is_demo: isDemo,
      demo_batch: demoBatch,
      voided_at: null,
      voided_by_role: null,
      void_reason: null,
    },
  };
}

async function handleSoftVoid(
  db: D1Database,
  request: Request,
  gymId: string,
  role: "owner" | "gerant",
  payload: Record<string, unknown>
): Promise<Response> {
  await ensureSchema(db);
  const entityType = asStr(payload.entityType ?? payload.targetKind ?? payload.type).toLowerCase();
  const id = asStr(payload.id).trim();
  const reason = asStr(payload.reason ?? payload.void_reason).trim().slice(0, 300);

  if (!id) {
    return json({ ok: false, error: "Missing record id" }, 400);
  }
  if (!reason) {
    return json({ ok: false, error: "Void reason is required" }, 400);
  }

  if (entityType === "closeout") {
    const existing = await db
      .prepare("SELECT * FROM closeouts WHERE id = ? AND gym_id = ?")
      .bind(id, gymId)
      .first<Record<string, unknown>>();
    if (!existing) {
      return json({ ok: false, error: "Closeout not found" }, 404);
    }
    if (existing.voided_at) {
      return json({ ok: false, error: "Closeout is already voided" }, 409);
    }

    await db
      .prepare(
        `UPDATE closeouts
         SET voided_at = datetime('now'), voided_by_role = ?, void_reason = ?, updated_at = datetime('now')
         WHERE id = ? AND gym_id = ?`
      )
      .bind(role, reason, id, gymId)
      .run();

    await appendAuditLog(db, request, {
      actorRole: role,
      action: "void",
      entityType: "closeout",
      entityId: id,
      isDemo: asBoolInt(existing.is_demo),
      summary: {
        date: existing.date,
        expected_cash: existing.expected_cash,
        actual_cash: existing.actual_cash,
        variance: existing.variance,
        reason,
      },
    });

    const updated = await db
      .prepare("SELECT * FROM closeouts WHERE id = ? AND gym_id = ?")
      .bind(id, gymId)
      .first();
    return json({ ok: true, id, record: updated });
  }

  if (entityType === "transaction" || entityType === "payment" || entityType === "expense") {
    const existing = await db
      .prepare("SELECT * FROM transactions WHERE id = ? AND gym_id = ?")
      .bind(id, gymId)
      .first<Record<string, unknown>>();
    if (!existing) {
      return json({ ok: false, error: "Transaction not found" }, 404);
    }
    if (existing.voided_at) {
      return json({ ok: false, error: "Transaction is already voided" }, 409);
    }

    await db
      .prepare(
        `UPDATE transactions
         SET voided_at = datetime('now'), voided_by_role = ?, void_reason = ?, updated_at = datetime('now')
         WHERE id = ? AND gym_id = ?`
      )
      .bind(role, reason, id, gymId)
      .run();

    // Automatically recalculate member's balance if the voided row was a member payment
    if (asStr(existing.type).toLowerCase() !== "expense") {
      try {
        const metaRow = await db
          .prepare("SELECT data_json FROM gym_payment_meta WHERE tx_id = ? AND gym_id = ?")
          .bind(id, gymId)
          .first<{ data_json: string }>();
        if (metaRow?.data_json) {
          const meta = JSON.parse(metaRow.data_json) as Record<string, unknown>;
          const mId = asFiniteNum(meta.memberId, 0);
          if (mId > 0) {
            await recomputeAndPersistMemberBalance(db, gymId, mId);
          }
        }
      } catch {
        // non-fatal balance recompute
      }
    }

    await appendAuditLog(db, request, {
      actorRole: role,
      action: "void",
      entityType: asStr(existing.type, "transaction"),
      entityId: id,
      isDemo: asBoolInt(existing.is_demo),
      summary: {
        amount: existing.amount,
        category: existing.category,
        label: existing.label,
        occurred_at: existing.occurred_at,
        reason,
      },
    });

    const updated = await db
      .prepare("SELECT * FROM transactions WHERE id = ? AND gym_id = ?")
      .bind(id, gymId)
      .first();
    return json({ ok: true, id, record: updated });
  }

  return json({ ok: false, error: "Unsupported entity type for void" }, 400);
}

// PATCH /api/sync — anti-fraud soft-void
export const onRequestPatch: PagesFunction<GymEnv> = async ({ request, env }) => {
  const role = resolveAccessRole(request, env);
  if (!role) {
    return json({ ok: false, error: "Invalid or missing access key" }, 401);
  }
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object") {
      return json({ ok: false, error: "Invalid JSON payload" }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return json({ ok: false, error: "Invalid JSON payload" }, 400);
  }

  try {
    return await handleSoftVoid(env.DB, request, DEFAULT_GYM_ID, role, body);
  } catch (err) {
    console.error("[api/sync] PATCH failed:", err);
    return json({ ok: false, error: "Database update error" }, 500);
  }
};

// POST /api/sync — save/upsert directly into D1 with integrity checks and audit logging
export const onRequestPost: PagesFunction<GymEnv> = async ({ request, env }) => {
  const role = resolveAccessRole(request, env);
  if (!role) {
    return json({ ok: false, error: "Invalid or missing access key" }, 401);
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object") {
      return json({ ok: false, error: "Invalid JSON payload" }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return json({ ok: false, error: "Invalid JSON payload" }, 400);
  }

  const gymId = DEFAULT_GYM_ID;
  const kind = asStr(body.kind).toLowerCase();

  try {
    await ensureSchema(env.DB);

    // Export audit logging is allowed for both owner and gerant
    if (kind === "export_log") {
      const rawExport = asStr(body.exportType).toLowerCase();
      const action =
        rawExport === "excel_export" || rawExport === "csv_export"
          ? rawExport
          : "json_export";
      const summary =
        body.summary && typeof body.summary === "object"
          ? (body.summary as Record<string, unknown>)
          : {};
      await appendAuditLog(env.DB, request, {
        actorRole: role,
        action,
        entityType: "export",
        entityId: new Date().toISOString().slice(0, 10),
        isDemo: false,
        summary,
      });
      return json({ ok: true, logged: action });
    }

    // Soft-void action via POST (convenience mirror of PATCH)
    if (kind === "void") {
      return await handleSoftVoid(env.DB, request, gymId, role, body);
    }

    // All operational mutations require gerant role
    if (role !== "gerant") {
      return json({ ok: false, error: "Owner account is read-only" }, 403);
    }

    // Single closeout upsert
    if (kind === "closeout" || (body.closeout && typeof body.closeout === "object")) {
      const target = (body.record ?? body.closeout) as CloseoutBody;
      const result = await upsertCloseout(env.DB, gymId, target, role);
      if (result.status !== 200) {
        return json({ ok: false, error: result.error }, result.status);
      }
      const rec = result.record as Record<string, unknown>;
      await appendAuditLog(env.DB, request, {
        actorRole: role,
        action: "closeout",
        entityType: "closeout",
        entityId: asStr(rec.id),
        isDemo: asBoolInt(rec.is_demo),
        summary: {
          date: rec.date,
          expected_cash: rec.expected_cash,
          actual_cash: rec.actual_cash,
          variance: rec.variance,
        },
      });
      return json({ ok: true, record: rec, closeout: rec });
    }

    // Single transaction upsert
    if (kind === "transaction" || (body.transaction && typeof body.transaction === "object")) {
      const target = (body.record ?? body.transaction) as TransactionBody;
      const result = await upsertTransaction(env.DB, gymId, target);
      if (result.status !== 200) {
        return json(
          {
            ok: false,
            error: result.error,
            ...(result.availableBalance !== undefined
              ? { availableBalance: result.availableBalance }
              : {}),
          },
          result.status
        );
      }
      const rec = result.record as Record<string, unknown>;
      for (const evt of result.auditEvents ?? []) {
        await appendAuditLog(env.DB, request, {
          actorRole: role,
          action: evt.action,
          entityType: evt.entityType,
          entityId: evt.entityId,
          isDemo: evt.isDemo,
          summary: evt.summary,
        });
      }
      return json({ ok: true, record: rec, transaction: rec });
    }

    // Auxiliary D1 tables (members, checkins, sportsPlans, settings)
    if (kind === "member" && body.record && typeof body.record === "object") {
      const rec = body.record as Record<string, unknown>;
      const id =
        typeof rec.id === "number" && Number.isSafeInteger(rec.id) && rec.id > 0
          ? rec.id
          : Date.now();
      const isDemo = asBoolInt(rec.isDemo ?? rec.is_demo);
      const demoBatch = isDemo
        ? asStr(rec.demoBatch ?? rec.demo_batch, "manual").trim().slice(0, 80) || "manual"
        : null;

      const auxCols = await inspectAuxColumns(env.DB);
      const existingSql = auxCols.hasMemberInsurance
        ? "SELECT id, plan_price, amount_paid, balance_due, payment_status, insurance_paid_until FROM gym_members WHERE id = ? AND gym_id = ?"
        : "SELECT id, plan_price, amount_paid, balance_due, payment_status FROM gym_members WHERE id = ? AND gym_id = ?";
      const existing = await env.DB.prepare(existingSql)
        .bind(id, gymId)
        .first<{
          id: number;
          plan_price: number;
          amount_paid: number;
          balance_due: number;
          payment_status: string;
          insurance_paid_until?: string | null;
        }>();

      const planPrice = existing
        ? asFiniteNum(existing.plan_price, 0)
        : asFiniteNum(rec.planPrice, 0);
      const amountPaid = existing
        ? asFiniteNum(existing.amount_paid, 0)
        : asFiniteNum(rec.amountPaid, 0);
      const balanceDue = existing
        ? Math.max(0, asFiniteNum(existing.balance_due, 0))
        : Math.max(0, asFiniteNum(rec.balanceDue, 0));
      const paymentStatus = existing
        ? asStr(existing.payment_status, "PAID")
        : asStr(rec.paymentStatus, "PAID");
      const hasInsuranceInput =
        Object.prototype.hasOwnProperty.call(rec, "insurancePaidUntil") ||
        Object.prototype.hasOwnProperty.call(rec, "insurance_paid_until");
      const insurancePaidUntil = hasInsuranceInput
        ? normalizeDateOnly(rec.insurancePaidUntil ?? rec.insurance_paid_until)
        : normalizeDateOnly(existing?.insurance_paid_until ?? null);

      const saved = {
        ...rec,
        id,
        isDemo: Boolean(isDemo),
        demoBatch,
        planPrice,
        amountPaid,
        balanceDue,
        paymentStatus,
        insurancePaidUntil,
      };

      if (auxCols.hasMemberInsurance) {
        await env.DB.prepare(
          `INSERT OR REPLACE INTO gym_members
           (id, gym_id, member_code, data_json, is_demo, demo_batch, plan_price, amount_paid, balance_due, payment_status, insurance_paid_until, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
        )
          .bind(
            id,
            gymId,
            asStr(rec.memberCode, `AKH-${id}`),
            JSON.stringify(saved),
            isDemo,
            demoBatch,
            planPrice,
            amountPaid,
            balanceDue,
            paymentStatus,
            insurancePaidUntil
          )
          .run();
      } else {
        await env.DB.prepare(
          `INSERT OR REPLACE INTO gym_members
           (id, gym_id, member_code, data_json, is_demo, demo_batch, plan_price, amount_paid, balance_due, payment_status, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
        )
          .bind(
            id,
            gymId,
            asStr(rec.memberCode, `AKH-${id}`),
            JSON.stringify(saved),
            isDemo,
            demoBatch,
            planPrice,
            amountPaid,
            balanceDue,
            paymentStatus
          )
          .run();
      }

      await appendAuditLog(env.DB, request, {
        actorRole: role,
        action: existing ? "update" : "create",
        entityType: "member",
        entityId: id,
        isDemo,
        summary: {
          memberCode: saved.memberCode,
          fullName: rec.fullName,
        },
      });

      return json({ ok: true, record: saved });
    }

    if (kind === "checkin" && body.record && typeof body.record === "object") {
      const rec = body.record as Record<string, unknown>;
      const memberId = asFiniteNum(rec.memberId, 0);
      if (!(await memberExists(env.DB, gymId, memberId))) {
        return json({ ok: false, error: "Referenced member does not exist" }, 400);
      }

      const id =
        typeof rec.id === "number" && Number.isSafeInteger(rec.id) && rec.id > 0
          ? rec.id
          : Date.now();
      const isDemo = asBoolInt(rec.isDemo ?? rec.is_demo);
      const demoBatch = isDemo
        ? asStr(rec.demoBatch ?? rec.demo_batch, "manual").trim().slice(0, 80) || "manual"
        : null;
      const saved = { ...rec, id, isDemo: Boolean(isDemo), demoBatch };

      await env.DB.prepare(
        `INSERT OR REPLACE INTO gym_checkins (id, gym_id, member_id, checked_in_at, data_json, is_demo, demo_batch, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`
      )
        .bind(
          id,
          gymId,
          memberId,
          asStr(rec.checkedInAt, new Date().toISOString()),
          JSON.stringify(saved),
          isDemo,
          demoBatch
        )
        .run();

      await appendAuditLog(env.DB, request, {
        actorRole: role,
        action: "create",
        entityType: "checkin",
        entityId: id,
        isDemo,
        summary: {
          memberId,
          memberCode: rec.memberCode,
          fullName: rec.fullName,
          wasExpired: Boolean(rec.wasExpired),
        },
      });

      return json({ ok: true, record: saved });
    }

    if (kind === "sport_plan" && body.record && typeof body.record === "object") {
      const rec = body.record as Record<string, unknown>;
      const id =
        typeof rec.id === "number" && Number.isSafeInteger(rec.id) && rec.id > 0
          ? rec.id
          : Date.now();
      const saved = { ...rec, id };
      const existing = await env.DB.prepare(
        "SELECT id FROM gym_sports_plans WHERE id = ? AND gym_id = ?"
      )
        .bind(id, gymId)
        .first<{ id: number }>();

      await env.DB.prepare(
        `INSERT OR REPLACE INTO gym_sports_plans (id, gym_id, data_json, updated_at)
         VALUES (?, ?, ?, datetime('now'))`
      )
        .bind(id, gymId, JSON.stringify(saved))
        .run();

      await appendAuditLog(env.DB, request, {
        actorRole: role,
        action: existing ? "update" : "create",
        entityType: "sport_plan",
        entityId: id,
        isDemo: false,
        summary: {
          nameFr: rec.nameFr,
          monthlyPriceMAD: rec.monthlyPriceMAD,
        },
      });

      return json({ ok: true, record: saved });
    }

    if (kind === "setting") {
      const key = asStr(body.key).trim();
      if (!key) return json({ ok: false, error: "Setting key required" }, 400);
      await env.DB.prepare(
        `INSERT OR REPLACE INTO gym_settings (gym_id, key, value_json, updated_at)
         VALUES (?, ?, ?, datetime('now'))`
      )
        .bind(gymId, key, JSON.stringify(body.value ?? null))
        .run();

      await appendAuditLog(env.DB, request, {
        actorRole: role,
        action: "update",
        entityType: "setting",
        entityId: key,
        isDemo: false,
        summary: { key, value: body.value ?? null },
      });

      return json({ ok: true, key, value: body.value ?? null });
    }

    // Batch upsert fallback for closeouts/transactions arrays
    const closeoutsInput = Array.isArray(body.closeouts) ? (body.closeouts as CloseoutBody[]) : [];
    const transactionsInput = Array.isArray(body.transactions)
      ? (body.transactions as TransactionBody[])
      : [];

    if (closeoutsInput.length === 0 && transactionsInput.length === 0) {
      return json({ ok: false, error: "No valid record supplied" }, 400);
    }

    const savedCloseouts: unknown[] = [];
    for (const c of closeoutsInput) {
      if (c && typeof c === "object") {
        const res = await upsertCloseout(env.DB, gymId, c, role);
        if (res.status !== 200) return json({ ok: false, error: res.error }, res.status);
        savedCloseouts.push(res.record);
      }
    }

    const savedTransactions: unknown[] = [];
    for (const t of transactionsInput) {
      if (t && typeof t === "object") {
        const res = await upsertTransaction(env.DB, gymId, t);
        if (res.status !== 200) {
          return json(
            {
              ok: false,
              error: res.error,
              ...(res.availableBalance !== undefined
                ? { availableBalance: res.availableBalance }
                : {}),
            },
            res.status
          );
        }
        savedTransactions.push(res.record);
      }
    }

    await appendAuditLog(env.DB, request, {
      actorRole: role,
      action: "update",
      entityType: "batch",
      entityId: null,
      isDemo: false,
      summary: {
        closeouts: savedCloseouts.length,
        transactions: savedTransactions.length,
      },
    });

    return json({
      ok: true,
      closeouts: savedCloseouts.length,
      transactions: savedTransactions.length,
      records: { closeouts: savedCloseouts, transactions: savedTransactions },
    });
  } catch (err) {
    console.error("[api/sync] POST failed:", err);
    return json({ ok: false, error: "Database write error" }, 500);
  }
};

// DELETE /api/sync — hard deletes disabled for gerant and for financial records (transactions/closeouts)
export const onRequestDelete: PagesFunction<GymEnv> = async ({ request, env }) => {
  const role = resolveAccessRole(request, env);
  if (!role) {
    return json({ ok: false, error: "Invalid or missing access key" }, 401);
  }

  // Block GERANT_KEY from hard-delete endpoints completely
  if (role !== "owner") {
    return json(
      {
        ok: false,
        error: "Hard delete is disabled for gerant. Use soft-void with a reason instead.",
      },
      403
    );
  }

  const url = new URL(request.url);
  let id = (url.searchParams.get("id") || "").trim();
  let kind = (url.searchParams.get("kind") || url.searchParams.get("type") || "").toLowerCase();

  if (!id) {
    try {
      const parsed = (await request.json()) as { id?: unknown; kind?: unknown; type?: unknown };
      id = asStr(parsed?.id).trim();
      if (!kind) kind = asStr(parsed?.kind ?? parsed?.type).toLowerCase();
    } catch {
      // no body
    }
  }

  if (!id) {
    return json({ ok: false, error: "Missing record id" }, 400);
  }

  // Financial records are never hard-deleted via /api/sync — use soft-void or /api/demo-purge
  if (
    kind === "closeout" ||
    kind === "transaction" ||
    kind === "payment" ||
    kind === "expense" ||
    !kind
  ) {
    return json(
      {
        ok: false,
        error: "Financial records cannot be hard-deleted. Use soft-void or demo purge.",
      },
      403
    );
  }

  const gymId = DEFAULT_GYM_ID;

  try {
    await ensureSchema(env.DB);
    if (kind === "member") {
      const numericId = Number(id);
      if (!Number.isSafeInteger(numericId)) {
        return json({ ok: false, error: "Invalid member id" }, 400);
      }
      const existing = await env.DB.prepare(
        "SELECT id, is_demo, member_code FROM gym_members WHERE id = ? AND gym_id = ?"
      )
        .bind(numericId, gymId)
        .first<{ id: number; is_demo: number; member_code: string }>();
      if (!existing) {
        return json({ ok: false, error: "Member not found" }, 404);
      }
      if (existing.is_demo !== 1) {
        return json(
          { ok: false, error: "Only demo/training members can be permanently deleted." },
          403
        );
      }
      await env.DB.batch([
        env.DB.prepare("DELETE FROM gym_members WHERE id = ? AND gym_id = ? AND is_demo = 1").bind(
          numericId,
          gymId
        ),
        env.DB.prepare("DELETE FROM gym_checkins WHERE member_id = ? AND gym_id = ?").bind(
          numericId,
          gymId
        ),
      ]);
      await appendAuditLog(env.DB, request, {
        actorRole: role,
        action: "demo_purge",
        entityType: "member",
        entityId: numericId,
        isDemo: true,
        summary: { memberCode: existing.member_code },
      });
      return json({ ok: true, id, deleted: true });
    }

    if (kind === "sport_plan") {
      const numericId = Number(id);
      if (!Number.isSafeInteger(numericId)) {
        return json({ ok: false, error: "Invalid sport plan id" }, 400);
      }
      await env.DB.prepare("DELETE FROM gym_sports_plans WHERE id = ? AND gym_id = ?")
        .bind(numericId, gymId)
        .run();
      await appendAuditLog(env.DB, request, {
        actorRole: role,
        action: "void",
        entityType: "sport_plan",
        entityId: numericId,
        isDemo: false,
        summary: { removedPlanId: numericId },
      });
      return json({ ok: true, id, deleted: true });
    }

    return json({ ok: false, error: "Unsupported delete kind" }, 400);
  } catch (err) {
    console.error("[api/sync] DELETE failed:", err);
    return json({ ok: false, error: "Database delete error" }, 500);
  }
};
