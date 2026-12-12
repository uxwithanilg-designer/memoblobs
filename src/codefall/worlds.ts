// Codefall Racer — the 20 worlds of the data highway. Each has its own colours (sky, road, the neon of its rails and
// lane lines), its own kind of code (the glyphs that rain down and cover the towers), its own skyline and landmark,
// its weather and its band. Stages 1–1000 go through them 50 at a time; after that the remix worlds mix two of them
// (one's sky and towers with another's road and code) so the endless stages keep looking new.

/** the kind of glyphs a world's code is written in (drawn procedurally, so they show on every phone) */
export type GlyphStyle = "rain" | "hex" | "shapes" | "ascii" | "binary" | "error" | "math" | "circuit" | "wave" | "leaf" | "glyph" | "pixel" | "void" | "prism" | "bolt" | "petal" | "hazard" | "mirror" | "solar" | "root";
export type Skyline = "slabs" | "grid" | "sunset" | "terminal" | "glacier" | "fire" | "quantum" | "circuit" | "ocean" | "jungle" | "desert" | "arcade" | "void" | "prism" | "storm" | "sakura" | "toxic" | "mirror" | "solar" | "root";
export type Weather = "glyphs" | "sparks" | "snow" | "embers" | "motes" | "bubbles" | "fireflies" | "dust" | "pixels" | "none" | "bolts" | "petals" | "drips";
export type Band = "darksynth" | "outrun" | "trance" | "dnb" | "glitch" | "chip" | "industrial" | "techno" | "synthpop" | "cyberfunk" | "ambient" | "boss";
export type Mode = "min" | "dor" | "phr" | "hmin" | "maj" | "mix" | "lyd";

export interface World {
  name: string;
  /** the code the towers and the rain are written in */
  glyph: GlyphStyle;
  sky: [string, string, string];
  fog: string;
  /** the road top, its grid lines, the body under it */
  road: string; grid: string; body: string;
  /** the rails (the big neon edges), the lane dashes, an accent for gates and pads */
  edge: string; lane: string; accent: string;
  /** the colour of the code (towers, rain) and a second colour for some columns */
  code: string; code2: string;
  skyline: Skyline; weather: Weather;
  landmark: "core" | "sun" | "moon" | "spire" | "pyramid" | "ring" | "hole" | "prism" | "tree" | "tower" | "eye";
  music: { band: Band; root: number; mode: Mode; bpm: number };
}

