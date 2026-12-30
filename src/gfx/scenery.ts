import * as THREE from 'three';
import { ZONES, pathDistance, rng, type PropKind, type Zone, type ZoneId } from '../../shared/world';
import type { EventView } from '../../shared/protocol';
import type { Particles } from './fx';
import { birds, blownSand, bubbles, dust, fireflies, flames, ground, lava, leaves, mist, sigil, sky, snowfall, stardust, water } from './ground';
import { Crucible } from './crucible';
import { GROVE_GATE, PLAINS_GATE, RIME_GATE, SPIRE_GATE, gate, gateFor } from './gate';
import { gaol } from './gaol';
import { Slab, Storm, keep, rain } from './halls';
import { grove } from './grove';
import { heaven } from './heaven';
import { Kit, mat4 } from './kit';
import { barrow, deep, open, sands, type Stage } from './lands';
import { heroGeometry, outfit } from './models';
import { barkMaterial, boughMaterial, boulder, pebble, broadleaf, brokenColumn, conifer, deadTree, flowerMaterial, grassClump, grassMaterial, strawMaterial, tussock, headstone, iceCluster, iceMaterial, instanced, join, lawn, leafMaterial, litter, rockMaterial, shrub, type Spot } from './nature';
import { arena as hollowring, type Crowd } from './ring';
import { PROP_KIT, anvil, fence, forge, glass, house, lantern, stall, vault } from './props';
import { posed } from './rig';
import { tube } from './sculpt';
import { bakeBounce, lit, world, type Fire } from './shading';
import { surfaceMaterial } from './surfaces';
import { fbm, tex } from './textures';

export interface Mood { /** The sun is up: fires throw less light, and leaves drift instead of fireflies. */ day?: boolean; fog: string; near: number; far: number; hemi: [string, string, number]; key: [string, number]; fire: string; mist: [string, number]; sky: [string, string, string]; env: [sky: string, ground: string, moon: string, fire: string] }
/** The plaza as the title and hero screens show it, long after dark. */
export const NIGHT: Mood = { fog: '#101722', near: 26, far: 68, hemi: ['#8fb0c8', '#46472e', 1.05], key: ['#d2e4ee', 3.3], fire: '#ff8a32', mist: ['#1c2834', 0.22], sky: ['#141a2c', '#05070f', '#c9d8ff'], env: ['#2c3a64', '#2a1c14', '#a8c0ff', '#ff8a3a'] };
export const MOODS: Record<ZoneId, Mood> = {
  // A hazy, late afternoon.
  haven: { day: true, fog: '#454a42', near: 17, far: 46, hemi: ['#aebfce', '#565340', 1.4], key: ['#ffe9cc', 3.7], fire: '#ff9a48', mist: ['#82826f', 0.1], sky: ['#141a2c', '#05070f', '#c9d8ff'], env: ['#7f8ea2', '#4a402a', '#fff0d2', '#a8683a'] },
  // Light through a mile of leaves.
  grove: { day: true, fog: '#33483c', near: 16, far: 46, hemi: ['#a4c4b4', '#4a5a30', 1.35], key: ['#ffe6b0', 3.5], fire: '#ffb04a', mist: ['#7a9a7c', 0.16], sky: ['#33483c', '#16241e', '#e8ffd8'], env: ['#6a9484', '#3e4e26', '#ffeec0', '#b8903a'] },
  ashen: { fog: '#1a2224', near: 19, far: 48, hemi: ['#8aa2b2', '#3a3426', 1.15], key: ['#c8d4e0', 3.9], fire: '#ff8226', mist: ['#26333a', 0.46], sky: ['#1a2328', '#070a0d', '#c4d6e6'], env: ['#33464e', '#1e1a12', '#bcd4ec', '#c8783a'] },
  rime: { fog: '#6d7f94', near: 18, far: 50, hemi: ['#9db6d6', '#76879a', 1.15], key: ['#f0ecf0', 3.2], fire: '#ff8a32', mist: ['#4c6078', 0.42], sky: ['#33445a', '#0c1422', '#eaf2ff'], env: ['#5a7896', '#76899e', '#e4efff', '#ffb070'] },
  // Fire a long way down, and a sky nobody inside has seen for years.
  gaol: { fog: '#1c100e', near: 22, far: 62, hemi: ['#8a7f96', '#8a3c1c', 0.92], key: ['#d8d0e4', 2.5], fire: '#ff7a2a', mist: ['#2c1410', 0], sky: ['#3a1810', '#0c0a12', '#d8c0b0'], env: ['#3a3040', '#6a2410', '#c8b8d0', '#ff6a2a'] },
  // Torchlight in the dark, and nothing else.
  barrow: { fog: '#0b0d10', near: 17, far: 42, hemi: ['#8794a6', '#3c342a', 0.95], key: ['#b9c8da', 2.3], fire: '#ff8a34', mist: ['#1f2c2c', 0.5], sky: ['#0b0d10', '#050607', '#8a98a8'], env: ['#2c3844', '#1c1610', '#a8c0d8', '#ff8a3a'] },
  // Green daylight, a long way down.
  deep: { fog: '#0c3440', near: 12, far: 42, hemi: ['#74b4c4', '#28524c', 1.2], key: ['#c8f4f0', 2.6], fire: '#4fe8d0', mist: ['#1c5a60', 0.34], sky: ['#0c3440', '#062028', '#9fe8e0'], env: ['#2c7c86', '#1a463e', '#d0fff4', '#4fd0c0'] },
  // Noon that never ends.
  sands: { day: true, fog: '#b39a72', near: 20, far: 54, hemi: ['#c8d4e4', '#8a6a44', 1.25], key: ['#ffeccb', 4.3], fire: '#ffa040', mist: ['#c8ab7c', 0.26], sky: ['#c8ab7c', '#6f8fae', '#fff4d8'], env: ['#b8b4a0', '#8a6a3c', '#fff6dc', '#d8985a'] },
  // The hour when the light comes from underneath.
  sky: { fog: '#4a4470', near: 24, far: 64, hemi: ['#a8b0e8', '#c88a7a', 1.3], key: ['#ffe2c4', 3.8], fire: '#ffb870', mist: ['#6e66a8', 0.3], sky: ['#6a5a90', '#1a1c40', '#ffe8d0'], env: ['#6a74b4', '#b87c70', '#fff0dc', '#c890c0'] },
  // Rain over a gorge, and a moon that finds its way through.
  keep: { fog: '#121a26', near: 21, far: 56, hemi: ['#8ea6c6', '#343c48', 1.05], key: ['#c8daf4', 3.2], fire: '#ffa04a', mist: ['#2c3a4c', 0.34], sky: ['#1a2434', '#060a12', '#d4e2f8'], env: ['#3c5070', '#1c2028', '#c8dcff', '#d89a5a'] },
  // The eye of a storm that is not going anywhere.
  muster: { fog: '#1a1630', near: 26, far: 66, hemi: ['#b0aad8', '#54467c', 1.1], key: ['#e2dcf6', 3.3], fire: '#b69cff', mist: ['#3a3060', 0], sky: ['#2a2248', '#0a0816', '#e4dcff'], env: ['#5a5088', '#3a2c60', '#e4dcff', '#a88cf0'] },
  // An hour before dark, with every torch in the place already lit.
  arena: { fog: '#211b26', near: 24, far: 60, hemi: ['#9a9cc0', '#5e4c3e', 1.05], key: ['#ffdfc0', 3.0], fire: '#ff8e36', mist: ['#4a3c38', 0.16], sky: ['#4a3844', '#141628', '#ffe4c0'], env: ['#565680', '#4a3628', '#ffe0bc', '#c87a40'] },
  spire: { fog: '#1a0607', near: 24, far: 68, hemi: ['#a0626c', '#5a1a10', 0.8], key: ['#ffc0b0', 2.6], fire: '#ff4a26', mist: ['#2c0a0a', 0.3], sky: ['#2a080a', '#0c0204', '#ff9a84'], env: ['#4a161a', '#5a1608', '#ff9a88', '#ff4a1a'] },
};

