import * as THREE from 'three';
import { ITEMS, type ItemBase } from '../../shared/data';
import { chamferBox } from './kit';
import { casketGeometry, gearGeometry, lessonGeometry, tokenGeometry, trinketGeometry } from './models';
import { B, P, RigBuilder, environment, rigMaterial } from './rig';
import { blade, tube, type V3 } from './sculpt';
import { Skin, renderer } from './surfaces';
import { mateOf } from '../../shared/companions';
import { mateGeometry } from './mates';
import { hallGeometry, isHallThing } from './oathless';
import { growthGeometry } from './riftwork';
import { WING_STYLES, Wings } from './wings';

/**
 * Item pictures, loot on the ground and the metalwork of the interface. All of it is made from the
 * models the heroes wear, so a sword in the bag is the sword in the hand.
 */

const gear = new Map<string, THREE.BufferGeometry>();
/** One piece of gear on its own, centred, with its longest side set to 1. */
export function relicGeometry(id: string) {
  let g = gear.get(id);
  if (!g) {
    const b = ITEMS[id];
    const mate = mateOf(id);
    g = mate ? mateGeometry(mate.id) : isHallThing(id) ? hallGeometry(id, b.color) : b.kind === 'fruit' || b.kind === 'part' ? growthGeometry(id, b.color) : b.kind === 'casket' ? casketGeometry(b.tier, b.color) : b.kind === 'token' ? tokenGeometry(id, b.color) : b.kind === 'lesson' ? lessonGeometry(b.cls === 'warlock', b.color) : b.plain ? trinketGeometry(b.slot === 'ring', b.color, b.tier) : gearGeometry(b.slot!, b.cls ?? 'knight', b.look ?? b.tier);
    g.computeBoundingBox();
    const box = g.boundingBox!, c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    g.translate(-c.x, -c.y, -c.z).scale(...(new THREE.Vector3().setScalar(1 / Math.max(s.x, s.y, s.z)).toArray() as V3));
    g.computeBoundingSphere();
    gear.set(id, g);
  }
  return g;
}

const stones = new Map<string, THREE.Group>();
/** Cut stones: a brilliant, a step-cut slab and a cluster of raw crystal. */
export function gemMesh(id: string) {
  const hit = stones.get(id);
  if (hit) return hit.clone();
  const b = ITEMS[id], t = b.tier, parts: THREE.BufferGeometry[] = [];
  if (t === 1) parts.push(new THREE.CylinderGeometry(0.5, 0, 0.62, 8, 1).translate(0, -0.23, 0), new THREE.CylinderGeometry(0.28, 0.5, 0.2, 8, 1).translate(0, 0.18, 0));
  else if (t === 2) parts.push(new THREE.CylinderGeometry(0.4, 0.4, 0.42, 6, 1), new THREE.CylinderGeometry(0.2, 0.4, 0.28, 6, 1).translate(0, 0.35, 0), new THREE.CylinderGeometry(0.4, 0.12, 0.34, 6, 1).translate(0, -0.38, 0));
  else if (t === 5) {
    // A bud of green crystal with its leaves still closed around it.
    parts.push(new THREE.CylinderGeometry(0, 0.24, 0.5, 6, 1).translate(0, 0.3, 0), new THREE.CylinderGeometry(0.24, 0.05, 0.4, 6, 1).translate(0, -0.15, 0));
    for (let i = 0; i < 5; i++) parts.push(...[new THREE.CylinderGeometry(0, 0.13, 0.42, 4, 1).translate(0, 0.25, 0), new THREE.CylinderGeometry(0.13, 0, 0.3, 4, 1).translate(0, -0.11, 0)].map((q) => q.scale(1, 1, 0.5).rotateX(0.62).translate(0, -0.12, 0.27).rotateY(i * 1.2566)));
  }
  else if (t === 4) parts.push(new THREE.SphereGeometry(0.4, 7, 5).scale(0.92, 1, 0.92), new THREE.ConeGeometry(0.3, 0.44, 7, 1).translate(0, 0.42, 0));
  else for (const [x, y, s, a] of [[0, 0.02, 1, 0], [-0.27, -0.16, 0.6, 0.42], [0.25, -0.2, 0.52, -0.46]]) parts.push(new THREE.CylinderGeometry(0.17, 0.2, 0.62, 5, 1).scale(s, s, s).rotateZ(a).translate(x, y, 0), new THREE.CylinderGeometry(0, 0.17, 0.3, 5, 1).translate(0, 0.46, 0).scale(s, s, s).rotateZ(a).translate(x, y, 0), new THREE.CylinderGeometry(0.2, 0.05, 0.2, 5, 1).translate(0, -0.41, 0).scale(s, s, s).rotateZ(a).translate(x, y, 0));
  const m = new THREE.MeshStandardMaterial({ flatShading: true, metalness: 0.1, roughness: 0.06, envMapIntensity: 3.2 }), g = new THREE.Group();
  m.color.set(b.color).multiplyScalar(0.8);
  m.emissive.set(b.color);
  m.emissiveIntensity = 0.34;
  for (const p of parts) g.add(new THREE.Mesh(p, m));
  stones.set(id, g);
  return g.clone();
}

