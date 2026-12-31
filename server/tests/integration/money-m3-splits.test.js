import crypto from 'node:crypto';
import pino from 'pino';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createLogger } from '../../src/logger.js';
import { createUser, loginAgent, resetDatabase, setupTestContext } from './helpers.js';

describe('Phase M3 SplitMoney API & privacy integration', () => {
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

  it('rejects unauthenticated access to /api/splits/groups with 401', async () => {
    const res = await request(ctx.app).get('/api/splits/groups');
    expect(res.status).toBe(401);
  });

  it('creates a group with creator UPI + guests, adds a guest, hashes invite token, rejects expired invites, and lets a second user join', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'split_owner', name: 'Asha' });
    await createUser(ctx.pool, ctx.config, { username: 'split_joiner', name: 'Rohan' });
    const { agent: owner } = await loginAgent(ctx.app, 'split_owner');
    const { agent: joiner } = await loginAgent(ctx.app, 'split_joiner');

    const createRes = await owner.post('/api/splits/groups').send({
      name: 'Goa Trip',
      upi_id: 'asha@okaxis',
      members: [{ display_name: 'Dev Guest', upi_id: 'dev@ybl' }],
    });
    expect(createRes.status).toBe(201);
    expect(createRes.body.group.name).toBe('Goa Trip');
    expect(createRes.body.members).toHaveLength(2);
    expect(createRes.body.members[0]).toMatchObject({
      display_name: 'Asha',
      upi_id: 'asha@okaxis',
    });
    expect(createRes.body.members[1]).toMatchObject({
      user_id: null,
      display_name: 'Dev Guest',
      upi_id: 'dev@ybl',
    });

    const groupId = createRes.body.group.id;

    const addMemberRes = await owner.post(`/api/splits/groups/${groupId}/members`).send({
      display_name: 'Meera Guest',
      upi_id: 'meera@icici',
    });
    expect(addMemberRes.status).toBe(201);
    expect(addMemberRes.body.member).toMatchObject({
      group_id: groupId,
      user_id: null,
      display_name: 'Meera Guest',
      upi_id: 'meera@icici',
    });

    const inviteRes = await owner.post(`/api/splits/groups/${groupId}/invite`).send({});
    expect(inviteRes.status).toBe(200);
    const { inviteCode } = inviteRes.body;
    expect(typeof inviteCode).toBe('string');
    expect(inviteCode.length).toBeGreaterThanOrEqual(8);

    const dbGroup = await ctx.pool.query(
      `SELECT invite_token_hash, invite_expires_at FROM split_groups WHERE id = $1`,
      [groupId],
    );
    const storedHash = dbGroup.rows[0].invite_token_hash;
    const expectedHash = crypto.createHash('sha256').update(inviteCode).digest('hex');
    expect(storedHash).toMatch(/^[a-f0-9]{64}$/);
    expect(storedHash).not.toBe(inviteCode);
    expect(storedHash).toBe(expectedHash);

    // Expire the invite and verify join returns 404
    await ctx.pool.query(
      `UPDATE split_groups SET invite_expires_at = now() - interval '1 hour' WHERE id = $1`,
      [groupId],
    );
    const expiredJoin = await joiner.post('/api/splits/join').send({
      inviteCode,
      upi_id: 'rohan@okhdfcbank',
    });
    expect(expiredJoin.status).toBe(404);

    // Generate a fresh invite and verify joiner joins cleanly
    const freshInviteRes = await owner.post(`/api/splits/groups/${groupId}/invite`).send({});
    expect(freshInviteRes.status).toBe(200);

    const joinRes = await joiner.post('/api/splits/join').send({
      inviteCode: freshInviteRes.body.inviteCode,
      display_name: 'Rohan K',
      upi_id: 'rohan@okhdfcbank',
    });
    expect(joinRes.status).toBe(200);
    expect(joinRes.body.alreadyMember).toBe(false);
    expect(joinRes.body.group.id).toBe(groupId);
    expect(joinRes.body.member).toMatchObject({
      group_id: groupId,
      display_name: 'Rohan K',
      upi_id: 'rohan@okhdfcbank',
    });

    const detailRes = await joiner.get(`/api/splits/groups/${groupId}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.members).toHaveLength(4);
  });

  it('tracks equal, exact, and percent expenses, simplifiedDebts with upiUri, summary, counterparties, settlements, and deletions', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'm3_alice', name: 'Alice' });
    await createUser(ctx.pool, ctx.config, { username: 'm3_bob', name: 'Bob' });
    const { agent: alice } = await loginAgent(ctx.app, 'm3_alice');
    const { agent: bob } = await loginAgent(ctx.app, 'm3_bob');

    // Group 1: Alice + Bob + Guest Cara
    const g1Res = await alice.post('/api/splits/groups').send({
      name: 'Coorg Stay',
      upi_id: 'alice@okaxis',
      members: [{ display_name: 'Cara', upi_id: 'cara@okicici' }],
    });
    expect(g1Res.status).toBe(201);
    const group1Id = g1Res.body.group.id;
    const aliceMemberId = g1Res.body.members[0].id;
    const caraMemberId = g1Res.body.members[1].id;

    const inv1 = await alice.post(`/api/splits/groups/${group1Id}/invite`).send({});
    const bobJoin = await bob.post('/api/splits/join').send({
      inviteCode: inv1.body.inviteCode,
      upi_id: 'bob@ybl',
    });
    const bobMemberId = bobJoin.body.member.id;

    // 1. Equal split: 9000 paise (Rs 90) paid by Alice across all 3 -> 3000 each
    const expEqual = await alice.post(`/api/splits/groups/${group1Id}/expenses`).send({
      title: 'Breakfast',
      amount_paise: 9000,
      paid_by_member_id: aliceMemberId,
      split_type: 'equal',
      spent_on: '2026-12-20',
    });
    expect(expEqual.status).toBe(201);
    expect(expEqual.body.expense.shares_json).toEqual({
      [aliceMemberId]: 3000,
      [caraMemberId]: 3000,
      [bobMemberId]: 3000,
    });

    // 2. Exact split: 3000 paise (Rs 30) paid by Bob (Alice: 1000, Bob: 0, Cara: 2000)
    const expExact = await bob.post(`/api/splits/groups/${group1Id}/expenses`).send({
      title: 'Snacks',
      amount_paise: 3000,
      paid_by_member_id: bobMemberId,
      split_type: 'exact',
      exact_shares_paise: {
        [aliceMemberId]: 1000,
        [bobMemberId]: 0,
        [caraMemberId]: 2000,
      },
      spent_on: '2026-12-20',
    });
    expect(expExact.status).toBe(201);

    // 3. Percent split: 10000 paise (Rs 100) paid by Alice (Alice: 50%, Bob: 25%, Cara: 25%)
    const expPercent = await alice.post(`/api/splits/groups/${group1Id}/expenses`).send({
      title: 'Cab Ride',
      amount_paise: 10000,
      paid_by_member_id: aliceMemberId,
      split_type: 'percent',
      percent_shares: {
        [aliceMemberId]: 50,
        [bobMemberId]: 25,
        [caraMemberId]: 25,
      },
      spent_on: '2026-12-21',
    });
    expect(expPercent.status).toBe(201);
    expect(expPercent.body.expense.shares_json).toEqual({
      [aliceMemberId]: 5000,
      [bobMemberId]: 2500,
      [caraMemberId]: 2500,
    });

    // Totals in Group 1:
    // Alice: paid 19000, share 3000+1000+5000=9000 -> +10000
    // Bob: paid 3000, share 3000+0+2500=5500 -> -2500
    // Cara: paid 0, share 3000+2000+2500=7500 -> -7500
    const g1Detail = await alice.get(`/api/splits/groups/${group1Id}`);
    expect(g1Detail.status).toBe(200);
    expect(g1Detail.body.balances).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ memberId: aliceMemberId, netPaise: 10000 }),
        expect.objectContaining({ memberId: bobMemberId, netPaise: -2500 }),
        expect.objectContaining({ memberId: caraMemberId, netPaise: -7500 }),
      ]),
    );
    expect(g1Detail.body.simplifiedDebts).toEqual([
      expect.objectContaining({
        fromMemberId: caraMemberId,
        toMemberId: aliceMemberId,
        amountPaise: 7500,
        upiUri: 'upi://pay?pa=alice%40okaxis&pn=Alice&am=75.00&cu=INR&tn=Coorg%20Stay%20settle',
      }),
      expect.objectContaining({
        fromMemberId: bobMemberId,
        toMemberId: aliceMemberId,
        amountPaise: 2500,
        upiUri: 'upi://pay?pa=alice%40okaxis&pn=Alice&am=25.00&cu=INR&tn=Coorg%20Stay%20settle',
      }),
    ]);

    // Group 2 where Alice owes Bob 1500 paise so summary has both you_owe_paise & owed_to_you_paise
    const g2Res = await bob.post('/api/splits/groups').send({
      name: 'Coffee Club',
      upi_id: 'bob@ybl',
    });
    const group2Id = g2Res.body.group.id;
    const g2BobMemberId = g2Res.body.members[0].id;
    const inv2 = await bob.post(`/api/splits/groups/${group2Id}/invite`).send({});
    await alice.post('/api/splits/join').send({
      inviteCode: inv2.body.inviteCode,
      upi_id: 'alice@okaxis',
    });
    await bob.post(`/api/splits/groups/${group2Id}/expenses`).send({
      title: 'Filter Coffee',
      amount_paise: 3000,
      paid_by_member_id: g2BobMemberId,
      split_type: 'equal',
    });

    const listRes = await alice.get('/api/splits/groups');
    expect(listRes.status).toBe(200);
    expect(listRes.body.summary).toEqual({
      you_owe_paise: 1500,
      owed_to_you_paise: 10000,
      net_paise: 8500,
    });
    // Bob is +2500 in Group 1 and -1500 in Group 2 => net +1000 across groups; Cara is +7500
    expect(listRes.body.counterparties).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ displayName: 'Cara', netPaise: 7500 }),
        expect.objectContaining({ displayName: 'Bob', netPaise: 1000 }),
      ]),
    );

    // Record a settlement: Cara pays Alice 5000 paise in Group 1
    const stlRes = await alice.post(`/api/splits/groups/${group1Id}/settlements`).send({
      from_member_id: caraMemberId,
      to_member_id: aliceMemberId,
      amount_paise: 5000,
      settled_on: '2026-12-22',
    });
    expect(stlRes.status).toBe(201);
    expect(stlRes.body.settlement.amount_paise).toBe(5000);

    const afterStl = await alice.get(`/api/splits/groups/${group1Id}`);
    expect(afterStl.status).toBe(200);
    expect(afterStl.body.simplifiedDebts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          fromMemberId: bobMemberId,
          toMemberId: aliceMemberId,
          amountPaise: 2500,
        }),
        expect.objectContaining({
          fromMemberId: caraMemberId,
          toMemberId: aliceMemberId,
          amountPaise: 2500,
        }),
      ]),
    );

    // Delete the exact expense (Snacks: 3000 paid by Bob -> Alice 1000, Cara 2000)
    const delRes = await alice.delete(
      `/api/splits/groups/${group1Id}/expenses/${expExact.body.expense.id}`,
    );
    expect(delRes.status).toBe(204);

    // New balances after deleting Snacks (with 5000 settlement kept):
    // Alice: paid 19000, share 8000, settled -5000 => +6000
    // Bob: paid 0, share 5500 => -5500
    // Cara: paid 0, share 5500, settled +5000 => -500
    const afterDel = await alice.get(`/api/splits/groups/${group1Id}`);
    expect(afterDel.status).toBe(200);
    expect(afterDel.body.balances).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ memberId: aliceMemberId, netPaise: 6000 }),
        expect.objectContaining({ memberId: bobMemberId, netPaise: -5500 }),
        expect.objectContaining({ memberId: caraMemberId, netPaise: -500 }),
      ]),
    );
    expect(afterDel.body.simplifiedDebts).toEqual([
      expect.objectContaining({
        fromMemberId: bobMemberId,
        toMemberId: aliceMemberId,
        amountPaise: 5500,
      }),
      expect.objectContaining({
        fromMemberId: caraMemberId,
        toMemberId: aliceMemberId,
        amountPaise: 500,
      }),
    ]);
  });

  it('enforces strict cross-user 404 isolation on every group-scoped route', async () => {
    await createUser(ctx.pool, ctx.config, { username: 'iso_owner', name: 'Owner' });
    await createUser(ctx.pool, ctx.config, { username: 'iso_outsider', name: 'Outsider' });
    const { agent: owner } = await loginAgent(ctx.app, 'iso_owner');
    const { agent: outsider } = await loginAgent(ctx.app, 'iso_outsider');

    const groupRes = await owner.post('/api/splits/groups').send({
      name: 'Private Group',
      upi_id: 'owner@okaxis',
      members: [{ display_name: 'Guest Friend', upi_id: 'guest@okaxis' }],
    });
    expect(groupRes.status).toBe(201);
    const groupId = groupRes.body.group.id;
    const ownerMemberId = groupRes.body.members[0].id;
    const guestMemberId = groupRes.body.members[1].id;

    const expRes = await owner.post(`/api/splits/groups/${groupId}/expenses`).send({
      title: 'Private Expense',
      amount_paise: 2000,
      paid_by_member_id: ownerMemberId,
      split_type: 'equal',
    });
    expect(expRes.status).toBe(201);
    const expenseId = expRes.body.expense.id;

    const getRes = await outsider.get(`/api/splits/groups/${groupId}`);
    expect(getRes.status).toBe(404);

    const addMemberRes = await outsider.post(`/api/splits/groups/${groupId}/members`).send({
      display_name: 'Intruder',
      upi_id: 'intruder@ybl',
    });
    expect(addMemberRes.status).toBe(404);

    const inviteRes = await outsider.post(`/api/splits/groups/${groupId}/invite`).send({});
    expect(inviteRes.status).toBe(404);

    const addExpenseRes = await outsider.post(`/api/splits/groups/${groupId}/expenses`).send({
      title: 'Hijack',
      amount_paise: 1000,
      paid_by_member_id: ownerMemberId,
      split_type: 'equal',
    });
    expect(addExpenseRes.status).toBe(404);

    const delExpenseRes = await outsider.delete(
      `/api/splits/groups/${groupId}/expenses/${expenseId}`,
    );
    expect(delExpenseRes.status).toBe(404);

    const settleRes = await outsider.post(`/api/splits/groups/${groupId}/settlements`).send({
      from_member_id: guestMemberId,
      to_member_id: ownerMemberId,
      amount_paise: 500,
    });
    expect(settleRes.status).toBe(404);
  });

  it('redacts req.body.upiId and top-level upiId fields via Pino createLogger()', () => {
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
          upiId: 'secret.top@okaxis',
          req: { body: { upiId: 'secret.body@ybl', display_name: 'Visible Name' } },
        },
        'split request audit',
      );
    } finally {
      stream.write = origWrite;
    }

    expect(chunks).toHaveLength(1);
    const parsed = JSON.parse(chunks[0]);
    expect(parsed.upiId).toBe('[REDACTED]');
    expect(parsed.req.body.upiId).toBe('[REDACTED]');
    expect(parsed.req.body.display_name).toBe('Visible Name');
    expect(chunks[0]).not.toContain('secret.top@okaxis');
    expect(chunks[0]).not.toContain('secret.body@ybl');
  });
});
