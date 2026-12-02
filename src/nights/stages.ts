// Last Block Standing — the stages. 1,000 designed stages (twenty worlds × fifty), each a named operation with its own
// concept and target, built from six or seven phases: hold out against waves, take down a body count, burn the nests,
// power the generators, rescue survivors and walk them to the evac flare, grab the supply crates, keep the radio van
// (or the evac bus, or the barricade) alive, light the signal beacons, hunt the named elites — and every tenth stage a
// boss. A stage is long (about half an hour and more) and gets tougher stage by stage. After stage 1,000 the remix
// stages never end: each mixes one world's arena with another's horde, a time of day, the weather and a twist or two,
// so it never feels like a repeat. Everything is seeded: a stage is the same for every player.
import { DESIGNED_STAGES, STAGES_PER_WORLD, WORLDS, worldIndexOf, type TimeOfDay, type Weather, type WorldId } from "./worlds";
import { ZOMBIES, ZTYPES, type ZType } from "./zombies";
import { hash, makeRng, pick, shuffle, type Rng } from "./util";

export type PhaseKind = "hold" | "purge" | "nests" | "power" | "rescue" | "supply" | "defend" | "beacon" | "elite" | "boss" | "chop" | "wreck";
export type Concept = "firstnight" | "cubhunt" | "woodcutter" | "raiders" | "totems" | "airdrop" | "watchfires" | "beasts" | "longnight" | "bloodmoon" | "convoy" | "scavenger" | "lostcamp" | "showdown" | "finale";
export type Mod = "night" | "fog" | "giants" | "rush" | "elites" | "swarm" | "armored" | "lowgrav";
export interface Phase {
  kind: PhaseKind; name: string; goal: string;
  /** waves to survive, creatures to take down, totems, cubs, drops, watch-fires, alphas, logs or raider rides */
  count: number;
  mix: ZType[]; weights: number[];
  /** played at night (the fire's light is the only safe place) */
  night: boolean;
  /** the night's number in the whole journey (night phases only) */
  nightNo: number;
  obj?: "van" | "bus" | "barricade";
}
export interface StagePlan {
  n: number; local: number; world: WorldId; skin: WorldId; remix: boolean;
  title: string; codename: string; concept: Concept; target: string; brief: string;
  time: TimeOfDay; weather: Weather; seed: number; d: number; mods: Mod[];
  phases: Phase[];
  hpK: number; speedK: number; dmgK: number; countK: number;
}

export const CONCEPT_LABEL: Record<Concept, string> = {
  firstnight: "Make Camp", cubhunt: "Lost Cubs", woodcutter: "Long Winter", raiders: "Ashen Raid", totems: "Burn the Totems", airdrop: "Supply Drop",
  watchfires: "Watch-Fires", beasts: "Beast Hunt", longnight: "The Long Night", bloodmoon: "Blood Moon", convoy: "Road War", scavenger: "Scavengers",
  lostcamp: "The Lost Camp", showdown: "Showdown", finale: "Heart of the Forest",
};
const CONCEPT_BRIEF: Record<Concept, string> = {
  firstnight: "Chop wood, keep the fire alive and make it to morning.",
  cubhunt: "The cubs wandered off into the woods. Find every one before dark.",
  woodcutter: "A cold one is coming. Stock the fire high and hold out.",
  raiders: "The Ashen Hoods are riding on the camp. Wreck their rides.",
  totems: "Cult totems are calling the dark in. Burn them down.",
  airdrop: "The rangers dropped supplies in the trees. Grab them before the night does.",
  watchfires: "Light the old watch-fires so the rangers can find the camp.",
  beasts: "The pack leaders are hunting tonight. Hunt them first.",
  longnight: "The night will be long and the dark is hungry. Feed the fire.",
  bloodmoon: "Blood moon rising. Everything in the forest wants the fire.",
  convoy: "Raider trucks on every trail. Take the quad and run them down.",
  scavenger: "Supplies, wood, cubs — then hold the fire till morning.",
  lostcamp: "Another camp went dark. Bring its cubs home and relight the way.",
  showdown: "Something huge walks the woods tonight. Get ready.",
  finale: "The heart of the forest — all its creatures and its king.",
};
export const PHASE_LABEL: Record<PhaseKind, string> = {
  hold: "Survive", purge: "Clear", nests: "Totems", power: "Power", rescue: "Cubs", supply: "Drops", defend: "Guard", beacon: "Watch-Fires", elite: "Alphas", boss: "Boss", chop: "Wood", wreck: "Raiders",
};
const PLANS: Record<Concept, PhaseKind[]> = {
  firstnight: ["chop", "hold", "rescue", "defend", "chop", "hold"],
  cubhunt: ["rescue", "hold", "chop", "rescue", "elite", "defend"],
  woodcutter: ["chop", "chop", "hold", "wreck", "chop", "hold"],
  raiders: ["wreck", "defend", "chop", "wreck", "purge", "defend"],
  totems: ["nests", "hold", "chop", "nests", "wreck", "defend"],
  airdrop: ["supply", "hold", "chop", "supply", "defend", "hold"],
  watchfires: ["beacon", "hold", "chop", "beacon", "purge", "defend"],
  beasts: ["chop", "elite", "rescue", "elite", "hold", "defend"],
  longnight: ["chop", "hold", "defend", "chop", "purge", "hold"],
  bloodmoon: ["chop", "defend", "purge", "wreck", "elite", "defend"],
  convoy: ["wreck", "chop", "wreck", "hold", "wreck", "defend"],
  scavenger: ["supply", "chop", "rescue", "hold", "wreck", "defend"],
  lostcamp: ["rescue", "chop", "beacon", "defend", "rescue", "hold"],
  showdown: ["chop", "hold", "nests", "wreck", "defend", "elite", "boss"],
  finale: ["chop", "wreck", "rescue", "defend", "elite", "hold", "boss"],
};
const CYCLE: Concept[] = ["firstnight", "cubhunt", "woodcutter", "raiders", "totems", "airdrop", "watchfires", "beasts", "longnight", "bloodmoon", "convoy", "scavenger", "lostcamp"];
const NIGHT_KINDS = new Set<PhaseKind>(["hold", "defend", "purge", "elite", "boss"]);

