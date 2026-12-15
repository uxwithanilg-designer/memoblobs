// Featherbolt Wars effects, all pooled (buffers made once, nothing allocated per frame):
//  - sprite particles: soft puffs (dust, smoke, poofs), additive glows (sparks, fire, magic, splashes), feathers,
//    confetti and leaves, each with its own speed, gravity, drag, growth and spin;
//  - shock rings that face the camera (blasts, slams, power-ups) and flat rings on the ground;
//  - debris: real 3D chips that fly out of a broken block in its own material colour — wood splinters, glass and ice
//    shards, stone chunks, metal plates, gold flakes — bounce on the ground and fade;
//  - lightning: jagged bolts between points (chain lightning, the storm sling, thunder eggs);
//  - the land's weather drifting around the camera: pollen, desert dust, fireflies, snow, sea spray, embers, falling
//    leaves, swamp mist, cherry petals, crystal sparkles, wind streaks and ash.
import * as THREE from "three";
import type { Weather } from "./data";

const PV = `attribute float aSize; attribute vec4 aCol; attribute float aRot; varying vec4 vCol; varying float vRot;
void main() { vCol = aCol; vRot = aRot; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * (520.0 / max(1.0, -mv.z)); gl_Position = projectionMatrix * mv; }`;
const PF = `uniform sampler2D uTex; varying vec4 vCol; varying float vRot;
void main() { vec2 p = gl_PointCoord - 0.5; float c = cos(vRot), s = sin(vRot); p = vec2(c * p.x - s * p.y, s * p.x + c * p.y) + 0.5; vec4 t = texture2D(uTex, p); gl_FragColor = vec4(vCol.rgb * t.rgb, vCol.a * t.a); if (gl_FragColor.a < 0.01) discard; }`;

export interface FxOpt { grav?: number; drag?: number; grow?: number; up?: number; alpha?: number; spin?: number }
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
  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, c: THREE.Color, o: FxOpt = {}) {
    const i = this.next; this.next = (this.next + 1) % this.cap;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 4] = c.r; this.col[i * 4 + 1] = c.g; this.col[i * 4 + 2] = c.b; this.a0[i] = o.alpha ?? 1; this.col[i * 4 + 3] = this.a0[i];
    this.life[i] = life; this.max[i] = life; this.s0[i] = size; this.size[i] = size; this.grow[i] = o.grow ?? 0; this.grav[i] = o.grav ?? 0; this.drag[i] = o.drag ?? 0; this.spin[i] = o.spin ?? 0; this.rot[i] = Math.random() * 6.28;
    this.live = Math.min(this.cap, this.live + 1);
  }
  /** a round burst of n particles */
  burst(x: number, y: number, z: number, n: number, speed: number, life: number, size: number, c: THREE.Color, o: FxOpt = {}) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.283, e = Math.random() * 2 - 1, r = Math.sqrt(1 - e * e), sp = speed * (0.4 + Math.random() * 0.6);
      this.spawn(x, y, z, Math.cos(a) * r * sp, (e * 0.6 + (o.up ?? 0.4)) * sp, Math.sin(a) * r * sp * 0.6, life * (0.6 + Math.random() * 0.5), size * (0.7 + Math.random() * 0.6), c, o);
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
      this.size[i] = this.s0[i] * (1 + this.grow[i] * t); this.col[i * 4 + 3] = this.a0[i] * (t < 0.1 ? t / 0.1 : 1 - (t - 0.1) / 0.9); this.rot[i] += this.spin[i] * dt;
      if (this.life[i] <= 0) { this.size[i] = 0; this.col[i * 4 + 3] = 0; }
    }
    this.live = any;
    const g = this.pts.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.aCol.needsUpdate = true; g.attributes.aSize.needsUpdate = true; g.attributes.aRot.needsUpdate = true;
  }
  clear() { this.life.fill(0); this.size.fill(0); this.live = 1; this.update(0); }
  dispose(scene: THREE.Scene) { scene.remove(this.pts); this.pts.geometry.dispose(); (this.pts.material as THREE.Material).dispose(); }
}

