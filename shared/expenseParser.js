import { DEFAULT_TIMEZONE, addDaysToDateString, isValidDateString, todayInTz } from './dates.js';

const MAX_AMOUNT = 99999999.99;

const HINGLISH_UNITS = Object.freeze({
  ek: 1,
  do: 2,
  teen: 3,
  chaar: 4,
  char: 4,
  paanch: 5,
  panch: 5,
  chhe: 6,
  che: 6,
  saat: 7,
  aath: 8,
  nau: 9,
});

const HINGLISH_TENS = Object.freeze({
  das: 10,
  bees: 20,
  tees: 30,
  chalees: 40,
  chalis: 40,
  pachaas: 50,
  pachas: 50,
});

const CATEGORY_RULES = Object.freeze([
  {
    category: 'Food',
    keywords: [
      'chai',
      'coffee',
      'khana',
      'nashta',
      'doodh',
      'milk',
      'lunch',
      'dinner',
      'breakfast',
      'brunch',
      'snacks',
      'snack',
      'swiggy',
      'zomato',
      'blinkit',
      'zepto',
      'instamart',
      'bigbasket',
      'grocery',
      'groceries',
      'biryani',
      'pizza',
      'burger',
      'dosa',
      'idli',
      'samosa',
      'cafe',
      'restaurant',
      'bakery',
      'thali',
      'tiffin',
      'sabzi',
      'fruits',
      'tea',
      'juice',
      'canteen',
      'eat',
      'food',
      'meal',
      'starbucks',
      'mcdonalds',
      'dominos',
      'kfc',
    ],
  },
  {
    category: 'Travel',
    keywords: [
      'auto',
      'cab',
      'uber',
      'ola',
      'rapido',
      'metro',
      'petrol',
      'diesel',
      'fuel',
      'bus',
      'train',
      'irctc',
      'flight',
      'indigo',
      'rickshaw',
      'parking',
      'toll',
      'fastag',
      'travel',
      'commute',
      'taxi',
      'ticket',
    ],
  },
  {
    category: 'Bills',
    keywords: [
      'bijli',
      'electricity',
      'recharge',
      'rent',
      'wifi',
      'broadband',
      'jio',
      'airtel',
      'bsnl',
      'gas',
      'cylinder',
      'maintenance',
      'emi',
      'loan',
      'insurance',
      'lic',
      'bill',
      'bills',
      'dth',
      'postpaid',
      'prepaid',
      'subscription',
      'netflix',
      'spotify',
      'youtube',
      'icloud',
      'prime',
      'water bill',
    ],
  },
  {
    category: 'Shopping',
    keywords: [
      'kapde',
      'clothes',
      'shirt',
      'shoes',
      'amazon',
      'flipkart',
      'myntra',
      'ajio',
      'nykaa',
      'meesho',
      'shopping',
      'mall',
      'watch',
      'bag',
      'electronics',
      'book',
      'books',
      'gift',
      'makeup',
      'skincare',
      'furniture',
      'decor',
      'dmart',
    ],
  },
]);

const KNOWN_MERCHANTS = Object.freeze([
  'swiggy',
  'zomato',
  'uber',
  'ola',
  'rapido',
  'blinkit',
  'zepto',
  'instamart',
  'bigbasket',
  'amazon',
  'flipkart',
  'myntra',
  'ajio',
  'nykaa',
  'meesho',
  'dmart',
  'starbucks',
  'mcdonalds',
  'dominos',
  'kfc',
  'irctc',
  'indigo',
  'airtel',
  'jio',
  'netflix',
  'spotify',
  'youtube',
  'bookmyshow',
  'cred',
  'pharmeasy',
  'apollo',
  '1mg',
  'urban company',
  'chai point',
]);

const INCOME_KEYWORD_RE =
  /\b(salary|bonus|refund|refunded|credited|received|cashback|dividend|stipend|reimbursement)\b/i;

const MONTH_ABBR = Object.freeze({
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  sept: '09',
  oct: '10',
  nov: '11',
  dec: '12',
});

function resolveToday(today, timeZone) {
  if (typeof today === 'string' && isValidDateString(today)) {
    return today;
  }
  if (today instanceof Date && !Number.isNaN(today.getTime())) {
    return todayInTz(today, timeZone);
  }
  return todayInTz(new Date(), timeZone);
}