const NAMES: Record<PhaseKind, string[]> = {
  hold: ["Survive the Night", "The Long Dark", "Until Dawn", "Embers in the Dark", "Night of Teeth", "Hold the Light", "Witching Hour", "Last Light", "Count the Stars", "Whispers in the Pines"],
  purge: ["Clear the Woods", "Thin the Pack", "Night Sweep", "Cull the Shadows", "Body Count", "Clean Camp", "Howl Hunters", "Lantern Patrol"],
  nests: ["Burn the Totems", "Break the Idols", "Totem Fall", "Cult Busters", "Ashes to Ashes", "Smash the Shrines"],
  power: ["Old Generators"],
  rescue: ["Find the Lost Cubs", "Bring Them Home", "Little Lanterns", "No Cub Left Behind", "Search Party", "Lost and Found"],
  supply: ["Air Drop", "Care Packages", "Supply Crates", "Ranger Drops", "Grab and Go", "Stock Up"],
  defend: ["Guard the Fire", "Circle of Light", "Keep It Burning", "Firekeepers", "Ring of Embers", "Never Let It Die"],
  beacon: ["Light the Watch-Fires", "Signal the Rangers", "Torch Run", "Light the Way", "Beacon Hill", "Flare Up"],
  elite: ["Alpha Hunt", "Trophy Beasts", "Most Wanted", "The Pack Leaders", "Big Game", "Bounty of the Woods"],
  boss: ["Showdown"],
  chop: ["Timber!", "Wood for the Fire", "Axe Work", "Stock the Woodpile", "Feed the Flame", "Chop Chop", "Fuel Run", "Lumber Party"],
  wreck: ["Road Rage", "Wreck the Raiders", "Burn Rubber", "Smash and Burn", "Convoy Breakers", "Tire Fire"],
};
const ADJ = ["Whispering", "Hollow", "Ashen", "Moonlit", "Frostbitten", "Smoldering", "Howling", "Silent", "Crooked", "Weeping", "Thorned", "Lantern", "Mossy", "Bleak", "Golden", "Restless",
  "Tangled", "Starless", "Wild", "Ember", "Misty", "Old", "Broken", "Sleeping", "Rusty", "Shivering", "Burning", "Lonely", "Cinder", "Raven", "Bramble", "Cold", "Hungry", "Pale", "Owl", "Wolf",
  "Cedar", "Bitter", "Deep", "Last"];
const NOUN = ["Pines", "Hollow", "Ridge", "Creek", "Thicket", "Glade", "Marsh", "Grove", "Timber", "Clearing", "Trail", "Bluff", "Copse", "Brook", "Wilds", "Barrens", "Canopy", "Den", "Lodge", "Falls",
  "Gulch", "Meadow", "Fen", "Woods", "Crossing", "Pass", "Briar", "Hearth", "Firepit", "Dell", "Thorns", "Burrow", "Shallows", "Cabins", "Stumps", "Lantern", "Rapids", "Moor", "Spruce", "Ashes"];

/** how hard a stage is: 0 at stage 1, 1 at stage 1,000, beyond that it keeps climbing slowly */
export function difficulty(n: number) {
  if (n <= DESIGNED_STAGES) return Math.pow((n - 1) / (DESIGNED_STAGES - 1), 0.85);
  return 1 + Math.min(0.8, (n - DESIGNED_STAGES) / 2500);
}

