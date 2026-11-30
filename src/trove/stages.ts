// Treasure Smash's stages: 1,200 designed dig sites (20 worlds × 60) and then endless remixes. Stage n always plans the
// same way (seeded): its world, time of day and weather, its codename and its zones (a village, a pyramid, a quarry, a
// graveyard… each with a name of its own), how much gold and how many diamonds are hidden, how strong your treasure
// scanner is there, which guardians roam it and how many, and its twists. Difficulty climbs through each world (a
// breather every sixth stage) and from world to world: sites grow from about 86 to 120 blocks across, the hoard grows
// from ~45 to ~125 pieces, the scanner reaches less far and recharges slower, and more of the hoard sits in hard rock
// and iron. Every tenth stage the Vault Warden guards the Grand Diamond Chest. After stage 1,200 the remixes mix two
// worlds and two twists, never the same pairing twice in a row.
import { DESIGNED_STAGES, STAGES_PER_WORLD, WORLDS, type Site, type TimeOfDay, type Weather, type WorldId } from "./worlds";
import { chance, clamp, hash, makeRng, pick, shuffle } from "./util";

export type Mod = "night" | "fog" | "goldrush" | "swarm" | "deep" | "storm" | "lowgrav";
export type GuardKind = "scarab" | "bat" | "skelly" | "mimic" | "crab" | "golem";
export interface Zone { site: Site; name: string }

export interface StagePlan {
  n: number; local: number; worldIndex: number; world: WorldId; blend: WorldId | null; remix: boolean; seed: number;
  title: string; subtitle: string; time: TimeOfDay; weather: Weather; difficulty: number;
  size: number; zones: Zone[]; gold: number; diamonds: number; maps: number;
  scan: { radius: number; cooldown: number };
  guards: { kind: GuardKind; w: number }[]; guardCount: number; urns: number;
  warden: boolean; wardenName: string; mods: Mod[]; finale: boolean;
}

