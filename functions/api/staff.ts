import {
  appendAuditLog,
  asFiniteNum,
  asStr,
  DEFAULT_GYM_ID,
  ensureSchema,
  type GymEnv,
  json,
  resolveAccessRole,
} from "./_helpers";

interface StaffTableShape {
  checked: boolean;
  hasGymId: boolean;
  hasCreatedAt: boolean;
  hasUpdatedAt: boolean;
  hasIsActive: boolean;
  hasRole: boolean;
  hasMonthlySalary: boolean;
  idIsInteger: boolean;
}

const DEFAULT_SHAPE: StaffTableShape = {
  checked: false,
  hasGymId: false,
  hasCreatedAt: false,
  hasUpdatedAt: false,
  hasIsActive: true,
  hasRole: true,
  hasMonthlySalary: true,
  idIsInteger: true,
};

let cachedShape: StaffTableShape | null = null;

async function inspectStaffTable(db: D1Database): Promise<StaffTableShape> {
  if (cachedShape?.checked) return cachedShape;
  try {
    const res = await db.prepare("PRAGMA table_info(staff)").all<{
      name: string;
      type?: string;
      pk?: number;
    }>();
    const cols = Array.isArray(res.results) ? res.results : [];
    if (cols.length === 0) {
      return DEFAULT_SHAPE;
    }
    const names = new Set(cols.map((c) => String(c.name || "").toLowerCase()));
    const idCol = cols.find((c) => String(c.name || "").toLowerCase() === "id");
    const idType = String(idCol?.type || "").toUpperCase();
    const shape: StaffTableShape = {
      checked: true,
      hasGymId: names.has("gym_id"),
      hasCreatedAt: names.has("created_at"),
      hasUpdatedAt: names.has("updated_at"),
      hasIsActive: names.has("is_active"),
      hasRole: names.has("role"),
      hasMonthlySalary: names.has("monthly_salary"),
      idIsInteger: !idType || idType.includes("INT"),
    };
    cachedShape = shape;
    return shape;
  } catch (err) {
    console.warn("[api/staff] PRAGMA table_info(staff) failed:", err);
    return DEFAULT_SHAPE;
  }
}

function normalizeMonth(raw: string | null): string {
  const trimmed = asStr(raw ?? "").trim();
  if (/^\d{4}-\d{2}$/.test(trimmed)) return trimmed;
  return new Date().toISOString().slice(0, 7);
}

