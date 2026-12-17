// Ribbon Rush's scenery, all built from code: trees for every world (oaks, pines with and without snow, palms, maples,
// cherry blossoms, jungle giants, cacti, birches), bushes, flowers, rocks, boulders, crystals, ice and basalt columns,
// houses, barns, windmills, wind turbines, pagodas, stone lanterns, ruins, step pyramids, obelisks, glass towers, neon
// signs, domes and radar masts; the giant shapes on the horizon; and the landmarks that tower beside the track (a
// lighthouse, a Ferris wheel, a stone arch over the road, a dam, a smoking volcano, a pagoda tower, a jungle temple, a
// floating sky island, a wind farm, a great pyramid, a ringed planet, a crystal spire, a castle and a broken bridge).
// Magenta takes each copy's main colour, cyan its second colour, yellow glows.
import * as THREE from "three";
import { Builder } from "./geo";
import { BODY, GLOW, TRIM } from "./paint";
import type { Far as FarKind, Landmark, PropKind } from "./themes";
import { rng } from "./rng";

const BARK = "#6a4a32", BARK2 = "#4a3424", STONE = "#9a9aa2", DARKW = "#2a2c34", WIN = "#24344a", WHITE = "#f6f4ee";

function windows(b: Builder, w: number, h: number, d: number, y0: number, rows: number, cols: number, glow = false) {
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = -w / 2 + (w / cols) * (c + 0.5), y = y0 + r * (h / rows) + h / rows / 2;
    b.box(w / cols * 0.55, h / rows * 0.55, 0.06, glow ? GLOW : WIN, { x, y, z: d / 2 + 0.02 });
    b.box(w / cols * 0.55, h / rows * 0.55, 0.06, glow ? GLOW : WIN, { x, y, z: -d / 2 - 0.02 });
  }
}
function gable(b: Builder, w: number, d: number, y: number, h: number, color: string, over = 0.35) {
  b.extrude([[-w / 2 - over, 0], [w / 2 + over, 0], [0, h]], d + over * 2, color, { y });
}

