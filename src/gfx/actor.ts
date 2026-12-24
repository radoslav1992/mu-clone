import * as THREE from 'three';
import { ASTRAL_BY_SKU, MOBS, type ClassId, type MobDef } from '../../shared/data';
import { F, type Appearance, type HeroSpawn, type MobSpawn, type Spawn } from '../../shared/protocol';
import { shieldBubble, sigil, type Particles } from './fx';
import { heroGeometry, mobGeometry } from './models';
import { B, P, Rig, glowColor, rigMaterial } from './rig';
import { Wings } from './wings';

export type ActKind = 'swing' | 'shoot' | 'cast' | 'spin' | 'slam' | 'buff' | 'smash';
const ACT_MS: Record<ActKind, number> = { swing: 520, shoot: 480, cast: 560, spin: 560, slam: 700, buff: 700, smash: 850 };

/** Piecewise-linear keyframes with eased segments. */
function kf(k: number, keys: [number, number][]) {
  for (let i = 1; i < keys.length; i++) {
    if (k <= keys[i][0]) {
      const [a, va] = keys[i - 1], [b, vb] = keys[i];
      const t = (k - a) / (b - a);
      return va + (vb - va) * t * t * (3 - 2 * t);
    }
  }
  return keys[keys.length - 1][1];
}

const v = new THREE.Vector3(), c = new THREE.Color();

export class Actor {
  id: number;
  hero: HeroSpawn | null;
  mob: MobDef | null;
  name: string;
  level: number;
  group = new THREE.Group();
  rig: Rig;
  scale = 1;
  x: number;
  z: number;
  facing = Math.random() * 6.28;
  hp: number;
  flags: number;
  /** Seconds since death, or -1 while alive. */
  dying = -1;
  /** Screen-space box for picking and labels, refreshed by the overlay. */
  sx = 0; sy = 0; sr = 0; top = 0; seen = false;
  hpShown: number;
  hurtAt = 0;

  private fx = 0; private fz = 0; private tx = 0; private tz = 0; private lt = 1;
  private act: ActKind | null = null;
  private actT = 0;
  private walk = 0;
  private phase = Math.random() * 6;
  private flash = 0;
  private wings: Wings | null = null;
  private aura: THREE.Mesh | null = null;
  private pet: THREE.Group | null = null;
  private bubble: THREE.Mesh | null = null;
  private lookKey = '';
  private spark = 0;
  private up = [0, 0, 0];

  constructor(s: Spawn) {
    this.id = s.id;
    this.x = this.fx = this.tx = s.x;
    this.z = this.fz = this.tz = s.z;
    this.hp = this.hpShown = s.h;
    this.flags = s.f;
    this.level = s.l;
    if (s.k === 'p') {
      this.hero = s;
      this.mob = null;
      this.name = s.n;
      this.rig = new Rig(heroGeometry(s.c, s.a));
    } else {
      this.hero = null;
      this.mob = MOBS[s.m];
      this.name = this.mob.name;
      this.scale = this.mob.scale;
      this.rig = new Rig(mobGeometry(this.mob.model, this.mob.skin));
    }
    this.group.add(this.rig.mesh);
    this.group.scale.setScalar(this.scale);
    this.group.position.set(this.x, 0, this.z);
    if (s.k === 'p') this.dress(s.a);
  }
  get cls(): ClassId | null { return this.hero?.c ?? null; }
  get dead() { return this.dying >= 0 || (this.flags & F.DEAD) !== 0; }

  /** Applies a fresh spawn view: gear, level, and position after a teleport. */
  refresh(s: HeroSpawn | MobSpawn) {
    this.level = s.l;
    this.flags = s.f;
    this.hp = s.h;
    if (!(s.f & F.DEAD)) this.dying = -1;
    if (s.k === 'p') {
      this.hero = s;
      this.dress(s.a);
    }
    if (Math.hypot(s.x - this.x, s.z - this.z) > 5) this.place(s.x, s.z);
  }
  place(x: number, z: number) {
    this.x = this.fx = this.tx = x;
    this.z = this.fz = this.tz = z;
    this.lt = 1;
  }

