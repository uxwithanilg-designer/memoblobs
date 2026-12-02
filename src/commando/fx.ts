// Cubeland Commando — effects, all voxel: block bits that burst off the mobs in their own colours and bounce on the
// ground, chunks of earth blown out of craters, fireballs of glowing cubes, a little smoke (kept light so the fight
// stays readable), sparks off cover, muzzle flashes, bullet tracers, crackling lightning arcs, continuous beams,
// shockwave rings, scorch marks, purple wisps rising off the Blight and the green-and-gold sparkle of land being
// purified. One instanced mesh per kind, pooled; nothing allocated per frame.
import * as THREE from "three";

const _o = new THREE.Object3D(), _c = new THREE.Color(), _a = new THREE.Vector3(), _b = new THREE.Vector3();

/** a pool of cube particles */
class Cubes {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  // per particle: x y z vx vy vz size life max spin r g b mode drag spinV
  private d: Float32Array;
  private static F = 16;
  constructor(private cap: number, mat: THREE.Material, private grav: number, private floor: boolean) {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.count = 0;
    this.mesh.setColorAt(0, _c.setRGB(1, 1, 1)); this.mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    this.d = new Float32Array(cap * Cubes.F);
  }
  /** mode 0: shrink as it dies; 1: fire (white → orange → red → grey); 2: smoke (grow, fade dark) */
  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, r: number, g: number, b: number, mode = 0, drag = 1.2) {
    let i = this.n;
    if (i >= this.cap) i = Math.floor(Math.random() * this.cap); else this.n++;
    const d = this.d, o = i * Cubes.F;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz; d[o + 6] = size; d[o + 7] = life; d[o + 8] = life;
    d[o + 9] = Math.random() * 6; d[o + 10] = r; d[o + 11] = g; d[o + 12] = b; d[o + 13] = mode; d[o + 14] = drag; d[o + 15] = (Math.random() - 0.5) * 10;
  }
  update(dt: number) {
    const d = this.d, F = Cubes.F;
    for (let i = 0; i < this.n; i++) {
      const o = i * F;
      d[o + 7] -= dt;
      if (d[o + 7] <= 0) { this.n--; if (i !== this.n) d.copyWithin(o, this.n * F, this.n * F + F); i--; continue; }
      const mode = d[o + 13], drag = d[o + 14];
      d[o + 4] -= this.grav * (mode === 2 ? -0.06 : mode === 1 ? -0.3 : 1) * dt;
      const k = Math.min(1, drag * dt);
      d[o + 3] -= d[o + 3] * k * 0.5; d[o + 5] -= d[o + 5] * k * 0.5; if (mode) d[o + 4] -= d[o + 4] * k * 0.5;
      d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt;
      if (this.floor && d[o + 1] < d[o + 6] * 0.5) {
        d[o + 1] = d[o + 6] * 0.5;
        if (d[o + 4] < -1.5) { d[o + 4] *= -0.32; d[o + 3] *= 0.6; d[o + 5] *= 0.6; d[o + 15] *= 0.5; } else { d[o + 4] = 0; d[o + 3] *= 0.85; d[o + 5] *= 0.85; d[o + 15] *= 0.8; }
      }
      d[o + 9] += d[o + 15] * dt;
    }
  }
  draw() {
    const d = this.d, F = Cubes.F;
    for (let i = 0; i < this.n; i++) {
      const o = i * F, k = d[o + 7] / d[o + 8], mode = d[o + 13];
      const s = mode === 1 ? d[o + 6] * (k > 0.7 ? 1 - (k - 0.7) / 0.3 * 0.5 : Math.min(1, k * 1.6)) * 1.25 : mode === 2 ? d[o + 6] * (0.6 + (1 - k) * 1.3) * Math.min(1, k * 4) : d[o + 6] * Math.min(1, k * 3);
      _o.position.set(d[o], d[o + 1], d[o + 2]); _o.rotation.set(d[o + 9] * 0.7, d[o + 9], d[o + 9] * 0.4); _o.scale.setScalar(Math.max(0.001, s)); _o.updateMatrix();
      this.mesh.setMatrixAt(i, _o.matrix);
      if (mode === 1) {
        const t = 1 - k;
        if (t < 0.25) _c.setRGB(1, 0.95 - t, 0.6 - t * 2); else if (t < 0.6) _c.setRGB(1, 0.55 - (t - 0.25), 0.1); else _c.setRGB(0.35 - (t - 0.6) * 0.4, 0.12, 0.08);
        _c.multiplyScalar(d[o + 10]);
      } else if (mode === 2) { const t = 1 - k; _c.setRGB(d[o + 10] * (1 - t * 0.4), d[o + 11] * (1 - t * 0.4), d[o + 12] * (1 - t * 0.4)); }
      else _c.setRGB(d[o + 10], d[o + 11], d[o + 12]);
      this.mesh.setColorAt(i, _c);
    }
    this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  clear() { this.n = 0; this.mesh.count = 0; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.dispose(); this.mesh.removeFromParent(); }
}

