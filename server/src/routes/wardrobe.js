import { Router } from 'express';
import { z } from 'zod';
import {
  WARDROBE_CATEGORIES,
  WARDROBE_OCCASIONS,
  WARDROBE_SEASONS,
  buildLocalStylistLooks,
  dateStringSchema,
  wardrobeItemCreateSchema,
  wardrobePhotoScanSchema,
} from '@life-os/shared';
import { withTransaction } from '../db.js';
import { AppError, validate } from '../middleware/errors.js';
import {
  generateTextWithProvider,
  resolveUserAiRuntime,
  resolveUserGeminiKey,
} from '../services/aiProvider.js';
import { runHeliumInteraction } from '../services/geminiClient.js';

const MAX_PG_SERIAL_ID = 2147483647;
const GEMINI_TIMEOUT_MS = 20000;
const MANUAL_PHOTO_SCAN_MESSAGE =
  'Automatic photo tagging is unavailable right now. Add items manually or use Bulk Drop below.';
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const ITEM_COLS = `id, name, category, colors, seasons, occasions, brand,
                   purchase_price::text AS purchase_price, wear_count, last_worn_at,
                   local_image_id, favorite, notes, created_at`;
const OUTFIT_COLS = `id, name, item_ids, occasion, notes, layout, created_at`;
const PLAN_COLS = `id, plan_date, outfit_id, item_ids, weather_tag, worn`;
const PACKING_COLS = `id, title, days, weather, items, created_at`;

const serialIdSchema = z.preprocess(
  (value) => {
    if (typeof value === 'number') return value;
    if (typeof value === 'string' && /^[1-9]\d*$/.test(value)) return Number(value);
    return value;
  },
  z
    .number({ error: 'Invalid ID' })
    .int({ error: 'Invalid ID' })
    .min(1, { error: 'Invalid ID' })
    .max(MAX_PG_SERIAL_ID, { error: 'Invalid ID' }),
);

function parseSerialId(rawId) {
  const str = String(rawId ?? '');
  if (!/^[1-9]\d*$/.test(str)) {
    throw new AppError(400, 'Invalid ID');
  }
  const id = Number(str);
  if (!Number.isSafeInteger(id) || id < 1 || id > MAX_PG_SERIAL_ID) {
    throw new AppError(400, 'Invalid ID');
  }
  return id;
}

function escapeLike(value) {
  return String(value).replace(/[\\%_]/g, '\\$&');
}

function parseIntInput(value) {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^[+-]?\d+$/.test(trimmed)) return Number.NaN;
    return Number(trimmed);
  }
  return value;
}

function parseDecimalInput(value) {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^[+-]?\d+(\.\d+)?$/.test(trimmed)) return Number.NaN;
    return Number(trimmed);
  }
  return value;
}

function hasAtMostTwoDecimals(val) {
  const str = val.toString();
  if (/[eE]/.test(str)) return false;
  const dec = str.split('.')[1];
  return !dec || dec.length <= 2;
}

function stripDangerousKeys(value) {
  if (Array.isArray(value)) return value.map(stripDangerousKeys);
  if (value && typeof value === 'object') {
    const clean = {};
    for (const [key, entry] of Object.entries(value)) {
      if (DANGEROUS_KEYS.has(key)) continue;
      clean[key] = stripDangerousKeys(entry);
    }
    return clean;
  }
  return value;
}

const colorTokenSchema = z.string().trim().min(1).max(40);
const priceSchema = z.preprocess(
  parseDecimalInput,
  z
    .number({ error: 'Must be a valid price' })
    .finite({ error: 'Must be a valid price' })
    .min(0, { error: 'Price must be 0 or greater' })
    .max(9999999.99, { error: 'Price is too large' })
    .refine(hasAtMostTwoDecimals, { error: 'At most 2 decimal places' })
    .transform((val) => Number(val.toFixed(2))),
);
const wearCountSchema = z.preprocess(
  parseIntInput,
  z
    .number({ error: 'Wear count must be a whole number' })
    .int({ error: 'Wear count must be a whole number' })
    .min(0, { error: 'Wear count must be 0 or greater' })
    .max(100000, { error: 'Wear count is too large' }),
);

// Matches both shared/schemas.js item inputs (color/season) and migration 015 columns (colors/seasons/local_image_id/favorite).
const itemCreateDbSchema = wardrobeItemCreateSchema.extend({
  colors: z.array(colorTokenSchema).max(10).optional(),
  seasons: z.array(z.enum(WARDROBE_SEASONS)).max(WARDROBE_SEASONS.length).optional(),
  local_image_id: z.string().trim().max(120).nullable().optional(),
  favorite: z.boolean().optional(),
});

