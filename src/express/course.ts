// One leg of a run, laid out car by car before it starts (a few hundred small records, no meshes): the train from the
// caboose to the locomotive, the space between the cars (some gaps wide enough to need a jump), and on the roofs rows
// of obstacles that always leave a way through — a free lane, or a barrier to jump or slide under — with coins along
// the safe line, arcs of coins over the jumps, hearts, power-ups, golden tickets and, on the showdown leg, lassos.
// The things over the line (signal gantries, water-tower spouts, tunnel beams) are listed by where Rivet will meet
// them; the game drops them into the scenery just ahead of time.
import { CAR_DECK, CAR_LEN, GAP, laneX, type CarType } from "./const";
import type { LegPlan, SetKind, StagePlan } from "./stages";
import type { PowerKind } from "./art/props";

export type ObKind = "crate" | "stack" | "barLow" | "barHigh" | "hatch" | "vent" | "hay" | "barrel" | "cow" | "boom" | "steam" | "cupola" | "dyn" | "boulder" | "bolt" | "gantry" | "spout" | "beam";
/** how an obstacle is passed: jump it, slide under it, go round it, or it's a hole */
export type Pass = "jump" | "slide" | "dodge" | "hole";
export const PASS: Record<ObKind, Pass> = {
  crate: "jump", stack: "dodge", barLow: "jump", barHigh: "slide", hatch: "hole", vent: "jump", hay: "jump", barrel: "jump", cow: "dodge",
  boom: "slide", steam: "dodge", cupola: "dodge", dyn: "dodge", boulder: "dodge", bolt: "dodge", gantry: "slide", spout: "slide", beam: "slide",
};
/** the vertical span above the roof each kind blocks */
export const SPAN: Record<ObKind, [number, number]> = {
  crate: [0, 0.96], stack: [0, 2.2], barLow: [0.25, 0.8], barHigh: [1.02, 1.5], hatch: [-1, 0.05], vent: [0, 0.92], hay: [0, 0.88], barrel: [0, 0.9],
  cow: [0, 1.75], boom: [1.05, 2.4], steam: [0, 3], cupola: [0, 1.4], dyn: [0, 1.4], boulder: [0, 1.5], bolt: [0, 4], gantry: [1.25, 1.9], spout: [1.28, 1.7], beam: [1.32, 1.8],
};
export const DEPTH: Partial<Record<ObKind, number>> = { crate: 1.1, stack: 1.1, barLow: 0.3, barHigh: 0.3, hatch: 1.5, vent: 0.9, hay: 1.3, barrel: 1.0, cow: 1.4, boom: 1.1, steam: 1.0, cupola: 2.6, dyn: 1.2, boulder: 1.4, bolt: 1.4, gantry: 0.45, spout: 0.5, beam: 0.5 };

export interface Ob {
  kind: ObKind; lane: number; span: number; x: number; z: number; deck: number;
  /** a cow's second lane (it bounces between lane and l2) */
  l2: number;
  /** world things move with the scenery (their z is in world metres until they're dropped in) */
  world: boolean;
  slot: number; t: number; dead: boolean; hit: boolean; on: boolean;
}
export interface Coin { x: number; y: number; z: number; got: boolean; slot: number; mx: number; my: number; mz: number }
export type PickKind = "heart" | PowerKind | "ticket";
export interface Pick { kind: PickKind; x: number; y: number; z: number; got: boolean; slot: number }
export interface CarRec { type: CarType; z0: number; z1: number; deck: number; tint: number; built: boolean; slots: number[] }
export interface Leg {
  plan: LegPlan; cars: CarRec[]; obs: Ob[]; coins: Coin[]; picks: Pick[];
  /** the end of the walkable train (the tender's front) and where the locomotive's cab is */
  end: number; cab: number;
  /** the gaps between cars, [start, end] in metres */
  gaps: [number, number][];
  /** the things over the line, by the course position where Rivet meets them */
  overhead: { kind: "gantry" | "spout" | "beam"; s: number; done: boolean }[];
}

function rng(seed: number) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return (s >>> 8) / 16777216; }; }

const BAG: Record<SetKind, CarType[]> = {
  plains: ["box", "box", "flat", "tank", "coach", "mail", "gondola", "cattle", "crane"],
  canyon: ["box", "box", "flat", "gondola", "tank", "gondola"],
  bridge: ["box", "flat", "tank", "coach", "box"],
  tunnel: ["box", "coach", "mail", "tank", "box"],
  town: ["coach", "coach", "mail", "box", "flat"],
  yard: ["crane", "crane", "flat", "box", "flat"],
  stampede: ["cattle", "cattle", "box", "flat", "cattle"],
  storm: ["box", "tank", "gondola", "coach"],
  showdown: ["box", "flat", "coach", "mail", "tank", "box"],
};

