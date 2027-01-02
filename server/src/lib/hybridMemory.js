import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  classifyHybridIntent,
  mergeHybridContext,
  parseOkfDocument,
  searchOkfBundle,
} from '@life-os/shared';
import { generateTextWithProvider, resolveUserAiRuntime } from '../services/aiProvider.js';
import { getGeminiApiKey, runHeliumInteraction } from '../services/geminiClient.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_OKF_DIR = path.resolve(__dirname, '../../../.okf');
const GEMINI_TIMEOUT_MS = 20000;

const okfBundleCache = new Map();

const INTERNAL_TOKEN_RE =
  /\b(?:pin_hash|encrypted_private|passcode_hash|gemini_api_key|admin_passcode|database_url(?:_direct)?|passcode_pepper|tsvector|search_tsv|session_version|local-fallback|vite_[a-z0-9_]+|firebase|antigravity)\b|(?<![A-Za-z0-9])\.env(?:\.[a-z0-9_-]+)?(?![A-Za-z0-9])|(?<![A-Za-z0-9])\.okf(?:\/[^\s),.;:]*)?/gi;

const INTERNAL_PATH_RE =
  /(?:[A-Za-z]:\\[^\s),.;:]+|\b(?:server|client|shared|scripts|e2e)\/[A-Za-z0-9._/-]+\b)/g;

function sanitizeOutputText(raw) {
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
  const cleaned = sanitizeOutputText(String(raw ?? '').replace(/\s+/g, ' '));
  if (cleaned.length <= maxLen) return cleaned;
  const slice = cleaned.slice(0, maxLen - 1);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace > Math.floor(maxLen * 0.6) ? slice.slice(0, lastSpace) : slice;
  return `${cut.trimEnd()}…`;
}

function collectMarkdownFiles(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }

  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectMarkdownFiles(fullPath));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
      files.push(fullPath);
    }
  }
  return files.sort((a, b) => a.localeCompare(b));
}

/**
 * Lazily reads and parses markdown knowledge documents from `okfDir` once and caches in memory.
 * Returns an empty array if the directory is missing or unreadable; skips non-OKF markdown files.
 */
export function loadOkfBundle(okfDir = DEFAULT_OKF_DIR) {
  const resolvedDir = path.resolve(okfDir || DEFAULT_OKF_DIR);
  if (okfBundleCache.has(resolvedDir)) {
    return okfBundleCache.get(resolvedDir);
  }

  let stat;
  try {
    stat = fs.statSync(resolvedDir);
  } catch {
    okfBundleCache.set(resolvedDir, []);
    return [];
  }

  if (!stat.isDirectory()) {
    okfBundleCache.set(resolvedDir, []);
    return [];
  }

  const files = collectMarkdownFiles(resolvedDir);
  const docs = [];

  for (const filePath of files) {
    try {
      const raw = fs.readFileSync(filePath, 'utf8');
      const relPath = `/${path.relative(resolvedDir, filePath).split(path.sep).join('/')}`;
      const doc = parseOkfDocument(raw, relPath);
      if (doc) docs.push(doc);
    } catch {
      // Skip unreadable individual files gracefully.
    }
  }

  docs.sort((a, b) => a.path.localeCompare(b.path));
  okfBundleCache.set(resolvedDir, docs);
  return docs;
}

/**
 * Inserts or updates a user-scoped searchable record in `rag_documents`.
 */
export async function upsertRagDocument(
  pool,
  userId,
  { sourceType, sourceId, title = '', content = '', metadata = {} },
) {
  if (!pool || !userId || !sourceType || sourceId === undefined || sourceId === null) {
    return null;
  }

  const safeMetadata =
    metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? metadata : {};

  const { rows } = await pool.query(
    `INSERT INTO rag_documents (user_id, source_type, source_id, title, content, metadata, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, now())
     ON CONFLICT (user_id, source_type, source_id)
     DO UPDATE SET
       title = EXCLUDED.title,
       content = EXCLUDED.content,
       metadata = EXCLUDED.metadata,
       updated_at = now()
     RETURNING id, user_id, source_type, source_id, title, updated_at`,
    [
      userId,
      String(sourceType),
      String(sourceId),
      String(title ?? ''),
      String(content ?? ''),
      JSON.stringify(safeMetadata),
    ],
  );

  return rows[0] ?? null;
}

