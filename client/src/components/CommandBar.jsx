import { useEffect, useRef, useState } from 'react';
import { Terminal } from 'lucide-react';
import { toast } from 'sonner';
import { useRunCommand } from '../hooks/useQueries.js';
import { Button, Input } from './ui/primitives.jsx';

function isEditableElement(el) {
  if (!el) return false;
  const tag = el.tagName?.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return Boolean(el.isContentEditable);
}

export function CommandBar({ date }) {
  const [text, setText] = useState('');
  const [matches, setMatches] = useState(null);
  const inputRef = useRef(null);
  const runCommand = useRunCommand();

  useEffect(() => {
    function handleKeyDown(event) {
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key?.toLowerCase() !== 'k') return;
      if (isEditableElement(document.activeElement)) return;
      event.preventDefault();
      inputRef.current?.focus();
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  async function execute(cmdText, selectedTaskId) {
    try {
      const res = await runCommand.mutateAsync({
        text: cmdText,
        date,
        ...(selectedTaskId ? { selectedTaskId } : {}),
      });
      if (res.status === 'ambiguous') {
        setMatches({ text: cmdText, options: res.matches, message: res.message });
        return;
      }
      setMatches(null);
      setText('');
      toast.success(res.message);
    } catch (err) {
      toast.error(err.message || 'Could not run command');
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (!text.trim()) return;
    execute(text.trim());
  }

  return (
    <div className="flat-panel rounded-xl p-3">
      <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Terminal
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <Input
            ref={inputRef}
            id="command-bar-input"
            name="command"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (matches) setMatches(null);
            }}
            placeholder='Try "move lunch to 2 PM", "add gym at 6 PM", or "done report" (Ctrl+K)'
            aria-label="Command bar"
            className="pl-9"
          />
        </div>
        <Button type="submit" disabled={runCommand.isPending || !text.trim()}>
          Run
        </Button>
      </form>

      {matches && (
        <div className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3">
          <p className="mb-2 text-sm font-medium text-[var(--text)]">{matches.message}</p>
          <div className="flex flex-wrap gap-2">
            {matches.options.map((task) => (
              <Button
                key={task.id}
                variant="outline"
                size="sm"
                onClick={() => execute(matches.text, task.id)}
              >
                {task.title}
                {task.start_time ? ` (${task.start_time})` : ''}
              </Button>
            ))}
            <Button variant="ghost" size="sm" onClick={() => setMatches(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
