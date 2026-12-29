import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Camera, CheckSquare, Copy, Lock, Plus, Sparkles, Sun, Trash2, Volume2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  MORNING_BRIEF_LANGUAGES,
  MORNING_BRIEF_MAX_SELFIES,
  buildLocalPreviewBrief,
  extractBriefTopicPreferences,
  isLanguageEnabled,
  normalizeMorningBriefCards,
  sanitizeMorningBriefSources,
  todayInTz,
} from '@life-os/shared';
import { generateMorningBrief, synthesizeSpeechWav } from '../lib/aiClient.js';
import { buildMorningBriefAppsScript } from '../lib/appsScriptTemplate.js';
import {
  createCalendarAllDayEvent,
  createGoogleTask,
  getWorkspaceAuthState,
  subscribeWorkspaceAuth,
} from '../lib/workspaceClient.js';
import { compressSelfieImage, drawMorningBriefArtwork } from '../lib/morningBriefCanvas.js';
import { useCircleVault } from '../hooks/useCircleVault.jsx';
import { useHabits, useTasksList, useVision } from '../hooks/useQueries.js';
import { GoogleWorkspaceBadge } from '../components/GoogleWorkspaceBadge.jsx';
import { Button, Card, Input } from '../components/ui/primitives.jsx';

function BriefCardCanvas({ card, selfieDataUrl }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (canvasRef.current) {
      drawMorningBriefArtwork(canvasRef.current, card, selfieDataUrl);
    }
  }, [card, selfieDataUrl]);

  return (
    <canvas
      ref={canvasRef}
      width={640}
      height={360}
      className="w-full rounded-xl border border-[var(--border)]"
    />
  );
}

