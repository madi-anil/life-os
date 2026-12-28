import { useState } from 'react';
import { CheckCircle2, MoonStar, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { MOOD_PIXELS, todayInTz } from '@life-os/shared';
import { alarmAudio } from '../lib/alarmAudio.js';
import { useCircleVault } from '../hooks/useCircleVault.jsx';
import { Button, Card, Input } from '../components/ui/primitives.jsx';

export default function EveningWrapUp() {
  const { vaultState, updateVault } = useCircleVault();
  const todayISO = todayInTz(new Date(), 'Asia/Kolkata');
  const history = vaultState.eveningWrapUps || [];
  const existing = history.find((w) => w.date === todayISO);

  const [winsText, setWinsText] = useState(
    existing?.wins?.join('\n') || '',
  );
  const [tomorrowFocus, setTomorrowFocus] = useState(existing?.tomorrowFocus || '');
  const [reflection, setReflection] = useState(existing?.reflection || '');
  const [mood, setMood] = useState(existing?.mood || 'good');

  function handleSave(e) {
    e.preventDefault();
    const wins = winsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12);
    const entry = {
      date: todayISO,
      wins,
      tomorrowFocus: tomorrowFocus.trim().slice(0, 140),
      reflection: reflection.trim().slice(0, 600),
      mood,
      updatedAt: new Date().toISOString(),
    };
    updateVault((prev) => {
      const rest = (prev.eveningWrapUps || []).filter((w) => w.date !== todayISO);
      return { ...prev, eveningWrapUps: [entry, ...rest].slice(0, 366) };
    });
    alarmAudio.preview('calm_ceg', vaultState.prefs?.alarmVolume ?? 0.6);
    toast.success('Evening Wrap-Up saved.');
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold flex items-center gap-2">
          <MoonStar className="h-7 w-7 text-[#F2A61D]" aria-hidden="true" />
          Evening Wrap-Up
        </h1>
        <p className="text-sm text-[var(--text-muted)]">
          Close {todayISO} calmly, name tomorrow’s #1 focus, and save one reflection.
        </p>
      </div>

      <Card className="p-5">
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
              Today’s Wins (one per line)
            </label>
            <textarea
              rows={3}
              value={winsText}
              onChange={(e) => setWinsText(e.target.value)}
              placeholder="Finished deep work block&#10;Drank 8 glasses of water"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-sm text-[var(--text)]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
              Evening Mood
            </label>
            <div className="flex flex-wrap gap-2">
              {MOOD_PIXELS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMood(m)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-medium capitalize cursor-pointer ${
                    mood === m
                      ? 'border-[#F2A61D] bg-[#F2A61D]/15 text-[var(--text)]'
                      : 'border-[var(--border)] text-[var(--text-muted)]'
                  }`}
                >
                  {m.replace('_', ' ')}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
              Tomorrow’s #1 Focus
            </label>
            <Input
              value={tomorrowFocus}
              onChange={(e) => setTomorrowFocus(e.target.value)}
              placeholder="What single outcome makes tomorrow a win?"
              maxLength={140}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
              One-line Reflection
            </label>
            <Input
              value={reflection}
              onChange={(e) => setReflection(e.target.value)}
              placeholder="What did today teach you?"
              maxLength={600}
            />
          </div>

          <Button type="submit">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Save Evening Wrap-Up
          </Button>
        </form>
      </Card>

      {history.length > 0 && (
        <Card className="p-5 space-y-3">
          <h2 className="font-display text-lg font-semibold">Recent Wrap-Ups</h2>
          <ul className="space-y-2">
            {history.slice(0, 5).map((item) => (
              <li
                key={item.date}
                className="rounded-xl border border-[var(--border)] px-3 py-2 text-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                    {item.date}
                  </span>
                  <span className="text-xs capitalize text-[var(--text-muted)]">
                    {item.mood?.replace('_', ' ') || 'logged'}
                  </span>
                </div>
                {item.tomorrowFocus && (
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Next focus: {item.tomorrowFocus}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
