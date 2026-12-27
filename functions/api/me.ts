export interface AuthEnv {
  DB?: D1Database;
  GERANT_KEY?: string;
  OWNER_KEY?: string;
}

export type AccessRole = "owner" | "gerant";

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

export function resolveAccessRole(request: Request, env: AuthEnv): AccessRole | null {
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

// GET /api/me — validates x-access-key against GERANT_KEY / OWNER_KEY
export const onRequestGet: PagesFunction<AuthEnv> = async ({ request, env }) => {
  const role = resolveAccessRole(request, env);
  if (!role) {
    return json({ ok: false, error: "Invalid or missing access key" }, 401);
  }
  return json({ ok: true, role });
};