export function buildLeg(stage: StagePlan, plan: LegPlan, tickets: number): Leg {
  const R = rng(plan.seed), d = stage.d, set = plan.set;
  const pick = <T,>(a: readonly T[]) => a[Math.floor(R() * a.length)];
  const cars: CarRec[] = [], obs: Ob[] = [], coins: Coin[] = [], picks: Pick[] = [], gaps: [number, number][] = [];
  const overhead: Leg["overhead"] = [];
  const v = stage.run;
  // ---- the train
  const types: CarType[] = ["caboose"];
  let last: CarType = "caboose";
  for (let i = 1; i < plan.cars - 2; i++) { let t = pick(BAG[set]); if (t === last && (t === "crane" || t === "cattle") && R() < 0.6) t = "box"; types.push(t); last = t; }
  types.push("tender", "loco");
  let z = 0;
  for (let i = 0; i < types.length; i++) {
    const t = types[i], L = CAR_LEN[t];
    cars.push({ type: t, z0: z, z1: z + L, deck: CAR_DECK[t], tint: Math.floor(R() * 4), built: false, slots: [] });
    z += L;
    if (i < types.length - 1) {
      const wide = i > 3 && i < types.length - 4 && R() < (set === "bridge" ? 0.32 : 0.08) * (0.5 + d);
      const g = wide ? 3.2 + d * 1.6 + R() * 0.8 : GAP;
      gaps.push([z, z + g]);
      z += g;
    }
  }
  const tender = cars[cars.length - 2], loco = cars[cars.length - 1];

  // ---- obstacles, row by row
  const spacing = Math.max(5.2, v * 0.6) * (1.15 - d * 0.25);
  const add = (kind: ObKind, lane: number, span: number, zz: number, deck: number) => {
    const o: Ob = { kind, lane, l2: lane, span, x: laneX(lane), z: zz, deck, world: false, slot: -1, t: R() * 10, dead: false, hit: false, on: false };
    obs.push(o); return o;
  };
  const coinLine = (lane: number, za: number, zb: number, deck: number, y = 0.9) => { for (let zz = za; zz <= zb; zz += 1.7) coins.push({ x: laneX(lane), y: deck + y, z: zz, got: false, slot: -1, mx: 0, my: 0, mz: 0 }); };
  const coinArc = (lane: number, zc: number, deck: number) => { for (let k = -2; k <= 2; k++) coins.push({ x: laneX(lane), y: deck + 1.1 + (1 - (k * k) / 5) * 1.0, z: zc + k * 1.6, got: false, slot: -1, mx: 0, my: 0, mz: 0 }); };
  let safe = 0, nextTicket = tickets > 0 ? 0.2 + R() * 0.5 : 2;
  const emptyP = Math.max(0.12, 0.5 - d * 0.32);
  for (let ci = 0; ci < cars.length - 2; ci++) {
    const c = cars[ci], L = c.z1 - c.z0;
    if (c.type === "caboose") { add("cupola", 0, 1, c.z0 + L / 2, c.deck); coinLine(1, c.z0 + 2, c.z1 - 1, c.deck); safe = 1; continue; }
    const warm = ci < 3;
    // the crane car: its boom sweeps the roof (slide under, or wait for it)
    if (c.type === "crane" && !warm) { add("boom", 0, 3, c.z0 + L / 2, c.deck); coinLine(safe, c.z0 + 1, c.z0 + L / 2 - 2, c.deck); continue; }
    const rows = Math.max(1, Math.floor((L - 2.4) / spacing));
    for (let r = 0; r < rows; r++) {
      const zz = c.z0 + 1.6 + (r + 0.5) * ((L - 3.2) / rows);
      if (warm || R() < emptyP) { coinLine(safe, zz - 1.5, zz + 1.5, c.deck); continue; }
      const roll = R();
      const lanes = [-1, 0, 1];
      if (c.type === "cattle") {
        // a cow bouncing between two lanes; the third is clear
        // the cow bounces between two side-by-side lanes; the outer one left over is clear
        // (it keeps the clear lane you're already in, so a line of cattle cars is fair)
        const free = safe === -1 || safe === 1 ? safe : R() < 0.5 ? -1 : 1, pair = free === -1 ? [0, 1] : [-1, 0]; const o = add("cow", pair[0], 1, zz, c.deck); o.l2 = pair[1]; o.t = R() * 6;
        safe = free; coinLine(free, zz - 1.6, zz + 1.6, c.deck); continue;
      }
      if (roll < 0.14 + d * 0.06) {
        // a full-width barrier: low (jump) or high (slide)
        const high = R() < 0.5;
        add(high ? "barHigh" : "barLow", 0, 3, zz, c.deck);
        if (high) coinLine(safe, zz - 1.2, zz + 1.2, c.deck, 0.45); else coinArc(safe, zz, c.deck);
        continue;
      }
      if (roll < 0.24 + d * 0.06 && (c.type === "box" || c.type === "mail" || c.type === "tank")) {
        // open hatches in one or two lanes
        const n = R() < 0.4 + d * 0.3 ? 2 : 1, ls = shuffle(lanes, R).slice(0, n);
        for (const l of ls) add("hatch", l, 1, zz, c.deck);
        const free = lanes.find((l) => !ls.includes(l))!;
        if (R() < 0.5) { coinArc(ls[0], zz, c.deck); } else { safe = free; coinLine(free, zz - 1.6, zz + 1.6, c.deck); }
        continue;
      }
      if (c.type === "tank" && R() < 0.35) { const l = pick(lanes); const o = add("steam", l, 1, zz, c.deck); o.t = R() * 3; const free = l === safe ? (l === 0 ? 1 : 0) : safe; safe = free; coinLine(free, zz - 1.6, zz + 1.6, c.deck); continue; }
      if ((c.type === "flat" || set === "showdown") && R() < 0.22 + d * 0.15) { const l = pick(lanes); add("barrel", l, 1, zz + 6, c.deck); coinLine(l === safe ? (l === 0 ? -1 : 0) : safe, zz - 1, zz + 2, c.deck); continue; }
      // crates, stacks, vents, hay: block one or two lanes, leave one free (and maybe a jumpable one)
      const low: ObKind = c.type === "coach" ? "vent" : c.type === "gondola" ? "hay" : "crate";
      const nBlocked = R() < 0.3 + d * 0.35 ? 2 : 1;
      const order = shuffle(lanes, R);
      // keep the free lane within reach of the last safe lane when it's hard
      // the free lane is always one step (or none) from where the last safe line was
      let free = order[0];
      if (Math.abs(free - safe) > 1) free = 0;
      const blocked = lanes.filter((l) => l !== free).slice(0, nBlocked);
      if (nBlocked === 1 && blocked[0] === free) blocked[0] = lanes.find((l) => l !== free)!;
      for (const l of blocked) add(R() < 0.25 + d * 0.3 ? "stack" : low, l, 1, zz, c.deck);
      safe = free;
      coinLine(free, zz - 1.6, zz + 1.6, c.deck);
    }
    // pickups: hearts, power-ups, golden tickets, lassos on the showdown
    if (!warm) {
      const zz = c.z0 + L * 0.5, l = safe, y = c.deck + 1.0;
      if (set === "showdown" && ci % 9 === 4) picks.push({ kind: "lasso", x: laneX(l), y, z: zz + 2.5, got: false, slot: -1 });
      else if (R() < 0.026) picks.push({ kind: "heart", x: laneX(l), y, z: zz + 2.5, got: false, slot: -1 });
      else if (R() < 0.05) picks.push({ kind: pick(["magnet", "shield", "boots", "double", "turbo", "magnet", "double"] as PowerKind[]), x: laneX(l), y, z: zz + 2.5, got: false, slot: -1 });
      if (ci / cars.length > nextTicket && tickets > 0) { picks.push({ kind: "ticket", x: laneX(pick([-1, 0, 1])), y: c.deck + 2.1, z: zz - 2.5, got: false, slot: -1 }); tickets--; nextTicket += 0.3 + R() * 0.3; }
    }
  }
  // a clear run-up to every wide gap and a clear landing (a jump over a crate must not end in the gap)
  for (const [a, b] of gaps) if (b - a > 2) {
    for (let i = obs.length - 1; i >= 0; i--) if (obs[i].z > a - 9.5 && obs[i].z < b + 3.5) obs.splice(i, 1);
    for (let i = coins.length - 1; i >= 0; i--) if (coins[i].z > a - 9.5 && coins[i].z < b + 3.5) coins.splice(i, 1);
    coinArc(safe, (a + b) / 2, cars.find((c) => c.z1 <= a + 0.01 && c.z1 >= a - 0.01)?.deck ?? 4);
  }

  // ---- things over the line: tunnels have beams, towns spouts and signals, open country the odd signal gantry
  const s0 = cars[3].z0, s1 = tender.z0 - 30;
  const every = set === "tunnel" ? 70 - d * 22 : set === "town" ? 85 - d * 25 : 150 - d * 40;
  if (set !== "showdown") for (let s = s0 + 40; s < s1; s += every * (0.8 + R() * 0.5)) {
    // only where the roof is clear (never a slide and a jump at once)
    if (obs.some((o) => Math.abs(o.z - s) < 5.5 && !o.world)) continue;
    if (gaps.some(([a, b]) => b - a > 2 && s > a - 6 && s < b + 4)) continue;
    const kind = set === "tunnel" ? "beam" : set === "town" ? (R() < 0.55 ? "spout" : "gantry") : "gantry";
    overhead.push({ kind, s, done: false });
  }
  return { plan, cars, obs, coins, picks, end: tender.z0 + 1, cab: loco.z0 + 2.2, gaps, overhead };
}

function shuffle<T>(a: T[], R: () => number) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }
