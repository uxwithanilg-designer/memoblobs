// Throttle Isles — the stages. 1,000 designed stages (twenty worlds × fifty), each a named run with its own concept and
// target, made of fourteen to twenty long sections of track (about twenty-five kilometres a stage — half an hour and
// more of riding, falling and trying again). Every section ends at a gate and has a job: just get through, grab the
// stars, land tricks, collect coins, outrun the track collapsing behind you, keep the tank from running dry, or — on
// boss stages — fire the cannons at the boss hunting you. Miss the job and you ride that section again. Stages get
// longer, narrower, faster and nastier as you go. After stage 1,000 the remix stages never end: each mixes one world's
// track with another's islands and sky, a time of day and a twist, so it never feels like a repeat. All seeded.
import { DESIGNED_STAGES, STAGES_PER_WORLD, WORLDS, worldIndexOf, type Hazard, type TimeOfDay, type Weather, type WorldId } from "./worlds";
import { hash, makeRng, pick, shuffle } from "./util";

export type SectionKind = "ride" | "stars" | "tricks" | "coins" | "collapse" | "fuel" | "boss";
export type Concept = "grandtour" | "stuntfest" | "starhunt" | "crumble" | "fuelrun" | "gauntlet" | "goldrush" | "skyline" | "bossrun" | "finale";
export type Mod = "night" | "lowgrav" | "narrow" | "turbo" | "storm" | "ice";
export interface Section {
  kind: SectionKind; name: string; goal: string; count: number;
  /** metres of track */
  len: number;
  hazards: Hazard[];
  /** 0..1 how packed with jumps, gaps and obstacles */
  density: number;
}
export interface StagePlan {
  n: number; local: number; world: WorldId; look: WorldId; remix: boolean;
  title: string; codename: string; concept: Concept; target: string; brief: string;
  time: TimeOfDay; weather: Weather; seed: number; d: number; mods: Mod[];
  sections: Section[];
  /** speed and width of the course */
  speedK: number; widthK: number; gapK: number;
}

export const CONCEPT_LABEL: Record<Concept, string> = {
  grandtour: "Grand Tour", stuntfest: "Stunt Fest", starhunt: "Star Hunt", crumble: "Crumble Run", fuelrun: "Fuel Run", gauntlet: "Gauntlet",
  goldrush: "Gold Rush", skyline: "Skyline Sprint", bossrun: "Boss Run", finale: "World Finale",
};
const BRIEF: Record<Concept, string> = {
  grandtour: "A long tour of the islands — a bit of everything, all of it high up.",
  stuntfest: "The crowd wants flips. Every ramp is a stage.",
  starhunt: "Stars hidden on the riskiest lines. Grab them all.",
  crumble: "These roads are old. They won't wait for you.",
  fuelrun: "Barely enough fuel to make it. Grab every can.",
  gauntlet: "Hammers, pistons, sweepers — the whole toolbox.",
  goldrush: "Coins everywhere. Greed is good, gaps are not.",
  skyline: "Fast and narrow. Don't look down.",
  bossrun: "Something big is hunting this road.",
  finale: "The last run of the world, and its keeper.",
};
export const KIND_LABEL: Record<SectionKind, string> = { ride: "Ride", stars: "Stars", tricks: "Tricks", coins: "Coins", collapse: "Collapse", fuel: "Fuel", boss: "Boss" };
const PLANS: Record<Concept, SectionKind[]> = {
  grandtour: ["ride", "stars", "tricks", "ride", "coins", "collapse", "stars", "ride", "tricks", "fuel", "stars", "ride", "coins", "collapse", "ride", "stars"],
  stuntfest: ["tricks", "ride", "tricks", "stars", "tricks", "coins", "tricks", "ride", "tricks", "collapse", "tricks", "stars", "ride", "tricks", "coins", "tricks"],
  starhunt: ["stars", "ride", "stars", "tricks", "stars", "collapse", "stars", "ride", "stars", "coins", "stars", "fuel", "stars", "ride", "stars", "stars"],
  crumble: ["ride", "collapse", "stars", "collapse", "tricks", "collapse", "ride", "collapse", "coins", "collapse", "stars", "collapse", "ride", "collapse", "tricks", "collapse"],
  fuelrun: ["fuel", "ride", "fuel", "stars", "fuel", "tricks", "fuel", "collapse", "fuel", "coins", "fuel", "ride", "fuel", "stars", "fuel", "ride"],
  gauntlet: ["ride", "ride", "stars", "ride", "tricks", "ride", "collapse", "ride", "coins", "ride", "stars", "ride", "fuel", "ride", "tricks", "ride"],
  goldrush: ["coins", "ride", "coins", "stars", "coins", "tricks", "coins", "collapse", "coins", "ride", "coins", "fuel", "coins", "stars", "coins", "ride"],
  skyline: ["ride", "stars", "collapse", "ride", "tricks", "ride", "stars", "collapse", "ride", "coins", "ride", "fuel", "collapse", "ride", "stars", "ride"],
  bossrun: ["ride", "stars", "tricks", "collapse", "ride", "coins", "stars", "fuel", "ride", "tricks", "collapse", "stars", "ride", "boss", "boss", "boss"],
  finale: ["ride", "tricks", "stars", "collapse", "coins", "ride", "fuel", "stars", "tricks", "collapse", "ride", "stars", "coins", "boss", "boss", "boss", "boss"],
};
const CYCLE: Concept[] = ["grandtour", "stuntfest", "starhunt", "crumble", "fuelrun", "gauntlet", "goldrush", "skyline"];
const NAMES: Record<SectionKind, string[]> = {
  ride: ["Open Throttle", "The Long Way", "Sky Bridge", "Plank Alley", "Cliffside", "The Narrows", "Island Hop", "High Road", "Over the Edge", "Windy Gap"],
  stars: ["Star Line", "Shooting Stars", "Starlight Alley", "Reach for It", "Wishing Bridge", "Twinkle Run"],
  tricks: ["Flip Zone", "Air Show", "Ramp Garden", "Big Air", "Spin Cycle", "Freestyle Mile"],
  coins: ["Coin Trail", "Pay Day", "Gold Bridge", "Treasure Road", "Jackpot Run", "Loose Change"],
  collapse: ["Falling Bridge", "No Way Back", "Crumble Mile", "Floor Is Leaving", "Last Ride Out", "Rubble Run"],
  fuel: ["Running on Fumes", "Empty Tank", "Pit Stop", "Fumes & Fury", "Every Drop", "Gas Gap"],
  boss: ["Showdown"],
};
const ADJ = ["Thunder", "Velvet", "Crimson", "Cloud", "Rocket", "Silver", "Midnight", "Wild", "Golden", "Rusty", "Neon", "Feather", "Iron", "Lucky", "Turbo", "Sunset",
  "Copper", "Comet", "Storm", "Blazing", "Frosty", "Daring", "Echo", "Jade", "Ruby", "Cobalt", "Lunar", "Solar", "Hyper", "Quiet"];
