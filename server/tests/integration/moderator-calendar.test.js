import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createUser, loginAgent, resetDatabase, setupTestContext } from './helpers.js';

describe('Moderator portal, read-only preview, audit logs & calendar range filter', () => {
  let pool;
  let config;
  let app;

  beforeAll(async () => {
    ({ pool, config, app } = await setupTestContext());
  });

  beforeEach(async () => {
    await resetDatabase(pool, config);
  });

  afterAll(async () => {
    await pool.end();
  });

  it('exposes admin_portal_path only to admins and blocks members from /api/moderator/*', async () => {
    await createUser(pool, config, { username: 'admin', name: 'Admin', role: 'admin' });
    const member = await createUser(pool, config, { username: 'maya', name: 'Maya' });

    const { agent: admin } = await loginAgent(app, 'admin');
    const { agent: maya } = await loginAgent(app, 'maya');

    const adminMe = await admin.get('/api/auth/me');
    expect(adminMe.status).toBe(200);
    expect(adminMe.body.user.admin_portal_path).toBe('/moderator');

    const memberMe = await maya.get('/api/auth/me');
    expect(memberMe.status).toBe(200);
    expect(memberMe.body.user.admin_portal_path).toBeUndefined();

    // Members get 403 on all moderator endpoints
    expect((await maya.get('/api/moderator/members')).status).toBe(403);
    expect((await maya.get(`/api/moderator/members/${member.id}/preview`)).status).toBe(403);
    expect((await maya.get('/api/moderator/audit-logs')).status).toBe(403);
  });

  it('logs audit entries on preview and strictly excludes diary, expenses, budgets, bills, and icks', async () => {
    const adminUser = await createUser(pool, config, {
      username: 'admin',
      name: 'Admin',
      role: 'admin',
    });
    const member = await createUser(pool, config, { username: 'rohan', name: 'Rohan' });

    const { agent: admin } = await loginAgent(app, 'admin');
    const { agent: rohan } = await loginAgent(app, 'rohan');

    // Seed allowed + strictly private data
    await rohan.post('/api/goals').send({ title: 'Run 10k', color_token: 'leaf' });
    await rohan.post('/api/habits').send({ title: 'Morning walk', target_per_week: 5 });
    await rohan.post('/api/tasks').send({ title: 'Buy shoes', task_date: '2026-12-26' });
    await rohan.put('/api/logs/2026-12-26').send({ mood_pixel: 'peak_great', water_count: 5 });
    await rohan.post('/api/diary').send({
      entry_date: '2026-12-26',
      title: 'Top secret diary',
      content: 'DO_NOT_LEAK_DIARY',
    });
    await rohan.post('/api/expenses').send({
      title: 'DO_NOT_LEAK_EXPENSE',
      amount: 999,
      category: 'Other',
      spent_on: '2026-12-26',
    });
    await rohan.post('/api/icks').send({
      title: 'DO_NOT_LEAK_ICK',
      counter_goal: 'Better habit',
    });
    await rohan.post('/api/recurring-bills').send({
      title: 'DO_NOT_LEAK_BILL',
      amount: 500,
      category: 'Bills',
      due_day: 15,
    });

    const preview = await admin.get(`/api/moderator/members/${member.id}/preview`);
    expect(preview.status).toBe(200);
    expect(preview.body.read_only).toBe(true);
    expect(preview.body.member.passcode_hash).toBeUndefined();
    expect(preview.body.tasks).toHaveLength(1);
    expect(preview.body.habits).toHaveLength(1);
    expect(preview.body.goals).toHaveLength(1);
    expect(preview.body.calendar_dates).toHaveLength(1);
    expect(preview.body.mood_summary).toHaveLength(1);

    const serialized = JSON.stringify(preview.body);
    expect(serialized).not.toContain('DO_NOT_LEAK_DIARY');
    expect(serialized).not.toContain('DO_NOT_LEAK_EXPENSE');
    expect(serialized).not.toContain('DO_NOT_LEAK_ICK');
    expect(serialized).not.toContain('DO_NOT_LEAK_BILL');
    expect(preview.body.diary_entries).toBeUndefined();
    expect(preview.body.expenses).toBeUndefined();
    expect(preview.body.budgets).toBeUndefined();
    expect(preview.body.recurring_bills).toBeUndefined();
    expect(preview.body.ick_items).toBeUndefined();

    // Verify mandatory audit log row was written
    const auditRes = await admin.get('/api/moderator/audit-logs');
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.logs).toHaveLength(1);
    expect(auditRes.body.logs[0].action).toBe('preview_user_dashboard');
    expect(auditRes.body.logs[0].admin_id).toBe(adminUser.id);
    expect(auditRes.body.logs[0].target_user_id).toBe(member.id);
  });

  it('filters GET /api/tasks by optional from/to date range scoped to the signed-in user', async () => {
    await createUser(pool, config, { username: 'priya', name: 'Priya' });
    await createUser(pool, config, { username: 'dev', name: 'Dev' });

    const { agent: priya } = await loginAgent(app, 'priya');
    const { agent: dev } = await loginAgent(app, 'dev');

    await priya.post('/api/tasks').send({ title: 'Early task', task_date: '2026-11-30' });
    await priya.post('/api/tasks').send({ title: 'Dec task 1', task_date: '2026-12-05' });
    await priya.post('/api/tasks').send({ title: 'Dec task 2', task_date: '2026-12-20' });
    await priya.post('/api/tasks').send({ title: 'Jan task', task_date: '2027-01-02' });
    await dev.post('/api/tasks').send({ title: 'Dev dec task', task_date: '2026-12-10' });

    const res = await priya.get('/api/tasks?from=2026-12-01&to=2026-12-31');
    expect(res.status).toBe(200);
    expect(res.body.tasks.map((t) => t.title).sort()).toEqual(['Dec task 1', 'Dec task 2']);
  });

  it('includes read-only vision_board and calendar_dates in moderator preview while excluding reflection_note and ick_events', async () => {
    await createUser(pool, config, { username: 'admin', name: 'Admin', role: 'admin' });
    const member = await createUser(pool, config, { username: 'ananya', name: 'Ananya' });

    const { agent: admin } = await loginAgent(app, 'admin');
    const { agent: ananya } = await loginAgent(app, 'ananya');

    await ananya.post('/api/tasks').send({ title: 'Prep', task_date: '2026-12-26' });
    await ananya.put('/api/logs/2026-12-26').send({
      mood_pixel: 'good',
      water_count: 4,
      reflection_note: 'DO_NOT_LEAK_REFLECTION',
    });
    await ananya.put('/api/vision').send({
      year: 2027,
      anchor_quote: 'Build calmly in 2027',
      categories: [
        {
          id: 'health',
          name: 'Health & Energy',
          items: [
            {
              id: 't1',
              type: 'text',
              content: 'Run 3x weekly',
              caption: 'Morning loop',
              x: 10,
              y: 10,
              w: 30,
              h: 20,
              rotate: 0,
            },
            {
              id: 's1',
              type: 'sticker',
              content: '☀',
              caption: 'Dawn',
              x: 50,
              y: 20,
              w: 15,
              h: 15,
              rotate: 0,
            },
          ],
        },
      ],
    });

    const preview = await admin.get(`/api/moderator/members/${member.id}/preview`);
    expect(preview.status).toBe(200);
    expect(preview.body.calendar_dates).toEqual([{ task_date: '2026-12-26', task_count: 1 }]);
    expect(preview.body.vision_board).toMatchObject({
      year: 2027,
      anchor_quote: 'Build calmly in 2027',
    });
    expect(preview.body.vision_board.categories[0].items).toHaveLength(2);
    expect(JSON.stringify(preview.body)).not.toContain('DO_NOT_LEAK_REFLECTION');
    expect(preview.body.mood_summary[0].reflection_note).toBeUndefined();
    expect(preview.body.ick_events).toBeUndefined();

    const auditRes = await admin.get('/api/moderator/audit-logs');
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.logs[0].action).toBe('preview_user_dashboard');
  });
});