  private dress(a: Appearance) {
    const key = JSON.stringify(a);
    if (key === this.lookKey) return;
    this.lookKey = key;
    this.rig.setGeometry(heroGeometry(this.cls!, a));
    this.up = [a.weapon?.[1] ?? 0, a.helmet?.[1] ?? 0, a.armor?.[1] ?? 0];
    this.rig.setGlow(this.up[0], this.up[1], this.up[2]);
    if (this.wings?.id !== a.wings) {
      if (this.wings) this.rig.bones[B.torso].remove(this.wings.group);
      this.wings = a.wings ? new Wings(a.wings) : null;
      if (this.wings) this.rig.bones[B.torso].add(this.wings.group);
    }
    if (this.aura) { this.group.remove(this.aura); (this.aura.material as THREE.Material).dispose(); this.aura = null; }
    if (a.aura) this.group.add((this.aura = sigil(ASTRAL_BY_SKU[a.aura]?.color ?? '#ffffff')));
    if (a.pet && !this.pet) this.pet = makeImp();
    if (!a.pet && this.pet) { this.pet.removeFromParent(); this.pet = null; }
  }

  target(x: number, z: number) {
    this.fx = this.x; this.fz = this.z;
    this.tx = x; this.tz = z;
    this.lt = 0;
  }
  play(kind: ActKind) { this.act = kind; this.actT = 0; }
  face(x: number, z: number) { if (Math.hypot(x - this.x, z - this.z) > 0.05) this.facing = Math.atan2(x - this.x, z - this.z); }
  hit() { this.flash = 1; this.hurtAt = performance.now(); }
  die() { if (this.dying < 0) this.dying = 0; }

  /** World position of a point between the grip and the tip of the weapon. */
  weaponPoint(t: number, out = new THREE.Vector3()) {
    const bow = this.cls === 'ranger';
    const b = this.rig.bones[bow ? B.off : B.main];
    return b.localToWorld(bow ? out.set(0, 0.05, (t - 0.5) * 1.4) : out.set(0, 0, 0.15 + t * (this.cls === 'warlock' ? 1.05 : 1.5)));
  }

  /** `driven` actors have their position written directly by the local prediction. */
  update(dt: number, now: number, p: Particles, driven: boolean, near: boolean) {
    const ox = this.x, oz = this.z;
    if (!driven && this.lt < 1) {
      this.lt = Math.min(1, this.lt + dt / 0.13);
      this.x = this.fx + (this.tx - this.fx) * this.lt;
      this.z = this.fz + (this.tz - this.fz) * this.lt;
    }
    const g = this.group;
    const vx = driven ? this.x - g.position.x : this.x - ox, vz = driven ? this.z - g.position.z : this.z - oz;
    const moving = !this.dead && (driven ? Math.hypot(vx, vz) > dt * 0.8 : (this.flags & F.MOVING) !== 0);
    if (moving && Math.hypot(vx, vz) > 0.004) this.facing = Math.atan2(vx, vz);
    g.position.set(this.x, 0, this.z);
    let turn = this.facing - g.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    g.rotation.y += turn * Math.min(1, dt * 14);

    this.hpShown += (this.hp - this.hpShown) * Math.min(1, dt * 10);
    this.flash = Math.max(0, this.flash - dt * 5);
    this.rig.u.uFlash.value = this.flash * 0.7;
    const tint = this.rig.u.uTint.value.setRGB(0, 0, 0);
    if (this.flags & F.SLOW) tint.add(c.set('#2a6cff'));
    if (this.flags & F.STUN) tint.add(c.set('#6a5a10'));
    if (this.flags & F.RAGE) tint.add(c.set('#a01808').multiplyScalar(0.8 + Math.sin(now * 9) * 0.3));

    if (this.dead) {
      if (this.dying < 0) this.dying = 0;
      this.dying += dt;
    } else this.dying = -1;
    this.walk += ((moving ? 1 : 0) - this.walk) * Math.min(1, dt * 12);
    const speed = this.mob ? this.mob.speed / this.scale : 6;
    this.phase += dt * (moving ? 2.1 + speed * 1.35 : 1.7);
    if (this.act) {
      this.actT += (dt * 1000) / ACT_MS[this.act];
      if (this.actT >= 1) this.act = null;
    }
    this.pose();

    if (this.wings) this.wings.update(dt, moving);
    if (this.aura) this.aura.rotation.y += dt * 0.55;
    if (this.flags & F.SHIELD) {
      if (!this.bubble) g.add((this.bubble = shieldBubble()));
    } else if (this.bubble) { g.remove(this.bubble); (this.bubble.material as THREE.Material).dispose(); this.bubble = null; }
    if (this.pet) this.followPet(dt, now, p);
    if (near && !this.dead) this.sparkle(dt, now, p);
  }

