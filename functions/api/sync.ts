interface Env {
  DB: D1Database;
  GERANT_KEY?: string;
  OWNER_KEY?: string;
}

const DEFAULT_GYM_ID = "akhlij";

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const asFiniteNum = (value: unknown, fallback = 0): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const asStr = (value: unknown, fallback = ""): string =>
  typeof value === "string" ? value : fallback;

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

function resolveAccessRole(request: Request, env: Env): "gerant" | "owner" | null {
  const provided = (request.headers.get("x-access-key") || "").trim();
  if (!provided) return null;

  const gerantKey = typeof env.GERANT_KEY === "string" ? env.GERANT_KEY.trim() : "";
  const ownerKey = typeof env.OWNER_KEY === "string" ? env.OWNER_KEY.trim() : "";

  if (gerantKey && timingSafeEqual(provided, gerantKey)) {
    return "gerant";
  }
  if (ownerKey && timingSafeEqual(provided, ownerKey)) {
    return "owner";
  }
  return null;
}

let auxTablesReady = false;

async function ensureAuxTables(db: D1Database): Promise<void> {
  if (auxTablesReady) return;
  try {
    await db.batch([
      db.prepare(`
        CREATE TABLE IF NOT EXISTS gym_sports_plans (
          id INTEGER PRIMARY KEY,
          gym_id TEXT NOT NULL,
          data_json TEXT NOT NULL,
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
      `),
      db.prepare(`
        CREATE TABLE IF NOT EXISTS gym_members (
          id INTEGER PRIMARY KEY,
          gym_id TEXT NOT NULL,
          member_code TEXT NOT NULL,
          data_json TEXT NOT NULL,
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
      `),
      db.prepare(`
        CREATE TABLE IF NOT EXISTS gym_checkins (
          id INTEGER PRIMARY KEY,
          gym_id TEXT NOT NULL,
          member_id INTEGER NOT NULL,
          checked_in_at TEXT NOT NULL,
          data_json TEXT NOT NULL,
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
      `),
      db.prepare(`
        CREATE TABLE IF NOT EXISTS gym_payment_meta (
          tx_id TEXT PRIMARY KEY,
          gym_id TEXT NOT NULL,
          data_json TEXT NOT NULL,
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
      `),
      db.prepare(`
        CREATE TABLE IF NOT EXISTS gym_settings (
          gym_id TEXT NOT NULL,
          key TEXT NOT NULL,
          value_json TEXT NOT NULL,
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          PRIMARY KEY (gym_id, key)
        )
      `),
    ]);
    auxTablesReady = true;
  } catch (err) {
    console.error("[api/sync] ensureAuxTables warning:", err);
  }
}

function parseJsonRows<T>(rows: unknown): T[] {
  if (!Array.isArray(rows)) return [];
  const out: T[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const raw = (row as Record<string, unknown>).data_json;
    if (typeof raw !== "string") continue;
    try {
      out.push(JSON.parse(raw) as T);
    } catch {
      // skip malformed row
    }
  }
  return out;
}

