// Getaway Gunner's effects, all voxel: chunks of the vehicles that fly and bounce down the road (in their own
// colours), fire that boils up as bright cubes and turns to rolling black smoke, sparks off bullet hits, tracers,
// shockwave rings, muzzle flashes, and scorch marks, skid marks and oil slicks left on the road. Everything lives in the
// truck's frame (the truck sits at z = 0 driving +z), so things in the air or on the road drift back past you at the
// road's speed. One instanced mesh per kind; nothing is allocated per frame.
import * as THREE from "three";
import { bent } from "./bend";

const _o = new THREE.Object3D(), _c = new THREE.Color();

/** a pool of cube particles */
class Cubes {
  readonly mesh: THREE.InstancedMesh;
  private n = 0; private cap: number;
  // per particle: x y z vx vy vz size life max spin r g b mode drag
  private d: Float32Array;
  private static F = 16;
  constructor(cap: number, mat: THREE.Material, geo: THREE.BufferGeometry, private grav: number, private floor: boolean) {
    this.cap = cap;
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.count = 0;
    this.mesh.setColorAt(0, _c.setRGB(1, 1, 1));
    this.d = new Float32Array(cap * Cubes.F);
  }
  /** mode 0: shrink as it dies; 1: grow then shrink (fire); 2: grow and darken (smoke) */
  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, r: number, g: number, b: number, mode = 0, drag = 1.2) {
    let i = this.n;
    if (i >= this.cap) { i = Math.floor(Math.random() * this.cap); } else this.n++;
    const d = this.d, o = i * Cubes.F;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz; d[o + 6] = size; d[o + 7] = life; d[o + 8] = life;
    d[o + 9] = Math.random() * 6; d[o + 10] = r; d[o + 11] = g; d[o + 12] = b; d[o + 13] = mode; d[o + 14] = drag; d[o + 15] = (Math.random() - 0.5) * 8;
  }
  update(dt: number, roadV: number) {
    const d = this.d, F = Cubes.F;
    for (let i = 0; i < this.n; i++) {
      const o = i * F;
      d[o + 7] -= dt;
      if (d[o + 7] <= 0) { // swap the last one in
        this.n--; if (i !== this.n) d.copyWithin(o, this.n * F, this.n * F + F);
        i--; continue;
      }
      const mode = d[o + 13], drag = d[o + 14];
      d[o + 4] -= this.grav * (mode === 2 ? -0.08 : 1) * dt;
      // air (and the road) are still: everything slows to the road's speed backwards
      d[o + 3] -= d[o + 3] * Math.min(1, drag * 0.5 * dt);
      d[o + 5] += (-roadV - d[o + 5]) * Math.min(1, drag * dt);
      d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt;
      if (this.floor && d[o + 1] < d[o + 6] * 0.5) {
        d[o + 1] = d[o + 6] * 0.5;
        if (d[o + 4] < -1.5) { d[o + 4] *= -0.35; d[o + 3] *= 0.7; d[o + 15] *= 0.6; } else { d[o + 4] = 0; d[o + 5] = -roadV; d[o + 3] *= 0.8; d[o + 15] *= 0.8; }
      }
      d[o + 9] += d[o + 15] * dt;
    }
  }
  draw() {
    const d = this.d, F = Cubes.F;
    for (let i = 0; i < this.n; i++) {
      const o = i * F, k = d[o + 7] / d[o + 8], mode = d[o + 13];
      const s = mode === 1 ? d[o + 6] * (k > 0.7 ? 1 - (k - 0.7) / 0.3 * 0.5 : Math.min(1, k * 1.6)) * 1.3 : mode === 2 ? d[o + 6] * (0.6 + (1 - k) * 1.6) * Math.min(1, k * 4) : d[o + 6] * Math.min(1, k * 3);
      _o.position.set(d[o], d[o + 1], d[o + 2]); _o.rotation.set(d[o + 9] * 0.7, d[o + 9], d[o + 9] * 0.4); _o.scale.setScalar(Math.max(0.001, s)); _o.updateMatrix();
      this.mesh.setMatrixAt(i, _o.matrix);
      if (mode === 1) { // fire: white-yellow → orange → deep red → smoke grey
        const t = 1 - k;
        if (t < 0.25) _c.setRGB(1, 0.95 - t, 0.6 - t * 2); else if (t < 0.6) _c.setRGB(1, 0.55 - (t - 0.25), 0.1); else _c.setRGB(0.35 - (t - 0.6) * 0.4, 0.12, 0.08);
        _c.multiplyScalar(d[o + 10]);
      } else if (mode === 2) { const t = 1 - k; _c.setRGB(d[o + 10] * (1 - t * 0.5), d[o + 11] * (1 - t * 0.5), d[o + 12] * (1 - t * 0.5)); }
      else _c.setRGB(d[o + 10], d[o + 11], d[o + 12]);
      this.mesh.setColorAt(i, _c);
    }
    this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  clear() { this.n = 0; this.mesh.count = 0; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.dispose(); this.mesh.removeFromParent(); }
}

