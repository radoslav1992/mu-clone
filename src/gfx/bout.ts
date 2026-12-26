import * as THREE from 'three';
import type { DuelView } from '../../shared/protocol';
import { DUEL } from '../../shared/rivalry';
import { sharedTime } from './shading';

const TINT: Record<DuelView['p'], string> = { ready: '#ffcf6a', on: '#ff6a3a', rest: '#c8a07a', over: '#8fd6c8' };

/** The ring of a duel: a low curtain of light with sparks climbing it, and a line burnt into the ground. */
export class Bout {
  group = new THREE.Group();
  private tint = new THREE.Color(TINT.ready);
  private want = new THREE.Color(TINT.ready);
  private u = { uTint: { value: this.tint }, uTime: sharedTime, uK: { value: 0 } };
  constructor(public view: DuelView) {
    const mat = (vary: string, body: string) => new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vAt; void main() { vAt = ${vary}; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform vec3 uTint; uniform float uTime, uK; varying vec2 vAt;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        void main() { ${body} }`,
    });
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(DUEL.ring, DUEL.ring, 1.5, 96, 1, true).translate(0, 0.75, 0), mat('uv', `
      float up = vAt.y, turn = vAt.x * 240.;
      vec2 cell = vec2(floor(turn), floor(up * 7. - uTime * 1.6 - hash(vec2(floor(turn), 3.)) * 9.));
      float spark = step(.93, hash(cell)) * smoothstep(.5, .1, abs(fract(turn) - .5));
      float glow = pow(1. - up, 2.6) * (.5 + .12 * sin(vAt.x * 75.4 + uTime * 2.));
      float a = (glow + spark * (1. - up) * .9) * uK;
      gl_FragColor = vec4(uTint * a, a);`));
    const line = new THREE.Mesh(new THREE.RingGeometry(DUEL.ring - 0.34, DUEL.ring + 0.1, 128, 1).rotateX(-Math.PI / 2), mat('position.xz', `
      float r = length(vAt), d = abs(r - ${DUEL.ring.toFixed(1)}), turn = atan(vAt.y, vAt.x) / 6.28318 * 72.;
      float notch = step(.18, fract(turn)) * smoothstep(.3, .22, abs(r - ${(DUEL.ring - 0.12).toFixed(2)}));
      float a = (smoothstep(.09, .0, d) + notch * .42) * uK;
      gl_FragColor = vec4(uTint * a, a);`));
    line.position.y = 0.045;
    wall.renderOrder = line.renderOrder = 3;
    this.group.add(wall, line);
    this.group.position.set(view.x, 0, view.z);
  }
  set(view: DuelView) { this.view = view; this.want.set(TINT[view.p]); }
  update(dt: number) {
    this.tint.lerp(this.want, Math.min(1, dt * 4));
    const k = this.u.uK;
    k.value += ((this.view.p === 'over' ? 0.45 : 1) - k.value) * Math.min(1, dt * 3);
  }
  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
  }
}
