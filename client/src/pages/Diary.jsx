import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, ImagePlus, Plus, Search, Tag, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { MAX_IMAGE_BYTES, monthInTz, todayInTz } from '@life-os/shared';
import { api } from '../api/client.js';
import { useUpdatePreferences } from '../hooks/useAuth.js';
import { useDebounce } from '../hooks/useDebounce.js';
import {
  useCreateDiaryEntry,
  useDeleteDiaryEntry,
  useDiaryEntries,
  useUpdateDiaryEntry,
} from '../hooks/useQueries.js';
import { MOOD_OPTIONS } from '../lib/constants.js';
import {
  DIARY_FONT_OPTIONS,
  DIARY_TEMPLATE_OPTIONS,
  DIARY_THEME_OPTIONS,
  clearDiaryDraft,
  loadDiaryDraft,
  normalizeDiaryTagInput,
  saveDiaryDraft,
} from '../lib/diaryDrafts.js';
import { cn, formatReadableDate } from '../lib/utils.js';
import { EmptyState, ErrorState, ListPageSkeleton } from '../components/states/States.jsx';
import { Button, Input, Label } from '../components/ui/primitives.jsx';

export default function Diary({ user }) {
  const today = useMemo(() => todayInTz(new Date()), []);
  const currentMonth = useMemo(() => monthInTz(new Date()), []);

  const userThemePreset = user?.preferences?.diary?.themePreset || 'dark_minimal';
  const userFontPreset = user?.preferences?.diary?.fontPreset || 'sans';

  const [selectedDate, setSelectedDate] = useState(today);
  const [filterMonth, setFilterMonth] = useState(currentMonth);
  const [filterDate, setFilterDate] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const debouncedQ = useDebounce(searchInput.trim(), 300);

  const [editingId, setEditingId] = useState(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [templateType, setTemplateType] = useState('blank');
  const [moodEmoji, setMoodEmoji] = useState(null);
  const [tags, setTags] = useState([]);
  const [tagInput, setTagInput] = useState('');
  const [imageUrl, setImageUrl] = useState(null);
  const [themePreset, setThemePreset] = useState(userThemePreset);
  const [fontPreset, setFontPreset] = useState(userFontPreset);
  const [uploading, setUploading] = useState(false);
  const [draftNotice, setDraftNotice] = useState(null);
  const [draftSavedAt, setDraftSavedAt] = useState(null);
  const fileInputRef = useRef(null);
  const restoredForDateRef = useRef(null);

  const updatePreferences = useUpdatePreferences();
  const createEntry = useCreateDiaryEntry();
  const updateEntry = useUpdateDiaryEntry();
  const deleteEntry = useDeleteDiaryEntry();

  const entriesQuery = useDiaryEntries({
    date: filterDate || undefined,
    month: filterDate ? undefined : filterMonth || undefined,
    q: debouncedQ || undefined,
    limit: 20,
  });

  const entries = useMemo(
    () => (entriesQuery.data?.pages || []).flatMap((p) => p.entries || []),
    [entriesQuery.data],
  );

  // Sync preset switchers if user profile updates from elsewhere.
  useEffect(() => {
    setThemePreset(userThemePreset);
  }, [userThemePreset]);
  useEffect(() => {
    setFontPreset(userFontPreset);
  }, [userFontPreset]);

  // Restore local draft when switching to a date (new entry mode).
  useEffect(() => {
    if (editingId || !user?.id) return;
    if (restoredForDateRef.current === selectedDate) return;
    restoredForDateRef.current = selectedDate;

    const draft = loadDiaryDraft(user.id, selectedDate);
    if (draft && (draft.title || draft.content || (draft.tags && draft.tags.length > 0))) {
      setDraftNotice(draft);
    } else {
      setDraftNotice(null);
    }
  }, [editingId, selectedDate, user?.id]);

  // Auto-save local draft while writing a new entry so travel/offline never loses text.
  useEffect(() => {
    if (editingId || !user?.id) return undefined;
    const hasContent =
      Boolean(title.trim()) ||
      Boolean(content.trim()) ||
      tags.length > 0 ||
      Boolean(moodEmoji) ||
      Boolean(imageUrl);
    if (!hasContent) return undefined;

    const timer = setTimeout(() => {
      const ok = saveDiaryDraft(user.id, selectedDate, {
        title,
        content,
        templateType,
        moodEmoji,
        tags,
        imageUrl,
      });
      if (ok) {
        setDraftSavedAt(new Date());
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [editingId, user?.id, selectedDate, title, content, templateType, moodEmoji, tags, imageUrl]);

  const activeThemeClass =
    DIARY_THEME_OPTIONS.find((t) => t.id === themePreset)?.className || 'diary-theme-dark-minimal';
  const activeFontClass =
    DIARY_FONT_OPTIONS.find((f) => f.id === fontPreset)?.className || 'diary-font-sans';

  function handleApplyTemplate(templateId) {
    const tpl = DIARY_TEMPLATE_OPTIONS.find((t) => t.id === templateId);
    setTemplateType(templateId);
    if (!tpl) return;
    if (!content.trim()) {
      setContent(tpl.starterContent);
    }
    if (!title.trim() && tpl.starterTitle) {
      setTitle(tpl.starterTitle);
    }
  }

  function handleRestoreDraft() {
    if (!draftNotice) return;
    setTitle(draftNotice.title || '');
    setContent(draftNotice.content || '');
    setTemplateType(draftNotice.templateType || 'blank');
    setMoodEmoji(draftNotice.moodEmoji || null);
    setTags(Array.isArray(draftNotice.tags) ? draftNotice.tags : []);
    setImageUrl(draftNotice.imageUrl || null);
    setDraftNotice(null);
    toast.success('Restored local draft');
  }

  function handleDiscardDraft() {
    clearDiaryDraft(user?.id, selectedDate);
    setDraftNotice(null);
    setDraftSavedAt(null);
  }

  function handleNewEntry() {
    setEditingId(null);
    setSelectedDate(today);
    setTitle('');
    setContent('');
    setTemplateType('blank');
    setMoodEmoji(null);
    setTags([]);
    setTagInput('');
    setImageUrl(null);
    setDraftSavedAt(null);
    restoredForDateRef.current = null;
  }

  function handleSelectEntry(entry) {
    setEditingId(entry.id);
    setSelectedDate(entry.entry_date);
    setTitle(entry.title || '');
    setContent(entry.content || '');
    setTemplateType(entry.template_type || 'blank');
    setMoodEmoji(entry.mood_emoji || null);
    setTags(Array.isArray(entry.tags) ? entry.tags : []);
    setTagInput('');
    setImageUrl(entry.image_url || null);
    setDraftNotice(null);
    setDraftSavedAt(null);
  }

  function handleAddTag(event) {
    event?.preventDefault();
    const cleaned = normalizeDiaryTagInput(tagInput);
    if (!cleaned) return;
    if (cleaned.length > 40) {
      toast.error('Tags must be 40 characters or fewer');
      return;
    }
    if (tags.includes(cleaned)) {
      setTagInput('');
      return;
    }
    if (tags.length >= 12) {
      toast.error('You can add up to 12 tags per entry');
      return;
    }
    setTags((prev) => [...prev, cleaned]);
    setTagInput('');
  }

  function handleRemoveTag(tagToRemove) {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
  }

  async function handleThemeChange(nextTheme) {
    setThemePreset(nextTheme);
    try {
      await updatePreferences.mutateAsync({ diary: { themePreset: nextTheme } });
    } catch (err) {
      toast.error(err.message || 'Could not save paper theme');
    }
  }

  async function handleFontChange(nextFont) {
    setFontPreset(nextFont);
    try {
      await updatePreferences.mutateAsync({ diary: { fontPreset: nextFont } });
    } catch (err) {
      toast.error(err.message || 'Could not save diary font');
    }
  }

  async function handleFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Only image files are allowed');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error('Image must be 5 MB or smaller');
      return;
    }

    setUploading(true);
    try {
      const sig = await api.post('/api/diary/uploads/signature', {
        contentType: file.type,
        fileSize: file.size,
      });
      const uploaded = await api.uploadToCloudinary(sig, file);
      const verified = await api.post('/api/diary/uploads/verify', {
        public_id: uploaded.public_id,
      });
      setImageUrl(verified.asset.secure_url);
      toast.success('Photo attached');
    } catch (err) {
      toast.error(err.message || 'Could not upload photo');
    } finally {
      setUploading(false);
    }
  }

  async function handleSave(event) {
    event.preventDefault();
    if (!title.trim() && !content.trim()) {
      toast.error('Write a title or a few lines before saving');
      return;
    }

    const payload = {
      entry_date: selectedDate,
      title: title.trim(),
      content,
      template_type: templateType,
      mood_emoji: moodEmoji,
      tags,
      image_url: imageUrl,
      theme_preset: themePreset,
      font_preset: fontPreset,
    };

    try {
      if (editingId) {
        const res = await updateEntry.mutateAsync({ id: editingId, ...payload });
        handleSelectEntry(res.entry);
        toast.success('Diary entry updated');
      } else {
        const clientId = crypto.randomUUID();
        const res = await createEntry.mutateAsync({ id: clientId, ...payload });
        clearDiaryDraft(user?.id, selectedDate);
        setDraftNotice(null);
        setDraftSavedAt(null);
        handleSelectEntry(res.entry);
        toast.success('Diary entry saved');
      }
    } catch (err) {
      toast.error(err.message || 'Could not save diary entry');
    }
  }

  async function handleDelete(entryId) {
    try {
      await deleteEntry.mutateAsync(entryId);
      if (editingId === entryId) {
        handleNewEntry();
      }
      toast.success('Diary entry deleted');
    } catch (err) {
      toast.error(err.message || 'Could not delete diary entry');
    }
  }

  const isSaving = createEntry.isPending || updateEntry.isPending;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold text-[var(--text)]">Private Diary</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Visible only to you. Never shared with Circle or moderators.
          </p>
        </div>
        <Button variant="outline" onClick={handleNewEntry}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          New entry
        </Button>
      </header>

      {draftNotice && !editingId && (
        <div
          role="status"
          className="flat-panel flex flex-wrap items-center justify-between gap-3 rounded-xl border-[#F2A61D]/60 p-4"
        >
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[var(--text)]">
              Unsaved draft found for {formatReadableDate(selectedDate)}
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Saved on this device so you never lose your writing.
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button variant="outline" size="sm" onClick={handleDiscardDraft}>
              Discard
            </Button>
            <Button size="sm" onClick={handleRestoreDraft}>
              Restore draft
            </Button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Editor column */}
        <form
          onSubmit={handleSave}
          className={cn(
            'space-y-4 rounded-2xl border p-4 sm:p-6 lg:col-span-7',
            activeThemeClass,
            activeFontClass,
          )}
        >
          {/* Date & Template row */}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <Label htmlFor="diary-date" className="diary-paper-muted">
                Entry date
              </Label>
              <Input
                id="diary-date"
                name="entryDate"
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  const next = e.target.value || today;
                  setSelectedDate(next);
                  if (!editingId) restoredForDateRef.current = null;
                }}
                className="w-auto bg-white/90 text-[#14213D]"
              />
            </div>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Diary templates">
              {DIARY_TEMPLATE_OPTIONS.map((tpl) => {
                const active = templateType === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleApplyTemplate(tpl.id)}
                    className={cn(
                      'min-h-11 rounded-lg border px-3 text-xs font-semibold cursor-pointer',
                      active
                        ? 'border-[#F2A61D] bg-[#F2A61D] text-[#14213D]'
                        : 'border-current/25 bg-black/5 hover:bg-black/10',
                    )}
                  >
                    {tpl.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Paper Theme & Font Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-y border-current/15 py-3">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Paper">
              <span className="diary-paper-muted mr-1 text-xs font-semibold">Paper:</span>
              {DIARY_THEME_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={themePreset === opt.id}
                  onClick={() => handleThemeChange(opt.id)}
                  className={cn(
                    'min-h-11 rounded-lg border px-2.5 text-xs font-semibold cursor-pointer',
                    themePreset === opt.id
                      ? 'border-[#F2A61D] bg-[#F2A61D]/25'
                      : 'border-current/20 hover:bg-black/5',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Font">
              <span className="diary-paper-muted mr-1 text-xs font-semibold">Font:</span>
              {DIARY_FONT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={fontPreset === opt.id}
                  onClick={() => handleFontChange(opt.id)}
                  className={cn(
                    'min-h-11 rounded-lg border px-2.5 text-xs font-semibold cursor-pointer',
                    fontPreset === opt.id
                      ? 'border-[#F2A61D] bg-[#F2A61D]/25'
                      : 'border-current/20 hover:bg-black/5',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Title & Body */}
          <div>
            <Label htmlFor="diary-title" className="sr-only">
              Entry title
            </Label>
            <input
              id="diary-title"
              name="title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={160}
              placeholder="Give today a title…"
              className="diary-paper-input w-full bg-transparent text-xl font-bold outline-none sm:text-2xl"
            />
          </div>

          <div>
            <Label htmlFor="diary-content" className="sr-only">
              Diary content
            </Label>
            <textarea
              id="diary-content"
              name="content"
              rows={9}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              maxLength={20000}
              placeholder="Write freely. What happened, how did you feel, what matters tomorrow?"
              className="diary-paper-input min-h-[240px] w-full resize-y bg-transparent text-base outline-none"
            />
          </div>

          {/* Mood Pixel emoji picker */}
          <div className="space-y-1.5">
            <p className="diary-paper-muted text-xs font-semibold">Mood</p>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Diary mood">
              {MOOD_OPTIONS.map((m) => {
                const selected = moodEmoji === m.emoji;
                return (
                  <button
                    key={m.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setMoodEmoji((prev) => (prev === m.emoji ? null : m.emoji))}
                    className={cn(
                      'inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold cursor-pointer',
                      selected
                        ? 'border-[#F2A61D] bg-[#F2A61D] text-[#14213D]'
                        : 'border-current/20 hover:bg-black/5',
                    )}
                  >
                    <span aria-hidden="true">{m.emoji}</span>
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tags editor */}
          <div className="space-y-2">
            <p className="diary-paper-muted flex items-center gap-1 text-xs font-semibold">
              <Tag className="h-3.5 w-3.5" aria-hidden="true" />
              Tags
            </p>
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex min-h-9 items-center gap-1 rounded-full border border-current/25 px-2.5 text-xs font-semibold"
                >
                  #{tag}
                  <button
                    type="button"
                    onClick={() => handleRemoveTag(tag)}
                    aria-label={`Remove tag ${tag}`}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-full hover:bg-black/10 cursor-pointer"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <Input
                id="diary-tag-input"
                name="tag"
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddTag();
                  }
                }}
                placeholder="Add tag e.g. travel, friends"
                aria-label="Add tag"
                className="bg-white/90 text-[#14213D]"
              />
              <Button
                type="button"
                variant="outline"
                className="diary-paper-outline-btn"
                onClick={handleAddTag}
              >
                Add
              </Button>
            </div>
          </div>

          {/* Photo attachment */}
          <div className="space-y-2">
            <input
              ref={fileInputRef}
              id="diary-photo-file"
              name="diaryPhoto"
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            {imageUrl ? (
              <div className="relative overflow-hidden rounded-xl border border-current/20">
                <img
                  src={imageUrl}
                  alt="Diary attachment"
                  className="max-h-64 w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setImageUrl(null)}
                  aria-label="Remove attached photo"
                  className="absolute top-2 right-2 flex h-11 w-11 items-center justify-center rounded-full bg-black/65 text-white hover:bg-black/80 cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <Button
                type="button"
                variant="outline"
                className="diary-paper-outline-btn"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                {uploading ? 'Uploading photo…' : 'Attach photo (max 5 MB)'}
              </Button>
            )}
          </div>

          {/* Save row */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-current/15 pt-4">
            <p className="diary-paper-muted text-xs">
              {editingId
                ? 'Editing saved entry'
                : draftSavedAt
                  ? `Draft auto-saved locally at ${draftSavedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                  : 'Local draft auto-saves as you type'}
            </p>
            <div className="flex gap-2">
              {editingId && (
                <Button
                  type="button"
                  variant="destructive"
                  disabled={deleteEntry.isPending}
                  onClick={() => handleDelete(editingId)}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  Delete
                </Button>
              )}
              <Button type="submit" disabled={isSaving || uploading}>
                {isSaving ? 'Saving…' : editingId ? 'Update entry' : 'Save entry'}
              </Button>
            </div>
          </div>
        </form>

        {/* Entries list & filters */}
        <aside className="space-y-4 lg:col-span-5">
          <div className="flat-panel space-y-3 rounded-2xl p-4">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <Input
                id="diary-search"
                name="diarySearch"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search titles, text, or tags…"
                aria-label="Search diary entries"
                className="pl-9"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label htmlFor="diary-filter-month">Month</Label>
                <Input
                  id="diary-filter-month"
                  name="filterMonth"
                  type="month"
                  value={filterMonth}
                  disabled={Boolean(filterDate)}
                  onChange={(e) => setFilterMonth(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="diary-filter-date">Exact date</Label>
                <Input
                  id="diary-filter-date"
                  name="filterDate"
                  type="date"
                  value={filterDate}
                  onChange={(e) => setFilterDate(e.target.value)}
                />
              </div>
            </div>

            {(filterDate || searchInput) && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setFilterDate('');
                  setSearchInput('');
                }}
              >
                Clear filters
              </Button>
            )}
          </div>

          {entriesQuery.isLoading ? (
            <ListPageSkeleton />
          ) : entriesQuery.isError ? (
            <ErrorState
              message={entriesQuery.error?.message || 'Could not load diary entries'}
              onRetry={() => entriesQuery.refetch()}
            />
          ) : entries.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No diary entries yet"
              description={
                debouncedQ || filterDate
                  ? 'No entries match your current filter.'
                  : 'Write your first private note for this month.'
              }
            />
          ) : (
            <div className="space-y-2.5">
              {entries.map((entry) => {
                const isSelected = editingId === entry.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => handleSelectEntry(entry)}
                    className={cn(
                      'flat-panel w-full rounded-xl p-4 text-left transition-colors cursor-pointer',
                      isSelected
                        ? 'border-[#F2A61D] ring-1 ring-[#F2A61D]/40'
                        : 'hover:bg-[var(--surface-muted)]',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--text-muted)]">
                          {formatReadableDate(entry.entry_date)}
                        </p>
                        <h3 className="mt-0.5 truncate font-display text-base font-semibold text-[var(--text)]">
                          {entry.title || 'Untitled entry'}
                        </h3>
                      </div>
                      {entry.mood_emoji && (
                        <span className="shrink-0 text-lg" aria-hidden="true">
                          {entry.mood_emoji}
                        </span>
                      )}
                    </div>
                    {entry.content && (
                      <p className="mt-1.5 line-clamp-2 text-sm text-[var(--text-muted)]">
                        {entry.content}
                      </p>
                    )}
                    {Array.isArray(entry.tags) && entry.tags.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {entry.tags.map((t) => (
                          <span
                            key={t}
                            className="rounded-full bg-[var(--surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]"
                          >
                            #{t}
                          </span>
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}

              {entriesQuery.hasNextPage && (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={entriesQuery.isFetchingNextPage}
                  onClick={() => entriesQuery.fetchNextPage()}
                >
                  {entriesQuery.isFetchingNextPage ? 'Loading more…' : 'Load more'}
                </Button>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
