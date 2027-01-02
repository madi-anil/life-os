import express from 'express';
import {
  DEFAULT_STYLE_LINE,
  buildLocalNorthStarScenes,
  buildLocalVisionCoachDraft,
  buildMasterImagePrompt,
  buildMorningBriefPrompt,
  buildSceneImagePrompt,
  buildVisionCoachProfile,
  classifyHaveDoBe,
  getVisionTemplateById,
  hybridQuerySchema,
  normalizeMorningBriefCards,
  visionCoachSchema,
  visionHaveDoBeSchema,
  visionNorthStarSchema,
  visionScenePromptSchema,
} from '@life-os/shared';
import { answerHybridQuery } from '../lib/hybridMemory.js';
import {
  generateTextWithProvider,
  mapProviderError,
  resolveUserAiRuntime,
  resolveUserGeminiKey,
} from '../services/aiProvider.js';
import { createGeminiClient } from '../services/geminiClient.js';

const AI_MODEL_HELIUM = 'gemini-helium';
const EMBEDDING_MODEL = 'gemini-embedding-2';
const EMBEDDING_BATCH_SIZE = 8;

async function runHeliumText(ai, prompt) {
  const interaction = await ai.interactions.create({
    model: AI_MODEL_HELIUM,
    input: prompt,
    store: false,
  });
  return String(interaction.output_text || '');
}

async function runHeliumJson(ai, prompt, schema = null) {
  const payload = {
    model: AI_MODEL_HELIUM,
    input: prompt,
    store: false,
  };
  if (schema) {
    payload.response_format = {
      type: 'text',
      mime_type: 'application/json',
      schema,
    };
  }
  const interaction = await ai.interactions.create(payload);
  return String(interaction.output_text || '');
}

function parseJsonResponse(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  return JSON.parse(cleaned);
}

function cosineSimilarity(a, b) {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom === 0 ? 0 : dot / denom;
}

