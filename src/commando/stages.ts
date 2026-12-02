// Cubeland Commando — the stages. 1,000 designed stages (twenty regions × fifty), each a named mission with its own
// concept and target, built from eight or nine phases: hold out against waves, smash a body count, seal the Rift
// portals, light purifier totems to cleanse the Blight, free villagers and walk them to the bell, mine glowing ore,
// keep the village standing, light the lanterns, escort the minecart down the rails, defuse the TNT the Boomcaps
// planted, hunt named champions — and every tenth stage a boss. A stage is long (half an hour and more) and gets
// tougher stage by stage. After stage 1,000 the remix stages never end: each mixes one region's valley with another's
// Legion, a time of day, the weather and a twist or two, so it never feels like a repeat. Everything is seeded: a stage
// is the same for every player.
import { DESIGNED_STAGES, STAGES_PER_WORLD, WORLDS, worldIndexOf, type TimeOfDay, type Weather, type WorldId } from "./worlds";
import { MOBS, MOB_TYPES, type MobType } from "./mobs";
import { hash, makeRng, pick, shuffle, type Rng } from "./util";

export type PhaseKind = "waves" | "smash" | "rifts" | "cleanse" | "rescue" | "ore" | "village" | "beacon" | "cart" | "tnt" | "champ" | "boss";
export type Concept = "holdout" | "riftbreak" | "homestead" | "purify" | "minerun" | "rescue" | "demolition" | "convoy" | "lanterns" | "hunt" | "siege" | "outbreak" | "scavenger" | "showdown" | "finale";
export type Mod = "night" | "fog" | "giants" | "rush" | "champs" | "swarm" | "armored" | "lowgrav" | "blight";
export interface Phase {
  kind: PhaseKind; name: string; goal: string;
  /** waves to survive, mobs to take down, rifts, totems, villagers, ore, lanterns, rails, TNT or champions */
  count: number;
  mix: MobType[]; weights: number[];
}
export interface StagePlan {
  n: number; local: number; world: WorldId; skin: WorldId; remix: boolean;
  title: string; codename: string; concept: Concept; target: string; brief: string;
  time: TimeOfDay; weather: Weather; seed: number; d: number; mods: Mod[];
  phases: Phase[];
  hpK: number; speedK: number; dmgK: number; countK: number; blightK: number;
}