function roundAmount(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0 || num > MAX_AMOUNT) {
    return null;
  }
  return Number(num.toFixed(2));
}

function toTitleCase(text) {
  const cleaned = String(text || '').trim();
  if (!cleaned) return '';
  if (cleaned === cleaned.toLowerCase()) {
    return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  }
  return cleaned;
}

export function inferExpenseCategory(text, tags = []) {
  const haystack = `${String(text || '')} ${(tags || []).join(' ')}`.toLowerCase();
  for (const rule of CATEGORY_RULES) {
    for (const kw of rule.keywords) {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${escaped}\\b`, 'i').test(haystack)) {
        return rule.category;
      }
    }
  }
  return 'Other';
}

function detectMerchantFromText(text) {
  const lower = String(text || '').toLowerCase();
  for (const brand of KNOWN_MERCHANTS) {
    const escaped = brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(lower)) {
      return brand
        .split(' ')
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ');
    }
  }
  return null;
}

/**
 * Pure-JS deterministic 128-bit FNV-1a-derived hash for UTR deduplication.
 * Runs identically in Node and browser without Node-only imports.
 */
export function computeUtrDedupeKey(utr) {
  if (utr === null || utr === undefined) return null;
  const normalized = String(utr).trim().toUpperCase().replace(/\s+/g, '');
  if (!normalized) return null;

  const seeds = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35];
  const hashes = seeds.map((seed, lane) => {
    let h = seed >>> 0;
    for (let i = 0; i < normalized.length; i += 1) {
      h ^= normalized.charCodeAt(i) + (lane + 1) * 31;
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
  });

  return `utr:${hashes.join('')}`;
}

function extractTags(text) {
  const tags = [];
  const seen = new Set();
  const stripped = String(text || '').replace(/(?:^|\s)#([A-Za-z0-9_-]{1,32})/g, (_, rawTag) => {
    const tag = rawTag.toLowerCase();
    if (tag && !seen.has(tag) && tags.length < 10) {
      seen.add(tag);
      tags.push(tag);
    }
    return ' ';
  });
  return { text: stripped, tags };
}

function extractPaymentMethod(text) {
  let paymentMethod = 'upi';
  const viaRe =
    /\b(?:via|by|using)\s+(gpay|google\s*pay|phonepe|paytm|upi|bhim|cred|credit\s*card|debit\s*card|card|cc|dc|debit|cash|neft|imps|rtgs|bank(?:\s*transfer)?)\b/i;
  const match = String(text || '').match(viaRe);
  let stripped = String(text || '');
  if (match) {
    const token = match[1].toLowerCase().replace(/\s+/g, ' ');
    if (['gpay', 'google pay', 'phonepe', 'paytm', 'upi', 'bhim', 'cred'].includes(token)) {
      paymentMethod = 'upi';
    } else if (['card', 'credit card', 'debit card', 'cc', 'dc', 'debit'].includes(token)) {
      paymentMethod = 'card';
    } else if (token === 'cash') {
      paymentMethod = 'cash';
    } else if (['neft', 'imps', 'rtgs', 'bank', 'bank transfer'].includes(token)) {
      paymentMethod = 'bank_transfer';
    }
    stripped = stripped.replace(match[0], ' ');
  }
  return { text: stripped, paymentMethod };
}

function extractDateKeyword(text, todayStr) {
  let spentOn = todayStr;
  let stripped = String(text || '');

  const isoMatch = stripped.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch && isValidDateString(isoMatch[1])) {
    spentOn = isoMatch[1];
    stripped = stripped.replace(isoMatch[0], ' ');
  }

  if (/\b(yesterday|kal)\b/i.test(stripped)) {
    spentOn = addDaysToDateString(todayStr, -1);
    stripped = stripped.replace(/\b(yesterday|kal)\b/gi, ' ');
  } else if (/\b(today|aaj)\b/i.test(stripped)) {
    spentOn = todayStr;
    stripped = stripped.replace(/\b(today|aaj)\b/gi, ' ');
  }

  return { text: stripped, spentOn };
}

function parseHinglishNumberAt(tokens, startIdx) {
  const t0 = tokens[startIdx]?.toLowerCase().replace(/[.,!?]+$/, '');
  const t1 = tokens[startIdx + 1]?.toLowerCase().replace(/[.,!?]+$/, '');
  const t2 = tokens[startIdx + 2]?.toLowerCase().replace(/[.,!?]+$/, '');
  const t3 = tokens[startIdx + 3]?.toLowerCase().replace(/[.,!?]+$/, '');

  if (!t0) return null;

  // "dedh sau" / "dhai sau" / "dedh hazaar" / "dhai hazaar"
  if (t0 === 'dedh' && t1 === 'sau') return { value: 150, consumed: 2 };
  if (t0 === 'dhai' && t1 === 'sau') return { value: 250, consumed: 2 };
  if (t0 === 'dedh' && (t1 === 'hazaar' || t1 === 'hajar')) return { value: 1500, consumed: 2 };
  if (t0 === 'dhai' && (t1 === 'hazaar' || t1 === 'hajar')) return { value: 2500, consumed: 2 };

  const unit0 = HINGLISH_UNITS[t0];
  const tens0 = HINGLISH_TENS[t0];

  // "<unit|tens> hazaar/hajar [optional <unit> sau] [optional <tens|unit>]"
  if ((unit0 !== undefined || tens0 !== undefined) && (t1 === 'hazaar' || t1 === 'hajar')) {
    let total = (unit0 ?? tens0) * 1000;
    let consumed = 2;
    if (t2 && HINGLISH_UNITS[t2] !== undefined && t3 === 'sau') {
      total += HINGLISH_UNITS[t2] * 100;
      consumed = 4;
    } else if (t2 && (HINGLISH_TENS[t2] !== undefined || HINGLISH_UNITS[t2] !== undefined)) {
      total += HINGLISH_TENS[t2] ?? HINGLISH_UNITS[t2];
      consumed = 3;
    }
    return { value: total, consumed };
  }

  // "<unit> sau [optional <tens|unit>]"
  if (unit0 !== undefined && t1 === 'sau') {
    let total = unit0 * 100;
    let consumed = 2;
    if (t2 && (HINGLISH_TENS[t2] !== undefined || HINGLISH_UNITS[t2] !== undefined)) {
      total += HINGLISH_TENS[t2] ?? HINGLISH_UNITS[t2];
      consumed = 3;
    }
    return { value: total, consumed };
  }

  // "sau [optional <tens|unit>]"
  if (t0 === 'sau') {
    let total = 100;
    let consumed = 1;
    if (t1 && (HINGLISH_TENS[t1] !== undefined || HINGLISH_UNITS[t1] !== undefined)) {
      total += HINGLISH_TENS[t1] ?? HINGLISH_UNITS[t1];
      consumed = 2;
    }
    return { value: total, consumed };
  }

  if (t0 === 'hazaar' || t0 === 'hajar') {
    return { value: 1000, consumed: 1 };
  }

  if (tens0 !== undefined) {
    if (t1 && HINGLISH_UNITS[t1] !== undefined) {
      return { value: tens0 + HINGLISH_UNITS[t1], consumed: 2 };
    }
    return { value: tens0, consumed: 1 };
  }

  if (unit0 !== undefined) {
    return { value: unit0, consumed: 1 };
  }

  return null;
}

function extractAmountAndRemainder(text) {
  const working = String(text || '').trim();

  // 1. Digit + Hinglish multiplier e.g. "5 hazaar", "2 sau", "+5 hazar"
  const digitMultRe =
    /(?:^|\s)([+]?\s*(?:(?:₹|rs\.?|inr)\s*)?\d+(?:,\d{2,3})*(?:\.\d{1,2})?)\s+(sau|hazaar|hajar)\b/i;
  const digitMultMatch = working.match(digitMultRe);
  if (digitMultMatch) {
    const rawNum = digitMultMatch[1];
    const hasPlus = rawNum.includes('+');
    const numeric = Number(rawNum.replace(/[^0-9.]/g, ''));
    const mult = digitMultMatch[2].toLowerCase() === 'sau' ? 100 : 1000;
    const amount = roundAmount(numeric * mult);
    if (amount !== null) {
      const remainder = working.replace(digitMultMatch[0], ' ');
      return { amount, hasPlus, remainder };
    }
  }

  // 2. Explicit numeric amount (prefer + / currency prefixed, else last standalone number)
  const numRe =
    /(?:^|\s)((?:\+\s*)?(?:(?:₹|rs\.?|inr)\s*)?(?:\+\s*)?\d+(?:,\d{2,3})*(?:\.\d{1,2})?)(?=\s|$|[.,!?;])/gi;
  const matches = [];
  for (const m of working.matchAll(numRe)) {
    const raw = m[1];
    const hasPlus = raw.includes('+');
    const hasCurrency = /(?:₹|rs\.?|inr)/i.test(raw);
    const parsed = roundAmount(raw.replace(/[^0-9.]/g, ''));
    if (parsed !== null) {
      matches.push({
        full: m[0],
        index: m.index,
        amount: parsed,
        hasPlus,
        hasCurrency,
      });
    }
  }

  if (matches.length > 0) {
    const preferred =
      matches.find((m) => m.hasPlus || m.hasCurrency) || matches[matches.length - 1];
    const remainder =
      working.slice(0, preferred.index) +
      ' ' +
      working.slice(preferred.index + preferred.full.length);
    return { amount: preferred.amount, hasPlus: preferred.hasPlus, remainder };
  }

  // 3. Hinglish number words
  const tokens = working.split(/\s+/).filter(Boolean);
  let best = null;
  for (let i = 0; i < tokens.length; i += 1) {
    const hit = parseHinglishNumberAt(tokens, i);
    if (hit) {
      best = { start: i, ...hit };
      i += hit.consumed - 1;
    }
  }
  if (best) {
    const amount = roundAmount(best.value);
    if (amount !== null) {
      const remainingTokens = [
        ...tokens.slice(0, best.start),
        ...tokens.slice(best.start + best.consumed),
      ];
      return { amount, hasPlus: false, remainder: remainingTokens.join(' ') };
    }
  }

  return { amount: null, hasPlus: false, remainder: working };
}

function cleanRemainderTitle(raw, entryType) {
  let cleaned = String(raw || '')
    .replace(/\b(?:rs\.?|inr)\b/gi, ' ')
    .replace(/₹/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  cleaned = cleaned.replace(/^[-:,\s]+|[-:,\s]+$/g, '').trim();
  cleaned = cleaned.replace(/^(?:for|at|to|from)\s+/i, '').trim();
  cleaned = cleaned.replace(/\s+(?:for|at|to|from)$/i, '').trim();
  if (!cleaned) {
    return entryType === 'income' ? 'Income' : 'Expense';
  }
  return toTitleCase(cleaned).slice(0, 160);
}

/**
 * Parses quick shorthand expense/income entries like:
 *   "chai 30", "uber 340 yesterday", "swiggy 480 #dinner via gpay", "salary +55000",
 *   "chai dedh sau kal via cash #tea"
 */
export function parseExpenseShorthand(input, { today, timeZone = DEFAULT_TIMEZONE } = {}) {
  if (typeof input !== 'string' || !input.trim()) {
    return { ok: false, error: 'Enter an expense like "chai 30" or "swiggy 480 #dinner via gpay"' };
  }

  const todayStr = resolveToday(today, timeZone);

  const stepTags = extractTags(input);
  const stepPayment = extractPaymentMethod(stepTags.text);
  const stepDate = extractDateKeyword(stepPayment.text, todayStr);
  const { amount, hasPlus, remainder } = extractAmountAndRemainder(stepDate.text);

  if (amount === null) {
    return { ok: false, error: 'Could not find a valid amount (try e.g. "chai 30")' };
  }

  const entryType = hasPlus || INCOME_KEYWORD_RE.test(remainder) ? 'income' : 'expense';
  const title = cleanRemainderTitle(remainder, entryType);
  const merchant = detectMerchantFromText(remainder);
  const category = inferExpenseCategory(`${remainder} ${merchant || ''}`, stepTags.tags);

  return {
    ok: true,
    title,
    merchant,
    amount,
    category,
    entry_type: entryType,
    payment_method: stepPayment.paymentMethod,
    tags: stepTags.tags,
    spent_on: stepDate.spentOn,
    source: 'manual',
  };
}

function parseSmsDate(text, todayStr) {
  const str = String(text || '');

  // YYYY-MM-DD
  const iso = str.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) {
    const candidate = `${iso[1]}-${iso[2]}-${iso[3]}`;
    if (isValidDateString(candidate)) return candidate;
  }

  // DD-MM-YYYY or DD/MM/YYYY or DD-MM-YY or DD/MM/YY
  const dmy = str.match(/\b(\d{2})[/-](\d{2})[/-](\d{2,4})\b/);
  if (dmy) {
    const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    const candidate = `${year}-${dmy[2]}-${dmy[1]}`;
    if (isValidDateString(candidate)) return candidate;
  }

  // DD-MMM-YYYY, DD MMM YYYY, DD-MMM-YY, DDMMMYY
  const dMonY = str.match(/\b(\d{1,2})[\s-]?([A-Za-z]{3,4})[\s-]?(\d{2,4})\b/);
  if (dMonY) {
    const month = MONTH_ABBR[dMonY[2].toLowerCase()];
    if (month) {
      const day = dMonY[1].padStart(2, '0');
      const year = dMonY[3].length === 2 ? `20${dMonY[3]}` : dMonY[3];
      const candidate = `${year}-${month}-${day}`;
      if (isValidDateString(candidate)) return candidate;
    }
  }

  return todayStr;
}

function extractSmsAmount(text) {
  const str = String(text || '');

  // Currency-prefixed amounts: Rs.480.00 / INR 1,250.50 / ₹340
  const currencyRe = /(?:rs\.?|inr|₹)\s*(\d+(?:,\d{2,3})*(?:\.\d{1,2})?)/i;
  const currencyMatch = str.match(currencyRe);
  if (currencyMatch) {
    const amt = roundAmount(currencyMatch[1].replace(/,/g, ''));
    if (amt !== null) return amt;
  }

  // Verb-adjacent amount without currency symbol: "debited by 150.0", "paid 340", "spent 899"
  const verbRe =
    /\b(?:debited|credited|spent|paid|sent|received)\s+(?:by\s+|with\s+|for\s+)?(\d+(?:,\d{2,3})*(?:\.\d{1,2})?)\b/i;
  const verbMatch = str.match(verbRe);
  if (verbMatch) {
    const amt = roundAmount(verbMatch[1].replace(/,/g, ''));
    if (amt !== null) return amt;
  }

  return null;
}

function extractSmsUtr(text) {
  const str = String(text || '');
  const patterns = [
    /\b(?:upi\s*ref(?:\s*no\.?)?|utr|rrn|ref(?:\s*no\.?)?|refno|txnid|txn\s*id|reference(?:\s*no\.?)?)\s*(?:is|:|-)?\s*([A-Z0-9]{6,32})\b/i,
    /\bUPI\/[A-Z0-9]+\/(\d{8,24})\b/i,
  ];
  for (const re of patterns) {
    const match = str.match(re);
    if (match?.[1] && /\d{4,}/.test(match[1])) {
      return match[1].toUpperCase();
    }
  }
  return null;
}

function cleanSmsMerchant(raw) {
  if (!raw) return null;
  let cleaned = String(raw)
    .replace(/\b(on|via|for|ref|refno|upi|avl|available|bal|balance|info)\b.*$/i, '')
    .replace(/[()[\];.]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || /^\d+$/.test(cleaned)) return null;
  if (cleaned.includes('@')) {
    const handle = cleaned.split('@')[0];
    if (handle && !/^\d+$/.test(handle) && handle.length >= 2) {
      cleaned = handle.replace(/[._-]+/g, ' ').trim();
    }
  }
  return cleaned ? toTitleCase(cleaned).slice(0, 120) : null;
}

function extractSmsMerchant(text) {
  const str = String(text || '');

  // Check "UPI/P2A/123456789/MerchantName"
  const upiSlash = str.match(/\bUPI\/[A-Z0-9]+\/\d+\/([A-Za-z0-9 ._-]{2,60})/i);
  if (upiSlash) {
    const m = cleanSmsMerchant(upiSlash[1]);
    if (m) return m;
  }

  // Check "Info: SALARY" or "Info- Swiggy"
  const infoMatch = str.match(/\bInfo\s*[:-]\s*([A-Za-z0-9@._ -]{2,60})/i);
  if (infoMatch) {
    const m = cleanSmsMerchant(infoMatch[1]);
    if (m) return m;
  }

  // Check "to VPA xxx@bank"
  const vpaMatch = str.match(/\b(?:to\s+vpa|vpa)\s+([A-Za-z0-9._-]+@[A-Za-z0-9]+)/i);
  if (vpaMatch) {
    const m = cleanSmsMerchant(vpaMatch[1]);
    if (m) return m;
  }

  // Check "trf to X", "at X", "to X"
  const payeePatterns = [
    /\btrf\s+to\s+([A-Za-z0-9@._'& -]{2,60}?)(?=\s+(?:on|via|ref|refno|upi|from|\()|[.;]|$)/i,
    /\bat\s+([A-Za-z0-9@._'& -]{2,60}?)(?=\s+(?:on|via|ref|refno|upi|from|\()|[.;]|$)/i,
    /\bto\s+(?!a\/c|acct|account|your|you)([A-Za-z0-9@._'& -]{2,60}?)(?=\s+(?:on|via|ref|refno|upi|from|\()|[.;]|$)/i,
  ];
  for (const re of payeePatterns) {
    const match = str.match(re);
    if (match?.[1]) {
      const m = cleanSmsMerchant(match[1]);
      if (m) return m;
    }
  }

  return detectMerchantFromText(str);
}

/**
 * Parses Indian bank/UPI SMS alerts into a structured transaction object
 * with deterministic UTR-based dedupe_hash when a reference number is present.
 */
export function parseBankSms(text, { today, timeZone = DEFAULT_TIMEZONE } = {}) {
  if (typeof text !== 'string' || !text.trim()) {
    return { ok: false, error: 'Paste a bank or UPI SMS alert to parse' };
  }

  const todayStr = resolveToday(today, timeZone);
  const amount = extractSmsAmount(text);
  if (amount === null) {
    return { ok: false, error: 'Could not detect transaction amount in SMS' };
  }

  const isIncome =
    /\b(credited|received|deposited|refunded|reversed|cashback\s+credited)\b/i.test(text) &&
    !/\b(debited|spent|paid|sent|withdrawn|deducted|charged)\b/i.test(text);
  const entryType = isIncome ? 'income' : 'expense';

  let paymentMethod = 'upi';
  if (/\b(upi|vpa|gpay|phonepe|paytm|bhim)\b/i.test(text) || /@[a-z]{2,}/i.test(text)) {
    paymentMethod = 'upi';
  } else if (
    /\b(credit\s*card|debit\s*card|card\s*(?:xx|\*+\d{4}|ending|no\.?)|pos\b)/i.test(text)
  ) {
    paymentMethod = 'card';
  } else if (/\b(neft|imps|rtgs|net\s*banking|bank\s*transfer)\b/i.test(text)) {
    paymentMethod = 'bank_transfer';
  } else if (/\b(atm|cash)\b/i.test(text)) {
    paymentMethod = 'cash';
  } else if (/\b(a\/c|acct|account)\b/i.test(text)) {
    paymentMethod = 'bank_transfer';
  }

  const utr = extractSmsUtr(text);
  const dedupeHash = utr ? computeUtrDedupeKey(utr) : null;
  const spentOn = parseSmsDate(text, todayStr);
  const merchant = extractSmsMerchant(text);
  const { tags } = extractTags(text);

  const fallbackTitle =
    entryType === 'income'
      ? 'Bank Credit'
      : paymentMethod === 'card'
        ? 'Card Spend'
        : paymentMethod === 'bank_transfer'
          ? 'Bank Transfer'
          : 'UPI Payment';

  const title = (merchant || fallbackTitle).slice(0, 160);
  const category = inferExpenseCategory(`${merchant || ''} ${text}`, tags);

  return {
    ok: true,
    title,
    merchant,
    amount,
    category,
    entry_type: entryType,
    payment_method: paymentMethod,
    tags,
    spent_on: spentOn,
    source: 'sms',
    utr,
    dedupe_hash: dedupeHash,
  };
}
