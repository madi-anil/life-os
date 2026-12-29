import { useEffect, useRef, useState } from 'react';
import { Check, ImagePlus, Loader2, ScanSearch, Trash2, UploadCloud } from 'lucide-react';
import { toast } from 'sonner';
import { WARDROBE_CATEGORIES } from '@life-os/shared';
import { Button, Input, Label, ResponsiveSheet, Select } from '../ui/primitives.jsx';
import {
  CATEGORY_LABELS,
  OCCASION_LABELS,
  splitColorInput,
  useBulkCreateWardrobeItems,
  useScanWardrobePhoto,
} from '../../hooks/useWardrobeQueries.js';
import {
  blobToDataUrl,
  deleteWardrobePhoto,
  processClothingImage,
  saveWardrobePhoto,
} from '../../lib/wardrobeMediaDb.js';
import { cn, newUuid } from '../../lib/utils.js';

const QUICK_OCCASIONS = ['casual', 'work', 'formal', 'party', 'festive'];
const CATEGORY_SELECT_OPTIONS = WARDROBE_CATEGORIES.map((cat) => ({
  value: cat,
  label: CATEGORY_LABELS[cat] || cat,
}));

function filenameToLabel(filename) {
  const base = String(filename || 'Wardrobe piece')
    .replace(/\.[^.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!base) return 'Wardrobe piece';
  return (base.charAt(0).toUpperCase() + base.slice(1)).slice(0, 80);
}

function formatKb(bytes) {
  return `${Math.max(1, Math.round((Number(bytes) || 0) / 1024))} KB`;
}

function formatMimeShort(mimeType) {
  if (mimeType === 'image/webp') return 'WebP';
  if (mimeType === 'image/jpeg') return 'JPEG';
  return 'Image';
}

export function BulkPhotoModal({ open, onOpenChange, user, onImported }) {
  const [drafts, setDrafts] = useState([]);
  const [processing, setProcessing] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [scanNotice, setScanNotice] = useState('');
  const [scanningId, setScanningId] = useState(null);
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef(null);
  const previewUrlsRef = useRef(new Set());
  const bulkCreate = useBulkCreateWardrobeItems();
  const scanPhoto = useScanWardrobePhoto();

  useEffect(() => {
    const urls = previewUrlsRef.current;
    return () => {
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
      urls.clear();
    };
  }, []);

  function clearAllDrafts() {
    for (const url of previewUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    previewUrlsRef.current.clear();
    setDrafts([]);
    setScanNotice('');
  }

  function handleOpenChange(nextOpen) {
    if (!nextOpen && !saving) {
      clearAllDrafts();
    }
    onOpenChange(nextOpen);
  }

  async function ingestFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => f && f.type?.startsWith('image/'));
    if (files.length === 0) {
      toast.error('Choose one or more image files (JPEG, PNG, or WebP).');
      return;
    }

    setProcessing(true);
    setScanNotice('');
    const nextDrafts = [];
    let failed = 0;

    for (const file of files.slice(0, 20)) {
      try {
        const blob = await processClothingImage(file);
        const previewUrl = URL.createObjectURL(blob);
        previewUrlsRef.current.add(previewUrl);
        nextDrafts.push({
          draftId: newUuid(),
          blob,
          previewUrl,
          sizeBytes: blob.size,
          mimeType: blob.type || 'image/webp',
          name: filenameToLabel(file.name),
          category: 'tops',
          colorText: '',
          occasions: ['casual'],
          purchasePrice: '',
        });
      } catch {
        failed += 1;
      }
    }

    setProcessing(false);
    if (nextDrafts.length > 0) {
      setDrafts((prev) => [...prev, ...nextDrafts]);
    }
    if (failed > 0) {
      toast.error(`Skipped ${failed} image${failed === 1 ? '' : 's'} that could not be processed.`);
    }
  }

  function updateDraft(draftId, patch) {
    setDrafts((prev) => prev.map((d) => (d.draftId === draftId ? { ...d, ...patch } : d)));
  }

  function toggleOccasion(draftId, occ) {
    setDrafts((prev) =>
      prev.map((d) => {
        if (d.draftId !== draftId) return d;
        const has = d.occasions.includes(occ);
        return {
          ...d,
          occasions: has ? d.occasions.filter((o) => o !== occ) : [...d.occasions, occ],
        };
      }),
    );
  }

  function removeDraft(draftId) {
    setDrafts((prev) => {
      const target = prev.find((d) => d.draftId === draftId);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
        previewUrlsRef.current.delete(target.previewUrl);
      }
      return prev.filter((d) => d.draftId !== draftId);
    });
  }

  async function handleScanDraft(draft) {
    setScanningId(draft.draftId);
    setScanNotice('');
    try {
      const imageDataUrl = await blobToDataUrl(draft.blob);
      const res = await scanPhoto.mutateAsync({
        imageDataUrl,
        hint: draft.name,
      });

      if (res?.mode === 'ai' && Array.isArray(res.items) && res.items.length > 0) {
        const [first, ...rest] = res.items;
        updateDraft(draft.draftId, {
          name: first.name || draft.name,
          category: WARDROBE_CATEGORIES.includes(first.category) ? first.category : draft.category,
          colorText: Array.isArray(first.colors) ? first.colors.join(', ') : draft.colorText,
          occasions:
            Array.isArray(first.occasions) && first.occasions.length > 0
              ? first.occasions
              : draft.occasions,
        });

        if (rest.length > 0) {
          const extras = rest.map((entry) => {
            const extraPreview = URL.createObjectURL(draft.blob);
            previewUrlsRef.current.add(extraPreview);
            return {
              draftId: newUuid(),
              blob: draft.blob,
              previewUrl: extraPreview,
              sizeBytes: draft.sizeBytes,
              mimeType: draft.mimeType,
              name: entry.name || draft.name,
              category: WARDROBE_CATEGORIES.includes(entry.category) ? entry.category : 'tops',
              colorText: Array.isArray(entry.colors) ? entry.colors.join(', ') : '',
              occasions:
                Array.isArray(entry.occasions) && entry.occasions.length > 0
                  ? entry.occasions
                  : ['casual'],
              purchasePrice: '',
            };
          });
          setDrafts((prev) => [...prev, ...extras]);
        }

        toast.success(
          `Tagged ${res.items.length} piece${res.items.length === 1 ? '' : 's'}. Review before saving.`,
        );
      } else {
        setScanNotice(
          res?.message ||
            'Automatic photo tagging is unavailable right now. Quick-tag each piece below.',
        );
      }
    } catch (err) {
      setScanNotice(
        err?.message || 'Could not scan this photo right now. Quick-tag each piece manually.',
      );
    } finally {
      setScanningId(null);
    }
  }

  async function handleSaveAll() {
    if (drafts.length === 0) return;
    const valid = drafts.filter((d) => String(d.name || '').trim().length > 0);
    if (valid.length === 0) {
      toast.error('Give at least one item a name before saving.');
      return;
    }

    setSaving(true);
    const savedImageIds = [];
    try {
      const payloads = [];
      for (const draft of valid) {
        const localImageId = newUuid();
        if (user?.id) {
          await saveWardrobePhoto(user.id, localImageId, draft.blob);
          savedImageIds.push(localImageId);
        }
        payloads.push({
          name: draft.name.trim(),
          category: draft.category,
          colors: splitColorInput(draft.colorText),
          seasons: ['all'],
          occasions: draft.occasions,
          purchase_price: draft.purchasePrice === '' ? null : Number(draft.purchasePrice),
          local_image_id: user?.id ? localImageId : null,
        });
      }

      const res = await bulkCreate.mutateAsync(payloads);
      const count = res?.count ?? payloads.length;
      toast.success(`Added ${count} item${count === 1 ? '' : 's'} privately to your closet.`);
      clearAllDrafts();
      onImported?.(count);
      onOpenChange(false);
    } catch (err) {
      if (user?.id) {
        await Promise.all(savedImageIds.map((id) => deleteWardrobePhoto(user.id, id)));
      }
      toast.error(err?.message || 'Could not save dropped photos.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={handleOpenChange}
      title="Bulk Drop Photos"
      description="Photos are auto-cropped to 512px (≤ 120 KB) and stored only on this device."
    >
      <div className="space-y-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            ingestFiles(e.dataTransfer?.files);
          }}
          className={cn(
            'flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-6 text-center transition-colors',
            dragOver
              ? 'border-[#F2A61D] bg-[#F2A61D]/10'
              : 'border-[var(--border)] bg-[var(--surface-muted)]/60',
          )}
        >
          <UploadCloud className="mb-2 h-8 w-8 text-[var(--text-muted)]" aria-hidden="true" />
          <p className="text-sm font-medium text-[var(--text)]">
            Drop clothing or outfit photos here
          </p>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Offline square center-crop • WebP/JPEG • stays private on your device
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            aria-label="Choose wardrobe photos"
            onChange={(e) => {
              ingestFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <Button
            type="button"
            variant="secondary"
            className="mt-3"
            disabled={processing || saving}
            onClick={() => fileInputRef.current?.click()}
          >
            {processing ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
            )}
            {processing ? 'Cropping photos…' : 'Select Photos'}
          </Button>
        </div>

        {scanNotice && (
          <div
            role="status"
            className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2.5 text-xs text-[var(--text-muted)]"
          >
            {scanNotice}
          </div>
        )}

        {drafts.length > 0 && (
          <div className="space-y-3 max-h-[45vh] overflow-y-auto pr-1">
            {drafts.map((draft) => {
              const isScanning = scanningId === draft.draftId;
              return (
                <div
                  key={draft.draftId}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 space-y-3"
                >
                  <div className="flex items-start gap-3">
                    <img
                      src={draft.previewUrl}
                      alt={draft.name || 'Cropped wardrobe preview'}
                      className="h-20 w-20 shrink-0 rounded-lg border border-[var(--border)] object-cover"
                    />
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center rounded-full bg-[var(--surface-muted)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                          {formatMimeShort(draft.mimeType)} • {formatKb(draft.sizeBytes)}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${draft.name}`}
                          onClick={() => removeDraft(draft.draftId)}
                          className="text-[var(--rose-text)]"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </div>
                      <Input
                        value={draft.name}
                        aria-label="Item name"
                        placeholder="Item name"
                        onChange={(e) => updateDraft(draft.draftId, { name: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <div>
                      <Label className="mb-1 text-xs">Category</Label>
                      <Select
                        aria-label="Category"
                        value={draft.category}
                        onValueChange={(value) => updateDraft(draft.draftId, { category: value })}
                        options={CATEGORY_SELECT_OPTIONS}
                      />
                    </div>
                    <div>
                      <Label className="mb-1 text-xs">Colors</Label>
                      <Input
                        value={draft.colorText}
                        placeholder="white, navy"
                        onChange={(e) => updateDraft(draft.draftId, { colorText: e.target.value })}
                      />
                    </div>
                    <div>
                      <Label className="mb-1 text-xs">Price (₹)</Label>
                      <Input
                        type="number"
                        min="0"
                        step="1"
                        value={draft.purchasePrice}
                        placeholder="Optional"
                        onChange={(e) =>
                          updateDraft(draft.draftId, { purchasePrice: e.target.value })
                        }
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_OCCASIONS.map((occ) => {
                        const active = draft.occasions.includes(occ);
                        return (
                          <button
                            key={occ}
                            type="button"
                            aria-pressed={active}
                            onClick={() => toggleOccasion(draft.draftId, occ)}
                            className={cn(
                              'min-h-11 rounded-full border px-3 text-xs font-medium transition-colors cursor-pointer',
                              active
                                ? 'border-[#F2A61D] bg-[#F2A61D]/20 text-[var(--text)]'
                                : 'border-[var(--border)] bg-transparent text-[var(--text-muted)] hover:bg-[var(--surface-muted)]',
                            )}
                          >
                            {OCCASION_LABELS[occ] || occ}
                          </button>
                        );
                      })}
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isScanning || saving}
                      onClick={() => handleScanDraft(draft)}
                    >
                      {isScanning ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <ScanSearch className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {isScanning ? 'Scanning…' : 'Scan Outfit Photo'}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border)] pt-3">
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={() => handleOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={drafts.length === 0 || processing || saving}
            onClick={handleSaveAll}
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Check className="h-4 w-4" aria-hidden="true" />
            )}
            {saving
              ? 'Saving…'
              : `Save ${drafts.length} ${drafts.length === 1 ? 'Item' : 'Items'}`}
          </Button>
        </div>
      </div>
    </ResponsiveSheet>
  );
}
