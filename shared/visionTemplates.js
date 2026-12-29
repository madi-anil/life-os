/**
 * Built-in, stereotype-free Vision Board preset templates + 1-question-at-a-time
 * interview flow & draft helpers shared across server, AI Coach, and client UI.
 */

export const VISION_COACH_INTERVIEW_QUESTIONS = Object.freeze([
  Object.freeze({
    id: 'life-stage',
    topic: 'Life Stage',
    question: 'What life stage or chapter are you stepping into for 2027?',
    placeholder: 'e.g. Starting a new chapter after graduation, leveling up mid-career, or rebuilding calm routines…',
  }),
  Object.freeze({
    id: 'career',
    topic: 'Career & Craft',
    question: 'What meaningful career, study, or creative milestone would make 2027 feel successful?',
    placeholder: 'e.g. Landing a role I enjoy, launching a side project, or deepening my core skill…',
  }),
  Object.freeze({
    id: 'finances',
    topic: 'Finances',
    question: 'What financial habit, savings target, or freedom goal matters most to you in 2027?',
    placeholder: 'e.g. Building a 6-month cushion, paying off debt, or tracking spending calmly…',
  }),
  Object.freeze({
    id: 'lifestyle',
    topic: 'Daily Lifestyle',
    question: 'Describe your ideal ordinary weekday — morning to evening — when life feels balanced.',
    placeholder: 'e.g. Slow coffee before deep work, daylight walk at lunch, screen-free evening…',
  }),
  Object.freeze({
    id: 'travel',
    topic: 'Travel & Experiences',
    question: 'Which trip, weekend escape, or new experience keeps calling your name for 2027?',
    placeholder: 'e.g. Mountain trek, coastal town, visiting family, or exploring a new city…',
  }),
  Object.freeze({
    id: 'health',
    topic: 'Health & Fitness',
    question: 'How do you want your body and energy to feel in 2027, and what movement feels sustainable?',
    placeholder: 'e.g. Stronger and well-rested, 3x/week strength training, daily walking, or better sleep…',
  }),
  Object.freeze({
    id: 'skills',
    topic: 'Skills & Habits',
    question: 'Which 1–2 skills, hobbies, or daily habits do you want to practice consistently?',
    placeholder: 'e.g. Reading 20 min nightly, learning a language, cooking at home, or journaling…',
  }),
  Object.freeze({
    id: 'relationships',
    topic: 'Relationships & Community',
    question: 'Who do you want to invest more unhurried time and care into next year?',
    placeholder: 'e.g. Close friends, family dinners, finding a local hobby group, or mentoring…',
  }),
  Object.freeze({
    id: 'milestones',
    topic: '2027 Milestones',
    question: 'Name 1–3 concrete dates or milestones you would love to celebrate before December 2027.',
    placeholder: 'e.g. First 10K by June, move to a calmer space by October, finish certification…',
  }),
  Object.freeze({
    id: 'mood-colors',
    topic: 'Colors & Mood',
    question: 'What colors, textures, or visual mood make you feel grounded and inspired?',
    placeholder: 'e.g. Warm beige, olive, crisp white, matte charcoal, or sunlit minimal photography…',
  }),
  Object.freeze({
    id: 'anchor-feeling',
    topic: 'Anchor Word',
    question: 'If 2027 had one guiding word or quiet sentence at the top of your phone, what would it be?',
    placeholder: 'e.g. Steady, intentional, curious — or a short motto you want to live by…',
  }),
]);

