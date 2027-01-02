import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  Shuffle,
  Sparkles,
  Timer,
  Trash2,
  Utensils,
} from 'lucide-react';
import {
  PLANNER_AREAS,
  PLANNER_DAY_NAMES,
  PLANNER_MEAL_SLOTS,
  PLANNER_SPLIT_KEYS,
  addDaysToDateString,
  filterFoodByDiet,
} from '@life-os/shared';
import {
  useAutoPlanFood,
  useCreateLaterItem,
  useCreatePlannerBlock,
  useDeleteLaterItem,
  useDeletePlannerBlock,
  useDeleteShoppingItem,
  usePlannerFood,
  usePlannerWeek,
  usePlannerWorkouts,
  useSavePlannerMeal,
  useSaveWorkoutLog,
  useSaveWorkoutSplit,
  useToggleLaterItem,
  useToggleShoppingItem,
  useUpdatePlannerBlock,
  useUpdatePlannerPrefs,
  useUpsertShoppingItem,
} from '../../hooks/usePlannerQueries.js';
import { playPlannerChime } from '../../lib/plannerSound.js';

function formatMin(totalMin) {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  const suffix = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${m ? `:${String(m).padStart(2, '0')}` : ''}${suffix}`;
}

export function PlannerWeek({ bootstrap, soundEnabled }) {
  const initialWeekStart = bootstrap?.weekStart || '2027-01-04';
  const dayOff = bootstrap?.preferences?.day_off ?? 6;
  const [weekStart, setWeekStart] = useState(initialWeekStart);

  const { data } = usePlannerWeek(weekStart);
  const createBlock = useCreatePlannerBlock();
  const updateBlock = useUpdatePlannerBlock();
  const deleteBlock = useDeletePlannerBlock();
  const createLater = useCreateLaterItem();
  const toggleLater = useToggleLaterItem();
  const deleteLater = useDeleteLaterItem();

  const [title, setTitle] = useState('');
  const [dayIndex, setDayIndex] = useState(0);
  const [startTime, setStartTime] = useState('09:00');
  const [durationMin, setDurationMin] = useState(60);
  const [areaKey, setAreaKey] = useState('hop');
  const [isRecurring, setIsRecurring] = useState(false);
  const [laterText, setLaterText] = useState('');

  const blocks = data?.blocks || [];
  const later = data?.later || [];
  const weekDates = data?.weekDates || Array.from({ length: 7 }, (_, i) => addDaysToDateString(weekStart, i));

  function handleAddBlock(e) {
    e.preventDefault();
    if (!title.trim()) return;
    const [hh, mm] = startTime.split(':').map(Number);
    const startMin = Math.max(360, Math.min(1380, hh * 60 + (mm || 0)));
    createBlock.mutate({
      week_start: isRecurring ? null : weekStart,
      title: title.trim(),
      day_index: Number(dayIndex),
      start_min: startMin,
      duration_min: Number(durationMin) || 60,
      area_key: areaKey,
      is_recurring: isRecurring,
      recurrence_days: isRecurring ? [Number(dayIndex)] : [],
    });
    playPlannerChime(soundEnabled, 'done');
    setTitle('');
  }

  function handleAddLater(e) {
    e.preventDefault();
    if (!laterText.trim()) return;
    createLater.mutate(laterText.trim());
    playPlannerChime(soundEnabled, 'tap');
    setLaterText('');
  }

  function isBlockDone(block) {
    if (block.is_recurring) {
      return Boolean(block.done_weeks?.[weekStart]);
    }
    return Boolean(block.is_done);
  }

  function handleToggleBlock(block) {
    const nextDone = !isBlockDone(block);
    playPlannerChime(soundEnabled, nextDone ? 'done' : 'tap');
    if (block.is_recurring) {
      updateBlock.mutate({ id: block.id, week_key: weekStart, week_done: nextDone });
    } else {
      updateBlock.mutate({ id: block.id, is_done: nextDone });
    }
  }

  const areaColor = (key) => PLANNER_AREAS.find((a) => a.key === key)?.color || '#94a3b8';

  return (
    <div className="space-y-4">
      <div className="pw-glass p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold">Week of {weekStart}</h2>
            <p className="pw-muted text-xs">Day off highlighted: {PLANNER_DAY_NAMES[dayOff]}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setWeekStart(addDaysToDateString(weekStart, -7))}
              className="pw-ghost flex h-9 w-9 items-center justify-center cursor-pointer"
              aria-label="Previous week"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setWeekStart(initialWeekStart)}
              className="pw-ghost min-h-9 px-3 text-xs font-semibold cursor-pointer"
            >
              This week
            </button>
            <button
              type="button"
              onClick={() => setWeekStart(addDaysToDateString(weekStart, 7))}
              className="pw-ghost flex h-9 w-9 items-center justify-center cursor-pointer"
              aria-label="Next week"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <form onSubmit={handleAddBlock} className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Add time block..."
            maxLength={160}
            className="pw-input min-h-10 px-3 text-sm sm:col-span-2"
          />
          <select
            value={dayIndex}
            onChange={(e) => setDayIndex(Number(e.target.value))}
            className="pw-input min-h-10 px-2.5 text-sm"
            aria-label="Day of week"
          >
            {PLANNER_DAY_NAMES.map((d, i) => (
              <option key={d} value={i} className="text-slate-900">
                {d}
              </option>
            ))}
          </select>
          <input
            type="time"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            className="pw-input min-h-10 px-2.5 text-sm"
            aria-label="Start time"
          />
          <div className="flex gap-1.5">
            <select
              value={durationMin}
              onChange={(e) => setDurationMin(Number(e.target.value))}
              className="pw-input min-h-10 w-20 px-2 text-xs"
              aria-label="Duration minutes"
            >
              {[30, 45, 60, 90, 120].map((m) => (
                <option key={m} value={m} className="text-slate-900">
                  {m}m
                </option>
              ))}
            </select>
            <select
              value={areaKey}
              onChange={(e) => setAreaKey(e.target.value)}
              className="pw-input min-h-10 flex-1 px-2 text-xs"
              aria-label="Life area"
            >
              {PLANNER_AREAS.map((a) => (
                <option key={a.key} value={a.key} className="text-slate-900">
                  {a.label}
                </option>
              ))}
              <option value="other" className="text-slate-900">Other</option>
            </select>
          </div>
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-xs pw-muted cursor-pointer">
              <input
                type="checkbox"
                checked={isRecurring}
                onChange={(e) => setIsRecurring(e.target.checked)}
              />
              Repeat
            </label>
            <button type="submit" className="pw-btn flex min-h-10 items-center gap-1 px-3 text-sm cursor-pointer">
              <Plus className="h-4 w-4" aria-hidden="true" /> Add
            </button>
          </div>
        </form>
      </div>

      {/* 7-day grid */}
      <div className="overflow-x-auto pb-1">
        <div className="grid min-w-[780px] grid-cols-7 gap-2">
          {PLANNER_DAY_NAMES.map((dayName, idx) => {
            const dayBlocks = blocks.filter((b) =>
              b.is_recurring && Array.isArray(b.recurrence_days) && b.recurrence_days.length > 0
                ? b.recurrence_days.includes(idx)
                : b.day_index === idx,
            );
            const isOff = idx === dayOff;
            return (
              <div
                key={dayName}
                className={`pw-glass min-h-[210px] p-2.5 flex flex-col gap-2 ${
                  isOff ? 'ring-1 ring-[var(--pw-accent)]/60' : ''
                }`}
              >
                <div className="flex items-center justify-between border-b border-[var(--pw-border)] pb-1.5">
                  <span className="text-xs font-semibold">{dayName}</span>
                  <span className="pw-muted text-[10px]">
                    {isOff ? 'Day off' : weekDates[idx]?.slice(5)}
                  </span>
                </div>
                <div className="space-y-1.5 flex-1">
                  {dayBlocks.length === 0 ? (
                    <p className="pw-muted text-[11px] pt-2">{isOff ? 'Protected rest' : 'Open'}</p>
                  ) : (
                    dayBlocks.map((b) => {
                      const done = isBlockDone(b);
                      return (
                        <div
                          key={b.id}
                          className={`rounded-lg border border-[var(--pw-border)] bg-[var(--pw-glass-strong)] p-2 text-xs space-y-1 ${
                            done ? 'opacity-60' : ''
                          }`}
                          style={{ borderLeftWidth: 3, borderLeftColor: areaColor(b.area_key) }}
                        >
                          <div className="flex items-start justify-between gap-1">
                            <button
                              type="button"
                              onClick={() => handleToggleBlock(b)}
                              className={`text-left font-medium leading-tight cursor-pointer ${
                                done ? 'line-through' : ''
                              }`}
                            >
                              {b.title}
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteBlock.mutate(b.id)}
                              aria-label={`Delete ${b.title}`}
                              className="pw-muted hover:text-rose-400 cursor-pointer shrink-0"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                          <div className="flex items-center justify-between pw-muted text-[10px]">
                            <span>{formatMin(b.start_min)} · {b.duration_min}m</span>
                            {!b.is_recurring && (
                              <select
                                value={b.day_index}
                                onChange={(e) => updateBlock.mutate({ id: b.id, day_index: Number(e.target.value) })}
                                className="bg-transparent text-[10px] outline-none"
                                aria-label="Move block day"
                              >
                                {PLANNER_DAY_NAMES.map((dn, di) => (
                                  <option key={dn} value={di} className="text-slate-900">
                                    {dn}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Later list */}
      <div className="pw-glass p-4 sm:p-5 space-y-3">
        <h3 className="font-semibold">Later List</h3>
        <form onSubmit={handleAddLater} className="flex gap-2">
          <input
            type="text"
            value={laterText}
            onChange={(e) => setLaterText(e.target.value)}
            placeholder="Park an undated task for later..."
            maxLength={240}
            className="pw-input min-h-10 flex-1 px-3 text-sm"
          />
          <button type="submit" className="pw-btn min-h-10 px-4 text-sm cursor-pointer">
            Add
          </button>
        </form>
        {later.length === 0 ? (
          <p className="pw-muted text-xs">Nothing parked right now.</p>
        ) : (
          <ul className="space-y-1.5">
            {later.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-[var(--pw-border)] bg-[var(--pw-glass)] px-3 py-2 text-sm"
              >
                <button
                  type="button"
                  onClick={() => toggleLater.mutate({ id: item.id, is_done: !item.is_done })}
                  className={`flex items-center gap-2 text-left cursor-pointer ${
                    item.is_done ? 'line-through pw-muted' : ''
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded border ${
                      item.is_done
                        ? 'border-transparent bg-[var(--pw-accent)] text-[var(--pw-accent-ink)]'
                        : 'border-[var(--pw-border)]'
                    }`}
                  >
                    {item.is_done && <Check className="h-3 w-3" aria-hidden="true" />}
                  </span>
                  {item.text}
                </button>
                <button
                  type="button"
                  onClick={() => deleteLater.mutate(item.id)}
                  aria-label="Delete later item"
                  className="pw-muted hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function PlannerFood({ bootstrap, soundEnabled }) {
  const initialWeekStart = bootstrap?.weekStart || '2027-01-04';
  const [weekStart, setWeekStart] = useState(initialWeekStart);
  const { data } = usePlannerFood(weekStart);

  const updatePrefs = useUpdatePlannerPrefs();
  const saveMeal = useSavePlannerMeal();
  const autoPlan = useAutoPlanFood();
  const upsertShop = useUpsertShoppingItem();
  const toggleShop = useToggleShoppingItem();
  const deleteShop = useDeleteShoppingItem();

  const [activeCell, setActiveCell] = useState(null); // { date, slot }
  const [customMeal, setCustomMeal] = useState('');
  const [extraItem, setExtraItem] = useState('');

  const diet = data?.diet || bootstrap?.preferences?.diet || 'all';
  const filteredCatalog = useMemo(
    () => filterFoodByDiet(data?.catalog || [], diet),
    [data?.catalog, diet],
  );
  const weekDates = data?.weekDates || Array.from({ length: 7 }, (_, i) => addDaysToDateString(weekStart, i));
  const mealMap = useMemo(() => {
    const map = new Map();
    for (const m of data?.meals || []) map.set(`${m.meal_date}:${m.slot}`, m);
    return map;
  }, [data?.meals]);

  const shoppingItems = data?.shoppingItems || [];
  const autoIngredients = data?.autoIngredients || [];

  function handleSelectMeal(option) {
    if (!activeCell) return;
    saveMeal.mutate({
      date: activeCell.date,
      slot: activeCell.slot,
      label: option.label,
      tags: option.tags || [],
    });
    playPlannerChime(soundEnabled, 'done');
    setActiveCell(null);
  }

  function handleSurprise() {
    if (!activeCell || filteredCatalog.length === 0) return;
    const pick = filteredCatalog[Math.floor(Math.random() * filteredCatalog.length)];
    handleSelectMeal(pick);
  }

  function handleCustomSubmit(e) {
    e.preventDefault();
    if (!activeCell || !customMeal.trim()) return;
    saveMeal.mutate({
      date: activeCell.date,
      slot: activeCell.slot,
      label: customMeal.trim(),
      tags: [],
    });
    setCustomMeal('');
    setActiveCell(null);
  }

  function handleAddShopItem(e) {
    e.preventDefault();
    if (!extraItem.trim()) return;
    upsertShop.mutate({ week_start: weekStart, label: extraItem.trim(), is_extra: true });
    setExtraItem('');
  }

  return (
    <div className="space-y-4">
      <div className="pw-glass p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Utensils className="h-5 w-5" style={{ color: 'var(--pw-accent)' }} aria-hidden="true" />
            <h2 className="font-display text-xl font-bold">Food & Fuel · {weekStart}</h2>
          </div>
          <p className="pw-muted text-xs mt-1">
            Iron-boost meals this week: <strong className="text-[var(--pw-ink)]">{data?.ironBoostCount || 0}</strong> · Pair iron with vitamin C (lemon, amla, orange, guava) for better absorption.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-[var(--pw-border)] p-0.5">
            {['veg', 'egg', 'all'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => updatePrefs.mutate({ diet: d })}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer ${
                  diet === d ? 'bg-[var(--pw-accent)] text-[var(--pw-accent-ink)]' : 'pw-muted'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              autoPlan.mutate({ week_start: weekStart, diet });
              playPlannerChime(soundEnabled, 'done');
            }}
            className="pw-btn flex min-h-9 items-center gap-1.5 px-3 text-xs cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Plan my week for me
          </button>
          <button
            type="button"
            onClick={() => setWeekStart(addDaysToDateString(weekStart, -7))}
            className="pw-ghost flex h-9 w-9 items-center justify-center cursor-pointer"
            aria-label="Previous food week"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setWeekStart(addDaysToDateString(weekStart, 7))}
            className="pw-ghost flex h-9 w-9 items-center justify-center cursor-pointer"
            aria-label="Next food week"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="grid min-w-[780px] grid-cols-7 gap-2">
          {weekDates.map((dateISO, idx) => (
            <div key={dateISO} className="pw-glass p-2 space-y-2">
              <div className="border-b border-[var(--pw-border)] pb-1 text-center">
                <p className="text-xs font-semibold">{PLANNER_DAY_NAMES[idx]}</p>
                <p className="pw-muted text-[10px]">{dateISO.slice(5)}</p>
              </div>
              {PLANNER_MEAL_SLOTS.map((slot) => {
                const meal = mealMap.get(`${dateISO}:${slot}`);
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setActiveCell({ date: dateISO, slot })}
                    className={`w-full rounded-lg border p-2 text-left text-xs transition cursor-pointer ${
                      meal?.eaten
                        ? 'border-emerald-400/50 bg-emerald-500/15'
                        : 'border-[var(--pw-border)] bg-[var(--pw-glass)] hover:bg-[var(--pw-glass-strong)]'
                    }`}
                  >
                    <p className="pw-muted text-[10px] capitalize">{slot}</p>
                    <p className="mt-0.5 line-clamp-2 font-medium leading-snug">
                      {meal?.label || '+ Pick meal'}
                    </p>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {activeCell && (
        <div className="pw-glass p-4 sm:p-5 space-y-3 border-2 border-[var(--pw-accent)]/60">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold capitalize">
              {activeCell.slot} · {activeCell.date}
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              {mealMap.get(`${activeCell.date}:${activeCell.slot}`) && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const cur = mealMap.get(`${activeCell.date}:${activeCell.slot}`);
                      saveMeal.mutate({
                        date: activeCell.date,
                        slot: activeCell.slot,
                        label: cur.label,
                        tags: cur.tags || [],
                        eaten: !cur.eaten,
                      });
                      setActiveCell(null);
                    }}
                    className="pw-ghost min-h-8 px-3 text-xs cursor-pointer"
                  >
                    {mealMap.get(`${activeCell.date}:${activeCell.slot}`).eaten ? 'Unmark eaten' : 'Ate it ✓'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      saveMeal.mutate({ date: activeCell.date, slot: activeCell.slot, label: '', tags: [] });
                      setActiveCell(null);
                    }}
                    className="pw-ghost min-h-8 px-3 text-xs text-rose-300 cursor-pointer"
                  >
                    Clear
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={handleSurprise}
                className="pw-btn flex min-h-8 items-center gap-1 px-3 text-xs cursor-pointer"
              >
                <Shuffle className="h-3.5 w-3.5" aria-hidden="true" /> Surprise me
              </button>
              <button
                type="button"
                onClick={() => setActiveCell(null)}
                className="pw-ghost min-h-8 px-3 text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>

          <form onSubmit={handleCustomSubmit} className="flex gap-2">
            <input
              type="text"
              value={customMeal}
              onChange={(e) => setCustomMeal(e.target.value)}
              placeholder="Or type a custom meal..."
              className="pw-input min-h-9 flex-1 px-3 text-xs"
            />
            <button type="submit" className="pw-btn min-h-9 px-3 text-xs cursor-pointer">
              Save
            </button>
          </form>

          <div className="grid max-h-56 gap-1.5 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
            {filteredCatalog.map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => handleSelectMeal(opt)}
                className="rounded-lg border border-[var(--pw-border)] bg-[var(--pw-glass)] p-2.5 text-left text-xs hover:bg-[var(--pw-glass-strong)] cursor-pointer"
              >
                <p className="font-medium">{opt.label}</p>
                <p className="pw-muted text-[10px] mt-0.5">{opt.tags.join(' · ')}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Shopping list */}
      <div className="pw-glass p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">Shopping List</h3>
          <span className="pw-muted text-xs">{autoIngredients.length} auto from meals · {shoppingItems.length} saved</span>
        </div>
        <form onSubmit={handleAddShopItem} className="flex gap-2">
          <input
            type="text"
            value={extraItem}
            onChange={(e) => setExtraItem(e.target.value)}
            placeholder="Add extra item..."
            className="pw-input min-h-9 flex-1 px-3 text-sm"
          />
          <button type="submit" className="pw-btn min-h-9 px-4 text-xs cursor-pointer">
            Add
          </button>
        </form>
        {autoIngredients.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {autoIngredients.map((ing) => (
              <button
                key={ing}
                type="button"
                onClick={() => upsertShop.mutate({ week_start: weekStart, label: ing, is_extra: false })}
                className="rounded-lg border border-[var(--pw-border)] bg-[var(--pw-glass)] px-2.5 py-1 text-xs hover:bg-[var(--pw-glass-strong)] cursor-pointer"
              >
                + {ing}
              </button>
            ))}
          </div>
        )}
        {shoppingItems.length > 0 && (
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {shoppingItems.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-[var(--pw-border)] px-3 py-2 text-xs"
              >
                <button
                  type="button"
                  onClick={() => toggleShop.mutate({ id: item.id, checked: !item.checked })}
                  className={`flex items-center gap-2 text-left cursor-pointer ${
                    item.checked ? 'line-through pw-muted' : ''
                  }`}
                >
                  <Check className={`h-3.5 w-3.5 ${item.checked ? 'opacity-100' : 'opacity-25'}`} aria-hidden="true" />
                  {item.label}
                </button>
                <button
                  type="button"
                  onClick={() => deleteShop.mutate(item.id)}
                  aria-label="Delete shopping item"
                  className="pw-muted hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

const WARMUP_ITEMS = ['5 min light cardio', 'Hip & shoulder mobility', '1 easy warm-up set'];

export function PlannerWorkouts({ bootstrap, soundEnabled }) {
  const today = bootstrap?.today || '2027-01-01';
  const prefs = bootstrap?.preferences || {};
  const { data } = usePlannerWorkouts(today);
  const saveSplit = useSaveWorkoutSplit();
  const saveLog = useSaveWorkoutLog();
  const updatePrefs = useUpdatePlannerPrefs();

  const [activeKey, setActiveKey] = useState('A');
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftExercises, setDraftExercises] = useState([]);

  const restSeconds = prefs.rest_seconds || 90;
  const autoRest = Boolean(prefs.auto_rest);
  const [secondsLeft, setSecondsLeft] = useState(restSeconds);
  const [timerRunning, setTimerRunning] = useState(false);

  useEffect(() => {
    if (!timerRunning) {
      setSecondsLeft(restSeconds);
      return undefined;
    }
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          playPlannerChime(soundEnabled, 'done');
          return restSeconds;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, restSeconds, soundEnabled]);

  const split = (data?.splits || []).find((s) => s.split_key === activeKey);
  const log = (data?.logs || []).find((l) => l.split_key === activeKey) || {
    warmup: [false, false, false],
    sets_done: {},
    weights_kg: {},
    completed: false,
  };
  const lastWeights = data?.lastWeightsBySplit?.[activeKey]?.weights_kg || {};

  useEffect(() => {
    if (split) {
      setDraftTitle(split.title);
      setDraftExercises(split.exercises || []);
    }
  }, [split?.split_key, split?.title]); // eslint-disable-line react-hooks/exhaustive-deps

  function parseSetCount(setsReps) {
    const m = String(setsReps || '').match(/^(\d+)/);
    return Math.min(8, Math.max(1, m ? Number(m[1]) : 3));
  }

  function handleToggleSet(exId, setIdx, totalSets) {
    const curArr = Array.isArray(log.sets_done?.[exId])
      ? [...log.sets_done[exId]]
      : Array(totalSets).fill(false);
    while (curArr.length < totalSets) curArr.push(false);
    curArr[setIdx] = !curArr[setIdx];
    saveLog.mutate({
      date: today,
      splitKey: activeKey,
      sets_done: { [exId]: curArr },
    });
    playPlannerChime(soundEnabled, curArr[setIdx] ? 'done' : 'tap');
    if (curArr[setIdx] && autoRest) {
      setSecondsLeft(restSeconds);
      setTimerRunning(true);
    }
  }

  function handleSaveWeight(exId, value) {
    saveLog.mutate({
      date: today,
      splitKey: activeKey,
      weights_kg: { [exId]: value === '' ? null : Number(value) },
    });
  }

  function handleToggleWarmup(idx) {
    const next = [false, false, false].map((d, i) => Boolean(log.warmup?.[i] ?? d));
    next[idx] = !next[idx];
    saveLog.mutate({ date: today, splitKey: activeKey, warmup: next });
    playPlannerChime(soundEnabled, 'tap');
  }

  function handleSaveSplit() {
    saveSplit.mutate({
      splitKey: activeKey,
      title: draftTitle.trim() || `Split ${activeKey}`,
      exercises: draftExercises.filter((ex) => ex.name.trim()),
    });
    setEditing(false);
  }

  return (
    <div className="space-y-4">
      <div className="pw-glass p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5">
          {PLANNER_SPLIT_KEYS.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setActiveKey(k);
                setEditing(false);
              }}
              className={`min-h-10 rounded-lg px-4 text-sm font-semibold cursor-pointer ${
                activeKey === k ? 'pw-btn' : 'pw-ghost'
              }`}
            >
              Split {k}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-[var(--pw-border)] px-3 py-1.5 text-xs">
            <Timer className="h-4 w-4" style={{ color: 'var(--pw-accent)' }} aria-hidden="true" />
            <span className="font-mono font-semibold w-10">{secondsLeft}s</span>
            <button
              type="button"
              onClick={() => setTimerRunning((r) => !r)}
              className="pw-btn px-2 py-0.5 text-[11px] cursor-pointer"
            >
              {timerRunning ? 'Pause' : 'Start'}
            </button>
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                setSecondsLeft(restSeconds);
              }}
              className="pw-ghost px-2 py-0.5 text-[11px] cursor-pointer"
            >
              Reset
            </button>
          </div>
          <select
            value={restSeconds}
            onChange={(e) => updatePrefs.mutate({ rest_seconds: Number(e.target.value) })}
            className="pw-input min-h-9 px-2 text-xs"
            aria-label="Rest timer seconds"
          >
            <option value={60} className="text-slate-900">60s</option>
            <option value={90} className="text-slate-900">90s</option>
            <option value={120} className="text-slate-900">120s</option>
          </select>
          <label className="flex items-center gap-1.5 text-xs pw-muted cursor-pointer">
            <input
              type="checkbox"
              checked={autoRest}
              onChange={(e) => updatePrefs.mutate({ auto_rest: e.target.checked })}
            />
            Auto
          </label>
        </div>
      </div>

      {/* Warm-up */}
      <div className="pw-glass p-4">
        <h3 className="text-sm font-semibold mb-2">Warm-up Checklist</h3>
        <div className="flex flex-wrap gap-2">
          {WARMUP_ITEMS.map((item, idx) => {
            const done = Boolean(log.warmup?.[idx]);
            return (
              <button
                key={item}
                type="button"
                onClick={() => handleToggleWarmup(idx)}
                className={`flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium cursor-pointer ${
                  done
                    ? 'border-transparent bg-[var(--pw-accent)] text-[var(--pw-accent-ink)]'
                    : 'border-[var(--pw-border)] bg-[var(--pw-glass)]'
                }`}
              >
                {done && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                {item}
              </button>
            );
          })}
        </div>
      </div>

      {/* Exercises */}
      <div className="pw-glass p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-bold">{split?.title || `Split ${activeKey}`}</h2>
            <p className="pw-muted text-xs">{today}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEditing((e) => !e)}
              className="pw-ghost min-h-9 px-3 text-xs font-medium cursor-pointer"
            >
              {editing ? 'Cancel edit' : 'Edit split'}
            </button>
            <button
              type="button"
              onClick={() => {
                saveLog.mutate({ date: today, splitKey: activeKey, completed: !log.completed });
                playPlannerChime(soundEnabled, 'done');
              }}
              className={log.completed ? 'pw-btn min-h-9 px-4 text-xs cursor-pointer' : 'pw-ghost min-h-9 px-4 text-xs font-semibold cursor-pointer'}
            >
              {log.completed ? 'Workout finished ✓' : 'Finish workout'}
            </button>
          </div>
        </div>

        {editing ? (
          <div className="space-y-2">
            <input
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              className="pw-input min-h-10 w-full px-3 text-sm font-semibold"
              aria-label="Split title"
            />
            {draftExercises.map((ex, i) => (
              <div key={ex.id} className="flex gap-2">
                <input
                  type="text"
                  value={ex.name}
                  onChange={(e) =>
                    setDraftExercises((prev) => prev.map((x, idx) => (idx === i ? { ...x, name: e.target.value } : x)))
                  }
                  className="pw-input min-h-9 flex-1 px-3 text-sm"
                />
                <input
                  type="text"
                  value={ex.sets_reps}
                  onChange={(e) =>
                    setDraftExercises((prev) => prev.map((x, idx) => (idx === i ? { ...x, sets_reps: e.target.value } : x)))
                  }
                  className="pw-input min-h-9 w-28 px-2 text-xs"
                />
              </div>
            ))}
            <button type="button" onClick={handleSaveSplit} className="pw-btn min-h-9 px-4 text-xs cursor-pointer">
              Save split changes
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {(split?.exercises || []).map((ex) => {
              const totalSets = parseSetCount(ex.sets_reps);
              const doneArr = log.sets_done?.[ex.id] || [];
              const prevKg = lastWeights[ex.id];
              return (
                <div
                  key={ex.id}
                  className="rounded-xl border border-[var(--pw-border)] bg-[var(--pw-glass)] p-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-semibold text-sm">{ex.name}</p>
                    <p className="pw-muted text-xs">
                      {ex.sets_reps}
                      {prevKg !== undefined && prevKg !== null ? ` · Last time: ${prevKg} kg` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex gap-1.5">
                      {Array.from({ length: totalSets }, (_, si) => {
                        const done = Boolean(doneArr[si]);
                        return (
                          <button
                            key={si}
                            type="button"
                            onClick={() => handleToggleSet(ex.id, si, totalSets)}
                            aria-label={`${ex.name} set ${si + 1}`}
                            className={`flex h-9 w-9 items-center justify-center rounded-full border text-xs font-semibold cursor-pointer ${
                              done
                                ? 'border-transparent bg-[var(--pw-accent)] text-[var(--pw-accent-ink)]'
                                : 'border-[var(--pw-border)] bg-[var(--pw-glass-strong)]'
                            }`}
                          >
                            {done ? <Check className="h-4 w-4" aria-hidden="true" /> : si + 1}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      type="number"
                      min="0"
                      max="500"
                      step="0.5"
                      defaultValue={log.weights_kg?.[ex.id] ?? ''}
                      onBlur={(e) => handleSaveWeight(ex.id, e.target.value)}
                      placeholder="kg"
                      className="pw-input h-9 w-20 px-2 text-xs text-center"
                      aria-label={`${ex.name} weight in kg`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
