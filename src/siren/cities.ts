// Siren Strike's twelve cities. Each has its own skyline style, palette, trees, street furniture, edge of the world
// (sea, mesas, snowy peaks, jungle hills, a far skyline), weather, gang (with its colours and boss vehicle), music
// style and named districts where the missions play out. Light is worked out per time of day (day, sunset, night,
// dawn, storm) and tinted by the city.
export type Style = "glass" | "neon" | "deco" | "adobe" | "snow" | "brick" | "dock" | "mega" | "blossom" | "tropic" | "storm" | "future";
export type Mood = "day" | "sunset" | "night" | "dawn" | "storm";
export type Weather = "clear" | "rain" | "snow" | "dust";
export type TreeKind = "round" | "pine" | "palm" | "blossom" | "cactus" | "jungle" | "autumn" | "neon";
export type Edge = "sea" | "mesa" | "peaks" | "hills" | "skyline";
export type Band = "dnb" | "synthwave" | "latin" | "western" | "orchestral" | "funk" | "industrial" | "trap" | "eastern" | "tropical" | "dubstep" | "cyber";
export type BossKind = "juggernaut" | "gunship" | "ironclad" | "monster";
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
    id: "harbor", name: "Harborview", blurb: "Glass towers, ferries and cranes on the bay",
    gang: "Mako Crew", gangA: "#16b8a8", gangB: "#ff7a2a", leader: "Big Mako", boss: "juggernaut", bossName: "Mako's Juggernaut",
    style: "glass", walls: ["#8fa8c0", "#b8c6d4", "#6f8aa6", "#d8dfe6", "#5c7894"], trim: "#e8eef4", roof: "#4a5866", glass: "#5a86b8", win: "#ffe0a0",
    road: "#3a3f48", walk: "#a8adb4", grass: "#5aa860", plaza: "#c8c2b6",
    tree: "round", edge: "sea", water: "#2a78b0", moods: ["day", "day", "sunset", "night", "dawn"], weather: "clear", hue: "#8ec8ff",
    band: "dnb", bpm: 172, root: 50, landmark: "cranes", height: [18, 90], neon: 0.15, parks: 0.12,
    districts: ["Ferry Terminal", "Glass Quarter", "Bayfront Mall", "Pier Nine", "Union Station", "Lighthouse Point"], traffic: ["hatch", "sedan", "taxi", "van", "bus"],
  },
  {
    id: "neon", name: "Neon Row", blurb: "Rain-slick streets under a thousand signs",
    gang: "Viper Syndicate", gangA: "#ff2a9a", gangB: "#2affea", leader: "The Viper Queen", boss: "gunship", bossName: "Viper Queen's Gunship",
    style: "neon", walls: ["#2a2440", "#3a2e52", "#1e2838", "#46304a", "#28364a"], trim: "#ff4ab0", roof: "#16141e", glass: "#3a2a6a", win: "#ff7ad8",
    road: "#23242c", walk: "#4a4a58", grass: "#2a5a48", plaza: "#3a3848",
    tree: "neon", edge: "skyline", water: "#1a2050", moods: ["night", "night", "night", "storm", "sunset"], weather: "rain", hue: "#d070ff",
    band: "synthwave", bpm: 108, root: 45, landmark: "billboards", height: [16, 70], neon: 1, parks: 0.06,
    districts: ["Arcade Alley", "Noodle Market", "Hologram Square", "Club Strip", "Lantern Bridge", "Signal Tower"], traffic: ["sedan", "taxi", "hatch", "van"],
  },
  {
    id: "coast", name: "Palm Coast", blurb: "Pastel deco hotels, palms and a pink sunset",
    gang: "Barracudas", gangA: "#ff5a6a", gangB: "#ffd23a", leader: "Captain Barracuda", boss: "monster", bossName: "Barracuda Monster Rig",
    style: "deco", walls: ["#ffc8d8", "#a8e8e0", "#fff0c8", "#c8d8ff", "#ffd8b0", "#e8c8ff"], trim: "#ffffff", roof: "#f0a8b8", glass: "#3ab0c8", win: "#fff0c0",
    road: "#4a4a52", walk: "#efe2cc", grass: "#6ac86a", plaza: "#f4e6c8",
    tree: "palm", edge: "sea", water: "#1aa8c8", moods: ["sunset", "day", "sunset", "night", "day"], weather: "clear", hue: "#ffa8c8",
    band: "latin", bpm: 118, root: 52, landmark: "wheel", height: [10, 42], neon: 0.55, parks: 0.14,
    districts: ["Ocean Drive", "Flamingo Park", "Sunset Pier", "Coral Plaza", "Marina", "Boardwalk"], traffic: ["convert", "hatch", "taxi", "van", "icecream"],
  },
  {
    id: "mesa", name: "Red Mesa", blurb: "A desert boomtown between red rock towers",
    gang: "Dust Riders", gangA: "#d8a050", gangB: "#3a2a20", leader: "The Dust King", boss: "ironclad", bossName: "Dust King's Ironclad",
    style: "adobe", walls: ["#d8a078", "#e8c098", "#c88060", "#f0d0a8", "#b87858"], trim: "#7a4a30", roof: "#a86848", glass: "#4a6a8a", win: "#ffd090",
    road: "#5a4e46", walk: "#d8c0a0", grass: "#a8a050", plaza: "#e0c8a0",
    tree: "cactus", edge: "mesa", water: "#3a8ab0", moods: ["day", "sunset", "dawn", "night", "sunset"], weather: "dust", hue: "#ffb878",
    band: "western", bpm: 128, root: 48, landmark: "mesas", height: [7, 26], neon: 0.3, parks: 0.1,
    districts: ["Railhead", "Silver Saloon Row", "Canyon Gate", "Old Mission", "Dry Wash", "Mesa Lookout"], traffic: ["pickup", "hatch", "van", "sedan"],
  },
  {
    id: "frost", name: "Frostgate", blurb: "Snowy avenues, pine parks and an ice dome",
    gang: "Frost Fangs", gangA: "#8ad8ff", gangB: "#2a3a6a", leader: "Frost Fang", boss: "juggernaut", bossName: "Frost Fang's Plow Juggernaut",
    style: "snow", walls: ["#c86a5a", "#e8e4dc", "#6a8aa8", "#d8b088", "#a8b8c8"], trim: "#ffffff", roof: "#f4f8ff", glass: "#7aa0c8", win: "#ffd890",
    road: "#4a5058", walk: "#e8eef4", grass: "#e8f0f8", plaza: "#dfe8f0",
    tree: "pine", edge: "peaks", water: "#5a8ab0", moods: ["day", "dawn", "night", "sunset", "day"], weather: "snow", hue: "#c8e4ff",
    band: "orchestral", bpm: 132, root: 47, landmark: "dome", height: [12, 54], neon: 0.25, parks: 0.16,
    districts: ["Ice Dome", "Pine Square", "Chalet Row", "Frozen Canal", "Sled Hill", "North Station"], traffic: ["suv", "hatch", "sedan", "bus", "van"],
  },
  {
    id: "old", name: "Old Quarter", blurb: "Brick lanes, autumn trees and a clock tower",
    gang: "Clockwork Gang", gangA: "#c8902a", gangB: "#5a2a1a", leader: "The Clockmaker", boss: "gunship", bossName: "Clockmaker's Gunship",
    style: "brick", walls: ["#a85a40", "#c8784a", "#8a4a38", "#d8b890", "#6a5a50"], trim: "#f0e4cc", roof: "#5a3a30", glass: "#4a5a6a", win: "#ffc878",
    road: "#4a4440", walk: "#b8a890", grass: "#7aa050", plaza: "#c8b498",
    tree: "autumn", edge: "hills", water: "#3a6a80", moods: ["day", "sunset", "dawn", "night", "storm"], weather: "clear", hue: "#ffc890",
    band: "funk", bpm: 104, root: 46, landmark: "clock", height: [10, 34], neon: 0.2, parks: 0.14,
    districts: ["Clock Square", "Market Lanes", "Cathedral Steps", "Tannery Row", "Riverside Mill", "Bell Hill"], traffic: ["hatch", "taxi", "sedan", "van", "bus"],
  },
  {
    id: "docks", name: "Rustwater Docks", blurb: "Containers, cranes and smoking stacks",
    gang: "Iron Mags", gangA: "#ffb02a", gangB: "#2a2a2a", leader: "Iron Mags", boss: "ironclad", bossName: "Iron Mags' Ironclad",
    style: "dock", walls: ["#7a6a5a", "#8a8a8a", "#5a6a70", "#a07050", "#6a7a6a"], trim: "#c8a050", roof: "#3a3a3a", glass: "#5a6a6a", win: "#ffb860",
    road: "#3a3a3a", walk: "#8a8478", grass: "#6a7a48", plaza: "#9a9282",
    tree: "round", edge: "sea", water: "#2a5a6a", moods: ["sunset", "storm", "day", "night", "dawn"], weather: "rain", hue: "#ffa060",
    band: "industrial", bpm: 124, root: 43, landmark: "stacks", height: [8, 30], neon: 0.1, parks: 0.04,
    districts: ["Container Maze", "Dry Dock", "Smelter Yard", "Rail Spur", "Fuel Depot", "Harbor Gate"], traffic: ["truck", "pickup", "van", "hatch"],
  },
  {
    id: "sky", name: "Skyline Heights", blurb: "Mega-towers that scrape the clouds",
    gang: "Apex Club", gangA: "#ffd700", gangB: "#1a1a2a", leader: "Mr. Apex", boss: "gunship", bossName: "Apex Gunship",
    style: "mega", walls: ["#9aa8b8", "#c8d0dc", "#6a7888", "#e0e4ea", "#8890a0"], trim: "#ffffff", roof: "#3a4250", glass: "#4a78a8", win: "#fff0c0",
    road: "#34383f", walk: "#b0b4ba", grass: "#58a060", plaza: "#d0d0d0",
    tree: "round", edge: "skyline", water: "#2a6aa0", moods: ["sunset", "day", "night", "dawn", "day"], weather: "clear", hue: "#ffd0a0",
    band: "trap", bpm: 142, root: 49, landmark: "spire", height: [40, 170], neon: 0.35, parks: 0.1,
    districts: ["Apex Plaza", "Sky Bridge", "Finance Row", "Penthouse Hill", "Grand Atrium", "Helipad Park"], traffic: ["sedan", "taxi", "suv", "convert", "bus"],
  },
  {
    id: "blossom", name: "Blossom Bay", blurb: "Pagoda roofs and pink blossom avenues",
    gang: "Lotus Ring", gangA: "#ff6ab8", gangB: "#2a1a3a", leader: "Lady Lotus", boss: "monster", bossName: "Lady Lotus' Monster Rig",
    style: "blossom", walls: ["#f4e8dc", "#c84a3a", "#e8d8c0", "#3a3a48", "#d8a890"], trim: "#c83a2a", roof: "#3a3a4a", glass: "#5a6a8a", win: "#ffd8a0",
    road: "#403e44", walk: "#d8ccc0", grass: "#7ab868", plaza: "#e8dcd0",
    tree: "blossom", edge: "hills", water: "#3a8ab8", moods: ["day", "dawn", "sunset", "night", "day"], weather: "clear", hue: "#ffc0e0",
    band: "eastern", bpm: 116, root: 50, landmark: "pagoda", height: [10, 48], neon: 0.45, parks: 0.16,
    districts: ["Lantern Gate", "Koi Garden", "Tea Street", "Shrine Hill", "Silk Market", "Moon Bridge"], traffic: ["hatch", "taxi", "sedan", "van"],
  },
  {
    id: "jungle", name: "Jungle Port", blurb: "A rainy river port under green hills",
    gang: "Grimm Gang", gangA: "#6aff4a", gangB: "#3a2a1a", leader: "Gorilla Grimm", boss: "juggernaut", bossName: "Grimm's Jungle Juggernaut",
    style: "tropic", walls: ["#e8d8a8", "#a8d8a0", "#f0b890", "#88c8c0", "#d8e8c8"], trim: "#5a8a4a", roof: "#a84a2a", glass: "#4a8a8a", win: "#fff0b0",
    road: "#45463e", walk: "#c8c0a0", grass: "#3a9a3a", plaza: "#c8c8a8",
    tree: "jungle", edge: "hills", water: "#3a8a7a", moods: ["day", "storm", "sunset", "dawn", "night"], weather: "rain", hue: "#a8f0a0",
    band: "tropical", bpm: 112, root: 51, landmark: "falls", height: [8, 30], neon: 0.2, parks: 0.2,
    districts: ["River Wharf", "Spice Bazaar", "Vine Bridge", "Tin Roof Town", "Banana Docks", "Waterfall Park"], traffic: ["pickup", "hatch", "van", "suv"],
  },
  {
    id: "storm", name: "Storm Bay", blurb: "Lightning over a dark harbour city",
    gang: "Thunder Jacks", gangA: "#4aa8ff", gangB: "#ffe04a", leader: "Thunder Jack", boss: "ironclad", bossName: "Thunder Jack's Ironclad",
    style: "storm", walls: ["#5a6470", "#7a8490", "#4a5260", "#8a8e96", "#3e4652"], trim: "#c8d0d8", roof: "#2a3038", glass: "#3a5068", win: "#ffe8b0",
    road: "#2c3036", walk: "#6a7078", grass: "#4a6a50", plaza: "#7a7e84",
    tree: "pine", edge: "sea", water: "#1e3848", moods: ["storm", "storm", "night", "storm", "dawn"], weather: "rain", hue: "#8aa8d0",
    band: "dubstep", bpm: 140, root: 44, landmark: "lighthouse", height: [14, 64], neon: 0.3, parks: 0.08,
    districts: ["Breakwater", "Lighthouse Road", "Gale Street", "Salt Market", "Thunder Pier", "Watchtower Hill"], traffic: ["suv", "sedan", "van", "truck"],
  },
  {
    id: "future", name: "Future Core", blurb: "Hover lanes and holograms in the year 2099",
    gang: "Zero Legion", gangA: "#00f0ff", gangB: "#ff2a5a", leader: "Overlord Zero", boss: "gunship", bossName: "Overlord Zero's Sky Titan",
    style: "future", walls: ["#e8eef8", "#c8d4e8", "#2a3048", "#f4f6fa", "#8a9ab8"], trim: "#00e8ff", roof: "#1a2030", glass: "#2a4a8a", win: "#7af0ff",
    road: "#262a36", walk: "#a8b4c8", grass: "#3ac8a0", plaza: "#d8e0ec",
    tree: "neon", edge: "skyline", water: "#1a3a8a", moods: ["night", "day", "sunset", "night", "dawn"], weather: "clear", hue: "#7ae8ff",
    band: "cyber", bpm: 150, root: 46, landmark: "ring", height: [30, 140], neon: 0.9, parks: 0.1,
    districts: ["Core Plaza", "Mag-Lev Hub", "Data Gardens", "Holo Strip", "Quantum Tower", "Sky Dock"], traffic: ["pod", "sedan", "taxi", "bus"],
  },
];
export const STAGES_PER_CITY = 100;
export const DESIGNED_STAGES = CITIES.length * STAGES_PER_CITY;

