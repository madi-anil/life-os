ALTER TABLE daily_logs
  DROP CONSTRAINT IF EXISTS daily_logs_mood_pixel_check;

ALTER TABLE daily_logs
  ADD CONSTRAINT daily_logs_mood_pixel_check
  CHECK (
    mood_pixel IS NULL
    OR mood_pixel IN ('peak_great', 'great', 'good', 'okay', 'low', 'rough')
  );

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS preferences JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE daily_logs
  ADD COLUMN IF NOT EXISTS bath_done BOOLEAN NOT NULL DEFAULT false;
