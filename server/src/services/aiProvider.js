import {
  AI_BYOK_PROVIDERS,
  AI_BYOK_PROVIDER_META,
  extractJsonBlock,
} from '@life-os/shared';
import { AppError } from '../middleware/errors.js';
import { decryptSecret, encryptSecret, maskKeyLast4 } from './crypto.js';
import { createGeminiClient, getGeminiApiKey } from './geminiClient.js';

const DEFAULT_TIMEOUT_MS = 25000;
const TEST_TIMEOUT_MS = 12000;

const BLOCKED_HOST_PATTERNS = [
  /^localhost$/i,
  /\.localhost$/i,
  /\.local$/i,
  /\.internal$/i,
  /^127\./,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /^\[::1\]$/,
  /^169\.254\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^fc[0-9a-f]{2}:/i,
  /^fd[0-9a-f]{2}:/i,
  /^fe80:/i,
];

export function validateExternalBaseUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    throw new AppError(400, 'Enter an HTTPS base URL for your custom provider.');
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new AppError(400, 'Custom base URL must be a valid HTTPS URL.');
  }
  if (parsed.protocol !== 'https:') {
    throw new AppError(400, 'Custom base URL must start with https://');
  }
  if (parsed.username || parsed.password) {
    throw new AppError(400, 'Custom base URL must not contain embedded credentials.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || BLOCKED_HOST_PATTERNS.some((re) => re.test(hostname))) {
    throw new AppError(400, 'Custom base URL host is not allowed.');
  }
  return parsed.toString().replace(/\/+$/, '');
}

function resolveProviderBaseUrl(provider, customBaseUrl) {
  if (provider === 'custom') {
    return validateExternalBaseUrl(customBaseUrl);
  }
  return AI_BYOK_PROVIDER_META[provider]?.baseUrl || null;
}

function resolveProviderModel(provider, rawModel) {
  const cleaned = String(rawModel || '').trim().slice(0, 160);
  if (cleaned) return cleaned;
  return AI_BYOK_PROVIDER_META[provider]?.defaultModel || '';
}

function sanitizeUpstreamMessage(rawMsg, apiKey = '') {
  let msg = String(rawMsg || '').trim();
  if (apiKey && msg.includes(apiKey)) {
    msg = msg.split(apiKey).join('[REDACTED]');
  }
  return msg.slice(0, 320);
}

export function mapProviderError(err, fallback = 'AI provider request failed.', apiKey = '') {
  const rawStatus =
    typeof err?.status === 'number'
      ? err.status
      : typeof err?.statusCode === 'number'
        ? err.statusCode
        : 500;
  const msg = sanitizeUpstreamMessage(err instanceof Error ? err.message : fallback, apiKey);

  if (rawStatus === 429 || /RESOURCE_EXHAUSTED|rate limit|quota/i.test(msg)) {
    return {
      status: 429,
      code: 'QUOTA_EXCEEDED',
      message:
        'AI quota reached for this key. Switch to Chatbot Copy-Paste Mode or add/switch your API key in Settings.',
    };
  }
  if (rawStatus === 401 || rawStatus === 403 || /PERMISSION_DENIED|API_KEY_INVALID|invalid.*key/i.test(msg)) {
    return {
      status: rawStatus === 401 ? 401 : 403,
      code: 'INVALID_KEY',
      message: 'API key was rejected by the provider. Check your key in Settings > AI & BYOK.',
    };
  }
  if (rawStatus === 503 && /GEMINI_API_KEY/i.test(msg)) {
    return {
      status: 503,
      code: 'KEY_MISSING',
      message: 'No API key configured. Switch to Chatbot Copy-Paste Mode or add a key in Settings.',
    };
  }
  return {
    status: rawStatus >= 400 && rawStatus < 600 ? rawStatus : 502,
    code: 'PROVIDER_ERROR',
    message: msg || fallback,
  };
}

export async function getUserAiSettings(pool, userId) {
  if (!pool || !userId) {
    return { aiMode: 'chatbot', providers: [] };
  }
  const [settingsRes, providersRes] = await Promise.all([
    pool.query('SELECT ai_mode FROM user_ai_settings WHERE user_id = $1', [userId]),
    pool.query(
      `SELECT provider, api_key_last4, base_url, default_model, is_active, updated_at
       FROM user_ai_providers
       WHERE user_id = $1
       ORDER BY provider ASC`,
      [userId],
    ),
  ]);

  const aiMode = settingsRes.rows[0]?.ai_mode === 'byok' ? 'byok' : 'chatbot';
  const savedByProvider = new Map(providersRes.rows.map((r) => [r.provider, r]));

  const providers = AI_BYOK_PROVIDERS.map((provider) => {
    const row = savedByProvider.get(provider);
    const meta = AI_BYOK_PROVIDER_META[provider];
    return {
      provider,
      hasKey: Boolean(row),
      last4: row?.api_key_last4 || null,
      defaultModel: row?.default_model || meta.defaultModel || '',
      baseUrl: provider === 'custom' ? row?.base_url || '' : meta.baseUrl || null,
      isActive: Boolean(row?.is_active),
      updatedAt: row?.updated_at || null,
    };
  });

  return { aiMode, providers };
}

