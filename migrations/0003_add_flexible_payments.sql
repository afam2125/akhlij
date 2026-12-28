-- Migration 0003: Flexible custom payments, partial installments, and outstanding balance tracking
-- Note: SQLite/D1 does not support `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`.
-- Run once per environment. Backend also checks PRAGMA table_info safely at runtime.

ALTER TABLE gym_members ADD COLUMN plan_price REAL NOT NULL DEFAULT 0;
ALTER TABLE gym_members ADD COLUMN amount_paid REAL NOT NULL DEFAULT 0;
ALTER TABLE gym_members ADD COLUMN balance_due REAL NOT NULL DEFAULT 0;
ALTER TABLE gym_members ADD COLUMN payment_status TEXT NOT NULL DEFAULT 'PAID';

ALTER TABLE transactions ADD COLUMN payment_type TEXT NOT NULL DEFAULT 'FULL';

CREATE INDEX IF NOT EXISTS idx_gym_members_payment_status ON gym_members (gym_id, payment_status, balance_due);
CREATE INDEX IF NOT EXISTS idx_transactions_payment_type ON transactions (gym_id, payment_type);
