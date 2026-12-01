// Bubble Siege rules. The cannon sits in the middle of the board; the bubble storm fills the board around it and is
// held up by the four walls (a bubble stays while it is connected to a wall). Aim anywhere and shoot: three or more of
// a colour pop, and everything that is no longer connected to a wall drops away. Every few shots a STORM WAVE adds a
// ring of new bubbles along the inner edge of the storm, creeping toward the cannon from every side. If a bubble ever
// lands inside the danger ring around the cannon, the stage is lost.
//
// Specials in the field: STARS (freed when a match pops next to them or when they drop), BOMBS (blow up their
// neighbours when a match pops next to them) and STONES (can't be popped; they drop when cut loose). Loaded shots: the
// RAINBOW (pops the whole group it hits, whatever the colour) and the BLAST (clears everything near where it lands).
//
// The board is a hex grid (odd rows shifted half a bubble) centred on the cannon; bubble diameter 1. Everything here is
// pure and deterministic: the scene, the stage solver and the bot all play the same game.

export const W = 13, H = 15;                    // columns, rows
export const ROW = Math.sqrt(3) / 2;
export const EMPTY = -1, STONE = 10, STAR = 11, BOMB = 12;
export const RAINBOW = 20, BLAST = 21;          // shot kinds (never on the board)
export const DANGER = 2.35;                     // the danger ring around the cannon (world units)
export const COLOURS = 6;

export type Grid = Int8Array;
export const idx = (r: number, c: number) => r * W + c;
export const cols = (r: number) => (r % 2 ? W - 1 : W);
export const posX = (r: number, c: number) => c + (r % 2 ? 0.5 : 0) - (W - 1) / 2;
export const posY = (r: number) => ((H - 1) / 2 - r) * ROW;
export const HALF_X = (W - 1) / 2 + 0.5, HALF_Y = ((H - 1) / 2) * ROW + 0.5;
export const isColour = (v: number) => v >= 0 && v < COLOURS;
export const onBorder = (r: number, c: number) => r === 0 || r === H - 1 || c === 0 || c === cols(r) - 1;

const NB_EVEN = [[0, -1], [0, 1], [-1, -1], [-1, 0], [1, -1], [1, 0]];
const NB_ODD = [[0, -1], [0, 1], [-1, 0], [-1, 1], [1, 0], [1, 1]];
export function neighbours(r: number, c: number, out: number[] = []) {
  out.length = 0;
  for (const [dr, dc] of r % 2 ? NB_ODD : NB_EVEN) {
    const rr = r + dr, cc = c + dc;
    if (rr >= 0 && rr < H && cc >= 0 && cc < cols(rr)) out.push(idx(rr, cc));
  }
  return out;
}
export const rOf = (i: number) => Math.floor(i / W), cOf = (i: number) => i % W;
export const valid = (i: number) => cOf(i) < cols(rOf(i));
export const dist0 = (i: number) => Math.hypot(posX(rOf(i), cOf(i)), posY(rOf(i)));
export const newGrid = (): Grid => new Int8Array(W * H).fill(EMPTY);
export const cloneGrid = (g: Grid): Grid => new Int8Array(g);
export function count(g: Grid, pred: (v: number) => boolean) { let n = 0; for (let i = 0; i < g.length; i++) if (valid(i) && pred(g[i])) n++; return n; }
export function coloursOn(g: Grid) { const s = new Set<number>(); for (let i = 0; i < g.length; i++) if (isColour(g[i])) s.add(g[i]); return [...s].sort((a, b) => a - b); }

