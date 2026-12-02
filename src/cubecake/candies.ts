// Cubecake Merge — the twelve candies and everything else on the tray, sculpted voxel by voxel. Each model is a small
// 3D grid (14 voxels across) filled from shape functions — discs, beans, spheres, cones, tori, stacked layers — and
// coloured voxel by voxel (swirls, stripes, sprinkles, waffle checks, glaze drips, a highlight on top), then meshed
// with every hidden face culled and the faces shaded by the voxel kit. The tiers: Peppermint, Jelly Bean, Gummy Bear,
// Lollipop, Cupcake, Donut, Ice Cream, Candy Apple, Macaron Tower, Cake Slice, Rainbow Cake and the Crown Cake.
// Then the gift boxes (one to three ribbons), the ice shell, the sour blob, the gold star and the coin.
import * as THREE from "three";
import { Vox } from "./vox";

export const VS = 0.062; // voxel size (a cell is 1 unit)
const N = 14;

class Grid {
  c: (string | null)[];
  constructor(readonly n = N) { this.c = new Array(n * n * n).fill(null); }
  set(x: number, y: number, z: number, col: string | null) {
    x = Math.round(x); y = Math.round(y); z = Math.round(z);
    if (x < 0 || y < 0 || z < 0 || x >= this.n || y >= this.n || z >= this.n) return;
    this.c[(y * this.n + z) * this.n + x] = col;
  }
  get(x: number, y: number, z: number) { return x < 0 || y < 0 || z < 0 || x >= this.n || y >= this.n || z >= this.n ? null : this.c[(y * this.n + z) * this.n + x]; }
  /** fill every voxel whose centre (in voxel units, origin at the grid's bottom centre) passes `inside` */
  fill(inside: (x: number, y: number, z: number) => boolean, color: (x: number, y: number, z: number) => string | null) {
    const h = this.n / 2;
    for (let y = 0; y < this.n; y++) for (let z = 0; z < this.n; z++) for (let x = 0; x < this.n; x++) {
      const px = x + 0.5 - h, py = y + 0.5, pz = z + 0.5 - h;
      if (inside(px, py, pz)) { const c = color(px, py, pz); if (c) this.set(x, y, z, c); }
    }
  }
  geometry(scale = 1, lift = 0) {
    const v = new Vox(), s = VS * scale, h = this.n / 2;
    for (let y = 0; y < this.n; y++) for (let z = 0; z < this.n; z++) for (let x = 0; x < this.n; x++) {
      const col = this.get(x, y, z); if (!col) continue;
      let skip = "";
      if (this.get(x + 1, y, z)) skip += " px";
      if (this.get(x - 1, y, z)) skip += " nx";
      if (this.get(x, y + 1, z)) skip += " py";
      if (this.get(x, y - 1, z)) skip += " ny";
      if (this.get(x, y, z + 1)) skip += " pz";
      if (this.get(x, y, z - 1)) skip += " nz";
      if (skip.length >= 18) continue;
      v.box((x - h) * s, y * s + lift, (z - h) * s, (x - h + 1) * s, (y + 1) * s + lift, (z - h + 1) * s, col, { skip, ao: 0.1 });
    }
    return v.geometry();
  }
}

const hash = (x: number, y: number, z: number) => { const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return h - Math.floor(h); };
const sh = (hex: string, k: number) => { const c = new THREE.Color(hex); if (k >= 0) c.lerp(new THREE.Color("#ffffff"), k); else c.lerp(new THREE.Color("#000000"), -k); return "#" + c.getHexString(); };
/** a colour with a little voxel-to-voxel variation and a light top */
const tone = (hex: string, x: number, y: number, z: number, top = 0) => sh(hex, (hash(x, y, z) - 0.5) * 0.08 + top);

