// Instancing and collisions. Every model draws as one instanced mesh (a Batch) holding all its copies with their own
// colours and animation state; static scenery is written once per stage, moving things (villagers, raccoons, pickups,
// critters) take and give back slots each frame without allocating. A grid of circles keeps the hero and every walker
// out of trees, rocks, houses, towers and cages.
import * as THREE from "three";
import { MODELS, type ModelDef } from "./models";
import { worldMat, type WorldUniforms } from "./mat";

const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
const tM = new THREE.Matrix4(), tQ = new THREE.Quaternion(), tV = new THREE.Vector3(), tS = new THREE.Vector3(), tE = new THREE.Euler(), tC = new THREE.Color();

export class Batch {
  readonly mesh: THREE.InstancedMesh; readonly def: ModelDef; readonly cap: number; n = 0; private free: number[] = [];
  private iA: THREE.InstancedBufferAttribute; private iB: THREE.InstancedBufferAttribute; private iC: THREE.InstancedBufferAttribute; readonly anim: THREE.InstancedBufferAttribute;
  dirtyM = false; dirtyC = false; dirtyA = false;
  constructor(scene: THREE.Scene, readonly id: string, cap: number, mat: THREE.Material, shadows: boolean) {
    this.def = MODELS[id]; this.cap = cap;
    const g = this.def.build();
    this.iA = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); this.iB = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
    this.iC = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); this.anim = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    g.setAttribute("iA", this.iA); g.setAttribute("iB", this.iB); g.setAttribute("iC", this.iC); g.setAttribute("iAnim", this.anim);
    this.mesh = new THREE.InstancedMesh(g, mat, cap);
    this.mesh.count = 0; this.mesh.frustumCulled = false;
    const big = this.def.cat === "tree" || this.def.cat === "house" || this.def.cat === "junk" || this.def.cat === "special" || this.def.cat === "raccoon" || this.def.cat === "vehicle" || this.def.cat === "villager";
    this.mesh.castShadow = shadows && big; this.mesh.receiveShadow = false;
    scene.add(this.mesh);
  }
  reset() { this.n = 0; this.free.length = 0; this.mesh.count = 0; }
  /** a new copy; returns its slot */
  add(x: number, y: number, z: number, ry = 0, s = 1, a?: string | THREE.Color, b?: string | THREE.Color, c?: string | THREE.Color, sy = s): number {
    const i = this.free.length ? this.free.pop()! : this.n++;
    if (i >= this.cap) { this.n = this.cap; return -1; }
    this.place(i, x, y, z, ry, s, sy);
    this.color(i, a, b, c);
    this.anim.setXYZW(i, Math.random() * 6.28, 0, 0, 0); this.dirtyA = true;
    if (this.mesh.count < this.n) this.mesh.count = this.n;
    return i;
  }
  place(i: number, x: number, y: number, z: number, ry = 0, s = 1, sy = s, rx = 0, rz = 0) {
    if (i < 0) return;
    tQ.setFromEuler(tE.set(rx, ry, rz, "YXZ"));
    tM.compose(tV.set(x, y, z), tQ, tS.set(s, sy, s));
    this.mesh.setMatrixAt(i, tM); this.dirtyM = true;
  }
  placeM(i: number, m: THREE.Matrix4) { if (i < 0) return; this.mesh.setMatrixAt(i, m); this.dirtyM = true; }
  color(i: number, a?: string | THREE.Color, b?: string | THREE.Color, c?: string | THREE.Color) {
    if (i < 0) return;
    if (a !== undefined) { tC.set(a as THREE.ColorRepresentation); this.iA.setXYZ(i, tC.r, tC.g, tC.b); }
    if (b !== undefined) { tC.set(b as THREE.ColorRepresentation); this.iB.setXYZ(i, tC.r, tC.g, tC.b); }
    if (c !== undefined) { tC.set(c as THREE.ColorRepresentation); this.iC.setXYZ(i, tC.r, tC.g, tC.b); }
    this.dirtyC = true;
  }
  setAnim(i: number, phase: number, walk: number, arms: number, flash: number) { if (i < 0) return; this.anim.setXYZW(i, phase, walk, arms, flash); this.dirtyA = true; }
  remove(i: number) { if (i < 0) return; this.mesh.setMatrixAt(i, HIDE); this.free.push(i); this.dirtyM = true; }
  flush() {
    if (this.dirtyM) { this.mesh.instanceMatrix.needsUpdate = true; this.dirtyM = false; }
    if (this.dirtyC) { this.iA.needsUpdate = true; this.iB.needsUpdate = true; this.iC.needsUpdate = true; this.dirtyC = false; }
    if (this.dirtyA) { this.anim.needsUpdate = true; this.dirtyA = false; }
  }
  dispose(scene: THREE.Scene) { scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.dispose(); }
}

