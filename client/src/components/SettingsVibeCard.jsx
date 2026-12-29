import { useEffect, useState } from 'react';
import { MessageSquareHeart, Plus, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  DEFAULT_TIMEZONE,
  DEFAULT_VIBE_PREFS,
  VIBE_FREQUENCIES,
  VIBE_PERSONALITIES,
  getPartsInTz,
  isInQuietHours,
  isValidHHMM,
  pickVibeMessage,
  todayInTz,
} from '@life-os/shared';
import { useUpdatePreferences } from '../hooks/useAuth.js';
import { cn } from '../lib/utils.js';
import { Button, Card, Input, Label, Switch } from './ui/primitives.jsx';

export const VIBE_PREFS_STORAGE_KEY = 'lifeos_vibe_prefs';
export const VIBE_UPDATED_EVENT = 'lifeos-vibe-updated';

const MAX_CUSTOM_LINES = 20;
const MAX_CUSTOM_LINE_LENGTH = 200;

const PERSONALITY_META = Object.freeze({
  calm: {
    label: 'Calm',
    description: 'Gentle, grounding reminders at an unhurried pace.',
  },
  desi_witty: {
    label: 'Desi Witty',
    description: 'Light chai-time banter with warm everyday humor.',
  },
  flirty_playful: {
    label: 'Playful & Flirty',
    description: 'Upbeat, cheeky encouragement to keep your spark up.',
  },
  tough_love: {
    label: 'Tough Love',
    description: 'Direct, no-drift nudges when it is time to lock in.',
  },
});

const FREQUENCY_META = Object.freeze({
  low: { label: 'Low', hint: 'Occasional' },
  medium: { label: 'Medium', hint: 'Balanced' },
  lively: { label: 'Lively', hint: 'More often' },
});

function sanitizeVibePrefs(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const customLines = Array.isArray(src.customLines)
    ? src.customLines
        .map((line) => (typeof line === 'string' ? line.trim() : ''))
        .filter(Boolean)
        .slice(0, MAX_CUSTOM_LINES)
    : [];

  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_VIBE_PREFS.enabled,
    personality: VIBE_PERSONALITIES.includes(src.personality)
      ? src.personality
      : DEFAULT_VIBE_PREFS.personality,
    frequency: VIBE_FREQUENCIES.includes(src.frequency)
      ? src.frequency
      : DEFAULT_VIBE_PREFS.frequency,
    quietStart: isValidHHMM(src.quietStart) ? src.quietStart : DEFAULT_VIBE_PREFS.quietStart,
    quietEnd: isValidHHMM(src.quietEnd) ? src.quietEnd : DEFAULT_VIBE_PREFS.quietEnd,
    absenceAlertsEnabled:
      typeof src.absenceAlertsEnabled === 'boolean'
        ? src.absenceAlertsEnabled
        : DEFAULT_VIBE_PREFS.absenceAlertsEnabled,
    customLines,
  };
}

function readLocalVibePrefs() {
  if (typeof window === 'undefined') return sanitizeVibePrefs(DEFAULT_VIBE_PREFS);
  try {
    const raw = window.localStorage.getItem(VIBE_PREFS_STORAGE_KEY);
    if (!raw) return sanitizeVibePrefs(DEFAULT_VIBE_PREFS);
    return sanitizeVibePrefs(JSON.parse(raw));
  } catch {
    return sanitizeVibePrefs(DEFAULT_VIBE_PREFS);
  }
}

function mirrorVibePrefs(prefs) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VIBE_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors (private browsing).
  }
  window.dispatchEvent(new CustomEvent(VIBE_UPDATED_EVENT, { detail: prefs }));
}

