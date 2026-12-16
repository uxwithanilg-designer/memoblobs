// Sunfang Run: the props that line the path in every world, modelled from coloured pieces: carved pillars, seated idols,
// braziers with live flames, banners, arches and torii gates over the path, pines (snow-tipped in the frost), palms,
// ferns, totems, waterfalls and lava falls, ice spikes, obelisks, urns, obsidian spikes, lanterns, giant lotus flowers,
// crypts, dead trees, crystal clusters, glowing mushrooms, lightning rods, gargoyles, cherry trees, coral, kelp, shells,
// sun discs, cacti, little floating islands and bamboo. Props beside the path stand on their own rock pillar that drops
// into the void. Each prop comes in two shapes per world, built once and copied (glowing parts go to their own mesh).
import * as THREE from "three";
import { blob, box, capsule, cone, cyl, lathe, merge, prng, rbox, shade, sphere, torus } from "./kit";
import type { Decor, WorldDef } from "./data";

export interface Proto { solid: THREE.BufferGeometry; glow: THREE.BufferGeometry | null; spans: boolean; base: boolean; h: number }
const leafCol = (w: WorldDef) => w.id === "jungle" ? "#3E8E3A" : w.id === "frost" ? "#2E5E4A" : w.id === "necro" ? "#3A3A4A" : w.id === "blossom" ? "#5E9E4A" : w.id === "lagoon" ? "#4E9E6A" : w.id === "dunes" ? "#6E8E3A" : "#5E8E3E";
const flameCols = ["#FFF2A2", "#FFB03A", "#FF6A2A"];

/** a flame made of nested glow cones (for braziers, torches, lanterns) */
function flame(g: THREE.BufferGeometry[], x: number, y: number, z: number, s = 1, col?: string) {
  g.push(cone(0.42 * s, 1.1 * s, 7, col ?? flameCols[2], x, y + 0.5 * s, z), cone(0.3 * s, 0.85 * s, 7, col ? shade(col, 1.3) : flameCols[1], x, y + 0.45 * s, z), cone(0.16 * s, 0.6 * s, 6, flameCols[0], x, y + 0.36 * s, z));
}

