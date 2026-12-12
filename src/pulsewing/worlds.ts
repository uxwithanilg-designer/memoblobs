// Pulsewing GP — the 20 worlds of the anti-gravity circuit. Each has its own sky, ground and mountains, the colours of
// its track (surface, neon edges, accent for boosters), a landmark in the middle of the circuit, its weather, the
// hazards that belong there (lava geysers on the volcano, ice slicks on the glacier...) and its own band. Stages
// 1–1000 go through them 50 at a time; after that the remix worlds mix two of them (one's sky and land with
// another's track and hazards), mirror the circuits and draw new seeds, so the endless stages keep looking new.

export type Weather = "embers" | "snow" | "bubbles" | "sand" | "rain" | "stars" | "petals" | "ash" | "spores" | "sparks" | "leaves" | "none";
export type Landmark = "volcano" | "icespire" | "whale" | "mesa" | "towers" | "stormeye" | "temple" | "asteroids" | "crystals" | "station" | "aurora" | "peak" | "swamp" | "dome" | "ringplanet" | "tesla" | "core" | "iceberg" | "pyramid" | "rift";
export type HazKind = "geyser" | "rock" | "laser" | "mine" | "crusher" | "pylon" | "slick";
export type Band = "dnb" | "trance" | "liquid" | "phonk" | "synthwave" | "euphoric" | "tribal" | "space" | "crystal" | "industrial" | "bigroom" | "taiko" | "boss";
export type Mode = "min" | "dor" | "phr" | "hmin" | "maj" | "mix" | "lyd";

export interface World {
  name: string;
  /** sky top, horizon, under the horizon; fog colour */
  sky: [string, string, string]; fog: string;
  /** the ground low and high, the far mountains */
  ground: [string, string]; hills: string;
  /** the track surface, its markings, the neon edges (two tones), the accent for boosters, the energy strip */
  track: string; mark: string; edge: string; edge2: string; accent: string; strip: string;
  /** the sun or main light, and its strength */
  sun: string; sunK: number;
  weather: Weather; landmark: Landmark;
  /** what the geysers spray (lava, steam, water, gas...) */
  spray: string;
  hazards: HazKind[];
  music: { band: Band; root: number; mode: Mode; bpm: number };
}

