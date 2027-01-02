import { z } from 'zod';

export const PLANNER_WORLDS = Object.freeze([
  { id: 'rose', label: 'Rose Glow', swatch: '#f472b6' },
  { id: 'violet', label: 'Violet Dusk', swatch: '#a78bfa' },
  { id: 'midnight', label: 'Midnight', swatch: '#38bdf8' },
  { id: 'sky', label: 'Clear Sky', swatch: '#60a5fa' },
  { id: 'stone', label: 'Warm Stone', swatch: '#d6bc9d' },
]);

export const PLANNER_WORLD_IDS = Object.freeze(PLANNER_WORLDS.map((w) => w.id));

export const PLANNER_AREAS = Object.freeze([
  { key: 'hop', label: 'Career & Craft', color: '#f472b6' },
  { key: 'content', label: 'Content', color: '#fb923c' },
  { key: 'mba', label: 'Learning', color: '#facc15' },
  { key: 'body', label: 'Body & Health', color: '#4ade80' },
  { key: 'mind', label: 'Mind & Calm', color: '#22d3ee' },
  { key: 'money', label: 'Money', color: '#60a5fa' },
  { key: 'love', label: 'Love & Circle', color: '#c084fc' },
  { key: 'travel', label: 'Travel & Joy', color: '#f87171' },
]);

export const PLANNER_AREA_KEYS = Object.freeze(PLANNER_AREAS.map((a) => a.key));
export const PLANNER_BLOCK_AREA_KEYS = Object.freeze([...PLANNER_AREA_KEYS, 'other']);
export const PLANNER_MEAL_SLOTS = Object.freeze(['breakfast', 'lunch', 'snack', 'dinner']);
export const PLANNER_DIETS = Object.freeze(['veg', 'egg', 'all']);
export const PLANNER_SPLIT_KEYS = Object.freeze(['A', 'B', 'C', 'D']);

export const PLANNER_DAY_NAMES = Object.freeze(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);

export const PLANNER_DEFAULT_FOOD = Object.freeze([
  { label: 'Moong dal chilla + mint chutney', diet: 'veg', tags: ['iron', 'protein'], items: ['Moong dal', 'Fresh mint', 'Green chilli', 'Ginger'] },
  { label: 'Poha with peanuts & lemon', diet: 'veg', tags: ['iron', 'c'], items: ['Poha', 'Peanuts', 'Lemon', 'Curry leaves'] },
  { label: 'Spinach paneer omelette / scramble', diet: 'egg', tags: ['iron', 'protein', 'c'], items: ['Eggs', 'Spinach', 'Paneer', 'Tomato'] },
  { label: 'Overnight oats with berries & chia', diet: 'veg', tags: ['gut', 'c'], items: ['Rolled oats', 'Curd', 'Berries', 'Chia seeds'] },
  { label: 'Ragi dosa + sambar', diet: 'veg', tags: ['iron', 'gut'], items: ['Ragi flour', 'Toor dal', 'Drumstick', 'Tamarind'] },
  { label: 'Boiled eggs + avocado toast', diet: 'egg', tags: ['protein'], items: ['Eggs', 'Sourdough bread', 'Avocado', 'Lemon'] },
  { label: 'Sprouts chaat with pomegranate', diet: 'veg', tags: ['iron', 'c', 'protein'], items: ['Mixed sprouts', 'Pomegranate', 'Lemon', 'Onion'] },
  { label: 'Palak dal + brown rice + salad', diet: 'veg', tags: ['iron', 'c'], items: ['Spinach', 'Toor dal', 'Brown rice', 'Cucumber'] },
  { label: 'Rajma chawal + kachumber', diet: 'veg', tags: ['iron', 'protein'], items: ['Rajma', 'Basmati rice', 'Tomato', 'Lemon'] },
  { label: 'Grilled chicken bowl + greens', diet: 'all', tags: ['protein', 'iron'], items: ['Chicken breast', 'Spinach', 'Bell pepper', 'Rice'] },
  { label: 'Chole + jeera rice + onion', diet: 'veg', tags: ['iron', 'protein', 'c'], items: ['Chickpeas', 'Basmati rice', 'Tomato', 'Lemon'] },
  { label: 'Curd rice with pomegranate', diet: 'veg', tags: ['gut', 'c'], items: ['Curd', 'Rice', 'Pomegranate', 'Mustard seeds'] },
  { label: 'Paneer bhurji + 2 phulkas', diet: 'veg', tags: ['protein', 'c'], items: ['Paneer', 'Whole wheat atta', 'Capsicum', 'Tomato'] },
  { label: 'Roasted chana + orange', diet: 'veg', tags: ['iron', 'c', 'protein'], items: ['Roasted chana', 'Oranges'] },
  { label: 'Greek yoghurt / hung curd + walnuts', diet: 'veg', tags: ['gut', 'protein'], items: ['Hung curd', 'Walnuts', 'Honey'] },
  { label: 'Guava + pumpkin seeds', diet: 'veg', tags: ['c', 'iron'], items: ['Guava', 'Pumpkin seeds'] },
  { label: 'Amla shot + almonds', diet: 'veg', tags: ['c', 'iron'], items: ['Amla', 'Almonds'] },
  { label: 'Khichdi with ghee & veggies', diet: 'veg', tags: ['gut', 'iron'], items: ['Moong dal', 'Rice', 'Carrots', 'Ghee'] },
  { label: 'Egg curry + millet roti', diet: 'egg', tags: ['protein', 'iron'], items: ['Eggs', 'Millet flour', 'Onion', 'Tomato'] },
  { label: 'Fish tikka + lemon salad', diet: 'all', tags: ['protein', 'c'], items: ['Fish fillet', 'Lemon', 'Mixed greens', 'Garlic'] },
  { label: 'Tofu stir-fry + bell peppers', diet: 'veg', tags: ['protein', 'iron', 'c'], items: ['Tofu', 'Bell pepper', 'Broccoli', 'Soy sauce'] },
]);

