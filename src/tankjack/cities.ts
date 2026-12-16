// Tankjack City's twelve cities. Each has its own skyline style, palette, trees, street furniture, edge of the world
// (sea, mesas, snowy peaks, jungle hills, a far skyline), weather, crew (the rival gang, with its colours and boss
// war machine), music style and named districts where the heists play out. Every city also has an army depot full
// of tanks, a chop-shop garage and a paint shop. Light is worked out per time of day (day, sunset, night, dawn,
// storm) and tinted by the city.
export type Style = "glass" | "neon" | "deco" | "adobe" | "snow" | "brick" | "dock" | "mega" | "blossom" | "tropic" | "storm" | "future";
export type Mood = "day" | "sunset" | "night" | "dawn" | "storm";
export type Weather = "clear" | "rain" | "snow" | "dust";
export type TreeKind = "round" | "pine" | "palm" | "blossom" | "cactus" | "jungle" | "autumn" | "neon";
export type Edge = "sea" | "mesa" | "peaks" | "hills" | "skyline";
export type Band = "boombap" | "synthwave" | "reggaeton" | "desert" | "epic" | "funk" | "garage" | "trap" | "koto" | "dancehall" | "phonk" | "cyber";
export type BossKind = "juggernaut" | "gunship" | "ironclad" | "monster" | "megatank";
export type Landmark = "cranes" | "billboards" | "wheel" | "mesas" | "dome" | "clock" | "stacks" | "spire" | "pagoda" | "falls" | "lighthouse" | "ring";

export interface City {
  id: string; name: string; blurb: string;
  gang: string; gangA: string; gangB: string; leader: string; boss: BossKind; bossName: string;
  style: Style; walls: string[]; trim: string; roof: string; glass: string; win: string;
  road: string; walk: string; grass: string; plaza: string;
  tree: TreeKind; edge: Edge; water: string; moods: Mood[]; weather: Weather; hue: string;
  band: Band; bpm: number; root: number; landmark: Landmark; height: [number, number]; neon: number; parks: number;
  districts: string[]; traffic: string[];
}

