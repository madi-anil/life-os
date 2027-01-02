import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import {
  decryptSecret,
  encryptSecret,
  maskKeyLast4,
  signSessionToken,
} from '../../src/services/crypto.js';
import {
  generateTextWithProvider,
  mapProviderError,
  resolveUserGeminiKey,
  streamChatWithProvider,
  validateExternalBaseUrl,
} from '../../src/services/aiProvider.js';
import {
  buildAskMoneyBridgePrompt,
  buildMorningBriefBridgePrompt,
  buildVisionCoachBridgePrompt,
  buildWardrobeBridgePrompt,
  extractJsonBlock,
  formatProviderBadge,
} from '@life-os/shared';

const USER_A = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  username: 'alice',
  name: 'Alice',
  role: 'user',
  is_active: true,
  locked_until: null,
  session_version: 1,
  theme_mode: 'light',
  preferences: {},
  feature_flags: {},
  last_login_at: null,
  created_at: '2027-01-01T00:00:00.000Z',
};

const USER_B = {
  id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  username: 'bob',
  name: 'Bob',
  role: 'user',
  is_active: true,
  locked_until: null,
  session_version: 1,
  theme_mode: 'light',
  preferences: {},
  feature_flags: {},
  last_login_at: null,
  created_at: '2027-01-01T00:00:00.000Z',
};

const ADMIN_USER = {
  id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  username: 'moderator',
  name: 'Admin',
  role: 'admin',
  is_active: true,
  locked_until: null,
  session_version: 1,
  theme_mode: 'light',
  preferences: {},
  feature_flags: {},
  last_login_at: null,
  created_at: '2027-01-01T00:00:00.000Z',
};

const USERS_BY_ID = new Map([
  [USER_A.id, USER_A],
  [USER_B.id, USER_B],
  [ADMIN_USER.id, ADMIN_USER],
]);

function makeConfig(overrides = {}) {
  return {
    nodeEnv: 'test',
    isProd: false,
    isTest: true,
    port: 0,
    timeZone: 'Asia/Kolkata',
    adminPortalPath: '/moderator',
    logLevel: 'silent',
    databaseUrl: '',
    databaseUrlDirect: '',
    redisUrl: '',
    jwtSecret: 'test-jwt-secret-at-least-16-chars',
    passcodePepper: 'test-pepper-at-least-16-chars',
    aiKeyEncryptionSecret: 'test-ai-byok-enc-secret-32-chars!',
    turnstileSecretKey: '',
    cloudinaryCloudName: '',
    cloudinaryApiKey: '',
    cloudinaryApiSecret: '',
    geminiApiKey: 'server-fallback-gemini-key-9999',
    appUrl: '',
    authRateLimitMax: 100,
    authRateLimitWindowMs: 60_000,
    apiRateLimitMax: 500,
    apiRateLimitWindowMs: 60_000,
    cookieName: 'life_os_session',
    cookieMaxAgeMs: 3600_000,
    maxBodyBytes: '100kb',
    lockoutThreshold: 5,
    lockoutDurationMs: 60_000,
    externalTimeoutMs: 5000,
    ...overrides,
  };
}

