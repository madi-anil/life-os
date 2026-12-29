import { useEffect, useState } from 'react';
import { RefreshCw, Unplug } from 'lucide-react';
import { toast } from 'sonner';
import {
  clearWorkspaceSession,
  connectGoogleWorkspace,
  getWorkspaceAuthState,
  subscribeWorkspaceAuth,
} from '../lib/workspaceClient.js';
import { Button } from './ui/primitives.jsx';

export function GoogleWorkspaceBadge({ compact = false }) {
  const [auth, setAuth] = useState(() => getWorkspaceAuthState());
  const [busy, setBusy] = useState(false);

  useEffect(() => subscribeWorkspaceAuth(setAuth), []);

  async function handleConnect() {
    setBusy(true);
    try {
      await connectGoogleWorkspace();
      toast.success('Google Workspace connected (in-memory token only).');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not connect Google Workspace.');
    } finally {
      setBusy(false);
    }
  }

  const label = !auth.configured
    ? 'Google Not Configured'
    : auth.connected
      ? 'Google Connected'
      : auth.expired
        ? 'Google Expired'
        : 'Not Connected';

  const dotClass = auth.connected
    ? 'bg-emerald-500'
    : auth.expired
      ? 'bg-amber-500'
      : 'bg-slate-400';

  return (
    <div className={`flex flex-wrap items-center gap-2 ${compact ? '' : 'justify-between'}`}>
      <span className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1 text-xs font-medium text-[var(--text)]">
        <span className={`h-2 w-2 rounded-full ${dotClass}`} aria-hidden="true" />
        {label}
      </span>

      <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" disabled={busy || !auth.configured} onClick={handleConnect}>
          <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />
          {auth.connected ? 'Reconnect Google' : 'Connect Google'}
        </Button>
        {auth.connected && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              clearWorkspaceSession();
              toast.info('Disconnected Google Workspace token from memory.');
            }}
          >
            <Unplug className="h-3.5 w-3.5" aria-hidden="true" />
            Disconnect
          </Button>
        )}
      </div>
    </div>
  );
}
