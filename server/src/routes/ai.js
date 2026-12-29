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

function handleGeminiError(err, res, fallback) {
  const status = typeof err?.status === 'number' ? err.status : 500;
  const msg = err instanceof Error ? err.message : fallback;
  if (status === 400 && /API_KEY_INVALID/i.test(msg)) {
    return res.status(400).json({ error: 'Gemini API key appears invalid.' });
  }
  if (status === 403 || /PERMISSION_DENIED/i.test(msg)) {
    return res.status(403).json({ error: 'Gemini API permission denied.' });
  }
  if (status === 429 || /RESOURCE_EXHAUSTED/i.test(msg)) {
    return res
      .status(429)
      .json({ error: 'Gemini rate limit or quota reached. Please wait a moment and try again.' });
  }
  return res.status(status >= 400 && status < 600 ? status : 500).json({ error: msg || fallback });
}

export function createAiRouter({ config, pool = null, requireAuth = null }) {
  const router = express.Router();

  function requireKey(res) {
    const key = config.geminiApiKey?.trim() || process.env.GEMINI_API_KEY?.trim();
    if (!key) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
      });
      return null;
    }
    return key;
  }

  router.post('/morning-brief', async (req, res) => {
    const language = String(req.body?.language || 'en').toLowerCase();
    if (language !== 'en') {
      return res.status(400).json({
        error: 'Only English is active right now. Telugu and Hindi are locked placeholders.',
      });
    }
    const apiKey = requireKey(res);
    if (!apiKey) return undefined;

    try {
      const prompt = buildMorningBriefPrompt({
        context: req.body?.context && typeof req.body.context === 'object' ? req.body.context : {},
        tuneNote: String(req.body?.tuneNote || '').trim().slice(0, 300),
        likedTopics: Array.isArray(req.body?.likedTopics) ? req.body.likedTopics : [],
        dislikedTopics: Array.isArray(req.body?.dislikedTopics) ? req.body.dislikedTopics : [],
      });

      const data = await callGeminiRest({
        apiKey,
        path: 'v1beta/models/gemini-2.0-flash:generateContent',
        body: {
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        },
      });

      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (!rawText) {
        return res.status(502).json({ error: 'Gemini returned an empty Morning Brief.' });
      }
      const parsed = JSON.parse(rawText);
      const cards = normalizeMorningBriefCards(Array.isArray(parsed) ? parsed : parsed?.cards);
      return res.json({ model: 'gemini-helium', language: 'en', cards });
    } catch (err) {
      return handleGeminiError(err, res, 'Morning Brief generation failed.');
    }
  });

  router.post('/analyze-doc', async (req, res) => {
    const apiKey = requireKey(res);
    if (!apiKey) return undefined;

    const text = String(req.body?.text || '').trim();
    if (!text) {
      return res.status(400).json({ error: 'Provide text to analyze.' });
    }
    const prompt = String(
      req.body?.prompt ||
        'Summarize the key points, extract actionable tasks with suggested priorities, and list any dates or budgets found.',
    ).trim();

    try {
      const data = await callGeminiRest({
        apiKey,
        path: 'v1beta/models/gemini-2.0-flash:generateContent',
        body: {
          contents: [{ role: 'user', parts: [{ text: `${prompt}\n\n---\n${text.slice(0, 20000)}` }] }],
        },
      });
      const analysis = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (!analysis) return res.status(502).json({ error: 'No analysis returned.' });
      return res.json({ analysis, model: 'gemini-helium', filename: 'Inline Note' });
    } catch (err) {
      return handleGeminiError(err, res, 'Document analysis failed.');
    }
  });

  router.post('/decide', async (req, res) => {
    const apiKey = requireKey(res);
    if (!apiKey) return undefined;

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
      const data = await callGeminiRest({
        apiKey,
        path: 'v1beta/models/gemini-2.0-flash:generateContent',
        body: {
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        },
      });
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (!rawText) return res.status(502).json({ error: 'No decision returned.' });
      const parsed = JSON.parse(rawText);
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
    const apiKey = requireKey(res);
    if (!apiKey) return undefined;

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
      const requests = [query, ...cappedDocs.map((d) => `${d.title}\n${d.text}`)].map((t) => ({
        model: 'models/text-embedding-004',
        content: { parts: [{ text: t }] },
      }));
      const data = await callGeminiRest({
        apiKey,
        path: 'v1beta/models/text-embedding-004:batchEmbedContents',
        body: { requests },
      });
      const embeddings = data?.embeddings || [];
      const queryVec = embeddings[0]?.values || [];
      const ranked = cappedDocs
        .map((doc, idx) => ({
          ...doc,
          score: cosineSimilarity(queryVec, embeddings[idx + 1]?.values || []),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 10);

      return res.json({ model: 'gemini-embedding-2', results: ranked });
    } catch (err) {
      return handleGeminiError(err, res, 'Semantic search failed.');
    }
  });

  router.post('/tts', async (req, res) => {
    const apiKey = requireKey(res);
    if (!apiKey) return undefined;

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

    const apiKey = config.geminiApiKey?.trim() || process.env.GEMINI_API_KEY?.trim();
    const hasReferencePhoto = Boolean(input.has_reference_photo);
    const northStar = input.north_star || null;
    const styleLine = input.style_line || DEFAULT_STYLE_LINE;

    if (!apiKey) {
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

      const data = await callGeminiRest({
        apiKey,
        path: 'v1beta/models/gemini-2.0-flash:generateContent',
        body: {
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        },
      });
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const parsed = JSON.parse(rawText);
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
        model: 'gemini-2.0-flash',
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
    const apiKey = config.geminiApiKey?.trim() || process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return res.json({ model: 'local-fallback', ...localResult });
    }
    try {
      const prompt = [
        'Sort these 2027 goals into HAVE (acquire/own), DO (experiences/actions/achievements), and BE (character/health/relationships/daily life).',
        'Identify any major imbalance between HAVE, DO, and BE, plus 1-3 realistic goal clashes/contradictions (competing time or money). Do NOT decide priorities for the user.',
        'Return ONLY valid JSON: { "buckets": [{ "id": string, "bucket": "have"|"do"|"be" }], "imbalances": [string], "clashes": [{ "id": string, "title": string, "note": string }] }',
        `Goals: ${JSON.stringify(parsedInput.data.goals)}`,
      ].join('\n');
      const data = await callGeminiRest({
        apiKey,
        path: 'v1beta/models/gemini-2.0-flash:generateContent',
        body: {
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        },
      });
      const parsed = JSON.parse(data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}');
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
        model: 'gemini-2.0-flash',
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
    const apiKey = config.geminiApiKey?.trim() || process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return res.json({ model: 'local-fallback', scenes: localScenes });
    }
    try {
      const prompt = [
        'Suggest exactly 3 distinct, emotionally personal, specific single-moment visual scenes to serve as the central North Star image on a 2027 vision board.',
        'Prefer from-behind, over-the-shoulder, or object/environment framing (no invented random faces). Explain why each connects to the user answers.',
        'Return ONLY valid JSON: { "scenes": [{ "id": string, "title": string, "scene": string, "why": string }] }',
        `Goals: ${JSON.stringify(parsedInput.data.goals)}`,
        `North Star Answers: ${JSON.stringify(parsedInput.data.answers)}`,
      ].join('\n');
      const data = await callGeminiRest({
        apiKey,
        path: 'v1beta/models/gemini-2.0-flash:generateContent',
        body: {
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        },
      });
      const parsed = JSON.parse(data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}');
      const scenes =
        Array.isArray(parsed.scenes) && parsed.scenes.length >= 3
          ? parsed.scenes.slice(0, 3).map((s, idx) => ({
              id: String(s.id || `ns-scene-${idx + 1}`),
              title: String(s.title || `Scene ${idx + 1}`).slice(0, 80),
              scene: String(s.scene || '').slice(0, 800),
              why: String(s.why || '').slice(0, 360),
            }))
          : localScenes;
      return res.json({ model: 'gemini-2.0-flash', scenes });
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
