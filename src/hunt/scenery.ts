// Stickman Cube Hunter's scenery models, all built from shaded blocks with the voxel kit: twelve kinds of tree (oak,
// birch, palm, pine, giant mushroom, cactus, jungle giant, dead swamp tree, blossom tree, crystal cluster, basalt
// column, obsidian spike), the little things along the path (grass tufts, flowers, rocks, mushrooms, torches, fences,
// signposts, bones, crystals), and the big landmarks in the background (windmill, castle, lighthouse, shipwreck,
// pyramid, obelisk, temple, pagoda, volcano, airship, watchtower, mine head, hut, stone arch, statue, dark spire).
// Each model is a solid part and, where something glows (mushroom gills, crystals, lava, lanterns, windows), a glow
// part drawn unlit so it shines at night.
import * as THREE from "three";
import { Vox } from "./vox";
import { rng } from "./stages";
import type { Landmark, TreeKind, World } from "./worlds";

export interface Model { solid: THREE.BufferGeometry; glow: THREE.BufferGeometry | null; h: number }
const done = (s: Vox, g: Vox | null, h: number): Model => ({ solid: s.geometry(), glow: g && !g.empty ? g.geometry() : null, h });

export function tree(kind: TreeKind, variant: number, w: World): Model {
  const v = new Vox(), g = new Vox(), R = rng(variant * 977 + kind.length * 31);
  const leafy = (cx: number, cy: number, cz: number, r: number, col: string, dark: string) => {
    // a lumpy cube canopy: a core and offset blocks
    v.cube(cx, cy, cz, r * 2, r * 1.6, r * 2, col, { ao: 0.25 });
    for (let k = 0; k < 5; k++) { const a = R() * 6.28, d = r * (0.6 + R() * 0.5); v.cube(cx + Math.cos(a) * d, cy + (R() - 0.3) * r * 0.8, cz + Math.sin(a) * d * 0.7, r * (0.8 + R() * 0.5), r * (0.7 + R() * 0.4), r * (0.8 + R() * 0.5), R() < 0.4 ? dark : col, { ao: 0.2 }); }
  };
  switch (kind) {
    case "oak": { const h = 2.6 + R() * 1.6; v.cube(0, h / 2, 0, 0.55, h, 0.55, "#7a5232"); leafy(0, h + 0.6, 0, 1.25 + R() * 0.4, "#4aa83a", "#3a8a30"); return done(v, null, h + 2); }
    case "birch": { const h = 3.4 + R() * 1.8; v.cube(0, h / 2, 0, 0.45, h, 0.45, "#efeae0"); for (let y = 0.4; y < h; y += 0.7 + R() * 0.4) v.cube(0, y, 0.24, 0.3, 0.12, 0.04, "#2c2c2c"); leafy(0, h + 0.5, 0, 1.05 + R() * 0.3, "#8ad050", "#6ab040"); return done(v, null, h + 1.6); }
    case "palm": {
      const h = 4 + R() * 2, lean = (R() - 0.5) * 0.5;
      for (let k = 0; k < 8; k++) { const t = k / 8; v.cube(lean * t * t * 3, t * h + h / 16, 0, 0.5 - t * 0.12, h / 8 + 0.05, 0.5 - t * 0.12, k % 2 ? "#a07a4a" : "#8a6638"); }
      const tx = lean * 3, ty = h;
      for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.28 + R() * 0.3; v.rotated(tx, ty, 0, a, 0.35, 0, () => { v.box(tx, ty - 0.1, -0.25, tx + 2.3, ty + 0.1, 0.25, "#3fae4a", { ao: 0 }); v.box(tx + 1.6, ty - 0.5, -0.22, tx + 2.6, ty - 0.1, 0.22, "#33943d"); }); }
      v.cube(tx, ty - 0.3, 0.25, 0.32, 0.32, 0.32, "#6a4a2a"); v.cube(tx + 0.3, ty - 0.35, -0.1, 0.32, 0.32, 0.32, "#6a4a2a");
      return done(v, null, h + 1);
    }
    case "pine": {
      const h = 4 + R() * 3; v.cube(0, h * 0.25, 0, 0.5, h * 0.5, 0.5, "#6a4630");
      const snow = w.id === "frost";
      for (let k = 0; k < 4; k++) { const y = h * 0.3 + k * h * 0.2, r = 1.6 - k * 0.35; v.cube(0, y, 0, r * 2, h * 0.16, r * 2, "#2e6a48", { top: snow ? "#f4fbff" : undefined, ao: 0.3 }); }
      v.cube(0, h * 0.98, 0, 0.5, 0.6, 0.5, snow ? "#f4fbff" : "#2e6a48");
      return done(v, null, h + 0.4);
    }
    case "mushroom": {
      const h = 3 + R() * 3.5, r = 1.4 + R() * 1.2, cap = R() < 0.5 ? "#e0507a" : "#8a5ad8";
      v.cube(0, h / 2, 0, 0.7, h, 0.7, "#efe6d8");
      v.cube(0, h + 0.3, 0, r * 2, 0.8, r * 2, cap, { ao: 0.1 }); v.cube(0, h + 0.9, 0, r * 1.4, 0.5, r * 1.4, cap);
      for (let k = 0; k < 6; k++) { const a = R() * 6.28, d = r * 0.6 * R(); v.cube(Math.cos(a) * d, h + 1.18, Math.sin(a) * d, 0.32, 0.08, 0.32, "#fff4e8"); }
      g.cube(0, h - 0.12, 0, r * 1.8, 0.12, r * 1.8, "#6cffd5");
      return done(v, g, h + 1.4);
    }
    case "cactus": {
      const h = 2 + R() * 2.2; v.cube(0, h / 2, 0, 0.6, h, 0.6, "#3f9a4a", { top: "#5ab85a" });
      if (R() < 0.8) { v.cube(0.55, h * 0.45, 0, 0.5, 0.35, 0.4, "#3f9a4a"); v.cube(0.75, h * 0.6, 0, 0.35, h * 0.35, 0.4, "#3f9a4a", { top: "#5ab85a" }); }
      if (R() < 0.6) { v.cube(-0.55, h * 0.55, 0, 0.5, 0.35, 0.4, "#3f9a4a"); v.cube(-0.75, h * 0.7, 0, 0.35, h * 0.3, 0.4, "#3f9a4a", { top: "#5ab85a" }); }
      if (R() < 0.4) v.cube(0, h + 0.12, 0, 0.3, 0.25, 0.3, "#ff6aa0");
      return done(v, null, h + 0.3);
    }
    case "jungle": {
      const h = 5 + R() * 4; v.cube(0, h / 2, 0, 0.9, h, 0.9, "#5a3e26"); v.cube(0.6, 0.4, 0.3, 0.6, 0.8, 0.5, "#5a3e26"); v.cube(-0.6, 0.3, -0.2, 0.5, 0.6, 0.5, "#5a3e26");
      leafy(0, h + 0.4, 0, 2 + R() * 0.6, "#2f8f3f", "#24743a");
      for (let k = 0; k < 4; k++) { const vx = (R() - 0.5) * 3, vl = 1.5 + R() * 2.5; v.cube(vx, h - vl / 2, 1.1, 0.14, vl, 0.14, "#3fae4a"); }
      return done(v, null, h + 2);
    }
    case "dead": {
      const h = 3 + R() * 2.5; v.cube(0, h / 2, 0, 0.55, h, 0.55, "#4a4036");
      for (let k = 0; k < 4; k++) { const y = h * (0.45 + k * 0.15), s = k % 2 ? 1 : -1, l = 0.8 + R() * 1.2; v.cube(s * l / 2, y, 0, l, 0.22, 0.22, "#4a4036"); v.cube(s * l, y + 0.35, 0, 0.2, 0.7, 0.2, "#4a4036"); }
      for (let k = 0; k < 3; k++) v.cube((R() - 0.5) * 2, h * 0.7 - R(), 0.15, 0.1, 0.9 + R(), 0.1, "#7a8a5a");
      if (R() < 0.5) { v.cube(0.9, h * 0.62, 0.25, 0.08, 0.3, 0.08, "#2a2a2a"); g.cube(0.9, h * 0.5, 0.25, 0.28, 0.32, 0.28, "#d8ff6a"); }
      return done(v, g, h + 0.5);
    }
    case "sakura": {
      const h = 3 + R() * 1.6; v.cube(0, h / 2, 0, 0.5, h, 0.5, "#5a3a30"); v.cube(0.5, h * 0.8, 0, 1, 0.3, 0.3, "#5a3a30");
      leafy(0.2, h + 0.5, 0, 1.4 + R() * 0.4, "#ffb0d0", "#ff8ab8");
      return done(v, null, h + 1.8);
    }
    case "crystal": {
      const n = 3 + Math.floor(R() * 3);
      const col = R() < 0.5 ? "#5ee8ff" : "#ff4fd8";
      v.cube(0, 0.25, 0, 1.6, 0.5, 1.2, "#3c3f4c");
      for (let k = 0; k < n; k++) { const hh = 1.2 + R() * 3, tilt = (R() - 0.5) * 0.7, ox = (R() - 0.5) * 1.2; g.rotated(ox, 0.3, 0, 0, 0, tilt, () => { g.cube(ox, 0.3 + hh / 2, 0, 0.45, hh, 0.45, col); g.cube(ox, 0.3 + hh + 0.15, 0, 0.25, 0.3, 0.25, "#ffffff"); }); }
      return done(v, g, 3.5);
    }
    case "basalt": {
      const n = 3 + Math.floor(R() * 4);
      for (let k = 0; k < n; k++) { const hh = 1 + R() * 4, ox = (k - n / 2) * 0.7; v.cube(ox, hh / 2, (R() - 0.5) * 0.6, 0.65, hh, 0.65, k % 2 ? "#2a2222" : "#352a28", { top: "#4a3a34" }); if (R() < 0.5) g.cube(ox, hh * R(), 0.34, 0.4, 0.08, 0.02, "#ff7a2a"); }
      return done(v, g, 4);
    }
    case "obsidian": {
      const h = 2.5 + R() * 3.5;
      v.cube(0, h / 2, 0, 0.8, h, 0.8, "#1e1630"); v.cube(0, h + 0.3, 0, 0.5, 0.6, 0.5, "#2a2040"); v.cube(0.45, h * 0.5, 0, 0.4, h * 0.6, 0.4, "#241a38");
      g.cube(0, h + 0.75, 0, 0.3, 0.3, 0.3, "#c86aff"); g.cube(0, h * 0.4, 0.41, 0.12, h * 0.5, 0.02, "#b04aff");
      return done(v, g, h + 1);
    }
  }
}

