import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  classifyHybridIntent,
  mergeHybridContext,
  parseOkfDocument,
  searchOkfBundle,
} from '@life-os/shared';
import { loadOkfBundle } from '../../src/lib/hybridMemory.js';
import { createAiRouter } from '../../src/routes/ai.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../..');
const OKF_DIR = path.join(REPO_ROOT, '.okf');

function collectMarkdownFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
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

function createMockRagPool(seedDocs = []) {
  const queryLog = [];
  const docs = seedDocs.map((doc) => ({ ...doc }));

  return {
    queryLog,
    async query(sql, params = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      queryLog.push({ sql: normalized, params });

      if (normalized.includes('FROM rag_documents') && normalized.includes('WHERE user_id = $1')) {
        const userId = params[0];
        const term = String(params[1] || '').toLowerCase();
        const limit = Number(params[2]) || 5;
        const tokens = term
          .replace(/[^a-z0-9]+/g, ' ')
          .split(/\s+/)
          .filter((tok) => tok.length >= 2);

        const matches = docs
          .filter((doc) => doc.user_id === userId)
          .filter((doc) => {
            const hay = `${doc.title} ${doc.content}`.toLowerCase();
            return tokens.length === 0 || tokens.some((tok) => hay.includes(tok));
          })
          .slice(0, limit)
          .map((doc) => ({
            source_type: doc.source_type,
            source_id: doc.source_id,
            title: doc.title,
            snippet: doc.content.slice(0, 280),
            updated_at: doc.updated_at || '2026-12-29T00:00:00.000Z',
            score: 0.9,
          }));

        return { rows: matches, rowCount: matches.length };
      }

      throw new Error(`Unexpected SQL in mock RAG pool: ${normalized}`);
    },
  };
}

function buildAiApp({ pool, config = { geminiApiKey: '' }, requireAuth } = {}) {
  const app = express();
  app.use(express.json());
  app.use('/api/ai', createAiRouter({ config, pool, requireAuth }));
  return app;
}

