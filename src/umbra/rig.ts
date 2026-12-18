// Umbra Legion's animation rig. Every soldier, monster, boss and the Umbra Knight is drawn as up to seven instanced
// parts (body, head, two arms, two legs, one extra) posed every frame from a few joint angles: where it stands and
// faces, its lean and roll, the head's turn, each arm's raise / sweep / spread, each leg's swing, the extra's sway.
// Walking, charging, swinging, slamming, shooting, casting, flinching, dying and rising from the ground are all poses
// of those numbers, worked out with reused scratch matrices. Each instance carries its own two faction colours, a
// tint (white flash on a hit, ice blue when frozen) and a shadow amount: a risen shadow soldier sinks to violet-black
// with a glowing purple rim, so one instanced mesh draws both armies.
import * as THREE from "three";
import { SLOTS, type Build, type Slot } from "./models";

export interface Pose {
  x: number; y: number; z: number; yaw: number; s: number; sy: number;
  lean: number; roll: number; headYaw: number; headPitch: number;
  aLx: number; aLy: number; aLz: number; aRx: number; aRy: number; aRz: number; lL: number; lR: number; ex: number; wx: number;
  r: number; g: number; b: number;
}
export const newPose = (): Pose => ({ x: 0, y: 0, z: 0, yaw: 0, s: 1, sy: 1, lean: 0, roll: 0, headYaw: 0, headPitch: 0, aLx: 0, aLy: 0, aLz: 0.12, aRx: 0, aRy: 0, aRz: 0.12, lL: 0, lR: 0, ex: 0, wx: 0, r: 1, g: 1, b: 1 });
export function poseReset(p: Pose) { p.sy = 1; p.lean = 0; p.roll = 0; p.headYaw = 0; p.headPitch = 0; p.aLx = 0; p.aLy = 0; p.aLz = 0.12; p.aRx = 0; p.aRy = 0; p.aRz = 0.12; p.lL = 0; p.lR = 0; p.ex = 0; p.wx = 0; p.r = 1; p.g = 1; p.b = 1; }

/** flat-shaded, vertex-coloured; "@a" / "@b" parts take the instance's iA / iB colours, glow parts light themselves */
export function rigMaterial(key = "umbra-rig") {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.6, metalness: 0.08 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float paint; attribute vec3 iA; attribute vec3 iB; attribute float iS; varying float vPaint; varying float vShade;")
      .replace("#include <color_vertex>", "#include <color_vertex>\n  vPaint = paint;\n  vColor.rgb *= (paint < 0.5 || paint > 2.5) ? vec3(1.0) : (paint < 1.5 ? iA : iB);\n  vShade = iS;\n  if (iS > 0.5) vColor.rgb = paint > 2.5 ? vec3(0.9, 0.5, 1.0) : mix(vec3(0.06, 0.03, 0.11), vec3(0.2, 0.09, 0.34), paint > 1.5 ? 1.0 : 0.3);");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vPaint; varying float vShade;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  if (vPaint > 2.5) totalEmissiveRadiance += diffuseColor.rgb * (1.35 + vShade * 1.2);\n  { float fr = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.0); totalEmissiveRadiance += vec3(0.62, 0.3, 1.0) * fr * vShade * 1.25 + vec3(1.0, 0.92, 0.8) * fr * 0.06; }");
  };
  m.customProgramCacheKey = () => key;
  return m;
}
/** props: flat-shaded, vertex-coloured, glow parts light themselves */
export function propMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.75, metalness: 0.05 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float paint; varying float vPaint;").replace("#include <color_vertex>", "#include <color_vertex>\n  vPaint = paint;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vPaint;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  if (vPaint > 2.5) totalEmissiveRadiance += diffuseColor.rgb * 1.5;");
  };
  m.customProgramCacheKey = () => "umbra-prop";
  return m;
}

const _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, "YXZ"), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const mRoot = new THREE.Matrix4(), mTorso = new THREE.Matrix4(), mL = new THREE.Matrix4(), mOut = new THREE.Matrix4(), mW = new THREE.Matrix4();
function local(m: THREE.Matrix4, x: number, y: number, z: number, rx: number, ry: number, rz: number) { _e.set(rx, ry, rz, "YXZ"); _q.setFromEuler(_e); return m.compose(_p.set(x, y, z), _q, _s.set(1, 1, 1)); }

function livery(g: THREE.BufferGeometry, cap: number) {
  const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3), b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3), s = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
  a.setUsage(THREE.DynamicDrawUsage); b.setUsage(THREE.DynamicDrawUsage); s.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute("iA", a); g.setAttribute("iB", b); g.setAttribute("iS", s);
}

