import { useState } from 'react';
import { Download, KeyRound, Palette } from 'lucide-react';
import { toast } from 'sonner';
import { THEME_MODES } from '@life-os/shared';
import { useChangePasscode, useUpdateTheme } from '../hooks/useAuth.js';
import { Button, Input, Label } from '../components/ui/primitives.jsx';
import { applyThemeMode } from '../lib/utils.js';

export default function Settings({ user }) {
  const updateTheme = useUpdateTheme();
  const changePasscode = useChangePasscode();

  const [currentPasscode, setCurrentPasscode] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [exporting, setExporting] = useState(false);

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
      const res = await fetch('/api/me/export', { credentials: 'include' });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'life-os-my-data.json';
      a.click();
      URL.revokeObjectURL(url);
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
