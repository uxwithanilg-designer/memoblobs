// Everything on and around the train that isn't a car: the obstacles on the roofs (crates, striped barriers, open
// hatches, roof vents, hay bales, rolling barrels, toy cows on springs, the crane's swinging crate, dynamite, falling
// boulders), the things over the line (signal gantries, water-tower spouts, tunnel beams), the pickups (coins,
// hearts, power-ups, golden tickets), and the scenery: each region's big landforms (arches, mesas, buttes, peaks,
// cypress, toy blocks, volcano cones, crystal caves, moon craters, taffy cliffs, giant gears), the small things by the
// line, the side tracks, and the set pieces (tunnel rings, trestle bents, a frontier town, cranes, the stampede).
import * as THREE from "three";
import { at, box, cap, cone, cyl, flip, lathe, merge, paint, rbox, rnd, rock, sph, tor, type G } from "./kit";
import type { Region } from "../regions";

const IRON = "#34343C", BRASS = "#E8C060", WOOD = "#B8743E", WOOD2 = "#8A5A30", YEL = "#F2C230", BLK = "#1E1E22";

// ---------------------------------------------------------------- obstacles (origin on the deck, centred on a lane)
export function crateGeo(): G {
  const parts = [rbox(1.12, 0.96, 1.1, 0.05, WOOD, 0, 0.48, 0)];
  for (const y of [0.06, 0.9]) parts.push(box(1.16, 0.1, 1.14, WOOD2, 0, y, 0));
  for (const x of [-0.53, 0.53]) for (const z of [-0.52, 0.52]) parts.push(box(0.1, 0.96, 0.1, WOOD2, x, 0.48, z));
  parts.push(box(0.08, 1.1, 0.06, WOOD2, 0, 0.48, 0.56, 0), at(box(0.08, 1.3, 0.06, WOOD2), 0, 0.48, 0.57, 0, 0, 0.75));
  parts.push(rbox(0.5, 0.26, 0.02, 0.02, "#E8DCC0", 0.18, 0.6, 0.56), box(0.06, 0.06, 0.03, "#C8463A", 0.18, 0.6, 0.57));
  return merge(parts);
}
export function stackGeo(): G {
  const a = crateGeo(), b = crateGeo();
  at(b, 0.04, 0.98, 0.02, 0, 0.18, 0, 0.92);
  return merge([a, b, rbox(0.4, 0.4, 0.4, 0.04, "#C8463A", -0.2, 2.05, 0.1), box(0.42, 0.06, 0.42, "#F2F2EA", -0.2, 2.05, 0.1)]);
}
/** a striped beam across `lanes` lanes at height y (low: jump it; high: slide under it), on two posts */
export function barrierGeo(lanes: number, y: number, h: number): G {
  const w = lanes * 1.35 + 0.5, parts: G[] = [];
  const n = Math.round(w / 0.32);
  for (let i = 0; i < n; i++) parts.push(box(w / n, h, 0.24, i % 2 ? YEL : BLK, -w / 2 + (i + 0.5) * (w / n), y, 0));
  parts.push(box(w + 0.05, 0.04, 0.26, "#FFFFFF", 0, y + h / 2, 0));
  for (const s of [-1, 1]) parts.push(rbox(0.18, y + h / 2 + 0.1, 0.24, 0.05, "#C83A2A", s * (w / 2 + 0.05), (y + h / 2 + 0.1) / 2, 0), box(0.36, 0.08, 0.5, IRON, s * (w / 2 + 0.05), 0.04, 0), sph(0.12, y > 0.8 ? "#FF4A3A" : "#FFD040", s * (w / 2 + 0.05), y + h / 2 + 0.2, 0));
  return merge(parts);
}
/** an open roof hatch: a dark hole and its lid swung up */
export function hatchGeo(): G {
  return merge([
    box(1.25, 0.03, 1.5, "#120C08", 0, 0.015, 0), box(1.35, 0.08, 0.1, IRON, 0, 0.04, 0.78), box(1.35, 0.08, 0.1, IRON, 0, 0.04, -0.78), box(0.1, 0.08, 1.6, IRON, 0.66, 0.04, 0), box(0.1, 0.08, 1.6, IRON, -0.66, 0.04, 0),
    at(merge([box(1.3, 0.08, 1.5, "#6A6A74", 0, 0, 0.75), box(1.1, 0.03, 1.2, "#8A8A94", 0, 0.05, 0.75), sph(0.06, BRASS, 0, 0.07, 1.3)]), 0, 0.05, 0.8, -1.25, 0, 0),
  ]);
}
export function ventGeo(): G { return merge([cyl(0.28, 0.32, 0.6, "#5A5A64", 0, 0.3, 0, 0, 0, 0, 14), lathe([[0.001, 0], [0.52, 0], [0.5, 0.08], [0.3, 0.26], [0.001, 0.3]], "#4A4A52", 0, 0.58, 0, 16), sph(0.07, BRASS, 0, 0.9, 0)]); }
export function hayGeo(): G {
  const parts = [rbox(1.15, 0.86, 1.3, 0.2, "#E8C860", 0, 0.43, 0)];
  for (const z of [-0.35, 0.35]) parts.push(tor(0.5, 0.025, "#8A5A30", 0, 0.43, z, 0, Math.PI / 2, 0));
  for (let i = 0; i < 12; i++) parts.push(cap(0.025, 0.25, "#F8E090", -0.5 + (i % 4) * 0.33, 0.88, -0.5 + Math.floor(i / 4) * 0.5, 0.3 * ((i % 3) - 1), 0, 0.8 * ((i % 2) - 0.5)));
  return merge(parts);
}
/** a barrel lying on its side (it rolls along the lane towards you) */
export function barrelGeo(): G {
  return at(merge([lathe([[0.001, -0.55], [0.36, -0.55], [0.44, -0.2], [0.45, 0], [0.44, 0.2], [0.36, 0.55], [0.001, 0.55]], WOOD, 0, 0, 0, 18), tor(0.43, 0.035, IRON, 0, -0.3, 0, Math.PI / 2), tor(0.43, 0.035, IRON, 0, 0.3, 0, Math.PI / 2), cyl(0.3, 0.3, 0.02, "#C8463A", 0, 0.56, 0, 0, 0, 0, 14)]), 0, 0.45, 0, 0, 0, Math.PI / 2);
}
/** a toy cow on a big spring */
export function cowGeo(): G {
  const parts: G[] = [];
  for (let k = 0; k < 5; k++) parts.push(tor(0.2, 0.04, "#B8BCC8", 0, 0.1 + k * 0.1, 0, Math.PI / 2));
  parts.push(cyl(0.3, 0.3, 0.06, "#4AA84A", 0, 0.03, 0, 0, 0, 0, 18));
  const y = 0.85;
  parts.push(rbox(0.75, 0.62, 1.15, 0.26, "#F8F8F2", 0, y, 0));
  for (const [x, yy, z, r] of [[0.3, 0.1, 0.2, 0.18], [-0.28, 0.05, -0.25, 0.2], [0.1, 0.28, -0.35, 0.14], [-0.33, -0.1, 0.32, 0.13]] as const) parts.push(sph(r, BLK, x, y + yy, z, 0.45, 1, 1));
  for (const x of [-0.24, 0.24]) for (const z of [-0.38, 0.38]) parts.push(cap(0.08, 0.16, "#F8F8F2", x, y - 0.38, z), sph(0.09, "#3A3A3A", x, y - 0.52, z));
  parts.push(rbox(0.5, 0.48, 0.5, 0.18, "#F8F8F2", 0, y + 0.2, 0.7), rbox(0.42, 0.26, 0.2, 0.1, "#F2A8B8", 0, y + 0.08, 0.95), sph(0.03, BLK, 0.08, y + 0.1, 1.05), sph(0.03, BLK, -0.08, y + 0.1, 1.05));
  parts.push(sph(0.06, BLK, 0.13, y + 0.3, 0.93), sph(0.06, BLK, -0.13, y + 0.3, 0.93), sph(0.02, "#FFFFFF", 0.14, y + 0.32, 0.98), sph(0.02, "#FFFFFF", -0.12, y + 0.32, 0.98));
  for (const s of [-1, 1]) parts.push(cone(0.05, 0.22, "#F2E8C8", s * 0.2, y + 0.5, 0.68, 0, 0, s * -0.6), sph(0.08, "#F8F8F2", s * 0.3, y + 0.3, 0.62, 1.3, 0.6, 0.8));
  parts.push(cyl(0.1, 0.13, 0.14, BRASS, 0, y - 0.1, 0.9, 0, 0, 0, 12), cap(0.03, 0.4, "#F8F8F2", 0, y + 0.1, -0.62, 0.9, 0, 0));
  return merge(parts);
}
/** the crane's boom arm with a crate on its hook (the arm turns about x = 0 at the mast) */
export function boomGeo(): G {
  const parts: G[] = [box(0.3, 0.3, 0.3, "#C83A2A", 0, 0, 0)];
  for (let i = 0; i < 6; i++) parts.push(box(0.9, 0.08, 0.08, "#C83A2A", -0.45 - i * 0.9, 0.18, 0.18), box(0.9, 0.08, 0.08, "#C83A2A", -0.45 - i * 0.9, 0.18, -0.18), box(0.9, 0.08, 0.08, "#C83A2A", -0.45 - i * 0.9, -0.18, 0), at(box(0.08, 0.5, 0.08, "#E8B030"), -0.45 - i * 0.9, 0, 0.1, 0.4, 0, 0.6));
  parts.push(cyl(0.02, 0.02, 1.4, IRON, -4.6, -0.75, 0), tor(0.12, 0.03, "#6A6A74", -4.6, -1.5, 0, 0, Math.PI / 2, 0, Math.PI * 1.5));
  const c = crateGeo(); at(c, -4.6, -2.6, 0, 0, 0.3, 0, 0.95);
  parts.push(c);
  return merge(parts);
}
export function dynamiteGeo(): G {
  const parts: G[] = [];
  for (const [x, z] of [[-0.12, 0], [0.12, 0], [0, 0.18], [0, -0.18]] as const) parts.push(cyl(0.11, 0.11, 0.7, "#D8302A", x, 0.11, z, 0, 0, Math.PI / 2, 10));
  parts.push(tor(0.25, 0.03, "#F2E8C8", 0, 0.11, 0, 0, Math.PI / 2, 0), cap(0.015, 0.25, "#3A2A24", 0.4, 0.2, 0, 0, 0, -1.0));
  return merge(parts);
}
export const boulderGeo = (r: Region) => rock(0.75, r.rock, r.rock2, 99, 0.9, 2);

