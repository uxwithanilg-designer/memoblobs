// Getaway Gunner's runs. Every stage is one long getaway down one road, planned here from its number alone (the same
// for every player): a codename ("Operation Red Viper"), a concept with its target (get the gold truck through, free the
// hostages, wreck the whole gang, take down their lieutenants, shoot the sky clear, hold the road, beat the boss), and
// ten to thirteen sections of road, each with its own goal, its own stretch of country (open flats, a canyon, a long
// bridge, a tunnel, a town, a forest, a city, the coast, farms, a gang camp) and a time of day: a run starts in the
// morning and can end at night. A checkpoint between sections saves your place. Every fifth run ends with a boss.
// Stages get tougher all the way: more of the gang at once, tougher rides, armour plates, longer sections.
// 60 runs per world, 1200 designed; then remix runs blend two worlds, two twists and a fresh mix, forever.
import { chance, clamp, hash, makeRng, pick, shuffle, type Rng } from "./util";
import { WORLDS, STAGES_PER_WORLD, DESIGNED_STAGES, type SetKind, type TimeOfDay, type Weather, type WorldId, type World } from "./worlds";
import type { BossKind, VehicleKind } from "./cars";

export type SectionKind = "wreck" | "escort" | "hunt" | "air" | "loot" | "rescue" | "hold" | "boss";
export type Concept = "getaway" | "convoy" | "heist" | "rescue" | "manhunt" | "airraid" | "siege" | "showdown";
export type Mod = "night" | "fog" | "swarm" | "armored" | "storm" | "bounty" | "rush";

export interface SectionPlan {
  kind: SectionKind; name: string; set: SetKind; world: WorldId; time: TimeOfDay;
  /** vehicles to wreck, metres to cover, lieutenants, aircraft, crates, hostages… */
  count: number;
  /** how many of the gang ride at once, and how tough this stretch is (0..1) */
  pack: number; d: number;
}
export interface StagePlan {
  n: number; world: WorldId; blend: WorldId | null; local: number; remix: boolean; seed: number;
  title: string; concept: Concept; target: string;
  sections: SectionPlan[];
  difficulty: number; mods: Mod[]; weather: Weather;
  boss: { kind: BossKind; name: string; color: string } | null;
  foes: VehicleKind[];
}

export const SECTION_LABEL: Record<SectionKind, string> = { wreck: "Wreck the gang", escort: "Escort the convoy", hunt: "Take down the lieutenants", air: "Clear the sky", loot: "Grab the loot", rescue: "Free the hostages", hold: "Hold the road", boss: "Beat the boss" };
export const CONCEPT_LABEL: Record<Concept, string> = { getaway: "Getaway", convoy: "Convoy", heist: "Heist", rescue: "Rescue", manhunt: "Manhunt", airraid: "Air Raid", siege: "Siege", showdown: "Showdown" };
export const MOD_LABEL: Record<Mod, string> = { night: "Night run", fog: "Thick fog", swarm: "Swarm: more of the gang", armored: "Armoured: steel plates everywhere", storm: "Storm", bounty: "Bounty: double coins", rush: "Rush: faster chasers" };

