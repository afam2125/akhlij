-- Migration 0002: Create append-only audit_logs table (OWNER_KEY read-only)
-- Database: akhlij-db (Cloudflare D1 / SQLite)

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
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_filters ON audit_logs (action, actor_role, is_demo);