/**
 * Deletes a single user-scoped searchable record from `rag_documents`.
 */
export async function deleteRagDocument(pool, userId, sourceType, sourceId) {
  if (!pool || !userId || !sourceType || sourceId === undefined || sourceId === null) {
    return 0;
  }

  const result = await pool.query(
    `DELETE FROM rag_documents
     WHERE user_id = $1 AND source_type = $2 AND source_id = $3`,
    [userId, String(sourceType), String(sourceId)],
  );

  return result?.rowCount ?? 0;
}

/**
 * Searches personal records in `rag_documents`, strictly scoped to `userId`.
 * Ranks by phrase/text rank plus a lightweight recency boost.
 */
export async function searchUserRag(pool, userId, query, limit = 5) {
  const cleanQuery = String(query ?? '').trim();
  if (!pool || !userId || !cleanQuery) {
    return [];
  }

  const safeLimit = Math.max(
    1,
    Math.min(20, Number.isFinite(Number(limit)) ? Math.floor(Number(limit)) : 5),
  );

  const { rows } = await pool.query(
    `SELECT source_type,
            source_id,
            title,
            LEFT(content, 280) AS snippet,
            updated_at,
            (
              ts_rank_cd(search_tsv, plainto_tsquery('english', $2))
              + CASE
                  WHEN updated_at >= now() - interval '7 days' THEN 0.25
                  WHEN updated_at >= now() - interval '30 days' THEN 0.1
                  ELSE 0
                END
            )::float8 AS score
     FROM rag_documents
     WHERE user_id = $1
       AND search_tsv @@ plainto_tsquery('english', $2)
     ORDER BY score DESC, updated_at DESC
     LIMIT $3`,
    [userId, cleanQuery, safeLimit],
  );

  return (Array.isArray(rows) ? rows : []).map((row) => ({
    sourceType: row.source_type,
    sourceId: row.source_id,
    title: sanitizeOutputText(row.title || 'Saved record'),
    snippet: buildCleanSnippet(row.snippet || ''),
    updatedAt:
      row.updated_at instanceof Date ? row.updated_at.toISOString() : (row.updated_at ?? null),
    score: Number.isFinite(Number(row.score)) ? Math.round(Number(row.score) * 10000) / 10000 : 0,
  }));
}

function buildDeterministicSummary({ guideSources, recordSources, routeUsed }) {
  const parts = [];

  if (guideSources.length > 0) {
    const lines = guideSources
      .slice(0, 3)
      .map((src) => (src.snippet ? `${src.title}: ${src.snippet}` : src.title));
    parts.push(`From your guides: ${lines.join(' ')}`);
  }

  if (recordSources.length > 0) {
    const lines = recordSources
      .slice(0, 3)
      .map((src) => (src.snippet ? `${src.title}: ${src.snippet}` : src.title));
    parts.push(`From your saved records: ${lines.join(' ')}`);
  }

  if (parts.length === 0) {
    if (routeUsed === 'RAG_ONLY') {
      return 'No matching personal records were found yet. Try another keyword from your diary, tasks, notes, wardrobe, or expenses.';
    }
    if (routeUsed === 'OKF_ONLY') {
      return 'No matching guide entry was found for that question. Try asking about the 2027 Tracker, Vision Studio, Money, Wardrobe, or Blueprint setup.';
    }
    return 'No matching guides or personal records were found yet. Try a shorter keyword or ask about a specific feature or saved note.';
  }

  return sanitizeOutputText(parts.join('\n\n'));
}

