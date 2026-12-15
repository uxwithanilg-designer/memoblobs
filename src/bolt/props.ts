// Featherbolt Wars: the scenery models of the twelve lands — trees (oaks, pines, palms, willows, cherry trees, autumn
// maples, bare dead trees, cloud trees), bushes, ferns, flowers, mushrooms, rocks and snowy rocks, cacti, skulls, rock
// arches, tumbleweeds, temple ruins, snowmen, crystals and geodes, logs, shells, barrels, anchors and crates, basalt
// columns and lava vents, pumpkins and hay bales, windmills, reeds, lanterns, stilt shacks, bamboo, shrine gates,
// stalagmites, balloons and kites, spikes, banners and chains — and the big landmarks behind the battle (a barn, a
// shipwreck, a lighthouse, a pagoda, a forge, a watchtower, a giant crystal, a floating island, a temple). Each is one
// vertex-coloured geometry with its base at y = 0; uv.x carries how much a part sways in the wind, so leaves move and
// trunks don't. Glowing bits (lanterns, crystals, lava) come back as points for the glow sprites.
import * as THREE from "three";
import { merge } from "./kit";
import { box, cap, cone, cyl, rod, shade, sph, tor, V } from "./models";
import type { Land } from "./data";

type G = THREE.BufferGeometry;
export interface Glow { x: number; y: number; z: number; col: string; size: number }
export interface PropOut { g: G; h: number; glows: Glow[]; spin?: { g: G; x: number; y: number; z: number; axis: "x" | "z" } }