/** small things along the path: kind 0 tuft, 1 flower, 2 rock, 3 little mushroom, 4 torch / lantern, 5 fence, 6 bones, 7 crystal shard */
export function bit(kind: number, w: World, seed: number): Model {
  const v = new Vox(), g = new Vox(), R = rng(seed * 131 + kind);
  switch (kind) {
    case 0: { const c = w.id === "frost" ? "#cfe8f0" : w.id === "dunes" || w.id === "coast" ? "#b8a85a" : w.top; for (let k = 0; k < 4; k++) v.cube((R() - 0.5) * 0.5, 0.15 + R() * 0.12, (R() - 0.5) * 0.4, 0.08, 0.3 + R() * 0.25, 0.08, c, { ao: 0 }); break; }
    case 1: { const pet = ["#ff5a7a", "#ffd23a", "#ffffff", "#7a8aff", "#ff8a3a"][Math.floor(R() * 5)]; v.cube(0, 0.22, 0, 0.06, 0.44, 0.06, "#3a8a30"); v.cube(0, 0.48, 0, 0.22, 0.12, 0.22, pet); v.cube(0, 0.5, 0, 0.08, 0.14, 0.08, "#ffe27a"); break; }
    case 2: v.cube(0, 0.18, 0, 0.5 + R() * 0.3, 0.36, 0.4, w.stone, { top: w.stone }); v.cube(0.2, 0.32, 0, 0.3, 0.2, 0.3, w.stone); break;
    case 3: { const c = R() < 0.5 ? "#e0507a" : "#ffb03a"; v.cube(0, 0.15, 0, 0.1, 0.3, 0.1, "#efe6d8"); v.cube(0, 0.32, 0, 0.32, 0.12, 0.32, c); if (w.id === "glowcap" || w.id === "bayou") g.cube(0, 0.25, 0, 0.3, 0.03, 0.3, "#6cffd5"); break; }
    case 4: { v.cube(0, 0.45, 0, 0.12, 0.9, 0.12, "#5a3e26"); v.cube(0, 0.95, 0, 0.22, 0.1, 0.22, "#3a3a3a"); g.cube(0, 1.1, 0, 0.18, 0.24, 0.18, w.id === "citadel" ? "#c86aff" : w.id === "glowcap" ? "#6cffd5" : "#ffb04a"); break; }
    case 5: { const c = w.plank; v.cube(-0.4, 0.4, 0, 0.14, 0.8, 0.14, c); v.cube(0.4, 0.4, 0, 0.14, 0.8, 0.14, c); v.cube(0, 0.55, 0, 1, 0.1, 0.08, c); v.cube(0, 0.3, 0, 1, 0.1, 0.08, c); break; }
    case 6: v.cube(0, 0.06, 0, 0.6, 0.1, 0.1, "#efe8d8"); v.cube(0.3, 0.08, 0, 0.12, 0.16, 0.2, "#efe8d8"); v.cube(-0.1, 0.14, 0.15, 0.24, 0.24, 0.22, "#e8e0cc"); break;
    case 7: g.rotated(0, 0, 0, 0, 0, (R() - 0.5) * 0.6, () => { g.cube(0, 0.35, 0, 0.18, 0.7, 0.18, w.ore); g.cube(0.15, 0.2, 0.05, 0.12, 0.4, 0.12, w.ore); }); v.cube(0, 0.05, 0, 0.4, 0.1, 0.3, w.stone); break;
  }
  return done(v, g, 1);
}