const DEFAULT_GOAL_VISUALS = Object.freeze([
  Object.freeze({
    topic: 'Daily Rhythm',
    goal: 'Protect calm, focused weekday mornings.',
    visualIdea: 'Morning sunlight across a clean desk with a notebook and warm mug.',
  }),
  Object.freeze({
    topic: 'Career & Craft',
    goal: 'Complete one proud flagship milestone in 2027.',
    visualIdea: 'Focused workspace collage with clean milestone notes and subtle gold accents.',
  }),
  Object.freeze({
    topic: 'Finances',
    goal: 'Build steady financial clarity and breathing room.',
    visualIdea: 'Minimalist ledger card representing calm savings momentum and freedom.',
  }),
  Object.freeze({
    topic: 'Travel & Experiences',
    goal: 'Take at least one restorative trip to recharge perspective.',
    visualIdea: 'Open horizon landscape or scenic trail shot framed like a postcard.',
  }),
  Object.freeze({
    topic: 'Health & Fitness',
    goal: 'Stay consistent with energizing movement and restful sleep.',
    visualIdea: 'Fresh outdoor path, running shoes, or calm movement still life.',
  }),
  Object.freeze({
    topic: 'Skills & Habits',
    goal: 'Keep 2–3 grounding daily habits alive all year.',
    visualIdea: 'Stack of well-read books and a clean weekly habit rhythm grid.',
  }),
  Object.freeze({
    topic: 'Relationships & Community',
    goal: 'Share unhurried moments with people who matter most.',
    visualIdea: 'Warm table setting symbolizing honest conversations and connection.',
  }),
  Object.freeze({
    topic: 'Rest & Simplicity',
    goal: 'Let go of unnecessary noise and protect weekly recovery.',
    visualIdea: 'Breathable neutral space with natural linen texture and soft daylight.',
  }),
]);

export function getInterviewQuestionsForTemplate(template) {
  const customQs =
    template?.isCustom && Array.isArray(template.questions)
      ? template.questions
          .map((q, idx) => ({
            id: `custom-q-${idx + 1}`,
            topic: 'Custom Focus',
            question: String(q || '').trim(),
            placeholder: 'Share whatever feels most true for your 2027…',
          }))
          .filter((q) => q.question.length > 0)
      : [];

  if (customQs.length === 0) return VISION_COACH_INTERVIEW_QUESTIONS;
  const remaining = VISION_COACH_INTERVIEW_QUESTIONS.slice(
    0,
    Math.max(0, 12 - customQs.length),
  );
  return [...customQs, ...remaining].slice(0, 12);
}

function buildVisualIdeaForTopic(topic, answerText) {
  const lower = String(topic || '').toLowerCase();
  const snippet = String(answerText || '').trim().slice(0, 80);
  if (lower.includes('life stage')) return `Editorial chapter header representing: ${snippet}`;
  if (lower.includes('career') || lower.includes('craft')) return `Focused workspace & progress vignette for: ${snippet}`;
  if (lower.includes('financ')) return `Minimal calm balance & savings motif inspired by: ${snippet}`;
  if (lower.includes('lifestyle')) return `Daylight daily-ritual flat-lay capturing: ${snippet}`;
  if (lower.includes('travel') || lower.includes('experience')) return `Atmospheric travel postcard scene showing: ${snippet}`;
  if (lower.includes('health') || lower.includes('fitness')) return `Active, energizing wellness imagery reflecting: ${snippet}`;
  if (lower.includes('skill') || lower.includes('habit')) return `Tactile craft / study moment highlighting: ${snippet}`;
  if (lower.includes('relationship') || lower.includes('community')) return `Warm candid gathering texture inspired by: ${snippet}`;
  if (lower.includes('milestone')) return `Celebratory quiet-win timeline pin for: ${snippet}`;
  if (lower.includes('color') || lower.includes('mood')) return `Color palette swatches & soft texture strip: ${snippet}`;
  if (lower.includes('anchor') || lower.includes('word')) return `Crisp centered typography card with quote mood: ${snippet}`;
  return `Clean editorial photo tile depicting: ${snippet}`;
}

export function buildVisionCoachProfile({ template, answers = [] }) {
  const cleanAnswers = answers
    .map((a) => ({
      topic: String(a?.topic || '').trim(),
      question: String(a?.question || '').trim(),
      answer: String(a?.answer || '').trim(),
    }))
    .filter((a) => a.answer.length > 0);

  const items = cleanAnswers.slice(0, 12).map((entry, idx) => {
    const topic = entry.topic || entry.question.split(' ').slice(0, 3).join(' ') || `Goal ${idx + 1}`;
    const goal = entry.answer.slice(0, 160);
    return {
      id: `profile-${idx + 1}`,
      topic,
      goal,
      visualIdea: buildVisualIdeaForTopic(topic, goal),
    };
  });

  // Pad to 8 items with neutral, stereotype-free 2027 goals if user skipped several steps
  for (const fallback of DEFAULT_GOAL_VISUALS) {
    if (items.length >= 8) break;
    if (!items.some((it) => it.topic.toLowerCase() === fallback.topic.toLowerCase())) {
      items.push({
        id: `profile-${items.length + 1}`,
        topic: fallback.topic,
        goal: fallback.goal,
        visualIdea: fallback.visualIdea,
      });
    }
  }

  const moodLabel = template?.name || 'Editorial Clean';
  return items.slice(0, 12).map((item) => ({ ...item, styleHint: moodLabel }));
}

