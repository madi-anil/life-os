CREATE TABLE IF NOT EXISTS habits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 120),
  target_per_week INTEGER NOT NULL DEFAULT 5 CHECK (target_per_week BETWEEN 1 AND 7),
  goal_id UUID REFERENCES goals(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS habits_user_id_idx ON habits (user_id, created_at ASC);

CREATE TABLE IF NOT EXISTS habit_logs (
  habit_id UUID NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  log_date DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('DONE', 'FROZEN')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (habit_id, log_date)
);

CREATE INDEX IF NOT EXISTS habit_logs_user_date_idx ON habit_logs (user_id, log_date DESC);

ALTER TABLE ick_items
  ADD COLUMN IF NOT EXISTS reason_why TEXT
    CHECK (reason_why IS NULL OR char_length(reason_why) <= 280);

ALTER TABLE ick_items
  ADD COLUMN IF NOT EXISTS cost_inr NUMERIC(10, 2)
    CHECK (cost_inr IS NULL OR cost_inr >= 0);

ALTER TABLE ick_items
  ADD COLUMN IF NOT EXISTS minutes_saved INTEGER
    CHECK (minutes_saved IS NULL OR (minutes_saved >= 0 AND minutes_saved <= 1440));

CREATE TABLE IF NOT EXISTS ick_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ick_id UUID NOT NULL REFERENCES ick_items(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('PLEDGE', 'SLIP')),
  event_date DATE NOT NULL,
  trigger_tag TEXT CHECK (
    trigger_tag IS NULL OR trigger_tag IN ('Bored', 'Stressed', 'Late Night', 'Social', 'Tired')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS ick_events_daily_pledge_uidx
  ON ick_events (ick_id, event_date) WHERE event_type = 'PLEDGE';

CREATE INDEX IF NOT EXISTS ick_events_user_date_idx ON ick_events (user_id, event_date DESC);
CREATE INDEX IF NOT EXISTS ick_events_ick_date_idx ON ick_events (ick_id, event_date DESC);
