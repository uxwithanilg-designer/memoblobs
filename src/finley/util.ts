// Finley's Reef Rescue — small shared helpers: seeded randomness, easing, colour maths.
export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const easeOut = (t: number) => 1 - (1 - t) * (1 - t);
export const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
export const approach = (v: number, to: number, step: number) => (v < to ? Math.min(to, v + step) : Math.max(to, v - step));
export const damp = (v: number, to: number, k: number, dt: number) => to + (v - to) * Math.exp(-k * dt);

/** mulberry32: a fast seeded random in [0, 1) */
export function rng(seed: number) {
  let a = seed >>> 0 || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export type Rng = ReturnType<typeof rng>;
export const pick = <T,>(r: Rng, a: readonly T[]): T => a[Math.floor(r() * a.length) % a.length];
export const range = (r: Rng, a: number, b: number) => a + (b - a) * r();
export const irange = (r: Rng, a: number, b: number) => a + Math.floor(r() * (b - a + 1));
/** a stable hash of two integers in [0, 1) */
export function hash2(a: number, b: number) {
  let h = Math.imul(a ^ 0x27d4eb2d, 0x165667b1) ^ Math.imul(b + 0x3c6ef372, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  return ((h >>> 0) % 100000) / 100000;
}

// ---------------------------------------------------------------- colour
export function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgbHex = (r: number, g: number, b: number) => "#" + ((1 << 24) | (clamp(Math.round(r), 0, 255) << 16) | (clamp(Math.round(g), 0, 255) << 8) | clamp(Math.round(b), 0, 255)).toString(16).slice(1);
export function mix(a: string, b: string, t: number) {
  const x = hexRgb(a), y = hexRgb(b);
  return rgbHex(lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2], y[2], t));
}
/** lighten (k > 0, toward white) or darken (k < 0, toward black) */
export const shade = (hex: string, k: number) => (k >= 0 ? mix(hex, "#ffffff", k) : mix(hex, "#000000", -k));
/** a colour as the 32-bit little-endian ABGR value an ImageData buffer wants */
export function abgr(hex: string, a = 255) {
  const [r, g, b] = hexRgb(hex);
  return ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
}
export const rgba = (hex: string, a: number) => { const [r, g, b] = hexRgb(hex); return `rgba(${r},${g},${b},${a})`; };

/** a 4×4 ordered-dither threshold in [0, 1) */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const dither = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)] / 16;

export function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return c;
}
export function ctx2d(c: HTMLCanvasElement) {
  const x = c.getContext("2d")!;
  x.imageSmoothingEnabled = false;
  return x;
}

/** Fisher–Yates with a seeded random: the same order in every browser (a random sort comparator isn't) */
export function shuffle<T>(a: T[], r: () => number): T[] { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