const itemsBulkDbSchema = z.object({
  items: z
    .array(itemCreateDbSchema)
    .min(1, { error: 'Provide at least one item' })
    .max(50, { error: 'Import at most 50 items at a time' }),
});

const itemUpdateDbSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    category: z.enum(WARDROBE_CATEGORIES).optional(),
    color: z.string().trim().max(40).optional(),
    colors: z.array(colorTokenSchema).max(10).optional(),
    brand: z.string().trim().max(80).optional(),
    season: z.enum(WARDROBE_SEASONS).optional(),
    seasons: z.array(z.enum(WARDROBE_SEASONS)).max(WARDROBE_SEASONS.length).optional(),
    occasions: z.array(z.enum(WARDROBE_OCCASIONS)).max(WARDROBE_OCCASIONS.length).optional(),
    purchase_price: priceSchema.nullable().optional(),
    wear_count: wearCountSchema.optional(),
    last_worn_at: dateStringSchema.nullable().optional(),
    local_image_id: z.string().trim().max(120).nullable().optional(),
    favorite: z.boolean().optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    error: 'Provide at least one field to update',
  });

const outfitCreateDbSchema = z.object({
  name: z
    .string({ error: 'Outfit name is required' })
    .trim()
    .min(1, { error: 'Outfit name is required' })
    .max(120, { error: 'Outfit name must be 120 characters or fewer' }),
  item_ids: z
    .array(serialIdSchema)
    .min(1, { error: 'Select at least one item' })
    .max(12, { error: 'An outfit can include at most 12 items' }),
  occasion: z.enum(WARDROBE_OCCASIONS).optional().default('casual'),
  notes: z.string().trim().max(600).optional().default(''),
  layout: z.record(z.string(), z.unknown()).optional().default({}),
});

const planUpsertDbSchema = z.object({
  plan_date: dateStringSchema,
  outfit_id: serialIdSchema.nullable().optional(),
  item_ids: z.array(serialIdSchema).max(12, { error: 'Select at most 12 items' }).default([]),
  weather_tag: z.string().trim().max(40).nullable().optional(),
  worn: z.boolean().optional().default(false),
});

const packingEntrySchema = z.union([
  z.string().trim().min(1).max(160),
  z.object({
    item_id: serialIdSchema.optional(),
    name: z.string().trim().min(1).max(160).optional(),
    category: z.string().trim().max(40).optional(),
    packed: z.boolean().optional(),
    qty: z.preprocess(parseIntInput, z.number().int().min(1).max(50)).optional(),
    kind: z.enum(['wardrobe', 'essential']).optional(),
  }),
]);

const packingListCreateDbSchema = z.object({
  title: z
    .string({ error: 'Trip title is required' })
    .trim()
    .min(1, { error: 'Trip title is required' })
    .max(120, { error: 'Trip title must be 120 characters or fewer' }),
  days: z.preprocess(parseIntInput, z.number().int().min(1).max(60)).optional().default(5),
  weather: z.string().trim().max(40).optional().default('mild'),
  items: z.array(packingEntrySchema).max(120).optional(),
  item_ids: z.array(serialIdSchema).max(60).optional(),
  packed_item_ids: z.array(serialIdSchema).max(60).optional(),
  checklist: z.array(z.string().trim().min(1).max(120)).max(30).optional(),
});

const packingListUpdateDbSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
    days: z.preprocess(parseIntInput, z.number().int().min(1).max(60)).optional(),
    weather: z.string().trim().max(40).optional(),
    items: z.array(packingEntrySchema).max(120).optional(),
    item_ids: z.array(serialIdSchema).max(60).optional(),
    packed_item_ids: z.array(serialIdSchema).max(60).optional(),
    checklist: z.array(z.string().trim().min(1).max(120)).max(30).optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    error: 'Provide at least one field to update',
  });

const stylistRequestDbSchema = z.object({
  prompt: z
    .string({ error: 'Describe the occasion or vibe' })
    .trim()
    .min(1, { error: 'Describe the occasion or vibe' })
    .max(400, { error: 'Prompt must be 400 characters or fewer' }),
  weather: z.string().trim().max(40).optional().default('mild'),
  occasion: z.enum(WARDROBE_OCCASIONS).optional(),
  season: z.enum(WARDROBE_SEASONS).optional(),
  locked_ids: z.array(serialIdSchema).max(12).optional().default([]),
});

