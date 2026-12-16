// Cliffhanger Coach's moving models, all built from code: the riders (one shared body with sixteen hats and hairdos,
// four pairs of eyes and three mouths, posable arms and legs: the instanced rider shader picks and poses them), the
// eight open-deck coaches with their seats, wheels, lights and roof turret, the traffic, the Road Rascals' buggies,
// bikes, goo trucks and hook drones, the six boss machines, and the coins, hearts, power-ups and bomb crates.
// Pure magenta parts take each copy's body colour, pure cyan its trim colour and pure yellow glows in its trim colour.
import * as THREE from "three";
import { Builder } from "./geo";
import type { Coach } from "./gear";
import type { BossKind, CarKind } from "./regions";

export const BODY = "#ff00ff", TRIM = "#00ffff", GLOW = "#ffff00";
const GLASS = "#1d2b40", GLASS2 = "#4a6a8e", TIRE = "#1c1d22", HUB = "#c9ced8", DARK = "#2a2c33", CHROME = "#dfe4ec", HEAD = "#fff6d8", TAIL = "#ff2a3a";

// ---------------------------------------------------------------- riders
// parts: 0 torso, 1 head, 2 left arm, 3 right arm, 4 left leg, 5 right leg, 10+ hat / hair (by style), 30-33 eyes,
// 35-37 mouths, 40 backpack, 41 scarf. Slots: 0 skin, 1 top, 2 bottom, 3 hat, 4 accent, 5 black, 6 white, 7 shoes,
// 8 blush, 9 mouth, 10 visor.
export const RIDER = { shoulderY: 0.92, shoulderX: 0.29, hipY: 0.47, hipX: 0.115, neckY: 0.98, height: 1.5 };
export const HAT_COUNT = 16;
export function riderGeometry(low: boolean): THREE.BufferGeometry {
  // riders come by the dozen and are small on screen: every curved part at about 60% of its segments (45% on low)
  const b = new Builder(true, low ? 0.45 : 0.6), s = 12, hs = 9;
  const P = (part: number, slot: number, o: Record<string, number> = {}) => ({ ...o, part, slot });
  // body
  b.box(0.48, 0.5, 0.33, 0, P(0, 1, { y: 0.73 }), 0.13);
  b.box(0.47, 0.13, 0.32, 0, P(0, 2, { y: 0.52 }), 0.06);
  b.cyl(0.07, 0.08, 0.1, 0, P(0, 0, { y: 1.0 }), 8);
  for (const side of [-1, 1]) {
    const arm = side < 0 ? 2 : 3, leg = side < 0 ? 4 : 5;
    b.capsule(0.075, 0.27, 0, P(arm, 1, { x: side * RIDER.shoulderX, y: 0.74 }), s);
    b.sphere(0.08, 0, P(arm, 0, { x: side * RIDER.shoulderX, y: 0.53 }), s, hs);
    b.capsule(0.09, 0.26, 0, P(leg, 2, { x: side * RIDER.hipX, y: 0.27 }), s);
    b.box(0.15, 0.1, 0.24, 0, P(leg, 7, { x: side * RIDER.hipX, y: 0.05, z: 0.04 }), 0.045);
  }
  // head
  b.sphere(0.26, 0, P(1, 0, { y: 1.22, sy: 0.96 }), 22, 16);
  for (const side of [-1, 1]) {
    b.sphere(0.06, 0, P(1, 0, { x: side * 0.25, y: 1.21, sz: 0.6 }), 8, 6);
    b.sphere(0.05, 0, P(1, 8, { x: side * 0.14, y: 1.14, z: 0.205, sz: 0.4 }), 8, 6);
  }
  b.sphere(0.045, 0, P(1, 0, { y: 1.18, z: 0.255 }), 8, 6);
  // eyes: 30 dots, 31 wide (scared), 32 X (dizzy), 33 happy arcs
  for (const side of [-1, 1]) {
    b.sphere(0.042, 0, P(30, 5, { x: side * 0.088, y: 1.25, z: 0.228, sz: 0.55, sy: 1.15 }), 8, 6);
    b.sphere(0.07, 0, P(31, 6, { x: side * 0.095, y: 1.26, z: 0.21, sz: 0.55 }), 10, 8);
    b.sphere(0.03, 0, P(31, 5, { x: side * 0.095, y: 1.26, z: 0.25, sz: 0.5 }), 8, 6);
    b.box(0.1, 0.022, 0.02, 0, P(32, 5, { x: side * 0.09, y: 1.25, z: 0.245, rz: 0.75 }));
    b.box(0.1, 0.022, 0.02, 0, P(32, 5, { x: side * 0.09, y: 1.25, z: 0.245, rz: -0.75 }));
    b.torus(0.04, 0.012, 0, P(33, 5, { x: side * 0.09, y: 1.24, z: 0.235 }), Math.PI, 8);
  }
  // mouths: 35 smile, 36 grin, 37 O
  b.torus(0.06, 0.014, 0, P(35, 9, { y: 1.13, z: 0.235, rz: Math.PI }), Math.PI, 10);
  b.sphere(0.075, 0, P(36, 9, { y: 1.11, z: 0.225, sy: 0.55, sz: 0.4 }), 10, 6);
  b.box(0.1, 0.022, 0.02, 0, P(36, 6, { y: 1.135, z: 0.255 }));
  b.torus(0.04, 0.016, 0, P(37, 9, { y: 1.1, z: 0.24 }), Math.PI * 2, 10);
  b.cyl(0.03, 0.03, 0.01, 0, P(37, 5, { y: 1.1, z: 0.238, rx: Math.PI / 2 }), 10);
  // hats and hair (10 + style)
  const hairCap = (part: number, slot = 3) => b.add(new THREE.SphereGeometry(0.272, low ? 9 : 12, 5, 0, Math.PI * 2, 0, Math.PI * 0.52), 0, P(part, slot, { y: 1.235, z: -0.02 }));
  hairCap(10); b.box(0.42, 0.22, 0.12, 0, P(10, 3, { y: 1.18, z: -0.18 }), 0.06);
  b.cyl(0.43, 0.43, 0.03, 0, P(11, 3, { y: 1.4 }), 18); b.cyl(0.2, 0.23, 0.17, 0, P(11, 3, { y: 1.49 }), 14); b.cyl(0.235, 0.235, 0.05, 0, P(11, 4, { y: 1.43 }), 14);
  hairCap(12); b.box(0.5, 0.48, 0.16, 0, P(12, 3, { y: 1.06, z: -0.17 }), 0.08);
  b.cyl(0.21, 0.19, 0.32, 0, P(13, 3, { y: 1.55 }), 14); b.sphere(0.25, 0, P(13, 3, { y: 1.73, sy: 0.7 }), 12, 8); b.cyl(0.215, 0.215, 0.06, 0, P(13, 6, { y: 1.42 }), 14);
  b.add(new THREE.SphereGeometry(0.285, low ? 9 : 12, 5, 0, Math.PI * 2, 0, Math.PI * 0.5), 0, P(14, 3, { y: 1.25 })); b.torus(0.275, 0.045, 0, P(14, 4, { y: 1.27, rx: Math.PI / 2 }), Math.PI * 2, 18); b.sphere(0.075, 0, P(14, 4, { y: 1.56 }), 8, 6);
  for (let i = 0; i < 5; i++) b.cone(0.06, 0.2 - Math.abs(i - 2) * 0.03, 0, P(15, 3, { y: 1.5 - Math.abs(i - 2) * 0.03, z: 0.16 - i * 0.09, rx: -0.3 + i * 0.15 }), 6);
  b.add(new THREE.SphereGeometry(0.33, low ? 9 : 12, 7, Math.PI / 2 + 0.95, Math.PI * 2 - 1.9), 0, P(16, 3, { y: 1.24 }));
  b.torus(0.24, 0.035, 0, P(16, 4, { y: 1.24, z: 0.2 }), Math.PI * 2, 16); b.cyl(0.012, 0.012, 0.2, 0, P(16, 4, { y: 1.62, x: 0.12 }), 6); b.sphere(0.035, 0, P(16, 10, { y: 1.73, x: 0.12 }), 6, 5);
  b.cyl(0.4, 0.4, 0.03, 0, P(17, 3, { y: 1.4 }), 18); b.box(0.32, 0.2, 0.36, 0, P(17, 3, { y: 1.5 }), 0.08); b.box(0.34, 0.05, 0.38, 0, P(17, 4, { y: 1.43 }), 0.02);
  b.sphere(0.28, 0, P(18, 3, { y: 1.42, sy: 0.32, rz: 0.25 }), 14, 8); b.cyl(0.02, 0.02, 0.06, 0, P(18, 3, { y: 1.52, x: 0.03 }), 6); hairCap(18, 3);
  b.sphere(0.3, 0, P(19, 3, { y: 1.33, sy: 0.72 }), 14, 8); b.cyl(0.37, 0.37, 0.025, 0, P(19, 3, { y: 1.31 }), 18); b.cyl(0.302, 0.302, 0.05, 0, P(19, 4, { y: 1.36 }), 14);
  b.add(new THREE.SphereGeometry(0.275, low ? 9 : 12, 5, 0, Math.PI * 2, 0, Math.PI * 0.5), 0, P(20, 3, { y: 1.25 })); b.cyl(0.2, 0.2, 0.025, 0, P(20, 3, { y: 1.29, z: 0.25, sx: 1, sz: 0.9 }), 12, false);
  hairCap(21); b.sphere(0.12, 0, P(21, 3, { y: 1.5, z: -0.06 }), 10, 8);
  hairCap(22); for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; b.sphere(0.055, 0, P(22, i % 2 ? 4 : 8, { x: Math.sin(a) * 0.25, y: 1.38, z: Math.cos(a) * 0.25 }), 8, 6); }
  b.cyl(0.46, 0.46, 0.025, 0, P(23, 3, { y: 1.38 }), 20); b.cyl(0.2, 0.22, 0.13, 0, P(23, 3, { y: 1.45 }), 14); b.cyl(0.225, 0.225, 0.04, 0, P(23, 4, { y: 1.41 }), 14);
  hairCap(24, 4); b.cyl(0.19, 0.19, 0.12, 0, P(24, 3, { y: 1.48 }), 12, true); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; b.cone(0.045, 0.12, 0, P(24, 3, { x: Math.sin(a) * 0.18, y: 1.6, z: Math.cos(a) * 0.18 }), 6); }
  b.add(new THREE.SphereGeometry(0.29, low ? 9 : 12, 5, 0, Math.PI * 2, 0, Math.PI * 0.55), 0, P(25, 3, { y: 1.23, z: -0.01 }));
  for (const side of [-1, 1]) { b.capsule(0.06, 0.26, 0, P(25, 3, { x: side * 0.11, y: 1.62, rz: side * -0.12 }), 8); b.capsule(0.03, 0.2, 0, P(25, 8, { x: side * 0.11, y: 1.62, z: 0.035, rz: side * -0.12 }), 6); }
  // backpack and scarf
  b.box(0.36, 0.42, 0.18, 0, P(40, 4, { y: 0.76, z: -0.24 }), 0.07); b.box(0.28, 0.14, 0.04, 0, P(40, 4, { y: 0.66, z: -0.34 }), 0.02);
  b.torus(0.13, 0.05, 0, P(41, 4, { y: 0.98, rx: Math.PI / 2 }), Math.PI * 2, 12); b.box(0.09, 0.2, 0.04, 0, P(41, 4, { y: 0.86, x: 0.08, z: 0.16, rz: 0.15 }), 0.02);
  return b.build();
}

