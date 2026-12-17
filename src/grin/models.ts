// Grinjack's models, built from rounded boxes, cylinders, spheres, cones, tori and extrusions. Magenta parts take
// each copy's body colour, cyan its trim and yellow glows in the trim colour. The props of all twelve levels (office
// chairs, water coolers, vending machines, parked cars, pool floats, ball pits, slides, cubicles, party cakes, hotel
// doors, arcade cabinets, claw machines, hospital beds, monoliths...), the six things that live in the halls, every
// pickup, the exit door, Grinjack himself (a lanky jack-in-the-box on a coiled spring with a painted grin, a jester hat
// and a wind-up crank), the explorer you play and the eight light guns you hold.
import * as THREE from "three";
import { Builder } from "./geo";
import type { EntityKind, PropKind } from "./levels";
import type { BombId, GunId } from "./gear";

const BODY = "#ff00ff", TRIM = "#00ffff", GLOW = "#ffff00";
const DARK = "#26242a", STEEL = "#9aa0a8", CHROME = "#d8dde4", WHITE = "#f2f0ea", BLACK = "#141216", WOOD = "#8a5a34", RUBBER = "#1c1c20";

function heartShape(s: number): [number, number][] {
  const p: [number, number][] = [];
  for (let i = 0; i < 28; i++) { const t = (i / 28) * Math.PI * 2; p.push([16 * Math.pow(Math.sin(t), 3) * s / 16, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * s / 16]); }
  return p;
}
function starShape(r: number, r2: number, n = 5): [number, number][] {
  const p: [number, number][] = [];
  for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2 + Math.PI / 2, rr = i % 2 ? r2 : r; p.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
  return p;
}
/** a grin: a crescent of mouth with a row of teeth along its top edge, facing +z */
function grin(b: Builder, w: number, h: number, z: number, y: number, mouth: string, teeth: string, n = 9, o: { rx?: number } = {}) {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 14; i++) { const t = i / 14, x = (t - 0.5) * w; pts.push([x, -Math.pow(Math.abs(t - 0.5) * 2, 2) * h * 0.35 + h * 0.18]); }
  for (let i = 14; i >= 0; i--) { const t = i / 14, x = (t - 0.5) * w * 0.94; pts.push([x, -h * 0.55 + Math.pow(Math.abs(t - 0.5) * 2, 1.6) * h * 0.7]); }
  b.extrude(pts, 0.03, mouth, { y, z, rx: o.rx ?? 0 });
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, x = (t - 0.5) * w * 0.9, top = -Math.pow(Math.abs(t - 0.5) * 2, 2) * h * 0.35 + h * 0.16;
    b.box(w / n * 0.78, h * 0.22, 0.03, teeth, { x, y: y + top - h * 0.1, z: z + 0.02, rx: o.rx ?? 0 });
  }
}

