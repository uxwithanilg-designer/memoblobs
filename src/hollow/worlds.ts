// Hollowmere Grand — the 20 wings of the hotel. Every wing has its own walls (wallpaper pattern and colours above a
// wooden wainscot, or brick, stone, tiles, glass, planks, velvet), its own floor (carpet, checker marble, parquet,
// tiles, stone), the colour of its lamps (warm brass, green gas, cold moonlight, red neon), how dark it is, its weather
// at the windows (rain, thunderstorm, wind, snow), the dust in its air, the rooms it is made of (and so their
// furniture), the haunt that walks it, and its own music. Floors 1–1000 climb through them 50 at a time; after that
// the remix floors mix two wings (one's look with the other's rooms and haunts) with new seeds.

export type FloorKind = "planks" | "checker" | "stone" | "carpet" | "tiles" | "moss" | "parquet";
export type WallKind = "damask" | "stripes" | "brick" | "stone" | "tiles" | "planks" | "velvet" | "glass";
export type Weather = "rain" | "storm" | "wind" | "snow" | "ash" | "none";
export type Motes = "dust" | "ash" | "snow" | "spores" | "embers" | "drips";
export type RoomKind = "parlor" | "bedroom" | "library" | "study" | "dining" | "kitchen" | "cellar" | "gallery" | "chapel" | "ward" | "attic" | "music" | "workshop" | "crypt" | "greenhouse" | "ballroom" | "bath"
  | "lobby" | "suite" | "laundry" | "pool" | "casino" | "boiler";
export type Stalker = "concierge" | "mannequin" | "drowned";
export type Band = "piano" | "celesta" | "musicbox" | "organ" | "strings" | "glass" | "harp" | "choir" | "bells" | "drone" | "jazz" | "swing" | "theremin";
export type Mode = "min" | "phr" | "loc" | "dim" | "whole" | "hmin" | "dor";

export interface World {
  name: string;
  wall: WallKind; paper: [string, string]; panel: string; trim: string;
  floor: FloorKind; floorCol: [string, string];
  ceil: string;
  /** fog colour and thickness, the ambient light's colour and strength */
  fog: string; fogK: number; amb: string; ambK: number;
  /** the lamps' flame colour; how many of the rooms have a lamp burning (0..1, before the stage's darkness) */
  lamp: string; litK: number;
  weather: Weather; motes: Motes;
  rooms: RoomKind[];
  /** the creature that haunts this wing */
  stalker: Stalker;
  /** the Concierge's face and eyes here */
  mask: string; eyes: string;
  band: Band; mode: Mode; root: number; bpm: number;
}

export const PER_WORLD = 50;
export const DESIGNED = 1000;

