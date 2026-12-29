-- Additive multi-board Vision Studio & custom templates tables.
-- Keeps existing vision_boards (user_id, year) completely intact for backwards compatibility.

CREATE TABLE IF NOT EXISTS vision_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(60) NOT NULL,
  mood VARCHAR(200) NOT NULL DEFAULT '',
  palette JSONB NOT NULL DEFAULT '{}'::jsonb,
  areas JSONB NOT NULL DEFAULT '[]'::jsonb,
  questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS vision_templates_user_idx
  ON vision_templates (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS vision_multi_boards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(80) NOT NULL DEFAULT '2027 Vision Board',
  template_id VARCHAR(80) NOT NULL DEFAULT 'editorial-clean',
  anchor_quote VARCHAR(240) NOT NULL DEFAULT '',
  palette JSONB NOT NULL DEFAULT '{}'::jsonb,
  areas JSONB NOT NULL DEFAULT '[]'::jsonb,
  wallpaper_mode VARCHAR(24) NOT NULL DEFAULT 'dots'
    CHECK (wallpaper_mode IN ('collage', 'dots', 'hybrid')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS vision_multi_boards_user_idx
  ON vision_multi_boards (user_id, updated_at DESC);
