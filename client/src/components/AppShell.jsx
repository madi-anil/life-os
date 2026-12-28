import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { Nav } from './Nav.jsx';
import { CarryOverFlashcard } from './CarryOverFlashcard.jsx';
import { QuickCaptureBar } from './QuickCaptureBar.jsx';
import { ReminderManager } from './ReminderManager.jsx';
import { AlarmWatcher } from './AlarmWatcher.jsx';
import { TourOverlay } from './TourOverlay.jsx';
import { subscribeSlowServer } from '../api/client.js';

export function AppShell({ user }) {
  const [slowServer, setSlowServer] = useState(false);
  const location = useLocation();

  useEffect(() => subscribeSlowServer(setSlowServer), []);

  return (
    <div className="flex min-h-screen w-full bg-[var(--bg)] text-[var(--text)]">
      <Nav user={user} />

      <div className="flex min-w-0 flex-1 flex-col">
        {slowServer && (
          <div
            role="status"
            aria-live="polite"
            className="border-b border-[var(--border)] bg-[#F2A61D] px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] text-center text-sm font-medium text-[var(--text)]"
          >
            Warming up your circle...
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pb-[calc(6rem+env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] lg:pl-[max(2rem,env(safe-area-inset-left))] lg:pr-[max(2rem,env(safe-area-inset-right))] lg:pb-[max(2.5rem,env(safe-area-inset-bottom))] lg:pt-[max(1.75rem,env(safe-area-inset-top))]">
          <ReminderManager />
          <AlarmWatcher />
          <CarryOverFlashcard user={user} />
          <TourOverlay />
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
    </div>
  );
}
