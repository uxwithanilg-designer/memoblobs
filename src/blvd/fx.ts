// Boulevard Blitz's effects: camera-facing sprites drawn as one instanced quad mesh per texture and blend — smoke,
// dust, fire, sparks, glows, muzzle flashes, tracers (stretched along their flight), shock rings — plus the static
// light glows of a city at night (street lamps, signals, signs). No objects are made per frame: particles live in
// fixed typed arrays and only the ones alive are uploaded.
import * as THREE from "three";

const VS = `
attribute vec3 iPos; attribute vec4 iCol; attribute vec3 iSz; varying vec4 vCol; varying vec2 vUv;
#include <fog_pars_vertex>
void main() {
  vUv = uv; vCol = iCol;
  vec4 mvPosition = modelViewMatrix * vec4(iPos, 1.0);
  // iSz: size, rotation, stretch (a tracer stretches along its flight on screen)
  float c = cos(iSz.y), s = sin(iSz.y);
  vec2 q = vec2(position.x * (1.0 + iSz.z), position.y);
  mvPosition.xy += vec2(c * q.x - s * q.y, s * q.x + c * q.y) * iSz.x;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FS = `
uniform sampler2D map; varying vec4 vCol; varying vec2 vUv;
#include <fog_pars_fragment>
void main() {
  vec4 t = texture2D(map, vUv);
  gl_FragColor = vec4(vCol.rgb * t.rgb, t.a * vCol.a);
  #include <fog_fragment>
}`;

export class Sprites {
  readonly mesh: THREE.Mesh; readonly cap: number;
  private geo: THREE.InstancedBufferGeometry; private pos: Float32Array; private col: Float32Array; private sz: Float32Array;
  private aPos: THREE.InstancedBufferAttribute; private aCol: THREE.InstancedBufferAttribute; private aSz: THREE.InstancedBufferAttribute;
  // particle state
  private px: Float32Array; private py: Float32Array; private pz: Float32Array; private vx: Float32Array; private vy: Float32Array; private vz: Float32Array;
  private life: Float32Array; private max: Float32Array; private s0: Float32Array; private s1: Float32Array; private rot: Float32Array; private spin: Float32Array;
  private r: Float32Array; private g: Float32Array; private b: Float32Array; private a0: Float32Array; private grav: Float32Array; private drag: Float32Array; private str: Float32Array;
  private n = 0; private head = 0; private staticN = 0;
  constructor(scene: THREE.Scene, tex: THREE.Texture, cap: number, additive: boolean, fog = true) {
    this.cap = cap;
    const g = new THREE.InstancedBufferGeometry();
    const base = new THREE.PlaneGeometry(1, 1);
    g.index = base.index; g.setAttribute("position", base.attributes.position); g.setAttribute("uv", base.attributes.uv);
    this.pos = new Float32Array(cap * 3); this.col = new Float32Array(cap * 4); this.sz = new Float32Array(cap * 3);
    this.aPos = new THREE.InstancedBufferAttribute(this.pos, 3); this.aCol = new THREE.InstancedBufferAttribute(this.col, 4); this.aSz = new THREE.InstancedBufferAttribute(this.sz, 3);
    for (const a of [this.aPos, this.aCol, this.aSz]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("iPos", this.aPos); g.setAttribute("iCol", this.aCol); g.setAttribute("iSz", this.aSz);
    g.instanceCount = 0; this.geo = g;
    const m = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: tex } }]), vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, fog });
    m.uniforms.map.value = tex;
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 6 : 5;
    scene.add(this.mesh);
    const F = () => new Float32Array(cap);
    this.px = F(); this.py = F(); this.pz = F(); this.vx = F(); this.vy = F(); this.vz = F(); this.life = F(); this.max = F(); this.s0 = F(); this.s1 = F(); this.rot = F(); this.spin = F();
    this.r = F(); this.g = F(); this.b = F(); this.a0 = F(); this.grav = F(); this.drag = F(); this.str = F();
  }
  /** fixed sprites at the start of the buffer (night glows); they stay until cleared */
  setStatic(list: { x: number; y: number; z: number; s: number; c: THREE.Color; a: number }[]) {
    this.staticN = Math.min(list.length, Math.floor(this.cap / 2));
    for (let i = 0; i < this.staticN; i++) { const o = list[i]; this.pos.set([o.x, o.y, o.z], i * 3); this.col.set([o.c.r, o.c.g, o.c.b, o.a], i * 4); this.sz.set([o.s, 0, 0], i * 3); }
    this.n = 0; this.head = 0; this.flush();
  }
  /** fade the static glows (night strength) */
  staticAlpha(k: number, base: number[] | null = null) { for (let i = 0; i < this.staticN; i++) this.col[i * 4 + 3] = (base ? base[i] : 1) * k; this.aCol.needsUpdate = true; }
  clear() { this.n = 0; for (let i = 0; i < this.cap; i++) this.life[i] = 0; this.flush(); }
  clearAll() { this.staticN = 0; this.clear(); }
  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, color: number, alpha = 1, grav = 0, drag = 0, stretch = 0) {
    const dyn = this.cap - this.staticN; if (dyn <= 0) return;
    const i = this.staticN + (this.head % dyn); this.head++;
    if (this.life[i] <= 0) this.n++;
    this.px[i] = x; this.py[i] = y; this.pz[i] = z; this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz; this.life[i] = life; this.max[i] = life; this.s0[i] = s0; this.s1[i] = s1;
    this.rot[i] = Math.random() * 6.28; this.spin[i] = (Math.random() - 0.5) * 2; this.r[i] = ((color >> 16) & 255) / 255; this.g[i] = ((color >> 8) & 255) / 255; this.b[i] = (color & 255) / 255; this.a0[i] = alpha; this.grav[i] = grav; this.drag[i] = drag; this.str[i] = stretch;
  }
  update(dt: number) {
    let w = this.staticN;
    for (let i = this.staticN; i < this.cap; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.n--; continue; }
      const k = 1 - this.life[i] / this.max[i];
      const dr = Math.max(0, 1 - this.drag[i] * dt);
      this.vx[i] *= dr; this.vy[i] = this.vy[i] * dr - this.grav[i] * dt; this.vz[i] *= dr;
      this.px[i] += this.vx[i] * dt; this.py[i] += this.vy[i] * dt; this.pz[i] += this.vz[i] * dt;
      if (this.py[i] < 0.05 && this.grav[i] > 0) { this.py[i] = 0.05; this.vy[i] *= -0.3; this.vx[i] *= 0.6; this.vz[i] *= 0.6; }
      this.rot[i] += this.spin[i] * dt;
      const a = this.a0[i] * (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85);
      this.pos[w * 3] = this.px[i]; this.pos[w * 3 + 1] = this.py[i]; this.pos[w * 3 + 2] = this.pz[i];
      this.col[w * 4] = this.r[i]; this.col[w * 4 + 1] = this.g[i]; this.col[w * 4 + 2] = this.b[i]; this.col[w * 4 + 3] = a;
      this.sz[w * 3] = this.s0[i] + (this.s1[i] - this.s0[i]) * k; this.sz[w * 3 + 1] = this.str[i] > 0 ? this.rot[i] * 0 : this.rot[i]; this.sz[w * 3 + 2] = this.str[i];
      w++;
    }
    this.geo.instanceCount = w;
    this.flush(w);
  }
  /** set a tracer's on-screen angle (called by the game for stretched sprites right after spawning) */
  get alive() { return this.n; }
  private flush(w = this.staticN) {
    this.geo.instanceCount = w;
    this.aPos.needsUpdate = true; this.aCol.needsUpdate = true; this.aSz.needsUpdate = true;
    this.aPos.addUpdateRange(0, w * 3); this.aCol.addUpdateRange(0, w * 4); this.aSz.addUpdateRange(0, w * 3);
  }
  dispose() { this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.removeFromParent(); }
}
