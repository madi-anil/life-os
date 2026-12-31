import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Lock,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../api/client.js';
import { useImportExpenses } from '../../hooks/useQueries.js';
import {
  clearStatementDraft,
  loadStatementDraft,
  parseStatementFile,
  renderPdfPageAsDataUrl,
  saveStatementDraft,
} from '../../lib/statementParsers.js';
import { formatINR, formatReadableDate } from '../../lib/utils.js';
import { Button, ResponsiveSheet } from '../ui/primitives.jsx';

const MAX_IMPORT_BATCH = 1000;
const PREVIEW_ROW_LIMIT = 25;

function buildPreviewRows(preview) {
  if (!preview) return [];

  const rows = [];
  for (const item of preview.newRows || []) {
    const tx = item?.row || item || {};
    rows.push({
      status: 'new',
      index: Number.isFinite(item?.index) ? item.index : rows.length,
      title: tx.title || 'Transaction',
      merchant: tx.merchant || null,
      amount: tx.amount,
      entry_type: tx.entry_type || 'expense',
      category: tx.category || 'Other',
      payment_method: tx.payment_method || 'bank_transfer',
      spent_on: tx.spent_on || '',
      reason: null,
    });
  }

  for (const item of preview.duplicateRows || []) {
    const tx = item?.row || item || {};
    rows.push({
      status: 'duplicate',
      index: Number.isFinite(item?.index) ? item.index : rows.length,
      title: tx.title || 'Transaction',
      merchant: tx.merchant || null,
      amount: tx.amount,
      entry_type: tx.entry_type || 'expense',
      category: tx.category || 'Other',
      payment_method: tx.payment_method || 'bank_transfer',
      spent_on: tx.spent_on || '',
      reason: item?.reason || 'Already in your ledger',
    });
  }

  for (const item of preview.invalidRows || []) {
    const tx = item?.row || item || {};
    rows.push({
      status: 'invalid',
      index: Number.isFinite(item?.index) ? item.index : rows.length,
      title: tx.title || 'Invalid row',
      merchant: tx.merchant || null,
      amount: tx.amount,
      entry_type: tx.entry_type || 'expense',
      category: tx.category || 'Other',
      payment_method: tx.payment_method || 'bank_transfer',
      spent_on: tx.spent_on || '',
      reason: item?.reason || 'Invalid row format',
    });
  }

  rows.sort((a, b) => a.index - b.index);
  return rows;
}

const STATUS_BADGE = {
  new: 'bg-[#2F9E74]/15 text-[var(--leaf-text)]',
  duplicate: 'bg-[#F2A61D]/18 text-[#925E04] dark:text-[#FFD27D]',
  invalid: 'bg-[#D6455D]/15 text-[var(--rose-text)]',
};

const STATUS_LABEL = {
  new: 'New',
  duplicate: 'Duplicate',
  invalid: 'Invalid',
};

