import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addDaysToDateString, todayInTz } from '@life-os/shared';
import { createUser, loginAgent, resetDatabase, setupTestContext } from './helpers.js';

describe('expenses, budgets, logs, and export integration', () => {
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

  it('rejects negative amount and future date with 400 field errors', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'exp_val', name: 'Val' });
    const { agent } = await loginAgent(ctx.app, 'exp_val');
    const today = todayInTz(new Date(), 'Asia/Kolkata');
    const tomorrow = addDaysToDateString(today, 1);

    const neg = await agent.post('/api/expenses').send({
      title: 'Refund?',
      amount: -10,
      category: 'Food',
      spent_on: today,
    });
    expect(neg.status).toBe(400);
    expect(neg.body.errors.amount).toBe('Must be greater than 0');

    const tooManyDecimals = await agent.post('/api/expenses').send({
      title: 'Precise',
      amount: 10.123,
      category: 'Food',
      spent_on: today,
    });
    expect(tooManyDecimals.status).toBe(400);
    expect(tooManyDecimals.body.errors.amount).toBeTruthy();

    const future = await agent.post('/api/expenses').send({
      title: 'Future coffee',
      amount: 100,
      category: 'Food',
      spent_on: tomorrow,
    });
    expect(future.status).toBe(400);
    expect(future.body.errors.spent_on).toBeTruthy();
  });

  it('aggregates across all pages in SQL with exact decimals and removes deleted categories', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'money_a', name: 'A' });
    await createUser(ctx.pool, ctx.config, { username: 'money_b', name: 'B' });

    const { agent: a } = await loginAgent(ctx.app, 'money_a');
    const { agent: b } = await loginAgent(ctx.app, 'money_b');

    const month = '2026-12';
    // 25 rows across 2 pages (20 per page) using amounts that break naive JS floats.
    for (let i = 0; i < 24; i += 1) {
      const res = await a.post('/api/expenses').send({
        id: crypto.randomUUID(),
        title: `Travel ${i}`,
        amount: i < 10 ? 0.1 : 100.0,
        category: 'Travel',
        spent_on: '2026-12-10',
      });
      expect(res.status).toBe(201);
    }

    const foodRes = await a.post('/api/expenses').send({
      id: crypto.randomUUID(),
      title: 'Dosa',
      amount: 1800,
      category: 'Food',
      spent_on: '2026-12-11',
    });
    expect(foodRes.status).toBe(201);
    const foodId = foodRes.body.expense.id;

    // 10*0.10 + 14*100.00 + 1800.00 = 3201.00 (no floating-point drift!)
    const summary1 = await a.get(`/api/expenses/summary?month=${month}`);
    expect(summary1.status).toBe(200);
    expect(summary1.body.total).toBe(3201);
    expect(summary1.body.byCategory[0]).toEqual({ category: 'Food', total: 1800, count: 1 });
    expect(summary1.body.byCategory[1]).toEqual({ category: 'Travel', total: 1401, count: 24 });

    // Cursor pagination fetches all 25 rows across 2 pages.
    const page1 = await a.get(`/api/expenses?month=${month}`);
    expect(page1.body.expenses).toHaveLength(20);
    expect(page1.body.nextCursor).toBeTruthy();
    const page2 = await a.get(`/api/expenses?month=${month}&cursor=${page1.body.nextCursor}`);
    expect(page2.body.expenses).toHaveLength(5);
    expect(page2.body.nextCursor).toBeNull();

    // Member B cannot delete A's expense or read A's rows.
    expect((await b.delete(`/api/expenses/${foodId}`)).status).toBe(404);
    expect((await b.get(`/api/expenses/summary?month=${month}`)).body.total).toBe(0);

    // Deleting the last Food row removes Food from the summary cleanly.
    expect((await a.delete(`/api/expenses/${foodId}`)).status).toBe(204);
    const summary2 = await a.get(`/api/expenses/summary?month=${month}`);
    expect(summary2.body.total).toBe(1401);
    expect(summary2.body.byCategory.some((c) => c.category === 'Food')).toBe(false);
  });

  it('handles budgets, daily logs atomic deltas, and sanitized /me/export', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'habit_u', name: 'Habit' });
    const { agent } = await loginAgent(ctx.app, 'habit_u');
    const today = todayInTz(new Date(), 'Asia/Kolkata');

    const bPut = await agent.put('/api/budgets').send({
      budgets: [{ category: 'Food', monthly_limit: 5000 }],
    });
    expect(bPut.status).toBe(200);
    expect(bPut.body.budgets).toEqual([{ category: 'Food', monthly_limit: 5000 }]);

    await agent.put(`/api/logs/${today}`).send({ water_delta: 2, mood_pixel: 'great' });
    const logRes = await agent.put(`/api/logs/${today}`).send({ water_delta: 1, focus_delta: 25 });
    expect(logRes.status).toBe(200);
    expect(logRes.body.log).toMatchObject({
      log_date: today,
      water_count: 3,
      mood_pixel: 'great',
      focus_minutes: 25,
    });

    const exportRes = await agent.get('/api/me/export');
    expect(exportRes.status).toBe(200);
    expect(JSON.stringify(exportRes.body)).not.toContain('passcode_hash');
    expect(exportRes.body.budgets).toHaveLength(1);
    expect(exportRes.body.daily_logs).toHaveLength(1);
  });
});
