import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '../api/client.js';

export const CATEGORY_LABELS = Object.freeze({
  tops: 'Tops',
  bottoms: 'Bottoms',
  dresses: 'Dresses',
  ethnic: 'Ethnic',
  outerwear: 'Outerwear',
  footwear: 'Footwear',
  watches: 'Watches',
  bags: 'Bags',
  accessories: 'Accessories',
});

export const SEASON_LABELS = Object.freeze({
  all: 'All Seasons',
  summer: 'Summer',
  monsoon: 'Monsoon',
  winter: 'Winter',
});

export const OCCASION_LABELS = Object.freeze({
  casual: 'Casual',
  work: 'Work',
  formal: 'Formal',
  party: 'Party',
  gym: 'Gym',
  travel: 'Travel',
  festive: 'Festive',
});

export const WEATHER_OPTIONS = Object.freeze([
  { value: 'hot', label: 'Hot' },
  { value: 'rainy', label: 'Rainy' },
  { value: 'cool', label: 'Cool' },
  { value: 'mild', label: 'Mild' },
]);

export const COLOR_HEX_MAP = Object.freeze({
  black: '#1f242d',
  white: '#f8fafc',
  navy: '#1e3a5f',
  blue: '#2563eb',
  indigo: '#4338ca',
  teal: '#0d9488',
  red: '#dc2626',
  maroon: '#7f1d1d',
  burgundy: '#6d1b36',
  green: '#15803d',
  olive: '#556b2f',
  sage: '#7d9b76',
  beige: '#d6c3a5',
  cream: '#f5ecd7',
  ivory: '#f6f2e7',
  'off-white': '#f2ede1',
  brown: '#784829',
  tan: '#c19a6b',
  camel: '#b8864b',
  khaki: '#b8a97e',
  grey: '#6b7280',
  gray: '#6b7280',
  charcoal: '#374151',
  pink: '#ec4899',
  blush: '#e8b4b8',
  yellow: '#eab308',
  mustard: '#ca8a04',
  orange: '#ea580c',
  rust: '#a33f1f',
  coral: '#f07167',
  peach: '#f4b698',
  purple: '#7c3aed',
  lavender: '#a78bfa',
  gold: '#c89b3c',
  silver: '#a8b0bc',
});

export function getColorHex(colorName) {
  const key = String(colorName || '')
    .trim()
    .toLowerCase();
  return COLOR_HEX_MAP[key] || '#94a3b8';
}

export function formatRupeesWhole(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: num < 100 && num % 1 !== 0 ? 2 : 0,
  }).format(num);
}

/**
 * Normalizes DB item rows so @life-os/shared helpers (which read singular color/season)
 * and UI cards (which read colors[]/seasons[]) stay in sync.
 */
export function normalizeWardrobeItem(item) {
  if (!item || typeof item !== 'object') return item;
  const colors = Array.isArray(item.colors)
    ? item.colors.map((c) => String(c || '').trim().toLowerCase()).filter(Boolean)
    : typeof item.color === 'string' && item.color.trim()
      ? item.color
          .split(/[;,|]/)
          .map((c) => c.trim().toLowerCase())
          .filter(Boolean)
      : [];
  const seasons = Array.isArray(item.seasons) && item.seasons.length > 0
    ? item.seasons.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean)
    : typeof item.season === 'string' && item.season.trim()
      ? [item.season.trim().toLowerCase()]
      : ['all'];
  const occasions = Array.isArray(item.occasions)
    ? item.occasions.map((o) => String(o || '').trim().toLowerCase()).filter(Boolean)
    : [];

  return {
    ...item,
    colors,
    color: colors.join('; '),
    seasons,
    season: seasons[0] || 'all',
    occasions,
    purchase_price:
      item.purchase_price === null || item.purchase_price === undefined || item.purchase_price === ''
        ? null
        : Number(item.purchase_price),
    wear_count: Math.max(0, Math.floor(Number(item.wear_count) || 0)),
    favorite: Boolean(item.favorite),
    brand: item.brand || '',
    notes: item.notes || '',
  };
}

