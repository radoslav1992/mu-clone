import * as THREE from 'three';
import { BALL, ownGoal } from '../../shared/ball';
import type { BallSpot, BallView } from '../../shared/protocol';
import { CREST, DYES } from '../../shared/rivalry';
import { PIT_GATE } from '../../shared/world';
import type { Actor } from './actor';
import { crestPicture } from './crest';
import type { Particles } from './fx';
import { Kit } from './kit';
import { tube } from './sculpt';
import { lit, sharedTime, world } from './shading';

const PI = Math.PI, RISE = 0.9, DEPTH = 1.45;

/** The two dyes that tell the sides apart: what each crest is mostly made of, as long as that can be seen on sand and is not the same twice. */
export function sideColors(a: string, b: string): [string, string] {
  const dyes = (crest: string) => {
    const n = new Map<string, number>();
    for (const ch of crest) { const d = DYES[parseInt(ch, 16)]; if (d) n.set(d, (n.get(d) ?? 0) + 1); }
    return [...n].sort((p, q) => q[1] - p[1]).map(([d]) => d);
  };
  const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), gap = (p: string, q: string) => Math.hypot(...rgb(p).map((v, i) => v - rgb(q)[i]));
  // The sand itself counts as taken.
  const clear = (c: string, not: string[]) => Math.max(...rgb(c)) > 90 && not.every((q) => gap(c, q) > 95), SAND = '#c9ab7e';
  const first = [...dyes(a), '#3f7fd0'].find((c) => clear(c, [SAND]))!;
  return [first, [...dyes(b), '#c8382e', '#4fc3b4'].find((c) => clear(c, [SAND, first]))!];
}

let mesh: THREE.Texture | null = null;
/** Knotted cord, one square of the net. */
function netting() {
  if (mesh) return mesh;
  const c = document.createElement('canvas'), n = 64;
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  g.lineCap = 'round';
  for (const [w, s] of [[9, '#6a5a44'], [5, '#e6d6b4']] as const) { g.lineWidth = w; g.strokeStyle = s; g.beginPath(); g.moveTo(0, 0); g.lineTo(n, 0); g.moveTo(0, n); g.lineTo(n, n); g.moveTo(0, 0); g.lineTo(0, n); g.moveTo(n, 0); g.lineTo(n, n); g.stroke(); }
  g.fillStyle = '#c8b48e';
  for (const x of [0, n]) for (const y of [0, n]) { g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); }
  mesh = new THREE.CanvasTexture(c);
  mesh.colorSpace = THREE.SRGBColorSpace;
  mesh.wrapS = mesh.wrapT = THREE.RepeatWrapping;
  mesh.anisotropy = 4;
  return mesh;
}

// What is only needed while a game is on is made for the first one and kept, so that the next ones start without a hitch.
let kept: { flags: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial]; net: THREE.Material; ring: THREE.Material; hide: THREE.Material; chalk: THREE.ShaderMaterial } | null = null;
function stuff() {
  const flag = () => new THREE.MeshStandardMaterial({ transparent: true, alphaTest: 0.5, roughness: 0.95, side: THREE.DoubleSide });
  return (kept ??= {
    flags: [flag(), flag()], hide: leather(), chalk: chalk(),
    net: new THREE.MeshStandardMaterial({ map: netting(), transparent: true, alphaTest: 0.12, depthWrite: false, side: THREE.DoubleSide, roughness: 1 }),
    ring: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.82, depthWrite: false, toneMapped: false }),
  });
}

