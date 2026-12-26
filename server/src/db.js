import pg from 'pg';

const { Pool, types } = pg;

// Return PostgreSQL DATE (OID 1082) as raw YYYY-MM-DD strings instead of JS Date objects.
types.setTypeParser(1082, (val) => val);

/**
 * Resolve pg Pool connection settings so Neon (*.neon.tech) connections always use
 * verified TLS without disabling rejectUnauthorized or setting uselibpqcompat=true,
 * while local/CI Postgres and explicit disable/verify modes stay native.
 */
export function resolvePoolConfig(
  connectionString,
  _nodeEnv = process.env.NODE_ENV,
  pgSslMode = process.env.PGSSLMODE,
) {
  if (typeof connectionString !== 'string' || connectionString.startsWith('/')) {
    return { connectionString };
  }

  let parsed;
  try {
    parsed = new URL(connectionString);
  } catch {
    return { connectionString };
  }

  const hostname = parsed.hostname.toLowerCase();
  const sslMode = (parsed.searchParams.get('sslmode') || '').toLowerCase();
  const sslParam = (parsed.searchParams.get('ssl') || '').toLowerCase();
  const hasRootCert = parsed.searchParams.has('sslrootcert');
  const envSslMode = (pgSslMode || '').toLowerCase();

  if (
    sslMode === 'disable' ||
    sslParam === 'false' ||
    sslParam === '0' ||
    envSslMode === 'disable'
  ) {
    return { connectionString };
  }

  if (hasRootCert || sslMode === 'verify-ca' || sslMode === 'verify-full') {
    if (hostname.endsWith('.neon.tech') && parsed.searchParams.has('uselibpqcompat')) {
      parsed.searchParams.delete('uselibpqcompat');
      return { connectionString: parsed.toString() };
    }
    return { connectionString };
  }

  const isNeonHost = hostname.endsWith('.neon.tech');

  // Neon presents a publicly trusted TLS certificate. Never disable rejectUnauthorized
  // or inject uselibpqcompat=true for Neon: pg-connection-string >= 2.10 validates
  // sslmode=require and sslmode=verify-full natively.
  if (isNeonHost) {
    let changed = false;
    if (sslParam === 'true' || sslParam === '1') {
      parsed.searchParams.delete('ssl');
      changed = true;
    }
    if (parsed.searchParams.has('uselibpqcompat')) {
      parsed.searchParams.delete('uselibpqcompat');
      changed = true;
    }
    if (!sslMode || sslMode === 'prefer' || sslMode === 'no-verify') {
      parsed.searchParams.set('sslmode', 'verify-full');
      changed = true;
    }
    return { connectionString: changed ? parsed.toString() : connectionString };
  }

  return { connectionString };
}

export function createPool(connectionString, logger) {
  if (!connectionString) {
    throw new Error('DATABASE_URL is required');
  }

  const pool = new Pool({
    ...resolvePoolConfig(connectionString),
    max: 5,
    connectionTimeoutMillis: 5000,
    query_timeout: 5000,
    statement_timeout: 5000,
    idleTimeoutMillis: 30000,
  });

  // Managed Postgres can drop idle connections during restarts or maintenance; handle errors cleanly.
  pool.on('error', (err) => {
    if (logger) {
      logger.error({ err }, 'Unexpected error on idle Postgres client');
    } else {
      console.error('Unexpected error on idle Postgres client:', err.message);
    }
  });

  return pool;
}

export async function withTransaction(pool, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Preserve the original error.
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function verifyDbConnection(pool) {
  const res = await pool.query('SELECT 1 AS ok');
  return res.rows[0]?.ok === 1;
}
