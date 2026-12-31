import { Router } from 'express';
import {
  DEFAULT_TIMEZONE,
  addDaysToDateString,
  expenseAskSchema,
  expenseCreateSchema,
  expenseQuerySchema,
  expenseSummaryQuerySchema,
  isFutureDateInTz,
  isoWeekBoundsInTz,
  monthDateBounds,
  monthInTz,
  todayInTz,
  uuidSchema,
} from '@life-os/shared';
import { AppError, validate } from '../middleware/errors.js';
import { expenseSummaryCacheKey, getBudgetVersion } from '../services/cache.js';
import { getExpenseSummary } from '../services/expenseSummary.js';

const GEMINI_TIMEOUT_MS = 8000;

function escapeLikePattern(text) {
  return String(text).replace(/[\\%_]/g, '\\$&');
}

function getPreviousMonth(monthStr) {
  const [y, m] = monthStr.split('-').map(Number);
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, '0')}`;
}

function getNextMonth(monthStr) {
  const [y, m] = monthStr.split('-').map(Number);
  if (m === 12) return `${y + 1}-01`;
  return `${y}-${String(m + 1).padStart(2, '0')}`;
}

function formatInr(amount) {
  return Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

function getGeminiKey(config) {
  return String(config?.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
}

async function callGeminiFlashInsight({ apiKey, question, aggregatedContext }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const prompt = [
      'You are a concise personal finance assistant. Reply in at most 2 concise sentences using INR (₹).',
      'Use ONLY the aggregated numeric totals below; do not invent merchants or item names.',
      `Question: ${question}`,
      `Aggregated metrics: ${JSON.stringify(aggregatedContext)}`,
    ].join('\n');

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Gemini request failed (${response.status})`);
    }
    const data = await response.json();
    const text = String(data?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
    return text || null;
  } finally {
    clearTimeout(timer);
  }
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