/** A goal in the gate at one end. It faces +z, and its net hangs down behind. */
class Goal {
  group = new THREE.Group();
  private net: THREE.Mesh;
  private rest: Float32Array;
  private hit: { x: number; y: number; t: number } | null = null;
  constructor(private east: boolean, dye: string, crest: string, pit: number) {
    const k = new Kit(), W = BALL.mouth + 0.1, H = BALL.bar, g = this.group;
    for (const x of [-W, W]) {
      k.drum('wood', '#a98a6a', 0.115, 0.1, H + 0.14, { x }, { seg: 10 });
      for (const y of [0.35, 1.5]) k.drum('iron', '#8a7a62', 0.135, 0.135, 0.09, { x, y }, { seg: 10 });
      k.add('iron', new THREE.SphereGeometry(0.15, 10, 8), '#d0a452', { x, y: H + 0.22 });
      k.add('wood', tube([[x, H - 0.05, 0], [x * 1.02, 1.2, -DEPTH * 0.62], [x * 1.04, 0, -DEPTH]], [0.045, 0.04], { seg: 6 }), '#8f7458');
      // Cloth in the colour of whoever keeps it, wound about the post.
      k.drum('cloth', dye, 0.128, 0.124, 0.62, { x, y: 0.62 }, { seg: 10 });
    }
    k.add('wood', tube([[-W - 0.18, H, 0], [0, H + 0.02, 0], [W + 0.18, H, 0]], [0.09], { seg: 9 }), '#b09070');
    for (let i = 0; i < 7; i++) { const w = (W * 2) / 7; k.add('cloth', new THREE.CylinderGeometry(w / 2, w / 2, 0.03, 14, 1, false, 0, PI).rotateX(PI / 2).rotateZ(PI), i % 2 ? '#e6d8b8' : dye, { x: -W + (i + 0.5) * w, y: H - 0.03, z: 0.02 }, { shade: 0.9 }); }
    k.add('wood', tube([[-W * 1.04, 0.04, -DEPTH], [W * 1.04, 0.04, -DEPTH]], [0.05], { seg: 6 }), '#8f7458');
    k.build(g);
    // The crest stands on the bar, where it can be seen from the other end.
    const map = new THREE.CanvasTexture(crestPicture(crest, CREST * 8));
    map.colorSpace = THREE.SRGBColorSpace;
    map.magFilter = THREE.NearestFilter;
    const cloth = stuff().flags[east ? 1 : 0], flag = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.72), cloth);
    cloth.map?.dispose();
    cloth.map = map;
    flag.position.set(0, H + 0.5, 0);
    g.add(flag);
    // Down from the bar, and in at the sides.
    const parts: number[] = [], uv: number[] = [], cell = 0.26, nx = 14, ny = 9, at = (u: number, v: number): [number, number, number] => [u * W * 1.02, H * (1 - v) + Math.sin(v * PI) * 0.14 * (1 - u * u), -DEPTH * Math.sin((v * PI) / 2) ** 1.2 - 0.03];
    const quad = (p: [number, number, number][], q: [number, number][]) => { for (const i of [0, 1, 2, 0, 2, 3]) { parts.push(...p[i]); uv.push(q[i][0] / cell, q[i][1] / cell); } };
    const len = Math.hypot(H, DEPTH) * 1.1;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = (i / nx) * 2 - 1, b = ((i + 1) / nx) * 2 - 1, c = j / ny, d = (j + 1) / ny; quad([at(a, c), at(b, c), at(b, d), at(a, d)], [[a * W, c * len], [b * W, c * len], [b * W, d * len], [a * W, d * len]]); }
    for (const s of [-1, 1]) for (let j = 0; j < ny; j++) { const a = at(s, j / ny), b = at(s, (j + 1) / ny), A: [number, number, number] = [a[0], a[1], 0], B: [number, number, number] = [b[0], b[1], 0]; quad([A, a, b, B], [[0, a[1]], [a[2], a[1]], [b[2], b[1]], [0, b[1]]]); }
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(parts, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    this.rest = Float32Array.from(parts);
    this.net = new THREE.Mesh(geo, stuff().net);
    this.net.renderOrder = 2;
    g.add(this.net);
    g.position.set((east ? 1 : -1) * (pit + 0.12), 0, 0);
    g.rotation.y = east ? -PI / 2 : PI / 2;
  }
  /** The ball has gone in here, and the net gives. */
  bulge(z: number, y: number) { this.hit = { x: this.east ? z : -z, y: Math.max(0.5, y + 0.4), t: 0 }; }
  update(dt: number) {
    const h = this.hit;
    if (!h) return;
    h.t += dt;
    const p = this.net.geometry.attributes.position as THREE.BufferAttribute, a = p.array as Float32Array, k = h.t > 1.6 ? 0 : Math.exp(-h.t * 2.6) * Math.cos(h.t * 13) * 0.75;
    for (let i = 0; i < a.length; i += 3) { const x = this.rest[i], y = this.rest[i + 1], e = Math.exp(-((x - h.x) ** 2 + (y - h.y) ** 2) / 0.9) * k; a[i + 1] = y + e * 0.35; a[i + 2] = this.rest[i + 2] - e; }
    p.needsUpdate = true;
    if (!k) this.hit = null;
  }
}

