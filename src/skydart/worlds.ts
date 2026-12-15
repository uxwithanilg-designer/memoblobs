// Skydart — the 20 worlds a paper plane glides through. Each has its own sky and light (bright noon, golden sunset,
// dawn mist, a starry or aurora night, a thunderstorm), its own land (an open valley of hills, a deep canyon, an ice or
// crystal cave with a ceiling, a sea with sea stacks, a city of rooftops), the colours of its rock, ground and water,
// the props on its rims, how its obstacles look (rock pillars, trees, crystals, icicles, palms, mushrooms, towers),
// the hazards that belong there (falling rocks, geysers, lava jets, lightning, birds, balloons), its weather and its
// own music. Stages 1–1000 fly through them 50 at a time; after that the remix stages mix two (one's sky and music with
// another's land and obstacles) with new seeds.

export type Terrain = "valley" | "canyon" | "cave" | "sea" | "city";
export type Light = "day" | "sunset" | "dawn" | "night" | "storm";
export type Weather = "leaves" | "sand" | "spray" | "petals" | "snow" | "embers" | "fireflies" | "sparkle" | "rain" | "confetti" | "none";
/** decoration on the rims and beyond */
export type Prop = "trees" | "pines" | "palms" | "cacti" | "bamboo" | "mesas" | "windmills" | "houses" | "lanterns" | "crystals" | "mushrooms" | "towers" | "icespikes" | "sakura" | "spires" | "craters" | "paperhouses" | "islands" | "rocks" | "kites";
/** how the obstacles of the world look */
export type ColSkin = "tree" | "rock" | "palm" | "bamboo" | "icicle" | "crystal" | "spire" | "mushroom" | "tower" | "lantern" | "coral" | "sakura" | "paper" | "island";
export type BarSkin = "log" | "bridge" | "vine" | "beam" | "cable" | "torii";
export type SpinSkin = "windmill" | "wheel" | "fan" | "pinwheel";
export type HazKind = "rocks" | "geyser" | "lava" | "lightning" | "birds" | "balloons" | "drones" | "spores";
export type Band = "chill" | "desert" | "tropical" | "koto" | "crystal" | "lofi" | "dream" | "drumstep" | "euphoric" | "synthwave" | "folk" | "chiptune" | "space" | "epic" | "boss";
export type Mode = "maj" | "min" | "dor" | "lyd" | "mix" | "phr" | "pent";

export interface World {
  name: string;
  /** sky top, horizon, below the horizon; fog colour and how thick */
  sky: [string, string, string]; fog: string; fogK: number;
  light: Light; sun: string; sunK: number;
  terrain: Terrain;
  /** the walls' colour bands from the bottom up, the floor's two tones, the grass / snow on the rims */
  rock: [string, string, string]; floor: [string, string]; rim: string;
  /** a floor of water (sea, lagoon, river) */
  water: string | null;
  props: Prop[];
  col: ColSkin; bar: BarSkin; spin: SpinSkin;
  haz: HazKind[];
  weather: Weather;
  /** what chases you in a Storm Escape here */
  storm: string; stormCol: string;
  /** the glints' colour */
  glint: string;
  band: Band; mode: Mode; root: number; bpm: number;
}

export const PER_WORLD = 50;
export const DESIGNED = 1000;

