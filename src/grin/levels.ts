// Grinjack: the twelve levels of the backrooms. Each has its own walls, floor and ceiling (colours and a pattern drawn
// in the level shader), its lamps (colour, spacing, how many still work and how much they flicker), its fog and how
// dark it gets between the lamps, the props that fill its rooms, the things that live there, its boss and its music.

export type LevelId = "yellow" | "garage" | "pool" | "play" | "office" | "party" | "sewer" | "hotel" | "arcade" | "mall" | "ward" | "void";
export type Band = "hum" | "echo" | "drip" | "toybox" | "office" | "party" | "sewer" | "lounge" | "synth" | "chime" | "ward" | "void";
export type PropKind =
  | "chair" | "desk" | "cone" | "cooler" | "locker" | "box" | "cabinet" | "plant" | "wetsign" | "vending" | "sofa" | "tv"
  | "car" | "barrier" | "drum" | "ladder" | "float" | "lounger" | "ballpit" | "slide" | "blocks" | "cubicle" | "printer"
  | "balloons" | "cake" | "gift" | "pipe" | "grate" | "door" | "luggage" | "lamp" | "arcade" | "claw" | "prize" | "cart"
  | "bench" | "planter" | "bed" | "curtain" | "drip" | "monolith" | "crystal";
export type EntityKind = "hound" | "moth" | "balloon" | "smiler" | "crawler" | "mannequin";

export interface Level {
  id: LevelId; name: string; blurb: string; band: Band; root: number;
  /** wall colours and pattern: 0 striped wallpaper, 1 concrete blocks, 2 tiles, 3 padded panels, 4 brick, 5 wood panels, 6 neon trim, 7 void lines */
  wall: string; wall2: string; wallPat: number; trim: string;
  /** floor colours and pattern: 0 carpet, 1 concrete with painted lines, 2 tiles, 3 rubber mat, 4 wet brick, 5 patterned carpet, 6 checker, 7 void grid */
  floor: string; floor2: string; floorPat: number;
  /** ceiling: 0 drop-ceiling tiles, 1 concrete beams, 2 tiles, 3 none (open dark) */
  ceil: string; ceilPat: number; height: number;
  lamp: string; lampEvery: number; lampOn: number; flicker: number; bright: number;
  fog: string; fogDensity: number; ambient: number;
  /** a shallow sheet of water over the floor (pools, sewers) */
  water: number; waterColor: string;
  props: readonly PropKind[]; entities: readonly EntityKind[];
  boss: string; bossColor: string; gem: string;
}