/** Heavy leaves of oak and iron across the other two gates. The one nearer to the camera is low enough to look over. */
function leaves(pit: number) {
  const k = new Kit();
  for (const s of [-1, 1]) k.at({ z: s * (pit + 0.5) }, () => {
    const h = s < 0 ? 1.25 : 0.72, w = PIT_GATE * 2 + 0.2, n = 10;
    for (let i = 0; i < n; i++) k.box('wood', ['#8f7254', '#a0815f', '#846a50'][i % 3], w / n - 0.02, h + (i % 2) * 0.06, 0.13, { x: -w / 2 + (i + 0.5) * (w / n) });
    for (const y of [0.18, h - 0.26]) k.box('iron', '#7a6c5a', w, 0.11, 0.18, { y });
    for (let i = 0; i < n; i++) for (const y of [0.235, h - 0.205]) k.add('iron', new THREE.SphereGeometry(0.035, 6, 5), '#c8a860', { x: -w / 2 + (i + 0.5) * (w / n), y, z: 0.1 });
    k.box('wood', '#6e563f', w + 0.1, 0.16, 0.16, { y: h * 0.5, z: 0.14 });
  });
  const g = new THREE.Group();
  k.build(g);
  return g;
}

/** What is chalked on the sand: the line across the middle, the ring the ball starts in, and a bow before each goal. */
function chalk() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uK: { value: 0 }, uPit: { value: 15 }, uNoise: world.uNoise, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() } },
    vertexShader: 'varying vec2 vAt; void main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uK, uPit; uniform sampler2D uNoise; uniform vec3 uA, uB; varying vec2 vAt;
      float line(float d) { return smoothstep(0.105, 0.05, abs(d)); }
      void main() {
        float r = length(vAt), a = length(vAt + vec2(uPit, 0.0)), b = length(vAt - vec2(uPit, 0.0));
        if (r > uPit - 0.1) discard;
        float n = texture2D(uNoise, vAt * 0.19).r * 0.6 + texture2D(uNoise, vAt * 0.83).g * 0.5;
        float white = max(max(line(vAt.x) * step(3.0, r), line(r - 3.0)), max(max(line(a - 5.0), line(b - 5.0)), max(smoothstep(0.24, 0.16, r), line(r - uPit + 0.55) * 0.8)));
        float worn = smoothstep(0.28, 0.62, n), fill = max(step(a, 5.0) * (1.0 - a / 9.0), step(b, 5.0) * (1.0 - b / 9.0));
        vec3 c = mix(vAt.x < 0.0 ? uA : uB, vec3(0.86, 0.81, 0.70), step(0.02, white));
        gl_FragColor = vec4(c, max(white * worn * 0.62, fill * (0.10 + 0.14 * worn)) * uK);
        #include <colorspace_fragment>
      }`,
  });
}

/** Twelve dark patches on pale leather, with the seams between the pale ones let in. */
function leather() {
  const P = 0.52573, Q = 0.85065;
  return lit(new THREE.MeshStandardMaterial({ roughness: 0.62 }), 'hollowball', {
    vPars: 'varying vec3 vObj;', vBegin: 'vObj = position;',
    fPars: 'varying vec3 vObj;',
    map: `{ vec3 q = normalize(vObj); float a = 0.0, b = 0.0, d;
      ${[[P, Q, 0], [-P, Q, 0], [0, P, Q], [0, -P, Q], [Q, 0, P], [-Q, 0, P]].map((v) => `d = abs(dot(q, vec3(${v.map((n) => n.toFixed(5)).join(', ')}))); if (d > a) { b = a; a = d; } else b = max(b, d);`).join('\n')}
      float dark = smoothstep(0.934, 0.942, a), edge = 1.0 - smoothstep(0.004, 0.013, abs(a - 0.938)), seam = max(edge, (1.0 - dark) * (1.0 - smoothstep(0.010, 0.026, a - b)));
      float wear = texture2D(uNoise, q.xy * 0.6 + q.z * 0.31).r;
      diffuseColor.rgb = mix(mix(vec3(0.86, 0.80, 0.66), vec3(0.22, 0.035, 0.04), dark) * (0.74 + 0.42 * wear), vec3(0.07, 0.045, 0.035), seam * 0.85); }`,
  });
}

/** The pit while a game of hollowball is on: the goals, the chalk, the shut gates, a ring under each player and the ball itself. */
export class BallField {
  group = new THREE.Group();
  /** Where the ball is drawn, and how high. */
  at = { x: 0, z: 0, y: 0 };
  dyes: [string, string];
  private built = new THREE.Group();
  private goals: [Goal, Goal];
  private ball: THREE.Mesh;
  private rings: THREE.InstancedMesh;
  private chalk = stuff().chalk;
  private up = 0;
  private going = false;
  private from = { x: 0, z: 0, y: 0 };
  private to = { x: 0, z: 0, y: 0 };
  private t = 1;
  /** How fast it is, smoothed, for the dust it raises. */
  private pace = 0;
  private wasY = 0;
  private side = new Map<number, 0 | 1>();

  constructor(view: BallView, private pit: number, ready: boolean) {
    const [a, b] = view.a as [NonNullable<BallView['a'][1]>, NonNullable<BallView['a'][1]>];
    this.dyes = sideColors(a.crest, b.crest);
    this.goals = [new Goal(false, this.dyes[0], a.crest, pit), new Goal(true, this.dyes[1], b.crest, pit)];
    this.built.add(this.goals[0].group, this.goals[1].group, leaves(pit));
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(BALL.r, 28, 20), stuff().hide);
    this.ball.castShadow = true;
    const ring = new THREE.RingGeometry(0.56, 0.74, 36).rotateX(-PI / 2);
    this.rings = new THREE.InstancedMesh(ring, stuff().ring, BALL.most * 2);
    this.rings.frustumCulled = false;
    this.rings.renderOrder = 2;
    const u = this.chalk.uniforms, lines = new THREE.Mesh(new THREE.PlaneGeometry(pit * 2, pit * 2).rotateX(-PI / 2), this.chalk);
    u.uPit.value = pit;
    u.uA.value.set(this.dyes[0]);
    u.uB.value.set(this.dyes[1]);
    lines.position.y = 0.03;
    lines.renderOrder = 1;
    this.group.add(this.built, lines, this.rings, this.ball);
    if (ready) this.up = 1;
    this.set(view);
  }
  set(view: BallView) {
    this.side.clear();
    view.a.forEach((t, i) => t?.m.forEach((id) => this.side.set(id, i as 0 | 1)));
  }
  sideOf(id: number) { return this.side.get(id); }
  spot([x, z, y]: BallSpot, jump = false) {
    // Back to the middle, or into the net: it is simply there.
    const far = Math.hypot(x - this.to.x, z - this.to.z) > 4.5;
    this.from = jump || far ? { x, z, y } : { ...this.at };
    this.to = { x, z, y };
    this.t = 0;
    if (jump || far) this.at = { x, z, y };
  }
  net(side: 0 | 1) { this.goals[side].bulge(this.to.z, this.at.y); }
  /** Everything sinks back into the sand. */
  sink() { this.going = true; }
  get closing() { return this.going; }
  get gone() { return this.going && this.up <= 0; }

  update(dt: number, actors: Map<number, Actor>, me: number, p: Particles) {
    this.up = Math.max(0, Math.min(1, this.up + (this.going ? -dt : dt) / RISE));
    const e = 1 - (1 - this.up) ** 3;
    this.built.position.y = (e - 1) * 3.3;
    this.chalk.uniforms.uK.value = this.up;
    if (this.up > 0 && this.up < 1) for (const s of [-1, 1]) if (Math.random() < dt * 40) p.emit({ x: s * this.pit + (Math.random() - 0.5), y: 0.15, z: (Math.random() - 0.5) * 4.6, vy: 1.2, life: 0.9, size: 0.34, color: DUST });
    for (const g of this.goals) g.update(dt);

    const at = this.at, ox = at.x, oz = at.z;
    this.t = Math.min(1.35, this.t + dt / 0.1);
    at.x = this.from.x + (this.to.x - this.from.x) * this.t;
    at.z = this.from.z + (this.to.z - this.from.z) * this.t;
    at.y = Math.max(0, this.from.y + (this.to.y - this.from.y) * Math.min(1, this.t));
    const dx = at.x - ox, dz = at.z - oz, d = Math.hypot(dx, dz), b = this.ball;
    this.pace += (Math.min(24, d / Math.max(dt, 0.001)) - this.pace) * Math.min(1, dt * 9);
    b.position.set(at.x, at.y + BALL.r + 0.02, at.z);
    if (d > 0.0005 && d < 2) b.quaternion.premultiply(Q.setFromAxisAngle(V.set(dz / d, 0, -dx / d), d / BALL.r));
    b.visible = !this.going || this.up > 0.5;
    if (this.pace > 6 && at.y < 0.25 && Math.random() < dt * this.pace * 2.2) p.emit({ x: at.x, y: 0.1, z: at.z, vx: -dx * 2, vy: 0.7 + Math.random() * 0.6, vz: -dz * 2, life: 0.6, size: 0.26, color: DUST });
    if (this.pace > 11 && Math.random() < dt * 60) p.emit({ x: at.x, y: at.y + BALL.r, z: at.z, vy: 0.1, life: 0.32, size: 0.2, color: SPARK });
    if (this.wasY > 0.12 && at.y <= 0.02) p.burst(at.x, 0.08, at.z, 7, DUST, { speed: 1.8, life: 0.5, size: 0.24, up: 0.8 });
    this.wasY = at.y;

    let n = 0;
    for (const [id, s] of this.side) {
      const a = actors.get(id);
      if (!a || a.dying >= 0 || n >= BALL.most * 2) continue;
      const k = (id === me ? 1.12 + Math.sin(sharedTime.value * 4) * 0.05 : 1) * (a.mounted ? 1.45 : 1) * e;
      this.rings.setMatrixAt(n, M.makeScale(k, 1, k).setPosition(a.x, 0.055, a.z));
      this.rings.setColorAt(n++, C.set(this.dyes[s]).multiplyScalar(id === me ? 1.5 : 1.05));
    }
    this.rings.count = n;
    this.rings.instanceMatrix.needsUpdate = true;
    if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
  }
  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.rings.dispose();
    for (const f of stuff().flags) f.map?.dispose();
  }
  /** The middle of the goal that a side shoots at. */
  target(side: 0 | 1) { return { x: -ownGoal(side) * this.pit, z: 0 }; }
}
const DUST = new THREE.Color('#8a6f4c'), SPARK = new THREE.Color('#ffcf8a'), Q = new THREE.Quaternion(), V = new THREE.Vector3(), M = new THREE.Matrix4(), C = new THREE.Color();