  private pose() {
    const b = this.rig.bones, w = this.walk, s = Math.sin(this.phase), idle = Math.sin(this.phase * 0.95) * (1 - w);
    const set = (i: B, x: number, y = 0, z = 0) => b[i].rotation.set(x, y, z);
    const m = this.mob?.model;
    const hunch = m === 'goblin' ? 0.32 : m === 'boss' ? 0.16 : m === 'skeleton' ? 0.1 : 0.03;
    let hipY = 1 - Math.abs(Math.cos(this.phase)) * 0.045 * w - 0.012 * idle;
    let hipR = 0, twist = s * 0.12 * w, lean = hunch + 0.15 * w + idle * 0.014;

    // Resting arms depend on what they hold.
    let aRx: number, fRx: number, aLx: number, fLx: number, aRz = -0.14, aLz = 0.14;
    if (this.cls === 'warlock') { aRx = -0.42; fRx = -1.02; aLx = -0.1; fLx = -0.35; aRz = -0.24; }
    else if (this.cls === 'ranger') { aRx = 0.08; fRx = -0.4; aLx = -0.42; fLx = -0.72; }
    else if (this.cls === 'knight') { aRx = -0.12; fRx = -0.98; aLx = 0; fLx = -0.45; aRz = -0.2; aLz = 0.24; }
    else if (m === 'boss' || m === 'darkknight') { aRx = -0.2; fRx = -0.7; aLx = -0.1; fLx = -0.6; aRz = -0.32; aLz = 0.34; }
    else { aRx = -0.3; fRx = -0.75; aLx = -0.35; fLx = -0.6; aRz = -0.22; aLz = 0.22; }
    const grip = this.cls === 'warlock' ? 0.35 : 1;
    aRx += s * 0.42 * w * grip + idle * 0.03;
    aLx += -s * 0.62 * w - idle * 0.03;

    set(B.legL, -s * 0.72 * w, 0, 0.03);
    set(B.legR, s * 0.72 * w, 0, -0.03);
    set(B.shinL, (0.22 + Math.max(0, Math.sin(this.phase - 1.15)) * 1.05) * w + (m === 'goblin' ? 0.3 : 0));
    set(B.shinR, (0.22 + Math.max(0, -Math.sin(this.phase - 1.15)) * 1.05) * w + (m === 'goblin' ? 0.3 : 0));
    if (m === 'goblin') { b[B.legL].rotation.x -= 0.3; b[B.legR].rotation.x -= 0.3; hipY -= 0.05; }

    let spinY = 0, headX = -lean * 0.6, mainX = 0;
    if (this.act && !this.dead) {
      const k = this.actT;
      switch (this.act) {
        case 'swing':
          aRx = kf(k, [[0, aRx], [0.32, -2.75], [0.55, -0.15], [0.75, 0.05], [1, aRx]]);
          fRx = kf(k, [[0, fRx], [0.32, -0.95], [0.55, -0.12], [1, fRx]]);
          twist = kf(k, [[0, 0], [0.32, -0.55], [0.58, 0.62], [1, 0]]);
          lean += kf(k, [[0, 0], [0.32, -0.12], [0.58, 0.3], [1, 0]]);
          aLx = kf(k, [[0, aLx], [0.32, -0.9], [0.6, 0.4], [1, aLx]]);
          mainX = kf(k, [[0, 0], [0.32, 0], [0.55, 0.35], [1, 0]]);
          break;
        case 'smash':
          aRx = kf(k, [[0, aRx], [0.42, -2.9], [0.55, -2.9], [0.68, -0.4], [1, aRx]]);
          aLx = kf(k, [[0, aLx], [0.42, -2.6], [0.55, -2.6], [0.68, -0.5], [1, aLx]]);
          fRx = kf(k, [[0, fRx], [0.42, -0.6], [0.68, -0.1], [1, fRx]]);
          fLx = kf(k, [[0, fLx], [0.42, -0.6], [0.68, -0.2], [1, fLx]]);
          lean += kf(k, [[0, 0], [0.5, -0.32], [0.68, 0.55], [1, 0]]);
          break;
        case 'spin':
          spinY = kf(k, [[0, 0], [0.12, 0], [0.88, 1], [1, 1]]) * Math.PI * 4;
          aRx = -1.35; fRx = -0.15; aRz = -1.1; aLx = -1.1; aLz = 0.9; fLx = -0.2; mainX = 1.3;
          lean += 0.18; hipY -= 0.1;
          break;
        case 'slam':
          hipY += kf(k, [[0, 0], [0.32, 0.75], [0.48, -0.28], [0.7, -0.24], [1, 0]]);
          aRx = kf(k, [[0, aRx], [0.32, -2.9], [0.48, -0.5], [0.7, -0.5], [1, aRx]]);
          aLx = kf(k, [[0, aLx], [0.32, -2.8], [0.48, -0.6], [0.7, -0.6], [1, aLx]]);
          fRx = kf(k, [[0, fRx], [0.32, -0.5], [0.48, -0.1], [1, fRx]]);
          mainX = kf(k, [[0, 0], [0.48, 0.9], [0.7, 0.9], [1, 0]]);
          lean += kf(k, [[0, 0], [0.32, -0.3], [0.48, 0.6], [0.7, 0.55], [1, 0]]);
          break;
        case 'shoot':
          aLx = kf(k, [[0, aLx], [0.2, -1.5], [0.8, -1.5], [1, aLx]]);
          fLx = kf(k, [[0, fLx], [0.2, -0.06], [0.8, -0.06], [1, fLx]]);
          aRx = kf(k, [[0, aRx], [0.2, -1.45], [0.8, -1.35], [1, aRx]]);
          fRx = kf(k, [[0, fRx], [0.2, -0.5], [0.45, -2.1], [0.55, -1.4], [1, fRx]]);
          twist = kf(k, [[0, 0], [0.25, -0.5], [0.8, -0.45], [1, 0]]);
          break;
        case 'cast':
          aRx = kf(k, [[0, aRx], [0.35, -2.2], [0.55, -1.2], [1, aRx]]);
          fRx = kf(k, [[0, fRx], [0.35, -0.7], [0.55, -0.45], [1, fRx]]);
          aLx = kf(k, [[0, aLx], [0.35, -1.9], [0.55, -1.45], [1, aLx]]);
          fLx = kf(k, [[0, fLx], [0.35, -0.5], [0.55, -0.1], [1, fLx]]);
          lean += kf(k, [[0, 0], [0.35, -0.16], [0.55, 0.2], [1, 0]]);
          break;
        case 'buff':
          aRx = kf(k, [[0, aRx], [0.35, -2.5], [0.7, -2.5], [1, aRx]]);
          aLx = kf(k, [[0, aLx], [0.35, -2.5], [0.7, -2.5], [1, aLx]]);
          aRz = -0.55; aLz = 0.55;
          fRx = fLx = -0.35;
          headX = -0.4;
          break;
      }
    }
    if (this.dead) {
      const t = Math.min(1, this.dying / 0.55), e = t * t;
      hipR = -1.48 * e;
      hipY = 1 - 0.8 * e;
      lean = 0.1; twist = 0;
      aRx = aLx = -0.4 * e; aRz = -0.9 * e; aLz = 0.9 * e; fRx = fLx = -0.4;
      // Monsters sink away. Heroes stay down until they respawn.
      this.rig.mesh.position.y = this.mob ? -Math.max(0, this.dying - 1.1) * 0.7 : 0;
    } else this.rig.mesh.position.y = 0;

    b[B.hips].position.y = hipY;
    set(B.hips, hipR, spinY);
    set(B.torso, lean, twist);
    set(B.head, headX, -twist * 0.7);
    set(B.armR, aRx, 0, aRz); set(B.foreR, fRx);
    set(B.armL, aLx, 0, aLz); set(B.foreL, fLx);
    set(B.main, mainX);
    set(B.cape, 0.1 + w * 0.55 + Math.sin(this.phase * 1.3) * (0.03 + 0.06 * w), 0, Math.sin(this.phase * 0.8) * 0.03);
    set(B.skirt, 0.03 * idle - 0.05 * w, 0, s * 0.03 * w);
  }