// ---------------------------------------------------------------- the coaches
export interface CoachModel {
  body: THREE.BufferGeometry; glow: THREE.BufferGeometry; wheel: THREE.BufferGeometry; wheels: [number, number, number][]; wheelR: number;
  seats: { x: number; y: number; z: number }[]; turret: { x: number; y: number; z: number }; deckY: number; len: number; width: number; hover: boolean; door: { x: number; z: number };
}
function wheelGeo(r: number, w: number, low: boolean) {
  const b = new Builder(), s = low ? 12 : 18;
  b.cyl(r, r, w, TIRE, { rz: Math.PI / 2 }, s);
  b.cyl(r * 0.62, r * 0.62, w + 0.02, HUB, { rz: Math.PI / 2 }, s);
  b.cyl(r * 0.25, r * 0.25, w + 0.05, DARK, { rz: Math.PI / 2 }, 8);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; b.box(w + 0.04, r * 0.09, r * 0.09, "#8a909a", { x: 0, y: Math.sin(a) * r * 0.42, z: Math.cos(a) * r * 0.42 }); }
  return b.build();
}
export function coachModel(c: Coach, low: boolean): CoachModel {
  const b = new Builder(), g = new Builder(), L = c.len, W = 2.6, hover = c.style === "hover";
  const base = hover ? 0.75 : 0.42, bodyH = 2.25, top = base + bodyH, deckY = top + 0.08;
  const r = c.style === "trolley" || hover ? 0.45 : 0.24;
  // lower body
  b.box(W, bodyH, L, c.body, { y: base + bodyH / 2 }, r);
  b.box(W + 0.03, 0.2, L - 0.5, c.stripe, { y: base + 0.62 });
  if (c.style !== "safari") {
    // windows band with pillars
    b.box(W + 0.02, 0.85, L - 1.1, GLASS, { y: base + 1.42, z: -0.2 }, 0.06);
    b.box(W + 0.035, 0.1, L - 1.15, GLASS2, { y: base + 1.72, z: -0.2 });
    const n = Math.round((L - 1.6) / 1.35);
    for (let i = 0; i <= n; i++) b.box(W + 0.05, 0.86, 0.14, c.body, { y: base + 1.42, z: -L / 2 + 0.55 + (i * (L - 1.5)) / n });
  } else {
    b.box(W + 0.04, 0.12, L - 0.6, c.trim, { y: base + 1.65 });
  }
  // nose: windscreen, lights, bumper, destination sign
  b.box(W - 0.28, 1.05, 0.08, "#2c4f78", { y: base + 1.35, z: L / 2 + 0.005 }, 0.04);
  b.box(W - 0.5, 0.12, 0.1, GLASS2, { y: base + 1.78, z: L / 2 + 0.01 });
  // the sky caught in the glass, and the wipers
  b.box(0.2, 0.98, 0.02, "#8fb8e0", { x: -0.62, y: base + 1.34, z: L / 2 + 0.052, rz: 0.55 });
  b.box(0.09, 0.9, 0.02, "#b8d6f2", { x: -0.3, y: base + 1.34, z: L / 2 + 0.052, rz: 0.55 });
  for (const side of [-1, 1]) b.box(0.74, 0.045, 0.03, DARK, { x: side * 0.34, y: base + 0.95, z: L / 2 + 0.06, rz: side * 0.32 });
  b.box(W + 0.06, 0.34, 0.32, c.trim, { y: base + 0.18, z: L / 2 + 0.05 }, 0.12);
  b.box(W + 0.06, 0.34, 0.32, c.trim, { y: base + 0.18, z: -L / 2 - 0.05 }, 0.12);
  g.box(W - 0.9, 0.24, 0.06, "#ffcf4a", { y: base + 2.05, z: L / 2 + 0.03 }, 0.03);
  for (const side of [-1, 1]) {
    g.sphere(0.15, HEAD, { x: side * (W / 2 - 0.32), y: base + 0.62, z: L / 2 + 0.02, sz: 0.5 }, 10, 8);
    g.box(0.36, 0.2, 0.06, TAIL, { x: side * (W / 2 - 0.3), y: base + 0.75, z: -L / 2 - 0.02 }, 0.04);
    g.box(0.16, 0.12, 0.05, "#ffae2a", { x: side * (W / 2 - 0.12), y: base + 0.95, z: L / 2 + 0.01 }, 0.03);
    // mirrors
    b.box(0.08, 0.06, 0.5, DARK, { x: side * (W / 2 + 0.22), y: base + 1.95, z: L / 2 - 0.4, rx: 0 });
    b.box(0.06, 0.32, 0.22, DARK, { x: side * (W / 2 + 0.45), y: base + 1.75, z: L / 2 - 0.2 }, 0.03);
    b.box(0.03, 0.26, 0.17, CHROME, { x: side * (W / 2 + 0.485), y: base + 1.75, z: L / 2 - 0.2 });
  }
  // the open upper deck: floor, side walls, rails
  b.box(W - 0.04, 0.1, L - 0.2, c.deck, { y: top + 0.03 });
  const wallH = 0.62;
  for (const side of [-1, 1]) {
    b.box(0.12, wallH, L - 0.2, c.body, { x: side * (W / 2 - 0.06), y: top + wallH / 2 }, 0.04);
    b.cyl(0.06, 0.06, L - 0.3, c.trim, { x: side * (W / 2 - 0.06), y: top + wallH + 0.04, rx: Math.PI / 2 }, 8);
  }
  b.box(W - 0.04, wallH + 0.25, 0.14, c.body, { y: top + (wallH + 0.25) / 2, z: L / 2 - 0.12 }, 0.05);
  b.cyl(0.06, 0.06, W - 0.1, c.trim, { y: top + wallH + 0.3, z: L / 2 - 0.12, rz: Math.PI / 2 }, 8);
  b.box(W - 0.04, wallH, 0.12, c.body, { y: top + wallH / 2, z: -L / 2 + 0.1 }, 0.04);
  // seats
  const rows = c.rows, front = L / 2 - 1.1, back = -L / 2 + 2.2, gap = (front - back) / Math.max(1, rows - 1);
  const seats: CoachModel["seats"] = [];
  for (let i = 0; i < rows; i++) {
    const z = front - i * gap;
    for (const side of [-1, 1]) {
      const x = side * 0.58;
      b.box(0.72, 0.16, 0.58, c.seat, { x, y: top + 0.36, z }, 0.06);
      b.box(0.72, 0.6, 0.13, c.seat, { x, y: top + 0.62, z: z - 0.32, rx: -0.12 }, 0.06);
      b.box(0.1, 0.3, 0.1, DARK, { x, y: top + 0.18, z });
      seats.push({ x, y: top + 0.44, z });
    }
  }
  // turret mount at the back
  const turret = { x: 0, y: top + 0.1, z: -L / 2 + 1.05 };
  b.cyl(0.55, 0.65, 0.3, DARK, { y: top + 0.2, z: turret.z }, 14);
  // wheels and arches
  const wr = 0.55, wheels: [number, number, number][] = [];
  if (!hover) {
    const axles = L > 12 ? [L / 2 - 1.9, -L / 2 + 2.4, -L / 2 + 1.1] : [L / 2 - 1.9, -L / 2 + 1.9];
    for (const z of axles) for (const side of [-1, 1]) {
      wheels.push([side * (W / 2 - 0.22), wr, z]);
      b.box(0.1, 0.42, 1.38, DARK, { x: side * (W / 2 + 0.01), y: base + 0.15, z }, 0.05);
    }
  }
  // style extras
  switch (c.style) {
    case "safari":
      for (const z of [L / 2 - 1.2, 0, -L / 2 + 1.6]) { b.torus(1.2, 0.07, c.trim, { y: top + 0.62, z }, Math.PI, 12); }
      b.cyl(0.07, 0.07, L - 2.6, c.trim, { y: top + 1.82, rx: Math.PI / 2, z: 0.2 }, 8);
      b.cyl(0.5, 0.5, 0.28, TIRE, { z: -L / 2 - 0.3, y: base + 1.1, rx: Math.PI / 2 }, 14); b.cyl(0.3, 0.3, 0.3, HUB, { z: -L / 2 - 0.3, y: base + 1.1, rx: Math.PI / 2 }, 10);
      b.box(W + 0.2, 0.5, 0.18, c.trim, { y: base + 0.42, z: L / 2 + 0.25 }, 0.06);
      for (const side of [-1, 1]) g.sphere(0.13, HEAD, { x: side * 0.6, y: top + 0.95, z: L / 2 - 0.1, sz: 0.6 }, 8, 6);
      break;
    case "trolley":
      b.box(W - 0.1, 0.12, 1.6, c.stripe, { y: top + 1.72, z: L / 2 - 0.85 }, 0.05);
      for (const side of [-1, 1]) b.cyl(0.05, 0.05, 1.6, c.trim, { x: side * (W / 2 - 0.12), y: top + 0.95, z: L / 2 - 1.55 }, 8);
      b.sphere(0.18, "#e0b04a", { y: top + 1.0, z: L / 2 - 0.15 }, 10, 8);
      break;
    case "alpine":
      b.box(W + 0.035, 0.12, L - 0.5, c.trim, { y: base + 0.9 });
      b.box(1.6, 0.9, 0.12, DARK, { y: base + 1.35, z: -L / 2 - 0.12 }, 0.04);
      for (let i = 0; i < 5; i++) b.box(0.08, 1.3, 0.05, ["#ff5a3a", "#3a8aff", "#ffd23a", "#3ad88a", "#ff5ad8"][i], { x: -0.6 + i * 0.3, y: base + 1.4, z: -L / 2 - 0.2 });
      for (const side of [-1, 1]) g.sphere(0.11, HEAD, { x: side * 0.55, y: base + 0.35, z: L / 2 + 0.2, sz: 0.5 }, 8, 6);
      break;
    case "party":
      b.cyl(0.04, 0.04, 1.3, CHROME, { y: top + 0.75, z: L / 2 - 0.6 }, 6);
      g.sphere(0.32, "#e8f0ff", { y: top + 1.45, z: L / 2 - 0.6 }, 12, 10);
      for (let i = 0; i < 9; i++) for (const side of [-1, 1]) g.sphere(0.07, ["#ff4ad8", "#3affd8", "#ffd23a"][i % 3], { x: side * (W / 2 - 0.06), y: top + wallH + 0.12, z: -L / 2 + 0.8 + i * ((L - 1.6) / 8) }, 6, 5);
      for (const side of [-1, 1]) b.box(0.4, 0.55, 0.35, DARK, { x: side * 0.75, y: top + 0.35, z: -L / 2 + 0.45 }, 0.05);
      break;
    case "armor":
      for (let i = 0; i < 4; i++) for (const side of [-1, 1]) b.box(0.06, 0.75, (L - 1.8) / 4 - 0.12, "#5e6676", { x: side * (W / 2 + 0.04), y: base + 0.95, z: -L / 2 + 1.1 + i * ((L - 1.8) / 4) + (L - 1.8) / 8 }, 0.03);
      for (let i = 0; i < 7; i++) b.box(0.28, 0.12, 0.05, i % 2 ? "#1a1a1a" : c.trim, { x: -0.9 + i * 0.3, y: base + 0.18, z: L / 2 + 0.23, rz: 0.6 });
      b.box(W - 0.4, 0.6, 0.1, "#3a4048", { y: base + 1.35, z: L / 2 + 0.07 }, 0.03);
      b.cyl(0.75, 0.85, 0.3, "#3a4048", { y: top + 0.25, z: turret.z }, 16);
      break;
    case "lux":
      b.box(W + 0.035, 0.07, L - 0.4, c.trim, { y: base + 1.02 });
      b.box(W + 0.035, 0.07, L - 0.4, c.trim, { y: base + 1.88 });
      for (let i = 0; i < 6; i++) for (const side of [-1, 1]) g.sphere(0.06, "#ffe08a", { x: side * (W / 2 - 0.06), y: top + wallH + 0.14, z: -L / 2 + 1 + i * ((L - 2) / 5) }, 6, 5);
      b.sphere(0.2, c.trim, { y: base + 1.1, z: L / 2 + 0.12, sz: 0.4 }, 10, 8);
      break;
    case "hover":
      for (const z of [L / 2 - 2, -L / 2 + 2]) for (const side of [-1, 1]) {
        b.cyl(0.55, 0.65, 0.3, DARK, { x: side * (W / 2 - 0.5), y: base - 0.12, z }, 14);
        g.cyl(0.45, 0.45, 0.06, c.trim, { x: side * (W / 2 - 0.5), y: base - 0.28, z }, 14);
      }
      g.box(W + 0.04, 0.06, L - 0.6, c.stripe, { y: base + 0.3 });
      g.box(W + 0.04, 0.05, L - 0.6, c.trim, { y: base + 1.84 });
      break;
    default:
      b.box(W + 0.035, 0.08, L - 0.5, c.trim, { y: base + 0.92 });
      b.box(0.9, 0.3, 0.06, "#2f7fd0", { y: base + 0.62, z: L / 2 + 0.02 }, 0.04);
  }
  return {
    body: b.build(), glow: g.build(), wheel: hover ? new THREE.BufferGeometry() : wheelGeo(wr, 0.42, low), wheels, wheelR: wr,
    seats, turret, deckY, len: L, width: W, hover, door: { x: W / 2 + 0.6, z: L / 2 - 2.2 },
  };
}
/** the roof turret: a swivel base and a barrel painted in the gun's colour */
export function turretModel(color: string, kind: string): THREE.BufferGeometry {
  const b = new Builder();
  b.cyl(0.42, 0.48, 0.35, "#3a3e48", { y: 0.18 }, 14);
  b.sphere(0.36, "#4a505c", { y: 0.5, sy: 0.8 }, 14, 10);
  const long = kind === "rocket" ? 0.7 : kind === "paint" ? 1.0 : 0.9;
  if (kind === "rocket") { for (const x of [-0.18, 0.18]) for (const y of [0.42, 0.66]) b.cyl(0.1, 0.1, long, color, { x, y, z: 0.4, rx: Math.PI / 2 }, 8); }
  else if (kind === "paint") { for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; b.cyl(0.05, 0.05, long, color, { x: Math.cos(a) * 0.1, y: 0.55 + Math.sin(a) * 0.1, z: 0.55, rx: Math.PI / 2 }, 6); } }
  else if (kind === "zap" || kind === "star") { b.cyl(0.08, 0.14, long, "#5a606c", { y: 0.55, z: 0.5, rx: Math.PI / 2 }, 10); for (let i = 0; i < 3; i++) b.torus(0.15, 0.04, color, { y: 0.55, z: 0.35 + i * 0.25 }, Math.PI * 2, 12); b.sphere(0.12, color, { y: 0.55, z: 1.0 }, 10, 8); }
  else if (kind === "pie" || kind === "snow" || kind === "bubble") { b.cyl(0.2, 0.16, long * 0.8, color, { y: 0.6, z: 0.42, rx: Math.PI / 2 - 0.25 }, 12); b.torus(0.2, 0.05, "#3a3e48", { y: 0.7, z: 0.8, rx: -0.25 }, Math.PI * 2, 12); }
  else { b.cyl(0.08, 0.1, long, color, { x: -0.12, y: 0.55, z: 0.5, rx: Math.PI / 2 }, 8); b.cyl(0.08, 0.1, long, color, { x: 0.12, y: 0.55, z: 0.5, rx: Math.PI / 2 }, 8); }
  b.box(0.5, 0.36, 0.06, "#5a606c", { y: 0.55, z: 0.12 }, 0.03);
  return b.build();
}

