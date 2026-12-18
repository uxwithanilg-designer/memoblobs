// Brinefire Corsairs' instanced drawing: one InstancedMesh per model, filled every frame from reused scratch matrices.
// A livered batch carries two colours per instance (hull and trim, sail and stripe, skin and belly) and a ghost amount.
// A ship batch is a hull batch and a sail batch moved together.
import * as THREE from "three";

const _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, "YXZ"), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
export const M = new THREE.Matrix4();

export class Batch {
  readonly mesh: THREE.InstancedMesh; n = 0; readonly cap: number;
  private iA: THREE.InstancedBufferAttribute | null = null; private iB: THREE.InstancedBufferAttribute | null = null; private iG: THREE.InstancedBufferAttribute | null = null;
  constructor(g: THREE.BufferGeometry, mat: THREE.Material, cap: number, parent: THREE.Object3D, livered = false) {
    this.cap = cap;
    if (livered) {
      this.iA = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); this.iB = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); this.iG = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
      for (const a of [this.iA, this.iB, this.iG]) a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute("iA", this.iA); g.setAttribute("iB", this.iB); g.setAttribute("iG", this.iG);
    }
    this.mesh = new THREE.InstancedMesh(g, mat, cap); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.visible = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.setColorAt(0, _c.setRGB(1, 1, 1)); this.mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    parent.add(this.mesh);
  }
  begin() { this.n = 0; }
  addM(m: THREE.Matrix4, a?: THREE.Color, b?: THREE.Color, ghost = 0, r = 1, g = 1, bl = 1) {
    if (this.n >= this.cap) return -1;
    const i = this.n++;
    this.mesh.setMatrixAt(i, m); this.mesh.setColorAt(i, _c.setRGB(r, g, bl));
    if (this.iA && a) this.iA.setXYZ(i, a.r, a.g, a.b);
    if (this.iB && b) this.iB.setXYZ(i, b.r, b.g, b.b);
    if (this.iG) this.iG.setX(i, ghost);
    return i;
  }
  add(x: number, y: number, z: number, s = 1, yaw = 0, pitch = 0, roll = 0, a?: THREE.Color, b?: THREE.Color, ghost = 0, r = 1, g = 1, bl = 1, sy = s) {
    _e.set(pitch, yaw, roll, "YXZ"); _q.setFromEuler(_e); M.compose(_p.set(x, y, z), _q, _s.set(s, sy, s));
    return this.addM(M, a, b, ghost, r, g, bl);
  }
  end() {
    this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true;
    if (this.iA) { this.iA.needsUpdate = true; this.iB!.needsUpdate = true; this.iG!.needsUpdate = true; }
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.dispose(); this.mesh.removeFromParent(); }
}

/** a ship: its hull and its sails, posed by one matrix */
export class ShipBatch {
  readonly body: Batch; readonly sails: Batch;
  constructor(body: THREE.BufferGeometry, sails: THREE.BufferGeometry, hullMat: THREE.Material, sailMat: THREE.Material, cap: number, parent: THREE.Object3D) {
    this.body = new Batch(body, hullMat, cap, parent, true); this.sails = new Batch(sails, sailMat, cap, parent, true);
  }
  begin() { this.body.begin(); this.sails.begin(); }
  add(m: THREE.Matrix4, hull: THREE.Color, trim: THREE.Color, sail: THREE.Color, sail2: THREE.Color, ghost = 0, flash = 1) {
    this.body.addM(m, hull, trim, ghost, flash, flash, flash); this.sails.addM(m, sail, sail2, ghost, flash, flash, flash);
  }
  end() { this.body.end(); this.sails.end(); }
  dispose() { this.body.dispose(); this.sails.dispose(); }
}

/** the pose matrix of a ship: where it floats, its heading, the pitch and roll the waves and turns give it, and how deep it sits */
export function shipMatrix(out: THREE.Matrix4, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, s = 1) {
  _e.set(pitch, yaw, roll, "YXZ"); _q.setFromEuler(_e); return out.compose(_p.set(x, y, z), _q, _s.set(s, s, s));
}
const _l = new THREE.Matrix4();
/** a part placed at (x, y, z) in a ship's frame, turned by yaw */
export function partMatrix(out: THREE.Matrix4, ship: THREE.Matrix4, x: number, y: number, z: number, yaw = 0, s = 1) {
  _e.set(0, yaw, 0, "YXZ"); _q.setFromEuler(_e); _l.compose(_p.set(x, y, z), _q, _s.set(s, s, s)); return out.multiplyMatrices(ship, _l);
}
