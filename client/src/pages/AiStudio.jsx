import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { FileText, Search, Sparkles, Volume2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  analyzeDocument,
  runDecisionTriage,
  runSemanticSearch,
  synthesizeSpeechWav,
} from '../lib/aiClient.js';
import { useCircleVault } from '../hooks/useCircleVault.jsx';
import { VisionCoachPanel } from '../components/VisionCoachPanel.jsx';
import { Button, Card, Input } from '../components/ui/primitives.jsx';

const VOICES = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Aoede'];

export default function AiStudio() {
  const { vaultState } = useCircleVault();
  const [searchParams, setSearchParams] = useSearchParams();
  const mode = searchParams.get('mode') === 'vision-coach' ? 'vision-coach' : 'tools';

  function setMode(nextMode) {
    const next = new URLSearchParams(searchParams);
    if (nextMode === 'vision-coach') {
      next.set('mode', 'vision-coach');
    } else {
      next.delete('mode');
    }
    setSearchParams(next, { replace: true });
  }

  // 1. Document & Note Analyzer
  const [docText, setDocText] = useState('');
  const [docPrompt, setDocPrompt] = useState(
    'Summarize key points, extract actionable tasks, and list any dates or amounts.',
  );
  const [docFile, setDocFile] = useState(null);
  const [docBusy, setDocBusy] = useState(false);
  const [docResult, setDocResult] = useState('');

  // 2. Decision Triage
  const [triageText, setTriageText] = useState('');
  const [triageBusy, setTriageBusy] = useState(false);
  const [triageResult, setTriageResult] = useState(null);

  // 3. Semantic Search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchResults, setSearchResults] = useState(null);

  // 4. Text-to-Speech Briefing
  const [ttsText, setTtsText] = useState('');
  const [ttsVoice, setTtsVoice] = useState('Kore');
  const [ttsExpressive, setTtsExpressive] = useState(false);
  const [ttsBusy, setTtsBusy] = useState(false);
  const [audioUrl, setAudioUrl] = useState('');

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  async function handleAnalyze(e) {
    e.preventDefault();
    if (!docFile && !docText.trim()) {
      toast.error('Paste text or choose a TXT/MD/CSV file first.');
      return;
    }
    setDocBusy(true);
    try {
      const res = await analyzeDocument(docFile, docText, docPrompt);
      setDocResult(res.analysis);
      toast.success('Analysis ready.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Document analysis failed.');
    } finally {
      setDocBusy(false);
    }
  }

  async function handleTriage(e) {
    e.preventDefault();
    if (!triageText.trim()) {
      toast.error('Enter a task, bill, or note to triage.');
      return;
    }
    setTriageBusy(true);
    try {
      const res = await runDecisionTriage(triageText);
      setTriageResult(res.answers);
      toast.success('Triage complete.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Decision triage failed.');
    } finally {
      setTriageBusy(false);
    }
  }

  async function handleSearch(e) {
    e.preventDefault();
    if (!searchQuery.trim()) {
      toast.error('Enter a search query.');
      return;
    }
    const docs = [
      ...(vaultState.tasks || []).map((t) => ({
        id: String(t.id || Math.random()),
        kind: 'task',
        title: String(t.title || 'Task'),
        text: String(t.notes || t.dueDate || ''),
      })),
      ...(vaultState.habits || []).map((h) => ({
        id: String(h.id || Math.random()),
        kind: 'habit',
        title: String(h.title || h.name || 'Habit'),
        text: String(h.description || ''),
      })),
      ...(vaultState.eveningWrapUps || []).map((w) => ({
        id: String(w.date),
        kind: 'wrapup',
        title: `Wrap-Up ${w.date}`,
        text: [w.tomorrowFocus, w.reflection, ...(w.wins || [])].filter(Boolean).join(' '),
      })),
    ];

    setSearchBusy(true);
    try {
      const ranked = await runSemanticSearch(searchQuery, docs);
      setSearchResults(ranked);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Semantic search failed.');
    } finally {
      setSearchBusy(false);
    }
  }

  async function handleTts(e) {
    e.preventDefault();
    if (!ttsText.trim()) {
      toast.error('Enter text to narrate.');
      return;
    }
    setTtsBusy(true);
    try {
      const blob = await synthesizeSpeechWav(ttsText, ttsVoice, ttsExpressive);
      setAudioUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(blob);
      });
      toast.success('Voice briefing ready.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Voice synthesis failed.');
    } finally {
      setTtsBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold flex items-center gap-2">
            <Sparkles className="h-7 w-7 text-[#F2A61D]" aria-hidden="true" />
            AI Studio
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Server-side free-tier Gemini helpers. Keys never leave the backend.
          </p>
        </div>
        <div
          role="tablist"
          aria-label="AI Studio mode"
          className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'tools'}
            onClick={() => setMode('tools')}
            className={`min-h-11 rounded-lg px-3.5 text-xs font-semibold transition cursor-pointer ${
              mode === 'tools'
                ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            Gemini Tools
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'vision-coach'}
            onClick={() => setMode('vision-coach')}
            className={`min-h-11 rounded-lg px-3.5 text-xs font-semibold transition cursor-pointer ${
              mode === 'vision-coach'
                ? 'bg-[#F2A61D] text-[#14213D] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            2027 Vision Coach
          </button>
        </div>
      </div>

      {mode === 'vision-coach' ? (
        <VisionCoachPanel />
      ) : (
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* 1. Document & Note Analyzer */}
        <Card className="min-w-0 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold">Analyze Notes &amp; Docs</h2>
          </div>
          <form onSubmit={handleAnalyze} className="space-y-3">
            <input
              type="file"
              accept=".txt,.md,.csv,.json,text/*"
              onChange={(e) => setDocFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-[var(--text-muted)]"
            />
            <textarea
              rows={4}
              value={docText}
              onChange={(e) => setDocText(e.target.value)}
              placeholder="Or paste meeting notes, receipts, or study notes here…"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-sm text-[var(--text)]"
            />
            <Input
              value={docPrompt}
              onChange={(e) => setDocPrompt(e.target.value)}
              aria-label="Analysis prompt"
            />
            <Button type="submit" disabled={docBusy}>
              {docBusy ? 'Analyzing…' : 'Analyze'}
            </Button>
          </form>
          {docResult && (
            <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs text-[var(--text)]">
              {docResult}
            </pre>
          )}
        </Card>

        {/* 2. Decision Triage */}
        <Card className="min-w-0 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold">Sort, Score &amp; Decide</h2>
          </div>
          <form onSubmit={handleTriage} className="space-y-3">
            <textarea
              rows={4}
              value={triageText}
              onChange={(e) => setTriageText(e.target.value)}
              placeholder="e.g. Pay electricity bill due tomorrow morning ₹1,850"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-sm text-[var(--text)]"
            />
            <Button type="submit" disabled={triageBusy}>
              {triageBusy ? 'Scoring…' : 'Run Triage'}
            </Button>
          </form>
          {triageResult && (
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3">
                <p className="text-[var(--text-muted)]">Urgent</p>
                <p className="mt-1 font-display text-base font-bold">
                  {triageResult.is_urgent?.noul ? 'Yes' : 'No'}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3">
                <p className="text-[var(--text-muted)]">Module</p>
                <p className="mt-1 font-display text-base font-bold capitalize">
                  {triageResult.module_route?.choice || 'other'}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3">
                <p className="text-[var(--text-muted)]">Priority</p>
                <p className="mt-1 font-display text-base font-bold">
                  {triageResult.priority_score?.score ?? 3} / 5
                </p>
              </div>
            </div>
          )}
        </Card>

        {/* 3. Smart Search */}
        <Card className="min-w-0 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Search className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold">Smart Search &amp; Match</h2>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Searches local Circle Vault tasks, habits, and wrap-ups by meaning (private Diary/Money
            stays excluded).
          </p>
          <form onSubmit={handleSearch} className="flex flex-wrap gap-2">
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by meaning, e.g. morning energy"
              className="min-w-0 flex-1"
            />
            <Button type="submit" disabled={searchBusy}>
              {searchBusy ? 'Searching…' : 'Search'}
            </Button>
          </form>
          {searchResults && (
            <ul className="space-y-2 text-xs">
              {searchResults.length === 0 ? (
                <li className="text-[var(--text-muted)]">No matching items found.</li>
              ) : (
                searchResults.map((r) => (
                  <li
                    key={`${r.kind}-${r.id}`}
                    className="rounded-xl border border-[var(--border)] px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--text)]">{r.title}</span>
                      <span className="uppercase text-[var(--text-muted)]">
                        {r.kind} · {Math.round((r.score || 0) * 100)}%
                      </span>
                    </div>
                    {r.text && <p className="mt-1 text-[var(--text-muted)]">{r.text}</p>}
                  </li>
                ))
              )}
            </ul>
          )}
        </Card>

        {/* 4. Text-to-Speech */}
        <Card className="min-w-0 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Volume2 className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold">Voice Briefing (TTS)</h2>
          </div>
          <form onSubmit={handleTts} className="space-y-3">
            <textarea
              rows={3}
              value={ttsText}
              onChange={(e) => setTtsText(e.target.value)}
              placeholder="Enter a morning note or summary to hear aloud…"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-sm text-[var(--text)]"
            />
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={ttsVoice}
                onChange={(e) => setTtsVoice(e.target.value)}
                aria-label="TTS voice"
                className="min-h-11 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)]"
              >
                {VOICES.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-1.5 text-xs text-[var(--text)]">
                <input
                  type="checkbox"
                  checked={ttsExpressive}
                  onChange={(e) => setTtsExpressive(e.target.checked)}
                />
                Expressive
              </label>
              <Button type="submit" disabled={ttsBusy}>
                {ttsBusy ? 'Synthesizing…' : 'Generate Audio'}
              </Button>
            </div>
          </form>
          {audioUrl && <audio controls src={audioUrl} className="w-full" />}
        </Card>
      </div>
      )}
    </div>
  );
}
