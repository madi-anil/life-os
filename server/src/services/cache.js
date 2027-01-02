const DEFAULT_TTL_SECONDS = 60;

// MOCKED — in-memory cache, data lost on container sleep
export function createCache(redisUrl, logger) {
  if (redisUrl) {
    logger?.warn('[AI Studio] Redis URL detected — using in-memory cache stub instead of TCP Redis');
  }
  const store = new Map();

  function readEntry(key) {
    const entry = store.get(key);
    if (!entry) return null;
    if (entry.expiresAt && entry.expiresAt <= Date.now()) {
      store.delete(key);
      return null;
    }
    return entry.value;
  }

  return {
    enabled: true,
    async getJson(key) {
      return readEntry(key);
    },
    async setJson(key, value, ttlSeconds = DEFAULT_TTL_SECONDS) {
      const expiresAt = ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : 0;
      store.set(key, { value, expiresAt });
    },
    async del(...keys) {
      for (const key of keys) {
        store.delete(key);
      }
    },
    async close() {
      store.clear();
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
