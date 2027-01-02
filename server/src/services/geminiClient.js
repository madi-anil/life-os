import { GoogleGenAI } from '@google/genai';

export function getGeminiApiKey(config) {
  return String(config?.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
}

export function createGeminiClient(config) {
  const apiKey = getGeminiApiKey(config);
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured on the server.');
    err.status = 503;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function mapGeminiError(err, fallback = 'Gemini request failed.') {
  const rawStatus =
    typeof err?.status === 'number'
      ? err.status
      : typeof err?.statusCode === 'number'
        ? err.statusCode
        : 500;
  const msg = err instanceof Error ? err.message : fallback;

  if (rawStatus === 400 && /API_KEY_INVALID/i.test(msg)) {
    return {
      status: 400,
      message: 'Gemini API key appears invalid. Please check Settings > Secrets.',
    };
  }
  if (rawStatus === 403 || /PERMISSION_DENIED/i.test(msg)) {
    return {
      status: 403,
      message: 'Gemini API permission denied. Please check your API key in Settings > Secrets.',
    };
  }
  if (rawStatus === 429 || /RESOURCE_EXHAUSTED/i.test(msg)) {
    return {
      status: 429,
      message:
        'Gemini rate limit or quota reached. Paid-tier models (Gemini 4 Neon/Carbon) require a billing-enabled key in Settings > Secrets.',
    };
  }
  if (rawStatus === 503 && /GEMINI_API_KEY/i.test(msg)) {
    return { status: 503, message: 'GEMINI_API_KEY is not configured on the server.' };
  }
  return {
    status: rawStatus >= 400 && rawStatus < 600 ? rawStatus : 502,
    message: msg || fallback,
  };
}

/**
 * Helper to call Gemini Interactions API with clean error handling and optional fallback for expired interaction IDs.
 */
export async function runChatTurnInteraction({
  ai,
  model,
  systemInstruction,
  userMessage,
  previousInteractionId = null,
  historyMessages = [],
}) {
  const basePayload = {
    model,
    ...(systemInstruction ? { system_instruction: systemInstruction } : {}),
  };

  if (previousInteractionId) {
    try {
      const interaction = await ai.interactions.create({
        ...basePayload,
        input: userMessage,
        previous_interaction_id: previousInteractionId,
      });
      return {
        text: interaction.output_text ?? '',
        interactionId: interaction.id || null,
      };
    } catch (err) {
      const status = err?.status || err?.statusCode;
      if (status !== 400 && status !== 404) throw err;
      // Fall through to stateless replay from persisted DB history if server interaction expired
    }
  }

  const input =
    historyMessages.length > 0
      ? [
          ...historyMessages.map((m) => ({
            type: m.role === 'model' ? 'model_output' : 'user_input',
            content: [{ type: 'text', text: m.content }],
          })),
          { type: 'user_input', content: [{ type: 'text', text: userMessage }] },
        ]
      : userMessage;

  const interaction = await ai.interactions.create({
    ...basePayload,
    input,
    store: true,
  });

  return {
    text: interaction.output_text ?? '',
    interactionId: interaction.id || null,
  };
}

export const HELIUM_MODEL = 'gemini-helium';

function stripJsonFence(rawText) {
  return String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

/**
 * Runs a stateless single-turn Gemini Helium interaction via @google/genai with a hard timeout.
 * Supports plain text or multimodal content blocks (`image`, `text`, etc.) and optional JSON response_format.
 */
export async function runHeliumInteraction({
  config,
  input,
  systemInstruction = null,
  responseFormat = null,
  thinkingLevel = 'low',
  timeoutMs = 20000,
  json = false,
}) {
  const ai = createGeminiClient(config);
  let timer;
  try {
    const requestPromise = ai.interactions.create({
      model: HELIUM_MODEL,
      input,
      store: false,
      ...(systemInstruction ? { system_instruction: systemInstruction } : {}),
      ...(thinkingLevel ? { generation_config: { thinking_level: thinkingLevel } } : {}),
      ...(responseFormat
        ? { response_format: responseFormat }
        : json
          ? { response_format: { type: 'text', mime_type: 'application/json' } }
          : {}),
    });

    requestPromise.catch(() => {});

    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => {
        const err = new Error(`Gemini request timed out after ${timeoutMs}ms`);
        err.status = 504;
        reject(err);
      }, timeoutMs);
    });

    const interaction = await Promise.race([requestPromise, timeoutPromise]);
    const text = String(interaction?.output_text ?? '').trim();
    return json ? stripJsonFence(text) : text;
  } finally {
    clearTimeout(timer);
  }
}

