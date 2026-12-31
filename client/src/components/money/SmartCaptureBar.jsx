import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  Camera,
  Check,
  ClipboardPaste,
  Edit3,
  Lock,
  ShieldCheck,
  Sparkles,
  Tag,
  X,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  EXPENSE_CATEGORIES,
  EXPENSE_ENTRY_TYPES,
  EXPENSE_SOURCES,
  PAYMENT_METHODS,
  computeUtrDedupeKey,
  parseBankSms,
  parseExpenseShorthand,
  todayInTz,
} from '@life-os/shared';
import { api } from '../../api/client.js';
import { useCreateExpense } from '../../hooks/useQueries.js';
import { consumePendingShare } from '../../lib/shareTargetDb.js';
import { downscaleImageToDataUrl, extractUpiFromImage } from '../../lib/upiOcr.js';
import { formatINR, formatReadableDate, newUuid } from '../../lib/utils.js';
import { Button, Input, Label, Select } from '../ui/primitives.jsx';
import VoiceExpenseButton from './VoiceExpenseButton.jsx';

const ENTRY_TYPE_OPTIONS = EXPENSE_ENTRY_TYPES.map((t) => ({
  value: t,
  label: t === 'income' ? 'Income' : 'Expense',
}));

const PAYMENT_METHOD_LABELS = {
  upi: 'UPI',
  card: 'Card',
  cash: 'Cash',
  bank_transfer: 'Bank transfer',
  other: 'Other',
};

const PAYMENT_METHOD_OPTIONS = PAYMENT_METHODS.map((m) => ({
  value: m,
  label: PAYMENT_METHOD_LABELS[m] || m,
}));

function normalizeCategory(raw) {
  if (!raw) return 'Other';
  const match = EXPENSE_CATEGORIES.find(
    (c) => c.toLowerCase() === String(raw).trim().toLowerCase(),
  );
  return match || 'Other';
}

function normalizeEntryType(raw) {
  const val = String(raw || 'expense')
    .trim()
    .toLowerCase();
  if (val === 'income' || val === 'credit') return 'income';
  return 'expense';
}

function normalizePaymentMethod(raw) {
  if (!raw) return 'upi';
  const val = String(raw).trim().toLowerCase();
  if (['gpay', 'phonepe', 'paytm', 'bhim', 'cred', 'upi'].includes(val)) return 'upi';
  if (['credit_card', 'debit_card', 'card'].includes(val)) return 'card';
  if (val === 'cash') return 'cash';
  if (['imps', 'neft', 'rtgs', 'netbanking', 'bank_transfer', 'bank'].includes(val)) {
    return 'bank_transfer';
  }
  return PAYMENT_METHODS.includes(val) ? val : 'other';
}

function normalizeSource(raw, fallback = 'manual') {
  const val = String(raw || fallback)
    .trim()
    .toLowerCase();
  return EXPENSE_SOURCES.includes(val) ? val : fallback;
}