export function splitColorInput(raw) {
  return [
    ...new Set(
      String(raw || '')
        .split(/[;,|]/)
        .map((token) => token.trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 10),
    ),
  ];
}

export function toItemPayload(draft) {
  const colors = Array.isArray(draft.colors) ? draft.colors : splitColorInput(draft.color);
  const season = draft.season || (Array.isArray(draft.seasons) ? draft.seasons[0] : 'all') || 'all';
  const rawPrice = draft.purchase_price;
  const parsedPrice =
    rawPrice === '' || rawPrice === null || rawPrice === undefined ? null : Number(rawPrice);

  return {
    name: String(draft.name || '').trim().slice(0, 120),
    category: draft.category || 'tops',
    colors,
    color: colors[0] ? colors[0].slice(0, 40) : '',
    seasons: Array.isArray(draft.seasons) && draft.seasons.length > 0 ? draft.seasons : [season],
    season,
    occasions: Array.isArray(draft.occasions) ? draft.occasions : [],
    brand: String(draft.brand || '').trim().slice(0, 80),
    purchase_price:
      parsedPrice !== null && Number.isFinite(parsedPrice) && parsedPrice >= 0
        ? Number(parsedPrice.toFixed(2))
        : null,
    wear_count: Math.max(0, Math.floor(Number(draft.wear_count) || 0)),
    ...(draft.last_worn_at ? { last_worn_at: String(draft.last_worn_at).slice(0, 10) } : {}),
    ...(draft.local_image_id !== undefined ? { local_image_id: draft.local_image_id } : {}),
    favorite: Boolean(draft.favorite),
    notes: String(draft.notes || '').trim().slice(0, 1000),
  };
}

// --- Items ---
export function useWardrobeItems({ category = '', q = '', enabled = true } = {}) {
  return useQuery({
    queryKey: ['wardrobe', 'items', { category: category || '', q: q || '' }],
    enabled,
    queryFn: ({ signal }) => {
      const params = new URLSearchParams();
      if (category) params.set('category', category);
      if (q) params.set('q', q);
      const qs = params.toString();
      return api.get(`/api/wardrobe/items${qs ? `?${qs}` : ''}`, { signal });
    },
    select: (data) => ({
      ...data,
      items: (Array.isArray(data?.items) ? data.items : []).map(normalizeWardrobeItem),
    }),
  });
}

export function useCreateWardrobeItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/wardrobe/items', toItemPayload(payload)),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['wardrobe', 'items'] });
    },
  });
}

export function useBulkCreateWardrobeItems() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (rawItems) => {
      const formatted = (Array.isArray(rawItems) ? rawItems : []).map(toItemPayload);
      const created = [];
      for (let i = 0; i < formatted.length; i += 50) {
        const chunk = formatted.slice(i, i + 50);
        const res = await api.post('/api/wardrobe/items/bulk', { items: chunk });
        if (Array.isArray(res?.items)) {
          created.push(...res.items);
        }
      }
      return { items: created, count: created.length };
    },
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['wardrobe', 'items'] });
    },
  });
}

export function useUpdateWardrobeItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }) => api.patch(`/api/wardrobe/items/${id}`, payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['wardrobe', 'items'] });
    },
  });
}

export function useDeleteWardrobeItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.del(`/api/wardrobe/items/${id}`),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['wardrobe'] });
    },
  });
}

export function useWearWardrobeItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.post(`/api/wardrobe/items/${id}/wear`),
    async onMutate(id) {
      await qc.cancelQueries({ queryKey: ['wardrobe', 'items'] });
      const prevEntries = qc.getQueriesData({ queryKey: ['wardrobe', 'items'] });
      const nowIso = new Date().toISOString();

      for (const [key, data] of prevEntries) {
        if (!Array.isArray(data?.items)) continue;
        qc.setQueryData(key, {
          ...data,
          items: data.items.map((item) =>
            item.id === id
              ? {
                  ...item,
                  wear_count: (Number(item.wear_count) || 0) + 1,
                  last_worn_at: nowIso,
                }
              : item,
          ),
        });
      }
      return { prevEntries };
    },
    onError(err, _id, ctx) {
      if (ctx?.prevEntries) {
        for (const [key, data] of ctx.prevEntries) {
          qc.setQueryData(key, data);
        }
      }
      toast.error(err?.message || 'Could not log wear');
    },
    onSettled() {
      qc.invalidateQueries({ queryKey: ['wardrobe', 'items'] });
    },
  });
}

