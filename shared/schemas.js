import { z } from 'zod';
import { isValidDateString } from './dates.js';
import { WARDROBE_CATEGORIES, WARDROBE_SEASONS, WARDROBE_OCCASIONS } from './wardrobe.js';

// Skip Zod's `new Function` JIT probe so strict CSPs without 'unsafe-eval' report zero violations.
z.config({ jitless: true });

export const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'DONE'];
export const ENERGY_LEVELS = ['high', 'medium', 'low'];
export const EXPENSE_CATEGORIES = ['Food', 'Travel', 'Bills', 'Shopping', 'Other'];
export const EXPENSE_ENTRY_TYPES = ['expense', 'income'];
export const SPLIT_TYPES = ['equal', 'exact', 'percent'];
export const PAYMENT_METHODS = ['upi', 'card', 'cash', 'bank_transfer', 'other'];
export const EXPENSE_SOURCES = [
  'manual',
  'voice',
  'ocr',
  'sms',
  'import',
  'recurring',
  'share_target',
];
export const IMPORT_SOURCES = ['csv', 'ofx', 'xlsx', 'pdf', 'statement'];
export const MOOD_PIXELS = ['peak_great', 'great', 'good', 'okay', 'low', 'rough'];
export const THEME_MODES = ['light', 'dark', 'system'];
export const USER_ROLES = ['admin', 'member'];
export const GOAL_COLOR_TOKENS = ['marigold', 'leaf', 'sky', 'dusk', 'rose'];
export const MAX_GOALS_PER_USER = 5;
export const HABIT_STATUSES = ['DONE', 'FROZEN'];
export const MAX_FREEZES_PER_WEEK = 1;
export const MIN_HABIT_LOG_DATE = '2025-01-01';
export const ICK_EVENT_TYPES = ['PLEDGE', 'SLIP'];
export const ICK_TRIGGER_TAGS = ['Bored', 'Stressed', 'Late Night', 'Social', 'Tired'];
export const WALLPAPER_MODES = ['collage', 'dots', 'hybrid'];
export const BUDGET_BUCKETS = ['fixed', 'non_monthly', 'flexible'];
export const DIARY_TEMPLATES = ['blank', 'three_good_things', 'morning_night', 'custom'];
export const DIARY_THEMES = ['dark_minimal', 'warm_paper', 'lined_notebook'];
export const DIARY_FONTS = ['sans', 'serif', 'mono'];
export const FEEDBACK_CATEGORIES = ['bug', 'feature', 'group_request', 'general'];
export const FEEDBACK_STATUSES = ['open', 'reviewed', 'planned'];
export const WIP_LIMIT = 3;
export const PAGE_SIZE = 20;
export const DEFAULT_VISION_YEAR = 2027;
export const DEFAULT_WATER_TARGET = 8;
export const DEFAULT_DIARY_PREFERENCES = Object.freeze({
  themePreset: 'dark_minimal',
  fontPreset: 'sans',
});
export const BACKGROUND_STYLES = ['fluid_water_mood', 'flexible_dark_glass', 'minimal_solid'];
export const SURFACE_STYLES = ['glassy', 'crisp_solid'];
export const MOTION_LEVELS = ['subtle', 'off', 'vivid'];
export const DENSITY_MODES = ['comfortable', 'compact'];
export const TODAY_CARDS = [
  'Calendar',
  'Mood',
  'Focus',
  'Tasks',
  'Habits',
  'Goals',
  'Spending',
  'Diary',
  'Ick List',
  'Vision',
  'Important Days',
];
export const DEFAULT_TODAY_CARD_ORDER = Object.freeze([...TODAY_CARDS]);
export const DEFAULT_VIEW_PREFERENCES = Object.freeze({
  backgroundStyle: 'fluid_water_mood',
  surfaceStyle: 'glassy',
  motionLevel: 'subtle',
  density: 'comfortable',
  todayCardOrder: DEFAULT_TODAY_CARD_ORDER,
  todayHiddenCards: Object.freeze([]),
});
export const DEFAULT_USER_PREFERENCES = Object.freeze({
  waterReminder: Object.freeze({
    enabled: false,
    targetGlasses: 8,
    startTime: '09:00',
    endTime: '21:00',
    intervalMin: 90,
  }),
  bathReminder: Object.freeze({
    enabled: false,
    time: '08:00',
  }),
});

/**
 * Single source of truth for allowed Kanban board transitions.
 * Quick to-dos (on_board = false) bypass this and toggle TODO <-> DONE.
 */
export const ALLOWED_TRANSITIONS = Object.freeze({
  TODO: Object.freeze(['IN_PROGRESS']),
  IN_PROGRESS: Object.freeze(['DONE']),
  DONE: Object.freeze(['IN_PROGRESS']),
});

export const uuidSchema = z.uuid({ error: 'Invalid ID' });

export const usernameSchema = z
  .string({ error: 'Username is required' })
  .trim()
  .min(3, { error: 'Username must be at least 3 characters' })
  .max(30, { error: 'Username must be at most 30 characters' })
  .regex(/^[A-Za-z0-9_]+$/, { error: 'Use only letters, numbers, and underscores' });

export const passcodeSchema = z
  .string({ error: 'Passcode is required' })
  .trim()
  .regex(/^\d{4,6}$/, { error: 'Passcode must be 4 to 6 digits' });

export const dateStringSchema = z
  .string({ error: 'Date is required' })
  .refine(isValidDateString, { error: 'Use YYYY-MM-DD format' });

export const monthStringSchema = z
  .string({ error: 'Month is required' })
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, { error: 'Use YYYY-MM format' });

export const timeStringSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, { error: 'Use HH:MM format' })
  .transform((v) => v.slice(0, 5));

function parseDecimalInput(value) {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^[+-]?\d+(\.\d+)?$/.test(trimmed)) return Number.NaN;
    return Number(trimmed);
  }
  return value;
}

function hasAtMostTwoDecimals(val) {
  const str = val.toString();
  if (/[eE]/.test(str)) return false;
  const dec = str.split('.')[1];
  return !dec || dec.length <= 2;
}

export const amountSchema = z.preprocess(
  parseDecimalInput,
  z
    .number({ error: 'Must be a valid number' })
    .finite({ error: 'Must be a valid number' })
    .gt(0, { error: 'Must be greater than 0' })
    .max(99999999.99, { error: 'Amount is too large' })
    .refine(hasAtMostTwoDecimals, { error: 'At most 2 decimal places' })
    .transform((val) => Number(val.toFixed(2))),
);

export const monthlyLimitSchema = z.preprocess(
  parseDecimalInput,
  z
    .number({ error: 'Must be a valid number' })
    .finite({ error: 'Must be a valid number' })
    .min(0, { error: 'Must be 0 or greater' })
    .max(99999999.99, { error: 'Limit is too large' })
    .refine(hasAtMostTwoDecimals, { error: 'At most 2 decimal places' })
    .transform((val) => Number(val.toFixed(2))),
);

function parseIntInput(value) {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^[+-]?\d+$/.test(trimmed)) return Number.NaN;
    return Number(trimmed);
  }
  return value;
}

const optionalMinutesSavedSchema = z
  .preprocess(
    parseIntInput,
    z
      .number({ error: 'Must be a whole number' })
      .int({ error: 'Must be a whole number' })
      .min(0, { error: 'Must be 0 or greater' })
      .max(1440, { error: 'Must be 1440 or fewer' }),
  )
  .nullable()
  .optional();

// Auth schemas
export const registerSchema = z.object({
  username: usernameSchema,
  name: z
    .string({ error: 'Name is required' })
    .trim()
    .min(1, { error: 'Name is required' })
    .max(80, { error: 'Name is too long' }),
  passcode: passcodeSchema,
  inviteCode: z
    .string({ error: 'Invite code is required' })
    .trim()
    .min(1, { error: 'Invite code is required' })
    .max(80),
  turnstileToken: z
    .string({ error: 'Please complete verification' })
    .trim()
    .min(1, { error: 'Please complete verification' }),
});

export const loginSchema = z.object({
  username: z
    .string({ error: 'Username is required' })
    .trim()
    .min(1, { error: 'Username is required' })
    .max(60),
  passcode: passcodeSchema,
});

export const changePasscodeSchema = z.object({
  currentPasscode: passcodeSchema,
  newPasscode: passcodeSchema,
});

export const themeUpdateSchema = z.object({
  theme_mode: z.enum(THEME_MODES, { error: 'Invalid theme mode' }),
});

const hhmmStringSchema = z
  .string({ error: 'Time is required' })
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: 'Use HH:MM format' });

