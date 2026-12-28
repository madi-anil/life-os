import { useState } from 'react';
import { Lock, ShieldCheck, Trash2, Unlock } from 'lucide-react';
import { toast } from 'sonner';
import {
  claimModerator,
  clearModeratorSession,
  fetchCircleAuditLogs,
  fetchModeratorOverview,
  isModeratorAuthenticated,
  resetMemberAccount,
  saveModeratorConfig,
  signInModerator,
  toggleMemberLock,
} from '../lib/circleClient.js';
import { Button, Card, Input } from './ui/primitives.jsx';

export function CircleModeratorCard() {
  const [authed, setAuthed] = useState(() => isModeratorAuthenticated());
  const [passcode, setPasscode] = useState('');
  const [overview, setOverview] = useState(null);
  const [logs, setLogs] = useState([]);
  const [maxMembers, setMaxMembers] = useState(10);
  const [announcement, setAnnouncement] = useState('');

  async function refresh() {
    const [ov, audit] = await Promise.all([
      fetchModeratorOverview(),
      fetchCircleAuditLogs(25, 0),
    ]);
    setOverview(ov);
    setMaxMembers(ov.config.maxMembers);
    setAnnouncement(ov.config.announcement || '');
    setLogs(audit.items || []);
  }

  async function handleAuth(claim) {
    try {
      if (claim) await claimModerator(passcode);
      else await signInModerator(passcode);
      setPasscode('');
      setAuthed(true);
      await refresh();
      toast.success('Circle Moderator portal unlocked.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Moderator auth failed.');
    }
  }

  if (!authed) {
    return (
      <Card className="p-5 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold">
            Encrypted Circle Moderator Portal
          </h2>
        </div>
        <p className="text-xs text-[var(--text-muted)]">
          Aggregate metadata only — zero access to encrypted Diary, Money, Icks, or Selfies.
        </p>
        <div className="flex flex-wrap gap-2">
          <Input
            type="password"
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            placeholder="Moderator passcode (6+ chars)"
            className="max-w-xs"
          />
          <Button size="sm" onClick={() => void handleAuth(false)}>
            Sign In
          </Button>
          <Button size="sm" variant="outline" onClick={() => void handleAuth(true)}>
            First-Run Claim
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold">
          Encrypted Circle Moderator Portal
        </h2>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            clearModeratorSession();
            setAuthed(false);
            setOverview(null);
          }}
        >
          Sign Out
        </Button>
      </div>

      {overview && (
        <>
          <p className="text-xs text-emerald-600 dark:text-emerald-400">
            {overview.privacyGuarantee}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                Friend Limit (10–20)
              </label>
              <Input
                type="number"
                min={10}
                max={20}
                value={maxMembers}
                onChange={(e) => setMaxMembers(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                Circle Announcement
              </label>
              <Input
                value={announcement}
                maxLength={280}
                onChange={(e) => setAnnouncement(e.target.value)}
                placeholder="Welcome message for friends"
              />
            </div>
          </div>
          <Button
            size="sm"
            onClick={async () => {
              await saveModeratorConfig({ maxMembers, announcement });
              await refresh();
              toast.success('Circle settings saved.');
            }}
          >
            Save Circle Config
          </Button>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold">Circle Members ({overview.members.length})</h3>
            {overview.members.map((m) => (
              <div
                key={m.username}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-semibold">{m.displayName}</span> (@{m.username}) · tasks:{' '}
                  {m.taskCount} · vault: {m.privateEncrypted ? 'AES-256-GCM' : 'empty'}
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await toggleMemberLock(m.username, !m.locked);
                      await refresh();
                    }}
                  >
                    {m.locked ? (
                      <>
                        <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                        Unlock
                      </>
                    ) : (
                      <>
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        Lock
                      </>
                    )}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await resetMemberAccount(m.username);
                      await refresh();
                      toast.success(`Reset/deleted @${m.username}`);
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
                    Reset
                  </Button>
                </div>
              </div>
            ))}
          </div>

          {logs.length > 0 && (
            <div className="space-y-1">
              <h3 className="text-sm font-semibold">Recent Circle Audit Logs</h3>
              <ul className="max-h-40 overflow-y-auto space-y-1 text-xs text-[var(--text-muted)]">
                {logs.map((l) => (
                  <li key={l.id}>
                    [{l.createdAt?.slice(0, 19)}] <strong>{l.actor}</strong> · {l.action} →{' '}
                    {l.target}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
