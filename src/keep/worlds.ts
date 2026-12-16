// Ashkeep — the 20 depths of the castle. Every depth has its own stone (dressed ashlar blocks, rough cave rock,
// old brick, mossy block, frosted stone, oak panelling, red damask), its own floor (flagstones, cobbles, packed
// earth, checkered marble, planks, carpet, moss), the colour of its torches and how many of them still burn, the dust,
// drips, spores, snow or embers in its air, the rooms it is made of (and so their furniture), the thing that walks it,
// and its own music. Stages 1–1000 run through them 50 at a time; after that the remix stages mix two depths (one's
// look with the other's rooms and creatures) with new seeds.

export type FloorKind = "flag" | "cobble" | "dirt" | "stone" | "planks" | "parquet" | "checker" | "carpet" | "tiles" | "moss";
export type WallKind = "ashlar" | "rough" | "brick" | "stone" | "planks" | "damask" | "velvet" | "ice" | "mossy";
export type Weather = "rain" | "storm" | "wind" | "snow" | "ash" | "none";
export type Motes = "dust" | "ash" | "snow" | "spores" | "embers" | "drips";
export type RoomKind = "cell" | "guard" | "armory" | "storeroom" | "kitchen" | "cellar" | "library" | "chapel" | "crypt" | "throne" | "alchemy" | "forge"
  | "barracks" | "dining" | "treasury" | "cistern" | "bedchamber" | "gallery";
export type Stalker = "gaoler" | "knight" | "gnawer";
export type Band = "organ" | "choir" | "harp" | "lute" | "gurdy" | "flute" | "bells" | "strings" | "drone" | "dulcimer";
export type Mode = "min" | "phr" | "loc" | "dim" | "whole" | "hmin" | "dor";

export interface World {
  name: string;
  wall: WallKind; paper: [string, string]; panel: string; trim: string;
  floor: FloorKind; floorCol: [string, string];
  ceil: string;
  /** fog colour and thickness, the ambient light's colour and strength */
  fog: string; fogK: number; amb: string; ambK: number;
  /** the flames' colour; how many of the rooms still have a torch burning (0..1, before the stage's darkness) */
  lamp: string; litK: number;
  weather: Weather; motes: Motes;
  rooms: RoomKind[];
  /** the thing that walks this depth */
  stalker: Stalker;
  /** the Gaoler's hood and eyes here (and the glow in a Hollow Knight's visor) */
  mask: string; eyes: string;
  band: Band; mode: Mode; root: number; bpm: number;
}

export const PER_WORLD = 50;
export const DESIGNED = 1000;

