// Blockshot Rivals — the things on the field that aren't fighters: team flags on their poles and their bases, the Pixel
// Bomb with its blinking display, bomb-site letters, the hill beacon, supply crates under parachutes, health packs,
// Volt's shock drone, and everything that flies: arrows, rockets, paintballs, shuriken, frags, flashbangs, smoke
// cans, sticky bombs, shock orbs, lava jars and party-popper bombs. Each is a lit model plus a glowing one.
import * as THREE from "three";
import { Vox } from "./vox";
import { shade } from "./util";

export interface Model { lit: THREE.BufferGeometry; glow: THREE.BufferGeometry }
const pair = (v: Vox, g: Vox): Model => { if (g.empty) g.box(0, 0, 0, 0.001, 0.001, 0.001, "#000000"); return { lit: v.geometry(), glow: g.geometry() }; };

/** a team flag on a short pole (carried or planted); cloth along +x */
export function flagModel(color: string): Model {
  const v = new Vox(), g = new Vox();
  v.box(-0.05, 0, -0.05, 0.05, 2.6, 0.05, "#C8CCD4"); v.box(-0.09, 2.6, -0.09, 0.09, 2.72, 0.09, "#FFD23F");
  for (let i = 0; i < 6; i++) v.box(0.05 + i * 0.2, 1.7 + Math.sin(i * 0.9) * 0.05, -0.03, 0.25 + i * 0.2, 2.5 + Math.sin(i * 0.9) * 0.05, 0.03, i % 2 ? color : shade(color, 0.15), { ao: 0 });
  g.box(0.35, 1.95, -0.04, 0.85, 2.25, 0.04, "#FFFFFF");
  return pair(v, g);
}
export function flagBaseModel(color: string): Model {
  const v = new Vox(), g = new Vox();
  v.box(-1.4, 0, -1.4, 1.4, 0.25, 1.4, "#3A3E46"); v.box(-1.2, 0.25, -1.2, 1.2, 0.32, 1.2, shade(color, -0.4));
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; g.box(Math.cos(a) * 1.3 - 0.1, 0.25, Math.sin(a) * 1.3 - 0.1, Math.cos(a) * 1.3 + 0.1, 0.36, Math.sin(a) * 1.3 + 0.1, color); }
  return pair(v, g);
}
export function bombModel(): Model {
  const v = new Vox(), g = new Vox();
  v.box(-0.32, 0, -0.22, 0.32, 0.36, 0.22, "#3A3A44"); for (const x of [-0.24, -0.08, 0.08, 0.24]) v.box(x - 0.05, 0.02, -0.24, x + 0.05, 0.34, 0.24, "#C83A2A");
  v.box(-0.18, 0.36, -0.12, 0.18, 0.44, 0.12, "#1A1A22"); g.box(-0.14, 0.44, -0.08, 0.14, 0.45, 0.08, "#FF3A3A");
  v.box(-0.03, 0.44, 0.1, 0.03, 0.6, 0.13, "#8A8A96");
  return pair(v, g);
}
/** a bomb-site marker: a ring of glowing blocks and a big pixel letter on a post */
export function siteModel(letter: "A" | "B" | "C" | "K", color: string): Model {
  const v = new Vox(), g = new Vox();
  for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; g.box(Math.cos(a) * 3.2 - 0.18, 0.01, Math.sin(a) * 3.2 - 0.18, Math.cos(a) * 3.2 + 0.18, 0.06, Math.sin(a) * 3.2 + 0.18, color); }
  v.box(-0.1, 0, -0.1, 0.1, 3.4, 0.1, "#5A5E66");
  const L: Record<string, string[]> = { A: ["010", "101", "111", "101", "101"], B: ["110", "101", "110", "101", "110"], C: ["011", "100", "100", "100", "011"], K: ["000", "101", "111", "111", "000"] };
  L[letter].forEach((row, y) => [...row].forEach((ch, x) => { if (ch === "1") g.box(-0.45 + x * 0.3, 4.6 - y * 0.3, -0.06, -0.15 + x * 0.3, 4.9 - y * 0.3, 0.06, color); }));
  v.box(-0.6, 3.3, -0.08, 0.6, 5.0, -0.06, "#1A1A22");
  return pair(v, g);
}
export function crateModel(color: string): Model {
  const v = new Vox(), g = new Vox();
  v.box(-0.6, 0, -0.6, 0.6, 1.0, 0.6, "#5A6A3A", { ao: 0.15 }); v.box(-0.62, 0.42, -0.62, 0.62, 0.58, 0.62, color);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) v.box(sx * 0.6 - 0.06, 0, sz * 0.6 - 0.06, sx * 0.6 + 0.06, 1.0, sz * 0.6 + 0.06, "#3A4A2A");
  g.box(-0.2, 1.0, -0.2, 0.2, 1.04, 0.2, color);
  return pair(v, g);
}
export function chuteModel(): Model {
  const v = new Vox(), g = new Vox();
  for (let i = 0; i < 6; i++) { const x0 = -2.4 + i * 0.8; v.box(x0, 4.6 - Math.abs(i - 2.5) * 0.18, -2.2, x0 + 0.8, 4.8 - Math.abs(i - 2.5) * 0.18, 2.2, i % 2 ? "#F4F4F4" : "#E8434A", { ao: 0 }); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) v.rotated(0, 1, 0, 0, sz * 0.4, -sx * 0.4, () => v.box(-0.02, 1, -0.02, 0.02, 4.4, 0.02, "#E8E8E8", { ao: 0 }));
  return pair(v, g);
}
export function healthModel(): Model {
  const v = new Vox(), g = new Vox();
  v.box(-0.35, 0, -0.25, 0.35, 0.4, 0.25, "#F4F4F4", { ao: 0.1 });
  g.box(-0.08, 0.1, 0.251, 0.08, 0.3, 0.27, "#3EE08F"); g.box(-0.18, 0.12, 0.251, 0.18, 0.28, 0.27, "#3EE08F");
  g.box(-0.08, 0.401, -0.18, 0.08, 0.42, 0.18, "#3EE08F"); g.box(-0.18, 0.401, -0.08, 0.18, 0.42, 0.08, "#3EE08F");
  return pair(v, g);
}
export function droneModel(): Model {
  const v = new Vox(), g = new Vox();
  v.box(-0.3, -0.12, -0.3, 0.3, 0.12, 0.3, "#5A6A7A"); for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { v.box(sx * 0.3 - 0.04, -0.02, sz * 0.3 - 0.04, sx * 0.55 + 0.04, 0.02, sz * 0.55 + 0.04, "#3A3A44"); g.box(sx * 0.55 - 0.16, 0.04, sz * 0.55 - 0.16, sx * 0.55 + 0.16, 0.06, sz * 0.55 + 0.16, "#9AE8FF"); }
  g.box(-0.08, -0.06, 0.3, 0.08, 0.06, 0.32, "#FFD23F");
  return pair(v, g);
}
export type ProjKey = "arrow" | "rocket" | "paint" | "star" | "frag" | "flash" | "smoke" | "sticky" | "shock" | "lava" | "popper";
export function projModel(kind: ProjKey): Model {
  const v = new Vox(), g = new Vox();
  switch (kind) {
    case "arrow": v.box(-0.015, -0.015, -0.4, 0.015, 0.015, 0.4, "#C8A070"); g.box(-0.04, -0.04, 0.36, 0.04, 0.04, 0.46, "#3AF0FF"); v.box(-0.05, -0.005, -0.42, 0.05, 0.005, -0.3, "#F4F4F4"); break;
    case "rocket": v.box(-0.09, -0.09, -0.3, 0.09, 0.09, 0.3, "#5A6A4A"); v.box(-0.07, -0.07, 0.3, 0.07, 0.07, 0.42, "#C83A2A"); for (let i = 0; i < 4; i++) v.box(-0.16, -0.01, -0.3, 0.16, 0.01, -0.18, "#3A3A44"); g.box(-0.06, -0.06, -0.36, 0.06, 0.06, -0.3, "#FFB060"); break;
    case "paint": g.box(-0.12, -0.12, -0.12, 0.12, 0.12, 0.12, "#FF4AD8"); break;
    case "star": v.box(-0.16, -0.01, -0.03, 0.16, 0.01, 0.03, "#D8DCE4"); v.box(-0.03, -0.01, -0.16, 0.03, 0.01, 0.16, "#D8DCE4"); v.box(-0.05, -0.015, -0.05, 0.05, 0.015, 0.05, "#3A3A44"); break;
    case "frag": v.box(-0.1, -0.12, -0.1, 0.1, 0.12, 0.1, "#4A5A3A"); v.box(-0.04, 0.12, -0.04, 0.04, 0.17, 0.04, "#8A8A96"); g.box(-0.02, 0.17, -0.02, 0.02, 0.2, 0.02, "#FFD23F"); break;
    case "flash": v.box(-0.07, -0.14, -0.07, 0.07, 0.14, 0.07, "#C8CCD4"); v.box(-0.075, -0.04, -0.075, 0.075, 0.04, 0.075, "#3A3A44"); break;
    case "smoke": v.box(-0.08, -0.14, -0.08, 0.08, 0.14, 0.08, "#7A8A7A"); v.box(-0.085, 0.06, -0.085, 0.085, 0.1, 0.085, "#F4F4F4"); break;
    case "sticky": g.box(-0.11, -0.11, -0.11, 0.11, 0.11, 0.11, "#7CFF4F"); v.box(-0.06, 0.11, -0.06, 0.06, 0.15, 0.06, "#2A3A2A"); break;
    case "shock": g.box(-0.12, -0.12, -0.12, 0.12, 0.12, 0.12, "#9AE8FF"); v.box(-0.06, -0.15, -0.06, 0.06, 0.15, 0.06, "#2A3A4A"); break;
    case "lava": v.box(-0.09, -0.13, -0.09, 0.09, 0.1, 0.09, "#5A3A2A"); g.box(-0.07, -0.08, -0.07, 0.07, 0.06, 0.07, "#FF8A2A"); v.box(-0.05, 0.1, -0.05, 0.05, 0.15, 0.05, "#C8A070"); break;
    case "popper": v.box(-0.12, -0.12, -0.12, 0.12, 0.12, 0.12, "#FF8AC8"); g.box(-0.13, -0.03, -0.13, 0.13, 0.03, 0.13, "#FFD23F"); break;
  }
  return pair(v, g);
}
