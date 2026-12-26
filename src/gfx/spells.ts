import * as THREE from 'three';
import { F } from '../../shared/protocol';
import { SKILLS } from '../../shared/skills';
import { audio } from '../audio';
import type { Actor } from './actor';
import type { Fx } from './fx';

/** What an effect can reach: the shapes and sparks, how loud it is from here, and a jolt for the camera. */
export interface Stage { fx: Fx; vol: number; shake(k: number): void; hurry(ms: number, run: () => void): void }

const v = new THREE.Vector3();
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const inside = (x: number, z: number, r: number) => { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r; return [x + Math.cos(a) * d, z + Math.sin(a) * d] as const; };
const chest = (t: Actor) => new THREE.Vector3(t.x, t.heart, t.z);
const EMBER = new THREE.Color('#ff9a3a'), ICE = new THREE.Color('#d6f2ff'), DUST = new THREE.Color('#8a7460');

/** An orb or arrow from a hero's weapon to a target. */
export function shoot(fx: Fx, a: Actor, t: Actor, kind: 'orb' | 'arrow', color: string, size: number, dur = 0.19, then?: () => void) {
  if (a.dead) return;
  fx.projectile(kind, a.weaponPoint(kind === 'orb' ? 1 : 0.5), () => v.set(t.x, t.heart, t.z), color, size, dur, () => {
    fx.particles.burst(t.x, t.heart, t.z, 9, new THREE.Color(color), { speed: 2.6, life: 0.35, size: 0.18 });
    then?.();
  });
}

/** A knight's third attack in a row. */
export function comboBurst({ fx, vol, shake }: Stage, x: number, z: number) {
  audio.combo(vol);
  for (let i = 0; i < 3; i++) fx.slash(x, z, (i * Math.PI * 2) / 3, i ? '#ffb040' : '#fff0c0', 1.45);
  fx.shock(x, z, 4.4, '#ffc050', 0.6);
  fx.shock(x, z, 2.6, '#fff6d8', 0.35);
  fx.ring(x, z, 0.4, 3.4, 1.1, 1.1, '#ffd060', 0.4);
  fx.beam(x, z, 1.5, 6, '#ffb040', 0.55);
  fx.flash(x, 1.5, z, '#ffc060', 110, 0.45);
  fx.particles.burst(x, 1.1, z, 60, new THREE.Color('#ffc860'), { speed: 8.5, life: 0.6, size: 0.24, drag: 2.4 });
  shake(0.45);
}