// ---------------------------------------------------------------- traffic
function carWheels(b: Builder, x: number, zs: number[], r: number, w = 0.26) {
  for (const z of zs) for (const s of [-1, 1]) { b.cyl(r, r, w, TIRE, { x: s * x, y: r, z, rz: Math.PI / 2 }, 10); b.cyl(r * 0.55, r * 0.55, w + 0.02, HUB, { x: s * x, y: r, z, rz: Math.PI / 2 }, 8); }
}
function lights(b: Builder, w: number, y: number, zf: number, zb: number) {
  for (const s of [-1, 1]) { b.sphere(0.11, HEAD, { x: s * (w / 2 - 0.22), y, z: zf, sz: 0.5 }, 8, 6); b.box(0.28, 0.14, 0.05, TAIL, { x: s * (w / 2 - 0.22), y, z: zb }, 0.03); }
}
export const CAR_LEN: Record<CarKind, number> = { hatch: 3.9, sedan: 4.6, van: 5.0, truck: 8.2, tractor: 4.0, camper: 6.2, pickup: 5.2, sports: 4.4, jeep: 4.3, taxi: 4.6, hover: 4.6, tuk: 3.0 };
export function carModel(k: CarKind, low: boolean): THREE.BufferGeometry {
  const b = new Builder(), L = CAR_LEN[k];
  switch (k) {
    case "hatch": case "sedan": case "taxi": case "sports": {
      const W = k === "sports" ? 1.95 : 1.85, hb = k === "sports" ? 0.55 : 0.68, cabin = k === "hatch" ? 2.0 : k === "sports" ? 1.7 : 2.2, cz = k === "hatch" ? -0.35 : k === "sports" ? -0.3 : -0.1;
      b.box(W, hb, L, BODY, { y: 0.32 + hb / 2 }, 0.22);
      b.box(W - 0.18, k === "sports" ? 0.42 : 0.58, cabin, BODY, { y: 0.32 + hb + (k === "sports" ? 0.19 : 0.27), z: cz }, 0.2);
      b.box(W - 0.14, k === "sports" ? 0.3 : 0.42, cabin - 0.3, GLASS, { y: 0.32 + hb + (k === "sports" ? 0.19 : 0.27), z: cz }, 0.12);
      b.box(W + 0.04, 0.16, L - 0.6, TRIM, { y: 0.5 });
      if (k === "taxi") { b.box(0.7, 0.2, 0.32, "#fff4d8", { y: 0.32 + hb + 0.66, z: cz }, 0.05); b.box(0.72, 0.06, 0.34, "#2a2a2a", { y: 0.32 + hb + 0.56, z: cz }); }
      if (k === "sports") b.box(W - 0.2, 0.06, 0.38, TRIM, { y: 0.32 + hb + 0.25, z: -L / 2 + 0.25 });
      carWheels(b, W / 2 - 0.15, [L / 2 - 0.85, -L / 2 + 0.8], 0.36);
      lights(b, W, 0.65, L / 2, -L / 2);
      break;
    }
    case "van": case "camper": {
      const W = 2.0, H = k === "camper" ? 2.5 : 2.1;
      b.box(W, H - 0.35, L, BODY, { y: 0.35 + (H - 0.35) / 2 }, 0.25);
      b.box(W + 0.02, 0.6, 1.0, GLASS, { y: H - 0.55, z: L / 2 - 0.55 }, 0.1);
      b.box(W + 0.03, 0.5, L - 2.2, GLASS, { y: H - 0.65, z: -0.6 }, 0.06);
      b.box(W + 0.04, 0.22, L - 0.4, TRIM, { y: 0.95 });
      if (k === "camper") { b.box(W - 0.4, 0.3, 1.8, TRIM, { y: H + 0.1, z: -0.4 }, 0.08); b.box(W + 0.04, 0.12, L - 0.4, "#ffffff", { y: 1.25 }); }
      carWheels(b, W / 2 - 0.15, [L / 2 - 0.9, -L / 2 + 0.9], 0.38);
      lights(b, W, 0.8, L / 2, -L / 2);
      break;
    }
    case "truck": {
      const W = 2.4;
      b.box(W, 2.2, 2.3, BODY, { y: 1.45, z: L / 2 - 1.15 }, 0.25);
      b.box(W + 0.02, 0.75, 0.1, GLASS, { y: 1.95, z: L / 2 - 0.02 }, 0.04);
      b.box(W + 0.03, 0.6, 1.0, GLASS, { y: 1.95, z: L / 2 - 0.9 }, 0.05);
      b.box(W + 0.1, 2.7, L - 2.6, TRIM, { y: 1.85, z: -1.25 }, 0.12);
      b.box(W + 0.12, 0.25, L - 2.6, "#ffffff", { y: 2.1, z: -1.25 });
      b.box(W - 0.2, 0.25, L, DARK, { y: 0.55 });
      carWheels(b, W / 2 - 0.15, [L / 2 - 1.1, -L / 2 + 1.0, -L / 2 + 2.1], 0.48, 0.36);
      lights(b, W, 0.85, L / 2, -L / 2);
      break;
    }
    case "tractor": {
      b.box(1.2, 0.9, 2.2, BODY, { y: 1.15, z: 0.75 }, 0.15);
      b.box(1.7, 0.2, 2.8, DARK, { y: 0.75, z: 0.2 });
      b.box(1.5, 1.4, 1.5, TRIM, { y: 1.95, z: -0.65 }, 0.1);
      b.box(1.52, 0.9, 1.2, GLASS, { y: 2.1, z: -0.6 }, 0.06);
      b.box(1.65, 0.12, 1.7, BODY, { y: 2.7, z: -0.65 }, 0.04);
      b.cyl(0.08, 0.08, 0.9, DARK, { x: 0.35, y: 2.0, z: 1.4 }, 6);
      for (const s of [-1, 1]) { b.cyl(0.85, 0.85, 0.5, TIRE, { x: s * 1.05, y: 0.85, z: -0.8, rz: Math.PI / 2 }, 14); b.cyl(0.45, 0.45, 0.52, TRIM, { x: s * 1.05, y: 0.85, z: -0.8, rz: Math.PI / 2 }, 10); b.cyl(0.45, 0.45, 0.34, TIRE, { x: s * 0.75, y: 0.45, z: 1.35, rz: Math.PI / 2 }, 10); }
      b.sphere(0.12, HEAD, { x: 0, y: 1.3, z: 1.88, sz: 0.5 }, 8, 6);
      break;
    }
    case "pickup": {
      const W = 2.0;
      b.box(W, 0.8, L, BODY, { y: 0.8 }, 0.2);
      b.box(W - 0.1, 0.75, 2.0, BODY, { y: 1.55, z: 0.6 }, 0.18);
      b.box(W - 0.06, 0.55, 1.7, GLASS, { y: 1.55, z: 0.6 }, 0.1);
      b.box(W - 0.3, 0.1, 2.0, DARK, { y: 1.22, z: -1.4 });
      b.box(W + 0.04, 0.16, L - 0.5, TRIM, { y: 0.9 });
      for (const s of [-1, 1]) b.cyl(0.05, 0.05, 1.3, CHROME, { x: s * (W / 2 - 0.1), y: 1.6, z: -0.45, rx: Math.PI / 2 }, 6);
      carWheels(b, W / 2 - 0.12, [L / 2 - 0.95, -L / 2 + 0.95], 0.42, 0.3);
      lights(b, W, 0.95, L / 2, -L / 2);
      break;
    }
    case "jeep": {
      const W = 1.95;
      b.box(W, 1.0, L, BODY, { y: 0.95 }, 0.12);
      b.box(W - 0.06, 0.8, 2.3, BODY, { y: 1.85, z: -0.35 }, 0.1);
      b.box(W - 0.02, 0.6, 2.0, GLASS, { y: 1.85, z: -0.35 }, 0.06);
      b.box(W + 0.2, 0.25, 0.2, DARK, { y: 0.6, z: L / 2 + 0.1 }, 0.05);
      b.cyl(0.4, 0.4, 0.24, TIRE, { y: 1.3, z: -L / 2 - 0.12, rx: Math.PI / 2 }, 12);
      b.box(W + 0.04, 0.12, L - 0.4, TRIM, { y: 1.35 });
      carWheels(b, W / 2 - 0.1, [L / 2 - 0.8, -L / 2 + 0.85], 0.45, 0.32);
      lights(b, W, 1.1, L / 2, -L / 2);
      break;
    }
    case "hover": {
      const W = 1.9;
      b.capsule(0.65, L - 1.3, BODY, { y: 1.0, rx: Math.PI / 2, sx: 1.45 }, low ? 8 : 12);
      b.sphere(0.62, GLASS, { y: 1.35, z: 0.25, sz: 1.6, sx: 1.25, sy: 0.75 }, 12, 8);
      b.box(W + 0.1, 0.08, L - 0.6, GLOW, { y: 0.7 });
      for (const z of [L / 2 - 1, -L / 2 + 1]) for (const s of [-1, 1]) b.cyl(0.3, 0.36, 0.2, DARK, { x: s * 0.75, y: 0.45, z }, 10);
      b.box(1.2, 0.1, 0.06, GLOW, { y: 1.0, z: -L / 2 + 0.05 });
      break;
    }
    case "tuk": {
      b.box(1.3, 0.75, L - 0.4, BODY, { y: 0.75, z: -0.1 }, 0.2);
      b.box(1.35, 0.08, L - 0.2, TRIM, { y: 1.95 }, 0.04);
      for (const x of [-0.6, 0.6]) for (const z of [L / 2 - 0.5, -L / 2 + 0.3]) b.cyl(0.03, 0.03, 0.85, DARK, { x, y: 1.5, z }, 6);
      b.box(1.0, 0.5, 0.06, GLASS, { y: 1.45, z: L / 2 - 0.5 }, 0.03);
      b.cyl(0.3, 0.3, 0.16, TIRE, { y: 0.3, z: L / 2 - 0.4, rz: Math.PI / 2 }, 10);
      for (const s of [-1, 1]) b.cyl(0.3, 0.3, 0.16, TIRE, { x: s * 0.6, y: 0.3, z: -L / 2 + 0.55, rz: Math.PI / 2 }, 10);
      b.sphere(0.1, HEAD, { y: 0.95, z: L / 2 - 0.05, sz: 0.5 }, 8, 6);
      break;
    }
  }
  return b.build();
}

