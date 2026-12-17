// Ribbon Rush's machines and track pieces, all built from code: eight racing cars (an open-wheel formula racer, a
// wedge supercar, a rally hatch, a dune buggy, a twin-fin hypercar, an armoured muscle car, a hover-styled concept
// with glowing rims and an endurance prototype), their wheels and roof guns; the rival crews (same cars, crew paint);
// the enemies (hover drones, trackside turrets, spike mines, laser gates and pop-up blocks); four bosses (a siege
// tank, a gunship, a spider walker and a hover mech); every pickup; the checkpoint gates, the start and finish gantry,
// pillars, light-tunnel arches, trackside flag and lamp posts and the grandstand. Cars face +z with +y up.
import * as THREE from "three";
import { Builder } from "./geo";
import { BODY, GLOW, TRIM } from "./paint";
import type { CarStyle, GunId, BombId } from "./gear";

const DARK = "#1c1f26", CARBON = "#2a2d34", GLASS = "#1a2a3c", CHROME = "#c8ccd4", WHITE = "#f4f6f8", RED = "#ff2a3a", LAMP = "#fff4d0";

export interface CarModel { geo: THREE.BufferGeometry; wheels: [number, number, number][]; wheelR: number; wheelW: number; gun: [number, number, number]; len: number; width: number; exhaust: [number, number, number][]; lights: [number, number, number][]; tails: [number, number, number][]; open: boolean }