/** Plays a skill. The timings follow the delays the server uses, so blows and light land together. */
export function perform(stage: Stage, a: Actor, id: string, x: number, z: number, targets: Actor[]) {
  const { fx, vol, shake, hurry } = stage, p = fx.particles, col = SKILLS[id]?.color ?? '#ffffff', color = new THREE.Color(col), t0 = targets[0];
  if (t0) a.face(t0.x, t0.z);
  else if (id === 'wave' || id === 'pierce' || id === 'cleave' || id === 'fan' || id === 'rend') a.face(x, z);
  const f = a.facing, ahead = (d: number, turn = 0) => [a.x + Math.sin(f + turn) * d, a.z + Math.cos(f + turn) * d] as const;

  switch (id) {
    // ---------------------------------------------------------------- knights
    case 'spin':
      a.play('spin'); audio.slash(vol); hurry(170, () => audio.slash(vol));
      fx.spin(a.x, a.z, col);
      fx.flash(a.x, 1.4, a.z, col, 60, 0.4);
      p.burst(a.x, 1, a.z, 26, color, { speed: 6, life: 0.4, size: 0.16, drag: 2 });
      return;
    case 'slam':
      a.play('slam'); audio.slam(vol);
      hurry(310, () => {
        fx.shock(a.x, a.z, 5.2, col); fx.shock(a.x, a.z, 3.2, '#fff0d0', 0.35); fx.crack(a.x, a.z, 4.6, '#ff4a12'); fx.flash(a.x, 1.2, a.z, '#ff8a3a', 130, 0.7);
        p.burst(a.x, 0.2, a.z, 44, color, { speed: 5.5, life: 0.75, size: 0.22, up: 3, g: 11 });
        shake(0.4);
      });
      return;
    case 'lunge': {
      const fromX = a.group.position.x, fromZ = a.group.position.z, d = Math.hypot(x - fromX, z - fromZ);
      a.play('thrust'); audio.dash(vol);
      fx.lance(fromX, 0.95, fromZ, x, z, 0.55, col, 0.34);
      for (let i = 0; i < d * 5; i++) { const k = Math.random(); p.emit({ x: fromX + (x - fromX) * k + rnd(-0.3, 0.3), y: rnd(0.05, 1.6), z: fromZ + (z - fromZ) * k + rnd(-0.3, 0.3), vy: 0.6, life: rnd(0.25, 0.6), size: 0.16, color }); }
      hurry(150, () => {
        const [tx, tz] = t0 ? [t0.x, t0.z] : ahead(1.4);
        audio.slash(vol);
        fx.slash(a.x, a.z, a.facing, '#fff2d0', 1.05);
        fx.shock(tx, tz, 1.8, col, 0.3);
        fx.flash(tx, 1.3, tz, col, 80, 0.3);
        p.burst(tx, 1, tz, 18, color, { speed: 5, life: 0.35, size: 0.18 });
      });
      return;
    }
    case 'cleave':
      a.play('swing'); audio.slash(vol); hurry(130, () => audio.slash(vol));
      hurry(150, () => {
        fx.slash(a.x, a.z, a.facing, '#ffc08a', 1.3);
        fx.arc(a.x, a.z, a.facing, 1.5, 4.7, col, 0.42);
        hurry(60, () => fx.arc(a.x, a.z, a.facing, 1.2, 3.7, '#ffb070', 0.36, 1.15));
        fx.flash(a.x, 1.3, a.z, col, 55, 0.4);
        for (let i = 0; i < 34; i++) { const [px, pz] = ahead(rnd(1.4, 4), rnd(-1.15, 1.15)); p.emit({ x: px, y: rnd(0.5, 1.4), z: pz, vx: (px - a.x) * 0.9, vz: (pz - a.z) * 0.9, vy: rnd(0, 1.6), g: 5, life: rnd(0.25, 0.55), size: 0.19, color }); }
      });
      return;
    case 'fang':
      a.play('rise'); audio.slash(vol);
      hurry(200, () => {
        const [tx, tz] = t0 ? [t0.x, t0.z] : ahead(1.5);
        fx.crescent(tx, tz, a.facing, col, 1.15);
        fx.beam(tx, tz, 0.8, 4.4, col, 0.5);
        fx.shock(tx, tz, 2.1, col, 0.35);
        fx.flash(tx, 1.6, tz, col, 60, 0.4);
        audio.hit(vol);
        for (let i = 0; i < 26; i++) p.emit({ x: tx + rnd(-0.4, 0.4), y: rnd(0.1, 0.6), z: tz + rnd(-0.4, 0.4), vx: rnd(-1, 1), vz: rnd(-1, 1), vy: rnd(4, 9), g: 9, life: rnd(0.5, 0.9), size: 0.2, color });
      });
      return;
    case 'thrust':
      a.play('thrust'); audio.dash(vol);
      hurry(210, () => {
        const [tx, tz] = t0 ? [t0.x, t0.z] : ahead(2.4), [ex, ez] = [a.x + (tx - a.x) * 2.1, a.z + (tz - a.z) * 2.1];
        fx.lance(a.x, 1.15, a.z, ex, ez, 0.42, col, 0.4);
        fx.lance(a.x, 1.15, a.z, ex, ez, 0.16, '#ffffff', 0.3);
        fx.ring(tx, tz, 0.2, 1.7, 1.1, 1.1, col, 0.4);
        fx.crack(tx, tz, 1.7, col, 1.2);
        fx.flash(tx, 1.2, tz, col, 60, 0.4);
        audio.pierce(vol);
        // Splinters of armour, thrown out of the back.
        for (let i = 0; i < 26; i++) p.emit({ x: tx, y: 1.1, z: tz, vx: (tx - a.x) * rnd(1, 3.6) + rnd(-2, 2), vz: (tz - a.z) * rnd(1, 3.6) + rnd(-2, 2), vy: rnd(0, 4), g: 12, life: rnd(0.4, 0.8), size: 0.17, color: i % 3 ? color : ICE });
      });
      return;
    case 'quake':
      a.play('slam'); audio.quake(vol);
      fx.rune(a.x, a.z, 2.4, col, 0.55);
      hurry(410, () => {
        const ox = a.x, oz = a.z;
        shake(0.75);
        fx.flash(ox, 1.4, oz, '#ff7a2a', 130, 0.9);
        fx.crack(ox, oz, 6.8, '#ff5a14', 2.8);
        fx.crack(ox, oz, 4.2, '#ffb050', 1.6);
        fx.flames(ox, oz, 0.6, 6, 1.1, col, 0.75);
        [0, 90, 180].forEach((ms, i) => hurry(ms, () => fx.shock(ox, oz, 3.4 + i * 1.7, i ? col : '#fff0d0', 0.6)));
        for (let r = 0; r < 2; r++) hurry(r * 130, () => {
          for (let i = 0; i < 7 + r * 4; i++) { const q = (i / (7 + r * 4)) * 6.283 + rnd(-0.2, 0.2), d = (r ? 5 : 2.7) + rnd(-0.4, 0.4); fx.spike(ox + Math.cos(q) * d, oz + Math.sin(q) * d, rnd(1, 1.9), '#e8641c', 0.9, q); }
        });
        p.burst(ox, 0.3, oz, 70, EMBER, { speed: 8, life: 0.9, size: 0.26, up: 4, g: 12 });
        p.burst(ox, 0.2, oz, 40, DUST, { speed: 6.5, life: 1.2, size: 0.5, up: 1.4, drag: 2.5 });
      });
      return;
    case 'winter':
      a.play('slam'); audio.slam(vol);
      fx.lance(a.x, 0.25, a.z, x, z, 0.5, col, 0.4);
      hurry(320, () => {
        audio.frost(vol); audio.shatter(vol);
        iceField(stage, x, z, 4, 15, col);
        shake(0.35);
      });
      return;
    case 'tempest': {
      // Four turns of the blade, each with its own ring of torn air, and a last blow that throws everything outward.
      audio.wind(vol);
      fx.rune(a.x, a.z, 3.4, col, 1.3);
      for (let i = 0; i < 2; i++) hurry(i * 480, () => a.play('spin'));
      for (let i = 0; i < 4; i++) hurry(140 + i * 240, () => {
        audio.slash(vol);
        fx.spin(a.x, a.z, i % 2 ? '#c8a878' : '#c8641c');
        for (const s of [0, 1]) fx.arc(a.x, a.z, a.facing + i * 1.4 + s * Math.PI, 1.4, 5.4, s ? '#b86a24' : '#c84a14', 0.4, 0.6 + i * 0.22);
        fx.ring(a.x, a.z, 1, 5, 0.2, 0.7 + i * 0.35, '#b8742c', 0.4);
        for (let n = 0; n < 26; n++) { const o = rnd(0, 6.283), d = rnd(1.4, 4.6); p.emit({ x: a.x + Math.cos(o) * d, y: rnd(0.1, 1.2), z: a.z + Math.sin(o) * d, vx: -Math.sin(o) * 8, vz: Math.cos(o) * 8, vy: rnd(0.6, 3), life: rnd(0.3, 0.6), size: n % 4 ? 0.17 : 0.4, drag: 1.5, color: n % 4 ? color : DUST }); }
        shake(0.12);
      });
      hurry(900, () => {
        audio.slam(vol); shake(0.4);
        fx.shock(a.x, a.z, 6.2, col, 0.6); fx.shock(a.x, a.z, 4, '#fff0d0', 0.4);
        fx.crack(a.x, a.z, 5, '#ff8a2a', 1.4);
        fx.flash(a.x, 1.5, a.z, '#ffb050', 100, 0.6);
        p.burst(a.x, 0.6, a.z, 60, color, { speed: 9, life: 0.7, size: 0.2, up: 2, g: 8 });
      });
      return;
    }

    // ---------------------------------------------------------------- riftblades
    case 'rend':
      a.play('swing'); audio.slash(vol); hurry(110, () => audio.wave(vol * 0.7));
      hurry(150, () => {
        fx.slash(a.x, a.z, a.facing, '#d8fff6', 1.25);
        fx.arc(a.x, a.z, a.facing, 1.4, 6.6, col, 0.46);
        hurry(50, () => fx.arc(a.x, a.z, a.facing, 1.1, 5.4, '#1f8f86', 0.42, 0.55));
        // The ground splits where the edge went by.
        for (const q of [-0.4, 0, 0.4]) { const [ex, ez] = ahead(6.2, q), [sx, sz] = ahead(1.2, q); fx.lance(sx, 0.12, sz, ex, ez, 0.22, col, 0.55); }
        fx.flash(a.x, 1.3, a.z, col, 60, 0.4);
        for (let i = 0; i < 40; i++) { const q = rnd(-0.72, 0.72), [px, pz] = ahead(rnd(1.4, 6), q); p.emit({ x: px, y: rnd(0.1, 1.3), z: pz, vx: (px - a.x) * 0.8, vz: (pz - a.z) * 0.8, vy: rnd(0, 1.8), g: 4, life: rnd(0.25, 0.6), size: 0.18, color }); }
      });
      return;
    case 'brand':
      a.play('thrust'); audio.dash(vol); audio.fire(vol * 0.6);
      hurry(210, () => {
        const [tx, tz] = t0 ? [t0.x, t0.z] : ahead(2.2);
        audio.pierce(vol); shake(0.15);
        fx.lance(a.x, 1.1, a.z, a.x + (tx - a.x) * 1.7, a.z + (tz - a.z) * 1.7, 0.4, col, 0.4);
        fx.lance(a.x, 1.1, a.z, tx, tz, 0.14, '#fff0c8', 0.3);
        fx.rune(tx, tz, 1.7, col, 1.3);
        fx.flame(tx, tz, 2.3, col, 0.8);
        for (let i = 0; i < 4; i++) hurry(120 + i * 110, () => { const [px, pz] = inside(tx, tz, 0.7); fx.flame(px, pz, rnd(0.8, 1.4), col, rnd(0.5, 0.9)); });
        fx.shock(tx, tz, 2.1, col, 0.4);
        fx.flash(tx, 1.3, tz, '#ff8a3a', 90, 0.6);
        p.burst(tx, 1.1, tz, 34, EMBER, { speed: 5.5, life: 0.7, size: 0.2, up: 2, g: 7 });
      });
      return;

    // ---------------------------------------------------------------- warlocks
    case 'nova': {
      // A second of gathering, while light falls inward, then a star goes out.
      a.play('buff'); audio.vortex(vol);
      fx.rune(a.x, a.z, 8.4, '#5a78d8', 1.3);
      hurry(420, () => fx.rune(a.x, a.z, 4.6, col, 0.8));
      for (let i = 0; i < 12; i++) hurry(i * 45, () => {
        const q = i * 2.4, d = rnd(5, 8), turn = i % 2 ? 1 : -1;
        fx.wisp((k, out) => { const e = k * k, r = d * (1 - e) + 0.2, o = q + turn * k * 2.4; out.set(a.x + Math.cos(o) * r, 0.5 + 2 * e + Math.sin(k * 9 + i) * 0.1, a.z + Math.sin(o) * r); }, i % 3 ? '#7c9cff' : '#e8f0ff', rnd(0.5, 0.85), 0.8);
      });
      for (let i = 0; i < 50; i++) hurry(Math.random() * 780, () => { const o = rnd(0, 6.283), r = rnd(3, 7); p.emit({ x: a.x + Math.cos(o) * r, y: rnd(0.1, 3), z: a.z + Math.sin(o) * r, vx: -Math.cos(o) * r * 3.4, vz: -Math.sin(o) * r * 3.4, life: 0.28, size: 0.2, color }); });
      fx.flash(a.x, 2.4, a.z, '#6a88ff', 45, 1);
      hurry(1000, () => {
        const ox = a.x, oz = a.z;
        audio.shatter(vol); audio.quake(vol); shake(0.8);
        fx.beam(ox, oz, 1.5, 12, '#7c9cff', 0.7); fx.beam(ox, oz, 0.5, 14, '#dfe8ff', 0.5);
        fx.flames(ox, oz, 0.8, 8.4, 2.6, '#4a64e0', 0.8);
        [0, 80, 170].forEach((ms, i) => hurry(ms, () => { fx.shock(ox, oz, 9.2 - i * 1.6, i ? '#6a88ff' : '#e8f0ff', 0.75); fx.ring(ox, oz, 0.6, 8.6 - i * 1.4, 0.8 + i * 0.9, 0.3, i ? '#6a88ff' : col, 0.65); }));
        fx.crack(ox, oz, 7.4, '#5a78ff', 2);
        fx.flash(ox, 2.2, oz, '#9ab4ff', 170, 0.9);
        for (let i = 0; i < 14; i++) { const q = (i / 14) * 6.283 + rnd(-0.1, 0.1), far = rnd(6.5, 9); fx.wisp((k, out) => { const e = 1 - (1 - k) ** 2; out.set(ox + Math.cos(q) * far * e, 1.6 + Math.sin(k * Math.PI) * 1.2 - k * 1.3, oz + Math.sin(q) * far * e); }, i % 3 ? '#8aa8ff' : '#ffffff', rnd(0.5, 0.9), rnd(0.5, 0.75)); }
        p.burst(ox, 1.2, oz, 110, color, { speed: 12, life: 0.9, size: 0.24, drag: 2 });
      });
      return;
    }
    case 'vortex':
      a.play('cast'); audio.vortex(vol);
      fx.vortex(x, z, 4.4, col);
      fx.flash(x, 1.3, z, col, 90, 1.4);
      for (let i = 0; i < 46; i++) {
        const o = Math.random() * 6.28, r = 2 + Math.random() * 2.4;
        p.emit({ x: x + Math.cos(o) * r, y: 0.1 + Math.random() * 1.6, z: z + Math.sin(o) * r, vx: -Math.cos(o) * r * 0.9 - Math.sin(o) * 3, vz: -Math.sin(o) * r * 0.9 + Math.cos(o) * 3, vy: 0.5, life: 0.7 + Math.random() * 0.7, size: 0.24, color });
      }
      return;
    case 'bolt':
      a.play('cast'); audio.thunder(vol);
      hurry(60, () => {
        let from = a.weaponPoint(1);
        targets.forEach((t, i) => {
          const to = chest(t);
          if (i === 0) fx.bolt(new THREE.Vector3(t.x - 1.5, 11, t.z - 1.5), to, '#cfe6ff', 0.6);
          fx.bolt(from, to, col, i ? 0.24 : 0.36);
          if (i === 0) fx.flash(to.x, 2.2, to.z, '#a8ccff', 220, 0.35);
          p.burst(to.x, to.y, to.z, 18, color, { speed: 5, life: 0.35, size: 0.18 });
          fx.shock(t.x, t.z, 1.7, col, 0.3);
          from = to;
        });
      });
      return;
    case 'wave':
      a.play('cast'); audio.wave(vol);
      hurry(60, () => {
        fx.wall(a.x, a.z, x, z, 1.6, 2.1, col, 0.62);
        fx.wall(a.x, a.z, x, z, 1.15, 1.4, '#3a9aff', 0.52);
        fx.flash(a.x, 1.2, a.z, col, 60, 0.5);
        for (let i = 0; i < 9; i++) hurry(i * 45, () => {
          const k = (i + 1) / 9, px = a.x + (x - a.x) * k, pz = a.z + (z - a.z) * k;
          p.burst(px, 0.4, pz, 6, color, { speed: 3, life: 0.5, size: 0.2, up: 1.2 });
          if (i % 3 === 1) fx.shock(px, pz, 1.5, col, 0.35);
        });
      });
      return;
    case 'venom':
      a.play('cast'); audio.cast(vol);
      hurry(60, () => fx.projectile('orb', a.weaponPoint(1), () => v.set(x, 0.6, z), col, 0.55, 0.2, () => {
        audio.poison(vol);
        fx.mist(x, z, 3, 1.5, col, 1.7);
        fx.mist(x, z, 1.9, 1.9, '#c8ff6a', 1.2);
        fx.shock(x, z, 3, col, 0.5);
        fx.flash(x, 1, z, col, 55, 1.1);
        for (let i = 0; i < 40; i++) { const [px, pz] = inside(x, z, 2.7); hurry(Math.random() * 1000, () => p.emit({ x: px, y: 0.1, z: pz, vy: rnd(0.6, 1.8), life: rnd(0.5, 1), size: rnd(0.12, 0.3), color })); }
      }));
      return;
    case 'blink': {
      audio.blink(vol);
      for (const [bx, bz] of [[a.group.position.x, a.group.position.z], [x, z]]) {
        fx.beam(bx, bz, 0.75, 4.6, col, 0.55);
        fx.shock(bx, bz, 2, col, 0.4);
        fx.rune(bx, bz, 1.5, col, 0.7);
        for (let i = 0; i < 28; i++) { const o = i * 0.45; p.emit({ x: bx + Math.cos(o) * 0.55, y: i * 0.075, z: bz + Math.sin(o) * 0.55, vy: 1.2, life: rnd(0.35, 0.8), size: 0.17, color }); }
      }
      fx.flash(x, 1.4, z, col, 90, 0.5);
      return;
    }
    case 'meteor':
      a.play('cast'); audio.cast(vol); audio.fire(vol * 0.7);
      fx.rune(x, z, 3.2, col, 0.85);
      hurry(60, () => fx.fall('fireball', x - 5, 13, z - 5, x, z, 1.7, col, 0.52, (q) => {
        fx.flame(q.x, q.z, 1.7, col, 0.24, q.y - 0.5);
        for (let i = 0; i < 5; i++) p.emit({ x: q.x + rnd(-0.4, 0.4), y: q.y + rnd(-0.2, 0.5), z: q.z + rnd(-0.4, 0.4), vx: rnd(-0.6, 0.6), vz: rnd(-0.6, 0.6), vy: rnd(0, 1.4), life: rnd(0.3, 0.7), size: rnd(0.35, 0.75), color: i ? color : EMBER });
      }, () => {
        audio.quake(vol); shake(0.5);
        fx.shock(x, z, 4, '#ffd08a', 0.5); fx.shock(x, z, 3, col, 0.7);
        fx.crack(x, z, 3.2, '#ff5a14', 2.2);
        fx.flames(x, z, 0.5, 3, 1.5, col, 0.7);
        fx.flash(x, 1.5, z, '#ff8a3a', 130, 0.8);
        for (let i = 0; i < 5; i++) { const [px, pz] = inside(x, z, 2.2); fx.flame(px, pz, rnd(0.9, 1.6), col, rnd(0.6, 1.1)); }
        p.burst(x, 0.4, z, 60, EMBER, { speed: 7, life: 0.9, size: 0.28, up: 4.5, g: 12 });
        p.burst(x, 0.3, z, 22, DUST, { speed: 4, life: 1.3, size: 0.6, up: 1.2, drag: 2 });
      }));
      return;
    case 'spirits':
      a.play('buff'); audio.spirits(vol);
      fx.rune(a.x, a.z, 2.4, col, 1.6);
      fx.flash(a.x, 1.6, a.z, col, 80, 1.7);
      fx.beam(a.x, a.z, 0.9, 5, col, 0.8);
      for (let w = 0; w < 4; w++) hurry(60 + w * 330, () => {
        const ox = a.x, oz = a.z, n = 5;
        for (let i = 0; i < n; i++) {
          const q = (i / n) * 6.283 + w * 0.7, turn = (i + w) % 2 ? 1 : -1, far = rnd(5.4, 7.4), lift = rnd(0.7, 1.7);
          fx.wisp((k, out) => { const d = Math.sin(k * Math.PI) * far + 0.3, o = q + turn * k * 2.5; out.set(ox + Math.cos(o) * d, 0.6 + lift * Math.sin(k * Math.PI) + Math.sin(k * 14 + i) * 0.14, oz + Math.sin(o) * d); }, i % 2 ? col : '#5ad8ff', rnd(0.9, 1.25), 1.15);
        }
      });
      return;
    case 'inferno':
      a.play('buff'); audio.fire(vol);
      fx.rune(a.x, a.z, 5.8, col, 1.1);
      for (let i = 0; i < 30; i++) { const o = Math.random() * 6.28, r = rnd(2, 5); p.emit({ x: a.x + Math.cos(o) * r, y: 0.1, z: a.z + Math.sin(o) * r, vx: -Math.cos(o) * r * 1.9, vz: -Math.sin(o) * r * 1.9, vy: 0.7, life: 0.42, size: 0.26, color }); }
      hurry(400, () => {
        const ox = a.x, oz = a.z;
        audio.quake(vol); shake(0.45);
        fx.flames(ox, oz, 0.8, 5.8, 2.5, col, 0.95);
        fx.flames(ox, oz, 0.5, 3.8, 1.7, '#ffb04a', 0.8);
        fx.shock(ox, oz, 6.6, col, 0.6);
        fx.crack(ox, oz, 5.6, '#ff4a10', 2);
        fx.flash(ox, 1.8, oz, '#ff7a2a', 130, 1);
        for (let i = 0; i < 12; i++) { const q = (i / 12) * 6.283, d = i % 2 ? 4.9 : 3.1; hurry(i % 2 ? 170 : 60, () => fx.flame(ox + Math.cos(q) * d, oz + Math.sin(q) * d, rnd(1.3, 2.1), col, rnd(0.7, 1.05))); }
        p.burst(ox, 0.4, oz, 90, EMBER, { speed: 8, life: 1, size: 0.3, up: 4, g: 5 });
      });
      return;
    case 'blizzard':
      a.play('cast'); audio.frost(vol); audio.wind(vol);
      fx.rune(x, z, 5, col, 2.2);
      fx.mist(x, z, 5, 1.6, '#8ac8ff', 2.3);
      fx.flash(x, 2, z, '#8accff', 50, 2.2);
      for (let w = 0; w < 5; w++) hurry(20 + w * 400, () => {
        for (let i = 0; i < 6; i++) {
          const [px, pz] = inside(x, z, 4.7);
          hurry(Math.random() * 180, () => fx.fall('ice', px - 1.6, 10, pz - 1.6, px, pz, rnd(1, 1.7), '#7cc8ff', 0.3, undefined, () => {
            fx.spike(px, pz, rnd(0.7, 1.4), '#7cc8ff', 0.7);
            fx.shock(px, pz, 1.1, col, 0.3);
            p.burst(px, 0.2, pz, 7, ICE, { speed: 3.4, life: 0.5, size: 0.16, up: 2, g: 9 });
          }));
        }
        for (let i = 0; i < 22; i++) { const [px, pz] = inside(x, z, 5); p.emit({ x: px - 1, y: rnd(3, 6), z: pz - 1, vx: 1.6, vz: 1.6, vy: -5, life: rnd(0.5, 1), size: 0.13, color: ICE }); }
        hurry(200, () => audio.shatter(vol * 0.6));
      });
      return;

    // ---------------------------------------------------------------- rangers
    case 'triple':
      a.play('shoot'); audio.bow(vol);
      hurry(90, () => targets.concat(targets.length < 3 && t0 ? [t0, t0] : []).slice(0, 3).forEach((t, i) => hurry(i * 35, () => shoot(fx, a, t, 'arrow', col, 1))));
      return;
    case 'flock':
      a.play('shoot'); audio.bow(vol); audio.spirits(vol * 0.7);
      fx.rune(a.x, a.z, 2.2, col, 0.7);
      hurry(60, () => {
        const from = a.weaponPoint(0.5);
        fx.flash(from.x, 2, from.z, col, 60, 0.6);
        // The birds leave on both sides of the hero, then close in from wherever they please.
        targets.forEach((t, i) => {
          const side = i % 2 ? 1 : -1, wide = 1.6 + (i >> 1) * 0.9, up = 1.4 + (i % 3) * 0.8, sx = Math.cos(f) * side * wide, sz = -Math.sin(f) * side * wide;
          fx.wisp((k, out) => {
            const swell = Math.sin(k * Math.PI);
            out.set(from.x + (t.x - from.x) * k + sx * swell, from.y + (t.heart - from.y) * k + up * swell + Math.sin(k * 22) * 0.1, from.z + (t.z - from.z) * k + sz * swell);
          }, i % 2 ? '#a8c8d8' : '#4a9ad0', 0.95, 0.28 + i * 0.07);
          hurry(280 + i * 70, () => {
            fx.shock(t.x, t.z, 1.4, col, 0.3); fx.beam(t.x, t.z, 0.35, 2.6, '#5aa8d8', 0.3); audio.hit(vol * 0.5);
            for (let n = 0; n < 12; n++) p.emit({ x: t.x, y: t.heart, z: t.z, vx: rnd(-2.4, 2.4), vz: rnd(-2.4, 2.4), vy: rnd(0.5, 2.8), g: 2.2, drag: 1.6, life: rnd(0.4, 0.9), size: 0.19, color: n % 3 ? color : ICE });
          });
        });
      });
      return;
    case 'frost':
      a.play('shoot'); audio.bow(vol); audio.frost(vol);
      hurry(80, () => {
        if (t0) shoot(fx, a, t0, 'arrow', col, 1.25, 0.19, () => {
          fx.shock(t0.x, t0.z, 2, col, 0.5); fx.flash(t0.x, 1, t0.z, col, 45, 0.5);
          for (let i = 0; i < 4; i++) fx.spike(t0.x + rnd(-0.6, 0.6), t0.z + rnd(-0.6, 0.6), rnd(0.5, 0.9), col, 0.8);
          p.burst(t0.x, 0.9, t0.z, 26, color, { speed: 2.4, life: 0.8, size: 0.2, g: 3 });
        });
      });
      return;
    case 'pierce':
      a.play('shoot'); audio.bow(vol); audio.pierce(vol);
      hurry(110, () => {
        fx.projectile('arrow', a.weaponPoint(0.5), () => v.set(x, 1.1, z), col, 1.8, 0.24);
        fx.lance(a.x, 1.1, a.z, x, z, 0.3, col, 0.5);
        for (let i = 1; i < 4; i++) hurry(i * 55, () => fx.halo(a.x + ((x - a.x) * i) / 4, 1.1, a.z + ((z - a.z) * i) / 4, a.facing, 0.9 - i * 0.12, col, 0.35));
        fx.flash(a.x + (x - a.x) * 0.3, 1.2, a.z + (z - a.z) * 0.3, col, 60, 0.35);
      });
      return;
    case 'rain':
      a.play('shoot'); audio.bow(vol);
      hurry(100, () => { for (let i = 0; i < 4; i++) { const from = a.weaponPoint(0.5); fx.projectile('arrow', from, () => v.set(from.x + (x - a.x) * 0.25 + rnd(-0.6, 0.6), 11, from.z + (z - a.z) * 0.25 + rnd(-0.6, 0.6)), col, 1, 0.26); } });
      fx.rune(x, z, 4, col, 1.6);
      for (let w = 0; w < 4; w++) hurry(230 + w * 260, () => {
        audio.bow(vol * 0.6);
        for (let i = 0; i < 9; i++) {
          const [px, pz] = inside(x, z, 3.8);
          hurry(Math.random() * 150, () => fx.fall('arrow', px - 2.2, 10, pz - 2.2, px, pz, 1.15, col, 0.18, undefined, () => {
            fx.shock(px, pz, 0.8, col, 0.28);
            p.burst(px, 0.15, pz, 4, color, { speed: 2.4, life: 0.4, size: 0.14, up: 1.5, g: 6 });
          }));
        }
        fx.flash(x, 1.6, z, col, 45, 0.25);
      });
      return;
    case 'fan':
      a.play('shoot'); audio.bow(vol); hurry(60, () => audio.bow(vol));
      hurry(130, () => {
        for (let i = -2; i <= 2; i++) {
          const q = i * 0.27, [ex, ez] = ahead(10, q);
          fx.projectile('arrow', a.weaponPoint(0.5), () => v.set(ex, 1, ez), col, 1.35, 0.3);
          fx.lance(a.x, 1.05, a.z, ex, ez, 0.15, col, 0.45);
        }
        fx.slash(a.x, a.z, a.facing, col, 0.9);
        fx.flash(a.x, 1.3, a.z, col, 80, 0.4);
      });
      return;
    case 'moonfall':
      a.play('shoot'); audio.bow(vol); audio.ding();
      for (let i = 0; i < 20; i++) { const o = Math.random() * 6.28, r = rnd(0.8, 1.8); p.emit({ x: a.x + Math.cos(o) * r, y: rnd(0.6, 2), z: a.z + Math.sin(o) * r, vx: -Math.cos(o) * r * 3, vz: -Math.sin(o) * r * 3, life: 0.3, size: 0.2, color }); }
      hurry(170, () => {
        if (!t0) return;
        shoot(fx, a, t0, 'arrow', col, 2.1, 0.18, () => {
          const { x: tx, z: tz } = t0;
          audio.shatter(vol); audio.thunder(vol * 0.7); shake(0.35);
          fx.beam(tx, tz, 1.1, 11, '#7f9cff', 0.8); fx.beam(tx, tz, 0.35, 13, col, 0.6);
          fx.shock(tx, tz, 3.8, '#8ea8ff', 0.6); fx.ring(tx, tz, 0.3, 3.2, 1, 1, '#a8bcff', 0.5);
          fx.rune(tx, tz, 2.8, '#8ea8ff', 1);
          fx.flash(tx, 2, tz, '#b8ccff', 100, 0.6);
          p.burst(tx, 1.1, tz, 54, color, { speed: 6.5, life: 0.8, size: 0.24, drag: 1.8 });
        });
      });
      return;
    case 'call':
      a.play('buff'); audio.howl(vol);
      fx.rune(x, z, 2, col, 1.3);
      fx.beam(x, z, 1.1, 5, col, 1);
      fx.mist(x, z, 1.9, 1.7, col, 1.2);
      fx.flash(x, 1.4, z, col, 90, 0.9);
      p.burst(x, 0.9, z, 44, ICE, { speed: 3.4, life: 1, size: 0.24, up: 1.6, drag: 1.4 });
      return;

    // ---------------------------------------------------------------- songs, shouts and shields
    default: {
      const lasting = id === 'vigor' || id === 'ward' || id === 'might';
      a.play('buff');
      if (id === 'heal' || id === 'ward' || id === 'might') audio.song(vol, id === 'might' ? 0.75 : id === 'ward' ? 1 : 1.25); else audio.buff(vol);
      fx.rune(a.x, a.z, id === 'heal' ? 7 : lasting ? 3 : 2.2, col, 1.1);
      fx.beam(a.x, a.z, 0.9, 4.5, col, 0.9);
      fx.flash(a.x, 1.6, a.z, col, 60, 0.9);
      if (lasting) {
        // The song goes out as far as it can be heard.
        for (let i = 0; i < 3; i++) hurry(i * 150, () => fx.ring(a.x, a.z, 0.6, 9 - i * 1.4, 0.35 + i * 0.4, 0.2, col, 0.8));
        for (let i = 0; i < 36; i++) { const o = (i / 36) * 6.283; p.emit({ x: a.x + Math.cos(o) * 0.5, y: 0.7, z: a.z + Math.sin(o) * 0.5, vx: Math.cos(o) * 9, vz: Math.sin(o) * 9, vy: 0.5, life: 0.8, size: 0.2, drag: 1, color }); }
      }
    }
  }
}

