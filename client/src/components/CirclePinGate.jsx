import { useEffect, useState } from 'react';
import { Lock, ShieldCheck, Users } from 'lucide-react';
import { toast } from 'sonner';
import { isFeatureEnabled, isValidPin, isValidUsername } from '@life-os/shared';
import { fetchCircleStatus } from '../lib/circleClient.js';
import { useCircleVault } from '../hooks/useCircleVault.jsx';
import { Button, Card, Input } from './ui/primitives.jsx';

export function CirclePinGate({ user, onAuthenticated }) {
  const groupMode = isFeatureEnabled('groupCircle', {
    userOverrides: user?.features ?? user?.feature_flags,
  });
  const { circleUser, registerCircle, loginCircle, logoutCircle } = useCircleVault();
  const [mode, setMode] = useState('login');
  const [status, setStatus] = useState(null);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!groupMode) return undefined;
    let active = true;
    fetchCircleStatus()
      .then((d) => {
        if (active) setStatus(d);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [groupMode]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!isValidUsername(username)) {
      setError('Username must be 3–24 characters (letters, numbers, ., _, -).');
      return;
    }
    if (!isValidPin(pin)) {
      setError('PIN passcode must be 4 to 6 digits.');
      return;
    }
    setBusy(true);
    try {
      const user =
        mode === 'register'
          ? await registerCircle({ username, displayName: displayName || username, pin })
          : await loginCircle({ username, pin });
      setPin('');
      toast.success(
        mode === 'register'
          ? groupMode
            ? `Welcome to the circle, ${user.displayName}!`
            : `Sync Vault created for ${user.displayName}!`
          : `Sync Vault unlocked for ${user.displayName}`,
      );
      onAuthenticated?.(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  }

  if (circleUser) {
    return (
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-emerald-500" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-[var(--text)]">
                Sync Vault Unlocked: {circleUser.displayName} (@{circleUser.username})
              </p>
              <p className="text-xs text-[var(--muted)]">
                AES-256-GCM vault unlocked in memory only
              </p>
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={async () => {
              await logoutCircle();
              toast.success('Locked and signed out of Sync Vault.');
            }}
          >
            Lock &amp; Sign Out
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {groupMode ? (
            <Users className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
          ) : (
            <Lock className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
          )}
          <h3 className="font-display text-base font-bold text-[var(--text)]">
            Unlock with Personal PIN
          </h3>
        </div>
        {groupMode && status && (
          <span className="rounded-full border border-[var(--border)] px-2.5 py-0.5 text-xs text-[var(--muted)]">
            {status.memberCount} / {status.maxMembers} friends
          </span>
        )}
      </div>

      {groupMode && status?.announcement && (
        <p className="mt-2 rounded-lg bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--text)]">
          Announcement: {status.announcement}
        </p>
      )}

      <div className="mt-3 flex gap-2">
        <Button
          type="button"
          size="sm"
          variant={mode === 'login' ? 'primary' : 'secondary'}
          onClick={() => {
            setMode('login');
            setError('');
          }}
        >
          Sign In
        </Button>
        <Button
          type="button"
          size="sm"
          variant={mode === 'register' ? 'primary' : 'secondary'}
          onClick={() => {
            setMode('register');
            setError('');
          }}
        >
          Create Vault
        </Button>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--muted)]">
            Username (3–24 chars)
          </label>
          <Input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="e.g. anil.27"
            autoComplete="username"
          />
        </div>
        {mode === 'register' && (
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--muted)]">
              Display Name
            </label>
            <Input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Anil"
            />
          </div>
        )}
        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--muted)]">
            4–6 Digit PIN Passcode (never stored in localStorage)
          </label>
          <Input
            type="password"
            inputMode="numeric"
            maxLength={6}
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="••••"
          />
        </div>
        {error && <p className="text-xs font-medium text-rose-500">{error}</p>}
        <Button type="submit" disabled={busy} className="w-full">
          <Lock className="h-4 w-4" aria-hidden="true" />
          {busy
            ? 'Unlocking...'
            : mode === 'register'
              ? 'Create & Encrypt Vault'
              : 'Sign In & Decrypt Vault'}
        </Button>
      </form>
    </Card>
  );
}
