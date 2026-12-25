import * as THREE from 'three';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/**
 * Renders the world in high dynamic range, then adds bloom, a filmic curve and a colour grade.
 * Fire, runes and burning gear are simply brighter than white, and bloom makes that visible.
 */
export class Post {
  /** Turned off by the frame-rate governor before shadows are. */
  bloom = true;
  exposure = 1.18;
  readonly supported: boolean;
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad: THREE.Mesh;
  private main: THREE.WebGLRenderTarget;
  private chain: THREE.WebGLRenderTarget[] = [];
  private down: THREE.ShaderMaterial;
  private up: THREE.ShaderMaterial;
  private out: THREE.ShaderMaterial;

  constructor(private renderer: THREE.WebGLRenderer, low: boolean) {
    this.supported = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    const o = { type: THREE.HalfFloatType, depthBuffer: false } as const;
    this.main = new THREE.WebGLRenderTarget(4, 4, { ...o, depthBuffer: true, samples: low ? 0 : 4 });
    for (let i = 0; i < (low ? 4 : 5); i++) this.chain.push(new THREE.WebGLRenderTarget(4, 4, o));
    const mat = (uniforms: Record<string, THREE.IUniform>, frag: string, extra: THREE.ShaderMaterialParameters = {}) =>
      new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: `varying vec2 vUv;\n${frag}`, depthTest: false, depthWrite: false, ...extra });
    this.down = mat({ t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } }, `
      uniform sampler2D t; uniform vec2 px; uniform float first;
      vec3 tap(vec2 o) { return min(texture2D(t, vUv + o * px).rgb, vec3(24.0)); }
      vec3 soft(vec3 c) { float l = max(c.r, max(c.g, c.b)); return c / (1.0 + l * first); }
      void main() {
        vec3 a = soft(tap(vec2(-1, -1)) + tap(vec2(1, -1)) + tap(vec2(-1, 1)) + tap(vec2(1, 1))) * 0.125;
        vec3 b = soft(tap(vec2(-2, -2)) + tap(vec2(2, -2)) + tap(vec2(-2, 2)) + tap(vec2(2, 2))) * 0.03125;
        vec3 d = soft(tap(vec2(0, -2)) + tap(vec2(0, 2)) + tap(vec2(-2, 0)) + tap(vec2(2, 0))) * 0.0625;
        vec3 c = a + b + d + soft(tap(vec2(0)) * 4.0) * 0.03125;
        // Only what is brighter than lit stone spills over. Everything keeps a trace, so the knee is invisible.
        if (first > 0.0) { float l = max(c.r, max(c.g, c.b)); c *= 0.06 + smoothstep(0.25, 0.62, l) * 1.7; }
        gl_FragColor = vec4(c, 1.0);
      }`);
    this.up = mat({ t: { value: null }, px: { value: new THREE.Vector2() } }, `
      uniform sampler2D t; uniform vec2 px;
      vec3 tap(float x, float y) { return texture2D(t, vUv + vec2(x, y) * px).rgb; }
      void main() {
        vec3 c = tap(0., 0.) * 4.0 + (tap(-1., 0.) + tap(1., 0.) + tap(0., -1.) + tap(0., 1.)) * 2.0 + tap(-1., -1.) + tap(1., -1.) + tap(-1., 1.) + tap(1., 1.);
        gl_FragColor = vec4(c * 0.0625 * 0.92, 1.0);
      }`, { blending: THREE.AdditiveBlending, transparent: true });
    this.out = mat({ t: { value: null }, b: { value: null }, k: { value: 0 }, exposure: { value: 1 }, seed: { value: 0 }, aspect: { value: 1 } }, `
      uniform sampler2D t, b; uniform float k, exposure, seed, aspect;
      vec3 filmic(vec3 c) {
        const mat3 A = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
        const mat3 B = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
        c = A * c;
        c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
        return clamp(B * c, 0.0, 1.0);
      }
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec3 c = texture2D(t, vUv).rgb + texture2D(b, vUv).rgb * k;
        vec2 q = (vUv - 0.5) * vec2(mix(1.0, aspect, 0.4), 1.0);
        c *= 1.0 - smoothstep(0.32, 0.98, length(q)) * 0.34;
        c = filmic(c * exposure / 0.6);
        c = pow(c, vec3(1.0 / 2.2));
        // A little contrast first, then cold in the shadows and warm in the light.
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.42);
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(c * vec3(0.93, 1.01, 1.05) + vec3(0.002, 0.004, 0.010), c * vec3(1.045, 1.0, 0.945), smoothstep(0.08, 0.6, l));
        c = mix(vec3(l), c, 1.12);
        c += (hash(gl_FragCoord.xy + seed) - 0.5) * 0.02;
        gl_FragColor = vec4(c, 1.0);
      }`);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g, this.down);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  resize(w: number, h: number) {
    if (!this.supported) return;
    this.main.setSize(w, h);
    this.chain.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))));
    this.out.uniforms.aspect.value = w / h;
  }
  private pass(m: THREE.ShaderMaterial, src: THREE.WebGLRenderTarget, dst: THREE.WebGLRenderTarget | null) {
    m.uniforms.t.value = src.texture;
    m.uniforms.px?.value.set(1 / src.width, 1 / src.height);
    this.quad.material = m;
    this.renderer.setRenderTarget(dst);
    this.renderer.render(this.scene, this.cam);
  }
  render(scene: THREE.Scene, camera: THREE.Camera) {
    const r = this.renderer;
    if (!this.supported) return r.render(scene, camera);
    r.setRenderTarget(this.main);
    r.render(scene, camera);
    const auto = r.autoClear;
    r.autoClear = false;
    if (this.bloom) {
      let src = this.main;
      this.chain.forEach((dst, i) => { this.down.uniforms.first.value = i ? 0 : 1; this.pass(this.down, src, dst); src = dst; });
      for (let i = this.chain.length - 1; i > 0; i--) this.pass(this.up, this.chain[i], this.chain[i - 1]);
    }
    this.out.uniforms.b.value = this.chain[0].texture;
    this.out.uniforms.k.value = this.bloom ? 0.34 : 0;
    this.out.uniforms.exposure.value = this.exposure;
    this.out.uniforms.seed.value = Math.random() * 90;
    this.pass(this.out, this.main, null);
    r.autoClear = auto;
  }
}
