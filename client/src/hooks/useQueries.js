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

export function useCreateIckEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }) => api.post(`/api/icks/${id}/events`, payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['icks'] });
    },
  });
}

export function useDeleteIckPledge() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, date }) => {
      const qs = date ? `?date=${encodeURIComponent(date)}` : '';
      return api.del(`/api/icks/${id}/events/pledge${qs}`);
    },
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['icks'] });
    },
  });
}

// --- Habits ---
export function useHabits({ enabled = true } = {}) {
  return useQuery({
    queryKey: ['habits'],
    enabled,
    queryFn: () => api.get('/api/habits'),
  });
}

export function useCreateHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/habits', payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['habits'] });
    },
  });
}

export function useUpdateHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }) => api.patch(`/api/habits/${id}`, payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['habits'] });
    },
  });
}

export function useDeleteHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.del(`/api/habits/${id}`),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['habits'] });
    },
  });
}

export function useLogHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, date, status }) => api.put(`/api/habits/${id}/logs/${date}`, { status }),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['habits'] });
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

// --- Goals ---
export function useGoals() {
  return useQuery({
    queryKey: ['goals'],
    queryFn: () => api.get('/api/goals'),
  });
}

export function useCreateGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/goals', payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['goals'] });
    },
  });
}

export function useUpdateGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }) => api.patch(`/api/goals/${id}`, payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['goals'] });
      qc.invalidateQueries({ queryKey: ['tasks'] });
      qc.invalidateQueries({ queryKey: ['board'] });
    },
  });
}

export function useDeleteGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.del(`/api/goals/${id}`),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['goals'] });
      qc.invalidateQueries({ queryKey: ['tasks'] });
      qc.invalidateQueries({ queryKey: ['board'] });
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

export function useReplanTasks(beforeDate) {
  return useQuery({
    queryKey: ['tasks', 'replan', beforeDate || ''],
    enabled: Boolean(beforeDate),
    queryFn: ({ signal }) =>
      api.get(`/api/tasks?before=${encodeURIComponent(beforeDate)}&openOnly=true&limit=50`, {
        signal,
      }),
  });
}

export function useTasksList({ date, from, to, q, limit, enabled = true }) {
  return useInfiniteQuery({
    queryKey: [
      'tasks',
      { date: date || 'all', from: from || '', to: to || '', q: q || '', limit: limit || null },
    ],
    initialPageParam: null,
    enabled,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams();
      if (date) params.set('date', date);
      if (from) params.set('from', from);
      if (to) params.set('to', to);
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
      qc.invalidateQueries({ queryKey: ['goals'] });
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
      qc.invalidateQueries({ queryKey: ['goals'] });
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
      qc.invalidateQueries({ queryKey: ['goals'] });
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
      qc.invalidateQueries({ queryKey: ['goals'] });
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
        qc.invalidateQueries({ queryKey: ['goals'] });
      }
    },
  });
}

// --- Expenses & Budgets ---
export function useExpensesList({ month, q, tag, payment_method, entry_type, limit = 20 }) {
  return useInfiniteQuery({
    queryKey: [
      'expenses',
      {
        month,
        q: q || '',
        tag: tag || '',
        payment_method: payment_method || '',
        entry_type: entry_type || '',
        limit,
      },
    ],
    initialPageParam: null,
    enabled: Boolean(month),
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ month });
      if (q) params.set('q', q);
      if (tag) params.set('tag', tag);
      if (payment_method) params.set('payment_method', payment_method);
      if (entry_type) params.set('entry_type', entry_type);
      if (limit) params.set('limit', String(limit));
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

export function useAskExpenses() {
  return useMutation({
    mutationFn: (payload) => api.post('/api/expenses/ask', payload),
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

export function useImportExpenses() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/expenses/import', payload),
    onSuccess(data, variables) {
      if (!variables?.dryRun && data?.dryRun !== true) {
        qc.invalidateQueries({ queryKey: ['expenses'] });
        qc.invalidateQueries({ queryKey: ['expense-summary'] });
      }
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
      qc.invalidateQueries({ queryKey: ['expense-summary'] });
    },
  });
}

// --- Recurring bills ---
export function useRecurringBills({ enabled = true } = {}) {
  return useQuery({
    queryKey: ['recurring-bills'],
    enabled,
    queryFn: () => api.get('/api/recurring-bills'),
  });
}

export function useCreateRecurringBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/recurring-bills', payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['recurring-bills'] });
    },
  });
}

export function useUpdateRecurringBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }) => api.patch(`/api/recurring-bills/${id}`, payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['recurring-bills'] });
    },
  });
}

export function useDeleteRecurringBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.del(`/api/recurring-bills/${id}`),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['recurring-bills'] });
    },
  });
}

