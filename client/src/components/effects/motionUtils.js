import { createElement as h, useEffect, useState } from 'react';
import { MoonStar, X } from 'lucide-react';
import { cn, formatINR, formatReadableDate } from '../../lib/utils.js';

const BURST_COLORS = ['#f2a61d', '#2f9e74', '#5b9be8', '#e35d73', '#8a73d1', '#f6d167'];

function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Triggers a View Transitions radial circle reveal from click coordinates when switching themes.
 * Falls back to an instant switch if unsupported or prefers-reduced-motion is enabled.
 */
export function toggleThemeWithReveal(nextMode, applyFn, event) {
  if (typeof applyFn !== 'function') return;
  if (
    typeof document === 'undefined' ||
    typeof document.startViewTransition !== 'function' ||
    prefersReducedMotion()
  ) {
    applyFn(nextMode);
    return;
  }

  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 720;
  const hasPointerCoords =
    event &&
    typeof event.clientX === 'number' &&
    typeof event.clientY === 'number' &&
    (event.clientX !== 0 || event.clientY !== 0);

  const x = hasPointerCoords ? event.clientX : vw / 2;
  const y = hasPointerCoords ? event.clientY : vh / 2;
  const maxRadius = Math.hypot(Math.max(x, vw - x), Math.max(y, vh - y));

  const root = document.documentElement;
  root.style.setProperty('--dl-x', `${x}px`);
  root.style.setProperty('--dl-y', `${y}px`);
  root.style.setProperty('--dl-end', `${Math.ceil(maxRadius)}px`);

  try {
    const transition = document.startViewTransition(() => {
      applyFn(nextMode);
    });
    if (transition && transition.finished && typeof transition.finished.finally === 'function') {
      transition.finished.catch(() => {}).finally(() => {
        root.style.removeProperty('--dl-x');
        root.style.removeProperty('--dl-y');
        root.style.removeProperty('--dl-end');
      });
    }
  } catch {
    root.style.removeProperty('--dl-x');
    root.style.removeProperty('--dl-y');
    root.style.removeProperty('--dl-end');
    applyFn(nextMode);
  }
}

/**
 * Spawns a lightweight GPU-only DOM confetti burst and floating cheer pill at (x, y).
 * Auto-removes after 900ms and skips cleanly under prefers-reduced-motion: reduce.
 */
export function burst(x, y, { count = 12, word = 'Nice!' } = {}) {
  if (typeof document === 'undefined' || prefersReducedMotion()) return;

  const safeCount = Math.max(1, Math.min(24, Math.round(Number(count) || 12)));
  const vw = window.innerWidth || 390;
  const vh = window.innerHeight || 844;
  const originX = Number.isFinite(x) ? Math.max(16, Math.min(vw - 16, x)) : vw / 2;
  const originY = Number.isFinite(y) ? Math.max(16, Math.min(vh - 16, y)) : vh / 2;

  const layer = document.createElement('div');
  layer.className = 'dl-burst-layer';
  layer.setAttribute('aria-hidden', 'true');
  layer.dataset.burstLayer = 'true';
  layer.style.left = `${originX}px`;
  layer.style.top = `${originY}px`;

  for (let i = 0; i < safeCount; i += 1) {
    const angle = (Math.PI * 2 * i) / safeCount + (Math.random() - 0.5) * 0.45;
    const distance = 28 + Math.random() * 44;
    const dx = Math.round(Math.cos(angle) * distance);
    const dy = Math.round(Math.sin(angle) * distance - 18);
    const rot = Math.round((Math.random() > 0.5 ? 1 : -1) * (120 + Math.random() * 200));
    const piece = document.createElement('span');
    const size = 5 + Math.round(Math.random() * 3);
    piece.className = 'dl-burst-piece';
    piece.style.width = `${size}px`;
    piece.style.height = `${i % 3 === 0 ? size : Math.max(4, size - 2)}px`;
    piece.style.backgroundColor = BURST_COLORS[i % BURST_COLORS.length];
    piece.style.setProperty('--bx', `${dx}px`);
    piece.style.setProperty('--by', `${dy}px`);
    piece.style.setProperty('--br', `${rot}deg`);
    layer.appendChild(piece);
  }

  if (word) {
    const pill = document.createElement('span');
    pill.className = 'dl-burst-pill';
    pill.textContent = String(word);
    layer.appendChild(pill);
  }

  document.body.appendChild(layer);
  window.setTimeout(() => {
    layer.remove();
  }, 900);
}

/**
 * Calm CSS-only living multi-blob gradient orb (zero external assets).
 */