export const PLANNER_DEFAULT_SPLITS = Object.freeze([
  {
    split_key: 'A',
    title: 'Lower Body Strength',
    exercises: [
      { id: 'a1', name: 'Goblet / Barbell Squat', sets_reps: '4 × 8–10' },
      { id: 'a2', name: 'Romanian Deadlift', sets_reps: '3 × 10' },
      { id: 'a3', name: 'Walking Lunges', sets_reps: '3 × 12/leg' },
      { id: 'a4', name: 'Calf Raises', sets_reps: '3 × 15' },
    ],
  },
  {
    split_key: 'B',
    title: 'Upper Body Push & Pull',
    exercises: [
      { id: 'b1', name: 'Incline Dumbbell Press', sets_reps: '4 × 8–10' },
      { id: 'b2', name: 'Seated Cable Row', sets_reps: '4 × 10' },
      { id: 'b3', name: 'Overhead Press', sets_reps: '3 × 10' },
      { id: 'b4', name: 'Face Pulls', sets_reps: '3 × 15' },
    ],
  },
  {
    split_key: 'C',
    title: 'Glutes & Core',
    exercises: [
      { id: 'c1', name: 'Hip Thrust', sets_reps: '4 × 10' },
      { id: 'c2', name: 'Bulgarian Split Squat', sets_reps: '3 × 8/leg' },
      { id: 'c3', name: 'Dead Bug', sets_reps: '3 × 12' },
      { id: 'c4', name: 'Plank Hold', sets_reps: '3 × 45s' },
    ],
  },
  {
    split_key: 'D',
    title: 'Full Body & Cardio',
    exercises: [
      { id: 'd1', name: 'Kettlebell Swing', sets_reps: '4 × 15' },
      { id: 'd2', name: 'Lat Pulldown', sets_reps: '3 × 10' },
      { id: 'd3', name: 'Dumbbell Push-Up / Press', sets_reps: '3 × 12' },
      { id: 'd4', name: 'Incline Walk / Zone 2', sets_reps: '1 × 25 min' },
    ],
  },
]);

