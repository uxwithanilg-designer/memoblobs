// Getaway Gunner's country: every roadside thing, big landform, far backdrop and set piece, sculpted in voxels in the
// world's own colours. Builders return a lit geometry and (when something glows: lamps, neon, windows, lava, crystals)
// a glow geometry drawn with the same transform.
//
// Near the road: cacti, rocks, power poles, road signs, fences, dead trees, pines (and snowy ones), birches, palms,
// bushes, flowers, street lamps, neon signs, hydrants, barrels, cones, hay bales, scarecrows, mailboxes, reeds,
// mangroves, ferns, bamboo, stone lanterns, cherry trees, crystals, skull poles, tombstones, crates, tyre stacks,
// acacias, termite towers, radar dishes, ice spikes, snowmen, burnt-out wrecks, billboards, totems, giant mushrooms,
// autumn trees, antennas, pylons, junk heaps, sunflowers, lava rocks and statues.
// A little way off: mesas, buttes, hills, forests, peaks, cliffs, dunes, pyramids, city blocks and towers, factories,
// silos, barns, wind turbines, volcanoes, temples, pagodas, castles, icebergs, rockets on their pads, lighthouses, ships,
// ruins, cabins, windmills, tanks, cranes, junk mountains, domes, stone arches and baobabs.
// On the horizon: a ring of far shapes per world. And the set pieces: bridges over gorges, tunnel rings, canyon walls,
// town fronts, city towers, crop rows, the sea, camp walls with watchtowers and the checkpoint gate.
import * as THREE from "three";
import { columns, merge, Vox } from "./vox";
import { fbm, makeRng, mix, noise2, shade, type Rng } from "./util";
import type { FarKind, LandKind, PropKind, World } from "./worlds";

export interface Art { lit: THREE.BufferGeometry; glow: THREE.BufferGeometry | null }
const art = (v: Vox, g?: Vox): Art => ({ lit: v.geometry(), glow: g && !g.empty ? g.geometry() : null });

// ------------------------------------------------------------------ helpers
/** a stepped trunk and a canopy of stacked, shrinking blocks */
function tree(v: Vox, r: Rng, trunk: string, leaf: string, h: number, w: number, layers = 3, round = false) {
  v.box(-0.18, 0, -0.18, 0.18, h * 0.55, 0.18, trunk);
  for (let i = 0; i < layers; i++) {
    const k = 1 - i / (layers + 0.5), y = h * 0.42 + i * (h * 0.58) / layers;
    const s = w * (round ? Math.sin(((i + 0.5) / layers) * Math.PI) * 0.9 + 0.3 : k);
    v.box(-s / 2, y, -s / 2, s / 2, y + (h * 0.58) / layers + 0.05, s / 2, shade(leaf, (r() - 0.5) * 0.12 + i * 0.05), { top: shade(leaf, 0.12 + i * 0.04) });
  }
}
/** a pine: a trunk and tiers of needles, each tier a stepped cone */
function pine(v: Vox, r: Rng, trunk: string, leaf: string, h: number, snow?: string) {
  v.box(-0.14, 0, -0.14, 0.14, h * 0.3, 0.14, trunk);
  const tiers = 4;
  for (let i = 0; i < tiers; i++) {
    const y = h * 0.18 + i * h * 0.2, s = (1 - i / tiers) * h * 0.5 + 0.3;
    v.box(-s / 2, y, -s / 2, s / 2, y + h * 0.16, s / 2, shade(leaf, -0.05 + i * 0.04), { top: snow ?? shade(leaf, 0.1) });
    v.box(-s / 3, y + h * 0.16, -s / 3, s / 3, y + h * 0.22, s / 3, shade(leaf, i * 0.04), { top: snow ?? shade(leaf, 0.12) });
  }
  v.box(-0.12, h * 0.98, -0.12, 0.12, h * 1.08, 0.12, snow ?? shade(leaf, 0.1));
}
/** a lumpy rock from a few stacked, jittered boxes */
function rock(v: Vox, r: Rng, c: string, s: number, flat = 1) {
  const n = 3 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const w = s * (0.5 + r() * 0.6), d = s * (0.5 + r() * 0.6), h = s * (0.4 + r() * 0.5) * flat;
    const x = (r() - 0.5) * s * 0.6, z = (r() - 0.5) * s * 0.6, y = i === 0 ? 0 : r() * s * 0.4 * flat;
    v.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, shade(c, (r() - 0.5) * 0.18), { top: shade(c, 0.12) });
  }
}
/** windows on a building face (+z): lit ones go in the glow */
function windows(v: Vox, g: Vox, r: Rng, x0: number, x1: number, y0: number, y1: number, z: number, glass: string, lit: string, step = 1.4, onFace: "pz" | "px" | "nx" = "pz", px = 0) {
  for (let y = y0 + 0.5; y + 0.9 < y1; y += step) for (let x = x0 + 0.4; x + 0.6 < x1; x += step * 0.8) {
    const on = r() < 0.55;
    const tgt = on ? g : v;
    if (onFace === "pz") tgt.box(x, y, z, x + 0.6, y + 0.9, z + 0.05, on ? lit : glass, { ao: 0 });
    else tgt.box(px, y, x, px + (onFace === "px" ? 0.05 : -0.05), y + 0.9, x + 0.6, on ? lit : glass, { ao: 0 });
  }
}

