// Mossblade — the stages. 1000 designed stages (20 districts × 50), each built from its number: how long it is, which
// kinds of rooms it strings together, which enemies and how many, and its goal (one of ten) with a target. Halfway
// through and at the end of every district a boss waits. After 1000 the forest goes on forever with remix stages: one
// district's rooms under another's sky, goals shuffled, ever harder.
import { Rng, clamp, hash } from "./core";
import { DESIGNED, LANDS, STAGES_PER_LAND, type BossKind } from "./lands";

export type Goal = "reach" | "seeds" | "rescue" | "time" | "nohit" | "combo" | "hunt" | "chase" | "dark" | "boss";
export interface StageDef {
  n: number; land: number; sky: number; local: number; remix: boolean;
  goal: Goal; target: number; d: number;
  /** how many rooms between the start and the door */
  rooms: number;
  time: number; hearts: number;
  boss: { kind: BossKind; name: string; tier: 1 | 2 } | null;
  title: string; seed: number;
}

export const GOAL_INFO: Record<Goal, { icon: string; tip: string }> = {
  reach: { icon: "🚪", tip: "Run, jump and dash to the glowing door. Dash into enemies, lamps and bomb flowers to get your dash back in the air!" },
  seeds: { icon: "🌰", tip: "Golden seeds glow along the way. Collect enough and the door opens." },
  rescue: { icon: "🧚", tip: "Little sprites are caged in the woods. Dash through a cage to set one free." },
  time: { icon: "⏱️", tip: "Beat the clock to the door. Dash chains are the fastest way through." },
  nohit: { icon: "💎", tip: "One heart only. A single hit sends you back to the last flag." },
  combo: { icon: "🔥", tip: "Chain dash-hits in the air without landing. Reach the combo to open the door." },
  hunt: { icon: "⚔️", tip: "Defeat enough enemies to unseal the door." },
  chase: { icon: "🌵", tip: "A wall of thorns is coming! Keep moving and don't look back." },
  dark: { icon: "🏮", tip: "Night has fallen. Light the lamps as you dash past them." },
  boss: { icon: "👑", tip: "A boss guards the way. Dash-slash it, and dodge its attacks. Hit it hard while it's stunned!" },
};
const TITLES: Record<Goal, string[]> = {
  reach: ["Into the Woods", "Mossy Path", "The Long Way", "Over the Thorns", "Treetop Trail"],
  seeds: ["Seed Hunt", "Golden Acorns", "Seed Trail", "Hidden Harvest", "Glow Seeds"],
  rescue: ["Free the Sprites", "Caged Lights", "Sprite Rescue", "Little Lost Ones", "Open Cages"],
  time: ["Race the Sun", "Quick Feet", "Against the Clock", "Swift Blade", "Sunset Sprint"],
  nohit: ["Untouched", "Perfect Blade", "Not a Scratch", "Glass Heart", "Flawless"],
  combo: ["Sky Dancer", "Chain Slash", "Never Land", "Combo Canopy", "Air Waltz"],
  hunt: ["Clear the Woods", "Blade Patrol", "Monster Hunt", "Thorn Purge", "Last Stand"],
  chase: ["Run!", "The Thorns Wake", "Bramble Rush", "No Way Back", "Escape the Briar"],
  dark: ["Night Walk", "Lantern Path", "In the Dark", "Moonless", "Shadow Trail"],
  boss: ["Boss"],
};
const INTRO: Goal[] = ["reach", "reach", "seeds", "combo", "rescue", "hunt", "reach", "chase", "dark", "seeds", "nohit", "hunt"];
const CYCLE: Goal[] = ["reach", "seeds", "combo", "rescue", "hunt", "chase", "reach", "dark", "seeds", "nohit", "combo", "reach", "rescue", "hunt"];

export function difficulty(n: number): number {
  if (n > DESIGNED) return Math.min(1.25, 0.95 + (n - DESIGNED) / 4000);
  const li = Math.floor((n - 1) / STAGES_PER_LAND), s = ((n - 1) % STAGES_PER_LAND) + 1;
  return clamp(0.03 + li * 0.04 + s * 0.005, 0, 1);
}

export function stageDef(n: number): StageDef {
  n = Math.max(1, Math.floor(n));
  const remix = n > DESIGNED;
  const r = new Rng(hash(n, 0x0b1ade));
  const d = difficulty(n);
  const local = ((n - 1) % STAGES_PER_LAND) + 1;
  let land: number, sky: number;
  if (!remix) { land = Math.floor((n - 1) / STAGES_PER_LAND) % LANDS.length; sky = land; }
  else { land = r.int(0, LANDS.length - 1); sky = r.chance(0.7) ? (land + r.int(1, LANDS.length - 1)) % LANDS.length : land; }
  let goal: Goal, boss: StageDef["boss"] = null;
  if (local === 25 || local === 50) { goal = "boss"; const b = LANDS[land].bosses[local === 50 ? 1 : 0]; boss = { ...b, tier: local === 50 ? 2 : 1 }; }
  else if (!remix && n <= INTRO.length) goal = INTRO[n - 1];
  else if (!remix) goal = CYCLE[(local + Math.floor((n - 1) / STAGES_PER_LAND) * 5) % CYCLE.length];
  else goal = r.pick(CYCLE);
  // long stages: about a quarter of an hour of play, longer as you go (boss stages: a long road, then the arena)
  const rooms = goal === "boss" ? Math.round(70 + d * 40) : Math.round(clamp(140 + d * 90 + r.range(-6, 6), 130, 240));
  let target = 1;
  switch (goal) {
    case "seeds": target = Math.round(rooms * (0.28 + d * 0.1)); break;
    case "rescue": target = 6 + Math.round(d * 10); break;
    case "combo": target = 4 + Math.round(d * 6); break;
    case "hunt": target = Math.round(rooms * (0.55 + d * 0.35)); break;
  }
  return {
    n, land, sky, local, remix, goal, target, d, rooms,
    time: 0,
    hearts: goal === "nohit" ? 1 : goal === "boss" ? 6 : 5,
    boss, title: goal === "boss" ? boss!.name : r.pick(TITLES[goal]), seed: hash(n, 77),
  };
}

export function goalLine(d: StageDef): string {
  switch (d.goal) {
    case "reach": return "Reach the glowing door";
    case "seeds": return `Collect ${d.target} golden seeds`;
    case "rescue": return `Free ${d.target} caged sprites`;
    case "time": return `Reach the door in ${d.time} seconds`;
    case "nohit": return "Reach the door without a hit";
    case "combo": return `Land a ${d.target}-hit air combo`;
    case "hunt": return `Defeat ${d.target} enemies`;
    case "chase": return "Outrun the thorn wall to the door";
    case "dark": return "Find the door in the dark";
    case "boss": return `Defeat the ${d.boss!.name}!`;
  }
}
