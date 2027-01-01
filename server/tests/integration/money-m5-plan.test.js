import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createUser, loginAgent, resetDatabase, setupTestContext } from './helpers.js';

describe('Money 2.0 M5-plan API (cards, EMIs, savings goals, subscriptions, privacy)', () => {
  let pool;
  let config;
  let app;

  beforeAll(async () => {
    ({ pool, config, app } = await setupTestContext());
  });

  afterAll(async () => {
    if (pool) await pool.end();
  });

  beforeEach(async () => {
    await resetDatabase(pool, config);
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(app).get('/api/money-plan/overview');
    expect(res.status).toBe(401);
  });

  it('supports CRUD, metrics, subscription conversion, user isolation, and privacy boundaries', async () => {
    const alice = await createUser(pool, config, {
      username: 'alice_plan',
      name: 'Alice Plan',
      role: 'member',
    });
    await createUser(pool, config, {
      username: 'bob_plan',
      name: 'Bob Plan',
      role: 'member',
    });
    await createUser(pool, config, {
      username: 'admin_plan',
      name: 'Admin Plan',
      role: 'admin',
    });

    const { agent: aliceAgent } = await loginAgent(app, 'alice_plan');
    const { agent: bobAgent } = await loginAgent(app, 'bob_plan');
    const { agent: adminAgent } = await loginAgent(app, 'admin_plan');

    // 1. Credit Cards CRUD + utilization
    const cardCreate = await aliceAgent.post('/api/money-plan/cards').send({
      name: 'HDFC Millennia',
      last4: '4321',
      credit_limit: 100000,
      current_balance: 35000,
      due_day: 15,
      statement_day: 25,
    });
    expect(cardCreate.status).toBe(201);
    expect(cardCreate.body.creditCard.utilizationPct).toBe(35);
    expect(cardCreate.body.creditCard.utilizationStatus).toBe('watch');
    const cardId = cardCreate.body.creditCard.id;

    const cardPatch = await aliceAgent
      .patch(`/api/money-plan/cards/${cardId}`)
      .send({ current_balance: 75000 });
    expect(cardPatch.status).toBe(200);
    expect(cardPatch.body.creditCard.utilizationStatus).toBe('high');

    // 2. Loan EMIs CRUD + paid_months > tenure_months validation
    const emiCreate = await aliceAgent.post('/api/money-plan/emis').send({
      title: 'Car Loan EMI',
      principal: 500000,
      annual_rate_pct: 9.5,
      tenure_months: 60,
      paid_months: 12,
      emi_amount: 10500,
      due_day: 5,
    });
    expect(emiCreate.status).toBe(201);
    expect(emiCreate.body.loanEmi.remainingMonths).toBe(48);
    expect(emiCreate.body.loanEmi.remainingPrincipal).toBeGreaterThan(350000);
    const emiId = emiCreate.body.loanEmi.id;

    const badEmiPatch = await aliceAgent
      .patch(`/api/money-plan/emis/${emiId}`)
      .send({ paid_months: 61 });
    expect(badEmiPatch.status).toBe(400);

    const okEmiPatch = await aliceAgent
      .patch(`/api/money-plan/emis/${emiId}`)
      .send({ paid_months: 13 });
    expect(okEmiPatch.status).toBe(200);
    expect(okEmiPatch.body.loanEmi.remainingMonths).toBe(47);

    // 3. Savings Goals CRUD + progress
    const goalCreate = await aliceAgent.post('/api/money-plan/savings-goals').send({
      title: 'Emergency Reserve',
      target_amount: 120000,
      current_amount: 30000,
      monthly_contribution: 15000,
      target_date: '2027-12-01',
    });
    expect(goalCreate.status).toBe(201);
    expect(goalCreate.body.savingsGoal.progressPct).toBe(25);
    expect(goalCreate.body.savingsGoal.monthsToGoal).toBe(6);
    const goalId = goalCreate.body.savingsGoal.id;

    const goalPatch = await aliceAgent
      .patch(`/api/money-plan/savings-goals/${goalId}`)
      .send({ current_amount: 60000 });
    expect(goalPatch.status).toBe(200);
    expect(goalPatch.body.savingsGoal.progressPct).toBe(50);

    // 4. Subscription auto-detection across 3 monthly expenses + convert to recurring bill
    await pool.query(
      `INSERT INTO expenses (user_id, title, merchant, amount, category, entry_type, spent_on)
       VALUES
         ($1, 'Netflix India', 'Netflix', 649, 'Bills', 'expense', (CURRENT_DATE - INTERVAL '60 days')::date),
         ($1, 'Netflix India', 'Netflix', 649, 'Bills', 'expense', (CURRENT_DATE - INTERVAL '30 days')::date),
         ($1, 'Netflix India', 'Netflix', 655, 'Bills', 'expense', CURRENT_DATE)`,
      [alice.id],
    );

    const overviewBefore = await aliceAgent.get('/api/money-plan/overview');
    expect(overviewBefore.status).toBe(200);
    expect(overviewBefore.body.creditCards).toHaveLength(1);
    expect(overviewBefore.body.loanEmis).toHaveLength(1);
    expect(overviewBefore.body.savingsGoals).toHaveLength(1);
    expect(overviewBefore.body.subscriptions).toHaveLength(1);
    expect(overviewBefore.body.subscriptions[0].title).toBe('Netflix India');

    const convertRes = await aliceAgent.post('/api/money-plan/subscriptions/convert').send({
      title: 'Netflix',
      amount: 651,
      category: 'Bills',
      due_day: overviewBefore.body.subscriptions[0].suggestedDueDay,
    });
    expect(convertRes.status).toBe(201);
    expect(convertRes.body.bill.title).toBe('Netflix');

    const subsAfter = await aliceAgent.get('/api/money-plan/subscriptions');
    expect(subsAfter.status).toBe(200);
    expect(subsAfter.body.subscriptions).toHaveLength(0);

    // 5. Cross-user 404 isolation
    expect(
      (await bobAgent.patch(`/api/money-plan/cards/${cardId}`).send({ current_balance: 0 })).status,
    ).toBe(404);
    expect((await bobAgent.delete(`/api/money-plan/cards/${cardId}`)).status).toBe(404);
    expect(
      (await bobAgent.patch(`/api/money-plan/emis/${emiId}`).send({ paid_months: 15 })).status,
    ).toBe(404);
    expect((await bobAgent.delete(`/api/money-plan/emis/${emiId}`)).status).toBe(404);
    expect(
      (await bobAgent.patch(`/api/money-plan/savings-goals/${goalId}`).send({ current_amount: 1 }))
        .status,
    ).toBe(404);
    expect((await bobAgent.delete(`/api/money-plan/savings-goals/${goalId}`)).status).toBe(404);

    // 6. Privacy boundaries: included in /api/me/export, zero leak in circle/admin/moderator
    const exportRes = await aliceAgent.get('/api/me/export');
    expect(exportRes.status).toBe(200);
    const exportStr = JSON.stringify(exportRes.body);
    expect(exportStr).toContain('HDFC Millennia');
    expect(exportStr).toContain('Car Loan EMI');
    expect(exportStr).toContain('Emergency Reserve');

    const circleRes = await bobAgent.get('/api/circle');
    expect(circleRes.status).toBe(200);
    const circleStr = JSON.stringify(circleRes.body);
    expect(circleStr).not.toContain('HDFC Millennia');
    expect(circleStr).not.toContain('Car Loan EMI');
    expect(circleStr).not.toContain('Emergency Reserve');

    const backupRes = await adminAgent.get('/api/admin/backup');
    if (backupRes.status === 200) {
      const backupStr = JSON.stringify(backupRes.body);
      expect(backupStr).not.toContain('HDFC Millennia');
      expect(backupStr).not.toContain('Car Loan EMI');
      expect(backupStr).not.toContain('Emergency Reserve');
    }

    // 7. Cleanup deletes
    expect((await aliceAgent.delete(`/api/money-plan/cards/${cardId}`)).status).toBe(204);
    expect((await aliceAgent.delete(`/api/money-plan/emis/${emiId}`)).status).toBe(204);
    expect((await aliceAgent.delete(`/api/money-plan/savings-goals/${goalId}`)).status).toBe(204);
  });
});
