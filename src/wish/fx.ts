// Effects: pooled sprite particles (soft puffs for dust and smoke, additive glows for splashes, sparks, magic and
// muzzle flashes, confetti), expanding ground rings for blasts and slams, and the weather of each island — petals,
// leaves, bubbles, autumn leaves, snow, embers, candy sprinkles, neon motes, feathers, crystal motes or junkyard smog —
// drifting around the camera. All buffers are made once; nothing is allocated per frame.
import * as THREE from "three";
import type { Weather } from "./islands";

const PV = `attribute float aSize; attribute vec4 aCol; attribute float aRot; varying vec4 vCol; varying float vRot;
void main() { vCol = aCol; vRot = aRot; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * (520.0 / max(1.0, -mv.z)); gl_Position = projectionMatrix * mv; }`;
const PF = `uniform sampler2D uTex; varying vec4 vCol; varying float vRot;
void main() { vec2 p = gl_PointCoord - 0.5; float c = cos(vRot), s = sin(vRot); p = vec2(c * p.x - s * p.y, s * p.x + c * p.y) + 0.5; vec4 t = texture2D(uTex, p); gl_FragColor = vec4(vCol.rgb * t.rgb, vCol.a * t.a); if (gl_FragColor.a < 0.01) discard; }`;

export class Fx {
  private pts: THREE.Points; private pos: Float32Array; private col: Float32Array; private size: Float32Array; private rot: Float32Array;
  private vel: Float32Array; private life: Float32Array; private max: Float32Array; private s0: Float32Array; private grow: Float32Array; private grav: Float32Array; private drag: Float32Array; private spin: Float32Array; private a0: Float32Array;
  private next = 0; private live = 0; private readonly cap: number;
  constructor(scene: THREE.Scene, tex: THREE.Texture, cap: number, additive: boolean) {
    this.cap = cap;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(cap * 3); this.col = new Float32Array(cap * 4); this.size = new Float32Array(cap); this.rot = new Float32Array(cap);
    this.vel = new Float32Array(cap * 3); this.life = new Float32Array(cap); this.max = new Float32Array(cap).fill(1); this.s0 = new Float32Array(cap); this.grow = new Float32Array(cap); this.grav = new Float32Array(cap); this.drag = new Float32Array(cap); this.spin = new Float32Array(cap); this.a0 = new Float32Array(cap);
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3)); g.setAttribute("aCol", new THREE.BufferAttribute(this.col, 4)); g.setAttribute("aSize", new THREE.BufferAttribute(this.size, 1)); g.setAttribute("aRot", new THREE.BufferAttribute(this.rot, 1));
    const m = new THREE.ShaderMaterial({ uniforms: { uTex: { value: tex } }, vertexShader: PV, fragmentShader: PF, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.pts = new THREE.Points(g, m); this.pts.frustumCulled = false; this.pts.renderOrder = additive ? 6 : 5; scene.add(this.pts);
  }
  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, c: THREE.Color, o: { grav?: number; drag?: number; grow?: number; alpha?: number; spin?: number } = {}) {
    const i = this.next; this.next = (this.next + 1) % this.cap;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 4] = c.r; this.col[i * 4 + 1] = c.g; this.col[i * 4 + 2] = c.b; this.a0[i] = o.alpha ?? 1; this.col[i * 4 + 3] = this.a0[i];
    this.life[i] = life; this.max[i] = life; this.s0[i] = size; this.size[i] = size; this.grow[i] = o.grow ?? 0; this.grav[i] = o.grav ?? 0; this.drag[i] = o.drag ?? 0; this.spin[i] = o.spin ?? 0; this.rot[i] = Math.random() * 6.28;
    this.live = Math.min(this.cap, this.live + 1);
  }
  /** a round burst of n particles */
  burst(x: number, y: number, z: number, n: number, speed: number, life: number, size: number, c: THREE.Color, o: { grav?: number; drag?: number; grow?: number; up?: number; alpha?: number; spin?: number } = {}) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.283, e = Math.random() * 2 - 1, r = Math.sqrt(1 - e * e), sp = speed * (0.4 + Math.random() * 0.6);
      this.spawn(x, y, z, Math.cos(a) * r * sp, (e * 0.6 + (o.up ?? 0.4)) * sp, Math.sin(a) * r * sp, life * (0.6 + Math.random() * 0.5), size * (0.7 + Math.random() * 0.6), c, o);
    }
  }
  update(dt: number) {
    if (this.live === 0) return;
    let any = 0;
    for (let i = 0; i < this.cap; i++) {
      if (this.life[i] <= 0) { if (this.size[i] !== 0) { this.size[i] = 0; this.col[i * 4 + 3] = 0; } continue; }
      any++;
      this.life[i] -= dt; const t = 1 - Math.max(0, this.life[i]) / this.max[i], dr = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i * 3] *= dr; this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * dr - this.grav[i] * dt; this.vel[i * 3 + 2] *= dr;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.size[i] = this.s0[i] * (1 + this.grow[i] * t); this.col[i * 4 + 3] = this.a0[i] * (t < 0.12 ? t / 0.12 : 1 - (t - 0.12) / 0.88); this.rot[i] += this.spin[i] * dt;
      if (this.life[i] <= 0) { this.size[i] = 0; this.col[i * 4 + 3] = 0; }
    }
    this.live = any;
    const g = this.pts.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.aCol.needsUpdate = true; g.attributes.aSize.needsUpdate = true; g.attributes.aRot.needsUpdate = true;
  }
  clear() { this.life.fill(0); this.size.fill(0); this.live = 1; this.update(0); }
  dispose(scene: THREE.Scene) { scene.remove(this.pts); this.pts.geometry.dispose(); (this.pts.material as THREE.Material).dispose(); }
}

