// Finley's Reef Rescue — every model, carved from voxels. A VoxGrid collects little cubes on a grid and emits only the
// faces you can see (light top, two side tones, dark underside, soft occlusion toward the bottom), so a fish of a few
// hundred cubes is one light mesh. Here are Finley (teal and gold, a red bandana), the fry, sharks, piranhas, eels, a
// crab, jellyfish, a gull, the six bosses, bombs, pearls and coins, the tank's stone and its golden pins, pipe tiles,
// the riddle items and hazards, and the reef props for the backdrops.
import * as THREE from "three";
import { Vox } from "./vox";
import { shade } from "./util";

export class VoxGrid {
  private cells = new Map<string, string>();
  constructor(public s: number) {}
  private k(x: number, y: number, z: number) { return x + "," + y + "," + z; }
  set(x: number, y: number, z: number, c: string) { this.cells.set(this.k(x, y, z), c); }
  has(x: number, y: number, z: number) { return this.cells.has(this.k(x, y, z)); }
  del(x: number, y: number, z: number) { this.cells.delete(this.k(x, y, z)); }
  /** an ellipsoid of cubes (centre and radii in cells); colour can depend on the cell */
  blob(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, c: string | ((x: number, y: number, z: number) => string)) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let z = Math.floor(cz - rz); z <= Math.ceil(cz + rz); z++) {
      const dx = (x - cx) / rx, dy = (y - cy) / ry, dz = (z - cz) / rz;
      if (dx * dx + dy * dy + dz * dz <= 1) this.set(x, y, z, typeof c === "string" ? c : c(x, y, z));
    }
  }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: string) { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) this.set(x, y, z, c); }
  line(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r: number, c: string) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0, z1 - z0)));
    for (let i = 0; i <= n; i++) { const t = i / n; this.blob(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t, r, r, r, c); }
  }
  /** one merged mesh, offset so (ox, oy, oz) in cells sits at the origin */
  build(ox = 0, oy = 0, oz = 0, v = new Vox()) {
    const s = this.s;
    for (const [key, c] of this.cells) {
      const [x, y, z] = key.split(",").map(Number);
      let skip = "";
      if (this.has(x + 1, y, z)) skip += "px "; if (this.has(x - 1, y, z)) skip += "nx "; if (this.has(x, y + 1, z)) skip += "py ";
      if (this.has(x, y - 1, z)) skip += "ny "; if (this.has(x, y, z + 1)) skip += "pz "; if (this.has(x, y, z - 1)) skip += "nz ";
      if (skip.length >= 18) continue;
      v.box((x - ox) * s, (y - oy) * s, (z - oz) * s, (x - ox + 1) * s, (y - oy + 1) * s, (z - oz + 1) * s, c, { skip, ao: 0.12 });
    }
    return v;
  }
  geometry(ox = 0, oy = 0, oz = 0) { return this.build(ox, oy, oz).geometry(); }
}

export const MAT = () => new THREE.MeshLambertMaterial({ vertexColors: true });

