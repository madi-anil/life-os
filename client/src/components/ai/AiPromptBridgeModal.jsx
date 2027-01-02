import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { Check, ClipboardCopy, ExternalLink, Sparkles, X } from 'lucide-react';
import { toast } from 'sonner';
import { AI_CHATBOT_LAUNCHERS } from '@life-os/shared';
import { Button } from '../ui/primitives.jsx';

export function AiPromptBridgeModal({
  open,
  onClose,
  title = 'Continue with your AI chatbot',
  subtitle = 'Copy this context-rich prompt into any free chatbot, then paste the reply back here.',
  prompt = '',
  replyPlaceholder = 'Paste the reply from Gemini, ChatGPT, Claude, or Grok here…',
  applyLabel = 'Paste Reply & Apply',
  onApplyReply,
}) {
  const [copied, setCopied] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState('');

  useEffect(() => {
    if (!open) {
      setCopied(false);
      setReplyText('');
      setApplyError('');
    }
  }, [open]);

  if (!open) return null;

  async function handleCopy() {
    if (!prompt) return;
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      toast.success('Prompt copied! Open any chatbot below and paste.');
      setTimeout(() => setCopied(false), 2400);
    } catch {
      toast.error('Select the prompt text and copy manually.');
    }
  }

  async function handleApply() {
    const trimmed = replyText.trim();
    if (!trimmed) {
      setApplyError('Paste a reply from your chatbot first.');
      return;
    }
    setApplyError('');
    setApplying(true);
    try {
      await onApplyReply?.(trimmed);
      setReplyText('');
      onClose?.();
    } catch (err) {
      setApplyError(err?.message || 'Could not apply that reply. Check the format and try again.');
    } finally {
      setApplying(false);
    }
  }

  const modal = (
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-black/50 p-3 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid="ai-bridge-modal"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-[#F2A61D]" aria-hidden="true" />
              <h2 className="truncate font-display text-base font-semibold sm:text-lg">{title}</h2>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chatbot bridge"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
          {/* Step 1: Copy prompt */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                1. Context-ready prompt
              </span>
              <Button type="button" size="sm" onClick={handleCopy}>
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <ClipboardCopy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copy Prompt
                  </>
                )}
              </Button>
            </div>
            <textarea
              readOnly
              value={prompt}
              rows={6}
              aria-label="Prepared AI prompt"
              className="w-full resize-none rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3 font-mono text-xs leading-relaxed text-[var(--text)] focus:outline-none"
            />
          </div>

          {/* Step 2: Quick-launch pills */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              2. Open your preferred chatbot
            </span>
            <div className="flex flex-wrap gap-2">
              {AI_CHATBOT_LAUNCHERS.map((launcher) => (
                <a
                  key={launcher.id}
                  href={launcher.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text)] transition-colors hover:bg-[var(--surface-muted)]"
                >
                  <span>{launcher.label}</span>
                  <ExternalLink className="h-3 w-3 text-[var(--text-muted)]" aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>

          {/* Step 3: Paste reply */}
          {onApplyReply && (
            <div className="space-y-2">
              <label
                htmlFor="ai-bridge-reply"
                className="block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]"
              >
                3. Paste reply & apply
              </label>
              <textarea
                id="ai-bridge-reply"
                value={replyText}
                onChange={(e) => {
                  setReplyText(e.target.value);
                  if (applyError) setApplyError('');
                }}
                rows={5}
                placeholder={replyPlaceholder}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-sm leading-relaxed text-[var(--text)] focus:border-[#F2A61D] focus:outline-none"
              />
              {applyError && (
                <p role="alert" className="text-xs font-medium text-[var(--rose-text)]">
                  {applyError}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] bg-[var(--surface-muted)]/35 px-4 py-3 sm:px-5">
          <Link
            to="/settings#ai-byok"
            onClick={onClose}
            className="text-xs font-medium text-[var(--text-muted)] underline underline-offset-2 hover:text-[var(--text)]"
          >
            Want direct in-app AI? Add your own key in Settings
          </Link>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            {onApplyReply && (
              <Button
                type="button"
                size="sm"
                disabled={applying || !replyText.trim()}
                onClick={handleApply}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                {applying ? 'Applying…' : applyLabel}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
}