// ---------------------------------------------------------------- props
export function propModel(kind: PropKind, low: boolean): THREE.BufferGeometry {
  const b = new Builder(false, low ? 0.6 : 1);
  switch (kind) {
    case "chair": {
      b.box(0.5, 0.08, 0.48, BODY, { y: 0.48 }, 0.04).box(0.46, 0.55, 0.07, BODY, { y: 0.82, z: -0.22, rx: -0.12 }, 0.04);
      b.cyl(0.03, 0.03, 0.4, STEEL, { y: 0.26 }, 8);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; b.box(0.04, 0.03, 0.3, DARK, { x: Math.sin(a) * 0.15, y: 0.06, z: Math.cos(a) * 0.15, ry: a }); b.sphere(0.035, BLACK, { x: Math.sin(a) * 0.29, y: 0.035, z: Math.cos(a) * 0.29 }, 6, 4); }
      b.box(0.05, 0.05, 0.3, DARK, { x: 0.27, y: 0.62, z: -0.02 }).box(0.05, 0.05, 0.3, DARK, { x: -0.27, y: 0.62, z: -0.02 });
      break;
    }
    case "desk": {
      b.box(1.5, 0.05, 0.72, WOOD, { y: 0.74 }, 0.01).box(0.05, 0.72, 0.66, DARK, { x: -0.7, y: 0.37 }).box(0.42, 0.62, 0.62, DARK, { x: 0.52, y: 0.38 });
      for (let i = 0; i < 3; i++) b.box(0.36, 0.16, 0.02, STEEL, { x: 0.52, y: 0.58 - i * 0.19, z: 0.31 });
      b.box(0.56, 0.36, 0.06, DARK, { y: 1.02, z: -0.2 }, 0.02).box(0.5, 0.3, 0.02, "#22344a", { y: 1.02, z: -0.165 }).cyl(0.03, 0.03, 0.12, DARK, { y: 0.82, z: -0.22 }, 6);
      b.box(0.42, 0.02, 0.14, "#3a3a40", { y: 0.775, z: 0.12 }).box(0.06, 0.02, 0.09, "#3a3a40", { x: 0.3, y: 0.775, z: 0.14 });
      b.cyl(0.04, 0.035, 0.1, BODY, { x: -0.5, y: 0.82, z: 0.1 }, 8);
      break;
    }
    case "cone": {
      b.box(0.36, 0.04, 0.36, "#e8541e", { y: 0.02 }).cone(0.14, 0.62, "#ff6a24", { y: 0.33 }, 12);
      b.cyl(0.095, 0.115, 0.08, WHITE, { y: 0.26 }, 12).cyl(0.06, 0.075, 0.07, WHITE, { y: 0.44 }, 12);
      break;
    }
    case "cooler": {
      b.box(0.34, 0.9, 0.34, WHITE, { y: 0.45 }, 0.04).box(0.2, 0.1, 0.05, "#c8ccd2", { y: 0.62, z: 0.17 });
      b.box(0.04, 0.05, 0.05, "#3a7ad8", { x: -0.05, y: 0.62, z: 0.2 }).box(0.04, 0.05, 0.05, "#d83a3a", { x: 0.05, y: 0.62, z: 0.2 });
      b.cyl(0.15, 0.15, 0.42, "#8ac8ff", { y: 1.12 }, 14).sphere(0.15, "#8ac8ff", { y: 1.33, sy: 0.4 }, 12, 6).cyl(0.05, 0.05, 0.06, "#8ac8ff", { y: 0.93 }, 8);
      break;
    }
    case "locker": {
      b.box(0.52, 1.9, 0.44, BODY, { y: 0.95 }, 0.02);
      b.box(0.012, 1.8, 0.01, DARK, { y: 0.95, z: 0.222 });
      for (const sx of [-0.13, 0.13]) { for (let i = 0; i < 4; i++) b.box(0.16, 0.015, 0.01, DARK, { x: sx, y: 1.6 + i * 0.05, z: 0.222 }); b.box(0.03, 0.12, 0.03, STEEL, { x: sx + 0.08, y: 1.0, z: 0.23 }); }
      break;
    }
    case "box": {
      b.box(0.6, 0.45, 0.5, "#b88a58", { y: 0.225 }, 0.02).box(0.61, 0.06, 0.08, "#d8c8a0", { y: 0.45 }).box(0.5, 0.36, 0.42, "#a87a48", { x: 0.05, y: 0.63, ry: 0.4 }, 0.02);
      b.box(0.51, 0.05, 0.07, "#d8c8a0", { x: 0.05, y: 0.81, ry: 0.4 });
      break;
    }
    case "cabinet": {
      b.box(0.5, 1.32, 0.6, "#7a8088", { y: 0.66 }, 0.02);
      for (let i = 0; i < 4; i++) { b.box(0.44, 0.28, 0.02, "#8a9098", { y: 0.2 + i * 0.31, z: 0.3 }); b.box(0.14, 0.03, 0.03, CHROME, { y: 0.27 + i * 0.31, z: 0.32 }); b.box(0.1, 0.05, 0.01, WHITE, { y: 0.2 + i * 0.31, z: 0.312 }); }
      break;
    }
    case "plant": {
      b.cyl(0.2, 0.15, 0.36, BODY, { y: 0.18 }, 12).cyl(0.19, 0.19, 0.03, "#3a2a1a", { y: 0.35 }, 12);
      for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; b.sphere(0.2, i % 2 ? "#3a8a3a" : "#4aa048", { x: Math.sin(a) * 0.14, y: 0.62 + (i % 3) * 0.14, z: Math.cos(a) * 0.14, sx: 0.6, sy: 1.4, sz: 0.4, ry: a, rz: 0.4 }, 7, 5); }
      break;
    }
    case "wetsign": {
      b.box(0.36, 0.62, 0.02, "#ffd21e", { y: 0.31, z: 0.1, rx: 0.2 }).box(0.36, 0.62, 0.02, "#ffd21e", { y: 0.31, z: -0.1, rx: -0.2 });
      b.box(0.24, 0.05, 0.01, BLACK, { y: 0.5, z: 0.165, rx: 0.2 }).sphere(0.04, BLACK, { y: 0.4, z: 0.15, s: 1 }, 6, 4).box(0.02, 0.14, 0.01, BLACK, { y: 0.3, z: 0.13, rx: 0.2, rz: 0.5 });
      break;
    }
    case "vending": {
      b.box(1.0, 1.9, 0.8, BODY, { y: 0.95 }, 0.04).box(0.64, 1.3, 0.02, "#b8e4ff", { x: -0.14, y: 1.1, z: 0.4 });
      for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) b.box(0.11, 0.16, 0.1, ["#ff4a5a", "#ffd23a", "#4ad86a", "#3a8aff", "#ff8a3a"][(r + c) % 5], { x: -0.37 + c * 0.155, y: 0.6 + r * 0.24, z: 0.34 });
      b.box(0.2, 0.5, 0.03, DARK, { x: 0.36, y: 1.2, z: 0.41 }).box(0.6, 0.16, 0.03, GLOW, { y: 1.78, z: 0.41 }).box(0.5, 0.12, 0.04, DARK, { x: -0.1, y: 0.2, z: 0.41 });
      break;
    }
    case "sofa": {
      b.box(1.7, 0.42, 0.8, BODY, { y: 0.21 }, 0.08).box(1.7, 0.55, 0.22, BODY, { y: 0.62, z: -0.3 }, 0.08);
      b.box(0.22, 0.6, 0.8, BODY, { x: -0.86, y: 0.3 }, 0.08).box(0.22, 0.6, 0.8, BODY, { x: 0.86, y: 0.3 }, 0.08);
      b.box(0.74, 0.14, 0.6, TRIM, { x: -0.38, y: 0.48, z: 0.06 }, 0.05).box(0.74, 0.14, 0.6, TRIM, { x: 0.38, y: 0.48, z: 0.06 }, 0.05);
      break;
    }
    case "tv": {
      b.box(0.8, 0.5, 0.42, "#5a4a3a", { y: 0.25 }, 0.02).box(0.66, 0.54, 0.5, "#2a2a2e", { y: 0.78 }, 0.06).box(0.52, 0.4, 0.02, GLOW, { y: 0.79, z: 0.25 });
      b.cyl(0.008, 0.008, 0.4, STEEL, { x: -0.1, y: 1.2, rz: 0.4 }, 4).cyl(0.008, 0.008, 0.4, STEEL, { x: 0.1, y: 1.2, rz: -0.4 }, 4);
      break;
    }
    case "car": {
      b.box(1.8, 0.6, 4.1, BODY, { y: 0.55 }, 0.14).box(1.6, 0.5, 2.1, BODY, { y: 1.08, z: -0.2 }, 0.16).box(1.62, 0.36, 2.0, "#1e2a36", { y: 1.1, z: -0.2 }, 0.1);
      for (const x of [-0.82, 0.82]) for (const z of [-1.3, 1.3]) b.cyl(0.33, 0.33, 0.26, RUBBER, { x, y: 0.33, z, rz: Math.PI / 2 }, 14).cyl(0.18, 0.18, 0.27, CHROME, { x, y: 0.33, z, rz: Math.PI / 2 }, 10);
      b.box(0.36, 0.12, 0.04, "#fff4d0", { x: -0.6, y: 0.66, z: 2.06 }).box(0.36, 0.12, 0.04, "#fff4d0", { x: 0.6, y: 0.66, z: 2.06 }).box(0.36, 0.1, 0.04, "#d8202a", { x: -0.6, y: 0.7, z: -2.06 }).box(0.36, 0.1, 0.04, "#d8202a", { x: 0.6, y: 0.7, z: -2.06 });
      b.box(1.9, 0.1, 0.16, DARK, { y: 0.4, z: 2.08 }).box(1.9, 0.1, 0.16, DARK, { y: 0.4, z: -2.08 });
      break;
    }
    case "barrier": {
      b.extrude([[-0.3, 0], [0.3, 0], [0.12, 0.25], [0.1, 0.8], [-0.1, 0.8], [-0.12, 0.25]], 1.6, "#c8c4bc", { ry: Math.PI / 2 });
      for (let i = 0; i < 4; i++) b.box(0.02, 0.16, 0.24, i % 2 ? "#d82a2a" : WHITE, { x: 0.105, y: 0.6, z: -0.6 + i * 0.4 });
      break;
    }
    case "drum": {
      b.cyl(0.3, 0.3, 0.9, BODY, { y: 0.45 }, 14);
      for (const y of [0.15, 0.45, 0.75]) b.torus(0.302, 0.02, TRIM, { y, rx: Math.PI / 2 }, Math.PI * 2, 16);
      b.cyl(0.28, 0.28, 0.02, DARK, { y: 0.905 }, 14).cyl(0.04, 0.04, 0.03, STEEL, { x: 0.12, y: 0.92 }, 6);
      break;
    }
    case "ladder": {
      for (const x of [-0.25, 0.25]) { b.cyl(0.03, 0.03, 1.1, CHROME, { x, y: 0.55 }, 8); b.torus(0.25, 0.03, CHROME, { x, y: 1.1, z: 0.25, ry: Math.PI / 2 }, Math.PI, 10); }
      for (let i = 0; i < 4; i++) b.box(0.5, 0.03, 0.08, CHROME, { y: 0.15 + i * 0.25, z: 0.04 });
      break;
    }
    case "float": {
      b.torus(0.42, 0.15, BODY, { y: 0.12, rx: Math.PI / 2 }, Math.PI * 2, 20);
      for (let i = 0; i < 4; i++) b.torus(0.42, 0.152, TRIM, { y: 0.12, rx: Math.PI / 2, rz: (i / 4) * Math.PI * 2 }, 0.35, 5);
      break;
    }
    case "lounger": {
      b.box(0.65, 0.06, 1.3, WHITE, { y: 0.35, z: 0.25 }, 0.03).box(0.65, 0.06, 0.7, WHITE, { y: 0.6, z: -0.6, rx: -0.6 }, 0.03);
      b.box(0.6, 0.06, 1.25, BODY, { y: 0.4, z: 0.25 }, 0.03).box(0.6, 0.06, 0.65, BODY, { y: 0.64, z: -0.58, rx: -0.6 }, 0.03);
      for (const x of [-0.3, 0.3]) for (const z of [-0.5, 0.8]) b.cyl(0.025, 0.025, 0.35, CHROME, { x, y: 0.17, z }, 6);
      break;
    }
    case "ballpit": {
      b.cyl(1.35, 1.35, 0.5, BODY, { y: 0.25 }, 22, true).torus(1.35, 0.12, TRIM, { y: 0.5, rx: Math.PI / 2 }, Math.PI * 2, 24).cyl(1.3, 1.3, 0.05, "#3a3a4a", { y: 0.05 }, 20);
      const cols = ["#ff3a4a", "#ffd23a", "#3a8aff", "#4ad86a", "#ff8a3a", "#b06aff"];
      const n = low ? 22 : 44;
      for (let i = 0; i < n; i++) { const a = i * 2.399, r = Math.sqrt(i / n) * 1.18; b.sphere(0.11, cols[i % 6], { x: Math.cos(a) * r, y: 0.38 + (i % 3) * 0.06, z: Math.sin(a) * r }, 7, 5); }
      break;
    }
    case "slide": {
      for (const x of [-0.3, 0.3]) b.box(0.06, 1.8, 0.06, TRIM, { x, y: 0.9, z: -0.6 });
      for (let i = 0; i < 5; i++) b.box(0.6, 0.04, 0.08, TRIM, { y: 0.3 + i * 0.32, z: -0.6 });
      b.box(0.8, 0.08, 0.8, BODY, { y: 1.6, z: -0.4 }, 0.03);
      b.box(0.62, 0.06, 2.0, "#ffd23a", { y: 0.95, z: 0.55, rx: 0.62 }, 0.03).box(0.06, 0.2, 2.0, "#ffd23a", { x: -0.32, y: 1.05, z: 0.55, rx: 0.62 }).box(0.06, 0.2, 2.0, "#ffd23a", { x: 0.32, y: 1.05, z: 0.55, rx: 0.62 });
      break;
    }
    case "blocks": {
      const cols = ["#ff3a4a", "#3a8aff", "#ffd23a", "#4ad86a"];
      const pos = [[-0.22, 0.2, 0], [0.22, 0.2, 0.05], [0, 0.6, 0.02], [0.3, 0.2, -0.4]];
      pos.forEach(([x, y, z], i) => b.box(0.4, 0.4, 0.4, cols[i], { x, y, z, ry: i * 0.3 }, 0.04));
      break;
    }
    case "cubicle": {
      b.box(2.0, 1.3, 0.06, "#8a8ea0", { y: 0.65, z: -0.95 }, 0.02).box(0.06, 1.3, 1.9, "#8a8ea0", { x: -0.97, y: 0.65 }, 0.02).box(0.06, 1.3, 1.9, "#8a8ea0", { x: 0.97, y: 0.65 }, 0.02);
      b.box(2.02, 0.05, 0.08, STEEL, { y: 1.32, z: -0.95 }).box(0.08, 0.05, 1.92, STEEL, { x: -0.97, y: 1.32 }).box(0.08, 0.05, 1.92, STEEL, { x: 0.97, y: 1.32 });
      b.box(1.8, 0.05, 0.7, WOOD, { y: 0.74, z: -0.55 }).box(0.5, 0.32, 0.05, DARK, { y: 1.0, z: -0.8 }).box(0.44, 0.26, 0.02, "#22344a", { y: 1.0, z: -0.77 });
      b.box(0.3, 0.2, 0.02, WHITE, { x: -0.6, y: 1.05, z: -0.91 }).box(0.2, 0.2, 0.02, "#ffd23a", { x: 0.5, y: 1.1, z: -0.91 });
      break;
    }
    case "printer": {
      b.box(0.6, 0.6, 0.5, DARK, { y: 0.3 }).box(0.62, 0.36, 0.55, "#d8d8d0", { y: 0.78 }, 0.04).box(0.4, 0.04, 0.3, WHITE, { y: 0.98, z: 0.05 }).box(0.06, 0.03, 0.02, GLOW, { x: 0.22, y: 0.9, z: 0.28 });
      b.box(0.36, 0.02, 0.24, WHITE, { y: 0.66, z: 0.3, rx: 0.2 });
      break;
    }
    case "balloons": {
      b.cyl(0.08, 0.1, 0.06, DARK, { y: 0.03 }, 8);
      const cols = [BODY, TRIM, "#ffd23a", "#ff4a6a", "#4ad86a"];
      for (let i = 0; i < 5; i++) { const a = i * 1.3, r = 0.18 + (i % 2) * 0.1, y = 1.75 + (i % 3) * 0.22; b.sphere(0.2, cols[i], { x: Math.cos(a) * r, y, z: Math.sin(a) * r, sy: 1.18 }, 12, 8); b.cyl(0.004, 0.004, y - 0.2, WHITE, { x: Math.cos(a) * r * 0.5, y: (y - 0.2) / 2, z: Math.sin(a) * r * 0.5 }, 3); }
      break;
    }
    case "cake": {
      b.cyl(0.6, 0.6, 0.36, BODY, { y: 0.18 }, 20).cyl(0.42, 0.42, 0.3, WHITE, { y: 0.51 }, 18).cyl(0.26, 0.26, 0.24, BODY, { y: 0.78 }, 16);
      b.torus(0.6, 0.04, WHITE, { y: 0.36, rx: Math.PI / 2 }, Math.PI * 2, 20).torus(0.42, 0.035, TRIM, { y: 0.66, rx: Math.PI / 2 }, Math.PI * 2, 18);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; b.cyl(0.015, 0.015, 0.16, "#ff8ad8", { x: Math.cos(a) * 0.16, y: 0.98, z: Math.sin(a) * 0.16 }, 5).sphere(0.025, GLOW, { x: Math.cos(a) * 0.16, y: 1.08, z: Math.sin(a) * 0.16, sy: 1.6 }, 5, 4); }
      break;
    }
    case "gift": {
      b.box(0.5, 0.42, 0.5, BODY, { y: 0.21 }, 0.02).box(0.52, 0.06, 0.52, BODY, { y: 0.44 }, 0.02);
      b.box(0.08, 0.48, 0.52, TRIM, { y: 0.23 }).box(0.52, 0.48, 0.08, TRIM, { y: 0.23 });
      b.torus(0.08, 0.03, TRIM, { x: -0.07, y: 0.52, rz: 0.6 }, Math.PI * 2, 10).torus(0.08, 0.03, TRIM, { x: 0.07, y: 0.52, rz: -0.6 }, Math.PI * 2, 10);
      break;
    }
    case "pipe": {
      for (const [y, r] of [[2.2, 0.09], [2.45, 0.06], [0.5, 0.11]] as const) b.cyl(r, r, 3.6, y > 1 ? STEEL : "#7a5a3a", { y, z: 0, rz: Math.PI / 2 }, 10);
      b.torus(0.12, 0.03, "#d82a2a", { x: 0.6, y: 2.2, z: 0.12 }, Math.PI * 2, 10).cyl(0.13, 0.13, 0.1, DARK, { x: -1.1, y: 0.5, rz: Math.PI / 2 }, 10);
      for (const x of [-1.5, 0, 1.5]) b.box(0.04, 0.12, 0.16, DARK, { x, y: 2.3, z: -0.05 });
      break;
    }
    case "grate": {
      b.box(0.9, 0.02, 0.9, "#2a2c30", { y: 0.01 });
      for (let i = 0; i < 7; i++) b.box(0.84, 0.025, 0.035, "#4a4e54", { y: 0.02, z: -0.36 + i * 0.12 });
      break;
    }
    case "door": {
      b.box(1.0, 2.15, 0.06, BODY, { y: 1.075 }, 0.02).box(1.12, 0.07, 0.1, TRIM, { y: 2.18 }).box(0.07, 2.18, 0.1, TRIM, { x: -0.53, y: 1.09 }).box(0.07, 2.18, 0.1, TRIM, { x: 0.53, y: 1.09 });
      b.sphere(0.04, "#e8c070", { x: 0.38, y: 1.0, z: 0.05 }, 8, 6).box(0.16, 0.08, 0.01, "#e8c070", { y: 1.65, z: 0.035 });
      for (const y of [0.55, 1.45]) b.box(0.72, 0.62, 0.012, BODY, { y, z: 0.032 });
      break;
    }
    case "luggage": {
      b.box(0.44, 0.62, 0.26, BODY, { y: 0.37 }, 0.05).box(0.46, 0.04, 0.28, TRIM, { y: 0.45 });
      b.cyl(0.012, 0.012, 0.3, STEEL, { x: -0.1, y: 0.83 }, 5).cyl(0.012, 0.012, 0.3, STEEL, { x: 0.1, y: 0.83 }, 5).box(0.24, 0.03, 0.03, DARK, { y: 0.98 });
      for (const x of [-0.16, 0.16]) b.cyl(0.035, 0.035, 0.03, RUBBER, { x, y: 0.035, z: 0.08, rz: Math.PI / 2 }, 8);
      break;
    }
    case "lamp": {
      b.cyl(0.18, 0.2, 0.04, DARK, { y: 0.02 }, 14).cyl(0.018, 0.018, 1.5, "#c8a060", { y: 0.77 }, 6);
      b.cyl(0.16, 0.26, 0.32, BODY, { y: 1.58 }, 14, true).sphere(0.08, GLOW, { y: 1.5 }, 8, 6);
      break;
    }
    case "arcade": {
      b.box(0.72, 1.75, 0.7, BODY, { y: 0.875 }, 0.03).box(0.6, 0.46, 0.04, GLOW, { y: 1.32, z: 0.28, rx: -0.25 }).box(0.7, 0.22, 0.06, GLOW, { y: 1.68, z: 0.33 });
      b.box(0.72, 0.06, 0.34, DARK, { y: 0.98, z: 0.42, rx: 0.3 });
      b.cyl(0.025, 0.025, 0.08, BLACK, { x: -0.16, y: 1.04, z: 0.44 }, 6).sphere(0.04, "#ff3a4a", { x: -0.16, y: 1.09, z: 0.44 }, 6, 4);
      for (let i = 0; i < 3; i++) b.cyl(0.03, 0.03, 0.03, ["#ffd23a", "#3a8aff", "#4ad86a"][i], { x: 0.04 + i * 0.09, y: 1.03, z: 0.45 }, 8);
      b.box(0.68, 0.5, 0.02, TRIM, { y: 0.45, z: 0.355 });
      break;
    }
    case "claw": {
      b.box(0.95, 0.85, 0.9, BODY, { y: 0.425 }, 0.03).box(0.9, 0.9, 0.86, "#b8e4ff", { y: 1.3 }).box(0.95, 0.24, 0.9, BODY, { y: 1.87 }, 0.03).box(0.8, 0.14, 0.05, GLOW, { y: 1.88, z: 0.45 });
      const cols = ["#ff8ad8", "#ffd23a", "#7af0ff", "#ff8a3a", "#b06aff"];
      for (let i = 0; i < 9; i++) b.sphere(0.11, cols[i % 5], { x: -0.3 + (i % 3) * 0.3, y: 0.98 + Math.floor(i / 3) * 0.04, z: -0.25 + Math.floor(i / 3) * 0.22 }, 8, 6);
      b.cyl(0.01, 0.01, 0.3, STEEL, { y: 1.58 }, 4).cone(0.06, 0.1, STEEL, { y: 1.4, rx: Math.PI }, 6);
      break;
    }
    case "prize": {
      b.box(1.3, 0.9, 0.5, BODY, { y: 0.45 }, 0.03).box(1.32, 0.05, 0.52, TRIM, { y: 0.92 }).box(1.3, 1.1, 0.06, DARK, { y: 1.5, z: -0.22 });
      const cols = ["#ff8ad8", "#ffd23a", "#7af0ff", "#ff8a3a", "#7cff8a"];
      for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) { const x = -0.45 + c * 0.3, y = 1.15 + r * 0.45; b.sphere(0.13, cols[(r * 4 + c) % 5], { x, y, z: -0.1 }, 8, 6).sphere(0.08, cols[(r * 4 + c + 2) % 5], { x, y: y + 0.17, z: -0.1 }, 7, 5); }
      break;
    }
    case "cart": {
      b.box(0.56, 0.42, 0.85, STEEL, { y: 0.72 }, 0.01).box(0.5, 0.36, 0.8, "#4a4e54", { y: 0.74 });
      b.cyl(0.015, 0.015, 0.6, CHROME, { y: 1.02, z: -0.46, rz: Math.PI / 2 }, 5).box(0.5, 0.02, 0.8, CHROME, { y: 0.25 });
      for (const x of [-0.24, 0.24]) for (const z of [-0.36, 0.36]) b.cyl(0.05, 0.05, 0.03, RUBBER, { x, y: 0.05, z, rz: Math.PI / 2 }, 8).cyl(0.012, 0.012, 0.46, CHROME, { x, y: 0.28, z }, 4);
      break;
    }
    case "bench": {
      for (let i = 0; i < 3; i++) b.box(1.6, 0.04, 0.12, WOOD, { y: 0.45, z: -0.15 + i * 0.15 }, 0.01);
      for (let i = 0; i < 2; i++) b.box(1.6, 0.12, 0.04, WOOD, { y: 0.65 + i * 0.16, z: -0.26, rx: -0.1 }, 0.01);
      for (const x of [-0.7, 0.7]) b.box(0.06, 0.45, 0.42, DARK, { x, y: 0.225 }).box(0.06, 0.5, 0.06, DARK, { x, y: 0.7, z: -0.26 });
      break;
    }
    case "planter": {
      b.cyl(0.75, 0.68, 0.55, BODY, { y: 0.275 }, 18).torus(0.73, 0.05, TRIM, { y: 0.55, rx: Math.PI / 2 }, Math.PI * 2, 18).cyl(0.7, 0.7, 0.03, "#3a2a1a", { y: 0.52 }, 16);
      b.cyl(0.06, 0.09, 1.4, "#6a4a2a", { y: 1.2 }, 8);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.sphere(0.4, i % 2 ? "#3a8a4a" : "#4aa058", { x: Math.cos(a) * 0.32, y: 2.0 + (i % 2) * 0.25, z: Math.sin(a) * 0.32 }, 8, 6); }
      b.sphere(0.45, "#58b066", { y: 2.35 }, 9, 7);
      break;
    }
    case "bed": {
      b.box(0.95, 0.08, 2.0, STEEL, { y: 0.55 }).box(0.9, 0.16, 1.92, WHITE, { y: 0.66 }, 0.06).box(0.6, 0.12, 0.34, WHITE, { y: 0.8, z: -0.72 }, 0.05).box(0.92, 0.1, 1.3, BODY, { y: 0.76, z: 0.28 }, 0.04);
      b.box(0.95, 0.7, 0.05, STEEL, { y: 0.85, z: -1.0 }, 0.02).box(0.95, 0.45, 0.05, STEEL, { y: 0.75, z: 1.0 }, 0.02);
      for (const x of [-0.42, 0.42]) for (const z of [-0.9, 0.9]) b.cyl(0.025, 0.025, 0.5, CHROME, { x, y: 0.27, z }, 6).sphere(0.05, RUBBER, { x, y: 0.05, z }, 6, 4);
      b.box(0.03, 0.18, 1.1, CHROME, { x: 0.48, y: 0.88 });
      break;
    }
    case "curtain": {
      b.cyl(0.015, 0.015, 2.4, CHROME, { y: 2.6, rz: Math.PI / 2 }, 5);
      for (let i = 0; i < 10; i++) b.box(0.25, 2.15, 0.02, i % 2 ? BODY : TRIM, { x: -1.1 + i * 0.245, y: 1.5, z: (i % 2) * 0.08, ry: i % 2 ? 0.35 : -0.35 });
      break;
    }
    case "drip": {
      b.cyl(0.6, 0.6, 0.01, "#1a2a22", { y: 0.005, sz: 0.7 }, 14).cyl(0.3, 0.3, 0.012, "#2a3a32", { x: 0.3, y: 0.006, z: 0.1 }, 10);
      break;
    }
    case "monolith": {
      b.box(0.9, 3.2, 0.5, "#0c0c14", { y: 1.6 }, 0.02);
      for (const y of [0.6, 1.6, 2.6]) b.box(0.92, 0.03, 0.52, GLOW, { y });
      b.box(0.03, 3.2, 0.52, GLOW, { y: 1.6 });
      break;
    }
    case "crystal": {
      for (let i = 0; i < 5; i++) { const a = i * 1.4, r = i === 0 ? 0 : 0.28; b.ico(0.22 + (i === 0 ? 0.12 : 0), i % 2 ? GLOW : TRIM, { x: Math.cos(a) * r, y: 0.4 + (i === 0 ? 0.25 : 0), z: Math.sin(a) * r, sy: 2.6, rz: (i - 2) * 0.25 }, 0); }
      b.cyl(0.45, 0.5, 0.1, "#4a4a5a", { y: 0.05 }, 10);
      break;
    }
  }
  return b.build();
}

