import * as THREE from 'three';
import { F } from '../../shared/protocol';
import type { Actor } from './actor';

interface Float { x: number; y: number; z: number; text: string; color: string; size: number; t: number; dur: number; dx: number; rise: number }
type Box = [left: number, top: number, right: number, bottom: number];
export interface Label { x: number; y: number; z: number; text: string; color: string; size: number; sub?: string; range: number; /** Names of things on the ground step aside for each other, and remember where they were drawn. */ loot?: boolean; box?: Box }

const v = new THREE.Vector3();
const FONT = 'Tahoma, Verdana, "DejaVu Sans", sans-serif';

/** One 2D canvas above the scene for names, health bars and damage numbers. */
export class Overlay {
  private ctx: CanvasRenderingContext2D;
  private cache = new Map<string, HTMLCanvasElement>();
  private floats: Float[] = [];
  private w = 0;
  private h = 0;
  private dpr = 1;
  labels: Label[] = [];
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
  private text(s: string, color: string, size: number, x: number, y: number, alpha = 1, scale = 1, plate = true) {
    const c = this.sprite(s, color, size, plate), w = c.width / this.dpr * scale, h = c.height / this.dpr * scale;
    this.ctx.globalAlpha = alpha;
    this.ctx.drawImage(c, x - w / 2, y - h / 2, w, h);
    this.ctx.globalAlpha = 1;
  }

  float(x: number, y: number, z: number, text: string, color: string, size = 15, dur = 0.95) {
    if (this.floats.length > 48) this.floats.shift();
    this.floats.push({ x: x + (Math.random() - 0.5) * 0.5, y: y + Math.random() * 0.3, z, text, color, size, t: 0, dur, dx: (Math.random() - 0.5) * 34, rise: 46 + Math.random() * 14 });
  }
  clear() { this.floats = []; this.labels = []; }

  private project(cam: THREE.Camera, x: number, y: number, z: number) {
    v.set(x, y, z).project(cam);
    return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h, on: v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15 };
  }

  draw(cam: THREE.Camera, actors: Iterable<Actor>, meId: number, targetId: number, hoverId: number, focus: { x: number; z: number }, dt: number) {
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
    for (const a of actors) {
      const head = this.project(cam, a.x, 2.25 * a.scale, a.z);
      const mid = this.project(cam, a.x, 1.0 * a.scale, a.z);
      a.seen = mid.on;
      a.sx = mid.x;
      a.sy = mid.y;
      a.sr = Math.max(24, Math.abs(mid.y - head.y) * 0.95);
      a.top = head.y;
      if (!mid.on || (a.dead && a.mob)) continue;
      const focusOn = a.id === targetId || a.id === hoverId;
      if (a.hero) {
        const self = a.id === meId;
        this.text(a.name, self ? '#ffe9b8' : a.hero.bot ? '#a9b8a4' : '#dfe6ff', 12, head.x, head.y - 9);
        if (a.hero.bot) this.text('Adventurer', '#7d8c7a', 10, head.x, head.y - 22);
        else if (a.hero.r > 0) this.text(`Ascended ${a.hero.r}`, '#d9a0ff', 10, head.x, head.y - 22);
        if (a.hpShown < 99.5 && !(a.flags & F.DEAD)) this.bar(head.x, head.y + 1, 44, a.hpShown, self ? '#5fbf6a' : '#6f9fd0');
      } else if (a.mob) {
        const hot = now - a.hurtAt < 5000;
        if (focusOn || a.mob.boss) this.text(`${a.name}  ${a.level}`, a.mob.boss ? '#ff9a5a' : '#ffb9a4', a.mob.boss ? 14 : 12, head.x, head.y - 11);
        if (focusOn || hot || a.mob.boss) this.bar(head.x, head.y, a.mob.boss ? 96 : 46, a.hpShown, '#c43a34');
      }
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