  /** Particles that belong to gear: orbiting sparks from +9, skin auras, buffs, and boss embers. */
  private sparkle(dt: number, now: number, p: Particles) {
    this.spark += dt;
    const every = 0.034;
    while (this.spark > every) {
      this.spark -= every;
      const top = Math.max(...this.up);
      if (top >= 9) {
        const col = glowColor(top, c);
        const a = now * 3.1 + this.id;
        for (let i = 0; i < 2; i++) {
          const o = a + i * Math.PI, h = 1.05 + Math.sin(now * 2.2 + i * 2) * 0.75;
          p.emit({ x: this.x + Math.cos(o) * 0.74, y: h, z: this.z + Math.sin(o) * 0.74, vy: 0.15, life: 0.42, size: 0.13, color: col });
        }
      }
      if (this.up[0] >= 9 && Math.random() < 0.55) {
        this.weaponPoint(Math.random(), v);
        p.emit({ x: v.x, y: v.y, z: v.z, vy: 0.5, vx: (Math.random() - 0.5) * 0.4, vz: (Math.random() - 0.5) * 0.4, life: 0.5, size: 0.17, color: glowColor(this.up[0], c) });
      }
      if (this.aura && Math.random() < 0.35) {
        const o = Math.random() * 6.28;
        p.emit({ x: this.x + Math.cos(o) * 1.25, y: 0.05, z: this.z + Math.sin(o) * 1.25, vy: 0.8 + Math.random(), life: 1, size: 0.11, color: (this.aura.material as THREE.MeshBasicMaterial).color });
      }
      if (this.wings?.id.startsWith('skin_') && Math.random() < 0.3) {
        p.emit({ x: this.x + (Math.random() - 0.5) * 1.8, y: 1 + Math.random() * 1.3, z: this.z + (Math.random() - 0.5) * 1.2, vy: -0.4, life: 0.9, size: 0.1, color: c.set(ASTRAL_BY_SKU[this.wings.id].color) });
      }
      if (this.flags & F.HEAL && Math.random() < 0.6) {
        const o = Math.random() * 6.28;
        p.emit({ x: this.x + Math.cos(o) * 0.6, y: 0.2, z: this.z + Math.sin(o) * 0.6, vy: 1.8, life: 0.8, size: 0.16, color: c.set('#4dff9a') });
      }
      if (this.flags & F.RAGE && Math.random() < 0.6) p.emit({ x: this.x + (Math.random() - 0.5) * 0.7, y: 0.4 + Math.random(), z: this.z + (Math.random() - 0.5) * 0.7, vy: 1.6, life: 0.5, size: 0.26, color: c.set('#ff3a18') });
      if (this.mob?.boss) p.emit({ x: this.x + (Math.random() - 0.5) * 2, y: Math.random() * 4, z: this.z + (Math.random() - 0.5) * 2, vy: 1.4, life: 0.9, size: 0.2, color: c.set(this.mob.skin ? '#ff2a3a' : '#ff7a1e') });
    }
  }

