// Cliffhanger Coach: the twelve regions the road runs through, one per stage in turn. Each has its own land and sky
// colours, the shape of its roadside (rock walls, sea cliffs, gentle hills, flat towns), its trees, rocks and buildings,
// the big landmarks on the horizon, its towns at the stops, its riders, traffic, animals, weather, guard rails, boss
// and band. The moods (day, golden hour, sunset, night, dawn, overcast, rain, snow, fog) relight any region.
export type RegionId = "coast" | "pines" | "canyon" | "maple" | "sakura" | "jungle" | "fjord" | "metro" | "lava" | "lavender" | "clouds" | "dunes";
export type Band = "surf" | "alpine" | "banjo" | "folk" | "lofi" | "marimba" | "celtic" | "citypop" | "rock" | "bossa" | "dream" | "chip";
export type PropKind =
  | "pine" | "pineSnow" | "palm" | "maple" | "sakura" | "broadleaf" | "cactus" | "birch" | "bush" | "flowers" | "lavender" | "deadTree" | "crystal" | "puffTree" | "cypress"
  | "rock" | "boulder" | "iceRock"
  | "house" | "chalet" | "barn" | "windmill" | "lighthouse" | "lantern" | "hut" | "tower" | "neonSign" | "dome" | "antenna" | "haybale" | "sailboat" | "iceberg" | "lampPost" | "shrine";
export type FarKind = "peaks" | "snowpeaks" | "mesas" | "hills" | "volcano" | "skyline" | "floating" | "dunes" | "stacks" | "glaciers" | "spires" | "terraces";
export type CarKind = "hatch" | "sedan" | "van" | "truck" | "tractor" | "camper" | "pickup" | "sports" | "jeep" | "taxi" | "hover" | "tuk";
export type AnimalKind = "sheep" | "cow" | "deer" | "penguin" | "goat";
export type RailKind = "steel" | "wood" | "stone" | "neon" | "rope";
export type BossKind = "rig" | "gyro" | "dozer" | "monster" | "blimp" | "walker";
export type Mood = "day" | "golden" | "sunset" | "night" | "dawn" | "overcast" | "rain" | "snow" | "fog";
export type Floor = "sea" | "lava" | "cloud" | "dry";

export interface Region {
  id: RegionId; name: string; blurb: string; band: Band; bpm: number; root: number;
  sky: [string, string, string]; // zenith, middle, horizon (daytime)
  grass: string; grass2: string; rock: string; rock2: string; sand: string; snow: string | null; snowLine: number; dirt: string;
  floor: Floor; water: [string, string]; // deep, shallow (the sea, lava or the cloud sea)
  /** how often each roadside shape turns up: rock wall, cliff drop, rolling slope */
  sides: { wall: number; drop: number; slope: number };
  wallH: [number, number]; hill: number; roadY: [number, number];
  props: readonly (readonly [PropKind, number])[]; density: number; landmark: PropKind; town: PropKind; townAlt: PropKind;
  far: FarKind; farColor: string; farColor2: string;
  riders: readonly number[]; traffic: readonly CarKind[]; animals: readonly AnimalKind[]; rail: RailKind; boss: BossKind;
  moods: readonly Mood[]; asphalt: string; line: string; houseColors: readonly string[]; roofColors: readonly string[];
}

