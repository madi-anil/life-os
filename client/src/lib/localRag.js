import {
  OFFLINE_DB_NAME,
  OFFLINE_DB_VERSION,
  OFFLINE_STORES,
  classifyHybridIntent,
  searchOkfBundle,
} from '@life-os/shared';
import okfBundleData from '../data/okfBundle.json';
import { getOkfBundle, putOkfBundle } from './offlineDb.js';

const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'about',
  'can',
  'do',
  'does',
  'for',
  'from',
  'how',
  'i',
  'in',
  'is',
  'me',
  'my',
  'of',
  'on',
  'or',
  'should',
  'the',
  'this',
  'to',
  'what',
  'where',
  'which',
  'why',
  'with',
]);

const SENSITIVE_KEY_RE =
  /^(?:pin_hash|encrypted_private|passcode_hash|gemini_api_key|admin_passcode|database_url(?:_direct)?|passcode_pepper|tsvector|search_tsv|session_version|password|token|secret|auth|vite_[a-z0-9_]+)$/i;

const INTERNAL_TOKEN_RE =
  /\b(?:pin_hash|encrypted_private|passcode_hash|gemini_api_key|admin_passcode|database_url(?:_direct)?|passcode_pepper|tsvector|search_tsv|session_version|local-fallback|vite_[a-z0-9_]+|firebase|antigravity)\b|(?<![A-Za-z0-9])\.env(?:\.[a-z0-9_-]+)?(?![A-Za-z0-9])|(?<![A-Za-z0-9])\.okf(?:\/[^\s),.;:]*)?/gi;

const INTERNAL_PATH_RE =
  /(?:[A-Za-z]:\\[^\s),.;:]+|\b(?:server|client|shared|scripts|e2e)\/[A-Za-z0-9._/-]+\b)/g;

const NESTED_ARRAY_KEYS = [
  'items',
  'tasks',
  'entries',
  'expenses',
  'habits',
  'goals',
  'events',
  'contacts',
  'forms',
  'notes',
  'docs',
  'results',
  'records',
  'importantDays',
  'important_days',
  'wrapUps',
  'eveningWrapUps',
];

const TEXT_FIELDS = [
  'content',
  'notes',
  'note',
  'description',
  'summary',
  'text',
  'body',
  'counter_goal',
  'reflection_note',
  'tomorrow_focus',
  'custom_nudge',
  'brand',
  'relation',
  'category',
  'area',
];

const DATE_FIELDS = [
  'entry_date',
  'task_date',
  'event_date',
  'spent_on',
  'day_date',
  'due_date',
  'date',
];

const MAX_EXTRACTED_RECORDS = 500;
const BM25_K1 = 1.2;
const BM25_B = 0.75;

