import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarHeart, Pencil, Plus, Repeat, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  DEFAULT_TIMEZONE,
  IMPORTANT_DAY_CATEGORIES,
  daysUntilImportantDay,
  importantDayCreateSchema,
  importantDayUpdateSchema,
  todayInTz,
} from '@life-os/shared';
import { api } from '../api/client.js';
import { cn, formatReadableDate } from '../lib/utils.js';
import { Button, Card, Input, Label, Select, Switch } from './ui/primitives.jsx';

const CATEGORY_LABELS = Object.freeze({
  birthday: 'Birthday',
  anniversary: 'Anniversary',
  festival: 'Festival',
  exam: 'Exam',
  milestone: 'Milestone',
  personal: 'Personal',
});

const CATEGORY_BADGE_CLASSES = Object.freeze({
  birthday: 'border-[#F2A61D]/45 bg-[#F2A61D]/15 text-[var(--text)]',
  anniversary: 'border-[#D6455D]/40 bg-[#D6455D]/12 text-[var(--rose-text)]',
  festival: 'border-[#F2A61D]/45 bg-[#F2A61D]/12 text-[var(--text)]',
  exam: 'border-[#3B82D6]/40 bg-[#3B82D6]/12 text-[var(--text)]',
  milestone: 'border-[#2F9E74]/40 bg-[#2F9E74]/12 text-[var(--leaf-text)]',
  personal: 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)]',
});

const CATEGORY_OPTIONS = IMPORTANT_DAY_CATEGORIES.map((value) => ({
  value,
  label: CATEGORY_LABELS[value] || value,
}));

function getEmptyForm(defaultDate) {
  return {
    title: '',
    day_date: defaultDate,
    category: 'personal',
    recurring_yearly: true,
    custom_nudge: '',
    note: '',
  };
}

function compareUpcoming(a, b) {
  const aUpcoming = typeof a.daysUntil === 'number' && a.daysUntil >= 0;
  const bUpcoming = typeof b.daysUntil === 'number' && b.daysUntil >= 0;

  if (aUpcoming && bUpcoming) {
    if (a.daysUntil !== b.daysUntil) return a.daysUntil - b.daysUntil;
    return String(a.title || '').localeCompare(String(b.title || ''));
  }
  if (aUpcoming) return -1;
  if (bUpcoming) return 1;

  const aHasNum = typeof a.daysUntil === 'number';
  const bHasNum = typeof b.daysUntil === 'number';
  if (aHasNum && bHasNum) {
    if (a.daysUntil !== b.daysUntil) return b.daysUntil - a.daysUntil;
    return String(a.title || '').localeCompare(String(b.title || ''));
  }
  if (aHasNum) return -1;
  if (bHasNum) return 1;

  return String(a.day_date || '').localeCompare(String(b.day_date || ''));
}

function formatDaysUntilLabel(daysUntil) {
  if (typeof daysUntil !== 'number') return 'Date set';
  if (daysUntil === 0) return 'Today';
  if (daysUntil === 1) return 'Tomorrow';
  if (daysUntil > 1) return `In ${daysUntil} days`;
  return `${Math.abs(daysUntil)}d ago`;
}

function firstValidationMessage(zodError) {
  const first = zodError?.issues?.[0];
  return first?.message || 'Please check the entered fields';
}

