// Blockfire Raiders' 20 worlds, 60 raids each (1,200 designed stages; after that the remixes never end). A world is a
// palette for the block textures, a sky and light for each time of day, a far backdrop (the ring of blocky shapes past
// the edge of the map: hills, pyramids, ships, snow peaks, temples, a volcano, giant mushrooms, crooked spooky houses,
// crystal spires, pagodas, mesas, fjord cliffs, colonnades, candy hills, clock towers, craters, floating isles, cliffs,
// a neon skyline, a dark citadel), the sea or lava or goo or the void around the map, its weather, the kinds of places
// its zones are built as, its trees and props, the monsters that overrun it (and their tint), the boss that waits at
// the rift, its ambience and its band.

export type WorldId =
  | "greenwood" | "dunes" | "harbor" | "glacier" | "wildwood" | "magma" | "fungal" | "nightfall" | "prism" | "blossom"
  | "redrock" | "frostfang" | "abyss" | "sugar" | "gearworks" | "lunar" | "skyhold" | "dragonspine" | "neonpunk" | "throne";
export type TimeOfDay = "day" | "golden" | "dusk" | "night";
export type TopKind = "grass" | "sand" | "snow" | "metal" | "candy" | "neon" | "rock" | "cloud" | "ash" | "moss";
export type Liquid = "water" | "lava" | "goo" | "void";
export type Weather = "none" | "leaves" | "snow" | "rain" | "ash" | "bubbles" | "petals" | "fireflies" | "sparks" | "dust" | "embers";
export type Skyline =
  | "hills" | "pyramids" | "ships" | "peaks" | "temples" | "volcano" | "shrooms" | "spooky" | "crystals" | "pagodas"
  | "mesas" | "fjords" | "columns" | "candy" | "towers" | "craters" | "islands" | "cliffs" | "city" | "gold";
export type Ambient = "birds" | "wind" | "gulls" | "owl" | "crickets" | "lava" | "bubbles" | "drips" | "chimes" | "frogs" | "gears" | "beeps" | "crows" | "drums" | "waves";
/** the kinds of place a raid's zones are built as */
export type Site =
  | "village" | "farm" | "ruins" | "quarry" | "temple" | "pyramid" | "oasis" | "market" | "harbor" | "wreck"
  | "mine" | "fort" | "graveyard" | "manor" | "statues" | "orchard" | "camp" | "pagoda" | "saloon" | "longhouse";
export type Prop =
  | "oak" | "pine" | "palm" | "cactus" | "shroom" | "deadTree" | "cherry" | "jungleTree" | "boulder" | "crystal"
  | "lamp" | "grave" | "column" | "iceSpike" | "lolly" | "pipe" | "neonSign" | "totem" | "bamboo" | "statue";
/** the monsters */
export type FoeKind = "ghoul" | "bonebow" | "slime" | "spider" | "boomcap" | "hexer" | "brute" | "bat" | "wisp" | "golem" | "crab";
/** the six boss bodies (each world dresses one its own way) */
export type BossBase = "slime" | "brute" | "hexer" | "spider" | "golem" | "bat";

export interface Palette {
  top: string; soil: string; sand: string; clay: string; gravel: string; stone: string; cobble: string; granite: string; obsidian: string;
  bark: string; ring: string; plank: string; leaves: string; leaves2: string; brick: string; mortar: string; marble: string;
  sandstone: string; roof: string; window: string; metal: string; accent: string; accent2: string; path: string; crystal: string;
  lamp: string; ice: string; hay: string; pot: string; curse: string; cactus: string;
}
export interface SkyLook { top: string; mid: string; bot: string; fog: string; sun: string; light: string; ground: string; exposure: number }
export interface World {
  id: WorldId; name: string; tagline: string; accent: string; seed: number;
  pal: Palette; topKind: TopKind; liquid: Liquid; liquidColor: string;
  under: { soft: "soil" | "sand" | "clay" | "gravel"; mid: "stone" | "sandstone" | "cobble"; deep: "granite" | "obsidian" };
  sky: SkyLook; times: TimeOfDay[];
  skyline: Skyline; skyCol: [string, string];
  weather: Weather[]; sites: Site[]; props: Prop[];
  /** the monsters here, first ones commonest (the stage plan unlocks them in order) */
  foes: FoeKind[];
  boss: { base: BossBase; name: string; color: string };
  ambient: Ambient[]; music: { styles: [string, string, string]; bpm: number; root: number };
  gravity: number; tint: string;
}

