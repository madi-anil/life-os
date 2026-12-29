import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Cloud, CloudRain, Moon, Snowflake, Sparkles, Sun, Sunrise, Sunset } from 'lucide-react';
import { getSeason, getSkyBand } from '@life-os/shared';
import { cn } from '../../lib/utils.js';

const BAND_CLASS = {
  dawn: 'sky-dawn',
  day: 'sky-day',
  dusk: 'sky-dusk',
  night: 'sky-night',
};

const BAND_MUTED = {
  dawn: 'text-[#14213d]/85',
  day: 'text-[#14213d]/85',
  dusk: 'text-white/95',
  night: 'text-[#E8EDF7]/90',
};

const MENU_TRIGGER_CLASS = {
  dawn: 'border-[#14213d]/20 bg-white/65 text-[#14213d] hover:bg-white/85',
  day: 'border-[#14213d]/20 bg-white/65 text-[#14213d] hover:bg-white/85',
  dusk: 'border-white/25 bg-[#1b1433]/45 text-white hover:bg-[#1b1433]/65',
  night: 'border-white/20 bg-[#0e1730]/55 text-[#f4f7fc] hover:bg-[#0e1730]/75',
};

const HILL_PALETTES = {
  dawn: ['#c8d3eb', '#9fb3d9', '#778eb9', '#4f6490', '#2b3b5e'],
  day: ['#c2def7', '#95c1e8', '#6a9ed0', '#4174a8', '#22416b'],
  dusk: ['#7b5b96', '#65457f', '#4f356a', '#382552', '#211839'],
  night: ['#384c7c', '#2a3c69', '#1e2e57', '#142144', '#0b142d'],
};

const CLOUD_COLOR = {
  dawn: { clear: '#fff3ea', cloudy: '#e9d8d3', rain: '#c8c4d6', snow: '#f4f7fc' },
  day: { clear: '#ffffff', cloudy: '#e4edf7', rain: '#b7c7db', snow: '#f4f8fc' },
  dusk: { clear: '#f9d1bf', cloudy: '#c9a6be', rain: '#8d7ea3', snow: '#dfd7eb' },
  night: { clear: '#91a5ce', cloudy: '#677ba5', rain: '#4b5d83', snow: '#c4d2ec' },
};

const TREE_COLOR = {
  dawn: ['#3c5076', '#263452'],
  day: ['#2f5878', '#1b3552'],
  dusk: ['#2d2049', '#1c1532'],
  night: ['#152346', '#0c1630'],
};

const CELESTIAL_POS = {
  dawn: { x: 245, y: 120, isMoon: false, sunColor: '#ffd285', glowColor: '#ffe0aa' },
  day: { x: 640, y: 52, isMoon: false, sunColor: '#f8be39', glowColor: '#ffe99d' },
  dusk: { x: 960, y: 122, isMoon: false, sunColor: '#ff9666', glowColor: '#ffbe8a' },
  night: { x: 910, y: 66, isMoon: true, sunColor: '#eef3fc', glowColor: '#c8d7f5' },
};

const TIME_OPTIONS = [
  { id: 'auto', label: 'Auto', Icon: Sparkles },
  { id: 'dawn', label: 'Dawn', Icon: Sunrise },
  { id: 'day', label: 'Day', Icon: Sun },
  { id: 'dusk', label: 'Dusk', Icon: Sunset },
  { id: 'night', label: 'Night', Icon: Moon },
];

const WEATHER_OPTIONS = [
  { id: 'clear', label: 'Clear', Icon: Sun },
  { id: 'cloudy', label: 'Cloudy', Icon: Cloud },
  { id: 'rain', label: 'Rain', Icon: CloudRain },
  { id: 'snow', label: 'Snow', Icon: Snowflake },
];

