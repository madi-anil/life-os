import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createUser, loginAgent, resetDatabase, setupTestContext } from './helpers.js';

describe('tasks and board integration', () => {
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

  it('enforces TODO -> IN_PROGRESS -> DONE, blocks TODO -> DONE (422), and enforces WIP limit of 3 (409)', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'kanban', name: 'Kanban' });
    const { agent } = await loginAgent(ctx.app, 'kanban');

    const ids = [];
    for (let i = 1; i <= 4; i += 1) {
      const res = await agent.post('/api/tasks').send({
        id: crypto.randomUUID(),
        title: `Card ${i}`,
        on_board: true,
      });
      expect(res.status).toBe(201);
      ids.push(res.body.task.id);
    }

    // Disallowed jump TODO -> DONE gives 422.
    const jump = await agent.patch(`/api/tasks/${ids[0]}/status`).send({ status: 'DONE' });
    expect(jump.status).toBe(422);
    expect(jump.body.error).toBe('Cannot move from TODO to DONE');

    // Unknown status gives 400; unknown id gives 404.
    expect(
      (await agent.patch(`/api/tasks/${ids[0]}/status`).send({ status: 'BOGUS' })).status,
    ).toBe(400);
    expect(
      (
        await agent
          .patch(`/api/tasks/${crypto.randomUUID()}/status`)
          .send({ status: 'IN_PROGRESS' })
      ).status,
    ).toBe(404);

    // Move first 3 into IN_PROGRESS.
    for (let i = 0; i < 3; i += 1) {
      expect(
        (await agent.patch(`/api/tasks/${ids[i]}/status`).send({ status: 'IN_PROGRESS' })).status,
      ).toBe(200);
    }

    // 4th card returns 409 and stays in TODO.
    const fourth = await agent.patch(`/api/tasks/${ids[3]}/status`).send({ status: 'IN_PROGRESS' });
    expect(fourth.status).toBe(409);
    expect(fourth.body.error).toBe('WIP limit of 3 reached');

    // Move card 0 to DONE, then back to IN_PROGRESS.
    expect((await agent.patch(`/api/tasks/${ids[0]}/status`).send({ status: 'DONE' })).status).toBe(
      200,
    );
    const board = await agent.get('/api/tasks/board');
    expect(board.status).toBe(200);
    expect(board.body.counts).toEqual({ TODO: 1, IN_PROGRESS: 2, DONE: 1 });
    expect(board.body.counts.TODO + board.body.counts.IN_PROGRESS + board.body.counts.DONE).toBe(4);
    expect(board.body.columns.TODO.some((t) => t.id === ids[3])).toBe(true);

    expect(
      (await agent.patch(`/api/tasks/${ids[0]}/status`).send({ status: 'IN_PROGRESS' })).status,
    ).toBe(200);
  });

  it('supports UUID idempotency, isolates members (404), links icks for mountain progress, and disambiguates commands', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'task_a', name: 'A' });
    await createUser(ctx.pool, ctx.config, { username: 'task_b', name: 'B' });

    const { agent: a } = await loginAgent(ctx.app, 'task_a');
    const { agent: b } = await loginAgent(ctx.app, 'task_b');

    const sharedUuid = crypto.randomUUID();
    const first = await a.post('/api/tasks').send({ id: sharedUuid, title: 'Idempotent task' });
    const retry = await a.post('/api/tasks').send({ id: sharedUuid, title: 'Idempotent task' });
    expect(first.status).toBe(201);
    expect(retry.status).toBe(201);
    expect(retry.body.task.id).toBe(sharedUuid);
    expect((await a.get('/api/tasks')).body.tasks).toHaveLength(1);

    // Member B cannot collide onto A's UUID or edit A's task.
    expect((await b.post('/api/tasks').send({ id: sharedUuid, title: 'Steal' })).status).toBe(404);
    expect((await b.delete(`/api/tasks/${sharedUuid}`)).status).toBe(404);

    // Link an ick owned by A; B cannot link A's ick.
    const ickRes = await a.post('/api/icks').send({ title: 'No gym', counter_goal: 'Go to gym' });
    const ickId = ickRes.body.ick.id;
    expect((await b.post('/api/tasks').send({ title: 'Sneak', ick_id: ickId })).status).toBe(404);

    const linked = await a
      .post('/api/tasks')
      .send({ title: 'Go to gym', ick_id: ickId, on_board: true });
    await a.patch(`/api/tasks/${linked.body.task.id}/status`).send({ status: 'IN_PROGRESS' });
    await a.patch(`/api/tasks/${linked.body.task.id}/status`).send({ status: 'DONE' });
    const board = await a.get('/api/tasks/board');
    expect(board.body.mountain).toEqual({ linkedDone: 1, linkedTotal: 1, percent: 100 });

    // Schedule overlap rejected with 409.
    const t1 = await a
      .post('/api/tasks')
      .send({
        title: 'Report alpha',
        task_date: '2027-01-10',
        start_time: '10:00',
        end_time: '11:00',
      });
    const t2 = await a.post('/api/tasks').send({ title: 'Report beta', task_date: '2027-01-10' });
    const overlap = await a.put('/api/tasks/schedule').send({
      updates: [
        { id: t2.body.task.id, task_date: '2027-01-10', start_time: '10:30', end_time: '11:30' },
      ],
    });
    expect(overlap.status).toBe(409);

    // Command bar disambiguates when 2 tasks match.
    const ambig = await a.post('/api/tasks/command').send({ text: 'done report' });
    expect(ambig.status).toBe(200);
    expect(ambig.body.status).toBe('ambiguous');
    expect(ambig.body.matches).toHaveLength(2);

    const resolved = await a.post('/api/tasks/command').send({
      text: 'done report',
      selectedTaskId: t1.body.task.id,
    });
    expect(resolved.status).toBe(200);
    expect(resolved.body.status).toBe('applied');
    expect(resolved.body.task.status).toBe('DONE');
  });
});
