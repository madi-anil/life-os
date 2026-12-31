import { EXPENSE_CATEGORIES, PAYMENT_METHODS, inferExpenseCategory } from '@life-os/shared';

export const STATEMENT_DRAFT_STORAGE_KEY = 'lifeos_statement_draft_v1';

const MAX_AMOUNT = 99999999.99;

const MONTHS = Object.freeze({
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
});

const SUMMARY_ROW_RE =
  /^(?:opening\s+balance|closing\s+balance|brought\s+forward|carried\s+forward|balance\s+b\/f|balance\s+c\/f|b\/f|c\/f|total|grand\s+total|statement\s+summary)\b|\b(?:opening\s+balance|closing\s+balance)\b/i;

function pad2(n) {
  return String(n).padStart(2, '0');
}

function buildIsoDate(year, month, day) {
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;
  if (y < 1970 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return null;
  }
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

function expandTwoDigitYear(yy) {
  const n = Number(yy);
  if (!Number.isInteger(n) || n < 0 || n > 99) return null;
  return n <= 79 ? 2000 + n : 1900 + n;
}

/**
 * Safely persists a lightweight statement import preview draft in localStorage.
 */
export function saveStatementDraft(draft) {
  if (typeof localStorage === 'undefined' || !draft || typeof draft !== 'object') return false;
  try {
    const compactTransactions = Array.isArray(draft.transactions)
      ? draft.transactions.slice(0, 1000)
      : [];
    const payload = {
      fileName: typeof draft.fileName === 'string' ? draft.fileName.slice(0, 160) : '',
      source: typeof draft.source === 'string' ? draft.source : 'csv',
      savedAt: draft.savedAt || new Date().toISOString(),
      transactions: compactTransactions,
    };
    localStorage.setItem(STATEMENT_DRAFT_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

/**
 * Loads a saved statement import draft from localStorage, or null if absent/invalid.
 */
export function loadStatementDraft() {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STATEMENT_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.transactions)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Clears any saved statement import draft from localStorage.
 */
export function clearStatementDraft() {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(STATEMENT_DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage access errors (private browsing / restricted storage).
  }
}

/**
 * Normalizes common Indian bank statement and OFX date formats into YYYY-MM-DD.
 * Supports:
 * - YYYY-MM-DD (and ISO timestamps starting with YYYY-MM-DD)
 * - DD/MM/YYYY, DD-MM-YYYY
 * - DD/MM/YY, DD-MM-YY
 * - DD MMM YYYY, DD-MMM-YYYY, DD MMM YY, DD-MMM-YY
 * - YYYYMMDD (and OFX DTPOSTED YYYYMMDDHHMMSS[...])
 */
export function normalizeStatementDate(raw) {
  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return null;
    return buildIsoDate(raw.getUTCFullYear(), raw.getUTCMonth() + 1, raw.getUTCDate());
  }
  if (raw === null || raw === undefined) return null;
  const str = String(raw)
    .trim()
    .replace(/^['"]+|['"]+$/g, '');
  if (!str) return null;

  // YYYY-MM-DD or YYYY/MM/DD (optionally followed by time)
  const isoMatch = str.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    return buildIsoDate(isoMatch[1], isoMatch[2], isoMatch[3]);
  }

  // OFX YYYYMMDD or YYYYMMDDHHMMSS[...]
  const ofxMatch = str.match(/^(\d{4})(\d{2})(\d{2})(?:$|\d{4,6}|\[.*|\s.*)/);
  if (ofxMatch) {
    return buildIsoDate(ofxMatch[1], ofxMatch[2], ofxMatch[3]);
  }

  // DD/MM/YYYY or DD-MM-YYYY (with optional trailing HH:MM:SS)
  const dmy4Match = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:\s.*)?$/);
  if (dmy4Match) {
    return buildIsoDate(dmy4Match[3], dmy4Match[2], dmy4Match[1]);
  }

  // DD/MM/YY or DD-MM-YY
  const dmy2Match = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2})(?:\s.*)?$/);
  if (dmy2Match) {
    const fullYear = expandTwoDigitYear(dmy2Match[3]);
    return fullYear ? buildIsoDate(fullYear, dmy2Match[2], dmy2Match[1]) : null;
  }

  // DD MMM YYYY / DD-MMM-YYYY / DD MMM YY / DD-MMM-YY
  const dMonYMatch = str.match(/^(\d{1,2})[\s/-]+([A-Za-z]{3,9})[\s/,-]+(\d{2}|\d{4})(?:\s.*)?$/);
  if (dMonYMatch) {
    const month = MONTHS[dMonYMatch[2].toLowerCase()];
    if (!month) return null;
    const year =
      dMonYMatch[3].length === 2 ? expandTwoDigitYear(dMonYMatch[3]) : Number(dMonYMatch[3]);
    return year ? buildIsoDate(year, month, dMonYMatch[1]) : null;
  }

  return null;
}

