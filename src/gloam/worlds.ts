// Gloamwick Manor — the 20 wings of the house. Every wing has its own walls (wallpaper pattern and colours above a
// wooden wainscot, or bare brick, stone, tiles, glass, planks), its own floor (planks, checker marble, flagstones,
// carpet, tiles, moss, water), the colour of its lamps (warm candles, green gas, cold moonlight, red embers), how dark
// it is, its weather at the windows (rain, thunderstorm, wind, snow, ash), the dust in its air, the rooms it is made
// of (and so its furniture), the creature that haunts it, and its own music. Stages 1–1000 walk through them 50 at a
// time; after that the remix stages mix two wings (one's look with the other's rooms and creatures) with new seeds.

export type FloorKind = "planks" | "checker" | "stone" | "carpet" | "tiles" | "moss" | "parquet";
export type WallKind = "damask" | "stripes" | "brick" | "stone" | "tiles" | "planks" | "velvet" | "glass";
export type Weather = "rain" | "storm" | "wind" | "snow" | "ash" | "none";
export type Motes = "dust" | "ash" | "snow" | "spores" | "embers" | "drips";
export type RoomKind = "parlor" | "bedroom" | "library" | "study" | "dining" | "kitchen" | "cellar" | "gallery" | "chapel" | "ward" | "attic" | "music" | "workshop" | "crypt" | "greenhouse" | "ballroom" | "bath";
export type Stalker = "gloam" | "doll" | "crawler";
export type Band = "piano" | "celesta" | "musicbox" | "organ" | "strings" | "glass" | "harp" | "choir" | "bells" | "drone";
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
  /** the Gloam's mask and eyes here */
  mask: string; eyes: string;
  band: Band; mode: Mode; root: number; bpm: number;
}

export const PER_WORLD = 50;
export const DESIGNED = 1000;