/** expanding rings on the ground: blast shockwaves, boss slams, colour waves */
export class Rings {
  private mesh: THREE.InstancedMesh; private list: { on: boolean; x: number; y: number; z: number; r0: number; r1: number; t: number; max: number; c: THREE.Color }[] = [];
  private m = new THREE.Matrix4(); private v = new THREE.Vector3(); private s = new THREE.Vector3(); private q = new THREE.Quaternion(); private cc = new THREE.Color();
  constructor(scene: THREE.Scene, tex: THREE.Texture, cap = 40) {
    const g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2);
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), cap);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.count = cap;
    for (let i = 0; i < cap; i++) { this.list.push({ on: false, x: 0, y: 0, z: 0, r0: 0, r1: 1, t: 0, max: 1, c: new THREE.Color() }); this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); this.mesh.setColorAt(i, new THREE.Color(1, 1, 1)); }
    scene.add(this.mesh);
  }
  add(x: number, y: number, z: number, r0: number, r1: number, dur: number, c: THREE.Color) {
    const r = this.list.find((l) => !l.on) ?? this.list[0];
    r.on = true; r.x = x; r.y = y; r.z = z; r.r0 = r0; r.r1 = r1; r.t = 0; r.max = dur; r.c.copy(c);
  }
  update(dt: number) {
    for (let i = 0; i < this.list.length; i++) {
      const r = this.list[i]; if (!r.on) continue;
      r.t += dt; const t = r.t / r.max;
      if (t >= 1) { r.on = false; this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); continue; }
      const rr = r.r0 + (r.r1 - r.r0) * (1 - (1 - t) * (1 - t));
      this.m.compose(this.v.set(r.x, r.y, r.z), this.q, this.s.set(rr, 1, rr)); this.mesh.setMatrixAt(i, this.m);
      this.mesh.setColorAt(i, this.cc.copy(r.c).multiplyScalar(1 - t));
    }
    this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  clear() { for (let i = 0; i < this.list.length; i++) { this.list[i].on = false; this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); } this.mesh.instanceMatrix.needsUpdate = true; }
  dispose(scene: THREE.Scene) { scene.remove(this.mesh); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}