export const PLANNER_DEFAULT_GOALS = Object.freeze([
  { goal_key: 'hop_ship', area_key: 'hop', title: 'Ship flagship 2027 project', kind: 'milestone', target_value: 4, current_value: 0, unit: 'ch', is_secret: false, sort_order: 1 },
  { goal_key: 'hop_network', area_key: 'hop', title: '12 meaningful coffee chats', kind: 'counter', target_value: 12, current_value: 0, unit: 'chats', is_secret: false, sort_order: 2 },
  { goal_key: 'content_post', area_key: 'content', title: 'Post 30-day creative streak', kind: 'counter', target_value: 30, current_value: 0, unit: 'days', is_secret: false, sort_order: 3 },
  { goal_key: 'mba_books', area_key: 'mba', title: 'Finish 12 books in 2027', kind: 'counter', target_value: 12, current_value: 0, unit: 'books', is_secret: false, sort_order: 4 },
  { goal_key: 'mba_cert', area_key: 'mba', title: 'Complete key course / skill', kind: 'milestone', target_value: 4, current_value: 0, unit: 'ch', is_secret: false, sort_order: 5 },
  { goal_key: 'body_gym', area_key: 'body', title: '4 workouts / week consistency', kind: 'auto', target_value: 4, current_value: 0, unit: '/wk', is_secret: false, sort_order: 6 },
  { goal_key: 'mind_off', area_key: 'mind', title: 'Protect weekly day off', kind: 'auto', target_value: 1, current_value: 0, unit: '/wk', is_secret: false, sort_order: 7 },
  { goal_key: 'mind_calm', area_key: 'mind', title: 'Daily journal & no-phone wind-down', kind: 'milestone', target_value: 4, current_value: 0, unit: 'ch', is_secret: false, sort_order: 8 },
  { goal_key: 'money_jar', area_key: 'money', title: 'Emergency / dream savings jar', kind: 'jar', target_value: 50000, current_value: 0, unit: '₹', is_secret: false, sort_order: 9 },
  { goal_key: 'love_date', area_key: 'love', title: 'Weekly unplugged date / friend time', kind: 'auto', target_value: 1, current_value: 0, unit: '/wk', is_secret: false, sort_order: 10 },
  { goal_key: 'travel_trips', area_key: 'travel', title: 'Take 3 restorative trips', kind: 'counter', target_value: 3, current_value: 0, unit: 'trips', is_secret: false, sort_order: 11 },
  { goal_key: 'secret_wish', area_key: 'love', title: 'Private 2027 Secret Goal', kind: 'secret', target_value: 4, current_value: 0, unit: 'ch', is_secret: true, sort_order: 12 },
]);

export const PLANNER_CHAPTERS = Object.freeze([
  { key: 'ch1', label: 'Chapter 1', months: 'Jan – Mar', theme: 'Roots & rhythm' },
  { key: 'ch2', label: 'Chapter 2', months: 'Apr – Jun', theme: 'Momentum' },
  { key: 'ch3', label: 'Chapter 3', months: 'Jul – Sep', theme: 'Depth & craft' },
  { key: 'ch4', label: 'Chapter 4', months: 'Oct – Dec', theme: 'Harvest & glow' },
]);

const DAY_TOKEN_MAP = {
  mon: 0, monday: 0,
  tue: 1, tues: 1, tuesday: 1,
  wed: 2, wednesday: 2,
  thu: 3, thur: 3, thurs: 3, thursday: 3,
  fri: 4, friday: 4,
  sat: 5, saturday: 5,
  sun: 6, sunday: 6,
};

function parseTimeToMin(raw) {
  const m = String(raw || '').match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = m[2] ? Number(m[2]) : 0;
  const meridiem = m[3] ? m[3].toLowerCase() : '';
  if (minute < 0 || minute > 59) return null;
  if (meridiem === 'pm' && hour < 12) hour += 12;
  if (meridiem === 'am' && hour === 12) hour = 0;
  if (!meridiem && (hour < 6 || hour > 23)) return null;
  const total = hour * 60 + minute;
  return Math.max(360, Math.min(1380, total));
}

