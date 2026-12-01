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

export type PhaseKind = "hold" | "purge" | "nests" | "power" | "rescue" | "supply" | "defend" | "beacon" | "elite" | "boss";
export type Concept = "holdout" | "blackout" | "rescue" | "nestpurge" | "supply" | "signal" | "laststand" | "hunter" | "lockdown" | "evac" | "outbreak" | "siege" | "scavenger" | "showdown" | "finale";
export type Mod = "night" | "fog" | "giants" | "rush" | "elites" | "swarm" | "armored" | "lowgrav";
export interface Phase {
  kind: PhaseKind; name: string; goal: string;
  /** waves to survive, zombies to take down, nests, generators, survivors, crates, beacons or elites */
  count: number;
  mix: ZType[]; weights: number[];
  /** what the defend phase protects */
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
  holdout: "Holdout", blackout: "Blackout", rescue: "Rescue", nestpurge: "Nest Purge", supply: "Supply Run", signal: "Signal Fire",
  laststand: "Last Stand", hunter: "Hunter", lockdown: "Lockdown", evac: "Evac", outbreak: "Outbreak", siege: "Siege", scavenger: "Scavenger",
  showdown: "Showdown", finale: "World Finale",
};
const CONCEPT_BRIEF: Record<Concept, string> = {
  holdout: "Wave after wave is coming. Don't give an inch.",
  blackout: "The power's out and the dark is full of them. Get the generators running.",
  rescue: "Survivors are trapped out there. Bring every one of them home.",
  nestpurge: "The nests keep pumping out more. Burn them to the ground.",
  supply: "We're out of everything. Grab the supply crates before they do.",
  signal: "Light the beacons so the choppers can find us.",
  laststand: "The radio is our only way out. Nothing touches it.",
  hunter: "Their leaders are out tonight. Hunt them down one by one.",
  lockdown: "Lock the zone down: power, signal, nests — in that order.",
  evac: "Walk the survivors to the flare and keep the evac alive.",
  outbreak: "It's spreading. Nests everywhere. Stamp it out.",
  siege: "They're throwing everything at the walls. Hold, hold, hold.",
  scavenger: "Supplies, power, then hold on until morning.",
  showdown: "Something big is coming. Get ready.",
  finale: "This is it — the whole world's horde and its king.",
};
export const PHASE_LABEL: Record<PhaseKind, string> = {
  hold: "Survive", purge: "Purge", nests: "Nests", power: "Power", rescue: "Rescue", supply: "Supplies", defend: "Defend", beacon: "Beacons", elite: "Elites", boss: "Boss",
};
const PLANS: Record<Concept, PhaseKind[]> = {
  holdout: ["hold", "purge", "hold", "elite", "purge", "hold"],
  blackout: ["hold", "power", "purge", "power", "hold", "defend"],
  rescue: ["hold", "rescue", "purge", "rescue", "hold", "rescue"],
  nestpurge: ["purge", "nests", "hold", "nests", "elite", "nests"],
  supply: ["hold", "supply", "purge", "supply", "defend", "hold"],
  signal: ["beacon", "hold", "beacon", "purge", "beacon", "hold"],
  laststand: ["defend", "hold", "defend", "purge", "hold", "defend"],
  hunter: ["elite", "purge", "elite", "hold", "elite", "purge"],
  lockdown: ["power", "beacon", "hold", "nests", "purge", "hold"],
  evac: ["rescue", "defend", "hold", "rescue", "purge", "defend"],
  outbreak: ["nests", "hold", "purge", "nests", "hold", "nests"],
  siege: ["hold", "defend", "purge", "beacon", "hold", "elite"],
  scavenger: ["supply", "hold", "power", "supply", "purge", "hold"],
  showdown: ["hold", "nests", "elite", "purge", "defend", "hold", "boss"],
  finale: ["hold", "power", "nests", "elite", "purge", "defend", "boss"],
};
const CYCLE: Concept[] = ["holdout", "blackout", "rescue", "nestpurge", "supply", "signal", "laststand", "hunter", "lockdown", "evac", "outbreak", "siege", "scavenger"];

const NAMES: Record<PhaseKind, string[]> = {
  hold: ["Hold the Line", "Dig In", "Stand Firm", "No Retreat", "Night Shift", "The Long Wait", "Wall of Lead", "Last Light", "Brace Yourself", "Not One Step"],
  purge: ["Clean Sweep", "Cull the Herd", "Body Count", "Take Out the Trash", "Mow Them Down", "Spring Cleaning", "Thin the Herd", "Pest Control"],
  nests: ["Burn the Nests", "Nest Breakers", "Root Them Out", "Hive Busters", "Pop the Pods", "Scorched Earth"],
  power: ["Lights On", "Jump Start", "Restore Power", "Spark Plugs", "Flip the Switch", "Power Surge"],
  rescue: ["Get Them Out", "Search & Rescue", "No One Left Behind", "Safe Passage", "Bring Them Home", "Escort Duty"],
  supply: ["Supply Run", "Scavenger Hunt", "Grab & Go", "Loot the Wreckage", "Care Packages", "Stock Up"],
  defend: ["Guard Duty", "Hold the Fort", "Keep It Alive", "Shield Wall", "Protect & Survive", "Iron Curtain"],
  beacon: ["Signal Fires", "Flare Up", "Call for Help", "Light the Beacons", "Mayday", "Beacon Run"],
  elite: ["Big Game", "Most Wanted", "Head Hunters", "Trophy Hunt", "Bounty Board", "The Usual Suspects"],
  boss: ["Showdown"],
};
const ADJ = ["Iron", "Midnight", "Crimson", "Silent", "Broken", "Rusty", "Neon", "Hollow", "Frozen", "Burning", "Last", "Rotten", "Golden", "Wild", "Black", "Lucky",
  "Savage", "Bitter", "Thunder", "Ghost", "Atomic", "Velvet", "Static", "Copper", "Feral", "Grim", "Toxic", "Shattered", "Howling", "Cold", "Electric", "Lonely",
  "Steel", "Scarlet", "Muddy", "Blind", "Brave", "Sleepless", "Scrap", "Dead"];
