/**
 * Built-in, stereotype-free Vision Board preset templates + 1-question-at-a-time
 * interview flow & draft helpers shared across server, AI Coach, and client UI.
 */

export const VISION_STUDIO_MODES = Object.freeze(['collage', 'dots', 'hybrid', 'north-star']);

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
    question: 'What meaningful career, business, or skill milestone would make 2027 feel successful?',
    placeholder: 'e.g. Landing a role I enjoy, launching a side project with numbers, or deepening my core craft…',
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
    question: 'Describe your ideal ordinary weekday — experiences, home, and daily routine — when life feels balanced.',
    placeholder: 'e.g. Slow coffee before deep work, daylight walk at lunch, screen-free evening…',
  }),
  Object.freeze({
    id: 'travel',
    topic: 'Travel & Experiences',
    question: 'Which trip, weekend escape, or new experience keeps calling your name for 2027?',
    placeholder: 'e.g. Mountain trek, northern lights, coastal town, visiting family, or exploring a new city…',
  }),
  Object.freeze({
    id: 'health',
    topic: 'Health & Fitness',
    question: 'How do you want your physical health, appearance, and energy to feel in 2027?',
    placeholder: 'e.g. Stronger and well-rested, 3x/week strength training, daily walking, or better sleep…',
  }),
  Object.freeze({
    id: 'skills',
    topic: 'Skills & Habits',
    question: 'Which mental/spiritual well-being practices, skills, or daily habits will ground you in 2027?',
    placeholder: 'e.g. Reading 20 min nightly, meditation, cooking at home, or journaling…',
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
    question: 'Name 1–3 concrete dates, numbers, or purpose milestones you would love to celebrate by December 2027.',
    placeholder: 'e.g. First 10K by June, move to a calmer space by October, finish certification…',
  }),
  Object.freeze({
    id: 'mood-colors',
    topic: 'Colors & Mood',
    question: 'What colors, textures, or visual mood make you feel grounded and inspired?',
    placeholder: 'e.g. Near-black minimal grid, warm beige, olive, crisp white, or sunlit editorial photography…',
  }),
  Object.freeze({
    id: 'anchor-feeling',
    topic: 'Anchor Word',
    question: 'If 2027 had one guiding word or quiet sentence at the bottom of your phone, what would it be?',
    placeholder: 'e.g. Steady, intentional, curious — or a short motto you want to live by…',
  }),
  Object.freeze({
    id: 'self-depiction',
    topic: 'Visual Framing',
    question: 'For your wallpaper images, will you upload your own reference photo, or prefer faceless / from-behind scenes?',
    placeholder: 'e.g. From behind / silhouette, objects & places only, or I will attach my reference photo…',
  }),
]);

export const NORTH_STAR_QUESTIONS = Object.freeze([
  Object.freeze({
    id: 'ns-nobody-knows',
    topic: 'Quiet Truth',
    question: 'Which of these 2027 goals would you still want even if nobody ever found out?',
    placeholder: 'e.g. Feeling strong and calm for myself, building something honest…',
  }),
  Object.freeze({
    id: 'ns-proud-moment',
    topic: 'One Moment',
    question: 'Picture one ordinary evening in late 2027 — what makes you smile quietly and feel proud?',
    placeholder: 'e.g. Dinner with family, watching a sunrise from a trail, shipping work I care about…',
  }),
  Object.freeze({
    id: 'ns-core-feeling',
    topic: 'Core Feeling',
    question: 'In one or two words, what core feeling connects everything on your board?',
    placeholder: 'e.g. Peace and momentum, freedom, belonging, quiet confidence…',
  }),
]);