export async function updateUserAiMode(pool, userId, aiMode) {
  await pool.query(
    `INSERT INTO user_ai_settings (user_id, ai_mode, updated_at)
     VALUES ($1, $2, now())
     ON CONFLICT (user_id)
     DO UPDATE SET ai_mode = EXCLUDED.ai_mode, updated_at = now()`,
    [userId, aiMode],
  );
  return getUserAiSettings(pool, userId);
}

export async function upsertUserAiProvider(pool, config, userId, provider, payload) {
  const existingRes = await pool.query(
    `SELECT id, api_key_enc, api_key_last4, base_url, default_model, is_active
     FROM user_ai_providers
     WHERE user_id = $1 AND provider = $2`,
    [userId, provider],
  );
  const existing = existingRes.rows[0] || null;

  const hasNewKey = typeof payload.apiKey === 'string' && payload.apiKey.trim().length > 0;
  if (!existing && !hasNewKey) {
    throw new AppError(400, 'Paste an API key to save this provider.');
  }

  const nextBaseUrl =
    provider === 'custom'
      ? resolveProviderBaseUrl('custom', payload.baseUrl ?? existing?.base_url)
      : null;

  const nextModel = resolveProviderModel(
    provider,
    payload.defaultModel !== undefined ? payload.defaultModel : existing?.default_model,
  );
  if (provider === 'custom' && !nextModel) {
    throw new AppError(400, 'Enter a model name for your custom provider.');
  }

  const apiKeyEnc = hasNewKey ? encryptSecret(payload.apiKey.trim(), config) : existing.api_key_enc;
  const apiKeyLast4 = hasNewKey ? maskKeyLast4(payload.apiKey.trim()) : existing.api_key_last4;

  let shouldBeActive = existing ? Boolean(existing.is_active) : false;
  if (payload.isActive === true) {
    shouldBeActive = true;
  } else if (payload.isActive === false) {
    shouldBeActive = false;
  } else if (!existing) {
    const activeCheck = await pool.query(
      'SELECT 1 FROM user_ai_providers WHERE user_id = $1 AND is_active = true LIMIT 1',
      [userId],
    );
    shouldBeActive = activeCheck.rows.length === 0;
  }

  if (shouldBeActive) {
    await pool.query(
      'UPDATE user_ai_providers SET is_active = false WHERE user_id = $1 AND provider <> $2',
      [userId, provider],
    );
  }

  await pool.query(
    `INSERT INTO user_ai_providers (
       user_id, provider, api_key_enc, api_key_last4, base_url, default_model, is_active, updated_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, now())
     ON CONFLICT (user_id, provider)
     DO UPDATE SET
       api_key_enc = EXCLUDED.api_key_enc,
       api_key_last4 = EXCLUDED.api_key_last4,
       base_url = EXCLUDED.base_url,
       default_model = EXCLUDED.default_model,
       is_active = EXCLUDED.is_active,
       updated_at = now()`,
    [userId, provider, apiKeyEnc, apiKeyLast4, nextBaseUrl, nextModel, shouldBeActive],
  );

  return getUserAiSettings(pool, userId);
}

export async function deleteUserAiProvider(pool, userId, provider) {
  const deleted = await pool.query(
    `DELETE FROM user_ai_providers
     WHERE user_id = $1 AND provider = $2
     RETURNING id, is_active`,
    [userId, provider],
  );
  if (deleted.rowCount === 0) {
    throw new AppError(404, 'Saved provider key not found.');
  }
  if (deleted.rows[0].is_active) {
    await pool.query(
      `UPDATE user_ai_providers
       SET is_active = true, updated_at = now()
       WHERE id = (
         SELECT id FROM user_ai_providers
         WHERE user_id = $1
         ORDER BY updated_at DESC
         LIMIT 1
       )`,
      [userId],
    );
  }
  return getUserAiSettings(pool, userId);
}

