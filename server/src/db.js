import pg from 'pg';

const { Pool, types } = pg;

// Return PostgreSQL DATE (OID 1082) as raw YYYY-MM-DD strings instead of JS Date objects.
types.setTypeParser(1082, (val) => val);

const LOCAL_DB_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/**
 * Resolve pg Pool connection settings so Render Postgres Internal and External URLs
 * use TLS cleanly without self-signed cert failures, while local/CI Postgres stays plain.
 */
export function resolvePoolConfig(
  connectionString,
  nodeEnv = process.env.NODE_ENV,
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
  const isLocalHost = LOCAL_DB_HOSTS.has(hostname);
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
    return { connectionString };
  }

  const isRenderHost = hostname.endsWith('.render.com') || hostname.startsWith('dpg-');
  const isRemoteHost = hostname !== '' && !isLocalHost;

  // pg-connection-string >= 2.10 maps sslmode=require without uselibpqcompat=true to
  // verify-full, which rejects Render's self-signed certificates.
  if (!isLocalHost && (sslMode === 'require' || sslMode === 'prefer')) {
    if (!parsed.searchParams.has('uselibpqcompat')) {
      parsed.searchParams.set('uselibpqcompat', 'true');
    }
    return { connectionString: parsed.toString() };
  }

  if (!isLocalHost && (isRenderHost || (nodeEnv === 'production' && isRemoteHost))) {
    if (sslParam === 'true' || sslParam === '1') {
      parsed.searchParams.delete('ssl');
      return {
        connectionString: parsed.toString(),
        ssl: { rejectUnauthorized: false },
      };
    }
    if (!sslMode && !sslParam && !envSslMode) {
      return { connectionString, ssl: { rejectUnauthorized: false } };
    }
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
