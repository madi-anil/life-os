import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { BookOpen, FileText, NotebookText, Search, Sparkles, Volume2, WifiOff } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../api/client.js';
import {
  analyzeDocument,
  runDecisionTriage,
  runSemanticSearch,
  synthesizeSpeechWav,
} from '../lib/aiClient.js';
import { queryLocalRag } from '../lib/localRag.js';
import { PRESENCE_UPDATED_EVENT, readPresenceSnapshot } from '../lib/vibePresence.js';
import { useCircleVault } from '../hooks/useCircleVault.jsx';
import { VisionCoachPanel } from '../components/VisionCoachPanel.jsx';
import { AiChatPanel } from '../components/ai/AiChatPanel.jsx';
import { AiDocsPanel } from '../components/ai/AiDocsPanel.jsx';
import { AiProviderBadge } from '../components/ai/AiProviderBadge.jsx';
import { Button, Card, Input } from '../components/ui/primitives.jsx';

const VOICES = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Aoede'];

const ASK_SUGGESTIONS = [
  'How is my 2027 Tracker graded?',
  'How does the Board WIP limit work?',
  'Find my recent tasks and wrap-up notes',
  'How does Wardrobe Duplicate Guard work?',
];

function routeBadgeLabel(routeUsed) {
  if (routeUsed === 'OKF_ONLY') return 'Guide';
  if (routeUsed === 'RAG_ONLY') return 'Your Records';
  return 'Guide & Your Records';
}

function buildEntryGreeting(snapshot) {
  if (!snapshot || snapshot.entryRoute !== '/ai') return '';
  if (snapshot.absenceTier === 'long_gap') {
    return 'Welcome back after a quiet stretch — ask anything to catch up quickly.';
  }
  if (snapshot.absenceTier === 'drifting') {
    return 'Good to see you back — ask Life-OS to pick up right where you left off.';
  }
  if (snapshot.absenceTier === 'day_plus') {
    return 'Welcome back today — ready to check your guides or saved notes.';
  }
  return 'Starting in AI Studio — ask a question about Life-OS or your saved records.';
}