function iceField({ fx, hurry }: Stage, x: number, z: number, r: number, n: number, col: string) {
  fx.shock(x, z, r * 1.15, col, 0.6);
  fx.mist(x, z, r, 1.1, col, 1.3);
  fx.flash(x, 1.4, z, '#8accff', 80, 0.9);
  for (let i = 0; i < n; i++) {
    const [px, pz] = inside(x, z, r - 0.4);
    hurry(Math.random() * 130, () => fx.spike(px, pz, rnd(1, 2.3), '#6cbcff', rnd(0.9, 1.3)));
  }
  fx.particles.burst(x, 0.4, z, 60, ICE, { speed: 6, life: 0.9, size: 0.2, up: 3.4, g: 9 });
}

/** A trial is behind somebody. The second one, which brings the new class, is seen across the whole town. */
export function rise({ fx, vol, shake, hurry }: Stage, a: Actor, grown: boolean) {
  const p = fx.particles, { x, z } = a, main = grown ? '#ffd890' : '#9fd8c8', color = new THREE.Color(main);
  a.play('buff'); audio.song(vol, grown ? 0.75 : 1.1);
  fx.rune(x, z, grown ? 4.6 : 2.6, main, grown ? 2.4 : 1.4);
  fx.beam(x, z, 0.9, grown ? 9 : 5, main, grown ? 1.8 : 1);
  for (let i = 0; i < (grown ? 6 : 2); i++) hurry(i * 210, () => fx.ring(x, z, 1.6 - i * 0.12, 0.9, 0.1, 2.9, i % 2 ? '#fff4d8' : main, 0.8));
  if (!grown) return;
  for (let i = 0; i < 8; i++) hurry(i * 110, () => { const q = i * 0.785; fx.wisp((k, out) => { const o = q + k * 5.5, r = 2.6 * (1 - k * 0.8); out.set(x + Math.cos(o) * r, 0.2 + k * 3.8, z + Math.sin(o) * r); }, i % 2 ? main : '#ffffff', 0.7, 1.1); });
  hurry(1250, () => {
    audio.combo(vol); shake(0.4);
    fx.beam(x, z, 1.6, 15, main, 1.1); fx.beam(x, z, 0.5, 17, '#fff8e8', 0.9);
    fx.shock(x, z, 7, main, 0.9); fx.shock(x, z, 4, '#fff8e8', 0.6);
    fx.flash(x, 2.4, z, main, 150, 1.2);
    p.burst(x, 1.4, z, 90, color, { speed: 7, life: 1.5, size: 0.24, up: 3, g: 2.5, drag: 1.4 });
  });
}

