// Chop Hop rules. A chef's knife flips along a long countertop track. TAP: the knife jumps up and forward and spins one
// full forward flip; tap again in the air for a higher, longer hop (the spin keeps going). When the knife comes down
// TIP FIRST it sticks into the track (and waits for the next tap); handle or flat first, it bounces off and keeps
// spinning. Everything it passes through on the track is SLICED (fruit, vegetables, food, cash) for coins. Touching a
// pink crystal spike, or falling into a gap, ends the run. Past the finish line the knife's first stick lands on a
// multiplier pad (×2 … ×50; later stages also hide ÷ pads among them) that multiplies the coins of the run.
//
// The world: x along the track, y up, the knife moves and spins in the z = 0 plane. Physics runs in fixed steps of
// 1/120 s, so the game, the stage solver (which proves every stage can be cleared) and the bot all agree exactly.
import type { ItemId } from "../harvest/engine";

export type FoodId = "cheese" | "burger" | "donut" | "cake" | "bread" | "sushi" | "soap" | "cash" | "goldbar" | "pizza" | "melonslice" | "cupcake";
export type Kind = ItemId | FoodId;
export const FOODS: { id: FoodId; w: number; h: number; coins: number }[] = [
  { id: "cheese", w: 0.95, h: 0.6, coins: 8 }, { id: "burger", w: 0.9, h: 0.85, coins: 12 }, { id: "donut", w: 0.95, h: 0.42, coins: 8 },
  { id: "cake", w: 1.0, h: 0.95, coins: 14 }, { id: "bread", w: 1.3, h: 0.62, coins: 8 }, { id: "sushi", w: 0.62, h: 0.55, coins: 10 },
  { id: "soap", w: 0.85, h: 0.48, coins: 6 }, { id: "cash", w: 0.95, h: 0.55, coins: 40 }, { id: "goldbar", w: 0.95, h: 0.45, coins: 80 },
  { id: "pizza", w: 1.1, h: 0.3, coins: 10 }, { id: "melonslice", w: 1.1, h: 0.7, coins: 10 }, { id: "cupcake", w: 0.7, h: 0.8, coins: 10 },
];
/** produce sizes (the 3D models are drawn at PRODUCE_SCALE of their Blade Harvest size) */
export const PRODUCE_SCALE = 1.05;

// ---------------------------------------------------------------- physics
export const DT = 1 / 120;
export const G = 32;
export const JUMP = 11.5;                       // vy on a tap
export const VX = 6.2;                          // forward speed in the air
export const T1 = (2 * JUMP) / G;               // airtime of one hop from the track back to it
export const SPIN = (-2 * Math.PI) / T1;        // one full forward (clockwise) flip per hop
export const KNIFE = 1.5;                       // tip to handle end
export const STUCK = -1.05;                     // the knife's angle when it is stuck in the track (tip down and forward)
export const DEPTH = 0.26;                      // how deep the tip sinks in
export const BOUNCE = 7.5;                      // vy after a handle/flat bounce
export const TAP_GAP = 0.12;                    // fastest taps the game takes
const STICK_LO = -Math.PI + 0.55, STICK_HI = -0.55; // tip pointing down within this window → sticks
const FALL_Y = -9;

export type BoxKind = "solid" | "spike" | "item" | "pad" | "wall";
export interface Box { k: BoxKind; x0: number; x1: number; y0: number; y1: number; item?: Kind; coins?: number; mult?: number; id: number }
export interface Level { boxes: Box[]; finish: number; start: number; end: number; bonus: boolean; items: number; coins: number }

export interface Knife { x: number; y: number; a: number; vx: number; vy: number; w: number; stuck: boolean; t: number; lastTap: number; dead: "" | "spike" | "fall"; pad: number; done: boolean }
export type Ev = { e: "slice"; box: Box } | { e: "stick"; pad: number } | { e: "bounce"; hard: boolean } | { e: "dead"; why: "spike" | "fall" } | { e: "finish" } | { e: "jump"; air: boolean };

const wrap = (a: number) => { a %= Math.PI * 2; if (a > Math.PI) a -= Math.PI * 2; if (a < -Math.PI) a += Math.PI * 2; return a; };
export function stuckAt(level: Level, x: number, top: number): Knife {
  // the knife stuck in the track with its tip at (x, top − DEPTH)
  const k: Knife = { x: 0, y: 0, a: STUCK, vx: 0, vy: 0, w: 0, stuck: true, t: 0, lastTap: -1, dead: "", pad: 0, done: false };
  k.x = x - Math.cos(STUCK) * KNIFE * 0.5; k.y = top - DEPTH - Math.sin(STUCK) * KNIFE * 0.5;
  void level; return k;
}
export const startKnife = (level: Level) => stuckAt(level, level.start, 0);
export const tipX = (k: Knife) => k.x + Math.cos(k.a) * KNIFE * 0.5;
export const tipY = (k: Knife) => k.y + Math.sin(k.a) * KNIFE * 0.5;

