// Sugarfall — what's left of each target, the boss's damage formula, and the planner's calibration: before a round
// is played the auto-player plays it twice on a scratch board (its own refills, never the player's) and the round's
// move count is set from what it needed, times the round's margin. So every round is beatable by sharp play and
// none is a gift, whatever its shape and obstacles. Pure logic: it runs in the planner's web worker.
import { Board, Rand, bestMove, CHOCO, CRATE, FROST, type Tally } from "./board";
import type { Goal, RoundPlan } from "./stages";
import { BOSSES } from "./worlds";

export interface Progress { colors: number[]; made: number; dmg: number }
export const newProgress = (): Progress => ({ colors: [0, 0, 0, 0, 0, 0], made: 0, dmg: 0 });

/** how much a finished turn hurts the boss */
export const bossDamage = (t: Tally) => t.pops + t.fired * 3 + t.specialsMade * 2 + t.frost + t.crate + t.choco + t.locks;

export function addTally(p: Progress, t: Tally) {
  for (let c = 0; c < 6; c++) p.colors[c] += t.colors[c];
  p.made += t.specialsMade;
  p.dmg += bossDamage(t);
}

/** how much of a target is still to do */
export function goalLeft(b: Board, g: Goal, p: Progress): number {
  switch (g.k) {
    case "color": return Math.max(0, g.need - p.colors[g.c]);
    case "jelly": return b.jellyLeft();
    case "frost": return b.coverLeft(FROST);
    case "crate": return b.coverLeft(CRATE);
    case "choco": return b.count(CHOCO);
    case "lock": return b.locksLeft();
    case "treat": return Math.max(0, g.need - b.treatsGot);
    case "make": return Math.max(0, g.need - p.made);
    case "boss": return Math.max(0, g.need - p.dmg);
    default: return 0;
  }
}
export const allDone = (b: Board, goals: Goal[], p: Progress) => goals.every((g) => g.k === "duel" || goalLeft(b, g, p) === 0);

const sim = new Board();
/** play a round with the auto-player; returns the moves it needed (or the cap) */
export function playRound(rp: RoundPlan, salt: number, cap = 140): { used: number; done: boolean; frac: number[] } {
  sim.load({ ...rp.def, seed: rp.def.seed + salt * 7777 });
  sim.wants = rp.wants;
  const p = newProgress();
  const noise = new Rand(salt + 1);
  let used = 0, shuffles = 0;
  while (used < cap && !allDone(sim, rp.goals, p)) {
    if (!sim.hasMove()) { sim.shuffle(); if (++shuffles > 20) break; continue; }
    const m = bestMove(sim, 1, noise);
    if (!m || !sim.trySwap(m[0], m[1])) break;
    sim.resolve();
    addTally(p, sim.tally);
    used++;
    if (rp.boss && used % rp.boss.every === 0) {
      const kinds = BOSS_ATTACKS[rp.boss.id] ?? ["frost"];
      sim.addObstacles(kinds[(used / rp.boss.every) % kinds.length], rp.boss.count, rp.boss.hpObs);
    }
    if (rp.sourRain && used % rp.sourRain === 0) sim.addObstacles("frost", 2, 1);
    sim.spreadChoco();
  }
  const frac = rp.goals.map((g) => (g.need > 0 ? 1 - goalLeft(sim, g, p) / g.need : 1));
  return { used, done: allDone(sim, rp.goals, p), frac };
}
const BOSS_ATTACKS: Record<string, ("frost" | "lock" | "choco" | "crate")[]> = Object.fromEntries(Object.entries(BOSSES).map(([k, v]) => [k, v.attack]));
export const bossAttacks = (id: string) => BOSS_ATTACKS[id] ?? ["frost"];

export interface Calibrated { moves: number; needs: number[] }
/** the round's real move count (and, if even the auto-player couldn't finish, softer targets) */
export function calibrate(rp: RoundPlan, runs = 3): Calibrated {
  if (rp.duel) return { moves: rp.moves, needs: rp.goals.map((g) => g.need) };
  let sum = 0, worst = 0, unfinished = false;
  const fracs: number[] = rp.goals.map(() => 1);
  for (let k = 0; k < runs; k++) {
    const r = playRound(rp, k + 1);
    sum += r.used; worst = Math.max(worst, r.used);
    if (!r.done) { unfinished = true; r.frac.forEach((f, i) => { fracs[i] = Math.min(fracs[i], f); }); }
  }
  const avg = sum / runs, need = (avg + worst) / 2;
  const floor = rp.margin > 2 ? 18 : rp.margin > 1.5 ? 14 : 12;
  const moves = Math.round(Math.max(floor, Math.min(85, need * rp.margin + 3)));
  // count targets the auto-player couldn't reach are trimmed to what it managed
  const needs = rp.goals.map((g, i) => {
    if (!unfinished || fracs[i] >= 1) return g.need;
    if (g.k === "color" || g.k === "make" || g.k === "treat" || g.k === "boss") return Math.max(1, Math.round(g.need * Math.max(0.35, fracs[i] * 0.9)));
    return g.need;
  });
  return { moves: unfinished ? 85 : moves, needs };
}
