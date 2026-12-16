// Valet Vendetta effects, all pooled (buffers made once, nothing allocated per frame):
//  - sprite particles: soft puffs (tyre smoke, exhaust, dust, smoke screens), additive glows (sparks, muzzle flashes,
//    fire, nitro flames, coins' glints), each with its own speed, gravity, drag, growth and spin;
//  - rings that face the camera (blasts, power-ups) and flat rings on the ground (EMP, the bay locking in);
//  - debris: real 3D bits that fly off a crash — glass shards, body panels, bolts, coins — bounce and fade;
//  - tracers: bright streaks for bullets, beams for lasers, and jagged lightning for the arc coil;
//  - skid marks: dark tyre trails on the road that fade out slowly;
//  - the district's weather around the camera: rain streaks, snow, fog banks, embers, leaves, petals, glitter, dust.
import * as THREE from "three";
import type { Weather } from "./data";

const PV = `attribute float aSize; attribute vec4 aCol; attribute float aRot; varying vec4 vCol; varying float vRot; uniform float uScale;
void main() { vCol = aCol; vRot = aRot; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * (uScale / max(1.0, -mv.z)); gl_Position = projectionMatrix * mv; }`;
const PF = `uniform sampler2D uTex; varying vec4 vCol; varying float vRot;
void main() { vec2 p = gl_PointCoord - 0.5; float c = cos(vRot), s = sin(vRot); p = vec2(c * p.x - s * p.y, s * p.x + c * p.y) + 0.5; vec4 t = texture2D(uTex, p); gl_FragColor = vec4(vCol.rgb * t.rgb, vCol.a * t.a); if (gl_FragColor.a < 0.01) discard; }`;
/** shared point-size scale (set from the viewport height so particles look the same size on every screen) */
export const POINT_SCALE = { value: 520 };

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
    const m = new THREE.ShaderMaterial({ uniforms: { uTex: { value: tex }, uScale: POINT_SCALE }, vertexShader: PV, fragmentShader: PF, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.pts = new THREE.Points(g, m); this.pts.frustumCulled = false; this.pts.renderOrder = additive ? 6 : 5; scene.add(this.pts);
  }
  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, c: THREE.Color, o: FxOpt = {}) {
    const i = this.next; this.next = (this.next + 1) % this.cap;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 4] = c.r; this.col[i * 4 + 1] = c.g; this.col[i * 4 + 2] = c.b; this.a0[i] = o.alpha ?? 1; this.col[i * 4 + 3] = this.a0[i];
    this.life[i] = life; this.max[i] = life; this.s0[i] = size; this.size[i] = size; this.grow[i] = o.grow ?? 0; this.grav[i] = o.grav ?? 0; this.drag[i] = o.drag ?? 0; this.spin[i] = o.spin ?? 0; this.rot[i] = Math.random() * 6.28;
    this.live = Math.min(this.cap, this.live + 1);
  }
  /** a round burst of n particles (up: how much it leans upward) */
  burst(x: number, y: number, z: number, n: number, speed: number, life: number, size: number, c: THREE.Color, o: FxOpt = {}) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.283, e = Math.random() * 2 - 1, r = Math.sqrt(1 - e * e), sp = speed * (0.4 + Math.random() * 0.6);
      this.spawn(x, y, z, Math.cos(a) * r * sp, (Math.abs(e) * 0.6 + (o.up ?? 0.4)) * sp, Math.sin(a) * r * sp, life * (0.6 + Math.random() * 0.5), size * (0.7 + Math.random() * 0.6), c, o);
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
      if (this.pos[i * 3 + 1] < 0.05 && this.vel[i * 3 + 1] < 0) { this.pos[i * 3 + 1] = 0.05; this.vel[i * 3 + 1] *= -0.3; }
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
  constructor(scene: THREE.Scene, tex: THREE.Texture, cap = 32) {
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

/** debris: 3D bits (0 glass shard, 1 body panel, 2 bolt / chunk, 3 coin) that tumble, bounce on the road and fade */
export class Debris {
  private meshes: THREE.InstancedMesh[] = [];
  private items: { on: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; rz: number; wx: number; wy: number; wz: number; s: number; life: number }[][] = [];
  private m = new THREE.Matrix4(); private v = new THREE.Vector3(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private s = new THREE.Vector3(); private tc = new THREE.Color(); private cap: number;
  private nextI = [0, 0, 0, 0];
  constructor(scene: THREE.Scene, cap: number, lite: boolean) {
    this.cap = cap;
    const geos = [new THREE.TetrahedronGeometry(0.5), new THREE.BoxGeometry(0.9, 0.06, 0.6), new THREE.DodecahedronGeometry(0.4), new THREE.CylinderGeometry(0.35, 0.35, 0.08, 12)];
    for (let k = 0; k < 4; k++) {
      const mat = k === 3 ? new THREE.MeshStandardMaterial({ color: "#FFD23A", emissive: "#8A5A00", metalness: 0.8, roughness: 0.3 }) : lite ? new THREE.MeshLambertMaterial() : new THREE.MeshStandardMaterial({ roughness: k === 0 ? 0.1 : 0.5, metalness: k === 1 ? 0.5 : 0.2, transparent: k === 0, opacity: k === 0 ? 0.75 : 1 });
      const im = new THREE.InstancedMesh(geos[k], mat, cap); im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = cap;
      for (let i = 0; i < cap; i++) { im.setMatrixAt(i, this.m.makeScale(0, 0, 0)); im.setColorAt(i, new THREE.Color(1, 1, 1)); }
      scene.add(im); this.meshes.push(im);
      const list = []; for (let i = 0; i < cap; i++) list.push({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0, s: 1, life: 0 });
      this.items.push(list);
    }
  }
  burst(k: number, x: number, y: number, z: number, n: number, speed: number, c: THREE.Color, size = 1, dx = 0, dz = 0) {
    const list = this.items[k], im = this.meshes[k];
    for (let j = 0; j < n; j++) {
      const i = this.nextI[k]; this.nextI[k] = (i + 1) % this.cap; const d = list[i];
      d.on = true; d.x = x + (Math.random() - 0.5); d.y = y + Math.random() * 0.5; d.z = z + (Math.random() - 0.5);
      const a = Math.random() * 6.283, sp = speed * (0.35 + Math.random() * 0.75);
      d.vx = Math.cos(a) * sp + dx; d.vy = 2.5 + Math.random() * speed * 0.7; d.vz = Math.sin(a) * sp + dz;
      d.rx = Math.random() * 6; d.ry = Math.random() * 6; d.rz = Math.random() * 6; d.wx = (Math.random() - 0.5) * 16; d.wy = (Math.random() - 0.5) * 16; d.wz = (Math.random() - 0.5) * 16;
      d.s = (0.25 + Math.random() * 0.5) * size; d.life = 1.4 + Math.random() * 1.4;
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
        if (d.y < d.s * 0.2) { d.y = d.s * 0.2; d.vy = Math.abs(d.vy) * 0.3; d.vx *= 0.6; d.vz *= 0.6; d.wx *= 0.5; d.wy *= 0.5; d.wz *= 0.5; }
        d.rx += d.wx * dt; d.ry += d.wy * dt; d.rz += d.wz * dt;
        const f = Math.min(1, d.life / 0.5) * d.s;
        this.m.compose(this.v.set(d.x, d.y, d.z), this.q.setFromEuler(this.e.set(d.rx, d.ry, d.rz)), this.s.set(f, f, f)); im.setMatrixAt(i, this.m);
      }
      if (any) im.instanceMatrix.needsUpdate = true;
    }
  }
  clear() { for (let k = 0; k < 4; k++) { for (let i = 0; i < this.cap; i++) { this.items[k][i].on = false; this.meshes[k].setMatrixAt(i, this.m.makeScale(0, 0, 0)); } this.meshes[k].instanceMatrix.needsUpdate = true; } }
  dispose(scene: THREE.Scene) { for (const im of this.meshes) { scene.remove(im); im.geometry.dispose(); (im.material as THREE.Material).dispose(); im.dispose(); } }
}

/** line streaks: bullet tracers (short, fast), laser beams (long, fading) and jagged lightning */
export class Streaks {
  private lines: THREE.LineSegments; private pos: Float32Array; private col: Float32Array;
  private list: { on: boolean; t: number; max: number; c: THREE.Color; seg: number; at: number }[] = [];
  private readonly segs: number; private cursor = 0;
  constructor(scene: THREE.Scene, segs = 600) {
    this.segs = segs;
    this.pos = new Float32Array(segs * 6); this.col = new Float32Array(segs * 6);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.lines.frustumCulled = false; this.lines.renderOrder = 8; scene.add(this.lines);
    for (let i = 0; i < 120; i++) this.list.push({ on: false, t: 0, max: 0.1, c: new THREE.Color(), seg: 0, at: 0 });
  }
  private take(n: number) { const at = this.cursor; this.cursor = (this.cursor + n) % (this.segs - n); return at; }
  private slot() { for (const s of this.list) if (!s.on) return s; return this.list[0]; }
  line(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: THREE.Color, dur = 0.08) {
    const s = this.slot(), at = this.take(1); s.on = true; s.t = 0; s.max = dur; s.c.copy(c); s.seg = 1; s.at = at;
    const o = at * 6; this.pos[o] = x0; this.pos[o + 1] = y0; this.pos[o + 2] = z0; this.pos[o + 3] = x1; this.pos[o + 4] = y1; this.pos[o + 5] = z1;
    this.lines.geometry.attributes.position.needsUpdate = true;
  }
  bolt(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: THREE.Color, dur = 0.3) {
    const n = 8, s = this.slot(), at = this.take(n); s.on = true; s.t = 0; s.max = dur; s.c.copy(c); s.seg = n; s.at = at;
    let px = x0, py = y0, pz = z0; const len = Math.hypot(x1 - x0, z1 - z0);
    for (let k = 0; k < n; k++) {
      const t = (k + 1) / n, j = k === n - 1 ? 0 : len * 0.12;
      const qx = x0 + (x1 - x0) * t + (Math.random() - 0.5) * j, qy = y0 + (y1 - y0) * t + (Math.random() - 0.5) * j * 0.6, qz = z0 + (z1 - z0) * t + (Math.random() - 0.5) * j;
      const o = (at + k) * 6; this.pos[o] = px; this.pos[o + 1] = py; this.pos[o + 2] = pz; this.pos[o + 3] = qx; this.pos[o + 4] = qy; this.pos[o + 5] = qz; px = qx; py = qy; pz = qz;
    }
    this.lines.geometry.attributes.position.needsUpdate = true;
  }
  update(dt: number) {
    let any = false;
    for (const s of this.list) {
      if (!s.on) continue; any = true;
      s.t += dt; let k = 0;
      if (s.t >= s.max) s.on = false; else k = 1 - s.t / s.max;
      for (let q = 0; q < s.seg * 2; q++) { const o = (s.at * 2 + q) * 3; this.col[o] = s.c.r * k; this.col[o + 1] = s.c.g * k; this.col[o + 2] = s.c.b * k; }
    }
    if (any) this.lines.geometry.attributes.color.needsUpdate = true;
  }
  clear() { for (const s of this.list) s.on = false; this.col.fill(0); this.lines.geometry.attributes.color.needsUpdate = true; }
  dispose(scene: THREE.Scene) { scene.remove(this.lines); this.lines.geometry.dispose(); (this.lines.material as THREE.Material).dispose(); }
}

/** tyre marks: a ring buffer of dark quads on the road behind the rear wheels, fading after a while */
export class Skids {
  private mesh: THREE.Mesh; private pos: Float32Array; private alpha: Float32Array; private age: Float32Array; private n: number; private i = 0;
  private last: [number, number, number, number] = [0, 0, 0, 0]; private had = [false, false];
  constructor(scene: THREE.Scene, n = 800) {
    this.n = n; this.pos = new Float32Array(n * 4 * 3); this.alpha = new Float32Array(n * 4); this.age = new Float32Array(n).fill(99);
    const idx: number[] = []; for (let k = 0; k < n; k++) { const b = k * 4; idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3)); g.setAttribute("aA", new THREE.BufferAttribute(this.alpha, 1)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, vertexShader: "attribute float aA; varying float vA; void main(){ vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }", fragmentShader: "varying float vA; void main(){ gl_FragColor = vec4(0.02,0.02,0.03,vA*0.55); }" });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; scene.add(this.mesh);
  }
  /** wheel w (0 left, 1 right) at x, z; on = sliding this frame */
  mark(w: number, x: number, z: number, on: boolean, y = 0.03) {
    const lx = this.last[w * 2], lz = this.last[w * 2 + 1];
    if (on && this.had[w]) {
      const dx = x - lx, dz = z - lz, d = Math.hypot(dx, dz);
      if (d > 0.35) {
        const nx = -dz / d * 0.14, nz = dx / d * 0.14, k = this.i; this.i = (this.i + 1) % this.n; const o = k * 12;
        this.pos[o] = lx + nx; this.pos[o + 1] = y; this.pos[o + 2] = lz + nz; this.pos[o + 3] = x + nx; this.pos[o + 4] = y; this.pos[o + 5] = z + nz;
        this.pos[o + 6] = x - nx; this.pos[o + 7] = y; this.pos[o + 8] = z - nz; this.pos[o + 9] = lx - nx; this.pos[o + 10] = y; this.pos[o + 11] = lz - nz;
        this.age[k] = 0; this.mesh.geometry.attributes.position.needsUpdate = true;
        this.last[w * 2] = x; this.last[w * 2 + 1] = z;
      }
    } else { this.last[w * 2] = x; this.last[w * 2 + 1] = z; }
    this.had[w] = on;
  }
  update(dt: number) {
    let any = false;
    for (let k = 0; k < this.n; k++) {
      if (this.age[k] > 30) continue; any = true;
      this.age[k] += dt; const a = Math.max(0, 1 - this.age[k] / 30);
      this.alpha[k * 4] = this.alpha[k * 4 + 1] = this.alpha[k * 4 + 2] = this.alpha[k * 4 + 3] = a;
    }
    if (any) this.mesh.geometry.attributes.aA.needsUpdate = true;
  }
  clear() { this.age.fill(99); this.alpha.fill(0); this.had[0] = this.had[1] = false; this.mesh.geometry.attributes.aA.needsUpdate = true; }
  dispose(scene: THREE.Scene) { scene.remove(this.mesh); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

/** the district's weather: particles that drift in a box around the camera's focus (rain falls as streaks) */
export class WeatherFx {
  private pts: THREE.Points; private pos: Float32Array; private col: Float32Array; private size: Float32Array; private rot: Float32Array; private vel: Float32Array; private n: number; kind: Weather = "none";
  private mat: THREE.ShaderMaterial; private tex: Record<string, THREE.Texture>;
  private rain: THREE.LineSegments; private rpos: Float32Array; private rn: number;
  constructor(scene: THREE.Scene, tex: Record<string, THREE.Texture>, n: number) {
    this.n = n; this.tex = tex;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4); this.size = new Float32Array(n); this.rot = new Float32Array(n); this.vel = new Float32Array(n * 3);
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3)); g.setAttribute("aCol", new THREE.BufferAttribute(this.col, 4)); g.setAttribute("aSize", new THREE.BufferAttribute(this.size, 1)); g.setAttribute("aRot", new THREE.BufferAttribute(this.rot, 1));
    this.mat = new THREE.ShaderMaterial({ uniforms: { uTex: { value: tex.puff }, uScale: POINT_SCALE }, vertexShader: PV, fragmentShader: PF, transparent: true, depthWrite: false });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = 7; scene.add(this.pts);
    this.rn = Math.floor(n * 1.2); this.rpos = new Float32Array(this.rn * 6);
    const rg = new THREE.BufferGeometry(); rg.setAttribute("position", new THREE.BufferAttribute(this.rpos, 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: "#9AB8E8", transparent: true, opacity: 0.38, depthWrite: false }));
    this.rain.frustumCulled = false; this.rain.visible = false; scene.add(this.rain);
  }
  set(kind: Weather, cx: number, cz: number) {
    this.kind = kind; this.pts.visible = kind !== "none" && kind !== "rain"; this.rain.visible = kind === "rain";
    if (kind === "rain") { for (let i = 0; i < this.rn; i++) { const x = cx + (Math.random() - 0.5) * 70, y = Math.random() * 30, z = cz + (Math.random() - 0.5) * 70; this.rpos.set([x, y, z, x + 0.1, y + 0.9, z + 0.05], i * 6); } this.rain.geometry.attributes.position.needsUpdate = true; }
    const add = kind === "embers" || kind === "sparkle";
    this.mat.blending = add ? THREE.AdditiveBlending : THREE.NormalBlending; this.mat.needsUpdate = true;
    this.mat.uniforms.uTex.value = kind === "snow" ? this.tex.flake : kind === "leaves" ? this.tex.leaf : kind === "petals" ? this.tex.petal : kind === "sparkle" ? this.tex.spark : kind === "embers" ? this.tex.glow : this.tex.puff;
    const pal: Record<Weather, string[]> = {
      none: ["#ffffff"], rain: ["#9AB8E8"], snow: ["#FFFFFF", "#E8F4FF"], fog: ["#B8C8D8", "#98A8B8"], embers: ["#FF8A3A", "#FFC23A", "#FF5A2A"],
      leaves: ["#E8742A", "#D8502A", "#F2B23A", "#C8402A"], petals: ["#FFC2D6", "#FFE0EA", "#FF9AC0"], sparkle: ["#FFE08A", "#8AF2FF", "#FFFFFF", "#FF9AE8"], dust: ["#E8C89A", "#D8B080"],
    };
    const cols = pal[kind].map((c) => new THREE.Color(c));
    for (let i = 0; i < this.n; i++) {
      this.pos[i * 3] = cx + (Math.random() - 0.5) * 70; this.pos[i * 3 + 1] = Math.random() * (kind === "fog" ? 4 : 26); this.pos[i * 3 + 2] = cz + (Math.random() - 0.5) * 70;
      const c = cols[i % cols.length]; this.col[i * 4] = c.r; this.col[i * 4 + 1] = c.g; this.col[i * 4 + 2] = c.b;
      this.col[i * 4 + 3] = kind === "fog" ? 0.1 : kind === "dust" ? 0.14 : 0.9;
      this.size[i] = kind === "fog" ? 14 + Math.random() * 10 : kind === "dust" ? 3 + Math.random() * 3 : kind === "snow" ? 0.3 + Math.random() * 0.25 : kind === "embers" || kind === "sparkle" ? 0.22 + Math.random() * 0.22 : 0.4 + Math.random() * 0.25;
      const up = kind === "embers" ? 1 : kind === "sparkle" ? 0.2 : kind === "fog" || kind === "dust" ? 0 : -1;
      this.vel[i * 3] = kind === "dust" ? 3 + Math.random() * 2 : (Math.random() - 0.3) * 1.4; this.vel[i * 3 + 1] = up * (kind === "snow" ? 1.4 : 0.9) * (0.6 + Math.random() * 0.8); this.vel[i * 3 + 2] = (Math.random() - 0.5) * 1.2;
    }
    this.pts.geometry.attributes.aCol.needsUpdate = true; this.pts.geometry.attributes.aSize.needsUpdate = true;
  }
  update(dt: number, t: number, cx: number, cz: number) {
    if (this.kind === "none") return;
    if (this.kind === "rain") {
      const p = this.rpos;
      for (let i = 0; i < this.rn; i++) {
        const o = i * 6; let x = p[o], y = p[o + 1] - 26 * dt, z = p[o + 2];
        if (y < 0) { y += 30; x = cx + (Math.random() - 0.5) * 70; z = cz + (Math.random() - 0.5) * 70; }
        if (x < cx - 35) x += 70; else if (x > cx + 35) x -= 70; if (z < cz - 35) z += 70; else if (z > cz + 35) z -= 70;
        p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = x + 0.1; p[o + 4] = y + 0.9; p[o + 5] = z + 0.05;
      }
      this.rain.geometry.attributes.position.needsUpdate = true; return;
    }
    const tw = this.kind === "sparkle", top = this.kind === "fog" ? 4 : 26;
    for (let i = 0; i < this.n; i++) {
      let x = this.pos[i * 3] + (this.vel[i * 3] + Math.sin(t * 0.9 + i) * 0.6) * dt, y = this.pos[i * 3 + 1] + this.vel[i * 3 + 1] * dt, z = this.pos[i * 3 + 2] + (this.vel[i * 3 + 2] + Math.cos(t * 0.7 + i) * 0.5) * dt;
      if (y < 0) y += top; if (y > top) y -= top;
      if (x < cx - 35) x += 70; else if (x > cx + 35) x -= 70; if (z < cz - 35) z += 70; else if (z > cz + 35) z -= 70;
      this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; this.rot[i] += dt * (1 + (i % 3));
      if (tw) this.col[i * 4 + 3] = 0.5 + 0.5 * Math.sin(t * 3 + i * 1.3);
    }
    this.pts.geometry.attributes.position.needsUpdate = true; this.pts.geometry.attributes.aRot.needsUpdate = true;
    if (tw) this.pts.geometry.attributes.aCol.needsUpdate = true;
  }
  dispose(scene: THREE.Scene) { scene.remove(this.pts); scene.remove(this.rain); this.pts.geometry.dispose(); this.rain.geometry.dispose(); this.mat.dispose(); (this.rain.material as THREE.Material).dispose(); }
}

