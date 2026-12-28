-- 1. Single-row circle configuration & optional first-run Moderator hash
CREATE TABLE IF NOT EXISTS circle_settings (
  id                       SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  max_members              SMALLINT NOT NULL DEFAULT 10 CHECK (max_members BETWEEN 10 AND 20),
  announcement             VARCHAR(280) NOT NULL DEFAULT '',
  moderator_passcode_salt  TEXT,
  moderator_passcode_hash  TEXT,
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO circle_settings (id, max_members, announcement)
VALUES (1, 10, '')
ON CONFLICT (id) DO NOTHING;

-- 2. Registered friend accounts (10–20 rows max)
CREATE TABLE IF NOT EXISTS circle_members (
  username        VARCHAR(24) PRIMARY KEY,
  display_name    VARCHAR(40) NOT NULL,
  role            VARCHAR(16) NOT NULL DEFAULT 'member'
                  CHECK (role IN ('owner', 'member')),
  pin_salt        TEXT NOT NULL,
  pin_hash        TEXT NOT NULL,
  locked          BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_active_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Per-member planner state (public slice + opaque AES-256-GCM ciphertext)
CREATE TABLE IF NOT EXISTS circle_vaults (
  username           VARCHAR(24) PRIMARY KEY
                     REFERENCES circle_members(username)
                     ON DELETE CASCADE,
  public_state       JSONB,
  encrypted_private  JSONB,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Persistent sessions (store SHA-256 hash of raw Bearer token, never raw token)
CREATE TABLE IF NOT EXISTS circle_sessions (
  token_hash   CHAR(64) PRIMARY KEY,
  actor        VARCHAR(48) NOT NULL,
  role         VARCHAR(16) NOT NULL
               CHECK (role IN ('owner', 'member', 'moderator')),
  expires_at   TIMESTAMPTZ NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Newest-first activity audit log (prune old rows to keep Neon Free storage light)
CREATE TABLE IF NOT EXISTS circle_audit_logs (
  id          UUID PRIMARY KEY,
  actor       VARCHAR(48) NOT NULL,
  role        VARCHAR(16) NOT NULL
              CHECK (role IN ('owner', 'member', 'moderator', 'system')),
  action      VARCHAR(64) NOT NULL,
  target      VARCHAR(80) NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Helpful Indexes
CREATE INDEX IF NOT EXISTS idx_circle_members_last_active
  ON circle_members (last_active_at DESC);

CREATE INDEX IF NOT EXISTS idx_circle_sessions_actor
  ON circle_sessions (actor);

CREATE INDEX IF NOT EXISTS idx_circle_sessions_expires_at
  ON circle_sessions (expires_at);

CREATE INDEX IF NOT EXISTS idx_circle_audit_logs_created_at
  ON circle_audit_logs (created_at DESC);