export function normalizeTodayCardOrder(order) {
  if (!Array.isArray(order)) {
    return [...DEFAULT_TODAY_CARD_ORDER];
  }
  const seen = new Set();
  const valid = [];
  for (const item of order) {
    if (typeof item === 'string' && TODAY_CARDS.includes(item) && !seen.has(item)) {
      seen.add(item);
      valid.push(item);
    }
  }
  for (const card of DEFAULT_TODAY_CARD_ORDER) {
    if (!seen.has(card)) {
      seen.add(card);
      valid.push(card);
    }
  }
  return valid;
}

function normalizeTodayHiddenCards(hidden) {
  if (!Array.isArray(hidden)) return [];
  const seen = new Set();
  const valid = [];
  for (const item of hidden) {
    if (typeof item === 'string' && TODAY_CARDS.includes(item) && !seen.has(item)) {
      seen.add(item);
      valid.push(item);
    }
  }
  return valid;
}

function normalizeMinimalSolidPrior(rawPrior) {
  if (!rawPrior || typeof rawPrior !== 'object' || Array.isArray(rawPrior)) {
    return null;
  }
  return {
    backgroundStyle: BACKGROUND_STYLES.includes(rawPrior.backgroundStyle)
      ? rawPrior.backgroundStyle
      : DEFAULT_VIEW_PREFERENCES.backgroundStyle,
    surfaceStyle: SURFACE_STYLES.includes(rawPrior.surfaceStyle)
      ? rawPrior.surfaceStyle
      : DEFAULT_VIEW_PREFERENCES.surfaceStyle,
    motionLevel: MOTION_LEVELS.includes(rawPrior.motionLevel)
      ? rawPrior.motionLevel
      : DEFAULT_VIEW_PREFERENCES.motionLevel,
    density: DENSITY_MODES.includes(rawPrior.density)
      ? rawPrior.density
      : DEFAULT_VIEW_PREFERENCES.density,
  };
}

export function normalizeViewPreferences(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const normalized = {
    backgroundStyle: BACKGROUND_STYLES.includes(src.backgroundStyle)
      ? src.backgroundStyle
      : DEFAULT_VIEW_PREFERENCES.backgroundStyle,
    surfaceStyle: SURFACE_STYLES.includes(src.surfaceStyle)
      ? src.surfaceStyle
      : DEFAULT_VIEW_PREFERENCES.surfaceStyle,
    motionLevel: MOTION_LEVELS.includes(src.motionLevel)
      ? src.motionLevel
      : DEFAULT_VIEW_PREFERENCES.motionLevel,
    density: DENSITY_MODES.includes(src.density) ? src.density : DEFAULT_VIEW_PREFERENCES.density,
    todayCardOrder: normalizeTodayCardOrder(src.todayCardOrder),
    todayHiddenCards: normalizeTodayHiddenCards(src.todayHiddenCards),
  };
  const prior = normalizeMinimalSolidPrior(src.minimalSolidPrior);
  if (prior) {
    normalized.minimalSolidPrior = prior;
  }
  return normalized;
}

export function normalizeUserPreferences(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const w = src.waterReminder && typeof src.waterReminder === 'object' ? src.waterReminder : {};
  const b = src.bathReminder && typeof src.bathReminder === 'object' ? src.bathReminder : {};

  const parsedTarget = Number.parseInt(w.targetGlasses, 10);
  const targetGlasses =
    Number.isInteger(parsedTarget) && parsedTarget >= 1 && parsedTarget <= 30
      ? parsedTarget
      : DEFAULT_USER_PREFERENCES.waterReminder.targetGlasses;

  const parsedInterval = Number.parseInt(w.intervalMin, 10);
  const intervalMin =
    Number.isInteger(parsedInterval) && parsedInterval >= 15 && parsedInterval <= 360
      ? parsedInterval
      : DEFAULT_USER_PREFERENCES.waterReminder.intervalMin;

  const startTime =
    typeof w.startTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(w.startTime)
      ? w.startTime
      : DEFAULT_USER_PREFERENCES.waterReminder.startTime;
  const candidateEnd =
    typeof w.endTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(w.endTime)
      ? w.endTime
      : DEFAULT_USER_PREFERENCES.waterReminder.endTime;
  const endTime = candidateEnd > startTime ? candidateEnd : startTime < '21:00' ? '21:00' : '23:59';

  const bathTime =
    typeof b.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(b.time)
      ? b.time
      : DEFAULT_USER_PREFERENCES.bathReminder.time;

  const normalized = {
    waterReminder: {
      enabled:
        typeof w.enabled === 'boolean' ? w.enabled : DEFAULT_USER_PREFERENCES.waterReminder.enabled,
      targetGlasses,
      startTime,
      endTime,
      intervalMin,
    },
    bathReminder: {
      enabled:
        typeof b.enabled === 'boolean' ? b.enabled : DEFAULT_USER_PREFERENCES.bathReminder.enabled,
      time: bathTime,
    },
  };

  if (src.diary && typeof src.diary === 'object') {
    normalized.diary = {
      themePreset: DIARY_THEMES.includes(src.diary.themePreset)
        ? src.diary.themePreset
        : DEFAULT_DIARY_PREFERENCES.themePreset,
      fontPreset: DIARY_FONTS.includes(src.diary.fontPreset)
        ? src.diary.fontPreset
        : DEFAULT_DIARY_PREFERENCES.fontPreset,
    };
  }

  if (src.backgroundStyle !== undefined) {
    normalized.backgroundStyle = BACKGROUND_STYLES.includes(src.backgroundStyle)
      ? src.backgroundStyle
      : DEFAULT_VIEW_PREFERENCES.backgroundStyle;
  }
  if (src.surfaceStyle !== undefined) {
    normalized.surfaceStyle = SURFACE_STYLES.includes(src.surfaceStyle)
      ? src.surfaceStyle
      : DEFAULT_VIEW_PREFERENCES.surfaceStyle;
  }
  if (src.motionLevel !== undefined) {
    normalized.motionLevel = MOTION_LEVELS.includes(src.motionLevel)
      ? src.motionLevel
      : DEFAULT_VIEW_PREFERENCES.motionLevel;
  }
  if (src.density !== undefined) {
    normalized.density = DENSITY_MODES.includes(src.density)
      ? src.density
      : DEFAULT_VIEW_PREFERENCES.density;
  }
  if (src.todayCardOrder !== undefined) {
    normalized.todayCardOrder = normalizeTodayCardOrder(src.todayCardOrder);
  }
  if (src.todayHiddenCards !== undefined) {
    normalized.todayHiddenCards = normalizeTodayHiddenCards(src.todayHiddenCards);
  }
  const prior = normalizeMinimalSolidPrior(src.minimalSolidPrior);
  if (prior) {
    normalized.minimalSolidPrior = prior;
  }

  return normalized;
}

export const userPreferencesUpdateSchema = z
  .object({
    waterReminder: z
      .object({
        enabled: z.boolean().optional(),
        targetGlasses: z.coerce.number().int().min(1).max(30).optional(),
        startTime: hhmmStringSchema.optional(),
        endTime: hhmmStringSchema.optional(),
        intervalMin: z.coerce.number().int().min(15).max(360).optional(),
      })
      .refine((d) => !d.startTime || !d.endTime || d.endTime > d.startTime, {
        error: 'End time must be after start time',
        path: ['endTime'],
      })
      .optional(),
    bathReminder: z
      .object({
        enabled: z.boolean().optional(),
        time: hhmmStringSchema.optional(),
      })
      .optional(),
    diary: z
      .object({
        themePreset: z.enum(DIARY_THEMES, { error: 'Invalid diary theme preset' }).optional(),
        fontPreset: z.enum(DIARY_FONTS, { error: 'Invalid diary font preset' }).optional(),
      })
      .optional(),
    backgroundStyle: z.enum(BACKGROUND_STYLES, { error: 'Invalid background style' }).optional(),
    surfaceStyle: z.enum(SURFACE_STYLES, { error: 'Invalid surface style' }).optional(),
    motionLevel: z.enum(MOTION_LEVELS, { error: 'Invalid motion level' }).optional(),
    density: z.enum(DENSITY_MODES, { error: 'Invalid density mode' }).optional(),
    todayCardOrder: z.array(z.string()).max(50).optional(),
    todayHiddenCards: z
      .array(z.enum(TODAY_CARDS, { error: 'Invalid card name' }))
      .max(TODAY_CARDS.length)
      .optional(),
    minimalSolidPrior: z
      .object({
        backgroundStyle: z.enum(BACKGROUND_STYLES).optional(),
        surfaceStyle: z.enum(SURFACE_STYLES).optional(),
        motionLevel: z.enum(MOTION_LEVELS).optional(),
        density: z.enum(DENSITY_MODES).optional(),
      })
      .nullable()
      .optional(),
  })
  .refine(
    (d) =>
      d.waterReminder !== undefined ||
      d.bathReminder !== undefined ||
      d.diary !== undefined ||
      d.backgroundStyle !== undefined ||
      d.surfaceStyle !== undefined ||
      d.motionLevel !== undefined ||
      d.density !== undefined ||
      d.todayCardOrder !== undefined ||
      d.todayHiddenCards !== undefined ||
      d.minimalSolidPrior !== undefined,
    {
      error: 'Provide at least one preference to update',
    },
  );

