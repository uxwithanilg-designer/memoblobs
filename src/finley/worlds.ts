// Finley's Reef Rescue — the twelve seas of the journey. Each is a whole art direction for the voxel world around the
// tanks: the colour of the water and the fog, the sunlight (or moonlight, lava glow, bioluminescence) and its god rays,
// the sea floor, the props that grow and lie around (corals, kelp towers, a sunken galleon, ice, lava vents, glowing
// plants, temple columns, palace towers, mangrove roots, docks, crystals, storm rocks), what drifts in the water, the
// three music styles of its band, its ambient sounds and the boss that waits at the end of every fifth stage.
export type Prop = "coral" | "fan" | "kelp" | "rock" | "shell" | "wreck" | "barrel" | "cannon" | "ice" | "vent" | "glowplant" | "column" | "statue" | "tower" | "root" | "lily" | "piling" | "crystal" | "anchor" | "chest" | "skull" | "sponge" | "seagrass";
export type Drift = "bubbles" | "plankton" | "snow" | "embers" | "sparkles" | "glow" | "leaves" | "rain";
export type BossId = "gnash" | "kraken" | "eelking" | "crabking" | "angler" | "orca";
export interface Sea {
  id: string; name: string; short: string;
  water: string; deep: string; fog: number; light: string; sun: number; rays: string; ambient: string;
  sand: string; sand2: string; rockC: string; props: Prop[]; colors: string[]; drift: Drift[];
  tank: string; tank2: string; boss: BossId;
  music: { styles: [string, string, string]; bpm: number; root: number; mood: string };
  amb: string[];
}