export function carModel(style: CarStyle, low: boolean): CarModel {
  const b = new Builder(), s = low ? 8 : 12;
  let wheels: [number, number, number][] = [], wheelR = 0.38, wheelW = 0.34, gun: [number, number, number] = [0, 1.25, -0.6], len = 4.4, width = 1.9, open = false;
  let exhaust: [number, number, number][] = [[0.3, 0.42, -2.2], [-0.3, 0.42, -2.2]], lights: [number, number, number][] = [[0.6, 0.6, 2.15], [-0.6, 0.6, 2.15]], tails: [number, number, number][] = [[0.65, 0.65, -2.15], [-0.65, 0.65, -2.15]];
  switch (style) {
    case "formula": {
      open = true; len = 4.6; width = 2.0; wheelR = 0.4; wheelW = 0.42;
      b.box(0.62, 0.42, 2.6, BODY, { y: 0.45, z: 1.0 }, 0.14);                 // nose
      b.box(0.36, 0.26, 0.8, BODY, { y: 0.38, z: 2.5 }, 0.1);
      b.box(2.0, 0.07, 0.6, TRIM, { y: 0.2, z: 2.75 }, 0.03);                 // front wing
      for (const x of [-1, 1]) b.box(0.07, 0.3, 0.7, TRIM, { x: x * 0.98, y: 0.3, z: 2.75 });
      b.box(1.0, 0.55, 1.9, BODY, { y: 0.5, z: -0.6 }, 0.2);                  // tub
      for (const x of [-1, 1]) b.box(0.5, 0.45, 1.5, BODY, { x: x * 0.68, y: 0.42, z: -0.5 }, 0.16); // side pods
      for (const x of [-1, 1]) b.box(0.08, 0.36, 1.2, GLOW, { x: x * 0.94, y: 0.44, z: -0.4 });
      b.box(0.62, 0.3, 0.9, CARBON, { y: 0.78, z: 0.25 }, 0.12);              // cockpit
      b.sphere(0.24, WHITE, { y: 0.98, z: 0.1 }, s, 8);                        // helmet
      b.box(0.5, 0.22, 0.12, GLASS, { y: 1.02, z: 0.3 }, 0.04);
      b.torus(0.32, 0.04, CARBON, { y: 0.98, z: 0.25, rx: -0.2 }, Math.PI, 10); // halo
      b.box(0.5, 0.6, 1.3, BODY, { y: 0.9, z: -1.2 }, 0.2);                   // engine cover
      b.box(0.08, 0.5, 1.3, TRIM, { y: 1.3, z: -1.35 });                      // fin
      b.box(1.7, 0.08, 0.55, TRIM, { y: 1.18, z: -2.15 }, 0.03);              // rear wing
      b.box(1.7, 0.06, 0.35, BODY, { y: 1.0, z: -2.1 }, 0.03);
      for (const x of [-1, 1]) b.box(0.07, 0.62, 0.7, CARBON, { x: x * 0.85, y: 0.92, z: -2.12 });
      for (const x of [-1, 1]) for (const z of [1.55, -1.45]) b.box(0.6, 0.06, 0.08, CARBON, { x: x * 0.55, y: 0.45, z });
      wheels = [[0.95, wheelR, 1.55], [-0.95, wheelR, 1.55], [0.98, wheelR + 0.02, -1.45], [-0.98, wheelR + 0.02, -1.45]];
      gun = [0, 1.45, -0.7]; exhaust = [[0, 0.62, -2.15]]; lights = [[0.2, 0.42, 2.85], [-0.2, 0.42, 2.85]]; tails = [[0, 0.75, -2.3]];
      break;
    }
    case "wedge": {
      len = 4.5; width = 2.0;
      b.extrude([[-2.25, 0.25], [2.25, 0.25], [2.3, 0.45], [0.6, 0.95], [-0.6, 1.08], [-2.2, 0.95]], 1.95, BODY, { ry: Math.PI / 2, y: 0.05 }, 0.06);
      b.extrude([[-1.0, 0.95], [0.75, 0.95], [0.1, 1.32], [-0.75, 1.3]], 1.4, GLASS, { ry: Math.PI / 2, y: 0.02 }, 0.03);
      b.box(2.02, 0.12, 4.2, CARBON, { y: 0.24 }, 0.04);
      b.box(1.96, 0.1, 0.3, TRIM, { y: 0.3, z: 2.25 }, 0.03);
      for (const x of [-1, 1]) { b.box(0.06, 0.26, 1.3, GLOW, { x: x * 1.0, y: 0.55, z: 0.1 }); b.box(0.36, 0.3, 0.9, DARK, { x: x * 0.86, y: 0.7, z: -0.7 }, 0.08); }
      b.box(1.9, 0.08, 0.5, TRIM, { y: 1.32, z: -1.95 }, 0.03);
      for (const x of [-1, 1]) b.box(0.08, 0.3, 0.3, CARBON, { x: x * 0.7, y: 1.15, z: -1.95 });
      b.box(1.6, 0.2, 0.12, RED, { y: 0.8, z: -2.22 }, 0.04);
      for (const x of [-1, 1]) b.box(0.5, 0.1, 0.1, LAMP, { x: x * 0.62, y: 0.55, z: 2.27 });
      wheels = [[0.92, wheelR, 1.35], [-0.92, wheelR, 1.35], [0.94, wheelR + 0.03, -1.35], [-0.94, wheelR + 0.03, -1.35]];
      gun = [0, 1.42, -0.55];
      break;
    }
    case "rally": {
      len = 4.1; width = 1.9; wheelR = 0.4;
      b.box(1.85, 0.62, 4.0, BODY, { y: 0.66 }, 0.22);
      b.box(1.62, 0.6, 2.2, BODY, { y: 1.22, z: -0.35 }, 0.2);
      for (const x of [-1, 1]) b.box(0.04, 0.42, 1.7, GLASS, { x: x * 0.82, y: 1.24, z: -0.35 }, 0.02);
      b.box(1.4, 0.42, 0.06, GLASS, { y: 1.22, z: 0.78, rx: -0.4 }, 0.02);
      b.box(1.86, 0.1, 4.02, TRIM, { y: 0.72 });
      b.box(0.5, 0.18, 0.7, CARBON, { y: 1.56, z: 0.1 }, 0.06);
      b.box(1.5, 0.12, 0.2, DARK, { y: 1.62, z: 0.7 }, 0.04);
      for (let i = 0; i < 4; i++) b.box(0.24, 0.16, 0.1, LAMP, { x: -0.54 + i * 0.36, y: 1.66, z: 0.8 });
      b.box(1.6, 0.08, 0.4, TRIM, { y: 1.58, z: -1.55 }, 0.03);
      for (const x of [-1, 1]) { b.box(0.4, 0.12, 0.08, LAMP, { x: x * 0.6, y: 0.78, z: 2.02 }); b.box(0.36, 0.16, 0.06, RED, { x: x * 0.62, y: 0.92, z: -2.02 }); b.box(0.3, 0.4, 0.04, DARK, { x: x * 0.78, y: 0.32, z: -1.95 }); }
      b.box(1.7, 0.28, 0.2, CARBON, { y: 0.42, z: 2.05 }, 0.06);
      wheels = [[0.9, wheelR, 1.3], [-0.9, wheelR, 1.3], [0.9, wheelR, -1.3], [-0.9, wheelR, -1.3]];
      gun = [0, 1.74, -0.4];
      break;
    }
    case "buggy": {
      open = true; len = 3.8; width = 2.1; wheelR = 0.5; wheelW = 0.46;
      b.box(1.3, 0.35, 3.2, BODY, { y: 0.6 }, 0.12);
      b.box(1.1, 0.35, 1.2, BODY, { y: 0.85, z: 1.2 }, 0.12);
      b.box(0.9, 0.5, 0.7, CARBON, { y: 0.98, z: -0.9 }, 0.1);               // engine
      for (const x of [-1, 1]) for (const z of [-0.95, -1.2]) b.cyl(0.06, 0.06, 0.5, CHROME, { x: x * 0.25, y: 1.2, z, rx: 0.4 }, 6);
      const bar = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => { const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, L = Math.hypot(dx, dy, dz); b.cyl(0.05, 0.05, L, TRIM, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, rx: Math.acos(dy / L), ry: Math.atan2(dx, dz) }, 6); };
      for (const x of [-0.55, 0.55]) { bar(x, 0.75, 0.6, x * 0.85, 1.7, 0.1); bar(x * 0.85, 1.7, 0.1, x * 0.85, 1.7, -0.6); bar(x * 0.85, 1.7, -0.6, x, 0.8, -1.2); }
      bar(-0.47, 1.7, 0.1, 0.47, 1.7, 0.1); bar(-0.47, 1.7, -0.6, 0.47, 1.7, -0.6);
      b.sphere(0.24, WHITE, { y: 1.28, z: -0.1 }, s, 8); b.box(0.5, 0.5, 0.5, CARBON, { y: 0.95, z: -0.2 }, 0.1);
      b.box(1.3, 0.14, 0.18, LAMP, { y: 1.75, z: 0.12 }, 0.05);
      for (const x of [-1, 1]) b.box(0.3, 0.08, 1.2, GLOW, { x: x * 0.68, y: 0.5, z: 0 });
      wheels = [[1.0, wheelR, 1.25], [-1.0, wheelR, 1.25], [1.02, wheelR, -1.2], [-1.02, wheelR, -1.2]];
      gun = [0, 1.95, -0.25]; exhaust = [[0.25, 1.4, -1.25], [-0.25, 1.4, -1.25]]; lights = [[0.4, 1.75, 0.2], [-0.4, 1.75, 0.2]]; tails = [[0.4, 0.7, -1.62], [-0.4, 0.7, -1.62]];
      break;
    }
    case "fins": {
      len = 4.9; width = 2.0;
      b.lathe([[0, 0], [0.5, 0.15], [0.85, 0.8], [0.92, 2.0], [0.82, 3.6], [0.4, 4.6], [0, 4.85]], BODY, { rx: Math.PI / 2, z: -2.4, y: 0.62, sy: 0.55 }, s + 4);
      b.box(1.95, 0.16, 4.4, CARBON, { y: 0.3 }, 0.06);
      b.sphere(0.62, GLASS, { y: 0.98, z: 0.2, sz: 2.0, sx: 0.85 }, s, 8);
      for (const x of [-1, 1]) { b.extrude([[0, 0], [1.3, 0], [1.1, 0.9], [0.3, 0.9]], 0.08, TRIM, { x: x * 0.55, y: 0.9, z: -2.3, ry: -Math.PI / 2 }); b.box(0.06, 0.3, 1.9, GLOW, { x: x * 0.95, y: 0.55, z: -0.2 }); }
      b.box(1.5, 0.06, 0.3, TRIM, { y: 1.85, z: -1.9 });
      b.box(1.7, 0.12, 0.08, RED, { y: 0.7, z: -2.43 });
      for (const x of [-1, 1]) b.box(0.45, 0.08, 0.1, LAMP, { x: x * 0.5, y: 0.55, z: 2.38, ry: x * 0.3 });
      wheels = [[0.92, wheelR, 1.55], [-0.92, wheelR, 1.55], [0.94, wheelR + 0.02, -1.55], [-0.94, wheelR + 0.02, -1.55]];
      gun = [0, 1.55, -0.9]; exhaust = [[0.25, 0.45, -2.45], [-0.25, 0.45, -2.45]];
      break;
    }
    case "muscle": {
      len = 4.7; width = 2.1; wheelR = 0.42; wheelW = 0.42;
      b.box(2.05, 0.7, 4.6, BODY, { y: 0.72 }, 0.18);
      b.box(1.7, 0.58, 2.1, BODY, { y: 1.3, z: -0.4 }, 0.16);
      for (const x of [-1, 1]) b.box(0.04, 0.38, 1.6, GLASS, { x: x * 0.86, y: 1.32, z: -0.4 }, 0.02);
      b.box(1.5, 0.4, 0.06, GLASS, { y: 1.3, z: 0.68, rx: -0.5 }, 0.02);
      b.box(0.7, 0.24, 1.2, CARBON, { y: 1.15, z: 1.3 }, 0.06); b.box(0.5, 0.1, 0.3, GLOW, { y: 1.28, z: 1.9 });
      for (const x of [-1, 1]) for (let i = 0; i < 3; i++) b.box(0.08, 0.45, 0.9, TRIM, { x: x * 1.05, y: 0.72, z: 1.2 - i * 1.15 }, 0.03);
      b.box(2.2, 0.36, 0.3, CHROME, { y: 0.5, z: 2.38 }, 0.08);
      for (let i = 0; i < 4; i++) b.box(0.08, 0.6, 0.1, CHROME, { x: -0.6 + i * 0.4, y: 0.7, z: 2.5 });
      b.box(1.8, 0.1, 0.36, DARK, { y: 1.15, z: -2.2 }, 0.04);
      for (const x of [-1, 1]) { b.box(0.5, 0.14, 0.06, LAMP, { x: x * 0.65, y: 0.85, z: 2.32 }); b.box(0.6, 0.12, 0.06, RED, { x: x * 0.6, y: 0.9, z: -2.32 }); }
      wheels = [[0.98, wheelR, 1.45], [-0.98, wheelR, 1.45], [1.0, wheelR + 0.03, -1.45], [-1.0, wheelR + 0.03, -1.45]];
      gun = [0, 1.82, -0.45];
      break;
    }
    case "hover": {
      len = 4.6; width = 2.0; wheelR = 0.36; wheelW = 0.3;
      b.extrude([[-2.3, 0.3], [2.1, 0.3], [2.35, 0.5], [0.9, 0.82], [-0.5, 0.92], [-2.3, 0.78]], 1.7, BODY, { ry: Math.PI / 2, y: 0.05 }, 0.08);
      b.sphere(0.6, GLASS, { y: 0.92, z: 0.3, sz: 2.2, sx: 0.95, sy: 0.7 }, s, 8);
      for (const x of [-1, 1]) { b.box(0.42, 0.22, 3.6, TRIM, { x: x * 1.02, y: 0.36, z: 0 }, 0.1); b.box(0.06, 0.08, 3.4, GLOW, { x: x * 1.24, y: 0.36, z: 0 }); b.extrude([[0, 0], [0.9, 0], [0.7, 0.7]], 0.06, TRIM, { x: x * 0.7, y: 0.85, z: -2.0, ry: -Math.PI / 2, rz: x * 0.3 }); }
      b.box(1.7, 0.08, 0.1, GLOW, { y: 0.6, z: 2.3 });
      b.box(1.6, 0.1, 0.1, GLOW, { y: 0.7, z: -2.32 });
      b.cyl(0.26, 0.32, 0.4, CARBON, { y: 0.55, z: -2.35, rx: Math.PI / 2 }, s); b.cyl(0.18, 0.18, 0.05, GLOW, { y: 0.55, z: -2.56, rx: Math.PI / 2 }, s);
      wheels = [[0.86, wheelR, 1.45], [-0.86, wheelR, 1.45], [0.86, wheelR, -1.45], [-0.86, wheelR, -1.45]];
      gun = [0, 1.36, -0.7]; exhaust = [[0, 0.55, -2.6]]; lights = [[0.5, 0.6, 2.35], [-0.5, 0.6, 2.35]]; tails = [[0.5, 0.7, -2.35], [-0.5, 0.7, -2.35]];
      break;
    }
    case "proto": {
      len = 4.9; width = 2.05;
      b.extrude([[-2.45, 0.3], [2.3, 0.3], [2.45, 0.45], [1.2, 0.7], [0.4, 0.75], [-1.8, 0.95], [-2.45, 0.9]], 2.0, BODY, { ry: Math.PI / 2, y: 0.02 }, 0.06);
      b.sphere(0.55, GLASS, { y: 0.98, z: 0.35, sz: 1.9, sx: 0.8, sy: 0.8 }, s, 8);
      for (const x of [-1, 1]) b.sphere(0.5, BODY, { x: x * 0.8, y: 0.62, z: 1.45, sz: 1.5, sy: 0.6 }, s, 6);
      b.extrude([[0, 0], [2.0, 0], [2.0, 0.75], [0.4, 0.1]], 0.06, TRIM, { y: 0.95, z: -2.3, ry: -Math.PI / 2 });
      b.box(2.1, 0.08, 0.55, TRIM, { y: 1.45, z: -2.25 }, 0.03);
      for (const x of [-1, 1]) { b.box(0.07, 0.6, 0.65, CARBON, { x: x * 1.02, y: 1.18, z: -2.25 }); b.box(0.06, 0.2, 2.4, GLOW, { x: x * 1.03, y: 0.5, z: -0.1 }); }
      b.box(1.9, 0.08, 0.1, RED, { y: 0.8, z: -2.47 });
      for (const x of [-1, 1]) b.box(0.4, 0.1, 0.1, LAMP, { x: x * 0.75, y: 0.62, z: 2.25, ry: x * 0.4 });
      wheels = [[0.95, wheelR, 1.55], [-0.95, wheelR, 1.55], [0.97, wheelR + 0.02, -1.5], [-0.97, wheelR + 0.02, -1.5]];
      gun = [0, 1.62, -0.3];
      break;
    }
  }
  return { geo: b.build(), wheels, wheelR, wheelW, gun, len, width, exhaust, lights, tails, open };
}

