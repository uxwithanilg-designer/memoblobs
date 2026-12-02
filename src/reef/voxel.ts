// Chomp Reef — the voxel kit. Every fish, creature and prop is a small grid of coloured cubes built in code, then
// turned into one mesh with only the faces you can see (cubes hidden inside are skipped), shaded a little per face
// and per cube so the pixel-cube look reads clearly. Fish are made from a recipe — body shape, length, fins, tail,
// eyes, mouth, colours and pattern — so every species and every hero has its own silhouette. Models are built facing
// +x (head), with y up and z across the body, centred on the body.
import * as THREE from "three";
import { Rng, clamp, h3, mix, shade } from "./core";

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

// ---------------------------------------------------------------- fish
export type Shape = "dart" | "round" | "disc" | "long" | "puffer" | "shark" | "flat" | "tiny";
export type Pattern = "none" | "stripes" | "clown" | "band" | "spots" | "fade" | "patches" | "glow";
export interface Look {
  shape: Shape; len: number;
  body: string; belly: string; fin: string; accent: string;
  pattern: Pattern;
  tail: "fork" | "round" | "lunate" | "fan" | "none";
  dorsal: "none" | "small" | "tall" | "sail" | "spiky";
  teeth?: boolean; bill?: boolean; lure?: string; whiskers?: boolean; spikes?: boolean; beak?: boolean; eye?: number;
}

/** body height and width (in cubes) at t (0 = tail end, 1 = nose) */
function profile(L: Look, t: number): [number, number] {
  const n = L.len;
  const sinp = (a: number, b: number) => Math.max(0, Math.sin(Math.PI * clamp((t - a) / (b - a), 0, 1)));
  switch (L.shape) {
    case "dart": return [n * 0.36 * Math.pow(sinp(0.04, 1.04), 0.75), n * 0.2 * Math.pow(sinp(0.04, 1.04), 0.8)];
    case "round": return [n * 0.5 * Math.pow(sinp(0.08, 1.02), 0.6), n * 0.26 * Math.pow(sinp(0.08, 1.02), 0.7)];
    case "disc": return [n * 0.7 * Math.pow(sinp(0.12, 1.0), 0.55), n * 0.13 * Math.pow(sinp(0.1, 1.0), 0.8)];
    case "long": return [n * 0.12 * Math.pow(sinp(-0.15, 1.04), 0.4), n * 0.09 * Math.pow(sinp(-0.15, 1.04), 0.4)];
    case "puffer": return [n * 0.62 * Math.pow(sinp(0.1, 1.04), 0.5), n * 0.6 * Math.pow(sinp(0.1, 1.04), 0.5)];
    case "shark": return [n * 0.26 * Math.pow(sinp(0.0, 1.08), 0.9), n * 0.2 * Math.pow(sinp(0.0, 1.08), 0.9)];
    case "flat": return [n * 0.14 * Math.pow(sinp(0.05, 1.0), 0.6), n * 0.5 * Math.pow(sinp(0.05, 1.0), 0.6)];
    case "tiny": return [n * 0.34 * Math.pow(sinp(0.0, 1.06), 0.7), n * 0.22 * Math.pow(sinp(0.0, 1.06), 0.7)];
  }
}

