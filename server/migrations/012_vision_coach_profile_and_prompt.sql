-- Additive columns for Vision Coach profile, North Star hero, shared style line,
-- saved 9:16 master image prompt, and the 4th 'north-star' Studio wallpaper mode.
-- Keeps existing migrations 001-011 and vision_boards completely untouched.

ALTER TABLE vision_multi_boards
  ADD COLUMN IF NOT EXISTS profile JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS north_star JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS style_line VARCHAR(240) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS master_image_prompt TEXT NOT NULL DEFAULT '';

ALTER TABLE vision_multi_boards
  DROP CONSTRAINT IF EXISTS vision_multi_boards_wallpaper_mode_check;

ALTER TABLE vision_multi_boards
  ADD CONSTRAINT vision_multi_boards_wallpaper_mode_check
  CHECK (wallpaper_mode IN ('collage', 'dots', 'hybrid', 'north-star'));