// ---------------------------------------------------------------- the picture booth

let booth: { scene: THREE.Scene; cam: THREE.OrthographicCamera; key: THREE.DirectionalLight; steel: THREE.MeshStandardMaterial } | null = null;
function setUp() {
  if (booth) return booth;
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20), key = new THREE.DirectionalLight('#fff0dc', 3.4), rim = new THREE.DirectionalLight('#8fb0ff', 2.2);
  scene.environment = environment(renderer(), 'booth', '#3a4258', '#3c2a1c', '#c4d6ff', '#ffb070');
  key.position.set(-3, 5, 6);
  rim.position.set(4, 1, -2);
  cam.position.z = 8;
  scene.add(cam, key, rim, new THREE.AmbientLight('#ffffff', 0.5));
  return (booth = { scene, cam, key, steel: rigMaterial().mat });
}

/** Renders one object against nothing. `half` is how many units reach from the centre to the top edge. */
function shoot(o: THREE.Object3D, w: number, h: number, half: number, glow = false) {
  const { scene, cam } = setUp(), gl = renderer();
  const target = new THREE.WebGLRenderTarget(w, h, { colorSpace: THREE.SRGBColorSpace, samples: 4 });
  cam.top = half; cam.bottom = -half; cam.left = (-half * w) / h; cam.right = (half * w) / h;
  cam.updateProjectionMatrix();
  scene.add(o);
  const old = gl.getRenderTarget(), alpha = gl.getClearAlpha(), clear = gl.getClearColor(new THREE.Color()), auto = gl.autoClear;
  gl.setRenderTarget(target);
  gl.setClearColor(0, 0);
  gl.autoClear = true;
  gl.render(scene, cam);
  const px = new Uint8Array(w * h * 4);
  gl.readRenderTargetPixels(target, 0, 0, w, h, px);
  gl.setRenderTarget(old);
  gl.setClearColor(clear, alpha);
  gl.autoClear = auto;
  scene.remove(o);
  target.dispose();
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  const c = el.getContext('2d')!, img = c.createImageData(w, h), d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = ((h - 1 - y) * w + x) * 4, t = (y * w + x) * 4;
    // Light has no coverage of its own, so its brightness stands in for opacity.
    const a = glow ? Math.max(px[s], px[s + 1], px[s + 2]) : px[s + 3], k = a ? 255 / a : 0;
    for (let i = 0; i < 3; i++) d[t + i] = Math.min(255, px[s + i] * k);
    d[t + 3] = a;
  }
  c.putImageData(img, 0, 0);
  return el;
}

/** Puts a dark outline and a soft shadow behind a picture so it reads on any tile. */
function outline(src: HTMLCanvasElement, unit = src.width) {
  const el = document.createElement('canvas');
  el.width = src.width;
  el.height = src.height;
  const c = el.getContext('2d')!;
  c.shadowColor = 'rgba(4,2,6,.95)';
  c.shadowBlur = unit * 0.03;
  c.drawImage(src, 0, 0);
  c.shadowBlur = unit * 0.05;
  c.shadowOffsetY = unit * 0.03;
  c.drawImage(src, 0, 0);
  return el;
}

