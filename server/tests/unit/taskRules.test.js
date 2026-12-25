import { describe, expect, it, vi } from 'vitest';
import {
  assertValidStatusTransition,
  assertWipLimit,
  getAllowedNextStatuses,
} from '../../src/services/taskRules.js';

describe('taskRules', () => {
  it('allows valid board transitions only', () => {
    expect(() => assertValidStatusTransition('TODO', 'IN_PROGRESS', true)).not.toThrow();
    expect(() => assertValidStatusTransition('IN_PROGRESS', 'DONE', true)).not.toThrow();
    expect(() => assertValidStatusTransition('DONE', 'IN_PROGRESS', true)).not.toThrow();
    expect(() => assertValidStatusTransition('TODO', 'TODO', true)).not.toThrow();
  });

  it('rejects disallowed board transitions with 422', () => {
    expect(() => assertValidStatusTransition('TODO', 'DONE', true)).toThrowError(
      'Cannot move from TODO to DONE',
    );
    try {
      assertValidStatusTransition('TODO', 'DONE', true);
    } catch (err) {
      expect(err.status).toBe(422);
    }

    try {
      assertValidStatusTransition('DONE', 'TODO', true);
      throw new Error('Expected throw');
    } catch (err) {
      expect(err.status).toBe(422);
      expect(err.message).toBe('Cannot move from DONE to TODO');
    }

    try {
      assertValidStatusTransition('IN_PROGRESS', 'TODO', true);
      throw new Error('Expected throw');
    } catch (err) {
      expect(err.status).toBe(422);
    }
  });

  it('allows quick to-dos to toggle TODO <-> DONE and blocks IN_PROGRESS', () => {
    expect(() => assertValidStatusTransition('TODO', 'DONE', false)).not.toThrow();
    expect(() => assertValidStatusTransition('DONE', 'TODO', false)).not.toThrow();
    try {
      assertValidStatusTransition('TODO', 'IN_PROGRESS', false);
      throw new Error('Expected throw');
    } catch (err) {
      expect(err.status).toBe(422);
    }
  });

  it('returns only allowed next statuses', () => {
    expect(getAllowedNextStatuses('TODO', true)).toEqual(['IN_PROGRESS']);
    expect(getAllowedNextStatuses('IN_PROGRESS', true)).toEqual(['DONE']);
    expect(getAllowedNextStatuses('DONE', true)).toEqual(['IN_PROGRESS']);
    expect(getAllowedNextStatuses('TODO', false)).toEqual(['DONE']);
    expect(getAllowedNextStatuses('DONE', false)).toEqual(['TODO']);
  });

  it('enforces WIP limit of 3 with 409', async () => {
    const okClient = { query: vi.fn().mockResolvedValue({ rows: [{ count: 2 }] }) };
    await expect(assertWipLimit(okClient, 'user-1', 'task-1')).resolves.toBeUndefined();

    const fullClient = { query: vi.fn().mockResolvedValue({ rows: [{ count: 3 }] }) };
    await expect(assertWipLimit(fullClient, 'user-1', 'task-1')).rejects.toMatchObject({
      status: 409,
      message: 'WIP limit of 3 reached',
    });
  });
});
