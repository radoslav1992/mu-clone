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
  shatter(vol = 1) {
    if (!this.ready('shatter', 110)) return;
    this.hiss('highpass', 7000, 2600, 1, 0, 0.3 * vol, 0.002, 0.2);
    for (let i = 0; i < 5; i++) { const f = 2400 + Math.random() * 3600; this.tone('sine', f, f * 0.94, i * 0.03, 0.06 * vol, 0.002, 0.16); }
  }
  dash(vol = 1) {
    if (!this.ready('dash', 90)) return;
    this.hiss('bandpass', 500, 3400, 1.4, 0, 0.5 * vol, 0.06, 0.16);
    this.tone('sine', 110, 60, 0, 0.3 * vol, 0.01, 0.16);
  }
  pierce(vol = 1) {
    if (!this.ready('pierce', 90)) return;
    this.hiss('bandpass', 6200, 1300, 5, 0, 0.42 * vol, 0.004, 0.24);
    this.tone('triangle', 1500, 260, 0, 0.12 * vol, 0.003, 0.18);
  }
  quake(vol = 1) {
    if (!this.ready('quake', 200)) return;
    this.tone('sine', 95, 26, 0.05, 0.95 * vol, 0.01, 0.95);
    this.hiss('lowpass', 900, 60, 1, 0.05, 0.85 * vol, 0.01, 0.9);
    this.hiss('bandpass', 1800, 300, 1.2, 0.12, 0.25 * vol, 0.02, 0.5);
  }
  /** Stone giving way, and falling a long way. */
  rumble(vol = 1) {
    if (!this.ready('rumble', 1000)) return;
    this.tone('sine', 58, 24, 0, 0.8 * vol, 0.05, 1.9);
    this.hiss('lowpass', 420, 60, 1, 0, 0.7 * vol, 0.05, 2.3);
    for (let i = 0; i < 6; i++) this.hiss('bandpass', 900 - i * 90, 200, 1.4, 0.1 + i * 0.17 + Math.random() * 0.08, 0.3 * vol, 0.006, 0.2);
  }
  /** Someone is thrown back on their heels. */
  shove(vol = 1) {
    if (!this.ready('shove', 90)) return;
    this.hiss('bandpass', 380, 1500, 1.2, 0, 0.35 * vol, 0.01, 0.2);
    this.tone('sine', 130, 60, 0, 0.3 * vol, 0.004, 0.15);
  }
  /** Someone goes over the edge. */
  plunge(vol = 1) {
    if (!this.ready('plunge', 200)) return;
    this.hiss('bandpass', 1800, 180, 1.5, 0, 0.35 * vol, 0.03, 1.3);
    this.tone('triangle', 520, 90, 0, 0.14 * vol, 0.03, 1.1);
  }
  fire(vol = 1) {
    if (!this.ready('fire', 160)) return;
    this.hiss('bandpass', 380, 1500, 0.9, 0, 0.55 * vol, 0.16, 0.7);
    this.hiss('highpass', 3000, 5200, 0.8, 0.05, 0.12 * vol, 0.1, 0.5);
  }
  wave(vol = 1) {
    if (!this.ready('wave', 140)) return;
    this.tone('sawtooth', 130, 340, 0, 0.13 * vol, 0.03, 0.42);
    this.hiss('bandpass', 420, 2400, 1.6, 0, 0.5 * vol, 0.05, 0.42);
  }
  poison(vol = 1) {
    if (!this.ready('poison', 160)) return;
    this.hiss('bandpass', 2600, 700, 2.4, 0, 0.36 * vol, 0.03, 0.75);
    for (let i = 0; i < 5; i++) this.tone('sine', 190 + Math.random() * 160, 420 + Math.random() * 200, 0.06 + i * 0.1, 0.12 * vol, 0.01, 0.07);
  }
  blink(vol = 1) {
    if (!this.ready('blink', 140)) return;
    this.tone('sine', 260, 1900, 0, 0.2 * vol, 0.02, 0.17);
    this.tone('sine', 2100, 420, 0.12, 0.16 * vol, 0.01, 0.26);
    this.hiss('bandpass', 900, 5200, 3, 0, 0.24 * vol, 0.03, 0.22);
  }
  wind(vol = 1) {
    if (!this.ready('wind', 400)) return;
    this.hiss('bandpass', 420, 900, 2.6, 0, 0.42 * vol, 0.5, 1.7);
    this.hiss('bandpass', 1100, 640, 4, 0.2, 0.2 * vol, 0.6, 1.5);
  }
  /** Four voices that slide past each other. */
  spirits(vol = 1) {
    if (!this.ready('spirits', 300)) return;
    [330, 415, 494, 622].forEach((f, i) => { this.tone('sine', f, f * (i % 2 ? 0.7 : 1.5), i * 0.16, 0.12 * vol, 0.18, 0.95); this.tone('triangle', f * 2.01, f * 1.2, i * 0.16, 0.035 * vol, 0.2, 0.8); });
    this.hiss('bandpass', 700, 1700, 6, 0, 0.26 * vol, 0.4, 1.2);
  }
  /** Something with a chest the size of a cart. */
  /** A few hundred people on stone benches. `k` is how much they liked it. */
  crowd(k = 1, vol = 1) {
    if (!this.ready('crowd', 700)) return;
    this.hiss('bandpass', 620, 980, 1.1, 0, 0.34 * vol * k, 0.28, 1.5 + k);
    this.hiss('bandpass', 1500, 1150, 1.6, 0.06, 0.2 * vol * k, 0.36, 1.2 + k);
    for (let i = 0; i < 7; i++) { const f = 210 + Math.random() * 260; this.tone('sawtooth', f, f * (1.12 + Math.random() * 0.2), 0.05 + Math.random() * 0.5, 0.022 * vol * k, 0.22, 0.6 + Math.random() * 0.7); }
    if (k > 0.8) for (let i = 0; i < 14; i++) this.hiss('bandpass', 1700 + Math.random() * 900, 1400, 2.4, 0.5 + i * 0.1 + Math.random() * 0.07, 0.11 * vol * k, 0.003, 0.05);
  }
  roar(vol = 1) {
    if (!this.ready('roar', 900)) return;
    [54, 81, 109].forEach((f, i) => { this.tone('sawtooth', f * 1.5, f * 0.8, i * 0.02, 0.2 * vol, 0.16, 1.25); this.tone('square', f * 2.3, f * 1.1, 0.05 + i * 0.03, 0.045 * vol, 0.2, 0.9); });
    this.hiss('bandpass', 520, 170, 1.1, 0, 0.5 * vol, 0.14, 1.35);
    this.hiss('lowpass', 900, 200, 0.6, 0.1, 0.3 * vol, 0.2, 1.1);
  }
  /** A boot against tight leather. `k` is how hard. */
  boot(k = 0.5, vol = 1) {
    if (!this.ready('boot', 70)) return;
    this.tone('sine', 210 + k * 50, 62, 0, (0.45 + k * 0.35) * vol, 0.002, 0.13);
    this.tone('triangle', 420, 150, 0, 0.16 * vol, 0.001, 0.05);
    this.hiss('bandpass', 1700 + k * 900, 700, 1.4, 0, (0.18 + k * 0.2) * vol, 0.001, 0.05);
  }
  howl(vol = 1) {
    if (!this.ready('howl', 500)) return;
    [1, 1.505].forEach((m, i) => { this.tone('triangle', 240 * m, 470 * m, i * 0.03, 0.17 * vol, 0.25, 0.3); this.tone('triangle', 470 * m, 300 * m, 0.42 + i * 0.03, 0.17 * vol, 0.08, 0.9); });
  }
  /** Plucked strings, low for war and high for mending. */
  song(vol = 1, pitch = 1) {
    if (!this.ready('song', 200)) return;
    [294, 370, 440, 587, 740].forEach((f, i) => { this.tone('triangle', f * pitch, f * pitch * 0.998, i * 0.085, 0.16 * vol, 0.005, 0.75); this.tone('sine', f * pitch * 2, f * pitch * 2, i * 0.085, 0.05 * vol, 0.004, 0.4); });
  }
  combo(vol = 1) {
    if (!this.ready('combo', 200)) return;
    this.tone('sine', 150, 38, 0, 0.8 * vol, 0.004, 0.4);
    this.hiss('bandpass', 1500, 6400, 1.3, 0, 0.55 * vol, 0.01, 0.2);
    [660, 880, 1320].forEach((f, i) => this.tone('triangle', f, f, 0.02 + i * 0.03, 0.14 * vol, 0.003, 0.5));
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
  /** Something heavy starts to turn, and what was thrown in it begins to sing. */
  brew() {
    if (!this.ready('brew', 600)) return;
    this.tone('sawtooth', 48, 132, 0, 0.13, 0.4, 1.5);
    this.tone('sine', 96, 320, 0, 0.22, 0.5, 1.5);
    this.hiss('bandpass', 260, 2600, 3, 0, 0.3, 0.7, 1.5);
    for (let i = 0; i < 9; i++) { const f = 520 * 1.122 ** i; this.tone('sine', f, f * 1.06, 0.12 + i * (0.19 - i * 0.008), 0.05 + i * 0.006, 0.01, 0.28); }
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
  /** A lid thrown open on something that shines. */
  chest() {
    if (!this.ready('chest', 300)) return;
    this.hiss('bandpass', 700, 260, 5, 0, 0.3, 0.01, 0.22);
    this.tone('triangle', 130, 74, 0.02, 0.2, 0.004, 0.2);
    [784, 988, 1175, 1568, 1976].forEach((f, i) => this.tone('sine', f, f * 1.003, 0.14 + i * 0.07, 0.09, 0.008, 0.8));
  }
  /** One stride at a gallop: three hooves close together, and a gap. In the air it is one beat of the wings. */
  hoofs(aloft: boolean, claws: boolean) {
    if (!this.ready('hoofs', 180)) return;
    if (aloft) return this.hiss('bandpass', 260, 700, 0.8, 0, 0.055, 0.12, 0.22);
    [0, 0.085, 0.16].forEach((at, i) => {
      const f = (claws ? 95 : 130) * (1 + (Math.random() - 0.5) * 0.16);
      this.tone('sine', f, f * 0.55, at, 0.075 + i * 0.02, 0.003, 0.06);
      this.hiss('bandpass', claws ? 700 : 1500, claws ? 400 : 900, 1.6, at, 0.03 + i * 0.008, 0.002, 0.035);
    });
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