export const WORLDS: World[] = [
  { name: "Grand Lobby", wall: "damask", paper: ["#4a1a20", "#6a2a2e"], panel: "#3a2216", trim: "#d8b05a", floor: "checker", floorCol: ["#e0d8c4", "#2a2420"], ceil: "#2a1e18",
    fog: "#0c0808", fogK: 0.95, amb: "#ffd8b0", ambK: 1.05, lamp: "#ffc070", litK: 0.85, weather: "rain", motes: "dust",
    rooms: ["lobby", "suite", "dining", "bedroom", "parlor"], stalker: "concierge", mask: "#f0ece4", eyes: "#ff3a2a", band: "jazz", mode: "dor", root: 50, bpm: 74 },
  { name: "Guest Floors", wall: "stripes", paper: ["#2a3a2a", "#344a36"], panel: "#3a2614", trim: "#c8a05a", floor: "carpet", floorCol: ["#5a1e24", "#3a1418"], ceil: "#261a12",
    fog: "#0a0c08", fogK: 1.05, amb: "#ffe0b0", ambK: 0.95, lamp: "#ffc070", litK: 0.75, weather: "wind", motes: "dust",
    rooms: ["bedroom", "bedroom", "suite", "bath", "laundry"], stalker: "concierge", mask: "#e8e4d8", eyes: "#ffd23a", band: "piano", mode: "min", root: 52, bpm: 68 },
  { name: "Velvet Ballroom", wall: "damask", paper: ["#4a3a1a", "#6a5424"], panel: "#2a2010", trim: "#ffd25a", floor: "parquet", floorCol: ["#6a4a2a", "#4a3420"], ceil: "#2a2014",
    fog: "#0c0a06", fogK: 0.9, amb: "#ffe8b0", ambK: 1.1, lamp: "#ffd890", litK: 0.8, weather: "storm", motes: "dust",
    rooms: ["ballroom", "dining", "music", "parlor", "ballroom"], stalker: "concierge", mask: "#ffe8a8", eyes: "#ff3a2a", band: "strings", mode: "hmin", root: 53, bpm: 84 },
  { name: "Hotel Kitchens", wall: "tiles", paper: ["#c8c0b0", "#9a9a8a"], panel: "#4a3a2a", trim: "#6a6a60", floor: "tiles", floorCol: ["#6a6458", "#4a4640"], ceil: "#2a2620",
    fog: "#0a0a08", fogK: 1.1, amb: "#e8f0d8", ambK: 0.85, lamp: "#d8e8a0", litK: 0.6, weather: "wind", motes: "dust",
    rooms: ["kitchen", "cellar", "dining", "kitchen", "laundry"], stalker: "drowned", mask: "#d8d4c8", eyes: "#9aff5a", band: "drone", mode: "loc", root: 45, bpm: 60 },
  { name: "Laundry Basement", wall: "brick", paper: ["#5a4a40", "#4a3a32"], panel: "#2a2420", trim: "#7a6a5a", floor: "tiles", floorCol: ["#5a5850", "#46443e"], ceil: "#1e1c18",
    fog: "#0a0908", fogK: 1.2, amb: "#e8e0d0", ambK: 0.8, lamp: "#f0e0b0", litK: 0.55, weather: "none", motes: "drips",
    rooms: ["laundry", "boiler", "laundry", "cellar", "bath"], stalker: "drowned", mask: "#d8d0c0", eyes: "#7affd8", band: "drone", mode: "phr", root: 43, bpm: 58 },
  { name: "Tailor's Boutique", wall: "stripes", paper: ["#5a3a4a", "#6a4a5a"], panel: "#3a2a2a", trim: "#d8b8a0", floor: "parquet", floorCol: ["#5a4030", "#4a3426"], ceil: "#2a1a1e",
    fog: "#0c080a", fogK: 1.0, amb: "#ffd0d8", ambK: 0.95, lamp: "#ffb8a0", litK: 0.7, weather: "rain", motes: "dust",
    rooms: ["workshop", "gallery", "suite", "workshop", "bedroom"], stalker: "mannequin", mask: "#f8f0f0", eyes: "#3a2a5a", band: "musicbox", mode: "hmin", root: 57, bpm: 76 },
  { name: "Spa & Pools", wall: "tiles", paper: ["#3a6a70", "#2a5a60"], panel: "#1e3a3e", trim: "#a8e0e0", floor: "tiles", floorCol: ["#3a5a5e", "#2a4648"], ceil: "#10201e",
    fog: "#04100e", fogK: 1.2, amb: "#a8f0ff", ambK: 1.0, lamp: "#8ae8f0", litK: 0.55, weather: "none", motes: "drips",
    rooms: ["pool", "bath", "pool", "greenhouse", "bath"], stalker: "drowned", mask: "#c8e8e8", eyes: "#3affe8", band: "glass", mode: "phr", root: 47, bpm: 64 },
  { name: "Reading Lounge", wall: "stripes", paper: ["#1e3a2a", "#2a4a34"], panel: "#3a2614", trim: "#a8803a", floor: "carpet", floorCol: ["#2a3a2a", "#1e2c20"], ceil: "#261a12",
    fog: "#0a0c08", fogK: 1.05, amb: "#ffe0b0", ambK: 0.95, lamp: "#ffc070", litK: 0.7, weather: "wind", motes: "dust",
    rooms: ["library", "study", "library", "parlor", "lobby"], stalker: "concierge", mask: "#e8e4d8", eyes: "#ffd23a", band: "harp", mode: "dor", root: 52, bpm: 66 },
  { name: "Boiler Rooms", wall: "brick", paper: ["#5a2a1a", "#4a2014"], panel: "#2a1a10", trim: "#8a5a3a", floor: "stone", floorCol: ["#3a3430", "#2a2622"], ceil: "#1a1612",
    fog: "#0c0604", fogK: 1.3, amb: "#ffb080", ambK: 0.8, lamp: "#ff8a3a", litK: 0.55, weather: "none", motes: "embers",
    rooms: ["boiler", "boiler", "cellar", "workshop", "laundry"], stalker: "drowned", mask: "#3a3430", eyes: "#ff5a1a", band: "drone", mode: "loc", root: 41, bpm: 62 },
  { name: "Grand Casino", wall: "velvet", paper: ["#0e3a24", "#0a2a1a"], panel: "#1a120a", trim: "#ffd25a", floor: "carpet", floorCol: ["#4a0e1a", "#2a0810"], ceil: "#140c08",
    fog: "#06080a", fogK: 0.95, amb: "#ffe0a0", ambK: 1.05, lamp: "#ffcc60", litK: 0.8, weather: "storm", motes: "dust",
    rooms: ["casino", "casino", "ballroom", "lobby", "dining"], stalker: "concierge", mask: "#ffe8b8", eyes: "#ff3a5a", band: "swing", mode: "dor", root: 48, bpm: 96 },
  { name: "Royal Theatre", wall: "velvet", paper: ["#5a0e14", "#3a0a10"], panel: "#2a0e0a", trim: "#d8a83a", floor: "carpet", floorCol: ["#4a0e14", "#3a0a10"], ceil: "#1a0a0a",
    fog: "#0c0404", fogK: 1.0, amb: "#ffb8a0", ambK: 0.95, lamp: "#ffa860", litK: 0.65, weather: "none", motes: "dust",
    rooms: ["music", "ballroom", "gallery", "workshop", "music"], stalker: "mannequin", mask: "#fff0e8", eyes: "#ff3a5a", band: "strings", mode: "hmin", root: 50, bpm: 74 },
  { name: "Winter Garden", wall: "glass", paper: ["#1a3a34", "#244a40"], panel: "#2a3a2a", trim: "#8aaa8a", floor: "stone", floorCol: ["#3a4a3a", "#2a382c"], ceil: "#10201c",
    fog: "#06100c", fogK: 1.15, amb: "#b8ffd0", ambK: 1.0, lamp: "#a8ffb0", litK: 0.55, weather: "storm", motes: "spores",
    rooms: ["greenhouse", "greenhouse", "pool", "parlor", "greenhouse"], stalker: "mannequin", mask: "#d8e8d0", eyes: "#7aff5a", band: "glass", mode: "dor", root: 55, bpm: 68 },
  { name: "Hotel Chapel", wall: "stone", paper: ["#4a443c", "#3a3630"], panel: "#2a2218", trim: "#a89070", floor: "stone", floorCol: ["#4a4640", "#3a3632"], ceil: "#1a1816",
    fog: "#0a0806", fogK: 1.0, amb: "#ffd8a0", ambK: 0.95, lamp: "#ffc070", litK: 0.8, weather: "wind", motes: "dust",
    rooms: ["chapel", "crypt", "chapel", "study", "gallery"], stalker: "concierge", mask: "#f4f0e0", eyes: "#ffe08a", band: "organ", mode: "hmin", root: 48, bpm: 64 },
  { name: "Frozen Suites", wall: "damask", paper: ["#3a5468", "#4a6a80"], panel: "#2a3a4a", trim: "#c8e0f0", floor: "carpet", floorCol: ["#4a5a6a", "#3a4858"], ceil: "#1a2430",
    fog: "#0a1018", fogK: 1.1, amb: "#c8e8ff", ambK: 1.1, lamp: "#bfe8ff", litK: 0.55, weather: "snow", motes: "snow",
    rooms: ["suite", "bedroom", "bath", "ballroom", "suite"], stalker: "mannequin", mask: "#f0f8ff", eyes: "#5a8aff", band: "celesta", mode: "whole", root: 59, bpm: 70 },
  { name: "Clock Tower", wall: "planks", paper: ["#3a2a1a", "#4a3622"], panel: "#2a1a0e", trim: "#c8a05a", floor: "planks", floorCol: ["#5a4028", "#4a3420"], ceil: "#22180e",
    fog: "#0a0806", fogK: 1.0, amb: "#ffe0a0", ambK: 0.95, lamp: "#ffc860", litK: 0.7, weather: "rain", motes: "dust",
    rooms: ["study", "workshop", "attic", "study", "library"], stalker: "mannequin", mask: "#f0e8d8", eyes: "#ffc83a", band: "bells", mode: "whole", root: 53, bpm: 80 },
  { name: "Servants' Tunnels", wall: "brick", paper: ["#4a3a2a", "#3a2c20"], panel: "#22180e", trim: "#5a4a38", floor: "stone", floorCol: ["#2e2a24", "#24201c"], ceil: "#141210",
    fog: "#060504", fogK: 1.35, amb: "#ffc080", ambK: 0.8, lamp: "#ffa850", litK: 0.55, weather: "none", motes: "drips",
    rooms: ["cellar", "kitchen", "laundry", "attic", "boiler"], stalker: "drowned", mask: "#e8dcc8", eyes: "#ffb83a", band: "drone", mode: "phr", root: 44, bpm: 60 },
  { name: "Starlight Observatory", wall: "stripes", paper: ["#1a2440", "#243052"], panel: "#2a2030", trim: "#9aa8c8", floor: "parquet", floorCol: ["#3a3040", "#2c2434"], ceil: "#181a24",
    fog: "#06080e", fogK: 0.9, amb: "#a8c0ff", ambK: 1.1, lamp: "#a8c8ff", litK: 0.6, weather: "storm", motes: "dust",
    rooms: ["study", "library", "gallery", "lobby", "study"], stalker: "concierge", mask: "#e8f0ff", eyes: "#5ad8ff", band: "theremin", mode: "whole", root: 48, bpm: 70 },
  { name: "Flooded Floors", wall: "stripes", paper: ["#1a3438", "#22444a"], panel: "#1a2a2a", trim: "#5a8a8a", floor: "stone", floorCol: ["#24383a", "#1a2c2e"], ceil: "#0e1a1c",
    fog: "#040c0e", fogK: 1.3, amb: "#a8e8ff", ambK: 0.9, lamp: "#8ad8e8", litK: 0.5, weather: "rain", motes: "drips",
    rooms: ["bath", "pool", "bedroom", "suite", "bath"], stalker: "drowned", mask: "#c8e0e0", eyes: "#3affe8", band: "glass", mode: "phr", root: 47, bpm: 64 },
  { name: "Rooftop Gardens", wall: "glass", paper: ["#2a3a2a", "#344a36"], panel: "#2a2a22", trim: "#b8c8a0", floor: "parquet", floorCol: ["#4a3a2a", "#3a2c20"], ceil: "#141a14",
    fog: "#080c0a", fogK: 1.05, amb: "#d8e8ff", ambK: 1.05, lamp: "#ffe0a8", litK: 0.6, weather: "storm", motes: "spores",
    rooms: ["greenhouse", "parlor", "dining", "lobby", "greenhouse"], stalker: "concierge", mask: "#e8f0e0", eyes: "#ff5a3a", band: "piano", mode: "dor", root: 51, bpm: 72 },
  { name: "The Thirteenth Floor", wall: "damask", paper: ["#1a0a0e", "#3a0a14"], panel: "#120608", trim: "#c82a3a", floor: "carpet", floorCol: ["#2a080c", "#1a0408"], ceil: "#0c0406",
    fog: "#080204", fogK: 1.2, amb: "#ff8a9a", ambK: 0.85, lamp: "#ff4a5a", litK: 0.6, weather: "storm", motes: "embers",
    rooms: ["suite", "chapel", "ballroom", "bedroom", "casino"], stalker: "concierge", mask: "#1a1416", eyes: "#ff1a2a", band: "choir", mode: "loc", root: 42, bpm: 68 },
];
