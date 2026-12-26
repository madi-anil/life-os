CREATE TABLE IF NOT EXISTS diary_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entry_date DATE NOT NULL,
  title VARCHAR(160) NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  template_type TEXT NOT NULL DEFAULT 'blank'
    CHECK (template_type IN ('blank', 'three_good_things', 'morning_night', 'custom')),
  mood_emoji TEXT NULL,
  tags TEXT[] NOT NULL DEFAULT '{}',
  image_url TEXT NULL,
  theme_preset TEXT NOT NULL DEFAULT 'dark_minimal'
    CHECK (theme_preset IN ('dark_minimal', 'warm_paper', 'lined_notebook')),
  font_preset TEXT NOT NULL DEFAULT 'sans'
    CHECK (font_preset IN ('sans', 'serif', 'mono')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS diary_entries_user_date_idx
  ON diary_entries (user_id, entry_date DESC, created_at DESC);
