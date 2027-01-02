import { useEffect, useMemo, useState } from 'react';
import {
  BookmarkPlus,
  CalendarPlus,
  Check,
  Dices,
  Lock,
  LockOpen,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  WARDROBE_OCCASIONS,
  WARDROBE_SEASONS,
  buildLocalStylistLooks,
  buildWardrobeBridgePrompt,
  extractJsonBlock,
  generateShuffleOutfit,
  todayInTz,
} from '@life-os/shared';
import { Button, Card, Input, Label, ResponsiveSheet, Select } from '../ui/primitives.jsx';
import { EmptyState } from '../states/States.jsx';
import { ColorDots, WardrobeItemThumb } from './ClosetTab.jsx';
import { AiPromptBridgeModal } from '../ai/AiPromptBridgeModal.jsx';
import { AiProviderBadge } from '../ai/AiProviderBadge.jsx';
import { AiQuotaBanner } from '../ai/AiQuotaBanner.jsx';
import { useAiSettings } from '../../hooks/useAiSettings.js';
import {
  CATEGORY_LABELS,
  OCCASION_LABELS,
  SEASON_LABELS,
  WEATHER_OPTIONS,
  useCreateWardrobeOutfit,
  useDeleteWardrobeOutfit,
  useUpsertWardrobePlan,
  useWardrobeStylist,
  useWearWardrobeItem,
  useWearWardrobeOutfit,
} from '../../hooks/useWardrobeQueries.js';
import { cn } from '../../lib/utils.js';

const OCCASION_OPTIONS = [
  { value: 'any', label: 'Any occasion' },
  ...WARDROBE_OCCASIONS.map((occ) => ({ value: occ, label: OCCASION_LABELS[occ] || occ })),
];

const SEASON_OPTIONS = WARDROBE_SEASONS.map((season) => ({
  value: season,
  label: SEASON_LABELS[season] || season,
}));

const SAVE_OCCASION_OPTIONS = WARDROBE_OCCASIONS.map((occ) => ({
  value: occ,
  label: OCCASION_LABELS[occ] || occ,
}));

function buildStudioSlots(shuffleResult) {
  const s = shuffleResult?.slots || {};
  const hasDress = Boolean(s.dress);
  return [
    {
      key: 'topOrDress',
      label: hasDress ? 'Dress / Ethnic' : 'Top / Dress',
      item: s.dress || s.top || null,
      extra: s.outerwear || null,
      extraLabel: 'Outerwear',
      disabledNote: null,
    },
    {
      key: 'bottom',
      label: 'Bottom',
      item: s.bottom || null,
      extra: null,
      extraLabel: null,
      disabledNote: hasDress && !s.bottom ? 'One-piece selected' : null,
    },
    {
      key: 'footwear',
      label: 'Footwear',
      item: s.footwear || null,
      extra: null,
      extraLabel: null,
      disabledNote: null,
    },
    {
      key: 'watch',
      label: 'Watch',
      item: s.watch || null,
      extra: null,
      extraLabel: null,
      disabledNote: null,
    },
    {
      key: 'bagOrAccessory',
      label: 'Bag / Accessory',
      item: s.bag || s.accessory || null,
      extra: s.bag && s.accessory ? s.accessory : null,
      extraLabel: 'Accessory',
      disabledNote: null,
    },
  ];
}

