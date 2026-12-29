import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  VIBE_PERSONALITIES,
  buildPresenceNudge,
  daysUntilImportantDay,
  firstGap,
  getAbsenceTier,
  isInQuietHours,
  pickVibeMessage,
  runLate,
  settleBlocks,
} from '@life-os/shared';
import { AppError, createErrorHandler } from '../../src/middleware/errors.js';
import { createImportantDaysRouter } from '../../src/routes/importantDays.js';

function createMockImportantDaysPool(initialRows = []) {
  let nextId =
    initialRows.reduce((max, row) => Math.max(max, Number(row.id) || 0), 0) + 1;
  const rows = initialRows.map((row) => ({ ...row }));

  return {
    rows,
    async query(sql, params = []) {
      const q = sql.replace(/\s+/g, ' ').trim();

      if (q.startsWith('SELECT') && q.includes('FROM important_days WHERE user_id = $1')) {
        const filtered = rows
          .filter((r) => r.user_id === params[0])
          .map(({ user_id: _u, ...pub }) => ({ ...pub }));
        return { rows: filtered, rowCount: filtered.length };
      }

      if (q.startsWith('INSERT INTO important_days')) {
        const row = {
          id: nextId++,
          user_id: params[0],
          title: params[1],
          day_date: params[2],
          recurring_yearly: Boolean(params[3]),
          category: params[4],
          note: params[5],
          custom_nudge: params[6],
          created_at: new Date().toISOString(),
        };
        rows.push(row);
        const { user_id: _u, ...pub } = row;
        return { rows: [{ ...pub }], rowCount: 1 };
      }

      if (q.startsWith('UPDATE important_days SET')) {
        const id = params[params.length - 2];
        const userId = params[params.length - 1];
        const target = rows.find((r) => r.id === id && r.user_id === userId);
        if (!target) return { rows: [], rowCount: 0 };

        const setClause = q.match(/^UPDATE important_days SET (.+) WHERE /)?.[1] ?? '';
        const assignments = setClause.split(',').map((part) => part.trim());
        let idx = 0;
        for (const assign of assignments) {
          if (assign.startsWith('title =')) target.title = params[idx++];
          else if (assign.startsWith('day_date =')) target.day_date = params[idx++];
          else if (assign.startsWith('recurring_yearly =')) target.recurring_yearly = params[idx++];
          else if (assign.startsWith('category =')) target.category = params[idx++];
          else if (assign.startsWith('note =')) target.note = params[idx++];
          else if (assign.startsWith('custom_nudge =')) target.custom_nudge = params[idx++];
        }
        const { user_id: _u, ...pub } = target;
        return { rows: [{ ...pub }], rowCount: 1 };
      }

      if (q.startsWith('DELETE FROM important_days WHERE id = $1 AND user_id = $2')) {
        const [id, userId] = params;
        const pos = rows.findIndex((r) => r.id === id && r.user_id === userId);
        if (pos === -1) return { rows: [], rowCount: 0 };
        rows.splice(pos, 1);
        return { rows: [], rowCount: 1 };
      }

      throw new Error(`Unexpected SQL in mock important_days pool: ${q}`);
    },
  };
}

function buildImportantDaysApp(pool, timeZone = 'Asia/Kolkata') {
  const app = express();
  app.use(express.json());
  app.use(
    '/api/important-days',
    createImportantDaysRouter({
      pool,
      config: { timeZone },
      requireAuth: (req, _res, next) => {
        const userId = req.header('x-test-user');
        if (!userId) return next(new AppError(401, 'Authentication required'));
        req.user = { id: String(userId) };
        return next();
      },
    }),
  );
  app.use(createErrorHandler({ error: () => {} }));
  return app;
}

