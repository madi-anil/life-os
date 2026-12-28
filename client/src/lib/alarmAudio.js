export const ALARM_SOUNDS = [
  {
    id: 'sunrise_melody',
    title: 'Morning Sunrise Song',
    desc: 'Warm uplifting original melody with soft keys & gentle bass',
    durationSec: 6.4,
  },
  {
    id: 'temple_bells',
    title: 'Sacred Temple Bells',
    desc: 'Resonant temple bell harmonics for calm mindful reminders',
    durationSec: 5.8,
  },
  {
    id: 'kalimba_morning',
    title: 'Kalimba Dawn',
    desc: 'Bright plucked thumb-piano tune that feels happy & gentle',
    durationSec: 5.2,
  },
  {
    id: 'flute_breeze',
    title: 'Bamboo Flute Breeze',
    desc: 'Airy soothing flute phrases for lunch, tea & yoga breaks',
    durationSec: 6.0,
  },
  {
    id: 'calm_ceg',
    title: 'Calm C–E–G Chime',
    desc: 'Soft glowing major triad chime',
    durationSec: 3.4,
  },
  {
    id: 'gentle_ping',
    title: 'Simple Soft Ping',
    desc: 'Minimal subtle two-note reminder chime',
    durationSec: 2.0,
  },
];

export function isValidAlarmSoundId(raw) {
  return ALARM_SOUNDS.some((s) => s.id === raw);
}

export function getAlarmSoundMeta(id) {
  return ALARM_SOUNDS.find((s) => s.id === id) || ALARM_SOUNDS[0];
}

const MELODY_NOTES = {
  sunrise_melody: [
    { freq: 130.81, start: 0.0, dur: 1.5, vol: 0.14, type: 'sine' },
    { freq: 196.0, start: 1.5, dur: 1.5, vol: 0.12, type: 'sine' },
    { freq: 220.0, start: 3.0, dur: 1.5, vol: 0.12, type: 'sine' },
    { freq: 174.61, start: 4.5, dur: 1.8, vol: 0.13, type: 'sine' },
    { freq: 392.0, start: 0.0, dur: 0.45, vol: 0.24, type: 'triangle', overtone: 2 },
    { freq: 440.0, start: 0.42, dur: 0.45, vol: 0.22, type: 'triangle', overtone: 2 },
    { freq: 493.88, start: 0.84, dur: 0.6, vol: 0.26, type: 'triangle', overtone: 2 },
    { freq: 523.25, start: 1.5, dur: 0.72, vol: 0.28, type: 'triangle', overtone: 2 },
    { freq: 440.0, start: 2.2, dur: 0.45, vol: 0.22, type: 'triangle', overtone: 2 },
    { freq: 392.0, start: 2.62, dur: 0.38, vol: 0.2, type: 'triangle', overtone: 2 },
    { freq: 523.25, start: 3.0, dur: 0.55, vol: 0.26, type: 'triangle', overtone: 2 },
    { freq: 587.33, start: 3.55, dur: 0.55, vol: 0.27, type: 'triangle', overtone: 2 },
    { freq: 659.25, start: 4.1, dur: 0.55, vol: 0.29, type: 'triangle', overtone: 2 },
    { freq: 587.33, start: 4.65, dur: 0.5, vol: 0.25, type: 'triangle', overtone: 2 },
    { freq: 523.25, start: 5.1, dur: 1.2, vol: 0.28, type: 'sine', overtone: 2 },
    { freq: 659.25, start: 5.1, dur: 1.2, vol: 0.16, type: 'sine' },
  ],
  temple_bells: [
    { freq: 288.0, start: 0.0, dur: 2.8, vol: 0.26, type: 'sine', overtone: 2.756 },
    { freq: 576.0, start: 0.0, dur: 2.0, vol: 0.1, type: 'sine' },
    { freq: 432.0, start: 1.6, dur: 2.8, vol: 0.25, type: 'sine', overtone: 2.756 },
    { freq: 324.0, start: 3.2, dur: 2.6, vol: 0.26, type: 'sine', overtone: 2.756 },
    { freq: 648.0, start: 3.2, dur: 1.8, vol: 0.09, type: 'sine' },
  ],
  kalimba_morning: [
    { freq: 523.25, start: 0.0, dur: 0.7, vol: 0.25, type: 'sine', overtone: 3 },
    { freq: 659.25, start: 0.3, dur: 0.7, vol: 0.25, type: 'sine', overtone: 3 },
    { freq: 783.99, start: 0.6, dur: 0.8, vol: 0.26, type: 'sine', overtone: 3 },
    { freq: 1046.5, start: 0.95, dur: 1.1, vol: 0.24, type: 'sine', overtone: 2 },
    { freq: 880.0, start: 1.75, dur: 0.7, vol: 0.24, type: 'sine', overtone: 3 },
    { freq: 783.99, start: 2.1, dur: 0.7, vol: 0.23, type: 'sine', overtone: 3 },
    { freq: 659.25, start: 2.45, dur: 0.8, vol: 0.24, type: 'sine', overtone: 3 },
    { freq: 587.33, start: 3.1, dur: 0.7, vol: 0.24, type: 'sine', overtone: 3 },
    { freq: 659.25, start: 3.45, dur: 0.7, vol: 0.24, type: 'sine', overtone: 3 },
    { freq: 523.25, start: 3.85, dur: 1.35, vol: 0.28, type: 'sine', overtone: 2 },
  ],
  flute_breeze: [
    { freq: 392.0, start: 0.0, dur: 1.1, vol: 0.2, type: 'sine' },
    { freq: 440.0, start: 1.0, dur: 0.9, vol: 0.21, type: 'sine' },
    { freq: 523.25, start: 1.85, dur: 1.3, vol: 0.23, type: 'sine' },
    { freq: 587.33, start: 3.05, dur: 0.9, vol: 0.22, type: 'sine' },
    { freq: 523.25, start: 3.9, dur: 0.8, vol: 0.21, type: 'sine' },
    { freq: 440.0, start: 4.65, dur: 1.35, vol: 0.2, type: 'sine' },
  ],
  calm_ceg: [
    { freq: 261.63, start: 0.0, dur: 2.4, vol: 0.22, type: 'sine' },
    { freq: 329.63, start: 0.45, dur: 2.2, vol: 0.21, type: 'sine' },
    { freq: 392.0, start: 0.9, dur: 2.3, vol: 0.22, type: 'sine' },
    { freq: 523.25, start: 1.35, dur: 2.0, vol: 0.16, type: 'sine' },
  ],
  gentle_ping: [
    { freq: 587.33, start: 0.0, dur: 0.9, vol: 0.24, type: 'sine' },
    { freq: 880.0, start: 0.35, dur: 1.4, vol: 0.18, type: 'sine' },
  ],
};

