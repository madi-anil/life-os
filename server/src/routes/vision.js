import { Router } from 'express';
import {
  ALLOWED_IMAGE_FORMATS,
  DEFAULT_VISION_CATEGORIES,
  DEFAULT_VISION_YEAR,
  MAX_IMAGE_BYTES,
  visionUpdateSchema,
  visionUploadSignatureSchema,
  visionUploadVerifySchema,
} from '@life-os/shared';
import { AppError, validate } from '../middleware/errors.js';
import { visionBoardCacheKey } from '../services/cache.js';
import {
  destroyCloudinaryImage,
  extractCloudinaryPublicId,
  getCloudinaryImageResource,
  signCloudinaryParams,
} from '../services/crypto.js';

function assertCloudinaryConfigured(config) {
  if (!config.cloudinaryCloudName || !config.cloudinaryApiKey || !config.cloudinaryApiSecret) {
    throw new AppError(503, 'Image uploads are not configured yet');
  }
}

async function verifyUploadedAssetOrDelete(publicId, userId, config) {
  const requiredPrefix = `life-os/${userId}/`;
  if (!publicId || !publicId.startsWith(requiredPrefix) || publicId.includes('..')) {
    throw new AppError(403, 'Image does not belong to your account');
  }

  let resource;
  try {
    resource = await getCloudinaryImageResource(publicId, config);
  } catch {
    throw new AppError(502, 'Could not verify uploaded image right now');
  }
  if (!resource) {
    throw new AppError(404, 'Uploaded image was not found');
  }

  const format = String(resource.format || '').toLowerCase();
  const bytes = Number(resource.bytes);
  const validFormat = ALLOWED_IMAGE_FORMATS.includes(format);
  const validSize = Number.isFinite(bytes) && bytes > 0 && bytes <= MAX_IMAGE_BYTES;

  if (!validFormat || !validSize) {
    try {
      await destroyCloudinaryImage(publicId, config);
    } catch {
      // Still reject even if remote cleanup needs retry.
    }
    if (!validFormat) {
      throw new AppError(400, 'Only image files are allowed');
    }
    throw new AppError(400, 'Image exceeds 5 MB limit and was removed');
  }

  return {
    public_id: resource.public_id,
    secure_url: resource.secure_url,
    bytes,
    format,
  };
}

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
    assertCloudinaryConfigured(config);

    const timestamp = Math.round(Date.now() / 1000);
    const folder = `life-os/${req.user.id}`;
    const allowedFormats = ALLOWED_IMAGE_FORMATS.join(',');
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
      maxBytes: MAX_IMAGE_BYTES,
    });
  });

  router.post('/uploads/verify', async (req, res) => {
    const body = validate(visionUploadVerifySchema, req.body);
    assertCloudinaryConfigured(config);
    const asset = await verifyUploadedAssetOrDelete(body.public_id, req.user.id, config);
    return res.json({ asset });
  });

  return router;
}
