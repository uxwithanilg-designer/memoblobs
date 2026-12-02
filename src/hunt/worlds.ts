// Stickman Cube Hunter's twelve worlds. Each is a whole look for the blocky land: the block palette (grass or sand or
// snow on top, the side, the dirt and stone below, the raised back wall, ores and the accent glow), the sky bands, the
// fog, the light, the weather, the far landforms and the trees and landmarks that fill the background, which monsters
// live there, its two bosses, its own music band, and the places stages are named after. Every stage also picks a
// time of day (morning, golden hour, night, storm), so the same world looks different from one stage to the next.

export type WorldId = "meadow" | "coast" | "glowcap" | "dunes" | "frost" | "jungle" | "mines" | "cinder" | "bayou" | "sky" | "blossom" | "citadel";
export type MonsterKind = "mossling" | "skulker" | "jelly" | "fuse" | "glimwing" | "brute" | "knight" | "ember" | "yeti" | "spinner" | "mummy" | "shade" | "clacker";
export type BossKind = "ogre" | "slimequeen" | "pharaoh" | "titan" | "wyvern" | "matriarch" | "magma" | "hollow";
export type Land = "hills" | "peaks" | "dunes" | "mesas" | "spires" | "isles" | "volcano" | "cliffs";
export type TreeKind = "oak" | "birch" | "palm" | "pine" | "mushroom" | "cactus" | "jungle" | "dead" | "sakura" | "crystal" | "basalt" | "obsidian";
export type Landmark = "windmill" | "castle" | "lighthouse" | "shipwreck" | "pyramid" | "obelisk" | "temple" | "pagoda" | "volcano" | "airship" | "tower" | "minehead" | "hut" | "arch" | "statue" | "spire";
export type Weather = "none" | "leaves" | "petals" | "snow" | "rain" | "embers" | "spores" | "sand" | "fireflies" | "ash";
export type Mood = "day" | "golden" | "night" | "storm";
export type Band = "adventure" | "tropical" | "mystic" | "desert" | "ice" | "tribal" | "mines" | "forge" | "spooky" | "soaring" | "koto" | "epic";

export interface World {
  id: WorldId; name: string; blurb: string;
  /** block colours: top, side band under the top, dirt, stone, deep, back wall, ore, accent (glow), path planks */
  top: string; side: string; dirt: string; stone: string; deep: string; back: string; ore: string; accent: string; plank: string;
  /** a liquid in the pits */
  liquid: "water" | "lava" | "slime" | "void" | "none";
  liquidColor: string;
  /** sky bands top → horizon, the haze near the ground, the sun / moon colour */
  sky: [string, string, string]; haze: string; sun: string;
  fog: string; fogNear: number; fogFar: number;
  land: Land; landColors: [string, string, string]; trees: TreeKind[]; landmarks: Landmark[]; weather: Weather;
  clouds: boolean; stars: boolean;
  foes: MonsterKind[]; bosses: [BossKind, BossKind];
  band: { style: Band; bpm: number; root: number };
  places: string[];
}

