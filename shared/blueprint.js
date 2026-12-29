import { z } from 'zod';

// Skip Zod's `new Function` JIT probe so strict CSPs without 'unsafe-eval' report zero violations.
z.config({ jitless: true });

export const BLUEPRINT_SCHEMA_VERSION = 'life-os-blueprint-v1';

export const ALLOWED_NAV_MODULES = Object.freeze([
  'tasks',
  'board',
  'vision',
  'morning-brief',
  'wrapup',
  'recap',
  'tracker',
  'ai',
  'workspace',
  'diary',
  'money',
  'icks',
  'circle',
  'wardrobe',
]);

export const PROTECTED_MODULES = Object.freeze(['today', 'settings']);

const PROTECTED_MODULE_SET = new Set(PROTECTED_MODULES);
const DANGEROUS_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const UNSAFE_MARKUP_RE = /<\s*script|javascript\s*:|onerror\s*=|onload\s*=/i;

function safeString(schema, label = 'Field') {
  return schema.refine((val) => !UNSAFE_MARKUP_RE.test(val), {
    error: `${label} contains disallowed script or markup content`,
  });
}

const navModuleSchema = z.enum(ALLOWED_NAV_MODULES, {
  error: 'Unknown navigation module key',
});

export const lifeOsBlueprintV1Schema = z.object({
  schemaVersion: z.literal(BLUEPRINT_SCHEMA_VERSION, {
    error: `schemaVersion must be "${BLUEPRINT_SCHEMA_VERSION}"`,
  }),
  profileName: safeString(
    z
      .string({ error: 'profileName is required' })
      .trim()
      .min(1, { error: 'profileName is required' })
      .max(80, { error: 'profileName must be 80 characters or fewer' }),
    'profileName',
  ),
  theme: z
    .object({
      uiMode: z.enum(['default', 'xr']).optional(),
      accentColor: z
        .string()
        .trim()
        .regex(/^#[0-9a-fA-F]{6}$/, { error: 'accentColor must be a 6-digit hex color' })
        .optional(),
    })
    .optional(),
  navigation: z
    .object({
      hiddenModules: z
        .array(z.string().trim())
        .refine((mods) => mods.every((m) => !PROTECTED_MODULE_SET.has(m)), {
          error: 'Protected modules (today, settings) cannot be hidden',
        })
        .pipe(z.array(navModuleSchema).max(ALLOWED_NAV_MODULES.length))
        .transform((mods) => [...new Set(mods)])
        .optional(),
      pinnedOrder: z
        .array(navModuleSchema)
        .max(ALLOWED_NAV_MODULES.length)
        .transform((mods) => [...new Set(mods)])
        .optional(),
    })
    .optional(),
  vision: z
    .object({
      anchorQuote: safeString(z.string().trim().max(200), 'vision.anchorQuote').optional(),
      boardTitle: safeString(z.string().trim().max(120), 'vision.boardTitle').optional(),
      areas: z
        .array(
          z.object({
            name: safeString(
              z
                .string({ error: 'Area name is required' })
                .trim()
                .min(1, { error: 'Area name is required' })
                .max(60, { error: 'Area name must be 60 characters or fewer' }),
              'vision.areas[].name',
            ),
            notes: z
              .array(safeString(z.string().trim().max(140), 'vision.areas[].notes[]'))
              .max(10)
              .optional(),
          }),
        )
        .min(1, { error: 'Include at least 1 vision area' })
        .max(5, { error: 'Include at most 5 vision areas' })
        .optional(),
    })
    .optional(),
  morningBrief: z
    .object({
      topics: z
        .array(
          safeString(
            z.string().trim().min(1, { error: 'Topic cannot be empty' }).max(60),
            'morningBrief.topics[]',
          ),
        )
        .max(12)
        .optional(),
    })
    .optional(),
  starterTasks: z
    .array(
      z.object({
        title: safeString(
          z
            .string({ error: 'Task title is required' })
            .trim()
            .min(1, { error: 'Task title is required' })
            .max(160, { error: 'Task title must be 160 characters or fewer' }),
          'starterTasks[].title',
        ),
        priority: z.enum(['low', 'medium', 'high']).optional(),
        area: safeString(z.string().trim().max(40), 'starterTasks[].area').optional(),
      }),
    )
    .max(15)
    .optional(),
  starterHabits: z
    .array(
      z.object({
        title: safeString(
          z
            .string({ error: 'Habit title is required' })
            .trim()
            .min(1, { error: 'Habit title is required' })
            .max(120, { error: 'Habit title must be 120 characters or fewer' }),
          'starterHabits[].title',
        ),
        cadence: z.enum(['daily', 'weekdays', 'weekly']).optional(),
      }),
    )
    .max(12)
    .optional(),
});

function sanitizeParsedValue(value) {
  if (Array.isArray(value)) {
    return value.map((entry) => sanitizeParsedValue(entry));
  }
  if (value && typeof value === 'object') {
    const clean = {};
    for (const [key, entry] of Object.entries(value)) {
      if (DANGEROUS_OBJECT_KEYS.has(key)) continue;
      clean[key] = sanitizeParsedValue(entry);
    }
    return clean;
  }
  return value;
}

function parseJsonSafe(jsonText) {
  const parsed = JSON.parse(jsonText, (key, value) => {
    if (DANGEROUS_OBJECT_KEYS.has(key)) return undefined;
    return value;
  });
  return sanitizeParsedValue(parsed);
}

function findFirstJsonObjectSlice(text) {
  const start = text.indexOf('{');
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return text.slice(start, i + 1);
      }
    }
  }
  return null;
}