export function usePayRecurringBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }) => api.post(`/api/recurring-bills/${id}/pay`, payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['recurring-bills'] });
      qc.invalidateQueries({ queryKey: ['expenses'] });
      qc.invalidateQueries({ queryKey: ['expense-summary'] });
    },
  });
}

// --- Weekly Circle ---
export function useCircle(weekStart) {
  const qs = weekStart ? `?week_start=${encodeURIComponent(weekStart)}` : '';
  return useQuery({
    queryKey: ['circle', weekStart || 'current'],
    queryFn: () => api.get(`/api/circle${qs}`),
  });
}

export function useCircleRecap(weekStart) {
  const qs = weekStart ? `?week_start=${encodeURIComponent(weekStart)}` : '';
  return useQuery({
    queryKey: ['circle', 'recap', weekStart || 'current'],
    queryFn: () => api.get(`/api/circle/recap${qs}`),
  });
}

export function useWeeklyReviewSummary({ enabled = true } = {}) {
  return useQuery({
    queryKey: ['circle', 'review-summary'],
    enabled,
    staleTime: 0,
    queryFn: () => api.get('/api/circle/review-summary'),
  });
}

export function useShareToCircle() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.put('/api/circle/me', payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['circle'] });
    },
  });
}

export function useDeleteMyCircleShare() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (weekStart) => {
      const qs = weekStart ? `?week_start=${encodeURIComponent(weekStart)}` : '';
      return api.del(`/api/circle/me${qs}`);
    },
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['circle'] });
    },
  });
}

// --- Carry-over ---
export function useCarryOver({ enabled = true } = {}) {
  return useQuery({
    queryKey: ['me', 'carry-over'],
    enabled,
    staleTime: 0,
    queryFn: () => api.get('/api/me/carry-over'),
  });
}

// --- Diary ---
export function useDiaryEntries({ date, month, q, limit = 20, enabled = true } = {}) {
  return useInfiniteQuery({
    queryKey: ['diary', { date: date || '', month: month || '', q: q || '', limit }],
    initialPageParam: null,
    enabled,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams();
      if (date) params.set('date', date);
      else if (month) params.set('month', month);
      if (q) params.set('q', q);
      if (limit) params.set('limit', String(limit));
      if (pageParam) params.set('cursor', pageParam);
      const qs = params.toString();
      return api.get(`/api/diary${qs ? `?${qs}` : ''}`, { signal });
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor || undefined,
  });
}

export function useCreateDiaryEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/diary', payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['diary'] });
    },
  });
}

export function useUpdateDiaryEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }) => api.put(`/api/diary/${id}`, payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['diary'] });
    },
  });
}

export function useDeleteDiaryEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.del(`/api/diary/${id}`),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['diary'] });
    },
  });
}

// --- Daily logs ---
export function useLogs({ from, to, enabled = true } = {}) {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const qs = params.toString();
  return useQuery({
    queryKey: ['logs', { from: from || '', to: to || '' }],
    enabled,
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

      if (
        vars.water_delta ||
        vars.mood_pixel !== undefined ||
        vars.focus_delta ||
        vars.bath_done !== undefined
      ) {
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
              bath_done: Boolean(vars.bath_done),
              extra_data: {},
            });
          } else {
            const cur = nextLogs[idx];
            nextLogs[idx] = {
              ...cur,
              water_count: Math.max(0, cur.water_count + (vars.water_delta || 0)),
              mood_pixel: vars.mood_pixel !== undefined ? vars.mood_pixel : cur.mood_pixel,
              focus_minutes: Math.max(0, cur.focus_minutes + (vars.focus_delta || 0)),
              bath_done: vars.bath_done !== undefined ? vars.bath_done : Boolean(cur.bath_done),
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

// --- Moderator (Admin) ---
export function useAdminMembers() {
  return useQuery({
    queryKey: ['admin', 'members'],
    queryFn: () => api.get('/api/moderator/members'),
  });
}

export function useAdminSettings() {
  return useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: () => api.get('/api/moderator/settings'),
  });
}

export function useAdminHealth() {
  return useQuery({
    queryKey: ['admin', 'health'],
    queryFn: () => api.get('/api/moderator/health'),
    refetchInterval: 30_000,
  });
}

export function useModeratorMemberPreview(memberId) {
  return useQuery({
    queryKey: ['admin', 'preview', memberId],
    enabled: Boolean(memberId),
    staleTime: 0,
    gcTime: 0,
    queryFn: () => api.get(`/api/moderator/members/${memberId}/preview`),
  });
}

export function useModeratorAuditLogs() {
  return useQuery({
    queryKey: ['admin', 'audit-logs'],
    queryFn: () => api.get('/api/moderator/audit-logs?limit=20'),
  });
}