// ---------------------------------------------------------------- the things that live here
export function entityModel(kind: EntityKind, low: boolean): THREE.BufferGeometry {
  const b = new Builder(false, low ? 0.6 : 1);
  switch (kind) {
    case "hound": {
      b.capsule(0.22, 0.6, BODY, { y: 0.55, rx: Math.PI / 2 }, 10).sphere(0.24, BODY, { y: 0.62, z: -0.3 }, 10, 8);
      for (const x of [-0.14, 0.14]) for (const z of [-0.32, 0.3]) b.capsule(0.06, 0.34, BODY, { x, y: 0.24, z, rx: z > 0 ? -0.25 : 0.25 }, 6);
      b.capsule(0.04, 0.4, BODY, { y: 0.72, z: -0.62, rx: -0.9 }, 6);
      // the mask: a white smiling face over the snout
      b.sphere(0.22, WHITE, { y: 0.66, z: 0.5, sz: 0.55 }, 12, 8);
      b.sphere(0.045, BLACK, { x: -0.08, y: 0.72, z: 0.61, sz: 0.4 }, 6, 4).sphere(0.045, BLACK, { x: 0.08, y: 0.72, z: 0.61, sz: 0.4 }, 6, 4);
      b.sphere(0.022, GLOW, { x: -0.08, y: 0.72, z: 0.63 }, 5, 4).sphere(0.022, GLOW, { x: 0.08, y: 0.72, z: 0.63 }, 5, 4);
      grin(b, 0.24, 0.12, 0.6, 0.6, "#3a0a12", WHITE, 7);
      for (const x of [-0.12, 0.12]) b.cone(0.06, 0.16, BODY, { x, y: 0.88, z: 0.36, rz: x > 0 ? -0.3 : 0.3 }, 6);
      break;
    }
    case "moth": {
      b.capsule(0.09, 0.3, BODY, { rx: Math.PI / 2 }, 8).sphere(0.1, BODY, { z: 0.22 }, 8, 6).sphere(0.12, "#e8dcc4", { z: -0.05, s: 1, sy: 0.9 }, 8, 6);
      b.sphere(0.04, GLOW, { x: -0.05, y: 0.04, z: 0.3 }, 6, 4).sphere(0.04, GLOW, { x: 0.05, y: 0.04, z: 0.3 }, 6, 4);
      b.capsule(0.01, 0.2, BODY, { x: -0.05, y: 0.14, z: 0.32, rx: -0.6, rz: 0.4 }, 4).capsule(0.01, 0.2, BODY, { x: 0.05, y: 0.14, z: 0.32, rx: -0.6, rz: -0.4 }, 4);
      break;
    }
    case "balloon": {
      b.sphere(0.36, BODY, { y: 0.0, sy: 1.15 }, 16, 12).cone(0.07, 0.08, BODY, { y: -0.44, rx: Math.PI }, 8).cyl(0.006, 0.006, 1.0, WHITE, { y: -0.95 }, 3);
      b.sphere(0.06, BLACK, { x: -0.12, y: 0.1, z: 0.32, sz: 0.4 }, 8, 6).sphere(0.06, BLACK, { x: 0.12, y: 0.1, z: 0.32, sz: 0.4 }, 8, 6);
      b.sphere(0.02, WHITE, { x: -0.1, y: 0.13, z: 0.35 }, 4, 3).sphere(0.02, WHITE, { x: 0.14, y: 0.13, z: 0.35 }, 4, 3);
      grin(b, 0.36, 0.2, 0.33, -0.08, "#2a0a12", WHITE, 9, { rx: -0.2 });
      b.sphere(0.1, "#ffffff", { x: 0.14, y: 0.24, z: 0.24, sz: 0.5, s: 0.7 }, 6, 4);
      break;
    }
    case "smiler": {
      for (let i = 0; i < 6; i++) b.sphere(0.4 - i * 0.04, "#0a080c", { x: Math.sin(i * 2.1) * 0.15, y: -0.2 - i * 0.18, z: -0.15 - i * 0.05 }, 8, 6);
      b.sphere(0.45, "#0a080c", { z: -0.12, sz: 0.6 }, 10, 8);
      b.sphere(0.1, GLOW, { x: -0.17, y: 0.14, z: 0.14, sy: 0.7, rz: 0.3 }, 8, 6).sphere(0.1, GLOW, { x: 0.17, y: 0.14, z: 0.14, sy: 0.7, rz: -0.3 }, 8, 6);
      b.sphere(0.03, BLACK, { x: -0.17, y: 0.14, z: 0.22 }, 5, 4).sphere(0.03, BLACK, { x: 0.17, y: 0.14, z: 0.22 }, 5, 4);
      grin(b, 0.62, 0.34, 0.16, -0.12, "#0a080c", GLOW, 13);
      break;
    }
    case "crawler": {
      b.capsule(0.16, 0.7, "#d8ccc0", { y: 0.32, rx: Math.PI / 2 }, 10).sphere(0.2, "#e4d8cc", { y: 0.4, z: 0.55 }, 10, 8);
      for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
        const z = -0.3 + i * 0.3;
        b.capsule(0.035, 0.42, "#c8bcb0", { x: s * 0.28, y: 0.42, z, rz: s * 1.1 }, 5).capsule(0.03, 0.42, "#c8bcb0", { x: s * 0.56, y: 0.2, z, rz: -s * 0.4 }, 5);
      }
      b.sphere(0.04, BLACK, { x: -0.08, y: 0.48, z: 0.72 }, 5, 4).sphere(0.04, BLACK, { x: 0.08, y: 0.48, z: 0.72 }, 5, 4);
      grin(b, 0.26, 0.14, 0.73, 0.34, "#3a0a12", WHITE, 8);
      break;
    }
    case "mannequin": {
      const P = "#e4cfb4";
      b.box(0.2, 0.04, 0.2, DARK, { y: 0.02 }).cyl(0.015, 0.015, 0.5, STEEL, { y: 0.27 }, 4);
      b.capsule(0.07, 0.72, P, { x: -0.1, y: 0.52 }, 8).capsule(0.07, 0.72, P, { x: 0.1, y: 0.52, rx: 0.15 }, 8);
      b.capsule(0.19, 0.42, P, { y: 1.22, sx: 1.1, sz: 0.7 }, 10).sphere(0.17, P, { y: 1.48, sx: 1.25, sz: 0.85 }, 10, 6);
      b.capsule(0.05, 0.56, P, { x: -0.3, y: 1.28, z: 0.2, rx: -1.2, rz: 0.2 }, 6).capsule(0.05, 0.56, P, { x: 0.3, y: 1.35, z: 0.22, rx: -1.35, rz: -0.2 }, 6);
      b.sphere(0.06, P, { x: -0.33, y: 1.44, z: 0.5 }, 6, 4).sphere(0.06, P, { x: 0.33, y: 1.52, z: 0.53 }, 6, 4);
      b.cyl(0.05, 0.06, 0.1, P, { y: 1.68 }, 8).sphere(0.15, P, { y: 1.86, sy: 1.25 }, 12, 8);
      b.sphere(0.02, "#3a2a2a", { x: -0.05, y: 1.88, z: 0.14 }, 4, 3).sphere(0.02, "#3a2a2a", { x: 0.05, y: 1.88, z: 0.14 }, 4, 3);
      break;
    }
  }
  return b.build();
}
/** a moth's wing (one side; the other is mirrored by scale) */
export function wingModel(): THREE.BufferGeometry {
  const b = new Builder();
  b.sphere(0.32, "#c8b89a", { x: 0.34, sx: 1, sy: 0.04, sz: 0.62 }, 12, 6).sphere(0.1, BODY, { x: 0.42, y: 0.02, z: 0.06, sy: 0.05 }, 8, 4).sphere(0.05, GLOW, { x: 0.42, y: 0.03, z: 0.06, sy: 0.06 }, 6, 4);
  b.sphere(0.2, "#b8a888", { x: 0.26, z: -0.3, sy: 0.04, sz: 0.7 }, 10, 5);
  return b.build();
}