/**
 * Safely extracts and parses a blueprint JSON object from raw JSON or markdown fenced prose.
 * Strips dangerous prototype-pollution keys (__proto__, constructor, prototype).
 */
export function extractBlueprintJson(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('Paste a blueprint JSON object or fenced ```json block.');
  }

  const trimmed = rawText.trim();
  const fenceRegex = /```(?:json)?\s*([\s\S]*?)```/gi;
  const fencedCandidates = [];
  let match = fenceRegex.exec(trimmed);
  while (match !== null) {
    if (match[1] && match[1].trim()) fencedCandidates.push(match[1].trim());
    match = fenceRegex.exec(trimmed);
  }

  const candidates = [];
  if (fencedCandidates.length > 0) {
    candidates.push(...fencedCandidates);
  } else {
    candidates.push(trimmed);
    const slice = findFirstJsonObjectSlice(trimmed);
    if (slice && slice !== trimmed) candidates.push(slice);
  }

  let lastError = null;
  for (const candidate of candidates) {
    try {
      const parsed = parseJsonSafe(candidate);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        lastError = new Error('Blueprint JSON must be an object.');
        continue;
      }
      return parsed;
    } catch (err) {
      lastError = err;
    }
  }

  throw new Error(
    `Could not parse blueprint JSON. Make sure it is a single valid JSON object. (${lastError?.message || 'invalid syntax'})`,
  );
}

/**
 * Builds a copy-paste prompt users can run in any AI assistant to generate a valid
 * life-os-blueprint-v1 JSON setup file without assumptions or stereotypes.
 */
