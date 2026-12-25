import { z } from 'zod';
import { isValidDateString } from './dates.js';

export const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'DONE'];
export const ENERGY_LEVELS = ['high', 'medium', 'low'];
export const EXPENSE_CATEGORIES = ['Food', 'Travel', 'Bills', 'Shopping', 'Other'];
export const MOOD_PIXELS = ['great', 'good', 'okay', 'low', 'rough'];
export const THEME_MODES = ['light', 'dark', 'system'];
export const USER_ROLES = ['admin', 'member'];
export const WIP_LIMIT = 3;
export const PAGE_SIZE = 20;
export const DEFAULT_VISION_YEAR = 2027;
export const DEFAULT_WATER_TARGET = 8;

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

export const amountSchema = z.preprocess(
  (value) => {
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed === '') return Number.NaN;
      return Number(trimmed);
    }
    return value;
  },
  z
    .number({ error: 'Must be a valid number' })
    .finite({ error: 'Must be a valid number' })
    .gt(0, { error: 'Must be greater than 0' })
    .max(99999999.99, { error: 'Amount is too large' })
    .refine(
      (val) => {
        const fixed = val.toString();
        const dec = fixed.split('.')[1];
        return !dec || dec.length <= 2;
      },
      { error: 'At most 2 decimal places' },
    )
    .transform((val) => Number(val.toFixed(2))),
);

export const monthlyLimitSchema = z.preprocess(
  (value) => {
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed === '') return Number.NaN;
      return Number(trimmed);
    }
    return value;
  },
  z
    .number({ error: 'Must be a valid number' })
    .finite({ error: 'Must be a valid number' })
    .min(0, { error: 'Must be 0 or greater' })
    .max(99999999.99, { error: 'Limit is too large' })
    .refine(
      (val) => {
        const dec = val.toString().split('.')[1];
        return !dec || dec.length <= 2;
      },
      { error: 'At most 2 decimal places' },
    )
    .transform((val) => Number(val.toFixed(2))),
);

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
});

export const ickUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    counter_goal: z.string().trim().min(1).max(200).optional(),
    is_active: z.boolean().optional(),
  })
  .refine(
    (d) => d.title !== undefined || d.counter_goal !== undefined || d.is_active !== undefined,
    {
      error: 'Provide at least one field to update',
    },
  );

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

// Tasks schemas
export const taskQuerySchema = z.object({
  date: z.union([dateStringSchema, z.literal('inbox'), z.literal('all')]).optional(),
  q: z.string().trim().max(120).optional(),
  cursor: z.string().max(300).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(PAGE_SIZE),
});

export const taskCreateSchema = z
  .object({
    id: uuidSchema.optional(),
    ick_id: uuidSchema.nullable().optional(),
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
  cursor: z.string().max(300).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(PAGE_SIZE),
});

export const expenseSummaryQuerySchema = z.object({
  month: monthStringSchema.optional(),
});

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
});

// Budgets schemas
export const budgetItemSchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES, { error: 'Invalid category' }),
  monthly_limit: monthlyLimitSchema,
});

export const budgetsPutSchema = z.object({
  budgets: z.array(budgetItemSchema).min(1).max(EXPENSE_CATEGORIES.length),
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
    extra_data: z.record(z.string(), z.unknown()).optional(),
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
