import Redis from 'ioredis';

const DEFAULT_TTL_SECONDS = 60;

export function createCache(redisUrl, logger) {
  if (!redisUrl) {
    return {
      enabled: false,
      async getJson() {
        return null;
      },
      async setJson() {},
      async del() {},
      async close() {},
    };
  }

  let ready = false;
  const client = new Redis(redisUrl, {
    lazyConnect: true,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    connectTimeout: 1000,
    commandTimeout: 300,
    retryStrategy(times) {
      // Back off gently without spamming logs; Redis is strictly optional.
      return Math.min(times * 2000, 30000);
    },
  });

  client.on('ready', () => {
    ready = true;
    logger?.info('Redis cache connected');
  });
  client.on('end', () => {
    ready = false;
  });
  client.on('close', () => {
    ready = false;
  });
  client.on('error', (err) => {
    ready = false;
    logger?.warn({ err: err.message }, 'Redis cache unavailable, falling back to Postgres');
  });

  client.connect().catch(() => {
    ready = false;
  });

  return {
    get enabled() {
      return ready;
    },
    async getJson(key) {
      if (!ready) return null;
      try {
        const raw = await client.get(key);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    },
    async setJson(key, value, ttlSeconds = DEFAULT_TTL_SECONDS) {
      if (!ready) return;
      try {
        await client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
      } catch {
        // Fail open: cache write errors must never break API responses.
      }
    },
    async del(...keys) {
      if (!ready || keys.length === 0) return;
      try {
        await client.del(...keys);
      } catch {
        // Fail open.
      }
    },
    async close() {
      try {
        await client.quit();
      } catch {
        client.disconnect();
      }
    },
  };
}

export function budgetVersionCacheKey(userId) {
  return `budget-ver:${userId}`;
}

export async function getBudgetVersion(cache, userId) {
  if (!cache?.getJson) return 0;
  const rec = await cache.getJson(budgetVersionCacheKey(userId));
  return Number(rec?.v || 0);
}

export async function bumpBudgetVersion(cache, userId) {
  if (!cache?.setJson) return 0;
  const cur = await getBudgetVersion(cache, userId);
  const next = Math.max(cur + 1, Date.now());
  await cache.setJson(budgetVersionCacheKey(userId), { v: next }, 3600);
  return next;
}

export function expenseSummaryCacheKey(userId, month, budgetVer = 0) {
  return `expense-summary:${userId}:${month}:b${budgetVer}`;
}

export function visionBoardCacheKey(userId, year) {
  return `vision-board:${userId}:${year}`;
}
