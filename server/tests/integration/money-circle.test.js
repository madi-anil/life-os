import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDaysToDateString, isoWeekBoundsInTz, monthInTz, todayInTz } from '@life-os/shared';
import { createApp } from '../../src/app.js';
import {
  createTestConfig,
  createUser,
  loginAgent,
  resetDatabase,
  setupTestContext,
} from './helpers.js';

describe('Wave 3 Flex Money, recurring bills, Circle, and export integration', () => {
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

  it('computes SQL 3-bucket totals (including 0-spend budgeted categories) and preserves buckets on partial PUT', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'flex_u', name: 'Flex User' });
    const { agent } = await loginAgent(ctx.app, 'flex_u');

    const put1 = await agent.put('/api/budgets').send({
      budgets: [
        { category: 'Bills', monthly_limit: 12000, bucket: 'fixed' },
        { category: 'Travel', monthly_limit: 3000, bucket: 'non_monthly' },
        { category: 'Food', monthly_limit: 6000, bucket: 'flexible' },
      ],
    });
    expect(put1.status).toBe(200);
    // Preserve legacy budgets[] item shape strictly { category, monthly_limit }
    expect(put1.body.budgets).toEqual([
      { category: 'Bills', monthly_limit: 12000 },
      { category: 'Food', monthly_limit: 6000 },
      { category: 'Travel', monthly_limit: 3000 },
    ]);
    expect(put1.body.buckets).toEqual({
      Bills: 'fixed',
      Food: 'flexible',
      Travel: 'non_monthly',
    });

    // Updating Food monthly_limit WITHOUT bucket must preserve Food's existing bucket
    const put2 = await agent.put('/api/budgets').send({
      budgets: [{ category: 'Food', monthly_limit: 7500 }],
    });
    expect(put2.status).toBe(200);
    expect(put2.body.buckets.Food).toBe('flexible');

    // Also update Bills monthly_limit WITHOUT bucket -> still 'fixed'
    const put3 = await agent.put('/api/budgets').send({
      budgets: [{ category: 'Bills', monthly_limit: 15000 }],
    });
    expect(put3.status).toBe(200);
    expect(put3.body.buckets.Bills).toBe('fixed');

    // Add expenses in Food (flexible) and Other (no budget row -> defaults to flexible)
    // Leave Bills (fixed=15000) and Travel (non_monthly=3000) at 0 spend!
    const month = '2026-12';
    await agent.post('/api/expenses').send({
      id: crypto.randomUUID(),
      title: 'Lunch',
      amount: 1200.5,
      category: 'Food',
      spent_on: '2026-12-05',
    });
    await agent.post('/api/expenses').send({
      id: crypto.randomUUID(),
      title: 'Gift',
      amount: 500.25,
      category: 'Other',
      spent_on: '2026-12-06',
    });

    const summary = await agent.get(`/api/expenses/summary?month=${month}`);
    expect(summary.status).toBe(200);
    expect(summary.body.total).toBe(1700.75);
    expect(summary.body.byBucket).toEqual({
      fixed: { spent: 0, budget: 15000, remaining: 15000 },
      non_monthly: { spent: 0, budget: 3000, remaining: 3000 },
      flexible: { spent: 1700.75, budget: 7500, remaining: 5799.25 },
    });
    expect(summary.body.safeToSpend).toBe(5799.25);

    const bucketSum =
      summary.body.byBucket.fixed.spent +
      summary.body.byBucket.non_monthly.spent +
      summary.body.byBucket.flexible.spent;
    expect(bucketSum).toBe(summary.body.total);
  });

  it('invalidates cached expense summary across budget/bucket changes via user budget version', async () => {
    const store = new Map();
    const memoryCache = {
      enabled: true,
      async getJson(key) {
        return store.has(key) ? JSON.parse(store.get(key)) : null;
      },
      async setJson(key, value) {
        store.set(key, JSON.stringify(value));
      },
      async del(...keys) {
        for (const k of keys) store.delete(k);
      },
      async close() {},
    };

    const { app } = createApp({ pool: ctx.pool, config: createTestConfig(), cache: memoryCache });
    await createUser(ctx.pool, ctx.config, { username: 'cache_u', name: 'Cache User' });
    const { agent } = await loginAgent(app, 'cache_u');

    const month = '2026-12';
    await agent.post('/api/expenses').send({
      title: 'Electricity',
      amount: 2000,
      category: 'Bills',
      spent_on: '2026-12-03',
    });

    await agent.put('/api/budgets').send({
      budgets: [{ category: 'Bills', monthly_limit: 5000, bucket: 'flexible' }],
    });
    const sum1 = await agent.get(`/api/expenses/summary?month=${month}`);
    expect(sum1.body.safeToSpend).toBe(3000);
    expect(sum1.body.byBucket.flexible.spent).toBe(2000);

    // Move Bills to 'fixed' and increase limit -> cached summary must NOT be stale
    await agent.put('/api/budgets').send({
      budgets: [{ category: 'Bills', monthly_limit: 8000, bucket: 'fixed' }],
    });
    const sum2 = await agent.get(`/api/expenses/summary?month=${month}`);
    expect(sum2.body.byBucket.fixed).toEqual({ spent: 2000, budget: 8000, remaining: 6000 });
    expect(sum2.body.byBucket.flexible).toEqual({ spent: 0, budget: 0, remaining: 0 });
    expect(sum2.body.safeToSpend).toBe(0);
  });

  it('handles recurring bills, 3-day upcoming window, 1-tap Mark Paid, and cross-user isolation', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'bill_a', name: 'Bill A' });
    await createUser(ctx.pool, ctx.config, { username: 'bill_b', name: 'Bill B' });

    const { agent: a } = await loginAgent(ctx.app, 'bill_a');
    const { agent: b } = await loginAgent(ctx.app, 'bill_b');

    const today = todayInTz(new Date(), 'Asia/Kolkata');
    const tomorrow = addDaysToDateString(today, 1);
    const dueTomorrowDay = Number(tomorrow.split('-')[2]);
    const dueTodayDay = Number(today.split('-')[2]);
    const farDay = Number(addDaysToDateString(today, 10).split('-')[2]);

    const billSoon = await a.post('/api/recurring-bills').send({
      title: 'Fiber Internet',
      amount: 999,
      category: 'Bills',
      due_day: dueTomorrowDay,
    });
    expect(billSoon.status).toBe(201);
    const billSoonId = billSoon.body.bill.id;

    const billFar = await a.post('/api/recurring-bills').send({
      title: 'Gym',
      amount: 1500,
      category: 'Other',
      due_day: farDay,
    });
    expect(billFar.status).toBe(201);

    const list1 = await a.get('/api/recurring-bills');
    expect(list1.status).toBe(200);
    expect(list1.body.bills).toHaveLength(2);
    expect(list1.body.upcoming.map((u) => u.id)).toContain(billSoonId);
    expect(list1.body.upcoming.map((u) => u.id)).not.toContain(billFar.body.bill.id);

    // Cross-user PATCH / DELETE / pay -> 404
    expect((await b.patch(`/api/recurring-bills/${billSoonId}`).send({ amount: 10 })).status).toBe(
      404,
    );
    expect((await b.delete(`/api/recurring-bills/${billSoonId}`)).status).toBe(404);
    expect((await b.post(`/api/recurring-bills/${billSoonId}/pay`).send({})).status).toBe(404);

    // Future spent_on rejected with 400
    expect(
      (await a.post(`/api/recurring-bills/${billSoonId}/pay`).send({ spent_on: tomorrow })).status,
    ).toBe(400);

    // Cross-user expense_id UUID collision -> 404
    const bExpense = await b.post('/api/expenses').send({
      id: crypto.randomUUID(),
      title: 'B Expense',
      amount: 50,
      category: 'Food',
      spent_on: today,
    });
    expect(
      (
        await a
          .post(`/api/recurring-bills/${billSoonId}/pay`)
          .send({ expense_id: bExpense.body.expense.id })
      ).status,
    ).toBe(404);

    // 1-tap Mark Paid with idempotent client expense_id
    const clientExpenseId = crypto.randomUUID();
    const pay1 = await a
      .post(`/api/recurring-bills/${billSoonId}/pay`)
      .send({ expense_id: clientExpenseId });
    expect(pay1.status).toBe(201);
    expect(pay1.body.expense).toMatchObject({
      id: clientExpenseId,
      title: 'Fiber Internet',
      amount: 999,
      category: 'Bills',
      spent_on: today,
    });
    expect(pay1.body.bill.last_paid_on).toBe(today);
    expect(pay1.body.bill.paid_this_cycle).toBe(true);

    // Retry with same expense_id is idempotent (no duplicate expense)
    const pay2 = await a
      .post(`/api/recurring-bills/${billSoonId}/pay`)
      .send({ expense_id: clientExpenseId });
    expect(pay2.status).toBe(201);
    expect(pay2.body.expense.id).toBe(clientExpenseId);

    const month = monthInTz(new Date(), 'Asia/Kolkata');
    const summary = await a.get(`/api/expenses/summary?month=${month}`);
    expect(summary.body.total).toBe(999);

    // Paid bill is no longer in upcoming for this cycle
    const list2 = await a.get('/api/recurring-bills');
    expect(list2.body.upcoming.map((u) => u.id)).not.toContain(billSoonId);

    // Patch & Delete
    const patched = await a
      .patch(`/api/recurring-bills/${billFar.body.bill.id}`)
      .send({ due_day: dueTodayDay, is_active: false });
    expect(patched.status).toBe(200);
    expect(patched.body.bill.is_active).toBe(false);

    expect((await a.delete(`/api/recurring-bills/${billFar.body.bill.id}`)).status).toBe(204);
  });

  it('keeps upcoming reminders visible across month boundaries (Jan 31 -> Feb 2) and honors early Mark Paid', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2027-01-31T06:00:00.000Z')); // 2027-01-31 11:30 IST
      await createUser(ctx.pool, ctx.config, { username: 'bill_cross', name: 'Cross Month' });
      const { agent } = await loginAgent(ctx.app, 'bill_cross');

      const created = await agent.post('/api/recurring-bills').send({
        title: 'Rent Cycle',
        amount: 15000,
        category: 'Bills',
        due_day: 2,
      });
      expect(created.status).toBe(201);
      const billId = created.body.bill.id;

      // Pay January's cycle back on 2027-01-02
      const janPay = await agent
        .post(`/api/recurring-bills/${billId}/pay`)
        .send({ spent_on: '2027-01-02' });
      expect(janPay.status).toBe(201);

      // On 2027-01-31, Feb 2 is 2 days away -> must appear in upcoming with paid_this_cycle=false
      const listJan31 = await agent.get('/api/recurring-bills');
      expect(listJan31.status).toBe(200);
      expect(listJan31.body.upcoming.map((b) => b.id)).toContain(billId);
      expect(listJan31.body.upcoming.find((b) => b.id === billId)).toMatchObject({
        next_due_date: '2027-02-02',
        days_until_due: 2,
        paid_this_cycle: false,
      });

      // Early-pay Feb's cycle on 2027-01-31 -> cleared on 2027-01-31 AND stays cleared on 2027-02-01
      const febEarlyPay = await agent.post(`/api/recurring-bills/${billId}/pay`).send({});
      expect(febEarlyPay.status).toBe(201);
      expect(febEarlyPay.body.bill.paid_this_cycle).toBe(true);

      vi.setSystemTime(new Date('2027-02-01T06:00:00.000Z'));
      const listFeb1 = await agent.get('/api/recurring-bills');
      expect(listFeb1.status).toBe(200);
      expect(listFeb1.body.bills.find((b) => b.id === billId)?.paid_this_cycle).toBe(true);
      expect(listFeb1.body.upcoming.map((b) => b.id)).not.toContain(billId);
    } finally {
      vi.useRealTimers();
    }
  });

  it('enforces Circle privacy (zero leakage of private tables), computes review metrics server-side, and exports Wave 3 tables', async () => {
    const userA = await createUser(ctx.pool, ctx.config, {
      username: 'circle_secret_user_a',
      name: 'Aarav',
    });
    await createUser(ctx.pool, ctx.config, {
      username: 'circle_member_b',
      name: 'Bhavna',
    });

    const { agent: a } = await loginAgent(ctx.app, 'circle_secret_user_a');
    const { agent: b } = await loginAgent(ctx.app, 'circle_member_b');

    const today = todayInTz(new Date(), 'Asia/Kolkata');
    const { weekStart } = isoWeekBoundsInTz(today, 'Asia/Kolkata');

    // Create private data for user A that must NEVER leak through GET /api/circle
    const secretTask = await a.post('/api/tasks').send({
      title: 'SECRET_TASK_ALPHA',
      task_date: weekStart,
    });
    await a.patch(`/api/tasks/${secretTask.body.task.id}/status`).send({ status: 'DONE' });
    await a.post('/api/tasks').send({
      title: 'SECRET_TASK_BETA',
      task_date: weekStart,
    });

    const habit = await a.post('/api/habits').send({ title: 'SECRET_HABIT_RUN' });
    await a.put(`/api/habits/${habit.body.habit.id}/logs/${today}`).send({ status: 'DONE' });

    await a.post('/api/expenses').send({
      title: 'SECRET_EXPENSE_54321',
      amount: 5432.1,
      category: 'Shopping',
      spent_on: today,
    });
    await a.put('/api/budgets').send({
      budgets: [{ category: 'Shopping', monthly_limit: 9876, bucket: 'flexible' }],
    });
    await a.post('/api/recurring-bills').send({
      title: 'SECRET_BILL_RENT',
      amount: 22000,
      category: 'Bills',
      due_day: 1,
    });
    await a.post('/api/icks').send({
      title: 'SECRET_ICK_SCROLLING',
      counter_goal: 'Read book',
    });
    await a.put('/api/vision').send({
      year: 2027,
      anchor_quote: 'SECRET_ANCHOR_QUOTE_XYZ',
      categories: [{ id: 'health', name: 'Health', items: [] }],
    });

    // Review summary is scoped strictly to user A
    const revA = await a.get('/api/circle/review-summary');
    expect(revA.status).toBe(200);
    expect(revA.body).toMatchObject({
      week_start: weekStart,
      tasks_done: 1,
      tasks_total: 2,
      task_completion_pct: 50,
      spending_total: 5432.1,
      already_shared: false,
    });
    expect(revA.body.habit_strength_pct).toBeGreaterThan(0);

    // User B has 0 tasks/expenses -> review summary must NOT include A's numbers
    const revB = await b.get('/api/circle/review-summary');
    expect(revB.status).toBe(200);
    expect(revB.body.tasks_total).toBe(0);
    expect(revB.body.spending_total).toBe(0);

    // Invalid week_start rejected with 400
    expect((await b.get('/api/circle?week_start=not-a-date')).status).toBe(400);
    expect((await b.delete('/api/circle/me?week_start=not-a-date')).status).toBe(400);

    // User A opts in; passing mid-week date normalizes to Monday weekStart
    const midWeek = addDaysToDateString(weekStart, 2);
    const putShare = await a.put('/api/circle/me').send({
      week_start: midWeek,
      win_note: 'Finished half my weekly plan',
      // Attempted spoofed percentages must be ignored by server
      task_completion_pct: 100,
      habit_strength_pct: 100,
    });
    expect(putShare.status).toBe(200);
    expect(putShare.body.share).toMatchObject({
      user_id: userA.id,
      display_name: 'Aarav',
      week_start: weekStart,
      task_completion_pct: 50,
      habit_strength_pct: revA.body.habit_strength_pct,
      win_note: 'Finished half my weekly plan',
    });

    // User B queries GET /api/circle -> sees ONLY weekly_circle_shares + display_name
    const circleRes = await b.get(`/api/circle?week_start=${midWeek}`);
    expect(circleRes.status).toBe(200);
    expect(circleRes.body.week_start).toBe(weekStart);
    expect(circleRes.body.shares).toHaveLength(1);
    expect(Object.keys(circleRes.body.shares[0]).sort()).toEqual([
      'created_at',
      'display_name',
      'habit_strength_pct',
      'id',
      'task_completion_pct',
      'user_id',
      'week_start',
      'win_note',
    ]);

    const raw = JSON.stringify(circleRes.body);
    expect(raw).not.toContain('SECRET_TASK');
    expect(raw).not.toContain('SECRET_HABIT');
    expect(raw).not.toContain('SECRET_EXPENSE');
    expect(raw).not.toContain('5432');
    expect(raw).not.toContain('9876');
    expect(raw).not.toContain('SECRET_BILL');
    expect(raw).not.toContain('SECRET_ICK');
    expect(raw).not.toContain('SECRET_ANCHOR');
    expect(raw).not.toContain('circle_secret_user_a');
    expect(raw).not.toContain('passcode_hash');

    // /api/me/export for A includes budgets.bucket, recurring_bills (with last_paid_on), and weekly_circle_shares
    const exportA = await a.get('/api/me/export');
    expect(exportA.status).toBe(200);
    expect(exportA.body.budgets[0]).toMatchObject({
      category: 'Shopping',
      monthly_limit: '9876.00',
      bucket: 'flexible',
    });
    expect(exportA.body.recurring_bills).toHaveLength(1);
    expect(exportA.body.recurring_bills[0]).toHaveProperty('last_paid_on', null);
    expect(exportA.body.weekly_circle_shares).toHaveLength(1);
    expect(exportA.body.weekly_circle_shares[0].win_note).toBe('Finished half my weekly plan');

    // User B cannot delete A's share (returns 404 for B's empty share)
    expect((await b.delete('/api/circle/me')).status).toBe(404);

    // User A deletes own share -> 204, and subsequent GET /api/circle is empty
    expect((await a.delete(`/api/circle/me?week_start=${midWeek}`)).status).toBe(204);
    expect((await b.get('/api/circle')).body.shares).toEqual([]);
  });
});
