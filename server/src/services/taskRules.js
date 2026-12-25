import { ALLOWED_TRANSITIONS, WIP_LIMIT } from '@life-os/shared';
import { AppError } from '../middleware/errors.js';

export function getAllowedNextStatuses(currentStatus, onBoard) {
  if (!onBoard) {
    if (currentStatus === 'TODO') return ['DONE'];
    if (currentStatus === 'DONE') return ['TODO'];
    return ['TODO', 'DONE'];
  }
  return ALLOWED_TRANSITIONS[currentStatus] || [];
}

/**
 * Validates a status transition for either a board card or a quick to-do.
 */
export function assertValidStatusTransition(fromStatus, toStatus, onBoard) {
  if (fromStatus === toStatus) {
    return;
  }

  if (!onBoard) {
    if (toStatus === 'IN_PROGRESS') {
      throw new AppError(422, 'Quick to-dos can only be TODO or DONE');
    }
    return;
  }

  const allowed = ALLOWED_TRANSITIONS[fromStatus] || [];
  if (!allowed.includes(toStatus)) {
    throw new AppError(422, `Cannot move from ${fromStatus} to ${toStatus}`);
  }
}

/**
 * Ensures at most WIP_LIMIT (3) board cards are IN_PROGRESS for the user.
 * Caller MUST hold a row lock on users (SELECT id FROM users WHERE id = $1 FOR UPDATE).
 */
export async function assertWipLimit(client, userId, excludeTaskId = null) {
  const { rows } = await client.query(
    `SELECT COUNT(*)::int AS count
     FROM tasks
     WHERE user_id = $1
       AND on_board = true
       AND status = 'IN_PROGRESS'
       AND ($2::uuid IS NULL OR id <> $2::uuid)`,
    [userId, excludeTaskId],
  );
  if ((rows[0]?.count || 0) >= WIP_LIMIT) {
    throw new AppError(409, `WIP limit of ${WIP_LIMIT} reached`);
  }
}
