// Burrow Worms — the twenty lands. Each is a slice of the world seen from the side: a sky with its own scenery on
// top, then layer after layer of earth going down (each with its own colours), rocks the worms can't dig through,
// the dark back wall that shows inside tunnels and caverns, things buried in the soil, props that grow in the caves,
// the critters that fly in its sky, its band (music) and its hazards. A land holds 50 stages.
export type Band = "boombap" | "funk" | "bubble" | "afro" | "waltz" | "dembow" | "lofi" | "dream" | "dub" | "rock" | "ska" | "trap" | "tribal" | "bossa" | "spooky" | "polka" | "sky" | "space" | "temple" | "epic";
export type Mode = "maj" | "min" | "dor" | "mix" | "lyd" | "phr" | "hmin" | "pent";
/** lava: deadly pockets · rocks: more rock to wind round · dark: darker deep down · drips: falling stalactites in caves
 *  ice: slippery fast tunnels · lowgrav: floaty leaps · clay: heavy soil (slower digging) · night: a night sky */
export type Mod = "lava" | "rocks" | "dark" | "drips" | "ice" | "lowgrav" | "clay" | "night";
export type Scenery = "hills" | "mountains" | "dunes" | "city" | "trees" | "sea" | "spires" | "volcano" | "candy" | "islands" | "craters" | "blocks" | "graves" | "ruins" | "reef" | "pyramids" | "temples" | "ferns" | "shrooms" | "pines";
export type Prop = "tree" | "pine" | "palm" | "cactus" | "shroom" | "crystal" | "lolly" | "grave" | "lamp" | "coral" | "blocks" | "fern" | "pillar" | "flower" | "bush" | "bones" | "deadtree" | "kelp";
export type Deco = "pebbles" | "roots" | "bones" | "fossils" | "shells" | "crystals" | "candy" | "bricks" | "gears" | "coins" | "leaves" | "ice";
export type CaveProp = "glowshroom" | "crystal" | "stalactite" | "stalagmite" | "hangroot" | "coral" | "bones" | "pillar";
export type Critter = "butterfly" | "bee" | "bird" | "bat" | "fish" | "ghost" | "plane" | "ufo" | "firefly" | "leaf" | "gull" | "ptero" | "moth";

export interface Land {
  id: string; name: string;
  /** sky gradient: top, middle, horizon */
  sky: [string, string, string]; night: boolean; sun: string;
  /** far, middle and near scenery colours */
  hills: [string, string, string]; far: Scenery; mid: Scenery;
  props: Prop[];
  /** the top of the ground: highlight, top, under */
  grass: [string, string, string];
  /** four soil layers, top to bottom: base, dark, light */
  soil: [string, string, string][];
  rock: [string, string, string];
  rockStyle: "stone" | "bricks" | "stripes" | "crystal" | "studs";
  /** the back wall inside tunnels: base, dark, light */
  back: [string, string, string];
  deco: Deco[]; cave: CaveProp[];
  glow: string; crumbs: string[]; critter: Critter; critterCol: [string, string];
  music: { band: Band; root: number; mode: Mode; bpm: number };
  mods: Mod[];
  bosses: [string, string];
  /** the boss worm's colours: body, stripe, outline */
  bossCol: [string, string, string];
}

export const STAGES_PER_LAND = 50;
export const DESIGNED = 1000;