/** one wheel (axle along x): tyre, rim (trim colour) and hub; scaled per car */
export function wheelModel(low: boolean) {
  const b = new Builder(), s = low ? 12 : 18;
  b.cyl(1, 1, 1, DARK, { rz: Math.PI / 2 }, s);
  b.cyl(0.66, 0.66, 1.04, TRIM, { rz: Math.PI / 2 }, s);
  b.cyl(0.5, 0.5, 1.06, CARBON, { rz: Math.PI / 2 }, s);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; b.box(1.07, 0.14, 0.5, TRIM, { y: Math.sin(a) * 0.32, z: Math.cos(a) * 0.32, rx: -a }); }
  b.cyl(0.16, 0.16, 1.08, CHROME, { rz: Math.PI / 2 }, 8);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; b.box(1.02, 0.12, 0.2, "#2a2c30", { y: Math.sin(a) * 0.98, z: Math.cos(a) * 0.98, rx: -a }); }
  return b.build();
}

/** the roof gun for each weapon, aiming down +z */
export function gunModel(id: GunId) {
  const b = new Builder();
  b.cyl(0.32, 0.38, 0.22, CARBON, {}, 12);
  b.box(0.5, 0.3, 0.6, BODY, { y: 0.24 }, 0.08);
  switch (id) {
    case "blaster": b.cyl(0.08, 0.1, 0.9, DARK, { y: 0.26, z: 0.6, rx: Math.PI / 2 }, 8); b.cyl(0.11, 0.11, 0.1, GLOW, { y: 0.26, z: 1.05, rx: Math.PI / 2 }, 8); break;
    case "twin": for (const x of [-0.15, 0.15]) { b.cyl(0.07, 0.08, 1.0, DARK, { x, y: 0.26, z: 0.62, rx: Math.PI / 2 }, 8); b.cyl(0.09, 0.09, 0.08, GLOW, { x, y: 0.26, z: 1.12, rx: Math.PI / 2 }, 8); } break;
    case "scatter": b.cyl(0.2, 0.14, 0.7, DARK, { y: 0.28, z: 0.5, rx: Math.PI / 2 }, 10); b.torus(0.18, 0.04, GLOW, { y: 0.28, z: 0.86 }, Math.PI * 2, 12); break;
    case "rail": b.box(0.12, 0.12, 1.5, DARK, { y: 0.3, z: 0.85 }); for (const x of [-0.12, 0.12]) b.box(0.05, 0.22, 1.4, TRIM, { x, y: 0.3, z: 0.85 }); b.box(0.08, 0.08, 1.3, GLOW, { y: 0.42, z: 0.85 }); break;
    case "homing": for (const x of [-0.18, 0.18]) for (const y of [0.2, 0.42]) b.cyl(0.08, 0.08, 0.5, DARK, { x, y, z: 0.4, rx: Math.PI / 2 }, 8); b.box(0.6, 0.5, 0.1, GLOW, { y: 0.31, z: 0.66 }); break;
    case "arc": b.cyl(0.05, 0.05, 0.7, CHROME, { y: 0.55 }, 6); for (let i = 0; i < 3; i++) b.torus(0.18 - i * 0.04, 0.03, GLOW, { y: 0.4 + i * 0.16, rx: Math.PI / 2 }, Math.PI * 2, 12); b.sphere(0.12, GLOW, { y: 0.92 }, 8, 6); break;
    case "frost": b.cyl(0.14, 0.2, 0.8, "#bfe8ff", { y: 0.28, z: 0.5, rx: Math.PI / 2 }, 6); b.cone(0.16, 0.3, GLOW, { y: 0.28, z: 1.0, rx: Math.PI / 2 }, 6); break;
    case "plasma": b.cyl(0.22, 0.26, 0.9, DARK, { y: 0.3, z: 0.55, rx: Math.PI / 2 }, 12); b.sphere(0.2, GLOW, { y: 0.3, z: 1.05 }, 10, 8); for (let i = 0; i < 3; i++) b.torus(0.25, 0.03, TRIM, { y: 0.3, z: 0.3 + i * 0.25 }, Math.PI * 2, 12); break;
  }
  return b.build();
}