export class RigBatch {
  readonly meshes: Partial<Record<Slot, THREE.InstancedMesh>> = {};
  n = 0;
  /** the last drawn body's right-hand matrix (weapons are drawn there) */
  readonly hand = new THREE.Matrix4();
  readonly head = new THREE.Matrix4();
  constructor(readonly b: Build, readonly cap: number, mat: THREE.Material, parent: THREE.Object3D, cast = false) {
    for (const k of SLOTS) {
      const g = b.parts[k]; if (!g) continue;
      livery(g, cap);
      const im = new THREE.InstancedMesh(g, mat, cap);
      im.frustumCulled = false; im.castShadow = cast; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.setColorAt(0, _c.setRGB(1, 1, 1)); im.instanceColor!.setUsage(THREE.DynamicDrawUsage); im.count = 0; im.visible = false;
      parent.add(im); this.meshes[k] = im;
    }
  }
  begin() { this.n = 0; }
  add(p: Pose, a: THREE.Color, b: THREE.Color, shade = 0) {
    if (this.n >= this.cap) return -1;
    const i = this.n++, j = this.b.j, M = this.meshes;
    _e.set(0, p.yaw, p.roll, "YXZ"); _q.setFromEuler(_e);
    mRoot.compose(_p.set(p.x, p.y, p.z), _q, _s.set(p.s, p.s * p.sy, p.s * (p.sy < 1 ? 2 - p.sy : 1)));
    _c.setRGB(p.r, p.g, p.b);
    const put = (k: Slot, m: THREE.Matrix4) => {
      const im = M[k]; if (!im) return;
      im.setMatrixAt(i, m); im.setColorAt(i, _c);
      const g = im.geometry, ia = g.attributes.iA as THREE.InstancedBufferAttribute, ib = g.attributes.iB as THREE.InstancedBufferAttribute;
      ia.setXYZ(i, a.r, a.g, a.b); ib.setXYZ(i, b.r, b.g, b.b); (g.attributes.iS as THREE.InstancedBufferAttribute).setX(i, shade);
    };
    if (M.legL) { mOut.multiplyMatrices(mRoot, local(mL, j.hipX, j.hipY, 0, p.lL, 0, 0)); put("legL", mOut); }
    if (M.legR) { mOut.multiplyMatrices(mRoot, local(mL, -j.hipX, j.hipY, 0, p.lR, 0, 0)); put("legR", mOut); }
    mTorso.multiplyMatrices(mRoot, local(mL, 0, j.hipY, 0, p.lean, 0, 0)); put("body", mTorso);
    if (M.head) { mOut.multiplyMatrices(mTorso, local(mL, 0, j.neckY, 0, p.headPitch, p.headYaw, 0)); put("head", mOut); this.head.copy(mOut); } else this.head.copy(mTorso);
    if (M.armL) { mOut.multiplyMatrices(mTorso, local(mL, j.shX, j.shY, 0, p.aLx, p.aLy, p.aLz)); put("armL", mOut); }
    mOut.multiplyMatrices(mTorso, local(mL, -j.shX, j.shY, 0, p.aRx, p.aRy, -p.aRz));
    if (M.armR) put("armR", mOut);
    this.hand.multiplyMatrices(mOut, local(mW, 0, -j.arm + 0.08, 0, p.wx, 0, 0));
    if (M.extra) { mOut.multiplyMatrices(mTorso, local(mL, 0, j.exY, j.exZ, p.ex, 0, 0)); put("extra", mOut); }
    return i;
  }
  end() {
    for (const k of SLOTS) {
      const m = this.meshes[k]; if (!m) continue;
      m.count = this.n; m.visible = this.n > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
      (m.geometry.attributes.iA as THREE.BufferAttribute).needsUpdate = true; (m.geometry.attributes.iB as THREE.BufferAttribute).needsUpdate = true; (m.geometry.attributes.iS as THREE.BufferAttribute).needsUpdate = true;
    }
  }
  dispose() { for (const k of SLOTS) { const m = this.meshes[k]; if (!m) continue; m.geometry.dispose(); m.dispose(); m.removeFromParent(); } }
}

/** instanced models placed by matrix (weapons in hands, props, loot) */
export class Batch {
  readonly mesh: THREE.InstancedMesh; n = 0;
  constructor(g: THREE.BufferGeometry, mat: THREE.Material, cap: number, parent: THREE.Object3D, cast = false, livered = false) {
    if (livered) livery(g, cap);
    this.mesh = new THREE.InstancedMesh(g, mat, cap); this.mesh.frustumCulled = false; this.mesh.castShadow = cast; this.mesh.count = 0; this.mesh.visible = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.setColorAt(0, _c.setRGB(1, 1, 1)); this.mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    parent.add(this.mesh);
  }
  begin() { this.n = 0; }
  addM(m: THREE.Matrix4, r = 1, g = 1, b = 1) { if (this.n >= this.mesh.instanceMatrix.count) return; this.mesh.setMatrixAt(this.n, m); this.mesh.setColorAt(this.n, _c.setRGB(r, g, b)); this.n++; }
  add(x: number, y: number, z: number, s = 1, yaw = 0, pitch = 0, r = 1, g = 1, b = 1, sy = s) {
    _e.set(pitch, yaw, 0, "YXZ"); _q.setFromEuler(_e); mOut.compose(_p.set(x, y, z), _q, _s.set(s, sy, s)); this.addM(mOut, r, g, b);
  }
  end() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.dispose(); this.mesh.removeFromParent(); }
}