function createByokInMemoryPool() {
  const settings = new Map(); // userId -> { user_id, ai_mode }
  const providers = new Map(); // `${userId}:${provider}` -> row

  const runQuery = async (sql, params = []) => {
    const q = sql.replace(/\s+/g, ' ').trim();
    if (q === 'BEGIN' || q === 'COMMIT' || q === 'ROLLBACK') return { rows: [], rowCount: 0 };
    if (q === 'SELECT 1 AS ok') return { rows: [{ ok: 1 }], rowCount: 1 };

    // Auth / users lookup
    if (q.includes('FROM users WHERE id = $1')) {
      const u = USERS_BY_ID.get(params[0]);
      return { rows: u ? [u] : [], rowCount: u ? 1 : 0 };
    }

    // user_ai_settings
    if (q.startsWith('SELECT ai_mode FROM user_ai_settings WHERE user_id = $1')) {
      const row = settings.get(params[0]);
      return { rows: row ? [{ ai_mode: row.ai_mode }] : [], rowCount: row ? 1 : 0 };
    }
    if (q.startsWith('INSERT INTO user_ai_settings')) {
      settings.set(params[0], { user_id: params[0], ai_mode: params[1] });
      return { rows: [], rowCount: 1 };
    }

    // user_ai_providers
    if (q.startsWith('SELECT') && q.includes('FROM user_ai_providers') && q.includes('WHERE user_id = $1 AND provider = $2')) {
      const row = providers.get(`${params[0]}:${params[1]}`);
      return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
    }
    if (q.startsWith('SELECT') && q.includes('FROM user_ai_providers') && q.includes("WHERE user_id = $1 AND provider = 'gemini'")) {
      const row = providers.get(`${params[0]}:gemini`);
      return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
    }
    if (q.startsWith('SELECT') && q.includes('FROM user_ai_providers') && q.includes('WHERE user_id = $1 AND is_active = true')) {
      const found = [...providers.values()].find((r) => r.user_id === params[0] && r.is_active);
      return { rows: found ? [found] : [], rowCount: found ? 1 : 0 };
    }
    if (q.startsWith('SELECT') && q.includes('FROM user_ai_providers') && q.includes('WHERE user_id = $1')) {
      const list = [...providers.values()]
        .filter((r) => r.user_id === params[0])
        .sort((a, b) => a.provider.localeCompare(b.provider));
      return { rows: list, rowCount: list.length };
    }
    if (q.startsWith('UPDATE user_ai_providers SET is_active = false')) {
      for (const row of providers.values()) {
        if (row.user_id === params[0] && row.provider !== params[1]) {
          row.is_active = false;
        }
      }
      return { rows: [], rowCount: 1 };
    }
    if (q.startsWith('INSERT INTO user_ai_providers')) {
      const [userId, provider, apiKeyEnc, apiKeyLast4, baseUrl, defaultModel, isActive] = params;
      providers.set(`${userId}:${provider}`, {
        id: `${userId}-${provider}`,
        user_id: userId,
        provider,
        api_key_enc: apiKeyEnc,
        api_key_last4: apiKeyLast4,
        base_url: baseUrl,
        default_model: defaultModel,
        is_active: Boolean(isActive),
        updated_at: new Date().toISOString(),
      });
      return { rows: [], rowCount: 1 };
    }
    if (q.startsWith('DELETE FROM user_ai_providers')) {
      const key = `${params[0]}:${params[1]}`;
      const existing = providers.get(key);
      if (!existing) return { rows: [], rowCount: 0 };
      providers.delete(key);
      return { rows: [{ id: existing.id, is_active: existing.is_active }], rowCount: 1 };
    }
    if (q.startsWith('UPDATE user_ai_providers SET is_active = true')) {
      const list = [...providers.values()].filter((r) => r.user_id === params[0]);
      if (list[0]) list[0].is_active = true;
      return { rows: [], rowCount: list[0] ? 1 : 0 };
    }

    // Export / Admin preview / Admin backup queries return empty rows safely
    if (q.includes('information_schema.columns')) {
      return { rows: [], rowCount: 0 };
    }
    return { rows: [], rowCount: 0 };
  };

  return {
    settings,
    providers,
    query: runQuery,
    connect: async () => ({ query: runQuery, release: () => {} }),
  };
}

function authCookie(user, config) {
  const token = signSessionToken(user, config);
  return `${config.cookieName}=${token}`;
}

function makeSseResponse(chunks) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream' },
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Phase 1 — Encryption & Secret Hygiene', () => {
  it('round-trips AES-256-GCM encryption with unique IVs and detects tampering', () => {
    const cfg = makeConfig();
    const secret = 'nvapi-super-secret-token-123456';
    const e1 = encryptSecret(secret, cfg);
    const e2 = encryptSecret(secret, cfg);

    expect(e1).not.toBe(e2);
    expect(e1.startsWith('v1:')).toBe(true);
    expect(e1).not.toContain(secret);
    expect(decryptSecret(e1, cfg)).toBe(secret);
    expect(decryptSecret(e2, cfg)).toBe(secret);
    expect(maskKeyLast4(secret)).toBe('3456');

    const parts = e1.split(':');
    const tampered = `${parts[0]}:${parts[1]}:${parts[2]}:${Buffer.from('tampered').toString('base64')}`;
    expect(() => decryptSecret(tampered, cfg)).toThrow();
    expect(() => decryptSecret(e1, makeConfig({ aiKeyEncryptionSecret: 'wrong-secret-key-99999' }))).toThrow();
  });

  it('prevents cross-user leakage when deriving key from config', () => {
    const cfg = makeConfig();
    expect(encryptSecret('AIzaSyABCDEF1234567890', cfg)).not.toContain('AIzaSy');
    expect(maskKeyLast4('  AIzaSyABCD7890  ')).toBe('7890');
  });
});