// ---------------------------------------------------------------- pickups, objectives and the exit
export type PickupKind = "coin" | "battery" | "water" | "heart" | "power" | "crate" | "fragment" | "fuse" | "cage" | "checkpoint";
export function pickupModel(kind: PickupKind): THREE.BufferGeometry {
  const b = new Builder();
  switch (kind) {
    case "coin": b.cyl(0.24, 0.24, 0.06, "#d8961a", { rx: Math.PI / 2 }, 18).cyl(0.19, 0.19, 0.07, "#ffd23a", { rx: Math.PI / 2 }, 18).extrude(starShape(0.13, 0.055), 0.08, "#fff3b0", {}); break;
    case "battery": b.cyl(0.13, 0.13, 0.42, DARK, {}, 14).cyl(0.135, 0.135, 0.14, GLOW, { y: 0.04 }, 14).cyl(0.06, 0.06, 0.05, CHROME, { y: 0.235 }, 10).cyl(0.13, 0.13, 0.03, CHROME, { y: -0.21 }, 14); break;
    case "water": b.cyl(0.11, 0.11, 0.34, "#e8f6ff", {}, 12).sphere(0.11, "#e8f6ff", { y: 0.17, sy: 0.6 }, 12, 6).cyl(0.045, 0.05, 0.08, "#e8f6ff", { y: 0.27 }, 10).cyl(0.05, 0.05, 0.05, "#3a8aff", { y: 0.33 }, 10).cyl(0.113, 0.113, 0.14, GLOW, { y: -0.02 }, 12); break;
    case "heart": b.extrude(heartShape(0.3), 0.14, "#ff3a5a", { y: -0.05 }, 0.03).extrude(heartShape(0.2), 0.16, GLOW, { y: -0.01 }); break;
    case "power": b.ico(0.2, GLOW, {}, 1).torus(0.3, 0.025, GLOW, { rx: Math.PI / 2 }, Math.PI * 2, 20).torus(0.3, 0.02, WHITE, { rz: Math.PI / 2 }, Math.PI * 2, 20); break;
    case "crate": b.box(0.56, 0.4, 0.4, "#5a6a3a", {}, 0.03).box(0.58, 0.06, 0.42, DARK, { y: 0.12 }).box(0.58, 0.06, 0.42, DARK, { y: -0.12 }).sphere(0.12, BLACK, { y: 0.28 }, 10, 8).cyl(0.02, 0.02, 0.1, GLOW, { y: 0.42, rz: 0.4 }, 5); break;
    case "fragment": b.ico(0.26, GLOW, { sy: 1.9 }, 0).ico(0.12, GLOW, { x: 0.26, y: -0.18, sy: 1.6, rz: -0.5 }, 0).ico(0.1, GLOW, { x: -0.24, y: -0.22, sy: 1.6, rz: 0.6 }, 0).ico(0.16, WHITE, { sy: 1.7, s: 0.9 }, 0); break;
    case "fuse": b.cyl(0.09, 0.09, 0.36, GLOW, {}, 12).cyl(0.11, 0.11, 0.08, CHROME, { y: 0.2 }, 12).cyl(0.11, 0.11, 0.08, CHROME, { y: -0.2 }, 12).cyl(0.02, 0.02, 0.06, CHROME, { y: 0.27 }, 5); break;
    case "cage": {
      b.cyl(0.65, 0.65, 0.08, DARK, { y: 0.04 }, 16).cyl(0.65, 0.5, 0.12, DARK, { y: 2.06 }, 16).cone(0.5, 0.3, DARK, { y: 2.27 }, 16).torus(0.08, 0.02, STEEL, { y: 2.45 }, Math.PI * 2, 8);
      for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; b.cyl(0.02, 0.02, 2.0, STEEL, { x: Math.cos(a) * 0.62, y: 1.04, z: Math.sin(a) * 0.62 }, 5); }
      // a lost explorer inside, waving
      b.capsule(0.1, 0.35, "#3a6ad8", { x: -0.07, y: 0.3 }, 6).capsule(0.1, 0.35, "#3a6ad8", { x: 0.07, y: 0.3 }, 6).capsule(0.18, 0.36, BODY, { y: 0.88 }, 8).sphere(0.15, "#f0c8a0", { y: 1.3 }, 10, 8).sphere(0.16, BODY, { y: 1.36, z: -0.03, sy: 0.85 }, 10, 6);
      b.capsule(0.05, 0.4, BODY, { x: 0.25, y: 1.2, rz: -2.4 }, 6).capsule(0.05, 0.4, BODY, { x: -0.22, y: 0.82, rz: 0.2 }, 6);
      b.box(0.3, 0.34, 0.14, "#8a5a34", { y: 0.9, z: -0.18 }, 0.04);
      break;
    }
    case "checkpoint": {
      b.cyl(0.3, 0.36, 0.1, DARK, { y: 0.05 }, 14).cyl(0.05, 0.05, 1.3, STEEL, { y: 0.7 }, 8).box(0.58, 0.26, 0.08, DARK, { y: 1.45 }, 0.03).box(0.5, 0.18, 0.09, GLOW, { y: 1.45 });
      b.sphere(0.12, GLOW, { y: 1.72 }, 10, 8).torus(0.3, 0.025, GLOW, { y: 0.11, rx: Math.PI / 2 }, Math.PI * 2, 20);
      break;
    }
  }
  return b.build();
}
/** the exit: a frame with a glowing EXIT sign and two door leaves that swing open */
export function exitFrame(): THREE.BufferGeometry {
  const b = new Builder();
  b.box(0.16, 2.6, 0.36, "#5a5a62", { x: -1.0, y: 1.3 }).box(0.16, 2.6, 0.36, "#5a5a62", { x: 1.0, y: 1.3 }).box(2.16, 0.18, 0.36, "#5a5a62", { y: 2.6 });
  b.box(1.0, 0.36, 0.1, DARK, { y: 3.0, z: 0.1 }, 0.03).box(0.9, 0.26, 0.11, GLOW, { y: 3.0, z: 0.1 });
  b.box(2.0, 0.04, 0.5, "#3a3a40", { y: 0.02, z: 0.2 });
  return b.build();
}
export function exitLeaf(): THREE.BufferGeometry {
  const b = new Builder();
  b.box(0.92, 2.48, 0.08, BODY, { x: 0.46, y: 1.24 }, 0.02).box(0.5, 0.36, 0.09, "#b8e4ff", { x: 0.46, y: 1.75 }).box(0.62, 0.05, 0.12, CHROME, { x: 0.46, y: 1.12 });
  b.box(0.06, 2.48, 0.1, TRIM, { x: 0.9, y: 1.24 });
  return b.build();
}