function normalizeHeaderToken(cell) {
  return String(cell ?? '')
    .replace(/\uFEFF/g, '')
    .trim()
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[._/-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const DATE_HEADER_EXACT = new Set([
  'date',
  'txn date',
  'transaction date',
  'txndate',
  'tran date',
  'trxn date',
  'posting date',
  'post date',
  'value date',
  'value dt',
  'val date',
  'spent on',
]);

const DESC_HEADER_EXACT = new Set([
  'narration',
  'description',
  'particulars',
  'remarks',
  'transaction remarks',
  'tran particulars',
  'transaction particulars',
  'transaction details',
  'details',
  'memo',
  'title',
]);

const DEBIT_HEADER_EXACT = new Set([
  'debit',
  'debits',
  'withdrawal',
  'withdrawals',
  'withdrawal amt',
  'withdrawal amount',
  'debit amt',
  'debit amount',
  'dr',
  'dr amt',
  'outflow',
]);

const CREDIT_HEADER_EXACT = new Set([
  'credit',
  'credits',
  'deposit',
  'deposits',
  'deposit amt',
  'deposit amount',
  'credit amt',
  'credit amount',
  'cr',
  'cr amt',
  'inflow',
]);

const AMOUNT_HEADER_EXACT = new Set([
  'amount',
  'txn amount',
  'transaction amount',
  'transaction amt',
  'txn amt',
  'amt',
  'inr',
]);

const TYPE_HEADER_EXACT = new Set([
  'dr cr',
  'cr dr',
  'type',
  'txn type',
  'transaction type',
  'd c',
  'c d',
  'indicator',
  'debit credit',
]);

const REF_HEADER_EXACT = new Set([
  'chq ref no',
  'chq no',
  'cheque no',
  'chqno',
  'ref no',
  'ref no cheque no',
  'reference no',
  'reference',
  'ref',
  'utr',
  'utr no',
  'tran id',
  'txn id',
  'transaction id',
]);

const BALANCE_HEADER_EXACT = new Set([
  'balance',
  'closing balance',
  'available balance',
  'running balance',
  'bal',
]);

function classifyHeaderCell(cell) {
  const token = normalizeHeaderToken(cell);
  if (!token) return null;
  if (BALANCE_HEADER_EXACT.has(token) || /\bbalance\b/.test(token)) return 'balance';
  if (DATE_HEADER_EXACT.has(token)) {
    return token.startsWith('value') || token.startsWith('val ') ? 'value_date' : 'date';
  }
  if (DESC_HEADER_EXACT.has(token)) return 'description';
  if (DEBIT_HEADER_EXACT.has(token)) return 'debit';
  if (CREDIT_HEADER_EXACT.has(token)) return 'credit';
  if (AMOUNT_HEADER_EXACT.has(token)) return 'amount';
  if (TYPE_HEADER_EXACT.has(token)) return 'type';
  if (REF_HEADER_EXACT.has(token)) return 'ref';

  // Fallback partial matching for slightly varied bank headers
  if (/\b(?:txn|tran|transaction|posting)\s*date\b/.test(token) || token === 'dt') return 'date';
  if (/\b(?:value)\s*(?:date|dt)\b/.test(token)) return 'value_date';
  if (/\b(?:narration|particulars|remarks|description|memo)\b/.test(token)) return 'description';
  if (/\b(?:withdrawal|debit)\b/.test(token) && !/\b(?:credit|card)\b/.test(token)) return 'debit';
  if (/\b(?:deposit|credit)\b/.test(token) && !/\b(?:debit|card)\b/.test(token)) return 'credit';
  if (/\b(?:chq|cheque|utr|ref(?:erence)?)\b/.test(token)) return 'ref';
  if (/\b(?:dr\s*cr|cr\s*dr)\b/.test(token)) return 'type';
  if (/\bamount\b/.test(token)) return 'amount';
  return null;
}

function detectHeaderRow(rows) {
  const scanLimit = Math.min(rows.length, 40);
  let best = null;

  for (let r = 0; r < scanLimit; r += 1) {
    const row = rows[r];
    if (!Array.isArray(row) || row.length < 2) continue;

    const cols = {
      date: -1,
      value_date: -1,
      description: -1,
      debit: -1,
      credit: -1,
      amount: -1,
      type: -1,
      ref: -1,
    };
    let score = 0;

    for (let c = 0; c < row.length; c += 1) {
      const role = classifyHeaderCell(row[c]);
      if (!role || role === 'balance') continue;
      if (cols[role] === -1) {
        cols[role] = c;
        score += role === 'date' || role === 'description' ? 2 : 1;
      }
    }

    if (cols.date === -1 && cols.value_date !== -1) {
      cols.date = cols.value_date;
    }

    const hasDate = cols.date !== -1;
    const hasAmount = cols.debit !== -1 || cols.credit !== -1 || cols.amount !== -1;
    const hasDesc = cols.description !== -1;

    if (hasDate && (hasAmount || hasDesc)) {
      if (!best || score > best.score) {
        best = { rowIndex: r, cols, score };
      }
    }
  }

  return best;
}

function parseMonetaryCell(raw) {
  if (raw === null || raw === undefined) return { value: null, sign: 0, indicator: null };
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw === 0) return { value: null, sign: 0, indicator: null };
    return { value: Number(Math.abs(raw).toFixed(2)), sign: raw < 0 ? -1 : 1, indicator: null };
  }

  let str = String(raw).trim();
  if (!str || str === '-' || str === '--' || /^n\/?a$/i.test(str)) {
    return { value: null, sign: 0, indicator: null };
  }

  let indicator = null;
  const indMatch = str.match(/\b(dr|cr)\b\.?$/i);
  if (indMatch) {
    indicator = indMatch[1].toLowerCase() === 'cr' ? 'income' : 'expense';
    str = str.slice(0, indMatch.index).trim();
  }

  let isNegative = false;
  let hasExplicitPlus = false;
  if (/^\(.*\)$/.test(str)) {
    isNegative = true;
    str = str.slice(1, -1).trim();
  }
  if (str.startsWith('-')) {
    isNegative = true;
    str = str.slice(1).trim();
  } else if (str.startsWith('+')) {
    hasExplicitPlus = true;
    str = str.slice(1).trim();
  }

  const cleaned = str.replace(/(?:₹|rs\.?|inr|\s|,)/gi, '');
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) {
    return { value: null, sign: 0, indicator: null };
  }

  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0 || num > MAX_AMOUNT) {
    return { value: null, sign: 0, indicator: null };
  }

  return {
    value: Number(num.toFixed(2)),
    sign: isNegative ? -1 : hasExplicitPlus ? 1 : 0,
    indicator,
  };
}