// ------------------------------------------------------------------ poses
export function poseWalk(p: Pose, ph: number, k: number) {
  const s = Math.sin(ph); p.lL = s * 0.75 * k; p.lR = -s * 0.75 * k; p.aLx = -s * 0.5 * k; if (p.aRx === 0) p.aRx = s * 0.5 * k;
  p.y += Math.abs(Math.cos(ph)) * 0.06 * k; p.lean = 0.12 * k; p.ex = 0.25 * k + Math.sin(ph * 0.5) * 0.08;
}
/** a melee swing: u 0..1 through the cut (wind-up, the cut across, follow-through); dir +1 / -1 alternates */
export function poseSwing(p: Pose, u: number, dir: number, heavy: boolean) {
  const e = u < 0.25 ? u / 0.25 : 1, cut = u < 0.25 ? 0 : Math.min(1, (u - 0.25) / 0.35);
  const sweep = dir > 0 ? -1.5 + cut * 3 : 1.5 - cut * 3;
  p.aRx = -1.1 - (heavy ? 0.5 * Math.sin(cut * Math.PI) : 0) - 0.3 * e; p.aRy = sweep * (u < 0.25 ? e : 1); p.aRz = 0.1;
  p.lean = 0.18 + cut * 0.12; p.roll = (dir > 0 ? -1 : 1) * 0.1 * Math.sin(cut * Math.PI); p.wx = -0.3;
  p.aLx = -0.4; p.aLz = 0.5;
}
export function poseCharge(p: Pose, k: number) { p.aRx = -0.4 - k * 1.2; p.aRy = -1.2 * k; p.lean = -0.1 * k; p.aLx = -0.8 * k; p.aLz = 0.6; p.lL = 0.4 * k; p.lR = -0.3 * k; }
export function poseDash(p: Pose) { p.lean = 0.7; p.aRx = -1.4; p.aRy = 0.2; p.aLx = 0.6; p.lL = -0.8; p.lR = 0.9; p.ex = 1; }
export function poseAim(p: Pose, recoil: number) { p.aRx = -1.45 + recoil * 0.4; p.aRy = 0.05; p.aLx = -1.2; p.aLy = -0.5; p.aLz = 0.2; p.wx = -0.12; }
export function poseCast(p: Pose, t: number) { p.aLx = -2.6 + Math.sin(t * 9) * 0.15; p.aRx = -2.6 - Math.sin(t * 9) * 0.15; p.aLz = 0.4; p.aRz = 0.4; p.headPitch = -0.3; }
export function poseFlap(p: Pose, t: number, speed = 12, amp = 0.8) { const f = Math.sin(t * speed); p.aLz = 0.3 + f * amp; p.aRz = 0.3 + f * amp; p.y += f * 0.08; }
export function poseFlinch(p: Pose, k: number) { p.lean -= k * 0.4; p.headPitch -= k * 0.4; p.aLx += k * 0.4; p.aRx += k * 0.4; }
export function poseDie(p: Pose, t: number) { const k = Math.min(1, t / 0.45), e = 1 - (1 - k) * (1 - k); p.lean = -e * 1.4; p.y += Math.sin(k * Math.PI) * 0.3 - (t > 0.9 ? (t - 0.9) * 0.8 : 0); p.aLx = -e * 1.5; p.aRx = -e * 2; p.aLz = 0.6 * e; p.aRz = 0.8 * e; }
export function poseSlam(p: Pose, u: number) { const up = u < 0.6 ? u / 0.6 : 1 - (u - 0.6) / 0.4; p.aLx = p.aRx = -2.9 * up; p.lean = -0.25 * up + (u > 0.6 ? 0.5 : 0); }
export function poseQuad(p: Pose, ph: number, k: number) { const s = Math.sin(ph * 2); p.lL = s * 0.5 * k; p.lR = -s * 0.5 * k; p.y += Math.abs(s) * 0.04 * k; p.ex = Math.sin(ph) * 0.4; }
/** rising out of the ground as a shadow: u 0..1, arms thrown up, the body pushing out of the earth */
export function poseRise(p: Pose, u: number) { const e = 1 - (1 - u) * (1 - u); p.y -= (1 - e) * 1.2 * p.s; p.aLx = p.aRx = -2.8 * (1 - u * 0.6); p.aLz = p.aRz = 0.5; p.headPitch = -0.5 * (1 - u); p.lean = -0.2 * (1 - u); }
/** a spear thrust: u 0..1 */
export function poseThrust(p: Pose, u: number) { const k = u < 0.35 ? -u / 0.35 * 0.4 : Math.sin(((u - 0.35) / 0.65) * Math.PI); p.aRx = -1.5; p.aRy = 0.1; p.aLx = -1.3; p.aLy = -0.4; p.lean = 0.15 + k * 0.3; p.wx = -0.05; p.z += 0; }
/** drawing a bow: k 0..1 */
export function poseBow(p: Pose, k: number) { p.aLx = -1.55; p.aLy = 0.25; p.aRx = -1.45; p.aRy = -0.6 * k; p.aRz = 0.3; p.headYaw = 0.1; p.lean = 0.05; }