export default function MorningBrief() {
  const {
    vaultState,
    updateVault,
    toggleSaveMorningBriefCard,
    rateMorningBriefCard,
  } = useCircleVault();
  const brief = vaultState.morningBrief || {};
  const sources = sanitizeMorningBriefSources(brief.sources);
  const selfies = Array.isArray(brief.selfies) ? brief.selfies : [];
  const cards = Array.isArray(brief.cards) ? brief.cards : [];
  const library = Array.isArray(brief.library) ? brief.library : [];

  const todayISO = todayInTz(new Date(), 'Asia/Kolkata');
  const tasksQuery = useTasksList({ date: todayISO, limit: 50 });
  const habitsQuery = useHabits();
  const visionQuery = useVision(2027);

  const [viewMode, setViewMode] = useState('today');
  const [tuneNote, setTuneNote] = useState(brief.tuneNote || '');
  const [brewing, setBrewing] = useState(false);
  const [speakingCardId, setSpeakingCardId] = useState(null);
  const [audioUrl, setAudioUrl] = useState('');
  const [wsAuth, setWsAuth] = useState(() => getWorkspaceAuthState());
  const [showAppsScript, setShowAppsScript] = useState(false);
  const [scriptHour, setScriptHour] = useState(6);

  useEffect(() => subscribeWorkspaceAuth(setWsAuth), []);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const openTasksCount = useMemo(() => {
    const liveTasks = (tasksQuery.data?.pages || []).flatMap((p) => p?.tasks || []);
    const seenIds = new Set();
    let open = 0;
    for (const t of liveTasks) {
      if (t?.id) {
        if (seenIds.has(t.id)) continue;
        seenIds.add(t.id);
      }
      if (t && t.status !== 'DONE') open += 1;
    }
    for (const t of vaultState.tasks || []) {
      if (t?.id && seenIds.has(t.id)) continue;
      if (t && !t.completed) open += 1;
    }
    return open;
  }, [tasksQuery.data, vaultState.tasks]);

  const habitsCount = useMemo(() => {
    const liveHabits = habitsQuery.data?.habits || [];
    const seenIds = new Set();
    let count = 0;
    for (const h of liveHabits) {
      if (h?.id) {
        if (seenIds.has(h.id)) continue;
        seenIds.add(h.id);
      }
      if (h) count += 1;
    }
    for (const h of vaultState.habits || []) {
      if (h?.id && seenIds.has(h.id)) continue;
      if (h) count += 1;
    }
    return count;
  }, [habitsQuery.data, vaultState.habits]);

  const northStarTitle =
    vaultState.visionCards?.find((v) => v.isNorthStar)?.title ||
    visionQuery.data?.vision?.anchor_quote ||
    '';

  async function handleListenCard(card) {
    setSpeakingCardId(card.id);
    try {
      const script = `${card.headline}. ${card.summary}`;
      const blob = await synthesizeSpeechWav(script, 'Kore', false);
      setAudioUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(blob);
      });
      toast.success('Voice briefing ready below.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Voice synthesis unavailable.');
    } finally {
      setSpeakingCardId(null);
    }
  }

  async function handleCopyPrompt(scenePrompt) {
    if (!navigator.clipboard?.writeText) {
      toast.info('Select and copy the scene prompt text manually.');
      return;
    }
    try {
      await navigator.clipboard.writeText(scenePrompt || '');
      toast.success('Copied scene prompt.');
    } catch {
      toast.info('Select and copy the scene prompt text manually.');
    }
  }

  function handleToggleSaveCard(cardId) {
    const saved = toggleSaveMorningBriefCard(cardId);
    toast.success(saved ? 'Saved story to Library.' : 'Removed from Library.');
  }

  function handleAddLocalTask(stepText) {
    updateVault((prev) => ({
      ...prev,
      tasks: [
        ...(prev.tasks || []),
        {
          id: crypto.randomUUID(),
          title: stepText,
          completed: false,
          dueDate: todayISO,
          createdAt: new Date().toISOString(),
        },
      ],
    }));
    toast.success('Added to local tasks.');
  }

  const appsScriptCode = buildMorningBriefAppsScript({
    includeCalendar: Boolean(sources.googleCalendar),
    includeTasks: Boolean(sources.googleTasks),
    hour: scriptHour,
  });

  function updateBrief(patch) {
    updateVault((prev) => ({
      ...prev,
      morningBrief: { ...(prev.morningBrief || {}), ...patch },
    }));
  }

  function handleBuildLocalPreview() {
    const previewCards = buildLocalPreviewBrief(
      todayISO,
      openTasksCount,
      habitsCount,
      northStarTitle,
    );
    updateBrief({ cards: previewCards, lastBrewedDate: todayISO });
    setViewMode('today');
    toast.success('Created a 3-card local brief from your planner.');
  }

  async function handleBrew() {
    setBrewing(true);
    try {
      const { likedTopics, dislikedTopics } = extractBriefTopicPreferences(
        cards,
        library,
        vaultState.prefs?.likedTopics,
        vaultState.prefs?.dislikedTopics,
      );
      const res = await generateMorningBrief({
        language: 'en',
        tuneNote,
        likedTopics,
        dislikedTopics,
        context: {
          tasksCount: openTasksCount,
          habitsCount,
          sources,
        },
      });
      const nextCards = normalizeMorningBriefCards(res.cards, todayISO);
      updateBrief({ cards: nextCards, tuneNote, lastBrewedDate: todayISO });
      setViewMode('today');
      toast.success(`Brewed ${nextCards.length} Morning Brief cards.`);
    } catch {
      const fallback = buildLocalPreviewBrief(
        todayISO,
        openTasksCount,
        habitsCount,
        northStarTitle,
      );
      updateBrief({ cards: fallback, tuneNote, lastBrewedDate: todayISO });
      setViewMode('today');
      toast.info('Generated offline Morning Brief preview cards.');
    } finally {
      setBrewing(false);
    }
  }

  async function handleSelfieUpload(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (selfies.length >= MORNING_BRIEF_MAX_SELFIES) {
      toast.error(`Maximum ${MORNING_BRIEF_MAX_SELFIES} reference selfies allowed.`);
      return;
    }
    try {
      const compressed = await compressSelfieImage(file);
      updateBrief({
        selfies: [...selfies, { id: crypto.randomUUID(), ...compressed }],
      });
      toast.success('Compressed selfie (<=512px) saved in encrypted vault.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not process image.');
    }
  }

  const displayedCards = viewMode === 'today' ? cards : library;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-bold flex items-center gap-2">
            <Sun className="h-7 w-7 shrink-0 text-[#F2A61D]" aria-hidden="true" />
            Morning Brief
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Finite 3–4 card daily drop · zero endless feed
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={viewMode === 'today' ? 'primary' : 'outline'}
            aria-pressed={viewMode === 'today'}
            onClick={() => setViewMode('today')}
          >
            {`Today's Drop (${cards.length})`}
          </Button>
          <Button
            size="sm"
            variant={viewMode === 'library' ? 'primary' : 'outline'}
            aria-pressed={viewMode === 'library'}
            onClick={() => setViewMode('library')}
          >
            {`Saved Library (${library.length})`}
          </Button>
          <Button size="sm" variant="secondary" onClick={handleBuildLocalPreview}>
            Build Local 3-Card Brief
          </Button>
          <Button onClick={handleBrew} disabled={brewing}>
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            {brewing ? 'Brewing…' : 'Brew Today’s Brief'}
          </Button>
        </div>
      </div>

      {/* Languages (English Active, Telugu & Hindi Locked) */}
      <Card className="p-4 space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          Language
        </p>
        <div className="flex flex-wrap gap-2">
          {MORNING_BRIEF_LANGUAGES.map((lang) => {
            const enabled = isLanguageEnabled(lang.id);
            return (
              <button
                key={lang.id}
                type="button"
                disabled={!enabled}
                onClick={() => {
                  if (enabled) updateBrief({ language: lang.id });
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium ${
                  enabled
                    ? 'border-[#F2A61D] bg-[#F2A61D]/15 text-[var(--text)] cursor-pointer'
                    : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)] opacity-65 cursor-not-allowed'
                }`}
              >
                {!enabled && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
                <span>{lang.label}</span>
                <span className="text-[10px] opacity-80">({lang.note})</span>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Sources & Tune */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Sources (Google Workspace off by default)
          </p>
          <GoogleWorkspaceBadge compact />
        </div>
        <div className="flex flex-wrap gap-4 text-sm">
          {[
            ['localTasks', 'Local Tasks'],
            ['localHabits', 'Local Habits'],
            ['localMood', 'Mood'],
            ['localVision', 'Vision Board'],
            ['googleCalendar', 'Google Calendar'],
            ['googleTasks', 'Google Tasks'],
          ].map(([key, label]) => (
            <label key={key} className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={Boolean(sources[key])}
                onChange={(e) =>
                  updateBrief({ sources: { ...sources, [key]: e.target.checked } })
                }
              />
              {label}
            </label>
          ))}
        </div>
        <Input
          value={tuneNote}
          onChange={(e) => setTuneNote(e.target.value)}
          placeholder="Optional tune note (e.g. Keep it focused on deep work and hydration)"
        />
      </Card>

      {/* Reference Selfies (<=3, <=512px) */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-[#F2A61D]" aria-hidden="true" />
            <span className="text-sm font-semibold">
              Encrypted Reference Selfies ({selfies.length}/{MORNING_BRIEF_MAX_SELFIES})
            </span>
          </div>
          <input
            type="file"
            accept="image/*"
            onChange={handleSelfieUpload}
            className="max-w-full text-xs text-[var(--text-muted)]"
          />
        </div>
        {selfies.length > 0 && (
          <div className="flex flex-wrap gap-3">
            {selfies.map((s) => (
              <div key={s.id} className="relative">
                <img
                  src={s.dataUrl}
                  alt={s.name || 'Reference'}
                  className="h-16 w-16 rounded-full object-cover border border-[var(--border)]"
                />
                <button
                  type="button"
                  aria-label="Remove selfie"
                  onClick={() =>
                    updateBrief({ selfies: selfies.filter((x) => x.id !== s.id) })
                  }
                  className="absolute -right-1 -top-1 rounded-full bg-[var(--surface)] p-1 shadow cursor-pointer"
                >
                  <Trash2 className="h-3 w-3 text-rose-500" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* 3-4 Story Cards (Today's Drop or Saved Library) */}
      {audioUrl && (
        <Card className="p-3">
          <audio controls autoPlay src={audioUrl} className="w-full" />
        </Card>
      )}
      {displayedCards.length === 0 ? (
        <Card className="p-4">
          <p className="text-sm text-[var(--text-muted)]">
            {viewMode === 'today'
              ? 'No Morning Brief cards yet. Click "Brew Today’s Brief" or "Build Local 3-Card Brief" above to create your calm 3–4 card drop.'
              : 'No saved stories in your Library yet. Click Save to Library on any card to keep it here.'}
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {displayedCards.map((card, idx) => {
            const isSaved = Boolean(card.saved) || library.some((item) => item.id === card.id);
            return (
              <Card
                key={card.id}
                className="min-w-0 p-4 space-y-3"
                style={
                  card.accentColor
                    ? { borderTopColor: card.accentColor, borderTopWidth: '3px' }
                    : undefined
                }
              >
                <BriefCardCanvas
                  card={card}
                  selfieDataUrl={selfies[idx % Math.max(1, selfies.length)]?.dataUrl}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center rounded-full border border-[#F2A61D]/40 bg-[#F2A61D]/15 px-2.5 py-0.5 text-xs font-semibold text-[var(--text)]">
                    {card.category || 'Daily Plan'}
                  </span>
                  <span className="text-xs text-[var(--text-muted)]">
                    {card.date || todayISO} · EN
                  </span>
                </div>
                <h3 className="font-display text-lg font-semibold leading-snug text-[var(--text)]">
                  {card.headline}
                </h3>
                <p className="text-sm text-[var(--text)]">{card.summary}</p>
                <ul className="space-y-2 text-xs text-[var(--text-muted)]">
                  {(card.checklist || []).map((step, i) => (
                    <li
                      key={i}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] px-2.5 py-1.5"
                    >
                      <span className="min-w-0 flex-1 text-[var(--text)]">{step}</span>
                      <div className="flex flex-wrap gap-1">
                        <button
                          type="button"
                          onClick={() => handleAddLocalTask(step)}
                          className="inline-flex items-center gap-1 rounded border border-[var(--border)] px-2 py-1 text-[11px] hover:bg-[var(--surface-muted)] cursor-pointer"
                        >
                          <Plus className="h-3 w-3" aria-hidden="true" />
                          Task
                        </button>
                        <button
                          type="button"
                          disabled={!wsAuth.connected}
                          title={wsAuth.connected ? 'Send to Google Calendar' : 'Connect Google first'}
                          onClick={async () => {
                            try {
                              await createCalendarAllDayEvent({
                                summary: step,
                                date: todayISO,
                                description: card.headline,
                              });
                              toast.success('Sent to Google Calendar.');
                            } catch (err) {
                              toast.error(err instanceof Error ? err.message : 'Calendar sync failed.');
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded border border-[var(--border)] px-2 py-1 text-[11px] hover:bg-[var(--surface-muted)] disabled:opacity-45 cursor-pointer"
                        >
                          <Calendar className="h-3 w-3" aria-hidden="true" />
                          Cal
                        </button>
                        <button
                          type="button"
                          disabled={!wsAuth.connected}
                          title={wsAuth.connected ? 'Send to Google Tasks' : 'Connect Google first'}
                          onClick={async () => {
                            try {
                              await createGoogleTask({ title: step, notes: card.headline, due: todayISO });
                              toast.success('Sent to Google Tasks.');
                            } catch (err) {
                              toast.error(err instanceof Error ? err.message : 'Google Tasks sync failed.');
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded border border-[var(--border)] px-2 py-1 text-[11px] hover:bg-[var(--surface-muted)] disabled:opacity-45 cursor-pointer"
                        >
                          <CheckSquare className="h-3 w-3" aria-hidden="true" />
                          GTask
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
                {card.scenePrompt && (
                  <p className="text-xs text-[var(--text-muted)] break-words">
                    {`Scene prompt: ${card.scenePrompt}`}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={speakingCardId === card.id}
                    onClick={() => handleListenCard(card)}
                  >
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {speakingCardId === card.id ? 'Synthesizing…' : 'Listen'}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleCopyPrompt(card.scenePrompt)}
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copy Prompt
                  </Button>
                  <Button
                    size="sm"
                    variant={isSaved ? 'primary' : 'secondary'}
                    aria-pressed={isSaved}
                    onClick={() => handleToggleSaveCard(card.id)}
                  >
                    {isSaved ? 'Saved ★' : 'Save to Library'}
                  </Button>
                  <Button
                    size="sm"
                    variant={card.rating === 'up' ? 'leaf' : 'outline'}
                    aria-label={`Like ${card.headline}`}
                    aria-pressed={card.rating === 'up'}
                    onClick={() => rateMorningBriefCard(card.id, 'up')}
                  >
                    👍
                  </Button>
                  <Button
                    size="sm"
                    variant={card.rating === 'down' ? 'danger' : 'outline'}
                    aria-label={`Dislike ${card.headline}`}
                    aria-pressed={card.rating === 'down'}
                    onClick={() => rateMorningBriefCard(card.id, 'down')}
                  >
                    👎
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* B4: 6:00 AM Google Apps Script Exporter */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-[var(--text)]">
              6:00 AM Automated Gmail Script (B4)
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Runs inside your own Google account / Drive — zero load on the Render Free Tier server.
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => setShowAppsScript((v) => !v)}>
            {showAppsScript ? 'Hide Script' : 'View & Copy Script'}
          </Button>
        </div>
        {showAppsScript && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="flex items-center gap-1.5">
                Daily IST hour:
                <Input
                  type="number"
                  min={0}
                  max={23}
                  value={scriptHour}
                  onChange={(e) => setScriptHour(Number(e.target.value))}
                  className="w-20"
                />
              </label>
              <Button
                size="sm"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(appsScriptCode);
                    toast.success('Apps Script copied to clipboard.');
                  } catch {
                    toast.error('Copy failed — select the text below manually.');
                  }
                }}
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy Code.gs
              </Button>
            </div>
            <pre className="max-h-72 overflow-auto rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-[11px] text-[var(--text)]">
              {appsScriptCode}
            </pre>
          </div>
        )}
      </Card>
    </div>
  );
}
