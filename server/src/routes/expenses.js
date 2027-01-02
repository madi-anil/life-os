import crypto from 'node:crypto';
import { Router } from 'express';
import {
  DEFAULT_TIMEZONE,
  EXPENSE_CATEGORIES,
  EXPENSE_ENTRY_TYPES,
  PAYMENT_METHODS,
  addDaysToDateString,
  amountSchema,
  expenseAskSchema,
  expenseCreateSchema,
  expenseImportRequestSchema,
  expenseQuerySchema,
  expenseSummaryQuerySchema,
  inferExpenseCategory,
  isFutureDateInTz,
  isValidDateString,
  isoWeekBoundsInTz,
  monthDateBounds,
  monthInTz,
  todayInTz,
  uuidSchema,
} from '@life-os/shared';
import { withTransaction } from '../db.js';
import { AppError, validate } from '../middleware/errors.js';
import { bumpBudgetVersion, expenseSummaryCacheKey, getBudgetVersion } from '../services/cache.js';
import { getExpenseSummary } from '../services/expenseSummary.js';
import { generateTextWithProvider, resolveUserAiRuntime } from '../services/aiProvider.js';
import { getGeminiApiKey, runHeliumInteraction } from '../services/geminiClient.js';

const GEMINI_TIMEOUT_MS = 20000;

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