const RAIN_LINES = [
  { x: 60, y: 10, len: 28, delay: '-0.2s', dur: '1.3s' },
  { x: 145, y: 38, len: 24, delay: '-0.8s', dur: '1.15s' },
  { x: 230, y: 18, len: 30, delay: '-0.45s', dur: '1.4s' },
  { x: 330, y: 42, len: 22, delay: '-1.0s', dur: '1.25s' },
  { x: 420, y: 12, len: 26, delay: '-0.6s', dur: '1.32s' },
  { x: 520, y: 36, len: 30, delay: '-0.1s', dur: '1.22s' },
  { x: 625, y: 16, len: 25, delay: '-0.9s', dur: '1.38s' },
  { x: 730, y: 30, len: 28, delay: '-0.35s', dur: '1.18s' },
  { x: 830, y: 14, len: 24, delay: '-0.75s', dur: '1.42s' },
  { x: 935, y: 40, len: 29, delay: '-0.5s', dur: '1.28s' },
  { x: 1030, y: 20, len: 25, delay: '-1.1s', dur: '1.35s' },
  { x: 1125, y: 34, len: 27, delay: '-0.25s', dur: '1.2s' },
];

const SNOW_DOTS = [
  { cx: 80, cy: 14, r: 3.4, delay: '-1.2s', dur: '9.5s' },
  { cx: 190, cy: 36, r: 2.8, delay: '-4.2s', dur: '11s' },
  { cx: 290, cy: 18, r: 3.8, delay: '-2.6s', dur: '10.2s' },
  { cx: 400, cy: 40, r: 2.6, delay: '-6.1s', dur: '12s' },
  { cx: 510, cy: 16, r: 3.2, delay: '-0.8s', dur: '9.8s' },
  { cx: 615, cy: 28, r: 4.0, delay: '-5.4s', dur: '10.8s' },
  { cx: 725, cy: 12, r: 3.0, delay: '-3.1s', dur: '11.4s' },
  { cx: 840, cy: 38, r: 3.6, delay: '-7.0s', dur: '9.2s' },
  { cx: 950, cy: 20, r: 2.9, delay: '-1.9s', dur: '10.6s' },
  { cx: 1055, cy: 34, r: 3.5, delay: '-4.8s', dur: '11.8s' },
  { cx: 1145, cy: 16, r: 3.0, delay: '-2.2s', dur: '9.6s' },
];

const NIGHT_STARS = [
  { cx: 110, cy: 42, r: 1.8, delay: '0s' },
  { cx: 220, cy: 28, r: 1.4, delay: '-1.5s' },
  { cx: 360, cy: 52, r: 2.0, delay: '-2.4s' },
  { cx: 495, cy: 24, r: 1.6, delay: '-0.8s' },
  { cx: 625, cy: 46, r: 1.4, delay: '-3.2s' },
  { cx: 745, cy: 30, r: 1.9, delay: '-1.1s' },
  { cx: 850, cy: 54, r: 1.3, delay: '-2.8s' },
  { cx: 1040, cy: 36, r: 1.8, delay: '-0.4s' },
  { cx: 1130, cy: 58, r: 1.5, delay: '-2.0s' },
];

const PAPER_TREES = [
  { x: 118, y: 184, scale: 0.9, back: true, delay: '0s' },
  { x: 146, y: 188, scale: 1.12, back: false, delay: '-1.4s' },
  { x: 174, y: 192, scale: 0.78, back: false, delay: '-2.7s' },
  { x: 432, y: 186, scale: 0.85, back: true, delay: '-0.9s' },
  { x: 458, y: 191, scale: 1.05, back: false, delay: '-3.1s' },
  { x: 785, y: 186, scale: 0.92, back: true, delay: '-2.0s' },
  { x: 814, y: 191, scale: 1.18, back: false, delay: '-0.5s' },
  { x: 1048, y: 184, scale: 0.98, back: true, delay: '-1.8s' },
  { x: 1076, y: 190, scale: 0.82, back: false, delay: '-3.6s' },
];

function flagPosition(progressPercent) {
  const p = Math.max(0, Math.min(100, Number(progressPercent) || 0)) / 100;
  return {
    x: 240 + (590 - 240) * p,
    y: 172 - (172 - 122) * p,
  };
}

