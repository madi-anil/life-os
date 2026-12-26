import { Router } from 'express';
import {
  DEFAULT_TIMEZONE,
  isFutureDateInTz,
  nextDueDateInTz,
  recurringBillCreateSchema,
  recurringBillPaySchema,
  recurringBillUpdateSchema,
  todayInTz,
  uuidSchema,
} from '@life-os/shared';
import { withTransaction } from '../db.js';
import { AppError, validate } from '../middleware/errors.js';
import { expenseSummaryCacheKey, getBudgetVersion } from '../services/cache.js';

function formatBill(row, today, timeZone) {
  const currentMonth = today.slice(0, 7);
  const lastPaidOn = row.last_paid_on ?? null;
  const paidThisCycle = Boolean(lastPaidOn && String(lastPaidOn).slice(0, 7) === currentMonth);
  const { dueDate, daysUntil } = nextDueDateInTz(row.due_day, today, timeZone);

  return {
    id: row.id,
    title: row.title,
    amount: Number(row.amount),
    category: row.category,
    due_day: Number(row.due_day),
    last_paid_on: lastPaidOn,
    is_active: Boolean(row.is_active),
    created_at: row.created_at,
    paid_this_cycle: paidThisCycle,
    next_due_date: dueDate,
    days_until_due: daysUntil,
  };
}

function formatExpense(row) {
  return {
    id: row.id,
    title: row.title,
    amount: Number(row.amount),
    category: row.category,
    spent_on: row.spent_on,
    created_at: row.created_at,
  };
}

const BILL_COLS = `id, title, amount::text AS amount, category, due_day, last_paid_on, is_active, created_at`;

export function createRecurringBillsRouter({ pool, config, cache, requireAuth }) {
  const router = Router();
  const timeZone = config?.timeZone || DEFAULT_TIMEZONE;
  router.use(requireAuth);

  router.get('/', async (req, res) => {
    const today = todayInTz(new Date(), timeZone);
    const { rows } = await pool.query(
      `SELECT ${BILL_COLS}
       FROM recurring_bills
       WHERE user_id = $1
       ORDER BY due_day ASC, created_at ASC`,
      [req.user.id],
    );

    const bills = rows.map((row) => formatBill(row, today, timeZone));
    const upcoming = bills
      .filter(
        (b) => b.is_active && !b.paid_this_cycle && b.days_until_due >= 0 && b.days_until_due <= 3,
      )
      .sort((a, b) => a.days_until_due - b.days_until_due || a.due_day - b.due_day);

    return res.json({ bills, upcoming });
  });

  router.post('/', async (req, res) => {
    const body = validate(recurringBillCreateSchema, req.body);
    const today = todayInTz(new Date(), timeZone);

    const { rows } = await pool.query(
      `INSERT INTO recurring_bills (user_id, title, amount, category, due_day)
       VALUES ($1, $2, $3::numeric, $4, $5)
       RETURNING ${BILL_COLS}`,
      [req.user.id, body.title, body.amount.toFixed(2), body.category, body.due_day],
    );

    return res.status(201).json({ bill: formatBill(rows[0], today, timeZone) });
  });

  router.patch('/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const body = validate(recurringBillUpdateSchema, req.body);
    const today = todayInTz(new Date(), timeZone);

    const fields = [];
    const values = [];
    let idx = 1;

    if (body.title !== undefined) {
      fields.push(`title = $${idx++}`);
      values.push(body.title);
    }
    if (body.amount !== undefined) {
      fields.push(`amount = $${idx++}::numeric`);
      values.push(body.amount.toFixed(2));
    }
    if (body.category !== undefined) {
      fields.push(`category = $${idx++}`);
      values.push(body.category);
    }
    if (body.due_day !== undefined) {
      fields.push(`due_day = $${idx++}`);
      values.push(body.due_day);
    }
    if (body.is_active !== undefined) {
      fields.push(`is_active = $${idx++}`);
      values.push(body.is_active);
    }

    values.push(id, req.user.id);
    const { rows } = await pool.query(
      `UPDATE recurring_bills
       SET ${fields.join(', ')}
       WHERE id = $${idx++} AND user_id = $${idx}
       RETURNING ${BILL_COLS}`,
      values,
    );

    if (!rows[0]) {
      throw new AppError(404, 'Recurring bill not found');
    }

    return res.json({ bill: formatBill(rows[0], today, timeZone) });
  });

  router.delete('/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const { rowCount } = await pool.query(
      'DELETE FROM recurring_bills WHERE id = $1 AND user_id = $2',
      [id, req.user.id],
    );
    if (rowCount === 0) {
      throw new AppError(404, 'Recurring bill not found');
    }
    return res.status(204).end();
  });

  router.post('/:id/pay', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const body = validate(recurringBillPaySchema, req.body || {});
    const today = todayInTz(new Date(), timeZone);
    const spentOn = body.spent_on || today;

    if (isFutureDateInTz(spentOn, new Date(), timeZone)) {
      throw new AppError(400, 'Validation failed', { spent_on: 'Date cannot be in the future' });
    }

    const { expenseRow, billRow } = await withTransaction(pool, async (client) => {
      const billRes = await client.query(
        `SELECT ${BILL_COLS}
         FROM recurring_bills
         WHERE id = $1 AND user_id = $2
         FOR UPDATE`,
        [id, req.user.id],
      );
      const bill = billRes.rows[0];
      if (!bill) {
        throw new AppError(404, 'Recurring bill not found');
      }

      let expense;
      if (body.expense_id) {
        await client.query(
          `INSERT INTO expenses (id, user_id, title, amount, category, spent_on)
           VALUES ($1, $2, $3, $4::numeric, $5, $6::date)
           ON CONFLICT (id) DO NOTHING`,
          [body.expense_id, req.user.id, bill.title, bill.amount, bill.category, spentOn],
        );
        const found = await client.query(
          `SELECT id, title, amount::text AS amount, category, spent_on, created_at
           FROM expenses
           WHERE id = $1 AND user_id = $2`,
          [body.expense_id, req.user.id],
        );
        if (!found.rows[0]) {
          throw new AppError(404, 'Expense not found');
        }
        expense = found.rows[0];
      } else {
        const inserted = await client.query(
          `INSERT INTO expenses (user_id, title, amount, category, spent_on)
           VALUES ($1, $2, $3::numeric, $4, $5::date)
           RETURNING id, title, amount::text AS amount, category, spent_on, created_at`,
          [req.user.id, bill.title, bill.amount, bill.category, spentOn],
        );
        expense = inserted.rows[0];
      }

      const updatedBillRes = await client.query(
        `UPDATE recurring_bills
         SET last_paid_on = GREATEST(COALESCE(last_paid_on, $1::date), $1::date)
         WHERE id = $2 AND user_id = $3
         RETURNING ${BILL_COLS}`,
        [spentOn, id, req.user.id],
      );

      return { expenseRow: expense, billRow: updatedBillRes.rows[0] };
    });

    const month = expenseRow.spent_on.slice(0, 7);
    const budgetVer = await getBudgetVersion(cache, req.user.id);
    await cache.del(expenseSummaryCacheKey(req.user.id, month, budgetVer));

    return res.status(201).json({
      expense: formatExpense(expenseRow),
      bill: formatBill(billRow, today, timeZone),
    });
  });

  return router;
}
