import {
  asStr,
  DEFAULT_GYM_ID,
  ensureSchema,
  type GymEnv,
  json,
  resolveAccessRole,
} from "./_helpers";

export type WhatsappLang = "ar" | "fr" | "both";

export interface GymSettingsPayload {
  phone: string;
  address: string;
  hours: string;
  footer_note: string;
  whatsapp_lang: WhatsappLang;
}

const DEFAULT_SETTINGS: GymSettingsPayload = {
  phone: "",
  address: "",
  hours: "",
  footer_note: "",
  whatsapp_lang: "ar",
};

const SETTING_KEYS = [
  "phone",
  "address",
  "hours",
  "footer_note",
  "whatsapp_lang",
] as const;

type SettingKey = (typeof SETTING_KEYS)[number];

const MAX_LENGTHS: Record<Exclude<SettingKey, "whatsapp_lang">, number> = {
  phone: 40,
  address: 140,
  hours: 60,
  footer_note: 240,
};

function sanitizeWhatsappLang(raw: unknown): WhatsappLang {
  const val = asStr(raw).trim().toLowerCase();
  if (val === "fr" || val === "both" || val === "ar") {
    return val;
  }
  return "ar";
}

function parseValueJson(raw: string): string {
  try {
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === "string" ? parsed : "";
  } catch {
    return "";
  }
}

async function ensureGymSettingsTable(db: D1Database): Promise<void> {
  await db
    .prepare(`
      CREATE TABLE IF NOT EXISTS gym_settings (
        gym_id TEXT NOT NULL,
        key TEXT NOT NULL,
        value_json TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (gym_id, key)
      )
    `)
    .run();
}

async function readSettings(db: D1Database, gymId: string): Promise<GymSettingsPayload> {
  const res = await db
    .prepare(
      `SELECT key, value_json
       FROM gym_settings
       WHERE gym_id = ?
         AND key IN ('phone', 'address', 'hours', 'footer_note', 'whatsapp_lang')`
    )
    .bind(gymId)
    .all<{ key: string; value_json: string }>();

  const out: GymSettingsPayload = { ...DEFAULT_SETTINGS };
  const rows = Array.isArray(res.results) ? res.results : [];
  for (const row of rows) {
    const key = asStr(row.key).trim();
    const val = parseValueJson(asStr(row.value_json));
    if (key === "phone") out.phone = val;
    else if (key === "address") out.address = val;
    else if (key === "hours") out.hours = val;
    else if (key === "footer_note") out.footer_note = val;
    else if (key === "whatsapp_lang") out.whatsapp_lang = sanitizeWhatsappLang(val);
  }
  return out;
}

// GET /api/settings — accessible to both OWNER_KEY and GERANT_KEY
export const onRequestGet: PagesFunction<GymEnv> = async ({ request, env }) => {
  const role = resolveAccessRole(request, env);
  if (!role) {
    return json({ ok: false, error: "Invalid or missing access key" }, 401);
  }

  try {
    await ensureSchema(env.DB);
    await ensureGymSettingsTable(env.DB);
    const settings = await readSettings(env.DB, DEFAULT_GYM_ID);
    return json({ ok: true, settings });
  } catch (err) {
    console.error("[api/settings] GET failed:", err);
    return json({ ok: false, error: "Database read error" }, 500);
  }
};

// PUT /api/settings — accessible to both OWNER_KEY and GERANT_KEY
async function handleWriteSettings({
  request,
  env,
}: EventContext<GymEnv, string, Record<string, unknown>>): Promise<Response> {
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

  const sanitized: GymSettingsPayload = {
    phone: asStr(body.phone).trim().slice(0, MAX_LENGTHS.phone),
    address: asStr(body.address).trim().slice(0, MAX_LENGTHS.address),
    hours: asStr(body.hours).trim().slice(0, MAX_LENGTHS.hours),
    footer_note: asStr(body.footer_note ?? body.footerNote)
      .trim()
      .slice(0, MAX_LENGTHS.footer_note),
    whatsapp_lang: sanitizeWhatsappLang(body.whatsapp_lang ?? body.whatsappLang),
  };

  try {
    await ensureSchema(env.DB);
    await ensureGymSettingsTable(env.DB);

    const gymId = DEFAULT_GYM_ID;
    const stmts = SETTING_KEYS.map((key) =>
      env.DB.prepare(
        `INSERT INTO gym_settings (gym_id, key, value_json, updated_at)
         VALUES (?, ?, ?, datetime('now'))
         ON CONFLICT(gym_id, key) DO UPDATE SET
           value_json = excluded.value_json,
           updated_at = datetime('now')`
      ).bind(gymId, key, JSON.stringify(sanitized[key]))
    );
    await env.DB.batch(stmts);

    return json({ ok: true, settings: sanitized });
  } catch (err) {
    console.error("[api/settings] PUT failed:", err);
    return json({ ok: false, error: "Database write error" }, 500);
  }
}

export const onRequestPut: PagesFunction<GymEnv> = handleWriteSettings;
export const onRequestPatch: PagesFunction<GymEnv> = handleWriteSettings;