// --- Outfits ---
export function useWardrobeOutfits({ enabled = true } = {}) {
  return useQuery({
    queryKey: ['wardrobe', 'outfits'],
    enabled,
    queryFn: ({ signal }) => api.get('/api/wardrobe/outfits', { signal }),
  });
}

export function useCreateWardrobeOutfit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/wardrobe/outfits', payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['wardrobe', 'outfits'] });
    },
  });
}

export function useDeleteWardrobeOutfit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.del(`/api/wardrobe/outfits/${id}`),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['wardrobe', 'outfits'] });
      qc.invalidateQueries({ queryKey: ['wardrobe', 'plans'] });
    },
  });
}

export function useWearWardrobeOutfit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.post(`/api/wardrobe/outfits/${id}/wear`),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['wardrobe', 'items'] });
      qc.invalidateQueries({ queryKey: ['wardrobe', 'outfits'] });
    },
  });
}

// --- Plans ---
export function useWardrobePlans({ from = '', to = '', enabled = true } = {}) {
  return useQuery({
    queryKey: ['wardrobe', 'plans', { from: from || '', to: to || '' }],
    enabled,
    queryFn: ({ signal }) => {
      const params = new URLSearchParams();
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      const qs = params.toString();
      return api.get(`/api/wardrobe/plans${qs ? `?${qs}` : ''}`, { signal });
    },
  });
}

export function useUpsertWardrobePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.put('/api/wardrobe/plans', payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['wardrobe', 'plans'] });
    },
  });
}

export function useDeleteWardrobePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (planDate) => api.del(`/api/wardrobe/plans/${encodeURIComponent(planDate)}`),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['wardrobe', 'plans'] });
    },
  });
}

// --- Packing Lists ---
export function useWardrobePackingLists({ enabled = true } = {}) {
  return useQuery({
    queryKey: ['wardrobe', 'packing-lists'],
    enabled,
    queryFn: ({ signal }) => api.get('/api/wardrobe/packing-lists', { signal }),
  });
}

export function useCreateWardrobePackingList() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/wardrobe/packing-lists', payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['wardrobe', 'packing-lists'] });
    },
  });
}

export function useUpdateWardrobePackingList() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }) => api.patch(`/api/wardrobe/packing-lists/${id}`, payload),
    async onMutate(vars) {
      if (!Array.isArray(vars.items)) return undefined;
      await qc.cancelQueries({ queryKey: ['wardrobe', 'packing-lists'] });
      const prev = qc.getQueryData(['wardrobe', 'packing-lists']);
      if (prev && Array.isArray(prev.packing_lists)) {
        qc.setQueryData(['wardrobe', 'packing-lists'], {
          ...prev,
          packing_lists: prev.packing_lists.map((list) =>
            list.id === vars.id ? { ...list, ...vars } : list,
          ),
        });
      }
      return { prev };
    },
    onError(err, _vars, ctx) {
      if (ctx?.prev) {
        qc.setQueryData(['wardrobe', 'packing-lists'], ctx.prev);
      }
      toast.error(err?.message || 'Could not update packing list');
    },
    onSettled() {
      qc.invalidateQueries({ queryKey: ['wardrobe', 'packing-lists'] });
    },
  });
}

export function useDeleteWardrobePackingList() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.del(`/api/wardrobe/packing-lists/${id}`),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['wardrobe', 'packing-lists'] });
    },
  });
}

// --- Smart Stylist & Photo Scan ---
export function useWardrobeStylist() {
  return useMutation({
    mutationFn: (payload) => api.post('/api/wardrobe/stylist', payload),
  });
}

export function useScanWardrobePhoto() {
  return useMutation({
    mutationFn: (payload) => api.post('/api/wardrobe/scan-photo', payload),
  });
}
