import pino from 'pino';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLogger } from '../../src/logger.js';
import { createUser, loginAgent, resetDatabase, setupTestContext } from './helpers.js';

const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

describe('Phase M4 bulk statement import & deduplication integration', () => {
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

  it('rejects unauthenticated POST /api/expenses/import with 401', async () => {
    const res = await request(ctx.app)
      .post('/api/expenses/import')
      .send({
        source: 'csv',
        transactions: [
          {
            title: 'Swiggy',
            amount: 250,
            spent_on: '2026-12-05',
          },
        ],
      });

    expect(res.status).toBe(401);
  });

  it('supports dryRun: true preview with counts/buckets and inserts 0 rows into Postgres', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'm4_dry', name: 'M4 Dry' });
    const { agent } = await loginAgent(ctx.app, 'm4_dry');

    const res = await agent.post('/api/expenses/import').send({
      dryRun: true,
      source: 'csv',
      transactions: [
        {
          title: 'Swiggy Dinner',
          merchant: 'Swiggy',
          amount: 480.25,
          category: 'Food',
          entry_type: 'expense',
          payment_method: 'upi',
          spent_on: '2026-12-05',
          ref: 'UTR412345678901',
        },
        {
          title: 'Swiggy Dinner Duplicate Ref',
          merchant: 'Swiggy',
          amount: 480.25,
          category: 'Food',
          entry_type: 'expense',
          payment_method: 'upi',
          spent_on: '2026-12-05',
          ref: 'UTR412345678901',
        },
        {
          title: 'Invalid Negative Amount',
          amount: -100,
          spent_on: '2026-12-06',
        },
        {
          title: '',
          amount: 99,
          spent_on: '2026-12-06',
        },
      ],
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      dryRun: true,
      newCount: 1,
      duplicateCount: 1,
      invalidCount: 2,
      insertedCount: 0,
    });
    expect(res.body.newRows).toHaveLength(1);
    expect(res.body.duplicateRows).toHaveLength(1);
    expect(res.body.invalidRows).toHaveLength(2);

    const dbCount = await ctx.pool.query('SELECT COUNT(*)::int AS count FROM expenses');
    expect(dbCount.rows[0].count).toBe(0);
  });

  it('commits valid rows in a transaction with source=import, skips invalid rows, and updates summary with exact SQL NUMERIC(12,2) totals', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'm4_commit', name: 'M4 Commit' });
    const { agent } = await loginAgent(ctx.app, 'm4_commit');

    const res = await agent.post('/api/expenses/import').send({
      dryRun: false,
      source: 'csv',
      transactions: [
        {
          title: 'Blue Tokai Coffee',
          merchant: 'Blue Tokai',
          amount: 100.15,
          category: 'Food',
          entry_type: 'expense',
          payment_method: 'upi',
          spent_on: '2026-12-02',
          ref: 'REF-001',
        },
        {
          title: 'Metro Card Topup',
          merchant: 'Namma Metro',
          amount: 200.35,
          category: 'Travel',
          entry_type: 'expense',
          payment_method: 'card',
          spent_on: '2026-12-03',
          ref: 'REF-002',
        },
        {
          title: 'Electricity Bill',
          merchant: 'BESCOM',
          amount: 49.5,
          category: 'Bills',
          entry_type: 'expense',
          payment_method: 'bank_transfer',
          spent_on: '2026-12-04',
          ref: 'REF-003',
        },
        {
          title: 'Client Retainer',
          merchant: 'Acme Corp',
          amount: 12000.75,
          category: 'Other',
          entry_type: 'income',
          payment_method: 'neft',
          spent_on: '2026-12-01',
          ref: 'REF-INC-001',
        },
        {
          title: 'Future Expense',
          amount: 500,
          spent_on: '2099-01-01',
        },
      ],
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      dryRun: false,
      newCount: 4,
      duplicateCount: 0,
      invalidCount: 1,
      insertedCount: 4,
    });
    expect(res.body.invalidRows).toHaveLength(1);
    expect(res.body.inserted).toHaveLength(4);
    for (const row of res.body.inserted) {
      expect(row.source).toBe('import');
    }

    const summaryRes = await agent.get('/api/expenses/summary?month=2026-12');
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.total).toBe(350);
    expect(summaryRes.body.incomeTotal).toBe(12000.75);
    expect(summaryRes.body.netCashflow).toBe(11650.75);

    const dbSum = await ctx.pool.query(
      `SELECT SUM(amount)::text AS raw_sum
       FROM expenses
       WHERE entry_type = 'expense' AND source = 'import'`,
    );
    expect(dbSum.rows[0].raw_sum).toBe('350.00');
  });

  it('re-importing the exact same batch inserts 0 rows and flags all valid rows (with ref and same-day without ref) as duplicates', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'm4_reimport', name: 'M4 Reimport' });
    const { agent } = await loginAgent(ctx.app, 'm4_reimport');

    const batch = [
      {
        title: 'Swiggy Lunch',
        merchant: 'Swiggy',
        amount: 320,
        category: 'Food',
        entry_type: 'expense',
        payment_method: 'upi',
        spent_on: '2026-12-08',
        ref: 'UTR-991122',
      },
      {
        title: 'Chai Tapri',
        merchant: 'Chai Point',
        amount: 40,
        category: 'Food',
        entry_type: 'expense',
        payment_method: 'cash',
        spent_on: '2026-12-08',
      },
      {
        title: 'Chai Tapri',
        merchant: 'Chai Point',
        amount: 40,
        category: 'Food',
        entry_type: 'expense',
        payment_method: 'cash',
        spent_on: '2026-12-08',
      },
    ];

    const first = await agent.post('/api/expenses/import').send({
      dryRun: false,
      source: 'csv',
      transactions: batch,
    });
    expect(first.status).toBe(201);
    expect(first.body.insertedCount).toBe(3);

    const second = await agent.post('/api/expenses/import').send({
      dryRun: false,
      source: 'csv',
      transactions: batch,
    });
    expect(second.status).toBe(200);
    expect(second.body.insertedCount).toBe(0);
    expect(second.body.newCount).toBe(0);
    expect(second.body.duplicateCount).toBe(3);
    expect(second.body.duplicateRows).toHaveLength(3);

    const dbCount = await ctx.pool.query('SELECT COUNT(*)::int AS count FROM expenses');
    expect(dbCount.rows[0].count).toBe(3);
  });

  it('isolates dedupe_hash per user so User B can import identical statement rows independently', async () => {
    const userA = await createUser(ctx.pool, ctx.config, {
      username: 'm4_user_a',
      name: 'User A',
    });
    const userB = await createUser(ctx.pool, ctx.config, {
      username: 'm4_user_b',
      name: 'User B',
    });

    const { agent: agentA } = await loginAgent(ctx.app, 'm4_user_a');
    const { agent: agentB } = await loginAgent(ctx.app, 'm4_user_b');

    const sharedBatch = [
      {
        title: 'Shared Broadband Bill',
        merchant: 'ACT Fibernet',
        amount: 1178.82,
        category: 'Bills',
        entry_type: 'expense',
        payment_method: 'upi',
        spent_on: '2026-12-09',
        ref: 'SHARED-REF-777',
      },
      {
        title: 'Milk Basket',
        merchant: 'Daily Ninja',
        amount: 115,
        category: 'Food',
        entry_type: 'expense',
        payment_method: 'upi',
        spent_on: '2026-12-09',
      },
    ];

    const resA = await agentA.post('/api/expenses/import').send({
      dryRun: false,
      source: 'ofx',
      transactions: sharedBatch,
    });
    expect(resA.status).toBe(201);
    expect(resA.body.insertedCount).toBe(2);

    const resB = await agentB.post('/api/expenses/import').send({
      dryRun: false,
      source: 'ofx',
      transactions: sharedBatch,
    });
    expect(resB.status).toBe(201);
    expect(resB.body.insertedCount).toBe(2);
    expect(resB.body.duplicateCount).toBe(0);

    const { rows } = await ctx.pool.query(
      'SELECT user_id, dedupe_hash FROM expenses ORDER BY user_id ASC, created_at ASC',
    );
    expect(rows).toHaveLength(4);
    const hashesA = rows.filter((r) => r.user_id === userA.id).map((r) => r.dedupe_hash);
    const hashesB = rows.filter((r) => r.user_id === userB.id).map((r) => r.dedupe_hash);
    expect(hashesA).toHaveLength(2);
    expect(hashesB).toHaveLength(2);
    expect(hashesA[0]).not.toBe(hashesB[0]);
    expect(hashesA[1]).not.toBe(hashesB[1]);
  });

  it('requires auth on POST /api/money/scan-statement, rejects non-image payloads with 400, and falls back to manual mode without Gemini key', async () => {
    const unauth = await request(ctx.app)
      .post('/api/money/scan-statement')
      .send({ imageDataUrl: TINY_PNG_DATA_URL });
    expect(unauth.status).toBe(401);

    await createUser(ctx.pool, ctx.config, { username: 'm4_scan_stmt', name: 'Scan Statement' });
    const { agent } = await loginAgent(ctx.app, 'm4_scan_stmt');

    const empty = await agent.post('/api/money/scan-statement').send({});
    expect(empty.status).toBe(400);

    const nonImage = await agent
      .post('/api/money/scan-statement')
      .send({ imageDataUrl: 'data:text/csv;base64,RGF0ZSxBbW91bnQK' });
    expect(nonImage.status).toBe(400);

    const urlPayload = await agent
      .post('/api/money/scan-statement')
      .send({ imageDataUrl: 'https://example.com/statement.png' });
    expect(urlPayload.status).toBe(400);

    const fallback = await agent
      .post('/api/money/scan-statement')
      .send({ imageDataUrl: TINY_PNG_DATA_URL, hint: 'HDFC Dec page 1' });
    expect(fallback.status).toBe(200);
    expect(fallback.body).toEqual({
      mode: 'manual',
      message: expect.any(String),
      transactions: [],
    });
  });

  it('redacts req.body.transactions and req.body.statement to [REDACTED] via Pino createLogger()', () => {
    const logger = createLogger('info');
    const stream = logger[pino.symbols.streamSym];
    const origWrite = stream.write;
    const chunks = [];
    stream.write = (chunk) => {
      chunks.push(String(chunk));
      return true;
    };

    try {
      logger.info(
        {
          req: {
            body: {
              source: 'csv',
              transactions: [{ title: 'Secret Merchant', amount: 9999 }],
              statement: 'Sensitive CSV bank statement line',
            },
          },
        },
        'bulk import audit',
      );
    } finally {
      stream.write = origWrite;
    }

    expect(chunks).toHaveLength(1);
    const parsed = JSON.parse(chunks[0]);
    expect(parsed.req.body.source).toBe('csv');
    expect(parsed.req.body.transactions).toBe('[REDACTED]');
    expect(parsed.req.body.statement).toBe('[REDACTED]');
    expect(chunks[0]).not.toContain('Secret Merchant');
    expect(chunks[0]).not.toContain('Sensitive CSV bank statement line');
  });
});
