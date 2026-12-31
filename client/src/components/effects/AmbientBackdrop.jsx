import { useEffect, useState } from 'react';
import { getCurrentMood, subscribeMood } from '../../lib/moodSignal.js';

function resolveMoodBucket(mood) {
  const value = String(mood || '').toLowerCase();
  if (value === 'peak_great' || value.includes('peak') || value.includes('ecstatic')) {
    return 'peak_great';
  }
  if (value.includes('great') || value.includes('good') || value.includes('happy')) {
    return 'good';
  }
  if (value.includes('calm') || value.includes('okay') || value.includes('steady')) {
    return 'calm';
  }
  if (value.includes('tired') || value.includes('meh') || value.includes('low')) {
    return 'low';
  }
  if (value.includes('rough') || value.includes('stress') || value.includes('hard')) {
    return 'rough';
  }
  return 'neutral';
}

export function AmbientBackdrop() {
  const [paused, setPaused] = useState(() =>
    typeof document !== 'undefined' ? Boolean(document.hidden) : false,
  );
  const [layerState, setLayerState] = useState(() => {
    const initial = resolveMoodBucket(getCurrentMood());
    return { active: 0, palettes: [initial, initial] };
  });

  useEffect(() => {
    const unsubscribe = subscribeMood((nextMood) => {
      const nextBucket = resolveMoodBucket(nextMood);
      setLayerState((prev) => {
        if (prev.palettes[prev.active] === nextBucket) return prev;
        const nextActive = prev.active === 0 ? 1 : 0;
        const nextPalettes = [...prev.palettes];
        nextPalettes[nextActive] = nextBucket;
        return { active: nextActive, palettes: nextPalettes };
      });
    });

    const handleVisibility = () => setPaused(Boolean(document.hidden));
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      data-paused={paused ? 'true' : 'false'}
      className="ambient-backdrop pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      <div
        className="ambient-layer"
        data-mood-palette={layerState.palettes[0]}
        style={{ opacity: layerState.active === 0 ? 1 : 0 }}
      />
      <div
        className="ambient-layer"
        data-mood-palette={layerState.palettes[1]}
        style={{ opacity: layerState.active === 1 ? 1 : 0 }}
      />
    </div>
  );
}