const base: Palette = {
  top: "#5FBF4A", soil: "#8A5A35", sand: "#E3C98A", clay: "#C4704A", gravel: "#8E8A86", stone: "#8C8F98", cobble: "#9A9AA4",
  granite: "#A08C90", obsidian: "#231C2E", bark: "#6B4A2E", ring: "#C9A26B", plank: "#B98A55", leaves: "#3E9E3A", leaves2: "#7CCB55",
  brick: "#B5523B", mortar: "#D8CBB8", marble: "#E8E4DA", sandstone: "#D9B77A", roof: "#C2453A", window: "#8FD3FF", metal: "#9AA3B5",
  accent: "#FF5C7A", accent2: "#FFD23F", path: "#B9A98E", crystal: "#7CF5FF", lamp: "#FFE08A", ice: "#BFE9FF", hay: "#E8C25A",
  pot: "#C46A3E", curse: "#B66BFF", cactus: "#4E9E48",
};
type WorldIn = Omit<World, "pal" | "gravity" | "seed" | "under"> & { pal?: Partial<Palette>; gravity?: number; under?: World["under"] };
const W = (w: WorldIn, i: number): World =>
  ({ ...w, pal: { ...base, ...w.pal }, gravity: w.gravity ?? 26, seed: 9103 + i * 7919, under: w.under ?? { soft: "soil", mid: "stone", deep: "granite" } });

