// Flarepoint Heroes — the twenty arenas of the Flarepoint Circuit. Each is a whole little place with its own look: the
// sky and sun, the fog, the ground underfoot, the walls and roofs of its buildings, the trim and the glowing accent
// of its objectives, the scenery dotted round its streets, the weather, the hills or skyline behind its walls — and
// its own music (a style, a key and a tempo range). Every stage builds a fresh map in the arena's style (map.ts).

export type Band = "desert" | "taiko" | "action" | "surf" | "rock" | "tropical" | "synthwave" | "funk" | "dnb" | "orchestral" | "electro" | "dreamy" | "march" | "boss";
export type Mode = "maj" | "min" | "dor" | "mix" | "lyd" | "phr" | "hmin";
export type Ground = "sand" | "grass" | "snow" | "cobble" | "planks" | "tiles" | "metal" | "rock" | "crystal" | "moon" | "gold";
export type Wall = "adobe" | "stone" | "brick" | "plaster" | "wood" | "metal" | "ice" | "jade" | "glass";
export type Roof = "flat" | "tile" | "slate" | "dome" | "metal";
export type Prop = "palm" | "cactus" | "pine" | "snowpine" | "lantern" | "barrel" | "rock" | "bush" | "blossom" | "lamp" | "crystal" | "mushroom" | "banner" | "maple" | "umbrella" | "tent" | "antenna" | "pylon" | "statue" | "flowers";
export type Weather = "none" | "dust" | "snow" | "rain" | "leaves" | "petals" | "embers" | "sparks" | "spores" | "fireflies";
export type Backdrop = "mesa" | "mountains" | "sea" | "city" | "jungle" | "dunes" | "ice" | "space" | "clouds" | "cave" | "hills";

export interface Arena {
  name: string;
  tag: string;
  sky: [top: string, mid: string, low: string];
  sun: string;
  /** sun height and bearing, in degrees */
  sunAt: [elev: number, az: number];
  fog: string;
  fogFar: number;
  hemi: [sky: string, ground: string];
  light: number;
  night: boolean;
  ground: Ground;
  groundCol: [string, string];
  wall: Wall;
  wallCols: string[];
  roof: Roof;
  roofCol: string;
  trim: string;
  accent: string;
  cover: string;
  props: Prop[];
  weather: Weather;
  backdrop: Backdrop;
  backCol: string;
  band: Band;
  key: number;
  mode: Mode;
  bpm: [number, number];
}

