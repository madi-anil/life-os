import {
  EXPENSE_CATEGORIES,
  computeUtrDedupeKey,
  inferExpenseCategory,
  todayInTz,
} from '@life-os/shared';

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

const NOISE_PAYEE_RE =
  /^(?:paid|payment|completed|successful|success|confirmed|done|to|from|upi|gpay|google pay|phonepe|paytm|cred|bhim|bank|transaction|utr|ref|date|time|receipt|details|view|share|split|repeat)$/i;

function pad2(n) {
  return String(n).padStart(2, '0');
}

function buildValidDate(year, month, day, fallbackDate) {
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;
  if (y < 2020 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return null;
  }
  const iso = `${y}-${pad2(m)}-${pad2(d)}`;
  if (fallbackDate && iso > fallbackDate) {
    return fallbackDate;
  }
  return iso;
}

function detectUpiApp(text) {
  if (/\b(?:google\s*pay|gpay)\b|@(?:okicici|okaxis|okhdfcbank|oksbi)\b/i.test(text)) {
    return 'GPay';
  }
  if (/\bphonepe\b|@(?:ybl|ibl|axl)\b/i.test(text)) {
    return 'PhonePe';
  }
  if (/\bpaytm\b|@(?:paytm|ptsbi|ptyes|ptaxis|pthdfc)\b/i.test(text)) {
    return 'Paytm';
  }
  if (/\bcred(?:\s*pay)?\b/i.test(text)) {
    return 'CRED';
  }
  if (/\bbhim\b|@upi\b/i.test(text)) {
    return 'BHIM';
  }
  return 'UPI';
}

function parseAmountNumber(raw) {
  if (!raw) return null;
  const cleaned = String(raw).replace(/,/g, '').trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0 || num > 99999999.99) return null;
  return Number(num.toFixed(2));
}

function extractAmount(lines, fullText) {
  // 1. Explicit currency marker: ₹, Rs., Rs, INR, or common OCR misread of ₹ as ? / F before digits
  const explicitPatterns = [
    /(?:₹|INR|Rs\.?)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/gi,
    /(?:paid|sent|amount|total|debited)\s*[:-]?\s*(?:₹|INR|Rs\.?|\?|F)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/gi,
  ];
  for (const regex of explicitPatterns) {
    for (const match of fullText.matchAll(regex)) {
      const val = parseAmountNumber(match[1]);
      if (val !== null) return val;
    }
  }

  // 2. Standalone big-font line (common in GPay/PhonePe screenshots when ₹ glyph is dropped)
  for (const line of lines) {
    if (/(?:utr|ref|transaction|upi\s*id|time|am|pm|202\d)/i.test(line)) continue;
    const standalone = line.match(/^[₹?F]?\s*([1-9][0-9,]{0,7}(?:\.[0-9]{1,2})?)\s*$/);
    if (standalone) {
      const rawDigits = standalone[1].replace(/,/g, '');
      // Skip 10-digit mobile numbers or 12-digit UTRs
      if (/^\d{10,}$/.test(rawDigits)) continue;
      const val = parseAmountNumber(standalone[1]);
      if (val !== null) return val;
    }
  }

  return null;
}