// ---------------------------------------------------------------- fish
export interface FishParts { body: THREE.BufferGeometry; tail: THREE.BufferGeometry; fin: THREE.BufferGeometry; len: number }
export interface FishLook { body: string; belly: string; stripe: string; fin: string; eye?: string; band?: string; teeth?: boolean; patch?: boolean; hat?: boolean; spots?: string; scale: number; long?: number; tall?: number }
/** a voxel fish facing +x: the body (with eyes, stripes, a bandana or teeth), a tail and a fin to animate */
export function fish(L: FishLook): FishParts {
  const s = 0.085 * L.scale, g = new VoxGrid(s), long = L.long ?? 1, tall = L.tall ?? 1;
  const rx = 6 * long, ry = 4.2 * tall, rz = 3;
  g.blob(0, 0, 0, rx, ry, rz, (x, y) => (y < -ry * 0.25 ? L.belly : L.spots && ((x * 3 + y * 5) & 7) === 0 ? L.spots : L.body));
  // stripes
  for (const sx of [-2.5, 1.5]) for (let y = -6; y <= 6; y++) for (let z = -4; z <= 4; z++) { const x = Math.round(sx * long); if (g.has(x, y, z)) g.set(x, y, z, L.stripe); if (g.has(x + 1, y, z)) g.set(x + 1, y, z, L.stripe); }
  // eye: white, pupil, glint on both sides
  const ex = Math.round(rx * 0.55), ey = Math.round(ry * 0.25);
  for (const side of [-1, 1]) {
    const z = side * Math.round(rz);
    g.box(ex - 1, ey - 1, z, ex + 1, ey + 1, z, "#ffffff"); g.set(ex + 1, ey, z + side, L.eye ?? "#141018"); g.set(ex, ey, z + side, L.eye ?? "#141018"); g.set(ex + 1, ey + 1, z + side, "#ffffff");
    if (L.patch && side > 0) g.box(ex - 1, ey - 1, z + 1, ex + 1, ey + 1, z + 1, "#1a1418");
  }
  if (L.band) { for (let y = Math.round(ry * 0.4); y <= Math.round(ry * 0.4) + 1; y++) for (let z = -4; z <= 4; z++) for (let x = Math.round(rx * 0.1); x <= Math.round(rx * 0.5); x++) if (g.has(x, y, z) && !g.has(x, y + 2, z)) g.set(x, y, z, L.band); g.box(-Math.round(rx * 0.2) - 2, Math.round(ry * 0.7), 0, -Math.round(rx * 0.2), Math.round(ry * 0.7) + 1, 0, L.band); }
  if (L.teeth) for (let z = -2; z <= 2; z++) { g.set(Math.round(rx), -1, z, "#ffffff"); g.set(Math.round(rx) - 1, -2, z, "#ffffff"); g.set(Math.round(rx), 0, z, "#3a0a14"); }
  else g.box(Math.round(rx), -2, -1, Math.round(rx), -1, 1, shade(L.body, -0.4));
  if (L.hat) { g.box(-3, Math.round(ry) + 1, -4, 3, Math.round(ry) + 1, 4, "#1a1418"); g.box(-2, Math.round(ry) + 2, -3, 2, Math.round(ry) + 3, 3, "#1a1418"); g.set(0, Math.round(ry) + 3, 4, "#f2f2f2"); }
  // dorsal fin as part of the body
  for (let i = 0; i < 4; i++) g.box(-2 + i, Math.round(ry) + 1, 0, -1 + i, Math.round(ry) + 3 - i, 0, L.fin);
  const body = g.geometry();
  const t = new VoxGrid(s);
  for (let i = 0; i < 5; i++) t.box(-i, -1 - i, 0, -i, 1 + i, 0, i > 2 ? shade(L.fin, -0.15) : L.fin);
  const f = new VoxGrid(s);
  f.box(0, 0, 0, 2, 0, 1, L.fin); f.box(0, -1, 1, 1, -1, 1, L.fin);
  return { body, tail: t.geometry(0, 0, 0), fin: f.geometry(0, 0, 0), len: rx * 2 * s };
}
export const LOOKS = {
  finley: { body: "#29c8c0", belly: "#9af0e0", stripe: "#ffc23a", fin: "#ffb02a", band: "#e8323e", scale: 1 } as FishLook,
  fry: (c: string): FishLook => ({ body: c, belly: shade(c, 0.45), stripe: "#ffffff", fin: shade(c, -0.15), scale: 0.62 }),
  shark: { body: "#6a8aa8", belly: "#e8eef4", stripe: "#6a8aa8", fin: "#56748e", teeth: true, scale: 1.35, long: 1.5, tall: 0.85 } as FishLook,
  piranha: { body: "#d84a2a", belly: "#ffb05a", stripe: "#d84a2a", fin: "#8a2a1a", teeth: true, scale: 0.9, spots: "#a8321a" } as FishLook,
};
export const BOSS_LOOK: Record<string, FishLook> = {
  gnash: { body: "#5a7088", belly: "#e8eef4", stripe: "#5a7088", fin: "#4a5e74", teeth: true, patch: true, hat: true, scale: 3.4, long: 1.5, tall: 0.85 },
  orca: { body: "#1a1a22", belly: "#f2f6ff", stripe: "#1a1a22", fin: "#14141a", teeth: true, scale: 3.3, long: 1.45, tall: 0.95, spots: "#e8eef8" },
  angler: { body: "#2a2240", belly: "#4a3a6a", stripe: "#2a2240", fin: "#1a1430", teeth: true, scale: 3.2, long: 1.1, tall: 1.1, eye: "#7cff8a" },
};

