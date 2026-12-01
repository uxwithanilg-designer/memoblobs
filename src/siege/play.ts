// Bubble Siege play state: the board, the loaded shot and the next one (swappable), the shots fired, the waves so far,
// the goal's progress, the rainbow meter and the score. Pure functions shared by the UI, the stage solver and the bot;
// the 3D scene animates each `ShotResult` after the state has moved on.
import { BLAST, EMPTY, RAINBOW, STAR, STONE, W, neighbours, cloneGrid, dist0, fly, inDanger, nextColour, pressure, resolve, valid, wave, type Flight, type Grid, type Outcome } from "./engine";
import type { Goal, StageDef } from "./stage";

export interface Game { grid: Grid; cur: number; nxt: number; k: number; seed: number; fired: number; waves: number; popped: number; stars: number; starsTotal: number; meter: number; score: number; combo: number; goal: Goal; waveEvery: number; waveSize: number; colours: number }
export interface ShotResult { flight: Flight; out: Outcome; wave: number[]; gained: number; win: boolean; lose: boolean; rainbowReady: boolean }
export const METER = 30;
export const SWEEP = 4;                        // a clear goal is won with this many bubbles (or fewer) left                         // bubbles popped/dropped to fill the rainbow meter

export function newGame(d: StageDef): Game {
  const grid = cloneGrid(d.grid);
  let stars = 0; for (const v of grid) if (v === STAR) stars++;
  return { grid, cur: nextColour(grid, d.seed, 0), nxt: nextColour(grid, d.seed, 1), k: 2, seed: d.seed, fired: 0, waves: 0, popped: 0, stars: 0, starsTotal: stars, meter: 0, score: 0, combo: 0, goal: d.goal, waveEvery: d.waveEvery, waveSize: d.waveSize, colours: d.colours };
}
export const swap = (g: Game): Game => (g.cur >= RAINBOW ? g : { ...g, cur: g.nxt, nxt: g.cur });
export const loadSpecial = (g: Game, k: typeof RAINBOW | typeof BLAST): Game => ({ ...g, cur: k, nxt: g.cur >= RAINBOW ? g.nxt : g.cur });
export const goalLeft = (g: Game) => g.goal.k === "pop" ? Math.max(0, g.goal.n - g.popped) : g.goal.k === "stars" ? Math.max(0, g.starsTotal - g.stars) : Math.max(0, g.goal.waves - g.waves);
/** what a clear goal still has to remove: every bubble but the stones */
export const bubblesLeft = (g: Game) => { let n = 0; for (let i = 0; i < g.grid.length; i++) if (valid(i) && g.grid[i] !== EMPTY && g.grid[i] !== STONE) n++; return n; };
export function isWon(g: Game) {
  if (g.goal.k === "pop") return g.popped >= g.goal.n;
  if (g.goal.k === "stars") return g.stars >= g.starsTotal;
  // the last few stragglers go in a final sweep
  return g.waves >= g.goal.waves && bubblesLeft(g) <= SWEEP;
}

export function shoot(g0: Game, angle: number): { game: Game; res: ShotResult } {
  const grid = cloneGrid(g0.grid);
  const flight = fly(grid, angle);
  const out = resolve(grid, flight.cell, g0.cur);
  const cleared = out.popped.length + out.dropped.length;
  const combo = cleared ? g0.combo + 1 : 0;
  const gained = out.popped.length * 10 + out.dropped.length * 20 + out.stars.length * 100 + (combo > 1 ? combo * 15 : 0);
  let g: Game = { ...g0, grid, fired: g0.fired + 1, popped: g0.popped + cleared, stars: g0.stars + out.stars.length, meter: Math.min(METER, g0.meter + cleared), score: g0.score + gained, combo };
  // the next shot comes up
  g.cur = g0.nxt; g.nxt = nextColour(grid, g0.seed, g0.k); g.k = g0.k + 1;
  // a storm wave every few shots (none once the clear goal has had all its waves, none after a win)
  let added: number[] = [];
  const wavesLeft = g.goal.k !== "clear" || g.waves < g.goal.waves;
  if (!isWon(g) && wavesLeft && g.fired % g.waveEvery === 0) { added = wave(grid, g.waveSize, g0.seed, g.waves); g = { ...g, waves: g.waves + 1 }; }
  // keep the loaded colours ones that are still on the board
  const cs = new Set<number>(); for (const v of grid) if (v >= 0 && v < 6) cs.add(v);
  if (g.cur < RAINBOW && cs.size && !cs.has(g.cur)) g.cur = nextColour(grid, g0.seed, g.k + 500);
  if (g.nxt < RAINBOW && cs.size && !cs.has(g.nxt)) g.nxt = nextColour(grid, g0.seed, g.k + 900);
  const lose = out.lost || inDanger(grid);
  const win = !lose && isWon(g);
  return { game: g, res: { flight, out, wave: added, gained, win, lose, rainbowReady: g.meter >= METER && g0.meter < METER } };
}

// ---------------------------------------------------------------- the bot's aim (the stage check, the card clip)
const ANGLES = 72;
/** the best direction: most popped and dropped, stars and the storm's inner edge first, never into the danger ring */
export function botShot(g: Game): number {
  let best = 0, bs = -Infinity;
  const nb: number[] = [];
  const p0 = pressure(g.grid);
  for (let a = 0; a < ANGLES; a++) {
    const ang = (a / ANGLES) * Math.PI * 2 + 0.013;
    const grid = cloneGrid(g.grid);
    const f = fly(grid, ang);
    if (f.cell < 0) continue;
    const near = dist0(f.cell);
    const out = resolve(grid, f.cell, g.cur);
    if (out.lost) continue;
    const cleared = out.popped.length + out.dropped.length;
    let s = out.popped.length * 1 + out.dropped.length * 1.6 + out.stars.length * (g.goal.k === "stars" ? 12 : 3);
    // a shot that doesn't match should go somewhere harmless (far out), never close to the cannon
    if (!cleared) {
      s -= Math.max(0, 7 - near) * (0.6 + p0);
      // next to its own colour it builds toward a match
      let same = 0; for (const n of neighbours(Math.floor(f.cell / W), f.cell % W, nb)) if (grid[n] === g.cur) same++;
      s += same * 1.3 - (same ? 0 : 1.5);
    }
    // clearing near the cannon matters more as the storm closes in
    if (cleared) s += (p0 * 6) / Math.max(1, near - 1);
    s += ((a * 7919) % 97) / 9700;            // a stable tie-break
    if (s > bs) { bs = s; best = ang; }
  }
  return best;
}
