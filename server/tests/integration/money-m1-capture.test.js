import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { computeUtrDedupeKey } from '@life-os/shared';
import { createUser, loginAgent, resetDatabase, setupTestContext } from './helpers.js';

const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

describe('Phase M1 money capture integration', () => {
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

  it('persists M1 fields on POST /api/expenses and returns them on GET /api/expenses', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'm1_fields', name: 'M1 Fields' });
    const { agent } = await loginAgent(ctx.app, 'm1_fields');

    const dedupeExpense = computeUtrDedupeKey('412345678901');
    const dedupeIncome = computeUtrDedupeKey('998877665544');

    const expenseRes = await agent.post('/api/expenses').send({
      id: crypto.randomUUID(),
      title: 'Swiggy Dinner',
      amount: 480,
      category: 'Food',
      spent_on: '2026-12-10',
      entry_type: 'expense',
      merchant: 'Swiggy',
      payment_method: 'upi',
      tags: ['#Dinner', 'LateNight', 'dinner'],
      source: 'sms',
      dedupe_hash: dedupeExpense,
    });
    expect(expenseRes.status).toBe(201);
    expect(expenseRes.body.expense).toMatchObject({
      title: 'Swiggy Dinner',
      amount: 480,
      category: 'Food',
      spent_on: '2026-12-10',
      entry_type: 'expense',
      merchant: 'Swiggy',
      payment_method: 'upi',
      tags: ['dinner', 'latenight'],
      source: 'sms',
      dedupe_hash: dedupeExpense,
    });

    const incomeRes = await agent.post('/api/expenses').send({
      id: crypto.randomUUID(),
      title: 'Monthly Salary',
      amount: 55000,
      category: 'Other',
      spent_on: '2026-12-01',
      entry_type: 'income',
      merchant: 'Acme Corp',
      payment_method: 'bank_transfer',
      tags: ['salary'],
      source: 'manual',
      dedupe_hash: dedupeIncome,
    });
    expect(incomeRes.status).toBe(201);
    expect(incomeRes.body.expense).toMatchObject({
      title: 'Monthly Salary',
      amount: 55000,
      category: 'Other',
      spent_on: '2026-12-01',
      entry_type: 'income',
      merchant: 'Acme Corp',
      payment_method: 'bank_transfer',
      tags: ['salary'],
      source: 'manual',
      dedupe_hash: dedupeIncome,
    });

    const listRes = await agent.get('/api/expenses?month=2026-12');
    expect(listRes.status).toBe(200);
    expect(listRes.body.expenses).toHaveLength(2);
    expect(listRes.body.expenses[0]).toMatchObject({
      entry_type: 'expense',
      merchant: 'Swiggy',
      payment_method: 'upi',
      tags: ['dinner', 'latenight'],
      source: 'sms',
      dedupe_hash: dedupeExpense,
    });
    expect(listRes.body.expenses[1]).toMatchObject({
      entry_type: 'income',
      merchant: 'Acme Corp',
      payment_method: 'bank_transfer',
      tags: ['salary'],
      source: 'manual',
      dedupe_hash: dedupeIncome,
    });

    // Search query also matches merchant
    const merchantSearch = await agent.get('/api/expenses?month=2026-12&q=Acme');
    expect(merchantSearch.status).toBe(200);
    expect(merchantSearch.body.expenses).toHaveLength(1);
    expect(merchantSearch.body.expenses[0].id).toBe(incomeRes.body.expense.id);
  });

  it('rejects duplicate dedupe_hash for same user with 409 while allowing same dedupe_hash for another user', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'm1_dup_a', name: 'Dup A' });
    await createUser(ctx.pool, ctx.config, { username: 'm1_dup_b', name: 'Dup B' });

    const { agent: a } = await loginAgent(ctx.app, 'm1_dup_a');
    const { agent: b } = await loginAgent(ctx.app, 'm1_dup_b');

    const sharedHash = computeUtrDedupeKey('412345678901');

    const firstA = await a.post('/api/expenses').send({
      title: 'Swiggy',
      amount: 480,
      category: 'Food',
      spent_on: '2026-12-10',
      merchant: 'Swiggy',
      payment_method: 'upi',
      source: 'sms',
      dedupe_hash: sharedHash,
    });
    expect(firstA.status).toBe(201);

    const dupA = await a.post('/api/expenses').send({
      title: 'Swiggy duplicate',
      amount: 480,
      category: 'Food',
      spent_on: '2026-12-10',
      merchant: 'Swiggy',
      payment_method: 'upi',
      source: 'sms',
      dedupe_hash: sharedHash,
    });
    expect(dupA.status).toBe(409);

    // Different user can log the exact same dedupe_hash (strictly per-user unique index)
    const firstB = await b.post('/api/expenses').send({
      title: 'Swiggy split',
      amount: 480,
      category: 'Food',
      spent_on: '2026-12-10',
      merchant: 'Swiggy',
      payment_method: 'upi',
      source: 'sms',
      dedupe_hash: sharedHash,
    });
    expect(firstB.status).toBe(201);
    expect(firstB.body.expense.dedupe_hash).toBe(sharedHash);

    // Multiple entries with null dedupe_hash remain allowed for the same user
    const null1 = await a.post('/api/expenses').send({
      title: 'Chai 1',
      amount: 30,
      category: 'Food',
      spent_on: '2026-12-10',
    });
    const null2 = await a.post('/api/expenses').send({
      title: 'Chai 2',
      amount: 30,
      category: 'Food',
      spent_on: '2026-12-10',
    });
    expect(null1.status).toBe(201);
    expect(null2.status).toBe(201);
  });

  it('excludes income entries from GET /api/expenses/summary total and category/bucket aggregates', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'm1_income', name: 'M1 Income' });
    const { agent } = await loginAgent(ctx.app, 'm1_income');

    const budgetRes = await agent.put('/api/budgets').send({
      budgets: [{ category: 'Food', monthly_limit: 5000, bucket: 'flexible' }],
    });
    expect(budgetRes.status).toBe(200);

    await agent.post('/api/expenses').send({
      title: 'Swiggy',
      amount: 480.25,
      category: 'Food',
      spent_on: '2026-12-05',
      entry_type: 'expense',
    });
    await agent.post('/api/expenses').send({
      title: 'Metro',
      amount: 120,
      category: 'Travel',
      spent_on: '2026-12-06',
      entry_type: 'expense',
    });
    await agent.post('/api/expenses').send({
      title: 'Salary',
      amount: 55000,
      category: 'Other',
      spent_on: '2026-12-01',
      entry_type: 'income',
      payment_method: 'bank_transfer',
    });
    await agent.post('/api/expenses').send({
      title: 'Food Cashback',
      amount: 200,
      category: 'Food',
      spent_on: '2026-12-07',
      entry_type: 'income',
    });

    const summary = await agent.get('/api/expenses/summary?month=2026-12');
    expect(summary.status).toBe(200);
    expect(summary.body.total).toBe(600.25);
    expect(summary.body.byCategory).toEqual([
      { category: 'Food', total: 480.25, count: 1 },
      { category: 'Travel', total: 120, count: 1 },
    ]);
    expect(summary.body.byBucket.flexible).toEqual({
      spent: 600.25,
      budget: 5000,
      remaining: 4399.75,
    });
    expect(summary.body.safeToSpend).toBe(4399.75);
  });

  it('requires auth on POST /api/money/scan, rejects non-image payloads with 400, and falls back to manual mode without Gemini key', async () => {
    const unauth = await request(ctx.app)
      .post('/api/money/scan')
      .send({ imageDataUrl: TINY_PNG_DATA_URL });
    expect(unauth.status).toBe(401);

    await createUser(ctx.pool, ctx.config, { username: 'm1_scan', name: 'M1 Scan' });
    const { agent } = await loginAgent(ctx.app, 'm1_scan');

    const emptyBody = await agent.post('/api/money/scan').send({});
    expect(emptyBody.status).toBe(400);

    const nonImage = await agent
      .post('/api/money/scan')
      .send({ imageDataUrl: 'data:text/plain;base64,SGVsbG8gd29ybGQh' });
    expect(nonImage.status).toBe(400);

    const malformed = await agent
      .post('/api/money/scan')
      .send({ imageDataUrl: 'https://example.com/receipt.png' });
    expect(malformed.status).toBe(400);

    const manualFallback = await agent
      .post('/api/money/scan')
      .send({ imageDataUrl: TINY_PNG_DATA_URL, hint: 'dinner receipt' });
    expect(manualFallback.status).toBe(200);
    expect(manualFallback.body).toEqual({
      mode: 'manual',
      message: expect.any(String),
      parsed: null,
    });
  });
});