export const CONCEPT_LABEL: Record<Concept, string> = {
  holdout: "Holdout", riftbreak: "Rift Break", homestead: "Homestead", purify: "Purify", minerun: "Mine Run", rescue: "Rescue",
  demolition: "Demolition", convoy: "Convoy", lanterns: "Lanterns", hunt: "Champion Hunt", siege: "Siege", outbreak: "Outbreak",
  scavenger: "Scavenger", showdown: "Showdown", finale: "Region Finale",
};
const CONCEPT_BRIEF: Record<Concept, string> = {
  holdout: "The Legion's coming over every hill. Don't give an inch.",
  riftbreak: "The Rift has torn open right here. Shoot the portals shut.",
  homestead: "The village is all that's left in this valley. Keep it standing.",
  purify: "The Blight is eating the land. Light the totems and take it back.",
  minerun: "The mines are full of ore — and full of mobs. Dig fast.",
  rescue: "Villagers are caged out there. Bring every one of them home.",
  demolition: "The Boomcaps planted TNT everywhere. Defuse it before it blows.",
  convoy: "The minecart has to reach the depot. Keep it rolling.",
  lanterns: "Light the lanterns so the valley can see the dawn again.",
  hunt: "Champions are leading the Legion tonight. Hunt them down.",
  siege: "They're throwing everything at the village. Hold, hold, hold.",
  outbreak: "Rifts and Blight everywhere. Stamp it all out.",
  scavenger: "Ore, totems, the cart — then hold on until morning.",
  showdown: "Something huge is climbing out of the Rift. Get ready.",
  finale: "The whole region's Legion — and its king.",
};
export const PHASE_LABEL: Record<PhaseKind, string> = {
  waves: "Hold out", smash: "Smash", rifts: "Rifts", cleanse: "Cleanse", rescue: "Rescue", ore: "Mine", village: "Village",
  beacon: "Lanterns", cart: "Minecart", tnt: "TNT", champ: "Champions", boss: "Boss",
};
const PLANS: Record<Concept, PhaseKind[]> = {
  holdout: ["waves", "smash", "waves", "champ", "cleanse", "smash", "waves", "village"],
  riftbreak: ["rifts", "waves", "rifts", "smash", "cleanse", "rifts", "champ", "waves"],
  homestead: ["village", "waves", "rescue", "smash", "village", "cleanse", "waves", "village"],
  purify: ["cleanse", "smash", "cleanse", "rifts", "waves", "cleanse", "champ", "cleanse"],
  minerun: ["ore", "waves", "cart", "smash", "ore", "tnt", "waves", "cart"],
  rescue: ["rescue", "waves", "rescue", "smash", "rescue", "village", "waves", "rescue"],
  demolition: ["tnt", "smash", "tnt", "waves", "rifts", "tnt", "champ", "waves"],
  convoy: ["cart", "waves", "cart", "rifts", "cart", "smash", "cleanse", "cart"],
  lanterns: ["beacon", "waves", "beacon", "cleanse", "beacon", "smash", "champ", "waves"],
  hunt: ["champ", "smash", "champ", "waves", "champ", "rifts", "champ", "smash"],
  siege: ["village", "rifts", "waves", "tnt", "village", "champ", "waves", "village"],
  outbreak: ["rifts", "cleanse", "smash", "rifts", "cleanse", "waves", "rifts", "champ"],
  scavenger: ["ore", "cleanse", "waves", "ore", "cart", "smash", "beacon", "waves"],
  showdown: ["waves", "rifts", "champ", "cleanse", "village", "smash", "waves", "boss"],
  finale: ["waves", "cleanse", "rifts", "champ", "tnt", "village", "smash", "cart", "boss"],
};
const CYCLE: Concept[] = ["holdout", "riftbreak", "homestead", "purify", "minerun", "rescue", "demolition", "convoy", "lanterns", "hunt", "siege", "outbreak", "scavenger"];

const NAMES: Record<PhaseKind, string[]> = {
  waves: ["Hold the Hill", "Dig In", "Stand Firm", "No Retreat", "Night Watch", "The Long Wait", "Wall of Lead", "Last Light", "Brace Yourself", "Not One Block"],
  smash: ["Clean Sweep", "Mob Smash", "Body Count", "Pest Control", "Mow Them Down", "Spring Cleaning", "Thin the Legion", "Block Party"],
  rifts: ["Seal the Rifts", "Portal Breakers", "Shut the Doors", "Crack the Crystals", "Close the Gaps", "Rift Busters"],
  cleanse: ["Light the Totems", "Green Again", "Purify the Land", "Root Out the Blight", "Bloom Back", "Clean Earth"],
  rescue: ["Get Them Out", "Search & Rescue", "No One Left Behind", "Safe Passage", "Bring Them Home", "Open the Cages"],
  ore: ["Strike the Vein", "Ore Rush", "Gem Grab", "Pick & Run", "Glow Diggers", "Deep Haul"],
  village: ["Guard the Village", "Hold the Homes", "Keep the Lights On", "Shield Wall", "Protect & Survive", "Hearth & Home"],
  beacon: ["Lantern Run", "Light the Way", "Flare Up", "Bright Night", "Beacon Call", "Glow Up"],
  cart: ["Down the Rails", "Ride the Line", "Cart Escort", "Full Steam", "Track Guard", "Last Stop"],
  tnt: ["Defuse the TNT", "Cut the Fuses", "Bomb Squad", "Short Fuse", "Snip Snip", "Hot Potato"],
  champ: ["Big Game", "Most Wanted", "Champion Hunt", "Trophy Hunt", "Bounty Board", "The Usual Suspects"],
  boss: ["Showdown"],
};
const ADJ = ["Emerald", "Obsidian", "Golden", "Copper", "Amber", "Mossy", "Crimson", "Cobalt", "Diamond", "Iron", "Granite", "Sunny", "Frosty", "Thunder", "Shadow", "Glowing",
  "Crystal", "Ruby", "Silver", "Lucky", "Brave", "Wild", "Ancient", "Hidden", "Burning", "Silent", "Rolling", "Lost", "Rapid", "Mighty", "Clever", "Bold",
  "Velvet", "Starry", "Misty", "Stormy", "Rusty", "Hollow", "Sparkling", "Jade"];
