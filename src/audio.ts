import { music } from './music';

/** Every sound is synthesised on demand with the Web Audio API. Nothing is loaded. */
class Audio {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private noiseBuf!: AudioBuffer;
  private last = new Map<string, number>();
  muted = localStorage.getItem('vaelmoor.muted') === '1';

  /** Browsers only allow sound after a gesture, so the first tap or key calls this. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state !== 'running' && !document.hidden) this.ctx.resume();
      return;
    }
    const ctx = (this.ctx = new AudioContext());
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.connect(ctx.destination);
    this.out = ctx.createGain();
    this.out.gain.value = this.muted ? 0 : 0.55;
    this.out.connect(comp);
    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    music.attach(ctx, this.out);
    // A hidden tab goes quiet, and stops costing battery.
    document.addEventListener('visibilitychange', () => (document.hidden ? ctx.suspend() : ctx.resume()));
  }
  toggle() {
    this.muted = !this.muted;
    localStorage.setItem('vaelmoor.muted', this.muted ? '1' : '0');
    if (this.ctx) this.out.gain.setTargetAtTime(this.muted ? 0 : 0.55, this.ctx.currentTime, 0.03);
    return this.muted;
  }

  private ready(id: string, gapMs: number) {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return false;
    const now = performance.now();
    if (now - (this.last.get(id) ?? -1e9) < gapMs) return false;
    this.last.set(id, now);
    return true;
  }
  private env(t: number, vol: number, attack: number, decay: number) {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(this.out);
    return g;
  }
  private tone(type: OscillatorType, f0: number, f1: number, at: number, vol: number, attack: number, decay: number) {
    const t = this.ctx!.currentTime + at, o = this.ctx!.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + attack + decay);
    o.connect(this.env(t, vol, attack, decay));
    o.start(t);
    o.stop(t + attack + decay + 0.05);
  }
  private hiss(filter: BiquadFilterType, f0: number, f1: number, q: number, at: number, vol: number, attack: number, decay: number) {
    const t = this.ctx!.currentTime + at, s = this.ctx!.createBufferSource(), f = this.ctx!.createBiquadFilter();
    s.buffer = this.noiseBuf;
    s.loop = true;
    s.loopStart = Math.random() * 0.5;
    f.type = filter;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + attack + decay);
    s.connect(f).connect(this.env(t, vol, attack, decay));
    s.start(t, Math.random() * 0.5);
    s.stop(t + attack + decay + 0.05);
  }

  slash(vol = 1) {
    if (!this.ready('slash', 60)) return;
    const j = 0.9 + Math.random() * 0.25;
    this.hiss('bandpass', 900 * j, 5200 * j, 1.6, 0, 0.42 * vol, 0.03, 0.13);
    this.tone('triangle', 2900 * j, 1700 * j, 0.03, 0.05 * vol, 0.004, 0.12);
  }
  hit(vol = 1) {
    if (!this.ready('hit', 55)) return;
    this.tone('sine', 170, 55, 0, 0.4 * vol, 0.004, 0.12);
    this.hiss('lowpass', 2600, 400, 1, 0, 0.3 * vol, 0.003, 0.08);
  }
  bow(vol = 1) {
    if (!this.ready('bow', 60)) return;
    this.tone('triangle', 420, 150, 0, 0.3 * vol, 0.003, 0.11);
    this.hiss('bandpass', 3800, 1500, 3, 0.02, 0.22 * vol, 0.02, 0.18);
  }
  cast(vol = 1) {
    if (!this.ready('cast', 70)) return;
    this.tone('sawtooth', 190, 760, 0, 0.09 * vol, 0.05, 0.2);
    this.tone('sine', 520, 1500, 0.02, 0.13 * vol, 0.04, 0.26);
    this.hiss('bandpass', 700, 3600, 4, 0, 0.16 * vol, 0.06, 0.24);
  }
  thunder(vol = 1) {
    if (!this.ready('thunder', 90)) return;
    this.hiss('highpass', 5000, 900, 0.7, 0, 0.5 * vol, 0.002, 0.1);
    this.hiss('lowpass', 900, 70, 1, 0.03, 0.6 * vol, 0.01, 0.55);
  }
  vortex(vol = 1) {
    if (!this.ready('vortex', 200)) return;
    this.tone('sawtooth', 210, 48, 0, 0.16 * vol, 0.12, 1.1);
    this.hiss('bandpass', 260, 1100, 5, 0, 0.42 * vol, 0.3, 0.95);
  }
  slam(vol = 1) {
    if (!this.ready('slam', 120)) return;
    this.tone('sine', 130, 32, 0.2, 0.85 * vol, 0.005, 0.5);
    this.hiss('lowpass', 1500, 90, 1, 0.2, 0.7 * vol, 0.004, 0.42);
  }
  frost(vol = 1) {
    if (!this.ready('frost', 90)) return;
    [2100, 2800, 3750].forEach((f, i) => this.tone('sine', f, f * 0.96, 0.05 + i * 0.045, 0.08 * vol, 0.004, 0.3));
    this.hiss('highpass', 4200, 7000, 1, 0, 0.16 * vol, 0.02, 0.22);
  }
  buff(vol = 1) {
    if (!this.ready('buff', 150)) return;
    [262, 392, 523].forEach((f, i) => this.tone('triangle', f, f * 1.01, i * 0.07, 0.17 * vol, 0.03, 0.42));
  }
  potion() {
    if (!this.ready('potion', 200)) return;
    // Three swallows, each a falling bubble.
    [0, 0.13, 0.26].forEach((t, i) => {
      this.tone('sine', 420 - i * 50, 150, t, 0.34, 0.012, 0.085);
      this.hiss('bandpass', 700, 280, 6, t, 0.2, 0.01, 0.07);
    });
    this.tone('sine', 880, 1320, 0.42, 0.06, 0.02, 0.2);
  }
  coin() {
    if (!this.ready('coin', 90)) return;
    [0, 0.05, 0.11].forEach((t) => { const f = 3000 + Math.random() * 1500; this.tone('triangle', f, f * 0.97, t, 0.09, 0.002, 0.09); });
  }
  /** The jewel drop. A struck bell: inharmonic partials, a hard attack and a long ring. */
  ding() {
    if (!this.ready('ding', 140)) return;
    const f = 1865;
    ([[1, 0.42, 1.7], [2.003, 0.24, 1.25], [2.76, 0.17, 0.9], [4.07, 0.11, 0.55], [5.43, 0.08, 0.34], [8.2, 0.05, 0.16]] as const)
      .forEach(([m, v, d]) => this.tone('sine', f * m, f * m * 0.999, 0, v, 0.0015, d));
    this.tone('sine', f * 1.006, f * 1.006, 0, 0.16, 0.0015, 1.5);
    this.hiss('highpass', 7000, 9000, 1, 0, 0.22, 0.001, 0.03);
  }
  /** Steel landing on stone: a short clatter, no ring. */
  clatter(vol = 1) {
    if (!this.ready('clatter', 120)) return;
    [0, 0.07, 0.12].forEach((t, i) => {
      const f = 1500 + Math.random() * 900, k = vol * (1 - i * 0.3);
      this.tone('triangle', f, f * 0.96, t, 0.13 * k, 0.001, 0.07);
      this.hiss('bandpass', 2600, 1800, 2, t, 0.2 * k, 0.001, 0.04);
    });
    this.tone('sine', 170, 80, 0, 0.3 * vol, 0.002, 0.09);
  }
  hammer() {
    if (!this.ready('hammer', 100)) return;
    ([[1130, 0.34, 0.5], [2417, 0.2, 0.36], [3690, 0.14, 0.24], [5211, 0.09, 0.15]] as const).forEach(([f, v, d]) => this.tone('sine', f, f * 0.995, 0, v, 0.001, d));
    this.tone('triangle', 190, 70, 0, 0.55, 0.002, 0.13);
    this.hiss('highpass', 3200, 1600, 1, 0, 0.4, 0.001, 0.05);
  }
  forgeWin() {
    if (!this.ready('forgeWin', 200)) return;
    [523, 659, 784, 1047].forEach((f, i) => { this.tone('triangle', f, f, i * 0.075, 0.2, 0.01, 0.5); this.tone('sine', f * 2, f * 2, i * 0.075, 0.08, 0.01, 0.6); });
  }
  forgeFail() {
    if (!this.ready('forgeFail', 200)) return;
    this.tone('sawtooth', 220, 62, 0, 0.2, 0.01, 0.6);
    this.hiss('lowpass', 3000, 200, 1, 0, 0.5, 0.002, 0.35);
    [3300, 4700, 6100].forEach((f, i) => this.tone('sine', f, f * 0.8, 0.02 + i * 0.03, 0.07, 0.001, 0.16));
  }
  levelUp() {
    if (!this.ready('levelUp', 500)) return;
    // Brass-like fanfare: three rising notes, then a held chord.
    const note = (f: number, t: number, d: number, v: number) => { this.tone('sawtooth', f, f, t, v * 0.5, 0.02, d); this.tone('square', f / 2, f / 2, t, v * 0.22, 0.02, d); this.tone('sine', f * 2, f * 2, t, v * 0.4, 0.02, d); };
    note(392, 0, 0.14, 0.2); note(523, 0.13, 0.14, 0.2); note(659, 0.26, 0.16, 0.22);
    [523, 659, 784, 1047].forEach((f) => note(f, 0.42, 0.95, 0.14));
  }
  die() {
    if (!this.ready('die', 90)) return;
    this.tone('sawtooth', 150, 45, 0, 0.13, 0.01, 0.3);
    this.hiss('lowpass', 900, 120, 1, 0.02, 0.3, 0.01, 0.28);
  }
  fall() {
    if (!this.ready('fall', 800)) return;
    [196, 185, 147].forEach((f, i) => this.tone('sawtooth', f, f * 0.98, i * 0.24, 0.13, 0.04, 0.6));
  }
  horn() {
    if (!this.ready('horn', 800)) return;
    [98, 147, 196].forEach((f) => { this.tone('sawtooth', f, f * 1.005, 0, 0.13, 0.12, 1.3); });
  }
  click() {
    if (!this.ready('click', 30)) return;
    this.tone('triangle', 900, 500, 0, 0.09, 0.002, 0.04);
  }
}
export const audio = new Audio();