function mark(g: G, leaf: number): G { const n = g.attributes.position.count, uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) uv[i * 2] = leaf; g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); return g; }
/** merge parts; leafy parts sway more the higher they are */
function done(rigid: G[], leafy: G[], h: number, glows: Glow[] = [], spin?: PropOut["spin"]): PropOut {
  const parts = [...rigid.map((g) => mark(g, 0)), ...leafy.map((g) => mark(g, 1))];
  const g = merge(parts); const p = g.attributes.position, uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) uv.setX(i, uv.getX(i) * Math.max(0, Math.min(1, p.getY(i) / Math.max(1, h))));
  return { g, h, glows, spin };
}
const ico = (r: number, col: string, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, detail = 0): G => {
  const g = new THREE.IcosahedronGeometry(r, detail); g.scale(sx, sy, sz); g.translate(x, y, z);
  const n = g.attributes.position.count, c = new Float32Array(n * 3), cc = new THREE.Color(col);
  for (let i = 0; i < n; i++) { const k = 0.86 + ((i * 7919) % 13) / 13 * 0.26; c[i * 3] = cc.r * k; c[i * 3 + 1] = cc.g * k; c[i * 3 + 2] = cc.b * k; }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3)); return g;
};
/** a triangular prism (a gable roof) w wide, h tall, d deep, its base at y */
function prism(w: number, h: number, d: number, col: string, x: number, y: number, z: number): G {
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.lineTo(-w / 2, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(x, y, z - d / 2);
  const q = g.toNonIndexed(), n = q.attributes.position.count, c = new Float32Array(n * 3), cc = new THREE.Color(col);
  for (let i = 0; i < n; i++) { c[i * 3] = cc.r; c[i * 3 + 1] = cc.g; c[i * 3 + 2] = cc.b; }
  q.setAttribute("color", new THREE.BufferAttribute(c, 3)); return q;
}
const pickc = (r: () => number, a: string[]) => a[Math.floor(r() * a.length) % a.length];

export function propGeo(kind: string, land: Land, r: () => number, night: boolean): PropOut {
  const LEAF = shade(land.ridges[0], -0.05), TRUNK = "#6A4A2E", ROCK = land.rock;
  switch (kind) {
    case "oak": case "autumntree": case "cloudtree": case "sakura": {
      const h = 3.6 + r() * 2.6, s = 0.8 + r() * 0.5;
      const leaf = kind === "autumntree" ? pickc(r, ["#E8742A", "#D8502A", "#F2B23A", "#C8402A"]) : kind === "cloudtree" ? pickc(r, ["#FFFFFF", "#FFE8F4", "#E8F4FF"]) : kind === "sakura" ? pickc(r, ["#FFB8D8", "#FFC8E0", "#F8A0C8"]) : pickc(r, [LEAF, shade(LEAF, 0.08), "#4A9A3A"]);
      const trunk = kind === "sakura" ? "#4A2E2A" : kind === "cloudtree" ? "#E8E0F0" : TRUNK;
      const rig = [cyl(0.32 * s, 0.2 * s, h * 0.6, trunk, 0, h * 0.3, 0, 0, 0, 0, 8), rod(V(0, h * 0.45, 0), V(0.9 * s, h * 0.68, 0.2), 0.12 * s, trunk), rod(V(0, h * 0.4, 0), V(-0.8 * s, h * 0.62, -0.3), 0.11 * s, trunk)];
      const lf: G[] = [];
      const n = 4 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + r(); lf.push(ico((1.1 + r() * 0.7) * s, shade(leaf, (r() - 0.5) * 0.12), Math.cos(a) * 1.1 * s, h * 0.72 + r() * 0.9 * s, Math.sin(a) * 0.9 * s, 1, 0.85, 1, 1)); }
      lf.push(ico(1.5 * s, shade(leaf, 0.06), 0, h * 0.95, 0, 1, 0.8, 1, 1));
      return done(rig, lf, h + 1.5 * s);
    }
    case "pine": {
      const h = 4 + r() * 3.5, snow = land.id === "frost";
      const rig = [cyl(0.26, 0.18, h * 0.3, TRUNK, 0, h * 0.15, 0, 0, 0, 0, 6)], lf: G[] = [];
      for (let i = 0; i < 4; i++) { const y = h * (0.25 + i * 0.19), rr = (1.6 - i * 0.32) * (h / 6); lf.push(cone(rr, h * 0.32, "#2A6A4A", 0, y + h * 0.12, 0, 0, r(), 0, 8)); if (snow) lf.push(cone(rr * 0.78, h * 0.12, "#F4FAFF", 0, y + h * 0.24, 0, 0, r(), 0, 8)); }
      return done(rig, lf, h);
    }
    case "palm": {
      const h = 4.5 + r() * 2.5, lean = (r() - 0.5) * 0.8; const rig: G[] = [], lf: G[] = [];
      let x = 0, y = 0; for (let i = 0; i < 6; i++) { const nx = x + lean * 0.35 + lean * i * 0.05, ny = y + h / 6; rig.push(rod(V(x, y, 0), V(nx, ny, 0), 0.22 - i * 0.015, i % 2 ? "#9A7A4A" : "#8A6A3A", 7)); x = nx; y = ny; }
      for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; lf.push(rod(V(x, y, 0), V(x + Math.cos(a) * 2.2, y - 0.6, Math.sin(a) * 2.2), 0.05, "#3A8A3A"), sph(1.15, i % 2 ? "#4AA84A" : "#3A9A3A", x + Math.cos(a) * 1.15, y - 0.15, Math.sin(a) * 1.15, 1, 0.12, 0.38, 8).rotateY(0)); }
      rig.push(sph(0.2, "#6A4A2A", x + 0.2, y - 0.25, 0.1, 1, 1, 1, 6), sph(0.2, "#6A4A2A", x - 0.15, y - 0.3, -0.1, 1, 1, 1, 6));
      return done(rig, lf, h);
    }
    case "willow": {
      const h = 4.5 + r() * 2; const rig = [cyl(0.4, 0.28, h * 0.65, "#3A3A2A", 0, h * 0.32, 0, 0, 0, 0.1, 8)], lf: G[] = [sph(2, "#3A6A4A", 0, h * 0.82, 0, 1.1, 0.6, 1, 10)];
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; lf.push(sph(0.5, i % 2 ? "#4A7A5A" : "#3A6A4A", Math.cos(a) * 1.8, h * 0.5, Math.sin(a) * 1.6, 0.4, 2.2, 0.4, 6)); }
      return done(rig, lf, h);
    }
    case "deadtree": {
      const h = 3.5 + r() * 2.5, c = land.id === "citadel" || land.id === "crater" ? "#2A2024" : "#5A4A3A"; const rig = [cyl(0.3, 0.16, h, c, 0, h / 2, 0, 0, 0, 0, 6)];
      for (let i = 0; i < 5; i++) { const y = h * (0.4 + i * 0.12), a = r() * 6.28, l = 1.2 + r(); rig.push(rod(V(0, y, 0), V(Math.cos(a) * l, y + 0.6 + r() * 0.6, Math.sin(a) * l * 0.6), 0.07, c, 4)); }
      return done(rig, [], h);
    }
    case "bush": case "fern": {
      const lf: G[] = [], c = kind === "fern" ? "#2A8A3A" : shade(LEAF, 0.04);
      if (kind === "fern") for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; lf.push(sph(0.9, i % 2 ? c : shade(c, 0.08), Math.cos(a) * 0.7, 0.45, Math.sin(a) * 0.7, 1, 0.12, 0.3, 8)); }
      else for (let i = 0; i < 4; i++) lf.push(ico(0.55 + r() * 0.35, shade(c, (r() - 0.5) * 0.1), (r() - 0.5) * 1.2, 0.45 + r() * 0.2, (r() - 0.5) * 0.8, 1, 0.8, 1, 1));
      if (kind === "bush" && r() < 0.5) for (let i = 0; i < 5; i++) lf.push(sph(0.08, pickc(r, ["#FF5A6A", "#FFE07A", "#FFFFFF"]), (r() - 0.5) * 1.2, 0.6 + r() * 0.4, 0.5 + r() * 0.2, 1, 1, 1, 5));
      return done([], lf, 1.2);
    }
    case "flower": {
      const lf: G[] = [], n = 3 + Math.floor(r() * 4), cols = land.id === "cloud" ? ["#FFB8E8", "#B8E0FF", "#FFFFFF"] : ["#FF6A8A", "#FFD23A", "#FFFFFF", "#B88AFF", "#FF9A3A"];
      for (let i = 0; i < n; i++) { const x = (r() - 0.5) * 1.4, z = (r() - 0.5) * 1, h = 0.35 + r() * 0.4, c = pickc(r, cols); lf.push(cyl(0.02, 0.02, h, "#3A8A3A", x, h / 2, z, 0, 0, 0, 4)); for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; lf.push(sph(0.07, c, x + Math.cos(a) * 0.08, h, z + Math.sin(a) * 0.08, 1, 0.5, 1, 5)); } lf.push(sph(0.05, "#FFC83A", x, h + 0.02, z, 1, 1, 1, 5)); }
      return done([], lf, 0.8);
    }
    case "mushroom": {
      const glow = land.id === "bog" || land.id === "crystal" || night, capc = land.id === "bog" ? "#3AE8C8" : land.id === "crystal" ? "#B86AFF" : land.id === "autumn" ? "#C85A2A" : "#E83A3A";
      const rig: G[] = [], gl: Glow[] = [];
      const n = 1 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) { const s = 0.5 + r() * 0.7, x = (r() - 0.5) * 1.2, z = (r() - 0.5) * 0.6; rig.push(cyl(0.12 * s, 0.16 * s, 0.6 * s, "#F2E8D8", x, 0.3 * s, z, 0, 0, 0, 6), sph(0.42 * s, capc, x, 0.62 * s, z, 1, 0.55, 1, 10)); for (let k = 0; k < 3; k++) rig.push(sph(0.06 * s, "#FFFFFF", x + (k - 1) * 0.16 * s, 0.8 * s, z + 0.25 * s, 1, 0.6, 1, 5)); if (glow) gl.push({ x, y: 0.7 * s, z, col: capc, size: 1.4 * s }); }
      return done(rig, [], 1, gl);
    }
    case "rock": case "snowrock": case "basalt": case "geode": {
      const rig: G[] = [], gl: Glow[] = [];
      if (kind === "basalt") { for (let i = 0; i < 6; i++) { const h = 0.8 + r() * 2.2; rig.push(cyl(0.38, 0.38, h, i % 2 ? "#2A2428" : "#3A3034", (i % 3) * 0.66 - 0.6, h / 2, Math.floor(i / 3) * 0.6 - 0.3, 0, 0, 0, 6)); } return done(rig, [], 3); }
      const s = 0.6 + r() * 1.2;
      rig.push(ico(s, ROCK, 0, s * 0.45, 0, 1.2, 0.8, 1, 0), ico(s * 0.6, shade(ROCK, -0.06), s * 0.9, s * 0.25, 0.3, 1, 0.8, 1, 0));
      if (kind === "snowrock") rig.push(sph(s * 0.95, "#F4FAFF", 0, s * 0.72, 0, 1.15, 0.35, 0.95, 10));
      else if (land.id === "meadow" || land.id === "jungle" || land.id === "bog") rig.push(sph(s * 0.7, "#5AA84A", -0.1, s * 0.78, 0, 1, 0.25, 0.9, 8));
      if (kind === "geode") { for (let i = 0; i < 5; i++) rig.push(cone(0.18, 0.7, "#C88AFF", (i - 2) * 0.22, s * 0.8, 0.4, 0.3, 0, (i - 2) * 0.3, 6)); gl.push({ x: 0, y: s, z: 0.5, col: "#C88AFF", size: 2.2 }); }
      return done(rig, [], s * 1.4, gl);
    }
    case "cactus": {
      const h = 2.2 + r() * 1.8, c = "#4A9A4A"; const rig = [cap(0.32, h - 0.6, c, 0, h / 2, 0)];
      rig.push(cap(0.2, 0.6, c, 0.55, h * 0.45, 0, 0, 0, Math.PI / 2), cap(0.2, 0.7, c, 0.85, h * 0.6, 0), cap(0.18, 0.5, c, -0.5, h * 0.55, 0, 0, 0, Math.PI / 2), cap(0.18, 0.5, c, -0.72, h * 0.7, 0));
      if (r() < 0.5) rig.push(sph(0.12, "#FF6AA8", 0, h, 0, 1, 0.6, 1, 6));
      return done(rig, [], h);
    }
    case "skull": return done([sph(0.6, "#F2EAD8", 0, 0.4, 0, 1.2, 0.8, 0.9, 10), sph(0.15, "#2A2024", 0.45, 0.48, 0.3, 1, 1, 0.5, 6), sph(0.15, "#2A2024", 0.45, 0.48, -0.3, 1, 1, 0.5, 6), cone(0.12, 0.9, "#F2EAD8", -0.2, 0.75, 0.6, 0.8, 0, 0.4, 6), cone(0.12, 0.9, "#F2EAD8", -0.2, 0.75, -0.6, -0.8, 0, 0.4, 6)], [], 1);
    case "arch": {
      // a wind-carved sandstone arch: one smooth bevelled span, banded in layers, boulders at its feet
      const R = 2.6 + r() * 1.8, H = R * (0.85 + r() * 0.3), T = 1.0 + r() * 0.5, D = 1.4 + r() * 0.9, leg = H * 0.3;
      const sh = new THREE.Shape();
      sh.moveTo(-R - T, 0); sh.lineTo(-R - T * 1.15, leg); sh.absellipse(0, leg, R + T, H - leg + T, Math.PI, 0, true); sh.lineTo(R + T * 1.15, 0); sh.lineTo(R, 0); sh.lineTo(R, leg);
      sh.absellipse(0, leg, R, H - leg, 0, Math.PI, false); sh.lineTo(-R, 0); sh.lineTo(-R - T, 0);
      const ex = new THREE.ExtrudeGeometry(sh, { depth: D, bevelEnabled: true, bevelThickness: 0.3, bevelSize: 0.28, bevelSegments: 2, curveSegments: 22 });
      ex.translate(0, 0, -D / 2);
      const g = ex.toNonIndexed(); g.computeVertexNormals();
      const pos = g.attributes.position, col = new Float32Array(pos.count * 3), c0 = new THREE.Color(ROCK), c1 = new THREE.Color(shade(ROCK, 0.1)), c2 = new THREE.Color(shade(ROCK, -0.12)), tc = new THREE.Color(), ph = r() * 6;
      for (let i = 0; i < pos.count; i++) { const y = pos.getY(i), x = pos.getX(i), b = Math.sin(y * 2.4 + Math.sin(x * 0.5 + ph) * 0.7); tc.copy(c0).lerp(b > 0.45 ? c1 : b < -0.5 ? c2 : c0, 0.8).multiplyScalar(0.9 + (y / (H + T)) * 0.18); col[i * 3] = tc.r; col[i * 3 + 1] = tc.g; col[i * 3 + 2] = tc.b; }
      g.setAttribute("color", new THREE.BufferAttribute(col, 3));
      const rig: G[] = [g];
      for (let i = 0; i < 4; i++) rig.push(ico(0.35 + r() * 0.45, shade(ROCK, (r() - 0.5) * 0.15), (i < 2 ? -1 : 1) * (R + T * 0.5 + r() * 1.2), 0.2, (r() - 0.5) * 2.4, 1.2, 0.8, 1, 0));
      return done(rig, [], H + T);
    }
    case "tumble": return done([ico(0.5, "#B8905A", 0, 0.5, 0, 1, 1, 1, 1), ico(0.42, "#9A7A4A", 0.1, 0.55, 0.05, 1, 1, 1, 0)], [], 1);
    case "vine": {
      const h = 7 + r() * 3; const rig = [cyl(0.6, 0.45, h, "#5A4A2E", 0, h / 2, 0, 0, 0, 0, 8)], lf: G[] = [ico(2.6, "#2A7A3A", 0, h, 0, 1.3, 0.7, 1.1, 1), ico(1.8, "#3A8A4A", 1.6, h - 0.4, 0.5, 1, 0.7, 1, 1)];
      for (let i = 0; i < 8; i++) { const x = (r() - 0.5) * 4, z = (r() - 0.5) * 2, l = 2 + r() * 3; lf.push(cyl(0.04, 0.04, l, "#3A8A3A", x, h - 0.6 - l / 2, z, 0, 0, 0, 4), sph(0.12, "#4AA84A", x, h - 0.6 - l, z, 1, 1, 1, 5)); }
      return done(rig, lf, h);
    }
    case "temple": {
      const s = 1 + r() * 0.4, c = shade(ROCK, 0.05), moss = "#4A8A3A"; const rig: G[] = [];
      for (let i = 0; i < 4; i++) rig.push(box((4 - i) * 1.5 * s, 0.9 * s, (3 - i * 0.5) * 1.4 * s, i % 2 ? c : shade(c, -0.06), 0, (i + 0.5) * 0.9 * s, 0));
      rig.push(box(1.0 * s, 1.2 * s, 0.4 * s, "#2A2A2A", 0, 4.2 * s, 1.0 * s), sph(0.6 * s, moss, 1.5 * s, 1.8 * s, 1.2 * s, 1.4, 0.4, 1, 8), sph(0.5 * s, moss, -2 * s, 1.0 * s, 1.5 * s, 1.4, 0.4, 1, 8));
      return done(rig, [], 4.8 * s, [{ x: -0.25 * s, y: 4.3 * s, z: 1.25 * s, col: "#7AFFC8", size: 1.2 }, { x: 0.25 * s, y: 4.3 * s, z: 1.25 * s, col: "#7AFFC8", size: 1.2 }]);
    }
    case "snowman": return done([sph(0.7, "#F4FAFF", 0, 0.6, 0, 1, 0.9, 1, 12), sph(0.52, "#F4FAFF", 0, 1.45, 0, 1, 1, 1, 12), sph(0.38, "#F4FAFF", 0, 2.1, 0, 1, 1, 1, 10), cone(0.07, 0.4, "#FF8A2A", 0.4, 2.1, 0.1, 0, 0, -Math.PI / 2, 6), cyl(0.3, 0.3, 0.42, "#2A2A34", 0, 2.6, 0, 0, 0, 0, 10), cyl(0.45, 0.45, 0.05, "#2A2A34", 0, 2.4, 0, 0, 0, 0, 10), tor(0.42, 0.08, "#E83A3A", 0, 1.8, 0, Math.PI / 2, 0, 0), rod(V(0.3, 1.5, 0.3), V(1.0, 2.0, 0.6), 0.04, "#5A3A2A", 4), rod(V(-0.3, 1.5, 0.3), V(-1.0, 1.9, 0.5), 0.04, "#5A3A2A", 4)], [], 2.8);
    case "crystal": {
      const c = land.id === "frost" ? pickc(r, ["#BFF0FF", "#9AE0FF"]) : land.id === "crater" ? pickc(r, ["#FF8A3A", "#FFB03A"]) : pickc(r, ["#B86AFF", "#6AE8FF", "#FF6AD8"]);
      const rig: G[] = [], n = 3 + Math.floor(r() * 4), gl: Glow[] = [];
      for (let i = 0; i < n; i++) { const h = 0.8 + r() * 2.2, x = (r() - 0.5) * 1.4, z = (r() - 0.5) * 1, a = (r() - 0.5) * 0.7; rig.push(cyl(0.22, 0.22, h, c, x, h / 2, z, a * 0.5, 0, a, 6), cone(0.22, 0.5, shade(c, 0.12), x - Math.sin(a) * h * 0.5, h + 0.2, z, a * 0.5, 0, a, 6)); if (i < 2) gl.push({ x, y: h, z, col: c, size: 1.6 }); }
      return done(rig, [], 3, gl);
    }
    case "log": return done([cyl(0.4, 0.4, 2.6 + r(), "#7A5A3A", 0, 0.4, 0, 0, r(), Math.PI / 2, 10), cyl(0.36, 0.36, 0.04, "#C8A87A", 1.4, 0.4, 0, 0, 0, Math.PI / 2, 10)], land.id === "frost" ? [sph(0.5, "#F4FAFF", 0, 0.75, 0, 2.6, 0.3, 0.8, 8)] : [], 1);
    case "shell": return done([cone(0.5, 0.9, "#FFB8C8", 0, 0.35, 0, 0, 0, Math.PI / 2.4, 12), sph(0.42, "#FFE0E8", -0.3, 0.3, 0, 0.6, 1, 1, 8)], [], 0.8);
    case "barrel": return done([cyl(0.45, 0.45, 1.0, "#9A6A3A", 0, 0.5, 0, 0, 0, 0, 12), tor(0.47, 0.04, "#4A4A54", 0, 0.2, 0, Math.PI / 2, 0, 0), tor(0.47, 0.04, "#4A4A54", 0, 0.8, 0, Math.PI / 2, 0, 0), sph(0.48, "#8A5A2A", 0, 0.5, 0, 1, 0.9, 1, 12)], [], 1);
    case "anchor": return done([box(0.18, 2.2, 0.18, "#5A5A64", 0, 1.3, 0), tor(0.22, 0.06, "#5A5A64", 0, 2.5, 0), tor(0.9, 0.1, "#5A5A64", 0, 0.9, 0, 0, 0, Math.PI, Math.PI, 12), box(1.0, 0.12, 0.14, "#5A5A64", 0, 2.0, 0)], [], 2.6);
    case "crate": return done([box(1, 1, 1, "#B8844A", 0, 0.5, 0, 0, r(), 0), box(1.04, 0.12, 1.04, "#7A5A2A", 0, 0.9, 0, 0, 0, 0)], [], 1);
    case "vent": return done([cone(1.4, 1.2, "#2A2024", 0, 0.6, 0, 0, 0, 0, 10), cyl(0.4, 0.4, 0.1, "#FF6A1A", 0, 1.15, 0, 0, 0, 0, 10)], [], 1.3, [{ x: 0, y: 1.3, z: 0, col: "#FF6A1A", size: 3 }]);
    case "pumpkin": { const rig: G[] = []; const n = 1 + Math.floor(r() * 3); for (let i = 0; i < n; i++) { const s = 0.5 + r() * 0.5, x = i * 1.0 - 0.5; for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; rig.push(sph(0.42 * s, k % 2 ? "#F28A1A" : "#E8781A", x + Math.cos(a) * 0.22 * s, 0.4 * s, Math.sin(a) * 0.22 * s, 0.7, 1, 0.7, 8)); } rig.push(cyl(0.05, 0.07, 0.25 * s, "#4A6A2A", x, 0.85 * s, 0, 0, 0, 0.3, 5)); } return done(rig, [], 1); }
    case "hay": return done([cyl(0.7, 0.7, 1.2, "#E8C05A", 0, 0.7, 0, Math.PI / 2, r(), 0, 14), cyl(0.6, 0.6, 1.22, "#D8A84A", 0, 0.7, 0, Math.PI / 2, 0, 0, 14)], [], 1.4);
    case "windmill": {
      const h = 6 + r() * 2; const rig = [cyl(1.4, 0.9, h, "#E8E0D0", 0, h / 2, 0, 0, 0, 0, 10), cone(1.2, 1.6, "#A8442A", 0, h + 0.8, 0, 0, 0, 0, 10), box(0.6, 1.0, 0.1, "#5A3A2A", 0, 0.5, 1.2)];
      const sp: G[] = []; for (let i = 0; i < 4; i++) sp.push(box(0.5, 3.2, 0.06, i % 2 ? "#F2EAD8" : "#C8B898", 0, 1.8, 0, 0, 0, 0).rotateZ((i / 4) * Math.PI * 2));
      sp.push(sph(0.25, "#5A3A2A", 0, 0, 0, 1, 1, 1, 6));
      return done(rig, [], h + 1.6, [], { g: merge(sp), x: 0, y: h * 0.9, z: 1.2, axis: "z" });
    }
    case "reed": { const lf: G[] = []; for (let i = 0; i < 7; i++) { const x = (r() - 0.5) * 1.2, z = (r() - 0.5) * 0.6, h = 1 + r() * 1; lf.push(cyl(0.025, 0.025, h, "#5A8A3A", x, h / 2, z, 0, 0, (r() - 0.5) * 0.2, 4), cap(0.07, 0.25, "#6A4A2A", x, h, z)); } return done([], lf, 2); }
    case "lantern": { const c = land.id === "blossom" ? "#FF5A4A" : land.id === "crystal" ? "#8AE8FF" : "#FFC85A"; return done([cyl(0.06, 0.06, 2.2, "#3A2A2A", 0, 1.1, 0, 0, 0, 0, 5), box(0.6, 0.06, 0.06, "#3A2A2A", 0.28, 2.15, 0), sph(0.24, c, 0.5, 1.85, 0, 0.9, 1.15, 0.9, 10)], [], 2.3, [{ x: 0.5, y: 1.85, z: 0, col: c, size: 2.6 }]); }
    case "shack": { const rig: G[] = []; for (const [x, z] of [[-1, -0.8], [1, -0.8], [-1, 0.8], [1, 0.8]]) rig.push(cyl(0.1, 0.1, 2, "#4A3A2A", x, 1, z, 0, 0, 0, 5)); rig.push(box(2.6, 1.8, 2, "#6A5A4A", 0, 2.9, 0), cone(2.1, 1.2, "#4A3A3A", 0, 4.4, 0, 0, Math.PI / 4, 0, 4), box(0.5, 0.5, 0.05, "#FFD27A", 0.5, 3.0, 1.02)); return done(rig, [], 5, [{ x: 0.5, y: 3, z: 1.1, col: "#FFD27A", size: 2.4 }]); }
    case "bamboo": { const lf: G[] = []; for (let i = 0; i < 5; i++) { const x = (r() - 0.5) * 1.6, z = (r() - 0.5) * 0.8, h = 4 + r() * 3; for (let k = 0; k < 5; k++) lf.push(cyl(0.09, 0.09, h / 5 - 0.04, k % 2 ? "#7AB84A" : "#6AA83A", x, (k + 0.5) * (h / 5), z, 0, 0, 0, 6)); lf.push(sph(0.5, "#5AA83A", x + 0.3, h, z, 1, 0.15, 0.4, 6), sph(0.5, "#4A9A3A", x - 0.3, h - 0.6, z, 1, 0.15, 0.4, 6)); } return done([], lf, 7); }
    case "gate": return done([cyl(0.18, 0.18, 3.6, "#D8302A", -1.4, 1.8, 0, 0, 0, 0, 8), cyl(0.18, 0.18, 3.6, "#D8302A", 1.4, 1.8, 0, 0, 0, 0, 8), box(4.0, 0.3, 0.4, "#2A2A2A", 0, 3.8, 0), box(3.4, 0.22, 0.3, "#D8302A", 0, 3.2, 0), box(4.4, 0.16, 0.5, "#D8302A", 0, 4.02, 0, 0, 0, 0)], [], 4.1);
    case "stalag": { const rig: G[] = [], gl: Glow[] = []; for (let i = 0; i < 4; i++) { const h = 1 + r() * 3, x = (r() - 0.5) * 2; rig.push(cone(0.35 + h * 0.1, h, shade(ROCK, (r() - 0.5) * 0.1), x, h / 2, (r() - 0.5), 0, 0, 0, 7)); if (r() < 0.4) gl.push({ x, y: h, z: 0, col: "#8AE8FF", size: 1.2 }); } return done(rig, [], 4, gl); }
    case "balloon": { const c = pickc(r, ["#E83A4A", "#3AA8FF", "#FFC83A", "#7AE85A"]); const h = 6 + r() * 4; const g = sph(1.4, c, 0, h, 0, 1, 1.15, 1, 12); return done([g, box(0.6, 0.5, 0.6, "#8A5A3A", 0, h - 2.2, 0), cyl(0.01, 0.01, h - 2.4, "#FFFFFF", 0, (h - 2.4) / 2, 0, 0, 0, 0, 3)], [], h + 1.5); }
    case "kite": { const h = 7 + r() * 4; const s = new THREE.Shape(); s.moveTo(0, 0.8); s.lineTo(0.55, 0); s.lineTo(0, -0.9); s.lineTo(-0.55, 0); s.lineTo(0, 0.8); const k = new THREE.ShapeGeometry(s); k.translate(0, h, 0); const kc = k.toNonIndexed(); const n = kc.attributes.position.count, cc = new Float32Array(n * 3), col = new THREE.Color(pickc(r, ["#FF5A8A", "#5AC8FF", "#FFD23A"])); for (let i = 0; i < n; i++) { cc[i * 3] = col.r; cc[i * 3 + 1] = col.g; cc[i * 3 + 2] = col.b; } kc.setAttribute("color", new THREE.BufferAttribute(cc, 3)); kc.computeVertexNormals(); return done([rod(V(0, 0, 0), V(0, h - 0.9, 0), 0.01, "#FFFFFF", 3)], [kc], h + 1); }
    case "spikes": { const rig: G[] = [box(3, 0.3, 0.3, "#3A3034", 0, 0.5, 0)]; for (let i = 0; i < 5; i++) rig.push(cone(0.12, 1.2, "#8A8A94", -1.2 + i * 0.6, 0.9, 0, 0.5, 0, 0, 6), cone(0.12, 1.2, "#8A8A94", -1.2 + i * 0.6, 0.9, 0, -0.5, 0, 0, 6)); return done(rig, [], 1.4); }
    case "banner": return done([cyl(0.07, 0.07, 4.5, "#3A3034", 0, 2.25, 0, 0, 0, 0, 6), cone(0.12, 0.3, "#FFC83A", 0, 4.6, 0, 0, 0, 0, 6)], [box(1.2, 2.0, 0.04, "#A82A2A", 0.62, 3.3, 0), sph(0.3, "#FFC83A", 0.62, 3.5, 0.03, 1, 1, 0.2, 8)], 4.8);
    case "chain": { const rig: G[] = [cyl(0.12, 0.12, 1.6, "#3A3034", -1.5, 0.8, 0, 0, 0, 0, 6), cyl(0.12, 0.12, 1.6, "#3A3034", 1.5, 0.8, 0, 0, 0, 0, 6)]; for (let i = 0; i < 9; i++) { const t = i / 8, x = -1.4 + t * 2.8, y = 1.4 - Math.sin(t * Math.PI) * 0.5; rig.push(tor(0.12, 0.03, "#6A6A74", x, y, 0, 0, i % 2 ? Math.PI / 2 : 0, 0, Math.PI * 2, 8)); } return done(rig, [], 1.6); }
    default: return done([ico(0.6, ROCK, 0, 0.4, 0)], [], 1);
  }
}

