import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Zap } from 'lucide-react';
import { toast } from 'sonner';
import { todayInTz } from '@life-os/shared';
import { api } from '../api/client.js';
import { parseQuickCapture } from '../lib/quickCapture.js';
import { Button, Input } from './ui/primitives.jsx';

export function QuickCaptureBar() {
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();
  const qc = useQueryClient();

  async function handleSubmit(event) {
    event.preventDefault();
    const today = todayInTz(new Date());
    const parsed = parseQuickCapture(text, today);
    if (parsed.error) {
      toast.error(parsed.error);
      return;
    }

    setSubmitting(true);
    try {
      if (parsed.kind === 'task') {
        await api.post('/api/tasks', { id: crypto.randomUUID(), ...parsed.payload });
        qc.invalidateQueries({ queryKey: ['tasks'] });
        qc.invalidateQueries({ queryKey: ['board'] });
      } else if (parsed.kind === 'expense') {
        await api.post('/api/expenses', { id: crypto.randomUUID(), ...parsed.payload });
        qc.invalidateQueries({ queryKey: ['expenses'] });
        qc.invalidateQueries({ queryKey: ['expense-summary'] });
      } else if (parsed.kind === 'ick') {
        await api.post('/api/icks', parsed.payload);
        qc.invalidateQueries({ queryKey: ['icks'] });
      } else if (parsed.kind === 'diary') {
        await api.post('/api/diary', { id: crypto.randomUUID(), ...parsed.payload });
        qc.invalidateQueries({ queryKey: ['diary'] });
      }

      setText('');
      toast.success(`${parsed.label} saved`, {
        action: {
          label: 'View',
          onClick: () => navigate(parsed.route),
        },
      });
    } catch (err) {
      toast.error(err.message || 'Could not save quick capture');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-label="Quick capture bar"
      className="flat-panel mb-4 flex items-center gap-2 rounded-xl px-2.5 py-2"
    >
      <Zap className="h-4 w-4 shrink-0 text-[#F2A61D]" aria-hidden="true" />
      <Input
        id="quick-capture-input"
        name="quickCapture"
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Quick capture: t: task, e: 180 auto, ick: habit, d: diary note"
        aria-label="Quick capture"
        className="h-10 min-w-0 flex-1 border-transparent bg-transparent px-2 text-sm shadow-none focus-visible:outline-none"
      />
      <Button type="submit" size="sm" disabled={submitting || !text.trim()} className="shrink-0">
        {submitting ? 'Saving…' : 'Save'}
      </Button>
    </form>
  );
}
