let audioCtx = null;

export function playPlannerChime(enabled, kind = 'tap') {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioContextImpl = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextImpl) return;
    if (!audioCtx) audioCtx = new AudioContextImpl();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(kind === 'done' ? 660 : 520, now);
    if (kind === 'done') {
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.09);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  } catch {
    // Ignore audio errors on restricted devices.
  }
}
