import { Router } from 'express';
import {
  diaryCreateSchema,
  diaryQuerySchema,
  diaryUpdateSchema,
  monthDateBounds,
  uuidSchema,
  visionUploadSignatureSchema,
  visionUploadVerifySchema,
} from '@life-os/shared';
import { AppError, validate } from '../middleware/errors.js';
import { extractCloudinaryPublicId } from '../services/crypto.js';
import {
  assertCloudinaryConfigured,
  createCloudinaryUploadSignature,
  verifyUploadedAssetOrDelete,
} from '../services/imageUpload.js';

function encodeCursor(entry) {
  return Buffer.from(
    JSON.stringify({
      entry_date: entry.entry_date,
      created_at:
        entry.created_at instanceof Date ? entry.created_at.toISOString() : entry.created_at,
      id: entry.id,
    }),
  ).toString('base64url');
}

function decodeCursor(raw) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (!parsed || !parsed.entry_date || !parsed.created_at || !parsed.id) return null;
    if (typeof parsed.entry_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(parsed.entry_date)) {
      return null;
    }
    if (typeof parsed.created_at !== 'string' || Number.isNaN(Date.parse(parsed.created_at))) {
      return null;
    }
    if (!uuidSchema.safeParse(parsed.id).success) return null;
    return parsed;
  } catch {
    return null;
  }
}