class AlarmAudioPlayer {
  constructor() {
    this.ctx = null;
    this.activeOscs = [];
    this.activeNodes = [];
    this.loopTimer = null;
    this.stopPreviewTimer = null;
    this.playing = false;
    this.mode = 'idle';
  }

  ensureContext() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  getMode() {
    return this.mode;
  }

  isPlaying() {
    return this.playing;
  }

  stop() {
    if (this.loopTimer !== null) {
      window.clearTimeout(this.loopTimer);
      this.loopTimer = null;
    }
    if (this.stopPreviewTimer !== null) {
      window.clearTimeout(this.stopPreviewTimer);
      this.stopPreviewTimer = null;
    }
    for (const osc of this.activeOscs) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // already stopped
      }
    }
    for (const node of this.activeNodes) {
      try {
        node.disconnect();
      } catch {
        // already disconnected
      }
    }
    this.activeOscs = [];
    this.activeNodes = [];
    this.playing = false;
    this.mode = 'idle';
  }

  playOnce(soundId, volume) {
    const ctx = this.ensureContext();
    const meta = getAlarmSoundMeta(soundId);
    const notes = MELODY_NOTES[meta.id] || MELODY_NOTES.sunrise_melody;
    const master = ctx.createGain();
    const safeVol = Math.max(0.05, Math.min(1, Number.isFinite(volume) ? volume : 0.7));
    master.gain.value = safeVol;
    master.connect(ctx.destination);
    this.activeNodes.push(master);

    const baseTime = ctx.currentTime + 0.03;
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = n.type || 'sine';
      osc.frequency.value = n.freq;

      const t0 = baseTime + n.start;
      const tAttack = t0 + (meta.id === 'flute_breeze' ? 0.16 : 0.04);
      const tEnd = t0 + n.dur;
      const peak = n.vol ?? 0.22;

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.exponentialRampToValueAtTime(peak, tAttack);
      env.gain.exponentialRampToValueAtTime(0.0001, tEnd);

      osc.connect(env);
      env.connect(master);
      osc.start(t0);
      osc.stop(tEnd + 0.05);
      this.activeOscs.push(osc);
      this.activeNodes.push(env);

      if (n.overtone) {
        const ot = ctx.createOscillator();
        const otEnv = ctx.createGain();
        ot.type = 'sine';
        ot.frequency.value = n.freq * n.overtone;
        otEnv.gain.setValueAtTime(0.0001, t0);
        otEnv.gain.exponentialRampToValueAtTime(peak * 0.28, t0 + 0.03);
        otEnv.gain.exponentialRampToValueAtTime(0.0001, t0 + n.dur * 0.72);
        ot.connect(otEnv);
        otEnv.connect(master);
        ot.start(t0);
        ot.stop(t0 + n.dur * 0.76);
        this.activeOscs.push(ot);
        this.activeNodes.push(otEnv);
      }
    }
    return meta.durationSec;
  }

  preview(soundId, volume = 0.7, onEnded) {
    this.stop();
    this.playing = true;
    this.mode = 'preview';
    const dur = this.playOnce(soundId, volume);
    this.stopPreviewTimer = window.setTimeout(() => {
      if (this.mode === 'preview') {
        this.stop();
        onEnded?.();
      }
    }, Math.ceil((dur + 0.25) * 1000));
  }

  startRinging(soundId, volume = 0.7, repeat = true) {
    this.stop();
    this.playing = true;
    this.mode = 'ring';
    const schedule = () => {
      if (!this.playing || this.mode !== 'ring') return;
      const dur = this.playOnce(soundId, volume);
      if (repeat) {
        this.loopTimer = window.setTimeout(schedule, Math.ceil((dur + 1.8) * 1000));
      } else {
        this.stopPreviewTimer = window.setTimeout(() => {
          if (this.mode === 'ring') this.stop();
        }, Math.ceil((dur + 0.25) * 1000));
      }
    };
    schedule();
  }
}

export const alarmAudio = new AlarmAudioPlayer();