const NOUN = ["Ridge", "Loop", "Canyon", "Spire", "Bridge", "Gauntlet", "Sprint", "Climb", "Drop", "Highway", "Hollow", "Crossing", "Express", "Ladder", "Rally",
  "Causeway", "Corkscrew", "Plunge", "Skyline", "Switchback", "Overpass", "Tightrope", "Cascade", "Trail", "Dash", "Run", "Cliffs", "Arch", "Pass", "Circuit"];

/** how hard a stage is: 0 at stage 1, 1 at stage 1,000, then keeps climbing slowly */
export function difficulty(n: number) {
  if (n <= DESIGNED_STAGES) return Math.pow((n - 1) / (DESIGNED_STAGES - 1), 0.8);
  return 1 + Math.min(0.7, (n - DESIGNED_STAGES) / 2500);
}
function conceptFor(n: number, local: number, wi: number): Concept {
  if (n <= DESIGNED_STAGES) {
    if (local === STAGES_PER_WORLD) return "finale";
    if (local % 10 === 0) return "bossrun";
    return CYCLE[(local - 1 + wi * 3) % CYCLE.length];
  }
  if (n % 10 === 0) return "bossrun";
  return CYCLE[Math.floor(hash(n, 41) * CYCLE.length)];
}
function countFor(kind: SectionKind, d: number, j: number): number {
  switch (kind) {
    case "stars": return 8 + Math.round(d * 6 + j * 3);
    case "tricks": return 5 + Math.round(d * 5 + j * 2);
    case "coins": return Math.round((90 + d * 90 + j * 30) / 10) * 10;
    case "collapse": return 1;
    case "fuel": return 1;
    case "boss": return 3;
    default: return 1;
  }
}
export function goalText(kind: SectionKind, c: number, boss: string): string {
  switch (kind) {
    case "ride": return "Make it to the gate";
    case "stars": return `Grab ${c} stars before the gate`;
    case "tricks": return `Land ${c} tricks — flips and spins in the air`;
    case "coins": return `Collect ${c} coins before the gate`;
    case "collapse": return "Outrun the bridge falling apart behind you";
    case "fuel": return "Fuel is short — grab the cans to reach the gate";
    case "boss": return `Ride over ${c} cannon pads to blast ${boss}`;
  }
}

