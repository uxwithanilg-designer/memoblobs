// Throttle Isles — the animation rig for the riders. A body is six instanced parts posed from a few joint angles; the
// rider crouches over the bars, leans into turns, stands on the pegs over jumps, tucks for flips, waves on the finish
// and tumbles off in a crash. Soft blob shadows sit under the bike. Nothing is allocated per frame.
import * as THREE from "three";
import { PART_KEYS, type Parts, type PartKey } from "./models";

export interface Pose {
  x: number; y: number; z: number; yaw: number; s: number;
  /** whole-body tilt: forward (+) / back (−) and to the side */
  pitch: number; roll: number;
  lean: number; headYaw: number; headPitch: number;
  aLx: number; aLz: number; aRx: number; aRz: number; lLx: number; lRx: number;
  /** tint (1 = as modelled; > 1 flashes) */
  r: number; g: number; b: number;
  noHead: boolean;
}
export const newPose = (): Pose => ({ x: 0, y: 0, z: 0, yaw: 0, s: 1, pitch: 0, roll: 0, lean: 0, headYaw: 0, headPitch: 0, aLx: 0, aLz: 0, aRx: 0, aRz: 0, lLx: 0, lRx: 0, r: 1, g: 1, b: 1, noHead: false });

const _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, "YXZ"), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const mRoot = new THREE.Matrix4(), mTorso = new THREE.Matrix4(), mL = new THREE.Matrix4(), mOut = new THREE.Matrix4();
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
const _c = new THREE.Color();

function local(m: THREE.Matrix4, x: number, y: number, z: number, rx: number, ry: number, rz: number) {
  _e.set(rx, ry, rz, "YXZ"); _q.setFromEuler(_e);
  return m.compose(_p.set(x, y, z), _q, _s.set(1, 1, 1));
}

