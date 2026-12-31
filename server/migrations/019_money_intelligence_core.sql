ALTER TABLE expenses
  ADD COLUMN IF NOT EXISTS entry_type TEXT NOT NULL DEFAULT 'expense' CHECK (entry_type IN ('expense', 'income')),
  ADD COLUMN IF NOT EXISTS merchant TEXT,
  ADD COLUMN IF NOT EXISTS payment_method TEXT NOT NULL DEFAULT 'upi',
  ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS dedupe_hash TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS expenses_user_dedupe_idx
  ON expenses (user_id, dedupe_hash)
  WHERE dedupe_hash IS NOT NULL;

ALTER TABLE budgets
  ADD COLUMN IF NOT EXISTS weekly_cap NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS rollover_enabled BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS credit_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 80),
  last4 TEXT,
  credit_limit NUMERIC(12, 2) NOT NULL CHECK (credit_limit > 0),
  current_balance NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (current_balance >= 0),
  due_day INTEGER NOT NULL CHECK (due_day BETWEEN 1 AND 31),
  statement_day INTEGER CHECK (statement_day BETWEEN 1 AND 31),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS credit_cards_user_idx
  ON credit_cards (user_id, due_day ASC, created_at ASC);

CREATE TABLE IF NOT EXISTS loan_emis (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 120),
  principal NUMERIC(12, 2) NOT NULL CHECK (principal > 0),
  annual_rate_pct NUMERIC(5, 2) NOT NULL CHECK (annual_rate_pct >= 0 AND annual_rate_pct <= 100),
  tenure_months INTEGER NOT NULL CHECK (tenure_months BETWEEN 1 AND 600),
  paid_months INTEGER NOT NULL DEFAULT 0 CHECK (paid_months >= 0),
  emi_amount NUMERIC(12, 2) NOT NULL CHECK (emi_amount > 0),
  due_day INTEGER NOT NULL DEFAULT 5 CHECK (due_day BETWEEN 1 AND 31),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (paid_months <= tenure_months)
);

CREATE INDEX IF NOT EXISTS loan_emis_user_idx
  ON loan_emis (user_id, due_day ASC, created_at ASC);

CREATE TABLE IF NOT EXISTS savings_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 120),
  target_amount NUMERIC(12, 2) NOT NULL CHECK (target_amount > 0),
  current_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (current_amount >= 0),
  target_date DATE,
  monthly_contribution NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (monthly_contribution >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS savings_goals_user_idx
  ON savings_goals (user_id, is_active, created_at ASC);
