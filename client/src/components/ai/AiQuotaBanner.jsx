import { Link } from 'react-router';
import { AlertCircle, ClipboardCopy, KeyRound } from 'lucide-react';
import { toast } from 'sonner';
import { useAiSettings } from '../../hooks/useAiSettings.js';
import { Button } from '../ui/primitives.jsx';

export function AiQuotaBanner({ message, onOpenBridge, onDismiss }) {
  const { updateMode } = useAiSettings();

  async function handleSwitchChatbot() {
    try {
      await updateMode.mutateAsync('chatbot');
      toast.success('Switched to free Chatbot Copy-Paste Mode.');
      onDismiss?.();
      onOpenBridge?.();
    } catch (err) {
      toast.error(err?.message || 'Could not switch AI mode.');
    }
  }

  return (
    <div
      role="status"
      data-testid="ai-quota-banner"
      className="flex flex-col gap-3 rounded-xl border border-[#F2A61D]/45 bg-[#F2A61D]/12 p-3.5 text-sm text-[var(--text)] sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B7790A] dark:text-[#FFD27D]" aria-hidden="true" />
        <p className="text-xs leading-relaxed text-[var(--text)] sm:text-sm">
          {message ||
            'Direct AI quota reached right now. Switch to free Chatbot Copy-Paste Mode or add your own API key in Settings.'}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <Button
          type="button"
          size="sm"
          disabled={updateMode.isPending}
          onClick={handleSwitchChatbot}
        >
          <ClipboardCopy className="h-3.5 w-3.5" aria-hidden="true" />
          Use Chatbot Mode
        </Button>
        <Link
          to="/settings#ai-byok"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-muted)]"
        >
          <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
          AI Settings
        </Link>
      </div>
    </div>
  );
}
