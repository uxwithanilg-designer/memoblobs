// Blockfire Raiders' stages: 1,200 designed raids (20 worlds × 60) and then endless remixes. Stage n always plans the
// same way (seeded). Every raid has a concept with one headline target ("Rescue 9 survivors and seal the rift",
// "Burn 22 nests", "Slay the Molten Colossus"…), and the map is a chain of zones from the camp to the rift, each a
// walled arena sealed by an energy gate with a target of its own:
//   purge   — beat every wave that pours in
//   nests   — destroy the monster nests (they hatch monsters until they fall)
//   defend  — keep the beacon core alive until it finishes charging
//   rescue  — break the captives out of their cages (and keep them alive while you do)
//   relics  — find the power cells hidden around the zone (some inside buildings — blast your way in)
//   elite   — take down a champion: a giant, armoured monster with its escort
//   hold    — stand in the capture ring until it's yours (monsters inside slow you down)
// and the last zone is the rift itself (close it: break its anchors while it pours out monsters) or, on boss stages,
// the world's boss. The stage is done only when every zone's target is done and the rift is sealed or the boss is down.
// Difficulty climbs through each world (a breather every sixth stage) and from world to world: more zones (8 → 10),
// bigger maps, more and tougher monsters, longer holds, more nests and captives. After stage 1,200 the remixes mix two
// worlds, a concept and two twists, never repeating the last pairing.
import { DESIGNED_STAGES, STAGES_PER_WORLD, WORLDS, type BossBase, type FoeKind, type Site, type TimeOfDay, type Weather, type WorldId } from "./worlds";
import { chance, clamp, hash, makeRng, pick, shuffle, type Rng } from "./util";

export type Mod = "night" | "fog" | "swarm" | "elite" | "storm" | "bounty" | "lowgrav";
export type Objective = "purge" | "nests" | "defend" | "rescue" | "relics" | "elite" | "hold" | "rift" | "boss";
export type Concept = "purge" | "rescue" | "siege" | "relic" | "hunt" | "nest" | "gauntlet" | "boss";
export interface ZonePlan {
  site: Site; name: string; obj: Objective;
  /** waves (purge), nests, captives, power cells, champions; seconds for defend and hold */
  count: number;
  /** monsters per wave (or the pressure while a timed target runs) */
  pack: number;
}
export interface StagePlan {
  n: number; local: number; worldIndex: number; world: WorldId; blend: WorldId | null; remix: boolean; seed: number;
  title: string; concept: Concept; target: string; subtitle: string;
  time: TimeOfDay; weather: Weather; difficulty: number;
  size: number; zones: ZonePlan[];
  foes: { kind: FoeKind; w: number }[];
  boss: { base: BossBase; name: string; color: string } | null;
  mods: Mod[]; finale: boolean;
}

