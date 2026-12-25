import { Link, Navigate } from 'react-router';
import { ArrowRight, Ban, CalendarCheck, Sparkles } from 'lucide-react';
import { getSkyBand } from '@life-os/shared';
import { Sky } from '../components/Sky.jsx';
import { Button } from '../components/ui/primitives.jsx';

const STEPS = [
  {
    icon: Ban,
    title: 'Drop the icks',
    text: 'Name the habits draining your time, write a counter-goal, and move one step onto your board.',
  },
  {
    icon: Sparkles,
    title: 'Picture the year',
    text: 'Pin images, notes, stickers, and an anchor quote across three focus areas—export as wallpaper.',
  },
  {
    icon: CalendarCheck,
    title: 'Do today',
    text: 'Plan a calm day around your energy, focus on at most three board tasks, and log water, mood, and spending.',
  },
];

export default function Welcome({ user }) {
  if (user) {
    return <Navigate to="/today" replace />;
  }

  const band = getSkyBand(new Date(), 'Asia/Kolkata');
  const darkHeroText = band === 'dawn' || band === 'day';

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:py-14">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#14213D] font-display text-sm font-bold text-[#F2A61D]">
              27
            </div>
            <span className="font-display text-lg font-bold">2027 Life-OS</span>
          </div>
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost">
              <Link to="/login">Log in</Link>
            </Button>
            <Button asChild>
              <Link to="/join">Join</Link>
            </Button>
          </div>
        </div>

        <Sky band={band} progress={68} showProgressLabel={false} className="mb-12">
          <div className="max-w-xl">
            <h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl lg:text-6xl">
              Make 2027 yours.
            </h1>
            <p
              className={`mt-4 text-base sm:text-lg ${
                darkHeroText ? 'text-[#14213D]/90' : 'text-white/95'
              }`}
            >
              A quiet, private planner for a small circle—turning your 2027 plans into simple daily
              action.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link to="/join">
                  Join with invite
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="secondary"
                className="bg-white/90 text-[#14213D] border-transparent hover:bg-white"
              >
                <Link to="/login">Log in</Link>
              </Button>
            </div>
          </div>
        </Sky>

        <section aria-label="How it works" className="grid gap-8 md:grid-cols-3">
          {STEPS.map((step, i) => {
            const Icon = step.icon;
            return (
              <div key={step.title} className="border-t border-[var(--border)] pt-5">
                <div className="mb-3 flex items-center gap-2.5 text-[var(--text-muted)]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  <span className="text-sm font-semibold tabular-nums">Step {i + 1}</span>
                </div>
                <h2 className="font-display text-xl font-semibold text-[var(--text)]">
                  {step.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">{step.text}</p>
              </div>
            );
          })}
        </section>
      </main>
    </div>
  );
}