export function propModel(k: PropKind, low: boolean): THREE.BufferGeometry {
  const b = new Builder(), s = low ? 7 : 10;
  switch (k) {
    case "pine": case "snowpine": {
      b.cyl(0.22, 0.3, 2.2, BARK, { y: 1.1 }, 6);
      const tiers = [[2.4, 3.0, 2.6], [1.9, 2.6, 4.2], [1.3, 2.2, 5.6], [0.7, 1.6, 6.8]];
      for (const [r, h, y] of tiers) {
        b.cone(r, h, BODY, { y }, s);
        if (k === "snowpine") b.cone(r * 0.72, h * 0.45, WHITE, { y: y + h * 0.3 }, s);
      }
      break;
    }
    case "maple": case "sakura": case "oak": {
      const trunk = k === "sakura" ? BARK2 : BARK, h = k === "oak" ? 2.0 : 2.6;
      b.cyl(0.24, 0.36, h, trunk, { y: h / 2 }, 7);
      if (k !== "oak") { b.cyl(0.12, 0.16, 1.6, trunk, { x: 0.5, y: h + 0.3, rz: -0.6 }, 6); b.cyl(0.12, 0.16, 1.6, trunk, { x: -0.45, y: h + 0.3, rz: 0.6 }, 6); }
      const blobs = k === "oak" ? [[0, h + 1.5, 0, 2.0]] : [[0, h + 1.9, 0, 2.1], [1.3, h + 1.3, 0.3, 1.5], [-1.2, h + 1.4, -0.3, 1.6], [0.2, h + 1.2, 1.2, 1.4], [-0.3, h + 1.3, -1.2, 1.4]];
      blobs.forEach(([x, y, z, r], i) => b.ico(r, BODY, { x, y, z }, low || i > 0 ? 0 : 1));
      if (k === "sakura") for (let i = 0; i < 4; i++) b.ico(0.55, TRIM, { x: Math.cos(i) * 1.6, y: h + 1.5 + Math.sin(i * 3) * 0.6, z: Math.sin(i) * 1.6 }, 0);
      break;
    }
    case "jungle": {
      b.cyl(0.35, 0.55, 7, BARK, { y: 3.5 }, 7);
      for (const [x, z, r] of [[0, 0, 3.2], [2.2, 0.8, 2.2], [-2.0, -0.6, 2.4], [0.4, -2.0, 2.0], [-0.6, 2.0, 2.0]]) b.sphere(r, BODY, { x, y: 7.6, z, sy: 0.45 }, s, 6);
      for (let i = 0; i < 4; i++) b.cyl(0.04, 0.04, 3, TRIM, { x: Math.cos(i * 1.7) * 2, y: 5.6, z: Math.sin(i * 1.7) * 2 }, 4);
      b.box(1.8, 0.12, 0.5, "#4a8a3a", { x: 0.9, y: 0.3, rz: 0.3 }, 0.02);
      break;
    }
    case "ice": b.ico(1.6, "#d8ecff", { y: 0.9, sy: 0.9 }, 0); b.ico(0.9, "#a8d0f0", { x: 1.1, y: 0.5, z: 0.4 }, 0); b.cone(0.5, 2.4, "#e8f4ff", { x: -0.6, y: 1.4 }, 5); break;
    case "pagoda": {
      for (let i = 0; i < 3; i++) { const w = 6 - i * 1.6, y = i * 3.2; b.box(w * 0.7, 2.6, w * 0.7, BODY, { y: y + 1.3 }, 0.05); b.cone(w * 0.82, 1.2, TRIM, { y: y + 3.0, ry: Math.PI / 4 }, 4); windows(b, w * 0.7, 1.6, w * 0.7, y + 0.6, 1, 2, true); }
      b.cyl(0.08, 0.12, 2.6, "#d8b04a", { y: 10.5 }, 6);
      break;
    }
    case "palm": {
      let x = 0, y = 0;
      for (let i = 0; i < 6; i++) { const lean = 0.08 + i * 0.05; b.cyl(0.2 - i * 0.015, 0.24 - i * 0.015, 1.3, i % 2 ? BARK : "#8a6a48", { x, y: y + 0.65, rz: -lean }, 7); x += Math.sin(lean) * 1.3; y += Math.cos(lean) * 1.25; }
      for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; b.box(0.55, 0.06, 2.8, BODY, { x: x + Math.sin(a) * 1.2, y: y - 0.25, z: Math.cos(a) * 1.2, ry: a, rx: 0.45 }, 0.02); b.box(0.4, 0.06, 1.4, TRIM, { x: x + Math.sin(a) * 2.3, y: y - 0.9, z: Math.cos(a) * 2.3, ry: a, rx: 0.9 }, 0.02); }
      for (let i = 0; i < 3; i++) b.sphere(0.18, "#6a4a2a", { x: x + Math.cos(i * 2.1) * 0.22, y: y - 0.2, z: Math.sin(i * 2.1) * 0.22 }, 6, 5);
      break;
    }
    case "cactus": {
      b.capsule(0.42, 3.6, BODY, { y: 2.2 }, s);
      b.capsule(0.28, 1.0, BODY, { x: 0.75, y: 2.2, rz: Math.PI / 2 }, s); b.capsule(0.28, 1.2, BODY, { x: 1.15, y: 2.9 }, s);
      b.capsule(0.26, 0.8, BODY, { x: -0.7, y: 1.7, rz: Math.PI / 2 }, s); b.capsule(0.26, 1.0, BODY, { x: -1.05, y: 2.25 }, s);
      b.sphere(0.18, TRIM, { y: 4.25 }, 8, 6);
      break;
    }
    case "birch": {
      b.cyl(0.16, 0.2, 5.5, "#eeeae0", { y: 2.75 }, 7);
      for (let i = 0; i < 3; i++) b.box(0.34, 0.07, 0.07, "#2a2a2a", { y: 0.9 + i * 1.4, z: 0.17, rz: (i % 2 ? 0.2 : -0.2) });
      b.sphere(1.5, BODY, { y: 6.2, sy: 1.5 }, s, 7); b.sphere(1.1, BODY, { y: 5.0, x: 0.6, sy: 1.2 }, s, 6);
      break;
    }
    case "bush": [[0, 0.6, 0, 0.9], [0.7, 0.45, 0.2, 0.65], [-0.6, 0.5, -0.2, 0.7], [0.1, 0.4, 0.7, 0.55]].forEach(([x, y, z, r], i) => b.ico(r, BODY, { x, y, z }, low || i > 0 ? 0 : 1)); break;
    case "flowers": {
      b.sphere(0.9, "#4f9a3a", { y: 0.1, sy: 0.35 }, 6, 4);
      for (let i = 0; i < 7; i++) { const a = i * 2.4, r = 0.2 + (i % 3) * 0.24; b.ico(0.17, i % 2 ? BODY : TRIM, { x: Math.cos(a) * r, y: 0.42 + (i % 2) * 0.08, z: Math.sin(a) * r }, 0); }
      break;
    }
    case "crystal": for (const [x, z, h, r] of [[0, 0, 4.2, 0.55], [0.8, 0.3, 2.6, 0.4], [-0.7, -0.2, 3.0, 0.45], [0.2, -0.8, 2.0, 0.32]]) b.cone(r, h, BODY, { x, y: h / 2, z, rz: x * 0.25 }, 5); b.sphere(0.25, GLOW, { y: 0.4 }, 6, 5); break;
    case "rock": b.ico(1, BODY, { y: 0.4, sy: 0.7 }, 0); b.ico(0.6, BODY, { x: 0.8, y: 0.25, z: 0.3, sy: 0.7 }, 0); break;
    case "boulder": b.ico(2.2, BODY, { y: 1.2, sy: 0.75 }, 1); b.ico(1.0, TRIM, { x: 1.6, y: 0.5, z: 0.6 }, 0); break;
    case "house": {
      b.box(6, 3.6, 5.5, BODY, { y: 1.8 }, 0.08);
      gable(b, 6, 5.5, 3.6, 2.2, TRIM);
      b.box(1.1, 2.0, 0.1, "#6a4a32", { y: 1.0, z: 2.78 }, 0.03);
      windows(b, 6, 2.4, 5.5, 1.0, 1, 3, true);
      b.box(0.7, 1.6, 0.7, "#9a5a4a", { x: 1.8, y: 5.2 }, 0.05);
      b.box(6.4, 0.2, 0.6, WHITE, { y: 3.6, z: 2.8 });
      break;
    }
    case "barn": {
      b.box(7, 4.4, 9, BODY, { y: 2.2 }, 0.06);
      b.extrude([[-3.9, 0], [3.9, 0], [3.0, 1.7], [0, 2.9], [-3.0, 1.7]], 9.6, TRIM, { y: 4.4 });
      b.box(3.0, 3.2, 0.1, WHITE, { y: 1.6, z: 4.55 });
      b.box(2.7, 2.9, 0.12, BODY, { y: 1.6, z: 4.56 });
      b.box(0.15, 4.0, 0.14, WHITE, { y: 1.6, z: 4.6, rz: 0.75 }); b.box(0.15, 4.0, 0.14, WHITE, { y: 1.6, z: 4.6, rz: -0.75 });
      b.cyl(1.8, 1.8, 8, "#c8ccd4", { x: 5.6, y: 4 }, s); b.sphere(1.8, "#a8acb4", { x: 5.6, y: 8, sy: 0.6 }, s, 6);
      break;
    }
    case "windmill": {
      b.lathe([[2.2, 0], [1.9, 3], [1.5, 7], [1.2, 9]], BODY, {}, s);
      b.cone(1.6, 2.2, TRIM, { y: 10.1 }, s);
      b.box(0.9, 1.6, 0.1, "#6a4a32", { y: 0.8, z: 2.05 }, 0.03);
      windows(b, 2.4, 2.0, 3.4, 4.0, 1, 1, true);
      b.cyl(0.25, 0.25, 0.8, DARKW, { y: 9.0, z: 1.3, rx: Math.PI / 2 }, 8);
      break;
    }
    case "lantern": {
      b.box(1.0, 0.25, 1.0, STONE, { y: 0.12 }, 0.04); b.cyl(0.2, 0.25, 1.4, STONE, { y: 0.95 }, 8);
      b.box(1.0, 0.18, 1.0, STONE, { y: 1.7 }, 0.04); b.box(0.75, 0.7, 0.75, GLOW, { y: 2.15 }, 0.03);
      for (const [x, z] of [[-0.33, -0.33], [0.33, -0.33], [-0.33, 0.33], [0.33, 0.33]]) b.box(0.12, 0.7, 0.12, STONE, { x, y: 2.15, z });
      b.cone(0.9, 0.6, STONE, { y: 2.85 }, 4); b.sphere(0.12, STONE, { y: 3.25 }, 6, 5);
      break;
    }
    case "tower": {
      b.box(10, 32, 10, BODY, { y: 16 }, 0.2);
      for (let r = 0; r < 10; r++) for (const z of [5.02, -5.02]) b.box(9.0, 1.5, 0.06, GLOW, { y: 2.5 + r * 3, z });
      for (let r = 0; r < 10; r++) for (const x of [5.02, -5.02]) b.box(0.06, 1.5, 9.0, GLOW, { x, y: 2.5 + r * 3 });
      b.box(10.6, 0.5, 10.6, TRIM, { y: 32.2 }, 0.1);
      b.box(4, 2.4, 4, DARKW, { y: 33.6 }, 0.1);
      b.cyl(0.08, 0.08, 5, DARKW, { y: 37 }, 6); b.sphere(0.25, "#ff3a3a", { y: 39.5 }, 6, 5);
      break;
    }
    case "dome": {
      b.cyl(4.2, 4.4, 0.8, "#c8ccd8", { y: 0.4 }, s + 4);
      b.add(new THREE.SphereGeometry(4, s + 6, 8, 0, Math.PI * 2, 0, Math.PI / 2), BODY, { y: 0.8 });
      for (let i = 0; i < 6; i++) b.torus(4.02, 0.07, "#e8ecf4", { y: 0.8, ry: (i / 6) * Math.PI, rx: 0 }, Math.PI, 14);
      b.box(1.4, 2.0, 1.2, "#e8ecf4", { y: 1.6, z: 3.9 }, 0.15); b.box(0.9, 1.5, 0.1, GLOW, { y: 1.5, z: 4.5 });
      break;
    }
    case "antenna": {
      b.cyl(0.4, 0.8, 9, "#c8ccd8", { y: 4.5 }, 8);
      b.add(new THREE.SphereGeometry(3, s + 4, 6, 0, Math.PI * 2, 0, Math.PI * 0.32), "#eef0f6", { y: 10.5, rx: -0.9, z: 0.6 });
      b.cyl(0.08, 0.08, 2.2, DARKW, { y: 11.2, z: 1.6, rx: -0.9 }, 6); b.sphere(0.25, GLOW, { y: 12.0, z: 2.5 }, 6, 5);
      b.box(4, 3, 4, BODY, { y: 1.5 }, 0.15);
      break;
    }
    case "neon": {
      b.cyl(0.25, 0.3, 7, DARKW, { y: 3.5 }, 8);
      b.box(7, 3.2, 0.5, DARKW, { y: 8.4 }, 0.1);
      b.box(6.3, 2.6, 0.55, GLOW, { y: 8.4 }, 0.08);
      b.box(5.0, 0.4, 0.6, BODY, { y: 8.9 }); b.box(3.6, 0.4, 0.6, BODY, { y: 7.9 });
      break;
    }
    case "turbine": {
      b.cyl(0.32, 0.55, 22, "#eef0f4", { y: 11 }, s);
      b.box(1.0, 1.0, 2.6, "#eef0f4", { y: 22.2, z: 0.4 }, 0.3);
      b.sphere(0.5, TRIM, { y: 22.2, z: 1.8 }, 8, 6);
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; b.box(0.5, 9, 0.12, "#f6f8fa", { x: Math.sin(a) * 4.6, y: 22.2 + Math.cos(a) * 4.6, z: 1.9, rz: -a }, 0.05); }
      b.sphere(0.18, "#ff3a3a", { y: 23.0 }, 6, 5);
      break;
    }
    case "ruin": {
      b.box(7, 0.6, 4, STONE, { y: 0.3 }, 0.08);
      for (const [x, h] of [[-2.6, 5.2], [-0.9, 3.4], [0.9, 6.0], [2.6, 2.2]]) { b.cyl(0.42, 0.48, h, BODY, { x, y: 0.6 + h / 2 }, s); b.box(1.1, 0.35, 1.1, BODY, { x, y: 0.6 + h + 0.17 }, 0.04); }
      b.box(2.6, 0.5, 1.0, BODY, { x: 1.75, y: 6.9, rz: -0.12 }, 0.05);
      b.box(1.4, 0.8, 1.0, TRIM, { x: -1.8, y: 0.9, z: 1.6, ry: 0.4, rz: 0.2 }, 0.1);
      for (let i = 0; i < 5; i++) b.ico(0.5, "#4f8a3a", { x: -3 + i * 1.5, y: 0.7, z: -1.6 }, 0);
      break;
    }
    case "pyramid": {
      for (let t = 0; t < 5; t++) { const w = 9 - t * 1.8; b.box(w, 1.6, w, t % 2 ? TRIM : BODY, { y: 0.8 + t * 1.6 }, 0.04); }
      b.box(1.2, 1.4, 1.2, GLOW, { y: 8.7 }, 0.05);
      b.box(1.6, 8, 0.2, "#c8a050", { y: 4, z: 4.6, rx: -0.52 }, 0.02);
      break;
    }
    case "basalt": {
      const hs = [6.5, 4.8, 5.6, 3.6, 7.4, 4.2, 2.8];
      for (let i = 0; i < hs.length; i++) { const a = i * 0.9, r = i ? 1.4 : 0; b.cyl(0.8, 0.8, hs[i], i % 2 ? BODY : TRIM, { x: Math.cos(a) * r, y: hs[i] / 2, z: Math.sin(a) * r }, 6); }
      b.sphere(0.25, GLOW, { x: 0.6, y: 0.3, z: 1.6 }, 6, 5);
      break;
    }
    case "obelisk": {
      b.box(3.2, 0.8, 3.2, "#c8b088", { y: 0.4 }, 0.06);
      b.cyl(0.65, 1.15, 11, BODY, { y: 6.3 }, 4);
      b.cone(0.75, 1.6, GLOW, { y: 12.6, ry: Math.PI / 4 }, 4);
      for (let i = 0; i < 4; i++) b.box(0.08, 4, 0.3, TRIM, { y: 6, x: Math.cos(i * Math.PI / 2 + Math.PI / 4) * 0.82, z: Math.sin(i * Math.PI / 2 + Math.PI / 4) * 0.82, ry: -i * Math.PI / 2 - Math.PI / 4 });
      break;
    }
  }
  return b.build();
}

