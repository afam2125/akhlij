import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_GYM_ID = 'akhlij';
const DATA_DIR = path.resolve(__dirname, '.data');
const DATA_FILE = path.join(DATA_DIR, 'akhlij-db.json');

interface CloseoutRow {
  id: string;
  gym_id: string;
  date: string;
  opening_float: number;
  cash_payments: number;
  expenses: number;
  expected_cash: number;
  actual_cash: number;
  variance: number;
  notes: string;
  updated_at: string;
}

interface TransactionRow {
  id: string;
  gym_id: string;
  type: 'payment' | 'expense';
  category: string;
  amount: number;
  payment_method: string;
  label: string;
  occurred_at: string;
  updated_at: string;
}

interface StoreShape {
  closeouts: CloseoutRow[];
  transactions: TransactionRow[];
  sportsPlans: Array<Record<string, unknown> & { id: number }>;
  members: Array<Record<string, unknown> & { id: number }>;
  checkins: Array<Record<string, unknown> & { id: number; memberId?: number; checkedInAt?: string }>;
  paymentMeta: Record<string, Record<string, unknown>>;
  settings: Record<string, unknown>;
}

const EMPTY_STORE: StoreShape = {
  closeouts: [],
  transactions: [],
  sportsPlans: [],
  members: [],
  checkins: [],
  paymentMeta: {},
  settings: {},
};

function asFiniteNum(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function asStr(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

function resolveAccessRole(req: Request): 'owner' | 'gerant' | null {
  const gerantKey = typeof process.env.GERANT_KEY === 'string' ? process.env.GERANT_KEY.trim() : '';
  const ownerKey = typeof process.env.OWNER_KEY === 'string' ? process.env.OWNER_KEY.trim() : '';

  // Local preview convenience: only bypass when neither key is configured in env.
  if (!gerantKey && !ownerKey) {
    return 'gerant';
  }

  const header = req.header('x-access-key');
  const provided = typeof header === 'string' ? header.trim() : '';
  if (!provided) return null;

  if (gerantKey && timingSafeEqual(provided, gerantKey)) {
    return 'gerant';
  }
  if (ownerKey && timingSafeEqual(provided, ownerKey)) {
    return 'owner';
  }
  return null;
}

function readStore(): StoreShape {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      return {
        closeouts: [],
        transactions: [],
        sportsPlans: [],
        members: [],
        checkins: [],
        paymentMeta: {},
        settings: {},
      };
    }
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreShape>;
    return {
      closeouts: Array.isArray(parsed.closeouts) ? parsed.closeouts : [],
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      sportsPlans: Array.isArray(parsed.sportsPlans) ? parsed.sportsPlans : [],
      members: Array.isArray(parsed.members) ? parsed.members : [],
      checkins: Array.isArray(parsed.checkins) ? parsed.checkins : [],
      paymentMeta:
        parsed.paymentMeta && typeof parsed.paymentMeta === 'object' ? parsed.paymentMeta : {},
      settings: parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {},
    };
  } catch (err) {
    console.error('[server] failed to read store:', err);
    return { ...EMPTY_STORE, paymentMeta: {}, settings: {} };
  }
}

function writeStore(store: StoreShape): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpFile, DATA_FILE);
}

function upsertCloseout(store: StoreShape, c: Record<string, unknown>): CloseoutRow {
  const id = asStr(c.id).trim() || `closeout-${Date.now()}`;
  const date = asStr(c.date).trim() || new Date().toISOString().slice(0, 10);
  const openingFloat = asFiniteNum(c.opening_float, 0);
  const cashPayments = asFiniteNum(c.cash_payments, 0);
  const expenses = asFiniteNum(c.expenses, 0);
  const expectedCash = asFiniteNum(c.expected_cash, openingFloat + cashPayments - expenses);
  const actualCash = asFiniteNum(c.actual_cash, 0);
  const variance = asFiniteNum(c.variance, actualCash - expectedCash);
  const notes = asStr(c.notes, '').slice(0, 500);
  const saved: CloseoutRow = {
    id,
    gym_id: DEFAULT_GYM_ID,
    date,
    opening_float: openingFloat,
    cash_payments: cashPayments,
    expenses,
    expected_cash: expectedCash,
    actual_cash: actualCash,
    variance,
    notes,
    updated_at: new Date().toISOString(),
  };

  const idx = store.closeouts.findIndex((r) => r.id === id && r.gym_id === DEFAULT_GYM_ID);
  if (idx >= 0) store.closeouts[idx] = saved;
  else store.closeouts.push(saved);

  return saved;
}

