// Afterhum — the 20 levels of the halls. Every level has its own walls (the yellow mono-wallpaper of the first halls,
// fabric office partitions, raw concrete, pool tiles, brick, velvet curtains, glass), its own floor (damp carpet,
// office carpet, concrete, linoleum, tiles), the colour of its fluorescent tubes, how many of them still work, the dust
// or the drips in its air, the rooms it is made of (and so their furniture), the thing that walks it, and its own
// music. Levels 1–1000 run through them 50 at a time; after that the remix stages mix two levels (one's look with the
// other's rooms and creatures) with new seeds.

export type FloorKind = "planks" | "checker" | "stone" | "carpet" | "tiles" | "moss" | "parquet" | "damp" | "concrete" | "lino";
export type WallKind = "damask" | "stripes" | "brick" | "stone" | "tiles" | "planks" | "velvet" | "glass" | "mono" | "office" | "concrete" | "pool";
export type Weather = "rain" | "storm" | "wind" | "snow" | "ash" | "none";
export type Motes = "dust" | "ash" | "snow" | "spores" | "embers" | "drips";
export type RoomKind = "parlor" | "bedroom" | "library" | "study" | "dining" | "kitchen" | "cellar" | "gallery" | "chapel" | "ward" | "attic" | "music" | "workshop" | "crypt" | "greenhouse" | "ballroom" | "bath"
  | "empty" | "office" | "storage" | "breakroom" | "poolroom" | "garage" | "shop" | "arcade" | "servers" | "classroom" | "waiting" | "clinic" | "motel" | "pipes" | "theater" | "archive";
export type Stalker = "strider" | "hum" | "crawler";
export type Band = "piano" | "celesta" | "musicbox" | "organ" | "strings" | "glass" | "harp" | "choir" | "bells" | "drone" | "hum" | "muzak" | "tape" | "synth";
export type Mode = "min" | "phr" | "loc" | "dim" | "whole" | "hmin" | "dor";

export interface World {
  name: string;
  wall: WallKind; paper: [string, string]; panel: string; trim: string;
  floor: FloorKind; floorCol: [string, string];
  ceil: string;
  /** fog colour and thickness, the ambient light's colour and strength */
  fog: string; fogK: number; amb: string; ambK: number;
  /** the tubes' colour; how many of the rooms still have their lights on (0..1, before the stage's darkness) */
  lamp: string; litK: number;
  weather: Weather; motes: Motes;
  rooms: RoomKind[];
  /** the thing that walks this level */
  stalker: Stalker;
  /** the Faceless one's skin and eyes here (and the Statics' screens) */
  mask: string; eyes: string;
  band: Band; mode: Mode; root: number; bpm: number;
}

export const PER_WORLD = 50;
export const DESIGNED = 1000;