const cache = new Map<number, StagePlan>();
export function stagePlan(n: number): StagePlan {
  n = Math.max(1, Math.floor(n));
  const hit = cache.get(n); if (hit) return hit;
  const remix = n > DESIGNED_STAGES;
  const wi = remix ? Math.floor(hash(n, 7) * WORLDS.length) : worldIndexOf(n);
  const w = WORLDS[wi];
  const local = remix ? ((n - DESIGNED_STAGES - 1) % STAGES_PER_WORLD) + 1 : n - wi * STAGES_PER_WORLD;
  const seed = Math.floor(hash(n, 777, 31) * 1e9);
  const r = makeRng(seed);
  const d = difficulty(n);
  const concept = conceptFor(n, local, wi);
  const look = remix ? WORLDS[(wi + 1 + Math.floor(hash(n, 13) * (WORLDS.length - 1))) % WORLDS.length] : w;
  const mods: Mod[] = [];
  if (remix) { const all: Mod[] = ["night", "lowgrav", "narrow", "turbo", "storm", "ice"]; for (const m of shuffle(r, [...all]).slice(0, 1 + (hash(n, 19) < 0.4 ? 1 : 0))) mods.push(m); }
  else if (local > 6 && local % 9 === 4) mods.push(r() < 0.5 ? "narrow" : "turbo");
  // time of day and weather
  const hours: TimeOfDay[] = w.id === "orbit" ? ["night"] : w.time === "night" ? ["night", "night", "dusk", "night", "golden"] : [w.time, w.time, ...(["golden", "dusk", "night", "day"] as TimeOfDay[]).filter((t) => t !== w.time)];
  let time = local === 1 ? w.time : hours[(local * 7 + wi * 3) % hours.length];
  if (mods.includes("night")) time = "night";
  let weather: Weather = w.weather;
  if (local > 1 && local % 4 === 2 && w.id !== "orbit") weather = time === "night" ? "fireflies" : "clear";
  if (mods.includes("storm")) weather = "rain";

  const kinds = PLANS[concept];
  const nSec = Math.min(kinds.length, 14 + Math.round(d * 2) + (concept === "bossrun" || concept === "finale" ? 2 : 0));
  // boss stages keep their boss sections at the end
  const list = concept === "bossrun" || concept === "finale" ? [...kinds.filter((k) => k !== "boss").slice(0, nSec - kinds.filter((k) => k === "boss").length), ...kinds.filter((k) => k === "boss")] : kinds.slice(0, nSec);
  const used = new Set<string>();
  const sections: Section[] = list.map((kind, i) => {
    const sr = makeRng(seed + i * 4099);
    let name = pick(sr, NAMES[kind]); for (let t = 0; t < 4 && used.has(name); t++) name = pick(sr, NAMES[kind]); used.add(name);
    const count = countFor(kind, d, sr());
    const hz = shuffle(sr, [...w.hazards]).slice(0, Math.min(w.hazards.length, 2 + Math.floor(d * 2.5 + sr())));
    return {
      kind, name: kind === "boss" ? `Showdown: ${w.boss.name}` : name, goal: goalText(kind, count, w.boss.name), count,
      len: Math.round((1700 + d * 900 + sr() * 300) / 10) * 10,
      hazards: hz, density: Math.min(1, 0.32 + d * 0.55 + sr() * 0.12 + (kind === "ride" ? 0.08 : 0)),
    };
  });
  const tally = new Map<SectionKind, number>();
  for (const s of sections) tally.set(s.kind, (tally.get(s.kind) ?? 0) + s.count);
  const bits: string[] = [];
  if (tally.has("stars")) bits.push(`grab ${tally.get("stars")} stars`);
  if (tally.has("tricks")) bits.push(`land ${tally.get("tricks")} tricks`);
  if (tally.has("coins")) bits.push(`collect ${tally.get("coins")} coins`);
  if (tally.has("collapse")) bits.push(`outrun ${tally.get("collapse")} collapses`);
  if (tally.has("boss")) bits.push(`beat ${w.boss.name}`);
  const target = `Reach the Sky Gate: ${bits.slice(0, 3).join(", ")}${bits.length > 3 ? ` and ${bits[3]}` : ""}`;
  const ci = (n * 523) % (ADJ.length * NOUN.length);
  const codename = `${ADJ[ci % ADJ.length]} ${NOUN[Math.floor(ci / ADJ.length)]}`;
  const plan: StagePlan = {
    n, local, world: w.id, look: look.id, remix, title: `${remix ? "Remix · " : ""}The ${codename}`, codename, concept, target, brief: BRIEF[concept],
    time, weather, seed, d, mods, sections,
    speedK: 1 + d * 0.22 + (mods.includes("turbo") ? 0.15 : 0),
    widthK: (1 - d * 0.32) * (mods.includes("narrow") ? 0.8 : 1),
    gapK: 1 + d * 0.6,
  };
  cache.set(n, plan);
  if (cache.size > 60) cache.delete(cache.keys().next().value as number);
  return plan;
}