// ------------------------------------------------------------------ near the road
export function prop(kind: PropKind, w: World, seed: number): Art {
  const r = makeRng(seed * 977 + 13), v = new Vox(), g = new Vox();
  const G = w.ground, A = w.gang.a;
  switch (kind) {
    case "cactus": {
      const h = 2.4 + r() * 1.6, c = "#4E9A44";
      v.box(-0.28, 0, -0.28, 0.28, h, 0.28, c, { top: shade(c, 0.15) });
      for (const s of [-1, 1]) { const y = h * (0.35 + r() * 0.25), l = 0.5 + r() * 0.3, up = 0.6 + r() * 0.6; v.box(s * 0.28, y, -0.18, s * (0.28 + l), y + 0.34, 0.18, shade(c, -0.04)); v.box(s * (0.28 + l) - (s > 0 ? 0.34 : 0), y, -0.18, s * (0.28 + l) + (s < 0 ? 0.34 : 0), y + up, 0.18, c, { top: shade(c, 0.15) }); }
      for (let i = 0; i < 6; i++) v.cube((r() - 0.5) * 0.5, r() * h, 0.29, 0.05, 0.05, 0.04, "#E8E0B0");
      if (r() < 0.5) v.cube(0, h + 0.08, 0, 0.22, 0.16, 0.22, "#FF6FA8");
      break;
    }
    case "cactus2": { // a barrel cactus clump and a prickly pear
      for (let i = 0; i < 3; i++) { const x = (r() - 0.5) * 1.4, z = (r() - 0.5) * 1.4, s = 0.4 + r() * 0.4; v.box(x - s / 2, 0, z - s / 2, x + s / 2, s * 1.1, z + s / 2, "#5AA048", { top: "#7AC060" }); v.cube(x, s * 1.15, z, 0.12, 0.1, 0.12, "#F0D23A"); }
      for (let i = 0; i < 4; i++) v.rotated(0.6, 0.4 + i * 0.35, 0, r() * 2, 0, (r() - 0.5) * 0.8, () => v.box(0.4, 0.3 + i * 0.35, -0.08, 0.85, 0.75 + i * 0.35, 0.08, "#6AA850"));
      break;
    }
    case "rock": rock(v, r, mix(G[1], "#8A7A6A", 0.5), 1.2 + r() * 0.8); break;
    case "boulder": rock(v, r, mix(G[1], "#7A6A5A", 0.4), 2.6 + r() * 1.5, 0.8); break;
    case "lavarock": { rock(v, r, "#2A2226", 1.6 + r(), 0.8); for (let i = 0; i < 4; i++) g.cube((r() - 0.5) * 1.2, 0.3 + r() * 0.8, (r() - 0.5) * 1.2, 0.3, 0.12, 0.3, "#FF6A2A"); break; }
    case "pole": {
      const wood = "#6A4A32";
      v.box(-0.14, 0, -0.14, 0.14, 8.5, 0.14, wood);
      v.box(-1.6, 7.6, -0.1, 1.6, 7.85, 0.1, wood); v.box(-1.1, 6.9, -0.08, 1.1, 7.1, 0.08, wood);
      for (const x of [-1.4, -0.6, 0.6, 1.4]) v.box(x - 0.06, 7.85, -0.06, x + 0.06, 8.05, 0.06, "#E8E8F0");
      v.box(-0.36, 5.6, -0.3, 0.36, 6.3, 0.3, "#8A8E98");
      break;
    }
    case "sign": {
      v.box(-0.07, 0, -0.07, 0.07, 2.6, 0.07, "#B8BCC6");
      const sh = Math.floor(r() * 3);
      if (sh === 0) { v.box(-0.8, 2.1, 0, 0.8, 3.0, 0.08, "#2E7A3A"); v.box(-0.7, 2.3, 0.08, 0.7, 2.35, 0.1, "#F0F0F0"); v.box(-0.6, 2.55, 0.08, 0.3, 2.62, 0.1, "#F0F0F0"); v.box(-0.7, 2.75, 0.08, 0.5, 2.82, 0.1, "#F0F0F0"); }
      else if (sh === 1) { v.rotated(0, 2.5, 0, 0, 0, Math.PI / 4, () => v.box(-0.45, 2.05, 0, 0.45, 2.95, 0.08, "#F0C83A")); v.box(-0.12, 2.3, 0.09, 0.12, 2.7, 0.11, "#1A1A1A"); }
      else { v.box(-0.55, 2.05, 0, 0.55, 2.95, 0.08, "#F0F0F0"); v.box(-0.45, 2.15, 0.08, 0.45, 2.85, 0.1, "#E8402E"); v.box(-0.3, 2.4, 0.1, 0.3, 2.6, 0.12, "#F0F0F0"); }
      break;
    }
    case "fence": {
      const wood = w.id === "ghost" ? "#5A5A62" : "#8A6A4A";
      for (let i = 0; i < 5; i++) v.box(i * 1.2 - 2.5, 0, -0.08, i * 1.2 - 2.36, 1.3, 0.08, wood);
      v.box(-2.6, 0.5, -0.05, 2.5, 0.62, 0.05, shade(wood, 0.08)); v.box(-2.6, 1.0, -0.05, 2.5, 1.12, 0.05, shade(wood, 0.08));
      break;
    }
    case "deadtree": {
      const c = w.id === "ghost" ? "#3A3440" : "#6A5444";
      v.box(-0.22, 0, -0.22, 0.22, 3.4, 0.22, c);
      const br = (y: number, a: number, l: number) => v.rotated(0, y, 0, a, 0, 0.9, () => v.box(-0.08, y, -0.08, 0.08, y + l, 0.08, c));
      for (let i = 0; i < 5; i++) br(1.6 + r() * 1.6, r() * Math.PI * 2, 1 + r() * 1.2);
      break;
    }
    case "pine": pine(v, r, "#6A4A32", shade("#2E6A3A", (r() - 0.5) * 0.15), 5 + r() * 4); break;
    case "snowpine": pine(v, r, "#5A4434", "#2E5A44", 5 + r() * 4, "#F4FAFF"); break;
    case "birch": {
      v.box(-0.14, 0, -0.14, 0.14, 4.6, 0.14, "#F0EEE8"); for (let i = 0; i < 6; i++) v.box(-0.15, 0.4 + i * 0.7, -0.15, 0.15, 0.48 + i * 0.7, 0.15, "#2A2A2A");
      const leaf = w.id === "autumn" ? "#E8A83A" : "#7AC050"; for (let i = 0; i < 5; i++) v.cube((r() - 0.5) * 1.4, 3.4 + r() * 1.8, (r() - 0.5) * 1.4, 1.0 + r() * 0.5, 0.8, 1.0 + r() * 0.5, shade(leaf, (r() - 0.5) * 0.15), { top: shade(leaf, 0.15) });
      break;
    }
    case "palm": {
      const h = 5 + r() * 3, lean = (r() - 0.5) * 0.4; let x = 0;
      for (let i = 0; i < 8; i++) { const y = (i * h) / 8; x += lean * 0.3; v.box(x - 0.2, y, -0.2, x + 0.2, y + h / 8 + 0.02, 0.2, shade("#8A6A44", i % 2 ? 0.08 : -0.04)); }
      for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; v.rotated(x, h, 0, a, 0, 0, () => { v.box(x, h - 0.1, -0.3, x + 2.4, h + 0.05, 0.3, "#3E9A44", { top: "#5ABA54" }); v.box(x + 1.6, h - 0.5, -0.25, x + 2.6, h - 0.1, 0.25, "#3E9A44"); }); }
      v.cube(x, h - 0.3, 0.2, 0.3, 0.3, 0.3, "#6A4A2A"); v.cube(x + 0.25, h - 0.4, -0.1, 0.3, 0.3, 0.3, "#6A4A2A");
      break;
    }
    case "bush": { const c = shade(G[2] ?? "#5A9A48", -0.15); for (let i = 0; i < 4; i++) v.cube((r() - 0.5) * 1.2, 0.35 + r() * 0.3, (r() - 0.5) * 1.2, 0.8 + r() * 0.4, 0.7, 0.8 + r() * 0.4, shade(mix(c, "#3A7A3A", 0.5), (r() - 0.5) * 0.15), { top: shade(c, 0.15) }); break; }
    case "flowers": { for (let i = 0; i < 9; i++) { const x = (r() - 0.5) * 2, z = (r() - 0.5) * 2; v.box(x - 0.03, 0, z - 0.03, x + 0.03, 0.5, z + 0.03, "#4E8E48"); v.cube(x, 0.55, z, 0.2, 0.14, 0.2, ["#FF6FA8", "#FFD23F", "#FFFFFF", "#B98AFF"][i % 4]); } break; }
    case "sunflower": { for (let i = 0; i < 5; i++) { const x = (r() - 0.5) * 2, z = (r() - 0.5) * 2, h = 1.6 + r() * 0.8; v.box(x - 0.05, 0, z - 0.05, x + 0.05, h, z + 0.05, "#4E8E48"); v.box(x - 0.4, h - 0.3, z, x + 0.4, h + 0.4, z + 0.1, "#F0C83A"); v.box(x - 0.18, h - 0.12, z + 0.1, x + 0.18, h + 0.22, z + 0.14, "#6A3A1A"); } break; }
    case "lamp": {
      v.box(-0.08, 0, -0.08, 0.08, 6, 0.08, "#4A4E58"); v.box(-0.08, 5.9, -0.08, 1.4, 6.05, 0.08, "#4A4E58"); v.box(1.0, 5.7, -0.2, 1.6, 5.9, 0.2, "#3A3E48");
      g.box(1.05, 5.62, -0.16, 1.55, 5.7, 0.16, w.id === "neon" || w.id === "space" ? "#B8F4FF" : "#FFE8A8");
      break;
    }
    case "neonsign": {
      v.box(-0.08, 0, -0.08, 0.08, 3.4, 0.08, "#3A3A44"); v.box(-1.2, 3.2, -0.1, 1.2, 4.6, 0.1, "#1A1A24");
      const cols = ["#FF4AD8", "#4AF0FF", "#FFE45C", "#7CFF5A"], c = cols[seed % 4], c2 = cols[(seed + 1) % 4];
      g.box(-1.15, 3.25, 0.1, 1.15, 3.32, 0.14, c); g.box(-1.15, 4.48, 0.1, 1.15, 4.55, 0.14, c); g.box(-1.15, 3.25, 0.1, -1.08, 4.55, 0.14, c); g.box(1.08, 3.25, 0.1, 1.15, 4.55, 0.14, c);
      for (let i = 0; i < 4; i++) g.box(-0.85 + i * 0.45, 3.55, 0.1, -0.6 + i * 0.45, 4.25, 0.14, i % 2 ? c2 : c);
      break;
    }
    case "hydrant": v.box(-0.18, 0, -0.18, 0.18, 0.7, 0.18, "#E8402E"); v.box(-0.26, 0.4, -0.08, 0.26, 0.52, 0.08, "#E8402E"); v.box(-0.14, 0.7, -0.14, 0.14, 0.82, 0.14, "#F0C83A"); break;
    case "barrels": { for (let i = 0; i < 3; i++) { const x = (i - 1) * 0.65, c = i % 2 ? "#3A6AA8" : w.id === "toxic" ? "#C8C83A" : "#C8402E"; v.box(x - 0.3, 0, -0.3, x + 0.3, 0.95, 0.3, c, { top: shade(c, 0.15) }); v.box(x - 0.31, 0.3, -0.31, x + 0.31, 0.36, 0.31, shade(c, -0.2)); v.box(x - 0.31, 0.65, -0.31, x + 0.31, 0.71, 0.31, shade(c, -0.2)); if (w.id === "toxic") g.cube(x, 0.97, 0, 0.3, 0.04, 0.3, "#9AFF3A"); } v.box(-0.3, 0.95, -0.3, 0.3, 1.9, 0.3, "#3A6AA8"); break; }
    case "cones": { for (let i = 0; i < 3; i++) { const x = (i - 1) * 1.1; v.box(x - 0.3, 0, -0.3, x + 0.3, 0.08, 0.3, "#E8742E"); v.box(x - 0.18, 0.08, -0.18, x + 0.18, 0.4, 0.18, "#FF8A3D"); v.box(x - 0.14, 0.4, -0.14, x + 0.14, 0.5, 0.14, "#F0F0F0"); v.box(x - 0.1, 0.5, -0.1, x + 0.1, 0.75, 0.1, "#FF8A3D"); } break; }
    case "hay": { for (let i = 0; i < 2; i++) { const x = i * 1.8 - 0.9; v.box(x - 0.75, 0, -0.65, x + 0.75, 1.1, 0.65, "#E8C860", { top: "#F0D878" }); v.box(x - 0.76, 0.3, -0.66, x + 0.76, 0.36, 0.66, "#B89840"); v.box(x - 0.76, 0.74, -0.66, x + 0.76, 0.8, 0.66, "#B89840"); } v.box(-0.6, 1.1, -0.55, 0.7, 2.0, 0.55, "#E8C860", { top: "#F0D878" }); break; }
    case "scarecrow": {
      v.box(-0.08, 0, -0.08, 0.08, 2.6, 0.08, "#6A4A32"); v.box(-1.0, 1.8, -0.06, 1.0, 1.92, 0.06, "#6A4A32");
      v.box(-0.35, 1.3, -0.2, 0.35, 2.1, 0.2, "#4A6AA8"); v.box(-1.0, 1.75, -0.12, -0.35, 2.0, 0.12, "#4A6AA8"); v.box(0.35, 1.75, -0.12, 1.0, 2.0, 0.12, "#4A6AA8");
      v.box(-0.25, 2.1, -0.25, 0.25, 2.6, 0.25, "#E8D8A8"); v.box(-0.45, 2.55, -0.45, 0.45, 2.65, 0.45, "#C8A048"); v.box(-0.25, 2.65, -0.25, 0.25, 2.9, 0.25, "#C8A048");
      v.box(-0.15, 2.3, 0.25, -0.05, 2.4, 0.27, "#1A1A1A"); v.box(0.05, 2.3, 0.25, 0.15, 2.4, 0.27, "#1A1A1A");
      break;
    }
    case "mailbox": v.box(-0.05, 0, -0.05, 0.05, 1.0, 0.05, "#6A4A32"); v.box(-0.2, 1.0, -0.35, 0.2, 1.3, 0.35, ["#3A6AA8", "#E8402E", "#5A5A62"][seed % 3]); v.box(0.2, 1.1, -0.1, 0.24, 1.45, -0.04, "#E8402E"); break;
    case "reeds": { for (let i = 0; i < 12; i++) { const x = (r() - 0.5) * 2, z = (r() - 0.5) * 2, h = 1 + r() * 1.4; v.box(x - 0.03, 0, z - 0.03, x + 0.03, h, z + 0.03, "#7A9A4A"); if (r() < 0.5) v.box(x - 0.06, h - 0.4, z - 0.06, x + 0.06, h, z + 0.06, "#6A4A2E"); } break; }
    case "mangrove": {
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; v.rotated(0, 0.8, 0, a, 0, 0.4, () => v.box(-0.07, 0, -0.07, 0.07, 1.0, 0.07, "#5A4A3A")); }
      v.box(-0.2, 0.8, -0.2, 0.2, 3.4, 0.2, "#5A4A3A"); for (let i = 0; i < 4; i++) v.cube((r() - 0.5) * 2.4, 3.2 + r() * 0.8, (r() - 0.5) * 2.4, 1.6, 0.7, 1.6, shade("#3E6A3A", (r() - 0.5) * 0.15), { top: "#5A8A4A" });
      for (let i = 0; i < 4; i++) v.box((r() - 0.5) * 2, 1.8, (r() - 0.5) * 2, (r() - 0.5) * 2 + 0.05, 3.2, (r() - 0.5) * 2 + 0.05, "#6A8A4A");
      break;
    }
    case "fern": { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; v.rotated(0, 0.2, 0, a, -0.5, 0, () => v.box(-0.15, 0.2, 0, 0.15, 0.3, 1.4, "#3EA044", { top: "#5AC060" })); } break; }
    case "bamboo": { for (let i = 0; i < 5; i++) { const x = (r() - 0.5) * 1.2, z = (r() - 0.5) * 1.2, h = 4 + r() * 3; for (let y = 0; y < h; y += 0.8) { v.box(x - 0.08, y, z - 0.08, x + 0.08, y + 0.74, z + 0.08, "#8AC85A"); v.box(x - 0.09, y + 0.74, z - 0.09, x + 0.09, y + 0.8, z + 0.09, "#5A8A3A"); } v.box(x - 0.5, h - 0.4, z - 0.05, x + 0.5, h - 0.3, z + 0.05, "#6AB850"); } break; }
    case "lantern": { v.box(-0.4, 0, -0.4, 0.4, 0.2, 0.4, "#8A8A8A"); v.box(-0.15, 0.2, -0.15, 0.15, 0.9, 0.15, "#9A9A9A"); v.box(-0.4, 0.9, -0.4, 0.4, 1.0, 0.4, "#9A9A9A"); v.box(-0.3, 1.0, -0.3, 0.3, 1.5, 0.3, "#8A8A8A"); g.box(-0.2, 1.1, 0.29, 0.2, 1.4, 0.32, "#FFC870"); v.box(-0.5, 1.5, -0.5, 0.5, 1.62, 0.5, "#7A7A7A"); v.box(-0.15, 1.62, -0.15, 0.15, 1.8, 0.15, "#7A7A7A"); break; }
    case "blossomtree": { tree(v, r, "#5A3A2E", "#F8B8D0", 5 + r() * 1.5, 3.4, 3, true); for (let i = 0; i < 6; i++) v.cube((r() - 0.5) * 3, 3 + r() * 2.5, (r() - 0.5) * 3, 0.5, 0.4, 0.5, "#FFD8E8"); break; }
    case "orangetree": { const leaf = ["#E8782E", "#F0A83A", "#C84A2A"][seed % 3]; tree(v, r, "#5A3A2E", leaf, 5 + r() * 2, 3.2, 3, true); break; }
    case "crystal": { const c = w.id === "glacier" ? "#7CF5FF" : w.id === "space" ? "#C88AFF" : "#FF6FD8"; for (let i = 0; i < 4; i++) { const x = (r() - 0.5) * 1.2, z = (r() - 0.5) * 1.2, h = 0.8 + r() * 1.8; g.rotated(x, 0, z, r() * 3, (r() - 0.5) * 0.5, (r() - 0.5) * 0.5, () => g.box(x - 0.18, 0, z - 0.18, x + 0.18, h, z + 0.18, c)); } v.box(-0.8, 0, -0.8, 0.8, 0.2, 0.8, shade(G[1], -0.2)); break; }
    case "skullpole": { v.box(-0.08, 0, -0.08, 0.08, 2.8, 0.08, "#6A5444"); v.box(-0.3, 2.8, -0.26, 0.3, 3.3, 0.3, "#E8E4D4"); v.box(-0.2, 2.95, 0.3, -0.06, 3.1, 0.32, "#1A1A1A"); v.box(0.06, 2.95, 0.3, 0.2, 3.1, 0.32, "#1A1A1A"); v.box(-0.22, 2.8, 0.2, 0.22, 2.88, 0.32, "#E8E4D4"); v.rotated(0, 2.3, 0, 0, 0, 0.3, () => v.box(-0.5, 2.3, -0.04, 0.5, 2.38, 0.04, "#E8E4D4")); break; }
    case "tombstone": { for (let i = 0; i < 3; i++) { const x = (i - 1) * 1.3 + (r() - 0.5) * 0.3, h = 0.9 + r() * 0.5; v.rotated(x, 0, 0, 0, 0, (r() - 0.5) * 0.25, () => { v.box(x - 0.35, 0, -0.12, x + 0.35, h, 0.12, "#8A8A94"); v.box(x - 0.25, h, -0.12, x + 0.25, h + 0.15, 0.12, "#8A8A94"); v.box(x - 0.05, h * 0.45, 0.12, x + 0.05, h * 0.85, 0.14, "#5A5A64"); v.box(x - 0.18, h * 0.68, 0.12, x + 0.18, h * 0.74, 0.14, "#5A5A64"); }); } break; }
    case "crates": { for (let i = 0; i < 4; i++) { const x = (i % 2) * 1.05 - 0.5, y = Math.floor(i / 2) * 1.0, z = (r() - 0.5) * 0.3; v.box(x - 0.5, y, z - 0.5, x + 0.5, y + 1, z + 0.5, "#A8803A", { top: "#C8A050" }); v.box(x - 0.51, y + 0.42, z - 0.51, x + 0.51, y + 0.58, z + 0.51, "#7A5A2A"); } break; }
    case "tires": { for (let i = 0; i < 4; i++) { const y = i * 0.32; v.box(-0.55, y, -0.55, 0.55, y + 0.3, 0.55, "#26262A", { top: "#3A3A40" }); v.box(-0.25, y + 0.3, -0.25, 0.25, y + 0.31, 0.25, "#1A1A1E"); } break; }
    case "acacia": { v.box(-0.18, 0, -0.18, 0.18, 2.8, 0.18, "#6A4A32"); for (const s of [-1, 1]) v.rotated(0, 2.2, 0, 0, 0, s * 0.6, () => v.box(-0.1, 2.2, -0.1, 0.1, 3.8, 0.1, "#6A4A32")); v.box(-2.6, 3.6, -1.8, 2.6, 4.1, 1.8, "#7A9A3A", { top: "#9ABA4A" }); v.box(-1.6, 4.1, -1.2, 1.8, 4.4, 1.3, "#8AAA44"); break; }
    case "termite": { v.box(-0.6, 0, -0.6, 0.6, 1.2, 0.6, "#B87A4A"); v.box(-0.4, 1.2, -0.4, 0.4, 2.4, 0.4, "#C88A54"); v.box(-0.25, 2.4, -0.2, 0.2, 3.2, 0.25, "#B87A4A"); v.box(0.3, 0.5, -0.2, 0.75, 1.6, 0.2, "#A86A3A"); break; }
    case "dish": { v.box(-0.4, 0, -0.4, 0.4, 0.4, 0.4, "#9A9EA8"); v.box(-0.1, 0.4, -0.1, 0.1, 2.0, 0.1, "#B8BCC6"); v.rotated(0, 2.2, 0, 0, -0.6, 0, () => { v.box(-1.2, 1.8, -0.08, 1.2, 2.9, 0.08, "#E8ECF5"); v.box(-0.8, 1.6, 0.08, 0.8, 3.1, 0.16, "#E8ECF5"); v.box(-0.05, 2.3, 0.16, 0.05, 2.4, 0.9, "#9A9EA8"); }); g.cube(0, 2.9, 0, 0.12, 0.12, 0.12, "#FF3A2A"); break; }
    case "icespike": { for (let i = 0; i < 5; i++) { const x = (r() - 0.5) * 1.6, z = (r() - 0.5) * 1.6, h = 1 + r() * 2.8; v.rotated(x, 0, z, r() * 3, (r() - 0.5) * 0.4, (r() - 0.5) * 0.4, () => { v.box(x - 0.25, 0, z - 0.25, x + 0.25, h * 0.6, z + 0.25, "#A8E0F4", { ao: 0.05 }); v.box(x - 0.14, h * 0.6, z - 0.14, x + 0.14, h, z + 0.14, "#D8F4FF", { ao: 0 }); }); } break; }
    case "snowman": { v.box(-0.6, 0, -0.6, 0.6, 1.1, 0.6, "#F4FAFF"); v.box(-0.42, 1.1, -0.42, 0.42, 1.9, 0.42, "#F4FAFF"); v.box(-0.3, 1.9, -0.3, 0.3, 2.45, 0.3, "#F4FAFF"); v.box(-0.04, 2.1, 0.3, 0.04, 2.18, 0.6, "#FF8A3A"); v.box(-0.32, 2.4, -0.32, 0.32, 2.5, 0.32, "#2A2A30"); v.box(-0.22, 2.5, -0.22, 0.22, 2.85, 0.22, "#2A2A30"); v.box(-0.44, 1.85, -0.44, 0.44, 1.95, 0.44, "#E8402E"); v.box(-0.15, 2.2, 0.3, -0.08, 2.27, 0.32, "#1A1A1A"); v.box(0.08, 2.2, 0.3, 0.15, 2.27, 0.32, "#1A1A1A"); break; }
    case "wreck": { // a burnt-out car on its side, rusted
      v.rotated(0, 0, 0, r() * 3, 0, 1.4, () => { v.box(-0.9, 0, -2, 0.9, 1.0, 2, "#6A4A3A", { top: "#7A5A44" }); v.box(-0.8, 1.0, -0.8, 0.8, 1.5, 0.6, "#5A3A2A"); });
      for (let i = 0; i < 3; i++) v.cube((r() - 0.5) * 3, 0.15, (r() - 0.5) * 4, 0.5, 0.3, 0.5, "#3A2A22");
      break;
    }
    case "billboard": {
      for (const x of [-2, 2]) v.box(x - 0.15, 0, -0.15, x + 0.15, 5, 0.15, "#5A5E68");
      v.box(-3.6, 4.6, -0.12, 3.6, 7.6, 0.12, "#2A2A30");
      const ads = [["#FFD23F", "#E8402E"], ["#3AE0F0", "#2A2A60"], ["#7CC850", "#FFFFFF"], ["#FF6FB8", "#2A1A3A"]][seed % 4];
      v.box(-3.4, 4.8, 0.12, 3.4, 7.4, 0.16, ads[0]); v.box(-2.8, 5.3, 0.16, 0.8, 6.2, 0.2, ads[1]); v.box(-2.8, 6.4, 0.16, 2.4, 6.9, 0.2, ads[1]); v.cube(2.0, 5.7, 0.18, 1.2, 1.2, 0.06, A);
      for (let i = 0; i < 3; i++) g.cube(-2.4 + i * 2.4, 7.75, 0.3, 0.3, 0.15, 0.3, "#FFF4C0");
      break;
    }
    case "totem": { const cols = ["#C83A2A", "#3A8AC8", "#F0C83A", "#3A9A4A"]; for (let i = 0; i < 4; i++) { const c = cols[(i + seed) % 4]; v.box(-0.4, i * 0.9, -0.4, 0.4, i * 0.9 + 0.9, 0.4, c); v.box(-0.25, i * 0.9 + 0.45, 0.4, -0.08, i * 0.9 + 0.62, 0.42, "#1A1A1A"); v.box(0.08, i * 0.9 + 0.45, 0.4, 0.25, i * 0.9 + 0.62, 0.42, "#1A1A1A"); } v.box(-1.0, 3.2, -0.15, 1.0, 3.45, 0.15, "#C83A2A"); break; }
    case "mushroom": { const c = w.id === "toxic" ? "#9AC83A" : "#E8402E"; v.box(-0.25, 0, -0.25, 0.25, 1.6, 0.25, "#F0E6D0"); v.box(-1.1, 1.6, -1.1, 1.1, 2.1, 1.1, c, { top: shade(c, 0.1) }); v.box(-0.8, 2.1, -0.8, 0.8, 2.35, 0.8, c); for (let i = 0; i < 6; i++) (w.id === "toxic" ? g : v).cube((r() - 0.5) * 1.6, 2.36, (r() - 0.5) * 1.6, 0.3, 0.06, 0.3, w.id === "toxic" ? "#CCFF5A" : "#FFF6E8"); break; }
    case "antenna": { v.box(-0.3, 0, -0.3, 0.3, 0.3, 0.3, "#5A5E68"); v.box(-0.06, 0.3, -0.06, 0.06, 7, 0.06, "#B8BCC6"); for (let i = 1; i < 5; i++) v.box(-0.6 + i * 0.05, i * 1.4, -0.03, 0.6 - i * 0.05, i * 1.4 + 0.08, 0.03, "#B8BCC6"); g.cube(0, 7.05, 0, 0.16, 0.16, 0.16, "#FF3A2A"); break; }
    case "pylon": { for (const s of [-1, 1]) v.rotated(s * 1.2, 0, 0, 0, 0, -s * 0.12, () => v.box(s * 1.2 - 0.1, 0, -0.1, s * 1.2 + 0.1, 12, 0.1, "#8A8E98")); for (const y of [8, 10.5]) v.box(-2.4, y, -0.08, 2.4, y + 0.2, 0.08, "#8A8E98"); for (const x of [-2.2, 0, 2.2]) v.box(x - 0.05, 9.6, -0.05, x + 0.05, 10.5, 0.05, "#E8E8F0"); for (let y = 1; y < 8; y += 1.6) v.box(-1.1, y, -0.04, 1.1, y + 0.1, 0.04, "#7A7E88"); break; }
    case "junk": { for (let i = 0; i < 7; i++) v.rotated(0, 0, 0, r() * 3, (r() - 0.5) * 0.6, (r() - 0.5) * 0.6, () => v.cube((r() - 0.5) * 2.4, 0.3 + r() * 1.2, (r() - 0.5) * 2.4, 0.6 + r() * 1.0, 0.4 + r() * 0.6, 0.6 + r() * 1.2, ["#8A5A3A", "#5A6A7A", "#7A7A72", "#A8402E", "#4A5A3A"][i % 5])); v.cube(0, 0.2, 0, 0.9, 0.4, 0.9, "#26262A"); break; }
    case "statue": { v.box(-0.7, 0, -0.7, 0.7, 0.6, 0.7, "#9A9488"); v.box(-0.4, 0.6, -0.3, 0.4, 2.0, 0.3, "#A8A296"); v.box(-0.35, 2.0, -0.3, 0.35, 2.6, 0.3, "#A8A296"); v.box(-0.7, 1.4, -0.15, -0.4, 2.2, 0.15, "#A8A296"); v.box(0.4, 1.4, -0.15, 0.7, 2.2, 0.15, "#A8A296"); for (let i = 0; i < 3; i++) v.cube((r() - 0.5) * 1.2, 0.6 + r() * 1.8, 0.3, 0.3, 0.3, 0.06, "#6A8A4A"); break; }
  }
  return art(v, g);
}