// ---------------------------------------------------------------- the shot
export interface Flight { path: number[]; cell: number }   // path: x,y pairs
/** fly a bubble from the cannon at `angle` until it touches a bubble or a wall; the empty cell it settles in */
export function fly(g: Grid, angle: number): Flight {
  const dx = Math.cos(angle), dy = Math.sin(angle), path: number[] = [0, 0];
  let x = 0, y = 0;
  const nb: number[] = [];
  for (let s = 0; s < 400; s++) {
    x += dx * 0.12; y += dy * 0.12;
    // touching a bubble?
    const r0 = Math.round((H - 1) / 2 - y / ROW);
    let hit = -1;
    for (let r = Math.max(0, r0 - 1); r <= Math.min(H - 1, r0 + 1) && hit < 0; r++) {
      const c0 = Math.round(x + (W - 1) / 2 - (r % 2 ? 0.5 : 0));
      for (let c = Math.max(0, c0 - 1); c <= Math.min(cols(r) - 1, c0 + 1); c++) {
        const i = idx(r, c);
        if (g[i] !== EMPTY && Math.hypot(posX(r, c) - x, posY(r) - y) < 0.88) { hit = i; break; }
      }
    }
    const wall = Math.abs(x) > HALF_X - 0.5 || Math.abs(y) > HALF_Y - 0.5;
    if (hit >= 0 || wall) {
      path.push(x, y);
      // the nearest empty cell next to where it stopped
      let best = -1, bd = Infinity;
      const cand = hit >= 0 ? neighbours(rOf(hit), cOf(hit), nb).slice() : [];
      if (!cand.length) { const r = Math.max(0, Math.min(H - 1, Math.round((H - 1) / 2 - y / ROW))); const c = Math.max(0, Math.min(cols(r) - 1, Math.round(x + (W - 1) / 2 - (r % 2 ? 0.5 : 0)))); cand.push(idx(r, c), ...neighbours(r, c, nb)); }
      for (const i of cand) { if (g[i] !== EMPTY) continue; const d = Math.hypot(posX(rOf(i), cOf(i)) - x, posY(rOf(i)) - y); if (d < bd) { bd = d; best = i; } }
      if (best < 0) { // everything round it is full: back up along the path
        for (let i = 0; i < g.length; i++) { if (!valid(i) || g[i] !== EMPTY) continue; const d = Math.hypot(posX(rOf(i), cOf(i)) - x, posY(rOf(i)) - y); if (d < bd) { bd = d; best = i; } }
      }
      return { path, cell: best };
    }
    if (s % 10 === 0) path.push(x, y);
  }
  return { path, cell: -1 };
}

export interface Outcome { placed: number; colour: number; popped: number[]; dropped: number[]; stars: number[]; bombs: number[]; lost: boolean }
/** place a shot and play out what happens */
export function resolve(g: Grid, cell: number, shot: number): Outcome {
  const out: Outcome = { placed: cell, colour: shot, popped: [], dropped: [], stars: [], bombs: [], lost: false };
  if (cell < 0) return out;
  const nb: number[] = [];
  const gone = new Set<number>();
  if (shot === BLAST) {
    const x0 = posX(rOf(cell), cOf(cell)), y0 = posY(rOf(cell));
    for (let i = 0; i < g.length; i++) if (valid(i) && g[i] !== EMPTY && Math.hypot(posX(rOf(i), cOf(i)) - x0, posY(rOf(i)) - y0) < 2.3) { if (g[i] === STAR) out.stars.push(i); else out.popped.push(i); gone.add(i); }
  } else {
    let colour = shot;
    if (shot === RAINBOW) {
      // the colour it touches most
      const tally = new Map<number, number>();
      for (const n of neighbours(rOf(cell), cOf(cell), nb)) if (isColour(g[n])) tally.set(g[n], (tally.get(g[n]) ?? 0) + 1);
      let bc = -1, bn = 0; for (const [c, n] of tally) if (n > bn) { bn = n; bc = c; }
      colour = bc;
    }
    if (colour < 0) { g[cell] = coloursOn(g)[0] ?? 0; out.colour = g[cell]; return finish(g, out, gone, nb); }
    g[cell] = colour; out.colour = colour;
    // the group of this colour
    const group = [cell], seen = new Set([cell]);
    for (let k = 0; k < group.length; k++) for (const n of neighbours(rOf(group[k]), cOf(group[k]), nb).slice()) if (!seen.has(n) && g[n] === colour) { seen.add(n); group.push(n); }
    if (group.length >= 3 || (shot === RAINBOW && group.length >= 2)) {
      for (const i of group) { out.popped.push(i); gone.add(i); }
      // stars next to the pop are freed, bombs next to it go off
      const bombs: number[] = [];
      for (const i of group) for (const n of neighbours(rOf(i), cOf(i), nb).slice()) {
        if (gone.has(n)) continue;
        if (g[n] === STAR) { out.stars.push(n); gone.add(n); }
        else if (g[n] === BOMB) { bombs.push(n); gone.add(n); out.bombs.push(n); }
      }
      for (let k = 0; k < bombs.length; k++) for (const n of neighbours(rOf(bombs[k]), cOf(bombs[k]), nb).slice()) {
        if (gone.has(n) || g[n] === EMPTY) continue;
        gone.add(n);
        if (g[n] === STAR) out.stars.push(n); else if (g[n] === BOMB) { bombs.push(n); out.bombs.push(n); } else out.popped.push(n);
      }
    }
  }
  return finish(g, out, gone, nb);
}
function finish(g: Grid, out: Outcome, gone: Set<number>, nb: number[]): Outcome {
  for (const i of gone) g[i] = EMPTY;
  // everything not connected to a wall drops
  const held = new Uint8Array(g.length), q: number[] = [];
  for (let i = 0; i < g.length; i++) if (valid(i) && g[i] !== EMPTY && onBorder(rOf(i), cOf(i))) { held[i] = 1; q.push(i); }
  for (let k = 0; k < q.length; k++) for (const n of neighbours(rOf(q[k]), cOf(q[k]), nb)) if (!held[n] && g[n] !== EMPTY) { held[n] = 1; q.push(n); }
  for (let i = 0; i < g.length; i++) if (valid(i) && g[i] !== EMPTY && !held[i]) { if (g[i] === STAR) out.stars.push(i); else out.dropped.push(i); g[i] = EMPTY; }
  out.lost = inDanger(g);
  return out;
}
export function inDanger(g: Grid) { for (let i = 0; i < g.length; i++) if (valid(i) && g[i] !== EMPTY && dist0(i) < DANGER) return true; return false; }
/** how close the storm is to the cannon (0 far … 1 at the ring) */
export function pressure(g: Grid) { let m = Infinity; for (let i = 0; i < g.length; i++) if (valid(i) && g[i] !== EMPTY) m = Math.min(m, dist0(i)); return m === Infinity ? 0 : Math.max(0, Math.min(1, 1 - (m - DANGER) / 3.5)); }