export async function resolveUserAiRuntime(pool, config, userId) {
  if (!pool || !userId) {
    return { aiMode: 'chatbot', activeProvider: null };
  }
  try {
    const [settingsRes, activeRes] = await Promise.all([
      pool.query('SELECT ai_mode FROM user_ai_settings WHERE user_id = $1', [userId]),
      pool.query(
        `SELECT provider, api_key_enc, api_key_last4, base_url, default_model
         FROM user_ai_providers
         WHERE user_id = $1 AND is_active = true
         LIMIT 1`,
        [userId],
      ),
    ]);
    const aiMode = settingsRes.rows[0]?.ai_mode === 'byok' ? 'byok' : 'chatbot';
    const row = activeRes.rows[0];
    if (!row || aiMode !== 'byok') {
      return { aiMode, activeProvider: null };
    }
    const apiKey = decryptSecret(row.api_key_enc, config);
    const meta = AI_BYOK_PROVIDER_META[row.provider];
    return {
      aiMode,
      activeProvider: {
        provider: row.provider,
        apiKey,
        last4: row.api_key_last4 || '',
        baseUrl: row.provider === 'custom' ? row.base_url : meta?.baseUrl || null,
        defaultModel: row.default_model || meta?.defaultModel || '',
      },
    };
  } catch {
    return { aiMode: 'chatbot', activeProvider: null };
  }
}

export async function resolveUserAiSummary(pool, userId) {
  if (!pool || !userId) {
    return { aiMode: 'chatbot', activeProvider: null };
  }
  try {
    const [settingsRes, activeRes] = await Promise.all([
      pool.query('SELECT ai_mode FROM user_ai_settings WHERE user_id = $1', [userId]),
      pool.query(
        `SELECT provider, api_key_last4, default_model
         FROM user_ai_providers
         WHERE user_id = $1 AND is_active = true
         LIMIT 1`,
        [userId],
      ),
    ]);
    const aiMode = settingsRes.rows[0]?.ai_mode === 'byok' ? 'byok' : 'chatbot';
    const row = activeRes.rows[0];
    if (!row) return { aiMode, activeProvider: null };
    return {
      aiMode,
      activeProvider: {
        provider: row.provider,
        last4: row.api_key_last4 || null,
        model: row.default_model || AI_BYOK_PROVIDER_META[row.provider]?.defaultModel || '',
      },
    };
  } catch {
    return { aiMode: 'chatbot', activeProvider: null };
  }
}

/**
 * Resolves a Gemini API key for binary multimodal / embeddings / TTS routes:
 * prefers the user's saved Gemini BYOK key (even if another provider is active for chat),
 * otherwise falls back cleanly to the server GEMINI_API_KEY.
 */
export async function resolveUserGeminiKey(pool, config, userId) {
  if (pool && userId) {
    try {
      const { rows } = await pool.query(
        `SELECT api_key_enc, api_key_last4, default_model
         FROM user_ai_providers
         WHERE user_id = $1 AND provider = 'gemini'
         LIMIT 1`,
        [userId],
      );
      if (rows[0]?.api_key_enc) {
        const apiKey = decryptSecret(rows[0].api_key_enc, config);
        if (apiKey) {
          return {
            apiKey,
            source: 'byok',
            last4: rows[0].api_key_last4 || null,
            model: rows[0].default_model || AI_BYOK_PROVIDER_META.gemini.defaultModel,
          };
        }
      }
    } catch {
      // Fall back to server key if decrypt fails
    }
  }
  const serverKey = getGeminiApiKey(config);
  if (serverKey) {
    return { apiKey: serverKey, source: 'server', last4: null, model: 'gemini-helium' };
  }
  return { apiKey: '', source: 'none', last4: null, model: null };
}

function normalizeMessages({ systemInstruction, historyMessages = [], userMessage, prompt }) {
  const msgs = [];
  if (systemInstruction) {
    msgs.push({ role: 'system', content: String(systemInstruction) });
  }
  for (const m of historyMessages) {
    msgs.push({
      role: m.role === 'model' || m.role === 'assistant' ? 'assistant' : 'user',
      content: String(m.content || ''),
    });
  }
  const finalUser = userMessage !== undefined ? userMessage : prompt;
  if (finalUser !== undefined && String(finalUser).length > 0) {
    msgs.push({ role: 'user', content: String(finalUser) });
  }
  return msgs;
}

async function callOpenAiCompatible({
  baseUrl,
  apiKey,
  model,
  messages,
  json = false,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  const url = `${baseUrl.replace(/\/+$/, '')}/chat/completions`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages,
      ...(json ? { response_format: { type: 'json_object' } } : {}),
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    const err = new Error(
      sanitizeUpstreamMessage(errText || `Provider error (${response.status})`, apiKey),
    );
    err.status = response.status;
    throw err;
  }

  const data = await response.json();
  return String(data?.choices?.[0]?.message?.content ?? '').trim();
}

