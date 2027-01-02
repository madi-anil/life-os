import { z } from 'zod';

export const AI_MODES = ['chatbot', 'byok'];
export const AI_BYOK_PROVIDERS = ['gemini', 'nvidia', 'grok', 'claude', 'custom'];

export const AI_CHATBOT_LAUNCHERS = [
  { id: 'gemini', label: 'Gemini', url: 'https://gemini.google.com/app' },
  { id: 'chatgpt', label: 'ChatGPT', url: 'https://chatgpt.com/' },
  { id: 'claude', label: 'Claude', url: 'https://claude.ai/new' },
  { id: 'grok', label: 'Grok', url: 'https://grok.com/' },
];

export const AI_BYOK_PROVIDER_META = {
  gemini: {
    id: 'gemini',
    label: 'Gemini',
    shortLabel: 'Gemini',
    baseUrl: null,
    defaultModel: 'gemini-3.5-flash-lite',
    suggestedModels: [
      { id: 'gemini-3.5-flash-lite', label: 'gemini-3.5-flash-lite (up to 500/day free)' },
      { id: 'gemini-helium', label: 'gemini-helium (20/day free, stronger reasoning)' },
    ],
    keyPlaceholder: 'AIza...',
    docsUrl: 'https://aistudio.google.com/apikey',
    docsLabel: 'Get key at Google AI Studio',
    tierNote: 'Free tier available (gemini-3.5-flash-lite gives up to 500/day; gemini-helium 20/day). Also powers PDF/audio analysis.',
    steps: [
      'Open Google AI Studio and sign in with your Google account.',
      'Click "Create API key" (pick any project when prompted).',
      'Copy the key starting with AIza... and paste it below.',
      'Click Save, then Test Key to verify your connection.',
    ],
  },
  nvidia: {
    id: 'nvidia',
    label: 'NVIDIA NIM',
    shortLabel: 'NVIDIA NIM',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    defaultModel: 'meta/llama-3.3-70b-instruct',
    suggestedModels: [
      { id: 'meta/llama-3.3-70b-instruct', label: 'meta/llama-3.3-70b-instruct' },
      { id: 'deepseek-ai/deepseek-r1', label: 'deepseek-ai/deepseek-r1' },
      { id: 'mistralai/mistral-large-2-instruct', label: 'mistralai/mistral-large-2-instruct' },
    ],
    keyPlaceholder: 'nvapi-...',
    docsUrl: 'https://build.nvidia.com/settings/api-keys',
    docsLabel: 'Get key at NVIDIA Build',
    tierNote: 'Free tier credits available. OpenAI-compatible chat endpoint.',
    steps: [
      'Open NVIDIA Build API Keys and sign in (free account).',
      'Click "Generate API Key" and give it a name like Life-OS.',
      'Copy the key starting with nvapi-... and paste it below.',
      'Click Save, then Test Key to confirm access.',
    ],
  },
  grok: {
    id: 'grok',
    label: 'Grok',
    shortLabel: 'Grok',
    baseUrl: 'https://api.x.ai/v1',
    defaultModel: 'grok-3-mini',
    suggestedModels: [
      { id: 'grok-3-mini', label: 'grok-3-mini (fast, low cost)' },
      { id: 'grok-3', label: 'grok-3' },
    ],
    keyPlaceholder: 'xai-...',
    docsUrl: 'https://console.x.ai/',
    docsLabel: 'Get key at xAI Console',
    tierNote: 'Prepaid credits required. OpenAI-compatible endpoint.',
    steps: [
      'Sign in at the xAI Console and add prepaid API credits.',
      'Go to API Keys and click "Create API key".',
      'Copy the key starting with xai-... and paste it below.',
      'Click Save, then Test Key to verify.',
    ],
  },
  claude: {
    id: 'claude',
    label: 'Claude',
    shortLabel: 'Claude',
    baseUrl: 'https://api.anthropic.com/v1/messages',
    defaultModel: 'claude-3-5-haiku-latest',
    suggestedModels: [
      { id: 'claude-3-5-haiku-latest', label: 'claude-3-5-haiku-latest (fast)' },
      { id: 'claude-sonnet-4-20250514', label: 'claude-sonnet-4-20250514 (deep)' },
    ],
    keyPlaceholder: 'sk-ant-...',
    docsUrl: 'https://platform.claude.com/keys/api-keys',
    docsLabel: 'Get key at Anthropic Console',
    tierNote: 'Prepaid credits required. Uses the Anthropic Messages API.',
    steps: [
      'Open the Anthropic Console and add prepaid billing credits.',
      'Navigate to API Keys and select "Create Key".',
      'Copy the key starting with sk-ant-... and paste it below.',
      'Click Save, then Test Key to verify.',
    ],
  },
  custom: {
    id: 'custom',
    label: 'Custom',
    shortLabel: 'Custom',
    baseUrl: '',
    defaultModel: '',
    suggestedModels: [],
    keyPlaceholder: 'sk-...',
    docsUrl: '',
    docsLabel: '',
    tierNote: 'Any HTTPS OpenAI-compatible /v1 endpoint (e.g., OpenRouter, Together, Groq).',
    steps: [
      'Copy the HTTPS base URL from your provider (ending in /v1, without /chat/completions).',
      'Enter the exact model ID supported by your provider.',
      'Paste your API key below — it is encrypted at rest on the server.',
      'Click Save, then Test Key to confirm connectivity.',
    ],
  },
};