function escapeLike(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

function uniqueTags(tags) {
  return [...new Set(tags || [])];
}

async function verifyDiaryImageUrl(imageUrl, userId, config) {
  if (!imageUrl) return null;
  assertCloudinaryConfigured(config);
  const publicId = extractCloudinaryPublicId(imageUrl, config.cloudinaryCloudName);
  if (!publicId) {
    throw new AppError(400, 'Images must be uploaded through Life-OS');
  }
  const asset = await verifyUploadedAssetOrDelete(publicId, userId, config);
  return asset.secure_url || imageUrl;
}

const ENTRY_COLUMNS = `
  id, entry_date, title, content, template_type, mood_emoji, tags,
  image_url, theme_preset, font_preset, created_at, updated_at
`;

export function createDiaryRouter({ pool, config, requireAuth }) {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (req, res) => {
    const query = validate(diaryQuerySchema, req.query);
    const params = [req.user.id];
    const where = ['user_id = $1'];

    if (query.date) {
      params.push(query.date);
      where.push(`entry_date = $${params.length}::date`);
    } else if (query.month) {
      const { start, end } = monthDateBounds(query.month);
      params.push(start, end);
      where.push(
        `entry_date >= $${params.length - 1}::date AND entry_date <= $${params.length}::date`,
      );
    }

    if (query.q) {
      const pattern = `%${escapeLike(query.q)}%`;
      params.push(pattern);
      const p = `$${params.length}`;
      where.push(
        `(title ILIKE ${p} ESCAPE '\\' OR content ILIKE ${p} ESCAPE '\\' OR array_to_string(tags, ' ') ILIKE ${p} ESCAPE '\\')`,
      );
    }

    const cursor = decodeCursor(query.cursor);
    if (query.cursor && !cursor) {
      throw new AppError(400, 'Invalid cursor');
    }
    if (cursor) {
      params.push(cursor.entry_date, cursor.created_at, cursor.id);
      where.push(
        `(entry_date, created_at, id) < ($${params.length - 2}::date, $${params.length - 1}::timestamptz, $${params.length}::uuid)`,
      );
    }

    params.push(query.limit + 1);
    const { rows } = await pool.query(
      `SELECT ${ENTRY_COLUMNS}
       FROM diary_entries
       WHERE ${where.join(' AND ')}
       ORDER BY entry_date DESC, created_at DESC, id DESC
       LIMIT $${params.length}`,
      params,
    );

    const hasMore = rows.length > query.limit;
    const entries = hasMore ? rows.slice(0, query.limit) : rows;
    const nextCursor = hasMore ? encodeCursor(entries[entries.length - 1]) : null;

    return res.json({ entries, nextCursor });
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

  router.post('/', async (req, res) => {
    const body = validate(diaryCreateSchema, req.body);
    const verifiedImageUrl = body.image_url
      ? await verifyDiaryImageUrl(body.image_url, req.user.id, config)
      : null;

    const tags = uniqueTags(body.tags);

    if (body.id) {
      const inserted = await pool.query(
        `INSERT INTO diary_entries
           (id, user_id, entry_date, title, content, template_type, mood_emoji, tags,
            image_url, theme_preset, font_preset)
         VALUES ($1, $2, $3::date, $4, $5, $6, $7, $8::text[], $9, $10, $11)
         ON CONFLICT (id) DO NOTHING
         RETURNING ${ENTRY_COLUMNS}`,
        [
          body.id,
          req.user.id,
          body.entry_date,
          body.title,
          body.content,
          body.template_type,
          body.mood_emoji ?? null,
          tags,
          verifiedImageUrl,
          body.theme_preset,
          body.font_preset,
        ],
      );

      if (inserted.rows[0]) {
        return res.status(201).json({ entry: inserted.rows[0] });
      }

      const existing = await pool.query(
        `SELECT ${ENTRY_COLUMNS} FROM diary_entries WHERE id = $1 AND user_id = $2`,
        [body.id, req.user.id],
      );
      if (!existing.rows[0]) {
        throw new AppError(409, 'Entry ID is already in use');
      }
      return res.json({ entry: existing.rows[0] });
    }

    const { rows } = await pool.query(
      `INSERT INTO diary_entries
         (user_id, entry_date, title, content, template_type, mood_emoji, tags,
          image_url, theme_preset, font_preset)
       VALUES ($1, $2::date, $3, $4, $5, $6, $7::text[], $8, $9, $10)
       RETURNING ${ENTRY_COLUMNS}`,
      [
        req.user.id,
        body.entry_date,
        body.title,
        body.content,
        body.template_type,
        body.mood_emoji ?? null,
        tags,
        verifiedImageUrl,
        body.theme_preset,
        body.font_preset,
      ],
    );
    return res.status(201).json({ entry: rows[0] });
  });

  router.put('/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const body = validate(diaryUpdateSchema, req.body);

    const existingRes = await pool.query(
      `SELECT ${ENTRY_COLUMNS} FROM diary_entries WHERE id = $1 AND user_id = $2`,
      [id, req.user.id],
    );
    const current = existingRes.rows[0];
    if (!current) {
      throw new AppError(404, 'Diary entry not found');
    }

    let nextImageUrl = current.image_url;
    if (body.image_url !== undefined) {
      if (body.image_url === null) {
        nextImageUrl = null;
      } else if (body.image_url !== current.image_url) {
        nextImageUrl = await verifyDiaryImageUrl(body.image_url, req.user.id, config);
      }
    }

    const { rows } = await pool.query(
      `UPDATE diary_entries
       SET entry_date = $1::date,
           title = $2,
           content = $3,
           template_type = $4,
           mood_emoji = $5,
           tags = $6::text[],
           image_url = $7,
           theme_preset = $8,
           font_preset = $9,
           updated_at = now()
       WHERE id = $10 AND user_id = $11
       RETURNING ${ENTRY_COLUMNS}`,
      [
        body.entry_date ?? current.entry_date,
        body.title ?? current.title,
        body.content ?? current.content,
        body.template_type ?? current.template_type,
        body.mood_emoji !== undefined ? body.mood_emoji : current.mood_emoji,
        body.tags !== undefined ? uniqueTags(body.tags) : current.tags,
        nextImageUrl,
        body.theme_preset ?? current.theme_preset,
        body.font_preset ?? current.font_preset,
        id,
        req.user.id,
      ],
    );

    return res.json({ entry: rows[0] });
  });

  router.delete('/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const result = await pool.query(
      'DELETE FROM diary_entries WHERE id = $1 AND user_id = $2 RETURNING id',
      [id, req.user.id],
    );
    if (!result.rows[0]) {
      throw new AppError(404, 'Diary entry not found');
    }
    return res.status(204).end();
  });

  return router;
}