export const CITIES: City[] = [
  {
    id: "sunvale", name: "Sunvale Bay", blurb: "Pastel hotels, palm boulevards and a big wheel on the bay",
    gang: "Gold Tooth Crew", gangA: "#ffc21a", gangB: "#7a1aff", leader: "Goldie Vance", boss: "juggernaut", bossName: "Goldie's Juggernaut",
    style: "deco", walls: ["#ffd6c2", "#b8eadf", "#fff2cf", "#cfdcff", "#ffc9a8", "#f2d2ff"], trim: "#ffffff", roof: "#e89a8a", glass: "#3aa8c8", win: "#fff0c0",
    road: "#46464e", walk: "#efe0c8", grass: "#62c46a", plaza: "#f4e4c4",
    tree: "palm", edge: "sea", water: "#16a6c8", moods: ["day", "day", "sunset", "night", "dawn"], weather: "clear", hue: "#ffb8a0",
    band: "boombap", bpm: 92, root: 50, landmark: "wheel", height: [10, 46], neon: 0.45, parks: 0.13,
    districts: ["Palm Boulevard", "Wheel Pier", "Coconut Plaza", "Marina Row", "Hotel Strip", "Lifeguard Point"], traffic: ["convert", "hatch", "taxi", "van", "icecream", "sedan"],
  },
  {
    id: "ironside", name: "Fort Ironside", blurb: "An army town of brick barracks, rail yards and smokestacks",
    gang: "Steel Wolves", gangA: "#5a6a3a", gangB: "#ff5a1a", leader: "Major Wolfram", boss: "megatank", bossName: "Wolfram's Mega Tank",
    style: "brick", walls: ["#9a5a42", "#b8784e", "#7a4a3a", "#cdb48c", "#6a6052"], trim: "#e8dcc0", roof: "#4a3a32", glass: "#4a5a66", win: "#ffc878",
    road: "#3f3d3a", walk: "#aea08a", grass: "#7a9a4e", plaza: "#c2b294",
    tree: "autumn", edge: "hills", water: "#3a6a7a", moods: ["day", "dawn", "sunset", "night", "storm"], weather: "clear", hue: "#e8c890",
    band: "epic", bpm: 120, root: 45, landmark: "stacks", height: [9, 30], neon: 0.12, parks: 0.1,
    districts: ["Parade Ground", "Rail Yard", "Barracks Row", "Foundry Lane", "Supply Depot", "Watchtower Hill"], traffic: ["pickup", "suv", "truck", "hatch", "sedan"],
  },
  {
    id: "mirage", name: "Neon Mirage", blurb: "A casino strip of a thousand signs that never sleeps",
    gang: "Velvet Aces", gangA: "#ff2a8a", gangB: "#2ae8ff", leader: "Lady Aces", boss: "gunship", bossName: "Lady Aces' Gunship",
    style: "neon", walls: ["#2c2442", "#3c2e56", "#1e2a3c", "#4a3050", "#2a384c"], trim: "#ff4ab0", roof: "#16141e", glass: "#3a2a6a", win: "#ff7ad8",
    road: "#222330", walk: "#484858", grass: "#2a5a4a", plaza: "#3a3848",
    tree: "neon", edge: "skyline", water: "#1a2050", moods: ["night", "night", "sunset", "night", "storm"], weather: "clear", hue: "#d070ff",
    band: "synthwave", bpm: 104, root: 45, landmark: "billboards", height: [16, 74], neon: 1, parks: 0.06,
    districts: ["Jackpot Avenue", "Dice Square", "Starlight Strip", "Chapel Lane", "High Roller Plaza", "Showgirl Bridge"], traffic: ["sedan", "taxi", "convert", "hatch", "van"],
  },
  {
    id: "dustbowl", name: "Dustbowl Junction", blurb: "A desert railway town between red rock towers",
    gang: "Rattlesnake Riders", gangA: "#d89a4a", gangB: "#2a1a10", leader: "Snake Morgan", boss: "monster", bossName: "Snake's Monster Rig",
    style: "adobe", walls: ["#d89e76", "#ecc49a", "#c4805e", "#f2d4aa", "#b47656"], trim: "#7a4a30", roof: "#a86848", glass: "#4a6a8a", win: "#ffd090",
    road: "#5a4e44", walk: "#dcc4a0", grass: "#aaa250", plaza: "#e2caa2",
    tree: "cactus", edge: "mesa", water: "#3a8ab0", moods: ["day", "sunset", "dawn", "night", "sunset"], weather: "dust", hue: "#ffb070",
    band: "desert", bpm: 96, root: 48, landmark: "mesas", height: [7, 26], neon: 0.3, parks: 0.09,
    districts: ["Water Tower", "Saloon Street", "Canyon Gate", "Old Depot", "Cactus Flats", "Sunset Ridge"], traffic: ["pickup", "hatch", "van", "suv", "truck"],
  },
  {
    id: "glacier", name: "Glacier Point", blurb: "Snowy avenues, pine parks and an ice dome under the peaks",
    gang: "Ice Breakers", gangA: "#8ae0ff", gangB: "#1a2a5a", leader: "Frost Halvard", boss: "juggernaut", bossName: "Halvard's Plow Juggernaut",
    style: "snow", walls: ["#c46a58", "#ece6dc", "#6a8aa8", "#d8b088", "#a6b8ca"], trim: "#ffffff", roof: "#f4f8ff", glass: "#7aa0c8", win: "#ffd890",
    road: "#4a5058", walk: "#e8eef4", grass: "#e8f0f8", plaza: "#dfe8f0",
    tree: "pine", edge: "peaks", water: "#5a8ab0", moods: ["day", "dawn", "night", "sunset", "day"], weather: "snow", hue: "#c8e4ff",
    band: "epic", bpm: 128, root: 47, landmark: "dome", height: [12, 52], neon: 0.25, parks: 0.16,
    districts: ["Ice Dome", "Pine Square", "Ski Lift Row", "Frozen Canal", "Sled Hill", "Summit Station"], traffic: ["suv", "hatch", "sedan", "bus", "van", "pickup"],
  },
  {
    id: "copper", name: "Copperline Docks", blurb: "Container mazes, cranes and freighters at the quay",
    gang: "Rust Kings", gangA: "#ff9a1a", gangB: "#26262a", leader: "Captain Rusk", boss: "ironclad", bossName: "Rusk's Ironclad",
    style: "dock", walls: ["#7a6a5a", "#8a8a8a", "#5a6a70", "#a07050", "#6a7a6a"], trim: "#c8a050", roof: "#3a3a3a", glass: "#5a6a6a", win: "#ffb860",
    road: "#3a3a3a", walk: "#8a8478", grass: "#6a7a48", plaza: "#9a9282",
    tree: "round", edge: "sea", water: "#2a5a6a", moods: ["sunset", "day", "storm", "night", "dawn"], weather: "rain", hue: "#ffa060",
    band: "garage", bpm: 132, root: 43, landmark: "cranes", height: [8, 30], neon: 0.1, parks: 0.04,
    districts: ["Container Maze", "Dry Dock", "Freighter Quay", "Rail Spur", "Fuel Farm", "Customs Gate"], traffic: ["truck", "pickup", "van", "hatch", "sedan"],
  },
  {
    id: "sakura", name: "Sakura Terrace", blurb: "Pagoda roofs, lantern streets and pink blossom avenues",
    gang: "Lantern Clan", gangA: "#ff5aa8", gangB: "#241430", leader: "Madam Hoshi", boss: "gunship", bossName: "Hoshi's Lantern Gunship",
    style: "blossom", walls: ["#f4e8dc", "#c84a3a", "#e8d8c0", "#3a3a48", "#d8a890"], trim: "#c83a2a", roof: "#3a3a4a", glass: "#5a6a8a", win: "#ffd8a0",
    road: "#403e44", walk: "#d8ccc0", grass: "#78b866", plaza: "#e8dcd0",
    tree: "blossom", edge: "hills", water: "#3a8ab8", moods: ["day", "dawn", "sunset", "night", "day"], weather: "clear", hue: "#ffc0e0",
    band: "koto", bpm: 112, root: 50, landmark: "pagoda", height: [10, 48], neon: 0.45, parks: 0.16,
    districts: ["Lantern Gate", "Koi Garden", "Tea Street", "Shrine Hill", "Silk Market", "Moon Bridge"], traffic: ["hatch", "taxi", "sedan", "van", "pod"],
  },
  {
    id: "monsoon", name: "Monsoon Market", blurb: "A rainy river port of tin roofs under jungle hills",
    gang: "Croc Brothers", gangA: "#5aff4a", gangB: "#3a2a1a", leader: "Big Croc", boss: "monster", bossName: "Big Croc's Swamp Rig",
    style: "tropic", walls: ["#e8d8a8", "#a8d8a0", "#f0b890", "#88c8c0", "#d8e8c8"], trim: "#5a8a4a", roof: "#a84a2a", glass: "#4a8a8a", win: "#fff0b0",
    road: "#45463e", walk: "#c8c0a0", grass: "#3a9a3a", plaza: "#c8c8a8",
    tree: "jungle", edge: "hills", water: "#3a8a7a", moods: ["day", "storm", "sunset", "dawn", "night"], weather: "rain", hue: "#a8f0a0",
    band: "dancehall", bpm: 100, root: 51, landmark: "falls", height: [8, 30], neon: 0.2, parks: 0.2,
    districts: ["River Wharf", "Spice Bazaar", "Rope Bridge", "Tin Roof Town", "Mango Docks", "Waterfall Park"], traffic: ["pickup", "hatch", "van", "suv", "taxi"],
  },
  {
    id: "crown", name: "Crown Central", blurb: "Mega-towers and sky bridges that scrape the clouds",
    gang: "Black Crowns", gangA: "#1a1a24", gangB: "#ffd23a", leader: "Mr. Regent", boss: "gunship", bossName: "Regent's Sky Fortress",
    style: "mega", walls: ["#9aa8b8", "#c8d0dc", "#6a7888", "#e0e4ea", "#8890a0"], trim: "#ffffff", roof: "#3a4250", glass: "#4a78a8", win: "#fff0c0",
    road: "#34383f", walk: "#b0b4ba", grass: "#58a060", plaza: "#d0d0d0",
    tree: "round", edge: "skyline", water: "#2a6aa0", moods: ["sunset", "day", "night", "dawn", "day"], weather: "clear", hue: "#ffd0a0",
    band: "trap", bpm: 140, root: 49, landmark: "spire", height: [40, 170], neon: 0.35, parks: 0.1,
    districts: ["Crown Plaza", "Sky Bridge", "Bank Row", "Penthouse Hill", "Grand Atrium", "Helipad Park"], traffic: ["sedan", "taxi", "suv", "convert", "bus"],
  },
  {
    id: "thunder", name: "Thunderhead Port", blurb: "Lightning over a dark harbour and its lighthouse",
    gang: "Storm Jackals", gangA: "#3a9aff", gangB: "#ffe04a", leader: "Jackal Reyes", boss: "ironclad", bossName: "Reyes' Storm Ironclad",
    style: "storm", walls: ["#5a6470", "#7a8490", "#4a5260", "#8a8e96", "#3e4652"], trim: "#c8d0d8", roof: "#2a3038", glass: "#3a5068", win: "#ffe8b0",
    road: "#2c3036", walk: "#6a7078", grass: "#4a6a50", plaza: "#7a7e84",
    tree: "pine", edge: "sea", water: "#1e3848", moods: ["storm", "night", "storm", "dawn", "storm"], weather: "rain", hue: "#8aa8d0",
    band: "phonk", bpm: 136, root: 44, landmark: "lighthouse", height: [14, 64], neon: 0.3, parks: 0.08,
    districts: ["Breakwater", "Lighthouse Road", "Gale Street", "Fish Market", "Thunder Pier", "Cliff Watch"], traffic: ["suv", "sedan", "van", "truck", "pickup"],
  },
  {
    id: "maple", name: "Maple Hollow", blurb: "Brick lanes, autumn maples and a grand clock tower",
    gang: "Tick Tock Mob", gangA: "#c8902a", gangB: "#4a1a10", leader: "The Clockmaker", boss: "megatank", bossName: "Clockmaker's Siege Tank",
    style: "brick", walls: ["#a85a40", "#c8784a", "#8a4a38", "#d8b890", "#6a5a50"], trim: "#f0e4cc", roof: "#5a3a30", glass: "#4a5a6a", win: "#ffc878",
    road: "#4a4440", walk: "#b8a890", grass: "#7aa050", plaza: "#c8b498",
    tree: "autumn", edge: "hills", water: "#3a6a80", moods: ["day", "sunset", "dawn", "night", "storm"], weather: "clear", hue: "#ffc890",
    band: "funk", bpm: 108, root: 46, landmark: "clock", height: [10, 34], neon: 0.2, parks: 0.15,
    districts: ["Clock Square", "Market Lanes", "Cathedral Steps", "Mill Row", "Riverside", "Bell Hill"], traffic: ["hatch", "taxi", "sedan", "van", "bus"],
  },
  {
    id: "nova", name: "Nova Prime", blurb: "Hover lanes and holograms in a city of tomorrow",
    gang: "Zero Circuit", gangA: "#00f0ff", gangB: "#ff2a5a", leader: "Overlord Zero", boss: "megatank", bossName: "Zero's Plasma Titan Tank",
    style: "future", walls: ["#e8eef8", "#c8d4e8", "#2a3048", "#f4f6fa", "#8a9ab8"], trim: "#00e8ff", roof: "#1a2030", glass: "#2a4a8a", win: "#7af0ff",
    road: "#262a36", walk: "#a8b4c8", grass: "#3ac8a0", plaza: "#d8e0ec",
    tree: "neon", edge: "skyline", water: "#1a3a8a", moods: ["night", "day", "sunset", "night", "dawn"], weather: "clear", hue: "#7ae8ff",
    band: "cyber", bpm: 148, root: 46, landmark: "ring", height: [30, 140], neon: 0.9, parks: 0.1,
    districts: ["Core Plaza", "Mag-Lev Hub", "Data Gardens", "Holo Strip", "Quantum Tower", "Sky Dock"], traffic: ["pod", "sedan", "taxi", "bus", "convert"],
  },
];
export const STAGES_PER_CITY = 100;
export const DESIGNED_STAGES = CITIES.length * STAGES_PER_CITY;

