import { Router } from 'express';
import {
  expenseCreateSchema,
  expenseQuerySchema,
  expenseSummaryQuerySchema,
  isFutureDateInTz,
  monthDateBounds,
  monthInTz,
  uuidSchema,
} from '@life-os/shared';
import { AppError, validate } from '../middleware/errors.js';
import { expenseSummaryCacheKey, getBudgetVersion } from '../services/cache.js';
import { getExpenseSummary } from '../services/expenseSummary.js';

function escapeLikePattern(text) {
  return String(text).replace(/[\\%_]/g, '\\$&');
}

const EXPENSE_COLS =
  'id, title, amount::text AS amount, category, spent_on, entry_type, merchant, payment_method, tags, source, dedupe_hash, created_at';

function formatExpense(row) {
  return {
    id: row.id,
    title: row.title,
    amount: Number(row.amount),
    category: row.category,
    spent_on: row.spent_on,
    entry_type: row.entry_type || 'expense',
    merchant: row.merchant ?? null,
    payment_method: row.payment_method || 'upi',
    tags: Array.isArray(row.tags) ? row.tags : [],
    source: row.source || 'manual',
    dedupe_hash: row.dedupe_hash ?? null,
    created_at: row.created_at,
  };
}

function handleDedupeError(err) {
  if (err?.code === '23505' && (!err.constraint || err.constraint === 'expenses_user_dedupe_idx')) {
    throw new AppError(409, 'This transaction was already logged (duplicate reference)');
  }
  throw err;
}

function encodeCursor(spentOn, createdAt, id) {
  const ts = createdAt instanceof Date ? createdAt.toISOString() : String(createdAt);
  return Buffer.from(JSON.stringify({ d: spentOn, ts, id }), 'utf8').toString('base64url');
}

function decodeCursor(raw) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (
      typeof parsed?.d === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(parsed.d) &&
      typeof parsed?.ts === 'string' &&
      typeof parsed?.id === 'string'
    ) {
      uuidSchema.parse(parsed.id);
      const dt = new Date(parsed.ts);
      if (Number.isNaN(dt.getTime())) return null;
      return { d: parsed.d, ts: dt.toISOString(), id: parsed.id };
    }
    return null;
  } catch {
    return null;
  }
}

export function createExpensesRouter({ pool, config, cache, requireAuth }) {
  const router = Router();
  router.use(requireAuth);

  router.get('/summary', async (req, res) => {
    const query = validate(expenseSummaryQuerySchema, req.query);
    const month = query.month || monthInTz(new Date(), config.timeZone);
    const budgetVer = await getBudgetVersion(cache, req.user.id);
    const key = expenseSummaryCacheKey(req.user.id, month, budgetVer);

    const cached = await cache.getJson(key);
    if (cached) {
      return res.json(cached);
    }

    const summary = await getExpenseSummary(pool, req.user.id, month);
    await cache.setJson(key, summary, 60);
    return res.json(summary);
  });

  router.get('/', async (req, res) => {
    const query = validate(expenseQuerySchema, req.query);
    const month = query.month || monthInTz(new Date(), config.timeZone);
    const { start, end } = monthDateBounds(month);

    const conditions = ['user_id = $1', 'spent_on >= $2::date', 'spent_on <= $3::date'];
    const values = [req.user.id, start, end];
    let idx = 4;

    if (query.q) {
      conditions.push(
        `(title ILIKE $${idx} ESCAPE '\\' OR category ILIKE $${idx} ESCAPE '\\' OR COALESCE(merchant, '') ILIKE $${idx} ESCAPE '\\')`,
      );
      values.push(`%${escapeLikePattern(query.q)}%`);
      idx += 1;
    }

    if (query.cursor) {
      const cursor = decodeCursor(query.cursor);
      if (!cursor) {
        throw new AppError(400, 'Invalid cursor');
      }
      conditions.push(
        `(spent_on, created_at, id) < ($${idx++}::date, $${idx++}::timestamptz, $${idx++}::uuid)`,
      );
      values.push(cursor.d, cursor.ts, cursor.id);
    }

    values.push(query.limit + 1);
    const { rows } = await pool.query(
      `SELECT ${EXPENSE_COLS}
       FROM expenses
       WHERE ${conditions.join(' AND ')}
       ORDER BY spent_on DESC, created_at DESC, id DESC
       LIMIT $${idx}`,
      values,
    );

    const hasMore = rows.length > query.limit;
    const pageRows = hasMore ? rows.slice(0, query.limit) : rows;
    const last = pageRows[pageRows.length - 1];
    const nextCursor = hasMore ? encodeCursor(last.spent_on, last.created_at, last.id) : null;

    return res.json({
      month,
      expenses: pageRows.map(formatExpense),
      nextCursor,
    });
  });

  router.post('/', async (req, res) => {
    const body = validate(expenseCreateSchema, req.body);

    if (isFutureDateInTz(body.spent_on, new Date(), config.timeZone)) {
      throw new AppError(400, 'Validation failed', { spent_on: 'Date cannot be in the future' });
    }

    let row;
    try {
      if (body.id) {
        await pool.query(
          `INSERT INTO expenses (
             id, user_id, title, amount, category, spent_on,
             entry_type, merchant, payment_method, tags, source, dedupe_hash
           )
           VALUES ($1, $2, $3, $4::numeric, $5, $6::date, $7, $8, $9, $10::text[], $11, $12)
           ON CONFLICT (id) DO NOTHING`,
          [
            body.id,
            req.user.id,
            body.title,
            body.amount.toFixed(2),
            body.category,
            body.spent_on,
            body.entry_type,
            body.merchant,
            body.payment_method,
            body.tags,
            body.source,
            body.dedupe_hash,
          ],
        );
        const found = await pool.query(
          `SELECT ${EXPENSE_COLS}
           FROM expenses WHERE id = $1 AND user_id = $2`,
          [body.id, req.user.id],
        );
        if (!found.rows[0]) {
          throw new AppError(404, 'Expense not found');
        }
        row = found.rows[0];
      } else {
        const inserted = await pool.query(
          `INSERT INTO expenses (
             user_id, title, amount, category, spent_on,
             entry_type, merchant, payment_method, tags, source, dedupe_hash
           )
           VALUES ($1, $2, $3::numeric, $4, $5::date, $6, $7, $8, $9::text[], $10, $11)
           RETURNING ${EXPENSE_COLS}`,
          [
            req.user.id,
            body.title,
            body.amount.toFixed(2),
            body.category,
            body.spent_on,
            body.entry_type,
            body.merchant,
            body.payment_method,
            body.tags,
            body.source,
            body.dedupe_hash,
          ],
        );
        row = inserted.rows[0];
      }
    } catch (err) {
      handleDedupeError(err);
    }

    const month = row.spent_on.slice(0, 7);
    const budgetVer = await getBudgetVersion(cache, req.user.id);
    await cache.del(expenseSummaryCacheKey(req.user.id, month, budgetVer));

    return res.status(201).json({ expense: formatExpense(row) });
  });

  router.delete('/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const { rows } = await pool.query(
      'DELETE FROM expenses WHERE id = $1 AND user_id = $2 RETURNING spent_on',
      [id, req.user.id],
    );
    if (!rows[0]) {
      throw new AppError(404, 'Expense not found');
    }
    const month = rows[0].spent_on.slice(0, 7);
    const budgetVer = await getBudgetVersion(cache, req.user.id);
    await cache.del(expenseSummaryCacheKey(req.user.id, month, budgetVer));
    return res.status(204).end();
  });

  return router;
}