/** a big landmark for the background (sized in metres, about 6–30 tall) */
export function landmark(kind: Landmark, w: World): Model {
  const v = new Vox(), g = new Vox(), R = rng(kind.length * 1999 + w.id.length);
  const win = w.id === "citadel" ? "#c86aff" : "#ffd27a";
  switch (kind) {
    case "windmill": {
      v.box(-2, 0, -2, 2, 8, 2, "#e8dcc8"); v.box(-2.3, 8, -2.3, 2.3, 9, 2.3, "#a0522d"); v.box(-1.6, 9, -1.6, 1.6, 10.5, 1.6, "#a0522d"); v.box(-0.8, 10.5, -0.8, 0.8, 11.2, 0.8, "#a0522d");
      v.box(-0.6, 0, 2, 0.6, 2.2, 2.05, "#6a4630"); g.box(-0.5, 5, 2, 0.5, 6, 2.05, win);
      return done(v, g, 12);
    }
    case "castle": {
      const c = w.id === "citadel" ? "#2a2040" : w.stone;
      v.box(-6, 0, -3, 6, 7, 3, c); for (let x = -6; x < 6; x += 1.5) v.box(x, 7, -3, x + 0.8, 8, 3, c);
      for (const x of [-7, 7]) { v.box(x - 1.6, 0, -2, x + 1.6, 12, 2, c); for (let k = 0; k < 4; k++) v.box(x - 1.6 + k * 0.9, 12, -2, x - 1.1 + k * 0.9, 13, 2, c); v.box(x - 1.2, 13, -1.2, x + 1.2, 15.5, 1.2, w.id === "citadel" ? "#5a2a8a" : "#c0483a"); }
      v.box(-1.5, 0, 3, 1.5, 4, 3.1, "#4a3426");
      for (const x of [-4, 4, -7, 7]) g.box(x - 0.35, 8.5, 3, x + 0.35, 9.6, 3.1, win);
      g.box(-0.4, 9, 3, 0.4, 10, 3.1, win);
      return done(v, g, 16);
    }
    case "lighthouse": {
      for (let k = 0; k < 7; k++) v.box(-1.6 + k * 0.08, k * 2, -1.6 + k * 0.08, 1.6 - k * 0.08, k * 2 + 2, 1.6 - k * 0.08, k % 2 ? "#e83a3a" : "#ffffff");
      v.box(-1.4, 14, -1.4, 1.4, 14.4, 1.4, "#2a2a2a"); g.box(-0.9, 14.4, -0.9, 0.9, 16, 0.9, "#fff2a0"); v.box(-1.1, 16, -1.1, 1.1, 16.6, 1.1, "#e83a3a");
      v.box(-3, -1, -3, 3, 0, 3, "#8a8a8a");
      return done(v, g, 17);
    }
    case "shipwreck": {
      v.rotated(0, 0, 0, 0, 0, 0.25, () => { v.box(-6, 0, -2, 6, 2.6, 2, "#6a4a2a"); v.box(-7, 1, -1.4, -6, 2.6, 1.4, "#6a4a2a"); v.box(-1, 2.6, -0.3, -0.4, 11, 0.3, "#5a3e26"); v.box(-4, 6, -0.1, 2.2, 9.6, 0.1, "#e8dcc0"); });
      return done(v, g, 11);
    }
    case "pyramid": {
      for (let k = 0; k < 9; k++) { const s = 10 - k * 1.1; v.box(-s, k * 1.3, -s, s, k * 1.3 + 1.3, s, k % 2 ? "#d8a858" : "#e6b868", { ao: 0.3 }); }
      v.box(-1, 11.7, -1, 1, 13, 1, "#ffd84a"); g.box(-1.2, 0, 10 - 0.3, 1.2, 2.6, 10, "#2a1a0a");
      return done(v, g, 13);
    }
    case "obelisk": { v.box(-1, 0, -1, 1, 1, 1, "#c89858"); v.box(-0.7, 1, -0.7, 0.7, 12, 0.7, "#d8a858"); v.box(-0.4, 12, -0.4, 0.4, 13.2, 0.4, "#ffd84a"); g.box(-0.2, 5, 0.7, 0.2, 9, 0.75, "#59e0ff"); return done(v, g, 13); }
    case "temple": {
      const c = w.stone; for (let k = 0; k < 4; k++) { const s = 8 - k * 1.6; v.box(-s, k * 2, -s * 0.6, s, k * 2 + 2, s * 0.6, c, { ao: 0.3 }); }
      v.box(-1.6, 8, -1.6, 1.6, 11, 1.6, c); v.box(-2, 11, -2, 2, 11.6, 2, c);
      g.box(-0.8, 8.4, 1.6, 0.8, 10, 1.65, w.accent);
      for (let k = 0; k < 6; k++) v.box(-8 + R() * 16, R() * 6, 3, -7.6 + R() * 16, R() * 6 + 0.3, 3.2, "#3fae4a");
      return done(v, g, 12);
    }
    case "pagoda": {
      for (let k = 0; k < 4; k++) { const s = 4 - k * 0.7, y = k * 3.2; v.box(-s + 0.8, y, -s + 0.8, s - 0.8, y + 2.4, s - 0.8, "#c83a2a"); v.box(-s - 0.6, y + 2.4, -s - 0.6, s + 0.6, y + 3.2, s + 0.6, "#3a2a2a"); g.box(-0.6, y + 0.8, s - 0.8, 0.6, y + 1.8, s - 0.75, win); }
      v.box(-0.2, 12.8, -0.2, 0.2, 15, 0.2, "#ffd84a");
      return done(v, g, 15);
    }
    case "volcano": {
      for (let k = 0; k < 8; k++) { const s = 14 - k * 1.5; v.box(-s, k * 2, -s * 0.7, s, k * 2 + 2, s * 0.7, k % 2 ? "#2a1a18" : "#3a2420", { ao: 0.25 }); }
      g.box(-2.5, 15.6, -1.8, 2.5, 16.2, 1.8, "#ff6a12"); for (let k = 0; k < 3; k++) { const x = -3 + k * 3; g.box(x - 0.4, 6 + k * 2, 8 - k * 1.6, x + 0.4, 15.6, 8.2 - k * 1.6, "#ff7a1a"); }
      return done(v, g, 16);
    }
    case "airship": {
      v.box(-6, 4, -2, 6, 8, 2, "#c8b090", { top: "#e8d0a8" }); v.box(-7, 5, -1.5, -6, 7, 1.5, "#c8b090"); v.box(6, 5, -1.2, 7.6, 7, 1.2, "#a08060");
      v.box(-3, 1.4, -1, 3, 3, 1, "#6a4a2a"); for (const x of [-2.5, 2.5]) v.box(x - 0.1, 3, -0.1, x + 0.1, 4, 0.1, "#3a2a1a");
      v.box(-7.6, 5.4, -0.1, -6.8, 7.6, 0.1, "#e83a3a"); g.box(-2, 1.8, 1, 2, 2.4, 1.05, win);
      return done(v, g, 8);
    }
    case "tower": {
      const c = w.id === "frost" ? "#8b97a8" : w.stone;
      v.box(-1.8, 0, -1.8, 1.8, 11, 1.8, c); v.box(-2.3, 11, -2.3, 2.3, 12, 2.3, c); for (let k = 0; k < 4; k++) v.box(-2.3 + k * 1.3, 12, -2.3, -1.6 + k * 1.3, 13, 2.3, c);
      g.box(-0.4, 8, 1.8, 0.4, 9.4, 1.85, win); g.box(-0.4, 4, 1.8, 0.4, 5.2, 1.85, win);
      if (w.id === "frost") v.box(-2.4, 13, -2.4, 2.4, 13.4, 2.4, "#f4fbff");
      return done(v, g, 13.5);
    }
    case "minehead": {
      v.box(-4, 0, -2, 4, 5, 2, "#5a4636"); v.box(-4.4, 5, -2.4, 4.4, 5.6, 2.4, "#3a3a44");
      v.box(-1.6, 0, 2, 1.6, 3, 2.1, "#1a1a20");
      for (const x of [-3.5, 3.5]) v.box(x - 0.2, 5.6, -0.2, x + 0.2, 11, 0.2, "#6a4a2a"); v.box(-3.7, 10.6, -0.3, 3.7, 11.2, 0.3, "#6a4a2a"); v.box(-0.9, 9, -0.9, 0.9, 10.6, 0.9, "#8a6a4a");
      g.box(-2.8, 3.2, 2, -2, 4, 2.05, "#ffd27a"); g.box(2, 3.2, 2, 2.8, 4, 2.05, "#ffd27a");
      return done(v, g, 11);
    }
    case "hut": {
      const c = w.id === "dunes" ? "#d8a858" : w.id === "frost" ? "#7a5a42" : "#8a6040";
      v.box(-2.5, 0, -2, 2.5, 3, 2, c); for (let k = 0; k < 4; k++) v.box(-3 + k * 0.4, 3 + k * 0.6, -2.4, 3 - k * 0.4, 3.6 + k * 0.6, 2.4, w.id === "frost" ? "#f4fbff" : "#a8402a");
      v.box(-0.5, 0, 2, 0.5, 1.8, 2.05, "#3a2a1a"); g.box(1.2, 1.2, 2, 2, 2, 2.05, win); v.box(1.4, 5, -0.4, 2, 6.4, 0.2, "#5a4a3a");
      return done(v, g, 6.5);
    }
    case "arch": {
      const c = w.stone; v.box(-5, 0, -1.2, -3, 9, 1.2, c); v.box(3, 0, -1.2, 5, 9, 1.2, c); v.box(-5.6, 9, -1.5, 5.6, 11, 1.5, c); v.box(-4.8, 11, -1.2, 4.8, 11.6, 1.2, c);
      g.box(-1, 9.4, 1.5, 1, 10.6, 1.55, w.accent);
      return done(v, g, 12);
    }
    case "statue": {
      const c = w.id === "dunes" ? "#d8a858" : w.id === "citadel" ? "#2a2040" : w.stone;
      v.box(-2.5, 0, -2.5, 2.5, 2, 2.5, c); v.box(-1.2, 2, -0.8, 1.2, 7, 0.8, c); v.box(-1.7, 6, -0.9, 1.7, 7.4, 0.9, c); v.box(-0.9, 7.4, -0.8, 0.9, 9.2, 0.8, c);
      v.box(1.7, 4, -0.4, 2.3, 7.2, 0.4, c); v.box(-2.3, 4.6, -0.4, -1.7, 7.2, 0.4, c); v.box(2.1, 7, -0.15, 2.3, 10.5, 0.15, c);
      g.box(-0.6, 8.2, 0.8, -0.2, 8.5, 0.85, w.accent); g.box(0.2, 8.2, 0.8, 0.6, 8.5, 0.85, w.accent);
      return done(v, g, 10.5);
    }
    case "spire": {
      for (let k = 0; k < 6; k++) { const s = 2.4 - k * 0.35; v.box(-s, k * 4, -s, s, k * 4 + 4, s, k % 2 ? "#1e1630" : "#2a2040"); g.box(-0.3, k * 4 + 1.5, s, 0.3, k * 4 + 2.6, s + 0.05, "#c86aff"); }
      g.box(-0.5, 24, -0.5, 0.5, 25.5, 0.5, "#e0b0ff");
      return done(v, g, 25.5);
    }
  }
}

/** a blocky cloud: flat slabs */
export function cloud(seed: number, color = "#ffffff"): Model {
  const v = new Vox(), R = rng(seed * 53 + 7);
  const n = 3 + Math.floor(R() * 4);
  for (let k = 0; k < n; k++) { const w = 3 + R() * 5, x = (k - n / 2) * 2.6 + R(), y = R() * 1.2; v.box(x - w / 2, y, -1.5 - R(), x + w / 2, y + 1.2 + R() * 0.8, 1.5 + R(), color, { ao: 0.12, lum: 1 }); }
  return done(v, null, 3);
}
