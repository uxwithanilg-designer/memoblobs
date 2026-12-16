// Cliffhanger Coach's riders: one instanced mesh for everyone — the people waiting at the stops, walking to the door and
// hopping up to their seats, riding on the open deck, getting off and cheering, and flying off the coach when a bend,
// a hard brake, a crash or a jump is too much for them. Seated riders hang on a spring: the coach's turns, braking and
// bumps push them about; past a point they stand up and wave their arms, past their grip they're thrown overboard.
import * as THREE from "three";
import { riderGeometry, RIDER } from "./models";
import { riderMat, type Shared } from "./mat";
import { RIDER_TYPES, SKIN } from "./regions";
import { clamp, pick } from "./rng";
import type { Rider } from "./types";

const tM = new THREE.Matrix4(), tM2 = new THREE.Matrix4(), tQ = new THREE.Quaternion(), tE = new THREE.Euler(), tP = new THREE.Vector3(), tS = new THREE.Vector3(1, 1, 1), tV = new THREE.Vector3();
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
const ACC = ["#ff5a6a", "#ffd23a", "#3ad8ff", "#7aff6a", "#c07aff", "#ff8a3a", "#ffffff", "#ff6ad8"];

export class Riders {
  readonly mesh: THREE.InstancedMesh; readonly list: Rider[] = []; readonly cap: number;
  /** colours packed as 24-bit sRGB numbers (WebGL allows only 16 vertex inputs): skin / top / bottom / hat, and the accent */
  private aCol: THREE.InstancedBufferAttribute; private aAcc: THREE.InstancedBufferAttribute;
  private aStyle: THREE.InstancedBufferAttribute; private aPose: THREE.InstancedBufferAttribute; private aPose2: THREE.InstancedBufferAttribute;
  private free: number[] = []; private hi = 0;
  constructor(parent: THREE.Object3D, S: Shared, low: boolean, cap = 80) {
    this.cap = cap;
    const g = riderGeometry(low);
    const A = (n: number, fill = 0) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * n).fill(fill), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    // the part and colour-slot ids ride in the vertex colour (x = part, y = slot), so the shader needs no extra inputs for them
    const P = g.getAttribute("aPart"), Sl = g.getAttribute("aSlot"), col = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) { col[i * 3] = P.getX(i); col[i * 3 + 1] = Sl.getX(i); }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.deleteAttribute("aPart"); g.deleteAttribute("aSlot");
    this.aCol = A(4, 0xffffff); this.aAcc = A(1, 0xffffff); this.aStyle = A(4); this.aPose = A(4); this.aPose2 = A(4);
    g.setAttribute("iCol", this.aCol); g.setAttribute("iAcc", this.aAcc);
    g.setAttribute("iStyle", this.aStyle); g.setAttribute("iPose", this.aPose); g.setAttribute("iPose2", this.aPose2);
    this.mesh = new THREE.InstancedMesh(g, riderMat(S), cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.castShadow = false;
    for (let i = cap - 1; i >= 0; i--) { this.free.push(i); this.mesh.setMatrixAt(i, HIDE); }
    this.mesh.count = 0;
    parent.add(this.mesh);
    for (let i = 0; i < cap; i++) this.list.push(blank(i));
  }
  /** a new rider of a type (region pick), standing at a world point */
  spawn(type: number, x: number, y: number, z: number, face: number, R: () => number): Rider | null {
    const slot = this.free.pop(); if (slot === undefined) return null;
    const r = this.list.find((q) => !q.on); if (!r) { this.free.push(slot); return null; }
    const T = RIDER_TYPES[type];
    Object.assign(r, { on: true, type, st: "wait", seat: -1, dest: -1, vip: T.name === "Royal", fare: T.fare, worst: 0, grip: T.grip * (0.82 + R() * 0.4), slot, ox: 0, oz: 0, oy: 0, vx: 0, vz: 0, vy: 0, stress: 0, x, y, z, wx: 0, wy: 0, wz: 0, yaw: face, spin: 0, roll: 0, t: R() * 10, delay: 0, stop: -1, road: false, face, mood: 0, whoaT: 0 });
    r.skin.set(pick(R, SKIN)); r.top.set(pick(R, T.top)); r.bot.set(pick(R, T.bottom)); r.hat.set(pick(R, T.hatColor)); r.acc.set(pick(R, ACC));
    r.style[0] = T.hat; r.style[1] = 0; r.style[2] = 0; r.style[3] = (T.pack ? 1 : 0) + (T.scarf ? 2 : 0);
    const s = slot;
    this.aCol.setXYZW(s, r.skin.getHex(), r.top.getHex(), r.bot.getHex(), r.hat.getHex()); this.aAcc.setX(s, r.acc.getHex());
    this.aCol.needsUpdate = true; this.aAcc.needsUpdate = true;
    if (s + 1 > this.hi) { this.hi = s + 1; this.mesh.count = this.hi; }
    return r;
  }
  remove(r: Rider) {
    if (!r.on) return;
    r.on = false; this.mesh.setMatrixAt(r.slot, HIDE); this.free.push(r.slot);
    if (r.slot + 1 === this.hi) { while (this.hi > 0 && !this.list.some((q) => q.on && q.slot === this.hi - 1)) this.hi--; this.mesh.count = this.hi; }
    r.slot = -1;
  }
  clear() { for (const r of this.list) if (r.on) this.remove(r); this.hi = 0; this.mesh.count = 0; this.free.length = 0; for (let i = this.cap - 1; i >= 0; i--) { this.free.push(i); this.mesh.setMatrixAt(i, HIDE); } this.mesh.instanceMatrix.needsUpdate = true; }
  /** move everything (the world's origin moved) */
  shift(dx: number, dz: number) { for (const r of this.list) if (r.on) { r.x -= dx; r.z -= dz; r.sx -= dx; r.sz -= dz; r.ex -= dx; r.ez -= dz; } }
  /** draw one rider: world placement or seated on the coach (coach matrix), with a pose */
  drawWorld(r: Rider, ry: number, rx = 0, rz = 0, lift = 0) {
    tQ.setFromEuler(tE.set(rx, ry, rz, "YXZ")); tM.compose(tP.set(r.x, r.y + lift, r.z), tQ, tS); this.mesh.setMatrixAt(r.slot, tM);
  }
  drawSeated(r: Rider, coachM: THREE.Matrix4, lx: number, ly: number, lz: number, roll: number, pitch: number) {
    tQ.setFromEuler(tE.set(pitch, 0, roll, "YXZ")); tM2.compose(tP.set(lx, ly, lz), tQ, tS);
    tM.multiplyMatrices(coachM, tM2); this.mesh.setMatrixAt(r.slot, tM);
    tV.set(0, 0, 0).applyMatrix4(tM); r.x = tV.x; r.y = tV.y; r.z = tV.z;
  }
  /** limbs: arm forward/out (each), legs, head tilt and turn; face: eyes and mouth */
  pose(r: Rider, aLx: number, aLz: number, aRx: number, aRz: number, legL: number, legR: number, tilt: number, turn: number, eyes: number, mouth: number) {
    const s = r.slot;
    this.aPose.setXYZW(s, aLx, aLz, aRx, aRz); this.aPose2.setXYZW(s, legL, legR, tilt, turn);
    this.aStyle.setXYZW(s, r.style[0], eyes, mouth, r.style[3]);
  }
  commit() {
    this.mesh.instanceMatrix.needsUpdate = true;
    this.aPose.needsUpdate = true; this.aPose2.needsUpdate = true; this.aStyle.needsUpdate = true;
  }
  get seated() { let n = 0; for (const r of this.list) if (r.on && (r.st === "seat" || r.st === "board")) n++; return n; }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.removeFromParent(); }
}
function blank(id: number): Rider {
  return {
    on: false, id, type: 0, st: "wait", seat: -1, dest: -1, vip: false, fare: 1, worst: 0, grip: 1, slot: -1, ox: 0, oz: 0, oy: 0, vx: 0, vz: 0, vy: 0, stress: 0,
    x: 0, y: 0, z: 0, wx: 0, wy: 0, wz: 0, yaw: 0, spin: 0, roll: 0, t: 0, delay: 0, sx: 0, sy: 0, sz: 0, ex: 0, ey: 0, ez: 0, stop: -1, road: false, face: 0, mood: 0, whoaT: 0,
    skin: new THREE.Color(), top: new THREE.Color(), bot: new THREE.Color(), hat: new THREE.Color(), acc: new THREE.Color(), style: [0, 0, 0, 0],
  };
}
/** the seated rider's spring: felt sideways / forward / up pushes (m/s²) in, offset out; returns how close to flying off (1 = gone) */
export function riderSpring(r: Rider, dt: number, aSide: number, aFwd: number, aUp: number, grip: number) {
  const K = 30, Cd = 7.2, Ky = 60, Cy = 9, M = 1.8;
  r.vx += (-K * r.ox - Cd * r.vx + aSide * M) * dt; r.vz += (-K * r.oz - Cd * r.vz + aFwd * M) * dt; r.vy += (-Ky * r.oy - Cy * r.vy + aUp) * dt;
  r.ox += r.vx * dt; r.oz += r.vz * dt; r.oy += r.vy * dt;
  if (r.oy < -0.05) { r.oy = -0.05; if (r.vy < 0) r.vy *= -0.2; }
  const lim = 0.45 * grip * r.grip;
  r.stress = clamp(Math.max(Math.sqrt(r.ox * r.ox + r.oz * r.oz) / lim, r.oy / (0.75 * grip * r.grip)), 0, 2);
  if (r.stress > r.worst) r.worst = r.stress;
  return r.stress;
}
export const SEAT_DROP = RIDER.hipY - 0.05;
