import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';

export const SPLITS_KEY = ['splits'];

export function useSplitGroups({ enabled = true } = {}) {
  return useQuery({
    queryKey: ['splits', 'groups'],
    enabled,
    queryFn: ({ signal }) => api.get('/api/splits/groups', { signal }),
  });
}

export function useSplitGroupDetail(groupId, { enabled = true } = {}) {
  return useQuery({
    queryKey: ['splits', 'group', groupId || ''],
    enabled: Boolean(enabled && groupId),
    queryFn: ({ signal }) =>
      api.get(`/api/splits/groups/${encodeURIComponent(groupId)}`, { signal }),
  });
}

export function useCreateSplitGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/splits/groups', payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: SPLITS_KEY });
    },
  });
}

export function useJoinSplitGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/splits/join', payload),
    onSuccess() {
      qc.invalidateQueries({ queryKey: SPLITS_KEY });
    },
  });
}

export function useCreateSplitInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (arg) => {
      const groupId = typeof arg === 'string' ? arg : arg?.groupId || arg?.id;
      const payload = typeof arg === 'object' && arg !== null ? arg.payload : undefined;
      return api.post(`/api/splits/groups/${encodeURIComponent(groupId)}/invite`, payload);
    },
    onSuccess(_data, arg) {
      const groupId = typeof arg === 'string' ? arg : arg?.groupId || arg?.id;
      if (groupId) {
        qc.invalidateQueries({ queryKey: ['splits', 'group', groupId] });
      } else {
        qc.invalidateQueries({ queryKey: SPLITS_KEY });
      }
    },
  });
}

export function useAddSplitMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ groupId, id, ...payload }) => {
      const targetId = groupId || id;
      return api.post(`/api/splits/groups/${encodeURIComponent(targetId)}/members`, payload);
    },
    onSuccess(_data, vars) {
      const targetId = vars?.groupId || vars?.id;
      qc.invalidateQueries({ queryKey: ['splits', 'groups'] });
      if (targetId) {
        qc.invalidateQueries({ queryKey: ['splits', 'group', targetId] });
      }
    },
  });
}

export function useCreateSplitExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ groupId, id, ...payload }) => {
      const targetId = groupId || id;
      return api.post(`/api/splits/groups/${encodeURIComponent(targetId)}/expenses`, payload);
    },
    onSuccess(_data, vars) {
      const targetId = vars?.groupId || vars?.id;
      qc.invalidateQueries({ queryKey: ['splits', 'groups'] });
      if (targetId) {
        qc.invalidateQueries({ queryKey: ['splits', 'group', targetId] });
      }
    },
  });
}

export function useDeleteSplitExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ groupId, expenseId }) =>
      api.del(
        `/api/splits/groups/${encodeURIComponent(groupId)}/expenses/${encodeURIComponent(expenseId)}`,
      ),
    onSuccess(_data, vars) {
      qc.invalidateQueries({ queryKey: ['splits', 'groups'] });
      if (vars?.groupId) {
        qc.invalidateQueries({ queryKey: ['splits', 'group', vars.groupId] });
      }
    },
  });
}

export function useCreateSplitSettlement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ groupId, id, ...payload }) => {
      const targetId = groupId || id;
      return api.post(`/api/splits/groups/${encodeURIComponent(targetId)}/settlements`, payload);
    },
    onSuccess(_data, vars) {
      const targetId = vars?.groupId || vars?.id;
      qc.invalidateQueries({ queryKey: ['splits', 'groups'] });
      if (targetId) {
        qc.invalidateQueries({ queryKey: ['splits', 'group', targetId] });
      }
    },
  });
}
