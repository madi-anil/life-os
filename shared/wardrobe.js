export const WARDROBE_CATEGORIES = Object.freeze([
  'tops',
  'bottoms',
  'dresses',
  'ethnic',
  'outerwear',
  'footwear',
  'watches',
  'bags',
  'accessories',
]);

export const WARDROBE_SEASONS = Object.freeze(['summer', 'monsoon', 'winter', 'all']);

export const WARDROBE_OCCASIONS = Object.freeze([
  'casual',
  'work',
  'formal',
  'party',
  'gym',
  'travel',
  'festive',
]);

const CATEGORY_TO_SLOT = Object.freeze({
  tops: 'top',
  bottoms: 'bottom',
  dresses: 'dress',
  ethnic: 'dress',
  outerwear: 'outerwear',
  footwear: 'footwear',
  watches: 'watch',
  bags: 'bag',
  accessories: 'accessory',
});

const COLOR_SYNONYMS = Object.freeze({
  gray: 'grey',
  grey: 'grey',
  'off-white': 'ivory',
  offwhite: 'ivory',
});

const KNOWN_COLORS = Object.freeze([
  'black',
  'white',
  'navy',
  'blue',
  'red',
  'maroon',
  'burgundy',
  'green',
  'olive',
  'sage',
  'beige',
  'cream',
  'ivory',
  'off-white',
  'brown',
  'tan',
  'camel',
  'grey',
  'gray',
  'charcoal',
  'pink',
  'blush',
  'yellow',
  'mustard',
  'orange',
  'rust',
  'purple',
  'lavender',
  'gold',
  'silver',
  'indigo',
  'teal',
  'khaki',
  'peach',
  'coral',
]);

const GENERIC_CATEGORY_WORDS = new Set([
  'top',
  'tops',
  'bottom',
  'bottoms',
  'dress',
  'dresses',
  'ethnic',
  'outerwear',
  'footwear',
  'shoe',
  'shoes',
  'watch',
  'watches',
  'bag',
  'bags',
  'accessory',
  'accessories',
]);

const CATEGORY_WORD_MAP = Object.freeze({
  top: 'tops',
  tops: 'tops',
  shirt: 'tops',
  shirts: 'tops',
  tshirt: 'tops',
  tshirts: 'tops',
  't-shirt': 'tops',
  't-shirts': 'tops',
  tee: 'tops',
  tees: 'tops',
  blouse: 'tops',
  blouses: 'tops',
  polo: 'tops',
  polos: 'tops',
  tank: 'tops',
  tanks: 'tops',
  sweater: 'tops',
  sweaters: 'tops',
  hoodie: 'tops',
  hoodies: 'tops',
  sweatshirt: 'tops',
  sweatshirts: 'tops',
  knit: 'tops',
  knits: 'tops',
  pullover: 'tops',
  tunic: 'tops',
  tunics: 'tops',
  bottom: 'bottoms',
  bottoms: 'bottoms',
  pant: 'bottoms',
  pants: 'bottoms',
  trouser: 'bottoms',
  trousers: 'bottoms',
  jean: 'bottoms',
  jeans: 'bottoms',
  chino: 'bottoms',
  chinos: 'bottoms',
  short: 'bottoms',
  shorts: 'bottoms',
  skirt: 'bottoms',
  skirts: 'bottoms',
  legging: 'bottoms',
  leggings: 'bottoms',
  jogger: 'bottoms',
  joggers: 'bottoms',
  cargo: 'bottoms',
  cargos: 'bottoms',
  slack: 'bottoms',
  slacks: 'bottoms',
  culotte: 'bottoms',
  culottes: 'bottoms',
  palazzo: 'bottoms',
  palazzos: 'bottoms',
  dress: 'dresses',
  dresses: 'dresses',
  gown: 'dresses',
  gowns: 'dresses',
  jumpsuit: 'dresses',
  jumpsuits: 'dresses',
  romper: 'dresses',
  rompers: 'dresses',
  sundress: 'dresses',
  ethnic: 'ethnic',
  saree: 'ethnic',
  sarees: 'ethnic',
  sari: 'ethnic',
  saris: 'ethnic',
  kurta: 'ethnic',
  kurtas: 'ethnic',
  kurti: 'ethnic',
  kurtis: 'ethnic',
  lehenga: 'ethnic',
  lehengas: 'ethnic',
  sherwani: 'ethnic',
  sherwanis: 'ethnic',
  salwar: 'ethnic',
  anarkali: 'ethnic',
  dupatta: 'ethnic',
  dhoti: 'ethnic',
  churidar: 'ethnic',
  traditional: 'ethnic',
  outerwear: 'outerwear',
  jacket: 'outerwear',
  jackets: 'outerwear',
  coat: 'outerwear',
  coats: 'outerwear',
  blazer: 'outerwear',
  blazers: 'outerwear',
  cardigan: 'outerwear',
  cardigans: 'outerwear',
  shrug: 'outerwear',
  shrugs: 'outerwear',
  trench: 'outerwear',
  parka: 'outerwear',
  windbreaker: 'outerwear',
  overcoat: 'outerwear',
  bomber: 'outerwear',
  vest: 'outerwear',
  vests: 'outerwear',
  footwear: 'footwear',
  shoe: 'footwear',
  shoes: 'footwear',
  sneaker: 'footwear',
  sneakers: 'footwear',
  trainer: 'footwear',
  trainers: 'footwear',
  boot: 'footwear',
  boots: 'footwear',
  sandal: 'footwear',
  sandals: 'footwear',
  heel: 'footwear',
  heels: 'footwear',
  flat: 'footwear',
  flats: 'footwear',
  loafer: 'footwear',
  loafers: 'footwear',
  slipper: 'footwear',
  slippers: 'footwear',
  slide: 'footwear',
  slides: 'footwear',
  mule: 'footwear',
  mules: 'footwear',
  kolhapuri: 'footwear',
  jutti: 'footwear',
  juttis: 'footwear',
  oxford: 'footwear',
  oxfords: 'footwear',
  watch: 'watches',
  watches: 'watches',
  timepiece: 'watches',
  timepieces: 'watches',
  chronograph: 'watches',
  smartwatch: 'watches',
  bag: 'bags',
  bags: 'bags',
  tote: 'bags',
  totes: 'bags',
  backpack: 'bags',
  backpacks: 'bags',
  purse: 'bags',
  purses: 'bags',
  clutch: 'bags',
  clutches: 'bags',
  sling: 'bags',
  slings: 'bags',
  crossbody: 'bags',
  satchel: 'bags',
  handbag: 'bags',
  handbags: 'bags',
  duffel: 'bags',
  duffle: 'bags',
  wallet: 'bags',
  wallets: 'bags',
  accessory: 'accessories',
  accessories: 'accessories',
  belt: 'accessories',
  belts: 'accessories',
  scarf: 'accessories',
  scarves: 'accessories',
  hat: 'accessories',
  hats: 'accessories',
  cap: 'accessories',
  caps: 'accessories',
  sunglass: 'accessories',
  sunglasses: 'accessories',
  shades: 'accessories',
  jewelry: 'accessories',
  jewellery: 'accessories',
  necklace: 'accessories',
  bracelet: 'accessories',
  ring: 'accessories',
  earring: 'accessories',
  earrings: 'accessories',
  tie: 'accessories',
  ties: 'accessories',
  beanie: 'accessories',
  sock: 'accessories',
  socks: 'accessories',
});