function cleanRefValue(raw) {
  if (raw === null || raw === undefined) return null;
  const cleaned = String(raw).trim().replace(/\s+/g, ' ').slice(0, 64);
  if (!cleaned || /^[-0.]+$/.test(cleaned) || /^(?:na|n\/a|nil|none)$/i.test(cleaned)) {
    return null;
  }
  return cleaned;
}

function extractRefFromNarration(narration) {
  const str = String(narration || '');
  const upiSlash = str.match(/\bUPI\/(?:P2[AM]|CR|DR|[A-Z0-9]+)\/(\d{8,24})\b/i);
  if (upiSlash?.[1]) return upiSlash[1].slice(0, 64);

  const labeled = str.match(/\b(?:UTR|RRN|REF(?:\s*NO)?|TXN\s*ID)\s*[:-]?\s*([A-Z0-9]{8,24})\b/i);
  if (labeled?.[1] && /\d{4,}/.test(labeled[1])) return labeled[1].toUpperCase().slice(0, 64);

  const npci12 = str.match(/\b(\d{12})\b/);
  if (npci12?.[1]) return npci12[1];

  return null;
}

function cleanTitleText(raw, entryType) {
  const cleaned = String(raw || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
  if (!cleaned) {
    return entryType === 'income' ? 'Bank Credit' : 'Bank Transaction';
  }
  return cleaned;
}

function extractMerchantFromNarration(narration) {
  const str = String(narration || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!str) return null;

  // UPI/P2M/123456789012/SWIGGY/Pay via... or UPI/DR/123456/Merchant/...
  const upiParts = str.split('/');
  if (/^upi$/i.test(upiParts[0]?.trim()) && upiParts.length >= 4) {
    const candidate = upiParts
      .slice(2)
      .find(
        (part) =>
          part &&
          !/^\d+$/.test(part.trim()) &&
          !/^(?:p2m|p2a|p2p|dr|cr|pay|payment|upi|okaxis|okicici|oksbi|okhdfcbank|ybl|ibl)$/i.test(
            part.trim(),
          ) &&
          part.trim().length >= 2,
      );
    if (candidate) {
      return (
        candidate
          .split('@')[0]
          .replace(/[._-]+/g, ' ')
          .trim()
          .slice(0, 120) || null
      );
    }
  }

  // UPI-MERCHANT-VPA-UTR or NEFT-REF-MERCHANT
  if (/^(?:upi|imps|neft|rtgs)-/i.test(str)) {
    const dashParts = str
      .split('-')
      .map((p) => p.trim())
      .filter(Boolean);
    const candidate = dashParts.find(
      (part, idx) =>
        idx > 0 &&
        !/^\d+$/.test(part) &&
        !/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(part) &&
        !/^(?:upi|imps|neft|rtgs|in|cr|dr)$/i.test(part) &&
        part.length >= 2,
    );
    if (candidate) {
      return candidate.split('@')[0].replace(/[._]+/g, ' ').trim().slice(0, 120) || null;
    }
  }

  // POS / ATM / CARD prefixes
  const posMatch = str.match(/^(?:POS|ECOM|ATM|VISA|MC|RUPAY)\s+(?:\d+[X*\d]*\s+)?(.+)$/i);
  if (posMatch?.[1]) {
    const clean = posMatch[1].replace(/\s+\d{2}[/-]\d{2}.*$/, '').trim();
    if (clean.length >= 2) return clean.slice(0, 120);
  }

  return null;
}

function inferStatementPaymentMethod(narration, fallback = 'bank_transfer') {
  const text = String(narration || '');
  if (
    /\b(?:upi|vpa|gpay|google\s*pay|phonepe|paytm|bhim|cred)\b/i.test(text) ||
    /@[a-z]{2,}/i.test(text)
  ) {
    return 'upi';
  }
  if (/\b(?:pos|debit\s*card|credit\s*card|card|visa|mastercard|rupay|ecom)\b/i.test(text)) {
    return 'card';
  }
  if (/\b(?:atm|cash|self\s*wdl)\b/i.test(text)) {
    return 'cash';
  }
  if (/\b(?:neft|imps|rtgs|ach|ecs|nach|cheque|chq|clg|netbanking)\b/i.test(text)) {
    return 'bank_transfer';
  }
  return PAYMENT_METHODS.includes(fallback) ? fallback : 'bank_transfer';
}

function buildNormalizedTransaction({
  title,
  merchant,
  amount,
  entry_type,
  payment_method,
  spent_on,
  ref,
  tags = [],
}) {
  const inferred = inferExpenseCategory(`${title} ${merchant || ''}`, tags);
  const category = EXPENSE_CATEGORIES.includes(inferred) ? inferred : 'Other';
  return {
    title,
    merchant: merchant || null,
    amount: Number(amount.toFixed(2)),
    category,
    entry_type: entry_type === 'income' ? 'income' : 'expense',
    payment_method: PAYMENT_METHODS.includes(payment_method) ? payment_method : 'bank_transfer',
    spent_on,
    ref: ref || null,
    tags: Array.isArray(tags) ? tags.slice(0, 10) : [],
  };
}

/**
 * Maps Indian bank statement tabular rows (HDFC, SBI, ICICI, Axis, Kotak)
 * into normalized transaction objects, skipping preamble, balance, and zero-amount rows.
 */
export function mapStatementRows(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return [];

  // Support array of plain objects if passed directly
  let matrix = rows;
  if (!Array.isArray(rows[0]) && typeof rows[0] === 'object' && rows[0] !== null) {
    const keys = Object.keys(rows[0]);
    matrix = [keys, ...rows.map((obj) => keys.map((k) => obj?.[k] ?? ''))];
  }

  const header = detectHeaderRow(matrix);
  if (!header) return [];

  const { rowIndex, cols } = header;
  const transactions = [];

  for (let r = rowIndex + 1; r < matrix.length; r += 1) {
    const row = matrix[r];
    if (!Array.isArray(row) || row.every((cell) => String(cell ?? '').trim() === '')) {
      continue;
    }

    const spent_on = normalizeStatementDate(row[cols.date]);
    if (!spent_on) continue;

    const rawDesc = cols.description !== -1 ? String(row[cols.description] ?? '').trim() : '';
    if (rawDesc && SUMMARY_ROW_RE.test(rawDesc)) {
      continue;
    }

    let amount = null;
    let entry_type = 'expense';

    if (cols.debit !== -1 || cols.credit !== -1) {
      const drParsed = cols.debit !== -1 ? parseMonetaryCell(row[cols.debit]) : { value: null };
      const crParsed = cols.credit !== -1 ? parseMonetaryCell(row[cols.credit]) : { value: null };

      if (drParsed.value !== null && crParsed.value === null) {
        amount = drParsed.value;
        entry_type = 'expense';
      } else if (crParsed.value !== null && drParsed.value === null) {
        amount = crParsed.value;
        entry_type = 'income';
      } else if (drParsed.value !== null && crParsed.value !== null) {
        amount = drParsed.value;
        entry_type = 'expense';
      }
    }

    if (amount === null && cols.amount !== -1) {
      const amtParsed = parseMonetaryCell(row[cols.amount]);
      if (amtParsed.value !== null) {
        amount = amtParsed.value;
        const typeRaw =
          cols.type !== -1
            ? String(row[cols.type] ?? '')
                .trim()
                .toLowerCase()
            : '';
        if (/^(?:cr|credit|c|deposit|inflow)\b/.test(typeRaw)) {
          entry_type = 'income';
        } else if (/^(?:dr|debit|d|withdrawal|outflow)\b/.test(typeRaw)) {
          entry_type = 'expense';
        } else if (amtParsed.indicator) {
          entry_type = amtParsed.indicator;
        } else if (amtParsed.sign < 0) {
          entry_type = 'expense';
        } else if (amtParsed.sign > 0) {
          entry_type = 'income';
        } else {
          entry_type = 'expense';
        }
      }
    }

    if (amount === null || amount <= 0) continue;

    const title = cleanTitleText(rawDesc, entry_type);
    const merchant = extractMerchantFromNarration(rawDesc);
    const payment_method = inferStatementPaymentMethod(rawDesc, 'bank_transfer');
    const colRef = cols.ref !== -1 ? cleanRefValue(row[cols.ref]) : null;
    const ref = colRef || extractRefFromNarration(rawDesc);

    transactions.push(
      buildNormalizedTransaction({
        title,
        merchant,
        amount,
        entry_type,
        payment_method,
        spent_on,
        ref,
      }),
    );
  }

  return transactions;
}

/**
 * Pure RFC-4180 CSV parser handling quoted commas, escaped quotes (""),
 * CRLF/LF newlines, UTF-8 BOM, and optional bank preamble rows before the header.
 */
export function parseCsvStatement(text) {
  if (typeof text !== 'string' || !text.trim()) return [];
  const input = text.replace(/^\uFEFF/, '');

  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (input[i + 1] === '\n') {
        i += 1;
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return mapStatementRows(rows);
}

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

function extractOfxTag(block, tagName) {
  const closedRe = new RegExp(`<${tagName}>\\s*([\\s\\S]*?)\\s*</${tagName}>`, 'i');
  const closedMatch = block.match(closedRe);
  if (closedMatch?.[1] !== undefined) {
    return decodeXmlEntities(closedMatch[1].trim());
  }

  const sgmlRe = new RegExp(`<${tagName}>([^<\\r\\n]+)`, 'i');
  const sgmlMatch = block.match(sgmlRe);
  if (sgmlMatch?.[1] !== undefined) {
    return decodeXmlEntities(sgmlMatch[1].trim());
  }

  return '';
}

/**
 * Parses OFX/QFX <STMTTRN> blocks (DTPOSTED, TRNAMT, NAME, MEMO, FITID, TRNTYPE).
 */
export function parseOfxStatement(text) {
  if (typeof text !== 'string' || !text.trim()) return [];

  const blocks = [...text.matchAll(/<STMTTRN>([\s\S]*?)<\/STMTTRN>/gi)];
  const transactions = [];

  for (const match of blocks) {
    const block = match[1] || '';
    const dtPosted = extractOfxTag(block, 'DTPOSTED');
    const trnAmtRaw = extractOfxTag(block, 'TRNAMT');
    const name = extractOfxTag(block, 'NAME');
    const memo = extractOfxTag(block, 'MEMO');
    const fitId = extractOfxTag(block, 'FITID');
    const trnType = extractOfxTag(block, 'TRNTYPE').toUpperCase();

    const spent_on = normalizeStatementDate(dtPosted);
    if (!spent_on) continue;

    const amtCleaned = trnAmtRaw.replace(/,/g, '').trim();
    if (!/^[+-]?\d+(?:\.\d+)?$/.test(amtCleaned)) continue;
    const rawNum = Number(amtCleaned);
    if (!Number.isFinite(rawNum) || rawNum === 0) continue;

    const amount = Number(Math.abs(rawNum).toFixed(2));
    if (amount <= 0 || amount > MAX_AMOUNT) continue;

    let entry_type;
    if (rawNum < 0) {
      entry_type = 'expense';
    } else if (['DEBIT', 'POS', 'ATM', 'FEE', 'SRVCHG', 'PAYMENT', 'CHECK'].includes(trnType)) {
      entry_type = 'expense';
    } else {
      entry_type = 'income';
    }

    const combinedDesc =
      name && memo && name.toLowerCase() !== memo.toLowerCase()
        ? `${name} - ${memo}`
        : name || memo;

    if (combinedDesc && SUMMARY_ROW_RE.test(combinedDesc)) continue;

    const title = cleanTitleText(combinedDesc, entry_type);
    const merchant =
      extractMerchantFromNarration(combinedDesc) || (name ? name.slice(0, 120) : null);

    let fallbackMethod = 'bank_transfer';
    if (trnType === 'POS') fallbackMethod = 'card';
    else if (trnType === 'ATM' || trnType === 'CASH') fallbackMethod = 'cash';
    const payment_method = inferStatementPaymentMethod(combinedDesc, fallbackMethod);

    const ref = cleanRefValue(fitId) || extractRefFromNarration(combinedDesc);

    transactions.push(
      buildNormalizedTransaction({
        title,
        merchant,
        amount,
        entry_type,
        payment_method,
        spent_on,
        ref,
      }),
    );
  }

  return transactions;
}

/**
 * Lazy-loads xlsx ONLY when parsing an Excel statement so initial JS bundle stays lean.
 */
export async function parseXlsxStatement(arrayBuffer) {
  const XLSX = await import('xlsx');
  const workbook = XLSX.read(arrayBuffer, { type: 'array', cellDates: false });

  for (const sheetName of workbook.SheetNames || []) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '' });
    const hasContent = rows.some(
      (r) => Array.isArray(r) && r.some((cell) => String(cell ?? '').trim() !== ''),
    );
    if (!hasContent) continue;
    return mapStatementRows(rows);
  }

  return [];
}

