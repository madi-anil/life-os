import { Router } from 'express';
import multer from 'multer';
import {
  AI_CHAT_MODELS,
  AI_DEFAULT_CHAT_MODEL,
  AI_INLINE_DOC_LIMIT_BYTES,
  AI_MAX_DOC_BYTES,
  AI_ROLE_PRESETS,
  aiChatMessageCreateSchema,
  aiConversationCreateSchema,
  aiConversationUpdateSchema,
  aiDocAskSchema,
  resolveAllowedDocMime,
  uuidSchema,
} from '@life-os/shared';
import { AppError, validate } from '../middleware/errors.js';
import {
  generateTextWithProvider,
  mapProviderError,
  resolveUserAiRuntime,
  resolveUserAiSummary,
  resolveUserGeminiKey,
  streamChatWithProvider,
} from '../services/aiProvider.js';
import {
  createGeminiClient,
  runChatTurnInteraction,
} from '../services/geminiClient.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: AI_MAX_DOC_BYTES,
    files: 1,
  },
});

function buildStructuredAnalysisSchema() {
  return {
    type: 'object',
    properties: {
      summary: { type: 'string', description: 'Concise executive summary of the document.' },
      key_points: {
        type: 'array',
        items: { type: 'string' },
        description: 'Up to 8 important bullet points.',
      },
      action_items: {
        type: 'array',
        items: { type: 'string' },
        description: 'Actionable tasks or next steps found in the document.',
      },
      dates_and_deadlines: {
        type: 'array',
        items: { type: 'string' },
        description: 'Any notable dates, deadlines, or schedules mentioned.',
      },
      numbers_and_metrics: {
        type: 'array',
        items: { type: 'string' },
        description: 'Key amounts, totals, KPIs, or quantitative values.',
      },
      entities: {
        type: 'array',
        items: { type: 'string' },
        description: 'People, organizations, or products mentioned.',
      },
    },
    required: ['summary', 'key_points'],
  };
}

function defaultTitleFromMessage(text) {
  const clean = String(text || '').trim().replace(/\s+/g, ' ');
  if (!clean) return 'New chat';
  return clean.length > 52 ? `${clean.slice(0, 49)}...` : clean;
}

