// The twelve seas of Brinefire Corsairs. Every sea has its own sky, water, islands, weather, landmark, music, enemy
// fleet and sea boss. Stage n sails sea (n - 1) % 12; remix stages mix seas and fleets.
import type { Band } from "./music";

export type FoeKind = "skiff" | "sloop" | "brig" | "frigate" | "galleon" | "fireship" | "gunboat";
export type BossKind = "kraken" | "serpent" | "ghostship" | "flagship" | "turtle" | "leviathan";
export type IsleKind = "tropic" | "coral" | "rock" | "ice" | "volcano" | "ghost" | "jungle" | "cliff" | "gold" | "monsoon" | "crystal" | "fortress";
export type Weather = "none" | "rain" | "snow" | "ash" | "mist" | "motes" | "storm" | "petals";
export type Landmark = "lighthouse" | "arch" | "skullrock" | "iceberg" | "volcano" | "wreck" | "temple" | "spire" | "palace" | "pagoda" | "crystal" | "citadel";

export interface Fleet { name: string; hull: string; trim: string; sail: string; sail2: string; flag: string; kinds: FoeKind[] }
export interface Sea {
  id: string; name: string; blurb: string;
  skyTop: string; skyMid: string; skyLow: string; sun: string; sunDir: [number, number, number]; fog: string; fogNear: number; fogFar: number;
  deep: string; shallow: string; foam: string; wave: number; chop: number; night: boolean;
  isle: IsleKind; sand: string; grass: string; rock: string; leaf: string; trunk: string;
  weather: Weather; landmark: Landmark; band: Band; root: number;
  fleet: Fleet; boss: BossKind; bossName: string;
}

