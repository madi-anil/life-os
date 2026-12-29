import { useCallback, useEffect, useState } from 'react';
import { MessageSquareText, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../api/client.js';
import { Button, Card } from './ui/primitives.jsx';

const STATUS_FILTERS = ['all', 'open', 'reviewed', 'planned'];

const CATEGORY_LABELS = {
  bug: 'Bug',
  feature: 'Feature Idea',
  group_request: 'Group / Special Access Request',
  general: 'General',
};

export function AdminFeedbackCard() {
  const [filter, setFilter] = useState('all');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (statusFilter) => {
    setLoading(true);
    try {
      const qs = statusFilter && statusFilter !== 'all' ? `?status=${statusFilter}` : '';
      const res = await api.get(`/api/moderator/feedback${qs}`);
      setItems(Array.isArray(res?.items) ? res.items : []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load feedback.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(filter);
  }, [filter, load]);

  async function updateStatus(id, status) {
    try {
      await api.patch(`/api/moderator/feedback/${id}`, { status });
      toast.success(`Marked as ${status}.`);
      await load(filter);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update status.');
    }
  }

  async function toggleUserGroupMode(userId, nextEnabled) {
    try {
      await api.patch(`/api/moderator/users/${userId}/features`, {
        groupCircle: nextEnabled,
      });
      toast.success(
        nextEnabled ? 'Group Mode enabled for user.' : 'Group Mode disabled for user.',
      );
      await load(filter);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update user feature flag.');
    }
  }

  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquareText className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold">User Feedback &amp; Requests</h2>
        </div>
        <Button size="sm" variant="outline" onClick={() => void load(filter)} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Refresh
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map((st) => (
          <Button
            key={st}
            size="sm"
            variant={filter === st ? 'primary' : 'outline'}
            onClick={() => setFilter(st)}
            className="capitalize"
          >
            {st}
          </Button>
        ))}
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)]">
          {loading ? 'Loading feedback…' : 'No feedback submissions in this view.'}
        </p>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li
              key={item.id}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-4 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--text)]">
                  {item.user_name || item.username || 'Member'} ·{' '}
                  {CATEGORY_LABELS[item.category] || item.category}
                </span>
                <span className="rounded-full border border-[var(--border)] px-2.5 py-0.5 capitalize text-[var(--text-muted)]">
                  {item.status}
                </span>
              </div>
              <p className="text-sm text-[var(--text)] whitespace-pre-wrap">{item.message}</p>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-[var(--text-muted)]">
                  {item.page_path || '/'} · {String(item.created_at || '').slice(0, 16).replace('T', ' ')}
                </span>
                <div className="flex flex-wrap gap-2">
                  {item.category === 'group_request' && (
                    <Button
                      size="sm"
                      variant={item.user_feature_flags?.groupCircle ? 'outline' : 'primary'}
                      onClick={() =>
                        void toggleUserGroupMode(
                          item.user_id,
                          !item.user_feature_flags?.groupCircle,
                        )
                      }
                    >
                      {item.user_feature_flags?.groupCircle
                        ? 'Disable Group Mode'
                        : 'Enable Group Mode'}
                    </Button>
                  )}
                  {item.status !== 'open' && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void updateStatus(item.id, 'open')}
                    >
                      Reopen
                    </Button>
                  )}
                  {item.status !== 'reviewed' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void updateStatus(item.id, 'reviewed')}
                    >
                      Mark Reviewed
                    </Button>
                  )}
                  {item.status !== 'planned' && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => void updateStatus(item.id, 'planned')}
                    >
                      Mark Planned
                    </Button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
