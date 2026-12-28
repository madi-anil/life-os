import { useEffect, useState } from 'react';
import { getSeason, getSkyBand } from '@life-os/shared';
import { SEASONAL_EFFECTS_EVENT, cn, getSeasonalEffectsEnabled } from '../lib/utils.js';

const BAND_CLASS = {
  dawn: 'sky-dawn',
  day: 'sky-day',
  dusk: 'sky-dusk',
  night: 'sky-night',
};

const BAND_MUTED = {
  dawn: 'text-[var(--text)]/85',
  day: 'text-[var(--text)]/85',
  dusk: 'text-white/95',
  night: 'text-[#E8EDF7]/90',
};

const BAND_MTN_BACK = {
  dawn: '#2B3A5E',
  day: '#2D4875',
  dusk: '#2E234E',
  night: '#0A132B',
};

const BAND_MTN_FRONT = {
  dawn: 'var(--text)',
  day: 'var(--text)',
  dusk: '#1E1A36',
  night: '#1B2A52',
};

// Static lightweight particle definitions (no JS animation loop, low DOM count for phones).
const SNOW_FLAKES = [
  { left: '6%', top: '12%', size: 5, dur: '9s', delay: '-2s', opacity: 0.85 },
  { left: '14%', top: '34%', size: 4, dur: '11s', delay: '-6s', opacity: 0.72 },
  { left: '22%', top: '8%', size: 6, dur: '10s', delay: '-4s', opacity: 0.8 },
  { left: '31%', top: '24%', size: 4, dur: '12s', delay: '-9s', opacity: 0.65 },
  { left: '42%', top: '14%', size: 5, dur: '9.5s', delay: '-1s', opacity: 0.76 },
  { left: '51%', top: '32%', size: 3, dur: '13s', delay: '-7s', opacity: 0.7 },
  { left: '59%', top: '10%', size: 5, dur: '10.5s', delay: '-3s', opacity: 0.82 },
  { left: '67%', top: '28%', size: 6, dur: '11.5s', delay: '-5s', opacity: 0.86 },
  { left: '74%', top: '16%', size: 4, dur: '9.2s', delay: '-8s', opacity: 0.75 },
  { left: '81%', top: '38%', size: 5, dur: '12.2s', delay: '-2.5s', opacity: 0.8 },
  { left: '88%', top: '12%', size: 6, dur: '10.8s', delay: '-6.5s', opacity: 0.88 },
  { left: '94%', top: '30%', size: 4, dur: '9.8s', delay: '-4.2s', opacity: 0.78 },
  { left: '47%', top: '6%', size: 4, dur: '11.2s', delay: '-5.4s', opacity: 0.7 },
  { left: '78%', top: '4%', size: 5, dur: '10.2s', delay: '-1.8s', opacity: 0.82 },
];

const RAIN_DROPS = [
  { left: '5%', top: '10%', dur: '1.35s', delay: '-0.2s', len: 18 },
  { left: '11%', top: '28%', dur: '1.2s', delay: '-0.7s', len: 16 },
  { left: '17%', top: '6%', dur: '1.45s', delay: '-0.4s', len: 20 },
  { left: '24%', top: '22%', dur: '1.25s', delay: '-1.0s', len: 16 },
  { left: '30%', top: '14%', dur: '1.4s', delay: '-0.5s', len: 18 },
  { left: '37%', top: '30%', dur: '1.15s', delay: '-0.9s', len: 17 },
  { left: '44%', top: '8%', dur: '1.3s', delay: '-0.3s', len: 20 },
  { left: '50%', top: '24%', dur: '1.5s', delay: '-0.8s', len: 16 },
  { left: '56%', top: '12%', dur: '1.22s', delay: '-0.1s', len: 19 },
  { left: '62%', top: '32%', dur: '1.38s', delay: '-0.6s', len: 17 },
  { left: '68%', top: '10%', dur: '1.18s', delay: '-1.1s', len: 20 },
  { left: '74%', top: '26%', dur: '1.42s', delay: '-0.35s', len: 18 },
  { left: '80%', top: '14%', dur: '1.28s', delay: '-0.75s', len: 21 },
  { left: '86%', top: '30%', dur: '1.34s', delay: '-0.55s', len: 16 },
  { left: '92%', top: '8%', dur: '1.2s', delay: '-0.95s', len: 19 },
  { left: '96%', top: '24%', dur: '1.36s', delay: '-0.25s', len: 17 },
];