export const aiSettingsPatchSchema = z.object({
  aiMode: z.enum(AI_MODES, { error: 'Choose chatbot or byok mode' }),
});

export const aiProviderParamSchema = z.enum(AI_BYOK_PROVIDERS, {
  error: 'Unsupported AI provider',
});

export const aiProviderUpsertSchema = z.object({
  apiKey: z.string().trim().min(6, { error: 'API key looks too short' }).max(512).optional(),
  defaultModel: z.string().trim().max(160).optional(),
  baseUrl: z.string().trim().max(300).optional().nullable(),
  isActive: z.boolean().optional(),
});

export function formatProviderBadge(activeProvider) {
  if (!activeProvider || !activeProvider.provider) return null;
  const meta = AI_BYOK_PROVIDER_META[activeProvider.provider];
  const label = meta?.shortLabel || activeProvider.provider;
  return activeProvider.last4 ? `${label} ••••${activeProvider.last4}` : label;
}

export function extractJsonBlock(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return null;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text;
  try {
    return JSON.parse(candidate);
  } catch {
    const startObj = candidate.indexOf('{');
    const endObj = candidate.lastIndexOf('}');
    if (startObj >= 0 && endObj > startObj) {
      try {
        return JSON.parse(candidate.slice(startObj, endObj + 1));
      } catch {
        // ignore
      }
    }
    const startArr = candidate.indexOf('[');
    const endArr = candidate.lastIndexOf(']');
    if (startArr >= 0 && endArr > startArr) {
      try {
        return JSON.parse(candidate.slice(startArr, endArr + 1));
      } catch {
        // ignore
      }
    }
    return null;
  }
}

export function buildMorningBriefBridgePrompt({
  tasks = [],
  habits = [],
  expensesTotal = 0,
  energy = null,
  tuneNote = '',
} = {}) {
  const lines = [
    'You are my calm daily planning coach in 2027 Life-OS.',
    'Create a concise Morning Brief with 3 to 4 actionable cards tailored to my context below.',
    'Return ONLY valid JSON matching this shape (no extra text):',
    '{"cards":[{"headline":"short title","summary":"2 concise sentences","category":"Focus|Health|Money|Mindset","checklist":["step 1","step 2"]}]}',
    '',
    'My context for today:',
  ];
  if (tasks.length > 0) lines.push(`- Today tasks: ${tasks.slice(0, 8).join('; ')}`);
  if (habits.length > 0) lines.push(`- Habits to protect: ${habits.slice(0, 8).join('; ')}`);
  if (Number.isFinite(Number(expensesTotal)) && Number(expensesTotal) > 0) {
    lines.push(`- Recent spending total: INR ${Math.round(Number(expensesTotal))}`);
  }
  if (energy) lines.push(`- Energy level: ${energy}/5`);
  if (tuneNote) lines.push(`- Extra focus note: ${tuneNote}`);
  if (lines.length === 7) lines.push('- General fresh start for a calm, high-focus day.');
  return lines.join('\n');
}

export function buildVisionCoachBridgePrompt({ answers = [], templateName = 'Editorial Clean' } = {}) {
  const answered = (answers || []).filter((a) => a && String(a.answer || '').trim());
  const lines = [
    'You are my 2027 Vision Board Coach in Life-OS.',
    `Template style: ${templateName}`,
    'Turn my reflections below into a clear, inspiring Vision Board draft.',
    'Return ONLY valid JSON matching this shape:',
    '{"title":"board title","anchor_quote":"1 short grounded quote","style_line":"visual aesthetic direction","areas":[{"name":"area name","items":[{"type":"text","content":"concise vision statement"}]}]}',
    '',
    'My reflections:',
  ];
  if (answered.length > 0) {
    for (const a of answered) {
      lines.push(`- [${a.topic || 'Focus'}] ${a.question}: ${a.answer}`);
    }
  } else {
    lines.push('- Help me design a calm, ambitious 2027 across Health, Career, Money, and Joy.');
  }
  return lines.join('\n');
}

export function buildAskMoneyBridgePrompt({ question, month, summary = {} } = {}) {
  const lines = [
    'You are a concise personal finance coach inside 2027 Life-OS.',
    'Answer in 2 to 4 practical sentences using INR (₹). Do not invent transactions.',
    `Month: ${month || 'current month'}`,
    `My question: ${question || 'How is my spending paced this month?'}`,
  ];
  if (summary && Object.keys(summary).length > 0) {
    lines.push('', `Aggregated totals: ${JSON.stringify(summary)}`);
  }
  return lines.join('\n');
}

export function buildWardrobeBridgePrompt({ prompt, weather = 'mild', items = [] } = {}) {
  const compact = (items || []).slice(0, 60).map((it) => ({
    id: it.id,
    name: it.name,
    category: it.category,
    colors: it.colors,
    occasions: it.occasions,
  }));
  return [
    'You are my private wardrobe stylist inside 2027 Life-OS.',
    'Build 2 complete outfit looks using ONLY exact item IDs from my wardrobe below.',
    'Return ONLY valid JSON matching:',
    '{"looks":[{"title":"look name","itemIds":[1,2],"whyItWorks":"short note"}]}',
    '',
    `Occasion / request: ${prompt || 'Clean everyday look'}`,
    `Weather: ${weather}`,
    `Wardrobe items: ${JSON.stringify(compact)}`,
  ].join('\n');
}
