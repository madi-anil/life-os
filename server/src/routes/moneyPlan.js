import { Router } from 'express';
import {
  DEFAULT_TIMEZONE,
  computeCardUtilization,
  computeEmiScheduleMetrics,
  computeSavingsGoalProgress,
  creditCardCreateSchema,
  creditCardUpdateSchema,
  detectSubscriptionCandidates,
  loanEmiCreateSchema,
  loanEmiUpdateSchema,
  nextDueDateInTz,
  recurringBillCreateSchema,
  savingsGoalCreateSchema,
  savingsGoalUpdateSchema,
  todayInTz,
  uuidSchema,
} from '@life-os/shared';
import { AppError, validate } from '../middleware/errors.js';

const CARD_COLS =
  'id, name, last4, credit_limit::text AS credit_limit, current_balance::text AS current_balance, due_day, statement_day, is_active, created_at';
const EMI_COLS =
  'id, title, principal::text AS principal, annual_rate_pct::text AS annual_rate_pct, tenure_months, paid_months, emi_amount::text AS emi_amount, due_day, is_active, created_at';
const GOAL_COLS =
  'id, title, target_amount::text AS target_amount, current_amount::text AS current_amount, target_date, monthly_contribution::text AS monthly_contribution, is_active, created_at';

function formatCard(row, today, timeZone) {
  const creditLimit = Number(row.credit_limit);
  const currentBalance = Number(row.current_balance);
  const dueDay = Number(row.due_day);
  const statementDay = row.statement_day === null ? null : Number(row.statement_day);
  const isActive = Boolean(row.is_active);
  const utilization = computeCardUtilization(currentBalance, creditLimit);
  const { dueDate, daysUntil } = nextDueDateInTz(dueDay, today, timeZone);

  return {
    id: row.id,
    name: row.name,
    last4: row.last4 ?? null,
    credit_limit: creditLimit,
    current_balance: currentBalance,
    due_day: dueDay,
    statement_day: statementDay,
    is_active: isActive,
    created_at: row.created_at,
    utilizationPct: utilization.utilizationPct,
    utilizationStatus: utilization.status,
    utilization,
    next_due_date: dueDate,
    days_until_due: daysUntil,
    due_soon: isActive && daysUntil >= 0 && daysUntil <= 5,
  };
}

function formatEmi(row, today, timeZone) {
  const principal = Number(row.principal);
  const annualRatePct = Number(row.annual_rate_pct);
  const tenureMonths = Number(row.tenure_months);
  const paidMonths = Number(row.paid_months);
  const emiAmount = Number(row.emi_amount);
  const dueDay = Number(row.due_day);
  const isActive = Boolean(row.is_active);
  const metrics = computeEmiScheduleMetrics({
    principal,
    annualRatePct,
    tenureMonths,
    paidMonths,
    emiAmount,
  });
  const { dueDate, daysUntil } = nextDueDateInTz(dueDay, today, timeZone);

  return {
    id: row.id,
    title: row.title,
    principal,
    annual_rate_pct: annualRatePct,
    tenure_months: tenureMonths,
    paid_months: paidMonths,
    emi_amount: emiAmount,
    due_day: dueDay,
    is_active: isActive,
    created_at: row.created_at,
    ...metrics,
    next_due_date: dueDate,
    days_until_due: daysUntil,
    due_soon: isActive && metrics.remainingMonths > 0 && daysUntil >= 0 && daysUntil <= 5,
  };
}

function formatSavingsGoal(row, today) {
  const targetAmount = Number(row.target_amount);
  const currentAmount = Number(row.current_amount);
  const monthlyContribution = Number(row.monthly_contribution);
  const targetDate = row.target_date ? String(row.target_date).slice(0, 10) : null;
  const progress = computeSavingsGoalProgress({
    targetAmount,
    currentAmount,
    monthlyContribution,
    targetDate,
    todayISO: today,
  });

  return {
    id: row.id,
    title: row.title,
    target_amount: targetAmount,
    current_amount: currentAmount,
    target_date: targetDate,
    monthly_contribution: monthlyContribution,
    is_active: Boolean(row.is_active),
    created_at: row.created_at,
    ...progress,
  };
}

