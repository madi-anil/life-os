import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDaysToDateString, isoWeekBoundsInTz, todayInTz } from '@life-os/shared';
import { createUser, loginAgent, resetDatabase, setupTestContext } from './helpers.js';

function previousMonthOf(monthStr) {
  const [y, m] = monthStr.split('-').map(Number);
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, '0')}`;
}

describe('Phase M2 money insights, rollover, filters, and SQL ask integration', () => {
  let ctx;

  beforeAll(async () => {
    ctx = await setupTestContext();
  });

  afterAll(async () => {
    await ctx?.pool.end();
  });

  beforeEach(async () => {
    vi.stubEnv('GEMINI_API_KEY', '');
    await resetDatabase(ctx.pool, ctx.config);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('carries forward unspent rollover budget into current month summary.rolloverCarryIn and pace.effectiveFlexBudget', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'm2_rollover', name: 'M2 Rollover' });
    const { agent } = await loginAgent(ctx.app, 'm2_rollover');

    const today = todayInTz(new Date(), 'Asia/Kolkata');
    const currentMonth = today.slice(0, 7);
    const prevMonth = previousMonthOf(currentMonth);

    const budgetRes = await agent.put('/api/budgets').send({
      budgets: [
        {
          category: 'Food',
          monthly_limit: 5000,
          bucket: 'flexible',
          rollover_enabled: true,
        },
        {
          category: 'Travel',
          monthly_limit: 2000,
          bucket: 'flexible',
          rollover_enabled: false,
        },
        {
          category: 'Shopping',
          monthly_limit: 1000,
          bucket: 'flexible',
          rollover_enabled: true,
        },
      ],
    });
    expect(budgetRes.status).toBe(200);
    expect(budgetRes.body.budgetDetails).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          category: 'Food',
          monthly_limit: 5000,
          rollover_enabled: true,
        }),
        expect.objectContaining({
          category: 'Travel',
          monthly_limit: 2000,
          rollover_enabled: false,
        }),
      ]),
    );

    // Spend 3200 on Food in prior month -> 1800 carries in.
    // Spend 1500 on Shopping (overspent limit 1000) -> clamped at 0 carry-in.
    // Unspent Travel (rollover_enabled: false) -> does not carry in.
    await agent.post('/api/expenses').send({
      title: 'Prior Month Groceries',
      amount: 3200,
      category: 'Food',
      spent_on: `${prevMonth}-10`,
    });
    await agent.post('/api/expenses').send({
      title: 'Prior Month Shopping Overspend',
      amount: 1500,
      category: 'Shopping',
      spent_on: `${prevMonth}-12`,
    });
    // Income in prior month must NOT reduce rollover carry-in
    await agent.post('/api/expenses').send({
      title: 'Prior Month Bonus',
      amount: 5000,
      category: 'Food',
      spent_on: `${prevMonth}-15`,
      entry_type: 'income',
    });

    const summary = await agent.get(`/api/expenses/summary?month=${currentMonth}`);
    expect(summary.status).toBe(200);
    expect(summary.body.rolloverCarryIn).toBe(1800);
    expect(summary.body.pace.rolloverCarryIn).toBe(1800);
    expect(summary.body.pace.effectiveFlexBudget).toBe(9800);
  });

  it('aggregates weekly_cap, byTag, byPaymentMethod, incomeTotal, and netCashflow in SQL NUMERIC(12,2)', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'm2_agg', name: 'M2 Agg' });
    const { agent } = await loginAgent(ctx.app, 'm2_agg');

    const today = todayInTz(new Date(), 'Asia/Kolkata');
    const currentMonth = today.slice(0, 7);

    const budgetRes = await agent.put('/api/budgets').send({
      budgets: [
        { category: 'Food', monthly_limit: 4000, bucket: 'flexible', weekly_cap: 500 },
        { category: 'Travel', monthly_limit: 2000, bucket: 'flexible', weekly_cap: 200 },
      ],
    });
    expect(budgetRes.status).toBe(200);
    expect(budgetRes.body.budgetDetails).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ category: 'Food', weekly_cap: 500 }),
        expect.objectContaining({ category: 'Travel', weekly_cap: 200 }),
      ]),
    );

    // Classic 0.1 + 0.2 decimal test in SQL NUMERIC(12,2) + current-week spending > weeklyCap (700)
    await agent.post('/api/expenses').send({
      title: 'Chai One',
      amount: 0.1,
      category: 'Food',
      spent_on: today,
      payment_method: 'upi',
      tags: ['chai', 'morning'],
    });
    await agent.post('/api/expenses').send({
      title: 'Chai Two',
      amount: 0.2,
      category: 'Food',
      spent_on: today,
      payment_method: 'upi',
      tags: ['chai'],
    });
    await agent.post('/api/expenses').send({
      title: 'Dinner Out',
      amount: 850.55,
      category: 'Food',
      spent_on: today,
      payment_method: 'card',
      tags: ['dinner'],
    });
    await agent.post('/api/expenses').send({
      title: 'Salary Credit',
      amount: 10000.25,
      category: 'Other',
      spent_on: today,
      entry_type: 'income',
      payment_method: 'bank_transfer',
      tags: ['salary'],
    });

    const summary = await agent.get(`/api/expenses/summary?month=${currentMonth}`);
    expect(summary.status).toBe(200);
    expect(summary.body.total).toBe(850.85);
    expect(summary.body.incomeTotal).toBe(10000.25);
    expect(summary.body.netCashflow).toBe(9149.4);
    expect(summary.body.weeklyCap).toBe(700);
    expect(summary.body.weeklySpent).toBe(850.85);
    expect(summary.body.pace.netCashflow).toBe(9149.4);
    expect(summary.body.pace.weeklyLeak).toEqual({
      weeklySpent: 850.85,
      weeklyCap: 700,
      remaining: -150.85,
      over: true,
    });

    // byTag and byPaymentMethod reflect expense entries only (salary income excluded)
    expect(summary.body.byTag).toEqual([
      { tag: 'dinner', total: 850.55, count: 1 },
      { tag: 'chai', total: 0.3, count: 2 },
      { tag: 'morning', total: 0.1, count: 1 },
    ]);
    expect(summary.body.byPaymentMethod).toEqual([
      { payment_method: 'card', total: 850.55, count: 1 },
      { payment_method: 'upi', total: 0.3, count: 2 },
    ]);
  });

  it('filters GET /api/expenses cleanly by tag, payment_method, and entry_type', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'm2_filter', name: 'M2 Filter' });
    const { agent } = await loginAgent(ctx.app, 'm2_filter');

    await agent.post('/api/expenses').send({
      title: 'Swiggy Bowl',
      amount: 320,
      category: 'Food',
      spent_on: '2025-11-05',
      entry_type: 'expense',
      payment_method: 'upi',
      tags: ['lunch', 'work'],
    });
    await agent.post('/api/expenses').send({
      title: 'Flight Ticket',
      amount: 4500,
      category: 'Travel',
      spent_on: '2025-11-06',
      entry_type: 'expense',
      payment_method: 'card',
      tags: ['work'],
    });
    await agent.post('/api/expenses').send({
      title: 'Freelance Payout',
      amount: 12000,
      category: 'Other',
      spent_on: '2025-11-07',
      entry_type: 'income',
      payment_method: 'bank_transfer',
      tags: ['work', 'client'],
    });

    const byTag = await agent.get('/api/expenses?month=2025-11&tag=lunch');
    expect(byTag.status).toBe(200);
    expect(byTag.body.expenses.map((e) => e.title)).toEqual(['Swiggy Bowl']);

    const byPayment = await agent.get('/api/expenses?month=2025-11&payment_method=card');
    expect(byPayment.status).toBe(200);
    expect(byPayment.body.expenses.map((e) => e.title)).toEqual(['Flight Ticket']);

    const byEntryType = await agent.get('/api/expenses?month=2025-11&entry_type=income');
    expect(byEntryType.status).toBe(200);
    expect(byEntryType.body.expenses.map((e) => e.title)).toEqual(['Freelance Payout']);

    const combined = await agent.get(
      '/api/expenses?month=2025-11&tag=%23Work&payment_method=upi&entry_type=expense',
    );
    expect(combined.status).toBe(200);
    expect(combined.body.expenses.map((e) => e.title)).toEqual(['Swiggy Bowl']);
  });

  it('enforces auth and deterministic user-scoped SQL answers on POST /api/expenses/ask', async () => {
    const unauth = await request(ctx.app)
      .post('/api/expenses/ask')
      .send({ question: 'What is my top category?' });
    expect(unauth.status).toBe(401);

    await createUser(ctx.pool, ctx.config, { username: 'm2_ask_a', name: 'Ask A' });
    await createUser(ctx.pool, ctx.config, { username: 'm2_ask_b', name: 'Ask B' });
    const { agent: a } = await loginAgent(ctx.app, 'm2_ask_a');
    const { agent: b } = await loginAgent(ctx.app, 'm2_ask_b');

    const today = todayInTz(new Date(), 'Asia/Kolkata');
    const { weekStart } = isoWeekBoundsInTz(today, 'Asia/Kolkata');
    const lastWeekDate = addDaysToDateString(weekStart, -3);

    // User A fixed-month fixtures (2025-10 & 2025-11)
    await a.post('/api/expenses').send({
      title: 'October Groceries',
      amount: 1000,
      category: 'Food',
      spent_on: '2025-10-12',
    });
    await a.post('/api/expenses').send({
      title: 'November Coffee',
      amount: 450,
      category: 'Food',
      spent_on: '2025-11-10',
      tags: ['coffee'],
    });
    await a.post('/api/expenses').send({
      title: 'November Train',
      amount: 1200,
      category: 'Travel',
      spent_on: '2025-11-15',
      payment_method: 'card',
    });
    await a.post('/api/expenses').send({
      title: 'November Salary',
      amount: 25000,
      category: 'Other',
      spent_on: '2025-11-01',
      entry_type: 'income',
      payment_method: 'bank_transfer',
    });

    // User A last-week fixture
    await a.post('/api/expenses').send({
      title: 'Last Week Lunch',
      amount: 640,
      category: 'Food',
      spent_on: lastWeekDate,
      tags: ['coffee'],
    });

    // User B fixtures that MUST NEVER leak to User A
    await b.post('/api/expenses').send({
      title: 'Secret Luxury Yacht',
      amount: 99999,
      category: 'Shopping',
      spent_on: '2025-11-11',
      tags: ['coffee', 'secret'],
    });
    await b.post('/api/expenses').send({
      title: 'Secret Private Jet',
      amount: 88888,
      category: 'Shopping',
      spent_on: lastWeekDate,
    });

    const askTag = await a.post('/api/expenses/ask').send({
      question: 'How much did I spend on #coffee?',
      month: '2025-11',
    });
    expect(askTag.status).toBe(200);
    expect(askTag.body).toMatchObject({
      mode: 'sql',
      intent: 'tag',
      metrics: expect.objectContaining({
        tag: 'coffee',
        tagSpent: 450,
        tagCount: 1,
      }),
    });
    expect(askTag.body.answer).toContain('450');
    expect(askTag.body.answer).toContain('#coffee');
    expect(JSON.stringify(askTag.body)).not.toContain('Secret Luxury Yacht');
    expect(JSON.stringify(askTag.body)).not.toContain('99999');

    const askTop = await a.post('/api/expenses/ask').send({
      question: 'What was my top category?',
      month: '2025-11',
    });
    expect(askTop.status).toBe(200);
    expect(askTop.body).toMatchObject({
      mode: 'sql',
      intent: 'top_category',
      metrics: expect.objectContaining({
        topCategory: { category: 'Travel', total: 1200, count: 1 },
      }),
    });
    expect(askTop.body.answer).toContain('Travel');
    expect(JSON.stringify(askTop.body)).not.toContain('Shopping');

    const askLastWeek = await a.post('/api/expenses/ask').send({
      question: 'How much did I spend last week?',
    });
    expect(askLastWeek.status).toBe(200);
    expect(askLastWeek.body).toMatchObject({
      mode: 'sql',
      intent: 'last_week',
      metrics: expect.objectContaining({
        periodSpent: 640,
        periodCount: 1,
        periodTopCategories: [{ category: 'Food', total: 640, count: 1 }],
      }),
    });
    expect(askLastWeek.body.answer).toContain('640');
    expect(JSON.stringify(askLastWeek.body)).not.toContain('Secret Private Jet');
    expect(JSON.stringify(askLastWeek.body)).not.toContain('88888');

    const askCompare = await a.post('/api/expenses/ask').send({
      question: 'Compare with last month',
      month: '2025-11',
    });
    expect(askCompare.status).toBe(200);
    expect(askCompare.body).toMatchObject({
      mode: 'sql',
      intent: 'compare',
      metrics: expect.objectContaining({
        previousMonth: '2025-10',
        previousSpent: 1000,
        spendingDelta: 650,
        spendingDeltaPct: 65,
      }),
    });
    expect(askCompare.body.answer).toContain('2025-11');
    expect(askCompare.body.answer).toContain('2025-10');

    const askCashflow = await a.post('/api/expenses/ask').send({
      question: 'What is my net cashflow?',
      month: '2025-11',
    });
    expect(askCashflow.status).toBe(200);
    expect(askCashflow.body).toMatchObject({
      mode: 'sql',
      intent: 'cashflow',
      metrics: expect.objectContaining({
        total: 1650,
        incomeTotal: 25000,
        netCashflow: 23350,
      }),
    });
    expect(askCashflow.body.answer).toContain('23,350');
  });
});
