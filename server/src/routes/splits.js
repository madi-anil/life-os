import crypto from 'node:crypto';
import { Router } from 'express';
import {
  DEFAULT_TIMEZONE,
  buildUpiPaymentUri,
  computeGroupBalances,
  computeSharesPaise,
  fromPaise,
  simplifyDebts,
  splitExpenseCreateSchema,
  splitGroupCreateSchema,
  splitJoinSchema,
  splitMemberAddSchema,
  splitSettlementCreateSchema,
  toPaise,
  todayInTz,
  uuidSchema,
} from '@life-os/shared';
import { withTransaction } from '../db.js';
import { AppError, validate } from '../middleware/errors.js';

export async function assertGroupMember(poolOrClient, groupId, userId) {
  const { rows } = await poolOrClient.query(
    `SELECT id, group_id, user_id, display_name, upi_id, created_at
     FROM split_group_members
     WHERE group_id = $1 AND user_id = $2`,
    [groupId, userId],
  );
  if (!rows[0]) {
    throw new AppError(404, 'Split group not found');
  }
  return rows[0];
}

function formatGroup(row) {
  return {
    id: row.id,
    name: row.name,
    created_by: row.created_by,
    invite_expires_at: row.invite_expires_at ?? null,
    created_at: row.created_at,
  };
}

function formatMember(row) {
  return {
    id: row.id,
    group_id: row.group_id,
    user_id: row.user_id ?? null,
    display_name: row.display_name,
    upi_id: row.upi_id ?? null,
    created_at: row.created_at,
  };
}

function formatExpense(row) {
  const amountPaise = Number(row.amount_paise);
  return {
    id: row.id,
    group_id: row.group_id,
    created_by: row.created_by,
    paid_by_member_id: row.paid_by_member_id,
    title: row.title,
    amount_paise: amountPaise,
    amount: fromPaise(amountPaise),
    split_type: row.split_type,
    shares_json: row.shares_json,
    spent_on: row.spent_on,
    created_at: row.created_at,
  };
}

function formatSettlement(row) {
  const amountPaise = Number(row.amount_paise);
  return {
    id: row.id,
    group_id: row.group_id,
    from_member_id: row.from_member_id,
    to_member_id: row.to_member_id,
    amount_paise: amountPaise,
    amount: fromPaise(amountPaise),
    settled_on: row.settled_on,
    created_by: row.created_by,
    created_at: row.created_at,
  };
}

function hashInviteCode(inviteCode) {
  return crypto.createHash('sha256').update(String(inviteCode)).digest('hex');
}