async function callAnthropicMessages({
  apiKey,
  model,
  systemInstruction,
  messages,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  const anthropicMessages = messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content,
    }));

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model,
      max_tokens: 2048,
      ...(systemInstruction ? { system: String(systemInstruction) } : {}),
      messages: anthropicMessages,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    const err = new Error(
      sanitizeUpstreamMessage(errText || `Anthropic error (${response.status})`, apiKey),
    );
    err.status = response.status;
    throw err;
  }

  const data = await response.json();
  const blocks = Array.isArray(data?.content) ? data.content : [];
  return blocks
    .filter((b) => b?.type === 'text' && b.text)
    .map((b) => b.text)
    .join('')
    .trim();
}

async function callGeminiByok({
  apiKey,
  model,
  systemInstruction,
  historyMessages = [],
  userMessage,
  prompt,
  json = false,
  responseSchema = null,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  const ai = createGeminiClient({ geminiApiKey: apiKey });
  const finalUser = userMessage !== undefined ? userMessage : prompt;
  const input =
    historyMessages.length > 0
      ? [
          ...historyMessages.map((m) => ({
            type: m.role === 'model' || m.role === 'assistant' ? 'model_output' : 'user_input',
            content: [{ type: 'text', text: String(m.content || '') }],
          })),
          { type: 'user_input', content: [{ type: 'text', text: String(finalUser || '') }] },
        ]
      : String(finalUser || '');

  let timer;
  try {
    const reqPromise = ai.interactions.create({
      model,
      input,
      store: false,
      ...(systemInstruction ? { system_instruction: String(systemInstruction) } : {}),
      ...(responseSchema
        ? {
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: responseSchema,
            },
          }
        : json
          ? { response_format: { type: 'text', mime_type: 'application/json' } }
          : {}),
    });
    reqPromise.catch(() => {});
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => {
        const err = new Error(`Gemini request timed out after ${timeoutMs}ms`);
        err.status = 504;
        reject(err);
      }, timeoutMs);
    });
    const interaction = await Promise.race([reqPromise, timeoutPromise]);
    return String(interaction?.output_text ?? '').trim();
  } finally {
    clearTimeout(timer);
  }
}

export async function generateTextWithProvider({
  providerConfig,
  prompt,
  userMessage,
  systemInstruction = null,
  historyMessages = [],
  json = false,
  responseSchema = null,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  const { provider, apiKey, defaultModel } = providerConfig;
  const model = resolveProviderModel(provider, defaultModel);

  if (provider === 'gemini') {
    const text = await callGeminiByok({
      apiKey,
      model,
      systemInstruction,
      historyMessages,
      userMessage,
      prompt,
      json,
      responseSchema,
      timeoutMs,
    });
    return {
      text: json ? (extractJsonBlock(text) ? JSON.stringify(extractJsonBlock(text)) : text) : text,
      model,
      provider,
      last4: providerConfig.last4 || null,
    };
  }

  const messages = normalizeMessages({ systemInstruction, historyMessages, userMessage, prompt });

  if (provider === 'claude') {
    const text = await callAnthropicMessages({
      apiKey,
      model,
      systemInstruction,
      messages,
      timeoutMs,
    });
    return {
      text: json ? (extractJsonBlock(text) ? JSON.stringify(extractJsonBlock(text)) : text) : text,
      model,
      provider,
      last4: providerConfig.last4 || null,
    };
  }

  const baseUrl = resolveProviderBaseUrl(provider, providerConfig.baseUrl);
  const text = await callOpenAiCompatible({
    baseUrl,
    apiKey,
    model,
    messages,
    json,
    timeoutMs,
  });
  return {
    text: json ? (extractJsonBlock(text) ? JSON.stringify(extractJsonBlock(text)) : text) : text,
    model,
    provider,
    last4: providerConfig.last4 || null,
  };
}

async function* parseSseDataLines(readableStream) {
  const reader = readableStream.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const data = trimmed.slice(5).trim();
        if (data && data !== '[DONE]') {
          yield data;
        }
      }
    }
    const tail = buffer.trim();
    if (tail.startsWith('data:')) {
      const data = tail.slice(5).trim();
      if (data && data !== '[DONE]') yield data;
    }
  } finally {
    reader.releaseLock();
  }
}