/** The lands past the first gates build themselves. */
const LANDS: Partial<Record<ZoneId, (s: Stage, zone: Zone) => void>> = { grove, gaol, barrow, deep, sands, sky: heaven, keep, muster: () => {} };
/** What hangs in the air there. */
const AIR: Partial<Record<ZoneId, (low: boolean) => THREE.Points>> = { arena: (low) => dust(low ? 60 : 130), grove: (low) => fireflies(low ? 60 : 130), barrow: (low) => dust(low ? 90 : 200), deep: (low) => bubbles(low ? 90 : 220), sands: (low) => blownSand(low ? 110 : 260), sky: (low) => stardust(low ? 70 : 160) };

export class Scenery {
  group = new THREE.Group();
  fires: Fire[] = [];
  private emberAt = 0;
  /** The Rift Crucible, in the towns that have one. */
  crucible: Crucible | null = null;
  /** The onlookers of Hollowring. */
  crowd: Crowd | null = null;
  private day = false;
  private fog: THREE.Mesh;
  private grass: THREE.Mesh | null = null;
  /** Draws half the grass, for machines that cannot keep up. */
  thin() { const g = this.grass?.geometry as THREE.InstancedBufferGeometry | undefined; if (g) g.instanceCount = g.userData.full >> 1; }
  /** Whatever the wind carries here, snow or leaves. */
  private flakes: THREE.Points[] = [];
  /** The ground of the Grey Muster, which does not last. */
  private slab: Slab | null = null;
  storm: Storm | null = null;
  private wet: { value: number } | null = null;
  /** Climbs to 1 when the sword is back in the Widow's hands: the rain stops and the sun comes up. */
  dawn = 0;
  private rising = false;

