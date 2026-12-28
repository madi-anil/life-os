export const SOUNDSCAPE_PRESETS = [
  { id: 'rain', group: 'focus', title: 'Soft Rain', desc: 'Bandpass brown-noise rain' },
  { id: 'warm_pad', group: 'focus', title: 'Warm Cmaj9 Pad', desc: 'Calm drifting chord drone' },
  {
    id: 'binaural_40',
    group: 'focus',
    title: '40 Hz Focus Beat',
    desc: 'Gamma binaural synth (headphones)',
  },
  { id: 'night_wind', group: 'focus', title: 'Night Breeze', desc: 'Low-passed coastal air' },
  {
    id: 'singing_bowl',
    group: 'yoga',
    title: 'Tibetan Singing Bowl',
    desc: 'Warm resonant yoga bowl harmonics',
  },
  {
    id: 'om_drone',
    group: 'yoga',
    title: 'Om Warm Drone (136 Hz)',
    desc: 'Grounding fifths for pranayama & calm',
  },
  {
    id: 'bamboo_chimes',
    group: 'yoga',
    title: 'Temple Bamboo Chimes',
    desc: 'Soft pentatonic chimes for relaxation',
  },
  {
    id: 'gentle_stream',
    group: 'yoga',
    title: 'Gentle Garden Stream',
    desc: 'Flowing airy water for peaceful rest',
  },
];

class ProceduralSoundscape {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.activeNodes = [];
    this.oscillators = [];
    this.sources = [];
    this.timers = [];
    this.playing = null;
    this.volume = 0.25;
  }

  ensureContext() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  getActivePreset() {
    return this.playing;
  }

  getVolume() {
    return this.volume;
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.08);
    }
  }

  stop() {
    for (const timer of this.timers) {
      window.clearInterval(timer);
    }
    this.timers = [];
    for (const osc of this.oscillators) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // ignore already stopped
      }
    }
    for (const src of this.sources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore already stopped
      }
    }
    for (const node of this.activeNodes) {
      try {
        node.disconnect();
      } catch {
        // ignore
      }
    }
    this.oscillators = [];
    this.sources = [];
    this.activeNodes = [];
    this.playing = null;
  }

  playChimeNote(ctx, out, freq) {
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    overtone.type = 'triangle';
    osc.frequency.value = freq;
    overtone.frequency.value = freq * 2.002;
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.6);
    osc.connect(gain);
    overtone.connect(gain);
    gain.connect(out);
    osc.start(now);
    overtone.start(now);
    osc.stop(now + 3.8);
    overtone.stop(now + 3.8);
  }

  play(preset) {
    if (this.playing === preset) {
      this.stop();
      return;
    }
    this.stop();
    const ctx = this.ensureContext();
    const out = this.masterGain;

    if (preset === 'rain' || preset === 'night_wind' || preset === 'gentle_stream') {
      const length = ctx.sampleRate * 3;
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.04 * white) / 1.04;
        data[i] = last * 2.4;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = preset === 'night_wind' ? 'lowpass' : 'bandpass';
      filter.frequency.value = preset === 'rain' ? 920 : preset === 'gentle_stream' ? 1280 : 340;
      filter.Q.value = preset === 'rain' ? 0.65 : preset === 'gentle_stream' ? 0.45 : 1.1;

      const gain = ctx.createGain();
      gain.gain.value = preset === 'rain' ? 0.42 : preset === 'gentle_stream' ? 0.36 : 0.55;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      src.start();
      this.sources.push(src);
      this.activeNodes.push(filter, gain);
    } else if (preset === 'warm_pad') {
      const freqs = [130.81, 196.0, 246.94, 293.66];
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 520;
      const gain = ctx.createGain();
      gain.gain.value = 0.08;
      lp.connect(gain);
      gain.connect(out);

      for (const f of freqs) {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = f;
        osc.detune.value = (Math.random() - 0.5) * 6;
        osc.connect(lp);
        osc.start();
        this.oscillators.push(osc);
      }
      this.activeNodes.push(lp, gain);
    } else if (preset === 'binaural_40') {
      const merger = ctx.createChannelMerger(2);
      const gain = ctx.createGain();
      gain.gain.value = 0.14;
      merger.connect(gain);
      gain.connect(out);

      const left = ctx.createOscillator();
      left.type = 'sine';
      left.frequency.value = 200;
      left.connect(merger, 0, 0);

      const right = ctx.createOscillator();
      right.type = 'sine';
      right.frequency.value = 240;
      right.connect(merger, 0, 1);

      left.start();
      right.start();
      this.oscillators.push(left, right);
      this.activeNodes.push(merger, gain);
    } else if (preset === 'singing_bowl') {
      const gain = ctx.createGain();
      gain.gain.value = 0.11;
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.16;
      lfoGain.gain.value = 0.04;
      lfo.connect(lfoGain);
      lfoGain.connect(gain.gain);
      gain.connect(out);

      const partials = [216, 432.6, 648.9];
      for (const f of partials) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = f;
        osc.connect(gain);
        osc.start();
        this.oscillators.push(osc);
      }
      lfo.start();
      this.oscillators.push(lfo);
      this.activeNodes.push(gain, lfoGain);
    } else if (preset === 'om_drone') {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 380;
      const gain = ctx.createGain();
      gain.gain.value = 0.13;
      lp.connect(gain);
      gain.connect(out);

      for (const [f, type] of [
        [136.1, 'sine'],
        [204.15, 'triangle'],
        [272.2, 'sine'],
      ]) {
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.value = f;
        osc.connect(lp);
        osc.start();
        this.oscillators.push(osc);
      }
      this.activeNodes.push(lp, gain);
    } else if (preset === 'bamboo_chimes') {
      const scale = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99];
      this.playChimeNote(ctx, out, scale[0]);
      const id = window.setInterval(() => {
        if (this.playing !== 'bamboo_chimes') return;
        const pick = scale[Math.floor(Math.random() * scale.length)];
        this.playChimeNote(ctx, out, pick);
      }, 2800);
      this.timers.push(id);
    }

    this.playing = preset;
  }
}

export const soundscape = new ProceduralSoundscape();
