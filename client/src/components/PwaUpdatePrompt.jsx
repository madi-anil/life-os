import { useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

export function PwaUpdatePrompt() {
  const [needRefresh, setNeedRefresh] = useState(false);
  const updateSWRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    const updateSW = registerSW({
      onNeedRefresh() {
        if (mounted) {
          setNeedRefresh(true);
        }
      },
      onOfflineReady() {
        // Offline cache is ready; no blocking banner required.
      },
    });
    updateSWRef.current = updateSW;

    return () => {
      mounted = false;
    };
  }, []);

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-0 left-0 right-0 z-50 flex items-center justify-center gap-3 border-t border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-center text-sm font-medium text-[var(--text)]"
    >
      <span>Update available</span>
      <button
        type="button"
        onClick={() => updateSWRef.current?.(true)}
        className="rounded-md bg-[var(--accent)] px-2.5 py-1 text-xs font-semibold text-white"
      >
        Refresh
      </button>
    </div>
  );
}