export const WORLDS: World[] = [
  { name: "The Yellow Halls", wall: "mono", paper: ["#b9a44c", "#c8b45a"], panel: "#8a7838", trim: "#d8c878", floor: "damp", floorCol: ["#7c6e3e", "#6c5e34"], ceil: "#cfc6a0",
    fog: "#141006", fogK: 0.85, amb: "#fff2b8", ambK: 1.05, lamp: "#fff6d0", litK: 0.92, weather: "none", motes: "dust",
    rooms: ["empty", "empty", "office", "storage", "empty"], stalker: "strider", mask: "#d8d4cc", eyes: "#ffe23a", band: "hum", mode: "loc", root: 45, bpm: 62 },
  { name: "Damp Carpet", wall: "mono", paper: ["#a8944a", "#9a863e"], panel: "#7a6a30", trim: "#c8b46a", floor: "damp", floorCol: ["#6a5c32", "#5a4e2a"], ceil: "#c4baa0",
    fog: "#120e06", fogK: 0.95, amb: "#f8eab0", ambK: 0.95, lamp: "#f8f0c8", litK: 0.78, weather: "none", motes: "drips",
    rooms: ["empty", "storage", "empty", "breakroom", "office"], stalker: "hum", mask: "#e0dccf", eyes: "#ff3a2a", band: "tape", mode: "min", root: 47, bpm: 64 },
  { name: "Cubicle Maze", wall: "office", paper: ["#8a8472", "#9a9482"], panel: "#5a564a", trim: "#b8b4a4", floor: "carpet", floorCol: ["#4a5260", "#3c4450"], ceil: "#d4d4cc",
    fog: "#0c0e10", fogK: 0.9, amb: "#eef4ff", ambK: 1.0, lamp: "#f0f6ff", litK: 0.85, weather: "none", motes: "dust",
    rooms: ["office", "office", "breakroom", "archive", "waiting"], stalker: "strider", mask: "#d0d4d8", eyes: "#3ae8ff", band: "muzak", mode: "dor", root: 50, bpm: 70 },
  { name: "Pipe Works", wall: "concrete", paper: ["#5c5c56", "#4c4c48"], panel: "#3a3a36", trim: "#8a7a4a", floor: "concrete", floorCol: ["#4a4844", "#3c3a36"], ceil: "#3a3a36",
    fog: "#0a0a08", fogK: 1.15, amb: "#ffe8c0", ambK: 0.85, lamp: "#ffd890", litK: 0.5, weather: "none", motes: "drips",
    rooms: ["pipes", "pipes", "storage", "servers", "empty"], stalker: "crawler", mask: "#c8c0b0", eyes: "#ff8a2a", band: "drone", mode: "phr", root: 43, bpm: 58 },
  { name: "The Poolrooms", wall: "pool", paper: ["#dce8e8", "#c8d8da"], panel: "#a8c0c4", trim: "#8ac8d0", floor: "tiles", floorCol: ["#c8dcdc", "#a8c4c8"], ceil: "#e4eeee",
    fog: "#0a1618", fogK: 0.75, amb: "#e0ffff", ambK: 1.1, lamp: "#e8ffff", litK: 0.95, weather: "none", motes: "drips",
    rooms: ["poolroom", "poolroom", "waiting", "poolroom", "breakroom"], stalker: "hum", mask: "#f0f4f4", eyes: "#3a8aff", band: "glass", mode: "whole", root: 52, bpm: 60 },
  { name: "Parking Levels", wall: "concrete", paper: ["#6a6a64", "#5a5a54"], panel: "#4a4a44", trim: "#e8c83a", floor: "concrete", floorCol: ["#4e4e4a", "#40403c"], ceil: "#4a4a46",
    fog: "#0a0a0a", fogK: 1.1, amb: "#e8f0e0", ambK: 0.9, lamp: "#e8f0d8", litK: 0.6, weather: "none", motes: "dust",
    rooms: ["garage", "garage", "storage", "garage", "pipes"], stalker: "crawler", mask: "#d0ccc4", eyes: "#ff3a2a", band: "synth", mode: "min", root: 45, bpm: 74 },
  { name: "Mall After Hours", wall: "stripes", paper: ["#c8aab8", "#b89aa8"], panel: "#6a5a62", trim: "#e8d0d8", floor: "lino", floorCol: ["#d8d0c8", "#a89a8a"], ceil: "#d8d0d0",
    fog: "#100c0e", fogK: 0.9, amb: "#fff0e8", ambK: 1.0, lamp: "#fff0e0", litK: 0.72, weather: "none", motes: "dust",
    rooms: ["shop", "shop", "waiting", "breakroom", "shop"], stalker: "hum", mask: "#f4ecec", eyes: "#ff5ab8", band: "muzak", mode: "dor", root: 53, bpm: 72 },
  { name: "School Halls", wall: "tiles", paper: ["#9ab8a2", "#8aa892"], panel: "#5a7060", trim: "#d8e8c8", floor: "lino", floorCol: ["#b8b0a0", "#a09888"], ceil: "#d0d4c8",
    fog: "#0c100c", fogK: 0.95, amb: "#f4fff0", ambK: 0.95, lamp: "#f4fff0", litK: 0.75, weather: "none", motes: "dust",
    rooms: ["classroom", "classroom", "office", "storage", "waiting"], stalker: "strider", mask: "#d8dcd4", eyes: "#9aff3a", band: "piano", mode: "min", root: 50, bpm: 68 },
  { name: "Clinic Wing", wall: "tiles", paper: ["#c4d8d0", "#b0c8c0"], panel: "#7a9088", trim: "#e8f4f0", floor: "lino", floorCol: ["#a8b8b0", "#98a8a0"], ceil: "#dce4e0",
    fog: "#0a100e", fogK: 0.95, amb: "#e8fff8", ambK: 1.0, lamp: "#e8fff8", litK: 0.7, weather: "none", motes: "dust",
    rooms: ["clinic", "clinic", "waiting", "office", "storage"], stalker: "hum", mask: "#f0f8f4", eyes: "#3affc8", band: "celesta", mode: "hmin", root: 54, bpm: 62 },
  { name: "Server Farm", wall: "office", paper: ["#2c323a", "#363c46"], panel: "#1e2228", trim: "#4ac8ff", floor: "tiles", floorCol: ["#2c3036", "#22262c"], ceil: "#24282e",
    fog: "#04080c", fogK: 1.05, amb: "#9adcff", ambK: 0.85, lamp: "#8ae8ff", litK: 0.62, weather: "none", motes: "dust",
    rooms: ["servers", "servers", "office", "pipes", "servers"], stalker: "crawler", mask: "#b8c8d8", eyes: "#3ae8ff", band: "synth", mode: "phr", root: 44, bpm: 80 },
  { name: "Motel Corridors", wall: "stripes", paper: ["#6a5038", "#5a4430"], panel: "#3a2a1e", trim: "#c89a5a", floor: "carpet", floorCol: ["#6a3a1e", "#4a2a16"], ceil: "#3a2e24",
    fog: "#0c0806", fogK: 1.0, amb: "#ffd8a8", ambK: 0.95, lamp: "#ffc880", litK: 0.68, weather: "none", motes: "dust",
    rooms: ["motel", "motel", "breakroom", "storage", "motel"], stalker: "strider", mask: "#e0d4c4", eyes: "#ff8a3a", band: "tape", mode: "dor", root: 48, bpm: 66 },
  { name: "Arcade Zone", wall: "velvet", paper: ["#2a1a3e", "#3a2458"], panel: "#160e22", trim: "#ff5ad8", floor: "carpet", floorCol: ["#1a1430", "#3a2a6a"], ceil: "#140e1e",
    fog: "#08040c", fogK: 1.0, amb: "#e8b8ff", ambK: 0.9, lamp: "#ff6ad8", litK: 0.62, weather: "none", motes: "dust",
    rooms: ["arcade", "arcade", "breakroom", "theater", "storage"], stalker: "hum", mask: "#f0e8ff", eyes: "#ff3ad8", band: "synth", mode: "dor", root: 49, bpm: 84 },
  { name: "The Warehouse", wall: "brick", paper: ["#6a5a4a", "#5a4a3e"], panel: "#3a3028", trim: "#c8a04a", floor: "concrete", floorCol: ["#4a4640", "#3c3834"], ceil: "#2e2a26",
    fog: "#0a0806", fogK: 1.15, amb: "#ffe8c0", ambK: 0.85, lamp: "#ffe8b0", litK: 0.55, weather: "none", motes: "dust",
    rooms: ["storage", "storage", "garage", "pipes", "storage"], stalker: "crawler", mask: "#d8ccb8", eyes: "#ffb83a", band: "drone", mode: "loc", root: 42, bpm: 60 },
  { name: "Red Halls", wall: "mono", paper: ["#7a2c26", "#6a2420"], panel: "#4a1814", trim: "#c85a4a", floor: "damp", floorCol: ["#4a1a16", "#3a1412"], ceil: "#5a3a34",
    fog: "#100404", fogK: 1.05, amb: "#ffb0a0", ambK: 0.9, lamp: "#ff9a7a", litK: 0.6, weather: "none", motes: "dust",
    rooms: ["empty", "motel", "theater", "empty", "archive"], stalker: "strider", mask: "#1a1416", eyes: "#ff1a2a", band: "hum", mode: "loc", root: 41, bpm: 60 },
  { name: "Endless Archive", wall: "mono", paper: ["#a89878", "#988868"], panel: "#5a4a34", trim: "#d8c8a0", floor: "carpet", floorCol: ["#3a4a38", "#2c3a2c"], ceil: "#c8c0a8",
    fog: "#0c0a06", fogK: 1.0, amb: "#fff0c8", ambK: 0.95, lamp: "#fff0c8", litK: 0.65, weather: "none", motes: "dust",
    rooms: ["archive", "archive", "office", "empty", "archive"], stalker: "hum", mask: "#f0e8d8", eyes: "#ffd23a", band: "piano", mode: "hmin", root: 51, bpm: 64 },
  { name: "Flooded Basement", wall: "concrete", paper: ["#3a4448", "#2e383c"], panel: "#22292c", trim: "#6a9aa8", floor: "tiles", floorCol: ["#2a3438", "#222a2e"], ceil: "#2a3236",
    fog: "#040a0c", fogK: 1.25, amb: "#b0e0f0", ambK: 0.85, lamp: "#a8d8e8", litK: 0.46, weather: "none", motes: "drips",
    rooms: ["pipes", "poolroom", "storage", "empty", "pipes"], stalker: "crawler", mask: "#c0d0d4", eyes: "#3affe8", band: "glass", mode: "phr", root: 43, bpm: 58 },
  { name: "Backstage", wall: "velvet", paper: ["#4a1018", "#5a1820"], panel: "#220a0c", trim: "#e8b85a", floor: "planks", floorCol: ["#4a3424", "#3a281c"], ceil: "#1e1412",
    fog: "#0a0404", fogK: 1.05, amb: "#ffd8a0", ambK: 0.9, lamp: "#ffd080", litK: 0.6, weather: "none", motes: "dust",
    rooms: ["theater", "theater", "storage", "waiting", "motel"], stalker: "strider", mask: "#f0e4d4", eyes: "#ff3a2a", band: "musicbox", mode: "hmin", root: 55, bpm: 70 },
  { name: "Sunset Rooms", wall: "mono", paper: ["#c88a5a", "#b87a4a"], panel: "#7a4a2a", trim: "#ffc890", floor: "damp", floorCol: ["#8a5a3a", "#7a4e32"], ceil: "#d8b090",
    fog: "#140a06", fogK: 0.9, amb: "#ffd0a8", ambK: 1.05, lamp: "#ffb870", litK: 0.75, weather: "none", motes: "dust",
    rooms: ["empty", "waiting", "poolroom", "empty", "motel"], stalker: "hum", mask: "#f8e8d8", eyes: "#ff6a3a", band: "tape", mode: "dor", root: 50, bpm: 66 },
  { name: "Blackout Grid", wall: "mono", paper: ["#5a5232", "#4a4428"], panel: "#3a3420", trim: "#8a8050", floor: "damp", floorCol: ["#3a3420", "#2e2a1a"], ceil: "#4a4636",
    fog: "#060604", fogK: 1.35, amb: "#e8e0b0", ambK: 0.75, lamp: "#d8d0a0", litK: 0.32, weather: "none", motes: "dust",
    rooms: ["empty", "office", "storage", "pipes", "empty"], stalker: "crawler", mask: "#c8c4b0", eyes: "#ff3a2a", band: "drone", mode: "dim", root: 40, bpm: 56 },
  { name: "The Last Level", wall: "mono", paper: ["#d4d4cc", "#c4c4bc"], panel: "#8a8a84", trim: "#e8e8e0", floor: "concrete", floorCol: ["#a8a8a0", "#98988f"], ceil: "#e0e0d8",
    fog: "#0a0a0a", fogK: 1.0, amb: "#ffffff", ambK: 1.0, lamp: "#ffffff", litK: 0.5, weather: "none", motes: "dust",
    rooms: ["empty", "archive", "office", "poolroom", "empty"], stalker: "strider", mask: "#101010", eyes: "#ff1a1a", band: "hum", mode: "dim", root: 39, bpm: 58 },
];