export function buildMasterImagePrompt({ template, anchorQuote = '', profile = [], moodNote = '' }) {
  const tpl = template || PRESET_VISION_TEMPLATES[0];
  const paletteList = Object.entries(tpl.palette || {})
    .slice(0, 6)
    .map(([k, v]) => `${k} (${v})`)
    .join(', ');
  const visuals = (profile.length > 0 ? profile : DEFAULT_GOAL_VISUALS)
    .slice(0, 9)
    .map((item) => `- ${item.topic}: ${item.visualIdea}`)
    .join('\n');
  const quoteLine = anchorQuote
    ? `Include subtle minimal typography near the upper-middle safe zone reading: "${anchorQuote}".`
    : 'Leave clean calm breathing room in the upper-middle safe zone for optional lockscreen text.';

  return [
    `Create a vertical 9:16 phone lockscreen vision board wallpaper collage (1320x2868px aspect ratio).`,
    `Style & Mood: ${tpl.name} — ${tpl.mood || 'calm modern editorial collage'}.`,
    moodNote ? `User mood & color preference: ${moodNote}.` : '',
    paletteList ? `Color palette: ${paletteList}.` : '',
    `Composition: Balanced grid with soft film grain, crisp natural light, generous margins at the top 20% (clock/Dynamic Island) and bottom 18% (lockscreen buttons) so the main collage sits cleanly in the middle safe zone.`,
    quoteLine,
    `Visual tiles to feature (zero clichés, realistic tasteful photography & subtle graphic textures, no extra watermarks or garbled text):`,
    visuals,
    `High resolution, cohesive color grading, calm intentional aesthetic, ready for 2027 daily inspiration.`,
  ]
    .filter(Boolean)
    .join('\n');
}

export const PRESET_VISION_TEMPLATES = Object.freeze([
  Object.freeze({
    id: 'editorial-clean',
    name: 'Editorial Clean',
    mood: 'Structured magazine aesthetic with crisp contrast and calm intentional spacing',
    isCustom: false,
    palette: Object.freeze({
      background: '#F5F2EB',
      surface: '#FFFFFF',
      primary: '#1E242B', // charcoal
      accent: '#C49A45', // subtle gold
      secondary: '#5B6752', // olive
      navy: '#1B2A41', // deep navy
      muted: '#DDD6C7', // warm beige
    }),
    areas: Object.freeze([
      Object.freeze({ id: 'career', name: 'Craft & Career' }),
      Object.freeze({ id: 'health', name: 'Vitality & Health' }),
      Object.freeze({ id: 'wealth', name: 'Wealth & Freedom' }),
      Object.freeze({ id: 'home', name: 'Space & Routine' }),
    ]),
    questions: Object.freeze([
      'What single career or craft milestone in 2027 would make you quietly proud?',
      'Describe your ideal calm weekday morning from waking up to focused work.',
      'What financial freedom target or stability habit matters most this year?',
      'Which physical energy habit or sport will anchor your week?',
    ]),
  }),
  Object.freeze({
    id: 'soft-scrapbook',
    name: 'Soft Scrapbook',
    mood: 'Warm Pinterest and serif editorial scrapbook with gentle nostalgic warmth',
    isCustom: false,
    palette: Object.freeze({
      background: '#FDF7F2', // cream
      surface: '#FFFDFB',
      primary: '#3B2F2F',
      accent: '#D9A5A0', // blush
      secondary: '#B8AED1', // lavender
      champagne: '#E8D5B7', // champagne
      muted: '#E6D9CC', // warm beige
    }),
    areas: Object.freeze([
      Object.freeze({ id: 'joy', name: 'Joy & Creativity' }),
      Object.freeze({ id: 'people', name: 'Love & Community' }),
      Object.freeze({ id: 'travel', name: 'Travel & Experiences' }),
      Object.freeze({ id: 'growth', name: 'Personal Growth' }),
    ]),
    questions: Object.freeze([
      'What creative hobby, skill, or memory do you want to treasure most in 2027?',
      'Who do you want to spend more meaningful, unhurried time with?',
      'Which place, trip, or weekend escape keeps calling your name?',
      'How do you want your everyday life to feel emotionally by December 2027?',
    ]),
  }),
  Object.freeze({
    id: 'minimalist-neutral',
    name: 'Minimalist Neutral',
    mood: 'Calm modern grid with stone, slate, sage, and breathable white space',
    isCustom: false,
    palette: Object.freeze({
      background: '#F4F4F2', // stone
      surface: '#FFFFFF', // crisp white
      primary: '#2F3640', // slate
      accent: '#6F8A7B', // sage
      secondary: '#8C9298',
      muted: '#D8DAD6',
    }),
    areas: Object.freeze([
      Object.freeze({ id: 'focus', name: 'Core Focus' }),
      Object.freeze({ id: 'wellbeing', name: 'Mind & Body' }),
      Object.freeze({ id: 'learning', name: 'Learning & Reading' }),
      Object.freeze({ id: 'balance', name: 'Rest & Simplicity' }),
    ]),
    questions: Object.freeze([
      'What clutter—digital, mental, or schedule—are you ready to let go of in 2027?',
      'What 3 simple daily habits would create 80% of your peace and progress?',
      'What topic, book stack, or skill do you want to study deeply?',
      'What does a truly restorative Sunday look like for you?',
    ]),
  }),
]);