/** rings: expanding shockwaves that face the camera (or lie flat on the ground) */
export class Rings {
  private mesh: THREE.InstancedMesh; private list: { on: boolean; x: number; y: number; z: number; r0: number; r1: number; t: number; max: number; c: THREE.Color; flat: boolean }[] = [];
  private m = new THREE.Matrix4(); private v = new THREE.Vector3(); private s = new THREE.Vector3(); private q = new THREE.Quaternion(); private flatQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)); private cc = new THREE.Color();
  constructor(scene: THREE.Scene, tex: THREE.Texture, cap = 40) {
    const g = new THREE.PlaneGeometry(2, 2);
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }), cap);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.count = cap;
    for (let i = 0; i < cap; i++) { this.list.push({ on: false, x: 0, y: 0, z: 0, r0: 0, r1: 1, t: 0, max: 1, c: new THREE.Color(), flat: false }); this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); this.mesh.setColorAt(i, new THREE.Color(1, 1, 1)); }
    scene.add(this.mesh);
  }
  add(x: number, y: number, z: number, r0: number, r1: number, dur: number, c: THREE.Color, flat = false) {
    let r = this.list[0]; for (const l of this.list) if (!l.on) { r = l; break; }
    r.on = true; r.x = x; r.y = y; r.z = z; r.r0 = r0; r.r1 = r1; r.t = 0; r.max = dur; r.c.copy(c); r.flat = flat;
  }
  update(dt: number, cam: THREE.Camera) {
    for (let i = 0; i < this.list.length; i++) {
      const r = this.list[i]; if (!r.on) continue;
      r.t += dt; const t = r.t / r.max;
      if (t >= 1) { r.on = false; this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); continue; }
      const rr = r.r0 + (r.r1 - r.r0) * (1 - (1 - t) * (1 - t));
      this.m.compose(this.v.set(r.x, r.y, r.z), r.flat ? this.flatQ : this.q.copy(cam.quaternion), this.s.set(rr, rr, rr)); this.mesh.setMatrixAt(i, this.m);
      this.mesh.setColorAt(i, this.cc.copy(r.c).multiplyScalar(1 - t));
    }
    this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  clear() { for (let i = 0; i < this.list.length; i++) { this.list[i].on = false; this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); } this.mesh.instanceMatrix.needsUpdate = true; }
  dispose(scene: THREE.Scene) { scene.remove(this.mesh); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}

