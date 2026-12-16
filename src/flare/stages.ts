// Flarepoint Heroes — the stages of the Circuit. 20 arenas x 50 stages = 1000, then remix stages forever: any arena,
// any match type, rarer mutators mixed in, the rivals at their sharpest. Each stage is one match: the arena (with a map
// built fresh from the stage's seed), the match type, how many on each side, how sharp the rivals are, the score to
// reach and the clock. The first dozen stages bring in one match type at a time; after that they mix, never the same
// type twice in a row, with a boss match (the Warden, a giant walker) every 25th stage. Rivals get sharper slowly —
// a little easier at the start of each arena, harder towards its end — and teams grow from 3-a-side to 5.
import { ARENAS } from "./arenas";
import { Rng, clamp, hash } from "./core";

export type MatchMode = "clash" | "ffa" | "point" | "relic" | "ladder" | "cart" | "hold" | "duel" | "boss";
export type Mutator = "night" | "lowgrav" | "snipers" | "shotguns" | "headhunt" | "rush" | "giants";

export interface StageDef {
  n: number; a: number; remix: boolean; seed: number;
  mode: MatchMode;
  /** your side counting you; their side */
  us: number; them: number;
  /** map size (metres across) */
  size: number;
  /** rival and ally sharpness 0..1 */
  skill: number; ally: number;
  target: number; time: number;
  /** FFA and Gun Ladder: the place you need */
  place: number;
  mutators: Mutator[];
  boss: number;
  d: number;
}

export const MODE_NAME: Record<MatchMode, string> = {
  clash: "Team Clash", ffa: "Free-for-All", point: "Flare Point", relic: "Relic Run", ladder: "Gun Ladder",
  cart: "Cart Push", hold: "Cart Stop", duel: "Champion Duel", boss: "Warden Fight",
};
export const MODE_ICON: Record<MatchMode, string> = {
  clash: "⚔️", ffa: "🎯", point: "🔥", relic: "💎", ladder: "🪜", cart: "🛒", hold: "🛑", duel: "🏆", boss: "🤖",
};
export const MODE_TIP: Record<MatchMode, string> = {
  clash: "Two teams. Every takedown scores for your side — first to the target wins.",
  ffa: "Everyone for themselves. Rack up takedowns and finish high on the board.",
  point: "Stand in the glowing ring with no rival inside to score. The ring fills your Flare fast too.",
  relic: "Takedowns drop relics. Grab them and bring them to the altar in the middle to score.",
  ladder: "Every takedown swaps your gun for the next one. A takedown with the golden Sunspark wins.",
  cart: "Stay close to the cart to push it. Get it all the way to the far gate before the clock runs out.",
  hold: "The rivals are pushing their cart. Stand by it to stop it and hold them off until time runs out.",
  duel: "One on one with a Circuit champion. First to the target wins.",
  boss: "The Warden walks in. Shoot the glowing core, jump its shockwaves and get out of the red rings.",
};
export const MUT_NAME: Record<Mutator, string> = { night: "Night match", lowgrav: "Low gravity", snipers: "Snipers only", shotguns: "Shotguns only", headhunt: "Headhunt (heads hit harder)", rush: "Power rush (fast powers)", giants: "Giant rivals" };
export const MUT_ICON: Record<Mutator, string> = { night: "🌙", lowgrav: "🪐", snipers: "🔭", shotguns: "💢", headhunt: "🎯", rush: "⚡", giants: "🦍" };

const INTRO: Partial<Record<number, MatchMode>> = { 1: "clash", 2: "clash", 3: "point", 4: "clash", 5: "ffa", 6: "point", 7: "relic", 8: "clash", 9: "ladder", 10: "cart", 11: "point", 12: "duel", 14: "relic", 16: "ffa", 18: "cart", 20: "point", 22: "ladder", 30: "hold" };
const MIX: [MatchMode, number][] = [["clash", 4], ["point", 5], ["relic", 3], ["ffa", 3], ["ladder", 2], ["cart", 3], ["hold", 2], ["duel", 1.2]];

function pickMode(n: number, rng: Rng): MatchMode {
  if (n % 25 === 0) return "boss";
  const fixed = INTRO[n];
  if (fixed) return fixed;
  const prev = n > 1 ? modeOf(n - 1) : "clash";
  const pool = MIX.filter(([m]) => m !== prev && (m !== "hold" || n >= 30) && (m !== "duel" || n >= 12));
  let sum = 0; for (const [, w] of pool) sum += w;
  let r = rng.next() * sum;
  for (const [m, w] of pool) { r -= w; if (r <= 0) return m; }
  return pool[0][0];
}
const modeMemo = new Map<number, MatchMode>();
function modeOf(n: number): MatchMode {
  let m = modeMemo.get(n);
  if (!m) { m = pickMode(n, new Rng(hash(n, 0x5ea7))); modeMemo.set(n, m); }
  return m;
}

