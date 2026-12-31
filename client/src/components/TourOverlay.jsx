import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight, Lightbulb, Sparkles, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';
import {
  CURRENT_TOUR_VERSION,
  REPLAY_TOUR_EVENT,
  TOUR_STEPS,
  getSeenTourVersion,
  getVisibleTourSteps,
  getWelcomeDismissed,
  resolveTourPlan,
  setSeenTourVersion,
  setWelcomeDismissed,
} from '../lib/tour.js';
import { WelcomeNotice } from './WelcomeNotice.jsx';
import { Button } from './ui/primitives.jsx';

export function TourOverlay({ user }) {
  const navigate = useNavigate();
  const location = useLocation();
  const visibleSteps = useMemo(() => getVisibleTourSteps(user, TOUR_STEPS), [user]);

  const [open, setOpen] = useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [mode, setMode] = useState('onboarding');
  const [steps, setSteps] = useState(visibleSteps);
  const [index, setIndex] = useState(0);
  const shouldScrollTargetRef = useRef(false);

  useEffect(() => {
    if (mode === 'onboarding') {
      setSteps(visibleSteps);
      setIndex((prev) => Math.min(prev, Math.max(0, visibleSteps.length - 1)));
    }
  }, [mode, visibleSteps]);

  useEffect(() => {
    if (open) {
      setWelcomeOpen(false);
      return;
    }
    const seen = getSeenTourVersion();
    const dismissed = getWelcomeDismissed();
    const onToday = location.pathname === '/today';

    if (!seen && !dismissed) {
      setWelcomeOpen(onToday);
      return;
    }

    setWelcomeOpen(false);

    if (seen && onToday) {
      const plan = resolveTourPlan(seen, CURRENT_TOUR_VERSION, visibleSteps);
      if (plan.shouldShow && plan.mode === 'whats_new') {
        shouldScrollTargetRef.current = false;
        setMode(plan.mode);
        setSteps(plan.steps);
        setIndex(0);
        setOpen(true);
      }
    }
  }, [open, location.pathname, visibleSteps]);

  useEffect(() => {
    const handleReplay = () => {
      shouldScrollTargetRef.current = false;
      setWelcomeOpen(false);
      setMode('onboarding');
      setSteps(visibleSteps);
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
  }, [location.pathname, navigate, visibleSteps]);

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
    setWelcomeDismissed(true);
    setSeenTourVersion(CURRENT_TOUR_VERSION);
    setWelcomeOpen(false);
    setOpen(false);
  }, []);

  const handleDismissWelcome = useCallback(() => {
    setWelcomeDismissed(true);
    setSeenTourVersion(CURRENT_TOUR_VERSION);
    setWelcomeOpen(false);
  }, []);

  const handleStartTour = useCallback(() => {
    setWelcomeDismissed(true);
    setWelcomeOpen(false);
    shouldScrollTargetRef.current = false;
    setMode('onboarding');
    setSteps(visibleSteps);
    setIndex(0);
    setOpen(true);
    if (location.pathname !== '/today') {
      navigate('/today');
    }
  }, [location.pathname, navigate, visibleSteps]);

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

  if (!open) {
    return (
      <WelcomeNotice
        open={welcomeOpen && location.pathname === '/today'}
        onStartTour={handleStartTour}
        onDismiss={handleDismissWelcome}
      />
    );
  }

  if (!activeStep) {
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

  function handleJumpToStep(stepIdx) {
    shouldScrollTargetRef.current = true;
    setIndex(stepIdx);
  }

  function handleOpenPage() {
    if (!activeStep.route) return;
    shouldScrollTargetRef.current = false;
    navigate(activeStep.route);
  }

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 flex justify-end lg:inset-x-auto lg:bottom-6 lg:left-1/2 lg:-translate-x-1/2"
    >
      <section
        role="region"
        aria-label={mode === 'whats_new' ? "What's new tour" : 'Guided tour'}
        data-testid="onboarding-tour"
        className="pointer-events-auto frosted-card max-h-[calc(100dvh-7rem)] w-full max-w-md overflow-y-auto rounded-2xl border-2 border-[#F2A61D] p-4 text-[var(--text)]"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F2A61D]/20 text-[#925E04] dark:text-[#FFD27D]">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                {mode === 'whats_new' ? `What’s new v${CURRENT_TOUR_VERSION}` : 'Quick Tour'} · Step{' '}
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

        {activeStep.quickTip && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#F2A61D]/40 bg-[#F2A61D]/12 px-3 py-2 text-xs leading-relaxed text-[var(--text)]">
            <Lightbulb
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#925E04] dark:text-[#FFD27D]"
              aria-hidden="true"
            />
            <span>
              <strong className="font-semibold">Quick tip:</strong> {activeStep.quickTip}
            </span>
          </div>
        )}

        {steps.length > 1 && (
          <nav aria-label="Tour step quick jump" className="mt-3 flex flex-wrap gap-1.5">
            {steps.map((step, stepIdx) => {
              const active = stepIdx === index;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => handleJumpToStep(stepIdx)}
                  aria-label={`Step ${stepIdx + 1}: ${step.title}`}
                  aria-current={active ? 'step' : undefined}
                  className={`inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#F2A61D] text-[var(--text)]'
                      : 'border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {stepIdx + 1}
                </button>
              );
            })}
          </nav>
        )}

        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Button variant="ghost" size="sm" onClick={finishTour}>
              Skip
            </Button>
            {activeStep.route && (
              <Button variant="secondary" size="sm" onClick={handleOpenPage}>
                Open Page
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleBack} disabled={isFirst}>
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              Back
            </Button>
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
