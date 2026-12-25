import pg from 'pg';

const { Pool, types } = pg;

// Return PostgreSQL DATE (OID 1082) as raw YYYY-MM-DD strings instead of JS Date objects.
types.setTypeParser(1082, (val) => val);

export function createPool(connectionString, logger) {
  if (!connectionString) {
    throw new Error('DATABASE_URL is required');
  }

  const pool = new Pool({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 5000,
    query_timeout: 5000,
    statement_timeout: 5000,
    idleTimeoutMillis: 30000,
  });

  // Neon sleeps and drops idle connections; without an error listener Node exits.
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