function PaperCloudShape({ cx, cy, scale = 1, fill, opacity = 0.85, slow = false, delay = '0s' }) {
  return (
    <g
      className={cn('paper-cloud', slow && 'paper-cloud-slow')}
      style={{ animationDelay: delay }}
      opacity={opacity}
    >
      <g transform={`translate(${cx}, ${cy}) scale(${scale})`}>
        <path
          d="M-42 12 H44 C54 12 60 5 60 -3 C60 -12 52 -18 43 -18 C40 -29 30 -36 18 -36 C9 -36 1 -32 -3 -25 C-6 -27 -10 -28 -15 -28 C-26 -28 -35 -20 -36 -10 C-44 -9 -50 -3 -50 4 C-50 9 -46 12 -42 12 Z"
          fill={fill}
        />
      </g>
    </g>
  );
}

function PaperTreeShape({ x, y, scale, fill, delay }) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <g className="paper-tree" style={{ animationDelay: delay }}>
        <rect x="-2" y="-7" width="4" height="9" rx="1" fill={fill} opacity="0.9" />
        <polygon points="0,-38 -11,-17 11,-17" fill={fill} />
        <polygon points="0,-29 -13,-7 13,-7" fill={fill} />
      </g>
    </g>
  );
}

/**
 * Pure inline SVG paper-cut sky hero banner (zero external images/videos, 100% offline).
 * Features 5 breathing layered paper hills, drifting clouds, swaying trees, sun/moon arc,
 * touch-safe subtle pointer parallax, and a compact Sky Menu preview pill.
 */
