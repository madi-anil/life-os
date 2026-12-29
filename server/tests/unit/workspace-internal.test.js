import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  workspaceContactCreateSchema,
  workspaceEventCreateSchema,
  workspaceFormCreateSchema,
} from '@life-os/shared';
import { AppError, createErrorHandler } from '../../src/middleware/errors.js';
import { createWorkspaceRouter } from '../../src/routes/workspace.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../..');

function createMockWorkspacePool() {
  let nextEventId = 1;
  let nextContactId = 1;
  let nextFormId = 1;
  const events = [];
  const contacts = [];
  const forms = [];

  return {
    events,
    contacts,
    forms,
    async query(sql, params = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim();

      // Events
      if (normalized.includes('FROM workspace_events') && normalized.startsWith('SELECT')) {
        const userId = params[0];
        let rows = events.filter((e) => e.user_id === userId);
        let idx = 1;
        if (normalized.includes('event_date >=')) {
          const from = params[idx++];
          rows = rows.filter((e) => e.event_date >= from);
        }
        if (normalized.includes('event_date <=')) {
          const to = params[idx];
          rows = rows.filter((e) => e.event_date <= to);
        }
        return { rows, rowCount: rows.length };
      }

      if (normalized.startsWith('INSERT INTO workspace_events')) {
        const row = {
          id: nextEventId++,
          user_id: params[0],
          title: params[1],
          event_date: params[2],
          all_day: params[3],
          notes: params[4],
          created_at: new Date().toISOString(),
        };
        events.push(row);
        return { rows: [row], rowCount: 1 };
      }

      if (normalized.startsWith('DELETE FROM workspace_events')) {
        const [id, userId] = params;
        const idx = events.findIndex((e) => e.id === id && e.user_id === userId);
        if (idx === -1) return { rows: [], rowCount: 0 };
        events.splice(idx, 1);
        return { rows: [], rowCount: 1 };
      }

      // Contacts
      if (normalized.includes('FROM workspace_contacts') && normalized.startsWith('SELECT')) {
        const userId = params[0];
        const rows = contacts.filter((c) => c.user_id === userId);
        return { rows, rowCount: rows.length };
      }

      if (normalized.startsWith('INSERT INTO workspace_contacts')) {
        const row = {
          id: nextContactId++,
          user_id: params[0],
          name: params[1],
          phone: params[2],
          email: params[3],
          relation: params[4],
          notes: params[5],
          created_at: new Date().toISOString(),
        };
        contacts.push(row);
        return { rows: [row], rowCount: 1 };
      }

      if (normalized.startsWith('DELETE FROM workspace_contacts')) {
        const [id, userId] = params;
        const idx = contacts.findIndex((c) => c.id === id && c.user_id === userId);
        if (idx === -1) return { rows: [], rowCount: 0 };
        contacts.splice(idx, 1);
        return { rows: [], rowCount: 1 };
      }

      // Forms
      if (normalized.includes('FROM workspace_forms') && normalized.startsWith('SELECT')) {
        const userId = params[0];
        const rows = forms.filter((f) => f.user_id === userId);
        return { rows, rowCount: rows.length };
      }

      if (normalized.startsWith('INSERT INTO workspace_forms')) {
        const now = new Date().toISOString();
        const row = {
          id: nextFormId++,
          user_id: params[0],
          title: params[1],
          category: params[2],
          fields: JSON.parse(params[3]),
          notes: params[4],
          created_at: now,
          updated_at: now,
        };
        forms.push(row);
        return { rows: [row], rowCount: 1 };
      }

      if (normalized.startsWith('UPDATE workspace_forms')) {
        const id = params[params.length - 2];
        const userId = params[params.length - 1];
        const form = forms.find((f) => f.id === id && f.user_id === userId);
        if (!form) return { rows: [], rowCount: 0 };

        const setMatch = normalized.match(/^UPDATE workspace_forms SET (.+) WHERE /);
        const assignments = setMatch ? setMatch[1].split(',').map((s) => s.trim()) : [];
        let pIdx = 0;
        for (const assign of assignments) {
          if (assign.startsWith('title =')) form.title = params[pIdx++];
          else if (assign.startsWith('category =')) form.category = params[pIdx++];
          else if (assign.startsWith('fields =')) form.fields = JSON.parse(params[pIdx++]);
          else if (assign.startsWith('notes =')) form.notes = params[pIdx++];
          else if (assign.startsWith('updated_at =')) form.updated_at = new Date().toISOString();
        }
        return { rows: [{ ...form }], rowCount: 1 };
      }

      if (normalized.startsWith('DELETE FROM workspace_forms')) {
        const [id, userId] = params;
        const idx = forms.findIndex((f) => f.id === id && f.user_id === userId);
        if (idx === -1) return { rows: [], rowCount: 0 };
        forms.splice(idx, 1);
        return { rows: [], rowCount: 1 };
      }

      throw new Error(`Unexpected SQL in mock pool: ${normalized}`);
    },
  };
}