// ------------------------------------------------------------------ a little way off
export function land(kind: LandKind, w: World, seed: number): Art {
  const r = makeRng(seed * 7919 + 3), v = new Vox(), g = new Vox();
  const G = w.ground, F = w.farColor, n2 = noise2(seed);
  const lit = w.id === "neon" || w.id === "space" ? "#FFE89A" : "#FFE8B0";
  switch (kind) {
    case "mesa": case "butte": {
      const big = kind === "mesa", W = big ? 22 + Math.floor(r() * 10) : 9 + Math.floor(r() * 5), D = big ? 14 + Math.floor(r() * 8) : 9 + Math.floor(r() * 4), H = big ? 9 + r() * 5 : 12 + r() * 8;
      const rockC = [shade(F[0], 0.1), F[0], shade(F[1], -0.15), mix(F[0], "#E8C8A0", 0.35)];
      const geo = columns(W, D, 1.6, (i, j) => { const ex = Math.min(i, W - 1 - i, j, D - 1 - j); const e = fbm(n2, i * 0.18, j * 0.18); return ex < 1 ? H * 0.2 * e : ex < 2 ? H * (0.55 + e * 0.2) : H * (0.85 + e * 0.15); }, (i, j, y, top) => top ? mix(rockC[3], "#D89A6A", 0.2) : rockC[Math.floor(y / 2) % 3], 1);
      return { lit: geo, glow: null };
    }
    case "hill": case "dune": {
      const W = 26 + Math.floor(r() * 10), D = 20 + Math.floor(r() * 8), H = kind === "dune" ? 7 + r() * 4 : 6 + r() * 4;
      const c = kind === "dune" ? [shade(G[0], 0.05), G[2] ?? G[0], shade(G[0], -0.06)] : [G[0], G[2] ?? G[1], shade(G[1], -0.1)];
      const hgt = (i: number, j: number) => { const dx = (i - W / 2) / (W / 2), dz = (j - D / 2) / (D / 2), d = 1 - (dx * dx + dz * dz); return Math.max(0, d) * H * (0.7 + fbm(n2, i * 0.15, j * 0.15) * 0.6) + (kind === "dune" ? Math.sin(i * 0.5) * 0.5 : 0); };
      const list = [columns(W, D, 1.4, hgt, (i, j, y, top) => top ? c[(i + j) % 3] : shade(c[2], -0.08), 1)];
      // a few trees on the green hills
      if (kind === "hill") for (let k = 0; k < 6; k++) {
        const i = Math.floor(W * (0.25 + r() * 0.5)), j = Math.floor(D * (0.25 + r() * 0.5)), h = Math.round(hgt(i, j));
        if (h < 1) continue;
        const tv = new Vox(); tree(tv, r, "#5A3A2E", w.id === "autumn" ? "#E8782E" : "#3E7A3A", 3.5, 2.6, 2, true);
        const tg = tv.geometry(); tg.translate((i - W / 2 + 0.5) * 1.4, h * 1.4, (j - D / 2 + 0.5) * 1.4); list.push(tg);
      }
      return { lit: merge(list), glow: null };
    }
    case "forest": {
      const leaf = w.id === "autumn" ? ["#E8782E", "#F0A83A", "#C84A2A"] : w.id === "frost" || w.id === "glacier" ? ["#2E5A44"] : w.id === "jungle" || w.id === "bayou" ? ["#2E7A3A", "#3E8A3A", "#2A6A44"] : w.id === "blossom" ? ["#F8B8D0", "#3E7A3A"] : ["#2E6A3A", "#3A7A3E"];
      const list: THREE.BufferGeometry[] = [];
      const pines = w.id === "pines" || w.id === "frost" || w.id === "glacier";
      for (let k = 0; k < 14; k++) {
        const x = (r() - 0.5) * 26, z = (r() - 0.5) * 18, s = 0.8 + r() * 0.6;
        const tv = new Vox();
        if (pines) pine(tv, r, "#5A4434", leaf[k % leaf.length], 7 * s, w.id === "pines" ? undefined : "#F4FAFF");
        else tree(tv, r, "#5A3A2E", leaf[k % leaf.length], 6 * s, 4 * s, 3, true);
        const tg = tv.geometry(); tg.translate(x, 0, z); list.push(tg);
      }
      list.push(columns(18, 14, 1.6, (i, j) => { const dx = (i - 9) / 9, dz = (j - 7) / 7; return 1 - dx * dx - dz * dz > 0 ? 1 : 0; }, () => shade(G[1], -0.1)));
      return { lit: merge(list), glow: null };
    }
    case "peak": {
      const W = 24, D = 20, H = 16 + r() * 10, snow = w.id === "pines" || w.id === "autumn" ? 0.75 : 0.45;
      const rockC = w.id === "volcano" ? "#3A3036" : "#6A7480";
      const geo = columns(W, D, 1.8, (i, j) => { const dx = (i - W / 2) / (W / 2), dz = (j - D / 2) / (D / 2), d = 1 - Math.sqrt(dx * dx + dz * dz); return Math.max(0, d) * H * (0.75 + fbm(n2, i * 0.2, j * 0.2) * 0.5); }, (i, j, y) => (y > H * snow ? "#F4FAFF" : y > H * snow - 2 ? mix(rockC, "#F4FAFF", 0.5) : shade(rockC, ((i + j) % 3) * 0.04)), 1);
      return { lit: geo, glow: null };
    }
    case "cliff": {
      const W = 18, D = 10, H = 14 + r() * 8, c = w.id === "coast" ? ["#B8A080", "#A08868", "#C8B898"] : w.id === "glacier" || w.id === "frost" ? ["#A8D0E8", "#C8E4F4", "#8AB8D8"] : [shade(F[0], 0.1), F[0], shade(F[0], -0.1)];
      const geo = columns(W, D, 1.6, (i, j) => H * (0.6 + fbm(n2, i * 0.2, j * 0.3) * 0.5) * Math.min(1, (D - j) / 3), (i, j, y, top) => (top ? (w.id === "coast" ? "#7AB84E" : c[2]) : c[Math.floor(y) % 3]), 2);
      return { lit: geo, glow: null };
    }
    case "pyramid": {
      const N = 14 + Math.floor(r() * 6), c = "#E8C078";
      for (let i = 0; i < N; i++) { const s = (N - i) * 1.4; v.box(-s, i * 1.2, -s, s, i * 1.2 + 1.2, s, shade(c, (i % 2) * -0.06), { top: shade(c, 0.08) }); }
      v.box(-1.6, 0, N * 1.4 - 0.1, 1.6, 3.2, N * 1.4 + 0.3, "#3A2A1A"); v.box(-0.8, N * 1.2, -0.8, 0.8, N * 1.2 + 1.0, 0.8, "#F0D23A");
      break;
    }
    case "block": case "tower": {
      const tall = kind === "tower", Wd = 8 + r() * 6, Dd = 8 + r() * 6, H = tall ? 30 + r() * 40 : 10 + r() * 14;
      const neon = w.id === "neon" || w.id === "space";
      const base = neon ? ["#2A2A40", "#34344E", "#1E1E30"][seed % 3] : ["#8A8A92", "#A89A88", "#6A7A8A", "#B8A890"][seed % 4];
      v.box(-Wd / 2, 0, -Dd / 2, Wd / 2, H, Dd / 2, base, { top: shade(base, 0.12) });
      if (tall) { v.box(-Wd / 2 + 1, H, -Dd / 2 + 1, Wd / 2 - 1, H + 4, Dd / 2 - 1, shade(base, 0.05)); v.box(-0.2, H + 4, -0.2, 0.2, H + 10, 0.2, "#9A9EA8"); g.cube(0, H + 10.2, 0, 0.4, 0.4, 0.4, "#FF3A2A"); }
      windows(v, g, r, -Wd / 2, Wd / 2, 1, H, Dd / 2, neon ? "#2A3A5A" : "#4A6A8A", lit, 1.6);
      windows(v, g, r, -Dd / 2, Dd / 2, 1, H, 0, neon ? "#2A3A5A" : "#4A6A8A", lit, 1.6, "px", Wd / 2);
      windows(v, g, r, -Dd / 2, Dd / 2, 1, H, 0, neon ? "#2A3A5A" : "#4A6A8A", lit, 1.6, "nx", -Wd / 2);
      if (neon) { const c = ["#FF4AD8", "#4AF0FF", "#FFE45C"][seed % 3]; g.box(-Wd / 2 - 0.05, H * 0.6, Dd / 2, Wd / 2 + 0.05, H * 0.6 + 0.3, Dd / 2 + 0.1, c); g.box(-Wd / 2, H - 0.3, -Dd / 2 - 0.05, Wd / 2, H, Dd / 2 + 0.05, c); }
      for (let i = 0; i < 3; i++) v.cube((r() - 0.5) * (Wd - 3), H + 0.6, (r() - 0.5) * (Dd - 3), 1.6, 1.2, 1.6, "#5A5E68");
      break;
    }
    case "factory": {
      const c = ["#8A5A44", "#7A7A80", "#9A6A4A"][seed % 3];
      v.box(-12, 0, -7, 12, 9, 7, c, { top: shade(c, 0.1) });
      for (let i = 0; i < 5; i++) v.rotated(-10 + i * 5, 9, 0, 0, 0, 0, () => { v.box(-12 + i * 5, 9, -7, -8 + i * 5, 12, 7, shade(c, 0.05)); v.box(-8.2 + i * 5, 9, -7, -7.6 + i * 5, 12, 7, "#6AA8C8"); });
      for (let i = 0; i < 3; i++) { const x = -8 + i * 7; v.box(x - 1, 9, -1, x + 1, 26 + r() * 6, 1, "#9A6A4A"); v.box(x - 1.1, 22, -1.1, x + 1.1, 23, 1.1, "#E8E8E8"); }
      windows(v, g, r, -11, 11, 1, 8, 7, "#3A4A5A", "#FFD27A", 2.2);
      break;
    }
    case "silo": { for (let i = 0; i < 2; i++) { const x = i * 4.5 - 2.2, h = 12 + r() * 4; v.box(x - 2, 0, -2, x + 2, h, 2, "#B8BCC6", { top: "#D8DCE4" }); for (let y = 2; y < h; y += 2.5) v.box(x - 2.05, y, -2.05, x + 2.05, y + 0.2, 2.05, "#8A8E98"); v.box(x - 1.4, h, -1.4, x + 1.4, h + 1.2, 1.4, "#C8CCD4"); v.box(x - 0.6, h + 1.2, -0.6, x + 0.6, h + 1.8, 0.6, "#C8CCD4"); } break; }
    case "barn": {
      const red = "#B8402E";
      v.box(-6, 0, -5, 6, 6, 5, red, { top: shade(red, 0.1) });
      for (let i = 0; i < 6; i++) { const s = 6.4 - i * 1.05; v.box(-s, 6 + i * 0.9, -5.3, s, 6.9 + i * 0.9, 5.3, "#5A3A2E", { top: "#6A4A3A" }); }
      v.box(-2, 0, 5, 2, 4.4, 5.1, "#F0E8E0"); v.box(-1.8, 0, 5.1, 1.8, 4.2, 5.2, red); v.box(-1.8, 2.05, 5.2, 1.8, 2.25, 5.25, "#F0E8E0");
      v.rotated(0, 2.1, 5.25, 0, 0, 0.82, () => v.box(-2.6, 2.0, 5.25, 2.6, 2.2, 5.3, "#F0E8E0")); v.rotated(0, 2.1, 5.25, 0, 0, -0.82, () => v.box(-2.6, 2.0, 5.25, 2.6, 2.2, 5.3, "#F0E8E0"));
      v.box(-1, 7, 5.3, 1, 8.4, 5.4, "#F0E8E0"); g.box(-0.8, 7.2, 5.4, 0.8, 8.2, 5.45, "#FFE8A8");
      break;
    }
    case "turbine": { v.box(-0.4, 0, -0.4, 0.4, 24, 0.4, "#F0F2F6"); v.box(-0.8, 23.5, -1.4, 0.8, 25, 1.2, "#F0F2F6"); for (let i = 0; i < 3; i++) v.rotated(0, 24.3, 1.3, 0, 0, (i / 3) * Math.PI * 2 + seed, () => v.box(-0.35, 24.3, 1.25, 0.35, 34, 1.4, "#F8F8FA")); g.cube(0, 25.2, 0, 0.3, 0.3, 0.3, "#FF3A2A"); break; }
    case "volcano": {
      const W = 30, D = 26, H = 22 + r() * 8;
      const geo = columns(W, D, 1.8, (i, j) => { const dx = (i - W / 2) / (W / 2), dz = (j - D / 2) / (D / 2), d = Math.sqrt(dx * dx + dz * dz); if (d < 0.16) return H * 0.82; return Math.max(0, 1 - d) * H * (0.85 + fbm(n2, i * 0.2, j * 0.2) * 0.3) + (d < 0.25 ? H * 0.2 : 0); }, (i, j, y) => (y > H * 0.75 ? "#4A3036" : (i + j + y) % 7 === 0 ? "#2A2226" : "#3A2E32"), 1);
      for (let k = 0; k < 6; k++) g.box(-1.2 + (r() - 0.5) * 2, H * (0.3 + r() * 0.4), (r() - 0.5) * 8, 1.2 + (r() - 0.5) * 2, H * 0.82, (r() - 0.5) * 8 + 1.2, "#FF6A2A");
      g.box(-2.2, H * 0.8, -2.2, 2.2, H * 0.84, 2.2, "#FFB03A");
      return { lit: geo, glow: g.empty ? null : g.geometry() };
    }
    case "temple": {
      const c = w.id === "jungle" ? "#8A8A72" : "#C8C0B0";
      for (let i = 0; i < 6; i++) { const s = 9 - i * 1.3; v.box(-s, i * 2.2, -s, s, i * 2.2 + 2.2, s, shade(c, (i % 2) * -0.06), { top: w.id === "jungle" ? "#6A9A4A" : shade(c, 0.1) }); }
      v.box(-1.2, 0, 8.9, 1.2, 13, 9.4, shade(c, -0.15)); for (let i = 0; i < 13; i++) v.box(-1.4, i, 9 + i * 0.05, 1.4, i + 0.2, 9.5 + i * 0.05, shade(c, 0.08));
      v.box(-2, 13.2, -2, 2, 16, 2, shade(c, -0.05)); v.box(-0.8, 13.2, 2, 0.8, 15, 2.05, "#1A1A1E"); g.cube(0, 14, 2.1, 0.5, 0.5, 0.05, "#7CF5FF");
      for (let k = 0; k < 8; k++) v.box((r() - 0.5) * 16, r() * 10, 8.6 + r() * 0.5, (r() - 0.5) * 16 + 0.2, r() * 10 + 2, 8.8 + r() * 0.5, "#4E8E3A");
      break;
    }
    case "pagoda": {
      const red = "#C83A2E", roof = "#3A3A48";
      for (let i = 0; i < 4; i++) { const s = 4.5 - i * 0.8, y = i * 3.4; v.box(-s, y, -s, s, y + 2.4, s, red, { top: red }); v.box(-s - 1.4, y + 2.4, -s - 1.4, s + 1.4, y + 2.8, s + 1.4, roof); v.box(-s - 1.8, y + 2.6, -s - 1.8, -s - 1.2, y + 3.1, -s - 1.2, roof); v.box(s + 1.2, y + 2.6, s + 1.2, s + 1.8, y + 3.1, s + 1.8, roof); v.box(-s - 1.8, y + 2.6, s + 1.2, -s - 1.2, y + 3.1, s + 1.8, roof); v.box(s + 1.2, y + 2.6, -s - 1.8, s + 1.8, y + 3.1, -s - 1.2, roof); g.box(-s * 0.6, y + 0.6, s, s * 0.6, y + 1.8, s + 0.05, "#FFC870"); }
      v.box(-0.2, 13.6, -0.2, 0.2, 17, 0.2, "#F0C83A");
      break;
    }
    case "castle": {
      const c = "#8A8A94";
      v.box(-12, 0, -6, 12, 10, 6, c, { top: shade(c, 0.1) }); for (let i = -11; i < 12; i += 2) v.box(i, 10, 5, i + 1, 11.2, 6, c);
      for (const x of [-12, 12]) { v.box(x - 3, 0, -3, x + 3, 17, 3, shade(c, 0.05)); for (let i = 0; i < 4; i++) v.box(x - 3 + i * 1.6, 17, 2, x - 2 + i * 1.6, 18.2, 3, c); v.box(x - 2.6, 17, -2.6, x + 2.6, 17.3, 2.6, shade(c, -0.1)); v.box(x - 0.1, 17.3, -0.1, x + 0.1, 21, 0.1, "#5A3A2E"); v.box(x + 0.1, 19.6, -0.05, x + 1.8, 20.8, 0.05, w.gang.a); }
      v.box(-2.4, 0, 6, 2.4, 6, 6.2, "#3A2A22"); g.box(-9, 6, 6.05, -8, 7.5, 6.1, "#FFC870"); g.box(8, 6, 6.05, 9, 7.5, 6.1, "#FFC870");
      break;
    }
    case "iceberg": {
      const W = 16, D = 12, H = 10 + r() * 6;
      const geo = columns(W, D, 1.6, (i, j) => { const dx = (i - W / 2) / (W / 2), dz = (j - D / 2) / (D / 2); return Math.max(0, 1 - Math.abs(dx) * 0.8 - dz * dz) * H * (0.6 + fbm(n2, i * 0.3, j * 0.3) * 0.7); }, (i, j, y, top) => (top ? "#F4FCFF" : ["#A8E0F4", "#8AD0EC", "#C8ECF8"][Math.floor(y) % 3]), 1);
      return { lit: geo, glow: null };
    }
    case "rocket": {
      v.box(-4, 0, -4, 4, 1, 4, "#5A5E68"); for (const s of [-1, 1]) v.box(s * 3 - 0.4, 1, -0.4, s * 3 + 0.4, 26, 0.4, "#E8402E"); for (let y = 4; y < 26; y += 4) v.box(-3.4, y, -0.3, 3.4, y + 0.3, 0.3, "#E8402E");
      v.box(-1.5, 1, -1.5, 1.5, 22, 1.5, "#F0F2F6", { top: "#FFFFFF" }); v.box(-1.1, 22, -1.1, 1.1, 25, 1.1, "#F0F2F6"); v.box(-0.6, 25, -0.6, 0.6, 27, 0.6, "#E8402E");
      v.box(-1.55, 8, -1.55, 1.55, 9, 1.55, "#2A2A30"); v.box(-1.55, 15, -1.55, 1.55, 16, 1.55, "#2A2A30");
      for (const s of [-1, 1]) { v.box(s * 1.5, 1, -0.2, s * 3, 5, 0.2, "#E8402E"); }
      v.cube(0, 18, 1.52, 1.4, 1.4, 0.05, w.gang.a); g.cube(0, 27.3, 0, 0.3, 0.3, 0.3, "#FF3A2A");
      break;
    }
    case "lighthouse": {
      v.box(-4, 0, -4, 4, 2, 4, "#8A8A8A"); for (let i = 0; i < 8; i++) { const s = 2.4 - i * 0.12; v.box(-s, 2 + i * 2.2, -s, s, 4.2 + i * 2.2, s, i % 2 ? "#E8402E" : "#F4F4F4"); }
      v.box(-1.8, 19.6, -1.8, 1.8, 20, 1.8, "#3A3A44"); g.box(-1.2, 20, -1.2, 1.2, 21.8, 1.2, "#FFF4B0"); v.box(-1.6, 21.8, -1.6, 1.6, 22.4, 1.6, "#3A3A44"); v.box(-0.4, 22.4, -0.4, 0.4, 23.2, 0.4, "#3A3A44");
      break;
    }
    case "ship": {
      v.box(-4, 0, -16, 4, 4, 14, "#2A3A5A"); v.box(-4.05, 3, -16, 4.05, 4, 14, "#E8402E"); v.rotated(0, 0, 14, 0, -0.4, 0, () => v.box(-4, 0, 14, 4, 4, 18, "#2A3A5A"));
      for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) v.box(-3.6 + j * 3.7, 4, -12 + i * 4.6, -0.1 + j * 3.7, 6.4, -8 + i * 4.6, ["#E8742E", "#3A8AC8", "#4E8E48", "#F0C83A"][(i + j) % 4]);
      v.box(-3, 4, -16, 3, 12, -12, "#F0F0F0"); windows(v, g, r, -2.8, 2.8, 5, 11, -12, "#3A5A7A", "#FFE8A8", 1.6); v.box(-0.8, 12, -15, 0.8, 16, -13.4, "#E8402E");
      break;
    }
    case "ruin": {
      const c = w.id === "toxic" ? "#6A6A5A" : w.id === "ghost" ? "#5A5A64" : "#A89A88";
      for (let k = 0; k < 4; k++) { const x = (r() - 0.5) * 20, z = (r() - 0.5) * 10, wd = 4 + r() * 6, h = 4 + r() * 10; v.box(x - wd / 2, 0, z - 0.5, x + wd / 2, h, z + 0.5, shade(c, (r() - 0.5) * 0.1)); for (let i = 0; i < 4; i++) v.box(x - wd / 2 + r() * wd, h, z - 0.5, x - wd / 2 + r() * wd + 1, h + r() * 2, z + 0.5, c); windows(v, g, r, x - wd / 2, x + wd / 2, 1, h - 1, z + 0.5, "#1A1A1E", w.id === "ghost" ? "#7CF5FF" : "#1A1A1E", 2.2); }
      for (let i = 0; i < 10; i++) v.cube((r() - 0.5) * 22, 0.4, (r() - 0.5) * 12, 1 + r(), 0.8, 1 + r(), shade(c, -0.1));
      break;
    }
    case "cabin": {
      const wood = "#8A5A3A";
      for (let y = 0; y < 3.2; y += 0.4) v.box(-4, y, -3, 4, y + 0.38, 3, shade(wood, (y * 10) % 2 ? 0.05 : -0.05));
      for (let i = 0; i < 5; i++) { const s = 4.6 - i * 0.9; v.box(-s, 3.2 + i * 0.6, -3.4, s, 3.8 + i * 0.6, 3.4, "#5A3A2E", { top: w.id === "frost" ? "#F4FAFF" : "#6A4A3A" }); }
      v.box(2, 3, -1, 3, 7, 0, "#7A7A7A"); v.box(-1, 0, 3, 0.4, 2.4, 3.05, "#4A2A1A"); g.box(1.2, 1.2, 3, 2.6, 2.2, 3.05, "#FFD27A");
      break;
    }
    case "windmill": {
      v.box(-2.4, 0, -2.4, 2.4, 3, 2.4, "#E8E0D0"); for (let i = 0; i < 4; i++) { const s = 2.2 - i * 0.35; v.box(-s, 3 + i * 2, -s, s, 5 + i * 2, s, i % 2 ? "#E8E0D0" : "#D8D0C0"); } v.box(-1.4, 11, -1.4, 1.4, 12.6, 1.4, "#8A3A2E");
      for (let i = 0; i < 4; i++) v.rotated(0, 11.8, 1.6, 0, 0, (i / 4) * Math.PI * 2 + 0.4, () => { v.box(-0.15, 11.8, 1.5, 0.15, 19, 1.7, "#6A4A32"); v.box(0.15, 13, 1.55, 1.4, 19, 1.65, "#F0E8D8"); });
      break;
    }
    case "tank": { for (let i = 0; i < 2; i++) { const x = i * 9 - 4.5, h = 6 + r() * 3; v.box(x - 4, 0, -4, x + 4, h, 4, "#C8CCD4", { top: "#E0E4EC" }); v.box(x - 4.05, h * 0.5, -4.05, x + 4.05, h * 0.5 + 0.4, 4.05, w.gang.a); v.box(x - 3, h, -3, x + 3, h + 0.8, 3, "#B8BCC6"); for (let y = 0; y < h; y += 1) v.box(x + 3.9, y, -0.2, x + 4.1, y + 0.1, 0.2, "#7A7E88"); } break; }
    case "crane": {
      const y0 = "#F0B83A";
      for (const s of [-1, 1]) for (const z of [-3, 3]) v.box(s * 4 - 0.4, 0, z - 0.4, s * 4 + 0.4, 18, z + 0.4, y0);
      for (let y = 3; y < 18; y += 4) for (const s of [-1, 1]) v.box(s * 4 - 0.25, y, -3, s * 4 + 0.25, y + 0.4, 3, y0);
      v.box(-5, 18, -4, 5, 20, 4, y0); v.box(-1, 20, -18, 1, 21.5, 12, y0); v.box(-2, 20, 8, 2, 22, 12, "#5A5E68");
      v.box(-0.05, 8, -14, 0.05, 20, -13.9, "#3A3A40"); v.box(-1.5, 6, -15, 1.5, 8, -12.5, ["#E8742E", "#3A8AC8", "#4E8E48"][seed % 3]); g.cube(0, 21.8, -18, 0.4, 0.4, 0.4, "#FF3A2A");
      break;
    }
    case "junkpile": {
      const W = 22, D = 16, H = 10 + r() * 6;
      const cols = ["#8A5A3A", "#5A6A7A", "#7A7A72", "#A8402E", "#4A5A3A", "#6A6460"];
      const geo = columns(W, D, 1.4, (i, j) => { const dx = (i - W / 2) / (W / 2), dz = (j - D / 2) / (D / 2); return Math.max(0, 1 - dx * dx - dz * dz) * H * (0.6 + fbm(n2, i * 0.4, j * 0.4) * 0.8); }, (i, j, y) => cols[(i * 3 + j * 5 + Math.floor(y) * 7) % cols.length], 1);
      for (let k = 0; k < 4; k++) { const x = (r() - 0.5) * 12, z = (r() - 0.5) * 8; v.rotated(x, H * 0.5, z, r() * 3, (r() - 0.5) * 0.8, (r() - 0.5) * 0.8, () => v.box(x - 1, H * 0.5, z - 2, x + 1, H * 0.5 + 1.2, z + 2, cols[k % cols.length])); }
      return { lit: merge([geo, v.geometry()]), glow: null };
    }
    case "dome": { for (let i = 0; i < 7; i++) { const a = (i / 7) * (Math.PI / 2), s = Math.cos(a) * 9, y = Math.sin(a) * 9; v.box(-s, y, -s, s, y + 1.4, s, i % 2 ? "#C8E8F8" : "#E8F4FC", { top: "#F4FAFF" }); } v.box(-10, 0, -10, 10, 1, 10, "#8A8E98"); for (let i = 0; i < 3; i++) g.box(-6 + i * 5, 2, 8.9, -4 + i * 5, 3.4, 9.0, "#7CF5FF"); break; }
    case "arch": {
      const c = [shade(F[0], 0.1), F[0], shade(F[0], -0.08)];
      for (const s of [-1, 1]) for (let i = 0; i < 6; i++) v.box(s * 10 - 3 + r(), i * 3, -3 + r(), s * 10 + 3 - r(), i * 3 + 3, 3 - r(), c[i % 3]);
      for (let i = 0; i < 12; i++) { const x = -12 + i * 2.2, h = 18 + Math.sin((i / 11) * Math.PI) * 4; v.box(x, h, -2.6, x + 2.3, h + 4 - Math.sin((i / 11) * Math.PI) * 1.4, 2.6, c[i % 3]); }
      break;
    }
    case "baobab": { v.box(-1.6, 0, -1.6, 1.6, 7, 1.6, "#9A7A5A"); v.box(-1.2, 7, -1.2, 1.2, 9, 1.2, "#9A7A5A"); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; v.rotated(0, 9, 0, a, 0, 0.7, () => v.box(-0.3, 9, -0.3, 0.3, 13, 0.3, "#8A6A4A")); v.cube(Math.cos(a) * 3, 12.6, Math.sin(a) * 3, 2.6, 1.4, 2.6, "#6A8A3A", { top: "#8AAA4A" }); } break; }
  }
  return art(v, g);
}