function conceptFor(n: number, local: number, wi: number): Concept {
  if (n <= DESIGNED_STAGES) {
    if (local === STAGES_PER_WORLD) return "finale";
    if (local % 10 === 0) return "showdown";
    return CYCLE[(local - 1 + wi * 5) % CYCLE.length];
  }
  if (n % 10 === 0) return "showdown";
  return CYCLE[Math.floor(hash(n, 31) * CYCLE.length)];
}

function mixFor(r: Rng, n: number, kind: PhaseKind, mods: Mod[]): { mix: ZType[]; weights: number[] } {
  const open = ZTYPES.filter((t) => ZOMBIES[t].unlockAt <= Math.max(1, n));
  // always shamblers; then a few of the others, the newest more often so new kinds show up
  const pool = shuffle(r, open.filter((t) => t !== "walker"));
  const take = Math.min(pool.length, 2 + Math.floor(r() * 3) + (kind === "hold" || kind === "defend" ? 1 : 0));
  const mix: ZType[] = ["walker", ...pool.slice(0, take)];
  const newest = open[open.length - 1];
  if (!mix.includes(newest) && r() < 0.6) mix.push(newest);
  if (mods.includes("swarm") && open.includes("mini") && !mix.includes("mini")) mix.push("mini");
  if (mods.includes("armored") && open.includes("armored") && !mix.includes("armored")) mix.push("armored");
  const weights = mix.map((t) => ZOMBIES[t].weight * (mods.includes("rush") && (t === "runner" || t === "leaper") ? 2.2 : 1) * (t === newest ? 1.4 : 1));
  return { mix, weights };
}

function countFor(kind: PhaseKind, d: number, r: Rng, local: number): number {
  const j = r();
  switch (kind) {
    case "hold": return 6 + Math.round(d * 5 + j * 2) + (local % 5 === 4 ? 1 : 0);
    case "purge": return Math.round((170 + d * 260 + j * 40) / 10) * 10;
    case "nests": return Math.min(6, 3 + Math.round(d * 2 + j));
    case "power": return 3;
    case "rescue": return Math.min(7, 3 + Math.round(d * 3 + j));
    case "supply": return 6 + Math.round(d * 6 + j * 2);
    case "defend": return 5 + Math.round(d * 4 + j * 1.5);
    case "beacon": return Math.min(5, 3 + Math.round(d * 1.4 + j * 0.8));
    case "elite": return Math.min(8, 3 + Math.round(d * 4 + j));
    case "boss": return 1;
    case "chop": return 12 + Math.round(d * 16 + j * 4);
    case "wreck": return 4 + Math.round(d * 8 + j * 2);
  }
}
export function goalText(p: Pick<Phase, "kind" | "count" | "obj">, boss: string): string {
  const c = p.count;
  switch (p.kind) {
    case "hold": return `Survive the night: ${c} waves — keep the fire burning`;
    case "purge": return `Take down ${c} creatures of the night`;
    case "nests": return `Burn ${c} Ashen cult totems`;
    case "power": return `Start ${c} old generators`;
    case "rescue": return `Find ${c} lost cubs and lead them to the campfire`;
    case "supply": return `Grab ${c} ranger supply drops`;
    case "defend": return `Guard the campfire for ${c} waves — keep it burning`;
    case "beacon": return `Light ${c} watch-fires — stand in each ring`;
    case "elite": return `Hunt down ${c} alpha beasts`;
    case "boss": return `Defeat ${boss}`;
    case "chop": return `Chop trees and bring ${c} logs to the campfire`;
    case "wreck": return `Wreck ${c} Ashen raider rides`;
  }
}
const SHORT: Record<PhaseKind, (c: number) => string> = {
  hold: (c) => `survive ${c} night waves`, purge: (c) => `take down ${c} creatures`, nests: (c) => `burn ${c} totems`, power: (c) => `start ${c} generators`,
  rescue: (c) => `rescue ${c} lost cubs`, supply: (c) => `grab ${c} supply drops`, defend: (c) => `guard the fire for ${c} waves`, beacon: (c) => `light ${c} watch-fires`,
  elite: (c) => `hunt ${c} alphas`, boss: () => "beat the boss", chop: (c) => `bring ${c} logs`, wreck: (c) => `wreck ${c} raider rides`,
};