describe('Stages 6 & 7 — OKF v0.3, Hybrid Intent Router & /api/ai/hybrid-query', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  describe('parseOkfDocument', () => {
    it('parses YAML frontmatter, RFC 3339 freshness, and /bundle-relative links', () => {
      const sample = [
        '---',
        'okf_version: "0.3"',
        'type: module',
        'title: "Tracker 2027"',
        'description: "Weighted scoring rules"',
        'tags: [tracker, scoring, "daily-wins"]',
        'resource: /modules/tracker-2027.md',
        'generated:',
        '  at: "2026-12-20T10:00:00Z"',
        '  by: "life-os-docs"',
        'stale_after: "2027-06-01T00:00:00Z"',
        '---',
        '',
        '# Tracker 2027',
        '',
        'See [Blueprint](/contracts/blueprint-v1.md#scoring) and [Index](/index.md).',
        'Duplicate [Index again](/index.md) should be deduplicated.',
        'Ignore [traversal](/../secret.md) and [scheme-rel](//example.com/a).',
        'Ignore inline `[Code Link](/contracts/nope.md)`.',
        '```md',
        '[Fenced Link](/contracts/also-nope.md)',
        '```',
      ].join('\n');

      const freshDoc = parseOkfDocument(sample, '/modules/tracker-2027.md', '2026-12-30T00:00:00Z');
      expect(freshDoc).not.toBeNull();
      expect(freshDoc.okfVersion).toBe('0.3');
      expect(freshDoc.type).toBe('module');
      expect(freshDoc.title).toBe('Tracker 2027');
      expect(freshDoc.tags).toEqual(['tracker', 'scoring', 'daily-wins']);
      expect(freshDoc.generated).toEqual({ at: '2026-12-20T10:00:00Z', by: 'life-os-docs' });
      expect(freshDoc.freshness).toBe('fresh');
      expect(freshDoc.links).toEqual(['/contracts/blueprint-v1.md', '/index.md']);

      const staleDoc = parseOkfDocument(sample, '/modules/tracker-2027.md', '2027-06-02T00:00:00Z');
      expect(staleDoc.freshness).toBe('stale');
    });

    it('cleanly returns null for non-OKF markdown such as README.md', () => {
      const readme = fs.readFileSync(path.join(REPO_ROOT, 'README.md'), 'utf8');
      expect(parseOkfDocument(readme, '/README.md')).toBeNull();
      expect(parseOkfDocument('', '/empty.md')).toBeNull();
      expect(parseOkfDocument('---\ntitle: "Missing version"\n---\nBody', '/bad.md')).toBeNull();
      expect(parseOkfDocument('---\nokf_version: "0.3"\nno closing delimiter', '/bad2.md')).toBeNull();
    });
  });

  describe('.okf/ bundle integrity & link verification', () => {
    it('loads every .md file in .okf/ with okf_version "0.3" and zero broken /bundle-relative links', () => {
      const mdFiles = collectMarkdownFiles(OKF_DIR);
      expect(mdFiles.length).toBeGreaterThan(0);

      const parsedDocs = [];
      const knownTargets = new Set();

      for (const filePath of mdFiles) {
        const raw = fs.readFileSync(filePath, 'utf8');
        const relPath = `/${path.relative(OKF_DIR, filePath).split(path.sep).join('/')}`;
        const doc = parseOkfDocument(raw, relPath);
        expect(doc, `${relPath} must parse as a valid OKF document`).not.toBeNull();
        expect(doc.okfVersion, `${relPath} must declare okf_version "0.3"`).toBe('0.3');
        parsedDocs.push(doc);
        if (doc.path) knownTargets.add(doc.path);
        if (doc.resource) knownTargets.add(doc.resource);
      }

      const loadedBundle = loadOkfBundle(OKF_DIR);
      expect(loadedBundle).toHaveLength(mdFiles.length);
      for (const doc of loadedBundle) {
        expect(doc.okfVersion).toBe('0.3');
      }

      const brokenLinks = [];
      for (const doc of parsedDocs) {
        for (const link of doc.links) {
          if (!knownTargets.has(link)) {
            brokenLinks.push(`${doc.path} -> ${link}`);
          }
        }
      }
      expect(brokenLinks).toEqual([]);

      // Deterministic search returns hits over loaded bundle
      const hits = searchOkfBundle(loadedBundle, 'tracker scoring', { limit: 3 });
      expect(hits.length).toBeGreaterThan(0);
    });
  });

  describe('classifyHybridIntent & mergeHybridContext', () => {
    it('classifies queries into OKF_ONLY, RAG_ONLY, and HYBRID_BLEND accurately', () => {
      expect(classifyHybridIntent('How does the cost per wear formula work?')).toBe('OKF_ONLY');
      expect(classifyHybridIntent('Explain the 2027 Tracker weighted grade rules')).toBe('OKF_ONLY');
      expect(classifyHybridIntent('')).toBe('OKF_ONLY');

      expect(classifyHybridIntent('What did I write in my diary last week?')).toBe('RAG_ONLY');
      expect(classifyHybridIntent('How much did I spend on chai today?')).toBe('RAG_ONLY');

      expect(
        classifyHybridIntent('Using the outfit styling rules, what is in my closet?'),
      ).toBe('HYBRID_BLEND');
      expect(
        classifyHybridIntent('Compare my spending last month against the budget rules'),
      ).toBe('HYBRID_BLEND');
      expect(classifyHybridIntent('chai focus')).toBe('HYBRID_BLEND');
    });

    it('merges OKF first and RAG second, strips sensitive keys/tokens, and enforces maxChars', () => {
      const merged = mergeHybridContext({
        okfHits: [
          {
            title: 'Tracker Guide',
            snippet:
              'Daily scores combine tasks and habits. GEMINI_API_KEY=secret123 .okf/index.md local-fallback',
            pin_hash: 'hash-should-vanish',
            encrypted_private: 'cipher-should-vanish',
            DATABASE_URL: 'postgres://secret',
          },
        ],
        ragHits: [
          {
            title: 'Diary Entry',
            date: '2026-12-28',
            snippet: 'Finished deep work session. tsvector search_tsv .env.local',
            passcode_hash: 'argon-should-vanish',
            VITE_CUSTOM_KEY: 'vite-should-vanish',
          },
        ],
        maxChars: 4000,
      });

      const guideIdx = merged.indexOf('## Guide');
      const recordsIdx = merged.indexOf('## Your Records');
      expect(guideIdx).toBe(0);
      expect(recordsIdx).toBeGreaterThan(guideIdx);

      // Sensitive keys and tokens stripped
      for (const forbidden of [
        'hash-should-vanish',
        'cipher-should-vanish',
        'argon-should-vanish',
        'vite-should-vanish',
        'secret123',
        'GEMINI_API_KEY',
        'DATABASE_URL',
        'local-fallback',
        'tsvector',
        'search_tsv',
        '.okf',
        '.env',
      ]) {
        expect(merged).not.toContain(forbidden);
      }

      // maxChars strictly enforced across tight budgets
      const capped = mergeHybridContext({
        okfHits: [{ title: 'Long Guide', snippet: 'word '.repeat(200) }],
        ragHits: [{ title: 'Long Record', snippet: 'entry '.repeat(200) }],
        maxChars: 140,
      });
      expect(capped.length).toBeLessThanOrEqual(140);
      expect(mergeHybridContext({ okfHits: [{ title: 'A', snippet: 'B' }], maxChars: 0 })).toBe('');
    });
  });

  describe('POST /api/ai/hybrid-query', () => {
    it('returns 401 when unauthenticated and 400 for invalid query payloads', async () => {
      const pool = createMockRagPool();
      const unauthApp = buildAiApp({ pool });
      expect(
        (await request(unauthApp).post('/api/ai/hybrid-query').send({ query: 'my diary' })).status,
      ).toBe(401);

      const authApp = buildAiApp({
        pool,
        requireAuth: (req, _res, next) => {
          req.user = { id: 'user-a' };
          next();
        },
      });
      expect((await request(authApp).post('/api/ai/hybrid-query').send({ query: '   ' })).status).toBe(
        400,
      );
      expect((await request(authApp).post('/api/ai/hybrid-query').send({})).status).toBe(400);
    });

    it('isolates RAG queries by user_id and strips dev/internal tokens from responses', async () => {
      vi.stubEnv('GEMINI_API_KEY', '');

      const pool = createMockRagPool([
        {
          user_id: 'user-a',
          source_type: 'diary',
          source_id: 'd-1',
          title: 'Private Chai Diary',
          content:
            'Secret diary note for user A about chai mornings. Debug tsvector .okf/index.md local-fallback GEMINI_API_KEY=leak',
        },
        {
          user_id: 'user-b',
          source_type: 'diary',
          source_id: 'd-2',
          title: 'User B Walk Log',
          content: 'Evening chai walk for user B with tsvector .okf/modules/tracker.md local-fallback GEMINI_API_KEY',
        },
      ]);

      const app = buildAiApp({
        pool,
        config: { geminiApiKey: '' },
        requireAuth: (req, res, next) => {
          const userId = req.header('x-test-user');
          if (!userId) return res.status(401).json({ error: 'Authentication required' });
          req.user = { id: String(userId) };
          return next();
        },
      });

      // user-b searches diary for "chai" -> SQL must scope strictly to user-b
      const resB = await request(app)
        .post('/api/ai/hybrid-query')
        .set('x-test-user', 'user-b')
        .send({ query: 'What did I write in my diary about chai?' });

      expect(resB.status).toBe(200);
      expect(resB.body.routeUsed).toBe('RAG_ONLY');
      expect(pool.queryLog.length).toBeGreaterThanOrEqual(1);
      expect(pool.queryLog[0].sql).toContain('WHERE user_id = $1');
      expect(pool.queryLog[0].params[0]).toBe('user-b');

      const serializedB = JSON.stringify(resB.body);
      expect(serializedB).toContain('User B Walk Log');
      expect(serializedB).not.toContain('Private Chai Diary');
      expect(serializedB).not.toContain('Secret diary note for user A');

      // Zero leaked internal/dev tokens in response
      for (const token of [
        'tsvector',
        '.okf',
        'local-fallback',
        'GEMINI_API_KEY',
        'DATABASE_URL',
        'Firebase',
        'Antigravity',
      ]) {
        expect(serializedB).not.toContain(token);
      }

      // OKF-only query works cleanly without leaking internal tokens
      const resOkf = await request(app)
        .post('/api/ai/hybrid-query')
        .set('x-test-user', 'user-a')
        .send({ query: 'How does the 2027 Tracker weighted score rule work?' });
      expect(resOkf.status).toBe(200);
      expect(resOkf.body.routeUsed).toBe('OKF_ONLY');
      const serializedOkf = JSON.stringify(resOkf.body);
      for (const token of [
        'tsvector',
        '.okf',
        'local-fallback',
        'GEMINI_API_KEY',
        'DATABASE_URL',
        'Firebase',
        'Antigravity',
      ]) {
        expect(serializedOkf).not.toContain(token);
      }
    });
  });
});
