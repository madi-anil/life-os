import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { createCache } from '../../src/services/cache.js';
import { createUser, loginAgent, resetDatabase, setupTestContext } from './helpers.js';

describe('QA security, rate-limit, and schedule regressions', () => {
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

  it('keys apiLimiter by authenticated user.id across shared IP and enforces PASSCODE lockout', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'u_one', name: 'One', passcode: '1111' });
    await createUser(ctx.pool, ctx.config, { username: 'u_two', name: 'Two', passcode: '2222' });

    const limitedConfig = {
      ...ctx.config,
      apiRateLimitMax: 2,
      apiRateLimitWindowMs: 60_000,
    };
    const { app: limitedApp } = createApp({
      pool: ctx.pool,
      config: limitedConfig,
      cache: createCache('', null),
    });

    const { agent: a1 } = await loginAgent(limitedApp, 'u_one', '1111');
    const { agent: a2 } = await loginAgent(limitedApp, 'u_two', '2222');

    expect((await a1.get('/api/icks')).status).toBe(200);
    expect((await a1.get('/api/icks')).status).toBe(200);
    expect((await a1.get('/api/icks')).status).toBe(429);

    // Second user sharing the same IP keeps their own per-user rate limit bucket.
    expect((await a2.get('/api/icks')).status).toBe(200);

    // 5 wrong currentPasscode attempts lock out PASSCODE brute forcing and kill the session.
    const { agent: a2Normal } = await loginAgent(ctx.app, 'u_two', '2222');
    for (let i = 0; i < 4; i += 1) {
      const bad = await a2Normal
        .patch('/api/auth/passcode')
        .send({ currentPasscode: '9999', newPasscode: '3333' });
      expect(bad.status).toBe(400);
    }
    const fifth = await a2Normal
      .patch('/api/auth/passcode')
      .send({ currentPasscode: '9999', newPasscode: '3333' });
    expect(fifth.status).toBe(429);
    expect((await a2Normal.get('/api/auth/me')).status).toBe(401);
  });

  it('prevents concurrent login lockout races and lets admin unlock via PATCH response', async () => {
    const admin = await createUser(ctx.pool, ctx.config, {
      username: 'boss_qa',
      name: 'Boss',
      passcode: '9999',
      role: 'admin',
    });
    const victim = await createUser(ctx.pool, ctx.config, {
      username: 'victim',
      name: 'Victim',
      passcode: '2468',
    });

    const attempts = await Promise.all(
      Array.from({ length: 8 }, () =>
        request(ctx.app).post('/api/auth/login').send({ username: 'victim', passcode: '0000' }),
      ),
    );
    expect(attempts.every((r) => r.status === 401 || r.status === 429)).toBe(true);

    const afterLock = await request(ctx.app)
      .post('/api/auth/login')
      .send({ username: 'victim', passcode: '2468' });
    expect(afterLock.status).toBe(429);

    const { agent: adminAgent } = await loginAgent(ctx.app, admin.username, '9999');
    const unlocked = await adminAgent
      .patch(`/api/admin/members/${victim.id}`)
      .send({ unlock: true });
    expect(unlocked.status).toBe(200);
    expect(unlocked.body.member.is_locked).toBe(false);

    const afterUnlock = await request(ctx.app)
      .post('/api/auth/login')
      .send({ username: 'victim', passcode: '2468' });
    expect(afterUnlock.status).toBe(200);
  });

  it('handles 23:59 boundaries, concurrent PUT /schedule, DONE updates, and target-scoped move overlaps', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'sched_u', name: 'Sched' });
    const { agent } = await loginAgent(ctx.app, 'sched_u');
    const date = '2027-02-15';

    // 23:59 returns clean 400 validation errors instead of DB check constraint failure.
    const latePost = await agent.post('/api/tasks').send({
      title: 'Midnight stretch',
      task_date: date,
      start_time: '23:59',
    });
    expect(latePost.status).toBe(400);
    expect(latePost.body.errors.start_time).toContain('23:59');

    const lateCmdAdd = await agent.post('/api/tasks/command').send({
      text: 'add stretch at 23:59',
      date,
    });
    expect(lateCmdAdd.status).toBe(400);

    // Pre-existing overlapping pair must NOT block moving a third task into an empty slot.
    await agent.post('/api/tasks').send({
      title: 'Overlap A',
      task_date: date,
      start_time: '09:00',
      end_time: '10:00',
    });
    await agent.post('/api/tasks').send({
      title: 'Overlap B',
      task_date: date,
      start_time: '09:30',
      end_time: '10:30',
    });
    await agent.post('/api/tasks').send({
      title: 'Lunch break',
      task_date: date,
      start_time: '12:00',
      end_time: '12:30',
      duration_min: 30,
    });

    const moveFree = await agent.post('/api/tasks/command').send({
      text: 'move Lunch break to 2 PM',
      date,
    });
    expect(moveFree.status).toBe(200);
    expect(moveFree.body.task.start_time).toBe('14:00');

    // Concurrent PUT /api/tasks/schedule into the same slot cannot both commit overlapping open blocks.
    const tA = await agent.post('/api/tasks').send({ title: 'Slot A', task_date: date });
    const tB = await agent.post('/api/tasks').send({ title: 'Slot B', task_date: date });
    const [rA, rB] = await Promise.all([
      agent.put('/api/tasks/schedule').send({
        updates: [{ id: tA.body.task.id, task_date: date, start_time: '16:00', end_time: '17:00' }],
      }),
      agent.put('/api/tasks/schedule').send({
        updates: [{ id: tB.body.task.id, task_date: date, start_time: '16:30', end_time: '17:30' }],
      }),
    ]);
    expect([rA.status, rB.status].sort()).toEqual([200, 409]);

    // Updating a DONE task's metadata via /schedule does not falsely overlap active blocks.
    const doneTask = await agent.post('/api/tasks').send({ title: 'Done item', task_date: date });
    await agent.patch(`/api/tasks/${doneTask.body.task.id}/status`).send({ status: 'DONE' });
    const doneUpdate = await agent.put('/api/tasks/schedule').send({
      updates: [
        {
          id: doneTask.body.task.id,
          task_date: date,
          start_time: '14:00',
          end_time: '14:30',
        },
      ],
    });
    expect(doneUpdate.status).toBe(200);
  });

  it('escapes ILIKE wildcards, enforces extra_data byte cap, and rejects scientific expense strings', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'data_u', name: 'Data' });
    const { agent } = await loginAgent(ctx.app, 'data_u');

    const badScientific = await agent.post('/api/expenses').send({
      title: 'Bad',
      amount: '1e-7',
      category: 'Food',
      spent_on: '2026-12-25',
    });
    expect(badScientific.status).toBe(400);
    expect(badScientific.body.errors.amount).toBeTruthy();

    await agent.post('/api/expenses').send({
      title: '100% pure coffee',
      amount: 120,
      category: 'Food',
      spent_on: '2026-12-25',
    });
    await agent.post('/api/expenses').send({
      title: 'Train ticket',
      amount: 200,
      category: 'Travel',
      spent_on: '2026-12-25',
    });

    const pctSearch = await agent.get('/api/expenses?month=2026-12&q=%25');
    expect(pctSearch.status).toBe(200);
    expect(pctSearch.body.expenses).toHaveLength(1);
    expect(pctSearch.body.expenses[0].title).toBe('100% pure coffee');

    const oversizedLog = await agent.put('/api/logs/2026-12-25').send({
      extra_data: { blob: 'x'.repeat(5000) },
    });
    expect(oversizedLog.status).toBe(400);
  });
});
