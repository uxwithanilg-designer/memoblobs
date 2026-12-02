// Cubecake Merge — the planner's calibration: before a stage is played the auto-player plays it on a scratch board
// (with its own drops, never the player's) a few times, and the stage's sugar budget is set from the drops it needed,
// times the stage's margin. So every stage is beatable by sharp play and none is a gift. If the auto-player gets
// jammed or loses too many rush-hour customers, the stage is eased (more patience, fewer boxes) and tried again.
// Pure logic: it runs in the planner's web worker.
import { Board, bestAction, apply, BOX, EMPTY, type StageDef } from "./logic";
import type { StagePlan } from "./stages";

const sim = new Board();
export function playStage(def: StageDef, salt: number, cap = 4000): { spawns: number; done: boolean; fail: string } {
  sim.load({ ...def, sugar: 99999, seed: def.seed + salt * 7777 });
  let steps = 0;
  while (steps++ < cap) {
    if (sim.done()) return { spawns: sim.spawns, done: true, fail: "" };
    const f = sim.failed();
    if (f) return { spawns: sim.spawns, done: false, fail: f };
    const a = bestAction(sim);
    if (!a) return { spawns: sim.spawns, done: false, fail: "jam" };
    apply(sim, a);
  }
  return { spawns: sim.spawns, done: false, fail: "cap" };
}

export interface Calibrated { sugar: number; def: StageDef }
export function calibrate(p: StagePlan, runs = 3): Calibrated {
  let def = p.def;
  for (let attempt = 0; attempt < 4; attempt++) {
    let sum = 0, worst = 0, ok = 0, lost = false, jam = false;
    for (let k = 0; k < runs; k++) {
      const r = playStage(def, k + 1 + attempt * 10);
      if (r.done) { ok++; sum += r.spawns; worst = Math.max(worst, r.spawns); }
      else if (r.fail === "lost") lost = true; else jam = true;
    }
    if (ok === runs) {
      const need = (sum / runs + worst) / 2;
      return { sugar: Math.max(14, Math.round(need * p.margin + 4)), def };
    }
    // too hard for the auto-player: ease it and try again
    def = ease(def, lost, jam);
  }
  return { sugar: 400, def };
}
function ease(def: StageDef, lost: boolean, jam: boolean): StageDef {
  const d: StageDef = { ...def, kind: def.kind.slice(), tier: def.tier.slice(), hp: def.hp.slice(), hide: def.hide.slice(), orders: def.orders.map((o) => ({ ...o, items: o.items.slice() })), goals: def.goals.map((g) => ({ ...g })) };
  if (lost) { d.orders.forEach((o) => { if (o.patience) o.patience = Math.round(o.patience * 1.4) + 2; }); d.lostAllowed += 1; }
  if (jam) {
    // open a few boxes' ribbons and lower the toughest orders
    for (let i = 0; i < d.kind.length; i++) if (d.kind[i] === BOX && d.hp[i] > 1) d.hp[i]--;
    d.orders.forEach((o) => { o.items = o.items.map((t) => Math.max(1, t - 1)); });
    let removed = 0;
    for (let i = d.kind.length - 1; i >= 0 && removed < 2; i--) if (d.kind[i] === BOX && d.hide[i] !== -1) { d.kind[i] = EMPTY; d.hp[i] = 0; removed++; }
    const unwrap = d.goals.find((g) => g.kind === "unwrap"); if (unwrap) unwrap.need = d.kind.filter((k) => k === BOX).length;
  }
  return d;
}
