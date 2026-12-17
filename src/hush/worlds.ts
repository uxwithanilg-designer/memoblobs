// Hushwater — the twenty flooded worlds. Each has its own walls and pool floor, the tops of its stepping tiles, the
// colour and clarity of its water, its fog, its light (strip tubes, square panels, lanterns, skylights, neon, the
// moon), the props standing in and around the water, the sound in the air, the music and the colour of the Murk that
// lives in it. A world lasts fifty stages; the remix stages after 1000 mix them freely.

export type WallKind = "tiles" | "mosaic" | "wood" | "glass" | "brick" | "concrete" | "marble" | "rock" | "ice" | "books" | "shops" | "subway";
export type FloorKind = "tiles" | "mosaic" | "stone" | "sand" | "concrete" | "ice";
export type DeckKind = "tiles" | "wood" | "concrete" | "marble" | "metal" | "stone" | "ice" | "moss";
export type LightKind = "strip" | "square" | "lantern" | "skylight" | "neon" | "moon";
export type Prop = "column" | "ladder" | "chair" | "plant" | "lantern" | "shelf" | "bench" | "sign" | "pipe" | "rock" | "coral" | "kelp" | "floe" | "buoy" | "car" | "tank" | "lily" | "statue";
export type Air = "drip" | "rain" | "steam" | "wind" | "hum" | "bubbles";
export type Band = "glass" | "harp" | "celesta" | "musicbox" | "bells" | "choir" | "strings" | "organ" | "synth" | "piano" | "kalimba" | "flute";
export type Mode = "min" | "phr" | "dor" | "hmin" | "loc" | "whole";

export interface World {
  name: string; tag: string;
  wall: WallKind; wallCol: [string, string]; trim: string;
  floor: FloorKind; floorCol: [string, string];
  deck: DeckKind; deckCol: [string, string]; side: string;
  water: [string, string]; clear: number; glint: string;
  fog: string; fogNear: number; fogFar: number;
  hemi: [string, string]; light: number; lamp: LightKind; lampCol: string; dim: boolean;
  ceil: number; ceilCol: string;
  props: Prop[]; air: Air;
  band: Band; key: number; mode: Mode; bpm: [number, number];
  murk: string; eyes: string; accent: string;
}

