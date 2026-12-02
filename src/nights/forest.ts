// Emberwood Nights — the trees you can chop. Every clearing is ringed and dotted with voxel trees of its world's kinds
// (pines, oaks, birches, autumn maples, snowy firs, weeping willows, dead snags, giant mushrooms, palms). Swing the axe
// at one and it shudders and sheds chips; enough swings and it creaks, topples away from you and hits the ground in a
// cloud of dust and leaves, drops logs for the fire and leaves a stump. Trees are solid: they stop you, the creatures
// (who path round them) and bullets. When too few are left, saplings grow back between phases.
// All trees of a kind are one instanced mesh; nothing is allocated per frame.
import * as THREE from "three";
import type { Arena, Box } from "./arena";
import type { Fx } from "./fx";
import { Vox } from "./vox";
import { sfxAt } from "./sound";
import { shade, type Rng } from "./util";

export type TreeKind = "pine" | "oak" | "birch" | "autumn" | "snowpine" | "willow" | "dead" | "mushroom" | "palm";
export interface Tree { kind: TreeKind; i: number; x: number; z: number; yaw: number; s: number; hp: number; max: number; alive: boolean; fall: number; dx: number; dz: number; shake: number; gone: number; grow: number; box: Box | null; dropped: boolean }

const CAP = 64;
function treeGeo(kind: TreeKind, leaf: [string, string]): THREE.BufferGeometry {
  const v = new Vox();
  const trunk = (h: number, w: number, c: string, c2: string) => { v.box(-w, 0, -w, w, h, w, c, { ao: 0.18 }); v.box(-w - 0.08, 0, -w - 0.08, w + 0.08, 0.35, w + 0.08, c2); };
  const [l1, l2] = leaf;
  switch (kind) {
    case "pine": case "snowpine": {
      trunk(1.4, 0.24, "#5A3A24", "#4A2E1C");
      for (let k = 0; k < 5; k++) { const w = 1.9 - k * 0.36, y = 1.0 + k * 1.05; v.box(-w, y, -w, w, y + 1.0, w, k % 2 ? l1 : l2, { ao: 0.22 }); if (kind === "snowpine") v.box(-w + 0.1, y + 0.95, -w + 0.1, w - 0.1, y + 1.12, w - 0.1, "#F2F6FF"); }
      v.box(-0.25, 6.2, -0.25, 0.25, 6.8, 0.25, kind === "snowpine" ? "#F2F6FF" : l1);
      break;
    }
    case "oak": case "autumn": {
      trunk(2.4, 0.32, "#6A4630", "#553824");
      v.box(-0.9, 2.0, -0.12, 0.0, 2.3, 0.12, "#6A4630"); v.box(0, 2.2, -0.12, 0.8, 2.5, 0.12, "#6A4630");
      v.box(-2.0, 2.4, -2.0, 2.0, 4.6, 2.0, l1, { ao: 0.25 }); v.box(-1.5, 4.6, -1.5, 1.5, 5.6, 1.5, l2); v.box(-2.4, 2.9, -1.2, -2.0, 4.0, 1.2, l2); v.box(2.0, 3.0, -1.0, 2.4, 4.2, 1.0, l2);
      if (kind === "autumn") { v.box(-1.0, 3.2, 2.0, 0.6, 3.6, 2.2, "#E8402A"); v.box(1.0, 4.4, -2.0, 1.6, 4.8, -1.8, "#FFD23F"); }
      break;
    }
    case "birch": {
      v.box(-0.2, 0, -0.2, 0.2, 4.2, 0.2, "#EDEAE0", { ao: 0.15 });
      for (let k = 0; k < 6; k++) v.box(-0.21, 0.5 + k * 0.65, -0.21, k % 2 ? 0.05 : 0.21, 0.62 + k * 0.65, 0.21, "#2A2A2E");
      v.box(-1.3, 3.0, -1.3, 1.3, 5.4, 1.3, l1, { ao: 0.25 }); v.box(-0.9, 5.4, -0.9, 0.9, 6.0, 0.9, l2); v.box(-1.6, 3.6, -0.6, -1.3, 4.6, 0.6, l2);
      break;
    }
    case "willow": {
      trunk(2.6, 0.36, "#5A4A32", "#463A26");
      v.box(-2.2, 2.6, -2.2, 2.2, 4.0, 2.2, l1, { ao: 0.25 });
      for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2, x = Math.cos(a) * 2.0, z = Math.sin(a) * 2.0; v.box(x - 0.25, 0.9 + (k % 3) * 0.3, z - 0.25, x + 0.25, 3.0, z + 0.25, k % 2 ? l1 : l2); }
      break;
    }
    case "dead": {
      trunk(3.8, 0.28, "#4A4038", "#3A322C");
      v.box(-1.4, 2.4, -0.1, 0, 2.62, 0.1, "#4A4038"); v.box(-1.5, 2.6, -0.1, -1.28, 3.4, 0.1, "#4A4038");
      v.box(0, 3.0, -0.1, 1.2, 3.2, 0.1, "#4A4038"); v.box(1.0, 3.2, -0.1, 1.2, 4.0, 0.1, "#4A4038"); v.box(-0.1, 3.4, 0, 0.1, 3.6, 1.0, "#4A4038");
      break;
    }
    case "mushroom": {
      v.box(-0.35, 0, -0.35, 0.35, 3.0, 0.35, "#EAE0CC", { ao: 0.15 });
      v.box(-2.0, 3.0, -2.0, 2.0, 3.7, 2.0, l1, { ao: 0.2 }); v.box(-1.5, 3.7, -1.5, 1.5, 4.2, 1.5, l1); v.box(-1.95, 2.9, -1.95, 1.95, 3.05, 1.95, "#F2E8D2");
      for (const [x, z] of [[-1.0, 0.6], [0.8, -0.9], [0.2, 1.2], [1.2, 0.8], [-0.8, -1.0]]) v.box(x - 0.25, 3.7, z - 0.25, x + 0.25, 4.25, z + 0.25, l2);
      break;
    }
    case "palm": {
      for (let k = 0; k < 8; k++) v.box(-0.25 + k * 0.06, k * 0.6, -0.25, 0.25 + k * 0.06, k * 0.6 + 0.6, 0.25, k % 2 ? "#8A6A44" : "#7A5A38");
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2, m = new THREE.Matrix4().makeRotationY(a); m.setPosition(0.45, 4.8, 0); v.m = m; v.box(0, -0.1, -0.35, 2.2, 0.15, 0.35, k % 2 ? l1 : l2); v.box(1.8, -0.5, -0.3, 2.6, -0.1, 0.3, l2); v.m = null; }
      break;
    }
  }
  return v.geometry();
}
function stumpGeo(): THREE.BufferGeometry { const v = new Vox(); v.box(-0.34, 0, -0.34, 0.34, 0.45, 0.34, "#6A4630", { ao: 0.2 }); v.box(-0.26, 0.45, -0.26, 0.26, 0.48, 0.26, "#C8A070"); return v.geometry(); }

