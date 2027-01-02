import { afterEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import {
  ALL_VISION_TEMPLATES,
  NEAR_BLACK_VISION_THEME,
  NORTH_STAR_QUESTIONS,
  PRESET_VISION_TEMPLATES,
  VISION_COACH_INTERVIEW_QUESTIONS,
  VISION_STUDIO_MODES,
  buildBonusBoardPrompt,
  buildLocalNorthStarScenes,
  buildLocalVisionCoachDraft,
  buildMasterImagePrompt,
  buildSceneImagePrompt,
  buildVisionCoachProfile,
  classifyHaveDoBe,
  getClarificationHint,
  getInterviewQuestionsForTemplate,
  getVisionTemplateById,
  visionBoardCreateSchema,
  visionBoardPatchSchema,
  visionCoachSchema,
  visionTemplateCreateSchema,
} from '@life-os/shared';
import { createErrorHandler } from '../../src/middleware/errors.js';
import { createAiRouter } from '../../src/routes/ai.js';
import { createVisionRouter } from '../../src/routes/vision.js';

describe('Vision Templates, Multi-Boards & 2027 Vision Coach', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('ships 3 preset templates and resolves custom/default templates cleanly', () => {
    expect(PRESET_VISION_TEMPLATES.map((t) => t.id)).toEqual([
      'editorial-clean',
      'soft-scrapbook',
      'minimalist-neutral',
    ]);
    expect(getVisionTemplateById('soft-scrapbook').name).toBe('Soft Scrapbook');
    expect(
      getVisionTemplateById('my-custom', [
        { id: 'my-custom', name: 'Founder Year', areas: [{ id: 'a1', name: 'Build' }] },
      ]).name,
    ).toBe('Founder Year');
    expect(getVisionTemplateById('does-not-exist').id).toBe('editorial-clean');

    const draft = buildLocalVisionCoachDraft({
      template: PRESET_VISION_TEMPLATES[2],
      answers: [
        { question: 'Q1', answer: 'Let go of late-night scrolling. Read daily.' },
        { question: 'Q2', answer: 'Walk 8k steps and stretch.' },
      ],
      userName: 'Anil',
    });
    expect(draft.title).toContain('Anil');
    expect(draft.template_id).toBe('minimalist-neutral');
    expect(draft.anchor_quote).toBe('Let go of late-night scrolling');
    expect(draft.areas).toHaveLength(4);
    expect(draft.areas[0].items[0].content).toContain('Let go');
  });

  it('validates multi-board, template, and coach schemas including canvas layout metadata', () => {
    const createParsed = visionBoardCreateSchema.parse({
      title: '2027 Deep Work',
      template_id: 'editorial-clean',
      areas: [
        {
          id: 'career',
          name: 'Craft',
          items: [
            {
              id: 'i-1',
              type: 'text',
              content: 'Ship my first book',
              caption: 'Draft 1',
              x: 12,
              y: 18,
              w: 40,
              h: 22,
              rotate: -2,
            },
          ],
        },
      ],
      wallpaper_mode: 'hybrid',
    });
    expect(createParsed.areas[0].items[0]).toMatchObject({
      caption: 'Draft 1',
      x: 12,
      y: 18,
      w: 40,
      h: 22,
      rotate: -2,
    });

    expect(visionBoardPatchSchema.safeParse({}).success).toBe(false);
    expect(visionTemplateCreateSchema.safeParse({ name: 'X', areas: [] }).success).toBe(false);
    expect(
      visionTemplateCreateSchema.safeParse({
        name: 'Valid Template',
        areas: [{ name: 'Focus' }, { name: 'Health' }],
        questions: ['What matters most?'],
      }).success,
    ).toBe(true);
    expect(visionCoachSchema.safeParse({ answers: [] }).success).toBe(false);
  });

  it('supports CRUD and cross-user 404 isolation for /api/vision/boards and /templates', async () => {
    const boards = [];
    const templates = [];
    const legacyBoards = [
      {
        user_id: 'user-a',
        year: 2027,
        anchor_quote: 'Legacy calm quote',
        categories: [{ id: 'health', name: 'Health', items: [] }],
      },
    ];

    const mockPool = {
      query: async (sql, params = []) => {
        const q = sql.replace(/\s+/g, ' ').trim();
        if (q.includes('FROM vision_multi_boards') && q.startsWith('SELECT')) {
          if (q.includes('WHERE id = $1 AND user_id = $2')) {
            return { rows: boards.filter((b) => b.id === params[0] && b.user_id === params[1]) };
          }
          return { rows: boards.filter((b) => b.user_id === params[0]) };
        }
        if (q.includes('FROM vision_boards WHERE user_id = $1 ORDER BY year DESC')) {
          return { rows: legacyBoards.filter((l) => l.user_id === params[0]) };
        }
        if (q.startsWith('INSERT INTO vision_multi_boards')) {
          const isSeed = params.length === 6;
          const row = isSeed
            ? {
                id: '11111111-1111-4111-8111-111111111111',
                user_id: params[0],
                title: params[1],
                template_id: params[2],
                anchor_quote: params[3],
                palette: JSON.parse(params[4]),
                areas: JSON.parse(params[5]),
                wallpaper_mode: 'dots',
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              }
            : {
                id: '22222222-2222-4222-8222-222222222222',
                user_id: params[0],
                title: params[1],
                template_id: params[2],
                anchor_quote: params[3],
                palette: JSON.parse(params[4]),
                areas: JSON.parse(params[5]),
                wallpaper_mode: params[6],
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              };
          boards.push(row);
          return { rows: [row], rowCount: 1 };
        }
        if (q.startsWith('UPDATE vision_multi_boards')) {
          const found = boards.find((b) => b.id === params[0] && b.user_id === params[1]);
          if (!found) return { rows: [], rowCount: 0 };
          if (q.includes('title = $3')) found.title = params[2];
          return { rows: [found], rowCount: 1 };
        }
        if (q.startsWith('DELETE FROM vision_multi_boards')) {
          const idx = boards.findIndex((b) => b.id === params[0] && b.user_id === params[1]);
          if (idx === -1) return { rows: [], rowCount: 0 };
          boards.splice(idx, 1);
          return { rows: [], rowCount: 1 };
        }
        if (q.includes('FROM vision_templates') && q.startsWith('SELECT')) {
          return { rows: templates.filter((t) => t.user_id === params[0]) };
        }
        if (q.startsWith('INSERT INTO vision_templates')) {
          const row = {
            id: '33333333-3333-4333-8333-333333333333',
            user_id: params[0],
            name: params[1],
            mood: params[2],
            palette: JSON.parse(params[3]),
            areas: JSON.parse(params[4]),
            questions: JSON.parse(params[5]),
            created_at: new Date().toISOString(),
          };
          templates.push(row);
          return { rows: [row], rowCount: 1 };
        }
        if (q.startsWith('DELETE FROM vision_templates')) {
          const idx = templates.findIndex((t) => t.id === params[0] && t.user_id === params[1]);
          if (idx === -1) return { rows: [], rowCount: 0 };
          templates.splice(idx, 1);
          return { rows: [], rowCount: 1 };
        }
        throw new Error(`Unexpected query: ${q}`);
      },
    };

    const app = express();
    app.use(express.json());
    app.use(
      '/api/vision',
      createVisionRouter({
        pool: mockPool,
        config: { cloudinaryCloudName: '' },
        cache: { getJson: async () => null, setJson: async () => {}, del: async () => {} },
        requireAuth: (req, _res, next) => {
          req.user = { id: req.headers['x-test-user'] || 'user-a' };
          next();
        },
      }),
    );
    app.use(createErrorHandler());

    // Seeds from legacy single board once
    const seeded = await request(app).get('/api/vision/boards').set('x-test-user', 'user-a');
    expect(seeded.status).toBe(200);
    expect(seeded.body.boards).toHaveLength(1);
    expect(seeded.body.boards[0].anchor_quote).toBe('Legacy calm quote');

    // Create custom template
    const tplRes = await request(app)
      .post('/api/vision/templates')
      .set('x-test-user', 'user-a')
      .send({
        name: 'Creator Year',
        mood: 'Calm editorial',
        palette: { accent: '#C49A45' },
        areas: [{ name: 'Writing' }, { name: 'Health' }],
        questions: ['What will you publish?'],
      });
    expect(tplRes.status).toBe(201);
    expect(tplRes.body.template.isCustom).toBe(true);

    // Create board from custom template
    const createRes = await request(app)
      .post('/api/vision/boards')
      .set('x-test-user', 'user-a')
      .send({ title: 'Writing 2027', template_id: tplRes.body.template.id });
    expect(createRes.status).toBe(201);
    expect(createRes.body.board.areas.map((a) => a.name)).toEqual(['Writing', 'Health']);

    // Cross-user isolation -> 404
    const crossPatch = await request(app)
      .patch(`/api/vision/boards/${createRes.body.board.id}`)
      .set('x-test-user', 'user-b')
      .send({ title: 'Hijack' });
    expect(crossPatch.status).toBe(404);

    const crossDelBoard = await request(app)
      .delete(`/api/vision/boards/${createRes.body.board.id}`)
      .set('x-test-user', 'user-b');
    expect(crossDelBoard.status).toBe(404);

    const crossDelTpl = await request(app)
      .delete(`/api/vision/templates/${tplRes.body.template.id}`)
      .set('x-test-user', 'user-b');
    expect(crossDelTpl.status).toBe(404);

    // Owner patch & delete succeed
    const patchRes = await request(app)
      .patch(`/api/vision/boards/${createRes.body.board.id}`)
      .set('x-test-user', 'user-a')
      .send({ title: 'Published 2027' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.board.title).toBe('Published 2027');

    const delRes = await request(app)
      .delete(`/api/vision/boards/${createRes.body.board.id}`)
      .set('x-test-user', 'user-a');
    expect(delRes.status).toBe(204);
  });

  it('handles POST /api/ai/vision-coach validation, offline fallback, and mocked Gemini', async () => {
    vi.stubEnv('GEMINI_API_KEY', '');
    const app = express();
    app.use(express.json());
    app.use('/api/ai', createAiRouter({ config: { geminiApiKey: '' } }));

    const bad = await request(app).post('/api/ai/vision-coach').send({ answers: [] });
    expect(bad.status).toBe(400);

    const fallback = await request(app)
      .post('/api/ai/vision-coach')
      .send({
        template_id: 'soft-scrapbook',
        answers: [{ topic: 'Travel & Experiences', question: 'Trip?', answer: 'Spend a calm week in Kyoto in autumn.' }],
      });
    expect(fallback.status).toBe(200);
    expect(fallback.body.model).toBe('local-fallback');
    expect(fallback.body.draft.template_id).toBe('soft-scrapbook');
    expect(fallback.body.draft.anchor_quote).toContain('Kyoto');
    expect(fallback.body.draft.masterImagePrompt).toContain('9:16');
    expect(fallback.body.draft.profile.length).toBeGreaterThanOrEqual(8);
    expect(fallback.body.draft.profile.length).toBeLessThanOrEqual(12);

    // Mock live Gemini Interactions API path
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              id: 'int-vision-coach-test',
              object: 'interaction',
              status: 'completed',
              steps: [
                {
                  type: 'model_output',
                  content: [
                    {
                      type: 'text',
                      text: JSON.stringify({
                        title: 'Calm Mastery 2027',
                        anchor_quote: 'Create daily with quiet focus.',
                        masterImagePrompt:
                          'Vertical 9:16 editorial phone wallpaper collage in warm beige and olive.',
                        areas: [
                          {
                            id: 'craft',
                            name: 'Craft',
                            items: [{ id: 'c1', type: 'text', content: 'Write 500 words each morning' }],
                          },
                        ],
                      }),
                    },
                  ],
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    );
    const liveApp = express();
    liveApp.use(express.json());
    liveApp.use('/api/ai', createAiRouter({ config: { geminiApiKey: 'fake-test-key' } }));

    const liveRes = await request(liveApp)
      .post('/api/ai/vision-coach')
      .send({
        template_id: 'editorial-clean',
        answers: [{ topic: 'Career & Craft', question: 'Goal?', answer: 'Build calmly' }],
      });
    expect(liveRes.status).toBe(200);
    expect(liveRes.body.model).toBe('gemini-helium');
    expect(liveRes.body.draft.title).toBe('Calm Mastery 2027');
    expect(liveRes.body.draft.masterImagePrompt).toContain('9:16');
  });

  it('provides 10-12 stereotype-free interview questions and builds an 8-12 goal profile', () => {
    expect(VISION_COACH_INTERVIEW_QUESTIONS.length).toBeGreaterThanOrEqual(10);
    expect(VISION_COACH_INTERVIEW_QUESTIONS.length).toBeLessThanOrEqual(12);

    const topics = VISION_COACH_INTERVIEW_QUESTIONS.map((q) => q.topic.toLowerCase()).join(' ');
    for (const required of ['life stage', 'career', 'finances', 'lifestyle', 'travel', 'health', 'skills', 'relationships', 'milestones', 'colors']) {
      expect(topics).toContain(required);
    }

    const customQuestions = getInterviewQuestionsForTemplate({
      isCustom: true,
      questions: ['What one creative bet will you take?'],
    });
    expect(customQuestions[0].question).toContain('creative bet');
    expect(customQuestions.length).toBeLessThanOrEqual(12);

    const profile = buildVisionCoachProfile({
      template: PRESET_VISION_TEMPLATES[0],
      answers: [
        { topic: 'Career & Craft', question: 'Q1', answer: 'Ship a calm indie app.' },
        { topic: 'Health & Fitness', question: 'Q2', answer: 'Strength train 3x weekly.' },
      ],
    });
    expect(profile.length).toBeGreaterThanOrEqual(8);
    expect(profile.length).toBeLessThanOrEqual(12);
    expect(profile[0].visualIdea).toBeTruthy();
  });

  it('classifies Have/Do/Be, flags imbalances/clashes, builds North Star scenes & safe prompts', () => {
    expect(VISION_STUDIO_MODES).toContain('north-star');
    expect(ALL_VISION_TEMPLATES.some((t) => t.id === NEAR_BLACK_VISION_THEME.id)).toBe(true);
    expect(NORTH_STAR_QUESTIONS).toHaveLength(3);

    const hdb = classifyHaveDoBe([
      { id: '1', topic: 'Finances', goal: 'Save ₹10 lakh cushion' },
      { id: '2', topic: 'Travel', goal: 'Take 6 international trips' },
      { id: '3', topic: 'Fitness', goal: 'Daily gym streak all year' },
      { id: '4', topic: 'Lifestyle', goal: 'Buy a Jeep Wrangler' },
    ]);
    expect(hdb.counts.have).toBeGreaterThanOrEqual(2);
    expect(hdb.clashes.some((c) => c.id === 'clash-travel-fitness')).toBe(true);
    expect(hdb.clashes.some((c) => c.id === 'clash-saving-purchase')).toBe(true);

    const scenes = buildLocalNorthStarScenes(hdb.items, [
      { answer: 'Being calm and trusted by my family' },
    ]);
    expect(scenes).toHaveLength(3);
    expect(scenes[0].why).toBeTruthy();

    const scenePrompt = buildSceneImagePrompt({
      goal: 'Run my first marathon',
      answers: { where: 'Marine Drive', emotion: 'quiet pride' },
      viewMode: 'from-behind',
      hasReferencePhoto: false,
    });
    expect(scenePrompt).toMatch(/behind/i);
    expect(scenePrompt).toMatch(/Do NOT invent/i);

    const masterNoPhoto = buildMasterImagePrompt({
      template: NEAR_BLACK_VISION_THEME,
      anchorQuote: 'Build quietly',
      profile: hdb.items,
      hasReferencePhoto: false,
    });
    expect(masterNoPhoto).toMatch(/No-Invented-Face/i);
    expect(masterNoPhoto).toMatch(/Anti-Stereotype/i);

    const masterWithPhoto = buildMasterImagePrompt({
      template: PRESET_VISION_TEMPLATES[1],
      anchorQuote: 'Grow gently',
      profile: hdb.items,
      hasReferencePhoto: true,
    });
    expect(masterWithPhoto).toMatch(/attached reference photo/i);
    expect(buildBonusBoardPrompt({ quote: 'Keep going' })).toContain('4961 × 7016');
  });

  it('preserves Colors/Mood/Anchor/Framing on custom templates and gives non-blocking clarification hints', () => {
    const qs = getInterviewQuestionsForTemplate({
      isCustom: true,
      questions: ['Q custom 1', 'Q custom 2', 'Q custom 3'],
    });
    expect(qs.length).toBeLessThanOrEqual(12);
    const ids = qs.map((q) => q.id);
    expect(ids).toContain('mood-colors');
    expect(ids).toContain('anchor-feeling');
    expect(ids).toContain('self-depiction');

    expect(getClarificationHint({ id: 'career' }, 'Good job')).toBeTruthy();
    expect(getClarificationHint({ id: 'career' }, 'Launch my SaaS to 100 paying users')).toBeNull();
    expect(getClarificationHint({ id: 'anchor-feeling' }, 'Steady')).toBeNull();
  });

  it('handles 5-step Vision Coach API endpoints (have-do-be, north-star, scene-prompt)', async () => {
    vi.stubEnv('GEMINI_API_KEY', '');
    const app = express();
    app.use(express.json());
    app.use('/api/ai', createAiRouter({ config: { geminiApiKey: '' } }));

    const hdbRes = await request(app)
      .post('/api/ai/vision-coach/have-do-be')
      .send({
        goals: [
          { id: 'g1', goal: 'Save for a home', visualIdea: 'Calm living room' },
          { id: 'g2', goal: 'Travel to Japan and daily gym streak', visualIdea: 'Trail' },
        ],
      });
    expect(hdbRes.status).toBe(200);
    expect(hdbRes.body.items).toHaveLength(2);
    expect(hdbRes.body.counts).toBeDefined();

    const nsRes = await request(app)
      .post('/api/ai/vision-coach/north-star')
      .send({ goals: [], answers: [{ question: 'Why?', answer: 'Freedom with family' }] });
    expect(nsRes.status).toBe(200);
    expect(nsRes.body.scenes).toHaveLength(3);

    const sceneRes = await request(app)
      .post('/api/ai/vision-coach/scene-prompt')
      .send({ goal: 'Launch app', view_mode: 'from-behind', has_reference_photo: false });
    expect(sceneRes.status).toBe(200);
    expect(sceneRes.body.prompt).toMatch(/behind/i);
  });
});
