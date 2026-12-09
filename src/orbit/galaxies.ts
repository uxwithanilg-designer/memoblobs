// Orbit Up — the 20 galaxies. Each has its own sky (a gradient, nebula clouds, stars), its own road paint, its own
// floating scenery around the track, its own planet palette for the rivals, its own band for the music and two named
// guardians. After the 1000 designed stages, remix stages mix two galaxies (one gives the sky, the other the road).
export type Band = "citypop" | "lofi" | "funk" | "surf" | "jazz" | "bossa" | "synthwave" | "country" | "folk" | "spooky" | "bubble" | "baroque" | "space" | "latin" | "jingle" | "tribal" | "electro" | "swing" | "epic";
export type Mode = "maj" | "min" | "dor" | "mix" | "lyd" | "phr" | "hmin" | "pent";
/** what floats around the track */
export type Deco = "clouds" | "rings" | "sun" | "aurora" | "ice" | "lava" | "crystal" | "jelly" | "coral" | "storm" | "grid" | "bubble" | "gold" | "desert" | "frost" | "garden" | "gears" | "void" | "rainbow" | "core";

export interface Galaxy {
  id: string; name: string;
  /** sky: top, horizon, below */
  sky: [string, string, string];
  /** nebula cloud colours */
  neb: [string, string];
  /** road top, chevrons, edge lip, underside */
  road: [string, string, string, string];
  /** stardust colour */
  dust: string;
  /** island top, island rock, accent */
  land: [string, string, string];
  deco: Deco;
  /** rival planet palette */
  planets: string[];
  /** big planets on the horizon */
  far: string[];
  night: number;
  music: { band: Band; root: number; mode: Mode; bpm: number };
  guardians: [string, string];
}