function formatItemRow(row) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    colors: Array.isArray(row.colors) ? row.colors : [],
    seasons: Array.isArray(row.seasons) ? row.seasons : ['all'],
    occasions: Array.isArray(row.occasions) ? row.occasions : [],
    brand: row.brand ?? '',
    purchase_price:
      row.purchase_price === null || row.purchase_price === undefined
        ? null
        : Number(row.purchase_price),
    wear_count: row.wear_count ?? 0,
    last_worn_at: row.last_worn_at ?? null,
    local_image_id: row.local_image_id ?? null,
    favorite: Boolean(row.favorite),
    notes: row.notes ?? '',
    created_at: row.created_at,
  };
}

function normalizeColors(body) {
  if (Array.isArray(body.colors)) {
    return [...new Set(body.colors.map((c) => c.trim().toLowerCase()).filter(Boolean))];
  }
  if (typeof body.color === 'string' && body.color.trim()) {
    return [body.color.trim().toLowerCase()];
  }
  return [];
}

function normalizeSeasons(body) {
  if (Array.isArray(body.seasons) && body.seasons.length > 0) {
    return [...new Set(body.seasons)];
  }
  if (typeof body.season === 'string' && WARDROBE_SEASONS.includes(body.season)) {
    return [body.season];
  }
  return ['all'];
}

function dedupeIds(ids) {
  return [...new Set(ids)];
}

async function ensureOwnedItemIds(queryable, userId, itemIds) {
  const uniqueIds = dedupeIds(itemIds);
  if (uniqueIds.length === 0) return [];
  const { rows } = await queryable.query(
    `SELECT id, name, category
     FROM wardrobe_items
     WHERE user_id = $1 AND id = ANY($2::int[])`,
    [userId, uniqueIds],
  );
  if (rows.length !== uniqueIds.length) {
    throw new AppError(404, 'One or more wardrobe items were not found');
  }
  return rows;
}

async function ensureOwnedOutfitId(queryable, userId, outfitId) {
  if (outfitId === null || outfitId === undefined) return null;
  const { rows } = await queryable.query(
    'SELECT id FROM wardrobe_outfits WHERE id = $1 AND user_id = $2',
    [outfitId, userId],
  );
  if (!rows[0]) {
    throw new AppError(404, 'Outfit not found');
  }
  return outfitId;
}

async function buildPackingItemsArray(queryable, userId, body) {
  if (Array.isArray(body.items)) {
    const referencedIds = [];
    for (const entry of body.items) {
      if (entry && typeof entry === 'object' && entry.item_id !== undefined) {
        referencedIds.push(entry.item_id);
      }
    }
    if (referencedIds.length > 0) {
      await ensureOwnedItemIds(queryable, userId, referencedIds);
    }
    return body.items.map((entry) =>
      typeof entry === 'string'
        ? { name: entry, packed: false, kind: 'essential' }
        : stripDangerousKeys(entry),
    );
  }

  const out = [];
  const packedSet = new Set(Array.isArray(body.packed_item_ids) ? body.packed_item_ids : []);

  if (Array.isArray(body.item_ids) && body.item_ids.length > 0) {
    const uniqueIds = dedupeIds(body.item_ids);
    const ownedRows = await ensureOwnedItemIds(queryable, userId, uniqueIds);
    const byId = new Map(ownedRows.map((row) => [row.id, row]));
    for (const itemId of uniqueIds) {
      const item = byId.get(itemId);
      if (!item) continue;
      out.push({
        item_id: item.id,
        name: item.name,
        category: item.category,
        packed: packedSet.has(item.id),
        kind: 'wardrobe',
      });
    }
  }

  if (Array.isArray(body.checklist)) {
    for (const label of body.checklist) {
      out.push({ name: label, packed: false, kind: 'essential' });
    }
  }

  return out;
}

