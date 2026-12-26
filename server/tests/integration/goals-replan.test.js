import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addDaysToDateString, todayInTz } from '@life-os/shared';
import { createUser, loginAgent, resetDatabase, setupTestContext } from './helpers.js';

describe('goals, replan, and wrap-up integration', () => {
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

  it('enforces max 5 goals per user (409) including concurrent creation and aggregates SQL progress', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'goal_u', name: 'Goal User' });
    const { agent } = await loginAgent(ctx.app, 'goal_u');

    // Create 4 goals sequentially first.
    const goalIds = [];
    for (let i = 1; i <= 4; i += 1) {
      const res = await agent.post('/api/goals').send({
        title: `Goal ${i}`,
        color_token: i % 2 === 0 ? 'leaf' : 'marigold',
      });
      expect(res.status).toBe(201);
      goalIds.push(res.body.goal.id);
    }

    // Fire 2 concurrent requests for the 5th slot: only 1 should succeed (201) and 1 must get 409.
    const [r1, r2] = await Promise.all([
      agent.post('/api/goals').send({ title: 'Goal 5A', color_token: 'sky' }),
      agent.post('/api/goals').send({ title: 'Goal 5B', color_token: 'rose' }),
    ]);
    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const sixth = await agent.post('/api/goals').send({ title: 'Goal 6', color_token: 'dusk' });
    expect(sixth.status).toBe(409);
    expect(sixth.body.error).toContain('Maximum of 5 goals');

    // Attach 2 tasks to goalIds[0] and mark 1 DONE -> 50% progress_pct in SQL.
    const t1 = await agent.post('/api/tasks').send({ title: 'Step 1', goal_id: goalIds[0] });
    const t2 = await agent.post('/api/tasks').send({ title: 'Step 2', goal_id: goalIds[0] });
    expect(t1.status).toBe(201);
    expect(t2.status).toBe(201);
    expect(t1.body.task.goal_id).toBe(goalIds[0]);

    expect(
      (await agent.patch(`/api/tasks/${t1.body.task.id}/status`).send({ status: 'DONE' })).status,
    ).toBe(200);

    const listRes = await agent.get('/api/goals');
    expect(listRes.status).toBe(200);
    expect(listRes.body.goals).toHaveLength(5);
    const firstGoal = listRes.body.goals.find((g) => g.id === goalIds[0]);
    expect(firstGoal).toMatchObject({
      title: 'Goal 1',
      color_token: 'marigold',
      total_tasks: 2,
      done_tasks: 1,
      progress_pct: 50,
    });
  });

  it('isolates goals and task goal_id links across users with 404', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'owner_a', name: 'Owner A' });
    await createUser(ctx.pool, ctx.config, { username: 'other_b', name: 'Other B' });

    const { agent: a } = await loginAgent(ctx.app, 'owner_a');
    const { agent: b } = await loginAgent(ctx.app, 'other_b');

    const goalRes = await a.post('/api/goals').send({ title: 'Private Goal', color_token: 'dusk' });
    expect(goalRes.status).toBe(201);
    const goalId = goalRes.body.goal.id;

    // B cannot patch or delete A's goal.
    expect((await b.patch(`/api/goals/${goalId}`).send({ title: 'Hijack' })).status).toBe(404);
    expect((await b.delete(`/api/goals/${goalId}`)).status).toBe(404);

    // B cannot create or patch a task using A's goal_id.
    const createCross = await b.post('/api/tasks').send({ title: 'Sneak', goal_id: goalId });
    expect(createCross.status).toBe(404);

    const ownTask = await b.post('/api/tasks').send({ title: 'B Task' });
    expect(ownTask.status).toBe(201);
    const patchCross = await b
      .patch(`/api/tasks/${ownTask.body.task.id}`)
      .send({ goal_id: goalId });
    expect(patchCross.status).toBe(404);

    // Deleting A's goal succeeds (204) and unlinks A's task (goal_id becomes null).
    const aTask = await a.post('/api/tasks').send({ title: 'A Task', goal_id: goalId });
    expect(aTask.status).toBe(201);
    expect((await a.delete(`/api/goals/${goalId}`)).status).toBe(204);

    const aTasks = await a.get('/api/tasks');
    expect(aTasks.body.tasks[0].goal_id).toBeNull();
  });

  it('filters Replan tasks strictly before IST today with openOnly=true/false', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'replan_u', name: 'Replan' });
    const { agent } = await loginAgent(ctx.app, 'replan_u');

    // Verify IST midnight boundary: 18:29 UTC is still same day in IST; 18:30 UTC flips to next day in IST.
    const beforeMidnightIst = todayInTz(new Date('2027-03-10T18:29:00.000Z'), 'Asia/Kolkata');
    const atMidnightIst = todayInTz(new Date('2027-03-10T18:30:00.000Z'), 'Asia/Kolkata');
    expect(beforeMidnightIst).toBe('2027-03-10');
    expect(atMidnightIst).toBe('2027-03-11');

    const today = atMidnightIst;
    const yesterday = addDaysToDateString(today, -1);

    const openYesterday = await agent.post('/api/tasks').send({
      title: 'Overdue open',
      task_date: yesterday,
      start_time: '09:00',
      end_time: '09:30',
    });
    const doneYesterday = await agent.post('/api/tasks').send({
      title: 'Overdue done',
      task_date: yesterday,
    });
    await agent.patch(`/api/tasks/${doneYesterday.body.task.id}/status`).send({ status: 'DONE' });

    await agent.post('/api/tasks').send({ title: 'Today open', task_date: today });
    await agent.post('/api/tasks').send({ title: 'Inbox open', task_date: null });

    const replanRes = await agent.get(`/api/tasks?before=${today}&openOnly=true`);
    expect(replanRes.status).toBe(200);
    expect(replanRes.body.tasks.map((t) => t.title)).toEqual(['Overdue open']);

    // Explicitly passing openOnly=false must NOT filter out DONE tasks.
    const allBeforeRes = await agent.get(`/api/tasks?before=${today}&openOnly=false`);
    expect(allBeforeRes.status).toBe(200);
    expect(allBeforeRes.body.tasks).toHaveLength(2);

    // Invalid openOnly must fail with 400.
    expect((await agent.get(`/api/tasks?before=${today}&openOnly=nope`)).status).toBe(400);

    // Move overdue task to today clearing start_time/end_time.
    const moved = await agent.patch(`/api/tasks/${openYesterday.body.task.id}`).send({
      task_date: today,
      start_time: null,
      end_time: null,
    });
    expect(moved.status).toBe(200);
    expect(moved.body.task).toMatchObject({
      task_date: today,
      start_time: null,
      end_time: null,
    });
  });

  it('saves Wrap-Up reflection_note & wrapped_up_at while preserving 4 KB extra_data cap and exports Wave 1 fields', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'wrap_u', name: 'Wrap' });
    const { agent } = await loginAgent(ctx.app, 'wrap_u');
    const today = todayInTz(new Date(), 'Asia/Kolkata');

    const goalRes = await agent
      .post('/api/goals')
      .send({ title: 'Ship Wave 1', color_token: 'sky' });
    expect(goalRes.status).toBe(201);
    const goalId = goalRes.body.goal.id;
    await agent.post('/api/tasks').send({ title: 'Write tests', goal_id: goalId });

    // >240 char reflection_note rejected with 400.
    const tooLong = await agent.put(`/api/logs/${today}`).send({
      reflection_note: 'a'.repeat(241),
      wrapped_up: true,
    });
    expect(tooLong.status).toBe(400);

    // >4096 bytes extra_data still rejected with 400.
    const hugeExtra = await agent.put(`/api/logs/${today}`).send({
      reflection_note: 'Good focus day',
      wrapped_up: true,
      extra_data: { blob: 'z'.repeat(4200) },
    });
    expect(hugeExtra.status).toBe(400);
    expect(hugeExtra.body.error).toContain('4 KB');

    // Valid Wrap Up + extra_data saves cleanly.
    const saved = await agent.put(`/api/logs/${today}`).send({
      reflection_note: 'Finished goals API cleanly.',
      wrapped_up: true,
      extra_data: { highlight: 'Zero errors' },
    });
    expect(saved.status).toBe(200);
    expect(saved.body.log.reflection_note).toBe('Finished goals API cleanly.');
    expect(saved.body.log.wrapped_up_at).toBeTruthy();

    const logsGet = await agent.get(`/api/logs?from=${today}&to=${today}`);
    expect(logsGet.status).toBe(200);
    expect(logsGet.body.logs[0].reflection_note).toBe('Finished goals API cleanly.');
    expect(logsGet.body.logs[0].wrapped_up_at).toBeTruthy();

    // Unwrapping clears wrapped_up_at.
    const unwrapped = await agent.put(`/api/logs/${today}`).send({ wrapped_up: false });
    expect(unwrapped.status).toBe(200);
    expect(unwrapped.body.log.wrapped_up_at).toBeNull();

    // Re-wrap for export verification.
    await agent.put(`/api/logs/${today}`).send({ wrapped_up: true });
    const exportRes = await agent.get('/api/me/export');
    expect(exportRes.status).toBe(200);
    expect(exportRes.body.goals).toHaveLength(1);
    expect(exportRes.body.goals[0]).toMatchObject({
      id: goalId,
      title: 'Ship Wave 1',
      color_token: 'sky',
    });
    expect(exportRes.body.tasks[0].goal_id).toBe(goalId);
    expect(exportRes.body.daily_logs[0]).toMatchObject({
      reflection_note: 'Finished goals API cleanly.',
    });
    expect(exportRes.body.daily_logs[0].wrapped_up_at).toBeTruthy();
  });
});
