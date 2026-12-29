import { useEffect, useState } from 'react';
import { Calendar, CheckSquare, FileSpreadsheet, Plus, RefreshCw, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import {
  createCalendarAllDayEvent,
  createGoogleTask,
  deleteGoogleTask,
  getWorkspaceAuthState,
  inspectGoogleForm,
  listCalendarEvents,
  listGoogleContacts,
  listGoogleTasks,
  subscribeWorkspaceAuth,
} from '../lib/workspaceClient.js';
import { GoogleWorkspaceBadge } from '../components/GoogleWorkspaceBadge.jsx';
import { Button, Card, Input } from '../components/ui/primitives.jsx';

export default function Workspace() {
  const [auth, setAuth] = useState(() => getWorkspaceAuthState());
  const [events, setEvents] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(false);

  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventDate, setNewEventDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [formId, setFormId] = useState('');
  const [formSummary, setFormSummary] = useState(null);

  useEffect(() => subscribeWorkspaceAuth(setAuth), []);

  async function refreshAll() {
    if (!auth.connected) return;
    setLoading(true);
    try {
      const [ev, tk, ct] = await Promise.all([
        listCalendarEvents(10),
        listGoogleTasks(20),
        listGoogleContacts(25),
      ]);
      setEvents(ev);
      setTasks(tk);
      setContacts(ct);
      toast.success('Synced Google Workspace.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not sync Google Workspace.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">Google Workspace</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Optional direct OAuth (in-memory token only, zero Firebase). Google Keep is omitted
            because its API is enterprise-only.
          </p>
        </div>
        {auth.connected && (
          <Button size="sm" variant="secondary" onClick={refreshAll} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            {loading ? 'Syncing…' : 'Refresh'}
          </Button>
        )}
      </div>

      <Card className="p-5 space-y-3">
        <GoogleWorkspaceBadge />
        {!auth.configured && (
          <p className="text-xs text-[var(--text-muted)]">
            To enable live Google Calendar, Tasks, Forms, and Contacts sync, add{' '}
            <code className="rounded bg-[var(--surface-muted)] px-1 py-0.5">
              VITE_GOOGLE_CLIENT_ID
            </code>{' '}
            to your <code>.env</code> and rebuild.
          </p>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Calendar */}
        <Card className="min-w-0 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Calendar className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold">Calendar Events</h2>
          </div>
          <form
            className="flex flex-wrap gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newEventTitle.trim()) return;
              try {
                await createCalendarAllDayEvent({ summary: newEventTitle, date: newEventDate });
                setNewEventTitle('');
                toast.success('Event added to Google Calendar.');
                await refreshAll();
              } catch (err) {
                toast.error(err instanceof Error ? err.message : 'Could not add event.');
              }
            }}
          >
            <Input
              value={newEventTitle}
              onChange={(e) => setNewEventTitle(e.target.value)}
              placeholder="New all-day event"
              className="min-w-0 flex-1"
            />
            <Input
              type="date"
              value={newEventDate}
              onChange={(e) => setNewEventDate(e.target.value)}
              className="w-40"
            />
            <Button type="submit" size="sm" disabled={!auth.connected}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add
            </Button>
          </form>
          {events.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              {auth.connected ? 'No upcoming events loaded yet.' : 'Connect Google to load events.'}
            </p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {events.map((ev) => (
                <li
                  key={ev.id}
                  className="rounded-xl border border-[var(--border)] px-3 py-2 flex justify-between gap-2"
                >
                  <span className="truncate font-medium">{ev.summary || 'Untitled event'}</span>
                  <span className="shrink-0 text-[var(--text-muted)]">
                    {(ev.start?.date || ev.start?.dateTime || '').slice(0, 10)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Google Tasks */}
        <Card className="min-w-0 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <CheckSquare className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold">Google Tasks</h2>
          </div>
          <form
            className="flex flex-wrap gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newTaskTitle.trim()) return;
              try {
                await createGoogleTask({ title: newTaskTitle });
                setNewTaskTitle('');
                toast.success('Task added to Google Tasks.');
                await refreshAll();
              } catch (err) {
                toast.error(err instanceof Error ? err.message : 'Could not add task.');
              }
            }}
          >
            <Input
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder="New Google Task"
              className="min-w-0 flex-1"
            />
            <Button type="submit" size="sm" disabled={!auth.connected}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add
            </Button>
          </form>
          {tasks.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              {auth.connected ? 'No open tasks loaded yet.' : 'Connect Google to load tasks.'}
            </p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {tasks.map((t) => (
                <li
                  key={t.id}
                  className="rounded-xl border border-[var(--border)] px-3 py-2 flex items-center justify-between gap-2"
                >
                  <span className="truncate font-medium">{t.title || 'Untitled task'}</span>
                  <button
                    type="button"
                    aria-label={`Delete ${t.title}`}
                    onClick={async () => {
                      try {
                        await deleteGoogleTask(t.id);
                        await refreshAll();
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : 'Could not delete task.');
                      }
                    }}
                    className="rounded p-1 hover:bg-[var(--surface-muted)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Google Forms (Read-only) */}
        <Card className="min-w-0 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold">Google Forms (Read-only)</h2>
          </div>
          <form
            className="flex flex-wrap gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                setFormSummary(await inspectGoogleForm(formId));
              } catch (err) {
                toast.error(err instanceof Error ? err.message : 'Could not inspect form.');
              }
            }}
          >
            <Input
              value={formId}
              onChange={(e) => setFormId(e.target.value)}
              placeholder="Paste Google Form ID"
              className="min-w-0 flex-1"
            />
            <Button type="submit" size="sm" disabled={!auth.connected}>
              Inspect
            </Button>
          </form>
          {formSummary && (
            <p className="text-xs text-[var(--text)]">
              <strong>{formSummary.title}</strong> · {formSummary.questionCount} questions ·{' '}
              {formSummary.responseCount} responses
            </p>
          )}
        </Card>

        {/* Contacts (Read-only) */}
        <Card className="min-w-0 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold">Contacts (Read-only)</h2>
          </div>
          {contacts.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              {auth.connected ? 'No contacts loaded yet.' : 'Connect Google to view contacts.'}
            </p>
          ) : (
            <ul className="max-h-52 overflow-y-auto space-y-1.5 text-xs">
              {contacts.map((c, idx) => (
                <li
                  key={c.resourceName || idx}
                  className="rounded-xl border border-[var(--border)] px-3 py-2"
                >
                  <p className="font-medium">{c.names?.[0]?.displayName || 'Unnamed Contact'}</p>
                  <p className="text-[var(--text-muted)]">
                    {c.emailAddresses?.[0]?.value || c.phoneNumbers?.[0]?.value || '—'}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