function extractUtr(lines, fullText) {
  const labeledPatterns = [
    /(?:UTR(?:\s*(?:No|Number|ID))?|UPI\s*Ref(?:\s*(?:No|Number|ID))?|UPI\s*Transaction\s*ID|Transaction\s*ID|Ref(?:\s*(?:No|Number|ID))?)\s*[:#-]\s*([A-Z0-9]{10,24})/i,
    /(?:UTR(?:\s*(?:No|Number|ID))?|UPI\s*Ref(?:\s*(?:No|Number|ID))?|UPI\s*Transaction\s*ID|Transaction\s*ID|Ref(?:\s*(?:No|Number|ID))?)\s+([A-Z0-9]{10,24})/i,
    /(?:UTR|UPI\s*Ref|Txn\s*ID|Transaction\s*ID)\s*\n\s*([A-Z0-9]{10,24})/i,
  ];

  for (const regex of labeledPatterns) {
    const match = fullText.match(regex);
    if (match?.[1]) {
      const candidate = match[1].trim().toUpperCase();
      if (!/^(?:COMPLETED|SUCCESSFUL|PAYMENT)$/i.test(candidate)) {
        return candidate;
      }
    }
  }

  // Check line-by-line when label and 12-digit UTR sit on adjacent lines
  for (let i = 0; i < lines.length; i += 1) {
    if (/(?:utr|upi\s*ref|transaction\s*id|ref\s*no)/i.test(lines[i])) {
      const inlineDigits = lines[i].match(/\b(\d{12})\b/);
      if (inlineDigits) return inlineDigits[1];
      const nextLine = lines[i + 1] || '';
      const nextDigits = nextLine.match(/\b([A-Z0-9]{10,24})\b/i);
      if (nextDigits && /\d{6,}/.test(nextDigits[1])) {
        return nextDigits[1].toUpperCase();
      }
    }
  }

  // NPCI 12-digit numeric UTR anywhere
  const npciMatch = fullText.match(/\b(\d{12})\b/);
  if (npciMatch?.[1]) {
    return npciMatch[1];
  }

  return null;
}

function cleanPayeeName(raw) {
  if (!raw) return '';
  const cleaned = raw
    .replace(/\s+(?:on|at)\s+\d{1,2}\s+[A-Za-z]{3,9}.*$/i, '')
    .replace(/\s*@\S+.*$/, '')
    .replace(/[|•·]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  if (!cleaned || NOISE_PAYEE_RE.test(cleaned)) return '';
  if (/^\d+$/.test(cleaned)) return '';
  return cleaned;
}

function extractMerchant(lines, fullText) {
  const labeledPatterns = [
    /(?:Paid\s+to|Money\s+sent\s+to|Payment\s+to|Transferred\s+to|Sent\s+to|Receiver)\s*[:-]?\s*([^\n\r]+)/i,
    /^To\s*[:-]\s*([^\n\r]+)/im,
  ];
  for (const regex of labeledPatterns) {
    const match = fullText.match(regex);
    const cleaned = cleanPayeeName(match?.[1]);
    if (cleaned) return cleaned;
  }

  // Check line immediately after "Paid to" / "To"
  for (let i = 0; i < lines.length; i += 1) {
    if (/^(?:paid\s+to|to|payment\s+to|sent\s+to|money\s+sent\s+to)$/i.test(lines[i])) {
      const candidate = cleanPayeeName(lines[i + 1]);
      if (candidate) return candidate;
    }
  }

  // Look for a UPI ID line (name@handle) and use preceding name line or VPA local part
  for (let i = 0; i < lines.length; i += 1) {
    const vpaMatch = lines[i].match(/\b([A-Za-z0-9._-]{2,})@([A-Za-z0-9]{2,})\b/);
    if (vpaMatch) {
      if (i > 0) {
        const prevCandidate = cleanPayeeName(lines[i - 1]);
        if (prevCandidate && !/[₹0-9]{3,}/.test(prevCandidate)) {
          return prevCandidate;
        }
      }
      const handleName = vpaMatch[1].replace(/[._-]+/g, ' ').trim();
      if (handleName && !/^\d+$/.test(handleName)) {
        return handleName.slice(0, 80);
      }
    }
  }

  return '';
}

function extractDate(fullText, fallbackDate) {
  // YYYY-MM-DD
  const isoMatch = fullText.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (isoMatch) {
    const parsed = buildValidDate(isoMatch[1], isoMatch[2], isoMatch[3], fallbackDate);
    if (parsed) return parsed;
  }

  // DD Mon YYYY or DD Mon, YYYY
  const dmyWordMatch = fullText.match(
    /\b(\d{1,2})\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)[,\s]+(20\d{2})\b/i,
  );
  if (dmyWordMatch) {
    const m = MONTHS[dmyWordMatch[2].toLowerCase()];
    const parsed = buildValidDate(dmyWordMatch[3], m, dmyWordMatch[1], fallbackDate);
    if (parsed) return parsed;
  }

  // Mon DD, YYYY
  const mdyWordMatch = fullText.match(
    /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2})[,\s]+(20\d{2})\b/i,
  );
  if (mdyWordMatch) {
    const m = MONTHS[mdyWordMatch[1].toLowerCase()];
    const parsed = buildValidDate(mdyWordMatch[3], m, mdyWordMatch[2], fallbackDate);
    if (parsed) return parsed;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyNumMatch = fullText.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b/);
  if (dmyNumMatch) {
    const parsed = buildValidDate(dmyNumMatch[3], dmyNumMatch[2], dmyNumMatch[1], fallbackDate);
    if (parsed) return parsed;
  }

  return fallbackDate;
}

