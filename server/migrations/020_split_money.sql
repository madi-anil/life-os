CREATE TABLE IF NOT EXISTS split_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 80),
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invite_token_hash TEXT,
  invite_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS split_groups_created_by_idx
  ON split_groups (created_by);

CREATE INDEX IF NOT EXISTS split_groups_invite_token_hash_idx
  ON split_groups (invite_token_hash)
  WHERE invite_token_hash IS NOT NULL;

CREATE TABLE IF NOT EXISTS split_group_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES split_groups(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  display_name TEXT NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 1 AND 60),
  upi_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS split_group_members_group_user_uidx
  ON split_group_members (group_id, user_id)
  WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS split_group_members_group_id_idx
  ON split_group_members (group_id);

CREATE INDEX IF NOT EXISTS split_group_members_user_id_idx
  ON split_group_members (user_id)
  WHERE user_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS split_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES split_groups(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  paid_by_member_id UUID NOT NULL REFERENCES split_group_members(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 160),
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  split_type TEXT NOT NULL CHECK (split_type IN ('equal', 'exact', 'percent')),
  shares_json JSONB NOT NULL,
  spent_on DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS split_expenses_group_id_idx
  ON split_expenses (group_id, spent_on DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS split_settlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES split_groups(id) ON DELETE CASCADE,
  from_member_id UUID NOT NULL REFERENCES split_group_members(id) ON DELETE CASCADE,
  to_member_id UUID NOT NULL REFERENCES split_group_members(id) ON DELETE CASCADE,
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  settled_on DATE NOT NULL,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (from_member_id <> to_member_id)
);

CREATE INDEX IF NOT EXISTS split_settlements_group_id_idx
  ON split_settlements (group_id, settled_on DESC, created_at DESC);
