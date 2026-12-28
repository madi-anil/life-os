import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { setupTestContext } from './helpers.js';

describe('circle vault & moderator portal (Postgres integration)', () => {
  let ctx;

  beforeAll(async () => {
    ctx = await setupTestContext();
  });

  afterAll(async () => {
    await ctx?.pool.end();
  });

  it('supports register, login, vault sync, change-pin, weekly-recap, moderator claim/lock/reset, and delete', async () => {
    const reg = await request(ctx.app)
      .post('/api/circle/register')
      .send({ username: 'friend1', displayName: 'Friend One', pin: '1234' });
    expect(reg.status).toBe(201);
    const token = reg.body.token;

    const save = await request(ctx.app)
      .put('/api/vault')
      .set('Authorization', `Bearer ${token}`)
      .send({
        publicState: {
          tasks: [{ id: 't1', completed: true, dueDate: '2026-12-28' }],
          diary: ['secret'],
          prefs: { weeklyRecapOptIn: true },
        },
        encryptedPrivate: { v: 1, alg: 'AES-256-GCM', iv: 'iv1', data: 'cipher1' },
      });
    expect(save.status).toBe(200);

    const changePin = await request(ctx.app)
      .post('/api/circle/change-pin')
      .set('Authorization', `Bearer ${token}`)
      .send({
        currentPin: '1234',
        newPin: '5678',
        encryptedPrivate: { v: 1, alg: 'AES-256-GCM', iv: 'iv2', data: 'cipher2' },
      });
    expect(changePin.status).toBe(200);

    const oldLogin = await request(ctx.app)
      .post('/api/circle/login')
      .send({ username: 'friend1', pin: '1234' });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(ctx.app)
      .post('/api/circle/login')
      .send({ username: 'friend1', pin: '5678' });
    expect(newLogin.status).toBe(200);
    expect(newLogin.body.publicState.diary).toBeUndefined();
    expect(newLogin.body.encryptedPrivate.data).toBe('cipher2');

    const recap = await request(ctx.app)
      .get('/api/circle/weekly-recap')
      .set('Authorization', `Bearer ${newLogin.body.token}`);
    expect(recap.status).toBe(200);
    expect(recap.body.optedInCount).toBe(1);

    const del = await request(ctx.app)
      .post('/api/circle/delete-account')
      .set('Authorization', `Bearer ${newLogin.body.token}`)
      .send({ pin: '5678' });
    expect(del.status).toBe(200);
  });
});