export const GALAXIES: Galaxy[] = [
  { id: "candy", name: "Candy Nebula", sky: ["#f7a8e8", "#ffd6f2", "#ffe9f7"], neb: ["#ff9ad8", "#c8a8ff"], road: ["#ffffff", "#ece6f4", "#ffffff", "#d9c8ef"], dust: "#3a8dff", land: ["#ffd1ec", "#f5a3cf", "#ffffff"], deco: "clouds", planets: ["#ff5a8a", "#ffb03a", "#7ad0ff", "#b57aff", "#5ad08a", "#ff7ad8"], far: ["#ff9ad8", "#a8c8ff"], night: 0, music: { band: "bubble", root: 60, mode: "maj", bpm: 118 }, guardians: ["Bonbon the Big", "Queen Gumdrop"] },
  { id: "moonlit", name: "Moonlit Rings", sky: ["#1e2350", "#4a4f9a", "#8a8fd8"], neb: ["#6a6aff", "#c08aff"], road: ["#eef0ff", "#d4d8f4", "#b8c0ff", "#5a5f9a"], dust: "#7affe8", land: ["#c8ccf0", "#6a70a8", "#ffffff"], deco: "rings", planets: ["#c8ccf0", "#8a8fd8", "#ffd27a", "#7ad0ff", "#ff8ab0", "#b8f0d0"], far: ["#e8eaff", "#9a9fe0"], night: 0.6, music: { band: "lofi", root: 57, mode: "dor", bpm: 86 }, guardians: ["Old Selene", "The Ring Warden"] },
  { id: "solar", name: "Solar Bloom", sky: ["#ff9a3a", "#ffd27a", "#fff0c8"], neb: ["#ffb03a", "#ff6a5a"], road: ["#fffaf0", "#f4e4c4", "#ffc83a", "#d89a4a"], dust: "#2a7aff", land: ["#ffe08a", "#e0904a", "#ff6a3a"], deco: "sun", planets: ["#ff6a3a", "#ffd23f", "#3ad0ff", "#ff3a6a", "#8aff6a", "#ffffff"], far: ["#ffd23f", "#ff8a3a"], night: 0, music: { band: "funk", root: 62, mode: "mix", bpm: 104 }, guardians: ["Flare King", "Helia Sunburst"] },
  { id: "aurora", name: "Aurora Drift", sky: ["#0a2a3a", "#1a6a6a", "#5ad0a8"], neb: ["#3affb0", "#7a8aff"], road: ["#f0fffa", "#cfeee4", "#7affd0", "#2a6a6a"], dust: "#ff7ad8", land: ["#bff0e0", "#3a8a7a", "#7affd0"], deco: "aurora", planets: ["#3affb0", "#7a8aff", "#ffd27a", "#ff7ad8", "#d0fff0", "#3ad0ff"], far: ["#5affc8", "#8a9aff"], night: 0.55, music: { band: "space", root: 59, mode: "lyd", bpm: 92 }, guardians: ["Borealis", "The Green Veil"] },
  { id: "glacier", name: "Comet Glacier", sky: ["#5ab0ff", "#bfe6ff", "#f0faff"], neb: ["#a8e0ff", "#ffffff"], road: ["#ffffff", "#dff0ff", "#9ad8ff", "#6aa8d8"], dust: "#ff5a8a", land: ["#ffffff", "#a8d0f0", "#7ad0ff"], deco: "ice", planets: ["#bfe6ff", "#5ab0ff", "#ffffff", "#7a8aff", "#ff8ab0", "#3affd0"], far: ["#e0f4ff", "#8ac8ff"], night: 0, music: { band: "baroque", root: 64, mode: "min", bpm: 112 }, guardians: ["Frostbite Comet", "Glacius Prime"] },
  { id: "lava", name: "Lava Belt", sky: ["#2a0a0a", "#7a1a0a", "#ff6a1a"], neb: ["#ff4a1a", "#ffb03a"], road: ["#fff4ec", "#f0d8c8", "#ff8a3a", "#5a2a1a"], dust: "#3affe8", land: ["#3a2a2a", "#1a1010", "#ff5a1a"], deco: "lava", planets: ["#ff4a1a", "#ffb03a", "#5a3a3a", "#ffd23f", "#ff3a6a", "#8a5a4a"], far: ["#ff5a1a", "#8a2a1a"], night: 0.5, music: { band: "epic", root: 55, mode: "hmin", bpm: 120 }, guardians: ["Magmor", "Cinderheart"] },
  { id: "crystal", name: "Crystal Cluster", sky: ["#2a1a5a", "#6a3aa8", "#c08aff"], neb: ["#c05aff", "#5ad0ff"], road: ["#fbf6ff", "#e4d8f8", "#d08aff", "#4a2a7a"], dust: "#ffd23f", land: ["#d8c8ff", "#5a3a9a", "#ff8aff"], deco: "crystal", planets: ["#c05aff", "#5ad0ff", "#ff8aff", "#ffffff", "#7affd0", "#ffd23f"], far: ["#d08aff", "#5ad0ff"], night: 0.45, music: { band: "electro", root: 61, mode: "min", bpm: 124 }, guardians: ["Prism", "Amethyst Titan"] },
  { id: "jelly", name: "Jelly Galaxy", sky: ["#5ad0a8", "#bff0c8", "#f0fff0"], neb: ["#ff9ad8", "#ffe07a"], road: ["#ffffff", "#e8f4e8", "#7ae0a0", "#8ab89a"], dust: "#ff4a8a", land: ["#9af0b0", "#4ab07a", "#ff9ad8"], deco: "jelly", planets: ["#7ae0a0", "#ff9ad8", "#ffe07a", "#7ab0ff", "#ff7a5a", "#c89aff"], far: ["#ff9ad8", "#7ae0a0"], night: 0, music: { band: "bossa", root: 65, mode: "maj", bpm: 100 }, guardians: ["Wobblor", "Lady Jellyfish"] },
  { id: "coral", name: "Coral Nebula", sky: ["#1a5a8a", "#3ab0c8", "#a8f0e8"], neb: ["#ff8a7a", "#3affe0"], road: ["#fffaf6", "#f4e4dc", "#ff8a7a", "#3a7a8a"], dust: "#ffd23f", land: ["#ff9a8a", "#3a8a9a", "#ffe07a"], deco: "coral", planets: ["#ff8a7a", "#3affe0", "#ffe07a", "#ff5a9a", "#5a9aff", "#ffffff"], far: ["#ff8a7a", "#3ab0c8"], night: 0.15, music: { band: "latin", root: 62, mode: "dor", bpm: 108 }, guardians: ["Reefling Rex", "Mother Coral"] },
  { id: "storm", name: "Storm Giant", sky: ["#2a3040", "#5a6478", "#a8b0c0"], neb: ["#ffe05a", "#8a9ab0"], road: ["#f6f8fa", "#dce2ea", "#ffe05a", "#3a4050"], dust: "#3affff", land: ["#8a94a8", "#3a4050", "#ffe05a"], deco: "storm", planets: ["#a8b0c0", "#ffe05a", "#5a6478", "#3affff", "#ff6a5a", "#ffffff"], far: ["#c8b08a", "#6a7488"], night: 0.4, music: { band: "surf", root: 57, mode: "min", bpm: 132 }, guardians: ["Thunderhead", "Jove the Storm"] },
  { id: "neon", name: "Neon Grid", sky: ["#0a0420", "#2a0a5a", "#ff3ad8"], neb: ["#ff3ad8", "#3ad8ff"], road: ["#f8f4ff", "#e0d4ff", "#ff3ad8", "#1a0a3a"], dust: "#3affd8", land: ["#2a0a5a", "#0a0420", "#3ad8ff"], deco: "grid", planets: ["#ff3ad8", "#3ad8ff", "#ffe03a", "#8a3aff", "#3aff8a", "#ffffff"], far: ["#ff3ad8", "#ff8a3a"], night: 0.8, music: { band: "synthwave", root: 57, mode: "min", bpm: 110 }, guardians: ["Vector", "Synthia"] },
  { id: "bubble", name: "Bubble Cosmos", sky: ["#6ab0ff", "#c8e4ff", "#ffffff"], neb: ["#ffb0f0", "#b0fff0"], road: ["#ffffff", "#e8f0fa", "#8ac8ff", "#9ab0d0"], dust: "#ff7a3a", land: ["#e0f0ff", "#9ab8e0", "#ffb0f0"], deco: "bubble", planets: ["#8ac8ff", "#ffb0f0", "#b0fff0", "#ffe08a", "#c8a8ff", "#ff8a8a"], far: ["#c8e4ff", "#ffb0f0"], night: 0, music: { band: "citypop", root: 64, mode: "maj", bpm: 106 }, guardians: ["Bloop", "The Foam Lord"] },
  { id: "gold", name: "Golden Orbit", sky: ["#5a3a0a", "#c8902a", "#ffe8a8"], neb: ["#ffd23f", "#ff9a5a"], road: ["#fffcf2", "#f4ead0", "#ffd23f", "#8a6a2a"], dust: "#3a7aff", land: ["#ffe08a", "#a87a2a", "#ffffff"], deco: "gold", planets: ["#ffd23f", "#ffb03a", "#ffffff", "#c8902a", "#3a9aff", "#ff6a5a"], far: ["#ffd23f", "#c8902a"], night: 0.2, music: { band: "swing", root: 60, mode: "maj", bpm: 128 }, guardians: ["Midas Major", "Goldspin"] },
  { id: "desert", name: "Twin Suns", sky: ["#ff8a5a", "#ffc89a", "#ffe8c8"], neb: ["#ffb07a", "#ff7a9a"], road: ["#fffaf2", "#f4e0c4", "#e0904a", "#b07a4a"], dust: "#3a5aff", land: ["#f4c88a", "#c0804a", "#ff7a5a"], deco: "desert", planets: ["#e0904a", "#f4c88a", "#ff7a5a", "#5ab0c8", "#ffe07a", "#9a5a3a"], far: ["#ffe07a", "#ff8a5a"], night: 0, music: { band: "tribal", root: 62, mode: "phr", bpm: 112 }, guardians: ["Dune Duke", "Twin Sol"] },
  { id: "frost", name: "Frost Moon", sky: ["#3a4a7a", "#8aa0d0", "#e0e8ff"], neb: ["#c0d0ff", "#ffffff"], road: ["#ffffff", "#e4eaf8", "#c0d0ff", "#7a8ab8"], dust: "#ff3a6a", land: ["#ffffff", "#9aaad8", "#c0d0ff"], deco: "frost", planets: ["#e0e8ff", "#8aa0d0", "#ffffff", "#ff8ab0", "#7affd0", "#c0a8ff"], far: ["#ffffff", "#a8b8e8"], night: 0.3, music: { band: "folk", root: 62, mode: "dor", bpm: 96 }, guardians: ["Old Rime", "The Snow Moon"] },
  { id: "garden", name: "Starfruit Garden", sky: ["#3a8a5a", "#9ae0a8", "#f0ffe8"], neb: ["#ffe07a", "#ff9ad8"], road: ["#fffff6", "#ecf4dc", "#ffd23f", "#6a9a5a"], dust: "#c03aff", land: ["#8ad07a", "#7a5a3a", "#ffd23f"], deco: "garden", planets: ["#8ad07a", "#ffd23f", "#ff9ad8", "#ff7a3a", "#7ad0ff", "#ffffff"], far: ["#ffe07a", "#8ad07a"], night: 0, music: { band: "country", root: 67, mode: "pent", bpm: 100 }, guardians: ["Bramble Moon", "Queen Starfruit"] },
  { id: "clock", name: "Clockwork Orbit", sky: ["#3a2a1a", "#8a6a4a", "#e0c8a0"], neb: ["#ffb03a", "#c08a5a"], road: ["#fffaf0", "#eee2cc", "#c8a03a", "#5a4a3a"], dust: "#3ad0ff", land: ["#c8a87a", "#5a4a3a", "#ffd23f"], deco: "gears", planets: ["#c8a03a", "#a87a4a", "#e0e0e0", "#3ad0ff", "#ff6a3a", "#8a6a4a"], far: ["#e0c8a0", "#a87a4a"], night: 0.25, music: { band: "jazz", root: 58, mode: "dor", bpm: 118 }, guardians: ["Tick-Tock Titan", "Gearheart"] },
  { id: "void", name: "Eclipse Void", sky: ["#05030a", "#1a0a2a", "#4a1a5a"], neb: ["#7a2aff", "#ff2a7a"], road: ["#f4f0fa", "#d8d0e8", "#a03aff", "#1a1020"], dust: "#ffe03a", land: ["#2a1a3a", "#0a0510", "#a03aff"], deco: "void", planets: ["#7a2aff", "#ff2a7a", "#3a2a4a", "#ffe03a", "#3affd8", "#ffffff"], far: ["#ff2a7a", "#2a1a3a"], night: 0.9, music: { band: "spooky", root: 56, mode: "phr", bpm: 96 }, guardians: ["Umbra", "The Eclipse"] },
  { id: "rainbow", name: "Rainbow Quasar", sky: ["#7a5aff", "#ff9ad8", "#ffe8a8"], neb: ["#ff5a5a", "#5affd8"], road: ["#ffffff", "#f0ecf8", "#ff9a3a", "#9a8ad8"], dust: "#2a6aff", land: ["#ffd0f0", "#9a7ad8", "#ffe03a"], deco: "rainbow", planets: ["#ff5a5a", "#ffb03a", "#ffe03a", "#5aff8a", "#5ab0ff", "#c05aff"], far: ["#ff9ad8", "#7a5aff"], night: 0.1, music: { band: "electro", root: 63, mode: "lyd", bpm: 128 }, guardians: ["Spectra", "The Quasar"] },
  { id: "core", name: "The Core", sky: ["#4a0a2a", "#ff5a3a", "#fff0c8"], neb: ["#ffffff", "#ffb03a"], road: ["#ffffff", "#ffeedd", "#ffffff", "#c84a3a"], dust: "#3a3aff", land: ["#ffd0a0", "#c84a3a", "#ffffff"], deco: "core", planets: ["#ffffff", "#ffd23f", "#ff5a3a", "#ff3a8a", "#3ad8ff", "#ffb03a"], far: ["#ffffff", "#ff8a3a"], night: 0.2, music: { band: "epic", root: 60, mode: "min", bpm: 128 }, guardians: ["Nova Rex", "The Heart of Stars"] },
];

/** stages per galaxy, and the designed stages (then the endless remix) */
export const PER = 50;
export const DESIGNED = GALAXIES.length * PER;
