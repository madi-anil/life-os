-- 022_planner_2027_addons.sql
-- Additive 2027 Planner tables (Food, Workouts, Weekly Time-Blocks, Life Wheel, 12 Goals/Chapters, Story, Extended Daily).
-- Leaves 014_year_tracker_2027.sql (4 areas) and existing goals (5-goal cap) completely untouched.
-- Water & mood stay linked to existing daily_logs as the single source of truth.

CREATE TABLE IF NOT EXISTS planner_preferences (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  world TEXT NOT NULL DEFAULT 'rose'
    CHECK (world IN ('violet', 'midnight', 'sky', 'stone', 'rose')),
  sound_enabled BOOLEAN NOT NULL DEFAULT true,
  diet TEXT NOT NULL DEFAULT 'all'
    CHECK (diet IN ('veg', 'egg', 'all')),
  rest_seconds INT NOT NULL DEFAULT 90
    CHECK (rest_seconds IN (60, 90, 120)),
  auto_rest BOOLEAN NOT NULL DEFAULT true,
  day_off INT NOT NULL DEFAULT 6
    CHECK (day_off BETWEEN 0 AND 6),
  word_from TEXT NOT NULL DEFAULT 'Busy'
    CHECK (char_length(word_from) <= 40),
  word_to TEXT NOT NULL DEFAULT 'Bloom'
    CHECK (char_length(word_to) <= 40),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS planner_daily_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entry_date DATE NOT NULL,
  energy INT CHECK (energy IS NULL OR energy BETWEEN 1 AND 5),
  sleep_hours NUMERIC(4,2) CHECK (sleep_hours IS NULL OR (sleep_hours >= 0 AND sleep_hours <= 16)),
  supplements JSONB NOT NULL DEFAULT '{"iron":false,"c":false,"pro":false}'::jsonb,
  steps INT NOT NULL DEFAULT 0 CHECK (steps BETWEEN 0 AND 100000),
  reading_pages INT NOT NULL DEFAULT 0 CHECK (reading_pages BETWEEN 0 AND 2000),
  calm_habits JSONB NOT NULL DEFAULT '{"nophone":false,"journal":false,"date":false}'::jsonb,
  posted BOOLEAN NOT NULL DEFAULT false,
  one_line TEXT NOT NULL DEFAULT '' CHECK (char_length(one_line) <= 280),
  my_three JSONB NOT NULL DEFAULT '[]'::jsonb,
  gym_done BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, entry_date)
);

CREATE INDEX IF NOT EXISTS planner_daily_entries_user_date_idx
  ON planner_daily_entries (user_id, entry_date DESC);

CREATE TABLE IF NOT EXISTS planner_time_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  week_start DATE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 160),
  day_index INT NOT NULL CHECK (day_index BETWEEN 0 AND 6),
  start_min INT NOT NULL CHECK (start_min BETWEEN 360 AND 1380),
  duration_min INT NOT NULL DEFAULT 60 CHECK (duration_min BETWEEN 15 AND 720),
  area_key TEXT NOT NULL DEFAULT 'hop'
    CHECK (area_key IN ('hop', 'content', 'mba', 'body', 'mind', 'money', 'love', 'travel', 'other')),
  is_recurring BOOLEAN NOT NULL DEFAULT false,
  recurrence_days JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_done BOOLEAN NOT NULL DEFAULT false,
  done_weeks JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS planner_time_blocks_user_week_idx
  ON planner_time_blocks (user_id, week_start, day_index, start_min);

CREATE TABLE IF NOT EXISTS planner_later_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text TEXT NOT NULL CHECK (char_length(trim(text)) BETWEEN 1 AND 240),
  is_done BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS planner_later_items_user_idx
  ON planner_later_items (user_id, is_done, created_at DESC);

CREATE TABLE IF NOT EXISTS planner_meals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  meal_date DATE NOT NULL,
  slot TEXT NOT NULL CHECK (slot IN ('breakfast', 'lunch', 'snack', 'dinner')),
  label TEXT NOT NULL CHECK (char_length(trim(label)) BETWEEN 1 AND 160),
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  eaten BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, meal_date, slot)
);

CREATE INDEX IF NOT EXISTS planner_meals_user_date_idx
  ON planner_meals (user_id, meal_date ASC);

CREATE TABLE IF NOT EXISTS planner_shopping_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  week_start DATE NOT NULL,
  label TEXT NOT NULL CHECK (char_length(trim(label)) BETWEEN 1 AND 120),
  is_extra BOOLEAN NOT NULL DEFAULT false,
  checked BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, week_start, label)
);

CREATE INDEX IF NOT EXISTS planner_shopping_items_user_week_idx
  ON planner_shopping_items (user_id, week_start);

CREATE TABLE IF NOT EXISTS planner_workout_splits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  split_key TEXT NOT NULL CHECK (split_key IN ('A', 'B', 'C', 'D')),
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 120),
  exercises JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, split_key)
);

CREATE TABLE IF NOT EXISTS planner_workout_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  log_date DATE NOT NULL,
  split_key TEXT NOT NULL CHECK (split_key IN ('A', 'B', 'C', 'D')),
  warmup JSONB NOT NULL DEFAULT '[false,false,false]'::jsonb,
  sets_done JSONB NOT NULL DEFAULT '{}'::jsonb,
  weights_kg JSONB NOT NULL DEFAULT '{}'::jsonb,
  completed BOOLEAN NOT NULL DEFAULT false,
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, log_date, split_key)
);

CREATE INDEX IF NOT EXISTS planner_workout_logs_user_date_idx
  ON planner_workout_logs (user_id, log_date DESC);

CREATE TABLE IF NOT EXISTS planner_wheel_ratings (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  area_key TEXT NOT NULL
    CHECK (area_key IN ('hop', 'content', 'mba', 'body', 'mind', 'money', 'love', 'travel')),
  score INT NOT NULL CHECK (score BETWEEN 1 AND 10),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, area_key)
);

CREATE TABLE IF NOT EXISTS planner_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  goal_key TEXT,
  area_key TEXT NOT NULL
    CHECK (area_key IN ('hop', 'content', 'mba', 'body', 'mind', 'money', 'love', 'travel')),
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 160),
  kind TEXT NOT NULL DEFAULT 'milestone'
    CHECK (kind IN ('milestone', 'counter', 'jar', 'auto', 'secret')),
  target_value NUMERIC(12,2) NOT NULL DEFAULT 4,
  current_value NUMERIC(12,2) NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT '' CHECK (char_length(unit) <= 30),
  chapters JSONB NOT NULL DEFAULT '{"ch1":false,"ch2":false,"ch3":false,"ch4":false}'::jsonb,
  is_secret BOOLEAN NOT NULL DEFAULT false,
  sort_order INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS planner_goals_user_sort_idx
  ON planner_goals (user_id, sort_order ASC, id ASC);

CREATE TABLE IF NOT EXISTS planner_story (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  proud_of TEXT NOT NULL DEFAULT '' CHECK (char_length(proud_of) <= 4000),
  drained_me TEXT NOT NULL DEFAULT '' CHECK (char_length(drained_me) <= 4000),
  becoming TEXT NOT NULL DEFAULT '' CHECK (char_length(becoming) <= 4000),
  swaps JSONB NOT NULL DEFAULT '[{"from":"","to":""},{"from":"","to":""},{"from":"","to":""}]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
