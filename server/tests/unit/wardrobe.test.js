import { afterEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import {
  computeWardrobeInsights,
  exportWardrobeCsv,
  generatePackingList,
  generateShuffleOutfit,
  queryWardrobeInventory,
} from '@life-os/shared';
import { AppError, createErrorHandler } from '../../src/middleware/errors.js';
import { createWardrobeRouter } from '../../src/routes/wardrobe.js';

const SAMPLE_ITEMS = [
  {
    id: 1,
    name: 'White Leather Sneakers',
    category: 'footwear',
    color: 'white',
    seasons: ['all'],
    occasions: ['casual', 'travel'],
    brand: 'MinimalCo',
    purchase_price: 4000,
    wear_count: 20,
    last_worn_at: '2026-12-20',
  },
  {
    id: 2,
    name: 'Crisp Oxford Shirt',
    category: 'tops',
    color: 'white',
    seasons: ['summer', 'all'],
    occasions: ['work', 'formal', 'casual'],
    purchase_price: 2000,
    wear_count: 10,
    last_worn_at: '2026-12-28',
  },
  {
    id: 3,
    name: 'Charcoal Chinos',
    category: 'bottoms',
    color: 'charcoal',
    seasons: ['all'],
    occasions: ['work', 'formal', 'casual'],
    purchase_price: 2500,
    wear_count: 5,
    last_worn_at: '2026-09-01', // >60 days old relative to 2026-12-30
  },
  {
    id: 4,
    name: 'Silk Evening Dress',
    category: 'dresses',
    color: 'burgundy',
    seasons: ['winter', 'all'],
    occasions: ['party', 'formal'],
    purchase_price: 6000,
    wear_count: 0,
    last_worn_at: null,
  },
  {
    id: 5,
    name: 'Black Chronograph Watch',
    category: 'watches',
    color: 'black',
    seasons: ['all'],
    occasions: ['work', 'formal', 'casual'],
    purchase_price: 9000,
    wear_count: 30,
    last_worn_at: '2026-12-29',
  },
  {
    id: 6,
    name: 'Black Minimal Watch',
    category: 'watches',
    color: 'black',
    seasons: ['all'],
    occasions: ['casual', 'party'],
    purchase_price: 5000,
    wear_count: 1,
    last_worn_at: '2026-10-01', // >60 days old relative to 2026-12-30
  },
  {
    id: 7,
    name: 'Wool Winter Coat',
    category: 'outerwear',
    color: 'navy',
    seasons: ['winter'],
    occasions: ['work', 'formal', 'travel'],
    purchase_price: 8000,
    wear_count: 2,
    last_worn_at: '2026-12-15',
  },
  {
    id: 8,
    name: 'Linen Summer Tee',
    category: 'tops',
    color: 'beige',
    seasons: ['summer'],
    occasions: ['casual', 'travel'],
    purchase_price: 1200,
    wear_count: 6,
    last_worn_at: '2026-12-10',
  },
];

function createMockWardrobePool() {
  let nextItemId = 10;
  let nextOutfitId = 10;
  let nextPlanId = 10;
  let nextPackingId = 10;

  const items = [
    {
      id: 1,
      user_id: 'user-a',
      name: 'White Oxford Shirt',
      category: 'tops',
      colors: ['white'],
      seasons: ['all'],
      occasions: ['work', 'casual'],
      brand: 'Basic',
      purchase_price: '1800.00',
      wear_count: 4,
      last_worn_at: '2026-12-20',
      local_image_id: null,
      favorite: false,
      notes: '',
      created_at: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 2,
      user_id: 'user-a',
      name: 'Navy Trousers',
      category: 'bottoms',
      colors: ['navy'],
      seasons: ['all'],
      occasions: ['work', 'casual'],
      brand: 'Basic',
      purchase_price: '2400.00',
      wear_count: 2,
      last_worn_at: '2026-12-22',
      local_image_id: null,
      favorite: true,
      notes: '',
      created_at: '2026-12-02T00:00:00.000Z',
    },
    {
      id: 3,
      user_id: 'user-b',
      name: 'Other User Jacket',
      category: 'outerwear',
      colors: ['black'],
      seasons: ['winter'],
      occasions: ['casual'],
      brand: 'Private',
      purchase_price: '5000.00',
      wear_count: 1,
      last_worn_at: '2026-12-10',
      local_image_id: null,
      favorite: false,
      notes: '',
      created_at: '2026-12-03T00:00:00.000Z',
    },
  ];

  const outfits = [
    {
      id: 1,
      user_id: 'user-a',
      name: 'Workday Clean',
      item_ids: [1, 2],
      occasion: 'work',
      notes: '',
      layout: {},
      created_at: '2026-12-05T00:00:00.000Z',
    },
    {
      id: 2,
      user_id: 'user-b',
      name: 'User B Outfit',
      item_ids: [3],
      occasion: 'casual',
      notes: '',
      layout: {},
      created_at: '2026-12-05T00:00:00.000Z',
    },
  ];

  const plans = [
    {
      id: 1,
      user_id: 'user-b',
      plan_date: '2026-12-31',
      outfit_id: 2,
      item_ids: [3],
      weather_tag: 'cold',
      worn: false,
    },
  ];

  const packingLists = [
    {
      id: 1,
      user_id: 'user-b',
      title: 'Private Trip',
      days: 3,
      weather: 'mild',
      items: [{ item_id: 3, name: 'Other User Jacket', packed: false, kind: 'wardrobe' }],
      created_at: '2026-12-06T00:00:00.000Z',
    },
  ];

  const txEvents = [];

  async function runQuery(sql, params = []) {
    const q = sql.replace(/\s+/g, ' ').trim();

    if (q === 'BEGIN' || q === 'COMMIT' || q === 'ROLLBACK') {
      txEvents.push(q);
      return { rows: [], rowCount: 0 };
    }

    // ---- wardrobe_items ----
    if (q.includes('FROM wardrobe_items') && q.includes('id = ANY($2::int[])')) {
      const idSet = new Set(params[1].map(Number));
      const rows = items.filter((it) => it.user_id === params[0] && idSet.has(it.id));
      return { rows: structuredClone(rows), rowCount: rows.length };
    }

    if (q.startsWith('SELECT') && q.includes('FROM wardrobe_items WHERE user_id = $1')) {
      let rows = items.filter((it) => it.user_id === params[0]);
      if (q.includes('category = $2')) {
        rows = rows.filter((it) => it.category === params[1]);
      }
      return { rows: structuredClone(rows), rowCount: rows.length };
    }

    if (q.startsWith('INSERT INTO wardrobe_items')) {
      const row = {
        id: nextItemId++,
        user_id: params[0],
        name: params[1],
        category: params[2],
        colors: JSON.parse(params[3]),
        seasons: JSON.parse(params[4]),
        occasions: JSON.parse(params[5]),
        brand: params[6],
        purchase_price: params[7] === null ? null : Number(params[7]).toFixed(2),
        wear_count: params[8],
        last_worn_at: params[9],
        local_image_id: params[10],
        favorite: params[11],
        notes: params[12],
        created_at: new Date().toISOString(),
      };
      items.push(row);
      return { rows: [structuredClone(row)], rowCount: 1 };
    }

    if (q.startsWith('UPDATE wardrobe_items SET wear_count = wear_count + 1, last_worn_at = NOW() WHERE user_id = $1 AND id = ANY($2::int[])')) {
      const idSet = new Set(params[1].map(Number));
      const updated = [];
      for (const it of items) {
        if (it.user_id === params[0] && idSet.has(it.id)) {
          it.wear_count += 1;
          it.last_worn_at = '2026-12-30';
          updated.push(structuredClone(it));
        }
      }
      return { rows: updated, rowCount: updated.length };
    }

    if (q.startsWith('UPDATE wardrobe_items SET wear_count = wear_count + 1, last_worn_at = NOW() WHERE id = $1 AND user_id = $2')) {
      const it = items.find((row) => row.id === params[0] && row.user_id === params[1]);
      if (!it) return { rows: [], rowCount: 0 };
      it.wear_count += 1;
      it.last_worn_at = '2026-12-30';
      return { rows: [structuredClone(it)], rowCount: 1 };
    }

    if (q.startsWith('UPDATE wardrobe_items SET')) {
      const id = params[params.length - 2];
      const userId = params[params.length - 1];
      const it = items.find((row) => row.id === id && row.user_id === userId);
      if (!it) return { rows: [], rowCount: 0 };
      if (q.includes('name = $1')) it.name = params[0];
      return { rows: [structuredClone(it)], rowCount: 1 };
    }

    if (q.startsWith('DELETE FROM wardrobe_items WHERE id = $1 AND user_id = $2')) {
      const idx = items.findIndex((row) => row.id === params[0] && row.user_id === params[1]);
      if (idx === -1) return { rows: [], rowCount: 0 };
      items.splice(idx, 1);
      return { rows: [], rowCount: 1 };
    }

    // ---- wardrobe_outfits ----
    if (q.startsWith('SELECT') && q.includes('FROM wardrobe_outfits WHERE id = $1 AND user_id = $2')) {
      const row = outfits.find((o) => o.id === params[0] && o.user_id === params[1]);
      return { rows: row ? [structuredClone(row)] : [], rowCount: row ? 1 : 0 };
    }

    if (q.startsWith('SELECT') && q.includes('FROM wardrobe_outfits WHERE user_id = $1')) {
      const rows = outfits.filter((o) => o.user_id === params[0]);
      return { rows: structuredClone(rows), rowCount: rows.length };
    }

    if (q.startsWith('INSERT INTO wardrobe_outfits')) {
      const row = {
        id: nextOutfitId++,
        user_id: params[0],
        name: params[1],
        item_ids: JSON.parse(params[2]),
        occasion: params[3],
        notes: params[4],
        layout: JSON.parse(params[5]),
        created_at: new Date().toISOString(),
      };
      outfits.push(row);
      return { rows: [structuredClone(row)], rowCount: 1 };
    }

    if (q.startsWith('DELETE FROM wardrobe_outfits WHERE id = $1 AND user_id = $2')) {
      const idx = outfits.findIndex((o) => o.id === params[0] && o.user_id === params[1]);
      if (idx === -1) return { rows: [], rowCount: 0 };
      outfits.splice(idx, 1);
      return { rows: [], rowCount: 1 };
    }

    // ---- wardrobe_plans ----
    if (q.startsWith('SELECT') && q.includes('FROM wardrobe_plans WHERE user_id = $1')) {
      const rows = plans.filter((p) => p.user_id === params[0]);
      return { rows: structuredClone(rows), rowCount: rows.length };
    }

    if (q.startsWith('INSERT INTO wardrobe_plans')) {
      const existing = plans.find((p) => p.user_id === params[0] && p.plan_date === params[1]);
      if (existing) {
        existing.outfit_id = params[2];
        existing.item_ids = JSON.parse(params[3]);
        existing.weather_tag = params[4];
        existing.worn = params[5];
        return { rows: [structuredClone(existing)], rowCount: 1 };
      }
      const row = {
        id: nextPlanId++,
        user_id: params[0],
        plan_date: params[1],
        outfit_id: params[2],
        item_ids: JSON.parse(params[3]),
        weather_tag: params[4],
        worn: params[5],
      };
      plans.push(row);
      return { rows: [structuredClone(row)], rowCount: 1 };
    }

    if (q.startsWith('DELETE FROM wardrobe_plans WHERE user_id = $1 AND plan_date = $2::date')) {
      const idx = plans.findIndex((p) => p.user_id === params[0] && p.plan_date === params[1]);
      if (idx === -1) return { rows: [], rowCount: 0 };
      plans.splice(idx, 1);
      return { rows: [], rowCount: 1 };
    }

    // ---- wardrobe_packing_lists ----
    if (q.startsWith('SELECT') && q.includes('FROM wardrobe_packing_lists WHERE user_id = $1')) {
      const rows = packingLists.filter((pl) => pl.user_id === params[0]);
      return { rows: structuredClone(rows), rowCount: rows.length };
    }

    if (q.startsWith('SELECT items FROM wardrobe_packing_lists WHERE id = $1 AND user_id = $2')) {
      const pl = packingLists.find((row) => row.id === params[0] && row.user_id === params[1]);
      return { rows: pl ? [{ items: structuredClone(pl.items) }] : [], rowCount: pl ? 1 : 0 };
    }

    if (q.startsWith('INSERT INTO wardrobe_packing_lists')) {
      const row = {
        id: nextPackingId++,
        user_id: params[0],
        title: params[1],
        days: params[2],
        weather: params[3],
        items: JSON.parse(params[4]),
        created_at: new Date().toISOString(),
      };
      packingLists.push(row);
      return { rows: [structuredClone(row)], rowCount: 1 };
    }

    if (q.startsWith('UPDATE wardrobe_packing_lists SET')) {
      const id = params[params.length - 2];
      const userId = params[params.length - 1];
      const pl = packingLists.find((row) => row.id === id && row.user_id === userId);
      if (!pl) return { rows: [], rowCount: 0 };
      if (q.includes('title = $1')) pl.title = params[0];
      return { rows: [structuredClone(pl)], rowCount: 1 };
    }

    if (q.startsWith('DELETE FROM wardrobe_packing_lists WHERE id = $1 AND user_id = $2')) {
      const idx = packingLists.findIndex((row) => row.id === params[0] && row.user_id === params[1]);
      if (idx === -1) return { rows: [], rowCount: 0 };
      packingLists.splice(idx, 1);
      return { rows: [], rowCount: 1 };
    }

    throw new Error(`Unexpected wardrobe query: ${q}`);
  }

  const client = {
    query: runQuery,
    release: vi.fn(),
  };

  const pool = {
    query: runQuery,
    connect: vi.fn(async () => client),
  };

  return { pool, client, items, outfits, plans, packingLists, txEvents };
}

function buildWardrobeApp(pool, config = { geminiApiKey: '' }) {
  const app = express();
  app.use(express.json({ limit: '512kb' }));
  app.use(
    '/api/wardrobe',
    createWardrobeRouter({
      pool,
      config,
      requireAuth: (req, _res, next) => {
        const userId = req.headers['x-test-user'];
        if (!userId) {
          throw new AppError(401, 'Not logged in');
        }
        req.user = { id: String(userId) };
        next();
      },
    }),
  );
  app.use(createErrorHandler());
  return app;
}

describe('Stage 4 — Wardrobe helpers & /api/wardrobe router', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('generateShuffleOutfit is deterministic with seed, respects lockedIds, dress exclusivity, and filters', () => {
    const first = generateShuffleOutfit(SAMPLE_ITEMS, { seed: 'look-seed-42', occasion: 'casual' });
    const second = generateShuffleOutfit(SAMPLE_ITEMS, { seed: 'look-seed-42', occasion: 'casual' });
    expect(first.items.map((i) => i.id)).toEqual(second.items.map((i) => i.id));

    // Locked dress excludes auto-adding top or bottom
    const lockedDress = generateShuffleOutfit(SAMPLE_ITEMS, {
      lockedIds: [4],
      occasion: 'party',
      seed: 'dress-lock',
    });
    expect(lockedDress.slots.dress?.id).toBe(4);
    expect(lockedDress.slots.top).toBeNull();
    expect(lockedDress.slots.bottom).toBeNull();

    // Locked top preserves top and never adds dress
    const lockedTop = generateShuffleOutfit(SAMPLE_ITEMS, {
      lockedIds: [2],
      occasion: 'casual',
      seed: 'top-lock',
    });
    expect(lockedTop.slots.top?.id).toBe(2);
    expect(lockedTop.slots.dress).toBeNull();

    // Dress vs top+bottom exclusivity across multiple seeds
    for (let i = 0; i < 20; i += 1) {
      const look = generateShuffleOutfit(SAMPLE_ITEMS, { seed: `s-${i}` });
      const hasDress = Boolean(look.slots.dress);
      const hasSeparates = Boolean(look.slots.top || look.slots.bottom);
      expect(hasDress && hasSeparates).toBe(false);
    }

    // Season and occasion filters exclude non-matching items
    const summerOnly = generateShuffleOutfit(SAMPLE_ITEMS, {
      season: 'summer',
      occasion: 'travel',
      seed: 'summer-trip',
    });
    for (const item of summerOnly.items) {
      expect(item.occasions).toContain('travel');
      expect(item.seasons.some((s) => s === 'summer' || s === 'all')).toBe(true);
    }
    expect(summerOnly.items.some((i) => i.id === 7)).toBe(false); // winter coat excluded
  });

  it('queryWardrobeInventory answers existence and exact count questions', () => {
    const sneakersRes = queryWardrobeInventory(SAMPLE_ITEMS, 'Do I own white sneakers?');
    expect(sneakersRes.count).toBe(1);
    expect(sneakersRes.matches[0].id).toBe(1);
    expect(sneakersRes.summary).toMatch(/^Yes/i);

    const watchesRes = queryWardrobeInventory(SAMPLE_ITEMS, 'How many black watches?');
    expect(watchesRes.count).toBe(2);
    expect(watchesRes.matches.map((m) => m.id).sort()).toEqual([5, 6]);
    expect(watchesRes.summary).toContain('2');

    const missingRes = queryWardrobeInventory(SAMPLE_ITEMS, 'Do I own green boots?');
    expect(missingRes.count).toBe(0);
    expect(missingRes.summary).toMatch(/^No/i);
  });

  it('computeWardrobeInsights computes CPW safely with zero-wear items and identifies Closet Ghosts', () => {
    const insights = computeWardrobeInsights(SAMPLE_ITEMS, '2026-12-30T00:00:00.000Z');
    const byId = new Map(insights.items.map((item) => [item.id, item]));

    // Exact CPW: 4000 / 20 = 200, 9000 / 30 = 300
    expect(byId.get(1).costPerWear).toBe(200);
    expect(byId.get(5).costPerWear).toBe(300);

    // Zero-wear safety: null instead of Infinity / NaN
    expect(byId.get(4).costPerWear).toBeNull();
    expect(Number.isNaN(insights.averageCostPerWear)).toBe(false);

    // Closet Ghosts: 0 wears (id 4) or worn >60 days ago (ids 3 and 6)
    const ghostIds = insights.closetGhosts.map((item) => item.id).sort();
    expect(ghostIds).toEqual([3, 4, 6]);
  });

  it('generatePackingList selects a multi-day capsule matching weather and occasions', () => {
    const winterTrip = generatePackingList(SAMPLE_ITEMS, {
      days: 5,
      weather: 'cold',
      occasions: ['work', 'travel'],
    });
    expect(winterTrip.days).toBe(5);
    expect(winterTrip.weather).toBe('cold');
    expect(winterTrip.items.length).toBeGreaterThanOrEqual(4);
    expect(winterTrip.items.some((i) => i.id === 7)).toBe(true); // wool winter coat
    expect(winterTrip.essentialsChecklist.some((line) => /thermal/i.test(line))).toBe(true);
    expect(winterTrip.essentialsChecklist.some((line) => /laundry bag/i.test(line))).toBe(true);

    // Clamps out-of-range days cleanly (0 falls back to default 5 via `Number(days) || 5`)
    expect(generatePackingList(SAMPLE_ITEMS, { days: 99 }).days).toBe(30);
    expect(generatePackingList(SAMPLE_ITEMS, { days: -3 }).days).toBe(1);
    expect(generatePackingList(SAMPLE_ITEMS, { days: 0 }).days).toBe(5);
  });

  it('exportWardrobeCsv neutralizes spreadsheet formula injection', () => {
    const csv = exportWardrobeCsv([
      {
        name: '=SUM(A1)',
        category: 'tops',
        color: 'white',
        brand: '+cmd|calc',
        notes: '-1+1,@foo',
        purchase_price: 500,
        wear_count: 1,
      },
    ]);
    const lines = csv.split('\n');
    expect(lines[0]).toContain('name,category');
    expect(lines[1]).toContain("'=SUM(A1)");
    expect(lines[1]).toContain("'+cmd|calc");
    expect(lines[1]).toContain('"\'-1+1,@foo"');
  });

  it('/api/wardrobe enforces 401 auth and 404 cross-user isolation across resources', async () => {
    const db = createMockWardrobePool();
    const app = buildWardrobeApp(db.pool);

    // 401 unauthenticated
    expect((await request(app).get('/api/wardrobe/items')).status).toBe(401);
    expect((await request(app).get('/api/wardrobe/outfits')).status).toBe(401);
    expect((await request(app).get('/api/wardrobe/plans')).status).toBe(401);
    expect((await request(app).get('/api/wardrobe/packing-lists')).status).toBe(401);
    expect(
      (await request(app).post('/api/wardrobe/stylist').send({ prompt: 'Casual coffee' })).status,
    ).toBe(401);
    expect(
      (
        await request(app)
          .post('/api/wardrobe/scan-photo')
          .send({ imageDataUrl: 'data:image/jpeg;base64,AA==' })
      ).status,
    ).toBe(401);

    // Cross-user item access -> 404
    expect(
      (
        await request(app)
          .patch('/api/wardrobe/items/3')
          .set('x-test-user', 'user-a')
          .send({ name: 'Hijack' })
      ).status,
    ).toBe(404);
    expect(
      (await request(app).delete('/api/wardrobe/items/3').set('x-test-user', 'user-a')).status,
    ).toBe(404);
    expect(
      (await request(app).post('/api/wardrobe/items/3/wear').set('x-test-user', 'user-a')).status,
    ).toBe(404);

    // Cross-user outfit access & referencing foreign item -> 404
    expect(
      (
        await request(app)
          .post('/api/wardrobe/outfits')
          .set('x-test-user', 'user-a')
          .send({ name: 'Steal', item_ids: [1, 3] })
      ).status,
    ).toBe(404);
    expect(
      (await request(app).delete('/api/wardrobe/outfits/2').set('x-test-user', 'user-a')).status,
    ).toBe(404);
    expect(
      (await request(app).post('/api/wardrobe/outfits/2/wear').set('x-test-user', 'user-a')).status,
    ).toBe(404);

    // Cross-user plan access & referencing foreign outfit/item -> 404
    expect(
      (
        await request(app)
          .put('/api/wardrobe/plans')
          .set('x-test-user', 'user-a')
          .send({ plan_date: '2026-12-31', outfit_id: 2 })
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .put('/api/wardrobe/plans')
          .set('x-test-user', 'user-a')
          .send({ plan_date: '2026-12-31', item_ids: [3] })
      ).status,
    ).toBe(404);
    expect(
      (await request(app).delete('/api/wardrobe/plans/2026-12-31').set('x-test-user', 'user-a'))
        .status,
    ).toBe(404);

    // Cross-user packing list access & referencing foreign item -> 404
    expect(
      (
        await request(app)
          .post('/api/wardrobe/packing-lists')
          .set('x-test-user', 'user-a')
          .send({ title: 'Steal Trip', days: 3, item_ids: [3] })
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .patch('/api/wardrobe/packing-lists/1')
          .set('x-test-user', 'user-a')
          .send({ title: 'Hijacked' })
      ).status,
    ).toBe(404);
    expect(
      (await request(app).delete('/api/wardrobe/packing-lists/1').set('x-test-user', 'user-a'))
        .status,
    ).toBe(404);
  });

  it('/api/wardrobe increments outfit wear atomically inside a transaction', async () => {
    const db = createMockWardrobePool();
    const app = buildWardrobeApp(db.pool);

    const res = await request(app)
      .post('/api/wardrobe/outfits/1/wear')
      .set('x-test-user', 'user-a');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.updated_count).toBe(2);
    expect(db.items.find((i) => i.id === 1).wear_count).toBe(5);
    expect(db.items.find((i) => i.id === 2).wear_count).toBe(3);
    expect(db.items.find((i) => i.id === 3).wear_count).toBe(1); // other user untouched
    expect(db.txEvents).toEqual(['BEGIN', 'COMMIT']);
    expect(db.client.release).toHaveBeenCalled();
  });

  it('/api/wardrobe stylist strictly returns only the user own IDs offline and when AI hallucinates foreign IDs', async () => {
    vi.stubEnv('GEMINI_API_KEY', '');
    const db = createMockWardrobePool();
    const offlineApp = buildWardrobeApp(db.pool, { geminiApiKey: '' });

    const offlineRes = await request(offlineApp)
      .post('/api/wardrobe/stylist')
      .set('x-test-user', 'user-a')
      .send({ prompt: 'Office meeting in mild weather', weather: 'mild' });
    expect(offlineRes.status).toBe(200);
    expect(offlineRes.body.mode).toBe('offline');
    expect(offlineRes.body.looks.length).toBeGreaterThanOrEqual(1);
    for (const look of offlineRes.body.looks) {
      expect(look.itemIds.length).toBeGreaterThanOrEqual(1);
      for (const id of look.itemIds) {
        expect([1, 2]).toContain(id);
      }
    }

    // Even when Gemini is configured and returns another user's ID (3), router falls back to owned IDs only
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      looks: [{ title: 'Bad Look', itemIds: [1, 3], whyItWorks: 'Oops' }],
                    }),
                  },
                ],
              },
            },
          ],
        }),
      })),
    );
    const liveApp = buildWardrobeApp(db.pool, { geminiApiKey: 'fake-key' });
    const guardedRes = await request(liveApp)
      .post('/api/wardrobe/stylist')
      .set('x-test-user', 'user-a')
      .send({ prompt: 'Workday look', weather: 'mild' });
    expect(guardedRes.status).toBe(200);
    expect(guardedRes.body.mode).toBe('offline');
    for (const look of guardedRes.body.looks) {
      for (const id of look.itemIds) {
        expect([1, 2]).toContain(id);
      }
    }
  });

  it('/api/wardrobe scan-photo returns clean manual fallback without leaking GEMINI_API_KEY or .env', async () => {
    vi.stubEnv('GEMINI_API_KEY', '');
    const db = createMockWardrobePool();
    const app = buildWardrobeApp(db.pool, { geminiApiKey: '' });

    const validDataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2w==';
    const res = await request(app)
      .post('/api/wardrobe/scan-photo')
      .set('x-test-user', 'user-a')
      .send({ imageDataUrl: validDataUrl });
    expect(res.status).toBe(200);
    expect(res.body.mode).toBe('manual');
    expect(res.body.items).toEqual([]);
    expect(res.body.message).toBeTruthy();
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain('GEMINI_API_KEY');
    expect(serialized).not.toContain('.env');
    expect(serialized).not.toContain('local-fallback');
  });
});