describe('Stage 5 — Day planner, Important Days & Vibe Companion', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('firstGap, settleBlocks, and runLate', () => {
    it('firstGap finds the earliest non-overlapping slot and handles bounds safely', () => {
      expect(firstGap([], 30, 540, 1260)).toBe(540);

      const blocks = [
        { startMin: 540, endMin: 600 },
        { start_min: 615, end_min: 700 },
        { startMin: 760, endMin: 820 },
      ];
      // 15-min gap at 600..615 is too small for 30 min, fits 60 min at 700..760
      expect(firstGap(blocks, 30, 540, 1260)).toBe(700);
      expect(firstGap(blocks, 15, 540, 1260)).toBe(600);

      // No gap available before untilMin
      expect(firstGap([{ startMin: 540, endMin: 600 }], 30, 540, 620)).toBeNull();
      // Invalid duration / reversed window
      expect(firstGap(blocks, -10, 540, 1260)).toBeNull();
      expect(firstGap(blocks, 60, 600, 630)).toBeNull();
      // Ignores blocks outside window and invalid entries
      expect(
        firstGap(
          [
            { startMin: 100, endMin: 200 },
            { startMin: 700, endMin: 650 },
            null,
          ],
          30,
          540,
          600,
        ),
      ).toBe(540);
    });

    it('settleBlocks never moves locked or fixed blocks and pushes unplaceable items to overflow', () => {
      const input = [
        { id: 'locked-standup', startMin: 600, endMin: 630, locked: true },
        { id: 'm1', startMin: 540, endMin: 630 }, // overlaps locked 600..630 -> must move after 630
        { id: 'm2', startMin: 630, endMin: 690 }, // pushed after m1
        { id: 'm3', startMin: 700, endMin: 760 }, // pushed past endOfDay (800) -> overflow
      ];
      const fixedBlocks = [{ id: 'fixed-lunch', startMin: 720, endMin: 750 }];
      const originalCopy = structuredClone(input);

      const { blocks, overflow } = settleBlocks(input, 540, fixedBlocks, 800);

      // Original input is never mutated
      expect(input).toEqual(originalCopy);

      // Locked block stays at exact start/end
      const locked = blocks.find((b) => b.id === 'locked-standup');
      expect(locked).toMatchObject({ startMin: 600, endMin: 630, locked: true });

      // Movables pack cleanly around locked & fixed blocks without overlap
      const m1 = blocks.find((b) => b.id === 'm1');
      const m2 = blocks.find((b) => b.id === 'm2');
      // m1 (90 min) takes 630..720; fixed 720..750 leaves 750..800 (only 50 min),
      // so both m2 (60m) and m3 (60m) overflow.
      expect(m1).toMatchObject({ startMin: 630, endMin: 720 });
      expect(m2).toBeUndefined();
      expect(overflow.map((b) => b.id)).toEqual(['m2', 'm3']);
    });

    it('settleBlocks packs subsequent movable blocks cleanly when room exists', () => {
      const input = [
        { id: 'locked-call', startMin: 600, endMin: 630, locked: true },
        { id: 'a', startMin: 540, endMin: 585 }, // 45m -> fits 540..585
        { id: 'b', startMin: 590, endMin: 650 }, // 60m -> overlaps locked 600..630 -> moves to 630..690
        { id: 'c', startMin: 660, endMin: 705 }, // 45m -> moves to 690..735
        { id: 'too-late', startMin: 720, endMin: 780 }, // 60m -> cannot fit before 760 -> overflow
      ];

      const { blocks, overflow } = settleBlocks(input, 540, [], 760);

      expect(blocks.map((b) => ({ id: b.id, s: b.startMin, e: b.endMin }))).toEqual([
        { id: 'a', s: 540, e: 585 },
        { id: 'locked-call', s: 600, e: 630 },
        { id: 'b', s: 630, e: 690 },
        { id: 'c', s: 690, e: 735 },
      ]);
      expect(overflow.map((b) => b.id)).toEqual(['too-late']);
    });

    it('runLate keeps locked blocks pinned, overflows cleanly, and snapshot restores exact starts', () => {
      const input = [
        { id: 'active', startMin: 540, endMin: 600 }, // active at nowMin=560 -> extends to 630
        { id: 'locked-sync', startMin: 630, endMin: 660, locked: true }, // pinned!
        { id: 'later-1', startMin: 660, endMin: 720 }, // shifts to 690..750
        { id: 'later-2', startMin: 720, endMin: 780 }, // pushed past 780 -> overflow
      ];
      const original = structuredClone(input);

      const { blocks, overflow, snapshot } = runLate(input, 30, 560, [], 780);

      expect(blocks.find((b) => b.id === 'active')).toMatchObject({ startMin: 540, endMin: 630 });
      expect(blocks.find((b) => b.id === 'locked-sync')).toMatchObject({
        startMin: 630,
        endMin: 660,
        locked: true,
      });
      expect(blocks.find((b) => b.id === 'later-1')).toMatchObject({ startMin: 690, endMin: 750 });
      expect(overflow.map((b) => b.id)).toEqual(['later-2']);

      // Snapshot restores exact original start/end positions
      expect(snapshot).toEqual(original);
      // Mutating returned blocks does not corrupt snapshot
      blocks[0].startMin = 999;
      expect(snapshot.find((b) => b.id === 'active').startMin).toBe(540);

      // Zero shift returns unmodified clone and empty overflow
      const zeroShift = runLate(input, 0, 560, [], 780);
      expect(zeroShift.blocks).toEqual(original);
      expect(zeroShift.overflow).toEqual([]);
      expect(zeroShift.snapshot).toEqual(original);
    });

    it('runLate never extends an active block into an upcoming locked block', () => {
      const input = [
        { id: 'active', startMin: 540, endMin: 590 },
        { id: 'locked-boss', startMin: 600, endMin: 630, locked: true },
        { id: 'after', startMin: 630, endMin: 660 },
      ];

      const { blocks, overflow } = runLate(input, 30, 550, [], 720);
      // Extended end is clamped to locked start (600) rather than 620
      expect(blocks.find((b) => b.id === 'active')).toMatchObject({ startMin: 540, endMin: 600 });
      expect(blocks.find((b) => b.id === 'locked-boss')).toMatchObject({
        startMin: 600,
        endMin: 630,
        locked: true,
      });
      expect(blocks.find((b) => b.id === 'after')).toMatchObject({ startMin: 660, endMin: 690 });
      expect(overflow).toEqual([]);
    });
  });

  describe('daysUntilImportantDay (Asia/Kolkata & leap year)', () => {
    it('handles yearly recurring MM-DD dates including Feb 29 in non-leap 2027', () => {
      expect(daysUntilImportantDay('2025-05-10', '2027-05-10', true)).toBe(0);
      expect(daysUntilImportantDay('2025-05-10', '2027-05-01', true)).toBe(9);
      // Already passed in 2027 -> wraps to 2028-05-10 (2028 is leap year -> 365 days)
      expect(daysUntilImportantDay('2025-05-10', '2027-05-11', true)).toBe(365);

      // Feb 29 recurring in non-leap 2027 maps to 2027-02-28
      expect(daysUntilImportantDay('2024-02-29', '2027-02-20', true)).toBe(8);
      expect(daysUntilImportantDay('2024-02-29', '2027-02-28', true)).toBe(0);
      // After 2027-02-28, wraps to leap year 2028-02-29 (365 days from 2027-03-01)
      expect(daysUntilImportantDay('2024-02-29', '2027-03-01', true)).toBe(365);
    });

    it('handles one-off dates and Asia/Kolkata midnight boundaries accurately', () => {
      expect(daysUntilImportantDay('2027-06-15', '2027-06-10', false)).toBe(5);
      expect(daysUntilImportantDay('2027-06-15', '2027-06-15', false)).toBe(0);
      expect(daysUntilImportantDay('2027-06-15', '2027-06-20', false)).toBe(-5);

      // 2027-01-09T20:00:00Z === 2027-01-10T01:30:00+05:30 in Asia/Kolkata
      const istEarlyMorning = new Date('2027-01-09T20:00:00.000Z');
      expect(daysUntilImportantDay('2027-01-10', istEarlyMorning, false)).toBe(0);
      expect(daysUntilImportantDay('2027-01-11', istEarlyMorning, false)).toBe(1);

      expect(daysUntilImportantDay('2027-02-29', '2027-02-20', true)).toBeNull();
      expect(daysUntilImportantDay('2027-01-10', 'not-a-date', false)).toBeNull();
    });
  });

  describe('pickVibeMessage, quiet hours, absence tiers, and buildPresenceNudge', () => {
    it('returns messages across all 4 personalities and rotates via anti-repeat', () => {
      for (const personality of VIBE_PERSONALITIES) {
        const first = pickVibeMessage({
          hhmm: '10:00',
          todayISO: '2027-03-15',
          prefs: { enabled: true, personality, quietStart: '23:30', quietEnd: '07:30' },
          seed: 0,
        });
        expect(first).not.toBeNull();
        expect(first.personality).toBe(personality);
        expect(first.text.length).toBeGreaterThan(5);

        const second = pickVibeMessage({
          hhmm: '10:00',
          todayISO: '2027-03-15',
          prefs: { enabled: true, personality, quietStart: '23:30', quietEnd: '07:30' },
          lastMessageKey: first.key,
          seed: 0,
        });
        expect(second).not.toBeNull();
        expect(second.key).not.toBe(first.key);
      }
    });

    it('suppresses messages during overnight wrap quiet hours (23:30-07:30) and when disabled', () => {
      expect(isInQuietHours('23:30', '23:30', '07:30')).toBe(true);
      expect(isInQuietHours('00:00', '23:30', '07:30')).toBe(true);
      expect(isInQuietHours('03:15', '23:30', '07:30')).toBe(true);
      expect(isInQuietHours('07:29', '23:30', '07:30')).toBe(true);
      expect(isInQuietHours('07:30', '23:30', '07:30')).toBe(false);
      expect(isInQuietHours('23:29', '23:30', '07:30')).toBe(false);
      expect(isInQuietHours('14:00', '13:00', '15:00')).toBe(true);

      for (const hhmm of ['23:30', '00:15', '07:29']) {
        expect(
          pickVibeMessage({
            hhmm,
            todayISO: '2027-03-15',
            prefs: { enabled: true, personality: 'desi_witty', quietStart: '23:30', quietEnd: '07:30' },
          }),
        ).toBeNull();
      }

      expect(
        pickVibeMessage({
          hhmm: '12:00',
          todayISO: '2027-03-15',
          prefs: { enabled: false },
        }),
      ).toBeNull();
    });

    it('prioritizes Important Day override and includes user custom lines in rotation', () => {
      const importantOverride = pickVibeMessage({
        hhmm: '09:00',
        todayISO: '2027-02-28',
        prefs: { enabled: true, personality: 'desi_witty', customLines: ['Drink jeera water'] },
        importantDays: [
          {
            id: 7,
            title: 'Amma Birthday',
            day_date: '2024-02-29', // leap day maps to 2027-02-28!
            recurring_yearly: true,
            category: 'birthday',
            custom_nudge: 'Call Amma first thing today!',
          },
        ],
      });
      expect(importantOverride.source).toBe('important_day');
      expect(importantOverride.tone).toBe('celebration');
      expect(importantOverride.text).toBe('Call Amma first thing today!');

      // Seasonal line on 01-01 when no Important Day matches
      const seasonal = pickVibeMessage({
        hhmm: '10:00',
        todayISO: '2027-01-01',
        prefs: { enabled: true, personality: 'calm' },
        seed: 0,
      });
      expect(seasonal.source).toBe('seasonal');

      // Custom line surfaces in rotation pool on a normal day
      const seenSources = new Set();
      const seenTexts = new Set();
      for (let seed = 0; seed < 12; seed += 1) {
        const msg = pickVibeMessage({
          hhmm: '10:00',
          todayISO: '2027-03-15',
          prefs: {
            enabled: true,
            personality: 'calm',
            customLines: ['Ship one clean commit before lunch'],
          },
          seed,
        });
        seenSources.add(msg.source);
        seenTexts.add(msg.text);
      }
      expect(seenSources.has('custom')).toBe(true);
      expect(seenTexts.has('Ship one clean commit before lunch')).toBe(true);
    });

    it('classifies absence tiers and builds route-adapted wake-up nudges respecting quiet hours', () => {
      expect(getAbsenceTier(-1)).toBe('none');
      expect(getAbsenceTier(0)).toBe('none');
      expect(getAbsenceTier(0.9)).toBe('none');
      expect(getAbsenceTier(1)).toBe('day_plus');
      expect(getAbsenceTier(1.9)).toBe('day_plus');
      expect(getAbsenceTier(2)).toBe('drifting');
      expect(getAbsenceTier(4)).toBe('drifting');
      expect(getAbsenceTier(4.9)).toBe('drifting');
      expect(getAbsenceTier(5)).toBe('long_gap');
      expect(getAbsenceTier(14)).toBe('long_gap');

      // Suppressed under 2 days, disabled, or in quiet hours
      expect(buildPresenceNudge({ absenceDays: 1, hhmm: '10:00' })).toBeNull();
      expect(buildPresenceNudge({ absenceDays: 3, hhmm: '10:00', enabled: false })).toBeNull();
      expect(
        buildPresenceNudge({
          absenceDays: 3,
          hhmm: '02:00',
          quietHours: { start: '23:30', end: '07:30' },
        }),
      ).toBeNull();

      // Wake-up copy across all 4 personalities for drifting (2-4d) and long_gap (5+d)
      for (const personality of VIBE_PERSONALITIES) {
        const drifting = buildPresenceNudge({
          absenceDays: 3,
          entryRoute: '/today',
          vibePersonality: personality,
          hhmm: '10:00',
        });
        const longGap = buildPresenceNudge({
          absenceDays: 6,
          entryRoute: '/today',
          vibePersonality: personality,
          hhmm: '10:00',
        });
        expect(drifting.tier).toBe('drifting');
        expect(longGap.tier).toBe('long_gap');
        expect(drifting.personality).toBe(personality);
        expect(longGap.personality).toBe(personality);
        expect(drifting.message).not.toBe(longGap.message);
      }

      // Route-adapted CTAs
      expect(
        buildPresenceNudge({ absenceDays: 2, entryRoute: '/tracker/summary?tab=1', hhmm: '10:00' })
          .cta,
      ).toEqual({ label: 'Open 2027 Tracker', to: '/tracker' });
      expect(
        buildPresenceNudge({ absenceDays: 2, entryRoute: '/wardrobe/', hhmm: '10:00' }).cta,
      ).toEqual({ label: 'Dress Me Dice', to: '/wardrobe' });
      expect(buildPresenceNudge({ absenceDays: 2, entryRoute: '/ai', hhmm: '10:00' }).cta).toEqual({
        label: 'Ask AI',
        to: '/ai',
      });
      expect(
        buildPresenceNudge({ absenceDays: 2, entryRoute: '/money', hhmm: '10:00' }).cta,
      ).toEqual({ label: 'Review Missed Events', to: '/today' });
    });
  });

  describe('/api/important-days router', () => {
    it('enforces 401 unauthenticated, 404 cross-user isolation, and sorted daysUntil response', async () => {
      // Fix Date only (keep timers real for supertest HTTP sockets): 2027-02-20 09:30 IST
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2027-02-20T04:00:00.000Z'));

      const pool = createMockImportantDaysPool([
        {
          id: 1,
          user_id: 'user-a',
          title: 'Past One-Off Older',
          day_date: '2027-02-10',
          recurring_yearly: false,
          category: 'personal',
          note: '',
          custom_nudge: '',
          created_at: '2027-01-01T00:00:00.000Z',
        },
        {
          id: 2,
          user_id: 'user-a',
          title: 'Leap Birthday',
          day_date: '2024-02-29',
          recurring_yearly: true,
          category: 'birthday',
          note: '',
          custom_nudge: '',
          created_at: '2027-01-02T00:00:00.000Z',
        },
        {
          id: 3,
          user_id: 'user-a',
          title: 'Today Milestone',
          day_date: '2027-02-20',
          recurring_yearly: false,
          category: 'milestone',
          note: '',
          custom_nudge: '',
          created_at: '2027-01-03T00:00:00.000Z',
        },
        {
          id: 4,
          user_id: 'user-a',
          title: 'Past One-Off Recent',
          day_date: '2027-02-18',
          recurring_yearly: false,
          category: 'exam',
          note: '',
          custom_nudge: '',
          created_at: '2027-01-04T00:00:00.000Z',
        },
        {
          id: 5,
          user_id: 'user-b',
          title: 'Private Day B',
          day_date: '2027-02-21',
          recurring_yearly: false,
          category: 'personal',
          note: '',
          custom_nudge: '',
          created_at: '2027-01-05T00:00:00.000Z',
        },
      ]);

      const app = buildImportantDaysApp(pool, 'Asia/Kolkata');

      // 401 unauthenticated across all endpoints
      expect((await request(app).get('/api/important-days')).status).toBe(401);
      expect(
        (
          await request(app)
            .post('/api/important-days')
            .send({ title: 'Test', day_date: '2027-03-01' })
        ).status,
      ).toBe(401);
      expect(
        (await request(app).patch('/api/important-days/1').send({ title: 'Hack' })).status,
      ).toBe(401);
      expect((await request(app).delete('/api/important-days/1')).status).toBe(401);

      // Sorted response: upcoming ascending (0, 8), then past descending (-2, -10)
      const listRes = await request(app).get('/api/important-days').set('x-test-user', 'user-a');
      expect(listRes.status).toBe(200);
      expect(listRes.body.today).toBe('2027-02-20');
      expect(listRes.body.days.map((d) => ({ title: d.title, daysUntil: d.daysUntil }))).toEqual([
        { title: 'Today Milestone', daysUntil: 0 },
        { title: 'Leap Birthday', daysUntil: 8 },
        { title: 'Past One-Off Recent', daysUntil: -2 },
        { title: 'Past One-Off Older', daysUntil: -10 },
      ]);

      // Cross-user update/delete -> 404 (and record stays intact)
      const crossPatch = await request(app)
        .patch('/api/important-days/5')
        .set('x-test-user', 'user-a')
        .send({ title: 'Hijack' });
      expect(crossPatch.status).toBe(404);

      const crossDelete = await request(app)
        .delete('/api/important-days/5')
        .set('x-test-user', 'user-a');
      expect(crossDelete.status).toBe(404);
      expect(pool.rows.find((r) => r.id === 5).title).toBe('Private Day B');

      // Invalid serial ID -> 400
      expect(
        (await request(app).delete('/api/important-days/invalid').set('x-test-user', 'user-a'))
          .status,
      ).toBe(400);

      // Owner create, patch, and delete succeed
      const createRes = await request(app)
        .post('/api/important-days')
        .set('x-test-user', 'user-a')
        .send({
          title: 'Diwali 2027',
          day_date: '2027-10-29',
          recurring_yearly: false,
          category: 'festival',
        });
      expect(createRes.status).toBe(201);
      expect(createRes.body.day.daysUntil).toBeGreaterThan(0);

      const patchRes = await request(app)
        .patch(`/api/important-days/${createRes.body.day.id}`)
        .set('x-test-user', 'user-a')
        .send({ title: 'Diwali Night' });
      expect(patchRes.status).toBe(200);
      expect(patchRes.body.day.title).toBe('Diwali Night');

      const delRes = await request(app)
        .delete(`/api/important-days/${createRes.body.day.id}`)
        .set('x-test-user', 'user-a');
      expect(delRes.status).toBe(204);
    });
  });
});
