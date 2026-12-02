// Pixel Snake Saga — the 20 lands of the saga. Each land has its own ground, border scenery, rim props, weather,
// light, feast fruit, music band and two bosses (a Guardian at stage 25, the Warden at stage 50 of the land).
export type Edge = "water" | "sea" | "toxic" | "dunes" | "ice" | "lava" | "neon" | "candy" | "fog" | "void" | "pit" | "clouds" | "space";
export type Deco = "grass" | "flower" | "pebble" | "shell" | "star" | "crack" | "ember" | "rune" | "gear" | "bolt" | "sprinkle" | "bone" | "crystal" | "leaf" | "petal" | "snow" | "moss" | "spot" | "glow";
export type Tile = "noise" | "checker" | "grid" | "plates" | "bricks" | "hexes" | "scales" | "waves";
export type Rim = "fence" | "mushrooms" | "cacti" | "coral" | "pines" | "lavarocks" | "neonposts" | "canes" | "graves" | "lanterns" | "crystals" | "gears" | "puffs" | "glowshrooms" | "pillars" | "blossoms" | "rocks" | "blocks" | "antennas" | "spires";
export type Ambient = "petals" | "fireflies" | "sand" | "bubbles" | "snow" | "embers" | "neon" | "sprinkles" | "wisps" | "leaves" | "sparkle" | "steam" | "feathers" | "rain" | "dust" | "confetti" | "stars";
export type Mod = "quicksand" | "wind" | "boostpads" | "ice" | "lava" | "night" | "fog" | "spikes" | "storm" | "meteors";
export type Mode = "maj" | "min" | "dor" | "mix" | "lyd" | "phr" | "hmin" | "pent";
export type Band = "bright" | "swamp" | "desert" | "surf" | "frost" | "forge" | "synth" | "sweet" | "spooky" | "temple" | "cavern" | "machine" | "sky" | "lumen" | "tomb" | "bloom" | "storm" | "toy" | "space" | "dragon";

export interface Land {
  id: string; name: string; tagline: string;
  /** ground: base, second, shade, light */
  ground: [string, string, string, string];
  tile: Tile;
  deco: Deco[]; decoColors: string[];
  edge: Edge; edgeColors: [string, string, string];
  rim: Rim; rimColors: [string, string, string];
  ambient: Ambient; ambientColor: string;
  /** base darkness 0..1 (the night mod adds more) and the colour light is tinted with */
  dark: number; tint: string;
  fruit: { name: string; colors: [string, string, string] };
  music: { band: Band; root: number; mode: Mode; bpm: number };
  bosses: [string, string];
  /** boss skin: the hero look it borrows */
  bossHero: [number, number];
  mods: Mod[];
}