const WORDS: Record<WorldId, [string[], string[]]> = {
  greenwood: [["Clover", "Hollow", "Oakheart", "Briar", "Thistle", "Maple", "Willow", "Hedge", "Fern", "Acorn"], ["Watch", "Stand", "Line", "March", "Frontier", "Crossing", "Outpost", "Guard", "Wall", "Dawn"]],
  dunes: [["Scorpion", "Sphinx", "Mirage", "Sandstorm", "Cobra", "Pharaoh", "Dune", "Sun", "Ankh", "Scarab"], ["Raid", "Strike", "Tomb", "Run", "Fury", "Storm", "Breach", "Siege", "Gate", "Blade"]],
  harbor: [["Skull", "Cutlass", "Kraken", "Ghost", "Barnacle", "Anchor", "Black", "Tide", "Galleon", "Powder"], ["Tide", "Raid", "Storm", "Broadside", "Run", "Reef", "Wake", "Fleet", "Cove", "Keel"]],
  glacier: [["Frost", "Avalanche", "Polar", "Icebreaker", "Blizzard", "Glacier", "Winter", "Snowfall", "Aurora", "Rime"], ["Keep", "Hammer", "Wall", "Storm", "Fang", "Siege", "Front", "Peak", "Spear", "Watch"]],
  wildwood: [["Viper", "Jaguar", "Vine", "Emerald", "Canopy", "Serpent", "Thorn", "Idol", "Venom", "Root"], ["Strike", "Hunt", "Trail", "Purge", "Fang", "Web", "Raid", "Path", "Burn", "Shrine"]],
  magma: [["Inferno", "Cinder", "Magma", "Obsidian", "Ember", "Molten", "Ash", "Furnace", "Blaze", "Slag"], ["Forge", "Hammer", "Breach", "Core", "Fury", "Works", "Pit", "Anvil", "Front", "Storm"]],
  fungal: [["Spore", "Glowcap", "Murk", "Toadstool", "Puffball", "Lumen", "Mycel", "Moss", "Gloom", "Truffle"], ["Purge", "Burn", "Sweep", "Hollow", "Raid", "Cleanse", "Delve", "Pit", "Ring", "Rot"]],
  nightfall: [["Midnight", "Grave", "Raven", "Phantom", "Wraith", "Crypt", "Moonlit", "Hollow", "Dread", "Shade"], ["Vigil", "Watch", "Hunt", "Exorcism", "Bell", "Lantern", "Purge", "Night", "Stake", "Toll"]],
  prism: [["Prism", "Shard", "Geode", "Quartz", "Echo", "Opal", "Crystal", "Lumen", "Facet", "Glint"], ["Delve", "Break", "Spark", "Vault", "Resonance", "Fracture", "Depth", "Shatter", "Core", "Pulse"]],
  blossom: [["Sakura", "Lantern", "Koi", "Jade", "Crane", "Lotus", "Bamboo", "Silk", "Plum", "Ronin"], ["Blade", "Gate", "Oath", "Path", "Storm", "Vow", "Shrine", "Petal", "Strike", "Bell"]],
  redrock: [["Rattlesnake", "Sundown", "Mustang", "Coyote", "Tumbleweed", "Copper", "Deadeye", "Dust", "Red", "Six-Gun"], ["Showdown", "Gulch", "Ride", "Posse", "Draw", "Run", "Mesa", "Bounty", "Stampede", "Trail"]],
  frostfang: [["Wolf", "Raven", "Rune", "Iron", "Thunder", "Storm", "Axe", "Frost", "Grim", "Mead"], ["Shield", "Saga", "Raid", "Wall", "Oath", "Horn", "Fjord", "Hammer", "Fire", "Feast"]],
  abyss: [["Trident", "Abyss", "Pearl", "Tide", "Coral", "Nautilus", "Siren", "Deep", "Azure", "Kelp"], ["Dive", "Surge", "Rising", "Current", "Breaker", "Depth", "Wave", "Storm", "Trench", "Tide"]],
  sugar: [["Gumdrop", "Lollipop", "Toffee", "Sprinkle", "Bonbon", "Fudge", "Marshmallow", "Taffy", "Jellybean", "Candy"], ["Rush", "Panic", "Smash", "Blitz", "Party", "Sweep", "Crunch", "Fizz", "Storm", "Pop"]],
  gearworks: [["Cog", "Piston", "Rivet", "Steam", "Brass", "Boiler", "Spring", "Gear", "Copper", "Clockwork"], ["Override", "Shutdown", "Breaker", "Jam", "Reset", "Grind", "Works", "Lockdown", "Sabotage", "Switch"]],
  lunar: [["Lunar", "Crater", "Orbit", "Comet", "Eclipse", "Nova", "Apollo", "Silver", "Tranquil", "Star"], ["Drop", "Sweep", "Contact", "Quarantine", "Landing", "Signal", "Hive", "Shield", "Beacon", "Purge"]],
  skyhold: [["Gale", "Zephyr", "Halo", "Cloud", "Thunder", "Sky", "Storm", "Feather", "Aether", "Dawn"], ["Bastion", "Ascent", "Wing", "Spire", "Gale", "Strike", "Crown", "Bolt", "Rampart", "Climb"]],
  dragonspine: [["Dragon", "Tiger", "Crimson", "Phoenix", "Ember", "Jade", "Mist", "Iron", "Thunder", "Scale"], ["Claw", "Ascent", "Fury", "Fang", "Peak", "Flame", "Talon", "Gate", "Roar", "Pass"]],
  neonpunk: [["Glitch", "Neon", "Chrome", "Pixel", "Turbo", "Synth", "Laser", "Volt", "Static", "Cyber"], ["Override", "Reboot", "Blackout", "Hack", "Surge", "Crash", "Firewall", "Patch", "Grid", "Ping"]],
  throne: [["Shadow", "Eclipse", "Obsidian", "Crown", "Dusk", "Void", "Last", "Ruin", "Abyss", "Final"], ["Throne", "Siege", "Crusade", "Assault", "Reckoning", "Dawn", "Stand", "March", "Fall", "Light"]],
};
/** how each kind of place is named */
const SITE_NAME: Record<Site, string[]> = {
  village: ["{a} Village", "Old {a} Town", "{a} Square"], farm: ["{a} Farm", "{a} Barns", "{a} Fields"], ruins: ["{a} Ruins", "Fallen {a}", "{a} Remains"],
  quarry: ["{a} Quarry", "{a} Pit", "{a} Cut"], temple: ["Temple of {a}", "{a} Shrine", "{a} Sanctum"], pyramid: ["Pyramid of {a}", "{a} Tomb", "{a} Steps"],
  oasis: ["{a} Oasis", "{a} Springs", "{a} Pools"], market: ["{a} Bazaar", "{a} Market", "{a} Row"], harbor: ["{a} Docks", "{a} Harbor", "{a} Pier"],
  wreck: ["Wreck of the {a}", "{a} Shipwreck", "The Sunken {a}"], mine: ["{a} Mine", "{a} Shafts", "{a} Tunnels"], fort: ["Fort {a}", "{a} Keep", "{a} Walls"],
  graveyard: ["{a} Graveyard", "{a} Crypts", "{a} Barrows"], manor: ["{a} Manor", "{a} House", "{a} Hall"], statues: ["{a} Colossi", "Hall of {a}", "{a} Plaza"],
  orchard: ["{a} Orchard", "{a} Grove", "{a} Woods"], camp: ["{a} Camp", "{a} Outpost", "{a} Bivouac"], pagoda: ["{a} Pagoda", "{a} Tower", "{a} Shrine"],
  saloon: ["{a} Saloon", "{a} Main Street", "{a} Bank"], longhouse: ["{a} Longhouse", "{a} Hall", "{a} Stead"],
};
export const MOD_LABEL: Record<Mod, string> = {
  night: "Night raid", fog: "Thick fog", swarm: "Swarm: more monsters", elite: "Champions in the waves", storm: "Storm",
  bounty: "Bounty: double coins", lowgrav: "Low gravity",
};
export const OBJ_LABEL: Record<Objective, string> = {
  purge: "Purge the waves", nests: "Destroy the nests", defend: "Defend the beacon", rescue: "Rescue the captives",
  relics: "Find the power cells", elite: "Defeat the champion", hold: "Capture the ring", rift: "Seal the rift", boss: "Slay the boss",
};
export const CONCEPT_LABEL: Record<Concept, string> = {
  purge: "Purge the Outbreak", rescue: "Rescue Run", siege: "Break the Siege", relic: "Power Cell Hunt",
  hunt: "Champion Hunt", nest: "Burn the Nests", gauntlet: "The Gauntlet", boss: "Boss Raid",
};
/** which zone targets each concept leans on */
const CONCEPT_OBJ: Record<Concept, [Objective, number][]> = {
  purge: [["purge", 4], ["nests", 1.5], ["elite", 1], ["hold", 1]],
  rescue: [["rescue", 4], ["purge", 1.2], ["defend", 1], ["relics", 0.8]],
  siege: [["defend", 3], ["hold", 3], ["purge", 1.5]],
  relic: [["relics", 4], ["purge", 1], ["nests", 1], ["rescue", 0.8]],
  hunt: [["elite", 3.5], ["purge", 1.5], ["nests", 1], ["hold", 0.8]],
  nest: [["nests", 4], ["purge", 1.2], ["defend", 0.8], ["relics", 0.8]],
  gauntlet: [["purge", 1], ["nests", 1], ["defend", 1], ["rescue", 1], ["relics", 1], ["elite", 1], ["hold", 1]],
  boss: [["purge", 1.5], ["nests", 1], ["elite", 1], ["defend", 1], ["rescue", 1], ["relics", 1], ["hold", 1]],
};