const WORDS: Record<WorldId, [string[], string[]]> = {
  meadow: [["Clover", "Honey", "Willow", "Daisy", "Buttercup", "Oakley", "Brook", "Sunny", "Thistle", "Maple"], ["Hollow", "Farm", "Glen", "Crossing", "Green", "Hill", "Mill", "Field", "Ridge", "Dell"]],
  sands: [["Pharaoh", "Scarab", "Sphinx", "Amber", "Golden", "Mirage", "Cobra", "Sun", "Lotus", "Anubis"], ["Tomb", "Dunes", "Oasis", "Necropolis", "Valley", "Gate", "Sands", "Wells", "Basin", "Sanctum"]],
  bay: [["Skull", "Cutlass", "Parrot", "Barnacle", "Driftwood", "Kraken", "Jolly", "Lantern", "Coral", "Galleon"], ["Cove", "Bay", "Docks", "Wreck", "Lagoon", "Point", "Hideout", "Shoals", "Harbor", "Beach"]],
  frost: [["Frostbite", "Icicle", "Glacier", "Polar", "Snowcap", "Aurora", "Winter", "Blizzard", "Silver", "Chill"], ["Mine", "Pass", "Camp", "Shaft", "Peak", "Hollow", "Gorge", "Lodge", "Summit", "Drift"]],
  jungle: [["Jaguar", "Emerald", "Serpent", "Idol", "Canopy", "Monkey", "Vine", "Parrot", "Thunder", "Orchid"], ["Temple", "Ruins", "Falls", "Shrine", "Steps", "Altar", "River", "Grove", "Pyramid", "Lagoon"]],
  volcano: [["Magma", "Cinder", "Obsidian", "Inferno", "Basalt", "Ember", "Molten", "Scorch", "Ash", "Blaze"], ["Forge", "Crater", "Keep", "Pits", "Furnace", "Citadel", "Rift", "Works", "Bastion", "Caldera"]],
  grotto: [["Toadstool", "Spore", "Glimmer", "Puffcap", "Moss", "Velvet", "Firefly", "Murk", "Lumen", "Fungi"], ["Grotto", "Hollow", "Caves", "Ring", "Glade", "Burrow", "Den", "Pools", "Warren", "Depths"]],
  haunt: [["Grim", "Raven", "Moonlit", "Wisp", "Crypt", "Shadow", "Ghoul", "Pumpkin", "Midnight", "Hollow"], ["Manor", "Yard", "Crypt", "Chapel", "Woods", "Lane", "Estate", "Gate", "Bog", "Hill"]],
  crystal: [["Amethyst", "Prism", "Geode", "Quartz", "Opal", "Shard", "Echo", "Glint", "Lumen", "Sapphire"], ["Caverns", "Mine", "Vault", "Depths", "Chasm", "Seam", "Hall", "Grotto", "Well", "Nexus"]],
  sakura: [["Sakura", "Koi", "Lotus", "Jade", "Lantern", "Willow", "Bamboo", "Plum", "Silk", "Crane"], ["Garden", "Pagoda", "Pond", "Temple", "Bridge", "Court", "Terrace", "Gate", "Grove", "Shrine"]],
  canyon: [["Rattlesnake", "Dusty", "Gold Rush", "Tumbleweed", "Sundown", "Mustang", "Copper", "Coyote", "Red Rock", "Lucky"], ["Gulch", "Mine", "Canyon", "Junction", "Mesa", "Creek", "Ridge", "Outpost", "Flats", "Bluff"]],
  fjord: [["Raven", "Rune", "Frost", "Thunder", "Iron", "Wolf", "Storm", "Axe", "Mead", "Skald"], ["Fjord", "Hall", "Harbor", "Holm", "Stead", "Cairn", "Fell", "Haven", "Barrow", "Strand"]],
  atlantis: [["Poseidon", "Trident", "Pearl", "Tide", "Siren", "Coral", "Azure", "Abyss", "Nautilus", "Marble"], ["Ruins", "Temple", "Agora", "Steps", "Lagoon", "Colonnade", "Palace", "Deep", "Shrine", "Arch"]],
  candy: [["Gumdrop", "Lollipop", "Toffee", "Sprinkle", "Bonbon", "Fudge", "Marshmallow", "Cocoa", "Taffy", "Jellybean"], ["Lane", "Castle", "Hills", "Fair", "Square", "Palace", "Village", "Bay", "Tower", "Meadow"]],
  clock: [["Cog", "Brass", "Piston", "Steam", "Rivet", "Spring", "Copper", "Gear", "Boiler", "Tick-Tock"], ["Works", "Foundry", "Yard", "Vault", "Tower", "Mill", "Depot", "Hall", "Line", "Exchange"]],
  moon: [["Lunar", "Crater", "Apollo", "Silver", "Orbit", "Tranquil", "Comet", "Nova", "Eclipse", "Star"], ["Base", "Basin", "Rim", "Station", "Outpost", "Sea", "Ridge", "Labs", "Pad", "Dome"]],
  sky: [["Cloud", "Halo", "Zephyr", "Sky", "Feather", "Gale", "Aether", "Sun", "Starlight", "Dawn"], ["Castle", "Gardens", "Keep", "Court", "Spire", "Isle", "Bridge", "Terrace", "Throne", "Bastion"]],
  dragon: [["Dragon", "Tiger", "Crimson", "Jade", "Cloud", "Phoenix", "Thunder", "Mist", "Iron", "Lotus"], ["Peak", "Monastery", "Gate", "Hoard", "Cliff", "Shrine", "Pass", "Temple", "Steps", "Lair"]],
  neon: [["Pixel", "Laser", "Chrome", "Turbo", "Neon", "Glitch", "Synth", "Volt", "Midnight", "Arcade"], ["Market", "Alley", "Plaza", "Tower", "Strip", "Block", "Arcade", "Mall", "Heights", "Hub"]],
  citadel: [["El Dorado", "Golden", "Sun King", "Gilded", "Radiant", "Royal", "Midas", "Aurum", "Shining", "Crown"], ["Citadel", "Treasury", "Palace", "Plaza", "Gate", "Throne", "Vaults", "Terraces", "Sanctum", "Avenue"]],
};
const WARDENS: Record<WorldId, string> = {
  meadow: "the Scarecrow Warden", sands: "the Sphinx Warden", bay: "Captain Barnacle", frost: "the Ice Warden", jungle: "the Idol Warden",
  volcano: "the Magma Warden", grotto: "the Toadstool Warden", haunt: "the Headless Warden", crystal: "the Prism Warden", sakura: "the Lantern Warden",
  canyon: "the Outlaw Warden", fjord: "the Rune Warden", atlantis: "the Trident Warden", candy: "the Gumdrop Warden", clock: "the Clockwork Warden",
  moon: "the Crater Warden", sky: "the Cloud Warden", dragon: "the Dragon Warden", neon: "the Glitch Warden", citadel: "the Golden Warden",
};
/** how each kind of place is named */
const SITE_NAME: Record<Site, string[]> = {
  village: ["{a} Village", "Old {a} Town", "{a} Hamlet"], farm: ["{a} Farm", "{a} Barns", "{a} Fields"], ruins: ["{a} Ruins", "Fallen {a}", "{a} Remains"],
  quarry: ["{a} Quarry", "{a} Pit", "{a} Dig"], temple: ["Temple of {a}", "{a} Shrine", "{a} Sanctum"], pyramid: ["Pyramid of {a}", "{a} Tomb", "{a} Pyramid"],
  oasis: ["{a} Oasis", "{a} Springs", "{a} Pools"], market: ["{a} Bazaar", "{a} Market", "{a} Stalls"], harbor: ["{a} Docks", "{a} Harbor", "{a} Pier"],
  wreck: ["Wreck of the {a}", "{a} Shipwreck", "The Sunken {a}"], mine: ["{a} Mine", "{a} Shafts", "{a} Tunnels"], fort: ["Fort {a}", "{a} Keep", "{a} Walls"],
  graveyard: ["{a} Graveyard", "{a} Crypts", "{a} Tombstones"], manor: ["{a} Manor", "{a} House", "{a} Hall"], statues: ["{a} Statue Garden", "Hall of {a}", "{a} Colossi"],
  orchard: ["{a} Orchard", "{a} Grove", "{a} Woods"], camp: ["{a} Dig Camp", "{a} Outpost", "{a} Excavation"], pagoda: ["{a} Pagoda", "{a} Tower", "{a} Shrine"],
  saloon: ["{a} Saloon", "{a} Main Street", "{a} Bank"], longhouse: ["{a} Longhouse", "{a} Hall", "{a} Stead"],
};

