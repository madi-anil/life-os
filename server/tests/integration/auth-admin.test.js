import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createUser, loginAgent, resetDatabase, setupTestContext } from './helpers.js';

describe('auth and admin integration', () => {
  let ctx;

  beforeAll(async () => {
    ctx = await setupTestContext();
  });

  afterAll(async () => {
    await ctx?.pool.end();
  });

  beforeEach(async () => {
    vi.restoreAllMocks();
    await resetDatabase(ctx.pool, ctx.config, { inviteCode: 'TEST-INVITE', maxMembers: 2 });
  });

  function stubTurnstile(success = true) {
    const realFetch = globalThis.fetch;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      if (String(url).includes('challenges.cloudflare.com/turnstile/v0/siteverify')) {
        return new Response(JSON.stringify({ success }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return realFetch(url, init);
    });
  }

  it('registers with valid invite + turnstile and enforces max_members inside transaction', async () => {
    stubTurnstile(true);

    const badInvite = await request(ctx.app).post('/api/auth/register').send({
      username: 'user_bad',
      name: 'Bad',
      passcode: '1234',
      inviteCode: 'WRONG',
      turnstileToken: 'ok',
    });
    expect(badInvite.status).toBe(400);
    expect(badInvite.body.errors.inviteCode).toBeTruthy();

    const u1 = await request(ctx.app).post('/api/auth/register').send({
      username: 'member_one',
      name: 'One',
      passcode: '1234',
      inviteCode: 'TEST-INVITE',
      turnstileToken: 'ok',
    });
    expect(u1.status).toBe(201);
    expect(u1.body.user.username).toBe('member_one');
    expect(u1.headers['set-cookie']).toBeTruthy();

    const dup = await request(ctx.app).post('/api/auth/register').send({
      username: 'MEMBER_ONE',
      name: 'Dup',
      passcode: '1234',
      inviteCode: 'TEST-INVITE',
      turnstileToken: 'ok',
    });
    expect(dup.status).toBe(409);

    const u2 = await request(ctx.app).post('/api/auth/register').send({
      username: 'member_two',
      name: 'Two',
      passcode: '5678',
      inviteCode: 'TEST-INVITE',
      turnstileToken: 'ok',
    });
    expect(u2.status).toBe(201);

    const u3 = await request(ctx.app).post('/api/auth/register').send({
      username: 'member_three',
      name: 'Three',
      passcode: '9012',
      inviteCode: 'TEST-INVITE',
      turnstileToken: 'ok',
    });
    expect(u3.status).toBe(409);
  });

  it('uses one message for unknown user and wrong passcode, and locks after 5 tries', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'alice', name: 'Alice', passcode: '2468' });

    const { agent: existingSession } = await loginAgent(ctx.app, 'alice', '2468');
    const beforeLock = await existingSession.get('/api/auth/me');
    expect(beforeLock.status).toBe(200);

    const unknownRes = await request(ctx.app)
      .post('/api/auth/login')
      .send({ username: 'ghost', passcode: '1111' });
    expect(unknownRes.status).toBe(401);

    let lastRes;
    for (let i = 0; i < 5; i += 1) {
      lastRes = await request(ctx.app)
        .post('/api/auth/login')
        .send({ username: 'alice', passcode: '0000' });
      expect(lastRes.status).toBe(401);
      expect(lastRes.body.error).toBe(unknownRes.body.error);
    }

    // Account is now locked and existing session stops working immediately.
    const lockedLogin = await request(ctx.app)
      .post('/api/auth/login')
      .send({ username: 'alice', passcode: '2468' });
    expect(lockedLogin.status).toBe(429);

    const invalidatedMe = await existingSession.get('/api/auth/me');
    expect(invalidatedMe.status).toBe(401);
  });

  it('blocks members from admin routes (403) and lets admins lock & export sanitized backup', async () => {
    const admin = await createUser(ctx.pool, ctx.config, {
      username: 'boss',
      name: 'Boss',
      passcode: '9999',
      role: 'admin',
    });
    const member = await createUser(ctx.pool, ctx.config, {
      username: 'bob',
      name: 'Bob',
      passcode: '1234',
      role: 'member',
    });

    const { agent: bobAgent } = await loginAgent(ctx.app, member.username, '1234');
    const { agent: adminAgent } = await loginAgent(ctx.app, admin.username, '9999');

    // Member cannot access admin routes.
    expect((await bobAgent.get('/api/admin/members')).status).toBe(403);
    expect((await bobAgent.get('/api/admin/health')).status).toBe(403);
    expect((await bobAgent.get('/api/admin/backup')).status).toBe(403);

    // Seed private member data that must never appear in admin backup.
    await bobAgent.post('/api/icks').send({ title: 'Secret ick', counter_goal: 'Walk daily' });
    await bobAgent.post('/api/expenses').send({
      title: 'Private chai',
      amount: 50,
      category: 'Food',
      spent_on: '2026-12-25',
    });

    const backupRes = await adminAgent.get('/api/admin/backup');
    expect(backupRes.status).toBe(200);
    const raw = JSON.stringify(backupRes.body);
    expect(raw).not.toContain('passcode_hash');
    expect(raw).not.toContain('invite_code_hash');
    expect(raw).not.toContain('Secret ick');
    expect(raw).not.toContain('Private chai');

    // Admin locks Bob; Bob's active session stops working immediately.
    const lockRes = await adminAgent
      .patch(`/api/admin/members/${member.id}`)
      .send({ is_active: false });
    expect(lockRes.status).toBe(200);
    expect((await bobAgent.get('/api/auth/me')).status).toBe(401);

    // Admin health endpoint returns 15-minute stats.
    const healthRes = await adminAgent.get('/api/admin/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body).toHaveProperty('p95LatencyMs');
    expect(healthRes.body).toHaveProperty('memory.rssMb');
  });
});