const PIC = 128;
/** Which way a piece is turned to have its picture taken. Shields and books face out from the arm that holds them. */
const stance = (b: ItemBase): V3 => (b.slot === 'companion' ? [0.1, mateOf(b.id)!.pace ? -0.95 : -0.3, 0] : b.kind === 'relic' ? [0, -0.25, 0] : isHallThing(b.id) ? [0.12, -0.36, 0] : b.kind === 'fruit' ? [0.2, -0.35, 0] : b.kind === 'part' ? [0, -0.25, -0.35] : b.kind === 'casket' ? [0.42, -0.55, 0] : b.kind === 'token' ? [0.16, -0.3, 0] : b.kind === 'lesson' ? (b.cls === 'warlock' ? [0.12, -0.2, 0] : [0.24, 0.3, 0]) : b.slot === 'offhand' ? (b.cls === 'ranger' ? [0.05, Math.PI - 0.35, 0] : [0.08, -Math.PI / 2 + 0.42, 0]) : b.slot === 'ring' ? [0.35, 0.55, 0] : b.slot === 'pendant' ? [0, 0.18, 0] : b.slot === 'gloves' || b.slot === 'boots' ? [0.12, -0.6, 0] : [0.1, -0.5, 0]);
/** The same piece drawn to fill the block of squares it takes in a bag: blades stand upright, wings spread wide. */
export function relicInBag(id: string): HTMLCanvasElement {
  const b = ITEMS[id], [w, h] = b.size, g = new THREE.Group();
  if (b.kind === 'jewel') return relicPicture(id)!;
  if (WING_STYLES[id]) g.add(spread(id));
  else {
    const m = new THREE.Mesh(relicGeometry(id), setUp().steel);
    if (b.slot === 'weapon') {
      if (b.cls === 'ranger') m.rotation.set(0, -Math.PI / 2 + 0.3, 0);
      else m.rotation.set(-Math.PI / 2, Math.PI / 2 - 0.25, 0, 'YXZ');
      // Wide blocks leave room to lean.
      g.rotation.z = w > 1 ? (b.cls === 'ranger' ? Math.PI / 2 - 0.1 : -0.3) : 0;
    } else m.rotation.set(...stance(b), 'XYZ');
    g.add(m);
  }
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g, true), s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), all = new THREE.Group();
  all.add(g);
  all.position.set(-c.x, -c.y, 0);
  return outline(shoot(all, w * 80, h * 80, Math.max(s.y, (s.x * h) / w) * 0.53), 80);
}
function spread(id: string) {
  const w = new Wings(id);
  w.group.children.forEach((m, i) => { m.position.set(i ? -0.05 : 0.05, 0, 0); m.rotation.set(0, i ? 0.12 : -0.12, i ? 0.12 : -0.12); });
  w.group.position.y = 0.32;
  w.group.rotation.y = Math.PI;
  return w.group;
}
/** The picture for anything that has a model, or null when it has to be drawn by hand. */
export function relicPicture(id: string): HTMLCanvasElement | null {
  const g = new THREE.Group(), b = ITEMS[id], { steel } = setUp();
  if (WING_STYLES[id]) {
    const pic = shoot(g.add(spread(id)), PIC, PIC, WING_STYLES[id].span * 1.12, WING_STYLES[id].energy);
    return WING_STYLES[id].energy ? pic : outline(pic);
  }
  if (id === 'hunt' || id === 'attack') {
    for (const s of id === 'hunt' ? [1, -1] : [1]) {
      const m = new THREE.Mesh(relicGeometry('weapon_knight_2'), steel), turn = new THREE.Group();
      m.rotation.set(-Math.PI / 2, Math.PI / 2, 0, 'YXZ');
      turn.add(m);
      turn.rotation.z = s * -0.74;
      turn.position.z = s * 0.1;
      g.add(turn);
    }
    return outline(shoot(g, PIC, PIC, 0.42));
  }
  if (id === 'hero') return relicPicture('helmet_2');
  if (!b) return null;
  if (b.kind === 'jewel') {
    const m = gemMesh(id);
    m.rotation.set(0.42, 0.5, 0.12);
    g.add(m);
    return outline(shoot(g, PIC, PIC, 0.68));
  }
  const m = new THREE.Mesh(relicGeometry(id), steel), turn = new THREE.Group();
  if (b.slot === 'weapon') {
    // Blades point to the upper right. Turn them a little so the flat catches the light.
    m.rotation.set(-Math.PI / 2, b.cls === 'ranger' ? 0.35 : Math.PI / 2 - 0.25, 0, 'YXZ');
    if (b.cls === 'ranger') m.rotation.set(0, -Math.PI / 2 + 0.3, 0);
    turn.rotation.z = b.cls === 'ranger' ? -0.5 : -0.78;
  } else m.rotation.set(...stance(b), 'XYZ');
  // A scroll lies across its square.
  if (b.kind === 'lesson' && b.cls === 'warlock') turn.rotation.z = -0.62;
  g.add(turn.add(m));
  return outline(shoot(g, PIC, PIC, b.slot === 'weapon' ? (b.look ? 0.45 : 0.41) : b.kind === 'lesson' ? (b.cls === 'warlock' ? 0.44 : 0.52) : b.slot === 'helmet' ? 0.6 : 0.58));
}