async function callGeminiFlashInsight({ config, question, aggregatedContext }) {
  const prompt = [
    'You are a concise personal finance assistant. Reply in at most 2 concise sentences using INR (₹).',
    'Use ONLY the aggregated numeric totals below; do not invent merchants or item names.',
    `Question: ${question}`,
    `Aggregated metrics: ${JSON.stringify(aggregatedContext)}`,
  ].join('\n');

  const text = await runHeliumInteraction({
    config,
    input: prompt,
    timeoutMs: GEMINI_TIMEOUT_MS,
  });
  return text || null;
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

function normalizeImportPaymentMethod(rawMethod) {
  const token = String(rawMethod || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_');
  if (PAYMENT_METHODS.includes(token)) return token;
  if (token === 'debit_card' || token === 'credit_card') return 'card';
  if (token === 'neft' || token === 'imps' || token === 'rtgs') return 'bank_transfer';
  return 'bank_transfer';
}

function normalizeImportTags(rawTags) {
  if (!Array.isArray(rawTags)) return [];
  const seen = new Set();
  const tags = [];
  for (const item of rawTags) {
    const cleaned = String(item || '')
      .trim()
      .replace(/^#+/, '')
      .toLowerCase()
      .slice(0, 32);
    if (cleaned && !seen.has(cleaned) && tags.length < 10) {
      seen.add(cleaned);
      tags.push(cleaned);
    }
  }
  return tags;
}

function normalizeImportCategory(rawCategory, title, merchant, tags) {
  const candidate = typeof rawCategory === 'string' ? rawCategory.trim() : '';
  if (candidate) {
    const matched = EXPENSE_CATEGORIES.find((c) => c.toLowerCase() === candidate.toLowerCase());
    if (matched) return matched;
  }
  return inferExpenseCategory(`${title} ${merchant || ''}`, tags);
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

    if (body.useAi === true) {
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
        const runtime = await resolveUserAiRuntime(pool, config, req.user.id);
        if (runtime.activeProvider) {
          const prompt = [
            'You are a concise personal finance assistant. Reply in at most 2 concise sentences using INR (₹).',
            'Use ONLY the aggregated numeric totals below; do not invent merchants or item names.',
            `Question: ${body.question}`,
            `Aggregated metrics: ${JSON.stringify(aggregatedContext)}`,
          ].join('\n');
          const out = await generateTextWithProvider({
            providerConfig: runtime.activeProvider,
            prompt,
            timeoutMs: GEMINI_TIMEOUT_MS,
          });
          if (out.text) {
            return res.json({
              mode: 'ai',
              intent,
              answer: out.text,
              metrics,
              providerMeta: { provider: out.provider, last4: out.last4, model: out.model },
            });
          }
        } else if (getGeminiApiKey(config)) {
          const aiAnswer = await callGeminiFlashInsight({
            config,
            question: body.question,
            aggregatedContext,
          });
          if (aiAnswer) {
            return res.json({ mode: 'ai', intent, answer: aiAnswer, metrics });
          }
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

  router.post('/import', async (req, res) => {
    const body = validate(expenseImportRequestSchema, req.body);
    const now = new Date();

    const invalidRows = [];
    const duplicateRows = [];
    const validCandidates = [];
    const occurrenceCounts = new Map();
    const batchSeenHashes = new Set();

    for (let index = 0; index < body.transactions.length; index += 1) {
      const raw = body.transactions[index];
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        invalidRows.push({
          index,
          reason: 'Transaction must be an object',
          title: null,
        });
        continue;
      }

      const rawMerchant =
        raw.merchant === null || raw.merchant === undefined ? '' : String(raw.merchant).trim();
      const merchant = rawMerchant ? rawMerchant.slice(0, 120) : null;
      const rawTitle =
        raw.title === null || raw.title === undefined ? '' : String(raw.title).trim();
      const title = (rawTitle || rawMerchant || '').slice(0, 160);
      const previewTitle = title || null;

      if (!title) {
        invalidRows.push({
          index,
          reason: 'Title is required',
          title: null,
        });
        continue;
      }

      const amountRes = amountSchema.safeParse(raw.amount);
      if (!amountRes.success) {
        invalidRows.push({
          index,
          reason: amountRes.error?.issues?.[0]?.message || 'Invalid amount',
          title: previewTitle,
        });
        continue;
      }
      const amount = amountRes.data;

      const spentOn = typeof raw.spent_on === 'string' ? raw.spent_on.trim() : '';
      if (!isValidDateString(spentOn)) {
        invalidRows.push({
          index,
          reason: 'Invalid spent_on date (use YYYY-MM-DD)',
          title: previewTitle,
        });
        continue;
      }
      if (isFutureDateInTz(spentOn, now, timeZone)) {
        invalidRows.push({
          index,
          reason: 'spent_on cannot be in the future',
          title: previewTitle,
        });
        continue;
      }

      const rawEntryType =
        typeof raw.entry_type === 'string' ? raw.entry_type.trim().toLowerCase() : '';
      const entry_type = EXPENSE_ENTRY_TYPES.includes(rawEntryType) ? rawEntryType : 'expense';
      const payment_method = normalizeImportPaymentMethod(raw.payment_method);
      const tags = normalizeImportTags(raw.tags);
      const category = normalizeImportCategory(raw.category, title, merchant, tags);

      const paise = Math.round(amount * 100);
      const normalizedMerchant = String(merchant || title)
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ');
      const rawRef = String(raw.ref || raw.utr || raw.reference || '').trim();

      let refPart;
      if (rawRef) {
        refPart = `ref:${rawRef.toLowerCase()}`;
      } else {
        const occKey = `${spentOn}|${paise}|${normalizedMerchant}|${entry_type}`;
        const count = (occurrenceCounts.get(occKey) || 0) + 1;
        occurrenceCounts.set(occKey, count);
        refPart = `seq:${count}`;
      }

      const dedupe_hash = crypto
        .createHash('sha256')
        .update(`${req.user.id}|${spentOn}|${paise}|${normalizedMerchant}|${refPart}`)
        .digest('hex');

      const normalizedRow = {
        index,
        title,
        amount,
        category,
        spent_on: spentOn,
        entry_type,
        merchant,
        payment_method,
        tags,
        source: 'import',
        dedupe_hash,
        ...(rawRef ? { ref: rawRef.slice(0, 64) } : {}),
      };

      if (batchSeenHashes.has(dedupe_hash)) {
        duplicateRows.push({ ...normalizedRow, reason: 'Duplicate within batch' });
        continue;
      }
      batchSeenHashes.add(dedupe_hash);
      validCandidates.push(normalizedRow);
    }

    const existingSet = new Set();
    if (validCandidates.length > 0) {
      const candidateHashes = validCandidates.map((r) => r.dedupe_hash);
      const existingRes = await pool.query(
        `SELECT dedupe_hash
         FROM expenses
         WHERE user_id = $1
           AND dedupe_hash = ANY($2::text[])`,
        [req.user.id, candidateHashes],
      );
      for (const row of existingRes.rows) {
        existingSet.add(row.dedupe_hash);
      }
    }

    const newRows = [];
    for (const row of validCandidates) {
      if (existingSet.has(row.dedupe_hash)) {
        duplicateRows.push({ ...row, reason: 'Already imported' });
      } else {
        newRows.push(row);
      }
    }

    if (body.dryRun) {
      return res.json({
        dryRun: true,
        totalRows: body.transactions.length,
        newCount: newRows.length,
        duplicateCount: duplicateRows.length,
        invalidCount: invalidRows.length,
        insertedCount: 0,
        skippedDuplicateCount: duplicateRows.length,
        newRows,
        duplicateRows,
        invalidRows,
        inserted: [],
      });
    }

    const inserted = [];
    const skippedByDb = [];

    if (newRows.length > 0) {
      await withTransaction(pool, async (client) => {
        for (const row of newRows) {
          const { rows: insRows } = await client.query(
            `INSERT INTO expenses (
               user_id, title, amount, category, spent_on,
               entry_type, merchant, payment_method, tags, source, dedupe_hash
             )
             VALUES ($1, $2, $3::numeric, $4, $5::date, $6, $7, $8, $9::text[], $10, $11)
             ON CONFLICT (user_id, dedupe_hash) WHERE dedupe_hash IS NOT NULL DO NOTHING
             RETURNING ${EXPENSE_COLS}`,
            [
              req.user.id,
              row.title,
              row.amount.toFixed(2),
              row.category,
              row.spent_on,
              row.entry_type,
              row.merchant,
              row.payment_method,
              row.tags,
              'import',
              row.dedupe_hash,
            ],
          );
          if (insRows[0]) {
            inserted.push(formatExpense(insRows[0]));
          } else {
            skippedByDb.push({ ...row, reason: 'Already imported' });
          }
        }
      });
    }

    if (inserted.length > 0) {
      const prevBudgetVer = await getBudgetVersion(cache, req.user.id);
      await bumpBudgetVersion(cache, req.user.id);
      const touchedMonths = new Set([monthInTz(now, timeZone)]);
      for (const exp of inserted) {
        const m = exp.spent_on.slice(0, 7);
        touchedMonths.add(m);
        touchedMonths.add(getNextMonth(m));
      }
      const keysToDelete = [];
      for (const m of touchedMonths) {
        keysToDelete.push(expenseSummaryCacheKey(req.user.id, m, prevBudgetVer));
      }
      if (keysToDelete.length > 0) {
        await cache.del(...keysToDelete);
      }
    }

    const allDuplicates =
      skippedByDb.length > 0 ? [...duplicateRows, ...skippedByDb] : duplicateRows;

    return res.status(inserted.length > 0 ? 201 : 200).json({
      dryRun: false,
      totalRows: body.transactions.length,
      newCount: newRows.length,
      duplicateCount: duplicateRows.length,
      invalidCount: invalidRows.length,
      insertedCount: inserted.length,
      skippedDuplicateCount: duplicateRows.length + skippedByDb.length,
      newRows,
      duplicateRows: allDuplicates,
      invalidRows,
      inserted,
    });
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