/** debris: 3D chips (splinters, shards, chunks) that tumble, bounce and fade */
export class Debris {
  private meshes: THREE.InstancedMesh[] = [];
  private items: { on: boolean; k: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; rz: number; wx: number; wy: number; wz: number; s: number; sx: number; sy: number; sz: number; life: number; floor: number }[][] = [];
  private m = new THREE.Matrix4(); private v = new THREE.Vector3(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private s = new THREE.Vector3(); private tc = new THREE.Color(); private cap: number;
  /** shapes: 0 splinter (wood), 1 shard (glass, ice), 2 chunk (stone, gold), 3 plate (metal) */
  constructor(scene: THREE.Scene, cap: number, lite: boolean) {
    this.cap = cap;
    const geos = [new THREE.BoxGeometry(1, 0.22, 0.3), new THREE.TetrahedronGeometry(0.7), new THREE.DodecahedronGeometry(0.55), new THREE.BoxGeometry(0.9, 0.1, 0.7)];
    const mat = lite ? new THREE.MeshLambertMaterial() : new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.15 });
    for (let k = 0; k < 4; k++) {
      const im = new THREE.InstancedMesh(geos[k], mat, cap); im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.castShadow = false; im.count = cap;
      for (let i = 0; i < cap; i++) { im.setMatrixAt(i, this.m.makeScale(0, 0, 0)); im.setColorAt(i, new THREE.Color(1, 1, 1)); }
      scene.add(im); this.meshes.push(im);
      const list = []; for (let i = 0; i < cap; i++) list.push({ on: false, k, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0, s: 1, sx: 1, sy: 1, sz: 1, life: 0, floor: 0 });
      this.items.push(list);
    }
  }
  private nextI = [0, 0, 0, 0];
  /** n chips of shape k from a block at (x, y) of half size hw × hh × depth, flung with speed */
  burst(k: number, x: number, y: number, hw: number, hh: number, depth: number, n: number, speed: number, c: THREE.Color, floor = 0, dirx = 0, diry = 0) {
    const list = this.items[k], im = this.meshes[k];
    for (let j = 0; j < n; j++) {
      const i = this.nextI[k]; this.nextI[k] = (i + 1) % this.cap; const d = list[i];
      d.on = true; d.x = x + (Math.random() - 0.5) * hw * 2; d.y = y + (Math.random() - 0.5) * hh * 2; d.z = (Math.random() - 0.5) * depth;
      const a = Math.random() * 6.283, sp = speed * (0.35 + Math.random() * 0.75);
      d.vx = Math.cos(a) * sp + dirx; d.vy = Math.abs(Math.sin(a)) * sp * 0.9 + 2 + diry; d.vz = (Math.random() - 0.5) * sp * 0.9;
      d.rx = Math.random() * 6; d.ry = Math.random() * 6; d.rz = Math.random() * 6; d.wx = (Math.random() - 0.5) * 16; d.wy = (Math.random() - 0.5) * 16; d.wz = (Math.random() - 0.5) * 16;
      const s = (0.12 + Math.random() * 0.2) * Math.min(1.6, 0.6 + Math.max(hw, hh) * 0.5); d.s = s; d.sx = k === 0 ? s * (1.5 + Math.random()) : s; d.sy = s; d.sz = s;
      d.life = 1.6 + Math.random() * 1.2; d.floor = floor;
      const kk = 0.8 + Math.random() * 0.35; im.setColorAt(i, this.tc.setRGB(c.r * kk, c.g * kk, c.b * kk));
    }
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }
  update(dt: number) {
    for (let k = 0; k < 4; k++) {
      const list = this.items[k], im = this.meshes[k]; let any = false;
      for (let i = 0; i < this.cap; i++) {
        const d = list[i]; if (!d.on) continue; any = true;
        d.life -= dt; if (d.life <= 0) { d.on = false; im.setMatrixAt(i, this.m.makeScale(0, 0, 0)); continue; }
        d.vy -= 18 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        if (d.y < d.floor + d.s * 0.3) { d.y = d.floor + d.s * 0.3; d.vy = Math.abs(d.vy) * 0.3; d.vx *= 0.6; d.vz *= 0.6; d.wx *= 0.5; d.wy *= 0.5; d.wz *= 0.5; }
        d.rx += d.wx * dt; d.ry += d.wy * dt; d.rz += d.wz * dt;
        const f = Math.min(1, d.life / 0.5);
        this.m.compose(this.v.set(d.x, d.y, d.z), this.q.setFromEuler(this.e.set(d.rx, d.ry, d.rz)), this.s.set(d.sx * f, d.sy * f, d.sz * f)); im.setMatrixAt(i, this.m);
      }
      if (any) im.instanceMatrix.needsUpdate = true;
    }
  }
  clear() { for (let k = 0; k < 4; k++) { for (let i = 0; i < this.cap; i++) { this.items[k][i].on = false; this.meshes[k].setMatrixAt(i, this.m.makeScale(0, 0, 0)); } this.meshes[k].instanceMatrix.needsUpdate = true; } }
  dispose(scene: THREE.Scene) { for (const im of this.meshes) { scene.remove(im); im.geometry.dispose(); im.dispose(); } (this.meshes[0].material as THREE.Material).dispose(); }
}