const L = (l: Land) => l;
export const LANDS: Land[] = [
  L({ id: "meadow", name: "Meadow Hollow", tagline: "Where every saga starts", ground: ["#5fbf4a", "#6fcd55", "#3f9a3a", "#93e06a"], tile: "noise",
    deco: ["grass", "flower", "pebble", "grass"], decoColors: ["#ffe25c", "#ff7bb0", "#ffffff", "#9fd7ff"], edge: "water", edgeColors: ["#2f7fd6", "#4fa6f0", "#bfe8ff"],
    rim: "fence", rimColors: ["#a9663a", "#d08a4f", "#6b3a1f"], ambient: "petals", ambientColor: "#ffd1e6", dark: 0, tint: "#fff6d8",
    fruit: { name: "Apple", colors: ["#ff4b4b", "#c61f2f", "#5fd34a"] }, music: { band: "bright", root: 60, mode: "maj", bpm: 118 },
    bosses: ["Thornback", "Mossjaw"], bossHero: [0, 10], mods: [] }),
  L({ id: "mushroom", name: "Mushroom Mire", tagline: "Spores, puddles and sticky mud", ground: ["#3d8f6e", "#4aa07c", "#2b6b54", "#6fc49a"], tile: "noise",
    deco: ["moss", "spot", "grass", "pebble"], decoColors: ["#b46bff", "#ff9e5e", "#d6ffe9", "#7a4a2a"], edge: "toxic", edgeColors: ["#4b2e6e", "#7a4fb0", "#c9a4ff"],
    rim: "mushrooms", rimColors: ["#e2453c", "#fff1e0", "#7a2a2a"], ambient: "fireflies", ambientColor: "#d9ff7a", dark: 0.12, tint: "#e8d4ff",
    fruit: { name: "Glowberry", colors: ["#b86bff", "#7a2ed6", "#7affc7"] }, music: { band: "swamp", root: 57, mode: "dor", bpm: 104 },
    bosses: ["Sporeling", "Fungus Rex"], bossHero: [10, 3], mods: ["quicksand"] }),
  L({ id: "dunes", name: "Sandscale Dunes", tagline: "Hot sand and howling wind", ground: ["#e8b36a", "#f0c07a", "#c98f4c", "#f8d898"], tile: "waves",
    deco: ["pebble", "bone", "crack", "pebble"], decoColors: ["#b07a40", "#fff4dc", "#9a6232", "#d88a3a"], edge: "dunes", edgeColors: ["#c47a3a", "#dd9a52", "#f6cf8a"],
    rim: "cacti", rimColors: ["#3f9a4a", "#6fcd65", "#24602e"], ambient: "sand", ambientColor: "#f6d9a0", dark: 0, tint: "#ffe3b0",
    fruit: { name: "Golden date", colors: ["#c9732f", "#8a4a1c", "#5fae3a"] }, music: { band: "desert", root: 62, mode: "phr", bpm: 112 },
    bosses: ["Dustfang", "Sandwyrm Sahra"], bossHero: [8, 11], mods: ["wind"] }),
  L({ id: "coral", name: "Coral Shallows", tagline: "Warm tide pools and fast currents", ground: ["#f3dca6", "#f8e7bb", "#d9bd82", "#fff3d2"], tile: "noise",
    deco: ["shell", "star", "pebble", "shell"], decoColors: ["#ff8fa3", "#ffb347", "#ffffff", "#7fd6ff"], edge: "sea", edgeColors: ["#1c8fc9", "#3fc0e6", "#c9f6ff"],
    rim: "coral", rimColors: ["#ff6f8f", "#ffa3b9", "#b8325a"], ambient: "bubbles", ambientColor: "#d9f6ff", dark: 0, tint: "#e8fbff",
    fruit: { name: "Pearlfruit", colors: ["#fff0f6", "#ff9ec0", "#7fd6ff"] }, music: { band: "surf", root: 64, mode: "mix", bpm: 124 },
    bosses: ["Reefstriker", "Leviathan Lulu"], bossHero: [7, 4], mods: ["boostpads"] }),
  L({ id: "frost", name: "Frostfang Peaks", tagline: "Slippery ice under a silver sky", ground: ["#dbeefa", "#e9f6ff", "#b6d4ea", "#ffffff"], tile: "noise",
    deco: ["snow", "crystal", "pebble", "snow"], decoColors: ["#ffffff", "#9fdcff", "#8aa6c0", "#c6f0ff"], edge: "ice", edgeColors: ["#6aa8d6", "#9cd0f0", "#e6f7ff"],
    rim: "pines", rimColors: ["#2f6b5a", "#4a8f74", "#ffffff"], ambient: "snow", ambientColor: "#ffffff", dark: 0.05, tint: "#d8f0ff",
    fruit: { name: "Frostberry", colors: ["#7fd0ff", "#3a8fd6", "#ffffff"] }, music: { band: "frost", root: 65, mode: "lyd", bpm: 100 },
    bosses: ["Icicle", "Glacius the Frostcoil"], bossHero: [3, 4], mods: ["ice"] }),
  L({ id: "ember", name: "Ember Caverns", tagline: "Glowing cracks and rivers of lava", ground: ["#3a2a2e", "#46323a", "#2a1c20", "#5a4048"], tile: "bricks",
    deco: ["crack", "ember", "pebble", "crack"], decoColors: ["#ff7a2a", "#ffd04a", "#5a3a3a", "#ff4a1a"], edge: "lava", edgeColors: ["#d6361a", "#ff7a1a", "#ffe07a"],
    rim: "lavarocks", rimColors: ["#4a3036", "#6a464e", "#ff8a3a"], ambient: "embers", ambientColor: "#ffb04a", dark: 0.35, tint: "#ffb07a",
    fruit: { name: "Fire pepper", colors: ["#ff3a1a", "#b81a10", "#3fae3a"] }, music: { band: "forge", root: 57, mode: "hmin", bpm: 132 },
    bosses: ["Cinder", "Magmaw"], bossHero: [2, 11], mods: ["lava"] }),
  L({ id: "neon", name: "Neon Arcade City", tagline: "Lights out, colours on", ground: ["#15183a", "#1b1f48", "#0e1028", "#262b62"], tile: "grid",
    deco: ["bolt", "glow", "pebble", "glow"], decoColors: ["#3ff0ff", "#ff3fd0", "#ffe23f", "#7a5aff"], edge: "neon", edgeColors: ["#0a0b1e", "#2a1a5a", "#ff3fd0"],
    rim: "neonposts", rimColors: ["#3ff0ff", "#ff3fd0", "#1b1f48"], ambient: "neon", ambientColor: "#7affff", dark: 0.45, tint: "#c4a8ff",
    fruit: { name: "Pixel cherry", colors: ["#ff3fd0", "#a01a8a", "#3ff0ff"] }, music: { band: "synth", root: 57, mode: "min", bpm: 128 },
    bosses: ["Glitch", "Voltra Prime"], bossHero: [4, 6], mods: ["night"] }),
  L({ id: "candy", name: "Candy Kingdom", tagline: "Sweet, sticky and super fast", ground: ["#ffd3ea", "#ffe2f1", "#f2a9cc", "#fff3fa"], tile: "checker",
    deco: ["sprinkle", "sprinkle", "star", "sprinkle"], decoColors: ["#ff5fa2", "#5fd3ff", "#ffe25f", "#8f6bff"], edge: "candy", edgeColors: ["#7a3a1f", "#a6582c", "#ffe0f0"],
    rim: "canes", rimColors: ["#ff3f5f", "#ffffff", "#c41f3a"], ambient: "sprinkles", ambientColor: "#ffffff", dark: 0, tint: "#fff0f8",
    fruit: { name: "Gumdrop", colors: ["#7fe05a", "#3a9a2a", "#ffffff"] }, music: { band: "sweet", root: 67, mode: "maj", bpm: 136 },
    bosses: ["Taffy", "Queen Sugarcoil"], bossHero: [1, 11], mods: ["boostpads", "quicksand"] }),
  L({ id: "haunted", name: "Haunted Hollow", tagline: "Something hisses in the fog", ground: ["#4a4560", "#55506c", "#36324a", "#6c6688"], tile: "noise",
    deco: ["bone", "rune", "pebble", "grass"], decoColors: ["#e6e0ff", "#7affc9", "#2a2638", "#8a7aa8"], edge: "fog", edgeColors: ["#2a2638", "#4a4466", "#a59ccf"],
    rim: "graves", rimColors: ["#8a86a0", "#b4b0c8", "#4a4660"], ambient: "wisps", ambientColor: "#9affdb", dark: 0.6, tint: "#a8ffe0",
    fruit: { name: "Ghost plum", colors: ["#c9b4ff", "#7a5ad6", "#ffffff"] }, music: { band: "spooky", root: 55, mode: "hmin", bpm: 96 },
    bosses: ["Wisp", "Phantom Hiss"], bossHero: [9, 6], mods: ["fog", "night"] }),
  L({ id: "jade", name: "Jade Temple", tagline: "Lanterns, koi ponds and spike tiles", ground: ["#5aa88a", "#66b596", "#3f8a6e", "#8fd4b4"], tile: "hexes",
    deco: ["leaf", "petal", "pebble", "leaf"], decoColors: ["#2f7a5a", "#ff9ec0", "#e8f0d8", "#ffd04a"], edge: "water", edgeColors: ["#1f6f8a", "#3a9ab4", "#ff8a3a"],
    rim: "lanterns", rimColors: ["#e2342c", "#ffd04a", "#7a1a1a"], ambient: "petals", ambientColor: "#ffc4d8", dark: 0.05, tint: "#ffeccc",
    fruit: { name: "Lychee", colors: ["#ff6a7a", "#c42a3a", "#fff0e0"] }, music: { band: "temple", root: 62, mode: "pent", bpm: 108 },
    bosses: ["Lotus", "Jade Emperor Long"], bossHero: [5, 11], mods: ["spikes"] }),
  L({ id: "crystal", name: "Crystal Caves", tagline: "Shimmering gems in the dark", ground: ["#2c2050", "#35285e", "#1e163a", "#4a3a80"], tile: "noise",
    deco: ["crystal", "glow", "pebble", "crystal"], decoColors: ["#7af0ff", "#ff7af0", "#4a3a80", "#b48aff"], edge: "void", edgeColors: ["#0e0a1e", "#1e163a", "#7a5aff"],
    rim: "crystals", rimColors: ["#7af0ff", "#b48aff", "#3a2a7a"], ambient: "sparkle", ambientColor: "#b4f6ff", dark: 0.5, tint: "#b4a8ff",
    fruit: { name: "Gem grape", colors: ["#7af0ff", "#2a9ad6", "#ff7af0"] }, music: { band: "cavern", root: 59, mode: "min", bpm: 98 },
    bosses: ["Shard", "Prismatic Orroth"], bossHero: [3, 9], mods: ["night", "spikes"] }),
  L({ id: "factory", name: "Clockwork Works", tagline: "Gears grind, belts zoom", ground: ["#7a8494", "#868fa0", "#5c6474", "#a4adbc"], tile: "plates",
    deco: ["gear", "bolt", "pebble", "gear"], decoColors: ["#c9a24a", "#4ad6ff", "#4a5260", "#e8e8f0"], edge: "pit", edgeColors: ["#1e2228", "#2e343e", "#c9a24a"],
    rim: "gears", rimColors: ["#c9a24a", "#8a6a2a", "#e8d48a"], ambient: "steam", ambientColor: "#e8eef6", dark: 0.08, tint: "#e8f0ff",
    fruit: { name: "Copper bean", colors: ["#e08a3a", "#9a4a1a", "#ffe0a0"] }, music: { band: "machine", root: 58, mode: "dor", bpm: 126 },
    bosses: ["Cog", "Ironcoil 9000"], bossHero: [6, 11], mods: ["boostpads", "spikes"] }),
  L({ id: "sky", name: "Sky Isles", tagline: "Islands above the clouds", ground: ["#7ad65a", "#88e266", "#5ab446", "#aaf088"], tile: "noise",
    deco: ["grass", "flower", "flower", "pebble"], decoColors: ["#ffffff", "#ffd04a", "#ff9ec0", "#9fd7ff"], edge: "clouds", edgeColors: ["#8fd0ff", "#c4e8ff", "#ffffff"],
    rim: "puffs", rimColors: ["#ffffff", "#dfeeff", "#a8c8e8"], ambient: "feathers", ambientColor: "#ffffff", dark: 0, tint: "#fffbe8",
    fruit: { name: "Cloudberry", colors: ["#ffe5f2", "#ffb4d6", "#a8e0ff"] }, music: { band: "sky", root: 64, mode: "lyd", bpm: 120 },
    bosses: ["Zephyr", "Stormcrest"], bossHero: [12 % 12, 4], mods: ["wind", "storm"] }),
  L({ id: "glowmarsh", name: "Glowmarsh", tagline: "The swamp that shines at night", ground: ["#17344a", "#1d3e56", "#0f2434", "#295a72"], tile: "noise",
    deco: ["moss", "glow", "spot", "grass"], decoColors: ["#3fffd0", "#7affff", "#2a6a8a", "#c4ff5a"], edge: "toxic", edgeColors: ["#0a1e2a", "#0f4a4a", "#3fffd0"],
    rim: "glowshrooms", rimColors: ["#3fffd0", "#c4ff5a", "#0f3a4a"], ambient: "fireflies", ambientColor: "#c4ff5a", dark: 0.65, tint: "#7affe0",
    fruit: { name: "Lumen pod", colors: ["#c4ff5a", "#5aa82a", "#3fffd0"] }, music: { band: "lumen", root: 56, mode: "dor", bpm: 102 },
    bosses: ["Glimmer", "Bog Lumina"], bossHero: [9, 10], mods: ["night", "quicksand"] }),
  L({ id: "tomb", name: "Pharaoh Tombs", tagline: "Traps under ancient sand", ground: ["#c9a46a", "#d4b077", "#a88650", "#e6c88e"], tile: "bricks",
    deco: ["rune", "crack", "pebble", "bone"], decoColors: ["#4a8ad6", "#7a5a2a", "#a88650", "#fff0d0"], edge: "pit", edgeColors: ["#2a1e10", "#4a3418", "#ffd04a"],
    rim: "pillars", rimColors: ["#e6c88e", "#c9a46a", "#4a8ad6"], ambient: "dust", ambientColor: "#ffe8b0", dark: 0.25, tint: "#ffd890",
    fruit: { name: "Golden fig", colors: ["#ffd04a", "#c48a1a", "#7a4a2a"] }, music: { band: "tomb", root: 60, mode: "phr", bpm: 110 },
    bosses: ["Scarab", "Pharaoh Asp"], bossHero: [11, 8], mods: ["spikes", "lava"] }),
  L({ id: "blossom", name: "Blossom Valley", tagline: "Petals on a spring breeze", ground: ["#9ad46e", "#a8de7c", "#7ab45a", "#c4ee9a"], tile: "noise",
    deco: ["petal", "flower", "grass", "petal"], decoColors: ["#ffb4d0", "#ffffff", "#ff7ab0", "#ffe25c"], edge: "water", edgeColors: ["#5a9ad6", "#8ac4f0", "#ffd4e8"],
    rim: "blossoms", rimColors: ["#ffb4d0", "#ff8ab8", "#6b3a2a"], ambient: "petals", ambientColor: "#ffc4dc", dark: 0, tint: "#fff0f6",
    fruit: { name: "Peach", colors: ["#ffb07a", "#ff7a6a", "#7ad65a"] }, music: { band: "bloom", root: 65, mode: "maj", bpm: 114 },
    bosses: ["Petal", "Sakura Seraph"], bossHero: [10, 1], mods: ["wind"] }),
  L({ id: "storm", name: "Storm Coast", tagline: "Thunder, rain and falling rocks", ground: ["#4f6a5a", "#5a7666", "#3a5246", "#76927e"], tile: "noise",
    deco: ["pebble", "crack", "grass", "pebble"], decoColors: ["#8aa69a", "#2a3a32", "#6a8a5a", "#c4d4cc"], edge: "sea", edgeColors: ["#1a3a52", "#2a5a76", "#d4e8f0"],
    rim: "rocks", rimColors: ["#6a7a82", "#8a9aa2", "#3a464e"], ambient: "rain", ambientColor: "#c4dcff", dark: 0.3, tint: "#c4d8f0",
    fruit: { name: "Sea grape", colors: ["#5a7aff", "#2a3aa8", "#a8f0ff"] }, music: { band: "storm", root: 55, mode: "min", bpm: 130 },
    bosses: ["Squall", "Tempest Kraken"], bossHero: [7, 6], mods: ["storm", "meteors"] }),
  L({ id: "toybox", name: "Toybox Town", tagline: "A playroom built for racing", ground: ["#e8c48e", "#f0d09c", "#c9a470", "#fae0b4"], tile: "plates",
    deco: ["star", "pebble", "sprinkle", "star"], decoColors: ["#ff4a4a", "#4a8aff", "#ffd04a", "#4ad66a"], edge: "pit", edgeColors: ["#5a3a2a", "#7a5034", "#ffd04a"],
    rim: "blocks", rimColors: ["#ff4a4a", "#4a8aff", "#ffd04a"], ambient: "confetti", ambientColor: "#ffffff", dark: 0, tint: "#fff6e8",
    fruit: { name: "Candy ball", colors: ["#ff4a8a", "#ffd04a", "#4ad6ff"] }, music: { band: "toy", root: 62, mode: "maj", bpm: 140 },
    bosses: ["Windup", "King Tinker"], bossHero: [6, 1], mods: ["boostpads", "spikes"] }),
  L({ id: "station", name: "Starfall Station", tagline: "Out where the meteors fly", ground: ["#3a4256", "#444d64", "#2a3040", "#5a6680"], tile: "plates",
    deco: ["bolt", "glow", "gear", "pebble"], decoColors: ["#4ad6ff", "#ff7a4a", "#8a96b4", "#c4ccdc"], edge: "space", edgeColors: ["#05060f", "#141a3a", "#ffffff"],
    rim: "antennas", rimColors: ["#c4ccdc", "#ff4a4a", "#5a6680"], ambient: "stars", ambientColor: "#ffffff", dark: 0.4, tint: "#c8d4ff",
    fruit: { name: "Star bit", colors: ["#ffe25c", "#ff9a2a", "#ffffff"] }, music: { band: "space", root: 57, mode: "lyd", bpm: 122 },
    bosses: ["Comet", "Nova Serpentis"], bossHero: [6, 4], mods: ["meteors", "night"] }),
  L({ id: "dragon", name: "Dragon's Crown", tagline: "The last climb of the saga", ground: ["#7a2a2a", "#8a3434", "#5a1c1e", "#a84a42"], tile: "scales",
    deco: ["rune", "ember", "crack", "ember"], decoColors: ["#ffd04a", "#ff7a2a", "#4a1416", "#ffb04a"], edge: "lava", edgeColors: ["#a8200f", "#ff6a1a", "#ffe07a"],
    rim: "spires", rimColors: ["#3a1416", "#ffd04a", "#7a2a2a"], ambient: "embers", ambientColor: "#ffc04a", dark: 0.25, tint: "#ffc89a",
    fruit: { name: "Dragonfruit", colors: ["#ff4a9a", "#c41a6a", "#7ad65a"] }, music: { band: "dragon", root: 55, mode: "hmin", bpm: 138 },
    bosses: ["Ashwing", "Ouroboros"], bossHero: [5, 2], mods: ["lava", "meteors", "storm"] }),
];

export const STAGES_PER_LAND = 50;
export const DESIGNED = LANDS.length * STAGES_PER_LAND; // 1000
