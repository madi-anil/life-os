import { useMemo, useState } from 'react';
import {
  Calendar,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  Circle,
  FileText,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { IMPORTANT_DAY_CATEGORIES, daysUntilImportantDay, todayInTz } from '@life-os/shared';
import { useDebounce } from '../hooks/useDebounce.js';
import {
  useCreateImportantDay,
  useDeleteImportantDay,
  useImportantDays,
} from '../hooks/useImportantDaysQueries.js';
import {
  useCreateTask,
  useCreateWorkspaceContact,
  useCreateWorkspaceEvent,
  useCreateWorkspaceForm,
  useDeleteTask,
  useDeleteWorkspaceContact,
  useDeleteWorkspaceEvent,
  useDeleteWorkspaceForm,
  useMoveTaskStatus,
  useTasksList,
  useUpdateWorkspaceForm,
  useWorkspaceContacts,
  useWorkspaceEvents,
  useWorkspaceForms,
} from '../hooks/useWorkspaceQueries.js';
import { Button, Card, Input, Label, Skeleton } from '../components/ui/primitives.jsx';

const MAX_FORM_FIELDS = 30;

function makeFieldRow(label = '', value = '') {
  return {
    key: typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `field-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    label,
    value,
  };
}

function normalizeFormFields(rawFields) {
  if (Array.isArray(rawFields)) {
    return rawFields
      .filter((item) => item && typeof item === 'object' && String(item.label ?? '').trim() !== '')
      .map((item) => ({
        label: String(item.label).trim(),
        value: String(item.value ?? ''),
      }));
  }
  if (rawFields && typeof rawFields === 'object') {
    return Object.entries(rawFields).map(([label, value]) => ({
      label: String(label),
      value: value === null || value === undefined ? '' : String(value),
    }));
  }
  return [];
}

function SectionLoading({ rows = 3, label = 'Loading items' }) {
  return (
    <div className="space-y-2" aria-label={label}>
      {Array.from({ length: rows }).map((_, idx) => (
        <Skeleton key={idx} className="h-12 w-full rounded-xl" />
      ))}
    </div>
  );
}

function SectionError({ message, onRetry }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D6455D]/40 bg-[#D6455D]/10 px-3 py-2.5 text-sm text-[var(--text)]"
    >
      <span className="min-w-0 flex-1">{message}</span>
      <Button size="sm" variant="outline" onClick={onRetry} className="min-h-11">
        <RefreshCw className="h-4 w-4" aria-hidden="true" />
        Retry
      </Button>
    </div>
  );
}

export default function Workspace() {
  const todayISO = todayInTz(new Date(), 'Asia/Kolkata');

  // Queries
  const eventsQuery = useWorkspaceEvents();
  const tasksQuery = useTasksList({ limit: 50 });
  const [contactSearch, setContactSearch] = useState('');
  const debouncedContactSearch = useDebounce(contactSearch.trim(), 250);
  const contactsQuery = useWorkspaceContacts({ q: debouncedContactSearch });
  const formsQuery = useWorkspaceForms();
  const importantDaysQuery = useImportantDays();

  // Mutations
  const createEvent = useCreateWorkspaceEvent();
  const deleteEvent = useDeleteWorkspaceEvent();
  const createImportantDay = useCreateImportantDay();
  const deleteImportantDay = useDeleteImportantDay();
  const createTask = useCreateTask();
  const moveTaskStatus = useMoveTaskStatus();
  const deleteTask = useDeleteTask();
  const createContact = useCreateWorkspaceContact();
  const deleteContact = useDeleteWorkspaceContact();
  const createForm = useCreateWorkspaceForm();
  const updateForm = useUpdateWorkspaceForm();
  const deleteForm = useDeleteWorkspaceForm();

  // Event form state
  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState(todayISO);
  const [eventNotes, setEventNotes] = useState('');

  // Important Day quick inline form state
  const [showImportantForm, setShowImportantForm] = useState(false);
  const [impTitle, setImpTitle] = useState('');
  const [impDate, setImpDate] = useState(todayISO);
  const [impCategory, setImpCategory] = useState('personal');
  const [impRecurring, setImpRecurring] = useState(true);
  const [impNote, setImpNote] = useState('');

  // Quick Task form state
  const [taskTitle, setTaskTitle] = useState('');

  // Contact form state
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactRelation, setContactRelation] = useState('');

  // Forms / Structured Notes state
  const [editingFormId, setEditingFormId] = useState(null);
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState('note');
  const [formNotes, setFormNotes] = useState('');
  const [formFields, setFormFields] = useState([]);

  const events = useMemo(() => {
    const list = eventsQuery.data?.events || [];
    return [...list].sort((a, b) => {
      const da = String(a.event_date || '').slice(0, 10);
      const db = String(b.event_date || '').slice(0, 10);
      if (da !== db) return da.localeCompare(db);
      return Number(a.id || 0) - Number(b.id || 0);
    });
  }, [eventsQuery.data]);

  const tasks = useMemo(() => {
    const raw = (tasksQuery.data?.pages || []).flatMap((page) => page?.tasks || []);
    const seen = new Set();
    const deduped = [];
    for (const item of raw) {
      if (!item?.id || seen.has(item.id)) continue;
      seen.add(item.id);
      deduped.push(item);
    }
    return deduped;
  }, [tasksQuery.data]);

  const contacts = contactsQuery.data?.contacts || [];
  const forms = formsQuery.data?.forms || [];

  const allImportantDays = useMemo(() => {
    const raw = importantDaysQuery.data?.days || [];
    return raw.map((day) => ({
      ...day,
      daysUntil:
        typeof day.daysUntil === 'number'
          ? day.daysUntil
          : daysUntilImportantDay(day.day_date, todayISO, Boolean(day.recurring_yearly)),
    }));
  }, [importantDaysQuery.data, todayISO]);

  const upcomingImportantDays = useMemo(
    () =>
      allImportantDays
        .filter((day) => typeof day.daysUntil === 'number' && day.daysUntil >= 0 && day.daysUntil <= 14)
        .sort((a, b) => a.daysUntil - b.daysUntil || String(a.title || '').localeCompare(String(b.title || ''))),
    [allImportantDays],
  );

  const laterImportantCount = Math.max(0, allImportantDays.length - upcomingImportantDays.length);

  const isRefreshing =
    eventsQuery.isFetching ||
    tasksQuery.isFetching ||
    contactsQuery.isFetching ||
    formsQuery.isFetching ||
    importantDaysQuery.isFetching;

  async function handleRefreshAll() {
    await Promise.all([
      eventsQuery.refetch(),
      tasksQuery.refetch(),
      contactsQuery.refetch(),
      formsQuery.refetch(),
      importantDaysQuery.refetch(),
    ]);
    toast.success('Workspace refreshed.');
  }

  async function handleAddImportantDay(e) {
    e.preventDefault();
    const title = impTitle.trim();
    if (!title) {
      toast.error('Enter a title for this important day.');
      return;
    }
    try {
      await createImportantDay.mutateAsync({
        title,
        day_date: impDate || todayISO,
        category: impCategory,
        recurring_yearly: impRecurring,
        note: impNote.trim(),
        custom_nudge: '',
      });
      setImpTitle('');
      setImpDate(todayISO);
      setImpCategory('personal');
      setImpRecurring(true);
      setImpNote('');
      setShowImportantForm(false);
      toast.success('Important day saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save important day.');
    }
  }

  async function handleDeleteImportantDay(day) {
    try {
      await deleteImportantDay.mutateAsync(day.id);
      toast.success('Important day removed.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not remove important day.');
    }
  }

  async function handleAddEvent(e) {
    e.preventDefault();
    const title = eventTitle.trim();
    if (!title) {
      toast.error('Enter an event title.');
      return;
    }
    try {
      await createEvent.mutateAsync({
        title,
        event_date: eventDate || todayISO,
        all_day: true,
        notes: eventNotes.trim(),
      });
      setEventTitle('');
      setEventNotes('');
      toast.success('Event added.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add event.');
    }
  }

  async function handleDeleteEvent(ev) {
    try {
      await deleteEvent.mutateAsync(ev.id);
      toast.success('Event deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete event.');
    }
  }

  async function handleAddTask(e) {
    e.preventDefault();
    const title = taskTitle.trim();
    if (!title) {
      toast.error('Enter a task title.');
      return;
    }
    try {
      await createTask.mutateAsync({
        title,
        task_date: todayISO,
        on_board: false,
      });
      setTaskTitle('');
      toast.success('Task added.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add task.');
    }
  }

  function handleToggleTask(task) {
    const nextStatus = task.status === 'DONE' ? 'TODO' : 'DONE';
    moveTaskStatus.mutate({ id: task.id, status: nextStatus });
  }

  async function handleDeleteTask(task) {
    try {
      await deleteTask.mutateAsync(task.id);
      toast.success('Task deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete task.');
    }
  }

  async function handleAddContact(e) {
    e.preventDefault();
    const name = contactName.trim();
    if (!name) {
      toast.error('Enter a contact name.');
      return;
    }
    try {
      await createContact.mutateAsync({
        name,
        phone: contactPhone.trim(),
        email: contactEmail.trim(),
        relation: contactRelation.trim(),
        notes: '',
      });
      setContactName('');
      setContactPhone('');
      setContactEmail('');
      setContactRelation('');
      toast.success('Contact added.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add contact.');
    }
  }

  async function handleDeleteContact(contact) {
    try {
      await deleteContact.mutateAsync(contact.id);
      toast.success('Contact deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete contact.');
    }
  }

  function resetFormEditor() {
    setEditingFormId(null);
    setFormTitle('');
    setFormCategory('note');
    setFormNotes('');
    setFormFields([]);
  }

  function handleStartEditForm(item) {
    setEditingFormId(item.id);
    setFormTitle(item.title || '');
    setFormCategory(item.category || 'note');
    setFormNotes(item.notes || '');
    setFormFields(
      normalizeFormFields(item.fields).map((f) => makeFieldRow(f.label, f.value)),
    );
  }

  function handleAddFieldRow() {
    if (formFields.length >= MAX_FORM_FIELDS) {
      toast.error(`At most ${MAX_FORM_FIELDS} custom fields are allowed.`);
      return;
    }
    setFormFields((prev) => [...prev, makeFieldRow()]);
  }

  function handleUpdateFieldRow(key, prop, val) {
    setFormFields((prev) =>
      prev.map((row) => (row.key === key ? { ...row, [prop]: val } : row)),
    );
  }

  function handleRemoveFieldRow(key) {
    setFormFields((prev) => prev.filter((row) => row.key !== key));
  }

  async function handleSubmitForm(e) {
    e.preventDefault();
    const title = formTitle.trim();
    if (!title) {
      toast.error('Enter a title for this note or form.');
      return;
    }
    const missingLabel = formFields.some(
      (row) => row.label.trim() === '' && row.value.trim() !== '',
    );
    if (missingLabel) {
      toast.error('Give each custom field a label before saving.');
      return;
    }
    const payload = {
      title,
      category: formCategory.trim() || 'note',
      notes: formNotes.trim(),
      fields: formFields
        .filter((row) => row.label.trim() !== '')
        .map((row) => ({
          label: row.label.trim(),
          value: row.value,
        })),
    };
    try {
      if (editingFormId !== null) {
        await updateForm.mutateAsync({ id: editingFormId, ...payload });
        toast.success('Structured note updated.');
      } else {
        await createForm.mutateAsync(payload);
        toast.success('Structured note saved.');
      }
      resetFormEditor();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save structured note.');
    }
  }

  async function handleDeleteForm(item) {
    try {
      await deleteForm.mutateAsync(item.id);
      if (editingFormId === item.id) {
        resetFormEditor();
      }
      toast.success('Structured note deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete structured note.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-bold text-[var(--text)]">
            Personal Workspace
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Calendar events, quick tasks, contacts, and structured notes saved to your account.
          </p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          onClick={handleRefreshAll}
          disabled={isRefreshing}
          className="min-h-11"
        >
          <RefreshCw
            className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          {isRefreshing ? 'Refreshing…' : 'Refresh'}
        </Button>
      </div>

      {/* Upcoming Important Days (next 14 days) */}
      <Card className="min-w-0 space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <CalendarDays className="h-5 w-5 shrink-0 text-[#F2A61D]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-[var(--text)]">
              Upcoming Important Days
            </h2>
            <span className="shrink-0 rounded-full bg-[var(--surface-muted)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-muted)]">
              Next 14 days
            </span>
          </div>
          <Button
            type="button"
            size="sm"
            variant={showImportantForm ? 'outline' : 'primary'}
            onClick={() => setShowImportantForm((prev) => !prev)}
            className="min-h-11"
          >
            {showImportantForm ? (
              <>
                <X className="h-4 w-4" aria-hidden="true" />
                Close
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Important Day
              </>
            )}
          </Button>
        </div>

        {showImportantForm && (
          <form
            onSubmit={handleAddImportantDay}
            className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3.5"
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <Input
                value={impTitle}
                onChange={(e) => setImpTitle(e.target.value)}
                placeholder="e.g. Mom’s Birthday"
                aria-label="Important day title"
                maxLength={120}
                required
              />
              <Input
                type="date"
                value={impDate}
                onChange={(e) => setImpDate(e.target.value)}
                aria-label="Important day date"
                required
              />
              <select
                value={impCategory}
                onChange={(e) => setImpCategory(e.target.value)}
                aria-label="Important day category"
                className="min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm capitalize text-[var(--text)] focus-visible:outline-2 focus-visible:outline-offset-0"
              >
                {IMPORTANT_DAY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                value={impNote}
                onChange={(e) => setImpNote(e.target.value)}
                placeholder="Optional note or gift idea"
                aria-label="Important day note"
                maxLength={500}
                className="min-w-0 flex-1"
              />
              <label className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text)]">
                <input
                  type="checkbox"
                  checked={impRecurring}
                  onChange={(e) => setImpRecurring(e.target.checked)}
                  className="h-4 w-4 accent-[#F2A61D]"
                />
                <span>Repeat yearly</span>
              </label>
              <Button
                type="submit"
                size="sm"
                disabled={createImportantDay.isPending}
                className="min-h-11"
              >
                {createImportantDay.isPending ? 'Saving…' : 'Save Day'}
              </Button>
            </div>
          </form>
        )}

        {importantDaysQuery.isLoading ? (
          <SectionLoading rows={2} label="Loading upcoming important days" />
        ) : importantDaysQuery.isError ? (
          <SectionError
            message={importantDaysQuery.error?.message || 'Could not load important days.'}
            onRetry={() => importantDaysQuery.refetch()}
          />
        ) : upcomingImportantDays.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--border)] px-4 py-4 text-center text-sm text-[var(--text-muted)]">
            No important days in the next 14 days.
            {laterImportantCount > 0
              ? ` ${laterImportantCount} saved later in the year.`
              : ' Add birthdays, exams, festivals, or milestones above.'}
          </p>
        ) : (
          <div className="space-y-2">
            <ul className="flex flex-wrap gap-2">
              {upcomingImportantDays.map((day) => {
                const isToday = day.daysUntil === 0;
                const badge =
                  day.daysUntil === 0
                    ? 'Today'
                    : day.daysUntil === 1
                      ? 'Tomorrow'
                      : `In ${day.daysUntil}d`;
                return (
                  <li
                    key={day.id}
                    className={`inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border pl-3.5 pr-1 text-xs font-semibold ${
                      isToday
                        ? 'border-[#F2A61D]/60 bg-[#F2A61D]/18 text-[var(--text)]'
                        : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)]'
                    }`}
                  >
                    <span className="max-w-[160px] truncate">{day.title}</span>
                    <span className="hidden text-[11px] font-medium capitalize text-[var(--text-muted)] sm:inline">
                      {day.category}
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                        isToday
                          ? 'bg-[#F2A61D] text-[#14213D]'
                          : 'bg-[var(--surface)] text-[var(--text-muted)]'
                      }`}
                    >
                      {badge}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteImportantDay(day)}
                      disabled={deleteImportantDay.isPending}
                      aria-label={`Delete important day ${day.title}`}
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--rose-text)] cursor-pointer disabled:opacity-50"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
            {laterImportantCount > 0 && (
              <p className="text-xs text-[var(--text-muted)]">
                + {laterImportantCount} more important day{laterImportantCount === 1 ? '' : 's'}{' '}
                saved beyond 14 days.
              </p>
            )}
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* 1. Calendar Events */}
        <Card className="min-w-0 space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <Calendar className="h-5 w-5 shrink-0 text-[#F2A61D]" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-[var(--text)]">
                Calendar Events
              </h2>
            </div>
            <span className="shrink-0 rounded-full bg-[var(--surface-muted)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-muted)]">
              {events.length}
            </span>
          </div>

          <form onSubmit={handleAddEvent} className="space-y-2.5">
            <div className="flex flex-wrap gap-2">
              <Input
                value={eventTitle}
                onChange={(e) => setEventTitle(e.target.value)}
                placeholder="Event title"
                aria-label="Event title"
                maxLength={200}
                className="min-w-0 flex-1"
              />
              <Input
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                aria-label="Event date"
                className="w-full sm:w-44"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Input
                value={eventNotes}
                onChange={(e) => setEventNotes(e.target.value)}
                placeholder="Optional notes"
                aria-label="Event notes"
                maxLength={2000}
                className="min-w-0 flex-1"
              />
              <Button type="submit" size="sm" disabled={createEvent.isPending} className="min-h-11">
                <Plus className="h-4 w-4" aria-hidden="true" />
                {createEvent.isPending ? 'Adding…' : 'Add'}
              </Button>
            </div>
          </form>

          {eventsQuery.isLoading ? (
            <SectionLoading label="Loading calendar events" />
          ) : eventsQuery.isError ? (
            <SectionError
              message={eventsQuery.error?.message || 'Could not load calendar events.'}
              onRetry={() => eventsQuery.refetch()}
            />
          ) : events.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border)] px-4 py-6 text-center text-sm text-[var(--text-muted)]">
              No calendar events yet. Add your first date or reminder above.
            </p>
          ) : (
            <ul className="max-h-72 space-y-2 overflow-y-auto pr-0.5">
              {events.map((ev) => (
                <li
                  key={ev.id}
                  className="flex min-w-0 items-start justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="break-words text-sm font-medium text-[var(--text)]">
                        {ev.title}
                      </span>
                      <span className="rounded-md bg-[var(--surface-muted)] px-2 py-0.5 text-xs text-[var(--text-muted)]">
                        {String(ev.event_date || '').slice(0, 10)}
                      </span>
                    </div>
                    {ev.notes && (
                      <p className="whitespace-pre-wrap break-words text-xs text-[var(--text-muted)]">
                        {ev.notes}
                      </p>
                    )}
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Delete event ${ev.title}`}
                    disabled={deleteEvent.isPending}
                    onClick={() => handleDeleteEvent(ev)}
                    className="h-11 w-11 shrink-0"
                  >
                    <Trash2 className="h-4 w-4 text-[var(--rose-text)]" aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* 2. Quick Tasks */}
        <Card className="min-w-0 space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <CheckSquare className="h-5 w-5 shrink-0 text-[#F2A61D]" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-[var(--text)]">
                Quick Tasks
              </h2>
            </div>
            <span className="shrink-0 rounded-full bg-[var(--surface-muted)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-muted)]">
              {tasks.filter((t) => t.status !== 'DONE').length} open
            </span>
          </div>

          <form onSubmit={handleAddTask} className="flex flex-wrap gap-2">
            <Input
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="Add a quick task"
              aria-label="Quick task title"
              maxLength={160}
              className="min-w-0 flex-1"
            />
            <Button type="submit" size="sm" disabled={createTask.isPending} className="min-h-11">
              <Plus className="h-4 w-4" aria-hidden="true" />
              {createTask.isPending ? 'Adding…' : 'Add'}
            </Button>
          </form>

          {tasksQuery.isLoading ? (
            <SectionLoading label="Loading quick tasks" />
          ) : tasksQuery.isError ? (
            <SectionError
              message={tasksQuery.error?.message || 'Could not load tasks.'}
              onRetry={() => tasksQuery.refetch()}
            />
          ) : tasks.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border)] px-4 py-6 text-center text-sm text-[var(--text-muted)]">
              No tasks yet. Capture a quick to-do above.
            </p>
          ) : (
            <ul className="max-h-72 space-y-2 overflow-y-auto pr-0.5">
              {tasks.map((task) => {
                const isDone = task.status === 'DONE';
                return (
                  <li
                    key={task.id}
                    className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleTask(task)}
                      aria-pressed={isDone}
                      aria-label={
                        isDone ? `Mark ${task.title} as to do` : `Mark ${task.title} as done`
                      }
                      className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-[var(--surface-muted)] cursor-pointer"
                    >
                      {isDone ? (
                        <CheckCircle2
                          className="h-5 w-5 shrink-0 text-[#2F9E74]"
                          aria-hidden="true"
                        />
                      ) : (
                        <Circle
                          className="h-5 w-5 shrink-0 text-[var(--text-muted)]"
                          aria-hidden="true"
                        />
                      )}
                      <span className="min-w-0 flex-1">
                        <span
                          className={`block break-words text-sm font-medium ${
                            isDone ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text)]'
                          }`}
                        >
                          {task.title}
                        </span>
                        {(task.task_date || task.status === 'IN_PROGRESS') && (
                          <span className="block text-xs text-[var(--text-muted)]">
                            {task.task_date ? String(task.task_date).slice(0, 10) : ''}
                            {task.task_date && task.status === 'IN_PROGRESS' ? ' · ' : ''}
                            {task.status === 'IN_PROGRESS' ? 'In progress' : ''}
                          </span>
                        )}
                      </span>
                    </button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Delete task ${task.title}`}
                      disabled={deleteTask.isPending}
                      onClick={() => handleDeleteTask(task)}
                      className="h-11 w-11 shrink-0"
                    >
                      <Trash2 className="h-4 w-4 text-[var(--rose-text)]" aria-hidden="true" />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}

          {tasksQuery.hasNextPage && (
            <Button
              size="sm"
              variant="outline"
              disabled={tasksQuery.isFetchingNextPage}
              onClick={() => tasksQuery.fetchNextPage()}
              className="min-h-11 w-full"
            >
              {tasksQuery.isFetchingNextPage ? 'Loading more…' : 'Load more tasks'}
            </Button>
          )}
        </Card>

        {/* 3. Contacts */}
        <Card className="min-w-0 space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <Users className="h-5 w-5 shrink-0 text-[#F2A61D]" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-[var(--text)]">Contacts</h2>
            </div>
            <span className="shrink-0 rounded-full bg-[var(--surface-muted)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-muted)]">
              {contacts.length}
            </span>
          </div>

          <form onSubmit={handleAddContact} className="space-y-2.5">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Input
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Name"
                aria-label="Contact name"
                maxLength={120}
              />
              <Input
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="Phone (optional)"
                aria-label="Contact phone"
                maxLength={40}
              />
              <Input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="Email (optional)"
                aria-label="Contact email"
                maxLength={160}
              />
              <Input
                value={contactRelation}
                onChange={(e) => setContactRelation(e.target.value)}
                placeholder="Relation (e.g. Family, Doctor)"
                aria-label="Contact relation"
                maxLength={80}
              />
            </div>
            <div className="flex justify-end">
              <Button
                type="submit"
                size="sm"
                disabled={createContact.isPending}
                className="min-h-11"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {createContact.isPending ? 'Adding…' : 'Add Contact'}
              </Button>
            </div>
          </form>

          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <Input
              value={contactSearch}
              onChange={(e) => setContactSearch(e.target.value)}
              placeholder="Search contacts…"
              aria-label="Search contacts"
              maxLength={120}
              className="pl-9 pr-11"
            />
            {contactSearch && (
              <button
                type="button"
                aria-label="Clear contact search"
                onClick={() => setContactSearch('')}
                className="absolute right-0 top-0 inline-flex h-11 w-11 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-muted)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {contactsQuery.isLoading ? (
            <SectionLoading label="Loading contacts" />
          ) : contactsQuery.isError ? (
            <SectionError
              message={contactsQuery.error?.message || 'Could not load contacts.'}
              onRetry={() => contactsQuery.refetch()}
            />
          ) : contacts.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border)] px-4 py-6 text-center text-sm text-[var(--text-muted)]">
              {debouncedContactSearch
                ? `No contacts match "${debouncedContactSearch}".`
                : 'No contacts saved yet. Add a personal contact above.'}
            </p>
          ) : (
            <ul className="max-h-72 space-y-2 overflow-y-auto pr-0.5">
              {contacts.map((contact) => (
                <li
                  key={contact.id}
                  className="flex min-w-0 items-start justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="break-words text-sm font-medium text-[var(--text)]">
                        {contact.name}
                      </span>
                      {contact.relation && (
                        <span className="rounded-full bg-[#F2A61D]/15 px-2 py-0.5 text-xs font-medium text-[var(--text)]">
                          {contact.relation}
                        </span>
                      )}
                    </div>
                    <p className="break-words text-xs text-[var(--text-muted)]">
                      {[contact.phone, contact.email].filter(Boolean).join(' · ') || 'No phone or email'}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Delete contact ${contact.name}`}
                    disabled={deleteContact.isPending}
                    onClick={() => handleDeleteContact(contact)}
                    className="h-11 w-11 shrink-0"
                  >
                    <Trash2 className="h-4 w-4 text-[var(--rose-text)]" aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* 4. Forms & Structured Notes */}
        <Card className="min-w-0 space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <FileText className="h-5 w-5 shrink-0 text-[#F2A61D]" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-[var(--text)]">
                Forms &amp; Structured Notes
              </h2>
            </div>
            <span className="shrink-0 rounded-full bg-[var(--surface-muted)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-muted)]">
              {forms.length}
            </span>
          </div>

          <form onSubmit={handleSubmitForm} className="space-y-3">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <Input
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="Note or form title"
                aria-label="Structured note title"
                maxLength={160}
                className="sm:col-span-2"
              />
              <Input
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value)}
                placeholder="Category"
                aria-label="Structured note category"
                maxLength={60}
              />
            </div>

            <div>
              <Label htmlFor="workspace-form-notes" className="text-xs text-[var(--text-muted)]">
                Notes
              </Label>
              <textarea
                id="workspace-form-notes"
                rows={2}
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                placeholder="Free-text details, links, or checklist summary…"
                maxLength={4000}
                className="min-h-20 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus-visible:outline-2 focus-visible:outline-offset-0"
              />
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-muted)]">
                  Custom fields ({formFields.length}/{MAX_FORM_FIELDS})
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleAddFieldRow}
                  disabled={formFields.length >= MAX_FORM_FIELDS}
                  className="min-h-11"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add Field
                </Button>
              </div>

              {formFields.map((row, idx) => (
                <div key={row.key} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                  <Input
                    value={row.label}
                    onChange={(e) => handleUpdateFieldRow(row.key, 'label', e.target.value)}
                    placeholder="Label"
                    aria-label={`Custom field ${idx + 1} label`}
                    maxLength={80}
                    className="min-w-0 flex-1"
                  />
                  <Input
                    value={row.value}
                    onChange={(e) => handleUpdateFieldRow(row.key, 'value', e.target.value)}
                    placeholder="Value"
                    aria-label={`Custom field ${idx + 1} value`}
                    maxLength={1000}
                    className="min-w-0 flex-1"
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Remove custom field ${idx + 1}`}
                    onClick={() => handleRemoveFieldRow(row.key)}
                    className="h-11 w-11 shrink-0"
                  >
                    <X className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                  </Button>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              {editingFormId !== null && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={resetFormEditor}
                  className="min-h-11"
                >
                  Cancel
                </Button>
              )}
              <Button
                type="submit"
                size="sm"
                disabled={createForm.isPending || updateForm.isPending}
                className="min-h-11"
              >
                {editingFormId !== null ? (
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Plus className="h-4 w-4" aria-hidden="true" />
                )}
                {editingFormId !== null
                  ? updateForm.isPending
                    ? 'Updating…'
                    : 'Update Note'
                  : createForm.isPending
                    ? 'Saving…'
                    : 'Save Note'}
              </Button>
            </div>
          </form>

          {formsQuery.isLoading ? (
            <SectionLoading label="Loading structured notes" />
          ) : formsQuery.isError ? (
            <SectionError
              message={formsQuery.error?.message || 'Could not load structured notes.'}
              onRetry={() => formsQuery.refetch()}
            />
          ) : forms.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border)] px-4 py-6 text-center text-sm text-[var(--text-muted)]">
              No structured notes yet. Save reusable checklists, specs, or reference sheets above.
            </p>
          ) : (
            <ul className="max-h-80 space-y-2.5 overflow-y-auto pr-0.5">
              {forms.map((item) => {
                const entries = normalizeFormFields(item.fields);
                const isEditing = editingFormId === item.id;
                return (
                  <li
                    key={item.id}
                    className={`rounded-xl border px-3 py-2.5 space-y-2 ${
                      isEditing
                        ? 'border-[#F2A61D] bg-[#F2A61D]/10'
                        : 'border-[var(--border)] bg-[var(--surface)]'
                    }`}
                  >
                    <div className="flex min-w-0 items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="break-words text-sm font-semibold text-[var(--text)]">
                            {item.title}
                          </span>
                          <span className="rounded-full bg-[var(--surface-muted)] px-2 py-0.5 text-xs text-[var(--text-muted)]">
                            {item.category || 'note'}
                          </span>
                        </div>
                        {item.notes && (
                          <p className="whitespace-pre-wrap break-words text-xs text-[var(--text)]">
                            {item.notes}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label={`Edit ${item.title}`}
                          onClick={() => handleStartEditForm(item)}
                          className="h-11 w-11"
                        >
                          <Pencil className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label={`Delete ${item.title}`}
                          disabled={deleteForm.isPending}
                          onClick={() => handleDeleteForm(item)}
                          className="h-11 w-11"
                        >
                          <Trash2 className="h-4 w-4 text-[var(--rose-text)]" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>

                    {entries.length > 0 && (
                      <dl className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {entries.map((field, idx) => (
                          <div
                            key={`${item.id}-${field.label}-${idx}`}
                            className="rounded-lg bg-[var(--surface-muted)] px-2.5 py-1.5 text-xs"
                          >
                            <dt className="font-semibold text-[var(--text-muted)]">
                              {field.label}
                            </dt>
                            <dd className="break-words text-[var(--text)]">
                              {field.value || '—'}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
