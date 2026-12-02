// Honk Out — the stages. 1000 designed stages (20 districts × 50), each built from its number. A stage is a run of
// parking lots along one street (two to five, bigger and busier as you go); clear one and the camera drives on to the
// next. Every stage has a goal (one of twelve) and its target; halfway through and at the end of every district a
// Mega Jam waits: one giant lot against the clock. After 1000 the game goes on forever with remix stages: one
// district's lots in another's streets, twists mixed, goals shuffled, ever harder.
import { Rng, clamp, hash } from "./core";
import { DESIGNED, LANDS, STAGES_PER_LAND } from "./lands";

export type Goal = "clear" | "moves" | "rush" | "coins" | "vip" | "perfect" | "traffic" | "sleepy" | "keys" | "combo" | "night" | "boss";

export interface LotSpec { w: number; h: number; cars: number; colors: number; bays: number; long: number; sleepy: number; locked: number; cones: number; coins: number; vip: boolean }
export interface StageDef {
  n: number; land: number; land2: number; local: number;
  goal: Goal; target: number; d: number;
  lots: LotSpec[];
  title: string; remix: boolean;
  /** rush / boss: seconds on the clock; moves: taps allowed */
  time: number; moves: number;
  traffic: boolean; night: boolean;
  hearts: number;
  boss: { name: string; tier: 1 | 2 } | null;
}

export const GOAL_INFO: Record<Goal, { icon: string; label: string; tip: string }> = {
  clear: { icon: "🅿️", label: "Clear", tip: "Tap a car to drive it out. Passengers hop into cars of their colour. Keep the pickup bays free!" },
  moves: { icon: "👆", label: "Moves", tip: "Every tap counts — a car that bumps into another wastes a move. Plan the order!" },
  rush: { icon: "⏱️", label: "Rush", tip: "Beat the clock! Every passenger you drive away adds a little time." },
  coins: { icon: "💰", label: "Coins", tip: "Coins lie on the lot. A car collects them when it drives over them." },
  vip: { icon: "⭐", label: "VIP", tip: "VIPs in gold only ride the gold limo. Get the limo to a bay when the VIPs are next in line." },
  perfect: { icon: "💎", label: "Perfect", tip: "One jam and the stage starts again. Watch the bays!" },
  traffic: { icon: "🚦", label: "Traffic", tip: "Cars race round the road. Wait for a gap before you send a car out!" },
  sleepy: { icon: "😴", label: "Sleepy", tip: "Sleepy drivers need a first tap to wake up, then a second to drive." },
  keys: { icon: "🔑", label: "Keys", tip: "Locked cars open when the car carrying the key drives out." },
  combo: { icon: "🔥", label: "Combo", tip: "Fill cars one right after another (within 6 seconds) to build the combo. Line up the right colours first!" },
  night: { icon: "🌙", label: "Night", tip: "It's the night shift — headlights on, the lots are busy." },
  boss: { icon: "🚨", label: "Mega Jam", tip: "One giant lot and a clock. Big buses, tight bays — keep it moving!" },
};

const TITLES: Record<Goal, string[]> = {
  clear: ["Morning Pickup", "Lot by Lot", "Clear the Curb", "Ride Share", "All Aboard"],
  moves: ["Every Tap Counts", "Smart Moves", "Plan Ahead", "No Wasted Honks", "Puzzle Parking"],
  rush: ["Rush Hour", "Beat the Clock", "Hurry Up!", "Speed Pickup", "Late for Work"],
  coins: ["Coin Lot", "Pocket Change", "Golden Spots", "Lucky Parking", "Coin Cruise"],
  vip: ["Red Carpet", "Star Pickup", "VIP Valet", "Limo Night", "Famous Faces"],
  perfect: ["No Jams Allowed", "Smooth Operator", "Flawless Flow", "Zero Honks", "Clean Sweep"],
  traffic: ["Mind the Traffic", "Busy Road", "Gap Hunter", "Crosswalk Chaos", "Green Light"],
  sleepy: ["Sleepy Drivers", "Wake Up Call", "Snooze Lot", "Coffee Run", "Yawn Patrol"],
  keys: ["Lost Keys", "Lock and Key", "Unlock the Lot", "Key Chain", "Valet Keys"],
  combo: ["Combo Cruise", "Chain Reaction", "On a Roll", "Full House", "Back to Back"],
  night: ["Night Shift", "Moonlight Pickup", "Late Night Lot", "Neon Nights", "After Hours"],
  boss: ["Mega Jam"],
};
const INTRO: Goal[] = ["clear", "clear", "moves", "coins", "sleepy", "rush", "keys", "vip", "combo", "traffic", "perfect", "night"];
const CYCLE: Goal[] = ["clear", "moves", "coins", "sleepy", "rush", "keys", "vip", "combo", "traffic", "night", "perfect", "clear", "coins", "moves"];