function inferAreaFromText(text) {
  const lower = text.toLowerCase();
  if (/\b(gym|walk|run|yoga|workout|pilates|swim|leg|upper|glute|sleep|doctor|dentist)\b/.test(lower)) return 'body';
  if (/\b(post|reel|video|edit|film|youtube|blog|newsletter|content)\b/.test(lower)) return 'content';
  if (/\b(study|mba|class|exam|read|book|course|notes|prep)\b/.test(lower)) return 'mba';
  if (/\b(pay|bill|rent|budget|bank|tax|save|invest|money|upi)\b/.test(lower)) return 'money';
  if (/\b(mum|mom|dad|friend|date|dinner|call|coffee|family|love|party)\b/.test(lower)) return 'love';
  if (/\b(trip|flight|train|pack|book hotel|travel|visa|beach)\b/.test(lower)) return 'travel';
  if (/\b(journal|meditate|therapy|breath|rest|calm|walk)\b/.test(lower)) return 'mind';
  if (/\b(work|meeting|ship|code|pitch|client|email|sprint|review)\b/.test(lower)) return 'hop';
  return 'other';
}

/**
 * Deterministic brain-dump line parser from the 2027 planner template.
 * Routes lines with a day/time into 'block', recurring lines into 'recurring',
 * and undated items into 'three' (if room) or 'later'.
 */