export const SCENE_PROMPT_QUESTIONS = Object.freeze([
  Object.freeze({ id: 'moment', label: 'Exact moment achieved', placeholder: 'e.g. Closing my laptop after shipping v1…' }),
  Object.freeze({ id: 'where', label: 'Where are you?', placeholder: 'e.g. Sunlit window desk overlooking trees…' }),
  Object.freeze({ id: 'who', label: 'Who is present with you?', placeholder: 'e.g. Solo, close friends, or family…' }),
  Object.freeze({ id: 'doing', label: 'What are you doing?', placeholder: 'e.g. Taking a calm breath, walking, celebrating…' }),
  Object.freeze({ id: 'emotion', label: 'Emotion you feel', placeholder: 'e.g. Quiet pride, warmth, unhurried joy…' }),
  Object.freeze({ id: 'details', label: 'Small personal details', placeholder: 'e.g. Ceramic mug, worn notebook, golden hour light…' }),
]);

export const DEFAULT_STYLE_LINE =
  'Realistic candid cinematic photograph, 35mm film look, warm natural tones, crisp detail, generous breathing room, no text or logos.';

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
  // Always preserve Colors & Mood, Anchor Word, and Visual Framing when custom questions are present.
  const reservedIds = new Set(['mood-colors', 'anchor-feeling', 'self-depiction']);
  const reserved = VISION_COACH_INTERVIEW_QUESTIONS.filter((q) => reservedIds.has(q.id));
  const core = VISION_COACH_INTERVIEW_QUESTIONS.filter((q) => !reservedIds.has(q.id));
  const slotsForCore = Math.max(0, 12 - customQs.length - reserved.length);
  return [...customQs, ...core.slice(0, slotsForCore), ...reserved].slice(0, 12);
}

const CLARIFICATION_EXEMPT_IDS = new Set(['anchor-feeling', 'mood-colors', 'self-depiction']);

export function getClarificationHint(question, answer) {
  const qId = String(question?.id || '');
  if (CLARIFICATION_EXEMPT_IDS.has(qId)) return null;
  const trimmed = String(answer || '').trim();
  if (!trimmed) return null;
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length >= 4 && trimmed.length >= 15) return null;
  return 'Want to add one concrete detail or number so your visual tile feels unmistakably yours?';
}

function inferHaveDoBeBucket(topic = '', goalText = '') {
  const text = `${topic} ${goalText}`.toLowerCase();
  if (/(own|buy|house|home|car|savings|investment|cushion|debt|salary|income|₹|\$|laptop|gear|followers|financ|money)/.test(text)) {
    return 'have';
  }
  if (/(travel|trip|visit|trek|run|build|launch|ship|read|learn|start|give|talk|write|cook|practice|milestone|career|craft|skill|habit|experience)/.test(text)) {
    return 'do';
  }
  return 'be';
}

export function classifyHaveDoBe(goals = []) {
  const items = (goals || []).map((g, idx) => ({
    ...g,
    id: g.id || `goal-${idx + 1}`,
    bucket: ['have', 'do', 'be'].includes(g.bucket)
      ? g.bucket
      : inferHaveDoBeBucket(g.topic, g.goal),
    priority: Number.isFinite(g.priority) ? g.priority : idx + 1,
  }));

  const counts = { have: 0, do: 0, be: 0 };
  for (const item of items) counts[item.bucket] += 1;

  const imbalances = [];
  if (items.length >= 4) {
    if (counts.be === 0) {
      imbalances.push('Your board has no BE goals yet — add who you want to become (health, character, daily calm).');
    }
    if (counts.do === 0) {
      imbalances.push('Your board has no DO goals yet — add concrete experiences or actions that drive your outcomes.');
    }
    if (counts.have > counts.do + counts.be) {
      imbalances.push('HAVE outweighs DO + BE. Remember: you earn what you Have by what you Do and who you Become.');
    }
  }

  const allText = items.map((i) => `${i.topic || ''} ${i.goal || ''}`.toLowerCase());
  const clashes = [];
  const hasTravel = allText.some((t) => /(travel|trip|trek|flight|nomad|explore)/.test(t));
  const hasStrictFitness = allText.some((t) => /(gym|streak|daily workout|train every|marathon|10k|strength)/.test(t));
  if (hasTravel && hasStrictFitness) {
    clashes.push({
      id: 'clash-travel-fitness',
      title: 'Frequent travel vs. consistent training',
      note: 'Travel often interrupts gym streaks — decide which takes priority or define a simple travel workout rule.',
    });
  }
  const hasSaving = allText.some((t) => /(save|saving|debt|cushion|invest|frugal|budget)/.test(t));
  const hasBigBuy = allText.some((t) => /(car|jeep|house|upgrade|luxury|buy|gadget)/.test(t));
  if (hasSaving && hasBigBuy) {
    clashes.push({
      id: 'clash-saving-purchase',
      title: 'Aggressive saving vs. major purchase',
      note: 'Both compete for the same money — choose which milestone comes first in 2027.',
    });
  }
  const hasRest = allText.some((t) => /(calm|rest|slow|unhurried|peace|sleep|balance|simple)/.test(t));
  const hasHustle = allText.some((t) => /(business|startup|launch|youtube|1m|leadership|side project|hustle)/.test(t));
  if (hasRest && hasHustle) {
    clashes.push({
      id: 'clash-rest-ambition',
      title: 'Deep ambition vs. calm rest',
      note: 'Big builds can crowd out recovery — set a protected evening or Sunday boundary before starting.',
    });
  }

  return { items, counts, imbalances, clashes };
}