const AUTUMN_LEAVES = [
  { left: '8%', top: '20%', color: '#D9772B', dur: '10s', delay: '-2s', size: 14 },
  { left: '19%', top: '8%', color: '#C8553D', dur: '11.5s', delay: '-6s', size: 12 },
  { left: '34%', top: '28%', color: '#E89B1E', dur: '12.5s', delay: '-4s', size: 13 },
  { left: '48%', top: '10%', color: '#B84A39', dur: '10.8s', delay: '-8s', size: 15 },
  { left: '61%', top: '24%', color: '#D9772B', dur: '9.8s', delay: '-1.5s', size: 14 },
  { left: '71%', top: '10%', color: '#F2A61D', dur: '12s', delay: '-5.2s', size: 16 },
  { left: '80%', top: '32%', color: '#C8553D', dur: '10.4s', delay: '-7.1s', size: 13 },
  { left: '89%', top: '14%', color: '#E89B1E', dur: '11.2s', delay: '-3.4s', size: 15 },
  { left: '94%', top: '38%', color: '#B84A39', dur: '9.6s', delay: '-6.2s', size: 12 },
];

// Ridge points from base (290, 186) to summit (570, 50) for the climbing flag.
function flagPosition(progressPercent) {
  const p = Math.max(0, Math.min(100, Number(progressPercent) || 0)) / 100;
  const x = 290 + (570 - 290) * p;
  const y = 186 - (186 - 50) * p;
  return { x, y };
}