export default function StatementImportSheet({ open, onOpenChange }) {
  const importExpenses = useImportExpenses();
  const fileInputRef = useRef(null);
  const scannedPdfBufferRef = useRef(null);

  const [fileName, setFileName] = useState('');
  const [source, setSource] = useState('csv');
  const [transactions, setTransactions] = useState([]);
  const [truncatedCount, setTruncatedCount] = useState(0);
  const [preview, setPreview] = useState(null);
  const [scannedPdfInfo, setScannedPdfInfo] = useState(null);
  const [parsing, setParsing] = useState(false);
  const [aiScanning, setAiScanning] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [savedDraft, setSavedDraft] = useState(null);

  useEffect(() => {
    if (!open) return;
    setErrorMessage('');
    if (transactions.length === 0 && !scannedPdfInfo) {
      setSavedDraft(loadStatementDraft());
    }
  }, [open, transactions.length, scannedPdfInfo]);

  function resetState() {
    setFileName('');
    setSource('csv');
    setTransactions([]);
    setTruncatedCount(0);
    setPreview(null);
    setScannedPdfInfo(null);
    setErrorMessage('');
    scannedPdfBufferRef.current = null;
  }

  async function runDryRunPreview(nextSource, nextTransactions, nextFileName) {
    const batch = nextTransactions.slice(0, MAX_IMPORT_BATCH);
    setTruncatedCount(Math.max(0, nextTransactions.length - MAX_IMPORT_BATCH));
    setSource(nextSource);
    setTransactions(batch);
    setFileName(nextFileName);

    saveStatementDraft({
      fileName: nextFileName,
      source: nextSource,
      transactions: batch,
    });
    setSavedDraft(null);

    const dryRunResult = await importExpenses.mutateAsync({
      dryRun: true,
      source: nextSource,
      transactions: batch,
    });
    setPreview(dryRunResult);
  }

  async function handleFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    resetState();
    setParsing(true);
    setFileName(file.name);

    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      if (ext === 'pdf') {
        scannedPdfBufferRef.current = await file.arrayBuffer();
      }

      const parsed = await parseStatementFile(file);

      if (parsed.scannedPdf) {
        setSource('pdf');
        setScannedPdfInfo({ pageCount: parsed.pageCount || 1 });
        return;
      }

      scannedPdfBufferRef.current = null;

      if (!parsed.transactions || parsed.transactions.length === 0) {
        setErrorMessage(
          'No valid transactions were found in this file. Check that it has Date, Description/Narration, and Debit/Credit or Amount columns.',
        );
        return;
      }

      await runDryRunPreview(parsed.source || 'csv', parsed.transactions, file.name);
    } catch (err) {
      setErrorMessage(err?.message || 'Could not parse statement file.');
    } finally {
      setParsing(false);
    }
  }

  async function handleResumeDraft() {
    if (!savedDraft?.transactions?.length) {
      clearStatementDraft();
      setSavedDraft(null);
      return;
    }
    setErrorMessage('');
    try {
      await runDryRunPreview(
        savedDraft.source || 'csv',
        savedDraft.transactions,
        savedDraft.fileName || 'Saved statement draft',
      );
    } catch (err) {
      setErrorMessage(err?.message || 'Could not verify saved draft.');
    }
  }

  function handleDiscardDraft() {
    clearStatementDraft();
    setSavedDraft(null);
    resetState();
  }

  async function handleScanScannedPdfWithAi() {
    if (!scannedPdfBufferRef.current) {
      toast.error('Please pick the PDF file again to scan page 1.');
      return;
    }

    setAiScanning(true);
    setErrorMessage('');
    try {
      const imageDataUrl = await renderPdfPageAsDataUrl(scannedPdfBufferRef.current, 1);
      const res = await api.post('/api/money/scan-statement', {
        imageDataUrl,
        ...(fileName ? { hint: fileName.slice(0, 160) } : {}),
      });

      if (
        res?.mode === 'manual' ||
        !Array.isArray(res?.transactions) ||
        res.transactions.length === 0
      ) {
        const msg =
          res?.message ||
          'No transactions could be extracted from page 1. Try exporting CSV or XLSX from your bank portal.';
        setErrorMessage(msg);
        toast.info(msg);
        return;
      }

      setScannedPdfInfo(null);
      await runDryRunPreview('statement', res.transactions, fileName || 'Scanned statement');
      toast.success(`Extracted ${res.transactions.length} row(s) from page 1`);
    } catch (err) {
      const msg = err?.message || 'Could not scan PDF page with Gemini AI right now.';
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setAiScanning(false);
    }
  }

  async function handleCommitImport() {
    if (!transactions.length || !preview?.newCount) return;
    setErrorMessage('');
    try {
      const result = await importExpenses.mutateAsync({
        dryRun: false,
        source,
        transactions,
      });
      clearStatementDraft();
      setSavedDraft(null);
      resetState();

      const inserted = Number(result?.insertedCount ?? preview.newCount ?? 0);
      const skipped = Number(result?.skippedDuplicateCount ?? result?.duplicateCount ?? 0);
      toast.success(
        skipped > 0
          ? `Imported ${inserted} transaction(s) (${skipped} duplicate skipped)`
          : `Imported ${inserted} transaction(s) to your private ledger`,
      );
      onOpenChange(false);
    } catch (err) {
      setErrorMessage(err?.message || 'Could not import transactions.');
    }
  }

  const allPreviewRows = useMemo(() => buildPreviewRows(preview), [preview]);
  const visiblePreviewRows = useMemo(
    () => allPreviewRows.slice(0, PREVIEW_ROW_LIMIT),
    [allPreviewRows],
  );

  const busy = parsing || aiScanning || importExpenses.isPending;
  const newCount = Number(preview?.newCount ?? 0);
  const duplicateCount = Number(preview?.duplicateCount ?? 0);
  const invalidCount = Number(preview?.invalidCount ?? 0);

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Import bank statement"
      description="Parse CSV, OFX/QFX, Excel, or PDF statements on-device and review duplicates before saving."
    >
      <div className="space-y-4">
        {/* Privacy badges */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#2F9E74]/14 px-2.5 py-1 text-[11px] font-semibold text-[var(--leaf-text)]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>On-Device</span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-muted)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)]">
            <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Your Private Ledger</span>
          </span>
        </div>

        {/* Resume saved draft banner */}
        {savedDraft && transactions.length === 0 && !scannedPdfInfo && (
          <div className="flat-panel flex flex-col gap-2.5 rounded-xl p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[var(--text)]">
                Unfinished import: {savedDraft.fileName || 'Statement draft'}
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                {savedDraft.transactions.length} parsed row(s) saved locally
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" onClick={handleDiscardDraft}>
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Discard</span>
              </Button>
              <Button type="button" size="sm" onClick={handleResumeDraft} disabled={busy}>
                <span>Resume preview</span>
              </Button>
            </div>
          </div>
        )}

        {/* File picker */}
        <div className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-muted)]/40 p-4">
          <input
            ref={fileInputRef}
            id="statement-file-input"
            type="file"
            accept=".csv,.ofx,.qfx,.xlsx,.xls,.pdf"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Choose bank statement file"
          />
          <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text)]">
                <FileSpreadsheet className="h-4 w-4 shrink-0 text-[#F2A61D]" aria-hidden="true" />
                <span className="truncate">
                  {fileName || 'Choose CSV, OFX/QFX, XLSX/XLS, or PDF'}
                </span>
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Supports HDFC, SBI, ICICI, Axis, Kotak &amp; standard OFX exports. Parsed locally in
                your browser.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {(fileName || preview || scannedPdfInfo) && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={handleDiscardDraft}
                >
                  Clear
                </Button>
              )}
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>{parsing ? 'Parsing…' : fileName ? 'Choose another' : 'Select file'}</span>
              </Button>
            </div>
          </div>
        </div>

        {/* Scanned PDF fallback (Opt-in Gemini AI Only) */}
        {scannedPdfInfo && (
          <div
            data-testid="scanned-pdf-fallback"
            className="space-y-3 rounded-xl border border-[#F2A61D]/45 bg-[#F2A61D]/10 p-4"
          >
            <div className="flex items-start gap-2.5">
              <FileText
                className="mt-0.5 h-5 w-5 shrink-0 text-[#925E04] dark:text-[#FFD27D]"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-semibold text-[var(--text)]">
                  Scanned PDF detected ({scannedPdfInfo.pageCount} page
                  {scannedPdfInfo.pageCount === 1 ? '' : 's'})
                </p>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  This PDF has no selectable text layer. Export CSV/XLSX from your bank portal for
                  100% on-device parsing, or explicitly scan page 1 with Gemini AI.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="primary"
                disabled={busy}
                onClick={handleScanScannedPdfWithAi}
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>{aiScanning ? 'Scanning page 1…' : 'Scan Page 1 with Gemini AI'}</span>
              </Button>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F2A61D]/18 px-2.5 py-1 text-[11px] font-semibold text-[#925E04] dark:text-[#FFD27D]">
                <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Uses Gemini AI (On Click Only)</span>
              </span>
            </div>
          </div>
        )}

        {/* Error notice */}
        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-[#D6455D]/40 bg-[#D6455D]/10 px-3.5 py-3 text-xs text-[var(--rose-text)]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        {truncatedCount > 0 && (
          <p className="text-xs text-[var(--text-muted)]">
            Showing and importing the first {MAX_IMPORT_BATCH} rows ({truncatedCount} additional row
            {truncatedCount === 1 ? '' : 's'} omitted).
          </p>
        )}

        {/* Dry-run summary & preview list */}
        {preview && (
          <div className="space-y-3" data-testid="statement-import-preview">
            <div className="grid grid-cols-3 gap-2.5">
              <div className="flat-panel rounded-xl p-3">
                <p className="text-[11px] font-medium text-[var(--text-muted)]">New</p>
                <p
                  data-testid="import-new-count"
                  className="mt-0.5 font-display text-xl font-bold tabular-nums text-[var(--leaf-text)]"
                >
                  {newCount}
                </p>
              </div>
              <div className="flat-panel rounded-xl p-3">
                <p className="text-[11px] font-medium text-[var(--text-muted)]">
                  Duplicates skipped
                </p>
                <p
                  data-testid="import-duplicate-count"
                  className="mt-0.5 font-display text-xl font-bold tabular-nums text-[var(--text)]"
                >
                  {duplicateCount}
                </p>
              </div>
              <div className="flat-panel rounded-xl p-3">
                <p className="text-[11px] font-medium text-[var(--text-muted)]">Invalid</p>
                <p
                  data-testid="import-invalid-count"
                  className={
                    invalidCount > 0
                      ? 'mt-0.5 font-display text-xl font-bold tabular-nums text-[var(--rose-text)]'
                      : 'mt-0.5 font-display text-xl font-bold tabular-nums text-[var(--text)]'
                  }
                >
                  {invalidCount}
                </p>
              </div>
            </div>

            {visiblePreviewRows.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                  <span>
                    Preview ({visiblePreviewRows.length} of {allPreviewRows.length} row
                    {allPreviewRows.length === 1 ? '' : 's'})
                  </span>
                  <span className="uppercase">{source}</span>
                </div>

                {/* Plain rows with NO backdrop-filter */}
                <ul className="max-h-64 divide-y divide-[var(--border)] overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)]">
                  {visiblePreviewRows.map((row, idx) => {
                    const isIncome = row.entry_type === 'income';
                    const hasNumericAmt =
                      Number.isFinite(Number(row.amount)) && Number(row.amount) > 0;
                    return (
                      <li
                        key={`${row.index}-${idx}`}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${STATUS_BADGE[row.status]}`}
                            >
                              {STATUS_LABEL[row.status]}
                            </span>
                            <p className="truncate text-xs font-semibold text-[var(--text)]">
                              {row.title}
                            </p>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                            {row.spent_on ? formatReadableDate(row.spent_on) : 'Invalid date'} ·{' '}
                            {row.category}
                            {row.reason ? ` · ${row.reason}` : ''}
                          </p>
                        </div>
                        <span
                          className={
                            isIncome
                              ? 'shrink-0 text-xs font-semibold tabular-nums text-[var(--leaf-text)]'
                              : 'shrink-0 text-xs font-semibold tabular-nums text-[var(--text)]'
                          }
                        >
                          {hasNumericAmt ? `${isIncome ? '+' : ''}${formatINR(row.amount)}` : '—'}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
                <Lock className="h-3.5 w-3.5 text-[var(--leaf-text)]" aria-hidden="true" />
                <span>Saved only to Your Private Ledger</span>
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  disabled={busy || newCount <= 0}
                  onClick={handleCommitImport}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {importExpenses.isPending
                      ? 'Importing…'
                      : `Import ${newCount} new transaction${newCount === 1 ? '' : 's'}`}
                  </span>
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </ResponsiveSheet>
  );
}
