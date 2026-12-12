// Synthesised sound: every effect and the ambient pad are WebAudio
// oscillators, so the game ships no audio assets and loads nothing.

export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.padNodes = null;
  }

  ensureStarted() {
    if (this.ctx || typeof window === 'undefined') return;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    this.startPad();
  }

  startPad() {
    // Two detuned low sines through a slow filter: dusk air, not a tune.
    const ctx = this.ctx;
    const gain = ctx.createGain();
    gain.gain.value = 0.035;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 160;
    lfo.connect(lfoGain); lfoGain.connect(filter.frequency);
    for (const freq of [110, 164.8, 220.5]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(filter);
      osc.start();
    }
    filter.connect(gain); gain.connect(this.master);
    lfo.start();
    this.padNodes = { gain, filter };
  }

  tone(freq, seconds, type, volume, slideTo) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + seconds);
    gain.gain.setValueAtTime(volume || 0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
    osc.connect(gain); gain.connect(this.master);
    osc.start();
    osc.stop(ctx.currentTime + seconds + 0.02);
  }

  play(name) {
    if (!this.ctx || this.muted) return;
    if (name === 'step') this.tone(190, 0.05, 'triangle', 0.03);
    else if (name === 'bump') this.tone(90, 0.09, 'square', 0.05, 60);
    else if (name === 'locked') { this.tone(140, 0.1, 'square', 0.07); setTimeout(() => this.tone(120, 0.12, 'square', 0.07), 90); }
    else if (name === 'key') { this.tone(880, 0.12, 'sine', 0.12); setTimeout(() => this.tone(1318, 0.18, 'sine', 0.12), 90); }
    else if (name === 'gate') { this.tone(196, 0.4, 'sawtooth', 0.06, 98); setTimeout(() => this.tone(659, 0.25, 'sine', 0.1), 180); }
    else if (name === 'oil') this.tone(520, 0.2, 'sine', 0.1, 780);
    else if (name === 'treasure') [784, 988, 1175].forEach((f, i) => setTimeout(() => this.tone(f, 0.16, 'sine', 0.11), i * 80));
    else if (name === 'lore') this.tone(440, 0.25, 'triangle', 0.08, 554);
    else if (name === 'trap') this.tone(320, 0.25, 'sawtooth', 0.1, 110);
    else if (name === 'wisp') this.tone(1200, 0.5, 'sine', 0.12, 300);
    else if (name === 'hint') this.tone(1046, 0.3, 'sine', 0.09, 1568);
    else if (name === 'chalk') this.tone(700, 0.06, 'triangle', 0.05, 500);
    else if (name === 'shear') { this.tone(1500, 0.07, 'square', 0.05, 900); setTimeout(() => this.tone(1300, 0.07, 'square', 0.05, 800), 90); }
    else if (name === 'win') [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.35, 'triangle', 0.13), i * 130));
    else if (name === 'lose') [392, 330, 262, 196].forEach((f, i) => setTimeout(() => this.tone(f, 0.4, 'sine', 0.11), i * 180));
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
