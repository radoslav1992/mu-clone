import * as THREE from 'three';
import { ITEMS } from '../../shared/data';
import type { HeroSpawn } from '../../shared/protocol';
import { CREST, DYES } from '../../shared/rivalry';
import { crestPicture } from './crest';
import { dropMesh } from './fx';
import { Kit } from './kit';
import { sack } from './props';
import { tube } from './sculpt';
import { Wings } from './wings';

type Cloth = [string, string];
/** Dyed linen, for keepers who fight under no crest. */
const LINEN: Cloth[] = [['#a83a34', '#eadcb8'], ['#2f6472', '#e4d6b0'], ['#4f6e3a', '#efe2ba'], ['#6a4a80', '#e2d2b4'], ['#b8782c', '#f0e4c4'], ['#33507c', '#dccfae']];
const HIGH = 0.78, DEEP = 0.86, WIDE = 2.3;

/** A guild's stall wears the two dyes its crest uses most. */
function clothFor(name: string, crest?: string): Cloth {
  let n = 0;
  for (const ch of name) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  const plain = LINEN[n % LINEN.length];
  if (!crest) return plain;
  const count = new Map<string, number>();
  for (const ch of crest) { const dye = DYES[parseInt(ch, 16)]; if (dye) count.set(dye, (count.get(dye) ?? 0) + 1); }
  const [a, b] = [...count].sort((x, y) => y[1] - x[1]).map(([dye]) => dye);
  return a ? [a, b ?? plain[1]] : plain;
}

/** A hanging that bellies out between the poles that hold it. */
function hanging(w: number, h: number, belly: number) {
  const g = new THREE.PlaneGeometry(w, h, 3, 8), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.cos((p.getY(i) / h) * Math.PI) * belly);
  g.computeVertexNormals();
  return g;
}

let frame: THREE.Group | null = null;
/** Everything but the cloth is the same at every stall, so it is built once. */
function timber() {
  if (frame) return frame.clone();
  const k = new Kit(), z = 0.95;
  for (const x of [-WIDE / 2 + 0.1, WIDE / 2 - 0.1]) for (const d of [-0.32, 0.32]) k.box('wood', '#7f6a56', 0.09, HIGH - 0.06, 0.09, { x, z: z + d });
  for (let i = 0; i < 4; i++) k.box('wood', ['#b89a7c', '#a98a70', '#c0a284', '#ad9076'][i], WIDE, 0.06, DEEP / 4 - 0.01, { y: HIGH - 0.06, z: z - DEEP / 2 + (i + 0.5) * (DEEP / 4) });
  k.box('wood', '#8f745c', WIDE - 0.2, 0.05, 0.6, { y: 0.2, z });
  // Poles that lean back a little, with a bar for the cloth and pegs in the ends.
  for (const x of [-1, 1]) {
    k.add('wood', tube([[x * 1.22, 0, -0.62], [x * 1.2, 1.4, -0.7], [x * 1.17, 2.78, -0.78]], [0.05, 0.045, 0.036], { seg: 7 }), '#8f7862');
    k.add('iron', new THREE.SphereGeometry(0.062, 8, 6), '#c8a860', { x: x * 1.17, y: 2.83, z: -0.78 });
    k.add('wood', tube([[x * 1.18, 2.42, -0.76], [x * 1.18, 2.36, -0.36]], [0.026], { seg: 5 }), '#7a6654');
  }
  k.add('wood', tube([[-1.32, 2.62, -0.775], [0, 2.64, -0.775], [1.32, 2.62, -0.775]], [0.032], { seg: 6 }), '#a88f74');
  // A lantern hangs from the pole that stands nearest the light.
  k.add('iron', tube([[1.18, 2.36, -0.4], [1.24, 2.44, -0.2], [1.24, 2.34, -0.1]], [0.016], { seg: 5 }), '#8a7e72');
  k.at({ x: 1.24, y: 1.98, z: -0.1 }, () => {
    for (const y of [0, 0.27]) k.drum('iron', '#6a625c', 0.09, 0.09, 0.03, { y }, { seg: 8 });
    k.add('iron', new THREE.ConeGeometry(0.1, 0.1, 8), '#6a625c', { y: 0.35 });
    k.add('glow', new THREE.CylinderGeometry(0.062, 0.062, 0.22, 8), '#ffa53c', { y: 0.15 }, { shade: 0.6 });
  });
  // The day's takings, and what did not fit on the boards.
  k.box('wood', '#6a4a34', 0.24, 0.13, 0.17, { x: -0.98, y: HIGH, z: 0.66 });
  k.box('iron', '#c8a860', 0.25, 0.02, 0.18, { x: -0.98, y: HIGH + 0.09, z: 0.66 });
  for (let i = 0; i < 5; i++) k.drum('iron', '#e8b84a', 0.03, 0.03, 0.012, { x: -0.78 + (i % 2) * 0.05, y: HIGH + (i >> 1) * 0.012, z: 0.62 + (i % 3) * 0.03 }, { seg: 9 });
  sack(k, -1.05, -0.12, 0.7); sack(k, 1.0, 0.28, 0.55);
  frame = new THREE.Group();
  k.build(frame);
  // Only what is large throws a shadow. Ten stalls side by side should not cost a phone its frame rate.
  for (const m of frame.children) if (((m as THREE.Mesh).material as THREE.MeshStandardMaterial).metalness > 0.5) m.castShadow = false;
  return frame.clone();
}