// ---------------------------------------------------------------- creatures that aren't fish-shaped
export function crab(scale = 1, crown = false) {
  const g = new VoxGrid(0.09 * scale);
  g.blob(0, 0, 0, 5, 3, 4, (x, y) => (y > 1 ? "#ff6a4a" : "#d83a2a"));
  for (const sx of [-1, 1]) {
    g.line(sx * 4, 0, 2, sx * 7, 2, 4, 0.8, "#d83a2a"); g.blob(sx * 8, 3, 4, 2, 1.6, 1.4, "#ff6a4a"); g.box(sx * 8 - 1, 4, 3, sx * 8 + 1, 5, 5, "#ff8a6a");
    for (let l = 0; l < 3; l++) g.line(sx * 4, -1, -2 + l * 2, sx * 7, -4, -3 + l * 2, 0.5, "#b8321a");
    g.line(sx * 1.5, 2, 2, sx * 2, 5, 2, 0.4, "#b8321a"); g.box(sx * 2, 5, 2, sx * 2, 6, 2, "#ffffff"); g.set(sx * 2, 6, 3, "#141018");
  }
  if (crown) { g.box(-3, 4, -2, 3, 4, 2, "#ffd23f"); for (const x of [-3, 0, 3]) g.box(x, 5, 0, x, 6, 0, "#ffd23f"); g.set(0, 6, 1, "#e8323e"); }
  return g.geometry();
}
export function jelly(c = "#ff8ad8") {
  const g = new VoxGrid(0.09);
  g.blob(0, 0, 0, 4, 3, 4, (x, y) => (y > 1 ? shade(c, 0.3) : c));
  for (let y = -3; y <= 0; y++) for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) if (y < 0) g.del(x, y, z);
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; g.line(Math.cos(a) * 3, -1, Math.sin(a) * 3, Math.cos(a) * 3.4, -7 - (k % 2) * 2, Math.sin(a) * 3.4, 0.35, shade(c, -0.15)); }
  g.set(1, 1, 4, "#141018"); g.set(-1, 1, 4, "#141018");
  return g.geometry();
}
export function eelSeg(head: boolean) {
  const g = new VoxGrid(0.1);
  g.blob(0, 0, 0, 2.2, 2, 1.8, (x, y) => (y > 0 ? "#c8d83a" : "#8aa82a"));
  if (head) { g.blob(2, 0.5, 0, 2.2, 1.8, 1.6, "#c8d83a"); g.set(3, 1, 2, "#ffffff"); g.set(4, 1, 2, "#141018"); g.set(3, 1, -2, "#ffffff"); g.set(4, 1, -2, "#141018"); g.box(4, -1, -1, 4, -1, 1, "#3a3a14"); }
  else { g.set(0, 2, 0, "#3a4a14"); g.set(-1, 1, 2, "#3a4a14"); }
  return g.geometry();
}
export function gull() {
  const g = new VoxGrid(0.1);
  g.blob(0, 0, 0, 4, 2.2, 2, "#f4f6fa"); g.blob(4, 1, 0, 2, 1.8, 1.6, "#f4f6fa"); g.box(6, 1, -1, 7, 1, 1, "#ffb02a"); g.set(5, 2, 2, "#141018"); g.set(5, 2, -2, "#141018");
  for (const sz of [-1, 1]) for (let i = 0; i < 6; i++) g.box(-2 + i, 1, sz * (2 + i), 1 + i, 1, sz * (2 + i), i > 3 ? "#5a6a7a" : "#c8d0d8");
  g.box(-6, 0, -1, -4, 0, 1, "#c8d0d8");
  return g.geometry();
}
export function kraken(scale = 1) {
  const g = new VoxGrid(0.12 * scale);
  g.blob(0, 6, 0, 7, 8, 6, (x, y) => (y > 10 ? "#c84aa8" : (x + y) % 5 === 0 ? "#e87ac8" : "#a83a8a"));
  for (const sx of [-1, 1]) { g.box(sx * 3 - 1, 6, 5, sx * 3 + 1, 8, 6, "#fff4d0"); g.box(sx * 3, 6, 6, sx * 3, 7, 7, "#141018"); }
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; let x = 0, y = 0, z = 0; for (let i = 0; i < 12; i++) { const nx = Math.cos(a) * (3 + i * 0.9), nz = Math.sin(a) * (2 + i * 0.6), ny = -i * 0.8 + Math.sin(i * 0.8 + k) * 1.5; g.line(x, y, z, nx, ny, nz, 1.6 - i * 0.1, i % 3 === 0 ? "#e87ac8" : "#a83a8a"); x = nx; y = ny; z = nz; } }
  g.box(-2, 15, -2, 2, 15, 2, "#ffd23f"); for (const x of [-2, 0, 2]) g.box(x, 16, 0, x, 17, 0, "#ffd23f");
  return g.geometry();
}
export function eelKing() {
  const g = new VoxGrid(0.14);
  g.blob(0, 0, 0, 8, 5, 4, (x, y) => (y > 0 ? "#d8e83a" : "#9ab82a"));
  g.blob(7, 1, 0, 5, 4, 3.5, "#d8e83a"); g.box(10, 2, 3, 11, 3, 4, "#ffffff"); g.set(11, 2, 4, "#e8323e"); g.box(10, 2, -4, 11, 3, -3, "#ffffff"); g.set(11, 2, -4, "#e8323e");
  for (let i = 0; i < 4; i++) g.box(9 + i, -1, -1, 9 + i, -1, 1, "#fff4d0");
  g.box(5, 5, -2, 9, 5, 2, "#ffd23f"); for (const x of [5, 7, 9]) g.box(x, 6, 0, x, 7, 0, "#ffd23f");
  for (let i = 0; i < 6; i++) g.box(-6 + i * 2, 5, 0, -6 + i * 2, 7, 0, "#7cff8a");
  return g.geometry();
}