function useSeasonalEffectsEnabled() {
  const [enabled, setEnabled] = useState(getSeasonalEffectsEnabled);

  useEffect(() => {
    const sync = () => setEnabled(getSeasonalEffectsEnabled());
    window.addEventListener(SEASONAL_EFFECTS_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(SEASONAL_EFFECTS_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return enabled;
}

function SeasonalOverlay({ season, band }) {
  const darkSky = band === 'night' || band === 'dusk';

  if (season === 'winter') {
    return (
      <div
        data-testid="season-effect-winter"
        className="pointer-events-none absolute inset-0 z-[1] overflow-hidden"
        aria-hidden="true"
      >
        {SNOW_FLAKES.map((flake, i) => (
          <span
            key={i}
            className="season-snow absolute rounded-full bg-white"
            style={{
              left: flake.left,
              top: flake.top,
              width: `${flake.size}px`,
              height: `${flake.size}px`,
              opacity: darkSky ? flake.opacity : flake.opacity * 0.9,
              animationDuration: flake.dur,
              animationDelay: flake.delay,
              boxShadow: darkSky ? 'none' : '0 0 2px rgba(20, 33, 61, 0.16)',
            }}
          />
        ))}
      </div>
    );
  }

  if (season === 'summer') {
    return (
      <div
        data-testid="season-effect-summer"
        className="pointer-events-none absolute inset-0 z-[1] overflow-hidden"
        aria-hidden="true"
      >
        {/* Warm sun halo around the upper-right sky */}
        <div
          className="season-sun-glow absolute -right-16 -top-20 h-72 w-72 rounded-full sm:h-96 sm:w-96"
          style={{
            background: darkSky
              ? 'radial-gradient(circle, rgba(242,166,29,0.34) 0%, rgba(242,166,29,0.12) 45%, transparent 72%)'
              : 'radial-gradient(circle, rgba(255,233,168,0.68) 0%, rgba(242,166,29,0.28) 42%, transparent 72%)',
          }}
        />
        <span
          className="absolute right-[14%] top-[-30%] h-[160%] w-16 rotate-[28deg]"
          style={{
            background: darkSky ? 'rgba(242,166,29,0.08)' : 'rgba(255,244,204,0.26)',
          }}
        />
        <span
          className="absolute right-[26%] top-[-30%] h-[160%] w-10 rotate-[28deg]"
          style={{
            background: darkSky ? 'rgba(242,166,29,0.06)' : 'rgba(255,244,204,0.18)',
          }}
        />
      </div>
    );
  }

  if (season === 'monsoon') {
    return (
      <div
        data-testid="season-effect-monsoon"
        className="pointer-events-none absolute inset-0 z-[1] overflow-hidden"
        aria-hidden="true"
      >
        {RAIN_DROPS.map((drop, i) => (
          <span
            key={i}
            className="season-rain absolute rounded-full"
            style={{
              left: drop.left,
              top: drop.top,
              width: '1.5px',
              height: `${drop.len}px`,
              backgroundColor: darkSky ? 'rgba(232, 237, 247, 0.52)' : 'rgba(20, 33, 61, 0.34)',
              animationDuration: drop.dur,
              animationDelay: drop.delay,
            }}
          />
        ))}
      </div>
    );
  }

  // Autumn leaves
  return (
    <div
      data-testid="season-effect-autumn"
      className="pointer-events-none absolute inset-0 z-[1] overflow-hidden"
      aria-hidden="true"
    >
      {AUTUMN_LEAVES.map((leaf, i) => (
        <svg
          key={i}
          viewBox="0 0 24 24"
          className="season-leaf absolute"
          style={{
            left: leaf.left,
            top: leaf.top,
            width: `${leaf.size}px`,
            height: `${leaf.size}px`,
            opacity: darkSky ? 0.85 : 0.78,
            animationDuration: leaf.dur,
            animationDelay: leaf.delay,
          }}
        >
          <path d="M12 2 C17 5, 20 11, 12 22 C4 11, 7 5, 12 2 Z" fill={leaf.color} />
          <line
            x1="12"
            y1="6"
            x2="12"
            y2="19"
            stroke="var(--text)"
            strokeOpacity="0.25"
            strokeWidth="1"
          />
        </svg>
      ))}
    </div>
  );
}

/**
 * The single bold visual element: time-of-day sky + seasonal accents + mountain + climbing flag.
 */
export function Sky({
  band,
  season,
  progress = 0,
  linkedDone = 0,
  linkedTotal = 0,
  showProgressLabel = true,
  className,
  children,
}) {
  const activeBand = band || getSkyBand(new Date(), 'Asia/Kolkata');
  const activeSeason = season || getSeason(new Date(), 'Asia/Kolkata');
  const seasonalEnabled = useSeasonalEffectsEnabled();
  const clamped = Math.max(0, Math.min(100, Math.round(Number(progress) || 0)));
  const flag = flagPosition(clamped);

  return (
    <section
      data-season={activeSeason}
      className={cn(
        'relative overflow-hidden rounded-2xl border border-[var(--border)]',
        BAND_CLASS[activeBand] || BAND_CLASS.day,
        className,
      )}
    >
      {seasonalEnabled && <SeasonalOverlay season={activeSeason} band={activeBand} />}

      <div className="relative z-10 py-6 pl-[max(1.5rem,env(safe-area-inset-left))] pr-[max(1.5rem,env(safe-area-inset-right))] sm:py-8 sm:pl-[max(2rem,env(safe-area-inset-left))] sm:pr-[max(2rem,env(safe-area-inset-right))]">
        {children}
        {showProgressLabel && (
          <p className={cn('mt-4 text-sm font-medium', BAND_MUTED[activeBand])}>
            {linkedTotal > 0
              ? `Mountain climb: ${linkedDone} of ${linkedTotal} goal tasks done (${clamped}%)`
              : 'Mountain climb: 0% — link a goal from your Ick List to start climbing'}
          </p>
        )}
      </div>

      {/* Crisp flat SVG mountain silhouette with climbing marigold flag */}
      <div className="relative z-[2] -mt-2 w-full h-24 sm:h-48" aria-hidden="true">
        <svg viewBox="0 0 1200 210" preserveAspectRatio="xMidYMax meet" className="h-full w-full">
          {/* Subtle sun / moon disc */}
          <circle
            cx={activeBand === 'night' ? 920 : 880}
            cy={activeBand === 'dusk' ? 76 : 48}
            r={activeBand === 'night' ? 20 : 26}
            fill={activeBand === 'night' ? '#E8EDF7' : '#F2A61D'}
            opacity={activeBand === 'day' ? 0.92 : 0.88}
          />
          {/* Wide distant foothills so wide screens never show hard side edges */}
          <path
            d="M0 210 L180 148 L360 185 L570 112 L790 165 L1030 124 L1200 170 L1200 210 Z"
            fill={BAND_MTN_BACK[activeBand]}
            opacity="0.28"
          />
          {/* Back peak */}
          <path d="M520 210 L760 88 L1010 210 Z" fill={BAND_MTN_BACK[activeBand]} opacity="0.6" />
          {/* Main peak */}
          <path d="M170 210 L290 186 L570 50 L820 210 Z" fill={BAND_MTN_FRONT[activeBand]} />
          {/* Snow cap highlight */}
          <path d="M570 50 L620 98 L570 84 L518 100 Z" fill="#F7F9FC" opacity="0.88" />
          {/* Route trail */}
          <path
            d="M290 186 L570 50"
            stroke="#F7F9FC"
            strokeWidth="2.5"
            strokeDasharray="6 7"
            opacity="0.48"
          />
          {/* Monsoon water ripples along the horizon base */}
          {seasonalEnabled && activeSeason === 'monsoon' && (
            <g>
              <ellipse
                cx="140"
                cy="196"
                rx="38"
                ry="6"
                fill="none"
                stroke="#F7F9FC"
                strokeWidth="2"
                className="season-ripple"
                style={{ animationDuration: '2.8s', animationDelay: '-0.3s' }}
              />
              <ellipse
                cx="910"
                cy="198"
                rx="46"
                ry="7"
                fill="none"
                stroke="#F7F9FC"
                strokeWidth="2"
                className="season-ripple"
                style={{ animationDuration: '3.2s', animationDelay: '-1.4s' }}
              />
              <ellipse
                cx="1090"
                cy="194"
                rx="34"
                ry="5"
                fill="none"
                stroke="#F7F9FC"
                strokeWidth="1.8"
                className="season-ripple"
                style={{ animationDuration: '2.5s', animationDelay: '-0.9s' }}
              />
            </g>
          )}
          {/* Climbing flag */}
          <g transform={`translate(${flag.x}, ${flag.y})`}>
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="-36"
              stroke="#F7F9FC"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <path d="M0 -36 L32 -26 L0 -14 Z" fill="#F2A61D" />
            <circle cx="0" cy="0" r="5" fill="#F2A61D" />
          </g>
        </svg>
      </div>
    </section>
  );
}