// Admin schemas
export const adminMemberPatchSchema = z
  .object({
    is_active: z.boolean().optional(),
    unlock: z.boolean().optional(),
    role: z.enum(USER_ROLES).optional(),
  })
  .refine((d) => d.is_active !== undefined || d.unlock !== undefined || d.role !== undefined, {
    error: 'Provide at least one change',
  });

export const adminResetPasscodeSchema = z.object({
  passcode: passcodeSchema,
});

export const adminSettingsUpdateSchema = z
  .object({
    max_members: z.number().int().min(1).max(100).optional(),
    invite_code: z
      .string()
      .trim()
      .min(6, { error: 'Invite code must be at least 6 characters' })
      .max(80)
      .optional(),
    feature_flags: z.record(z.string(), z.boolean()).optional(),
  })
  .refine(
    (d) =>
      d.max_members !== undefined || d.invite_code !== undefined || d.feature_flags !== undefined,
    {
      error: 'Provide at least one setting to update',
    },
  );

// Ick List schemas
export const ickCreateSchema = z.object({
  title: z
    .string({ error: 'Title is required' })
    .trim()
    .min(1, { error: 'Title is required' })
    .max(160),
  counter_goal: z
    .string({ error: 'Counter-goal is required' })
    .trim()
    .min(1, { error: 'Counter-goal is required' })
    .max(200),
  reason_why: z
    .string()
    .trim()
    .max(280, { error: 'Reason must be 280 characters or fewer' })
    .nullable()
    .optional(),
  cost_inr: monthlyLimitSchema.nullable().optional(),
  minutes_saved: optionalMinutesSavedSchema,
});

export const ickUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    counter_goal: z.string().trim().min(1).max(200).optional(),
    is_active: z.boolean().optional(),
    reason_why: z
      .string()
      .trim()
      .max(280, { error: 'Reason must be 280 characters or fewer' })
      .nullable()
      .optional(),
    cost_inr: monthlyLimitSchema.nullable().optional(),
    minutes_saved: optionalMinutesSavedSchema,
  })
  .refine(
    (d) =>
      d.title !== undefined ||
      d.counter_goal !== undefined ||
      d.is_active !== undefined ||
      d.reason_why !== undefined ||
      d.cost_inr !== undefined ||
      d.minutes_saved !== undefined,
    {
      error: 'Provide at least one field to update',
    },
  );

export const ickEventCreateSchema = z
  .object({
    event_type: z.enum(ICK_EVENT_TYPES, { error: 'Invalid event type' }),
    event_date: dateStringSchema.optional(),
    trigger_tag: z.enum(ICK_TRIGGER_TAGS, { error: 'Invalid trigger tag' }).nullable().optional(),
  })
  .transform((data) => ({
    ...data,
    trigger_tag: data.event_type === 'PLEDGE' ? null : (data.trigger_tag ?? null),
  }));

// Vision Board schemas
export const visionItemSchema = z.object({
  id: z.string().min(1).max(80),
  type: z.enum(['image', 'text', 'sticker']),
  content: z.string().max(1000),
  caption: z.string().max(160).optional(),
  x: z.number().finite().min(0).max(100),
  y: z.number().finite().min(0).max(100),
  w: z.number().finite().min(4).max(100),
  h: z.number().finite().min(4).max(100),
  rotate: z.number().finite().min(-180).max(180).default(0),
});

export const visionCategorySchema = z.object({
  id: z.string().min(1).max(60),
  name: z.string().trim().min(1).max(40),
  items: z.array(visionItemSchema).max(40).default([]),
});

export const visionUpdateSchema = z.object({
  year: z.number().int().min(2025).max(2100).default(DEFAULT_VISION_YEAR),
  anchor_quote: z.string().trim().max(240).default(''),
  categories: z.array(visionCategorySchema).min(1).max(3),
});

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_FORMATS = Object.freeze([
  'jpg',
  'jpeg',
  'png',
  'webp',
  'gif',
  'avif',
  'heic',
]);

export const visionUploadSignatureSchema = z.object({
  contentType: z
    .string({ error: 'Image content type is required' })
    .regex(/^image\/(jpeg|jpg|png|webp|gif|avif|heic)$/i, {
      error: 'Only image files are allowed',
    }),
  fileSize: z
    .number({ error: 'File size is required' })
    .int({ error: 'File size must be a whole number of bytes' })
    .positive({ error: 'File size must be greater than 0' })
    .max(MAX_IMAGE_BYTES, { error: 'Image must be 5 MB or smaller' }),
});

export const visionUploadVerifySchema = z.object({
  public_id: z
    .string({ error: 'Image public ID is required' })
    .trim()
    .min(1)
    .max(300)
    .refine((v) => !v.includes('..') && !v.includes('\\'), { error: 'Invalid public ID' }),
});

// Goals schemas
export const goalCreateSchema = z.object({
  title: z
    .string({ error: 'Title is required' })
    .trim()
    .min(1, { error: 'Title is required' })
    .max(120, { error: 'Title must be 120 characters or fewer' }),
  color_token: z.enum(GOAL_COLOR_TOKENS, { error: 'Invalid color token' }).default('marigold'),
});

export const goalUpdateSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, { error: 'Title is required' })
      .max(120, { error: 'Title must be 120 characters or fewer' })
      .optional(),
    color_token: z.enum(GOAL_COLOR_TOKENS, { error: 'Invalid color token' }).optional(),
  })
  .refine((d) => d.title !== undefined || d.color_token !== undefined, {
    error: 'Provide at least one field to update',
  });

// Habits schemas
export const habitCreateSchema = z.object({
  title: z
    .string({ error: 'Title is required' })
    .trim()
    .min(1, { error: 'Title is required' })
    .max(120, { error: 'Title must be 120 characters or fewer' }),
  target_per_week: z
    .preprocess(
      parseIntInput,
      z
        .number({ error: 'Target must be 1 to 7' })
        .int({ error: 'Target must be 1 to 7' })
        .min(1, { error: 'Target must be 1 to 7' })
        .max(7, { error: 'Target must be 1 to 7' }),
    )
    .default(5),
  goal_id: uuidSchema.nullable().optional(),
});

export const habitUpdateSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, { error: 'Title is required' })
      .max(120, { error: 'Title must be 120 characters or fewer' })
      .optional(),
    target_per_week: z
      .preprocess(
        parseIntInput,
        z
          .number({ error: 'Target must be 1 to 7' })
          .int({ error: 'Target must be 1 to 7' })
          .min(1, { error: 'Target must be 1 to 7' })
          .max(7, { error: 'Target must be 1 to 7' }),
      )
      .optional(),
    goal_id: uuidSchema.nullable().optional(),
    is_active: z.boolean().optional(),
  })
  .refine(
    (d) =>
      d.title !== undefined ||
      d.target_per_week !== undefined ||
      d.goal_id !== undefined ||
      d.is_active !== undefined,
    {
      error: 'Provide at least one field to update',
    },
  );

export const habitLogPutSchema = z.object({
  status: z.enum(HABIT_STATUSES, { error: 'Invalid habit status' }).nullable(),
});

// Tasks schemas
function parseBooleanQueryParam(value) {
  if (value === undefined) return undefined;
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return value;
}

export const taskQuerySchema = z.object({
  date: z.union([dateStringSchema, z.literal('inbox'), z.literal('all')]).optional(),
  from: dateStringSchema.optional(),
  to: dateStringSchema.optional(),
  before: dateStringSchema.optional(),
  openOnly: z.preprocess(
    parseBooleanQueryParam,
    z.boolean({ error: 'openOnly must be true or false' }).optional(),
  ),
  q: z.string().trim().max(120).optional(),
  cursor: z.string().max(300).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(PAGE_SIZE),
});

export const taskCreateSchema = z
  .object({
    id: uuidSchema.optional(),
    ick_id: uuidSchema.nullable().optional(),
    goal_id: uuidSchema.nullable().optional(),
    title: z
      .string({ error: 'Title is required' })
      .trim()
      .min(1, { error: 'Title is required' })
      .max(160),
    on_board: z.boolean().default(false),
    task_date: dateStringSchema.nullable().optional(),
    start_time: timeStringSchema.nullable().optional(),
    end_time: timeStringSchema.nullable().optional(),
    duration_min: z.coerce.number().int().min(5).max(720).default(30),
    energy_level: z.enum(ENERGY_LEVELS).default('medium'),
  })
  .refine(
    (d) => {
      if (d.start_time && d.end_time) return d.end_time > d.start_time;
      return true;
    },
    { error: 'End time must be after start time', path: ['end_time'] },
  );

