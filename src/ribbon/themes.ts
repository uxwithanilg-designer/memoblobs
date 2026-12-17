// Ribbon Rush: the twelve worlds the tracks run through. Each has its own ground (grass, snow, red rock, sand, basalt,
// cloud tops…), what lies below the ribbon (meadow, sea, lava, a sea of clouds, open space), the track's paint (road,
// kerbs, neon edge, walls and pillars), the scenery, the skyline on the horizon, the big landmarks beside the track,
// the weather, the music style, the rival crew and the boss machine. Moods (day, golden hour, sunset, night, dawn,
// overcast, storm, deep space) set the sky, the sun, the fog and the glow.
export type Mood = "day" | "golden" | "sunset" | "night" | "dawn" | "overcast" | "storm" | "space";
export type Floor = "meadow" | "sea" | "lava" | "clouds" | "sand" | "snow" | "space";
export type Far = "hills" | "peaks" | "mesas" | "islands" | "skyline" | "volcano" | "pagodas" | "jungle" | "floating" | "forest" | "dunes" | "planets";
export type PropKind =
  | "oak" | "pine" | "snowpine" | "cactus" | "palm" | "sakura" | "jungle" | "maple" | "birch" | "rock" | "boulder" | "crystal" | "bush" | "flowers"
  | "tower" | "neon" | "windmill" | "turbine" | "house" | "pagoda" | "ruin" | "pyramid" | "basalt" | "dome" | "antenna" | "ice" | "lantern" | "barn" | "obelisk";
export type Landmark = "lighthouse" | "ferris" | "arch" | "dam" | "volcano" | "pagodaTower" | "templeStep" | "skyIsland" | "windfarm" | "pyramidBig" | "planetRing" | "spire" | "castle" | "bridgeRuin";
export type Band = "synthwave" | "house" | "dnb" | "trance" | "chip" | "funk" | "rock" | "techno" | "ambient" | "breaks" | "taiko" | "space";
export type BossKind = "tank" | "gunship" | "walker" | "mech";
export type Weather = "none" | "snow" | "rain" | "ash" | "petals" | "leaves" | "sand" | "sparkle";

export interface Theme {
  id: string; name: string; blurb: string; moods: Mood[];
  grass: string; grass2: string; rock: string; peak: string; sand: string; hills: number; rough: number;
  floor: Floor; water: [string, string]; floorDrop: number;
  road: string; road2: string; kerbA: string; kerbB: string; edge: string; wall: string; under: string; pillar: string;
  props: readonly (readonly [PropKind, number])[]; density: number; far: Far; farColor: string; farColor2: string; landmarks: Landmark[];
  weather: Weather; band: Band; bpm: number; root: number; boss: BossKind; bossName: string; crew: string; crewColors: string[]; tint: string;
}