export const REGIONS: readonly Region[] = [
  {
    id: "coast", name: "Coral Coast", blurb: "Sea cliffs, lighthouses and white harbour towns over a turquoise sea", band: "surf", bpm: 124, root: 52,
    sky: ["#3f8fe8", "#7dbdf5", "#d6eefc"], grass: "#6cc24a", grass2: "#9bd65a", rock: "#a8805a", rock2: "#7c5a3e", sand: "#f2dca2", snow: null, snowLine: 999, dirt: "#b89a6a",
    floor: "sea", water: ["#1a7fc4", "#3fd6d0"], sides: { wall: 0.45, drop: 0.4, slope: 0.15 }, wallH: [18, 48], hill: 9, roadY: [26, 70],
    props: [["palm", 3], ["bush", 3], ["rock", 2], ["flowers", 2], ["cypress", 1], ["boulder", 1]], density: 0.8, landmark: "lighthouse", town: "house", townAlt: "sailboat",
    far: "stacks", farColor: "#8fb6c8", farColor2: "#5d8fa8", riders: [0, 1, 0, 10, 2, 12], traffic: ["hatch", "sedan", "camper", "van", "sports", "taxi"], animals: ["goat"], rail: "steel", boss: "rig",
    moods: ["day", "day", "golden", "sunset", "dawn", "overcast"], asphalt: "#3a3f4a", line: "#ffd34a", houseColors: ["#f6f1e6", "#ffffff", "#f3e3c8", "#e6f1f7"], roofColors: ["#d8643a", "#2f7fd0", "#e08a3a", "#3a9ad8"],
  },
  {
    id: "pines", name: "Pine Ridge", blurb: "Snowy peaks, pine forests, waterfalls and wooden chalets", band: "alpine", bpm: 116, root: 55,
    sky: ["#2f6fd0", "#86b6ee", "#e4f0fb"], grass: "#4f9a46", grass2: "#77b45a", rock: "#8a8f98", rock2: "#5e636c", sand: "#c9c2a8", snow: "#f4f8ff", snowLine: 95, dirt: "#7b6a55",
    floor: "dry", water: ["#2d6f9a", "#5ab0d0"], sides: { wall: 0.5, drop: 0.3, slope: 0.2 }, wallH: [22, 60], hill: 14, roadY: [40, 130],
    props: [["pineSnow", 4], ["pine", 4], ["rock", 2], ["boulder", 1], ["birch", 1]], density: 1.1, landmark: "chalet", town: "chalet", townAlt: "house",
    far: "snowpeaks", farColor: "#9eb0c8", farColor2: "#6f86a6", riders: [3, 11, 3, 9, 7, 13], traffic: ["hatch", "jeep", "camper", "truck", "van", "pickup"], animals: ["cow", "goat", "deer"], rail: "steel", boss: "dozer",
    moods: ["day", "day", "snow", "dawn", "golden", "fog"], asphalt: "#363b45", line: "#ffffff", houseColors: ["#8a5a34", "#9a6a3e", "#f2ead8", "#b07a48"], roofColors: ["#5a3a2a", "#b23a2a", "#3a3a40", "#6a4a32"],
  },
  {
    id: "canyon", name: "Sunset Canyon", blurb: "Red mesas, stone arches, cactus flats and hot-air balloons", band: "banjo", bpm: 128, root: 50,
    sky: ["#3a7ad8", "#8ab8ea", "#f4dcb8"], grass: "#c79a5a", grass2: "#d8b06a", rock: "#c4643a", rock2: "#8f3f26", sand: "#e8c08a", snow: null, snowLine: 999, dirt: "#b8784a",
    floor: "dry", water: ["#3a7ab0", "#6ab0c8"], sides: { wall: 0.45, drop: 0.35, slope: 0.2 }, wallH: [16, 44], hill: 8, roadY: [20, 60],
    props: [["cactus", 4], ["rock", 3], ["boulder", 2], ["bush", 1]], density: 0.55, landmark: "windmill", town: "house", townAlt: "barn",
    far: "mesas", farColor: "#d08a5a", farColor2: "#a85a3a", riders: [6, 0, 6, 13, 8, 4], traffic: ["pickup", "truck", "camper", "jeep", "sedan", "sports"], animals: ["cow", "goat"], rail: "wood", boss: "monster",
    moods: ["day", "golden", "sunset", "sunset", "night", "dawn"], asphalt: "#40383a", line: "#ffd34a", houseColors: ["#e8b888", "#d8a070", "#f0c898", "#c88a5a"], roofColors: ["#a84a2a", "#8a3a22", "#c06a3a", "#6a4a3a"],
  },
  {
    id: "maple", name: "Maple Valley", blurb: "Autumn woods, red barns, windmills and a winding river", band: "folk", bpm: 112, root: 53,
    sky: ["#4a86d8", "#9cc2ec", "#f0e8d8"], grass: "#8aa83e", grass2: "#b8b04a", rock: "#8a7a6a", rock2: "#5e5248", sand: "#d8c08a", snow: null, snowLine: 999, dirt: "#8a6a48",
    floor: "sea", water: ["#2a6a8a", "#4aa0b0"], sides: { wall: 0.3, drop: 0.25, slope: 0.45 }, wallH: [12, 34], hill: 12, roadY: [18, 60],
    props: [["maple", 5], ["birch", 2], ["bush", 2], ["haybale", 1], ["rock", 1], ["pine", 1]], density: 1.15, landmark: "barn", town: "house", townAlt: "windmill",
    far: "hills", farColor: "#b08a5a", farColor2: "#8a6a48", riders: [13, 11, 7, 3, 12, 2], traffic: ["tractor", "pickup", "hatch", "van", "sedan", "truck"], animals: ["sheep", "cow", "deer"], rail: "wood", boss: "rig",
    moods: ["day", "golden", "golden", "sunset", "overcast", "rain", "fog"], asphalt: "#3a3c44", line: "#ffffff", houseColors: ["#f2e6d0", "#d8c8a8", "#e8d8b8", "#c8b898"], roofColors: ["#8a2a22", "#5a3a2a", "#3a4a5a", "#7a5a3a"],
  },
  {
    id: "sakura", name: "Sakura Hills", blurb: "Cherry blossoms, terraced hills, stone lanterns and tea houses", band: "lofi", bpm: 92, root: 57,
    sky: ["#5a8ee0", "#a8c8f0", "#fbe4ec"], grass: "#7ab85a", grass2: "#a8cc6a", rock: "#8a8890", rock2: "#5e5c66", sand: "#e8d8b8", snow: null, snowLine: 999, dirt: "#9a7a5a",
    floor: "sea", water: ["#2a7aa8", "#58c0c8"], sides: { wall: 0.35, drop: 0.3, slope: 0.35 }, wallH: [14, 38], hill: 10, roadY: [22, 64],
    props: [["sakura", 5], ["pine", 1], ["bush", 2], ["lantern", 1], ["rock", 1], ["flowers", 1]], density: 1.0, landmark: "shrine", town: "house", townAlt: "lantern",
    far: "terraces", farColor: "#9ab0a0", farColor2: "#6a8a7a", riders: [12, 7, 11, 2, 9, 15], traffic: ["hatch", "tuk", "van", "taxi", "sedan", "sports"], animals: ["deer"], rail: "stone", boss: "gyro",
    moods: ["day", "day", "golden", "dawn", "sunset", "rain", "night"], asphalt: "#3a3a46", line: "#ffffff", houseColors: ["#f4ead8", "#e8dcc4", "#f8f0e4", "#d8c8b0"], roofColors: ["#3a3a48", "#5a2a2a", "#2a3a4a", "#4a3a3a"],
  },
  {
    id: "jungle", name: "Jungle Falls", blurb: "Giant waterfalls, rope bridges, stilt huts and lost ruins", band: "marimba", bpm: 118, root: 54,
    sky: ["#3a8ad0", "#8ac4e8", "#e0f4e8"], grass: "#3f9a3a", grass2: "#6ab84a", rock: "#6a7a5a", rock2: "#4a5a40", sand: "#d8c890", snow: null, snowLine: 999, dirt: "#6a5a3a",
    floor: "sea", water: ["#1a6a6a", "#3ab8a0"], sides: { wall: 0.45, drop: 0.35, slope: 0.2 }, wallH: [18, 50], hill: 12, roadY: [24, 70],
    props: [["broadleaf", 5], ["palm", 3], ["bush", 4], ["rock", 1], ["flowers", 1]], density: 1.35, landmark: "hut", town: "hut", townAlt: "house",
    far: "peaks", farColor: "#5a8a6a", farColor2: "#3a6a4a", riders: [8, 0, 8, 1, 4, 13], traffic: ["jeep", "tuk", "pickup", "truck", "van", "camper"], animals: ["goat", "deer"], rail: "rope", boss: "gyro",
    moods: ["day", "day", "rain", "golden", "fog", "dawn"], asphalt: "#3c3a3a", line: "#ffd34a", houseColors: ["#b08a5a", "#c89a68", "#9a7a4a", "#d8b078"], roofColors: ["#c8a858", "#a88a48", "#8a7a3a", "#d8b868"],
  },
  {
    id: "fjord", name: "Glacier Fjord", blurb: "Icebergs, red fishing cabins, glaciers and the northern lights", band: "celtic", bpm: 108, root: 50,
    sky: ["#2a5ab8", "#7aa6e0", "#dceaf6"], grass: "#5a8a5a", grass2: "#7aa06a", rock: "#7a8494", rock2: "#525a68", sand: "#c8c4b8", snow: "#f6faff", snowLine: 60, dirt: "#6a6458",
    floor: "sea", water: ["#1a4a7a", "#3a8aa8"], sides: { wall: 0.45, drop: 0.45, slope: 0.1 }, wallH: [22, 60], hill: 12, roadY: [22, 66],
    props: [["pineSnow", 4], ["birch", 2], ["iceRock", 2], ["rock", 2], ["boulder", 1]], density: 0.85, landmark: "lighthouse", town: "house", townAlt: "iceberg",
    far: "glaciers", farColor: "#b8c8dc", farColor2: "#8aa0bc", riders: [3, 11, 3, 9, 13, 5], traffic: ["jeep", "camper", "truck", "pickup", "hatch", "van"], animals: ["penguin", "deer"], rail: "steel", boss: "dozer",
    moods: ["day", "overcast", "snow", "night", "dawn", "fog"], asphalt: "#363a44", line: "#ffffff", houseColors: ["#b8322a", "#c84a32", "#f2e8d8", "#2a5a8a"], roofColors: ["#2a2a30", "#3a3a40", "#4a4a50", "#2a3a3a"],
  },
  {
    id: "metro", name: "Neon Metro", blurb: "Glass towers, elevated ramps, billboards and a city that never sleeps", band: "citypop", bpm: 120, root: 56,
    sky: ["#2a4ab0", "#7a8ee0", "#f0d8f0"], grass: "#5a9a5a", grass2: "#7ab06a", rock: "#7a7e8a", rock2: "#545862", sand: "#b8b4a8", snow: null, snowLine: 999, dirt: "#6a6a6a",
    floor: "sea", water: ["#1a3a6a", "#3a6aa0"], sides: { wall: 0.3, drop: 0.25, slope: 0.45 }, wallH: [10, 28], hill: 4, roadY: [14, 40],
    props: [["tower", 5], ["lampPost", 2], ["puffTree", 2], ["neonSign", 1], ["bush", 1]], density: 0.9, landmark: "neonSign", town: "tower", townAlt: "house",
    far: "skyline", farColor: "#5a6a9a", farColor2: "#3a4a7a", riders: [9, 10, 4, 15, 7, 2], traffic: ["taxi", "sedan", "sports", "hover", "van", "hatch"], animals: [], rail: "neon", boss: "monster",
    moods: ["night", "night", "sunset", "day", "rain", "dawn"], asphalt: "#30323c", line: "#ffffff", houseColors: ["#c8d0e0", "#a8b4cc", "#e0e4ec", "#8a94b0"], roofColors: ["#3a3e4a", "#2a2e3a", "#4a4e5a", "#5a5e6a"],
  },
  {
    id: "lava", name: "Lava Peaks", blurb: "Smoking volcanoes, rivers of lava, black rock and glowing crystals", band: "rock", bpm: 140, root: 48,
    sky: ["#4a3a6a", "#a86a6a", "#f0a878"], grass: "#5a4a40", grass2: "#6a5a48", rock: "#3a3436", rock2: "#26222a", sand: "#7a6450", snow: null, snowLine: 999, dirt: "#4a3a32",
    floor: "lava", water: ["#ff4a10", "#ffb030"], sides: { wall: 0.45, drop: 0.4, slope: 0.15 }, wallH: [18, 52], hill: 10, roadY: [22, 64],
    props: [["deadTree", 3], ["boulder", 3], ["rock", 3], ["crystal", 2]], density: 0.6, landmark: "antenna", town: "hut", townAlt: "dome",
    far: "volcano", farColor: "#5a4048", farColor2: "#3a2a32", riders: [8, 5, 4, 3, 9, 6], traffic: ["truck", "jeep", "pickup", "hover", "camper", "van"], animals: [], rail: "stone", boss: "walker",
    moods: ["sunset", "night", "overcast", "dawn", "golden", "fog"], asphalt: "#2c2a2e", line: "#ffb030", houseColors: ["#5a5054", "#6a5a5a", "#4a4448", "#7a6a64"], roofColors: ["#2a2428", "#3a2a2a", "#5a3a2a", "#2a2a2e"],
  },
  {
    id: "lavender", name: "Lavender Fields", blurb: "Purple fields, olive groves, stone villas and windmills at golden hour", band: "bossa", bpm: 104, root: 58,
    sky: ["#4a7ad8", "#9abcee", "#f8e4d8"], grass: "#8ab05a", grass2: "#a8bc6a", rock: "#b0a088", rock2: "#867a66", sand: "#e8d8b0", snow: null, snowLine: 999, dirt: "#a88a60",
    floor: "dry", water: ["#3a7ab0", "#6ab8d0"], sides: { wall: 0.25, drop: 0.2, slope: 0.55 }, wallH: [10, 28], hill: 10, roadY: [18, 50],
    props: [["lavender", 6], ["puffTree", 2], ["cypress", 2], ["haybale", 1], ["bush", 1]], density: 1.2, landmark: "windmill", town: "house", townAlt: "windmill",
    far: "hills", farColor: "#a898b8", farColor2: "#7a6a98", riders: [7, 12, 0, 2, 11, 14], traffic: ["hatch", "sports", "tractor", "van", "camper", "sedan"], animals: ["sheep", "goat"], rail: "stone", boss: "gyro",
    moods: ["golden", "golden", "day", "sunset", "dawn"], asphalt: "#3c3a44", line: "#ffffff", houseColors: ["#f2e0c0", "#e8d0a8", "#f8ecd4", "#e0c8a0"], roofColors: ["#c8643a", "#b0583a", "#d87a4a", "#a84a2a"],
  },
  {
    id: "clouds", name: "Cloud Isles", blurb: "Floating islands, sky bridges, crystal trees and airships over a sea of clouds", band: "dream", bpm: 100, root: 60,
    sky: ["#5a7ae8", "#a8b8f4", "#fde8f4"], grass: "#7ad06a", grass2: "#a8e07a", rock: "#a898c0", rock2: "#7a6a98", sand: "#f0e0f0", snow: null, snowLine: 999, dirt: "#a888b0",
    floor: "cloud", water: ["#f4f0ff", "#ffffff"], sides: { wall: 0.25, drop: 0.55, slope: 0.2 }, wallH: [10, 30], hill: 8, roadY: [30, 70],
    props: [["puffTree", 4], ["crystal", 2], ["flowers", 3], ["rock", 1], ["sakura", 1]], density: 0.9, landmark: "lighthouse", town: "house", townAlt: "windmill",
    far: "floating", farColor: "#b8a8e0", farColor2: "#8a7ac8", riders: [15, 14, 12, 5, 7, 0], traffic: ["hover", "sports", "hatch", "camper", "tuk", "van"], animals: ["sheep"], rail: "rope", boss: "blimp",
    moods: ["day", "golden", "dawn", "sunset", "night"], asphalt: "#3e3a52", line: "#ffd3f0", houseColors: ["#f8e8f4", "#e8f0ff", "#fff4e0", "#f0e0ff"], roofColors: ["#8a6ad8", "#d86aa8", "#5a9ae0", "#e08a5a"],
  },
  {
    id: "dunes", name: "Starport Dunes", blurb: "Golden dunes, glass domes, radar dishes and rockets on the launch pads", band: "chip", bpm: 132, root: 51,
    sky: ["#3a5ac8", "#8aa4e4", "#f8e0c0"], grass: "#d8b070", grass2: "#e8c080", rock: "#c89058", rock2: "#9a6a40", sand: "#f0d098", snow: null, snowLine: 999, dirt: "#c09060",
    floor: "dry", water: ["#3a7ab0", "#6ab8d0"], sides: { wall: 0.3, drop: 0.3, slope: 0.4 }, wallH: [10, 30], hill: 14, roadY: [16, 50],
    props: [["crystal", 3], ["dome", 2], ["antenna", 2], ["rock", 2], ["cactus", 1]], density: 0.5, landmark: "antenna", town: "dome", townAlt: "tower",
    far: "spires", farColor: "#c8a078", farColor2: "#a07850", riders: [5, 9, 5, 10, 4, 15], traffic: ["hover", "jeep", "truck", "sports", "pickup", "camper"], animals: [], rail: "neon", boss: "walker",
    moods: ["day", "sunset", "night", "golden", "dawn"], asphalt: "#3a3640", line: "#5af0ff", houseColors: ["#e8e8f0", "#d8dce8", "#f0f0f4", "#c8ccd8"], roofColors: ["#5ad8ff", "#ff8a4a", "#8a8ad8", "#ffd34a"],
  },
];
export const REGION_COUNT = REGIONS.length;
export const regionOf = (id: RegionId) => REGIONS.find((r) => r.id === id) ?? REGIONS[0];