export function stageDef(n: number): StageDef {
  n = Math.max(1, Math.floor(n));
  const remix = n > 1000;
  const seed = hash(n, 0xf1a2e);
  const rng = new Rng(hash(seed, 1));
  const a = remix ? rng.int(0, ARENAS.length - 1) : Math.floor((n - 1) / 50) % ARENAS.length;
  const g = remix ? 1 : (n - 1) / 999;
  const local = ((n - 1) % 50) / 49;
  // sharper slowly over the thousand, a little easier at the start of each arena; a gentle first fifty
  const ramp = n <= 50 ? 0.04 + 0.16 * (n / 50) : 0.2 + 0.62 * Math.pow(g, 0.85) + 0.07 * local;
  const skill = remix ? clamp(0.78 + rng.range(0, 0.1), 0, 0.9) : clamp(ramp, 0.03, 0.86);
  const mode = modeOf(n);
  const side = n < 40 ? 3 : n < 200 ? 4 : 5;
  let us = side, them = side, size = side === 3 ? 38 : side === 4 ? 44 : 50;
  if (n === 1) them = 2;
  let place = 1, target = 0, time = 180;
  const d = clamp(skill, 0, 1);
  switch (mode) {
    case "clash": target = Math.round((side === 3 ? 26 : side === 4 ? 32 : 38) + d * 12); time = 200 + side * 12; break;
    case "point": target = Math.round(80 + d * 40); time = 190 + side * 10; break;
    case "relic": target = Math.round(24 + d * 12 + (side - 3) * 5); time = 210 + side * 10; break;
    case "ffa": us = 1; them = n < 40 ? 4 : n < 300 ? 5 : 6; size = them <= 4 ? 38 : 44; target = Math.round(14 + d * 8); place = n < 120 ? 3 : 2; time = 210; break;
    case "ladder": us = 1; them = n < 40 ? 3 : n < 300 ? 4 : 5; size = them <= 3 ? 36 : 42; target = 15; place = 2; time = 260; break;
    case "cart": target = 1; time = 160 + side * 10; break;
    case "hold": target = 1; time = 140 + side * 10; break;
    case "duel": us = 1; them = 1; size = 34; target = Math.round(9 + d * 5); time = 200; break;
    case "boss": us = 4; them = 0; size = 46; target = 1; time = 240; break;
  }
  const mutators: Mutator[] = [];
  if (n >= 30 && mode !== "boss") {
    const k = remix ? 0.5 : n < 150 ? 0.12 : 0.22;
    if (rng.chance(k)) {
      const ok: Mutator[] = ["night", "lowgrav", "headhunt", "rush", "giants"];
      if (mode !== "ladder") ok.push("snipers", "shotguns");
      mutators.push(rng.pick(ok));
      if (remix && rng.chance(0.3)) { const m2 = rng.pick(ok); if (!mutators.includes(m2) && !(m2 === "snipers" && mutators.includes("shotguns")) && !(m2 === "shotguns" && mutators.includes("snipers"))) mutators.push(m2); }
    }
  }
  const ally = clamp(0.42 + d * 0.5, 0.42, 0.88);
  const boss = mode === "boss" ? Math.floor(n / 25) : 0;
  return { n, a, remix, seed, mode, us, them, size, skill, ally, target, time, place, mutators, boss, d };
}

export function goalText(d: StageDef): string {
  switch (d.mode) {
    case "clash": return `First team to ${d.target} takedowns`;
    case "ffa": return d.place === 1 ? `Win the Free-for-All (first to ${d.target})` : `Finish in the top ${d.place} (first to ${d.target})`;
    case "point": return `Hold the Flare Point — first to ${d.target}`;
    case "relic": return `Bring ${d.target} relics to the altar`;
    case "ladder": return d.place === 1 ? "Climb all 8 guns first (2 takedowns a gun)" : `Finish the Gun Ladder in the top ${d.place}`;
    case "cart": return "Push the cart to the far gate";
    case "hold": return "Stop their cart until time runs out";
    case "duel": return `Beat the champion to ${d.target}`;
    case "boss": return "Bring down the Warden";
  }
}
export const ordinal = (n: number) => n + (n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th");
export const BOSS_NAMES = ["Warden", "Iron Warden", "Storm Warden", "Ember Warden", "Frost Warden", "Thunder Warden", "Prism Warden", "Titan Warden"];
export const bossName = (b: number) => BOSS_NAMES[(b - 1) % BOSS_NAMES.length] + (b > BOSS_NAMES.length ? ` Mk ${Math.ceil(b / BOSS_NAMES.length)}` : "");