export function parseBrainDumpLine(rawLine, { todayDayIndex = 0 } = {}) {
  const original = String(rawLine || '').trim();
  if (!original) return null;

  const lower = original.toLowerCase();
  const isRecurring = /\bevery\b/.test(lower);

  const dayMatches = [];
  const dayRegex = /\b(monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thu|friday|fri|saturday|sat|sunday|sun)\b/gi;
  let dm;
  while ((dm = dayRegex.exec(original)) !== null) {
    const idx = DAY_TOKEN_MAP[dm[1].toLowerCase()];
    if (idx !== undefined && !dayMatches.includes(idx)) dayMatches.push(idx);
  }

  let hasTomorrow = false;
  if (/\btomorrow\b/i.test(original)) {
    hasTomorrow = true;
    const tomorrowIdx = (Number(todayDayIndex) + 1) % 7;
    if (!dayMatches.includes(tomorrowIdx)) dayMatches.push(tomorrowIdx);
  } else if (/\btoday\b/i.test(original) && dayMatches.length === 0) {
    dayMatches.push(((Number(todayDayIndex) % 7) + 7) % 7);
  }

  const timeMatch = original.match(/\b(\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/i)
    || original.match(/\bat\s+(\d{1,2}(?::\d{2})?)\b/i);
  const startMin = timeMatch ? parseTimeToMin(timeMatch[1]) : null;

  let title = original
    .replace(/\bevery\b/gi, '')
    .replace(dayRegex, '')
    .replace(/\btomorrow\b|\btoday\b/gi, '')
    .replace(/\bat\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?\b/gi, '')
    .replace(/\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/gi, '')
    .replace(/\s+/g, ' ')
    .replace(/^[-–—,:;\s]+|[-–—,:;\s]+$/g, '')
    .trim();

  if (!title) title = original.slice(0, 120);
  const areaKey = inferAreaFromText(title);

  if (dayMatches.length > 0 || startMin !== null) {
    return {
      destination: 'block',
      title: title.slice(0, 160),
      dayIndices: dayMatches.length > 0 ? dayMatches : [((Number(todayDayIndex) % 7) + 7) % 7],
      startMin: startMin ?? 540, // 9:00am default
      durationMin: 60,
      areaKey,
      isRecurring,
      hasTomorrow,
    };
  }

  return {
    destination: 'undated',
    title: title.slice(0, 160),
    areaKey,
  };
}

export function computePlannerDayScore({ waterCount = 0, sleepHours = null, steps = 0, readingPages = 0, supplements = {}, calmHabits = {} }) {
  let score = 0;
  if (Number(waterCount) >= 6) score += 1;
  if (sleepHours !== null && sleepHours !== undefined && Number(sleepHours) >= 7) score += 1;
  if (Number(steps) >= 7000) score += 1;
  if (Number(readingPages) >= 10) score += 1;
  const suppObj = supplements && typeof supplements === 'object' ? supplements : {};
  if (suppObj.iron || suppObj.c || suppObj.pro) score += 1;
  const calmObj = calmHabits && typeof calmHabits === 'object' ? calmHabits : {};
  if (calmObj.nophone) score += 1;
  if (calmObj.journal) score += 1;
  return score;
}

export function computeWheelAverage(ratings = {}) {
  const vals = PLANNER_AREA_KEYS
    .map((k) => Number(ratings[k]))
    .filter((v) => Number.isFinite(v) && v >= 1 && v <= 10);
  if (vals.length === 0) return 0;
  return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
}

export function filterFoodByDiet(foodList = PLANNER_DEFAULT_FOOD, diet = 'all') {
  if (diet === 'veg') return foodList.filter((f) => f.diet === 'veg');
  if (diet === 'egg') return foodList.filter((f) => f.diet === 'veg' || f.diet === 'egg');
  return [...foodList];
}

export function buildAutoWeekMeals(weekDates, diet = 'all', foodList = PLANNER_DEFAULT_FOOD) {
  const pool = filterFoodByDiet(foodList, diet);
  const safePool = pool.length > 0 ? pool : PLANNER_DEFAULT_FOOD;
  const meals = [];
  let idx = 0;
  for (const mealDate of weekDates) {
    for (const slot of PLANNER_MEAL_SLOTS) {
      const pick = safePool[idx % safePool.length];
      meals.push({
        meal_date: mealDate,
        slot,
        label: pick.label,
        tags: [...pick.tags],
      });
      idx += 1;
    }
  }
  return meals;
}

export function buildShoppingListFromMeals(meals = [], foodList = PLANNER_DEFAULT_FOOD) {
  const lookup = new Map(foodList.map((f) => [f.label.toLowerCase(), f.items || []]));
  const seen = new Map();
  for (const m of meals) {
    const label = String(m?.label || '').trim();
    if (!label) continue;
    const ingredients = lookup.get(label.toLowerCase());
    if (ingredients && ingredients.length > 0) {
      for (const ing of ingredients) {
        const key = ing.trim().toLowerCase();
        if (!seen.has(key)) seen.set(key, ing.trim());
      }
    }
  }
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
}

export function countIronBoostMeals(meals = []) {
  return meals.filter((m) => Array.isArray(m?.tags) && m.tags.includes('iron')).length;
}

export function computePostingStreak(postedDates = [], todayISO) {
  const set = new Set(postedDates);
  let streak = 0;
  if (!todayISO) return 0;
  const [y, m, d] = todayISO.split('-').map(Number);
  const cursor = new Date(Date.UTC(y, m - 1, d));
  // Allow streak to continue if today isn't posted yet but yesterday was.
  const todayStr = cursor.toISOString().slice(0, 10);
  if (!set.has(todayStr)) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  for (let i = 0; i < 400; i += 1) {
    const iso = cursor.toISOString().slice(0, 10);
    if (!set.has(iso)) break;
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}

// --- Zod Schemas ---
export const plannerPrefsPatchSchema = z
  .object({
    world: z.enum(PLANNER_WORLD_IDS).optional(),
    sound_enabled: z.boolean().optional(),
    diet: z.enum(PLANNER_DIETS).optional(),
    rest_seconds: z.union([z.literal(60), z.literal(90), z.literal(120)]).optional(),
    auto_rest: z.boolean().optional(),
    day_off: z.number().int().min(0).max(6).optional(),
    word_from: z.string().trim().min(1).max(40).optional(),
    word_to: z.string().trim().min(1).max(40).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Provide at least one preference to update' });

export const plannerDailyPutSchema = z.object({
  energy: z.number().int().min(1).max(5).nullable().optional(),
  sleep_hours: z.number().min(0).max(16).nullable().optional(),
  supplements: z
    .object({
      iron: z.boolean().optional(),
      c: z.boolean().optional(),
      pro: z.boolean().optional(),
    })
    .optional(),
  steps: z.number().int().min(0).max(100000).optional(),
  reading_pages: z.number().int().min(0).max(2000).optional(),
  calm_habits: z
    .object({
      nophone: z.boolean().optional(),
      journal: z.boolean().optional(),
      date: z.boolean().optional(),
    })
    .optional(),
  posted: z.boolean().optional(),
  one_line: z.string().max(280).optional(),
  my_three: z.array(z.object({ text: z.string().max(160), done: z.boolean() })).max(3).optional(),
  gym_done: z.boolean().optional(),
  // Optional synced updates forwarded directly to daily_logs
  water_count: z.number().int().min(0).max(100).optional(),
  mood_pixel: z
    .enum(['peak', 'great', 'good', 'calm', 'low', 'rough', ''])
    .nullable()
    .optional(),
});

export const plannerBlockCreateSchema = z.object({
  week_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  title: z.string().trim().min(1).max(160),
  day_index: z.number().int().min(0).max(6),
  start_min: z.number().int().min(360).max(1380),
  duration_min: z.number().int().min(15).max(720).default(60),
  area_key: z.enum(PLANNER_BLOCK_AREA_KEYS).default('other'),
  is_recurring: z.boolean().default(false),
  recurrence_days: z.array(z.number().int().min(0).max(6)).max(7).default([]),
});

export const plannerBlockPatchSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    day_index: z.number().int().min(0).max(6).optional(),
    start_min: z.number().int().min(360).max(1380).optional(),
    duration_min: z.number().int().min(15).max(720).optional(),
    area_key: z.enum(PLANNER_BLOCK_AREA_KEYS).optional(),
    is_done: z.boolean().optional(),
    week_key: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    week_done: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'No updates provided' });

export const plannerMealPutSchema = z.object({
  label: z.string().trim().max(160),
  tags: z.array(z.string().trim().max(24)).max(6).default([]),
  eaten: z.boolean().optional(),
});

export const plannerWorkoutSplitPutSchema = z.object({
  title: z.string().trim().min(1).max(120),
  exercises: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(40),
        name: z.string().trim().min(1).max(120),
        sets_reps: z.string().trim().min(1).max(40),
      }),
    )
    .max(20),
});