/** Marks what a song or shout has reached. */
export function blessed(fx: Fx, a: Actor, color: string) {
  fx.beam(a.x, a.z, 0.7, 3.6, color, 0.8);
  fx.ring(a.x, a.z, 0.9, 0.6, 0.1, 2.1, color, 0.8);
}

const REAR = new THREE.Color('#ffd9a0');
/** A marked place, and what comes down on it when the time is up. */
export function doom(stage: Stage, a: Actor, x: number, z: number, r: number, ms: number, hue: string) {
  const { fx, vol, shake, hurry } = stage, p = fx.particles, color = new THREE.Color(hue), model = a.mob?.model, fire = (a.flags & F.ALOFT) !== 0, own = Math.hypot(a.x - x, a.z - z) < 1;
  fx.mark(x, z, r, hue, ms / 1000);
  if (fire) {
    // It breathes as it passes: a gout of fire from the jaws to the mark, on time.
    audio.roar(vol * 0.8);
    hurry(ms - 460, () => {
      if (a.dead) return;
      const f = a.facing, k = 1.05 * a.scale, x0 = a.x + Math.sin(f) * k, z0 = a.z + Math.cos(f) * k, y0 = a.heart + 0.5;
      audio.fire(vol);
      for (let i = 0; i < 4; i++) hurry(i * 55, () => fx.fall('fireball', x0, y0, z0, x + rnd(-0.8, 0.8), z + rnd(-0.8, 0.8), rnd(0.5, 0.9), i % 2 ? '#ffb040' : hue, 0.3, (q) => { p.emit({ x: q.x, y: q.y, z: q.z, vy: 0.5, life: 0.5, size: 0.6, color: i % 2 ? EMBER : color }); }));
    });
  } else {
    a.play('buff');
    if (!own) a.face(x, z);
    hurry(Math.max(0, ms - 335), () => { if (!a.dead) a.play(own ? 'slam' : 'smash'); });
  }
  hurry(ms, () => {
    if (a.dead) return;
    audio.slam(vol);
    fx.shock(x, z, r * 1.25, hue, 0.6);
    fx.crack(x, z, r * 1.05, hue, 2);
    fx.flash(x, 1.2, z, hue, 90, 0.5);
    p.burst(x, 0.3, z, 34, color, { speed: 4.5, life: 0.8, size: 0.24, up: 3.2, g: 9 });
    if (model === 'queen') for (let i = 0; i < 9; i++) { const [px, pz] = inside(x, z, r * 0.85); fx.spike(px, pz, rnd(0.9, 1.9), '#a8e4ff', rnd(0.8, 1.2), Math.atan2(pz - z, px - x)); }
    else if (model === 'hydra' || model === 'wraith') { fx.mist(x, z, r * 1.1, 1.7, hue, 1.1); fx.ring(x, z, 0.4, r * 1.1, 0.2, 1.3, hue, 0.6); }
    else if (model === 'treant') for (let i = 0; i < 8; i++) { const [px, pz] = inside(x, z, r * 0.8); fx.spike(px, pz, rnd(0.8, 1.6), '#7a5a2a', rnd(0.9, 1.3), Math.atan2(pz - z, px - x)); }
    else if (model === 'drake' && !fire && a.mob!.skin === 2) fx.bolt(new THREE.Vector3(x + rnd(-2, 2), 11, z + rnd(-2, 2)), new THREE.Vector3(x, 0.1, z), hue, 0.7);
    else {
      fx.flames(x, z, r * 0.3, r * 0.95, 1.9, hue, 0.9);
      for (let i = 0; i < 6; i++) { const [px, pz] = inside(x, z, r * 0.8); fx.flame(px, pz, rnd(0.6, 1.2), i % 2 ? hue : '#ffb040', rnd(0.9, 1.7)); }
    }
    shake(0.34);
  });
}

/** A lord calls, and the ground opens where the answer comes from. */
export function summons({ fx, vol, hurry }: Stage, a: Actor, spots: [number, number][], hue: string) {
  a.play('buff');
  audio.roar(vol);
  fx.ring(a.x, a.z, 0.5, 6, 1.2, 0.3, hue, 0.8);
  spots.forEach(([x, z], i) => hurry(i * 90, () => {
    fx.rune(x, z, 1.5, hue, 1.7);
    fx.crack(x, z, 1.5, hue, 2);
    fx.beam(x, z, 0.75, 4.5, hue, 1.3);
    hurry(700, () => fx.particles.burst(x, 0.2, z, 18, i % 2 ? DUST : REAR, { speed: 2.4, life: 0.7, size: 0.26, up: 2.6, g: 8 }));
  }));
}
