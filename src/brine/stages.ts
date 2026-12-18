// Voyage plans. A stage is a long voyage across one sea: a chain of eight to thirteen missions (legs) at waypoints along a
// sea lane, each with a name and several waves of ships, and the sea's boss at the end: about half an hour at the
// start, over an hour later on. 1200 designed stages (12 seas x 100, the difficulty climbing
// slowly), then endless remix voyages that mix seas, fleets and missions so no two are ever the same.
import { FOE, SEAS, seaAt, type FoeKind, type Sea } from "./seas";
import { clamp, hash2, pick, rng, shuffle } from "./rng";

export const DESIGNED_STAGES = 1200;
export type LegKind = "raid" | "fort" | "convoy" | "treasure" | "storm" | "chase" | "boss";
export interface Wave { ships: [FoeKind, number][]; delay: number; from: number }
export interface Leg { no: number; kind: LegKind; name: string; waves: Wave[]; len: number; need: number; holdT: number; elite: number }
export interface StagePlan { n: number; name: string; sea: Sea; foe: Sea; legs: Leg[]; diff: number; remix: boolean; seed: number }

const STAGE_A = ["Black", "Brass", "Coral", "Crimson", "Dead Man's", "Driftwood", "Golden", "Gull", "Iron", "Jolly", "Kraken's", "Lantern", "Mermaid's", "Powder", "Rum", "Salt", "Scarlet", "Silver", "Storm", "Widow's"];
const STAGE_B = ["Run", "Passage", "Crossing", "Gambit", "Voyage", "Raid", "Chase", "Reckoning", "Bounty", "Tide", "Squall", "Gauntlet", "Plunder", "Course", "Wake", "Ransom"];
const LEG_N: Record<LegKind, readonly string[]> = {
  raid: ["Sink the raiders", "Break the blockade", "Scatter the pack", "Clear the lane", "Rout the patrol", "Smash the picket line"],
  fort: ["Storm the fort", "Silence the batteries", "Raze the watchtowers", "Take the harbour guns", "Crack the sea wall"],
  convoy: ["Guard the merchant", "Escort the treasure barge", "See the supply ship home", "Shield the rescue sloop"],
  treasure: ["Haul up the treasure", "Dig at the marks", "Raise the sunken chests", "Follow the map"],
  storm: ["Ride out the storm", "Weather the squall", "Survive the maelstrom", "Hold through the gale"],
  chase: ["Catch the treasure galleon", "Run down the paymaster", "Chase the gold runner", "Don't let it escape"],
  boss: ["The sea's terror", "Lord of the deep", "The final broadside", "The dread of the sea"],
};

export function stageDiff(n: number) { return clamp(0.5 + Math.log2(1 + (n - 1) / 3) * 1.2 + (n - 1) * 0.004, 0, 10); }

export function stagePlan(n: number): StagePlan {
  const remix = n > DESIGNED_STAGES, seed = Math.floor(hash2(n, remix ? 911 : 41) * 1e9) + n * 131;
  const R = rng(seed), diff = remix ? clamp(8.4 + R() * 1.6, 0, 10) : stageDiff(n);
  const sea = remix ? pick(R, SEAS) : seaAt(n - 1);
  // remix voyages often meet another sea's fleet
  const foe = remix && R() < 0.5 ? pick(R, SEAS) : sea;
  const nLegs = n === 1 ? 8 : clamp(8 + Math.floor(diff / 2) + (remix && R() < 0.5 ? 1 : 0), 8, 13);
  const pool: LegKind[] = n === 1 ? ["treasure", "fort", "convoy", "raid"] : n <= 3 ? ["raid", "treasure", "fort", "convoy"] : ["raid", "fort", "convoy", "treasure", "storm", "chase", "raid", "fort"];
  const mids: LegKind[] = [];
  let bag = shuffle(R, [...pool]);
  for (let guard = 0; mids.length < nLegs - 2 && guard < 200; guard++) {
    if (!bag.length) bag = shuffle(R, [...pool]);
    const k = bag.pop()!;
    if (mids.length && mids[mids.length - 1] === k && bag.some((b) => b !== k)) { bag.unshift(k); continue; }
    mids.push(k);
  }
  const kinds: LegKind[] = ["raid", ...mids, "boss"];
  const types = foe.fleet.kinds;
  const legs: Leg[] = kinds.map((kind, i) => {
    const d = clamp(diff + i * 0.3, 0, 10);
    // the fleet: a few skiffs early, whole squadrons with galleons late
    const size = Math.round(clamp((22 + d * 5) * (kind === "storm" ? 1.4 : kind === "boss" ? 0.5 : kind === "raid" ? 1.3 : kind === "chase" ? 0.7 : 1) * (0.9 + R() * 0.25), 16, 90));
    const nWaves = kind === "storm" || kind === "convoy" ? 5 + Math.floor(d / 2.5) : kind === "boss" ? 5 : 4 + Math.floor(d / 3) + (R() < 0.4 ? 1 : 0);
    const waves: Wave[] = [];
    for (let w = 0; w < nWaves; w++) {
      const share = Math.max(2, Math.round(size / nWaves));
      const mix: [FoeKind, number][] = [];
      let left = share;
      // the fleet's first class is the backbone; heavier ships join as the voyage gets harder
      const can = types.filter((_, k) => k < 1 + Math.floor(d / 2.2));
      for (const t of shuffle(R, [...can])) {
        if (left <= 0) break;
        const big = FOE[t].hp > 400 ? 0.2 : FOE[t].hp > 200 ? 0.35 : 0.6;
        const c = t === types[0] ? Math.max(1, Math.round(share * 0.5)) : Math.min(left, Math.max(1, Math.round(share * big * (0.7 + R() * 0.6))));
        mix.push([t, Math.min(c, left)]); left -= Math.min(c, left);
      }
      if (left > 0) mix.push([types[0], left]);
      waves.push({ ships: mix, delay: w === 0 ? 0 : kind === "storm" || kind === "convoy" ? 12 + R() * 6 : 6 + R() * 4, from: R() });
    }
    const len = kind === "boss" ? 180 : Math.round(clamp(420 + d * 40 + R() * 120, 420, 900));
    return {
      no: i + 1, kind, name: pick(R, LEG_N[kind]), waves, len,
      need: kind === "fort" ? clamp(3 + Math.floor(d / 3), 3, 7) : kind === "treasure" ? clamp(4 + Math.floor(d / 3), 4, 8) : 0,
      holdT: kind === "storm" ? Math.round(100 + d * 10) : kind === "chase" ? Math.round(clamp(130 - d * 4, 80, 130)) : 0,
      elite: 1 + Math.floor(d / 3) + (kind === "storm" ? 1 : 0),
    };
  });
  return { n, name: `The ${pick(R, STAGE_A)} ${pick(R, STAGE_B)}`, sea, foe, legs, diff, remix, seed };
}

/** about how long a voyage takes, for the stage card */
export function stageMinutes(p: StagePlan) {
  let m = 0;
  for (const l of p.legs) { let hp = 0; for (const w of l.waves) for (const [k, c] of w.ships) hp += c * FOE[k].hp; m += l.kind === "boss" ? 6 : 1.2 + l.len / 700 + (hp * (1 + p.diff * 0.32)) / 1500 + l.holdT / 60 + l.need * 0.5; }
  return Math.max(20, Math.round(m * 0.75));
}
