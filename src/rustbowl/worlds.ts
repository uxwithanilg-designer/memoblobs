// Rustbowl Derby — the 20 arenas of the demolition tour. Each has its own sky and light (blazing noon, sunset, a
// floodlit night, a storm), its own ground (dirt, mud, sand, snow, ice, asphalt, concrete, a steel deck) and how
// much grip it gives, its walls (tyre stacks, concrete blocks, shipping containers, hay bales, snow banks... or no
// walls at all on the rooftops and docks, where you can push a car over the edge), its stands and crowd, the props
// that fill it, the hazards that belong there (oil, mud, fire jets, a wrecking ball, a crusher press, spike strips,
// falling rocks, conveyor belts) and its own band. Stages 1–1000 go through them 50 at a time; after that the remix
// arenas mix two of them (one's sky and stands with another's floor plan and hazards) with new seeds.

export type Ground = "dirt" | "mud" | "sand" | "snow" | "ice" | "asphalt" | "concrete" | "metal" | "grass";
export type WallKind = "tyres" | "concrete" | "containers" | "bales" | "snow" | "rails" | "fence" | "logs" | "rock";
export type Edge = "none" | "roof" | "water" | "lava" | "cliff";
export type Light = "day" | "sunset" | "night" | "storm" | "indoor";
export type Weather = "dust" | "rain" | "snow" | "embers" | "sparks" | "leaves" | "confetti" | "none";
export type Prop = "stands" | "lights" | "cacti" | "pines" | "palms" | "cranes" | "stacks" | "barns" | "skyline" | "rocks" | "silos" | "pipes" | "bunkers" | "dunes" | "shacks" | "billboards";
export type HazKind = "oil" | "mud" | "fire" | "crusher" | "ball" | "spikes" | "barrels" | "conveyor" | "rocks";
export type Shape = "bowl" | "oval" | "square" | "octagon" | "stadium" | "cross" | "ring" | "eight";
export type Band = "garage" | "punk" | "metal" | "stoner" | "rockabilly" | "funk" | "hiphop" | "surf" | "country" | "electro" | "industrial" | "blues" | "boss";
export type Mode = "min" | "dor" | "phr" | "hmin" | "maj" | "mix" | "lyd";

export interface World {
  name: string;
  /** sky top, horizon, below; fog */
  sky: [string, string, string]; fog: string;
  light: Light; sun: string; sunK: number;
  ground: Ground;
  /** the floor's two tones and its tyre marks */
  floor: [string, string]; marks: string;
  wall: WallKind; wallCol: [string, string];
  /** where the arena has no wall: you can be pushed off the edge */
  edge: Edge;
  /** the world's colour for banners and highlights */
  accent: string;
  /** the crowd's shirt colours (empty = no crowd) */
  crowd: string[];
  props: Prop[];
  weather: Weather;
  hazards: HazKind[];
  shapes: Shape[];
  music: { band: Band; root: number; mode: Mode; bpm: number };
}