export function buildExternalAiBlueprintPrompt(currentConfig = {}) {
  const safeCurrent = {};
  if (currentConfig && typeof currentConfig === 'object') {
    if (typeof currentConfig.profileName === 'string' && currentConfig.profileName.trim()) {
      safeCurrent.profileName = currentConfig.profileName.trim().slice(0, 80);
    }
    if (currentConfig.theme && typeof currentConfig.theme === 'object') {
      const theme = {};
      if (currentConfig.theme.uiMode === 'default' || currentConfig.theme.uiMode === 'xr') {
        theme.uiMode = currentConfig.theme.uiMode;
      }
      if (
        typeof currentConfig.theme.accentColor === 'string' &&
        /^#[0-9a-fA-F]{6}$/.test(currentConfig.theme.accentColor)
      ) {
        theme.accentColor = currentConfig.theme.accentColor;
      }
      if (Object.keys(theme).length > 0) safeCurrent.theme = theme;
    }
    if (Array.isArray(currentConfig.hiddenModules)) {
      safeCurrent.hiddenModules = currentConfig.hiddenModules.filter((m) =>
        ALLOWED_NAV_MODULES.includes(m),
      );
    }
    if (Array.isArray(currentConfig.pinnedOrder)) {
      safeCurrent.pinnedOrder = currentConfig.pinnedOrder.filter((m) =>
        ALLOWED_NAV_MODULES.includes(m),
      );
    }
  }

  const exampleBlueprint = {
    schemaVersion: BLUEPRINT_SCHEMA_VERSION,
    profileName: safeCurrent.profileName || 'Alex',
    theme: {
      uiMode: safeCurrent.theme?.uiMode || 'default',
      accentColor: safeCurrent.theme?.accentColor || '#E2A857',
    },
    navigation: {
      hiddenModules: [],
      pinnedOrder: ['tasks', 'tracker', 'vision', 'diary'],
    },
    vision: {
      anchorQuote: 'Steady steps every day.',
      boardTitle: '2027 Horizon',
      areas: [
        { name: 'Health', notes: ['Move regularly', 'Sleep well'] },
        { name: 'Craft', notes: ['Build one meaningful project'] },
        { name: 'Home & Rest', notes: ['Protect quiet evenings'] },
      ],
    },
    morningBrief: {
      topics: ['Energy', 'Focus', 'Learning'],
    },
    starterTasks: [
      { title: 'Plan this week in 10 minutes', priority: 'medium', area: 'Craft' },
    ],
    starterHabits: [
      { title: '15-minute walk', cadence: 'daily' },
      { title: 'Weekly review', cadence: 'weekly' },
    ],
  };

  const currentLine =
    Object.keys(safeCurrent).length > 0
      ? `\nCurrent preferences (optional context): ${JSON.stringify(safeCurrent)}\n`
      : '';

  return [
    'You are helping me design a personal workspace blueprint for my Life-OS app.',
    '',
    'Follow this exact flow:',
    '1. Ask me ONE short question at a time (6 to 8 questions total). Wait for my reply before asking the next.',
    '2. Make every question skippable — if I reply "skip", move right along.',
    '3. Keep questions completely neutral and open-ended. Do NOT assume my gender, job, family, budget, religion, fitness style, or lifestyle.',
    '4. Suggested topics to cover (adapt naturally to my answers):',
    '   - Preferred display name',
    '   - Visual feel: calm classic ("default") or crisp translucent ("xr"), plus optional hex accent color',
    '   - Which secondary modules to keep pinned first or hide (note: "today" and "settings" always stay visible)',
    '   - Up to 5 life areas for a vision board, plus an optional short anchor quote and board title',
    '   - Topics to prioritize in a short morning check-in brief',
    '   - 1 to 15 light starter tasks (optional)',
    '   - 1 to 12 small starter habits with cadence daily, weekdays, or weekly (optional)',
    '5. After the questions, give me a brief plain-English summary of my choices and ask me to confirm or adjust anything.',
    '6. ONLY after I confirm, output ONLY a single valid JSON object inside one ```json code block matching this exact schema (no extra commentary after confirmation):',
    '',
    `Allowed module keys: ${ALLOWED_NAV_MODULES.join(', ')}`,
    `Protected modules (NEVER include in hiddenModules): ${PROTECTED_MODULES.join(', ')}`,
    'Allowed priority values: low, medium, high',
    'Allowed cadence values: daily, weekdays, weekly',
    'Limits: profileName 1-80 chars, anchorQuote <=200, boardTitle <=120, vision.areas 1-5 (name 1-60, notes <=10 items of <=140 chars), morningBrief.topics <=12 (1-60 chars), starterTasks <=15 (title 1-160, area <=40), starterHabits <=12 (title 1-120).',
    'Security: plain text only (no HTML or scripts).',
    currentLine,
    'Exact compact schema example:',
    '```json',
    JSON.stringify(exampleBlueprint, null, 2),
    '```',
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');
}
