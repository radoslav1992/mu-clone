import * as THREE from 'three';
import { ASTRAL_BY_SKU, CLASSES, MOBS, type ClassId, type MobDef } from '../../shared/data';
import { STALL_FACING } from '../../shared/market';
import { F, type Appearance, type HeroSpawn, type MobSpawn, type Spawn } from '../../shared/protocol';
import { shieldBubble, sigil, type Particles } from './fx';
import { GAITS, kf, slither, type Stride } from './gaits';
import { heroGeometry } from './models';
import { Steed, isSteed, rearing, sprite } from './mates';
import { mobGeometry } from './monsters';
import { relicGeometry } from './relics';
import { Booth } from './booth';
import { B, P, Part, Rig, RigBuilder, glowColor, rigMaterial } from './rig';
import { Clay, tube } from './sculpt';
import { sharedTime } from './shading';
import { Skin } from './surfaces';
import { RIFT_LOOK } from './riftwork';
import { Wings, wingStep } from './wings';

export type ActKind = 'swing' | 'shoot' | 'cast' | 'spin' | 'slam' | 'buff' | 'smash' | 'thrust' | 'rise' | 'kick';
const ACT_MS: Record<ActKind, number> = { swing: 520, shoot: 480, cast: 560, spin: 560, slam: 700, buff: 700, smash: 850, thrust: 460, rise: 600, kick: 430 };

/** The colour a lord fights in: embers, blood, frost, grave fire, deep water or the sun. */
export const bossColor = (m: MobDef) => ({ queen: '#6fd4ff', wraith: '#5affc0', hydra: '#4fe8e0', sunlord: '#ffb02a', treant: '#b8ff4a', fiend: '#ff6a1e', drake: m.skin === 3 ? '#ff5a1a' : '#b69aff' } as Record<string, string>)[m.model] ?? (m.skin === 2 ? '#8fb0ff' : m.skin ? '#ff2a3a' : '#ff7a1e');

const v = new THREE.Vector3(), c = new THREE.Color(), stride: Stride = { phase: 0, walk: 0, strike: -1, fallen: 0, t: 0, clock: 0 };

/** Drakes hang in the air as it is. A raiding wyrm goes a little higher on the wing, no more than the picture can hold, and comes down until its claws touch the ground. */
const LIFT = 1, LOW_DOWN = -1.25;

const LOW = new Set<string>(['spider', 'hound', 'worm', 'hydra', 'harpy', 'drake', 'roc', 'treant', 'fiend', 'thornling', 'portcullis', 'reliquary']);

/** Set in lands with no ground, where everybody flies. */
let aloft = false;
export const setAloft = (on: boolean) => { aloft = on; };

/** How much higher a name hangs over somebody on horseback. */
const SADDLE = 0.62;

const RIFT_MOTE = new THREE.Color('#2ee6c8').multiplyScalar(1.3);

export class Actor {
  id: number;
  hero: HeroSpawn | null;
  mob: MobDef | null;
  name: string;
  level: number;
  group = new THREE.Group();
  rig: Rig;
  scale = 1;
  /** How far over its feet a name hangs, before `scale`. Beasts on four legs or eight are measured, everyone else stands like a man. */
  tall = 2.25;
  x: number;
  z: number;
  facing = Math.random() * 6.28;
  hp: number;
  flags: number;
  /** Seconds since death, or -1 while alive. */
  dying = -1;
  /** Screen-space box for picking and labels, refreshed by the overlay. */
  sx = 0; sy = 0; sr = 0; top = 0; seen = false;
  /** Where the sign of their stall was drawn. */
  board?: [left: number, top: number, right: number, bottom: number];
  /** How far above the head its names reach. */
  words = 22;
  hpShown: number;
  hurtAt = 0;
  /** Metres off the ground, for what takes to its wings. */
  lift = 0;
  /** Falls from 1 to 0 while something climbs out of the ground. */
  emerge = 0;
  /** Seconds since the ground ran out under this hero, or -1. */
  plunge = -1;