export const LEVELS: readonly Level[] = [
  {
    id: "yellow", name: "Yellow Halls", blurb: "Mono-yellow wallpaper, damp carpet and the hum that never stops.", band: "hum", root: 45,
    wall: "#d8c674", wall2: "#c4b05c", wallPat: 0, trim: "#a89448", floor: "#a39563", floor2: "#8f8253", floorPat: 0,
    ceil: "#e4dcb2", ceilPat: 0, height: 3.1, lamp: "#fff4c4", lampEvery: 2, lampOn: 0.86, flicker: 0.25, bright: 1.05,
    fog: "#8d7d3e", fogDensity: 0.028, ambient: 0.32, water: 0, waterColor: "#000000",
    props: ["chair", "box", "cone", "cooler", "wetsign", "cabinet"], entities: ["hound", "moth", "balloon"],
    boss: "Grinjack the Hum King", bossColor: "#e8b628", gem: "#ffe14a",
  },
  {
    id: "garage", name: "Concrete Garage", blurb: "Endless parking levels under sodium lamps. Every car is empty.", band: "echo", root: 40,
    wall: "#8c8f94", wall2: "#767a80", wallPat: 1, trim: "#e8c440", floor: "#5f6368", floor2: "#f2d24a", floorPat: 1,
    ceil: "#6a6d72", ceilPat: 1, height: 3.4, lamp: "#ffbc6a", lampEvery: 3, lampOn: 0.8, flicker: 0.35, bright: 1.1,
    fog: "#2c2a28", fogDensity: 0.032, ambient: 0.22, water: 0, waterColor: "#000000",
    props: ["car", "barrier", "drum", "cone", "pipe"], entities: ["hound", "crawler", "mannequin"],
    boss: "Grinjack the Tollkeeper", bossColor: "#f2a43a", gem: "#ffb648",
  },
  {
    id: "pool", name: "Poolrooms", blurb: "White tiles, warm still water and light from nowhere.", band: "drip", root: 50,
    wall: "#eef6f8", wall2: "#cfe6ec", wallPat: 2, trim: "#5ab8d8", floor: "#e6f2f4", floor2: "#b8dce6", floorPat: 2,
    ceil: "#f4fbfc", ceilPat: 2, height: 3.6, lamp: "#e6fbff", lampEvery: 2, lampOn: 0.95, flicker: 0.05, bright: 1.2,
    fog: "#a8dce6", fogDensity: 0.022, ambient: 0.55, water: 0.18, waterColor: "#4ac8e8",
    props: ["ladder", "float", "lounger", "plant"], entities: ["moth", "balloon", "mannequin"],
    boss: "Grinjack the Lifeguard", bossColor: "#4ad0f0", gem: "#7af0ff",
  },
  {
    id: "play", name: "Playplace", blurb: "Padded walls, ball pits and slides. The music box is still playing.", band: "toybox", root: 52,
    wall: "#e8463c", wall2: "#2e7ce8", wallPat: 3, trim: "#ffd23a", floor: "#3fb860", floor2: "#2a9448", floorPat: 3,
    ceil: "#f6e6c8", ceilPat: 2, height: 3.4, lamp: "#fff0dc", lampEvery: 2, lampOn: 0.9, flicker: 0.15, bright: 1.1,
    fog: "#6a3a5a", fogDensity: 0.026, ambient: 0.4, water: 0, waterColor: "#000000",
    props: ["ballpit", "slide", "blocks", "balloons", "gift"], entities: ["balloon", "hound", "crawler"],
    boss: "Grinjack the Toymaker", bossColor: "#ff4a6a", gem: "#ff7ad0",
  },
  {
    id: "office", name: "Office Maze", blurb: "Cubicles forever. The printers still print.", band: "office", root: 43,
    wall: "#b8b0a0", wall2: "#8a9298", wallPat: 5, trim: "#5a6470", floor: "#6a7078", floor2: "#5a6068", floorPat: 0,
    ceil: "#e8e8e0", ceilPat: 0, height: 3.0, lamp: "#f0f6ff", lampEvery: 2, lampOn: 0.8, flicker: 0.3, bright: 1.0,
    fog: "#3a4048", fogDensity: 0.03, ambient: 0.28, water: 0, waterColor: "#000000",
    props: ["desk", "cubicle", "printer", "chair", "plant", "cabinet", "cooler"], entities: ["mannequin", "hound", "moth"],
    boss: "Grinjack the Manager", bossColor: "#6a8ab8", gem: "#8ac8ff",
  },
  {
    id: "party", name: "Red Party Rooms", blurb: "Balloons, cake and a party nobody came to.", band: "party", root: 48,
    wall: "#b8283a", wall2: "#d84a58", wallPat: 0, trim: "#ffd23a", floor: "#5a2a3a", floor2: "#7a3a4a", floorPat: 6,
    ceil: "#8a1e2e", ceilPat: 2, height: 3.2, lamp: "#ffc8a8", lampEvery: 2, lampOn: 0.8, flicker: 0.4, bright: 1.0,
    fog: "#3a0a14", fogDensity: 0.034, ambient: 0.24, water: 0, waterColor: "#000000",
    props: ["balloons", "cake", "gift", "chair", "tv"], entities: ["balloon", "smiler", "hound"],
    boss: "Grinjack the Party Host", bossColor: "#ff3a5a", gem: "#ff5a7a",
  },
  {
    id: "sewer", name: "Flooded Sewer", blurb: "Brick tunnels, ankle-deep water and a drip in the dark.", band: "sewer", root: 38,
    wall: "#5a6a48", wall2: "#48563a", wallPat: 4, trim: "#2a3428", floor: "#3a4434", floor2: "#2a3228", floorPat: 4,
    ceil: "#3a4434", ceilPat: 1, height: 3.3, lamp: "#c8ff9a", lampEvery: 3, lampOn: 0.7, flicker: 0.45, bright: 0.95,
    fog: "#141c10", fogDensity: 0.04, ambient: 0.16, water: 0.25, waterColor: "#3a6a3a",
    props: ["pipe", "grate", "drum", "drip"], entities: ["crawler", "moth", "smiler"],
    boss: "Grinjack the Drain Dweller", bossColor: "#8ac84a", gem: "#b0ff5a",
  },
  {
    id: "hotel", name: "Endless Hotel", blurb: "Room after room down a carpet that never ends.", band: "lounge", root: 46,
    wall: "#7a4a30", wall2: "#a8784a", wallPat: 5, trim: "#e8c070", floor: "#8a2a2a", floor2: "#c89a3a", floorPat: 5,
    ceil: "#e8dcc4", ceilPat: 2, height: 3.2, lamp: "#ffd8a0", lampEvery: 2, lampOn: 0.85, flicker: 0.2, bright: 1.0,
    fog: "#2a160c", fogDensity: 0.03, ambient: 0.26, water: 0, waterColor: "#000000",
    props: ["door", "luggage", "lamp", "sofa", "plant", "cart"], entities: ["mannequin", "smiler", "hound"],
    boss: "Grinjack the Night Porter", bossColor: "#c8903a", gem: "#ffc84a",
  },
  {
    id: "arcade", name: "Neon Arcade", blurb: "Cabinets glow in the dark and the high scores are all yours.", band: "synth", root: 41,
    wall: "#2a2052", wall2: "#362a6e", wallPat: 6, trim: "#ff3ab0", floor: "#1e1840", floor2: "#3a2a74", floorPat: 6,
    ceil: "#181030", ceilPat: 1, height: 3.4, lamp: "#c88aff", lampEvery: 3, lampOn: 0.85, flicker: 0.3, bright: 1.05,
    fog: "#100a24", fogDensity: 0.028, ambient: 0.3, water: 0, waterColor: "#000000",
    props: ["arcade", "claw", "prize", "bench", "vending"], entities: ["smiler", "moth", "balloon"],
    boss: "Grinjack the High Scorer", bossColor: "#b04aff", gem: "#3af0ff",
  },
  {
    id: "mall", name: "Frozen Mall", blurb: "A shut mall under snow light. The escalators still run.", band: "chime", root: 53,
    wall: "#dfe6ee", wall2: "#b8c8d8", wallPat: 2, trim: "#7ab0e8", floor: "#e8eef4", floor2: "#c8d8e8", floorPat: 6,
    ceil: "#f4f8fc", ceilPat: 0, height: 3.8, lamp: "#eaf6ff", lampEvery: 2, lampOn: 0.9, flicker: 0.1, bright: 1.15,
    fog: "#9ab4cc", fogDensity: 0.026, ambient: 0.5, water: 0, waterColor: "#000000",
    props: ["planter", "bench", "cart", "vending", "plant", "crystal"], entities: ["mannequin", "moth", "balloon"],
    boss: "Grinjack the Snow Clerk", bossColor: "#8ad0ff", gem: "#c8f4ff",
  },
  {
    id: "ward", name: "Hospital Wing", blurb: "Pale green halls, empty beds and lights that won't stay on.", band: "ward", root: 44,
    wall: "#a8c8b0", wall2: "#8ab09a", wallPat: 2, trim: "#4a7a64", floor: "#c8d4cc", floor2: "#9ab0a4", floorPat: 2,
    ceil: "#dce8e0", ceilPat: 0, height: 3.0, lamp: "#e4fff0", lampEvery: 2, lampOn: 0.65, flicker: 0.6, bright: 0.95,
    fog: "#1a2a22", fogDensity: 0.036, ambient: 0.18, water: 0, waterColor: "#000000",
    props: ["bed", "curtain", "cabinet", "chair", "cart"], entities: ["crawler", "mannequin", "smiler"],
    boss: "Grinjack the Night Doctor", bossColor: "#6ad8a0", gem: "#7affb8",
  },
  {
    id: "void", name: "The Void", blurb: "Black floors, glowing seams and nothing past the light.", band: "void", root: 36,
    wall: "#0c0c14", wall2: "#14142a", wallPat: 7, trim: "#7a6aff", floor: "#08080e", floor2: "#3a2aa8", floorPat: 7,
    ceil: "#000000", ceilPat: 3, height: 4.2, lamp: "#9a8aff", lampEvery: 3, lampOn: 0.6, flicker: 0.5, bright: 0.85,
    fog: "#020208", fogDensity: 0.042, ambient: 0.1, water: 0, waterColor: "#000000",
    props: ["monolith", "crystal"], entities: ["smiler", "crawler", "moth", "mannequin"],
    boss: "Grinjack Unwound", bossColor: "#8a6aff", gem: "#c8b0ff",
  },
];
export const levelAt = (i: number) => LEVELS[((i % LEVELS.length) + LEVELS.length) % LEVELS.length];
