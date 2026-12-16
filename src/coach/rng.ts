// Cliffhanger Coach: small seeded random helpers shared by the road builder, the stage planner and the game.
export function rng(seed: number) {
  let s = (seed >>> 0) || 1;
  return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return (s >>> 8) / 16777216; };
}
/** a stable 0..1 hash of two integers */
export function hash2(a: number, b = 0) {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x632be5ab, 0xc2b2ae35);
  h ^= h >>> 13; h = Math.imul(h, 0x27d4eb2d); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
export const pick = <T,>(R: () => number, a: readonly T[]): T => a[Math.floor(R() * a.length) % a.length];
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** the shortest signed angle from a to b */
export const angDiff = (a: number, b: number) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
export function shuffle<T>(R: () => number, a: T[]): T[] { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
/** weighted pick from [item, weight] pairs */
export function wpick<T>(R: () => number, list: readonly (readonly [T, number])[]): T {
  let sum = 0; for (const [, w] of list) sum += w;
  let r = R() * sum;
  for (const [it, w] of list) { r -= w; if (r <= 0) return it; }
  return list[list.length - 1][0];
}
// value noise for the terrain: smooth, cheap, seeded
function vh(ix: number, iz: number, seed: number) { return hash2(ix * 374761393 + seed, iz * 668265263 - seed); }
export function vnoise(x: number, z: number, seed = 0) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = vh(ix, iz, seed), b = vh(ix + 1, iz, seed), c = vh(ix, iz + 1, seed), d = vh(ix + 1, iz + 1, seed);
  return (a + (b - a) * ux) * (1 - uz) + (c + (d - c) * ux) * uz;
}
/** fractal noise in -1..1 */
export function fbm(x: number, z: number, oct = 3, seed = 0) {
  let s = 0, amp = 1, tot = 0, f = 1;
  for (let o = 0; o < oct; o++) { s += (vnoise(x * f, z * f, seed + o * 17) * 2 - 1) * amp; tot += amp; amp *= 0.5; f *= 2.03; }
  return s / tot;
}