const PDF_LINE_DATE_START_RE =
  /^(\d{4}[/-]\d{1,2}[/-]\d{1,2}|\d{1,2}[/-]\d{1,2}[/-](?:\d{4}|\d{2})|\d{1,2}[\s/-]+[A-Za-z]{3,9}[\s/,-]+(?:\d{4}|\d{2}))\b\s*(.*)$/;

function parsePdfLineBlock(blockText) {
  const normalized = blockText.replace(/\s+/g, ' ').trim();
  const dateMatch = normalized.match(PDF_LINE_DATE_START_RE);
  if (!dateMatch) return null;

  const spent_on = normalizeStatementDate(dateMatch[1]);
  if (!spent_on) return null;

  let rest = (dateMatch[2] || '').trim();
  if (!rest) return null;

  // Strip an optional second date right after the primary date (e.g. Value Date column)
  const secondDateMatch = rest.match(PDF_LINE_DATE_START_RE);
  if (secondDateMatch && normalizeStatementDate(secondDateMatch[1])) {
    rest = (secondDateMatch[2] || '').trim();
  }

  if (!rest || SUMMARY_ROW_RE.test(rest)) return null;

  // Match explicit "amount Dr/Cr" at or near the end of line
  const explicitDrCrMatch = rest.match(
    /^(.*?)\s+(?:₹|rs\.?|inr)?\s*([0-9][0-9,]*\.\d{1,2}|[0-9][0-9,]*)\s*(dr|cr)\b(?:\s+.*)?$/i,
  );
  if (explicitDrCrMatch) {
    const parsed = parseMonetaryCell(explicitDrCrMatch[2]);
    if (parsed.value !== null) {
      const desc = explicitDrCrMatch[1].trim();
      if (!desc || SUMMARY_ROW_RE.test(desc)) return null;
      const entry_type = explicitDrCrMatch[3].toLowerCase() === 'cr' ? 'income' : 'expense';
      return buildNormalizedTransaction({
        title: cleanTitleText(desc, entry_type),
        merchant: extractMerchantFromNarration(desc),
        amount: parsed.value,
        entry_type,
        payment_method: inferStatementPaymentMethod(desc, 'bank_transfer'),
        spent_on,
        ref: extractRefFromNarration(desc),
      });
    }
  }

  // Match 3 trailing decimal numbers: <debit> <credit> <balance>
  const trailingThreeNums = rest.match(
    /^(.*?)\s+(?:₹|rs\.?|inr)?\s*([0-9][0-9,]*\.\d{2})\s+(?:₹|rs\.?|inr)?\s*([0-9][0-9,]*\.\d{2})\s+(?:₹|rs\.?|inr)?\s*[0-9][0-9,]*\.\d{2}(?:\s*(?:dr|cr))?\s*$/i,
  );
  if (trailingThreeNums) {
    const desc = trailingThreeNums[1].trim();
    if (!desc || SUMMARY_ROW_RE.test(desc)) return null;
    const dr = parseMonetaryCell(trailingThreeNums[2]);
    const cr = parseMonetaryCell(trailingThreeNums[3]);
    if ((dr.value !== null && cr.value === null) || (cr.value !== null && dr.value === null)) {
      const amount = dr.value !== null ? dr.value : cr.value;
      const entry_type = dr.value !== null ? 'expense' : 'income';
      return buildNormalizedTransaction({
        title: cleanTitleText(desc, entry_type),
        merchant: extractMerchantFromNarration(desc),
        amount,
        entry_type,
        payment_method: inferStatementPaymentMethod(desc, 'bank_transfer'),
        spent_on,
        ref: extractRefFromNarration(desc),
      });
    }
  }

  // Match trailing decimal monetary tokens (e.g. "<txnAmount> <balance>" or "<txnAmount>")
  const trailingTwoNums = rest.match(
    /^(.*?)\s+(?:₹|rs\.?|inr)?\s*([+-]?[0-9][0-9,]*\.\d{2})\s+(?:₹|rs\.?|inr)?\s*[0-9][0-9,]*\.\d{2}(?:\s*(?:dr|cr))?\s*$/i,
  );
  const trailingOneNum = rest.match(
    /^(.*?)\s+(?:₹|rs\.?|inr)?\s*([+-]?[0-9][0-9,]*\.\d{1,2})\s*$/i,
  );

  const chosen = trailingTwoNums || trailingOneNum;
  if (!chosen) return null;

  const desc = chosen[1].trim();
  if (!desc || SUMMARY_ROW_RE.test(desc)) return null;

  const parsed = parseMonetaryCell(chosen[2]);
  if (parsed.value === null) return null;

  let entry_type = 'expense';
  if (parsed.sign > 0) {
    entry_type = 'income';
  } else if (
    parsed.sign === 0 &&
    /\b(?:cr|credit|credited|salary|refund|deposit|interest|cashback|dividend)\b/i.test(desc) &&
    !/\b(?:dr|debit|debited|paid|purchase|withdrawal)\b/i.test(desc)
  ) {
    entry_type = 'income';
  }

  return buildNormalizedTransaction({
    title: cleanTitleText(desc, entry_type),
    merchant: extractMerchantFromNarration(desc),
    amount: parsed.value,
    entry_type,
    payment_method: inferStatementPaymentMethod(desc, 'bank_transfer'),
    spent_on,
    ref: extractRefFromNarration(desc),
  });
}