function formatConvertedBill(row, today, timeZone) {
  const dueDay = Number(row.due_day);
  const { dueDate, daysUntil } = nextDueDateInTz(dueDay, today, timeZone);
  return {
    id: row.id,
    title: row.title,
    amount: Number(row.amount),
    category: row.category,
    due_day: dueDay,
    last_paid_on: row.last_paid_on ?? null,
    is_active: Boolean(row.is_active),
    created_at: row.created_at,
    next_due_date: dueDate,
    days_until_due: daysUntil,
  };
}

async function loadSubscriptionCandidates(pool, userId, today) {
  const [billsRes, expensesRes] = await Promise.all([
    pool.query('SELECT title FROM recurring_bills WHERE user_id = $1', [userId]),
    pool.query(
      `SELECT title, merchant, amount::text AS amount, category, entry_type, spent_on
       FROM expenses
       WHERE user_id = $1
         AND entry_type = 'expense'
         AND spent_on >= ($2::date - INTERVAL '180 days')
       ORDER BY spent_on ASC, created_at ASC`,
      [userId, today],
    ),
  ]);

  return detectSubscriptionCandidates(
    expensesRes.rows,
    billsRes.rows.map((r) => r.title),
  );
}

export function createMoneyPlanRouter({ pool, config, requireAuth }) {
  const router = Router();
  const timeZone = config?.timeZone || DEFAULT_TIMEZONE;
  router.use(requireAuth);

  // --- Overview ---
  router.get('/overview', async (req, res) => {
    const today = todayInTz(new Date(), timeZone);
    const userId = req.user.id;

    const [cardsRes, emisRes, goalsRes, subscriptions] = await Promise.all([
      pool.query(
        `SELECT ${CARD_COLS}
         FROM credit_cards
         WHERE user_id = $1
         ORDER BY is_active DESC, due_day ASC, created_at ASC`,
        [userId],
      ),
      pool.query(
        `SELECT ${EMI_COLS}
         FROM loan_emis
         WHERE user_id = $1
         ORDER BY is_active DESC, due_day ASC, created_at ASC`,
        [userId],
      ),
      pool.query(
        `SELECT ${GOAL_COLS}
         FROM savings_goals
         WHERE user_id = $1
         ORDER BY is_active DESC, created_at ASC`,
        [userId],
      ),
      loadSubscriptionCandidates(pool, userId, today),
    ]);

    const creditCards = cardsRes.rows.map((r) => formatCard(r, today, timeZone));
    const loanEmis = emisRes.rows.map((r) => formatEmi(r, today, timeZone));
    const savingsGoals = goalsRes.rows.map((r) => formatSavingsGoal(r, today));

    const activeCards = creditCards.filter((c) => c.is_active);
    const totalCardBalance = Number(
      activeCards.reduce((sum, c) => sum + c.current_balance, 0).toFixed(2),
    );
    const totalCardLimit = Number(
      activeCards.reduce((sum, c) => sum + c.credit_limit, 0).toFixed(2),
    );
    const overallCardUtil = computeCardUtilization(totalCardBalance, totalCardLimit);

    const activeEmis = loanEmis.filter((e) => e.is_active && e.remainingMonths > 0);
    const totalMonthlyEmi = Number(activeEmis.reduce((sum, e) => sum + e.emi_amount, 0).toFixed(2));
    const totalRemainingPrincipal = Number(
      activeEmis.reduce((sum, e) => sum + e.remainingPrincipal, 0).toFixed(2),
    );

    const activeGoals = savingsGoals.filter((g) => g.is_active);
    const totalSavingsCurrent = Number(
      activeGoals.reduce((sum, g) => sum + g.current_amount, 0).toFixed(2),
    );
    const totalSavingsTarget = Number(
      activeGoals.reduce((sum, g) => sum + g.target_amount, 0).toFixed(2),
    );
    const totalMonthlySavings = Number(
      activeGoals.reduce((sum, g) => sum + g.monthly_contribution, 0).toFixed(2),
    );

    const detectedAnnualizedCost = Number(
      subscriptions.reduce((sum, s) => sum + s.annualizedCost, 0).toFixed(2),
    );

    return res.json({
      subscriptions,
      creditCards,
      loanEmis,
      savingsGoals,
      summary: {
        totalCardBalance,
        totalCardLimit,
        overallUtilizationPct: overallCardUtil.utilizationPct,
        overallUtilizationStatus: overallCardUtil.status,
        totalMonthlyEmi,
        totalRemainingPrincipal,
        totalSavingsCurrent,
        totalSavingsTarget,
        totalMonthlySavings,
        detectedSubscriptionsCount: subscriptions.length,
        detectedAnnualizedCost,
      },
    });
  });

  // --- Subscriptions ---
  router.get('/subscriptions', async (req, res) => {
    const today = todayInTz(new Date(), timeZone);
    const subscriptions = await loadSubscriptionCandidates(pool, req.user.id, today);
    return res.json({ subscriptions });
  });

  router.post('/subscriptions/convert', async (req, res) => {
    const body = validate(recurringBillCreateSchema, req.body || {});
    const today = todayInTz(new Date(), timeZone);

    const { rows } = await pool.query(
      `INSERT INTO recurring_bills (user_id, title, amount, category, due_day)
       VALUES ($1, $2, $3::numeric, $4, $5)
       RETURNING id, title, amount::text AS amount, category, due_day, last_paid_on, is_active, created_at`,
      [req.user.id, body.title, body.amount.toFixed(2), body.category, body.due_day],
    );

    return res.status(201).json({ bill: formatConvertedBill(rows[0], today, timeZone) });
  });

  // --- Credit Cards ---
  router.get('/cards', async (req, res) => {
    const today = todayInTz(new Date(), timeZone);
    const { rows } = await pool.query(
      `SELECT ${CARD_COLS}
       FROM credit_cards
       WHERE user_id = $1
       ORDER BY is_active DESC, due_day ASC, created_at ASC`,
      [req.user.id],
    );
    return res.json({ creditCards: rows.map((r) => formatCard(r, today, timeZone)) });
  });

  router.post('/cards', async (req, res) => {
    const body = validate(creditCardCreateSchema, req.body || {});
    const today = todayInTz(new Date(), timeZone);

    const { rows } = await pool.query(
      `INSERT INTO credit_cards (
         user_id, name, last4, credit_limit, current_balance, due_day, statement_day, is_active
       )
       VALUES ($1, $2, $3, $4::numeric, $5::numeric, $6, $7, $8)
       RETURNING ${CARD_COLS}`,
      [
        req.user.id,
        body.name,
        body.last4 ?? null,
        body.credit_limit.toFixed(2),
        body.current_balance.toFixed(2),
        body.due_day,
        body.statement_day ?? null,
        body.is_active,
      ],
    );

    return res.status(201).json({ creditCard: formatCard(rows[0], today, timeZone) });
  });

  router.patch('/cards/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const body = validate(creditCardUpdateSchema, req.body || {});
    const today = todayInTz(new Date(), timeZone);

    const fields = [];
    const values = [];
    let idx = 1;

    if (body.name !== undefined) {
      fields.push(`name = $${idx++}`);
      values.push(body.name);
    }
    if (body.last4 !== undefined) {
      fields.push(`last4 = $${idx++}`);
      values.push(body.last4);
    }
    if (body.credit_limit !== undefined) {
      fields.push(`credit_limit = $${idx++}::numeric`);
      values.push(body.credit_limit.toFixed(2));
    }
    if (body.current_balance !== undefined) {
      fields.push(`current_balance = $${idx++}::numeric`);
      values.push(body.current_balance.toFixed(2));
    }
    if (body.due_day !== undefined) {
      fields.push(`due_day = $${idx++}`);
      values.push(body.due_day);
    }
    if (body.statement_day !== undefined) {
      fields.push(`statement_day = $${idx++}`);
      values.push(body.statement_day);
    }
    if (body.is_active !== undefined) {
      fields.push(`is_active = $${idx++}`);
      values.push(body.is_active);
    }

    values.push(id, req.user.id);
    const { rows } = await pool.query(
      `UPDATE credit_cards
       SET ${fields.join(', ')}
       WHERE id = $${idx++} AND user_id = $${idx}
       RETURNING ${CARD_COLS}`,
      values,
    );

    if (!rows[0]) {
      throw new AppError(404, 'Credit card not found');
    }

    return res.json({ creditCard: formatCard(rows[0], today, timeZone) });
  });

  router.delete('/cards/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const { rowCount } = await pool.query(
      'DELETE FROM credit_cards WHERE id = $1 AND user_id = $2',
      [id, req.user.id],
    );
    if (rowCount === 0) {
      throw new AppError(404, 'Credit card not found');
    }
    return res.status(204).end();
  });

  // --- Loan EMIs ---
  router.get('/emis', async (req, res) => {
    const today = todayInTz(new Date(), timeZone);
    const { rows } = await pool.query(
      `SELECT ${EMI_COLS}
       FROM loan_emis
       WHERE user_id = $1
       ORDER BY is_active DESC, due_day ASC, created_at ASC`,
      [req.user.id],
    );
    return res.json({ loanEmis: rows.map((r) => formatEmi(r, today, timeZone)) });
  });

  router.post('/emis', async (req, res) => {
    const body = validate(loanEmiCreateSchema, req.body || {});
    const today = todayInTz(new Date(), timeZone);

    const { rows } = await pool.query(
      `INSERT INTO loan_emis (
         user_id, title, principal, annual_rate_pct, tenure_months, paid_months, emi_amount, due_day, is_active
       )
       VALUES ($1, $2, $3::numeric, $4::numeric, $5, $6, $7::numeric, $8, $9)
       RETURNING ${EMI_COLS}`,
      [
        req.user.id,
        body.title,
        body.principal.toFixed(2),
        body.annual_rate_pct.toFixed(2),
        body.tenure_months,
        body.paid_months,
        body.emi_amount.toFixed(2),
        body.due_day,
        body.is_active,
      ],
    );

    return res.status(201).json({ loanEmi: formatEmi(rows[0], today, timeZone) });
  });

  router.patch('/emis/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const body = validate(loanEmiUpdateSchema, req.body || {});
    const today = todayInTz(new Date(), timeZone);

    const existingRes = await pool.query(
      'SELECT tenure_months, paid_months FROM loan_emis WHERE id = $1 AND user_id = $2',
      [id, req.user.id],
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new AppError(404, 'Loan EMI not found');
    }

    const nextTenure =
      body.tenure_months !== undefined ? body.tenure_months : Number(existing.tenure_months);
    const nextPaid =
      body.paid_months !== undefined ? body.paid_months : Number(existing.paid_months);
    if (nextPaid > nextTenure) {
      throw new AppError(400, 'Validation failed', {
        paid_months: 'Paid months cannot exceed tenure',
      });
    }

    const fields = [];
    const values = [];
    let idx = 1;

    if (body.title !== undefined) {
      fields.push(`title = $${idx++}`);
      values.push(body.title);
    }
    if (body.principal !== undefined) {
      fields.push(`principal = $${idx++}::numeric`);
      values.push(body.principal.toFixed(2));
    }
    if (body.annual_rate_pct !== undefined) {
      fields.push(`annual_rate_pct = $${idx++}::numeric`);
      values.push(body.annual_rate_pct.toFixed(2));
    }
    if (body.tenure_months !== undefined) {
      fields.push(`tenure_months = $${idx++}`);
      values.push(body.tenure_months);
    }
    if (body.paid_months !== undefined) {
      fields.push(`paid_months = $${idx++}`);
      values.push(body.paid_months);
    }
    if (body.emi_amount !== undefined) {
      fields.push(`emi_amount = $${idx++}::numeric`);
      values.push(body.emi_amount.toFixed(2));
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
      `UPDATE loan_emis
       SET ${fields.join(', ')}
       WHERE id = $${idx++} AND user_id = $${idx}
       RETURNING ${EMI_COLS}`,
      values,
    );

    if (!rows[0]) {
      throw new AppError(404, 'Loan EMI not found');
    }

    return res.json({ loanEmi: formatEmi(rows[0], today, timeZone) });
  });

  router.delete('/emis/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const { rowCount } = await pool.query('DELETE FROM loan_emis WHERE id = $1 AND user_id = $2', [
      id,
      req.user.id,
    ]);
    if (rowCount === 0) {
      throw new AppError(404, 'Loan EMI not found');
    }
    return res.status(204).end();
  });

  // --- Savings Goals ---
  router.get('/savings-goals', async (req, res) => {
    const today = todayInTz(new Date(), timeZone);
    const { rows } = await pool.query(
      `SELECT ${GOAL_COLS}
       FROM savings_goals
       WHERE user_id = $1
       ORDER BY is_active DESC, created_at ASC`,
      [req.user.id],
    );
    return res.json({ savingsGoals: rows.map((r) => formatSavingsGoal(r, today)) });
  });

  router.post('/savings-goals', async (req, res) => {
    const body = validate(savingsGoalCreateSchema, req.body || {});
    const today = todayInTz(new Date(), timeZone);

    const { rows } = await pool.query(
      `INSERT INTO savings_goals (
         user_id, title, target_amount, current_amount, target_date, monthly_contribution, is_active
       )
       VALUES ($1, $2, $3::numeric, $4::numeric, $5::date, $6::numeric, $7)
       RETURNING ${GOAL_COLS}`,
      [
        req.user.id,
        body.title,
        body.target_amount.toFixed(2),
        body.current_amount.toFixed(2),
        body.target_date ?? null,
        body.monthly_contribution.toFixed(2),
        body.is_active,
      ],
    );

    return res.status(201).json({ savingsGoal: formatSavingsGoal(rows[0], today) });
  });

  router.patch('/savings-goals/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const body = validate(savingsGoalUpdateSchema, req.body || {});
    const today = todayInTz(new Date(), timeZone);

    const fields = [];
    const values = [];
    let idx = 1;

    if (body.title !== undefined) {
      fields.push(`title = $${idx++}`);
      values.push(body.title);
    }
    if (body.target_amount !== undefined) {
      fields.push(`target_amount = $${idx++}::numeric`);
      values.push(body.target_amount.toFixed(2));
    }
    if (body.current_amount !== undefined) {
      fields.push(`current_amount = $${idx++}::numeric`);
      values.push(body.current_amount.toFixed(2));
    }
    if (body.target_date !== undefined) {
      fields.push(`target_date = $${idx++}::date`);
      values.push(body.target_date);
    }
    if (body.monthly_contribution !== undefined) {
      fields.push(`monthly_contribution = $${idx++}::numeric`);
      values.push(body.monthly_contribution.toFixed(2));
    }
    if (body.is_active !== undefined) {
      fields.push(`is_active = $${idx++}`);
      values.push(body.is_active);
    }

    values.push(id, req.user.id);
    const { rows } = await pool.query(
      `UPDATE savings_goals
       SET ${fields.join(', ')}
       WHERE id = $${idx++} AND user_id = $${idx}
       RETURNING ${GOAL_COLS}`,
      values,
    );

    if (!rows[0]) {
      throw new AppError(404, 'Savings goal not found');
    }

    return res.json({ savingsGoal: formatSavingsGoal(rows[0], today) });
  });

  router.delete('/savings-goals/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const { rowCount } = await pool.query(
      'DELETE FROM savings_goals WHERE id = $1 AND user_id = $2',
      [id, req.user.id],
    );
    if (rowCount === 0) {
      throw new AppError(404, 'Savings goal not found');
    }
    return res.status(204).end();
  });

  return router;
}
