import * as THREE from 'three';
import { ASCEND_LEVEL, CLASSES, ITEMS, isJewel, isMelee, type ClassId } from '../shared/data';
import { BALL, pitched } from '../shared/ball';
import { F, type AskView, type BallView, type Appearance, type DropView, type DuelView, type EventView, type GameEvent, type Me, type Personal, type ServerMsg } from '../shared/protocol';
import { EXALTED, pieceName, readOpts } from '../shared/options';
import { DUEL } from '../shared/rivalry';
import { MATES } from '../shared/companions';
import { WYRM } from '../shared/raids';
import { CAST_GAP, SKILLS, needsAim } from '../shared/skills';
import { className, pointsPerLevel, trialOf } from '../shared/trials';
import { KEEP_STEPS, MUSTER_HALVES, eventWindow, isEvent, keepBoxes } from '../shared/events';
import { LOOT_RADIUS, NPC_RANGE, PORTAL_RADIUS, TRAVEL, ZONES, entryLevel, isTown, sees, step, type Npc, type Portal, type ZoneId } from '../shared/world';
import { Net } from './api';
import { audio } from './audio';
import { music } from './music';
import { Actor, bossColor, setAloft } from './gfx/actor';
import { BallField } from './gfx/ballfield';
import { Bout } from './gfx/bout';
import { Fx, Particles, dropMesh } from './gfx/fx';
import { Steed, isSteed } from './gfx/mates';
import { npcGeometry } from './gfx/models';
import { blessed, comboBurst, doom, perform, rise, shoot, summons, type Stage } from './gfx/spells';
import { Contacts } from './gfx/ground';
import { Post } from './gfx/post';
import { environment } from './gfx/rig';
import { detail } from './gfx/sculpt';
import { fireLight, sharedTime, world } from './gfx/shading';
import { initSurfaces } from './gfx/surfaces';
import { PLAINS_GATE, SPIRE_GATE, gateColor, setGateOpen } from './gfx/gate';
import { MOODS, NIGHT, Scenery } from './gfx/scenery';
import { Overlay } from './gfx/overlay';
import { isTouch, store } from './state';
import { soldText } from './ui/stalls';

interface DropActor extends DropView { mesh: THREE.Group; born: number }
export type Interactable = { kind: 'npc'; npc: Npc } | { kind: 'portal'; portal: Portal } | { kind: 'stall'; keeper: Actor } | { kind: 'own' };

export interface GameHooks {
  toast(text: string, tone?: 'good' | 'bad' | 'rare'): void;
  banner(title: string, sub?: string): void;
  openNpc(id: Npc['id']): void;
  prompt(i: Interactable | null): void;
  /** The hero has walked out of a town that has no walls. */
  strayed(): void;
  /** The player wants to see their own stall. */
  openStall(): void;
  died(until: number, duel?: boolean): void;
  inventoryChanged(): void;
  kicked(why: string): void;
  heard(name: string, text: string, to: 'all' | 'party' | 'guild'): void;
  /** Good news from the server. */
  note(text: string): void;
  /** What the whole land talks about. */
  news(text: string): void;
  asked(a: AskView): void;
  /** A player was clicked, at this point on the screen. */
  met(a: Actor, x: number, y: number): void;
  /** An empty place on the bar was pressed. */
  openSkills(place: number): void;
}

const v = new THREE.Vector3();

export class Game {
  net = new Net();
  hooks!: GameHooks;
  actors = new Map<number, Actor>();
  meId = 0;
  targetId = 0;
  hoverId = 0;
  /** Lowers resolution, then drops bloom, then half the grass, then shadows, when frames run long. */
  adaptive = true;

  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(38, 1, 1, 160);
  private hemi = new THREE.HemisphereLight('#fff', '#000', 1);
  private sun = new THREE.DirectionalLight('#fff', 1);
  private lamps: THREE.PointLight[] = [];
  /** Dim light that travels with the hero, so they never vanish between braziers. */
  private lantern = new THREE.PointLight('#ffe2c4', 17, 10, 1.6);
  private particles: Particles;
  private post: Post;
  private contacts = new Contacts(96);
  private fx: Fx;
  private overlay: Overlay;
  private scenery: Scenery | null = null;
  private npcs: { npc: Npc; actor: Actor }[] = [];
  private drops = new Map<number, DropActor>();
  private bouts = new Map<number, Bout>();
  /** The pit while a game of hollowball is on. */
  field: BallField | null = null;
  private ring: THREE.Mesh;
  private fire = new THREE.Color();
  private mode: 'lobby' | 'zone' = 'lobby';
  private lobby: { actors: Actor[]; count: number } = { actors: [], count: 0 };
  private focus = new THREE.Vector3();
  private shake = 0;
  /** Pixels covered by an open window. The view slides over so the hero stays in the middle of what is left. */
  dock = 0;
  private slid = 0;

  // Local prediction.
  private pos = { x: 0, z: 0 };
  private srv = { x: 0, z: 0 };
  private goal: { x: number; z: number } | null = null;
  private stick = { x: 0, y: 0, on: false };
  private stickSent = 0;
  private stickDir = 9;
  private errand: Interactable | null = null;
  private prompted: Interactable | null = null;
  private pausedAutoUntil = 0;
  private queued: { id: string; until: number } | null = null;
  /** No skill can follow the last one before this. */
  private busyUntil = 0;
  /** Where the hero leaps to, while they are in the air. */
  private dash: { x: number; z: number; t: number } | null = null;
  /** Where the mouse last was, for skills that go to a place. */
  private pointer: [number, number] | null = null;

  private last = performance.now();
  private time = 0;
  private ratio = 1;
  private sparse = false;
  private frames = 0;
  private frameMs = 0;
  private span: number[] = [];
  private calm = 0;

  constructor(canvas: HTMLCanvasElement, overlayEl: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.post = new Post(this.renderer, isTouch);
    // The post chain has its own film curve. Without float targets the renderer falls back to its built-in one.
    this.renderer.toneMapping = this.post.supported ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.ratio = Math.min(window.devicePixelRatio, 2);
    detail.low = isTouch;
    initSurfaces(this.renderer, isTouch);

    this.sun.castShadow = true;
    const s = this.sun.shadow;
    s.mapSize.setScalar(isTouch ? 1024 : 2048);
    Object.assign(s.camera, { left: -21, right: 21, top: 21, bottom: -21, near: 5, far: 90 });
    s.bias = -0.0006;
    s.normalBias = 0.035;
    this.scene.add(this.hemi, this.sun, this.sun.target);
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight('#ff9238', 0, 15, 1.7);
      this.lamps.push(l);
      this.scene.add(l);
    }
    this.particles = new Particles(isTouch ? 800 : 1800);
    this.fx = new Fx(this.particles, this.camera);
    this.overlay = new Overlay(overlayEl);
    this.overlay.muted = store.muted;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.72, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff4a3a', transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.ring.visible = false;
    this.scene.add(this.particles.points, this.fx.group, this.ring, this.lantern, this.contacts.mesh);