/** the riders' looks: hat / hair, eyes and outfit colours; the region picks which ones wait at its stops */
export interface RiderType { name: string; hat: number; pack: boolean; scarf: boolean; grip: number; fare: number; top: readonly string[]; bottom: readonly string[]; hatColor: readonly string[] }
export const RIDER_TYPES: readonly RiderType[] = [
  { name: "Tourist", hat: 1, pack: false, scarf: false, grip: 1, fare: 1, top: ["#ff6a8a", "#ffb03a", "#3ad8c8", "#8a6aff"], bottom: ["#f2e6c8", "#3a6ad8", "#ffffff"], hatColor: ["#f4e0a0", "#ffffff", "#ffd0e0"] },
  { name: "Surfer", hat: 2, pack: false, scarf: false, grip: 1.05, fare: 1, top: ["#3ad8ff", "#ffd23a", "#ff7a3a"], bottom: ["#2a5ad8", "#ff4a6a", "#2ab88a"], hatColor: ["#f8d878", "#d89a48", "#3a2a1a"] },
  { name: "Chef", hat: 3, pack: false, scarf: true, grip: 0.9, fare: 1.2, top: ["#ffffff"], bottom: ["#2a2a34", "#3a3a48"], hatColor: ["#ffffff"] },
  { name: "Hiker", hat: 4, pack: true, scarf: false, grip: 1.15, fare: 1, top: ["#ff5a3a", "#3aa85a", "#3a7ad8", "#ffb03a"], bottom: ["#5a4a3a", "#3a3a48"], hatColor: ["#d83a3a", "#3a5ad8", "#ffd23a"] },
  { name: "Rocker", hat: 5, pack: false, scarf: false, grip: 1.1, fare: 1.1, top: ["#2a2a30", "#5a2a6a"], bottom: ["#2a2a3a", "#3a3a4a"], hatColor: ["#ff3a8a", "#3affd8", "#ffd23a"] },
  { name: "Astronaut", hat: 6, pack: true, scarf: false, grip: 1.2, fare: 1.4, top: ["#f2f4f8"], bottom: ["#e0e4ec"], hatColor: ["#ffffff"] },
  { name: "Cowpoke", hat: 7, pack: false, scarf: true, grip: 1.1, fare: 1, top: ["#c84a3a", "#3a6ab0", "#e8c890"], bottom: ["#3a4a7a", "#5a4a3a"], hatColor: ["#8a5a32", "#c89a5a", "#2a2a2a"] },
  { name: "Painter", hat: 8, pack: false, scarf: true, grip: 0.95, fare: 1.1, top: ["#f4ecdc", "#3a3a48", "#d85a6a"], bottom: ["#2a2a3a", "#4a3a5a"], hatColor: ["#d83a4a", "#2a2a3a", "#3a5ad8"] },
  { name: "Explorer", hat: 9, pack: true, scarf: true, grip: 1.15, fare: 1.1, top: ["#c8b080", "#a89060"], bottom: ["#7a6a4a", "#5a4a32"], hatColor: ["#e8d8a8"] },
  { name: "Office", hat: 0, pack: false, scarf: false, grip: 0.9, fare: 1.3, top: ["#3a4a6a", "#2a2a34", "#5a5a6a"], bottom: ["#2a2a34", "#3a3a48"], hatColor: ["#2a1a12", "#5a3a22", "#1a1a1a"] },
  { name: "Skater", hat: 10, pack: true, scarf: false, grip: 1.05, fare: 1, top: ["#ff4a4a", "#3ad8ff", "#ffd23a", "#2ad88a"], bottom: ["#3a3a48", "#5a6a8a"], hatColor: ["#ff3a3a", "#2a2a34", "#3a6aff"] },
  { name: "Knitter", hat: 11, pack: false, scarf: true, grip: 0.8, fare: 1.4, top: ["#c86aa8", "#8a6ad8", "#d88a5a"], bottom: ["#5a4a6a", "#3a3a5a"], hatColor: ["#e8e8f0", "#c8c8d0"] },
  { name: "Florist", hat: 12, pack: false, scarf: false, grip: 1, fare: 1.1, top: ["#ffd0e0", "#f8f0a0", "#c8f0c8"], bottom: ["#ffffff", "#e0c8ff"], hatColor: ["#ff8ab0", "#ffd23a"] },
  { name: "Farmer", hat: 13, pack: false, scarf: true, grip: 1.15, fare: 0.9, top: ["#3a6ad8", "#d83a3a", "#5a8a3a"], bottom: ["#3a5aa8", "#5a4a3a"], hatColor: ["#f0d488"] },
  { name: "Royal", hat: 14, pack: false, scarf: true, grip: 0.75, fare: 2.2, top: ["#8a3ad8", "#d83a5a"], bottom: ["#f4ecdc", "#2a2a3a"], hatColor: ["#ffd23a"] },
  { name: "Party Bunny", hat: 15, pack: false, scarf: false, grip: 0.9, fare: 1.3, top: ["#ff8ad8", "#8ad8ff", "#ffd23a"], bottom: ["#ffffff", "#ff8ad8"], hatColor: ["#ffffff", "#ffd0f0"] },
];
export const SKIN = ["#f8d4b8", "#e8b890", "#c88a5a", "#a86a48", "#7a4a32", "#f0c8a0"] as const;