/** small textures for the weather (flake, leaf, petal) */
export function weatherTextures(base: { puff: THREE.Texture; glow: THREE.Texture; spark: THREE.Texture }): Record<string, THREE.Texture> {
  const mk = (draw: (g: CanvasRenderingContext2D) => void) => { const c = document.createElement("canvas"); c.width = c.height = 64; draw(c.getContext("2d")!); const t = new THREE.CanvasTexture(c); t.needsUpdate = true; return t; };
  const flake = mk((g) => { g.translate(32, 32); g.strokeStyle = "#fff"; g.lineWidth = 4; g.lineCap = "round"; for (let k = 0; k < 3; k++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(-26, 0); g.lineTo(26, 0); g.stroke(); } const gr = g.createRadialGradient(0, 0, 0, 0, 0, 14); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(-14, -14, 28, 28); });
  const leaf = mk((g) => { g.translate(32, 32); g.rotate(0.6); g.fillStyle = "#fff"; g.beginPath(); g.ellipse(0, 0, 26, 12, 0, 0, 7); g.fill(); g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 2; g.beginPath(); g.moveTo(-24, 0); g.lineTo(24, 0); g.stroke(); });
  const petal = mk((g) => { g.translate(32, 32); g.fillStyle = "#fff"; g.beginPath(); g.moveTo(0, -26); g.bezierCurveTo(22, -14, 18, 18, 0, 26); g.bezierCurveTo(-18, 18, -22, -14, 0, -26); g.fill(); });
  return { ...base, flake, leaf, petal };
}
