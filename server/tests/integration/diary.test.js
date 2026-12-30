import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_IMAGE_BYTES } from '@life-os/shared';
import { createUser, loginAgent, resetDatabase, setupTestContext } from './helpers.js';

describe('diary CRUD, isolation, privacy, and upload limits', () => {
  let pool;
  let config;
  let app;

  beforeAll(async () => {
    ({ pool, config, app } = await setupTestContext());
  });

  beforeEach(async () => {
    vi.restoreAllMocks();
    await resetDatabase(pool, config);
  });

  afterAll(async () => {
    await pool.end();
  });

  it('supports CRUD, idempotent POST, filtering, search, and cursor pagination', async () => {
    await createUser(pool, config, { username: 'ananya', name: 'Ananya' });
    const { agent } = await loginAgent(app, 'ananya');

    const id1 = '11111111-1111-4111-8111-111111111111';
    const created1 = await agent.post('/api/diary').send({
      id: id1,
      entry_date: '2026-12-25',
      title: 'Goa morning',
      content: 'Watched the sunrise by the beach.',
      template_type: 'three_good_things',
      mood_emoji: '🤩',
      tags: ['#Travel', 'beach'],
      theme_preset: 'warm_paper',
      font_preset: 'serif',
    });
    expect(created1.status).toBe(201);
    expect(created1.body.entry.tags).toEqual(['travel', 'beach']);

    // Idempotent retry with same client UUID
    const retry = await agent.post('/api/diary').send({
      id: id1,
      entry_date: '2026-12-25',
      title: 'Goa morning',
      content: 'Watched the sunrise by the beach.',
    });
    expect(retry.status).toBe(200);
    expect(retry.body.entry.id).toBe(id1);

    const created2 = await agent.post('/api/diary').send({
      entry_date: '2026-12-26',
      title: 'Home reset',
      content: 'Cleaned desk and planned 2027 goals.',
      template_type: 'morning_night',
      mood_emoji: '🙂',
      tags: ['planning'],
      theme_preset: 'lined_notebook',
      font_preset: 'mono',
    });
    expect(created2.status).toBe(201);

    // Date filter
    const byDate = await agent.get('/api/diary?date=2026-12-25');
    expect(byDate.status).toBe(200);
    expect(byDate.body.entries).toHaveLength(1);
    expect(byDate.body.entries[0].id).toBe(id1);

    // Search by tag/content
    const bySearch = await agent.get('/api/diary?q=sunrise');
    expect(bySearch.status).toBe(200);
    expect(bySearch.body.entries).toHaveLength(1);
    expect(bySearch.body.entries[0].id).toBe(id1);

    // Cursor pagination
    const page1 = await agent.get('/api/diary?month=2026-12&limit=1');
    expect(page1.status).toBe(200);
    expect(page1.body.entries).toHaveLength(1);
    expect(page1.body.nextCursor).toBeTruthy();

    const page2 = await agent.get(
      `/api/diary?month=2026-12&limit=1&cursor=${encodeURIComponent(page1.body.nextCursor)}`,
    );
    expect(page2.status).toBe(200);
    expect(page2.body.entries).toHaveLength(1);
    expect(page2.body.entries[0].id).toBe(id1);
    expect(page2.body.nextCursor).toBeNull();

    // Update
    const updated = await agent.put(`/api/diary/${id1}`).send({
      title: 'Goa sunrise',
      mood_emoji: '😄',
    });
    expect(updated.status).toBe(200);
    expect(updated.body.entry.title).toBe('Goa sunrise');
    expect(updated.body.entry.mood_emoji).toBe('😄');

    // Persist diary theme/font preferences
    const prefRes = await agent.patch('/api/me/preferences').send({
      diary: { themePreset: 'warm_paper', fontPreset: 'serif' },
    });
    expect(prefRes.status).toBe(200);
    expect(prefRes.body.preferences.diary).toEqual({
      themePreset: 'warm_paper',
      fontPreset: 'serif',
    });

    // Export includes diary_entries
    const exportRes = await agent.get('/api/me/export');
    expect(exportRes.status).toBe(200);
    expect(exportRes.body.diary_entries).toHaveLength(2);

    // Delete
    const del = await agent.delete(`/api/diary/${id1}`);
    expect(del.status).toBe(204);
  });

  it('strictly isolates diary entries between members and excludes them from admin/circle', async () => {
    await createUser(pool, config, { username: 'priya', name: 'Priya' });
    await createUser(pool, config, { username: 'rohan', name: 'Rohan' });
    await createUser(pool, config, { username: 'admin', name: 'Admin', role: 'admin' });

    const { agent: priya } = await loginAgent(app, 'priya');
    const { agent: rohan } = await loginAgent(app, 'rohan');
    const { agent: admin } = await loginAgent(app, 'admin');

    const created = await priya.post('/api/diary').send({
      entry_date: '2026-12-26',
      title: 'Private secret note',
      content: 'Never leak this to anyone.',
    });
    expect(created.status).toBe(201);
    const entryId = created.body.entry.id;

    // Rohan cannot see, edit, or delete Priya's entry
    const rohanList = await rohan.get('/api/diary');
    expect(rohanList.status).toBe(200);
    expect(rohanList.body.entries).toHaveLength(0);

    const rohanEdit = await rohan.put(`/api/diary/${entryId}`).send({ title: 'Tampered' });
    expect(rohanEdit.status).toBe(404);

    const rohanDel = await rohan.delete(`/api/diary/${entryId}`);
    expect(rohanDel.status).toBe(404);

    // Circle never leaks diary text
    const circleRes = await rohan.get('/api/circle');
    expect(circleRes.status).toBe(200);
    expect(JSON.stringify(circleRes.body)).not.toContain('Never leak this to anyone');

    // Admin backup never leaks diary_entries
    const backupRes = await admin.get('/api/admin/backup');
    expect(backupRes.status).toBe(200);
    expect(backupRes.body.data?.diary_entries).toBeUndefined();
    expect(JSON.stringify(backupRes.body)).not.toContain('Never leak this to anyone');
  });

  it('enforces image-only <= 5 MB upload limits on /api/diary/uploads/*', async () => {
    const user = await createUser(pool, config, { username: 'meera', name: 'Meera' });
    const { agent } = await loginAgent(app, 'meera');

    const oversizedSig = await agent.post('/api/diary/uploads/signature').send({
      contentType: 'image/png',
      fileSize: MAX_IMAGE_BYTES + 1,
    });
    expect(oversizedSig.status).toBe(400);

    const okSig = await agent.post('/api/diary/uploads/signature').send({
      contentType: 'image/png',
      fileSize: 1024,
    });
    expect(okSig.status).toBe(200);
    expect(okSig.body.folder).toBe(`life-os/${user.id}`);

    const publicId = `life-os/${user.id}/diary-oversized`;
    let destroyed = false;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const urlStr = String(url);
      if (urlStr.includes('/resources/image/upload/')) {
        return new Response(
          JSON.stringify({
            public_id: publicId,
            secure_url: `https://res.cloudinary.com/test-cloud/image/upload/v1/${publicId}.jpg`,
            format: 'jpg',
            bytes: MAX_IMAGE_BYTES + 2048,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (urlStr.includes('/image/destroy')) {
        destroyed = true;
        return new Response(JSON.stringify({ result: 'ok' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('not found', { status: 404 });
    });

    const verifyRes = await agent.post('/api/diary/uploads/verify').send({ public_id: publicId });
    expect(verifyRes.status).toBe(400);
    expect(destroyed).toBe(true);
    expect(fetchMock).toHaveBeenCalled();

    // Cross-user public_id rejected with 403
    const otherRes = await agent
      .post('/api/diary/uploads/verify')
      .send({ public_id: 'life-os/other-user/pic' });
    expect(otherRes.status).toBe(403);
  });

  // Cross-user UUID collision returns 404 (not 409)
  it('enforces cross-user diary UUID collision returns 404 (not 409)', async () => {
    await createUser(pool, config, { username: 'alice', name: 'Alice' });
    await createUser(pool, config, { username: 'bob', name: 'Bob' });
    const { agent: alice } = await loginAgent(app, 'alice');
    const { agent: bob } = await loginAgent(app, 'bob');

    // Alice creates a diary entry with a specific UUID
    const id = '22222222-2222-4222-8222-222222222222';
    const aliceRes = await alice.post('/api/diary').send({
      id,
      entry_date: '2026-12-25',
      title: "Alice's entry",
      content: 'Alice content',
    });
    expect(aliceRes.status).toBe(201);

    // Bob tries to create the same UUID - should get 404, not 409
    const res = await bob.post('/api/diary').send({
      id,
      entry_date: '2026-12-25',
      title: "Bob's entry",
      content: 'Bob content',
    });
    expect(res.status).toBe(404);
  });
});