/** thin glowing bars between two points that fade fast (tracers, lightning segments, beams) */
class Bars {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  // ax ay az bx by bz life max w r g b
  private d: Float32Array;
  constructor(private cap: number, mat: THREE.Material) {
    const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
    this.mesh = new THREE.InstancedMesh(g, mat, cap); this.mesh.frustumCulled = false; this.mesh.count = 0;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.setColorAt(0, _c.setRGB(1, 1, 1)); this.mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    this.d = new Float32Array(cap * 12);
  }
  add(ax: number, ay: number, az: number, bx: number, by: number, bz: number, color: THREE.Color, w: number, life: number) {
    let i = this.n;
    if (i >= this.cap) i = Math.floor(Math.random() * this.cap); else this.n++;
    const d = this.d, o = i * 12;
    d[o] = ax; d[o + 1] = ay; d[o + 2] = az; d[o + 3] = bx; d[o + 4] = by; d[o + 5] = bz; d[o + 6] = life; d[o + 7] = life; d[o + 8] = w; d[o + 9] = color.r; d[o + 10] = color.g; d[o + 11] = color.b;
  }
  update(dt: number) {
    const d = this.d;
    for (let i = 0; i < this.n; i++) { const o = i * 12; d[o + 6] -= dt; if (d[o + 6] <= 0) { this.n--; if (i !== this.n) d.copyWithin(o, this.n * 12, this.n * 12 + 12); i--; } }
    for (let i = 0; i < this.n; i++) {
      const o = i * 12, k = d[o + 6] / d[o + 7];
      _a.set(d[o], d[o + 1], d[o + 2]); _b.set(d[o + 3], d[o + 4], d[o + 5]);
      const len = _a.distanceTo(_b);
      _o.position.copy(_a); _o.lookAt(_b); _o.scale.set(d[o + 8] * (0.3 + k * 0.7) + 0.005, d[o + 8] * (0.3 + k * 0.7) + 0.005, Math.max(0.01, len)); _o.updateMatrix();
      this.mesh.setMatrixAt(i, _o.matrix); _c.setRGB(d[o + 9] * k * 1.6, d[o + 10] * k * 1.6, d[o + 11] * k * 1.6); this.mesh.setColorAt(i, _c);
    }
    this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  clear() { this.n = 0; this.mesh.count = 0; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.dispose(); this.mesh.removeFromParent(); }
}

/** expanding rings on the ground (shockwaves) */
class Rings {
  readonly mesh: THREE.InstancedMesh;
  private n = 0; private d: Float32Array; // x y z r life max cr cg cb
  constructor(private cap: number) {
    const g = new THREE.RingGeometry(0.82, 1, 28, 1).rotateX(-Math.PI / 2);
    const m = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending });
    this.mesh = new THREE.InstancedMesh(g, m, cap); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.setColorAt(0, _c.setRGB(1, 1, 1));
    this.d = new Float32Array(cap * 9);
  }
  add(x: number, y: number, z: number, r: number, c: THREE.Color, life: number) {
    let i = this.n; if (i >= this.cap) i = 0; else this.n++;
    const d = this.d, o = i * 9; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = r; d[o + 4] = life; d[o + 5] = life; d[o + 6] = c.r; d[o + 7] = c.g; d[o + 8] = c.b;
  }
  update(dt: number) {
    const d = this.d;
    for (let i = 0; i < this.n; i++) { const o = i * 9; d[o + 4] -= dt; if (d[o + 4] <= 0) { this.n--; if (i !== this.n) d.copyWithin(o, this.n * 9, this.n * 9 + 9); i--; } }
    for (let i = 0; i < this.n; i++) { const o = i * 9, k = 1 - d[o + 4] / d[o + 5]; _o.position.set(d[o], d[o + 1], d[o + 2]); _o.rotation.set(0, 0, 0); _o.scale.setScalar(0.4 + (1 - (1 - k) * (1 - k)) * d[o + 3]); _o.updateMatrix(); this.mesh.setMatrixAt(i, _o.matrix); _c.setRGB(d[o + 6] * (1 - k), d[o + 7] * (1 - k), d[o + 8] * (1 - k)); this.mesh.setColorAt(i, _c); }
    this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  clear() { this.n = 0; this.mesh.count = 0; }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); this.mesh.removeFromParent(); }
}