function upsertTransaction(store: StoreShape, t: Record<string, unknown>): TransactionRow {
  const rawType = asStr(t.type).toLowerCase();
  const type: 'payment' | 'expense' = rawType === 'expense' ? 'expense' : 'payment';
  const id = asStr(t.id).trim() || `${type}-${Date.now()}`;
  const saved: TransactionRow = {
    id,
    gym_id: DEFAULT_GYM_ID,
    type,
    category: asStr(t.category, '').slice(0, 120),
    amount: asFiniteNum(t.amount, 0),
    payment_method: asStr(t.payment_method, 'cash').slice(0, 40),
    label: asStr(t.label, '').slice(0, 300),
    occurred_at: asStr(t.occurred_at).trim() || new Date().toISOString().slice(0, 19),
    updated_at: new Date().toISOString(),
  };

  const idx = store.transactions.findIndex((r) => r.id === id && r.gym_id === DEFAULT_GYM_ID);
  if (idx >= 0) store.transactions[idx] = saved;
  else store.transactions.push(saved);

  if (t.meta && typeof t.meta === 'object') {
    store.paymentMeta[id] = t.meta as Record<string, unknown>;
  }

  return saved;
}

function upsertByNumericId<T extends Record<string, unknown> & { id: number }>(
  list: T[],
  rec: Record<string, unknown>
): T {
  const id =
    typeof rec.id === 'number' && Number.isSafeInteger(rec.id) && rec.id > 0 ? rec.id : Date.now();
  const saved = { ...rec, id } as T;
  const idx = list.findIndex((item) => item.id === id);
  if (idx >= 0) list[idx] = saved;
  else list.push(saved);
  return saved;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/me', (req: Request, res: Response) => {
    const role = resolveAccessRole(req);
    res.setHeader('Cache-Control', 'no-store');
    if (!role) {
      res.status(401).json({ ok: false, error: 'Invalid or missing access key' });
      return;
    }
    res.json({ ok: true, role });
  });

  app.get('/api/sync', (req: Request, res: Response) => {
    const role = resolveAccessRole(req);
    if (!role) {
      res.status(401).json({ ok: false, error: 'Invalid or missing access key' });
      return;
    }

    const store = readStore();
    const closeouts = store.closeouts
      .filter((c) => c.gym_id === DEFAULT_GYM_ID)
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date) || b.updated_at.localeCompare(a.updated_at));
    const transactions = store.transactions
      .filter((tx) => tx.gym_id === DEFAULT_GYM_ID)
      .slice()
      .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
    const checkins = store.checkins
      .slice()
      .sort((a, b) => asStr(b.checkedInAt).localeCompare(asStr(a.checkedInAt)));

    const rawFloat = Number(store.settings.openingFloatMAD);
    const openingFloatMAD = Number.isFinite(rawFloat) && rawFloat >= 0 ? rawFloat : 0;

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      gymId: DEFAULT_GYM_ID,
      closeouts,
      transactions,
      sportsPlans: store.sportsPlans.slice().sort((a, b) => a.id - b.id),
      members: store.members.slice().sort((a, b) => a.id - b.id),
      checkins,
      paymentMeta: store.paymentMeta,
      openingFloatMAD,
    });
  });

  app.post('/api/sync', (req: Request, res: Response) => {
    const role = resolveAccessRole(req);
    if (!role) {
      res.status(401).json({ ok: false, error: 'Invalid or missing access key' });
      return;
    }
    if (role !== 'gerant') {
      res.status(403).json({ ok: false, error: 'Owner account is read-only' });
      return;
    }

    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ ok: false, error: 'Invalid JSON payload' });
      return;
    }

    const store = readStore();
    const kind = asStr(body.kind).toLowerCase();

    try {
      if (kind === 'closeout' || (body.closeout && typeof body.closeout === 'object')) {
        const target = (body.record ?? body.closeout) as Record<string, unknown>;
        const saved = upsertCloseout(store, target);
        writeStore(store);
        res.json({ ok: true, record: saved, closeout: saved });
        return;
      }

      if (kind === 'transaction' || (body.transaction && typeof body.transaction === 'object')) {
        const target = (body.record ?? body.transaction) as Record<string, unknown>;
        const saved = upsertTransaction(store, target);
        writeStore(store);
        res.json({ ok: true, record: saved, transaction: saved });
        return;
      }

      if (kind === 'member' && body.record && typeof body.record === 'object') {
        const saved = upsertByNumericId(store.members, body.record as Record<string, unknown>);
        writeStore(store);
        res.json({ ok: true, record: saved });
        return;
      }

      if (kind === 'checkin' && body.record && typeof body.record === 'object') {
        const saved = upsertByNumericId(store.checkins, body.record as Record<string, unknown>);
        writeStore(store);
        res.json({ ok: true, record: saved });
        return;
      }

      if (kind === 'sport_plan' && body.record && typeof body.record === 'object') {
        const saved = upsertByNumericId(store.sportsPlans, body.record as Record<string, unknown>);
        writeStore(store);
        res.json({ ok: true, record: saved });
        return;
      }

      if (kind === 'setting') {
        const key = asStr(body.key).trim();
        if (!key) {
          res.status(400).json({ ok: false, error: 'Setting key required' });
          return;
        }
        store.settings[key] = body.value ?? null;
        writeStore(store);
        res.json({ ok: true, key, value: body.value ?? null });
        return;
      }

      const closeoutsInput = Array.isArray(body.closeouts)
        ? (body.closeouts as Array<Record<string, unknown>>)
        : [];
      const transactionsInput = Array.isArray(body.transactions)
        ? (body.transactions as Array<Record<string, unknown>>)
        : [];

      if (closeoutsInput.length === 0 && transactionsInput.length === 0) {
        res.status(400).json({ ok: false, error: 'No valid record supplied' });
        return;
      }

      const savedCloseouts = closeoutsInput
        .filter((c) => c && typeof c === 'object')
        .map((c) => upsertCloseout(store, c));
      const savedTransactions = transactionsInput
        .filter((t) => t && typeof t === 'object')
        .map((t) => upsertTransaction(store, t));

      writeStore(store);
      res.json({
        ok: true,
        closeouts: savedCloseouts.length,
        transactions: savedTransactions.length,
        records: { closeouts: savedCloseouts, transactions: savedTransactions },
      });
    } catch (err) {
      console.error('[server] POST /api/sync error:', err);
      res.status(500).json({ ok: false, error: 'Database write error' });
    }
  });

  app.delete('/api/sync', (req: Request, res: Response) => {
    const role = resolveAccessRole(req);
    if (!role) {
      res.status(401).json({ ok: false, error: 'Invalid or missing access key' });
      return;
    }
    if (role !== 'gerant') {
      res.status(403).json({ ok: false, error: 'Owner account is read-only' });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const id = asStr(req.query.id ?? body.id).trim();
    const kind = asStr(req.query.kind ?? req.query.type ?? body.kind ?? body.type).toLowerCase();

    if (!id) {
      res.status(400).json({ ok: false, error: 'Missing record id' });
      return;
    }

    const store = readStore();
    if (kind === 'closeout') {
      store.closeouts = store.closeouts.filter((r) => !(r.id === id && r.gym_id === DEFAULT_GYM_ID));
    } else if (kind === 'transaction' || kind === 'payment' || kind === 'expense') {
      store.transactions = store.transactions.filter(
        (r) => !(r.id === id && r.gym_id === DEFAULT_GYM_ID)
      );
      delete store.paymentMeta[id];
    } else if (kind === 'member') {
      const numericId = Number(id);
      if (Number.isSafeInteger(numericId)) {
        store.members = store.members.filter((m) => m.id !== numericId);
        store.checkins = store.checkins.filter((c) => c.memberId !== numericId);
      }
    } else if (kind === 'sport_plan') {
      const numericId = Number(id);
      if (Number.isSafeInteger(numericId)) {
        store.sportsPlans = store.sportsPlans.filter((sp) => sp.id !== numericId);
      }
    } else {
      store.closeouts = store.closeouts.filter((r) => !(r.id === id && r.gym_id === DEFAULT_GYM_ID));
      store.transactions = store.transactions.filter(
        (r) => !(r.id === id && r.gym_id === DEFAULT_GYM_ID)
      );
      delete store.paymentMeta[id];
    }

    writeStore(store);
    res.json({ ok: true, id, deleted: true });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    process.env.DISABLE_HMR = 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });

    // HMR is disabled in preview; replace /@vite/client so it never tries to open a dead WebSocket.
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`
const styleMap = new Map();
export function updateStyle(id, content) {
  let style = styleMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    styleMap.set(id, style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = styleMap.get(id);
  if (style) {
    style.remove();
    styleMap.delete(id);
  }
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const [pathname, searchAndHash = ''] = url.split('?');
  const [search = '', hash = ''] = searchAndHash.split('#');
  return pathname + '?' + queryToInject + (search ? '&' + search : '') + (hash ? '#' + hash : '');
}
export function createHotContext() {
  const data = {};
  return {
    get data() { return data; },
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`[akhlij] server running on http://0.0.0.0:${port}`);
  });
}

void startServer();