export function Orb({ size = 48, thinking = false, label = '', className = '', style }) {
  const px = Math.max(20, Math.min(240, Number(size) || 48));
  return h(
    'span',
    {
      className: cn('dl-orb', className),
      'data-thinking': thinking ? 'true' : 'false',
      role: label ? 'img' : undefined,
      'aria-label': label || undefined,
      'aria-hidden': label ? undefined : true,
      style: { width: `${px}px`, height: `${px}px`, ...style },
    },
    h('span', { className: 'dl-orb-blob dl-orb-blob-a', 'aria-hidden': true }),
    h('span', { className: 'dl-orb-blob dl-orb-blob-b', 'aria-hidden': true }),
    h('span', { className: 'dl-orb-blob dl-orb-blob-c', 'aria-hidden': true }),
    h('span', { className: 'dl-orb-sheen', 'aria-hidden': true }),
  );
}

function useAnimatedCount(target, active, durationMs = 650) {
  const safeTarget = Number.isFinite(Number(target)) ? Number(target) : 0;
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!active) {
      setValue(0);
      return undefined;
    }
    if (prefersReducedMotion() || durationMs <= 0) {
      setValue(safeTarget);
      return undefined;
    }

    let rafId = 0;
    const start = performance.now();

    function step(now) {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - (1 - progress) ** 3;
      setValue(safeTarget * eased);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        setValue(safeTarget);
      }
    }

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [active, safeTarget, durationMs]);

  return value;
}

const POSTCARD_STARS = [
  { cx: 42, cy: 20, r: 1.4, delay: '0s' },
  { cx: 96, cy: 32, r: 1.1, delay: '-1.2s' },
  { cx: 158, cy: 16, r: 1.6, delay: '-2.1s' },
  { cx: 224, cy: 28, r: 1.2, delay: '-0.7s' },
  { cx: 298, cy: 19, r: 1.5, delay: '-3s' },
  { cx: 364, cy: 34, r: 1.1, delay: '-1.6s' },
  { cx: 410, cy: 14, r: 1.4, delay: '-2.6s' },
];

/**
 * Evening ritual modal gliding into calm night mood with a "Postcard from today"
 * summary card and animated counters.
 */
