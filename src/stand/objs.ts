// Last Block Standing — voxel models for the things a stage is about and the things you pick up: generators (dead,
// then roaring with their lamps lit), the horde's nests (pulsing mounds of hive), supply crates, signal beacons, the
// radio van / evac bus / barricade you defend, survivor cages and the evac flare pad, coins, hearts, power-weapon
// crates and power-ups, Ozzy's turret, Pip's boom dummy, grenades, rockets, plasma bolts, acid and boulders.
// Each returns a lit model and a glowing one (drawn unlit, so it shines at night).
import * as THREE from "three";
import { Vox, sprite } from "./vox";
import { shade } from "./util";

export interface Model { lit: THREE.BufferGeometry; glow: THREE.BufferGeometry }
const done = (v: Vox, g: Vox): Model => ({ lit: v.geometry(), glow: g.geometry() });

export function generatorModel(accent: string): Model {
  const v = new Vox(), g = new Vox();
  v.box(-1.4, 0, -0.9, 1.4, 0.3, 0.9, "#3A3A40");
  v.box(-1.2, 0.3, -0.75, 1.2, 1.6, 0.75, "#E8A33A", { ao: 0.2 });
  v.box(-1.22, 0.9, -0.77, 1.22, 1.05, 0.77, "#2A2A30");
  for (let i = 0; i < 5; i++) v.box(-1.0 + i * 0.45, 0.45, 0.75, -0.8 + i * 0.45, 0.8, 0.79, "#5A5A66");
  v.box(0.5, 1.6, -0.3, 0.8, 2.3, 0.0, "#5A5A66"); v.box(0.45, 2.3, -0.35, 0.85, 2.4, 0.05, "#2A2A30");
  v.box(-0.9, 1.6, -0.4, -0.2, 1.9, 0.4, "#8A8A96");
  g.box(-0.9, 1.22, 0.76, -0.5, 1.45, 0.8, accent); g.box(-0.3, 1.22, 0.76, 0.1, 1.45, 0.8, "#7CFF4F");
  g.box(-0.08, 2.4, -0.08, 0.08, 2.9, 0.08, "#FFE8A8");
  return done(v, g);
}
export function nestModel(): Model {
  const v = new Vox(), g = new Vox();
  for (let i = 0; i < 6; i++) { const s = 2.4 - i * 0.38; v.box(-s, i * 0.6, -s * 0.9, s, i * 0.6 + 0.62, s * 0.9, i % 2 ? "#6A2A5A" : "#7A3A4A", { ao: 0.15 }); }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; v.box(Math.cos(a) * 2.4 - 0.3, 0, Math.sin(a) * 2.2 - 0.3, Math.cos(a) * 2.4 + 0.3, 0.8 + (i % 3) * 0.3, Math.sin(a) * 2.2 + 0.3, "#5A2244"); g.box(Math.cos(a) * 1.6 - 0.18, 0.7 + (i % 3) * 0.5, Math.sin(a) * 1.5 - 0.18, Math.cos(a) * 1.6 + 0.18, 1.0 + (i % 3) * 0.5, Math.sin(a) * 1.5 + 0.18, i % 2 ? "#C84AFF" : "#7CFF4F"); }
  g.box(-0.5, 3.4, -0.5, 0.5, 3.9, 0.5, "#FF3A8A");
  for (let i = 0; i < 5; i++) v.box(-0.2 + i * 0.1, 3.7, -0.15, -0.1 + i * 0.1, 4.4 + (i % 2) * 0.3, -0.05, "#E8DCC0");
  return done(v, g);
}
export function crateModel(): Model {
  const v = new Vox(), g = new Vox();
  v.box(-0.7, 0, -0.7, 0.7, 1.2, 0.7, "#4A6A3A", { ao: 0.2 });
  for (const y of [0.05, 1.05]) v.box(-0.72, y, -0.72, 0.72, y + 0.1, 0.72, "#2E3A26");
  g.box(-0.72, 0.5, -0.74, 0.72, 0.66, 0.74, "#FFD23F");
  v.box(-0.25, 0.4, 0.71, 0.25, 0.8, 0.74, "#F4F4F4"); v.box(-0.1, 0.45, 0.73, 0.1, 0.75, 0.76, "#E8343A"); v.box(-0.2, 0.55, 0.73, 0.2, 0.65, 0.76, "#E8343A");
  return done(v, g);
}
export function beaconModel(): Model {
  const v = new Vox(), g = new Vox();
  v.box(-0.9, 0, -0.9, 0.9, 0.5, 0.9, "#5A5A66", { ao: 0.2 });
  v.box(-0.15, 0.5, -0.15, 0.15, 3.6, 0.15, "#8A8A96");
  v.box(-0.7, 3.6, -0.7, 0.7, 3.9, 0.7, "#3A3A40");
  g.box(-0.5, 3.9, -0.5, 0.5, 4.6, 0.5, "#FF5A2A"); g.box(-0.3, 4.6, -0.3, 0.3, 5.1, 0.3, "#FFD23F");
  return done(v, g);
}
export function defendModel(kind: "van" | "bus" | "barricade", accent: string): Model {
  const v = new Vox(), g = new Vox();
  if (kind === "van") {
    v.box(-1.2, 0.4, -2.6, 1.2, 2.5, 2.4, "#F4F0E6", { ao: 0.2 }); v.box(-1.1, 1.5, 2.4, 1.1, 2.3, 2.46, "#9AD0F0");
    v.box(-1.22, 1.0, -2.2, 1.22, 1.3, 1.8, accent);
    for (const sx of [-1, 1]) for (const sz of [-1.7, 1.6]) v.box(sx * 1.2 - 0.18, 0, sz - 0.42, sx * 1.2 + 0.18, 0.8, sz + 0.42, "#1A1A20");
    v.box(-0.1, 2.5, -0.1, 0.1, 3.4, 0.1, "#8A8A96");
    for (let i = 0; i < 5; i++) { const s = 0.3 + i * 0.22; v.box(-s, 3.4 + i * 0.12, -0.6 + i * 0.05, s, 3.5 + i * 0.12, -0.5 + i * 0.05, "#E8E8EE"); }
    g.box(-0.15, 4.1, -0.15, 0.15, 4.3, 0.15, "#FF3A3A"); g.box(-1, 2.5, 0.6, -0.4, 2.7, 1.2, "#3AF0FF");
  } else if (kind === "bus") {
    v.box(-1.4, 0.4, -5.2, 1.4, 3.1, 5.2, "#FFC81E", { ao: 0.2 });
    for (let i = 0; i < 6; i++) for (const sx of [-1, 1]) g.box(sx * 1.41 - 0.02, 1.7, -4.4 + i * 1.5, sx * 1.41 + 0.02, 2.6, -3.4 + i * 1.5, "#FFE8A8");
    v.box(-1.41, 0.9, -5.2, 1.41, 1.15, 5.2, "#2A2A30");
    for (let i = 0; i < 5; i++) v.box(-1.2 + i * 0.6, 3.1, -4 + (i % 2), -0.8 + i * 0.6, 3.6, -1 + (i % 2), "#8A6A4A");
    for (const sx of [-1, 1]) for (const sz of [-3.5, 3.3]) v.box(sx * 1.4 - 0.2, 0, sz - 0.5, sx * 1.4 + 0.2, 0.9, sz + 0.5, "#1A1A20");
    g.box(-1.2, 2.9, 5.2, 1.2, 3.1, 5.26, accent);
  } else {
    for (let i = 0; i < 4; i++) { const x = -3.6 + i * 2.4; v.rotated(x, 0.8, 0, 0, 0, i % 2 ? 0.2 : -0.2, () => v.box(x - 1.2, 0.2, -0.3, x + 1.2, 1.6, 0.3, i % 2 ? "#8A6A4A" : "#7A5A3A", { ao: 0.2 })); v.box(x - 0.15, 0, -0.6, x + 0.15, 2.0, -0.3, "#5A5A66"); }
    v.box(-4.8, 0, -0.9, 4.8, 0.5, 0.9, "#A8986A"); for (let i = 0; i < 6; i++) v.box(-4.6 + i * 1.6, 0.5, -0.7, -3.2 + i * 1.6, 0.9, 0.7, "#B8A878");
    for (let i = 0; i < 5; i++) g.box(-4 + i * 2, 2.0, -0.45, -3.8 + i * 2, 2.25, -0.25, i % 2 ? accent : "#FF3A3A");
  }
  return done(v, g);
}
export function cageModel(): Model {
  const v = new Vox(), g = new Vox();
  v.box(-1.3, 0, -1.3, 1.3, 0.25, 1.3, "#5A5A66");
  for (let i = 0; i < 6; i++) { const t = -1.2 + i * 0.48; v.box(t - 0.05, 0.25, -1.25, t + 0.05, 2.6, -1.15, "#8A8A96"); v.box(t - 0.05, 0.25, 1.15, t + 0.05, 2.6, 1.25, "#8A8A96"); v.box(-1.25, 0.25, t - 0.05, -1.15, 2.6, t + 0.05, "#8A8A96"); v.box(1.15, 0.25, t - 0.05, 1.25, 2.6, t + 0.05, "#8A8A96"); }
  v.box(-1.3, 2.6, -1.3, 1.3, 2.8, 1.3, "#5A5A66");
  g.box(-0.2, 2.8, -0.2, 0.2, 3.0, 0.2, "#FFD23F");
  return done(v, g);
}
export function evacModel(accent: string): Model {
  const v = new Vox(), g = new Vox();
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; g.box(Math.cos(a) * 4 - 0.3, 0.02, Math.sin(a) * 4 - 0.3, Math.cos(a) * 4 + 0.3, 0.08, Math.sin(a) * 4 + 0.3, i % 2 ? accent : "#FFFFFF"); }
  v.box(-0.12, 0, -0.12, 0.12, 1.4, 0.12, "#8A8A96");
  g.box(-0.25, 1.4, -0.25, 0.25, 1.9, 0.25, "#FF3A3A");
  g.box(-1.6, 0.02, -0.25, 1.6, 0.08, 0.25, "#FFFFFF"); g.box(-0.25, 0.02, -1.6, 0.25, 0.08, 1.6, "#FFFFFF");
  return done(v, g);
}
// ------------------------------------------------------------------ pickups
export function coinModel(): Model {
  const v = new Vox(), g = new Vox();
  sprite(["..xxxx..", ".xyyyyx.", "xyyzzyyx", "xyzyyyyx", "xyzyyyyx", "xyyzzyyx", ".xyyyyx.", "..xxxx.."], { x: "#C86A17", y: "#FFB627", z: "#FFF0B0" }, 2, 0.06, g);
  void v; return { lit: new Vox().box(0, 0, 0, 0.001, 0.001, 0.001, "#000").geometry(), glow: g.geometry() };
}
export function heartModel(): Model {
  const g = new Vox();
  sprite([".xx.xx.", "xyyxyyx", "xyyyyyx", "xyyyyyx", ".xyyyx.", "..xyx..", "...x..."], { x: "#A8142E", y: "#FF3A5A" }, 3, 0.09, g);
  g.box(-0.18, 0.42, 0.12, -0.08, 0.5, 0.16, "#FFFFFF");
  return { lit: new Vox().box(0, 0, 0, 0.001, 0.001, 0.001, "#000").geometry(), glow: g.geometry() };
}
export function powerCrateModel(color: string): Model {
  const v = new Vox(), g = new Vox();
  v.box(-0.55, 0, -0.55, 0.55, 0.9, 0.55, "#2A2A3A", { ao: 0.2 });
  g.box(-0.57, 0.36, -0.57, 0.57, 0.52, 0.57, color);
  g.box(-0.2, 0.9, -0.2, 0.2, 1.0, 0.2, color);
  sprite(["..x..", ".xxx.", "xxxxx", "..x..", "..x.."], { x: "#FFFFFF" }, 1, 0.08, g, [0, 0.25, 0.58]);
  return done(v, g);
}
export function boostModel(color: string, kind: "nuke" | "x2" | "shield"): Model {
  const v = new Vox(), g = new Vox();
  v.box(-0.45, 0, -0.45, 0.45, 0.8, 0.45, shade(color, -0.5), { ao: 0.2 });
  const rows = kind === "nuke" ? [".x.x.", "xxxxx", ".xxx.", "xxxxx", ".x.x."] : kind === "x2" ? ["x.x.xx", ".x...x", "x.x.x.", "....xx", "......"] : [".xxx.", "xxxxx", "xxxxx", ".xxx.", "..x.."];
  sprite(rows, { x: color }, 1, 0.1, g, [0, 0.15, 0.48]);
  g.box(-0.47, 0.3, -0.47, 0.47, 0.42, 0.47, color);
  return done(v, g);
}
// ------------------------------------------------------------------ the squad's toys
export function turretModel(): Model {
  const v = new Vox(), g = new Vox();
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; v.rotated(0, 0, 0, a, 0, 0, () => v.box(-0.08, 0, 0, 0.08, 0.1, 1.0, "#5A5A66")); }
  v.box(-0.12, 0, -0.12, 0.12, 1.0, 0.12, "#8A8A96");
  v.box(-0.5, 1.0, -0.6, 0.5, 1.5, 0.5, "#E8A33A", { ao: 0.2 });
  for (const x of [-0.18, 0.18]) v.box(x - 0.07, 1.15, 0.5, x + 0.07, 1.3, 1.4, "#2A2A30");
  g.box(-0.2, 1.5, -0.2, 0.2, 1.62, 0.2, "#3AF0FF");
  return done(v, g);
}
export function decoyModel(): Model {
  const v = new Vox(), g = new Vox();
  v.box(-0.1, 0, -0.1, 0.1, 1.0, 0.1, "#8A6A4A");
  v.box(-0.4, 1.0, -0.25, 0.4, 1.9, 0.25, "#E8A33A", { ao: 0.2 });
  v.box(-0.3, 1.9, -0.3, 0.3, 2.5, 0.3, "#F2C8A0");
  v.box(-0.8, 1.6, -0.08, 0.8, 1.72, 0.08, "#8A6A4A");
  g.box(-0.14, 2.1, 0.3, -0.04, 2.2, 0.32, "#1E1E2A"); g.box(0.04, 2.1, 0.3, 0.14, 2.2, 0.32, "#1E1E2A");
  for (let i = 0; i < 4; i++) g.box(-0.36, 1.1 + i * 0.2, 0.25, 0.36, 1.18 + i * 0.2, 0.28, i % 2 ? "#FF3A3A" : "#FFD23F");
  return done(v, g);
}
export function projModel(kind: "nade" | "rocket" | "plasma" | "acid" | "boulder"): Model {
  const v = new Vox(), g = new Vox();
  if (kind === "nade") { v.box(-0.12, -0.12, -0.12, 0.12, 0.12, 0.12, "#3A4A2A"); g.box(-0.05, 0.12, -0.05, 0.05, 0.18, 0.05, "#FFD23F"); }
  if (kind === "rocket") { v.box(-0.1, -0.1, -0.5, 0.1, 0.1, 0.4, "#5A6A3A"); v.box(-0.12, -0.12, 0.4, 0.12, 0.12, 0.55, "#E8343A"); g.box(-0.08, -0.08, -0.6, 0.08, 0.08, -0.5, "#FFB060"); }
  if (kind === "plasma") { g.box(-0.18, -0.18, -0.3, 0.18, 0.18, 0.3, "#7CFF4F"); g.box(-0.1, -0.1, -0.5, 0.1, 0.1, 0.5, "#E8FFE0"); }
  if (kind === "acid") { g.box(-0.2, -0.2, -0.2, 0.2, 0.2, 0.2, "#B8FF3A"); v.box(-0.12, 0.1, -0.12, 0.12, 0.3, 0.12, "#7AC82E"); }
  if (kind === "boulder") { v.box(-0.8, -0.8, -0.8, 0.8, 0.8, 0.8, "#7A7470", { ao: 0.2 }); v.box(-0.6, 0.8, -0.5, 0.5, 1.0, 0.6, "#8A847E"); v.box(0.8, -0.4, -0.4, 1.0, 0.5, 0.5, "#6A6460"); }
  if (v.empty) v.box(0, 0, 0, 0.001, 0.001, 0.001, "#000");
  if (g.empty) g.box(0, 0, 0, 0.001, 0.001, 0.001, "#000");
  return done(v, g);
}
