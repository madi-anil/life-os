import { Link } from 'react-router';
import { ClipboardCopy, KeyRound } from 'lucide-react';
import { formatProviderBadge } from '@life-os/shared';
import { useAiSettings } from '../../hooks/useAiSettings.js';

export function AiProviderBadge({ className = '' }) {
  const { isChatbotMode, activeProvider, isLoading } = useAiSettings();
  if (isLoading) return null;

  const badgeText = isChatbotMode
    ? 'Chatbot Bridge · Free'
    : formatProviderBadge(activeProvider) || 'BYOK Active';

  return (
    <Link
      to="/settings#ai-byok"
      title="Manage AI mode & BYOK keys in Settings"
      className={`inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text)] ${className}`}
    >
      {isChatbotMode ? (
        <ClipboardCopy className="h-3 w-3 shrink-0 text-[#F2A61D]" aria-hidden="true" />
      ) : (
        <KeyRound className="h-3 w-3 shrink-0 text-[#2F9E74]" aria-hidden="true" />
      )}
      <span className="truncate">{badgeText}</span>
    </Link>
  );
}