export const WORLDS: World[] = [
  {
    id: "meadow", name: "Bloomshire Meadows", blurb: "Rolling green hills, windmills and waterfalls — where the cube monsters first broke loose.",
    top: "#6fcf3f", side: "#5ab531", dirt: "#8a5a36", stone: "#7d8088", deep: "#4c4f58", back: "#5fae3a", ore: "#f2c84b", accent: "#ffe27a", plank: "#b9864a",
    liquid: "water", liquidColor: "#3f9fe8",
    sky: ["#3d8ef0", "#7cc2ff", "#d8f1ff"], haze: "#cfeaff", sun: "#fff4c8", fog: "#bfe3ff", fogNear: 55, fogFar: 230,
    land: "hills", landColors: ["#5aa845", "#7cc06a", "#a9d8c0"], trees: ["oak", "birch"], landmarks: ["windmill", "castle", "hut"], weather: "leaves",
    clouds: true, stars: false, foes: ["mossling", "jelly", "glimwing", "fuse", "skulker"], bosses: ["ogre", "slimequeen"],
    band: { style: "adventure", bpm: 124, root: 60 }, places: ["Clover Hill", "Millstream", "Pebble Ford", "Old Oak Road", "Honeyfield", "Brookside"],
  },
  {
    id: "coast", name: "Coconut Coast", blurb: "Sunny sand, swaying palms, a lighthouse and a shipwreck full of crabby trouble.",
    top: "#f1d58a", side: "#e6c271", dirt: "#d6ae62", stone: "#b9a27a", deep: "#8c7856", back: "#e9cf86", ore: "#ff8a5c", accent: "#5ef0ff", plank: "#a5703f",
    liquid: "water", liquidColor: "#29c4d8",
    sky: ["#2a8cf2", "#68c8ff", "#fff0c8"], haze: "#fff2d0", sun: "#fff6d0", fog: "#cdeeff", fogNear: 60, fogFar: 250,
    land: "cliffs", landColors: ["#d9b56c", "#58b88a", "#a6dcea"], trees: ["palm"], landmarks: ["lighthouse", "shipwreck", "hut"], weather: "none",
    clouds: true, stars: false, foes: ["clacker", "jelly", "skulker", "fuse", "glimwing"], bosses: ["slimequeen", "wyvern"],
    band: { style: "tropical", bpm: 112, root: 62 }, places: ["Shell Bay", "Palm Point", "Driftwood Cove", "Coral Steps", "Gull Rock", "Sunset Pier"],
  },
  {
    id: "glowcap", name: "Glowcap Hollow", blurb: "A twilight forest of giant glowing mushrooms, spores and fireflies.",
    top: "#9b6bd6", side: "#8457c2", dirt: "#5e4a6e", stone: "#6a6380", deep: "#3e3852", back: "#7b55b8", ore: "#7dffd9", accent: "#6cffd5", plank: "#8b6a9a",
    liquid: "slime", liquidColor: "#5cf2b0",
    sky: ["#231a4a", "#5b3b8a", "#e48ac0"], haze: "#b37ad0", sun: "#ffd0f0", fog: "#6c4a90", fogNear: 40, fogFar: 170,
    land: "spires", landColors: ["#4a3672", "#7a4f9a", "#c27ab8"], trees: ["mushroom"], landmarks: ["hut", "arch", "statue"], weather: "spores",
    clouds: false, stars: true, foes: ["spinner", "jelly", "glimwing", "mossling", "shade"], bosses: ["slimequeen", "matriarch"],
    band: { style: "mystic", bpm: 96, root: 57 }, places: ["Spore Glen", "Lantern Caps", "Moonmoss", "Faerie Ring", "Puffball Path", "Dreamshade"],
  },
  {
    id: "dunes", name: "Sunscar Dunes", blurb: "Blazing dunes, sandstone pyramids and an oasis guarded by wrapped-up mummies.",
    top: "#f0c46a", side: "#e2ad52", dirt: "#d29a4a", stone: "#c78d55", deep: "#93643a", back: "#e9b962", ore: "#59e0ff", accent: "#ffd34a", plank: "#9c6a3a",
    liquid: "water", liquidColor: "#38c7c8",
    sky: ["#2f86e0", "#8cc8f2", "#ffe2a8"], haze: "#ffe0b0", sun: "#fff0b0", fog: "#f6dcb0", fogNear: 50, fogFar: 220,
    land: "dunes", landColors: ["#e0aa5c", "#eac07a", "#f4d9a8"], trees: ["cactus", "palm"], landmarks: ["pyramid", "obelisk", "statue"], weather: "sand",
    clouds: false, stars: false, foes: ["mummy", "skulker", "spinner", "fuse", "clacker"], bosses: ["pharaoh", "magma"],
    band: { style: "desert", bpm: 104, root: 59 }, places: ["Scarab Ridge", "Mirage Wells", "Sun Gate", "Bone Flats", "Dune Sea", "Oasis Rim"],
  },
  {
    id: "frost", name: "Frostpeak Pass", blurb: "Snowy pines, ice spikes and auroras over a mountain pass full of yetis.",
    top: "#f4fbff", side: "#dfeef8", dirt: "#7c6a5e", stone: "#8b97a8", deep: "#56637a", back: "#e6f2fb", ore: "#7fe4ff", accent: "#9af2ff", plank: "#8a6446",
    liquid: "water", liquidColor: "#7fd2f0",
    sky: ["#1f3f78", "#5d86c2", "#cfe2f4"], haze: "#dbe9f6", sun: "#e8f4ff", fog: "#cfdcec", fogNear: 35, fogFar: 160,
    land: "peaks", landColors: ["#9fb4cc", "#cfdcea", "#f4f9ff"], trees: ["pine"], landmarks: ["tower", "hut", "castle"], weather: "snow",
    clouds: true, stars: true, foes: ["yeti", "glimwing", "skulker", "knight", "jelly"], bosses: ["titan", "wyvern"],
    band: { style: "ice", bpm: 100, root: 62 }, places: ["Icewind Gap", "Pinecrest", "Glacier Steps", "Snowcap", "Frozen Falls", "Aurora Ridge"],
  },
  {
    id: "jungle", name: "Vinewild Ruins", blurb: "Steamy jungle, hanging vines and the toppled stones of an old temple.",
    top: "#3fae4a", side: "#33943d", dirt: "#6e4a2c", stone: "#6f7a5c", deep: "#454c38", back: "#2f8f3f", ore: "#ff5ad1", accent: "#b6ff5a", plank: "#7b5530",
    liquid: "water", liquidColor: "#3aa88a",
    sky: ["#2b8a7a", "#7cc8a8", "#e4f4c8"], haze: "#cfe8b8", sun: "#fff2c0", fog: "#9cc8a0", fogNear: 35, fogFar: 160,
    land: "cliffs", landColors: ["#2e7a48", "#4d9a5c", "#9cc8a0"], trees: ["jungle"], landmarks: ["temple", "statue", "arch"], weather: "leaves",
    clouds: true, stars: false, foes: ["spinner", "mossling", "glimwing", "brute", "fuse"], bosses: ["matriarch", "ogre"],
    band: { style: "tribal", bpm: 118, root: 57 }, places: ["Vine Gate", "Idol Steps", "Parrot Falls", "Mossy Altar", "Canopy Walk", "Lost Court"],
  },
  {
    id: "mines", name: "Gemvault Mines", blurb: "Lantern-lit tunnels, mine rails and caverns glittering with giant crystals.",
    top: "#7a7f8e", side: "#6c7180", dirt: "#5b4b40", stone: "#686d7c", deep: "#3c3f4c", back: "#545867", ore: "#ff4fd8", accent: "#5ee8ff", plank: "#8a5e34",
    liquid: "water", liquidColor: "#2f7fd0",
    sky: ["#0d0f1c", "#1d2238", "#3b3a5c"], haze: "#2a2c48", sun: "#9fd8ff", fog: "#1e2236", fogNear: 25, fogFar: 120,
    land: "spires", landColors: ["#2b2e40", "#3c4058", "#5a5c80"], trees: ["crystal"], landmarks: ["minehead", "tower", "statue"], weather: "fireflies",
    clouds: false, stars: false, foes: ["spinner", "brute", "glimwing", "fuse", "skulker"], bosses: ["matriarch", "titan"],
    band: { style: "mines", bpm: 110, root: 55 }, places: ["Lantern Shaft", "Ruby Vein", "Echo Gallery", "Rail Junction", "Geode Hall", "Deepcart"],
  },
  {
    id: "cinder", name: "Cinderforge Depths", blurb: "Lava falls, black basalt and ember sprites in the burning heart of the world.",
    top: "#4a3a38", side: "#5a3a2e", dirt: "#4a2c24", stone: "#3c3434", deep: "#221c1e", back: "#3a2c2a", ore: "#ff9a2a", accent: "#ff6a1a", plank: "#5a3a2a",
    liquid: "lava", liquidColor: "#ff6a12",
    sky: ["#1a0806", "#5a1408", "#ff7a2a"], haze: "#c8461a", sun: "#ffb060", fog: "#5a1e10", fogNear: 30, fogFar: 140,
    land: "volcano", landColors: ["#2a1a18", "#4a2420", "#8a3a20"], trees: ["basalt"], landmarks: ["volcano", "tower", "statue"], weather: "embers",
    clouds: false, stars: false, foes: ["ember", "brute", "skulker", "glimwing", "fuse"], bosses: ["magma", "titan"],
    band: { style: "forge", bpm: 132, root: 52 }, places: ["Ash Gate", "Magma Run", "Slag Falls", "Ember Forge", "Obsidian Steps", "Fire Throne"],
  },
  {
    id: "bayou", name: "Murkmoor Bayou", blurb: "Foggy swamp, crooked trees and lanterns under a big green moon.",
    top: "#5a7a3a", side: "#4a6a32", dirt: "#4a3c2a", stone: "#5a5e4e", deep: "#33362c", back: "#456030", ore: "#c8ff5a", accent: "#d8ff6a", plank: "#5e4a30",
    liquid: "slime", liquidColor: "#6ab83a",
    sky: ["#0e1a1a", "#25403a", "#7a9a6a"], haze: "#5a7a5a", sun: "#d8ffc0", fog: "#3a5244", fogNear: 25, fogFar: 120,
    land: "hills", landColors: ["#1e2e26", "#2e4234", "#4e6a52"], trees: ["dead"], landmarks: ["hut", "tower", "statue"], weather: "fireflies",
    clouds: false, stars: true, foes: ["jelly", "mossling", "skulker", "shade", "glimwing"], bosses: ["slimequeen", "ogre"],
    band: { style: "spooky", bpm: 92, root: 56 }, places: ["Croak Hollow", "Lantern Bog", "Witchwood", "Sunken Dock", "Gloom Fen", "Old Mill Marsh"],
  },
  {
    id: "sky", name: "Cloudreach Isles", blurb: "Islands floating over a sea of clouds, with airships drifting past.",
    top: "#8ee06a", side: "#78c858", dirt: "#9a7a5a", stone: "#b8bccc", deep: "#8a8ea4", back: "#ffffff", ore: "#ffd84a", accent: "#ffe86a", plank: "#c89a5a",
    liquid: "void", liquidColor: "#e8f4ff",
    sky: ["#3c7cf0", "#9ccaff", "#ffffff"], haze: "#f4f8ff", sun: "#fffbe0", fog: "#eaf2ff", fogNear: 60, fogFar: 260,
    land: "isles", landColors: ["#7cc860", "#cfe8ff", "#ffffff"], trees: ["oak", "birch"], landmarks: ["airship", "windmill", "castle"], weather: "none",
    clouds: true, stars: false, foes: ["glimwing", "knight", "fuse", "ember", "jelly"], bosses: ["wyvern", "titan"],
    band: { style: "soaring", bpm: 120, root: 64 }, places: ["Sky Harbor", "Windward Rock", "Cloudbridge", "Gull Spire", "Sunrise Deck", "High Gardens"],
  },
  {
    id: "blossom", name: "Sakura Steps", blurb: "Pink blossom trees, stone lanterns, pagodas and koi ponds up a quiet valley.",
    top: "#f2a8c8", side: "#e090b4", dirt: "#7a5a4a", stone: "#9a9298", deep: "#5e5660", back: "#ffc0d8", ore: "#ffe06a", accent: "#ff7ab0", plank: "#a8603a",
    liquid: "water", liquidColor: "#5ab8d8",
    sky: ["#5a7ae0", "#c8a8f0", "#ffe0ea"], haze: "#ffe0ea", sun: "#fff0f4", fog: "#f4d8e8", fogNear: 50, fogFar: 210,
    land: "peaks", landColors: ["#8a8ab8", "#c8b0d8", "#ffe0ea"], trees: ["sakura"], landmarks: ["pagoda", "arch", "statue"], weather: "petals",
    clouds: true, stars: false, foes: ["knight", "spinner", "glimwing", "mossling", "shade"], bosses: ["wyvern", "matriarch"],
    band: { style: "koto", bpm: 98, root: 61 }, places: ["Lantern Steps", "Koi Pond", "Plum Gate", "Moon Bridge", "Bamboo Rise", "Temple Bell"],
  },
  {
    id: "citadel", name: "Obsidian Citadel", blurb: "The monster king's black fortress, lit by purple fire at the edge of the void.",
    top: "#3a2e52", side: "#2e2444", dirt: "#241c34", stone: "#2c2838", deep: "#16121e", back: "#2a2040", ore: "#c86aff", accent: "#b04aff", plank: "#3a2a4a",
    liquid: "void", liquidColor: "#7a2ad0",
    sky: ["#08040e", "#2a0e4a", "#7a3ac0"], haze: "#5a2a8a", sun: "#e0b0ff", fog: "#24123a", fogNear: 30, fogFar: 150,
    land: "spires", landColors: ["#140c20", "#2a1a40", "#4a2a70"], trees: ["obsidian"], landmarks: ["castle", "spire", "statue"], weather: "ash",
    clouds: false, stars: true, foes: ["shade", "knight", "ember", "brute", "skulker"], bosses: ["hollow", "magma"],
    band: { style: "epic", bpm: 128, root: 50 }, places: ["Black Gate", "Throne Stair", "Void Bridge", "Hall of Chains", "Dread Keep", "Crown Spire"],
  },
];