function parsePdfLines(lines) {
  const transactions = [];
  let currentBlock = '';

  const flush = () => {
    if (!currentBlock) return;
    const tx = parsePdfLineBlock(currentBlock);
    if (tx) transactions.push(tx);
    currentBlock = '';
  };

  for (const rawLine of lines) {
    const line = String(rawLine || '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!line) continue;

    if (PDF_LINE_DATE_START_RE.test(line)) {
      flush();
      currentBlock = line;
    } else if (currentBlock) {
      // Stop appending if line looks like a page footer or new header
      if (/^(?:page\s+\d+|statement\s+of\s+account|date\s+narration)/i.test(line)) {
        flush();
      } else {
        currentBlock = `${currentBlock} ${line}`;
      }
    }
  }
  flush();

  return transactions;
}

function groupPdfTextItemsIntoLines(items) {
  const rows = [];
  const yTolerance = 3;

  for (const item of items || []) {
    const text = typeof item?.str === 'string' ? item.str : '';
    if (!text.trim()) continue;
    const transform = Array.isArray(item.transform) ? item.transform : [1, 0, 0, 1, 0, 0];
    const x = Number(transform[4]) || 0;
    const y = Number(transform[5]) || 0;

    let bucket = rows.find((r) => Math.abs(r.y - y) <= yTolerance);
    if (!bucket) {
      bucket = { y, parts: [] };
      rows.push(bucket);
    }
    bucket.parts.push({ x, str: text });
  }

  rows.sort((a, b) => b.y - a.y);

  return rows.map((row) => {
    row.parts.sort((a, b) => a.x - b.x);
    return row.parts
      .map((p) => p.str.trim())
      .filter(Boolean)
      .join(' ');
  });
}

async function loadPdfJs() {
  const [pdfjs, workerUrlMod] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrlMod.default;
  return pdfjs;
}

/**
 * Lazy-loads pdfjs-dist ONLY when invoked so the initial JS bundle stays lean.
 * Extracts text per page grouped by Y-coordinate lines. If extracted text < 20 chars,
 * returns { scannedPdf: true, pageCount, transactions: [] }.
 */
export async function parsePdfStatement(arrayBuffer) {
  const pdfjs = await loadPdfJs();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;

  try {
    const pageCount = pdf.numPages || 0;
    const allLines = [];
    let nonWhitespaceChars = 0;

    for (let pageNo = 1; pageNo <= pageCount; pageNo += 1) {
      const page = await pdf.getPage(pageNo);
      const textContent = await page.getTextContent();
      const lines = groupPdfTextItemsIntoLines(textContent?.items || []);
      for (const line of lines) {
        nonWhitespaceChars += line.replace(/\s+/g, '').length;
        allLines.push(line);
      }
    }

    if (nonWhitespaceChars < 20) {
      return {
        scannedPdf: true,
        pageCount,
        transactions: [],
      };
    }

    const transactions = parsePdfLines(allLines);
    return {
      scannedPdf: false,
      pageCount,
      transactions,
    };
  } finally {
    await pdf.destroy();
  }
}

/**
 * Renders a scanned PDF page to a <= 400 KB JPEG data URL for opt-in Gemini Vision fallback.
 */
export async function renderPdfPageAsDataUrl(arrayBuffer, pageNumber = 1) {
  const pdfjs = await loadPdfJs();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;
  const canvas = document.createElement('canvas');

  try {
    const targetPage = Math.max(1, Math.min(pdf.numPages || 1, Number(pageNumber) || 1));
    const page = await pdf.getPage(targetPage);
    const maxBytes = 390 * 1024;
    const scales = [1.8, 1.4, 1.1, 0.85];
    const qualities = [0.82, 0.68, 0.54, 0.4];
    let smallestDataUrl = '';

    for (const scale of scales) {
      const viewport = page.getViewport({ scale });
      canvas.width = Math.max(1, Math.ceil(viewport.width));
      canvas.height = Math.max(1, Math.ceil(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas is unavailable to render PDF page.');
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvas, viewport }).promise;

      for (const quality of qualities) {
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (!smallestDataUrl || dataUrl.length < smallestDataUrl.length) {
          smallestDataUrl = dataUrl;
        }
        if (dataUrl.length <= maxBytes) {
          return dataUrl;
        }
      }
    }

    if (!smallestDataUrl) {
      throw new Error('Could not render PDF page image.');
    }
    return smallestDataUrl;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    await pdf.destroy();
  }
}

/**
 * Dispatches statement parsing on-device based on file extension.
 */
export async function parseStatementFile(file) {
  if (!file || typeof file.name !== 'string') {
    throw new Error('Choose a statement file (.csv, .ofx, .qfx, .xlsx, .xls, or .pdf).');
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  if (ext === 'csv') {
    const text = await file.text();
    const transactions = parseCsvStatement(text);
    return { source: 'csv', transactions, scannedPdf: false, pageCount: 1 };
  }

  if (ext === 'ofx' || ext === 'qfx') {
    const text = await file.text();
    const transactions = parseOfxStatement(text);
    return { source: 'ofx', transactions, scannedPdf: false, pageCount: 1 };
  }

  if (ext === 'xlsx' || ext === 'xls') {
    const buffer = await file.arrayBuffer();
    const transactions = await parseXlsxStatement(buffer);
    return { source: 'xlsx', transactions, scannedPdf: false, pageCount: 1 };
  }

  if (ext === 'pdf') {
    const buffer = await file.arrayBuffer();
    const result = await parsePdfStatement(buffer);
    return {
      source: 'pdf',
      transactions: result.transactions,
      scannedPdf: result.scannedPdf,
      pageCount: result.pageCount,
    };
  }

  throw new Error('Unsupported file type. Use .csv, .ofx, .qfx, .xlsx, .xls, or .pdf.');
}