// ------------------------------------------------------------------ the far ring
/** silhouettes all round the horizon at radius R, in `layer` 0 (farthest) or 1; built once per world */
export function far(kind: FarKind, w: World, layer: number, R: number): Art {
  const r = makeRng(layer * 31 + kind.length * 101), v = new Vox(), g = new Vox(), n2 = noise2(layer + 7);
  const c0 = mix(w.farColor[layer === 0 ? 1 : 0], w.sky.fog, layer === 0 ? 0.45 : 0.15), c1 = shade(c0, 0.08);
  const N = 120, step = (Math.PI * 2) / N;
  const col = (a: number, h: number, wd: number, c: string, top?: string) => {
    const x = Math.cos(a) * R, z = Math.sin(a) * R;
    v.rotated(x, 0, z, -a + Math.PI / 2, 0, 0, () => v.box(x - wd / 2, -12, z - 6, x + wd / 2, h, z + 6, c, { top, ao: 0.05 }));
  };
  const gl = (a: number, y: number, s: number, c: string) => { const x = Math.cos(a) * (R - 6.5), z = Math.sin(a) * (R - 6.5); g.rotated(x, y, z, -a + Math.PI / 2, 0, 0, () => g.box(x - s / 2, y, z - 0.3, x + s / 2, y + s, z + 0.3, c)); };
  const segW = (2 * Math.PI * R) / N + 1;
  for (let i = 0; i < N; i++) {
    const a = i * step, u = i / N, e = fbm(n2, u * 14, layer * 3);
    switch (kind) {
      case "mesas": case "kopjes": { const h = e > 0.55 ? 40 + e * 50 : 8 + e * 16; col(a, h * (layer ? 0.7 : 1), segW, e > 0.55 ? c1 : c0, shade(c0, 0.12)); break; }
      case "mountains": case "castlehills": case "pagodahills": case "ghosthills": case "junglehills": {
        const h = (kind === "junglehills" ? 30 : 50) + e * 90; col(a, h * (layer ? 0.6 : 1), segW, c0, kind === "mountains" && h > 90 ? "#F4FAFF" : shade(c0, 0.1));
        if (kind === "castlehills" && i % 37 === 5) { col(a, h + 22, segW * 0.5, shade(c0, -0.1)); }
        if (kind === "pagodahills" && i % 29 === 3) { for (let k = 0; k < 4; k++) col(a, h + 6 + k * 7, segW * (1.6 - k * 0.3), k % 2 ? shade(c0, -0.15) : c0); }
        if (kind === "ghosthills" && i % 41 === 7) { col(a, h + 30, segW * 0.4, shade(c0, -0.1)); gl(a, h + 24, 2, "#FFE8A8"); }
        break;
      }
      case "snowpeaks": case "glaciers": case "saltpeaks": { const h = 60 + Math.pow(e, 1.5) * 150; const peak = (i % 6) / 6; col(a, h * (0.7 + Math.sin(peak * Math.PI) * 0.3) * (layer ? 0.6 : 1), segW, c0, kind === "saltpeaks" ? "#FFFFFF" : "#F4FAFF"); break; }
      case "skyline": case "neonline": case "spires": case "stacks": case "ruins": case "junkhills": {
        const city = kind !== "junkhills";
        const h = city ? 20 + Math.floor(r() * 9) * 12 + e * 40 : 20 + e * 50;
        col(a, h * (layer ? 0.55 : 1), segW * (city ? 0.9 : 1), r() < 0.5 ? c0 : c1);
        if (kind === "spires" && i % 9 === 0) col(a, h + 50, segW * 0.25, c1);
        if (kind === "stacks" && i % 7 === 0) col(a, h + 40, segW * 0.2, shade(c0, -0.1));
        if ((kind === "skyline" || kind === "neonline" || kind === "spires") && layer === 1) for (let k = 0; k < 4; k++) if (r() < 0.6) gl(a + (r() - 0.5) * step * 0.6, 4 + r() * h * 0.5, 1.6, kind === "neonline" ? ["#FF4AD8", "#4AF0FF", "#FFE45C"][k % 3] : "#FFE8A8");
        break;
      }
      case "sea": { col(a, layer ? 4 + e * 3 : 1.5, segW, layer ? c0 : shade(w.water, 0.2), layer ? shade(c0, 0.1) : shade(w.water, 0.3)); if (layer && i % 23 === 0) col(a, 22 + e * 20, segW * 2, mix(c0, "#7AB84E", 0.4)); break; }
      case "dunes": { const h = 10 + Math.sin(u * 40 + layer) * 8 + e * 20; col(a, h * (layer ? 0.7 : 1), segW, c0, shade(c0, 0.1)); if (layer === 0 && i % 31 === 4) for (let k = 0; k < 10; k++) col(a + k * 0.002, 50 - k * 5, segW * (2.2 - k * 0.2), shade(c0, 0.06)); break; }
      case "volcanoes": { const peak = Math.max(0, 1 - Math.abs(((u * 5) % 1) - 0.5) * 3); const h = 30 + peak * 140 + e * 30; col(a, h * (layer ? 0.6 : 1), segW, c0); if (peak > 0.9 && layer === 0) gl(a, h - 10, 8, "#FF6A2A"); break; }
    }
  }
  return art(v, g);
}