/** tracers: thin glowing bars from the muzzle to where the shot went */
class Tracers {
  readonly mesh: THREE.InstancedMesh;
  private list: { a: THREE.Vector3; b: THREE.Vector3; life: number; max: number; w: number; c: THREE.Color }[] = [];
  private pool: { a: THREE.Vector3; b: THREE.Vector3; life: number; max: number; w: number; c: THREE.Color }[] = [];
  constructor(cap: number, mat: THREE.Material) {
    const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
    this.mesh = new THREE.InstancedMesh(g, mat, cap); this.mesh.frustumCulled = false; this.mesh.count = 0;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.setColorAt(0, _c.setRGB(1, 1, 1));
    for (let i = 0; i < cap; i++) this.pool.push({ a: new THREE.Vector3(), b: new THREE.Vector3(), life: 0, max: 1, w: 0.05, c: new THREE.Color() });
  }
  add(a: THREE.Vector3, b: THREE.Vector3, color: string, w = 0.05, life = 0.07) {
    const t = this.pool.pop() ?? this.list.shift(); if (!t) return;
    t.a.copy(a); t.b.copy(b); t.life = life; t.max = life; t.w = w; t.c.set(color);
    this.list.push(t);
  }
  update(dt: number, roadV: number) {
    for (let i = this.list.length - 1; i >= 0; i--) { const t = this.list[i]; t.life -= dt; t.a.z -= roadV * dt * 0.2; t.b.z -= roadV * dt; if (t.life <= 0) { this.pool.push(t); this.list.splice(i, 1); } }
    let n = 0;
    for (const t of this.list) {
      const len = t.a.distanceTo(t.b);
      _o.position.copy(t.a); _o.lookAt(t.b); const k = t.life / t.max; _o.scale.set(t.w * k + 0.01, t.w * k + 0.01, len); _o.updateMatrix();
      this.mesh.setMatrixAt(n, _o.matrix); this.mesh.setColorAt(n, t.c); n++;
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  clear() { while (this.list.length) this.pool.push(this.list.pop()!); this.mesh.count = 0; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.dispose(); this.mesh.removeFromParent(); }
}

/** expanding rings (shockwaves) */
class Rings {
  readonly mesh: THREE.InstancedMesh;
  private list: { x: number; y: number; z: number; r: number; life: number; max: number; c: THREE.Color }[] = [];
  constructor(cap: number) {
    const g = new THREE.RingGeometry(0.85, 1, 24, 1).rotateX(-Math.PI / 2);
    const m = bent(new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending }));
    this.mesh = new THREE.InstancedMesh(g, m, cap); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.setColorAt(0, _c.setRGB(1, 1, 1));
  }
  add(x: number, y: number, z: number, r: number, color: string, life = 0.5) { if (this.list.length >= this.mesh.instanceMatrix.count) this.list.shift(); this.list.push({ x, y, z, r, life, max: life, c: new THREE.Color(color) }); }
  update(dt: number, roadV: number) {
    let n = 0;
    for (let i = this.list.length - 1; i >= 0; i--) { const o = this.list[i]; o.life -= dt; o.z -= roadV * dt; if (o.life <= 0) this.list.splice(i, 1); }
    for (const o of this.list) { const k = 1 - o.life / o.max; _o.position.set(o.x, o.y, o.z); _o.rotation.set(0, 0, 0); _o.scale.setScalar(0.4 + k * o.r); _o.updateMatrix(); this.mesh.setMatrixAt(n, _o.matrix); _c.copy(o.c).multiplyScalar(1 - k); this.mesh.setColorAt(n, _c); n++; }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  clear() { this.list = []; this.mesh.count = 0; }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); this.mesh.removeFromParent(); }
}