function sanitizeText(raw) {
  if (raw === null || raw === undefined) return '';
  return String(raw)
    .replace(INTERNAL_TOKEN_RE, '')
    .replace(INTERNAL_PATH_RE, '')
    .replace(/\(\s*[,;/\s]*\)/g, '')
    .replace(/`+\s*`+/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function buildCleanSnippet(raw, maxLen = 220) {
  const cleaned = sanitizeText(String(raw ?? '').replace(/\s+/g, ' '));
  if (cleaned.length <= maxLen) return cleaned;
  const slice = cleaned.slice(0, maxLen - 1);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace > Math.floor(maxLen * 0.6) ? slice.slice(0, lastSpace) : slice;
  return `${cut.trimEnd()}…`;
}

function tokenize(text) {
  const cleaned = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (!cleaned) return [];
  const rawTokens = cleaned.split(/\s+/).filter(Boolean);
  const filtered = rawTokens.filter((tok) => tok.length >= 2 && !STOP_WORDS.has(tok));
  return filtered.length > 0 ? filtered : rawTokens;
}

async function loadCachedOkfBundle() {
  const cached = await getOkfBundle();
  if (Array.isArray(cached) && cached.length > 0) {
    return cached;
  }

  const bundle = Array.isArray(okfBundleData) ? okfBundleData : [];
  if (bundle.length > 0) {
    await putOkfBundle(bundle);
  }
  return bundle;
}

async function readAllApiCacheEntries() {
  if (typeof globalThis === 'undefined' || !globalThis.indexedDB) {
    return [];
  }

  // Ensure offlineDb creates all object stores at v1 before opening directly.
  await getOkfBundle();

  return new Promise((resolve) => {
    let request;
    try {
      request = globalThis.indexedDB.open(OFFLINE_DB_NAME, OFFLINE_DB_VERSION);
    } catch {
      resolve([]);
      return;
    }

    request.onerror = () => resolve([]);
    request.onblocked = () => resolve([]);
    request.onsuccess = () => {
      const db = request.result;
      const done = (rows) => {
        try {
          db.close();
        } catch {
          // Ignore close errors.
        }
        resolve(rows);
      };
      try {
        if (!db.objectStoreNames.contains(OFFLINE_STORES.API_CACHE)) {
          done([]);
          return;
        }
        const tx = db.transaction(OFFLINE_STORES.API_CACHE, 'readonly');
        const store = tx.objectStore(OFFLINE_STORES.API_CACHE);
        const getAllReq = store.getAll();
        getAllReq.onsuccess = () => done(Array.isArray(getAllReq.result) ? getAllReq.result : []);
        getAllReq.onerror = () => done([]);
        tx.onabort = () => done([]);
      } catch {
        done([]);
      }
    };
  });
}

function flattenRecordObject(item, fallbackLabel, seen, output) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return;
  if (output.length >= MAX_EXTRACTED_RECORDS) return;

  const titleRaw = item.title || item.name || item.label || fallbackLabel || 'Saved record';
  const parts = [];

  for (const field of TEXT_FIELDS) {
    if (SENSITIVE_KEY_RE.test(field)) continue;
    const value = item[field];
    if (typeof value === 'string' && value.trim()) {
      parts.push(value.trim());
    }
  }

  if (Array.isArray(item.fields)) {
    for (const pair of item.fields.slice(0, 15)) {
      if (pair && typeof pair === 'object') {
        const k = typeof pair.key === 'string' ? pair.key.trim() : '';
        const v = typeof pair.value === 'string' ? pair.value.trim() : '';
        if (k && !SENSITIVE_KEY_RE.test(k) && v) {
          parts.push(`${k}: ${v}`);
        }
      }
    }
  }

  if (typeof item.amount === 'number' && Number.isFinite(item.amount)) {
    parts.push(`Amount ${item.amount}`);
  }

  let datePart = '';
  for (const field of DATE_FIELDS) {
    if (typeof item[field] === 'string' && item[field].trim()) {
      datePart = item[field].trim().slice(0, 10);
      break;
    }
  }

  const title = sanitizeText(datePart && !String(titleRaw).includes(datePart) ? `${titleRaw} (${datePart})` : titleRaw);
  const content = sanitizeText(parts.join(' · '));
  if (!title && !content) return;
  if (!content && title === 'Saved record') return;

  const dedupeKey = `${title.toLowerCase()}::${content.toLowerCase().slice(0, 120)}`;
  if (seen.has(dedupeKey)) return;
  seen.add(dedupeKey);

  output.push({
    title: title || 'Saved record',
    content,
  });
}

function collectFromPayload(payload, labelHint, seen, output, depth = 0) {
  if (!payload || depth > 3 || output.length >= MAX_EXTRACTED_RECORDS) return;

  if (Array.isArray(payload)) {
    for (const item of payload) {
      if (output.length >= MAX_EXTRACTED_RECORDS) break;
      flattenRecordObject(item, labelHint, seen, output);
    }
    return;
  }

  if (typeof payload !== 'object') return;

  const hasDirectText =
    typeof payload.title === 'string' ||
    typeof payload.name === 'string' ||
    typeof payload.content === 'string' ||
    typeof payload.notes === 'string';

  if (hasDirectText) {
    flattenRecordObject(payload, labelHint, seen, output);
  }

  for (const key of NESTED_ARRAY_KEYS) {
    if (SENSITIVE_KEY_RE.test(key)) continue;
    if (Array.isArray(payload[key])) {
      collectFromPayload(payload[key], key, seen, output, depth + 1);
    }
  }
}

function gatherLocalRecords(cacheEntries, extraRecords) {
  const seen = new Set();
  const records = [];

  if (Array.isArray(extraRecords)) {
    collectFromPayload(extraRecords, 'Saved record', seen, records, 0);
  }

  if (Array.isArray(cacheEntries)) {
    for (const entry of cacheEntries) {
      if (records.length >= MAX_EXTRACTED_RECORDS) break;
      if (!entry || typeof entry !== 'object') continue;
      if (typeof entry.key === 'string' && /auth|session|login|token|moderator|admin/i.test(entry.key)) {
        continue;
      }
      collectFromPayload(entry.data, 'Saved record', seen, records, 0);
    }
  }

  return records;
}

function scoreRecordsBm25(records, query, limit) {
  const queryTerms = [...new Set(tokenize(query))];
  if (records.length === 0 || queryTerms.length === 0) return [];

  const docs = records.map((rec) => {
    const titleTokens = tokenize(rec.title);
    const bodyTokens = tokenize(rec.content);
    const termFreq = new Map();

    for (const tok of titleTokens) {
      termFreq.set(tok, (termFreq.get(tok) || 0) + 2.5);
    }
    for (const tok of bodyTokens) {
      termFreq.set(tok, (termFreq.get(tok) || 0) + 1);
    }

    const docLength = titleTokens.length * 2.5 + bodyTokens.length;
    return {
      rec,
      termFreq,
      docLength: Math.max(1, docLength),
    };
  });

  const avgDocLength = docs.reduce((sum, doc) => sum + doc.docLength, 0) / docs.length;
  const docCount = docs.length;
  const idfMap = new Map();

  for (const term of queryTerms) {
    let df = 0;
    for (const doc of docs) {
      if (doc.termFreq.has(term)) df += 1;
    }
    if (df > 0) {
      idfMap.set(term, Math.log(1 + (docCount - df + 0.5) / (df + 0.5)));
    }
  }

  const ranked = [];
  for (const doc of docs) {
    let score = 0;
    for (const term of queryTerms) {
      const tf = doc.termFreq.get(term);
      const idf = idfMap.get(term);
      if (!tf || !idf) continue;
      const denom = tf + BM25_K1 * (1 - BM25_B + BM25_B * (doc.docLength / avgDocLength));
      score += idf * ((tf * (BM25_K1 + 1)) / denom);
    }
    if (score <= 0) continue;
    ranked.push({
      kind: 'record',
      title: doc.rec.title,
      snippet: buildCleanSnippet(doc.rec.content || doc.rec.title),
      score: Math.round(score * 1000) / 1000,
    });
  }

  ranked.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.title.localeCompare(b.title);
  });

  return ranked.slice(0, limit).map(({ kind, title, snippet }) => ({
    kind,
    title,
    snippet,
  }));
}

