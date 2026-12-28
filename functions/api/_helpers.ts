import { type AccessRole, type AuthEnv, resolveAccessRole } from "./me";

export { type AccessRole, type AuthEnv, resolveAccessRole };

export interface GymEnv extends AuthEnv {
  DB: D1Database;
}

export const DEFAULT_GYM_ID = "akhlij";

export const json = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });

export const asFiniteNum = (value: unknown, fallback = 0): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

export const asStr = (value: unknown, fallback = ""): string =>
  typeof value === "string" ? value : fallback;

export const asBoolInt = (value: unknown): 0 | 1 =>
  value === true || value === 1 || value === "1" ? 1 : 0;

export function getClientMeta(request: Request): string {
  const ip =
    (request.headers.get("cf-connecting-ip") ||
      request.headers.get("x-forwarded-for")?.split(",")[0] ||
      "")
      .trim()
      .slice(0, 64);
  const ua = (request.headers.get("user-agent") || "").trim().slice(0, 120);
  if (ip && ua) return `${ip} | ${ua}`;
  return ip || ua || "unknown";
}

let schemaReady = false;

async function ensureColumn(
  db: D1Database,
  tableName: "gym_members" | "gym_checkins" | "transactions" | "closeouts",
  columnName: string,
  definitionSql: string
): Promise<void> {
  try {
    const info = await db.prepare(`PRAGMA table_info(${tableName})`).all<{ name: string }>();
    const existing = Array.isArray(info.results)
      ? info.results.some((col) => col && col.name === columnName)
      : false;
    if (!existing) {
      await db.prepare(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definitionSql}`).run();
    }
  } catch (err) {
    // Column may already exist or table may not be initialized yet
    console.warn(`[api] ensureColumn ${tableName}.${columnName}:`, err);
  }
}

export async function ensureSchema(db: D1Database): Promise<void> {
  if (schemaReady) return;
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
      db.prepare(`
        CREATE TABLE IF NOT EXISTS audit_logs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          actor_role TEXT NOT NULL,
          action TEXT NOT NULL,
          entity_type TEXT NOT NULL,
          entity_id TEXT,
          is_demo INTEGER NOT NULL DEFAULT 0,
          summary_json TEXT,
          ip_or_ua TEXT
        )
      `),
    ]);

    await Promise.all([
      ensureColumn(db, "gym_members", "is_demo", "INTEGER NOT NULL DEFAULT 0"),
      ensureColumn(db, "gym_members", "demo_batch", "TEXT"),
      ensureColumn(db, "gym_members", "plan_price", "REAL NOT NULL DEFAULT 0"),
      ensureColumn(db, "gym_members", "amount_paid", "REAL NOT NULL DEFAULT 0"),
      ensureColumn(db, "gym_members", "balance_due", "REAL NOT NULL DEFAULT 0"),
      ensureColumn(db, "gym_members", "payment_status", "TEXT NOT NULL DEFAULT 'PAID'"),
      ensureColumn(db, "gym_checkins", "is_demo", "INTEGER NOT NULL DEFAULT 0"),
      ensureColumn(db, "gym_checkins", "demo_batch", "TEXT"),
      ensureColumn(db, "transactions", "is_demo", "INTEGER NOT NULL DEFAULT 0"),
      ensureColumn(db, "transactions", "demo_batch", "TEXT"),
      ensureColumn(db, "transactions", "voided_at", "TEXT"),
      ensureColumn(db, "transactions", "voided_by_role", "TEXT"),
      ensureColumn(db, "transactions", "void_reason", "TEXT"),
      ensureColumn(db, "transactions", "payment_type", "TEXT NOT NULL DEFAULT 'FULL'"),
      ensureColumn(db, "closeouts", "is_demo", "INTEGER NOT NULL DEFAULT 0"),
      ensureColumn(db, "closeouts", "demo_batch", "TEXT"),
      ensureColumn(db, "closeouts", "voided_at", "TEXT"),
      ensureColumn(db, "closeouts", "voided_by_role", "TEXT"),
      ensureColumn(db, "closeouts", "void_reason", "TEXT"),
    ]);

    schemaReady = true;
  } catch (err) {
    console.error("[api] ensureSchema warning:", err);
  }
}

export interface AuditInput {
  actorRole: AccessRole;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  isDemo?: boolean | number;
  summary?: Record<string, unknown> | null;
}

export async function appendAuditLog(
  db: D1Database,
  request: Request,
  input: AuditInput
): Promise<void> {
  try {
    await ensureSchema(db);
    const entityId =
      input.entityId === null || input.entityId === undefined ? null : String(input.entityId);
    const summaryJson = input.summary ? JSON.stringify(input.summary).slice(0, 2000) : null;
    await db
      .prepare(
        `INSERT INTO audit_logs
         (created_at, actor_role, action, entity_type, entity_id, is_demo, summary_json, ip_or_ua)
         VALUES (datetime('now'), ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        input.actorRole,
        input.action.slice(0, 60),
        input.entityType.slice(0, 60),
        entityId,
        asBoolInt(input.isDemo),
        summaryJson,
        getClientMeta(request)
      )
      .run();
  } catch (err) {
    console.error("[api] appendAuditLog error:", err);
  }
}

export interface DemoCountsSummary {
  members: number;
  payments: number;
  expenses: number;
  checkins: number;
  closeouts: number;
  total: number;
}

export async function getDemoCounts(db: D1Database, gymId: string): Promise<DemoCountsSummary> {
  await ensureSchema(db);
  const [mRow, pRow, eRow, ciRow, coRow] = await Promise.all([
    db
      .prepare("SELECT COUNT(*) AS cnt FROM gym_members WHERE gym_id = ? AND is_demo = 1")
      .bind(gymId)
      .first<{ cnt: number }>(),
    db
      .prepare(
        "SELECT COUNT(*) AS cnt FROM transactions WHERE gym_id = ? AND is_demo = 1 AND lower(type) != 'expense'"
      )
      .bind(gymId)
      .first<{ cnt: number }>(),
    db
      .prepare(
        "SELECT COUNT(*) AS cnt FROM transactions WHERE gym_id = ? AND is_demo = 1 AND lower(type) = 'expense'"
      )
      .bind(gymId)
      .first<{ cnt: number }>(),
    db
      .prepare("SELECT COUNT(*) AS cnt FROM gym_checkins WHERE gym_id = ? AND is_demo = 1")
      .bind(gymId)
      .first<{ cnt: number }>(),
    db
      .prepare("SELECT COUNT(*) AS cnt FROM closeouts WHERE gym_id = ? AND is_demo = 1")
      .bind(gymId)
      .first<{ cnt: number }>(),
  ]);

  const members = Number(mRow?.cnt || 0);
  const payments = Number(pRow?.cnt || 0);
  const expenses = Number(eRow?.cnt || 0);
  const checkins = Number(ciRow?.cnt || 0);
  const closeouts = Number(coRow?.cnt || 0);

  return {
    members,
    payments,
    expenses,
    checkins,
    closeouts,
    total: members + payments + expenses + checkins + closeouts,
  };
}
