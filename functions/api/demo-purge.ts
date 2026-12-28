import {
  appendAuditLog,
  DEFAULT_GYM_ID,
  ensureSchema,
  getDemoCounts,
  type GymEnv,
  json,
  resolveAccessRole,
} from "./_helpers";

// POST /api/demo-purge — OWNER_KEY ONLY bulk purge of rows where is_demo = 1
export const onRequestPost: PagesFunction<GymEnv> = async ({ request, env }) => {
  const role = resolveAccessRole(request, env);
  if (!role) {
    return json({ ok: false, error: "Invalid or missing access key" }, 401);
  }
  if (role !== "owner") {
    return json({ ok: false, error: "Demo purge is restricted to OWNER_KEY" }, 403);
  }

  let body: { confirmCount?: unknown };
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object") {
      return json({ ok: false, error: "Invalid JSON payload" }, 400);
    }
    body = parsed as { confirmCount?: unknown };
  } catch {
    return json({ ok: false, error: "Invalid JSON payload" }, 400);
  }

  const gymId = DEFAULT_GYM_ID;

  try {
    await ensureSchema(env.DB);
    const counts = await getDemoCounts(env.DB, gymId);

    const confirmNum = Number(body.confirmCount);
    if (!Number.isInteger(confirmNum) || confirmNum !== counts.total) {
      return json(
        {
          ok: false,
          error: "Confirmation count does not match the number of demo records.",
          expectedCount: counts.total,
          demoCounts: counts,
        },
        400
      );
    }

    if (counts.total === 0) {
      return json({ ok: true, deleted: counts });
    }

    // Gather demo transaction IDs and demo member IDs to clean linked payment_meta and check-ins
    const [demoTxRes, demoMembersRes] = await Promise.all([
      env.DB.prepare("SELECT id FROM transactions WHERE gym_id = ? AND is_demo = 1")
        .bind(gymId)
        .all<{ id: string }>(),
      env.DB.prepare("SELECT id FROM gym_members WHERE gym_id = ? AND is_demo = 1")
        .bind(gymId)
        .all<{ id: number }>(),
    ]);

    const demoTxIds = (Array.isArray(demoTxRes.results) ? demoTxRes.results : [])
      .map((r) => r?.id)
      .filter((id): id is string => typeof id === "string" && id.length > 0);
    const demoMemberIds = (Array.isArray(demoMembersRes.results) ? demoMembersRes.results : [])
      .map((r) => Number(r?.id))
      .filter((id) => Number.isSafeInteger(id) && id > 0);

    const statements: D1PreparedStatement[] = [];

    // Delete gym_payment_meta for demo transactions only
    for (const txId of demoTxIds) {
      statements.push(
        env.DB.prepare("DELETE FROM gym_payment_meta WHERE tx_id = ? AND gym_id = ?").bind(
          txId,
          gymId
        )
      );
    }

    // Delete check-ins flagged is_demo = 1 OR linked to a demo member being deleted
    statements.push(
      env.DB.prepare("DELETE FROM gym_checkins WHERE gym_id = ? AND is_demo = 1").bind(gymId)
    );
    for (const memberId of demoMemberIds) {
      statements.push(
        env.DB.prepare("DELETE FROM gym_checkins WHERE gym_id = ? AND member_id = ?").bind(
          gymId,
          memberId
        )
      );
    }

    // Delete ONLY is_demo = 1 records from core tables — never touch is_demo = 0
    statements.push(
      env.DB.prepare("DELETE FROM transactions WHERE gym_id = ? AND is_demo = 1").bind(gymId),
      env.DB.prepare("DELETE FROM closeouts WHERE gym_id = ? AND is_demo = 1").bind(gymId),
      env.DB.prepare("DELETE FROM gym_members WHERE gym_id = ? AND is_demo = 1").bind(gymId)
    );

    await env.DB.batch(statements);

    await appendAuditLog(env.DB, request, {
      actorRole: role,
      action: "demo_purge",
      entityType: "demo_batch",
      entityId: null,
      isDemo: true,
      summary: { ...counts, paymentMetaCleared: demoTxIds.length },
    });

    return json({ ok: true, deleted: counts });
  } catch (err) {
    console.error("[api/demo-purge] failed:", err);
    return json({ ok: false, error: "Database purge error" }, 500);
  }
};