export const taskUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    ick_id: uuidSchema.nullable().optional(),
    goal_id: uuidSchema.nullable().optional(),
    on_board: z.boolean().optional(),
    task_date: dateStringSchema.nullable().optional(),
    start_time: timeStringSchema.nullable().optional(),
    end_time: timeStringSchema.nullable().optional(),
    duration_min: z.coerce.number().int().min(5).max(720).optional(),
    energy_level: z.enum(ENERGY_LEVELS).optional(),
  })
  .strict({ error: 'Use status endpoint to change task status' })
  .refine((d) => Object.keys(d).length > 0, { error: 'Provide at least one field to update' });

export const taskStatusSchema = z.object({
  status: z.enum(TASK_STATUSES, { error: 'Invalid status' }),
});

export const taskScheduleUpdateSchema = z.object({
  updates: z
    .array(
      z
        .object({
          id: uuidSchema,
          task_date: dateStringSchema.nullable(),
          start_time: timeStringSchema.nullable(),
          end_time: timeStringSchema.nullable(),
        })
        .refine(
          (u) => {
            if (u.start_time && u.end_time) return u.end_time > u.start_time;
            return true;
          },
          { error: 'End time must be after start time', path: ['end_time'] },
        ),
    )
    .min(1, { error: 'Provide at least one schedule update' })
    .max(50),
});

export const planDayRequestSchema = z.object({
  date: dateStringSchema.optional(),
  includeInbox: z.boolean().default(true),
});

export const commandRequestSchema = z.object({
  text: z.string({ error: 'Command is required' }).trim().min(1).max(200),
  date: dateStringSchema.optional(),
  selectedTaskId: uuidSchema.optional(),
});

// Expenses schemas
export const expenseQuerySchema = z.object({
  month: monthStringSchema.optional(),
  q: z.string().trim().max(120).optional(),
  tag: z
    .string()
    .trim()
    .max(40)
    .transform((t) => (t.startsWith('#') ? t.slice(1).trim() : t).toLowerCase())
    .optional()
    .transform((t) => (t === '' ? undefined : t)),
  payment_method: z.enum(PAYMENT_METHODS, { error: 'Invalid payment method' }).optional(),
  entry_type: z.enum(EXPENSE_ENTRY_TYPES, { error: 'Invalid entry type' }).optional(),
  cursor: z.string().max(300).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(PAGE_SIZE),
});

export const expenseSummaryQuerySchema = z.object({
  month: monthStringSchema.optional(),
});

export const expenseAskSchema = z.object({
  question: z.string().trim().min(1).max(300),
  month: monthStringSchema.optional(),
  useAi: z.boolean().default(false),
});

const expenseTagSchema = z
  .string()
  .trim()
  .min(1)
  .max(32)
  .transform((t) => (t.startsWith('#') ? t.slice(1).trim() : t).toLowerCase())
  .refine((t) => t.length >= 1, { error: 'Invalid tag' });

export const expenseCreateSchema = z.object({
  id: uuidSchema.optional(),
  title: z
    .string({ error: 'Title is required' })
    .trim()
    .min(1, { error: 'Title is required' })
    .max(160),
  amount: amountSchema,
  category: z.enum(EXPENSE_CATEGORIES, { error: 'Pick a valid category' }),
  spent_on: dateStringSchema,
  entry_type: z.enum(EXPENSE_ENTRY_TYPES, { error: 'Invalid entry type' }).default('expense'),
  merchant: z
    .string()
    .trim()
    .max(120, { error: 'Merchant must be 120 characters or fewer' })
    .nullable()
    .optional()
    .transform((v) => (v === '' ? null : (v ?? null))),
  payment_method: z.enum(PAYMENT_METHODS, { error: 'Invalid payment method' }).default('upi'),
  tags: z
    .array(expenseTagSchema)
    .max(10, { error: 'At most 10 tags allowed' })
    .default([])
    .transform((arr) => [...new Set(arr)]),
  source: z.enum(EXPENSE_SOURCES, { error: 'Invalid source' }).default('manual'),
  dedupe_hash: z
    .string()
    .trim()
    .max(128, { error: 'Dedupe hash must be 128 characters or fewer' })
    .nullable()
    .optional()
    .transform((v) => (v === '' ? null : (v ?? null))),
});

export const moneyScanSchema = z.object({
  imageDataUrl: z
    .string({ error: 'Receipt image data is required' })
    .trim()
    .min(22, { error: 'Invalid receipt image data' })
    .max(750000, { error: 'Receipt image must be 750,000 characters or fewer' })
    .regex(/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/, {
      error: 'Use a compressed JPEG, PNG, or WebP base64 image data URL',
    }),
  hint: z
    .string()
    .trim()
    .max(200, { error: 'Hint must be 200 characters or fewer' })
    .optional()
    .default(''),
});

export const expenseImportRequestSchema = z.object({
  dryRun: z.boolean().optional().default(false),
  source: z.enum(IMPORT_SOURCES, { error: 'Invalid import source' }).optional().default('csv'),
  transactions: z
    .array(z.unknown(), { error: 'Transactions list is required' })
    .min(1, { error: 'Provide at least one transaction to import' })
    .max(1000, { error: 'Import at most 1000 transactions per batch' }),
});

export const moneyScanStatementSchema = z.object({
  imageDataUrl: z
    .string({ error: 'Statement image data is required' })
    .trim()
    .min(22, { error: 'Invalid statement image data' })
    .max(700000, { error: 'Statement image must be 700,000 characters or fewer' })
    .regex(/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/, {
      error: 'Use a compressed JPEG, PNG, or WebP base64 image data URL',
    }),
  hint: z
    .string()
    .trim()
    .max(160, { error: 'Hint must be 160 characters or fewer' })
    .optional()
    .default(''),
});

// Budgets schemas
export const budgetItemSchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES, { error: 'Invalid category' }),
  monthly_limit: monthlyLimitSchema,
  bucket: z.enum(BUDGET_BUCKETS, { error: 'Invalid bucket' }).optional(),
  weekly_cap: monthlyLimitSchema.nullable().optional(),
  rollover_enabled: z.boolean().optional(),
});

export const budgetsPutSchema = z.object({
  budgets: z.array(budgetItemSchema).min(1).max(EXPENSE_CATEGORIES.length),
});

// Recurring bills schemas
const dueDaySchema = z.preprocess(
  parseIntInput,
  z
    .number({ error: 'Due day must be between 1 and 31' })
    .int({ error: 'Due day must be a whole number' })
    .min(1, { error: 'Due day must be between 1 and 31' })
    .max(31, { error: 'Due day must be between 1 and 31' }),
);

export const recurringBillCreateSchema = z.object({
  title: z
    .string({ error: 'Title is required' })
    .trim()
    .min(1, { error: 'Title is required' })
    .max(160, { error: 'Title must be 160 characters or fewer' }),
  amount: amountSchema,
  category: z.enum(EXPENSE_CATEGORIES, { error: 'Pick a valid category' }),
  due_day: dueDaySchema,
});

export const recurringBillUpdateSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, { error: 'Title is required' })
      .max(160, { error: 'Title must be 160 characters or fewer' })
      .optional(),
    amount: amountSchema.optional(),
    category: z.enum(EXPENSE_CATEGORIES, { error: 'Pick a valid category' }).optional(),
    due_day: dueDaySchema.optional(),
    is_active: z.boolean().optional(),
  })
  .refine(
    (d) =>
      d.title !== undefined ||
      d.amount !== undefined ||
      d.category !== undefined ||
      d.due_day !== undefined ||
      d.is_active !== undefined,
    { error: 'Provide at least one field to update' },
  );

export const recurringBillPaySchema = z.object({
  expense_id: uuidSchema.optional(),
  spent_on: dateStringSchema.optional(),
});

// Weekly Circle shares schemas
export const circleSharePutSchema = z.object({
  week_start: dateStringSchema.optional(),
  win_note: z
    .string()
    .trim()
    .max(140, { error: 'Win note must be 140 characters or fewer' })
    .default(''),
});

// Diary schemas
const diaryTagSchema = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .transform((t) => (t.startsWith('#') ? t.slice(1).trim() : t).toLowerCase())
  .refine((t) => t.length >= 1, { error: 'Invalid tag' });

export const diaryQuerySchema = z.object({
  date: dateStringSchema.optional(),
  month: monthStringSchema.optional(),
  q: z.string().trim().max(120).optional(),
  cursor: z.string().max(300).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(PAGE_SIZE),
});

