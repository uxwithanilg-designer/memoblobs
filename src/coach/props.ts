// Cliffhanger Coach's scenery, all built from code: trees for every region (pines with and without snow, palms, maples,
// cherry blossoms, jungle giants, cacti, birches, cypresses, olive puffs, lavender rows, dead trees, crystals), bushes,
// flowers, rocks, boulders and ice, houses, chalets, barns, windmills, lighthouses, stone lanterns, shrines, stilt huts,
// towers, neon signs, domes, radar masts, hay bales, sailboats and icebergs, lamp posts; the giant landmarks on the
// horizon; the bus shelter; and the animals that wander across the road. Magenta takes each copy's main colour, cyan
// its second colour, yellow glows at night.
import * as THREE from "three";
import { Builder } from "./geo";
import { BODY, GLOW, TRIM } from "./models";
import type { AnimalKind, FarKind, PropKind } from "./regions";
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
    case "pine": case "pineSnow": {
      b.cyl(0.22, 0.3, 2.2, BARK, { y: 1.1 }, 6);
      const tiers = [[2.4, 3.0, 2.6], [1.9, 2.6, 4.2], [1.3, 2.2, 5.6], [0.7, 1.6, 6.8]];
      for (const [r, h, y] of tiers) {
        b.cone(r, h, BODY, { y }, s);
        if (k === "pineSnow") b.cone(r * 0.72, h * 0.45, WHITE, { y: y + h * 0.3 }, s);
      }
      break;
    }
    case "palm": {
      let x = 0, y = 0;
      for (let i = 0; i < 6; i++) { const lean = 0.08 + i * 0.05; b.cyl(0.2 - i * 0.015, 0.24 - i * 0.015, 1.3, i % 2 ? BARK : "#8a6a48", { x, y: y + 0.65, rz: -lean }, 7); x += Math.sin(lean) * 1.3; y += Math.cos(lean) * 1.25; }
      for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; b.box(0.55, 0.06, 2.8, BODY, { x: x + Math.sin(a) * 1.2, y: y - 0.25, z: Math.cos(a) * 1.2, ry: a, rx: 0.45 }, 0.02); b.box(0.4, 0.06, 1.4, TRIM, { x: x + Math.sin(a) * 2.3, y: y - 0.9, z: Math.cos(a) * 2.3, ry: a, rx: 0.9 }, 0.02); }
      for (let i = 0; i < 3; i++) b.sphere(0.18, "#6a4a2a", { x: x + Math.cos(i * 2.1) * 0.22, y: y - 0.2, z: Math.sin(i * 2.1) * 0.22 }, 6, 5);
      break;
    }
    case "maple": case "sakura": case "puffTree": {
      const trunk = k === "sakura" ? BARK2 : BARK, h = k === "puffTree" ? 2.0 : 2.6;
      b.cyl(0.24, 0.36, h, trunk, { y: h / 2 }, 7);
      if (k !== "puffTree") { b.cyl(0.12, 0.16, 1.6, trunk, { x: 0.5, y: h + 0.3, rz: -0.6 }, 6); b.cyl(0.12, 0.16, 1.6, trunk, { x: -0.45, y: h + 0.3, rz: 0.6 }, 6); }
      const blobs = k === "puffTree" ? [[0, h + 1.5, 0, 2.0]] : [[0, h + 1.9, 0, 2.1], [1.3, h + 1.3, 0.3, 1.5], [-1.2, h + 1.4, -0.3, 1.6], [0.2, h + 1.2, 1.2, 1.4], [-0.3, h + 1.3, -1.2, 1.4]];
      for (const [x, y, z, r] of blobs) b.ico(r, BODY, { x, y, z }, low ? 0 : 1);
      if (k === "sakura") for (let i = 0; i < 6; i++) b.ico(0.5, TRIM, { x: Math.cos(i) * 1.6, y: h + 1.5 + Math.sin(i * 3) * 0.6, z: Math.sin(i) * 1.6 }, 0);
      break;
    }
    case "broadleaf": {
      b.cyl(0.35, 0.55, 7, BARK, { y: 3.5 }, 7);
      for (const [x, z, r] of [[0, 0, 3.2], [2.2, 0.8, 2.2], [-2.0, -0.6, 2.4], [0.4, -2.0, 2.0], [-0.6, 2.0, 2.0]]) b.sphere(r, BODY, { x, y: 7.6, z, sy: 0.45 }, s, 6);
      for (let i = 0; i < 4; i++) b.cyl(0.04, 0.04, 3, TRIM, { x: Math.cos(i * 1.7) * 2, y: 5.6, z: Math.sin(i * 1.7) * 2 }, 4);
      b.box(1.8, 0.12, 0.5, "#4a8a3a", { x: 0.9, y: 0.3, rz: 0.3 }, 0.02);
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
      for (let i = 0; i < 6; i++) b.box(0.34, 0.06, 0.06, "#2a2a2a", { y: 0.7 + i * 0.8, z: 0.17, rz: (i % 2 ? 0.2 : -0.2) });
      b.sphere(1.5, BODY, { y: 6.2, sy: 1.5 }, s, 7); b.sphere(1.1, BODY, { y: 5.0, x: 0.6, sy: 1.2 }, s, 6);
      break;
    }
    case "cypress": b.cyl(0.18, 0.22, 1.0, BARK, { y: 0.5 }, 6); b.lathe([[0, 0], [0.9, 0.5], [1.1, 2.5], [0.8, 5.0], [0.3, 6.6], [0, 7.2]], BODY, { y: 0.6 }, s); break;
    case "bush": for (const [x, y, z, r] of [[0, 0.6, 0, 0.9], [0.7, 0.45, 0.2, 0.65], [-0.6, 0.5, -0.2, 0.7], [0.1, 0.4, 0.7, 0.55]]) b.ico(r, BODY, { x, y, z }, low ? 0 : 1); break;
    case "flowers": {
      b.sphere(0.9, "#4f9a3a", { y: 0.1, sy: 0.35 }, 8, 5);
      for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.25 + (i % 3) * 0.22; b.cyl(0.02, 0.02, 0.5, "#3a7a2a", { x: Math.cos(a) * r, y: 0.35, z: Math.sin(a) * r }, 3); b.ico(0.13, i % 2 ? BODY : TRIM, { x: Math.cos(a) * r, y: 0.62, z: Math.sin(a) * r }, 0); }
      break;
    }
    case "lavender": {
      b.box(3.0, 0.5, 0.9, "#5a7a3a", { y: 0.25 }, 0.2);
      for (let i = 0; i < 9; i++) for (const z of [-0.2, 0.2]) b.cone(0.12, 0.8, BODY, { x: -1.3 + i * 0.32, y: 0.85, z: z + (i % 2) * 0.08 }, 5);
      break;
    }
    case "deadTree": {
      b.cyl(0.18, 0.35, 4.5, "#2a2224", { y: 2.25 }, 6);
      b.cyl(0.08, 0.14, 2.2, "#2a2224", { x: 0.7, y: 3.8, rz: -0.8 }, 5); b.cyl(0.08, 0.14, 1.8, "#2a2224", { x: -0.6, y: 3.2, rz: 0.9 }, 5); b.cyl(0.06, 0.1, 1.4, "#2a2224", { x: 0.2, y: 4.9, rz: 0.3 }, 5);
      b.sphere(0.12, GLOW, { x: 1.45, y: 4.5 }, 6, 5); b.sphere(0.1, GLOW, { x: -1.25, y: 3.8 }, 6, 5);
      break;
    }
    case "crystal": for (const [x, z, h, r] of [[0, 0, 4.2, 0.55], [0.8, 0.3, 2.6, 0.4], [-0.7, -0.2, 3.0, 0.45], [0.2, -0.8, 2.0, 0.32]]) b.cone(r, h, BODY, { x, y: h / 2, z, rz: x * 0.25 }, 5); b.sphere(0.25, GLOW, { y: 0.4 }, 6, 5); break;
    case "rock": b.ico(1, BODY, { y: 0.4, sy: 0.7 }, 0); b.ico(0.6, BODY, { x: 0.8, y: 0.25, z: 0.3, sy: 0.7 }, 0); break;
    case "boulder": b.ico(2.2, BODY, { y: 1.2, sy: 0.75 }, 1); b.ico(1.0, TRIM, { x: 1.6, y: 0.5, z: 0.6 }, 0); break;
    case "iceRock": b.ico(1.6, "#d8ecff", { y: 0.9, sy: 0.9 }, 0); b.ico(0.9, "#a8d0f0", { x: 1.1, y: 0.5, z: 0.4 }, 0); b.cone(0.5, 2.4, "#e8f4ff", { x: -0.6, y: 1.4 }, 5); break;
    case "house": {
      b.box(6, 3.6, 5.5, BODY, { y: 1.8 }, 0.08);
      gable(b, 6, 5.5, 3.6, 2.2, TRIM);
      b.box(1.1, 2.0, 0.1, "#6a4a32", { y: 1.0, z: 2.78 }, 0.03);
      windows(b, 6, 2.4, 5.5, 1.0, 1, 3, true);
      b.box(0.7, 1.6, 0.7, "#9a5a4a", { x: 1.8, y: 5.2 }, 0.05);
      b.box(6.4, 0.2, 0.6, WHITE, { y: 3.6, z: 2.8 });
      break;
    }
    case "chalet": {
      b.box(6.5, 2.0, 6, STONE, { y: 1.0 }, 0.08);
      b.box(6.4, 2.2, 5.9, BODY, { y: 3.1 }, 0.06);
      gable(b, 6.4, 5.9, 4.2, 3.4, TRIM, 0.9);
      b.box(7.0, 0.15, 1.2, "#5a3a22", { y: 2.2, z: 3.4 });
      for (let i = 0; i < 8; i++) b.box(0.08, 0.8, 0.08, "#5a3a22", { x: -3.3 + i * 0.95, y: 2.65, z: 3.95 });
      b.box(7.0, 0.1, 0.1, "#5a3a22", { y: 3.05, z: 3.95 });
      windows(b, 6.4, 2.0, 5.9, 2.1, 1, 3, true);
      for (let i = 0; i < 3; i++) b.box(1.0, 0.25, 0.3, "#ff4a5a", { x: -2 + i * 2, y: 2.4, z: 3.15 }, 0.05);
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
    case "lighthouse": {
      for (let i = 0; i < 6; i++) b.cyl(1.7 - i * 0.12, 1.82 - i * 0.12, 2.4, i % 2 ? WHITE : BODY, { y: 1.2 + i * 2.4 }, s + 2);
      b.cyl(1.4, 1.4, 0.25, DARKW, { y: 14.5 }, s + 2);
      b.cyl(0.95, 0.95, 1.6, GLOW, { y: 15.4 }, s + 2);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; b.box(0.08, 1.6, 0.08, DARKW, { x: Math.cos(a) * 0.98, y: 15.4, z: Math.sin(a) * 0.98 }); }
      b.cone(1.2, 1.4, TRIM, { y: 16.9 }, s + 2);
      b.torus(1.45, 0.06, DARKW, { y: 14.9, rx: Math.PI / 2 }, Math.PI * 2, 16);
      b.box(4.4, 2.6, 4.0, WHITE, { x: 2.8, y: 1.3 }, 0.08); gable(b, 4.4, 4.0, 2.6, 1.4, TRIM, 0.2);
      break;
    }
    case "lantern": {
      b.box(1.0, 0.25, 1.0, STONE, { y: 0.12 }, 0.04); b.cyl(0.2, 0.25, 1.4, STONE, { y: 0.95 }, 8);
      b.box(1.0, 0.18, 1.0, STONE, { y: 1.7 }, 0.04); b.box(0.75, 0.7, 0.75, GLOW, { y: 2.15 }, 0.03);
      for (const [x, z] of [[-0.33, -0.33], [0.33, -0.33], [-0.33, 0.33], [0.33, 0.33]]) b.box(0.12, 0.7, 0.12, STONE, { x, y: 2.15, z });
      b.cone(0.9, 0.6, STONE, { y: 2.85 }, 4); b.sphere(0.12, STONE, { y: 3.25 }, 6, 5);
      break;
    }
    case "shrine": {
      for (let i = 0; i < 3; i++) { const w = 6 - i * 1.6, y = i * 3.2; b.box(w * 0.7, 2.6, w * 0.7, BODY, { y: y + 1.3 }, 0.05); b.cone(w * 0.82, 1.2, TRIM, { y: y + 3.0, ry: Math.PI / 4 }, 4); windows(b, w * 0.7, 1.6, w * 0.7, y + 0.6, 1, 2, true); }
      b.cyl(0.08, 0.12, 2.6, "#d8b04a", { y: 10.5 }, 6);
      break;
    }
    case "hut": {
      for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) b.cyl(0.18, 0.2, 2.4, BARK, { x, y: 1.2, z }, 6);
      b.box(5, 0.3, 5, "#8a6a40", { y: 2.4 });
      b.box(4.2, 2.4, 4.2, BODY, { y: 3.75 }, 0.06);
      b.cone(4.0, 2.8, TRIM, { y: 6.3, ry: Math.PI / 4 }, 4);
      b.box(1.0, 1.6, 0.1, "#3a2a1a", { y: 3.4, z: 2.12 });
      b.box(0.8, 0.12, 2.6, "#8a6a40", { y: 1.2, z: 3.4, rx: 0.5 });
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
    case "neonSign": {
      b.cyl(0.25, 0.3, 7, DARKW, { y: 3.5 }, 8);
      b.box(7, 3.2, 0.5, DARKW, { y: 8.4 }, 0.1);
      b.box(6.3, 2.6, 0.55, GLOW, { y: 8.4 }, 0.08);
      b.box(5.0, 0.4, 0.6, BODY, { y: 8.9 }); b.box(3.6, 0.4, 0.6, BODY, { y: 7.9 });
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
    case "haybale": b.cyl(0.9, 0.9, 1.4, "#e8c870", { y: 0.9, rz: Math.PI / 2 }, s + 2); b.torus(0.9, 0.04, "#b89848", { y: 0.9, ry: Math.PI / 2 }, Math.PI * 2, 14); break;
    case "sailboat": {
      b.extrude([[-1.2, 0.8], [1.2, 0.8], [0.8, 0], [-0.8, 0]], 6, BODY, { y: -0.2 }, 0.1);
      b.box(2.0, 0.12, 5.4, "#c8a878", { y: 0.65 });
      b.cyl(0.08, 0.08, 8, "#e8e4dc", { y: 4.6 }, 6);
      b.extrude([[0, 0], [0, 7], [3.2, 0]], 0.06, WHITE, { y: 1.2, x: 0.08, ry: Math.PI / 2 });
      b.extrude([[0, 0], [0, 5.2], [-2.0, 0]], 0.06, TRIM, { y: 1.4, ry: Math.PI / 2, z: 0.2 });
      break;
    }
    case "iceberg": b.ico(6, "#f2f8ff", { y: 1.5, sy: 0.7 }, 1); b.cone(3.5, 7, "#e0f0ff", { x: 2, y: 5 }, 5); b.ico(3, "#a8d8f8", { x: -4, y: 0.5, sy: 0.6 }, 0); break;
    case "lampPost": {
      b.cyl(0.12, 0.16, 6, DARKW, { y: 3 }, 6);
      b.box(1.8, 0.12, 0.12, DARKW, { y: 6.0, x: 0.8 });
      b.box(0.7, 0.2, 0.4, DARKW, { y: 5.9, x: 1.6 }, 0.05);
      b.box(0.6, 0.06, 0.32, GLOW, { y: 5.78, x: 1.6 });
      break;
    }
  }
  return b.build();
}