export class RigBatch {
  readonly meshes: Record<PartKey, THREE.InstancedMesh>;
  n = 0;
  /** the last drawn body's right-arm matrix (for a held gun) */
  readonly armR = new THREE.Matrix4();
  readonly armL = new THREE.Matrix4();
  readonly torso = new THREE.Matrix4();
  constructor(readonly parts: Parts, readonly cap: number, mat: THREE.Material, cast = false) {
    const m = {} as Record<PartKey, THREE.InstancedMesh>;
    for (const k of PART_KEYS) {
      const im = new THREE.InstancedMesh(parts[k], mat, cap);
      im.frustumCulled = false; im.castShadow = cast; im.receiveShadow = false;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.setColorAt(0, _c.setRGB(1, 1, 1)); im.instanceColor!.setUsage(THREE.DynamicDrawUsage);
      im.count = 0;
      m[k] = im;
    }
    this.meshes = m;
  }
  begin() { this.n = 0; }
  add(p: Pose) {
    if (this.n >= this.cap) return;
    const i = this.n++, j = this.parts.j, M = this.meshes;
    _e.set(p.pitch, p.yaw, p.roll, "YXZ"); _q.setFromEuler(_e);
    mRoot.compose(_p.set(p.x, p.y, p.z), _q, _s.set(p.s, p.s, p.s));
    _c.setRGB(p.r, p.g, p.b);
    // legs from the hips
    mOut.multiplyMatrices(mRoot, local(mL, -j.hipX, j.hipY, 0, p.lLx, 0, 0)); M.legL.setMatrixAt(i, mOut); M.legL.setColorAt(i, _c);
    mOut.multiplyMatrices(mRoot, local(mL, j.hipX, j.hipY, 0, p.lRx, 0, 0)); M.legR.setMatrixAt(i, mOut); M.legR.setColorAt(i, _c);
    // the torso bends at the hips; head and arms hang off it
    mTorso.multiplyMatrices(mRoot, local(mL, 0, j.hipY, 0, p.lean, 0, 0)); M.torso.setMatrixAt(i, mTorso); M.torso.setColorAt(i, _c);
    if (p.noHead) M.head.setMatrixAt(i, HIDE);
    else { mOut.multiplyMatrices(mTorso, local(mL, 0, j.torsoH, 0, p.headPitch, p.headYaw, 0)); M.head.setMatrixAt(i, mOut); }
    M.head.setColorAt(i, _c);
    mOut.multiplyMatrices(mTorso, local(mL, -j.shX, j.shY, 0, p.aLx, 0, p.aLz)); M.armL.setMatrixAt(i, mOut); M.armL.setColorAt(i, _c);
    this.armL.copy(mOut);
    mOut.multiplyMatrices(mTorso, local(mL, j.shX, j.shY, 0, p.aRx, 0, -p.aRz)); M.armR.setMatrixAt(i, mOut); M.armR.setColorAt(i, _c);
    this.armR.copy(mOut); this.torso.copy(mTorso);
  }
  end() {
    for (const k of PART_KEYS) {
      const m = this.meshes[k];
      m.count = this.n; m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
  addTo(o: THREE.Object3D) { for (const k of PART_KEYS) o.add(this.meshes[k]); }
  dispose() { for (const k of PART_KEYS) { const m = this.meshes[k]; m.geometry.dispose(); m.dispose(); m.removeFromParent(); } }
}

// ------------------------------------------------------------------ poses
export function poseReset(p: Pose) {
  p.pitch = 0; p.roll = 0; p.lean = 0; p.headYaw = 0; p.headPitch = 0; p.aLx = 0; p.aLz = 0.06; p.aRx = 0; p.aRz = 0.06; p.lLx = 0; p.lRx = 0;
  p.r = 1; p.g = 1; p.b = 1; p.noHead = false;
}
/** seated on the bike: crouched over the bars, leaning into the turn (steer −1..1), `tuck` 0..1 lower for speed */
export function poseRide(p: Pose, steer: number, tuck: number, bump: number) {
  p.lean = 0.48 + tuck * 0.32; p.headPitch = -0.38 - tuck * 0.3; p.headYaw = -steer * 0.25;
  p.aLx = -1.32 - tuck * 0.22; p.aRx = -1.32 - tuck * 0.22; p.aLz = 0.06; p.aRz = 0.06;
  p.lLx = -0.62; p.lRx = -0.62;
  p.roll += -steer * 0.12; p.y += bump * 0.04;
}
/** standing on the pegs (over a jump, on landings) */
export function poseStand(p: Pose, k: number) {
  p.y += 0.28 * k; p.lean = 0.62 + 0.1 * k; p.lLx = -0.62 + 0.5 * k; p.lRx = -0.62 + 0.5 * k; p.aLx = -1.1; p.aRx = -1.1; p.headPitch = -0.5;
}
/** style in the air while a trick spins: 0 = tuck, 1 = superman (legs out behind), 2 = no-hander (arms wide), 3 = heel clicker */
export function poseTrick(p: Pose, style: number, k: number) {
  if (style === 1) { p.lLx = -0.62 + 2.2 * k; p.lRx = -0.62 + 2.1 * k; p.lean = 0.48 + 0.9 * k; p.y += 0.3 * k; }
  else if (style === 2) { p.aLx = -1.32 + 1.0 * k; p.aRx = -1.32 + 1.0 * k; p.aLz = 0.06 + 1.5 * k; p.aRz = 0.06 + 1.5 * k; p.lean = 0.48 - 0.4 * k; }
  else if (style === 3) { p.lLx = -0.62 - 0.9 * k; p.lRx = -0.62 - 0.9 * k; p.y += 0.2 * k; }
  else { p.lean = 0.48 + 0.45 * k; p.lLx = -0.62 - 0.5 * k; p.lRx = -0.62 - 0.5 * k; }
}
/** waving from the bike on the finish */
export function poseWave(p: Pose, t: number) {
  p.aRx = -2.9 + Math.sin(t * 9) * 0.3; p.aRz = 0.35; p.lean = 0.2; p.headPitch = -0.1; p.headYaw = 0.3;
}
/** thrown off in a crash: arms and legs flailing (t seconds since) */
export function poseTumble(p: Pose, t: number) {
  const s = Math.sin(t * 13), c = Math.cos(t * 11);
  p.aLx = -2 + s * 1.2; p.aRx = -1 - c * 1.3; p.aLz = 0.8 + c * 0.4; p.aRz = 0.9 + s * 0.4; p.lLx = s * 0.9; p.lRx = -c * 0.9; p.lean = 0.3 + s * 0.3;
}

// ------------------------------------------------------------------ soft blob shadows
function blobTex() {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const x = c.getContext("2d")!, g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, "rgba(0,0,0,0.55)"); g.addColorStop(0.6, "rgba(0,0,0,0.25)"); g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export class Blobs {
  readonly mesh: THREE.InstancedMesh; private n = 0;
  constructor(cap: number) {
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
    const m = new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, toneMapped: false });
    m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2;
    this.mesh = new THREE.InstancedMesh(g, m, cap); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.count = 0;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  begin() { this.n = 0; }
  add(x: number, z: number, r: number, y = 0.02) {
    if (this.n >= this.mesh.instanceMatrix.count) return;
    mOut.makeScale(r * 2, 1, r * 2); mOut.setPosition(x, y, z);
    this.mesh.setMatrixAt(this.n++, mOut);
  }
  end() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; }
  dispose() { this.mesh.geometry.dispose(); const m = this.mesh.material as THREE.MeshBasicMaterial; m.map?.dispose(); m.dispose(); this.mesh.dispose(); this.mesh.removeFromParent(); }
}