export class Forest {
  readonly trees: Tree[] = [];
  private meshes = new Map<TreeKind, THREE.InstancedMesh>(); private stumps: THREE.InstancedMesh;
  private group = new THREE.Group();
  private o = new THREE.Object3D(); private q = new THREE.Quaternion(); private ax = new THREE.Vector3(); private m = new THREE.Matrix4();
  private kinds: TreeKind[] = ["pine"]; private leaf: [string, string] = ["#3A7A3A", "#2E6A30"];
  constructor(private scene: THREE.Scene, private mat: THREE.Material, private shadows: boolean) {
    this.stumps = new THREE.InstancedMesh(stumpGeo(), mat, CAP); this.stumps.count = 0; this.stumps.frustumCulled = false; this.stumps.receiveShadow = shadows;
    this.group.add(this.stumps); scene.add(this.group);
  }
  /** plant the stage's trees in the clearing, away from the camp, the gates and the job spots */
  plant(arena: Arena, r: Rng, kinds: TreeKind[], leaf: [string, string], count: number, avoid: { x: number; z: number; r: number }[]) {
    this.clear();
    this.kinds = kinds; this.leaf = leaf;
    for (const k of new Set(kinds)) {
      const im = new THREE.InstancedMesh(treeGeo(k, leaf), this.mat, CAP); im.count = 0; im.frustumCulled = false; im.castShadow = this.shadows; im.receiveShadow = this.shadows; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.meshes.set(k, im); this.group.add(im);
    }
    for (let t = 0; t < 900 && this.trees.length < Math.min(CAP - 8, count); t++) {
      const x = (r() - 0.5) * 66, z = (r() - 0.5) * 66;
      if (Math.hypot(x, z) < 12.5 || arena.hitsBox(x, z, 1.7) || avoid.some((a) => Math.hypot(a.x - x, a.z - z) < a.r) || this.trees.some((q) => Math.hypot(q.x - x, q.z - z) < 3.4)) continue;
      if (arena.gates.some((g) => { const tt = (x - g.x) * g.nx + (z - g.z) * g.nz, side = Math.abs((x - g.x) * g.nz - (z - g.z) * g.nx); return tt > -2 && tt < 16 && side < 4.2; })) continue;
      this.addTree(kinds[Math.floor(r() * kinds.length)], x, z, r() * Math.PI * 2, 0.85 + r() * 0.4, 1);
    }
    for (const tr of this.trees) { tr.box = { x0: tr.x - 0.5, z0: tr.z - 0.5, x1: tr.x + 0.5, z1: tr.z + 0.5, h: 6, soft: false }; arena.boxes.push(tr.box); }
    arena.rebuildGrid();
  }
  private addTree(kind: TreeKind, x: number, z: number, yaw: number, s: number, grow: number) {
    const im = this.meshes.get(kind)!; const i = im.count++;
    const max = Math.round((kind === "dead" ? 2 : kind === "mushroom" ? 3 : kind === "birch" ? 3 : 4) * (0.8 + s * 0.4));
    const t: Tree = { kind, i, x, z, yaw, s, hp: max, max, alive: true, fall: 0, dx: 0, dz: 1, shake: 0, gone: 0, grow, box: null, dropped: false };
    this.trees.push(t); return t;
  }
  get alive() { let n = 0; for (const t of this.trees) if (t.alive) n++; return n; }
  /** the standing tree within reach in front of (x, z) facing yaw */
  inReach(x: number, z: number, yaw: number, reach: number): Tree | null {
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    let best: Tree | null = null, bd = reach;
    for (const t of this.trees) {
      if (!t.alive || t.grow < 1) continue;
      const dx = t.x - x, dz = t.z - z, d = Math.hypot(dx, dz);
      if (d > bd || (d > 0.9 && (dx * fx + dz * fz) / d < 0.35)) continue;
      bd = d; best = t;
    }
    return best;
  }
  nearest(x: number, z: number): Tree | null { let best: Tree | null = null, bd = 1e9; for (const t of this.trees) { if (!t.alive || t.grow < 1) continue; const d = Math.hypot(t.x - x, t.z - z); if (d < bd) { bd = d; best = t; } } return best; }
  /** one swing of the axe: returns true when the tree starts to fall */
  chop(t: Tree, dmg: number, fromX: number, fromZ: number, arena: Arena, fx: Fx): boolean {
    if (!t.alive) return false;
    t.hp -= dmg; t.shake = 1;
    fx.chunks(t.x, 1.1, t.z, 6, "#C8A070", 3.5, 0.1, t.x - fromX, t.z - fromZ);
    fx.chunks(t.x, 3.6 * t.s, t.z, 4, this.leaf[0], 2, 0.14);
    sfxAt("chop", t.x, 1, t.z, { gain: 1, rate: 0.92 + Math.random() * 0.16 });
    if (t.hp > 0) return false;
    t.alive = false; t.fall = 0.0001;
    const L = Math.hypot(t.x - fromX, t.z - fromZ) || 1; t.dx = (t.x - fromX) / L; t.dz = (t.z - fromZ) / L;
    if (t.box) { arena.removeBox(t.box); t.box = null; }
    sfxAt("treeFall", t.x, 3, t.z, { gain: 1.1 });
    return true;
  }
  /** saplings grow back where there are too few trees */
  regrow(arena: Arena, r: Rng, want: number, hx: number, hz: number) {
    let n = this.alive, tries = 0;
    for (const t of this.trees) {
      if (n >= want || tries > 40) break;
      if (t.alive || t.gone < 1) continue;
      tries++;
      if (Math.hypot(t.x - hx, t.z - hz) < 6 || arena.hitsBox(t.x, t.z, 1.2)) continue;
      Object.assign(t, { alive: true, hp: t.max, fall: 0, shake: 0, gone: 0, grow: 0, dropped: false, kind: t.kind });
      t.box = { x0: t.x - 0.5, z0: t.z - 0.5, x1: t.x + 0.5, z1: t.z + 0.5, h: 6, soft: false }; arena.boxes.push(t.box);
      n++;
    }
    if (tries) arena.rebuildGrid();
    void r;
  }
  /** animate; calls felled(x, z, dx, dz) once when a tree hits the ground */
  update(dt: number, fx: Fx, felled: (t: Tree) => void) {
    const o = this.o;
    let stumps = 0;
    for (const t of this.trees) {
      if (t.shake > 0) t.shake = Math.max(0, t.shake - dt * 4);
      if (t.grow < 1) t.grow = Math.min(1, t.grow + dt * 0.5);
      if (!t.alive && t.fall > 0 && t.fall < 1) {
        t.fall = Math.min(1, t.fall + dt * (0.35 + t.fall * 2.2));
        if (t.fall >= 1) {
          sfxAt("crash", t.x + t.dx * 3, 0.5, t.z + t.dz * 3, { gain: 0.9 });
          fx.ring(t.x + t.dx * 3, t.z + t.dz * 3, 4, "#C8B080", 0.5);
          for (let k = 1; k < 5; k++) { fx.puff(t.x + t.dx * k * 1.3, 0.5, t.z + t.dz * k * 1.3, 1.1, 0.12); fx.chunks(t.x + t.dx * k * 1.4, 0.6, t.z + t.dz * k * 1.4, 4, this.leaf[k % 2], 3, 0.14); }
          if (!t.dropped) { t.dropped = true; felled(t); }
        }
      } else if (!t.alive && t.fall >= 1) t.gone = Math.min(1, t.gone + dt * 0.25);
      // draw it
      const im = this.meshes.get(t.kind); if (!im) continue;
      const shk = t.shake * 0.06 * Math.sin(t.shake * 40);
      let fallA = 0; if (!t.alive) fallA = t.fall * t.fall * (Math.PI / 2 - 0.08);
      o.position.set(t.x, -t.gone * 1.4, t.z); o.quaternion.identity();
      if (fallA > 0) { this.ax.set(t.dz, 0, -t.dx).normalize(); this.q.setFromAxisAngle(this.ax, fallA); o.quaternion.copy(this.q); }
      else if (shk) { this.ax.set(1, 0, 0); this.q.setFromAxisAngle(this.ax, shk); o.quaternion.copy(this.q); }
      this.q.setFromAxisAngle(this.ax.set(0, 1, 0), t.yaw); o.quaternion.multiply(this.q);
      const sc = t.gone >= 1 ? 0 : t.s * (t.grow < 1 ? 0.15 + 0.85 * t.grow * t.grow : 1);
      o.scale.setScalar(Math.max(0.0001, sc)); o.updateMatrix(); im.setMatrixAt(t.i, o.matrix);
      if (!t.alive && t.fall >= 1 && stumps < CAP) { this.m.makeRotationY(t.yaw); this.m.setPosition(t.x, 0, t.z); this.stumps.setMatrixAt(stumps++, this.m); }
    }
    for (const im of this.meshes.values()) im.instanceMatrix.needsUpdate = true;
    this.stumps.count = stumps; this.stumps.instanceMatrix.needsUpdate = true;
    void shade;
  }
  clear() {
    this.trees.length = 0;
    for (const im of this.meshes.values()) { im.geometry.dispose(); im.dispose(); im.removeFromParent(); }
    this.meshes.clear(); this.stumps.count = 0;
  }
  dispose() { this.clear(); this.stumps.geometry.dispose(); this.stumps.dispose(); this.group.removeFromParent(); void this.scene; }
}