export function difficulty(n: number): number {
  if (n > DESIGNED) return Math.min(1.2, 0.92 + (n - DESIGNED) / 4000);
  const li = Math.floor((n - 1) / STAGES_PER_LAND), s = ((n - 1) % STAGES_PER_LAND) + 1;
  return clamp(0.02 + li * 0.035 + s * 0.006, 0, 1);
}

export function stageDef(n: number): StageDef {
  n = Math.max(1, Math.floor(n));
  const remix = n > DESIGNED;
  const r = new Rng(hash(n, 0xca7));
  const d = difficulty(n);
  const local = ((n - 1) % STAGES_PER_LAND) + 1;
  let land: number, land2: number;
  if (!remix) { land = Math.floor((n - 1) / STAGES_PER_LAND) % LANDS.length; land2 = land; }
  else { land = r.int(0, LANDS.length - 1); land2 = r.chance(0.7) ? (land + r.int(1, LANDS.length - 1)) % LANDS.length : land; }
  let goal: Goal;
  let boss: StageDef["boss"] = null;
  if (local === 25 || local === 50) { goal = "boss"; boss = { name: LANDS[land].bosses[local === 50 ? 1 : 0], tier: local === 50 ? 2 : 1 }; }
  else if (!remix && n <= INTRO.length) goal = INTRO[n - 1];
  else if (!remix) goal = CYCLE[(local + Math.floor((n - 1) / STAGES_PER_LAND) * 3) % CYCLE.length];
  else goal = r.pick(CYCLE);
  // the lots: more of them, bigger, more colours and fewer bays as you go
  const lotN = goal === "boss" ? 1 : n <= 2 ? 2 : clamp(2 + Math.round(d * 2.6 + r.range(-0.4, 0.4)), 2, 5);
  const lots: LotSpec[] = [];
  for (let i = 0; i < lotN; i++) {
    const k = d + i * 0.04;
    const big = goal === "boss";
    const w = big ? 8 + (boss!.tier === 2 ? 1 : 0) : clamp(5 + Math.round(k * 3 + r.range(-0.4, 0.4)), 5, 8);
    const h = big ? 11 + Math.round(d * 2) : clamp(7 + Math.round(k * 4 + r.range(-0.5, 0.5)), 7, 11);
    lots.push({
      w, h,
      cars: Math.round(w * h * (n <= 2 ? 0.2 : 0.27 + k * 0.08)),
      colors: n === 1 ? 1 : n <= 3 ? 2 : clamp(2 + Math.round(k * 3.2), 2, 5),
      bays: big ? 5 : clamp(6 - Math.round(k * 2), 4, 6),
      long: big ? 0.45 : 0.08 + k * 0.25,
      sleepy: goal === "sleepy" ? 3 + Math.round(k * 4) : k > 0.3 && r.chance(0.3) ? 1 : 0,
      locked: goal === "keys" ? 2 + Math.round(k * 2) : 0,
      cones: Math.round(k * 4 + (goal === "boss" ? 3 : 0)),
      coins: goal === "coins" ? 6 + Math.round(k * 6) : 0,
      vip: goal === "vip",
    });
  }
  const carsAll = lots.reduce((s, l) => s + l.cars, 0);
  let target = lotN;
  switch (goal) {
    case "coins": target = Math.round(lots.reduce((s, l) => s + l.coins, 0) * 0.8); break;
    case "vip": target = lotN * 6; break;
    case "combo": target = 3 + Math.round(d * 3); break;
    case "boss": target = 1; break;
  }
  const title = goal === "boss" ? boss!.name : r.pick(TITLES[goal]);
  return {
    n, land, land2, local, goal, target, d, lots, title, remix,
    time: goal === "rush" ? Math.round(carsAll * 3.4 + 20) : goal === "boss" ? Math.round(carsAll * 3.2 + 30) : 0,
    moves: goal === "moves" ? Math.round(carsAll * 1.15 + 3) : 0,
    traffic: goal === "traffic" || (d > 0.55 && r.chance(0.2)),
    night: goal === "night" || LANDS[land2].night,
    hearts: goal === "perfect" ? 1 : 3,
    boss,
  };
}

/** the goal as one short line */
export function goalLine(def: StageDef): string {
  const t = def.target;
  switch (def.goal) {
    case "clear": return `Clear ${t} parking lots`;
    case "moves": return `Clear ${t} lots in ${def.moves} moves`;
    case "rush": return `Clear ${t} lots before the clock runs out`;
    case "coins": return `Collect ${t} coins`;
    case "vip": return `Drive ${t} VIPs in the gold limo`;
    case "perfect": return `Clear ${t} lots without a jam`;
    case "traffic": return `Clear ${t} lots - mind the traffic`;
    case "sleepy": return `Wake the drivers, clear ${t} lots`;
    case "keys": return `Find the keys, clear ${t} lots`;
    case "combo": return `Fill ${t} cars in a row`;
    case "night": return `Night shift: clear ${t} lots`;
    case "boss": return `Beat the ${def.boss!.name}!`;
  }
}