export const STAGES_PER_WORLD = 100;
export const DESIGNED_STAGES = WORLDS.length * STAGES_PER_WORLD;
/** the world for a stage: 1–100 meadow, 101–200 coast …; after 1200 the worlds come round again in a shuffled order */
export function worldOf(stage: number): World {
  if (stage <= DESIGNED_STAGES) return WORLDS[Math.floor((stage - 1) / STAGES_PER_WORLD)];
  const k = stage - DESIGNED_STAGES - 1;
  return WORLDS[(Math.floor(k / 9) * 7 + (k % 9) * 5 + 3) % WORLDS.length];
}

export interface MoodLook { sky: [string, string, string]; haze: string; sun: string; fog: string; light: number; hemi: number; sunHigh: number; stars: boolean; rain: boolean }
/** a world's sky and light at a time of day */
export function moodLook(w: World, m: Mood): MoodLook {
  const night = w.id === "mines" || w.id === "citadel" || w.id === "bayou";
  switch (m) {
    case "golden": return { sky: [mix(w.sky[0], "#3a2a7a", 0.45), mix(w.sky[1], "#ff8a5a", 0.5), mix(w.sky[2], "#ffc878", 0.6)], haze: mix(w.haze, "#ffb070", 0.5), sun: "#ffc890", fog: mix(w.fog, "#ffb88a", 0.45), light: 1.05, hemi: 0.9, sunHigh: 0.18, stars: false, rain: false };
    case "night": return { sky: [mix(w.sky[0], "#04060e", 0.75), mix(w.sky[1], "#101a3a", 0.75), mix(w.sky[2], "#2a3a6a", 0.65)], haze: mix(w.haze, "#1a2440", 0.7), sun: "#cfe0ff", fog: mix(w.fog, "#141c34", 0.72), light: 0.55, hemi: 0.62, sunHigh: 0.55, stars: true, rain: false };
    case "storm": return { sky: [mix(w.sky[0], "#1a2230", 0.6), mix(w.sky[1], "#3a4458", 0.6), mix(w.sky[2], "#6a7488", 0.55)], haze: mix(w.haze, "#5a6478", 0.55), sun: "#d0d8e8", fog: mix(w.fog, "#4a5468", 0.55), light: 0.7, hemi: 0.78, sunHigh: 0.6, stars: false, rain: !night };
    default: return { sky: w.sky, haze: w.haze, sun: w.sun, fog: w.fog, light: night ? 0.8 : 1.25, hemi: night ? 0.75 : 1, sunHigh: 0.75, stars: w.stars, rain: false };
  }
}

export function mix(a: string, b: string, k: number) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - k) + ((pb >> 16) & 255) * k), g = Math.round(((pa >> 8) & 255) * (1 - k) + ((pb >> 8) & 255) * k), bl = Math.round((pa & 255) * (1 - k) + (pb & 255) * k);
  return "#" + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
}
