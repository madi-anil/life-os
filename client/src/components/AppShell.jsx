import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { CloudUpload, RefreshCw, WifiOff } from 'lucide-react';
import { Nav } from './Nav.jsx';
import { CarryOverFlashcard } from './CarryOverFlashcard.jsx';
import { QuickCaptureBar } from './QuickCaptureBar.jsx';
import { ReminderManager } from './ReminderManager.jsx';
import { AlarmWatcher } from './AlarmWatcher.jsx';
import { TourOverlay } from './TourOverlay.jsx';
import { VibeFeed } from './VibeFeed.jsx';
import { AmbientBackdrop } from './effects/AmbientBackdrop.jsx';
import { emitMood } from '../lib/moodSignal.js';
import { subscribeSlowServer } from '../api/client.js';
import {
  flushOutbox,
  getOfflineStatus,
  initOfflineSync,
  subscribeOfflineStatus,
} from '../lib/offlineSync.js';

export function AppShell({ user }) {
  const [slowServer, setSlowServer] = useState(false);
  const [offlineStatus, setOfflineStatus] = useState(getOfflineStatus);
  const location = useLocation();
  const mainRef = useRef(null);

  useEffect(() => subscribeSlowServer(setSlowServer), []);

  useEffect(() => {
    if (!user?.id) {
      emitMood(null);
    }
  }, [user?.id]);

  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
    if (typeof window !== 'undefined' && window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [location.pathname]);

  useEffect(() => {
    const cleanupSync = initOfflineSync();
    const unsubscribeStatus = subscribeOfflineStatus(setOfflineStatus);
    return () => {
      unsubscribeStatus();
      cleanupSync();
    };
  }, []);

  const showOfflineBadge = !offlineStatus.online || offlineStatus.pendingCount > 0;
  const pendingLabel = `${offlineStatus.pendingCount} change${offlineStatus.pendingCount === 1 ? '' : 's'}`;

  return (
    <div className="relative flex min-h-dvh w-full overflow-x-clip bg-[var(--bg)] text-[var(--text)] lg:h-dvh lg:overflow-hidden">
      <AmbientBackdrop />
      <Nav user={user} />

      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {slowServer && (
          <div
            role="status"
            aria-live="polite"
            className="border-b border-[var(--border)] bg-[#F2A61D] px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] text-center text-sm font-medium text-[var(--text)]"
          >
            Warming up your circle...
          </div>
        )}

        {showOfflineBadge && (
          <div
            role="status"
            aria-live="polite"
            className={`flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-[var(--border)] bg-[var(--surface-muted)] px-4 pb-2 text-center text-xs font-medium text-[var(--text)] sm:text-sm ${
              slowServer ? 'pt-2' : 'pt-[max(0.5rem,env(safe-area-inset-top))]'
            }`}
          >
            {!offlineStatus.online ? (
              <>
                <WifiOff className="h-4 w-4 shrink-0 text-[var(--marigold)]" aria-hidden="true" />
                <span>
                  {offlineStatus.pendingCount > 0
                    ? `Offline — ${pendingLabel} queued to sync`
                    : 'Offline — showing saved data'}
                </span>
              </>
            ) : offlineStatus.syncing ? (
              <>
                <RefreshCw
                  className="h-4 w-4 shrink-0 animate-spin text-[var(--leaf-text)]"
                  aria-hidden="true"
                />
                <span>Syncing {pendingLabel}…</span>
              </>
            ) : (
              <>
                <CloudUpload
                  className="h-4 w-4 shrink-0 text-[var(--marigold)]"
                  aria-hidden="true"
                />
                <span>{pendingLabel} pending sync</span>
                <button
                  type="button"
                  onClick={() => void flushOutbox()}
                  className="inline-flex min-h-11 items-center rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text)] hover:opacity-90 cursor-pointer"
                >
                  Sync now
                </button>
              </>
            )}
          </div>
        )}

        <main
          ref={mainRef}
          className="min-h-0 w-full flex-1 lg:overflow-y-auto lg:overscroll-contain pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pb-[calc(6rem+env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] lg:pl-[max(2rem,env(safe-area-inset-left))] lg:pr-[max(2rem,env(safe-area-inset-right))] lg:pb-[max(2.5rem,env(safe-area-inset-bottom))] lg:pt-[max(1.75rem,env(safe-area-inset-top))]"
        >
          <ReminderManager />
          <AlarmWatcher />
          <CarryOverFlashcard user={user} />
          <QuickCaptureBar />
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0.92 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0.92 }}
              transition={{ duration: 0.14 }}
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <TourOverlay user={user} />
      <VibeFeed user={user} />
    </div>
  );
}
