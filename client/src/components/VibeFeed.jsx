import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Sparkles, X } from 'lucide-react';
import {
  DEFAULT_TIMEZONE,
  buildPresenceNudge,
  getPartsInTz,
  pickVibeMessage,
  todayInTz,
} from '@life-os/shared';
import {
  readAndRecordPresence,
  readVibePrefs,
  updatePresenceRoute,
} from '../lib/vibePresence.js';

const VIBE_SESSION_KEY = 'lifeos_vibe_feed_state_v1';
const IMPORTANT_DAYS_FALLBACK_KEY = 'lifeos_important_days';

const FREQUENCY_COOLDOWN_MS = Object.freeze({
  low: 4 * 60 * 60 * 1000,
  medium: 60 * 60 * 1000,
  lively: 15 * 60 * 1000,
});

function currentHhmmInIst(now = new Date()) {
  const parts = getPartsInTz(now, DEFAULT_TIMEZONE);
  return `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
}

function readSessionState() {
  try {
    const raw = globalThis.sessionStorage?.getItem(VIBE_SESSION_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writeSessionState(next) {
  try {
    globalThis.sessionStorage?.setItem(VIBE_SESSION_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or sandbox restrictions.
  }
}

function readLocalImportantDays(queryClient) {
  const cached = queryClient?.getQueryData?.(['important-days']);
  if (Array.isArray(cached) && cached.length > 0) return cached;
  if (Array.isArray(cached?.items) && cached.items.length > 0) return cached.items;

  try {
    const raw = globalThis.localStorage?.getItem(IMPORTANT_DAYS_FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
    if (Array.isArray(parsed?.items)) return parsed.items;
    return [];
  } catch {
    return [];
  }
}

export function VibeFeed({ user }) {
  const location = useLocation();
  const queryClient = useQueryClient();
  const [item, setItem] = useState(null);
  const [dismissed, setDismissed] = useState(false);

  const arrivalPromiseRef = useRef(null);
  const evaluationDoneRef = useRef(false);
  const lastTrackedPathRef = useRef(location.pathname);

  useEffect(() => {
    if (evaluationDoneRef.current) return undefined;

    if (!arrivalPromiseRef.current) {
      lastTrackedPathRef.current = location.pathname;
      arrivalPromiseRef.current = readAndRecordPresence(location.pathname, new Date());
    }

    let cancelled = false;
    const now = new Date();
    const hhmm = currentHhmmInIst(now);
    const todayISO = todayInTz(now, DEFAULT_TIMEZONE);
    const prefs = readVibePrefs(user);

    void arrivalPromiseRef.current.then((snapshot) => {
      if (cancelled || evaluationDoneRef.current) return;
      evaluationDoneRef.current = true;

      const nudge = buildPresenceNudge({
        absenceDays: snapshot.absenceDays,
        entryRoute: snapshot.entryRoute,
        vibePersonality: prefs.personality,
        customLines: prefs.customLines,
        quietHours: { start: prefs.quietStart, end: prefs.quietEnd },
        hhmm,
        enabled: Boolean(prefs.enabled && prefs.absenceAlertsEnabled),
      });

      if (nudge) {
        setDismissed(false);
        setItem({
          kind: 'presence',
          text: nudge.message,
          cta: nudge.cta,
        });
        return;
      }

      if (!prefs.enabled) return;

      const sessionState = readSessionState();
      const importantDays = readLocalImportantDays(queryClient);
      const seed = Math.floor(now.getTime() / 60000);

      const picked = pickVibeMessage({
        hhmm,
        todayISO,
        prefs,
        importantDays,
        lastMessageKey: typeof sessionState.lastMessageKey === 'string' ? sessionState.lastMessageKey : '',
        seed,
      });

      if (!picked) return;

      const isPriority = picked.source === 'important_day' || picked.source === 'seasonal';
      const dismissedKey = `${todayISO}:${picked.key}`;
      if (isPriority && sessionState.dismissedPriorityKey === dismissedKey) {
        return;
      }

      if (!isPriority) {
        const cooldownMs =
          FREQUENCY_COOLDOWN_MS[prefs.frequency] ?? FREQUENCY_COOLDOWN_MS.medium;
        const lastShownAt = Number(sessionState.lastShownAt) || 0;
        if (lastShownAt > 0 && now.getTime() - lastShownAt < cooldownMs) {
          return;
        }
      }

      writeSessionState({
        ...sessionState,
        lastMessageKey: picked.key,
        lastShownAt: now.getTime(),
      });

      setDismissed(false);
      setItem({
        kind: picked.source,
        dismissKey: isPriority ? dismissedKey : null,
        text: picked.text,
        cta: null,
      });
    });

    return () => {
      cancelled = true;
    };
  }, [location.pathname, queryClient, user]);

  useEffect(() => {
    if (!arrivalPromiseRef.current) return;
    if (lastTrackedPathRef.current === location.pathname) return;
    lastTrackedPathRef.current = location.pathname;
    void updatePresenceRoute(location.pathname);
  }, [location.pathname]);

  function handleDismiss() {
    if (item?.dismissKey) {
      const sessionState = readSessionState();
      writeSessionState({
        ...sessionState,
        dismissedPriorityKey: item.dismissKey,
      });
    }
    setDismissed(true);
  }

  if (!item || dismissed) return null;

  const isPresence = item.kind === 'presence';

  return (
    <aside
      role="status"
      aria-live="polite"
      aria-label="Companion note"
      className="fixed bottom-20 left-4 right-4 z-20 mb-[env(safe-area-inset-bottom)] max-w-sm sm:left-auto lg:bottom-5 lg:mb-0"
    >
      <div
        className={`flat-panel flex items-start gap-2.5 rounded-2xl border p-3.5 shadow-sm ${
          isPresence
            ? 'border-[var(--marigold)] bg-[var(--surface)]'
            : 'border-[var(--border)] bg-[var(--surface)]'
        }`}
      >
        <span
          aria-hidden="true"
          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
            isPresence
              ? 'bg-[#F2A61D]/20 text-[var(--marigold)]'
              : 'bg-[var(--surface-muted)] text-[var(--text-muted)]'
          }`}
        >
          <Sparkles className="h-4 w-4" />
        </span>

        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-xs font-medium leading-relaxed text-[var(--text)] sm:text-sm">
            {item.text}
          </p>

          {item.cta?.to && item.cta?.label && (
            <Link
              to={item.cta.to}
              onClick={handleDismiss}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-[#F2A61D] px-3 py-1.5 text-xs font-semibold text-[#14213D] transition-colors hover:bg-[#DF9614]"
            >
              <span>{item.cta.label}</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </Link>
          )}
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss companion note"
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)] cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