export function createSplitsRouter({ pool, config, requireAuth }) {
  const router = Router();
  const timeZone = config?.timeZone || DEFAULT_TIMEZONE;
  if (requireAuth) {
    router.use(requireAuth);
  }

  router.get('/groups', async (req, res) => {
    const { rows: groupRows } = await pool.query(
      `SELECT g.id, g.name, g.created_by, g.invite_expires_at, g.created_at,
              m.id AS my_member_id
       FROM split_groups g
       JOIN split_group_members m ON m.group_id = g.id AND m.user_id = $1
       ORDER BY g.created_at DESC, g.id DESC`,
      [req.user.id],
    );

    if (groupRows.length === 0) {
      return res.json({
        groups: [],
        counterparties: [],
        summary: { you_owe_paise: 0, owed_to_you_paise: 0, net_paise: 0 },
      });
    }

    const groupIds = groupRows.map((g) => g.id);

    const [membersRes, expensesRes, settlementsRes] = await Promise.all([
      pool.query(
        `SELECT id, group_id, user_id, display_name, upi_id, created_at
         FROM split_group_members
         WHERE group_id = ANY($1::uuid[])
         ORDER BY created_at ASC, id ASC`,
        [groupIds],
      ),
      pool.query(
        `SELECT id, group_id, created_by, paid_by_member_id, title, amount_paise, split_type, shares_json, spent_on, created_at
         FROM split_expenses
         WHERE group_id = ANY($1::uuid[])
         ORDER BY spent_on DESC, created_at DESC, id DESC`,
        [groupIds],
      ),
      pool.query(
        `SELECT id, group_id, from_member_id, to_member_id, amount_paise, settled_on, created_by, created_at
         FROM split_settlements
         WHERE group_id = ANY($1::uuid[])
         ORDER BY settled_on DESC, created_at DESC, id DESC`,
        [groupIds],
      ),
    ]);

    const membersByGroup = new Map();
    const expensesByGroup = new Map();
    const settlementsByGroup = new Map();

    for (const id of groupIds) {
      membersByGroup.set(id, []);
      expensesByGroup.set(id, []);
      settlementsByGroup.set(id, []);
    }

    for (const m of membersRes.rows) {
      membersByGroup.get(m.group_id)?.push(m);
    }
    for (const e of expensesRes.rows) {
      expensesByGroup.get(e.group_id)?.push(e);
    }
    for (const s of settlementsRes.rows) {
      settlementsByGroup.get(s.group_id)?.push(s);
    }

    const overallCounterpartyMap = new Map();

    const groups = groupRows.map((g) => {
      const members = membersByGroup.get(g.id) || [];
      const expenses = expensesByGroup.get(g.id) || [];
      const settlements = settlementsByGroup.get(g.id) || [];

      const memberById = new Map(members.map((m) => [m.id, m]));
      const balances = computeGroupBalances({ members, expenses, settlements });
      const simplifiedDebts = simplifyDebts(balances);

      const myBalance = balances.find((b) => b.memberId === g.my_member_id);
      const myNetPaise = myBalance ? myBalance.netPaise : 0;
      const totalSpentPaise = expenses.reduce((sum, e) => sum + Number(e.amount_paise), 0);

      const counterparties = [];
      for (const debt of simplifiedDebts) {
        let otherId = null;
        let netPaise = 0;
        if (debt.toMemberId === g.my_member_id) {
          otherId = debt.fromMemberId;
          netPaise = debt.amountPaise;
        } else if (debt.fromMemberId === g.my_member_id) {
          otherId = debt.toMemberId;
          netPaise = -debt.amountPaise;
        }
        if (!otherId) continue;

        const other = memberById.get(otherId);
        const item = {
          memberId: otherId,
          userId: other?.user_id ?? null,
          displayName: other?.display_name ?? 'Friend',
          upiId: other?.upi_id ?? null,
          netPaise,
          net: fromPaise(netPaise),
        };
        counterparties.push(item);

        const aggKey = item.userId ? `user:${item.userId}` : `member:${item.memberId}`;
        const existing = overallCounterpartyMap.get(aggKey);
        if (existing) {
          existing.netPaise += netPaise;
          existing.net = fromPaise(existing.netPaise);
          if (!existing.upiId && item.upiId) existing.upiId = item.upiId;
        } else {
          overallCounterpartyMap.set(aggKey, {
            key: aggKey,
            userId: item.userId,
            displayName: item.displayName,
            upiId: item.upiId,
            netPaise,
            net: fromPaise(netPaise),
          });
        }
      }

      return {
        ...formatGroup(g),
        member_count: members.length,
        total_spent_paise: totalSpentPaise,
        total_spent: fromPaise(totalSpentPaise),
        my_member_id: g.my_member_id,
        myNetPaise,
        my_net_paise: myNetPaise,
        net_paise: myNetPaise,
        my_net: fromPaise(myNetPaise),
        counterparties,
      };
    });

    const overallCounterparties = [...overallCounterpartyMap.values()].filter(
      (c) => c.netPaise !== 0,
    );

    let youOwePaise = 0;
    let owedToYouPaise = 0;
    for (const g of groups) {
      if (g.myNetPaise < 0) youOwePaise += Math.abs(g.myNetPaise);
      else if (g.myNetPaise > 0) owedToYouPaise += g.myNetPaise;
    }

    return res.json({
      groups,
      counterparties: overallCounterparties,
      summary: {
        you_owe_paise: youOwePaise,
        owed_to_you_paise: owedToYouPaise,
        net_paise: owedToYouPaise - youOwePaise,
      },
    });
  });

  router.post('/groups', async (req, res) => {
    const body = validate(splitGroupCreateSchema, req.body || {});

    const result = await withTransaction(pool, async (client) => {
      const { rows: groupRows } = await client.query(
        `INSERT INTO split_groups (name, created_by)
         VALUES ($1, $2)
         RETURNING id, name, created_by, invite_expires_at, created_at`,
        [body.name, req.user.id],
      );
      const group = groupRows[0];

      const creatorUpi = body.upi_id ?? body.your_upi_id ?? null;
      const creatorDisplayName = body.display_name || req.user.name;
      const { rows: creatorRows } = await client.query(
        `INSERT INTO split_group_members (group_id, user_id, display_name, upi_id)
         VALUES ($1, $2, $3, $4)
         RETURNING id, group_id, user_id, display_name, upi_id, created_at`,
        [group.id, req.user.id, creatorDisplayName, creatorUpi],
      );

      const members = [formatMember(creatorRows[0])];

      for (const friend of body.members) {
        const { rows: friendRows } = await client.query(
          `INSERT INTO split_group_members (group_id, user_id, display_name, upi_id)
           VALUES ($1, NULL, $2, $3)
           RETURNING id, group_id, user_id, display_name, upi_id, created_at`,
          [group.id, friend.display_name, friend.upi_id ?? null],
        );
        members.push(formatMember(friendRows[0]));
      }

      return {
        group: formatGroup(group),
        members,
      };
    });

    return res.status(201).json(result);
  });

  router.get('/groups/:id', async (req, res) => {
    const groupId = validate(uuidSchema, req.params.id);
    const myMembership = await assertGroupMember(pool, groupId, req.user.id);

    const [groupRes, membersRes, expensesRes, settlementsRes] = await Promise.all([
      pool.query(
        `SELECT id, name, created_by, invite_expires_at, created_at
         FROM split_groups
         WHERE id = $1`,
        [groupId],
      ),
      pool.query(
        `SELECT id, group_id, user_id, display_name, upi_id, created_at
         FROM split_group_members
         WHERE group_id = $1
         ORDER BY created_at ASC, id ASC`,
        [groupId],
      ),
      pool.query(
        `SELECT id, group_id, created_by, paid_by_member_id, title, amount_paise, split_type, shares_json, spent_on, created_at
         FROM split_expenses
         WHERE group_id = $1
         ORDER BY spent_on DESC, created_at DESC, id DESC`,
        [groupId],
      ),
      pool.query(
        `SELECT id, group_id, from_member_id, to_member_id, amount_paise, settled_on, created_by, created_at
         FROM split_settlements
         WHERE group_id = $1
         ORDER BY settled_on DESC, created_at DESC, id DESC`,
        [groupId],
      ),
    ]);

    if (!groupRes.rows[0]) {
      throw new AppError(404, 'Split group not found');
    }

    const members = membersRes.rows.map(formatMember);
    const expenses = expensesRes.rows.map(formatExpense);
    const settlements = settlementsRes.rows.map(formatSettlement);

    const memberById = new Map(members.map((m) => [m.id, m]));
    const balances = computeGroupBalances({ members, expenses, settlements });
    const rawDebts = simplifyDebts(balances);
    const groupName = groupRes.rows[0].name;

    const simplifiedDebts = rawDebts.map((debt) => {
      const fromMember = memberById.get(debt.fromMemberId);
      const toMember = memberById.get(debt.toMemberId);
      const amountRupees = fromPaise(debt.amountPaise);
      const fromDisplayName = fromMember?.display_name ?? 'Friend';
      const toDisplayName = toMember?.display_name ?? 'Friend';
      const toUpiId = toMember?.upi_id ?? null;
      const upiUri = toUpiId
        ? buildUpiPaymentUri({
            upiId: toUpiId,
            payeeName: toDisplayName,
            amountRupees,
            note: `${groupName} settle`,
          })
        : null;
      return {
        ...debt,
        from_member_id: debt.fromMemberId,
        to_member_id: debt.toMemberId,
        amount_paise: debt.amountPaise,
        amount: amountRupees,
        fromDisplayName,
        toDisplayName,
        from_name: fromDisplayName,
        to_name: toDisplayName,
        toUpiId,
        to_upi_id: toUpiId,
        upiUri,
      };
    });

    return res.json({
      group: formatGroup(groupRes.rows[0]),
      myMemberId: myMembership.id,
      members,
      expenses,
      settlements,
      balances,
      simplifiedDebts,
      simplified_debts: simplifiedDebts,
    });
  });

  router.post('/groups/:id/members', async (req, res) => {
    const groupId = validate(uuidSchema, req.params.id);
    const body = validate(splitMemberAddSchema, req.body || {});
    await assertGroupMember(pool, groupId, req.user.id);

    const { rows } = await pool.query(
      `INSERT INTO split_group_members (group_id, user_id, display_name, upi_id)
       VALUES ($1, NULL, $2, $3)
       RETURNING id, group_id, user_id, display_name, upi_id, created_at`,
      [groupId, body.display_name, body.upi_id ?? null],
    );

    return res.status(201).json({ member: formatMember(rows[0]) });
  });

  router.post('/groups/:id/invite', async (req, res) => {
    const groupId = validate(uuidSchema, req.params.id);
    await assertGroupMember(pool, groupId, req.user.id);

    const inviteCode = crypto.randomBytes(12).toString('base64url');
    const tokenHash = hashInviteCode(inviteCode);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const { rowCount } = await pool.query(
      `UPDATE split_groups
       SET invite_token_hash = $1,
           invite_expires_at = $2
       WHERE id = $3`,
      [tokenHash, expiresAt, groupId],
    );

    if (rowCount === 0) {
      throw new AppError(404, 'Split group not found');
    }

    return res.json({
      inviteCode,
      expiresAt: expiresAt.toISOString(),
      invite_code: inviteCode,
      expires_at: expiresAt.toISOString(),
    });
  });

  router.post('/join', async (req, res) => {
    const body = validate(splitJoinSchema, req.body || {});
    const tokenHash = hashInviteCode(body.inviteCode);

    const result = await withTransaction(pool, async (client) => {
      const { rows: groupRows } = await client.query(
        `SELECT id, name, created_by, invite_expires_at, created_at
         FROM split_groups
         WHERE invite_token_hash = $1
         FOR UPDATE`,
        [tokenHash],
      );
      const group = groupRows[0];
      if (
        !group ||
        !group.invite_expires_at ||
        new Date(group.invite_expires_at).getTime() <= Date.now()
      ) {
        throw new AppError(404, 'Invite code is invalid or has expired');
      }

      const { rows: existingRows } = await client.query(
        `SELECT id, group_id, user_id, display_name, upi_id, created_at
         FROM split_group_members
         WHERE group_id = $1 AND user_id = $2`,
        [group.id, req.user.id],
      );

      if (existingRows[0]) {
        return {
          group: formatGroup(group),
          member: formatMember(existingRows[0]),
          alreadyMember: true,
        };
      }

      const displayName = body.display_name || req.user.name;
      const { rows: insertedRows } = await client.query(
        `INSERT INTO split_group_members (group_id, user_id, display_name, upi_id)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (group_id, user_id) WHERE user_id IS NOT NULL DO NOTHING
         RETURNING id, group_id, user_id, display_name, upi_id, created_at`,
        [group.id, req.user.id, displayName, body.upi_id ?? null],
      );

      return {
        group: formatGroup(group),
        member: insertedRows[0] ? formatMember(insertedRows[0]) : null,
        alreadyMember: false,
      };
    });

    return res.json(result);
  });

  router.post('/groups/:id/expenses', async (req, res) => {
    const groupId = validate(uuidSchema, req.params.id);
    const body = validate(splitExpenseCreateSchema, req.body || {});
    await assertGroupMember(pool, groupId, req.user.id);

    const { rows: memberRows } = await pool.query(
      `SELECT id
       FROM split_group_members
       WHERE group_id = $1
       ORDER BY created_at ASC, id ASC`,
      [groupId],
    );
    const groupMemberIds = memberRows.map((m) => m.id);
    const groupMemberSet = new Set(groupMemberIds);

    if (!groupMemberSet.has(body.paid_by_member_id)) {
      throw new AppError(400, 'Payer must belong to this split group');
    }

    let participantIds = groupMemberIds;
    let exactSharesPaise;
    let percentShares = body.percent_shares;

    if (body.shares) {
      const seen = new Set();
      participantIds = [];
      for (const item of body.shares) {
        if (!groupMemberSet.has(item.member_id)) {
          throw new AppError(400, 'All split participants must belong to this group');
        }
        if (seen.has(item.member_id)) {
          throw new AppError(400, 'Duplicate participant in shares');
        }
        seen.add(item.member_id);
        participantIds.push(item.member_id);
      }

      if (body.split_type === 'exact') {
        exactSharesPaise = {};
        for (const item of body.shares) {
          exactSharesPaise[item.member_id] = item.amount_paise ?? 0;
        }
      } else if (body.split_type === 'percent') {
        percentShares = {};
        for (const item of body.shares) {
          percentShares[item.member_id] = item.percent ?? 0;
        }
      }
    } else if (body.member_ids) {
      const seen = new Set();
      for (const memberId of body.member_ids) {
        if (!groupMemberSet.has(memberId)) {
          throw new AppError(400, 'All split participants must belong to this group');
        }
        if (seen.has(memberId)) {
          throw new AppError(400, 'Duplicate participant in member_ids');
        }
        seen.add(memberId);
      }
      participantIds = body.member_ids;
    }

    if (!body.shares && body.split_type === 'exact') {
      if (body.exact_shares_paise) {
        for (const memberId of Object.keys(body.exact_shares_paise)) {
          if (!groupMemberSet.has(memberId)) {
            throw new AppError(400, 'All exact share members must belong to this group');
          }
        }
        exactSharesPaise = body.exact_shares_paise;
      } else if (body.exact_shares) {
        exactSharesPaise = {};
        for (const [memberId, rupeeVal] of Object.entries(body.exact_shares)) {
          if (!groupMemberSet.has(memberId)) {
            throw new AppError(400, 'All exact share members must belong to this group');
          }
          exactSharesPaise[memberId] = Math.round(Number(rupeeVal) * 100);
        }
      }
    }

    if (!body.shares && body.split_type === 'percent' && body.percent_shares) {
      for (const memberId of Object.keys(body.percent_shares)) {
        if (!groupMemberSet.has(memberId)) {
          throw new AppError(400, 'All percent share members must belong to this group');
        }
      }
    }

    let amountPaise;
    let sharesJson;
    try {
      amountPaise = body.amount_paise ?? toPaise(body.amount);
      sharesJson = computeSharesPaise({
        amountPaise,
        splitType: body.split_type,
        memberIds: participantIds,
        exactSharesPaise,
        percentShares,
      });
    } catch (err) {
      throw new AppError(400, err.message);
    }

    const spentOn = body.spent_on || todayInTz(new Date(), timeZone);

    const { rows } = await pool.query(
      `INSERT INTO split_expenses (group_id, created_by, paid_by_member_id, title, amount_paise, split_type, shares_json, spent_on)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::date)
       RETURNING id, group_id, created_by, paid_by_member_id, title, amount_paise, split_type, shares_json, spent_on, created_at`,
      [
        groupId,
        req.user.id,
        body.paid_by_member_id,
        body.title,
        amountPaise,
        body.split_type,
        JSON.stringify(sharesJson),
        spentOn,
      ],
    );

    return res.status(201).json({ expense: formatExpense(rows[0]) });
  });

  router.delete('/groups/:id/expenses/:expenseId', async (req, res) => {
    const groupId = validate(uuidSchema, req.params.id);
    const expenseId = validate(uuidSchema, req.params.expenseId);
    await assertGroupMember(pool, groupId, req.user.id);

    const { rowCount } = await pool.query(
      `DELETE FROM split_expenses
       WHERE id = $1 AND group_id = $2`,
      [expenseId, groupId],
    );

    if (rowCount === 0) {
      throw new AppError(404, 'Split expense not found');
    }

    return res.status(204).end();
  });

  router.post('/groups/:id/settlements', async (req, res) => {
    const groupId = validate(uuidSchema, req.params.id);
    const body = validate(splitSettlementCreateSchema, req.body || {});
    await assertGroupMember(pool, groupId, req.user.id);

    const { rows: memberRows } = await pool.query(
      `SELECT id
       FROM split_group_members
       WHERE group_id = $1 AND id = ANY($2::uuid[])`,
      [groupId, [body.from_member_id, body.to_member_id]],
    );

    if (memberRows.length !== 2) {
      throw new AppError(400, 'Both settlement members must belong to this split group');
    }

    const amountPaise = body.amount_paise ?? toPaise(body.amount);
    const settledOn = body.settled_on || todayInTz(new Date(), timeZone);

    const { rows } = await pool.query(
      `INSERT INTO split_settlements (group_id, from_member_id, to_member_id, amount_paise, settled_on, created_by)
       VALUES ($1, $2, $3, $4, $5::date, $6)
       RETURNING id, group_id, from_member_id, to_member_id, amount_paise, settled_on, created_by, created_at`,
      [groupId, body.from_member_id, body.to_member_id, amountPaise, settledOn, req.user.id],
    );

    return res.status(201).json({ settlement: formatSettlement(rows[0]) });
  });

  return router;
}
