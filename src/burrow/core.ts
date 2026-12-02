// Burrow Worms — small shared helpers: seeded random numbers, maths, colours, canvases and pixel stamps.
export class Rng {
  private s: number;
  constructor(seed: number) { this.s = (seed >>> 0) || 0x9e3779b9; }
  /** 0 ≤ x < 1 (mulberry32) */
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  int(a: number, b: number) { return a + Math.floor(this.next() * (b - a + 1)); }
  chance(p: number) { return this.next() < p; }
  pick<T>(a: readonly T[]): T { return a[Math.floor(this.next() * a.length) % a.length]; }
  shuffle<T>(a: T[]): T[] { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.next() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
}

/** a stable 32-bit hash of a few integers */
export function hash(...n: number[]): number {
  let h = 0x811c9dc5;
  for (const v of n) { h ^= v | 0; h = Math.imul(h, 0x01000193); h ^= h >>> 13; }
  return h >>> 0;
}
/** a fast 2D integer hash → 0..255 (texture speckle) */
export const h2 = (x: number, y: number) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) & 255; };

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** shortest signed difference between two angles */
export const angDiff = (a: number, b: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

// ---------------------------------------------------------------- colours
export function rgb(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const toHex = (r: number, g: number, b: number) => "#" + ((1 << 24) | (clamp(Math.round(r), 0, 255) << 16) | (clamp(Math.round(g), 0, 255) << 8) | clamp(Math.round(b), 0, 255)).toString(16).slice(1);
/** k > 0 lighter (toward white), k < 0 darker (toward black) */
export function shade(c: string, k: number): string {
  const [r, g, b] = rgb(c);
  return k >= 0 ? toHex(r + (255 - r) * k, g + (255 - g) * k, b + (255 - b) * k) : toHex(r * (1 + k), g * (1 + k), b * (1 + k));
}
export function mix(a: string, b: string, t: number): string {
  const A = rgb(a), B = rgb(b);
  return toHex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t));
}
/** a colour as a packed little-endian RGBA word for ImageData (Uint32Array views) */
export const word = (c: string, a = 255) => { const [r, g, b] = rgb(c); return ((a << 24) | (b << 16) | (g << 8) | r) >>> 0; };

// ---------------------------------------------------------------- canvases
export type Px = HTMLCanvasElement;
export function canvas(w: number, h: number): Px {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return c;
}
/** a crisp pixel disc (no anti-aliasing), r in pixels, cached by radius and colour */
const discs = new Map<string, Px>();
export function disc(r: number, col: string): Px {
  r = Math.max(0.5, Math.round(r * 2) / 2);
  const key = `${r}|${col}`;
  let c = discs.get(key);
  if (c) return c;
  const s = Math.ceil(r * 2);
  c = canvas(s, s);
  const x = c.getContext("2d")!;
  x.fillStyle = col;
  for (let y = 0; y < s; y++) {
    const dy = y + 0.5 - s / 2, w = Math.sqrt(Math.max(0, r * r - dy * dy));
    const x0 = Math.round(s / 2 - w), x1 = Math.round(s / 2 + w);
    if (x1 > x0) x.fillRect(x0, y, x1 - x0, 1);
  }
  if (discs.size > 600) discs.clear();
  discs.set(key, c);
  return c;
}
/** a crisp ring (r0 inner, r1 outer) */
const rings = new Map<string, Px>();
export function ring(r0: number, r1: number, col: string): Px {
  r0 = Math.round(r0 * 2) / 2; r1 = Math.max(r0 + 0.5, Math.round(r1 * 2) / 2);
  const key = `${r0}|${r1}|${col}`;
  let c = rings.get(key);
  if (c) return c;
  const s = Math.ceil(r1 * 2);
  c = canvas(s, s);
  const x = c.getContext("2d")!;
  x.fillStyle = col;
  for (let y = 0; y < s; y++) for (let xx = 0; xx < s; xx++) {
    const d = Math.hypot(xx + 0.5 - s / 2, y + 0.5 - s / 2);
    if (d <= r1 && d > r0) x.fillRect(xx, y, 1, 1);
  }
  if (rings.size > 300) rings.clear();
  rings.set(key, c);
  return c;
}
/** a soft dithered light blob (white, alpha falls off with a 4×4 Bayer pattern so it stays pixel art) */
export function lightBlob(r: number): Px {
  const c = canvas(r * 2, r * 2), x = c.getContext("2d")!;
  const img = x.createImageData(r * 2, r * 2);
  const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < r * 2; y++) for (let xx = 0; xx < r * 2; xx++) {
    const d = Math.hypot(xx + 0.5 - r, y + 0.5 - r) / r;
    const a = clamp(1.15 - d * 1.15, 0, 1);
    const th = (B[(y & 3) * 4 + (xx & 3)] + 0.5) / 16;
    const v = a > th ? 1 : a > th * 0.6 ? 0.55 : 0;
    img.data[(y * r * 2 + xx) * 4 + 3] = Math.round(v * 255);
  }
  x.putImageData(img, 0, 0);
  return c;
}