// GET /api/sync — single source of truth from Cloudflare D1 (akhlij-db)
export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const role = resolveAccessRole(request, env);
  if (!role) {
    return json({ ok: false, error: "Invalid or missing access key" }, 401);
  }

  try {
    await ensureAuxTables(env.DB);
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
      const [plansRes, membersRes, checkinsRes, metaRes, settingRes] = await Promise.all([
        env.DB.prepare(
          "SELECT data_json FROM gym_sports_plans WHERE gym_id = ? ORDER BY id ASC"
        )
          .bind(gymId)
          .all(),
        env.DB.prepare(
          "SELECT data_json FROM gym_members WHERE gym_id = ? ORDER BY id ASC"
        )
          .bind(gymId)
          .all(),
        env.DB.prepare(
          "SELECT data_json FROM gym_checkins WHERE gym_id = ? ORDER BY checked_in_at DESC"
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

      sportsPlans = parseJsonRows(plansRes.results);
      members = parseJsonRows(membersRes.results);
      checkins = parseJsonRows(checkinsRes.results);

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
}

interface TransactionBody {
  id?: unknown;
  type?: unknown;
  category?: unknown;
  amount?: unknown;
  payment_method?: unknown;
  label?: unknown;
  occurred_at?: unknown;
  meta?: unknown;
}

async function upsertCloseout(db: D1Database, gymId: string, c: CloseoutBody) {
  const id = asStr(c.id).trim() || `closeout-${Date.now()}`;
  const date = asStr(c.date).trim() || new Date().toISOString().slice(0, 10);
  const openingFloat = asFiniteNum(c.opening_float, 0);
  const cashPayments = asFiniteNum(c.cash_payments, 0);
  const expenses = asFiniteNum(c.expenses, 0);
  const expectedCash = asFiniteNum(c.expected_cash, openingFloat + cashPayments - expenses);
  const actualCash = asFiniteNum(c.actual_cash, 0);
  const variance = asFiniteNum(c.variance, actualCash - expectedCash);
  const notes = asStr(c.notes, "").slice(0, 500);

  await db
    .prepare(
      `INSERT OR REPLACE INTO closeouts
       (id, gym_id, date, opening_float, cash_payments, expenses, expected_cash, actual_cash, variance, notes, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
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
      notes
    )
    .run();

  const saved = await db
    .prepare("SELECT * FROM closeouts WHERE id = ? AND gym_id = ?")
    .bind(id, gymId)
    .first();

  return (
    saved ?? {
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
    }
  );
}

async function upsertTransaction(db: D1Database, gymId: string, t: TransactionBody) {
  const rawType = asStr(t.type).toLowerCase();
  const type: "payment" | "expense" = rawType === "expense" ? "expense" : "payment";
  const id = asStr(t.id).trim() || `${type}-${Date.now()}`;
  const category = asStr(t.category, "").slice(0, 120);
  const amount = asFiniteNum(t.amount, 0);
  const paymentMethod = asStr(t.payment_method, "cash").slice(0, 40);
  const label = asStr(t.label, "").slice(0, 300);
  const occurredAt = asStr(t.occurred_at).trim() || new Date().toISOString().slice(0, 19);

  await db
    .prepare(
      `INSERT OR REPLACE INTO transactions
       (id, gym_id, type, category, amount, payment_method, label, occurred_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    )
    .bind(id, gymId, type, category, amount, paymentMethod, label, occurredAt)
    .run();

  if (t.meta && typeof t.meta === "object") {
    try {
      await ensureAuxTables(db);
      await db
        .prepare(
          `INSERT OR REPLACE INTO gym_payment_meta (tx_id, gym_id, data_json, updated_at)
           VALUES (?, ?, ?, datetime('now'))`
        )
        .bind(id, gymId, JSON.stringify(t.meta))
        .run();
    } catch {
      // non-fatal aux meta write
    }
  }

  const saved = await db
    .prepare("SELECT * FROM transactions WHERE id = ? AND gym_id = ?")
    .bind(id, gymId)
    .first();

  return (
    saved ?? {
      id,
      gym_id: gymId,
      type,
      category,
      amount,
      payment_method: paymentMethod,
      label,
      occurred_at: occurredAt,
    }
  );
}

// POST /api/sync — save/upsert a record directly into D1 and return the updated record
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const role = resolveAccessRole(request, env);
  if (!role) {
    return json({ ok: false, error: "Invalid or missing access key" }, 401);
  }
  if (role !== "gerant") {
    return json({ ok: false, error: "Owner account is read-only" }, 403);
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

  try {
    const kind = asStr(body.kind).toLowerCase();

    // Single closeout upsert
    if (kind === "closeout" || (body.closeout && typeof body.closeout === "object")) {
      const target = (body.record ?? body.closeout) as CloseoutBody;
      const saved = await upsertCloseout(env.DB, gymId, target);
      return json({ ok: true, record: saved, closeout: saved });
    }

    // Single transaction upsert
    if (kind === "transaction" || (body.transaction && typeof body.transaction === "object")) {
      const target = (body.record ?? body.transaction) as TransactionBody;
      const saved = await upsertTransaction(env.DB, gymId, target);
      return json({ ok: true, record: saved, transaction: saved });
    }

    // Auxiliary D1 tables (members, checkins, sportsPlans, settings)
    if (kind === "member" && body.record && typeof body.record === "object") {
      await ensureAuxTables(env.DB);
      const rec = body.record as Record<string, unknown>;
      const id =
        typeof rec.id === "number" && Number.isSafeInteger(rec.id) && rec.id > 0
          ? rec.id
          : Date.now();
      const saved = { ...rec, id };
      await env.DB.prepare(
        `INSERT OR REPLACE INTO gym_members (id, gym_id, member_code, data_json, updated_at)
         VALUES (?, ?, ?, ?, datetime('now'))`
      )
        .bind(id, gymId, asStr(rec.memberCode, `AKH-${id}`), JSON.stringify(saved))
        .run();
      return json({ ok: true, record: saved });
    }

    if (kind === "checkin" && body.record && typeof body.record === "object") {
      await ensureAuxTables(env.DB);
      const rec = body.record as Record<string, unknown>;
      const id =
        typeof rec.id === "number" && Number.isSafeInteger(rec.id) && rec.id > 0
          ? rec.id
          : Date.now();
      const saved = { ...rec, id };
      await env.DB.prepare(
        `INSERT OR REPLACE INTO gym_checkins (id, gym_id, member_id, checked_in_at, data_json, updated_at)
         VALUES (?, ?, ?, ?, ?, datetime('now'))`
      )
        .bind(
          id,
          gymId,
          asFiniteNum(rec.memberId, 0),
          asStr(rec.checkedInAt, new Date().toISOString()),
          JSON.stringify(saved)
        )
        .run();
      return json({ ok: true, record: saved });
    }

    if (kind === "sport_plan" && body.record && typeof body.record === "object") {
      await ensureAuxTables(env.DB);
      const rec = body.record as Record<string, unknown>;
      const id =
        typeof rec.id === "number" && Number.isSafeInteger(rec.id) && rec.id > 0
          ? rec.id
          : Date.now();
      const saved = { ...rec, id };
      await env.DB.prepare(
        `INSERT OR REPLACE INTO gym_sports_plans (id, gym_id, data_json, updated_at)
         VALUES (?, ?, ?, datetime('now'))`
      )
        .bind(id, gymId, JSON.stringify(saved))
        .run();
      return json({ ok: true, record: saved });
    }

    if (kind === "setting") {
      await ensureAuxTables(env.DB);
      const key = asStr(body.key).trim();
      if (!key) return json({ ok: false, error: "Setting key required" }, 400);
      await env.DB.prepare(
        `INSERT OR REPLACE INTO gym_settings (gym_id, key, value_json, updated_at)
         VALUES (?, ?, ?, datetime('now'))`
      )
        .bind(gymId, key, JSON.stringify(body.value ?? null))
        .run();
      return json({ ok: true, key, value: body.value ?? null });
    }

    // Optional batch upsert fallback for closeouts/transactions arrays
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
        savedCloseouts.push(await upsertCloseout(env.DB, gymId, c));
      }
    }

    const savedTransactions: unknown[] = [];
    for (const t of transactionsInput) {
      if (t && typeof t === "object") {
        savedTransactions.push(await upsertTransaction(env.DB, gymId, t));
      }
    }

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

// DELETE /api/sync?id=...&kind=closeout|transaction|member|checkin|sport_plan
export const onRequestDelete: PagesFunction<Env> = async ({ request, env }) => {
  const role = resolveAccessRole(request, env);
  if (!role) {
    return json({ ok: false, error: "Invalid or missing access key" }, 401);
  }
  if (role !== "gerant") {
    return json({ ok: false, error: "Owner account is read-only" }, 403);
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

  const gymId = DEFAULT_GYM_ID;

  try {
    if (kind === "closeout") {
      await env.DB.prepare("DELETE FROM closeouts WHERE id = ? AND gym_id = ?")
        .bind(id, gymId)
        .run();
    } else if (kind === "transaction" || kind === "payment" || kind === "expense") {
      await env.DB.prepare("DELETE FROM transactions WHERE id = ? AND gym_id = ?")
        .bind(id, gymId)
        .run();
      try {
        await ensureAuxTables(env.DB);
        await env.DB.prepare("DELETE FROM gym_payment_meta WHERE tx_id = ? AND gym_id = ?")
          .bind(id, gymId)
          .run();
      } catch {
        // non-fatal
      }
    } else if (kind === "member") {
      await ensureAuxTables(env.DB);
      const numericId = Number(id);
      if (Number.isSafeInteger(numericId)) {
        await env.DB.batch([
          env.DB.prepare("DELETE FROM gym_members WHERE id = ? AND gym_id = ?").bind(
            numericId,
            gymId
          ),
          env.DB.prepare("DELETE FROM gym_checkins WHERE member_id = ? AND gym_id = ?").bind(
            numericId,
            gymId
          ),
        ]);
      }
    } else if (kind === "sport_plan") {
      await ensureAuxTables(env.DB);
      const numericId = Number(id);
      if (Number.isSafeInteger(numericId)) {
        await env.DB.prepare("DELETE FROM gym_sports_plans WHERE id = ? AND gym_id = ?")
          .bind(numericId, gymId)
          .run();
      }
    } else {
      // Fallback: delete by id from both primary tables scoped to gymId
      await env.DB.batch([
        env.DB.prepare("DELETE FROM closeouts WHERE id = ? AND gym_id = ?").bind(id, gymId),
        env.DB.prepare("DELETE FROM transactions WHERE id = ? AND gym_id = ?").bind(id, gymId),
      ]);
      try {
        await ensureAuxTables(env.DB);
        await env.DB.prepare("DELETE FROM gym_payment_meta WHERE tx_id = ? AND gym_id = ?")
          .bind(id, gymId)
          .run();
      } catch {
        // non-fatal
      }
    }

    return json({ ok: true, id, deleted: true });
  } catch (err) {
    console.error("[api/sync] DELETE failed:", err);
    return json({ ok: false, error: "Database delete error" }, 500);
  }
};