const UNLOCK: [GuardKind, number][] = [["scarab", 1], ["bat", 3], ["skelly", 5], ["mimic", 8], ["crab", 12], ["golem", 16]];
export const MOD_LABEL: Record<Mod, string> = {
  night: "Night dig — follow your headlamp", fog: "Thick fog", goldrush: "Gold rush: double coins", swarm: "Guardian swarm",
  deep: "Deep dig: the hoard is buried deeper", storm: "Storm", lowgrav: "Low gravity",
};

export function stagePlan(n: number): StagePlan {
  n = Math.max(1, Math.floor(n));
  if (n <= DESIGNED_STAGES) {
    const wi = Math.floor((n - 1) / STAGES_PER_WORLD), local = ((n - 1) % STAGES_PER_WORLD) + 1;
    const r = makeRng(n * 1031 + 7);
    const breather = local % 6 === 0 ? -0.07 : 0;
    const d = clamp(0.06 + 0.62 * ((local - 1) / (STAGES_PER_WORLD - 1)) + 0.016 * wi + breather + (r() - 0.5) * 0.05, 0.04, 0.97);
    const mods: Mod[] = [];
    if (wi >= 1 && local > 3 && chance(r, 0.16)) mods.push(pick(r, ["night", "fog", "goldrush", "swarm", "deep", "storm"] as Mod[]));
    if (WORLDS[wi].id === "moon") mods.push("lowgrav");
    return build(n, WORLDS[wi].id, null, local, wi, d, mods, false);
  }
  // endless remixes: the world steps by 7 (of 20) and shifts every 20, so two in a row never share a world
  const k = n - DESIGNED_STAGES, NW = WORLDS.length;
  const a = (k * 7 + Math.floor(k / NW) * 3) % NW;
  const b = (a + 1 + Math.floor(hash(n, 9) * (NW - 1))) % NW;
  const r = makeRng(n * 48271 + 3);
  const d = clamp(0.74 + 0.2 * (0.5 + 0.5 * Math.sin(k * 0.41)) + (r() - 0.5) * 0.06, 0.62, 0.99);
  const all: Mod[] = ["night", "fog", "goldrush", "swarm", "deep", "storm"];
  const mods: Mod[] = [];
  if (r() < 0.75) mods.push(all[Math.floor(r() * all.length)]);
  if (r() < 0.3) { const m = all[Math.floor(r() * all.length)]; if (!mods.includes(m)) mods.push(m); }
  if (WORLDS[a].id === "moon") mods.push("lowgrav");
  return build(n, WORLDS[a].id, WORLDS[b].id, ((k - 1) % STAGES_PER_WORLD) + 1, a, d, mods, true);
}