export const THEMES: Theme[] = [
  {
    id: "meadow", name: "Sunny Meadows", blurb: "Rolling green hills, windmills and a mirror lake", moods: ["day", "golden", "dawn", "sunset"],
    grass: "#6cc24a", grass2: "#3f9a3a", rock: "#8a8f86", peak: "#e8f0e0", sand: "#e8d79a", hills: 46, rough: 0.6,
    floor: "meadow", water: ["#2f86c8", "#6fd0f0"], floorDrop: 0,
    road: "#5b6170", road2: "#666c7c", kerbA: "#ff3b3b", kerbB: "#ffffff", edge: "#ffd23a", wall: "#262a33", under: "#3a404c", pillar: "#d8dde6",
    props: [["oak", 6], ["bush", 4], ["flowers", 3], ["birch", 2], ["rock", 2], ["windmill", 0.4], ["barn", 0.3]], density: 1, far: "hills", farColor: "#5aa86a", farColor2: "#8cc8a0",
    landmarks: ["windfarm", "ferris", "arch"], weather: "none", band: "house", bpm: 124, root: 57, boss: "tank", bossName: "Hay-Baler Juggernaut", crew: "Clover Crew", crewColors: ["#3aff8a", "#ffd23a", "#38c8ff"], tint: "#9fd8ff",
  },
  {
    id: "alpine", name: "Frostpeak Pass", blurb: "Snowy pines, frozen lakes and jagged white peaks", moods: ["day", "dawn", "overcast", "golden"],
    grass: "#eef4fb", grass2: "#c8d6e8", rock: "#6c7686", peak: "#ffffff", sand: "#dfe8f4", hills: 70, rough: 0.9,
    floor: "snow", water: ["#4a7ab0", "#bfe4f8"], floorDrop: 0,
    road: "#4c5466", road2: "#586276", kerbA: "#2a7bff", kerbB: "#ffffff", edge: "#7ae8ff", wall: "#1c2433", under: "#2c3646", pillar: "#e8eef6",
    props: [["snowpine", 8], ["pine", 3], ["rock", 2], ["ice", 1.5], ["house", 0.4]], density: 1.1, far: "peaks", farColor: "#9fb2cc", farColor2: "#dfe8f6",
    landmarks: ["dam", "castle", "arch"], weather: "snow", band: "trance", bpm: 132, root: 54, boss: "walker", bossName: "Avalanche Strider", crew: "Glacier Gang", crewColors: ["#7ae8ff", "#ffffff", "#a07aff"], tint: "#cfe6ff",
  },
  {
    id: "canyon", name: "Redrock Canyon", blurb: "Towering mesas, cacti and a blazing desert sky", moods: ["day", "golden", "sunset"],
    grass: "#d9894a", grass2: "#b8613a", rock: "#a8502e", peak: "#f0b070", sand: "#f0c080", hills: 80, rough: 0.5,
    floor: "sand", water: ["#2a8aa8", "#68c8d8"], floorDrop: 0,
    road: "#5e5450", road2: "#6a605a", kerbA: "#ff7a1a", kerbB: "#fff4e0", edge: "#ff5a2a", wall: "#3a2620", under: "#4a3028", pillar: "#e8c8a8",
    props: [["cactus", 6], ["rock", 4], ["boulder", 2], ["bush", 1.5], ["obelisk", 0.2]], density: 0.8, far: "mesas", farColor: "#c0603a", farColor2: "#e89a6a",
    landmarks: ["arch", "bridgeRuin", "spire"], weather: "sand", band: "rock", bpm: 140, root: 52, boss: "tank", bossName: "Dustdevil Crawler", crew: "Mesa Marauders", crewColors: ["#ff7a1a", "#ffd23a", "#ff3a5a"], tint: "#ffc890",
  },
  {
    id: "coast", name: "Azure Coast", blurb: "Bridges over a turquoise sea, palms and a lighthouse", moods: ["day", "golden", "sunset", "dawn"],
    grass: "#8ad05a", grass2: "#5aa848", rock: "#c8b090", peak: "#f4ecd8", sand: "#f6e2a8", hills: 40, rough: 0.5,
    floor: "sea", water: ["#0a6ab8", "#3ae0e0"], floorDrop: 26,
    road: "#5a6476", road2: "#647084", kerbA: "#ff3a8a", kerbB: "#ffffff", edge: "#3af0ff", wall: "#1e2a3a", under: "#2a3a4e", pillar: "#f4f0e6",
    props: [["palm", 7], ["bush", 3], ["rock", 3], ["house", 0.6], ["flowers", 1]], density: 0.9, far: "islands", farColor: "#4a9a7a", farColor2: "#9ad8c8",
    landmarks: ["lighthouse", "ferris", "arch"], weather: "none", band: "funk", bpm: 116, root: 55, boss: "gunship", bossName: "Tidebreaker Gunship", crew: "Reef Riders", crewColors: ["#3af0ff", "#ff3a8a", "#ffd23a"], tint: "#9ae8ff",
  },
  {
    id: "neon", name: "Neon Megacity", blurb: "Glowing towers, holo signs and rain-slick skyways", moods: ["night", "night", "sunset", "storm"],
    grass: "#2a2f44", grass2: "#1c2034", rock: "#3a3f58", peak: "#5a6080", sand: "#3a3048", hills: 18, rough: 0.3,
    floor: "meadow", water: ["#101830", "#2a3a6a"], floorDrop: 0,
    road: "#262a3a", road2: "#2e3346", kerbA: "#ff2ad0", kerbB: "#2af0ff", edge: "#ff2ad0", wall: "#141828", under: "#1c2034", pillar: "#3a4060",
    props: [["neon", 7], ["tower", 5], ["antenna", 1], ["lantern", 1]], density: 1.3, far: "skyline", farColor: "#1a1e38", farColor2: "#2a2f58",
    landmarks: ["spire", "ferris", "arch"], weather: "rain", band: "synthwave", bpm: 118, root: 53, boss: "mech", bossName: "Gridlock Titan", crew: "Voltage Kings", crewColors: ["#ff2ad0", "#2af0ff", "#b06aff"], tint: "#b06aff",
  },
  {
    id: "volcano", name: "Ember Volcano", blurb: "Black basalt, rivers of lava and an erupting peak", moods: ["sunset", "night", "storm", "golden"],
    grass: "#3a3434", grass2: "#262222", rock: "#4a3a36", peak: "#6a4a3a", sand: "#5a3a2a", hills: 64, rough: 0.9,
    floor: "lava", water: ["#ff4a10", "#ffc020"], floorDrop: 34,
    road: "#3a3638", road2: "#444042", kerbA: "#ff3a10", kerbB: "#ffd23a", edge: "#ff6a1a", wall: "#1a1414", under: "#2a2020", pillar: "#5a4a44",
    props: [["basalt", 6], ["rock", 4], ["boulder", 2], ["crystal", 1.2]], density: 0.8, far: "volcano", farColor: "#2a2020", farColor2: "#4a3030",
    landmarks: ["volcano", "spire", "bridgeRuin"], weather: "ash", band: "dnb", bpm: 172, root: 50, boss: "walker", bossName: "Magma Colossus", crew: "Cinder Syndicate", crewColors: ["#ff6a1a", "#ffd23a", "#ff2a2a"], tint: "#ff8a5a",
  },
  {
    id: "sakura", name: "Blossom Valley", blurb: "Pink cherry trees, pagodas and paper lanterns", moods: ["day", "golden", "dawn", "night"],
    grass: "#9ad070", grass2: "#70b058", rock: "#9a8a90", peak: "#f4e8f0", sand: "#f0dcc0", hills: 50, rough: 0.6,
    floor: "meadow", water: ["#3a7ab8", "#9ae0f0"], floorDrop: 0,
    road: "#5e5a6a", road2: "#6a6678", kerbA: "#ff6aa8", kerbB: "#ffffff", edge: "#ff9ad0", wall: "#2a2230", under: "#3a3040", pillar: "#e8484a",
    props: [["sakura", 8], ["pine", 2], ["lantern", 1.2], ["pagoda", 0.5], ["rock", 1.5], ["flowers", 2]], density: 1, far: "pagodas", farColor: "#8a7aa0", farColor2: "#d8b8d8",
    landmarks: ["pagodaTower", "arch", "castle"], weather: "petals", band: "taiko", bpm: 128, root: 56, boss: "mech", bossName: "Shogun Mech", crew: "Petal Ronin", crewColors: ["#ff6aa8", "#ffffff", "#ffd23a"], tint: "#ffc8e8",
  },
  {
    id: "jungle", name: "Emerald Jungle", blurb: "Giant trees, waterfalls and lost stone temples", moods: ["day", "storm", "golden", "dawn"],
    grass: "#3a9a3a", grass2: "#226a2a", rock: "#6a7a5a", peak: "#9ab88a", sand: "#c8b880", hills: 58, rough: 0.8,
    floor: "sea", water: ["#1a6a5a", "#3ab8a0"], floorDrop: 22,
    road: "#4e5a52", road2: "#58665c", kerbA: "#ffd23a", kerbB: "#1a2a1a", edge: "#9aff3a", wall: "#1a2a1e", under: "#2a3a2e", pillar: "#a8a088",
    props: [["jungle", 8], ["palm", 3], ["bush", 4], ["ruin", 0.6], ["rock", 1.5]], density: 1.3, far: "jungle", farColor: "#2a6a3a", farColor2: "#5a9a6a",
    landmarks: ["templeStep", "bridgeRuin", "arch"], weather: "rain", band: "breaks", bpm: 136, root: 51, boss: "gunship", bossName: "Canopy Hornet", crew: "Vine Vipers", crewColors: ["#9aff3a", "#ffd23a", "#ff7a3a"], tint: "#9affc8",
  },
  {
    id: "skyland", name: "Cloud Kingdom", blurb: "Floating islands high above a sea of clouds", moods: ["day", "golden", "dawn", "sunset"],
    grass: "#7ad86a", grass2: "#4ab05a", rock: "#b0a8c0", peak: "#ffffff", sand: "#f0e8d0", hills: 30, rough: 0.6,
    floor: "clouds", water: ["#c8d8f0", "#ffffff"], floorDrop: 60,
    road: "#5e6a80", road2: "#6a768c", kerbA: "#ffd23a", kerbB: "#ffffff", edge: "#ffffff", wall: "#2a3448", under: "#e8eef8", pillar: "#f8f4ff",
    props: [["oak", 4], ["birch", 3], ["crystal", 1.5], ["bush", 3], ["flowers", 2], ["ruin", 0.4]], density: 0.9, far: "floating", farColor: "#a8b8d8", farColor2: "#e8f0ff",
    landmarks: ["skyIsland", "castle", "windfarm"], weather: "sparkle", band: "ambient", bpm: 122, root: 59, boss: "gunship", bossName: "Stormcloud Dreadnought", crew: "Zephyr Squadron", crewColors: ["#ffffff", "#ffd23a", "#38c8ff"], tint: "#e8f4ff",
  },
  {
    id: "autumn", name: "Amber Woods", blurb: "Orange forests, red barns and golden fields", moods: ["golden", "day", "overcast", "sunset"],
    grass: "#c8a24a", grass2: "#a07a30", rock: "#8a7a6a", peak: "#e8d8b8", sand: "#e0c888", hills: 52, rough: 0.6,
    floor: "meadow", water: ["#3a6a8a", "#7ab0c8"], floorDrop: 0,
    road: "#5a5658", road2: "#666264", kerbA: "#ff5a1a", kerbB: "#ffffff", edge: "#ffb02a", wall: "#2a2220", under: "#3a302c", pillar: "#d8c8b0",
    props: [["maple", 7], ["birch", 3], ["pine", 2], ["barn", 0.5], ["rock", 1.5], ["bush", 2]], density: 1.1, far: "forest", farColor: "#a0602a", farColor2: "#d8a060",
    landmarks: ["windfarm", "dam", "castle"], weather: "leaves", band: "chip", bpm: 138, root: 55, boss: "tank", bossName: "Timber Thresher", crew: "Harvest Hawks", crewColors: ["#ffb02a", "#ff5a1a", "#ffffff"], tint: "#ffd8a0",
  },
  {
    id: "dunes", name: "Golden Dunes", blurb: "Endless dunes, an oasis and ancient pyramids", moods: ["day", "golden", "sunset", "night"],
    grass: "#f0c870", grass2: "#d8a850", rock: "#c89058", peak: "#ffe0a0", sand: "#f8d890", hills: 36, rough: 0.35,
    floor: "sand", water: ["#1a8ab0", "#5ad8d8"], floorDrop: 0,
    road: "#5e5a54", road2: "#6a665e", kerbA: "#3a7aff", kerbB: "#ffffff", edge: "#ffd23a", wall: "#3a2e20", under: "#4a3a28", pillar: "#f0dcb0",
    props: [["palm", 2], ["cactus", 2], ["rock", 3], ["pyramid", 0.4], ["obelisk", 0.6], ["ruin", 0.5]], density: 0.55, far: "dunes", farColor: "#d8a050", farColor2: "#f0c880",
    landmarks: ["pyramidBig", "spire", "arch"], weather: "sand", band: "techno", bpm: 130, root: 50, boss: "walker", bossName: "Sandscorpion Prime", crew: "Mirage Raiders", crewColors: ["#3a7aff", "#ffd23a", "#ff5a3a"], tint: "#ffe0a0",
  },
  {
    id: "cosmic", name: "Starfield Arena", blurb: "A moon base track under ringed planets and nebulae", moods: ["space", "space", "night"],
    grass: "#6a6a7a", grass2: "#4a4a5a", rock: "#5a5a6c", peak: "#a8a8bc", sand: "#7a7a8a", hills: 40, rough: 0.7,
    floor: "space", water: ["#06061a", "#1a1a4a"], floorDrop: 90,
    road: "#2a2e40", road2: "#323650", kerbA: "#7a5aff", kerbB: "#2af0ff", edge: "#2af0ff", wall: "#121628", under: "#1a1e34", pillar: "#8a90b0",
    props: [["crystal", 4], ["dome", 1.2], ["antenna", 1.5], ["rock", 3], ["boulder", 2]], density: 0.7, far: "planets", farColor: "#3a3a5a", farColor2: "#6a6a9a",
    landmarks: ["planetRing", "spire", "dam"], weather: "sparkle", band: "space", bpm: 126, root: 49, boss: "mech", bossName: "Nova Overlord", crew: "Orbit Outlaws", crewColors: ["#2af0ff", "#7a5aff", "#ff3ab0"], tint: "#8a7aff",
  },
];