// ---------------------------------------------------------------- over the line (world)
/** a signal gantry across the line, its beam at slide height above the roofs */
export function gantryGeo(deck: number): G {
  const y = deck + 1.3, parts: G[] = [];
  for (const s of [-1, 1]) parts.push(box(0.35, y + 0.6, 0.35, IRON, s * 3.0, (y + 0.6) / 2, 0), box(0.7, 0.2, 0.7, IRON, s * 3.0, 0.1, 0));
  for (let i = 0; i < 10; i++) parts.push(box(0.6, 0.38, 0.32, i % 2 ? YEL : BLK, -2.7 + i * 0.6, y + 0.2, 0));
  parts.push(box(6.4, 0.08, 0.42, IRON, 0, y + 0.42, 0), box(6.4, 0.08, 0.42, IRON, 0, y - 0.02, 0));
  for (const x of [-1.35, 0, 1.35]) parts.push(rbox(0.4, 0.9, 0.3, 0.08, BLK, x, y + 0.85, 0.05), sph(0.11, x === 0 ? "#5AF07A" : "#FF4A3A", x, y + 1.05, -0.12), sph(0.11, "#3A3A3A", x, y + 0.75, -0.12));
  return merge(parts);
}
/** a water tower beside the line with its spout swung across the roofs */
export function towerGeo(deck: number): G {
  const parts: G[] = [];
  const tx = 5.4, ty = deck + 3.2;
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) parts.push(box(0.25, ty - 1, 0.25, WOOD2, tx + x * 1.3, (ty - 1) / 2, z * 1.3));
  parts.push(at(box(0.12, 3.6, 0.12, WOOD2), tx, ty / 2, 1.3, 0, 0, 0.75), at(box(0.12, 3.6, 0.12, WOOD2), tx, ty / 2, -1.3, 0, 0, -0.75));
  parts.push(cyl(2.0, 2.1, 3.0, "#A86A3A", tx, ty + 0.6, 0, 0, 0, 0, 22), tor(2.08, 0.07, IRON, tx, ty - 0.3, 0, Math.PI / 2), tor(2.04, 0.07, IRON, tx, ty + 1.4, 0, Math.PI / 2), cone(2.3, 1.2, "#5A3A2A", tx, ty + 2.7, 0, 0, 0, 0, 22));
  // the spout, swung over the line at slide height
  const y = deck + 1.35;
  parts.push(cyl(0.22, 0.22, tx + 1.8, "#3A3A42", (tx - 1.8) / 2 - 0.2, y + 0.1, 0, 0, 0, Math.PI / 2, 12), cyl(0.3, 0.26, 0.5, "#3A3A42", -2.6, y - 0.05, 0, 0, 0, 0, 12), box(0.08, ty - y, 0.08, IRON, tx - 1.9, (ty + y) / 2, 0));
  return merge(parts);
}
/** a low timber beam in a tunnel, with a lantern hanging from it */
export function beamGeo(deck: number): G {
  const y = deck + 1.35;
  return merge([box(7.2, 0.42, 0.5, WOOD2, 0, y + 0.2, 0), box(7.3, 0.08, 0.55, IRON, 0, y - 0.02, 0), cyl(0.02, 0.02, 0.4, IRON, 1.8, y - 0.2, 0.3), rbox(0.24, 0.32, 0.24, 0.05, "#2A2A30", 1.8, y - 0.5, 0.3)]);
}
export const lanternGlowGeo = () => sph(0.13, "#FFD27A", 0, 0, 0, 1, 1, 1, 10);

