import { memo } from 'react';

function FishSvg({ className = '', flip = false }) {
  return (
    <svg
      viewBox="0 0 40 20"
      className={className}
      style={flip ? { transform: 'scaleX(-1)' } : undefined}
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M9 10L1.5 4.5C2.5 8 2.5 12 1.5 15.5L9 10Z" opacity="0.85" />
      <path d="M8 10C12 4.5 23 3.5 34.5 10C23 16.5 12 15.5 8 10Z" />
      <path d="M18 5.2L22 2L24.5 5.4Z" opacity="0.75" />
      <circle cx="28" cy="9" r="1.4" fill="white" fillOpacity="0.9" />
    </svg>
  );
}

function DiverSvg({ className = '' }) {
  return (
    <svg viewBox="0 0 64 28" className={className} fill="currentColor" aria-hidden="true">
      {/* Swim fins */}
      <path d="M2 12L12 14.5L9.5 17.5L1.5 16Z" opacity="0.82" />
      <path d="M4 18.5L13 17.5L11.5 20.5L3 22Z" opacity="0.7" />
      {/* Streamlined torso & legs */}
      <path d="M11 15.5C18 13.5 28 12.2 38 12.8C41 13 43 15 41 16.8C32 17.8 21 18.2 11.5 17.5Z" />
      {/* Small dive tank on back */}
      <rect x="24" y="8.8" width="11" height="3.4" rx="1.7" opacity="0.75" />
      {/* Head & outstretched diving arms */}
      <circle cx="46.5" cy="13.5" r="3.4" />
      <path d="M39 14.5L58 11.2C59.2 11 59.6 12.6 58.4 13.1L41 16.8Z" opacity="0.9" />
      {/* Mask glint */}
      <rect x="47.5" y="12" width="2.4" height="1.5" rx="0.6" fill="white" fillOpacity="0.85" />
      {/* Trailing dive bubbles */}
      <circle cx="41" cy="7.5" r="1.4" fill="white" fillOpacity="0.65" />
      <circle cx="36.5" cy="4.5" r="1" fill="white" fillOpacity="0.5" />
    </svg>
  );
}

export const WaterTankBackground = memo(function WaterTankBackground({
  glasses = 0,
  goal = 8,
  splashTick = 0,
}) {
  const safeGoal = Math.max(1, Number(goal) || 8);
  const safeGlasses = Math.max(0, Number(glasses) || 0);
  const ratio = Math.max(0, Math.min(1, safeGlasses / safeGoal));
  const fillPct = safeGlasses === 0 ? 0 : Math.round(16 + ratio * 84);

  const showBubbles = safeGlasses >= 1;
  const showFishOne = safeGlasses >= 3;
  const showFishTwo = safeGlasses >= 4;
  const showDiver = safeGlasses >= 5;
  const showSchoolAndShimmer = safeGlasses >= 7 || safeGlasses >= safeGoal;

  const waterGradient =
    ratio < 0.45
      ? 'linear-gradient(180deg, rgba(56, 189, 248, 0.22) 0%, rgba(14, 165, 233, 0.34) 100%)'
      : ratio < 0.85
        ? 'linear-gradient(180deg, rgba(56, 189, 248, 0.28) 0%, rgba(2, 132, 199, 0.44) 100%)'
        : 'linear-gradient(180deg, rgba(34, 211, 238, 0.32) 0%, rgba(3, 105, 161, 0.50) 100%)';

  return (
    <div
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-[inherit]"
      aria-hidden="true"
    >
      {/* Subtle shoreline shimmer when empty */}
      {safeGlasses === 0 && (
        <div
          className="absolute inset-x-0 bottom-0 h-6 opacity-55"
          style={{
            background: 'linear-gradient(180deg, transparent 0%, rgba(56, 189, 248, 0.16) 100%)',
          }}
        />
      )}

      {/* Rising water volume */}
      <div
        className="absolute inset-x-0 bottom-0 transition-[height] duration-[650ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{ height: `${fillPct}%` }}
      >
        {safeGlasses > 0 && (
          <>
            {/* Back animated SVG wave */}
            <div className="absolute inset-x-0 -top-4 h-6 overflow-hidden">
              <svg
                viewBox="0 0 1200 40"
                preserveAspectRatio="none"
                className="water-wave-back h-full w-[200%] text-sky-400/35"
                fill="currentColor"
              >
                <path d="M0 24 Q 150 38 300 24 T 600 24 Q 750 38 900 24 T 1200 24 L 1200 40 L 0 40 Z" />
              </svg>
            </div>

            {/* Front animated SVG wave */}
            <div className="absolute inset-x-0 -top-3.5 h-6 overflow-hidden">
              <svg
                viewBox="0 0 1200 40"
                preserveAspectRatio="none"
                className="water-wave-front h-full w-[200%] text-cyan-400/45"
                fill="currentColor"
              >
                <path d="M0 20 Q 150 4 300 20 T 600 20 Q 750 4 900 20 T 1200 20 L 1200 40 L 0 40 Z" />
              </svg>
            </div>

            {/* Tap splash ripple & droplet burst (restarts cleanly on every +1 tap) */}
            {splashTick > 0 && (
              <div
                key={splashTick}
                className="water-splash-ripple absolute inset-x-4 -top-2 h-5 rounded-full border-2 border-cyan-300/75"
              />
            )}

            {/* Main translucent water body */}
            <div
              className="relative h-full w-full overflow-hidden"
              style={{ background: waterGradient }}
            >
              {/* Sunlit caustic shimmer near goal */}
              {showSchoolAndShimmer && (
                <div
                  className="water-caustic-shimmer absolute inset-x-0 top-0 h-14"
                  style={{
                    background:
                      'radial-gradient(ellipse at 30% 0%, rgba(255, 255, 255, 0.34), transparent 62%), radial-gradient(ellipse at 75% 0%, rgba(165, 243, 252, 0.30), transparent 58%)',
                  }}
                />
              )}

              {/* Rising translucent bubbles (glasses >= 1) */}
              {showBubbles && (
                <div className="absolute inset-0">
                  <span
                    className="water-bubble absolute bottom-2 left-[18%] h-2 w-2 rounded-full bg-white/50"
                    style={{ animationDuration: '4.4s', animationDelay: '0s' }}
                  />
                  <span
                    className="water-bubble absolute bottom-1 left-[48%] h-1.5 w-1.5 rounded-full bg-white/45"
                    style={{ animationDuration: '3.8s', animationDelay: '1.1s' }}
                  />
                  <span
                    className="water-bubble absolute bottom-3 left-[76%] h-2.5 w-2.5 rounded-full bg-white/40"
                    style={{ animationDuration: '5.1s', animationDelay: '0.6s' }}
                  />
                  {safeGlasses >= 5 && (
                    <span
                      className="water-bubble absolute bottom-2 left-[33%] h-1.5 w-1.5 rounded-full bg-cyan-100/55"
                      style={{ animationDuration: '3.4s', animationDelay: '1.9s' }}
                    />
                  )}
                </div>
              )}

              {/* Fish 1 — glides left-to-right (glasses >= 3) */}
              {showFishOne && (
                <div
                  className="water-fish-ltr absolute inset-x-0 bottom-[26%]"
                  style={{ animationDuration: '11s' }}
                >
                  <FishSvg className="h-3.5 w-7 text-sky-700/45 dark:text-cyan-200/60" />
                </div>
              )}

              {/* Fish 2 — glides right-to-left (glasses >= 4) */}
              {showFishTwo && (
                <div
                  className="water-fish-rtl absolute inset-x-0 bottom-[52%] flex justify-end"
                  style={{ animationDuration: '14s', animationDelay: '-4s' }}
                >
                  <FishSvg flip className="h-3 w-6 text-teal-700/45 dark:text-sky-200/55" />
                </div>
              )}

              {/* Swimming diver — glides through mid-water (glasses >= 5) */}
              {showDiver && (
                <div
                  className="water-diver-glide absolute inset-x-0 bottom-[36%]"
                  style={{ animationDuration: '16s', animationDelay: '-2s' }}
                >
                  <DiverSvg className="h-6 w-12 text-blue-900/45 dark:text-cyan-100/65" />
                </div>
              )}

              {/* Fish 3 — extra school companion near goal (glasses >= 7 or goal met) */}
              {showSchoolAndShimmer && (
                <div
                  className="water-fish-ltr absolute inset-x-0 bottom-[66%]"
                  style={{ animationDuration: '9.5s', animationDelay: '-6s' }}
                >
                  <FishSvg className="h-2.5 w-5 text-cyan-800/45 dark:text-teal-100/65" />
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
});

export default WaterTankBackground;
