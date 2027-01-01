import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, Sparkles, Upload } from 'lucide-react';
import { toast } from 'sonner';
import {
  AI_PROMPT_PRESETS,
  PACE_CONFIG,
  annotateDuplicateTasks,
  buildManagedAiPrompt,
  extractAndParsePlanTasks,
} from '@life-os/shared';
import { Button, Input, Label, ResponsiveSheet, Select, Switch } from '../ui/primitives.jsx';
import { useCreateTask } from '../../hooks/useQueries.js';
import { newUuid } from '../../lib/utils.js';

const AI_TARGETS = [
  { label: 'Gemini', url: 'https://gemini.google.com/app' },
  { label: 'ChatGPT', url: 'https://chatgpt.com/' },
  { label: 'Claude', url: 'https://claude.ai/new' },
];

export function AiPromptBridgeModal({
  open,
  onOpenChange,
  defaultPresetId = 'exam_timetable',
  defaultDate = '2027-01-01',
  busyItems = [],
  existingTasks = [],
  defaultGoalId = null,
}) {
  const createTask = useCreateTask();
  const preset = AI_PROMPT_PRESETS[defaultPresetId] || AI_PROMPT_PRESETS.exam_timetable;

  const [tab, setTab] = useState('build');
  const [presetId, setPresetId] = useState(preset.id);
  const [goal, setGoal] = useState(preset.defaultGoal);
  const [fromDate, setFromDate] = useState(
    defaultPresetId === 'daily_rescue' ? defaultDate : preset.defaultFromDate,
  );
  const [toDate, setToDate] = useState(
    defaultPresetId === 'daily_rescue' ? defaultDate : preset.defaultToDate,
  );
  const [scope, setScope] = useState(preset.defaultCount);
  const [studyWindow, setStudyWindow] = useState(preset.defaultWindow);
  const [pace, setPace] = useState('balanced');
  const [bufferDays, setBufferDays] = useState(String(preset.defaultBufferDays));
  const [attachPdfs, setAttachPdfs] = useState(preset.requiresAttachments);
  const [includeBusy, setIncludeBusy] = useState(true);
  const [notes, setNotes] = useState('');
  const [copied, setCopied] = useState(false);

  const [rawReply, setRawReply] = useState('');
  const [parsedTasks, setParsedTasks] = useState([]);
  const [parseError, setParseError] = useState('');
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    const p = AI_PROMPT_PRESETS[defaultPresetId] || AI_PROMPT_PRESETS.exam_timetable;
    setPresetId(p.id);
    setGoal(p.defaultGoal);
    setFromDate(defaultPresetId === 'daily_rescue' ? defaultDate : p.defaultFromDate);
    setToDate(defaultPresetId === 'daily_rescue' ? defaultDate : p.defaultToDate);
    setScope(p.defaultCount);
    setStudyWindow(p.defaultWindow);
    setBufferDays(String(p.defaultBufferDays));
    setAttachPdfs(p.requiresAttachments);
  }, [defaultPresetId, defaultDate]);

  const promptText = useMemo(
    () =>
      buildManagedAiPrompt({
        presetId,
        goal,
        fromDate,
        toDate,
        scope,
        studyWindow,
        pace,
        bufferDays: Number(bufferDays) || 0,
        attachPdfs,
        includeBusy,
        busyItems,
        notes,
      }),
    [
      presetId,
      goal,
      fromDate,
      toDate,
      scope,
      studyWindow,
      pace,
      bufferDays,
      attachPdfs,
      includeBusy,
      busyItems,
      notes,
    ],
  );

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(promptText);
      setCopied(true);
      toast.success('Prompt copied — paste it into your AI & attach PDFs');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Copy failed — select and copy from the box below');
    }
  }

  function handleParseReply() {
    const result = extractAndParsePlanTasks(rawReply);
    if (result.error) {
      setParseError(result.error);
      setParsedTasks([]);
      return;
    }
    setParseError('');
    setParsedTasks(annotateDuplicateTasks(result.tasks, existingTasks));
  }

  function toggleTask(key) {
    setParsedTasks((prev) =>
      prev.map((t) => (t.key === key ? { ...t, selected: !t.selected } : t)),
    );
  }

  async function handleImportSelected() {
    const chosen = parsedTasks.filter((t) => t.selected);
    if (chosen.length === 0) return;
    setImporting(true);
    let created = 0;
    try {
      for (const t of chosen) {
        await createTask.mutateAsync({
          id: newUuid(),
          title: t.title,
          on_board: false,
          goal_id: defaultGoalId || null,
          task_date: t.date,
          start_time: t.start_time || null,
          duration_min: t.duration_min,
          energy_level: t.energy,
        });
        created += 1;
      }
      toast.success(`Imported ${created} task${created === 1 ? '' : 's'} into Life-OS`);
      onOpenChange(false);
      setRawReply('');
      setParsedTasks([]);
    } catch (err) {
      toast.error(err?.message || `Imported ${created} before hitting an error`);
    } finally {
      setImporting(false);
    }
  }

  const selectedCount = parsedTasks.filter((t) => t.selected).length;

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="AI Prompt Bridge"
      description="Generate a context-aware prompt (with PDF instructions & busy blocks), or paste the AI's JSON plan back."
    >
      <div className="space-y-4">
        <div className="flex gap-2 rounded-xl bg-[var(--surface-muted)] p-1">
          <button
            type="button"
            onClick={() => setTab('build')}
            className={`flex-1 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
              tab === 'build'
                ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm'
                : 'text-[var(--text-muted)]'
            }`}
          >
            1. Build & Copy Prompt
          </button>
          <button
            type="button"
            onClick={() => setTab('import')}
            className={`flex-1 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
              tab === 'import'
                ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm'
                : 'text-[var(--text-muted)]'
            }`}
          >
            2. Paste AI Plan
          </button>
        </div>

        {tab === 'build' ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="ai-preset">Preset</Label>
                <Select
                  id="ai-preset"
                  aria-label="Preset"
                  value={presetId}
                  onValueChange={(nextId) => {
                    const next = AI_PROMPT_PRESETS[nextId];
                    setPresetId(nextId);
                    if (next) {
                      setGoal(next.defaultGoal);
                      setScope(next.defaultCount);
                      setStudyWindow(next.defaultWindow);
                      setBufferDays(String(next.defaultBufferDays));
                      setAttachPdfs(next.requiresAttachments);
                    }
                  }}
                  options={Object.values(AI_PROMPT_PRESETS).map((p) => ({
                    value: p.id,
                    label: p.label,
                  }))}
                />
              </div>
              <div>
                <Label htmlFor="ai-scope">Subjects / Scope</Label>
                <Input id="ai-scope" value={scope} onChange={(e) => setScope(e.target.value)} />
              </div>
            </div>

            <div>
              <Label htmlFor="ai-goal">Objective</Label>
              <Input id="ai-goal" value={goal} onChange={(e) => setGoal(e.target.value)} />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div>
                <Label htmlFor="ai-from">From date</Label>
                <Input
                  id="ai-from"
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="ai-to">To date</Label>
                <Input
                  id="ai-to"
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                />
              </div>
              <div className="col-span-2 sm:col-span-1">
                <Label htmlFor="ai-buffer">Buffer days</Label>
                <Input
                  id="ai-buffer"
                  type="number"
                  min="0"
                  max="21"
                  value={bufferDays}
                  onChange={(e) => setBufferDays(e.target.value)}
                />
              </div>
            </div>

            <div>
              <Label>Pace</Label>
              <div className="mt-1 flex flex-wrap gap-2">
                {Object.entries(PACE_CONFIG).map(([key, info]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPace(key)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                      pace === key
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]'
                    }`}
                  >
                    {info.label} · {info.maxHoursPerDay}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <Label htmlFor="ai-window">Study / Work window</Label>
              <Input
                id="ai-window"
                value={studyWindow}
                onChange={(e) => setStudyWindow(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border)] p-3">
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={attachPdfs} onCheckedChange={setAttachPdfs} />
                <span>Attach subject PDFs</span>
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={includeBusy} onCheckedChange={setIncludeBusy} />
                <span>Include busy schedule ({busyItems.length})</span>
              </label>
            </div>

            <div>
              <Label htmlFor="ai-notes">Extra notes (weak subjects, labs, travel)</Label>
              <Input
                id="ai-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <Label htmlFor="ai-prompt-preview" className="mb-0">
                  Managed prompt
                </Label>
                <Button size="sm" variant="outline" onClick={handleCopy}>
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy prompt'}
                </Button>
              </div>
              <textarea
                id="ai-prompt-preview"
                readOnly
                rows={8}
                value={promptText}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 font-mono text-xs text-[var(--text)]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {AI_TARGETS.map((target) => (
                <a
                  key={target.label}
                  href={target.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-muted)]"
                >
                  Open {target.label}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <Label htmlFor="ai-reply-input">
                Paste AI reply (full response or ```json``` block)
              </Label>
              <textarea
                id="ai-reply-input"
                rows={6}
                value={rawReply}
                onChange={(e) => setRawReply(e.target.value)}
                placeholder='Paste the AI output containing [{"title":"...","date":"2027-02-05","duration_min":60}]'
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 font-mono text-xs text-[var(--text)]"
              />
              <div className="mt-2 flex items-center justify-between">
                {parseError ? (
                  <p className="text-xs text-[var(--rose-text)]">{parseError}</p>
                ) : (
                  <span className="text-xs text-[var(--text-muted)]">
                    Duplicates by date + title are unchecked automatically.
                  </span>
                )}
                <Button size="sm" variant="outline" onClick={handleParseReply}>
                  <Sparkles className="h-3.5 w-3.5" />
                  Preview tasks
                </Button>
              </div>
            </div>

            {parsedTasks.length > 0 && (
              <div className="max-h-60 space-y-1.5 overflow-y-auto rounded-xl border border-[var(--border)] p-2.5">
                {parsedTasks.map((t) => (
                  <label
                    key={t.key}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-[var(--surface-muted)]"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <input
                        type="checkbox"
                        checked={t.selected}
                        onChange={() => toggleTask(t.key)}
                      />
                      <span className="truncate font-medium">{t.title}</span>
                    </span>
                    <span className="shrink-0 text-[var(--text-muted)]">
                      {t.date}
                      {t.start_time ? ` · ${t.start_time}` : ''} · {t.duration_min}m
                      {t.isDuplicate ? ' (dup)' : ''}
                    </span>
                  </label>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button disabled={selectedCount === 0 || importing} onClick={handleImportSelected}>
                <Upload className="h-4 w-4" />
                {importing
                  ? 'Importing…'
                  : `Import ${selectedCount} task${selectedCount === 1 ? '' : 's'}`}
              </Button>
            </div>
          </div>
        )}
      </div>
    </ResponsiveSheet>
  );
}
