import {
  asStr,
  ensureSchema,
  type GymEnv,
  json,
  resolveAccessRole,
} from "./_helpers";

// GET /api/audit — append-only audit log reader (OWNER_KEY ONLY)
export const onRequestGet: PagesFunction<GymEnv> = async ({ request, env }) => {
  const role = resolveAccessRole(request, env);
  if (!role) {
    return json({ ok: false, error: "Invalid or missing access key" }, 401);
  }
  if (role !== "owner") {
    return json({ ok: false, error: "Audit log is restricted to OWNER_KEY" }, 403);
  }

  try {
    await ensureSchema(env.DB);
    const url = new URL(request.url);
    const action = asStr(url.searchParams.get("action") ?? "").trim().toLowerCase();
    const actorRole = asStr(url.searchParams.get("role") ?? "").trim().toLowerCase();
    const isDemoParam = asStr(url.searchParams.get("is_demo") ?? "").trim().toLowerCase();
    const from = asStr(url.searchParams.get("from") ?? "").trim();
    const to = asStr(url.searchParams.get("to") ?? "").trim();
    const rawLimit = Number(url.searchParams.get("limit") || 200);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 500) : 200;

    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (action && action !== "all") {
      conditions.push("lower(action) = ?");
      params.push(action);
    }
    if (actorRole === "owner" || actorRole === "gerant") {
      conditions.push("lower(actor_role) = ?");
      params.push(actorRole);
    }
    if (isDemoParam === "1" || isDemoParam === "true") {
      conditions.push("is_demo = 1");
    } else if (isDemoParam === "0" || isDemoParam === "false") {
      conditions.push("is_demo = 0");
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(from)) {
      conditions.push("substr(created_at, 1, 10) >= ?");
      params.push(from);
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(to)) {
      conditions.push("substr(created_at, 1, 10) <= ?");
      params.push(to);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const sql = `SELECT id, created_at, actor_role, action, entity_type, entity_id, is_demo, summary_json, ip_or_ua
                 FROM audit_logs
                 ${whereClause}
                 ORDER BY id DESC
                 LIMIT ?`;
    params.push(limit);

    const res = await env.DB.prepare(sql)
      .bind(...params)
      .all<Record<string, unknown>>();

    const logs = (Array.isArray(res.results) ? res.results : []).map((r) => ({
      id: Number(r.id),
      createdAt: asStr(r.created_at),
      actorRole: r.actor_role === "owner" ? "owner" : "gerant",
      action: asStr(r.action),
      entityType: asStr(r.entity_type),
      entityId: typeof r.entity_id === "string" ? r.entity_id : null,
      isDemo: r.is_demo === 1 || r.is_demo === true,
      summaryJson: typeof r.summary_json === "string" ? r.summary_json : null,
      ipOrUa: typeof r.ip_or_ua === "string" ? r.ip_or_ua : null,
    }));

    return json({ ok: true, logs });
  } catch (err) {
    console.error("[api/audit] GET failed:", err);
    return json({ ok: false, error: "Database read error" }, 500);
  }
};

// Append-only enforcement
export const onRequestPost: PagesFunction<GymEnv> = async () =>
  json({ ok: false, error: "Audit log is append-only" }, 405);
export const onRequestPut: PagesFunction<GymEnv> = async () =>
  json({ ok: false, error: "Audit log is append-only" }, 405);
export const onRequestPatch: PagesFunction<GymEnv> = async () =>
  json({ ok: false, error: "Audit log is append-only" }, 405);
export const onRequestDelete: PagesFunction<GymEnv> = async () =>
  json({ ok: false, error: "Audit log is append-only" }, 405);
