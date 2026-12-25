CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username VARCHAR(30) NOT NULL CHECK (char_length(username) BETWEEN 3 AND 30 AND username ~ '^[A-Za-z0-9_]+$'),
  name VARCHAR(80) NOT NULL CHECK (char_length(trim(name)) >= 1),
  passcode_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  failed_attempts INTEGER NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  locked_until TIMESTAMPTZ,
  session_version INTEGER NOT NULL DEFAULT 1 CHECK (session_version >= 1),
  last_login_at TIMESTAMPTZ,
  theme_mode TEXT NOT NULL DEFAULT 'system' CHECK (theme_mode IN ('light', 'dark', 'system')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_uidx ON users (LOWER(username));

CREATE TABLE IF NOT EXISTS group_settings (
  id BOOLEAN PRIMARY KEY DEFAULT true CHECK (id),
  invite_code_hash TEXT NOT NULL,
  max_members INTEGER NOT NULL DEFAULT 10 CHECK (max_members >= 1 AND max_members <= 100),
  feature_flags JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS ick_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(160) NOT NULL CHECK (char_length(trim(title)) >= 1),
  counter_goal VARCHAR(200) NOT NULL CHECK (char_length(trim(counter_goal)) >= 1),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ick_items_user_id_idx ON ick_items (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS vision_boards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  year INTEGER NOT NULL DEFAULT 2027 CHECK (year BETWEEN 2025 AND 2100),
  anchor_quote VARCHAR(240) NOT NULL DEFAULT '',
  categories JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, year)
);

CREATE TABLE IF NOT EXISTS tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ick_id UUID REFERENCES ick_items(id) ON DELETE SET NULL,
  title VARCHAR(160) NOT NULL CHECK (char_length(trim(title)) >= 1),
  on_board BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'TODO' CHECK (status IN ('TODO', 'IN_PROGRESS', 'DONE')),
  task_date DATE,
  start_time TIME,
  end_time TIME,
  duration_min INTEGER NOT NULL DEFAULT 30 CHECK (duration_min BETWEEN 5 AND 720),
  energy_level TEXT NOT NULL DEFAULT 'medium' CHECK (energy_level IN ('high', 'medium', 'low')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (start_time IS NULL OR end_time IS NULL OR end_time > start_time)
);

CREATE INDEX IF NOT EXISTS tasks_user_date_idx ON tasks (user_id, task_date);
CREATE INDEX IF NOT EXISTS tasks_user_status_idx ON tasks (user_id, status);
CREATE INDEX IF NOT EXISTS tasks_user_ick_idx ON tasks (user_id, ick_id) WHERE ick_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS daily_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  log_date DATE NOT NULL,
  water_count INTEGER NOT NULL DEFAULT 0 CHECK (water_count >= 0 AND water_count <= 100),
  mood_pixel TEXT CHECK (mood_pixel IS NULL OR mood_pixel IN ('great', 'good', 'okay', 'low', 'rough')),
  focus_minutes INTEGER NOT NULL DEFAULT 0 CHECK (focus_minutes >= 0 AND focus_minutes <= 1440),
  extra_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (user_id, log_date)
);

CREATE TABLE IF NOT EXISTS expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(160) NOT NULL CHECK (char_length(trim(title)) >= 1),
  amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  category TEXT NOT NULL CHECK (category IN ('Food', 'Travel', 'Bills', 'Shopping', 'Other')),
  spent_on DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS expenses_user_spent_on_idx ON expenses (user_id, spent_on DESC, created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS budgets (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('Food', 'Travel', 'Bills', 'Shopping', 'Other')),
  monthly_limit NUMERIC(10, 2) NOT NULL CHECK (monthly_limit >= 0),
  PRIMARY KEY (user_id, category)
);