// ---------------------------------------------------------------- tank pieces and treasure
export function pinGeo() {
  const g = new VoxGrid(0.1);
  g.box(-1, -1, 0, 1, 1, 30, "#ffc23a"); g.box(-1, 1, 0, 1, 1, 30, "#ffe08a");
  g.blob(0, 0, 33, 3.2, 3.2, 1.2, "#ffc23a");
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) { g.del(x, y, 33); g.del(x, y, 32); g.del(x, y, 34); }
  g.box(-1, -1, 30, 1, 1, 31, "#d88a1a");
  return g.geometry(0, 0, 0);
}
export function pearl() { const g = new VoxGrid(0.07); g.blob(0, 0, 0, 2.4, 2.4, 2.4, (x, y) => (y > 0 && x < 0 ? "#ffffff" : "#ffe0f0")); return g.geometry(); }
export function coin() { const g = new VoxGrid(0.07); g.blob(0, 0, 0, 2.6, 2.6, 0.9, (x, y) => (x * x + y * y < 3 ? "#ffe08a" : "#ffc23a")); return g.geometry(); }
export function bomb() {
  const g = new VoxGrid(0.08);
  g.blob(0, 0, 0, 3.4, 3.4, 3.4, (x, y) => (x < -1 && y > 1 ? "#5a5a6a" : "#24222c")); g.box(-1, 3, -1, 1, 4, 1, "#8a8a96"); g.line(0, 4, 0, 1, 7, 0, 0.4, "#c8a070");
  return g.geometry();
}

// ---------------------------------------------------------------- pipe tiles (centred, facing the camera)
export function pipeTile(m: number, plate: string, pipe: string) {
  const g = new VoxGrid(0.1);
  g.box(-4, -4, -1, 4, 4, -1, plate); for (const [x, y] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) g.set(x, y, 0, shade(plate, -0.3));
  const P = (x0: number, y0: number, x1: number, y1: number) => { g.box(x0, y0, 0, x1, y1, 2, pipe); g.box(x0, y0, 2, x1, y1, 2, shade(pipe, 0.25)); };
  P(-1, -1, 1, 1);
  if (m & 1) P(-1, 1, 1, 4); if (m & 4) P(-1, -4, 1, -1); if (m & 2) P(1, -1, 4, 1); if (m & 8) P(-4, -1, -1, 1);
  for (const [b, x, y] of [[1, 0, 4], [4, 0, -4], [2, 4, 0], [8, -4, 0]] as [number, number, number][]) if (m & b) g.box(x - (b & 5 ? 2 : 0), y - (b & 10 ? 2 : 0), 0, x + (b & 5 ? 2 : 0), y + (b & 10 ? 2 : 0), 2, shade(pipe, -0.25));
  return g.geometry();
}

