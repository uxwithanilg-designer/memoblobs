// Finley's Reef Rescue — the pipe boards. A board of pipe tiles (straights, bends, tees, crosses) between the sea valve
// on the left and a dry pool on the right: tap a tile to turn it a quarter, and when one unbroken pipe runs from the
// valve to the pool the water rushes through and the pool fills. Some tiles carry pearls (the water must pass them),
// some hold a sleeping eel (connect it and it shocks the pipe — the room fails), some are bolted in place, and every
// board has a move limit that tightens as the journey goes on. Boards are made from a random winding path (so every
// board can be solved), filled with decoys and scrambled.
import { rng, shuffle } from "./util";

export const N = 1, E = 2, S = 4, W = 8;
export type PipeKind = "straight" | "bend" | "tee" | "cross";
const BASE: Record<PipeKind, number> = { straight: N | S, bend: N | E, tee: N | E | S, cross: 15 };
export const rot = (m: number, r: number) => { let x = m; for (let i = 0; i < ((r % 4) + 4) % 4; i++) x = ((x << 1) | (x >> 3)) & 15; return x; };
export interface Tile { kind: PipeKind; r: number; want: number; path: boolean; pearl: boolean; eel: boolean; bolt: boolean }
export interface Board { w: number; h: number; tiles: Tile[]; src: number; dst: number; moves: number; seed: number }
export const mask = (t: Tile) => rot(BASE[t.kind], t.r);

const DIRS: [number, number, number, number][] = [[0, -1, N, S], [1, 0, E, W], [0, 1, S, N], [-1, 0, W, E]];

export function makeBoard(seed: number, d: number): Board {
  const r = rng(seed);
  const w = 4 + Math.min(3, Math.floor(d * 3.4 + r() * 0.8)), h = w + (r() < 0.6 ? 1 : 0) + (d > 0.5 ? 1 : 0);
  const src = Math.floor(r() * h), dst = Math.floor(r() * h);
  // a winding path from the left edge (row src) to the right edge (row dst)
  let path: number[] = [];
  for (let tries = 0; tries < 80 && !path.length; tries++) {
    const seen = new Set<number>();
    let budget = 3000;
    const walk = (x: number, y: number, acc: number[]): boolean => {
      if (--budget < 0) return false;
      const i = y * w + x; seen.add(i); acc.push(i);
      if (x === w - 1 && y === dst && acc.length >= w + Math.floor(d * w)) return true;
      const order = shuffle(DIRS.map((dd, k) => k), r);
      for (const k of order) {
        const nx = x + DIRS[k][0], ny = y + DIRS[k][1];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen.has(ny * w + nx)) continue;
        if (walk(nx, ny, acc)) return true;
      }
      acc.pop(); return false;
    };
    const acc: number[] = [];
    if (walk(0, src, acc)) path = acc;
  }
  if (!path.length) { path = []; for (let x = 0; x < w; x++) path.push(src * w + x); for (let y = src; y !== dst; y += dst > src ? 1 : -1) path.push(y * w + w - 1); }
  const tiles: Tile[] = [];
  const onPath = new Map<number, number>(); path.forEach((i, k) => onPath.set(i, k));
  for (let i = 0; i < w * h; i++) {
    const k = onPath.get(i);
    if (k === undefined) {
      const kinds: PipeKind[] = ["straight", "bend", "bend", "tee", d > 0.6 ? "tee" : "bend"];
      tiles.push({ kind: kinds[Math.floor(r() * kinds.length)], r: Math.floor(r() * 4), want: -1, path: false, pearl: false, eel: false, bolt: false });
      continue;
    }
    const x = i % w, y = (i / w) | 0;
    const link = (j: number) => { const jx = j % w, jy = (j / w) | 0; for (const [dx, dy, a] of DIRS) if (jx === x + dx && jy === y + dy) return a; return 0; };
    let m = (k === 0 ? W : link(path[k - 1])) | (k === path.length - 1 ? E : link(path[k + 1]));
    // sometimes a tee instead (an extra open end that doesn't matter)
    let kind: PipeKind = (m === (N | S) || m === (E | W)) ? "straight" : "bend";
    if (r() < 0.12 + d * 0.15) { kind = "tee"; const free = [N, E, S, W].filter((b) => !(m & b)); m |= free[Math.floor(r() * free.length)]; }
    const want = [0, 1, 2, 3].find((q) => rot(BASE[kind], q) === m) ?? 0;
    tiles.push({ kind, r: want, want, path: true, pearl: false, eel: false, bolt: false });
  }
  // pearls on the path, eels off it, a few bolts
  const pearls = Math.min(3, Math.floor(d * 3.5 + r() * 1.2));
  for (let n = 0; n < pearls; n++) { const k = 1 + Math.floor(r() * (path.length - 2)); tiles[path[k]].pearl = true; }
  const eels = d > 0.25 ? 1 + Math.floor(r() * (1 + d * 2)) : 0;
  for (let n = 0; n < eels; n++) { const i = Math.floor(r() * w * h); if (!tiles[i].path) tiles[i].eel = true; }
  for (const i of path) if (r() < 0.12) tiles[i].bolt = true;
  // scramble everything that isn't bolted
  let need = 0;
  for (const t of tiles) {
    if (t.bolt) continue;
    const turn = 1 + Math.floor(r() * 3);
    t.r = (t.r + turn) % 4;
    if (t.path) need += Math.min(...[0, 1, 2, 3].filter((q) => rot(BASE[t.kind], (t.r + q) % 4) === rot(BASE[t.kind], t.want)));
  }
  const moves = need + Math.max(2, Math.round(10 - d * 8));
  return { w, h, tiles, src, dst, moves, seed };
}

/** where the water gets to from the valve: the tiles reached, whether it reaches the pool, and if it wakes an eel */
export function flow(b: Board) {
  const reached = new Set<number>(), order: number[] = [];
  const start = b.src * b.w;
  if (!(mask(b.tiles[start]) & W)) return { order, reached, done: false, eel: false, pearls: 0 };
  const q = [start]; reached.add(start);
  let done = false;
  while (q.length) {
    const i = q.shift()!; order.push(i);
    const x = i % b.w, y = (i / b.w) | 0, m = mask(b.tiles[i]);
    if (x === b.w - 1 && y === b.dst && m & E) done = true;
    for (const [dx, dy, a, back] of DIRS) {
      if (!(m & a)) continue;
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= b.w || ny >= b.h) continue;
      const j = ny * b.w + nx;
      if (reached.has(j) || !(mask(b.tiles[j]) & back)) continue;
      reached.add(j); q.push(j);
    }
  }
  let eel = false, pearls = 0;
  for (const i of reached) { if (b.tiles[i].eel) eel = true; if (b.tiles[i].pearl) pearls++; }
  return { order, reached, done, eel, pearls };
}
export const pearlsOn = (b: Board) => b.tiles.filter((t) => t.pearl).length;
