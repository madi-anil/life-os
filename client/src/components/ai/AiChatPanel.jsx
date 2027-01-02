import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  ClipboardCopy,
  MessageSquarePlus,
  Send,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  User,
  WifiOff,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  AI_CHAT_MODELS,
  AI_DEFAULT_CHAT_MODEL,
  AI_ROLE_PRESETS,
} from '@life-os/shared';
import {
  streamChatTurn,
  useAiConversation,
  useAiConversations,
  useCreateConversation,
  useDeleteConversation,
  useUpdateConversation,
} from '../../hooks/useAiChatDocs.js';
import { useAiSettings } from '../../hooks/useAiSettings.js';
import { AiPromptBridgeModal } from './AiPromptBridgeModal.jsx';
import { AiProviderBadge } from './AiProviderBadge.jsx';
import { AiQuotaBanner } from './AiQuotaBanner.jsx';
import { Button, Card } from '../ui/primitives.jsx';
import { cn } from '../../lib/utils.js';

export function AiChatPanel() {
  const qc = useQueryClient();
  const conversationsQuery = useAiConversations();
  const createConv = useCreateConversation();
  const updateConv = useUpdateConversation();
  const deleteConv = useDeleteConversation();

  const conversations = useMemo(
    () => conversationsQuery.data?.conversations || [],
    [conversationsQuery.data?.conversations],
  );
  const [selectedId, setSelectedId] = useState(null);
  const [selectedModel, setSelectedModel] = useState(AI_DEFAULT_CHAT_MODEL);
  const [rolePreset, setRolePreset] = useState('assistant');
  const [systemInstruction, setSystemInstruction] = useState(
    AI_ROLE_PRESETS[0]?.instruction || '',
  );
  const [showRoleEditor, setShowRoleEditor] = useState(false);

  const [draft, setDraft] = useState('');
  const [localMessages, setLocalMessages] = useState([]);
  const [streamingText, setStreamingText] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState('');
  const [chatErrorCode, setChatErrorCode] = useState('');
  const [bridgeOpen, setBridgeOpen] = useState(false);
  const [bridgePrompt, setBridgePrompt] = useState('');
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine === false : false,
  );

  const { isChatbotMode } = useAiSettings();
  const scrollEndRef = useRef(null);
  const convDetailQuery = useAiConversation(selectedId);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!selectedId && conversations.length > 0) {
      setSelectedId(conversations[0].id);
    }
  }, [conversations, selectedId]);

  useEffect(() => {
    if (convDetailQuery.data?.conversation) {
      const c = convDetailQuery.data.conversation;
      setSelectedModel(c.model || AI_DEFAULT_CHAT_MODEL);
      setRolePreset(c.role_preset || 'assistant');
      setSystemInstruction(c.system_instruction || '');
      setLocalMessages(convDetailQuery.data.messages || []);
    } else if (!selectedId) {
      setLocalMessages([]);
    }
  }, [convDetailQuery.data, selectedId]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [localMessages, streamingText]);

  function handleRolePresetChange(nextId) {
    setRolePreset(nextId);
    const found = AI_ROLE_PRESETS.find((p) => p.id === nextId);
    const nextInst = found ? found.instruction : '';
    if (nextId !== 'custom') setSystemInstruction(nextInst);
    if (selectedId) {
      updateConv.mutate({
        id: selectedId,
        role_preset: nextId,
        ...(nextId !== 'custom' ? { system_instruction: nextInst } : {}),
      });
    }
  }

  function handleModelChange(nextModel) {
    setSelectedModel(nextModel);
    if (selectedId) {
      updateConv.mutate({ id: selectedId, model: nextModel });
    }
  }

  function handleSaveSystemInstruction() {
    if (!selectedId) return;
    updateConv.mutate(
      { id: selectedId, role_preset: rolePreset, system_instruction: systemInstruction },
      { onSuccess: () => toast.success('Role instructions saved.') },
    );
  }

  async function handleNewChat() {
    setChatError('');
    try {
      const preset = AI_ROLE_PRESETS.find((p) => p.id === rolePreset);
      const res = await createConv.mutateAsync({
        model: selectedModel || AI_DEFAULT_CHAT_MODEL,
        role_preset: rolePreset,
        system_instruction: systemInstruction || preset?.instruction || '',
      });
      setSelectedId(res.conversation.id);
      setLocalMessages([]);
      setStreamingText('');
    } catch (err) {
      toast.error(err?.message || 'Could not start a new chat.');
    }
  }

  async function handleDeleteChat(id) {
    try {
      await deleteConv.mutateAsync(id);
      if (selectedId === id) {
        const remaining = conversations.filter((c) => c.id !== id);
        setSelectedId(remaining[0]?.id || null);
        setLocalMessages([]);
      }
      toast.success('Chat deleted.');
    } catch (err) {
      toast.error(err?.message || 'Could not delete chat.');
    }
  }

  function openChatBridge(extraDraft = '') {
    const lines = [];
    if (systemInstruction.trim()) {
      lines.push(`Role instructions: ${systemInstruction.trim()}`, '');
    }
    const history = localMessages.slice(-8);
    if (history.length > 0) {
      lines.push('Conversation so far:');
      for (const m of history) {
        lines.push(`${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`);
      }
      lines.push('');
    }
    const nextQ = String(extraDraft || draft).trim();
    if (nextQ) {
      lines.push(`User: ${nextQ}`);
    } else if (lines.length === 0) {
      lines.push('Help me think clearly and plan my next steps in 2027 Life-OS.');
    }
    setBridgePrompt(lines.join('\n'));
    setBridgeOpen(true);
  }

  function handleApplyBridgeReply(rawReply) {
    setLocalMessages((prev) => [
      ...prev,
      {
        id: `bridge-${Date.now()}`,
        role: 'assistant',
        content: rawReply,
        model: 'chatbot-bridge',
        created_at: new Date().toISOString(),
      },
    ]);
    setChatError('');
    setChatErrorCode('');
    toast.success('Added your chatbot reply to the thread.');
  }

  async function handleSend(e) {
    e?.preventDefault?.();
    const content = draft.trim();
    if (!content || sending) return;
    if (isChatbotMode) {
      openChatBridge(content);
      return;
    }
    if (isOffline) {
      setChatError('You are offline. Reconnect to send new messages.');
      setChatErrorCode('');
      return;
    }

    setChatError('');
    setChatErrorCode('');
    setSending(true);
    setDraft('');

    let targetId = selectedId;
    try {
      if (!targetId) {
        const preset = AI_ROLE_PRESETS.find((p) => p.id === rolePreset);
        const created = await createConv.mutateAsync({
          model: selectedModel || AI_DEFAULT_CHAT_MODEL,
          role_preset: rolePreset,
          system_instruction: systemInstruction || preset?.instruction || '',
        });
        targetId = created.conversation.id;
        setSelectedId(targetId);
      }

      const tempUserMsg = {
        id: `tmp-${Date.now()}`,
        role: 'user',
        content,
        model: selectedModel,
        created_at: new Date().toISOString(),
      };
      setLocalMessages((prev) => [...prev, tempUserMsg]);
      setStreamingText('');

      let accum = '';
      await streamChatTurn({
        conversationId: targetId,
        content,
        model: selectedModel,
        onUserMessage: (payload) => {
          if (payload?.message) {
            setLocalMessages((prev) =>
              prev.map((m) => (m.id === tempUserMsg.id ? payload.message : m)),
            );
          }
        },
        onDelta: (chunk) => {
          accum += chunk;
          setStreamingText(accum);
        },
        onDone: (payload) => {
          setStreamingText('');
          if (payload?.message) {
            setLocalMessages((prev) => [...prev, payload.message]);
          }
          qc.invalidateQueries({ queryKey: ['ai-conversations'] });
          qc.invalidateQueries({ queryKey: ['ai-conversation', targetId] });
        },
        onError: (msg, code) => {
          setStreamingText('');
          setChatError(msg);
          setChatErrorCode(code || '');
        },
      });
    } catch (err) {
      setStreamingText('');
      setChatError(err?.message || 'Chat reply failed. Please try again.');
      if (err?.status === 429 || err?.code === 'QUOTA_EXCEEDED' || err?.code === 'KEY_MISSING') {
        setChatErrorCode(err.code || 'QUOTA_EXCEEDED');
      }
    } finally {
      setSending(false);
    }
  }

  const activeModelMeta = AI_CHAT_MODELS.find((m) => m.id === selectedModel) || AI_CHAT_MODELS[0];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
      {/* Sidebar: Conversations */}
      <Card className="flex flex-col gap-3 p-3 min-w-0">
        <Button type="button" onClick={handleNewChat} disabled={createConv.isPending} className="w-full">
          <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
          New chat
        </Button>

        <div className="flex flex-col gap-1 max-h-[320px] lg:max-h-[520px] overflow-y-auto">
          {conversationsQuery.isLoading ? (
            <p className="px-2 py-4 text-xs text-[var(--text-muted)]">Loading chats…</p>
          ) : conversations.length === 0 ? (
            <p className="px-2 py-4 text-xs text-[var(--text-muted)]">
              No chats yet. Start a conversation with Gemini Helium or another model.
            </p>
          ) : (
            conversations.map((conv) => {
              const active = conv.id === selectedId;
              return (
                <div
                  key={conv.id}
                  className={cn(
                    'group flex items-center gap-1 rounded-xl border px-2 py-1.5 transition',
                    active
                      ? 'border-[#F2A61D]/60 bg-[#F2A61D]/15'
                      : 'border-transparent hover:bg-[var(--surface-muted)]',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setChatError('');
                      setSelectedId(conv.id);
                    }}
                    className="min-w-0 flex-1 text-left cursor-pointer py-1"
                  >
                    <p className="truncate text-xs font-semibold text-[var(--text)]">{conv.title}</p>
                    <p className="truncate text-[11px] text-[var(--text-muted)]">
                      {conv.model} · {conv.message_count ?? 0} msgs
                    </p>
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete chat "${conv.title}"`}
                    onClick={() => handleDeleteChat(conv.id)}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--rose-text)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </Card>

      {/* Main Thread */}
      <Card className="flex flex-col min-w-0 h-[620px] overflow-hidden">
        {/* Header toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <label htmlFor="ai-chat-model" className="sr-only">
              Chat model
            </label>
            <select
              id="ai-chat-model"
              value={selectedModel}
              onChange={(e) => handleModelChange(e.target.value)}
              className="min-h-10 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text)]"
            >
              {AI_CHAT_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                  {m.paid ? ' (Paid)' : m.default ? ' (Default)' : ''}
                </option>
              ))}
            </select>

            <label htmlFor="ai-chat-role" className="sr-only">
              Assistant role
            </label>
            <select
              id="ai-chat-role"
              value={rolePreset}
              onChange={(e) => handleRolePresetChange(e.target.value)}
              className="min-h-10 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text)]"
            >
              {AI_ROLE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  Role: {p.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <AiProviderBadge />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => openChatBridge()}
            >
              <ClipboardCopy className="h-3.5 w-3.5" aria-hidden="true" />
              Bridge
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowRoleEditor((prev) => !prev)}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              Instructions
            </Button>
          </div>
        </div>

        {showRoleEditor && (
          <div className="border-b border-[var(--border)] bg-[var(--surface-muted)]/60 px-4 py-3 space-y-2">
            <label htmlFor="ai-system-inst" className="block text-xs font-semibold text-[var(--text)]">
              System instruction for this conversation
            </label>
            <textarea
              id="ai-system-inst"
              rows={2}
              value={systemInstruction}
              onChange={(e) => setSystemInstruction(e.target.value)}
              placeholder="Define how Gemini should behave in this chat…"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5 text-xs text-[var(--text)]"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[var(--text-muted)]">
                {activeModelMeta.description}
                {activeModelMeta.paid ? ' · Requires a paid API key in Settings > Secrets.' : ''}
              </span>
              {selectedId && (
                <Button type="button" size="sm" variant="secondary" onClick={handleSaveSystemInstruction}>
                  Save role
                </Button>
              )}
            </div>
          </div>
        )}

        {isOffline && (
          <div className="flex items-center gap-2 border-b border-[var(--border)] bg-amber-500/15 px-4 py-2 text-xs text-[var(--text)]">
            <WifiOff className="h-4 w-4 shrink-0 text-[#F2A61D]" aria-hidden="true" />
            You are offline. Reconnect to send new messages.
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3" aria-live="polite">
          {localMessages.length === 0 && !streamingText ? (
            <div className="flex h-full flex-col items-center justify-center text-center px-6">
              <Sparkles className="h-8 w-8 text-[#F2A61D] mb-2" aria-hidden="true" />
              <p className="font-display text-lg font-semibold text-[var(--text)]">
                Chat with Gemini
              </p>
              <p className="mt-1 max-w-md text-xs text-[var(--text-muted)]">
                Default model is <strong>Gemini Helium</strong>. Switch roles or pick Flash-Lite,
                Neon (Paid), or Carbon (Paid) anytime.
              </p>
            </div>
          ) : (
            localMessages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={cn('flex gap-2.5', isUser ? 'justify-end' : 'justify-start')}
                >
                  {!isUser && (
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F2A61D]/20 text-[var(--text)]">
                      <Bot className="h-4 w-4" aria-hidden="true" />
                    </span>
                  )}
                  <div
                    className={cn(
                      'max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words',
                      isUser
                        ? 'bg-[#F2A61D] text-[#14213D] font-medium'
                        : 'border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)]',
                    )}
                  >
                    {msg.content}
                    {!isUser && msg.model && (
                      <p className="mt-1.5 text-[10px] font-medium text-[var(--text-muted)]">
                        {msg.model}
                      </p>
                    )}
                  </div>
                  {isUser && (
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--surface-muted)] text-[var(--text-muted)]">
                      <User className="h-4 w-4" aria-hidden="true" />
                    </span>
                  )}
                </div>
              );
            })
          )}

          {streamingText && (
            <div className="flex gap-2.5 justify-start">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F2A61D]/20 text-[var(--text)]">
                <Bot className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="max-w-[82%] rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words text-[var(--text)]">
                {streamingText}
                <span className="ml-1 inline-block h-2 w-2 rounded-full bg-[#F2A61D] animate-pulse" />
              </div>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {chatError && (
          <div className="mx-4 mb-2">
            {chatErrorCode === 'QUOTA_EXCEEDED' || chatErrorCode === 'KEY_MISSING' ? (
              <AiQuotaBanner
                message={chatError}
                onOpenBridge={() => openChatBridge()}
                onDismiss={() => {
                  setChatError('');
                  setChatErrorCode('');
                }}
              />
            ) : (
              <div
                role="alert"
                className="rounded-xl border border-[var(--rose)]/50 bg-[#D6455D]/12 px-3 py-2 text-xs text-[var(--rose-text)]"
              >
                {chatError}
              </div>
            )}
          </div>
        )}

        {/* Composer */}
        <form onSubmit={handleSend} className="flex items-end gap-2 border-t border-[var(--border)] p-3">
          <label htmlFor="ai-chat-input" className="sr-only">
            Message AI
          </label>
          <textarea
            id="ai-chat-input"
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            placeholder={
              isChatbotMode
                ? 'Type a prompt to build for your free chatbot… (Enter to open Bridge)'
                : `Ask ${activeModelMeta.label}… (Enter to send, Shift+Enter for newline)`
            }
            className="min-w-0 flex-1 resize-none rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)]"
          />
          <Button type="submit" disabled={sending || !draft.trim() || (!isChatbotMode && isOffline)} className="shrink-0">
            {isChatbotMode ? (
              <ClipboardCopy className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Send className="h-4 w-4" aria-hidden="true" />
            )}
            {sending ? 'Sending…' : isChatbotMode ? 'Open Bridge' : 'Send'}
          </Button>
        </form>
      </Card>

      <AiPromptBridgeModal
        open={bridgeOpen}
        onClose={() => setBridgeOpen(false)}
        title="AI Chat · Chatbot Bridge"
        subtitle="Copy your conversation prompt into any free chatbot, then paste the reply back into this thread."
        prompt={bridgePrompt}
        replyPlaceholder="Paste the chatbot reply here to keep it in this view…"
        applyLabel="Add Reply to Chat"
        onApplyReply={handleApplyBridgeReply}
      />
    </div>
  );
}