export const SEAS: Sea[] = [
  {
    id: "shoals", name: "Sunlit Shoals", blurb: "Turquoise shallows, palm islets and the Redfin raiders.",
    skyTop: "#2f7ae0", skyMid: "#8cc8ff", skyLow: "#fff0c8", sun: "#fff4d8", sunDir: [0.5, 0.7, 0.4], fog: "#bfe2ff", fogNear: 140, fogFar: 520,
    deep: "#0a5a9a", shallow: "#2ad8d0", foam: "#ffffff", wave: 0.9, chop: 0.5, night: false,
    isle: "tropic", sand: "#f4dca0", grass: "#5ac85a", rock: "#a8968a", leaf: "#3ab84a", trunk: "#8a5a3a",
    weather: "none", landmark: "lighthouse", band: "shanty", root: 55,
    fleet: { name: "Redfin Raiders", hull: "#7a3a22", trim: "#f0c040", sail: "#f4ece0", sail2: "#d8342a", flag: "#d8342a", kinds: ["skiff", "sloop", "brig"] },
    boss: "flagship", bossName: "Captain Barnacle Bram",
  },
  {
    id: "coral", name: "Coral Keys", blurb: "Pink reefs, lagoon arches and the Reefjaw corsairs.",
    skyTop: "#3a8ae8", skyMid: "#9ad8ff", skyLow: "#ffe0e8", sun: "#fff0f0", sunDir: [-0.4, 0.75, 0.4], fog: "#c8e8ff", fogNear: 140, fogFar: 520,
    deep: "#0a6aa8", shallow: "#38e8c8", foam: "#ffffff", wave: 0.8, chop: 0.45, night: false,
    isle: "coral", sand: "#ffe4c8", grass: "#6ad87a", rock: "#ff8aa8", leaf: "#48c85a", trunk: "#9a6a4a",
    weather: "none", landmark: "arch", band: "calypso", root: 57,
    fleet: { name: "Reefjaw Corsairs", hull: "#3a5a8a", trim: "#ff8aa8", sail: "#fff4ea", sail2: "#2ab8c8", flag: "#2ab8c8", kinds: ["skiff", "sloop", "gunboat"] },
    boss: "serpent", bossName: "Coralfang the Sea Serpent",
  },
  {
    id: "fog", name: "Fogbound Strait", blurb: "Grey cliffs in drifting mist and the Grimwake smugglers.",
    skyTop: "#5a6a7a", skyMid: "#a8b4be", skyLow: "#d8dee2", sun: "#f0f2f4", sunDir: [0.3, 0.55, -0.6], fog: "#b8c2ca", fogNear: 60, fogFar: 300,
    deep: "#1a3a4a", shallow: "#4a7a82", foam: "#e8eef0", wave: 1.2, chop: 0.7, night: false,
    isle: "cliff", sand: "#b8b0a0", grass: "#5a7a5a", rock: "#6a6e72", leaf: "#3a5a4a", trunk: "#5a4a3a",
    weather: "mist", landmark: "skullrock", band: "fog", root: 50,
    fleet: { name: "Grimwake Smugglers", hull: "#3a3430", trim: "#a8a8a0", sail: "#c8c4b8", sail2: "#4a4a50", flag: "#1a1a1e", kinds: ["sloop", "brig", "fireship"] },
    boss: "ghostship", bossName: "The Wailing Maiden",
  },
  {
    id: "floes", name: "Frostwater Floes", blurb: "Ice floes, bergs and the Frostbeard whalers.",
    skyTop: "#3a5a9a", skyMid: "#a8c8f0", skyLow: "#eef4ff", sun: "#f0f6ff", sunDir: [-0.5, 0.45, 0.5], fog: "#dce8f6", fogNear: 120, fogFar: 460,
    deep: "#0a3a6a", shallow: "#5ab8d8", foam: "#ffffff", wave: 0.8, chop: 0.4, night: false,
    isle: "ice", sand: "#e8f0f8", grass: "#f4f8ff", rock: "#8aa8c8", leaf: "#2a5a4a", trunk: "#4a3a2a",
    weather: "snow", landmark: "iceberg", band: "frost", root: 52,
    fleet: { name: "Frostbeard Whalers", hull: "#4a5a6a", trim: "#d8e8f8", sail: "#eef2f8", sail2: "#3a6aa8", flag: "#3a6aa8", kinds: ["sloop", "brig", "frigate"] },
    boss: "leviathan", bossName: "Frostjaw the Ice Leviathan",
  },
  {
    id: "ember", name: "Ember Isles", blurb: "Smoking volcanoes, black sand and the Cinder Navy.",
    skyTop: "#2a0e0a", skyMid: "#7a2a14", skyLow: "#f07a2a", sun: "#ffc88a", sunDir: [0.2, 0.5, 0.8], fog: "#6a3020", fogNear: 90, fogFar: 380,
    deep: "#1a1a2a", shallow: "#5a3a3a", foam: "#ffb07a", wave: 1.0, chop: 0.6, night: false,
    isle: "volcano", sand: "#2a2426", grass: "#4a3a2a", rock: "#3a3034", leaf: "#6a4a2a", trunk: "#2a1a14",
    weather: "ash", landmark: "volcano", band: "ember", root: 48,
    fleet: { name: "Cinder Navy", hull: "#2a2224", trim: "#ff7a2a", sail: "#3a2e2e", sail2: "#ff5a1a", flag: "#ff5a1a", kinds: ["brig", "gunboat", "fireship"] },
    boss: "turtle", bossName: "Cindershell the Volcano Turtle",
  },
  {
    id: "ghost", name: "Ghostlight Waters", blurb: "A green-lit night sea of wrecks and the Hollow Crew.",
    skyTop: "#04081a", skyMid: "#0e2a3a", skyLow: "#2a6a5a", sun: "#bfffe0", sunDir: [-0.3, 0.6, -0.5], fog: "#0e2a2e", fogNear: 70, fogFar: 330,
    deep: "#041a1e", shallow: "#0a4a3e", foam: "#8affd0", wave: 0.9, chop: 0.5, night: true,
    isle: "ghost", sand: "#4a5a54", grass: "#2a4a3a", rock: "#3a4a4a", leaf: "#1a3a30", trunk: "#2a2a26",
    weather: "motes", landmark: "wreck", band: "ghost", root: 47,
    fleet: { name: "The Hollow Crew", hull: "#1e2a28", trim: "#5affb0", sail: "#6a8a80", sail2: "#2a5a4a", flag: "#5affb0", kinds: ["sloop", "frigate", "fireship"] },
    boss: "ghostship", bossName: "Captain Hollowbones",
  },
  {
    id: "mangrove", name: "Mangrove Delta", blurb: "Jungle rivers, temple ruins and the Mirefang tribe.",
    skyTop: "#3a8a7a", skyMid: "#a8e0b8", skyLow: "#f0ffd8", sun: "#fff8d8", sunDir: [0.6, 0.6, 0.3], fog: "#b8e0c8", fogNear: 100, fogFar: 420,
    deep: "#1a4a3a", shallow: "#4aa87a", foam: "#e8fff0", wave: 0.6, chop: 0.35, night: false,
    isle: "jungle", sand: "#c8b880", grass: "#3a9a3a", rock: "#6a7a5a", leaf: "#2a8a3a", trunk: "#6a4a2a",
    weather: "rain", landmark: "temple", band: "mangrove", root: 53,
    fleet: { name: "Mirefang Tribe", hull: "#5a4a2a", trim: "#e8c84a", sail: "#d8c8a0", sail2: "#3a8a3a", flag: "#e8c84a", kinds: ["skiff", "sloop", "gunboat"] },
    boss: "kraken", bossName: "Mirelurk the Swamp Kraken",
  },
  {
    id: "thunder", name: "Thunderhead Reach", blurb: "Storm walls, towering waves and the Stormcrow privateers.",
    skyTop: "#1a2a4a", skyMid: "#4a5a7a", skyLow: "#8a9aaa", sun: "#dfe8ff", sunDir: [0.4, 0.6, -0.4], fog: "#4a5a6e", fogNear: 80, fogFar: 360,
    deep: "#0a2a4a", shallow: "#2a5a7a", foam: "#eef4ff", wave: 1.8, chop: 0.9, night: false,
    isle: "rock", sand: "#a8a090", grass: "#4a6a4a", rock: "#5a5e66", leaf: "#2a4a3a", trunk: "#3a2e24",
    weather: "storm", landmark: "spire", band: "thunder", root: 50,
    fleet: { name: "Stormcrow Privateers", hull: "#2a2e3a", trim: "#7ac8ff", sail: "#c8d0dc", sail2: "#2a4a8a", flag: "#7ac8ff", kinds: ["brig", "frigate", "gunboat"] },
    boss: "serpent", bossName: "Stormcoil the Thunder Serpent",
  },
  {
    id: "gilded", name: "Gilded Lagoon", blurb: "Sunset gold, treasure palaces and the Goldtooth fleet.",
    skyTop: "#5a3a8a", skyMid: "#ff8a5a", skyLow: "#ffd87a", sun: "#ffe8a8", sunDir: [0.8, 0.25, 0.2], fog: "#f0a87a", fogNear: 130, fogFar: 500,
    deep: "#2a3a7a", shallow: "#e8a85a", foam: "#fff0c8", wave: 0.7, chop: 0.4, night: false,
    isle: "gold", sand: "#ffd88a", grass: "#8ac85a", rock: "#c89a6a", leaf: "#4aa84a", trunk: "#8a5a3a",
    weather: "motes", landmark: "palace", band: "gilded", root: 56,
    fleet: { name: "Goldtooth Fleet", hull: "#5a2a3a", trim: "#ffd23a", sail: "#fff0d0", sail2: "#8a2a5a", flag: "#ffd23a", kinds: ["brig", "frigate", "galleon"] },
    boss: "flagship", bossName: "Admiral Goldtooth",
  },
  {
    id: "monsoon", name: "Monsoon Bay", blurb: "Pagodas, red cliffs, warm rain and the Jade Junk raiders.",
    skyTop: "#4a6a8a", skyMid: "#a8c0c8", skyLow: "#f0e0c8", sun: "#fff0d8", sunDir: [-0.6, 0.55, 0.3], fog: "#b8c8c8", fogNear: 100, fogFar: 420,
    deep: "#1a4a5a", shallow: "#4a9a8a", foam: "#f0fff8", wave: 1.1, chop: 0.6, night: false,
    isle: "monsoon", sand: "#e8d0a8", grass: "#5aa85a", rock: "#b85a3a", leaf: "#3a9a5a", trunk: "#5a3a2a",
    weather: "petals", landmark: "pagoda", band: "monsoon", root: 51,
    fleet: { name: "Jade Junk Raiders", hull: "#6a2a1a", trim: "#3ae8a8", sail: "#d84a2a", sail2: "#f0d8a8", flag: "#3ae8a8", kinds: ["skiff", "brig", "gunboat"] },
    boss: "kraken", bossName: "The Monsoon Maw",
  },
  {
    id: "abyss", name: "Abyssal Trench", blurb: "Glowing crystal spires over the deep and the Drowned Court.",
    skyTop: "#0a0a2a", skyMid: "#2a1a5a", skyLow: "#6a3aa8", sun: "#e8d8ff", sunDir: [0.3, 0.5, 0.6], fog: "#2a1a4a", fogNear: 80, fogFar: 360,
    deep: "#08082a", shallow: "#3a2a8a", foam: "#c8a8ff", wave: 1.0, chop: 0.5, night: true,
    isle: "crystal", sand: "#5a4a7a", grass: "#4a3a8a", rock: "#3a2a5a", leaf: "#8a4aff", trunk: "#2a1a3a",
    weather: "motes", landmark: "crystal", band: "abyss", root: 49,
    fleet: { name: "The Drowned Court", hull: "#1a1a3a", trim: "#b48aff", sail: "#4a3a7a", sail2: "#b48aff", flag: "#b48aff", kinds: ["sloop", "frigate", "galleon"] },
    boss: "leviathan", bossName: "The Abyssal King",
  },
  {
    id: "armada", name: "Iron Armada", blurb: "Fortress walls, iron warships and the Grand Admiral.",
    skyTop: "#2a2a3a", skyMid: "#6a6a7a", skyLow: "#c8a88a", sun: "#ffe0c0", sunDir: [-0.4, 0.4, 0.6], fog: "#7a7078", fogNear: 100, fogFar: 420,
    deep: "#14202e", shallow: "#3a5060", foam: "#e0e4e8", wave: 1.3, chop: 0.7, night: false,
    isle: "fortress", sand: "#9a9080", grass: "#5a6a4a", rock: "#5a5a60", leaf: "#3a4a34", trunk: "#3a2e24",
    weather: "ash", landmark: "citadel", band: "armada", root: 48,
    fleet: { name: "The Iron Armada", hull: "#2a2a30", trim: "#c8c8d0", sail: "#8a8a92", sail2: "#a8282a", flag: "#a8282a", kinds: ["frigate", "galleon", "gunboat"] },
    boss: "flagship", bossName: "Grand Admiral Ironhelm",
  },
];
export const seaAt = (i: number) => SEAS[((i % SEAS.length) + SEAS.length) % SEAS.length];