export function droneModel() {
  const b = new Builder();
  b.sphere(0.9, BODY, { sy: 0.6 }, 12, 8);
  b.sphere(0.36, GLOW, { z: 0.72, y: -0.05 }, 10, 8);
  b.torus(0.92, 0.08, TRIM, { rx: Math.PI / 2 }, Math.PI * 2, 18);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; b.box(1.5, 0.12, 0.2, DARK, { x: Math.cos(a) * 1.0, z: Math.sin(a) * 1.0, ry: -a }); b.cyl(0.55, 0.55, 0.06, "#3a3e48", { x: Math.cos(a) * 1.65, y: 0.12, z: Math.sin(a) * 1.65 }, 12); b.cyl(0.08, 0.08, 0.2, TRIM, { x: Math.cos(a) * 1.65, y: 0.05, z: Math.sin(a) * 1.65 }, 6); }
  b.cyl(0.07, 0.07, 0.6, DARK, { y: -0.55, z: 0.3, rx: 0.5 }, 6); b.cyl(0.07, 0.07, 0.6, DARK, { y: -0.55, z: -0.3, rx: -0.5 }, 6);
  return b.build();
}
/** a trackside turret: the tower (static) and the head (turns to aim, barrel down +z) */
export function turretTowerModel() {
  const b = new Builder();
  b.cyl(1.4, 1.8, 0.8, DARK, { y: 0.4 }, 10);
  b.cyl(0.7, 0.9, 5.2, BODY, { y: 3.4 }, 8);
  b.box(2.2, 0.3, 2.2, TRIM, { y: 6.1 }, 0.05);
  b.torus(0.75, 0.08, GLOW, { y: 2.2, rx: Math.PI / 2 }, Math.PI * 2, 12);
  return b.build();
}
export function turretHeadModel() {
  const b = new Builder();
  b.sphere(1.0, BODY, { sy: 0.75 }, 12, 8);
  b.box(1.6, 0.6, 1.2, TRIM, { y: 0.1 }, 0.15);
  for (const x of [-0.32, 0.32]) b.cyl(0.13, 0.16, 1.9, DARK, { x, y: 0.1, z: 1.2, rx: Math.PI / 2 }, 8);
  b.sphere(0.25, GLOW, { y: 0.35, z: 0.75 }, 8, 6);
  return b.build();
}
export function mineModel() {
  const b = new Builder();
  b.cyl(0.85, 1.0, 0.36, BODY, { y: 0.18 }, 14);
  b.sphere(0.42, DARK, { y: 0.36, sy: 0.6 }, 10, 6);
  b.sphere(0.18, GLOW, { y: 0.62 }, 8, 6);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; b.cone(0.12, 0.55, TRIM, { x: Math.cos(a) * 0.95, y: 0.2, z: Math.sin(a) * 0.95, rz: -Math.cos(a) * 1.45, rx: Math.sin(a) * 1.45 }, 5); }
  return b.build();
}
/** a laser gate post (one each side) and the beam between (scaled to the road's width) */
export function gatePostModel() {
  const b = new Builder();
  b.box(0.9, 0.5, 0.9, DARK, { y: 0.25 }, 0.08);
  b.box(0.5, 3.4, 0.5, BODY, { y: 2.1 }, 0.08);
  for (let i = 0; i < 3; i++) b.box(0.56, 0.18, 0.56, GLOW, { y: 1.0 + i * 1.0 });
  b.sphere(0.32, TRIM, { y: 4.0 }, 8, 6);
  return b.build();
}
export function beamModel() { const b = new Builder(); for (let i = 0; i < 3; i++) b.box(1, 0.12, 0.12, GLOW, { y: 1.0 + i * 1.0 }); return b.build(); }
export function blockModel() {
  const b = new Builder();
  b.box(3.0, 1.6, 1.4, DARK, { y: 0.8 }, 0.1);
  for (let i = 0; i < 4; i++) b.box(0.4, 1.62, 1.42, i % 2 ? BODY : TRIM, { x: -1.05 + i * 0.7, y: 0.8, rz: 0.4 });
  b.box(3.04, 0.16, 1.44, GLOW, { y: 1.62 });
  return b.build();
}

