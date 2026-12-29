/**
 * Built-in, stereotype-free Vision Board preset templates + helpers
 * shared across server, AI Coach, and client UI.
 */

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

export function buildLocalVisionCoachDraft({ template, answers = [], userName = '' }) {
  const tpl = template || PRESET_VISION_TEMPLATES[0];
  const cleanAnswers = answers
    .map((a) => ({
      question: String(a?.question || '').trim(),
      answer: String(a?.answer || '').trim(),
    }))
    .filter((a) => a.answer.length > 0);

  const areas = (tpl.areas || []).slice(0, 5).map((area, idx) => {
    const matched = cleanAnswers[idx];
    const text = matched
      ? matched.answer.slice(0, 220)
      : `Small, steady steps in ${area.name} every week of 2027.`;
    return {
      id: area.id || `area-${idx + 1}`,
      name: area.name,
      items: [
        {
          id: `coach-${idx + 1}`,
          type: 'text',
          content: text,
        },
      ],
    };
  });

  const firstAnswer = cleanAnswers[0]?.answer || '';
  const anchorQuote = firstAnswer
    ? `${firstAnswer.split(/[.!?\n]/)[0].trim().slice(0, 120)}`
    : 'Steady, intentional progress throughout 2027.';

  return {
    title: userName ? `${userName}'s 2027 — ${tpl.name}` : `2027 Vision — ${tpl.name}`,
    template_id: tpl.id,
    anchor_quote: anchorQuote,
    palette: tpl.palette,
    areas,
    wallpaper_mode: 'collage',
  };
}