describe('Phase 2 — SSRF Guards, Error Mapping, & Multi-Provider Routing', () => {
  it('rejects insecure or private custom base URLs and allows public HTTPS URLs', () => {
    expect(() => validateExternalBaseUrl('http://openrouter.ai/api/v1')).toThrow(/https/i);
    expect(() => validateExternalBaseUrl('https://localhost:8080/v1')).toThrow(/not allowed/i);
    expect(() => validateExternalBaseUrl('https://127.0.0.1/v1')).toThrow(/not allowed/i);
    expect(() => validateExternalBaseUrl('https://169.254.169.254/latest/meta-data')).toThrow(/not allowed/i);
    expect(() => validateExternalBaseUrl('https://10.0.0.5/v1')).toThrow(/not allowed/i);
    expect(() => validateExternalBaseUrl('https://192.168.1.10/v1')).toThrow(/not allowed/i);
    expect(() => validateExternalBaseUrl('https://172.16.0.1/v1')).toThrow(/not allowed/i);
    expect(() => validateExternalBaseUrl('https://user:pass@openrouter.ai/api/v1')).toThrow(/credentials/i);
    expect(validateExternalBaseUrl('https://openrouter.ai/api/v1/')).toBe('https://openrouter.ai/api/v1');
  });

  it('maps 429 quota, 401 invalid key, and redacts raw API keys from errors', () => {
    const secret = 'sk-secret-value-xyz';
    const quota = mapProviderError(Object.assign(new Error('RESOURCE_EXHAUSTED quota exceeded'), { status: 429 }), 'fail', secret);
    expect(quota.status).toBe(429);
    expect(quota.code).toBe('QUOTA_EXCEEDED');

    const invalid = mapProviderError(Object.assign(new Error(`Bad key ${secret}`), { status: 401 }), 'fail', secret);
    expect(invalid.status).toBe(401);
    expect(invalid.code).toBe('INVALID_KEY');
    expect(invalid.message).not.toContain(secret);

    const generic = mapProviderError(Object.assign(new Error(`Upstream leaked ${secret}`), { status: 500 }), 'fail', secret);
    expect(generic.message).not.toContain(secret);
    expect(generic.message).toContain('[REDACTED]');
  });

  it('routes nvidia, grok, custom, and claude requests & SSE streams properly', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, opts) => {
      const parsedBody = JSON.parse(opts.body);
      if (String(url).includes('anthropic.com/v1/messages')) {
        if (parsedBody.stream) {
          return makeSseResponse([
            'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Hello "}}\n\n',
            'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Claude"}}\n\n',
          ]);
        }
        return new Response(
          JSON.stringify({ content: [{ type: 'text', text: 'OK from Claude' }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (parsedBody.stream) {
        return makeSseResponse([
          'data: {"choices":[{"delta":{"content":"Hi "}}]}\n\n',
          'data: {"choices":[{"delta":{"content":"OpenAI"}}]}\n\n',
          'data: [DONE]\n\n',
        ]);
      }
      return new Response(
        JSON.stringify({ choices: [{ message: { content: `OK from ${url}` } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    const nvidia = await generateTextWithProvider({
      providerConfig: { provider: 'nvidia', apiKey: 'nvapi-test-1234', defaultModel: 'meta/llama-3.3-70b-instruct' },
      prompt: 'Ping',
    });
    expect(nvidia.text).toContain('integrate.api.nvidia.com/v1/chat/completions');

    const grok = await generateTextWithProvider({
      providerConfig: { provider: 'grok', apiKey: 'xai-test-1234', defaultModel: 'grok-3-mini' },
      prompt: 'Ping',
    });
    expect(grok.text).toContain('api.x.ai/v1/chat/completions');

    const claude = await generateTextWithProvider({
      providerConfig: { provider: 'claude', apiKey: 'sk-ant-test-1234', defaultModel: 'claude-3-5-haiku-latest' },
      prompt: 'Ping',
    });
    expect(claude.text).toBe('OK from Claude');

    const customChunks = [];
    const customStream = await streamChatWithProvider({
      providerConfig: {
        provider: 'custom',
        apiKey: 'sk-custom-1234',
        baseUrl: 'https://openrouter.ai/api/v1',
        defaultModel: 'openai/gpt-4o-mini',
      },
      userMessage: 'Stream test',
      onDelta: (c) => customChunks.push(c),
    });
    expect(customStream.text).toBe('Hi OpenAI');
    expect(customChunks).toEqual(['Hi ', 'OpenAI']);

    const claudeChunks = [];
    const claudeStream = await streamChatWithProvider({
      providerConfig: {
        provider: 'claude',
        apiKey: 'sk-ant-test-1234',
        defaultModel: 'claude-3-5-haiku-latest',
      },
      userMessage: 'Stream claude',
      onDelta: (c) => claudeChunks.push(c),
    });
    expect(claudeStream.text).toBe('Hello Claude');
    expect(claudeChunks).toEqual(['Hello ', 'Claude']);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it('prefers user Gemini BYOK key and falls back to server GEMINI_API_KEY', async () => {
    const cfg = makeConfig();
    const pool = createByokInMemoryPool();

    const fallback = await resolveUserGeminiKey(pool, cfg, USER_A.id);
    expect(fallback.source).toBe('server');
    expect(fallback.apiKey).toBe(cfg.geminiApiKey);

    pool.providers.set(`${USER_A.id}:gemini`, {
      user_id: USER_A.id,
      provider: 'gemini',
      api_key_enc: encryptSecret('AIzaSyUSER_OWN_KEY_5678', cfg),
      api_key_last4: '5678',
      default_model: 'gemini-3.5-flash-lite',
      is_active: false,
    });

    const userKey = await resolveUserGeminiKey(pool, cfg, USER_A.id);
    expect(userKey.source).toBe('byok');
    expect(userKey.apiKey).toBe('AIzaSyUSER_OWN_KEY_5678');
    expect(userKey.last4).toBe('5678');

    const otherFallback = await resolveUserGeminiKey(pool, cfg, USER_B.id);
    expect(otherFallback.source).toBe('server');
  });
});

describe('Phase 2 & 3 — API Routes, Isolation, & Zero Key Leakage', () => {
  it('enforces requireAuth, encrypts keys at rest, switches modes, tests connectivity, and isolates users', async () => {
    const config = makeConfig();
    const pool = createByokInMemoryPool();
    const { app } = createApp({ pool, config });

    const cookieA = authCookie(USER_A, config);
    const cookieB = authCookie(USER_B, config);
    const cookieAdmin = authCookie(ADMIN_USER, config);

    // 1. Unauthenticated access blocked
    const unauth = await request(app).get('/api/me/ai-settings');
    expect(unauth.status).toBe(401);

    // 2. Default mode is chatbot with all 5 providers unconfigured
    const initial = await request(app).get('/api/me/ai-settings').set('Cookie', cookieA);
    expect(initial.status).toBe(200);
    expect(initial.body.aiMode).toBe('chatbot');
    expect(initial.body.providers).toHaveLength(5);
    expect(initial.body.providers.every((p) => p.hasKey === false)).toBe(true);

    // 3. SSRF custom URL rejected
    const badCustom = await request(app)
      .put('/api/me/ai-providers/custom')
      .set('Cookie', cookieA)
      .send({ apiKey: 'sk-12345678', baseUrl: 'http://127.0.0.1:8080/v1', defaultModel: 'llama' });
    expect(badCustom.status).toBe(400);

    // 4. Save NVIDIA key — stored encrypted, never returned raw
    const rawKey = 'nvapi-TopSecretUserKey-9876';
    const saved = await request(app)
      .put('/api/me/ai-providers/nvidia')
      .set('Cookie', cookieA)
      .send({ apiKey: rawKey, defaultModel: 'meta/llama-3.3-70b-instruct' });
    expect(saved.status).toBe(200);
    expect(JSON.stringify(saved.body)).not.toContain(rawKey);
    expect(JSON.stringify(saved.body)).not.toContain('api_key_enc');
    const nvidiaRow = saved.body.providers.find((p) => p.provider === 'nvidia');
    expect(nvidiaRow.hasKey).toBe(true);
    expect(nvidiaRow.last4).toBe('9876');
    expect(nvidiaRow.isActive).toBe(true);

    const storedEnc = pool.providers.get(`${USER_A.id}:nvidia`).api_key_enc;
    expect(storedEnc).not.toContain(rawKey);
    expect(decryptSecret(storedEnc, config)).toBe(rawKey);

    // 5. Switch mode chatbot -> byok
    const switched = await request(app)
      .patch('/api/me/ai-settings')
      .set('Cookie', cookieA)
      .send({ aiMode: 'byok' });
    expect(switched.status).toBe(200);
    expect(switched.body.aiMode).toBe('byok');

    // 6. Test saved key with mocked upstream
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({ choices: [{ message: { content: 'OK' } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    const tested = await request(app)
      .post('/api/me/ai-providers/nvidia/test')
      .set('Cookie', cookieA)
      .send({});
    expect(tested.status).toBe(200);
    expect(tested.body.ok).toBe(true);
    expect(JSON.stringify(tested.body)).not.toContain(rawKey);

    // 7. Cross-user isolation: User B cannot see or delete User A's key
    const bobView = await request(app).get('/api/me/ai-settings').set('Cookie', cookieB);
    expect(bobView.status).toBe(200);
    expect(bobView.body.providers.every((p) => p.hasKey === false)).toBe(true);
    const bobDelete = await request(app)
      .delete('/api/me/ai-providers/nvidia')
      .set('Cookie', cookieB);
    expect(bobDelete.status).toBe(404);

    // 8. Zero key leakage in /api/auth/me, /api/me/export, Admin preview & backup
    const meRes = await request(app).get('/api/auth/me').set('Cookie', cookieA);
    expect(meRes.status).toBe(200);
    expect(JSON.stringify(meRes.body)).not.toContain(rawKey);
    expect(JSON.stringify(meRes.body)).not.toContain(storedEnc);
    expect(JSON.stringify(meRes.body)).not.toContain('api_key_enc');

    const exportRes = await request(app).get('/api/me/export').set('Cookie', cookieA);
    expect(exportRes.status).toBe(200);
    expect(JSON.stringify(exportRes.body)).not.toContain(rawKey);
    expect(JSON.stringify(exportRes.body)).not.toContain(storedEnc);
    expect(JSON.stringify(exportRes.body)).not.toContain('user_ai_providers');

    const adminPreview = await request(app)
      .get(`/api/moderator/members/${USER_A.id}/preview`)
      .set('Cookie', cookieAdmin);
    expect(adminPreview.status).toBe(200);
    expect(JSON.stringify(adminPreview.body)).not.toContain(rawKey);
    expect(JSON.stringify(adminPreview.body)).not.toContain(storedEnc);
    expect(JSON.stringify(adminPreview.body)).not.toContain('api_key_enc');

    const adminBackup = await request(app)
      .get('/api/moderator/backup')
      .set('Cookie', cookieAdmin);
    expect(adminBackup.status).toBe(200);
    expect(JSON.stringify(adminBackup.body)).not.toContain(rawKey);
    expect(JSON.stringify(adminBackup.body)).not.toContain(storedEnc);
    expect(JSON.stringify(adminBackup.body)).not.toContain('user_ai_providers');

    // 9. Remove key cleanly
    const removed = await request(app)
      .delete('/api/me/ai-providers/nvidia')
      .set('Cookie', cookieA);
    expect(removed.status).toBe(200);
    expect(removed.body.providers.find((p) => p.provider === 'nvidia').hasKey).toBe(false);
  });
});

describe('Phase 3 — Shared Prompt Bridge Helpers', () => {
  it('builds context-rich bridge prompts, formats provider badges, and extracts fenced JSON', () => {
    expect(formatProviderBadge({ provider: 'nvidia', last4: '9876' })).toBe('NVIDIA NIM ••••9876');
    expect(formatProviderBadge(null)).toBeNull();

    const parsed = extractJsonBlock('Sure! Here you go:\n```json\n{"looks":[{"title":"Clean","itemIds":[1,2]}]}\n```');
    expect(parsed.looks[0].itemIds).toEqual([1, 2]);

    expect(buildMorningBriefBridgePrompt({ tasks: ['Deep work'], habits: ['Walk'], expensesTotal: 450 })).toContain('Deep work');
    expect(buildVisionCoachBridgePrompt({ answers: [{ topic: 'Health', question: 'Goal', answer: 'Run 5k' }] })).toContain('Run 5k');
    expect(buildAskMoneyBridgePrompt({ question: 'Spend?', month: '2027-01', summary: { total: 1200 } })).toContain('1200');
    expect(buildWardrobeBridgePrompt({ prompt: 'Dinner', items: [{ id: 7, name: 'Navy Blazer' }] })).toContain('Navy Blazer');
  });
});