export type BossKind = "tank" | "gunship" | "walker" | "mech";
export function bossModel(k: BossKind) {
  const b = new Builder();
  switch (k) {
    case "tank": {
      for (const x of [-1, 1]) { b.box(2.2, 2.4, 12, DARK, { x: x * 4, y: 1.4 }, 0.6); for (let i = 0; i < 6; i++) b.cyl(1.0, 1.0, 2.3, "#3a3e46", { x: x * 4, y: 1.2, z: -5 + i * 2, rz: Math.PI / 2 }, 10); b.box(2.4, 0.4, 12.4, TRIM, { x: x * 4, y: 2.7 }, 0.1); }
      b.box(6.4, 2.6, 11, BODY, { y: 3.2 }, 0.5);
      b.box(5.2, 2.2, 5.6, BODY, { y: 5.4, z: -0.8 }, 0.5);
      b.cyl(0.5, 0.6, 8, DARK, { y: 5.6, z: 5.2, rx: Math.PI / 2 }, 10); b.cyl(0.7, 0.7, 1.2, TRIM, { y: 5.6, z: 9.2, rx: Math.PI / 2 }, 10);
      for (const x of [-1.6, 1.6]) b.cyl(0.25, 0.25, 3, DARK, { x, y: 6.8, z: 1.2, rx: Math.PI / 2 }, 6);
      b.sphere(0.6, GLOW, { y: 6.2, z: 2.0 }, 8, 6); b.box(4, 0.3, 0.3, GLOW, { y: 4.2, z: 5.6 });
      for (const x of [-1, 1]) b.box(0.3, 1.6, 4.0, TRIM, { x: x * 2.7, y: 5.6, z: -1.2 }, 0.05);
      break;
    }
    case "gunship": {
      b.capsule(2.4, 9, BODY, { rx: Math.PI / 2 }, 12);
      b.sphere(1.9, "#1a2a3c", { z: 5.6, y: 0.6, sz: 1.2 }, 12, 8);
      for (const x of [-1, 1]) {
        b.box(7, 0.5, 2.6, TRIM, { x: x * 5, y: 0.2 }, 0.15);
        b.cyl(2.6, 2.6, 0.9, DARK, { x: x * 8.6, y: 0.6 }, 16); b.torus(2.6, 0.2, GLOW, { x: x * 8.6, y: 1.0, rx: Math.PI / 2 }, Math.PI * 2, 18);
        b.cyl(0.35, 0.35, 3.2, DARK, { x: x * 2.6, y: -1.6, z: 3, rx: Math.PI / 2 }, 8);
        b.box(1.2, 1.2, 3, DARK, { x: x * 4.2, y: -0.8, z: 0.5 }, 0.2);
      }
      b.box(0.4, 3, 3, TRIM, { y: 2, z: -6.5 }, 0.1); b.box(6, 0.3, 1.8, TRIM, { y: 1.0, z: -6.8 }, 0.1);
      b.sphere(0.7, GLOW, { y: -2.2, z: 1 }, 8, 6);
      break;
    }
    case "walker": {
      b.sphere(4.2, BODY, { y: 9, sy: 0.6 }, 16, 10);
      b.box(5, 1.6, 4, TRIM, { y: 10.6 }, 0.4);
      b.sphere(1.0, GLOW, { y: 9, z: 4.0 }, 10, 8); for (const x of [-1.8, 1.8]) b.sphere(0.5, GLOW, { x, y: 9.6, z: 3.6 }, 8, 6);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6, cx = Math.cos(a), cz = Math.sin(a);
        b.box(6, 0.9, 0.9, DARK, { x: cx * 6, y: 10.5, z: cz * 6, ry: -a, rz: 0.45 }, 0.2);
        b.box(0.9, 10, 0.9, BODY, { x: cx * 9.6, y: 6.5, z: cz * 9.6, rz: cx * 0.25, rx: -cz * 0.25 }, 0.2);
        b.cone(0.7, 2, DARK, { x: cx * 10.5, y: 1.0, z: cz * 10.5, rx: Math.PI }, 6);
      }
      for (const x of [-1.2, 1.2]) b.cyl(0.4, 0.4, 4, DARK, { x, y: 7.5, z: 4.4, rx: Math.PI / 2 + 0.3 }, 8);
      break;
    }
    case "mech": {
      b.box(5, 4.2, 3.6, BODY, { y: 8 }, 0.6);
      b.box(3.4, 1.6, 2.6, TRIM, { y: 10.8 }, 0.4); b.box(2.2, 0.4, 0.2, GLOW, { y: 10.9, z: 1.32 });
      b.box(4.2, 1.2, 3.0, DARK, { y: 5.4 }, 0.3);
      for (const x of [-1, 1]) {
        b.sphere(1.3, TRIM, { x: x * 3.3, y: 9.4 }, 10, 8);
        b.box(1.4, 4, 1.4, BODY, { x: x * 3.6, y: 7, z: 0.4, rx: -0.5 }, 0.3);
        b.cyl(0.6, 0.7, 3.4, DARK, { x: x * 3.7, y: 5.6, z: 2.4, rx: Math.PI / 2 }, 10); b.cyl(0.5, 0.5, 0.3, GLOW, { x: x * 3.7, y: 5.6, z: 4.1, rx: Math.PI / 2 }, 10);
        b.box(1.6, 3.6, 1.8, BODY, { x: x * 1.6, y: 3.2 }, 0.3); b.cone(1.1, 1.8, GLOW, { x: x * 1.6, y: 0.9, rx: Math.PI }, 8);
        b.box(0.3, 2.6, 2.2, TRIM, { x: x * 2.8, y: 10.2, z: -1.6, rz: x * 0.3 }, 0.05);
      }
      break;
    }
  }
  return b.build();
}