const cache = new Map<number, StagePlan>();
export function stagePlan(n: number): StagePlan {
  n = Math.max(1, Math.floor(n));
  const hit = cache.get(n);
  if (hit) return hit;
  const remix = n > DESIGNED_STAGES;
  const wi = remix ? Math.floor(hash(n, 7) * WORLDS.length) : worldIndexOf(n);
  const w = WORLDS[wi];
  const local = remix ? ((n - DESIGNED_STAGES - 1) % STAGES_PER_WORLD) + 1 : n - wi * STAGES_PER_WORLD;
  const seed = Math.floor(hash(n, 1234, 99) * 1e9);
  const r = makeRng(seed);
  const d = difficulty(n);
  const concept = conceptFor(n, local, wi);

  // remix stages: another world's horde, a twist or two
  const skinW = remix ? WORLDS[(wi + 1 + Math.floor(hash(n, 13) * (WORLDS.length - 1))) % WORLDS.length] : w;
  const mods: Mod[] = [];
  if (remix) {
    const all: Mod[] = ["night", "fog", "giants", "rush", "elites", "swarm", "armored", "lowgrav"];
    const k = 1 + (hash(n, 17) < 0.45 ? 1 : 0);
    for (const m of shuffle(r, [...all]).slice(0, k)) mods.push(m);
  } else if (local > 5 && local % 7 === 3) mods.push(r() < 0.5 ? "fog" : "rush");

  // time of day and weather: the world's own most of the time, with its other hours for variety
  const hours: TimeOfDay[] = w.id === "moon" ? ["night"] : w.time === "night" ? ["night", "night", "dusk", "night", "golden"] : [w.time, w.time, ...(["golden", "dusk", "night", "day"] as TimeOfDay[]).filter((t) => t !== w.time)];
  let time = local === 1 ? w.time : hours[(local * 7 + wi * 3) % hours.length];
  if (mods.includes("night")) time = "night";
  let weather: Weather = w.weather;
  if (local > 1 && w.id !== "moon" && local % 4 === 2) weather = time === "night" ? (w.weather === "rain" ? "mist" : "fireflies") : w.weather === "clear" ? "leaves" : "clear";
  if (local % 9 === 5 && (w.id === "neon" || w.id === "metro" || w.id === "docks" || w.id === "bayou")) weather = "rain";
  if (mods.includes("fog")) weather = "mist";

  const kinds = PLANS[concept];
  const used = new Set<string>();
  const phases: Phase[] = kinds.map((kind, i) => {
    const pr = makeRng(seed + i * 7919);
    let name = pick(pr, NAMES[kind]);
    for (let t = 0; t < 4 && used.has(name); t++) name = pick(pr, NAMES[kind]);
    used.add(name);
    const count = countFor(kind, d, pr, local);
    const { mix, weights } = mixFor(pr, n, kind, mods);
    const night = NIGHT_KINDS.has(kind);
    const p: Phase = { kind, name: kind === "boss" ? `Showdown: ${w.boss.name}` : name, goal: "", count, mix, weights, night, nightNo: 0 };
    p.goal = goalText(p, w.boss.name);
    return p;
  });

  // number the nights through the whole journey (about three a stage)
  let nightK = 0;
  for (const p of phases) if (p.night) p.nightNo = (n - 1) * 3 + ++nightK;

  // the target: what the whole stage asks of you, from its first few distinct jobs
  const tally = new Map<PhaseKind, number>();
  for (const p of phases) tally.set(p.kind, (tally.get(p.kind) ?? 0) + p.count);
  const parts = [...tally.entries()].slice(0, 3).map(([k, c]) => SHORT[k](c));
  if (tally.has("boss") && !parts.some((x) => x.includes("boss"))) parts.push("beat the boss");
  const target = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`.replace(/^./, (c) => c.toUpperCase()) : parts[0];

  const ci = (n * 619) % (ADJ.length * NOUN.length);
  const codename = `${ADJ[ci % ADJ.length]} ${NOUN[Math.floor(ci / ADJ.length)]}`;
  const title = `${remix ? "Remix · " : ""}The ${codename}`;

  const giants = mods.includes("giants") ? 1.35 : 1;
  const plan: StagePlan = {
    n, local, world: w.id, skin: skinW.id, remix, title, codename, concept, target, brief: CONCEPT_BRIEF[concept],
    time, weather, seed, d, mods, phases,
    hpK: (1 + d * 4.2) * giants * (mods.includes("elites") ? 1.15 : 1),
    speedK: 1 + d * 0.32 + (mods.includes("rush") ? 0.15 : 0),
    dmgK: 1 + d * 1.5,
    countK: 1 + d * 1.1 + (mods.includes("swarm") ? 0.3 : 0),
  };
  cache.set(n, plan);
  if (cache.size > 60) cache.delete(cache.keys().next().value as number);
  return plan;
}
/** the world a stage looks like (remix stages use their own pick) */
export const stageWorld = (n: number) => WORLDS.find((w) => w.id === stagePlan(n).world) ?? WORLDS[0];