/** a tap: jump (from the track or in the air) */
export function tap(k: Knife, out?: (e: Ev) => void): boolean {
  if (k.dead || k.done || k.t - k.lastTap < TAP_GAP) return false;
  const air = !k.stuck;
  k.lastTap = k.t; k.stuck = false; k.vx = VX; k.vy = JUMP;
  if (!air) { k.w = SPIN; k.y += DEPTH + 0.05; } // pull the tip out of the track
  out?.({ e: "jump", air });
  return true;
}

// a grid of the boxes by x (1 unit cells) so a step only looks at the boxes near the knife
export class Grid {
  cells: Box[][] = []; x0: number;
  constructor(public level: Level) {
    this.x0 = Math.floor(level.start) - 4;
    const n = Math.ceil(level.end - this.x0) + 8;
    for (let i = 0; i < n; i++) this.cells.push([]);
    for (const b of level.boxes) for (let i = Math.max(0, Math.floor(b.x0 - this.x0)); i <= Math.min(n - 1, Math.floor(b.x1 - this.x0)); i++) this.cells[i].push(b);
  }
  near(x: number) { const i = Math.floor(x - this.x0); return i >= 0 && i < this.cells.length ? this.cells[i] : EMPTY; }
}
const EMPTY: Box[] = [];
const inside = (b: Box, x: number, y: number, m = 0) => x > b.x0 + m && x < b.x1 - m && y > b.y0 + m && y < b.y1 - m;
const SAMPLES = [-0.5, -0.3, -0.1, 0.1, 0.3, 0.5];

/** one physics step. `cut` remembers the items already sliced (by box id). */
export function step(k: Knife, grid: Grid, cut: Set<number>, out?: (e: Ev) => void) {
  k.t += DT;
  if (k.dead || k.done || k.stuck) return;
  const ptx = tipX(k), pty = tipY(k);
  const phx = k.x - Math.cos(k.a) * KNIFE * 0.5, phy = k.y - Math.sin(k.a) * KNIFE * 0.5;
  k.vy -= G * DT; k.x += k.vx * DT; k.y += k.vy * DT; k.a = wrap(k.a + k.w * DT);
  const ca = Math.cos(k.a) * KNIFE, sa = Math.sin(k.a) * KNIFE;
  // spikes and items: sample points along the knife
  for (const s of SAMPLES) {
    const px = k.x + ca * s, py = k.y + sa * s;
    for (const b of grid.near(px)) {
      if (b.k === "spike" && inside(b, px, py, 0.08)) { k.dead = "spike"; out?.({ e: "dead", why: "spike" }); return; }
      if (b.k === "item" && !cut.has(b.id) && inside(b, px, py, 0.04)) { cut.add(b.id); out?.({ e: "slice", box: b }); }
    }
  }
  // the track: tip first → stick (from above, pointing down) / anything else → bounce
  const tx = k.x + ca * 0.5, ty = k.y + sa * 0.5, hx = k.x - ca * 0.5, hy = k.y - sa * 0.5;
  for (const b of grid.near(tx)) {
    if ((b.k !== "solid" && b.k !== "pad" && b.k !== "wall") || !inside(b, tx, ty)) continue;
    const fromAbove = pty >= b.y1 - 0.02 && b.k !== "wall";
    if (fromAbove && k.vy < 0 && k.a > STICK_LO && k.a < STICK_HI) {
      // stick: the tip sinks DEPTH into the top
      k.stuck = true; k.vx = 0; k.vy = 0; k.w = 0;
      k.y += b.y1 - DEPTH - ty;
      k.pad = b.k === "pad" ? b.mult ?? 1 : 0;
      out?.({ e: "stick", pad: k.pad });
      if (b.k === "pad") { k.done = true; out?.({ e: "finish" }); }
      return;
    }
    if (fromAbove) { k.y += b.y1 - ty + 0.01; k.vy = Math.max(k.vy, BOUNCE * 0.8); out?.({ e: "bounce", hard: false }); }
    else { k.x += (ptx < b.x0 + 0.01 ? b.x0 - tx - 0.02 : 0); k.vx = -Math.abs(k.vx) * 0.35; out?.({ e: "bounce", hard: true }); }
    break;
  }
  for (const b of grid.near(hx)) {
    if ((b.k !== "solid" && b.k !== "pad" && b.k !== "wall") || !inside(b, hx, hy)) continue;
    const fromAbove = phy >= b.y1 - 0.02 && b.k !== "wall";
    if (fromAbove) { k.y += b.y1 - hy + 0.01; if (k.vy < BOUNCE) k.vy = BOUNCE; out?.({ e: "bounce", hard: false }); }
    else { k.x += (phx < b.x0 + 0.01 ? b.x0 - hx - 0.02 : 0); k.vx = -Math.abs(k.vx) * 0.35; out?.({ e: "bounce", hard: true }); }
    break;
  }
  // the middle of the blade flat on a top
  const mx = k.x, my = k.y;
  for (const b of grid.near(mx)) {
    if ((b.k === "solid" || b.k === "pad") && inside(b, mx, my)) { k.y += b.y1 - my + 0.01; if (k.vy < BOUNCE * 0.6) k.vy = BOUNCE * 0.6; break; }
  }
  if (k.y < FALL_Y) { k.dead = "fall"; out?.({ e: "dead", why: "fall" }); }
}
export const cloneKnife = (k: Knife): Knife => ({ ...k });

