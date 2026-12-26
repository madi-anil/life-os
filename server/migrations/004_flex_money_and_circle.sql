ALTER TABLE budgets
  ADD COLUMN IF NOT EXISTS bucket TEXT NOT NULL DEFAULT 'flexible'
    CHECK (bucket IN ('fixed', 'non_monthly', 'flexible'));

CREATE TABLE IF NOT EXISTS recurring_bills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 160),
  amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  category TEXT NOT NULL CHECK (category IN ('Food', 'Travel', 'Bills', 'Shopping', 'Other')),
  due_day INTEGER NOT NULL CHECK (due_day BETWEEN 1 AND 31),
  last_paid_on DATE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS recurring_bills_user_idx
  ON recurring_bills (user_id, due_day ASC, created_at ASC);

CREATE TABLE IF NOT EXISTS weekly_circle_shares (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  week_start DATE NOT NULL,
  task_completion_pct INTEGER NOT NULL CHECK (task_completion_pct BETWEEN 0 AND 100),
  habit_strength_pct INTEGER NOT NULL CHECK (habit_strength_pct BETWEEN 0 AND 100),
  win_note TEXT NOT NULL DEFAULT '' CHECK (char_length(win_note) <= 140),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, week_start)
);

CREATE INDEX IF NOT EXISTS weekly_circle_shares_week_idx
  ON weekly_circle_shares (week_start DESC, created_at DESC);