export function getVisionTemplateById(id, customTemplates = []) {
  const clean = String(id || '').trim();
  const preset = PRESET_VISION_TEMPLATES.find((t) => t.id === clean);
  if (preset) return preset;
  const custom = (customTemplates || []).find((t) => String(t.id) === clean);
  if (custom) return custom;
  return PRESET_VISION_TEMPLATES[0];
}

export function buildLocalVisionCoachDraft({
  template,
  answers = [],
  profile = [],
  userName = '',
}) {
  const tpl = template || PRESET_VISION_TEMPLATES[0];
  const cleanAnswers = answers
    .map((a) => ({
      topic: String(a?.topic || '').trim(),
      question: String(a?.question || '').trim(),
      answer: String(a?.answer || '').trim(),
    }))
    .filter((a) => a.answer.length > 0);

  const effectiveProfile =
    Array.isArray(profile) && profile.length > 0
      ? profile
      : buildVisionCoachProfile({ template: tpl, answers: cleanAnswers });

  const areas = (tpl.areas || []).slice(0, 5).map((area, idx) => {
    const bucketItems = effectiveProfile.filter((_, pIdx) => pIdx % (tpl.areas?.length || 1) === idx);
    const items =
      bucketItems.length > 0
        ? bucketItems.slice(0, 4).map((p, j) => ({
            id: `coach-${idx + 1}-${j + 1}`,
            type: 'text',
            content: `${p.goal} — Visual: ${p.visualIdea}`.slice(0, 260),
          }))
        : [
            {
              id: `coach-${idx + 1}`,
              type: 'text',
              content: `Small, steady steps in ${area.name} every week of 2027.`,
            },
          ];
    return {
      id: area.id || `area-${idx + 1}`,
      name: area.name,
      items,
    };
  });

  const anchorEntry = cleanAnswers.find((a) => /anchor|word|motto/i.test(a.topic || a.question));
  const moodEntry = cleanAnswers.find((a) => /color|mood|aesthetic/i.test(a.topic || a.question));
  const firstAnswer = anchorEntry?.answer || cleanAnswers[0]?.answer || '';
  const anchorQuote = firstAnswer
    ? `${firstAnswer.split(/[.!?\n]/)[0].trim().slice(0, 120)}`
    : 'Steady, intentional progress throughout 2027.';

  const masterImagePrompt = buildMasterImagePrompt({
    template: tpl,
    anchorQuote,
    profile: effectiveProfile,
    moodNote: moodEntry?.answer || '',
  });

  return {
    title: userName ? `${userName}'s 2027 — ${tpl.name}` : `2027 Vision — ${tpl.name}`,
    template_id: tpl.id,
    anchor_quote: anchorQuote,
    palette: tpl.palette,
    areas,
    profile: effectiveProfile,
    masterImagePrompt,
    wallpaper_mode: 'collage',
  };
}
