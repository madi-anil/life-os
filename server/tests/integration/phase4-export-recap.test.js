import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addDaysToDateString, isoWeekBoundsInTz } from '@life-os/shared';
import { createUser, loginAgent, resetDatabase, setupTestContext } from './helpers.js';

describe('Phase 4 Markdown export & opt-in Circle recap', () => {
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

  it('exports personal data as Markdown with ?format=md and rejects invalid format', async () => {
    await createUser(pool, config, { username: 'maya', name: 'Maya' });
    const { agent } = await loginAgent(app, 'maya');

    await agent.post('/api/diary').send({
      entry_date: '2026-12-26',
      title: 'Private journal',
      content: 'Very personal reflection.',
      tags: ['calm'],
    });
    await agent.post('/api/tasks').send({
      title: 'Pack bags',
      task_date: '2026-12-26',
    });
    await agent.post('/api/expenses').send({
      title: 'Auto ride',
      amount: 180,
      category: 'Travel',
      spent_on: '2026-12-26',
    });

    const mdRes = await agent.get('/api/me/export?format=md');
    expect(mdRes.status).toBe(200);
    expect(mdRes.headers['content-type']).toContain('text/markdown');
    expect(mdRes.headers['content-disposition']).toContain('.md"');
    expect(mdRes.text).toContain('# 2027 Life-OS Personal Export');
    expect(mdRes.text).toContain('Private journal');
    expect(mdRes.text).toContain('Very personal reflection.');
    expect(mdRes.text).toContain('Pack bags');
    expect(mdRes.text).toContain('₹180.00 (Travel)');

    const badRes = await agent.get('/api/me/export?format=xml');
    expect(badRes.status).toBe(400);
  });

  it('computes aggregate-only GET /api/circle/recap with zero diary or unshared user leakage', async () => {
    const maya = await createUser(pool, config, { username: 'maya', name: 'Maya' });
    const dev = await createUser(pool, config, { username: 'dev', name: 'Dev' });
    const quiet = await createUser(pool, config, { username: 'quiet', name: 'Quiet' });

    const { agent: mayaAgent } = await loginAgent(app, 'maya');
    const { agent: devAgent } = await loginAgent(app, 'dev');
    const { agent: quietAgent } = await loginAgent(app, 'quiet');

    // Unshared user writes a private diary entry — must NEVER appear in recap or circle.
    await quietAgent.post('/api/diary').send({
      entry_date: '2026-12-26',
      title: 'Secret diary',
      content: 'Unshared private #secretTag',
    });

    const { weekStart } = isoWeekBoundsInTz(new Date(), config.timeZone);
    const prevWeek = addDaysToDateString(weekStart, -7);

    // Seed two consecutive weeks of opted-in shares for Maya and current week for Dev.
    await pool.query(
      `INSERT INTO weekly_circle_shares (user_id, week_start, task_completion_pct, habit_strength_pct, win_note)
       VALUES
         ($1, $3::date, 80, 90, 'Steady progress #reading #fitness'),
         ($1, $4::date, 60, 70, 'Prior week #reading'),
         ($2, $3::date, 100, 70, 'Great week #fitness #sleep')`,
      [maya.id, dev.id, weekStart, prevWeek],
    );

    const recapRes = await quietAgent.get(`/api/circle/recap?week_start=${weekStart}`);
    expect(recapRes.status).toBe(200);
    expect(recapRes.body).toEqual({
      week_start: weekStart,
      opted_in_count: 2,
      avg_task_completion_pct: 90,
      avg_habit_strength_pct: 80,
      group_streak_weeks: 2,
      popular_tags: [
        { tag: 'fitness', count: 2 },
        { tag: 'reading', count: 1 },
        { tag: 'sleep', count: 1 },
      ],
    });
    expect(JSON.stringify(recapRes.body)).not.toContain('secretTag');
    expect(JSON.stringify(recapRes.body)).not.toContain(quiet.name);

    // Verify /api/circle preserves exact 8 keys in shares[]
    const circleRes = await mayaAgent.get(`/api/circle?week_start=${weekStart}`);
    expect(circleRes.status).toBe(200);
    expect(circleRes.body.shares).toHaveLength(2);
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
    expect(devAgent).toBeTruthy();
  });
});
