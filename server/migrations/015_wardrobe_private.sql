-- Additive private Wardrobe tables (items, outfits, daily plans, packing lists).
-- Keeps existing migrations 001-014 untouched. Private per-user records only.

CREATE TABLE IF NOT EXISTS wardrobe_items (
  id SERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  colors JSONB NOT NULL DEFAULT '[]'::jsonb,
  seasons JSONB NOT NULL DEFAULT '["all"]'::jsonb,
  occasions JSONB NOT NULL DEFAULT '["casual"]'::jsonb,
  brand TEXT NOT NULL DEFAULT '',
  purchase_price NUMERIC(10, 2),
  wear_count INT NOT NULL DEFAULT 0 CHECK (wear_count >= 0),
  last_worn_at TIMESTAMPTZ,
  local_image_id TEXT,
  favorite BOOLEAN NOT NULL DEFAULT false,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS wardrobe_items_user_cat_idx
  ON wardrobe_items (user_id, category, created_at DESC);

CREATE TABLE IF NOT EXISTS wardrobe_outfits (
  id SERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  item_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  occasion TEXT NOT NULL DEFAULT 'casual',
  notes TEXT NOT NULL DEFAULT '',
  layout JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS wardrobe_outfits_user_created_idx
  ON wardrobe_outfits (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS wardrobe_plans (
  id SERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_date DATE NOT NULL,
  outfit_id INT REFERENCES wardrobe_outfits(id) ON DELETE SET NULL,
  item_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  weather_tag TEXT NOT NULL DEFAULT 'mild',
  worn BOOLEAN NOT NULL DEFAULT false,
  UNIQUE (user_id, plan_date)
);

CREATE TABLE IF NOT EXISTS wardrobe_packing_lists (
  id SERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  days INT NOT NULL DEFAULT 5 CHECK (days BETWEEN 1 AND 60),
  weather TEXT NOT NULL DEFAULT 'mild',
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS wardrobe_packing_lists_user_created_idx
  ON wardrobe_packing_lists (user_id, created_at DESC);
