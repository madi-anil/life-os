import { useEffect, useMemo, useState } from 'react';
import { Check, Luggage, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { WARDROBE_OCCASIONS, generatePackingList } from '@life-os/shared';
import { Button, Card, Input, Label, Select, Skeleton } from '../ui/primitives.jsx';
import { EmptyState } from '../states/States.jsx';
import { WardrobeItemThumb } from './ClosetTab.jsx';
import {
  OCCASION_LABELS,
  WEATHER_OPTIONS,
  useCreateWardrobePackingList,
  useDeleteWardrobePackingList,
  useUpdateWardrobePackingList,
  useWardrobePackingLists,
} from '../../hooks/useWardrobeQueries.js';
import { cn } from '../../lib/utils.js';

export function TripPackerTab({ user, items = [] }) {
  const listsQuery = useWardrobePackingLists();
  const createList = useCreateWardrobePackingList();
  const updateList = useUpdateWardrobePackingList();
  const deleteList = useDeleteWardrobePackingList();

  const [title, setTitle] = useState('');
  const [days, setDays] = useState('4');
  const [weather, setWeather] = useState('mild');
  const [occasions, setOccasions] = useState(['casual', 'travel']);
  const [activeListId, setActiveListId] = useState(null);
  const [customEntry, setCustomEntry] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const lists = useMemo(
    () => (Array.isArray(listsQuery.data?.packing_lists) ? listsQuery.data.packing_lists : []),
    [listsQuery.data],
  );

  const itemsById = useMemo(() => {
    const map = new Map();
    for (const item of items) map.set(Number(item.id), item);
    return map;
  }, [items]);

  useEffect(() => {
    if (lists.length === 0) {
      setActiveListId(null);
      return;
    }
    if (!activeListId || !lists.some((l) => l.id === activeListId)) {
      setActiveListId(lists[0].id);
    }
  }, [lists, activeListId]);

  const activeList = useMemo(
    () => lists.find((l) => l.id === activeListId) || null,
    [lists, activeListId],
  );

  function toggleOccasion(occ) {
    setOccasions((prev) =>
      prev.includes(occ) ? (prev.length > 1 ? prev.filter((o) => o !== occ) : prev) : [...prev, occ],
    );
  }

  async function handleGenerateTrip(e) {
    e.preventDefault();
    const tripTitle = title.trim();
    if (!tripTitle) {
      toast.error('Enter a trip name.');
      return;
    }

    const numDays = Math.min(30, Math.max(1, Math.round(Number(days) || 4)));
    const generated = generatePackingList(items, {
      days: numDays,
      weather,
      occasions,
    });

    const entries = [
      ...generated.items.map((item) => ({
        item_id: Number(item.id),
        name: item.name,
        category: item.category,
        packed: false,
        kind: 'wardrobe',
      })),
      ...generated.essentialsChecklist.map((label) => ({
        name: label,
        packed: false,
        kind: 'essential',
      })),
    ];

    try {
      const res = await createList.mutateAsync({
        title: tripTitle,
        days: numDays,
        weather,
        items: entries,
      });
      if (res?.packing_list?.id) {
        setActiveListId(res.packing_list.id);
      }
      setTitle('');
      toast.success(
        `Created packing list with ${generated.items.length} closet pieces and ${generated.essentialsChecklist.length} essentials.`,
      );
    } catch (err) {
      toast.error(err?.message || 'Could not create packing list.');
    }
  }

  function sanitizePackingEntries(entries) {
    return entries.map((entry) => {
      if (typeof entry === 'string') {
        return { name: entry, packed: false, kind: 'essential' };
      }
      if (entry && typeof entry === 'object' && entry.item_id !== undefined) {
        if (!itemsById.has(Number(entry.item_id))) {
          const { item_id: _stale, ...rest } = entry;
          return rest;
        }
      }
      return entry;
    });
  }

  function handleToggleEntry(index) {
    if (!activeList) return;
    const current = Array.isArray(activeList.items) ? activeList.items : [];
    const next = sanitizePackingEntries(
      current.map((entry, idx) => {
        if (idx !== index) return entry;
        if (typeof entry === 'string') {
          return { name: entry, packed: true, kind: 'essential' };
        }
        return { ...entry, packed: !entry.packed };
      }),
    );
    updateList.mutate({ id: activeList.id, items: next });
  }

  function handleAddCustomEntry(e) {
    e.preventDefault();
    if (!activeList) return;
    const label = customEntry.trim();
    if (!label) return;
    const current = Array.isArray(activeList.items) ? activeList.items : [];
    const next = sanitizePackingEntries([
      ...current,
      { name: label, packed: false, kind: 'essential' },
    ]);
    updateList.mutate(
      { id: activeList.id, items: next },
      {
        onSuccess() {
          setCustomEntry('');
        },
      },
    );
  }

  async function handleDeleteTrip(list) {
    try {
      await deleteList.mutateAsync(list.id);
      setConfirmDeleteId(null);
      toast.success(`Deleted "${list.title}".`);
    } catch (err) {
      toast.error(err?.message || 'Could not delete packing list.');
    }
  }

  const normalizedEntries = useMemo(() => {
    const raw = Array.isArray(activeList?.items) ? activeList.items : [];
    return raw.map((entry, index) => ({
      index,
      item_id: entry?.item_id ? Number(entry.item_id) : null,
      name: typeof entry === 'string' ? entry : entry?.name || 'Item',
      packed: Boolean(typeof entry === 'object' && entry?.packed),
      kind: typeof entry === 'object' && entry?.kind === 'wardrobe' ? 'wardrobe' : 'essential',
    }));
  }, [activeList]);

  const wardrobeEntries = normalizedEntries.filter((e) => e.kind === 'wardrobe');
  const essentialEntries = normalizedEntries.filter((e) => e.kind !== 'wardrobe');
  const packedCount = normalizedEntries.filter((e) => e.packed).length;
  const totalCount = normalizedEntries.length;
  const progressPct = totalCount > 0 ? Math.round((packedCount / totalCount) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* Generator Card */}
      <Card className="frosted-card p-4 sm:p-5 space-y-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-[var(--text)]">Trip Packer</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Generate a mix-and-match capsule from your real closet and check off items as you pack.
          </p>
        </div>

        <form onSubmit={handleGenerateTrip} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <Label htmlFor="trip-title">Trip Name</Label>
              <Input
                id="trip-title"
                required
                value={title}
                placeholder="e.g. Goa Weekend"
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="trip-days">Days (1–30)</Label>
              <Input
                id="trip-days"
                type="number"
                min="1"
                max="30"
                value={days}
                onChange={(e) => setDays(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="trip-weather">Weather</Label>
              <Select
                id="trip-weather"
                value={weather}
                onValueChange={setWeather}
                options={WEATHER_OPTIONS}
              />
            </div>
          </div>

          <div>
            <Label className="mb-1.5 text-xs">Occasions</Label>
            <div className="flex flex-wrap gap-1.5">
              {WARDROBE_OCCASIONS.map((occ) => {
                const active = occasions.includes(occ);
                return (
                  <button
                    key={occ}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleOccasion(occ)}
                    className={cn(
                      'min-h-11 rounded-full border px-3 text-xs font-medium cursor-pointer',
                      active
                        ? 'border-[#F2A61D] bg-[#F2A61D]/20 text-[var(--text)]'
                        : 'border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-muted)]',
                    )}
                  >
                    {OCCASION_LABELS[occ] || occ}
                  </button>
                );
              })}
            </div>
          </div>

          <Button type="submit" disabled={createList.isPending}>
            <Luggage className="h-4 w-4" aria-hidden="true" />
            {createList.isPending ? 'Generating…' : 'Generate Capsule Checklist'}
          </Button>
        </form>
      </Card>

      {/* Saved Trips Selector + Active Checklist */}
      {listsQuery.isLoading ? (
        <Skeleton className="h-56 w-full rounded-2xl" />
      ) : lists.length === 0 ? (
        <EmptyState
          icon={Luggage}
          title="No packing lists yet"
          description="Create your first trip capsule above — checklists are saved privately so you can pack over time."
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {lists.map((list) => {
              const listEntries = Array.isArray(list.items) ? list.items : [];
              const listPacked = listEntries.filter((e) => typeof e === 'object' && e?.packed).length;
              const active = list.id === activeListId;
              return (
                <button
                  key={list.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setActiveListId(list.id)}
                  className={cn(
                    'flex min-h-11 items-center gap-2 rounded-xl border px-3.5 py-2 text-left text-xs font-semibold transition-colors cursor-pointer',
                    active
                      ? 'border-[#F2A61D] bg-[#F2A61D] text-[var(--text)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-muted)]',
                  )}
                >
                  <span className="truncate max-w-[160px]">{list.title}</span>
                  <span className="rounded-full bg-black/10 px-2 py-0.5 text-[11px]">
                    {listPacked}/{listEntries.length}
                  </span>
                </button>
              );
            })}
          </div>

          {activeList && (
            <Card className="frosted-card p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg font-semibold text-[var(--text)]">
                    {activeList.title}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] capitalize">
                    {activeList.days} {activeList.days === 1 ? 'day' : 'days'} •{' '}
                    {activeList.weather} weather
                  </p>
                </div>
                {confirmDeleteId === activeList.id ? (
                  <div className="flex gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setConfirmDeleteId(null)}
                    >
                      Keep
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={() => handleDeleteTrip(activeList)}
                    >
                      Confirm Delete
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-[var(--rose-text)]"
                    onClick={() => setConfirmDeleteId(activeList.id)}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Delete
                  </Button>
                )}
              </div>

              {/* Progress bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span className="text-[var(--text)]">
                    {packedCount} of {totalCount} packed
                  </span>
                  <span className="text-[var(--text-muted)]">{progressPct}%</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                  <div
                    className="h-full rounded-full bg-[#2F9E74] transition-[width] duration-200"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              {wardrobeEntries.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    From Your Closet ({wardrobeEntries.length})
                  </h4>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {wardrobeEntries.map((entry) => {
                      const item = entry.item_id ? itemsById.get(entry.item_id) : null;
                      return (
                        <button
                          key={`${entry.index}-${entry.name}`}
                          type="button"
                          role="checkbox"
                          aria-checked={entry.packed}
                          onClick={() => handleToggleEntry(entry.index)}
                          className={cn(
                            'flex min-h-14 w-full items-center gap-3 rounded-xl border p-2.5 text-left transition-colors cursor-pointer',
                            entry.packed
                              ? 'border-[#2F9E74]/50 bg-[#2F9E74]/10'
                              : 'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)]',
                          )}
                        >
                          <span
                            className={cn(
                              'flex h-6 w-6 shrink-0 items-center justify-center rounded-md border',
                              entry.packed
                                ? 'border-[#2F9E74] bg-[#2F9E74] text-white'
                                : 'border-[var(--border)] bg-[var(--surface)]',
                            )}
                          >
                            {entry.packed && <Check className="h-4 w-4" aria-hidden="true" />}
                          </span>
                          {item && (
                            <WardrobeItemThumb
                              userId={user?.id}
                              item={item}
                              sizeClass="h-10 w-10"
                              iconClass="h-4 w-4"
                            />
                          )}
                          <span
                            className={cn(
                              'min-w-0 flex-1 truncate text-sm font-medium',
                              entry.packed
                                ? 'text-[var(--text-muted)] line-through'
                                : 'text-[var(--text)]',
                            )}
                          >
                            {entry.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Essentials ({essentialEntries.length})
                </h4>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {essentialEntries.map((entry) => (
                    <button
                      key={`${entry.index}-${entry.name}`}
                      type="button"
                      role="checkbox"
                      aria-checked={entry.packed}
                      onClick={() => handleToggleEntry(entry.index)}
                      className={cn(
                        'flex min-h-11 w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer',
                        entry.packed
                          ? 'border-[#2F9E74]/50 bg-[#2F9E74]/10'
                          : 'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)]',
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-5 w-5 shrink-0 items-center justify-center rounded-md border',
                          entry.packed
                            ? 'border-[#2F9E74] bg-[#2F9E74] text-white'
                            : 'border-[var(--border)] bg-[var(--surface)]',
                        )}
                      >
                        {entry.packed && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                      </span>
                      <span
                        className={cn(
                          'min-w-0 flex-1 truncate text-sm',
                          entry.packed
                            ? 'text-[var(--text-muted)] line-through'
                            : 'text-[var(--text)]',
                        )}
                      >
                        {entry.name}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <form
                onSubmit={handleAddCustomEntry}
                className="flex flex-col gap-2 border-t border-[var(--border)] pt-3 sm:flex-row"
              >
                <Input
                  value={customEntry}
                  onChange={(e) => setCustomEntry(e.target.value)}
                  placeholder="Add a custom essential (e.g. Travel steamer)"
                  aria-label="Add custom checklist item"
                  className="flex-1 min-w-0"
                />
                <Button type="submit" variant="secondary" className="shrink-0">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add Item
                </Button>
              </form>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