// ---------------------------------------------------------------- interface metalwork

const IRON = { c: '#55535c', metal: 0.92, layer: Skin.plate }, DARK = { c: '#2c2a31', metal: 0.85, layer: Skin.plate }, BRONZE = { c: '#93794c', metal: 0.95, layer: Skin.plate };
const leaf = (len: number, w: number, angle: number) => blade([[0, w * 0.5, 0.03], [len * 0.22, w, 0.034], [len * 0.5, w * 0.62, 0.026], [len, 0.003, 0.004]]).rotateY(Math.PI / 2).rotateZ(angle);

function forged(make: (r: RigBuilder) => void, w: number, h: number, scale: number) {
  const r = new RigBuilder();
  make(r);
  const g = r.build(), url = shoot(new THREE.Mesh(g, setUp().steel), Math.round(w * scale), Math.round(h * scale), h / 200).toDataURL();
  g.dispose();
  return `url(${url})`;
}

/** The setting for a life or mana orb: a riveted hoop held by four bronze talons. */
const orbSetting = (r: RigBuilder) => {
  const hoop = (R: number, t: number, z: number, m: object) => r.add(new THREE.TorusGeometry(R, t, 12, 72), B.torso, { ...IRON, ...m, at: [0, 0, z] });
  hoop(0.615, 0.062, 0, { scale: [1, 1, 0.75] });
  hoop(0.548, 0.016, 0.045, BRONZE);
  hoop(0.682, 0.014, 0.02, BRONZE);
  for (let i = 0; i < 24; i++) if (i % 6 !== 3) { const a = (i / 24) * Math.PI * 2; r.add(P.dome, B.torso, { ...BRONZE, at: [Math.cos(a) * 0.618, Math.sin(a) * 0.618, 0.043], rot: [Math.PI / 2, 0, 0], scale: [0.03, 0.026, 0.03] }); }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4, at = (d: number, side: number, z: number): V3 => [Math.cos(a) * d - Math.sin(a) * side, Math.sin(a) * d + Math.cos(a) * side, z];
    r.add(tube([at(0.8, 0, -0.03), at(0.735, 0, 0.09), at(0.6, 0, 0.17), at(0.47, 0, 0.12)], [0.03, 0.06, 0.043, 0.003], { seg: 12, steps: 18 }), B.torso, BRONZE);
    for (const s of [-1, 1]) r.add(tube([at(0.755, s * 0.02, 0.03), at(0.71, s * 0.11, 0.08), at(0.6, s * 0.19, 0.08)], [0.03, 0.026, 0.003], { seg: 9, steps: 12 }), B.torso, BRONZE);
    r.add(P.ball, B.torso, { ...IRON, at: at(0.775, 0, 0.05), scale: 0.085 });
  }
};

