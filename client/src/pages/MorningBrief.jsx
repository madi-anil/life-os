import { useEffect, useRef, useState } from 'react';
import { Camera, Lock, Sparkles, Sun, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  MORNING_BRIEF_LANGUAGES,
  MORNING_BRIEF_MAX_SELFIES,
  buildLocalPreviewBrief,
  isLanguageEnabled,
  normalizeMorningBriefCards,
  sanitizeMorningBriefSources,
  todayInTz,
} from '@life-os/shared';
import { generateMorningBrief } from '../lib/aiClient.js';
import { compressSelfieImage, drawMorningBriefArtwork } from '../lib/morningBriefCanvas.js';
import { useCircleVault } from '../hooks/useCircleVault.jsx';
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
  const { vaultState, updateVault } = useCircleVault();
  const brief = vaultState.morningBrief || {};
  const sources = sanitizeMorningBriefSources(brief.sources);
  const selfies = Array.isArray(brief.selfies) ? brief.selfies : [];
  const cards = Array.isArray(brief.cards) ? brief.cards : [];

  const [tuneNote, setTuneNote] = useState(brief.tuneNote || '');
  const [brewing, setBrewing] = useState(false);

  const todayISO = todayInTz(new Date(), 'Asia/Kolkata');

  function updateBrief(patch) {
    updateVault((prev) => ({
      ...prev,
      morningBrief: { ...(prev.morningBrief || {}), ...patch },
    }));
  }

  async function handleBrew() {
    setBrewing(true);
    try {
      const res = await generateMorningBrief({
        language: 'en',
        tuneNote,
        likedTopics: [],
        dislikedTopics: [],
        context: {
          tasksCount: (vaultState.tasks || []).length,
          habitsCount: (vaultState.habits || []).length,
          sources,
        },
      });
      const nextCards = normalizeMorningBriefCards(res.cards, todayISO);
      updateBrief({ cards: nextCards, tuneNote, lastBrewedDate: todayISO });
      toast.success(`Brewed ${nextCards.length} Morning Brief cards.`);
    } catch {
      const fallback = buildLocalPreviewBrief(
        todayISO,
        (vaultState.tasks || []).length,
        (vaultState.habits || []).length,
        '',
      );
      updateBrief({ cards: fallback, tuneNote, lastBrewedDate: todayISO });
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold flex items-center gap-2">
            <Sun className="h-7 w-7 text-[#F2A61D]" aria-hidden="true" />
            Morning Brief
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Finite 3–4 card daily drop · zero endless feed
          </p>
        </div>
        <Button onClick={handleBrew} disabled={brewing}>
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          {brewing ? 'Brewing…' : 'Brew Today’s Brief'}
        </Button>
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
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          Sources (Google Workspace off by default)
        </p>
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
            className="text-xs text-[var(--text-muted)]"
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

      {/* 3-4 Story Cards */}
      {cards.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {cards.map((card, idx) => (
            <Card key={card.id} className="p-4 space-y-3">
              <BriefCardCanvas
                card={card}
                selfieDataUrl={selfies[idx % Math.max(1, selfies.length)]?.dataUrl}
              />
              <p className="text-sm text-[var(--text)]">{card.summary}</p>
              <ul className="list-disc pl-5 text-xs text-[var(--text-muted)] space-y-1">
                {(card.checklist || []).map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