export type PickKind = "coin" | "heart" | "nitro" | "shield" | "magnet" | "slowmo" | "ghost" | "double" | "overdrive" | "repair" | "ammo";
export function pickModel(k: PickKind) {
  const b = new Builder();
  switch (k) {
    case "coin": b.cyl(0.62, 0.62, 0.16, "#ffc61a", { rx: Math.PI / 2 }, 16); b.cyl(0.48, 0.48, 0.18, "#ffe46a", { rx: Math.PI / 2 }, 16); b.extrude([[0, 0.34], [0.1, 0.1], [0.33, 0.1], [0.15, -0.05], [0.22, -0.3], [0, -0.15], [-0.22, -0.3], [-0.15, -0.05], [-0.33, 0.1], [-0.1, 0.1]], 0.2, "#ffb000", {}); break;
    case "heart": b.sphere(0.42, "#ff3a5a", { x: -0.26, y: 0.2 }, 12, 8); b.sphere(0.42, "#ff3a5a", { x: 0.26, y: 0.2 }, 12, 8); b.cone(0.6, 0.85, "#ff3a5a", { y: -0.32, rx: Math.PI }, 12); b.sphere(0.12, "#ffd0da", { x: -0.3, y: 0.36, z: 0.3 }, 6, 5); break;
    case "nitro": b.cyl(0.32, 0.32, 1.1, "#2a7bff", {}, 12); b.cyl(0.33, 0.33, 0.3, "#ffffff", {}, 12); b.cone(0.22, 0.3, "#c8ccd4", { y: 0.7 }, 10); b.cyl(0.1, 0.1, 0.2, "#ff5a3a", { y: 0.9 }, 8); break;
    case "shield": b.ico(0.72, "#5ad8ff", {}, 1); b.torus(0.8, 0.06, "#ffffff", { rx: Math.PI / 2 }, Math.PI * 2, 18); break;
    case "magnet": b.torus(0.42, 0.18, "#c07aff", { rz: Math.PI }, Math.PI, 14); for (const x of [-0.42, 0.42]) { b.box(0.36, 0.42, 0.36, "#c07aff", { x, y: 0.2 }); b.box(0.38, 0.2, 0.38, "#e8e8f0", { x, y: 0.5 }); } break;
    case "slowmo": b.cyl(0.6, 0.6, 0.2, "#ffd23a", { rx: Math.PI / 2 }, 16); b.cyl(0.48, 0.48, 0.22, "#fff8e0", { rx: Math.PI / 2 }, 16); b.box(0.06, 0.36, 0.26, "#2a2a30", { y: 0.14 }); b.box(0.26, 0.06, 0.26, "#2a2a30", { x: 0.11 }); break;
    case "ghost": b.sphere(0.5, "#e8f0ff", { y: 0.2 }, 12, 8); b.cyl(0.5, 0.56, 0.6, "#e8f0ff", { y: -0.2 }, 12, true); for (const x of [-0.17, 0.17]) b.sphere(0.09, "#2a2a40", { x, y: 0.3, z: 0.44 }, 6, 5); break;
    case "double": b.cyl(0.62, 0.62, 0.18, "#ffb02a", { rx: Math.PI / 2 }, 16); b.box(0.16, 0.5, 0.22, "#ffffff", { x: -0.15 }); b.box(0.36, 0.14, 0.22, "#ffffff", { x: 0.12, rz: 0.8 }); b.box(0.36, 0.14, 0.22, "#ffffff", { x: 0.12, rz: -0.8 }); break;
    case "overdrive": b.extrude([[0.1, 0.6], [-0.3, 0.0], [0.0, 0.0], [-0.12, -0.6], [0.32, 0.08], [0.02, 0.08]], 0.24, "#ff5a6a", {}, 0.03); break;
    case "repair": b.box(0.24, 1.0, 0.16, "#c8ccd4", { rz: 0.7 }, 0.04); b.torus(0.2, 0.08, "#c8ccd4", { x: 0.36, y: 0.32 }, Math.PI * 1.5, 10); b.box(0.9, 0.3, 0.3, "#3aff8a", { y: -0.2, rz: -0.7 }, 0.06); break;
    case "ammo": b.box(0.9, 0.6, 0.6, "#5a6a3a", {}, 0.08); b.box(0.92, 0.14, 0.62, "#ffd23a", { y: 0.12 }); break;
  }
  return b.build();
}
/** a breakable supply crate: banded box with glowing panels */
export function crateModel() {
  const b = new Builder();
  b.box(1.8, 1.8, 1.8, BODY, { y: 0.9 }, 0.14);
  for (const y of [0.25, 1.55]) b.box(1.86, 0.16, 1.86, TRIM, { y }, 0.04);
  for (const [x, z, ry] of [[0, 0.93, 0], [0, -0.93, 0], [0.93, 0, Math.PI / 2], [-0.93, 0, Math.PI / 2]] as const) b.box(0.9, 0.7, 0.04, GLOW, { x, y: 0.9, z, ry });
  return b.build();
}
/** a unit glowing bar (scaled into beams, lasers and fences): runs along +z from 0 to 1 */
export function barModel() { const b = new Builder(); b.box(1, 1, 1, GLOW, { z: 0.5 }); return b.build(); }
/** the gold ring every pickup floats in (so they read from far away) */
export function ringModel() { const b = new Builder(); b.torus(1.0, 0.07, GLOW, {}, Math.PI * 2, 20); return b.build(); }

