import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Download,
  Footprints,
  Gem,
  Heart,
  ImagePlus,
  Layers,
  Pencil,
  Plus,
  Search,
  Shirt,
  Sparkles,
  Trash2,
  Upload,
  Watch,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  WARDROBE_CATEGORIES,
  WARDROBE_OCCASIONS,
  WARDROBE_SEASONS,
  exportWardrobeCsv,
  parseWardrobeImport,
  queryWardrobeInventory,
} from '@life-os/shared';
import { Button, Card, Input, Label, ResponsiveSheet, Select } from '../ui/primitives.jsx';
import { EmptyState } from '../states/States.jsx';
import { BulkPhotoModal } from './BulkPhotoModal.jsx';
import {
  CATEGORY_LABELS,
  OCCASION_LABELS,
  SEASON_LABELS,
  formatRupeesWhole,
  getColorHex,
  splitColorInput,
  useBulkCreateWardrobeItems,
  useCreateWardrobeItem,
  useDeleteWardrobeItem,
  useUpdateWardrobeItem,
  useWearWardrobeItem,
} from '../../hooks/useWardrobeQueries.js';
import {
  deleteWardrobePhoto,
  getWardrobePhotoUrl,
  processClothingImage,
  saveWardrobePhoto,
} from '../../lib/wardrobeMediaDb.js';
import { cn, newUuid } from '../../lib/utils.js';

const CATEGORY_ICON_MAP = {
  tops: Shirt,
  bottoms: Layers,
  dresses: Sparkles,
  ethnic: Sparkles,
  outerwear: Shirt,
  footwear: Footprints,
  watches: Watch,
  bags: Briefcase,
  accessories: Gem,
};

const CATEGORY_OPTIONS = WARDROBE_CATEGORIES.map((cat) => ({
  value: cat,
  label: CATEGORY_LABELS[cat] || cat,
}));

const SEASON_OPTIONS = WARDROBE_SEASONS.map((season) => ({
  value: season,
  label: SEASON_LABELS[season] || season,
}));

const QUICK_ASK_CHIPS = ['white sneakers', 'black trousers', 'festive', 'work shirts'];

const EMPTY_FORM = {
  name: '',
  category: 'tops',
  colorText: '',
  brand: '',
  season: 'all',
  occasions: ['casual'],
  purchasePrice: '',
  wearCount: '0',
  favorite: false,
  notes: '',
};

const CSV_TEMPLATE = [
  'name,category,color,brand,size,season,occasions,purchase_price,wear_count,last_worn_at,notes',
  'Crisp White Oxford Shirt,tops,white,Uniqlo,M,all,work;casual,1999,8,2026-12-20,Cotton breathable fit',
  'White Canvas Sneakers,footwear,white,Converse,UK 8,all,casual;travel,3499,14,2026-12-26,Daily staple',
].join('\n');

export function CategoryIcon({ category, className = 'h-6 w-6' }) {
  const Icon = CATEGORY_ICON_MAP[category] || Shirt;
  return <Icon className={className} aria-hidden="true" />;
}

export function WardrobeItemThumb({
  userId,
  item,
  sizeClass = 'h-20 w-20',
  iconClass = 'h-7 w-7',
}) {
  const [url, setUrl] = useState(null);
  const imageId = item?.local_image_id;

  useEffect(() => {
    let active = true;
    if (!userId || !imageId) {
      setUrl(null);
      return undefined;
    }
    getWardrobePhotoUrl(userId, imageId).then((resolved) => {
      if (active) setUrl(resolved);
    });
    return () => {
      active = false;
    };
  }, [userId, imageId]);

  if (url) {
    return (
      <img
        src={url}
        alt={item?.name || 'Wardrobe item'}
        className={cn(
          sizeClass,
          'shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] object-cover',
        )}
      />
    );
  }

  return (
    <div
      className={cn(
        sizeClass,
        'flex shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)]',
      )}
    >
      <CategoryIcon category={item?.category} className={iconClass} />
    </div>
  );
}

export function ColorDots({ colors = [], max = 4 }) {
  const list = Array.isArray(colors) ? colors.filter(Boolean) : [];
  if (list.length === 0) return null;
  const shown = list.slice(0, max);

  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label={`Colors: ${list.join(', ')}`}>
      {shown.map((color) => (
        <span
          key={color}
          title={color}
          className="inline-flex h-3.5 w-3.5 rounded-full border border-[var(--border)]"
          style={{ backgroundColor: getColorHex(color) }}
        />
      ))}
      {list.length > max && (
        <span className="text-[11px] text-[var(--text-muted)]">+{list.length - max}</span>
      )}
    </div>
  );
}