const OCCASION_WORD_MAP = Object.freeze({
  casual: 'casual',
  everyday: 'casual',
  weekend: 'casual',
  work: 'work',
  office: 'work',
  meeting: 'work',
  formal: 'formal',
  interview: 'formal',
  party: 'party',
  dinner: 'party',
  evening: 'party',
  gym: 'gym',
  workout: 'gym',
  fitness: 'gym',
  running: 'gym',
  travel: 'travel',
  trip: 'travel',
  vacation: 'travel',
  flight: 'travel',
  festive: 'festive',
  wedding: 'festive',
  festival: 'festive',
  celebration: 'festive',
});

const SEASON_WORD_MAP = Object.freeze({
  summer: 'summer',
  hot: 'summer',
  sunny: 'summer',
  monsoon: 'monsoon',
  rain: 'monsoon',
  rainy: 'monsoon',
  wet: 'monsoon',
  winter: 'winter',
  cold: 'winter',
  chilly: 'winter',
  all: 'all',
});

const QUERY_STOP_WORDS = new Set([
  'do',
  'does',
  'did',
  'i',
  'me',
  'my',
  'mine',
  'we',
  'own',
  'have',
  'got',
  'has',
  'how',
  'many',
  'much',
  'what',
  'which',
  'who',
  'show',
  'list',
  'find',
  'count',
  'tell',
  'give',
  'any',
  'some',
  'all',
  'are',
  'is',
  'was',
  'there',
  'in',
  'on',
  'at',
  'of',
  'for',
  'to',
  'with',
  'from',
  'the',
  'a',
  'an',
  'closet',
  'wardrobe',
  'items',
  'item',
  'pieces',
  'piece',
  'clothes',
  'wear',
  'wearing',
  'please',
  'can',
  'you',
  'pair',
  'pairs',
  'and',
  'or',
]);

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const DAY_MS = 86400000;

function readProp(item, snake, camel, fallback = undefined) {
  if (!item || typeof item !== 'object') return fallback;
  if (item[snake] !== undefined) return item[snake];
  if (item[camel] !== undefined) return item[camel];
  return fallback;
}

function normalizeList(value) {
  if (Array.isArray(value)) {
    return value
      .map((entry) => String(entry || '').trim().toLowerCase())
      .filter(Boolean);
  }
  if (typeof value === 'string' && value.trim()) {
    return value
      .split(/[;,|]/)
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean);
  }
  return [];
}

