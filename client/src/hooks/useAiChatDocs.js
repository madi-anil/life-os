import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';

export function useAiModels() {
  return useQuery({
    queryKey: ['ai-models'],
    queryFn: () => api.get('/api/ai/models'),
    staleTime: 1000 * 60 * 30,
  });
}

export function useAiConversations() {
  return useQuery({
    queryKey: ['ai-conversations'],
    queryFn: () => api.get('/api/ai/chat/conversations'),
  });
}

export function useAiConversation(id) {
  return useQuery({
    queryKey: ['ai-conversation', id],
    enabled: Boolean(id),
    queryFn: () => api.get(`/api/ai/chat/conversations/${id}`),
  });
}

export function useCreateConversation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/ai/chat/conversations', payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ai-conversations'] }),
  });
}

export function useUpdateConversation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }) => api.patch(`/api/ai/chat/conversations/${id}`, payload),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ['ai-conversations'] });
      qc.invalidateQueries({ queryKey: ['ai-conversation', vars.id] });
    },
  });
}

export function useDeleteConversation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.del(`/api/ai/chat/conversations/${id}`),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: ['ai-conversations'] });
      qc.removeQueries({ queryKey: ['ai-conversation', id] });
    },
  });
}

/**
 * Streams a chat reply over SSE from POST /api/ai/chat/conversations/:id/messages.
 */
export async function streamChatTurn({
  conversationId,
  content,
  model,
  onUserMessage,
  onDelta,
  onDone,
  onError,
  signal,
}) {
  const res = await fetch(`/api/ai/chat/conversations/${conversationId}/messages`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify({ content, model, stream: true }),
    signal,
  });

  if (!res.ok) {
    let errText = `Request failed (${res.status})`;
    let errCode = null;
    try {
      const data = await res.json();
      if (data?.error) errText = data.error;
      if (data?.code) errCode = data.code;
    } catch {
      // ignore parse errors
    }
    const err = new Error(errText);
    err.status = res.status;
    err.code = errCode;
    throw err;
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new Error('Streaming is not supported in this browser.');
  }

  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split('\n\n');
    buffer = parts.pop() || '';

    for (const part of parts) {
      let eventName = 'message';
      let dataLine = '';
      for (const line of part.split('\n')) {
        if (line.startsWith('event:')) eventName = line.slice(6).trim();
        else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
      }
      if (!dataLine) continue;
      let payload;
      try {
        payload = JSON.parse(dataLine);
      } catch {
        continue;
      }
      if (eventName === 'user_message') onUserMessage?.(payload);
      else if (eventName === 'delta') onDelta?.(payload.text || '');
      else if (eventName === 'done') onDone?.(payload);
      else if (eventName === 'error') {
        const msg = payload?.error || 'Chat reply failed.';
        const code = payload?.code || null;
        onError?.(msg, code);
        const err = new Error(msg);
        err.code = code;
        throw err;
      }
    }
  }
}

// --- Documents ---
export function useAiDocuments() {
  return useQuery({
    queryKey: ['ai-docs'],
    queryFn: () => api.get('/api/ai/docs'),
  });
}

export function useAiDocument(id) {
  return useQuery({
    queryKey: ['ai-doc', id],
    enabled: Boolean(id),
    queryFn: () => api.get(`/api/ai/docs/${id}`),
  });
}

export function useAnalyzeUploadedDoc() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ file, prompt }) => {
      const formData = new FormData();
      formData.append('file', file);
      if (prompt) formData.append('prompt', prompt);
      const res = await fetch('/api/ai/docs/analyze', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `Document analysis failed (${res.status})`);
      }
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ai-docs'] }),
  });
}

export function useAskAiDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, question }) => api.post(`/api/ai/docs/${id}/ask`, { question }),
    onSuccess: (_data, vars) => qc.invalidateQueries({ queryKey: ['ai-doc', vars.id] }),
  });
}

export function useDeleteAiDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.del(`/api/ai/docs/${id}`),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: ['ai-docs'] });
      qc.removeQueries({ queryKey: ['ai-doc', id] });
    },
  });
}
