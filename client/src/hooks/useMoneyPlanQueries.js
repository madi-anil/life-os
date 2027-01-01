import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';

export const MONEY_PLAN_KEY = ['money-plan'];

export function useMoneyPlanOverview({ enabled = true } = {}) {
  return useQuery({
    queryKey: ['money-plan', 'overview'],
    enabled,
    queryFn: ({ signal }) => api.get('/api/money-plan/overview', { signal }),
  });
}

export function useCreateCreditCard() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/money-plan/cards', payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: MONEY_PLAN_KEY });
    },
  });
}

export function useUpdateCreditCard() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }) =>
      api.patch(`/api/money-plan/cards/${encodeURIComponent(id)}`, payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: MONEY_PLAN_KEY });
    },
  });
}

export function useDeleteCreditCard() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.del(`/api/money-plan/cards/${encodeURIComponent(id)}`),
    onSuccess() {
      qc.invalidateQueries({ queryKey: MONEY_PLAN_KEY });
    },
  });
}

export function useCreateLoanEmi() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/money-plan/emis', payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: MONEY_PLAN_KEY });
    },
  });
}

export function useUpdateLoanEmi() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }) =>
      api.patch(`/api/money-plan/emis/${encodeURIComponent(id)}`, payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: MONEY_PLAN_KEY });
    },
  });
}

export function useDeleteLoanEmi() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.del(`/api/money-plan/emis/${encodeURIComponent(id)}`),
    onSuccess() {
      qc.invalidateQueries({ queryKey: MONEY_PLAN_KEY });
    },
  });
}

export function useCreateSavingsGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/money-plan/savings-goals', payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: MONEY_PLAN_KEY });
    },
  });
}

export function useUpdateSavingsGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }) =>
      api.patch(`/api/money-plan/savings-goals/${encodeURIComponent(id)}`, payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: MONEY_PLAN_KEY });
    },
  });
}

export function useDeleteSavingsGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.del(`/api/money-plan/savings-goals/${encodeURIComponent(id)}`),
    onSuccess() {
      qc.invalidateQueries({ queryKey: MONEY_PLAN_KEY });
    },
  });
}

export function useConvertSubscription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/money-plan/subscriptions/convert', payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: MONEY_PLAN_KEY });
      qc.invalidateQueries({ queryKey: ['recurring-bills'] });
    },
  });
}
