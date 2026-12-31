import { Router } from 'express';
import {
  DEFAULT_TIMEZONE,
  EXPENSE_CATEGORIES,
  EXPENSE_ENTRY_TYPES,
  PAYMENT_METHODS,
  computeUtrDedupeKey,
  inferExpenseCategory,
  isFutureDateInTz,
  isValidDateString,
  moneyScanSchema,
  moneyScanStatementSchema,
  todayInTz,
} from '@life-os/shared';
import { AppError, validate } from '../middleware/errors.js';

const GEMINI_TIMEOUT_MS = 8000;
const MANUAL_SCAN_MESSAGE =
  'Automatic receipt scanning is unavailable right now. Enter the transaction details manually.';

function getGeminiKey(config) {
  return String(config?.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
}

async function callGeminiWithTimeout({ apiKey, body }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Upstream request failed (${response.status})`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

function sanitizeAmount(raw) {
  const num = Number(String(raw ?? '').replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(num) || num <= 0 || num > 99999999.99) {
    return null;
  }
  return Number(num.toFixed(2));
}

function sanitizeTags(rawTags) {
  if (!Array.isArray(rawTags)) return [];
  const seen = new Set();
  const tags = [];
  for (const raw of rawTags) {
    const cleaned = String(raw || '')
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

function normalizeStatementPaymentMethod(rawMethod) {
  const token = String(rawMethod || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_');
  if (PAYMENT_METHODS.includes(token)) return token;
  if (token === 'debit_card' || token === 'credit_card') return 'card';
  if (token === 'neft' || token === 'imps' || token === 'rtgs') return 'bank_transfer';
  return 'bank_transfer';
}

function sanitizeStatementTransactions(rawList, today, timeZone) {
  if (!Array.isArray(rawList)) return [];
  const result = [];
  for (const item of rawList.slice(0, 200)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const amount = sanitizeAmount(item.amount);
    if (amount === null) continue;

    const merchant = item.merchant ? String(item.merchant).trim().slice(0, 120) || null : null;
    const title =
      String(item.title || merchant || 'Statement Transaction')
        .trim()
        .slice(0, 160) || 'Statement Transaction';
    const tags = sanitizeTags(item.tags);

    const rawCategory = String(item.category || '').trim();
    const matchedCategory = EXPENSE_CATEGORIES.find(
      (c) => c.toLowerCase() === rawCategory.toLowerCase(),
    );
    const category = matchedCategory || inferExpenseCategory(`${title} ${merchant || ''}`, tags);

    const rawEntryType = String(item.entry_type || '')
      .trim()
      .toLowerCase();
    const entry_type = EXPENSE_ENTRY_TYPES.includes(rawEntryType) ? rawEntryType : 'expense';
    const payment_method = normalizeStatementPaymentMethod(item.payment_method);

    const rawDate = String(item.spent_on || '').trim();
    const spent_on =
      isValidDateString(rawDate) && !isFutureDateInTz(rawDate, new Date(), timeZone)
        ? rawDate
        : today;

    const rawRef = item.ref || item.utr || item.reference;
    const ref = rawRef ? String(rawRef).trim().slice(0, 64) || null : null;

    result.push({
      title,
      merchant,
      amount,
      category,
      entry_type,
      payment_method,
      spent_on,
      ref,
    });
  }
  return result;
}

export function createMoneyRouter({ config, requireAuth }) {
  const router = Router();
  const timeZone = config?.timeZone || DEFAULT_TIMEZONE;
  router.use(requireAuth);

  router.post('/scan', async (req, res) => {
    const body = validate(moneyScanSchema, req.body);
    const apiKey = getGeminiKey(config);

    if (!apiKey) {
      return res.json({
        mode: 'manual',
        message: MANUAL_SCAN_MESSAGE,
        parsed: null,
      });
    }

    const match = body.imageDataUrl.match(
      /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/,
    );
    if (!match) {
      throw new AppError(400, 'Use a compressed JPEG, PNG, or WebP base64 image data URL');
    }

    const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
    const base64Data = match[2];
    const today = todayInTz(new Date(), timeZone);

    try {
      const prompt = [
        'Extract transaction details from this receipt, bill, or UPI payment screenshot.',
        `Today in user timezone is ${today}.`,
        `Allowed category values: ${EXPENSE_CATEGORIES.join(', ')}.`,
        `Allowed entry_type values: ${EXPENSE_ENTRY_TYPES.join(', ')}.`,
        `Allowed payment_method values: ${PAYMENT_METHODS.join(', ')}.`,
        body.hint ? `User hint: ${body.hint}` : '',
        'Return ONLY JSON matching: { "title": string, "merchant": string | null, "amount": number | null, "category": string, "entry_type": "expense" | "income", "payment_method": string, "spent_on": "YYYY-MM-DD" | null, "utr": string | null, "tags": string[] }',
      ]
        .filter(Boolean)
        .join('\n');

      const data = await callGeminiWithTimeout({
        apiKey,
        body: {
          contents: [
            {
              role: 'user',
              parts: [{ text: prompt }, { inlineData: { mimeType, data: base64Data } }],
            },
          ],
          generationConfig: { responseMimeType: 'application/json' },
        },
      });

      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const rawParsed = JSON.parse(rawText);

      const merchant = rawParsed?.merchant
        ? String(rawParsed.merchant).trim().slice(0, 120) || null
        : null;
      const title =
        String(rawParsed?.title || merchant || 'Scanned Receipt')
          .trim()
          .slice(0, 160) || 'Scanned Receipt';
      const amount = sanitizeAmount(rawParsed?.amount);
      const tags = sanitizeTags(rawParsed?.tags);

      const rawCategory = String(rawParsed?.category || '').trim();
      const category = EXPENSE_CATEGORIES.includes(rawCategory)
        ? rawCategory
        : inferExpenseCategory(`${title} ${merchant || ''}`, tags);

      const rawEntryType = String(rawParsed?.entry_type || '')
        .trim()
        .toLowerCase();
      const entry_type = EXPENSE_ENTRY_TYPES.includes(rawEntryType) ? rawEntryType : 'expense';

      const rawPaymentMethod = String(rawParsed?.payment_method || '')
        .trim()
        .toLowerCase();
      const payment_method = PAYMENT_METHODS.includes(rawPaymentMethod) ? rawPaymentMethod : 'upi';

      const rawDate = String(rawParsed?.spent_on || '').trim();
      const spent_on =
        isValidDateString(rawDate) && !isFutureDateInTz(rawDate, new Date(), timeZone)
          ? rawDate
          : today;

      const utr = rawParsed?.utr ? String(rawParsed.utr).trim().slice(0, 64) : null;
      const dedupe_hash = utr ? computeUtrDedupeKey(utr) : null;

      return res.json({
        mode: 'ai',
        parsed: {
          title,
          merchant,
          amount,
          category,
          entry_type,
          payment_method,
          tags,
          spent_on,
          source: 'ocr',
          dedupe_hash,
        },
      });
    } catch {
      return res.json({
        mode: 'manual',
        message: MANUAL_SCAN_MESSAGE,
        parsed: null,
      });
    }
  });

  router.post('/scan-statement', async (req, res) => {
    const body = validate(moneyScanStatementSchema, req.body);
    const apiKey = getGeminiKey(config);

    if (!apiKey) {
      return res.json({
        mode: 'manual',
        message: MANUAL_SCAN_MESSAGE,
        transactions: [],
      });
    }

    const match = body.imageDataUrl.match(
      /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/,
    );
    if (!match) {
      throw new AppError(400, 'Use a compressed JPEG, PNG, or WebP base64 image data URL');
    }

    const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
    const base64Data = match[2];
    const today = todayInTz(new Date(), timeZone);

    try {
      const prompt = [
        'Extract all individual bank or card statement transactions visible on this page image.',
        `Today in user timezone is ${today}.`,
        `Allowed category values: ${EXPENSE_CATEGORIES.join(', ')}.`,
        `Allowed entry_type values: ${EXPENSE_ENTRY_TYPES.join(', ')}.`,
        `Allowed payment_method values: ${PAYMENT_METHODS.join(', ')}.`,
        body.hint ? `User hint: ${body.hint}` : '',
        'Return ONLY JSON matching: { "transactions": [{ "title": string, "merchant": string | null, "amount": number, "category": string, "entry_type": "expense" | "income", "payment_method": string, "spent_on": "YYYY-MM-DD", "ref": string | null }] }',
      ]
        .filter(Boolean)
        .join('\n');

      const data = await callGeminiWithTimeout({
        apiKey,
        body: {
          contents: [
            {
              role: 'user',
              parts: [{ text: prompt }, { inlineData: { mimeType, data: base64Data } }],
            },
          ],
          generationConfig: { responseMimeType: 'application/json' },
        },
      });

      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const rawParsed = JSON.parse(rawText);
      const transactions = sanitizeStatementTransactions(rawParsed?.transactions, today, timeZone);

      return res.json({
        mode: 'ai',
        transactions,
      });
    } catch {
      return res.json({
        mode: 'manual',
        message: MANUAL_SCAN_MESSAGE,
        transactions: [],
      });
    }
  });

  return router;
}