  private followPet(dt: number, now: number, p: Particles) {
    const pet = this.pet!;
    if (!pet.parent) {
      this.group.parent?.add(pet);
      pet.position.set(this.x + 1, 2, this.z);
    }
    const a = this.group.rotation.y + 2.3;
    v.set(this.x + Math.sin(a) * 1.15, 1.95 + Math.sin(now * 2.6) * 0.16, this.z + Math.cos(a) * 1.15);
    pet.position.lerp(v, Math.min(1, dt * 4));
    pet.rotation.y += Math.atan2(Math.sin(this.facing - pet.rotation.y), Math.cos(this.facing - pet.rotation.y)) * Math.min(1, dt * 6);
    pet.children[1].rotation.y = Math.sin(now * 17) * 0.75;
    pet.children[2].rotation.y = -Math.sin(now * 17) * 0.75;
    if (Math.random() < dt * 14) p.emit({ x: pet.position.x, y: pet.position.y - 0.15, z: pet.position.z, vy: -0.5, life: 0.6, size: 0.13, color: c.set('#ff5a2a') });
  }

  dispose() {
    this.group.removeFromParent();
    this.pet?.removeFromParent();
    if (this.aura) (this.aura.material as THREE.Material).dispose();
    if (this.bubble) (this.bubble.material as THREE.Material).dispose();
    this.rig.dispose();
  }
}

