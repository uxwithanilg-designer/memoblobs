// Chomp Reef — the twenty seas. Each has its own water (bright near the surface, darker deeper down — that's also
// the fog), its sea floor, the rock walls far behind, what grows on the floor, what hangs from the surface, which
// fish live there, its band, its hazards and its two boss fish. A sea holds 50 stages.
import type { PropKind } from "./voxel";

export type Band = "calypso" | "reggae" | "islandpop" | "chillwave" | "surfrock" | "lofi" | "bossa" | "dub" | "ambient" | "synthwave" | "shanty" | "swing" | "funk" | "dreampop" | "taiko" | "citypop" | "trance" | "spooky" | "baroque" | "epic";
export type Mode = "maj" | "min" | "dor" | "mix" | "lyd" | "phr" | "hmin" | "pent";
/** jelly: drifting jellyfish sting · urchin: spiky urchins on the floor · hooks: fishing hooks drop from the boats
 *  current: streams that push you · dark: deep and dark (your own light matters) · mines: old sea mines
 *  vents: hot vents throw you upward · nets: a fishing net sweeps through */
export type Mod = "jelly" | "urchin" | "hooks" | "current" | "dark" | "mines" | "vents" | "nets";

export interface Land {
  id: string; name: string;
  /** the water near the surface, in the middle and deep down */
  water: [string, string, string];
  surface: string; night: boolean;
  sand: [string, string, string];
  wall: [string, string];
  props: { k: PropKind; cols: string[]; w: number }[];
  hang?: { k: PropKind; cols: string[] };
  species: string[];
  glow: string;
  music: { band: Band; root: number; mode: Mode; bpm: number };
  mods: Mod[];
  bosses: [string, string];
  boss: [string, string];
  bossCol: [string, string, string];
}
export const STAGES_PER_LAND = 50;
export const DESIGNED = 1000;

const P = (k: PropKind, cols: string[], w = 1) => ({ k, cols, w });