// ---------------------------------------------------------------- pickups
export function coinGeo(): G {
  const parts = [cyl(0.34, 0.34, 0.08, "#E8A820", 0, 0, 0, Math.PI / 2, 0, 0, 24), tor(0.31, 0.04, "#FFD84A", 0, 0, 0)];
  for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; parts.push(at(cone(0.075, 0.2, "#FFE890", 0, 0, 0, 0, 0, 0, 4), Math.sin(a) * 0.08, Math.cos(a) * 0.08, 0.05, 0, 0, -a)); parts.push(at(cone(0.075, 0.2, "#FFE890", 0, 0, 0, 0, 0, 0, 4), Math.sin(a) * 0.08, Math.cos(a) * 0.08, -0.05, 0, 0, -a)); }
  return merge(parts);
}
export function heartGeo(): G { return merge([sph(0.22, "#FF3A5A", 0.13, 0.1, 0, 1, 1, 0.75), sph(0.22, "#FF3A5A", -0.13, 0.1, 0, 1, 1, 0.75), at(cone(0.3, 0.42, "#FF3A5A", 0, 0, 0, 0, 0, 0, 16), 0, -0.16, 0, Math.PI, 0, 0, 1, 1, 0.55), sph(0.06, "#FFFFFF", 0.18, 0.2, 0.14)]); }
export type PowerKind = "magnet" | "shield" | "boots" | "double" | "turbo" | "lasso";
export function powerGeo(k: PowerKind): G {
  switch (k) {
    case "magnet": return merge([tor(0.24, 0.1, "#E83A3A", 0, 0.05, 0, 0, 0, 0, Math.PI), cyl(0.1, 0.1, 0.22, "#E83A3A", 0.24, -0.06, 0, 0, 0, 0, 12), cyl(0.1, 0.1, 0.22, "#E83A3A", -0.24, -0.06, 0, 0, 0, 0, 12), cyl(0.105, 0.105, 0.12, "#E8E8F0", 0.24, -0.22, 0, 0, 0, 0, 12), cyl(0.105, 0.105, 0.12, "#E8E8F0", -0.24, -0.22, 0, 0, 0, 0, 12)]);
    case "shield": return merge([sph(0.34, "#5AB8FF", 0, 0, 0, 1, 1, 0.45), tor(0.34, 0.05, BRASS, 0, 0, 0), sph(0.1, "#FFFFFF", 0.08, 0.1, 0.16)]);
    case "boots": return merge([rbox(0.24, 0.42, 0.24, 0.08, "#C83A2A", 0, 0.05, -0.05), rbox(0.26, 0.16, 0.48, 0.07, "#C83A2A", 0, -0.18, 0.06), cyl(0.09, 0.12, 0.2, "#B8BCC8", 0, -0.12, -0.25, Math.PI / 2, 0, 0, 10), cone(0.1, 0.24, "#FFB03A", 0, -0.12, -0.45, -Math.PI / 2, 0, 0, 10)]);
    case "double": return merge([cyl(0.26, 0.26, 0.07, "#E8A820", -0.1, 0, 0, Math.PI / 2, 0, 0, 20), cyl(0.26, 0.26, 0.07, "#FFD84A", 0.12, 0.05, 0.08, Math.PI / 2, 0, 0, 20), box(0.08, 0.3, 0.06, "#C83A2A", 0.12, 0.05, 0.13, 0), at(box(0.07, 0.3, 0.06, "#C83A2A"), 0.12, 0.05, 0.13, 0, 0, 0.8), at(box(0.07, 0.3, 0.06, "#C83A2A"), 0.12, 0.05, 0.13, 0, 0, -0.8)]);
    case "turbo": return merge([at(box(0.14, 0.42, 0.12, "#FFE040"), 0.06, 0.16, 0, 0, 0, -0.45), at(box(0.3, 0.1, 0.12, "#FFE040"), 0, 0, 0, 0, 0, 0.2), at(box(0.14, 0.42, 0.12, "#FFE040"), -0.06, -0.16, 0, 0, 0, -0.45), at(cone(0.12, 0.2, "#FFE040", 0, 0, 0, 0, 0, 0, 4), -0.13, -0.42, 0, 0, 0, Math.PI + 0.4)]);
    case "lasso": return merge([tor(0.26, 0.05, "#C8A060", 0, 0.08, 0, Math.PI / 2 - 0.3, 0, 0), tor(0.2, 0.04, "#B8904A", 0, 0.02, 0, Math.PI / 2 - 0.2, 0, 0), cap(0.04, 0.4, "#C8A060", 0.25, -0.2, 0, 0, 0, 0.5)]);
  }
}
export function ticketGeo(): G { return merge([rbox(0.7, 0.4, 0.05, 0.05, "#FFD84A", 0, 0, 0), rbox(0.6, 0.3, 0.06, 0.04, "#E8A820", 0, 0, 0), sph(0.07, "#C83A2A", 0, 0, 0.03, 1, 1, 0.4), box(0.5, 0.03, 0.07, "#C83A2A", 0, 0.1, 0), box(0.5, 0.03, 0.07, "#C83A2A", 0, -0.1, 0)]); }
/** a soft disc under a pickup (its glow on the roof) */
export const glowDiscGeo = () => paint(new THREE.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2), "#FFFFFF");

