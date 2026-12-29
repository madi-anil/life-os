/**
 * Hybrid intent router and privacy-safe context merger for 2027 Life-OS.
 * Zero external dependencies; routes between product guides and personal records.
 */

const OKF_SIGNAL_RE =
  /\b(rule|rules|formula|formulas|weight|weights|weighted|grade|grades|grading|tier|tiers|schema|schemas|contract|contracts|migration|migrations|blueprint|how\s+to|how\s+does|how\s+do|how\s+is|explain|where\s+is|navigate|navigation|route|routes|menu|tab|tabs|export|exports|a2|9:16|wip\s*limit|transition|transitions|policy|runbook|qa|gate|gates|indexeddb|offline\s+store|feature\s+flag|feature\s+flags|flag|flags|default|defaults|scorecard|calculation|calculate|calculated|threshold|green\s+day|capped|uncapped|protected|undo|taxonomy|duplicate\s+guard|cpw|cost\s+per\s+wear|closet\s+ghost|closet\s+ghosts|trip\s+packer|packing\s+list|vision\s+coach|north\s+star|have\s+do\s+be|sync\s+vault|behind|outfit|outfits|styling|style|dice\s+shuffle|career)\b/i;

const RAG_SIGNAL_RE =
  /\b(my\s+diary|my\s+note|my\s+notes|my\s+task|my\s+tasks|my\s+expense|my\s+expenses|my\s+spend|my\s+spending|my\s+closet|my\s+wardrobe|my\s+outfit|my\s+outfits|my\s+goal|my\s+goals|my\s+habit|my\s+habits|my\s+ick|my\s+icks|my\s+event|my\s+events|my\s+contact|my\s+contacts|my\s+form|my\s+forms|my\s+day|my\s+score|my\s+tracker|my\s+mood|my\s+progress|my\s+streak|my\s+week|my\s+month|my\s+budget|my\s+bill|my\s+bills|my\s+birthday|my\s+anniversary|my\s+important\s+day|my\s+important\s+days|my\s+history|my\s+records|last\s+month|last\s+week|last\s+year|yesterday|today|this\s+week|this\s+month|i\s+wrote|i\s+spent|i\s+bought|i\s+logged|i\s+said|i\s+added|i\s+ate|i\s+did|i\s+missed|i\s+completed|i\s+wear|i\s+own|do\s+i\s+own|do\s+i\s+have|what\s+did\s+i|when\s+did\s+i|how\s+much\s+did\s+i|who\s+is\s+in\s+my|what\s+tasks|show\s+tasks|pending\s+tasks|remind\s+me)\b/i;

const SENSITIVE_KEY_NAMES = Object.freeze([
  'pin_hash',
  'encrypted_private',
  'passcode_hash',
  'GEMINI_API_KEY',
  'ADMIN_PASSCODE',
  'DATABASE_URL',
  'DATABASE_URL_DIRECT',
  'PASSCODE_PEPPER',
  '.env',
  'tsvector',
  'search_tsv',
  'session_version',
  'password',
  'local-fallback',
  '.okf',
]);

const SENSITIVE_KEY_SET = new Set(SENSITIVE_KEY_NAMES.map((k) => k.toLowerCase()));

const SENSITIVE_PAIR_RE =
  /(?:"?(?:pin_hash|encrypted_private|passcode_hash|gemini_api_key|admin_passcode|database_url(?:_direct)?|passcode_pepper|tsvector|search_tsv|session_version|password|vite_[a-z0-9_]+)"?\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s,;}]+))/gi;

const SENSITIVE_TOKEN_RE =
  /\b(?:pin_hash|encrypted_private|passcode_hash|gemini_api_key|admin_passcode|database_url(?:_direct)?|passcode_pepper|tsvector|search_tsv|local-fallback|vite_[a-z0-9_]+)\b|(?<![A-Za-z0-9])\.env(?:\.[a-z0-9_-]+)?(?![A-Za-z0-9])|(?<![A-Za-z0-9])\.okf(?:\/[^\s)]*)?/gi;

/**
 * Classifies a natural-language query into guide-only, personal-records-only,
 * or blended hybrid retrieval.
 */
export function classifyHybridIntent(query) {
  const text = String(query || '').trim();
  if (!text) return 'OKF_ONLY';

  const hasOkf = OKF_SIGNAL_RE.test(text);
  const hasRag = RAG_SIGNAL_RE.test(text);

  if (hasOkf && hasRag) return 'HYBRID_BLEND';
  if (hasOkf) return 'OKF_ONLY';
  if (hasRag) return 'RAG_ONLY';
  return 'HYBRID_BLEND';
}

function sanitizeText(raw) {
  if (raw === null || raw === undefined) return '';
  let text = String(raw);
  text = text.replace(SENSITIVE_PAIR_RE, '');
  text = text.replace(SENSITIVE_TOKEN_RE, '');
  text = text.replace(/\s{2,}/g, ' ').replace(/\s+([,.;:])/g, '$1').trim();
  return text;
}