export function DressMeTab({
  user,
  items = [],
  outfits = [],
  lockedItemSeed = null,
  onClearLockedSeed,
}) {
  const [occasionFilter, setOccasionFilter] = useState('any');
  const [seasonFilter, setSeasonFilter] = useState('all');
  const [lockedIds, setLockedIds] = useState([]);
  const [shuffleResult, setShuffleResult] = useState(() =>
    generateShuffleOutfit(items, { seed: 'initial-look' }),
  );
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [saveDraft, setSaveDraft] = useState({
    name: '',
    occasion: 'casual',
    itemIds: [],
    notes: '',
  });
  const [stylistPrompt, setStylistPrompt] = useState('');
  const [stylistWeather, setStylistWeather] = useState('mild');
  const [stylistLooks, setStylistLooks] = useState([]);
  const [stylistMode, setStylistMode] = useState(null);
  const [bridgeOpen, setBridgeOpen] = useState(false);
  const [bridgePrompt, setBridgePrompt] = useState('');
  const [quotaBannerMsg, setQuotaBannerMsg] = useState('');
  const [confirmDeleteOutfitId, setConfirmDeleteOutfitId] = useState(null);
  const [loggingCurrentWear, setLoggingCurrentWear] = useState(false);

  const { isChatbotMode } = useAiSettings();
  const createOutfit = useCreateWardrobeOutfit();
  const deleteOutfit = useDeleteWardrobeOutfit();
  const wearOutfit = useWearWardrobeOutfit();
  const wearItem = useWearWardrobeItem();
  const upsertPlan = useUpsertWardrobePlan();
  const stylist = useWardrobeStylist();

  const itemsById = useMemo(() => {
    const map = new Map();
    for (const item of items) {
      map.set(Number(item.id), item);
    }
    return map;
  }, [items]);

  // Refresh initial shuffle once items finish loading from server.
  useEffect(() => {
    if (items.length === 0) return;
    setShuffleResult((prev) => {
      if (prev.items.length > 0 && prev.items.every((it) => itemsById.has(Number(it.id)))) {
        return {
          ...prev,
          items: prev.items.map((it) => itemsById.get(Number(it.id)) || it),
          slots: Object.fromEntries(
            Object.entries(prev.slots).map(([k, v]) => [
              k,
              v ? itemsById.get(Number(v.id)) || v : null,
            ]),
          ),
        };
      }
      return generateShuffleOutfit(items, {
        lockedIds,
        occasion: occasionFilter === 'any' ? '' : occasionFilter,
        season: seasonFilter,
        seed: 'refresh-look',
      });
    });
  }, [items, itemsById, lockedIds, occasionFilter, seasonFilter]);

  // Handle "Style This Item" jump from Insights tab.
  useEffect(() => {
    if (!lockedItemSeed || items.length === 0) return;
    const targetId = Number(lockedItemSeed);
    const targetItem = itemsById.get(targetId);
    if (!targetItem) {
      onClearLockedSeed?.();
      return;
    }
    const nextLocked = [targetId];
    setLockedIds(nextLocked);
    setOccasionFilter('any');
    setSeasonFilter('all');
    setShuffleResult(
      generateShuffleOutfit(items, {
        lockedIds: nextLocked,
        seed: `style-${targetId}-${Date.now()}`,
      }),
    );
    toast.success(`Locked "${targetItem.name}" into your outfit studio.`);
    onClearLockedSeed?.();
  }, [lockedItemSeed, items, itemsById, onClearLockedSeed]);

  const studioSlots = useMemo(() => buildStudioSlots(shuffleResult), [shuffleResult]);
  const currentItemIds = useMemo(
    () => [
      ...new Set((shuffleResult?.items || []).map((i) => Number(i.id)).filter(Number.isFinite)),
    ],
    [shuffleResult],
  );

  function handleRollDice() {
    if (items.length === 0) return;
    const next = generateShuffleOutfit(items, {
      lockedIds,
      occasion: occasionFilter === 'any' ? '' : occasionFilter,
      season: seasonFilter,
      seed: `${Date.now()}-${Math.random()}`,
    });
    setShuffleResult(next);
  }

  function toggleLock(itemId) {
    const id = Number(itemId);
    setLockedIds((prev) =>
      prev.includes(id) ? prev.filter((entry) => entry !== id) : [...prev, id],
    );
  }

  function openSaveLook(itemIds, defaultTitle = '', defaultOccasion = 'casual', notes = '') {
    if (!itemIds || itemIds.length === 0) {
      toast.error('Roll or generate a look with at least one item first.');
      return;
    }
    setSaveDraft({
      name: defaultTitle,
      occasion: defaultOccasion,
      itemIds: [...new Set(itemIds.map(Number))],
      notes,
    });
    setSaveDialogOpen(true);
  }

  async function handleConfirmSaveLook(e) {
    e.preventDefault();
    const name = saveDraft.name.trim();
    if (!name) {
      toast.error('Give this look a name.');
      return;
    }
    try {
      await createOutfit.mutateAsync({
        name,
        item_ids: saveDraft.itemIds,
        occasion: saveDraft.occasion,
        notes: saveDraft.notes,
      });
      toast.success(`Saved "${name}".`);
      setSaveDialogOpen(false);
    } catch (err) {
      toast.error(err?.message || 'Could not save look.');
    }
  }

  async function handleWearCurrentLook() {
    if (currentItemIds.length === 0) return;
    setLoggingCurrentWear(true);
    try {
      await Promise.all(currentItemIds.map((id) => wearItem.mutateAsync(id)));
      toast.success(
        `Logged +1 wear on ${currentItemIds.length} ${currentItemIds.length === 1 ? 'piece' : 'pieces'}.`,
      );
    } catch (err) {
      toast.error(err?.message || 'Could not log outfit wear.');
    } finally {
      setLoggingCurrentWear(false);
    }
  }

  function openStylistBridge(promptText) {
    const built = buildWardrobeBridgePrompt({
      prompt: promptText || stylistPrompt.trim() || 'Clean everyday look',
      weather: stylistWeather,
      items,
    });
    setBridgePrompt(built);
    setBridgeOpen(true);
  }

  function handleApplyBridgeReply(rawReply) {
    const parsed = extractJsonBlock(rawReply);
    const rawLooks = Array.isArray(parsed?.looks)
      ? parsed.looks
      : Array.isArray(parsed)
        ? parsed
        : [];
    const matchedLooks = rawLooks
      .map((look, idx) => {
        const rawIds = Array.isArray(look?.itemIds)
          ? look.itemIds
          : Array.isArray(look?.item_ids)
            ? look.item_ids
            : [];
        const matchedItems = [...new Set(rawIds.map((id) => Number(id)))]
          .map((id) => itemsById.get(id))
          .filter(Boolean);
        if (matchedItems.length === 0) return null;
        return {
          id: `bridge-look-${Date.now()}-${idx}`,
          title: String(look?.title || `Styled Look ${idx + 1}`).trim(),
          whyItWorks: String(look?.whyItWorks || look?.why || '').trim(),
          items: matchedItems,
          itemIds: matchedItems.map((it) => Number(it.id)),
        };
      })
      .filter(Boolean)
      .slice(0, 2);

    if (matchedLooks.length === 0) {
      throw new Error(
        'Could not match any owned item IDs from that reply. Make sure you pasted the JSON returned by your chatbot.',
      );
    }
    setStylistLooks(matchedLooks);
    setStylistMode('ai');
    setQuotaBannerMsg('');
    toast.success(`Applied ${matchedLooks.length} styled ${matchedLooks.length === 1 ? 'look' : 'looks'} from your chatbot!`);
  }

  async function handleStylistSubmit(e) {
    e.preventDefault();
    const prompt = stylistPrompt.trim();
    if (!prompt) {
      toast.error('Tell the stylist what you are dressing for.');
      return;
    }
    if (items.length === 0) {
      toast.error('Add a few wardrobe items first.');
      return;
    }

    if (isChatbotMode) {
      openStylistBridge(prompt);
      return;
    }

    setQuotaBannerMsg('');
    try {
      const res = await stylist.mutateAsync({
        prompt,
        weather: stylistWeather,
        locked_ids: lockedIds,
      });
      setStylistLooks(Array.isArray(res?.looks) ? res.looks.slice(0, 2) : []);
      setStylistMode(res?.mode || 'offline');
    } catch (err) {
      if (err?.status === 429 || err?.code === 'QUOTA_EXCEEDED' || err?.code === 'KEY_MISSING') {
        setQuotaBannerMsg(
          err?.message ||
            'Direct AI quota reached. Switch to free Chatbot Copy-Paste Mode or check your key in Settings.',
        );
      }
      const local = buildLocalStylistLooks(items, { prompt, weather: stylistWeather });
      setStylistLooks(local.looks.slice(0, 2));
      setStylistMode('offline');
    }
  }

  async function handlePlanForToday({
    outfitId = null,
    itemIds = [],
    weatherTag = stylistWeather,
  }) {
    const today = todayInTz(new Date(), 'Asia/Kolkata');
    try {
      await upsertPlan.mutateAsync({
        plan_date: today,
        outfit_id: outfitId,
        item_ids: outfitId ? [] : itemIds.map(Number),
        weather_tag: weatherTag || 'mild',
        worn: false,
      });
      toast.success(`Planned for today (${today}).`);
    } catch (err) {
      toast.error(err?.message || 'Could not add look to today’s plan.');
    }
  }

  async function handleWearSavedOutfit(outfit) {
    try {
      const res = await wearOutfit.mutateAsync(outfit.id);
      const count = res?.updated_count ?? 0;
      toast.success(`Logged "${outfit.name}" (${count} piece${count === 1 ? '' : 's'}).`);
    } catch (err) {
      toast.error(err?.message || 'Could not log saved look.');
    }
  }

  async function handleDeleteOutfit(outfit) {
    try {
      await deleteOutfit.mutateAsync(outfit.id);
      setConfirmDeleteOutfitId(null);
      toast.success(`Removed "${outfit.name}".`);
    } catch (err) {
      toast.error(err?.message || 'Could not delete look.');
    }
  }

  if (items.length === 0) {
    return (
      <EmptyState
        icon={Dices}
        title="Add pieces to unlock Dress Me"
        description="Once your closet has a few items, roll outfit combos or ask the private stylist."
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Dice Shuffle Studio */}
      <Card className="frosted-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-[var(--text)]">
              Dice Shuffle Studio
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Lock favorites you want to wear, then roll fresh combos from your own closet.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Select
              aria-label="Filter occasion"
              value={occasionFilter}
              onValueChange={setOccasionFilter}
              options={OCCASION_OPTIONS}
              className="w-36"
            />
            <Select
              aria-label="Filter season"
              value={seasonFilter}
              onValueChange={setSeasonFilter}
              options={SEASON_OPTIONS}
              className="w-36"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {studioSlots.map((slot) => {
            const item = slot.item;
            const isLocked = item ? lockedIds.includes(Number(item.id)) : false;
            const extraLocked = slot.extra ? lockedIds.includes(Number(slot.extra.id)) : false;

            return (
              <div
                key={slot.key}
                className={cn(
                  'flex min-w-0 flex-col rounded-2xl border p-3 transition-colors',
                  isLocked
                    ? 'border-[#F2A61D] bg-[#F2A61D]/10'
                    : 'border-[var(--border)] bg-[var(--surface-muted)]/55',
                )}
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    {slot.label}
                  </span>
                  {item && (
                    <button
                      type="button"
                      aria-label={isLocked ? `Unlock ${item.name}` : `Lock ${item.name}`}
                      aria-pressed={isLocked}
                      onClick={() => toggleLock(item.id)}
                      className={cn(
                        'inline-flex h-11 w-11 -mr-1.5 -my-1.5 items-center justify-center rounded-lg border transition-colors cursor-pointer',
                        isLocked
                          ? 'border-[#F2A61D] bg-[#F2A61D] text-[var(--text)]'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]',
                      )}
                    >
                      {isLocked ? (
                        <Lock className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <LockOpen className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>

                {item ? (
                  <div className="flex items-center gap-2.5 sm:flex-col sm:items-start">
                    <WardrobeItemThumb
                      userId={user?.id}
                      item={item}
                      sizeClass="h-16 w-16 sm:h-20 sm:w-20"
                      iconClass="h-6 w-6"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-semibold text-[var(--text)]">
                        {item.name}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {CATEGORY_LABELS[item.category] || item.category}
                      </p>
                      <div className="mt-1">
                        <ColorDots colors={item.colors} max={3} />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-[var(--border)] px-2 py-5 text-center text-xs text-[var(--text-muted)]">
                    {slot.disabledNote || 'No matching piece'}
                  </div>
                )}

                {slot.extra && (
                  <div className="mt-2.5 flex items-center justify-between gap-1.5 border-t border-[var(--border)] pt-2">
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                        + {slot.extraLabel}
                      </p>
                      <p className="truncate text-xs font-medium text-[var(--text)]">
                        {slot.extra.name}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={
                        extraLocked ? `Unlock ${slot.extra.name}` : `Lock ${slot.extra.name}`
                      }
                      aria-pressed={extraLocked}
                      onClick={() => toggleLock(slot.extra.id)}
                      className={cn(
                        'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border cursor-pointer',
                        extraLocked
                          ? 'border-[#F2A61D] bg-[#F2A61D] text-[var(--text)]'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]',
                      )}
                    >
                      {extraLocked ? (
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <LockOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button type="button" onClick={handleRollDice}>
            <Dices className="h-4 w-4" aria-hidden="true" />
            Roll Dice
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={currentItemIds.length === 0}
            onClick={() =>
              openSaveLook(currentItemIds, '', occasionFilter === 'any' ? 'casual' : occasionFilter)
            }
          >
            <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
            Save Look
          </Button>
          <Button
            type="button"
            variant="leaf"
            className="text-white"
            disabled={currentItemIds.length === 0 || loggingCurrentWear}
            onClick={handleWearCurrentLook}
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            Wore Today
          </Button>
          {lockedIds.length > 0 && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setLockedIds([])}>
              Clear {lockedIds.length} {lockedIds.length === 1 ? 'Lock' : 'Locks'}
            </Button>
          )}
        </div>
      </Card>

      {/* Smart Stylist */}
      <Card className="frosted-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-semibold text-[var(--text)]">Smart Stylist</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Curates 2 outfits strictly from the pieces you already own.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <AiProviderBadge />
            {stylistMode && (
              <span className="inline-flex items-center rounded-full bg-[var(--surface-muted)] px-2.5 py-1 text-xs font-medium text-[var(--text-muted)]">
                {stylistMode === 'ai' ? 'Smart Match' : 'Closet Match'}
              </span>
            )}
          </div>
        </div>

        {quotaBannerMsg && (
          <AiQuotaBanner
            message={quotaBannerMsg}
            onOpenBridge={() => openStylistBridge(stylistPrompt)}
            onDismiss={() => setQuotaBannerMsg('')}
          />
        )}

        <form onSubmit={handleStylistSubmit} className="flex flex-col gap-2 sm:flex-row">
          <Input
            value={stylistPrompt}
            onChange={(e) => setStylistPrompt(e.target.value)}
            placeholder="dinner tonight, rainy office commute, festive lunch…"
            aria-label="Describe what you are dressing for"
            className="flex-1 min-w-0"
          />
          <Select
            aria-label="Weather"
            value={stylistWeather}
            onValueChange={setStylistWeather}
            options={WEATHER_OPTIONS}
            className="w-full sm:w-32"
          />
          <Button type="submit" disabled={stylist.isPending} className="shrink-0">
            <Wand2 className="h-4 w-4" aria-hidden="true" />
            {stylist.isPending ? 'Styling…' : 'Style Me'}
          </Button>
        </form>

        {stylistLooks.length > 0 && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {stylistLooks.map((look, idx) => {
              const lookItems = Array.isArray(look.items)
                ? look.items
                : (look.itemIds || []).map((id) => itemsById.get(Number(id))).filter(Boolean);
              const lookIds = lookItems.map((i) => Number(i.id));

              return (
                <article
                  key={look.id || `stylist-${idx}`}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-4 space-y-3"
                >
                  <div>
                    <h3 className="font-display text-base font-semibold text-[var(--text)]">
                      {look.title || `Curated Look ${idx + 1}`}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                      {look.whyItWorks}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {lookItems.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5"
                      >
                        <WardrobeItemThumb
                          userId={user?.id}
                          item={item}
                          sizeClass="h-10 w-10"
                          iconClass="h-4 w-4"
                        />
                        <span className="max-w-[140px] truncate text-xs font-medium text-[var(--text)]">
                          {item.name}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => openSaveLook(lookIds, look.title, 'casual', look.whyItWorks)}
                    >
                      <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
                      Save Look
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() =>
                        handlePlanForToday({ itemIds: lookIds, weatherTag: stylistWeather })
                      }
                    >
                      <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                      Plan for Today
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </Card>

      {/* Saved Looks Gallery */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-xl font-semibold text-[var(--text)]">
            Saved Looks ({outfits.length})
          </h2>
        </div>

        {outfits.length === 0 ? (
          <EmptyState
            icon={Sparkles}
            title="No saved looks yet"
            description="Roll a combo above or ask Smart Stylist, then tap Save Look to keep it handy."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {outfits.map((outfit) => {
              const resolvedItems = (Array.isArray(outfit.item_ids) ? outfit.item_ids : [])
                .map((id) => itemsById.get(Number(id)))
                .filter(Boolean);
              const isConfirming = confirmDeleteOutfitId === outfit.id;

              return (
                <article
                  key={outfit.id}
                  className="flat-panel flex min-w-0 flex-col rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-base font-semibold text-[var(--text)]">
                        {outfit.name}
                      </h3>
                      <p className="text-xs text-[var(--text-muted)]">
                        {OCCASION_LABELS[outfit.occasion] || outfit.occasion || 'Casual'} •{' '}
                        {resolvedItems.length} {resolvedItems.length === 1 ? 'piece' : 'pieces'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {resolvedItems.slice(0, 5).map((item) => (
                      <WardrobeItemThumb
                        key={item.id}
                        userId={user?.id}
                        item={item}
                        sizeClass="h-12 w-12"
                        iconClass="h-5 w-5"
                      />
                    ))}
                  </div>

                  {outfit.notes && (
                    <p className="line-clamp-2 text-xs text-[var(--text-muted)]">{outfit.notes}</p>
                  )}

                  <div className="mt-auto flex flex-wrap items-center gap-1.5 border-t border-[var(--border)] pt-3">
                    <Button
                      type="button"
                      variant="leaf"
                      size="sm"
                      className="flex-1 text-white"
                      onClick={() => handleWearSavedOutfit(outfit)}
                    >
                      Wore Today
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handlePlanForToday({ outfitId: outfit.id })}
                    >
                      Plan Today
                    </Button>
                    {isConfirming ? (
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        onClick={() => handleDeleteOutfit(outfit)}
                      >
                        Confirm
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete ${outfit.name}`}
                        className="text-[var(--rose-text)]"
                        onClick={() => setConfirmDeleteOutfitId(outfit.id)}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Save Look Dialog */}
      <ResponsiveSheet
        open={saveDialogOpen}
        onOpenChange={setSaveDialogOpen}
        title="Save Outfit Look"
        description={`Saving ${saveDraft.itemIds.length} ${saveDraft.itemIds.length === 1 ? 'piece' : 'pieces'} to your private gallery.`}
      >
        <form onSubmit={handleConfirmSaveLook} className="space-y-3.5">
          <div>
            <Label htmlFor="outfit-save-name">Look Name</Label>
            <Input
              id="outfit-save-name"
              required
              value={saveDraft.name}
              placeholder="e.g. Friday Dinner Crisp"
              onChange={(e) => setSaveDraft((d) => ({ ...d, name: e.target.value }))}
            />
          </div>
          <div>
            <Label htmlFor="outfit-save-occasion">Occasion</Label>
            <Select
              id="outfit-save-occasion"
              value={saveDraft.occasion}
              onValueChange={(value) => setSaveDraft((d) => ({ ...d, occasion: value }))}
              options={SAVE_OCCASION_OPTIONS}
            />
          </div>
          <div>
            <Label htmlFor="outfit-save-notes">Notes</Label>
            <Input
              id="outfit-save-notes"
              value={saveDraft.notes}
              placeholder="Optional styling reminder…"
              onChange={(e) => setSaveDraft((d) => ({ ...d, notes: e.target.value }))}
            />
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-3">
            <Button type="button" variant="outline" onClick={() => setSaveDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createOutfit.isPending}>
              {createOutfit.isPending ? 'Saving…' : 'Save Look'}
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      <AiPromptBridgeModal
        open={bridgeOpen}
        onClose={() => setBridgeOpen(false)}
        title="Smart Stylist · Chatbot Bridge"
        subtitle="Copy your real closet inventory prompt into any free chatbot, then paste its JSON outfit picks back here."
        prompt={bridgePrompt}
        replyPlaceholder='{"looks":[{"title":"Crisp Evening Look","itemIds":[1,2],"whyItWorks":"..."}]}'
        applyLabel="Apply Outfits"
        onApplyReply={handleApplyBridgeReply}
      />
    </div>
  );
}