/** a light set: sun direction and colour, sky, fog, exposure and the night glow for a region in a mood */
export interface Light {
  sunEl: number; sunAz: number; sun: string; sunI: number; hemiSky: string; hemiGround: string; hemiI: number;
  sky: [string, string, string]; fog: string; fogNear: number; fogFar: number; exposure: number; night: number; stars: number; rain: number; snow: number;
}
const mixHex = (a: string, b: string, t: number) => {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t), g = Math.round(((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t), bl = Math.round((pa & 255) * (1 - t) + (pb & 255) * t);
  return "#" + ((r << 16) | (g << 8) | bl).toString(16).padStart(6, "0");
};
export { mixHex };
export function lightFor(r: Region, m: Mood): Light {
  const [z, mid, hz] = r.sky;
  switch (m) {
    case "golden": return { sunEl: 0.32, sunAz: 0.9, sun: "#ffd8a0", sunI: 2.6, hemiSky: mixHex(mid, "#ffe0b0", 0.4), hemiGround: "#6a5a40", hemiI: 1.05, sky: [mixHex(z, "#5a7ad0", 0.3), mixHex(mid, "#ffc890", 0.45), mixHex(hz, "#ffd8a0", 0.6)], fog: mixHex(hz, "#ffd8a8", 0.55), fogNear: 160, fogFar: 900, exposure: 1.05, night: 0, stars: 0, rain: 0, snow: 0 };
    case "sunset": return { sunEl: 0.16, sunAz: 1.1, sun: "#ffa060", sunI: 2.3, hemiSky: "#d898b4", hemiGround: "#5e4848", hemiI: 1.12, sky: ["#3a3a8a", "#d86a7a", "#ffb070"], fog: "#e89a80", fogNear: 140, fogFar: 820, exposure: 1.0, night: 0.25, stars: 0.15, rain: 0, snow: 0 };
    case "night": return { sunEl: 0.55, sunAz: -0.6, sun: "#8aa8ff", sunI: 0.75, hemiSky: "#3a4a8a", hemiGround: "#1a1a2a", hemiI: 0.75, sky: ["#060a20", "#14204a", "#2a3a6a"], fog: "#1a2448", fogNear: 110, fogFar: 650, exposure: 1.15, night: 1, stars: 1, rain: 0, snow: 0 };
    case "dawn": return { sunEl: 0.26, sunAz: -1.2, sun: "#ffc8b4", sunI: 2.2, hemiSky: "#b8c0ec", hemiGround: "#6a6478", hemiI: 1.25, sky: ["#4a5ab0", "#c8a0c8", "#ffd0b8"], fog: "#e0c0c8", fogNear: 130, fogFar: 760, exposure: 1.05, night: 0.15, stars: 0.2, rain: 0, snow: 0 };
    case "overcast": return { sunEl: 0.9, sunAz: 0.4, sun: "#e8ecf4", sunI: 1.2, hemiSky: "#c8d0dc", hemiGround: "#5a5a60", hemiI: 1.25, sky: ["#8a94a8", "#b0b8c8", "#d8dce4"], fog: "#c8ccd4", fogNear: 110, fogFar: 640, exposure: 1.05, night: 0, stars: 0, rain: 0, snow: 0 };
    case "rain": return { sunEl: 0.9, sunAz: 0.4, sun: "#c8d0e0", sunI: 0.95, hemiSky: "#8a96aa", hemiGround: "#3a3c44", hemiI: 1.15, sky: ["#4a5468", "#6a7488", "#8a94a4"], fog: "#7a8494", fogNear: 70, fogFar: 460, exposure: 1.1, night: 0.35, stars: 0, rain: 1, snow: 0 };
    case "snow": return { sunEl: 0.7, sunAz: 0.3, sun: "#f0f4ff", sunI: 1.4, hemiSky: "#d8e4f4", hemiGround: "#8a90a0", hemiI: 1.3, sky: ["#8aa0c8", "#c0d0e4", "#e8f0f8"], fog: "#dce6f2", fogNear: 70, fogFar: 480, exposure: 1.0, night: 0, stars: 0, rain: 0, snow: 1 };
    case "fog": return { sunEl: 0.6, sunAz: 0.2, sun: "#f4f0e8", sunI: 1.3, hemiSky: "#d8dce0", hemiGround: "#6a6a68", hemiI: 1.3, sky: ["#a8b0bc", "#c8ccd4", "#e0e2e6"], fog: "#d4d8dc", fogNear: 30, fogFar: 300, exposure: 1.05, night: 0, stars: 0, rain: 0, snow: 0 };
    default: return { sunEl: 0.75, sunAz: 0.6, sun: "#fff4e0", sunI: 2.7, hemiSky: mid, hemiGround: "#5a5a48", hemiI: 1.1, sky: [z, mid, hz], fog: hz, fogNear: 180, fogFar: 1000, exposure: 1.0, night: 0, stars: 0, rain: 0, snow: 0 };
  }
}
export const MOOD_NAME: Record<Mood, string> = { day: "Sunny", golden: "Golden hour", sunset: "Sunset", night: "Night", dawn: "Dawn", overcast: "Cloudy", rain: "Rain", snow: "Snow", fog: "Fog" };