export const plannerWorkoutLogPutSchema = z.object({
  warmup: z.array(z.boolean()).max(6).optional(),
  sets_done: z.record(z.string(), z.array(z.boolean()).max(10)).optional(),
  weights_kg: z.record(z.string(), z.union([z.number().min(0).max(1000), z.string().max(16), z.null()])).optional(),
  completed: z.boolean().optional(),
});

export const plannerGoalPatchSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    target_value: z.number().min(0).max(10000000).optional(),
    current_value: z.number().min(0).max(10000000).optional(),
    unit: z.string().max(30).optional(),
    chapters: z
      .object({
        ch1: z.boolean().optional(),
        ch2: z.boolean().optional(),
        ch3: z.boolean().optional(),
        ch4: z.boolean().optional(),
      })
      .optional(),
    is_secret: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'No updates provided' });

export const plannerGoalCreateSchema = z.object({
  area_key: z.enum(PLANNER_AREA_KEYS),
  title: z.string().trim().min(1).max(160),
  kind: z.enum(['milestone', 'counter', 'jar', 'auto', 'secret']).default('milestone'),
  target_value: z.number().min(0).max(10000000).default(4),
  current_value: z.number().min(0).max(10000000).default(0),
  unit: z.string().max(30).default(''),
  is_secret: z.boolean().default(false),
});

export const plannerStoryPutSchema = z.object({
  proud_of: z.string().max(4000).default(''),
  drained_me: z.string().max(4000).default(''),
  becoming: z.string().max(4000).default(''),
  swaps: z
    .array(z.object({ from: z.string().max(160), to: z.string().max(160) }))
    .max(6)
    .default([]),
});