/** a giant shape for the horizon ring (seeded so the ring isn't a row of clones) */
export function farModel(k: FarKind, seed: number, c1: string, c2: string, low: boolean, snow: boolean): THREE.BufferGeometry {
  const b = new Builder(), R = rng(seed * 31 + 7), s = low ? 7 : 10;
  const jag = (g: THREE.BufferGeometry, amt: number) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > -0.45 && y < 0.45) { p.setX(i, p.getX(i) * (1 + (R() - 0.5) * amt)); p.setZ(i, p.getZ(i) * (1 + (R() - 0.5) * amt)); } }
    g.computeVertexNormals(); return g;
  };
  switch (k) {
    case "peaks": {
      const n = 2 + Math.floor(R() * 3);
      // a broad ridge under the summits, so a range never reads as a row of lone cones
      b.add(jag(new THREE.ConeGeometry(1.05, 0.34, s, 2), 0.45), c2, { y: 0.17, sz: 0.55 });
      for (let i = 0; i < n; i++) {
        const h = 0.6 + R() * 0.5, r = 0.35 + R() * 0.25, x = (R() - 0.5) * 1.4, z = (R() - 0.5) * 0.6;
        b.add(jag(new THREE.ConeGeometry(r, h, s, 3), 0.35), i % 2 ? c2 : c1, { x, y: h / 2, z });
        if (snow) b.add(jag(new THREE.ConeGeometry(r * 0.42, h * 0.38, s, 2), 0.3), "#f8fbff", { x, y: h - h * 0.19 + 0.005, z });
      }
      break;
    }
    case "mesas": {
      const n = 1 + Math.floor(R() * 3);
      for (let i = 0; i < n; i++) {
        const w = 0.35 + R() * 0.45, h = 0.25 + R() * 0.25, x = (R() - 0.5) * 1.2;
        b.add(jag(new THREE.CylinderGeometry(w * 0.85, w, h, s, 3), 0.25), c1, { x, y: h / 2 });
        b.cyl(w * 0.87, w * 0.87, h * 0.12, c2, { x, y: h * 0.62 }, s); b.cyl(w * 0.86, w * 0.86, h * 0.08, c2, { x, y: h * 0.3 }, s);
      }
      break;
    }
    case "hills": case "pagodas": case "jungle": case "forest": {
      for (let i = 0; i < 3; i++) {
        const w = 0.5 + R() * 0.5, x = (i - 1) * 0.7 + (R() - 0.5) * 0.3;
        if (k === "pagodas") for (let t = 0; t < 4; t++) b.cyl(w * (1 - t * 0.2), w * (1 - t * 0.2) + 0.03, 0.08, t % 2 ? c1 : c2, { x, y: 0.04 + t * 0.08 }, s);
        else b.sphere(w, i % 2 ? c1 : c2, { x, y: 0, sy: 0.45 + R() * 0.2 }, s, 6);
      }
      if (k === "pagodas") for (let t = 0; t < 3; t++) { b.box(0.07, 0.08, 0.07, "#c84a3a", { x: 0.2, y: 0.38 + t * 0.09 }); b.cone(0.11, 0.05, "#3a3a48", { x: 0.2, y: 0.44 + t * 0.09, ry: Math.PI / 4 }, 4); }
      if (k === "jungle") for (let t = 0; t < 7; t++) b.sphere(0.12 + R() * 0.1, c2, { x: (R() - 0.5) * 1.8, y: 0.25 + R() * 0.2, z: (R() - 0.5) * 0.4 }, 6, 5);
      if (k === "forest") for (let t = 0; t < 12; t++) { const x = (R() - 0.5) * 1.9, h = 0.12 + R() * 0.1; b.cone(0.05, h, t % 2 ? c2 : "#2f5a2a", { x, y: 0.2 + h / 2 + R() * 0.1, z: (R() - 0.5) * 0.5 }, 5); }
      break;
    }
    case "volcano": {
      b.add(jag(new THREE.CylinderGeometry(0.12, 0.75, 0.75, s + 2, 4, true), 0.2), c1, { y: 0.375 });
      b.cyl(0.13, 0.13, 0.02, GLOW, { y: 0.74 }, s);
      for (let i = 0; i < 4; i++) { const a = R() * 6.28; b.box(0.03, 0.4, 0.01, GLOW, { x: Math.cos(a) * 0.35, y: 0.42, z: Math.sin(a) * 0.35, ry: -a, rx: 0.5 }); }
      b.add(jag(new THREE.ConeGeometry(0.4, 0.4, s, 2), 0.3), c2, { x: 0.8, y: 0.2 });
      break;
    }
    case "skyline": {
      const n = 6 + Math.floor(R() * 6);
      for (let i = 0; i < n; i++) {
        const w = 0.08 + R() * 0.12, h = 0.2 + R() * 0.7, x = (R() - 0.5) * 1.6, z = (R() - 0.5) * 0.3;
        b.box(w, h, w, i % 2 ? c1 : c2, { x, y: h / 2, z });
        for (let r = 0; r < Math.floor(h / 0.06); r++) if (R() < 0.6) b.box(w * 0.7, 0.018, w + 0.004, GLOW, { x, y: 0.04 + r * 0.06, z });
        if (R() < 0.3) { b.cyl(0.004, 0.004, 0.12, "#2a2a30", { x, y: h + 0.06, z }, 4); b.sphere(0.012, "#ff3a3a", { x, y: h + 0.12, z }, 4, 3); }
      }
      break;
    }
    case "floating": {
      const n = 1 + Math.floor(R() * 2);
      for (let i = 0; i < n; i++) {
        const w = 0.25 + R() * 0.3, x = (R() - 0.5) * 1.2, y = 0.3 + R() * 0.5;
        b.add(jag(new THREE.ConeGeometry(w, w * 1.4, s, 3), 0.35), c2, { x, y: y - w * 0.7, rx: Math.PI });
        b.cyl(w * 1.02, w * 1.02, 0.04, "#8ad86a", { x, y }, s);
        for (let t = 0; t < 3; t++) b.sphere(w * 0.18, "#6ac85a", { x: x + (R() - 0.5) * w, y: y + w * 0.15, z: (R() - 0.5) * w }, 6, 5);
        b.box(0.03, w * 1.2, 0.01, "#e8f4ff", { x: x + w * 0.6, y: y - w * 0.6 });
      }
      break;
    }
    case "dunes": case "planets": {
      for (let i = 0; i < 3; i++) b.sphere(0.5 + R() * 0.4, i % 2 ? c1 : c2, { x: (i - 1) * 0.8, y: 0, sy: 0.25 + R() * 0.15, sz: 0.6 }, s, 6);
      if (k === "planets") for (let i = 0; i < 3; i++) { const h = 0.5 + R() * 0.5, x = (R() - 0.5) * 1.2; b.cone(0.05, h, "#d8dce8", { x, y: h / 2 }, 6); b.sphere(0.02, GLOW, { x, y: h }, 4, 3); }
      if (k === "planets" && R() < 0.5) { b.cyl(0.04, 0.04, 0.4, "#f4f4f8", { x: 0.5, y: 0.25 }, 8); b.cone(0.04, 0.1, "#ff5a3a", { x: 0.5, y: 0.5 }, 8); }
      break;
    }
    case "islands": {
      const n = 2 + Math.floor(R() * 3);
      for (let i = 0; i < n; i++) {
        const w = 0.08 + R() * 0.12, h = 0.25 + R() * 0.45, x = (R() - 0.5) * 1.4, z = (R() - 0.5) * 0.4;
        b.add(jag(new THREE.CylinderGeometry(w * 0.8, w * 1.15, h, s, 3), 0.3), i % 2 ? c1 : c2, { x, y: h / 2, z });
        b.sphere(w * 0.82, "#6ab84a", { x, y: h, z, sy: 0.35 }, s, 5);
      }
      break;
    }
  }
  return b.build();
}


