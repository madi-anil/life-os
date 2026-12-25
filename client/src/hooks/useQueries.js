import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '../api/client.js';

// --- Icks ---
export function useIcks() {
  return useQuery({
    queryKey: ['icks'],
    queryFn: () => api.get('/api/icks'),
  });
}

export function useCreateIck() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/icks', payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['icks'] });
    },
  });
}

export function useUpdateIck() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }) => api.patch(`/api/icks/${id}`, payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['icks'] });
    },
  });
}

export function useDeleteIck() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.del(`/api/icks/${id}`),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['icks'] });
      qc.invalidateQueries({ queryKey: ['board'] });
    },
  });
}

// --- Vision ---
export function useVision(year = 2027) {
  return useQuery({
    queryKey: ['vision', year],
    queryFn: () => api.get(`/api/vision?year=${year}`),
  });
}

export function useSaveVision() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.put('/api/vision', payload),
    onSuccess(data, vars) {
      qc.setQueryData(['vision', vars.year || 2027], data);
    },
  });
}

// --- Board & Tasks ---
export function useBoard() {
  return useQuery({
    queryKey: ['board'],
    queryFn: () => api.get('/api/tasks/board'),
  });
}

export function useTasksList({ date, q, limit }) {
  return useInfiniteQuery({
    queryKey: ['tasks', { date: date || 'all', q: q || '', limit: limit || null }],
    initialPageParam: null,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams();
      if (date) params.set('date', date);
      if (q) params.set('q', q);
      if (limit) params.set('limit', String(limit));
      if (pageParam) params.set('cursor', pageParam);
      return api.get(`/api/tasks?${params.toString()}`, { signal });
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor || undefined,
  });
}

export function useCreateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/tasks', payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['tasks'] });
      qc.invalidateQueries({ queryKey: ['board'] });
    },
  });
}

export function useUpdateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }) => api.patch(`/api/tasks/${id}`, payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['tasks'] });
      qc.invalidateQueries({ queryKey: ['board'] });
    },
  });
}

export function useDeleteTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.del(`/api/tasks/${id}`),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['tasks'] });
      qc.invalidateQueries({ queryKey: ['board'] });
    },
  });
}

export function useMoveTaskStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }) => api.patch(`/api/tasks/${id}/status`, { status }),
    async onMutate({ id, status }) {
      await qc.cancelQueries({ queryKey: ['board'] });
      await qc.cancelQueries({ queryKey: ['tasks'] });

      const prevBoard = qc.getQueryData(['board']);
      const prevTaskEntries = qc.getQueriesData({ queryKey: ['tasks'] });

      // Optimistic board update (rolled back if server refuses with 409 / 422).
      if (prevBoard) {
        const nextCols = {
          TODO: [...prevBoard.columns.TODO],
          IN_PROGRESS: [...prevBoard.columns.IN_PROGRESS],
          DONE: [...prevBoard.columns.DONE],
        };
        let movedCard = null;
        let fromStatus = null;
        for (const col of ['TODO', 'IN_PROGRESS', 'DONE']) {
          const idx = nextCols[col].findIndex((t) => t.id === id);
          if (idx !== -1) {
            movedCard = nextCols[col][idx];
            fromStatus = col;
            nextCols[col].splice(idx, 1);
            break;
          }
        }
        if (movedCard && fromStatus && fromStatus !== status) {
          nextCols[status].unshift({ ...movedCard, status });
          const nextCounts = { ...prevBoard.counts };
          nextCounts[fromStatus] = Math.max(0, nextCounts[fromStatus] - 1);
          nextCounts[status] = nextCounts[status] + 1;
          qc.setQueryData(['board'], { ...prevBoard, columns: nextCols, counts: nextCounts });
        }
      }

      // Optimistic quick to-do toggle in task lists.
      for (const [key, data] of prevTaskEntries) {
        if (!data?.pages) continue;
        qc.setQueryData(key, {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            tasks: page.tasks.map((t) => (t.id === id ? { ...t, status } : t)),
          })),
        });
      }

      return { prevBoard, prevTaskEntries };
    },
    onError(err, _vars, ctx) {
      if (ctx?.prevBoard) qc.setQueryData(['board'], ctx.prevBoard);
      if (ctx?.prevTaskEntries) {
        for (const [key, data] of ctx.prevTaskEntries) {
          qc.setQueryData(key, data);
        }
      }
      toast.error(err.message || 'Could not update task status');
    },
    onSettled() {
      qc.invalidateQueries({ queryKey: ['board'] });
      qc.invalidateQueries({ queryKey: ['tasks'] });
    },
  });
}

