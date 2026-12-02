// Honk Out — the voxel kit: a grid of coloured cubes turned into one mesh with only the faces you can see, shaded a
// little per face and per cube, so the pixel-cube look reads clearly. Every vehicle, person, building and prop is
// built on it (src/honk/models.ts).
import * as THREE from "three";
import { h3 } from "./core";

export class Grid {
  readonly d: Uint8Array;
  readonly pal: string[] = ["#000000"];
  private idx = new Map<string, number>();
  constructor(readonly sx: number, readonly sy: number, readonly sz: number) { this.d = new Uint8Array(sx * sy * sz); }
  col(c: string): number { let i = this.idx.get(c); if (i === undefined) { i = this.pal.length; this.pal.push(c); this.idx.set(c, i); } return i; }
  set(x: number, y: number, z: number, c: string | 0) {
    x = Math.round(x); y = Math.round(y); z = Math.round(z);
    if (x < 0 || y < 0 || z < 0 || x >= this.sx || y >= this.sy || z >= this.sz) return;
    this.d[(z * this.sy + y) * this.sx + x] = c === 0 ? 0 : this.col(c);
  }
  get(x: number, y: number, z: number) {
    if (x < 0 || y < 0 || z < 0 || x >= this.sx || y >= this.sy || z >= this.sz) return 0;
    return this.d[(z * this.sy + y) * this.sx + x];
  }
  has(x: number, y: number, z: number) { return this.get(Math.round(x), Math.round(y), Math.round(z)) > 0; }
  /** fill a solid ellipsoid */
  blob(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, c: string | 0 | ((x: number, y: number, z: number) => string)) {
    for (let z = Math.floor(cz - rz); z <= Math.ceil(cz + rz); z++) for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const k = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2;
      if (k <= 1) this.set(x, y, z, typeof c === "function" ? c(x, y, z) : c);
    }
  }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: string) {
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, z, c);
  }
  line(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: string, r = 0) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0))));
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, z = z0 + (z1 - z0) * t;
      if (r <= 0) this.set(x, y, z, c); else this.blob(x, y, z, r, r, r, c);
    }
  }
}

const FACES: { n: [number, number, number]; v: [number, number, number][] ; k: number }[] = [
  { n: [1, 0, 0], v: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], k: 0.9 },
  { n: [-1, 0, 0], v: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]], k: 0.9 },
  { n: [0, 1, 0], v: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], k: 1.06 },
  { n: [0, -1, 0], v: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], k: 0.7 },
  { n: [0, 0, 1], v: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], k: 1 },
  { n: [0, 0, -1], v: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], k: 0.94 },
];
/** the visible faces of a grid as one mesh; scale = world units per cube; centre = the grid point at the origin */
export function geometryOf(g: Grid, scale: number, centre?: [number, number, number], jitter = 0.05): THREE.BufferGeometry {
  const c = centre ?? [g.sx / 2, g.sy / 2, g.sz / 2];
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
  // colours are given as sRGB; the renderer works in linear light
  const palRgb = g.pal.map((p) => { const c = new THREE.Color(p); return [c.r, c.g, c.b]; });
  for (let z = 0; z < g.sz; z++) for (let y = 0; y < g.sy; y++) for (let x = 0; x < g.sx; x++) {
    const v = g.get(x, y, z);
    if (!v) continue;
    const base = palRgb[v];
    const n = 1 + (h3(x, y, z) - 0.5) * jitter * 2;
    for (const f of FACES) {
      if (g.get(x + f.n[0], y + f.n[1], z + f.n[2])) continue;
      const i0 = pos.length / 3;
      for (const [vx, vy, vz] of f.v) {
        pos.push((x + vx - c[0]) * scale, (y + vy - c[1]) * scale, (z + vz - c[2]) * scale);
        nor.push(f.n[0], f.n[1], f.n[2]);
        col.push(Math.min(1, base[0] * f.k * n), Math.min(1, base[1] * f.k * n), Math.min(1, base[2] * f.k * n));
      }
      idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  return geo;
}