  constructor(public zoneId: ZoneId, private low: boolean, mood = MOODS[zoneId]) {
    const zone = ZONES[zoneId], kit = new Kit();
    world.uSnow.value = zoneId === 'rime' ? 1 : 0;
    // The keep's gatehouse is as tall as a house, and people fight right behind it.
    world.uPeek.value = zoneId === 'keep' ? 2.1 : 1;
    world.uSea.value = zoneId === 'deep' ? 1 : 0;
    this.day = !!mood.day;
    this.group.add(ground(zone), sky(...mood.sky));
    const far = LANDS[zoneId], stage: Stage = { kit, group: this.group, fires: this.fires, low };
    if (!far && !zone.pit) for (const c of zone.circles) {
      const build = PROP_KIT[c.prop];
      if (build) kit.at({ x: c.x, z: c.z, ry: c.rot }, () => build(kit, c));
      if (c.prop === 'lamp') lantern(kit, this.fires, c.x + Math.cos(c.rot) * 0.55, 2.42, c.z - Math.sin(c.rot) * 0.55);
      if (c.prop === 'shrine') this.fires.push({ x: c.x + 0.5, y: 1.5, z: c.z + 0.5, size: 0, power: 0.8 });
      if (c.prop === 'brazier') this.fires.push({ x: c.x, y: 1.4, z: c.z, size: 1, power: 1 });
    }
    if (far) far(stage, zone);
    else if (zone.pit) this.crowd = hollowring(stage, zone);
    else if (zoneId === 'haven') this.town(kit, zone);
    else if (zoneId === 'ashen') this.plains(kit, zone);
    else if (zoneId === 'rime') this.rime(kit, zone);
    else this.arena(kit, zone);
    if (zoneId === 'muster') this.slab = new Slab(stage);
    if (zoneId === 'keep' || zoneId === 'muster') this.storm = new Storm();
    if (zoneId === 'keep') { const fall = rain(low ? 420 : 1000, 'w.y > 38.0 ? abs(w.x) < 11.0 && w.y < 54.0 : w.y > -10.0 ? abs(w.x) < 6.0 : abs(w.x) < 20.0 && w.y > -54.0'); this.wet = fall.dry; this.group.add(...fall.parts); }
    const pot = zone.circles.find((c) => c.prop === 'crucible');
    if (pot) this.crucible = new Crucible(kit, this.group, this.fires, pot.x, pot.z, pot.rot);
    kit.build(this.group, zone.rooms || zone.floors || zoneId === 'grove' || zoneId === 'sky' || zoneId === 'keep' ? 36 : 0);
    if (mood.day) for (const f of this.fires) f.power *= 0.4;
    const burning = this.fires.filter((f) => f.size > 0);
    if (burning.length) this.group.add(flames(burning, mood.fire));
    this.grass = lawn(zoneId, low);
    if (this.grass) this.group.add(this.grass);
    this.group.add((this.fog = mist(...mood.mist)));
    if (mood.day && zoneId !== 'sands') this.flakes.push(leaves(low ? 26 : 48));
    if (AIR[zoneId]) this.flakes.push(AIR[zoneId]!(low));
    if (this.flakes.length) this.group.add(...this.flakes);
    if (zoneId === 'haven' || zoneId === 'ashen' || zoneId === 'sands') this.group.add(birds(low ? 5 : 9, mood.day ? '#2a2420' : '#0c0d10'));
    bakeBounce(this.fires, zone.half * 2 + 24, mood.fire);
    this.group.traverse((o) => { if (o !== this.fog) o.matrixAutoUpdate = false; o.updateMatrix(); });
  }