export default function AiStudio() {
  const { vaultState } = useCircleVault();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawMode = searchParams.get('mode');
  const mode =
    rawMode === 'chat'
      ? 'chat'
      : rawMode === 'docs'
        ? 'docs'
        : rawMode === 'vision-coach'
          ? 'vision-coach'
          : rawMode === 'tools'
            ? 'tools'
            : 'ask';
  const [presenceSnapshot, setPresenceSnapshot] = useState(() => readPresenceSnapshot());
  const entryGreeting = useMemo(() => buildEntryGreeting(presenceSnapshot), [presenceSnapshot]);

  useEffect(() => {
    const syncPresence = () => setPresenceSnapshot(readPresenceSnapshot());
    window.addEventListener(PRESENCE_UPDATED_EVENT, syncPresence);
    syncPresence();
    return () => window.removeEventListener(PRESENCE_UPDATED_EVENT, syncPresence);
  }, []);

  function setMode(nextMode) {
    const next = new URLSearchParams(searchParams);
    if (nextMode === 'ask') {
      next.delete('mode');
    } else {
      next.set('mode', nextMode);
    }
    setSearchParams(next, { replace: true });
  }

  // 0. Ask Life-OS (Hybrid Guide + Personal Records)
  const [askQuery, setAskQuery] = useState('');
  const [askBusy, setAskBusy] = useState(false);
  const [askResult, setAskResult] = useState(null);
  const [askOffline, setAskOffline] = useState(false);
  const [askError, setAskError] = useState('');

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

  async function runAsk(rawQuery) {
    const trimmed = String(rawQuery ?? '').trim();
    if (!trimmed) {
      toast.error('Enter a question to search your guides or saved records.');
      return;
    }

    const extraRecords = [
      ...(vaultState.tasks || []).map((t) => ({
        title: String(t.title || 'Task'),
        notes: String(t.notes || ''),
        task_date: String(t.dueDate || ''),
      })),
      ...(vaultState.habits || []).map((h) => ({
        title: String(h.title || h.name || 'Habit'),
        description: String(h.description || ''),
      })),
      ...(vaultState.eveningWrapUps || []).map((w) => ({
        title: `Wrap-Up ${w.date || ''}`.trim(),
        notes: [w.tomorrowFocus, w.reflection, ...(w.wins || [])].filter(Boolean).join(' '),
        entry_date: String(w.date || ''),
      })),
    ];

    setAskBusy(true);
    setAskError('');
    setAskOffline(false);

    const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
    if (!isOnline) {
      try {
        const localRes = await queryLocalRag(trimmed, { limit: 5, extraRecords });
        setAskResult(localRes);
        setAskOffline(true);
      } catch {
        setAskError('Could not search offline guides right now.');
      } finally {
        setAskBusy(false);
      }
      return;
    }

    try {
      const remoteRes = await api.post('/api/ai/hybrid-query', { query: trimmed, limit: 5 });
      setAskResult({
        answer: typeof remoteRes?.answer === 'string' ? remoteRes.answer : '',
        routeUsed: remoteRes?.routeUsed || 'HYBRID_BLEND',
        sources: Array.isArray(remoteRes?.sources) ? remoteRes.sources : [],
      });
      setAskOffline(false);
    } catch {
      try {
        const localRes = await queryLocalRag(trimmed, { limit: 5, extraRecords });
        setAskResult(localRes);
        setAskOffline(true);
      } catch {
        setAskError('Unable to reach Ask Life-OS right now. Please try again.');
      }
    } finally {
      setAskBusy(false);
    }
  }

  function handleAsk(e) {
    e.preventDefault();
    void runAsk(askQuery);
  }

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
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-3xl font-bold flex items-center gap-2">
              <Sparkles className="h-7 w-7 text-[#F2A61D]" aria-hidden="true" />
              AI Studio
            </h1>
            <AiProviderBadge />
          </div>
          <p className="text-sm text-[var(--text-muted)]">
            {entryGreeting || 'Ask Life-OS, smart tools, and your 2027 Vision Coach.'}
          </p>
        </div>
        <div
          role="tablist"
          aria-label="AI Studio mode"
          className="inline-flex flex-wrap rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-1 gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'ask'}
            onClick={() => setMode('ask')}
            className={`min-h-11 rounded-lg px-3.5 text-xs font-semibold transition cursor-pointer ${
              mode === 'ask'
                ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            Ask Life-OS
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'chat'}
            onClick={() => setMode('chat')}
            className={`min-h-11 rounded-lg px-3.5 text-xs font-semibold transition cursor-pointer ${
              mode === 'chat'
                ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            Chat
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'docs'}
            onClick={() => setMode('docs')}
            className={`min-h-11 rounded-lg px-3.5 text-xs font-semibold transition cursor-pointer ${
              mode === 'docs'
                ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            Docs
          </button>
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

      {mode === 'chat' ? (
        <AiChatPanel />
      ) : mode === 'docs' ? (
        <AiDocsPanel />
      ) : mode === 'ask' ? (
        <div className="space-y-5">
          <Card className="min-w-0 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Search className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
                <h2 className="font-display text-lg font-semibold">Ask Life-OS</h2>
              </div>
              {askOffline && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1 text-xs font-medium text-[var(--text-muted)]">
                  <WifiOff className="h-3.5 w-3.5 text-[var(--marigold)]" aria-hidden="true" />
                  Offline preview ready — saved on your device
                </span>
              )}
            </div>

            <p className="text-sm text-[var(--text-muted)]">
              Search app guides, scoring rules, and your own saved notes, tasks, and wrap-ups in one
              place.
            </p>

            <form onSubmit={handleAsk} className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={askQuery}
                onChange={(e) => setAskQuery(e.target.value)}
                placeholder="Ask a question, e.g. How is my 2027 Tracker graded?"
                aria-label="Ask Life-OS query"
                className="min-w-0 flex-1"
              />
              <Button type="submit" disabled={askBusy} className="sm:shrink-0">
                <Search className="h-4 w-4" aria-hidden="true" />
                {askBusy ? 'Searching…' : 'Ask'}
              </Button>
            </form>

            <div className="flex flex-wrap gap-2">
              {ASK_SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => {
                    setAskQuery(suggestion);
                    void runAsk(suggestion);
                  }}
                  className="inline-flex min-h-11 items-center rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-left text-xs font-medium text-[var(--text)] hover:opacity-90 cursor-pointer"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </Card>

          {askError && (
            <Card className="border-[var(--rose)] p-4 text-sm text-[var(--rose-text)]">
              {askError}
            </Card>
          )}

          {askBusy && (
            <Card className="p-5 text-sm text-[var(--text-muted)]">
              Searching guides and your saved records…
            </Card>
          )}

          {!askBusy && askResult && (
            <Card className="min-w-0 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-[var(--text)]">Answer</h3>
                <span className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 py-1 text-xs font-medium text-[var(--text-muted)]">
                  {routeBadgeLabel(askResult.routeUsed)}
                </span>
              </div>

              <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--text)]">
                {askResult.answer}
              </p>

              <div className="border-t border-[var(--border)] pt-4 space-y-2.5">
                <p className="text-xs font-semibold text-[var(--text-muted)]">Sources</p>
                {askResult.sources.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    No matching sources found yet. Try another keyword or shorter question.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {askResult.sources.map((src, idx) => {
                      const isGuide = src.kind === 'guide';
                      return (
                        <li
                          key={`${src.kind}-${src.title}-${idx}`}
                          className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3 space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-[var(--text)]">
                              {src.title}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                isGuide
                                  ? 'bg-[#F2A61D]/20 text-[var(--text)]'
                                  : 'bg-[#2F9E74]/20 text-[var(--leaf-text)]'
                              }`}
                            >
                              {isGuide ? (
                                <BookOpen className="h-3 w-3" aria-hidden="true" />
                              ) : (
                                <NotebookText className="h-3 w-3" aria-hidden="true" />
                              )}
                              {isGuide ? 'Guide' : 'Your Records'}
                            </span>
                          </div>
                          {src.snippet && (
                            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                              {src.snippet}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </Card>
          )}
        </div>
      ) : mode === 'vision-coach' ? (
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