// ---------------------------------------------------------------- Grinjack
export interface GrinParts { box: THREE.BufferGeometry; lid: THREE.BufferGeometry; crank: THREE.BufferGeometry; spring: THREE.BufferGeometry; torso: THREE.BufferGeometry; head: THREE.BufferGeometry; arm: THREE.BufferGeometry }
export function grinParts(low: boolean): GrinParts {
  const k = low ? 0.65 : 1;
  // the box he lives in: striped panels, gold corners, a diamond on each face
  const bx = new Builder(false, k);
  bx.box(1.0, 0.9, 1.0, BODY, { y: 0.45 }, 0.06);
  for (const [x, z, ry] of [[0, 0.505, 0], [0, -0.505, 0], [0.505, 0, Math.PI / 2], [-0.505, 0, Math.PI / 2]] as const) {
    bx.box(0.78, 0.68, 0.02, TRIM, { x, y: 0.45, z, ry }, 0.02);
    bx.extrude([[0, 0.26], [0.2, 0], [0, -0.26], [-0.2, 0]], 0.03, GLOW, { x: x * 1.03, y: 0.45, z: z * 1.03, ry });
  }
  for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) for (const y of [0.02, 0.88]) bx.sphere(0.07, "#e8b628", { x, y, z }, 8, 6);
  bx.box(1.04, 0.06, 1.04, "#e8b628", { y: 0.9 }, 0.02);
  const lid = new Builder(false, k);
  lid.box(1.02, 0.06, 1.02, BODY, { z: -0.51 }, 0.02).box(0.8, 0.07, 0.8, TRIM, { z: -0.51 }, 0.02).sphere(0.06, "#e8b628", { z: -1.0, y: 0.04 }, 8, 6);
  const crank = new Builder(false, k);
  crank.cyl(0.04, 0.04, 0.2, STEEL, { rz: Math.PI / 2, x: 0.1 }, 8).box(0.04, 0.34, 0.06, "#e8b628", { x: 0.2, y: 0.13 }, 0.02).cyl(0.05, 0.05, 0.16, "#d83a3a", { x: 0.28, y: 0.28, rz: Math.PI / 2 }, 8);
  // the spring: a real coil, 1 m tall (scaled to stretch and squash)
  const sp = new Builder(false, k);
  {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 120; i++) { const t = i / 120, a = t * Math.PI * 2 * 4; pts.push(new THREE.Vector3(Math.cos(a) * 0.17, t, Math.sin(a) * 0.17)); }
    sp.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), low ? 90 : 180, 0.035, low ? 5 : 7, false), CHROME);
    sp.cyl(0.2, 0.2, 0.04, STEEL, { y: 0.0 }, 12);
  }
  // the torso: a striped jester's jacket with pom-pom buttons and a ruffled collar
  const to = new Builder(false, k);
  to.cyl(0.26, 0.34, 0.62, BODY, { y: 0.31 }, 14).cyl(0.3, 0.26, 0.12, TRIM, { y: 0.04 }, 14);
  for (let i = 0; i < 6; i++) to.box(0.06, 0.6, 0.06, TRIM, { x: Math.sin((i / 6) * Math.PI * 2) * 0.3, y: 0.31, z: Math.cos((i / 6) * Math.PI * 2) * 0.3, ry: (i / 6) * Math.PI * 2, rx: 0.1 });
  for (let i = 0; i < 3; i++) to.sphere(0.05, GLOW, { y: 0.15 + i * 0.17, z: 0.3 - i * 0.02 }, 8, 6);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; to.sphere(0.11, i % 2 ? WHITE : TRIM, { x: Math.cos(a) * 0.27, y: 0.64, z: Math.sin(a) * 0.27, sy: 0.55 }, 7, 5); }
  // the head: a pale egg with a painted grin, a round red nose, glowing eyes and a three-pointed jester's hat
  const hd = new Builder(false, k);
  hd.sphere(0.42, "#f4ead8", { y: 0.42, sy: 1.1 }, 18, 14);
  hd.sphere(0.13, "#1a0a10", { x: -0.15, y: 0.55, z: 0.33, sx: 1.0, sy: 1.25, sz: 0.4, rz: 0.25 }, 10, 8).sphere(0.13, "#1a0a10", { x: 0.15, y: 0.55, z: 0.33, sx: 1.0, sy: 1.25, sz: 0.4, rz: -0.25 }, 10, 8);
  hd.sphere(0.055, GLOW, { x: -0.14, y: 0.53, z: 0.39 }, 8, 6).sphere(0.055, GLOW, { x: 0.14, y: 0.53, z: 0.39 }, 8, 6);
  hd.box(0.18, 0.04, 0.04, "#1a0a10", { x: -0.16, y: 0.74, z: 0.33, rz: -0.35 }).box(0.18, 0.04, 0.04, "#1a0a10", { x: 0.16, y: 0.74, z: 0.33, rz: 0.35 });
  hd.sphere(0.08, "#e82a3a", { y: 0.4, z: 0.43 }, 10, 8);
  hd.sphere(0.07, "#ff8aa0", { x: -0.25, y: 0.33, z: 0.3, sz: 0.4 }, 8, 5).sphere(0.07, "#ff8aa0", { x: 0.25, y: 0.33, z: 0.3, sz: 0.4 }, 8, 5);
  grin(hd, 0.56, 0.3, 0.37, 0.22, "#5a0a1a", WHITE, 11, { rx: -0.15 });
  hd.box(0.03, 0.16, 0.02, "#1a0a10", { x: -0.31, y: 0.3, z: 0.29, rz: 0.5 }).box(0.03, 0.16, 0.02, "#1a0a10", { x: 0.31, y: 0.3, z: 0.29, rz: -0.5 });
  for (const [x, rz, c] of [[-0.24, 0.9, BODY], [0, 0, TRIM], [0.24, -0.9, BODY]] as const) {
    hd.cone(0.17, 0.62, c, { x: x * 1.2, y: 0.95 + (x === 0 ? 0.08 : 0), z: -0.04, rz, rx: x === 0 ? -0.35 : 0 }, 10);
    hd.sphere(0.07, "#e8b628", { x: x * 1.2 + Math.sin(-rz) * 0.32, y: 0.95 + Math.cos(rz) * 0.32 + (x === 0 ? 0.22 : 0), z: x === 0 ? -0.24 : -0.04 }, 8, 6);
  }
  hd.torus(0.36, 0.06, "#e8b628", { y: 0.82, rx: Math.PI / 2 }, Math.PI * 2, 18);
  // a long arm (hangs from the shoulder at the origin) with a white glove
  const am = new Builder(false, k);
  am.capsule(0.05, 0.7, BODY, { y: -0.4 }, 8).sphere(0.07, TRIM, { y: -0.02 }, 8, 6).cyl(0.09, 0.07, 0.12, WHITE, { y: -0.82 }, 10).sphere(0.1, WHITE, { y: -0.95, sz: 0.6 }, 10, 8);
  for (let i = 0; i < 4; i++) am.capsule(0.022, 0.14, WHITE, { x: -0.06 + i * 0.04, y: -1.08, z: 0.02, rx: 0.2 }, 5);
  am.capsule(0.025, 0.1, WHITE, { x: 0.1, y: -0.96, rz: -0.6 }, 5);
  return { box: bx.build(), lid: lid.build(), crank: crank.build(), spring: sp.build(), torso: to.build(), head: hd.build(), arm: am.build() };
}

