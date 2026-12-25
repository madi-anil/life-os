import { passcodeSchema, usernameSchema } from '@life-os/shared';
import { loadConfig } from './config.js';
import { createPool, withTransaction } from './db.js';
import { createLogger } from './logger.js';
import { hashSecret } from './services/crypto.js';

const config = loadConfig();
const logger = createLogger(config.logLevel);

const rawUsername = process.env.ADMIN_USERNAME;
const rawPasscode = process.env.ADMIN_PASSCODE;
const rawInviteCode = process.env.INITIAL_INVITE_CODE;

if (!rawUsername || !rawPasscode || !rawInviteCode) {
  logger.error('ADMIN_USERNAME, ADMIN_PASSCODE, and INITIAL_INVITE_CODE are required');
  process.exit(1);
}

const username = usernameSchema.parse(rawUsername).toLowerCase();
const passcode = passcodeSchema.parse(rawPasscode);
const inviteCode = rawInviteCode.trim();

if (inviteCode.length < 6) {
  logger.error('INITIAL_INVITE_CODE must be at least 6 characters');
  process.exit(1);
}

const pool = createPool(config.databaseUrlDirect, logger);

try {
  const [passcodeHash, inviteHash] = await Promise.all([
    hashSecret(passcode, config.passcodePepper),
    hashSecret(inviteCode, config.passcodePepper),
  ]);

  await withTransaction(pool, async (client) => {
    await client.query(
      `INSERT INTO group_settings (id, invite_code_hash, max_members, feature_flags)
       VALUES (true, $1, 10, '{}'::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [inviteHash],
    );

    const existing = await client.query(
      'SELECT id FROM users WHERE LOWER(username) = LOWER($1)',
      [username],
    );

    if (existing.rows[0]) {
      logger.info({ username }, 'Admin account already exists; skipping insert');
    } else {
      await client.query(
        `INSERT INTO users (username, name, passcode_hash, role)
         VALUES ($1, $2, $3, 'admin')`,
        [username, 'Admin', passcodeHash],
      );
      logger.info({ username }, 'Seeded initial admin account');
    }
  });
} catch (err) {
  logger.error({ err: err.message }, 'seed:admin failed');
  process.exitCode = 1;
} finally {
  await pool.end();
}
