import { useEffect, useMemo, useState } from 'react';
import { Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import { PLANNER_AREAS, PLANNER_CHAPTERS } from '@life-os/shared';
import {
  useCreatePlannerGoal,
  useDeletePlannerGoal,
  usePlannerGoals,
  usePlannerStory,
  usePlannerWheel,
  useSavePlannerStory,
  useSetWheelRating,
  useUpdatePlannerGoal,
} from '../../hooks/usePlannerQueries.js';
import { playPlannerChime } from '../../lib/plannerSound.js';

export function PlannerGoals({ bootstrap, soundEnabled }) {
  const { data } = usePlannerGoals();
  const createGoal = useCreatePlannerGoal();
  const updateGoal = useUpdatePlannerGoal();
  const deleteGoal = useDeletePlannerGoal();

  const [areaFilter, setAreaFilter] = useState('all');
  const [revealedSecrets, setRevealedSecrets] = useState({});
  const [newTitle, setNewTitle] = useState('');
  const [newArea, setNewArea] = useState('hop');
  const [newKind, setNewKind] = useState('milestone');

  const goals = data?.goals || bootstrap?.goals || [];
  const visibleGoals = areaFilter === 'all' ? goals : goals.filter((g) => g.area_key === areaFilter);

  function handleAddGoal(e) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    createGoal.mutate({
      area_key: newArea,
      title: newTitle.trim(),
      kind: newKind,
      target_value: newKind === 'jar' ? 50000 : newKind === 'counter' ? 10 : 4,
      current_value: 0,
      unit: newKind === 'jar' ? '₹' : newKind === 'counter' ? 'times' : 'ch',
      is_secret: newKind === 'secret',
    });
    playPlannerChime(soundEnabled, 'done');
    setNewTitle('');
  }

  function handleToggleChapter(goal, chKey) {
    const cur = Boolean(goal.chapters?.[chKey]);
    updateGoal.mutate({
      id: goal.id,
      chapters: { [chKey]: !cur },
    });
    playPlannerChime(soundEnabled, cur ? 'tap' : 'done');
  }

  const areaMeta = (key) => PLANNER_AREAS.find((a) => a.key === key) || { label: key, color: '#94a3b8' };

  return (
    <div className="space-y-4">
      <div className="pw-glass p-4 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setAreaFilter('all')}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
            areaFilter === 'all' ? 'pw-btn' : 'pw-ghost'
          }`}
        >
          All ({goals.length})
        </button>
        {PLANNER_AREAS.map((a) => (
          <button
            key={a.key}
            type="button"
            onClick={() => setAreaFilter(a.key)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
              areaFilter === a.key ? 'pw-btn' : 'pw-ghost'
            }`}
          >
            {a.label}
          </button>
        ))}
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {visibleGoals.map((g) => {
          const meta = areaMeta(g.area_key);
          const hiddenSecret = g.is_secret && !revealedSecrets[g.id];
          const target = Number(g.target_value || 0);
          const current = Number(g.current_value || 0);
          const isAuto = g.kind === 'auto';
          const autoVal =
            g.goal_key === 'body_gym' ? bootstrap?.weekGymCount || 0 : current;

          return (
            <div
              key={g.id}
              className="pw-glass p-4 space-y-3"
              style={{ borderLeftWidth: 3, borderLeftColor: meta.color }}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="pw-muted text-[11px] font-medium">{meta.label}</p>
                  <h3 className="font-semibold text-sm sm:text-base">
                    {hiddenSecret ? '•••••••• Private Secret Goal' : g.title}
                  </h3>
                </div>
                <div className="flex items-center gap-1.5">
                  {g.is_secret && (
                    <button
                      type="button"
                      onClick={() =>
                        setRevealedSecrets((prev) => ({ ...prev, [g.id]: !prev[g.id] }))
                      }
                      aria-label={hiddenSecret ? 'Reveal secret goal' : 'Hide secret goal'}
                      className="pw-ghost flex h-8 w-8 items-center justify-center cursor-pointer"
                    >
                      {hiddenSecret ? <Eye className="h-4 w-4" aria-hidden="true" /> : <EyeOff className="h-4 w-4" aria-hidden="true" />}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => deleteGoal.mutate(g.id)}
                    aria-label={`Delete goal ${g.title}`}
                    className="pw-muted hover:text-rose-400 p-1 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {!hiddenSecret && g.kind === 'jar' && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span>Savings Jar</span>
                    <span className="font-semibold">
                      ₹{current.toLocaleString()} / ₹{target.toLocaleString()}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max={target || 50000}
                    step="500"
                    value={Math.min(target || 50000, current)}
                    onChange={(e) => updateGoal.mutate({ id: g.id, current_value: Number(e.target.value) })}
                    className="w-full accent-[var(--pw-accent)]"
                  />
                </div>
              )}

              {!hiddenSecret && g.kind === 'counter' && (
                <div className="flex items-center justify-between gap-2">
                  <span className="pw-muted text-xs">
                    {current} / {target} {g.unit}
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateGoal.mutate({ id: g.id, current_value: Math.max(0, current - 1) })}
                      className="pw-ghost h-8 w-8 text-sm font-bold cursor-pointer"
                    >
                      -
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        updateGoal.mutate({ id: g.id, current_value: current + 1 });
                        playPlannerChime(soundEnabled, 'done');
                      }}
                      className="pw-btn h-8 w-8 text-sm font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              )}

              {!hiddenSecret && isAuto && (
                <p className="pw-muted text-xs">
                  Auto-linked: <strong className="text-[var(--pw-ink)]">{autoVal}</strong> / {target} {g.unit}
                </p>
              )}

              <div className="flex items-center gap-1.5">
                {PLANNER_CHAPTERS.map((ch) => {
                  const done = Boolean(g.chapters?.[ch.key]);
                  return (
                    <button
                      key={ch.key}
                      type="button"
                      onClick={() => handleToggleChapter(g, ch.key)}
                      className={`flex-1 rounded-md py-1.5 text-[11px] font-semibold cursor-pointer ${
                        done
                          ? 'bg-[var(--pw-accent)] text-[var(--pw-accent-ink)]'
                          : 'border border-[var(--pw-border)] pw-muted'
                      }`}
                    >
                      {ch.key.toUpperCase()}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <form onSubmit={handleAddGoal} className="pw-glass p-4 flex flex-wrap gap-2">
        <input
          type="text"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="Add a custom 2027 goal..."
          className="pw-input min-h-10 flex-1 min-w-[200px] px-3 text-sm"
        />
        <select
          value={newArea}
          onChange={(e) => setNewArea(e.target.value)}
          className="pw-input min-h-10 px-2.5 text-xs"
        >
          {PLANNER_AREAS.map((a) => (
            <option key={a.key} value={a.key} className="text-slate-900">
              {a.label}
            </option>
          ))}
        </select>
        <select
          value={newKind}
          onChange={(e) => setNewKind(e.target.value)}
          className="pw-input min-h-10 px-2.5 text-xs"
        >
          <option value="milestone" className="text-slate-900">Milestone</option>
          <option value="counter" className="text-slate-900">Counter</option>
          <option value="jar" className="text-slate-900">Savings Jar</option>
          <option value="secret" className="text-slate-900">Secret</option>
        </select>
        <button type="submit" className="pw-btn flex min-h-10 items-center gap-1 px-4 text-sm cursor-pointer">
          <Plus className="h-4 w-4" aria-hidden="true" /> Add goal
        </button>
      </form>
    </div>
  );
}

export function PlannerChapters({ bootstrap }) {
  const { data } = usePlannerGoals();
  const goals = data?.goals || bootstrap?.goals || [];
  const total = goals.length || 1;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {PLANNER_CHAPTERS.map((ch) => {
        const doneCount = goals.filter((g) => Boolean(g.chapters?.[ch.key])).length;
        const pct = Math.round((doneCount / total) * 100);
        return (
          <div key={ch.key} className="pw-glass p-5 space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <p className="pw-muted text-xs font-medium">{ch.months}</p>
                <h3 className="font-display text-xl font-bold">{ch.label}</h3>
                <p className="pw-muted text-xs">{ch.theme}</p>
              </div>
              <span className="text-2xl font-bold">{pct}%</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${pct}%`, backgroundColor: 'var(--pw-accent)' }}
              />
            </div>
            <p className="pw-muted text-xs">
              {doneCount} of {goals.length} goals ticked in {ch.label}
            </p>
          </div>
        );
      })}
    </div>
  );
}

export function PlannerWheel({ soundEnabled }) {
  const { data } = usePlannerWheel();
  const setRating = useSetWheelRating();
  const ratings = useMemo(() => data?.ratings || {}, [data?.ratings]);
  const average = data?.average ?? 0;

  const lowestArea = useMemo(() => {
    let best = null;
    for (const a of PLANNER_AREAS) {
      const score = ratings[a.key] ?? 6;
      if (!best || score < best.score) best = { ...a, score };
    }
    return best;
  }, [ratings]);

  function polarToCartesian(cx, cy, r, angleDeg) {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }

  function slicePath(idx, score) {
    const r = 28 + (score / 10) * 86;
    const startAngle = idx * 45;
    const endAngle = startAngle + 45;
    const p1 = polarToCartesian(150, 150, r, startAngle);
    const p2 = polarToCartesian(150, 150, r, endAngle);
    return `M 150 150 L ${p1.x} ${p1.y} A ${r} ${r} 0 0 1 ${p2.x} ${p2.y} Z`;
  }

  function cycleArea(areaKey) {
    const cur = ratings[areaKey] ?? 6;
    const next = cur >= 10 ? 1 : cur + 1;
    setRating.mutate({ areaKey, score: next });
    playPlannerChime(soundEnabled, 'tap');
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="pw-glass p-5 flex flex-col items-center justify-center">
        <svg viewBox="0 0 300 300" className="w-full max-w-[300px]" aria-label="Interactive Life Wheel">
          {[3, 6, 10].map((ring) => (
            <circle
              key={ring}
              cx="150"
              cy="150"
              r={28 + (ring / 10) * 86}
              fill="none"
              stroke="rgba(255,255,255,0.18)"
              strokeDasharray="3 4"
            />
          ))}
          {PLANNER_AREAS.map((area, idx) => {
            const score = ratings[area.key] ?? 6;
            const labelPos = polarToCartesian(150, 150, 130, idx * 45 + 22.5);
            return (
              <g key={area.key}>
                <path
                  d={slicePath(idx, score)}
                  fill={area.color}
                  fillOpacity="0.65"
                  stroke="rgba(255,255,255,0.45)"
                  strokeWidth="1.5"
                  className="cursor-pointer transition-opacity hover:fill-opacity-90"
                  onClick={() => cycleArea(area.key)}
                />
                <text
                  x={labelPos.x}
                  y={labelPos.y}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="currentColor"
                  fontSize="9"
                  fontWeight="600"
                >
                  {score}
                </text>
              </g>
            );
          })}
          <circle cx="150" cy="150" r="28" fill="rgba(15,23,42,0.55)" stroke="rgba(255,255,255,0.35)" />
          <text x="150" y="147" textAnchor="middle" fill="#fff" fontSize="14" fontWeight="700">
            {average}
          </text>
          <text x="150" y="160" textAnchor="middle" fill="rgba(255,255,255,0.75)" fontSize="7">
            AVG
          </text>
        </svg>
        <p className="pw-muted mt-2 text-xs text-center">Click any slice to cycle 1–10</p>
      </div>

      <div className="pw-glass p-5 space-y-3">
        {lowestArea && (
          <div className="rounded-xl border border-[var(--pw-border)] bg-[var(--pw-glass-strong)] p-3 text-xs">
            Lowest area to nurture: <strong>{lowestArea.label}</strong> ({lowestArea.score}/10)
          </div>
        )}
        <div className="space-y-2.5">
          {PLANNER_AREAS.map((area) => {
            const score = ratings[area.key] ?? 6;
            return (
              <div key={area.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 font-medium">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: area.color }} />
                    {area.label}
                  </span>
                  <span className="font-semibold">{score} / 10</span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="10"
                  value={score}
                  onChange={(e) => setRating.mutate({ areaKey: area.key, score: Number(e.target.value) })}
                  className="w-full accent-[var(--pw-accent)]"
                  aria-label={`${area.label} rating`}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function PlannerStory({ bootstrap, soundEnabled }) {
  const { data } = usePlannerStory();
  const saveStory = useSavePlannerStory();
  const story = data?.story || bootstrap?.story || {};

  const [proudOf, setProudOf] = useState(story.proud_of || '');
  const [drainedMe, setDrainedMe] = useState(story.drained_me || '');
  const [becoming, setBecoming] = useState(story.becoming || '');
  const [swaps, setSwaps] = useState(() => {
    const base = Array.isArray(story.swaps) ? story.swaps : [];
    return [0, 1, 2].map((i) => base[i] || { from: '', to: '' });
  });
  const [savedNote, setSavedNote] = useState('');

  useEffect(() => {
    setProudOf(story.proud_of || '');
    setDrainedMe(story.drained_me || '');
    setBecoming(story.becoming || '');
    const base = Array.isArray(story.swaps) ? story.swaps : [];
    setSwaps([0, 1, 2].map((i) => base[i] || { from: '', to: '' }));
  }, [story.proud_of, story.drained_me, story.becoming, story.swaps]);

  async function handleSave(e) {
    e.preventDefault();
    await saveStory.mutateAsync({
      proud_of: proudOf,
      drained_me: drainedMe,
      becoming,
      swaps,
    });
    playPlannerChime(soundEnabled, 'done');
    setSavedNote('Story saved privately.');
  }

  return (
    <form onSubmit={handleSave} className="pw-glass p-5 space-y-4">
      <div>
        <h2 className="font-display text-xl font-bold">2026 → 2027 Story</h2>
        <p className="pw-muted text-xs">Private reflection — never shared or exposed in moderator views.</p>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <label className="space-y-1.5 text-xs font-medium">
          <span>What I&apos;m proud of</span>
          <textarea
            value={proudOf}
            onChange={(e) => setProudOf(e.target.value)}
            rows={4}
            className="pw-input w-full p-3 text-sm font-normal"
          />
        </label>
        <label className="space-y-1.5 text-xs font-medium">
          <span>What drained me</span>
          <textarea
            value={drainedMe}
            onChange={(e) => setDrainedMe(e.target.value)}
            rows={4}
            className="pw-input w-full p-3 text-sm font-normal"
          />
        </label>
        <label className="space-y-1.5 text-xs font-medium">
          <span>Who I&apos;m becoming</span>
          <textarea
            value={becoming}
            onChange={(e) => setBecoming(e.target.value)}
            rows={4}
            className="pw-input w-full p-3 text-sm font-normal"
          />
        </label>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-semibold">3 Energy Swaps (From → To)</p>
        <div className="grid gap-2 md:grid-cols-3">
          {swaps.map((sw, idx) => (
            <div key={idx} className="rounded-xl border border-[var(--pw-border)] bg-[var(--pw-glass)] p-3 space-y-2">
              <input
                type="text"
                value={sw.from}
                onChange={(e) =>
                  setSwaps((prev) => prev.map((x, i) => (i === idx ? { ...x, from: e.target.value } : x)))
                }
                placeholder="From..."
                className="pw-input min-h-9 w-full px-3 text-xs"
              />
              <input
                type="text"
                value={sw.to}
                onChange={(e) =>
                  setSwaps((prev) => prev.map((x, i) => (i === idx ? { ...x, to: e.target.value } : x)))
                }
                placeholder="To..."
                className="pw-input min-h-9 w-full px-3 text-xs"
              />
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={saveStory.isPending}
          className="pw-btn min-h-10 px-5 text-sm cursor-pointer disabled:opacity-50"
        >
          {saveStory.isPending ? 'Saving...' : 'Save Story'}
        </button>
        {savedNote && <span className="pw-muted text-xs">{savedNote}</span>}
      </div>
    </form>
  );
}