/** A square frame cut into nine by CSS: plain rails that stretch, and leafed corners that do not. */
const windowFrame = (r: RigBuilder) => {
  const R = 1.66;
  for (let i = 0; i < 4; i++) {
    const rz = (i * Math.PI) / 2, cos = Math.round(Math.cos(rz)), sin = Math.round(Math.sin(rz)), at = (x: number, y: number, z: number): V3 => [x * cos - y * sin, x * sin + y * cos, z];
    r.add(chamferBox(R * 2, 0.105, 0.08, 0.034).rotateZ(rz), B.torso, { ...IRON, layer: Skin.cloth, metal: 0.8, c: '#5c5a63', at: at(0, R, 0) });
    r.add(tube([at(-R, R - 0.075, 0.005), at(R, R - 0.075, 0.005)], [0.017], { seg: 8, steps: 1 }), B.torso, { ...BRONZE, layer: Skin.cloth });
    // Corner fitting: a bossed plate with leaves running along both rails and one into the field.
    const X = -R, Y = R;
    r.add(leaf(0.52, 0.085, rz), B.torso, { ...BRONZE, at: at(X + 0.05, Y + 0.004, 0.06) });
    r.add(leaf(0.52, 0.085, rz - Math.PI / 2), B.torso, { ...BRONZE, at: at(X - 0.004, Y - 0.05, 0.06) });
    r.add(leaf(0.26, 0.05, rz - Math.PI / 4), B.torso, { ...BRONZE, at: at(X + 0.05, Y - 0.05, 0.05) });
    r.add(chamferBox(0.2, 0.2, 0.08, 0.05).rotateZ(rz + Math.PI / 4), B.torso, { ...DARK, at: at(X, Y, 0.06) });
    r.add(P.ball, B.torso, { ...IRON, c: '#8a8791', at: at(X, Y, 0.1), scale: [0.115, 0.115, 0.1] });
    r.add(new THREE.TorusGeometry(0.066, 0.013, 8, 24), B.torso, { ...BRONZE, at: at(X, Y, 0.11) });
  }
};

/** The rim of a skill or equipment slot. */
const slotRim = (r: RigBuilder) => {
  const R = 0.29;
  for (let i = 0; i < 4; i++) {
    const rz = (i * Math.PI) / 2, cos = Math.round(Math.cos(rz)), sin = Math.round(Math.sin(rz)), at = (x: number, y: number, z: number): V3 => [x * cos - y * sin, x * sin + y * cos, z];
    r.add(chamferBox(R * 2 + 0.05, 0.05, 0.05, 0.018).rotateZ(rz), B.torso, { ...IRON, c: '#6d6a74', at: at(0, R, 0) });
    r.add(tube([at(-R, R - 0.031, 0), at(R, R - 0.031, 0)], [0.008], { seg: 6, steps: 1 }), B.torso, BRONZE);
    r.add(P.ball, B.torso, { ...BRONZE, at: at(-R, R, 0.03), scale: 0.062 });
  }
};
const roundRim = (r: RigBuilder) => {
  r.add(new THREE.TorusGeometry(0.29, 0.032, 10, 48), B.torso, { ...IRON, c: '#6d6a74' });
  r.add(new THREE.TorusGeometry(0.255, 0.009, 6, 48), B.torso, { ...BRONZE, at: [0, 0, 0.02] });
};

/** The hoop around the map: a riveted ring with four fittings where a compass would have them. */
const mapRing = (r: RigBuilder) => {
  const hoop = (R: number, t: number, z: number, m: object) => r.add(new THREE.TorusGeometry(R, t, 12, 96), B.torso, { ...IRON, ...m, at: [0, 0, z] });
  hoop(0.8, 0.05, 0, { scale: [1, 1, 0.8], c: '#6d6a74' });
  hoop(0.744, 0.014, 0.03, BRONZE);
  hoop(0.856, 0.012, 0.015, BRONZE);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a);
    r.add(leaf(0.3, 0.05, a + Math.PI / 2 + 0.16), B.torso, { ...BRONZE, at: [x * 0.8, y * 0.8, 0.045] });
    r.add(leaf(0.3, 0.05, a - Math.PI / 2 - 0.16), B.torso, { ...BRONZE, at: [x * 0.8, y * 0.8, 0.045] });
    r.add(P.ball, B.torso, { ...IRON, c: '#8a8791', at: [x * 0.8, y * 0.8, 0.06], scale: [0.085, 0.085, 0.07] });
    r.add(new THREE.TorusGeometry(0.05, 0.011, 8, 24), B.torso, { ...BRONZE, at: [x * 0.8, y * 0.8, 0.075] });
  }
};

/** Casts the interface fittings and hands them to the style sheet. */
export function dressInterface() {
  const css = document.documentElement.style, k = Math.min(2, Math.max(1.5, window.devicePixelRatio));
  css.setProperty('--setting', forged(orbSetting, 172, 172, k));
  css.setProperty('--frame', forged(windowFrame, 360, 360, 1.5));
  css.setProperty('--rim', forged(slotRim, 66, 66, 2));
  css.setProperty('--hoop', forged(roundRim, 66, 66, 2));
  css.setProperty('--ring', forged(mapRing, 182, 182, k));
}

