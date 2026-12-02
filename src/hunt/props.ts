// Stickman Cube Hunter's props: every thing in the world that isn't land, hero or monster, as voxel models drawn
// through instanced pools that the game refills each frame — coins, hearts, medkits, power-up cubes, bomb packs, power
// gun crates, relic gems, monster spawners, villager cages (with the villager inside), monster towers with hazard
// blocks at their feet, the beacon, the rune gates at the end of every zone, the stage portal, wooden crates, hazard
// blocks, treasure chests, and all the flying things: bullets, rockets, plasma orbs, bombs, crossbow bolts, fireballs,
// snowballs, slime blobs, boulders and webs, plus the red warning marks of boss attacks and beams of light.
import * as THREE from "three";
import { Vox, voxMaterial } from "./vox";

const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), eul = new THREE.Euler(), cc = new THREE.Color();
const geo = (f: (v: Vox) => void) => { const v = new Vox(); f(v); return v.geometry(); };

export class Pool {
  readonly mesh: THREE.InstancedMesh; n = 0;
  constructor(g: THREE.BufferGeometry, mat: THREE.Material, cap: number, parent: THREE.Object3D, opts: { shadow?: boolean; order?: number } = {}) {
    this.mesh = new THREE.InstancedMesh(g, mat, cap); this.mesh.frustumCulled = false; this.mesh.castShadow = !!opts.shadow; this.mesh.count = 0;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.setColorAt(0, cc.setRGB(1, 1, 1)); this.mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    if (opts.order) this.mesh.renderOrder = opts.order;
    parent.add(this.mesh);
  }
  begin() { this.n = 0; }
  add(x: number, y: number, z: number, s = 1, ry = 0, rz = 0, color?: THREE.Color | null, sy = s, sz = s, rx = 0) {
    if (this.n >= this.mesh.instanceMatrix.count) return;
    eul.set(rx, ry, rz, "YXZ"); qq.setFromEuler(eul); m4.compose(v3.set(x, y, z), qq, s3.set(s, sy, sz));
    this.mesh.setMatrixAt(this.n, m4); this.mesh.setColorAt(this.n, color ?? cc.setRGB(1, 1, 1)); this.n++;
  }
  end() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.dispose(); this.mesh.removeFromParent(); }
}

export type PowerId = "shield" | "rapid" | "double" | "magnet" | "jet" | "giant";
export const POWER_COLOR: Record<PowerId, string> = { shield: "#5ad8ff", rapid: "#ffd23a", double: "#ff4a6a", magnet: "#b06aff", jet: "#5aff8a", giant: "#ff9a2a" };

