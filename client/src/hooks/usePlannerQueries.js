import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { getApiCache, putApiCache } from '../lib/offlineDb.js';

async function fetchWithCache(key, path) {
  try {
    const data = await api.get(path);
    await putApiCache(key, data);
    return data;
  } catch (err) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const cached = await getApiCache(key);
      if (cached) return cached;
    }
    throw err;
  }
}

export function usePlannerBootstrap() {
  return useQuery({
    queryKey: ['planner-bootstrap'],
    queryFn: () => fetchWithCache('planner:bootstrap', '/api/planner/bootstrap'),
  });
}

export function useUpdatePlannerPrefs() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.patch('/api/planner/preferences', payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['planner-bootstrap'] });
      qc.invalidateQueries({ queryKey: ['planner-food'] });
    },
  });
}

export function usePlannerDaily(from, to) {
  const qs = from && to ? `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}` : '';
  return useQuery({
    queryKey: ['planner-daily', from || 'default', to || 'default'],
    queryFn: () => fetchWithCache(`planner:daily:${from || 'def'}:${to || 'def'}`, `/api/planner/daily${qs}`),
  });
}

export function useUpdatePlannerDaily() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ date, ...payload }) => api.put(`/api/planner/daily/${date}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['planner-bootstrap'] });
      qc.invalidateQueries({ queryKey: ['planner-daily'] });
      qc.invalidateQueries({ queryKey: ['planner-pixels'] });
      qc.invalidateQueries({ queryKey: ['logs'] }); // keeps /today water & mood synced
    },
  });
}

export function usePlannerPixels(year = 2027) {
  return useQuery({
    queryKey: ['planner-pixels', year],
    queryFn: () => fetchWithCache(`planner:pixels:${year}`, `/api/planner/pixels?year=${year}`),
  });
}

export function usePlannerWeek(weekStart) {
  const qs = weekStart ? `?weekStart=${encodeURIComponent(weekStart)}` : '';
  return useQuery({
    queryKey: ['planner-week', weekStart || 'current'],
    queryFn: () => fetchWithCache(`planner:week:${weekStart || 'cur'}`, `/api/planner/week${qs}`),
  });
}

export function useCreatePlannerBlock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/planner/blocks', payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['planner-week'] }),
  });
}

export function useUpdatePlannerBlock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }) => api.patch(`/api/planner/blocks/${id}`, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['planner-week'] }),
  });
}

export function useDeletePlannerBlock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.del(`/api/planner/blocks/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['planner-week'] }),
  });
}

export function useSortBrainDump() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/planner/blocks/sort', payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['planner-week'] });
      qc.invalidateQueries({ queryKey: ['planner-bootstrap'] });
      qc.invalidateQueries({ queryKey: ['planner-daily'] });
    },
  });
}

export function useCreateLaterItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (text) => api.post('/api/planner/later', { text }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['planner-week'] }),
  });
}

export function useToggleLaterItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, is_done }) => api.patch(`/api/planner/later/${id}`, { is_done }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['planner-week'] }),
  });
}

export function useDeleteLaterItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.del(`/api/planner/later/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['planner-week'] }),
  });
}

export function usePlannerFood(weekStart) {
  const qs = weekStart ? `?weekStart=${encodeURIComponent(weekStart)}` : '';
  return useQuery({
    queryKey: ['planner-food', weekStart || 'current'],
    queryFn: () => fetchWithCache(`planner:food:${weekStart || 'cur'}`, `/api/planner/food${qs}`),
  });
}

export function useSavePlannerMeal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ date, slot, ...payload }) => api.put(`/api/planner/meals/${date}/${slot}`, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['planner-food'] }),
  });
}

export function useAutoPlanFood() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/planner/food/auto-plan', payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['planner-food'] }),
  });
}

export function useUpsertShoppingItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/planner/shopping', payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['planner-food'] }),
  });
}

export function useToggleShoppingItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, checked }) => api.patch(`/api/planner/shopping/${id}`, { checked }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['planner-food'] }),
  });
}

export function useDeleteShoppingItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.del(`/api/planner/shopping/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['planner-food'] }),
  });
}

export function usePlannerWorkouts(date) {
  const qs = date ? `?date=${encodeURIComponent(date)}` : '';
  return useQuery({
    queryKey: ['planner-workouts', date || 'today'],
    queryFn: () => fetchWithCache(`planner:workouts:${date || 'today'}`, `/api/planner/workouts${qs}`),
  });
}

export function useSaveWorkoutSplit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ splitKey, ...payload }) => api.put(`/api/planner/splits/${splitKey}`, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['planner-workouts'] }),
  });
}

export function useSaveWorkoutLog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ date, splitKey, ...payload }) =>
      api.put(`/api/planner/logs/${date}/${splitKey}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['planner-workouts'] });
      qc.invalidateQueries({ queryKey: ['planner-bootstrap'] });
    },
  });
}

export function usePlannerWheel() {
  return useQuery({
    queryKey: ['planner-wheel'],
    queryFn: () => fetchWithCache('planner:wheel', '/api/planner/wheel'),
  });
}

export function useSetWheelRating() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ areaKey, score }) => api.put(`/api/planner/wheel/${areaKey}`, { score }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['planner-wheel'] });
      qc.invalidateQueries({ queryKey: ['planner-bootstrap'] });
    },
  });
}

export function usePlannerGoals() {
  return useQuery({
    queryKey: ['planner-goals'],
    queryFn: () => fetchWithCache('planner:goals', '/api/planner/goals'),
  });
}

export function useCreatePlannerGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/planner/goals', payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['planner-goals'] });
      qc.invalidateQueries({ queryKey: ['planner-bootstrap'] });
    },
  });
}

export function useUpdatePlannerGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }) => api.patch(`/api/planner/goals/${id}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['planner-goals'] });
      qc.invalidateQueries({ queryKey: ['planner-bootstrap'] });
    },
  });
}

export function useDeletePlannerGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.del(`/api/planner/goals/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['planner-goals'] });
      qc.invalidateQueries({ queryKey: ['planner-bootstrap'] });
    },
  });
}

export function usePlannerStory() {
  return useQuery({
    queryKey: ['planner-story'],
    queryFn: () => fetchWithCache('planner:story', '/api/planner/story'),
  });
}

export function useSavePlannerStory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.put('/api/planner/story', payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['planner-story'] });
      qc.invalidateQueries({ queryKey: ['planner-bootstrap'] });
    },
  });
}
