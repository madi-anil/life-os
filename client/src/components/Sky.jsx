import { getSkyBand } from '@life-os/shared';
import { cn } from '../lib/utils.js';

const BAND_CLASS = {
  dawn: 'sky-dawn',
  day: 'sky-day',
  dusk: 'sky-dusk',
  night: 'sky-night',
};

const BAND_MUTED = {
  dawn: 'text-[#14213D]/85',
  day: 'text-[#14213D]/85',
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
  dawn: '#14213D',
  day: '#14213D',
  dusk: '#1E1A36',
  night: '#1B2A52',
};

// Ridge points from base (290, 186) to summit (570, 50) for the climbing flag.
function flagPosition(progressPercent) {
  const p = Math.max(0, Math.min(100, Number(progressPercent) || 0)) / 100;
  const x = 290 + (570 - 290) * p;
  const y = 186 - (186 - 50) * p;
  return { x, y };
}

/**
 * The single bold visual element: time-of-day sky + mountain + climbing flag.
 */
export function Sky({
  band,
  progress = 0,
  linkedDone = 0,
  linkedTotal = 0,
  showProgressLabel = true,
  className,
  children,
}) {
  const activeBand = band || getSkyBand(new Date(), 'Asia/Kolkata');
  const clamped = Math.max(0, Math.min(100, Math.round(Number(progress) || 0)));
  const flag = flagPosition(clamped);

  return (
    <section
      className={cn(
        'relative overflow-hidden rounded-2xl border border-[var(--border)]',
        BAND_CLASS[activeBand] || BAND_CLASS.day,
        className,
      )}
    >
      <div className="relative z-10 p-6 sm:p-8">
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
      <div className="relative -mt-2 w-full h-24 sm:h-48" aria-hidden="true">
        <svg
          viewBox="0 0 1200 210"
          preserveAspectRatio="xMidYMax meet"
          className="h-full w-full"
        >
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
          <path
            d="M520 210 L760 88 L1010 210 Z"
            fill={BAND_MTN_BACK[activeBand]}
            opacity="0.6"
          />
          {/* Main peak */}
          <path
            d="M170 210 L290 186 L570 50 L820 210 Z"
            fill={BAND_MTN_FRONT[activeBand]}
          />
          {/* Snow cap highlight */}
          <path
            d="M570 50 L620 98 L570 84 L518 100 Z"
            fill="#F7F9FC"
            opacity="0.88"
          />
          {/* Route trail */}
          <path
            d="M290 186 L570 50"
            stroke="#F7F9FC"
            strokeWidth="2.5"
            strokeDasharray="6 7"
            opacity="0.48"
          />
          {/* Climbing flag */}
          <g transform={`translate(${flag.x}, ${flag.y})`}>
            <line x1="0" y1="0" x2="0" y2="-36" stroke="#F7F9FC" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M0 -36 L32 -26 L0 -14 Z" fill="#F2A61D" />
            <circle cx="0" cy="0" r="5" fill="#F2A61D" />
          </g>
        </svg>
      </div>
    </section>
  );
}