/** what your bombs look like on the road */
export function bombModel(k: BombId) {
  const b = new Builder();
  switch (k) {
    case "spike": b.cyl(0.6, 0.7, 0.3, DARK, { y: 0.15 }, 12); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; b.cone(0.1, 0.45, "#c8ccd4", { x: Math.cos(a) * 0.6, y: 0.3, z: Math.sin(a) * 0.6 }, 5); } b.sphere(0.14, GLOW, { y: 0.35 }, 6, 5); break;
    case "oil": b.cyl(2.2, 2.4, 0.06, "#14161c", { y: 0.04 }, 18); b.sphere(0.5, "#2a2440", { x: 0.8, y: 0.06, z: 0.5, sy: 0.12 }, 8, 5); break;
    case "emp": b.sphere(0.5, "#5ad8ff", {}, 12, 8); b.torus(0.6, 0.06, GLOW, { rx: Math.PI / 2 }, Math.PI * 2, 14); break;
    case "cluster": b.sphere(0.45, DARK, {}, 12, 8); b.cyl(0.12, 0.12, 0.3, "#c8ccd4", { y: 0.5 }, 8); b.sphere(0.1, GLOW, { y: 0.68 }, 6, 5); break;
    case "shock": b.cyl(0.5, 0.5, 0.5, "#7a5aff", { y: 0.25 }, 12); b.torus(0.55, 0.08, GLOW, { y: 0.5, rx: Math.PI / 2 }, Math.PI * 2, 14); break;
    case "strike": b.capsule(0.22, 1.4, "#c8ccd4", { rx: Math.PI / 2 }, 8); for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; b.box(0.04, 0.4, 0.4, "#ff5a3a", { x: Math.cos(a) * 0.22, y: Math.sin(a) * 0.22, z: -0.7, rz: a }); } break;
  }
  return b.build();
}
export function missileModel() { const b = new Builder(); b.capsule(0.2, 1.2, "#e8ecf4", { rx: Math.PI / 2 }, 8); b.cone(0.21, 0.4, "#ff3a3a", { z: 0.9, rx: Math.PI / 2 }, 8); b.sphere(0.16, GLOW, { z: -0.85 }, 6, 5); return b.build(); }