export const diaryCreateSchema = z.object({
  id: uuidSchema.optional(),
  entry_date: dateStringSchema,
  title: z.string().trim().max(160).default(''),
  content: z.string().max(20000).default(''),
  template_type: z.enum(DIARY_TEMPLATES).default('blank'),
  mood_emoji: z.string().trim().max(16).nullable().optional(),
  tags: z.array(diaryTagSchema).max(12).default([]),
  image_url: z.string().trim().url().max(1000).nullable().optional(),
  theme_preset: z.enum(DIARY_THEMES).default('dark_minimal'),
  font_preset: z.enum(DIARY_FONTS).default('sans'),
});

export const diaryUpdateSchema = z
  .object({
    entry_date: dateStringSchema.optional(),
    title: z.string().trim().max(160).optional(),
    content: z.string().max(20000).optional(),
    template_type: z.enum(DIARY_TEMPLATES).optional(),
    mood_emoji: z.string().trim().max(16).nullable().optional(),
    tags: z.array(diaryTagSchema).max(12).optional(),
    image_url: z.string().trim().url().max(1000).nullable().optional(),
    theme_preset: z.enum(DIARY_THEMES).optional(),
    font_preset: z.enum(DIARY_FONTS).optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    error: 'Provide at least one field to update',
  });

// Daily logs schemas
export const logsQuerySchema = z.object({
  from: dateStringSchema.optional(),
  to: dateStringSchema.optional(),
});

export const dailyLogPutSchema = z
  .object({
    water_count: z.coerce.number().int().min(0).max(100).optional(),
    water_delta: z.coerce.number().int().min(-20).max(20).optional(),
    mood_pixel: z.enum(MOOD_PIXELS).nullable().optional(),
    focus_minutes: z.coerce.number().int().min(0).max(1440).optional(),
    focus_delta: z.coerce.number().int().min(1).max(180).optional(),
    bath_done: z.boolean().optional(),
    extra_data: z.record(z.string(), z.unknown()).optional(),
    reflection_note: z
      .string()
      .trim()
      .max(240, { error: 'Reflection must be 240 characters or fewer' })
      .nullable()
      .optional(),
    wrapped_up: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, { error: 'Provide at least one log field' });

export function toFieldErrors(zodError) {
  const flattened = z.flattenError(zodError);
  const errors = {};
  for (const [key, messages] of Object.entries(flattened.fieldErrors)) {
    if (messages && messages.length > 0) {
      errors[key] = messages[0];
    }
  }
  if (Object.keys(errors).length === 0 && flattened.formErrors.length > 0) {
    return { error: flattened.formErrors[0] };
  }
  return { errors };
}

export const DEFAULT_VISION_CATEGORIES = [
  { id: 'health', name: 'Health & Energy', items: [] },
  { id: 'growth', name: 'Work & Growth', items: [] },
  { id: 'joy', name: 'Life & Joy', items: [] },
];

export const feedbackCreateSchema = z.object({
  category: z.enum(FEEDBACK_CATEGORIES, { error: 'Select a valid feedback category' }),
  message: z
    .string({ error: 'Message is required' })
    .trim()
    .min(5, { error: 'Please write at least 5 characters' })
    .max(2000, { error: 'Message must be 2000 characters or fewer' }),
  page_path: z
    .string()
    .trim()
    .max(120, { error: 'Page path must be 120 characters or fewer' })
    .optional()
    .default(''),
});

export const feedbackPatchSchema = z.object({
  status: z.enum(FEEDBACK_STATUSES, { error: 'Invalid status' }),
});

export const userFeatureFlagsPatchSchema = z
  .object({
    groupCircle: z.boolean().optional(),
    feedback: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    error: 'Provide at least one feature flag to update',
  });

const visionAreaItemSchema = z.object({
  id: z.string().min(1).max(80),
  type: z.enum(['text', 'image', 'sticker']),
  content: z.string().max(1000),
  caption: z.string().max(160).optional(),
  x: z.number().finite().min(0).max(100).optional(),
  y: z.number().finite().min(0).max(100).optional(),
  w: z.number().finite().min(4).max(100).optional(),
  h: z.number().finite().min(4).max(100).optional(),
  rotate: z.number().finite().min(-180).max(180).optional(),
});

const visionAreaSchema = z.object({
  id: z.string().min(1).max(60),
  name: z.string().trim().min(1).max(60),
  items: z.array(visionAreaItemSchema).max(40).default([]),
});

const visionProfileGoalSchema = z.object({
  id: z.string().trim().max(60).optional(),
  topic: z.string().trim().max(80).optional(),
  bucket: z.enum(['have', 'do', 'be']).optional(),
  goal: z.string().trim().min(1).max(240),
  visualIdea: z.string().trim().max(320),
  scenePrompt: z.string().trim().max(1500).optional(),
  priority: z.number().int().min(1).max(20).optional(),
  styleHint: z.string().trim().max(80).optional(),
});

const visionNorthStarSchemaObj = z.object({
  quote: z.string().trim().max(240).optional(),
  sceneTitle: z.string().trim().max(100).optional(),
  scenePrompt: z.string().trim().max(1200).optional(),
  imageUrl: z.string().trim().max(1000).optional(),
  why: z.string().trim().max(400).optional(),
});

const visionStudioModeEnum = z.enum(['collage', 'dots', 'hybrid', 'north-star']);

export const visionBoardCreateSchema = z.object({
  title: z.string().trim().min(1, { error: 'Board title is required' }).max(80),
  template_id: z.string().trim().max(80).optional().default('editorial-clean'),
  anchor_quote: z.string().trim().max(240).optional().default(''),
  palette: z.record(z.string(), z.string().max(32)).optional().default({}),
  areas: z.array(visionAreaSchema).min(1).max(6).optional(),
  wallpaper_mode: visionStudioModeEnum.optional().default('dots'),
  profile: z.array(visionProfileGoalSchema).max(12).optional().default([]),
  north_star: visionNorthStarSchemaObj.optional().default({}),
  style_line: z.string().trim().max(240).optional().default(''),
  master_image_prompt: z.string().trim().max(4000).optional().default(''),
});

export const visionBoardPatchSchema = z
  .object({
    title: z.string().trim().min(1).max(80).optional(),
    template_id: z.string().trim().max(80).optional(),
    anchor_quote: z.string().trim().max(240).optional(),
    palette: z.record(z.string(), z.string().max(32)).optional(),
    areas: z.array(visionAreaSchema).min(1).max(6).optional(),
    wallpaper_mode: visionStudioModeEnum.optional(),
    profile: z.array(visionProfileGoalSchema).max(12).optional(),
    north_star: visionNorthStarSchemaObj.optional(),
    style_line: z.string().trim().max(240).optional(),
    master_image_prompt: z.string().trim().max(4000).optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    error: 'Provide at least one board field to update',
  });

export const visionTemplateCreateSchema = z.object({
  name: z.string().trim().min(2, { error: 'Template name is required' }).max(60),
  mood: z.string().trim().max(200).optional().default(''),
  palette: z.record(z.string(), z.string().max(32)).optional().default({}),
  areas: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(40).optional(),
        name: z.string().trim().min(1).max(50),
      }),
    )
    .min(1, { error: 'Add at least 1 focus area' })
    .max(5, { error: 'At most 5 focus areas allowed' }),
  questions: z.array(z.string().trim().min(3).max(200)).max(6).optional().default([]),
});

export const visionCoachSchema = z
  .object({
    template_id: z.string().trim().max(80).optional().default('editorial-clean'),
    template_name: z.string().trim().max(60).optional().default(''),
    mood: z.string().trim().max(200).optional().default(''),
    areas: z
      .array(z.object({ id: z.string().optional(), name: z.string().min(1).max(50) }))
      .max(6)
      .optional(),
    palette: z.record(z.string(), z.string().max(32)).optional(),
    has_reference_photo: z.boolean().optional().default(false),
    north_star: visionNorthStarSchemaObj.optional(),
    style_line: z.string().trim().max(240).optional(),
    answers: z
      .array(
        z.object({
          id: z.string().trim().max(60).optional(),
          topic: z.string().trim().max(80).optional(),
          question: z.string().trim().max(300),
          answer: z.string().trim().max(1000),
        }),
      )
      .max(12)
      .default([]),
    profile: z.array(visionProfileGoalSchema).max(12).optional(),
  })
  .refine((d) => d.answers.length >= 1 || (d.profile?.length ?? 0) >= 1, {
    error: 'Answer at least one interview question or confirm a goal in your profile',
  });

export const visionHaveDoBeSchema = z.object({
  goals: z.array(visionProfileGoalSchema).min(1, { error: 'Provide at least one goal' }).max(12),
});

