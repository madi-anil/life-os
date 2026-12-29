import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ImagePlus,
  RefreshCw,
  Save,
  Smile,
  Sparkles,
  Star,
  Trash2,
  Type,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  DEFAULT_VISION_CATEGORIES,
  DEFAULT_VISION_YEAR,
  VISION_STUDIO_MODES,
  buildBonusBoardPrompt,
  buildMasterImagePrompt,
  getVisionTemplateById,
} from '@life-os/shared';
import { api } from '../api/client.js';
import { useSaveVision, useVision } from '../hooks/useQueries.js';
import { ErrorState, VisionSkeleton } from '../components/states/States.jsx';
import { VisionBoardsToolbar } from '../components/VisionBoardsToolbar.jsx';
import {
  WALLPAPER_MODE_LABELS,
  exportWallpaperPng,
  renderWallpaperToCanvas,
} from '../components/widgets/WallpaperExport.jsx';
import { Button, Input, Label, ResponsiveSheet } from '../components/ui/primitives.jsx';
import { VISION_STICKERS } from '../lib/constants.js';
import { cloudinaryOptimizedUrl, newUuid } from '../lib/utils.js';

export default function VisionBoard() {
  const visionQuery = useVision(DEFAULT_VISION_YEAR);
  const saveVision = useSaveVision();

  const [activeBoardId, setActiveBoardId] = useState(null);
  const [activeBoardMeta, setActiveBoardMeta] = useState(null);
  const [savingMulti, setSavingMulti] = useState(false);
  const [promptOpen, setPromptOpen] = useState(false);
  const [masterImagePrompt, setMasterImagePrompt] = useState('');
  const [northStar, setNorthStar] = useState({});
  const [boardProfile, setBoardProfile] = useState([]);
  const [styleLine, setStyleLine] = useState('');

  const [anchorQuote, setAnchorQuote] = useState('');
  const [categories, setCategories] = useState(DEFAULT_VISION_CATEGORIES);
  const [activeCatId, setActiveCatId] = useState(DEFAULT_VISION_CATEGORIES[0].id);
  const [dirty, setDirty] = useState(false);

  const [wallpaperMode, setWallpaperMode] = useState('dots');
  const [previewOrientation, setPreviewOrientation] = useState('portrait');

  const [textOpen, setTextOpen] = useState(false);
  const [stickerOpen, setStickerOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [exporting, setExporting] = useState(null);

  const fileInputRef = useRef(null);
  const previewCanvasRef = useRef(null);
  const dirtyRef = useRef(dirty);
  const activeBoardIdRef = useRef(activeBoardId);

  useEffect(() => {
    activeBoardIdRef.current = activeBoardId;
  }, [activeBoardId]);

  const applyBoard = useCallback((board) => {
    if (!board) {
      setActiveBoardId(null);
      setActiveBoardMeta(null);
      return;
    }
    const nextAreas =
      Array.isArray(board.areas) && board.areas.length > 0
        ? board.areas.map((a, idx) => ({
            id: a.id || `area-${idx + 1}`,
            name: a.name || `Area ${idx + 1}`,
            items: Array.isArray(a.items) ? a.items : [],
          }))
        : DEFAULT_VISION_CATEGORIES;
    setActiveBoardId(board.id);
    setActiveBoardMeta({
      title: board.title,
      template_id: board.template_id,
      palette: board.palette || {},
      north_star: board.north_star || {},
      style_line: board.style_line || '',
    });
    setAnchorQuote(board.anchor_quote || '');
    setCategories(nextAreas);
    setActiveCatId(nextAreas[0].id);
    setBoardProfile(Array.isArray(board.profile) ? board.profile : []);
    setNorthStar(board.north_star || {});
    setStyleLine(board.style_line || '');
    setMasterImagePrompt(board.master_image_prompt || '');
    if (board.wallpaper_mode && VISION_STUDIO_MODES.includes(board.wallpaper_mode)) {
      setWallpaperMode(board.wallpaper_mode);
    }
    setDirty(false);
  }, []);

  const handleBoardsLoaded = useCallback(
    (boards) => {
      if (!Array.isArray(boards) || boards.length === 0) return;
      const currentId = activeBoardIdRef.current;
      if (!currentId && !dirtyRef.current) {
        applyBoard(boards[0]);
      } else if (currentId) {
        const refreshed = boards.find((b) => b.id === currentId);
        if (refreshed) {
          setActiveBoardMeta({
            title: refreshed.title,
            template_id: refreshed.template_id,
            palette: refreshed.palette || {},
            north_star: refreshed.north_star || {},
            style_line: refreshed.style_line || '',
          });
          setBoardProfile(Array.isArray(refreshed.profile) ? refreshed.profile : []);
          setNorthStar(refreshed.north_star || {});
          setStyleLine(refreshed.style_line || '');
          setMasterImagePrompt(refreshed.master_image_prompt || '');
        }
      }
    },
    [applyBoard],
  );

  const visionSnapshot = useMemo(
    () => ({
      year: DEFAULT_VISION_YEAR,
      anchor_quote: anchorQuote,
      categories,
    }),
    [anchorQuote, categories],
  );

  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);

  useEffect(() => {
    const v = visionQuery.data?.vision;
    if (!v || dirtyRef.current || activeBoardIdRef.current) return;
    setAnchorQuote(v.anchor_quote || '');
    const cats =
      Array.isArray(v.categories) && v.categories.length > 0
        ? v.categories
        : DEFAULT_VISION_CATEGORIES;
    setCategories(cats);
    if (!cats.some((c) => c.id === activeCatId)) {
      setActiveCatId(cats[0].id);
    }
    setDirty(false);
  }, [visionQuery.data]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return undefined;
    let cancelled = false;

    const timer = setTimeout(() => {
      renderWallpaperToCanvas(canvas, {
        vision: visionSnapshot,
        orientation: previewOrientation,
        mode: wallpaperMode,
        boardMeta: activeBoardMeta
          ? { ...activeBoardMeta, north_star: northStar }
          : { north_star: northStar },
      }).catch(() => {
        if (!cancelled) {
          // Ignore preview render glitches during rapid edits
        }
      });
    }, 120);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [visionSnapshot, previewOrientation, wallpaperMode, activeBoardMeta, northStar]);

  if (visionQuery.isLoading) return <VisionSkeleton />;
  if (visionQuery.isError) {
    return (
      <ErrorState
        message="Could not load your vision board."
        onRetry={() => visionQuery.refetch()}
      />
    );
  }

  const activeCategory = categories.find((c) => c.id === activeCatId) || categories[0];

  function addItemToActive(item) {
    setCategories((prev) =>
      prev.map((cat) =>
        cat.id === activeCategory.id ? { ...cat, items: [...cat.items, item] } : cat,
      ),
    );
    setDirty(true);
  }

  function removeItem(catId, itemId) {
    setCategories((prev) =>
      prev.map((cat) =>
        cat.id === catId ? { ...cat, items: cat.items.filter((i) => i.id !== itemId) } : cat,
      ),
    );
    setDirty(true);
  }

  function renameCategory(catId, name) {
    setCategories((prev) => prev.map((cat) => (cat.id === catId ? { ...cat, name } : cat)));
    setDirty(true);
  }

  async function handleSave() {
    if (activeBoardId) {
      setSavingMulti(true);
      try {
        const res = await api.patch(`/api/vision/boards/${activeBoardId}`, {
          anchor_quote: anchorQuote.trim(),
          areas: categories,
          wallpaper_mode: wallpaperMode,
          profile: boardProfile,
          north_star: northStar,
          style_line: styleLine,
          master_image_prompt: masterImagePrompt,
        });
        if (res?.board) {
          setActiveBoardMeta({
            title: res.board.title,
            template_id: res.board.template_id,
            palette: res.board.palette || {},
            north_star: res.board.north_star || {},
            style_line: res.board.style_line || '',
          });
          setMasterImagePrompt(res.board.master_image_prompt || masterImagePrompt);
        }
        setDirty(false);
        toast.success('Vision board saved');
      } catch (err) {
        toast.error(err.message || 'Could not save vision board');
      } finally {
        setSavingMulti(false);
      }
      return;
    }

    try {
      await saveVision.mutateAsync({
        year: DEFAULT_VISION_YEAR,
        anchor_quote: anchorQuote.trim(),
        categories,
      });
      setDirty(false);
      toast.success('Vision board saved');
    } catch (err) {
      toast.error(err.message || 'Could not save vision board');
    }
  }

  function handleAddText(event) {
    event.preventDefault();
    if (!noteText.trim()) return;
    addItemToActive({
      id: newUuid(),
      type: 'text',
      content: noteText.trim(),
      x: 10,
      y: 10,
      w: 40,
      h: 20,
      rotate: 0,
    });
    setNoteText('');
    setTextOpen(false);
  }

  function handleAddSticker(sticker) {
    addItemToActive({
      id: newUuid(),
      type: 'sticker',
      content: `${sticker.symbol} ${sticker.label}`,
      x: 15,
      y: 15,
      w: 24,
      h: 14,
      rotate: 0,
    });
    setStickerOpen(false);
  }

  async function handleImagePicked(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!/^image\/(jpeg|jpg|png|webp|gif|avif|heic)$/i.test(file.type)) {
      toast.error('Please pick a JPEG, PNG, WebP, GIF, AVIF, or HEIC image');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image must be 5 MB or smaller');
      return;
    }

    setUploading(true);
    try {
      const sig = await api.post('/api/vision/uploads/signature', {
        contentType: file.type,
        fileSize: file.size,
      });

      const data = await api.uploadToCloudinary(sig, file);
      const verified = await api.post('/api/vision/uploads/verify', {
        public_id: data.public_id,
      });

      addItemToActive({
        id: newUuid(),
        type: 'image',
        content: verified.asset.secure_url,
        caption: file.name.slice(0, 60),
        x: 10,
        y: 10,
        w: 36,
        h: 36,
        rotate: 0,
      });
      toast.success('Image added — tap Save to persist');
    } catch (err) {
      toast.error(err.message || 'Could not upload image');
    } finally {
      setUploading(false);
    }
  }

  async function handleExport(orientation) {
    setExporting(orientation);
    const labelMap = {
      portrait: '1320×2868',
      iphone: '1290×2796',
      android: '1080×1920',
      landscape: '1920×1080',
      a2: '4961×7016 A2',
    };
    try {
      const result = await exportWallpaperPng({
        vision: visionSnapshot,
        orientation,
        mode: wallpaperMode,
        boardMeta: activeBoardMeta
          ? { ...activeBoardMeta, north_star: northStar }
          : { north_star: northStar },
      });
      if (!result.cancelled) {
        toast.success(`Exported ${labelMap[orientation] || orientation} PNG`);
      }
    } catch (err) {
      toast.error(err.message || 'Could not export wallpaper');
    } finally {
      setExporting(null);
    }
  }

  function handleRefreshPrompt() {
    const tpl = getVisionTemplateById(activeBoardMeta?.template_id);
    const nextPrompt = buildMasterImagePrompt({
      template: { ...tpl, palette: activeBoardMeta?.palette || tpl.palette },
      anchorQuote: anchorQuote.trim(),
      profile: boardProfile,
      northStar,
      styleLine: styleLine || undefined,
    });
    setMasterImagePrompt(nextPrompt);
    setDirty(true);
    toast.success('Prompt refreshed from board — tap Save to persist.');
  }

  async function handleCopyText(text, label) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast.success(label);
    } catch {
      toast.error('Could not copy automatically — select the text manually.');
    }
  }

  function handleSetNorthStarImage(url, caption) {
    setNorthStar((prev) => ({
      ...prev,
      imageUrl: url,
      sceneTitle: caption || prev.sceneTitle || 'North Star',
    }));
    setWallpaperMode('north-star');
    setDirty(true);
    toast.success('Set as North Star center image! Tap Save board to keep.');
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">Vision Board</h1>
          <p className="text-sm text-[var(--text-muted)]">
            {categories.length} focus area{categories.length === 1 ? '' : 's'} for 2027. Save
            changes and export wallpapers.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => handleExport('portrait')}
            disabled={Boolean(exporting)}
            aria-label="1320×2868"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {exporting === 'portrait' ? 'Exporting…' : '1320×2868'}
          </Button>
          <Button
            variant="outline"
            onClick={() => handleExport('landscape')}
            disabled={Boolean(exporting)}
            aria-label="1920×1080"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {exporting === 'landscape' ? 'Exporting…' : '1920×1080'}
          </Button>
          <Button onClick={handleSave} disabled={saveVision.isPending || savingMulti}>
            <Save className="h-4 w-4" aria-hidden="true" />
            {saveVision.isPending || savingMulti ? 'Saving…' : dirty ? 'Save board*' : 'Saved'}
          </Button>
        </div>
      </div>

      {/* Multi-board switcher & templates */}
      <VisionBoardsToolbar
        activeBoardId={activeBoardId}
        onSelectBoard={applyBoard}
        onBoardsLoaded={handleBoardsLoaded}
      />

      {activeBoardMeta && (
        <div className="flex flex-wrap items-center gap-2 px-1 text-xs text-[var(--text-muted)]">
          <span>
            Active board: <strong className="text-[var(--text)]">{activeBoardMeta.title}</strong>
          </span>
          {activeBoardMeta.palette && Object.values(activeBoardMeta.palette).length > 0 && (
            <span className="inline-flex items-center gap-1" aria-label="Board palette">
              {Object.values(activeBoardMeta.palette)
                .slice(0, 5)
                .map((hex, i) => (
                  <span
                    key={`${hex}-${i}`}
                    className="h-3 w-3 rounded-full border border-black/15"
                    style={{ backgroundColor: hex }}
                    aria-hidden="true"
                  />
                ))}
            </span>
          )}
        </div>
      )}

      {/* Anchor quote */}
      <div className="flat-panel rounded-2xl p-4">
        <Label htmlFor="anchor-quote">Anchor quote for 2027</Label>
        <Input
          id="anchor-quote"
          name="anchorQuote"
          value={anchorQuote}
          onChange={(e) => {
            setAnchorQuote(e.target.value);
            setDirty(true);
          }}
          maxLength={240}
          placeholder="One calm sentence that guides your year…"
        />
      </div>

      {/* 3-Mode Wallpaper Studio */}
      <section aria-label="Wallpaper Studio" className="flat-panel rounded-2xl p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
            <div>
              <h2 className="font-display text-lg font-semibold">Wallpaper Studio</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Portrait locks inside the middle 60% safe zone (below Dynamic Island &amp; above
                lockscreen buttons).
              </p>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Preview orientation"
            className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={previewOrientation === 'portrait'}
              onClick={() => setPreviewOrientation('portrait')}
              className={`min-h-11 rounded-md px-3 text-xs font-semibold cursor-pointer ${
                previewOrientation === 'portrait'
                  ? 'bg-[var(--surface)] text-[var(--text)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              Phone (1320×2868)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={previewOrientation === 'landscape'}
              onClick={() => setPreviewOrientation('landscape')}
              className={`min-h-11 rounded-md px-3 text-xs font-semibold cursor-pointer ${
                previewOrientation === 'landscape'
                  ? 'bg-[var(--surface)] text-[var(--text)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              Desktop (1920×1080)
            </button>
          </div>
        </div>

        <div role="tablist" aria-label="Wallpaper mode" className="mt-4 flex flex-wrap gap-2">
          {VISION_STUDIO_MODES.map((mode) => {
            const active = wallpaperMode === mode;
            return (
              <button
                key={mode}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setWallpaperMode(mode)}
                className={`min-h-11 rounded-lg border px-4 text-sm font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'border-[#14213D] bg-[#F2A61D] text-[#14213D]'
                    : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)] hover:bg-[var(--surface)]'
                }`}
              >
                {WALLPAPER_MODE_LABELS[mode]}
              </button>
            );
          })}
        </div>

        {/* Additional Step 5 Multi-Size Exports */}
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[var(--text-muted)]">More export sizes:</span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleExport('iphone')}
            disabled={Boolean(exporting)}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {exporting === 'iphone' ? 'Exporting…' : 'iPhone 1290×2796'}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleExport('android')}
            disabled={Boolean(exporting)}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {exporting === 'android' ? 'Exporting…' : 'Phone 1080×1920'}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleExport('a2')}
            disabled={Boolean(exporting)}
            title="Best exported on desktop browsers"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {exporting === 'a2' ? 'Rendering A2…' : 'A2 Print 4961×7016'}
          </Button>
        </div>

        {activeBoardMeta && (
          <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3">
            <button
              type="button"
              onClick={() => setPromptOpen((p) => !p)}
              className="flex min-h-11 w-full items-center justify-between gap-2 text-left text-sm font-semibold text-[var(--text)] cursor-pointer"
            >
              <span>9:16 AI Image Prompt &amp; Step 5 Guide</span>
              {promptOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
            {promptOpen && (
              <div className="mt-2 space-y-2.5 border-t border-[var(--border)] pt-3">
                <pre className="max-h-44 overflow-y-auto whitespace-pre-wrap rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-xs text-[var(--text-muted)]">
                  {masterImagePrompt ||
                    'No saved prompt yet — click "Refresh Prompt from Board" or use AI Coach.'}
                </pre>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!masterImagePrompt}
                    onClick={() => handleCopyText(masterImagePrompt, '9:16 prompt copied!')}
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copy 9:16 Prompt
                  </Button>
                  <Button size="sm" variant="outline" onClick={handleRefreshPrompt}>
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Refresh Prompt from Board
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      handleCopyText(
                        buildBonusBoardPrompt({
                          quote: anchorQuote || 'Make 2027 yours.',
                          style:
                            activeBoardMeta?.template_id === 'near-black-editorial'
                              ? 'near-black'
                              : 'editorial',
                        }),
                        'Step 5 arrange prompt copied!',
                      )
                    }
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copy Step 5 Arrange Prompt
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="mt-4 flex justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-4">
          <canvas
            ref={previewCanvasRef}
            aria-label={`${WALLPAPER_MODE_LABELS[wallpaperMode]} wallpaper preview`}
            className={
              previewOrientation === 'portrait'
                ? 'h-auto max-h-[420px] w-auto max-w-full rounded-xl border border-[var(--border)]'
                : 'h-auto max-h-[320px] w-full max-w-[560px] rounded-xl border border-[var(--border)]'
            }
          />
        </div>
      </section>

      {/* Category tabs + tools */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Vision categories">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={cat.id === activeCategory.id}
              onClick={() => setActiveCatId(cat.id)}
              className={`min-h-11 rounded-lg border px-4 text-sm font-semibold transition-colors cursor-pointer ${
                cat.id === activeCategory.id
                  ? 'border-[#14213D] bg-[#F2A61D] text-[#14213D]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-muted)]'
              }`}
            >
              {cat.name} ({cat.items.length})
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setTextOpen(true)}>
            <Type className="h-4 w-4" aria-hidden="true" />
            Add text
          </Button>
          <Button variant="secondary" onClick={() => setStickerOpen(true)}>
            <Smile className="h-4 w-4" aria-hidden="true" />
            Sticker
          </Button>
          <Button
            variant="secondary"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
          >
            <ImagePlus className="h-4 w-4" aria-hidden="true" />
            {uploading ? 'Uploading…' : 'Image'}
          </Button>
          <input
            ref={fileInputRef}
            id="vision-photo-file"
            name="visionPhoto"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/heic"
            className="sr-only"
            onChange={handleImagePicked}
            aria-label="Upload vision board image"
          />
        </div>
      </div>

      {/* Canvas for active category */}
      <section className="flat-panel rounded-2xl p-5 min-h-[360px]">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Label htmlFor="cat-rename" className="mb-0 text-xs text-[var(--text-muted)]">
            Area name
          </Label>
          <Input
            id="cat-rename"
            name="categoryName"
            value={activeCategory.name}
            onChange={(e) => renameCategory(activeCategory.id, e.target.value)}
            maxLength={40}
            className="max-w-xs"
          />
        </div>

        {activeCategory.items.length === 0 ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border)] px-4 text-center">
            <p className="text-sm font-medium text-[var(--text)]">This canvas is empty</p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Add a short note, a sticker, or an image (up to 5 MB).
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {activeCategory.items.map((item) => (
              <div
                key={item.id}
                className="relative rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3"
              >
                <button
                  type="button"
                  onClick={() => removeItem(activeCategory.id, item.id)}
                  aria-label="Remove item"
                  className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-lg bg-[var(--surface)]/90 text-[var(--text-muted)] hover:text-[var(--rose-text)] cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>

                {item.type === 'image' && (
                  <div className="space-y-2">
                    <div className="aspect-square w-full overflow-hidden rounded-lg bg-[var(--surface)]">
                      <img
                        src={cloudinaryOptimizedUrl(item.content, 600)}
                        alt={item.caption || 'Vision board image'}
                        loading="lazy"
                        crossOrigin="anonymous"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <Button
                      size="sm"
                      variant={northStar?.imageUrl === item.content ? 'primary' : 'outline'}
                      className="w-full"
                      onClick={() => handleSetNorthStarImage(item.content, item.caption)}
                    >
                      <Star className="h-3.5 w-3.5" aria-hidden="true" />
                      {northStar?.imageUrl === item.content ? 'North Star Center' : 'Set as North Star'}
                    </Button>
                  </div>
                )}

                {item.type === 'sticker' && (
                  <div className="flex min-h-[96px] items-center justify-center rounded-lg bg-[#F2A61D] px-4 py-6 font-display text-xl font-bold text-[#14213D]">
                    {item.content}
                  </div>
                )}

                {item.type === 'text' && (
                  <p className="min-h-[96px] pr-8 text-sm leading-relaxed text-[var(--text)]">
                    {item.content}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Text sheet */}
      <ResponsiveSheet open={textOpen} onOpenChange={setTextOpen} title="Add text note">
        <form onSubmit={handleAddText} className="space-y-4">
          <div>
            <Label htmlFor="vision-note">Short intention</Label>
            <Input
              id="vision-note"
              name="visionNote"
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="e.g. Run my first 10K in Bengaluru"
              maxLength={240}
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setTextOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Add to canvas</Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Sticker picker */}
      <ResponsiveSheet open={stickerOpen} onOpenChange={setStickerOpen} title="Pick a sticker">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {VISION_STICKERS.map((sticker) => (
            <button
              key={sticker.id}
              type="button"
              onClick={() => handleAddSticker(sticker)}
              className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-sm font-semibold hover:bg-[#F2A61D] hover:text-[#14213D] cursor-pointer"
            >
              <span className="text-xl" aria-hidden="true">
                {sticker.symbol}
              </span>
              <span>{sticker.label}</span>
            </button>
          ))}
        </div>
      </ResponsiveSheet>
    </div>
  );
}