/** jagged lightning bolts between two points, flickering out */
export class Bolts {
  private lines: THREE.LineSegments; private pos: Float32Array; private col: Float32Array; private bolts: { on: boolean; t: number; max: number; c: THREE.Color }[] = [];
  private readonly per = 10; private readonly cap: number;
  constructor(scene: THREE.Scene, cap = 24) {
    this.cap = cap; const n = cap * this.per * 2;
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.lines.frustumCulled = false; this.lines.renderOrder = 8; scene.add(this.lines);
    for (let i = 0; i < cap; i++) this.bolts.push({ on: false, t: 0, max: 0.3, c: new THREE.Color() });
  }
  add(x0: number, y0: number, x1: number, y1: number, c: THREE.Color, dur = 0.35) {
    let b = 0; for (let i = 0; i < this.cap; i++) if (!this.bolts[i].on) { b = i; break; }
    const B = this.bolts[b]; B.on = true; B.t = 0; B.max = dur; B.c.copy(c);
    let px = x0, py = y0, pz = 0;
    const len = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / (len || 1), ny = (x1 - x0) / (len || 1);
    for (let s = 0; s < this.per; s++) {
      const t = (s + 1) / this.per, j = s === this.per - 1 ? 0 : (Math.random() - 0.5) * len * 0.22;
      const qx = x0 + (x1 - x0) * t + nx * j, qy = y0 + (y1 - y0) * t + ny * j, qz = s === this.per - 1 ? 0 : (Math.random() - 0.5) * 0.6;
      const o = (b * this.per + s) * 6;
      this.pos[o] = px; this.pos[o + 1] = py; this.pos[o + 2] = pz; this.pos[o + 3] = qx; this.pos[o + 4] = qy; this.pos[o + 5] = qz;
      for (let k = 0; k < 2; k++) { this.col[o + k * 3] = c.r; this.col[o + k * 3 + 1] = c.g; this.col[o + k * 3 + 2] = c.b; }
      px = qx; py = qy; pz = qz;
    }
    this.lines.geometry.attributes.position.needsUpdate = true;
  }
  update(dt: number) {
    let any = false;
    for (let b = 0; b < this.cap; b++) {
      const B = this.bolts[b]; if (!B.on) continue; any = true;
      B.t += dt; let k = 0;
      if (B.t >= B.max) B.on = false; else k = (1 - B.t / B.max) * (0.55 + Math.random() * 0.45);
      for (let s = 0; s < this.per * 2; s++) { const o = (b * this.per * 2 + s) * 3; this.col[o] = B.c.r * k; this.col[o + 1] = B.c.g * k; this.col[o + 2] = B.c.b * k; }
    }
    if (any) this.lines.geometry.attributes.color.needsUpdate = true;
  }
  dispose(scene: THREE.Scene) { scene.remove(this.lines); this.lines.geometry.dispose(); (this.lines.material as THREE.Material).dispose(); }
}