export function buildLocalNorthStarScenes(goals = [], answers = []) {
  const cleanAnswers = (answers || []).map((a) => String(a?.answer || '').trim()).filter(Boolean);
  const quietTruth = cleanAnswers[0] || goals[0]?.goal || 'building a calm, intentional 2027';
  const proudMoment = cleanAnswers[1] || 'sharing an unhurried evening that feels genuinely earned';
  const coreFeeling = cleanAnswers[2] || 'quiet pride and grounded momentum';

  return [
    {
      id: 'ns-scene-1',
      title: 'Golden-Hour Horizon',
      scene: `View from behind at golden hour standing on a quiet overlook, looking toward an open horizon. Warm 35mm light, calm posture, generous sky above. Subtle details reflecting: ${quietTruth}. Mood: ${coreFeeling}.`,
      why: `Directly honors what matters even if nobody ever finds out (${quietTruth}).`,
    },
    {
      id: 'ns-scene-2',
      title: 'Earned Quiet Evening',
      scene: `Warm sunlit space captured from an over-the-shoulder perspective: a notebook, soft evening lamp, and the calm scene of ${proudMoment}. Realistic candid photography, restrained tones, no extra text.`,
      why: `Centers your board on the real lived moment (${proudMoment}) instead of surface trophies.`,
    },
    {
      id: 'ns-scene-3',
      title: 'In Motion, Grounded',
      scene: `Candid cinematic shot from behind walking steadily forward into crisp morning light, representing ${coreFeeling}. Clean negative space, authentic textures, timeless color grading, face turned away.`,
      why: `Captures the feeling linking all your 2027 goals (${coreFeeling}) in one simple, memorable frame.`,
    },
  ];
}