export interface LandmarkModel { geo: THREE.BufferGeometry; spin: { geo: THREE.BufferGeometry; x: number; y: number; z: number; axis: "y" | "z"; speed: number } | null; r: number }
/** a landmark beside the track, painted in the world's colours (c1 main, c2 second); yellow glows. Some parts turn. */
export function landmarkModel(k: Landmark, c1: string, c2: string, low: boolean, seed: number): LandmarkModel {
  const b = new Builder(), s = low ? 8 : 14, R = rng(seed * 17 + 3);
  let spin: LandmarkModel["spin"] = null, r = 30;
  switch (k) {
    case "lighthouse": {
      b.cyl(9, 11, 6, "#8a8a92", { y: 3 }, s);
      for (let i = 0; i < 7; i++) b.cyl(3.4 - i * 0.2, 3.6 - i * 0.2, 5, i % 2 ? WHITE : c1, { y: 8 + i * 5 }, s);
      b.cyl(3.0, 3.0, 0.6, DARKW, { y: 43 }, s); b.cyl(2.1, 2.1, 3.2, GLOW, { y: 45 }, s); b.cone(2.6, 3, c2, { y: 48.2 }, s);
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; b.box(0.16, 3.2, 0.16, DARKW, { x: Math.cos(a) * 2.2, y: 45, z: Math.sin(a) * 2.2 }); }
      b.box(9, 5, 7, WHITE, { x: 8, y: 8.5 }, 0.2); gable(b, 9, 7, 11, 3, c2, 0.4);
      r = 14; break;
    }
    case "ferris": {
      for (const z of [-3, 3]) { b.box(1.2, 34, 1.2, DARKW, { x: -8, y: 16, z, rz: -0.25 }, 0.1); b.box(1.2, 34, 1.2, DARKW, { x: 8, y: 16, z, rz: 0.25 }, 0.1); }
      b.box(26, 1.4, 10, c2, { y: 0.7 }, 0.2);
      const w = new Builder();
      for (const z of [-2.6, 2.6]) { w.torus(24, 0.45, c1, { z }, Math.PI * 2, low ? 28 : 48); w.torus(23, 0.2, GLOW, { z }, Math.PI * 2, low ? 24 : 40); }
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; w.box(0.35, 24, 0.35, DARKW, { x: Math.sin(a) * 12, y: Math.cos(a) * 12, rz: -a }); w.box(3.4, 2.6, 2.8, i % 2 ? c2 : WHITE, { x: Math.sin(a) * 24, y: Math.cos(a) * 24 - 2.2 }, 0.4); w.box(3.6, 0.3, 3.0, GLOW, { x: Math.sin(a) * 24, y: Math.cos(a) * 24 - 0.7 }); }
      w.cyl(1.4, 1.4, 7, DARKW, { rx: Math.PI / 2 }, 10);
      spin = { geo: w.build(), x: 0, y: 32, z: 0, axis: "z", speed: 0.12 };
      r = 28; break;
    }
    case "arch": {
      // a great stone arch the track runs under (placed over the road by the world)
      const pts: [number, number][] = [];
      for (let i = 0; i <= 12; i++) { const a = Math.PI * (i / 12); pts.push([Math.cos(a) * 30, Math.sin(a) * 34]); }
      for (let i = 0; i < 12; i++) {
        const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], mx = (x0 + x1) / 2, my = (y0 + y1) / 2, len = Math.hypot(x1 - x0, y1 - y0);
        b.box(len + 1.2, 7, 8, i % 3 === 1 ? c2 : c1, { x: mx, y: my, rz: Math.atan2(y1 - y0, x1 - x0) }, 0.6);
      }
      b.box(10, 12, 10, c1, { x: -30, y: -4 }, 0.5); b.box(10, 12, 10, c1, { x: 30, y: -4 }, 0.5);
      for (let i = 0; i < 6; i++) b.ico(2 + R() * 2, "#4f8a3a", { x: -12 + i * 5, y: 35 + R() * 2, z: (R() - 0.5) * 4 }, 0);
      b.box(1.0, 1.0, 8.4, GLOW, { y: 33.5 }, 0.1);
      r = 34; break;
    }
    case "dam": {
      b.extrude([[-60, 0], [60, 0], [56, 40], [-56, 40]], 10, c1, { y: -2 }, 0.4);
      for (let i = 0; i < 9; i++) b.box(2, 41, 11.5, c2, { x: -48 + i * 12, y: 18 }, 0.1);
      for (let i = 0; i < 5; i++) b.box(6, 22, 1.2, "#bfe8ff", { x: -28 + i * 14, y: 12, z: 6.2 }, 0.1);
      b.box(124, 2, 12, "#8a8a92", { y: 39 }, 0.2);
      for (let i = 0; i < 12; i++) b.box(0.4, 3, 0.4, GLOW, { x: -55 + i * 10, y: 41.5, z: 5.5 });
      r = 60; break;
    }
    case "volcano": {
      const g = new THREE.CylinderGeometry(14, 90, 80, s + 4, 6, true);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > -39 && y < 39) { const k2 = 1 + (R() - 0.5) * 0.18; p.setX(i, p.getX(i) * k2); p.setZ(i, p.getZ(i) * k2); } }
      g.computeVertexNormals();
      b.add(g, c1, { y: 40 });
      b.cyl(14, 14, 1.2, GLOW, { y: 79.5 }, s);
      for (let i = 0; i < 7; i++) { const a = R() * Math.PI * 2; b.box(3 + R() * 3, 60, 1.2, GLOW, { x: Math.cos(a) * 50, y: 42, z: Math.sin(a) * 50, ry: -a, rx: 0.68 * (Math.cos(a) > 0 ? 1 : 1) }); }
      r = 90; break;
    }
    case "pagodaTower": {
      for (let t = 0; t < 7; t++) { const w = 18 - t * 2; b.box(w * 0.7, 6, w * 0.7, t % 2 ? c1 : "#e8484a", { y: 3 + t * 8 }, 0.2); b.cone(w * 0.85, 3, c2, { y: 7.5 + t * 8, ry: Math.PI / 4 }, 4); b.box(w * 0.7 + 0.2, 0.6, w * 0.7 + 0.2, GLOW, { y: 0.5 + t * 8 }); }
      b.cyl(0.4, 0.6, 10, "#d8b04a", { y: 63 }, 8);
      for (let i = 0; i < 6; i++) b.sphere(0.9, "#d8b04a", { y: 59 + i * 1.6 }, 8, 6);
      r = 14; break;
    }
    case "templeStep": {
      for (let t = 0; t < 7; t++) { const w = 44 - t * 6; b.box(w, 5, w, t % 2 ? c1 : c2, { y: 2.5 + t * 5 }, 0.3); }
      b.box(10, 8, 10, c1, { y: 39 }, 0.3); b.box(4, 5, 0.6, GLOW, { y: 38, z: 5.2 });
      b.box(8, 35, 0.8, "#8a7a5a", { y: 17, z: 21, rx: -0.6 }, 0.1);
      for (let i = 0; i < 16; i++) b.ico(1.5 + R() * 1.6, "#3f8a3a", { x: (R() - 0.5) * 44, y: R() * 30, z: (R() - 0.5) * 44 }, 0);
      r = 26; break;
    }
    case "skyIsland": {
      const g = new THREE.ConeGeometry(26, 40, s, 4); const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > -19 && y < 19) { const k2 = 1 + (R() - 0.5) * 0.3; p.setX(i, p.getX(i) * k2); p.setZ(i, p.getZ(i) * k2); } }
      g.computeVertexNormals();
      b.add(g, c2, { y: -20, rx: Math.PI });
      b.cyl(26.5, 26.5, 2.4, "#7ad86a", { y: 1 }, s);
      for (let i = 0; i < 8; i++) { const a = R() * Math.PI * 2, rr = R() * 18; b.ico(2.6 + R() * 2, "#5ac85a", { x: Math.cos(a) * rr, y: 4.5, z: Math.sin(a) * rr }, 0); b.cyl(0.4, 0.5, 3, BARK, { x: Math.cos(a) * rr, y: 2.5, z: Math.sin(a) * rr }, 6); }
      b.box(8, 7, 8, WHITE, { x: 6, y: 5.5 }, 0.3); gable(b, 8, 8, 9, 4, c1, 0.4);
      for (let i = 0; i < 4; i++) b.box(1.4, 18 + R() * 10, 0.3, "#e8f4ff", { x: -20 + i * 12, y: -12, z: 20 });
      r = 26; break;
    }
    case "windfarm": {
      for (let i = 0; i < 4; i++) { const x = -45 + i * 30; b.cyl(0.7, 1.2, 40, "#eef0f4", { x, y: 20 }, s); b.box(1.8, 1.8, 4.5, "#eef0f4", { x, y: 40.5, z: 0.6 }, 0.4); }
      const w = new Builder();
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; w.box(1.0, 16, 0.25, "#f6f8fa", { x: Math.sin(a) * 8, y: Math.cos(a) * 8, rz: -a }, 0.1); }
      w.sphere(1.0, c2, {}, 8, 6);
      // one rotor model reused by all four towers (the world places a spinning copy on each)
      spin = { geo: w.build(), x: -45, y: 40.5, z: 3.2, axis: "z", speed: 1.4 };
      r = 60; break;
    }
    case "pyramidBig": {
      for (let t = 0; t < 12; t++) { const w = 120 - t * 10; b.box(w, 6, w, t % 2 ? c1 : c2, { y: 3 + t * 6 }, 0.3); }
      b.box(10, 6, 10, GLOW, { y: 75 }, 0.3);
      b.box(14, 76, 1, "#c8a050", { y: 36, z: 60, rx: -0.69 }, 0.1);
      r = 60; break;
    }
    case "planetRing": {
      b.sphere(70, c1, {}, low ? 16 : 28, low ? 12 : 20);
      b.torus(115, 9, c2, { rx: Math.PI / 2.4 }, Math.PI * 2, low ? 32 : 56);
      b.torus(100, 3, GLOW, { rx: Math.PI / 2.4 }, Math.PI * 2, low ? 32 : 56);
      r = 115; break;
    }
    case "spire": {
      b.cyl(10, 14, 6, DARKW, { y: 3 }, 8);
      b.cone(6, 90, c1, { y: 51 }, low ? 6 : 8);
      for (let i = 0; i < 8; i++) b.torus(5.2 - i * 0.55, 0.5, GLOW, { y: 12 + i * 10, rx: Math.PI / 2 }, Math.PI * 2, 18);
      for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; b.cone(2.2, 26, c2, { x: Math.cos(a) * 9, y: 13, z: Math.sin(a) * 9, rx: Math.sin(a) * 0.2, rz: -Math.cos(a) * 0.2 }, 6); }
      b.sphere(1.6, GLOW, { y: 97 }, 8, 6);
      r = 12; break;
    }
    case "castle": {
      b.box(50, 14, 34, c1, { y: 7 }, 0.3);
      for (let i = 0; i < 10; i++) { b.box(3, 3, 3, c1, { x: -23 + i * 5.1, y: 15.5, z: 17 }); b.box(3, 3, 3, c1, { x: -23 + i * 5.1, y: 15.5, z: -17 }); }
      for (const [x, z] of [[-25, -17], [25, -17], [-25, 17], [25, 17]]) { b.cyl(5, 5.5, 26, c1, { x, y: 13, z }, s); b.cone(6.4, 10, c2, { x, y: 31, z }, s); b.box(1.2, 3, 0.4, GLOW, { x, y: 20, z: z + Math.sign(z) * 5.2 }); }
      b.box(16, 22, 16, c1, { y: 11 }, 0.3); b.cone(12.5, 14, c2, { y: 29, ry: Math.PI / 4 }, 4);
      b.box(6, 9, 0.6, "#4a3424", { y: 4.5, z: 17.2 }, 0.1);
      b.cyl(0.25, 0.25, 8, DARKW, { y: 40 }, 6); b.box(4, 2.4, 0.2, c2, { x: 2, y: 42.5 });
      r = 30; break;
    }
    case "bridgeRuin": {
      for (let i = 0; i < 5; i++) {
        const x = -60 + i * 30, h = 26 + R() * 10;
        b.box(7, h, 9, c1, { x, y: h / 2 }, 0.4);
        if (i < 4 && R() < 0.75) { const pts: [number, number][] = []; for (let k2 = 0; k2 <= 8; k2++) { const a = Math.PI * (k2 / 8); pts.push([x + 15 - Math.cos(a) * 11.5, h - 9 + Math.sin(a) * 8]); } for (let k2 = 0; k2 < 8; k2++) { const [x0, y0] = pts[k2], [x1, y1] = pts[k2 + 1]; b.box(Math.hypot(x1 - x0, y1 - y0) + 0.8, 2.6, 9, c2, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, rz: Math.atan2(y1 - y0, x1 - x0) }); } b.box(31, 2.4, 10, c1, { x: x + 15, y: h + 1 }, 0.2); }
        b.ico(4, "#4f8a3a", { x, y: h + 2 }, 0);
      }
      r = 70; break;
    }
  }
  return { geo: b.build(), spin, r };
}