export const WORLDS: World[] = [
  { name: "Breezy Meadows", sky: ["#3a8ee8", "#bfe6ff", "#e8f6ff"], fog: "#cfeaff", fogK: 0.8, light: "day", sun: "#fff4d8", sunK: 1.2, terrain: "valley",
    rock: ["#6a9a3a", "#8ab84a", "#a8d060"], floor: ["#7ab840", "#5a9a30"], rim: "#9ad050", water: null, props: ["trees", "windmills", "houses", "kites"],
    col: "tree", bar: "log", spin: "windmill", haz: ["birds", "balloons"], weather: "leaves", storm: "STORM", stormCol: "#3a4a6a", glint: "#ffd23a", band: "chill", mode: "maj", root: 62, bpm: 112 },
  { name: "Redrock Canyon", sky: ["#3a7ad8", "#ffd8a8", "#ffe8c8"], fog: "#f2c89a", fogK: 0.9, light: "day", sun: "#ffe8c0", sunK: 1.3, terrain: "canyon",
    rock: ["#a8482a", "#c8683a", "#e89a5a"], floor: ["#c87a4a", "#a85a3a"], rim: "#d8a060", water: null, props: ["cacti", "mesas", "rocks"],
    col: "rock", bar: "bridge", spin: "windmill", haz: ["rocks", "birds"], weather: "sand", storm: "SANDSTORM", stormCol: "#c88a4a", glint: "#3ae8ff", band: "desert", mode: "phr", root: 57, bpm: 100 },
  { name: "Palm Isles", sky: ["#1a8ae8", "#7ad8ff", "#b8ecff"], fog: "#8ad4f0", fogK: 0.6, light: "day", sun: "#fff8e0", sunK: 1.3, terrain: "sea",
    rock: ["#8a7a5a", "#b8a070", "#e8d8a0"], floor: ["#e8d8a0", "#d8c080"], rim: "#5ac850", water: "#1ac8d8", props: ["palms", "islands", "rocks"],
    col: "palm", bar: "bridge", spin: "pinwheel", haz: ["geyser", "birds"], weather: "spray", storm: "SQUALL", stormCol: "#2a5a7a", glint: "#ff5aa8", band: "tropical", mode: "maj", root: 64, bpm: 118 },
  { name: "Bamboo Mist", sky: ["#8ab8c8", "#e8f0e0", "#f0f4ea"], fog: "#dde8d8", fogK: 1.4, light: "dawn", sun: "#fff0d0", sunK: 0.9, terrain: "canyon",
    rock: ["#4a6a4a", "#6a8a5a", "#8aaa6a"], floor: ["#5a8a4a", "#4a7a3a"], rim: "#7aa84a", water: "#5aa8a0", props: ["bamboo", "houses", "rocks"],
    col: "bamboo", bar: "bridge", spin: "wheel", haz: ["birds", "rocks"], weather: "petals", storm: "TYPHOON", stormCol: "#3a5a5a", glint: "#ffb03a", band: "koto", mode: "pent", root: 62, bpm: 92 },
  { name: "Frostbite Caves", sky: ["#0a1a3a", "#3a7ab8", "#8ad8ff"], fog: "#5aa8d8", fogK: 1.2, light: "night", sun: "#c8f0ff", sunK: 0.8, terrain: "cave",
    rock: ["#2a5a8a", "#4a8ac0", "#9ad8f8"], floor: ["#c8eaff", "#9ad0f0"], rim: "#e8f8ff", water: null, props: ["icespikes", "crystals"],
    col: "icicle", bar: "beam", spin: "wheel", haz: ["rocks"], weather: "snow", storm: "AVALANCHE", stormCol: "#e8f4ff", glint: "#ffe14a", band: "crystal", mode: "lyd", root: 60, bpm: 104 },
  { name: "Amber Woods", sky: ["#e86a3a", "#ffc87a", "#ffe0b0"], fog: "#f2b880", fogK: 1.0, light: "sunset", sun: "#ffb060", sunK: 1.1, terrain: "valley",
    rock: ["#6a4a2a", "#8a5a30", "#b8783a"], floor: ["#a8682a", "#8a5020"], rim: "#d88a2a", water: null, props: ["trees", "houses", "rocks"],
    col: "tree", bar: "log", spin: "windmill", haz: ["birds", "rocks"], weather: "leaves", storm: "STORM", stormCol: "#4a2a2a", glint: "#5affc8", band: "lofi", mode: "dor", root: 57, bpm: 84 },
  { name: "Lantern Night", sky: ["#0a0a2a", "#2a2a6a", "#3a2a5a"], fog: "#2c2c5c", fogK: 0.9, light: "night", sun: "#ffd8a0", sunK: 0.6, terrain: "valley",
    rock: ["#44447a", "#5c5c92", "#7c7cb0"], floor: ["#2e5060", "#264454"], rim: "#4a8a6a", water: "#2a4a8a", props: ["lanterns", "houses", "pines"],
    col: "lantern", bar: "cable", spin: "pinwheel", haz: ["balloons", "birds"], weather: "fireflies", storm: "NIGHT STORM", stormCol: "#0a0a1a", glint: "#ffcf4a", band: "dream", mode: "maj", root: 63, bpm: 90 },
  { name: "Ember Peak", sky: ["#2a0a0a", "#a83a1a", "#ff7a3a"], fog: "#6a2a1a", fogK: 1.1, light: "sunset", sun: "#ff8a4a", sunK: 1.0, terrain: "canyon",
    rock: ["#3a2622", "#5c382c", "#84503a"], floor: ["#4c322a", "#8e3a1c"], rim: "#6a3a28", water: null, props: ["spires", "rocks"],
    col: "spire", bar: "beam", spin: "wheel", haz: ["lava", "rocks"], weather: "embers", storm: "ASH CLOUD", stormCol: "#2a1a1a", glint: "#3ae8ff", band: "drumstep", mode: "phr", root: 52, bpm: 140 },
  { name: "Cloud Kingdom", sky: ["#4aa8ff", "#d8f0ff", "#ffffff"], fog: "#e8f6ff", fogK: 0.7, light: "day", sun: "#ffffff", sunK: 1.3, terrain: "valley",
    rock: ["#b8c8d8", "#d8e4f0", "#f4f8ff"], floor: ["#f4f8ff", "#dce8f4"], rim: "#ffffff", water: null, props: ["islands", "windmills", "kites"],
    col: "island", bar: "bridge", spin: "windmill", haz: ["balloons", "lightning"], weather: "sparkle", storm: "THUNDERHEAD", stormCol: "#4a5a7a", glint: "#ff8a3a", band: "euphoric", mode: "lyd", root: 65, bpm: 128 },
  { name: "Neon Rooftops", sky: ["#0a0618", "#3a1a5a", "#5a2a6a"], fog: "#2c1648", fogK: 0.9, light: "night", sun: "#ff5ad8", sunK: 0.6, terrain: "city",
    rock: ["#33334e", "#444466", "#5c5c80"], floor: ["#2a2a40", "#30304a"], rim: "#ff3ad8", water: null, props: ["towers"],
    col: "tower", bar: "cable", spin: "fan", haz: ["drones", "lightning"], weather: "rain", storm: "BLACKOUT", stormCol: "#0a0a14", glint: "#3affe8", band: "synthwave", mode: "min", root: 57, bpm: 108 },
  { name: "Glowshroom Grove", sky: ["#0a1020", "#1a3a4a", "#2a4a4a"], fog: "#1c403c", fogK: 1.0, light: "night", sun: "#a8ffd8", sunK: 0.6, terrain: "valley",
    rock: ["#2e4c4c", "#3e5e5e", "#5a8a6a"], floor: ["#2c5a42", "#244c36"], rim: "#5aba7a", water: null, props: ["mushrooms", "pines"],
    col: "mushroom", bar: "vine", spin: "pinwheel", haz: ["spores", "birds"], weather: "fireflies", storm: "SPORE STORM", stormCol: "#2a4a3a", glint: "#ff5ae8", band: "dream", mode: "lyd", root: 60, bpm: 96 },
  { name: "Crystal Depths", sky: ["#0a0518", "#3a1a6a", "#8a4ad8"], fog: "#3a1c6a", fogK: 1.1, light: "night", sun: "#d8a8ff", sunK: 0.7, terrain: "cave",
    rock: ["#3e2c6e", "#5c3c9c", "#9a6ad8"], floor: ["#4c3c7c", "#3c2c6c"], rim: "#b88aff", water: null, props: ["crystals"],
    col: "crystal", bar: "beam", spin: "wheel", haz: ["rocks"], weather: "sparkle", storm: "CAVE-IN", stormCol: "#1a0a2a", glint: "#5afff0", band: "crystal", mode: "min", root: 58, bpm: 110 },
  { name: "Coral Lagoon", sky: ["#1a8ad8", "#8ae8f0", "#c8f8f8"], fog: "#a8eef0", fogK: 0.8, light: "day", sun: "#fffae8", sunK: 1.25, terrain: "sea",
    rock: ["#c86a5a", "#e88a6a", "#f8b890"], floor: ["#f0d8a0", "#e0c088"], rim: "#4ac868", water: "#18b8c8", props: ["islands", "palms", "rocks"],
    col: "coral", bar: "bridge", spin: "pinwheel", haz: ["geyser", "birds"], weather: "spray", storm: "SQUALL", stormCol: "#1a4a6a", glint: "#ffd23a", band: "tropical", mode: "mix", root: 62, bpm: 116 },
  { name: "Thunder Coast", sky: ["#26304a", "#5a6680", "#7a86a0"], fog: "#4c5870", fogK: 1.1, light: "storm", sun: "#c8d8ff", sunK: 0.7, terrain: "canyon",
    rock: ["#565c6c", "#727a8c", "#9aa2b4"], floor: ["#4a6070", "#3e5464"], rim: "#5a8a5a", water: "#3a6a80", props: ["rocks", "houses"],
    col: "rock", bar: "bridge", spin: "windmill", haz: ["lightning", "rocks"], weather: "rain", storm: "HURRICANE", stormCol: "#1c2230", glint: "#ffe14a", band: "drumstep", mode: "min", root: 53, bpm: 136 },
  { name: "Sakura Hills", sky: ["#e88ab8", "#ffd8e8", "#fff0f6"], fog: "#ffd8e8", fogK: 0.9, light: "sunset", sun: "#ffe0e8", sunK: 1.1, terrain: "valley",
    rock: ["#7a6a7a", "#9a8a9a", "#c8b8c8"], floor: ["#8ac868", "#6aa850"], rim: "#ff9ac8", water: "#7ab8d8", props: ["sakura", "houses", "rocks"],
    col: "sakura", bar: "torii", spin: "pinwheel", haz: ["birds", "balloons"], weather: "petals", storm: "PETAL STORM", stormCol: "#8a4a6a", glint: "#3ac8ff", band: "koto", mode: "pent", root: 64, bpm: 98 },
  { name: "Aurora Tundra", sky: ["#04081a", "#0a2a3a", "#1a4a5a"], fog: "#163448", fogK: 0.9, light: "night", sun: "#8affd8", sunK: 0.6, terrain: "valley",
    rock: ["#4a5a6a", "#6a7a8a", "#d8e8f0"], floor: ["#e0eef8", "#c0d8e8"], rim: "#ffffff", water: null, props: ["pines", "icespikes"],
    col: "icicle", bar: "beam", spin: "wheel", haz: ["rocks", "birds"], weather: "snow", storm: "BLIZZARD", stormCol: "#c8d8e8", glint: "#ff8ad8", band: "space", mode: "lyd", root: 59, bpm: 100 },
  { name: "Rapids Gorge", sky: ["#3a9ae8", "#c8ecff", "#e0f4ff"], fog: "#c0e4f4", fogK: 0.9, light: "day", sun: "#fff8e0", sunK: 1.2, terrain: "canyon",
    rock: ["#5a5a4a", "#7a7a5a", "#9a9a70"], floor: ["#3a8ab8", "#2a7aa8"], rim: "#6aa840", water: "#2a9ad8", props: ["pines", "rocks", "windmills"],
    col: "rock", bar: "log", spin: "wheel", haz: ["geyser", "rocks"], weather: "spray", storm: "FLOOD", stormCol: "#2a5a7a", glint: "#ff6a3a", band: "folk", mode: "dor", root: 62, bpm: 120 },
  { name: "Origami Town", sky: ["#8ad0ff", "#fff0d8", "#fff8ee"], fog: "#fff0e0", fogK: 0.8, light: "day", sun: "#fffaf0", sunK: 1.2, terrain: "city",
    rock: ["#f0e0c8", "#f8ecd8", "#ffffff"], floor: ["#e8d8c0", "#d8c8a8"], rim: "#ff8a6a", water: null, props: ["paperhouses", "kites"],
    col: "paper", bar: "beam", spin: "pinwheel", haz: ["balloons", "birds"], weather: "confetti", storm: "PAPER STORM", stormCol: "#8a7a9a", glint: "#ff3a6a", band: "chiptune", mode: "maj", root: 60, bpm: 126 },
  { name: "Moonlit Craters", sky: ["#04041a", "#12123a", "#20204a"], fog: "#222244", fogK: 0.8, light: "night", sun: "#e0e8ff", sunK: 0.9, terrain: "canyon",
    rock: ["#4c4c5c", "#6c6c80", "#9c9cb0"], floor: ["#5e5e70", "#4e4e60"], rim: "#aaaabc", water: null, props: ["craters", "rocks"],
    col: "spire", bar: "beam", spin: "wheel", haz: ["rocks", "drones"], weather: "sparkle", storm: "METEOR SHOWER", stormCol: "#1a1424", glint: "#5aff8a", band: "space", mode: "min", root: 55, bpm: 104 },
  { name: "Golden Spires", sky: ["#d8783a", "#ffd08a", "#ffe8b8"], fog: "#f0c080", fogK: 1.0, light: "sunset", sun: "#ffc060", sunK: 1.2, terrain: "canyon",
    rock: ["#8a5a2a", "#b8803a", "#e8b860"], floor: ["#c89a5a", "#a87a40"], rim: "#e8c870", water: null, props: ["spires", "mesas", "windmills"],
    col: "spire", bar: "bridge", spin: "windmill", haz: ["birds", "rocks"], weather: "sand", storm: "SANDSTORM", stormCol: "#a86a3a", glint: "#3affd8", band: "epic", mode: "min", root: 57, bpm: 124 },
];
