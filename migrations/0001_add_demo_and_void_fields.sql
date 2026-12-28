-- Migration 0001: Add demo/training flags and anti-fraud soft-void columns
-- Database: akhlij-db (Cloudflare D1 / SQLite)
-- Note: Run each migration once. SQLite does not support ALTER TABLE ... ADD COLUMN IF NOT EXISTS.

-- Ensure auxiliary tables exist on fresh databases before altering them
CREATE TABLE IF NOT EXISTS gym_members (
  id INTEGER PRIMARY KEY,
  gym_id TEXT NOT NULL,
  member_code TEXT NOT NULL,
  data_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS gym_checkins (
  id INTEGER PRIMARY KEY,
  gym_id TEXT NOT NULL,
  member_id INTEGER NOT NULL,
  checked_in_at TEXT NOT NULL,
  data_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Training / demo data markers
ALTER TABLE gym_members ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0;
ALTER TABLE gym_members ADD COLUMN demo_batch TEXT;

ALTER TABLE transactions ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0;
ALTER TABLE transactions ADD COLUMN demo_batch TEXT;

ALTER TABLE gym_checkins ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0;
ALTER TABLE gym_checkins ADD COLUMN demo_batch TEXT;

ALTER TABLE closeouts ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0;
ALTER TABLE closeouts ADD COLUMN demo_batch TEXT;

-- Anti-fraud soft-void metadata (replaces hard deletes on transactions & closeouts)
ALTER TABLE transactions ADD COLUMN voided_at TEXT;
ALTER TABLE transactions ADD COLUMN voided_by_role TEXT;
ALTER TABLE transactions ADD COLUMN void_reason TEXT;

ALTER TABLE closeouts ADD COLUMN voided_at TEXT;
ALTER TABLE closeouts ADD COLUMN voided_by_role TEXT;
ALTER TABLE closeouts ADD COLUMN void_reason TEXT;

-- Indexes for fast filtering by demo flag and active/voided status
CREATE INDEX IF NOT EXISTS idx_gym_members_demo ON gym_members (gym_id, is_demo);
CREATE INDEX IF NOT EXISTS idx_gym_checkins_demo ON gym_checkins (gym_id, is_demo);
CREATE INDEX IF NOT EXISTS idx_transactions_demo_void ON transactions (gym_id, is_demo, voided_at);
CREATE INDEX IF NOT EXISTS idx_closeouts_demo_void ON closeouts (gym_id, is_demo, voided_at);