  private town(k: Kit, zone: Zone) {
    let seed = 3;
    for (const b of zone.boxes) {
      k.at({ x: b.x, z: b.z }, () => {
        if (b.prop === 'forge') forge(k);
        else if (b.prop === 'stall') stall(k);
        else if (b.prop === 'vault') vault(k);
        else if (b.prop === 'fence') fence(k, b, seed);
        else house(k, b.hw * 2 - 0.9, b.hd * 2 - 0.9, b.h + 1.2, seed++);
      });
    }
    k.at({ x: -13, z: -12.6, ry: 0.5 }, () => anvil(k));
    this.fires.push({ x: -21.6, y: 0.95, z: -15.7, size: 1.25, power: 1.5 });
    for (const [x, y, z] of [[10.7, 2.25, -18], [17.3, 2.25, -18], [-16.1, 2.9, 8.8], [-16.1, 2.9, 15.2]]) lantern(k, this.fires, x, y, z);
    // The founder stands over the fountain with both hands on a grounded blade.
    const founder = new THREE.Mesh(posed(heroGeometry('knight', outfit(5, { helmet: [4, 0], weapon: [5, 0] })), 'guard'), surfaceMaterial('rock', { vertexColors: false, tri: 0.55, gain: 1.15 }));
    founder.position.y = 1.92;
    founder.rotation.y = 0.785;
    founder.scale.setScalar(1.7);
    founder.castShadow = founder.receiveShadow = true;
    this.group.add(founder);
    const pool = water(2.6, 0.9);
    pool.position.y = 0.44;
    this.group.add(pool);
    const w = zone.half + 1.2;
    // Tall walls behind, low parapets in front, so the camera always sees in.
    for (const [x, z, len, ry, h] of [[0, -w, w * 2, 0, 6.5], [-w, 0, w * 2, Math.PI / 2, 6.5], [0, w, w * 2, 0, 1.3], [w, 0, w * 2, Math.PI / 2, 1.3]] as const) {
      const tall = h > 3, inward = z === -w || x === -w ? 1 : -1;
      k.at({ x, z, ry }, () => {
        k.box('brick', '#d8cec2', len, h, 1.6, {}, { shade: 0.85 });
        k.box('brick', '#cabfb2', len, 0.6, 2.0); k.box('flag', '#e6dccf', len, 0.3, 2.1, { y: h });
        if (tall) k.box('flag', '#d8cec2', len, 0.22, 1.86, { y: h * 0.55 });
        for (let i = -len / 2 + 1; i < len / 2; i += 2.1) { k.box('brick', '#e2d8cc', 1.15, tall ? 0.95 : 0.4, 0.62, { x: i, y: h + 0.3, z: 0.62 * inward }); if (tall) k.box('flag', '#e6dccf', 1.3, 0.14, 0.76, { x: i, y: h + 1.25, z: 0.62 * inward }); }
        if (tall) for (let i = -len / 2 + 5; i < len / 2 - 3; i += 8.2) { k.box('brick', '#e2d8cc', 1.3, h * 0.72, 1.2, { x: i, z: 1.1 }); k.box('flag', '#e6dccf', 1.45, 0.2, 1.3, { x: i, y: h * 0.72, z: 1.12, rx: 0.25 }); }
      });
    }
    for (const [x, z, h] of [[-w, -w, 11], [w, -w, 9], [-w, w, 9], [w, w, 3]]) {
      k.at({ x, z }, () => {
        k.drum('brick', '#cabfb2', 3.4, 3.15, 0.9, {}, { seg: 24 }); k.drum('brick', '#ddd3c7', 3.05, 2.8, h, {}, { seg: 24 }); k.drum('flag', '#e6dccf', 2.9, 3.3, 0.7, { y: h - 0.3 }, { seg: 24 });
        for (let i = 0; i < 12; i++) { const a = i * 0.5236; k.box('brick', '#e2d8cc', 1.0, 0.85, 0.5, { x: Math.cos(a) * 3.1, z: Math.sin(a) * 3.1, y: h + 0.4, ry: Math.PI / 2 - a }); }
        if (h > 5) {
          k.drum('brick', '#cabfb2', 2.5, 2.5, 1.7, { y: h + 0.3 }, { seg: 24 });
          k.add('roof', new THREE.ConeGeometry(3.5, 5.4, 24, 6), '#efe2de', { y: h + 4.6 }); k.add('iron', new THREE.ConeGeometry(0.1, 1.3, 6), '#b89a5a', { y: h + 7.8 });
          for (const a of [0.2, 1.37]) k.at({ ry: a }, () => { k.box('glow', glass, 0.42, 1.2, 0.1, { y: h * 0.6, z: 2.92 }, { shade: 0.4 }); k.box('flag', '#e6dccf', 0.85, 0.2, 0.4, { y: h * 0.6 - 0.24, z: 2.9 }); });
        }
      });
    }
    // Torches along the inner faces of the tall walls.
    for (const [x, z, dx, dz] of [[-3.4, -31.9, 0, 1], [7.4, -31.9, 0, 1], [19, -31.9, 0, 1], [-18.5, -31.9, 0, 1], [-31.9, -12, 1, 0], [-31.9, 8.4, 1, 0], [-31.9, 17.4, 1, 0]]) {
      k.add('iron', tube([[x - dx * 0.3, 2.3, z - dz * 0.3], [x + dx * 0.25, 2.35, z + dz * 0.25], [x + dx * 0.35, 2.85, z + dz * 0.35]], [0.045, 0.045, 0.05], { seg: 5 }), '#8a7e72');
      k.add('iron', new THREE.CylinderGeometry(0.17, 0.09, 0.26, 8), '#8a7e72', { x: x + dx * 0.35, y: 2.92, z: z + dz * 0.35 }); k.add('glow', new THREE.IcosahedronGeometry(0.11, 0), '#ff5a18', { x: x + dx * 0.35, y: 3.03, z: z + dz * 0.35 });
      this.fires.push({ x: x + dx * 0.35, y: 3.0, z: z + dz * 0.35, size: 0.5, power: 0.75 });
    }
    const flag = lit(new THREE.MeshStandardMaterial({ map: tex.banner(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95 }), 'banner', {
      vPars: 'uniform float uTime;', vBegin: '{ float o = instanceMatrix[3][0] * 0.7 + instanceMatrix[3][2]; float d = 1.0 - uv.y; transformed.z += (sin(uv.x * 9.0 + o) * 0.07 + sin(uTime * 1.6 + o + d * 3.0) * 0.10 * d + 0.05) ; }',
      normal: 'normal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))) * -1.0; if (dot(normal, vViewPosition) < 0.0) normal = -normal;',
    });
    const spots: [number, number, number][] = [[-15.5, -31.85, 0], [-5.4, -31.85, 0], [9.4, -31.85, 0], [21.2, -31.85, 0], [-31.85, -1.4, 1.571], [-31.85, 19.6, 1.571], [-31.85, 6.4, 1.571]];
    const banners = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.75, 3.7, 8, 8), flag, spots.length);
    spots.forEach(([x, z, ry], i) => { banners.setMatrixAt(i, mat4({ x, y: 4.1, z, ry })); k.at({ x, z, ry }, () => { k.add('iron', new THREE.CylinderGeometry(0.045, 0.045, 2.1, 8).rotateZ(Math.PI / 2), '#b89a5a', { y: 5.98, z: 0.06 }); for (const s of [-1, 1]) k.add('iron', new THREE.SphereGeometry(0.09, 8, 6), '#c8aa66', { x: s * 1.07, y: 5.98, z: 0.06 }); }); });
    banners.receiveShadow = true;
    this.group.add(banners);
    gate(k, this.group, this.fires, 2, -30.4, 0, PLAINS_GATE, '#f0e7da', 'flag');
    gate(k, this.group, this.fires, 30.4, 6, -Math.PI / 2, SPIRE_GATE, '#e8d4d0', 'crimson');
    gate(k, this.group, this.fires, -30.4, -7, Math.PI / 2, RIME_GATE, '#e6ecf0', 'flag');
    gate(k, this.group, this.fires, -2, 30.4, Math.PI, GROVE_GATE, '#dfe4d0', 'flag');
    // Old trees along the walls, hedges by the doors, and grass wherever feet do not go.
    const low = this.low, r = rng(31), of = (p: PropKind): Spot[] => zone.circles.filter((c) => c.prop === p).map((c) => ({ x: c.x, z: c.z, rot: c.rot, s: c.s }));
    const leaf = leafMaterial(), bark = barkMaterial();
    for (let v = 0; v < 2; v++) { const t = broadleaf(40 + v * 9, low), at = of('oak').filter((_, i) => i % 2 === v); instanced(this.group, t.leaves, leaf, at, ['#f4ffe0', '#ffeec0'][v], 31 + v, true, 0.3); instanced(this.group, t.trunk, bark, at, '#d8c4ac', 31 + v); }
    litter(this.group, zone, of('oak'), [['fern_02', low ? 10 : 24, 0.6, '#c0dc98'], ['dry_branches_medium_01', low ? 4 : 9, 0.8], ['dead_tree_trunk', low ? 2 : 4, 0.8]], 94, (x, z, d) => open(zone, x, z, d));
    instanced(this.group, shrub(5, low), leaf, of('bush'), '#d8f0c0', 33, true, 0.35);
    // Flowers where someone tends them: along the fences and under the house walls.
    const bloom: Spot[] = [];
    for (let i = 0; i < (low ? 260 : 420); i++) {
      const b = zone.boxes[i % zone.boxes.length], yard = b.prop === 'fence' ? 0.9 : 2.6, x = b.x + (r() * 2 - 1) * (b.hw + yard), z = b.z + (r() * 2 - 1) * (b.hd + yard);
      if (b.prop === 'forge' || b.prop === 'stall' || pathDistance(zone, x, z) < 3.3 || Math.max(Math.abs(x), Math.abs(z)) > 31 || zone.boxes.some((o) => o.prop !== 'fence' && Math.abs(x - o.x) < o.hw + 1.5 && Math.abs(z - o.z) < o.hd + 1.5)) continue;
      bloom.push({ x, z, rot: r() * 6, s: 0.42 + r() * 0.3 });
    }
    instanced(this.group, grassClump(), flowerMaterial(), bloom, '#ffffff', 35, false, 0.3);
    const tufts: Spot[] = [], patch = fbm(9, 41, 3);
    for (let tries = 0; tufts.length < (low ? 500 : 1700) && tries < 24000; tries++) {
      const x = (r() * 2 - 1) * 31, z = (r() * 2 - 1) * 31;
      if (r() > (patch(x / 62 + 0.5, z / 62 + 0.5) - 0.36) * 5 || Math.hypot(x, z) < 8.8 || pathDistance(zone, x, z) < 3 || zone.boxes.some((b) => Math.abs(x - b.x) < b.hw + 1.4 && Math.abs(z - b.z) < b.hd + 1.4)) continue;
      tufts.push({ x, z, rot: r() * 6, s: 0.4 + r() * 0.45 });
    }
    instanced(this.group, grassClump(), grassMaterial(1.45), tufts, '#c8f0a0', 34, false, 0.5);
  }

  /** Snow country: buried roofs, white firs, blue ice. The snow itself is laid by the materials. */
  private rime(k: Kit, zone: Zone) {
    const of = (p: PropKind): Spot[] => zone.circles.filter((c) => c.prop === p).map((c) => ({ x: c.x, z: c.z, rot: c.rot, s: c.s }));
    const r = rng(17), low = this.low, bark = barkMaterial(), hung: THREE.BufferGeometry[] = [];
    zone.boxes.forEach((b, i) => {
      const w = b.hw * 2 - 0.9, d = b.hd * 2 - 0.9, h = b.h + 1.2, wall = h * 0.62, half = (w + 0.34) / 2, eave = h - (h - wall) * ((half + 0.45) / half);
      k.at({ x: b.x, z: b.z }, () => house(k, w, d, h, 11 + i));
      // Icicles along both eaves.
      for (const s of [-1, 1]) for (let z = -d / 2 - 0.4; z < d / 2 + 0.4; z += 0.16 + r() * 0.2) { const l = 0.14 + r() * r() * 0.75; hung.push(new THREE.ConeGeometry(0.035 + l * 0.05, l, 5).rotateX(Math.PI).translate(b.x + s * (half + 0.4), eave - l / 2 + 0.02, b.z + z)); }
    });
    const ice = iceMaterial(), icicles = new THREE.Mesh(join(hung), ice);
    this.group.add(icicles);
    const rim: Spot[] = [];
    for (let i = 0; i < (low ? 150 : 280); i++) {
      const side = Math.floor(r() * 4), along = (r() * 2 - 1) * (zone.half + 12), out = zone.half + 1.5 + r() * 12;
      const [x, z] = [[along, -out], [-out, along], [along, out + 3], [out + 3, along]][side];
      if (Math.hypot(x + 66, z + 66) > 8 && Math.hypot(x - 66, z - 66) > 8) rim.push({ x, z, rot: r() * 6, s: 1.1 + r() * 0.9 });
    }
    const boughs = boughMaterial(), near = conifer(3, low), far = conifer(8, true), pines = of('pine');
    instanced(this.group, near.boughs, boughs, pines, '#ffffff', 11); instanced(this.group, near.trunk, bark, pines, '#c8b8a8', 11);
    instanced(this.group, far.boughs, boughs, rim, '#d0dae0', 12, false);
    for (let v = 0; v < 2; v++) instanced(this.group, deadTree(207 + v * 7, low), bark, of('tree').filter((_, i) => i % 2 === v), '#c8c4c4', v);
    const rocks = of('rock'), stone = rockMaterial(0.42);
    for (let v = 0; v < 2; v++) instanced(this.group, boulder(3 + v * 8, low ? 5 : 8), stone, rocks.filter((_, i) => i % 2 === v).map((c) => ({ ...c, y: 0.08 })), '#9ba3ac', 13 + v);
    litter(this.group, zone, [...of('tree'), ...pines], [['dead_tree_trunk', low ? 6 : 12, 0.85, '#d8dce4'], ['dry_branches_medium_01', low ? 8 : 18, 0.9, '#d0d4dc'], ['tree_stump_01', low ? 4 : 8, 0.75, '#d8dce4']], 92, (x, z, d) => open(zone, x, z, d));
    const shards = of('crystal');
    for (let v = 0; v < 2; v++) instanced(this.group, iceCluster(60 + v * 5), ice, shards.filter((_, i) => i % 2 === v), '#ffffff', 18 + v, true, 0.3);
    for (const c of shards) this.fires.push({ x: c.x, y: 1, z: c.z, size: 0, power: 0.22 * c.s, color: '#5cc8ff' });
    instanced(this.group, brokenColumn(), surfaceMaterial('flag', { vertexColors: false, tri: 0.3 }), of('column').map((c, i) => ({ ...c, tilt: i % 4 === 0 ? 0.14 : 0 })), '#e4ecf4', 14);
    // Last summer's grass, standing stiff through the crust.
    const tufts: Spot[] = [], patch = fbm(9, 53, 3);
    for (let tries = 0; tufts.length < (low ? 500 : 1600) && tries < 30000; tries++) {
      const x = (r() * 2 - 1) * 74, z = (r() * 2 - 1) * 74;
      if (r() > (patch(x / 150 + 0.5, z / 150 + 0.5) - 0.5) * 5 || pathDistance(zone, x, z) < 2.4 || zone.pools!.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + 0.5)) continue;
      tufts.push({ x, z, rot: r() * 6, s: 0.45 + r() * 0.5 });
    }
    for (let v = 0; v < 2; v++) instanced(this.group, tussock(5 + v * 9, low ? 14 : 24), strawMaterial(), tufts.filter((_, i) => i % 2 === v), v ? '#83775a' : '#6e6248', 16 + v, false, 0.4);
    gate(k, this.group, this.fires, -64.7, -64.7, Math.PI / 4, RIME_GATE, '#e6ecf0', 'flag');
    gateFor(k, this.group, this.fires, 'rime', zone.portals.find((p) => p.to === 'deep')!, '#cfe0dc', 'flag');
    gateFor(k, this.group, this.fires, 'rime', zone.portals.find((p) => p.to === 'gaol')!, '#b8a8a0', 'crypt');
    this.flakes.push(snowfall(low ? 420 : 900));
  }

  private plains(k: Kit, zone: Zone) {
    const of = (p: PropKind): Spot[] => zone.circles.filter((c) => c.prop === p).map((c) => ({ x: c.x, z: c.z, rot: c.rot, s: c.s }));
    const r = rng(5), bark = barkMaterial(), trees = of('tree'), low = this.low;
    for (let v = 0; v < 3; v++) instanced(this.group, deadTree(200 + v * 7, low), bark, trees.filter((_, i) => i % 3 === v), '#d8cec4', v);
    // A dark tree line stands in for the world beyond the playable area.
    const rim: Spot[] = [];
    for (let i = 0; i < (low ? 150 : 280); i++) {
      const side = Math.floor(r() * 4), along = (r() * 2 - 1) * (zone.half + 12), out = zone.half + 1.5 + r() * 12;
      const [x, z] = [[along, -out], [-out, along], [along, out + 3], [out + 3, along]][side];
      if (Math.hypot(x - 69, z - 69) > 8 && Math.hypot(x + 66, z + 66) > 8) rim.push({ x, z, rot: r() * 6, s: 1 + r() * 0.8 });
    }
    const boughs = boughMaterial(), near = conifer(3, low), far = conifer(8, true);
    instanced(this.group, near.boughs, boughs, of('pine'), '#ffffff', 11); instanced(this.group, near.trunk, bark, of('pine'), '#c8b8a8', 11);
    instanced(this.group, far.boughs, boughs, rim, '#b8c4c4', 12, false);
    const rocks = of('rock'), stone = rockMaterial(0.42);
    for (let v = 0; v < 2; v++) instanced(this.group, boulder(3 + v * 8, low ? 5 : 8), stone, rocks.filter((_, i) => i % 2 === v).map((c) => ({ ...c, y: 0.12 })), '#aaa59e', 13 + v);
    // Fist-sized stones, thicker along the paths and around the boulders.
    const chips: Spot[] = [];
    for (let i = 0; i < (low ? 350 : 1100); i++) { const c = rocks[i % rocks.length], a = r() * 6.283, d = i % 2 ? 0.9 + r() * r() * 3.4 : 0; chips.push({ x: d ? c.x + Math.cos(a) * d * c.s : (r() * 2 - 1) * 72, z: d ? c.z + Math.sin(a) * d * c.s : (r() * 2 - 1) * 72, rot: a, s: 0.05 + r() * r() * 0.2, y: 0.01 }); }
    instanced(this.group, pebble(21, 0.6), stone, chips, '#968f86', 17, false);
    instanced(this.group, brokenColumn(), surfaceMaterial('flag', { vertexColors: false, tri: 0.3 }), of('column').map((c, i) => ({ ...c, tilt: i % 3 === 0 ? 0.12 : 0 })), '#f0e8dc', 14);
    const graves = of('grave').map((c) => ({ ...c, tilt: (r() - 0.5) * 0.3 })), slab = rockMaterial(0.8);
    for (let v = 0; v < 3; v++) instanced(this.group, headstone(v), slab, graves.filter((_, i) => i % 3 === v), '#e8e4de', 15 + v);
    litter(this.group, zone, [...trees, ...of('pine')], [['dead_tree_trunk', low ? 8 : 16, 0.85], ['dry_branches_medium_01', low ? 12 : 30, 1.0], ['tree_stump_02', low ? 5 : 9, 0.8], ['tree_stump_01', low ? 4 : 8, 0.75], ['fern_02', low ? 10 : 26, 0.6, '#c8b888']], 91, (x, z, d) => open(zone, x, z, d));
    const tufts: Spot[] = [];
    const patch = fbm(9, 77, 3);
    for (let tries = 0; tufts.length < (low ? 2200 : 7500) && tries < 60000; tries++) {
      const x = (r() * 2 - 1) * 74, z = (r() * 2 - 1) * 74, k = patch(x / 150 + 0.5, z / 150 + 0.5) - 0.39;
      if (r() > k * 6 || pathDistance(zone, x, z) < 1.9 + r() * 1.6) continue;
      tufts.push({ x, z, rot: r() * 6, s: 0.4 + r() * 0.35 + Math.max(0, k) * r() * 2.4 });
    }
    instanced(this.group, grassClump(), grassMaterial(), tufts, '#ffffff', 16, false, 0.55);
    gate(k, this.group, this.fires, 68.2, 68.2, -Math.PI * 0.75, PLAINS_GATE, '#f0e7da', 'flag');
    gateFor(k, this.group, this.fires, 'ashen', zone.portals.find((p) => p.to === 'barrow')!, '#b8b0a4', 'flag');
  }

  private arena(k: Kit, zone: Zone) {
    const R = zone.half + 1;
    // The arena is the flat top of a ruined tower, standing in fire.
    k.drum('crimson', '#b89a96', R * 0.62, R - 0.2, 18, { y: -18.1 }, { seg: 64, open: true, shade: 0.35 });
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * 6.283, back = Math.cos(a) + Math.sin(a) < 0.2, c = Math.cos(a), s = Math.sin(a), gone = i % 11 === 4;
      k.box('crimson', i % 2 ? '#e0ccc8' : '#c8aeaa', 3.5, 0.34, 1.5, { x: c * (R - 0.3), z: s * (R - 0.3), ry: Math.PI / 2 - a });
      if (!gone) k.box('crimson', '#d8c0bc', 1.7, back ? 1.25 + (i % 3) * 0.2 : 0.34, 0.7, { x: c * R, z: s * R, y: 0.34, ry: Math.PI / 2 - a });
      if (i % 6 === 0 && back) k.at({ x: c * (R + 0.4), z: s * (R + 0.4), ry: -a }, () => {
        k.add('rock', tube([[0, -1, 0], [0.3, 2.4, 0], [-0.4, 5.6, 0], [-1.6, 8.4, 0]], [1.0, 0.8, 0.45, 0.04], { seg: 7 }), '#8a6a68');
        k.add('glow', new THREE.OctahedronGeometry(0.5), '#ff2a34', { y: 3.4, x: -0.35, sx: 0.4, sy: 1.1, sz: 0.4 }, { shade: 0.25 });
      });
    }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + 0.52; this.fires.push({ x: Math.cos(a) * 14, y: 3, z: Math.sin(a) * 14, size: 0, power: 0.5, color: '#ff2430' }); }
    const r = rng(9), rocks: Spot[] = Array.from({ length: 40 }, () => { const a = r() * 6.28, d = 36 + r() * 26; return { x: Math.cos(a) * d, z: Math.sin(a) * d, y: -13 + r() * 9, rot: r() * 6, s: 1.2 + r() * 3.4 }; });
    instanced(this.group, boulder(8, 5, 1.1), rockMaterial(0.2), rocks, '#8a5a58', 21, false);
    this.group.add(lava());
    const sig = sigil(17, '#e60d08', 0.3);
    sig.position.y = 0.03;
    this.group.add(sig);
  }

  /** How the event in this hall is going, as far as it shows on the hall itself. */
  contest(e: EventView | null, first: boolean, now: number) {
    this.slab?.contest(e, first, now);
    this.rising = this.zoneId === 'keep' && e?.phase === 'won';
    if (first && this.rising) this.dawn = 1;
  }

  /** Feeds sparks and drifting motes into the shared particle pool around the camera target. */
  update(dt: number, p: Particles, x: number, z: number, fire: THREE.Color, scale: number) {
    this.fog.position.set(x, 0.04, z);
    for (const f of this.flakes) { const u = (f.material as THREE.ShaderMaterial).uniforms; u.c.value.set(x, 0, z); u.px.value = scale; }
    this.slab?.update(dt);
    this.crowd?.update(dt);
    this.storm?.update(this.dawn > 0.2 ? 0 : dt);
    if (this.rising) this.dawn = Math.min(1, this.dawn + dt / 5);
    if (this.wet) this.wet.value = Math.min(1, this.dawn * 1.6);
    const pot = this.crucible;
    pot?.update(dt, p, Math.abs(pot.x - x) + Math.abs(pot.z - z) < 30);
    this.emberAt += dt * (this.low ? 22 : 44);
    const near = this.fires.filter((f) => f.size > 0 && Math.abs(f.x - x) + Math.abs(f.z - z) < 34);
    while (this.emberAt > 1) {
      this.emberAt--;
      for (const f of near) if (Math.random() < 0.085 * f.size) p.emit({ x: f.x + (Math.random() - 0.5) * 0.4 * f.size, y: f.y + 0.3, z: f.z + (Math.random() - 0.5) * 0.4 * f.size, vy: 1.6 + Math.random() * 1.8, vx: (Math.random() - 0.35) * 1.3, vz: (Math.random() - 0.5) * 1.3, life: 1 + Math.random() * 1.1, size: 0.05 + Math.random() * 0.05, color: SPARK });
      if (this.zoneId === 'rime' || this.zoneId === 'arena' || this.zoneId in LANDS) continue;
      if (this.zoneId === 'haven' && !this.day && Math.random() < 0.05) p.emit({ x: x + (Math.random() - 0.5) * 30, y: 0.4 + Math.random() * 1.8, z: z + (Math.random() - 0.5) * 30, vx: (Math.random() - 0.5) * 0.7, vy: (Math.random() - 0.4) * 0.35, vz: (Math.random() - 0.5) * 0.7, life: 3.5, size: 0.075, color: FIREFLY });
      if (Math.random() < 0.3) p.emit({ x: x + (Math.random() - 0.5) * 34, y: 0.3 + Math.random() * 5, z: z + (Math.random() - 0.5) * 34, vx: 0.5, vy: this.zoneId === 'spire' ? 0.9 : -0.12, vz: 0.25, life: 4, size: this.zoneId === 'spire' ? 0.075 : 0.05, color: this.zoneId === 'spire' ? fire : MOTE });
    }
  }
  dispose() {
    this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); });
  }
}
const FIREFLY = new THREE.Color('#d6f070').multiplyScalar(1.8), MOTE = new THREE.Color('#4a4a42'), SPARK = new THREE.Color('#ffa040').multiplyScalar(3);