// ---------------------------------------------------------------- the Road Rascals and their bosses
export type RaiderKind = "buggy" | "bike" | "goo" | "drone";
function rascal(b: Builder, x: number, y: number, z: number, s = 1) {
  b.capsule(0.2 * s, 0.22 * s, "#3a3a48", { x, y: y + 0.25 * s, z });
  b.sphere(0.24 * s, "#e8b890", { x, y: y + 0.7 * s, z });
  b.box(0.36 * s, 0.1 * s, 0.1 * s, "#1a1a1a", { x, y: y + 0.76 * s, z: z + 0.19 * s }, 0.03);
  for (const side of [-1, 1]) b.sphere(0.07 * s, "#5af0ff", { x: x + side * 0.08 * s, y: y + 0.76 * s, z: z + 0.25 * s, sz: 0.4 }, 6, 5);
  b.add(new THREE.SphereGeometry(0.25 * s, 10, 6, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), TRIM, { x, y: y + 0.68 * s, z: z + 0.02 });
  b.cone(0.07 * s, 0.25 * s, TRIM, { x: x - 0.12 * s, y: y + 0.97 * s, z, rz: 0.4 }, 5); b.cone(0.07 * s, 0.25 * s, TRIM, { x: x + 0.12 * s, y: y + 0.97 * s, z, rz: -0.4 }, 5);
}
export function raiderModel(k: RaiderKind, low: boolean): THREE.BufferGeometry {
  const b = new Builder();
  switch (k) {
    case "buggy": {
      b.box(1.7, 0.45, 3.4, BODY, { y: 0.75 }, 0.15);
      b.box(1.5, 0.35, 1.2, BODY, { y: 1.1, z: 0.9 }, 0.12);
      for (const z of [0.6, -0.5]) b.torus(0.75, 0.06, DARK, { y: 1.0, z }, Math.PI, 10);
      b.cyl(0.06, 0.06, 1.1, DARK, { y: 1.75, rx: Math.PI / 2 }, 6);
      b.box(1.9, 0.18, 0.3, TRIM, { y: 0.6, z: 1.75 }, 0.06);
      for (let i = 0; i < 3; i++) b.cone(0.1, 0.35, CHROME, { x: -0.6 + i * 0.6, y: 0.6, z: 2.0, rx: Math.PI / 2 }, 6);
      for (const z of [1.15, -1.1]) for (const s of [-1, 1]) { b.cyl(0.55, 0.55, 0.45, TIRE, { x: s * 1.0, y: 0.55, z, rz: Math.PI / 2 }, low ? 10 : 14); b.cyl(0.25, 0.25, 0.47, TRIM, { x: s * 1.0, y: 0.55, z, rz: Math.PI / 2 }, 8); }
      rascal(b, 0, 0.8, -0.2);
      b.cyl(0.1, 0.12, 0.4, DARK, { y: 1.0, z: -1.6, rx: -0.6 }, 8);
      break;
    }
    case "bike": {
      b.box(0.4, 0.5, 1.7, BODY, { y: 0.75 }, 0.15);
      b.box(0.45, 0.25, 0.6, TRIM, { y: 1.05, z: 0.5 }, 0.08);
      for (const z of [0.85, -0.8]) { b.cyl(0.42, 0.42, 0.22, TIRE, { y: 0.42, z, rz: Math.PI / 2 }, 12); b.cyl(0.2, 0.2, 0.24, HUB, { y: 0.42, z, rz: Math.PI / 2 }, 8); }
      b.cyl(0.04, 0.04, 0.8, CHROME, { y: 1.2, z: 0.75, rz: Math.PI / 2 }, 6);
      rascal(b, 0, 0.75, -0.15);
      break;
    }
    case "goo": {
      b.box(2.1, 1.6, 2.0, BODY, { y: 1.3, z: 1.6 }, 0.2);
      b.box(2.12, 0.6, 0.1, GLASS, { y: 1.65, z: 2.62 }, 0.04);
      b.cyl(0.9, 0.9, 3.2, "#7aff6a", { y: 1.6, z: -0.9, rx: Math.PI / 2 }, low ? 10 : 14);
      b.cyl(0.95, 0.95, 0.2, TRIM, { y: 1.6, z: 0.2, rx: Math.PI / 2 }, 14); b.cyl(0.95, 0.95, 0.2, TRIM, { y: 1.6, z: -2.2, rx: Math.PI / 2 }, 14);
      b.cyl(0.18, 0.22, 1.2, DARK, { y: 2.6, z: -0.6, rx: -0.7 }, 8);
      b.box(2.0, 0.3, 5.4, DARK, { y: 0.55 });
      for (const z of [1.7, -0.6, -1.8]) for (const s of [-1, 1]) b.cyl(0.5, 0.5, 0.36, TIRE, { x: s * 1.0, y: 0.5, z, rz: Math.PI / 2 }, 12);
      rascal(b, -0.4, 1.0, 1.7, 0.8);
      break;
    }
    case "drone": {
      b.sphere(0.55, BODY, { y: 0, sy: 0.55 }, 12, 8);
      b.sphere(0.28, "#5af0ff", { y: -0.08, z: 0.42, sz: 0.5 }, 10, 6);
      for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; b.box(1.2, 0.08, 0.12, DARK, { x: Math.cos(a) * 0.55, z: Math.sin(a) * 0.55, ry: -a }); b.cyl(0.42, 0.42, 0.04, "#c8ccd8", { x: Math.cos(a) * 1.05, y: 0.1, z: Math.sin(a) * 1.05 }, 12); b.cyl(0.08, 0.08, 0.16, TRIM, { x: Math.cos(a) * 1.05, y: 0.04, z: Math.sin(a) * 1.05 }, 8); }
      b.cyl(0.04, 0.04, 0.7, DARK, { y: -0.6 }, 6);
      b.torus(0.18, 0.04, TRIM, { y: -1.0, rx: 0.4 }, Math.PI * 1.5, 10);
      break;
    }
  }
  return b.build();
}
export interface BossModel { body: THREE.BufferGeometry; spin: THREE.BufferGeometry | null; spinAt: [number, number, number]; spinAxis: "y" | "x"; len: number; width: number; height: number; guns: [number, number, number][] }
export function bossModel(k: BossKind, low: boolean): BossModel {
  const b = new Builder(), sp = new Builder();
  let spinAt: [number, number, number] = [0, 0, 0], spinAxis: "y" | "x" = "y", len = 10, width = 3.4, height = 4;
  const guns: [number, number, number][] = [];
  switch (k) {
    case "rig": {
      len = 13; width = 3.2; height = 4.4;
      b.box(3.0, 3.0, 3.2, "#c83a2a", { y: 2.0, z: 4.6 }, 0.3);
      b.box(3.02, 1.0, 0.1, GLASS, { y: 2.6, z: 6.22 }, 0.05);
      b.box(3.6, 0.7, 0.6, "#2a2a30", { y: 0.9, z: 6.5 }, 0.1);
      for (let i = 0; i < 6; i++) b.cone(0.18, 0.7, CHROME, { x: -1.5 + i * 0.6, y: 0.9, z: 7.0, rx: Math.PI / 2 }, 6);
      b.box(3.2, 3.4, 8.0, "#3a3e48", { y: 2.4, z: -1.6 }, 0.2);
      for (let i = 0; i < 4; i++) b.box(3.26, 0.3, 0.3, "#ffb02a", { y: 1.0 + i * 0.85, z: -5.6 });
      for (const s of [-1, 1]) { b.cyl(0.2, 0.2, 1.6, DARK, { x: s * 0.9, y: 4.5, z: -0.5, rx: Math.PI / 2 }, 10); guns.push([s * 0.9, 4.5, 0.4]); }
      b.box(2.0, 0.6, 2.0, "#2a2a30", { y: 4.3, z: -0.8 }, 0.1);
      for (const s of [-1, 1]) for (const z of [4.6, -0.5, -2.0, -4.0]) { b.cyl(0.72, 0.72, 0.6, TIRE, { x: s * 1.45, y: 0.72, z, rz: Math.PI / 2 }, 14); b.cyl(0.35, 0.35, 0.62, CHROME, { x: s * 1.45, y: 0.72, z, rz: Math.PI / 2 }, 10); }
      for (const s of [-1, 1]) b.cyl(0.18, 0.2, 2.2, CHROME, { x: s * 1.3, y: 3.8, z: 3.0 }, 8);
      rascal(b, 0, 3.3, -0.8, 1.6);
      break;
    }
    case "gyro": {
      len = 8; width = 3; height = 3;
      b.capsule(1.1, 3.4, "#5ad870", { rx: Math.PI / 2, y: 0 }, low ? 10 : 14);
      b.sphere(1.0, GLASS, { y: 0.3, z: 1.6, sz: 1.2, sy: 0.8 }, 12, 8);
      b.box(0.4, 1.4, 3.6, "#3a8a4a", { y: 0, z: -3.6 }, 0.15);
      b.box(2.6, 0.12, 0.8, "#3a8a4a", { y: 0.4, z: -4.8 }, 0.05);
      for (const s of [-1, 1]) { b.cyl(0.25, 0.25, 1.4, DARK, { x: s * 1.3, y: -0.4, z: 0.6, rx: Math.PI / 2 }, 10); guns.push([s * 1.3, -0.4, 1.3]); b.cyl(0.05, 0.05, 1.6, DARK, { x: s * 0.6, y: -1.4, z: 0 }, 6); }
      b.box(1.8, 0.1, 2.6, DARK, { y: -2.1 });
      b.cyl(0.1, 0.1, 1.2, DARK, { y: 1.6 }, 6);
      for (let i = 0; i < 3; i++) sp.box(9, 0.08, 0.5, "#c8ccd8", { ry: (i / 3) * Math.PI });
      spinAt = [0, 2.2, 0];
      rascal(b, 0, -0.1, 1.5, 1.3);
      break;
    }
    case "dozer": {
      len = 10; width = 4.2; height = 4.5;
      b.box(3.4, 1.8, 5.2, "#ffb02a", { y: 1.9 }, 0.2);
      b.box(2.4, 1.8, 2.4, "#ffb02a", { y: 3.6, z: -0.8 }, 0.15);
      b.box(2.42, 1.0, 2.0, GLASS, { y: 3.7, z: -0.8 }, 0.08);
      b.box(4.4, 2.0, 0.4, "#5a5e68", { y: 1.4, z: 3.9, rx: -0.2 }, 0.1);
      for (let i = 0; i < 7; i++) b.cone(0.15, 0.5, CHROME, { x: -1.8 + i * 0.6, y: 0.4, z: 4.2, rx: Math.PI / 2 }, 6);
      for (const s of [-1, 1]) { b.box(0.9, 1.3, 6.4, "#2a2a30", { x: s * 1.9, y: 0.75 }, 0.4); b.box(0.2, 0.2, 2.6, "#5a5e68", { x: s * 1.3, y: 1.6, z: 2.6 }); }
      b.cyl(0.25, 0.25, 1.6, DARK, { y: 4.8, z: 0.4, rx: Math.PI / 2 - 0.4 }, 10); guns.push([0, 5.1, 1.2]);
      b.cyl(0.12, 0.14, 1.5, DARK, { x: 1.0, y: 3.5, z: 1.6 }, 8);
      rascal(b, 0, 3.0, -0.8, 1.4);
      break;
    }
    case "monster": {
      len = 8; width = 4.6; height = 5;
      b.box(3.2, 1.6, 6.0, "#7a3ad8", { y: 3.2 }, 0.4);
      b.box(2.8, 1.2, 3.0, "#7a3ad8", { y: 4.4, z: -0.4 }, 0.3);
      b.box(2.82, 0.8, 2.6, GLASS, { y: 4.45, z: -0.4 }, 0.1);
      for (let i = 0; i < 6; i++) { b.cone(0.22, 0.6, "#fff4d8", { x: -1.25 + i * 0.5, y: 2.75, z: 3.0, rx: Math.PI }, 6); b.cone(0.22, 0.6, "#fff4d8", { x: -1.25 + i * 0.5, y: 3.65, z: 3.0 }, 6); }
      for (const s of [-1, 1]) { b.sphere(0.35, "#ffd23a", { x: s * 0.9, y: 4.0, z: 3.0, sz: 0.5 }, 10, 8); b.sphere(0.15, "#1a1a1a", { x: s * 0.9, y: 4.0, z: 3.18, sz: 0.5 }, 8, 6); }
      for (const s of [-1, 1]) for (const z of [2.0, -2.0]) { b.cyl(1.5, 1.5, 1.2, TIRE, { x: s * 1.85, y: 1.5, z, rz: Math.PI / 2 }, low ? 12 : 16); b.cyl(0.7, 0.7, 1.22, "#ffd23a", { x: s * 1.85, y: 1.5, z, rz: Math.PI / 2 }, 10); }
      b.cyl(0.25, 0.25, 1.6, DARK, { y: 5.3, z: -0.4, rx: Math.PI / 2 }, 10); guns.push([0, 5.3, 0.6]);
      rascal(b, 0, 3.7, -0.5, 1.3);
      break;
    }
    case "blimp": {
      len = 16; width = 6; height = 7;
      b.capsule(2.6, 9, "#d84a4a", { rx: Math.PI / 2, y: 3.0 }, low ? 12 : 16);
      for (let i = 0; i < 5; i++) b.torus(2.62, 0.08, "#ffd23a", { y: 3.0, z: -4 + i * 2 }, Math.PI * 2, 18);
      for (const s of [-1, 1]) b.box(0.15, 2.4, 2.4, "#a83a3a", { x: s * 1.6, y: 4.0, z: -6.5, rz: s * 0.5 }, 0.1);
      b.box(0.15, 2.4, 2.4, "#a83a3a", { y: 5.6, z: -6.5 }, 0.1);
      b.box(2.4, 1.4, 4.0, "#8a5a32", { y: -0.2 }, 0.2);
      for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { b.cyl(0.18, 0.2, 0.9, DARK, { x: s * 1.3, y: -0.3, z: -1.2 + i * 1.2, rz: Math.PI / 2 }, 8); if (i === 1) guns.push([s * 1.7, -0.3, 0]); }
      for (const s of [-1, 1]) b.cyl(0.04, 0.04, 2.6, DARK, { x: s * 0.9, y: 1.3, z: 0 }, 6);
      sp.box(0.1, 2.6, 0.4, "#c8ccd8", {}); sp.box(0.1, 0.4, 2.6, "#c8ccd8", {});
      spinAt = [0, 3.0, -8.2]; spinAxis = "x";
      rascal(b, 0, 0.5, 1.0, 1.3);
      break;
    }
    case "walker": {
      len = 6; width = 5; height = 8;
      b.box(3.6, 2.2, 3.6, "#5a6a8a", { y: 6.0 }, 0.4);
      b.box(3.62, 0.9, 1.6, GLASS, { y: 6.3, z: 1.2 }, 0.1);
      b.cyl(0.25, 0.28, 2.0, DARK, { x: -2.1, y: 6.0, z: 0.8, rx: Math.PI / 2 }, 10); guns.push([-2.1, 6.0, 1.8]);
      b.cyl(0.25, 0.28, 2.0, DARK, { x: 2.1, y: 6.0, z: 0.8, rx: Math.PI / 2 }, 10); guns.push([2.1, 6.0, 1.8]);
      for (const s of [-1, 1]) { b.box(0.7, 3.0, 0.7, "#3a4458", { x: s * 1.3, y: 3.6, z: 0, rz: s * 0.15 }, 0.2); b.box(0.8, 2.6, 0.8, "#3a4458", { x: s * 1.5, y: 1.4, z: 0.3 }, 0.2); b.box(1.4, 0.4, 2.0, "#2a2e38", { x: s * 1.5, y: 0.2, z: 0.5 }, 0.12); b.sphere(0.5, "#ffb02a", { x: s * 1.4, y: 2.7, z: 0.2 }, 10, 8); }
      b.cone(0.3, 1.2, "#ff5a3a", { y: 7.6, z: -0.6 }, 8);
      rascal(b, 0, 6.6, 0.4, 1.2);
      break;
    }
  }
  return { body: b.build(), spin: sp.empty ? null : sp.build(), spinAt, spinAxis, len, width, height, guns };
}