export function ImportantDaysCard() {
  const defaultToday = useMemo(() => todayInTz(new Date(), DEFAULT_TIMEZONE), []);
  const [days, setDays] = useState([]);
  const [today, setToday] = useState(defaultToday);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(() => getEmptyForm(defaultToday));
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const loadDays = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await api.get('/api/important-days');
      const refToday = data?.today || todayInTz(new Date(), DEFAULT_TIMEZONE);
      setToday(refToday);
      setDays(Array.isArray(data?.days) ? data.days : []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not load important days');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDays();
  }, [loadDays]);

  const sortedDays = useMemo(
    () =>
      days
        .map((day) => ({
          ...day,
          daysUntil:
            typeof day.daysUntil === 'number'
              ? day.daysUntil
              : daysUntilImportantDay(day.day_date, today, Boolean(day.recurring_yearly)),
        }))
        .sort(compareUpcoming),
    [days, today],
  );

  function openCreateForm() {
    setEditingId(null);
    setForm(getEmptyForm(today));
    setFormError(null);
    setConfirmDeleteId(null);
    setFormOpen(true);
  }

  function openEditForm(day) {
    setEditingId(day.id);
    setForm({
      title: day.title || '',
      day_date: day.day_date || today,
      category: IMPORTANT_DAY_CATEGORIES.includes(day.category) ? day.category : 'personal',
      recurring_yearly: Boolean(day.recurring_yearly),
      custom_nudge: day.custom_nudge || '',
      note: day.note || '',
    });
    setFormError(null);
    setConfirmDeleteId(null);
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingId(null);
    setFormError(null);
    setForm(getEmptyForm(today));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError(null);

    const payload = {
      title: form.title,
      day_date: form.day_date,
      category: form.category,
      recurring_yearly: Boolean(form.recurring_yearly),
      custom_nudge: form.custom_nudge,
      note: form.note,
    };

    const schema = editingId === null ? importantDayCreateSchema : importantDayUpdateSchema;
    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      setFormError(firstValidationMessage(parsed.error));
      return;
    }

    setSaving(true);
    try {
      if (editingId === null) {
        const res = await api.post('/api/important-days', parsed.data);
        if (res?.day) {
          setDays((prev) => [...prev, res.day]);
        } else {
          await loadDays();
        }
        toast.success('Important day saved');
      } else {
        const res = await api.patch(`/api/important-days/${editingId}`, parsed.data);
        if (res?.day) {
          setDays((prev) => prev.map((item) => (item.id === editingId ? res.day : item)));
        } else {
          await loadDays();
        }
        toast.success('Important day updated');
      }
      closeForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save important day');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    setDeletingId(id);
    try {
      await api.del(`/api/important-days/${id}`);
      setDays((prev) => prev.filter((item) => item.id !== id));
      setConfirmDeleteId(null);
      if (editingId === id) closeForm();
      toast.success('Important day removed');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not remove important day');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <Card aria-label="Important days" className="p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <CalendarHeart className="h-5 w-5 text-[var(--marigold)]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold">Important Days</h2>
          </div>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Track birthdays, anniversaries, festivals, exams, and personal milestones with upcoming
            countdowns and optional celebration lines.
          </p>
        </div>

        <Button
          variant={formOpen && editingId === null ? 'outline' : 'primary'}
          size="sm"
          onClick={() => (formOpen && editingId === null ? closeForm() : openCreateForm())}
        >
          {formOpen && editingId === null ? (
            <>
              <X className="h-4 w-4" aria-hidden="true" />
              Close
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add day
            </>
          )}
        </Button>
      </div>

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="muted-panel rounded-xl p-4 space-y-3"
          aria-label={editingId === null ? 'Add important day' : 'Edit important day'}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-[var(--text)]">
              {editingId === null ? 'New important day' : 'Edit important day'}
            </h3>
            <Button variant="ghost" size="sm" onClick={closeForm}>
              Cancel
            </Button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="important-day-title">Title</Label>
              <Input
                id="important-day-title"
                name="importantDayTitle"
                type="text"
                maxLength={120}
                placeholder="e.g. Mom's birthday, Finals week, Housewarming"
                value={form.title}
                onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                required
              />
            </div>

            <div>
              <Label htmlFor="important-day-date">Date</Label>
              <Input
                id="important-day-date"
                name="importantDayDate"
                type="date"
                value={form.day_date}
                onChange={(e) => setForm((prev) => ({ ...prev, day_date: e.target.value }))}
                required
              />
            </div>

            <div>
              <Label htmlFor="important-day-category">Category</Label>
              <Select
                id="important-day-category"
                value={form.category}
                onValueChange={(value) => setForm((prev) => ({ ...prev, category: value }))}
                aria-label="Important day category"
                options={CATEGORY_OPTIONS}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
            <div>
              <Label htmlFor="important-day-repeat" className="mb-0 cursor-pointer">
                Repeat yearly
              </Label>
              <p className="text-xs text-[var(--text-muted)]">
                Counts down to the next annual occurrence automatically.
              </p>
            </div>
            <Switch
              id="important-day-repeat"
              checked={form.recurring_yearly}
              onCheckedChange={(checked) =>
                setForm((prev) => ({ ...prev, recurring_yearly: checked }))
              }
              aria-label="Repeat yearly"
            />
          </div>

          <div>
            <Label htmlFor="important-day-nudge">Custom celebration message (optional)</Label>
            <Input
              id="important-day-nudge"
              name="importantDayCustomNudge"
              type="text"
              maxLength={280}
              placeholder="Shown in your companion feed when this day arrives"
              value={form.custom_nudge}
              onChange={(e) => setForm((prev) => ({ ...prev, custom_nudge: e.target.value }))}
            />
          </div>

          <div>
            <Label htmlFor="important-day-note">Note (optional)</Label>
            <Input
              id="important-day-note"
              name="importantDayNote"
              type="text"
              maxLength={500}
              placeholder="Gift idea, location, or quick reminder"
              value={form.note}
              onChange={(e) => setForm((prev) => ({ ...prev, note: e.target.value }))}
            />
          </div>

          {formError && (
            <p role="alert" className="text-xs font-medium text-[var(--rose-text)]">
              {formError}
            </p>
          )}

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <Button variant="outline" size="sm" onClick={closeForm} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? 'Saving…' : editingId === null ? 'Save day' : 'Save changes'}
            </Button>
          </div>
        </form>
      )}

      {loading && (
        <p role="status" className="text-sm text-[var(--text-muted)]">
          Loading important days…
        </p>
      )}

      {!loading && loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-sm"
        >
          <span className="text-[var(--rose-text)]">{loadError}</span>
          <Button variant="outline" size="sm" onClick={() => void loadDays()}>
            Retry
          </Button>
        </div>
      )}

      {!loading && !loadError && sortedDays.length === 0 && (
        <div className="rounded-xl border border-dashed border-[var(--border)] px-4 py-5 text-center">
          <p className="text-sm text-[var(--text-muted)]">
            No important days saved yet. Add a birthday, festival, exam, or milestone to keep it in
            sight.
          </p>
        </div>
      )}

      {!loading && !loadError && sortedDays.length > 0 && (
        <ul className="space-y-2.5" aria-label="Saved important days">
          {sortedDays.map((day) => {
            const isToday = day.daysUntil === 0;
            const isPast = typeof day.daysUntil === 'number' && day.daysUntil < 0;
            const badgeClass = CATEGORY_BADGE_CLASSES[day.category] || CATEGORY_BADGE_CLASSES.personal;
            const isConfirmingDelete = confirmDeleteId === day.id;
            const isDeleting = deletingId === day.id;

            return (
              <li
                key={day.id}
                className="flex flex-col gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-sm text-[var(--text)] break-words">
                      {day.title}
                    </span>
                    <span
                      className={cn(
                        'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                        isToday
                          ? 'border-[#F2A61D] bg-[#F2A61D] text-[var(--text)]'
                          : isPast
                            ? 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)]'
                            : 'border-[#2F9E74]/35 bg-[#2F9E74]/12 text-[var(--leaf-text)]',
                      )}
                    >
                      {formatDaysUntilLabel(day.daysUntil)}
                    </span>
                    <span
                      className={cn(
                        'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium',
                        badgeClass,
                      )}
                    >
                      {CATEGORY_LABELS[day.category] || day.category}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
                    <span>{formatReadableDate(day.day_date)}</span>
                    {day.recurring_yearly && (
                      <span className="inline-flex items-center gap-1">
                        <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
                        Repeats yearly
                      </span>
                    )}
                  </div>

                  {day.custom_nudge && (
                    <p className="text-xs italic text-[var(--text)]">
                      &ldquo;{day.custom_nudge}&rdquo;
                    </p>
                  )}

                  {day.note && <p className="text-xs text-[var(--text-muted)]">{day.note}</p>}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {isConfirmingDelete ? (
                    <>
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={isDeleting}
                        onClick={() => void handleDelete(day.id)}
                        aria-label={`Confirm delete ${day.title}`}
                      >
                        {isDeleting ? 'Deleting…' : 'Confirm'}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isDeleting}
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        Cancel
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => openEditForm(day)}
                        aria-label={`Edit ${day.title}`}
                        title="Edit"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => setConfirmDeleteId(day.id)}
                        aria-label={`Delete ${day.title}`}
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4 text-[var(--rose-text)]" aria-hidden="true" />
                      </Button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