function createTestApp(pool) {
  const app = express();
  app.use(express.json());

  const requireAuth = (req, _res, next) => {
    const userId = req.header('x-user-id');
    if (!userId) {
      return next(new AppError(401, 'Authentication required'));
    }
    req.user = { id: userId };
    return next();
  };

  app.use('/api/workspace', createWorkspaceRouter({ pool, requireAuth }));
  app.use(createErrorHandler({ error: () => {} }));
  return app;
}

describe('Stage 1 — Internal Workspace schemas, auth, isolation & copy hygiene', () => {
  it('validates workspaceEventCreateSchema, workspaceContactCreateSchema, and workspaceFormCreateSchema', () => {
    // Events
    expect(
      workspaceEventCreateSchema.parse({
        title: '  Dentist visit  ',
        event_date: '2027-01-15',
      }),
    ).toEqual({
      title: 'Dentist visit',
      event_date: '2027-01-15',
      all_day: true,
      notes: '',
    });
    expect(
      workspaceEventCreateSchema.safeParse({ title: '', event_date: '2027-01-15' }).success,
    ).toBe(false);
    expect(
      workspaceEventCreateSchema.safeParse({ title: '   ', event_date: '2027-01-15' }).success,
    ).toBe(false);
    expect(
      workspaceEventCreateSchema.safeParse({ title: 'Bad date', event_date: '2027-02-29' }).success,
    ).toBe(false);
    expect(
      workspaceEventCreateSchema.safeParse({ title: 'Bad format', event_date: '15-01-2027' }).success,
    ).toBe(false);

    // Contacts
    expect(
      workspaceContactCreateSchema.parse({
        name: '  Dr. Rao  ',
        phone: '9876543210',
        email: 'rao@example.com',
        relation: 'Doctor',
      }),
    ).toEqual({
      name: 'Dr. Rao',
      phone: '9876543210',
      email: 'rao@example.com',
      relation: 'Doctor',
      notes: '',
    });
    expect(workspaceContactCreateSchema.parse({ name: 'Mom', email: '' }).email).toBe('');
    expect(workspaceContactCreateSchema.safeParse({ name: '' }).success).toBe(false);
    expect(
      workspaceContactCreateSchema.safeParse({ name: 'Bad Email', email: 'not-an-email' }).success,
    ).toBe(false);

    // Forms
    expect(
      workspaceFormCreateSchema.parse({
        title: '  Lease Info  ',
        category: 'home',
        fields: [{ label: 'Unit', value: '4B' }],
        notes: 'Renewal in June',
      }),
    ).toEqual({
      title: 'Lease Info',
      category: 'home',
      fields: [{ label: 'Unit', value: '4B' }],
      notes: 'Renewal in June',
    });
    expect(
      workspaceFormCreateSchema.parse({
        title: 'Policy',
        fields: { PolicyNo: '1234', Active: true },
      }).fields,
    ).toEqual({ PolicyNo: '1234', Active: true });
    expect(workspaceFormCreateSchema.safeParse({ title: '' }).success).toBe(false);
    expect(workspaceFormCreateSchema.safeParse({ title: '   ' }).success).toBe(false);
    expect(
      workspaceFormCreateSchema.safeParse({
        title: 'Bad field',
        fields: [{ label: '', value: 'x' }],
      }).success,
    ).toBe(false);
    expect(
      workspaceFormCreateSchema.safeParse({
        title: 'Prototype pollution constructor',
        fields: JSON.parse('{"constructor":"bad"}'),
      }).success,
    ).toBe(false);
    expect(
      workspaceFormCreateSchema.safeParse({
        title: 'Prototype pollution prototype',
        fields: JSON.parse('{"prototype":"bad"}'),
      }).success,
    ).toBe(false);
    // Zod v4 z.record strips __proto__ keys instead of copying them onto the parsed object
    const protoParsed = workspaceFormCreateSchema.safeParse({
      title: 'Prototype pollution __proto__',
      fields: JSON.parse('{"__proto__":"bad","safe":"ok"}'),
    });
    expect(protoParsed.success).toBe(true);
    expect(Object.prototype.hasOwnProperty.call(protoParsed.data.fields, '__proto__')).toBe(false);
    expect(protoParsed.data.fields).toEqual({ safe: 'ok' });
  });

  it('rejects unauthenticated requests with 401 across all /api/workspace routes', async () => {
    const app = createTestApp(createMockWorkspacePool());

    const checks = [
      request(app).get('/api/workspace/events'),
      request(app).post('/api/workspace/events').send({ title: 'Test', event_date: '2027-01-01' }),
      request(app).delete('/api/workspace/events/1'),
      request(app).get('/api/workspace/contacts'),
      request(app).post('/api/workspace/contacts').send({ name: 'Alex' }),
      request(app).delete('/api/workspace/contacts/1'),
      request(app).get('/api/workspace/forms'),
      request(app).post('/api/workspace/forms').send({ title: 'Note' }),
      request(app).patch('/api/workspace/forms/1').send({ title: 'Updated' }),
      request(app).delete('/api/workspace/forms/1'),
    ];

    const responses = await Promise.all(checks);
    for (const res of responses) {
      expect(res.status).toBe(401);
    }
  });

  it('enforces 404 cross-user isolation on delete and update while allowing owner CRUD', async () => {
    const pool = createMockWorkspacePool();
    const app = createTestApp(pool);

    // Seed records owned by user-a
    const evRes = await request(app)
      .post('/api/workspace/events')
      .set('x-user-id', 'user-a')
      .send({ title: 'Tax Filing', event_date: '2027-07-31', notes: 'Before deadline' });
    expect(evRes.status).toBe(201);
    const eventId = evRes.body.event.id;

    const ctRes = await request(app)
      .post('/api/workspace/contacts')
      .set('x-user-id', 'user-a')
      .send({ name: 'Priya', email: 'priya@example.com', relation: 'Family' });
    expect(ctRes.status).toBe(201);
    const contactId = ctRes.body.contact.id;

    const fmRes = await request(app)
      .post('/api/workspace/forms')
      .set('x-user-id', 'user-a')
      .send({ title: 'Emergency Info', category: 'health', fields: [{ label: 'Blood', value: 'O+' }] });
    expect(fmRes.status).toBe(201);
    const formId = fmRes.body.form.id;

    // Cross-user attempts by user-b must return 404
    const crossDeleteEvent = await request(app)
      .delete(`/api/workspace/events/${eventId}`)
      .set('x-user-id', 'user-b');
    expect(crossDeleteEvent.status).toBe(404);

    const crossDeleteContact = await request(app)
      .delete(`/api/workspace/contacts/${contactId}`)
      .set('x-user-id', 'user-b');
    expect(crossDeleteContact.status).toBe(404);

    const crossPatchForm = await request(app)
      .patch(`/api/workspace/forms/${formId}`)
      .set('x-user-id', 'user-b')
      .send({ title: 'Hijacked' });
    expect(crossPatchForm.status).toBe(404);

    const crossDeleteForm = await request(app)
      .delete(`/api/workspace/forms/${formId}`)
      .set('x-user-id', 'user-b');
    expect(crossDeleteForm.status).toBe(404);

    // Owner records remain intact
    expect(pool.events).toHaveLength(1);
    expect(pool.contacts).toHaveLength(1);
    expect(pool.forms[0].title).toBe('Emergency Info');

    // Invalid serial IDs and empty patch return 400
    expect(
      (await request(app).delete('/api/workspace/events/not-a-number').set('x-user-id', 'user-a'))
        .status,
    ).toBe(400);
    expect(
      (await request(app).patch(`/api/workspace/forms/${formId}`).set('x-user-id', 'user-a').send({}))
        .status,
    ).toBe(400);

    // Owner updates and deletes succeed
    const patchRes = await request(app)
      .patch(`/api/workspace/forms/${formId}`)
      .set('x-user-id', 'user-a')
      .send({ title: 'Updated Emergency Info' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.form.title).toBe('Updated Emergency Info');

    expect(
      (await request(app).delete(`/api/workspace/events/${eventId}`).set('x-user-id', 'user-a'))
        .status,
    ).toBe(204);
    expect(
      (await request(app).delete(`/api/workspace/contacts/${contactId}`).set('x-user-id', 'user-a'))
        .status,
    ).toBe(204);
    expect(
      (await request(app).delete(`/api/workspace/forms/${formId}`).set('x-user-id', 'user-a'))
        .status,
    ).toBe(204);
  });

  it('contains zero legacy Google/Firebase workspace references in client UI source files', () => {
    const filesToCheck = [
      'client/src/pages/Workspace.jsx',
      'client/src/pages/MorningBrief.jsx',
      'client/src/components/SettingsCircleExtras.jsx',
    ];
    const forbiddenTokens = [
      'VITE_GOOGLE_CLIENT_ID',
      'workspaceClient',
      'GoogleWorkspaceBadge',
      'accounts.google.com',
      'Firebase',
    ];

    for (const relPath of filesToCheck) {
      const fullPath = path.join(REPO_ROOT, relPath);
      const source = fs.readFileSync(fullPath, 'utf8');
      for (const token of forbiddenTokens) {
        expect(source, `${relPath} must not contain "${token}"`).not.toContain(token);
      }
    }
  });
});