export function fishGrid(L: Look, seed = 1): Grid {
  const r = new Rng(seed);
  const n = L.len;
  let maxH = 0, maxW = 0;
  for (let i = 0; i <= n; i++) { const [h, w] = profile(L, i / n); maxH = Math.max(maxH, h); maxW = Math.max(maxW, w); }
  const tailLen = L.tail === "none" ? 0 : Math.max(2, Math.round(n * (L.shape === "long" ? 0.08 : 0.2)));
  const billLen = L.bill ? Math.round(n * 0.4) : 0;
  const finH = L.dorsal === "sail" ? n * 0.45 : L.dorsal === "tall" ? n * 0.28 : n * 0.16;
  const sx = tailLen + n + billLen + 2, sy = Math.ceil(maxH + finH * 2 + 6), sz = Math.ceil(maxW + (L.shape === "flat" ? 2 : 6));
  const g = new Grid(sx, sy, sz);
  const cy = sy / 2, cz = (sz - 1) / 2, x0 = tailLen;
  const spots = new Set<number>();
  for (let i = 0; i < n * 2; i++) spots.add(r.int(0, n) * 1000 + r.int(-20, 20));
  const colorAt = (x: number, y: number, z: number, t: number, hh: number): string => {
    const yy = (y - cy) / Math.max(1, hh / 2);
    let c = yy < -0.35 ? L.belly : L.body;
    switch (L.pattern) {
      case "stripes": if (Math.floor(t * 9) % 2 === 0 && t < 0.86) c = L.accent; break;
      case "clown": { const b = [0.32, 0.62, 0.84].some((p) => Math.abs(t - p) < 0.05); const e = [0.32, 0.62, 0.84].some((p) => Math.abs(Math.abs(t - p) - 0.065) < 0.018); if (b) c = "#ffffff"; else if (e) c = "#1a1420"; break; }
      case "band": if (Math.abs(yy) < 0.22 && t < 0.9) c = L.accent; break;
      case "spots": if (spots.has(Math.round(t * n) * 1000 + Math.round(y - cy)) || h3(x, y, z) > 0.86) c = L.accent; break;
      case "fade": c = mix(L.accent, yy < -0.35 ? L.belly : L.body, clamp(t * 1.4, 0, 1)); break;
      case "patches": if (h3(Math.floor(x / 3), Math.floor(y / 3), 7) > 0.6) c = L.accent; break;
      case "glow": if (h3(x, y, z) > 0.9) c = L.accent; break;
    }
    return c;
  };
  // the body
  for (let i = 0; i < n; i++) {
    const t = i / n, [h0, w0] = profile(L, t);
    const hh = Math.max(1.6, h0), ww = Math.max(1, w0);
    const ry = Math.max(0.5, hh / 2), rz = Math.max(0.5, ww / 2);
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let z = Math.floor(cz - rz); z <= Math.ceil(cz + rz); z++) {
      if (((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2 <= 1.05) g.set(x0 + i, y, z, colorAt(x0 + i, y, z, t, hh));
    }
  }
  const [hMid] = profile(L, 0.5);
  // the tail fin (thin, vertical)
  if (L.tail !== "none") {
    for (let i = 0; i < tailLen; i++) {
      const k = 1 - i / tailLen; // 1 at the very end
      let span = 0;
      if (L.tail === "fork") span = hMid * (0.25 + 0.75 * k);
      else if (L.tail === "lunate") span = hMid * (0.2 + 1.0 * k * k);
      else if (L.tail === "round") span = hMid * 0.55 * Math.sqrt(Math.max(0, 1 - (k - 0.5) ** 2 * 3.2)) + 1;
      else span = hMid * (0.4 + 0.5 * k);
      for (let y = Math.round(cy - span / 2); y <= Math.round(cy + span / 2); y++) {
        if (L.tail === "fork" && k > 0.55 && Math.abs(y - cy) < span * 0.22) continue;
        g.set(tailLen - 1 - i, y, Math.round(cz), L.fin);
        if (L.shape === "shark" || L.shape === "puffer") g.set(tailLen - 1 - i, y, Math.round(cz) + (i % 2), L.fin);
      }
    }
  }
  // the dorsal fin (and a smaller one below)
  if (L.dorsal !== "none") {
    const a = L.dorsal === "sail" ? 0.2 : 0.35, b = L.dorsal === "sail" ? 0.85 : 0.68;
    for (let i = Math.floor(n * a); i < Math.ceil(n * b); i++) {
      const t = i / n, [hh] = profile(L, t), k = Math.sin(Math.PI * (t - a) / (b - a));
      const h = L.dorsal === "spiky" ? (i % 2 ? finH * k : finH * k * 0.4) : L.dorsal === "small" ? finH * k * 0.6 : finH * k;
      for (let y = 0; y < h; y++) g.set(x0 + i, cy + hh / 2 + y, Math.round(cz), L.fin);
      if (L.shape !== "shark" && L.shape !== "long" && t > 0.3 && t < 0.6) for (let y = 0; y < h * 0.45; y++) g.set(x0 + i, cy - hh / 2 - y, Math.round(cz), L.fin);
    }
  }
  // pectoral fins (stick out sideways, so the fish reads in 3D)
  const pt = 0.68, [ph, pw] = profile(L, pt), px = x0 + Math.round(n * pt);
  if (L.shape !== "long") for (const s of [-1, 1]) for (let i = 0; i < Math.max(2, n * 0.12); i++) for (let k = 0; k < 2; k++) g.set(px - i, cy - ph * 0.15 - k, cz + s * (pw / 2 + 1 + i * 0.4), L.fin);
  // spikes (puffers, ice fish)
  if (L.spikes) for (let i = Math.floor(n * 0.15); i < n * 0.92; i += 2) { const [hh, ww] = profile(L, i / n); g.set(x0 + i, cy + hh / 2 + 1, cz, L.accent); g.set(x0 + i, cy - hh / 2 - 1, cz, L.accent); g.set(x0 + i, cy, cz + ww / 2 + 1, L.accent); g.set(x0 + i, cy, cz - ww / 2 - 1, L.accent); }
  // eyes: a white, a dark pupil looking forward
  const et = L.shape === "long" ? 0.94 : L.shape === "shark" ? 0.86 : 0.82;
  const [eh, ew] = profile(L, et);
  const ex = x0 + Math.round(n * et), ey = cy + Math.max(1, eh * 0.18);
  const er = L.eye ?? (n >= 16 ? 1 : 0);
  for (const s of [-1, 1]) {
    const ez = cz + s * Math.max(1, ew / 2 + 0.2);
    if (er > 0) { g.set(ex, ey, ez, "#ffffff"); g.set(ex - 1, ey, ez, "#ffffff"); g.set(ex, ey + 1, ez, "#ffffff"); g.set(ex - 1, ey + 1, ez, "#ffffff"); g.set(ex, ey, ez + s, "#101018"); g.set(ex, ey + 1, ez + s, "#101018"); }
    else { g.set(ex, ey, ez, "#ffffff"); g.set(ex, ey, ez + s, "#101018"); }
  }
  // the mouth (teeth for predators), a bill, a beak, whiskers, a lure
  const mx = x0 + n - 1, my = cy - Math.max(1, hMid * 0.08);
  g.set(mx, my, cz, "#2a0a14");
  if (L.teeth) for (let z = Math.round(cz - 1); z <= Math.round(cz + 1); z++) { g.set(mx, my + 1, z, "#ffffff"); g.set(mx, my - 1, z, "#ffffff"); }
  if (L.bill) for (let i = 0; i < billLen; i++) g.set(x0 + n + i, cy + 1 - Math.floor(i / 6) * 0, cz, i > billLen - 3 ? shade(L.fin, 0.3) : L.fin);
  if (L.beak) for (let i = 0; i < Math.round(n * 0.12); i++) { g.set(x0 + n + i, my, cz, L.belly); g.set(x0 + n + i, my, cz + 1, L.belly); }
  if (L.whiskers) for (const s of [-1, 1]) for (let i = 0; i < 4; i++) g.set(mx - i, my - 1 - i * 0.5, cz + s * 2, L.accent);
  if (L.lure) { const top = cy + hMid / 2; for (let i = 0; i < 5; i++) g.set(mx - 2 + i * 0.6, top + 1 + i, cz, "#5a4a3a"); g.blob(mx + 1, top + 6, cz, 1.2, 1.2, 1.2, L.lure); }
  return g;
}

// ---------------------------------------------------------------- creatures that aren't plain fish
export function squidGrid(body: string, accent: string): Grid {
  const g = new Grid(24, 12, 9);
  g.blob(15, 6, 4, 8, 3.6, 3.6, (x, y, z) => (h3(x, y, z) > 0.88 ? accent : body));
  for (let y = 4; y <= 8; y++) g.set(23, y, 4, shade(body, -0.1));
  for (let i = 0; i < 6; i++) { const yy = 3 + i * 1.2; for (let x = 0; x < 9; x++) g.set(x, yy + Math.sin(x * 0.7 + i) * 0.8, 4 + (i % 3) - 1, shade(body, -0.12)); }
  for (const s of [-1, 1]) { g.set(10, 8, 4 + s * 3, "#ffffff"); g.set(10, 8, 4 + s * 4, "#101018"); }
  g.box(20, 10, 4, 23, 10, 4, accent);
  return g;
}
export function turtleGrid(shell: string, skin: string): Grid {
  const g = new Grid(22, 12, 16);
  g.blob(10, 6, 8, 8, 4.5, 6.5, (x, y, z) => (y < 5 ? shade(skin, 0.2) : ((x + z) % 4 < 2 ? shell : shade(shell, -0.2))));
  g.blob(19, 6, 8, 2.8, 2.4, 2.4, skin);
  for (const s of [-1, 1]) { g.line(13, 5, 8 + s * 5, 16, 4, 8 + s * 9, skin, 0.8); g.line(5, 5, 8 + s * 5, 3, 4, 8 + s * 7, skin, 0.7); g.set(20, 7, 8 + s * 2, "#101018"); }
  g.box(0, 5, 8, 2, 6, 8, skin);
  return g;
}
export function mantaGrid(top: string, belly: string): Grid {
  const g = new Grid(20, 6, 30);
  for (let x = 0; x < 16; x++) {
    const w = Math.round(14 * Math.sin(Math.PI * clamp((x - 1) / 14, 0, 1)) ** 0.7);
    for (let z = 15 - w; z <= 15 + w; z++) { g.set(x + 3, 3, z, top); g.set(x + 3, 2, z, belly); if (Math.abs(z - 15) < w * 0.35) g.set(x + 3, 4, z, top); }
  }
  for (let x = 0; x < 4; x++) g.set(x, 3, 15, shade(top, -0.2));
  for (const s of [-1, 1]) { g.box(18, 2, 15 + s * 3, 19, 3, 15 + s * 3, belly); g.set(17, 4, 15 + s * 2, "#101018"); }
  return g;
}
export function jellyGrid(col: string): Grid {
  const g = new Grid(13, 16, 13);
  g.blob(6, 11, 6, 5.5, 4, 5.5, (x, y, z) => (y < 10 ? shade(col, -0.15) : h3(x, y, z) > 0.85 ? "#ffffff" : col));
  for (let y = 7; y < 12; y++) for (let z = 1; z < 12; z++) for (let x = 1; x < 12; x++) if (((x - 6) ** 2 + (z - 6) ** 2) < 16 && y < 10) g.set(x, y, z, 0);
  for (let i = 0; i < 8; i++) { const a = i * 0.785, x = 6 + Math.cos(a) * 3.5, z = 6 + Math.sin(a) * 3.5; for (let y = 0; y < 8; y++) g.set(x + Math.sin(y * 0.8 + i) * 0.6, y, z, mix(col, "#ffffff", 0.3)); }
  return g;
}

// ---------------------------------------------------------------- props
export type PropKind = "branch" | "brain" | "fan" | "tube" | "kelp" | "grass" | "rock" | "anemone" | "shell" | "star" | "urchin" | "clam" | "chest" | "column" | "ruin" | "barrel" | "anchor" | "crystal" | "ice" | "root" | "vent" | "lamp" | "wreck" | "statue" | "lantern" | "candy";
export function propGrid(kind: PropKind, cols: string[], seed: number): Grid {
  const r = new Rng(seed);
  const c0 = cols[0], c1 = cols[1] ?? shade(c0, -0.25), c2 = cols[2] ?? shade(c0, 0.3);
  switch (kind) {
    case "branch": {
      const g = new Grid(20, 24, 20);
      const grow = (x: number, y: number, z: number, a: number, b: number, len: number, d: number) => {
        let px = x, py = y, pz = z;
        for (let i = 0; i < len; i++) { px += Math.cos(a) * Math.sin(b) * 0.9; pz += Math.sin(a) * Math.sin(b) * 0.9; py += Math.cos(b); g.blob(px, py, pz, 0.9, 0.9, 0.9, i > len - 2 ? c2 : d % 2 ? c1 : c0); }
        if (d < 3) for (let k = 0; k < 2 + (d === 0 ? 1 : 0); k++) grow(px, py, pz, a + (k - 0.5) * 2.2 + r.range(-0.6, 0.6), clamp(b + r.range(0.25, 0.7), 0.35, 1.15), Math.max(3, len - 2), d + 1);
      };
      grow(10, 0, 10, r.range(0, 6), 0.1, 5, 0);
      return g;
    }
    case "brain": { const g = new Grid(14, 9, 14); g.blob(7, 1, 7, 6.5, 7, 6.5, (x, y, z) => ((x * 3 + z * 2 + y) % 5 < 2 ? c1 : c0)); return g; }
    case "fan": {
      const g = new Grid(20, 20, 3);
      for (let i = 0; i < 9; i++) { const a = -1.2 + i * 0.3; g.line(10, 0, 1, 10 + Math.sin(a) * 9, 2 + Math.cos(a) * 16, 1, c0); }
      for (let y = 4; y < 18; y += 3) for (let x = 2; x < 18; x++) if (g.has(x, y, 1) || g.has(x, y + 1, 1)) g.set(x, y, 1, c1);
      return g;
    }
    case "tube": { const g = new Grid(12, 16, 12); for (let i = 0; i < 6; i++) { const x = 3 + r.int(0, 6), z = 3 + r.int(0, 6), h = r.int(6, 15); for (let y = 0; y < h; y++) g.blob(x, y, z, 1.1, 0.6, 1.1, y > h - 2 ? c2 : c0); g.set(x, h, z, 0); } return g; }
    case "kelp": {
      const h = r.int(26, 46), g = new Grid(9, h + 2, 5);
      for (let y = 0; y < h; y++) { const x = 4 + Math.round(Math.sin(y * 0.25 + seed) * 1.2); g.set(x, y, 2, c1); if (y % 5 === 2) { g.box(x + 1, y, 2, x + 3, y + 1, 2, c0); g.set(x + 3, y + 2, 2, c2); } if (y % 5 === 0) g.box(x - 3, y, 2, x - 1, y + 1, 2, c0); }
      return g;
    }
    case "grass": { const g = new Grid(9, 12, 9); for (let i = 0; i < 14; i++) { const x = r.int(0, 8), z = r.int(0, 8), h = r.int(4, 11); for (let y = 0; y < h; y++) g.set(x + Math.round(Math.sin(y * 0.4 + i) * 0.6), y, z, y > h - 3 ? c2 : c0); } return g; }
    case "rock": { const g = new Grid(14, 10, 12); g.blob(7, 2, 6, r.range(5, 6.8), r.range(4, 7), r.range(4, 5.5), (x, y, z) => (h3(x, y, z) > 0.8 ? c1 : y > 6 && h3(x, 2, z) > 0.5 ? c2 : c0)); return g; }
    case "anemone": { const g = new Grid(11, 12, 11); g.blob(5, 1, 5, 3.5, 2.5, 3.5, c1); for (let i = 0; i < 16; i++) { const a = i * 0.39, rr = 1 + (i % 3); const x = 5 + Math.cos(a) * rr, z = 5 + Math.sin(a) * rr; for (let y = 2; y < 9 + (i % 3); y++) g.set(x + Math.cos(a) * (y - 2) * 0.25, y, z + Math.sin(a) * (y - 2) * 0.25, y > 7 ? c2 : c0); } return g; }
    case "shell": { const g = new Grid(7, 4, 7); for (let y = 0; y < 3; y++) for (let i = 0; i < 7; i++) { const a = -1.3 + i * 0.43; g.set(3 + Math.sin(a) * (3 - y), y, 1 + Math.cos(a) * (3 - y), i % 2 ? c0 : c1); } return g; }
    case "star": { const g = new Grid(11, 2, 11); for (let i = 0; i < 5; i++) { const a = i * 1.2566; g.line(5, 0, 5, 5 + Math.cos(a) * 5, 0, 5 + Math.sin(a) * 5, c0); } g.set(5, 1, 5, c1); return g; }
    case "urchin": { const g = new Grid(13, 13, 13); g.blob(6, 6, 6, 3, 3, 3, c0); for (let i = 0; i < 26; i++) { const a = r.range(0, 6.28), b = r.range(0, 3.14); g.line(6, 6, 6, 6 + Math.cos(a) * Math.sin(b) * 6, 6 + Math.cos(b) * 6, 6 + Math.sin(a) * Math.sin(b) * 6, c1); } return g; }
    case "clam": { const g = new Grid(12, 6, 10); g.blob(6, 0, 5, 5.5, 3, 4.5, (x, y) => ((x + y) % 3 === 0 ? c1 : c0)); for (let x = 0; x < 12; x++) g.set(x, 2, 0, 0); return g; }
    case "chest": { const g = new Grid(12, 10, 8); g.box(0, 0, 0, 11, 5, 7, c0); g.box(0, 6, 0, 11, 8, 7, c1); g.box(0, 5, 0, 11, 5, 7, "#ffd23f"); g.box(5, 3, 7, 6, 6, 7, "#ffd23f"); g.box(0, 0, 0, 0, 8, 7, "#ffd23f"); g.box(11, 0, 0, 11, 8, 7, "#ffd23f"); return g; }
    case "column": { const h = r.int(14, 26), g = new Grid(7, h, 7); g.box(0, 0, 0, 6, 1, 6, c1); for (let y = 2; y < h - 2; y++) g.blob(3, y, 3, 2.5, 0.6, 2.5, y % 3 === 0 ? c1 : c0); g.box(0, h - 2, 0, 6, h - 1, 6, c1); if (r.chance(0.5)) for (let y = h - 6; y < h; y++) for (let x = 0; x < 7; x++) if (h3(x, y, seed) > 0.5) g.set(x, y, 3, 0); return g; }
    case "ruin": { const g = new Grid(18, 14, 8); g.box(0, 0, 0, 3, 12, 7, c0); g.box(14, 0, 0, 17, 9, 7, c0); g.box(0, 10, 0, 17, 13, 7, c1); for (let x = 4; x < 14; x++) for (let y = 10; y < 14; y++) if (h3(x, y, seed) > 0.75) g.set(x, y, 3, 0); return g; }
    case "barrel": { const g = new Grid(8, 10, 8); g.blob(4, 5, 4, 3.6, 5, 3.6, (x, y) => (y === 2 || y === 8 ? "#5a5a6a" : c0)); return g; }
    case "anchor": { const g = new Grid(14, 18, 4); g.line(7, 2, 2, 7, 16, 2, c0, 0.6); g.line(2, 5, 2, 12, 5, 2, c0, 0.6); g.line(1, 2, 2, 7, 0, 2, c0, 0.6); g.line(13, 2, 2, 7, 0, 2, c0, 0.6); g.blob(7, 16, 2, 1.8, 1.8, 0.8, c1); return g; }
    case "crystal": { const g = new Grid(12, 18, 12); for (let i = 0; i < 5; i++) { const a = r.range(0, 6.28), lean = r.range(0.1, 0.5), h = r.int(7, 16); for (let y = 0; y < h; y++) { const w = y > h - 3 ? 0.6 : 1.3; g.blob(6 + Math.cos(a) * lean * y, y, 6 + Math.sin(a) * lean * y, w, 0.6, w, y > h - 4 ? c2 : c0); } } return g; }
    case "ice": { const g = new Grid(20, 22, 14); g.blob(10, 18, 7, 9.5, 9, 6.5, (x, y, z) => (h3(x, y, z) > 0.85 ? "#ffffff" : y > 18 ? c2 : c0)); for (let y = 0; y < 22; y++) for (let x = 0; x < 20; x++) for (let z = 0; z < 14; z++) if (y < 14 && h3(x >> 2, y >> 2, z >> 2) > 0.55 + y * 0.02) g.set(x, y, z, 0); return g; }
    case "root": { const h = r.int(18, 30), g = new Grid(12, h, 12); for (let i = 0; i < 4; i++) { let x = 6, z = 6; for (let y = h - 1; y >= 0; y--) { x += r.range(-0.6, 0.6); z += r.range(-0.6, 0.6); g.blob(x + (i - 1.5) * 1.5, y, z, 0.8, 0.6, 0.8, y % 7 === 0 ? c1 : c0); } } return g; }
    case "vent": { const h = r.int(10, 20), g = new Grid(10, h + 1, 10); for (let y = 0; y < h; y++) g.blob(5, y, 5, 3.6 - y * 0.08, 0.6, 3.6 - y * 0.08, h3(5, y, seed) > 0.7 ? c1 : c0); for (let y = h - 4; y <= h; y++) g.blob(5, y, 5, 1.4, 0.6, 1.4, 0); g.blob(5, h - 1, 5, 1.2, 0.6, 1.2, "#ff7a2a"); return g; }
    case "lamp": { const g = new Grid(7, 20, 7); for (let y = 0; y < 16; y++) g.set(3, y, 3, c0); g.box(1, 15, 1, 5, 19, 5, c1); g.box(2, 16, 2, 4, 18, 4, c2); return g; }
    case "wreck": {
      const g = new Grid(44, 26, 18);
      for (let x = 0; x < 40; x++) { const k = Math.sin(Math.PI * x / 40); const w = 2 + 6 * Math.pow(k, 0.5), h = 4 + 6 * Math.pow(k, 0.4); for (let z = Math.round(9 - w); z <= Math.round(9 + w); z++) for (let y = 0; y < h; y++) { const edge = Math.abs(z - 9) > w - 1.2 || y < 1; if (edge && !(h3(x, y, z) > 0.85)) g.set(x + 2, y, z, (y + x) % 4 === 0 ? c1 : c0); } }
      g.box(18, 10, 9, 19, 25, 9, c1); g.box(12, 20, 9, 26, 20, 9, c1); for (let y = 12; y < 20; y++) for (let z = 4; z < 9; z++) if (h3(y, z, 3) > 0.45) g.set(20, y, z + 5, "#d8d0b8");
      return g;
    }
    case "statue": { const g = new Grid(12, 20, 10); g.box(1, 0, 1, 10, 3, 8, c1); g.blob(6, 9, 5, 3.6, 5, 3, c0); g.blob(6, 16, 5, 3, 3.2, 3, c0); g.set(5, 17, 2, "#101018"); g.set(7, 17, 2, "#101018"); g.box(5, 19, 4, 7, 19, 6, c2); return g; }
    case "lantern": { const g = new Grid(7, 9, 7); g.box(1, 1, 1, 5, 6, 5, c2); g.box(0, 0, 0, 6, 0, 6, c0); g.box(0, 7, 0, 6, 7, 6, c0); g.set(3, 8, 3, c0); return g; }
    case "candy": { const g = new Grid(9, 22, 9); for (let y = 0; y < 15; y++) g.set(4, y, 4, "#ffffff"); g.blob(4, 18, 4, 4, 4, 1.5, (x, y) => ((x + y) % 3 === 0 ? "#ffffff" : c0)); return g; }
  }
}

/** a pearl, a coin, a ring of current, a little home anemone */
export function pickupGrid(kind: "pearl" | "coin" | "gem" | "ring" | "hook" | "mine" | "egg", col = "#ffffff"): Grid {
  switch (kind) {
    case "pearl": { const g = new Grid(7, 7, 7); g.blob(3, 3, 3, 3, 3, 3, (x, y) => (y > 4 && x < 3 ? "#ffffff" : col)); return g; }
    case "coin": { const g = new Grid(7, 7, 3); g.blob(3, 3, 1, 3, 3, 1, (x, y) => (Math.abs(x - 3) + Math.abs(y - 3) < 2 ? shade(col, 0.4) : col)); return g; }
    case "gem": { const g = new Grid(7, 9, 7); for (let y = 0; y < 9; y++) { const w = y < 4 ? y * 0.9 : (8 - y) * 0.7; g.blob(3, y, 3, Math.max(0.5, w), 0.5, Math.max(0.5, w), y > 5 ? shade(col, 0.5) : col); } return g; }
    case "ring": { const g = new Grid(21, 21, 3); for (let a = 0; a < 6.28; a += 0.05) g.blob(10 + Math.cos(a) * 9, 10 + Math.sin(a) * 9, 1, 1, 1, 1, Math.floor(a * 3) % 2 ? col : shade(col, 0.5)); return g; }
    case "hook": { const g = new Grid(7, 12, 3); g.line(3, 4, 1, 3, 11, 1, "#c8ccd8"); for (let a = 0; a < 3.4; a += 0.2) g.set(3 - Math.sin(a) * 2.2 + 2.2, 4 - Math.cos(a) * 2.2 - 0.5, 1, "#c8ccd8"); g.set(1, 4, 1, "#ffffff"); return g; }
    case "mine": { const g = new Grid(13, 13, 13); g.blob(6, 6, 6, 4, 4, 4, (x, y, z) => (h3(x, y, z) > 0.85 ? "#ff3a3a" : "#3a3a4a")); for (const [x, y, z] of [[6, 12, 6], [6, 0, 6], [0, 6, 6], [12, 6, 6], [6, 6, 0], [6, 6, 12]]) { g.set(x, y, z, "#c8ccd8"); g.set((x + 6) / 2, (y + 6) / 2, (z + 6) / 2, "#5a5a6a"); } return g; }
    case "egg": { const g = new Grid(5, 5, 5); g.blob(2, 2, 2, 2, 2, 2, col); return g; }
  }
}
