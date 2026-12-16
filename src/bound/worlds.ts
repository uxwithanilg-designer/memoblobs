// Blockbound — the 20 sky worlds. Each world has its own blocks (the colour of the turf on top, the soil or stone of
// the sides and the roots that hang under every island), its own sky (gradient, sun, fog, how far you can see, day or
// night), what lies far below (a sea of clouds, open water, lava, snow fields or starry nothing), its decorations
// (trees, blossoms, cacti, mushrooms, crystals, coral, lanterns, gears…), its weather, the obstacles it likes best and
// its own band for the live music. Stages 1–1000 run through them 50 at a time; after that the remix stages mix two
// worlds (one's look with the other's obstacles) with new seeds.

export type Sea = "clouds" | "water" | "lava" | "snow" | "void" | "sand";
export type Weather = "none" | "petals" | "snow" | "sand" | "embers" | "fireflies" | "rain" | "stars" | "leaves" | "bubbles" | "aurora" | "sparks";
export type Decor = "tree" | "pine" | "blossom" | "cactus" | "mushroom" | "crystal" | "coral" | "palm" | "lantern" | "candy" | "gear" | "pumpkin" | "rock" | "flower" | "snowpine" | "lamp" | "pillar" | "mast" | "spire" | "orb";
export type Mech = "mover" | "crumble" | "blink" | "bounce" | "ice" | "conveyor" | "lava" | "spinner" | "lift" | "beam" | "zig" | "steps";
export type Band = "pop" | "tropical" | "chip" | "funk" | "folk" | "march" | "lofi" | "rock" | "disco" | "dreamy" | "spooky" | "orchestral" | "boss";
export type Mode = "maj" | "min" | "dor" | "mix" | "lyd" | "phr" | "hmin";
/** what the top of a block looks like: grass, sand, snow, stone, wood boards, candy, metal plates, crystal, cloud puff, moss, neon tiles */
export type Turf = "grass" | "sand" | "snow" | "stone" | "boards" | "candy" | "metal" | "crystal" | "cloud" | "moss" | "neon" | "coral" | "basalt" | "gold";

export interface World {
  name: string;
  turf: Turf;
  /** top colours (two tones for the speckle), side soil colour, the lip of turf hanging over the side, the roots */
  top: [string, string]; side: string; lip: string; root: string;
  /** the path blocks (checkpoints and some pieces): a contrasting stone or plank */
  path: string;
  accent: string;
  skyTop: string; skyMid: string; skyLow: string; sun: string; fog: string; fogNear: number; fogFar: number;
  hemiSky: string; hemiGround: string; light: number; sunCol: string; night: boolean;
  sea: Sea; seaCol: string;
  decor: Decor[];
  weather: Weather;
  /** the obstacles this world leans on */
  likes: Mech[];
  band: Band; mode: Mode; key: number; bpm: number;
}

export const PER_WORLD = 50;
export const DESIGNED = 1000;