export const ARENAS: Arena[] = [
  { name: "Sunfort Mesa", tag: "An adobe fort on the red desert mesa", sky: ["#3f8ee0", "#8cc8f0", "#f6dcb0"], sun: "#fff2c8", sunAt: [58, 30], fog: "#f2d4a6", fogFar: 150, hemi: ["#d8ecff", "#c48a52"], light: 1.7, night: false,
    ground: "sand", groundCol: ["#e8c48a", "#d8ac70"], wall: "adobe", wallCols: ["#e6b884", "#dca070", "#efc89a"], roof: "flat", roofCol: "#c8783e", trim: "#8a4a26", accent: "#36e07a", cover: "#b8875a",
    props: ["cactus", "barrel", "rock", "banner"], weather: "dust", backdrop: "mesa", backCol: "#c8683a", band: "desert", key: 50, mode: "phr", bpm: [118, 128] },
  { name: "Jade Temple", tag: "Mossy temple steps in a jungle at dusk", sky: ["#2a3a6a", "#a05a7a", "#ffb070"], sun: "#ffc890", sunAt: [12, 250], fog: "#6a6a7a", fogFar: 120, hemi: ["#c8b0e0", "#3a5a3a"], light: 1.25, night: false,
    ground: "rock", groundCol: ["#7a8a6a", "#6a7a5a"], wall: "jade", wallCols: ["#8aa08a", "#7a9282", "#94aa8e"], roof: "slate", roofCol: "#3e6a5a", trim: "#2ac8a0", accent: "#3affc0", cover: "#6a7a58",
    props: ["palm", "bush", "statue", "mushroom", "flowers"], weather: "fireflies", backdrop: "jungle", backCol: "#2a4a3a", band: "taiko", key: 45, mode: "min", bpm: [104, 116] },
  { name: "Frostpeak Base", tag: "A snowbound research base high in the peaks", sky: ["#5a9ae8", "#b8dcff", "#eef6ff"], sun: "#ffffff", sunAt: [34, 140], fog: "#dceaff", fogFar: 140, hemi: ["#e8f4ff", "#8aa0c0"], light: 1.55, night: false,
    ground: "snow", groundCol: ["#f4f8ff", "#e0eaf8"], wall: "metal", wallCols: ["#e8503a", "#f0f0f4", "#3a7ae0"], roof: "metal", roofCol: "#5a6478", trim: "#2a3040", accent: "#3ae0ff", cover: "#8a96aa",
    props: ["snowpine", "antenna", "barrel", "rock"], weather: "snow", backdrop: "mountains", backCol: "#a8bcd8", band: "action", key: 52, mode: "dor", bpm: [124, 134] },
  { name: "Harbor Row", tag: "Painted houses and cranes on a sunny harbor", sky: ["#3a9af0", "#9ad8ff", "#e8f8ff"], sun: "#fff6dc", sunAt: [50, 300], fog: "#cfe8f4", fogFar: 160, hemi: ["#e0f4ff", "#8a7a6a"], light: 1.65, night: false,
    ground: "cobble", groundCol: ["#b0aaa0", "#9a948a"], wall: "plaster", wallCols: ["#f6d26a", "#7ad0e0", "#f49a8a", "#a8e08a", "#f4f0e8"], roof: "tile", roofCol: "#d0603a", trim: "#ffffff", accent: "#ffd23a", cover: "#4a8ac8",
    props: ["barrel", "lamp", "umbrella", "flowers"], weather: "none", backdrop: "sea", backCol: "#2a7ac8", band: "surf", key: 55, mode: "mix", bpm: [126, 136] },
  { name: "Lantern Heights", tag: "Red-lacquer rooftops strung with lanterns", sky: ["#2a2a5a", "#c05a6a", "#ffa860"], sun: "#ffb070", sunAt: [8, 80], fog: "#8a5a6a", fogFar: 120, hemi: ["#ffc8b0", "#4a3040"], light: 1.3, night: false,
    ground: "tiles", groundCol: ["#a89a88", "#968878"], wall: "wood", wallCols: ["#c83a2a", "#e8dcc4", "#b0302a"], roof: "tile", roofCol: "#2a3a4a", trim: "#ffcf5a", accent: "#ff5a3a", cover: "#8a5a3a",
    props: ["lantern", "blossom", "banner", "statue"], weather: "petals", backdrop: "mountains", backCol: "#5a3a5a", band: "taiko", key: 48, mode: "min", bpm: [110, 122] },
  { name: "Redrock Railyard", tag: "Sheds and rail cars deep in a red canyon", sky: ["#4a8ad8", "#a8cce8", "#f0d4b0"], sun: "#fff0c8", sunAt: [44, 200], fog: "#e0b890", fogFar: 150, hemi: ["#d8e8ff", "#a8603a"], light: 1.6, night: false,
    ground: "planks", groundCol: ["#b08a5a", "#9a7448"], wall: "wood", wallCols: ["#a8603a", "#c87a4a", "#8a4a2a"], roof: "metal", roofCol: "#6a6a72", trim: "#3a2a20", accent: "#ff9a2a", cover: "#7a5a3a",
    props: ["cactus", "barrel", "rock", "pylon"], weather: "dust", backdrop: "mesa", backCol: "#a8482a", band: "rock", key: 52, mode: "min", bpm: [132, 142] },
  { name: "Coral Bay Resort", tag: "White villas and palms on a turquoise bay", sky: ["#2aa0f0", "#8ae0ff", "#f0fcff"], sun: "#fffbe8", sunAt: [64, 160], fog: "#c8f0f8", fogFar: 170, hemi: ["#e8fcff", "#d8c8a0"], light: 1.75, night: false,
    ground: "sand", groundCol: ["#f6e4b8", "#ecd6a4"], wall: "plaster", wallCols: ["#ffffff", "#f4f0e4", "#e8f8ff"], roof: "dome", roofCol: "#2a8ae0", trim: "#2ac8d0", accent: "#ff5aa8", cover: "#e8a85a",
    props: ["palm", "umbrella", "flowers", "rock"], weather: "none", backdrop: "sea", backCol: "#1ab0d0", band: "tropical", key: 53, mode: "maj", bpm: [112, 122] },
  { name: "Neon District", tag: "Glowing signs and wet streets after midnight", sky: ["#0a0a24", "#2a1a4a", "#5a2a6a"], sun: "#8aa0ff", sunAt: [40, 120], fog: "#2a1a3a", fogFar: 110, hemi: ["#6a6aff", "#2a1a3a"], light: 1.05, night: true,
    ground: "tiles", groundCol: ["#3a3a4a", "#2e2e3c"], wall: "glass", wallCols: ["#3a3a5a", "#2a2a44", "#4a3a5a"], roof: "flat", roofCol: "#22222e", trim: "#ff3aa8", accent: "#3affe0", cover: "#5a5a7a",
    props: ["lamp", "antenna", "barrel", "pylon"], weather: "rain", backdrop: "city", backCol: "#1a1030", band: "synthwave", key: 45, mode: "min", bpm: [100, 112] },
  { name: "Windmill Fields", tag: "Barns and hay in golden farm country", sky: ["#4a9ae8", "#a8d4f4", "#fff0c8"], sun: "#fff0c0", sunAt: [36, 230], fog: "#e8e0b8", fogFar: 170, hemi: ["#e0f0ff", "#7a8a3a"], light: 1.65, night: false,
    ground: "grass", groundCol: ["#8acc4a", "#7abc3e"], wall: "wood", wallCols: ["#c83a2a", "#f0e4c8", "#d8b878"], roof: "slate", roofCol: "#5a4a3a", trim: "#ffffff", accent: "#ffcf3a", cover: "#d8b860",
    props: ["bush", "flowers", "barrel", "pine"], weather: "leaves", backdrop: "hills", backCol: "#6aa84a", band: "funk", key: 55, mode: "mix", bpm: [114, 124] },
  { name: "Ember Foundry", tag: "Steel catwalks over glowing molten channels", sky: ["#2a1a1a", "#6a2a1a", "#c85a2a"], sun: "#ffaa5a", sunAt: [20, 60], fog: "#4a2a1a", fogFar: 110, hemi: ["#ffb080", "#3a1a10"], light: 1.25, night: true,
    ground: "metal", groundCol: ["#5a5658", "#4a4648"], wall: "metal", wallCols: ["#6a6a70", "#8a5a3a", "#5a5a62"], roof: "metal", roofCol: "#3a3a40", trim: "#ffb02a", accent: "#ff6a1a", cover: "#7a7072",
    props: ["barrel", "pylon", "antenna", "rock"], weather: "embers", backdrop: "mountains", backCol: "#3a1a14", band: "rock", key: 47, mode: "phr", bpm: [136, 146] },
  { name: "Crystal Caverns", tag: "A cave lit by giant glowing crystals", sky: ["#0a0a1a", "#1a1a3a", "#2a2a4a"], sun: "#a0c0ff", sunAt: [70, 0], fog: "#1a1a34", fogFar: 95, hemi: ["#8a9aff", "#2a1a3a"], light: 1.1, night: true,
    ground: "crystal", groundCol: ["#4a4a6a", "#3e3e5a"], wall: "stone", wallCols: ["#5a5a78", "#4e4e6a", "#646484"], roof: "flat", roofCol: "#3a3a52", trim: "#c86aff", accent: "#5affea", cover: "#5a5a7a",
    props: ["crystal", "mushroom", "rock"], weather: "spores", backdrop: "cave", backCol: "#14142a", band: "dnb", key: 49, mode: "dor", bpm: [164, 174] },
  { name: "Skyport Docks", tag: "Airship docks floating above the clouds", sky: ["#3a7ae8", "#9ad0ff", "#ffffff"], sun: "#ffffff", sunAt: [46, 20], fog: "#e8f4ff", fogFar: 190, hemi: ["#ffffff", "#9ab0d0"], light: 1.7, night: false,
    ground: "planks", groundCol: ["#c8a070", "#b88e5e"], wall: "brick", wallCols: ["#e8e0d0", "#d0c4b0", "#a8c8e8"], roof: "dome", roofCol: "#e8b83a", trim: "#3a5a8a", accent: "#3ab0ff", cover: "#8a6a4a",
    props: ["banner", "lamp", "barrel", "antenna"], weather: "none", backdrop: "clouds", backCol: "#f0f8ff", band: "orchestral", key: 50, mode: "maj", bpm: [120, 130] },
  { name: "Maple Village", tag: "Cosy cottages under red autumn maples", sky: ["#5a8ad8", "#b8d0e8", "#ffe0b8"], sun: "#ffe0a8", sunAt: [26, 210], fog: "#e8c8a0", fogFar: 150, hemi: ["#f0e8ff", "#8a5a2a"], light: 1.55, night: false,
    ground: "grass", groundCol: ["#a8a84a", "#98983e"], wall: "brick", wallCols: ["#c8784a", "#e8d4b0", "#a8583a"], roof: "slate", roofCol: "#5a3a3a", trim: "#f0e8d8", accent: "#ff8a2a", cover: "#9a6a3a",
    props: ["maple", "bush", "lantern", "flowers"], weather: "leaves", backdrop: "hills", backCol: "#c86a2a", band: "funk", key: 53, mode: "dor", bpm: [108, 118] },
  { name: "Lunar Outpost", tag: "Domes and antennas on the grey moon", sky: ["#000006", "#0a0a1a", "#1a1a2a"], sun: "#ffffff", sunAt: [30, 300], fog: "#14141e", fogFar: 160, hemi: ["#c8d0ff", "#3a3a44"], light: 1.45, night: true,
    ground: "moon", groundCol: ["#9a9aa2", "#8a8a92"], wall: "metal", wallCols: ["#e8e8ee", "#c8ccd8", "#f0b03a"], roof: "dome", roofCol: "#dadce6", trim: "#3a8aff", accent: "#5aff8a", cover: "#7a7a88",
    props: ["antenna", "pylon", "rock"], weather: "none", backdrop: "space", backCol: "#6a6a78", band: "electro", key: 46, mode: "lyd", bpm: [126, 136] },
  { name: "Blossom Gardens", tag: "Pagodas and ponds among cherry blossoms", sky: ["#6aa8f0", "#d0e4ff", "#ffe4f0"], sun: "#fff4f8", sunAt: [48, 100], fog: "#f8e0ec", fogFar: 150, hemi: ["#fff0f8", "#8a9a6a"], light: 1.6, night: false,
    ground: "grass", groundCol: ["#9ad06a", "#8ac05e"], wall: "wood", wallCols: ["#f4ecdc", "#c84a3a", "#e8d8c0"], roof: "tile", roofCol: "#3a4a5a", trim: "#c8303a", accent: "#ff6ab0", cover: "#b08a6a",
    props: ["blossom", "lantern", "statue", "flowers"], weather: "petals", backdrop: "mountains", backCol: "#b8a8d8", band: "dreamy", key: 57, mode: "maj", bpm: [110, 120] },
  { name: "Oasis Bazaar", tag: "Striped market tents round a palm oasis", sky: ["#3a8ae8", "#9ad0f4", "#ffe8c0"], sun: "#fff4d8", sunAt: [60, 260], fog: "#f4dcb0", fogFar: 150, hemi: ["#e0f0ff", "#c8964a"], light: 1.72, night: false,
    ground: "tiles", groundCol: ["#e0c89a", "#d4b886"], wall: "adobe", wallCols: ["#f0d8b0", "#e8c498", "#f8e8cc"], roof: "dome", roofCol: "#2ab0a0", trim: "#c8402a", accent: "#ffd23a", cover: "#c8783a",
    props: ["palm", "tent", "barrel", "umbrella"], weather: "dust", backdrop: "dunes", backCol: "#e8b870", band: "desert", key: 51, mode: "hmin", bpm: [116, 126] },
  { name: "Clockwork Plaza", tag: "A brass clocktower over a cobbled square", sky: ["#5a8ad0", "#b0c8e4", "#f0e4d0"], sun: "#fff0d8", sunAt: [40, 330], fog: "#d8d0c4", fogFar: 140, hemi: ["#e8f0ff", "#7a6a5a"], light: 1.5, night: false,
    ground: "cobble", groundCol: ["#a8a094", "#968e82"], wall: "brick", wallCols: ["#b8684a", "#d8c8a8", "#8a8a96"], roof: "slate", roofCol: "#3a4250", trim: "#d8a83a", accent: "#ffb83a", cover: "#7a6a5a",
    props: ["lamp", "statue", "banner", "flowers"], weather: "none", backdrop: "city", backCol: "#8a8aa0", band: "march", key: 50, mode: "min", bpm: [118, 128] },
  { name: "Aurora Glacier", tag: "Ice walls under a night of green aurora", sky: ["#04101e", "#0a3040", "#1a6a6a"], sun: "#c8fff0", sunAt: [30, 40], fog: "#0e2a34", fogFar: 120, hemi: ["#8affe0", "#1a2a3a"], light: 1.15, night: true,
    ground: "snow", groundCol: ["#c8e0f0", "#b4d0e4"], wall: "ice", wallCols: ["#9ad8f0", "#b8e8ff", "#7ac0e0"], roof: "flat", roofCol: "#d8f0ff", trim: "#3affc8", accent: "#3affb0", cover: "#7aa8c8",
    props: ["snowpine", "crystal", "rock"], weather: "snow", backdrop: "ice", backCol: "#1a4050", band: "synthwave", key: 44, mode: "dor", bpm: [104, 114] },
  { name: "Stormwall Citadel", tag: "Castle battlements in a thunderstorm", sky: ["#1a1e2a", "#3a4050", "#5a6070"], sun: "#c8d0ff", sunAt: [36, 160], fog: "#3a3e4a", fogFar: 110, hemi: ["#a8b0c8", "#2a2a30"], light: 1.15, night: true,
    ground: "cobble", groundCol: ["#6a6a72", "#5e5e66"], wall: "stone", wallCols: ["#8a8a92", "#7a7a84", "#9a9aa2"], roof: "slate", roofCol: "#2a2e3a", trim: "#c8a83a", accent: "#8a5aff", cover: "#5a5a62",
    props: ["banner", "statue", "lantern", "rock"], weather: "rain", backdrop: "mountains", backCol: "#2a2e3a", band: "orchestral", key: 45, mode: "hmin", bpm: [124, 134] },
  { name: "Solar Crown", tag: "The golden championship arena of the Circuit", sky: ["#2a5ad8", "#8ab8ff", "#fff0c8"], sun: "#fff4c0", sunAt: [52, 180], fog: "#f0e0b8", fogFar: 170, hemi: ["#ffffff", "#c8a05a"], light: 1.75, night: false,
    ground: "gold", groundCol: ["#e8d098", "#dcc086"], wall: "stone", wallCols: ["#f4ecd8", "#e8dcc0", "#ffffff"], roof: "dome", roofCol: "#f0b82a", trim: "#d89a1a", accent: "#ffd23a", cover: "#c8a060",
    props: ["statue", "banner", "flowers", "lamp"], weather: "sparks", backdrop: "clouds", backCol: "#fff0d0", band: "action", key: 52, mode: "maj", bpm: [128, 138] },
];
