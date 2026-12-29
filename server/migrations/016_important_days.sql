-- Additive private Important Days table (birthdays, anniversaries, festivals, exams, milestones).
-- Keeps existing migrations 001-015 untouched. Private per-user records only.

CREATE TABLE IF NOT EXISTS important_days (
  id SERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  day_date DATE NOT NULL,
  recurring_yearly BOOLEAN NOT NULL DEFAULT true,
  category TEXT NOT NULL DEFAULT 'personal' CHECK (category IN ('birthday','anniversary','festival','exam','milestone','personal')),
  note TEXT NOT NULL DEFAULT '',
  custom_nudge TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS important_days_user_date_idx
  ON important_days (user_id, day_date ASC);