  private fx = 0; private fz = 0; private tx = 0; private tz = 0; private lt = 1;
  private act: ActKind | null = null;
  private actT = 0;
  private walk = 0;
  private phase = Math.random() * 6;
  private flash = 0;
  private wings: Wings | null = null;
  private aura: THREE.Mesh | null = null;
  /** The hero a beast belongs to. */
  master = 0;
  private pet: THREE.Group | null = null;
  /** The companion at their other shoulder, or the one under them. */
  private sprite: THREE.Group | null = null;
  private steed: Steed | null = null;
  /** The sword out of the reliquary, slung across the back of whoever carries it. */
  private brand: THREE.Mesh | null = null;
  private bubble: THREE.Mesh | null = null;
  /** What this hero sells, and the stall they sell it from. */
  private booth: Booth | null = null;
  private lookKey = '';
  private spark = 0;
  /** Upgrade levels, with the weapon first. */
  private up = [0];
  /** Holds a weapon from the crucible, which never stops shedding sparks. */
  private rift = false;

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
      this.master = s.o ?? 0;
      this.name = this.mob.name;
      this.scale = this.mob.scale;
      const g = mobGeometry(this.mob.model, this.mob.skin);
      this.rig = new Rig(g);
      if (this.mob.gilt) this.rig.u.uGild.value = 1;
      if (this.wyrm) this.lift = s.f & F.ALOFT ? LIFT : LOW_DOWN;
      if (LOW.has(this.mob.model)) { if (!g.boundingBox) g.computeBoundingBox(); this.tall = g.boundingBox!.max.y + (this.mob.model === 'harpy' ? 0.7 : 0.3); }
    }
    this.group.add(this.rig.mesh);
    this.group.scale.setScalar(this.scale);
    this.group.position.set(this.x, 0, this.z);
    if (s.k === 'p') { this.dress(s.a); this.trade(s); }
  }
  get cls(): ClassId | null { return this.hero?.c ?? null; }
  /** A beast that fights for a hero is no foe, whatever it looks like. */
  get foe() { return !!this.mob && !this.master; }
  /** Where a blow lands on it, in metres above the ground. */
  get heart() { return this.tall * 0.49 * this.scale + this.lift; }
  private get wyrm() { return this.mob?.model === 'drake' && this.mob.skin === 3; }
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
      this.trade(s);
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
    const worn = ([[Part.weapon, a.weapon], [Part.helmet, a.helmet], [Part.armor, a.armor], [Part.gloves, a.gloves], [Part.pants, a.pants], [Part.boots, a.boots], [Part.offhand, a.offhand]] as const);
    this.up = worn.map(([, l]) => l?.[1] ?? 0);
    this.rift = a.weapon?.[0] === RIFT_LOOK;
    for (const [part, l] of worn) this.rig.setGlow(part, l?.[1] ?? 0, !!l?.[2]);
    if (this.wings?.id !== a.wings || (this.wings && this.wings.step !== wingStep(a.wingUp))) {
      if (this.wings) this.rig.bones[B.torso].remove(this.wings.group);
      this.wings = a.wings ? new Wings(a.wings, a.wingUp) : null;
      if (this.wings) this.rig.bones[B.torso].add(this.wings.group);
    }
    if (this.aura) { this.group.remove(this.aura); (this.aura.material as THREE.Material).dispose(); this.aura = null; }
    if (a.aura) this.group.add((this.aura = sigil(ASTRAL_BY_SKU[a.aura]?.color ?? '#ffffff')));
    if (a.pet && !this.pet) this.pet = makeImp();
    if (!a.pet && this.pet) { this.pet.removeFromParent(); this.pet = null; }
    const mount = isSteed(a.mate) ? a.mate : null, small = a.mate && !isSteed(a.mate) ? a.mate : null;
    if (this.steed?.id !== (mount ?? undefined)) {
      this.steed?.dispose();
      this.steed = mount && new Steed(mount);
      if (this.steed) this.group.add(this.steed.group);
      this.tall = 2.25 + (this.steed ? SADDLE : 0);
      this.rig.mesh.position.set(0, 0, 0); this.rig.mesh.rotation.x = 0;
    }
    if (this.sprite?.name !== (small ?? undefined)) {
      this.sprite?.removeFromParent();
      this.sprite = small && sprite(small);
      if (this.sprite) this.sprite.name = small!;
    }
  }

  /** Puts a stall up around the hero, keeps its counter in step with their goods, or takes it down. */
  private trade(s: HeroSpawn) {
    if (!s.st) { this.booth?.dispose(); this.booth = null; return; }
    if (this.booth) return this.booth.set(s);
    this.booth = new Booth(s);
    this.facing = this.group.rotation.y = STALL_FACING;
    this.group.add(this.booth.group);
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
  /** Over the edge, and down. */
  drop(x: number, z: number) { this.target(x, z); this.face(x, z); this.die(); this.plunge = 0; }

  get mounted() { return !!this.steed && !this.dead; }
  get claws() { return this.steed?.id === 'cloudrake'; }
  /** Strides taken in the saddle, or 0 when there is nothing to hear. */
  get strides() { return this.mounted ? this.steed!.strides : 0; }

  /** The kind of weapon in hand, which decides how a hero stands. */
  get arms() { return this.cls && (this.hero!.a.wc ?? CLASSES[this.cls].arms[0]); }

  /** World position of a point between the grip and the tip of the weapon. */
  weaponPoint(t: number, out = new THREE.Vector3()) {
    const bow = this.cls === 'ranger';
    const b = this.rig.bones[bow ? B.off : B.main];
    return b.localToWorld(bow ? out.set(0, 0.05, (t - 0.5) * 1.4) : out.set(0, 0, 0.15 + t * (this.arms === 'warlock' ? 1.05 : 1.5)));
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
    if (this.booth) { this.facing = STALL_FACING; this.booth.update(dt); }
    if (this.plunge < 0) this.lift += ((this.dead || !this.wyrm ? 0 : this.flags & F.ALOFT ? LIFT : LOW_DOWN) - this.lift) * Math.min(1, dt * 2.6);
    if (this.plunge >= 0) { this.plunge += dt; this.lift = -Math.min(40, 9 * Math.max(0, this.plunge - 0.12) ** 2); }
    g.position.set(this.x, this.lift, this.z);
    let turn = this.facing - g.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    g.rotation.y += turn * Math.min(1, dt * 14);

    this.hpShown += (this.hp - this.hpShown) * Math.min(1, dt * 10);
    this.flash = Math.max(0, this.flash - dt * 5);
    this.rig.u.uFlash.value = this.flash * 0.7;
    const bearing = (this.flags & F.BEARER) !== 0 && !this.dead;
    if (bearing !== !!this.brand) {
      if (this.brand) { this.brand.removeFromParent(); this.brand = null; }
      else {
        this.brand = new THREE.Mesh(relicGeometry('dawnbrand'), rigMaterial().mat);
        this.brand.scale.setScalar(1.72);
        this.brand.position.set(0.02, 0.2, -0.27); this.brand.rotation.set(0.12, 0, Math.PI - 0.6);
        this.rig.bones[B.torso].add(this.brand);
      }
    }
    const tint = this.rig.u.uTint.value.setRGB(0, 0, 0);
    if (this.flags & F.SLOW) tint.add(c.set('#2a6cff'));
    if (this.flags & F.STUN) tint.add(c.set('#6a5a10'));
    if (this.flags & F.POISON) tint.add(c.set('#2f7a10').multiplyScalar(0.75 + Math.sin(now * 5) * 0.25));
    if (this.flags & F.BROKEN) tint.add(c.set('#5a1010'));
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
    if (this.steed) {
      this.steed.group.visible = !this.dead;
      this.steed.rear = this.act === 'slam' || this.act === 'smash' || this.act === 'rise' ? rearing(this.actT) : 0;
      this.steed.update(dt, moving, aloft, CLASSES[this.cls!].speed);
      this.steed.rig.u.uFlash.value = this.flash * 0.5;
      this.steed.rig.u.uTint.value.copy(tint).multiplyScalar(0.6);
    }
    this.pose();
    if (this.emerge > 0) { this.emerge = Math.max(0, this.emerge - dt / 0.55); this.rig.mesh.position.y -= this.emerge * this.tall; }

    if (this.wings) this.wings.update(dt, moving || (aloft && !this.dead));
    if (this.aura) this.aura.rotation.y += dt * 0.55;
    if (this.flags & F.SHIELD) {
      if (!this.bubble) g.add((this.bubble = shieldBubble()));
      this.bubble.scale.setScalar(this.mounted ? 1.35 : 1);
    } else if (this.bubble) { g.remove(this.bubble); (this.bubble.material as THREE.Material).dispose(); this.bubble = null; }
    if (this.pet) this.hover(this.pet, dt, now, p);
    if (this.sprite) this.hover(this.sprite, dt, now, p);
    if (near && !this.dead) this.sparkle(dt, now, p);
  }

  private pose() {
    // In the sky nobody walks. They ride on their wings, legs trailing.
    const ride = this.mounted, up = aloft && !this.dead && !ride && (this.cls !== null || this.mob?.model === 'darkknight');
    const b = this.rig.bones, w = this.walk * (up || ride ? 0.12 : 1), s = Math.sin(this.phase), idle = Math.sin(this.phase * 0.95) * (1 - w);
    const set = (i: B, x: number, y = 0, z = 0) => b[i].rotation.set(x, y, z);
    const m = this.mob?.model, gait = m && GAITS[m];
    if (gait) {
      stride.phase = this.phase; stride.walk = w; stride.strike = this.act && !this.dead ? this.actT : -1; stride.fallen = this.dead ? Math.min(1, this.dying / 0.7) : 0; stride.t = this.dead ? 0 : this.phase; stride.clock = sharedTime.value + this.id * 0.37;
      gait(b, stride);
      this.rig.mesh.position.y = this.dead ? -Math.max(0, this.dying - 1.1) * 0.7 : 0;
      return;
    }
    const hunch = m === 'goblin' ? 0.32 : m === 'mane' ? 0.3 : m === 'golem' ? 0.12 : m === 'boss' ? 0.16 : m === 'skeleton' ? 0.1 : m === 'finned' ? 0.24 : m === 'wraith' ? 0.12 : m === 'fiend' ? 0.26 : m === 'brute' ? 0.2 : m === 'treant' ? 0.1 : m === 'thornling' ? 0.14 : 0.03;
    let hipY = 1 - Math.abs(Math.cos(this.phase)) * 0.045 * w - 0.012 * idle;
    let hipR = 0, twist = s * 0.12 * w, lean = hunch + 0.15 * w + idle * 0.014;

    // Resting arms depend on what they hold.
    let aRx: number, fRx: number, aLx: number, fLx: number, aRz = -0.08, aLz = 0.08;
    if (this.arms === 'warlock') { aRx = -0.42; fRx = -1.02; aLx = -0.1; fLx = -0.35; aRz = -0.16; }
    else if (this.cls === 'ranger') { aRx = 0.08; fRx = -0.4; aLx = -0.42; fLx = -0.72; }
    else if (this.arms === 'knight') { aRx = -0.12; fRx = -0.98; aLx = 0; fLx = -0.45; aRz = -0.12; aLz = 0.13; }
    else if (m === 'wraith') { aRx = -0.62; fRx = -0.78; aLx = -0.72; fLx = -0.7; aRz = -0.3; aLz = 0.3; }
    else if (m === 'boss' || m === 'darkknight') { aRx = -0.2; fRx = -0.7; aLx = -0.1; fLx = -0.6; aRz = -0.2; aLz = 0.2; }
    else if (m === 'queen' || m === 'naga' || m === 'sunlord') { aRx = -0.4; fRx = -0.98; aLx = -0.12; fLx = -0.5; aRz = -0.2; aLz = 0.22; }
    else if (m === 'magus') { aRx = -0.42; fRx = -1.02; aLx = -0.5; fLx = -0.95; aRz = -0.16; aLz = 0.2; }
    else if (m === 'poacher') { aRx = 0.08; fRx = -0.4; aLx = -0.42; fLx = -0.72; }
    else if (m === 'fiend') { aRx = -0.28; fRx = -0.72; aLx = -0.4; fLx = -0.85; aRz = -0.24; aLz = 0.3; }
    else if (m === 'mane' || m === 'golem' || m === 'treant' || m === 'brute') { aRx = -0.12; fRx = -0.42; aLx = -0.02; fLx = -0.5; aRz = -0.14; aLz = 0.16; }
    else { aRx = -0.3; fRx = -0.75; aLx = -0.35; fLx = -0.6; aRz = -0.13; aLz = 0.13; }
    const grip = this.arms === 'warlock' ? 0.35 : 1;
    aRx += s * 0.42 * w * grip + idle * 0.03;
    aLx += -s * 0.62 * w - idle * 0.03;
    // One hand for the reins.
    if (ride && this.cls !== 'ranger') { aLx = -0.42; fLx = -0.78; aLz = 0.02; }

    set(B.legL, -s * 0.72 * w, 0, 0.03);
    set(B.legR, s * 0.72 * w, 0, -0.03);
    set(B.shinL, (0.22 + Math.max(0, Math.sin(this.phase - 1.15)) * 1.05) * w + (m === 'goblin' ? 0.3 : 0));
    set(B.shinR, (0.22 + Math.max(0, -Math.sin(this.phase - 1.15)) * 1.05) * w + (m === 'goblin' ? 0.3 : 0));
    // The dead do not walk, and nor does what has no legs.
    if (m === 'wraith') { hipY = 1.16 + Math.sin(this.phase * 0.55) * 0.07; twist *= 0.3; lean += 0.12 * w; }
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
          // Nobody turns on their heel in a saddle. They sweep from one side to the other and back.
          if (ride) { spinY = 0; twist = kf(k, [[0, 0], [0.18, -1.35], [0.48, 1.45], [0.78, -1.2], [1, 0]]); }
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
        case 'thrust':
          // Draws the arm back to the hip, then puts the whole body behind the point.
          aRx = kf(k, [[0, aRx], [0.3, 0.75], [0.48, -1.5], [0.72, -1.5], [1, aRx]]);
          fRx = kf(k, [[0, fRx], [0.3, -1.9], [0.48, -0.04], [0.72, -0.04], [1, fRx]]);
          mainX = kf(k, [[0, 0], [0.3, 1.15], [0.48, 1.5], [0.72, 1.5], [1, 0]]);
          twist = kf(k, [[0, 0], [0.3, -0.8], [0.48, 0.55], [0.72, 0.5], [1, 0]]);
          lean += kf(k, [[0, 0], [0.3, 0.05], [0.48, 0.42], [0.72, 0.38], [1, 0]]);
          aLx = kf(k, [[0, aLx], [0.3, -1.1], [0.48, 0.7], [1, aLx]]);
          hipY -= kf(k, [[0, 0], [0.48, 0.14], [0.72, 0.12], [1, 0]]);
          break;
        case 'rise':
          // From a crouch, up through the target and off the ground.
          aRx = kf(k, [[0, aRx], [0.25, 0.5], [0.5, -2.9], [0.7, -2.9], [1, aRx]]);
          fRx = kf(k, [[0, fRx], [0.25, -0.3], [0.5, -0.1], [1, fRx]]);
          mainX = kf(k, [[0, 0], [0.25, 0.9], [0.5, 0.3], [1, 0]]);
          twist = kf(k, [[0, 0], [0.25, -0.5], [0.5, 0.35], [1, 0]]);
          lean += kf(k, [[0, 0], [0.25, 0.4], [0.5, -0.22], [1, 0]]);
          hipY += kf(k, [[0, 0], [0.25, -0.24], [0.52, 0.55], [0.8, 0], [1, 0]]);
          break;
        case 'kick':
          // The leg comes through from behind, and the arms and the body swing against it.
          set(B.legR, kf(k, [[0, 0], [0.28, 0.95], [0.5, -1.35], [0.68, -1.05], [1, 0]]), 0, -0.03);
          set(B.shinR, kf(k, [[0, 0.2], [0.28, 1.35], [0.48, 0.05], [0.68, 0.1], [1, 0.1]]));
          set(B.legL, kf(k, [[0, 0], [0.4, 0.12], [1, 0]]), 0, 0.03);
          set(B.shinL, 0.28);
          twist = kf(k, [[0, 0], [0.28, 0.4], [0.5, -0.45], [1, 0]]);
          lean += kf(k, [[0, 0], [0.28, 0.16], [0.52, -0.24], [1, 0]]);
          aLx = kf(k, [[0, aLx], [0.28, 0.7], [0.5, -1.0], [1, aLx]]); aLz = 0.42;
          hipY -= 0.05;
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
    if (up) {
      const t = sharedTime.value * 1.9 + this.id, trail = this.walk;
      this.rig.mesh.position.y = 0.4 + Math.sin(t) * 0.075;
      lean += 0.34 * trail; headX -= 0.26 * trail;
      set(B.legL, 0.1 + 0.62 * trail + Math.sin(t * 0.8) * 0.05, 0, 0.05); set(B.legR, -0.12 + 0.5 * trail + Math.sin(t * 0.8 + 1.2) * 0.05, 0, -0.05);
      set(B.shinL, 0.42 + 0.2 * trail); set(B.shinR, 0.72 - 0.1 * trail);
    }

    if (ride) {
      // Knees out and heels down, leaning into the gallop, with the hips going wherever the saddle goes.
      const { seat, pitch } = this.steed!, tilt = pitch * 0.55, go = this.walk, m = this.rig.mesh;
      hipY = 1; lean += 0.14 * go; headX -= 0.1 * go + tilt * 0.4;
      set(B.legL, -0.98, 0, 0.56); set(B.legR, -0.98, 0, -0.56); set(B.shinL, 1.06, 0, -0.42); set(B.shinR, 1.06, 0, 0.42);
      m.rotation.x = tilt;
      m.position.set(seat.x, seat.y - Math.cos(tilt), seat.z - Math.sin(tilt));
    } else if (this.steed) { this.rig.mesh.rotation.x = 0; this.rig.mesh.position.z = 0; }
    b[B.hips].position.y = hipY;
    set(B.hips, hipR, spinY);
    set(B.torso, lean, twist);
    set(B.head, headX, -twist * 0.7);
    set(B.armR, aRx, 0, aRz); set(B.foreR, fRx);
    set(B.armL, aLx, 0, aLz); set(B.foreL, fLx);
    set(B.main, mainX);
    // Each length of the cape lags the one above it.
    const sway = 0.03 + 0.05 * w, ph = this.phase * 1.3;
    set(B.cape, 0.07 + w * 0.36 + Math.sin(ph) * sway, 0, Math.sin(this.phase * 0.8) * 0.03);
    set(B.cape2, 0.03 + w * 0.26 + Math.sin(ph - 0.9) * sway * 1.3, 0, Math.sin(this.phase * 0.8 - 0.7) * 0.04);
    set(B.cape3, 0.02 + w * 0.2 + Math.sin(ph - 1.8) * sway * 1.7, 0, Math.sin(this.phase * 0.8 - 1.4) * 0.05);
    set(B.skirt, 0.03 * idle - 0.05 * w, 0, s * 0.03 * w);
    // A cape lies over the horse's back, and streams out behind at a gallop.
    if (ride) { const go = this.walk, f = Math.sin(this.phase * 1.3) * 0.08 * go; set(B.cape, 0.5 + 0.34 * go + f, 0, 0); set(B.cape2, 0.34 - 0.06 * go + f, 0, 0); set(B.cape3, -0.06 + 0.1 * go + f * 1.4, 0, 0); set(B.skirt, -0.1, 0, 0); }
    if (m === 'fiend') {
      // Wings half shut, opening as it comes on; the tail does as it likes.
      const t = sharedTime.value + this.id, k = this.act && !this.dead ? kf(this.actT, [[0, 0], [0.32, 1], [0.6, -0.5], [1, 0]]) : 0, f = this.dead ? Math.min(1, this.dying / 0.55) : 0;
      const open = (0.1 + 0.22 * w + Math.sin(t * (1.6 + w * 5)) * (0.06 + 0.16 * w) + 0.4 * k) * (1 - f) - 0.5 * f;
      set(B.off, 0.1 * w, -0.35 + open * 0.9, open); set(B.main, 0.1 * w, 0.35 - open * 0.9, -open);
      set(B.cape, 0.12 - lean * 0.6, Math.sin(t * 1.3) * 0.22, 0); set(B.cape2, 0.05, Math.sin(t * 1.3 - 0.9) * 0.3, 0); set(B.cape3, -0.1, Math.sin(t * 1.3 - 1.8) * 0.4, 0);
    }
    if (m === 'naga') slither(b, this.phase, w, this.dead ? Math.min(1, this.dying / 0.55) : 0);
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
      if (this.rift && Math.random() < 0.4) {
        this.weaponPoint(0.55 + Math.random() * 0.45, v);
        p.emit({ x: v.x, y: v.y, z: v.z, vy: 0.35, vx: (Math.random() - 0.5) * 0.9, vz: (Math.random() - 0.5) * 0.9, life: 0.55, size: 0.12, color: RIFT_MOTE });
      }
      if (this.up[0] >= 9 && Math.random() < 0.55) {
        this.weaponPoint(Math.random(), v);
        p.emit({ x: v.x, y: v.y, z: v.z, vy: 0.5, vx: (Math.random() - 0.5) * 0.4, vz: (Math.random() - 0.5) * 0.4, life: 0.5, size: 0.17, color: glowColor(this.up[0], c) });
      }
      if (this.aura && Math.random() < 0.35) {
        const o = Math.random() * 6.28;
        p.emit({ x: this.x + Math.cos(o) * 1.25, y: 0.05, z: this.z + Math.sin(o) * 1.25, vy: 0.8 + Math.random(), life: 1, size: 0.11, color: (this.aura.material as THREE.MeshBasicMaterial).color });
      }
      if (this.mounted && this.walk > 0.5 && Math.random() < 0.55) {
        // Sparks from her shoes, or a shred of cloud.
        const mare = this.steed!.id === 'duskmare', f = this.group.rotation.y, q = (Math.random() - 0.5) * 0.4, d = Math.random() < 0.5 ? 0.45 : -0.55;
        p.emit({ x: this.x + Math.sin(f) * d + Math.cos(f) * q, y: this.lift + 0.08 + this.steed!.fly * 0.7, z: this.z + Math.cos(f) * d - Math.sin(f) * q, vy: mare ? 0.7 : 0.25, vx: (Math.random() - 0.5) * 0.8, vz: (Math.random() - 0.5) * 0.8, life: mare ? 0.45 : 0.9, size: mare ? 0.11 : 0.3, color: c.set(mare ? '#b8a4ff' : '#9fc4e0').multiplyScalar(mare ? 1 : 0.22) });
      }
      if (this.wings?.id.startsWith('skin_') && Math.random() < 0.3) {
        p.emit({ x: this.x + (Math.random() - 0.5) * 1.8, y: 1 + Math.random() * 1.3, z: this.z + (Math.random() - 0.5) * 1.2, vy: -0.4, life: 0.9, size: 0.1, color: c.set(ASTRAL_BY_SKU[this.wings.id].color) });
      }
      if (this.brand && Math.random() < 0.7) {
        const o = Math.random() * 6.28;
        p.emit({ x: this.x + Math.cos(o) * 0.5, y: 0.6 + Math.random() * 1.5, z: this.z + Math.sin(o) * 0.5, vy: 0.9, life: 0.9, size: 0.14, color: c.set('#ffd070') });
      }
      if (this.flags & F.HEAL && Math.random() < 0.6) {
        const o = Math.random() * 6.28;
        p.emit({ x: this.x + Math.cos(o) * 0.6, y: 0.2, z: this.z + Math.sin(o) * 0.6, vy: 1.8, life: 0.8, size: 0.16, color: c.set('#4dff9a') });
      }
      if (this.flags & F.RAGE && Math.random() < 0.6) p.emit({ x: this.x + (Math.random() - 0.5) * 0.7, y: 0.4 + Math.random(), z: this.z + (Math.random() - 0.5) * 0.7, vy: 1.6, life: 0.5, size: 0.26, color: c.set('#ff3a18') });
      if (this.flags & F.POISON && Math.random() < 0.5) p.emit({ x: this.x + (Math.random() - 0.5) * 0.7, y: 0.5 + Math.random() * this.scale, z: this.z + (Math.random() - 0.5) * 0.7, vy: 0.9, life: 0.7, size: 0.15, color: c.set('#9be04a') });
      // Songs that still ring: a few motes in their colour.
      for (const [bit, hue] of [[F.VIGOR, '#ffb84a'], [F.WARD, '#6ab0ff'], [F.MIGHT, '#ff7a4a']] as const) if (this.flags & bit && Math.random() < 0.1) {
        const o = Math.random() * 6.28;
        p.emit({ x: this.x + Math.cos(o) * 0.62, y: 0.15, z: this.z + Math.sin(o) * 0.62, vy: 1.1, life: 1.1, size: 0.13, color: c.set(hue) });
      }
      if (this.mob?.model === 'wraith' && Math.random() < 0.5) p.emit({ x: this.x + (Math.random() - 0.5) * 0.8 * this.scale, y: 0.1 + Math.random() * 0.5, z: this.z + (Math.random() - 0.5) * 0.8 * this.scale, vy: 0.5, life: 1.1, size: 0.2 * this.scale, color: c.set(this.mob.bolt ?? bossColor(this.mob)).multiplyScalar(0.55) });
      if (this.mob?.gilt && Math.random() < 0.12) p.emit({ x: this.x + (Math.random() - 0.5) * this.scale, y: this.heart * (0.4 + Math.random() * 1.6), z: this.z + (Math.random() - 0.5) * this.scale, vy: 0.25, life: 0.8, size: 0.13, color: c.set('#ffd884') });
      if (this.mob?.boss) p.emit({ x: this.x + (Math.random() - 0.5) * 2, y: Math.random() * 4, z: this.z + (Math.random() - 0.5) * 2, vy: 1.4, life: 0.9, size: 0.2, color: c.set(bossColor(this.mob)) });
    }
  }

  /** What hangs in the air by a shoulder: the second and third children are its wings. */
  private hover(pet: THREE.Group, dt: number, now: number, p: Particles) {
    const { beat, sweep, mote, side } = pet.userData as { beat: number; sweep: number; mote: string; side: number };
    pet.visible = this.group.visible && !this.dead;
    if (!pet.parent) {
      this.group.parent?.add(pet);
      pet.position.set(this.x + 1, 2, this.z);
    }
    const a = this.group.rotation.y + side, front = Math.max(0, Math.sin(a) + Math.cos(a)) * 0.5;
    // Never between the hero and whoever is watching: there it goes up instead, over the shoulder.
    v.set(this.x + (Math.sin(a) - front) * 1.2, 1.95 + front * 0.75 + (this.mounted ? SADDLE : 0) + Math.sin(now * 2.6 + side) * 0.16, this.z + (Math.cos(a) - front) * 1.2);
    pet.position.lerp(v, Math.min(1, dt * 4));
    pet.rotation.y += Math.atan2(Math.sin(this.facing - pet.rotation.y), Math.cos(this.facing - pet.rotation.y)) * Math.min(1, dt * 6);
    pet.children[1].rotation.y = Math.sin(now * beat) * sweep;
    pet.children[2].rotation.y = -Math.sin(now * beat) * sweep;
    if (pet.visible && Math.random() < dt * 14) p.emit({ x: pet.position.x, y: pet.position.y - 0.15, z: pet.position.z, vy: -0.5, life: 0.6, size: 0.13, color: c.set(mote) });
  }

  dispose() {
    this.booth?.dispose();
    this.group.removeFromParent();
    this.pet?.removeFromParent();
    this.sprite?.removeFromParent();
    this.steed?.dispose();
    if (this.aura) (this.aura.material as THREE.Material).dispose();
    if (this.bubble) (this.bubble.material as THREE.Material).dispose();
    this.rig.dispose();
  }
}

