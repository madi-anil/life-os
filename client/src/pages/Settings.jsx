import { useState } from 'react';
import { Download, KeyRound, Palette, Smartphone, Sparkles, X } from 'lucide-react';
import { toast } from 'sonner';
import { THEME_MODES } from '@life-os/shared';
import { api } from '../api/client.js';
import { useChangePasscode, useUpdateTheme } from '../hooks/useAuth.js';
import { Button, Input, Label, Switch } from '../components/ui/primitives.jsx';
import {
  applyThemeMode,
  getSeasonalEffectsEnabled,
  setSeasonalEffectsEnabled,
} from '../lib/utils.js';

const A2HS_DISMISSED_KEY = 'life-os-ios-a2hs-dismissed';

function getA2hsDismissed() {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(A2HS_DISMISSED_KEY) === 'true';
  } catch {
    return false;
  }
}

export default function Settings({ user }) {
  const updateTheme = useUpdateTheme();
  const changePasscode = useChangePasscode();

  const [currentPasscode, setCurrentPasscode] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [exporting, setExporting] = useState(false);
  const [seasonalEnabled, setSeasonalEnabled] = useState(getSeasonalEffectsEnabled);
  const [a2hsDismissed, setA2hsDismissed] = useState(getA2hsDismissed);

  function handleDismissA2hs() {
    setA2hsDismissed(true);
    try {
      localStorage.setItem(A2HS_DISMISSED_KEY, 'true');
    } catch {
      // Ignore storage errors (private browsing).
    }
  }

  function handleSeasonalToggle(checked) {
    setSeasonalEnabled(checked);
    setSeasonalEffectsEnabled(checked);
    toast.success(checked ? 'Seasonal effects enabled' : 'Seasonal effects turned off');
  }

  async function handleTheme(mode) {
    applyThemeMode(mode);
    localStorage.setItem('life-os-theme', mode);
    try {
      await updateTheme.mutateAsync(mode);
      toast.success(`Theme set to ${mode}`);
    } catch (err) {
      toast.error(err.message || 'Could not save theme');
    }
  }

  async function handlePasscodeSubmit(event) {
    event.preventDefault();
    try {
      await changePasscode.mutateAsync({ currentPasscode, newPasscode });
      setCurrentPasscode('');
      setNewPasscode('');
      toast.success('Passcode updated');
    } catch (err) {
      toast.error(err.message || 'Could not update passcode');
    }
  }

  async function handleExport() {
    setExporting(true);
    try {
      await api.download('/api/me/export', 'life-os-my-data.json');
      toast.success('Export downloaded');
    } catch (err) {
      toast.error(err.message || 'Could not export data');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold">Settings</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Signed in as {user?.name} (@{user?.username})
        </p>
      </div>

      {/* Theme */}
      <section className="flat-panel rounded-2xl p-5">
        <div className="mb-3 flex items-center gap-2">
          <Palette className="h-5 w-5 text-[var(--text-muted)]" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold">Theme</h2>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {THEME_MODES.map((mode) => {
            const active = (user?.theme_mode || 'system') === mode;
            return (
              <Button
                key={mode}
                variant={active ? 'primary' : 'outline'}
                onClick={() => handleTheme(mode)}
              >
                {mode.charAt(0).toUpperCase() + mode.slice(1)}
              </Button>
            );
          })}
        </div>
      </section>

      {/* Seasonal sky effects (remembered on this device) */}
      <section className="flat-panel rounded-2xl p-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[var(--text-muted)]" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold">Seasonal effects</h2>
            </div>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Gentle snow, sun glow, rain, or leaves inside the sky hero. Remembered on this device.
            </p>
          </div>
          <Switch
            id="seasonal-effects-switch"
            checked={seasonalEnabled}
            onCheckedChange={handleSeasonalToggle}
            aria-label="Seasonal effects"
          />
        </div>
      </section>

      {/* Change passcode */}
      <section className="flat-panel rounded-2xl p-5">
        <div className="mb-3 flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-[var(--text-muted)]" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold">Change passcode</h2>
        </div>
        <form onSubmit={handlePasscodeSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="cur-pass">Current passcode</Label>
              <Input
                id="cur-pass"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={currentPasscode}
                onChange={(e) => setCurrentPasscode(e.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="new-pass">New passcode (4–6 digits)</Label>
              <Input
                id="new-pass"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={newPasscode}
                onChange={(e) => setNewPasscode(e.target.value)}
                required
              />
            </div>
          </div>
          <Button type="submit" disabled={changePasscode.isPending}>
            {changePasscode.isPending ? 'Updating…' : 'Update passcode'}
          </Button>
        </form>
      </section>

      {/* Dismissible iPhone Add to Home Screen tip */}
      {!a2hsDismissed && (
        <section aria-label="Add to Home Screen on iPhone" className="flat-panel rounded-2xl p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-muted)] text-[var(--text)]">
                <Smartphone className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-lg font-semibold">Add to Home Screen on iPhone</h2>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                  Open Life-OS in Safari, tap the Share button, then tap &ldquo;Add to Home
                  Screen&rdquo; to launch it full-screen like an app.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDismissA2hs}
              aria-label="Dismiss Add to Home Screen tip"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {/* Export data */}
      <section className="flat-panel rounded-2xl p-5">
        <div className="mb-2 flex items-center gap-2">
          <Download className="h-5 w-5 text-[var(--text-muted)]" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold">Export my data</h2>
        </div>
        <p className="mb-4 text-sm text-[var(--text-muted)]">
          Download a JSON copy of your tasks, icks, vision board, logs, expenses, and budgets.
        </p>
        <Button variant="secondary" onClick={handleExport} disabled={exporting}>
          <Download className="h-4 w-4" aria-hidden="true" />
          {exporting ? 'Preparing…' : 'Download JSON'}
        </Button>
      </section>
    </div>
  );
}
