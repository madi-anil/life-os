import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { Nav } from './Nav.jsx';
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
            className="border-b border-[var(--border)] bg-[#F2A61D] px-4 py-2 text-center text-sm font-medium text-[#14213D]"
          >
            Waking the server…
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-5 sm:px-6 lg:px-8 lg:pb-10 lg:pt-7">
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
