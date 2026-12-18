// Brinefire Corsairs' effects: camera-facing sprites drawn as one instanced quad mesh per texture and blend: spray,
// wakes, cannon smoke, muzzle flashes, sparks, splinters, fire, bubbles, clouds, rain, snow, ash and petals. Particles live in fixed typed arrays; each can land
// on its own ground height. No objects are made per frame.
import * as THREE from "three";

const VS = `
attribute vec3 iPos; attribute vec4 iCol; attribute vec3 iSz; varying vec4 vCol; varying vec2 vUv;
#include <fog_pars_vertex>
void main() {
  vUv = uv; vCol = iCol;
  vec4 mvPosition = modelViewMatrix * vec4(iPos, 1.0);
  float c = cos(iSz.y), s = sin(iSz.y);
  vec2 q = vec2(position.x, position.y * (1.0 + iSz.z));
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
  private px: Float32Array; private py: Float32Array; private pz: Float32Array; private vx: Float32Array; private vy: Float32Array; private vz: Float32Array;
  private life: Float32Array; private max: Float32Array; private s0: Float32Array; private s1: Float32Array; private rot: Float32Array; private spin: Float32Array;
  private r: Float32Array; private g: Float32Array; private b: Float32Array; private a0: Float32Array; private grav: Float32Array; private drag: Float32Array; private str: Float32Array; private gy: Float32Array;
  private head = 0;
  constructor(parent: THREE.Object3D, tex: THREE.Texture, cap: number, additive: boolean, fog = true) {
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
    parent.add(this.mesh);
    const F = () => new Float32Array(cap);
    this.px = F(); this.py = F(); this.pz = F(); this.vx = F(); this.vy = F(); this.vz = F(); this.life = F(); this.max = F(); this.s0 = F(); this.s1 = F(); this.rot = F(); this.spin = F();
    this.r = F(); this.g = F(); this.b = F(); this.a0 = F(); this.grav = F(); this.drag = F(); this.str = F(); this.gy = F();
  }
  clear() { this.life.fill(0); this.geo.instanceCount = 0; }
  /** spawn one particle; `ground` is the height it bounces on (or -1e9 for none), `stretch` makes a streak */
  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, color: number, alpha = 1, grav = 0, drag = 0, stretch = 0, ground = -1e9) {
    const i = this.head % this.cap; this.head++;
    this.px[i] = x; this.py[i] = y; this.pz[i] = z; this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz; this.life[i] = life; this.max[i] = life; this.s0[i] = s0; this.s1[i] = s1;
    this.rot[i] = stretch > 0 ? 0 : Math.random() * 6.28; this.spin[i] = stretch > 0 ? 0 : (Math.random() - 0.5) * 3;
    this.r[i] = ((color >> 16) & 255) / 255; this.g[i] = ((color >> 8) & 255) / 255; this.b[i] = (color & 255) / 255; this.a0[i] = alpha; this.grav[i] = grav; this.drag[i] = drag; this.str[i] = stretch; this.gy[i] = ground;
  }
  /** move every particle (the world's origin moved) */
  shift(dx: number, dz: number) { for (let i = 0; i < this.cap; i++) { this.px[i] -= dx; this.pz[i] -= dz; } }
  update(dt: number) {
    let w = 0;
    for (let i = 0; i < this.cap; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) continue;
      const k = 1 - this.life[i] / this.max[i];
      const dr = Math.max(0, 1 - this.drag[i] * dt);
      this.vx[i] *= dr; this.vy[i] = this.vy[i] * dr - this.grav[i] * dt; this.vz[i] *= dr;
      this.px[i] += this.vx[i] * dt; this.py[i] += this.vy[i] * dt; this.pz[i] += this.vz[i] * dt;
      if (this.py[i] < this.gy[i]) { this.py[i] = this.gy[i]; this.vy[i] *= -0.35; this.vx[i] *= 0.6; this.vz[i] *= 0.6; this.spin[i] *= 0.5; }
      this.rot[i] += this.spin[i] * dt;
      const a = this.max[i] > 1e8 ? this.a0[i] : this.a0[i] * (k < 0.12 ? k / 0.12 : 1 - (k - 0.12) / 0.88);
      this.pos[w * 3] = this.px[i]; this.pos[w * 3 + 1] = this.py[i]; this.pos[w * 3 + 2] = this.pz[i];
      this.col[w * 4] = this.r[i]; this.col[w * 4 + 1] = this.g[i]; this.col[w * 4 + 2] = this.b[i]; this.col[w * 4 + 3] = a;
      this.sz[w * 3] = this.s0[i] + (this.s1[i] - this.s0[i]) * k; this.sz[w * 3 + 1] = this.rot[i]; this.sz[w * 3 + 2] = this.str[i];
      w++;
    }
    this.geo.instanceCount = w;
    if (w > 0) {
      this.aPos.needsUpdate = true; this.aCol.needsUpdate = true; this.aSz.needsUpdate = true;
      this.aPos.clearUpdateRanges(); this.aCol.clearUpdateRanges(); this.aSz.clearUpdateRanges();
      this.aPos.addUpdateRange(0, w * 3); this.aCol.addUpdateRange(0, w * 4); this.aSz.addUpdateRange(0, w * 3);
    }
  }
  dispose() { this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.removeFromParent(); }
}