export function buildSceneImagePrompt({
  goal = '',
  answers = {},
  styleLine = DEFAULT_STYLE_LINE,
  viewMode = 'from-behind',
  hasReferencePhoto = false,
  palette = null,
}) {
  const moment = String(answers.moment || goal || 'achieving this 2027 milestone').trim();
  const where = String(answers.where || 'a calm, authentic real-world location').trim();
  const who = String(answers.who || 'solo or in natural candid presence').trim();
  const doing = String(answers.doing || 'pausing to soak in the moment').trim();
  const emotion = String(answers.emotion || 'quiet pride and grounded warmth').trim();
  const details = String(answers.details || 'soft natural daylight, tactile lived-in details').trim();

  const framingLine =
    viewMode === 'reference-photo' && hasReferencePhoto
      ? 'Use the attached reference photograph to match hairstyle, skin tone, and build naturally without inventing any other person’s face.'
      : viewMode === 'environment'
        ? 'Environment and tactile objects only — no human faces or invented people.'
        : 'Camera positioned behind and slightly above; face turned away (silhouette / over-the-shoulder view) so the AI never gets facial features wrong.';

  const paletteLine =
    palette && Object.keys(palette).length > 0
      ? `Color mood: ${Object.values(palette).slice(0, 4).join(', ')}.`
      : '';

  return [
    `Subject & Moment: ${moment}.`,
    `Place: ${where}.`,
    `People & Action: ${who} — ${doing}.`,
    `Emotion: ${emotion}.`,
    `Personal Details: ${details}.`,
    `Framing & Safety: ${framingLine} Do NOT invent random strangers' faces. No stereotypes or clichés not requested by the user.`,
    paletteLine,
    String(styleLine || DEFAULT_STYLE_LINE).trim(),
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildBonusBoardPrompt({ quote = 'Make 2027 yours.', style = 'near-black' } = {}) {
  const bg = style === 'near-black' ? 'a near-black background (#0B0D12)' : 'a calm minimal editorial background';
  return [
    `Arrange these images into one clean 2027 vision board.`,
    `center.png goes in the middle and is approximately 4 times larger than the other images (the North Star).`,
    `Place the remaining images around it in a balanced grid with thin, even gaps on ${bg}.`,
    `Crop each image cleanly so its main subject stays visible. Do not redraw or alter any image.`,
    `Leave uncluttered empty space at the top for the lockscreen clock.`,
    `Under the grid, add this single line in a small elegant serif font: "${String(quote || 'Make 2027 yours.').trim()}".`,
    `Export two high-resolution PNG files: a phone wallpaper at 1290 × 2796 and an A2 wall print at 4961 × 7016.`,
  ].join('\n');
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
      id: String(a?.id || '').trim(),
      topic: String(a?.topic || '').trim(),
      question: String(a?.question || '').trim(),
      answer: String(a?.answer || '').trim(),
    }))
    .filter((a) => a.answer.length > 0 && a.id !== 'self-depiction' && !/visual framing/i.test(a.topic));

  const items = cleanAnswers.slice(0, 12).map((entry, idx) => {
    const topic = entry.topic || entry.question.split(' ').slice(0, 3).join(' ') || `Goal ${idx + 1}`;
    const goal = entry.answer.slice(0, 160);
    return {
      id: `profile-${idx + 1}`,
      topic,
      bucket: inferHaveDoBeBucket(topic, goal),
      goal,
      visualIdea: buildVisualIdeaForTopic(topic, goal),
      priority: idx + 1,
    };
  });

  // Pad to 8 items with neutral, stereotype-free 2027 goals if user skipped several steps
  for (const fallback of DEFAULT_GOAL_VISUALS) {
    if (items.length >= 8) break;
    if (!items.some((it) => it.topic.toLowerCase() === fallback.topic.toLowerCase())) {
      items.push({
        id: `profile-${items.length + 1}`,
        topic: fallback.topic,
        bucket: inferHaveDoBeBucket(fallback.topic, fallback.goal),
        goal: fallback.goal,
        visualIdea: fallback.visualIdea,
        priority: items.length + 1,
      });
    }
  }

  const moodLabel = template?.name || 'Editorial Clean';
  return items.slice(0, 12).map((item) => ({ ...item, styleHint: moodLabel }));
}