export function usePlanDay() {
  return useMutation({
    mutationFn: (payload) => api.post('/api/tasks/plan', payload),
  });
}

export function useApplySchedule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (updates) => api.put('/api/tasks/schedule', { updates }),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['tasks'] });
      qc.invalidateQueries({ queryKey: ['board'] });
    },
  });
}

export function useRunCommand() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/tasks/command', payload),
    onSuccess(data) {
      if (data?.status === 'applied') {
        qc.invalidateQueries({ queryKey: ['tasks'] });
        qc.invalidateQueries({ queryKey: ['board'] });
      }
    },
  });
}

// --- Expenses & Budgets ---
export function useExpensesList({ month, q }) {
  return useInfiniteQuery({
    queryKey: ['expenses', { month, q: q || '' }],
    initialPageParam: null,
    enabled: Boolean(month),
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ month });
      if (q) params.set('q', q);
      if (pageParam) params.set('cursor', pageParam);
      return api.get(`/api/expenses?${params.toString()}`, { signal });
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor || undefined,
  });
}

export function useExpenseSummary(month) {
  return useQuery({
    queryKey: ['expense-summary', month],
    enabled: Boolean(month),
    queryFn: () => api.get(`/api/expenses/summary?month=${month}`),
  });
}

export function useCreateExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/expenses', payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['expenses'] });
      qc.invalidateQueries({ queryKey: ['expense-summary'] });
    },
  });
}

export function useDeleteExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.del(`/api/expenses/${id}`),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['expenses'] });
      qc.invalidateQueries({ queryKey: ['expense-summary'] });
    },
  });
}

export function useBudgets() {
  return useQuery({
    queryKey: ['budgets'],
    queryFn: () => api.get('/api/budgets'),
  });
}

export function useSaveBudgets() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (budgets) => api.put('/api/budgets', { budgets }),
    onSuccess(data) {
      qc.setQueryData(['budgets'], data);
    },
  });
}

// --- Daily logs ---
export function useLogs({ from, to } = {}) {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const qs = params.toString();
  return useQuery({
    queryKey: ['logs', { from: from || '', to: to || '' }],
    queryFn: () => api.get(`/api/logs${qs ? `?${qs}` : ''}`),
  });
}

export function useUpdateLog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ date, ...payload }) => api.put(`/api/logs/${date}`, payload),
    async onMutate(vars) {
      await qc.cancelQueries({ queryKey: ['logs'] });
      const prevEntries = qc.getQueriesData({ queryKey: ['logs'] });

      if (vars.water_delta || vars.mood_pixel !== undefined || vars.focus_delta) {
        for (const [key, data] of prevEntries) {
          if (!data?.logs) continue;
          const idx = data.logs.findIndex((l) => l.log_date === vars.date);
          const nextLogs = [...data.logs];
          if (idx === -1) {
            nextLogs.push({
              id: `temp-${vars.date}`,
              log_date: vars.date,
              water_count: Math.max(0, vars.water_delta || 0),
              mood_pixel: vars.mood_pixel ?? null,
              focus_minutes: Math.max(0, vars.focus_delta || 0),
              extra_data: {},
            });
          } else {
            const cur = nextLogs[idx];
            nextLogs[idx] = {
              ...cur,
              water_count: Math.max(0, cur.water_count + (vars.water_delta || 0)),
              mood_pixel: vars.mood_pixel !== undefined ? vars.mood_pixel : cur.mood_pixel,
              focus_minutes: Math.max(0, cur.focus_minutes + (vars.focus_delta || 0)),
            };
          }
          qc.setQueryData(key, { ...data, logs: nextLogs });
        }
      }
      return { prevEntries };
    },
    onError(err, _vars, ctx) {
      if (ctx?.prevEntries) {
        for (const [key, data] of ctx.prevEntries) {
          qc.setQueryData(key, data);
        }
      }
      toast.error(err.message || 'Could not save daily log');
    },
    onSettled() {
      qc.invalidateQueries({ queryKey: ['logs'] });
    },
  });
}

// --- Admin ---
export function useAdminMembers() {
  return useQuery({
    queryKey: ['admin', 'members'],
    queryFn: () => api.get('/api/admin/members'),
  });
}

export function useAdminSettings() {
  return useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: () => api.get('/api/admin/settings'),
  });
}

export function useAdminHealth() {
  return useQuery({
    queryKey: ['admin', 'health'],
    queryFn: () => api.get('/api/admin/health'),
    refetchInterval: 30_000,
  });
}
