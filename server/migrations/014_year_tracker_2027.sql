-- Additive 2027 Year Tracker tables (habit entries and per-user year configs).
-- Keeps existing migrations 001-013 untouched.

CREATE TABLE IF NOT EXISTS year_tracker_entries (
  id SERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entry_date DATE NOT NULL,
  area_key TEXT NOT NULL CHECK (area_key IN ('mind', 'body', 'career', 'ai')),
  habit_key TEXT NOT NULL,
  value SMALLINT NOT NULL DEFAULT 1 CHECK (value IN (0, 1)),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, entry_date, area_key, habit_key)
);

CREATE INDEX IF NOT EXISTS year_tracker_entries_user_date_idx
  ON year_tracker_entries (user_id, entry_date ASC);

CREATE TABLE IF NOT EXISTS year_tracker_configs (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  year SMALLINT NOT NULL DEFAULT 2027,
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, year)
);