// ---------------------------------------------------------------- riddle items (about one unit across)
export function item(id: string) {
  const g = new VoxGrid(0.09);
  const C = (h: string) => h;
  switch (id) {
    case "hammer": g.box(-1, -6, -1, 0, 3, 0, C("#a8783a")); g.box(-4, 3, -2, 3, 6, 1, C("#8a98a8")); g.box(-4, 6, -2, 3, 6, 1, C("#c8d4e0")); break;
    case "pillow": g.blob(0, 0, 0, 6, 4, 2, (x, y) => ((x + y) % 4 === 0 ? "#e8e8f8" : "#d8f0d0")); break;
    case "can": g.box(-3, -4, -2, 2, 2, 2, "#5ab84a"); g.line(2, 0, 0, 6, 4, 0, 0.8, "#5ab84a"); g.box(6, 4, -1, 7, 5, 1, "#3a8a2a"); g.line(-3, 2, 0, -1, 5, 0, 0.6, "#3a8a2a"); g.line(-1, 5, 0, 2, 2, 0, 0.6, "#3a8a2a"); break;
    case "dryer": g.box(-2, -6, -1, 0, -1, 1, "#e8323e"); g.blob(0, 1, 0, 4, 3, 2.5, "#ff5a6a"); g.box(3, 0, -1, 6, 2, 1, "#c8283a"); break;
    case "umbrella": g.blob(0, 2, 0, 7, 4, 7, (x) => (x % 3 === 0 ? "#ffd23f" : "#e8323e")); for (let x = -8; x <= 8; x++) for (let z = -8; z <= 8; z++) for (let y = -3; y <= 1; y++) g.del(x, y, z); g.box(0, -6, 0, 0, 2, 0, "#3a2a2a"); g.box(-1, -6, 0, 0, -6, 0, "#3a2a2a"); break;
    case "balloon": g.blob(0, 2, 0, 4, 5, 4, "#ff6aa8"); g.set(-1, 5, 3, "#ffd0e8"); g.line(0, -3, 0, 1, -8, 0, 0.3, "#f2f2f2"); break;
    case "scissors": for (const s of [-1, 1]) { g.line(0, 0, 0, s * 3, 7, 0, 0.6, "#c8d4e0"); g.blob(s * -2, -3, 0, 2, 2, 0.8, "#e8323e"); } break;
    case "worm": for (let i = 0; i < 8; i++) g.blob(-5 + i * 1.4, Math.sin(i * 0.9) * 1.5, 0, 1.3, 1.3, 1.3, i === 7 ? "#ff8aa8" : "#ff6a8a"); g.set(5, 1, 1, "#141018"); break;
    case "musicbox": g.box(-4, -3, -3, 4, 2, 3, "#c87a3a"); g.box(-4, 2, -3, 4, 3, 3, "#ffd23f"); g.box(-1, 4, 0, 1, 6, 0, "#ff8ad8"); g.box(5, -1, 0, 6, 0, 0, "#c8d4e0"); break;
    case "trumpet": g.line(-6, 0, 0, 3, 0, 0, 0.7, "#ffc23a"); g.blob(5, 0, 0, 1.5, 3, 3, "#ffc23a"); g.box(-2, 1, 0, 0, 2, 0, "#ffd23f"); break;
    case "sandwich": g.box(-5, -2, -3, 5, -1, 3, "#e8b86a"); g.box(-5, 0, -3, 5, 0, 3, "#7cc84a"); g.box(-5, 1, -3, 5, 1, 3, "#e8323e"); g.box(-5, 2, -3, 5, 3, 3, "#e8b86a"); break;
    case "sword": g.box(0, -2, 0, 1, 9, 0, "#d8e0e8"); g.box(-2, -3, -1, 3, -2, 1, "#ffc23a"); g.box(0, -7, 0, 1, -4, 0, "#5a3a2a"); break;
    case "cork": g.blob(0, 0, 0, 3, 4, 3, "#c8985a"); g.set(0, 4, 0, "#a8783a"); break;
    case "match": g.box(0, -6, 0, 0, 4, 0, "#e8c88a"); g.blob(0, 5, 0, 1.3, 1.6, 1.3, "#e8323e"); break;
    case "plug": g.blob(0, 0, 0, 4, 2, 4, "#2a2a30"); g.box(0, 2, 0, 0, 6, 0, "#c8d4e0"); g.blob(0, 7, 0, 1, 1, 1, "#c8d4e0"); break;
    case "sponge": g.box(-4, -3, -2, 4, 3, 2, "#ffe04a"); for (let k = 0; k < 8; k++) g.set(-3 + (k * 5) % 7, -2 + (k * 3) % 5, 2, "#c8a82a"); g.box(-4, -3, -2, 4, -2, 2, "#5ab84a"); break;
    case "glove": g.blob(0, -1, 0, 4, 4, 2, "#ffd23f"); for (let f = 0; f < 4; f++) g.box(-3 + f * 2, 3, -1, -2 + f * 2, 6, 1, "#ffd23f"); g.box(5, 0, -1, 6, 3, 1, "#ffd23f"); g.box(-4, -6, -2, 4, -5, 2, "#e8b82a"); break;
    case "spoon": g.box(0, -6, 0, 0, 2, 0, "#c8d4e0"); g.blob(0, 4, 0, 2, 3, 1, "#c8d4e0"); break;
    case "steak": g.blob(0, 0, 0, 6, 4, 1.5, (x, y) => ((x + y) % 5 === 0 ? "#ffd0c0" : "#c83a3a")); g.box(5, -1, -1, 8, 0, 1, "#f2f2f2"); break;
    case "ketchup": g.box(-2, -5, -2, 2, 3, 2, "#e8323e"); g.box(-1, 4, -1, 1, 6, 1, "#f2f2f2"); g.box(-2, -1, 2, 2, 1, 2, "#ffffff"); break;
    case "key": g.blob(0, 4, 0, 3, 3, 1, "#ffc23a"); g.del(0, 4, 0); g.del(0, 4, 1); g.del(0, 4, -1); g.box(0, -6, 0, 0, 1, 0, "#ffc23a"); g.box(1, -6, 0, 2, -5, 0, "#ffc23a"); g.box(1, -3, 0, 2, -3, 0, "#ffc23a"); break;
    case "banana": for (let i = 0; i < 9; i++) g.blob(-5 + i * 1.2, Math.sin((i / 8) * Math.PI) * 3, 0, 1.4, 1.4, 1.2, i === 0 || i === 8 ? "#5a4a2a" : "#ffe04a"); break;
    case "spring": for (let i = 0; i < 6; i++) g.blob(0, -5 + i * 2, 0, 3, 0.7, 3, i % 2 ? "#c8d4e0" : "#8a98a8"); for (let i = 0; i < 6; i++) for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) g.del(x, -5 + i * 2, z); break;
    case "glue": g.box(-2, -5, -2, 2, 2, 2, "#f2f2f2"); g.box(-1, 3, -1, 1, 6, 1, "#ff8a3a"); g.box(-2, -2, 2, 2, 0, 2, "#3a8aff"); break;
    case "kite": g.box(-4, -4, 0, 4, 4, 0, "#ff6aa8"); for (let i = -4; i <= 4; i++) { g.set(i, i, 1, "#ffd23f"); g.set(i, -i, 1, "#ffd23f"); } g.line(0, -4, 0, 2, -9, 0, 0.3, "#f2f2f2"); break;
    case "bread": g.blob(0, 0, 0, 6, 3, 3, (x, y) => (y > 1 ? "#c8783a" : "#f2c88a")); break;
    case "torch": g.box(0, -7, 0, 1, 1, 1, "#6a4428"); g.blob(0.5, 4, 0.5, 2, 3, 2, (x, y) => (y > 5 ? "#ffd23f" : "#ff6a2a")); break;
    case "icecube": g.box(-3, -3, -3, 3, 3, 3, "#bfe8ff"); g.box(-3, 3, -3, 3, 3, 3, "#e8f8ff"); g.set(-2, 2, 3, "#ffffff"); break;
    case "lantern": g.box(-3, -4, -3, 3, 3, 3, "#ffd27a"); g.box(-4, 3, -4, 4, 4, 4, "#3a2a2a"); g.box(-4, -5, -4, 4, -4, 4, "#3a2a2a"); g.box(-1, 5, 0, 1, 6, 0, "#3a2a2a"); g.box(-1, -1, 3, 1, 1, 3, "#fff6d0"); break;
    case "blindfold": g.box(-6, -1, -1, 6, 1, 1, "#2a2a3a"); g.box(-2, -2, -1, 2, 2, 1, "#2a2a3a"); break;
    default: g.blob(0, 0, 0, 3, 3, 3, "#ffffff");
  }
  return g.geometry();
}