export const WORLDS: World[] = [
  { name: "The Gaol Cells", wall: "ashlar", paper: ["#6a645a", "#5a554c"], panel: "#3a3128", trim: "#8a7a5a", floor: "flag", floorCol: ["#4e4a44", "#3e3a35"], ceil: "#38332c",
    fog: "#0a0806", fogK: 1.0, amb: "#ffd8a8", ambK: 1.05, lamp: "#ffb060", litK: 0.85, weather: "none", motes: "dust",
    rooms: ["cell", "cell", "guard", "storeroom", "cell"], stalker: "gaoler", mask: "#2a2420", eyes: "#ffb83a", band: "gurdy", mode: "dor", root: 45, bpm: 64 },
  { name: "Rat Warrens", wall: "rough", paper: ["#5a4a3a", "#4a3c30"], panel: "#2e241a", trim: "#7a6248", floor: "dirt", floorCol: ["#4a3c2c", "#3a2e22"], ceil: "#2e261e",
    fog: "#0a0704", fogK: 1.1, amb: "#ffd0a0", ambK: 0.95, lamp: "#ffa850", litK: 0.7, weather: "none", motes: "drips",
    rooms: ["cellar", "storeroom", "cell", "cistern", "cellar"], stalker: "gnawer", mask: "#3a3028", eyes: "#ff6a2a", band: "lute", mode: "min", root: 47, bpm: 66 },
  { name: "The Old Armory", wall: "brick", paper: ["#6a4a3a", "#5a3e30"], panel: "#3a281c", trim: "#a88a5a", floor: "flag", floorCol: ["#55504a", "#46423c"], ceil: "#33281f",
    fog: "#0a0705", fogK: 0.95, amb: "#ffdcb0", ambK: 1.05, lamp: "#ffb468", litK: 0.8, weather: "none", motes: "dust",
    rooms: ["armory", "armory", "barracks", "guard", "storeroom"], stalker: "knight", mask: "#9aa0a8", eyes: "#ff4a2a", band: "strings", mode: "hmin", root: 50, bpm: 70 },
  { name: "Flooded Cisterns", wall: "mossy", paper: ["#4a5650", "#3c4842"], panel: "#24302a", trim: "#6a9a8a", floor: "cobble", floorCol: ["#3a4642", "#2e3834"], ceil: "#26302c",
    fog: "#040a0a", fogK: 1.2, amb: "#b8e8e0", ambK: 0.95, lamp: "#ffc078", litK: 0.6, weather: "none", motes: "drips",
    rooms: ["cistern", "cistern", "storeroom", "cellar", "cistern"], stalker: "gnawer", mask: "#2a3430", eyes: "#3affd8", band: "harp", mode: "whole", root: 52, bpm: 60 },
  { name: "The Bone Crypts", wall: "stone", paper: ["#6e665a", "#5c554a"], panel: "#3a342c", trim: "#c8b890", floor: "stone", floorCol: ["#4c463e", "#3c3730"], ceil: "#302b25",
    fog: "#080706", fogK: 1.1, amb: "#e8dcc0", ambK: 0.9, lamp: "#ffc070", litK: 0.62, weather: "none", motes: "dust",
    rooms: ["crypt", "crypt", "chapel", "crypt", "storeroom"], stalker: "gaoler", mask: "#1e1a18", eyes: "#9affe0", band: "choir", mode: "phr", root: 43, bpm: 58 },
  { name: "Kitchen Cellars", wall: "brick", paper: ["#7a5a42", "#6a4c38"], panel: "#3e2c1e", trim: "#c89a5a", floor: "planks", floorCol: ["#5a4230", "#4a3626"], ceil: "#3a2c20",
    fog: "#0c0805", fogK: 0.95, amb: "#ffd8a0", ambK: 1.05, lamp: "#ffa850", litK: 0.8, weather: "none", motes: "dust",
    rooms: ["kitchen", "cellar", "dining", "storeroom", "kitchen"], stalker: "gaoler", mask: "#2e241c", eyes: "#ffd23a", band: "lute", mode: "dor", root: 48, bpm: 72 },
  { name: "The Great Library", wall: "planks", paper: ["#5a3e28", "#4a3220"], panel: "#2e1e12", trim: "#d8b070", floor: "parquet", floorCol: ["#6a4a2e", "#553a24"], ceil: "#2a1e14",
    fog: "#0a0604", fogK: 0.95, amb: "#ffe0b0", ambK: 1.0, lamp: "#ffc070", litK: 0.78, weather: "none", motes: "dust",
    rooms: ["library", "library", "gallery", "library", "bedchamber"], stalker: "knight", mask: "#a8a090", eyes: "#7ad8ff", band: "harp", mode: "hmin", root: 51, bpm: 64 },
  { name: "Chapel Undercroft", wall: "ashlar", paper: ["#7a7266", "#686156"], panel: "#3a342c", trim: "#d8c89a", floor: "checker", floorCol: ["#8a8478", "#2a2622"], ceil: "#3e3830",
    fog: "#08080a", fogK: 1.0, amb: "#d8d8ff", ambK: 0.95, lamp: "#ffc890", litK: 0.7, weather: "storm", motes: "dust",
    rooms: ["chapel", "crypt", "gallery", "chapel", "library"], stalker: "gaoler", mask: "#24202a", eyes: "#d8a8ff", band: "organ", mode: "hmin", root: 46, bpm: 60 },
  { name: "Moss Caverns", wall: "rough", paper: ["#4a5a40", "#3c4a34"], panel: "#26301e", trim: "#8aaa5a", floor: "moss", floorCol: ["#3a4a2e", "#2c3a22"], ceil: "#283222",
    fog: "#060a04", fogK: 1.15, amb: "#d0f0b0", ambK: 0.95, lamp: "#ffd080", litK: 0.55, weather: "none", motes: "spores",
    rooms: ["cistern", "cellar", "storeroom", "cell", "cistern"], stalker: "gnawer", mask: "#2a3022", eyes: "#c8ff3a", band: "flute", mode: "dor", root: 50, bpm: 62 },
  { name: "The Alchemist's Wing", wall: "brick", paper: ["#4a4a3e", "#3c3c32"], panel: "#262a20", trim: "#7ac88a", floor: "tiles", floorCol: ["#3e4a40", "#2e3830"], ceil: "#262a22",
    fog: "#040a06", fogK: 1.05, amb: "#c8ffd8", ambK: 0.95, lamp: "#9aff8a", litK: 0.65, weather: "none", motes: "spores",
    rooms: ["alchemy", "alchemy", "library", "storeroom", "alchemy"], stalker: "knight", mask: "#8a9a8a", eyes: "#3aff8a", band: "dulcimer", mode: "phr", root: 49, bpm: 74 },
  { name: "Frost Vaults", wall: "ice", paper: ["#8a9aa8", "#74869a"], panel: "#3a4858", trim: "#c8e8ff", floor: "flag", floorCol: ["#7a8a98", "#5e6e7e"], ceil: "#4a5868",
    fog: "#08101a", fogK: 1.0, amb: "#d0e8ff", ambK: 1.05, lamp: "#a8d8ff", litK: 0.62, weather: "snow", motes: "snow",
    rooms: ["storeroom", "treasury", "crypt", "cellar", "storeroom"], stalker: "knight", mask: "#c8d8e8", eyes: "#3ac8ff", band: "bells", mode: "whole", root: 54, bpm: 60 },
  { name: "Ember Forge", wall: "rough", paper: ["#4a3028", "#3a2620"], panel: "#24140e", trim: "#ff8a3a", floor: "cobble", floorCol: ["#3e2e26", "#30221c"], ceil: "#241612",
    fog: "#0e0402", fogK: 1.05, amb: "#ffb890", ambK: 1.0, lamp: "#ff8a3a", litK: 0.7, weather: "ash", motes: "embers",
    rooms: ["forge", "forge", "armory", "storeroom", "forge"], stalker: "gnawer", mask: "#2a1a14", eyes: "#ffd23a", band: "drone", mode: "phr", root: 42, bpm: 78 },
  { name: "The Barracks", wall: "planks", paper: ["#6a5038", "#5a442e"], panel: "#3a2a1c", trim: "#b89a6a", floor: "planks", floorCol: ["#5e4630", "#4c3826"], ceil: "#33261a",
    fog: "#0a0705", fogK: 0.95, amb: "#ffdcb0", ambK: 1.05, lamp: "#ffb060", litK: 0.78, weather: "wind", motes: "dust",
    rooms: ["barracks", "barracks", "guard", "dining", "armory"], stalker: "gaoler", mask: "#2a2218", eyes: "#ff8a3a", band: "gurdy", mode: "min", root: 47, bpm: 76 },
  { name: "Royal Bedchambers", wall: "velvet", paper: ["#4a1820", "#5a2028"], panel: "#2a1410", trim: "#e8c070", floor: "carpet", floorCol: ["#5a1a1e", "#3a1014"], ceil: "#2a1814",
    fog: "#0a0406", fogK: 0.95, amb: "#ffd0b8", ambK: 1.0, lamp: "#ffb870", litK: 0.75, weather: "rain", motes: "dust",
    rooms: ["bedchamber", "bedchamber", "gallery", "dining", "library"], stalker: "knight", mask: "#b8a888", eyes: "#ff3a5a", band: "strings", mode: "dor", root: 53, bpm: 66 },
  { name: "The Treasury Vault", wall: "ashlar", paper: ["#6a5e48", "#5a4e3a"], panel: "#3a2e1e", trim: "#ffd25a", floor: "checker", floorCol: ["#6a5a3a", "#2a2216"], ceil: "#33291c",
    fog: "#0a0804", fogK: 1.0, amb: "#ffe8b0", ambK: 1.05, lamp: "#ffc860", litK: 0.72, weather: "none", motes: "dust",
    rooms: ["treasury", "treasury", "guard", "storeroom", "treasury"], stalker: "gaoler", mask: "#2a2214", eyes: "#ffe23a", band: "bells", mode: "hmin", root: 50, bpm: 68 },
  { name: "Spider Galleries", wall: "stone", paper: ["#5a5650", "#4a4640"], panel: "#2e2a26", trim: "#9a9488", floor: "flag", floorCol: ["#44403a", "#363330"], ceil: "#2a2724",
    fog: "#060606", fogK: 1.15, amb: "#e0dcd0", ambK: 0.9, lamp: "#ffb870", litK: 0.55, weather: "none", motes: "dust",
    rooms: ["gallery", "storeroom", "crypt", "cellar", "gallery"], stalker: "gnawer", mask: "#24221e", eyes: "#ff3a2a", band: "dulcimer", mode: "loc", root: 44, bpm: 62 },
  { name: "The Sunken Keep", wall: "mossy", paper: ["#3e4a4c", "#323e40"], panel: "#1e282a", trim: "#7ab8c8", floor: "tiles", floorCol: ["#2e3a3c", "#243032"], ceil: "#202a2c",
    fog: "#03080a", fogK: 1.25, amb: "#b0d8e8", ambK: 0.9, lamp: "#ffc890", litK: 0.5, weather: "rain", motes: "drips",
    rooms: ["cistern", "chapel", "crypt", "cistern", "gallery"], stalker: "knight", mask: "#5a7078", eyes: "#3aeaff", band: "harp", mode: "phr", root: 43, bpm: 58 },
  { name: "Clockwork Tower", wall: "brick", paper: ["#5e4636", "#4e3a2c"], panel: "#30221a", trim: "#d8a85a", floor: "planks", floorCol: ["#4e3a2a", "#3e2e20"], ceil: "#2e2218",
    fog: "#0a0604", fogK: 1.0, amb: "#ffd8a8", ambK: 1.0, lamp: "#ffb460", litK: 0.68, weather: "wind", motes: "dust",
    rooms: ["forge", "library", "storeroom", "alchemy", "forge"], stalker: "gaoler", mask: "#2a2018", eyes: "#ffb83a", band: "dulcimer", mode: "dor", root: 49, bpm: 80 },
  { name: "Throne Depths", wall: "damask", paper: ["#5a1a1a", "#7a2a22"], panel: "#2a120c", trim: "#ffcf6a", floor: "carpet", floorCol: ["#6a1418", "#401012"], ceil: "#2a1410",
    fog: "#0c0404", fogK: 1.0, amb: "#ffc8a8", ambK: 1.0, lamp: "#ffa860", litK: 0.66, weather: "storm", motes: "dust",
    rooms: ["throne", "gallery", "dining", "throne", "treasury"], stalker: "knight", mask: "#c8a860", eyes: "#ff2a2a", band: "organ", mode: "hmin", root: 41, bpm: 62 },
  { name: "The Abyss Gate", wall: "rough", paper: ["#3a3436", "#2e292c"], panel: "#1a1618", trim: "#ff4a3a", floor: "stone", floorCol: ["#302a2c", "#262224"], ceil: "#1e1a1c",
    fog: "#060304", fogK: 1.3, amb: "#ffb8b0", ambK: 0.85, lamp: "#ff7a4a", litK: 0.45, weather: "ash", motes: "ash",
    rooms: ["crypt", "chapel", "cell", "throne", "crypt"], stalker: "gaoler", mask: "#120e10", eyes: "#ff1a1a", band: "choir", mode: "dim", root: 39, bpm: 56 },
];
