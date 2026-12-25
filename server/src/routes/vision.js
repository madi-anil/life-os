import { Router } from 'express';
import {
  DEFAULT_VISION_CATEGORIES,
  DEFAULT_VISION_YEAR,
  visionUpdateSchema,
  visionUploadSignatureSchema,
} from '@life-os/shared';
import { AppError, validate } from '../middleware/errors.js';
import { visionBoardCacheKey } from '../services/cache.js';
import { signCloudinaryParams } from '../services/crypto.js';

export function createVisionRouter({ pool, config, cache, requireAuth }) {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (req, res) => {
    const rawYear = req.query.year ? Number(req.query.year) : DEFAULT_VISION_YEAR;
    const year = Number.isInteger(rawYear) && rawYear >= 2025 && rawYear <= 2100 ? rawYear : DEFAULT_VISION_YEAR;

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

    if (!config.cloudinaryCloudName || !config.cloudinaryApiKey || !config.cloudinaryApiSecret) {
      throw new AppError(503, 'Image uploads are not configured yet');
    }

    const timestamp = Math.round(Date.now() / 1000);
    const folder = `life-os/${req.user.id}`;
    const allowedFormats = 'jpg,jpeg,png,webp,gif,avif,heic';
    const paramsToSign = {
      timestamp,
      folder,
      allowed_formats: allowedFormats,
    };

    const signature = signCloudinaryParams(paramsToSign, config.cloudinaryApiSecret);

    return res.json({
      cloudName: config.cloudinaryCloudName,
      apiKey: config.cloudinaryApiKey,
      timestamp,
      folder,
      allowedFormats,
      signature,
      maxBytes: 5 * 1024 * 1024,
    });
  });

  return router;
}