const NOUN = ["Lantern", "Mallet", "Harvest", "Crowbar", "Anthem", "Bulldog", "Horizon", "Anchor", "Picnic", "Siren", "Shovel", "Jukebox", "Tombstone", "Chainsaw", "Kettle", "Rooster",
  "Comet", "Pitchfork", "Lullaby", "Billboard", "Furnace", "Gravy", "Hornet", "Lighthouse", "Meatball", "Notebook", "Orchard", "Padlock", "Quarry", "Raincoat", "Sawmill", "Teacup",
  "Umbrella", "Vulture", "Wrench", "Yardstick", "Zeppelin", "Bonfire", "Doorbell", "Fishhook"];
const OBJ_NAME = { van: "Radio Van", bus: "Evac Bus", barricade: "Barricade" } as const;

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
    case "hold": return 8 + Math.round(d * 5 + j * 2) + (local % 5 === 4 ? 1 : 0);
    case "purge": return Math.round((190 + d * 280 + j * 40) / 10) * 10;
    case "nests": return Math.min(6, 3 + Math.round(d * 2 + j));
    case "power": return Math.min(5, 3 + Math.round(d * 1.5 + j * 0.8));
    case "rescue": return Math.min(7, 3 + Math.round(d * 3 + j));
    case "supply": return 7 + Math.round(d * 6 + j * 2);
    case "defend": return 6 + Math.round(d * 4 + j * 1.5);
    case "beacon": return Math.min(5, 3 + Math.round(d * 1.4 + j * 0.8));
    case "elite": return Math.min(8, 3 + Math.round(d * 4 + j));
    case "boss": return 1;
  }
}
export function goalText(p: Pick<Phase, "kind" | "count" | "obj">, boss: string): string {
  const c = p.count;
  switch (p.kind) {
    case "hold": return `Survive ${c} waves`;
    case "purge": return `Take down ${c} zombies`;
    case "nests": return `Destroy ${c} zombie nests`;
    case "power": return `Power ${c} generators — stand by each one until it roars`;
    case "rescue": return `Free ${c} survivors and walk them to the evac flare`;
    case "supply": return `Grab ${c} supply crates`;
    case "defend": return `Keep the ${OBJ_NAME[p.obj ?? "van"]} alive for ${c} waves`;
    case "beacon": return `Light ${c} signal beacons — stand in each ring`;
    case "elite": return `Hunt down ${c} elite zombies`;
    case "boss": return `Defeat ${boss}`;
  }
}
const SHORT: Record<PhaseKind, (c: number) => string> = {
  hold: (c) => `survive ${c} waves`, purge: (c) => `take down ${c} zombies`, nests: (c) => `burn ${c} nests`, power: (c) => `power ${c} generators`,
  rescue: (c) => `rescue ${c} survivors`, supply: (c) => `grab ${c} supply crates`, defend: (c) => `guard the line for ${c} waves`, beacon: (c) => `light ${c} beacons`,
  elite: (c) => `hunt ${c} elites`, boss: () => "beat the boss",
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
    const obj = kind === "defend" ? (["van", "bus", "barricade"] as const)[(n + i) % 3] : undefined;
    const p: Phase = { kind, name: kind === "boss" ? `Showdown: ${w.boss.name}` : name, goal: "", count, mix, weights, obj };
    p.goal = goalText(p, w.boss.name);
    return p;
  });

  // the target: what the whole stage asks of you, from its first few distinct jobs
  const tally = new Map<PhaseKind, number>();
  for (const p of phases) tally.set(p.kind, (tally.get(p.kind) ?? 0) + p.count);
  const parts = [...tally.entries()].slice(0, 3).map(([k, c]) => SHORT[k](c));
  if (tally.has("boss") && !parts.some((x) => x.includes("boss"))) parts.push("beat the boss");
  const target = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`.replace(/^./, (c) => c.toUpperCase()) : parts[0];

  const ci = (n * 619) % (ADJ.length * NOUN.length);
  const codename = `${ADJ[ci % ADJ.length]} ${NOUN[Math.floor(ci / ADJ.length)]}`;
  const title = `${remix ? "Remix · " : ""}Operation ${codename}`;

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