function isActiveItem(item) {
  if (!item || typeof item !== 'object') return false;
  const active = readProp(item, 'is_active', 'isActive', true);
  return active !== false;
}

function getItemCategory(item) {
  return String(item?.category || '').trim().toLowerCase();
}

function getItemColor(item) {
  if (typeof item?.color === 'string' && item.color.trim()) {
    return item.color.trim().toLowerCase();
  }
  const colors = normalizeList(item?.colors);
  return colors.join(' ').trim().toLowerCase();
}

function getItemSeasons(item) {
  const seasons = normalizeList(readProp(item, 'seasons', 'season', null));
  if (seasons.length > 0) return seasons;
  return normalizeList(item?.season);
}

function getItemOccasions(item) {
  const occasions = normalizeList(readProp(item, 'occasions', 'occasion', null));
  if (occasions.length > 0) return occasions;
  return normalizeList(item?.occasion);
}

function round2(num) {
  return Math.round(num * 100) / 100;
}

function createRng(seed) {
  if (seed === undefined || seed === null || seed === '') {
    return Math.random;
  }
  let hash = 2166136261;
  const str = String(seed);
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  let state = hash >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickRandom(pool, rng) {
  if (!pool || pool.length === 0) return null;
  const idx = Math.floor(rng() * pool.length);
  return pool[Math.min(pool.length - 1, Math.max(0, idx))];
}

function matchesSeason(item, seasonFilter) {
  if (!seasonFilter) return true;
  const target = seasonFilter.toLowerCase();
  if (target === 'all') return true;
  const itemSeasons = getItemSeasons(item);
  if (itemSeasons.length === 0) return true;
  return itemSeasons.includes('all') || itemSeasons.includes(target);
}

function matchesOccasion(item, occasionFilter) {
  if (!occasionFilter) return true;
  const target = occasionFilter.toLowerCase();
  const itemOccasions = getItemOccasions(item);
  if (itemOccasions.length === 0) return false;
  return itemOccasions.includes(target);
}

function emptySlots() {
  return {
    top: null,
    bottom: null,
    dress: null,
    outerwear: null,
    footwear: null,
    watch: null,
    bag: null,
    accessory: null,
  };
}

function buildOutfitSummary(chosenItems) {
  if (!chosenItems || chosenItems.length === 0) {
    return 'No matching pieces found yet. Clear a filter or add a few wardrobe items.';
  }
  return chosenItems.map((item) => item?.name || item?.category || 'Item').join(' + ');
}

/**
 * Generates a shuffled outfit from active wardrobe items matching optional occasion/season filters.
 * Preserves every locked item whose ID is in lockedIds and avoids combining dress/ethnic with top+bottom
 * unless explicitly locked.
 */
export function generateShuffleOutfit(
  items = [],
  { lockedIds = [], occasion = '', season = '', seed } = {},
) {
  const list = Array.isArray(items) ? items : [];
  const rng = createRng(seed);
  const lockedSet = new Set((Array.isArray(lockedIds) ? lockedIds : []).map((id) => String(id)));
  const normOccasion = typeof occasion === 'string' ? occasion.trim().toLowerCase() : '';
  const normSeason = typeof season === 'string' ? season.trim().toLowerCase() : '';

  const slots = emptySlots();
  const chosenItems = [];
  const chosenIds = new Set();

  // Preserve locked items verbatim even if they do not match active filters.
  for (const item of list) {
    if (!item || item.id === undefined || item.id === null) continue;
    const key = String(item.id);
    if (!lockedSet.has(key) || chosenIds.has(key)) continue;
    chosenItems.push(item);
    chosenIds.add(key);
    const slot = CATEGORY_TO_SLOT[getItemCategory(item)];
    if (slot && !slots[slot]) {
      slots[slot] = item;
    }
  }

  const eligible = list.filter((item) => {
    if (!isActiveItem(item)) return false;
    if (item.id !== undefined && item.id !== null && chosenIds.has(String(item.id))) return false;
    return matchesOccasion(item, normOccasion) && matchesSeason(item, normSeason);
  });

  const byCategory = (cats) => eligible.filter((item) => cats.includes(getItemCategory(item)));

  const assign = (slot, item) => {
    if (!item || slots[slot]) return;
    const key = item.id !== undefined && item.id !== null ? String(item.id) : null;
    if (key && chosenIds.has(key)) return;
    slots[slot] = item;
    chosenItems.push(item);
    if (key) chosenIds.add(key);
  };

  const hasLockedDress = Boolean(slots.dress);
  const hasLockedSeparates = Boolean(slots.top || slots.bottom);

  const dressPool = byCategory(['dresses', 'ethnic']);
  const topPool = byCategory(['tops']);
  const bottomPool = byCategory(['bottoms']);

  if (hasLockedDress) {
    // Do not auto-add separates over a locked one-piece/ethnic look.
  } else if (hasLockedSeparates) {
    if (!slots.top) assign('top', pickRandom(topPool, rng));
    if (!slots.bottom) assign('bottom', pickRandom(bottomPool, rng));
  } else {
    const canDress = dressPool.length > 0;
    const canSeparates = topPool.length > 0 || bottomPool.length > 0;
    if (canDress && (!canSeparates || rng() < 0.35)) {
      assign('dress', pickRandom(dressPool, rng));
    } else if (canSeparates) {
      assign('top', pickRandom(topPool, rng));
      assign('bottom', pickRandom(bottomPool, rng));
    }
  }

  if (!slots.footwear) {
    assign('footwear', pickRandom(byCategory(['footwear']), rng));
  }

  const outerwearPool = byCategory(['outerwear']);
  const outerwearChance = normSeason === 'winter' || normSeason === 'monsoon' ? 0.9 : 0.45;
  if (!slots.outerwear && outerwearPool.length > 0 && rng() < outerwearChance) {
    assign('outerwear', pickRandom(outerwearPool, rng));
  }

  const watchPool = byCategory(['watches']);
  if (!slots.watch && watchPool.length > 0 && rng() < 0.65) {
    assign('watch', pickRandom(watchPool, rng));
  }

  const bagPool = byCategory(['bags']);
  if (!slots.bag && bagPool.length > 0 && rng() < 0.5) {
    assign('bag', pickRandom(bagPool, rng));
  }

  const accessoryPool = byCategory(['accessories']);
  if (!slots.accessory && accessoryPool.length > 0 && rng() < 0.5) {
    assign('accessory', pickRandom(accessoryPool, rng));
  }

  return {
    items: chosenItems,
    slots,
    summary: buildOutfitSummary(chosenItems),
  };
}

function normalizeColorToken(token) {
  return COLOR_SYNONYMS[token] || token;
}

function singularStem(word) {
  if (word.endsWith('ies') && word.length > 4) return `${word.slice(0, -3)}y`;
  if (word.endsWith('es') && word.length > 4 && /(sh|ch|x|s|z)es$/.test(word)) {
    return word.slice(0, -2);
  }
  if (word.endsWith('s') && word.length > 3 && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

function tokenizeQuery(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[?!.,;:"'()[\]{}]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Answers plain-English inventory questions against the user's wardrobe items.
 */
export function queryWardrobeInventory(items = [], question = '') {
  const list = (Array.isArray(items) ? items : []).filter(isActiveItem);
  const raw = String(question || '').trim();
  const lower = raw.toLowerCase();
  const tokens = tokenizeQuery(raw);

  const intent = /\bhow\s+many\b/.test(lower)
    ? 'count'
    : /\b(do\s+i\s+(own|have)|have\s+i\s+got|got\s+any|any)\b/.test(lower)
      ? 'exists'
      : 'list';

  const colors = [];
  const categories = [];
  const occasions = [];
  const seasons = [];
  const subtypeTerms = [];
  const keywords = [];

  for (const token of tokens) {
    const normColor = normalizeColorToken(token);
    if (KNOWN_COLORS.includes(token) || KNOWN_COLORS.includes(normColor)) {
      if (!colors.includes(normColor)) colors.push(normColor);
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(CATEGORY_WORD_MAP, token)) {
      const cat = CATEGORY_WORD_MAP[token];
      if (!categories.includes(cat)) categories.push(cat);
      if (!GENERIC_CATEGORY_WORDS.has(token)) {
        const stem = singularStem(token);
        if (!subtypeTerms.includes(stem)) subtypeTerms.push(stem);
      }
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(OCCASION_WORD_MAP, token)) {
      const occ = OCCASION_WORD_MAP[token];
      if (!occasions.includes(occ)) occasions.push(occ);
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(SEASON_WORD_MAP, token)) {
      const sea = SEASON_WORD_MAP[token];
      if (!seasons.includes(sea)) seasons.push(sea);
      continue;
    }
    if (!QUERY_STOP_WORDS.has(token) && token.length >= 2) {
      if (!keywords.includes(token)) keywords.push(token);
    }
  }

  const matches = list.filter((item) => {
    const name = String(item?.name || '').toLowerCase();
    const color = getItemColor(item);
    const brand = String(item?.brand || '').toLowerCase();
    const notes = String(item?.notes || '').toLowerCase();
    const cat = getItemCategory(item);
    const itemOccasions = getItemOccasions(item);
    const itemSeasons = getItemSeasons(item);
    const searchable = [name, color, brand, notes, cat, ...itemOccasions, ...itemSeasons]
      .join(' ')
      .toLowerCase();
    const normalizedSearchable = searchable
      .replace(/\bgray\b/g, 'grey')
      .replace(/\boff-white\b|\boffwhite\b/g, 'ivory');

    if (categories.length > 0 && !categories.includes(cat)) return false;

    if (colors.length > 0) {
      const colorOk = colors.every((c) => normalizedSearchable.includes(c));
      if (!colorOk) return false;
    }

    if (occasions.length > 0) {
      const occOk = occasions.some(
        (occ) => itemOccasions.includes(occ) || normalizedSearchable.includes(occ),
      );
      if (!occOk) return false;
    }

    if (seasons.length > 0) {
      const seaOk = seasons.some(
        (sea) =>
          itemSeasons.includes('all') ||
          itemSeasons.includes(sea) ||
          normalizedSearchable.includes(sea),
      );
      if (!seaOk) return false;
    }

    if (subtypeTerms.length > 0) {
      const textOnly = [name, brand, notes].join(' ').toLowerCase();
      const subtypeOk = subtypeTerms.some((term) => textOnly.includes(term));
      if (!subtypeOk) return false;
    }

    if (keywords.length > 0) {
      const kwOk = keywords.every((kw) => {
        const stem = singularStem(kw);
        return normalizedSearchable.includes(kw) || normalizedSearchable.includes(stem);
      });
      if (!kwOk) return false;
    }

    return true;
  });

  const count = matches.length;
  const descriptors = [...colors, ...subtypeTerms, ...categories.filter(() => subtypeTerms.length === 0), ...keywords];
  const label = descriptors.length > 0 ? descriptors.join(' ') : 'matching items';

  let summary;
  if (intent === 'count') {
    summary =
      count === 0
        ? `You have 0 ${label} in your wardrobe.`
        : `You have ${count} ${label} item${count === 1 ? '' : 's'} in your wardrobe.`;
  } else if (intent === 'exists') {
    summary =
      count === 0
        ? `No ${label} found in your wardrobe yet.`
        : `Yes — found ${count} ${label} item${count === 1 ? '' : 's'} (${matches.slice(0, 3).map((m) => m.name).filter(Boolean).join(', ')}).`;
  } else if (count === 0) {
    summary = `No matching items found for "${raw}".`;
  } else {
    summary = `Found ${count} matching item${count === 1 ? '' : 's'}.`;
  }

  return {
    count,
    summary,
    matches,
    filters: {
      colors,
      categories,
      occasions,
      seasons,
      keywords,
      intent,
    },
  };
}

/**
 * Computes wardrobe analytics including cost-per-wear, most worn, best value,
 * category distribution, and closet ghosts (never worn or stale > 60 days).
 * Accepts both snake_case DB rows and camelCase objects.
 */
export function computeWardrobeInsights(items = [], nowIso = new Date().toISOString()) {
  const list = (Array.isArray(items) ? items : []).filter(isActiveItem);
  const nowMs = Date.parse(nowIso);
  const effectiveNowMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  const staleCutoffMs = effectiveNowMs - 60 * DAY_MS;

  const categoryCounts = {};
  for (const cat of WARDROBE_CATEGORIES) categoryCounts[cat] = 0;

  let totalWears = 0;
  let totalValue = 0;
  let pricedWornValue = 0;
  let pricedWornCount = 0;

  const enriched = list.map((item) => {
    const rawPrice = readProp(item, 'purchase_price', 'purchasePrice', null);
    const parsedPrice =
      rawPrice === null || rawPrice === undefined || rawPrice === '' ? null : Number(rawPrice);
    const purchasePrice = Number.isFinite(parsedPrice) && parsedPrice >= 0 ? parsedPrice : null;

    const rawWears = readProp(item, 'wear_count', 'wearCount', 0);
    const wearCount = Math.max(0, Math.floor(Number(rawWears) || 0));

    const lastWornAt = readProp(item, 'last_worn_at', 'lastWornAt', null) || null;
    const costPerWear =
      wearCount > 0 && purchasePrice !== null ? round2(purchasePrice / wearCount) : null;

    const category = getItemCategory(item) || 'accessories';
    categoryCounts[category] = (categoryCounts[category] || 0) + 1;

    totalWears += wearCount;
    if (purchasePrice !== null) totalValue += purchasePrice;
    if (purchasePrice !== null && wearCount > 0) {
      pricedWornValue += purchasePrice;
      pricedWornCount += wearCount;
    }

    return {
      ...item,
      purchasePrice,
      wearCount,
      lastWornAt,
      costPerWear,
    };
  });

  const mostWorn = enriched
    .filter((item) => item.wearCount > 0)
    .sort((a, b) => b.wearCount - a.wearCount || String(a.name || '').localeCompare(String(b.name || '')))
    .slice(0, 5);

  const bestValue = enriched
    .filter((item) => item.purchasePrice !== null && item.purchasePrice > 0 && item.wearCount > 0)
    .sort((a, b) => a.costPerWear - b.costPerWear || b.wearCount - a.wearCount)
    .slice(0, 5);

  const closetGhosts = enriched.filter((item) => {
    if (item.wearCount === 0) return true;
    if (!item.lastWornAt) return false;
    const wornMs = Date.parse(String(item.lastWornAt));
    return Number.isFinite(wornMs) && wornMs < staleCutoffMs;
  });

  const averageCostPerWear =
    pricedWornCount > 0 ? round2(pricedWornValue / pricedWornCount) : null;

  return {
    items: enriched,
    totalItems: enriched.length,
    totalWears,
    totalValue: round2(totalValue),
    averageCostPerWear,
    mostWorn,
    bestValue,
    categoryCounts,
    closetGhosts,
  };
}

function weatherToSeasonTags(weather) {
  const w = String(weather || 'mild').trim().toLowerCase();
  if (w === 'hot' || w === 'warm' || w === 'summer' || w === 'sunny') return ['summer', 'all'];
  if (w === 'cold' || w === 'chilly' || w === 'winter') return ['winter', 'all'];
  if (w === 'rainy' || w === 'rain' || w === 'monsoon' || w === 'wet') return ['monsoon', 'all'];
  return ['summer', 'monsoon', 'winter', 'all'];
}

/**
 * Builds a mix-and-match packing list from the user's real wardrobe items scaled to days (1..30).
 */
export function generatePackingList(
  items = [],
  { days = 5, weather = 'mild', occasions = ['casual'] } = {},
) {
  const list = (Array.isArray(items) ? items : []).filter(isActiveItem);
  const clampedDays = Math.min(30, Math.max(1, Math.round(Number(days) || 5)));
  const normWeather = String(weather || 'mild').trim().toLowerCase();
  const preferredSeasons = weatherToSeasonTags(normWeather);
  const occList = normalizeList(occasions);
  const targetOccasions = occList.length > 0 ? occList : ['casual'];

  const scoreItem = (item) => {
    let score = 0;
    const itemOccs = getItemOccasions(item);
    const itemSeasons = getItemSeasons(item);
    if (itemOccs.some((o) => targetOccasions.includes(o))) score += 4;
    if (itemSeasons.length === 0 || itemSeasons.some((s) => preferredSeasons.includes(s))) score += 3;
    const wears = Number(readProp(item, 'wear_count', 'wearCount', 0)) || 0;
    score += Math.min(2, wears / 10);
    return score;
  };

  const hasDressOccasion = targetOccasions.some((o) =>
    ['party', 'formal', 'festive'].includes(o),
  );
  const isColdOrWet = ['cold', 'chilly', 'winter', 'rainy', 'rain', 'monsoon', 'wet'].includes(
    normWeather,
  );

  const targets = {
    tops: Math.min(10, Math.max(2, Math.ceil(clampedDays * 0.75))),
    bottoms: Math.min(5, Math.max(1, Math.ceil(clampedDays / 3))),
    dresses: hasDressOccasion ? Math.min(3, Math.max(1, Math.ceil(clampedDays / 4))) : 1,
    ethnic: targetOccasions.includes('festive') ? Math.min(3, Math.max(1, Math.ceil(clampedDays / 4))) : 0,
    outerwear: isColdOrWet ? 2 : 1,
    footwear: clampedDays >= 4 || targetOccasions.length > 1 ? 2 : 1,
    watches: 1,
    bags: clampedDays >= 4 ? 2 : 1,
    accessories: Math.min(3, Math.max(1, Math.ceil(clampedDays / 3))),
  };

  const selected = [];
  const usedIds = new Set();

  for (const cat of WARDROBE_CATEGORIES) {
    const limit = targets[cat] || 0;
    if (limit <= 0) continue;
    const pool = list
      .filter((item) => getItemCategory(item) === cat)
      .sort((a, b) => scoreItem(b) - scoreItem(a) || String(a.name || '').localeCompare(String(b.name || '')));
    for (const item of pool.slice(0, limit)) {
      const key = item.id !== undefined && item.id !== null ? String(item.id) : null;
      if (key && usedIds.has(key)) continue;
      if (key) usedIds.add(key);
      selected.push(item);
    }
  }

  const essentialsChecklist = [
    `Undergarments (${clampedDays + 1} sets)`,
    `Socks (${clampedDays} pairs)`,
    'Sleepwear',
    'Toiletries & toothbrush',
    'Phone charger & power bank',
  ];

  if (['hot', 'warm', 'summer', 'sunny'].includes(normWeather)) {
    essentialsChecklist.push('Sunscreen', 'Sunglasses', 'Refillable water bottle');
  } else if (['cold', 'chilly', 'winter'].includes(normWeather)) {
    essentialsChecklist.push('Warm socks / thermal layer', 'Lip balm & moisturizer');
  } else if (['rainy', 'rain', 'monsoon', 'wet'].includes(normWeather)) {
    essentialsChecklist.push('Compact umbrella', 'Waterproof pouch for electronics');
  }

  if (clampedDays >= 4) {
    essentialsChecklist.push('Laundry bag');
  }

  return {
    days: clampedDays,
    weather: normWeather,
    items: selected,
    essentialsChecklist,
  };
}

function inferOccasionFromPrompt(promptText) {
  const tokens = tokenizeQuery(promptText);
  for (const token of tokens) {
    if (Object.prototype.hasOwnProperty.call(OCCASION_WORD_MAP, token)) {
      return OCCASION_WORD_MAP[token];
    }
  }
  return '';
}

function inferSeasonFromContext(promptText, weather) {
  const combined = `${promptText || ''} ${weather || ''}`;
  const tokens = tokenizeQuery(combined);
  for (const token of tokens) {
    if (Object.prototype.hasOwnProperty.call(SEASON_WORD_MAP, token)) {
      return SEASON_WORD_MAP[token];
    }
  }
  return '';
}

/**
 * Deterministic offline 2-look stylist strictly selecting item IDs from the user's wardrobe.
 */
export function buildLocalStylistLooks(items = [], { prompt = '', weather = 'mild' } = {}) {
  const active = (Array.isArray(items) ? items : []).filter(isActiveItem);
  const normPrompt = String(prompt || '').trim();
  const occasion = inferOccasionFromPrompt(normPrompt);
  const season = inferSeasonFromContext(normPrompt, weather);

  if (active.length === 0) {
    return {
      looks: [],
      occasion,
      season,
    };
  }

  let first = generateShuffleOutfit(active, {
    occasion,
    season,
    seed: `stylist-1:${normPrompt}:${weather}`,
  });
  if (first.items.length === 0) {
    first = generateShuffleOutfit(active, {
      season,
      seed: `stylist-1-wide:${normPrompt}:${weather}`,
    });
  }
  if (first.items.length === 0) {
    first = generateShuffleOutfit(active, {
      seed: `stylist-1-any:${normPrompt}:${weather}`,
    });
  }

  const heroIds = new Set(
    [first.slots.top, first.slots.dress]
      .filter((item) => item && item.id !== undefined && item.id !== null)
      .map((item) => String(item.id)),
  );
  const altPool =
    active.filter((item) => !heroIds.has(String(item.id))).length >= 2
      ? active.filter((item) => !heroIds.has(String(item.id)))
      : active;

  let second = generateShuffleOutfit(altPool, {
    occasion,
    season,
    seed: `stylist-2:${normPrompt}:${weather}`,
  });
  if (second.items.length === 0) {
    second = generateShuffleOutfit(altPool, {
      seed: `stylist-2-any:${normPrompt}:${weather}`,
    });
  }

  const describeContext = [occasion || 'everyday', weather || 'mild'].filter(Boolean).join(', ');
  const looks = [
    {
      id: 'look-1',
      title: occasion
        ? `${occasion.charAt(0).toUpperCase() + occasion.slice(1)} Option 1`
        : 'Balanced Look 1',
      itemIds: first.items.map((item) => item.id).filter((id) => id !== undefined && id !== null),
      items: first.items,
      whyItWorks: `Pairs pieces from your closet suited for ${describeContext} — ${first.summary}.`,
    },
  ];

  const firstKey = first.items.map((i) => i.id).sort().join('|');
  const secondKey = second.items.map((i) => i.id).sort().join('|');
  if (second.items.length > 0 && secondKey !== firstKey) {
    looks.push({
      id: 'look-2',
      title: occasion
        ? `${occasion.charAt(0).toUpperCase() + occasion.slice(1)} Option 2`
        : 'Fresh Alternative 2',
      itemIds: second.items.map((item) => item.id).filter((id) => id !== undefined && id !== null),
      items: second.items,
      whyItWorks: `Rotates in a different lead piece for variety while staying comfortable for ${describeContext} — ${second.summary}.`,
    });
  }

  return {
    looks,
    occasion,
    season,
  };
}

function stripDangerousKeys(value) {
  if (Array.isArray(value)) return value.map(stripDangerousKeys);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, entry] of Object.entries(value)) {
      if (DANGEROUS_KEYS.has(key)) continue;
      out[key] = stripDangerousKeys(entry);
    }
    return out;
  }
  return value;
}

function parseCsvRows(csvText) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i += 1) {
    const ch = csvText[i];
    if (inQuotes) {
      if (ch === '"') {
        if (csvText[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (csvText[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

function unescapeCsvFormulaPrefix(value) {
  if (typeof value === 'string' && /^'[=+\-@\t\r]/.test(value)) {
    return value.slice(1);
  }
  return value;
}

function normalizeImportedRecord(record) {
  if (!record || typeof record !== 'object') return null;
  const name = String(record.name || '').trim();
  if (!name) return null;

  const rawCategory = String(record.category || 'tops').trim().toLowerCase();
  const category = WARDROBE_CATEGORIES.includes(rawCategory) ? rawCategory : 'tops';

  const rawSeason = String(readProp(record, 'season', 'seasons', 'all') || 'all')
    .split(/[;,|]/)[0]
    .trim()
    .toLowerCase();
  const season = WARDROBE_SEASONS.includes(rawSeason) ? rawSeason : 'all';

  const occasions = normalizeList(readProp(record, 'occasions', 'occasion', [])).filter((o) =>
    WARDROBE_OCCASIONS.includes(o),
  );

  const rawPrice = readProp(record, 'purchase_price', 'purchasePrice', record.price);
  const priceNum =
    rawPrice === null || rawPrice === undefined || rawPrice === '' ? null : Number(rawPrice);
  const purchase_price =
    priceNum !== null && Number.isFinite(priceNum) && priceNum >= 0 ? round2(priceNum) : null;

  const rawWears = readProp(record, 'wear_count', 'wearCount', record.wears);
  const wearNum = Number(rawWears);
  const wear_count = Number.isFinite(wearNum) && wearNum >= 0 ? Math.floor(wearNum) : 0;

  const lastWornRaw = String(readProp(record, 'last_worn_at', 'lastWornAt', '') || '').trim();
  const last_worn_at = /^\d{4}-\d{2}-\d{2}$/.test(lastWornRaw) ? lastWornRaw : null;

  return {
    name: name.slice(0, 120),
    category,
    color: String(record.color || '').trim().slice(0, 40),
    brand: String(record.brand || '').trim().slice(0, 80),
    size: String(record.size || '').trim().slice(0, 40),
    season,
    occasions,
    purchase_price,
    wear_count,
    last_worn_at,
    notes: String(record.notes || '').trim().slice(0, 1000),
  };
}

/**
 * Parses wardrobe import text in JSON or CSV format into normalized item drafts.
 */
export function parseWardrobeImport(rawText, format = 'json') {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return { items: [], errors: ['Import text is empty.'] };
  }

  const fmt = String(format || 'json').trim().toLowerCase();
  const items = [];
  const errors = [];

  if (fmt === 'json') {
    let parsed;
    try {
      parsed = stripDangerousKeys(
        JSON.parse(rawText.trim(), (key, value) => (DANGEROUS_KEYS.has(key) ? undefined : value)),
      );
    } catch (err) {
      return { items: [], errors: [`Invalid JSON: ${err.message}`] };
    }
    const rows = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.items) ? parsed.items : null;
    if (!rows) {
      return { items: [], errors: ['JSON import must be an array of items or { items: [...] }.'] };
    }
    rows.forEach((entry, idx) => {
      const normalized = normalizeImportedRecord(entry);
      if (!normalized) {
        errors.push(`Row ${idx + 1} skipped: item name is required.`);
        return;
      }
      items.push(normalized);
    });
    return { items, errors };
  }

  if (fmt === 'csv') {
    const rows = parseCsvRows(rawText);
    if (rows.length < 2) {
      return { items: [], errors: ['CSV import requires a header row and at least one data row.'] };
    }
    const headers = rows[0].map((h) => h.trim().toLowerCase());
    for (let i = 1; i < rows.length; i += 1) {
      const cells = rows[i];
      const record = {};
      headers.forEach((header, idx) => {
        if (!header || DANGEROUS_KEYS.has(header)) return;
        record[header] = unescapeCsvFormulaPrefix(String(cells[idx] ?? '').trim());
      });
      const normalized = normalizeImportedRecord(record);
      if (!normalized) {
        errors.push(`Row ${i + 1} skipped: item name is required.`);
        continue;
      }
      items.push(normalized);
    }
    return { items, errors };
  }

  return { items: [], errors: [`Unsupported import format: ${format}`] };
}

function sanitizeCsvCell(value) {
  if (value === null || value === undefined) return '';
  let str = Array.isArray(value) ? value.join(';') : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const CSV_HEADERS = Object.freeze([
  'name',
  'category',
  'color',
  'brand',
  'size',
  'season',
  'occasions',
  'purchase_price',
  'wear_count',
  'last_worn_at',
  'notes',
]);

/**
 * Exports wardrobe items as RFC-4180 CSV with spreadsheet formula-injection neutralization.
 */
export function exportWardrobeCsv(items = []) {
  const list = Array.isArray(items) ? items : [];
  const lines = [CSV_HEADERS.join(',')];

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const row = [
      item.name ?? '',
      getItemCategory(item),
      getItemColor(item),
      item.brand ?? '',
      item.size ?? '',
      getItemSeasons(item)[0] ?? 'all',
      getItemOccasions(item),
      readProp(item, 'purchase_price', 'purchasePrice', '') ?? '',
      readProp(item, 'wear_count', 'wearCount', 0) ?? 0,
      readProp(item, 'last_worn_at', 'lastWornAt', '') ?? '',
      item.notes ?? '',
    ].map(sanitizeCsvCell);
    lines.push(row.join(','));
  }

  return lines.join('\n');
}
