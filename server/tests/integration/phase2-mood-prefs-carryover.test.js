import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createUser, loginAgent, resetDatabase, setupTestContext } from './helpers.js';

describe('Phase 2 Mood Pixels, User Preferences, Bath Log & Carry-Over integration', () => {
  let ctx;

  beforeAll(async () => {
    ctx = await setupTestContext();
  });

  afterAll(async () => {
    await ctx?.pool.end();
  });

  beforeEach(async () => {
    vi.useRealTimers();
    await resetDatabase(ctx.pool, ctx.config);
  });

  it('supports peak_great mood pixel and bath_done log updates + sanitized export', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'mood_u', name: 'Mood User' });
    const { agent } = await loginAgent(ctx.app, 'mood_u');

    const putRes = await agent.put('/api/logs/2026-12-20').send({
      mood_pixel: 'peak_great',
      bath_done: true,
      water_delta: 2,
    });
    expect(putRes.status).toBe(200);
    expect(putRes.body.log).toMatchObject({
      log_date: '2026-12-20',
      mood_pixel: 'peak_great',
      bath_done: true,
      water_count: 2,
    });

    const badMood = await agent.put('/api/logs/2026-12-20').send({ mood_pixel: 'ecstatic' });
    expect(badMood.status).toBe(400);

    const exportRes = await agent.get('/api/me/export');
    expect(exportRes.status).toBe(200);
    expect(exportRes.body.daily_logs[0]).toMatchObject({
      mood_pixel: 'peak_great',
      bath_done: true,
    });
    expect(exportRes.body.profile.preferences).toEqual({
      waterReminder: {
        enabled: false,
        targetGlasses: 8,
        startTime: '09:00',
        endTime: '21:00',
        intervalMin: 90,
      },
      bathReminder: { enabled: false, time: '08:00' },
    });
  });

  it('persists per-user Extra Add-on preferences across sessions and rejects invalid time ranges', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'pref_a', name: 'Pref A' });
    await createUser(ctx.pool, ctx.config, { username: 'pref_b', name: 'Pref B' });
    const { agent: a } = await loginAgent(ctx.app, 'pref_a');
    const { agent: b } = await loginAgent(ctx.app, 'pref_b');

    const meInitial = await a.get('/api/auth/me');
    expect(meInitial.status).toBe(200);
    expect(meInitial.body.user.preferences.waterReminder.enabled).toBe(false);
    expect(meInitial.body.user.preferences.bathReminder.enabled).toBe(false);

    const patch1 = await a.patch('/api/me/preferences').send({
      waterReminder: {
        enabled: true,
        targetGlasses: 10,
        startTime: '08:00',
        endTime: '22:00',
        intervalMin: 60,
      },
    });
    expect(patch1.status).toBe(200);
    expect(patch1.body.preferences).toEqual({
      waterReminder: {
        enabled: true,
        targetGlasses: 10,
        startTime: '08:00',
        endTime: '22:00',
        intervalMin: 60,
      },
      bathReminder: { enabled: false, time: '08:00' },
    });

    // Partial update to bathReminder keeps waterReminder settings intact
    const patch2 = await a.patch('/api/me/preferences').send({
      bathReminder: { enabled: true, time: '07:30' },
    });
    expect(patch2.status).toBe(200);
    expect(patch2.body.preferences.waterReminder.targetGlasses).toBe(10);
    expect(patch2.body.preferences.bathReminder).toEqual({ enabled: true, time: '07:30' });

    // Partial endTime earlier than saved startTime (08:00) -> 400
    const badRange = await a.patch('/api/me/preferences').send({
      waterReminder: { endTime: '07:00' },
    });
    expect(badRange.status).toBe(400);

    // User B stays isolated with defaults
    const meB = await b.get('/api/auth/me');
    expect(meB.body.user.preferences.waterReminder.enabled).toBe(false);
    expect(meB.body.user.preferences.bathReminder.enabled).toBe(false);
  });

  it('returns yesterday IST tasks, unlogged habits, and unpledged icks strictly per user', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      // Seed at 2027-03-10 10:00 IST (04:30 UTC)
      vi.setSystemTime(new Date('2027-03-10T04:30:00.000Z'));

      await createUser(ctx.pool, ctx.config, { username: 'carry_a', name: 'Carry A' });
      await createUser(ctx.pool, ctx.config, { username: 'carry_b', name: 'Carry B' });
      const { agent: a } = await loginAgent(ctx.app, 'carry_a');
      const { agent: b } = await loginAgent(ctx.app, 'carry_b');

      // Yesterday (2027-03-10): 1 open task, 1 done task, 1 unlogged habit, 1 logged habit, 1 unpledged ick, 1 pledged ick
      await a.post('/api/tasks').send({ title: 'Yesterday open', task_date: '2027-03-10' });
      const doneY = await a.post('/api/tasks').send({
        title: 'Yesterday done',
        task_date: '2027-03-10',
      });
      await a.patch(`/api/tasks/${doneY.body.task.id}/status`).send({ status: 'DONE' });

      await a.post('/api/habits').send({ title: 'Missed yesterday habit' });
      const loggedH = await a.post('/api/habits').send({ title: 'Logged yesterday habit' });
      await a.put(`/api/habits/${loggedH.body.habit.id}/logs/2027-03-10`).send({ status: 'DONE' });

      await a.post('/api/icks').send({
        title: 'Late scrolling',
        counter_goal: 'Phone outside bedroom',
      });
      const pledgedIck = await a.post('/api/icks').send({
        title: 'Sugary soda',
        counter_goal: 'Sparkling water',
      });
      await a
        .post(`/api/icks/${pledgedIck.body.ick.id}/events`)
        .send({ event_type: 'PLEDGE', event_date: '2027-03-10' });

      // User B items must never leak to A
      await b.post('/api/tasks').send({ title: 'B secret yesterday', task_date: '2027-03-10' });

      // Move clock to next day 2027-03-11 00:05 IST (2027-03-10T18:35:00Z)
      vi.setSystemTime(new Date('2027-03-10T18:35:00.000Z'));

      // Items created TODAY (2027-03-11) must NOT appear as yesterday's carry-over
      await a.post('/api/tasks').send({ title: 'Today fresh task', task_date: '2027-03-11' });
      await a.post('/api/habits').send({ title: 'Today fresh habit' });
      await a.post('/api/icks').send({
        title: 'Today fresh ick',
        counter_goal: 'Stay calm',
      });

      const carryA = await a.get('/api/me/carry-over');
      expect(carryA.status).toBe(200);
      expect(carryA.body.today).toBe('2027-03-11');
      expect(carryA.body.yesterday).toBe('2027-03-10');
      expect(carryA.body.tasks.map((t) => t.title)).toEqual(['Yesterday open']);
      expect(carryA.body.habits.map((h) => h.title)).toEqual(['Missed yesterday habit']);
      expect(carryA.body.icks.map((i) => i.title)).toEqual(['Late scrolling']);
      expect(carryA.body.total_count).toBe(3);

      const raw = JSON.stringify(carryA.body);
      expect(raw).not.toContain('B secret');
      expect(raw).not.toContain('Today fresh');

      // Replan endpoint stays intact for earlier tasks
      const replan = await a.get('/api/tasks?before=2027-03-11&openOnly=true');
      expect(replan.status).toBe(200);
      expect(replan.body.tasks.map((t) => t.title)).toEqual(['Yesterday open']);
    } finally {
      vi.useRealTimers();
    }
  });
});