// ---------------------------------------------------------------- scenery: big landforms
export function landformGeo(kind: Region["landform"], r: Region, seed: number): G {
  const R = rnd(seed);
  switch (kind) {
    case "mesas": { const g = rock(1, r.rock, r.rock2, seed, 0.55, 3); g.scale(26 + R() * 30, 30 + R() * 26, 22 + R() * 26); flatTop(g, 0.55 * 0.82); return g; }
    case "buttes": { const g = rock(1, r.rock, r.rock2, seed, 1.6, 3); g.scale(9 + R() * 6, 22 + R() * 18, 9 + R() * 6); flatTop(g, 1.6 * 0.86); return g; }
    case "arches": return archGeo(r, seed, 26 + R() * 10);
    case "hills": { const g = rock(1, r.ground2, r.ground, seed, 0.45, 3); g.scale(40 + R() * 40, 18 + R() * 12, 30 + R() * 30); return g; }
    case "peaks": {
      const g = rock(1, r.rock, r.rock2, seed, 1.5, 3); g.scale(28 + R() * 20, 30 + R() * 25, 28 + R() * 20);
      // snow (or ash) on the top third
      const p = g.attributes.position, c = g.attributes.color, top = new THREE.Color(r.id === "ember" ? "#6A5A58" : "#F4F8FF");
      let ymax = 0; for (let i = 0; i < p.count; i++) ymax = Math.max(ymax, p.getY(i));
      for (let i = 0; i < p.count; i++) if (p.getY(i) > ymax * (0.55 + 0.1 * Math.sin(p.getX(i) * 0.3))) c.setXYZ(i, top.r, top.g, top.b);
      return g;
    }
    case "cypress": return cypressGeo(r, seed, 2.4);
    case "wheat": { const parts: G[] = []; for (let i = 0; i < 40; i++) parts.push(cap(0.25, 1.4 + R(), i % 3 ? r.plant : r.plant2, (R() - 0.5) * 30, 0.9, (R() - 0.5) * 30, (R() - 0.5) * 0.3, 0, (R() - 0.5) * 0.3)); return merge(parts); }
    case "blocks": {
      const parts: G[] = [], cols = ["#E84A4A", "#3A8AE8", "#F0C030", "#4AC86A", "#A85AE8", "#FF8A3A"];
      let y = 0;
      for (let k = 0; k < 3 + Math.floor(R() * 4); k++) { const s = 7 + R() * 5; parts.push(rbox(s, s, s, 0.7, cols[Math.floor(R() * cols.length)], (R() - 0.5) * 3, y + s / 2, (R() - 0.5) * 3, 0, R() * 0.6, 0)); y += s * 0.98; }
      return merge(parts);
    }
    case "cones": {
      const h = 40 + R() * 30, g = cone(28 + R() * 14, h, r.rock, 0, h / 2, 0, 0, 0, 0, 22);
      const p = g.attributes.position, c = g.attributes.color, lava = new THREE.Color(r.id === "ember" ? "#FF6A2A" : r.plant2), dark = new THREE.Color(r.rock2);
      for (let i = 0; i < p.count; i++) { const t = p.getY(i) / h; const k = Math.sin(p.getX(i) * 0.5 + p.getZ(i) * 0.3) > 0.85 && t > 0.3 ? lava : t < 0.3 ? dark : null; if (k) c.setXYZ(i, k.r, k.g, k.b); }
      return merge([g, cyl(6, 9, 3, r.id === "ember" ? "#FF8A3A" : r.plant2, 0, h - 1, 0, 0, 0, 0, 16)]);
    }
    case "caves": { const g = archGeo(r, seed, 18 + R() * 8); return g; }
    case "craters": { const parts: G[] = []; const rr = 10 + R() * 12; for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; const g = rock(1, r.rock, r.rock2, seed + k, 0.6, 1); g.scale(5, 4 + R() * 3, 5); g.translate(Math.cos(a) * rr, 0.5, Math.sin(a) * rr); parts.push(g); } return merge(parts); }
    case "candy": {
      const parts: G[] = [], cols = [r.rock, r.plant2, "#FFFFFF", r.rock2];
      const h = 18 + R() * 18;
      for (let k = 0; k < 7; k++) parts.push(cyl(11 - k * 0.6, 11.5 - k * 0.6, h / 7, cols[k % cols.length], 0, (k + 0.5) * (h / 7), 0, 0, 0, 0, 22));
      parts.push(sph(10.5 - 7 * 0.6 + 1, "#FFFFFF", 0, h, 0, 1, 0.4, 1, 18));
      return merge(parts);
    }
    case "gears": return gearGeo(10 + R() * 8, r.rock, r.plant2, 18 + Math.floor(R() * 8));
  }
}
function flatTop(g: G, k: number) {
  const p = g.attributes.position;
  let ymax = 0; for (let i = 0; i < p.count; i++) ymax = Math.max(ymax, p.getY(i));
  for (let i = 0; i < p.count; i++) if (p.getY(i) > ymax * k) p.setY(i, ymax * k + (p.getY(i) - ymax * k) * 0.12);
  g.computeVertexNormals();
}
/** a natural rock arch: two lumpy legs and a lumpy span */
export function archGeo(r: Region, seed: number, span: number): G {
  const R = rnd(seed), parts: G[] = [];
  const tube = new THREE.TorusGeometry(span / 2, span * 0.16, 14, 28, Math.PI);
  const p = tube.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = 1 + 0.12 * Math.sin(x * 0.4 + seed) * Math.cos(y * 0.5) + 0.08 * Math.sin(z * 0.9 + x * 0.2); p.setXYZ(i, x * k, y * k * 1.15, z * (1 + 0.5 * (k - 1)) * 1.6); }
  tube.computeVertexNormals();
  const arch = paint(tube, r.rock);
  const c = arch.attributes.color, pp = arch.attributes.position, a = new THREE.Color(r.rock), b = new THREE.Color(r.rock2), t = new THREE.Color();
  for (let i = 0; i < pp.count; i++) { const band = 0.5 + 0.5 * Math.sin(pp.getY(i) * 0.6 + R() * 0.2); t.copy(a).lerp(b, band * 0.6); c.setXYZ(i, t.r, t.g, t.b); }
  parts.push(arch);
  for (const s of [-1, 1]) { const g = rock(1, r.rock, r.rock2, seed + s * 7, 1.3, 2); g.scale(span * 0.2, span * 0.28, span * 0.24); g.translate(s * span / 2, 0, 0); parts.push(g); }
  return merge(parts);
}
export function cypressGeo(r: Region, seed: number, s: number): G {
  const R = rnd(seed), parts: G[] = [lathe([[1.2, 0], [0.7, 0.8], [0.45, 3], [0.4, 9], [0.001, 9.2]], "#5A4A3A", 0, 0, 0, 10)];
  for (let k = 0; k < 4; k++) parts.push(sph(2.4 + R() * 1.4, k % 2 ? r.plant : r.plant2, (R() - 0.5) * 3, 8 + k * 1.2, (R() - 0.5) * 3, 1.2, 0.6, 1.2, 10));
  for (let k = 0; k < 8; k++) parts.push(cone(0.25, 2.2 + R() * 1.5, "#8AA86A", (R() - 0.5) * 4, 6.2, (R() - 0.5) * 4, Math.PI, 0, 0, 5));
  const g = merge(parts); g.scale(s, s, s); return g;
}
/** a gear wheel standing on edge (axis along z) */
export function gearGeo(r: number, c: string, c2: string, teeth: number): G {
  const parts: G[] = [cyl(r, r, r * 0.25, c, 0, 0, 0, Math.PI / 2, 0, 0, 32), cyl(r * 0.3, r * 0.3, r * 0.32, c2, 0, 0, 0, Math.PI / 2, 0, 0, 20)];
  for (let k = 0; k < teeth; k++) { const a = (k / teeth) * Math.PI * 2; parts.push(at(box(r * 0.18, r * 0.22, r * 0.25, c), Math.cos(a) * r * 1.06, Math.sin(a) * r * 1.06, 0, 0, 0, a + Math.PI / 2)); }
  for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; parts.push(at(box(r * 0.12, r * 0.7, r * 0.2, c2), Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, 0, 0, 0, a + Math.PI / 2)); }
  return merge(parts);
}

