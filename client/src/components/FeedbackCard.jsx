import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { MessageSquarePlus, Send } from 'lucide-react';
import { toast } from 'sonner';
import { isFeatureEnabled } from '@life-os/shared';
import { api } from '../api/client.js';
import { Button, Card } from './ui/primitives.jsx';

const CATEGORY_OPTIONS = [
  { value: 'bug', label: 'Bug' },
  { value: 'feature', label: 'Feature Idea' },
  { value: 'group_request', label: 'Group / Special Access Request' },
  { value: 'general', label: 'General' },
];

export function FeedbackCard({ user }) {
  const location = useLocation();
  const cardRef = useRef(null);
  const [category, setCategory] = useState('feature');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const enabled = isFeatureEnabled('feedback', {
    userOverrides: user?.features ?? user?.feature_flags,
  });

  useEffect(() => {
    if (enabled && location.hash === '#feedback') {
      cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [enabled, location.hash]);

  if (!enabled) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmed = message.trim();
    if (trimmed.length < 5) {
      toast.error('Please write at least 5 characters.');
      return;
    }
    setBusy(true);
    try {
      await api.post('/api/feedback', {
        category,
        message: trimmed,
        page_path: location.pathname || '/settings',
      });
      setMessage('');
      toast.success('Thanks! Your feedback was sent.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send feedback.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card id="feedback" ref={cardRef} className="p-5 space-y-4">
      <div className="flex items-center gap-2">
        <MessageSquarePlus className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
        <h2 className="font-display text-lg font-semibold">Feedback &amp; Requests</h2>
      </div>
      <p className="text-sm text-[var(--text-muted)]">
        Report a bug, suggest a feature, or ask for group / special access.
      </p>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label
            htmlFor="feedback-category"
            className="mb-1 block text-xs font-medium text-[var(--text-muted)]"
          >
            Category
          </label>
          <select
            id="feedback-category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)]"
          >
            {CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="feedback-message"
            className="mb-1 block text-xs font-medium text-[var(--text-muted)]"
          >
            Message
          </label>
          <textarea
            id="feedback-message"
            rows={3}
            maxLength={2000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Share what happened or what you’d like to request…"
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-sm text-[var(--text)]"
          />
        </div>

        <Button type="submit" disabled={busy}>
          <Send className="h-4 w-4" aria-hidden="true" />
          {busy ? 'Sending…' : 'Send Feedback'}
        </Button>
      </form>
    </Card>
  );
}