async function generateWithGemini({ config, query, mergedContext }) {
  const prompt = [
    'You are the calm, practical assistant inside 2027 Life-OS.',
    'Answer concisely using only the provided Guide and Your Records context below.',
    'Never mention internal filenames, configuration keys, environment variables, database internals, or fallback tokens.',
    'If the context does not contain enough information, state that calmly and suggest what to check next.',
    '',
    `Question: ${query}`,
    '',
    mergedContext,
  ].join('\n');

  const rawText = await runHeliumInteraction({
    config,
    input: prompt,
    timeoutMs: GEMINI_TIMEOUT_MS,
  });
  return sanitizeOutputText(rawText);
}

/**
 * Answers a natural-language query using intent routing across product guides and
 * strictly user-scoped personal records. Returns sanitized `{ answer, routeUsed, sources }`.
 */
export async function answerHybridQuery({
  pool = null,
  config = {},
  userId,
  query,
  limit = 5,
  okfDir = DEFAULT_OKF_DIR,
} = {}) {
  const cleanQuery = String(query ?? '').trim();
  const safeLimit = Math.max(
    1,
    Math.min(10, Number.isFinite(Number(limit)) ? Math.floor(Number(limit)) : 5),
  );
  const routeUsed = classifyHybridIntent(cleanQuery);

  let okfHits = [];
  if (routeUsed === 'OKF_ONLY' || routeUsed === 'HYBRID_BLEND') {
    const bundle = loadOkfBundle(okfDir);
    okfHits = searchOkfBundle(bundle, cleanQuery, { limit: safeLimit });
  }

  let ragHits = [];
  if ((routeUsed === 'RAG_ONLY' || routeUsed === 'HYBRID_BLEND') && pool && userId) {
    try {
      ragHits = await searchUserRag(pool, userId, cleanQuery, safeLimit);
    } catch {
      ragHits = [];
    }
  }

  const mergedContext = mergeHybridContext({ okfHits, ragHits, maxChars: 4000 });

  const guideSources = okfHits.map((hit) => ({
    kind: 'guide',
    title: sanitizeOutputText(hit.title || 'Guide'),
    snippet: buildCleanSnippet(hit.snippet || hit.description || ''),
  }));

  const recordSources = ragHits.map((hit) => ({
    kind: 'record',
    title: sanitizeOutputText(hit.title || 'Saved record'),
    snippet: buildCleanSnippet(hit.snippet || ''),
  }));

  const sources = [...guideSources, ...recordSources].filter((src) => src.title || src.snippet);
  if (mergedContext) {
    try {
      const runtime = pool && userId ? await resolveUserAiRuntime(pool, config, userId) : { activeProvider: null };
      if (runtime.activeProvider) {
        const prompt = [
          'You are the calm, practical assistant inside 2027 Life-OS.',
          'Answer concisely using only the provided Guide and Your Records context below.',
          'Never mention internal filenames, configuration keys, environment variables, database internals, or fallback tokens.',
          'If the context does not contain enough information, state that calmly and suggest what to check next.',
          '',
          `Question: ${cleanQuery}`,
          '',
          mergedContext,
        ].join('\n');
        const out = await generateTextWithProvider({
          providerConfig: runtime.activeProvider,
          prompt,
          timeoutMs: GEMINI_TIMEOUT_MS,
        });
        const clean = sanitizeOutputText(out.text);
        if (clean) {
          return { answer: clean, routeUsed, sources };
        }
      } else if (getGeminiApiKey(config)) {
        const answer = await generateWithGemini({ config, query: cleanQuery, mergedContext });
        if (answer) {
          return { answer, routeUsed, sources };
        }
      }
    } catch {
      // Degrade cleanly to deterministic summary below.
    }
  }

  const answer = buildDeterministicSummary({ guideSources, recordSources, routeUsed });
  return { answer, routeUsed, sources };
}