export interface Light {
  sky: [string, string, string]; sun: string; sunI: number; sunEl: number; sunAz: number; hemi: [string, string]; hemiI: number; amb: number;
  fog: string; fogK: number; exposure: number; night: number; stars: number; mood: Mood;
}
const BASE: Record<Mood, Omit<Light, "mood">> = {
  day: { sky: ["#2f74d0", "#78b2ee", "#d6eaff"], sun: "#fff2dc", sunI: 2.7, sunEl: 0.95, sunAz: 0.7, hemi: ["#d4e8ff", "#6a5a48"], hemiI: 1.05, amb: 0.22, fog: "#cfe2f4", fogK: 1, exposure: 1.02, night: 0, stars: 0 },
  sunset: { sky: ["#263878", "#d86a8a", "#ffbe78"], sun: "#ffae6a", sunI: 2.3, sunEl: 0.2, sunAz: 2.2, hemi: ["#ffcaa4", "#4a3040"], hemiI: 0.9, amb: 0.2, fog: "#eea48e", fogK: 0.9, exposure: 1.05, night: 0.45, stars: 0.1 },
  night: { sky: ["#04061a", "#0e1840", "#2a2c5c"], sun: "#9ab0ff", sunI: 0.75, sunEl: 0.85, sunAz: -0.6, hemi: ["#5a6aa8", "#141420"], hemiI: 0.6, amb: 0.16, fog: "#161c3a", fogK: 0.85, exposure: 1.18, night: 1, stars: 1 },
  dawn: { sky: ["#3a5aa0", "#c8a0cc", "#ffd8b0"], sun: "#ffd2a0", sunI: 2.0, sunEl: 0.28, sunAz: -2.0, hemi: ["#e8d0e8", "#4a4048"], hemiI: 0.95, amb: 0.2, fog: "#e8c8c8", fogK: 0.95, exposure: 1.04, night: 0.25, stars: 0.2 },
  storm: { sky: ["#161e2a", "#2c3846", "#46525e"], sun: "#b8c8d8", sunI: 0.7, sunEl: 0.9, sunAz: 0.4, hemi: ["#8a9aae", "#20242a"], hemiI: 0.75, amb: 0.2, fog: "#3a4654", fogK: 0.7, exposure: 1.12, night: 0.7, stars: 0 },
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