// ---------------------------------------------------------------- the Auto-Loot Imp

let impParts: { body: THREE.BufferGeometry; wing: THREE.BufferGeometry; mat: THREE.Material; wingMat: THREE.Material } | null = null;
function makeImp() {
  if (!impParts) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.34, 0.2, -0.03, 0.42, -0.02, -0.03, 0, 0, 0, 0.42, -0.02, -0.03, 0.26, -0.08, 0, 0, 0, 0, 0.26, -0.08, 0, 0.1, -0.12, 0], 3));
    g.computeVertexNormals();
    impParts = {
      body: impBody(), wing: g, mat: rigMaterial().mat,
      wingMat: new THREE.MeshBasicMaterial({ color: '#a8261c', side: THREE.DoubleSide }),
    };
  }
  const group = new THREE.Group();
  const body = new THREE.Mesh(impParts.body, impParts.mat);
  const l = new THREE.Mesh(impParts.wing, impParts.wingMat), r = new THREE.Mesh(impParts.wing, impParts.wingMat);
  l.position.set(0.07, 0.05, -0.08);
  r.position.set(-0.07, 0.05, -0.08);
  r.scale.x = -1;
  group.add(body, l, r);
  group.scale.setScalar(1.15);
  return group;
}
function impBody() {
  const parts: [THREE.BufferGeometry, string, number, [number, number, number], [number, number, number], [number, number, number]][] = [
    [P.ball, '#b8301f', 0, [0, 0, 0], [0, 0, 0], [0.26, 0.28, 0.24]], [P.ball, '#c93a26', 0, [0, 0.22, 0.04], [0, 0, 0], [0.27, 0.25, 0.25]],
    [P.cone, '#e6d6a8', 0, [0.09, 0.37, 0.03], [0, 0, -0.4], [0.06, 0.16, 0.06]], [P.cone, '#e6d6a8', 0, [-0.09, 0.37, 0.03], [0, 0, 0.4], [0.06, 0.16, 0.06]],
    [P.ball, '#ffe25a', 1.6, [0.06, 0.24, 0.155], [0, 0, 0], [0.065, 0.075, 0.04]], [P.ball, '#ffe25a', 1.6, [-0.06, 0.24, 0.155], [0, 0, 0], [0.065, 0.075, 0.04]],
    [P.cone, '#8a2116', 0, [0, -0.16, -0.14], [2.4, 0, 0], [0.07, 0.3, 0.07]], [P.gem, '#ffb43c', 0.8, [0, -0.06, 0.15], [0, 0, 0], [0.1, 0.12, 0.08]],
  ];
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], mat: number[] = [];
  const m = new THREE.Matrix4(), n3 = new THREE.Matrix3(), k = new THREE.Color();
  for (const [g, color, glow, at, rot, sc] of parts) {
    const n = g.index ? g.toNonIndexed() : g;
    m.compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...sc));
    n3.getNormalMatrix(m);
    k.set(color);
    for (let i = 0; i < n.attributes.position.count; i++) {
      v.fromBufferAttribute(n.attributes.position, i).applyMatrix4(m);
      pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n.attributes.normal, i).applyMatrix3(n3).normalize();
      nor.push(v.x, v.y, v.z);
      uv.push(n.attributes.uv?.getX(i) ?? 0, n.attributes.uv?.getY(i) ?? 0);
      col.push(k.r, k.g, k.b);
      mat.push(0, glow, 0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aMat', new THREE.Float32BufferAttribute(mat, 3));
  return g;
}