export interface Col { x: number; z: number; r: number; h: number; on: boolean; tag: number }
const CELL = 8, CELLS = 44, OFF = (CELLS * CELL) / 2;

export class World {
  private batches = new Map<string, Batch>(); private mats = new Map<string, THREE.Material>();
  cols: Col[] = []; private grid: number[][] = Array.from({ length: CELLS * CELLS }, () => []);
  constructor(private scene: THREE.Scene, private u: WorldUniforms, private shadows: boolean) {}
  private matFor(d: ModelDef) {
    const gloom = d.cat !== "raccoon" && d.cat !== "villager" && d.cat !== "vehicle" && d.cat !== "pickup" && d.cat !== "item" && d.cat !== "critter" && d.cat !== "course";
    const key = `${d.anim ? 1 : 0}${d.sway ? 1 : 0}${gloom ? 1 : 0}${d.glossy ? 1 : 0}`;
    let m = this.mats.get(key);
    if (!m) { m = worldMat(this.u, { anim: d.anim, sway: d.sway, gloom, glossy: d.glossy }); this.mats.set(key, m); }
    return m;
  }
  /** the batch for a model, made on first use with room for `cap` copies */
  batch(id: string, cap = 64): Batch {
    let b = this.batches.get(id);
    if (b && b.cap >= cap) return b;
    if (b) { b.dispose(this.scene); }
    b = new Batch(this.scene, id, cap, this.matFor(MODELS[id]), this.shadows);
    this.batches.set(id, b);
    return b;
  }
  get(id: string) { return this.batches.get(id); }
  reset() { for (const b of this.batches.values()) b.reset(); this.cols.length = 0; for (const c of this.grid) c.length = 0; }
  flush() { for (const b of this.batches.values()) b.flush(); }
  // ---------------------------------------------------------------- collisions
  addCol(x: number, z: number, r: number, h = 3, tag = 0): number {
    const i = this.cols.length; this.cols.push({ x, z, r, h, on: true, tag });
    const x0 = Math.floor((x - r + OFF) / CELL), x1 = Math.floor((x + r + OFF) / CELL), z0 = Math.floor((z - r + OFF) / CELL), z1 = Math.floor((z + r + OFF) / CELL);
    for (let gz = Math.max(0, z0); gz <= Math.min(CELLS - 1, z1); gz++) for (let gx = Math.max(0, x0); gx <= Math.min(CELLS - 1, x1); gx++) this.grid[gz * CELLS + gx].push(i);
    return i;
  }
  /** push a circle at (p.x, p.z) of radius r out of every collider it overlaps (ignores colliders lower than feet) */
  pushOut(p: { x: number; z: number }, r: number, feet = -99): boolean {
    const gx = Math.floor((p.x + OFF) / CELL), gz = Math.floor((p.z + OFF) / CELL);
    if (gx < 0 || gz < 0 || gx >= CELLS || gz >= CELLS) return false;
    const list = this.grid[gz * CELLS + gx]; let hit = false;
    for (let k = 0; k < list.length; k++) {
      const c = this.cols[list[k]]; if (!c.on || c.h < feet) continue;
      const dx = p.x - c.x, dz = p.z - c.z, d2 = dx * dx + dz * dz, rr = c.r + r;
      if (d2 < rr * rr) { const d = Math.sqrt(d2) || 0.001; p.x = c.x + (dx / d) * rr; p.z = c.z + (dz / d) * rr; hit = true; }
    }
    return hit;
  }
  /** is a spot free of colliders (with a margin)? */
  free(x: number, z: number, r: number): boolean {
    const gx = Math.floor((x + OFF) / CELL), gz = Math.floor((z + OFF) / CELL);
    if (gx < 0 || gz < 0 || gx >= CELLS || gz >= CELLS) return false;
    for (let oz = -1; oz <= 1; oz++) for (let ox = -1; ox <= 1; ox++) {
      const cx = gx + ox, cz = gz + oz; if (cx < 0 || cz < 0 || cx >= CELLS || cz >= CELLS) continue;
      for (const k of this.grid[cz * CELLS + cx]) { const c = this.cols[k]; if (c.on && (x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + r) ** 2) return false; }
    }
    return true;
  }
  dispose() { for (const b of this.batches.values()) b.dispose(this.scene); this.batches.clear(); for (const m of this.mats.values()) m.dispose(); this.mats.clear(); }
}