export function buildMasterImagePrompt({
  template,
  anchorQuote = '',
  profile = [],
  moodNote = '',
  hasReferencePhoto = false,
  northStar = null,
  styleLine = DEFAULT_STYLE_LINE,
}) {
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
    ? `Include subtle minimal typography near the upper-middle or bottom margin reading: "${anchorQuote}".`
    : 'Leave clean calm breathing room in the upper safe zone for optional lockscreen text.';

  const styleCue =
    tpl.id === 'soft-scrapbook'
      ? 'Warm Pinterest scrapbook aesthetic with delicate paper layering, subtle tape corners, and refined serif typography.'
      : tpl.id === 'near-black-editorial'
        ? 'Near-black gallery canvas (#0B0D12) with thin even gaps, central hero image ~4x larger, and small refined serif caption underneath.'
        : tpl.id === 'minimalist-neutral'
          ? 'Calm modern architectural grid with generous neutral breathing room and crisp sans/serif hierarchy.'
          : 'Structured editorial magazine grid with restrained paper textures and clean typography.';

  const faceRule = hasReferencePhoto
    ? 'Face & Identity Rule: ONLY use the user’s attached reference photo (or a cinematic from-behind view). Preserve natural features, skin tone, and hairstyle. Never invent random strangers’ faces.'
    : 'No-Invented-Face Rule: Do NOT invent or generate random people’s faces. Depict scenes strictly through environments, tactile objects, hands-in-frame, over-the-shoulder perspectives, or distant silhouettes.';

  const northStarLine = northStar?.sceneTitle || northStar?.scenePrompt
    ? `Central North Star Hero (~4x larger in center): ${northStar.sceneTitle ? `${northStar.sceneTitle} — ` : ''}${northStar.scenePrompt || northStar.quote || ''}`
    : '';

  return [
    `Create a vertical 9:16 phone lockscreen vision board wallpaper collage (clean 9:16 aspect ratio, exportable at 1290x2796 or 1320x2868).`,
    `Style & Mood: ${tpl.name} — ${styleCue}`,
    moodNote ? `User mood & color preference: ${moodNote}.` : '',
    paletteList ? `Color palette: ${paletteList}.` : '',
    `Safe Zones: Leave top ~20% uncluttered for clock/Dynamic Island and bottom ~18% clear for lockscreen controls.`,
    faceRule,
    `Anti-Stereotype Rule: Reflect ONLY the user’s actual goals and preferences. Do NOT add unsolicited gendered, luxury, beauty, or marriage clichés unless explicitly requested.`,
    northStarLine,
    quoteLine,
    `Visual tiles to feature (realistic tasteful photography, no watermarks or garbled text):`,
    visuals,
    `Consistent style line: ${String(styleLine || DEFAULT_STYLE_LINE).trim()}`,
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

export const NEAR_BLACK_VISION_THEME = Object.freeze({
  id: 'near-black-editorial',
  name: 'Near-Black Editorial',
  mood: 'Gallery-style near-black grid with thin even gaps, central North Star hero, and subtle serif quote',
  isCustom: false,
  palette: Object.freeze({
    background: '#0B0D12',
    surface: '#141720',
    primary: '#F4F1EA',
    accent: '#D8C39E',
    secondary: '#7C8594',
    muted: '#232836',
  }),
  areas: Object.freeze([
    Object.freeze({ id: 'have', name: 'Have' }),
    Object.freeze({ id: 'do', name: 'Do' }),
    Object.freeze({ id: 'be', name: 'Be' }),
    Object.freeze({ id: 'north-star', name: 'North Star' }),
  ]),
  questions: Object.freeze([]),
});

export const ALL_VISION_TEMPLATES = Object.freeze([
  ...PRESET_VISION_TEMPLATES,
  NEAR_BLACK_VISION_THEME,
]);

export function getVisionTemplateById(id, customTemplates = []) {
  const clean = String(id || '').trim();
  const preset = ALL_VISION_TEMPLATES.find((t) => t.id === clean);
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
  hasReferencePhoto = false,
  northStar = null,
  styleLine = DEFAULT_STYLE_LINE,
}) {
  const tpl = template || PRESET_VISION_TEMPLATES[0];
  const cleanAnswers = answers
    .map((a) => ({
      id: String(a?.id || '').trim(),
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
    hasReferencePhoto,
    northStar,
    styleLine,
  });

  return {
    title: userName ? `${userName}'s 2027 — ${tpl.name}` : `2027 Vision — ${tpl.name}`,
    template_id: tpl.id,
    anchor_quote: anchorQuote,
    palette: tpl.palette,
    areas,
    profile: effectiveProfile,
    north_star: northStar || {},
    style_line: String(styleLine || DEFAULT_STYLE_LINE).trim(),
    masterImagePrompt,
    wallpaper_mode: tpl.id === 'near-black-editorial' ? 'north-star' : 'collage',
  };
}