/** how many of the world's monster kinds are out by this local stage (a new one every few stages) */
const kindsAt = (local: number) => (local < 4 ? 2 : local < 9 ? 3 : local < 15 ? 4 : 5);

export function stagePlan(n: number): StagePlan {
  if (n <= DESIGNED_STAGES) {
    const r = makeRng(Math.floor(hash(n, 4242) * 4294967296));
    const wi = Math.floor((n - 1) / STAGES_PER_WORLD), local = ((n - 1) % STAGES_PER_WORLD) + 1;
    const breather = local % 6 === 0 && local !== STAGES_PER_WORLD ? -0.16 : 0;
    const d = clamp(0.06 + 0.6 * ((local - 1) / (STAGES_PER_WORLD - 1)) + 0.018 * wi + breather + (r() - 0.5) * 0.05, 0.04, 0.97);
    const mods: Mod[] = [];
    if (local > 4 && chance(r, 0.22)) mods.push(pick(r, ["night", "fog", "swarm", "elite", "storm", "bounty"] as Mod[]));
    if (WORLDS[wi].id === "lunar") mods.push("lowgrav");
    return build(r, n, WORLDS[wi].id, null, local, wi, d, mods, false);
  }
  // remixes: two worlds, a concept and two twists, seeded so they never repeat the last pairing
  const k = n - DESIGNED_STAGES;
  const r = makeRng(Math.floor(hash(n, 9001) * 4294967296));
  const a = (k * 7 + Math.floor(k / 20)) % WORLDS.length;
  let b = (a + 3 + (k % 11)) % WORLDS.length; if (b === a) b = (b + 1) % WORLDS.length;
  const d = clamp(0.72 + ((k % 40) / 40) * 0.25 + (r() - 0.5) * 0.06, 0.6, 0.99);
  const mods = shuffle(r, ["night", "fog", "swarm", "elite", "storm", "bounty"] as Mod[]).slice(0, 2);
  if (WORLDS[a].id === "lunar" || WORLDS[b].id === "lunar") mods.push("lowgrav");
  return build(r, n, WORLDS[a].id, WORLDS[b].id, ((k - 1) % STAGES_PER_WORLD) + 1, a, d, mods, true);
}

