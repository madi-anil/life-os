import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createUser, loginAgent, resetDatabase, setupTestContext } from './helpers.js';

describe('icks and vision integration', () => {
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

  it('isolates icks between members (404 on other member id)', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'mem_a', name: 'A' });
    await createUser(ctx.pool, ctx.config, { username: 'mem_b', name: 'B' });

    const { agent: a } = await loginAgent(ctx.app, 'mem_a');
    const { agent: b } = await loginAgent(ctx.app, 'mem_b');

    const created = await a.post('/api/icks').send({
      title: 'Doomscrolling',
      counter_goal: 'Read 15 minutes',
    });
    expect(created.status).toBe(201);
    const ickId = created.body.ick.id;

    expect((await b.get('/api/icks')).body.icks).toEqual([]);
    expect((await b.patch(`/api/icks/${ickId}`).send({ title: 'Hijack' })).status).toBe(404);
    expect((await b.delete(`/api/icks/${ickId}`)).status).toBe(404);

    const updated = await a.patch(`/api/icks/${ickId}`).send({ counter_goal: 'Read 20 minutes' });
    expect(updated.status).toBe(200);
    expect(updated.body.ick.counter_goal).toBe('Read 20 minutes');

    expect((await a.delete(`/api/icks/${ickId}`)).status).toBe(204);
  });

  it('saves vision board and signs image-only <=5MB uploads without leaking secrets', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'vis_u', name: 'Vis' });
    const { agent } = await loginAgent(ctx.app, 'vis_u');

    const putRes = await agent.put('/api/vision').send({
      year: 2027,
      anchor_quote: 'Calm and steady',
      categories: [
        {
          id: 'health',
          name: 'Health',
          items: [
            { id: 'i1', type: 'text', content: 'Run 5K', x: 10, y: 10, w: 30, h: 20, rotate: 0 },
          ],
        },
        { id: 'growth', name: 'Growth', items: [] },
        { id: 'joy', name: 'Joy', items: [] },
      ],
    });
    expect(putRes.status).toBe(200);

    const getRes = await agent.get('/api/vision');
    expect(getRes.status).toBe(200);
    expect(getRes.body.vision.anchor_quote).toBe('Calm and steady');

    const badType = await agent
      .post('/api/vision/uploads/signature')
      .send({ contentType: 'application/pdf', fileSize: 1024 });
    expect(badType.status).toBe(400);

    const tooBig = await agent
      .post('/api/vision/uploads/signature')
      .send({ contentType: 'image/png', fileSize: 6 * 1024 * 1024 });
    expect(tooBig.status).toBe(400);

    const sigRes = await agent
      .post('/api/vision/uploads/signature')
      .send({ contentType: 'image/jpeg', fileSize: 1024 });
    expect(sigRes.status).toBe(200);
    expect(sigRes.body.signature).toMatch(/^[a-f0-9]{40}$/);
    expect(JSON.stringify(sigRes.body)).not.toContain('test-api-secret-never-leak');
  });
});
