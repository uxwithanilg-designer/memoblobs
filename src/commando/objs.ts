// Cubeland Commando — voxel models for the things a phase is about and the things you pick up: Rift crystals (the
// portals' hearts you shoot to seal them), purifier totems (dark, then blazing green), villager cages and the village
// bell, glowing ore crystals, the village's houses, lanterns, the minecart and its rails, TNT blocks with lit fuses,
// gems, hearts, power-weapon crates and power-ups, Pixel's sentry block, Mara's powder keg, and everything that flies:
// dynamite, pumpkins, rockets, plasma, arrows, fireballs and boulders. Each returns a lit model and a glowing one
// (drawn unlit, so it shines at night).
import * as THREE from "three";
import { Vox, sprite } from "./vox";
import { shade } from "./util";

export interface Model { lit: THREE.BufferGeometry; glow: THREE.BufferGeometry }
const done = (v: Vox, g: Vox): Model => { if (v.empty) v.box(0, 0, 0, 0.001, 0.001, 0.001, "#000"); if (g.empty) g.box(0, 0, 0, 0.001, 0.001, 0.001, "#000"); return { lit: v.geometry(), glow: g.geometry() }; };

/** a Rift crystal on a broken base: shoot it to seal its portal */
export function riftModel(rift: string): Model {
  const v = new Vox(), g = new Vox();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; v.box(Math.cos(a) * 2.2 - 0.5, 0, Math.sin(a) * 2.2 - 0.5, Math.cos(a) * 2.2 + 0.5, 0.6 + (i % 3) * 0.5, Math.sin(a) * 2.2 + 0.5, i % 2 ? "#2A2038" : "#342848"); }
  v.box(-1.4, 0, -1.4, 1.4, 0.5, 1.4, "#1E182C");
  for (let s = 0; s < 6; s++) { const f = 0.9 - s * 0.12; g.box(-f, 0.5 + s * 0.7, -f, f, 1.2 + s * 0.7, f, s % 2 ? rift : "#F4E8FF"); }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; g.rotated(Math.cos(a) * 1.3, 0.5, Math.sin(a) * 1.3, a, 0.3, 0.2, () => g.box(Math.cos(a) * 1.3 - 0.2, 0.5, Math.sin(a) * 1.3 - 0.2, Math.cos(a) * 1.3 + 0.2, 2.2, Math.sin(a) * 1.3 + 0.2, rift)); }
  return done(v, g);
}
/** a purifier totem: stacked carved blocks with a crystal on top */
export function totemModel(accent: string): Model {
  const v = new Vox(), g = new Vox();
  v.box(-1.2, 0, -1.2, 1.2, 0.4, 1.2, "#8A8A80", { ao: 0.2 });
  const cs = ["#5A8A3A", "#C8A050", "#3A7AA8", "#B8543A"];
  for (let i = 0; i < 4; i++) { v.box(-0.7, 0.4 + i * 0.9, -0.7, 0.7, 1.3 + i * 0.9, 0.7, cs[i], { ao: 0.12 }); v.box(-0.45, 0.6 + i * 0.9, 0.69, -0.15, 0.85 + i * 0.9, 0.73, "#1E1E24", { ao: 0 }); v.box(0.15, 0.6 + i * 0.9, 0.69, 0.45, 0.85 + i * 0.9, 0.73, "#1E1E24", { ao: 0 }); v.box(-0.3, 0.45 + i * 0.9, 0.69, 0.3, 0.55 + i * 0.9, 0.73, "#1E1E24", { ao: 0 }); for (const sx of [-1, 1]) v.box(sx * 0.7, 0.8 + i * 0.9, -0.2, sx * 1.0, 1.0 + i * 0.9, 0.2, shade(cs[i], -0.15)); }
  g.box(-0.35, 4.0, -0.35, 0.35, 4.9, 0.35, accent); g.box(-0.18, 4.9, -0.18, 0.18, 5.2, 0.18, "#FFFFFF");
  for (let i = 0; i < 4; i++) g.box(-0.46, 0.64 + i * 0.9, 0.72, -0.36, 0.74 + i * 0.9, 0.75, accent);
  return done(v, g);
}
export function cageModel(): Model {
  const v = new Vox(), g = new Vox();
  v.box(-1.3, 0, -1.3, 1.3, 0.3, 1.3, "#5A4A3A");
  for (let i = 0; i < 6; i++) { const t = -1.2 + i * 0.48; v.box(t - 0.06, 0.3, -1.25, t + 0.06, 2.6, -1.13, "#4A4A52"); v.box(t - 0.06, 0.3, 1.13, t + 0.06, 2.6, 1.25, "#4A4A52"); v.box(-1.25, 0.3, t - 0.06, -1.13, 2.6, t + 0.06, "#4A4A52"); v.box(1.13, 0.3, t - 0.06, 1.25, 2.6, t + 0.06, "#4A4A52"); }
  v.box(-1.35, 2.6, -1.35, 1.35, 2.85, 1.35, "#3A2A44");
  g.box(-0.25, 2.85, -0.25, 0.25, 3.1, 0.25, "#C84AFF");
  for (let i = 0; i < 4; i++) g.box(-1.36, 1.2 + i * 0.3, -1.36, -1.3, 1.3 + i * 0.3, -1.1, "#C84AFF");
  return done(v, g);
}
/** the village bell under a little roof: walk freed villagers here */
export function bellModel(accent: string): Model {
  const v = new Vox(), g = new Vox();
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; g.box(Math.cos(a) * 3.8 - 0.3, 0.02, Math.sin(a) * 3.8 - 0.3, Math.cos(a) * 3.8 + 0.3, 0.08, Math.sin(a) * 3.8 + 0.3, i % 2 ? accent : "#FFFFFF"); }
  for (const x of [-1.2, 1.2]) v.box(x - 0.15, 0, -0.15, x + 0.15, 3.4, 0.15, "#6A4A2E");
  for (let s = 0; s < 3; s++) v.box(-1.8 + s * 0.4, 3.4 + s * 0.4, -0.9 + s * 0.15, 1.8 - s * 0.4, 3.8 + s * 0.4, 0.9 - s * 0.15, "#8A3A2A");
  v.box(-0.5, 2.0, -0.5, 0.5, 2.9, 0.5, "#D8A83A"); v.box(-0.65, 1.9, -0.65, 0.65, 2.05, 0.65, "#B8882A"); g.box(-0.12, 1.7, -0.12, 0.12, 1.95, 0.12, "#FFE07A");
  return done(v, g);
}
export function oreModel(color: string): Model {
  const v = new Vox(), g = new Vox();
  v.box(-0.55, 0, -0.55, 0.55, 0.45, 0.55, "#6A6A74", { ao: 0.2 });
  g.rotated(0, 0.4, 0, 0.6, 0.2, 0.1, () => g.box(-0.22, 0.3, -0.22, 0.22, 1.3, 0.22, color));
  g.rotated(0.3, 0.4, 0.1, -0.4, -0.3, 0.3, () => g.box(0.12, 0.3, -0.05, 0.36, 0.9, 0.2, shade(color, 0.3)));
  g.rotated(-0.3, 0.4, -0.1, 0.9, 0.3, -0.3, () => g.box(-0.4, 0.3, -0.2, -0.18, 0.8, 0.02, shade(color, -0.1)));
  return done(v, g);
}
/** a villager's house (the village phase): plank walls, a pitched roof, a lit window, a chimney */
export function houseModel(i: number, night: boolean): Model {
  const v = new Vox(), g = new Vox();
  const wall = ["#E8D8B0", "#D8C098", "#F0E8D8", "#C8A878"][i % 4], roof = ["#B84A2E", "#6A4A3A", "#3A6A8A", "#5A8A3A"][i % 4], beam = "#6A4A2E";
  v.box(-2.6, 0, -2.2, 2.6, 0.4, 2.2, "#8A8A90");
  v.box(-2.4, 0.4, -2, 2.4, 3.4, 2, wall, { ao: 0.15 });
  for (const x of [-2.4, 2.25]) v.box(x, 0.4, -2.05, x + 0.15, 3.4, 2.05, beam);
  v.box(-2.45, 3.3, -2.05, 2.45, 3.45, 2.05, beam);
  for (let s = 0; s < 5; s++) v.box(-2.8 + s * 0.55, 3.45 + s * 0.45, -2.4, 2.8 - s * 0.55, 3.9 + s * 0.45, 2.4, s % 2 ? roof : shade(roof, 0.08));
  v.box(-0.5, 0.4, 2, 0.5, 2.2, 2.06, "#5A3A22"); v.box(0.25, 1.2, 2.05, 0.35, 1.35, 2.1, "#D8A83A");
  g.box(-1.9, 1.6, 2, -1.0, 2.5, 2.06, night ? "#FFD88A" : "#B8E0F4"); g.box(1.0, 1.6, 2, 1.9, 2.5, 2.06, night ? "#FFD88A" : "#B8E0F4");
  v.box(1.2, 4.0, -1.0, 1.8, 6.0, -0.4, "#7A7A80");
  for (let k = 0; k < 3; k++) v.box(-2.2 + k * 0.5, 0.4, 2.02, -1.9 + k * 0.5, 0.8, 2.4, ["#FF5A6A", "#FFD23F", "#5A8AFF"][k]);
  return done(v, g);
}
/** a lantern post: dark until you light it */
export function lanternModel(): Model {
  const v = new Vox(), g = new Vox();
  v.box(-0.9, 0, -0.9, 0.9, 0.5, 0.9, "#6A6A70", { ao: 0.2 });
  v.box(-0.16, 0.5, -0.16, 0.16, 3.4, 0.16, "#3A3A40");
  v.box(-0.7, 3.4, -0.7, 0.7, 3.6, 0.7, "#2A2A30");
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) v.box(sx * 0.6 - 0.06, 3.6, sz * 0.6 - 0.06, sx * 0.6 + 0.06, 4.6, sz * 0.6 + 0.06, "#2A2A30");
  g.box(-0.5, 3.6, -0.5, 0.5, 4.6, 0.5, "#FFD27A");
  for (let s = 0; s < 3; s++) v.box(-(0.8 - s * 0.22), 4.6 + s * 0.2, -(0.8 - s * 0.22), 0.8 - s * 0.22, 4.8 + s * 0.2, 0.8 - s * 0.22, "#2A2A30");
  return done(v, g);
}
export function cartModel(accent: string): Model {
  const v = new Vox(), g = new Vox();
  v.box(-0.9, 0.35, -1.3, 0.9, 1.4, 1.3, "#7A7A84", { ao: 0.15 });
  v.box(-0.92, 1.3, -1.32, 0.92, 1.45, 1.32, "#5A5A64");
  v.box(-0.75, 1.0, -1.15, 0.75, 1.5, 1.15, "#4A3A2E");
  for (let i = 0; i < 6; i++) g.box(-0.6 + (i % 3) * 0.4, 1.45, -0.8 + Math.floor(i / 3) * 0.9, -0.3 + (i % 3) * 0.4, 1.75, -0.5 + Math.floor(i / 3) * 0.9, i % 2 ? "#FFD23F" : "#3AF0FF");
  for (const sx of [-1, 1]) for (const sz of [-0.8, 0.8]) { v.box(sx * 0.9 - 0.08, 0.05, sz - 0.3, sx * 0.9 + 0.08, 0.65, sz + 0.3, "#2A2A30"); v.box(sx * 0.9 - 0.09, 0.28, sz - 0.08, sx * 0.9 + 0.09, 0.42, sz + 0.08, "#8A8A96"); }
  g.box(-0.95, 0.8, 1.3, 0.95, 0.95, 1.36, accent);
  return done(v, g);
}
/** one piece of track (1 m along z) */
export function railModel(): Model {
  const v = new Vox(), g = new Vox();
  v.box(-0.75, 0.0, -0.18, 0.75, 0.1, 0.18, "#6A4A2E");
  for (const sx of [-0.55, 0.55]) v.box(sx - 0.06, 0.1, -0.5, sx + 0.06, 0.2, 0.5, "#8A8A96");
  return done(v, g);
}
/** a TNT block with a sparking fuse */
export function tntModel(): Model {
  const v = new Vox(), g = new Vox();
  v.box(-0.6, 0, -0.6, 0.6, 1.2, 0.6, "#D8342E", { ao: 0.12 });
  v.box(-0.61, 0.42, -0.61, 0.61, 0.78, 0.61, "#F4F0E6");
  sprite(["x.x.x.x", "xxx.xxx", "x.x.x.x"], { x: "#2A2A30" }, 1, 0.07, v, [0, 0.49, 0.62]);
  v.box(-0.6, 1.19, -0.6, 0.6, 1.22, 0.6, "#E8E0D0");
  v.box(-0.04, 1.2, -0.04, 0.04, 1.5, 0.04, "#3A3A3A");
  g.box(-0.08, 1.48, -0.08, 0.08, 1.62, 0.08, "#FFD23F");
  return done(v, g);
}
// ------------------------------------------------------------------ pickups
export function gemModel(): Model {
  const g = new Vox();
  sprite(["..xx..", ".xyyx.", "xyzyyx", "xyyyyx", ".xyyx.", "..xx.."], { x: "#1E9A6A", y: "#3AE8A8", z: "#E8FFF4" }, 2, 0.07, g);
  return done(new Vox(), g);
}
export function heartModel(): Model {
  const g = new Vox();
  sprite([".xx.xx.", "xyyxyyx", "xyyyyyx", "xyyyyyx", ".xyyyx.", "..xyx..", "...x..."], { x: "#A8142E", y: "#FF3A5A" }, 3, 0.09, g);
  g.box(-0.18, 0.42, 0.12, -0.08, 0.5, 0.16, "#FFFFFF");
  return done(new Vox(), g);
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
// ------------------------------------------------------------------ the Guard's toys
export function sentryModel(): Model {
  const v = new Vox(), g = new Vox();
  v.box(-0.6, 0, -0.6, 0.6, 0.9, 0.6, "#8A98AC", { ao: 0.2 });
  v.box(-0.5, 0.9, -0.55, 0.5, 1.5, 0.5, "#5A6A7A");
  for (const x of [-0.2, 0.2]) v.box(x - 0.08, 1.05, 0.5, x + 0.08, 1.25, 1.4, "#2A2A30");
  g.box(-0.3, 1.25, 0.5, 0.3, 1.35, 0.55, "#3AF0FF"); g.box(-0.2, 1.5, -0.2, 0.2, 1.62, 0.2, "#3AF0FF");
  return done(v, g);
}
export function kegModel(): Model {
  const v = new Vox(), g = new Vox();
  v.box(-0.5, 0, -0.5, 0.5, 1.2, 0.5, "#8A5A32", { ao: 0.2, top: "#6A4426" });
  for (const y of [0.15, 0.95]) v.box(-0.52, y, -0.52, 0.52, y + 0.1, 0.52, "#4A4A52");
  v.box(-0.3, 0.45, 0.5, 0.3, 0.75, 0.53, "#F4F0E6"); v.box(-0.2, 0.5, 0.52, 0.2, 0.7, 0.55, "#C8342E");
  v.box(-0.03, 1.2, -0.03, 0.03, 1.5, 0.03, "#3A3A3A"); g.box(-0.07, 1.48, -0.07, 0.07, 1.6, 0.07, "#FFD23F");
  return done(v, g);
}
export type ProjKey = "nade" | "rocket" | "plasma" | "arrow" | "fireball" | "boulder" | "pumpkin";
export function projModel(kind: ProjKey): Model {
  const v = new Vox(), g = new Vox();
  if (kind === "nade") { v.box(-0.08, -0.16, -0.08, 0.08, 0.16, 0.08, "#D8342E"); v.box(-0.085, -0.04, -0.085, 0.085, 0.04, 0.085, "#F4F0E6"); g.box(-0.03, 0.16, -0.03, 0.03, 0.24, 0.03, "#FFD23F"); }
  if (kind === "pumpkin") { v.box(-0.2, -0.18, -0.2, 0.2, 0.18, 0.2, "#E8742A"); v.box(-0.04, 0.18, -0.04, 0.04, 0.28, 0.04, "#3A7A2A"); g.box(-0.12, 0.0, 0.19, 0.12, 0.08, 0.21, "#FFD23F"); }
  if (kind === "rocket") { v.box(-0.1, -0.1, -0.5, 0.1, 0.1, 0.4, "#5A6A3A"); v.box(-0.12, -0.12, 0.4, 0.12, 0.12, 0.55, "#E8343A"); g.box(-0.08, -0.08, -0.6, 0.08, 0.08, -0.5, "#FFB060"); }
  if (kind === "plasma") { g.box(-0.18, -0.18, -0.3, 0.18, 0.18, 0.3, "#FF4A4A"); g.box(-0.1, -0.1, -0.5, 0.1, 0.1, 0.5, "#FFE0E0"); }
  if (kind === "arrow") { v.box(-0.025, -0.025, -0.45, 0.025, 0.025, 0.4, "#C8A070"); v.box(-0.05, -0.05, 0.4, 0.05, 0.05, 0.55, "#8A8A96"); v.box(-0.08, -0.01, -0.5, 0.08, 0.01, -0.32, "#F4F4F4"); }
  if (kind === "fireball") { g.box(-0.22, -0.22, -0.22, 0.22, 0.22, 0.22, "#FF8A2A"); g.box(-0.14, -0.14, -0.14, 0.14, 0.14, 0.32, "#FFE07A"); }
  if (kind === "boulder") { v.box(-0.8, -0.8, -0.8, 0.8, 0.8, 0.8, "#7A7470", { ao: 0.2 }); v.box(-0.6, 0.8, -0.5, 0.5, 1.0, 0.6, "#8A847E"); v.box(0.8, -0.4, -0.4, 1.0, 0.5, 0.5, "#6A6460"); }
  return done(v, g);
}
