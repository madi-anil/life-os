import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createUser, loginAgent, resetDatabase, setupTestContext } from './helpers.js';

describe('command bar move overlap check (#7)', () => {
  let ctx;

  beforeAll(async () => {
    ctx = await setupTestContext();
  });

  afterAll(async () => {
    await ctx?.pool.end();
  });

  beforeEach(async () => {
    await resetDatabase(ctx.pool, ctx.config);
  });

  it('rejects overlapping move with 409 and clear message, leaving task unchanged', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'cmd_u', name: 'Cmd' });
    const { agent } = await loginAgent(ctx.app, 'cmd_u');
    const date = '2027-01-10';

    const standup = await agent.post('/api/tasks').send({
      title: 'Team standup',
      task_date: date,
      start_time: '14:00',
      end_time: '14:30',
      duration_min: 30,
    });
    expect(standup.status).toBe(201);

    const lunch = await agent.post('/api/tasks').send({
      title: 'Lunch',
      task_date: date,
      start_time: '12:00',
      end_time: '12:30',
      duration_min: 30,
    });
    expect(lunch.status).toBe(201);

    // Overlapping move (14:15-14:45 overlaps 14:00-14:30) must fail with 409 and name the conflict.
    const conflict = await agent.post('/api/tasks/command').send({
      text: 'move lunch to 2:15 PM',
      date,
    });
    expect(conflict.status).toBe(409);
    expect(conflict.body.error).toContain('Cannot move "Lunch" to 14:15');
    expect(conflict.body.error).toContain('Team standup');

    // Original time must remain untouched.
    const listAfter = await agent.get(`/api/tasks?date=${date}`);
    const savedLunch = listAfter.body.tasks.find((t) => t.id === lunch.body.task.id);
    expect(savedLunch.start_time).toBe('12:00');
    expect(savedLunch.end_time).toBe('12:30');

    // Adjacent non-overlapping slot (14:30-15:00) succeeds.
    const okAdjacent = await agent.post('/api/tasks/command').send({
      text: 'move lunch to 2:30 PM',
      date,
    });
    expect(okAdjacent.status).toBe(200);
    expect(okAdjacent.body.task.start_time).toBe('14:30');
    expect(okAdjacent.body.task.end_time).toBe('15:00');

    // Moving a task onto its own current slot does not falsely conflict with itself.
    const okSelf = await agent.post('/api/tasks/command').send({
      text: 'move lunch to 2:30 PM',
      date,
    });
    expect(okSelf.status).toBe(200);
  });
});
