import * as THREE from 'three';
import { F } from '../../shared/protocol';
import { STANDING_COLOR, WRATH_COLOR } from '../../shared/rivalry';
import type { Actor } from './actor';
import { crestPicture } from './crest';

interface Float { x: number; y: number; z: number; text: string; color: string; size: number; t: number; dur: number; dx: number; rise: number }
type Box = [left: number, top: number, right: number, bottom: number];
export interface Label { x: number; y: number; z: number; text: string; color: string; size: number; sub?: string; range: number; /** Names of things on the ground step aside for each other, and remember where they were drawn. */ loot?: boolean; box?: Box }

const v = new THREE.Vector3();
const FONT = 'Tahoma, Verdana, "DejaVu Sans", sans-serif';

/** Party members carry this colour over their heads and on the maps. */
export const PARTY_COLOR = '#4fe3e0';
export const GUILD_COLOR = '#a8e07a';
const SPEECH = { all: ['#d6b882', '#f4ead4'], party: [PARTY_COLOR, '#c6fbf9'], guild: [GUILD_COLOR, '#e2f8d0'] };

/** One 2D canvas above the scene for names, health bars and damage numbers. */
export class Overlay {
  private ctx: CanvasRenderingContext2D;
  private cache = new Map<string, HTMLCanvasElement>();
  private floats: Float[] = [];
  private w = 0;
  private h = 0;
  private dpr = 1;
  labels: Label[] = [];
  /** Names of the heroes in the player's party. */
  mates = new Set<string>();
  /** The hero's own guild, and the one it is at war with. */
  guild = '';
  enemy = '';
  /** Whoever the player does not want to hear from has no words on their sign either. */
  muted: Set<string> | null = null;
  /** Everyone who would be hurt by the hero's blows. */
  odds = new Set<number>();
  private words = new Map<number, { pic: HTMLCanvasElement; from: number; until: number; at?: { x: number; z: number } }>();
  /** Everyone else is an enemy, and nobody can tell who is who. */
  rivals = false;
  constructor(private el: HTMLCanvasElement) { this.ctx = el.getContext('2d')!; }

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.dpr = Math.min(devicePixelRatio, 2);
    this.el.width = Math.round(w * this.dpr);
    this.el.height = Math.round(h * this.dpr);
    this.cache.clear();
  }

  /** Outlined text is slow to draw, so each distinct string is rasterised once and then blitted. */
  private sprite(text: string, color: string, size: number, plate: boolean) {
    const key = `${size}${color}${plate ? '=' : ':'}${text}`;
    let c = this.cache.get(key);
    if (c) return c;
    if (this.cache.size > 400) this.cache.clear();
    c = document.createElement('canvas');
    const x = c.getContext('2d')!, px = size * this.dpr, pad = 4 * this.dpr;
    x.font = `bold ${px}px ${FONT}`;
    c.width = Math.ceil(x.measureText(text).width + pad * 2);
    c.height = Math.ceil(px * 1.35 + pad);
    x.font = `bold ${px}px ${FONT}`;
    x.textBaseline = 'middle';
    x.lineJoin = 'round';
    x.lineWidth = Math.max(2, px * 0.24);
    // Names sit on a dark strip, so they read over grass, stone and snow alike. Numbers that fly off are only outlined.
    if (plate) { x.fillStyle = 'rgba(6,5,8,.56)'; x.fillRect(0, 0, c.width, c.height); x.lineWidth = Math.max(1.5, px * 0.13); }
    x.strokeStyle = plate ? 'rgba(6,5,8,.55)' : 'rgba(8,5,8,.92)';
    x.strokeText(text, pad, c.height / 2);
    x.fillStyle = color;
    x.fillText(text, pad, c.height / 2);
    this.cache.set(key, c);
    return c;
  }
  /** The crest of a guild with its name beside it. */
  private banner(name: string, crest: string, color: string) {
    const key = `#${crest}${color}${name}`;
    let c = this.cache.get(key);
    if (c) return c;
    if (this.cache.size > 400) this.cache.clear();
    const t = this.sprite(name, color, 10.5, true), s = Math.round(13 * this.dpr), pic = crestPicture(crest, s);
    c = document.createElement('canvas');
    c.width = s + t.width;
    c.height = Math.max(s, t.height);
    const x = c.getContext('2d')!;
    x.fillStyle = 'rgba(6,5,8,.8)';
    x.fillRect(0, 0, s, c.height);
    x.imageSmoothingEnabled = pic.width > s;
    x.drawImage(pic, 0, (c.height - s) / 2, s, s);
    x.drawImage(t, s, (c.height - t.height) / 2);
    this.cache.set(key, c);
    return c;
  }
  /** The painted sign over a stall. */
  private board(words: string) {
    const key = `!${words}`;
    let c = this.cache.get(key);
    if (c) return c;
    if (this.cache.size > 400) this.cache.clear();
    c = document.createElement('canvas');
    const x = c.getContext('2d')!, k = this.dpr, px = 13 * k;
    x.font = `bold ${px}px ${FONT}`;
    const w = (c.width = Math.ceil(x.measureText(words).width + 26 * k)), h = (c.height = Math.ceil(25 * k)), r = 2 * k;
    // Two short chains, a plank with worn corners, a brass edge and a nail at either end.
    x.strokeStyle = '#8a7a54';
    x.lineWidth = 1.5 * k;
    x.setLineDash([2 * k, 1.2 * k]);
    for (const s of [0.2, 0.8]) { x.beginPath(); x.moveTo(w * s, 0); x.lineTo(w * s, 5 * k); x.stroke(); }
    x.setLineDash([]);
    const g = x.createLinearGradient(0, 4 * k, 0, h);
    g.addColorStop(0, '#6b4527'); g.addColorStop(0.5, '#55341c'); g.addColorStop(1, '#3a2212');
    x.fillStyle = g;
    x.beginPath(); x.roundRect(k, 4 * k, w - 2 * k, h - 5 * k, r); x.fill();
    x.globalAlpha = 0.22;
    x.fillStyle = '#1c0e06';
    for (const y of [9, 14, 19]) x.fillRect(3 * k, y * k, w - 6 * k, 0.8 * k);
    x.globalAlpha = 1;
    x.strokeStyle = '#d9a94e';
    x.lineWidth = 1.4 * k;
    x.stroke();
    x.fillStyle = '#f0cf7a';
    for (const s of [6 * k, w - 6 * k]) { x.beginPath(); x.arc(s, h / 2 + 1.5 * k, 1.3 * k, 0, 7); x.fill(); }
    x.font = `bold ${px}px ${FONT}`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.lineJoin = 'round';
    x.lineWidth = 2.6 * k;
    x.strokeStyle = 'rgba(24,10,4,.9)';
    x.strokeText(words, w / 2, h / 2 + 2 * k);
    x.fillStyle = '#ffe9b4';
    x.fillText(words, w / 2, h / 2 + 2 * k);
    this.cache.set(key, c);
    return c;
  }
  private text(s: string, color: string, size: number, x: number, y: number, alpha = 1, scale = 1, plate = true) {
    this.blit(this.sprite(s, color, size, plate), x, y, alpha, scale);
  }
  private blit(c: HTMLCanvasElement, x: number, y: number, alpha = 1, scale = 1) {
    const w = c.width / this.dpr * scale, h = c.height / this.dpr * scale;
    this.ctx.globalAlpha = alpha;
    this.ctx.drawImage(c, x - w / 2, y - h / 2, w, h);
    this.ctx.globalAlpha = 1;
  }

  float(x: number, y: number, z: number, text: string, color: string, size = 15, dur = 0.95) {
    if (this.floats.length > 48) this.floats.shift();
    this.floats.push({ x: x + (Math.random() - 0.5) * 0.5, y: y + Math.random() * 0.3, z, text, color, size, t: 0, dur, dx: (Math.random() - 0.5) * 34, rise: 46 + Math.random() * 14 });
  }
  clear() { this.floats = []; this.labels = []; this.words.clear(); }

  /** Shows what someone said over their head, long enough to read it. `at` is for townsfolk, who never walk away. */
  say(id: number, text: string, to: keyof typeof SPEECH = 'all', at?: { x: number; z: number }) {
    const pic = document.createElement('canvas'), x = pic.getContext('2d')!, k = this.dpr, px = 12.5 * k, lh = px * 1.3, padX = 8 * k, padY = 5 * k, tail = 5 * k, max = 190 * k;
    const font = `${px}px ${FONT}`, lines = [''];
    x.font = font;
    // Words are kept whole where they can be. One that is wider than the bubble is cut.
    for (const word of text.split(' ')) for (let rest = word, first = true; rest; first = false) {
      const line = lines[lines.length - 1], next = line && first ? `${line} ${rest}` : line + rest;
      if (x.measureText(next).width <= max) { lines[lines.length - 1] = next; break; }
      if (line) { lines.push(''); continue; }
      const letters = [...rest];
      let n = 1;
      while (n < letters.length && x.measureText(letters.slice(0, n + 1).join('')).width <= max) n++;
      lines[lines.length - 1] = letters.slice(0, n).join('');
      rest = letters.slice(n).join('');
      if (rest) lines.push('');
    }
    const w = Math.ceil(Math.max(...lines.map((l) => x.measureText(l).width)) + padX * 2), h = Math.ceil(lines.length * lh + padY * 2);
    pic.width = w;
    pic.height = h + tail;
    x.beginPath();
    x.rect(0.5, 0.5, w - 1, h - 1);
    x.moveTo(w / 2 - tail, h - 0.5);
    x.lineTo(w / 2, h + tail - 1);
    x.lineTo(w / 2 + tail, h - 0.5);
    x.fillStyle = 'rgba(20,16,20,.88)';
    x.fill();
    x.fillStyle = SPEECH[to][0];
    x.fillRect(0, 0, w, 1.5 * k);
    x.font = font;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = SPEECH[to][1];
    lines.forEach((l, i) => x.fillText(l, w / 2, padY + lh * (i + 0.5)));
    const now = performance.now();
    this.words.set(id, { pic, from: now, until: now + 3500 + text.length * 55, at });
  }

  private project(cam: THREE.Camera, x: number, y: number, z: number) {
    v.set(x, y, z).project(cam);
    return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h, on: v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15 };
  }

  draw(cam: THREE.Camera, actors: Map<number, Actor>, meId: number, targetId: number, hoverId: number, focus: { x: number; z: number }, dt: number) {
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, this.w, this.h);
    const now = performance.now();

    const lying: Box[] = [];
    for (const l of this.labels) {
      l.box = undefined;
      if (Math.hypot(l.x - focus.x, l.z - focus.z) > l.range) continue;
      const p = this.project(cam, l.x, l.y, l.z);
      if (!p.on) continue;
      if (l.sub) this.text(l.sub, '#b9ab8e', l.size - 2, p.x, p.y - l.size - 3);
      if (l.loot) {
        const c = this.sprite(l.text, l.color, l.size, true), w = c.width / this.dpr / 2, h = c.height / this.dpr;
        let y = p.y;
        for (let i = 0; i < 8; i++) { const o = lying.find((b) => p.x + w > b[0] && p.x - w < b[2] && y + h / 2 > b[1] && y - h / 2 < b[3]); if (!o) break; y = o[1] - h / 2 - 1; }
        lying.push((l.box = [p.x - w, y - h / 2, p.x + w, y + h / 2]));
        p.y = y;
      }
      this.text(l.text, l.color, l.size, p.x, p.y);
    }
    for (const a of actors.values()) {
      const head = this.project(cam, a.x, a.tall * a.scale + a.lift, a.z);
      // A lord can stand taller than the screen. Its name stays on it.
      if (a.mob?.boss) head.y = Math.max(head.y, 30);
      const mid = this.project(cam, a.x, a.tall * 0.44 * a.scale + a.lift, a.z);
      a.seen = mid.on;
      a.sx = mid.x;
      a.sy = mid.y;
      a.sr = Math.max(24, Math.abs(mid.y - head.y) * 0.95);
      a.top = head.y;
      if (!mid.on || (a.dead && a.mob)) continue;
      const focusOn = a.id === targetId || a.id === hoverId;
      if (a.hero) {
        const self = a.id === meId;
        if (a.hero.a.veil && !self) {
          if (a.plunge >= 0) continue;
          if (focusOn) this.text(a.name, '#ffb9a4', 12, head.x, head.y - 11);
          if (!(a.flags & F.DEAD) && (this.rivals || a.hpShown < 99.5)) this.bar(head.x, head.y, 46, a.hpShown, '#c43a34');
          continue;
        }
        // What a hero has done to others shows before anything else about them.
        const { s, gd, bot, r } = a.hero, odds = this.odds.has(a.id);
        this.text(a.name, a.flags & F.WRATH ? WRATH_COLOR : s ? STANDING_COLOR[s] : self ? '#ffe9b8' : !bot && this.mates.has(a.name) ? PARTY_COLOR : bot ? '#a9b8a4' : STANDING_COLOR[0], 12, head.x, head.y - 9);
        let up = head.y - 22;
        if (bot) { this.text('Adventurer', '#7d8c7a', 10, head.x, up); up -= 13; }
        else if (r > 0) { this.text(`Ascended ${r}`, '#d9a0ff', 10, head.x, up); up -= 13; }
        if (gd) { this.blit(this.banner(gd[0], gd[1], gd[0] === this.guild ? GUILD_COLOR : gd[0] === this.enemy ? '#ff8a7a' : '#c9bfa8'), head.x, up - 1); up -= 15; }
        const st = a.hero.st;
        a.board = undefined;
        if (st) {
          const b = this.board(this.muted?.has(a.name) ? 'Stall' : st.n), w = b.width / this.dpr / 2, t = b.height / this.dpr, y = up - t / 2 + 4;
          this.blit(b, head.x, y);
          a.board = [head.x - w, y - t / 2, head.x + w, y + t / 2];
          up -= t + 2;
        }
        a.words = head.y - up;
        if ((odds || a.hpShown < 99.5) && !(a.flags & F.DEAD)) this.bar(head.x, head.y + 1, 44, a.hpShown, odds ? '#d8402f' : self ? '#5fbf6a' : '#6f9fd0');
        if (self && this.combo) this.pips(head.x, up - 5, this.combo);
      } else if (a.mob) {
        const hot = now - a.hurtAt < 5000;
        if (a.master) { this.text(a.name, a.master === meId ? '#bff0c8' : '#8fae98', 10, head.x, head.y - 9); if (hot || a.hpShown < 99) this.bar(head.x, head.y, 40, a.hpShown, '#6fb8a0'); continue; }
        const lead = a.mob.gilt === 'lead', big = a.mob.boss || lead;
        if (focusOn || big) this.text(`${a.name}  ${a.level}`, a.mob.gilt ? '#ffd36a' : big ? '#ff9a5a' : '#ffb9a4', big ? 14 : 12, head.x, head.y - 11);
        if (focusOn || hot || big) this.bar(head.x, head.y, big ? 96 : 46, a.hpShown, a.mob.gilt ? '#d8962a' : '#c43a34');
      }
    }
    // Words lie over every name, so a crowd does not hide what is said in it.
    for (const [id, s] of this.words) {
      const a = actors.get(id);
      if ((!a && !s.at) || now > s.until) { this.words.delete(id); continue; }
      const w = s.pic.width / this.dpr, h = s.pic.height / this.dpr;
      if (!a) {
        const p = this.project(cam, s.at!.x, 2.5, s.at!.z);
        if (p.on) { c.globalAlpha = Math.min(1, (now - s.from) / 120, (s.until - now) / 400); c.drawImage(s.pic, Math.max(4, Math.min(this.w - w - 4, p.x - w / 2)), Math.max(4, p.y - 30 - h), w, h); c.globalAlpha = 1; }
        continue;
      }
      if (!a.seen) continue;
      const x = this.project(cam, a.x, a.tall * a.scale, a.z).x;
      c.globalAlpha = Math.min(1, (now - s.from) / 120, (s.until - now) / 400);
      c.drawImage(s.pic, Math.max(4, Math.min(this.w - w - 4, x - w / 2)), Math.max(4, a.top - (a.hero ? a.words - 2 : 20) - h), w, h);
      c.globalAlpha = 1;
    }
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.t += dt;
      const k = f.t / f.dur;
      if (k >= 1) { this.floats.splice(i, 1); continue; }
      const p = this.project(cam, f.x, f.y, f.z);
      if (!p.on) continue;
      const pop = k < 0.14 ? 0.6 + (k / 0.14) * 0.7 : 1.3 - Math.min(1, (k - 0.14) / 0.14) * 0.3;
      this.text(f.text, f.color, f.size, p.x + f.dx * k, p.y - f.rise * (1 - (1 - k) * (1 - k)), k > 0.65 ? (1 - k) / 0.35 : 1, pop, false);
    }
  }
  /** How many attacks of a combo have landed. */
  combo = 0;
  private pips(x: number, y: number, n: number) {
    const c = this.ctx;
    for (let i = 0; i < 3; i++) {
      const r = i < n ? 6 : 4.5, px = x + (i - 1) * 16;
      c.beginPath(); c.moveTo(px, y - r); c.lineTo(px + r, y); c.lineTo(px, y + r); c.lineTo(px - r, y); c.closePath();
      c.fillStyle = i < n ? '#ffd23a' : 'rgba(10,8,10,.7)'; c.fill();
      c.lineWidth = 1.5; c.strokeStyle = i < n ? '#fff6d0' : '#a08456'; c.stroke();
    }
  }
  private bar(x: number, y: number, w: number, pct: number, color: string) {
    const c = this.ctx;
    c.fillStyle = 'rgba(8,5,8,.85)';
    c.fillRect(x - w / 2 - 1.5, y - 1.5, w + 3, 7);
    c.fillStyle = '#2a1c1c';
    c.fillRect(x - w / 2, y, w, 4);
    c.fillStyle = color;
    c.fillRect(x - w / 2, y, (w * Math.max(0, pct)) / 100, 4);
    c.fillStyle = 'rgba(255,255,255,.22)';
    c.fillRect(x - w / 2, y, (w * Math.max(0, pct)) / 100, 1.3);
  }
}
