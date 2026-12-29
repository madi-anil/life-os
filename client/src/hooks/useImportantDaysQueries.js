import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';

export function useImportantDays({ enabled = true } = {}) {
  return useQuery({
    queryKey: ['important-days'],
    enabled,
    queryFn: ({ signal }) => api.get('/api/important-days', { signal }),
  });
}

export function useCreateImportantDay() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/important-days', payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['important-days'] });
    },
  });
}

export function useUpdateImportantDay() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }) => api.patch(`/api/important-days/${id}`, payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['important-days'] });
    },
  });
}

export function useDeleteImportantDay() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.del(`/api/important-days/${id}`),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['important-days'] });
    },
  });
}
