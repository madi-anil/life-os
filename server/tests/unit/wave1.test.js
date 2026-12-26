import { describe, expect, it } from 'vitest';
import {
  GOAL_COLOR_TOKENS,
  MAX_GOALS_PER_USER,
  dailyLogPutSchema,
  goalCreateSchema,
  goalUpdateSchema,
  taskCreateSchema,
  taskQuerySchema,
  taskUpdateSchema,
} from '@life-os/shared';

describe('Wave 1 shared schemas', () => {
  it('validates goalCreateSchema defaults, trimming, tokens, and bounds', () => {
    expect(MAX_GOALS_PER_USER).toBe(5);
    expect(GOAL_COLOR_TOKENS).toEqual(['marigold', 'leaf', 'sky', 'dusk', 'rose']);

    const parsed = goalCreateSchema.parse({ title: '  Run 5K  ' });
    expect(parsed).toEqual({ title: 'Run 5K', color_token: 'marigold' });

    for (const token of GOAL_COLOR_TOKENS) {
      expect(goalCreateSchema.parse({ title: 'Goal', color_token: token }).color_token).toBe(token);
    }

    expect(goalCreateSchema.safeParse({ title: '   ' }).success).toBe(false);
    expect(goalCreateSchema.safeParse({ title: 'a'.repeat(121) }).success).toBe(false);
    expect(goalCreateSchema.safeParse({ title: 'Valid', color_token: 'neon' }).success).toBe(false);

    expect(goalUpdateSchema.safeParse({}).success).toBe(false);
    expect(goalUpdateSchema.parse({ color_token: 'leaf' })).toEqual({ color_token: 'leaf' });
  });

  it('preprocesses taskQuerySchema.openOnly explicitly and validates before date', () => {
    expect(taskQuerySchema.parse({ openOnly: 'true' }).openOnly).toBe(true);
    expect(taskQuerySchema.parse({ openOnly: 'false' }).openOnly).toBe(false);
    expect(taskQuerySchema.parse({ openOnly: true }).openOnly).toBe(true);
    expect(taskQuerySchema.parse({ openOnly: false }).openOnly).toBe(false);
    expect(taskQuerySchema.parse({}).openOnly).toBeUndefined();

    expect(taskQuerySchema.safeParse({ openOnly: 'yes' }).success).toBe(false);
    expect(taskQuerySchema.safeParse({ openOnly: '0' }).success).toBe(false);
    expect(taskQuerySchema.safeParse({ openOnly: '1' }).success).toBe(false);

    expect(taskQuerySchema.parse({ before: '2027-01-15' }).before).toBe('2027-01-15');
    expect(taskQuerySchema.safeParse({ before: '2027-02-29' }).success).toBe(false);
  });

  it('accepts nullable goal_id on taskCreateSchema and taskUpdateSchema', () => {
    const goalId = '11111111-1111-4111-8111-111111111111';
    expect(taskCreateSchema.parse({ title: 'Task', goal_id: goalId }).goal_id).toBe(goalId);
    expect(taskCreateSchema.parse({ title: 'Task', goal_id: null }).goal_id).toBeNull();
    expect(taskUpdateSchema.parse({ goal_id: null }).goal_id).toBeNull();
    expect(taskUpdateSchema.safeParse({ goal_id: 'not-a-uuid' }).success).toBe(false);
  });

  it('enforces dailyLogPutSchema reflection_note max 240 chars and wrapped_up flag', () => {
    const exact240 = 'x'.repeat(240);
    const ok = dailyLogPutSchema.parse({
      reflection_note: `  ${exact240}  `,
      wrapped_up: true,
    });
    expect(ok).toEqual({ reflection_note: exact240, wrapped_up: true });

    expect(dailyLogPutSchema.parse({ reflection_note: null }).reflection_note).toBeNull();
    expect(dailyLogPutSchema.safeParse({ reflection_note: 'x'.repeat(241) }).success).toBe(false);
    expect(dailyLogPutSchema.safeParse({ wrapped_up: 'yes' }).success).toBe(false);
  });
});