// ---------------------------------------------------------------- the explorer you play (seen in the crane and caught shots)
export interface ExplorerParts { torso: THREE.BufferGeometry; head: THREE.BufferGeometry; leg: THREE.BufferGeometry; arm: THREE.BufferGeometry }
export function explorerParts(): ExplorerParts {
  const t = new Builder();
  t.capsule(0.2, 0.36, "#ffc81e", { y: 0.3, sz: 0.8 }, 12).box(0.4, 0.1, 0.27, "#e8a81a", { y: 0.04 }, 0.04);
  t.box(0.36, 0.42, 0.18, "#3a6a4a", { y: 0.32, z: -0.2 }, 0.06).box(0.3, 0.16, 0.06, "#2a5a3a", { y: 0.18, z: -0.3 }, 0.03);
  t.box(0.05, 0.42, 0.04, "#2a3a2a", { x: -0.12, y: 0.32, z: 0.15 }).box(0.05, 0.42, 0.04, "#2a3a2a", { x: 0.12, y: 0.32, z: 0.15 });
  t.sphere(0.04, "#e8e8e8", { y: 0.44, z: 0.18 }, 6, 4);
  const h = new Builder();
  h.sphere(0.17, "#f0c8a0", { y: 0.17 }, 14, 10).sphere(0.2, "#ffc81e", { y: 0.2, z: -0.04, sy: 1.02 }, 14, 10);
  h.sphere(0.165, "#f0c8a0", { y: 0.16, z: 0.05, sx: 0.92, sz: 0.85 }, 12, 8);
  h.sphere(0.025, BLACK, { x: -0.06, y: 0.19, z: 0.19 }, 6, 4).sphere(0.025, BLACK, { x: 0.06, y: 0.19, z: 0.19 }, 6, 4);
  h.torus(0.18, 0.025, DARK, { y: 0.3, rx: Math.PI / 2 + 0.2 }, Math.PI * 2, 16).cyl(0.05, 0.05, 0.05, CHROME, { y: 0.32, z: 0.18, rx: Math.PI / 2 }, 10).cyl(0.04, 0.04, 0.052, GLOW, { y: 0.32, z: 0.2, rx: Math.PI / 2 }, 10);
  const l = new Builder();
  l.capsule(0.075, 0.34, "#3a5a8a", { y: -0.24 }, 8).box(0.14, 0.09, 0.24, "#e8e8e8", { y: -0.47, z: 0.04 }, 0.04).box(0.15, 0.03, 0.25, "#d83a3a", { y: -0.51, z: 0.04 });
  const a = new Builder();
  a.capsule(0.06, 0.3, "#ffc81e", { y: -0.2 }, 8).sphere(0.06, "#f0c8a0", { y: -0.42 }, 8, 6);
  return { torso: t.build(), head: h.build(), leg: l.build(), arm: a.build() };
}