// ---------------------------------------------------------------- scenery: small things by the line
export type PropKind = Region["props"][number];
export function propGeo(kind: PropKind, r: Region, seed: number): G {
  const R = rnd(seed);
  switch (kind) {
    case "cactus": {
      const h = 3 + R() * 3, parts: G[] = [cap(0.38, h, r.plant, 0, h / 2 + 0.3, 0)];
      for (const s of [-1, 1]) if (R() < 0.85) { const y = h * (0.35 + R() * 0.3), l = 0.9 + R() * 1.2; parts.push(cap(0.26, 0.6, r.plant, s * 0.62, y, 0, 0, 0, Math.PI / 2), cap(0.26, l, r.plant, s * 1.0, y + l / 2 + 0.1, 0)); }
      for (let k = 0; k < 8; k++) parts.push(box(0.05, h, 0.05, r.plant2, Math.cos(k) * 0.36, h / 2 + 0.3, Math.sin(k) * 0.36));
      if (R() < 0.5) parts.push(sph(0.18, "#FF6A8A", 0, h + 0.75, 0));
      return merge(parts);
    }
    case "pine": { const h = 5 + R() * 4, parts: G[] = [cyl(0.25, 0.35, h * 0.3, "#5A3A24", 0, h * 0.15, 0, 0, 0, 0, 8)]; for (let k = 0; k < 4; k++) parts.push(cone(2.2 - k * 0.45, h * 0.35, k % 2 ? r.plant : r.plant2, 0, h * (0.3 + k * 0.17), 0, 0, 0, 0, 10)); if (r.id === "frost") for (let k = 0; k < 3; k++) parts.push(cone(1.6 - k * 0.42, h * 0.12, "#F4F8FF", 0, h * (0.4 + k * 0.17), 0, 0, 0, 0, 10)); return merge(parts); }
    case "cypress": return cypressGeo(r, seed, 0.7 + R() * 0.3);
    case "palm": { const parts: G[] = []; for (let k = 0; k < 6; k++) parts.push(cyl(0.3 - k * 0.02, 0.34 - k * 0.02, 1.1, "#8A6A4A", k * 0.12, 0.55 + k * 1.05, 0, 0, 0, -0.1, 8)); for (let k = 0; k < 7; k++) parts.push(cap(0.2, 2.6, r.plant, 0.7 + Math.cos(k) * 1.2, 6.5, Math.sin(k) * 1.2, Math.sin(k) * 1.1, 0, Math.cos(k) * 1.1)); return merge(parts); }
    case "crystal": { const parts: G[] = []; for (let k = 0; k < 5; k++) { const h = 1.5 + R() * 3.5; parts.push(at(cyl(0.001, 0.45, h * 0.25, k % 2 ? r.plant : r.plant2, 0, h * 0.5 + h * 0.125, 0, 0, 0, 0, 6), (R() - 0.5) * 1.5, 0, (R() - 0.5) * 1.5, (R() - 0.5) * 0.6, 0, (R() - 0.5) * 0.6), at(cyl(0.45, 0.45, h, k % 2 ? r.plant : r.plant2, 0, h / 2, 0, 0, 0, 0, 6), (R() - 0.5) * 1.5, 0, (R() - 0.5) * 1.5, (R() - 0.5) * 0.6, 0, (R() - 0.5) * 0.6)); } return merge(parts); }
    case "lolly": { const h = 2.5 + R() * 3; return merge([cyl(0.09, 0.09, h, "#FFFFFF", 0, h / 2, 0, 0, 0, 0, 8), cyl(1.0, 1.0, 0.3, R() < 0.5 ? r.rock : r.plant2, 0, h + 0.9, 0, Math.PI / 2, 0, 0, 22), tor(0.65, 0.12, "#FFFFFF", 0, h + 0.9, 0.16, 0, 0, 0), tor(0.32, 0.1, "#FFFFFF", 0, h + 0.9, 0.16, 0, 0, 0)]); }
    case "gear": { const g = gearGeo(1.6 + R(), r.rock, r.plant2, 12); g.translate(0, 2.2, 0); return g; }
    case "bush": { const parts: G[] = []; for (let k = 0; k < 4; k++) parts.push(sph(0.7 + R() * 0.5, k % 2 ? r.plant : r.plant2, (R() - 0.5) * 1.4, 0.5 + R() * 0.3, (R() - 0.5) * 1.4, 1, 0.8, 1, 10)); return merge(parts); }
    case "rock": { const g = rock(1.2 + R() * 1.5, r.rock, r.rock2, seed, 0.7, 1); return g; }
    case "crayon": { const c = ["#E84A4A", "#3A8AE8", "#F0C030", "#4AC86A", "#A85AE8"][Math.floor(R() * 5)]; return at(merge([cyl(0.45, 0.45, 6, c, 0, 0, 0, 0, 0, 0, 6), cyl(0.47, 0.47, 3.6, "#F2F2EA", 0, -0.4, 0, 0, 0, 0, 6), cone(0.45, 1.2, c, 0, 3.6, 0, 0, 0, 0, 6)]), 0, 0.5, 0, 0, R() * 3, Math.PI / 2 - 0.12); }
    case "post": { return merge([cyl(0.12, 0.16, 7.5, "#6A4A30", 0, 3.75, 0, 0, 0, 0, 8), box(2.2, 0.16, 0.16, "#6A4A30", 0, 7.0, 0), sph(0.09, "#5AC8E8", 0.9, 7.15, 0), sph(0.09, "#5AC8E8", -0.9, 7.15, 0), sph(0.09, "#5AC8E8", 0.4, 7.15, 0)]); }
    case "skull": { return merge([sph(0.55, "#F2EAD8", 0, 0.45, 0, 1, 0.8, 1.3), sph(0.12, BLK, 0.2, 0.55, 0.55), sph(0.12, BLK, -0.2, 0.55, 0.55), cap(0.1, 1.2, "#F2EAD8", 0.75, 0.6, 0, 0, 0, Math.PI / 2 - 0.4), cap(0.1, 1.2, "#F2EAD8", -0.75, 0.6, 0, 0, 0, -Math.PI / 2 + 0.4)]); }
    case "cone": { return merge([cone(1.0, 2.2, r.plant2, 0, 1.1, 0, 0, 0, 0, 16), tor(0.62, 0.08, "#FFFFFF", 0, 1.1, 0, Math.PI / 2), box(2.2, 0.2, 2.2, r.plant2, 0, 0.1, 0)]); }
    case "windmill": {
      const parts: G[] = [];
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) parts.push(at(box(0.15, 9, 0.15, "#6A6A74"), x * 0.8, 4.5, z * 0.8, z * 0.08, 0, -x * 0.08));
      parts.push(cyl(0.3, 0.3, 0.6, "#4A4A52", 0, 9.2, 0.3, Math.PI / 2, 0, 0, 10));
      for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; parts.push(at(box(0.5, 2.0, 0.05, k % 2 ? "#E8E8F0" : "#C83A3A"), Math.cos(a) * 1.3, 9.2 + Math.sin(a) * 1.3, 0.62, 0, 0, a - Math.PI / 2)); }
      parts.push(box(0.12, 0.12, 2.5, "#6A6A74", 0, 9.2, -1.2), box(0.05, 1.2, 1.4, "#C83A3A", 0, 9.4, -2.4));
      return merge(parts);
    }
  }
}