export const visionNorthStarSchema = z.object({
  goals: z.array(visionProfileGoalSchema).max(12).default([]),
  answers: z
    .array(
      z.object({
        question: z.string().trim().max(300),
        answer: z.string().trim().max(1000),
      }),
    )
    .max(3)
    .default([]),
});

export const visionScenePromptSchema = z.object({
  goal: z.string().trim().min(1).max(240),
  answers: z.record(z.string(), z.string().max(500)).optional().default({}),
  style_line: z.string().trim().max(240).optional().default(''),
  view_mode: z
    .enum(['from-behind', 'environment', 'reference-photo'])
    .optional()
    .default('from-behind'),
  has_reference_photo: z.boolean().optional().default(false),
  palette: z.record(z.string(), z.string().max(32)).optional(),
});

// Stage 1: Workspace schemas
const FORBIDDEN_RECORD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isSafeHttpsUrl(value) {
  if (value === '') return true;
  if (value.length > 500 || /\s/.test(value)) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const workspaceFormFieldSchema = z.object({
  label: z
    .string({ error: 'Field label is required' })
    .trim()
    .min(1, { error: 'Field label is required' })
    .max(80, { error: 'Field label must be 80 characters or fewer' }),
  value: z
    .string()
    .max(1000, { error: 'Field value must be 1000 characters or fewer' })
    .default(''),
});

const workspaceFormRecordSchema = z
  .record(
    z.string().trim().min(1).max(80),
    z.union([z.string().max(1000), z.number().finite(), z.boolean(), z.null()]),
  )
  .refine((rec) => Object.keys(rec).length <= 30, { error: 'At most 30 fields are allowed' })
  .refine((rec) => Object.keys(rec).every((k) => !FORBIDDEN_RECORD_KEYS.has(k)), {
    error: 'Invalid field key',
  });

export const workspaceEventCreateSchema = z.object({
  title: z
    .string({ error: 'Title is required' })
    .trim()
    .min(1, { error: 'Title is required' })
    .max(200, { error: 'Title must be 200 characters or fewer' }),
  event_date: dateStringSchema,
  all_day: z.boolean().default(true),
  notes: z
    .string()
    .trim()
    .max(2000, { error: 'Notes must be 2000 characters or fewer' })
    .default(''),
});

export const workspaceContactCreateSchema = z.object({
  name: z
    .string({ error: 'Name is required' })
    .trim()
    .min(1, { error: 'Name is required' })
    .max(120, { error: 'Name must be 120 characters or fewer' }),
  phone: z.string().trim().max(40, { error: 'Phone must be 40 characters or fewer' }).default(''),
  email: z
    .string()
    .trim()
    .max(160, { error: 'Email must be 160 characters or fewer' })
    .refine((v) => v === '' || z.email().safeParse(v).success, {
      error: 'Invalid email address',
    })
    .default(''),
  relation: z
    .string()
    .trim()
    .max(80, { error: 'Relation must be 80 characters or fewer' })
    .default(''),
  notes: z
    .string()
    .trim()
    .max(1000, { error: 'Notes must be 1000 characters or fewer' })
    .default(''),
});

export const workspaceFormCreateSchema = z.object({
  title: z
    .string({ error: 'Title is required' })
    .trim()
    .min(1, { error: 'Title is required' })
    .max(160, { error: 'Title must be 160 characters or fewer' }),
  category: z
    .string()
    .trim()
    .max(60, { error: 'Category must be 60 characters or fewer' })
    .default('note'),
  fields: z
    .union([z.array(workspaceFormFieldSchema).max(30), workspaceFormRecordSchema])
    .default([]),
  notes: z
    .string()
    .trim()
    .max(4000, { error: 'Notes must be 4000 characters or fewer' })
    .default(''),
});

// Stage 2: 2027 Weighted Habit Scorecard schemas
export const trackerTickSchema = z.object({
  entry_date: dateStringSchema,
  area_key: z.enum(['mind', 'body', 'career', 'ai'], { error: 'Invalid tracker area' }),
  habit_key: z
    .string({ error: 'Habit key is required' })
    .trim()
    .min(1, { error: 'Habit key is required' })
    .max(40, { error: 'Habit key is too long' })
    .regex(/^[a-z0-9_]+$/, { error: 'Use only lowercase letters, numbers, and underscores' }),
  done: z.boolean({ error: 'done must be true or false' }),
});

const safeHttpsUrlSchema = z
  .string()
  .trim()
  .max(500, { error: 'URL must be 500 characters or fewer' })
  .refine(isSafeHttpsUrl, { error: 'Only https:// URLs are allowed' });

const trackerWeeklyTargetSchema = z.preprocess(
  parseIntInput,
  z
    .number({ error: 'Weekly target must be 1 to 7' })
    .int({ error: 'Weekly target must be a whole number' })
    .min(1, { error: 'Weekly target must be 1 to 7' })
    .max(7, { error: 'Weekly target must be 1 to 7' }),
);

const trackerMonthlyTargetSchema = z.preprocess(
  parseIntInput,
  z
    .number({ error: 'Monthly target must be 1 to 10' })
    .int({ error: 'Monthly target must be a whole number' })
    .min(1, { error: 'Monthly target must be 1 to 10' })
    .max(10, { error: 'Monthly target must be 1 to 10' }),
);

const trackerWeeklyHabitOverrideSchema = z.object({
  key: z
    .string({ error: 'Habit key is required' })
    .trim()
    .min(1)
    .max(40)
    .regex(/^[a-z0-9_]+$/, { error: 'Invalid habit key' }),
  label: z
    .string()
    .trim()
    .min(1, { error: 'Label cannot be empty' })
    .max(80, { error: 'Label must be 80 characters or fewer' })
    .optional(),
  url: safeHttpsUrlSchema.optional(),
  weeklyTarget: trackerWeeklyTargetSchema.optional(),
});

const trackerMonthlyHabitOverrideSchema = z.object({
  key: z
    .string({ error: 'Habit key is required' })
    .trim()
    .min(1)
    .max(40)
    .regex(/^[a-z0-9_]+$/, { error: 'Invalid habit key' }),
  label: z
    .string()
    .trim()
    .min(1, { error: 'Label cannot be empty' })
    .max(80, { error: 'Label must be 80 characters or fewer' })
    .optional(),
  url: safeHttpsUrlSchema.optional(),
  monthlyTarget: trackerMonthlyTargetSchema.optional(),
});

export const trackerConfigUpdateSchema = z
  .object({
    mind: z
      .object({ habits: z.array(trackerWeeklyHabitOverrideSchema).max(10).optional() })
      .optional(),
    body: z
      .object({ habits: z.array(trackerWeeklyHabitOverrideSchema).max(10).optional() })
      .optional(),
    career: z
      .object({ habits: z.array(trackerWeeklyHabitOverrideSchema).max(10).optional() })
      .optional(),
    ai: z
      .object({ habits: z.array(trackerMonthlyHabitOverrideSchema).max(10).optional() })
      .optional(),
  })
  .refine(
    (d) =>
      d.mind !== undefined || d.body !== undefined || d.career !== undefined || d.ai !== undefined,
    { error: 'Provide at least one tracker area to update' },
  );

// Stages 3 & 4: Private Wardrobe schemas
const wardrobePriceSchema = z.preprocess(
  parseDecimalInput,
  z
    .number({ error: 'Must be a valid price' })
    .finite({ error: 'Must be a valid price' })
    .min(0, { error: 'Price must be 0 or greater' })
    .max(9999999.99, { error: 'Price is too large' })
    .refine(hasAtMostTwoDecimals, { error: 'At most 2 decimal places' })
    .transform((val) => Number(val.toFixed(2))),
);

const wardrobeWearCountSchema = z.preprocess(
  parseIntInput,
  z
    .number({ error: 'Wear count must be a whole number' })
    .int({ error: 'Wear count must be a whole number' })
    .min(0, { error: 'Wear count must be 0 or greater' })
    .max(100000, { error: 'Wear count is too large' }),
);

const safeWardrobeImageUrlSchema = z
  .string()
  .trim()
  .max(1000, { error: 'Image URL must be 1000 characters or fewer' })
  .refine(isSafeHttpsUrl, { error: 'Only https:// image URLs are allowed' });

export const wardrobeItemCreateSchema = z.object({
  id: uuidSchema.optional(),
  name: z
    .string({ error: 'Item name is required' })
    .trim()
    .min(1, { error: 'Item name is required' })
    .max(120, { error: 'Item name must be 120 characters or fewer' }),
  category: z.enum(WARDROBE_CATEGORIES, { error: 'Select a valid category' }),
  color: z.string().trim().max(40).default(''),
  brand: z.string().trim().max(80).default(''),
  size: z.string().trim().max(40).default(''),
  season: z.enum(WARDROBE_SEASONS, { error: 'Select a valid season' }).default('all'),
  occasions: z.array(z.enum(WARDROBE_OCCASIONS)).max(WARDROBE_OCCASIONS.length).default([]),
  purchase_price: wardrobePriceSchema.nullable().optional(),
  wear_count: wardrobeWearCountSchema.optional().default(0),
  last_worn_at: dateStringSchema.nullable().optional(),
  notes: z.string().trim().max(1000).default(''),
  image_url: safeWardrobeImageUrlSchema.nullable().optional(),
  is_active: z.boolean().optional().default(true),
});

export const wardrobeItemUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    category: z.enum(WARDROBE_CATEGORIES).optional(),
    color: z.string().trim().max(40).optional(),
    brand: z.string().trim().max(80).optional(),
    size: z.string().trim().max(40).optional(),
    season: z.enum(WARDROBE_SEASONS).optional(),
    occasions: z.array(z.enum(WARDROBE_OCCASIONS)).max(WARDROBE_OCCASIONS.length).optional(),
    purchase_price: wardrobePriceSchema.nullable().optional(),
    wear_count: wardrobeWearCountSchema.optional(),
    last_worn_at: dateStringSchema.nullable().optional(),
    notes: z.string().trim().max(1000).optional(),
    image_url: safeWardrobeImageUrlSchema.nullable().optional(),
    is_active: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    error: 'Provide at least one field to update',
  });