function currentHHMMInTz() {
  const parts = getPartsInTz(new Date(), DEFAULT_TIMEZONE);
  return `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
}

export function SettingsVibeCard({ user }) {
  const updatePreferences = useUpdatePreferences();

  const [prefs, setPrefs] = useState(() => {
    const fromUser = user?.preferences?.vibeCompanion;
    if (fromUser && typeof fromUser === 'object' && !Array.isArray(fromUser)) {
      return sanitizeVibePrefs(fromUser);
    }
    return readLocalVibePrefs();
  });

  const [quietStartInput, setQuietStartInput] = useState(prefs.quietStart);
  const [quietEndInput, setQuietEndInput] = useState(prefs.quietEnd);
  const [newLine, setNewLine] = useState('');
  const [lineError, setLineError] = useState(null);
  const [preview, setPreview] = useState(null);
  const [previewSeed, setPreviewSeed] = useState(0);

  useEffect(() => {
    const fromUser = user?.preferences?.vibeCompanion;
    if (fromUser && typeof fromUser === 'object' && !Array.isArray(fromUser)) {
      const synced = sanitizeVibePrefs(fromUser);
      setPrefs(synced);
      setQuietStartInput(synced.quietStart);
      setQuietEndInput(synced.quietEnd);
      mirrorVibePrefs(synced);
    }
  }, [user?.preferences?.vibeCompanion]);

  async function persistVibe(nextRaw, successMessage) {
    const prev = prefs;
    const next = sanitizeVibePrefs(nextRaw);
    setPrefs(next);
    setQuietStartInput(next.quietStart);
    setQuietEndInput(next.quietEnd);
    mirrorVibePrefs(next);

    try {
      const res = await updatePreferences.mutateAsync({ vibeCompanion: next });
      const serverVibe = res?.preferences?.vibeCompanion;
      if (serverVibe && typeof serverVibe === 'object') {
        const reconciled = sanitizeVibePrefs(serverVibe);
        setPrefs(reconciled);
        setQuietStartInput(reconciled.quietStart);
        setQuietEndInput(reconciled.quietEnd);
        mirrorVibePrefs(reconciled);
      }
      if (successMessage) toast.success(successMessage);
    } catch (err) {
      setPrefs(prev);
      setQuietStartInput(prev.quietStart);
      setQuietEndInput(prev.quietEnd);
      mirrorVibePrefs(prev);
      toast.error(err instanceof Error ? err.message : 'Could not save vibe preferences');
    }
  }

  async function handleSaveQuietHours(event) {
    event.preventDefault();
    if (!isValidHHMM(quietStartInput) || !isValidHHMM(quietEndInput)) {
      toast.error('Enter valid HH:MM quiet hour times');
      return;
    }
    await persistVibe(
      { ...prefs, quietStart: quietStartInput, quietEnd: quietEndInput },
      'Quiet hours saved',
    );
  }

  async function handleAddCustomLine(event) {
    event.preventDefault();
    setLineError(null);
    const trimmed = newLine.trim();
    if (!trimmed) {
      setLineError('Write a short line before adding.');
      return;
    }
    if (trimmed.length > MAX_CUSTOM_LINE_LENGTH) {
      setLineError(`Keep lines under ${MAX_CUSTOM_LINE_LENGTH} characters.`);
      return;
    }
    if (prefs.customLines.length >= MAX_CUSTOM_LINES) {
      setLineError(`You can save up to ${MAX_CUSTOM_LINES} custom lines.`);
      return;
    }
    if (prefs.customLines.some((item) => item.toLowerCase() === trimmed.toLowerCase())) {
      setLineError('That line is already in your list.');
      return;
    }

    setNewLine('');
    await persistVibe(
      { ...prefs, customLines: [...prefs.customLines, trimmed] },
      'Custom line added',
    );
  }

  async function handleDeleteCustomLine(indexToRemove) {
    const nextLines = prefs.customLines.filter((_, idx) => idx !== indexToRemove);
    await persistVibe({ ...prefs, customLines: nextLines }, 'Custom line removed');
  }

  function handlePreviewVibe() {
    const nowHHMM = currentHHMMInTz();
    const todayISO = todayInTz(new Date(), DEFAULT_TIMEZONE);
    const effectivePrefs = {
      ...prefs,
      quietStart: isValidHHMM(quietStartInput) ? quietStartInput : prefs.quietStart,
      quietEnd: isValidHHMM(quietEndInput) ? quietEndInput : prefs.quietEnd,
    };
    const nextSeed = previewSeed + 1;
    setPreviewSeed(nextSeed);

    const mutedByOff = !effectivePrefs.enabled;
    const mutedByQuiet =
      !mutedByOff && isInQuietHours(nowHHMM, effectivePrefs.quietStart, effectivePrefs.quietEnd);

    const livePick = pickVibeMessage({
      hhmm: nowHHMM,
      todayISO,
      prefs: effectivePrefs,
      lastMessageKey: preview?.key || '',
      seed: nextSeed,
    });

    if (livePick) {
      setPreview({
        ...livePick,
        note: null,
      });
      return;
    }

    const samplePick = pickVibeMessage({
      hhmm: '12:00',
      todayISO,
      prefs: {
        ...effectivePrefs,
        enabled: true,
        quietStart: '03:00',
        quietEnd: '03:01',
      },
      lastMessageKey: preview?.key || '',
      seed: nextSeed,
    });

    setPreview({
      ...(samplePick || { key: `sample:${nextSeed}`, text: 'Take one calm step right now.' }),
      note: mutedByOff
        ? 'Companion is currently off — sample shown from your selected voice.'
        : mutedByQuiet
          ? `Quiet hours active right now (${effectivePrefs.quietStart}–${effectivePrefs.quietEnd} IST) — sample shown.`
          : null,
    });
  }

  return (
    <Card aria-label="Vibe companion" className="p-5 space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <MessageSquareHeart className="h-5 w-5 text-[var(--marigold)]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold">Vibe Companion</h2>
          </div>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Tune the tone, rhythm, quiet hours, and personal lines for your companion feed.
          </p>
        </div>
        <Switch
          id="vibe-enabled-switch"
          checked={prefs.enabled}
          disabled={updatePreferences.isPending}
          onCheckedChange={(checked) =>
            void persistVibe(
              { ...prefs, enabled: checked },
              checked ? 'Vibe Companion enabled' : 'Vibe Companion paused',
            )
          }
          aria-label="Enable Vibe Companion"
        />
      </div>

      {/* Personality Picker */}
      <div className="space-y-2.5 border-t border-[var(--border)] pt-4">
        <p className="text-sm font-medium text-[var(--text)]">Personality</p>
        <div className="grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Vibe personality">
          {VIBE_PERSONALITIES.map((key) => {
            const meta = PERSONALITY_META[key];
            const active = prefs.personality === key;
            return (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={updatePreferences.isPending}
                onClick={() =>
                  void persistVibe({ ...prefs, personality: key }, `Voice set to ${meta.label}`)
                }
                className={cn(
                  'flex min-h-11 flex-col items-start rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer disabled:opacity-50',
                  active
                    ? 'border-[#F2A61D] bg-[#F2A61D]/15 text-[var(--text)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-muted)]',
                )}
              >
                <span className="text-sm font-semibold">{meta.label}</span>
                <span className="mt-0.5 text-xs text-[var(--text-muted)]">{meta.description}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Frequency */}
      <div className="space-y-2.5 border-t border-[var(--border)] pt-4">
        <p className="text-sm font-medium text-[var(--text)]">Frequency</p>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Vibe frequency">
          {VIBE_FREQUENCIES.map((freq) => {
            const meta = FREQUENCY_META[freq];
            const active = prefs.frequency === freq;
            return (
              <Button
                key={freq}
                variant={active ? 'primary' : 'outline'}
                disabled={updatePreferences.isPending}
                role="radio"
                aria-checked={active}
                onClick={() =>
                  void persistVibe({ ...prefs, frequency: freq }, `Frequency set to ${meta.label}`)
                }
                className="flex-col gap-0 py-2"
              >
                <span>{meta.label}</span>
                <span className="text-[11px] font-normal opacity-80">{meta.hint}</span>
              </Button>
            );
          })}
        </div>
      </div>

      {/* Quiet Hours */}
      <form
        onSubmit={handleSaveQuietHours}
        className="space-y-3 border-t border-[var(--border)] pt-4"
      >
        <div>
          <p className="text-sm font-medium text-[var(--text)]">Quiet hours (IST)</p>
          <p className="text-xs text-[var(--text-muted)]">
            No vibe nudges or wake-up alerts appear during this window.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3 sm:items-end">
          <div>
            <Label htmlFor="vibe-quiet-start">Start</Label>
            <Input
              id="vibe-quiet-start"
              name="vibeQuietStart"
              type="time"
              value={quietStartInput}
              onChange={(e) => setQuietStartInput(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="vibe-quiet-end">End</Label>
            <Input
              id="vibe-quiet-end"
              name="vibeQuietEnd"
              type="time"
              value={quietEndInput}
              onChange={(e) => setQuietEndInput(e.target.value)}
            />
          </div>
          <Button type="submit" variant="outline" disabled={updatePreferences.isPending}>
            Save quiet hours
          </Button>
        </div>
      </form>

      {/* Absence Wake-Up Alerts */}
      <div className="flex items-center justify-between gap-4 border-t border-[var(--border)] pt-4">
        <div>
          <Label htmlFor="vibe-absence-switch" className="mb-0 cursor-pointer">
            Absence Wake-Up Alerts
          </Label>
          <p className="text-xs text-[var(--text-muted)]">
            Gentle check-in nudge if you have been away for two or more days.
          </p>
        </div>
        <Switch
          id="vibe-absence-switch"
          checked={prefs.absenceAlertsEnabled}
          disabled={updatePreferences.isPending}
          onCheckedChange={(checked) =>
            void persistVibe(
              { ...prefs, absenceAlertsEnabled: checked },
              checked ? 'Absence wake-up alerts enabled' : 'Absence wake-up alerts turned off',
            )
          }
          aria-label="Absence Wake-Up Alerts"
        />
      </div>

      {/* Preview a Vibe Now */}
      <div className="space-y-3 border-t border-[var(--border)] pt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[var(--text-muted)]">
            Test your selected personality and custom lines immediately.
          </p>
          <Button variant="outline" onClick={handlePreviewVibe}>
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Preview a Vibe Now
          </Button>
        </div>

        {preview && (
          <div
            role="status"
            aria-live="polite"
            className="muted-panel rounded-xl px-4 py-3 space-y-1"
          >
            <p className="text-sm font-medium text-[var(--text)]">&ldquo;{preview.text}&rdquo;</p>
            <p className="text-xs text-[var(--text-muted)]">
              {PERSONALITY_META[preview.personality]?.label || 'Companion'}
              {preview.source === 'custom' ? ' · Your custom line' : ''}
              {preview.note ? ` · ${preview.note}` : ''}
            </p>
          </div>
        )}
      </div>

      {/* Custom Lines */}
      <div className="space-y-3 border-t border-[var(--border)] pt-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-[var(--text)]">Custom Lines</h3>
          <span className="text-xs text-[var(--text-muted)]">
            {prefs.customLines.length}/{MAX_CUSTOM_LINES}
          </span>
        </div>
        <p className="text-xs text-[var(--text-muted)]">
          Add personal mantras or jokes. They rotate gently alongside your chosen personality.
        </p>

        <form onSubmit={handleAddCustomLine} className="flex flex-col gap-2 sm:flex-row">
          <div className="flex-1">
            <label htmlFor="vibe-custom-line-input" className="sr-only">
              Custom vibe line
            </label>
            <Input
              id="vibe-custom-line-input"
              name="vibeCustomLine"
              type="text"
              maxLength={MAX_CUSTOM_LINE_LENGTH}
              placeholder="e.g. Ship the ugly draft, polish after chai."
              value={newLine}
              onChange={(e) => {
                setNewLine(e.target.value);
                if (lineError) setLineError(null);
              }}
            />
          </div>
          <Button
            type="submit"
            variant="secondary"
            disabled={updatePreferences.isPending || prefs.customLines.length >= MAX_CUSTOM_LINES}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add line
          </Button>
        </form>

        {lineError && (
          <p role="alert" className="text-xs font-medium text-[var(--rose-text)]">
            {lineError}
          </p>
        )}

        {prefs.customLines.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--border)] px-3.5 py-3 text-xs text-[var(--text-muted)]">
            No custom lines yet.
          </p>
        ) : (
          <ul className="space-y-2" aria-label="Custom vibe lines">
            {prefs.customLines.map((line, index) => (
              <li
                key={`${index}-${line}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2"
              >
                <span className="min-w-0 flex-1 text-sm text-[var(--text)] break-words">
                  {line}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={updatePreferences.isPending}
                  onClick={() => void handleDeleteCustomLine(index)}
                  aria-label={`Delete custom line ${line}`}
                  title="Delete line"
                >
                  <Trash2 className="h-4 w-4 text-[var(--rose-text)]" aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