/** enemy ship classes: hull length, hit points, top speed, guns a side, turn rate, reward */
export const FOE: Record<FoeKind, { len: number; hp: number; speed: number; guns: number; turn: number; gold: number; range: number; masts: number; name: string }> = {
  skiff: { len: 7, hp: 70, speed: 13, guns: 1, turn: 1.3, gold: 6, range: 34, masts: 1, name: "Skiff" },
  sloop: { len: 10, hp: 140, speed: 11.5, guns: 2, turn: 1.0, gold: 10, range: 40, masts: 1, name: "Sloop" },
  brig: { len: 13, hp: 260, speed: 10, guns: 3, turn: 0.8, gold: 16, range: 44, masts: 2, name: "Brig" },
  frigate: { len: 16, hp: 420, speed: 9.5, guns: 4, turn: 0.65, gold: 24, range: 48, masts: 3, name: "Frigate" },
  galleon: { len: 20, hp: 700, speed: 8, guns: 5, turn: 0.5, gold: 36, range: 50, masts: 3, name: "Galleon" },
  fireship: { len: 9, hp: 90, speed: 14, guns: 0, turn: 1.2, gold: 8, range: 0, masts: 1, name: "Fireship" },
  gunboat: { len: 9, hp: 180, speed: 9, guns: 0, turn: 0.9, gold: 12, range: 70, masts: 0, name: "Gunboat" },
};
export const BOSS: Record<BossKind, { hp: number; r: number; name: string }> = {
  kraken: { hp: 5200, r: 9, name: "Kraken" },
  serpent: { hp: 4600, r: 4, name: "Sea Serpent" },
  ghostship: { hp: 4800, r: 14, name: "Ghost Galleon" },
  flagship: { hp: 5600, r: 15, name: "Flagship" },
  turtle: { hp: 6200, r: 12, name: "Volcano Turtle" },
  leviathan: { hp: 5400, r: 10, name: "Leviathan" },
};