// ---------------------------------------------------------------- the line and the set pieces
/** 6 m of side track: sleepers and two rails */
export function trackGeo(r: Region): G {
  const parts: G[] = [];
  for (let z = -2.7; z <= 2.7; z += 0.9) parts.push(box(3.0, 0.18, 0.36, "#5A3E2A", 0, 0.09, z));
  for (const x of [-1.08, 1.08]) parts.push(box(0.14, 0.18, 6, "#9AA0AA", x, 0.27, 0), box(0.24, 0.05, 6, "#6A6A74", x, 0.2, 0));
  parts.push(box(3.8, 0.1, 6, r.bed, 0, 0.0, 0));
  return merge(parts);
}
/** one ring of a rock tunnel with a timber frame and lanterns (6 m long) */
export function tunnelGeo(r: Region, seed: number): G {
  const parts: G[] = [];
  const shell = new THREE.CylinderGeometry(9, 9, 6.8, 22, 1, true, -0.15, Math.PI + 0.3);
  shell.rotateZ(Math.PI / 2); shell.rotateY(Math.PI / 2);
  const p = shell.attributes.position, R = rnd(seed);
  for (let i = 0; i < p.count; i++) { const k = 1 + (R() - 0.5) * 0.12; p.setX(i, p.getX(i) * k); p.setY(i, p.getY(i) * k * 1.0); }
  shell.computeVertexNormals();
  parts.push(flip(paint(shell, r.rock2, 0.8)));
  for (const s of [-1, 1]) parts.push(box(0.45, 7.4, 0.45, WOOD2, s * 5.6, 3.7, 0));
  parts.push(box(12, 0.5, 0.5, WOOD2, 0, 7.6, 0));
  for (const s of [-1, 1]) parts.push(rbox(0.3, 0.42, 0.3, 0.06, "#2A2A30", s * 5.2, 6.6, 0.3));
  parts.push(box(16, 0.2, 6.2, r.ground2, 0, -0.1, 0));
  return merge(parts);
}
/** a timber trestle bent under the line (for the high bridges), 40 m tall */
export function trestleGeo(): G {
  const parts: G[] = [];
  const H = 46;
  for (const s of [-1, 1]) parts.push(at(box(0.5, H, 0.5, WOOD2), s * 2.4, -H / 2, 0, 0, 0, s * 0.08), at(box(0.45, H, 0.45, WOOD), s * 1.2, -H / 2, 0, 0, 0, s * 0.03));
  for (let y = -4; y > -H; y -= 6) { parts.push(box(6.4 - (y / H) * 3, 0.35, 0.4, WOOD2, 0, y, 0)); parts.push(at(box(0.25, 7.5, 0.25, WOOD), 0, y - 3, 0.1, 0, 0, 0.75), at(box(0.25, 7.5, 0.25, WOOD), 0, y - 3, -0.1, 0, 0, -0.75)); }
  parts.push(box(5, 0.5, 6.2, WOOD2, 0, -0.25, 0));
  return merge(parts);
}
/** a frontier town building (false front, awning, windows, a painted sign) — one of six */
export function buildingGeo(i: number, r: Region): G {
  const R = rnd(i * 31 + 7), cols = ["#C8643C", "#E8B868", "#6A9AC8", "#8AB86A", "#D88AA8", "#B8A890"], c = cols[i % cols.length];
  const w = 8 + R() * 5, h = 6 + R() * 5, d = 8;
  const parts: G[] = [box(w, h, d, c, 0, h / 2, 0), box(w + 0.4, 0.4, d + 0.2, "#5A3A2A", 0, h + 0.2, 0)];
  // false front facing the line (-x side of the building faces the track when placed at +x)
  parts.push(box(0.4, h * 0.45, w * 0.9, c, -d / 2, h + h * 0.2, 0, Math.PI / 2));
  parts.push(rbox(0.2, 1.4, w * 0.7, 0.1, "#F2E8D0", -d / 2 - 0.25, h + 0.9, 0), box(0.1, 0.9, w * 0.55, "#C83A2A", -d / 2 - 0.36, h + 0.9, 0));
  for (let k = 0; k < 3; k++) parts.push(rbox(0.12, 1.6, 1.3, 0.08, k === 1 ? "#5A3A24" : "#FFE8A0", -d / 2 - 0.05, 2.0 + (k === 1 ? -0.6 : 1.0), -w / 3 + k * (w / 3)));
  parts.push(box(2.2, 0.15, w, "#8A5A30", -d / 2 - 1.1, 3.4, 0, 0));
  for (const z of [-w / 2 + 0.4, w / 2 - 0.4]) parts.push(box(0.15, 3.4, 0.15, "#6A4A30", -d / 2 - 2.0, 1.7, z));
  parts.push(box(3, 0.3, w, "#8A6A4A", -d / 2 - 1.5, 0.15, 0));
  void r;
  return merge(parts);
}
/** a gantry crane over the side tracks in a yard */
export function yardCraneGeo(): G {
  const parts: G[] = [];
  for (const s of [-1, 1]) parts.push(box(0.6, 14, 0.6, "#E8B030", s * 9, 7, -2), box(0.6, 14, 0.6, "#E8B030", s * 9, 7, 2), box(0.5, 0.5, 4.5, "#E8B030", s * 9, 7, 0));
  parts.push(box(19, 1.0, 1.0, "#E8B030", 0, 14.2, -2), box(19, 1.0, 1.0, "#E8B030", 0, 14.2, 2), rbox(2.4, 1.6, 5, 0.1, "#C83A2A", 4, 13.4, 0), cyl(0.04, 0.04, 6, IRON, 4, 9.6, 0), rbox(3, 2.2, 2.2, 0.08, "#3A8AC8", 4, 5.6, 0));
  return merge(parts);
}
/** a toy bison galloping beside the line (bobbed by the game) */
export function bisonGeo(r: Region): G {
  const c = r.id === "frost" ? "#E8E4DC" : "#6A4A30", c2 = r.id === "frost" ? "#C8C0B8" : "#4A3020";
  return merge([
    rbox(1.5, 1.5, 2.6, 0.55, c, 0, 1.6, 0), sph(0.95, c2, 0, 2.0, 0.6, 1, 1.1, 1.1), rbox(0.8, 0.9, 0.9, 0.3, c2, 0, 1.5, 1.6),
    cone(0.12, 0.5, "#F2E8C8", 0.4, 2.1, 1.7, 0, 0, -1.0), cone(0.12, 0.5, "#F2E8C8", -0.4, 2.1, 1.7, 0, 0, 1.0),
    sph(0.08, BLK, 0.25, 1.8, 2.0), sph(0.08, BLK, -0.25, 1.8, 2.0),
    cap(0.18, 0.7, c2, 0.5, 0.55, 0.8), cap(0.18, 0.7, c2, -0.5, 0.55, 0.8), cap(0.18, 0.7, c2, 0.5, 0.55, -0.8), cap(0.18, 0.7, c2, -0.5, 0.55, -0.8),
    cyl(0.3, 0.3, 0.15, "#4AA84A", 0, 0.08, 0, 0, 0, 0, 16),
  ]);
}
/** a station platform with a roof, benches and a clock (beside the line) */
export function platformGeo(): G {
  const parts: G[] = [box(5, 1.2, 30, "#B8A890", 0, 0.6, 0), box(5.2, 0.12, 30.2, "#8A7A6A", 0, 1.26, 0)];
  for (let z = -13; z <= 13; z += 6.5) parts.push(box(0.25, 4.5, 0.25, "#5A3A2A", 1.5, 3.4, z));
  parts.push(box(5.4, 0.25, 31, "#C83A2A", 0.4, 5.7, 0), at(box(2.8, 0.15, 31, "#E8E0D0"), -1.6, 5.5, 0, 0, 0, 0.3));
  for (const z of [-8, 3]) parts.push(box(0.8, 0.5, 2.4, "#8A5A30", 1.8, 1.6, z));
  parts.push(cyl(0.6, 0.6, 0.2, "#F2F2EA", 1.5, 4.6, 0, 0, 0, Math.PI / 2, 20), tor(0.6, 0.06, BRASS, 1.5, 4.6, 0, 0, Math.PI / 2));
  return merge(parts);
}
