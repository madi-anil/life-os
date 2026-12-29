import { afterEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import {
  DEFAULT_FEATURES,
  feedbackCreateSchema,
  feedbackPatchSchema,
  isFeatureEnabled,
} from '@life-os/shared';
import { createErrorHandler } from '../../src/middleware/errors.js';
import { createAdminFeedbackRouter, createFeedbackRouter } from '../../src/routes/feedback.js';

describe('Feature Flags & Feedback System', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('resolves feature flags from defaults, env vars, and overrides safely', () => {
    expect(DEFAULT_FEATURES).toEqual({ groupCircle: false, feedback: true });
    expect(isFeatureEnabled('groupCircle')).toBe(false);
    expect(isFeatureEnabled('feedback')).toBe(true);
    expect(isFeatureEnabled('unknownFlag')).toBe(false);

    // Explicit overrides take precedence
    expect(isFeatureEnabled('groupCircle', { groupCircle: true })).toBe(true);
    expect(isFeatureEnabled('feedback', { feedback: false })).toBe(false);
    expect(isFeatureEnabled('groupCircle', { groupCircle: 'true' })).toBe(true);

    // Env variable fallback works
    vi.stubEnv('FEATURE_GROUP_CIRCLE', 'true');
    expect(isFeatureEnabled('groupCircle')).toBe(true);
    expect(isFeatureEnabled('groupCircle', { groupCircle: false })).toBe(false);
  });

  it('validates feedback creation and status update schemas', () => {
    const valid = feedbackCreateSchema.parse({
      category: 'group_request',
      message: '  Please enable group access for my study circle!  ',
      page_path: '/settings',
    });
    expect(valid.message).toBe('Please enable group access for my study circle!');
    expect(valid.category).toBe('group_request');

    expect(feedbackCreateSchema.safeParse({ category: 'invalid', message: 'hello world' }).success).toBe(false);
    expect(feedbackCreateSchema.safeParse({ category: 'bug', message: 'hi' }).success).toBe(false);
    expect(feedbackCreateSchema.safeParse({ category: 'bug', message: 'x'.repeat(2001) }).success).toBe(false);

    expect(feedbackPatchSchema.parse({ status: 'reviewed' })).toEqual({ status: 'reviewed' });
    expect(feedbackPatchSchema.parse({ status: 'planned' })).toEqual({ status: 'planned' });
    expect(feedbackPatchSchema.safeParse({ status: 'deleted' }).success).toBe(false);
  });

  it('handles POST /api/feedback, GET /api/admin/feedback, and PATCH /api/admin/feedback/:id', async () => {
    const rows = [];
    const mockPool = {
      query: async (sql, params = []) => {
        const q = sql.replace(/\s+/g, ' ').trim();
        if (q.startsWith('INSERT INTO feedback')) {
          const row = {
            id: '11111111-1111-4111-8111-111111111111',
            user_id: params[0],
            category: params[1],
            message: params[2],
            page_path: params[3],
            status: 'open',
            created_at: new Date().toISOString(),
          };
          rows.push(row);
          return { rows: [row], rowCount: 1 };
        }
        if (q.includes('FROM feedback f')) {
          return {
            rows: rows.map((r) => ({ ...r, username: 'alice', user_name: 'Alice' })),
            rowCount: rows.length,
          };
        }
        if (q.startsWith('UPDATE feedback')) {
          const found = rows.find((r) => r.id === params[0]);
          if (!found) return { rows: [], rowCount: 0 };
          found.status = params[1];
          return { rows: [found], rowCount: 1 };
        }
        return { rows: [], rowCount: 0 };
      },
    };

    const app = express();
    app.use(express.json());
    const authUser = (req, _res, next) => {
      req.user = { id: '22222222-2222-4222-8222-222222222222', role: 'admin' };
      next();
    };
    const requireAdmin = (_req, _res, next) => next();

    app.use('/api/feedback', createFeedbackRouter({ pool: mockPool, requireAuth: authUser }));
    app.use(
      '/api/admin/feedback',
      createAdminFeedbackRouter({ pool: mockPool, requireAuth: authUser, requireAdmin }),
    );
    app.use(createErrorHandler());

    const bad = await request(app).post('/api/feedback').send({ category: 'bug', message: 'no' });
    expect(bad.status).toBe(400);

    const created = await request(app)
      .post('/api/feedback')
      .send({ category: 'group_request', message: 'Requesting group circle access please.', page_path: '/circle' });
    expect(created.status).toBe(201);
    expect(created.body.feedback.status).toBe('open');

    const listed = await request(app).get('/api/admin/feedback?status=open');
    expect(listed.status).toBe(200);
    expect(listed.body.items).toHaveLength(1);

    const badFilter = await request(app).get('/api/admin/feedback?status=nope');
    expect(badFilter.status).toBe(400);

    const updated = await request(app)
      .patch('/api/admin/feedback/11111111-1111-4111-8111-111111111111')
      .send({ status: 'planned' });
    expect(updated.status).toBe(200);
    expect(updated.body.feedback.status).toBe('planned');

    const missing = await request(app)
      .patch('/api/admin/feedback/99999999-9999-4999-8999-999999999999')
      .send({ status: 'reviewed' });
    expect(missing.status).toBe(404);
  });
});
