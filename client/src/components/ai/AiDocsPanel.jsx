import { useState } from 'react';
import { FileText, Send, Trash2, Upload, WifiOff } from 'lucide-react';
import { toast } from 'sonner';
import { AI_ALLOWED_DOC_EXTS, resolveAllowedDocMime } from '@life-os/shared';
import {
  useAiDocument,
  useAiDocuments,
  useAnalyzeUploadedDoc,
  useAskAiDocument,
  useDeleteAiDocument,
} from '../../hooks/useAiChatDocs.js';
import { Button, Card, Input } from '../ui/primitives.jsx';
import { cn } from '../../lib/utils.js';

function formatBytes(bytes) {
  const n = Number(bytes || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function StructuredList({ title, items }) {
  if (!Array.isArray(items) || items.length === 0) return null;
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3 space-y-1.5">
      <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">{title}</p>
      <ul className="list-disc pl-4 space-y-1 text-xs text-[var(--text)]">
        {items.map((item, idx) => (
          <li key={`${title}-${idx}`}>{String(item)}</li>
        ))}
      </ul>
    </div>
  );
}

export function AiDocsPanel() {
  const docsQuery = useAiDocuments();
  const analyzeMutation = useAnalyzeUploadedDoc();
  const askMutation = useAskAiDocument();
  const deleteMutation = useDeleteAiDocument();

  const docs = docsQuery.data?.documents || [];
  const [selectedId, setSelectedId] = useState(null);
  const [file, setFile] = useState(null);
  const [prompt, setPrompt] = useState(
    'Summarize key points, extract action items, dates, numbers/metrics, and entities.',
  );
  const [question, setQuestion] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [qaError, setQaError] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const detailQuery = useAiDocument(selectedId);
  const activeDoc = detailQuery.data?.document || docs.find((d) => d.id === selectedId) || null;
  const qaList = detailQuery.data?.qa || [];
  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

  function selectFile(candidate) {
    setUploadError('');
    if (!candidate) {
      setFile(null);
      return;
    }
    const check = resolveAllowedDocMime(candidate.name, candidate.type);
    if (!check.ok) {
      setUploadError(check.error);
      return;
    }
    setFile(candidate);
  }

  async function handleAnalyze(e) {
    e.preventDefault();
    if (!file) {
      setUploadError('Choose a PDF, DOCX, XLSX, PPTX, TXT, MD, or CSV file first.');
      return;
    }
    if (isOffline) {
      setUploadError('You are offline. Reconnect to analyze documents with Gemini.');
      return;
    }
    setUploadError('');
    try {
      const res = await analyzeMutation.mutateAsync({ file, prompt });
      setSelectedId(res.document.id);
      setFile(null);
      toast.success('Document analyzed with Gemini Helium.');
    } catch (err) {
      setUploadError(err?.message || 'Document analysis failed.');
    }
  }

  async function handleAsk(e) {
    e.preventDefault();
    const q = question.trim();
    if (!selectedId || !q) return;
    if (isOffline) {
      setQaError('You are offline. Reconnect to ask follow-up questions.');
      return;
    }
    setQaError('');
    try {
      await askMutation.mutateAsync({ id: selectedId, question: q });
      setQuestion('');
    } catch (err) {
      setQaError(err?.message || 'Could not answer that question.');
    }
  }

  async function handleDelete(id) {
    try {
      await deleteMutation.mutateAsync(id);
      if (selectedId === id) setSelectedId(null);
      toast.success('Document removed.');
    } catch (err) {
      toast.error(err?.message || 'Could not remove document.');
    }
  }

  const structured = activeDoc?.structured_json || {};

  return (
    <div className="space-y-5">
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--text)]">
              Analyze Docs &amp; Files
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Powered by <strong>Gemini Helium</strong>. Upload PDF, Word (.docx), Excel (.xlsx),
              PowerPoint (.pptx), TXT, MD, or CSV (up to 20 MB).
            </p>
          </div>
          {isOffline && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1 text-xs text-[var(--text-muted)]">
              <WifiOff className="h-3.5 w-3.5 text-[#F2A61D]" aria-hidden="true" />
              Offline
            </span>
          )}
        </div>

        <form onSubmit={handleAnalyze} className="space-y-3">
          <label
            htmlFor="ai-doc-upload"
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              selectFile(e.dataTransfer.files?.[0] || null);
            }}
            className={cn(
              'flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-6 text-center transition cursor-pointer',
              isDragging
                ? 'border-[#F2A61D] bg-[#F2A61D]/10'
                : 'border-[var(--border)] bg-[var(--surface-muted)]/40 hover:border-[#F2A61D]/60',
            )}
          >
            <Upload className="h-6 w-6 text-[#F2A61D] mb-2" aria-hidden="true" />
            <span className="text-sm font-semibold text-[var(--text)]">
              {file ? `${file.name} (${formatBytes(file.size)})` : 'Drop a file here or click to browse'}
            </span>
            <span className="mt-1 text-xs text-[var(--text-muted)]">
              Accepted: {AI_ALLOWED_DOC_EXTS.join(' · ')}
            </span>
            <input
              id="ai-doc-upload"
              type="file"
              accept={AI_ALLOWED_DOC_EXTS.join(',')}
              onChange={(e) => selectFile(e.target.files?.[0] || null)}
              className="sr-only"
            />
          </label>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              aria-label="Document analysis instructions"
              className="min-w-0 flex-1"
            />
            <Button type="submit" disabled={analyzeMutation.isPending || !file || isOffline}>
              {analyzeMutation.isPending ? 'Analyzing…' : 'Analyze file'}
            </Button>
          </div>

          {uploadError && (
            <p role="alert" className="text-xs font-medium text-[var(--rose-text)]">
              {uploadError}
            </p>
          )}
        </form>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        {/* Saved document list */}
        <Card className="p-3 space-y-2 min-w-0">
          <p className="px-1 text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
            Analyzed files
          </p>
          {docsQuery.isLoading ? (
            <p className="px-1 py-3 text-xs text-[var(--text-muted)]">Loading files…</p>
          ) : docs.length === 0 ? (
            <p className="px-1 py-3 text-xs text-[var(--text-muted)]">No files analyzed yet.</p>
          ) : (
            <div className="space-y-1 max-h-[380px] overflow-y-auto">
              {docs.map((doc) => {
                const active = doc.id === selectedId;
                return (
                  <div
                    key={doc.id}
                    className={cn(
                      'flex items-center gap-1 rounded-xl border px-2 py-1.5',
                      active
                        ? 'border-[#F2A61D]/60 bg-[#F2A61D]/15'
                        : 'border-transparent hover:bg-[var(--surface-muted)]',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setQaError('');
                        setSelectedId(doc.id);
                      }}
                      className="min-w-0 flex-1 text-left cursor-pointer py-1"
                    >
                      <p className="truncate text-xs font-semibold text-[var(--text)] flex items-center gap-1.5">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-[#F2A61D]" aria-hidden="true" />
                        <span className="truncate">{doc.filename}</span>
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {formatBytes(doc.size_bytes)}
                      </p>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete "${doc.filename}"`}
                      onClick={() => handleDelete(doc.id)}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--rose-text)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Results & grounded Q&A */}
        <Card className="p-5 space-y-4 min-w-0">
          {!activeDoc ? (
            <div className="py-12 text-center text-xs text-[var(--text-muted)]">
              Upload a file above or select an analyzed document to inspect its summary, extracted
              data, and ask grounded questions.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border)] pb-3">
                <div className="min-w-0">
                  <h3 className="font-display text-base font-bold text-[var(--text)] truncate">
                    {activeDoc.filename}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    {activeDoc.mime_type} · {formatBytes(activeDoc.size_bytes)} · {activeDoc.model}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                  Summary
                </p>
                <p className="text-sm leading-relaxed text-[var(--text)] whitespace-pre-wrap">
                  {activeDoc.summary_text}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <StructuredList title="Key Points" items={structured.key_points} />
                <StructuredList title="Action Items" items={structured.action_items} />
                <StructuredList title="Dates & Deadlines" items={structured.dates_and_deadlines} />
                <StructuredList title="Numbers & Metrics" items={structured.numbers_and_metrics} />
                <StructuredList title="Entities" items={structured.entities} />
              </div>

              <div className="border-t border-[var(--border)] pt-4 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                  Ask about this document
                </p>

                {qaList.length > 0 && (
                  <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                    {qaList.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3 space-y-1"
                      >
                        <p className="text-xs font-semibold text-[var(--text)]">Q: {item.question}</p>
                        <p className="text-xs leading-relaxed text-[var(--text-muted)] whitespace-pre-wrap">
                          {item.answer}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={handleAsk} className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder="Ask a grounded question about this file…"
                    aria-label="Follow-up question about document"
                    className="min-w-0 flex-1"
                  />
                  <Button
                    type="submit"
                    disabled={askMutation.isPending || !question.trim() || isOffline}
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    {askMutation.isPending ? 'Asking…' : 'Ask'}
                  </Button>
                </form>

                {qaError && (
                  <p role="alert" className="text-xs font-medium text-[var(--rose-text)]">
                    {qaError}
                  </p>
                )}
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
