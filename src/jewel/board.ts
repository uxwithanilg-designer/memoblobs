// Starjewel Blocks board: 8×8 cells. Each cell holds a jewel colour (0 = empty, 1…7 jewels, 8 = stone) and maybe:
//   • a STAR (collect it by clearing its line),
//   • ICE over a jewel (1–2 layers; a clear cracks one layer, the jewel stays until the ice is gone),
//   • a STONE's strength (1–3; each clear chips it, the last one smashes it — stone still counts as filled),
//   • a BOMB counter (ticks down every piece you place; clear its line before it reaches zero).
// Placing a piece fills cells; every full row and column then clears at once.
import { shapeById, type Shape } from "../tide/shapes";

export const N = 8;
export const CELLS = N * N;
export const STONE = 8;

export interface Board { color: number[]; star: number[]; ice: number[]; hp: number[]; bomb: number[] }

export const emptyBoard = (): Board => ({ color: new Array(CELLS).fill(0), star: new Array(CELLS).fill(0), ice: new Array(CELLS).fill(0), hp: new Array(CELLS).fill(0), bomb: new Array(CELLS).fill(0) });
export const cloneBoard = (b: Board): Board => ({ color: b.color.slice(), star: b.star.slice(), ice: b.ice.slice(), hp: b.hp.slice(), bomb: b.bomb.slice() });
export const shapeOf = (id: string): Shape => shapeById.get(id)!;

export function canPlace(b: Board, s: Shape, r: number, c: number): boolean {
  if (r < 0 || c < 0 || r + s.h > N || c + s.w > N) return false;
  for (const [dr, dc] of s.cells) if (b.color[(r + dr) * N + c + dc]) return false;
  return true;
}
export function fitsAnywhere(b: Board, s: Shape): boolean {
  for (let r = 0; r + s.h <= N; r++) for (let c = 0; c + s.w <= N; c++) if (canPlace(b, s, r, c)) return true;
  return false;
}
export function positions(b: Board, s: Shape): number[] {
  const o: number[] = [];
  for (let r = 0; r + s.h <= N; r++) for (let c = 0; c + s.w <= N; c++) if (canPlace(b, s, r, c)) o.push(r * N + c);
  return o;
}

/** rows / columns that would be full after placing s at (r, c) */
export function wouldClear(b: Board, s: Shape, r: number, c: number): { rows: number[]; cols: number[] } {
  const filled = b.color.map((x) => (x ? 1 : 0));
  for (const [dr, dc] of s.cells) filled[(r + dr) * N + c + dc] = 1;
  const rows: number[] = [], cols: number[] = [];
  for (let i = 0; i < N; i++) {
    let fr = true, fc = true;
    for (let j = 0; j < N; j++) { if (!filled[i * N + j]) fr = false; if (!filled[j * N + i]) fc = false; }
    if (fr) rows.push(i);
    if (fc) cols.push(i);
  }
  return { rows, cols };
}

export interface PlaceResult {
  placed: number[];
  rows: number[];
  cols: number[];
  /** cells emptied, with their old colour */
  cleared: { i: number; color: number }[];
  stars: number[];
  iceCracked: number[];
  stoneHit: number[];
  stoneBroken: number[];
  bombsDefused: number[];
  /** a bomb reached zero */
  boom: number;
  allClear: boolean;
}

/** place a piece (mutates b), clear the full lines, tick the bombs */
export function place(b: Board, shapeId: string, color: number, r: number, c: number, star?: number): PlaceResult {
  const s = shapeOf(shapeId);
  const placed: number[] = [];
  s.cells.forEach(([dr, dc], k) => { const i = (r + dr) * N + c + dc; b.color[i] = color; if (k === star) b.star[i] = 1; placed.push(i); });
  const { rows, cols } = wouldClear(b, s, r, c);
  const hit = new Set<number>();
  for (const rr of rows) for (let j = 0; j < N; j++) hit.add(rr * N + j);
  for (const cc of cols) for (let j = 0; j < N; j++) hit.add(j * N + cc);
  const res: PlaceResult = { placed, rows, cols, cleared: [], stars: [], iceCracked: [], stoneHit: [], stoneBroken: [], bombsDefused: [], boom: -1, allClear: false };
  for (const i of hit) {
    if (b.ice[i] > 0) { b.ice[i]--; res.iceCracked.push(i); continue; }
    if (b.color[i] === STONE) {
      b.hp[i]--;
      if (b.hp[i] > 0) { res.stoneHit.push(i); continue; }
      res.stoneBroken.push(i); b.color[i] = 0; b.hp[i] = 0; continue;
    }
    res.cleared.push({ i, color: b.color[i] });
    if (b.star[i]) { res.stars.push(i); b.star[i] = 0; }
    if (b.bomb[i]) { res.bombsDefused.push(i); b.bomb[i] = 0; }
    b.color[i] = 0;
  }
  // every bomb still on the board ticks once per piece placed
  for (let i = 0; i < CELLS; i++) if (b.bomb[i] > 0) { b.bomb[i]--; if (b.bomb[i] === 0 && res.boom < 0) res.boom = i; }
  res.allClear = (rows.length + cols.length > 0) && b.color.every((x) => !x);
  return res;
}

export const fillRatio = (b: Board) => b.color.reduce((s, x) => s + (x ? 1 : 0), 0) / CELLS;

/** can these pieces all be placed, in some order? (a search that runs out of budget counts as yes) */
export function allPlaceable(b: Board, ids: string[], budget = 4000): boolean {
  let nodes = 0;
  const rec = (bd: Board, left: string[]): boolean => {
    if (!left.length) return true;
    const tried = new Set<string>();
    for (let k = 0; k < left.length; k++) {
      if (tried.has(left[k])) continue;
      tried.add(left[k]);
      const s = shapeOf(left[k]), rest = left.filter((_, x) => x !== k);
      for (const p of positions(bd, s)) {
        if (++nodes > budget) return true;
        if (!rest.length) return true;
        const nb = cloneBoard(bd);
        place(nb, left[k], 1, Math.floor(p / N), p % N);
        if (rec(nb, rest)) return true;
      }
    }
    return false;
  };
  return rec(b, ids);
}

export function canClearWith(b: Board, s: Shape): boolean {
  for (const p of positions(b, s)) { const w = wouldClear(b, s, Math.floor(p / N), p % N); if (w.rows.length + w.cols.length) return true; }
  return false;
}
