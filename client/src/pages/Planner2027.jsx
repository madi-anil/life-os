import { useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { PLANNER_WORLDS } from '@life-os/shared';
import '../styles/planner-worlds.css';
import { usePlannerBootstrap, useUpdatePlannerPrefs } from '../hooks/usePlannerQueries.js';
import { PlannerHome, PlannerToday } from '../components/planner/PlannerDailyAndHome.jsx';
import { PlannerFood, PlannerWeek, PlannerWorkouts } from '../components/planner/PlannerWeekFoodWork.jsx';
import {
  PlannerChapters,
  PlannerGoals,
  PlannerStory,
  PlannerWheel,
} from '../components/planner/PlannerGoalsWheelStory.jsx';
import { ListPageSkeleton } from '../components/states/States.jsx';

const TABS = [
  { id: 'home', label: 'Home' },
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'Week' },
  { id: 'food', label: 'Food' },
  { id: 'workouts', label: 'Workouts' },
  { id: 'goals', label: 'Goals' },
  { id: 'chapters', label: 'Chapters' },
  { id: 'wheel', label: 'Life Wheel' },
  { id: 'story', label: 'Story' },
];

export default function Planner2027() {
  const [activeTab, setActiveTab] = useState('home');
  const { data: bootstrap, isLoading, error } = usePlannerBootstrap();
  const updatePrefs = useUpdatePlannerPrefs();

  const activeWorld = bootstrap?.preferences?.world || 'rose';
  const soundEnabled = Boolean(bootstrap?.preferences?.sound_enabled);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-6xl p-4 sm:p-6">
        <ListPageSkeleton />
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-sm">
          Could not load 2027 Planner right now. Please refresh or check your connection.
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-3 py-4 sm:px-6 sm:py-6">
      <div
        className="planner-world-scope p-4 sm:p-6 space-y-5 overflow-hidden"
        data-planner-world={activeWorld}
      >
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="pw-muted text-[11px] font-semibold uppercase tracking-widest">
              Life-OS Add-On
            </p>
            <h1 className="font-display text-2xl font-bold sm:text-3xl">2027 Soft Planner</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-full border border-[var(--pw-border)] bg-[var(--pw-glass)] px-2.5 py-1.5">
              {PLANNER_WORLDS.map((w) => {
                const selected = activeWorld === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    title={w.label}
                    aria-label={`Switch theme to ${w.label}`}
                    aria-pressed={selected}
                    onClick={() => updatePrefs.mutate({ world: w.id })}
                    className={`h-6 w-6 rounded-full transition cursor-pointer ${
                      selected ? 'ring-2 ring-white scale-110' : 'opacity-75 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: w.swatch }}
                  />
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => updatePrefs.mutate({ sound_enabled: !soundEnabled })}
              aria-label={soundEnabled ? 'Mute planner chimes' : 'Enable planner chimes'}
              className="pw-ghost flex h-9 w-9 items-center justify-center rounded-full cursor-pointer"
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </header>

        <nav
          aria-label="2027 Planner sections"
          className="flex gap-1.5 overflow-x-auto pb-1"
        >
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              aria-pressed={activeTab === tab.id}
              className={`min-h-9 shrink-0 rounded-lg px-3.5 text-xs font-semibold transition cursor-pointer ${
                activeTab === tab.id ? 'pw-btn' : 'pw-ghost'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <main>
          {activeTab === 'home' && (
            <PlannerHome
              bootstrap={bootstrap}
              soundEnabled={soundEnabled}
              onNavigateTab={setActiveTab}
            />
          )}
          {activeTab === 'today' && (
            <PlannerToday bootstrap={bootstrap} soundEnabled={soundEnabled} />
          )}
          {activeTab === 'week' && (
            <PlannerWeek bootstrap={bootstrap} soundEnabled={soundEnabled} />
          )}
          {activeTab === 'food' && (
            <PlannerFood bootstrap={bootstrap} soundEnabled={soundEnabled} />
          )}
          {activeTab === 'workouts' && (
            <PlannerWorkouts bootstrap={bootstrap} soundEnabled={soundEnabled} />
          )}
          {activeTab === 'goals' && (
            <PlannerGoals bootstrap={bootstrap} soundEnabled={soundEnabled} />
          )}
          {activeTab === 'chapters' && <PlannerChapters bootstrap={bootstrap} />}
          {activeTab === 'wheel' && <PlannerWheel soundEnabled={soundEnabled} />}
          {activeTab === 'story' && (
            <PlannerStory bootstrap={bootstrap} soundEnabled={soundEnabled} />
          )}
        </main>
      </div>
    </div>
  );
}