type Paint = (g: Grid) => void;
const R = 6.4;
export const TIERS: { name: string; color: string; paint: Paint }[] = [
  { name: "", color: "#000", paint: () => undefined },
  { // 1 peppermint drop: a disc with a red swirl
    name: "Peppermint", color: "#ff3b5c",
    paint: (g) => g.fill((x, y, z) => { const r = Math.hypot(x, z); return y < 5 && r < R - 0.2 - Math.max(0, (y - 3.5)) * 1.2 && r < R - Math.max(0, 1.5 - y) * 1.1; }, (x, y, z) => {
      const a = Math.atan2(z, x), r = Math.hypot(x, z), s = Math.sin(a * 3 + r * 0.55);
      return s > 0.15 ? tone("#ff2a4a", x, y, z, y > 3.5 ? 0.12 : 0) : tone("#fff6f8", x, y, z);
    }),
  },
  { // 2 jelly bean: a glossy curved bean
    name: "Jelly Bean", color: "#ff5fa0",
    paint: (g) => g.fill((x, y, z) => { const bx = x / 5.6, cy = (y - 3.6) / 3.1, bz = (z + Math.cos(x * 0.35) * 1.2 - 0.6) / 3.1; return bx * bx + cy * cy + bz * bz < 1; }, (x, y, z) => tone(y > 5.5 && x < 0 && x > -3 ? "#ffd0e4" : "#ff4f96", x, y, z, y > 4.5 ? 0.1 : 0)),
  },
  { // 3 gummy bear: body, head, ears, paws (green, see-through look from the light top)
    name: "Gummy Bear", color: "#3fd27a",
    paint: (g) => {
      const c = (x: number, y: number, z: number) => tone(y > 9 && Math.abs(x) < 1.5 && z > 1.5 ? "#c8ffe0" : "#2fc86a", x, y, z, y > 7 ? 0.12 : 0);
      g.fill((x, y, z) => { const a = x / 3.6, b = (y - 4.4) / 3.6, d = z / 3; return a * a + b * b + d * d < 1; }, c);
      g.fill((x, y, z) => { const a = x / 3, b = (y - 9.4) / 2.6, d = z / 2.6; return a * a + b * b + d * d < 1; }, c);
      g.fill((x, y, z) => Math.hypot(x - 2.2, y - 11.6, z) < 1.2 || Math.hypot(x + 2.2, y - 11.6, z) < 1.2, c);
      g.fill((x, y, z) => Math.hypot(x - 3.4, y - 5.6, z + 0.6) < 1.3 || Math.hypot(x + 3.4, y - 5.6, z + 0.6) < 1.3 || Math.hypot(x - 1.8, y - 1.2, z) < 1.4 || Math.hypot(x + 1.8, y - 1.2, z) < 1.4, c);
      // eyes and nose on the front (-z faces the camera side we model as front: z < 0)
      g.set(6, 10, 9, "#123a22"); g.set(8, 10, 9, "#123a22"); g.set(7, 9, 9, "#ff7aa0");
    },
  },
  { // 4 lollipop: a rainbow swirl disc on a stick
    name: "Lollipop", color: "#ffd21f",
    paint: (g) => {
      g.fill((x, y, z) => Math.hypot(x, z) < 0.8 && y < 7, (x, y, z) => tone("#fff8f0", x, y, z));
      g.fill((x, y, z) => { const r = Math.hypot(x, y - 9.2); return r < 4.6 && Math.abs(z) < 1.3; }, (x, y, z) => {
        const a = Math.atan2(y - 9.2, x), r = Math.hypot(x, y - 9.2), k = Math.floor(((a + Math.PI) / (Math.PI * 2)) * 6 + r * 0.45) % 6;
        return tone(["#ff3b5c", "#ff8a1f", "#ffd21f", "#2fd27a", "#2f9bff", "#a04bff"][(k + 6) % 6], x, y, z, 0.05);
      });
    },
  },
  { // 5 cupcake: a striped wrapper, a frosting swirl and a cherry
    name: "Cupcake", color: "#ff8fc0",
    paint: (g) => {
      g.fill((x, y, z) => y < 5 && Math.hypot(x, z) < 3.6 + y * 0.32, (x, y, z) => { const a = Math.atan2(z, x); return tone(Math.floor((a + Math.PI) / (Math.PI / 6)) % 2 ? "#ff6fa8" : "#ffc0dc", x, y, z); });
      g.fill((x, y, z) => { if (y < 5 || y > 10.5) return false; const r = Math.hypot(x, z), lim = 5.2 - (y - 5) * 0.75 + Math.sin(Math.atan2(z, x) * 4 + y) * 0.35; return r < lim; }, (x, y, z) => tone(y % 2 < 1 ? "#fff0f6" : "#ffd6e8", x, y, z, 0.06));
      g.fill((x, y, z) => Math.hypot(x, y - 11.4, z) < 1.5, (x, y, z) => tone("#e8203c", x, y, z, y > 12 ? 0.25 : 0));
      g.set(7, 13, 7, "#3a8a3a");
      for (let k = 0; k < 9; k++) { const a = k * 2.4, r = 2 + (k % 3); g.set(7 + Math.cos(a) * r, 6 + (k % 4), 7 + Math.sin(a) * r, ["#ffd21f", "#2f9bff", "#2fd27a"][k % 3]); }
    },
  },
  { // 6 donut: a glazed ring with sprinkles
    name: "Donut", color: "#ff7ac8",
    paint: (g) => g.fill((x, y, z) => { const r = Math.hypot(x, z), q = Math.hypot(r - 4, y - 2.8); return q < 2.6; }, (x, y, z) => {
      if (y < 3) return tone("#d8904a", x, y, z);
      const sp = hash(Math.round(x), Math.round(y), Math.round(z));
      return sp > 0.9 ? ["#ffffff", "#ffd21f", "#2f9bff", "#2fd27a"][Math.floor(sp * 37) % 4] : tone("#ff7ac8", x, y, z, 0.08);
    }),
  },
  { // 7 ice cream: a waffle cone with two scoops and a chocolate drip
    name: "Ice Cream", color: "#7ae0c0",
    paint: (g) => {
      g.fill((x, y, z) => y < 6 && Math.hypot(x, z) < 0.6 + y * 0.48, (x, y, z) => tone((Math.round(x + y) + Math.round(z + y)) % 3 ? "#e8a858" : "#c8803a", x, y, z));
      g.fill((x, y, z) => Math.hypot(x, y - 7, z) < 3.4, (x, y, z) => tone(y > 7.6 && hash(Math.round(x), 0, Math.round(z)) > 0.55 ? "#6a3a1e" : "#7ae0c0", x, y, z, 0.05));
      g.fill((x, y, z) => Math.hypot(x, y - 10.2, z) < 2.8, (x, y, z) => tone("#ff8fb0", x, y, z, y > 11 ? 0.12 : 0));
      g.set(7, 13, 7, "#e8203c");
    },
  },
  { // 8 candy apple: a red glossy apple on a stick with a caramel foot and a leaf
    name: "Candy Apple", color: "#e8203c",
    paint: (g) => {
      g.fill((x, y, z) => Math.hypot(x, (y - 5.4) * 1.08, z) < 4.6, (x, y, z) => tone(y < 2.4 ? "#d8903a" : x < -1 && y > 7 && z > 1 ? "#ffb0b8" : "#e8203c", x, y, z, y > 7 ? 0.08 : 0));
      g.fill((x, y, z) => Math.hypot(x, z) < 0.7 && y > 9 && y < 13.5, (x, y, z) => tone("#f4e0c0", x, y, z));
      g.set(8, 10, 7, "#3fae5a"); g.set(9, 10, 7, "#3fae5a"); g.set(9, 11, 7, "#5fd06a");
    },
  },
  { // 9 macaron tower: three pastel macarons, smaller as they go up
    name: "Macaron Tower", color: "#c8a0ff",
    paint: (g) => {
      const layers: [number, number, string][] = [[1, 5.4, "#ffb3d1"], [5, 4.6, "#a8f0d0"], [9, 3.8, "#c8a0ff"]];
      for (const [y0, r, col] of layers) {
        g.fill((x, y, z) => y >= y0 && y < y0 + 3.6 && Math.hypot(x, z) < r - (Math.abs(y - (y0 + 1.8)) > 1.2 ? 0.6 : 0), (x, y, z) => tone(Math.abs(y - (y0 + 1.8)) < 0.6 ? "#fff8f0" : col, x, y, z, 0.05));
      }
    },
  },
  { // 10 cake slice: a layered wedge with a strawberry
    name: "Cake Slice", color: "#8a4a2a",
    paint: (g) => {
      g.fill((x, y, z) => { if (y > 8.6) return false; const a = Math.atan2(z, x); return Math.hypot(x, z) < 6.4 && a > 0.9 && a < 2.2; }, (x, y, z) => {
        const band = Math.floor(y / 1.45);
        return tone(y > 7.4 ? "#fff4f0" : band % 2 ? "#ffe0c8" : "#6a3a1e", x, y, z, y > 7.4 ? 0.08 : 0);
      });
      g.fill((x, y, z) => Math.hypot(x + 0.4, y - 9.6, z - 3.6) < 1.5, (x, y, z) => tone("#e8203c", x, y, z, 0.1));
    },
  },
  { // 11 rainbow cake: a round cake whose sides show every colour, white icing and candles
    name: "Rainbow Cake", color: "#2f9bff",
    paint: (g) => {
      g.fill((x, y, z) => y < 9 && Math.hypot(x, z) < 6, (x, y, z) => {
        const r = Math.hypot(x, z);
        if (y > 7.5 || r < 5.2) return tone("#fffaf4", x, y, z, 0.05);
        return tone(["#ff3b5c", "#ff8a1f", "#ffd21f", "#2fd27a", "#2f9bff", "#a04bff"][Math.min(5, Math.floor(y / 1.3))], x, y, z);
      });
      for (const [cx, cz] of [[-2, -2], [2, -1], [0, 2]]) { for (let y = 9; y < 12; y++) g.set(7 + cx, y, 7 + cz, "#ffd0e8"); g.set(7 + cx, 12, 7 + cz, "#ffd21f"); }
    },
  },
  { // 12 crown cake: two tiers, gold trim and a jewelled crown
    name: "Crown Cake", color: "#ffd21f",
    paint: (g) => {
      g.fill((x, y, z) => (y < 5 && Math.hypot(x, z) < 6.2) || (y >= 5 && y < 9 && Math.hypot(x, z) < 4.4), (x, y, z) => tone(Math.abs(y - 4.5) < 0.6 || Math.abs(y - 8.5) < 0.6 ? "#ffd21f" : y < 5 ? "#ffb3d1" : "#fff4f8", x, y, z, 0.05));
      g.fill((x, y, z) => y >= 9 && y < 12.5 && Math.hypot(x, z) < 3 && Math.hypot(x, z) > 1.8 && (y < 10.5 || Math.cos(Math.atan2(z, x) * 5) > 0.3), (x, y, z) => tone("#ffd21f", x, y, z, 0.1));
      for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; g.set(7 + Math.cos(a) * 2.6, 10, 7 + Math.sin(a) * 2.6, ["#ff3b5c", "#2f9bff", "#2fd27a"][k % 3]); }
    },
  },
];