export async function streamChatWithProvider({
  providerConfig,
  systemInstruction = null,
  historyMessages = [],
  userMessage,
  onDelta,
  timeoutMs = 45000,
}) {
  const { provider, apiKey, defaultModel } = providerConfig;
  const model = resolveProviderModel(provider, defaultModel);

  if (provider === 'gemini') {
    const ai = createGeminiClient({ geminiApiKey: apiKey });
    const input =
      historyMessages.length > 0
        ? [
            ...historyMessages.map((m) => ({
              type: m.role === 'model' || m.role === 'assistant' ? 'model_output' : 'user_input',
              content: [{ type: 'text', text: String(m.content || '') }],
            })),
            { type: 'user_input', content: [{ type: 'text', text: String(userMessage || '') }] },
          ]
        : String(userMessage || '');
    const stream = await ai.interactions.create({
      model,
      input,
      store: false,
      stream: true,
      ...(systemInstruction ? { system_instruction: String(systemInstruction) } : {}),
    });
    let fullText = '';
    for await (const event of stream) {
      if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
        fullText += event.delta.text;
        onDelta(event.delta.text);
      }
    }
    return { text: fullText, model, interactionId: null };
  }

  const messages = normalizeMessages({ systemInstruction, historyMessages, userMessage });

  if (provider === 'claude') {
    const anthropicMessages = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: m.content,
      }));
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 2048,
        stream: true,
        ...(systemInstruction ? { system: String(systemInstruction) } : {}),
        messages: anthropicMessages,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok || !response.body) {
      const errText = await response.text().catch(() => '');
      const err = new Error(
        sanitizeUpstreamMessage(errText || `Anthropic error (${response.status})`, apiKey),
      );
      err.status = response.status;
      throw err;
    }
    let fullText = '';
    for await (const rawData of parseSseDataLines(response.body)) {
      try {
        const evt = JSON.parse(rawData);
        if (evt.type === 'content_block_delta' && evt.delta?.type === 'text_delta' && evt.delta.text) {
          fullText += evt.delta.text;
          onDelta(evt.delta.text);
        }
      } catch {
        // skip malformed SSE chunk
      }
    }
    return { text: fullText, model, interactionId: null };
  }

  const baseUrl = resolveProviderBaseUrl(provider, providerConfig.baseUrl);
  const response = await fetch(`${baseUrl.replace(/\/+$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages,
      stream: true,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok || !response.body) {
    const errText = await response.text().catch(() => '');
    const err = new Error(
      sanitizeUpstreamMessage(errText || `Provider error (${response.status})`, apiKey),
    );
    err.status = response.status;
    throw err;
  }
  let fullText = '';
  for await (const rawData of parseSseDataLines(response.body)) {
    try {
      const evt = JSON.parse(rawData);
      const delta = evt?.choices?.[0]?.delta?.content;
      if (typeof delta === 'string' && delta.length > 0) {
        fullText += delta;
        onDelta(delta);
      }
    } catch {
      // skip malformed SSE chunk
    }
  }
  return { text: fullText, model, interactionId: null };
}

export async function testUserAiProvider(pool, config, userId, provider) {
  const { rows } = await pool.query(
    `SELECT provider, api_key_enc, api_key_last4, base_url, default_model
     FROM user_ai_providers
     WHERE user_id = $1 AND provider = $2`,
    [userId, provider],
  );
  const row = rows[0];
  if (!row) {
    throw new AppError(404, 'Save an API key for this provider before testing.');
  }

  const apiKey = decryptSecret(row.api_key_enc, config);
  const meta = AI_BYOK_PROVIDER_META[provider];
  const model = resolveProviderModel(provider, row.default_model || meta?.defaultModel);
  const baseUrl = provider === 'custom' ? row.base_url : meta?.baseUrl || null;
  const startedAt = Date.now();

  try {
    const result = await generateTextWithProvider({
      providerConfig: { provider, apiKey, baseUrl, defaultModel: model, last4: row.api_key_last4 },
      prompt: 'Reply with OK in one word.',
      timeoutMs: TEST_TIMEOUT_MS,
    });
    return {
      ok: true,
      provider,
      model: result.model,
      last4: row.api_key_last4,
      latencyMs: Date.now() - startedAt,
      sample: String(result.text || '').slice(0, 60),
    };
  } catch (err) {
    const mapped = mapProviderError(err, 'Connection test failed.', apiKey);
    return {
      ok: false,
      provider,
      model,
      last4: row.api_key_last4,
      latencyMs: Date.now() - startedAt,
      status: mapped.status,
      code: mapped.code,
      error: mapped.message,
    };
  }
}