/** splats and scorch marks on the floor (a ring buffer; old ones fade out) */
class Marks {
  readonly mesh: THREE.InstancedMesh;
  private n = 0; private head = 0; private d: Float32Array; // x z s ry life r g b
  constructor(private cap: number) {
    // a ragged splat shape: a few overlapping squares
    const shape = new THREE.BufferGeometry();
    const P: number[] = [];
    const sq = (cx: number, cz: number, s: number) => { P.push(cx - s, 0, cz - s, cx + s, 0, cz + s, cx + s, 0, cz - s, cx - s, 0, cz - s, cx - s, 0, cz + s, cx + s, 0, cz + s); };
    sq(0, 0, 0.34); sq(0.22, 0.12, 0.2); sq(-0.24, -0.1, 0.18); sq(0.05, -0.3, 0.14); sq(-0.12, 0.3, 0.12); sq(0.36, -0.22, 0.08); sq(-0.38, 0.26, 0.07);
    shape.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
    shape.setAttribute("normal", new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const m = new THREE.MeshLambertMaterial({ color: "#ffffff", transparent: true, opacity: 0.82, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.mesh = new THREE.InstancedMesh(shape, m, cap); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.setColorAt(0, _c.setRGB(1, 1, 1));
    this.d = new Float32Array(cap * 8);
  }
  add(x: number, z: number, s: number, c: THREE.Color, life = 40) {
    const i = this.head; this.head = (this.head + 1) % this.cap; if (this.n < this.cap) this.n++;
    const d = this.d, o = i * 8; d[o] = x; d[o + 1] = z; d[o + 2] = s; d[o + 3] = Math.random() * Math.PI * 2; d[o + 4] = life; d[o + 5] = c.r; d[o + 6] = c.g; d[o + 7] = c.b;
    _o.position.set(x, 0.03 + (i % 7) * 0.002, z); _o.rotation.set(0, d[o + 3], 0); _o.scale.set(s, 1, s); _o.updateMatrix();
    this.mesh.setMatrixAt(i, _o.matrix); this.mesh.setColorAt(i, c);
    this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  clear() { this.n = 0; this.head = 0; this.mesh.count = 0; }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); this.mesh.removeFromParent(); }
}

const tmpC = new THREE.Color();
export class Fx {
  readonly debris: Cubes; readonly fire: Cubes; readonly smoke: Cubes; readonly sparks: Cubes;
  readonly bars: Bars; readonly rings: Rings; readonly marks: Marks;
  private mats: THREE.Material[];
  constructor(scene: THREE.Scene, phone: boolean) {
    const k = phone ? 0.6 : 1;
    // plain white materials: each particle's colour comes from its instance colour
    const lit = new THREE.MeshLambertMaterial({ color: "#ffffff" }), glow = new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false });
    this.mats = [lit, glow];
    this.debris = new Cubes(Math.round(700 * k), lit, 22, true);
    this.fire = new Cubes(Math.round(360 * k), glow, 0, false);
    this.smoke = new Cubes(Math.round(110 * k), lit, 0, false);
    this.sparks = new Cubes(Math.round(380 * k), glow, 14, true);
    this.bars = new Bars(phone ? 90 : 160, glow);
    this.rings = new Rings(20);
    this.marks = new Marks(phone ? 70 : 140);
    for (const m of [this.marks.mesh, this.debris.mesh, this.fire.mesh, this.smoke.mesh, this.sparks.mesh, this.bars.mesh, this.rings.mesh]) scene.add(m);
    this.debris.mesh.castShadow = !phone;
  }
  /** voxel chunks of a colour flying out from a point */
  chunks(x: number, y: number, z: number, n: number, color: string | THREE.Color, power: number, size = 0.16, dx = 0, dz = 0) {
    if (typeof color === "string") tmpC.set(color); else tmpC.copy(color);
    for (let i = 0; i < n; i++) {
      const s = size * (0.5 + Math.random()), sh = 0.75 + Math.random() * 0.4;
      this.debris.spawn(x + (Math.random() - 0.5) * 0.3, y + (Math.random() - 0.5) * 0.3, z + (Math.random() - 0.5) * 0.3,
        (Math.random() - 0.5) * power * 1.2 + dx * power * 0.6, Math.random() * power + power * 0.4, (Math.random() - 0.5) * power * 1.2 + dz * power * 0.6, s, 1.2 + Math.random() * 1.6, tmpC.r * sh, tmpC.g * sh, tmpC.b * sh, 0, 0.6);
    }
  }
  /** sparks off a hit */
  spark(x: number, y: number, z: number, n: number, color: string, power = 5) {
    tmpC.set(color);
    for (let i = 0; i < n; i++) this.sparks.spawn(x, y, z, (Math.random() - 0.5) * power * 2, Math.random() * power, (Math.random() - 0.5) * power * 2, 0.04 + Math.random() * 0.05, 0.15 + Math.random() * 0.25, tmpC.r * 1.5, tmpC.g * 1.5, tmpC.b * 1.5, 0, 2);
  }
  /** a fireball: glowing cubes, a few puffs of smoke, sparks, a shockwave ring; big 1 = a grenade */
  blast(x: number, y: number, z: number, big: number, color = "#FFB060") {
    const n = Math.round(14 * big + 6);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, u = Math.random(), sp = (2 + Math.random() * 4) * Math.sqrt(big);
      this.fire.spawn(x + Math.cos(a) * u * big * 0.7, y + Math.random() * big * 0.7, z + Math.sin(a) * u * big * 0.7, Math.cos(a) * sp, 1.5 + Math.random() * 4.5 * Math.sqrt(big), Math.sin(a) * sp, (0.45 + Math.random() * 0.7) * Math.sqrt(big), 0.5 + Math.random() * 0.45, 1.1, 1, 1, 1, 2.2);
    }
    const ns = Math.round(n * 0.25);
    for (let i = 0; i < ns; i++) this.smoke.spawn(x + (Math.random() - 0.5) * big * 1.4, y + Math.random() * big, z + (Math.random() - 0.5) * big * 1.4, (Math.random() - 0.5) * 2, 2 + Math.random() * 2, (Math.random() - 0.5) * 2, (0.6 + Math.random() * 0.7) * Math.sqrt(big), 0.8 + Math.random() * 0.7, 0.22, 0.21, 0.22, 2, 1.4);
    this.spark(x, y + 0.4, z, Math.round(12 * big), color, 8 * Math.sqrt(big));
    tmpC.set(color); this.rings.add(x, 0.12, z, 3.5 * big + 1, tmpC, 0.45 + big * 0.08);
    tmpC.set("#4A3A30"); this.marks.add(x, z, 1.1 * big + 0.6, tmpC, 14);
  }
  puff(x: number, y: number, z: number, size: number, dark = 0.3) {
    this.smoke.spawn(x + (Math.random() - 0.5) * 0.4, y, z + (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.6, 1.8 + Math.random(), (Math.random() - 0.5) * 0.6, size * (0.8 + Math.random() * 0.5), 0.9 + Math.random() * 0.6, dark, dark * 0.96, dark, 2, 0.8);
  }
  flame(x: number, y: number, z: number, size: number, vx = 0, vz = 0) {
    this.fire.spawn(x + (Math.random() - 0.5) * size, y, z + (Math.random() - 0.5) * size, (Math.random() - 0.5) + vx, 1.4 + Math.random() * 2, (Math.random() - 0.5) + vz, size * (0.5 + Math.random() * 0.5), 0.3 + Math.random() * 0.3, 1, 1, 1, 1, 1.5);
  }
  /** a bright flash at a muzzle */
  muzzle(x: number, y: number, z: number, color: string, size = 0.25) {
    tmpC.set(color);
    for (let i = 0; i < 3; i++) this.fire.spawn(x, y, z, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, size * (0.6 + Math.random() * 0.6), 0.05 + Math.random() * 0.04, 1.6, 1, 1, 1, 0);
  }
  tracer(ax: number, ay: number, az: number, bx: number, by: number, bz: number, color: string, w = 0.05, life = 0.07) { tmpC.set(color); this.bars.add(ax, ay, az, bx, by, bz, tmpC, w, life); }
  /** a crackling lightning arc in a few jagged segments */
  arc(ax: number, ay: number, az: number, bx: number, by: number, bz: number, color: string, w = 0.07) {
    tmpC.set(color);
    let px = ax, py = ay, pz = az;
    const segs = 5;
    for (let i = 1; i <= segs; i++) {
      const t = i / segs, j = i === segs ? 0 : 0.55;
      const qx = ax + (bx - ax) * t + (Math.random() - 0.5) * j, qy = ay + (by - ay) * t + (Math.random() - 0.5) * j, qz = az + (bz - az) * t + (Math.random() - 0.5) * j;
      this.bars.add(px, py, pz, qx, qy, qz, tmpC, w, 0.12); px = qx; py = qy; pz = qz;
    }
  }
  ring(x: number, z: number, r: number, color: string, life = 0.5) { tmpC.set(color); this.rings.add(x, 0.12, z, r, tmpC, life); }
  splat(x: number, z: number, s: number, color: string) { tmpC.set(color); this.marks.add(x, z, s, tmpC); }
  /** a mob bursting: block bits in its colours, a few glowing ones, and a mark under it */
  burst(x: number, y: number, z: number, n: number, a: string, b: string, power: number, dx = 0, dz = 0, mark = true) {
    this.chunks(x, y, z, Math.ceil(n * 0.55), a, power, 0.15, dx, dz);
    this.chunks(x, y, z, Math.floor(n * 0.35), b, power, 0.12, dx, dz);
    tmpC.set(b);
    for (let i = 0; i < Math.ceil(n * 0.15); i++) this.sparks.spawn(x, y, z, (Math.random() - 0.5) * power * 1.4 + dx * 2, Math.random() * power, (Math.random() - 0.5) * power * 1.4 + dz * 2, 0.06 + Math.random() * 0.05, 0.3 + Math.random() * 0.3, tmpC.r * 1.4, tmpC.g * 1.4, tmpC.b * 1.4, 0, 1.6);
    if (mark) { tmpC.set(a).multiplyScalar(0.45); this.marks.add(x + dx * 0.5, z + dz * 0.5, 0.7 + Math.random() * 0.6, tmpC, 30); }
  }
  /** a purple wisp rising off the Blight */
  wisp(x: number, z: number, color = "#C84AFF") {
    tmpC.set(color);
    this.sparks.spawn(x + (Math.random() - 0.5), 0.15, z + (Math.random() - 0.5), (Math.random() - 0.5) * 0.4, 0.6 + Math.random() * 0.8, (Math.random() - 0.5) * 0.4, 0.07 + Math.random() * 0.06, 1 + Math.random() * 0.8, tmpC.r * 1.3, tmpC.g * 1.3, tmpC.b * 1.3, 0, 0.2);
  }
  /** green-and-gold sparkle where land is purified */
  bloom(x: number, z: number, n = 3) {
    for (let i = 0; i < n; i++) {
      const gold = Math.random() < 0.35;
      this.sparks.spawn(x + (Math.random() - 0.5) * 1.2, 0.2, z + (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 0.6, 1.4 + Math.random() * 2, (Math.random() - 0.5) * 0.6, 0.06 + Math.random() * 0.05, 0.6 + Math.random() * 0.6, gold ? 1.5 : 0.6, gold ? 1.3 : 1.6, gold ? 0.4 : 0.6, 0, 0.6);
    }
  }
  update(dt: number) {
    this.debris.update(dt); this.fire.update(dt); this.smoke.update(dt); this.sparks.update(dt);
    this.debris.draw(); this.fire.draw(); this.smoke.draw(); this.sparks.draw();
    this.bars.update(dt); this.rings.update(dt);
  }
  clear() { this.debris.clear(); this.fire.clear(); this.smoke.clear(); this.sparks.clear(); this.bars.clear(); this.rings.clear(); this.marks.clear(); }
  dispose() { this.debris.dispose(); this.fire.dispose(); this.smoke.dispose(); this.sparks.dispose(); this.bars.dispose(); this.rings.dispose(); this.marks.dispose(); for (const m of this.mats) m.dispose(); }
}