export const wardrobeItemsBulkSchema = z.object({
  items: z
    .array(wardrobeItemCreateSchema)
    .min(1, { error: 'Provide at least one item' })
    .max(50, { error: 'Import at most 50 items at a time' }),
});

export const wardrobeOutfitCreateSchema = z.object({
  id: uuidSchema.optional(),
  name: z
    .string({ error: 'Outfit name is required' })
    .trim()
    .min(1, { error: 'Outfit name is required' })
    .max(120, { error: 'Outfit name must be 120 characters or fewer' }),
  item_ids: z
    .array(uuidSchema)
    .min(1, { error: 'Select at least one item' })
    .max(12, { error: 'An outfit can include at most 12 items' }),
  occasion: z.enum(WARDROBE_OCCASIONS).optional().default('casual'),
  season: z.enum(WARDROBE_SEASONS).optional().default('all'),
  notes: z.string().trim().max(600).default(''),
});

export const wardrobePlanUpsertSchema = z.object({
  plan_date: dateStringSchema,
  item_ids: z.array(uuidSchema).max(12, { error: 'Select at most 12 items' }).default([]),
  outfit_id: uuidSchema.nullable().optional(),
  weather_tag: z.string().trim().max(40).nullable().optional(),
  worn: z.boolean().optional(),
  notes: z.string().trim().max(600).optional(),
});

export const wardrobePackingListCreateSchema = z.object({
  id: uuidSchema.optional(),
  title: z
    .string({ error: 'Trip title is required' })
    .trim()
    .min(1, { error: 'Trip title is required' })
    .max(120, { error: 'Trip title must be 120 characters or fewer' }),
  days: z.preprocess(parseIntInput, z.number().int().min(1).max(30)).default(5),
  weather: z.string().trim().max(40).default('mild'),
  item_ids: z.array(uuidSchema).max(60).default([]),
  packed_item_ids: z.array(uuidSchema).max(60).default([]),
  checklist: z.array(z.string().trim().min(1).max(120)).max(30).default([]),
  notes: z.string().trim().max(1000).default(''),
});

export const wardrobePackingListUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
    days: z.preprocess(parseIntInput, z.number().int().min(1).max(30)).optional(),
    weather: z.string().trim().max(40).optional(),
    item_ids: z.array(uuidSchema).max(60).optional(),
    packed_item_ids: z.array(uuidSchema).max(60).optional(),
    checklist: z.array(z.string().trim().min(1).max(120)).max(30).optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    error: 'Provide at least one field to update',
  });

export const wardrobeStylistRequestSchema = z.object({
  prompt: z
    .string({ error: 'Describe the occasion or vibe' })
    .trim()
    .min(1, { error: 'Describe the occasion or vibe' })
    .max(400, { error: 'Prompt must be 400 characters or fewer' }),
  weather: z.string().trim().max(40).optional().default('mild'),
  occasion: z.enum(WARDROBE_OCCASIONS).optional(),
  season: z.enum(WARDROBE_SEASONS).optional(),
  locked_ids: z.array(uuidSchema).max(12).optional().default([]),
});

const COMPRESSED_IMAGE_DATA_URL_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export const wardrobePhotoScanSchema = z.object({
  imageDataUrl: z
    .string({ error: 'Photo data is required' })
    .trim()
    .min(32, { error: 'Invalid photo data' })
    .max(400000, { error: 'Compressed photo must be 400,000 characters or fewer' })
    .regex(COMPRESSED_IMAGE_DATA_URL_RE, {
      error: 'Use a compressed JPEG, PNG, or WebP base64 image data URL',
    }),
  hint: z.string().trim().max(160).optional().default(''),
});

// Important Days schemas
export const IMPORTANT_DAY_CATEGORIES = [
  'birthday',
  'anniversary',
  'festival',
  'exam',
  'milestone',
  'personal',
];

export const importantDayCreateSchema = z.object({
  title: z
    .string({ error: 'Title is required' })
    .trim()
    .min(1, { error: 'Title is required' })
    .max(120, { error: 'Title must be 120 characters or fewer' }),
  day_date: dateStringSchema,
  recurring_yearly: z.boolean().default(true),
  category: z
    .enum(IMPORTANT_DAY_CATEGORIES, { error: 'Select a valid category' })
    .default('personal'),
  note: z.string().trim().max(500, { error: 'Note must be 500 characters or fewer' }).default(''),
  custom_nudge: z
    .string()
    .trim()
    .max(280, { error: 'Custom nudge must be 280 characters or fewer' })
    .default(''),
});

export const importantDayUpdateSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, { error: 'Title is required' })
      .max(120, { error: 'Title must be 120 characters or fewer' })
      .optional(),
    day_date: dateStringSchema.optional(),
    recurring_yearly: z.boolean().optional(),
    category: z.enum(IMPORTANT_DAY_CATEGORIES, { error: 'Select a valid category' }).optional(),
    note: z.string().trim().max(500, { error: 'Note must be 500 characters or fewer' }).optional(),
    custom_nudge: z
      .string()
      .trim()
      .max(280, { error: 'Custom nudge must be 280 characters or fewer' })
      .optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    error: 'Provide at least one field to update',
  });

// Hybrid query schema
export const hybridQuerySchema = z.object({
  query: z
    .string({ error: 'Query is required' })
    .trim()
    .min(1, { error: 'Query is required' })
    .max(500, { error: 'Query must be 500 characters or fewer' }),
  limit: z.coerce.number().int().min(1).max(10).optional(),
});

// SplitMoney schemas
const splitUpiIdSchema = z
  .string()
  .trim()
  .max(100, { error: 'UPI ID must be 100 characters or fewer' })
  .nullable()
  .optional()
  .transform((v) => (v === '' || v === undefined ? null : v))
  .refine((v) => v === null || /^[A-Za-z0-9._-]{2,64}@[A-Za-z0-9.-]{2,64}$/.test(v), {
    error: 'Enter a valid UPI ID (e.g. name@bank)',
  });

export const splitMemberAddSchema = z.object({
  display_name: z
    .string({ error: 'Display name is required' })
    .trim()
    .min(1, { error: 'Display name is required' })
    .max(60, { error: 'Display name must be 60 characters or fewer' }),
  upi_id: splitUpiIdSchema,
});

export const splitGroupCreateSchema = z.object({
  name: z
    .string({ error: 'Group name is required' })
    .trim()
    .min(1, { error: 'Group name is required' })
    .max(80, { error: 'Group name must be 80 characters or fewer' }),
  display_name: z
    .string()
    .trim()
    .min(1, { error: 'Display name cannot be empty' })
    .max(60, { error: 'Display name must be 60 characters or fewer' })
    .optional(),
  upi_id: splitUpiIdSchema,
  your_upi_id: splitUpiIdSchema,
  members: z
    .array(splitMemberAddSchema)
    .max(30, { error: 'Add at most 30 initial friends' })
    .default([]),
});

export const splitJoinSchema = z
  .object({
    inviteCode: z.string().trim().min(4).max(80).optional(),
    invite_code: z.string().trim().min(4).max(80).optional(),
    code: z.string().trim().min(4).max(80).optional(),
    display_name: z
      .string()
      .trim()
      .min(1, { error: 'Display name cannot be empty' })
      .max(60, { error: 'Display name must be 60 characters or fewer' })
      .optional(),
    upi_id: splitUpiIdSchema,
  })
  .superRefine((data, ctx) => {
    if (!data.inviteCode && !data.invite_code && !data.code) {
      ctx.addIssue({
        code: 'custom',
        path: ['inviteCode'],
        message: 'Invite code is required',
      });
    }
  })
  .transform((data) => ({
    inviteCode: data.inviteCode || data.invite_code || data.code,
    display_name: data.display_name,
    upi_id: data.upi_id,
  }));