const cache = new Map<string, THREE.BufferGeometry>();
/** the candy of tier t as a geometry (sized for one cell, standing on y = 0) */
export function candyGeo(t: number) {
  const key = `t${t}`;
  const hit = cache.get(key); if (hit) return hit;
  const g = new Grid();
  TIERS[t].paint(g);
  // size every candy to the cell: about 80% of it across (bigger tiers a little bigger), never taller than 1.15
  let x0 = N, x1 = -1, y1 = -1;
  for (let y = 0; y < N; y++) for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) if (g.get(x, y, z)) { x0 = Math.min(x0, x, z); x1 = Math.max(x1, x, z); y1 = Math.max(y1, y); }
  const across = Math.max(1, x1 - x0 + 1) * VS, tall = Math.max(1, y1 + 1) * VS;
  const geo = g.geometry(Math.min((0.74 + t * 0.012) / across, 1.15 / tall));
  cache.set(key, geo);
  return geo;
}

/** a gift box with 1–3 ribbons */
export function boxGeo(hp: number) {
  const key = `b${hp}`; const hit = cache.get(key); if (hit) return hit;
  const v = new Vox(), s = 0.82, h = 0.7, cols = ["#ff5d8f", "#2f9bff", "#a04bff"], body = cols[(hp - 1) % 3];
  v.box(-s / 2, 0, -s / 2, s / 2, h, s / 2, body, { ao: 0.15 });
  v.box(-s / 2 - 0.03, h - 0.14, -s / 2 - 0.03, s / 2 + 0.03, h + 0.02, s / 2 + 0.03, sh(body, 0.2), { ao: 0.05 });
  const rb = "#ffd21f";
  if (hp >= 1) { v.box(-0.07, 0, -s / 2 - 0.01, 0.07, h + 0.03, s / 2 + 0.01, rb); }
  if (hp >= 2) { v.box(-s / 2 - 0.01, 0, -0.07, s / 2 + 0.01, h + 0.03, 0.07, rb); }
  if (hp >= 3) { v.box(-s / 2 - 0.02, h * 0.35, -s / 2 - 0.02, s / 2 + 0.02, h * 0.5, s / 2 + 0.02, "#ffffff"); }
  // the bow
  v.box(-0.22, h + 0.02, -0.08, -0.04, h + 0.16, 0.08, rb); v.box(0.04, h + 0.02, -0.08, 0.22, h + 0.16, 0.08, rb); v.box(-0.05, h + 0.02, -0.05, 0.05, h + 0.12, 0.05, sh(rb, -0.2));
  const geo = v.geometry(); cache.set(key, geo); return geo;
}
/** the shell of ice round a frozen candy (drawn see-through) */
export function iceGeo(hp: number) {
  const key = `i${hp}`; const hit = cache.get(key); if (hit) return hit;
  const v = new Vox(), s = hp > 1 ? 0.9 : 0.84, h = hp > 1 ? 0.92 : 0.8;
  v.box(-s / 2, 0, -s / 2, s / 2, h, s / 2, hp > 1 ? "#9ad0ff" : "#c8ecff", { ao: 0.05, top: "#ffffff" });
  const geo = v.geometry(); cache.set(key, geo); return geo;
}
/** a sour blob with an angry face */
export function sourGeo(hp: number) {
  const key = `s${hp}`; const hit = cache.get(key); if (hit) return hit;
  const g = new Grid(), k = hp > 1 ? 1 : 0.8;
  g.fill((x, y, z) => { const a = x / (5.6 * k), b = (y - 3 * k) / (3.4 * k), c = z / (5.2 * k); return a * a + b * b + c * c < 1 + Math.sin(x * 1.3 + z) * 0.08; }, (x, y, z) => tone(y > 4 * k ? "#b8f04a" : "#8ad02a", x, y, z));
  const fz = Math.round(7 + 4.4 * k); g.set(5, Math.round(4 * k + 1), fz, "#1a2a0a"); g.set(9, Math.round(4 * k + 1), fz, "#1a2a0a"); g.set(7, Math.round(3 * k), fz, "#3a1a0a");
  const geo = g.geometry(1); cache.set(key, geo); return geo;
}
export function starGeo() {
  const key = "star"; const hit = cache.get(key); if (hit) return hit;
  const g = new Grid();
  g.fill((x, y, z) => { if (Math.abs(z) > 1.2) return false; const a = Math.atan2(y - 7, x), r = Math.hypot(x, y - 7), k = Math.cos(a * 5 - Math.PI / 2); return r < 3.2 + k * 2.6; }, (x, y, z) => tone("#ffd21f", x, y, z, y > 8 ? 0.15 : 0));
  const geo = g.geometry(1, -0.1); cache.set(key, geo); return geo;
}
export function coinGeo() {
  const key = "coin"; const hit = cache.get(key); if (hit) return hit;
  const v = new Vox();
  v.box(-0.16, -0.16, -0.04, 0.16, 0.16, 0.04, "#ffc83a"); v.box(-0.1, -0.1, -0.05, 0.1, 0.1, 0.05, "#fff0a0");
  const geo = v.geometry(); cache.set(key, geo); return geo;
}

/** a tier's picture for the HTML (rendered once by the game's renderer and cached as a data URL) */
export const iconCache = new Map<number, string>();