function build(r: Rng, n: number, world: WorldId, blend: WorldId | null, local: number, wi: number, d: number, mods: Mod[], remix: boolean): StagePlan {
  const w = WORLDS.find((x) => x.id === world)!;
  const w2 = blend ? WORLDS.find((x) => x.id === blend)! : null;
  const finale = local === STAGES_PER_WORLD && !remix;
  const bossStage = local % 5 === 0 || remix && local % 4 === 0;
  // the concept: a boss raid every fifth stage, otherwise rotating through the others (never the same twice running)
  const ROT: Concept[] = ["purge", "rescue", "nest", "siege", "relic", "hunt", "gauntlet"];
  const concept: Concept = bossStage ? "boss" : ROT[(n * 5 + Math.floor(n / 7)) % ROT.length];
  const words = WORDS[w2 && chance(r, 0.5) ? w2.id : world];
  const title = `Operation ${pick(r, words[0])} ${pick(r, words[1])}`;
  let time: TimeOfDay = pick(r, w.times);
  if (mods.includes("night")) time = "night";
  let weather: Weather = pick(r, w.weather);
  if (mods.includes("storm")) weather = w.id === "glacier" || w.id === "frostfang" ? "snow" : w.id === "magma" || w.id === "throne" ? "embers" : "rain";
  // the map: bigger and with more zones as you go
  const zoneN = clamp(8 + Math.round(d * 2) + (finale ? 1 : 0), 8, 10);
  const size = Math.round(clamp(128 + d * 22 + (zoneN - 8) * 5 + (finale ? 4 : 0) + (r() - 0.5) * 6, 128, 160) / 4) * 4;
  const sites = shuffle(r, [...w.sites, ...(w2 ? w2.sites : [])]);
  const weights = CONCEPT_OBJ[concept];
  const swarm = mods.includes("swarm") ? 1.3 : 1;
  const zones: ZonePlan[] = [];
  const used = new Set<string>();
  let last: Objective | null = null;
  for (let i = 0; i < zoneN; i++) {
    const site = sites[i % sites.length];
    let name = "";
    for (let t = 0; t < 6 && (!name || used.has(name)); t++) name = pick(r, SITE_NAME[site]).replace("{a}", pick(r, (w2 && i % 2 ? WORDS[w2.id] : words)[0]));
    used.add(name);
    let obj: Objective;
    if (i === zoneN - 1) obj = bossStage ? "boss" : "rift";
    else if (i === 0) obj = "purge";
    else {
      // weighted, never the same target twice in a row
      let total = 0; for (const [o, k] of weights) if (o !== last) total += k;
      let x = r() * total; obj = weights[0][0];
      for (const [o, k] of weights) { if (o === last) continue; x -= k; if (x <= 0) { obj = o; break; } }
    }
    last = obj;
    // how much there is to do: never less than a solid raid (easy stages are easy to fight, not short), later zones a bit more
    const dz = clamp(0.4 + d * 0.6 + (i / zoneN) * 0.12, 0, 1);
    const count = obj === "purge" ? 5 + Math.round(dz * 2) + (i === 0 ? -1 : 0)
      : obj === "nests" ? 4 + Math.round(dz * 2)
      : obj === "defend" ? Math.round(150 + dz * 60)
      : obj === "rescue" ? 5 + Math.round(dz * 2)
      : obj === "relics" ? 8 + Math.round(dz * 3)
      : obj === "elite" ? 1 + (dz > 0.4 ? 1 : 0) + (dz > 0.8 ? 1 : 0)
      : obj === "hold" ? Math.round(120 + dz * 50)
      : obj === "rift" ? 4 + Math.round(dz * 2)
      : 1;
    const pack = Math.round((14 + dz * 12) * swarm);
    zones.push({ site, name, obj, count: Math.max(1, count), pack });
  }
  // the monsters: the world's kinds unlocked so far (first ones commonest), plus the second world's in remixes
  const kinds = new Map<FoeKind, number>();
  const take = (list: FoeKind[], m: number) => list.slice(0, m).forEach((k, i) => kinds.set(k, Math.max(kinds.get(k) ?? 0, i === 0 ? 3 : i === 1 ? 2.2 : 1.4)));
  take(w.foes, remix ? 5 : kindsAt(local));
  if (w2) take(w2.foes, 4);
  const foes = [...kinds].map(([kind, wgt]) => ({ kind, w: wgt }));
  const boss = bossStage ? (w2 && chance(r, 0.5) ? w2.boss : w.boss) : null;
  // the headline target
  const sum = (o: Objective) => zones.filter((z) => z.obj === o).reduce((s, z) => s + z.count, 0);
  const end = boss ? `slay ${boss.name}` : "seal the rift";
  const target =
    concept === "rescue" ? `Rescue ${sum("rescue")} survivors and ${end}`
      : concept === "nest" ? `Burn ${sum("nests")} nests and ${end}`
        : concept === "relic" ? `Recover ${sum("relics")} power cells and ${end}`
          : concept === "hunt" ? `Defeat ${sum("elite")} champions and ${end}`
            : concept === "siege" ? `Hold ${zones.filter((z) => z.obj === "defend" || z.obj === "hold").length} strongpoints and ${end}`
              : concept === "purge" ? `Purge ${zoneN - 1} zones and ${end}`
                : concept === "boss" ? `Fight through ${zoneN - 1} zones and ${end}`
                  : `Clear every zone and ${end}`;
  const subtitle = `${zoneN} zones · ${CONCEPT_LABEL[concept]}`;
  return {
    n, local, worldIndex: wi, world, blend, remix, seed: (n * 7919 + 4243) >>> 0, title, concept,
    target: target.charAt(0).toUpperCase() + target.slice(1), subtitle,
    time, weather, difficulty: d, size, zones, foes, boss, mods, finale,
  };
}