// ---------------------------------------------------------------- pickups
export type PickKind = "coin" | "heart" | "power" | "crate";
export function pickModel(k: PickKind): THREE.BufferGeometry {
  const b = new Builder();
  switch (k) {
    case "coin":
      b.cyl(0.5, 0.5, 0.12, "#e8a21a", { rx: Math.PI / 2 }, 18);
      b.cyl(0.4, 0.4, 0.14, "#ffd23a", { rx: Math.PI / 2 }, 18);
      b.extrude([[0, 0.26], [0.07, 0.08], [0.25, 0.08], [0.1, -0.04], [0.16, -0.24], [0, -0.12], [-0.16, -0.24], [-0.1, -0.04], [-0.25, 0.08], [-0.07, 0.08]], 0.17, "#fff2a8");
      break;
    case "heart":
      b.sphere(0.32, "#ff3a5a", { x: -0.2, y: 0.12 }, 12, 10); b.sphere(0.32, "#ff3a5a", { x: 0.2, y: 0.12 }, 12, 10);
      b.cone(0.46, 0.62, "#ff3a5a", { y: -0.28, rz: Math.PI }, 14);
      b.sphere(0.09, "#ffd0d8", { x: -0.25, y: 0.25, z: 0.25 }, 8, 6);
      break;
    case "power":
      b.ico(0.5, BODY, {}, 1);
      b.torus(0.62, 0.05, TRIM, { rx: Math.PI / 2 }, Math.PI * 2, 18);
      b.sphere(0.24, "#ffffff", {}, 10, 8);
      break;
    case "crate":
      b.box(1.0, 1.0, 1.0, "#c8823a", {}, 0.08);
      for (const y of [-0.38, 0.38]) b.box(1.04, 0.12, 1.04, "#8a5a2a", { y });
      b.box(0.5, 0.5, 1.06, "#ff5a3a", {}, 0.05);
      b.box(1.06, 0.5, 0.5, "#ff5a3a", {}, 0.05);
      break;
  }
  return b.build();
}