const splitShareItemSchema = z.object({
  member_id: uuidSchema,
  amount_paise: z.coerce.number().int().min(0).optional(),
  percent: z.coerce.number().finite().min(0).max(100).optional(),
});

export const splitExpenseCreateSchema = z
  .object({
    title: z
      .string({ error: 'Title is required' })
      .trim()
      .min(1, { error: 'Title is required' })
      .max(160, { error: 'Title must be 160 characters or fewer' }),
    amount: amountSchema.optional(),
    amount_paise: z.coerce
      .number()
      .int()
      .positive({ error: 'Amount must be greater than 0' })
      .optional(),
    paid_by_member_id: uuidSchema,
    split_type: z.enum(SPLIT_TYPES, { error: 'Pick a valid split type' }).default('equal'),
    member_ids: z
      .array(uuidSchema)
      .min(1, { error: 'Select at least one participant' })
      .max(50, { error: 'At most 50 participants allowed' })
      .optional(),
    shares: z.array(splitShareItemSchema).min(1).max(50).optional(),
    exact_shares: z.record(uuidSchema, monthlyLimitSchema).optional(),
    exact_shares_paise: z.record(uuidSchema, z.coerce.number().int().min(0)).optional(),
    percent_shares: z.record(uuidSchema, z.coerce.number().finite().min(0).max(100)).optional(),
    spent_on: dateStringSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.amount === undefined && data.amount_paise === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['amount'],
        message: 'Amount is required',
      });
    }
    if (
      data.split_type === 'exact' &&
      !data.exact_shares_paise &&
      !data.exact_shares &&
      !data.shares
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['exact_shares'],
        message: 'Exact split requires per-member amounts',
      });
    }
    if (data.split_type === 'percent' && !data.percent_shares && !data.shares) {
      ctx.addIssue({
        code: 'custom',
        path: ['percent_shares'],
        message: 'Percent split requires per-member percentages',
      });
    }
  });

export const splitSettlementCreateSchema = z
  .object({
    from_member_id: uuidSchema,
    to_member_id: uuidSchema,
    amount: amountSchema.optional(),
    amount_paise: z.coerce
      .number()
      .int()
      .positive({ error: 'Amount must be greater than 0' })
      .optional(),
    settled_on: dateStringSchema.optional(),
    note: z.string().trim().max(200).optional(),
  })
  .superRefine((d, ctx) => {
    if (d.amount === undefined && d.amount_paise === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['amount'],
        message: 'Amount is required',
      });
    }
    if (d.from_member_id === d.to_member_id) {
      ctx.addIssue({
        code: 'custom',
        path: ['to_member_id'],
        message: 'Payer and payee must be different members',
      });
    }
  });
// Money 2.0 Plan Hub schemas (Credit Cards, Loan EMIs, Savings Goals)
const creditCardLast4CreateSchema = z
  .string()
  .trim()
  .max(4, { error: 'Last 4 must be 4 digits' })
  .nullable()
  .optional()
  .transform((v) => (v === '' || v === undefined ? null : v))
  .refine((v) => v === null || /^\d{4}$/.test(v), {
    error: 'Last 4 must be exactly 4 digits',
  });

const creditCardLast4UpdateSchema = z
  .string()
  .trim()
  .max(4, { error: 'Last 4 must be 4 digits' })
  .nullable()
  .optional()
  .transform((v) => (v === '' ? null : v))
  .refine((v) => v === undefined || v === null || /^\d{4}$/.test(v), {
    error: 'Last 4 must be exactly 4 digits',
  });

const planDayOfMonthSchema = z.preprocess(
  parseIntInput,
  z
    .number({ error: 'Day must be between 1 and 31' })
    .int({ error: 'Day must be a whole number' })
    .min(1, { error: 'Day must be between 1 and 31' })
    .max(31, { error: 'Day must be between 1 and 31' }),
);

const planOptionalDayOfMonthSchema = z
  .preprocess(
    (v) => (v === '' ? null : v === null || v === undefined ? v : parseIntInput(v)),
    z.number().int().min(1).max(31).nullable(),
  )
  .optional();

const annualRatePctSchema = z.preprocess(
  parseDecimalInput,
  z
    .number({ error: 'Annual rate must be between 0 and 100' })
    .finite({ error: 'Annual rate must be between 0 and 100' })
    .min(0, { error: 'Annual rate must be 0 or greater' })
    .max(100, { error: 'Annual rate must be 100 or less' })
    .refine(hasAtMostTwoDecimals, { error: 'At most 2 decimal places' })
    .transform((val) => Number(val.toFixed(2))),
);

const tenureMonthsSchema = z.preprocess(
  parseIntInput,
  z
    .number({ error: 'Tenure must be between 1 and 600 months' })
    .int({ error: 'Tenure must be a whole number' })
    .min(1, { error: 'Tenure must be between 1 and 600 months' })
    .max(600, { error: 'Tenure must be between 1 and 600 months' }),
);

const paidMonthsSchema = z.preprocess(
  parseIntInput,
  z
    .number({ error: 'Paid months must be between 0 and 600' })
    .int({ error: 'Paid months must be a whole number' })
    .min(0, { error: 'Paid months must be 0 or greater' })
    .max(600, { error: 'Paid months must be 600 or fewer' }),
);

const optionalTargetDateSchema = z
  .preprocess((v) => (v === '' ? null : v), dateStringSchema.nullable())
  .optional();

export const creditCardCreateSchema = z.object({
  name: z
    .string({ error: 'Name is required' })
    .trim()
    .min(1, { error: 'Name is required' })
    .max(80, { error: 'Name must be 80 characters or fewer' }),
  last4: creditCardLast4CreateSchema,
  credit_limit: amountSchema,
  current_balance: monthlyLimitSchema.default(0),
  due_day: planDayOfMonthSchema,
  statement_day: planOptionalDayOfMonthSchema,
  is_active: z.boolean().default(true),
});

export const creditCardUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    last4: creditCardLast4UpdateSchema,
    credit_limit: amountSchema.optional(),
    current_balance: monthlyLimitSchema.optional(),
    due_day: planDayOfMonthSchema.optional(),
    statement_day: planOptionalDayOfMonthSchema,
    is_active: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    error: 'Provide at least one field to update',
  });

export const loanEmiCreateSchema = z
  .object({
    title: z
      .string({ error: 'Title is required' })
      .trim()
      .min(1, { error: 'Title is required' })
      .max(120, { error: 'Title must be 120 characters or fewer' }),
    principal: amountSchema,
    annual_rate_pct: annualRatePctSchema,
    tenure_months: tenureMonthsSchema,
    paid_months: paidMonthsSchema.default(0),
    emi_amount: amountSchema,
    due_day: planDayOfMonthSchema.default(5),
    is_active: z.boolean().default(true),
  })
  .refine((d) => d.paid_months <= d.tenure_months, {
    path: ['paid_months'],
    error: 'Paid months cannot exceed tenure',
  });

export const loanEmiUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
    principal: amountSchema.optional(),
    annual_rate_pct: annualRatePctSchema.optional(),
    tenure_months: tenureMonthsSchema.optional(),
    paid_months: paidMonthsSchema.optional(),
    emi_amount: amountSchema.optional(),
    due_day: planDayOfMonthSchema.optional(),
    is_active: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    error: 'Provide at least one field to update',
  })
  .refine(
    (d) =>
      d.paid_months === undefined ||
      d.tenure_months === undefined ||
      d.paid_months <= d.tenure_months,
    { path: ['paid_months'], error: 'Paid months cannot exceed tenure' },
  );

export const savingsGoalCreateSchema = z.object({
  title: z
    .string({ error: 'Title is required' })
    .trim()
    .min(1, { error: 'Title is required' })
    .max(120, { error: 'Title must be 120 characters or fewer' }),
  target_amount: amountSchema,
  current_amount: monthlyLimitSchema.default(0),
  target_date: optionalTargetDateSchema,
  monthly_contribution: monthlyLimitSchema.default(0),
  is_active: z.boolean().default(true),
});

export const savingsGoalUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
    target_amount: amountSchema.optional(),
    current_amount: monthlyLimitSchema.optional(),
    target_date: optionalTargetDateSchema,
    monthly_contribution: monthlyLimitSchema.optional(),
    is_active: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    error: 'Provide at least one field to update',
  });