// ---------------------------------------------------------------- the Auto-Loot Imp

let impParts: { body: THREE.BufferGeometry; wing: THREE.BufferGeometry; mat: THREE.Material; wingMat: THREE.Material } | null = null;
function makeImp() {
  if (!impParts) {
    const e = new THREE.Shape();
    e.moveTo(0, 0); e.quadraticCurveTo(0.12, 0.24, 0.36, 0.26); e.lineTo(0.46, 0.06); e.quadraticCurveTo(0.36, 0.08, 0.33, -0.05); e.quadraticCurveTo(0.24, 0.03, 0.2, -0.11); e.quadraticCurveTo(0.12, -0.02, 0, -0.08);
    const g = new THREE.ShapeGeometry(e, 6);
    impParts = {
      body: impBody(), wing: g, mat: rigMaterial().mat,
      wingMat: new THREE.MeshStandardMaterial({ color: '#8c2016', roughness: 0.55, side: THREE.DoubleSide, emissive: '#5a0c06' }),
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
  group.userData = { beat: 17, sweep: 0.75, mote: '#ff5a2a', side: 2.3 };
  return group;
}
function impBody() {
  const r = new RigBuilder(), h = '#b8301f', c = new Clay(0.018, { c: h, layer: Skin.scale, k: 0.03 }), bone = { c: '#e6d6a8', layer: Skin.bone };
  c.ball(0, [0, 0, 0], [0.12, 0.135, 0.11]).ball(0, [0, -0.02, 0.05], [0.085, 0.095, 0.075], { c: '#e07a4a' }).ball(0, [0, 0.2, 0.035], [0.125, 0.11, 0.115]).ball(0, [0, 0.16, 0.12], [0.06, 0.045, 0.05]);
  c.pair(0, 0, (n, q) => {
    c.limb(n, [q * 0.1, 0.23, 0.0], [q * 0.22, 0.3, -0.05], 0.035, 0.008).ball(n, [q * 0.05, 0.235, 0.135], [0.03, 0.026, 0.03], { mode: 'cut', k: 0.015 });
    c.limb(n, [q * 0.1, 0.04, 0.03], [q * 0.15, -0.05, 0.11], 0.032, 0.024).limb(n, [q * 0.06, -0.1, 0.0], [q * 0.08, -0.2, 0.06], 0.045, 0.026);
  });
  r.clay(c);
  r.pair(P.ball, 0, { c: '#ffe25a', glow: 1.5, at: [0.05, 0.235, 0.118], scale: [0.048, 0.044, 0.04] }); r.pair(P.ball, 0, { c: '#1a0a04', at: [0.05, 0.235, 0.1365], scale: [0.013, 0.032, 0.01] });
  r.pair(tube([[0.055, 0.28, 0.03], [0.1, 0.36, 0.02], [0.085, 0.45, 0.05]], [0.026, 0.018, 0.002], { seg: 6 }), 0, bone); r.pair(P.cone, 0, { ...bone, at: [0.022, 0.142, 0.166], rot: [Math.PI, 0, 0], scale: [0.013, 0.03, 0.013] });
  r.add(tube([[0, -0.08, -0.08], [0, -0.17, -0.2], [0.04, -0.12, -0.32], [0.02, -0.02, -0.36]], [0.034, 0.02, 0.013, 0.008], { seg: 6 }), 0, { c: h, layer: Skin.scale }); r.add(P.spike, 0, { c: '#6a1810', at: [0.018, 0.02, -0.366], scale: [0.07, 0.09, 0.025] });
  return r.build();
}
