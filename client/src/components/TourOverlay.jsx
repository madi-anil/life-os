import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Sparkles, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';
import {
  CURRENT_TOUR_VERSION,
  REPLAY_TOUR_EVENT,
  TOUR_STEPS,
  getSeenTourVersion,
  resolveTourPlan,
  setSeenTourVersion,
} from '../lib/tour.js';
import { Button } from './ui/primitives.jsx';

export function TourOverlay() {
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState('onboarding');
  const [steps, setSteps] = useState([]);
  const [index, setIndex] = useState(0);
  const shouldScrollTargetRef = useRef(false);
  const prevPathRef = useRef(location.pathname);

  useEffect(() => {
    const seen = getSeenTourVersion();
    const plan = resolveTourPlan(seen, CURRENT_TOUR_VERSION, TOUR_STEPS);
    if (plan.shouldShow && location.pathname === '/today') {
      shouldScrollTargetRef.current = false;
      setMode(plan.mode);
      setSteps(plan.steps);
      setIndex(0);
      setOpen(true);
    }
  }, [location.pathname]);

  useEffect(() => {
    const prevPath = prevPathRef.current;
    prevPathRef.current = location.pathname;
    if (open && prevPath === '/today' && location.pathname !== '/today') {
      setSeenTourVersion(CURRENT_TOUR_VERSION);
      setOpen(false);
    }
  }, [open, location.pathname]);

  useEffect(() => {
    const handleReplay = () => {
      shouldScrollTargetRef.current = false;
      setMode('onboarding');
      setSteps(TOUR_STEPS);
      setIndex(0);
      setOpen(true);
      if (location.pathname !== '/today') {
        navigate('/today');
      }
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    };

    window.addEventListener(REPLAY_TOUR_EVENT, handleReplay);
    return () => window.removeEventListener(REPLAY_TOUR_EVENT, handleReplay);
  }, [location.pathname, navigate]);

  const activeStep = steps[index] || null;

  useEffect(() => {
    if (!open || !activeStep?.targetSelector) return undefined;

    const el = document.querySelector(activeStep.targetSelector);
    if (!el) return undefined;

    el.setAttribute('data-tour-active', 'true');
    if (shouldScrollTargetRef.current) {
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
    }

    return () => {
      el.removeAttribute('data-tour-active');
    };
  }, [open, activeStep, location.pathname]);

  const finishTour = useCallback(() => {
    setSeenTourVersion(CURRENT_TOUR_VERSION);
    setOpen(false);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        finishTour();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, finishTour]);

  if (!open || !activeStep || location.pathname !== '/today') {
    return null;
  }

  const isFirst = index === 0;
  const isLast = index === steps.length - 1;

  function handleBack() {
    if (isFirst) return;
    shouldScrollTargetRef.current = true;
    setIndex((prev) => Math.max(0, prev - 1));
  }

  function handleNext() {
    if (isLast) {
      finishTour();
      return;
    }
    shouldScrollTargetRef.current = true;
    setIndex((prev) => Math.min(steps.length - 1, prev + 1));
  }

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 flex justify-end lg:inset-x-auto lg:bottom-6 lg:left-1/2 lg:-translate-x-1/2"
    >
      <section
        role="region"
        aria-label={mode === 'whats_new' ? "What's new tour" : 'Guided tour'}
        data-testid="onboarding-tour"
        className="pointer-events-auto w-full max-w-sm rounded-2xl border-2 border-[#F2A61D] bg-[var(--surface)] p-4 text-[var(--text)]"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F2A61D]/20 text-[#925E04] dark:text-[#FFD27D]">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                {mode === 'whats_new' ? `What’s new v${CURRENT_TOUR_VERSION}` : 'Quick Tour'} ·{' '}
                {index + 1} of {steps.length}
              </p>
              <h2 className="font-display text-base font-semibold leading-snug">
                {activeStep.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={finishTour}
            aria-label="Skip tour"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-muted)]">
          {activeStep.description}
        </p>

        <div className="mt-3.5 flex items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={finishTour}>
            Skip
          </Button>
          <div className="flex items-center gap-2">
            {!isFirst && (
              <Button variant="outline" size="sm" onClick={handleBack}>
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Back
              </Button>
            )}
            <Button size="sm" onClick={handleNext}>
              {isLast ? 'Finish' : 'Next'}
              {!isLast && <ChevronRight className="h-4 w-4" aria-hidden="true" />}
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