export function buildProto(kind: Decor, w: WorldDef, variant: number, lite: boolean): Proto {
  const S: THREE.BufferGeometry[] = [], G: THREE.BufferGeometry[] = [];
  const P = w.path, base = P.base, trim = P.trim, acc = P.accent, moss = P.moss, r = prng(kind.length * 131 + variant * 977 + w.id.length * 7);
  const dark = shade(trim, 0.75), leaf = leafCol(w);
  let spans = false, hasBase = true, h = 4;
  switch (kind) {
    case "pillar": {
      const hh = variant ? 2.2 + r() * 1.5 : 4.6;
      S.push(rbox(1.4, 0.4, 1.4, 0.06, trim, 0, 0.2, 0), cyl(0.5, 0.56, hh, lite ? 8 : 12, base, 0, 0.4 + hh / 2, 0));
      if (!lite) for (let k = 0; k < 8; k++) S.push(box(0.08, hh * 0.92, 0.1, shade(base, 0.85), Math.cos(k * 0.785) * 0.52, 0.4 + hh / 2, Math.sin(k * 0.785) * 0.52, 0, -k * 0.785, 0));
      if (variant) S.push(blob(0.55, base, 0.1, 0.4 + hh, 0, 1, 0.35, 1, 0), blob(0.35, base, 0.9, 0.2, 0.4, 1, 0.6, 1, 0));
      else S.push(rbox(1.3, 0.35, 1.3, 0.05, trim, 0, 0.55 + hh, 0), rbox(1.5, 0.25, 1.5, 0.05, shade(trim, 1.15), 0, 0.85 + hh, 0));
      if (w.id === "jungle" || w.id === "summit" || w.id === "atlantis") for (let k = 0; k < 4; k++) S.push(blob(0.28 + r() * 0.2, moss, Math.cos(k * 2) * 0.5, 0.8 + r() * hh, Math.sin(k * 2) * 0.5, 1, 0.6, 1, 0));
      if (w.id === "frost") S.push(blob(0.7, "#F4F8FF", 0, 0.9 + hh, 0, 1, 0.35, 1, 0));
      h = hh + 1; break;
    }
    case "statue": {
      // a seated guardian idol facing the path, eyes glowing
      S.push(rbox(2.2, 0.8, 2.0, 0.1, trim, 0, 0.4, 0), rbox(1.5, 1.6, 1.2, 0.25, base, 0, 1.6, -0.1), rbox(1.6, 0.5, 1.4, 0.15, shade(base, 0.9), 0, 0.95, 0.35));
      S.push(rbox(1.15, 1.1, 1.05, 0.25, base, 0, 3.0, 0.05), rbox(1.25, 0.25, 0.4, 0.05, dark, 0, 2.9, 0.55), box(0.24, 0.32, 0.2, shade(base, 0.85), 0, 2.85, 0.6));
      for (const sx of [-1, 1]) S.push(capsule(0.22, 0.9, base, sx * 0.85, 1.7, 0.25, 0.6, 0, sx * 0.1), rbox(0.5, 0.35, 0.6, 0.1, base, sx * 0.85, 1.1, 0.65));
      if (variant) { for (let k = 0; k < 5; k++) S.push(cone(0.18, 0.9, 4, acc, -0.5 + k * 0.25, 3.9 + Math.sin(k * 0.8) * 0.2, -0.1, 0, 0, (k - 2) * -0.25)); }
      else S.push(cyl(0.7, 0.62, 0.45, 10, acc, 0, 3.75, 0), cone(0.35, 0.6, 4, acc, 0, 4.25, 0, 0, Math.PI / 4, 0));
      G.push(box(0.22, 0.1, 0.06, "#FFFFFF", -0.25, 3.12, 0.58), box(0.22, 0.1, 0.06, "#FFFFFF", 0.25, 3.12, 0.58));
      h = 4.4; break;
    }
    case "brazier": {
      S.push(cyl(0.5, 0.65, 0.3, 8, trim, 0, 0.15, 0), cyl(0.16, 0.22, 1.5, 8, dark, 0, 1.0, 0), lathe([[0.15, 0], [0.75, 0.25], [0.9, 0.55], [0.82, 0.6], [0.6, 0.35], [0.1, 0.3]], lite ? 8 : 12, acc, 0, 1.7, 0));
      for (let k = 0; k < 3; k++) S.push(box(0.08, 0.6, 0.08, dark, Math.cos(k * 2.1) * 0.5, 1.5, Math.sin(k * 2.1) * 0.5, Math.sin(k * 2.1) * 0.5, 0, -Math.cos(k * 2.1) * 0.5));
      flame(G, 0, 2.1, 0, 1.2, w.id === "necro" ? "#3AFF6A" : w.id === "crystal" ? "#C83AFF" : undefined);
      h = 3.4; break;
    }
    case "banner": {
      const c = variant ? acc : shade(base, 0.6), c2 = variant ? shade(base, 0.6) : acc;
      S.push(cyl(0.08, 0.1, 5.2, 6, dark, 0, 2.6, 0), box(1.8, 0.1, 0.1, dark, 0, 5.0, 0.1), sphere(0.16, acc, 0, 5.3, 0));
      S.push(box(1.5, 3.2, 0.04, c, 0, 3.3, 0.14), box(1.5, 0.3, 0.05, c2, 0, 4.7, 0.15), cone(0.75, 0.6, 3, c, 0, 1.4, 0.14, Math.PI, 0, 0), torus(0.38, 0.07, c2, 0, 3.5, 0.17, 0, 0, 0, 14));
      h = 5.4; break;
    }
    case "arch": {
      spans = true; hasBase = false;
      for (const sx of [-1, 1]) S.push(rbox(0.9, 5.4, 0.9, 0.12, base, sx * 3.75, 2.7, 0), rbox(1.2, 0.4, 1.2, 0.08, trim, sx * 3.75, 0.2, 0), rbox(1.15, 0.4, 1.15, 0.08, trim, sx * 3.75, 5.3, 0));
      S.push(rbox(9.0, 0.9, 1.1, 0.12, trim, 0, 6.0, 0), rbox(8.4, 0.35, 1.0, 0.08, shade(trim, 1.2), 0, 5.45, 0), rbox(1.1, 1.3, 1.25, 0.12, base, 0, 6.25, 0));
      if (variant) for (let k = -3; k <= 3; k++) S.push(cone(0.18, 0.6, 4, acc, k * 1.2, 6.7, 0));
      G.push(torus(0.36, 0.07, acc, 0, 6.25, 0.64, 0, 0, 0, 14), sphere(0.13, acc, 0, 6.25, 0.64));
      if (w.id === "jungle" || w.id === "atlantis") for (let k = 0; k < 6; k++) S.push(box(0.12, 1 + r() * 1.6, 0.12, moss, -3.5 + r() * 7, 5.0, 0.55));
      h = 7; break;
    }
    case "gate": {
      // a torii gate over the path
      spans = true; hasBase = false;
      const red = "#D8402A";
      for (const sx of [-1, 1]) S.push(cyl(0.34, 0.4, 6.2, 10, red, sx * 3.8, 3.1, 0), cyl(0.5, 0.5, 0.5, 10, "#1A1A1A", sx * 3.8, 0.25, 0));
      S.push(box(10.2, 0.5, 0.7, "#1A1A1A", 0, 6.55, 0), box(9.6, 0.42, 0.62, red, 0, 6.1, 0), box(8.6, 0.32, 0.4, red, 0, 5.0, 0), box(0.4, 1.1, 0.42, red, 0, 5.55, 0));
      for (const sx of [-1, 1]) S.push(box(1.2, 0.35, 0.72, "#1A1A1A", sx * 5.0, 6.75, 0, 0, 0, sx * 0.18));
      G.push(box(0.5, 0.7, 0.1, "#FFD23A", 0, 5.55, 0.25));
      h = 7; break;
    }
    case "pine": {
      const snow = w.id === "frost", hh = 4 + r() * 2.5;
      S.push(cyl(0.18, 0.28, hh * 0.4, 6, "#5A3A22", 0, hh * 0.2, 0));
      for (let k = 0; k < 4; k++) { const y = hh * 0.3 + k * hh * 0.18, rr = 1.6 - k * 0.32; S.push(cone(rr, hh * 0.36, lite ? 6 : 8, k % 2 ? leaf : shade(leaf, 1.12), 0, y + hh * 0.16, 0)); if (snow) S.push(cone(rr * 0.75, hh * 0.18, lite ? 6 : 8, "#F4F8FF", 0, y + hh * 0.26, 0)); }
      h = hh + 1; break;
    }
    case "palm": {
      const n = 6, lean = 0.12 + r() * 0.12;
      let x = 0, y = 0;
      for (let k = 0; k < n; k++) { S.push(cyl(0.2 - k * 0.012, 0.24 - k * 0.012, 0.95, 7, k % 2 ? "#8A6A42" : "#7A5A36", x, y + 0.45, 0, 0, 0, -lean * (1 + k * 0.2))); x += Math.sin(lean * (1 + k * 0.2)) * 0.95; y += Math.cos(lean * (1 + k * 0.2)) * 0.95; }
      for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; S.push(box(0.5, 0.05, 2.4, k % 2 ? leaf : shade(leaf, 1.15), x + Math.cos(a) * 1.0, y - 0.2, Math.sin(a) * 1.0, 0.45, -a + Math.PI / 2, 0)); }
      S.push(sphere(0.16, "#6A4A22", x + 0.2, y - 0.2, 0.1), sphere(0.16, "#6A4A22", x - 0.15, y - 0.25, -0.12));
      h = y + 1; break;
    }
    case "fern": {
      for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2 + r(); S.push(box(0.35, 0.05, 1.6, k % 2 ? leaf : shade(leaf, 1.2), Math.cos(a) * 0.6, 0.5, Math.sin(a) * 0.6, -0.6, -a + Math.PI / 2, 0)); }
      S.push(blob(0.4, shade(leaf, 0.8), 0, 0.2, 0, 1, 0.6, 1, 0));
      h = 1.2; break;
    }
    case "totem": {
      const cs = [w.foes.body, acc, shade(base, 0.8), w.foes.trim];
      for (let k = 0; k < 4; k++) { S.push(rbox(1.0 - k * 0.06, 0.95, 1.0 - k * 0.06, 0.1, cs[k % 4], 0, 0.5 + k * 0.95, 0), box(0.5, 0.15, 0.1, "#1A1414", 0, 0.35 + k * 0.95, 0.5)); G.push(box(0.16, 0.1, 0.06, acc, -0.2, 0.62 + k * 0.95, 0.5), box(0.16, 0.1, 0.06, acc, 0.2, 0.62 + k * 0.95, 0.5)); }
      for (const sx of [-1, 1]) S.push(box(0.9, 0.15, 0.5, acc, sx * 0.85, 3.2, 0, 0, 0, sx * 0.4));
      S.push(cone(0.5, 0.8, 4, acc, 0, 4.4, 0, 0, Math.PI / 4, 0));
      h = 4.8; break;
    }
    case "falls": case "lavafall": {
      hasBase = false;
      const lava = kind === "lavafall", wc = lava ? "#FF7A2A" : w.id === "frost" ? "#DCF2FF" : "#BFF2FF", rc = lava ? "#2A1A1A" : shade(trim, 0.9);
      S.push(rbox(7, 44, 5, 1.2, rc, 0, -16, -2.5), rbox(8, 3, 6, 1.0, shade(rc, 1.2), 0, 6.5, -2.3), blob(2.4, lava ? "#3A2A2A" : leaf, 2.5, 8, -2, 1, 0.5, 1, 0), blob(2.0, lava ? "#3A2A2A" : leaf, -2.5, 8, -2.2, 1, 0.5, 1, 0));
      G.push(box(3.2, 44, 0.1, wc, 0, -14, 0.1), box(2.2, 44, 0.12, shade(wc, 1.2), 0.3, -14, 0.16), blob(2.4, lava ? "#FFC23A" : "#FFFFFF", 0, -33, 0.8, 1.4, 0.6, 1, 0));
      h = 9; break;
    }
    case "icespike": {
      for (let k = 0; k < 5; k++) { const hh = 2 + r() * 3.5; S.push(cone(0.45 + r() * 0.3, hh, 6, k % 2 ? "#BFE6FF" : "#E8F6FF", (r() - 0.5) * 1.8, hh / 2, (r() - 0.5) * 1.8, (r() - 0.5) * 0.4, 0, (r() - 0.5) * 0.4)); }
      G.push(cone(0.3, 2.6, 6, "#7AF2FF", 0.2, 1.3, 0.1));
      h = 5; break;
    }
    case "obelisk": {
      S.push(rbox(1.8, 0.6, 1.8, 0.08, trim, 0, 0.3, 0), place4(cyl(0.55, 0.85, 6.5, 4, base, 0, 3.85, 0)), cone(0.62, 1.0, 4, acc, 0, 7.6, 0, 0, Math.PI / 4, 0));
      G.push(box(0.3, 2.6, 0.06, acc, 0, 3.8, 0.75), box(0.12, 0.3, 0.08, acc, 0, 5.4, 0.68));
      h = 8.1; break;
    }
    case "urn": {
      S.push(lathe([[0, 0], [0.45, 0.05], [0.6, 0.4], [0.75, 0.9], [0.55, 1.35], [0.32, 1.55], [0.42, 1.75], [0, 1.75]], lite ? 8 : 14, variant ? acc : base, 0, 0, 0));
      for (const sx of [-1, 1]) S.push(torus(0.2, 0.05, trim, sx * 0.65, 1.2, 0, 0, Math.PI / 2, 0, 10));
      S.push(torus(0.68, 0.05, trim, 0, 0.9, 0, Math.PI / 2, 0, 0, 16));
      if (variant) for (let k = 0; k < 4; k++) S.push(sphere(0.16, "#FFD23A", (r() - 0.5) * 0.4, 1.7 + k * 0.08, (r() - 0.5) * 0.4, 1, 0.4, 1, 6));
      h = 2; break;
    }
    case "spike": {
      for (let k = 0; k < 6; k++) { const hh = 1.5 + r() * 3; const x = (r() - 0.5) * 2, z = (r() - 0.5) * 2; S.push(cone(0.35 + r() * 0.25, hh, 5, k % 2 ? "#2A2228" : "#3A2E34", x, hh / 2, z, (r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3)); G.push(cone(0.1, 0.4, 5, acc, x, hh - 0.1, z)); }
      h = 4.5; break;
    }
    case "lantern": {
      const col = w.id === "necro" ? "#8AFF8A" : w.id === "blossom" ? "#FF7A4A" : w.id === "frost" ? "#AAE8FF" : "#FFC23A";
      S.push(cyl(0.1, 0.14, 3.2, 6, dark, 0, 1.6, 0), box(0.9, 0.08, 0.08, dark, 0.35, 3.15, 0));
      if (w.id === "blossom" || w.id === "lagoon") { S.push(cyl(0.05, 0.05, 0.5, 4, dark, 0.7, 2.9, 0)); G.push(sphere(0.42, col, 0.7, 2.4, 0, 1, 1.25, 1, 10)); S.push(cyl(0.3, 0.3, 0.08, 10, "#1A1A1A", 0.7, 2.92, 0), cyl(0.3, 0.3, 0.08, 10, "#1A1A1A", 0.7, 1.88, 0)); }
      else { S.push(box(0.55, 0.08, 0.55, dark, 0.7, 2.75, 0), box(0.55, 0.08, 0.55, dark, 0.7, 2.05, 0), cone(0.4, 0.3, 4, dark, 0.7, 2.95, 0, 0, Math.PI / 4, 0)); G.push(box(0.4, 0.6, 0.4, col, 0.7, 2.4, 0)); }
      h = 3.4; break;
    }
    case "lotus": {
      S.push(cyl(1.6, 1.6, 0.12, 14, "#4E9E6A", 0, 0.06, 0));
      for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; S.push(blob(0.5, k % 2 ? "#FFB8D2" : "#FF8ABA", Math.cos(a) * 0.55, 0.45, Math.sin(a) * 0.55, 0.6, 0.35, 1.3, 1)); }
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + 0.3; S.push(blob(0.4, "#FFE0EA", Math.cos(a) * 0.3, 0.75, Math.sin(a) * 0.3, 0.55, 0.4, 1.1, 1)); }
      G.push(sphere(0.28, "#FFF2A2", 0, 0.85, 0));
      h = 1.3; break;
    }
    case "tomb": {
      S.push(rbox(2.6, 2.4, 2.2, 0.08, shade(base, 0.9), 0, 1.2, 0), cone(1.95, 1.2, 4, dark, 0, 3.0, 0, 0, Math.PI / 4, 0), box(1.0, 1.6, 0.1, "#141420", 0, 0.9, 1.1), box(0.16, 1.1, 0.16, dark, 0, 4.0, 0), box(0.7, 0.16, 0.16, dark, 0, 4.15, 0));
      G.push(box(0.5, 0.18, 0.06, acc, 0, 2.0, 1.12));
      h = 4.4; break;
    }
    case "deadtree": {
      S.push(cyl(0.18, 0.4, 3.2, 6, "#3A2E2A", 0, 1.6, 0, 0, 0, 0.08));
      for (let k = 0; k < 5; k++) { const a = r() * 6.28, y = 1.8 + r() * 1.6; S.push(cyl(0.05, 0.12, 1.6, 5, "#3A2E2A", Math.cos(a) * 0.6, y + 0.5, Math.sin(a) * 0.6, Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8)); }
      h = 4; break;
    }
    case "crystal": {
      const cs = [acc, P.moss, "#FFFFFF"];
      for (let k = 0; k < 6; k++) { const hh = 1.2 + r() * 3.2, x = (r() - 0.5) * 1.8, z = (r() - 0.5) * 1.8, rx = (r() - 0.5) * 0.6, rz = (r() - 0.5) * 0.6; G.push(place2(merge([cyl(0.3, 0.32, hh, 6, cs[k % 3], 0, hh / 2, 0), cone(0.3, 0.6, 6, shade(cs[k % 3], 1.2), 0, hh + 0.3, 0)]), x, 0, z, rx, k, rz)); }
      S.push(blob(1.1, shade(trim, 0.9), 0, 0, 0, 1.2, 0.5, 1.2, 0));
      h = 4.4; break;
    }
    case "mushroom": {
      const cc = variant ? "#FF5AC8" : "#5AC8FF";
      S.push(cyl(0.22, 0.32, 2.2, 8, "#E8E0F2", 0, 1.1, 0));
      G.push(place2(new THREE.SphereGeometry(1.1, lite ? 10 : 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, 2.1, 0, 0, 0, 0, cc));
      for (let k = 0; k < 6; k++) { const a = k * 1.05; S.push(sphere(0.14, "#FFFFFF", Math.cos(a) * 0.75, 2.6, Math.sin(a) * 0.75, 1, 0.6, 1, 6)); }
      h = 3.2; break;
    }
    case "rod": {
      S.push(rbox(1.4, 0.5, 1.4, 0.06, trim, 0, 0.25, 0));
      for (const [x, z] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) S.push(cyl(0.06, 0.08, 6.4, 5, "#5A5A66", x * 0.4, 3.5, z * 0.4, z * 0.12, 0, -x * 0.12));
      for (let k = 0; k < 5; k++) S.push(torus(0.42 - k * 0.06, 0.04, "#7A7A86", 0, 1.4 + k * 1.1, 0, Math.PI / 2, 0, 0, 10));
      G.push(sphere(0.35, "#FFE27A", 0, 6.9, 0), cone(0.04, 1.4, 4, "#FFFFFF", 0, 7.7, 0));
      h = 8.4; break;
    }
    case "gargoyle": {
      S.push(rbox(1.3, 1.6, 1.3, 0.06, trim, 0, 0.8, 0), blob(0.6, shade(base, 0.8), 0, 2.2, 0, 1, 1.1, 1, 1), blob(0.42, shade(base, 0.8), 0, 3.0, 0.25, 1, 0.9, 1.1, 1));
      for (const sx of [-1, 1]) S.push(box(1.3, 0.08, 0.8, dark, sx * 0.85, 2.6, -0.2, 0, sx * 0.3, sx * 0.5), cone(0.08, 0.4, 4, dark, sx * 0.22, 3.4, 0.15, 0, 0, sx * -0.4));
      G.push(sphere(0.07, acc, -0.15, 3.05, 0.6), sphere(0.07, acc, 0.15, 3.05, 0.6));
      h = 3.6; break;
    }
    case "sakura": {
      S.push(cyl(0.22, 0.38, 2.6, 7, "#5A3A32", 0, 1.3, 0, 0, 0, 0.1));
      for (let k = 0; k < 3; k++) S.push(cyl(0.08, 0.15, 1.6, 5, "#5A3A32", Math.cos(k * 2.1) * 0.5, 2.8, Math.sin(k * 2.1) * 0.5, Math.sin(k * 2.1) * 0.7, 0, -Math.cos(k * 2.1) * 0.7));
      for (let k = 0; k < 8; k++) S.push(blob(0.9 + r() * 0.5, k % 3 === 0 ? "#FFE0EA" : k % 3 === 1 ? "#FFB8D2" : "#FF9AC0", (r() - 0.5) * 2.6, 3.2 + r() * 1.2, (r() - 0.5) * 2.6, 1, 0.75, 1, 1));
      h = 5; break;
    }
    case "coral": {
      const cs = ["#FF7A8A", "#FFB03A", "#B07AFF", "#3CF2CA"];
      for (let k = 0; k < 7; k++) { const a = r() * 6.28, hh = 0.8 + r() * 2.2, c = cs[k % 4]; S.push(cyl(0.12, 0.2, hh, 6, c, Math.cos(a) * 0.5, hh / 2, Math.sin(a) * 0.5, Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4)); G.push(sphere(0.2, shade(c, 1.3), Math.cos(a) * (0.5 + hh * 0.35), hh, Math.sin(a) * (0.5 + hh * 0.35), 1, 1, 1, 6)); }
      S.push(blob(0.9, "#E87A8A", 0, 0.2, 0, 1.3, 0.5, 1.3, 1));
      h = 3; break;
    }
    case "kelp": {
      for (let s = 0; s < 4; s++) { const x = (r() - 0.5) * 1.6, z = (r() - 0.5) * 1.6, n = 6 + Math.floor(r() * 4); for (let k = 0; k < n; k++) S.push(box(0.36, 0.95, 0.06, k % 2 ? "#3A8E4A" : "#4EAE5A", x + Math.sin(k * 0.8 + s) * 0.25, 0.5 + k * 0.9, z, 0, s, Math.sin(k * 0.8 + s) * 0.3)); }
      h = 7; break;
    }
    case "shell": {
      S.push(place2(new THREE.ConeGeometry(1.1, 2.4, lite ? 8 : 12, 1, true), 0, 1.1, 0, 0.3, 0, 0.9, "#F2E2D8"));
      for (let k = 0; k < 4; k++) S.push(torus(0.95 - k * 0.2, 0.12, k % 2 ? "#E8C8B8" : "#FFE8E0", 0.5 - k * 0.3, 0.8 + k * 0.28, 0, 0.3, 0, 0.9, 12));
      G.push(sphere(0.25, "#FFFFFF", -0.4, 0.5, 0.6));
      h = 2.4; break;
    }
    case "sundisc": {
      S.push(rbox(1.6, 1.0, 1.6, 0.08, trim, 0, 0.5, 0), cyl(0.25, 0.3, 2.6, 8, acc, 0, 2.3, 0), cyl(1.3, 1.3, 0.25, lite ? 14 : 22, "#E8B83A", 0, 4.6, 0, Math.PI / 2, 0, 0));
      for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; S.push(box(0.2, 0.7, 0.12, "#F2C84A", Math.cos(a) * 1.6, 4.6 + Math.sin(a) * 1.6, 0, 0, 0, a - Math.PI / 2)); }
      G.push(cyl(0.7, 0.7, 0.3, lite ? 12 : 18, "#FFF6C8", 0, 4.6, 0.04, Math.PI / 2, 0, 0));
      h = 6.4; break;
    }
    case "cactus": {
      const c = "#5E8E3A";
      S.push(capsule(0.38, 2.6, c, 0, 1.7, 0), capsule(0.24, 0.9, c, -0.72, 1.9, 0, 0, 0, 0), capsule(0.24, 0.5, c, -0.45, 1.4, 0, 0, 0, Math.PI / 2), capsule(0.22, 0.8, c, 0.7, 2.4, 0), capsule(0.22, 0.4, c, 0.45, 1.95, 0, 0, 0, Math.PI / 2));
      S.push(sphere(0.18, "#FF7AB8", 0, 3.4, 0, 1, 0.6, 1, 6));
      h = 3.6; break;
    }
    case "island": {
      hasBase = false;
      S.push(cone(2.2, 4.5, lite ? 7 : 9, shade(trim, 0.9), 0, -2.2, 0, Math.PI, 0, 0), cyl(2.3, 2.2, 0.6, lite ? 9 : 12, w.id === "dunes" || w.id === "sun" ? base : leaf, 0, 0.1, 0));
      S.push(cyl(0.12, 0.18, 1.4, 6, "#5A3A22", 0.5, 1.0, 0), blob(0.9, leaf, 0.5, 2.0, 0, 1, 0.9, 1, 1), rbox(0.9, 1.0, 0.9, 0.1, base, -0.9, 0.9, 0.4));
      h = 3; break;
    }
    case "bamboo": {
      for (let k = 0; k < 6; k++) { const x = (r() - 0.5) * 1.6, z = (r() - 0.5) * 1.6, hh = 4 + r() * 3; for (let s = 0; s < 5; s++) S.push(cyl(0.11, 0.12, hh / 5 - 0.05, 6, s % 2 ? "#7AAE4A" : "#8ABE5A", x, s * hh / 5 + hh / 10, z)); S.push(box(0.5, 0.03, 0.14, leaf, x + 0.25, hh * 0.85, z, 0, k, 0.4)); }
      h = 7; break;
    }
  }
  return { solid: merge(S), glow: G.length ? merge(G) : null, spans, base: hasBase, h };
}
/** a square obelisk shaft (a 4-sided cylinder turned 45°) */
function place4(g: THREE.BufferGeometry) { g.rotateY(Math.PI / 4); return g; }
/** paint (if a colour is given) and place a raw geometry */
function place2(g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, col?: string) {
  let out = g;
  if (col) {
    const ng = g.index ? g.toNonIndexed() : g; if (ng !== g) g.dispose(); ng.deleteAttribute("uv");
    const c = new THREE.Color(col), n = ng.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    ng.setAttribute("color", new THREE.BufferAttribute(a, 3)); out = ng;
  }
  out.rotateX(rx); out.rotateY(ry); out.rotateZ(rz); out.translate(x, y, z);
  return out;
}

/** the rock pillar a prop stands on beside the path: a cap of the world's stone over a tapering column into the void */
export function outcrop(w: WorldDef, lite: boolean, top: number, rad = 1.6): THREE.BufferGeometry {
  const P = w.path, rock = shade(P.trim, 1.05);
  const seg = lite ? 6 : 8;
  return merge([
    cyl(rad, rad * 0.92, 0.6, seg, P.base, 0, top - 0.3, 0),
    cyl(rad * 0.98, rad * 0.62, 7, seg, rock, 0, top - 4.1, 0),
    cyl(rad * 0.62, rad * 0.32, 22, seg, shade(rock, 0.85), 0, top - 18.6, 0),
    ...(w.id === "jungle" || w.id === "summit" ? [blob(rad * 0.5, P.moss, rad * 0.6, top - 0.5, 0.2, 1, 0.5, 1, 0)] : []),
    ...(w.id === "frost" ? [blob(rad * 0.9, "#F4F8FF", 0, top + 0.02, 0, 1, 0.18, 1, 0)] : []),
  ]);
}