// ---------------------------------------------------------------- track furniture (frames: x right is -B, y up N, z forward T)
/** a checkpoint gate over the road (width w): two pylons, a glowing ring band overhead */
export function cpGateModel(w: number) {
  const b = new Builder(), h = 7.5;
  for (const x of [-1, 1]) { b.box(1.0, h, 1.0, BODY, { x: x * (w / 2 + 1.0), y: h / 2 }, 0.2); b.box(1.2, 0.5, 1.2, DARK, { x: x * (w / 2 + 1.0), y: 0.25 }, 0.1); b.box(0.2, h - 1.5, 0.3, GLOW, { x: x * (w / 2 + 0.48), y: h / 2 }); }
  b.box(w + 3, 1.1, 1.0, BODY, { y: h }, 0.25);
  b.box(w + 2.6, 0.4, 1.06, GLOW, { y: h - 0.2 });
  for (let i = 0; i < 6; i++) b.box(1.2, 0.6, 1.1, TRIM, { x: -w / 2 + 1 + i * (w - 2) / 5, y: h + 0.75 }, 0.1);
  return b.build();
}
/** the start / finish gantry: chequered banner beam, screens, light pods */
export function gantryModel(w: number) {
  const b = new Builder(), h = 9.5;
  for (const x of [-1, 1]) { b.box(1.6, h + 1, 1.6, DARK, { x: x * (w / 2 + 1.4), y: (h + 1) / 2 }, 0.2); b.box(0.3, h - 1, 0.3, GLOW, { x: x * (w / 2 + 0.55), y: h / 2, z: 0.6 }); b.box(3.2, 2.2, 0.4, "#141820", { x: x * (w / 2 + 1.4), y: h + 2.4 }, 0.1); b.box(2.9, 1.9, 0.44, BODY, { x: x * (w / 2 + 1.4), y: h + 2.4 }); }
  b.box(w + 4.6, 2.2, 1.4, DARK, { y: h }, 0.3);
  for (let i = 0; i < 16; i++) for (let r = 0; r < 2; r++) b.box((w + 4) / 16, 0.9, 1.46, (i + r) % 2 ? "#ffffff" : "#16181e", { x: -(w + 4) / 2 + (i + 0.5) * (w + 4) / 16, y: h - 0.45 + r * 0.9 });
  for (let i = 0; i < 5; i++) b.sphere(0.3, i < 3 ? "#ff3a3a" : "#3aff6a", { x: -1.6 + i * 0.8, y: h - 1.5, z: 0.8 }, 8, 6);
  b.box(w + 4.6, 0.25, 1.5, GLOW, { y: h + 1.2 });
  return b.build();
}
/** a pillar shaft of height 1 (scaled to reach the land), its cap under the track and its foot */
export function pillarModel() { const b = new Builder(); b.cyl(0.9, 1.1, 1, BODY, { y: -0.5 }, 10); return b.build(); }
export function pillarCapModel() { const b = new Builder(); b.box(3.2, 0.6, 2.2, TRIM, { y: -0.2 }); b.box(2.2, 0.5, 1.6, BODY, { y: -0.7 }); return b.build(); }
export function pillarFootModel() { const b = new Builder(); b.box(3.0, 0.8, 3.0, "#6a6e78", { y: 0.2 }); b.box(2.3, 0.4, 2.3, "#7a7e88", { y: 0.8 }); return b.build(); }
/** a light-tunnel arch over the road (width w) */
export function archModel(w: number) {
  const b = new Builder(), r = w / 2 + 1.2;
  for (let i = 0; i < 9; i++) {
    const a0 = Math.PI * (i / 9), a1 = Math.PI * ((i + 1) / 9), x0 = Math.cos(a0) * r, y0 = Math.sin(a0) * r * 0.85, x1 = Math.cos(a1) * r, y1 = Math.sin(a1) * r * 0.85;
    const L = Math.hypot(x1 - x0, y1 - y0), rz = Math.atan2(y1 - y0, x1 - x0);
    b.box(L + 0.2, 0.7, 1.2, BODY, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, rz }, 0.1);
    b.box(L + 0.1, 0.2, 1.26, GLOW, { x: (x0 + x1) / 2 - Math.sin(rz) * 0.3, y: (y0 + y1) / 2 + Math.cos(rz) * -0.3, rz });
  }
  for (const x of [-1, 1]) b.box(1.0, 1.2, 1.4, TRIM, { x: x * r, y: 0.4 }, 0.1);
  return b.build();
}
/** a trackside post: a pole with a flag banner (body / trim colours) and a lamp head that glows */
export function postModel() {
  const b = new Builder();
  b.cyl(0.12, 0.16, 7, "#3a3e48", { y: 3.5 }, 8);
  b.box(0.06, 3.2, 1.6, BODY, { y: 5.0, z: 0.85 }, 0.02);
  b.box(0.07, 0.6, 1.6, TRIM, { y: 3.6, z: 0.85 }, 0.02);
  b.box(1.4, 0.14, 0.14, "#3a3e48", { x: 0.65, y: 7.0 });
  b.box(0.7, 0.24, 0.5, "#3a3e48", { x: 1.2, y: 6.9 }, 0.06); b.box(0.6, 0.06, 0.4, GLOW, { x: 1.2, y: 6.76 });
  return b.build();
}
/** a grandstand full of fans (painted per seat row) */
export function standModel(low: boolean) {
  const b = new Builder(), rows = 6, cols = low ? 14 : 22;
  for (let r = 0; r < rows; r++) b.box(cols * 1.0 + 2, 0.7, 1.4, "#c8ccd4", { y: 0.35 + r * 0.8, z: -r * 1.4 });
  b.box(cols * 1.0 + 3, 0.6, rows * 1.4 + 1.6, "#7a8090", { y: rows * 0.8 + 3.8, z: -rows * 0.7 + 0.2, rx: 0.12 });
  b.box(cols * 1.0 + 3.2, 0.25, 0.3, GLOW, { y: rows * 0.8 + 3.55, z: 0.95 });
  for (const x of [-1, 1]) b.box(0.4, rows * 0.8 + 4, 0.4, "#5a5e68", { x: x * (cols * 0.5 + 1.2), y: (rows * 0.8 + 4) / 2, z: -rows * 1.4 + 0.6 });
  const pal = ["#ff3a5a", "#3a8aff", "#ffd23a", "#3aff8a", "#ffffff", "#ff8a3a", "#b06aff", "#2a2a30"];
  let k = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (((r * 7 + c * 13) % 9) === 0) continue;
    const x = -cols / 2 + c + 0.5, y = 1.0 + r * 0.8, z = -r * 1.4 - 0.1;
    b.box(0.55, 0.6, 0.4, pal[(k++ * 5 + r) % pal.length], { x, y, z });
    b.box(0.34, 0.34, 0.34, ["#f0c8a0", "#c88a5a", "#8a5a3a", "#e8b890"][(r + c) % 4], { x, y: y + 0.5, z });
  }
  b.box(cols + 2, 1.0, 0.2, BODY, { y: 0.5, z: 0.75 });
  b.box(cols + 2, 0.18, 0.22, GLOW, { y: 1.08, z: 0.76 });
  return b.build();
}
