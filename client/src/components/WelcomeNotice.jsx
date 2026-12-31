import { Compass, Lock, ShieldCheck, Sparkles, X } from 'lucide-react';
import { Button } from './ui/primitives.jsx';

export function WelcomeNotice({ open, onStartTour, onDismiss }) {
  if (!open) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 flex justify-end lg:inset-x-auto lg:bottom-6 lg:left-1/2 lg:-translate-x-1/2"
    >
      <section
        role="region"
        aria-label="Welcome notice and privacy summary"
        data-testid="welcome-notice"
        className="pointer-events-auto frosted-card w-full max-w-md rounded-2xl border-2 border-[#F2A61D]/75 p-4 text-[var(--text)]"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F2A61D]/20 text-[#925E04] dark:text-[#FFD27D]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Privacy &amp; Welcome
              </p>
              <h2 className="font-display text-base font-semibold leading-snug">
                Welcome to your 2027 Life-OS
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss welcome notice"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[var(--text-muted)]">
          <li className="flex items-start gap-2">
            <Lock
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--leaf-text)]"
              aria-hidden="true"
            />
            <span>Circle Vault is browser-side end-to-end encrypted.</span>
          </li>
          <li className="flex items-start gap-2">
            <ShieldCheck
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--leaf-text)]"
              aria-hidden="true"
            />
            <span>
              Personal logs, diary entries, wardrobe, and money are private to your account and
              hidden from Circle members and Moderators, stored on free-tier Postgres over TLS.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <Sparkles
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#925E04] dark:text-[#FFD27D]"
              aria-hidden="true"
            />
            <span>Optional AI actions run only when you explicitly click.</span>
          </li>
        </ul>

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onDismiss}>
            Dismiss
          </Button>
          <Button size="sm" onClick={onStartTour}>
            <Compass className="h-4 w-4" aria-hidden="true" />
            Start Tour
          </Button>
        </div>
      </section>
    </div>
  );
}