// ---------------------------------------------------------------- the solver (and the bot's planner)
/** tap plans from a stuck knife: tap times (s) after the first tap */
export const PLANS: number[][] = [
  [0],
  [0, 0.2], [0, 0.3], [0, 0.4], [0, 0.5], [0, 0.6],
  [0, 0.35, 0.7], [0, 0.45, 0.9], [0, 0.5, 1.0], [0, 0.6, 1.2],
  [0, 0.4, 0.8, 1.2], [0, 0.55, 1.1, 1.65], [0, 0.6, 1.2, 1.8, 2.4],
];
export interface PlanResult { k: Knife; sliced: number; coins: number; ok: boolean }
/** play one plan from a stuck knife until it sticks again, dies or times out */
export function runPlan(k0: Knife, grid: Grid, cut: Set<number>, plan: number[], maxT = 5): PlanResult {
  const k = cloneKnife(k0); k.t = 0; k.lastTap = -1;
  const mine = new Set(cut); let sliced = 0, coins = 0, i = 0;
  const out = (e: Ev) => { if (e.e === "slice") { sliced++; coins += e.box.coins ?? 0; } };
  tap(k); i = 1;
  // after the plan's taps, keep tapping only to recover from bounces? no: a plan is just its taps
  while (k.t < maxT) {
    if (i < plan.length && k.t >= plan[i] - 1e-9) { tap(k); i++; }
    step(k, grid, mine, out);
    if (k.dead) return { k, sliced, coins, ok: false };
    if (k.stuck) { for (const id of mine) cut.add(id); return { k, sliced, coins, ok: true }; }
  }
  return { k, sliced, coins, ok: false };
}

/** can the level be cleared? best-first search over the places the knife can stick. Returns the furthest x reached
 *  (≥ finish when it can be cleared) and the plan sequence of one way through. */
export function solve(level: Level, budget = 4000): { ok: boolean; reach: number; path: number[] } {
  const grid = new Grid(level);
  const start = startKnife(level);
  type Node = { k: Knife; path: number[] };
  const open: Node[] = [{ k: start, path: [] }];
  const seen = new Set<number>();
  let reach = start.x, best: number[] = [], sims = 0;
  while (open.length && sims < budget) {
    // the node furthest along first
    let bi = 0; for (let i = 1; i < open.length; i++) if (open[i].k.x > open[bi].k.x) bi = i;
    const n = open.splice(bi, 1)[0];
    for (let p = 0; p < PLANS.length; p++) {
      sims++;
      const r = runPlan(n.k, grid, new Set(), PLANS[p]);
      if (!r.ok) continue;
      if (r.k.done || tipX(r.k) >= level.finish) return { ok: true, reach: r.k.x, path: [...n.path, p] };
      const key = Math.round(tipX(r.k) * 4);
      if (seen.has(key) || tipX(r.k) <= tipX(n.k) + 0.3) continue;
      seen.add(key);
      if (r.k.x > reach) { reach = r.k.x; best = [...n.path, p]; }
      open.push({ k: r.k, path: [...n.path, p] });
    }
  }
  return { ok: false, reach, path: best };
}
