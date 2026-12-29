import { Link } from 'react-router';
import { Settings, ShieldCheck, Sun } from 'lucide-react';
import { CirclePinGate } from '../components/CirclePinGate.jsx';
import { Button } from '../components/ui/primitives.jsx';

export default function Circle() {
  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">Sync Vault</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Personal AES-256-GCM encrypted sync for your alarms, snooze preferences, Morning Brief
            library, and evening wrap-ups.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline">
            <Link to="/morning-brief">
              <Sun className="h-4 w-4" aria-hidden="true" />
              Morning Brief
            </Link>
          </Button>
          <Button asChild variant="secondary">
            <Link to="/settings">
              <Settings className="h-4 w-4" aria-hidden="true" />
              Settings
            </Link>
          </Button>
        </div>
      </div>

      <CirclePinGate />

      <div className="flat-panel flex items-start gap-3 rounded-2xl p-4">
        <ShieldCheck
          className="mt-0.5 h-5 w-5 shrink-0 text-[var(--leaf-text)]"
          aria-hidden="true"
        />
        <p className="text-xs leading-relaxed text-[var(--text-muted)]">
          Your PIN never leaves your browser memory and is never saved to{' '}
          <code className="rounded bg-[var(--surface-muted)] px-1 py-0.5">localStorage</code>. All
          private data is encrypted with AES-256-GCM on this device before syncing across your
          devices.
        </p>
      </div>
    </div>
  );
}