/** Lays one piece on the counter the way a merchant would, turned so that it can be told apart from above. */
function lay([id, up, ex]: [string, number, 0 | 1]) {
  const b = ITEMS[id], g = new THREE.Group();
  if (b.slot === 'wings') {
    const w = new Wings(id, up);
    w.update(0, false);
    w.group.scale.setScalar(0.36);
    w.group.position.set(0, 0.34, -0.12);
    w.group.rotation.y = 0.2;
    g.add(w.group);
    return g;
  }
  const d = dropMesh(b.kind === 'jewel' ? 'jewel' : 'gear', b.color, id, !!ex), gem = d.getObjectByName('spin');
  d.remove(d.children[0]); // The light that marks loot on the ground would hide a merchant's face.
  const it = d.children[0], long = id.startsWith('weapon') || b.slot === 'offhand';
  if (gem) { gem.position.y = 0.5; gem.scale.setScalar(0.62); }
  else it.rotation.y = long ? 0.42 : id.startsWith('mate_') ? 0.4 : 0.15;
  d.scale.setScalar(gem ? 0.42 : long ? 0.8 : b.kind === 'gear' && b.slot !== 'ring' && b.slot !== 'pendant' ? 0.66 : 0.9);
  g.add(d);
  return g;
}

/** The stall a hero keeps: a counter toward the viewer with real goods on it, and a cloth in the keeper's colours behind. */
export class Booth {
  group = new THREE.Group();
  private cloth = new THREE.Group();
  private goods = new THREE.Group();
  private dress = '';
  private shown = '';
  private age = 0;
  private spin: THREE.Object3D[] = [];
  private flag: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> | null = null;
  constructor(s: HeroSpawn) {
    this.group.add(timber(), this.cloth, this.goods);
    this.set(s);
  }
  set(s: HeroSpawn) {
    const dress = `${s.n}${s.gd?.[1] ?? ''}`, shown = JSON.stringify(s.st!.g);
    if (dress !== this.dress) { this.dress = dress; this.hang(clothFor(s.n, s.gd?.[1]), s.gd?.[1]); }
    if (shown !== this.shown) { this.shown = shown; this.fill(s.st!.g); }
  }
  private strip() {
    for (const m of this.cloth.children) (m as THREE.Mesh).geometry.dispose();
    this.flag?.material.map?.dispose();
    this.flag?.material.dispose();
    this.flag = null;
    this.cloth.clear();
  }
  private hang([a, b]: Cloth, crest?: string) {
    this.strip();
    const k = new Kit(), n = 6, w = 2.32 / n;
    for (let i = 0; i < n; i++) {
      const x = -1.16 + (i + 0.5) * w, c = i % 2 ? b : a;
      k.add('cloth', hanging(w + 0.005, 2.3, -0.1), c, { x, y: 1.46, z: -0.75, rx: -0.05 }, { shade: 0.62 });
      // A short awning over the keeper's head, with a scalloped edge.
      k.add('cloth', hanging(w + 0.005, 0.52, -0.03), c, { x, y: 2.5, z: -0.56, rx: -1.08 }, { shade: 0.9 });
      k.add('cloth', new THREE.CylinderGeometry(w / 2, w / 2, 0.014, 12, 1, false, 0, Math.PI).rotateX(-Math.PI / 2).rotateZ(-Math.PI / 2), c, { x, y: 2.375, z: -0.33 }, { shade: 0.8 });
    }
    // The drape over the front of the counter, and a runner under the goods.
    const front = 0.95 + DEEP / 2 + 0.006;
    // Both are thin: a ledge on top of them would catch the edge of a shadow and flicker.
    k.box('cloth', a, WIDE + 0.04, 0.5, 0.008, { y: HIGH - 0.494, z: front }, { shade: 0.55 });
    for (let i = 0; i < 5; i++) k.add('cloth', new THREE.CylinderGeometry(0.235, 0.235, 0.022, 3, 1).rotateX(Math.PI / 2).rotateZ(Math.PI), a, { x: (i - 2) * 0.468, y: HIGH - 0.6, z: front - 0.012, sy: 0.7 }, { shade: 0.5 });
    k.box('cloth', b, WIDE + 0.05, 0.05, 0.006, { y: HIGH - 0.1, z: front + 0.007 });
    // Dark under the goods, so that steel and stones stand out on it.
    k.box('cloth', `#${new THREE.Color(a).multiplyScalar(0.42).getHexString()}`, WIDE - 0.5, 0.012, DEEP - 0.12, { y: HIGH, z: 0.95, x: 0.12 });
    for (const s of [-1, 1]) k.box('cloth', b, 0.05, 0.016, DEEP - 0.12, { y: HIGH, z: 0.95, x: 0.12 + s * (WIDE / 2 - 0.27) });
    k.build(this.cloth);
    if (!crest) return;
    const map = new THREE.CanvasTexture(crestPicture(crest, CREST * 8));
    map.colorSpace = THREE.SRGBColorSpace;
    map.magFilter = THREE.NearestFilter;
    this.flag = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshStandardMaterial({ map, transparent: true, alphaTest: 0.5, roughness: 0.95 }));
    this.flag.position.set(0, HIGH - 0.31, front + 0.012);
    this.cloth.add(this.flag);
  }
  private fill(goods: [string, number, 0 | 1][]) {
    this.goods.clear();
    this.spin = [];
    goods.forEach((g, i) => {
      const it = lay(g), gem = it.getObjectByName('spin');
      it.position.set((i - (goods.length - 1) / 2) * 0.42 + 0.06, HIGH + 0.02, 0.98 + (i % 2 ? -0.1 : 0.06));
      if (gem) this.spin.push(gem);
      it.traverse((o) => { o.castShadow = false; });
      this.goods.add(it);
    });
  }
  update(dt: number) {
    // Goes up in a moment, a little too far, and settles.
    if (this.age < 0.45) {
      this.age = Math.min(0.45, this.age + dt);
      const k = this.age / 0.45, up = 1 - (1 - k) ** 3 * Math.cos(k * 5);
      this.group.scale.set(0.7 + 0.3 * k, Math.max(0.02, up), 0.7 + 0.3 * k);
    }
    for (const g of this.spin) g.rotation.y += dt * 1.2;
  }
  dispose() { this.strip(); this.group.removeFromParent(); }
}