export function PaperSkyHero({
  band,
  season,
  progress = 0,
  linkedDone = 0,
  linkedTotal = 0,
  showProgressLabel = true,
  className,
  children,
}) {
  const menuId = useId();
  const menuContainerRef = useRef(null);
  const canParallaxRef = useRef(false);

  const [previewBand, setPreviewBand] = useState('auto');
  const [weather, setWeather] = useState('clear');
  const [menuOpen, setMenuOpen] = useState(false);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });

  const liveBand = band || getSkyBand(new Date(), 'Asia/Kolkata');
  const activeBand = previewBand === 'auto' ? liveBand : previewBand;
  const activeSeason = season || getSeason(new Date(), 'Asia/Kolkata');
  const clampedProgress = Math.max(0, Math.min(100, Math.round(Number(progress) || 0)));

  const hillColors = HILL_PALETTES[activeBand] || HILL_PALETTES.day;
  const treeColors = TREE_COLOR[activeBand] || TREE_COLOR.day;
  const cloudFill = (CLOUD_COLOR[activeBand] || CLOUD_COLOR.day)[weather] || '#ffffff';
  const celestial = CELESTIAL_POS[activeBand] || CELESTIAL_POS.day;
  const flag = useMemo(() => flagPosition(clampedProgress), [clampedProgress]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const fineMq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      canParallaxRef.current = fineMq.matches && !motionMq.matches;
      if (!canParallaxRef.current) setParallax({ x: 0, y: 0 });
    };
    sync();
    fineMq.addEventListener?.('change', sync);
    motionMq.addEventListener?.('change', sync);
    return () => {
      fineMq.removeEventListener?.('change', sync);
      motionMq.removeEventListener?.('change', sync);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return undefined;
    function onKeyDown(event) {
      if (event.key === 'Escape') setMenuOpen(false);
    }
    function onPointerDown(event) {
      if (menuContainerRef.current && !menuContainerRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [menuOpen]);

  function handlePointerMove(event) {
    if (!canParallaxRef.current || event.pointerType === 'touch') return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = (event.clientX - rect.left) / rect.width - 0.5;
    const ny = (event.clientY - rect.top) / rect.height - 0.5;
    setParallax({
      x: Number((nx * 14).toFixed(2)),
      y: Number((ny * 8).toFixed(2)),
    });
  }

  function handlePointerLeave() {
    if (!canParallaxRef.current) return;
    setParallax({ x: 0, y: 0 });
  }

  const px = (factor) => ({
    transform: `translate3d(${(parallax.x * factor).toFixed(2)}px, ${(parallax.y * factor).toFixed(2)}px, 0)`,
    transition: parallax.x === 0 && parallax.y === 0 ? 'transform 360ms ease-out' : 'transform 120ms linear',
  });

  const overcastOpacity = weather === 'rain' ? 0.24 : weather === 'cloudy' ? 0.14 : weather === 'snow' ? 0.12 : 0;

  return (
    <section
      data-season={activeSeason}
      data-sky-band={activeBand}
      data-sky-weather={weather}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={cn(
        'relative rounded-2xl border border-[var(--border)] transition-colors duration-300',
        BAND_CLASS[activeBand] || BAND_CLASS.day,
        className,
      )}
    >
      {/* Clipped background visual stage so Sky Menu popover never clips or causes overflow */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl" aria-hidden="true">
        {overcastOpacity > 0 && (
          <div
            className="absolute inset-0 transition-opacity duration-300"
            style={{
              backgroundColor: activeBand === 'night' ? '#091124' : '#647998',
              opacity: overcastOpacity,
            }}
          />
        )}

        {/* Sun / moon arc & sky particles SVG */}
        <svg
          viewBox="0 0 1200 260"
          preserveAspectRatio="xMidYMin slice"
          className="absolute inset-x-0 top-0 h-full w-full"
        >
          {/* Subtle dusk readability scrim under text on bright-coral dusk band */}
          {activeBand === 'dusk' && (
            <rect x="0" y="0" width="1200" height="170" fill="#2d204b" opacity="0.22" />
          )}

          {/* Dotted sun/moon arc */}
          <path
            d="M 120 182 Q 600 -18 1080 182"
            fill="none"
            stroke={activeBand === 'night' || activeBand === 'dusk' ? '#ffffff' : '#14213d'}
            strokeOpacity={activeBand === 'night' ? '0.16' : '0.14'}
            strokeWidth="1.5"
            strokeDasharray="6 9"
          />

          {/* Stars at night */}
          {activeBand === 'night' &&
            NIGHT_STARS.map((star, idx) => (
              <circle
                key={idx}
                cx={star.cx}
                cy={star.cy}
                r={star.r}
                fill="#f4f7fc"
                className="paper-star"
                style={{ animationDelay: star.delay }}
              />
            ))}

          {/* Celestial body with subtle parallax */}
          <g style={px(0.35)}>
            <circle
              cx={celestial.x}
              cy={celestial.y}
              r={celestial.isMoon ? 38 : 48}
              fill={celestial.glowColor}
              opacity={weather === 'rain' ? 0.14 : activeBand === 'day' ? 0.34 : 0.28}
            />
            {celestial.isMoon ? (
              <g>
                <circle
                  cx={celestial.x}
                  cy={celestial.y}
                  r="20"
                  fill={celestial.sunColor}
                  opacity={weather === 'rain' ? 0.55 : 0.92}
                />
                <circle
                  cx={celestial.x + 8}
                  cy={celestial.y - 6}
                  r="17"
                  fill="#18254a"
                  opacity="0.96"
                />
              </g>
            ) : (
              <circle
                cx={celestial.x}
                cy={celestial.y}
                r="24"
                fill={celestial.sunColor}
                opacity={weather === 'rain' ? 0.42 : 0.92}
              />
            )}
          </g>

          {/* Drifting paper-cut clouds */}
          <g style={px(0.55)}>
            <PaperCloudShape
              cx={210}
              cy={72}
              scale={weather === 'clear' ? 0.85 : 1.08}
              fill={cloudFill}
              opacity={activeBand === 'night' ? 0.42 : 0.78}
              delay="-2s"
            />
            <PaperCloudShape
              cx={770}
              cy={58}
              scale={weather === 'clear' ? 0.75 : 1.02}
              fill={cloudFill}
              opacity={activeBand === 'night' ? 0.38 : 0.72}
              slow
              delay="-7s"
            />
            <PaperCloudShape
              cx={1010}
              cy={90}
              scale={weather === 'clear' ? 0.65 : 0.95}
              fill={cloudFill}
              opacity={activeBand === 'night' ? 0.34 : 0.68}
              delay="-12s"
            />
            {weather !== 'clear' && (
              <>
                <PaperCloudShape
                  cx={430}
                  cy={52}
                  scale={1.15}
                  fill={cloudFill}
                  opacity={activeBand === 'night' ? 0.5 : 0.82}
                  slow
                  delay="-4s"
                />
                <PaperCloudShape
                  cx={585}
                  cy={84}
                  scale={0.96}
                  fill={cloudFill}
                  opacity={activeBand === 'night' ? 0.46 : 0.76}
                  delay="-9s"
                />
                <PaperCloudShape
                  cx={95}
                  cy={96}
                  scale={0.9}
                  fill={cloudFill}
                  opacity={activeBand === 'night' ? 0.42 : 0.72}
                  slow
                  delay="-14s"
                />
              </>
            )}
          </g>

          {/* Rain / Snow overlays */}
          {weather === 'rain' &&
            RAIN_LINES.map((drop, idx) => (
              <line
                key={idx}
                x1={drop.x}
                y1={drop.y}
                x2={drop.x}
                y2={drop.y + drop.len}
                stroke={activeBand === 'night' || activeBand === 'dusk' ? '#dbe7ff' : '#2c466f'}
                strokeWidth="2"
                strokeLinecap="round"
                className="paper-rain"
                style={{ animationDelay: drop.delay, animationDuration: drop.dur }}
              />
            ))}

          {weather === 'snow' &&
            SNOW_DOTS.map((flake, idx) => (
              <circle
                key={idx}
                cx={flake.cx}
                cy={flake.cy}
                r={flake.r}
                fill="#ffffff"
                className="paper-snow"
                style={{ animationDelay: flake.delay, animationDuration: flake.dur }}
              />
            ))}
        </svg>

        {/* Bottom 5-layer breathing paper hills + swaying trees + mountain flag */}
        <svg
          viewBox="0 0 1200 220"
          preserveAspectRatio="xMidYMax slice"
          className="absolute inset-x-0 bottom-0 h-28 w-full sm:h-44"
        >
          {/* Layer 1: farthest paper hill */}
          <g style={px(0.2)}>
            <path
              className="paper-hill"
              style={{ animationDuration: '14s', animationDelay: '-1s' }}
              d="M-30 220 L-30 132 Q140 62 320 118 T710 92 T1060 114 L1230 88 L1230 220 Z"
              fill={hillColors[0]}
              opacity="0.72"
            />
          </g>

          {/* Layer 2 */}
          <g style={px(0.35)}>
            <path
              className="paper-hill"
              style={{ animationDuration: '12.5s', animationDelay: '-3.5s' }}
              d="M-30 220 L-30 148 Q190 96 410 136 T840 108 T1230 138 L1230 220 Z"
              fill={hillColors[1]}
              opacity="0.82"
            />
          </g>

          {/* Layer 3 */}
          <g style={px(0.55)}>
            <path
              className="paper-hill"
              style={{ animationDuration: '11s', animationDelay: '-5.2s' }}
              d="M-30 220 L-30 156 Q160 120 350 154 T760 126 T1230 150 L1230 220 Z"
              fill={hillColors[2]}
              opacity="0.9"
            />
          </g>

          {/* Layer 4 */}
          <g style={px(0.75)}>
            <path
              className="paper-hill"
              style={{ animationDuration: '9.8s', animationDelay: '-2.2s' }}
              d="M-30 220 L-30 172 Q220 132 480 166 T940 142 L1230 168 L1230 220 Z"
              fill={hillColors[3]}
            />
            {/* Climbing trail + flag marker on layer 4 ridge */}
            <path
              d="M240 172 L590 122"
              stroke="#F7F9FC"
              strokeWidth="2"
              strokeDasharray="5 7"
              opacity="0.34"
            />
            <g transform={`translate(${flag.x}, ${flag.y})`}>
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="-30"
                stroke="#F7F9FC"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <path d="M0 -30 L26 -21 L0 -12 Z" fill="#F2A61D" />
              <circle cx="0" cy="0" r="4" fill="#F2A61D" />
            </g>
          </g>

          {/* Swaying paper-cut trees along foreground ridges */}
          <g style={px(0.95)}>
            {PAPER_TREES.map((tree, idx) => (
              <PaperTreeShape
                key={idx}
                x={tree.x}
                y={tree.y}
                scale={tree.scale}
                fill={tree.back ? treeColors[0] : treeColors[1]}
                delay={tree.delay}
              />
            ))}
          </g>

          {/* Layer 5: closest grounding paper hill */}
          <g style={px(1.1)}>
            <path
              className="paper-hill"
              style={{ animationDuration: '10.6s', animationDelay: '-4.4s' }}
              d="M-30 220 L-30 190 Q175 162 390 190 T860 178 T1230 192 L1230 220 Z"
              fill={hillColors[4]}
            />
          </g>
        </svg>
      </div>

      {/* Foreground interactive hero content */}
      <div className="relative z-10 px-4 py-5 pb-20 sm:px-7 sm:py-7 sm:pb-28">
        {/* Compact Sky Menu control row — avoids overlapping heading/quote on 390px */}
        <div ref={menuContainerRef} className="relative mb-3 flex items-center justify-end">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-controls={menuId}
            className={cn(
              'inline-flex min-h-11 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold backdrop-blur-md transition-colors cursor-pointer',
              MENU_TRIGGER_CLASS[activeBand] || MENU_TRIGGER_CLASS.day,
            )}
          >
            {weather === 'rain' ? (
              <CloudRain className="h-4 w-4" aria-hidden="true" />
            ) : weather === 'snow' ? (
              <Snowflake className="h-4 w-4" aria-hidden="true" />
            ) : weather === 'cloudy' ? (
              <Cloud className="h-4 w-4" aria-hidden="true" />
            ) : activeBand === 'night' ? (
              <Moon className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Sun className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Sky Menu</span>
          </button>

          {menuOpen && (
            <div
              id={menuId}
              role="group"
              aria-label="Sky preview controls"
              className="absolute right-0 top-[calc(100%+0.5rem)] z-30 w-[min(calc(100vw-2.5rem),19rem)] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 text-[var(--text)] shadow-xl backdrop-blur-md"
            >
              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Time of day
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {TIME_OPTIONS.map(({ id, label, Icon }) => {
                    const active = previewBand === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setPreviewBand(id)}
                        aria-pressed={active}
                        className={cn(
                          'inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors cursor-pointer',
                          active
                            ? 'border-[#f2a61d] bg-[#f2a61d]/20 text-[var(--text)]'
                            : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)] hover:text-[var(--text)]',
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-3 border-t border-[var(--border)] pt-3">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Weather
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {WEATHER_OPTIONS.map(({ id, label, Icon }) => {
                    const active = weather === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setWeather(id)}
                        aria-pressed={active}
                        className={cn(
                          'inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors cursor-pointer',
                          active
                            ? 'border-[#2f9e74] bg-[#2f9e74]/20 text-[var(--text)]'
                            : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)] hover:text-[var(--text)]',
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {children}

        {showProgressLabel && (
          <p className={cn('mt-4 text-sm font-medium', BAND_MUTED[activeBand])}>
            {linkedTotal > 0
              ? `Mountain climb: ${linkedDone} of ${linkedTotal} goal tasks done (${clampedProgress}%)`
              : 'Mountain climb: 0% — link a goal from your Ick List to start climbing'}
          </p>
        )}
      </div>
    </section>
  );
}