const NOUN = ["Pickaxe", "Lantern", "Anvil", "Furnace", "Orchard", "Bucket", "Compass", "Beacon", "Minecart", "Shovel", "Bridge", "Harvest", "Quarry", "Meadow", "Hammer", "Kettle",
  "Banner", "Shield", "Torch", "Barrel", "Ladder", "Saddle", "Bell", "Fountain", "Windmill", "Acorn", "Pumpkin", "Melon", "Carrot", "Feather", "Cobble", "Haystack",
  "Chimney", "Signpost", "Ember", "Geode", "Totem", "Crown", "Drum", "Comet"];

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

function mixFor(r: Rng, n: number, kind: PhaseKind, mods: Mod[]): { mix: MobType[]; weights: number[] } {
  const open = MOB_TYPES.filter((t) => MOBS[t].unlockAt <= Math.max(1, n));
  // always Mosslings; then a few of the others, the newest more often so new kinds show up
  const pool = shuffle(r, open.filter((t) => t !== "moss"));
  const take = Math.min(pool.length, 2 + Math.floor(r() * 3) + (kind === "waves" || kind === "village" ? 1 : 0));
  const mix: MobType[] = ["moss", ...pool.slice(0, take)];
  const newest = open[open.length - 1];
  if (!mix.includes(newest) && r() < 0.6) mix.push(newest);
  if (kind === "tnt" && open.includes("boomcap") && !mix.includes("boomcap")) mix.push("boomcap");
  if (kind === "cleanse" && open.includes("hexer") && !mix.includes("hexer")) mix.push("hexer");
  if (mods.includes("swarm") && open.includes("mite") && !mix.includes("mite")) mix.push("mite");
  if (mods.includes("armored") && open.includes("shell") && !mix.includes("shell")) mix.push("shell");
  const weights = mix.map((t) => MOBS[t].weight * (mods.includes("rush") && (t === "skitter" || t === "mite") ? 2.2 : 1) * (t === newest ? 1.4 : 1));
  return { mix, weights };
}

