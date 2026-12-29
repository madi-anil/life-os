import { Router } from 'express';
import {
  dateStringSchema,
  workspaceContactCreateSchema,
  workspaceEventCreateSchema,
  workspaceFormCreateSchema,
} from '@life-os/shared';
import { AppError, validate } from '../middleware/errors.js';

const MAX_PG_SERIAL_ID = 2147483647;
const FORM_PATCH_FIELDS = ['title', 'category', 'fields', 'notes'];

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
  return value.replace(/[\\%_]/g, '\\$&');
}

function validateFormPatchBody(rawBody) {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    throw new AppError(400, 'Provide at least one field to update');
  }

  const patch = {};
  for (const key of FORM_PATCH_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(rawBody, key) && rawBody[key] !== undefined) {
      patch[key] = validate(workspaceFormCreateSchema.shape[key], rawBody[key]);
    }
  }

  if (Object.keys(patch).length === 0) {
    throw new AppError(400, 'Provide at least one field to update');
  }

  return patch;
}

export function createWorkspaceRouter({ pool, requireAuth }) {
  const router = Router();
  router.use(requireAuth);

  // Events
  router.get('/events', async (req, res) => {
    const conditions = ['user_id = $1'];
    const values = [req.user.id];
    let idx = 2;

    if (req.query.from !== undefined && req.query.from !== '') {
      const from = validate(dateStringSchema, req.query.from);
      conditions.push(`event_date >= $${idx++}::date`);
      values.push(from);
    }

    if (req.query.to !== undefined && req.query.to !== '') {
      const to = validate(dateStringSchema, req.query.to);
      conditions.push(`event_date <= $${idx}::date`);
      values.push(to);
    }

    const { rows } = await pool.query(
      `SELECT id, title, event_date, all_day, notes, created_at
       FROM workspace_events
       WHERE ${conditions.join(' AND ')}
       ORDER BY event_date ASC, created_at ASC
       LIMIT 500`,
      values,
    );

    return res.json({ events: rows });
  });

  router.post('/events', async (req, res) => {
    const body = validate(workspaceEventCreateSchema, req.body);

    const { rows } = await pool.query(
      `INSERT INTO workspace_events (user_id, title, event_date, all_day, notes)
       VALUES ($1, $2, $3::date, $4, $5)
       RETURNING id, title, event_date, all_day, notes, created_at`,
      [req.user.id, body.title, body.event_date, body.all_day, body.notes],
    );

    return res.status(201).json({ event: rows[0] });
  });

  router.delete('/events/:id', async (req, res) => {
    const id = parseSerialId(req.params.id);
    const { rowCount } = await pool.query(
      'DELETE FROM workspace_events WHERE id = $1 AND user_id = $2',
      [id, req.user.id],
    );
    if (rowCount === 0) {
      throw new AppError(404, 'Event not found');
    }
    return res.status(204).end();
  });

  // Contacts
  router.get('/contacts', async (req, res) => {
    const rawQ = req.query.q;
    if (rawQ !== undefined && typeof rawQ !== 'string') {
      throw new AppError(400, 'Invalid search query');
    }
    const q = typeof rawQ === 'string' ? rawQ.trim() : '';
    if (q.length > 120) {
      throw new AppError(400, 'Search query is too long');
    }

    const conditions = ['user_id = $1'];
    const values = [req.user.id];

    if (q) {
      const pattern = `%${escapeLike(q)}%`;
      values.push(pattern);
      conditions.push(
        `(name ILIKE $2 ESCAPE '\\' OR email ILIKE $2 ESCAPE '\\' OR phone ILIKE $2 ESCAPE '\\' OR relation ILIKE $2 ESCAPE '\\' OR notes ILIKE $2 ESCAPE '\\')`,
      );
    }

    const { rows } = await pool.query(
      `SELECT id, name, phone, email, relation, notes, created_at
       FROM workspace_contacts
       WHERE ${conditions.join(' AND ')}
       ORDER BY name ASC, created_at ASC
       LIMIT 500`,
      values,
    );

    return res.json({ contacts: rows });
  });

  router.post('/contacts', async (req, res) => {
    const body = validate(workspaceContactCreateSchema, req.body);

    const { rows } = await pool.query(
      `INSERT INTO workspace_contacts (user_id, name, phone, email, relation, notes)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, name, phone, email, relation, notes, created_at`,
      [req.user.id, body.name, body.phone, body.email, body.relation, body.notes],
    );

    return res.status(201).json({ contact: rows[0] });
  });

  router.delete('/contacts/:id', async (req, res) => {
    const id = parseSerialId(req.params.id);
    const { rowCount } = await pool.query(
      'DELETE FROM workspace_contacts WHERE id = $1 AND user_id = $2',
      [id, req.user.id],
    );
    if (rowCount === 0) {
      throw new AppError(404, 'Contact not found');
    }
    return res.status(204).end();
  });

  // Forms / Quick Notes
  router.get('/forms', async (req, res) => {
    const { rows } = await pool.query(
      `SELECT id, title, category, fields, notes, created_at, updated_at
       FROM workspace_forms
       WHERE user_id = $1
       ORDER BY updated_at DESC, id DESC
       LIMIT 200`,
      [req.user.id],
    );

    return res.json({ forms: rows });
  });

  router.post('/forms', async (req, res) => {
    const body = validate(workspaceFormCreateSchema, req.body);

    const { rows } = await pool.query(
      `INSERT INTO workspace_forms (user_id, title, category, fields, notes)
       VALUES ($1, $2, $3, $4::jsonb, $5)
       RETURNING id, title, category, fields, notes, created_at, updated_at`,
      [req.user.id, body.title, body.category, JSON.stringify(body.fields), body.notes],
    );

    return res.status(201).json({ form: rows[0] });
  });

  router.patch('/forms/:id', async (req, res) => {
    const id = parseSerialId(req.params.id);
    const patch = validateFormPatchBody(req.body);

    const sets = [];
    const values = [];
    let idx = 1;

    if (patch.title !== undefined) {
      sets.push(`title = $${idx++}`);
      values.push(patch.title);
    }
    if (patch.category !== undefined) {
      sets.push(`category = $${idx++}`);
      values.push(patch.category);
    }
    if (patch.fields !== undefined) {
      sets.push(`fields = $${idx++}::jsonb`);
      values.push(JSON.stringify(patch.fields));
    }
    if (patch.notes !== undefined) {
      sets.push(`notes = $${idx++}`);
      values.push(patch.notes);
    }
    sets.push('updated_at = NOW()');

    values.push(id, req.user.id);
    const { rows } = await pool.query(
      `UPDATE workspace_forms
       SET ${sets.join(', ')}
       WHERE id = $${idx++} AND user_id = $${idx}
       RETURNING id, title, category, fields, notes, created_at, updated_at`,
      values,
    );

    if (!rows[0]) {
      throw new AppError(404, 'Form not found');
    }

    return res.json({ form: rows[0] });
  });

  router.delete('/forms/:id', async (req, res) => {
    const id = parseSerialId(req.params.id);
    const { rowCount } = await pool.query(
      'DELETE FROM workspace_forms WHERE id = $1 AND user_id = $2',
      [id, req.user.id],
    );
    if (rowCount === 0) {
      throw new AppError(404, 'Form not found');
    }
    return res.status(204).end();
  });

  return router;
}