export const MOOD_NAME: Record<Mood, string> = { day: "Sunny", golden: "Golden hour", sunset: "Sunset", night: "Night", dawn: "Dawn", overcast: "Overcast", storm: "Storm", space: "Deep space" };

export interface Light {
  sky: [string, string, string]; sunEl: number; sunAz: number; sunC: string; sunI: number; hemiSky: string; hemiGround: string; hemiI: number;
  fog: string; fogDensity: number; night: number; clouds: number; stars: number; aurora: number; exposure: number; glow: number;
}
const BASE: Record<Mood, Light> = {
  day: { sky: ["#3a8ae8", "#7ac0f4", "#d8f0ff"], sunEl: 0.95, sunAz: 0.6, sunC: "#fff6e0", sunI: 2.6, hemiSky: "#cfe8ff", hemiGround: "#7a8a6a", hemiI: 1.25, fog: "#c8e4f6", fogDensity: 0.00055, night: 0, clouds: 0.55, stars: 0, aurora: 0, exposure: 1.0, glow: 0.3 },
  golden: { sky: ["#4a7ad0", "#f0b878", "#ffd8a0"], sunEl: 0.32, sunAz: 1.1, sunC: "#ffcf8a", sunI: 2.8, hemiSky: "#ffd8b0", hemiGround: "#7a6450", hemiI: 1.1, fog: "#f2c898", fogDensity: 0.0006, night: 0.05, clouds: 0.5, stars: 0, aurora: 0, exposure: 1.02, glow: 0.45 },
  sunset: { sky: ["#3a3a8a", "#e86a6a", "#ffb070"], sunEl: 0.12, sunAz: 1.3, sunC: "#ff9a5a", sunI: 2.3, hemiSky: "#e8a0b0", hemiGround: "#5a4048", hemiI: 1.05, fog: "#e89a80", fogDensity: 0.00065, night: 0.25, clouds: 0.6, stars: 0.1, aurora: 0, exposure: 1.05, glow: 0.8 },
  night: { sky: ["#060a24", "#141c48", "#2a3266"], sunEl: 0.55, sunAz: -0.6, sunC: "#b8c4ff", sunI: 1.25, hemiSky: "#6a7ac8", hemiGround: "#2a2a40", hemiI: 1.15, fog: "#1a2048", fogDensity: 0.0007, night: 1, clouds: 0.25, stars: 1, aurora: 0.2, exposure: 1.15, glow: 1.6 },
  dawn: { sky: ["#4a5aa8", "#c8a0d0", "#ffd0c0"], sunEl: 0.2, sunAz: -1.2, sunC: "#ffc8a8", sunI: 2.2, hemiSky: "#c0c4f0", hemiGround: "#6a6478", hemiI: 1.25, fog: "#e0c8d8", fogDensity: 0.0006, night: 0.12, clouds: 0.45, stars: 0.15, aurora: 0, exposure: 1.02, glow: 0.5 },
  overcast: { sky: ["#7a8494", "#a8b0bc", "#d0d6dc"], sunEl: 0.7, sunAz: 0.4, sunC: "#e8ecf0", sunI: 1.6, hemiSky: "#d8dce4", hemiGround: "#6a6e70", hemiI: 1.45, fog: "#c4cad2", fogDensity: 0.0008, night: 0.08, clouds: 0.9, stars: 0, aurora: 0, exposure: 1.05, glow: 0.35 },
  storm: { sky: ["#2a3040", "#4a5262", "#6a7282"], sunEl: 0.6, sunAz: 0.2, sunC: "#c8d0e0", sunI: 1.2, hemiSky: "#8a94a8", hemiGround: "#3a3e48", hemiI: 1.2, fog: "#5a6272", fogDensity: 0.0011, night: 0.45, clouds: 1, stars: 0, aurora: 0, exposure: 1.1, glow: 1.0 },
  space: { sky: ["#02020c", "#0a0a24", "#1a1440"], sunEl: 0.4, sunAz: 0.9, sunC: "#e8f0ff", sunI: 2.4, hemiSky: "#7070c0", hemiGround: "#22223a", hemiI: 1.05, fog: "#0e0c26", fogDensity: 0.00035, night: 0.85, clouds: 0, stars: 1.4, aurora: 0.5, exposure: 1.1, glow: 1.4 },
};
const hx = (s: string) => parseInt(s.slice(1), 16);
function mixHex(a: string, b: string, t: number) {
  const A = hx(a), B = hx(b), r = Math.round(((A >> 16) & 255) * (1 - t) + ((B >> 16) & 255) * t), g = Math.round(((A >> 8) & 255) * (1 - t) + ((B >> 8) & 255) * t), bl = Math.round((A & 255) * (1 - t) + (B & 255) * t);
  return `#${((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1)}`;
}
/** the light for a world in a mood: the mood's sky and sun, tinted a little by the world */
export function lightFor(t: Theme, m: Mood): Light {
  const b = BASE[m], k = m === "night" || m === "space" ? 0.22 : 0.14;
  return {
    ...b,
    sky: [mixHex(b.sky[0], t.tint, k * 0.6), mixHex(b.sky[1], t.tint, k), mixHex(b.sky[2], t.tint, k * 1.3)],
    fog: mixHex(b.fog, t.tint, k * 1.2),
    fogDensity: b.fogDensity * (t.weather === "sand" ? 1.35 : t.weather === "snow" || t.weather === "rain" ? 1.2 : t.floor === "clouds" ? 0.8 : 1),
  };
}
export const themeOf = (i: number) => THEMES[((i % THEMES.length) + THEMES.length) % THEMES.length];