export function CloseDayModal({
  open,
  onClose,
  date,
  stats = {},
  reflection = '',
  onReflectionChange,
  onSaveReflection,
  saving = false,
  alreadyWrapped = false,
}) {
  const animTasks = useAnimatedCount(stats.tasksDone ?? 0, open, 600);
  const animHabits = useAnimatedCount(stats.habitsDone ?? 0, open, 650);
  const animFocus = useAnimatedCount(stats.focusMinutes ?? 0, open, 720);
  const animWater = useAnimatedCount(stats.waterCount ?? 0, open, 640);
  const animSpending = useAnimatedCount(stats.spendingTotal ?? 0, open, 780);

  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.getElementById('close-day-close-btn')?.focus();

    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose?.();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const tasksTotal = Number(stats.tasksTotal ?? 0);
  const habitsTotal = Number(stats.habitsTotal ?? 0);
  const waterTarget = Number(stats.waterTarget ?? 8);
  const spendingLabel = stats.spendingLabel || 'Spending';

  const tiles = [
    {
      label: 'Tasks',
      value: `${Math.round(animTasks)} / ${tasksTotal}`,
    },
    {
      label: 'Habits',
      value: `${Math.round(animHabits)} / ${habitsTotal}`,
    },
    {
      label: 'Focus',
      value: `${Math.round(animFocus)}m`,
    },
    {
      label: 'Water',
      value: `${Math.round(animWater)} / ${waterTarget}`,
    },
    {
      label: spendingLabel,
      value: formatINR(animSpending),
      spanFull: true,
    },
  ];

  function handleSubmit(event) {
    event.preventDefault();
    onSaveReflection?.(event);
  }

  return h(
    'div',
    {
      className:
        'close-day-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': 'close-day-modal-title',
      onClick: (event) => {
        if (event.target === event.currentTarget) onClose?.();
      },
    },
    h(
      'div',
      {
        className:
          'close-day-card close-day-postcard relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl',
      },
      // Night postcard SVG header strip (zero external images)
      h(
        'div',
        { className: 'relative overflow-hidden border-b border-white/10 px-5 pt-5 pb-4 sm:px-6' },
        h(
          'svg',
          {
            viewBox: '0 0 460 110',
            preserveAspectRatio: 'xMidYMid slice',
            className: 'pointer-events-none absolute inset-0 h-full w-full opacity-90',
            'aria-hidden': true,
          },
          ...POSTCARD_STARS.map((star, idx) =>
            h('circle', {
              key: idx,
              cx: star.cx,
              cy: star.cy,
              r: star.r,
              fill: '#f4f7fc',
              className: 'paper-star',
              style: { animationDelay: star.delay },
            }),
          ),
          // Crescent moon
          h('circle', { cx: 392, cy: 52, r: 19, fill: '#f6d98e', opacity: 0.92 }),
          h('circle', { cx: 400, cy: 47, r: 16, fill: '#132145' }),
          // Soft night horizon hills
          h('path', {
            d: 'M0 110 L0 86 Q95 56 190 80 T370 72 L460 88 L460 110 Z',
            fill: '#1f3364',
            opacity: 0.65,
          }),
          h('path', {
            d: 'M0 110 L0 94 Q130 76 260 92 T460 84 L460 110 Z',
            fill: '#0a1228',
            opacity: 0.85,
          }),
        ),
        h(
          'div',
          { className: 'relative z-10 flex items-start justify-between gap-3' },
          h(
            'div',
            { className: 'min-w-0' },
            h(
              'p',
              {
                className:
                  'inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-[#f6d98e]',
              },
              h(MoonStar, { className: 'h-3.5 w-3.5', 'aria-hidden': true }),
              'Evening ritual',
            ),
            h(
              'h2',
              {
                id: 'close-day-modal-title',
                className: 'mt-1 font-display text-2xl font-bold text-[#f4f7fc]',
              },
              'Postcard from today',
            ),
            h(
              'p',
              { className: 'mt-0.5 text-xs text-[#c7d2ea]' },
              date ? formatReadableDate(date) : 'Today',
            ),
          ),
          h(
            'button',
            {
              id: 'close-day-close-btn',
              type: 'button',
              onClick: onClose,
              'aria-label': 'Close postcard',
              className:
                'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-[#f4f7fc] hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2a61d] cursor-pointer',
            },
            h(X, { className: 'h-5 w-5', 'aria-hidden': true }),
          ),
        ),
      ),
      // Postcard stats grid
      h(
        'form',
        { onSubmit: handleSubmit, className: 'space-y-4 p-5 sm:p-6' },
        h(
          'div',
          { className: 'grid grid-cols-2 gap-2.5 sm:grid-cols-4' },
          ...tiles.map((tile) =>
            h(
              'div',
              {
                key: tile.label,
                className: cn(
                  'rounded-2xl border border-white/12 bg-white/6 px-3.5 py-3',
                  tile.spanFull ? 'col-span-2 sm:col-span-4 flex items-center justify-between' : '',
                ),
              },
              h(
                'p',
                {
                  className:
                    'text-[11px] font-semibold uppercase tracking-wide text-[#aebad4]',
                },
                tile.label,
              ),
              h(
                'p',
                {
                  className: cn(
                    'font-display text-xl font-bold tabular-nums text-[#f4f7fc]',
                    tile.spanFull ? 'mt-0' : 'mt-1',
                  ),
                },
                tile.value,
              ),
            ),
          ),
        ),
        // Calm reflection note
        h(
          'div',
          { className: 'space-y-1.5' },
          h(
            'div',
            { className: 'flex items-center justify-between gap-2' },
            h(
              'label',
              {
                htmlFor: 'close-day-reflection',
                className: 'text-sm font-medium text-[#e8edf7]',
              },
              'Stamp a 1-line memory',
            ),
            h(
              'span',
              { className: 'text-xs tabular-nums text-[#aebad4]' },
              `${String(reflection || '').length}/240`,
            ),
          ),
          h('input', {
            id: 'close-day-reflection',
            type: 'text',
            maxLength: 240,
            value: reflection,
            onChange: (event) => onReflectionChange?.(event.target.value),
            placeholder: 'One quiet win or moment worth keeping…',
            className:
              'min-h-11 w-full rounded-xl border border-white/18 bg-white/8 px-3.5 py-2 text-sm text-[#f4f7fc] placeholder:text-[#98a9cb] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#f2a61d]',
          }),
        ),
        h(
          'p',
          { className: 'text-xs text-[#b8c6e2]' },
          alreadyWrapped
            ? 'Today is already tucked in. Updating your line refreshes the stamp.'
            : 'Take a breath. Tomorrow starts with a clear slate.',
        ),
        h(
          'div',
          { className: 'flex flex-wrap items-center justify-end gap-2 pt-1' },
          h(
            'button',
            {
              type: 'button',
              onClick: onClose,
              className:
                'inline-flex min-h-11 items-center justify-center rounded-xl border border-white/20 bg-transparent px-4 text-sm font-semibold text-[#e8edf7] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2a61d] cursor-pointer',
            },
            'Keep open',
          ),
          h(
            'button',
            {
              type: 'submit',
              disabled: saving,
              className:
                'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#f2a61d] px-4 text-sm font-semibold text-[#14213d] hover:bg-[#df9614] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2a61d] cursor-pointer',
            },
            h(MoonStar, { className: 'h-4 w-4', 'aria-hidden': true }),
            saving ? 'Saving…' : 'Save & rest',
          ),
        ),
      ),
    ),
  );
}