// ---------------------------------------------------------------- riddle hazards
export function hazard(id: string): THREE.BufferGeometry {
  const g = new VoxGrid(0.12);
  switch (id) {
    case "fan": g.blob(0, 0, 0, 12, 12, 2, (x, y) => (Math.hypot(x, y) > 10 ? ((Math.atan2(y, x) * 6) | 0) % 2 ? "#ffc23a" : "#2a2a30" : "#c8d4e0")); for (let x = -9; x <= 9; x++) for (let y = -9; y <= 9; y++) for (let z = -2; z <= 2; z++) if (Math.hypot(x, y) <= 9.5) g.del(x, y, z); g.blob(0, 0, 0, 2.4, 2.4, 2.4, "#e8323e"); break;
    case "net": for (let x = -12; x <= 12; x += 3) g.box(x, -10, 0, x, 10, 0, "#e8dcc0"); for (let y = -10; y <= 10; y += 3) g.box(-12, y, 0, 12, y, 0, "#e8dcc0"); g.box(-1, 10, 0, 1, 26, 0, "#c8b89a"); break;
    case "cannon": g.line(-8, 0, 0, 6, 3, 0, 3.2, "#2a2a34"); g.blob(7, 3.4, 0, 2.2, 3.6, 3.6, "#1a1a20"); for (const z of [-4, 4]) g.blob(-4, -3, z, 3.4, 3.4, 1, "#6a4428"); g.box(-12, -6, -5, 2, -5, 5, "#5a3a22"); break;
    case "drain": for (let a = 0; a < 40; a++) { const r = 2 + a * 0.25, t = a * 0.5; g.blob(Math.cos(t) * r, 0, Math.sin(t) * r, 0.8, 0.4, 0.8, a % 3 ? "#3a8ac8" : "#8ad8ff"); } g.blob(0, -1, 0, 3, 1, 3, "#0a0a14"); break;
    case "chest": g.box(-8, -6, -5, 8, 3, 5, "#8a5a2a"); g.box(-8, -6, -5, 8, -5, 5, "#5a3a1a"); g.box(-1, -2, 5, 1, 1, 6, "#ffc23a"); for (const x of [-8, 8]) g.box(x, -6, -5, x, 3, 5, "#ffc23a"); break;
    case "bowl": g.blob(0, 0, 0, 9, 8, 9, (x, y) => (y < 2 ? "#5ac8f0" : "#d8f4ff")); for (let x = -8; x <= 8; x++) for (let y = -7; y <= 9; y++) for (let z = -8; z <= 8; z++) if ((x / 8) ** 2 + (y / 7) ** 2 + (z / 8) ** 2 < 1) g.del(x, y, z); for (let x = -9; x <= 9; x++) for (let z = -9; z <= 9; z++) for (let y = 6; y <= 9; y++) g.del(x, y, z); break;
    case "ice": g.box(-8, -7, -6, 8, 8, 6, "#bfe8ff"); for (let k = 0; k < 20; k++) g.set(-8 + (k * 7) % 17, -7 + (k * 5) % 16, 6, "#ffffff"); break;
    case "oil": for (let x = -16; x <= 16; x++) for (let z = -10; z <= 10; z++) if ((x / 16) ** 2 + (z / 10) ** 2 < 1) g.set(x, 0, z, ["#1a1420", "#3a2a5a", "#2a3a4a", "#4a2a3a"][Math.abs(x + z * 3) % 4]); break;
    case "dry": for (let x = -16; x <= 16; x++) for (let z = -8; z <= 8; z++) if ((x / 16) ** 2 + (z / 8) ** 2 < 1) g.set(x, 0, z, (x * 7 + z * 3) % 5 === 0 ? "#c8a870" : "#e8cc98"); for (let k = 0; k < 6; k++) g.set(-8 + k * 3, 1, -2 + (k % 3), "#a88a5a"); break;
    default: g.blob(0, 0, 0, 4, 4, 4, "#ffffff");
  }
  return g.geometry();
}

