import { Router } from 'express';
import {
  DEFAULT_VISION_CATEGORIES,
  DEFAULT_VISION_YEAR,
  PRESET_VISION_TEMPLATES,
  getVisionTemplateById,
  uuidSchema,
  visionBoardCreateSchema,
  visionBoardPatchSchema,
  visionTemplateCreateSchema,
  visionUpdateSchema,
  visionUploadSignatureSchema,
  visionUploadVerifySchema,
} from '@life-os/shared';
import { AppError, validate } from '../middleware/errors.js';
import { visionBoardCacheKey } from '../services/cache.js';
import { extractCloudinaryPublicId } from '../services/crypto.js';
import {
  assertCloudinaryConfigured,
  createCloudinaryUploadSignature,
  verifyUploadedAssetOrDelete,
} from '../services/imageUpload.js';

function collectImageUrls(categories) {
  const urls = [];
  for (const cat of categories || []) {
    for (const item of cat.items || []) {
      if (item.type === 'image') {
        urls.push(item.content);
      }
    }
  }
  return urls;
}

export function createVisionRouter({ pool, config, cache, requireAuth }) {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (req, res) => {
    const rawYear = req.query.year ? Number(req.query.year) : DEFAULT_VISION_YEAR;
    const year =
      Number.isInteger(rawYear) && rawYear >= 2025 && rawYear <= 2100
        ? rawYear
        : DEFAULT_VISION_YEAR;

    const key = visionBoardCacheKey(req.user.id, year);
    const cached = await cache.getJson(key);
    if (cached) {
      return res.json(cached);
    }

    const { rows } = await pool.query(
      `SELECT id, year, anchor_quote, categories, updated_at
       FROM vision_boards
       WHERE user_id = $1 AND year = $2`,
      [req.user.id, year],
    );

    const vision = rows[0] || {
      year,
      anchor_quote: '',
      categories: DEFAULT_VISION_CATEGORIES,
      updated_at: null,
    };
    const payload = { vision };
    await cache.setJson(key, payload, 60);
    return res.json(payload);
  });

  router.put('/', async (req, res) => {
    const body = validate(visionUpdateSchema, req.body);

    const incomingImages = collectImageUrls(body.categories);
    if (incomingImages.length > 0) {
      assertCloudinaryConfigured(config);
      const existingRes = await pool.query(
        'SELECT categories FROM vision_boards WHERE user_id = $1 AND year = $2',
        [req.user.id, body.year],
      );
      const alreadySavedUrls = new Set(collectImageUrls(existingRes.rows[0]?.categories || []));
      const checkedPublicIds = new Set();

      for (const imgUrl of incomingImages) {
        if (alreadySavedUrls.has(imgUrl)) continue;
        const publicId = extractCloudinaryPublicId(imgUrl, config.cloudinaryCloudName);
        if (!publicId) {
          throw new AppError(400, 'Images must be uploaded through Life-OS');
        }
        if (checkedPublicIds.has(publicId)) continue;
        checkedPublicIds.add(publicId);
        await verifyUploadedAssetOrDelete(publicId, req.user.id, config);
      }
    }

    const { rows } = await pool.query(
      `INSERT INTO vision_boards (user_id, year, anchor_quote, categories, updated_at)
       VALUES ($1, $2, $3, $4::jsonb, now())
       ON CONFLICT (user_id, year)
       DO UPDATE SET
         anchor_quote = EXCLUDED.anchor_quote,
         categories = EXCLUDED.categories,
         updated_at = now()
       RETURNING id, year, anchor_quote, categories, updated_at`,
      [req.user.id, body.year, body.anchor_quote, JSON.stringify(body.categories)],
    );

    await cache.del(visionBoardCacheKey(req.user.id, body.year));
    return res.json({ vision: rows[0] });
  });

  router.post('/uploads/signature', (req, res) => {
    validate(visionUploadSignatureSchema, req.body || {});
    return res.json(createCloudinaryUploadSignature(req.user.id, config));
  });

  router.post('/uploads/verify', async (req, res) => {
    const body = validate(visionUploadVerifySchema, req.body);
    assertCloudinaryConfigured(config);
    const asset = await verifyUploadedAssetOrDelete(body.public_id, req.user.id, config);
    return res.json({ asset });
  });

  // ---- Multi-Board Vision Studio ----
  router.get('/boards', async (req, res) => {
    let { rows } = await pool.query(
      `SELECT id, title, template_id, anchor_quote, palette, areas, wallpaper_mode,
              profile, north_star, style_line, master_image_prompt, created_at, updated_at
       FROM vision_multi_boards
       WHERE user_id = $1
       ORDER BY updated_at DESC`,
      [req.user.id],
    );

    if (rows.length === 0) {
      const legacy = await pool.query(
        `SELECT year, anchor_quote, categories FROM vision_boards WHERE user_id = $1 ORDER BY year DESC LIMIT 1`,
        [req.user.id],
      );
      if (legacy.rows[0]) {
        const leg = legacy.rows[0];
        const tpl = getVisionTemplateById('editorial-clean');
        const areas =
          Array.isArray(leg.categories) && leg.categories.length > 0
            ? leg.categories
            : DEFAULT_VISION_CATEGORIES;
        // Keep exact 6-parameter signature for legacy auto-seed compatibility;
        // migration 012 columns default cleanly in SQL.
        const seeded = await pool.query(
          `INSERT INTO vision_multi_boards (user_id, title, template_id, anchor_quote, palette, areas, wallpaper_mode)
           VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, 'dots')
           RETURNING id, title, template_id, anchor_quote, palette, areas, wallpaper_mode,
                     profile, north_star, style_line, master_image_prompt, created_at, updated_at`,
          [
            req.user.id,
            `${leg.year || DEFAULT_VISION_YEAR} Vision Board`,
            tpl.id,
            leg.anchor_quote || '',
            JSON.stringify(tpl.palette),
            JSON.stringify(areas),
          ],
        );
        rows = seeded.rows;
      }
    }

    return res.json({ boards: rows });
  });

  router.post('/boards', async (req, res) => {
    const body = validate(visionBoardCreateSchema, req.body);
    const tplRes = await pool.query(
      'SELECT id, name, mood, palette, areas, questions FROM vision_templates WHERE user_id = $1',
      [req.user.id],
    );
    const tpl = getVisionTemplateById(body.template_id, tplRes.rows);
    const areas =
      Array.isArray(body.areas) && body.areas.length > 0
        ? body.areas
        : (tpl.areas || DEFAULT_VISION_CATEGORIES).map((a, idx) => ({
            id: a.id || `area-${idx + 1}`,
            name: a.name,
            items: Array.isArray(a.items) ? a.items : [],
          }));
    const palette =
      body.palette && Object.keys(body.palette).length > 0 ? body.palette : tpl.palette || {};

    const { rows } = await pool.query(
      `INSERT INTO vision_multi_boards (
         user_id, title, template_id, anchor_quote, palette, areas, wallpaper_mode,
         profile, north_star, style_line, master_image_prompt
       )
       VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7, $8::jsonb, $9::jsonb, $10, $11)
       RETURNING id, title, template_id, anchor_quote, palette, areas, wallpaper_mode,
                 profile, north_star, style_line, master_image_prompt, created_at, updated_at`,
      [
        req.user.id,
        body.title,
        body.template_id || tpl.id,
        body.anchor_quote || '',
        JSON.stringify(palette),
        JSON.stringify(areas),
        body.wallpaper_mode || 'dots',
        JSON.stringify(body.profile || []),
        JSON.stringify(body.north_star || {}),
        body.style_line || '',
        body.master_image_prompt || '',
      ],
    );
    return res.status(201).json({ board: rows[0] });
  });

  router.patch('/boards/:id', async (req, res) => {
    const boardId = validate(uuidSchema, req.params.id);
    const body = validate(visionBoardPatchSchema, req.body);

    const existing = await pool.query(
      `SELECT id, areas FROM vision_multi_boards WHERE id = $1 AND user_id = $2`,
      [boardId, req.user.id],
    );
    if (!existing.rows[0]) {
      throw new AppError(404, 'Vision board not found');
    }

    if (body.areas) {
      const incomingImages = collectImageUrls(body.areas);
      if (incomingImages.length > 0) {
        assertCloudinaryConfigured(config);
        const alreadySaved = new Set(collectImageUrls(existing.rows[0].areas || []));
        for (const imgUrl of incomingImages) {
          if (alreadySaved.has(imgUrl)) continue;
          const publicId = extractCloudinaryPublicId(imgUrl, config.cloudinaryCloudName);
          if (!publicId) {
            throw new AppError(400, 'Images must be uploaded through Life-OS');
          }
          await verifyUploadedAssetOrDelete(publicId, req.user.id, config);
        }
      }
    }

    const fields = ['updated_at = now()'];
    const params = [boardId, req.user.id];
    for (const [col, val, isJson] of [
      ['title', body.title, false],
      ['template_id', body.template_id, false],
      ['anchor_quote', body.anchor_quote, false],
      ['palette', body.palette, true],
      ['areas', body.areas, true],
      ['wallpaper_mode', body.wallpaper_mode, false],
      ['profile', body.profile, true],
      ['north_star', body.north_star, true],
      ['style_line', body.style_line, false],
      ['master_image_prompt', body.master_image_prompt, false],
    ]) {
      if (val !== undefined) {
        params.push(isJson ? JSON.stringify(val) : val);
        fields.push(`${col} = $${params.length}${isJson ? '::jsonb' : ''}`);
      }
    }

    const { rows } = await pool.query(
      `UPDATE vision_multi_boards
       SET ${fields.join(', ')}
       WHERE id = $1 AND user_id = $2
       RETURNING id, title, template_id, anchor_quote, palette, areas, wallpaper_mode,
                 profile, north_star, style_line, master_image_prompt, created_at, updated_at`,
      params,
    );
    return res.json({ board: rows[0] });
  });

  router.delete('/boards/:id', async (req, res) => {
    const boardId = validate(uuidSchema, req.params.id);
    const result = await pool.query(
      'DELETE FROM vision_multi_boards WHERE id = $1 AND user_id = $2',
      [boardId, req.user.id],
    );
    if (result.rowCount === 0) {
      throw new AppError(404, 'Vision board not found');
    }
    return res.status(204).end();
  });

  // ---- Preset & Custom Templates ----
  router.get('/templates', async (req, res) => {
    const { rows } = await pool.query(
      `SELECT id, name, mood, palette, areas, questions, created_at
       FROM vision_templates
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [req.user.id],
    );
    const custom = rows.map((r) => ({ ...r, isCustom: true }));
    return res.json({ presets: PRESET_VISION_TEMPLATES, custom });
  });

  router.post('/templates', async (req, res) => {
    const body = validate(visionTemplateCreateSchema, req.body);
    const normalizedAreas = body.areas.map((a, idx) => ({
      id: a.id || `custom-${idx + 1}`,
      name: a.name,
    }));
    const { rows } = await pool.query(
      `INSERT INTO vision_templates (user_id, name, mood, palette, areas, questions)
       VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb)
       RETURNING id, name, mood, palette, areas, questions, created_at`,
      [
        req.user.id,
        body.name,
        body.mood || '',
        JSON.stringify(body.palette || {}),
        JSON.stringify(normalizedAreas),
        JSON.stringify(body.questions || []),
      ],
    );
    return res.status(201).json({ template: { ...rows[0], isCustom: true } });
  });

  router.delete('/templates/:id', async (req, res) => {
    const tplId = validate(uuidSchema, req.params.id);
    const result = await pool.query(
      'DELETE FROM vision_templates WHERE id = $1 AND user_id = $2',
      [tplId, req.user.id],
    );
    if (result.rowCount === 0) {
      throw new AppError(404, 'Template not found');
    }
    return res.status(204).end();
  });

  return router;
}
