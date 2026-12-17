// A pool of one painted model drawn as a single instanced mesh: every copy has its own place, turn, scale, body and
// trim colour and effects (hit flash, glow, wind sway and its phase). Only the copies in use are drawn.
import * as THREE from "three";

const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
const tM = new THREE.Matrix4(), tQ = new THREE.Quaternion(), tP = new THREE.Vector3(), tS = new THREE.Vector3(), tE = new THREE.Euler(), tC = new THREE.Color();

export class Pool {
  readonly mesh: THREE.InstancedMesh; readonly cap: number;
  private body: THREE.InstancedBufferAttribute; private trim: THREE.InstancedBufferAttribute; private fx: THREE.InstancedBufferAttribute;
  private free: number[] = []; private used: Uint8Array; private hi = 0; private dirty = false;
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, cap: number, shadow = false) {
    this.cap = cap;
    this.body = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); this.body.setUsage(THREE.DynamicDrawUsage);
    this.trim = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); this.trim.setUsage(THREE.DynamicDrawUsage);
    const fx = new Float32Array(cap * 4); for (let i = 0; i < cap; i++) fx[i * 4 + 1] = 1;
    this.fx = new THREE.InstancedBufferAttribute(fx, 4); this.fx.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("iBody", this.body); geo.setAttribute("iTrim", this.trim); geo.setAttribute("iFx", this.fx);
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.castShadow = shadow; this.mesh.receiveShadow = false;
    this.used = new Uint8Array(cap);
    for (let i = cap - 1; i >= 0; i--) { this.free.push(i); this.mesh.setMatrixAt(i, HIDE); }
    this.mesh.count = 0;
  }
  take(): number { const i = this.free.pop(); if (i === undefined) return -1; this.used[i] = 1; if (i + 1 > this.hi) { this.hi = i + 1; this.mesh.count = this.hi; } return i; }
  put(i: number) {
    if (i < 0 || !this.used[i]) return;
    this.used[i] = 0; this.free.push(i); this.mesh.setMatrixAt(i, HIDE); this.dirty = true;
    if (i + 1 === this.hi) { while (this.hi > 0 && !this.used[this.hi - 1]) this.hi--; this.mesh.count = this.hi; }
  }
  clear() { this.free.length = 0; for (let i = this.cap - 1; i >= 0; i--) { this.free.push(i); this.used[i] = 0; this.mesh.setMatrixAt(i, HIDE); } this.hi = 0; this.mesh.count = 0; this.dirty = true; }
  get inUse() { return this.hi; }
  get room() { return this.free.length; }
  place(i: number, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    if (i < 0) return;
    tQ.setFromEuler(tE.set(rx, ry, rz, "YXZ"));
    tM.compose(tP.set(x, y, z), tQ, tS.set(sx, sy, sz));
    this.mesh.setMatrixAt(i, tM); this.dirty = true;
  }
  placeM(i: number, m: THREE.Matrix4) { if (i < 0) return; this.mesh.setMatrixAt(i, m); this.dirty = true; }
  paint(i: number, body: string | THREE.Color, trim: string | THREE.Color = "#ffffff") {
    if (i < 0) return;
    const b = typeof body === "string" ? tC.set(body) : body; this.body.setXYZ(i, b.r, b.g, b.b);
    const t = typeof trim === "string" ? tC.set(trim) : trim; this.trim.setXYZ(i, t.r, t.g, t.b);
    this.body.needsUpdate = true; this.trim.needsUpdate = true;
  }
  /** x: hit flash 0..1, y: glow strength, z: wind sway, w: sway phase */
  effects(i: number, flash: number, glow = 1, sway = 0, phase = 0) { if (i < 0) return; this.fx.setXYZW(i, flash, glow, sway, phase); this.fx.needsUpdate = true; }
  commit() { if (this.dirty) { this.mesh.instanceMatrix.needsUpdate = true; this.dirty = false; } }
  dispose() { this.mesh.geometry.dispose(); this.mesh.removeFromParent(); }
}