// ---------------------------------------------------------------- reef props for the backdrops (merged into big meshes)
export function prop(kind: string, r: () => number, cols: string[], v: Vox, x: number, y: number, z: number, sc: number) {
  const g = new VoxGrid(0.25 * sc);
  const c = cols[Math.floor(r() * cols.length)] ?? "#ff6a8a";
  switch (kind) {
    case "coral": { let px = 0, py = 0; for (let b = 0; b < 5; b++) { px = 0; py = 0; const a = (r() - 0.5) * 1.6, len = 3 + r() * 4; for (let i = 0; i < len; i++) { const nx = px + Math.sin(a + i * 0.2) * 0.8, ny = py + 1; g.blob(nx, ny, (r() - 0.5) * 2, 0.9, 0.9, 0.9, i === Math.floor(len) - 1 ? shade(c, 0.35) : c); px = nx; py = ny; } } break; }
    case "fan": for (let i = -5; i <= 5; i++) for (let j = 0; j <= 7 - Math.abs(i) * 0.6; j++) if ((i + j) % 2 === 0 || j < 2) g.set(i, j, 0, (i + j) % 3 ? c : shade(c, 0.3)); break;
    case "seagrass": for (let k = 0; k < 6; k++) { const bx = (r() - 0.5) * 6, h = 3 + Math.floor(r() * 5); for (let j = 0; j < h; j++) g.set(Math.round(bx + Math.sin(j * 0.6) * 0.6), j, Math.round((r() - 0.5) * 3), j > h - 2 ? "#8ad84a" : "#4a9a3a"); } break;
    case "rock": g.blob(0, 1, 0, 3 + r() * 3, 2 + r() * 2, 3, (xx, yy) => (yy > 2 ? shade(cols[0] ?? "#6a6a7a", 0.12) : (xx + yy) % 4 === 0 ? shade(cols[0] ?? "#6a6a7a", -0.12) : cols[0] ?? "#6a6a7a")); break;
    case "shell": g.blob(0, 0.5, 0, 1.6, 1, 1.4, (xx) => (xx % 2 ? "#ffe0d0" : "#ffb8a8")); break;
    case "sponge": for (let k = 0; k < 3; k++) { const bx = (k - 1) * 2, h = 3 + k; g.box(bx, 0, 0, bx + 1, h, 1, c); g.del(bx, h, 0); } break;
    case "kelp": { const h = 10 + Math.floor(r() * 10); for (let j = 0; j < h; j++) { const ox = Math.round(Math.sin(j * 0.35) * 1.2); g.set(ox, j, 0, "#6a9a2a"); if (j % 3 === 1) { g.set(ox + 1, j, 0, "#9ac83a"); g.set(ox + 2, j + 1, 0, "#9ac83a"); } if (j % 3 === 2) { g.set(ox - 1, j, 0, "#8ab83a"); g.set(ox - 2, j + 1, 0, "#8ab83a"); } } break; }
    case "wreck": { for (let i = 0; i < 14; i++) for (let j = 0; j < 6 - Math.abs(i - 7) * 0.4; j++) g.set(i - 7, j, 0, (i + j) % 3 ? "#6a4428" : "#4a2e18"); g.box(-2, 6, 0, -1, 16, 0, "#5a3a24"); for (let j = 9; j < 15; j++) for (let i = -6; i <= 2; i++) if ((i + j) % 2) g.set(i, j, -1, "#d8c8a8"); break; }
    case "barrel": g.blob(0, 2, 0, 1.8, 2.2, 1.8, (xx, yy) => (yy === 1 || yy === 3 ? "#3a3a44" : "#8a5a34")); break;
    case "cannon": g.line(-2, 1, 0, 3, 2, 0, 1, "#2a2a34"); g.blob(-2, 0, 1, 1, 1, 0.5, "#5a3a22"); break;
    case "anchor": g.box(0, 0, 0, 0, 7, 0, "#4a4a54"); g.box(-3, 1, 0, 3, 1, 0, "#4a4a54"); g.set(-3, 2, 0, "#4a4a54"); g.set(3, 2, 0, "#4a4a54"); g.box(-1, 7, 0, 1, 8, 0, "#4a4a54"); break;
    case "chest": g.box(-2, 0, -1, 2, 2, 1, "#8a5a2a"); g.box(-2, 2, -1, 2, 2, 1, "#ffc23a"); g.set(0, 3, 0, "#ffe04a"); g.set(1, 3, 1, "#ffe04a"); break;
    case "skull": for (let i = -3; i <= 3; i++) g.set(i, 1, 0, "#e8e0d0"); for (let i = -2; i <= 2; i += 1) { g.set(i, 2, 0, "#e8e0d0"); g.set(i, 0, 0, "#e8e0d0"); } g.blob(4, 1, 0, 1.4, 1.4, 0.8, "#e8e0d0"); break;
    case "ice": { const h = 4 + Math.floor(r() * 8); for (let j = 0; j < h; j++) for (let i = -2; i <= 2; i++) if (Math.abs(i) <= (1 - j / h) * 2.5) g.set(i, j, 0, j > h - 3 ? "#ffffff" : "#bfe8ff"); break; }
    case "vent": { const h = 5 + Math.floor(r() * 5); for (let j = 0; j < h; j++) g.blob(0, j, 0, 2 - j * 0.12, 0.6, 2 - j * 0.12, j > h - 2 ? "#ff6a2a" : "#2e2228"); break; }
    case "glowplant": { const h = 3 + Math.floor(r() * 5); g.box(0, 0, 0, 0, h, 0, "#2a3a4a"); g.blob(0, h + 1, 0, 1.4, 1.4, 1.4, c); break; }
    case "column": { const h = 8 + Math.floor(r() * 10); g.box(-1, 0, -1, 1, h, 1, "#c8c0a0"); g.box(-2, 0, -2, 2, 0, 2, "#a8a080"); if (r() < 0.6) g.box(-2, h, -2, 2, h + 1, 2, "#a8a080"); else g.del(0, h, 0); break; }
    case "statue": g.box(-2, 0, -2, 2, 1, 2, "#a8a080"); g.blob(0, 4, 0, 2, 3, 1.6, "#c8c0a0"); g.box(-1, 7, 0, 1, 8, 0, "#c8c0a0"); g.set(1, 5, 1, "#7cff8a"); break;
    case "tower": { const h = 10 + Math.floor(r() * 10); g.blob(0, h / 2, 0, 2, h / 2, 2, (xx, yy) => (yy % 4 === 0 ? "#ffd8e8" : "#f8e8f0")); for (let j = 0; j < 4; j++) g.blob(0, h + j, 0, 2 - j * 0.5, 0.6, 2 - j * 0.5, "#c8a8ff"); break; }
    case "root": { for (let k = 0; k < 3; k++) { const a = (k - 1) * 0.8; for (let j = 0; j < 9; j++) g.set(Math.round(Math.sin(a) * j * 0.6), Math.round(j - j * j * 0.04), k - 1, "#5a4030"); } g.box(-1, 8, -1, 1, 14, 1, "#5a4030"); break; }
    case "lily": g.blob(0, 0, 0, 2.5, 0.4, 2.5, "#5aa83a"); g.set(1, 1, 0, "#ff8ad8"); break;
    case "piling": g.box(0, 0, 0, 1, 16, 1, "#5a3a24"); g.box(0, 4, 0, 1, 4, 1, "#3a2a1a"); break;
    case "crystal": for (let k = 0; k < 3; k++) { const a = (k - 1) * 0.5, h = 3 + k * 2; for (let j = 0; j < h; j++) g.set(Math.round(Math.sin(a) * j * 0.5), j, k - 1, j > h - 2 ? "#ffffff" : c); } break;
  }
  v.m = new THREE.Matrix4().makeTranslation(x, y, z);
  g.build(0, 0, 0, v);
  v.m = null;
}