async function resolveDeterministicSqlAsk({ pool, userId, question, month, summary, timeZone }) {
  const lower = question.toLowerCase();
  const { start, end } = monthDateBounds(month);

  const hashTagMatch = question.match(/#([A-Za-z0-9_-]{1,32})/);
  const wordTagMatch = question.match(/\btag\s+#?([A-Za-z0-9_-]{1,32})\b/i);
  const matchedTag = (hashTagMatch?.[1] || wordTagMatch?.[1] || '').toLowerCase();

  if (matchedTag) {
    const { rows } = await pool.query(
      `SELECT COALESCE(ROUND(SUM(CASE WHEN entry_type = 'expense' THEN amount ELSE 0 END), 2), 0)::text AS spent,
              COALESCE(ROUND(SUM(CASE WHEN entry_type = 'income' THEN amount ELSE 0 END), 2), 0)::text AS income,
              COUNT(*) FILTER (WHERE entry_type = 'expense')::int AS expense_count,
              COUNT(*) FILTER (WHERE entry_type = 'income')::int AS income_count
       FROM expenses
       WHERE user_id = $1
         AND spent_on >= $2::date
         AND spent_on <= $3::date
         AND $4 = ANY(tags)`,
      [userId, start, end, matchedTag],
    );
    const row = rows[0] || { spent: '0', income: '0', expense_count: 0, income_count: 0 };
    const tagSpent = Number(row.spent);
    const tagIncome = Number(row.income);
    const expenseCount = Number(row.expense_count);
    const incomeCount = Number(row.income_count);

    let answer;
    if (expenseCount === 0 && incomeCount === 0) {
      answer = `No transactions tagged #${matchedTag} were found in ${month}.`;
    } else if (expenseCount > 0 && incomeCount > 0) {
      answer = `You spent ₹${formatInr(tagSpent)} across ${expenseCount} expense(s) and received ₹${formatInr(tagIncome)} across ${incomeCount} income entry(s) tagged #${matchedTag} in ${month}.`;
    } else if (expenseCount > 0) {
      answer = `You spent ₹${formatInr(tagSpent)} across ${expenseCount} expense(s) tagged #${matchedTag} in ${month}.`;
    } else {
      answer = `You received ₹${formatInr(tagIncome)} across ${incomeCount} income entry(s) tagged #${matchedTag} in ${month}.`;
    }

    return {
      intent: 'tag',
      answer,
      intentMetrics: {
        tag: matchedTag,
        tagSpent,
        tagIncome,
        tagCount: expenseCount + incomeCount,
      },
    };
  }

  if (/\b(last\s+week|this\s+week|weekly)\b/i.test(lower)) {
    const isLastWeek = /\blast\s+week\b/i.test(lower);
    const today = todayInTz(new Date(), timeZone);
    const { weekStart, weekEnd } = isoWeekBoundsInTz(today, timeZone);
    const periodStart = isLastWeek ? addDaysToDateString(weekStart, -7) : weekStart;
    const periodEnd = isLastWeek ? addDaysToDateString(weekStart, -1) : weekEnd;
    const periodLabel = isLastWeek ? 'last week' : 'this week';

    const [weekTotalRes, weekCatRes] = await Promise.all([
      pool.query(
        `SELECT COALESCE(ROUND(SUM(amount), 2), 0)::text AS total,
                COUNT(*)::int AS count
         FROM expenses
         WHERE user_id = $1
           AND entry_type = 'expense'
           AND spent_on >= $2::date
           AND spent_on <= $3::date`,
        [userId, periodStart, periodEnd],
      ),
      pool.query(
        `SELECT category,
                COALESCE(ROUND(SUM(amount), 2), 0)::text AS total,
                COUNT(*)::int AS count
         FROM expenses
         WHERE user_id = $1
           AND entry_type = 'expense'
           AND spent_on >= $2::date
           AND spent_on <= $3::date
         GROUP BY category
         ORDER BY SUM(amount) DESC, category ASC
         LIMIT 3`,
        [userId, periodStart, periodEnd],
      ),
    ]);

    const weekTotal = Number(weekTotalRes.rows[0]?.total ?? 0);
    const weekCount = Number(weekTotalRes.rows[0]?.count ?? 0);
    const topCategories = weekCatRes.rows.map((r) => ({
      category: r.category,
      total: Number(r.total),
      count: Number(r.count),
    }));
    const topCat = topCategories[0];

    const answer =
      weekCount === 0
        ? `You recorded no expenses ${periodLabel} (${periodStart} to ${periodEnd}).`
        : `You spent ₹${formatInr(weekTotal)} across ${weekCount} expense(s) ${periodLabel} (${periodStart} to ${periodEnd})${topCat ? `, led by ${topCat.category} (₹${formatInr(topCat.total)})` : ''}.`;

    return {
      intent: isLastWeek ? 'last_week' : 'this_week',
      answer,
      intentMetrics: {
        weekStart: periodStart,
        weekEnd: periodEnd,
        periodSpent: weekTotal,
        periodCount: weekCount,
        periodTopCategories: topCategories,
      },
    };
  }

  if (/\b(compare|last\s+month|month\s+over\s+month)\b/i.test(lower)) {
    const prevMonth = getPreviousMonth(month);
    const { start: prevStart, end: prevEnd } = monthDateBounds(prevMonth);
    const { rows } = await pool.query(
      `SELECT COALESCE(ROUND(SUM(CASE WHEN entry_type = 'expense' THEN amount ELSE 0 END), 2), 0)::text AS spent,
              COALESCE(ROUND(SUM(CASE WHEN entry_type = 'income' THEN amount ELSE 0 END), 2), 0)::text AS income,
              COUNT(*) FILTER (WHERE entry_type = 'expense')::int AS count
       FROM expenses
       WHERE user_id = $1
         AND spent_on >= $2::date
         AND spent_on <= $3::date`,
      [userId, prevStart, prevEnd],
    );
    const prevSpent = Number(rows[0]?.spent ?? 0);
    const prevIncome = Number(rows[0]?.income ?? 0);
    const diff = Number((summary.total - prevSpent).toFixed(2));
    const pctChange =
      prevSpent > 0 ? Number((((summary.total - prevSpent) / prevSpent) * 100).toFixed(1)) : null;

    let answer;
    if (diff > 0) {
      answer = `You spent ₹${formatInr(summary.total)} in ${month} compared to ₹${formatInr(prevSpent)} in ${prevMonth} (up ₹${formatInr(diff)}${pctChange !== null ? `, +${pctChange}%` : ''}).`;
    } else if (diff < 0) {
      answer = `You spent ₹${formatInr(summary.total)} in ${month} compared to ₹${formatInr(prevSpent)} in ${prevMonth} (down ₹${formatInr(Math.abs(diff))}${pctChange !== null ? `, ${pctChange}%` : ''}).`;
    } else {
      answer = `Your spending in ${month} (₹${formatInr(summary.total)}) matches ${prevMonth} (₹${formatInr(prevSpent)}).`;
    }

    return {
      intent: 'compare',
      answer,
      intentMetrics: {
        previousMonth: prevMonth,
        previousSpent: prevSpent,
        previousIncome: prevIncome,
        spendingDelta: diff,
        spendingDeltaPct: pctChange,
      },
    };
  }

  if (/\b(top\s+categor\w*|most\s+spent|spent\s+(?:the\s+)?most)\b/i.test(lower)) {
    const top = summary.byCategory[0] || null;
    const answer = top
      ? `Your top spending category in ${month} is ${top.category} at ₹${formatInr(top.total)} (${top.count} expense(s)) out of ₹${formatInr(summary.total)} total.`
      : `No expenses have been logged in ${month} yet.`;

    return {
      intent: 'top_category',
      answer,
      intentMetrics: {
        topCategory: top,
      },
    };
  }

  if (/\b(income|cashflow|cash\s+flow|net)\b/i.test(lower)) {
    const netSign = summary.netCashflow < 0 ? '-' : '';
    const answer = `In ${month}, your income is ₹${formatInr(summary.incomeTotal)} and expenses are ₹${formatInr(summary.total)}, leaving a net cashflow of ${netSign}₹${formatInr(Math.abs(summary.netCashflow))}.`;

    return {
      intent: 'cashflow',
      answer,
      intentMetrics: {},
    };
  }

  const netSign = summary.netCashflow < 0 ? '-' : '';
  const answer = `In ${month}, you spent ₹${formatInr(summary.total)} with ₹${formatInr(summary.incomeTotal)} income (net ${netSign}₹${formatInr(Math.abs(summary.netCashflow))}). Daily safe-to-spend is ₹${formatInr(summary.pace.dailySafeToSpend)}.`;

  return {
    intent: 'monthly_summary',
    answer,
    intentMetrics: {},
  };
}

export function createExpensesRouter({ pool, config, cache, requireAuth }) {
  const router = Router();
  const timeZone = config?.timeZone || DEFAULT_TIMEZONE;
  router.use(requireAuth);

  router.get('/summary', async (req, res) => {
    const query = validate(expenseSummaryQuerySchema, req.query);
    const month = query.month || monthInTz(new Date(), timeZone);
    const budgetVer = await getBudgetVersion(cache, req.user.id);
    const key = expenseSummaryCacheKey(req.user.id, month, budgetVer);

    const cached = await cache.getJson(key);
    if (cached) {
      return res.json(cached);
    }

    const summary = await getExpenseSummary(pool, req.user.id, month, timeZone);
    await cache.setJson(key, summary, 60);
    return res.json(summary);
  });

  router.post('/ask', async (req, res) => {
    const body = validate(expenseAskSchema, req.body);
    const month = body.month || monthInTz(new Date(), timeZone);
    const summary = await getExpenseSummary(pool, req.user.id, month, timeZone);

    const {
      intent,
      answer: sqlAnswer,
      intentMetrics,
    } = await resolveDeterministicSqlAsk({
      pool,
      userId: req.user.id,
      question: body.question,
      month,
      summary,
      timeZone,
    });

    const metrics = {
      month,
      total: summary.total,
      incomeTotal: summary.incomeTotal,
      netCashflow: summary.netCashflow,
      byCategory: summary.byCategory,
      byTag: summary.byTag,
      byPaymentMethod: summary.byPaymentMethod,
      weeklySpent: summary.weeklySpent,
      weeklyCap: summary.weeklyCap,
      rolloverCarryIn: summary.rolloverCarryIn,
      pace: summary.pace,
      ...intentMetrics,
    };

    const apiKey = body.useAi === true ? getGeminiKey(config) : '';
    if (body.useAi === true && apiKey) {
      const aggregatedContext = {
        month,
        intent,
        total: summary.total,
        incomeTotal: summary.incomeTotal,
        netCashflow: summary.netCashflow,
        byCategory: summary.byCategory,
        byTag: summary.byTag,
        byPaymentMethod: summary.byPaymentMethod,
        ...intentMetrics,
      };
      try {
        const aiAnswer = await callGeminiFlashInsight({
          apiKey,
          question: body.question,
          aggregatedContext,
        });
        if (aiAnswer) {
          return res.json({ mode: 'ai', intent, answer: aiAnswer, metrics });
        }
      } catch {
        // Fall back gracefully to deterministic SQL answer when AI call fails
      }
    }

    return res.json({ mode: 'sql', intent, answer: sqlAnswer, metrics });
  });

  router.get('/', async (req, res) => {
    const query = validate(expenseQuerySchema, req.query);
    const month = query.month || monthInTz(new Date(), timeZone);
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

    if (query.tag) {
      conditions.push(`$${idx++} = ANY(tags)`);
      values.push(query.tag);
    }

    if (query.payment_method) {
      conditions.push(`payment_method = $${idx++}`);
      values.push(query.payment_method);
    }

    if (query.entry_type) {
      conditions.push(`entry_type = $${idx++}`);
      values.push(query.entry_type);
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

    if (isFutureDateInTz(body.spent_on, new Date(), timeZone)) {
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
    const nextMonth = getNextMonth(month);
    const currentMonth = monthInTz(new Date(), timeZone);
    const budgetVer = await getBudgetVersion(cache, req.user.id);
    await cache.del(
      expenseSummaryCacheKey(req.user.id, month, budgetVer),
      expenseSummaryCacheKey(req.user.id, nextMonth, budgetVer),
      expenseSummaryCacheKey(req.user.id, currentMonth, budgetVer),
    );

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
    const nextMonth = getNextMonth(month);
    const currentMonth = monthInTz(new Date(), timeZone);
    const budgetVer = await getBudgetVersion(cache, req.user.id);
    await cache.del(
      expenseSummaryCacheKey(req.user.id, month, budgetVer),
      expenseSummaryCacheKey(req.user.id, nextMonth, budgetVer),
      expenseSummaryCacheKey(req.user.id, currentMonth, budgetVer),
    );
    return res.status(204).end();
  });

  return router;
}