export const WORLDS: World[] = [
  { name: "Meadow Skies", turf: "grass", top: ["#6fd04a", "#5cbd3c"], side: "#a8703e", lip: "#58b83a", root: "#8a5a34", path: "#d8c8a0", accent: "#ffd23a",
    skyTop: "#3a8ef0", skyMid: "#8cc8ff", skyLow: "#e8f6ff", sun: "#fff6c8", fog: "#cfe8ff", fogNear: 60, fogFar: 230,
    hemiSky: "#e8f4ff", hemiGround: "#6a8a4a", light: 1.0, sunCol: "#fff2d8", night: false, sea: "clouds", seaCol: "#ffffff",
    decor: ["tree", "flower", "rock", "tree"], weather: "none", likes: ["steps", "mover", "beam"], band: "pop", mode: "maj", key: 60, bpm: 118 },
  { name: "Blossom Bluffs", turf: "grass", top: ["#8fdc6a", "#7cc95a"], side: "#b08060", lip: "#7ccc58", root: "#8a6048", path: "#f0dcd0", accent: "#ff8ab8",
    skyTop: "#6a9cf0", skyMid: "#ffc8dc", skyLow: "#fff0f4", sun: "#fff0f0", fog: "#ffe0ea", fogNear: 60, fogFar: 220,
    hemiSky: "#fff0f6", hemiGround: "#8a7a6a", light: 1.0, sunCol: "#fff0e8", night: false, sea: "clouds", seaCol: "#fff0f6",
    decor: ["blossom", "flower", "lantern", "blossom"], weather: "petals", likes: ["zig", "crumble", "mover"], band: "dreamy", mode: "lyd", key: 62, bpm: 104 },
  { name: "Sandstone Dunes", turf: "sand", top: ["#f2d28a", "#e6c278"], side: "#d89a5a", lip: "#ecca80", root: "#b8784a", path: "#c88a5a", accent: "#ff8a2a",
    skyTop: "#3aa0e8", skyMid: "#9ad4f0", skyLow: "#fff0d0", sun: "#fff4c0", fog: "#f8e4c0", fogNear: 55, fogFar: 210,
    hemiSky: "#fff4dc", hemiGround: "#b8925a", light: 1.08, sunCol: "#ffe8c0", night: false, sea: "sand", seaCol: "#f0d098",
    decor: ["cactus", "palm", "rock", "cactus"], weather: "sand", likes: ["crumble", "conveyor", "beam"], band: "tropical", mode: "mix", key: 57, bpm: 112 },
  { name: "Frostpeak Isles", turf: "snow", top: ["#f6fbff", "#e2eefa"], side: "#8ab0d0", lip: "#f2f8ff", root: "#6a8aac", path: "#a8d8f8", accent: "#5ac8ff",
    skyTop: "#5a8ad8", skyMid: "#b8d8f8", skyLow: "#f0f8ff", sun: "#ffffff", fog: "#e0eefc", fogNear: 45, fogFar: 190,
    hemiSky: "#f0f8ff", hemiGround: "#8aa8c8", light: 0.98, sunCol: "#f4f8ff", night: false, sea: "snow", seaCol: "#f4faff",
    decor: ["snowpine", "rock", "crystal", "snowpine"], weather: "snow", likes: ["ice", "beam", "mover"], band: "folk", mode: "dor", key: 62, bpm: 100 },
  { name: "Mushroom Hollow", turf: "moss", top: ["#7ac850", "#66b440"], side: "#8a6a4a", lip: "#6ab846", root: "#6a5038", path: "#e8d8c0", accent: "#ff5a5a",
    skyTop: "#5a7ae0", skyMid: "#b0a8f0", skyLow: "#f0e8ff", sun: "#fff0e0", fog: "#e0d8f8", fogNear: 50, fogFar: 200,
    hemiSky: "#f0ecff", hemiGround: "#6a7a4a", light: 0.98, sunCol: "#fff0e0", night: false, sea: "clouds", seaCol: "#f0e8ff",
    decor: ["mushroom", "mushroom", "flower", "rock"], weather: "fireflies", likes: ["bounce", "steps", "zig"], band: "funk", mode: "dor", key: 55, bpm: 106 },
  { name: "Coral Lagoon", turf: "sand", top: ["#fce4b0", "#f0d49c"], side: "#e8a87a", lip: "#f8dcaa", root: "#c88a6a", path: "#7ad8e0", accent: "#ff7a9a",
    skyTop: "#2aa8e8", skyMid: "#8ae0f8", skyLow: "#e8fbff", sun: "#fffce0", fog: "#c8f0fa", fogNear: 60, fogFar: 230,
    hemiSky: "#e8fcff", hemiGround: "#4ab0c0", light: 1.05, sunCol: "#fff8e0", night: false, sea: "water", seaCol: "#2ac0e0",
    decor: ["coral", "palm", "coral", "rock"], weather: "bubbles", likes: ["mover", "lift", "blink"], band: "tropical", mode: "maj", key: 58, bpm: 110 },
  { name: "Ember Forge", turf: "basalt", top: ["#5a4a4a", "#4a3c3c"], side: "#3a3030", lip: "#6a5048", root: "#2a2222", path: "#c8784a", accent: "#ff6a1a",
    skyTop: "#2a1a2a", skyMid: "#8a3a2a", skyLow: "#ff9a4a", sun: "#ffb060", fog: "#6a3020", fogNear: 40, fogFar: 170,
    hemiSky: "#ffd0b0", hemiGround: "#8a3a1a", light: 0.95, sunCol: "#ffb888", night: false, sea: "lava", seaCol: "#ff5a10",
    decor: ["rock", "spire", "rock", "pillar"], weather: "embers", likes: ["lava", "crumble", "spinner"], band: "rock", mode: "phr", key: 52, bpm: 128 },
  { name: "Crystal Caverns", turf: "crystal", top: ["#b8a0f0", "#a48ae0"], side: "#5a4a8a", lip: "#c0a8f8", root: "#3a2e6a", path: "#80e8f0", accent: "#e070ff",
    skyTop: "#1a1840", skyMid: "#4a3a8a", skyLow: "#a080e0", sun: "#e8d8ff", fog: "#3a2e6a", fogNear: 40, fogFar: 170,
    hemiSky: "#e0d0ff", hemiGround: "#4a3a8a", light: 1.0, sunCol: "#e8d8ff", night: true, sea: "void", seaCol: "#3a2a7a",
    decor: ["crystal", "crystal", "orb", "rock"], weather: "sparks", likes: ["blink", "zig", "lift"], band: "dreamy", mode: "lyd", key: 61, bpm: 96 },
  { name: "Cloud Kingdom", turf: "cloud", top: ["#ffffff", "#eef4ff"], side: "#d8e4f8", lip: "#ffffff", root: "#c0d0ec", path: "#ffe08a", accent: "#ffc83a",
    skyTop: "#4aa0f8", skyMid: "#a8d8ff", skyLow: "#fffaf0", sun: "#fffce8", fog: "#e8f4ff", fogNear: 60, fogFar: 240,
    hemiSky: "#ffffff", hemiGround: "#a8c0e0", light: 1.02, sunCol: "#fffaf0", night: false, sea: "clouds", seaCol: "#ffffff",
    decor: ["pillar", "lamp", "orb", "pillar"], weather: "none", likes: ["crumble", "blink", "bounce"], band: "orchestral", mode: "lyd", key: 64, bpm: 108 },
  { name: "Jungle Ruins", turf: "moss", top: ["#5ab83a", "#4aa430"], side: "#7a7a6a", lip: "#4ab030", root: "#5a5a4a", path: "#b8b090", accent: "#3ae08a",
    skyTop: "#2a8ac8", skyMid: "#8ad0b0", skyLow: "#e8fff0", sun: "#fffae0", fog: "#c8ecd8", fogNear: 40, fogFar: 180,
    hemiSky: "#e8fff0", hemiGround: "#3a6a3a", light: 0.96, sunCol: "#fff8e0", night: false, sea: "water", seaCol: "#2a9a7a",
    decor: ["palm", "pillar", "tree", "rock"], weather: "leaves", likes: ["spinner", "mover", "beam"], band: "tropical", mode: "dor", key: 55, bpm: 116 },
  { name: "Candy Peaks", turf: "candy", top: ["#ffb8d8", "#ffa0c8"], side: "#a8e0ff", lip: "#ffc8e0", root: "#8ac8f0", path: "#fff0a0", accent: "#ff5aa8",
    skyTop: "#8aa8ff", skyMid: "#ffc8f0", skyLow: "#fff4fa", sun: "#ffffff", fog: "#ffe0f4", fogNear: 60, fogFar: 220,
    hemiSky: "#fff4fc", hemiGround: "#c8a0d8", light: 1.02, sunCol: "#fff4f8", night: false, sea: "clouds", seaCol: "#ffe8f8",
    decor: ["candy", "candy", "lantern", "flower"], weather: "sparks", likes: ["bounce", "conveyor", "crumble"], band: "chip", mode: "maj", key: 65, bpm: 126 },
  { name: "Autumn Woods", turf: "grass", top: ["#d8a040", "#c88c34"], side: "#9a6a44", lip: "#d09a3a", root: "#7a5236", path: "#e0c898", accent: "#ff7a2a",
    skyTop: "#4a8ad8", skyMid: "#f0c890", skyLow: "#fff0dc", sun: "#ffe8c0", fog: "#f4dcc0", fogNear: 50, fogFar: 200,
    hemiSky: "#fff0dc", hemiGround: "#8a6a3a", light: 1.0, sunCol: "#ffe0b8", night: false, sea: "clouds", seaCol: "#fff0e0",
    decor: ["tree", "pumpkin", "tree", "rock"], weather: "leaves", likes: ["crumble", "zig", "mover"], band: "folk", mode: "mix", key: 57, bpm: 98 },
  { name: "Neon Night", turf: "neon", top: ["#3a3a5a", "#30304e"], side: "#1a1a30", lip: "#5a5aff", root: "#141428", path: "#ff4ad8", accent: "#3affe8",
    skyTop: "#08061a", skyMid: "#2a1050", skyLow: "#6a2a8a", sun: "#ff7ad8", fog: "#1a0e34", fogNear: 40, fogFar: 170,
    hemiSky: "#c0b0ff", hemiGround: "#3a1a5a", light: 1.0, sunCol: "#d8c8ff", night: true, sea: "void", seaCol: "#2a0a5a",
    decor: ["lamp", "spire", "orb", "lamp"], weather: "stars", likes: ["blink", "conveyor", "spinner"], band: "disco", mode: "dor", key: 57, bpm: 122 },
  { name: "Clockwork Keep", turf: "metal", top: ["#c8a070", "#b88e60"], side: "#7a5a3a", lip: "#d8b080", root: "#5a4230", path: "#e8d0a0", accent: "#ffb83a",
    skyTop: "#4a6a9a", skyMid: "#c8b090", skyLow: "#f8ecd8", sun: "#fff0d0", fog: "#e0d0b8", fogNear: 50, fogFar: 200,
    hemiSky: "#fff0dc", hemiGround: "#7a6040", light: 0.98, sunCol: "#ffe8c8", night: false, sea: "clouds", seaCol: "#f0e4d4",
    decor: ["gear", "pillar", "gear", "lamp"], weather: "none", likes: ["spinner", "conveyor", "mover"], band: "march", mode: "mix", key: 55, bpm: 120 },
  { name: "Aurora Tundra", turf: "snow", top: ["#eef6ff", "#d8e8f8"], side: "#5a7aa8", lip: "#e8f2ff", root: "#3a5a88", path: "#8ae8c8", accent: "#5affb0",
    skyTop: "#061a34", skyMid: "#1a4a6a", skyLow: "#3a8a8a", sun: "#c8fff0", fog: "#16344a", fogNear: 40, fogFar: 170,
    hemiSky: "#c8f0ff", hemiGround: "#2a4a6a", light: 1.0, sunCol: "#c8e8ff", night: true, sea: "snow", seaCol: "#bcd4ee",
    decor: ["snowpine", "crystal", "snowpine", "rock"], weather: "aurora", likes: ["ice", "lift", "blink"], band: "dreamy", mode: "dor", key: 59, bpm: 92 },
  { name: "Moonlit Marsh", turf: "moss", top: ["#5a9a6a", "#4a8a5a"], side: "#4a4a5a", lip: "#5aa06a", root: "#343444", path: "#c8c0a0", accent: "#c8ff5a",
    skyTop: "#0a1430", skyMid: "#2a3a6a", skyLow: "#5a6a8a", sun: "#f0f4ff", fog: "#1e2a44", fogNear: 35, fogFar: 160,
    hemiSky: "#c8d8ff", hemiGround: "#2a3a3a", light: 1.0, sunCol: "#d8e0ff", night: true, sea: "water", seaCol: "#1a3a4a",
    decor: ["mushroom", "lantern", "tree", "rock"], weather: "fireflies", likes: ["crumble", "mover", "zig"], band: "spooky", mode: "min", key: 53, bpm: 100 },
  { name: "Sky Harbor", turf: "boards", top: ["#c8945a", "#b8844c"], side: "#8a5a34", lip: "#d09a5e", root: "#6a4428", path: "#f0e0c0", accent: "#3ab8ff",
    skyTop: "#2a8ae8", skyMid: "#9ad0ff", skyLow: "#f4fbff", sun: "#fffae8", fog: "#d8ecff", fogNear: 60, fogFar: 230,
    hemiSky: "#f4faff", hemiGround: "#8a7050", light: 1.02, sunCol: "#fff8e8", night: false, sea: "water", seaCol: "#2a8ad8",
    decor: ["mast", "lantern", "mast", "rock"], weather: "none", likes: ["mover", "lift", "conveyor"], band: "folk", mode: "maj", key: 60, bpm: 112 },
  { name: "Thunder Spires", turf: "stone", top: ["#8a8a9a", "#7a7a8a"], side: "#4a4a5a", lip: "#9a9aaa", root: "#343440", path: "#ffe05a", accent: "#ffe03a",
    skyTop: "#1a2030", skyMid: "#4a5068", skyLow: "#8a90a8", sun: "#e8ecff", fog: "#3a4054", fogNear: 35, fogFar: 160,
    hemiSky: "#d8e0ff", hemiGround: "#3a3a48", light: 0.95, sunCol: "#e0e8ff", night: false, sea: "clouds", seaCol: "#6a7088",
    decor: ["spire", "rock", "pillar", "spire"], weather: "rain", likes: ["blink", "spinner", "crumble"], band: "rock", mode: "min", key: 50, bpm: 132 },
  { name: "Starlit Void", turf: "crystal", top: ["#4a5a9a", "#3e4c88"], side: "#1a2050", lip: "#7a8aff", root: "#10143a", path: "#ffd8ff", accent: "#8a9aff",
    skyTop: "#02020c", skyMid: "#0a0a2a", skyLow: "#2a1a5a", sun: "#ffffff", fog: "#0a0a24", fogNear: 50, fogFar: 200,
    hemiSky: "#c8d0ff", hemiGround: "#1a1a4a", light: 1.0, sunCol: "#e0e4ff", night: true, sea: "void", seaCol: "#14103a",
    decor: ["orb", "crystal", "spire", "orb"], weather: "stars", likes: ["lift", "blink", "mover"], band: "dreamy", mode: "lyd", key: 63, bpm: 100 },
  { name: "Sunfire Summit", turf: "gold", top: ["#ffd860", "#f4c84a"], side: "#d8783a", lip: "#ffe07a", root: "#a8502a", path: "#fff4d0", accent: "#ff4a2a",
    skyTop: "#ff7a3a", skyMid: "#ffc070", skyLow: "#fff0c8", sun: "#ffffff", fog: "#ffd8a0", fogNear: 50, fogFar: 210,
    hemiSky: "#fff4e0", hemiGround: "#c8783a", light: 1.04, sunCol: "#fff0d0", night: false, sea: "clouds", seaCol: "#ffe8c8",
    decor: ["pillar", "lamp", "crystal", "pillar"], weather: "embers", likes: ["spinner", "lava", "bounce"], band: "orchestral", mode: "mix", key: 60, bpm: 124 },
];