export const SEAS: Sea[] = [
  { id: "sunreef", name: "Sunlit Coral Reef", short: "Coral Reef", water: "#3ec8d8", deep: "#1a6a9a", fog: 0.026, light: "#fff4d0", sun: 1.25, rays: "#fff6c8", ambient: "#9ae8f0",
    sand: "#f2dca8", sand2: "#e0c088", rockC: "#7a8a9a", props: ["coral", "fan", "seagrass", "rock", "shell", "sponge"], colors: ["#ff6a8a", "#ffb04a", "#c86aff", "#5af0c8", "#ff8ad8"], drift: ["bubbles", "plankton"],
    tank: "#8a7a6a", tank2: "#d8c8a8", boss: "gnash", music: { styles: ["M01", "M16", "M15"], bpm: 104, root: 55, mood: "meadow" }, amb: ["bubbles", "whale", "reef"] },
  { id: "kelp", name: "Kelp Forest Cathedral", short: "Kelp Forest", water: "#4aa87a", deep: "#1a4a3a", fog: 0.032, light: "#e8ffc8", sun: 1.1, rays: "#e8ffb0", ambient: "#8ad8a0",
    sand: "#b8a878", sand2: "#988858", rockC: "#5a6a5a", props: ["kelp", "kelp", "rock", "seagrass", "shell", "anchor"], colors: ["#8ac84a", "#c8a83a", "#5a9a3a"], drift: ["leaves", "bubbles"],
    tank: "#6a5a4a", tank2: "#a8987a", boss: "eelking", music: { styles: ["M08", "M03", "M16"], bpm: 96, root: 52, mood: "meadow" }, amb: ["bubbles", "creak", "reef"] },
  { id: "wreck", name: "Sunken Galleon", short: "Galleon", water: "#2a5a8a", deep: "#0e1e3a", fog: 0.04, light: "#c8d8ff", sun: 0.85, rays: "#a8c8ff", ambient: "#6a8ab8",
    sand: "#a89a7a", sand2: "#887a5a", rockC: "#4a4a5a", props: ["wreck", "barrel", "cannon", "chest", "anchor", "skull"], colors: ["#8a5a34", "#c8a040", "#5a3a24"], drift: ["bubbles", "plankton"],
    tank: "#5a4030", tank2: "#9a7a4a", boss: "gnash", music: { styles: ["M13", "M04", "M14"], bpm: 112, root: 47, mood: "kranky" }, amb: ["creak", "bubbles", "bell"] },
  { id: "ice", name: "Glacier Grotto", short: "Glacier", water: "#7ac8f0", deep: "#2a5a9a", fog: 0.03, light: "#e8f4ff", sun: 1.15, rays: "#e0f0ff", ambient: "#b8e0ff",
    sand: "#e8f0f8", sand2: "#c8d8e8", rockC: "#8aa8c8", props: ["ice", "ice", "rock", "crystal", "shell"], colors: ["#bfe8ff", "#e8f8ff", "#8ac8f0"], drift: ["snow", "bubbles"],
    tank: "#7a9ab8", tank2: "#d8ecff", boss: "orca", music: { styles: ["M18", "M10", "M03"], bpm: 98, root: 50, mood: "night" }, amb: ["ice", "whale", "bubbles"] },
  { id: "volcano", name: "Fire Vents Trench", short: "Fire Vents", water: "#7a3a4a", deep: "#2a0e18", fog: 0.045, light: "#ffb08a", sun: 0.9, rays: "#ff9a6a", ambient: "#c87a7a",
    sand: "#3a2a2e", sand2: "#2a1e22", rockC: "#2e2228", props: ["vent", "vent", "rock", "skull", "crystal"], colors: ["#ff6a2a", "#ffb03a", "#c83a2a"], drift: ["embers", "bubbles"],
    tank: "#3a2a2a", tank2: "#6a4a3a", boss: "crabking", music: { styles: ["M04", "M13", "M12"], bpm: 124, root: 45, mood: "kranky" }, amb: ["rumble", "bubbles", "hiss"] },
  { id: "abyss", name: "Glowing Abyss", short: "Abyss", water: "#14204a", deep: "#04060e", fog: 0.05, light: "#8ab8ff", sun: 0.55, rays: "#5a8aff", ambient: "#4a5a9a",
    sand: "#2a2a4a", sand2: "#1a1a32", rockC: "#22223a", props: ["glowplant", "glowplant", "rock", "crystal", "skull"], colors: ["#5af0ff", "#c84aff", "#7cff8a", "#ff5ad8"], drift: ["glow", "plankton"],
    tank: "#2a2a44", tank2: "#4a4a6a", boss: "angler", music: { styles: ["M10", "M18", "M11"], bpm: 100, root: 46, mood: "night" }, amb: ["whale", "deep", "bubbles"] },
  { id: "temple", name: "Drowned Temple", short: "Temple", water: "#3a8a7a", deep: "#123a32", fog: 0.036, light: "#f0ffd8", sun: 1.0, rays: "#e8ffc8", ambient: "#8ac8a8",
    sand: "#c8b888", sand2: "#a89868", rockC: "#8a8a7a", props: ["column", "statue", "seagrass", "rock", "chest"], colors: ["#d8c88a", "#8ac86a", "#e8b84a"], drift: ["plankton", "bubbles"],
    tank: "#8a8a6a", tank2: "#c8c098", boss: "eelking", music: { styles: ["M08", "M13", "M07"], bpm: 104, root: 49, mood: "meadow" }, amb: ["chime", "bubbles", "reef"] },
  { id: "palace", name: "Mermaid Palace", short: "Palace", water: "#6ab8e0", deep: "#2a5a9a", fog: 0.028, light: "#fff0f8", sun: 1.2, rays: "#ffe8f8", ambient: "#d8c8f0",
    sand: "#f8e8f0", sand2: "#e0c8d8", rockC: "#c8b8d0", props: ["tower", "shell", "coral", "fan", "crystal"], colors: ["#ffb8d8", "#c8a8ff", "#ffe8a8", "#a8e8ff"], drift: ["sparkles", "bubbles"],
    tank: "#c8a8c8", tank2: "#fff0f8", boss: "kraken", music: { styles: ["M18", "M01", "M17"], bpm: 100, root: 57, mood: "sunset" }, amb: ["chime", "bubbles", "whale"] },
  { id: "lagoon", name: "Sunset Mangrove Lagoon", short: "Lagoon", water: "#c88a6a", deep: "#5a3a4a", fog: 0.034, light: "#ffd0a0", sun: 1.1, rays: "#ffc890", ambient: "#e8a88a",
    sand: "#a88a5a", sand2: "#886a3a", rockC: "#6a5a4a", props: ["root", "root", "lily", "seagrass", "rock"], colors: ["#e86a3a", "#8ab83a", "#ffd04a"], drift: ["leaves", "plankton"],
    tank: "#6a4a30", tank2: "#b8885a", boss: "crabking", music: { styles: ["M03", "M16", "M15"], bpm: 96, root: 53, mood: "sunset" }, amb: ["frogs", "bubbles", "reef"] },
  { id: "docks", name: "Pirate Cove Docks", short: "Pirate Cove", water: "#2a4a5a", deep: "#0a1a22", fog: 0.042, light: "#ffd890", sun: 0.8, rays: "#ffd890", ambient: "#7a9aa8",
    sand: "#7a6a5a", sand2: "#5a4a3a", rockC: "#3a3a42", props: ["piling", "barrel", "anchor", "cannon", "chest", "wreck"], colors: ["#6a4428", "#c8a040", "#8a2a22"], drift: ["bubbles", "plankton"],
    tank: "#4a3424", tank2: "#8a6a44", boss: "gnash", music: { styles: ["M14", "M04", "M13"], bpm: 116, root: 48, mood: "kranky" }, amb: ["creak", "bell", "bubbles"] },
  { id: "crystal", name: "Crystal Caverns", short: "Crystal Caves", water: "#4a3a8a", deep: "#140e30", fog: 0.04, light: "#e0c8ff", sun: 0.85, rays: "#c8a8ff", ambient: "#9a8ad8",
    sand: "#4a3a6a", sand2: "#32264a", rockC: "#2e2448", props: ["crystal", "crystal", "rock", "glowplant", "skull"], colors: ["#5af0e0", "#c84aff", "#ff8ae8", "#8ab8ff"], drift: ["sparkles", "glow"],
    tank: "#3a2e5a", tank2: "#7a6aa8", boss: "angler", music: { styles: ["M10", "M18", "M09"], bpm: 108, root: 51, mood: "night" }, amb: ["chime", "deep", "bubbles"] },
  { id: "storm", name: "Stormy Open Sea", short: "Open Sea", water: "#3a5a5a", deep: "#0e1a1e", fog: 0.04, light: "#d8e8e8", sun: 0.75, rays: "#c8e0e0", ambient: "#8aa8a8",
    sand: "#6a6a62", sand2: "#4a4a44", rockC: "#3a4044", props: ["rock", "rock", "anchor", "wreck", "seagrass", "skull"], colors: ["#8a9a9a", "#5a6a6a", "#c8d0d0"], drift: ["rain", "bubbles"],
    tank: "#4a5050", tank2: "#8a9494", boss: "kraken", music: { styles: ["M11", "M13", "M04"], bpm: 122, root: 46, mood: "kranky" }, amb: ["storm", "whale", "bubbles"] },
];
export const seaOf = (id: string) => SEAS.find((s) => s.id === id) ?? SEAS[0];
export const BOSS_NAME: Record<BossId, [string, string]> = {
  gnash: ["Captain Gnash", "the Pirate Shark"], kraken: ["Old Krakenna", "Queen of the Deep"], eelking: ["Voltorrent", "the Eel King"],
  crabking: ["King Clawdius", "the Crab Tyrant"], angler: ["Lumina", "the Ghost Angler"], orca: ["Frostjaw", "the Glacier Orca"],
};