export class Props {
  readonly group = new THREE.Group();
  readonly mat = voxMaterial({}, "hunt-props");
  readonly glowMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  readonly warnMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a, toneMapped: false, transparent: true, opacity: 0.5, depthWrite: false });
  coins: Pool; hearts: Pool; medkits: Pool; powers: Pool; packs: Pool; gunCrates: Pool; relics: Pool; relicGlow: Pool;
  spawners: Pool; spawnCore: Pool; cages: Pool; villagers: Pool; towers: Pool; beacon: Pool; beaconGlow: Pool; gates: Pool; gateField: Pool; portal: Pool; portalGlow: Pool;
  crates: Pool; hazards: Pool; chests: Pool; tracers: Pool; orbs: Pool; rockets: Pool; bombs: Pool; bolts: Pool; balls: Pool; boulders: Pool; warns: Pool; beams: Pool; turret: Pool;
  constructor(parent: THREE.Object3D, shadows: boolean) {
    const G = this.group, M = this.mat, GL = this.glowMat;
    parent.add(G);
    this.coins = new Pool(geo((v) => { v.cube(0, 0, 0, 0.5, 0.5, 0.12, "#ffcf3a", { glow: 0.35 }); v.cube(0, 0, 0.04, 0.3, 0.3, 0.08, "#fff09a", { glow: 0.5 }); v.cube(0, 0, 0, 0.62, 0.3, 0.1, "#ffcf3a", { glow: 0.35 }); v.cube(0, 0, 0, 0.3, 0.62, 0.1, "#ffcf3a", { glow: 0.35 }); }), M, 260, G);
    this.hearts = new Pool(geo((v) => { v.cube(-0.18, 0.12, 0, 0.36, 0.36, 0.3, "#ff2a4a", { glow: 0.5 }); v.cube(0.18, 0.12, 0, 0.36, 0.36, 0.3, "#ff2a4a", { glow: 0.5 }); v.cube(0, -0.12, 0, 0.5, 0.36, 0.3, "#ff2a4a", { glow: 0.5 }); v.cube(0, -0.32, 0, 0.18, 0.18, 0.3, "#ff2a4a", { glow: 0.5 }); v.cube(-0.2, 0.2, 0.12, 0.1, 0.1, 0.1, "#ffffff", { glow: 1 }); }), M, 8, G);
    this.medkits = new Pool(geo((v) => { v.cube(0, 0, 0, 0.6, 0.48, 0.42, "#ffffff", { glow: 0.2 }); v.cube(0, 0, 0.22, 0.12, 0.34, 0.02, "#ff2a3a", { glow: 0.6 }); v.cube(0, 0, 0.22, 0.34, 0.12, 0.02, "#ff2a3a", { glow: 0.6 }); v.cube(0, 0.28, 0, 0.24, 0.08, 0.1, "#9aa0aa"); }), M, 12, G);
    this.powers = new Pool(geo((v) => { v.cube(0, 0, 0, 0.56, 0.56, 0.56, "#ffffff", { glow: 0.9 }); v.cube(0, 0, 0, 0.3, 0.3, 0.62, "#ffffff", { glow: 1.4 }); v.cube(0, 0, 0, 0.62, 0.3, 0.3, "#ffffff", { glow: 1.4 }); }), M, 12, G);
    this.packs = new Pool(geo((v) => { v.cube(0, 0, 0, 0.5, 0.5, 0.5, "#3a3f4a"); v.cube(0, 0.32, 0, 0.1, 0.14, 0.1, "#9aa0aa"); v.cube(0, 0, 0.26, 0.34, 0.06, 0.02, "#ffb21e", { glow: 0.8 }); }), M, 10, G);
    this.gunCrates = new Pool(geo((v) => { v.cube(0, 0, 0, 0.9, 0.6, 0.6, "#4a5a3a"); v.cube(0, 0.32, 0, 0.94, 0.06, 0.64, "#ffd23a", { glow: 0.7 }); v.cube(0, 0, 0.31, 0.6, 0.2, 0.02, "#ffd23a", { glow: 0.7 }); }), M, 6, G);
    this.relics = new Pool(geo((v) => { v.cube(0, 0, 0, 0.4, 0.8, 0.4, "#ffffff", { glow: 1 }); v.cube(0, 0, 0, 0.62, 0.4, 0.62, "#ffffff", { glow: 0.8 }); }), M, 16, G);
    this.relicGlow = new Pool(new THREE.BoxGeometry(1, 1, 1), GL, 16, G, { order: 4 });
    this.spawners = new Pool(geo((v) => {
      v.box(-0.8, 0, -0.8, 0.8, 0.25, 0.8, "#2a2a34"); v.box(-0.8, 1.35, -0.8, 0.8, 1.6, 0.8, "#2a2a34");
      for (const [x, z] of [[-0.8, -0.8], [0.62, -0.8], [-0.8, 0.62], [0.62, 0.62]]) v.box(x, 0.25, z, x + 0.18, 1.35, z + 0.18, "#2a2a34");
      for (let k = 0; k < 3; k++) { v.box(-0.8 + 0.4 * (k + 1) - 0.04, 0.25, 0.78, -0.8 + 0.4 * (k + 1) + 0.04, 1.35, 0.82, "#3a3a48"); }
      v.box(-0.3, 1.6, -0.3, 0.3, 1.9, 0.3, "#3a3a48"); v.box(-0.12, 1.9, -0.12, 0.12, 2.3, 0.12, "#ff3a3a", { glow: 1.2 });
    }), M, 10, G, { shadow: shadows });
    this.spawnCore = new Pool(new THREE.BoxGeometry(1, 1, 1), GL, 10, G, { order: 3 });
    this.cages = new Pool(geo((v) => {
      v.box(-0.75, 0, -0.75, 0.75, 0.15, 0.75, "#5a5a64"); v.box(-0.75, 1.85, -0.75, 0.75, 2, 0.75, "#5a5a64");
      for (let k = 0; k < 5; k++) { const x = -0.7 + k * 0.35; v.box(x - 0.04, 0.15, 0.7, x + 0.04, 1.85, 0.76, "#8a8a96"); v.box(x - 0.04, 0.15, -0.76, x + 0.04, 1.85, -0.7, "#8a8a96"); }
      for (const x of [-0.74, 0.7]) v.box(x, 0.15, -0.7, x + 0.04, 1.85, 0.7, "#8a8a96");
      v.box(-0.2, 0.7, 0.76, 0.2, 1.1, 0.86, "#ffcf3a", { glow: 0.6 });
    }), M, 10, G, { shadow: shadows });
    this.villagers = new Pool(geo((v) => { v.cube(0, 0.45, 0, 0.5, 0.6, 0.36, "#5a7ad8"); v.cube(0, 0.95, 0, 0.44, 0.44, 0.42, "#e8b890"); v.cube(0.2, 0.98, 0, 0.06, 0.08, 0.3, "#2a2a2a"); v.cube(0, 1.2, 0, 0.48, 0.12, 0.46, "#6a4a2a"); for (const z of [-0.1, 0.1]) v.cube(0, 0.08, z, 0.16, 0.2, 0.14, "#3a3a4a"); }), M, 20, G);
    this.towers = new Pool(geo((v) => {
      for (let k = 0; k < 6; k++) v.box(-1.1 + (k % 2) * 0.05, k * 1.2, -1.1, 1.1 - (k % 2) * 0.05, k * 1.2 + 1.2, 1.1, k % 2 ? "#5a4a5a" : "#6a5a6a", { ao: 0.3 });
      for (let k = 0; k < 4; k++) v.box(-1.3 + k * 0.7, 7.2, -1.3, -0.9 + k * 0.7, 7.8, 1.3, "#5a4a5a");
      v.box(-0.06, 7.2, -0.06, 0.06, 9.6, 0.06, "#3a2a1a"); v.box(0.06, 8.6, -0.04, 1.3, 9.5, 0.04, "#c83a3a");
      v.box(0.8, 3.2, 1.1, 1.0, 3.8, 1.12, "#ff3a3a", { glow: 1 }); v.box(-1.0, 5.6, 1.1, -0.8, 6.2, 1.12, "#ff3a3a", { glow: 1 });
    }), M, 8, G, { shadow: shadows });
    this.beacon = new Pool(geo((v) => { v.box(-1, 0, -1, 1, 0.5, 1, "#3a3a48"); v.box(-0.6, 0.5, -0.6, 0.6, 2.6, 0.6, "#4a4a5a"); for (const [x, z] of [[-1, -1], [0.8, -1], [-1, 0.8], [0.8, 0.8]]) v.box(x, 0.5, z, x + 0.2, 1.4, z + 0.2, "#5a5a6a"); v.box(-0.7, 2.6, -0.7, 0.7, 2.8, 0.7, "#5a5a6a"); }), M, 2, G, { shadow: shadows });
    this.beaconGlow = new Pool(new THREE.BoxGeometry(1, 1, 1), GL, 6, G, { order: 4 });
    this.gates = new Pool(geo((v) => {
      for (const z of [-1.6, 1.6]) { v.box(-0.6, 0, z - 0.6, 0.6, 5.2, z + 0.6, "#4a4a58", { ao: 0.3 }); v.box(-0.7, 5.2, z - 0.7, 0.7, 5.6, z + 0.7, "#5a5a6a"); v.box(-0.2, 2.5, z - 0.62, 0.2, 3.5, z + 0.62, "#ffcf3a", { glow: 0.9 }); }
      v.box(-0.6, 5.6, -2.3, 0.6, 6.3, 2.3, "#4a4a58"); v.box(-0.15, 5.75, -0.6, 0.15, 6.15, 0.6, "#ffcf3a", { glow: 1 });
    }), M, 3, G, { shadow: shadows });
    this.gateField = new Pool(new THREE.BoxGeometry(1, 1, 1), GL, 3, G, { order: 4 });
    this.portal = new Pool(geo((v) => { for (const z of [-1.4, 1.4]) v.box(-0.4, 0, z - 0.4, 0.4, 4.4, z + 0.4, "#2a2040"); v.box(-0.4, 4.4, -1.8, 0.4, 5, 1.8, "#2a2040"); for (let k = 0; k < 6; k++) v.box(-0.42, 0.3 + k * 0.7, -1.82, 0.42, 0.5 + k * 0.7, -1.78, "#c86aff", { glow: 1 }); }), M, 1, G);
    this.portalGlow = new Pool(new THREE.BoxGeometry(1, 1, 1), GL, 4, G, { order: 4 });
    this.crates = new Pool(geo((v) => { v.cube(0, 0.45, 0, 0.9, 0.9, 0.9, "#b5824a", { ao: 0.2 }); for (const y of [0.04, 0.86]) v.box(-0.47, y, -0.47, 0.47, y + 0.08, 0.47, "#7a5230"); for (const x of [-0.47, 0.39]) v.box(x, 0, 0.45, x + 0.08, 0.9, 0.47, "#7a5230"); }), M, 24, G, { shadow: shadows });
    this.hazards = new Pool(geo((v) => { v.cube(0, 0.45, 0, 0.9, 0.9, 0.9, "#e8402a", { ao: 0.2 }); v.box(-0.47, 0.3, -0.47, 0.47, 0.6, 0.47, "#1c1c22"); for (let k = 0; k < 4; k++) v.box(-0.45 + k * 0.24, 0.3, 0.46, -0.33 + k * 0.24, 0.6, 0.47, "#ffb21e"); v.cube(0, 0.95, 0, 0.12, 0.12, 0.12, "#ffd23a", { glow: 1.2 }); }), M, 24, G, { shadow: shadows });
    this.chests = new Pool(geo((v) => { v.box(-0.5, 0, -0.35, 0.5, 0.55, 0.35, "#8a5a2a"); v.box(-0.52, 0.55, -0.37, 0.52, 0.8, 0.37, "#a06a32"); v.box(-0.52, 0.48, -0.37, 0.52, 0.56, 0.37, "#ffcf3a", { glow: 0.5 }); v.box(-0.08, 0.36, 0.35, 0.08, 0.6, 0.39, "#ffcf3a", { glow: 0.8 }); }), M, 6, G);
    this.tracers = new Pool(new THREE.BoxGeometry(1, 1, 1), GL, 220, G, { order: 5 });
    this.orbs = new Pool(new THREE.IcosahedronGeometry(1, 1), GL, 60, G, { order: 5 });
    this.rockets = new Pool(geo((v) => { v.box(-0.35, -0.08, -0.08, 0.25, 0.08, 0.08, "#5a6a4a"); v.box(0.25, -0.06, -0.06, 0.4, 0.06, 0.06, "#e8402a"); v.box(-0.4, -0.16, -0.02, -0.25, 0.16, 0.02, "#3a4a2a"); }), M, 24, G);
    this.bombs = new Pool(geo((v) => { v.cube(0, 0, 0, 0.34, 0.34, 0.34, "#2a2e36"); v.cube(0, 0.22, 0, 0.1, 0.1, 0.1, "#9aa0aa"); v.cube(0, 0.3, 0, 0.06, 0.06, 0.06, "#ffd23a", { glow: 1.5 }); }), M, 24, G);
    this.bolts = new Pool(geo((v) => { v.box(-0.4, -0.03, -0.03, 0.3, 0.03, 0.03, "#6a4a2a"); v.box(0.3, -0.05, -0.05, 0.42, 0.05, 0.05, "#c8d0d8"); v.box(-0.42, -0.08, -0.01, -0.3, 0.08, 0.01, "#e8e0cc"); }), M, 40, G);
    this.balls = new Pool(new THREE.IcosahedronGeometry(1, 0), M, 60, G);
    this.boulders = new Pool(geo((v) => { v.cube(0, 0, 0, 1, 1, 1, "#7d8088", { ao: 0.2 }); v.cube(0.2, 0.3, 0.1, 0.6, 0.5, 0.7, "#6d7078"); }), M, 12, G, { shadow: shadows });
    this.warns = new Pool(new THREE.BoxGeometry(1, 0.06, 1), this.warnMat, 24, G, { order: 3 });
    this.beams = new Pool(new THREE.BoxGeometry(1, 1, 1), GL, 40, G, { order: 5 });
    this.turret = new Pool(geo((v) => { v.box(-0.4, 0, -0.4, 0.4, 0.3, 0.4, "#3a3f4a"); v.box(-0.08, 0.3, -0.08, 0.08, 0.7, 0.08, "#5a5f6a"); v.box(-0.3, 0.7, -0.25, 0.3, 1.05, 0.25, "#4a5060"); v.box(0.3, 0.8, -0.06, 0.85, 0.95, 0.06, "#2a2e36"); v.box(-0.05, 0.85, 0.25, 0.15, 0.95, 0.27, "#5ad8ff", { glow: 1.2 }); }), M, 2, G);
  }
  get all(): Pool[] { return [this.coins, this.hearts, this.medkits, this.powers, this.packs, this.gunCrates, this.relics, this.relicGlow, this.spawners, this.spawnCore, this.cages, this.villagers, this.towers, this.beacon, this.beaconGlow, this.gates, this.gateField, this.portal, this.portalGlow, this.crates, this.hazards, this.chests, this.tracers, this.orbs, this.rockets, this.bombs, this.bolts, this.balls, this.boulders, this.warns, this.beams, this.turret]; }
  begin() { for (const p of this.all) p.begin(); }
  end() { for (const p of this.all) p.end(); }
  /** a glowing beam / tracer from (x0, y0) to (x1, y1) at depth z, thickness w */
  beam(pool: Pool, x0: number, y0: number, x1: number, y1: number, z: number, w: number, col: THREE.Color) {
    const dx = x1 - x0, dy = y1 - y0, len = Math.sqrt(dx * dx + dy * dy) || 0.001;
    pool.add((x0 + x1) / 2, (y0 + y1) / 2, z, len, 0, Math.atan2(dy, dx), col, w, w);
  }
  dispose() { for (const p of this.all) p.dispose(); this.mat.dispose(); this.glowMat.dispose(); this.warnMat.dispose(); this.group.removeFromParent(); }
}