/** the island's weather: particles that drift around the camera's focus and wrap around a box */
export class WeatherFx {
  private pts: THREE.Points; private pos: Float32Array; private col: Float32Array; private size: Float32Array; private rot: Float32Array; private vel: Float32Array; private n: number; kind: Weather = "none";
  private mat: THREE.ShaderMaterial; private tex: Record<string, THREE.Texture>;
  constructor(scene: THREE.Scene, tex: Record<string, THREE.Texture>, n: number) {
    this.n = n; this.tex = tex;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4); this.size = new Float32Array(n); this.rot = new Float32Array(n); this.vel = new Float32Array(n * 3);
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3)); g.setAttribute("aCol", new THREE.BufferAttribute(this.col, 4)); g.setAttribute("aSize", new THREE.BufferAttribute(this.size, 1)); g.setAttribute("aRot", new THREE.BufferAttribute(this.rot, 1));
    this.mat = new THREE.ShaderMaterial({ uniforms: { uTex: { value: tex.petal } }, vertexShader: PV, fragmentShader: PF, transparent: true, depthWrite: false });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = 7; scene.add(this.pts);
  }
  set(kind: Weather, cx: number, cz: number) {
    this.kind = kind; this.pts.visible = kind !== "none";
    const add = kind === "embers" || kind === "neon" || kind === "motes" || kind === "bubbles";
    this.mat.blending = add ? THREE.AdditiveBlending : THREE.NormalBlending; this.mat.needsUpdate = true;
    this.mat.uniforms.uTex.value = kind === "snow" || kind === "embers" || kind === "neon" || kind === "motes" || kind === "smog" ? this.tex.glow : kind === "bubbles" ? this.tex.ring : this.tex.petal;
    const pal: Record<Weather, string[]> = {
      none: ["#ffffff"], petals: ["#FFC2D6", "#FFE0EA", "#FF9AC0"], leaves: ["#6AC84A", "#9AE05A", "#4AA83E"], bubbles: ["#BFF6FF", "#E0FFFF"], autumn: ["#FF9A3A", "#E8602A", "#FFC23A"],
      snow: ["#FFFFFF", "#E8F4FF"], embers: ["#FF8A3A", "#FFC23A", "#FF5A2A"], sprinkles: ["#FF6AB0", "#6AD8FF", "#FFE03A", "#A87AFF", "#7AFF9A"], neon: ["#FF3AC8", "#3AF2FF", "#FFE03A"],
      feathers: ["#FFFFFF", "#FFF0F8", "#E8F0FF"], motes: ["#9AF2FF", "#E0B0FF", "#FFFFFF"], smog: ["#8A7A9A", "#7A6A6A"],
    };
    const cols = pal[kind].map((c) => new THREE.Color(c));
    for (let i = 0; i < this.n; i++) {
      this.pos[i * 3] = cx + (Math.random() - 0.5) * 90; this.pos[i * 3 + 1] = Math.random() * 30; this.pos[i * 3 + 2] = cz + (Math.random() - 0.5) * 90;
      const c = cols[i % cols.length]; this.col[i * 4] = c.r; this.col[i * 4 + 1] = c.g; this.col[i * 4 + 2] = c.b;
      this.col[i * 4 + 3] = kind === "smog" ? 0.18 : kind === "bubbles" ? 0.55 : kind === "motes" || kind === "neon" ? 0.85 : 0.9;
      this.size[i] = kind === "smog" ? 9 + Math.random() * 8 : kind === "snow" ? 0.35 + Math.random() * 0.3 : kind === "embers" || kind === "neon" || kind === "motes" ? 0.22 + Math.random() * 0.2 : kind === "bubbles" ? 0.3 + Math.random() * 0.35 : 0.3 + Math.random() * 0.25;
      const fall = kind === "embers" || kind === "bubbles" || kind === "motes" ? -1 : 1;
      this.vel[i * 3] = (Math.random() - 0.3) * 1.4; this.vel[i * 3 + 1] = -fall * (kind === "snow" ? 1.4 : kind === "smog" ? 0 : 0.9) * (0.6 + Math.random() * 0.8); this.vel[i * 3 + 2] = (Math.random() - 0.5) * 1.0;
    }
    this.pts.geometry.attributes.aCol.needsUpdate = true; this.pts.geometry.attributes.aSize.needsUpdate = true;
  }
  update(dt: number, t: number, cx: number, cz: number) {
    if (this.kind === "none") return;
    for (let i = 0; i < this.n; i++) {
      let x = this.pos[i * 3] + (this.vel[i * 3] + Math.sin(t * 0.9 + i) * 0.6) * dt, y = this.pos[i * 3 + 1] + this.vel[i * 3 + 1] * dt, z = this.pos[i * 3 + 2] + this.vel[i * 3 + 2] * dt;
      if (y < 0) y += 30; if (y > 30) y -= 30;
      if (x < cx - 45) x += 90; if (x > cx + 45) x -= 90; if (z < cz - 45) z += 90; if (z > cz + 45) z -= 90;
      this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; this.rot[i] += dt * (1 + (i % 3));
    }
    this.pts.geometry.attributes.position.needsUpdate = true; this.pts.geometry.attributes.aRot.needsUpdate = true;
  }
  dispose(scene: THREE.Scene) { scene.remove(this.pts); this.pts.geometry.dispose(); this.mat.dispose(); }
}