async function callGeminiRest({ apiKey, path, body }) {
  const url = `https://generativelanguage.googleapis.com/${path}?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `Gemini request failed (${res.status})`;
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return data;
}

function handleGeminiError(err, res, fallback, apiKey = '') {
  const mapped = mapProviderError(err, fallback, apiKey);
  return res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
}

export function createAiRouter({ config, pool = null, requireAuth = null }) {
  const router = express.Router();

  async function requireGeminiForUser(req, res) {
    const resolved = await resolveUserGeminiKey(pool, config, req.user?.id);
    if (!resolved.apiKey) {
      res.status(503).json({
        error: 'No Gemini API key configured. Add your own key in Settings > AI & BYOK.',
        code: 'KEY_MISSING',
      });
      return null;
    }
    return resolved;
  }

  async function runUserTextOrJson(req, { prompt, json = false, schema = null }) {
    const runtime = await resolveUserAiRuntime(pool, config, req.user?.id);
    if (runtime.activeProvider) {
      const out = await generateTextWithProvider({
        providerConfig: runtime.activeProvider,
        prompt,
        json,
        responseSchema: schema,
      });
      return {
        text: out.text,
        model: out.model,
        providerMeta: {
          provider: out.provider,
          last4: out.last4,
          model: out.model,
        },
        apiKeyUsed: runtime.activeProvider.apiKey,
      };
    }
    const key = config.geminiApiKey?.trim() || process.env.GEMINI_API_KEY?.trim();
    if (!key) {
      const err = new Error('GEMINI_API_KEY is not configured on the server.');
      err.status = 503;
      throw err;
    }
    const ai = createGeminiClient({ geminiApiKey: key });
    const text = json ? await runHeliumJson(ai, prompt, schema) : await runHeliumText(ai, prompt);
    return {
      text,
      model: AI_MODEL_HELIUM,
      providerMeta: null,
      apiKeyUsed: key,
    };
  }

  router.post('/morning-brief', async (req, res) => {
    const language = String(req.body?.language || 'en').toLowerCase();
    if (language !== 'en') {
      return res.status(400).json({
        error: 'Only English is active right now. Telugu and Hindi are locked placeholders.',
      });
    }

    try {
      const prompt = buildMorningBriefPrompt({
        context: req.body?.context && typeof req.body.context === 'object' ? req.body.context : {},
        tuneNote: String(req.body?.tuneNote || '').trim().slice(0, 300),
        likedTopics: Array.isArray(req.body?.likedTopics) ? req.body.likedTopics : [],
        dislikedTopics: Array.isArray(req.body?.dislikedTopics) ? req.body.dislikedTopics : [],
      });

      const out = await runUserTextOrJson(req, {
        prompt,
        json: true,
        schema: {
          type: 'object',
          properties: {
            cards: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  headline: { type: 'string' },
                  summary: { type: 'string' },
                  category: { type: 'string' },
                  scenePrompt: { type: 'string' },
                  checklist: { type: 'array', items: { type: 'string' } },
                },
                required: ['headline', 'summary'],
              },
            },
          },
          required: ['cards'],
        },
      });
      if (!out.text) {
        return res.status(502).json({ error: 'Provider returned an empty Morning Brief.' });
      }
      const parsed = parseJsonResponse(out.text);
      const cards = normalizeMorningBriefCards(Array.isArray(parsed) ? parsed : parsed?.cards);
      return res.json({
        model: out.model,
        language: 'en',
        cards,
        ...(out.providerMeta ? { providerMeta: out.providerMeta } : {}),
      });
    } catch (err) {
      return handleGeminiError(err, res, 'Morning Brief generation failed.');
    }
  });

  router.post('/analyze-doc', async (req, res) => {
    const text = String(req.body?.text || '').trim();
    if (!text) {
      return res.status(400).json({ error: 'Provide text to analyze.' });
    }
    const prompt = String(
      req.body?.prompt ||
        'Summarize the key points, extract actionable tasks with suggested priorities, and list any dates or budgets found.',
    ).trim();

    try {
      const out = await runUserTextOrJson(req, {
        prompt: `${prompt}\n\n---\n${text.slice(0, 20000)}`,
        json: false,
      });
      if (!out.text) return res.status(502).json({ error: 'No analysis returned.' });
      return res.json({
        analysis: out.text,
        model: out.model,
        filename: 'Inline Note',
        ...(out.providerMeta ? { providerMeta: out.providerMeta } : {}),
      });
    } catch (err) {
      return handleGeminiError(err, res, 'Document analysis failed.');
    }
  });

  router.post('/decide', async (req, res) => {
    const text = String(req.body?.text || '').trim();
    if (!text) {
      return res.status(400).json({ error: 'Enter a task, expense, or note to triage.' });
    }

    try {
      const prompt = [
        'Classify this item into JSON with keys:',
        'is_urgent (boolean), module_route ("task"|"expense"|"habit"|"diary"|"goal"|"other"), priority_score (1..5).',
        `Item: ${text.slice(0, 2000)}`,
      ].join('\n');
      const out = await runUserTextOrJson(req, {
        prompt,
        json: true,
        schema: {
          type: 'object',
          properties: {
            is_urgent: { type: 'boolean' },
            module_route: {
              type: 'string',
              enum: ['task', 'expense', 'habit', 'diary', 'goal', 'other'],
            },
            priority_score: { type: 'integer' },
          },
          required: ['is_urgent', 'module_route', 'priority_score'],
        },
      });
      if (!out.text) return res.status(502).json({ error: 'No decision returned.' });
      const parsed = parseJsonResponse(out.text);
      return res.json({
        model: 'gemini-decision-2',
        answers: {
          is_urgent: { type: 'noul', noul: parsed.is_urgent ? 1 : 0, confidence: 0.85 },
          module_route: { type: 'choice', choice: parsed.module_route || 'task', confidence: 0.85 },
          priority_score: { type: 'score', score: Number(parsed.priority_score) || 3, confidence: 0.85 },
        },
      });
    } catch (err) {
      return handleGeminiError(err, res, 'Decision triage failed.');
    }
  });

  router.post('/search', async (req, res) => {
    const geminiKeyInfo = await requireGeminiForUser(req, res);
    if (!geminiKeyInfo) return undefined;

    const query = String(req.body?.query || '').trim();
    const docs = Array.isArray(req.body?.documents) ? req.body.documents : [];
    if (!query) return res.status(400).json({ error: 'Search query is required.' });
    if (docs.length === 0) return res.json({ model: 'gemini-embedding-2', results: [] });

    const cappedDocs = docs.slice(0, 40).map((d) => ({
      id: String(d.id || ''),
      kind: String(d.kind || 'note'),
      title: String(d.title || 'Untitled'),
      text: String(d.text || '').slice(0, 1200),
    }));

    try {
      const ai = createGeminiClient({ geminiApiKey: geminiKeyInfo.apiKey });
      const texts = [query, ...cappedDocs.map((d) => `${d.title}\n${d.text}`)];
      const vectors = [];
      for (let i = 0; i < texts.length; i += EMBEDDING_BATCH_SIZE) {
        const chunk = texts.slice(i, i + EMBEDDING_BATCH_SIZE);
        const batchRes = await Promise.all(
          chunk.map((content) =>
            ai.models.embedContent({
              model: EMBEDDING_MODEL,
              contents: content,
            }),
          ),
        );
        for (const r of batchRes) {
          vectors.push(r.embeddings?.[0]?.values || []);
        }
      }
      const queryVec = vectors[0] || [];
      const ranked = cappedDocs
        .map((doc, idx) => ({
          ...doc,
          score: cosineSimilarity(queryVec, vectors[idx + 1] || []),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 10);

      return res.json({ model: EMBEDDING_MODEL, results: ranked });
    } catch (err) {
      return handleGeminiError(err, res, 'Semantic search failed.');
    }
  });

  router.post('/tts', async (req, res) => {
    const geminiKeyInfo = await requireGeminiForUser(req, res);
    if (!geminiKeyInfo) return undefined;
    const apiKey = geminiKeyInfo.apiKey;

    const text = String(req.body?.text || '').trim().slice(0, 2000);
    if (!text) return res.status(400).json({ error: 'Enter text to narrate.' });

    try {
      const voiceName = String(req.body?.voice || 'Kore');
      const data = await callGeminiRest({
        apiKey,
        path: 'v1beta/models/gemini-2.5-flash-preview-tts:generateContent',
        body: {
          contents: [{ role: 'user', parts: [{ text }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
          },
        },
      });
      const inline = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (!inline?.data) {
        return res.status(502).json({ error: 'No audio returned from Gemini TTS.' });
      }
      const buf = Buffer.from(inline.data, 'base64');
      res.setHeader('Content-Type', inline.mimeType || 'audio/wav');
      res.setHeader('Content-Length', String(buf.length));
      return res.send(buf);
    } catch (err) {
      return handleGeminiError(err, res, 'Speech synthesis failed.');
    }
  });

  router.post('/vision-coach', async (req, res) => {
    const parsedInput = visionCoachSchema.safeParse(req.body);
    if (!parsedInput.success) {
      return res.status(400).json({ error: parsedInput.error.issues[0]?.message || 'Invalid input' });
    }
    const input = parsedInput.data;
    const baseTemplate = getVisionTemplateById(input.template_id);
    const effectiveTemplate = {
      ...baseTemplate,
      id: input.template_id || baseTemplate.id,
      name: input.template_name || baseTemplate.name,
      mood: input.mood || baseTemplate.mood,
      palette: input.palette && Object.keys(input.palette).length > 0 ? input.palette : baseTemplate.palette,
      areas: input.areas && input.areas.length > 0 ? input.areas : baseTemplate.areas,
    };

    const effectiveProfile =
      Array.isArray(input.profile) && input.profile.length > 0
        ? input.profile
        : buildVisionCoachProfile({ template: effectiveTemplate, answers: input.answers });

    const hasReferencePhoto = Boolean(input.has_reference_photo);
    const northStar = input.north_star || null;
    const styleLine = input.style_line || DEFAULT_STYLE_LINE;

    try {
      const prompt = [
        'You are a calm, practical, stereotype-free 2027 Dream-Life Vision Coach.',
        'Anti-Stereotype Rule: Never assume gender, income, appearance, marriage, or luxury tropes. Follow ONLY the user answers.',
        hasReferencePhoto
          ? 'Face Rule: ONLY depict the user using their attached reference photo or from behind. Never invent random strangers faces.'
          : 'No-Invented-Face Rule: Do NOT invent or depict any human faces. Use environments, tactile objects, hands, or distant silhouettes.',
        `Template: ${effectiveTemplate.name} (${effectiveTemplate.mood}).`,
        `Focus areas: ${effectiveTemplate.areas.map((a) => a.name).join(', ')}.`,
        northStar?.sceneTitle ? `Central North Star Hero: ${northStar.sceneTitle} — ${northStar.scenePrompt || ''}` : '',
        `Consistent trailing style line: ${styleLine}`,
        'Using the user interview answers and confirmed profile below, return ONLY valid JSON with keys:',
        '{ "title": string (max 70 chars), "anchor_quote": string (max 180 chars), "masterImagePrompt": string (detailed 9:16 vertical phone wallpaper collage prompt respecting safe zones, color palette, anti-stereotype & no-invented-face rules), "areas": [{ "id": string, "name": string, "items": [{ "id": string, "type": "text", "content": string }] }] }',
        `Interview answers: ${JSON.stringify(input.answers)}`,
        `Confirmed 2027 profile: ${JSON.stringify(effectiveProfile)}`,
      ].filter(Boolean).join('\n');

      const out = await runUserTextOrJson(req, {
        prompt,
        json: true,
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            anchor_quote: { type: 'string' },
            masterImagePrompt: { type: 'string' },
            areas: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  name: { type: 'string' },
                  items: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        id: { type: 'string' },
                        type: { type: 'string' },
                        content: { type: 'string' },
                      },
                      required: ['content'],
                    },
                  },
                },
                required: ['name', 'items'],
              },
            },
          },
          required: ['title', 'anchor_quote', 'masterImagePrompt', 'areas'],
        },
      });
      const parsed = parseJsonResponse(out.text);
      const draftModel = out.model;
      const localDraft = buildLocalVisionCoachDraft({
        template: effectiveTemplate,
        answers: input.answers,
        profile: effectiveProfile,
        hasReferencePhoto,
        northStar,
        styleLine,
      });
      const areas = Array.isArray(parsed.areas) && parsed.areas.length > 0
        ? parsed.areas.slice(0, 6).map((a, idx) => ({
            id: String(a.id || effectiveTemplate.areas[idx]?.id || `area-${idx + 1}`),
            name: String(a.name || effectiveTemplate.areas[idx]?.name || `Area ${idx + 1}`).slice(0, 60),
            items: Array.isArray(a.items)
              ? a.items.slice(0, 6).map((it, j) => ({
                  id: String(it.id || `coach-${idx + 1}-${j + 1}`),
                  type: 'text',
                  content: String(it.content || '').slice(0, 260),
                })).filter((it) => it.content.length > 0)
              : [],
          }))
        : localDraft.areas;

      const anchorQuote = String(parsed.anchor_quote || localDraft.anchor_quote).slice(0, 240);
      const masterImagePrompt =
        typeof parsed.masterImagePrompt === 'string' && parsed.masterImagePrompt.trim().length > 20
          ? parsed.masterImagePrompt.trim().slice(0, 2000)
          : buildMasterImagePrompt({
              template: effectiveTemplate,
              anchorQuote,
              profile: effectiveProfile,
              hasReferencePhoto,
              northStar,
              styleLine,
            });

      return res.json({
        model: draftModel,
        draft: {
          title: String(parsed.title || `2027 Vision — ${effectiveTemplate.name}`).slice(0, 80),
          template_id: effectiveTemplate.id,
          anchor_quote: anchorQuote,
          palette: effectiveTemplate.palette,
          areas,
          profile: effectiveProfile,
          north_star: northStar || {},
          style_line: styleLine,
          masterImagePrompt,
          wallpaper_mode: effectiveTemplate.id === 'near-black-editorial' ? 'north-star' : 'collage',
        },
      });
    } catch {
      return res.json({
        model: 'local-fallback',
        draft: buildLocalVisionCoachDraft({
          template: effectiveTemplate,
          answers: input.answers,
          profile: effectiveProfile,
          hasReferencePhoto,
          northStar,
          styleLine,
        }),
      });
    }
  });

  // Step 2: Have / Do / Be categorization + imbalance & clash detection
  router.post('/vision-coach/have-do-be', async (req, res) => {
    const parsedInput = visionHaveDoBeSchema.safeParse(req.body);
    if (!parsedInput.success) {
      return res.status(400).json({ error: parsedInput.error.issues[0]?.message || 'Invalid goals' });
    }
    const localResult = classifyHaveDoBe(parsedInput.data.goals);
    try {
      const prompt = [
        'Sort these 2027 goals into HAVE (acquire/own), DO (experiences/actions/achievements), and BE (character/health/relationships/daily life).',
        'Identify any major imbalance between HAVE, DO, and BE, plus 1-3 realistic goal clashes/contradictions (competing time or money). Do NOT decide priorities for the user.',
        'Return ONLY valid JSON: { "buckets": [{ "id": string, "bucket": "have"|"do"|"be" }], "imbalances": [string], "clashes": [{ "id": string, "title": string, "note": string }] }',
        `Goals: ${JSON.stringify(parsedInput.data.goals)}`,
      ].join('\n');
      const out = await runUserTextOrJson(req, {
        prompt,
        json: true,
        schema: {
          type: 'object',
          properties: {
            buckets: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  bucket: { type: 'string', enum: ['have', 'do', 'be'] },
                },
                required: ['id', 'bucket'],
              },
            },
            imbalances: { type: 'array', items: { type: 'string' } },
            clashes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  title: { type: 'string' },
                  note: { type: 'string' },
                },
                required: ['title', 'note'],
              },
            },
          },
          required: ['buckets', 'imbalances', 'clashes'],
        },
      });
      const parsed = parseJsonResponse(out.text || '{}');
      const bucketMap = new Map(
        (Array.isArray(parsed.buckets) ? parsed.buckets : []).map((b) => [b.id, b.bucket]),
      );
      const mergedGoals = localResult.items.map((item) => ({
        ...item,
        bucket: ['have', 'do', 'be'].includes(bucketMap.get(item.id))
          ? bucketMap.get(item.id)
          : item.bucket,
      }));
      const recomputed = classifyHaveDoBe(mergedGoals);
      return res.json({
        model: out.model,
        items: recomputed.items,
        counts: recomputed.counts,
        imbalances:
          Array.isArray(parsed.imbalances) && parsed.imbalances.length > 0
            ? parsed.imbalances.slice(0, 4).map(String)
            : recomputed.imbalances,
        clashes:
          Array.isArray(parsed.clashes) && parsed.clashes.length > 0
            ? parsed.clashes.slice(0, 4).map((c, idx) => ({
                id: String(c.id || `clash-${idx + 1}`),
                title: String(c.title || 'Competing priorities').slice(0, 80),
                note: String(c.note || '').slice(0, 220),
              }))
            : recomputed.clashes,
      });
    } catch {
      return res.json({ model: 'local-fallback', ...localResult });
    }
  });

  // Step 3: North Star — 3 emotionally personal visual scene options
  router.post('/vision-coach/north-star', async (req, res) => {
    const parsedInput = visionNorthStarSchema.safeParse(req.body);
    if (!parsedInput.success) {
      return res.status(400).json({ error: parsedInput.error.issues[0]?.message || 'Invalid input' });
    }
    const localScenes = buildLocalNorthStarScenes(parsedInput.data.goals, parsedInput.data.answers);
    try {
      const prompt = [
        'Suggest exactly 3 distinct, emotionally personal, specific single-moment visual scenes to serve as the central North Star image on a 2027 vision board.',
        'Prefer from-behind, over-the-shoulder, or object/environment framing (no invented random faces). Explain why each connects to the user answers.',
        'Return ONLY valid JSON: { "scenes": [{ "id": string, "title": string, "scene": string, "why": string }] }',
        `Goals: ${JSON.stringify(parsedInput.data.goals)}`,
        `North Star Answers: ${JSON.stringify(parsedInput.data.answers)}`,
      ].join('\n');
      const out = await runUserTextOrJson(req, {
        prompt,
        json: true,
        schema: {
          type: 'object',
          properties: {
            scenes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  title: { type: 'string' },
                  scene: { type: 'string' },
                  why: { type: 'string' },
                },
                required: ['title', 'scene', 'why'],
              },
            },
          },
          required: ['scenes'],
        },
      });
      const parsed = parseJsonResponse(out.text || '{}');
      const scenes =
        Array.isArray(parsed.scenes) && parsed.scenes.length >= 3
          ? parsed.scenes.slice(0, 3).map((s, idx) => ({
              id: String(s.id || `ns-scene-${idx + 1}`),
              title: String(s.title || `Scene ${idx + 1}`).slice(0, 80),
              scene: String(s.scene || '').slice(0, 800),
              why: String(s.why || '').slice(0, 360),
            }))
          : localScenes;
      return res.json({ model: out.model, scenes });
    } catch {
      return res.json({ model: 'local-fallback', scenes: localScenes });
    }
  });

  // Step 4: Per-goal scene image prompt using person + moment + place + emotion + details
  router.post('/vision-coach/scene-prompt', async (req, res) => {
    const parsedInput = visionScenePromptSchema.safeParse(req.body);
    if (!parsedInput.success) {
      return res.status(400).json({ error: parsedInput.error.issues[0]?.message || 'Invalid scene input' });
    }
    const localPrompt = buildSceneImagePrompt({
      goal: parsedInput.data.goal,
      answers: parsedInput.data.answers,
      styleLine: parsedInput.data.style_line || DEFAULT_STYLE_LINE,
      viewMode: parsedInput.data.view_mode,
      hasReferencePhoto: parsedInput.data.has_reference_photo,
      palette: parsedInput.data.palette,
    });
    return res.json({ model: 'local-prompt-builder', prompt: localPrompt });
  });

  const hybridAuthMiddleware =
    typeof requireAuth === 'function'
      ? requireAuth
      : (req, res, next) => {
          if (!req.user?.id) {
            return res.status(401).json({ error: 'Authentication required' });
          }
          return next();
        };

  router.post('/hybrid-query', hybridAuthMiddleware, async (req, res) => {
    if (!req.user?.id) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    const parsedInput = hybridQuerySchema.safeParse(req.body);
    if (!parsedInput.success) {
      return res
        .status(400)
        .json({ error: parsedInput.error.issues[0]?.message || 'Invalid query' });
    }

    const result = await answerHybridQuery({
      pool,
      config,
      userId: req.user.id,
      query: parsedInput.data.query,
      limit: parsedInput.data.limit ?? 5,
    });
    return res.json(result);
  });

  return router;
}