function buildOfflineAnswer({ guideSources, recordSources, routeUsed }) {
  const parts = [];

  if (guideSources.length > 0) {
    const summary = guideSources
      .slice(0, 3)
      .map((src) => (src.snippet ? `${src.title}: ${src.snippet}` : src.title))
      .join(' ');
    parts.push(`From your guides: ${summary}`);
  }

  if (recordSources.length > 0) {
    const summary = recordSources
      .slice(0, 3)
      .map((src) => (src.snippet ? `${src.title}: ${src.snippet}` : src.title))
      .join(' ');
    parts.push(`From your saved records: ${summary}`);
  }

  if (parts.length === 0) {
    if (routeUsed === 'RAG_ONLY') {
      return 'No matching saved records were found on this device yet. Try a different keyword or reconnect to search your full account.';
    }
    if (routeUsed === 'OKF_ONLY') {
      return 'No matching guide entry was found for that question. Try asking about the 2027 Tracker, Vision Studio, Money, Wardrobe, or Board limits.';
    }
    return 'No matching offline guide or saved device records were found yet. Try a shorter keyword or reconnect for full search.';
  }

  return sanitizeText(parts.join('\n\n'));
}

/**
 * Offline hybrid search over the bundled product guide (lazily cached into `life_os_offline_v1`
 * `okf_cache`) plus cached personal records in `api_cache` and optional in-memory records.
 * Returns sanitized `{ answer, routeUsed, sources }`.
 */
export async function queryLocalRag(query, { limit = 5, extraRecords = [] } = {}) {
  const cleanQuery = String(query ?? '').trim();
  const safeLimit = Math.max(
    1,
    Math.min(10, Number.isFinite(Number(limit)) ? Math.floor(Number(limit)) : 5),
  );
  const routeUsed = classifyHybridIntent(cleanQuery);

  let guideSources = [];
  if (routeUsed === 'OKF_ONLY' || routeUsed === 'HYBRID_BLEND') {
    const bundle = await loadCachedOkfBundle();
    const hits = searchOkfBundle(bundle, cleanQuery, { limit: safeLimit });
    guideSources = hits
      .map((hit) => ({
        kind: 'guide',
        title: sanitizeText(hit.title || 'Guide'),
        snippet: buildCleanSnippet(hit.snippet || hit.description || ''),
      }))
      .filter((src) => src.title || src.snippet);
  }

  let recordSources = [];
  if (routeUsed === 'RAG_ONLY' || routeUsed === 'HYBRID_BLEND') {
    const cacheEntries = await readAllApiCacheEntries();
    const localRecords = gatherLocalRecords(cacheEntries, extraRecords);
    recordSources = scoreRecordsBm25(localRecords, cleanQuery, safeLimit).filter(
      (src) => src.title || src.snippet,
    );
  }

  const sources = [...guideSources, ...recordSources];
  const answer = buildOfflineAnswer({ guideSources, recordSources, routeUsed });

  return { answer, routeUsed, sources };
}