function normalizeTags(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const tag of raw) {
    const clean = String(tag || '')
      .trim()
      .replace(/^#+/, '')
      .toLowerCase()
      .slice(0, 32);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out.slice(0, 10);
}

function normalizeParsedDraft(raw, fallbackDate, defaultSource = 'manual') {
  if (!raw || typeof raw !== 'object') return null;
  const numericAmount = Number(raw.amount);
  const hasValidAmount = Number.isFinite(numericAmount) && numericAmount > 0;
  const spentOn =
    typeof (raw.spent_on ?? raw.date) === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(raw.spent_on ?? raw.date)
      ? (raw.spent_on ?? raw.date)
      : fallbackDate;

  const merchant =
    typeof raw.merchant === 'string' && raw.merchant.trim()
      ? raw.merchant.trim().slice(0, 120)
      : null;
  const title = String(raw.title || merchant || '')
    .trim()
    .slice(0, 160);

  return {
    title: title || 'Expense',
    merchant,
    amount: hasValidAmount ? Number(numericAmount.toFixed(2)) : '',
    category: normalizeCategory(raw.category),
    entry_type: normalizeEntryType(raw.entry_type ?? raw.entryType ?? raw.type),
    payment_method: normalizePaymentMethod(raw.payment_method ?? raw.paymentMethod ?? raw.method),
    app: raw.app || null,
    tags: normalizeTags(raw.tags),
    spent_on: spentOn > fallbackDate ? fallbackDate : spentOn,
    utr: raw.utr ? String(raw.utr).trim() : null,
    dedupe_hash: raw.dedupe_hash ?? raw.dedupeHash ?? null,
    source: normalizeSource(raw.source, defaultSource),
    confidence: raw.confidence ?? null,
  };
}

function parseTextInput(rawText, today, origin = 'manual') {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return null;

  try {
    const sms = parseBankSms(trimmed, { today, timeZone: 'Asia/Kolkata' });
    if (sms?.ok && Number(sms.amount) > 0) {
      return normalizeParsedDraft(sms, today, 'sms');
    }
  } catch {
    // Fall through to shorthand parser.
  }

  try {
    const shorthand = parseExpenseShorthand(trimmed, { today, timeZone: 'Asia/Kolkata' });
    if (shorthand?.ok && Number(shorthand.amount) > 0) {
      return normalizeParsedDraft(shorthand, today, origin === 'voice' ? 'voice' : 'manual');
    }
  } catch {
    // Ignore parse errors during typing.
  }

  return null;
}

export default function SmartCaptureBar({ defaultDate }) {
  const today = defaultDate || todayInTz(new Date(), 'Asia/Kolkata');
  const [searchParams, setSearchParams] = useSearchParams();
  const createExpense = useCreateExpense();

  const [inputText, setInputText] = useState('');
  const [captureOrigin, setCaptureOrigin] = useState('manual');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [draft, setDraft] = useState(null);
  const [tagsText, setTagsText] = useState('');
  const [ocrBusy, setOcrBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [pendingImageBlob, setPendingImageBlob] = useState(null);
  const [rawOcrText, setRawOcrText] = useState('');
  const [shareHint, setShareHint] = useState('');
  const [saveErrors, setSaveErrors] = useState({});

  const fileInputRef = useRef(null);
  const draftUuidRef = useRef(newUuid());

  const liveParsed = useMemo(
    () => parseTextInput(inputText, today, captureOrigin),
    [inputText, today, captureOrigin],
  );

  function openPreviewFromDraft(nextDraft, hint = '') {
    draftUuidRef.current = newUuid();
    setDraft(nextDraft);
    setTagsText((nextDraft.tags || []).map((t) => `#${t}`).join(' '));
    setSaveErrors({});
    setShareHint(hint);
    setPreviewOpen(true);
  }

  async function processImageFile(
    fileOrBlob,
    originLabel = 'Screenshot OCR',
    sourceOverride = 'ocr',
  ) {
    if (!fileOrBlob) return;
    setOcrBusy(true);
    setPendingImageBlob(fileOrBlob);
    try {
      const extracted = await extractUpiFromImage(fileOrBlob);
      setRawOcrText(extracted.rawText || '');
      const normalized = normalizeParsedDraft(
        { ...extracted, source: sourceOverride },
        today,
        sourceOverride,
      );
      openPreviewFromDraft(
        normalized,
        extracted.amount
          ? `${originLabel} (${extracted.app || 'UPI'}) — verify & save`
          : `${originLabel} ran on-device — verify amount & title, or click Refine with AI`,
      );
      if (!extracted.amount) {
        toast.info('OCR could not read the amount clearly — edit below or try Refine with AI.');
      }
    } catch (err) {
      toast.error(err?.message || 'Could not read screenshot on-device.');
    } finally {
      setOcrBusy(false);
    }
  }

  // Handle PWA Web Share Target handoff (/money?share=1)
  useEffect(() => {
    if (searchParams.get('share') !== '1') return undefined;

    let active = true;
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('share');
    setSearchParams(nextParams, { replace: true });

    (async () => {
      const shared = await consumePendingShare();
      if (!active || !shared) return;

      if (shared.file) {
        await processImageFile(shared.file, 'Shared UPI screenshot', 'share_target');
        return;
      }

      const combinedText = [shared.title, shared.text, shared.url].filter(Boolean).join(' ').trim();

      if (combinedText) {
        setInputText(combinedText);
        setCaptureOrigin('share_target');
        const parsed = parseTextInput(combinedText, today, 'share_target');
        if (parsed) {
          openPreviewFromDraft(
            { ...parsed, source: 'share_target' },
            'Shared text parsed on-device — verify & save',
          );
        } else {
          openPreviewFromDraft(
            normalizeParsedDraft(
              {
                title: combinedText.slice(0, 120),
                amount: '',
                category: 'Other',
                spent_on: today,
                source: 'share_target',
              },
              today,
              'share_target',
            ),
            'Shared text ready — enter amount & save',
          );
        }
      }
    })();

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  function handleInputChange(e) {
    setCaptureOrigin('manual');
    setInputText(e.target.value);
  }

  function handleVoiceTranscript(transcript) {
    setCaptureOrigin('voice');
    setInputText(transcript);
  }

  async function handlePaste(event) {
    const items = Array.from(event.clipboardData?.items || []);
    const imageItem = items.find((item) => item.type && item.type.startsWith('image/'));
    if (imageItem) {
      event.preventDefault();
      const file = imageItem.getAsFile();
      if (file) {
        await processImageFile(file, 'Pasted screenshot');
      }
      return;
    }

    const files = Array.from(event.clipboardData?.files || []);
    const imageFile = files.find((f) => f.type && f.type.startsWith('image/'));
    if (imageFile) {
      event.preventDefault();
      await processImageFile(imageFile, 'Pasted screenshot');
    }
  }

  async function handleFileSelect(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    await processImageFile(file, 'Picked screenshot');
  }

  async function handleRefineWithAi() {
    if (!pendingImageBlob) {
      toast.info('Paste or pick a screenshot first to refine with Gemini Vision.');
      return;
    }

    setAiBusy(true);
    try {
      const imageDataUrl = await downscaleImageToDataUrl(pendingImageBlob, 500 * 1024);
      const hintText = (rawOcrText || inputText || draft?.title || '').trim().slice(0, 200);
      const res = await api.post('/api/money/scan', {
        imageDataUrl,
        ...(hintText ? { hint: hintText } : {}),
      });

      if (res?.mode === 'manual' || !res?.parsed) {
        toast.info(res?.message || 'AI refinement is unavailable — review & edit below.');
        return;
      }

      const normalized = normalizeParsedDraft(
        {
          ...draft,
          ...res.parsed,
          source: draft?.source || res.parsed.source || 'ocr',
        },
        today,
        draft?.source || 'ocr',
      );
      if (normalized.utr && !normalized.dedupe_hash && typeof computeUtrDedupeKey === 'function') {
        normalized.dedupe_hash = computeUtrDedupeKey(normalized.utr);
      }
      openPreviewFromDraft(normalized, 'Refined with Gemini AI — review & confirm');
      toast.success('Refined with Gemini AI');
    } catch (err) {
      toast.error(err?.message || 'AI refinement unavailable right now.');
    } finally {
      setAiBusy(false);
    }
  }

  async function saveExpenseDraft(targetDraft) {
    if (!targetDraft) return;
    setSaveErrors({});

    const numericAmount = Number(targetDraft.amount);
    if (!targetDraft.title || !String(targetDraft.title).trim()) {
      setSaveErrors({ title: 'Title is required' });
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setSaveErrors({ amount: 'Enter an amount greater than 0' });
      return;
    }

    let dedupeHash = targetDraft.dedupe_hash || null;
    if (!dedupeHash && targetDraft.utr && typeof computeUtrDedupeKey === 'function') {
      dedupeHash = await computeUtrDedupeKey(targetDraft.utr);
    }

    const payload = {
      id: draftUuidRef.current,
      title: String(targetDraft.title).trim().slice(0, 160),
      amount: Number(numericAmount.toFixed(2)),
      category: normalizeCategory(targetDraft.category),
      spent_on: targetDraft.spent_on || today,
      entry_type: normalizeEntryType(targetDraft.entry_type),
      payment_method: normalizePaymentMethod(targetDraft.payment_method),
      tags: normalizeTags(targetDraft.tags),
      source: normalizeSource(targetDraft.source, 'manual'),
    };
    if (targetDraft.merchant) payload.merchant = targetDraft.merchant;
    if (dedupeHash) payload.dedupe_hash = dedupeHash;

    try {
      await createExpense.mutateAsync(payload);
      draftUuidRef.current = newUuid();
      setInputText('');
      setCaptureOrigin('manual');
      setPendingImageBlob(null);
      setRawOcrText('');
      setPreviewOpen(false);
      setDraft(null);
      setShareHint('');
      toast.success(
        payload.entry_type === 'income' ? 'Income logged to your ledger' : 'Expense saved',
      );
    } catch (err) {
      if (err?.status === 409) {
        toast.info(err.message || 'Already logged — duplicate transaction skipped.');
        return;
      }
      if (err?.errors) {
        setSaveErrors(err.errors);
      } else {
        toast.error(err?.message || 'Could not save entry');
      }
    }
  }

  async function handleQuickSubmit(event) {
    event.preventDefault();
    if (liveParsed && Number(liveParsed.amount) > 0) {
      await saveExpenseDraft(liveParsed);
      return;
    }

    if (inputText.trim()) {
      openPreviewFromDraft(
        normalizeParsedDraft(
          {
            title: inputText.trim().slice(0, 120),
            amount: '',
            category: 'Other',
            spent_on: today,
            source: captureOrigin === 'voice' ? 'voice' : 'manual',
          },
          today,
          captureOrigin === 'voice' ? 'voice' : 'manual',
        ),
        'Could not detect an amount automatically — enter amount to save',
      );
    }
  }

  function clearPreview() {
    setPreviewOpen(false);
    setDraft(null);
    setPendingImageBlob(null);
    setRawOcrText('');
    setShareHint('');
    setSaveErrors({});
  }

  const parsedTags = useMemo(
    () =>
      normalizeTags(
        tagsText
          .split(/[\s,]+/)
          .map((part) => part.trim())
          .filter(Boolean),
      ),
    [tagsText],
  );

  return (
    <section
      aria-label="Smart expense capture"
      onPaste={handlePaste}
      className="frosted-card space-y-3.5 rounded-2xl p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Zap className="h-4 w-4 shrink-0 text-[#F2A61D]" aria-hidden="true" />
          <h2 className="font-display text-base font-semibold text-[var(--text)]">Smart Capture</h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#2F9E74]/14 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--leaf-text)]">
            <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>On-Device</span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-muted)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
            <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>Your Private Ledger</span>
          </span>
        </div>
      </div>

      {/* Shorthand / SMS / Paste bar */}
      <form
        onSubmit={handleQuickSubmit}
        className="flex flex-col gap-2 sm:flex-row sm:items-center"
      >
        <div className="min-w-0 flex-1">
          <Input
            id="money-smart-capture"
            name="smartCapture"
            value={inputText}
            onChange={handleInputChange}
            placeholder='Try "chai 30", "swiggy 480 #dinner via gpay", "salary +55000", or paste bank SMS / screenshot'
            aria-label="Quick expense or SMS capture"
            className="w-full"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="submit"
            disabled={createExpense.isPending || (!inputText.trim() && !liveParsed)}
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>{createExpense.isPending ? 'Saving…' : 'Save'}</span>
          </Button>
          {liveParsed && (
            <Button
              type="button"
              variant="outline"
              onClick={() => openPreviewFromDraft(liveParsed, 'Edit parsed details before saving')}
            >
              <Edit3 className="h-4 w-4" aria-hidden="true" />
              <span>Edit</span>
            </Button>
          )}
        </div>
      </form>

      {/* Live parsed chips */}
      {liveParsed && !previewOpen && (
        <div
          data-testid="smart-capture-preview"
          className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs"
        >
          <span className="font-semibold text-[var(--text)]">{liveParsed.title}</span>
          <span
            className={
              liveParsed.entry_type === 'income'
                ? 'rounded-full bg-[#2F9E74]/15 px-2 py-0.5 font-semibold tabular-nums text-[var(--leaf-text)]'
                : 'rounded-full bg-[#F2A61D]/18 px-2 py-0.5 font-semibold tabular-nums text-[var(--text)]'
            }
          >
            {liveParsed.entry_type === 'income' ? '+' : ''}
            {formatINR(liveParsed.amount)}
          </span>
          <span className="rounded-full bg-[var(--surface-muted)] px-2 py-0.5 font-medium text-[var(--text)]">
            {liveParsed.category}
          </span>
          <span className="rounded-full bg-[var(--surface-muted)] px-2 py-0.5 capitalize text-[var(--text-muted)]">
            {liveParsed.entry_type}
          </span>
          {liveParsed.payment_method && (
            <span className="rounded-full bg-[var(--surface-muted)] px-2 py-0.5 uppercase text-[var(--text-muted)]">
              {liveParsed.payment_method}
            </span>
          )}
          {liveParsed.tags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-muted)] px-2 py-0.5 text-[var(--text-muted)]"
            >
              <Tag className="h-3 w-3" aria-hidden="true" />#{tag}
            </span>
          ))}
          <span className="rounded-full bg-[var(--surface-muted)] px-2 py-0.5 text-[var(--text-muted)]">
            {formatReadableDate(liveParsed.spent_on)}
          </span>
          {liveParsed.utr && (
            <span className="rounded-full bg-[var(--surface-muted)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
              UTR {liveParsed.utr}
            </span>
          )}
          <span className="ml-auto text-[11px] text-[var(--text-muted)]">
            On-Device ·{' '}
            {liveParsed.source === 'sms'
              ? 'SMS'
              : liveParsed.source === 'voice'
                ? 'Voice'
                : 'Shorthand'}
          </span>
        </div>
      )}

      {/* Action row: Voice (EN-IN/HI-IN), Screenshot OCR (iOS friendly), Opt-in AI Refine */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
        <VoiceExpenseButton onTranscript={handleVoiceTranscript} disabled={ocrBusy || aiBusy} />

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileSelect}
            className="hidden"
            aria-label="Pick UPI or receipt screenshot"
          />
          <Button
            type="button"
            variant="secondary"
            disabled={ocrBusy || aiBusy}
            onClick={() => fileInputRef.current?.click()}
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            <span>{ocrBusy ? 'Reading screenshot…' : 'Paste / Pick Screenshot'}</span>
          </Button>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#2F9E74]/14 px-2.5 py-1 text-[11px] font-semibold text-[var(--leaf-text)]">
            <ClipboardPaste className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>On-Device · OCR</span>
          </span>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              disabled={!pendingImageBlob || aiBusy || ocrBusy}
              onClick={handleRefineWithAi}
              title={
                pendingImageBlob
                  ? 'Refine this screenshot with Gemini Vision'
                  : 'Pick or paste a screenshot first to refine with Gemini AI'
              }
            >
              <Sparkles className="h-4 w-4 text-[#F2A61D]" aria-hidden="true" />
              <span>{aiBusy ? 'Refining…' : 'Refine with AI'}</span>
            </Button>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#F2A61D]/18 px-2.5 py-1 text-[11px] font-semibold text-[#925E04] dark:text-[#FFD27D]">
              <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Uses Gemini AI (On Click Only)</span>
            </span>
          </div>
        </div>
      </div>

      {/* Confirmation preview form (OCR / Share Target / Edit) */}
      {previewOpen && draft && (
        <div
          data-testid="smart-capture-confirm"
          className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-[var(--text)]">Confirm captured entry</p>
              {shareHint && <p className="text-xs text-[var(--text-muted)]">{shareHint}</p>}
            </div>
            <div className="flex items-center gap-2">
              {draft.utr && (
                <span className="rounded-full bg-[var(--surface-muted)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                  UTR: {draft.utr}
                </span>
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Discard captured preview"
                onClick={clearPreview}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <Label htmlFor="capture-title">Merchant or title</Label>
              <Input
                id="capture-title"
                value={draft.title}
                onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="Merchant or description"
              />
              {saveErrors.title && (
                <p className="mt-1 text-xs text-[var(--rose-text)]">{saveErrors.title}</p>
              )}
            </div>

            <div>
              <Label htmlFor="capture-amount">Amount in rupees</Label>
              <Input
                id="capture-amount"
                type="number"
                step="0.01"
                inputMode="decimal"
                value={draft.amount}
                onChange={(e) => setDraft((prev) => ({ ...prev, amount: e.target.value }))}
                placeholder="0.00"
              />
              {saveErrors.amount && (
                <p className="mt-1 text-xs text-[var(--rose-text)]">{saveErrors.amount}</p>
              )}
            </div>

            <div>
              <Label htmlFor="capture-date">Transaction date</Label>
              <Input
                id="capture-date"
                type="date"
                max={today}
                value={draft.spent_on}
                onChange={(e) => setDraft((prev) => ({ ...prev, spent_on: e.target.value }))}
              />
            </div>

            <div>
              <Label htmlFor="capture-category">Category</Label>
              <Select
                id="capture-category"
                aria-label="Captured category"
                value={draft.category}
                onValueChange={(val) => setDraft((prev) => ({ ...prev, category: val }))}
                options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: c }))}
              />
            </div>

            <div>
              <Label htmlFor="capture-entry-type">Entry type</Label>
              <Select
                id="capture-entry-type"
                aria-label="Captured entry type"
                value={draft.entry_type}
                onValueChange={(val) => setDraft((prev) => ({ ...prev, entry_type: val }))}
                options={ENTRY_TYPE_OPTIONS}
              />
            </div>

            <div>
              <Label htmlFor="capture-method">Payment method</Label>
              <Select
                id="capture-method"
                aria-label="Captured payment method"
                value={draft.payment_method || 'upi'}
                onValueChange={(val) => setDraft((prev) => ({ ...prev, payment_method: val }))}
                options={PAYMENT_METHOD_OPTIONS}
              />
            </div>

            <div>
              <Label htmlFor="capture-tags">Tags (optional)</Label>
              <Input
                id="capture-tags"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="#dinner #work"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
              <Lock className="h-3.5 w-3.5 text-[var(--leaf-text)]" aria-hidden="true" />
              <span>Saves to Your Private Ledger ({draft.source || 'manual'})</span>
            </span>

            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" onClick={clearPreview}>
                Cancel
              </Button>
              <Button
                type="button"
                disabled={createExpense.isPending}
                onClick={() =>
                  saveExpenseDraft({
                    ...draft,
                    tags: parsedTags,
                  })
                }
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>{createExpense.isPending ? 'Saving…' : 'Confirm & save'}</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
