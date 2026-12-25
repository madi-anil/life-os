import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createUser, loginAgent, resetDatabase, setupTestContext } from './helpers.js';

describe('vision upload 5 MB enforcement', () => {
  let ctx;

  beforeAll(async () => {
    ctx = await setupTestContext();
  });

  afterAll(async () => {
    await ctx?.pool.end();
  });

  beforeEach(async () => {
    vi.restoreAllMocks();
    await resetDatabase(ctx.pool, ctx.config);
  });

  it('requires contentType and fileSize when requesting a signature', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'sig_u', name: 'Sig' });
    const { agent } = await loginAgent(ctx.app, 'sig_u');

    const empty = await agent.post('/api/vision/uploads/signature').send({});
    expect(empty.status).toBe(400);
    expect(empty.body.errors.contentType).toBeTruthy();
    expect(empty.body.errors.fileSize).toBeTruthy();

    const noSize = await agent
      .post('/api/vision/uploads/signature')
      .send({ contentType: 'image/png' });
    expect(noSize.status).toBe(400);
    expect(noSize.body.errors.fileSize).toBeTruthy();
  });

  it('destroys oversized (>5 MB) uploads on verify and on PUT /api/vision even if client lied about size', async () => {
    const userA = await createUser(ctx.pool, ctx.config, { username: 'img_a', name: 'A' });
    const userB = await createUser(ctx.pool, ctx.config, { username: 'img_b', name: 'B' });
    const { agent: a } = await loginAgent(ctx.app, 'img_a');

    const destroyed = [];
    const realFetch = globalThis.fetch;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const u = String(url);
      if (u.includes('/resources/image/upload/')) {
        if (u.includes('oversized')) {
          return new Response(
            JSON.stringify({
              public_id: `life-os/${userA.id}/oversized`,
              format: 'jpg',
              bytes: 6 * 1024 * 1024,
              secure_url: `https://res.cloudinary.com/test-cloud/image/upload/v1/life-os/${userA.id}/oversized.jpg`,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(
          JSON.stringify({
            public_id: `life-os/${userA.id}/valid`,
            format: 'webp',
            bytes: 400_000,
            secure_url: `https://res.cloudinary.com/test-cloud/image/upload/v1/life-os/${userA.id}/valid.webp`,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (u.includes('/image/destroy')) {
        destroyed.push(init?.body || '');
        return new Response(JSON.stringify({ result: 'ok' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return realFetch(url, init);
    });

    // Cross-member asset rejected with 403 and NEVER destroyed.
    const otherRes = await a
      .post('/api/vision/uploads/verify')
      .send({ public_id: `life-os/${userB.id}/secret` });
    expect(otherRes.status).toBe(403);
    expect(destroyed).toHaveLength(0);

    // Oversized asset rejected with 400 AND destroyed on Cloudinary.
    const bigRes = await a
      .post('/api/vision/uploads/verify')
      .send({ public_id: `life-os/${userA.id}/oversized` });
    expect(bigRes.status).toBe(400);
    expect(bigRes.body.error).toContain('5 MB');
    expect(destroyed).toHaveLength(1);

    // External arbitrary image URL rejected on PUT /api/vision.
    const externalUrlRes = await a.put('/api/vision').send({
      year: 2027,
      anchor_quote: 'Test',
      categories: [
        {
          id: 'health',
          name: 'Health',
          items: [
            {
              id: 'i1',
              type: 'image',
              content: 'https://evil.example/tracker.png',
              x: 0,
              y: 0,
              w: 20,
              h: 20,
              rotate: 0,
            },
          ],
        },
      ],
    });
    expect(externalUrlRes.status).toBe(400);

    // Bypassing /verify and saving an oversized Cloudinary URL directly via PUT /api/vision also rejects & destroys.
    const saveBigRes = await a.put('/api/vision').send({
      year: 2027,
      anchor_quote: 'Test',
      categories: [
        {
          id: 'health',
          name: 'Health',
          items: [
            {
              id: 'i1',
              type: 'image',
              content: `https://res.cloudinary.com/test-cloud/image/upload/v1/life-os/${userA.id}/oversized.jpg`,
              x: 0,
              y: 0,
              w: 20,
              h: 20,
              rotate: 0,
            },
          ],
        },
      ],
    });
    expect(saveBigRes.status).toBe(400);
    expect(destroyed).toHaveLength(2);

    // Valid <= 5 MB image passes both /verify and PUT /api/vision.
    const okVerify = await a
      .post('/api/vision/uploads/verify')
      .send({ public_id: `life-os/${userA.id}/valid` });
    expect(okVerify.status).toBe(200);
    expect(okVerify.body.asset.bytes).toBe(400_000);

    const okSave = await a.put('/api/vision').send({
      year: 2027,
      anchor_quote: 'Test',
      categories: [
        {
          id: 'health',
          name: 'Health',
          items: [
            {
              id: 'i1',
              type: 'image',
              content: okVerify.body.asset.secure_url,
              x: 0,
              y: 0,
              w: 20,
              h: 20,
              rotate: 0,
            },
          ],
        },
      ],
    });
    expect(okSave.status).toBe(200);
  });
});