function countFor(kind: PhaseKind, d: number, r: Rng, local: number): number {
  const j = r();
  switch (kind) {
    case "waves": return 5 + Math.round(d * 4 + j * 1.6) + (local % 5 === 4 ? 1 : 0);
    case "smash": return Math.round((140 + d * 220 + j * 30) / 10) * 10;
    case "rifts": return Math.min(6, 3 + Math.round(d * 2 + j));
    case "cleanse": return Math.min(5, 3 + Math.round(d * 1.5 + j * 0.8));
    case "rescue": return Math.min(8, 4 + Math.round(d * 3 + j));
    case "ore": return 7 + Math.round(d * 5 + j * 2);
    case "village": return 5 + Math.round(d * 3.5 + j * 1.5);
    case "beacon": return Math.min(5, 3 + Math.round(d * 1.4 + j * 0.8));
    case "cart": return Math.min(4, 2 + Math.round(d * 1.6 + j * 0.6));
    case "tnt": return Math.min(10, 6 + Math.round(d * 3 + j));
    case "champ": return Math.min(7, 3 + Math.round(d * 3.5 + j));
    case "boss": return 1;
  }
}
export function goalText(p: Pick<Phase, "kind" | "count">, boss: string): string {
  const c = p.count;
  switch (p.kind) {
    case "waves": return `Survive ${c} waves`;
    case "smash": return `Take down ${c} mobs`;
    case "rifts": return `Seal ${c} Rift portals — shoot their crystals`;
    case "cleanse": return `Light ${c} purifier totems — stand by each one`;
    case "rescue": return `Free ${c} villagers and walk them to the bell`;
    case "ore": return `Mine ${c} glowing ore crystals`;
    case "village": return `Keep the village standing for ${c} waves`;
    case "beacon": return `Light ${c} lanterns — stand in each ring`;
    case "cart": return `Escort the minecart down ${c} rails — stay close`;
    case "tnt": return `Defuse ${c} TNT blocks before they blow`;
    case "champ": return `Hunt down ${c} champions`;
    case "boss": return `Defeat ${boss}`;
  }
}
const SHORT: Record<PhaseKind, (c: number) => string> = {
  waves: (c) => `survive ${c} waves`, smash: (c) => `smash ${c} mobs`, rifts: (c) => `seal ${c} rifts`, cleanse: (c) => `light ${c} totems`,
  rescue: (c) => `rescue ${c} villagers`, ore: (c) => `mine ${c} ore`, village: (c) => `guard the village for ${c} waves`, beacon: (c) => `light ${c} lanterns`,
  cart: (c) => `escort the cart ${c} rails`, tnt: (c) => `defuse ${c} TNT`, champ: (c) => `hunt ${c} champions`, boss: () => "beat the boss",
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
  const seed = Math.floor(hash(n, 4321, 77) * 1e9);
  const r = makeRng(seed);
  const d = difficulty(n);
  const concept = conceptFor(n, local, wi);

  // remix stages: another region's Legion, a twist or two
  const skinW = remix ? WORLDS[(wi + 1 + Math.floor(hash(n, 13) * (WORLDS.length - 1))) % WORLDS.length] : w;
  const mods: Mod[] = [];
  if (remix) {
    const all: Mod[] = ["night", "fog", "giants", "rush", "champs", "swarm", "armored", "lowgrav", "blight"];
    const k = 1 + (hash(n, 17) < 0.45 ? 1 : 0);
    for (const m of shuffle(r, [...all]).slice(0, k)) mods.push(m);
  } else if (local > 5 && local % 7 === 3) mods.push(r() < 0.5 ? "fog" : "rush");
  else if (local > 8 && local % 11 === 6) mods.push("blight");

  // time of day and weather: the region's own most of the time, with its other hours for variety
  const hours: TimeOfDay[] = w.id === "caverns" ? ["night"] : w.time === "night" ? ["night", "night", "dusk", "night", "golden"] : [w.time, w.time, ...(["golden", "dusk", "night", "day"] as TimeOfDay[]).filter((t) => t !== w.time)];
  let time = local === 1 ? w.time : hours[(local * 7 + wi * 3) % hours.length];
  if (mods.includes("night")) time = "night";
  let weather: Weather = w.weather;
  if (local > 1 && w.id !== "caverns" && local % 4 === 2) weather = time === "night" ? (w.weather === "rain" ? "mist" : "fireflies") : w.weather === "clear" ? "leaves" : "clear";
  if (local % 9 === 5 && (w.id === "jungle" || w.id === "swamp" || w.id === "cove" || w.id === "birch" || w.id === "meadow")) weather = "rain";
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
    const p: Phase = { kind, name: kind === "boss" ? `Showdown: ${w.boss.name}` : name, goal: "", count, mix, weights };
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
  const title = `${remix ? "Remix · " : ""}Mission ${codename}`;

  const giants = mods.includes("giants") ? 1.35 : 1;
  const plan: StagePlan = {
    n, local, world: w.id, skin: skinW.id, remix, title, codename, concept, target, brief: CONCEPT_BRIEF[concept],
    time, weather, seed, d, mods, phases,
    hpK: (1 + d * 4.2) * giants * (mods.includes("champs") ? 1.15 : 1),
    speedK: 1 + d * 0.32 + (mods.includes("rush") ? 0.15 : 0),
    dmgK: 1 + d * 1.5,
    countK: 1 + d * 1.1 + (mods.includes("swarm") ? 0.3 : 0),
    blightK: (0.7 + d * 1.2) * (mods.includes("blight") ? 1.8 : 1),
  };
  cache.set(n, plan);
  if (cache.size > 60) cache.delete(cache.keys().next().value as number);
  return plan;
}
/** the region a stage looks like (remix stages use their own pick) */
export const stageWorld = (n: number) => WORLDS.find((w) => w.id === stagePlan(n).world) ?? WORLDS[0];