export const WORLDS: World[] = [
  { name: "Blue Tile Pools", tag: "White tiles, still blue water and humming lights",
    wall: "tiles", wallCol: ["#e8f0f2", "#d4e2e6"], trim: "#4aa8c8", floor: "tiles", floorCol: ["#7ac8e0", "#5ab0d0"], deck: "tiles", deckCol: ["#f0f6f6", "#dce8ea"], side: "#c8dade",
    water: ["#5ad0e8", "#1a6a9a"], clear: 0.62, glint: "#ffffff", fog: "#bcdce4", fogNear: 8, fogFar: 46, hemi: ["#f4fbff", "#7ab0c0"], light: 1.25, lamp: "strip", lampCol: "#fffbe8", dim: false,
    ceil: 6.5, ceilCol: "#e4eef0", props: ["column", "ladder", "chair", "buoy"], air: "drip", band: "glass", key: 57, mode: "min", bpm: [64, 74], murk: "#1a2a3a", eyes: "#ffe27a", accent: "#3ac8f0" },
  { name: "Misty Bathhouse", tag: "Warm steam, cedar walkways and paper lanterns",
    wall: "wood", wallCol: ["#a8744a", "#8a5c38"], trim: "#3a2418", floor: "stone", floorCol: ["#5a6a68", "#4a5856"], deck: "wood", deckCol: ["#c8945a", "#b07e48"], side: "#6a4428",
    water: ["#7ac8b8", "#1e5a58"], clear: 0.5, glint: "#ffe8c8", fog: "#c8b8a0", fogNear: 5, fogFar: 32, hemi: ["#ffe8cc", "#5a4a3a"], light: 1.05, lamp: "lantern", lampCol: "#ffb860", dim: false,
    ceil: 5.5, ceilCol: "#5a3a24", props: ["lantern", "plant", "bench", "rock"], air: "steam", band: "kalimba", key: 50, mode: "dor", bpm: [58, 68], murk: "#1e2a24", eyes: "#ffd06a", accent: "#ffae5a" },
  { name: "Lane Natatorium", tag: "A racing pool with lane ropes, diving boards and empty stands",
    wall: "tiles", wallCol: ["#d8e4f0", "#c4d4e4"], trim: "#2a5aa8", floor: "tiles", floorCol: ["#4a9ad8", "#3a82c0"], deck: "tiles", deckCol: ["#eef2f8", "#d8e0ec"], side: "#b8c8d8",
    water: ["#4ab8f0", "#0e4a8a"], clear: 0.66, glint: "#ffffff", fog: "#b0c8dc", fogNear: 10, fogFar: 56, hemi: ["#f0f6ff", "#5a7aa0"], light: 1.3, lamp: "square", lampCol: "#f4f8ff", dim: false,
    ceil: 9, ceilCol: "#c8d4e0", props: ["ladder", "chair", "buoy", "sign"], air: "hum", band: "celesta", key: 55, mode: "min", bpm: [68, 78], murk: "#16243a", eyes: "#ff8a5a", accent: "#4a8aff" },
  { name: "Aquarium Tunnel", tag: "Glass tanks glowing blue, kelp swaying in the dark",
    wall: "glass", wallCol: ["#1a4a6a", "#0e3450"], trim: "#3ae0ff", floor: "sand", floorCol: ["#c8b88a", "#a8986a"], deck: "metal", deckCol: ["#8aa0b0", "#6a8090"], side: "#3a4a58",
    water: ["#3ab8d8", "#062a4a"], clear: 0.55, glint: "#aaf0ff", fog: "#0e2e48", fogNear: 5, fogFar: 34, hemi: ["#7ad8ff", "#0a1a2a"], light: 0.95, lamp: "neon", lampCol: "#5ae8ff", dim: true,
    ceil: 5, ceilCol: "#0a2238", props: ["tank", "kelp", "coral", "rock"], air: "bubbles", band: "harp", key: 52, mode: "phr", bpm: [60, 70], murk: "#0a1a24", eyes: "#7affd8", accent: "#3ae0ff" },
  { name: "Flooded Mall", tag: "Dead shop signs and escalators sinking into the water",
    wall: "shops", wallCol: ["#c8c0b8", "#a89e94"], trim: "#ff5aa8", floor: "tiles", floorCol: ["#8a8478", "#746e64"], deck: "marble", deckCol: ["#e4ddd4", "#cfc6bc"], side: "#8a8278",
    water: ["#6ab0a0", "#1a4440"], clear: 0.44, glint: "#ffe0f0", fog: "#8a8a90", fogNear: 6, fogFar: 40, hemi: ["#f0e8f0", "#4a4648"], light: 1.0, lamp: "neon", lampCol: "#ff7ac8", dim: false,
    ceil: 8, ceilCol: "#6a6670", props: ["sign", "bench", "plant", "column"], air: "hum", band: "musicbox", key: 59, mode: "loc", bpm: [62, 72], murk: "#201a24", eyes: "#ff5ad8", accent: "#ff6ab8" },
  { name: "Sewer Canals", tag: "Brick arches, rusty pipes and green water",
    wall: "brick", wallCol: ["#7a5a46", "#664a3a"], trim: "#4a3a2e", floor: "stone", floorCol: ["#3a4434", "#2e382a"], deck: "concrete", deckCol: ["#8a8a80", "#74746a"], side: "#55554c",
    water: ["#6a9a4a", "#1a3014"], clear: 0.32, glint: "#d8ffb0", fog: "#3a4430", fogNear: 4, fogFar: 28, hemi: ["#d8e8b8", "#2a2a1e"], light: 0.85, lamp: "strip", lampCol: "#e8ffb8", dim: true,
    ceil: 5, ceilCol: "#4a3a2e", props: ["pipe", "ladder", "rock", "lantern"], air: "drip", band: "strings", key: 48, mode: "hmin", bpm: [56, 66], murk: "#1a2414", eyes: "#d8ff5a", accent: "#9ad84a" },
  { name: "Sunken Subway", tag: "A drowned station, train cars half under the water",
    wall: "subway", wallCol: ["#e0dcc8", "#c8c4b0"], trim: "#c83a2a", floor: "concrete", floorCol: ["#4a4e50", "#3a3e40"], deck: "concrete", deckCol: ["#a8a8a0", "#929288"], side: "#5a5a56",
    water: ["#4a8a90", "#0e2a30"], clear: 0.4, glint: "#e8f8ff", fog: "#4a5458", fogNear: 6, fogFar: 42, hemi: ["#e8f0f0", "#2e3436"], light: 0.95, lamp: "strip", lampCol: "#f0fff8", dim: false,
    ceil: 6, ceilCol: "#3a3e40", props: ["car", "sign", "column", "bench"], air: "wind", band: "synth", key: 53, mode: "min", bpm: [70, 80], murk: "#141c20", eyes: "#ff4a3a", accent: "#ff5a4a" },
  { name: "Night Lagoon", tag: "A cave lagoon under the stars, fireflies over black water",
    wall: "rock", wallCol: ["#3a3e4a", "#2e3240"], trim: "#5a6a8a", floor: "sand", floorCol: ["#4a5060", "#3a404e"], deck: "stone", deckCol: ["#8a8e98", "#74788a"], side: "#3a3e4a",
    water: ["#2a5a8a", "#040e24"], clear: 0.34, glint: "#c8d8ff", fog: "#101830", fogNear: 5, fogFar: 36, hemi: ["#8aa0d8", "#0a0e1a"], light: 0.8, lamp: "moon", lampCol: "#c8d8ff", dim: true,
    ceil: 14, ceilCol: "#0a0e1c", props: ["rock", "lantern", "lily", "buoy"], air: "wind", band: "flute", key: 50, mode: "dor", bpm: [56, 64], murk: "#06101a", eyes: "#ffe8a8", accent: "#8ab0ff" },
  { name: "Frozen Pool", tag: "Ice floes and frost on the tiles, snow through the broken roof",
    wall: "ice", wallCol: ["#d8eaf4", "#c0dcec"], trim: "#8ac8e8", floor: "ice", floorCol: ["#a8d0e8", "#88b8d8"], deck: "ice", deckCol: ["#eaf6fc", "#d0e8f4"], side: "#a8cce0",
    water: ["#8ad0f0", "#1a4a7a"], clear: 0.58, glint: "#ffffff", fog: "#d8e8f0", fogNear: 7, fogFar: 44, hemi: ["#ffffff", "#8ab0c8"], light: 1.3, lamp: "skylight", lampCol: "#ffffff", dim: false,
    ceil: 7, ceilCol: "#c8dce8", props: ["floe", "column", "ladder", "rock"], air: "wind", band: "bells", key: 62, mode: "min", bpm: [60, 70], murk: "#1a2a40", eyes: "#8ae8ff", accent: "#8ad8ff" },
  { name: "Grand Hotel Spa", tag: "Marble, gold trim and potted palms in a silent spa",
    wall: "marble", wallCol: ["#ece4d8", "#dcd2c4"], trim: "#c89a3a", floor: "mosaic", floorCol: ["#3a8a8a", "#2a7070"], deck: "marble", deckCol: ["#f4eee4", "#e4dccf"], side: "#cfc2ae",
    water: ["#5ad8d0", "#0e5a5a"], clear: 0.62, glint: "#fff4d8", fog: "#d8ccb8", fogNear: 8, fogFar: 44, hemi: ["#fff4e0", "#7a6a50"], light: 1.2, lamp: "square", lampCol: "#ffe8c0", dim: false,
    ceil: 7, ceilCol: "#efe6d6", props: ["plant", "statue", "column", "chair"], air: "steam", band: "piano", key: 60, mode: "dor", bpm: [62, 72], murk: "#1a2a2a", eyes: "#ffd23a", accent: "#e8b84a" },
  { name: "Waterpark After Dark", tag: "Coloured slides and tubes, every ride switched off",
    wall: "tiles", wallCol: ["#4a6a8a", "#3a5a7a"], trim: "#ffcf3a", floor: "tiles", floorCol: ["#3a7ac8", "#2a62a8"], deck: "concrete", deckCol: ["#d8c8a8", "#c4b494"], side: "#8a7a62",
    water: ["#3ac8e0", "#0a3a6a"], clear: 0.55, glint: "#fff0c8", fog: "#1a2a44", fogNear: 6, fogFar: 40, hemi: ["#a8c8ff", "#1a1e2a"], light: 0.9, lamp: "neon", lampCol: "#ffcf5a", dim: true,
    ceil: 12, ceilCol: "#141a2a", props: ["sign", "buoy", "ladder", "plant"], air: "hum", band: "musicbox", key: 55, mode: "whole", bpm: [66, 76], murk: "#10182a", eyes: "#ff8a2a", accent: "#ffcf3a" },
  { name: "Greenhouse Lagoon", tag: "Glass roof, giant leaves and lily pads on the water",
    wall: "glass", wallCol: ["#8ab89a", "#6a9a7a"], trim: "#e8f0e0", floor: "sand", floorCol: ["#7a6a4a", "#64563a"], deck: "moss", deckCol: ["#7ab05a", "#62984a"], side: "#5a4a32",
    water: ["#7ab880", "#1a3a24"], clear: 0.4, glint: "#f0ffd8", fog: "#a8c8a0", fogNear: 6, fogFar: 38, hemi: ["#f0ffe0", "#3a4a2a"], light: 1.25, lamp: "skylight", lampCol: "#f8ffe8", dim: false,
    ceil: 10, ceilCol: "#d8f0d8", props: ["lily", "plant", "rock", "kelp"], air: "drip", band: "flute", key: 57, mode: "dor", bpm: [64, 72], murk: "#14241a", eyes: "#ffea5a", accent: "#7ad85a" },
  { name: "Reservoir Pumpworks", tag: "Concrete chambers, huge pipes and yellow railings",
    wall: "concrete", wallCol: ["#8a8a84", "#76766f"], trim: "#ffcf2a", floor: "concrete", floorCol: ["#4e504c", "#3e403c"], deck: "metal", deckCol: ["#7a8088", "#646a72"], side: "#4a4e54",
    water: ["#5a9aa0", "#0e2a30"], clear: 0.38, glint: "#e8f4ff", fog: "#5a6066", fogNear: 6, fogFar: 44, hemi: ["#e0e8f0", "#30343a"], light: 0.95, lamp: "strip", lampCol: "#fff0c8", dim: false,
    ceil: 11, ceilCol: "#5a5e62", props: ["pipe", "ladder", "column", "sign"], air: "hum", band: "synth", key: 46, mode: "phr", bpm: [72, 82], murk: "#141a1e", eyes: "#ffb02a", accent: "#ffcf2a" },
  { name: "Drowned Library", tag: "Bookshelves rising from the water, candles in the dark",
    wall: "books", wallCol: ["#6a4a34", "#5a3e2a"], trim: "#c8a060", floor: "stone", floorCol: ["#4a3e32", "#3e3428"], deck: "wood", deckCol: ["#8a6040", "#744e34"], side: "#4a3020",
    water: ["#6a8a6a", "#14201a"], clear: 0.3, glint: "#ffe8b8", fog: "#2e2620", fogNear: 4, fogFar: 30, hemi: ["#ffe0b0", "#1a120c"], light: 0.85, lamp: "lantern", lampCol: "#ffb050", dim: true,
    ceil: 9, ceilCol: "#2a1e16", props: ["shelf", "lantern", "statue", "column"], air: "drip", band: "organ", key: 50, mode: "hmin", bpm: [54, 62], murk: "#1a140e", eyes: "#ffcf4a", accent: "#e8b060" },
  { name: "Coral Grotto", tag: "A sea cave lit by glowing coral and drifting jelly lights",
    wall: "rock", wallCol: ["#5a4a6a", "#4a3a5a"], trim: "#ff7ac8", floor: "sand", floorCol: ["#a89070", "#8a7458"], deck: "stone", deckCol: ["#a8948a", "#928078"], side: "#5a4a58",
    water: ["#4ac8c8", "#082a3a"], clear: 0.55, glint: "#ffd8f0", fog: "#2a2040", fogNear: 5, fogFar: 36, hemi: ["#ffb8e8", "#1a1028"], light: 0.95, lamp: "neon", lampCol: "#ff8ad8", dim: true,
    ceil: 10, ceilCol: "#2a1e34", props: ["coral", "kelp", "rock", "lantern"], air: "bubbles", band: "celesta", key: 54, mode: "loc", bpm: [60, 70], murk: "#1a0e24", eyes: "#5affe8", accent: "#ff7ac8" },
  { name: "Rain Atrium", tag: "An open roof, rain falling in sheets onto the pool",
    wall: "concrete", wallCol: ["#a8acb0", "#94989c"], trim: "#5a8ab0", floor: "tiles", floorCol: ["#5a7a8a", "#4a6a7a"], deck: "concrete", deckCol: ["#b8bcc0", "#a4a8ac"], side: "#6a6e74",
    water: ["#6aa0b8", "#102a3a"], clear: 0.42, glint: "#e8f4ff", fog: "#8a98a4", fogNear: 5, fogFar: 36, hemi: ["#e8f0f8", "#3a4048"], light: 1.05, lamp: "skylight", lampCol: "#e8f4ff", dim: false,
    ceil: 16, ceilCol: "#6a7480", props: ["column", "plant", "bench", "ladder"], air: "rain", band: "piano", key: 52, mode: "min", bpm: [60, 70], murk: "#121c24", eyes: "#ffe27a", accent: "#7ab8e8" },
  { name: "Old Ferry Dock", tag: "Wooden piers and swinging lamps in thick harbour fog",
    wall: "wood", wallCol: ["#5a4a3a", "#4a3e30"], trim: "#2a2018", floor: "sand", floorCol: ["#4a4a3e", "#3a3a30"], deck: "wood", deckCol: ["#9a7a5a", "#846848"], side: "#4a3a2a",
    water: ["#4a7a7a", "#08201e"], clear: 0.3, glint: "#ffe8c0", fog: "#6a7470", fogNear: 4, fogFar: 30, hemi: ["#e8ece0", "#2a2a24"], light: 0.9, lamp: "lantern", lampCol: "#ffc870", dim: true,
    ceil: 18, ceilCol: "#2a2e2c", props: ["buoy", "lantern", "rock", "ladder"], air: "wind", band: "strings", key: 47, mode: "dor", bpm: [58, 66], murk: "#0e1614", eyes: "#ffd85a", accent: "#e8a85a" },
  { name: "Crystal Cistern", tag: "Rows of carved columns in amber light under a vaulted roof",
    wall: "rock", wallCol: ["#8a6a4a", "#76583c"], trim: "#ffb04a", floor: "stone", floorCol: ["#4a3a2a", "#3a2e20"], deck: "stone", deckCol: ["#b89a78", "#a48666"], side: "#6a503a",
    water: ["#8a9a5a", "#1a1a0a"], clear: 0.36, glint: "#ffd890", fog: "#4a3020", fogNear: 5, fogFar: 36, hemi: ["#ffd8a0", "#2a1a10"], light: 0.95, lamp: "lantern", lampCol: "#ff9a3a", dim: true,
    ceil: 9, ceilCol: "#3a2a1c", props: ["column", "statue", "lantern", "rock"], air: "drip", band: "choir", key: 49, mode: "phr", bpm: [52, 60], murk: "#1a120a", eyes: "#ff5a2a", accent: "#ffa040" },
  { name: "Moonlit Baths", tag: "Old stone baths under a round window full of moon",
    wall: "marble", wallCol: ["#b8b4c8", "#a4a0b6"], trim: "#d8d0f0", floor: "mosaic", floorCol: ["#3a4a7a", "#2e3c68"], deck: "marble", deckCol: ["#d8d4e4", "#c4c0d4"], side: "#8a86a0",
    water: ["#5a7ad8", "#0a1440"], clear: 0.5, glint: "#e8e8ff", fog: "#2a2e4a", fogNear: 6, fogFar: 40, hemi: ["#c8d0ff", "#14162a"], light: 0.95, lamp: "moon", lampCol: "#d8e0ff", dim: true,
    ceil: 12, ceilCol: "#1a1c30", props: ["statue", "column", "plant", "lantern"], air: "drip", band: "harp", key: 56, mode: "min", bpm: [56, 64], murk: "#0c0e22", eyes: "#c8a8ff", accent: "#a8a0ff" },
  { name: "The Deep End", tag: "The last pool: black water, red emergency lights",
    wall: "tiles", wallCol: ["#4a4e56", "#3a3e46"], trim: "#ff2a2a", floor: "tiles", floorCol: ["#1a2a3a", "#121e2a"], deck: "tiles", deckCol: ["#8a8e96", "#74787e"], side: "#3a3e44",
    water: ["#2a5a6a", "#02080e"], clear: 0.28, glint: "#ffb0a0", fog: "#140a0c", fogNear: 4, fogFar: 30, hemi: ["#ff9a9a", "#0a0406"], light: 0.85, lamp: "strip", lampCol: "#ff4a3a", dim: true,
    ceil: 7, ceilCol: "#1a1416", props: ["column", "ladder", "sign", "pipe"], air: "hum", band: "choir", key: 45, mode: "loc", bpm: [64, 74], murk: "#08040a", eyes: "#ff2a2a", accent: "#ff4a3a" },
];