// ------------------------------------------------------------------ set pieces
export function setPiece(kind: "bridge" | "pier" | "tunnel" | "canyon" | "townA" | "townB" | "city" | "crops" | "camp" | "tower" | "gate" | "guard", w: World, seed: number): Art {
  const r = makeRng(seed * 131 + 7), v = new Vox(), g = new Vox();
  const F = w.farColor;
  switch (kind) {
    case "bridge": { // a 12 m stretch of deck with rails and girders (the road is drawn over it)
      v.box(-9, -1.2, -6, 9, -0.05, 6, "#7A7E88", { top: "#8A8E98" });
      for (const s of [-1, 1]) { v.box(s * 8.6 - 0.2, -0.05, -6, s * 8.6 + 0.2, 1.1, 6, "#B8BCC6"); for (let i = 0; i < 4; i++) v.box(s * 8.6 - 0.25, 0, -5.5 + i * 3.6, s * 8.6 + 0.25, 1.2, -5 + i * 3.6, "#9A9EA8"); v.rotated(s * 8.8, 0, 0, 0, 0, 0, () => { v.box(s * 8.7 - 0.3, -3.6, -6, s * 8.7 + 0.3, -1.2, 6, "#6A6E78"); for (let i = 0; i < 4; i++) v.rotated(s * 8.7, -2.4, -4.5 + i * 3, 0, (i % 2 ? 1 : -1) * 0.7, 0, () => v.box(s * 8.7 - 0.2, -3.6, -4.6 + i * 3, s * 8.7 + 0.2, -1.2, -4.3 + i * 3, "#7A7E88")); }); }
      for (let i = 0; i < 3; i++) g.cube(-8.6, 1.3, -4 + i * 4, 0.2, 0.1, 0.2, "#FFE8A8");
      break;
    }
    case "pier": { v.box(-3, -60, -2.5, 3, -3.6, 2.5, "#8A8E98", { top: "#9A9EA8" }); for (let y = -56; y < -4; y += 8) v.box(-3.1, y, -2.6, 3.1, y + 0.6, 2.6, "#6A6E78"); break; }
    case "tunnel": { // a 6 m ring of the tunnel, lamps on the walls
      const c = w.id === "neon" || w.id === "space" ? "#3A3A4A" : "#7A7470";
      for (const s of [-1, 1]) v.box(s * 9, 0, -3, s * 11, 9, 3, c, { top: shade(c, 0.05) });
      v.box(-11, 9, -3, 11, 11, 3, shade(c, -0.08)); for (const s of [-1, 1]) v.rotated(s * 9, 9, 0, 0, 0, s * 0.6, () => v.box(s * 9 - (s > 0 ? 3 : 0), 8, -3, s * 9 + (s < 0 ? 3 : 0), 9.4, 3, c));
      for (const s of [-1, 1]) { v.box(s * 8.95, 0, -3, s * 9.0, 1.2, 3, "#E8C83A"); v.box(s * 8.9, 1.2, -3, s * 9.0, 1.4, 3, "#2A2A2E"); g.box(s * 8.85, 5.6, -0.3, s * 8.95, 6.0, 0.3, w.id === "neon" ? "#FF4AD8" : "#FFD27A"); }
      g.box(-0.3, 10.9, -2, 0.3, 11.0, 2, "#FFF4D8");
      break;
    }
    case "canyon": { // a slab of canyon wall (one side): terraced, banded rock with a ragged top and a rubble foot
      const nz = noise2(seed), bands = [shade(F[0], 0.1), shade(F[0], -0.12), mix(F[0], "#F0D0A8", 0.35), F[0], shade(F[0], -0.25), mix(F[0], "#E8B888", 0.2)];
      const geo = columns(10, 8, 1.6, (i, j) => {
        const top = 13 + fbm(nz, i * 0.35, j * 0.35) * 12 + (((i * 7 + j * 3) % 5) === 0 ? 2 : 0);
        return top * Math.min(1, (j + 1) / 3) * (j === 0 ? 0.35 : 1);
      }, (i, j, y, isTop) => isTop ? mix(bands[2], "#C89A6A", 0.3) : shade(bands[Math.floor(y * 0.75 + 1 + Math.sin(i * 0.7) * 0.6) % bands.length], ((i + j) % 3) * -0.03), 1);
      return { lit: geo, glow: null };
    }
    case "townA": case "townB": { // shop fronts along a main street
      const wd = 7 + r() * 3, h = kind === "townA" ? 5 + r() * 2 : 7 + r() * 4;
      const wall = w.id === "ghost" ? ["#5A4A44", "#4A4450", "#5A5048"][seed % 3] : w.id === "dunes" ? ["#E8C890", "#D8B47A", "#F0D8A8"][seed % 3] : ["#C88A5A", "#8AAAC8", "#E8D8B8", "#A8C890", "#D88A8A"][seed % 5];
      v.box(-wd / 2, 0, -5, wd / 2, h, 0, wall, { top: shade(wall, -0.2) });
      v.box(-wd / 2 - 0.2, h, -0.2, wd / 2 + 0.2, h + 1.6, 0.3, shade(wall, 0.12)); v.box(-wd / 2 + 0.4, h + 0.3, 0.3, wd / 2 - 0.4, h + 1.3, 0.35, w.gang.a === "#E8402E" ? "#3A3A44" : "#2A2A30");
      g.box(-wd / 2 + 0.6, h + 0.5, 0.35, wd / 2 - 0.6, h + 1.1, 0.38, ["#FFE45C", "#FF4AD8", "#4AF0FF", "#FF8A3D"][seed % 4]);
      v.box(-wd / 2, 2.8, 0, wd / 2, 3.0, 1.6, shade(wall, -0.25)); for (const x of [-wd / 2 + 0.2, wd / 2 - 0.2]) v.box(x - 0.08, 0, 1.5, x + 0.08, 2.8, 1.6, "#6A4A32");
      v.box(-1, 0, 0, 1, 2.4, 0.05, "#4A2A1A"); g.box(-wd / 2 + 0.5, 0.8, 0.02, -1.4, 2.2, 0.06, "#FFD27A"); g.box(1.4, 0.8, 0.02, wd / 2 - 0.5, 2.2, 0.06, "#FFD27A");
      if (h > 6) windows(v, g, r, -wd / 2, wd / 2, 3.4, h, 0, "#3A4A5A", "#FFD27A", 1.8);
      break;
    }
    case "city": { // a tall tower right at the road
      const wd = 10 + r() * 6, h = 24 + r() * 40, neon = w.id === "neon" || w.id === "space";
      const base = neon ? ["#22223A", "#2A2A44", "#1A1A2E"][seed % 3] : ["#7A8090", "#9A8A7A", "#6A7A8A"][seed % 3];
      v.box(-wd / 2, 0, -12, wd / 2, h, 0, base, { top: shade(base, 0.1) });
      windows(v, g, r, -wd / 2, wd / 2, 4, h, 0, neon ? "#2A3A5A" : "#4A6A8A", neon ? "#B8E8FF" : "#FFE8A8", 1.8);
      v.box(-wd / 2 - 0.3, 3.2, 0, wd / 2 + 0.3, 3.6, 2.4, shade(base, -0.2));
      if (neon) { const c = ["#FF4AD8", "#4AF0FF", "#FFE45C", "#7CFF5A"][seed % 4]; g.box(-wd / 2 + 0.5, 1.0, 0.05, wd / 2 - 0.5, 2.8, 0.12, c); g.box(-wd / 2, h * 0.7, 0.02, -wd / 2 + 0.4, h * 0.7 + 8, 0.6, c); g.box(wd / 2 - 1.5, h - 6, 0.02, wd / 2 - 0.3, h - 1, 1.5, ["#FF4AD8", "#4AF0FF"][(seed + 1) % 2]); }
      else g.box(-wd / 2 + 0.5, 1.0, 0.05, wd / 2 - 0.5, 2.8, 0.12, "#FFE8A8");
      break;
    }
    case "crops": { // a field strip: rows of wheat or corn
      const c = w.id === "harvest" ? ["#E8C850", "#D8B840", "#F0D868"] : ["#7AB84E", "#6AA844", "#8AC85A"];
      for (let i = 0; i < 6; i++) v.box(-10, 0, -6 + i * 2, 10, 0.8 + r() * 0.4, -5 + i * 2, c[i % 3], { top: shade(c[i % 3], 0.1) });
      break;
    }
    case "camp": { // the gang's wall: scrap plates, spikes, a skull banner
      const c = w.gang.b, a = w.gang.a;
      for (let i = 0; i < 6; i++) v.box(-6 + i * 2, 0, -0.3, -4.1 + i * 2, 3 + r() * 1.6, 0.3, [shade(c, 0.1), "#6A6E78", "#8A5A3A"][i % 3]);
      for (let i = 0; i < 6; i++) v.rotated(-5 + i * 2, 3.5, 0.3, 0, 0.6, 0, () => v.box(-5.1 + i * 2, 3.2, 0.3, -4.9 + i * 2, 4.6, 0.5, "#D8DCE4"));
      v.box(-1, 2, 0.3, 1, 3.6, 0.4, a); v.box(-0.5, 2.6, 0.4, -0.1, 3.0, 0.45, "#1A1A1A"); v.box(0.1, 2.6, 0.4, 0.5, 3.0, 0.45, "#1A1A1A"); g.cube(-5, 4.2, 0.5, 0.3, 0.6, 0.3, "#FF8A3A");
      break;
    }
    case "tower": { // a gang watchtower
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) v.box(sx * 1.6 - 0.15, 0, sz * 1.6 - 0.15, sx * 1.6 + 0.15, 8, sz * 1.6 + 0.15, "#6A4A32");
      v.box(-2.2, 8, -2.2, 2.2, 8.3, 2.2, "#7A5A3A"); for (const s of [-1, 1]) { v.box(-2.2, 8.3, s * 2.1 - 0.1, 2.2, 9.4, s * 2.1 + 0.1, "#8A6A4A"); v.box(s * 2.1 - 0.1, 8.3, -2.2, s * 2.1 + 0.1, 9.4, 2.2, "#8A6A4A"); }
      v.box(-2.6, 10.6, -2.6, 2.6, 11, 2.6, w.gang.b); for (const sx of [-1, 1]) for (const sz of [-1, 1]) v.box(sx * 2 - 0.1, 9.4, sz * 2 - 0.1, sx * 2 + 0.1, 10.6, sz * 2 + 0.1, "#6A4A32");
      v.box(-0.05, 11, -0.05, 0.05, 13, 0.05, "#3A3A3A"); v.box(0.05, 12, -0.03, 1.4, 12.8, 0.03, w.gang.a); g.cube(0, 9.8, 2.3, 1.2, 0.3, 0.1, "#FFD27A");
      break;
    }
    case "gate": { // the checkpoint arch over the road: two pillars, a banner, flags and lights
      for (const s of [-1, 1]) { v.box(s * 9.5 - 0.8, 0, -0.8, s * 9.5 + 0.8, 8, 0.8, "#3A3A44", { top: "#5A5A66" }); for (let y = 0.5; y < 8; y += 1.2) v.box(s * 9.5 - 0.82, y, -0.82, s * 9.5 + 0.82, y + 0.5, 0.82, y % 2.4 < 1.2 ? "#F0D23A" : "#2A2A30"); v.box(s * 9.5 - 0.06, 8, -0.06, s * 9.5 + 0.06, 11, 0.06, "#B8BCC6"); for (let k = 0; k < 4; k++) v.box(s * 9.5, 10.6 - k * 0.3, -0.04, s * 9.5 + (k % 2 ? 1.2 : 1.6) * -s, 10.9 - k * 0.3, 0.04, k % 2 ? "#F0F0F0" : "#1A1A1A"); }
      v.box(-9.5, 6.6, -0.4, 9.5, 8.2, 0.4, "#2A2A30"); for (let i = 0; i < 16; i++) g.box(-9 + i * 1.2, 6.75, 0.4, -8.5 + i * 1.2, 8.05, 0.45, i % 2 ? "#FFD23F" : "#FFFFFF");
      for (let i = 0; i < 8; i++) g.cube(-8.4 + i * 2.4, 8.4, 0.3, 0.3, 0.3, 0.3, "#3EE08F");
      break;
    }
    case "guard": { // a concrete barrier block by the road
      v.box(-1.5, 0, -0.35, 1.5, 0.3, 0.35, "#B8B8B0"); v.box(-1.5, 0.3, -0.2, 1.5, 0.9, 0.2, "#C8C8C0"); for (let i = 0; i < 3; i++) v.box(-1.2 + i * 1.0, 0.4, 0.2, -0.9 + i * 1.0, 0.8, 0.22, "#E8402E");
      break;
    }
  }
  return art(v, g);
}