const LIST: WorldIn[] = [
  {
    id: "greenwood", name: "Greenwood Outpost", tagline: "The first villages overrun — hold the frontier", accent: "#7CE05A",
    pal: { top: "#58B848", roof: "#B8443A", accent: "#3E8EF0", curse: "#C26BFF" },
    topKind: "grass", liquid: "water", liquidColor: "#3FA7E8",
    sky: { top: "#3A86E8", mid: "#8CC4FF", bot: "#E0F2FF", fog: "#BFE0FF", sun: "#FFF4D6", light: "#FFF1D9", ground: "#5E7A4A", exposure: 1.05 },
    times: ["day", "golden", "day"], skyline: "hills", skyCol: ["#5E9E5A", "#8CBB7A"],
    weather: ["none", "leaves"], sites: ["village", "farm", "orchard", "fort", "ruins"], props: ["oak", "oak", "pine", "boulder", "lamp"],
    foes: ["ghoul", "slime", "bat", "bonebow", "boomcap"], boss: { base: "slime", name: "King Gloop", color: "#5FD84A" },
    ambient: ["birds", "wind"], music: { styles: ["M02", "M16", "M01"], bpm: 124, root: 60 }, tint: "#6A8A3A",
  },
  {
    id: "dunes", name: "Scorched Dunes", tagline: "Tomb raiders wake the sand-cursed dead", accent: "#FFB347",
    pal: { top: "#E9CC86", soil: "#D8B26C", sand: "#EED596", stone: "#C9A46A", cobble: "#D9B77A", brick: "#C98E52", mortar: "#EBD3A0", plank: "#A97845", roof: "#B5713E", path: "#D2B07A", leaves: "#5E9E3A", sandstone: "#E0BC78", accent: "#2E9BFF", accent2: "#FFC83D", pot: "#C9783E" },
    topKind: "sand", liquid: "water", liquidColor: "#3FC8D8", under: { soft: "sand", mid: "sandstone", deep: "granite" },
    sky: { top: "#3F86E8", mid: "#9DCBF0", bot: "#FBE7C2", fog: "#F3DDB0", sun: "#FFF1C4", light: "#FFE4B0", ground: "#B99B62", exposure: 1.08 },
    times: ["golden", "day", "dusk"], skyline: "pyramids", skyCol: ["#D9B070", "#E8C98E"],
    weather: ["none", "dust"], sites: ["pyramid", "oasis", "market", "ruins", "statues", "camp"], props: ["palm", "cactus", "boulder", "column"],
    foes: ["ghoul", "crab", "bat", "bonebow", "hexer"], boss: { base: "golem", name: "Pharaoh Rex", color: "#E8B84A" },
    ambient: ["wind", "drums"], music: { styles: ["M08", "M07", "M04"], bpm: 112, root: 57 }, tint: "#B07A3A",
  },
  {
    id: "harbor", name: "Skull Harbor", tagline: "A ghost fleet has taken the docks", accent: "#3FD0E0",
    pal: { top: "#F0D9A0", soil: "#D8B878", sand: "#F2DCA4", plank: "#8A5A36", roof: "#2E5A7E", accent: "#E23B3B", accent2: "#F5F0E0", leaves: "#4FAE4A", stone: "#9AA0A8", brick: "#7E5A48" },
    topKind: "sand", liquid: "water", liquidColor: "#2FA5C8", under: { soft: "sand", mid: "stone", deep: "granite" },
    sky: { top: "#2A70C8", mid: "#7CB8E5", bot: "#E0F0FF", fog: "#B8DCF0", sun: "#FFF4D6", light: "#FFF0DA", ground: "#B9A27A", exposure: 1.06 },
    times: ["dusk", "golden", "day"], skyline: "ships", skyCol: ["#3A6A8A", "#6A98B0"],
    weather: ["none", "rain"], sites: ["harbor", "wreck", "village", "fort", "market"], props: ["palm", "palm", "boulder", "lamp"],
    foes: ["bonebow", "crab", "ghoul", "wisp", "brute"], boss: { base: "brute", name: "Captain Bones", color: "#D8D0B8" },
    ambient: ["gulls", "waves"], music: { styles: ["M15", "M14", "M06"], bpm: 118, root: 62 }, tint: "#3A6A7A",
  },
  {
    id: "glacier", name: "Glacier Keep", tagline: "A frozen fortress and the things in the ice", accent: "#9FE7FF",
    pal: { top: "#F2F7FF", soil: "#7A8494", stone: "#8C98A8", cobble: "#A4AEBE", plank: "#7A5436", roof: "#3E6A9E", leaves: "#2E6E4E", leaves2: "#4E8E6E", ice: "#BFE9FF", accent: "#E85A5A", accent2: "#F2F7FF", granite: "#8A94A8" },
    topKind: "snow", liquid: "water", liquidColor: "#5AA8D8", under: { soft: "gravel", mid: "stone", deep: "granite" },
    sky: { top: "#5A86C8", mid: "#A8C8E8", bot: "#E8F2FF", fog: "#DCE8F5", sun: "#FFFFFF", light: "#EAF2FF", ground: "#9AA8B8", exposure: 1.0 },
    times: ["day", "night", "golden"], skyline: "peaks", skyCol: ["#9AB0CC", "#C8D8EC"],
    weather: ["snow", "snow", "none"], sites: ["fort", "village", "mine", "quarry", "camp"], props: ["pine", "pine", "iceSpike", "boulder"],
    foes: ["ghoul", "slime", "brute", "bat", "wisp"], boss: { base: "brute", name: "The Frost Titan", color: "#BFE9FF" },
    ambient: ["wind", "owl"], music: { styles: ["M18", "M13", "M09"], bpm: 108, root: 64 }, tint: "#5A7AA8",
  },
  {
    id: "wildwood", name: "Wildwood Temples", tagline: "Webs over the idols, and something big below", accent: "#4FD06A",
    pal: { top: "#4FA83E", soil: "#6A4A2E", stone: "#7E8C6E", cobble: "#8E9A78", leaves: "#2E8E3A", leaves2: "#5EBE4A", plank: "#8A6A3E", brick: "#7E7A5A", mortar: "#9AAA7A", accent: "#FF8A3D", accent2: "#3FD0B0", marble: "#C8C4A8" },
    topKind: "moss", liquid: "water", liquidColor: "#3FA88A",
    sky: { top: "#3A8AC8", mid: "#8CC8B8", bot: "#E0F0D0", fog: "#B8D8B0", sun: "#FFF4D0", light: "#F5F0D0", ground: "#4A6A3A", exposure: 1.02 },
    times: ["dusk", "day", "golden"], skyline: "temples", skyCol: ["#4A7A4A", "#7AA86A"],
    weather: ["fireflies", "rain", "none"], sites: ["temple", "ruins", "village", "statues", "camp"], props: ["jungleTree", "jungleTree", "totem", "boulder"],
    foes: ["spider", "ghoul", "hexer", "boomcap", "bat"], boss: { base: "spider", name: "Queen Venomweb", color: "#5AD85A" },
    ambient: ["frogs", "birds", "drums"], music: { styles: ["M16", "M15", "M02"], bpm: 116, root: 59 }, tint: "#4A7A3A",
  },
  {
    id: "magma", name: "Magma Works", tagline: "The forges run hot with lava golems", accent: "#FF6A2B",
    pal: { top: "#3A3236", soil: "#4A3A36", stone: "#5A5058", cobble: "#6A6068", brick: "#7A3A2E", mortar: "#3A2A26", plank: "#5A3A2A", roof: "#2A2226", metal: "#6A6E7A", accent: "#FF6A2B", accent2: "#FFC83D", leaves: "#5A4A3A", leaves2: "#7A5A3A", granite: "#6A4A48", obsidian: "#1A1220", lamp: "#FF9A3D" },
    topKind: "ash", liquid: "lava", liquidColor: "#FF6A1A", under: { soft: "gravel", mid: "cobble", deep: "obsidian" },
    sky: { top: "#2A1A22", mid: "#6A3A3A", bot: "#C8643A", fog: "#7A4A3A", sun: "#FFB07A", light: "#FFB890", ground: "#3A2A26", exposure: 1.05 },
    times: ["dusk", "night", "day"], skyline: "volcano", skyCol: ["#3A2A2E", "#5A3A36"],
    weather: ["embers", "ash"], sites: ["fort", "quarry", "mine", "ruins", "camp"], props: ["deadTree", "boulder", "pipe", "crystal"],
    foes: ["golem", "boomcap", "bat", "ghoul", "brute"], boss: { base: "golem", name: "The Molten Colossus", color: "#FF6A2B" },
    ambient: ["lava", "drums"], music: { styles: ["M02", "M11", "M04"], bpm: 132, root: 52 }, tint: "#8A3A2A",
  },
  {
    id: "fungal", name: "Fungal Hollows", tagline: "Spores, glowcaps and walking toadstools", accent: "#B98AFF",
    pal: { top: "#6A9E5A", soil: "#5A4A5E", stone: "#6E6A80", cobble: "#7E7A92", leaves: "#9B5DE5", leaves2: "#E05A8A", plank: "#8A6A5A", roof: "#C8374F", accent: "#FF6FA8", accent2: "#7CF5FF", crystal: "#B6FF5C", lamp: "#B6FF5C" },
    topKind: "moss", liquid: "goo", liquidColor: "#7AD04A",
    sky: { top: "#2A2050", mid: "#5A4A8A", bot: "#A88AC8", fog: "#6A5A8A", sun: "#E8D8FF", light: "#D8C8FF", ground: "#4A3A5A", exposure: 1.1 },
    times: ["dusk", "night", "golden"], skyline: "shrooms", skyCol: ["#6A4A8A", "#8A6AA8"],
    weather: ["fireflies", "none"], sites: ["village", "ruins", "mine", "orchard", "camp"], props: ["shroom", "shroom", "crystal", "boulder"],
    foes: ["boomcap", "slime", "spider", "wisp", "hexer"], boss: { base: "slime", name: "Mother Spore", color: "#C86BFF" },
    ambient: ["drips", "frogs"], music: { styles: ["M03", "M18", "M10"], bpm: 104, root: 55 }, tint: "#7A4A9A",
  },
  {
    id: "nightfall", name: "Nightfall Manor", tagline: "Ghosts in the halls, ghouls in the graves", accent: "#FF8A3D",
    pal: { top: "#3E5A3A", soil: "#4A3A30", stone: "#6A6A72", cobble: "#7A7A82", brick: "#5A4A52", mortar: "#8A8088", plank: "#5A4436", roof: "#3A2E3E", leaves: "#3A4A2E", leaves2: "#5A3A2A", accent: "#FF8A3D", accent2: "#9B5DE5", lamp: "#FFB040", window: "#E8C86A" },
    topKind: "grass", liquid: "goo", liquidColor: "#4A8A5A",
    sky: { top: "#141A3A", mid: "#3A3A6A", bot: "#8A6A8A", fog: "#3A3A5A", sun: "#E8EEFF", light: "#B8C0E8", ground: "#2A2A3A", exposure: 1.15 },
    times: ["night", "dusk", "night"], skyline: "spooky", skyCol: ["#2A2A4A", "#4A3A5A"],
    weather: ["none", "fireflies", "leaves"], sites: ["graveyard", "manor", "village", "ruins", "orchard"], props: ["deadTree", "grave", "grave", "lamp"],
    foes: ["ghoul", "wisp", "bat", "bonebow", "hexer"], boss: { base: "hexer", name: "The Hollow Count", color: "#9B5DE5" },
    ambient: ["owl", "crows"], music: { styles: ["M14", "M10", "M12"], bpm: 110, root: 50 }, tint: "#5A4A7A",
  },
  {
    id: "prism", name: "Prism Depths", tagline: "Crystal caverns humming with stone guardians", accent: "#7CF5FF",
    pal: { top: "#7A8AA8", soil: "#4A4A6A", stone: "#6A6A8A", cobble: "#7A7A9A", crystal: "#7CF5FF", lamp: "#C8A8FF", accent: "#FF5CE1", accent2: "#7CF5FF", leaves: "#5A8AA8", leaves2: "#8AB8D8", granite: "#7A6A9A", obsidian: "#2A1A3E" },
    topKind: "rock", liquid: "void", liquidColor: "#000000", under: { soft: "gravel", mid: "stone", deep: "obsidian" },
    sky: { top: "#0E1030", mid: "#2A2A6A", bot: "#5A4A9A", fog: "#2A2A5A", sun: "#C8D8FF", light: "#C8D0FF", ground: "#2A2A4A", exposure: 1.15 },
    times: ["night", "dusk"], skyline: "crystals", skyCol: ["#3A3A7A", "#5A4A9A"],
    weather: ["sparks", "none"], sites: ["mine", "quarry", "ruins", "camp", "statues"], props: ["crystal", "crystal", "boulder", "lamp"],
    foes: ["golem", "wisp", "spider", "crab", "hexer"], boss: { base: "golem", name: "Shardmaw", color: "#7CF5FF" },
    ambient: ["drips", "chimes"], music: { styles: ["M09", "M10", "M18"], bpm: 122, root: 61 }, tint: "#4A5AAA",
  },
  {
    id: "blossom", name: "Blossom Shrine", tagline: "Lanterns, pagodas and a demon at the gate", accent: "#FF8AB8",
    pal: { top: "#7AC86A", soil: "#7A5A42", leaves: "#FFB1D0", leaves2: "#FF8AB8", plank: "#9A5A3A", roof: "#3A3A4A", brick: "#C8574A", accent: "#E8402E", accent2: "#FFD23F", lamp: "#FF7A5A", marble: "#E8E0D0", pot: "#5A7A9A" },
    topKind: "grass", liquid: "water", liquidColor: "#5AB8C8",
    sky: { top: "#5A8AE0", mid: "#B0C8F0", bot: "#FFE0E8", fog: "#F0D8E8", sun: "#FFF4E8", light: "#FFF0EA", ground: "#7A8A6A", exposure: 1.06 },
    times: ["golden", "dusk", "night", "day"], skyline: "pagodas", skyCol: ["#8A7AA8", "#C8A8C8"],
    weather: ["petals", "petals", "none"], sites: ["pagoda", "market", "orchard", "statues", "village"], props: ["cherry", "cherry", "bamboo", "lamp"],
    foes: ["bonebow", "hexer", "ghoul", "bat", "brute"], boss: { base: "brute", name: "The Oni Shogun", color: "#E8402E" },
    ambient: ["chimes", "birds"], music: { styles: ["M06", "M18", "M03"], bpm: 114, root: 63 }, tint: "#A84A6A",
  },
  {
    id: "redrock", name: "Redrock Gulch", tagline: "Outlaw skeletons and scorpions of the mesas", accent: "#FF8A4A",
    pal: { top: "#C8784A", soil: "#B0603A", sand: "#D89A6A", clay: "#B85A3A", stone: "#A86A4A", cobble: "#B8805A", plank: "#8A5A36", roof: "#6A4A36", brick: "#9A4A32", leaves: "#6A8A3A", sandstone: "#C88A5A", accent: "#E8402E", accent2: "#F5D36A", cactus: "#4E8E48" },
    topKind: "sand", liquid: "water", liquidColor: "#4A9AC8", under: { soft: "clay", mid: "sandstone", deep: "granite" },
    sky: { top: "#3A7AD8", mid: "#A8C8E8", bot: "#FFD8A8", fog: "#E8C8A0", sun: "#FFF0D0", light: "#FFE6C8", ground: "#A8704A", exposure: 1.06 },
    times: ["golden", "day", "dusk"], skyline: "mesas", skyCol: ["#B0603A", "#D08A5A"],
    weather: ["none", "dust"], sites: ["saloon", "mine", "quarry", "camp", "fort"], props: ["cactus", "cactus", "deadTree", "boulder"],
    foes: ["bonebow", "crab", "ghoul", "boomcap", "brute"], boss: { base: "spider", name: "Deadeye Scorpia", color: "#E8702A" },
    ambient: ["wind", "crows"], music: { styles: ["M14", "M17", "M04"], bpm: 120, root: 58 }, tint: "#9A5A3A",
  },
  {
    id: "frostfang", name: "Frostfang Fjord", tagline: "The barrow-dead march on the longhouses", accent: "#5AB8FF",
    pal: { top: "#8AB87A", soil: "#5A4A3E", stone: "#7A8088", cobble: "#8A909A", plank: "#7A5436", roof: "#5A3A2A", leaves: "#2E5E3E", leaves2: "#4E7E4E", accent: "#C83A3A", accent2: "#E8C85A", brick: "#6A5A52" },
    topKind: "grass", liquid: "water", liquidColor: "#3A7AA8", under: { soft: "gravel", mid: "stone", deep: "granite" },
    sky: { top: "#4A7AB8", mid: "#98B8D8", bot: "#D8E8F0", fog: "#B8C8D8", sun: "#FFF8E8", light: "#EEF0F0", ground: "#5A6A5A", exposure: 1.0 },
    times: ["dusk", "day", "night"], skyline: "fjords", skyCol: ["#5A6A7A", "#8A9AAA"],
    weather: ["snow", "none", "rain"], sites: ["longhouse", "harbor", "fort", "graveyard", "camp"], props: ["pine", "pine", "boulder", "totem"],
    foes: ["ghoul", "brute", "bonebow", "wisp", "bat"], boss: { base: "brute", name: "Jarl Grimfrost", color: "#8AB8E8" },
    ambient: ["waves", "wind", "drums"], music: { styles: ["M13", "M17", "M11"], bpm: 112, root: 55 }, tint: "#5A6A8A",
  },
  {
    id: "abyss", name: "Abyssal Ruins", tagline: "The drowned temples rise, and so do their keepers", accent: "#3FE0C8",
    pal: { top: "#E8D8A8", soil: "#C8B888", sand: "#EEDDB0", stone: "#A8B8C0", cobble: "#B8C8D0", marble: "#EEF4F8", leaves: "#3AAE8A", leaves2: "#FF8A7A", accent: "#3FE0C8", accent2: "#FFD23F", roof: "#3A8AA8", plank: "#9A8A6A", crystal: "#5AF0E0" },
    topKind: "sand", liquid: "water", liquidColor: "#22B8C8", under: { soft: "sand", mid: "stone", deep: "granite" },
    sky: { top: "#2A8AD8", mid: "#7AD0E8", bot: "#E0FAFF", fog: "#B8E8F0", sun: "#FFFFF0", light: "#F0FFFF", ground: "#9ABAB0", exposure: 1.05 },
    times: ["day", "golden", "dusk"], skyline: "columns", skyCol: ["#7AB8C8", "#A8D8E0"],
    weather: ["bubbles", "none"], sites: ["temple", "statues", "ruins", "harbor", "wreck"], props: ["column", "column", "palm", "crystal"],
    foes: ["crab", "slime", "wisp", "ghoul", "hexer"], boss: { base: "spider", name: "The Leviathan Crab", color: "#3FE0C8" },
    ambient: ["waves", "bubbles"], music: { styles: ["M15", "M06", "M13"], bpm: 112, root: 64 }, tint: "#3A8A8A",
  },
  {
    id: "sugar", name: "Sugarrush Town", tagline: "Gummy monsters have the candy town surrounded", accent: "#FF6FA8",
    pal: { top: "#FFB8D8", soil: "#8A4A2E", stone: "#E8C8D8", cobble: "#F0D8E8", plank: "#C88A5A", brick: "#E86A8A", mortar: "#FFFFFF", roof: "#7AD0FF", leaves: "#FF8AC8", leaves2: "#9BFF7A", accent: "#FF5C8A", accent2: "#7FE3FF", sand: "#FFE0A8", clay: "#E88A6A" },
    topKind: "candy", liquid: "water", liquidColor: "#FF8AC8",
    sky: { top: "#7AB8FF", mid: "#C8D8FF", bot: "#FFE8F5", fog: "#FFD8EC", sun: "#FFFFFF", light: "#FFF0F8", ground: "#C88AA8", exposure: 1.08 },
    times: ["day", "golden"], skyline: "candy", skyCol: ["#E88AB8", "#FFB8D8"],
    weather: ["none", "sparks"], sites: ["village", "market", "fort", "orchard", "camp"], props: ["lolly", "lolly", "boulder", "lamp"],
    foes: ["slime", "boomcap", "ghoul", "bat", "brute"], boss: { base: "slime", name: "The Gummy Kaiju", color: "#FF5C8A" },
    ambient: ["chimes", "birds"], music: { styles: ["M05", "M06", "M01"], bpm: 130, root: 65 }, tint: "#C84A8A",
  },
  {
    id: "gearworks", name: "Gearworks City", tagline: "The clockwork army switched sides", accent: "#FFB627",
    pal: { top: "#7A6A5A", soil: "#5A4A3E", stone: "#7A7068", cobble: "#8A8078", metal: "#B08A5A", brick: "#8A4A3A", plank: "#7A5A3E", roof: "#4A5A6A", accent: "#FFB627", accent2: "#5AB8C8", leaves: "#5A7A4A", window: "#FFD97A" },
    topKind: "metal", liquid: "goo", liquidColor: "#5A8A6A",
    sky: { top: "#5A6A7A", mid: "#A89A8A", bot: "#E8C8A0", fog: "#B0A090", sun: "#FFE8C0", light: "#FFE8C8", ground: "#5A5048", exposure: 1.04 },
    times: ["golden", "day", "dusk"], skyline: "towers", skyCol: ["#6A5A4A", "#8A7A6A"],
    weather: ["none", "sparks", "dust"], sites: ["market", "quarry", "fort", "village", "mine"], props: ["pipe", "pipe", "lamp", "boulder"],
    foes: ["ghoul", "bat", "golem", "bonebow", "boomcap"], boss: { base: "golem", name: "The Steam Tyrant", color: "#FFB627" },
    ambient: ["gears", "beeps"], music: { styles: ["M17", "M11", "M20"], bpm: 124, root: 57 }, tint: "#8A6A3A",
  },
  {
    id: "lunar", name: "Lunar Colony", tagline: "Low-gravity craters crawling with the hive", accent: "#B8C8FF", gravity: 18,
    pal: { top: "#C8C8D0", soil: "#9A9AA4", gravel: "#8A8A94", stone: "#7A7A84", cobble: "#8A8A94", metal: "#C8D0E0", accent: "#5AB8FF", accent2: "#FFE45C", plank: "#8A8A9A", roof: "#E8E8F0", window: "#7CF5FF", granite: "#6A6A7A", curse: "#5AFF8A" },
    topKind: "rock", liquid: "void", liquidColor: "#000000", under: { soft: "gravel", mid: "stone", deep: "granite" },
    sky: { top: "#05060E", mid: "#10122A", bot: "#2A2E4A", fog: "#1A1C30", sun: "#FFFFFF", light: "#E8EEFF", ground: "#4A4A5A", exposure: 1.1 },
    times: ["night", "day"], skyline: "craters", skyCol: ["#5A5A6A", "#7A7A8A"],
    weather: ["none", "dust"], sites: ["camp", "quarry", "mine", "fort", "ruins"], props: ["boulder", "boulder", "crystal", "lamp"],
    foes: ["spider", "slime", "wisp", "boomcap", "golem"], boss: { base: "spider", name: "The Hive Mind", color: "#5AFF8A" },
    ambient: ["beeps", "wind"], music: { styles: ["M20", "M10", "M09"], bpm: 126, root: 53 }, tint: "#4A7A6A",
  },
  {
    id: "skyhold", name: "Skyhold Bastion", tagline: "Castles in the clouds, and the storm that rules them", accent: "#FFE45C",
    pal: { top: "#9BE08A", soil: "#B8A888", stone: "#D8D8E8", cobble: "#E8E8F5", marble: "#FFFFFF", brick: "#D8C8B8", roof: "#5A8AE0", leaves: "#7AD08A", leaves2: "#FFE45C", accent: "#5A8AE0", accent2: "#FFD23F" },
    topKind: "grass", liquid: "void", liquidColor: "#000000",
    sky: { top: "#4A90F0", mid: "#A8D0FF", bot: "#FFFFFF", fog: "#E0F0FF", sun: "#FFFFF0", light: "#FFFFF5", ground: "#C8D8E8", exposure: 1.06 },
    times: ["day", "golden", "dusk"], skyline: "islands", skyCol: ["#C8D8F0", "#E8F0FF"],
    weather: ["none", "petals"], sites: ["fort", "statues", "orchard", "ruins", "temple"], props: ["oak", "column", "statue", "lamp"],
    foes: ["bat", "wisp", "hexer", "golem", "bonebow"], boss: { base: "bat", name: "The Storm Harpy", color: "#5A8AE0" },
    ambient: ["wind", "chimes"], music: { styles: ["M13", "M01", "M06"], bpm: 118, root: 66 }, tint: "#6A7AC8",
  },
  {
    id: "dragonspine", name: "Dragonspine Peaks", tagline: "Monasteries on the cliffs where the wyrm nests", accent: "#FF4F5A",
    pal: { top: "#6AAE5A", soil: "#6A5040", stone: "#8A8078", cobble: "#9A9088", plank: "#8A3A2A", roof: "#C83A2A", brick: "#A84A3A", leaves: "#3A7A4A", leaves2: "#E8A83A", accent: "#E8402E", accent2: "#FFD23F", marble: "#E8D8C0", lamp: "#FF8A4A", granite: "#8A6A6A" },
    topKind: "grass", liquid: "water", liquidColor: "#3A8AA0",
    sky: { top: "#4A6AB0", mid: "#A0A8D0", bot: "#F0D8C8", fog: "#C8C0D0", sun: "#FFF0E0", light: "#FFEEDD", ground: "#6A6A5A", exposure: 1.02 },
    times: ["golden", "dusk", "day", "night"], skyline: "cliffs", skyCol: ["#6A6A7A", "#9A9AA8"],
    weather: ["none", "rain", "petals"], sites: ["pagoda", "temple", "fort", "mine", "statues"], props: ["pine", "bamboo", "statue", "lamp"],
    foes: ["hexer", "brute", "bat", "bonebow", "golem"], boss: { base: "bat", name: "The Ember Wyrm", color: "#FF4F5A" },
    ambient: ["wind", "chimes", "drums"], music: { styles: ["M13", "M07", "M11"], bpm: 114, root: 56 }, tint: "#9A3A3A",
  },
  {
    id: "neonpunk", name: "Neon District", tagline: "Glitched machines rule the rain-soaked streets", accent: "#FF5CE1",
    pal: { top: "#2A2A3E", soil: "#2A2238", stone: "#3A3A52", cobble: "#4A4A62", metal: "#5A6078", brick: "#3A2E4A", mortar: "#1A1A2A", plank: "#4A3A5A", roof: "#1E1E30", accent: "#FF5CE1", accent2: "#3DF5FF", lamp: "#FF5CE1", window: "#7CF5FF", crystal: "#3DF5FF", leaves: "#3A8A7A", curse: "#3DF5FF" },
    topKind: "neon", liquid: "water", liquidColor: "#2A3AA8",
    sky: { top: "#0A0A22", mid: "#2A1A4A", bot: "#6A2A6A", fog: "#2A1A3A", sun: "#FFD0FF", light: "#D8C8FF", ground: "#1A1A2A", exposure: 1.18 },
    times: ["night", "night", "dusk"], skyline: "city", skyCol: ["#2A2A4A", "#3A2A5A"],
    weather: ["rain", "none"], sites: ["market", "fort", "village", "quarry", "camp"], props: ["neonSign", "lamp", "pipe", "boulder"],
    foes: ["ghoul", "bat", "hexer", "golem", "boomcap"], boss: { base: "hexer", name: "The Glitch Overlord", color: "#3DF5FF" },
    ambient: ["beeps", "gears"], music: { styles: ["M10", "M19", "M12"], bpm: 132, root: 54 }, tint: "#7A3AAA",
  },
  {
    id: "throne", name: "The Shadow Throne", tagline: "The citadel at the heart of the rift — end it here", accent: "#FFD23F",
    pal: { top: "#5A4A3A", soil: "#4A3A2E", stone: "#6A5E58", cobble: "#7A6E66", marble: "#E8DCC8", brick: "#6A3A3A", mortar: "#2A1E1E", plank: "#5A3A2A", roof: "#3A1E2E", leaves: "#4A3A4A", leaves2: "#FFD23F", accent: "#B05CFF", accent2: "#FFD23F", sandstone: "#8A7A5A", lamp: "#FFB040", obsidian: "#150E1E", curse: "#FF4FD8" },
    topKind: "ash", liquid: "lava", liquidColor: "#B05CFF", under: { soft: "gravel", mid: "cobble", deep: "obsidian" },
    sky: { top: "#100818", mid: "#3A1A3A", bot: "#8A3A5A", fog: "#3A1A2E", sun: "#FFD8A8", light: "#E8C8D8", ground: "#2A1E26", exposure: 1.12 },
    times: ["dusk", "night", "golden"], skyline: "gold", skyCol: ["#3A2A3A", "#5A3A4A"],
    weather: ["embers", "sparks", "none"], sites: ["temple", "statues", "fort", "graveyard", "pyramid"], props: ["column", "statue", "deadTree", "lamp"],
    foes: ["hexer", "brute", "wisp", "golem", "ghoul"], boss: { base: "hexer", name: "The Shadow King", color: "#FF4FD8" },
    ambient: ["drums", "chimes"], music: { styles: ["M12", "M04", "M20"], bpm: 128, root: 51 }, tint: "#6A2A6A",
  },
];
export const WORLDS: World[] = LIST.map((w, i) => W(w, i));

export const STAGES_PER_WORLD = 60;
export const DESIGNED_STAGES = WORLDS.length * STAGES_PER_WORLD;
export const worldOf = (id: WorldId) => WORLDS.find((w) => w.id === id) ?? WORLDS[0];