/** the big things behind the battle: one or two per fort */
export function landmarkGeo(land: Land, r: () => number, night: boolean): PropOut {
  const ROCK = land.rock, glows: Glow[] = [];
  switch (land.id) {
    case "meadow": case "autumn": {
      // a red barn with a silo
      const red = land.id === "autumn" ? "#A8442A" : "#C8443A";
      const rig = [box(7, 4.5, 5, red, 0, 2.25, 0), prism(7.6, 2.8, 5.4, "#5A3A3A", 0, 4.5, 0), box(2.4, 3, 0.1, "#F2EAD8", 0, 1.5, 2.52), box(0.15, 3, 0.12, red, 0, 1.5, 2.6), cyl(1.6, 1.6, 8, "#D8D0C0", 5.5, 4, -1, 0, 0, 0, 12), sph(1.6, "#8A8A94", 5.5, 8, -1, 1, 0.6, 1, 12)];
      if (night) glows.push({ x: 2, y: 3, z: 2.6, col: "#FFD27A", size: 3 });
      return done(rig, [], 9.5, glows);
    }
    case "canyon": return propGeo("arch", land, r, night);
    case "jungle": return propGeo("temple", land, r, night);
    case "frost": {
      const rig: G[] = []; for (let i = 0; i < 7; i++) { const h = 3 + r() * 6, a = (i / 7) * Math.PI * 2; rig.push(cyl(0.6, 0.6, h, "#BFF0FF", Math.cos(a) * 1.5, h / 2, Math.sin(a) * 1.2, 0, 0, (r() - 0.5) * 0.4, 6), cone(0.6, 1.4, "#E8FAFF", Math.cos(a) * 1.5, h + 0.7, Math.sin(a) * 1.2, 0, 0, 0, 6)); }
      return done(rig, [], 10, [{ x: 0, y: 5, z: 1, col: "#BFF0FF", size: 8 }]);
    }
    case "cove": {
      // a pirate shipwreck on its side, or a lighthouse
      if (r() < 0.5) return done([sph(1, "#6A4A2A", 0, 1.2, 0, 5, 1.6, 2, 12), box(9, 0.3, 3.2, "#8A6A3A", 0, 2.4, 0, 0, 0, 0.12), cyl(0.2, 0.2, 9, "#5A3A2A", 0.5, 6, 0, 0, 0, 0.35, 6), box(3.6, 2.6, 0.05, "#F2EAD8", 1.4, 6.5, 0.2, 0, 0, 0.35), box(1.2, 0.8, 0.04, "#2A2A2A", 2.6, 9.6, 0.1, 0, 0, 0.35)], [], 10);
      return done([cyl(1.4, 1.9, 9, "#F2F2F2", 0, 4.5, 0, 0, 0, 0, 12), cyl(1.45, 1.75, 1.6, "#E83A3A", 0, 2.5, 0, 0, 0, 0, 12), cyl(1.42, 1.6, 1.6, "#E83A3A", 0, 6.0, 0, 0, 0, 0, 12), cyl(1.1, 1.1, 1.4, "#FFE8A8", 0, 9.7, 0, 0, 0, 0, 10), cone(1.4, 1.4, "#3A3A44", 0, 11.1, 0, 0, 0, 0, 10)], [], 12, [{ x: 0, y: 9.7, z: 1.2, col: "#FFF2B0", size: night ? 10 : 4 }]);
    }
    case "crater": return done([cyl(2.4, 3.2, 6, "#3A2A2A", 0, 3, 0, 0, 0, 0, 8), cyl(0.8, 1, 6, "#2A2024", 1.4, 8, 0, 0, 0, 0, 8), box(1.6, 1.4, 0.1, "#FF8A2A", 0, 2, 3.05), box(0.8, 0.8, 0.1, "#FF8A2A", -1.2, 4.4, 2.9)], [], 11, [{ x: 0, y: 2, z: 3.2, col: "#FF8A2A", size: 4 }, { x: 1.4, y: 11.5, z: 0, col: "#FF6A1A", size: 5 }]);
    case "bog": return propGeo("shack", land, r, night);
    case "blossom": {
      const rig: G[] = []; for (let i = 0; i < 4; i++) { const w = 4.6 - i * 0.9, y = i * 2.2; rig.push(box(w * 0.7, 1.6, w * 0.7, "#C8302A", 0, y + 0.8, 0), cone(w * 0.75, 0.9, "#2A2A34", 0, y + 2.0, 0, 0, Math.PI / 4, 0, 4)); }
      rig.push(cyl(0.06, 0.06, 2, "#FFC83A", 0, 10, 0, 0, 0, 0, 5));
      return done(rig, [], 11, [{ x: 0, y: 1, z: 1.7, col: "#FFB04A", size: 3 }]);
    }
    case "crystal": { const rig: G[] = []; const c = pickc(r, ["#B86AFF", "#6AE8FF"]); rig.push(cyl(1.4, 1.4, 9, c, 0, 4.5, 0, 0, 0, 0.12, 6), cone(1.4, 2.6, shade(c, 0.12), -0.55, 10.2, 0, 0, 0, 0.12, 6), cyl(0.8, 0.8, 5, shade(c, -0.08), 2, 2.5, 0.5, 0, 0, -0.3, 6), ico(1.6, ROCK, 0, 0.6, 0, 1.6, 0.6, 1.2, 0)); return done(rig, [], 12, [{ x: 0, y: 6, z: 1.5, col: c, size: 10 }]); }
    case "cloud": {
      // a floating island with a little tree
      const rig = [cone(3.2, 5, ROCK, 0, -2.5, 0, Math.PI, 0, 0, 9), cyl(3.3, 3.3, 0.6, land.grass, 0, 0.3, 0, 0, 0, 0, 12)];
      const t = propGeo("cloudtree", land, r, night); t.g.translate(0, 0.6, 0); rig.push(t.g);
      return done(rig, [], 6);
    }
    case "citadel": return done([box(3.5, 12, 3.5, "#3A3034", 0, 6, 0), box(4.4, 1.2, 4.4, "#2A2428", 0, 12.6, 0), cone(2.8, 3.5, "#5A2A2A", 0, 15, 0, 0, Math.PI / 4, 0, 4), box(0.7, 1.0, 0.1, "#FF8A3A", 0, 9, 1.8), box(0.7, 1.0, 0.1, "#FF8A3A", 0, 5, 1.8)], [], 17, [{ x: 0, y: 9, z: 1.9, col: "#FF8A3A", size: 3 }, { x: 0, y: 5, z: 1.9, col: "#FF8A3A", size: 3 }]);
  }
  return propGeo("rock", land, r, night);
}
