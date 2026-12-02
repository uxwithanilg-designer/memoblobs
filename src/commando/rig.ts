// Cubeland Commando — the animation rig. A body is drawn as six instanced parts (one InstancedMesh per part per
// look), posed from a few joint angles: the whole body's position, heading, tilt and size, the torso's lean, the head's
// turn, each arm's swing and spread and each leg's swing. Walk, run, shamble, scuttle, hop, flap, waddle, claw, flinch, aim, jump,
// cheer and fall are all just poses of those numbers (below), computed per character per frame with reused scratch
// matrices — nothing is allocated while the game runs. Soft blob shadows sit under everyone.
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
/** a hero running / walking (phase in radians, k = 0 idle … 1 full run), arms free */
export function poseRun(p: Pose, ph: number, k: number) {
  const s = Math.sin(ph), c = Math.cos(ph);
  p.lLx = s * 0.85 * k; p.lRx = -s * 0.85 * k;
  p.aLx = -s * 0.8 * k; p.aRx = s * 0.8 * k;
  p.lean = 0.12 * k; p.y += Math.abs(c) * 0.08 * k;
  p.aLz = 0.08; p.aRz = 0.08;
}
/** holding a gun up to aim (pitch: up +), legs keep running */
export function poseAim(p: Pose, pitch: number, dual: boolean, recoil: number) {
  p.aRx = -Math.PI / 2 - pitch * 0.9 + recoil * 0.25; p.aRz = 0.04;
  if (dual) { p.aLx = p.aRx; p.aLz = 0.04; }
  else { p.aLx = -Math.PI / 2 - pitch * 0.85 + 0.3 + recoil * 0.2; p.aLz = -0.62; }
  p.headPitch = -pitch * 0.5;
}
export function poseJump(p: Pose, vy: number) {
  const k = Math.max(-1, Math.min(1, vy / 8));
  p.lLx = -0.6 + k * 0.2; p.lRx = 0.4 - k * 0.3;
}
export function poseCheer(p: Pose, t: number) {
  p.aLx = -2.8 + Math.sin(t * 9) * 0.25; p.aRx = -2.8 - Math.sin(t * 9) * 0.25; p.aLz = 0.3; p.aRz = 0.3; p.y += Math.abs(Math.sin(t * 6)) * 0.25;
}
/** a zombie shambling (arms out front, a limp and a sway), k = speed factor */
export function poseShamble(p: Pose, ph: number, k: number, seed: number) {
  const s = Math.sin(ph), limp = seed > 0.5 ? 1.2 : 0.8;
  p.lLx = s * 0.55 * k * limp; p.lRx = -s * 0.55 * k / limp;
  p.aLx = -1.35 + Math.sin(ph * 0.5 + seed * 6) * 0.15; p.aRx = -1.5 + Math.cos(ph * 0.5 + seed * 5) * 0.15;
  p.aLz = 0.12; p.aRz = 0.05 + seed * 0.2;
  p.roll = Math.sin(ph) * 0.07; p.lean = 0.16 + seed * 0.12;
  p.headYaw = Math.sin(ph * 0.25 + seed * 9) * 0.3; p.headPitch = 0.15 + seed * 0.2; p.y += Math.abs(Math.cos(ph)) * 0.05;
}
/** a runner sprinting: leaning in, arms pumping wild */
export function poseSprint(p: Pose, ph: number) {
  const s = Math.sin(ph);
  p.lLx = s * 1.05; p.lRx = -s * 1.05; p.aLx = -s * 1.1 - 0.4; p.aRx = s * 1.1 - 0.4; p.aLz = 0.3; p.aRz = 0.3;
  p.lean = 0.5; p.headPitch = -0.35; p.y += Math.abs(Math.cos(ph)) * 0.12;
}
/** a crawler dragging itself along the ground */
export function poseCrawl(p: Pose, ph: number) {
  const s = Math.sin(ph);
  p.pitch = 1.35; p.y += 0.28;
  p.aLx = -2.2 + s * 0.6; p.aRx = -2.2 - s * 0.6; p.aLz = 0.35; p.aRz = 0.35;
  p.lLx = -0.2 + s * 0.15; p.lRx = -0.2 - s * 0.15; p.headPitch = -1.0;
}
/** claw swipe: t 0..1 through the attack */
export function poseClaw(p: Pose, t: number, crawl: boolean) {
  const k = Math.sin(Math.min(1, t) * Math.PI);
  if (crawl) { p.aRx = -2.6 + k * 1.2; return; }
  p.aRx = -2.4 + k * 1.9; p.aLx = -1.2 - k * 0.6; p.lean += k * 0.35; p.headPitch = -0.2 + k * 0.4;
}
/** a hit makes them rock back */
export function poseFlinch(p: Pose, k: number) { p.lean -= k * 0.45; p.headPitch -= k * 0.5; p.aLx += k * 0.5; p.aRx += k * 0.5; }
/** falling down dead: t seconds since death; back (-1) or front (+1) */
export function poseDie(p: Pose, t: number, dir: number) {
  const k = Math.min(1, t / 0.55), e = 1 - (1 - k) * (1 - k);
  p.pitch = dir * e * 1.5; p.y += Math.sin(k * Math.PI) * 0.25 - (t > 1.4 ? (t - 1.4) * 0.9 : 0);
  p.aLx = -0.6 - e * 2; p.aRx = -0.3 - e * 2.4; p.aLz = 0.6 * e; p.aRz = 0.8 * e; p.lLx = e * 0.4; p.lRx = -e * 0.2;
}
/** clawing up out of the ground (t 0..1) */
export function poseRise(p: Pose, t: number) {
  const k = Math.min(1, t);
  p.y -= (1 - k) * 2.1; p.aLx = -2.8 + k * 1.4; p.aRx = -2.6 + k * 1.1; p.lean = 0.4 * (1 - k);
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

// ------------------------------------------------------------------ the Legion's own gaits
/** a spider scuttling: the four leg pairs (arms = front pairs, legs = back pairs) swing in turn */
export function poseScuttle(p: Pose, ph: number, k: number) {
  const s = Math.sin(ph * 1.6), c = Math.cos(ph * 1.6);
  p.aLx = s * 0.5 * k; p.aRx = -s * 0.5 * k; p.lLx = -s * 0.5 * k; p.lRx = s * 0.5 * k;
  p.aLz = 0; p.aRz = 0; p.y += Math.abs(c) * 0.06 * k; p.roll = s * 0.04 * k;
}
/** a slime cube hopping: up, a lean into the hop, a squash on landing (tilt) */
export function poseHop(p: Pose, ph: number, k: number) {
  const s = Math.sin(ph * 0.8);
  p.y += Math.max(0, s) * 0.9 * k; p.pitch = Math.max(-0.2, Math.min(0.2, Math.cos(ph * 0.8) * 0.2 * k)); p.roll = Math.sin(ph * 0.4) * 0.05;
}
/** a flyer: wings flapping (arms rotate about z), a bob, legs tucked */
export function poseFlap(p: Pose, t: number, fast: number) {
  const f = Math.sin(t * (9 + fast * 6));
  p.aLz = f * 0.85; p.aRz = f * 0.85; p.aLx = 0; p.aRx = 0; p.y += f * 0.12; p.lLx = 0.5; p.lRx = 0.5; p.pitch = 0.15;
}
/** a short thing waddling side to side */
export function poseWaddle(p: Pose, ph: number, k: number) {
  const s = Math.sin(ph);
  p.lLx = s * 0.7 * k; p.lRx = -s * 0.7 * k; p.roll = s * 0.12 * k; p.aLx = -0.3 + s * 0.4 * k; p.aRx = -0.3 - s * 0.4 * k; p.aLz = 0.35; p.aRz = 0.35; p.y += Math.abs(Math.cos(ph)) * 0.08 * k;
}
/** a caster raising its staff (t 0..1) */
export function poseCast(p: Pose, t: number) {
  const k = Math.sin(Math.min(1, t) * Math.PI);
  p.aRx = -1.2 - k * 1.6; p.aLx = -0.8 - k * 1.2; p.aLz = 0.3 + k * 0.3; p.headPitch = -0.3 * k; p.lean = -0.15 * k;
}