/** a giant landmark for the horizon ring (seeded so the ring isn't a row of clones) */
export function farModel(k: FarKind, seed: number, c1: string, c2: string, low: boolean): THREE.BufferGeometry {
  const b = new Builder(), R = rng(seed * 31 + 7), s = low ? 7 : 10;
  const jag = (g: THREE.BufferGeometry, amt: number) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > -0.45 && y < 0.45) { p.setX(i, p.getX(i) * (1 + (R() - 0.5) * amt)); p.setZ(i, p.getZ(i) * (1 + (R() - 0.5) * amt)); } }
    g.computeVertexNormals(); return g;
  };
  switch (k) {
    case "peaks": case "snowpeaks": case "glaciers": {
      const n = 2 + Math.floor(R() * 3);
      for (let i = 0; i < n; i++) {
        const h = 0.6 + R() * 0.5, r = 0.35 + R() * 0.25, x = (R() - 0.5) * 1.4, z = (R() - 0.5) * 0.6;
        b.add(jag(new THREE.ConeGeometry(r, h, s, 3), 0.35), i % 2 ? c2 : c1, { x, y: h / 2, z });
        if (k !== "peaks") b.add(jag(new THREE.ConeGeometry(r * 0.42, h * 0.38, s, 2), 0.3), k === "glaciers" ? "#e8f4ff" : "#f8fbff", { x, y: h - h * 0.19 + 0.005, z });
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
    case "hills": case "terraces": {
      for (let i = 0; i < 3; i++) {
        const w = 0.5 + R() * 0.5, x = (i - 1) * 0.7 + (R() - 0.5) * 0.3;
        if (k === "terraces") for (let t = 0; t < 4; t++) b.cyl(w * (1 - t * 0.2), w * (1 - t * 0.2) + 0.03, 0.08, t % 2 ? c1 : c2, { x, y: 0.04 + t * 0.08 }, s);
        else b.sphere(w, i % 2 ? c1 : c2, { x, y: 0, sy: 0.45 + R() * 0.2 }, s, 6);
      }
      if (k === "terraces") { b.box(0.08, 0.1, 0.08, "#c84a3a", { y: 0.38 }); b.cone(0.1, 0.06, "#3a3a48", { y: 0.46 }, 4); }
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
    case "dunes": case "spires": {
      for (let i = 0; i < 3; i++) b.sphere(0.5 + R() * 0.4, i % 2 ? c1 : c2, { x: (i - 1) * 0.8, y: 0, sy: 0.25 + R() * 0.15, sz: 0.6 }, s, 6);
      if (k === "spires") for (let i = 0; i < 3; i++) { const h = 0.5 + R() * 0.5, x = (R() - 0.5) * 1.2; b.cone(0.05, h, "#d8dce8", { x, y: h / 2 }, 6); b.sphere(0.02, GLOW, { x, y: h }, 4, 3); }
      if (k === "spires" && R() < 0.5) { b.cyl(0.04, 0.04, 0.4, "#f4f4f8", { x: 0.5, y: 0.25 }, 8); b.cone(0.04, 0.1, "#ff5a3a", { x: 0.5, y: 0.5 }, 8); }
      break;
    }
    case "stacks": {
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

/** the bus shelter: roof, glass, bench, a timetable board, the stop sign post (the number is a separate plate) */
export function shelterModel(): THREE.BufferGeometry {
  const b = new Builder();
  b.box(5.2, 0.18, 2.2, BODY, { y: 2.85 }, 0.06);
  b.box(5.4, 0.08, 2.4, TRIM, { y: 2.98 }, 0.03);
  for (const x of [-2.4, 2.4]) for (const z of [-0.9, 0.9]) b.cyl(0.07, 0.07, 2.8, "#3a3e48", { x, y: 1.4, z }, 8);
  b.box(4.8, 1.8, 0.05, "#a8d4f0", { y: 1.4, z: -1.0 });
  b.box(0.05, 1.8, 1.8, "#a8d4f0", { x: -2.45, y: 1.4 });
  b.box(3.2, 0.12, 0.55, "#c8823a", { y: 0.55, z: -0.55 }, 0.03); b.box(3.2, 0.5, 0.08, "#c8823a", { y: 0.85, z: -0.85 }, 0.02);
  for (const x of [-1.4, 1.4]) b.box(0.08, 0.5, 0.4, "#3a3e48", { x, y: 0.27, z: -0.55 });
  b.box(1.0, 1.4, 0.08, GLOW, { x: 2.0, y: 1.6, z: -0.98 });
  b.cyl(0.08, 0.08, 3.6, "#3a3e48", { x: 3.3, y: 1.8, z: 0.9 }, 8);
  b.box(0.9, 0.9, 0.1, "#3a3e48", { x: 3.3, y: 3.5, z: 0.9 }, 0.08);
  b.box(4.6, 0.12, 2.0, "#c8ccd4", { y: 0.06 });
  return b.build();
}

export function animalModel(k: AnimalKind): THREE.BufferGeometry {
  const b = new Builder();
  const legs = (h: number, w: number, l: number, c: string) => { for (const x of [-w, w]) for (const z of [-l, l]) b.cyl(0.07, 0.06, h, c, { x, y: h / 2, z }, 6); };
  switch (k) {
    case "sheep": legs(0.5, 0.25, 0.4, "#2a2a2a"); for (let i = 0; i < 6; i++) b.ico(0.42, "#f4f2ea", { x: (i % 2 - 0.5) * 0.35, y: 0.85 + (i % 3) * 0.05, z: (Math.floor(i / 2) - 1) * 0.35 }, 0); b.box(0.32, 0.36, 0.4, "#2a2a2a", { y: 0.95, z: 0.72 }, 0.1); for (const s of [-1, 1]) b.sphere(0.04, "#ffffff", { x: s * 0.1, y: 1.02, z: 0.92 }, 5, 4); break;
    case "cow": legs(0.7, 0.4, 0.75, "#f4f0e8"); b.box(1.0, 0.8, 1.9, "#f4f0e8", { y: 1.1 }, 0.25); b.sphere(0.32, "#2a2a2a", { x: 0.3, y: 1.3, z: 0.2, sy: 0.6 }, 8, 6); b.sphere(0.28, "#2a2a2a", { x: -0.35, y: 1.0, z: -0.5, sy: 0.7 }, 8, 6); b.box(0.5, 0.55, 0.6, "#f4f0e8", { y: 1.35, z: 1.15 }, 0.15); b.box(0.42, 0.25, 0.2, "#f0a8a8", { y: 1.2, z: 1.48 }, 0.08); for (const s of [-1, 1]) b.cone(0.05, 0.2, "#e8e0c8", { x: s * 0.2, y: 1.72, z: 1.1, rz: -s * 0.5 }, 5); break;
    case "deer": legs(0.85, 0.25, 0.55, "#8a5a32"); b.box(0.6, 0.6, 1.4, "#a8703a", { y: 1.2 }, 0.2); b.box(0.32, 0.4, 0.5, "#a8703a", { y: 1.75, z: 0.85, rx: -0.4 }, 0.1); for (const s of [-1, 1]) { b.cyl(0.025, 0.025, 0.6, "#e8d8b8", { x: s * 0.15, y: 2.2, z: 0.85, rz: -s * 0.4 }, 4); b.cyl(0.02, 0.02, 0.3, "#e8d8b8", { x: s * 0.3, y: 2.35, z: 0.95, rz: -s * 1.0 }, 4); } b.sphere(0.12, "#ffffff", { y: 1.3, z: -0.72 }, 6, 5); break;
    case "penguin": b.capsule(0.32, 0.5, "#1e2230", { y: 0.62 }, 10); b.sphere(0.27, "#f6f4ee", { y: 0.6, z: 0.12, sz: 0.7, sy: 1.4 }, 10, 8); b.cone(0.07, 0.2, "#ffb02a", { y: 1.02, z: 0.32, rx: Math.PI / 2 }, 6); for (const s of [-1, 1]) { b.box(0.08, 0.4, 0.2, "#1e2230", { x: s * 0.33, y: 0.65, rz: s * 0.3 }, 0.04); b.box(0.16, 0.05, 0.22, "#ffb02a", { x: s * 0.12, y: 0.03, z: 0.08 }); } break;
    case "goat": legs(0.55, 0.2, 0.4, "#5a4a3a"); b.box(0.5, 0.5, 1.1, "#e8e0d0", { y: 0.9 }, 0.18); b.box(0.28, 0.32, 0.45, "#e8e0d0", { y: 1.35, z: 0.6, rx: -0.3 }, 0.08); for (const s of [-1, 1]) b.torus(0.12, 0.03, "#8a7a6a", { x: s * 0.1, y: 1.6, z: 0.5, ry: Math.PI / 2 }, Math.PI, 6); b.cone(0.05, 0.2, "#e8e0d0", { y: 1.05, z: 0.85, rx: Math.PI }, 4); break;
  }
  return b.build();
}