export function computeItemCpw(item) {
  const price =
    item?.purchase_price === null || item?.purchase_price === undefined
      ? null
      : Number(item.purchase_price);
  const wears = Math.max(0, Number(item?.wear_count) || 0);
  if (price === null || !Number.isFinite(price)) return null;
  if (wears <= 0) return { label: formatRupeesWhole(price), sublabel: 'unworn' };
  return { label: `${formatRupeesWhole(price / wears)}/wear`, sublabel: formatRupeesWhole(price) };
}

function downloadTextFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ClosetTab({ user, items = [] }) {
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [askInput, setAskInput] = useState('');
  const [submittedAsk, setSubmittedAsk] = useState('');
  const [itemSheetOpen, setItemSheetOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [pendingBlob, setPendingBlob] = useState(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState(null);
  const [clearExistingPhoto, setClearExistingPhoto] = useState(false);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [importSheetOpen, setImportSheetOpen] = useState(false);
  const [importFormat, setImportFormat] = useState('csv');
  const [importText, setImportText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const singlePhotoInputRef = useRef(null);
  const importFileInputRef = useRef(null);

  const createItem = useCreateWardrobeItem();
  const updateItem = useUpdateWardrobeItem();
  const deleteItem = useDeleteWardrobeItem();
  const wearItem = useWearWardrobeItem();
  const bulkCreate = useBulkCreateWardrobeItems();

  useEffect(() => {
    return () => {
      if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
    };
  }, [pendingPreviewUrl]);

  const categoryCounts = useMemo(() => {
    const counts = { all: items.length };
    for (const cat of WARDROBE_CATEGORIES) counts[cat] = 0;
    for (const item of items) {
      if (item.category in counts) counts[item.category] += 1;
    }
    return counts;
  }, [items]);

  const activeAskQuery = askInput.trim() || submittedAsk.trim();
  const askResult = useMemo(() => {
    if (!activeAskQuery) return null;
    return queryWardrobeInventory(items, activeAskQuery);
  }, [items, activeAskQuery]);

  const filteredItems = useMemo(() => {
    if (selectedCategory === 'all') return items;
    return items.filter((item) => item.category === selectedCategory);
  }, [items, selectedCategory]);

  const parsedImport = useMemo(() => {
    if (!importText.trim()) return null;
    return parseWardrobeImport(importText, importFormat);
  }, [importText, importFormat]);

  function resetPhotoDraft() {
    if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
    setPendingBlob(null);
    setPendingPreviewUrl(null);
    setClearExistingPhoto(false);
  }

  function openAddItem() {
    setEditingItem(null);
    setForm(EMPTY_FORM);
    resetPhotoDraft();
    setItemSheetOpen(true);
  }

  function openEditItem(item) {
    setEditingItem(item);
    setForm({
      name: item.name || '',
      category: item.category || 'tops',
      colorText: Array.isArray(item.colors) ? item.colors.join(', ') : '',
      brand: item.brand || '',
      season: item.season || 'all',
      occasions: Array.isArray(item.occasions) ? item.occasions : [],
      purchasePrice:
        item.purchase_price !== null && item.purchase_price !== undefined
          ? String(item.purchase_price)
          : '',
      wearCount: String(item.wear_count ?? 0),
      favorite: Boolean(item.favorite),
      notes: item.notes || '',
    });
    resetPhotoDraft();
    setItemSheetOpen(true);
  }

  async function handlePickSinglePhoto(file) {
    if (!file) return;
    try {
      const blob = await processClothingImage(file);
      if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
      setPendingBlob(blob);
      setPendingPreviewUrl(URL.createObjectURL(blob));
      setClearExistingPhoto(false);
      toast.success(`Photo cropped offline (${Math.max(1, Math.round(blob.size / 1024))} KB).`);
    } catch (err) {
      toast.error(err?.message || 'Could not process that image.');
    }
  }

  async function handleSaveItem(e) {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) {
      toast.error('Please enter an item name.');
      return;
    }

    const parsedPrice = form.purchasePrice === '' ? null : Number(form.purchasePrice);
    if (parsedPrice !== null && (!Number.isFinite(parsedPrice) || parsedPrice < 0)) {
      toast.error('Enter a valid non-negative price.');
      return;
    }

    let nextLocalImageId = editingItem?.local_image_id ?? null;
    let newlySavedImageId = null;

    try {
      if (pendingBlob && user?.id) {
        newlySavedImageId = newUuid();
        await saveWardrobePhoto(user.id, newlySavedImageId, pendingBlob);
        nextLocalImageId = newlySavedImageId;
      } else if (clearExistingPhoto) {
        nextLocalImageId = null;
      }

      const payload = {
        name,
        category: form.category,
        colors: splitColorInput(form.colorText),
        color: (splitColorInput(form.colorText)[0] || '').slice(0, 40),
        brand: form.brand.trim(),
        seasons: [form.season],
        season: form.season,
        occasions: form.occasions,
        purchase_price: parsedPrice,
        wear_count: Math.max(0, Math.floor(Number(form.wearCount) || 0)),
        favorite: form.favorite,
        notes: form.notes.trim(),
        local_image_id: nextLocalImageId,
      };

      if (editingItem) {
        await updateItem.mutateAsync({ id: editingItem.id, ...payload });
        if ((newlySavedImageId || clearExistingPhoto) && editingItem.local_image_id && user?.id) {
          deleteWardrobePhoto(user.id, editingItem.local_image_id);
        }
        toast.success('Item updated.');
      } else {
        await createItem.mutateAsync(payload);
        toast.success('Item added to your private closet.');
      }
      resetPhotoDraft();
      setItemSheetOpen(false);
    } catch (err) {
      if (newlySavedImageId && user?.id) {
        deleteWardrobePhoto(user.id, newlySavedImageId);
      }
      toast.error(err?.message || 'Could not save wardrobe item.');
    }
  }

  async function handleConfirmDelete(item) {
    try {
      await deleteItem.mutateAsync(item.id);
      if (item.local_image_id && user?.id) {
        deleteWardrobePhoto(user.id, item.local_image_id);
      }
      setConfirmDeleteId(null);
      toast.success(`Removed "${item.name}".`);
    } catch (err) {
      toast.error(err?.message || 'Could not remove item.');
    }
  }

  async function handleToggleFavorite(item) {
    try {
      await updateItem.mutateAsync({ id: item.id, favorite: !item.favorite });
    } catch (err) {
      toast.error(err?.message || 'Could not update favorite.');
    }
  }

  function handleWearOne(item) {
    wearItem.mutate(item.id, {
      onSuccess() {
        toast.success(`Logged +1 wear for ${item.name}.`);
      },
    });
  }

  function handleAskSubmit(e) {
    e.preventDefault();
    setSubmittedAsk(askInput.trim());
  }

  function handleExportCsv() {
    if (items.length === 0) {
      toast.error('Add at least one item before exporting.');
      return;
    }
    downloadTextFile('private-wardrobe.csv', exportWardrobeCsv(items), 'text/csv;charset=utf-8');
    toast.success('Exported CSV.');
  }

  function handleExportJson() {
    if (items.length === 0) {
      toast.error('Add at least one item before exporting.');
      return;
    }
    const clean = items.map((item) => ({
      name: item.name,
      category: item.category,
      colors: item.colors,
      color: item.color,
      brand: item.brand,
      seasons: item.seasons,
      season: item.season,
      occasions: item.occasions,
      purchase_price: item.purchase_price,
      wear_count: item.wear_count,
      last_worn_at: item.last_worn_at,
      notes: item.notes,
    }));
    downloadTextFile(
      'private-wardrobe.json',
      JSON.stringify({ items: clean }, null, 2),
      'application/json;charset=utf-8',
    );
    toast.success('Exported JSON.');
  }

  async function handleImportFile(file) {
    if (!file) return;
    const isJson = file.name.toLowerCase().endsWith('.json') || file.type.includes('json');
    setImportFormat(isJson ? 'json' : 'csv');
    const text = await file.text();
    setImportText(text);
  }

  async function handleConfirmImport() {
    if (!parsedImport || parsedImport.items.length === 0) {
      toast.error('No valid items found to import.');
      return;
    }
    try {
      const res = await bulkCreate.mutateAsync(parsedImport.items);
      toast.success(`Imported ${res.count} item${res.count === 1 ? '' : 's'}.`);
      setImportText('');
      setImportSheetOpen(false);
    } catch (err) {
      toast.error(err?.message || 'Import failed.');
    }
  }

  const isSaving = createItem.isPending || updateItem.isPending;

  return (
    <div className="space-y-5">
      {/* Duplicate Guard Ask Bar */}
      <Card className="frosted-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--text)]">
              Ask Your Closet
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Duplicate guard — check what you already own before shopping.
            </p>
          </div>
        </div>

        <form onSubmit={handleAskSubmit} className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1 min-w-0">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <Input
              value={askInput}
              onChange={(e) => setAskInput(e.target.value)}
              placeholder="Do I own white sneakers?"
              aria-label="Ask your closet"
              className="pl-9 pr-10"
            />
            {askInput && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setAskInput('');
                  setSubmittedAsk('');
                }}
                className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
          <Button type="submit" className="shrink-0">
            Ask
          </Button>
        </form>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {QUICK_ASK_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => {
                const q = `Do I own ${chip}?`;
                setAskInput(q);
                setSubmittedAsk(q);
              }}
              className="min-h-11 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              {chip}
            </button>
          ))}
        </div>

        {askResult && (
          <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/70 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-[var(--text)]">{askResult.summary}</p>
              <span
                className={cn(
                  'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold',
                  askResult.count > 0
                    ? 'bg-[#2F9E74]/15 text-[var(--leaf-text)]'
                    : 'bg-[var(--surface)] text-[var(--text-muted)] border border-[var(--border)]',
                )}
              >
                {askResult.count} {askResult.count === 1 ? 'match' : 'matches'}
              </span>
            </div>

            {askResult.matches.length > 0 && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {askResult.matches.slice(0, 6).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2"
                  >
                    <WardrobeItemThumb
                      userId={user?.id}
                      item={item}
                      sizeClass="h-12 w-12"
                      iconClass="h-5 w-5"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[var(--text)]">
                        {item.name}
                      </p>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-[var(--text-muted)]">
                        <ColorDots colors={item.colors} max={3} />
                        <span>{item.wear_count} wears</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={openAddItem}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Item
          </Button>
          <Button type="button" variant="secondary" onClick={() => setBulkModalOpen(true)}>
            <ImagePlus className="h-4 w-4" aria-hidden="true" />
            Bulk Drop Photos
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setImportSheetOpen(true)}
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            Import
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={handleExportCsv}>
            <Download className="h-4 w-4" aria-hidden="true" />
            CSV
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={handleExportJson}>
            <Download className="h-4 w-4" aria-hidden="true" />
            JSON
          </Button>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div
        role="group"
        aria-label="Filter by category"
        className="frosted-card flex flex-wrap gap-1.5 rounded-2xl p-2"
      >
        <button
          type="button"
          aria-pressed={selectedCategory === 'all'}
          onClick={() => setSelectedCategory('all')}
          className={cn(
            'min-h-11 rounded-full border px-3.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
            selectedCategory === 'all'
              ? 'border-[#F2A61D] bg-[#F2A61D] text-[var(--text)]'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]',
          )}
        >
          All ({categoryCounts.all})
        </button>
        {WARDROBE_CATEGORIES.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              aria-pressed={active}
              onClick={() => setSelectedCategory(cat)}
              className={cn(
                'min-h-11 rounded-full border px-3.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                active
                  ? 'border-[#F2A61D] bg-[#F2A61D] text-[var(--text)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]',
              )}
            >
              {CATEGORY_LABELS[cat]} ({categoryCounts[cat] || 0})
            </button>
          );
        })}
      </div>

      {/* Items Grid */}
      {filteredItems.length === 0 ? (
        <EmptyState
          icon={Shirt}
          title={items.length === 0 ? 'Your closet is empty' : 'No pieces in this category'}
          description={
            items.length === 0
              ? 'Add your first piece or bulk-drop photos. Everything stays private to you.'
              : 'Try another category pill or add a piece to this section.'
          }
          actionLabel={items.length === 0 ? 'Add First Item' : 'Show All Items'}
          onAction={() => (items.length === 0 ? openAddItem() : setSelectedCategory('all'))}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredItems.map((item) => {
            const cpw = computeItemCpw(item);
            const isConfirmingDelete = confirmDeleteId === item.id;
            return (
              <article key={item.id} className="flat-panel flex min-w-0 flex-col rounded-2xl p-3.5">
                <div className="flex items-start gap-3">
                  <WardrobeItemThumb
                    userId={user?.id}
                    item={item}
                    sizeClass="h-20 w-20"
                    iconClass="h-8 w-8"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-1">
                      <h3 className="line-clamp-2 font-display text-base font-semibold leading-snug text-[var(--text)]">
                        {item.name}
                      </h3>
                      <button
                        type="button"
                        aria-label={
                          item.favorite ? `Unfavorite ${item.name}` : `Favorite ${item.name}`
                        }
                        aria-pressed={item.favorite}
                        onClick={() => handleToggleFavorite(item)}
                        className="flex h-11 w-11 -mr-2 -mt-2 shrink-0 items-center justify-center rounded-lg hover:bg-[var(--surface-muted)] cursor-pointer"
                      >
                        <Heart
                          className={cn(
                            'h-4 w-4',
                            item.favorite
                              ? 'fill-[#D6455D] text-[#D6455D]'
                              : 'text-[var(--text-muted)]',
                          )}
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                    <p className="text-xs text-[var(--text-muted)]">
                      {CATEGORY_LABELS[item.category] || item.category}
                      {item.brand ? ` • ${item.brand}` : ''}
                    </p>
                    <div className="mt-2">
                      <ColorDots colors={item.colors} />
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="inline-flex items-center rounded-full bg-[var(--surface-muted)] px-2.5 py-1 font-medium text-[var(--text)]">
                    {item.wear_count} {item.wear_count === 1 ? 'wear' : 'wears'}
                  </span>
                  {cpw ? (
                    <span className="inline-flex items-center rounded-full bg-[#2F9E74]/12 px-2.5 py-1 font-medium text-[var(--leaf-text)]">
                      {cpw.label}
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full border border-[var(--border)] px-2.5 py-1 text-[var(--text-muted)]">
                      No price
                    </span>
                  )}
                </div>

                <div className="mt-3 flex items-center gap-1.5 border-t border-[var(--border)] pt-3">
                  <Button
                    type="button"
                    size="sm"
                    variant="leaf"
                    className="flex-1 text-white"
                    onClick={() => handleWearOne(item)}
                  >
                    +1 Wear
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Edit ${item.name}`}
                    onClick={() => openEditItem(item)}
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  {isConfirmingDelete ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="danger"
                      onClick={() => handleConfirmDelete(item)}
                      disabled={deleteItem.isPending}
                    >
                      Confirm
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Delete ${item.name}`}
                      className="text-[var(--rose-text)]"
                      onClick={() => setConfirmDeleteId(item.id)}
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

      {/* Add / Edit Item Sheet */}
      <ResponsiveSheet
        open={itemSheetOpen}
        onOpenChange={(open) => {
          setItemSheetOpen(open);
          if (!open) resetPhotoDraft();
        }}
        title={editingItem ? 'Edit Wardrobe Item' : 'Add Wardrobe Item'}
        description="Optional photos are cropped offline and stored only on this device."
      >
        <form onSubmit={handleSaveItem} className="space-y-3.5">
          <div className="flex items-center gap-3">
            {pendingPreviewUrl ? (
              <img
                src={pendingPreviewUrl}
                alt="Selected item preview"
                className="h-16 w-16 shrink-0 rounded-xl border border-[var(--border)] object-cover"
              />
            ) : !clearExistingPhoto && editingItem?.local_image_id ? (
              <WardrobeItemThumb
                userId={user?.id}
                item={editingItem}
                sizeClass="h-16 w-16"
                iconClass="h-6 w-6"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)]">
                <CategoryIcon category={form.category} className="h-6 w-6" />
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <input
                ref={singlePhotoInputRef}
                type="file"
                accept="image/*"
                className="sr-only"
                aria-label="Choose item photo"
                onChange={(e) => {
                  handlePickSinglePhoto(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => singlePhotoInputRef.current?.click()}
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                {pendingPreviewUrl || (!clearExistingPhoto && editingItem?.local_image_id)
                  ? 'Replace Photo'
                  : 'Add Photo'}
              </Button>
              {(pendingPreviewUrl || (!clearExistingPhoto && editingItem?.local_image_id)) && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
                    setPendingBlob(null);
                    setPendingPreviewUrl(null);
                    setClearExistingPhoto(true);
                  }}
                >
                  Remove
                </Button>
              )}
            </div>
          </div>

          <div>
            <Label htmlFor="wardrobe-item-name">Name</Label>
            <Input
              id="wardrobe-item-name"
              required
              value={form.name}
              placeholder="e.g. White Linen Shirt"
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="wardrobe-item-category">Category</Label>
              <Select
                id="wardrobe-item-category"
                value={form.category}
                onValueChange={(value) => setForm((f) => ({ ...f, category: value }))}
                options={CATEGORY_OPTIONS}
              />
            </div>
            <div>
              <Label htmlFor="wardrobe-item-season">Season</Label>
              <Select
                id="wardrobe-item-season"
                value={form.season}
                onValueChange={(value) => setForm((f) => ({ ...f, season: value }))}
                options={SEASON_OPTIONS}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="wardrobe-item-colors">Colors (comma-separated)</Label>
              <Input
                id="wardrobe-item-colors"
                value={form.colorText}
                placeholder="white, navy"
                onChange={(e) => setForm((f) => ({ ...f, colorText: e.target.value }))}
              />
            </div>
            <div>
              <Label htmlFor="wardrobe-item-brand">Brand</Label>
              <Input
                id="wardrobe-item-brand"
                value={form.brand}
                placeholder="Optional"
                onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="wardrobe-item-price">Purchase Price (₹)</Label>
              <Input
                id="wardrobe-item-price"
                type="number"
                min="0"
                step="0.01"
                value={form.purchasePrice}
                placeholder="e.g. 2499"
                onChange={(e) => setForm((f) => ({ ...f, purchasePrice: e.target.value }))}
              />
            </div>
            <div>
              <Label htmlFor="wardrobe-item-wears">Wear Count</Label>
              <Input
                id="wardrobe-item-wears"
                type="number"
                min="0"
                step="1"
                value={form.wearCount}
                onChange={(e) => setForm((f) => ({ ...f, wearCount: e.target.value }))}
              />
            </div>
          </div>

          <div>
            <Label>Occasions</Label>
            <div className="flex flex-wrap gap-1.5">
              {WARDROBE_OCCASIONS.map((occ) => {
                const active = form.occasions.includes(occ);
                return (
                  <button
                    key={occ}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        occasions: active
                          ? f.occasions.filter((o) => o !== occ)
                          : [...f.occasions, occ],
                      }))
                    }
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

          <div>
            <Label htmlFor="wardrobe-item-notes">Notes</Label>
            <Input
              id="wardrobe-item-notes"
              value={form.notes}
              placeholder="Fit, fabric, care notes…"
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-3">
            <Button type="button" variant="outline" onClick={() => setItemSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? 'Saving…' : editingItem ? 'Save Changes' : 'Add to Closet'}
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Bulk Drop Photos Modal */}
      <BulkPhotoModal open={bulkModalOpen} onOpenChange={setBulkModalOpen} user={user} />

      {/* Import CSV / JSON Sheet */}
      <ResponsiveSheet
        open={importSheetOpen}
        onOpenChange={setImportSheetOpen}
        title="Import Wardrobe (CSV / JSON)"
        description="Bring in your closet list using our template or paste JSON/CSV."
      >
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {['csv', 'json'].map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  aria-pressed={importFormat === fmt}
                  onClick={() => setImportFormat(fmt)}
                  className={cn(
                    'min-h-11 rounded-lg border px-3 text-xs font-semibold uppercase cursor-pointer',
                    importFormat === fmt
                      ? 'border-[#F2A61D] bg-[#F2A61D] text-[var(--text)]'
                      : 'border-[var(--border)] text-[var(--text-muted)]',
                  )}
                >
                  {fmt}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  downloadTextFile('wardrobe-template.csv', CSV_TEMPLATE, 'text/csv;charset=utf-8')
                }
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Template
              </Button>
              <input
                ref={importFileInputRef}
                type="file"
                accept=".csv,.json,text/csv,application/json"
                className="sr-only"
                aria-label="Upload wardrobe import file"
                onChange={(e) => {
                  handleImportFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => importFileInputRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Choose File
              </Button>
            </div>
          </div>

          <div>
            <Label htmlFor="wardrobe-import-text">Paste {importFormat.toUpperCase()} data</Label>
            <textarea
              id="wardrobe-import-text"
              rows={6}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={
                importFormat === 'csv'
                  ? CSV_TEMPLATE
                  : '[{ "name": "White Tee", "category": "tops", "color": "white" }]'
              }
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 font-mono text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus-visible:outline-2"
            />
          </div>

          {parsedImport && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs space-y-1">
              <p className="font-semibold text-[var(--text)]">
                Ready to import {parsedImport.items.length} item
                {parsedImport.items.length === 1 ? '' : 's'}
              </p>
              {parsedImport.errors.length > 0 && (
                <p className="text-[var(--rose-text)]">{parsedImport.errors[0]}</p>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-3">
            <Button type="button" variant="outline" onClick={() => setImportSheetOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!parsedImport?.items.length || bulkCreate.isPending}
              onClick={handleConfirmImport}
            >
              {bulkCreate.isPending ? 'Importing…' : 'Import Items'}
            </Button>
          </div>
        </div>
      </ResponsiveSheet>
    </div>
  );
}