function stripSensitiveObjectKeys(record) {
  if (!record || typeof record !== 'object') return {};
  const clean = {};
  for (const [key, value] of Object.entries(record)) {
    const lowerKey = key.toLowerCase();
    if (
      SENSITIVE_KEY_SET.has(lowerKey) ||
      lowerKey.startsWith('vite_') ||
      lowerKey === '__proto__' ||
      lowerKey === 'constructor' ||
      lowerKey === 'prototype'
    ) {
      continue;
    }
    clean[key] = value;
  }
  return clean;
}

function formatOkfLine(hit) {
  if (!hit) return '';
  if (typeof hit === 'string') {
    const body = sanitizeText(hit);
    return body ? `- ${body}` : '';
  }
  const clean = stripSensitiveObjectKeys(hit);
  const title = sanitizeText(clean.title || clean.type || 'Guide');
  const content = sanitizeText(clean.snippet || clean.description || clean.body || '');
  if (!content && !title) return '';
  return content ? `- **${title}**: ${content}` : `- **${title}**`;
}

function formatRagLine(hit) {
  if (!hit) return '';
  if (typeof hit === 'string') {
    const body = sanitizeText(hit);
    return body ? `- ${body}` : '';
  }
  const clean = stripSensitiveObjectKeys(hit);
  const label = sanitizeText(clean.title || clean.source || clean.entityType || clean.type || 'Record');
  const datePart = sanitizeText(clean.date || clean.entry_date || clean.task_date || clean.spent_on || '');
  const content = sanitizeText(
    clean.snippet || clean.content || clean.summary || clean.notes || clean.note || clean.text || '',
  );
  const heading = datePart ? `${label} (${datePart})` : label;
  if (!content && !heading) return '';
  return content ? `- **${heading}**: ${content}` : `- **${heading}**`;
}

function truncateCleanly(text, limit) {
  if (limit <= 0) return '';
  if (text.length <= limit) return text;
  if (limit === 1) return '…';
  const slice = text.slice(0, limit - 1);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace > Math.floor(limit * 0.6) ? slice.slice(0, lastSpace) : slice;
  return `${cut.trimEnd()}…`;
}

function buildSection(header, lines, budget) {
  if (lines.length === 0 || budget <= 0) return '';
  if (budget <= header.length + 2) return '';

  const parts = [header];
  let used = header.length;

  for (const line of lines) {
    const separatorLen = 1;
    const remaining = budget - used - separatorLen;
    if (remaining <= 0) break;

    if (line.length <= remaining) {
      parts.push(line);
      used += separatorLen + line.length;
    } else if (parts.length === 1 && remaining >= 12) {
      parts.push(truncateCleanly(line, remaining));
      break;
    } else {
      break;
    }
  }

  return parts.length > 1 ? parts.join('\n') : '';
}

/**
 * Merges static product guide hits first and personal record snippets second,
 * strips sensitive/internal keys and tokens, and caps output cleanly at maxChars.
 */
export function mergeHybridContext({ okfHits = [], ragHits = [], maxChars = 4000 } = {}) {
  const cap = Number.isFinite(Number(maxChars)) ? Math.max(0, Math.floor(Number(maxChars))) : 4000;
  if (cap === 0) return '';

  const guideLines = (Array.isArray(okfHits) ? okfHits : [])
    .map(formatOkfLine)
    .filter(Boolean);
  const recordLines = (Array.isArray(ragHits) ? ragHits : [])
    .map(formatRagLine)
    .filter(Boolean);

  if (guideLines.length === 0 && recordLines.length === 0) return '';

  const guideHeader = '## Guide';
  const recordsHeader = '## Your Records';

  if (recordLines.length === 0) {
    const onlyGuide = buildSection(guideHeader, guideLines, cap);
    return truncateCleanly(onlyGuide, cap);
  }

  if (guideLines.length === 0) {
    const onlyRecords = buildSection(recordsHeader, recordLines, cap);
    return truncateCleanly(onlyRecords, cap);
  }

  const joiner = '\n\n';
  const guideReserve = Math.min(cap, Math.max(Math.floor(cap * 0.6), Math.min(cap, 80)));
  let guideSection = buildSection(guideHeader, guideLines, guideReserve);

  if (!guideSection) {
    const fallbackGuide = buildSection(guideHeader, guideLines, cap);
    return truncateCleanly(fallbackGuide, cap);
  }

  const remainingForRecords = cap - guideSection.length - joiner.length;
  const recordsSection = buildSection(recordsHeader, recordLines, remainingForRecords);

  if (!recordsSection) {
    // Allow guide to use full budget when remaining room cannot fit the records section cleanly.
    guideSection = buildSection(guideHeader, guideLines, cap);
    return truncateCleanly(guideSection, cap);
  }

  const combined = `${guideSection}${joiner}${recordsSection}`;
  return truncateCleanly(combined, cap);
}