const ADJ = ["Red", "Iron", "Silver", "Thunder", "Burning", "Midnight", "Copper", "Wild", "Golden", "Crimson", "Steel", "Black", "Rolling", "Broken", "Lucky", "Howling", "Scarlet", "Neon", "Desert", "Stone", "Savage", "Electric", "Ghost", "Rusty", "Blazing", "Frozen", "Mad", "Hollow", "Rapid", "Final"];
const NOUN = ["Viper", "Coyote", "Thunder", "Mustang", "Rattler", "Falcon", "Jackal", "Cobra", "Tornado", "Bullet", "Hammer", "Wolf", "Comet", "Stampede", "Dragon", "Lightning", "Badger", "Scorpion", "Hornet", "Phoenix", "Avalanche", "Raven", "Bison", "Panther", "Rocket", "Blizzard", "Shark", "Rhino", "Python", "Outlaw"];
const PLACE = ["Rattlesnake", "Copper", "Eagle", "Lone Pine", "Raven", "Dead Man's", "Coyote", "Silver", "Old Mill", "Thunder", "Wolf", "Crystal", "Dragon", "Lucky Strike", "Devil's", "Broken Spoke", "Blue Hole", "High Noon", "Sundown", "Bandit", "Gold Rush", "Sidewinder", "Twin Peaks", "Hangman's", "Lost Hope", "Crow's", "Iron Horse", "Red Rock", "Bear", "Mirage"];
const SET_WORD: Record<SetKind, string[]> = {
  open: ["Flats", "Highway", "Straight", "Plains", "Run"], canyon: ["Canyon", "Gorge", "Pass", "Gulch"], bridge: ["Bridge", "Viaduct", "Crossing", "Span"],
  tunnel: ["Tunnel", "Underpass", "Mountain Tunnel"], town: ["Main Street", "Town", "Junction", "Crossroads"], forest: ["Woods", "Forest Road", "Pines", "Grove"],
  city: ["Avenue", "Boulevard", "Downtown", "Expressway"], coast: ["Bay", "Cliff Road", "Beach Road", "Point"], farm: ["Farm Road", "Fields", "Barn Lane", "Orchard"], camp: ["Camp", "Outpost", "Scrapyard", "Stronghold"],
};
const CONCEPT_TARGET: Record<Concept, (w: World, boss: string | null) => string> = {
  getaway: (w) => `Wreck the ${w.gang.name} that chase you down the road`,
  convoy: () => "Get the gold convoy through in one piece",
  heist: (w) => `Steal the ${w.gang.name}' loot off their trucks`,
  rescue: (w) => `Free the hostages from the ${w.gang.name}' cage trucks`,
  manhunt: (w) => `Hunt down the ${w.gang.name}' lieutenants`,
  airraid: (w) => `Shoot the ${w.gang.name}' air force out of the sky`,
  siege: () => "Hold the road against everything the gang throws at you",
  showdown: (w, b) => `Bring down ${b ?? "the boss"}, leader of the ${w.gang.name}`,
};
/** the sections each concept leans on (the rest of the run is a mix) */
const LEAN: Record<Concept, SectionKind[]> = {
  getaway: ["wreck", "wreck", "hold"], convoy: ["escort", "escort", "wreck"], heist: ["loot", "loot", "wreck"], rescue: ["rescue", "rescue", "wreck"],
  manhunt: ["hunt", "hunt", "wreck"], airraid: ["air", "air", "wreck"], siege: ["hold", "hold", "wreck"], showdown: ["wreck", "hunt", "hold"],
};
const ALL: SectionKind[] = ["wreck", "escort", "hunt", "air", "loot", "rescue", "hold"];

/** a section's count for its toughness `d` */
function countFor(kind: SectionKind, d: number, mods: Mod[]) {
  const swarm = mods.includes("swarm") ? 1.3 : 1;
  // sized so a section takes about three to six minutes of play (a run of ten to thirteen: half an hour and more)
  switch (kind) {
    case "wreck": return Math.round((34 + d * 30) * swarm);
    case "escort": return Math.round(6000 + d * 4000);
    case "hunt": return 3 + Math.round(d * 4);
    case "air": return Math.round((20 + d * 20) * swarm);
    case "loot": return 16 + Math.round(d * 12);
    case "rescue": return 10 + Math.round(d * 12);
    case "hold": return Math.round(6600 + d * 4200);
    case "boss": return 1;
  }
}

export function stagePlan(n: number): StagePlan {
  n = Math.max(1, Math.floor(n));
  if (n <= DESIGNED_STAGES) {
    const r = makeRng(Math.floor(hash(n, 7331) * 4294967296));
    const wi = Math.floor((n - 1) / STAGES_PER_WORLD), local = ((n - 1) % STAGES_PER_WORLD) + 1;
    const breather = local % 6 === 0 && local !== STAGES_PER_WORLD ? -0.14 : 0;
    const d = clamp(0.05 + 0.62 * ((local - 1) / (STAGES_PER_WORLD - 1)) + 0.016 * wi + breather + (r() - 0.5) * 0.05, 0.03, 0.97);
    const mods: Mod[] = [];
    if (local > 3 && chance(r, 0.25)) mods.push(pick(r, ["night", "fog", "swarm", "armored", "storm", "bounty", "rush"] as Mod[]));
    return build(r, n, WORLDS[wi], null, local, d, mods, false);
  }
  // remix runs: two worlds take turns section by section, two twists, a fresh mix
  const k = n - DESIGNED_STAGES;
  const r = makeRng(Math.floor(hash(n, 9001) * 4294967296));
  const a = (k * 7 + Math.floor(k / 20)) % WORLDS.length;
  let b = (a + 3 + (k % 11)) % WORLDS.length; if (b === a) b = (b + 1) % WORLDS.length;
  const d = clamp(0.72 + ((k % 40) / 40) * 0.25 + (r() - 0.5) * 0.06, 0.6, 0.99);
  const mods = shuffle(r, ["night", "fog", "swarm", "armored", "storm", "bounty", "rush"] as Mod[]).slice(0, 2);
  return build(r, n, WORLDS[a], WORLDS[b], ((k - 1) % STAGES_PER_WORLD) + 1, d, mods, true);
}

