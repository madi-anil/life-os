import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';
export {
  useCreateTask,
  useDeleteTask,
  useMoveTaskStatus,
  useTasksList,
  useUpdateTask,
} from './useQueries.js';

// --- Workspace Calendar Events ---
export function useWorkspaceEvents({ from, to, enabled = true } = {}) {
  return useQuery({
    queryKey: ['workspace', 'events', { from: from || '', to: to || '' }],
    enabled,
    queryFn: ({ signal }) => {
      const params = new URLSearchParams();
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      const qs = params.toString();
      return api.get(`/api/workspace/events${qs ? `?${qs}` : ''}`, { signal });
    },
  });
}

export function useCreateWorkspaceEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/workspace/events', payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['workspace', 'events'] });
    },
  });
}

export function useDeleteWorkspaceEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.del(`/api/workspace/events/${id}`),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['workspace', 'events'] });
    },
  });
}

// --- Workspace Contacts ---
export function useWorkspaceContacts({ q, enabled = true } = {}) {
  return useQuery({
    queryKey: ['workspace', 'contacts', { q: q || '' }],
    enabled,
    queryFn: ({ signal }) => {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      const qs = params.toString();
      return api.get(`/api/workspace/contacts${qs ? `?${qs}` : ''}`, { signal });
    },
  });
}

export function useCreateWorkspaceContact() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/workspace/contacts', payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['workspace', 'contacts'] });
    },
  });
}

export function useDeleteWorkspaceContact() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.del(`/api/workspace/contacts/${id}`),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['workspace', 'contacts'] });
    },
  });
}

// --- Workspace Forms & Structured Notes ---
export function useWorkspaceForms({ enabled = true } = {}) {
  return useQuery({
    queryKey: ['workspace', 'forms'],
    enabled,
    queryFn: ({ signal }) => api.get('/api/workspace/forms', { signal }),
  });
}

export function useCreateWorkspaceForm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/workspace/forms', payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['workspace', 'forms'] });
    },
  });
}

export function useUpdateWorkspaceForm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }) => api.patch(`/api/workspace/forms/${id}`, payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['workspace', 'forms'] });
    },
  });
}

export function useDeleteWorkspaceForm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.del(`/api/workspace/forms/${id}`),
    onSuccess() {
      qc.invalidateQueries({ queryKey: ['workspace', 'forms'] });
    },
  });
}
