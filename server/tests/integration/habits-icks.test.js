import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addDaysToDateString, isoWeekBoundsInTz, todayInTz } from '@life-os/shared';
import { createUser, loginAgent, resetDatabase, setupTestContext } from './helpers.js';

describe('Wave 2 habits and upgraded icks integration', () => {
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

  it('supports habit CRUD, validates goal_id ownership (404), and isolates habits across users', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'hab_a', name: 'Habit A' });
    await createUser(ctx.pool, ctx.config, { username: 'hab_b', name: 'Habit B' });

    const { agent: a } = await loginAgent(ctx.app, 'hab_a');
    const { agent: b } = await loginAgent(ctx.app, 'hab_b');

    const goalA = (await a.post('/api/goals').send({ title: 'Health', color_token: 'leaf' })).body
      .goal.id;
    const goalB = (await b.post('/api/goals').send({ title: 'B Goal', color_token: 'sky' })).body
      .goal.id;

    // Cross-user goal_id rejected with 404
    expect((await a.post('/api/habits').send({ title: 'Run', goal_id: goalB })).status).toBe(404);

    const created = await a
      .post('/api/habits')
      .send({ title: 'Morning Run', target_per_week: 4, goal_id: goalA });
    expect(created.status).toBe(201);
    const habitId = created.body.habit.id;
    expect(created.body.habit).toMatchObject({
      title: 'Morning Run',
      target_per_week: 4,
      goal_id: goalA,
      strength_pct: 0,
      today_status: null,
      week_done_count: 0,
      week_freeze_used: false,
    });

    // Cross-user PATCH / DELETE / PUT log -> 404
    expect((await b.patch(`/api/habits/${habitId}`).send({ title: 'Steal' })).status).toBe(404);
    expect((await b.delete(`/api/habits/${habitId}`)).status).toBe(404);
    const today = todayInTz(new Date(), 'Asia/Kolkata');
    expect(
      (await b.put(`/api/habits/${habitId}/logs/${today}`).send({ status: 'DONE' })).status,
    ).toBe(404);

    // Owner cannot patch habit to another user's goal_id
    expect((await a.patch(`/api/habits/${habitId}`).send({ goal_id: goalB })).status).toBe(404);

    const updated = await a
      .patch(`/api/habits/${habitId}`)
      .send({ title: 'Evening Run', target_per_week: 5, goal_id: null });
    expect(updated.status).toBe(200);
    expect(updated.body.habit).toMatchObject({
      title: 'Evening Run',
      target_per_week: 5,
      goal_id: null,
    });

    expect((await a.delete(`/api/habits/${habitId}`)).status).toBe(204);
    expect((await a.get('/api/habits')).body.habits).toEqual([]);
  });

  it('enforces 1 FROZEN day per IST ISO week (409 on 2nd freeze) and rejects < 2025-01-01 or future dates', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'freeze_u', name: 'Freeze User' });
    const { agent } = await loginAgent(ctx.app, 'freeze_u');

    const created = await agent.post('/api/habits').send({ title: 'Read 15 pages' });
    expect(created.status).toBe(201);
    const habitId = created.body.habit.id;

    const today = todayInTz(new Date(), 'Asia/Kolkata');
    const tomorrow = addDaysToDateString(today, 1);

    // Reject < 2025-01-01 and future date with 400
    expect(
      (await agent.put(`/api/habits/${habitId}/logs/2024-12-31`).send({ status: 'DONE' })).status,
    ).toBe(400);
    expect(
      (await agent.put(`/api/habits/${habitId}/logs/${tomorrow}`).send({ status: 'DONE' })).status,
    ).toBe(400);

    // Compute a guaranteed past IST ISO week (lastWeekMon..lastWeekSun) and this week's Monday (<= today)
    const thisWeekMon = isoWeekBoundsInTz(today, 'Asia/Kolkata').weekStart;
    const lastWeekMon = addDaysToDateString(thisWeekMon, -7);
    const lastWeekTue = addDaysToDateString(lastWeekMon, 1);
    const lastWeekSun = addDaysToDateString(lastWeekMon, 6);

    // Log DONE on lastWeekMon, FROZEN on lastWeekTue -> strength preserved without penalty
    const doneRes = await agent
      .put(`/api/habits/${habitId}/logs/${lastWeekMon}`)
      .send({ status: 'DONE' });
    expect(doneRes.status).toBe(200);
    expect(doneRes.body.strength_pct).toBeGreaterThan(0);

    const freeze1 = await agent
      .put(`/api/habits/${habitId}/logs/${lastWeekTue}`)
      .send({ status: 'FROZEN' });
    expect(freeze1.status).toBe(200);
    expect(freeze1.body.log.status).toBe('FROZEN');

    // Re-putting FROZEN on the same date succeeds idempotently
    expect(
      (await agent.put(`/api/habits/${habitId}/logs/${lastWeekTue}`).send({ status: 'FROZEN' }))
        .status,
    ).toBe(200);

    // 2nd freeze in the same IST ISO week (lastWeekSun) -> 409 Conflict
    const freeze2 = await agent
      .put(`/api/habits/${habitId}/logs/${lastWeekSun}`)
      .send({ status: 'FROZEN' });
    expect(freeze2.status).toBe(409);

    // Freezing in the NEXT IST ISO week (thisWeekMon) succeeds (200)
    const nextWeekFreeze = await agent
      .put(`/api/habits/${habitId}/logs/${thisWeekMon}`)
      .send({ status: 'FROZEN' });
    expect(nextWeekFreeze.status).toBe(200);
    expect(nextWeekFreeze.body.week_freeze_used).toBe(true);

    // Clearing log with status: null removes it cleanly
    const cleared = await agent
      .put(`/api/habits/${habitId}/logs/${thisWeekMon}`)
      .send({ status: null });
    expect(cleared.status).toBe(200);
    expect(cleared.body.habit_log).toBeNull();
    expect(cleared.body.week_freeze_used).toBe(false);
  });

  it('tracks upgraded icks, idempotent daily pledges, slip trigger tags, SQL savings_2027, and full export', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'ick_u', name: 'Ick User' });
    await createUser(ctx.pool, ctx.config, { username: 'ick_other', name: 'Other User' });

    const { agent } = await loginAgent(ctx.app, 'ick_u');
    const { agent: other } = await loginAgent(ctx.app, 'ick_other');

    const ickRes = await agent.post('/api/icks').send({
      title: 'Late-night delivery',
      counter_goal: 'Eat home-cooked dinner',
      reason_why: 'Better sleep and savings',
      cost_inr: 250.5,
      minutes_saved: 35,
    });
    expect(ickRes.status).toBe(201);
    const ickId = ickRes.body.ick.id;
    expect(ickRes.body.ick).toMatchObject({
      reason_why: 'Better sleep and savings',
      cost_inr: 250.5,
      minutes_saved: 35,
      pledged_today: false,
    });

    const today = todayInTz(new Date(), 'Asia/Kolkata');
    const yesterday = addDaysToDateString(today, -1);
    const twoDaysAgo = addDaysToDateString(today, -2);
    const tomorrow = addDaysToDateString(today, 1);

    // Cross-user isolation on ick events
    expect(
      (await other.post(`/api/icks/${ickId}/events`).send({ event_type: 'PLEDGE' })).status,
    ).toBe(404);
    expect((await other.delete(`/api/icks/${ickId}/events/pledge`)).status).toBe(404);

    // Future event rejected with 400; invalid pledge delete date rejected with 400
    expect(
      (
        await agent
          .post(`/api/icks/${ickId}/events`)
          .send({ event_type: 'PLEDGE', event_date: tomorrow })
      ).status,
    ).toBe(400);
    expect((await agent.delete(`/api/icks/${ickId}/events/pledge?date=bad-date`)).status).toBe(400);

    // Daily PLEDGE idempotency: two POSTs for today both return 201 with defined event
    const p1 = await agent.post(`/api/icks/${ickId}/events`).send({ event_type: 'PLEDGE' });
    const p2 = await agent.post(`/api/icks/${ickId}/events`).send({ event_type: 'PLEDGE' });
    expect(p1.status).toBe(201);
    expect(p2.status).toBe(201);
    expect(p1.body.event.id).toBe(p2.body.event.id);
    expect(p2.body.event.event_type).toBe('PLEDGE');

    // Add pledge on yesterday and twoDaysAgo, then SLIP on yesterday -> 2 clean pledge days (today + twoDaysAgo)
    expect(
      (
        await agent
          .post(`/api/icks/${ickId}/events`)
          .send({ event_type: 'PLEDGE', event_date: yesterday })
      ).status,
    ).toBe(201);
    expect(
      (
        await agent
          .post(`/api/icks/${ickId}/events`)
          .send({ event_type: 'PLEDGE', event_date: twoDaysAgo })
      ).status,
    ).toBe(201);
    const slipRes = await agent.post(`/api/icks/${ickId}/events`).send({
      event_type: 'SLIP',
      event_date: yesterday,
      trigger_tag: 'Late Night',
    });
    expect(slipRes.status).toBe(201);
    expect(slipRes.body.event.trigger_tag).toBe('Late Night');

    const getIcks = await agent.get('/api/icks');
    expect(getIcks.status).toBe(200);
    expect(getIcks.body.icks[0].pledged_today).toBe(true);
    expect(getIcks.body.icks[0].trigger_counts['Late Night']).toBe(1);
    expect(getIcks.body.trigger_counts['Late Night']).toBe(1);
    expect(getIcks.body.savings_2027).toEqual({
      total_inr_saved: 501,
      total_minutes_saved: 70,
      clean_pledge_days: 2,
    });

    // Delete yesterday's pledge, then verify 404 on second delete
    expect((await agent.delete(`/api/icks/${ickId}/events/pledge?date=${yesterday}`)).status).toBe(
      204,
    );
    expect((await agent.delete(`/api/icks/${ickId}/events/pledge?date=${yesterday}`)).status).toBe(
      404,
    );

    // Create a habit & log so /api/me/export covers Wave 2 tables cleanly
    const habRes = await agent.post('/api/habits').send({ title: 'Drink water' });
    await agent.put(`/api/habits/${habRes.body.habit.id}/logs/${today}`).send({ status: 'DONE' });

    const exportRes = await agent.get('/api/me/export');
    expect(exportRes.status).toBe(200);
    expect(exportRes.body.habits).toHaveLength(1);
    expect(exportRes.body.habit_logs).toHaveLength(1);
    expect(exportRes.body.icks[0]).toMatchObject({
      reason_why: 'Better sleep and savings',
      cost_inr: '250.50',
      minutes_saved: 35,
    });
    expect(exportRes.body.ick_events.length).toBeGreaterThanOrEqual(3);
  });
});