/** the land's weather: particles that drift around the camera's focus inside a box */
export class WeatherFx {
  private pts: THREE.Points; private pos: Float32Array; private col: Float32Array; private size: Float32Array; private rot: Float32Array; private vel: Float32Array; private n: number; kind: Weather = "none";
  private mat: THREE.ShaderMaterial; private tex: Record<string, THREE.Texture>;
  constructor(scene: THREE.Scene, tex: Record<string, THREE.Texture>, n: number) {
    this.n = n; this.tex = tex;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4); this.size = new Float32Array(n); this.rot = new Float32Array(n); this.vel = new Float32Array(n * 3);
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3)); g.setAttribute("aCol", new THREE.BufferAttribute(this.col, 4)); g.setAttribute("aSize", new THREE.BufferAttribute(this.size, 1)); g.setAttribute("aRot", new THREE.BufferAttribute(this.rot, 1));
    this.mat = new THREE.ShaderMaterial({ uniforms: { uTex: { value: tex.puff } }, vertexShader: PV, fragmentShader: PF, transparent: true, depthWrite: false });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = 7; scene.add(this.pts);
  }
  set(kind: Weather, cx: number, cy: number) {
    this.kind = kind; this.pts.visible = kind !== "none";
    const add = kind === "embers" || kind === "fireflies" || kind === "sparkle" || kind === "pollen";
    this.mat.blending = add ? THREE.AdditiveBlending : THREE.NormalBlending; this.mat.needsUpdate = true;
    this.mat.uniforms.uTex.value = kind === "snow" ? this.tex.flake : kind === "leaves" ? this.tex.leaf : kind === "petals" ? this.tex.petal : kind === "sparkle" ? this.tex.spark : kind === "dust" || kind === "mist" || kind === "ash" || kind === "spray" || kind === "wind" ? this.tex.puff : this.tex.glow;
    const pal: Record<Weather, string[]> = {
      none: ["#ffffff"], pollen: ["#FFF6B0", "#FFFFFF"], dust: ["#E8C89A", "#D8B080"], fireflies: ["#D8FF7A", "#FFF27A"], snow: ["#FFFFFF", "#E8F4FF"], spray: ["#FFFFFF", "#E0F8FF"],
      embers: ["#FF8A3A", "#FFC23A", "#FF5A2A"], leaves: ["#E8742A", "#D8502A", "#F2B23A", "#C8402A"], mist: ["#9AB8C8", "#7A9AB8"], petals: ["#FFC2D6", "#FFE0EA", "#FF9AC0"],
      sparkle: ["#C8A8FF", "#8AF2FF", "#FFFFFF"], wind: ["#FFFFFF"], ash: ["#5A5050", "#8A7A7A"],
    };
    const cols = pal[kind].map((c) => new THREE.Color(c));
    for (let i = 0; i < this.n; i++) {
      this.pos[i * 3] = cx + (Math.random() - 0.5) * 80; this.pos[i * 3 + 1] = cy + (Math.random() - 0.3) * 30; this.pos[i * 3 + 2] = (Math.random() - 0.5) * 40 - 4;
      const c = cols[i % cols.length]; this.col[i * 4] = c.r; this.col[i * 4 + 1] = c.g; this.col[i * 4 + 2] = c.b;
      this.col[i * 4 + 3] = kind === "mist" ? 0.12 : kind === "dust" ? 0.16 : kind === "spray" ? 0.25 : kind === "wind" ? 0.18 : kind === "ash" ? 0.5 : 0.9;
      this.size[i] = kind === "mist" ? 10 + Math.random() * 8 : kind === "dust" ? 3 + Math.random() * 3 : kind === "spray" ? 0.8 + Math.random() : kind === "wind" ? 1.2 : kind === "snow" ? 0.3 + Math.random() * 0.25 : kind === "fireflies" || kind === "embers" || kind === "sparkle" ? 0.25 + Math.random() * 0.25 : kind === "pollen" ? 0.18 + Math.random() * 0.12 : 0.35 + Math.random() * 0.25;
      const up = kind === "embers" || kind === "fireflies" || kind === "sparkle" ? 1 : kind === "mist" || kind === "dust" || kind === "pollen" || kind === "wind" ? 0 : -1;
      this.vel[i * 3] = kind === "wind" ? 9 + Math.random() * 6 : kind === "dust" ? 3 + Math.random() * 2 : (Math.random() - 0.3) * 1.4; this.vel[i * 3 + 1] = up * (kind === "snow" ? 1.3 : 0.8) * (0.6 + Math.random() * 0.8); this.vel[i * 3 + 2] = (Math.random() - 0.5) * 0.8;
    }
    this.pts.geometry.attributes.aCol.needsUpdate = true; this.pts.geometry.attributes.aSize.needsUpdate = true;
  }
  update(dt: number, t: number, cx: number, cy: number) {
    if (this.kind === "none") return;
    const fl = this.kind === "fireflies" || this.kind === "sparkle";
    for (let i = 0; i < this.n; i++) {
      let x = this.pos[i * 3] + (this.vel[i * 3] + Math.sin(t * 0.9 + i) * 0.6) * dt, y = this.pos[i * 3 + 1] + (this.vel[i * 3 + 1] + (fl ? Math.sin(t * 1.7 + i * 2.1) * 0.6 : 0)) * dt, z = this.pos[i * 3 + 2] + this.vel[i * 3 + 2] * dt;
      if (y < cy - 12) y += 34; if (y > cy + 22) y -= 34;
      if (x < cx - 40) x += 80; if (x > cx + 40) x -= 80; if (z < -24) z += 40; if (z > 16) z -= 40;
      this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; this.rot[i] += dt * (1 + (i % 3));
      if (fl) this.col[i * 4 + 3] = 0.5 + 0.5 * Math.sin(t * 3 + i * 1.3);
    }
    this.pts.geometry.attributes.position.needsUpdate = true; this.pts.geometry.attributes.aRot.needsUpdate = true;
    if (fl) this.pts.geometry.attributes.aCol.needsUpdate = true;
  }
  dispose(scene: THREE.Scene) { scene.remove(this.pts); this.pts.geometry.dispose(); this.mat.dispose(); }
}