export const WORLDS: World[] = [
  { name: "Volcano Rim", sky: ["#2a0606", "#c2361a", "#3a0d06"], fog: "#5a1608", ground: ["#1a0805", "#4a1a0e"], hills: "#2a0b06", track: "#140c0c", mark: "#ffcf7a", edge: "#ff6a1a", edge2: "#ffd23a", accent: "#7aff8a", strip: "#4ad8ff", sun: "#ff7a3a", sunK: 1.1, weather: "embers", landmark: "volcano", spray: "#ff5a12", hazards: ["geyser", "rock", "pylon"], music: { band: "dnb", root: 38, mode: "phr", bpm: 172 } },
  { name: "Glacier Spires", sky: ["#0a1f3a", "#5aa8e8", "#a8d8f8"], fog: "#6a9cc8", ground: ["#5a80a8", "#a8c8e4"], hills: "#3e6288", track: "#0e1a2a", mark: "#e8fbff", edge: "#3ad8ff", edge2: "#ffffff", accent: "#ff5ad8", strip: "#7aff9a", sun: "#ffffff", sunK: 1.3, weather: "snow", landmark: "icespire", spray: "#dff6ff", hazards: ["slick", "rock", "laser"], music: { band: "trance", root: 41, mode: "min", bpm: 138 } },
  { name: "Coral Tube", sky: ["#021a2a", "#0a6a8a", "#04283a"], fog: "#0a4a66", ground: ["#0a3a44", "#1a7a6a"], hills: "#06303a", track: "#081820", mark: "#7affea", edge: "#2affd0", edge2: "#ff7ab0", accent: "#ffd23a", strip: "#ff8a3a", sun: "#9affff", sunK: 0.8, weather: "bubbles", landmark: "whale", spray: "#bfffff", hazards: ["geyser", "mine", "crusher"], music: { band: "liquid", root: 45, mode: "dor", bpm: 174 } },
  { name: "Desert Canyon", sky: ["#3a1a4a", "#ff9a4a", "#ffd08a"], fog: "#e8a06a", ground: ["#b8622a", "#e8a05a"], hills: "#8a3a1a", track: "#1a1210", mark: "#fff0c0", edge: "#ffb02e", edge2: "#ff4a3a", accent: "#2affd0", strip: "#3a9aff", sun: "#ffe0a0", sunK: 1.4, weather: "sand", landmark: "mesa", spray: "#ffd9a0", hazards: ["rock", "pylon", "slick"], music: { band: "phonk", root: 40, mode: "phr", bpm: 140 } },
  { name: "Neon Megacity", sky: ["#05031a", "#3a0a6a", "#ff2a8a"], fog: "#2a0a4a", ground: ["#0a0618", "#1a0a3a"], hills: "#140630", track: "#0a0812", mark: "#ff9aff", edge: "#ff2ad8", edge2: "#2ae6ff", accent: "#ffe14a", strip: "#3aff8a", sun: "#ff7ad8", sunK: 0.9, weather: "rain", landmark: "towers", spray: "#ff7ae0", hazards: ["laser", "crusher", "mine"], music: { band: "synthwave", root: 43, mode: "min", bpm: 118 } },
  { name: "Storm Sky", sky: ["#0a0e1a", "#3a4a6a", "#6a7a9a"], fog: "#3a4660", ground: ["#2a3448", "#5a6a88"], hills: "#1a2236", track: "#0c1018", mark: "#dfe8ff", edge: "#7a9aff", edge2: "#ffffff", accent: "#ffe14a", strip: "#3affd8", sun: "#c8d8ff", sunK: 1.0, weather: "rain", landmark: "stormeye", spray: "#bfe0ff", hazards: ["laser", "geyser", "rock"], music: { band: "euphoric", root: 42, mode: "min", bpm: 140 } },
  { name: "Jungle Ruins", sky: ["#0a2a1a", "#5aaa6a", "#d8f0a0"], fog: "#6aaa6a", ground: ["#1a4a1a", "#4a8a2a"], hills: "#14361a", track: "#121810", mark: "#e8ffc0", edge: "#7aff3a", edge2: "#ffd23a", accent: "#ff4a8a", strip: "#3ad8ff", sun: "#fff0b0", sunK: 1.2, weather: "leaves", landmark: "temple", spray: "#9aff6a", hazards: ["pylon", "crusher", "geyser"], music: { band: "tribal", root: 43, mode: "dor", bpm: 128 } },
  { name: "Asteroid Belt", sky: ["#000004", "#0a0a2a", "#14061a"], fog: "#08081a", ground: ["#16141a", "#3a3640"], hills: "#0c0a12", track: "#0a0a10", mark: "#c8d0ff", edge: "#8a6aff", edge2: "#3ad8ff", accent: "#ffb02e", strip: "#7aff9a", sun: "#ffffff", sunK: 1.2, weather: "stars", landmark: "asteroids", spray: "#c8a0ff", hazards: ["rock", "mine", "laser"], music: { band: "space", root: 36, mode: "lyd", bpm: 126 } },
  { name: "Crystal Caves", sky: ["#0a0418", "#3a1a6a", "#1a0a30"], fog: "#2a1050", ground: ["#1a0a30", "#4a2a7a"], hills: "#140822", track: "#0e0a18", mark: "#f0d8ff", edge: "#c86aff", edge2: "#6af0ff", accent: "#ffe14a", strip: "#ff6ab0", sun: "#e0a0ff", sunK: 0.8, weather: "sparks", landmark: "crystals", spray: "#e8b0ff", hazards: ["pylon", "laser", "mine"], music: { band: "crystal", root: 47, mode: "lyd", bpm: 132 } },
  { name: "Solar Station", sky: ["#1a0a00", "#ff8a1a", "#3a1404"], fog: "#6a2a08", ground: ["#2a1a10", "#5a3a20"], hills: "#1a0e06", track: "#141010", mark: "#fff0b0", edge: "#ffd23a", edge2: "#ff6a1a", accent: "#3affd8", strip: "#4a8aff", sun: "#fff0a0", sunK: 1.5, weather: "sparks", landmark: "station", spray: "#ffd23a", hazards: ["laser", "crusher", "geyser"], music: { band: "industrial", root: 38, mode: "hmin", bpm: 145 } },
  { name: "Aurora Tundra", sky: ["#020a1a", "#0a3a4a", "#1a5a5a"], fog: "#0a3040", ground: ["#4a6a80", "#9ab8cc"], hills: "#4a6a7a", track: "#0a121a", mark: "#d8fff0", edge: "#3affb0", edge2: "#b06aff", accent: "#ff7a3a", strip: "#ffe14a", sun: "#bfffe0", sunK: 0.9, weather: "snow", landmark: "aurora", spray: "#c0fff0", hazards: ["slick", "pylon", "geyser"], music: { band: "trance", root: 44, mode: "dor", bpm: 136 } },
  { name: "Sakura Peaks", sky: ["#2a0a2a", "#ff8ab8", "#ffd8e8"], fog: "#e8a0c0", ground: ["#4a2a3a", "#8a5a6a"], hills: "#3a1a2a", track: "#140c12", mark: "#ffe8f4", edge: "#ff5aa8", edge2: "#ffffff", accent: "#3affd8", strip: "#ffd23a", sun: "#ffe8f0", sunK: 1.2, weather: "petals", landmark: "peak", spray: "#ffc0e0", hazards: ["crusher", "pylon", "laser"], music: { band: "taiko", root: 45, mode: "min", bpm: 150 } },
  { name: "Toxic Marsh", sky: ["#0a1404", "#4a6a0a", "#1a2a06"], fog: "#3a5008", ground: ["#1a2408", "#3a4a10"], hills: "#121a04", track: "#0e120a", mark: "#e8ff9a", edge: "#b8ff2a", edge2: "#ff3ad8", accent: "#3ad8ff", strip: "#ff8a3a", sun: "#e0ff8a", sunK: 0.9, weather: "spores", landmark: "swamp", spray: "#b8ff3a", hazards: ["geyser", "slick", "mine"], music: { band: "dnb", root: 39, mode: "min", bpm: 174 } },
  { name: "Moon Base", sky: ["#000000", "#10141a", "#1a1e26"], fog: "#0a0c12", ground: ["#4a4e56", "#8a8e96"], hills: "#3a3e46", track: "#0c0e12", mark: "#ffffff", edge: "#3a9aff", edge2: "#ffffff", accent: "#ff4a6a", strip: "#3aff8a", sun: "#ffffff", sunK: 1.4, weather: "stars", landmark: "dome", spray: "#d8e8ff", hazards: ["rock", "laser", "crusher"], music: { band: "space", root: 41, mode: "dor", bpm: 122 } },
  { name: "Ring Planet", sky: ["#04020e", "#2a1a4a", "#6a3a6a"], fog: "#20143a", ground: ["#3a2a3a", "#6a4a5a"], hills: "#1a1022", track: "#0c0a12", mark: "#ffe8d0", edge: "#ffb06a", edge2: "#c86aff", accent: "#3affd8", strip: "#ffe14a", sun: "#ffd8b0", sunK: 1.1, weather: "stars", landmark: "ringplanet", spray: "#ffb0e0", hazards: ["mine", "laser", "rock"], music: { band: "euphoric", root: 46, mode: "lyd", bpm: 138 } },
  { name: "Thunder Plains", sky: ["#06081a", "#2a2a5a", "#4a3a6a"], fog: "#24244a", ground: ["#1a1a2a", "#3a3a54"], hills: "#10101e", track: "#0a0a12", mark: "#e0e8ff", edge: "#4ad8ff", edge2: "#ffe14a", accent: "#ff4a8a", strip: "#7aff9a", sun: "#c8d0ff", sunK: 0.9, weather: "rain", landmark: "tesla", spray: "#a0e8ff", hazards: ["laser", "geyser", "pylon"], music: { band: "industrial", root: 40, mode: "phr", bpm: 150 } },
  { name: "Magma Core", sky: ["#100200", "#6a1000", "#ff4a0a"], fog: "#4a0a02", ground: ["#140402", "#3a0a04"], hills: "#1a0402", track: "#100808", mark: "#ffd0a0", edge: "#ff3a1a", edge2: "#ffb02e", accent: "#3affff", strip: "#9a7aff", sun: "#ff6a2a", sunK: 1.2, weather: "embers", landmark: "core", spray: "#ff7a1a", hazards: ["geyser", "crusher", "rock"], music: { band: "bigroom", root: 37, mode: "hmin", bpm: 128 } },
  { name: "Frozen Sea", sky: ["#08142a", "#4a7aaa", "#a8d0f0"], fog: "#7aa8d0", ground: ["#3a6a9a", "#d8ecff"], hills: "#2a4a6a", track: "#0a1220", mark: "#e8f6ff", edge: "#6ad8ff", edge2: "#3a7aff", accent: "#ffb02e", strip: "#ff6ab0", sun: "#ffffff", sunK: 1.2, weather: "snow", landmark: "iceberg", spray: "#e0f8ff", hazards: ["slick", "mine", "crusher"], music: { band: "liquid", root: 42, mode: "maj", bpm: 172 } },
  { name: "Gold Temple", sky: ["#1a0e02", "#c8801a", "#ffd88a"], fog: "#b8782a", ground: ["#5a3a10", "#b8882a"], hills: "#3a2408", track: "#141008", mark: "#fff4c0", edge: "#ffd23a", edge2: "#ff8a2a", accent: "#3a8aff", strip: "#3affb0", sun: "#fff0c0", sunK: 1.4, weather: "sand", landmark: "pyramid", spray: "#ffe08a", hazards: ["crusher", "laser", "pylon"], music: { band: "taiko", root: 41, mode: "hmin", bpm: 146 } },
  { name: "Rift Core", sky: ["#000000", "#2a0a3a", "#ff2a6a"], fog: "#1a0624", ground: ["#0a0410", "#2a0a30"], hills: "#08020c", track: "#08060c", mark: "#ffffff", edge: "#ff2a6a", edge2: "#2affff", accent: "#ffe14a", strip: "#7aff3a", sun: "#ff6ab0", sunK: 1.0, weather: "sparks", landmark: "rift", spray: "#ff3aa0", hazards: ["laser", "mine", "geyser", "crusher"], music: { band: "bigroom", root: 39, mode: "min", bpm: 132 } },
];

export const PER_WORLD = 50;
export const DESIGNED = WORLDS.length * PER_WORLD;
