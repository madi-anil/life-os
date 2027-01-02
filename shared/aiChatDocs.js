import { z } from 'zod';

export const AI_DEFAULT_CHAT_MODEL = 'gemini-helium';

export const AI_CHAT_MODELS = Object.freeze([
  {
    id: 'gemini-helium',
    label: 'Gemini Helium',
    description: 'Balanced everyday chat & synthesis',
    paid: false,
    default: true,
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    description: 'Fastest lightweight replies',
    paid: false,
    default: false,
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon',
    description: 'Complex interactive reasoning & coding',
    paid: true,
    default: false,
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon',
    description: 'Deep reasoning & architectural analysis',
    paid: true,
    default: false,
  },
]);

export const AI_CHAT_MODEL_IDS = Object.freeze(AI_CHAT_MODELS.map((m) => m.id));

export const AI_ROLE_PRESETS = Object.freeze([
  {
    id: 'assistant',
    label: 'Calm Assistant',
    instruction:
      'You are a thoughtful, clear, and practical personal assistant inside a 2027 life planner. Give concise, well-structured answers.',
  },
  {
    id: 'coach',
    label: 'Planning Coach',
    instruction:
      'You are a supportive 2027 goal and habit coach. Help break big ambitions into realistic weekly blocks, tiny daily habits, and kind accountability.',
  },
  {
    id: 'analyst',
    label: 'Research Analyst',
    instruction:
      'You are a rigorous analyst. Structure answers with key findings, trade-offs, assumptions, and concrete next steps.',
  },
  {
    id: 'writer',
    label: 'Editor & Writer',
    instruction:
      'You are a crisp editor and writing partner. Improve clarity, tone, and structure while preserving the user voice.',
  },
  {
    id: 'custom',
    label: 'Custom Role',
    instruction: '',
  },
]);

export const AI_ALLOWED_DOC_MIME_MAP = Object.freeze({
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.csv': 'text/csv',
});

export const AI_ALLOWED_DOC_MIMES = Object.freeze(Object.values(AI_ALLOWED_DOC_MIME_MAP));
export const AI_ALLOWED_DOC_EXTS = Object.freeze(Object.keys(AI_ALLOWED_DOC_MIME_MAP));
export const AI_MAX_DOC_BYTES = 20 * 1024 * 1024; // 20 MB
export const AI_INLINE_DOC_LIMIT_BYTES = 4 * 1024 * 1024; // 4 MB -> switch to Files API above this

export function resolveAllowedDocMime(filename, declaredMime = '') {
  const safeName = String(filename || '').trim().toLowerCase();
  const extMatch = safeName.match(/\.[a-z0-9]+$/);
  const ext = extMatch ? extMatch[0] : '';
  if (ext && AI_ALLOWED_DOC_MIME_MAP[ext]) {
    return { ok: true, ext, mimeType: AI_ALLOWED_DOC_MIME_MAP[ext] };
  }
  const normMime = String(declaredMime || '').trim().toLowerCase().split(';')[0];
  if (normMime && AI_ALLOWED_DOC_MIMES.includes(normMime)) {
    const matchedExt =
      Object.entries(AI_ALLOWED_DOC_MIME_MAP).find(([, v]) => v === normMime)?.[0] || '';
    return { ok: true, ext: matchedExt, mimeType: normMime };
  }
  return {
    ok: false,
    error: `Unsupported file type. Allowed: ${AI_ALLOWED_DOC_EXTS.join(', ')}`,
  };
}

export function isPaidAiModel(modelId) {
  return AI_CHAT_MODELS.some((m) => m.id === modelId && m.paid);
}

export const aiConversationCreateSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  model: z.enum(AI_CHAT_MODEL_IDS).default(AI_DEFAULT_CHAT_MODEL),
  role_preset: z.string().trim().min(1).max(60).default('assistant'),
  system_instruction: z.string().max(4000).default(''),
});

export const aiConversationUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    model: z.enum(AI_CHAT_MODEL_IDS).optional(),
    role_preset: z.string().trim().min(1).max(60).optional(),
    system_instruction: z.string().max(4000).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Provide at least one field to update' });

export const aiChatMessageCreateSchema = z.object({
  content: z.string().trim().min(1, 'Message cannot be empty').max(16000),
  model: z.enum(AI_CHAT_MODEL_IDS).optional(),
  stream: z.boolean().optional(),
});

export const aiDocAskSchema = z.object({
  question: z.string().trim().min(1, 'Enter a question').max(2000),
});
