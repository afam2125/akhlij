import {
  appendAuditLog,
  asBoolInt,
  asFiniteNum,
  asStr,
  DEFAULT_GYM_ID,
  ensureSchema,
  type GymEnv,
  json,
  resolveAccessRole,
} from "./_helpers";

const INSURANCE_CATEGORY = "Assurance annuelle";

let cachedHasInsuranceCol: boolean | null = null;

async function hasMemberInsuranceColumn(db: D1Database): Promise<boolean> {
  if (cachedHasInsuranceCol !== null) return cachedHasInsuranceCol;
  try {
    const info = await db
      .prepare("PRAGMA table_info(gym_members)")
      .all<{ name: string }>();
    const found = (Array.isArray(info.results) ? info.results : []).some(
      (c) => String(c.name || "").toLowerCase() === "insurance_paid_until"
    );
    cachedHasInsuranceCol = found;
    return found;
  } catch {
    return false;
  }
}

function normalizeDateOnly(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

function todayUTCISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function addOneYearClamped(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const nextYear = y + 1;
  const maxDay = new Date(nextYear, m, 0).getDate();
  const clampedDay = Math.min(d || 1, maxDay);
  return `${nextYear}-${String(m).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
}

function roundMAD(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

// POST /api/insurance — record annual insurance payment and extend insurance_paid_until (+1 year)
// Allowed for BOTH OWNER_KEY and GERANT_KEY (does not alter /api/sync auth guards).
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

  const memberId = asFiniteNum(body.memberId ?? body.member_id, NaN);
  const amount = roundMAD(asFiniteNum(body.amountMAD ?? body.amount, NaN));
  const paymentDate = normalizeDateOnly(body.paymentDate ?? body.payment_date) ?? todayUTCISO();
  const note = asStr(body.note ?? body.notes, "").trim().slice(0, 300);

  if (!Number.isSafeInteger(memberId) || memberId <= 0) {
    return json({ ok: false, error: "Invalid member id" }, 400);
  }
  if (!Number.isFinite(amount) || amount < 0) {
    return json({ ok: false, error: "Invalid insurance amount" }, 400);
  }

  try {
    await ensureSchema(env.DB);
    const gymId = DEFAULT_GYM_ID;
    const hasCol = await hasMemberInsuranceColumn(env.DB);

    const selectSql = hasCol
      ? "SELECT id, member_code, data_json, is_demo, demo_batch, insurance_paid_until FROM gym_members WHERE id = ? AND gym_id = ?"
      : "SELECT id, member_code, data_json, is_demo, demo_batch FROM gym_members WHERE id = ? AND gym_id = ?";
    const memberRow = await env.DB.prepare(selectSql)
      .bind(memberId, gymId)
      .first<{
        id: number;
        member_code: string;
        data_json: string;
        is_demo: number;
        demo_batch: string | null;
        insurance_paid_until?: string | null;
      }>();

    if (!memberRow) {
      return json({ ok: false, error: "Member not found" }, 404);
    }

    let memberJson: Record<string, unknown> = {};
    try {
      memberJson = JSON.parse(memberRow.data_json) as Record<string, unknown>;
    } catch {
      memberJson = {};
    }

    const previousInsurancePaidUntil = normalizeDateOnly(
      memberRow.insurance_paid_until ?? memberJson.insurancePaidUntil ?? null
    );
    const today = todayUTCISO();
    const baseForNext =
      previousInsurancePaidUntil && previousInsurancePaidUntil >= today
        ? previousInsurancePaidUntil
        : paymentDate;
    const nextInsurancePaidUntil = addOneYearClamped(baseForNext);

    const isDemo =
      body.isDemo !== undefined || body.is_demo !== undefined
        ? asBoolInt(body.isDemo ?? body.is_demo)
        : asBoolInt(memberRow.is_demo);
    const demoBatch = isDemo
      ? asStr(body.demoBatch ?? body.demo_batch ?? memberRow.demo_batch, "manual")
          .trim()
          .slice(0, 80) || "manual"
      : null;

    const idNum = Date.now();
    const txId = `payment-${idNum}`;
    const fullName = asStr(memberJson.fullName, memberRow.member_code).trim();
    const sportPlanId = asFiniteNum(memberJson.sportPlanId, 0);
    const labelBase = `${fullName} (${memberRow.member_code}) — ${INSURANCE_CATEGORY}`;
    const label = note ? `${labelBase} · ${note}` : labelBase;
    const nowTime = new Date().toISOString().slice(11, 19);
    const occurredAt = `${paymentDate}T${nowTime}`;
    const paidAtIso = new Date(`${paymentDate}T${nowTime}Z`).toISOString();

    const meta = {
      memberId,
      sportPlanId,
      planDuration: "annual",
      isInsurance: true,
      kind: "insurance",
      startDate: paymentDate,
      endDate: nextInsurancePaidUntil,
      notes: note,
      paymentType: "FULL",
      planPriceMAD: amount,
      standardPlanPriceMAD: amount,
    };

    const nextMemberJson = JSON.stringify({
      ...memberJson,
      insurancePaidUntil: nextInsurancePaidUntil,
    });

    const statements: D1PreparedStatement[] = [
      env.DB.prepare(
        `INSERT INTO transactions
         (id, gym_id, type, category, amount, payment_method, payment_type, label, occurred_at, is_demo, demo_batch, voided_at, voided_by_role, void_reason, updated_at)
         VALUES (?, ?, 'payment', ?, ?, 'cash', 'FULL', ?, ?, ?, ?, NULL, NULL, NULL, datetime('now'))`
      ).bind(
        txId,
        gymId,
        INSURANCE_CATEGORY,
        amount,
        label.slice(0, 300),
        occurredAt,
        isDemo,
        demoBatch
      ),
      env.DB.prepare(
        `INSERT OR REPLACE INTO gym_payment_meta (tx_id, gym_id, data_json, updated_at)
         VALUES (?, ?, ?, datetime('now'))`
      ).bind(txId, gymId, JSON.stringify(meta)),
    ];

    if (hasCol) {
      statements.push(
        env.DB.prepare(
          `UPDATE gym_members
           SET insurance_paid_until = ?, data_json = ?, updated_at = datetime('now')
           WHERE id = ? AND gym_id = ?`
        ).bind(nextInsurancePaidUntil, nextMemberJson, memberId, gymId)
      );
    } else {
      statements.push(
        env.DB.prepare(
          `UPDATE gym_members
           SET data_json = ?, updated_at = datetime('now')
           WHERE id = ? AND gym_id = ?`
        ).bind(nextMemberJson, memberId, gymId)
      );
    }

    await env.DB.batch(statements);

    await appendAuditLog(env.DB, request, {
      actorRole: role,
      action: "create",
      entityType: "payment",
      entityId: txId,
      isDemo,
      summary: {
        isInsurance: true,
        memberId,
        memberCode: memberRow.member_code,
        fullName,
        amount,
        paymentDate,
        previousInsurancePaidUntil,
        nextInsurancePaidUntil,
        payment_method: "cash",
        category: INSURANCE_CATEGORY,
        note,
      },
    });

    return json(
      {
        ok: true,
        insurancePaidUntil: nextInsurancePaidUntil,
        payment: {
          id: idNum,
          cloudId: txId,
          memberId,
          sportPlanId,
          planDuration: "annual",
          amountMAD: amount,
          paymentMethod: "cash",
          paymentType: "FULL",
          isInsurance: true,
          startDate: paymentDate,
          endDate: nextInsurancePaidUntil,
          paidAt: paidAtIso,
          notes: note || undefined,
          isDemo: Boolean(isDemo),
          demoBatch,
        },
      },
      201
    );
  } catch (err) {
    console.error("[api/insurance] POST failed:", err);
    return json({ ok: false, error: "Database write error" }, 500);
  }
};