function build(n: number, world: WorldId, blend: WorldId | null, local: number, wi: number, d: number, mods: Mod[], remix: boolean): StagePlan {
  const r = makeRng(n * 2246822519 + 41);
  const w = WORLDS.find((x) => x.id === world)!;
  const w2 = blend ? WORLDS.find((x) => x.id === blend)! : null;
  const finale = local === STAGES_PER_WORLD && !remix;
  const words = WORDS[w2 && chance(r, 0.5) ? w2.id : world];
  const title = `${pick(r, words[0])} ${pick(r, words[1])}`;
  let time: TimeOfDay = pick(r, w.times);
  if (mods.includes("night")) time = "night";
  let weather: Weather = pick(r, w.weather);
  if (mods.includes("storm")) weather = w.id === "frost" || w.id === "fjord" ? "snow" : w.id === "volcano" ? "ash" : "rain";
  // the site: bigger as you go; more zones on bigger sites
  const size = Math.round(clamp(86 + d * 36 + (finale ? 8 : 0) + (r() - 0.5) * 6, 84, 124) / 4) * 4;
  const zoneN = size < 84 ? 4 : size < 104 ? 6 : 9;
  const sites = shuffle(r, [...w.sites, ...(w2 ? w2.sites : [])]);
  const zones: Zone[] = [];
  const usedNames = new Set<string>();
  for (let i = 0; i < zoneN; i++) {
    const site = sites[i % sites.length];
    let name = "";
    for (let t = 0; t < 6 && (!name || usedNames.has(name)); t++) name = pick(r, SITE_NAME[site]).replace("{a}", pick(r, (w2 && i % 2 ? WORDS[w2.id] : words)[0]));
    usedNames.add(name);
    zones.push({ site, name });
  }
  // the hoard
  const gold = Math.round(40 + d * 48 + (size - 86) * 0.2 + (finale ? 10 : 0));
  const diamonds = Math.round(11 + d * 19 + (finale ? 4 : 0));
  // the scanner: reaches less far and recharges slower on harder sites
  const scan = { radius: Math.round(16 - d * 7), cooldown: Math.round(7 + d * 9) };
  // guardians: kinds unlocked so far (globally), more of them and tougher later
  const pool = UNLOCK.filter(([, at]) => n >= at).map(([k]) => k);
  const guards = pool.map((kind, i) => ({ kind, w: kind === "scarab" ? 3 : i === pool.length - 1 ? 2 : 1.4 }));
  const guardCount = Math.round((zoneN * (3 + d * 6)) * (mods.includes("swarm") ? 1.6 : 1));
  const urns = Math.round(zoneN * (0.4 + d * 0.8));
  const warden = local % 10 === 0 || remix && local % 7 === 0;
  const zonesWord = `${zoneN} zones`;
  const subtitle = `${zonesWord} · ${gold} gold · ${diamonds} diamonds`;
  return {
    n, local, worldIndex: wi, world, blend, remix, seed: (n * 7919 + 101) >>> 0, title, subtitle, time, weather, difficulty: d,
    size, zones, gold, diamonds, maps: 3, scan, guards, guardCount, urns, warden, wardenName: WARDENS[world], mods, finale,
  };
}

/** the tools you have by stage n (you find each one on the stage it unlocks, and keep it) */
export const TOOL_UNLOCK: Record<"pistol" | "smg" | "shotgun" | "rocket" | "laser" | "cluster" | "mega", number> = {
  pistol: 1, smg: 6, shotgun: 14, rocket: 24, laser: 48, cluster: 10, mega: 36,
};
