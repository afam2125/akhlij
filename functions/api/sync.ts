interface Env {
  DB: D1Database;
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// GET /api/sync?gymId=akhlij&from=2026-12-01&to=2026-12-31
export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const url = new URL(request.url);
  const gymId = url.searchParams.get("gymId") || "akhlij";
  const from = url.searchParams.get("from") || "2000-01-01";
  const to = url.searchParams.get("to") || "2099-12-31";
  const pin = request.headers.get("x-owner-pin") || "";

  if (!pin) return json({ error: "Missing x-owner-pin header" }, 401);

  const gym = await env.DB.prepare(
    "SELECT owner_pin_hash FROM gyms WHERE id = ?"
  )
    .bind(gymId)
    .first<{ owner_pin_hash: string }>();

  if (!gym) return json({ error: "Gym not initialized in cloud yet" }, 404);
  if ((await sha256(pin)) !== gym.owner_pin_hash) {
    return json({ error: "Invalid owner PIN" }, 403);
  }

  const closeouts = await env.DB.prepare(
    "SELECT * FROM closeouts WHERE gym_id = ? AND date BETWEEN ? AND ? ORDER BY date DESC"
  )
    .bind(gymId, from, to)
    .all();

  const transactions = await env.DB.prepare(
    "SELECT * FROM transactions WHERE gym_id = ? AND occurred_at BETWEEN ? AND ? ORDER BY occurred_at DESC"
  )
    .bind(gymId, `${from}T00:00:00`, `${to}T23:59:59`)
    .all();

  return json({
    gymId,
    from,
    to,
    closeouts: closeouts.results,
    transactions: transactions.results,
  });
};

// POST /api/sync
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const body = (await request.json()) as {
    gymId?: string;
    gymName?: string;
    ownerPin?: string;
    gerantPin?: string;
    pin?: string;
    closeouts?: Array<{
      id: string;
      date: string;
      opening_float?: number;
      cash_payments?: number;
      expenses?: number;
      expected_cash?: number;
      actual_cash?: number;
      variance?: number;
      notes?: string;
    }>;
    transactions?: Array<{
      id: string;
      type: "payment" | "expense";
      category?: string;
      amount: number;
      payment_method?: string;
      label?: string;
      occurred_at: string;
    }>;
  };

  const gymId = body.gymId || "akhlij";
  const providedPin = body.pin || body.ownerPin || body.gerantPin || "";
  if (!providedPin) return json({ error: "PIN required" }, 401);

  const existing = await env.DB.prepare(
    "SELECT owner_pin_hash, gerant_pin_hash FROM gyms WHERE id = ?"
  )
    .bind(gymId)
    .first<{ owner_pin_hash: string; gerant_pin_hash: string }>();

  if (!existing) {
    if (!body.ownerPin || !body.gerantPin) {
      return json({ error: "First sync requires ownerPin and gerantPin" }, 400);
    }
    await env.DB.prepare(
      "INSERT INTO gyms (id, name, owner_pin_hash, gerant_pin_hash) VALUES (?, ?, ?, ?)"
    )
      .bind(
        gymId,
        body.gymName || "Salle de sport Akhlij",
        await sha256(body.ownerPin),
        await sha256(body.gerantPin)
      )
      .run();
  } else {
    const hash = await sha256(providedPin);
    if (hash !== existing.owner_pin_hash && hash !== existing.gerant_pin_hash) {
      return json({ error: "Invalid PIN" }, 403);
    }
  }

  const stmts: D1PreparedStatement[] = [];

  for (const c of body.closeouts || []) {
    stmts.push(
      env.DB.prepare(
        `INSERT OR REPLACE INTO closeouts
         (id, gym_id, date, opening_float, cash_payments, expenses, expected_cash, actual_cash, variance, notes, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
      ).bind(
        c.id,
        gymId,
        c.date,
        c.opening_float ?? 0,
        c.cash_payments ?? 0,
        c.expenses ?? 0,
        c.expected_cash ?? 0,
        c.actual_cash ?? 0,
        c.variance ?? 0,
        c.notes ?? ""
      )
    );
  }

  for (const t of body.transactions || []) {
    stmts.push(
      env.DB.prepare(
        `INSERT OR REPLACE INTO transactions
         (id, gym_id, type, category, amount, payment_method, label, occurred_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
      ).bind(
        t.id,
        gymId,
        t.type,
        t.category ?? "",
        t.amount,
        t.payment_method ?? "cash",
        t.label ?? "",
        t.occurred_at
      )
    );
  }

  if (stmts.length > 0) {
    await env.DB.batch(stmts);
  }

  return json({
    ok: true,
    syncedCloseouts: body.closeouts?.length || 0,
    syncedTransactions: body.transactions?.length || 0,
  });
};