export function createWardrobeRouter({ pool, config, requireAuth }) {
  const router = Router();
  router.use(requireAuth);

  // ---- Items ----
  router.get('/items', async (req, res) => {
    const conditions = ['user_id = $1'];
    const values = [req.user.id];
    let idx = 2;

    if (req.query.category !== undefined && req.query.category !== '') {
      if (typeof req.query.category !== 'string') {
        throw new AppError(400, 'Invalid category filter');
      }
      const category = validate(z.enum(WARDROBE_CATEGORIES), req.query.category.trim().toLowerCase());
      conditions.push(`category = $${idx++}`);
      values.push(category);
    }

    if (req.query.q !== undefined && req.query.q !== '') {
      if (typeof req.query.q !== 'string') {
        throw new AppError(400, 'Invalid search query');
      }
      const q = req.query.q.trim();
      if (q.length > 120) {
        throw new AppError(400, 'Search query is too long');
      }
      if (q) {
        values.push(`%${escapeLike(q)}%`);
        conditions.push(
          `(name ILIKE $${idx} ESCAPE '\\' OR brand ILIKE $${idx} ESCAPE '\\' OR notes ILIKE $${idx} ESCAPE '\\' OR colors::text ILIKE $${idx} ESCAPE '\\' OR occasions::text ILIKE $${idx} ESCAPE '\\')`,
        );
      }
    }

    const { rows } = await pool.query(
      `SELECT ${ITEM_COLS}
       FROM wardrobe_items
       WHERE ${conditions.join(' AND ')}
       ORDER BY created_at DESC, id DESC`,
      values,
    );

    return res.json({ items: rows.map(formatItemRow) });
  });

  router.post('/items', async (req, res) => {
    const body = validate(itemCreateDbSchema, req.body);
    const colors = normalizeColors(body);
    const seasons = normalizeSeasons(body);

    const { rows } = await pool.query(
      `INSERT INTO wardrobe_items (
         user_id, name, category, colors, seasons, occasions, brand,
         purchase_price, wear_count, last_worn_at, local_image_id, favorite, notes
       )
       VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb, $7, $8, $9, $10::date, $11, $12, $13)
       RETURNING ${ITEM_COLS}`,
      [
        req.user.id,
        body.name,
        body.category,
        JSON.stringify(colors),
        JSON.stringify(seasons),
        JSON.stringify(body.occasions),
        body.brand,
        body.purchase_price ?? null,
        body.wear_count,
        body.last_worn_at ?? null,
        body.local_image_id ?? null,
        Boolean(body.favorite),
        body.notes,
      ],
    );

    return res.status(201).json({ item: formatItemRow(rows[0]) });
  });

  router.post('/items/bulk', async (req, res) => {
    const body = validate(itemsBulkDbSchema, req.body);

    const created = await withTransaction(pool, async (client) => {
      const inserted = [];
      for (const item of body.items) {
        const colors = normalizeColors(item);
        const seasons = normalizeSeasons(item);
        const { rows } = await client.query(
          `INSERT INTO wardrobe_items (
             user_id, name, category, colors, seasons, occasions, brand,
             purchase_price, wear_count, last_worn_at, local_image_id, favorite, notes
           )
           VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb, $7, $8, $9, $10::date, $11, $12, $13)
           RETURNING ${ITEM_COLS}`,
          [
            req.user.id,
            item.name,
            item.category,
            JSON.stringify(colors),
            JSON.stringify(seasons),
            JSON.stringify(item.occasions),
            item.brand,
            item.purchase_price ?? null,
            item.wear_count,
            item.last_worn_at ?? null,
            item.local_image_id ?? null,
            Boolean(item.favorite),
            item.notes,
          ],
        );
        inserted.push(formatItemRow(rows[0]));
      }
      return inserted;
    });

    return res.status(201).json({ items: created, count: created.length });
  });

  router.patch('/items/:id', async (req, res) => {
    const itemId = parseSerialId(req.params.id);
    const body = validate(itemUpdateDbSchema, req.body);

    const sets = [];
    const values = [];
    let idx = 1;

    if (body.name !== undefined) {
      sets.push(`name = $${idx++}`);
      values.push(body.name);
    }
    if (body.category !== undefined) {
      sets.push(`category = $${idx++}`);
      values.push(body.category);
    }
    if (body.colors !== undefined || body.color !== undefined) {
      sets.push(`colors = $${idx++}::jsonb`);
      values.push(JSON.stringify(normalizeColors(body)));
    }
    if (body.seasons !== undefined || body.season !== undefined) {
      sets.push(`seasons = $${idx++}::jsonb`);
      values.push(JSON.stringify(normalizeSeasons(body)));
    }
    if (body.occasions !== undefined) {
      sets.push(`occasions = $${idx++}::jsonb`);
      values.push(JSON.stringify(body.occasions));
    }
    if (body.brand !== undefined) {
      sets.push(`brand = $${idx++}`);
      values.push(body.brand);
    }
    if (body.purchase_price !== undefined) {
      sets.push(`purchase_price = $${idx++}`);
      values.push(body.purchase_price);
    }
    if (body.wear_count !== undefined) {
      sets.push(`wear_count = $${idx++}`);
      values.push(body.wear_count);
    }
    if (body.last_worn_at !== undefined) {
      sets.push(`last_worn_at = $${idx++}::date`);
      values.push(body.last_worn_at);
    }
    if (body.local_image_id !== undefined) {
      sets.push(`local_image_id = $${idx++}`);
      values.push(body.local_image_id);
    }
    if (body.favorite !== undefined) {
      sets.push(`favorite = $${idx++}`);
      values.push(body.favorite);
    }
    if (body.notes !== undefined) {
      sets.push(`notes = $${idx++}`);
      values.push(body.notes);
    }

    if (sets.length === 0) {
      throw new AppError(400, 'Provide at least one field to update');
    }

    values.push(itemId, req.user.id);
    const { rows } = await pool.query(
      `UPDATE wardrobe_items
       SET ${sets.join(', ')}
       WHERE id = $${idx++} AND user_id = $${idx}
       RETURNING ${ITEM_COLS}`,
      values,
    );
    if (!rows[0]) {
      throw new AppError(404, 'Wardrobe item not found');
    }

    return res.json({ item: formatItemRow(rows[0]) });
  });

  router.delete('/items/:id', async (req, res) => {
    const itemId = parseSerialId(req.params.id);
    const { rowCount } = await pool.query(
      'DELETE FROM wardrobe_items WHERE id = $1 AND user_id = $2',
      [itemId, req.user.id],
    );
    if (rowCount === 0) {
      throw new AppError(404, 'Wardrobe item not found');
    }
    return res.status(204).end();
  });

  router.post('/items/:id/wear', async (req, res) => {
    const itemId = parseSerialId(req.params.id);
    const { rows } = await pool.query(
      `UPDATE wardrobe_items
       SET wear_count = wear_count + 1, last_worn_at = NOW()
       WHERE id = $1 AND user_id = $2
       RETURNING ${ITEM_COLS}`,
      [itemId, req.user.id],
    );
    if (!rows[0]) {
      throw new AppError(404, 'Wardrobe item not found');
    }
    return res.json({ item: formatItemRow(rows[0]) });
  });

  // ---- Outfits ----
  router.get('/outfits', async (req, res) => {
    const { rows } = await pool.query(
      `SELECT ${OUTFIT_COLS}
       FROM wardrobe_outfits
       WHERE user_id = $1
       ORDER BY created_at DESC, id DESC`,
      [req.user.id],
    );
    return res.json({ outfits: rows });
  });

  router.post('/outfits', async (req, res) => {
    const body = validate(outfitCreateDbSchema, req.body);
    const uniqueItemIds = dedupeIds(body.item_ids);

    const outfit = await withTransaction(pool, async (client) => {
      await ensureOwnedItemIds(client, req.user.id, uniqueItemIds);
      const { rows } = await client.query(
        `INSERT INTO wardrobe_outfits (user_id, name, item_ids, occasion, notes, layout)
         VALUES ($1, $2, $3::jsonb, $4, $5, $6::jsonb)
         RETURNING ${OUTFIT_COLS}`,
        [
          req.user.id,
          body.name,
          JSON.stringify(uniqueItemIds),
          body.occasion,
          body.notes,
          JSON.stringify(stripDangerousKeys(body.layout)),
        ],
      );
      return rows[0];
    });

    return res.status(201).json({ outfit });
  });

  router.delete('/outfits/:id', async (req, res) => {
    const outfitId = parseSerialId(req.params.id);
    const { rowCount } = await pool.query(
      'DELETE FROM wardrobe_outfits WHERE id = $1 AND user_id = $2',
      [outfitId, req.user.id],
    );
    if (rowCount === 0) {
      throw new AppError(404, 'Outfit not found');
    }
    return res.status(204).end();
  });

  router.post('/outfits/:id/wear', async (req, res) => {
    const outfitId = parseSerialId(req.params.id);

    const result = await withTransaction(pool, async (client) => {
      const outfitRes = await client.query(
        `SELECT id, item_ids
         FROM wardrobe_outfits
         WHERE id = $1 AND user_id = $2
         FOR UPDATE`,
        [outfitId, req.user.id],
      );
      if (!outfitRes.rows[0]) {
        throw new AppError(404, 'Outfit not found');
      }

      const rawIds = Array.isArray(outfitRes.rows[0].item_ids) ? outfitRes.rows[0].item_ids : [];
      const validIds = dedupeIds(
        rawIds
          .map((id) => (typeof id === 'number' ? id : Number(id)))
          .filter((id) => Number.isInteger(id) && id >= 1 && id <= MAX_PG_SERIAL_ID),
      );

      if (validIds.length === 0) {
        return { outfit_id: outfitId, updated_count: 0, items: [] };
      }

      const updateRes = await client.query(
        `UPDATE wardrobe_items
         SET wear_count = wear_count + 1, last_worn_at = NOW()
         WHERE user_id = $1 AND id = ANY($2::int[])
         RETURNING ${ITEM_COLS}`,
        [req.user.id, validIds],
      );

      return {
        outfit_id: outfitId,
        updated_count: updateRes.rows.length,
        items: updateRes.rows.map(formatItemRow),
      };
    });

    return res.json({ ok: true, ...result });
  });

  // ---- Planner ----
  router.get('/plans', async (req, res) => {
    const conditions = ['user_id = $1'];
    const values = [req.user.id];
    let idx = 2;

    if (req.query.from !== undefined && req.query.from !== '') {
      const from = validate(dateStringSchema, req.query.from);
      conditions.push(`plan_date >= $${idx++}::date`);
      values.push(from);
    }

    if (req.query.to !== undefined && req.query.to !== '') {
      const to = validate(dateStringSchema, req.query.to);
      conditions.push(`plan_date <= $${idx}::date`);
      values.push(to);
    }

    const { rows } = await pool.query(
      `SELECT ${PLAN_COLS}
       FROM wardrobe_plans
       WHERE ${conditions.join(' AND ')}
       ORDER BY plan_date ASC, id ASC`,
      values,
    );

    return res.json({ plans: rows });
  });

  router.put('/plans', async (req, res) => {
    const body = validate(planUpsertDbSchema, req.body);
    const uniqueItemIds = dedupeIds(body.item_ids);

    const plan = await withTransaction(pool, async (client) => {
      const outfitId = await ensureOwnedOutfitId(client, req.user.id, body.outfit_id ?? null);
      await ensureOwnedItemIds(client, req.user.id, uniqueItemIds);

      const { rows } = await client.query(
        `INSERT INTO wardrobe_plans (user_id, plan_date, outfit_id, item_ids, weather_tag, worn)
         VALUES ($1, $2::date, $3, $4::jsonb, $5, $6)
         ON CONFLICT (user_id, plan_date)
         DO UPDATE SET
           outfit_id = EXCLUDED.outfit_id,
           item_ids = EXCLUDED.item_ids,
           weather_tag = EXCLUDED.weather_tag,
           worn = EXCLUDED.worn
         RETURNING ${PLAN_COLS}`,
        [
          req.user.id,
          body.plan_date,
          outfitId,
          JSON.stringify(uniqueItemIds),
          body.weather_tag || 'mild',
          Boolean(body.worn),
        ],
      );
      return rows[0];
    });

    return res.json({ plan });
  });

  router.delete('/plans/:planDate', async (req, res) => {
    const planDate = validate(dateStringSchema, req.params.planDate);
    const { rowCount } = await pool.query(
      'DELETE FROM wardrobe_plans WHERE user_id = $1 AND plan_date = $2::date',
      [req.user.id, planDate],
    );
    if (rowCount === 0) {
      throw new AppError(404, 'Plan not found');
    }
    return res.status(204).end();
  });

  // ---- Packing Lists ----
  router.get('/packing-lists', async (req, res) => {
    const { rows } = await pool.query(
      `SELECT ${PACKING_COLS}
       FROM wardrobe_packing_lists
       WHERE user_id = $1
       ORDER BY created_at DESC, id DESC`,
      [req.user.id],
    );
    return res.json({ packing_lists: rows });
  });

  router.post('/packing-lists', async (req, res) => {
    const body = validate(packingListCreateDbSchema, req.body);

    const packingList = await withTransaction(pool, async (client) => {
      const items = await buildPackingItemsArray(client, req.user.id, body);
      const { rows } = await client.query(
        `INSERT INTO wardrobe_packing_lists (user_id, title, days, weather, items)
         VALUES ($1, $2, $3, $4, $5::jsonb)
         RETURNING ${PACKING_COLS}`,
        [req.user.id, body.title, body.days, body.weather, JSON.stringify(items)],
      );
      return rows[0];
    });

    return res.status(201).json({ packing_list: packingList });
  });

  router.patch('/packing-lists/:id', async (req, res) => {
    const listId = parseSerialId(req.params.id);
    const body = validate(packingListUpdateDbSchema, req.body);

    const packingList = await withTransaction(pool, async (client) => {
      const sets = [];
      const values = [];
      let idx = 1;

      if (body.title !== undefined) {
        sets.push(`title = $${idx++}`);
        values.push(body.title);
      }
      if (body.days !== undefined) {
        sets.push(`days = $${idx++}`);
        values.push(body.days);
      }
      if (body.weather !== undefined) {
        sets.push(`weather = $${idx++}`);
        values.push(body.weather);
      }
      if (
        body.items !== undefined ||
        body.item_ids !== undefined ||
        body.checklist !== undefined
      ) {
        const items = await buildPackingItemsArray(client, req.user.id, body);
        sets.push(`items = $${idx++}::jsonb`);
        values.push(JSON.stringify(items));
      } else if (body.packed_item_ids !== undefined) {
        const existingRes = await client.query(
          'SELECT items FROM wardrobe_packing_lists WHERE id = $1 AND user_id = $2 FOR UPDATE',
          [listId, req.user.id],
        );
        if (!existingRes.rows[0]) {
          throw new AppError(404, 'Packing list not found');
        }
        const packedSet = new Set(body.packed_item_ids);
        const currentItems = Array.isArray(existingRes.rows[0].items)
          ? existingRes.rows[0].items
          : [];
        const updatedItems = currentItems.map((entry) => {
          if (entry && typeof entry === 'object' && entry.item_id !== undefined) {
            return { ...entry, packed: packedSet.has(Number(entry.item_id)) };
          }
          return entry;
        });
        sets.push(`items = $${idx++}::jsonb`);
        values.push(JSON.stringify(updatedItems));
      }

      if (sets.length === 0) {
        throw new AppError(400, 'Provide at least one field to update');
      }

      values.push(listId, req.user.id);
      const { rows } = await client.query(
        `UPDATE wardrobe_packing_lists
         SET ${sets.join(', ')}
         WHERE id = $${idx++} AND user_id = $${idx}
         RETURNING ${PACKING_COLS}`,
        values,
      );
      if (!rows[0]) {
        throw new AppError(404, 'Packing list not found');
      }
      return rows[0];
    });

    return res.json({ packing_list: packingList });
  });

  router.delete('/packing-lists/:id', async (req, res) => {
    const listId = parseSerialId(req.params.id);
    const { rowCount } = await pool.query(
      'DELETE FROM wardrobe_packing_lists WHERE id = $1 AND user_id = $2',
      [listId, req.user.id],
    );
    if (rowCount === 0) {
      throw new AppError(404, 'Packing list not found');
    }
    return res.status(204).end();
  });

  // ---- Smart Stylist (private, offline-first) ----
  router.post('/stylist', async (req, res) => {
    const body = validate(stylistRequestDbSchema, req.body);
    const { rows } = await pool.query(
      `SELECT ${ITEM_COLS}
       FROM wardrobe_items
       WHERE user_id = $1
       ORDER BY created_at DESC, id DESC`,
      [req.user.id],
    );

    const items = rows.map(formatItemRow);
    const ownedById = new Map(items.map((item) => [String(item.id), item]));
    const localLooks = buildLocalStylistLooks(items, {
      prompt: body.prompt,
      weather: body.weather,
    }).looks.slice(0, 2);

    const runtime = await resolveUserAiRuntime(pool, config, req.user.id);
    const byokProvider = runtime.activeProvider;
    const geminiKeyInfo = byokProvider ? null : await resolveUserGeminiKey(pool, config, req.user.id);
    if ((!byokProvider && !geminiKeyInfo?.apiKey) || items.length === 0) {
      return res.json({ mode: 'offline', looks: localLooks });
    }

    try {
      const compactInventory = items.slice(0, 80).map((item) => ({
        id: item.id,
        name: item.name,
        category: item.category,
        colors: item.colors,
        seasons: item.seasons,
        occasions: item.occasions,
        brand: item.brand,
      }));

      const promptLines = [
        'You are a practical personal wardrobe stylist.',
        'Build at most 2 outfit looks using ONLY exact item IDs from the provided wardrobe inventory.',
        'Never invent items or IDs.',
        `Request: ${body.prompt}`,
        `Weather: ${body.weather}`,
        body.occasion ? `Occasion filter: ${body.occasion}` : '',
        body.season ? `Season filter: ${body.season}` : '',
        body.locked_ids.length > 0 ? `Locked item IDs to include when possible: ${body.locked_ids.join(', ')}` : '',
        'Return ONLY JSON matching: { "looks": [{ "title": string, "itemIds": number[], "whyItWorks": string }] }',
        `Wardrobe: ${JSON.stringify(compactInventory)}`,
      ].filter(Boolean);

      const stylistSchema = {
        type: 'object',
        properties: {
          looks: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                itemIds: { type: 'array', items: { type: 'integer' } },
                whyItWorks: { type: 'string' },
              },
              required: ['title', 'itemIds', 'whyItWorks'],
            },
          },
        },
        required: ['looks'],
      };

      const rawText = byokProvider
        ? (
            await generateTextWithProvider({
              providerConfig: byokProvider,
              prompt: promptLines.join('\n'),
              timeoutMs: GEMINI_TIMEOUT_MS,
              json: true,
              responseSchema: stylistSchema,
            })
          ).text
        : await runHeliumInteraction({
            config: { ...config, geminiApiKey: geminiKeyInfo.apiKey },
            input: promptLines.join('\n'),
            timeoutMs: GEMINI_TIMEOUT_MS,
            responseFormat: {
              type: 'text',
              mime_type: 'application/json',
              schema: stylistSchema,
            },
            json: true,
          });

      const parsed = JSON.parse(rawText);
      const rawLooks = Array.isArray(parsed?.looks) ? parsed.looks.slice(0, 2) : [];

      if (rawLooks.length === 0) {
        return res.json({ mode: 'offline', looks: localLooks });
      }

      let sawInvalidOrForeignId = false;
      const validLooks = [];
      for (let i = 0; i < rawLooks.length; i += 1) {
        const rawLook = rawLooks[i];
        const rawIds = Array.isArray(rawLook?.itemIds) ? rawLook.itemIds : [];
        const seen = new Set();
        const filteredIds = [];
        const filteredItems = [];

        for (const candidateId of rawIds) {
          const key = String(candidateId);
          const matchedItem = ownedById.get(key);
          if (!matchedItem) {
            sawInvalidOrForeignId = true;
            continue;
          }
          if (seen.has(key)) continue;
          seen.add(key);
          filteredIds.push(matchedItem.id);
          filteredItems.push(matchedItem);
        }

        if (filteredItems.length > 0) {
          validLooks.push({
            id: `ai-look-${i + 1}`,
            title: String(rawLook?.title || `Look ${i + 1}`).trim().slice(0, 80),
            itemIds: filteredIds,
            items: filteredItems,
            whyItWorks: String(rawLook?.whyItWorks || 'Balanced pairing from your wardrobe.')
              .trim()
              .slice(0, 320),
          });
        }
      }

      if (sawInvalidOrForeignId || validLooks.length === 0) {
        return res.json({ mode: 'offline', looks: localLooks });
      }

      return res.json({ mode: 'ai', looks: validLooks.slice(0, 2) });
    } catch {
      return res.json({ mode: 'offline', looks: localLooks });
    }
  });

  router.post('/scan-photo', async (req, res) => {
    const body = validate(wardrobePhotoScanSchema, req.body);
    const geminiKeyInfo = await resolveUserGeminiKey(pool, config, req.user.id);

    if (!geminiKeyInfo.apiKey) {
      return res.json({
        mode: 'manual',
        message: MANUAL_PHOTO_SCAN_MESSAGE,
        items: [],
      });
    }

    const match = body.imageDataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      throw new AppError(400, 'Use a compressed JPEG, PNG, or WebP base64 image data URL');
    }

    const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
    const base64Data = match[2];

    try {
      const prompt = [
        'Identify the clothing or accessory items clearly visible in this photo.',
        `Allowed categories: ${WARDROBE_CATEGORIES.join(', ')}.`,
        `Allowed occasions: ${WARDROBE_OCCASIONS.join(', ')}.`,
        body.hint ? `User hint: ${body.hint}` : '',
        'Return ONLY JSON matching: { "items": [{ "name": string, "category": string, "colors": string[], "occasions": string[] }] }',
      ]
        .filter(Boolean)
        .join('\n');

      const rawText = await runHeliumInteraction({
        config: { ...config, geminiApiKey: geminiKeyInfo.apiKey },
        input: [
          { type: 'image', mime_type: mimeType, data: base64Data },
          { type: 'text', text: prompt },
        ],
        timeoutMs: GEMINI_TIMEOUT_MS,
        responseFormat: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    category: { type: 'string' },
                    colors: { type: 'array', items: { type: 'string' } },
                    occasions: { type: 'array', items: { type: 'string' } },
                  },
                  required: ['name', 'category', 'colors', 'occasions'],
                },
              },
            },
            required: ['items'],
          },
        },
        json: true,
      });

      const parsed = JSON.parse(rawText);
      const rawItems = Array.isArray(parsed?.items) ? parsed.items.slice(0, 10) : [];

      const suggestions = rawItems
        .map((entry) => {
          const name = String(entry?.name || '').trim().slice(0, 120);
          if (!name) return null;
          const rawCategory = String(entry?.category || '').trim().toLowerCase();
          const category = WARDROBE_CATEGORIES.includes(rawCategory) ? rawCategory : 'tops';
          const colors = Array.isArray(entry?.colors)
            ? [
                ...new Set(
                  entry.colors
                    .map((c) => String(c || '').trim().toLowerCase().slice(0, 40))
                    .filter(Boolean),
                ),
              ].slice(0, 5)
            : [];
          const occasions = Array.isArray(entry?.occasions)
            ? [
                ...new Set(
                  entry.occasions
                    .map((o) => String(o || '').trim().toLowerCase())
                    .filter((o) => WARDROBE_OCCASIONS.includes(o)),
                ),
              ]
            : [];
          return { name, category, colors, occasions };
        })
        .filter(Boolean);

      return res.json({ mode: 'ai', items: suggestions });
    } catch {
      return res.json({
        mode: 'manual',
        message: MANUAL_PHOTO_SCAN_MESSAGE,
        items: [],
      });
    }
  });

  return router;
}
