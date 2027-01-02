-- 023_user_ai_byok.sql
-- Per-user AI mode preference ('chatbot' default vs 'byok') and encrypted multi-provider API keys.
-- Strictly excluded from /api/auth/me, /api/me/export, admin /preview, and admin /backup.

CREATE TABLE IF NOT EXISTS user_ai_settings (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  ai_mode TEXT NOT NULL DEFAULT 'chatbot'
    CHECK (ai_mode IN ('chatbot', 'byok')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS user_ai_providers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL
    CHECK (provider IN ('gemini', 'nvidia', 'grok', 'claude', 'custom')),
  api_key_enc TEXT NOT NULL,
  api_key_last4 VARCHAR(8),
  base_url TEXT,
  default_model TEXT,
  is_active BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, provider)
);

CREATE INDEX IF NOT EXISTS user_ai_providers_user_active_idx
  ON user_ai_providers (user_id, is_active)
  WHERE is_active = true;