function inferCategory(merchant, rawText) {
  const combined = `${merchant || ''} ${rawText || ''}`.trim();
  const inferred = inferExpenseCategory(combined, []);
  return EXPENSE_CATEGORIES.includes(inferred) ? inferred : 'Other';
}

/**
 * Pure parser for Indian UPI screenshot OCR text (GPay, PhonePe, Paytm, CRED, BHIM).
 */
export function parseUpiOcrText(rawText, fallbackDate = todayInTz(new Date(), 'Asia/Kolkata')) {
  const text = String(rawText || '').replace(/\r\n/g, '\n');
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const app = detectUpiApp(text);
  const amount = extractAmount(lines, text);
  const utr = extractUtr(lines, text);
  const merchant = extractMerchant(lines, text);
  const spent_on = extractDate(text, fallbackDate);
  const category = inferCategory(merchant, text);
  const title = merchant || (app !== 'UPI' ? `${app} payment` : 'UPI payment');

  return {
    title,
    merchant: merchant || null,
    amount,
    category,
    spent_on,
    entry_type: 'expense',
    payment_method: 'upi',
    app,
    utr,
    dedupe_hash: null,
    tags: [],
    source: 'ocr',
  };
}

/**
 * Lazy-loads tesseract.js ONLY when invoked so the initial app bundle stays lean.
 */
export async function extractUpiFromImage(fileOrBlob) {
  if (!fileOrBlob) {
    throw new Error('Choose or paste a screenshot image first.');
  }

  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng');
  try {
    const result = await worker.recognize(fileOrBlob);
    const rawText = result?.data?.text || '';
    const confidence = Number.isFinite(result?.data?.confidence)
      ? Math.round(result.data.confidence)
      : null;

    const today = todayInTz(new Date(), 'Asia/Kolkata');
    const parsed = parseUpiOcrText(rawText, today);
    let dedupe_hash = null;
    if (parsed.utr && typeof computeUtrDedupeKey === 'function') {
      dedupe_hash = await computeUtrDedupeKey(parsed.utr);
    }

    return {
      ...parsed,
      dedupe_hash,
      confidence,
      rawText,
    };
  } finally {
    await worker.terminate();
  }
}

async function decodeImageSource(fileOrBlob) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(fileOrBlob);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement for Safari/older browsers.
    }
  }

  const tempUrl = URL.createObjectURL(fileOrBlob);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file'));
      el.src = tempUrl;
    });
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => URL.revokeObjectURL(tempUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(tempUrl);
    throw err;
  }
}

/**
 * Downscales an image File/Blob to a <= 512 KB (default <= 500 KB) JPEG data URL
 * for opt-in Gemini Vision fallback (POST /api/money/scan).
 */
export async function downscaleImageToDataUrl(fileOrBlob, maxBytes = 500 * 1024) {
  if (!fileOrBlob) {
    throw new Error('Image file is required.');
  }

  const hardLimit = Math.min(maxBytes, 512 * 1024);
  const decoded = await decodeImageSource(fileOrBlob);
  const canvas = document.createElement('canvas');

  try {
    const { source, width, height } = decoded;
    if (!width || !height) {
      throw new Error('Could not read image dimensions.');
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas is unavailable for image compression.');
    }

    const maxDims = [1440, 1080, 800, 600, 440];
    const qualities = [0.84, 0.72, 0.58, 0.44, 0.32];
    let smallestDataUrl = '';

    for (const maxDim of maxDims) {
      const scale = Math.min(1, maxDim / Math.max(width, height));
      const targetW = Math.max(1, Math.round(width * scale));
      const targetH = Math.max(1, Math.round(height * scale));
      canvas.width = targetW;
      canvas.height = targetH;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(source, 0, 0, targetW, targetH);

      for (const quality of qualities) {
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (!smallestDataUrl || dataUrl.length < smallestDataUrl.length) {
          smallestDataUrl = dataUrl;
        }
        if (dataUrl.length <= hardLimit) {
          return dataUrl;
        }
      }
    }

    if (!smallestDataUrl) {
      throw new Error('Could not compress image.');
    }
    return smallestDataUrl;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    decoded.cleanup();
  }
}