/** marks on the road (scorch, skid, oil): they stay where they were made and slide away behind */
class Marks {
  readonly mesh: THREE.InstancedMesh;
  private list: { x: number; W: number; s: number; sz: number; ry: number; c: THREE.Color; life: number; kind: number }[] = [];
  constructor(cap: number) {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const m = bent(new THREE.MeshLambertMaterial({ color: "#ffffff", transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    this.mesh = new THREE.InstancedMesh(g, m, cap); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.setColorAt(0, _c.setRGB(1, 1, 1));
  }
  /** kind 0 scorch, 1 skid, 2 oil */
  add(x: number, W: number, s: number, sz: number, ry: number, color: string, kind = 0, life = 30) { if (this.list.length >= this.mesh.instanceMatrix.count) this.list.shift(); this.list.push({ x, W, s, sz, ry, c: new THREE.Color(color), life, kind }); }
  oilAt(x: number, W: number) { for (const m of this.list) if (m.kind === 2 && Math.abs(m.x - x) < m.s * 0.5 + 0.6 && Math.abs(m.W - W) < m.sz * 0.5 + 1) return true; return false; }
  update(dt: number, odo: number) {
    let n = 0;
    for (let i = this.list.length - 1; i >= 0; i--) { const o = this.list[i]; o.life -= dt; if (o.life <= 0 || o.W < odo - 400) this.list.splice(i, 1); }
    for (const o of this.list) { _o.position.set(o.x, 0.04 + o.kind * 0.005, o.W - odo); _o.rotation.set(0, o.ry, 0); _o.scale.set(o.s, 1, o.sz); _o.updateMatrix(); this.mesh.setMatrixAt(n, _o.matrix); this.mesh.setColorAt(n, o.c); n++; }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  clear() { this.list = []; this.mesh.count = 0; }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); this.mesh.removeFromParent(); }
}

export class Fx {
  readonly debris: Cubes; readonly fire: Cubes; readonly smoke: Cubes; readonly sparks: Cubes;
  readonly tracers: Tracers; readonly rings: Rings; readonly marks: Marks;
  constructor(scene: THREE.Scene, phone: boolean) {
    const k = phone ? 1 : 1.6;
    const box = () => new THREE.BoxGeometry(1, 1, 1);
    const lit = bent(new THREE.MeshLambertMaterial({ color: "#ffffff" }));
    const glow = bent(new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false }));
    this.debris = new Cubes(Math.round(420 * k), lit, box(), 22, true);
    this.fire = new Cubes(Math.round(300 * k), glow, box(), 0, false);
    this.smoke = new Cubes(Math.round(130 * k), lit, box(), 0, false);
    this.sparks = new Cubes(Math.round(300 * k), glow, box(), 16, true);
    this.tracers = new Tracers(90, glow);
    this.rings = new Rings(14);
    this.marks = new Marks(90);
    for (const m of [this.debris.mesh, this.fire.mesh, this.smoke.mesh, this.sparks.mesh, this.tracers.mesh, this.rings.mesh, this.marks.mesh]) scene.add(m);
    this.debris.mesh.castShadow = !phone;
  }
  /** voxel chunks of a colour flying out from a point */
  chunks(x: number, y: number, z: number, n: number, color: string, power: number, size = 0.18, vz = 0) {
    _c.set(color);
    const r = _c.r, g = _c.g, b = _c.b;
    for (let i = 0; i < n; i++) {
      const s = size * (0.5 + Math.random());
      const sh = 0.75 + Math.random() * 0.4;
      this.debris.spawn(x + (Math.random() - 0.5) * 0.4, y + (Math.random() - 0.5) * 0.4, z + (Math.random() - 0.5) * 0.4,
        (Math.random() - 0.5) * power * 1.4, Math.random() * power + power * 0.3, vz + (Math.random() - 0.5) * power, s, 1.6 + Math.random() * 1.8, r * sh, g * sh, b * sh, 0, 0.9);
    }
  }
  /** sparks off a hit */
  spark(x: number, y: number, z: number, n: number, color = "#FFD27A", power = 5, vz = 0) {
    _c.set(color);
    for (let i = 0; i < n; i++) this.sparks.spawn(x, y, z, (Math.random() - 0.5) * power * 2, Math.random() * power, vz + (Math.random() - 0.5) * power * 2, 0.04 + Math.random() * 0.05, 0.18 + Math.random() * 0.25, _c.r, _c.g, _c.b, 0, 2);
  }
  /** an explosion: a fireball of glowing cubes, smoke, sparks, a ring; `big` 1 = a car, 2 = a rig, 3 = a boss */
  blast(x: number, y: number, z: number, big: number, vz = 0) {
    const n = Math.round(16 * big + 8);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, u = Math.random(), sp = (2 + Math.random() * 4) * Math.sqrt(big);
      this.fire.spawn(x + Math.cos(a) * u * big * 0.8, y + Math.random() * big * 0.8, z + Math.sin(a) * u * big * 0.8, Math.cos(a) * sp, 1.5 + Math.random() * 5 * Math.sqrt(big), vz + Math.sin(a) * sp, (0.5 + Math.random() * 0.8) * Math.sqrt(big), 0.6 + Math.random() * 0.5, 1.1, 1, 1, 1, 2.2);
    }
    const ns = Math.round(n * 0.3);
    for (let i = 0; i < ns; i++) this.smoke.spawn(x + (Math.random() - 0.5) * big * 1.6, y + Math.random() * big, z + (Math.random() - 0.5) * big * 1.6, (Math.random() - 0.5) * 3, 2 + Math.random() * 4, vz * 0.5, (0.7 + Math.random() * 0.8) * Math.sqrt(big), 0.9 + Math.random() * 0.8, 0.2, 0.19, 0.2, 2, 1.4);
    this.spark(x, y + 0.5, z, Math.round(14 * big), "#FFC860", 9 * Math.sqrt(big), vz);
    this.rings.add(x, Math.max(0.15, y - 0.5), z, 5 * big, "#FFB060", 0.45 + big * 0.1);
  }
  /** a puff of smoke rising (a burning wreck, an exhaust, a damaged engine) */
  puff(x: number, y: number, z: number, size: number, dark = 0.22, vz = 0) {
    this.smoke.spawn(x + (Math.random() - 0.5) * 0.4, y, z + (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.6, 2.4 + Math.random() * 1.5, vz, size * (0.8 + Math.random() * 0.5), 1 + Math.random() * 0.8, dark, dark * 0.95, dark, 2, 0.8);
  }
  flame(x: number, y: number, z: number, size: number, vz = 0) {
    this.fire.spawn(x + (Math.random() - 0.5) * size, y, z + (Math.random() - 0.5) * size, (Math.random() - 0.5), 1.5 + Math.random() * 2, vz, size * (0.5 + Math.random() * 0.5), 0.35 + Math.random() * 0.3, 1, 1, 1, 1, 1.5);
  }
  update(dt: number, roadV: number, odo: number) {
    this.debris.update(dt, roadV); this.fire.update(dt, roadV); this.smoke.update(dt, roadV); this.sparks.update(dt, roadV);
    this.debris.draw(); this.fire.draw(); this.smoke.draw(); this.sparks.draw();
    this.tracers.update(dt, roadV); this.rings.update(dt, roadV); this.marks.update(dt, odo);
  }
  clear() { this.debris.clear(); this.fire.clear(); this.smoke.clear(); this.sparks.clear(); this.tracers.clear(); this.rings.clear(); this.marks.clear(); }
  dispose() { this.debris.dispose(); this.fire.dispose(); this.smoke.dispose(); this.sparks.dispose(); this.tracers.dispose(); this.rings.dispose(); this.marks.dispose(); }
}