export const WORLDS: World[] = [
  { name: "Grand Foyer", wall: "damask", paper: ["#5a1a1e", "#7a2a2c"], panel: "#3a2216", trim: "#b8904a", floor: "checker", floorCol: ["#d8d0c0", "#2a2420"], ceil: "#2a1e18",
    fog: "#0c0808", fogK: 1.0, amb: "#ffd8b0", ambK: 1.0, lamp: "#ffb060", litK: 0.8, weather: "rain", motes: "dust",
    rooms: ["parlor", "dining", "study", "bedroom", "gallery"], stalker: "gloam", mask: "#f0ece4", eyes: "#ff3a2a", band: "piano", mode: "min", root: 50, bpm: 70 },
  { name: "Old Library", wall: "stripes", paper: ["#1e3a2a", "#2a4a34"], panel: "#3a2614", trim: "#a8803a", floor: "planks", floorCol: ["#5a3a22", "#4a2e1a"], ceil: "#261a12",
    fog: "#0a0c08", fogK: 1.1, amb: "#ffe0b0", ambK: 0.9, lamp: "#ffc070", litK: 0.7, weather: "wind", motes: "dust",
    rooms: ["library", "study", "library", "parlor", "gallery"], stalker: "gloam", mask: "#e8e4d8", eyes: "#ffd23a", band: "harp", mode: "dor", root: 52, bpm: 66 },
  { name: "Doll Parlor", wall: "damask", paper: ["#6a3a4a", "#8a4a5c"], panel: "#4a2a2a", trim: "#d8b8a0", floor: "carpet", floorCol: ["#5a2a3a", "#4a2030"], ceil: "#2a1a1e",
    fog: "#0c080a", fogK: 1.0, amb: "#ffd0d8", ambK: 0.9, lamp: "#ffb8a0", litK: 0.7, weather: "rain", motes: "dust",
    rooms: ["parlor", "bedroom", "workshop", "music", "bedroom"], stalker: "doll", mask: "#f8f0f0", eyes: "#3a2a5a", band: "musicbox", mode: "hmin", root: 57, bpm: 76 },
  { name: "Servants' Kitchen", wall: "tiles", paper: ["#b8b0a0", "#8a8a7a"], panel: "#4a3a2a", trim: "#5a5a50", floor: "tiles", floorCol: ["#6a6458", "#4a4640"], ceil: "#2a2620",
    fog: "#0a0a08", fogK: 1.1, amb: "#e8f0d8", ambK: 0.8, lamp: "#d8e8a0", litK: 0.6, weather: "wind", motes: "dust",
    rooms: ["kitchen", "cellar", "dining", "kitchen", "bath"], stalker: "crawler", mask: "#d8d4c8", eyes: "#9aff5a", band: "drone", mode: "loc", root: 45, bpm: 60 },
  { name: "Moonlit Gallery", wall: "stripes", paper: ["#1a2440", "#243052"], panel: "#2a2030", trim: "#9aa8c8", floor: "parquet", floorCol: ["#4a3a30", "#3a2c24"], ceil: "#181a24",
    fog: "#06080e", fogK: 0.9, amb: "#a8c0ff", ambK: 1.1, lamp: "#a8c8ff", litK: 0.6, weather: "storm", motes: "dust",
    rooms: ["gallery", "parlor", "gallery", "study", "ballroom"], stalker: "gloam", mask: "#e8f0ff", eyes: "#5ad8ff", band: "strings", mode: "phr", root: 48, bpm: 72 },
  { name: "Wine Cellar", wall: "brick", paper: ["#4a2a20", "#3a2018"], panel: "#2a1a10", trim: "#5a3a28", floor: "stone", floorCol: ["#3a3430", "#2a2622"], ceil: "#1a1612",
    fog: "#080604", fogK: 1.3, amb: "#ffc890", ambK: 0.7, lamp: "#ff9a40", litK: 0.55, weather: "none", motes: "drips",
    rooms: ["cellar", "cellar", "crypt", "kitchen", "cellar"], stalker: "crawler", mask: "#d8c8b0", eyes: "#ff8a2a", band: "drone", mode: "phr", root: 43, bpm: 58 },
  { name: "Clockwork Study", wall: "stripes", paper: ["#3a2a1a", "#4a3622"], panel: "#2a1a0e", trim: "#c8a05a", floor: "parquet", floorCol: ["#5a4028", "#4a3420"], ceil: "#22180e",
    fog: "#0a0806", fogK: 1.0, amb: "#ffe0a0", ambK: 0.9, lamp: "#ffc860", litK: 0.7, weather: "rain", motes: "dust",
    rooms: ["study", "library", "workshop", "study", "parlor"], stalker: "doll", mask: "#f0e8d8", eyes: "#ffc83a", band: "bells", mode: "whole", root: 53, bpm: 80 },
  { name: "Ashen Wing", wall: "planks", paper: ["#2a2420", "#1a1614"], panel: "#141010", trim: "#3a2a20", floor: "planks", floorCol: ["#2a221c", "#1e1814"], ceil: "#120e0c",
    fog: "#0e0806", fogK: 1.2, amb: "#ff9a6a", ambK: 0.8, lamp: "#ff6a2a", litK: 0.5, weather: "ash", motes: "embers",
    rooms: ["bedroom", "parlor", "dining", "attic", "study"], stalker: "crawler", mask: "#3a3430", eyes: "#ff5a1a", band: "drone", mode: "loc", root: 41, bpm: 62 },
  { name: "Glass Greenhouse", wall: "glass", paper: ["#1a3a34", "#244a40"], panel: "#2a3a2a", trim: "#6a8a6a", floor: "moss", floorCol: ["#2a3a24", "#22301c"], ceil: "#10201c",
    fog: "#06100c", fogK: 1.2, amb: "#b8ffd0", ambK: 1.0, lamp: "#a8ffb0", litK: 0.55, weather: "storm", motes: "spores",
    rooms: ["greenhouse", "greenhouse", "bath", "greenhouse", "workshop"], stalker: "crawler", mask: "#d8e8d0", eyes: "#7aff5a", band: "glass", mode: "dor", root: 55, bpm: 68 },
  { name: "Candle Chapel", wall: "stone", paper: ["#4a443c", "#3a3630"], panel: "#2a2218", trim: "#a89070", floor: "stone", floorCol: ["#4a4640", "#3a3632"], ceil: "#1a1816",
    fog: "#0a0806", fogK: 1.0, amb: "#ffd8a0", ambK: 0.9, lamp: "#ffc070", litK: 0.8, weather: "wind", motes: "dust",
    rooms: ["chapel", "crypt", "chapel", "study", "gallery"], stalker: "gloam", mask: "#f4f0e0", eyes: "#ffe08a", band: "organ", mode: "hmin", root: 48, bpm: 64 },
  { name: "Frozen Wing", wall: "damask", paper: ["#3a5468", "#4a6a80"], panel: "#2a3a4a", trim: "#c8e0f0", floor: "parquet", floorCol: ["#5a6a78", "#4a5868"], ceil: "#1a2430",
    fog: "#0a1018", fogK: 1.1, amb: "#c8e8ff", ambK: 1.1, lamp: "#bfe8ff", litK: 0.55, weather: "snow", motes: "snow",
    rooms: ["bedroom", "parlor", "ballroom", "bath", "gallery"], stalker: "doll", mask: "#f0f8ff", eyes: "#5a8aff", band: "glass", mode: "whole", root: 59, bpm: 70 },
  { name: "Velvet Theatre", wall: "velvet", paper: ["#5a0e14", "#3a0a10"], panel: "#2a0e0a", trim: "#d8a83a", floor: "carpet", floorCol: ["#4a0e14", "#3a0a10"], ceil: "#1a0a0a",
    fog: "#0c0404", fogK: 1.0, amb: "#ffb8a0", ambK: 0.9, lamp: "#ffa860", litK: 0.65, weather: "none", motes: "dust",
    rooms: ["music", "ballroom", "parlor", "workshop", "gallery"], stalker: "doll", mask: "#fff0e8", eyes: "#ff3a5a", band: "strings", mode: "hmin", root: 50, bpm: 74 },
  { name: "Old Infirmary", wall: "tiles", paper: ["#9ab0a0", "#7a9484"], panel: "#3a4a40", trim: "#c8d8c8", floor: "tiles", floorCol: ["#7a8a80", "#5a6a62"], ceil: "#1e2622",
    fog: "#080c0a", fogK: 1.1, amb: "#d8ffe8", ambK: 0.8, lamp: "#c8ffd8", litK: 0.5, weather: "rain", motes: "dust",
    rooms: ["ward", "ward", "bath", "study", "kitchen"], stalker: "crawler", mask: "#e8f0e8", eyes: "#5affb0", band: "drone", mode: "dim", root: 46, bpm: 60 },
  { name: "Gilded Ballroom", wall: "damask", paper: ["#4a3a1a", "#6a5424"], panel: "#2a2010", trim: "#ffd25a", floor: "checker", floorCol: ["#e8dcc0", "#3a2a18"], ceil: "#2a2014",
    fog: "#0c0a06", fogK: 0.9, amb: "#ffe8b0", ambK: 1.1, lamp: "#ffd890", litK: 0.75, weather: "storm", motes: "dust",
    rooms: ["ballroom", "dining", "parlor", "music", "ballroom"], stalker: "gloam", mask: "#ffe8a8", eyes: "#ff3a2a", band: "piano", mode: "hmin", root: 53, bpm: 84 },
  { name: "Dusty Attic", wall: "planks", paper: ["#5a4430", "#4a3826"], panel: "#3a2a1a", trim: "#6a5038", floor: "planks", floorCol: ["#4a3826", "#3a2c1e"], ceil: "#2a1e14",
    fog: "#0c0a06", fogK: 1.2, amb: "#ffe0b8", ambK: 0.8, lamp: "#ffb870", litK: 0.5, weather: "wind", motes: "dust",
    rooms: ["attic", "attic", "workshop", "bedroom", "attic"], stalker: "doll", mask: "#f0e8dc", eyes: "#2a2a2a", band: "musicbox", mode: "min", root: 55, bpm: 72 },
  { name: "Flooded Wing", wall: "stripes", paper: ["#1a3438", "#22444a"], panel: "#1a2a2a", trim: "#5a8a8a", floor: "stone", floorCol: ["#24383a", "#1a2c2e"], ceil: "#0e1a1c",
    fog: "#040c0e", fogK: 1.3, amb: "#a8e8ff", ambK: 0.9, lamp: "#8ad8e8", litK: 0.5, weather: "rain", motes: "drips",
    rooms: ["bath", "cellar", "parlor", "bedroom", "bath"], stalker: "crawler", mask: "#c8e0e0", eyes: "#3affe8", band: "glass", mode: "phr", root: 47, bpm: 64 },
  { name: "Music Hall", wall: "velvet", paper: ["#2a1a44", "#3a2458"], panel: "#1e1426", trim: "#b89aff", floor: "parquet", floorCol: ["#3a2a30", "#2c2026"], ceil: "#160e1e",
    fog: "#08060c", fogK: 1.0, amb: "#d8c0ff", ambK: 1.0, lamp: "#c8a8ff", litK: 0.65, weather: "storm", motes: "dust",
    rooms: ["music", "music", "parlor", "gallery", "ballroom"], stalker: "gloam", mask: "#f0e8ff", eyes: "#b85aff", band: "piano", mode: "dim", root: 49, bpm: 76 },
  { name: "Puppet Workshop", wall: "planks", paper: ["#4a3020", "#5a3a26"], panel: "#2a1a10", trim: "#c88a4a", floor: "planks", floorCol: ["#5a3e26", "#4a321e"], ceil: "#22160e",
    fog: "#0c0806", fogK: 1.0, amb: "#ffd8a8", ambK: 0.9, lamp: "#ffb060", litK: 0.6, weather: "rain", motes: "dust",
    rooms: ["workshop", "workshop", "attic", "study", "bedroom"], stalker: "doll", mask: "#f8e8d8", eyes: "#ff8a3a", band: "musicbox", mode: "whole", root: 56, bpm: 78 },
  { name: "Candlelit Catacombs", wall: "stone", paper: ["#3a342c", "#2a2620"], panel: "#1e1a14", trim: "#6a5a44", floor: "stone", floorCol: ["#2e2a24", "#24201c"], ceil: "#141210",
    fog: "#060504", fogK: 1.4, amb: "#ffc080", ambK: 0.75, lamp: "#ffa850", litK: 0.6, weather: "none", motes: "drips",
    rooms: ["crypt", "crypt", "chapel", "cellar", "crypt"], stalker: "crawler", mask: "#e8dcc8", eyes: "#ffb83a", band: "choir", mode: "phr", root: 44, bpm: 60 },
  { name: "Heart of the House", wall: "damask", paper: ["#1a0a0e", "#3a0a14"], panel: "#120608", trim: "#c82a3a", floor: "carpet", floorCol: ["#2a080c", "#1a0408"], ceil: "#0c0406",
    fog: "#080204", fogK: 1.2, amb: "#ff8a9a", ambK: 0.85, lamp: "#ff4a5a", litK: 0.6, weather: "storm", motes: "embers",
    rooms: ["ballroom", "chapel", "gallery", "bedroom", "music"], stalker: "gloam", mask: "#1a1416", eyes: "#ff1a2a", band: "choir", mode: "loc", root: 42, bpm: 68 },
];