/** the hero's guns as models, held in the hand: built once per gun, drawn as one mesh */
export function gunGeo(id: string) {
  const v = new Vox(), dark = "#2a2e36", mid = "#4a505c", hi = "#8a93a4";
  switch (id) {
    case "pistol": v.box(0, -0.06, -0.05, 0.34, 0.06, 0.05, mid); v.box(-0.02, -0.22, -0.045, 0.08, -0.06, 0.045, dark); v.box(0.3, -0.03, -0.03, 0.38, 0.03, 0.03, dark); break;
    case "smg": v.box(-0.05, -0.07, -0.06, 0.42, 0.07, 0.06, mid); v.box(0.05, -0.3, -0.04, 0.13, -0.07, 0.04, dark); v.box(0.2, -0.26, -0.04, 0.27, -0.07, 0.04, dark); v.box(0.42, -0.03, -0.03, 0.55, 0.03, 0.03, dark); break;
    case "shotgun": v.box(-0.2, -0.07, -0.06, 0.62, 0.05, 0.06, "#6a4a2a"); v.box(0.1, 0.05, -0.05, 0.75, 0.13, 0.05, dark); v.box(0.25, -0.12, -0.06, 0.5, -0.04, 0.06, "#8a5a32"); break;
    case "rifle": v.box(-0.3, -0.08, -0.06, 0.55, 0.06, 0.06, mid); v.box(0.55, -0.03, -0.03, 0.85, 0.03, 0.03, dark); v.box(0.05, -0.3, -0.04, 0.15, -0.08, 0.04, dark); v.box(0.1, 0.06, -0.03, 0.35, 0.12, 0.03, hi); v.box(-0.4, -0.12, -0.05, -0.3, 0.05, 0.05, dark); break;
    case "minigun": v.box(-0.2, -0.12, -0.12, 0.3, 0.12, 0.12, dark); for (const [y, z] of [[0.05, 0.05], [-0.05, 0.05], [0.05, -0.05], [-0.05, -0.05]]) v.box(0.3, y - 0.025, z - 0.025, 0.95, y + 0.025, z + 0.025, hi); v.box(0.1, -0.3, -0.04, 0.2, -0.12, 0.04, mid); break;
    case "sniper": v.box(-0.35, -0.07, -0.05, 0.55, 0.05, 0.05, "#3a4a3a"); v.box(0.55, -0.025, -0.025, 1.15, 0.025, 0.025, dark); v.box(0.05, 0.05, -0.04, 0.4, 0.14, 0.04, dark); v.box(0.39, 0.07, -0.03, 0.41, 0.12, 0.03, "#7ae8ff", { glow: 1 }); break;
    case "rocket": v.box(-0.35, -0.1, -0.1, 0.65, 0.1, 0.1, "#4a5a3a"); v.box(0.65, -0.12, -0.12, 0.72, 0.12, 0.12, dark); v.box(0.0, -0.3, -0.04, 0.1, -0.1, 0.04, dark); v.box(0.1, 0.1, -0.03, 0.3, 0.18, 0.03, mid); break;
    case "laser": v.box(-0.15, -0.08, -0.07, 0.55, 0.08, 0.07, "#e8eef8"); v.box(0.55, -0.04, -0.04, 0.68, 0.04, 0.04, "#ff3a6a", { glow: 1.2 }); v.box(0.0, -0.28, -0.04, 0.1, -0.08, 0.04, mid); v.box(0.1, -0.09, 0.07, 0.45, -0.03, 0.08, "#ff3a6a", { glow: 1 }); break;
    case "flamer": v.box(-0.2, -0.08, -0.07, 0.6, 0.06, 0.07, "#8a3a2a"); v.box(-0.3, -0.25, -0.1, -0.05, 0.12, 0.1, "#e8402a"); v.box(0.6, -0.05, -0.05, 0.72, 0.05, 0.05, dark); v.box(0.68, -0.12, -0.02, 0.72, -0.05, 0.02, "#ffb21e", { glow: 1.4 }); break;
    case "tesla": v.box(-0.15, -0.08, -0.07, 0.4, 0.08, 0.07, mid); for (let k = 0; k < 3; k++) v.box(0.4 + k * 0.1, -0.09, -0.09, 0.45 + k * 0.1, 0.09, 0.09, "#7ae8ff", { glow: 1.1 }); v.box(0.7, -0.03, -0.03, 0.78, 0.03, 0.03, "#ffffff", { glow: 1.5 }); v.box(0.0, -0.28, -0.04, 0.1, -0.08, 0.04, dark); break;
    case "plasma": v.box(-0.2, -0.12, -0.1, 0.5, 0.1, 0.1, "#3a2a5a"); v.box(0.1, -0.06, 0.1, 0.4, 0.06, 0.12, "#b06aff", { glow: 1.2 }); v.box(0.5, -0.08, -0.08, 0.66, 0.08, 0.08, "#b06aff", { glow: 1.2 }); v.box(0.0, -0.3, -0.04, 0.1, -0.12, 0.04, dark); break;
  }
  return v.geometry();
}
/** the jetpack on the hero's back */
export function jetpackGeo() {
  const v = new Vox();
  for (const z of [-0.12, 0.12]) { v.box(-0.12, -0.32, z - 0.1, 0.12, 0.2, z + 0.1, "#9aa6b8"); v.box(-0.1, -0.42, z - 0.08, 0.1, -0.32, z + 0.08, "#3a3f4a"); v.box(-0.13, 0.12, z - 0.11, 0.13, 0.2, z + 0.11, "#e83a3a"); }
  v.box(-0.08, -0.2, -0.03, 0.08, 0.12, 0.03, "#3a3f4a"); v.box(-0.14, -0.05, -0.24, -0.1, 0.05, 0.24, "#ffd23a", { glow: 0.6 });
  return v.geometry();
}
