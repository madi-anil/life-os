CREATE TABLE IF NOT EXISTS goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 120),
  color_token TEXT NOT NULL DEFAULT 'marigold'
    CHECK (color_token IN ('marigold', 'leaf', 'sky', 'dusk', 'rose')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS goals_user_id_idx ON goals (user_id, created_at ASC);

ALTER TABLE tasks
  ADD COLUMN IF NOT EXISTS goal_id UUID REFERENCES goals(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS tasks_user_goal_idx
  ON tasks (user_id, goal_id) WHERE goal_id IS NOT NULL;

ALTER TABLE daily_logs
  ADD COLUMN IF NOT EXISTS reflection_note TEXT
    CHECK (reflection_note IS NULL OR char_length(reflection_note) <= 240);

ALTER TABLE daily_logs
  ADD COLUMN IF NOT EXISTS wrapped_up_at TIMESTAMPTZ;