// ---------------------------------------------------------------- the storm wave
/** a hash-based random number for (seed, n): the same for everyone */
export function rand(seed: number, n: number) { let h = (seed ^ Math.imul(n + 0x9e37, 0x85ebca6b)) >>> 0; h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0; h ^= h >>> 16; return (h >>> 0) / 4294967296; }
/** add `n` bubbles along the inner edge of the storm (empty cells touching a bubble, nearest the walls first) */
export function wave(g: Grid, n: number, seed: number, k: number): number[] {
  const added: number[] = [], nb: number[] = [];
  const cs = coloursOn(g);
  if (!cs.length) return added;
  for (let a = 0; a < n; a++) {
    const front: number[] = [];
    for (let i = 0; i < g.length; i++) {
      if (!valid(i) || g[i] !== EMPTY) continue;
      if (onBorder(rOf(i), cOf(i))) { front.push(i); continue; }
      for (const m of neighbours(rOf(i), cOf(i), nb)) if (g[m] !== EMPTY) { front.push(i); break; }
    }
    if (!front.length) break;
    // prefer the cells furthest out, so the storm thickens and creeps in evenly from every side
    front.sort((p, q) => dist0(q) - dist0(p) + (rand(seed, k * 97 + a * 13 + p) - rand(seed, k * 97 + a * 13 + q)) * 2.2);
    const pick = front[Math.floor(rand(seed, k * 31 + a) * Math.min(front.length, 6))];
    // usually the colour of a neighbour (clumps make good matches)
    let colour = cs[Math.floor(rand(seed, k * 53 + a * 7) * cs.length)];
    if (rand(seed, k * 71 + a) < 0.55) for (const m of neighbours(rOf(pick), cOf(pick), nb)) if (isColour(g[m])) { colour = g[m]; break; }
    g[pick] = colour; added.push(pick);
  }
  return added;
}
/** the next loaded colour: one that is still on the board */
export function nextColour(g: Grid, seed: number, k: number) { const cs = coloursOn(g); return cs.length ? cs[Math.floor(rand(seed, 7919 + k * 13) * cs.length)] : 0; }