export const WORLDS: World[] = [
  { name: "Dust Bowl", sky: ["#3a7ad8", "#f0c890", "#d89a5a"], fog: "#e0b484", light: "day", sun: "#fff0d0", sunK: 1.5, ground: "dirt", floor: ["#9a6638", "#c48a52"], marks: "#5a3a1e", wall: "tyres", wallCol: ["#1a1a1c", "#f2f2f2"], edge: "none", accent: "#ffb02e", crowd: ["#e84a3a", "#f0d040", "#3a8ae8", "#f2f2f2"], props: ["stands", "lights", "cacti", "billboards"], weather: "dust", hazards: ["oil", "barrels", "mud"], shapes: ["bowl", "oval", "stadium"], music: { band: "country", root: 40, mode: "mix", bpm: 150 } },
  { name: "Mudslide Pit", sky: ["#2a3038", "#6a727a", "#4a4a44"], fog: "#5a5e5e", light: "storm", sun: "#c8d0d8", sunK: 0.9, ground: "mud", floor: ["#4a3420", "#6a4a2a"], marks: "#2a1a0c", wall: "concrete", wallCol: ["#8a8a86", "#e8c040"], edge: "none", accent: "#e8c040", crowd: ["#3a6a3a", "#e8e0c0", "#c83a2a"], props: ["stands", "lights", "pines"], weather: "rain", hazards: ["mud", "oil", "spikes"], shapes: ["oval", "square", "ring"], music: { band: "stoner", root: 38, mode: "phr", bpm: 96 } },
  { name: "Scrapyard Kings", sky: ["#4a5a7a", "#c8a880", "#8a6a4a"], fog: "#a08a70", light: "sunset", sun: "#ffc890", sunK: 1.2, ground: "dirt", floor: ["#5a4a3a", "#7a6a54"], marks: "#2a2018", wall: "containers", wallCol: ["#a83a2a", "#3a6a9a"], edge: "none", accent: "#ff7a2a", crowd: [], props: ["stacks", "cranes", "pipes"], weather: "dust", hazards: ["ball", "barrels", "crusher"], shapes: ["square", "cross", "octagon"], music: { band: "industrial", root: 40, mode: "hmin", bpm: 140 } },
  { name: "Frostbite Rink", sky: ["#5a8ac8", "#d8e8f4", "#a8c4dc"], fog: "#c8dcec", light: "day", sun: "#ffffff", sunK: 1.3, ground: "ice", floor: ["#a8c8e0", "#d8eaf6"], marks: "#7a9ab4", wall: "snow", wallCol: ["#f4f8fc", "#c83a3a"], edge: "none", accent: "#3ad8ff", crowd: ["#c83a3a", "#2a4a8a", "#f4f4f4", "#e8c040"], props: ["stands", "pines", "lights"], weather: "snow", hazards: ["oil", "barrels", "spikes"], shapes: ["bowl", "oval", "ring"], music: { band: "punk", root: 42, mode: "min", bpm: 176 } },
  { name: "Harbor Smash", sky: ["#2a3a6a", "#f08a5a", "#c85a4a"], fog: "#b8705a", light: "sunset", sun: "#ffb070", sunK: 1.2, ground: "concrete", floor: ["#6a6a6c", "#8a8a8a"], marks: "#3a3a3c", wall: "containers", wallCol: ["#2a7a5a", "#d8a02a"], edge: "water", accent: "#ff8a3a", crowd: [], props: ["cranes", "stacks", "lights"], weather: "none", hazards: ["barrels", "oil", "conveyor"], shapes: ["square", "stadium", "cross"], music: { band: "funk", root: 43, mode: "dor", bpm: 112 } },
  { name: "Neon Night Arena", sky: ["#04040e", "#1a0a3a", "#2a0a2a"], fog: "#14082a", light: "night", sun: "#c8a0ff", sunK: 0.7, ground: "asphalt", floor: ["#1e1e24", "#2c2c34"], marks: "#0a0a0e", wall: "concrete", wallCol: ["#3a3a44", "#ff2ad8"], edge: "none", accent: "#ff2ad8", crowd: ["#ff2ad8", "#2ae6ff", "#ffe14a", "#f4f4f4"], props: ["stands", "lights", "billboards"], weather: "confetti", hazards: ["fire", "oil", "barrels"], shapes: ["bowl", "octagon", "eight"], music: { band: "electro", root: 41, mode: "min", bpm: 128 } },
  { name: "Rooftop Rumble", sky: ["#1a1a4a", "#c86a8a", "#5a3a6a"], fog: "#6a4a6a", light: "sunset", sun: "#ffa0a0", sunK: 1.0, ground: "concrete", floor: ["#5a5a62", "#74747c"], marks: "#2e2e34", wall: "rails", wallCol: ["#c8c8d0", "#e8c040"], edge: "roof", accent: "#ffd23a", crowd: [], props: ["skyline", "billboards"], weather: "none", hazards: ["barrels", "spikes", "oil"], shapes: ["square", "octagon", "cross"], music: { band: "hiphop", root: 41, mode: "dor", bpm: 92 } },
  { name: "Canyon Quarry", sky: ["#4a8ad8", "#f4c8a0", "#c88a5a"], fog: "#d8a47a", light: "day", sun: "#fff4d8", sunK: 1.5, ground: "dirt", floor: ["#a87448", "#c89260"], marks: "#6a4424", wall: "rock", wallCol: ["#8a5a3a", "#b07a50"], edge: "cliff", accent: "#ff8a2a", crowd: [], props: ["rocks", "cranes", "dunes"], weather: "dust", hazards: ["rocks", "barrels", "mud"], shapes: ["bowl", "oval", "square"], music: { band: "metal", root: 40, mode: "phr", bpm: 168 } },
  { name: "Volcano Forge", sky: ["#1a0604", "#8a2a0a", "#3a0a04"], fog: "#4a1206", light: "night", sun: "#ff7a3a", sunK: 1.1, ground: "metal", floor: ["#2a2220", "#3c302c"], marks: "#140e0c", wall: "concrete", wallCol: ["#2a2a2a", "#ff6a1a"], edge: "lava", accent: "#ff5a1a", crowd: ["#ff5a1a", "#2a2a2a", "#f0d040"], props: ["rocks", "pipes", "lights"], weather: "embers", hazards: ["fire", "crusher", "barrels"], shapes: ["octagon", "ring", "bowl"], music: { band: "metal", root: 38, mode: "hmin", bpm: 178 } },
  { name: "Farmyard Fury", sky: ["#4a9ae8", "#cfe8f8", "#a8c890"], fog: "#c0d8b8", light: "day", sun: "#fff8e0", sunK: 1.4, ground: "grass", floor: ["#6a7a34", "#8a5a30"], marks: "#3a2a14", wall: "bales", wallCol: ["#e0c060", "#b89040"], edge: "none", accent: "#ff4a3a", crowd: ["#c83a2a", "#3a6ac8", "#f4f4f4", "#e8c040"], props: ["barns", "silos", "stands"], weather: "leaves", hazards: ["mud", "barrels", "spikes"], shapes: ["oval", "square", "eight"], music: { band: "rockabilly", root: 43, mode: "maj", bpm: 168 } },
  { name: "Speedway Oval", sky: ["#3a7ad8", "#d8e8f8", "#9ab0c8"], fog: "#c0d0e0", light: "day", sun: "#ffffff", sunK: 1.4, ground: "asphalt", floor: ["#3a3a40", "#4c4c52"], marks: "#1a1a1e", wall: "concrete", wallCol: ["#e8e8e8", "#d83a3a"], edge: "none", accent: "#ff3a4a", crowd: ["#d83a3a", "#f4f4f4", "#2a4ab8", "#f0d040"], props: ["stands", "lights", "billboards"], weather: "confetti", hazards: ["oil", "spikes", "barrels"], shapes: ["stadium", "eight", "oval"], music: { band: "garage", root: 40, mode: "mix", bpm: 156 } },
  { name: "Bayou Swamp", sky: ["#2a3a2a", "#8a9a6a", "#4a5a3a"], fog: "#6a7a5a", light: "storm", sun: "#e0e8c0", sunK: 0.9, ground: "mud", floor: ["#3e3a22", "#5a5030"], marks: "#22200e", wall: "logs", wallCol: ["#5a3a1e", "#7a5a30"], edge: "water", accent: "#b8e83a", crowd: [], props: ["shacks", "pines"], weather: "rain", hazards: ["mud", "oil", "barrels"], shapes: ["ring", "oval", "bowl"], music: { band: "blues", root: 40, mode: "dor", bpm: 104 } },
  { name: "Ghost Town", sky: ["#3a2a5a", "#e88a5a", "#a85a3a"], fog: "#c07a5a", light: "sunset", sun: "#ffa060", sunK: 1.2, ground: "sand", floor: ["#b08458", "#c89a6a"], marks: "#6a4a2a", wall: "fence", wallCol: ["#6a4a2a", "#8a6a3a"], edge: "none", accent: "#ffb05a", crowd: [], props: ["shacks", "cacti", "dunes"], weather: "dust", hazards: ["barrels", "oil", "spikes"], shapes: ["cross", "square", "stadium"], music: { band: "surf", root: 45, mode: "hmin", bpm: 160 } },
  { name: "Factory Floor", sky: ["#14161a", "#3a3e44", "#22252a"], fog: "#2a2e34", light: "indoor", sun: "#ffe8c0", sunK: 1.0, ground: "concrete", floor: ["#4a4c50", "#5c5e62"], marks: "#26282c", wall: "concrete", wallCol: ["#3a3c40", "#ffd23a"], edge: "none", accent: "#ffd23a", crowd: [], props: ["pipes", "cranes", "lights"], weather: "sparks", hazards: ["crusher", "conveyor", "fire"], shapes: ["square", "cross", "octagon"], music: { band: "industrial", root: 38, mode: "phr", bpm: 132 } },
  { name: "Beach Brawl", sky: ["#2a8ae8", "#bfe8ff", "#7ad8e8"], fog: "#a8dcec", light: "day", sun: "#fffbe8", sunK: 1.6, ground: "sand", floor: ["#d8b880", "#ecd4a0"], marks: "#a8885a", wall: "tyres", wallCol: ["#1a1a1c", "#3ad8ff"], edge: "water", accent: "#3ad8ff", crowd: ["#ff5a8a", "#3ad8ff", "#ffe14a", "#f4f4f4"], props: ["palms", "stands", "billboards"], weather: "none", hazards: ["oil", "barrels", "mud"], shapes: ["bowl", "stadium", "ring"], music: { band: "surf", root: 43, mode: "mix", bpm: 168 } },
  { name: "Monster Dome", sky: ["#06060c", "#1a1430", "#0e0a1a"], fog: "#120e22", light: "indoor", sun: "#ffd0a0", sunK: 1.0, ground: "dirt", floor: ["#5a3e26", "#74522e"], marks: "#2a1c10", wall: "concrete", wallCol: ["#2a2a32", "#3ad8ff"], edge: "none", accent: "#3affb0", crowd: ["#3affb0", "#ff4a8a", "#ffe14a", "#3a8aff"], props: ["stands", "lights"], weather: "sparks", hazards: ["fire", "barrels", "ball"], shapes: ["bowl", "eight", "ring"], music: { band: "metal", root: 40, mode: "min", bpm: 172 } },
  { name: "Glacier Base", sky: ["#3a5a8a", "#c8d8e8", "#e8f0f8"], fog: "#d0dcea", light: "storm", sun: "#f0f6ff", sunK: 1.0, ground: "snow", floor: ["#c8d4e0", "#e8eef6"], marks: "#8a9aac", wall: "snow", wallCol: ["#f4f8fc", "#3a7ac8"], edge: "cliff", accent: "#5ac8ff", crowd: [], props: ["pines", "rocks", "cranes"], weather: "snow", hazards: ["rocks", "oil", "spikes"], shapes: ["octagon", "bowl", "square"], music: { band: "punk", root: 40, mode: "dor", bpm: 184 } },
  { name: "Proving Ground", sky: ["#5a7a9a", "#d8d0b8", "#a89a7a"], fog: "#b8ae94", light: "day", sun: "#fff4e0", sunK: 1.4, ground: "dirt", floor: ["#7a6a48", "#94825a"], marks: "#4a3e24", wall: "concrete", wallCol: ["#8a8a7a", "#6a7a4a"], edge: "none", accent: "#a8d83a", crowd: [], props: ["bunkers", "cranes", "rocks"], weather: "dust", hazards: ["spikes", "barrels", "crusher"], shapes: ["cross", "square", "octagon"], music: { band: "hiphop", root: 38, mode: "phr", bpm: 96 } },
  { name: "Midnight Overpass", sky: ["#02040e", "#0a1a3a", "#1a1a3a"], fog: "#0a122a", light: "night", sun: "#a0c0ff", sunK: 0.7, ground: "asphalt", floor: ["#222228", "#30303a"], marks: "#0c0c10", wall: "rails", wallCol: ["#b0b4c0", "#ff8a1a"], edge: "roof", accent: "#ff8a1a", crowd: [], props: ["skyline", "lights", "billboards"], weather: "rain", hazards: ["oil", "barrels", "spikes"], shapes: ["stadium", "cross", "square"], music: { band: "electro", root: 43, mode: "phr", bpm: 124 } },
  { name: "Thunderdome", sky: ["#08080e", "#2a1a3a", "#140a1a"], fog: "#1a1022", light: "storm", sun: "#d8c0ff", sunK: 0.9, ground: "metal", floor: ["#2c2a30", "#3c3a42"], marks: "#141218", wall: "fence", wallCol: ["#4a4a54", "#ff3a3a"], edge: "none", accent: "#ff3a3a", crowd: ["#ff3a3a", "#f4f4f4", "#2a2a2a", "#ffd23a"], props: ["stands", "lights", "pipes"], weather: "sparks", hazards: ["fire", "ball", "crusher", "barrels"], shapes: ["octagon", "bowl", "ring"], music: { band: "metal", root: 39, mode: "hmin", bpm: 180 } },
];

/** how much grip each floor gives, how much it drags, and the dust it throws */
export const GRIP: Record<Ground, { grip: number; drag: number; dust: string }> = {
  dirt: { grip: 1, drag: 0, dust: "#b08a62" }, mud: { grip: 0.72, drag: 0.35, dust: "#4a3420" }, sand: { grip: 0.8, drag: 0.15, dust: "#e0c890" },
  snow: { grip: 0.62, drag: 0.1, dust: "#f4f8fc" }, ice: { grip: 0.36, drag: 0, dust: "#e8f4ff" }, asphalt: { grip: 1.15, drag: 0, dust: "#8a8a8a" },
  concrete: { grip: 1.1, drag: 0, dust: "#9a9a9a" }, metal: { grip: 0.95, drag: 0, dust: "#6a6a70" }, grass: { grip: 0.85, drag: 0.08, dust: "#7a6a3a" },
};

export const PER_WORLD = 50;
export const DESIGNED = WORLDS.length * PER_WORLD;
