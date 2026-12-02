// Finley's Reef Rescue — particles: little cubes for splashes and pours, steam, sparks and flames, voxel debris,
// feathers, confetti, ink, bubbles and the light of a win. Two instanced meshes (one lit normally, one glowing
// additively) hold every particle, so a whole explosion is two draw calls and nothing is allocated while playing.
import * as THREE from "three";

const MAX = 900;
class Pool {
  readonly mesh: THREE.InstancedMesh;
  private p = new Float32Array(MAX * 12); // x y z vx vy vz life max size grav drag spin
  private n = 0;
  private d = new THREE.Object3D(); private c = new THREE.Color();
  constructor(add: boolean) {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: add, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: !add, fog: !add }), MAX);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = add ? 5 : 1;
    for (let i = 0; i < MAX; i++) { this.d.scale.setScalar(0); this.d.updateMatrix(); this.mesh.setMatrixAt(i, this.d.matrix); this.mesh.setColorAt(i, this.c.set("#ffffff")); }
  }
  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, color: string, grav: number, drag: number) {
    const i = this.n; this.n = (this.n + 1) % MAX;
    const o = i * 12, p = this.p;
    p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = vx; p[o + 4] = vy; p[o + 5] = vz; p[o + 6] = life; p[o + 7] = life; p[o + 8] = size; p[o + 9] = grav; p[o + 10] = drag; p[o + 11] = Math.random() * 6;
    this.mesh.setColorAt(i, this.c.set(color));
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  update(dt: number) {
    const p = this.p, d = this.d;
    for (let i = 0; i < MAX; i++) {
      const o = i * 12;
      if (p[o + 6] <= 0) { if (p[o + 7] > 0) { p[o + 7] = 0; d.scale.setScalar(0); d.position.set(0, -999, 0); d.updateMatrix(); this.mesh.setMatrixAt(i, d.matrix); } continue; }
      p[o + 6] -= dt;
      const k = Math.exp(-p[o + 10] * dt);
      p[o + 3] *= k; p[o + 4] = p[o + 4] * k - p[o + 9] * dt; p[o + 5] *= k;
      p[o] += p[o + 3] * dt; p[o + 1] += p[o + 4] * dt; p[o + 2] += p[o + 5] * dt;
      const life = Math.max(0, p[o + 6] / p[o + 7]);
      d.position.set(p[o], p[o + 1], p[o + 2]); d.rotation.set(p[o + 11] * life, p[o + 11] * 0.7 * life, 0); d.scale.setScalar(p[o + 8] * (0.35 + 0.65 * life));
      d.updateMatrix(); this.mesh.setMatrixAt(i, d.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export type Burst = "splash" | "lava" | "ooze" | "steam" | "sparks" | "fire" | "debris" | "feathers" | "confetti" | "ink" | "bubbles" | "light" | "gold" | "ice" | "zap" | "smoke";
const PAL: Record<Burst, string[]> = {
  splash: ["#5ac8f0", "#a8e8ff", "#ffffff"], lava: ["#ff6a1a", "#ffb03a", "#ff3a1a"], ooze: ["#7cd83a", "#a8f05a", "#4a9a2a"], steam: ["#ffffff", "#e8f0f8"], sparks: ["#ffe85a", "#ffffff", "#ffb03a"],
  fire: ["#ff6a1a", "#ffd04a", "#ff3a1a"], debris: ["#8a8a96", "#c8d4e0", "#5a5a66"], feathers: ["#ffffff", "#f2f2f8"], confetti: ["#ff6a8a", "#ffd23f", "#5af0c8", "#8ab8ff", "#c86aff"],
  ink: ["#1a1420", "#2a2034"], bubbles: ["#d8f4ff", "#ffffff"], light: ["#fff6c8", "#ffffff"], gold: ["#ffd23f", "#fff4b0"], ice: ["#bfe8ff", "#ffffff"], zap: ["#bfe8ff", "#fff6a0", "#ffffff"], smoke: ["#5a5468", "#3a3448"],
};
const GLOW = new Set<Burst>(["sparks", "fire", "light", "zap", "lava", "gold"]);

export class Fx {
  readonly group = new THREE.Group();
  private lit = new Pool(false); private glow = new Pool(true);
  constructor() { this.group.add(this.lit.mesh, this.glow.mesh); }
  one(kind: Burst, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number) {
    const c = PAL[kind][Math.floor(Math.random() * PAL[kind].length)];
    const grav = kind === "steam" || kind === "bubbles" || kind === "smoke" || kind === "light" ? -1.6 : kind === "feathers" ? 0.6 : kind === "fire" ? -2 : 7;
    (GLOW.has(kind) ? this.glow : this.lit).spawn(x, y, z, vx, vy, vz, life, size, c, grav, kind === "feathers" || kind === "steam" || kind === "smoke" ? 2.4 : 0.8);
  }
  burst(kind: Burst, x: number, y: number, z: number, n: number, speed = 3, size = 0.14) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.3) * Math.PI, s = speed * (0.4 + Math.random() * 0.8);
      this.one(kind, x, y, z, Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s + (kind === "steam" ? 1 : 0), Math.sin(a) * Math.cos(e) * s * 0.6, 0.5 + Math.random() * 0.7, size * (0.6 + Math.random() * 0.8));
    }
  }
  /** a falling stream of liquid from (x, y) down to y1 */
  pour(kind: Burst, x: number, y: number, y1: number, w: number) {
    for (let i = 0; i < 3; i++) this.one(kind, x + (Math.random() - 0.5) * w, y, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.4, -2 - Math.random() * 2, 0, Math.max(0.2, (y - y1) / 6), 0.16);
  }
  update(dt: number) { this.lit.update(dt); this.glow.update(dt); }
}