export const LANDS: Land[] = [
  {
    id: "lagoon", name: "Sunny Lagoon", water: ["#5ee6e0", "#22b4d4", "#126a9a"], surface: "#e8fffa", night: false,
    sand: ["#f0dca0", "#d8bc78", "#fff0c0"], wall: ["#3aa0b0", "#2a7a98"],
    props: [P("branch", ["#ff7a8a", "#ff5a6a", "#ffd0d8"], 2), P("brain", ["#ffb46a", "#e08a3a"]), P("grass", ["#5ad07a", "#3aa05a", "#a0f0a0"], 3), P("rock", ["#c8b48a", "#a8946a", "#e0d0a8"]), P("shell", ["#ffe0d0", "#ffb4a0"], 2), P("star", ["#ff7a4a", "#ffd0a0"])],
    species: ["sardine", "guppy", "damsel", "wrasse", "butterfly", "snapper", "parrot", "grouper", "barracuda"], glow: "#ffffff",
    music: { band: "calypso", root: 60, mode: "maj", bpm: 104 }, mods: [], bosses: ["Big Bertha", "Captain Chomp"], boss: ["grouper", "shark"], bossCol: ["#8a5a3a", "#ffd23f", "#2a1a0a"],
  },
  {
    id: "coral", name: "Coral Garden", water: ["#4ae0ff", "#1a9ad8", "#0e5a9a"], surface: "#e0fbff", night: false,
    sand: ["#f8e4b8", "#e0c890", "#fff4d8"], wall: ["#3a8ac0", "#2a6aa0"],
    props: [P("branch", ["#ff5ab4", "#e03a90", "#ffc0e8"], 2), P("branch", ["#ffb43a", "#e08a1a", "#fff0a0"], 2), P("fan", ["#b45aff", "#8a3ae0"], 2), P("brain", ["#7affc0", "#3ad08a"]), P("tube", ["#ff7a4a", "#e05a2a", "#ffd0a0"]), P("anemone", ["#ff9ad8", "#a05aff", "#ffe0f8"])],
    species: ["tetra", "damsel", "butterfly", "tang", "angel", "parrot", "trigger", "lion", "moray"], glow: "#ffffff",
    music: { band: "islandpop", root: 62, mode: "maj", bpm: 112 }, mods: ["urchin"], bosses: ["Lionheart", "Moray Queen"], boss: ["lion", "moray"], bossCol: ["#ff4a3a", "#ffffff", "#3a0a0a"],
  },
  {
    id: "kelp", name: "Kelp Forest", water: ["#7ae0b0", "#2a9a7a", "#0e4a4a"], surface: "#f0fff0", night: false,
    sand: ["#c8b88a", "#a89868", "#e0d4a8"], wall: ["#2a7a5a", "#1a5a4a"],
    props: [P("kelp", ["#5ab04a", "#3a8a3a", "#c0f07a"], 6), P("rock", ["#7a8a7a", "#5a6a5a", "#a8b8a8"], 2), P("anemone", ["#ff9a6a", "#e06a3a", "#ffd0b0"]), P("shell", ["#e8e0d0", "#b8a888"])],
    species: ["sardine", "wrasse", "goby", "cod", "salmon", "snapper", "tuna", "barracuda", "shark"], glow: "#e0ffd0",
    music: { band: "chillwave", root: 57, mode: "dor", bpm: 92 }, mods: ["current"], bosses: ["Kelp Lurker", "Old Tusk"], boss: ["cod", "shark"], bossCol: ["#4a6a3a", "#c0f07a", "#0e2a14"],
  },
  {
    id: "wreck", name: "Shipwreck Bay", water: ["#5ac0d8", "#1a7aa0", "#0a3a5a"], surface: "#e0f4ff", night: false,
    sand: ["#d8c898", "#b8a878", "#f0e4b8"], wall: ["#2a6a8a", "#1a4a6a"],
    props: [P("wreck", ["#7a5a3a", "#5a3e26", "#a8845a"], 1), P("barrel", ["#8a5a2a"], 2), P("anchor", ["#5a5a6a", "#8a8a9a"], 1), P("chest", ["#8a5a2a", "#6a3e1a"], 1), P("rock", ["#8a8a7a", "#6a6a5a", "#b0b0a0"], 2), P("grass", ["#6aa05a", "#4a7a3a", "#a0d08a"], 2)],
    species: ["sardine", "damsel", "cod", "snapper", "trigger", "grouper", "moray", "barracuda", "shark"], glow: "#ffe0a0",
    music: { band: "shanty", root: 62, mode: "dor", bpm: 116 }, mods: ["hooks"], bosses: ["Rusty Jaws", "The Admiral"], boss: ["barracuda", "shark"], bossCol: ["#8a8a9a", "#ff5a3a", "#1a1a2a"],
  },
  {
    id: "mangrove", name: "Mangrove Roots", water: ["#9ad08a", "#4a8a6a", "#1a4a3a"], surface: "#f4ffe0", night: false,
    sand: ["#8a7a5a", "#6a5a3a", "#b0a07a"], wall: ["#3a6a4a", "#2a4a3a"],
    props: [P("grass", ["#7ac04a", "#5a9a3a", "#c0f08a"], 3), P("rock", ["#6a6a4a", "#4a4a2a", "#9a9a7a"], 2), P("shell", ["#e0d8c0", "#a89878"]), P("anemone", ["#ffd23f", "#e0a01a", "#fff0a0"])],
    hang: { k: "root", cols: ["#6a4a2a", "#4a3218"] },
    species: ["guppy", "goby", "damsel", "wrasse", "snapper", "salmon", "grouper", "barracuda"], glow: "#f0ffd0",
    music: { band: "reggae", root: 55, mode: "mix", bpm: 88 }, mods: ["current"], bosses: ["Mudmouth", "Root King"], boss: ["grouper", "moray"], bossCol: ["#5a4a2a", "#a0d05a", "#1a1408"],
  },
  {
    id: "arctic", name: "Arctic Ice Sea", water: ["#c0f0ff", "#5aa8d8", "#1a4a7a"], surface: "#ffffff", night: false,
    sand: ["#d8e4ec", "#b0c0cc", "#f4fbff"], wall: ["#6a9ac0", "#4a7aa0"],
    props: [P("rock", ["#9aa8b8", "#7a8898", "#d0dce8"], 2), P("crystal", ["#bfe8ff", "#8ac8f0", "#ffffff"], 2), P("shell", ["#e8f0f8", "#b8c8d8"]), P("star", ["#ff8a6a", "#ffd0c0"])],
    hang: { k: "ice", cols: ["#d0f0ff", "#9ad0f0", "#ffffff"] },
    species: ["krill", "icefish", "cod", "salmon", "bream", "tuna", "orca", "shark"], glow: "#e0f8ff",
    music: { band: "ambient", root: 64, mode: "lyd", bpm: 82 }, mods: ["jelly"], bosses: ["Frostbite", "Old Orca"], boss: ["icefish", "orca"], bossCol: ["#d8f4ff", "#3a8aff", "#14284a"],
  },
  {
    id: "vents", name: "Volcanic Vents", water: ["#5a8a9a", "#2a4a5a", "#120e1a"], surface: "#ffe0c0", night: false,
    sand: ["#3a3a42", "#26262e", "#5a5a64"], wall: ["#3a2a2a", "#2a1a1a"],
    props: [P("vent", ["#2a2a30", "#4a2a2a"], 3), P("rock", ["#2a2a32", "#1a1a20", "#4a4a54"], 3), P("crystal", ["#ff7a2a", "#c04a1a", "#ffd04a"]), P("tube", ["#ff5a3a", "#c03a2a", "#ffb47a"])],
    species: ["krill", "lava", "snapper", "trigger", "grouper", "viper", "moray", "shark"], glow: "#ff8a3a",
    music: { band: "funk", root: 52, mode: "phr", bpm: 118 }, mods: ["vents", "dark"], bosses: ["Cinder Snapper", "Magma Maw"], boss: ["lava", "grouper"], bossCol: ["#2a1a1a", "#ff6a2a", "#0e0404"],
  },
  {
    id: "ruins", name: "Sunken City", water: ["#6ad0d8", "#2a8aa0", "#0e3a5a"], surface: "#f0fbff", night: false,
    sand: ["#e0d8c0", "#c0b89a", "#f4f0e0"], wall: ["#4a8a9a", "#2a6a7a"],
    props: [P("column", ["#e8e0c8", "#c8c0a8"], 3), P("ruin", ["#e0d8c0", "#c0b8a0"], 2), P("statue", ["#d8d0b8", "#b8b098", "#ffd23f"]), P("grass", ["#5ab07a", "#3a8a5a", "#a0e0b0"], 2), P("lamp", ["#8a8a7a", "#ffd23f", "#fff4c0"])],
    species: ["tetra", "butterfly", "tang", "ghost", "angel", "koi", "grouper", "barracuda"], glow: "#fff4c0",
    music: { band: "baroque", root: 62, mode: "hmin", bpm: 100 }, mods: ["mines"], bosses: ["Stone Sentinel", "Drowned King"], boss: ["grouper", "sword"], bossCol: ["#c8c0a8", "#ffd23f", "#3a3428"],
  },
  {
    id: "jelly", name: "Jellyfish Lake", water: ["#ffb0e0", "#c06ab0", "#4a1a5a"], surface: "#fff0fa", night: false,
    sand: ["#e8c8e0", "#c8a0c0", "#fff0fa"], wall: ["#a05aa0", "#7a3a8a"],
    props: [P("anemone", ["#ff7ad8", "#c03aa0", "#ffd0f0"], 2), P("brain", ["#ffb4e0", "#e07ab8"]), P("grass", ["#c07aff", "#8a4ae0", "#e8c0ff"], 2), P("rock", ["#b08ab0", "#8a6a8a", "#d8b8d8"])],
    species: ["guppy", "tetra", "candy", "damsel", "angel", "puffer", "squid", "lion"], glow: "#ffd0f0",
    music: { band: "dreampop", root: 65, mode: "lyd", bpm: 94 }, mods: ["jelly"], bosses: ["Queen Medusa", "Pink Peril"], boss: ["squid", "lion"], bossCol: ["#ff7ad8", "#ffffff", "#3a0a2a"],
  },
  {
    id: "grotto", name: "Pearl Grotto", water: ["#8ab0ff", "#4a5ad0", "#1a1a5a"], surface: "#e8e8ff", night: false,
    sand: ["#c8c0e0", "#a8a0c8", "#e8e4f8"], wall: ["#4a4a9a", "#2a2a6a"],
    props: [P("clam", ["#d8d0f0", "#a89ad0"], 2), P("crystal", ["#c0b0ff", "#8a7ae0", "#ffffff"], 2), P("rock", ["#7a78a8", "#5a5888", "#a8a6d0"], 2), P("shell", ["#ffffff", "#c8c0e8"], 2)],
    species: ["tetra", "glimmer", "damsel", "trigger", "puffer", "angel", "moray", "angler"], glow: "#e0d8ff",
    music: { band: "lofi", root: 63, mode: "dor", bpm: 84 }, mods: ["urchin"], bosses: ["Pearl Keeper", "Grotto Ghoul"], boss: ["puffer", "angler"], bossCol: ["#8a7ae0", "#ffffff", "#140e3a"],
  },
  {
    id: "seagrass", name: "Seagrass Meadow", water: ["#8af0c0", "#3ab08a", "#14605a"], surface: "#f0fff4", night: false,
    sand: ["#e8dca8", "#c8bc88", "#fff8d0"], wall: ["#3a9a7a", "#2a7a6a"],
    props: [P("grass", ["#6ad06a", "#4aa04a", "#b0f0a0"], 6), P("rock", ["#b0a888", "#908868", "#d0c8a8"]), P("star", ["#ffd23f", "#fff0a0"], 2), P("shell", ["#ffe8d8", "#e0b8a0"])],
    species: ["sardine", "goby", "wrasse", "damsel", "turtle", "parrot", "tuna", "barracuda"], glow: "#f0fff0",
    music: { band: "bossa", root: 57, mode: "maj", bpm: 98 }, mods: ["nets"], bosses: ["Grassback", "Meadow Marauder"], boss: ["parrot", "barracuda"], bossCol: ["#3ad0a0", "#ffd23f", "#0e3a2a"],
  },
  {
    id: "neon", name: "Neon Night Reef", water: ["#2a3a8a", "#141a4a", "#05051a"], surface: "#8a9aff", night: true,
    sand: ["#2a2a4a", "#1a1a32", "#3a3a6a"], wall: ["#1a1a4a", "#0e0e2a"],
    props: [P("branch", ["#ff4ad8", "#c02aa0", "#ffb0f0"], 2), P("branch", ["#4af0ff", "#2ab0d0", "#c0ffff"], 2), P("fan", ["#7aff7a", "#3ac03a"]), P("anemone", ["#ffe04a", "#ff7a2a", "#fff4b0"]), P("tube", ["#b45aff", "#7a2ae0", "#e0b0ff"])],
    species: ["glimmer", "tetra", "ghost", "angel", "trigger", "lion", "viper", "shark"], glow: "#4af0ff",
    music: { band: "synthwave", root: 57, mode: "min", bpm: 108 }, mods: ["dark", "jelly"], bosses: ["Glowjaw", "Neon Leviathan"], boss: ["viper", "shark"], bossCol: ["#1a1a3a", "#ff4ad8", "#05050e"],
  },
  {
    id: "pirate", name: "Pirate Cove", water: ["#4ad8f0", "#1a90c0", "#0a4a7a"], surface: "#f0fcff", night: false,
    sand: ["#f0e0b0", "#d8c490", "#fff4d0"], wall: ["#2a8ab0", "#1a6a90"],
    props: [P("chest", ["#8a5a2a", "#6a3e1a"], 2), P("barrel", ["#8a5a2a"], 2), P("anchor", ["#5a5a6a", "#8a8a9a"]), P("rock", ["#b8a888", "#988868", "#d8c8a8"], 2), P("branch", ["#ff8a5a", "#e06a3a", "#ffd0b0"]), P("grass", ["#5ac07a", "#3a9a5a", "#a0e0b0"], 2)],
    species: ["sardine", "damsel", "butterfly", "snapper", "trigger", "parrot", "barracuda", "shark"], glow: "#ffe08a",
    music: { band: "swing", root: 60, mode: "mix", bpm: 128 }, mods: ["hooks", "mines"], bosses: ["One-Eyed Pete", "Blackfin"], boss: ["barracuda", "shark"], bossCol: ["#2a2a3a", "#ffd23f", "#0a0a14"],
  },
  {
    id: "twilight", name: "Twilight Zone", water: ["#3a6aa8", "#1a2a5a", "#060818"], surface: "#c0d8ff", night: false,
    sand: ["#4a4a5a", "#3a3a48", "#6a6a7a"], wall: ["#1a2a4a", "#0e1a30"],
    props: [P("rock", ["#4a4a5a", "#3a3a48", "#6a6a7a"], 3), P("crystal", ["#7affe0", "#3ac0a0", "#e0fff8"]), P("tube", ["#ff7a9a", "#c04a6a", "#ffc0d0"]), P("anemone", ["#7affe0", "#3a8a7a", "#e0fff8"])],
    species: ["glimmer", "krill", "viper", "angler", "squid", "ghost", "barracuda", "shark"], glow: "#7affe0",
    music: { band: "ambient", root: 59, mode: "phr", bpm: 80 }, mods: ["dark"], bosses: ["Gloomfang", "Twilight Tyrant"], boss: ["angler", "viper"], bossCol: ["#1a2a3a", "#7affe0", "#05080e"],
  },
  {
    id: "crystal", name: "Crystal Caves", water: ["#a0d8ff", "#4a7ad8", "#141a5a"], surface: "#f0f8ff", night: false,
    sand: ["#b8b8d8", "#9898b8", "#d8d8f0"], wall: ["#5a5ab0", "#3a3a8a"],
    props: [P("crystal", ["#7af0ff", "#3ab0e0", "#ffffff"], 3), P("crystal", ["#ff9ae0", "#d05ab0", "#ffffff"], 2), P("rock", ["#8a8ab0", "#6a6a90", "#b0b0d8"], 2), P("anemone", ["#c0b0ff", "#8a7ae0", "#f0e8ff"])],
    species: ["tetra", "glimmer", "icefish", "trigger", "angel", "ghost", "moray", "sword"], glow: "#c0f0ff",
    music: { band: "trance", root: 62, mode: "lyd", bpm: 124 }, mods: ["urchin", "current"], bosses: ["Prism Pike", "Shardfang"], boss: ["sword", "moray"], bossCol: ["#7af0ff", "#ff9ae0", "#0e1a3a"],
  },
  {
    id: "harbor", name: "Rusty Harbor", water: ["#7aa8a0", "#3a6a6a", "#14302e"], surface: "#e8f0e8", night: false,
    sand: ["#8a8070", "#6a6050", "#a8a090"], wall: ["#3a5a5a", "#2a4040"],
    props: [P("barrel", ["#8a4a2a"], 3), P("anchor", ["#6a4a3a", "#8a6a5a"], 2), P("rock", ["#7a7a6a", "#5a5a4a", "#a0a090"], 2), P("wreck", ["#6a5a4a", "#4a3a2a", "#8a7a6a"]), P("grass", ["#6a8a4a", "#4a6a3a", "#a0b88a"], 2)],
    species: ["sardine", "goby", "cod", "bream", "salmon", "grouper", "moray", "shark"], glow: "#e0f0c0",
    music: { band: "dub", root: 55, mode: "min", bpm: 90 }, mods: ["hooks", "nets", "mines"], bosses: ["Hookjaw", "The Dredger"], boss: ["grouper", "shark"], bossCol: ["#6a5a4a", "#ff8a3a", "#1a140e"],
  },
  {
    id: "candy", name: "Candy Reef", water: ["#ffd0f0", "#d08ae0", "#6a3aa0"], surface: "#fff4fc", night: false,
    sand: ["#ffe8f4", "#f0c8e0", "#ffffff"], wall: ["#e08ad0", "#b05ab0"],
    props: [P("candy", ["#ff5ab4"], 2), P("candy", ["#5ad0ff"], 2), P("brain", ["#ffe04a", "#ffb43a"]), P("branch", ["#7af0c0", "#3ad08a", "#e0fff0"], 2), P("anemone", ["#ff9ad8", "#ff5ab4", "#ffffff"])],
    species: ["guppy", "candy", "tetra", "damsel", "gummy", "puffer", "angel", "lion"], glow: "#ffffff",
    music: { band: "citypop", root: 65, mode: "maj", bpm: 118 }, mods: ["jelly", "urchin"], bosses: ["Sugar Shark", "Gumdrop Goliath"], boss: ["gummy", "shark"], bossCol: ["#ff5ab4", "#7af0ff", "#3a0a2a"],
  },
  {
    id: "abyss", name: "Abyss Trench", water: ["#1a3a6a", "#0a1430", "#020208"], surface: "#8aa8ff", night: true,
    sand: ["#2a2a34", "#1a1a22", "#3a3a48"], wall: ["#0e1428", "#060a18"],
    props: [P("rock", ["#2a2a34", "#1a1a22", "#4a4a58"], 3), P("vent", ["#1a1a22", "#2a1a1a"], 2), P("tube", ["#ff3a6a", "#a01a3a", "#ffa0b8"]), P("crystal", ["#3af0ff", "#1a8aa0", "#c0ffff"])],
    species: ["glimmer", "krill", "viper", "angler", "ghost", "squid", "moray", "shark"], glow: "#3af0ff",
    music: { band: "spooky", root: 50, mode: "hmin", bpm: 86 }, mods: ["dark", "vents"], bosses: ["Lantern Lord", "The Deep One"], boss: ["angler", "squid"], bossCol: ["#14141e", "#3af0ff", "#020206"],
  },
  {
    id: "atlantis", name: "Atlantis Gates", water: ["#7af0e0", "#2aa0b0", "#0e4a6a"], surface: "#fffbe0", night: false,
    sand: ["#f0e0a0", "#d8c070", "#fff4c8"], wall: ["#3aa0a0", "#2a7a8a"],
    props: [P("column", ["#ffe08a", "#d8b44a"], 3), P("statue", ["#ffd23f", "#c89a2a", "#ffffff"], 2), P("ruin", ["#f0e0b0", "#d8c890"], 2), P("lamp", ["#c89a2a", "#7af0ff", "#e0ffff"]), P("branch", ["#7af0e0", "#3ac0b0", "#e0fffa"])],
    species: ["tetra", "koi", "butterfly", "angel", "tang", "ghost", "sword", "shark"], glow: "#ffe8a0",
    music: { band: "taiko", root: 62, mode: "pent", bpm: 110 }, mods: ["current", "mines"], bosses: ["Golden Guardian", "Poseidon's Pike"], boss: ["koi", "sword"], bossCol: ["#ffd23f", "#3af0ff", "#2a1a04"],
  },
  {
    id: "leviathan", name: "Leviathan Deep", water: ["#3a5a7a", "#1a1a3a", "#08020a"], surface: "#ffb08a", night: true,
    sand: ["#2a1a1a", "#1a0e0e", "#4a2a2a"], wall: ["#2a0e14", "#14060a"],
    props: [P("vent", ["#1a1010", "#3a1a1a"], 3), P("rock", ["#2a1a1e", "#1a0e12", "#4a2a30"], 3), P("crystal", ["#ff3a2a", "#a01a1a", "#ffb08a"], 2), P("tube", ["#ffd23f", "#c08a1a", "#fff0a0"])],
    species: ["krill", "lava", "viper", "angler", "squid", "moray", "orca", "shark"], glow: "#ff5a3a",
    music: { band: "epic", root: 48, mode: "hmin", bpm: 124 }, mods: ["dark", "vents", "jelly"], bosses: ["Leviathan Spawn", "The Leviathan"], boss: ["moray", "shark"], bossCol: ["#3a0e14", "#ff3a2a", "#0a0204"],
  },
];
