// Brinefire Corsairs' ocean: four travelling waves, the same in the water shader (mat.ts) and here, so every ship, barrel,
// bottle and sea monster rides the water you see. Waves calm down near islands and far away. The water mesh is a grid
// whose rings get wider away from the centre (fine near the ship, coarse at the horizon) and follows the camera.
import * as THREE from "three";
import { oceanMat, oceanU, type OceanU } from "./mat";

export interface Wave { dx: number; dz: number; len: number; amp: number }
const W0: [number, number, number, number][] = [[0.8, 0.6, 46, 0.62], [-0.42, 0.91, 27, 0.36], [0.95, -0.31, 14, 0.17], [-0.68, -0.73, 8.5, 0.08]];
export const WAVES: Wave[] = W0.map(([x, z, len, amp]) => { const l = Math.hypot(x, z); return { dx: x / l, dz: z / l, len, amp }; });
const K = WAVES.map((w) => (Math.PI * 2) / w.len), SP = K.map((k) => Math.sqrt(9.8 * k));

export class Ocean {
  readonly mesh: THREE.Mesh; readonly U: OceanU = oceanU();
  amp = 1; chop = 0.5; time = 0;
  /** the islands near the camera (x, z, radius): waves calm and the water turns shallow round them */
  isl: { x: number; z: number; r: number }[] = [];
  constructor(parent: THREE.Object3D, low: boolean) {
    const N = low ? 96 : 150, R = 720;
    const g = new THREE.PlaneGeometry(2, 2, N, N); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    const f = (u: number) => Math.sign(u) * R * (0.13 * Math.abs(u) + 0.87 * Math.pow(Math.abs(u), 3));
    for (let i = 0; i < p.count; i++) { p.setX(i, f(p.getX(i))); p.setZ(i, f(p.getZ(i))); }
    g.computeBoundingSphere(); g.deleteAttribute("normal"); g.deleteAttribute("uv");
    this.mesh = new THREE.Mesh(g, oceanMat(this.U)); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
    parent.add(this.mesh);
  }
  private calm(x: number, z: number) {
    let k = 1;
    for (const s of this.isl) { const d = Math.hypot(x - s.x, z - s.z) - s.r; if (d < 26) { const t = Math.max(0, Math.min(1, (d + 2) / 28)); k = Math.min(k, t * t * (3 - 2 * t)); } }
    return 0.25 + 0.75 * k;
  }
  /** the water height at (x, z) now */
  height(x: number, z: number) {
    const t = this.time, a = this.amp * this.calm(x, z);
    let h = 0;
    for (let i = 0; i < 4; i++) { const w = WAVES[i]; h += w.amp * (i >= 2 ? this.chop : 1) * a * Math.sin(K[i] * (x * w.dx + z * w.dz) - SP[i] * t); }
    return h;
  }
  /** the slope of the water at (x, z): out.x = dh/dx, out.z = dh/dz */
  slope(x: number, z: number, out: { x: number; z: number }) {
    const t = this.time, a = this.amp * this.calm(x, z);
    let gx = 0, gz = 0;
    for (let i = 0; i < 4; i++) { const w = WAVES[i], s = w.amp * (i >= 2 ? this.chop : 1) * a * K[i] * Math.cos(K[i] * (x * w.dx + z * w.dz) - SP[i] * t); gx += s * w.dx; gz += s * w.dz; }
    out.x = gx; out.z = gz; return out;
  }
  update(dt: number, camX: number, camZ: number) {
    this.time += dt;
    const U = this.U; U.uTime.value = this.time; U.uAmp.value = this.amp; U.uChop.value = this.chop;
    for (let i = 0; i < 12; i++) { const s = this.isl[i]; if (s) U.uIsl.value[i].set(s.x, s.z, s.r, 0); else U.uIsl.value[i].set(1e6, 1e6, 0, 0); }
    this.mesh.position.set(Math.round(camX / 4) * 4, 0, Math.round(camZ / 4) * 4);
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.removeFromParent(); }
}