function roundMAD(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function formatStaffRow(
  row: Record<string, unknown>,
  paidByStaffId: Map<string, number>
) {
  const idRaw = row.id;
  const idKey = String(idRaw ?? "");
  const monthlySalary = roundMAD(Math.max(0, asFiniteNum(row.monthly_salary, 0)));
  const paidThisMonth = roundMAD(Math.max(0, paidByStaffId.get(idKey) ?? 0));
  const remainingToPay = roundMAD(Math.max(0, monthlySalary - paidThisMonth));
  const isActive =
    row.is_active === undefined || row.is_active === null
      ? true
      : row.is_active === 1 || row.is_active === true || row.is_active === "1";

  return {
    id: typeof idRaw === "number" ? idRaw : Number.isFinite(Number(idRaw)) ? Number(idRaw) : idKey,
    name: asStr(row.name).trim(),
    role: asStr(row.role).trim(),
    monthlySalary,
    isActive,
    paidThisMonth,
    remainingToPay,
  };
}

// GET /api/staff?month=YYYY-MM — list active staff and their payouts for the requested month
export const onRequestGet: PagesFunction<GymEnv> = async ({ request, env }) => {
  const role = resolveAccessRole(request, env);
  if (!role) {
    return json({ ok: false, error: "Invalid or missing access key" }, 401);
  }

  try {
    await ensureSchema(env.DB);
    const url = new URL(request.url);
    const month = normalizeMonth(url.searchParams.get("month"));
    const includeInactive = url.searchParams.get("include_inactive") === "1";
    const gymId = DEFAULT_GYM_ID;
    const shape = await inspectStaffTable(env.DB);

    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (shape.hasGymId) {
      conditions.push("gym_id = ?");
      params.push(gymId);
    }
    if (shape.hasIsActive && !includeInactive) {
      conditions.push("is_active = 1");
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const orderClause =
      shape.hasIsActive && includeInactive
        ? "ORDER BY is_active DESC, name ASC, id ASC"
        : "ORDER BY name ASC, id ASC";
    const staffRes = await env.DB.prepare(
      `SELECT * FROM staff ${whereClause} ${orderClause}`
    )
      .bind(...params)
      .all<Record<string, unknown>>();

    const txRes = await env.DB.prepare(
      `SELECT staff_id, SUM(amount) AS total_paid
       FROM transactions
       WHERE gym_id = ?
         AND staff_id IS NOT NULL
         AND voided_at IS NULL
         AND lower(type) = 'expense'
         AND substr(occurred_at, 1, 7) = ?
       GROUP BY staff_id`
    )
      .bind(gymId, month)
      .all<{ staff_id: unknown; total_paid: unknown }>();

    const paidByStaffId = new Map<string, number>();
    for (const r of Array.isArray(txRes.results) ? txRes.results : []) {
      const key = String(r.staff_id ?? "").trim();
      if (!key) continue;
      paidByStaffId.set(key, asFiniteNum(r.total_paid, 0));
    }

    const staff = (Array.isArray(staffRes.results) ? staffRes.results : []).map((row) =>
      formatStaffRow(row, paidByStaffId)
    );

    return json({ ok: true, month, staff });
  } catch (err) {
    console.error("[api/staff] GET failed:", err);
    return json({ ok: false, error: "Database read error" }, 500);
  }
};

// POST /api/staff — add a new staff member (OWNER_KEY only)
export const onRequestPost: PagesFunction<GymEnv> = async ({ request, env }) => {
  const role = resolveAccessRole(request, env);
  if (!role) {
    return json({ ok: false, error: "Invalid or missing access key" }, 401);
  }
  if (role !== "owner") {
    return json({ ok: false, error: "Only OWNER_KEY can create staff members" }, 403);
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

  const name = asStr(body.name).trim().slice(0, 120);
  const staffRole = asStr(body.role).trim().slice(0, 80);
  const monthlySalary = roundMAD(
    asFiniteNum(body.monthly_salary ?? body.monthlySalary, NaN)
  );

  if (!name) {
    return json({ ok: false, error: "Staff name is required" }, 400);
  }
  if (!Number.isFinite(monthlySalary) || monthlySalary < 0) {
    return json({ ok: false, error: "Invalid monthly salary" }, 400);
  }

  try {
    await ensureSchema(env.DB);
    const gymId = DEFAULT_GYM_ID;
    const shape = await inspectStaffTable(env.DB);

    const cols: string[] = [];
    const placeholders: string[] = [];
    const vals: Array<string | number> = [];

    if (!shape.idIsInteger) {
      cols.push("id");
      placeholders.push("?");
      vals.push(`staff-${Date.now()}`);
    }
    if (shape.hasGymId) {
      cols.push("gym_id");
      placeholders.push("?");
      vals.push(gymId);
    }
    cols.push("name");
    placeholders.push("?");
    vals.push(name);

    if (shape.hasRole) {
      cols.push("role");
      placeholders.push("?");
      vals.push(staffRole);
    }
    if (shape.hasMonthlySalary) {
      cols.push("monthly_salary");
      placeholders.push("?");
      vals.push(monthlySalary);
    }
    if (shape.hasIsActive) {
      cols.push("is_active");
      placeholders.push("?");
      vals.push(1);
    }
    if (shape.hasCreatedAt) {
      cols.push("created_at");
      placeholders.push("datetime('now')");
    }
    if (shape.hasUpdatedAt) {
      cols.push("updated_at");
      placeholders.push("datetime('now')");
    }

    const result = await env.DB.prepare(
      `INSERT INTO staff (${cols.join(", ")}) VALUES (${placeholders.join(", ")})`
    )
      .bind(...vals)
      .run();

    const newId = !shape.idIsInteger
      ? vals[0]
      : result.meta?.last_row_id ?? null;

    await appendAuditLog(env.DB, request, {
      actorRole: role,
      action: "create",
      entityType: "staff",
      entityId: newId === null ? name : String(newId),
      isDemo: false,
      summary: {
        name,
        role: staffRole,
        monthlySalary,
      },
    });

    const created = {
      id: newId ?? Date.now(),
      name,
      role: staffRole,
      monthlySalary,
      isActive: true,
      paidThisMonth: 0,
      remainingToPay: monthlySalary,
    };

    return json({ ok: true, staff: created }, 201);
  } catch (err) {
    console.error("[api/staff] POST failed:", err);
    return json({ ok: false, error: "Database write error" }, 500);
  }
};

async function handleUpdateStaff(
  request: Request,
  env: GymEnv
): Promise<Response> {
  const role = resolveAccessRole(request, env);
  if (!role) {
    return json({ ok: false, error: "Invalid or missing access key" }, 401);
  }
  if (role !== "owner") {
    return json({ ok: false, error: "Only OWNER_KEY can edit staff members or salaries" }, 403);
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

  const rawId = body.id;
  if (rawId === undefined || rawId === null || String(rawId).trim() === "") {
    return json({ ok: false, error: "Missing staff id" }, 400);
  }
  const staffIdValue: string | number =
    typeof rawId === "number" && Number.isFinite(rawId) ? rawId : String(rawId).trim();

  try {
    await ensureSchema(env.DB);
    const gymId = DEFAULT_GYM_ID;
    const shape = await inspectStaffTable(env.DB);

    const whereClause = shape.hasGymId ? "WHERE id = ? AND gym_id = ?" : "WHERE id = ?";
    const whereParams = shape.hasGymId ? [staffIdValue, gymId] : [staffIdValue];

    const existing = await env.DB.prepare(`SELECT * FROM staff ${whereClause}`)
      .bind(...whereParams)
      .first<Record<string, unknown>>();
    if (!existing) {
      return json({ ok: false, error: "Staff member not found" }, 404);
    }

    const sets: string[] = [];
    const params: Array<string | number> = [];

    if (body.name !== undefined) {
      const name = asStr(body.name).trim().slice(0, 120);
      if (!name) return json({ ok: false, error: "Staff name cannot be empty" }, 400);
      sets.push("name = ?");
      params.push(name);
    }
    if (shape.hasRole && body.role !== undefined) {
      sets.push("role = ?");
      params.push(asStr(body.role).trim().slice(0, 80));
    }
    if (
      shape.hasMonthlySalary &&
      (body.monthly_salary !== undefined || body.monthlySalary !== undefined)
    ) {
      const salary = roundMAD(
        asFiniteNum(body.monthly_salary ?? body.monthlySalary, NaN)
      );
      if (!Number.isFinite(salary) || salary < 0) {
        return json({ ok: false, error: "Invalid monthly salary" }, 400);
      }
      sets.push("monthly_salary = ?");
      params.push(salary);
    }

    let nextIsActive: 0 | 1 | undefined;
    if (
      shape.hasIsActive &&
      (body.is_active !== undefined || body.isActive !== undefined)
    ) {
      const rawActive = body.is_active ?? body.isActive;
      nextIsActive =
        rawActive === false || rawActive === 0 || rawActive === "0" ? 0 : 1;
      sets.push("is_active = ?");
      params.push(nextIsActive);
    }

    if (sets.length === 0) {
      return json({ ok: false, error: "No fields provided to update" }, 400);
    }

    if (shape.hasUpdatedAt) {
      sets.push("updated_at = datetime('now')");
    }

    await env.DB.prepare(`UPDATE staff SET ${sets.join(", ")} ${whereClause}`)
      .bind(...params, ...whereParams)
      .run();

    const updated = await env.DB.prepare(`SELECT * FROM staff ${whereClause}`)
      .bind(...whereParams)
      .first<Record<string, unknown>>();

    await appendAuditLog(env.DB, request, {
      actorRole: role,
      action: nextIsActive === 0 ? "void" : "update",
      entityType: "staff",
      entityId: String(staffIdValue),
      isDemo: false,
      summary: {
        name: updated?.name ?? existing.name,
        previousName: existing.name,
        role: updated?.role ?? existing.role,
        previousRole: existing.role,
        monthlySalary: updated?.monthly_salary ?? existing.monthly_salary,
        previousMonthlySalary: existing.monthly_salary,
        isActive: nextIsActive !== undefined ? nextIsActive === 1 : true,
      },
    });

    return json({
      ok: true,
      staff: updated ? formatStaffRow(updated, new Map()) : null,
    });
  } catch (err) {
    console.error("[api/staff] UPDATE failed:", err);
    return json({ ok: false, error: "Database update error" }, 500);
  }
}

export const onRequestPut: PagesFunction<GymEnv> = async ({ request, env }) =>
  handleUpdateStaff(request, env);

export const onRequestPatch: PagesFunction<GymEnv> = async ({ request, env }) =>
  handleUpdateStaff(request, env);

// DELETE /api/staff — OWNER_KEY only; hard deletes disabled to preserve payroll history
export const onRequestDelete: PagesFunction<GymEnv> = async ({ request, env }) => {
  const role = resolveAccessRole(request, env);
  if (!role) {
    return json({ ok: false, error: "Invalid or missing access key" }, 401);
  }
  if (role !== "owner") {
    return json({ ok: false, error: "Only OWNER_KEY can remove or deactivate staff members" }, 403);
  }
  return json(
    {
      ok: false,
      error: "Hard delete is disabled for staff. Use PATCH with is_active = 0 to preserve payroll history.",
    },
    403
  );
};