export const WORLDS: World[] = [
  { name: "Codefall Rain", glyph: "rain", sky: ["#000502", "#02160a", "#063a1a"], fog: "#021a0c", road: "#050b08", grid: "#1c7a3e", body: "#020604", edge: "#3dff7a", lane: "#9dffb8", accent: "#3dff7a", code: "#3dff7a", code2: "#c8ffd8", skyline: "slabs", weather: "glyphs", landmark: "core", music: { band: "darksynth", root: 45, mode: "min", bpm: 118 } },
  { name: "Cyan Grid City", glyph: "hex", sky: ["#000308", "#021428", "#06325a"], fog: "#03142a", road: "#04080f", grid: "#1a5c8a", body: "#02050a", edge: "#2ee6ff", lane: "#b8f6ff", accent: "#2ee6ff", code: "#38d8ff", code2: "#7a8aff", skyline: "grid", weather: "motes", landmark: "spire", music: { band: "synthpop", root: 50, mode: "dor", bpm: 112 } },
  { name: "Synthwave Sunset", glyph: "shapes", sky: ["#0a0218", "#3a0a4a", "#ff5a7a"], fog: "#2a0838", road: "#0c0414", grid: "#ff3aa8", body: "#060208", edge: "#ff4ad0", lane: "#ffd0f0", accent: "#ffb03a", code: "#ff6ad8", code2: "#ffb03a", skyline: "sunset", weather: "none", landmark: "sun", music: { band: "outrun", root: 47, mode: "min", bpm: 104 } },
  { name: "Amber Terminal", glyph: "ascii", sky: ["#060300", "#1c0e02", "#3a1e04"], fog: "#1a0c02", road: "#0a0602", grid: "#8a5a10", body: "#050300", edge: "#ffb02e", lane: "#ffe0a0", accent: "#ffb02e", code: "#ffb02e", code2: "#ffe6b0", skyline: "terminal", weather: "dust", landmark: "tower", music: { band: "techno", root: 43, mode: "phr", bpm: 126 } },
  { name: "Data Glacier", glyph: "binary", sky: ["#01040a", "#0a2238", "#4a8ab0"], fog: "#0c2234", road: "#060c12", grid: "#5ab0d8", body: "#03070b", edge: "#bff4ff", lane: "#ffffff", accent: "#7ad8ff", code: "#bff0ff", code2: "#6ab8ff", skyline: "glacier", weather: "snow", landmark: "moon", music: { band: "trance", root: 49, mode: "min", bpm: 132 } },
  { name: "Crimson Firewall", glyph: "error", sky: ["#080000", "#2a0204", "#6a0a0a"], fog: "#260204", road: "#0c0304", grid: "#a01a24", body: "#060102", edge: "#ff3a3a", lane: "#ffb0a0", accent: "#ff8a2a", code: "#ff3a4a", code2: "#ffa040", skyline: "fire", weather: "embers", landmark: "eye", music: { band: "industrial", root: 40, mode: "phr", bpm: 128 } },
  { name: "Violet Quantum", glyph: "math", sky: ["#04010a", "#180838", "#4a1a8a"], fog: "#160830", road: "#08040f", grid: "#7a3adf", body: "#040208", edge: "#b45aff", lane: "#e6c8ff", accent: "#ff7af0", code: "#b880ff", code2: "#ff8af0", skyline: "quantum", weather: "motes", landmark: "ring", music: { band: "trance", root: 46, mode: "dor", bpm: 136 } },
  { name: "Gold Circuit", glyph: "circuit", sky: ["#050300", "#1c1404", "#4a3408"], fog: "#1a1204", road: "#0a0804", grid: "#a08020", body: "#050402", edge: "#ffd23a", lane: "#fff0b0", accent: "#ffd23a", code: "#ffd84a", code2: "#5affc8", skyline: "circuit", weather: "sparks", landmark: "core", music: { band: "cyberfunk", root: 48, mode: "mix", bpm: 110 } },
  { name: "Packet Ocean", glyph: "wave", sky: ["#000608", "#02222a", "#065a6a"], fog: "#02202a", road: "#030b0d", grid: "#1a8a8a", body: "#020607", edge: "#2affd8", lane: "#c0fff4", accent: "#3ab0ff", code: "#3affe0", code2: "#3a9aff", skyline: "ocean", weather: "bubbles", landmark: "moon", music: { band: "dnb", root: 44, mode: "dor", bpm: 172 } },
  { name: "Neon Jungle", glyph: "leaf", sky: ["#020600", "#0a2004", "#245010"], fog: "#0a1e04", road: "#060a03", grid: "#6ab020", body: "#030502", edge: "#b8ff2e", lane: "#eaffb0", accent: "#ff5ab8", code: "#b4ff3a", code2: "#3affa0", skyline: "jungle", weather: "fireflies", landmark: "tree", music: { band: "cyberfunk", root: 45, mode: "dor", bpm: 116 } },
  { name: "Hex Desert", glyph: "glyph", sky: ["#080402", "#2a1406", "#a0501a"], fog: "#2a1408", road: "#0c0805", grid: "#c07a2a", body: "#060403", edge: "#ff9a3a", lane: "#ffe0b0", accent: "#3ad8ff", code: "#ffaa4a", code2: "#ffe08a", skyline: "desert", weather: "dust", landmark: "pyramid", music: { band: "darksynth", root: 42, mode: "hmin", bpm: 108 } },
  { name: "Holo Arcade", glyph: "pixel", sky: ["#04020a", "#14083a", "#3a1a6a"], fog: "#12082e", road: "#07040e", grid: "#5a4aff", body: "#030208", edge: "#ff5af0", lane: "#ffffff", accent: "#3affd0", code: "#ff7af0", code2: "#5affd8", skyline: "arcade", weather: "pixels", landmark: "tower", music: { band: "chip", root: 52, mode: "maj", bpm: 140 } },
  { name: "Void Kernel", glyph: "void", sky: ["#000000", "#050508", "#14141c"], fog: "#05050a", road: "#030304", grid: "#5a5a6a", body: "#010101", edge: "#f4f4ff", lane: "#ffffff", accent: "#ff3a6a", code: "#e8e8ff", code2: "#8a8aa0", skyline: "void", weather: "none", landmark: "hole", music: { band: "glitch", root: 41, mode: "phr", bpm: 124 } },
  { name: "Spectrum Rainbow", glyph: "prism", sky: ["#020208", "#0e0a2a", "#2a1a4a"], fog: "#0e0a26", road: "#06050c", grid: "#7a5aff", body: "#030206", edge: "#ffffff", lane: "#ffe6ff", accent: "#ffd23a", code: "#ff5a8a", code2: "#5affd0", skyline: "prism", weather: "motes", landmark: "prism", music: { band: "synthpop", root: 51, mode: "lyd", bpm: 118 } },
  { name: "Storm Server", glyph: "bolt", sky: ["#010208", "#0a1028", "#1a2a5a"], fog: "#0a1028", road: "#05060d", grid: "#3a5adf", body: "#020308", edge: "#6ab0ff", lane: "#e0ecff", accent: "#ffffff", code: "#7ab8ff", code2: "#ffffff", skyline: "storm", weather: "bolts", landmark: "spire", music: { band: "dnb", root: 47, mode: "min", bpm: 174 } },
  { name: "Sakura Cache", glyph: "petal", sky: ["#08020a", "#2a0a28", "#7a2a5a"], fog: "#2a0a26", road: "#0c050c", grid: "#d05aa0", body: "#060206", edge: "#ff8ad0", lane: "#ffe6f4", accent: "#ffffff", code: "#ffa0d8", code2: "#ffe0f0", skyline: "sakura", weather: "petals", landmark: "moon", music: { band: "synthpop", root: 49, mode: "maj", bpm: 106 } },
  { name: "Toxic Overflow", glyph: "hazard", sky: ["#040600", "#141e02", "#3a5004"], fog: "#121c02", road: "#080a03", grid: "#9ab010", body: "#040502", edge: "#e6ff2e", lane: "#f8ffb0", accent: "#b45aff", code: "#d8ff3a", code2: "#7aff3a", skyline: "toxic", weather: "drips", landmark: "core", music: { band: "industrial", root: 43, mode: "min", bpm: 132 } },
  { name: "Mirror Mainframe", glyph: "mirror", sky: ["#030406", "#141a22", "#3a4656"], fog: "#141a22", road: "#07090c", grid: "#8aa0b8", body: "#030405", edge: "#d8f0ff", lane: "#ffffff", accent: "#5affe6", code: "#cfe6ff", code2: "#7aa0c8", skyline: "mirror", weather: "motes", landmark: "ring", music: { band: "techno", root: 46, mode: "dor", bpm: 130 } },
  { name: "Solar Core", glyph: "solar", sky: ["#080200", "#3a1002", "#c0500a"], fog: "#361002", road: "#0e0603", grid: "#ff7a1a", body: "#070302", edge: "#ffd04a", lane: "#fff4c0", accent: "#ff4a2a", code: "#ffb83a", code2: "#ff5a2a", skyline: "solar", weather: "embers", landmark: "sun", music: { band: "outrun", root: 44, mode: "mix", bpm: 120 } },
  { name: "Root Access", glyph: "root", sky: ["#020000", "#140206", "#2a0a14"], fog: "#120206", road: "#070304", grid: "#a01a3a", body: "#030102", edge: "#ff2e5a", lane: "#ffd0dc", accent: "#3dff7a", code: "#ff3a6a", code2: "#3dff7a", skyline: "root", weather: "glyphs", landmark: "eye", music: { band: "darksynth", root: 40, mode: "hmin", bpm: 126 } },
];

export const PER_WORLD = 50;
export const DESIGNED = WORLDS.length * PER_WORLD;