    this.net.onMessage = (m) => this.receive(m);
    addEventListener('resize', () => this.resize());
    this.resize();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  private resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    this.post.resize(Math.floor(w * this.ratio), Math.floor(h * this.ratio));
    this.camera.aspect = w / h;
    // Portrait screens see a narrow slice, so widen the lens and step back.
    this.camera.fov = w < h ? 48 : 38;
    this.camera.updateProjectionMatrix();
    this.overlay.resize(w, h);
    this.pxScale = (h * this.ratio) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    this.particles.setScale(this.pxScale);
  }

  // ================================================================ scenes

  /** Pixels covered by one metre, one metre away. */
  private pxScale = 1;
  private mood = NIGHT;
  private setZone(id: ZoneId) {
    this.clearZone();
    const night = this.mode === 'lobby', m = night ? NIGHT : MOODS[id];
    this.scenery = new Scenery(id, isTouch, m);
    if (this.scenery.storm) this.scenery.storm.thunder = () => setTimeout(() => audio.rumble(0.35), 700 + Math.random() * 900);
    this.mood = m;
    setAloft(!!ZONES[id].wings);
    if (this.sparse) this.scenery.thin();
    this.scene.add(this.scenery.group);
    this.scene.background = new THREE.Color(m.fog);
    this.scene.fog = new THREE.Fog(m.fog, m.near, m.far);
    this.hemi.color.set(m.hemi[0]);
    this.hemi.groundColor.set(m.hemi[1]);
    this.hemi.intensity = m.hemi[2];
    this.sun.color.set(m.key[0]);
    this.sun.intensity = m.key[1];
    this.fire.set(m.fire);
    this.scene.environment = environment(this.renderer, night ? 'night' : id, ...m.env);
    this.scene.environmentIntensity = 0.55;
    const zone = ZONES[id];
    for (const n of zone.npcs) {
      const a = new Actor({ k: 'p', id: -1, n: n.name, c: n.look === 'alder' ? 'ranger' : n.id === 'shop' || n.id === 'oath' || n.id === 'herald' || n.id === 'widow' || n.id === 'stable' ? 'warlock' : 'knight', l: 1, r: 0, a: BARE, x: n.x, z: n.z, h: 100, f: 0 });
      a.rig.setGeometry(npcGeometry(n.look ?? n.id));
      a.facing = n.rot;
      this.scene.add(a.group);
      this.npcs.push({ npc: n, actor: a });
      this.overlay.labels.push({ x: n.x, y: 2.5, z: n.z, text: n.name, sub: n.title, color: '#ffd98a', size: 13, range: 26 });
    }
    const rail = !night && zone.circles.find((c) => c.prop === 'rail');
    if (rail) {
      this.tied = new Steed('duskmare');
      this.tied.group.position.set(rail.x, 0, rail.z);
      this.tied.group.rotation.y = rail.rot - 0.55;
      this.scene.add(this.tied.group);
    }
    if (!isEvent(id) || id === 'keep') for (const p of zone.portals) this.overlay.labels.push({ x: p.x, y: p.land ? (p.level ? 4.4 : 2.2) : 6.6, z: p.z, text: p.name, color: `#${new THREE.Color(gateColor(id, p.to)).lerp(new THREE.Color('#fff'), 0.45).getHexString()}`, size: 14, range: 32 });
  }
  /** The mare that waits outside the stable. */
  private tied: Steed | null = null;
  /** The last stride of the hero's mount that was heard. */
  private stride = 0;
  private clearZone() {
    this.tied?.dispose();
    this.tied = null;
    this.actors.forEach((a) => a.dispose());
    this.actors.clear();
    this.drops.forEach((d) => d.mesh.removeFromParent());
    this.drops.clear();
    this.npcs.forEach((n) => n.actor.dispose());
    this.npcs = [];
    this.lobby.actors.forEach((a) => a.dispose());
    this.lobby.actors = [];
    this.fx.clear();
    this.overlay.clear();
    this.scenery?.group.removeFromParent();
    this.scenery?.dispose();
    this.scenery = null;
    this.targetId = this.hoverId = 0;
    this.goal = this.errand = this.queued = this.dash = null;
  }

  /** Title and character screens: heroes on the plaza at night, seen from the front. */
  showLobby(looks: { cls: ClassId; look: Appearance }[]) {
    music.play('title');
    if (this.mode !== 'lobby' || !this.scenery) { this.mode = 'lobby'; this.setZone('haven'); }
    this.npcs.forEach((n) => (n.actor.group.visible = false));
    this.overlay.labels = [];
    this.lobby.actors.forEach((a) => a.dispose());
    this.lobby.count = looks.length;
    this.lobby.actors = looks.map((l, i) => {
      const o = (i - (looks.length - 1) / 2) * 2.05;
      const a = new Actor({ k: 'p', id: -2 - i, n: '', c: l.cls, l: 1, r: 0, a: { ...l.look, mate: isSteed(l.look.mate) ? undefined : l.look.mate }, x: LOBBY.x + o * 0.707, z: LOBBY.z - o * 0.707 - (looks.length > 1 && i !== 1 ? 0.5 : 0), h: 100, f: 0 });
      a.facing = Math.PI / 4;
      a.group.rotation.y = a.facing;
      this.scene.add(a.group);
      return a;
    });
  }
  play(charId: string) { this.net.connect(charId); }
  leave() {
    this.net.close();
    store.me = null;
    store.character = null;
    store.party = null;
    store.guild = null;
    this.overlay.mates.clear();
    this.enlist();
    this.clearRivals();
    store.deal = store.stall = store.own = null;
    this.mode = 'lobby';
    this.setZone('haven');
  }

  // ================================================================ server messages

  private get me() { return this.actors.get(this.meId) ?? null; }
  get self() { return this.me; }
  /** Loot on the ground that this hero may have. */
  get spoils() { return [...this.drops.values()].filter((d) => d.o === this.meId); }
  /** Map coordinates counted from the far corner, the way players tell each other where to meet. */
  get where() { const half = ZONES[store.zone].half; return { x: Math.round(this.pos.x + half), z: Math.round(this.pos.z + half) }; }

  /** Why the last land let go of the hero, told once they stand in the next. */
  private farewell = '';
  private receive(m: ServerMsg) {
    switch (m.t) {
      case 'welcome': {
        this.mode = 'zone';
        this.net.keepAwake = !ZONES[m.zone].safe;
        const fresh = store.zone !== m.zone || !this.scenery || !store.me;
        store.zone = m.zone;
        store.event = m.event;
        this.shape(m.event);
        this.setZone(m.zone);
        this.scenery?.contest(m.event, true, store.serverNow());
        music.play(m.zone);
        store.skew = m.now - Date.now();
        store.me = m.me;
        this.timers(m.me);
        this.meId = m.you;
        m.ents.forEach((e) => this.spawn(e));
        m.drops.forEach((d) => this.addDrop(d, true));
        this.clearRivals();
        this.fights(m.duels ?? [], true);
        ZONES.arena.pit!.shut = false;
        this.pitch(m.ball ?? null, true);
        if (m.at) this.field?.spot(m.at, true);
        const me = this.me!;
        this.pos = { x: me.x, z: me.z };
        this.srv = { ...this.pos };
        this.focus.set(me.x, 0, me.z);
        this.prime();
        // A trade never outlasts the connection it was made on. A party does, and the server says so in a moment.
        store.deal = store.stall = store.own = null;
        store.emit('zone', 'me', 'event', 'cooldown', 'deal', 'people', 'buffs', 'duel', 'stall', 'ball');
        if (fresh) this.hooks.banner(ZONES[m.zone].name, ZONE_TEXT[m.zone]);
        this.hooks.inventoryChanged();
        if (this.farewell) this.hooks.toast(this.farewell, 'bad');
        this.farewell = '';
        return;
      }
      case 's':
        if (this.mode !== 'zone') return;
        m.c.n?.forEach((e) => this.spawn(e));
        m.c.u?.forEach(([id, x, z, hp, flags]) => {
          const a = this.actors.get(id);
          if (!a) return;
          a.hp = hp;
          a.flags = flags;
          if (id === this.meId) this.srv = { x, z };
          a.target(x, z);
        });
        m.c.ev?.forEach((e) => this.event(e));
        m.c.g?.forEach((id) => this.remove(id));
        m.c.dn?.forEach((d) => this.addDrop(d, false));
        m.c.dg?.forEach(([id, by]) => this.takeDrop(id, by));
        if (m.c.sp) this.contest(m.c.sp);
        if (m.c.du) this.fights(m.c.du);
        if (m.c.bv !== undefined) this.pitch(m.c.bv);
        if (m.c.b) this.field?.spot(m.c.b);
        if (m.p) this.personal(m.p);
        return;
      case 'zone':
        this.farewell = m.why!;
        return;
      case 'kick':
        this.hooks.kicked(m.why);
        return;
    }
  }

  private spawn(e: Parameters<Actor['refresh']>[0]) {
    const old = this.actors.get(e.id);
    if (old) {
      old.refresh(e);
      if (e.id === this.meId && Math.hypot(e.x - this.pos.x, e.z - this.pos.z) > 5) { this.pos = { x: e.x, z: e.z }; this.srv = { ...this.pos }; this.goal = null; }
      return;
    }
    const a = new Actor(e);
    if (e.k === 'm' && performance.now() < this.called.until && this.called.at.some(([x, z]) => Math.hypot(x - e.x, z - e.z) < 1.5)) a.emerge = 1;
    this.actors.set(e.id, a);
    this.scene.add(a.group);
    if (e.k === 'p' && this.mode === 'zone') store.emit('people');
  }
  /** Where a lord's helpers are about to climb out of the ground. */
  private called: { at: [number, number][]; until: number } = { at: [], until: 0 };
  private remove(id: number) {
    const a = this.actors.get(id);
    if (!a) return;
    a.dispose();
    this.actors.delete(id);
    if (id === this.targetId) this.setTarget(0);
    if (a.hero) store.emit('people');
  }

  private timers({ cd, bf }: Partial<Me>) {
    const now = performance.now();
    if (cd) { store.ready = Object.fromEntries(Object.entries(cd).map(([id, ms]) => [id, now + ms])); store.emit('cooldown'); }
    if (bf) { store.buffs = bf.map(([id, ms]) => ({ id, until: now + ms })); store.emit('buffs'); }
  }
  private personal(p: Personal) {
    const me = this.me;
    if (p.me && store.me) {
      const wasDead = store.me.hp <= 0;
      this.timers(p.me);
      Object.assign(store.me, p.me);
      this.overlay.combo = store.me.ch;
      if (wasDead && store.me.hp > 0) this.hooks.died(0);
      store.emit('me');
    }
    if (me && p.xp) this.overlay.float(me.x, 2.5, me.z, `+${p.xp.toLocaleString('en')} exp`, '#c9a4ff', 13, 1.3);
    if (me && p.g) {
      this.overlay.float(me.x, 1.9, me.z, `+${p.g.toLocaleString('en')} gold`, '#ffcf4a', 13, 1.2);
      audio.coin();
    }
    p.got?.forEach((g) => {
      const b = ITEMS[g.b];
      this.hooks.toast(`${pieceName(g.b, g.up, g.op)}${g.q > 1 ? ` x${g.q}` : ''}`, b.kind !== 'gear' || readOpts(g.op).ex ? 'rare' : 'good');
    });
    if (p.got) this.hooks.inventoryChanged();
    p.msg?.forEach((t) => this.hooks.toast(t, 'bad'));
    p.note?.forEach((t) => this.hooks.note(t));
    p.say?.forEach(([n, t]) => {
      this.hooks.heard(n, t, 'party');
      this.bubble([...this.actors.values()].find((a) => a.hero && !a.hero.bot && a.name === n), t, 'party');
    });
    p.gsay?.forEach(([n, t]) => {
      this.hooks.heard(n, t, 'guild');
      this.bubble([...this.actors.values()].find((a) => a.hero && !a.hero.bot && a.name === n), t, 'guild');
    });
    if (p.guild !== undefined) { store.guild = p.guild; this.enlist(); store.emit('guild', 'people'); }
    if (p.odds) {
      store.odds = new Set(p.odds);
      this.overlay.odds = store.odds;
      if (this.wish && store.odds.has(this.wish.id)) { const { id, until } = this.wish; this.wish = null; if (performance.now() < until && this.canAct()) { this.setTarget(id); this.goal = null; } }
    }
    if (p.party !== undefined) { store.party = p.party; this.overlay.mates = new Set(p.party?.m.map((m) => m.n)); store.emit('party', 'people'); }
    if (p.deal !== undefined) {
      const over = !p.deal && store.deal;
      store.deal = p.deal;
      store.emit('deal');
      if (over) this.hooks.inventoryChanged();
    }
    if (p.stall !== undefined) store.stall = p.stall;
    if (p.own !== undefined) { store.own = p.own; this.hooks.inventoryChanged(); }
    if (p.stall !== undefined || p.own !== undefined) store.emit('stall');
    if (p.sold) {
      p.sold.forEach((s) => this.hooks.note(soldText(s)));
      if (me) {
        this.overlay.float(me.x, 1.9, me.z, `+${p.sold.reduce((n, s) => n + s.p, 0).toLocaleString('en')} gold`, '#ffcf4a', 15, 1.6);
        this.particles.burst(me.x + 0.6, 1, me.z + 0.6, 26, GOLD, { speed: 2.6, life: 0.8, size: 0.12, up: 3, g: 9 });
      }
      audio.coin();
      this.hooks.inventoryChanged();
    }
    p.ask?.forEach((a) => this.hooks.asked(a));
  }

  isMate(a: Actor) { return !!a.hero && !a.hero.bot && this.overlay.mates.has(a.name); }
  private bubble(a: Actor | undefined, text: string, to: 'all' | 'party' | 'guild' = 'all') {
    if (a && !store.muted.has(a.name)) this.overlay.say(a.id, text, to);
  }
  /** Shows friend and foe over the heads of everyone in a guild. */
  private enlist() { this.overlay.guild = store.guild?.name ?? ''; this.overlay.enemy = store.guild?.war?.n ?? ''; }

  // ================================================================ duels

  /** The duel this hero is in, or else the one they are standing close enough to watch. */
  get duel(): DuelView | null {
    const mine = store.duels.find((d) => d.a.some((h) => h.id === this.meId));
    return mine ?? store.duels.find((d) => Math.hypot(d.x - this.pos.x, d.z - this.pos.z) < DUEL.ring + 8) ?? null;
  }
  get dueling() { return store.duels.some((d) => d.p !== 'over' && d.a.some((h) => h.id === this.meId)); }
  /** Where nobody draws a blade against another hero. */
  get sheltered() { const z = ZONES[store.zone]; return !!z.safe || Math.hypot(this.pos.x - z.spawn.x, this.pos.z - z.spawn.z) < z.safeRadius; }
  private clearRivals() {
    store.duels = [];
    store.odds = new Set();
    this.overlay.odds = store.odds;
    this.wish = null;
    for (const b of this.bouts.values()) b.dispose();
    this.bouts.clear();
    this.field?.dispose();
    this.field = this.run = store.ball = null;
  }

  // ================================================================ hollowball

  /** Which side this hero plays on, or -1 when they do not. */
  get playing(): 0 | 1 | -1 { const b = store.ball; return (b && pitched(b.p) ? b.a.findIndex((t) => t?.m.includes(this.meId)) : -1) as 0 | 1 | -1; }
  /** The colour of the side somebody plays on. */
  sideColor(id: number) { const s = this.field?.sideOf(id); return s === undefined ? undefined : this.field!.dyes[s]; }
  /** What the hero means to do with the ball once they reach it: shoot at the goal, kick it to the pointer, or straight on. */
  private run: { aim: 'goal' | 'pointer' | 'ahead'; until: number; sent: number } | null = null;
  private booted = 0;
  private told = false;
  private pitch(v: BallView | null, quiet = false) {
    const was = store.ball, pit = ZONES[store.zone].pit, shut = pitched(v?.p);
    store.ball = v;
    if (pit) pit.shut = shut;
    if (v && pit && shut) {
      if (this.field?.closing) { this.field.dispose(); this.field = null; }
      if (!this.field) { this.field = new BallField(v, pit.r, quiet); this.scene.add(this.field.group); }
      this.field.set(v);
    } else this.field?.sink();
    if (v && this.field && !quiet && v.p !== was?.p) this.turn(v, was?.p, this.field);
    store.emit('ball');
  }
  /** The game has come to its next part. */
  private turn(v: BallView, was: BallView['p'] | undefined, f: BallField) {
    const side = this.playing, [a, b] = v.a, names = [a.n, b!.n];
    if (v.p === 'ready') {
      this.run = null;
      if (side >= 0) { this.goal = this.errand = null; this.setTarget(0); }
      if (was !== 'goal') this.hooks.banner(`${a.n} against ${b!.n}`, side < 0 ? `The first side with ${BALL.goals} goals wins.` : `You play for ${names[side]}. Shoot at the ${side ? 'west' : 'east'} goal.`);
      audio.ding();
      // Told while everyone waits, so that it is gone from over the ball by the time of the horn.
      if (side >= 0 && !this.told) {
        this.told = true;
        this.hooks.toast(isTouch ? 'Tap the ball to run up and shoot. The large button kicks it the way you are going.' : 'Click the ball to run up and shoot. Space kicks it to the pointer.');
      }
    }
    if (v.p === 'on') {
      audio.horn();
      if (side >= 0) { const t = f.target(side as 0 | 1); this.overlay.float(t.x * 0.86, 2.2, 0, 'Shoot here', '#ffe9b0', 19, 2.6); }
    }
    if (v.p === 'goal' && v.g) {
      const { n, side: s, own } = v.g, to = f.at, c = new THREE.Color(f.dyes[s]);
      this.run = null;
      f.net((1 - s) as 0 | 1);
      this.scenery?.crowd?.cheer(1.6);
      audio.crowd(1.4);
      this.particles.burst(to.x * 0.93, 1.2, to.z, 60, c.clone().multiplyScalar(1.5), { speed: 5.5, life: 1.2, size: 0.24, up: 4, g: 7 });
      this.fx.shock(to.x * 0.9, to.z, 5, f.dyes[s], 0.9);
      this.fx.beam(to.x, to.z, 0.7, 8, f.dyes[s], 1.3);
      this.hooks.banner(`Goal for ${names[s]}`, `${own ? `${n} put it into their own goal` : n ? `${n} scored` : 'It rolled in'}. It is ${v.s[0]} to ${v.s[1]}.`);
      if (side === s) audio.forgeWin();
    }
    if (v.p === 'over' && v.w !== undefined) {
      this.run = null;
      const [p, q] = v.w === 1 ? [v.s[1], v.s[0]] : v.s;
      this.hooks.banner(v.w === -1 ? 'Nobody wins' : side === v.w ? 'You have won' : `${names[v.w]} wins`, v.w === -1 ? `It ends ${p} all.` : `${p} to ${q}.`);
      this.scenery?.crowd?.cheer(1.6);
      audio.crowd(1.3);
      if (side === v.w) audio.levelUp();
    }
  }
  /** Makes for the ball and kicks it on arrival. */
  private boot(aim: 'goal' | 'pointer' | 'ahead') {
    if (!this.canAct() || store.ball?.p !== 'on') return;
    this.setTarget(0);
    this.errand = null;
    this.run = { aim, until: performance.now() + (aim === 'goal' ? 6000 : 2500), sent: 0 };
    this.chase(performance.now());
  }
  private chase(now: number) {
    const r = this.run, f = this.field, side = this.playing;
    if (!r || !f) return;
    if (now > r.until || side < 0 || store.ball?.p !== 'on' || !this.canAct()) { this.run = null; return; }
    if (now < this.booted) return;
    if (Math.hypot(f.at.x - this.pos.x, f.at.z - this.pos.z) <= BALL.reach && f.at.y < 1.7) {
      const to = this.aimed(r.aim, side as 0 | 1);
      this.net.send({ t: 'kick', x: Math.round(to.x * 100) / 100, z: Math.round(to.z * 100) / 100 });
      this.booted = now + BALL.kickMs;
      this.run = null;
      if (!this.stick.on) { this.goal = null; this.net.send({ t: 'stop' }); }
      this.me!.face(to.x, to.z);
      return;
    }
    // A thumb on the stick steers. Without one, the hero runs to where the ball is.
    if (this.stick.on) return;
    this.goal = { x: f.at.x, z: f.at.z };
    if (now - r.sent > 140) { r.sent = now; this.net.send({ t: 'mv', x: Math.round(f.at.x * 100) / 100, z: Math.round(f.at.z * 100) / 100 }); }
  }
  private aimed(aim: 'goal' | 'pointer' | 'ahead', side: 0 | 1) {
    const f = this.field!, t = f.target(side), corner = () => ({ x: t.x * 1.2, z: (Math.random() < 0.5 ? -1 : 1) * 1.15 });
    if (aim === 'goal') return corner();
    const at = aim === 'pointer' && !isTouch && this.pointer && this.ground(...this.pointer);
    if (at) return at;
    const dir = this.stick.on && this.stickDir < 9 ? this.stickDir : this.me!.facing, goal = Math.atan2(t.x - f.at.x, t.z - f.at.z);
    // Thumbs are not that exact. Whoever means the goal gets it.
    if (Math.abs(Math.atan2(Math.sin(dir - goal), Math.cos(dir - goal))) < 0.4) return corner();
    return { x: f.at.x + Math.sin(dir) * 12, z: f.at.z + Math.cos(dir) * 12 };
  }
  private onBall(cx: number, cy: number) {
    const f = this.field;
    if (!f || this.playing < 0 || store.ball?.p !== 'on') return false;
    v.set(f.at.x, f.at.y + BALL.r, f.at.z).project(this.camera);
    const x = (v.x * 0.5 + 0.5) * innerWidth, y = (-v.y * 0.5 + 0.5) * innerHeight;
    v.set(f.at.x, f.at.y + BALL.r * 2, f.at.z).project(this.camera);
    return Math.hypot(cx - x, cy - y) < Math.abs((-v.y * 0.5 + 0.5) * innerHeight - y) * (isTouch ? 2.6 : 1.9) + 4;
  }
  /** The ball is close enough for the large button on a phone to kick it. */
  get kicks() { const f = this.field; return !!f && this.playing >= 0 && store.ball?.p === 'on' && Math.hypot(f.at.x - this.pos.x, f.at.z - this.pos.z) < 5; }
  /** The large button on a phone: it kicks the ball when that is near, and strikes otherwise. */
  strike() {
    if (this.kicks) return this.boot('ahead');
    this.attackNearest();
  }

  private fights(list: DuelView[], quiet = false) {
    const old = new Map(store.duels.map((d) => [d.id, d]));
    store.duels = list;
    for (const [id, b] of this.bouts) if (!list.some((d) => d.id === id)) { b.dispose(); this.bouts.delete(id); }
    for (const d of list) {
      const was = old.get(d.id), i = d.a.findIndex((h) => h.id === this.meId), b = this.bouts.get(d.id);
      if (b) b.set(d); else { const n = new Bout(d); this.bouts.set(d.id, n); this.scene.add(n.group); }
      if (was?.p === d.p || quiet) continue;
      const vol = this.vol(d.x, d.z);
      if (d.p === 'ready') {
        if (i >= 0) { this.goal = this.errand = null; this.setTarget(0); this.hooks.banner(was ? `${d.s[i]} to ${d.s[1 - i]}` : `You against ${d.a[1 - i].n}`, was ? undefined : `The first to bring the other down ${DUEL.falls} times wins.`); }
        audio.ding();
      }
      if (d.p === 'on') { if (i >= 0 || vol > 0.3) audio.horn(); this.fx.shock(d.x, d.z, DUEL.ring, '#ff8a4a', 0.9); }
      if (d.p === 'over' && i >= 0) {
        const won = d.w === this.meId;
        if (won) audio.levelUp();
        this.hooks.banner(d.w === undefined ? 'You part as equals' : won ? 'The duel is yours' : `${d.a[1 - i].n} wins the duel`, `${d.s[i]} to ${d.s[1 - i]}`);
      }
      if (d.p === 'over' && d.w !== undefined) { const w = this.actors.get(d.w); if (w) this.fx.beam(w.x, w.z, 0.6, 7, '#ffdf9a', 1.4); }
    }
    store.emit('duel');
  }

  /** Other heroes are fair game here, and nobody can be told from anybody else. */
  get rivals() { return store.event?.id === 'muster' && store.event.phase === 'on'; }
  foe(a: Actor) { return a.foe || store.odds.has(a.id) || (this.rivals && !!a.hero && a.id !== this.meId); }
  /** Some events change the lie of the land while they last. The hero's own steps are worked out here, so this side has to know. */
  private shape(e: EventView | null) {
    if (e?.id === 'keep') ZONES.keep.boxes = keepBoxes(e.step >= 3);
    if (e?.id === 'muster') ZONES.muster.half = e.half ?? MUSTER_HALVES[0];
  }
  private contest(e: EventView) {
    const old = store.event, news = old?.phase !== e.phase || old.step !== e.step;
    store.event = e;
    this.shape(e);
    this.overlay.rivals = this.rivals;
    this.scenery?.contest(e, false, store.serverNow());
    store.emit('event');
    const say = this.hooks.banner;
    if (e.id === 'keep' && e.who !== old?.who && e.phase === 'on') {
      if (e.who) { audio.horn(); say(e.who === this.me?.name ? 'You carry the Dawnbrand' : `${e.who} carries the Dawnbrand`, e.who === this.me?.name ? 'Take it to Lady Corisande at the landing.' : 'Keep them alive until it is home.'); }
      else if (old?.who) say('The Dawnbrand has fallen', 'Somebody has to pick it up.');
    }
    if (!news) {
      if (e.id === 'muster' && e.phase === 'on' && e.half !== old?.half) { audio.rumble(1); this.shake = 0.8; }
      return;
    }
    if (e.id === 'spire') {
      if (e.phase === 'on') { audio.horn(); say(e.step === e.steps ? 'The Crimson Warden comes' : `Wave ${e.step} of ${e.steps}`); }
      if (e.phase === 'won') { audio.levelUp(); say('The Spire is yours', 'Jewels and experience have been granted.'); }
      if (e.phase === 'lost') say('The Spire holds', 'You will be returned to Haven Citadel.');
    }
    if (e.id === 'keep') {
      const task = KEEP_STEPS[e.step - 1];
      if (e.phase === 'on' && task) {
        audio.horn();
        const [t, s] = ({ bridge: ['The bell has rung', 'Clear the bridge.'], gate: ['The bridge is yours', 'Break the gate.'], hall: ['The gate is down', 'Clear the hall. The Castellan is in it.'], reliquary: ['The hall is empty', 'Break the reliquary behind the last braziers.'], carry: ['The reliquary is open', 'Pick up the Dawnbrand and take it back over the bridge.'] } as const)[task];
        say(t, s);
      }
      if (e.phase === 'won') { audio.levelUp(); say('The Dawnbrand is home', 'Jewels and experience have been granted.'); }
      if (e.phase === 'lost') say('The night keeps the Keep', 'You will be returned to Haven Citadel.');
      this.widow();
    }
    if (e.id === 'muster') {
      if (e.phase === 'on' && old?.phase !== 'on') { audio.horn(); say('Fight', 'The last one standing wins.'); }
      else if (e.phase === 'on') { audio.rumble(1); this.shake = 0.8; }
      if (e.phase === 'won') { const mine = e.who === store.character?.name; if (mine) audio.levelUp(); say(mine ? 'You are the last one standing' : `${e.who} is the last one standing`, mine ? 'The Casket and the jewels are yours.' : undefined); }
    }
  }
  /** Lady Corisande says what she wants done next. */
  private widow() {
    const n = this.npcs.find((q) => q.npc.id === 'widow')?.npc, e = store.event;
    if (!n || !e) return;
    const task = KEEP_STEPS[e.step - 1];
    const words = e.phase === 'won' ? 'It is warm. All these years I thought it would be cold.' : e.phase === 'lost' ? 'Morning, and still not mine. Go home, all of you.' : e.phase === 'on' && task
      ? { bridge: 'They hold my bridge. Take it from them.', gate: 'My husband had that gate forged in one piece. Break it.', hall: 'The Castellan sits in my hall and calls it his. Clear it.', reliquary: 'He locked it in the reliquary, at the very end. Break that open too.', carry: 'Bring it to me. Into my hands, and nobody else\'s.' }[task]
      : 'Wait for the bell. Then take my house back.';
    this.overlay.say(-9, words, 'all', n);
  }

  /** How many of a raid are still standing in this land. */
  get raiders() { let n = 0; for (const a of this.actors.values()) if (a.mob && !a.dead && (a.mob.gilt || a.mob.id === WYRM)) n++; return n; }

  private vol(x: number, z: number) { return Math.max(0.05, 1 - Math.hypot(x - this.pos.x, z - this.pos.z) / 24); }

  private event(e: GameEvent) {
    switch (e[0]) {
      case 'atk': {
        const a = this.actors.get(e[1]), t = this.actors.get(e[2]);
        if (!a) return;
        if (t) a.face(t.x, t.z);
        const vol = this.vol(a.x, a.z);
        if (a.mob?.bolt && t) {
          const color = a.mob.bolt;
          const bow = a.mob.model === 'poacher';
          a.play(bow ? 'shoot' : 'cast');
          setTimeout(() => shoot(this.fx, a, t, bow ? 'arrow' : 'orb', color, bow ? 0.9 : 0.4 * a.scale), bow ? 160 : 260);
          if (bow) audio.bow(vol * 0.6); else audio.cast(vol * 0.5);
        } else if (a.mob || isMelee(a.cls!)) {
          a.play(a.mob?.boss ? 'smash' : 'swing');
          const col = a.mob ? (a.mob.boss ? bossColor(a.mob) : '#c8b8b0') : a.cls === 'riftblade' ? '#8ff5e4' : (a.hero!.a.weapon?.[1] ?? 0) >= 9 ? '#ffc05a' : '#dfe8ff';
          setTimeout(() => this.fx.slash(a.x, a.z, a.facing, col, a.scale * (a.mob ? 0.72 : 1)), a.mob?.boss ? 480 : 150);
          audio.slash(vol);
        } else if (t) {
          const bow = a.cls === 'ranger';
          a.play(bow ? 'shoot' : 'cast');
          setTimeout(() => shoot(this.fx, a, t, bow ? 'arrow' : 'orb', bow ? '#ffe9b0' : '#b06aff', bow ? 0.85 : 0.3), 110);
          if (bow) audio.bow(vol * 0.7); else audio.cast(vol * 0.6);
        }
        return;
      }
      case 'skill': return this.skill(e[1], e[2], e[3], e[4], e[5]);
      case 'combo': {
        const [, src, x, z] = e;
        comboBurst(this.stage(this.vol(x, z), src === this.meId), x, z);
        if (src === this.meId) this.overlay.float(x, 3, z, 'Combo', '#ffd23a', 25, 1.4);
        return;
      }
      case 'dmg': {
        const [, id, src, amount, how] = e, crit = how === 1, rare = how === 2;
        const t = this.actors.get(id);
        if (!t) return;
        if (!amount) { if (id === this.meId || src === this.meId) this.overlay.float(t.x, t.tall * 0.76 * t.scale, t.z, 'Miss', '#b8c8dc', 14); return; }
        t.hit();
        const h = t.tall * 0.76 * t.scale;
        if (id === this.meId) this.overlay.float(t.x, h, t.z, String(amount), how === 3 ? '#c8a890' : '#ff5a4a', how === 3 ? 13 : 15);
        else if (how === 4 || this.actors.get(src)?.master === this.meId) { if (src === this.meId || how !== 4) this.overlay.float(t.x, h, t.z, String(amount), how === 4 ? '#a4e85a' : '#c8f0d4', 14); }
        else if (src === this.meId) {
          this.overlay.float(t.x, h, t.z, crit || rare ? `${amount}!` : String(amount), rare ? EXALTED : crit ? '#ffd23a' : '#ffffff', rare ? 23 : crit ? 21 : 16);
          if (crit || rare) this.shake = Math.max(this.shake, 0.12);
        }
        audio.hit(this.vol(t.x, t.z) * (src === this.meId || id === this.meId ? 0.9 : 0.3));
        this.particles.burst(t.x, t.heart, t.z, src === this.meId ? 7 : 3, HIT, { speed: 3.2, life: 0.32, size: 0.13, g: 7 });
        return;
      }
      case 'die': {
        const a = this.actors.get(e[1]);
        if (!a) return;
        a.die();
        audio.die();
        if (a.mob) {
          this.particles.burst(a.x, 0.9, a.z, a.mob.boss ? 70 : 14, SOUL, { speed: a.mob.boss ? 6 : 2, life: 0.9, size: 0.28, up: 1.5, drag: 1.5 });
          if (a.mob.boss) { this.fx.shock(a.x, a.z, 9, bossColor(a.mob), 1); this.shake = 0.7; }
          if (this.targetId === a.id) this.setTarget(0);
          setTimeout(() => { if (this.actors.get(a.id) === a) this.remove(a.id); }, 2600);
        } else if (a.id === this.meId) {
          audio.fall();
          this.goal = this.errand = null;
          this.setTarget(0);
          this.hooks.died(performance.now() + (this.dueling ? DUEL.restMs : 4000), this.dueling || this.playing >= 0);
        }
        return;
      }
      case 'level': {
        const a = this.actors.get(e[1]);
        if (!a) return;
        a.level = e[2];
        this.fx.levelUp(a.x, a.z);
        if (e[1] === this.meId) { audio.levelUp(); { const c = store.character, t = c && trialOf(c.class, c.trial), land = c && TRAVEL.find((z) => z.level > 1 && entryLevel(z.id, c.class) === e[2]); this.hooks.banner(`Level ${e[2]}`, t?.level === e[2] ? 'Sister Averil in Haven Citadel has a trial for you.' : e[2] === ASCEND_LEVEL ? 'You may ascend now, or go on.' : land ? `${land.name} is open to you${land.wings ? ', as long as you wear wings' : ''}. ${isTouch ? 'Travel there from the menu.' : 'Press T to travel there.'}` : `You have ${c ? pointsPerLevel(c.class, c.trial) : 5} new stat points.`); } }
        return;
      }
      case 'push': {
        const [, id, x, z] = e, a = this.actors.get(id);
        if (!a) return;
        this.particles.burst(a.x, 0.3, a.z, 12, DUST, { speed: 2.6, life: 0.6, size: 0.24, up: 0.6, drag: 3 });
        a.hit();
        audio.shove(this.vol(a.x, a.z));
        if (id === this.meId) { this.dash = { x, z, t: 0 }; this.srv = { x, z }; this.goal = this.errand = null; this.shake = Math.max(this.shake, 0.35); }
        else a.target(x, z);
        return;
      }
      case 'fall': {
        const [, id, x, z] = e, a = this.actors.get(id);
        if (!a || a.plunge >= 0) return;
        a.drop(x, z);
        audio.plunge(this.vol(x, z));
        this.particles.burst(x, 0.2, z, 16, DUST, { speed: 2, life: 0.9, size: 0.26, up: 0.8, drag: 2 });
        if (this.targetId === id) this.setTarget(0);
        if (id === this.meId) { this.goal = this.errand = this.dash = null; this.setTarget(0); this.shake = 0.6; this.hooks.died(performance.now() + 4000); }
        else setTimeout(() => { if (this.actors.get(id) === a) this.remove(id); }, 1800);
        return;
      }
      case 'rise': {
        const [, id, trial] = e, a = this.actors.get(id);
        if (!a) return;
        const grown = !!a.hero && trial === 2;
        rise(this.stage(this.vol(a.x, a.z), id === this.meId), a, grown);
        if (grown) this.hooks.banner(id === this.meId ? className(a.hero!.c, true) : a.name, id === this.meId ? 'The second class is yours, and a new skill with it.' : `${a.name} has become ${/^[AEIOU]/.test(className(a.hero!.c, true)) ? 'an' : 'a'} ${className(a.hero!.c, true)}.`);
        return;
      }
      case 'potion': {
        const a = this.actors.get(e[1]);
        if (!a) return;
        if (e[1] === this.meId) audio.potion();
        this.particles.burst(a.x, 0.7, a.z, 14, e[2] === 'hp' ? HEALTH : MANA, { speed: 0.9, life: 0.8, size: 0.17, up: 1.7 });
        return;
      }
      case 'mark': {
        const [, id, x, z, r, ms] = e, a = this.actors.get(id);
        if (a?.mob) doom(this.stage(this.vol(x, z), Math.hypot(x - this.pos.x, z - this.pos.z) < r + 5), a, x, z, r, ms, bossColor(a.mob));
        return;
      }
      case 'call': {
        const a = this.actors.get(e[1]);
        if (!a?.mob) return;
        summons(this.stage(this.vol(a.x, a.z), true), a, e[2], bossColor(a.mob));
        this.called = { at: e[2], until: performance.now() + 2500 };
        return;
      }
      case 'cheer': {
        const [, id, streak] = e, k = Math.min(1.6, 0.8 + streak * 0.16), a = this.actors.get(id);
        this.scenery?.crowd?.cheer(k);
        audio.crowd(Math.min(1.3, k));
        if (a && streak > 1) this.overlay.float(a.x, 2.9, a.z, `${streak} in a row`, '#ffd23a', id === this.meId ? 21 : 15, 1.6);
        if (a && streak > 2) this.fx.beam(a.x, a.z, 0.5, 5, '#ffcf6a', 1);
        return;
      }
      case 'boot': {
        const a = this.actors.get(e[1]), f = this.field;
        if (!a || !f) return;
        a.play('kick');
        audio.boot(e[2], this.vol(a.x, a.z));
        this.particles.burst(f.at.x, 0.25, f.at.z, 5 + Math.round(e[2] * 9), SAND, { speed: 2 + e[2] * 2, life: 0.5, size: 0.2, up: 1 });
        if (a.id === this.meId) this.shake = Math.max(this.shake, e[2] * 0.22);
        return;
      }
      case 'news': return this.hooks.news(e[1]);
      case 'heal': return;
      case 'notice': return this.hooks.banner(e[1]);
      case 'say': {
        const a = this.actors.get(e[1]);
        if (!a) return;
        // What a lord shouts hangs over its head. The chat is for people.
        if (a.mob) return this.overlay.say(a.id, e[2]);
        this.hooks.heard(a.name, e[2], 'all');
        return this.bubble(a, e[2]);
      }
    }
  }

  /** The crucible in this town answers to what is put into it. */
  blaze(how: 'work' | 'good' | 'bad') {
    this.scenery?.crucible?.blaze({ work: '#7dffe6', good: '#fff2c0', bad: '#ff5a2a' }[how], how === 'work' ? 0.7 : 1);
    this.shake = Math.max(this.shake, how === 'work' ? 0.12 : how === 'good' ? 0.4 : 0.3);
  }
  /** `own` effects shake the camera of the player who caused them. */
  private stage(vol: number, own: boolean): Stage {
    const zone = this.scenery;
    return {
      fx: this.fx, vol,
      shake: (k) => { if (own) this.shake = Math.max(this.shake, k); },
      // Whatever is still to come when the hero leaves a place stays behind.
      hurry: (ms, run) => { setTimeout(() => { if (this.scenery === zone) run(); }, ms); },
    };
  }

  private skill(src: number, id: string, x: number, z: number, ids: number[]) {
    const a = this.actors.get(src);
    if (!a) return;
    const own = src === this.meId;
    perform(this.stage(this.vol(a.x, a.z), own), a, id, x, z, ids.map((i) => this.actors.get(i)).filter((t): t is Actor => !!t));
    const s = SKILLS[id];
    if (s?.kind === 'buff' && s.radius) for (const o of this.actors.values()) if (o !== a && o.hero && !o.dead && Math.hypot(o.x - x, o.z - z) <= s.radius) blessed(this.fx, o, s.color);
    if (id === 'blink') {
      a.place(x, z);
      a.play('cast');
      if (own) { this.pos = { x, z }; this.srv = { x, z }; this.goal = this.errand = null; this.setTarget(0); }
    }
    if (id === 'lunge' && own) { this.dash = { x, z, t: 0 }; this.goal = this.errand = null; }
  }

  // ================================================================ drops

  /** Draws one of each kind of loot out of sight for a moment, so the first real drop does not stall on shader set-up. */
  private prime() {
    const g = new THREE.Group();
    g.add(dropMesh('gear', '#fff', 'weapon_knight_1'), dropMesh('jewel', '#fff', 'jewel_ember'), dropMesh('gold', '#fff'));
    g.traverse((o) => (o.frustumCulled = false));
    g.position.set(this.pos.x, -4, this.pos.z);
    this.scene.add(g);
    setTimeout(() => g.removeFromParent(), 1500);
  }

  private addDrop(d: DropView, quiet: boolean) {
    const b = d.b ? ITEMS[d.b] : null;
    const jewel = !!d.b && isJewel(d.b), rare = !!readOpts(d.op).ex || b?.kind === 'lesson' || b?.kind === 'casket' || b?.kind === 'fruit' || b?.kind === 'part' || b?.kind === 'ticket' || b?.kind === 'relic' || /_rift$/.test(d.b ?? ''), hue = readOpts(d.op).ex ? EXALTED : b?.color ?? '#ffcf4a';
    const mesh = dropMesh(d.k === 'gold' ? 'gold' : jewel ? 'jewel' : 'gear', hue, d.b, !!readOpts(d.op).ex || b?.kind === 'relic');
    mesh.position.set(d.x, 0, d.z);
    this.scene.add(mesh);
    this.drops.set(d.id, { ...d, mesh, born: this.time });
    if (b) {
      const label = { x: d.x, y: jewel ? 1 : 0.7, z: d.z, text: pieceName(b.id, d.up ?? 0, d.op), color: jewel || rare ? hue : '#d8d0c0', size: jewel || rare ? 13 : 11, range: 20, loot: true };
      this.overlay.labels.push(label);
      mesh.userData.label = label;
    }
    if (b && !jewel && !quiet) audio.clatter(Math.max(0.15, 1 - Math.hypot(d.x - this.pos.x, d.z - this.pos.z) / 16));
    if ((jewel || rare) && !quiet) {
      audio.ding();
      this.fx.beam(d.x, d.z, 0.5, 6, hue, 1.2);
      this.particles.burst(d.x, 0.5, d.z, 24, new THREE.Color(hue), { speed: 2.4, life: 0.8, size: 0.17, up: 1.4 });
    }
  }
  private takeDrop(id: number, by: number) {
    const d = this.drops.get(id);
    if (!d) return;
    this.drops.delete(id);
    d.mesh.removeFromParent();
    const i = this.overlay.labels.indexOf(d.mesh.userData.label);
    if (i >= 0) this.overlay.labels.splice(i, 1);
    if (by) this.particles.burst(d.x, 0.4, d.z, 10, new THREE.Color(d.b ? ITEMS[d.b].color : '#ffcf4a'), { speed: 1.2, life: 0.5, size: 0.13, up: 2.2 });
  }

  // ================================================================ player intent

  private canAct() { return this.mode === 'zone' && !!store.me && store.me.hp > 0; }

  private walkTo(x: number, z: number, tell = true) {
    if (store.own) { if (performance.now() > this.stayTold) this.hooks.toast('Close your stall to walk away.', 'bad'); this.stayTold = performance.now() + 4000; this.goal = null; return; }
    const lim = ZONES[store.zone].half;
    this.goal = { x: Math.max(-lim, Math.min(lim, x)), z: Math.max(-lim, Math.min(lim, z)) };
    this.setTarget(0);
    this.queued = null;
    if (store.me?.auto) this.pausedAutoUntil = performance.now() + 1500;
    if (tell) this.net.send({ t: 'mv', x: this.goal.x, z: this.goal.z });
  }

  /** Until when a keeper is not told again that they stand behind a counter. */
  private stayTold = 0;

  /** Left click or tap on the world. Returns true when a drag should keep steering. With `force`, a click on another hero is a blow. */
  click(cx: number, cy: number, force = false): boolean {
    if (!this.canAct()) return false;
    this.errand = this.run = null;
    if (!force && this.onBall(cx, cy)) { this.boot('goal'); return false; }
    const victim = force && this.pickHero(cx, cy);
    if (victim) { this.turnOn(victim); return false; }
    const mob = this.pickMob(cx, cy);
    if (mob) { this.attack(mob.id); return false; }
    const drop = this.pickDrop(cx, cy);
    if (drop) {
      this.setTarget(0);
      this.net.send({ t: 'loot', id: drop.id });
      if (Math.hypot(drop.x - this.pos.x, drop.z - this.pos.z) > LOOT_RADIUS) this.goal = { x: drop.x, z: drop.z };
      return false;
    }
    const g = this.ground(cx, cy);
    if (!g) return false;
    // Townsfolk come first, because players crowd around them. Then other players, and then gates, which people stand in.
    const near = this.near(g.x, g.z, 2.6), folk = near?.kind === 'npc' ? near : this.pickNpc(cx, cy), thing = folk ?? this.pickStall(cx, cy) ?? near, who = (thing && thing.kind !== 'portal') || store.event?.id === 'muster' ? null : this.pickHero(cx, cy);
    if (who) { this.hooks.met(who, cx, cy); return false; }
    if (thing) { this.approach(thing); return false; }
    this.walkTo(g.x, g.z);
    this.fx.shock(g.x, g.z, 0.7, '#ffd68a', 0.4);
    return true;
  }
  steer(cx: number, cy: number) {
    const g = this.canAct() && this.ground(cx, cy);
    if (g) this.walkTo(g.x, g.z);
  }
  approach(i: Interactable) {
    if (i.kind === 'own' || this.inReach(i)) return this.interact(i);
    const p = placeOf(i);
    const d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z), stop = i.kind === 'npc' ? 2.2 : i.kind === 'stall' ? 2.6 : 1;
    this.walkTo(p.x - ((p.x - this.pos.x) / d) * stop, p.z - ((p.z - this.pos.z) / d) * stop);
    this.errand = i;
  }
  interact(i: Interactable) {
    this.errand = null;
    this.goal = null;
    if (i.kind === 'own') this.hooks.openStall();
    else if (i.kind === 'stall') this.net.send({ t: 'look', id: i.keeper.id });
    else if (i.kind === 'npc') { if (i.npc.id === 'widow') this.widow(); else this.hooks.openNpc(i.npc.id); }
    else {
      if (i.portal.to === 'spire' && !this.spireOpen) return this.hooks.toast('The Crimson Spire is sealed. The timer above shows when it opens.', 'bad');
      this.net.send({ t: 'portal', to: i.portal.to });
    }
  }
  private get spireOpen() { return eventWindow(store.serverNow(), store.config.hours.spire).open; }
  private inReach(i: Interactable) {
    if (i.kind === 'own') return true;
    const p = placeOf(i);
    return Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < (i.kind === 'npc' ? NPC_RANGE - 1.2 : i.kind === 'stall' ? 3.4 : PORTAL_RADIUS);
  }
  private near(x: number, z: number, r: number): Interactable | null {
    const zone = ZONES[store.zone];
    const npc = zone.npcs.find((n) => Math.hypot(n.x - x, n.z - z) < r * 0.6);
    if (npc) return { kind: 'npc', npc };
    const portal = (!isEvent(zone.id) || zone.id === 'keep') && zone.portals.find((p) => Math.hypot(p.x - x, p.z - z) < r);
    return portal ? { kind: 'portal', portal } : null;
  }

  attack(id: number) {
    const a = this.actors.get(id);
    if (!this.canAct() || !a || !this.foe(a)) return;
    this.setTarget(id);
    this.goal = null;
    this.net.send({ t: 'atk', id });
  }
  /** Attacks a hero who has done nothing. The server decides whether that is allowed, and only then does the hero go for them. */
  turnOn(a: Actor) {
    if (!this.canAct()) return;
    if (this.foe(a)) return this.attack(a.id);
    this.wish = { id: a.id, until: performance.now() + 2000 };
    this.net.send({ t: 'atk', id: a.id, on: 1 });
  }
  /** Whom the hero means to attack, until the server agrees. */
  private wish: { id: number; until: number } | null = null;
  attackNearest() {
    if (!this.canAct()) return;
    const keep = this.actors.get(this.targetId), n = keep && !keep.dead ? keep : this.nearestMob(16);
    if (n) this.attack(n.id);
    else this.hooks.toast(ZONES[store.zone].safe ? 'Haven is a safe zone. The Ashen Plains lie through the gate.' : 'No enemy in range.', 'bad');
  }
  cast(place: number) {
    if (!this.canAct()) return;
    const id = store.bar[place];
    if (id) this.use(id); else this.hooks.openSkills(place);
  }
  private use(id: string) {
    const sk = SKILLS[id], now = performance.now(), ready = Math.max(store.ready[id] ?? 0, this.busyUntil);
    if (!store.can(id)) return this.hooks.toast(`${sk.name} needs a weapon that carries it.`, 'bad');
    if (now < ready) {
      // Pressed a moment early: hold it until the hero is ready.
      if (ready - now < 450) this.queued = { id, until: now + 500 };
      return;
    }
    if (store.me!.mp < sk.mana) return this.hooks.toast('Not enough mana.', 'bad');
    const send = (m: { id?: number; x?: number; z?: number } = {}) => { this.queued = null; this.busyUntil = now + CAST_GAP; this.net.send({ t: 'sk', s: id, ...m }); };
    if (sk.kind === 'blink') return send(this.landing(sk.range));
    let target = this.targetId;
    if (needsAim(sk) && !target) {
      const near = this.nearestMob(sk.range + 4);
      if (!near) return this.hooks.toast('No enemy in range.', 'bad');
      target = near.id;
      this.setTarget(target);
      this.goal = null;
    }
    send(target ? { id: target } : {});
  }
  /** Where a blink goes: to the mouse, or on a phone straight ahead. */
  private landing(range: number) {
    const half = ZONES[store.zone].half, hold = (n: number) => Math.max(-half, Math.min(half, n)), at = !isTouch && this.pointer && this.ground(...this.pointer);
    if (at) return { x: hold(at.x), z: hold(at.z) };
    const f = this.stick.on ? this.stickDir : this.me!.facing;
    return { x: hold(this.pos.x + Math.sin(f) * range), z: hold(this.pos.z + Math.cos(f) * range) };
  }
  potion(k: 'hp' | 'mp') {
    if (!this.canAct()) return;
    if ((k === 'hp' ? store.me!.hpp : store.me!.mpp) < 1) return this.hooks.toast(`No ${k === 'hp' ? 'health' : 'mana'} potions left. The shopkeepers in Haven Citadel and Elmhallow sell them.`, 'bad');
    this.net.send({ t: 'pot', k });
  }
  loot() {
    if (this.playing >= 0) return this.boot('pointer');
    if (this.canAct()) this.net.send({ t: 'loot' });
  }
  toggleAuto() {
    if (!store.me || this.mode !== 'zone') return;
    this.goal = this.errand = null;
    this.net.send({ t: 'auto', on: !store.me.auto });
  }
  joystick(x: number, y: number, on: boolean) {
    if (!on && this.stick.on) {
      this.goal = null;
      this.stickDir = 9;
      this.net.send({ t: 'stop' });
    }
    this.stick = { x, y, on };
    if (on) this.errand = null;
  }
  private setTarget(id: number) {
    this.targetId = id;
  }
  private nearestMob(r: number) {
    let best: Actor | null = null;
    for (const a of this.actors.values()) {
      if (!this.foe(a) || a.dead) continue;
      const d = Math.hypot(a.x - this.pos.x, a.z - this.pos.z);
      if (d < r && sees(ZONES[store.zone], this.pos, a)) { r = d; best = a; }
    }
    return best;
  }

  // ================================================================ picking

  private pickMob(cx: number, cy: number) {
    let best: Actor | null = null, bd = 1;
    for (const a of this.actors.values()) {
      if (!this.foe(a) || a.dead || !a.seen) continue;
      const d = Math.hypot((cx - a.sx) * 1.25, cy - a.sy) / (a.sr * (isTouch ? 1.35 : 1));
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  }
  /** Another hero under the pointer. Only the body counts, not the space around it, since a miss should walk. */
  private pickHero(cx: number, cy: number) {
    let best: Actor | null = null, bd = isTouch ? 0.8 : 0.62;
    for (const a of this.actors.values()) {
      if (!a.hero || a.id === this.meId || !a.seen) continue;
      const d = Math.hypot((cx - a.sx) * 1.7, cy - a.sy) / a.sr;
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  }
  /** A stall under the pointer: its sign, its counter or whoever keeps it. */
  private pickStall(cx: number, cy: number): Interactable | null {
    for (const a of this.actors.values()) {
      if (!a.hero?.st || !a.seen) continue;
      const b = a.board, sign = b && cx >= b[0] && cx <= b[2] && cy >= b[1] && cy <= b[3];
      v.set(a.x + 0.66, 0.7, a.z + 0.66).project(this.camera);
      const dx = (v.x * 0.5 + 0.5) * innerWidth - cx, dy = (-v.y * 0.5 + 0.5) * innerHeight - cy, body = Math.hypot((cx - a.sx) * 1.7, cy - a.sy) / a.sr < 0.8;
      if (sign || body || Math.hypot(dx * 0.7, dy) < a.sr * 0.85) return a.id === this.meId ? { kind: 'own' } : { kind: 'stall', keeper: a };
    }
    return null;
  }
  private pickNpc(cx: number, cy: number): Interactable | null {
    for (const n of this.npcs) {
      v.set(n.npc.x, 1.1, n.npc.z).project(this.camera);
      if (Math.hypot((v.x * 0.5 + 0.5) * innerWidth - cx, (-v.y * 0.5 + 0.5) * innerHeight - cy) < 42) return { kind: 'npc', npc: n.npc };
    }
    return null;
  }
  private pickDrop(cx: number, cy: number) {
    let best: DropActor | null = null, bd = isTouch ? 34 : 24;
    for (const d of this.drops.values()) {
      // Its name counts as part of it. Where pieces lie on top of each other, one that belongs to someone else comes second.
      const b = (d.mesh.userData.label as { box?: number[] } | undefined)?.box, theirs = d.o && d.o !== this.meId ? 14 : 0;
      if (b && cx >= b[0] && cx <= b[2] && cy >= b[1] && cy <= b[3]) { if (theirs - 1 < bd) { bd = theirs - 1; best = d; } continue; }
      v.set(d.x, 0.3, d.z).project(this.camera);
      const off = Math.hypot((v.x * 0.5 + 0.5) * innerWidth - cx, (-v.y * 0.5 + 0.5) * innerHeight - cy) + theirs;
      if (off < bd) { bd = off; best = d; }
    }
    return best;
  }
  private ray = new THREE.Raycaster();
  private ground(cx: number, cy: number) {
    this.ray.setFromCamera(new THREE.Vector2((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1), this.camera);
    const { origin, direction } = this.ray.ray;
    if (direction.y >= -0.01) return null;
    const t = -origin.y / direction.y;
    return { x: origin.x + direction.x * t, z: origin.z + direction.z * t };
  }
  hover(cx: number, cy: number) {
    this.pointer = [cx, cy];
    if (this.mode !== 'zone') return false;
    const m = this.pickMob(cx, cy);
    this.hoverId = m?.id ?? 0;
    return !!m || this.onBall(cx, cy) || !!this.pickDrop(cx, cy) || !!this.pickNpc(cx, cy) || !!this.pickStall(cx, cy) || !!this.pickHero(cx, cy);
  }

  // ================================================================ frame

  private frame() {
    const now = performance.now();
    const raw = now - this.last;
    this.last = now;
    const dt = Math.min(0.1, raw / 1000);
    this.time += dt;
    sharedTime.value = this.time;
    if (this.adaptive && document.visibilityState === 'visible') this.adapt(raw);

    if (this.mode === 'zone') this.predict(dt, now);
    for (const a of this.actors.values()) {
      const near = Math.abs(a.x - this.focus.x) + Math.abs(a.z - this.focus.z) < 30;
      a.group.visible = near || a.id === this.meId;
      a.update(dt, this.time, this.particles, a.id === this.meId, near);
    }
    for (const a of this.lobby.actors) a.update(dt, this.time, this.particles, false, true);
    for (const n of this.npcs) n.actor.update(dt, this.time, this.particles, false, false);
    for (const b of this.bouts.values()) b.update(dt);
    if (this.field) { this.field.update(dt, this.actors, this.meId, this.particles); if (this.field.gone) { this.field.dispose(); this.field = null; } }
    if (this.tied) { const at = this.tied.group.position; if ((this.tied.group.visible = Math.hypot(at.x - this.focus.x, at.z - this.focus.z) < 32)) this.tied.update(dt, false, false, 0); }
    for (const d of this.drops.values()) {
      const gem = d.mesh.getObjectByName('spin');
      if (gem) { gem.rotation.y = this.time * 2.2; gem.position.y = 0.36 + Math.sin(this.time * 3 + d.id) * 0.07; }
      const age = this.time - d.born;
      d.mesh.position.y = age < 0.42 ? Math.sin((age / 0.42) * Math.PI) * 1.1 : 0;
      if (gem && Math.random() < dt * 7) this.particles.emit({ x: d.x + (Math.random() - 0.5) * 0.5, y: 0.2 + Math.random() * 0.6, z: d.z + (Math.random() - 0.5) * 0.5, vy: 0.7, life: 0.7, size: 0.1, color: JEWEL.set(ITEMS[d.b!].color) });
    }
    this.view(dt);
    this.lights(now);
    this.scenery?.update(dt, this.particles, this.focus.x, this.focus.z, this.fire, this.pxScale);
    const over = this.scenery?.storm && this.scenery;
    if (over) {
      const { hemi, key } = this.mood, up = over.dawn * over.dawn * (3 - 2 * over.dawn);
      this.hemi.intensity = hemi[2] * (1 + over.storm!.flash * 1.5 + up * 0.35);
      this.sun.color.set(key[0]).lerp(DAWN, up);
      this.sun.intensity = key[1] * (1 + up * 0.55);
    }
    this.fx.update(dt);
    this.particles.update(dt);
    this.shadeFeet();
    this.post.render(this.scene, this.camera);
    this.overlay.draw(this.camera, this.actors, this.meId, this.targetId, this.hoverId, this.focus, dt);
  }

  private shadeFeet() {
    const c = this.contacts;
    c.begin();
    for (const a of this.actors.values()) if (a.group.visible && a.dying < 1.2) c.put(a.x, a.z, (a.mounted ? 1.9 : 1.35) * a.scale);
    for (const n of this.npcs) if (n.actor.group.visible) c.put(n.npc.x, n.npc.z, 1.35);
    for (const a of this.lobby.actors) c.put(a.x, a.z, 1.35);
    if (this.tied) c.put(this.tied.group.position.x, this.tied.group.position.z, 2.1);
    for (const d of this.drops.values()) c.put(d.x, d.z, 0.8);
    if (this.field) { const { x, z, y } = this.field.at; c.put(x, z, 1.25 * (1 - Math.min(0.5, y * 0.25))); }
    c.end();
  }

  private predict(dt: number, now: number) {
    const me = this.me;
    if (!me || !store.me) return;
    const cls = CLASSES[me.cls!], zone = ZONES[store.zone], pace = me.flags & F.STUN ? 0 : cls.speed * (me.flags & F.SLOW ? 0.6 : 1) * (MATES[me.hero!.a.mate!]?.pace ?? 1);
    const auto = !!store.me.auto && now > this.pausedAutoUntil && !this.stick.on;

    if (this.queued && now > this.queued.until) this.queued = null;
    if (this.queued && now >= Math.max(store.ready[this.queued.id] ?? 0, this.busyUntil)) this.use(this.queued.id);

    if (this.stick.on && this.canAct()) {
      // The camera sits at 45 degrees, so screen-up is the world's (-x, -z) diagonal.
      const wx = (this.stick.x + this.stick.y) * 0.7071, wz = (-this.stick.x + this.stick.y) * 0.7071;
      const len = Math.hypot(wx, wz) || 1, dir = Math.atan2(wx, wz);
      const g = { x: this.pos.x + (wx / len) * 5, z: this.pos.z + (wz / len) * 5 };
      const turned = Math.abs(Math.atan2(Math.sin(dir - this.stickDir), Math.cos(dir - this.stickDir))) > 0.12;
      if (now - this.stickSent > (turned ? 90 : 420)) {
        this.stickSent = now;
        this.stickDir = dir;
        this.walkTo(g.x, g.z);
      } else this.goal = g;
    }

    this.chase(now);

    const mob = this.actors.get(this.targetId);
    if (this.targetId && (!mob || mob.dead || (mob.hero && !this.foe(mob)))) this.setTarget(0);
    const ox = this.pos.x, oz = this.pos.z;
    if (this.dash) {
      const d = this.dash, left = 0.17 - d.t, k = Math.min(1, dt / Math.max(0.001, left));
      this.pos.x += (d.x - this.pos.x) * k;
      this.pos.z += (d.z - this.pos.z) * k;
      d.t += dt;
      if (k >= 1) this.dash = null;
    } else if (!store.me.hp || auto || this.held || store.own) {
      // The server is driving: follow it as we follow everyone else.
      const k = Math.min(1, dt * 11);
      this.pos.x += (this.srv.x - this.pos.x) * k;
      this.pos.z += (this.srv.z - this.pos.z) * k;
      this.goal = null;
      if (auto) this.followAuto();
    } else {
      if (mob && !this.goal) {
        const d = Math.hypot(mob.x - this.pos.x, mob.z - this.pos.z) - 0.4 * mob.scale;
        if (d > cls.range && !(mob.flags & F.ALOFT)) step(zone, this.pos, mob.x, mob.z, pace * dt);
        else me.face(mob.x, mob.z);
      } else if (this.goal && step(zone, this.pos, this.goal.x, this.goal.z, pace * dt)) this.goal = null;
      const moving = this.goal || Math.hypot(this.pos.x - ox, this.pos.z - oz) > 0.001;
      const ex = this.srv.x - this.pos.x, ez = this.srv.z - this.pos.z, err = Math.hypot(ex, ez);
      // While walking, the server trails by about one round trip. Only a larger gap is a real error.
      const slack = moving ? 1.6 * Math.max(1, pace / cls.speed) : 0.04;
      if (err > 6) { this.pos.x = this.srv.x; this.pos.z = this.srv.z; }
      else if (err > slack) {
        const k = Math.min(1, dt * (moving ? 2.5 : 5)) * ((err - slack) / err);
        this.pos.x += ex * k;
        this.pos.z += ez * k;
      }
    }
    me.x = this.pos.x;
    me.z = this.pos.z;
    const stride = me.strides;
    if (stride && stride !== this.stride) audio.hoofs(!!zone.wings, me.claws);
    this.stride = stride;

    if (this.errand && this.inReach(this.errand)) this.interact(this.errand);
    const close: Interactable | null = store.own ? { kind: 'own' } : this.near(this.pos.x, this.pos.z, 1) ?? this.reachable();
    if (close?.kind !== this.prompted?.kind || (close && this.prompted && key(close) !== key(this.prompted))) {
      this.prompted = close;
      this.hooks.prompt(close);
    }
    const land = ZONES[store.zone], home = !land.safe && isTown(land.id) && Math.hypot(this.pos.x - land.spawn.x, this.pos.z - land.spawn.z) < land.safeRadius + 3;
    if (this.home && !home) this.hooks.strayed();
    this.home = home;
    this.ring.visible = !!mob && !mob.dead;
    if (mob) {
      this.ring.position.set(mob.x, 0.05, mob.z);
      this.ring.scale.setScalar(mob.scale * (1 + Math.sin(now / 160) * 0.05));
    }
  }
  private home = false;
  /** Before each round of a duel both sides stand on their marks. */
  private get held() { return store.duels.some((d) => d.p === 'ready' && d.a.some((h) => h.id === this.meId)) || (store.ball?.p === 'ready' && this.playing >= 0); }
  private reachable(): Interactable | null {
    const zone = ZONES[store.zone];
    for (const npc of zone.npcs) if (this.inReach({ kind: 'npc', npc })) return { kind: 'npc', npc };
    if (isTown(zone.id)) for (const keeper of this.actors.values()) if (keeper.hero?.st && this.inReach({ kind: 'stall', keeper })) return { kind: 'stall', keeper };
    if (!isEvent(zone.id) || zone.id === 'keep') for (const portal of zone.portals) if (this.inReach({ kind: 'portal', portal })) return { kind: 'portal', portal };
    return null;
  }
  /** Shows what Auto-Hunt is fighting, judged by which nearby mob was hurt most recently. */
  private followAuto() {
    if (this.actors.get(this.targetId) && !this.actors.get(this.targetId)!.dead) return;
    const n = this.nearestMob(CLASSES[this.me!.cls!].range + 1.5);
    if (n && n.id !== this.targetId && n.hp < 100) this.setTarget(n.id);
  }

  /** How far the camera has stepped back to take in a fight between heroes. */
  private back = 1;
  private view(dt: number) {
    const portrait = innerWidth < innerHeight;
    if (this.mode === 'lobby') {
      const wide = this.lobby.count > 1;
      const d = portrait ? (wide ? 12.5 : 7.6) : wide ? 8.6 : 5.8;
      const side = portrait ? 0 : wide ? 1.75 : 1.5, drop = portrait ? (wide ? 1.35 : 1.25) : 0;
      const sway = Math.sin(this.time * 0.25) * 0.25;
      this.focus.set(LOBBY.x, 0, LOBBY.z);
      this.camera.position.set(LOBBY.x + (d + sway) * 0.7071 - side * 0.7071, 1.75 - drop * 0.4, LOBBY.z + (d - sway) * 0.7071 + side * 0.7071);
      this.camera.lookAt(LOBBY.x - side * 0.7071, 1.35 - drop, LOBBY.z + side * 0.7071);
    } else {
      // Glides after a walk, and jumps after a stair, a blink or a gate.
      const k = Math.hypot(this.pos.x - this.focus.x, this.pos.z - this.focus.z) > 14 ? 1 : Math.min(1, dt * 9);
      this.focus.x += (this.pos.x - this.focus.x) * k;
      this.focus.z += (this.pos.z - this.focus.z) * k;
      this.shake = Math.max(0, this.shake - dt * 1.6);
      const j = this.shake * this.shake * 1.2, sx = (Math.random() - 0.5) * j, sy = (Math.random() - 0.5) * j;
      // Low and close enough to see faces, house fronts and tree trunks, not just roofs.
      // Fighting other people calls for a wider view, and the stands are worth seeing.
      this.back += ((ZONES[store.zone].pit ? (this.playing >= 0 ? 1.5 : 1.3) : this.dueling ? 1.22 : 1) - this.back) * Math.min(1, dt * 2.5);
      const s = (portrait ? 1.12 : innerHeight < 480 ? 0.92 : 1) * this.back;
      this.camera.position.set(this.focus.x + 6.9 * s + sx, 9.7 * s + sy, this.focus.z + 6.9 * s - sx);
      this.camera.lookAt(this.focus.x + sx, 0.9 + sy, this.focus.z - sx);
    }
    world.uHero.value.set(this.focus.x, 1.1, this.focus.z);
    const w = innerWidth, h = innerHeight, want = this.mode === 'zone' ? this.dock / 2 : 0, was = this.slid;
    this.slid = Math.abs(want - was) < 0.5 ? want : was + (want - was) * Math.min(1, dt * 14);
    if (this.slid) this.camera.setViewOffset(w, h, this.slid, 0, w, h); else if (was) this.camera.clearViewOffset();
    // Shadow frustum moves in whole texels, which stops edges from crawling.
    const texel = 42 / this.sun.shadow.mapSize.x, fx = Math.round(this.focus.x / texel) * texel, fz = Math.round(this.focus.z / texel) * texel;
    this.sun.target.position.set(fx, 0, fz);
    // The moon hangs low behind the scene, so figures get a bright edge and long shadows toward the viewer.
    if (this.mode === 'lobby') this.sun.position.set(fx + 12, 27, fz - 10);
    else this.sun.position.set(fx - 18, 26, fz + 13);
  }

  private lights(now: number) {
    // Pulled toward the camera so it lights the side the player sees.
    this.lantern.position.set(this.focus.x + 1.6, 3.6, this.focus.z + 1.6);
    const fires = this.scenery?.fires ?? [];
    const near = fires.map((f) => ({ f, d: Math.hypot(f.x - this.focus.x, f.z - this.focus.z) })).sort((a, b) => a.d - b.d);
    this.lamps.forEach((l, i) => {
      const n = near[i];
      if (!n || n.d > 34) { l.intensity = 0; return; }
      l.position.set(n.f.x, n.f.y + 0.7, n.f.z);
      fireLight(n.f.color ?? MOODS[store.zone].fire, l.color);
      l.intensity = 40 * n.f.power * (0.86 + Math.sin(now / 90 + i * 9) * 0.07 + Math.sin(now / 37 + i * 4) * 0.05);
    });
    if (store.zone === 'haven' && this.frames % 30 === 0) {
      setGateOpen(SPIRE_GATE, this.spireOpen);
      setGateOpen(PLAINS_GATE, true);
    }
  }

  /** Trades quality for frame rate. Judged by the median of about a second, so one hitch changes nothing. */
  private adapt(ms: number) {
    this.frames++;
    this.span.push(ms);
    this.frameMs += ms;
    if (this.frameMs < 1100 || this.span.length < 6) return;
    const mid = this.span.sort((a, b) => a - b)[this.span.length >> 1], max = Math.min(window.devicePixelRatio, 2);
    this.span = [];
    this.frameMs = 0;
    if (mid > 19) {
      this.calm = 0;
      if (this.ratio > 0.8) { this.ratio = Math.max(0.75, this.ratio - (mid > 30 ? 0.5 : 0.25)); this.resize(); }
      else if (this.post.bloom) this.post.bloom = false;
      else if (!this.sparse) { this.sparse = true; this.scenery?.thin(); }
      else if (this.renderer.shadowMap.enabled && mid > 24) {
        this.renderer.shadowMap.enabled = false;
        this.sun.castShadow = false;
      } else if (this.ratio > 0.55 && mid > 30) { this.ratio = 0.55; this.resize(); }
    } else if (mid < 17.2 && this.ratio < max && ++this.calm > 20) {
      this.calm = 0;
      this.ratio = Math.min(max, this.ratio + 0.25);
      this.resize();
    }
  }
}

/** Where someone has to go to reach it. */
const placeOf = (i: Exclude<Interactable, { kind: 'own' }>) => (i.kind === 'npc' ? i.npc : i.kind === 'stall' ? i.keeper : i.portal);
const key = (i: Interactable) => (i.kind === 'own' ? 'own' : i.kind === 'stall' ? `stall${i.keeper.id}` : i.kind === 'npc' ? i.npc.id : `${i.portal.to}${i.portal.x},${i.portal.z}`);
const GOLD = new THREE.Color('#ffcf4a').multiplyScalar(1.6);
const LOBBY = { x: 2.2, z: 8.6 };
const BARE: Appearance = { helmet: null, armor: null, weapon: null, gloves: null, pants: null, boots: null, offhand: null, wings: null, wingUp: 0, aura: null, pet: false };
const ZONE_TEXT: Record<ZoneId, string> = {
  haven: 'No blade is drawn inside these walls.',
  grove: 'The trees here were old before there were kings. Some of them remember.',
  ashen: 'Camps grow deadlier the further you walk from the gate.',
  rime: 'The cold keeps what it kills. The lake is frozen hard enough to cross.',
  gaol: 'Seven floors, held up by chains. Each one holds something worse.',
  barrow: 'Kings were walled in here, and not all of them were dead.',
  deep: 'The city sank in one night. Its people are still inside.',
  sands: 'The sun has not set here since someone ate it.',
  sky: 'There is no floor here. Your wings hold you up, or a Cloudrake does.',
  spire: 'Survive seven waves.',
  keep: 'Lady Corisande wants her house back, and what is locked in it.',
  muster: 'Fourteen in the same grey tabard, and no friends among them.',
  arena: 'Inside the rail anyone may strike anyone. Outside it nobody may.',
};
const HIT = new THREE.Color('#ffb070'), SAND = new THREE.Color('#a88a5e'), DUST = new THREE.Color('#8a8098'), SOUL = new THREE.Color('#7a9ab0'), HEALTH = new THREE.Color('#ff5a4a'), MANA = new THREE.Color('#5a8aff'), JEWEL = new THREE.Color(), DAWN = new THREE.Color('#ffd6a0');