export const LANDS: Land[] = [
  {
    id: "meadow", name: "Meadow Burrows", sky: ["#4cb8ff", "#9ee2ff", "#e6f9ff"], night: false, sun: "#fff4b0",
    hills: ["#9ad6a8", "#62b46c", "#3f8f4a"], far: "hills", mid: "trees", props: ["tree", "bush", "flower"],
    grass: ["#b4ff7a", "#4cc44a", "#2e8a36"],
    soil: [["#8a5a3a", "#6e4428", "#a8744e"], ["#7a4a30", "#5e3622", "#946044"], ["#6a4030", "#4e2c20", "#82543e"], ["#5a3a34", "#40262a", "#704a40"]],
    rock: ["#8a8a9a", "#5e5e70", "#b4b4c4"], rockStyle: "stone", back: ["#3a2418", "#2a180e", "#4e3222"],
    deco: ["pebbles", "roots"], cave: ["glowshroom", "hangroot", "stalagmite"], glow: "#ffe08a",
    crumbs: ["#ff6a8a", "#ffd23f", "#7af0a0", "#7ad8ff"], critter: "butterfly", critterCol: ["#ffd23f", "#ff6a8a"],
    music: { band: "boombap", root: 60, mode: "maj", bpm: 92 }, mods: [], bosses: ["Mole King", "Old Gnasher"], bossCol: ["#c07a5a", "#8a4a3a", "#3a1a12"],
  },
  {
    id: "orchard", name: "Apple Orchard", sky: ["#6ab4ff", "#c4e6ff", "#fff0d8"], night: false, sun: "#fff0c0",
    hills: ["#b4d890", "#7cba5c", "#4e9a3e"], far: "hills", mid: "trees", props: ["tree", "tree", "bush"],
    grass: ["#c4ff80", "#62c844", "#3a8a2a"],
    soil: [["#9a5a34", "#7a4226", "#b8784a"], ["#8a4a2e", "#6a3420", "#a46040"], ["#7a3e2c", "#5a2a1e", "#94523c"], ["#6a3630", "#4a2222", "#80463e"]],
    rock: ["#9a8a7a", "#6a5e54", "#c4b4a2"], rockStyle: "stone", back: ["#40221a", "#2c160e", "#5a3224"],
    deco: ["roots", "roots", "pebbles", "leaves"], cave: ["hangroot", "glowshroom"], glow: "#ffd08a",
    crumbs: ["#ff4a4a", "#ffd23f", "#a0ff5a", "#ff9a3a"], critter: "bee", critterCol: ["#ffd23f", "#2a1a10"],
    music: { band: "funk", root: 65, mode: "mix", bpm: 104 }, mods: [], bosses: ["Root Gnasher", "Rotten Core"], bossCol: ["#8a3a2a", "#c05a3a", "#2a0e0a"],
  },
  {
    id: "candy", name: "Candy Crust", sky: ["#ff8ac8", "#ffc4e6", "#fff0f8"], night: false, sun: "#ffffff",
    hills: ["#ffc8e2", "#ff8ac0", "#e0609e"], far: "candy", mid: "candy", props: ["lolly", "lolly", "bush"],
    grass: ["#ffffff", "#ffd0ea", "#ff9ac8"],
    soil: [["#ffd88a", "#f0b860", "#fff0b0"], ["#8a4a2a", "#6a3418", "#a8603a"], ["#ff6aa8", "#d84a88", "#ff9ac8"], ["#7a3ac0", "#5a2a98", "#9a5ae0"]],
    rock: ["#ff5a7a", "#ffffff", "#ff9ab0"], rockStyle: "stripes", back: ["#5a2a3a", "#401a28", "#7a3a50"],
    deco: ["candy", "candy", "pebbles"], cave: ["crystal", "glowshroom"], glow: "#ff9ad0",
    crumbs: ["#ff4a8a", "#5ad0ff", "#ffe04a", "#8aff6a", "#c07aff"], critter: "butterfly", critterCol: ["#5ad0ff", "#ffffff"],
    music: { band: "bubble", root: 67, mode: "maj", bpm: 116 }, mods: [], bosses: ["Gummy Titan", "Licorice Lord"], bossCol: ["#ff4a8a", "#ffe04a", "#5a0e2a"],
  },
  {
    id: "dunes", name: "Sunbaked Dunes", sky: ["#ffa84a", "#ffd89a", "#fff0c8"], night: false, sun: "#fffbe0",
    hills: ["#f0c080", "#e0a050", "#c4843a"], far: "dunes", mid: "pyramids", props: ["cactus", "cactus", "bones"],
    grass: ["#fff0b0", "#f0c070", "#d8a050"],
    soil: [["#f0c070", "#d8a450", "#ffd890"], ["#e0a85a", "#c48a40", "#f4c478"], ["#c8783a", "#a85e2a", "#e0945a"], ["#a85a34", "#884224", "#c47448"]],
    rock: ["#d89a5a", "#a8703a", "#f0c08a"], rockStyle: "bricks", back: ["#5a3418", "#40220e", "#784824"],
    deco: ["fossils", "bones", "pebbles"], cave: ["stalagmite", "bones", "stalactite"], glow: "#ffc070",
    crumbs: ["#ff6a3a", "#ffe04a", "#7af0ff", "#ff8ac4"], critter: "bird", critterCol: ["#8a5a3a", "#ffd8a0"],
    music: { band: "afro", root: 62, mode: "phr", bpm: 100 }, mods: [], bosses: ["Sand Wyrm", "Dune Devourer"], bossCol: ["#e0a050", "#a86a2a", "#3a2008"],
  },
  {
    id: "tundra", name: "Frostbite Tundra", sky: ["#7aa8e0", "#c4dcf4", "#eef6ff"], night: false, sun: "#ffffff",
    hills: ["#dceaf8", "#b4cce8", "#8aa8d0"], far: "mountains", mid: "pines", props: ["pine", "pine", "crystal"],
    grass: ["#ffffff", "#e8f4ff", "#c0d8f0"],
    soil: [["#a8b8c8", "#8898a8", "#c8d8e8"], ["#7a8aa0", "#5e6e84", "#98a8bc"], ["#5a6a84", "#44526a", "#74849e"], ["#4a5070", "#363c58", "#62688a"]],
    rock: ["#8ad8ff", "#5ab0e8", "#d0f4ff"], rockStyle: "crystal", back: ["#1e2a40", "#141c2e", "#2c3c58"],
    deco: ["ice", "fossils", "pebbles"], cave: ["crystal", "stalactite", "stalagmite"], glow: "#bfe8ff",
    crumbs: ["#7af0ff", "#ffffff", "#ff8ac4", "#ffe04a"], critter: "bird", critterCol: ["#ffffff", "#5ab0e8"],
    music: { band: "waltz", root: 64, mode: "min", bpm: 84 }, mods: ["ice"], bosses: ["Frost Wyrm", "Glacier Maw"], bossCol: ["#8ad8ff", "#ffffff", "#14284a"],
  },
  {
    id: "jungle", name: "Jungle Ruins", sky: ["#3aa8b8", "#90e0d0", "#e0f8e0"], night: false, sun: "#fff8c0",
    hills: ["#4a9a5a", "#2e7a40", "#1e5a2e"], far: "trees", mid: "ruins", props: ["palm", "fern", "pillar"],
    grass: ["#9aff6a", "#3ab040", "#1e7a2e"],
    soil: [["#6a5030", "#4e3a20", "#86683e"], ["#5a4a2a", "#40341c", "#746038"], ["#4a3e2a", "#34281a", "#5e5038"], ["#3e3430", "#2a2220", "#524640"]],
    rock: ["#7a8a6a", "#566448", "#a0b08a"], rockStyle: "bricks", back: ["#1e2a18", "#141c0e", "#2c3c22"],
    deco: ["roots", "bricks", "pebbles"], cave: ["hangroot", "glowshroom", "pillar"], glow: "#a0ff8a",
    crumbs: ["#ff5a5a", "#ffd23f", "#5affc0", "#ff9a3a"], critter: "bird", critterCol: ["#ff4a4a", "#3ad0ff"],
    music: { band: "dembow", root: 57, mode: "dor", bpm: 96 }, mods: ["clay"], bosses: ["Temple Serpent", "Vine Strangler"], bossCol: ["#3a8a4a", "#d4b44a", "#0e2a14"],
  },
  {
    id: "shrooms", name: "Mushroom Hollow", sky: ["#140e38", "#34266a", "#6a4a8a"], night: true, sun: "#e8e0ff",
    hills: ["#3a2a5a", "#2a1e48", "#1e1438"], far: "hills", mid: "shrooms", props: ["shroom", "shroom", "fern"],
    grass: ["#7affd0", "#2ab08a", "#1a6a5a"],
    soil: [["#4a3a4a", "#362836", "#5e4a5e"], ["#3e3046", "#2c2034", "#52405a"], ["#342a44", "#241c32", "#463a58"], ["#2a2440", "#1c182e", "#3a3254"]],
    rock: ["#5a5a7a", "#3e3e58", "#7a7a9e"], rockStyle: "stone", back: ["#140e1e", "#0c0814", "#201830"],
    deco: ["roots", "pebbles"], cave: ["glowshroom", "glowshroom", "hangroot"], glow: "#7affe0",
    crumbs: ["#7affe0", "#ff7af0", "#ffe07a", "#9a8aff"], critter: "firefly", critterCol: ["#e8ff7a", "#5a4a2a"],
    music: { band: "lofi", root: 65, mode: "dor", bpm: 80 }, mods: ["dark", "night"], bosses: ["Spore Lord", "Myco Monarch"], bossCol: ["#b44aff", "#7affe0", "#1e0a38"],
  },
  {
    id: "crystal", name: "Crystal Caverns", sky: ["#241a54", "#6a3a8a", "#e07a9a"], night: false, sun: "#ffd0e0",
    hills: ["#5a3a7a", "#3e2a5e", "#2a1c44"], far: "mountains", mid: "spires", props: ["crystal", "crystal"],
    grass: ["#d0b4ff", "#8a6ae0", "#5a40a8"],
    soil: [["#5a5070", "#443c58", "#706890"], ["#4a4068", "#363050", "#5e5484"], ["#3e3060", "#2c2248", "#52447a"], ["#302458", "#201840", "#40346e"]],
    rock: ["#b07aff", "#7a4ae0", "#e0c0ff"], rockStyle: "crystal", back: ["#140e28", "#0c081a", "#221a3e"],
    deco: ["crystals", "pebbles"], cave: ["crystal", "crystal", "stalactite"], glow: "#c08aff",
    crumbs: ["#ff7af0", "#7af0ff", "#ffe07a", "#b0ff7a"], critter: "bat", critterCol: ["#3a2a5a", "#ff7af0"],
    music: { band: "dream", root: 59, mode: "lyd", bpm: 88 }, mods: ["dark"], bosses: ["Crystal Wyrm", "Prism Tyrant"], bossCol: ["#c08aff", "#7af0ff", "#1e0e3a"],
  },
  {
    id: "coral", name: "Coral Seabed", sky: ["#08407a", "#1a7ac0", "#5ac0e8"], night: false, sun: "#d0f8ff",
    hills: ["#2a8ab0", "#1a6a98", "#0e4a78"], far: "sea", mid: "reef", props: ["coral", "kelp", "coral"],
    grass: ["#fff0c0", "#f0c880", "#d8aa64"],
    soil: [["#f0d090", "#d8b470", "#fff0b8"], ["#d8b07a", "#bc925c", "#f0c890"], ["#a88a6a", "#8a6c50", "#c0a282"], ["#7a6a6a", "#5e5050", "#948282"]],
    rock: ["#ff8a7a", "#d85a5a", "#ffc0b0"], rockStyle: "stone", back: ["#0e2a3a", "#081c28", "#183e52"],
    deco: ["shells", "pebbles", "fossils"], cave: ["coral", "crystal"], glow: "#7affff",
    crumbs: ["#ffe04a", "#ff7ab0", "#7affc0", "#ffffff"], critter: "fish", critterCol: ["#ffb43a", "#ffffff"],
    music: { band: "dub", root: 55, mode: "mix", bpm: 90 }, mods: ["lowgrav"], bosses: ["Eel Emperor", "Abyss Lurker"], bossCol: ["#3ad0c0", "#ffe04a", "#0a2a2e"],
  },
  {
    id: "magma", name: "Magma Core", sky: ["#2e1010", "#7a2a1a", "#e0603a"], night: false, sun: "#ffb46a",
    hills: ["#5a2a2a", "#3e1c1c", "#2a1010"], far: "volcano", mid: "mountains", props: ["pillar", "crystal", "bones"],
    grass: ["#ffb45a", "#e05a2a", "#a03a1e"],
    soil: [["#4a3a3a", "#342828", "#5e4a4a"], ["#3e2e2e", "#2a1e1e", "#524040"], ["#3a2424", "#261616", "#4e3232"], ["#341c1c", "#220e0e", "#4a2828"]],
    rock: ["#2a2238", "#18121e", "#4a3e5a"], rockStyle: "crystal", back: ["#1a0a0a", "#100404", "#2a1210"],
    deco: ["crystals", "pebbles"], cave: ["stalagmite", "crystal", "stalactite"], glow: "#ff8a3a",
    crumbs: ["#ffe04a", "#ff8a3a", "#ffffff", "#ff5a7a"], critter: "moth", critterCol: ["#ff8a3a", "#ffe04a"],
    music: { band: "rock", root: 52, mode: "phr", bpm: 122 }, mods: ["lava", "dark"], bosses: ["Magma Wyrm", "Cinder Colossus"], bossCol: ["#ff6a2a", "#ffd04a", "#3a0a04"],
  },
  {
    id: "pirate", name: "Pirate Cove", sky: ["#3aa8ff", "#8ad4ff", "#d8f4ff"], night: false, sun: "#fffbe0",
    hills: ["#3a90c0", "#2a74a8", "#1a5a8a"], far: "sea", mid: "islands", props: ["palm", "palm", "bush"],
    grass: ["#fff4c8", "#f0d898", "#d8bc78"],
    soil: [["#f0d898", "#d8bc78", "#fff0c0"], ["#c8a070", "#aa8454", "#e0bc8c"], ["#8a6a4a", "#6e5236", "#a4825e"], ["#5a4a44", "#423432", "#705e58"]],
    rock: ["#8a9a9a", "#5e6e70", "#b4c4c4"], rockStyle: "stone", back: ["#2a2018", "#1c140e", "#3e3024"],
    deco: ["shells", "coins", "bones"], cave: ["stalagmite", "crystal", "bones"], glow: "#ffe07a",
    crumbs: ["#ffd23f", "#ff6a6a", "#7affc9", "#ffffff"], critter: "gull", critterCol: ["#ffffff", "#ffb43a"],
    music: { band: "ska", root: 60, mode: "mix", bpm: 132 }, mods: [], bosses: ["Captain Leech", "Kraken Crawler"], bossCol: ["#5a3a8a", "#ff5a5a", "#140a24"],
  },
  {
    id: "neon", name: "Neon Sewers", sky: ["#0a0a24", "#1a1448", "#3e1a6e"], night: true, sun: "#f0e8ff",
    hills: ["#2a2050", "#1e1640", "#141030"], far: "city", mid: "city", props: ["lamp", "lamp", "blocks"],
    grass: ["#8a8ab0", "#5a5a7e", "#3a3a56"],
    soil: [["#4a4a5a", "#363644", "#5e5e72"], ["#3e3a50", "#2c283c", "#524c68"], ["#36304a", "#262036", "#48405e"], ["#2e2844", "#201a32", "#3e3658"]],
    rock: ["#7a5a8a", "#5a3e6a", "#a07ab4"], rockStyle: "bricks", back: ["#100c1e", "#080612", "#1c162e"],
    deco: ["bricks", "gears", "pebbles"], cave: ["crystal", "pillar"], glow: "#ff4ad8",
    crumbs: ["#ff4ad8", "#4af0ff", "#ffe04a", "#7aff7a"], critter: "ufo", critterCol: ["#4af0ff", "#ff4ad8"],
    music: { band: "trap", root: 57, mode: "min", bpm: 140 }, mods: ["rocks", "night"], bosses: ["Sewer Slug", "Neon Hydra"], bossCol: ["#4af0ff", "#ff4ad8", "#0a0a24"],
  },
  {
    id: "dino", name: "Dino Valley", sky: ["#ff9a5a", "#ffc890", "#fff0c8"], night: false, sun: "#fff0b0",
    hills: ["#a86a4a", "#8a503a", "#6a3a2a"], far: "volcano", mid: "ferns", props: ["fern", "palm", "bones"],
    grass: ["#b4f06a", "#5aa83a", "#3a7a2a"],
    soil: [["#a8644a", "#884a34", "#c4805e"], ["#945440", "#743c2c", "#ae6c56"], ["#7a4438", "#5c2e26", "#94584a"], ["#623834", "#462424", "#7a4a44"]],
    rock: ["#9a8a7a", "#6e6054", "#c4b4a2"], rockStyle: "stone", back: ["#2e1810", "#200e08", "#44241a"],
    deco: ["bones", "fossils", "pebbles"], cave: ["bones", "stalagmite", "stalactite"], glow: "#ffd08a",
    crumbs: ["#ffd23f", "#ff6a4a", "#9aff5a", "#7af0ff"], critter: "ptero", critterCol: ["#8a5a8a", "#ffb47a"],
    music: { band: "tribal", root: 62, mode: "dor", bpm: 108 }, mods: ["drips"], bosses: ["Rex Worm", "Fossil Fiend"], bossCol: ["#6a9a3a", "#ffd04a", "#1a2a0a"],
  },
  {
    id: "autumn", name: "Autumn Hollow", sky: ["#ff8a5a", "#ffc49a", "#ffe8d0"], night: false, sun: "#fff4c0",
    hills: ["#d87a3a", "#b85a2a", "#8a3e1e"], far: "hills", mid: "trees", props: ["tree", "shroom", "bush"],
    grass: ["#ffc45a", "#e07a2a", "#a8501e"],
    soil: [["#7a4a2a", "#5e341c", "#94603a"], ["#6a3e26", "#4e2a18", "#845236"], ["#5a3424", "#422218", "#704634"], ["#4a2e26", "#341e1a", "#604036"]],
    rock: ["#8a7a6a", "#5e5248", "#b4a492"], rockStyle: "stone", back: ["#2a160c", "#1c0e06", "#3e2214"],
    deco: ["leaves", "roots", "pebbles"], cave: ["glowshroom", "hangroot"], glow: "#ffb46a",
    crumbs: ["#ff6a3a", "#ffd23f", "#a0ff5a", "#ff8ac4"], critter: "leaf", critterCol: ["#ff8a2a", "#c0401a"],
    music: { band: "bossa", root: 57, mode: "maj", bpm: 98 }, mods: [], bosses: ["Thorn Wyrm", "Harvest Horror"], bossCol: ["#c05a1a", "#ffb43a", "#2a0e04"],
  },
  {
    id: "graves", name: "Spooky Graves", sky: ["#120a22", "#2a1440", "#5a2a5a"], night: true, sun: "#e8ffd0",
    hills: ["#2a1a3a", "#1e1230", "#140a22"], far: "hills", mid: "graves", props: ["grave", "deadtree", "grave"],
    grass: ["#9a8ab8", "#5a4a7a", "#3a2e54"],
    soil: [["#4a3a5a", "#342844", "#5e4a72"], ["#3e3050", "#2c2040", "#524266"], ["#36284a", "#261a38", "#4a3a62"], ["#2e2244", "#1e1632", "#40325a"]],
    rock: ["#6a6a7a", "#4a4a5a", "#8a8a9e"], rockStyle: "bricks", back: ["#100a18", "#08040e", "#1c1228"],
    deco: ["bones", "pebbles", "coins"], cave: ["bones", "glowshroom", "stalactite"], glow: "#a0ff7a",
    crumbs: ["#a0ff7a", "#ff8a3a", "#c07aff", "#ffffff"], critter: "ghost", critterCol: ["#e8f0ff", "#5a4a7a"],
    music: { band: "spooky", root: 52, mode: "hmin", bpm: 100 }, mods: ["dark", "night"], bosses: ["Grave Crawler", "Bone Baron"], bossCol: ["#e0e0d0", "#7a4aa8", "#1a0a28"],
  },
  {
    id: "toys", name: "Toybox Town", sky: ["#5ac0ff", "#a8e0ff", "#f0fbff"], night: false, sun: "#fffbe0",
    hills: ["#ffa08a", "#7ab0ff", "#ffd24a"], far: "blocks", mid: "blocks", props: ["blocks", "lolly", "blocks"],
    grass: ["#9aff7a", "#3ac04a", "#2a8a3a"],
    soil: [["#ff7a6a", "#e05a4a", "#ffa090"], ["#ffd24a", "#e0b02a", "#ffe88a"], ["#6aa8ff", "#4a88e0", "#9ac8ff"], ["#8a6aff", "#6a4ae0", "#b09aff"]],
    rock: ["#ff4a4a", "#c02a2a", "#ff8a8a"], rockStyle: "studs", back: ["#2a2040", "#1c142e", "#3e3058"],
    deco: ["gears", "bricks", "candy"], cave: ["crystal", "stalagmite"], glow: "#ffe07a",
    crumbs: ["#ff4a4a", "#4a8aff", "#ffd23f", "#4ae07a"], critter: "plane", critterCol: ["#ffffff", "#4a8aff"],
    music: { band: "polka", root: 60, mode: "maj", bpm: 124 }, mods: ["rocks"], bosses: ["Robo Worm", "Tin Titan"], bossCol: ["#b4bcc8", "#ff4a4a", "#1e2430"],
  },
  {
    id: "sky", name: "Sky Gardens", sky: ["#6ab0ff", "#b4d8ff", "#ffe0f0"], night: false, sun: "#ffffff",
    hills: ["#ffd8ec", "#c8b4ff", "#9a8ae0"], far: "islands", mid: "trees", props: ["flower", "tree", "flower"],
    grass: ["#d0ff9a", "#7ae05a", "#4aa83a"],
    soil: [["#b08a6a", "#94704e", "#ccaa88"], ["#9a7860", "#7e5e46", "#b4927a"], ["#86685a", "#6a4e42", "#a08274"], ["#705a56", "#56423e", "#887270"]],
    rock: ["#e0e8f8", "#b0bcd8", "#ffffff"], rockStyle: "stone", back: ["#2a2440", "#1c182e", "#3e3658"],
    deco: ["roots", "pebbles", "crystals"], cave: ["crystal", "hangroot", "glowshroom"], glow: "#ffe0ff",
    crumbs: ["#ff8ad8", "#8ad8ff", "#ffe07a", "#b0ff8a"], critter: "bird", critterCol: ["#ff8ad8", "#ffffff"],
    music: { band: "sky", root: 55, mode: "lyd", bpm: 96 }, mods: [], bosses: ["Sky Wyrm", "Storm Serpent"], bossCol: ["#7ab4ff", "#ffffff", "#141e4a"],
  },
  {
    id: "moon", name: "Moon Crater", sky: ["#04040e", "#10102a", "#2a2a4a"], night: true, sun: "#ffffff",
    hills: ["#5a5a6a", "#44444e", "#2e2e3a"], far: "craters", mid: "craters", props: ["crystal", "lamp"],
    grass: ["#d8d8e8", "#9a9aac", "#74748a"],
    soil: [["#8a8a9a", "#6e6e7e", "#a4a4b4"], ["#74748a", "#5a5a6e", "#8e8ea4"], ["#5e5e78", "#46465e", "#787892"], ["#4a4a68", "#363650", "#606082"]],
    rock: ["#3a3a4a", "#24242e", "#5a5a6e"], rockStyle: "stone", back: ["#24243a", "#16162a", "#3a3a56"],
    deco: ["crystals", "pebbles"], cave: ["crystal", "stalagmite"], glow: "#7aff9a",
    crumbs: ["#7aff9a", "#7af0ff", "#ffe07a", "#ff7af0"], critter: "ufo", critterCol: ["#b4bcc8", "#7aff9a"],
    music: { band: "space", root: 57, mode: "min", bpm: 86 }, mods: ["lowgrav", "night", "dark"], bosses: ["Moon Crawler", "Void Wyrm"], bossCol: ["#5a5a8a", "#7aff9a", "#0a0a18"],
  },
  {
    id: "temple", name: "Golden Temple", sky: ["#ffc04a", "#ffe09a", "#fff4d8"], night: false, sun: "#fffbe0",
    hills: ["#e0b070", "#c89050", "#a87038"], far: "dunes", mid: "temples", props: ["pillar", "palm", "pillar"],
    grass: ["#fff0b0", "#f0cc70", "#d4aa50"],
    soil: [["#e8c080", "#cca060", "#ffd898"], ["#d4a464", "#b8884a", "#ecbc7c"], ["#b88454", "#9a6a3e", "#d09a6a"], ["#9a6a4a", "#7e5234", "#b4805e"]],
    rock: ["#ffd24a", "#c89a2a", "#fff09a"], rockStyle: "bricks", back: ["#3a2410", "#28180a", "#523418"],
    deco: ["bricks", "coins", "bones"], cave: ["pillar", "crystal"], glow: "#ffd24a",
    crumbs: ["#ffd23f", "#ff5a5a", "#5affc9", "#5ab4ff"], critter: "bee", critterCol: ["#ffd24a", "#3a2a0a"],
    music: { band: "temple", root: 62, mode: "hmin", bpm: 104 }, mods: ["rocks"], bosses: ["Golden Asp", "Pharaoh Wyrm"], bossCol: ["#ffd24a", "#3a8aff", "#2a1a04"],
  },
  {
    id: "dragon", name: "Dragon's Hoard", sky: ["#26081a", "#6a1a2a", "#e04a3a"], night: false, sun: "#ffb48a",
    hills: ["#4a1a2a", "#34101e", "#200812"], far: "volcano", mid: "mountains", props: ["crystal", "pillar", "bones"],
    grass: ["#ffe05a", "#e09a2a", "#a8601a"],
    soil: [["#5a3a3a", "#422828", "#704a4a"], ["#4e2e34", "#381e24", "#643e44"], ["#42242e", "#2e1620", "#56343e"], ["#381a2a", "#260e1c", "#4c2a3a"]],
    rock: ["#2a1a2e", "#160c1a", "#4a3450"], rockStyle: "crystal", back: ["#1a080e", "#0e0408", "#2a1018"],
    deco: ["coins", "bones", "crystals"], cave: ["crystal", "stalagmite", "stalactite"], glow: "#ff6a3a",
    crumbs: ["#ffd23f", "#ff6a3a", "#ff3a6a", "#ffffff"], critter: "bird", critterCol: ["#ff3a2a", "#ffd23f"],
    music: { band: "epic", root: 48, mode: "hmin", bpm: 128 }, mods: ["lava", "rocks", "drips", "dark"], bosses: ["Ember Wyrm", "Elder Dragon Worm"], bossCol: ["#c0202a", "#ffd04a", "#2a0408"],
  },
];