export interface Light {
  sky: [string, string, string]; sun: string; sunI: number; sunEl: number; sunAz: number; hemi: [string, string]; hemiI: number; amb: number;
  fog: string; fogK: number; exposure: number; night: number; stars: number; mood: Mood;
}
const BASE: Record<Mood, Omit<Light, "mood">> = {
  day: { sky: ["#2a6ed0", "#74b0ee", "#dcecff"], sun: "#fff0d6", sunI: 2.8, sunEl: 0.9, sunAz: 0.8, hemi: ["#d6eaff", "#6a5a48"], hemiI: 1.05, amb: 0.22, fog: "#d2e4f4", fogK: 1, exposure: 1.02, night: 0, stars: 0 },
  sunset: { sky: ["#2a3474", "#e0708a", "#ffc278"], sun: "#ffa868", sunI: 2.4, sunEl: 0.2, sunAz: 2.3, hemi: ["#ffc8a0", "#4a3040"], hemiI: 0.9, amb: 0.2, fog: "#f0a68e", fogK: 0.9, exposure: 1.05, night: 0.45, stars: 0.1 },
  night: { sky: ["#04061a", "#0e1842", "#2a2c5e"], sun: "#9ab0ff", sunI: 0.75, sunEl: 0.85, sunAz: -0.6, hemi: ["#5a6aa8", "#141420"], hemiI: 0.62, amb: 0.17, fog: "#161c3a", fogK: 0.85, exposure: 1.2, night: 1, stars: 1 },
  dawn: { sky: ["#3a5aa0", "#cca0cc", "#ffd8b0"], sun: "#ffd0a0", sunI: 2.0, sunEl: 0.28, sunAz: -2.0, hemi: ["#e8d0e8", "#4a4048"], hemiI: 0.95, amb: 0.2, fog: "#ecc8c6", fogK: 0.95, exposure: 1.04, night: 0.25, stars: 0.2 },
  storm: { sky: ["#161e2a", "#2c3846", "#46525e"], sun: "#b8c8d8", sunI: 0.75, sunEl: 0.9, sunAz: 0.4, hemi: ["#8a9aae", "#20242a"], hemiI: 0.78, amb: 0.2, fog: "#3a4654", fogK: 0.72, exposure: 1.12, night: 0.7, stars: 0 },
};
function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t), g = Math.round(((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t), bl = Math.round((pa & 255) * (1 - t) + (pb & 255) * t);
  return "#" + ((r << 16) | (g << 8) | bl).toString(16).padStart(6, "0");
}
export function lightFor(c: City, mood: Mood): Light {
  const b = BASE[mood], k = mood === "night" ? 0.18 : 0.22;
  return { ...b, mood, sky: [b.sky[0], mix(b.sky[1], c.hue, k), mix(b.sky[2], c.hue, k * 1.2)], fog: mix(b.fog, c.hue, k), hemi: [mix(b.hemi[0], c.hue, 0.15), b.hemi[1]] };
}
export const MOOD_NAME: Record<Mood, string> = { day: "Day", sunset: "Sunset", night: "Night", dawn: "Dawn", storm: "Storm" };
