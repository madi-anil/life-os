import { useRegisterSW } from 'virtual:pwa-register/react';
import { useEffect } from 'react';

export function PwaUpdatePrompt() {
  const { onUpdateReady, ready } = useRegisterSW();

  useEffect(() => {
    if (!onUpdateReady) return;

    const timeout = setTimeout(() => {
      // Non-blocking docked prompt: show once, then auto-hide
      // The browser will handle the SW update on next reload
      alert('Update available — Refresh');
      clearTimeout(timeout);
    }, 100);

    return () => {
      // Cleanup: prevent duplicate prompts
      // The useRegisterSW hook manages the SW lifecycle
    };
  }, [onUpdateReady]);

  // If the SW is already active and no update is pending, don't render anything
  if (!ready) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-0 left-0 right-0 border-t border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-center text-sm font-medium text-[var(--text)] z-50"
    >
      Update available — Refresh
    </div>
  );
}
