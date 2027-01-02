import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';

export const AI_SETTINGS_QUERY_KEY = ['me', 'ai-settings'];

export function useAiSettings() {
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: AI_SETTINGS_QUERY_KEY,
    queryFn: () => api.get('/api/me/ai-settings'),
    staleTime: 60 * 1000,
  });

  const updateMode = useMutation({
    mutationFn: (aiMode) => api.patch('/api/me/ai-settings', { aiMode }),
    onSuccess: (data) => {
      qc.setQueryData(AI_SETTINGS_QUERY_KEY, data);
      qc.invalidateQueries({ queryKey: ['ai', 'models'] });
    },
  });

  const saveProvider = useMutation({
    mutationFn: ({ provider, ...payload }) =>
      api.put(`/api/me/ai-providers/${encodeURIComponent(provider)}`, payload),
    onSuccess: (data) => {
      qc.setQueryData(AI_SETTINGS_QUERY_KEY, data);
      qc.invalidateQueries({ queryKey: ['ai', 'models'] });
    },
  });

  const removeProvider = useMutation({
    mutationFn: (provider) =>
      api.del(`/api/me/ai-providers/${encodeURIComponent(provider)}`),
    onSuccess: (data) => {
      qc.setQueryData(AI_SETTINGS_QUERY_KEY, data);
      qc.invalidateQueries({ queryKey: ['ai', 'models'] });
    },
  });

  const testProvider = useMutation({
    mutationFn: (provider) =>
      api.post(`/api/me/ai-providers/${encodeURIComponent(provider)}/test`, {}),
  });

  const aiMode = query.data?.aiMode === 'byok' ? 'byok' : 'chatbot';
  const providers = Array.isArray(query.data?.providers) ? query.data.providers : [];
  const activeProvider = providers.find((p) => p.isActive && p.hasKey) || null;
  const isChatbotMode = aiMode !== 'byok' || !activeProvider;

  return {
    ...query,
    aiMode,
    providers,
    activeProvider,
    isChatbotMode,
    updateMode,
    saveProvider,
    removeProvider,
    testProvider,
  };
}