function build(r: Rng, n: number, w: World, w2: World | null, local: number, d: number, mods: Mod[], remix: boolean): StagePlan {
  const bossStage = local % 5 === 0 || (remix && local % 4 === 0);
  const finale = local === STAGES_PER_WORLD && !remix;
  const concept: Concept = bossStage ? "showdown" : pick(r, ["getaway", "convoy", "heist", "rescue", "manhunt", "airraid", "siege", "getaway"] as Concept[]);
  const boss = bossStage ? { ...w.boss, name: finale ? `${w.boss.name} Unleashed` : w.boss.name } : null;
  const N = clamp(10 + Math.round(d * 2) + (finale ? 1 : 0), 10, 13);
  // the run's sections: the concept's favourites spread through it, the rest a shuffled mix, and the finale last
  const kinds: SectionKind[] = [];
  const lean = LEAN[concept];
  for (let i = 0; i < N - 1; i++) kinds.push(i % 3 === 1 ? lean[Math.floor(i / 3) % lean.length] : pick(r, i % 3 === 0 ? lean : ALL));
  kinds[0] = concept === "convoy" ? "escort" : "wreck"; // a run always opens with the gang on your tail
  kinds.push(bossStage ? "boss" : lean[0]);
  // no section twice in a row (but the finale)
  for (let i = 1; i < N - 1; i++) if (kinds[i] === kinds[i - 1]) kinds[i] = ALL[(ALL.indexOf(kinds[i]) + 1 + Math.floor(r() * 3)) % ALL.length];
  // the country: a different stretch each time, a bridge or a tunnel every few sections
  const sets = shuffle(r, [...w.sets, ...(w2?.sets ?? [])]);
  // the clock: morning to night across the run (or the world's own order)
  const t0 = Math.floor(r() * w.times.length);
  const times: TimeOfDay[] = [];
  for (let i = 0; i < N; i++) times.push(mods.includes("night") ? "night" : w.times[(t0 + Math.floor((i * 3) / N)) % w.times.length]);
  const used = new Set<string>();
  const sections: SectionPlan[] = kinds.map((kind, i) => {
    const sw = w2 && i % 2 === 1 ? w2 : w;
    const set = kind === "boss" ? "camp" : sets[i % sets.length];
    let name = "";
    for (let t = 0; t < 6 && (!name || used.has(name)); t++) name = `${pick(r, PLACE)} ${pick(r, SET_WORD[set])}`;
    used.add(name);
    // each section a little tougher than the last
    const sd = clamp(0.35 + d * 0.65 + (i / N) * 0.14, 0, 1);
    const pack = Math.round(clamp(3 + sd * 5 + (mods.includes("swarm") ? 2 : 0), 3, 10));
    return { kind, name, set, world: sw.id, time: times[i], count: countFor(kind, sd, mods), pack, d: sd };
  });
  const foes = [...new Set([...w.foes.slice(0, 4 + Math.round(d * 5)), ...(w2 ? w2.foes.slice(0, 5) : [])])];
  const weather: Weather = mods.includes("storm") ? (w.weather.includes("snow") ? "snow" : "rain") : pick(r, w.weather);
  const title = `Operation ${pick(r, ADJ)} ${pick(r, NOUN)}`;
  return {
    n, world: w.id, blend: w2?.id ?? null, local, remix, seed: Math.floor(r() * 1e9),
    title, concept, target: CONCEPT_TARGET[concept](w, boss?.name ?? null),
    sections, difficulty: d, mods, weather, boss, foes,
  };
}

/** the line under a section's name: what to do and how far along you are */
export function sectionGoal(s: SectionPlan) {
  switch (s.kind) {
    case "wreck": return `Wreck ${s.count} of the gang`;
    case "escort": return `Keep the convoy alive for ${(s.count / 1000).toFixed(1)} km`;
    case "hunt": return `Take down ${s.count} lieutenants`;
    case "air": return `Shoot down ${s.count} drones and gyros`;
    case "loot": return `Grab ${s.count} loot crates off their trucks`;
    case "rescue": return `Free ${s.count} hostages`;
    case "hold": return `Hold the road for ${(s.count / 1000).toFixed(1)} km`;
    case "boss": return "Destroy the weak points, then the boss";
  }
}
