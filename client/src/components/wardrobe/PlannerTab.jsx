import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, CheckCircle2, CloudRain, Snowflake, Sun, Trash2, Wind } from 'lucide-react';
import { toast } from 'sonner';
import { addDaysToDateString, todayInTz } from '@life-os/shared';
import { Button, Card, Label, Select, Skeleton } from '../ui/primitives.jsx';
import { EmptyState } from '../states/States.jsx';
import { WardrobeItemThumb } from './ClosetTab.jsx';
import {
  WEATHER_OPTIONS,
  useDeleteWardrobePlan,
  useUpsertWardrobePlan,
  useWardrobePlans,
  useWearWardrobeItem,
  useWearWardrobeOutfit,
} from '../../hooks/useWardrobeQueries.js';
import { cn } from '../../lib/utils.js';

const WEATHER_ICON_MAP = {
  hot: Sun,
  rainy: CloudRain,
  cool: Snowflake,
  mild: Wind,
};

function formatDayChip(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return {
    weekday: new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', weekday: 'short' }).format(dt),
    dayNum: String(d),
    longLabel: new Intl.DateTimeFormat('en-IN', {
      timeZone: 'UTC',
      weekday: 'long',
      day: 'numeric',
      month: 'short',
    }).format(dt),
  };
}

export function PlannerTab({ user, items = [], outfits = [] }) {
  const today = todayInTz(new Date(), 'Asia/Kolkata');
  const dates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysToDateString(today, i)),
    [today],
  );
  const fromDate = dates[0];
  const toDate = dates[dates.length - 1];

  const plansQuery = useWardrobePlans({ from: fromDate, to: toDate });
  const upsertPlan = useUpsertWardrobePlan();
  const deletePlan = useDeleteWardrobePlan();
  const wearOutfit = useWearWardrobeOutfit();
  const wearItem = useWearWardrobeItem();

  const [selectedDate, setSelectedDate] = useState(today);
  const [weatherTag, setWeatherTag] = useState('mild');
  const [selectedOutfitId, setSelectedOutfitId] = useState('none');
  const [selectedItemIds, setSelectedItemIds] = useState([]);
  const [markingDate, setMarkingDate] = useState(null);

  const itemsById = useMemo(() => {
    const map = new Map();
    for (const item of items) map.set(Number(item.id), item);
    return map;
  }, [items]);

  const outfitsById = useMemo(() => {
    const map = new Map();
    for (const outfit of outfits) map.set(Number(outfit.id), outfit);
    return map;
  }, [outfits]);

  const plansByDate = useMemo(() => {
    const map = new Map();
    const list = Array.isArray(plansQuery.data?.plans) ? plansQuery.data.plans : [];
    for (const plan of list) {
      map.set(String(plan.plan_date).slice(0, 10), plan);
    }
    return map;
  }, [plansQuery.data]);

  const activePlan = plansByDate.get(selectedDate) || null;

  useEffect(() => {
    if (activePlan) {
      setWeatherTag(activePlan.weather_tag || 'mild');
      setSelectedOutfitId(activePlan.outfit_id ? String(activePlan.outfit_id) : 'none');
      setSelectedItemIds(
        Array.isArray(activePlan.item_ids) ? activePlan.item_ids.map(Number) : [],
      );
    } else {
      setWeatherTag('mild');
      setSelectedOutfitId('none');
      setSelectedItemIds([]);
    }
  }, [selectedDate, activePlan]);

  const outfitSelectOptions = useMemo(
    () => [
      { value: 'none', label: 'No saved look (custom pieces)' },
      ...outfits.map((outfit) => ({ value: String(outfit.id), label: outfit.name })),
    ],
    [outfits],
  );

  function toggleItem(itemId) {
    const id = Number(itemId);
    setSelectedItemIds((prev) =>
      prev.includes(id) ? prev.filter((entry) => entry !== id) : prev.length < 12 ? [...prev, id] : prev,
    );
  }

  async function handleSavePlan() {
    const outfitId = selectedOutfitId === 'none' ? null : Number(selectedOutfitId);
    try {
      await upsertPlan.mutateAsync({
        plan_date: selectedDate,
        outfit_id: outfitId,
        item_ids: selectedItemIds,
        weather_tag: weatherTag,
        worn: Boolean(activePlan?.worn),
      });
      toast.success(`Saved outfit plan for ${formatDayChip(selectedDate).longLabel}.`);
    } catch (err) {
      toast.error(err?.message || 'Could not save day plan.');
    }
  }

  async function handleMarkWorn(dateStr, planObj) {
    if (!planObj) return;
    if (planObj.worn) {
      toast.success('Already marked as worn.');
      return;
    }

    setMarkingDate(dateStr);
    try {
      await upsertPlan.mutateAsync({
        plan_date: dateStr,
        outfit_id: planObj.outfit_id ?? null,
        item_ids: Array.isArray(planObj.item_ids) ? planObj.item_ids.map(Number) : [],
        weather_tag: planObj.weather_tag || 'mild',
        worn: true,
      });

      const outfitItemIds = new Set();
      if (planObj.outfit_id && outfitsById.has(Number(planObj.outfit_id))) {
        await wearOutfit.mutateAsync(Number(planObj.outfit_id));
        const outfit = outfitsById.get(Number(planObj.outfit_id));
        for (const id of outfit?.item_ids || []) outfitItemIds.add(Number(id));
      }

      const extraIds = (Array.isArray(planObj.item_ids) ? planObj.item_ids : [])
        .map(Number)
        .filter((id) => Number.isFinite(id) && !outfitItemIds.has(id));
      if (extraIds.length > 0) {
        await Promise.all(extraIds.map((id) => wearItem.mutateAsync(id)));
      }

      toast.success(`Marked worn for ${formatDayChip(dateStr).longLabel}.`);
    } catch (err) {
      toast.error(err?.message || 'Could not mark plan as worn.');
    } finally {
      setMarkingDate(null);
    }
  }

  async function handleClearPlan(dateStr) {
    try {
      await deletePlan.mutateAsync(dateStr);
      toast.success('Cleared day plan.');
    } catch (err) {
      toast.error(err?.message || 'Could not clear day plan.');
    }
  }

  function resolvePlanItems(plan) {
    if (!plan) return [];
    const ids = [];
    const seen = new Set();
    if (plan.outfit_id && outfitsById.has(Number(plan.outfit_id))) {
      for (const id of outfitsById.get(Number(plan.outfit_id)).item_ids || []) {
        const n = Number(id);
        if (!seen.has(n)) {
          seen.add(n);
          ids.push(n);
        }
      }
    }
    for (const id of plan.item_ids || []) {
      const n = Number(id);
      if (!seen.has(n)) {
        seen.add(n);
        ids.push(n);
      }
    }
    return ids.map((id) => itemsById.get(id)).filter(Boolean);
  }

  const activeChip = formatDayChip(selectedDate);
  const canSaveDraft = selectedOutfitId !== 'none' || selectedItemIds.length > 0;

  return (
    <div className="space-y-5">
      {/* 7-Day Rolling Strip */}
      <Card className="frosted-card p-3 sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-[var(--text)]">
            7-Day Outfit Planner
          </h2>
          <span className="text-xs text-[var(--text-muted)]">IST rolling week</span>
        </div>

        <div
          role="group"
          aria-label="Select a day in the next 7 days"
          className="grid grid-cols-7 gap-1 sm:gap-2"
        >
          {dates.map((dateStr, idx) => {
            const chip = formatDayChip(dateStr);
            const plan = plansByDate.get(dateStr);
            const isSelected = dateStr === selectedDate;
            const hasPlan = Boolean(plan && (plan.outfit_id || (plan.item_ids || []).length > 0));
            return (
              <button
                key={dateStr}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedDate(dateStr)}
                className={cn(
                  'flex min-h-14 min-w-0 flex-col items-center justify-center rounded-xl border px-1 py-1.5 text-center transition-colors cursor-pointer',
                  isSelected
                    ? 'border-[#F2A61D] bg-[#F2A61D] text-[var(--text)]'
                    : 'border-[var(--border)] bg-[var(--surface-muted)]/60 text-[var(--text)] hover:bg-[var(--surface-muted)]',
                )}
              >
                <span className="text-[10px] font-medium uppercase">
                  {idx === 0 ? 'Today' : chip.weekday}
                </span>
                <span className="font-display text-sm font-bold leading-tight">{chip.dayNum}</span>
                <span className="mt-0.5 flex h-2 items-center justify-center">
                  {plan?.worn ? (
                    <span
                      className="h-2 w-2 rounded-full bg-[#2F9E74]"
                      aria-label="Worn"
                    />
                  ) : hasPlan ? (
                    <span
                      className={cn(
                        'h-1.5 w-1.5 rounded-full',
                        isSelected ? 'bg-[var(--text)]' : 'bg-[#F2A61D]',
                      )}
                      aria-label="Planned"
                    />
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Active Day Editor */}
      <Card className="frosted-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-semibold text-[var(--text)]">
              {selectedDate === today ? `Today • ${activeChip.longLabel}` : activeChip.longLabel}
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Assign a saved look or pick individual pieces and tag the weather.
            </p>
          </div>
          {activePlan?.worn && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#2F9E74]/15 px-3 py-1 text-xs font-semibold text-[var(--leaf-text)]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Worn
            </span>
          )}
        </div>

        {/* Weather tag pills */}
        <div>
          <Label className="mb-1.5 text-xs">Weather tag</Label>
          <div className="flex flex-wrap gap-2">
            {WEATHER_OPTIONS.map((opt) => {
              const Icon = WEATHER_ICON_MAP[opt.value] || Wind;
              const active = weatherTag === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setWeatherTag(opt.value)}
                  className={cn(
                    'inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors cursor-pointer',
                    active
                      ? 'border-[#F2A61D] bg-[#F2A61D]/20 text-[var(--text)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:bg-[var(--surface-muted)]',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <Label htmlFor="planner-saved-look" className="text-xs">
            Saved Look
          </Label>
          <Select
            id="planner-saved-look"
            value={selectedOutfitId}
            onValueChange={setSelectedOutfitId}
            options={outfitSelectOptions}
          />
        </div>

        {/* Extra/Custom Pieces */}
        <div className="space-y-2">
          <Label className="text-xs">
            Add Individual Pieces ({selectedItemIds.length}/12 selected)
          </Label>
          {items.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              Add items in Your Closet to assign them here.
            </p>
          ) : (
            <div className="flex max-h-52 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-2">
              {items.map((item) => {
                const selected = selectedItemIds.includes(Number(item.id));
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleItem(item.id)}
                    className={cn(
                      'inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors cursor-pointer',
                      selected
                        ? 'border-[#2F9E74] bg-[#2F9E74]/18 text-[var(--text)]'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]',
                    )}
                  >
                    {selected && <Check className="h-3.5 w-3.5 text-[var(--leaf-text)]" aria-hidden="true" />}
                    <span className="max-w-[160px] truncate">{item.name}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3">
          <Button
            type="button"
            disabled={upsertPlan.isPending || (!canSaveDraft && !activePlan)}
            onClick={handleSavePlan}
          >
            {upsertPlan.isPending ? 'Saving…' : 'Save Day Plan'}
          </Button>
          {activePlan && (
            <>
              <Button
                type="button"
                variant="leaf"
                className="text-white"
                disabled={activePlan.worn || markingDate === selectedDate}
                onClick={() => handleMarkWorn(selectedDate, activePlan)}
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                {activePlan.worn
                  ? 'Already Worn'
                  : markingDate === selectedDate
                    ? 'Marking…'
                    : 'Mark Worn'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="text-[var(--rose-text)]"
                disabled={deletePlan.isPending}
                onClick={() => handleClearPlan(selectedDate)}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Clear
              </Button>
            </>
          )}
        </div>
      </Card>

      {/* Week Overview Cards */}
      <section className="space-y-3">
        <h3 className="font-display text-lg font-semibold text-[var(--text)]">Week Overview</h3>
        {plansQuery.isLoading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-28 w-full rounded-2xl" />
            ))}
          </div>
        ) : dates.every((d) => !plansByDate.has(d)) ? (
          <EmptyState
            icon={CalendarDays}
            title="Nothing planned for this week yet"
            description="Pick a day above, choose a weather tag, and assign a saved look or pieces."
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {dates.map((dateStr) => {
              const plan = plansByDate.get(dateStr);
              const chip = formatDayChip(dateStr);
              const resolved = resolvePlanItems(plan);
              const outfit = plan?.outfit_id ? outfitsById.get(Number(plan.outfit_id)) : null;
              const WeatherIcon = WEATHER_ICON_MAP[plan?.weather_tag] || Wind;

              return (
                <article
                  key={dateStr}
                  className={cn(
                    'flat-panel flex min-w-0 flex-col rounded-2xl p-3.5 space-y-2.5',
                    dateStr === selectedDate && 'ring-2 ring-[#F2A61D]/60',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedDate(dateStr)}
                      className="min-h-11 text-left font-display text-sm font-semibold text-[var(--text)] hover:underline cursor-pointer"
                    >
                      {dateStr === today ? 'Today' : chip.weekday} • {chip.dayNum}
                    </button>
                    {plan?.weather_tag && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-muted)] px-2.5 py-1 text-[11px] font-medium capitalize text-[var(--text-muted)]">
                        <WeatherIcon className="h-3 w-3" aria-hidden="true" />
                        {plan.weather_tag}
                      </span>
                    )}
                  </div>

                  {plan ? (
                    <>
                      {outfit && (
                        <p className="truncate text-xs font-semibold text-[var(--text)]">
                          {outfit.name}
                        </p>
                      )}
                      {resolved.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {resolved.slice(0, 4).map((item) => (
                            <WardrobeItemThumb
                              key={item.id}
                              userId={user?.id}
                              item={item}
                              sizeClass="h-11 w-11"
                              iconClass="h-4 w-4"
                            />
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-[var(--text-muted)]">No pieces linked</p>
                      )}

                      <div className="mt-auto pt-1">
                        {plan.worn ? (
                          <span className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-[var(--leaf-text)]">
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            Worn
                          </span>
                        ) : (
                          <Button
                            type="button"
                            variant="leaf"
                            size="sm"
                            className="w-full text-white"
                            disabled={markingDate === dateStr}
                            onClick={() => handleMarkWorn(dateStr, plan)}
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            Mark Worn
                          </Button>
                        )}
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-[var(--text-muted)]">Open day — tap date to plan.</p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