function sendSse(res, event, data) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function parseJsonSafe(raw, fallback = {}) {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function createAiChatDocsRouter({ config, pool }) {
  const router = Router();

  // --- Metadata ---
  router.get('/models', async (req, res) => {
    const userAi = req.user?.id
      ? await resolveUserAiSummary(pool, req.user.id)
      : { aiMode: 'chatbot', activeProvider: null };
    return res.json({
      defaultModel: AI_DEFAULT_CHAT_MODEL,
      models: AI_CHAT_MODELS,
      rolePresets: AI_ROLE_PRESETS,
      userAi,
    });
  });

  // --- Multi-turn Chat Conversations ---
  router.get('/chat/conversations', async (req, res) => {
    const { rows } = await pool.query(
      `SELECT c.id, c.title, c.model, c.role_preset, c.system_instruction,
              c.created_at, c.updated_at,
              COUNT(m.id)::int AS message_count
       FROM ai_conversations c
       LEFT JOIN ai_messages m ON m.conversation_id = c.id
       WHERE c.user_id = $1
       GROUP BY c.id
       ORDER BY c.updated_at DESC, c.created_at DESC
       LIMIT 100`,
      [req.user.id],
    );
    return res.json({ conversations: rows });
  });

  router.post('/chat/conversations', async (req, res) => {
    const body = validate(aiConversationCreateSchema, req.body || {});
    const preset = AI_ROLE_PRESETS.find((p) => p.id === body.role_preset);
    const systemInstruction =
      body.system_instruction.trim() || (preset ? preset.instruction : '');
    const title = body.title || 'New chat';

    const { rows } = await pool.query(
      `INSERT INTO ai_conversations (user_id, title, model, role_preset, system_instruction)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, title, model, role_preset, system_instruction, created_at, updated_at`,
      [req.user.id, title, body.model, body.role_preset, systemInstruction],
    );

    return res.status(201).json({
      conversation: { ...rows[0], message_count: 0 },
    });
  });

  router.get('/chat/conversations/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const convRes = await pool.query(
      `SELECT id, title, model, role_preset, system_instruction, created_at, updated_at
       FROM ai_conversations
       WHERE id = $1 AND user_id = $2`,
      [id, req.user.id],
    );
    if (!convRes.rows[0]) {
      throw new AppError(404, 'Conversation not found');
    }
    const msgRes = await pool.query(
      `SELECT id, role, content, model, created_at
       FROM ai_messages
       WHERE conversation_id = $1 AND user_id = $2
       ORDER BY created_at ASC, id ASC`,
      [id, req.user.id],
    );
    return res.json({
      conversation: convRes.rows[0],
      messages: msgRes.rows,
    });
  });

  router.patch('/chat/conversations/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const body = validate(aiConversationUpdateSchema, req.body || {});

    const fields = [];
    const values = [];
    let idx = 1;

    if (body.title !== undefined) {
      fields.push(`title = $${idx++}`);
      values.push(body.title);
    }
    if (body.model !== undefined) {
      fields.push(`model = $${idx++}`);
      values.push(body.model);
    }
    if (body.role_preset !== undefined) {
      fields.push(`role_preset = $${idx++}`);
      values.push(body.role_preset);
    }
    if (body.system_instruction !== undefined) {
      fields.push(`system_instruction = $${idx++}`);
      values.push(body.system_instruction);
    }
    fields.push(`updated_at = now()`);
    values.push(id, req.user.id);

    const { rows } = await pool.query(
      `UPDATE ai_conversations
       SET ${fields.join(', ')}
       WHERE id = $${idx++} AND user_id = $${idx}
       RETURNING id, title, model, role_preset, system_instruction, created_at, updated_at`,
      values,
    );
    if (!rows[0]) {
      throw new AppError(404, 'Conversation not found');
    }
    return res.json({ conversation: rows[0] });
  });

  router.delete('/chat/conversations/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const { rowCount } = await pool.query(
      `DELETE FROM ai_conversations WHERE id = $1 AND user_id = $2`,
      [id, req.user.id],
    );
    if (rowCount === 0) {
      throw new AppError(404, 'Conversation not found');
    }
    return res.status(204).end();
  });

  router.post('/chat/conversations/:id/messages', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const body = validate(aiChatMessageCreateSchema, req.body || {});

    const convRes = await pool.query(
      `SELECT id, title, model, role_preset, system_instruction, last_interaction_id
       FROM ai_conversations
       WHERE id = $1 AND user_id = $2`,
      [id, req.user.id],
    );
    const conv = convRes.rows[0];
    if (!conv) {
      throw new AppError(404, 'Conversation not found');
    }

    const historyRes = await pool.query(
      `SELECT role, content
       FROM ai_messages
       WHERE conversation_id = $1 AND user_id = $2
       ORDER BY created_at ASC, id ASC
       LIMIT 40`,
      [id, req.user.id],
    );
    const isFirstTurn = historyRes.rows.length === 0;
    const nextTitle =
      isFirstTurn && (conv.title === 'New chat' || !conv.title)
        ? defaultTitleFromMessage(body.content)
        : conv.title;

    const runtime = await resolveUserAiRuntime(pool, config, req.user.id);
    const byokProvider = runtime.activeProvider;
    const isByok = Boolean(byokProvider);
    const activeModel = isByok
      ? byokProvider.defaultModel || body.model || conv.model || AI_DEFAULT_CHAT_MODEL
      : body.model || conv.model || AI_DEFAULT_CHAT_MODEL;

    let ai = null;
    if (!isByok) {
      const geminiKeyInfo = await resolveUserGeminiKey(pool, config, req.user.id);
      if (!geminiKeyInfo.apiKey) {
        return res.status(503).json({
          error: 'No API key configured. Switch to Chatbot Copy-Paste Mode or add a key in Settings.',
          code: 'KEY_MISSING',
        });
      }
      try {
        ai = createGeminiClient({ geminiApiKey: geminiKeyInfo.apiKey });
      } catch (err) {
        const mapped = mapProviderError(err);
        return res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
      }
    }

    // Persist the user message first so thread history stays intact even if provider errors
    const userMsgRes = await pool.query(
      `INSERT INTO ai_messages (conversation_id, user_id, role, content, model)
       VALUES ($1, $2, 'user', $3, $4)
       RETURNING id, role, content, model, created_at`,
      [id, req.user.id, body.content, activeModel],
    );
    const userMsg = userMsgRes.rows[0];

    const wantsStream =
      body.stream === true || String(req.headers.accept || '').includes('text/event-stream');

    if (wantsStream) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();
      sendSse(res, 'user_message', { message: userMsg, title: nextTitle });

      let replyText = '';
      let nextInteractionId = null;

      try {
        const systemInstruction = conv.system_instruction || undefined;
        if (isByok) {
          const streamed = await streamChatWithProvider({
            providerConfig: byokProvider,
            systemInstruction,
            historyMessages: historyRes.rows,
            userMessage: body.content,
            onDelta: (delta) => {
              replyText += delta;
              sendSse(res, 'delta', { text: delta });
            },
          });
          if (!replyText) replyText = streamed.text || '';
          nextInteractionId = streamed.interactionId || null;
        } else {
          const attemptStream = async (usePrevId) => {
            const input =
              !usePrevId && historyRes.rows.length > 0
                ? [
                    ...historyRes.rows.map((m) => ({
                      type: m.role === 'model' ? 'model_output' : 'user_input',
                      content: [{ type: 'text', text: m.content }],
                    })),
                    { type: 'user_input', content: [{ type: 'text', text: body.content }] },
                  ]
                : body.content;

            const stream = await ai.interactions.create({
              model: activeModel,
              input,
              ...(systemInstruction ? { system_instruction: systemInstruction } : {}),
              ...(usePrevId && conv.last_interaction_id
                ? { previous_interaction_id: conv.last_interaction_id }
                : {}),
              store: true,
              stream: true,
            });

            for await (const event of stream) {
              if (
                (event.event_type === 'interaction.created' ||
                  event.event_type === 'interaction.completed') &&
                event.interaction?.id
              ) {
                nextInteractionId = event.interaction.id;
              } else if (
                event.event_type === 'step.delta' &&
                event.delta?.type === 'text' &&
                event.delta.text
              ) {
                replyText += event.delta.text;
                sendSse(res, 'delta', { text: event.delta.text });
              }
            }
          };

          try {
            await attemptStream(Boolean(conv.last_interaction_id));
          } catch (err) {
            const status = err?.status || err?.statusCode;
            if (!replyText && conv.last_interaction_id && (status === 400 || status === 404)) {
              await attemptStream(false);
            } else {
              throw err;
            }
          }
        }

        if (!replyText.trim()) {
          throw Object.assign(new Error('Provider returned an empty response.'), { status: 502 });
        }

        const modelMsgRes = await pool.query(
          `INSERT INTO ai_messages (conversation_id, user_id, role, content, model, interaction_id)
           VALUES ($1, $2, 'model', $3, $4, $5)
           RETURNING id, role, content, model, created_at`,
          [id, req.user.id, replyText, activeModel, nextInteractionId],
        );

        await pool.query(
          `UPDATE ai_conversations
           SET title = $1, model = $2, last_interaction_id = COALESCE($3, last_interaction_id), updated_at = now()
           WHERE id = $4 AND user_id = $5`,
          [nextTitle, activeModel, nextInteractionId, id, req.user.id],
        );

        sendSse(res, 'done', {
          message: modelMsgRes.rows[0],
          title: nextTitle,
          model: activeModel,
          provider: isByok ? byokProvider.provider : 'gemini',
          last4: isByok ? byokProvider.last4 || null : null,
        });
        res.end();
        return undefined;
      } catch (err) {
        const mapped = mapProviderError(
          err,
          'Chat reply failed.',
          isByok ? byokProvider.apiKey : '',
        );
        sendSse(res, 'error', { error: mapped.message, status: mapped.status, code: mapped.code });
        res.end();
        return undefined;
      }
    }

    try {
      const result = isByok
        ? {
            ...(await generateTextWithProvider({
              providerConfig: byokProvider,
              systemInstruction: conv.system_instruction || undefined,
              historyMessages: historyRes.rows,
              userMessage: body.content,
            })),
            interactionId: null,
          }
        : await runChatTurnInteraction({
            ai,
            model: activeModel,
            systemInstruction: conv.system_instruction || undefined,
            userMessage: body.content,
            previousInteractionId: conv.last_interaction_id,
            historyMessages: historyRes.rows,
          });

      if (!result.text.trim()) {
        return res.status(502).json({ error: 'Provider returned an empty response.' });
      }

      const modelMsgRes = await pool.query(
        `INSERT INTO ai_messages (conversation_id, user_id, role, content, model, interaction_id)
         VALUES ($1, $2, 'model', $3, $4, $5)
         RETURNING id, role, content, model, created_at`,
        [id, req.user.id, result.text, activeModel, result.interactionId],
      );

      await pool.query(
        `UPDATE ai_conversations
         SET title = $1, model = $2, last_interaction_id = COALESCE($3, last_interaction_id), updated_at = now()
         WHERE id = $4 AND user_id = $5`,
        [nextTitle, activeModel, result.interactionId, id, req.user.id],
      );

      return res.status(201).json({
        userMessage: userMsg,
        assistantMessage: modelMsgRes.rows[0],
        title: nextTitle,
        model: activeModel,
        provider: isByok ? byokProvider.provider : 'gemini',
        last4: isByok ? byokProvider.last4 || null : null,
      });
    } catch (err) {
      const mapped = mapProviderError(
        err,
        'Chat reply failed.',
        isByok ? byokProvider.apiKey : '',
      );
      return res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // --- Document & File Analyzer (.pdf, .docx, .xlsx, .pptx, .txt, .md, .csv) ---
  router.get('/docs', async (req, res) => {
    const { rows } = await pool.query(
      `SELECT id, filename, mime_type, size_bytes, model, prompt_used,
              summary_text, structured_json, gemini_file_expires_at, created_at
       FROM ai_documents
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.user.id],
    );
    return res.json({ documents: rows });
  });

  router.get('/docs/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const docRes = await pool.query(
      `SELECT id, filename, mime_type, size_bytes, model, prompt_used,
              summary_text, structured_json, extracted_text_preview,
              gemini_file_expires_at, created_at
       FROM ai_documents
       WHERE id = $1 AND user_id = $2`,
      [id, req.user.id],
    );
    if (!docRes.rows[0]) {
      throw new AppError(404, 'Document not found');
    }
    const qaRes = await pool.query(
      `SELECT id, question, answer, model, created_at
       FROM ai_document_qa
       WHERE document_id = $1 AND user_id = $2
       ORDER BY created_at ASC, id ASC`,
      [id, req.user.id],
    );
    return res.json({
      document: docRes.rows[0],
      qa: qaRes.rows,
    });
  });

  router.delete('/docs/:id', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const { rowCount } = await pool.query(
      `DELETE FROM ai_documents WHERE id = $1 AND user_id = $2`,
      [id, req.user.id],
    );
    if (rowCount === 0) {
      throw new AppError(404, 'Document not found');
    }
    return res.status(204).end();
  });

  router.post(
    '/docs/analyze',
    (req, res, next) => {
      upload.single('file')(req, res, (err) => {
        if (!err) return next();
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res
            .status(413)
            .json({ error: `File too large. Maximum size is ${Math.round(AI_MAX_DOC_BYTES / (1024 * 1024))} MB.` });
        }
        return res.status(400).json({ error: err.message || 'File upload failed.' });
      });
    },
    async (req, res) => {
      const file = req.file;
      if (!file) {
        return res.status(400).json({
          error: 'Attach a file (.pdf, .docx, .xlsx, .pptx, .txt, .md, or .csv).',
        });
      }

      const check = resolveAllowedDocMime(file.originalname, file.mimetype);
      if (!check.ok) {
        return res.status(400).json({ error: check.error });
      }

      const prompt = String(
        req.body?.prompt ||
          'Summarize the key points, extract action items, dates, numbers/metrics, and entities.',
      )
        .trim()
        .slice(0, 1500);

      const geminiKeyInfo = await resolveUserGeminiKey(pool, config, req.user.id);
      if (!geminiKeyInfo.apiKey) {
        return res.status(503).json({
          error: 'Add a Gemini API key in Settings > AI & BYOK to analyze binary documents (.pdf/.docx/.xlsx/.pptx).',
          code: 'KEY_MISSING',
        });
      }
      let ai;
      try {
        ai = createGeminiClient({ geminiApiKey: geminiKeyInfo.apiKey });
      } catch (err) {
        const mapped = mapProviderError(err, 'Gemini client init failed.', geminiKeyInfo.apiKey);
        return res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
      }

      const isTextLike = check.mimeType.startsWith('text/');
      const preview = isTextLike ? file.buffer.toString('utf8').slice(0, 4000) : '';

      try {
        let docInputBlock;
        let geminiFileUri = null;
        let geminiFileName = null;
        let geminiFileExpiresAt = null;

        if (file.size > AI_INLINE_DOC_LIMIT_BYTES && ai.files?.upload) {
          const blob = new Blob([file.buffer], { type: check.mimeType });
          const uploaded = await ai.files.upload({
            file: blob,
            config: { mimeType: check.mimeType, displayName: file.originalname },
          });
          geminiFileUri = uploaded.uri || null;
          geminiFileName = uploaded.name || null;
          geminiFileExpiresAt = uploaded.expirationTime
            ? new Date(uploaded.expirationTime).toISOString()
            : new Date(Date.now() + 47 * 60 * 60 * 1000).toISOString();

          docInputBlock = {
            type: 'document',
            mime_type: check.mimeType,
            uri: uploaded.uri,
          };
        } else if (isTextLike) {
          docInputBlock = {
            type: 'text',
            text: `Filename: ${file.originalname}\n\n${file.buffer.toString('utf8').slice(0, 120000)}`,
          };
        } else {
          docInputBlock = {
            type: 'document',
            mime_type: check.mimeType,
            data: file.buffer.toString('base64'),
          };
        }

        const interaction = await ai.interactions.create({
          model: AI_DEFAULT_CHAT_MODEL,
          input: [
            docInputBlock,
            {
              type: 'text',
              text: `${prompt}\n\nReturn structured JSON matching the schema.`,
            },
          ],
          system_instruction:
            'You are a precise document analyst. Base every fact strictly on the uploaded file. Do not invent missing details.',
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: buildStructuredAnalysisSchema(),
          },
          store: false,
        });

        const rawJson = interaction.output_text?.trim() || '{}';
        const structured = parseJsonSafe(rawJson, { summary: rawJson, key_points: [] });
        const summaryText =
          typeof structured.summary === 'string' && structured.summary.trim()
            ? structured.summary.trim()
            : rawJson;

        const { rows } = await pool.query(
          `INSERT INTO ai_documents (
             user_id, filename, mime_type, size_bytes, model, prompt_used,
             summary_text, structured_json, extracted_text_preview,
             gemini_file_uri, gemini_file_name, gemini_file_expires_at
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11, $12)
           RETURNING id, filename, mime_type, size_bytes, model, prompt_used,
                     summary_text, structured_json, gemini_file_expires_at, created_at`,
          [
            req.user.id,
            String(file.originalname || 'document').slice(0, 255),
            check.mimeType,
            file.size,
            AI_DEFAULT_CHAT_MODEL,
            prompt,
            summaryText,
            JSON.stringify(structured),
            preview,
            geminiFileUri,
            geminiFileName,
            geminiFileExpiresAt,
          ],
        );

        return res.status(201).json({ document: rows[0], qa: [] });
      } catch (err) {
        const mapped = mapProviderError(err, 'Document analysis failed.', geminiKeyInfo.apiKey);
        return res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
      }
    },
  );

  router.post('/docs/:id/ask', async (req, res) => {
    const id = validate(uuidSchema, req.params.id);
    const body = validate(aiDocAskSchema, req.body || {});

    const docRes = await pool.query(
      `SELECT id, filename, mime_type, summary_text, structured_json,
              extracted_text_preview, gemini_file_uri, gemini_file_expires_at
       FROM ai_documents
       WHERE id = $1 AND user_id = $2`,
      [id, req.user.id],
    );
    const doc = docRes.rows[0];
    if (!doc) {
      throw new AppError(404, 'Document not found');
    }

    const geminiKeyInfo = await resolveUserGeminiKey(pool, config, req.user.id);
    if (!geminiKeyInfo.apiKey) {
      return res.status(503).json({
        error: 'Add a Gemini API key in Settings > AI & BYOK to ask follow-up questions on documents.',
        code: 'KEY_MISSING',
      });
    }
    let ai;
    try {
      ai = createGeminiClient({ geminiApiKey: geminiKeyInfo.apiKey });
    } catch (err) {
      const mapped = mapProviderError(err, 'Gemini client init failed.', geminiKeyInfo.apiKey);
      return res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }

    const hasValidFileUri =
      Boolean(doc.gemini_file_uri) &&
      (!doc.gemini_file_expires_at || new Date(doc.gemini_file_expires_at).getTime() > Date.now());

    const inputBlocks = [];
    if (hasValidFileUri) {
      inputBlocks.push({
        type: 'document',
        mime_type: doc.mime_type,
        uri: doc.gemini_file_uri,
      });
    } else {
      const contextText = [
        `Document: ${doc.filename} (${doc.mime_type})`,
        `Summary: ${doc.summary_text}`,
        `Extracted Structure: ${JSON.stringify(doc.structured_json || {})}`,
        doc.extracted_text_preview ? `Text Excerpt:\n${doc.extracted_text_preview}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');
      inputBlocks.push({ type: 'text', text: contextText });
    }
    inputBlocks.push({
      type: 'text',
      text: `Question about the document: ${body.question}`,
    });

    try {
      const interaction = await ai.interactions.create({
        model: AI_DEFAULT_CHAT_MODEL,
        input: inputBlocks,
        system_instruction:
          'Answer strictly using the provided document content or extracted summary. If the detail is not present, say so clearly and suggest re-uploading the original file if needed.',
        store: false,
      });
      const answer = interaction.output_text?.trim() || '';
      if (!answer) {
        return res.status(502).json({ error: 'Gemini returned an empty answer.' });
      }

      const qaRes = await pool.query(
        `INSERT INTO ai_document_qa (document_id, user_id, question, answer, model)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, question, answer, model, created_at`,
        [id, req.user.id, body.question, answer, AI_DEFAULT_CHAT_MODEL],
      );

      return res.status(201).json({
        qaItem: qaRes.rows[0],
        usedLiveFile: hasValidFileUri,
      });
    } catch (err) {
      const mapped = mapProviderError(err, 'Document question failed.', geminiKeyInfo.apiKey);
      return res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  return router;
}