// ---------------------------------------------------------------- the guns in your hands (view model: pointing at -z)
export function gunModel(id: GunId): THREE.BufferGeometry {
  const b = new Builder();
  const grip = (z = 0.06) => b.box(0.05, 0.13, 0.07, DARK, { y: -0.08, z, rx: 0.25 }, 0.02);
  switch (id) {
    case "flash": b.box(0.07, 0.09, 0.28, BODY, { z: -0.06 }, 0.03).cyl(0.045, 0.05, 0.05, CHROME, { z: -0.22, rx: Math.PI / 2 }, 12).cyl(0.038, 0.038, 0.052, GLOW, { z: -0.225, rx: Math.PI / 2 }, 12).box(0.072, 0.02, 0.2, TRIM, { y: 0.046, z: -0.05 }); grip(); break;
    case "strobe": b.box(0.08, 0.1, 0.36, BODY, { z: -0.08 }, 0.03).cyl(0.07, 0.07, 0.06, TRIM, { y: -0.07, z: -0.02, rz: Math.PI / 2 }, 12).box(0.05, 0.05, 0.12, DARK, { z: -0.3 }).box(0.04, 0.04, 0.03, GLOW, { z: -0.36 }).box(0.03, 0.03, 0.2, GLOW, { y: 0.06, z: -0.1 }); grip(0.05); break;
    case "beam": b.box(0.07, 0.09, 0.62, BODY, { z: -0.18 }, 0.03).cyl(0.025, 0.025, 0.24, CHROME, { z: -0.56, rx: Math.PI / 2 }, 8).cyl(0.04, 0.04, 0.16, DARK, { y: 0.085, z: -0.1, rx: Math.PI / 2 }, 10).cyl(0.03, 0.03, 0.01, GLOW, { y: 0.085, z: -0.185, rx: Math.PI / 2 }, 10).box(0.072, 0.02, 0.4, GLOW, { y: -0.04, z: -0.2 }); grip(0.08); break;
    case "prism": b.box(0.12, 0.1, 0.4, BODY, { z: -0.1 }, 0.04); for (let i = 0; i < 3; i++) b.cone(0.04, 0.12, GLOW, { x: -0.04 + i * 0.04, z: -0.34, rx: -Math.PI / 2 }, 4); b.box(0.13, 0.03, 0.3, TRIM, { y: 0.06, z: -0.08 }); grip(); break;
    case "arc": b.box(0.08, 0.09, 0.3, BODY, { z: -0.04 }, 0.03); for (let i = 0; i < 4; i++) b.torus(0.06, 0.012, TRIM, { z: -0.24 - i * 0.04 }, Math.PI * 2, 10); b.sphere(0.04, GLOW, { z: -0.3 }, 10, 8); grip(); break;
    case "flare": b.cyl(0.07, 0.07, 0.4, BODY, { z: -0.12, rx: Math.PI / 2 }, 14).cyl(0.075, 0.075, 0.05, TRIM, { z: -0.31, rx: Math.PI / 2 }, 14).cyl(0.05, 0.05, 0.052, GLOW, { z: -0.315, rx: Math.PI / 2 }, 12).box(0.03, 0.06, 0.1, DARK, { y: 0.08, z: 0 }); grip(0.04); break;
    case "laser": b.cyl(0.04, 0.05, 0.5, BODY, { z: -0.14, rx: Math.PI / 2 }, 12).cyl(0.06, 0.06, 0.08, CHROME, { z: -0.38, rx: Math.PI / 2 }, 12).cyl(0.03, 0.03, 0.082, GLOW, { z: -0.385, rx: Math.PI / 2 }, 10); for (let i = 0; i < 4; i++) b.torus(0.052, 0.008, TRIM, { z: -0.04 - i * 0.07 }, Math.PI * 2, 10); grip(0.04); break;
    case "sun": b.box(0.1, 0.11, 0.42, BODY, { z: -0.08 }, 0.04).sphere(0.1, GLOW, { z: -0.34 }, 14, 10).torus(0.11, 0.02, TRIM, { z: -0.34 }, Math.PI * 2, 16).torus(0.11, 0.02, TRIM, { z: -0.34, ry: Math.PI / 2 }, Math.PI * 2, 16); grip(); break;
  }
  return b.build();
}
/** gloved hands and sleeves, holding a gun */
export function handsModel(): THREE.BufferGeometry {
  const b = new Builder();
  // a yellow explorer suit with a dark cuff and grey work gloves
  b.capsule(0.045, 0.2, "#d89a1a", { x: 0.02, y: -0.16, z: 0.2, rx: 1.2 }, 8).cyl(0.05, 0.05, 0.035, "#3a3428", { x: 0.01, y: -0.115, z: 0.1, rx: 1.2 }, 10).sphere(0.048, "#6a6a72", { x: 0, y: -0.09, z: 0.06 }, 8, 6);
  b.capsule(0.045, 0.22, "#d89a1a", { x: -0.12, y: -0.2, z: 0.1, rx: 1.0, rz: -0.6 }, 8).sphere(0.044, "#6a6a72", { x: -0.05, y: -0.12, z: -0.04 }, 8, 6);
  return b.build();
}
export function bombModel(id: BombId): THREE.BufferGeometry {
  const b = new Builder();
  switch (id) {
    case "flashbang": b.cyl(0.07, 0.07, 0.2, "#d8d8d0", {}, 12).cyl(0.072, 0.072, 0.05, GLOW, {}, 12).cyl(0.03, 0.03, 0.05, DARK, { y: 0.12 }, 8); break;
    case "glow": b.sphere(0.1, GLOW, {}, 12, 8).torus(0.1, 0.015, DARK, { rx: Math.PI / 2 }, Math.PI * 2, 12); break;
    case "decoy": b.box(0.2, 0.14, 0.16, BODY, {}, 0.02).box(0.04, 0.1, 0.02, "#e8b628", { x: 0.12, y: 0.02, rz: 0.5 }).sphere(0.03, GLOW, { y: 0.1 }, 6, 4); break;
    case "freeze": b.cyl(0.07, 0.08, 0.22, "#7ad8ff", {}, 12).cyl(0.04, 0.04, 0.06, CHROME, { y: 0.13 }, 8).cyl(0.075, 0.075, 0.04, GLOW, { y: -0.05 }, 12); break;
    case "ward": b.cyl(0.16, 0.18, 0.06, DARK, {}, 16).cyl(0.1, 0.1, 0.065, GLOW, {}, 14).torus(0.16, 0.015, GLOW, { rx: Math.PI / 2, y: 0.03 }, Math.PI * 2, 16); break;
    case "nova": b.ico(0.12, GLOW, {}, 1).torus(0.16, 0.015, WHITE, { rx: 1.1 }, Math.PI * 2, 14).torus(0.16, 0.015, WHITE, { rx: -0.5, ry: 1 }, Math.PI * 2, 14); break;
  }
  return b.build();
}
/** a spring-fist the boss throws */
export function jackModel(): THREE.BufferGeometry {
  const b = new Builder();
  b.box(0.36, 0.36, 0.36, BODY, {}, 0.04).box(0.38, 0.06, 0.38, "#e8b628", { y: 0.18 }).sphere(0.12, WHITE, { y: 0.32 }, 10, 8).sphere(0.03, GLOW, { y: 0.36, z: 0.1 }, 6, 4);
  return b.build();
}
