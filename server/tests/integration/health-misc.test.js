import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { setupTestContext } from './helpers.js';

describe('health and routing basics', () => {
  let ctx;

  beforeAll(async () => {
    ctx = await setupTestContext();
  });

  afterAll(async () => {
    await ctx?.pool.end();
  });

  it('serves /health, /health/db, and JSON 404 for unknown /api routes', async () => {
    const h = await request(ctx.app).get('/health');
    expect(h.status).toBe(200);
    expect(h.body.ok).toBe(true);

    const hdb = await request(ctx.app).get('/health/db');
    expect(hdb.status).toBe(200);
    expect(hdb.body).toEqual({ ok: true, db: 'ok' });

    const missing = await request(ctx.app).get('/api/does-not-exist');
    expect(missing.status).toBe(404);
    expect(missing.body).toEqual({ error: 'Not found' });
  });
});
