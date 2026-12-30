import * as THREE from 'three';
import type { Portal, ZoneId } from '../../shared/world';
import type { Kit } from './kit';
import { tube } from './sculpt';
import { world, type Fire } from './shading';

/** The light in a gate says where it leads. */
export const SPIRE_GATE = '#ff2f3f', PLAINS_GATE = '#4a92ff', RIME_GATE = '#9fe8ff', BARROW_GATE = '#b08cff', DEEP_GATE = '#35dcc0', SANDS_GATE = '#ffbe48', GROVE_GATE = '#7ee85a', GAOL_GATE = '#ff7a3a', SKY_GATE = '#f0c8ff', KEEP_GATE = '#9db4ff';
export const gateColor = (from: ZoneId, to: ZoneId) => { for (const [id, c] of [['keep', KEEP_GATE], ['sky', SKY_GATE], ['gaol', GAOL_GATE], ['grove', GROVE_GATE], ['sands', SANDS_GATE], ['deep', DEEP_GATE], ['barrow', BARROW_GATE], ['spire', SPIRE_GATE], ['rime', RIME_GATE]] as const) if (from === id || to === id) return c; return PLAINS_GATE; };

const gates = new Map<string, THREE.ShaderMaterial>();
export function gate(k: Kit, group: THREE.Group, fires: Fire[], x: number, z: number, ry: number, color: string, stone: string, set: 'flag' | 'crimson' | 'crypt' | 'sandstone' | 'marble') {
  k.at({ x, z, ry }, () => {
    k.box(set, stone, 7, 0.2, 3.2); k.box(set, stone, 6.4, 0.2, 2.5, { y: 0.2 });
    for (const s of [-1, 1]) {
      k.box(set, stone, 1.5, 0.6, 1.7, { x: s * 2.4, y: 0.4 });
      for (let i = 0; i < 5; i++) k.box(set, i % 2 ? '#d8cec2' : stone, i % 2 ? 1.16 : 1.04, 0.78, i % 2 ? 1.26 : 1.14, { x: s * 2.4, y: 1 + i * 0.78 });
      k.box(set, stone, 1.5, 0.36, 1.6, { x: s * 2.4, y: 4.9 }); k.box(set, stone, 1.1, 0.5, 1.2, { x: s * 2.55, y: 5.26 });
      k.add('iron', tube([[s * 2.6, 5.7, 0.35], [s * 2.95, 6.1, 0.2], [s * 2.7, 6.9, 0]], [0.1, 0.08, 0.02], { seg: 5 }), '#8a7a68'); k.add('iron', tube([[s * 2.6, 5.7, -0.35], [s * 2.95, 6.1, -0.2], [s * 2.7, 6.9, 0]], [0.1, 0.08, 0.02], { seg: 5 }), '#8a7a68');
      k.add('glow', new THREE.OctahedronGeometry(0.5), color, { x: s * 2.6, y: 6.4, sx: 0.4, sy: 0.9, sz: 0.4 }, { shade: 0.3 });
      for (let i = 0; i < 4; i++) k.add('glow', new THREE.OctahedronGeometry(0.5), color, { x: s * 2.4, y: 1.4 + i * 0.95, z: 0.6, sx: 0.16, sy: 0.34, sz: 0.06 }, { shade: 0.5 });
    }
    for (let i = 0; i < 9; i++) { const a = ((i + 0.5) / 9) * Math.PI, key = i === 4; k.box(set, i % 2 ? '#d8cec2' : stone, 0.92, key ? 1.0 : 0.72, key ? 1.3 : 1.05, { x: Math.cos(a) * 2.28, y: 4.72 + Math.sin(a) * 1.55, rz: a - Math.PI / 2 }); }
  });
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(4, 6).translate(0, 3, 0), veil(color));
  disc.position.set(x, 0.3, z);
  disc.rotation.y = ry;
  disc.renderOrder = 2;
  group.add(disc);
  // The gate throws its own light on the stones in front of it.
  fires.push({ x: x + Math.sin(ry) * 1.6, y: 2, z: z + Math.cos(ry) * 1.6, size: 0, power: 0.85, color });
}
/** The light that hangs in an arch, drawn for a sheet four metres by six and as good on a smaller one. */
export function veil(color: string) {
  let m = gates.get(color);
  if (!m) {
    m = new THREE.ShaderMaterial({
      uniforms: { ...world, c: { value: new THREE.Color(color) }, open: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D uNoise; uniform float uTime, open; uniform vec3 c;
        void main() { vec2 m = vec2(vUv.x * 4.0 - 2.0, vUv.y * 6.0), p = (m - vec2(0.0, 2.7)) / 2.4; float r = length(p), a = atan(p.y, p.x), t = uTime * 0.12;
          float d = 1.8 - (m.y > 4.3 ? length(vec2(m.x, (m.y - 4.3) * 1.18)) : abs(m.x));
          float l = log(r + 0.08); vec2 s = vec2(a * 0.3183 + l * 0.42, l * 0.36 + t * 1.4);
          float n = texture2D(uNoise, s).r * 0.62 + texture2D(uNoise, s * 2.3 + vec2(t, -t)).b * 0.5;
          float veil = smoothstep(0.36, 0.95, n), core = smoothstep(0.30, 0.0, r), rim = smoothstep(0.42, 0.0, d + (n - 0.5) * 0.35);
          vec3 col = c * (0.05 + veil * veil * 0.85) + mix(c, vec3(1.0), 0.4) * (pow(veil, 7.0) * 1.1 + core * core * 0.7) + c * rim * rim * 1.7;
          gl_FragColor = vec4(col * mix(0.10, 1.0, open), smoothstep(-0.04, 0.05, d) * mix(0.6, 0.94, open));
#include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    gates.set(color, m);
  }
  return m;
}
export const setGateOpen = (color: string, open: boolean) => { const m = gates.get(color); if (m) m.uniforms.open.value = open ? 1 : 0; };
/** The gate that belongs to a portal: it stands just behind it and faces the middle of the land. */
export function gateFor(k: Kit, group: THREE.Group, fires: Fire[], from: ZoneId, p: Portal, stone: string, set: 'flag' | 'crimson' | 'crypt' | 'sandstone' | 'marble') {
  const d = Math.hypot(p.x, p.z);
  gate(k, group, fires, p.x + (p.x / d) * 1.2, p.z + (p.z / d) * 1.2, Math.atan2(-p.x, -p.z), gateColor(from, p.to), stone, set);
}
