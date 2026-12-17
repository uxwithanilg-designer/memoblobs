// Route Rumble's twelve cities. Each has its own skyline style, palette, trees, street furniture, edge of the world
// (sea, mesas, snowy peaks, jungle hills, a far skyline), weather, road pirate crew (colours, leader and boss war
// machine), its own music and named districts where the bus routes run. Every city has a bus terminal, a central
// station and a bus wash. Light is worked out per time of day (day, sunset, night, dawn, storm) and tinted by the city.
export type Style = "glass" | "neon" | "deco" | "adobe" | "snow" | "brick" | "dock" | "mega" | "blossom" | "tropic" | "storm" | "future";
export type Mood = "day" | "sunset" | "night" | "dawn" | "storm";
export type Weather = "clear" | "rain" | "snow" | "dust";
export type TreeKind = "round" | "pine" | "palm" | "blossom" | "cactus" | "jungle" | "autumn" | "neon";
export type Edge = "sea" | "mesa" | "peaks" | "hills" | "skyline";
export type Band = "citypop" | "bluegrass" | "anthem" | "jpop" | "calypso" | "rockabilly" | "electro" | "skapunk" | "afrobeat" | "surf" | "lofi" | "bossa";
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
    id: "harbor", name: "Bayline Harbor", blurb: "Pastel hotels, palm boulevards and a big wheel on the bay",
    gang: "Gold Hook Pirates", gangA: "#ffc21a", gangB: "#7a1aff", leader: "Goldie Hook", boss: "juggernaut", bossName: "Goldie's Road Juggernaut",
    style: "deco", walls: ["#ffd6c2", "#b8eadf", "#fff2cf", "#cfdcff", "#ffc9a8", "#f2d2ff"], trim: "#ffffff", roof: "#e89a8a", glass: "#3aa8c8", win: "#fff0c0",
    road: "#46464e", walk: "#efe0c8", grass: "#62c46a", plaza: "#f4e4c4",
    tree: "palm", edge: "sea", water: "#16a6c8", moods: ["day", "day", "sunset", "dawn", "night"], weather: "clear", hue: "#ffb8a0",
    band: "citypop", bpm: 104, root: 52, landmark: "wheel", height: [10, 46], neon: 0.4, parks: 0.13,
    districts: ["Palm Terminal", "Wheel Pier", "Coconut Plaza", "Marina Loop", "Hotel Strip", "Lighthouse Stop"], traffic: ["convert", "hatch", "taxi", "van", "icecream", "sedan"],
  },
  {
    id: "redrock", name: "Redrock Canyon", blurb: "A desert railway town between red rock towers",
    gang: "Dust Devils", gangA: "#d89a4a", gangB: "#2a1a10", leader: "Rattler Jo", boss: "monster", bossName: "Rattler's Monster Hauler",
    style: "adobe", walls: ["#d89e76", "#ecc49a", "#c4805e", "#f2d4aa", "#b47656"], trim: "#7a4a30", roof: "#a86848", glass: "#4a6a8a", win: "#ffd090",
    road: "#5a4e44", walk: "#dcc4a0", grass: "#aaa250", plaza: "#e2caa2",
    tree: "cactus", edge: "mesa", water: "#3a8ab0", moods: ["day", "sunset", "dawn", "day", "sunset"], weather: "dust", hue: "#ffb070",
    band: "bluegrass", bpm: 122, root: 50, landmark: "mesas", height: [7, 26], neon: 0.25, parks: 0.09,
    districts: ["Water Tower", "Rodeo Street", "Canyon Gate", "Old Station", "Cactus Flats", "Sunset Ridge"], traffic: ["pickup", "hatch", "van", "suv", "truck"],
  },
  {
    id: "alpine", name: "Alpine Pass", blurb: "Snowy avenues, pine parks and a glass dome under the peaks",
    gang: "Avalanche Gang", gangA: "#8ae0ff", gangB: "#1a2a5a", leader: "Frost Bjorn", boss: "juggernaut", bossName: "Bjorn's Snowplow Juggernaut",
    style: "snow", walls: ["#c46a58", "#ece6dc", "#6a8aa8", "#d8b088", "#a6b8ca"], trim: "#ffffff", roof: "#f4f8ff", glass: "#7aa0c8", win: "#ffd890",
    road: "#4a5058", walk: "#e8eef4", grass: "#e8f0f8", plaza: "#dfe8f0",
    tree: "pine", edge: "peaks", water: "#5a8ab0", moods: ["day", "dawn", "sunset", "day", "night"], weather: "snow", hue: "#c8e4ff",
    band: "anthem", bpm: 126, root: 48, landmark: "dome", height: [12, 52], neon: 0.2, parks: 0.16,
    districts: ["Ski Lift Stop", "Pine Square", "Cable Car Row", "Frozen Canal", "Sled Hill", "Summit Station"], traffic: ["suv", "hatch", "sedan", "van", "pickup"],
  },
  {
    id: "blossom", name: "Blossom Hill", blurb: "Pagoda roofs, lantern streets and pink blossom avenues",
    gang: "Paper Tiger Pirates", gangA: "#ff5aa8", gangB: "#241430", leader: "Madam Kite", boss: "gunship", bossName: "Kite's Lantern Gunship",
    style: "blossom", walls: ["#f4e8dc", "#c84a3a", "#e8d8c0", "#3a3a48", "#d8a890"], trim: "#c83a2a", roof: "#3a3a4a", glass: "#5a6a8a", win: "#ffd8a0",
    road: "#403e44", walk: "#d8ccc0", grass: "#78b866", plaza: "#e8dcd0",
    tree: "blossom", edge: "hills", water: "#3a8ab8", moods: ["day", "dawn", "sunset", "day", "night"], weather: "clear", hue: "#ffc0e0",
    band: "jpop", bpm: 132, root: 53, landmark: "pagoda", height: [10, 48], neon: 0.4, parks: 0.16,
    districts: ["Lantern Gate", "Koi Garden", "Tea Street", "Shrine Hill", "Silk Market", "Moon Bridge"], traffic: ["hatch", "taxi", "sedan", "van", "pod"],
  },
  {
    id: "rivermouth", name: "Rivermouth", blurb: "A rainy river port of tin roofs under jungle hills",
    gang: "Swamp Rats", gangA: "#5aff4a", gangB: "#3a2a1a", leader: "Captain Croaker", boss: "monster", bossName: "Croaker's Swamp Crawler",
    style: "tropic", walls: ["#e8d8a8", "#a8d8a0", "#f0b890", "#88c8c0", "#d8e8c8"], trim: "#5a8a4a", roof: "#a84a2a", glass: "#4a8a8a", win: "#fff0b0",
    road: "#45463e", walk: "#c8c0a0", grass: "#3a9a3a", plaza: "#c8c8a8",
    tree: "jungle", edge: "hills", water: "#3a8a7a", moods: ["day", "storm", "sunset", "dawn", "night"], weather: "rain", hue: "#a8f0a0",
    band: "calypso", bpm: 112, root: 51, landmark: "falls", height: [8, 30], neon: 0.2, parks: 0.2,
    districts: ["River Wharf", "Spice Bazaar", "Rope Bridge", "Tin Roof Town", "Mango Docks", "Waterfall Park"], traffic: ["pickup", "hatch", "van", "suv", "taxi"],
  },
  {
    id: "clockwork", name: "Clockwork Quarter", blurb: "Brick lanes, autumn maples and a grand clock tower",
    gang: "Gearjammers", gangA: "#c8902a", gangB: "#4a1a10", leader: "The Tinkerer", boss: "megatank", bossName: "Tinkerer's Steam Crusher",
    style: "brick", walls: ["#a85a40", "#c8784a", "#8a4a38", "#d8b890", "#6a5a50"], trim: "#f0e4cc", roof: "#5a3a30", glass: "#4a5a6a", win: "#ffc878",
    road: "#4a4440", walk: "#b8a890", grass: "#7aa050", plaza: "#c8b498",
    tree: "autumn", edge: "hills", water: "#3a6a80", moods: ["day", "sunset", "dawn", "night", "storm"], weather: "clear", hue: "#ffc890",
    band: "rockabilly", bpm: 150, root: 47, landmark: "clock", height: [10, 34], neon: 0.2, parks: 0.15,
    districts: ["Clock Square", "Market Lanes", "Cathedral Steps", "Mill Row", "Riverside", "Bell Hill"], traffic: ["hatch", "taxi", "sedan", "van", "bus"],
  },
  {
    id: "starlight", name: "Starlight Strip", blurb: "A casino boulevard of a thousand signs that never sleeps",
    gang: "Jackpot Jokers", gangA: "#ff2a8a", gangB: "#2ae8ff", leader: "Ace Valentine", boss: "gunship", bossName: "Valentine's Jackpot Gunship",
    style: "neon", walls: ["#2c2442", "#3c2e56", "#1e2a3c", "#4a3050", "#2a384c"], trim: "#ff4ab0", roof: "#16141e", glass: "#3a2a6a", win: "#ff7ad8",
    road: "#222330", walk: "#484858", grass: "#2a5a4a", plaza: "#3a3848",
    tree: "neon", edge: "skyline", water: "#1a2050", moods: ["night", "night", "sunset", "night", "storm"], weather: "clear", hue: "#d070ff",
    band: "electro", bpm: 124, root: 45, landmark: "billboards", height: [16, 74], neon: 1, parks: 0.06,
    districts: ["Jackpot Avenue", "Dice Square", "Showtime Loop", "Chapel Lane", "High Roller Plaza", "Neon Bridge"], traffic: ["sedan", "taxi", "convert", "hatch", "van"],
  },
  {
    id: "anchor", name: "Anchor Docks", blurb: "Container mazes, cranes and freighters at the quay",
    gang: "Rusty Anchors", gangA: "#ff9a1a", gangB: "#26262a", leader: "Bosun Krill", boss: "ironclad", bossName: "Krill's Dock Ironclad",
    style: "dock", walls: ["#7a6a5a", "#8a8a8a", "#5a6a70", "#a07050", "#6a7a6a"], trim: "#c8a050", roof: "#3a3a3a", glass: "#5a6a6a", win: "#ffb860",
    road: "#3a3a3a", walk: "#8a8478", grass: "#6a7a48", plaza: "#9a9282",
    tree: "round", edge: "sea", water: "#2a5a6a", moods: ["sunset", "day", "storm", "night", "dawn"], weather: "rain", hue: "#ffa060",
    band: "skapunk", bpm: 160, root: 45, landmark: "cranes", height: [8, 30], neon: 0.1, parks: 0.04,
    districts: ["Container Maze", "Dry Dock", "Ferry Quay", "Rail Spur", "Fuel Farm", "Customs Gate"], traffic: ["truck", "pickup", "van", "hatch", "sedan"],
  },
  {
    id: "skyreach", name: "Skyreach Central", blurb: "Mega-towers and sky bridges that scrape the clouds",
    gang: "Tower Raiders", gangA: "#1a1a24", gangB: "#ffd23a", leader: "Baron Spire", boss: "gunship", bossName: "Baron's Sky Fortress",
    style: "mega", walls: ["#9aa8b8", "#c8d0dc", "#6a7888", "#e0e4ea", "#8890a0"], trim: "#ffffff", roof: "#3a4250", glass: "#4a78a8", win: "#fff0c0",
    road: "#34383f", walk: "#b0b4ba", grass: "#58a060", plaza: "#d0d0d0",
    tree: "round", edge: "skyline", water: "#2a6aa0", moods: ["sunset", "day", "night", "dawn", "day"], weather: "clear", hue: "#ffd0a0",
    band: "afrobeat", bpm: 110, root: 49, landmark: "spire", height: [40, 170], neon: 0.35, parks: 0.1,
    districts: ["Grand Terminal", "Sky Bridge", "Bank Row", "Penthouse Hill", "Atrium Stop", "Helipad Park"], traffic: ["sedan", "taxi", "suv", "convert", "bus"],
  },
  {
    id: "galecoast", name: "Gale Coast", blurb: "Lightning over a dark harbour and its lighthouse",
    gang: "Storm Crows", gangA: "#3a9aff", gangB: "#ffe04a", leader: "Crow Mendez", boss: "ironclad", bossName: "Mendez's Storm Ironclad",
    style: "storm", walls: ["#5a6470", "#7a8490", "#4a5260", "#8a8e96", "#3e4652"], trim: "#c8d0d8", roof: "#2a3038", glass: "#3a5068", win: "#ffe8b0",
    road: "#2c3036", walk: "#6a7078", grass: "#4a6a50", plaza: "#7a7e84",
    tree: "pine", edge: "sea", water: "#1e3848", moods: ["storm", "night", "storm", "dawn", "day"], weather: "rain", hue: "#8aa8d0",
    band: "surf", bpm: 140, root: 44, landmark: "lighthouse", height: [14, 64], neon: 0.3, parks: 0.08,
    districts: ["Breakwater", "Lighthouse Road", "Gale Street", "Fish Market", "Thunder Pier", "Cliff Watch"], traffic: ["suv", "sedan", "van", "truck", "pickup"],
  },
  {
    id: "maplewood", name: "Maplewood", blurb: "An old town of barracks brick, rail yards and smokestacks",
    gang: "Iron Boars", gangA: "#5a6a3a", gangB: "#ff5a1a", leader: "Sergeant Tusk", boss: "megatank", bossName: "Tusk's Mega Crusher",
    style: "brick", walls: ["#9a5a42", "#b8784e", "#7a4a3a", "#cdb48c", "#6a6052"], trim: "#e8dcc0", roof: "#4a3a32", glass: "#4a5a66", win: "#ffc878",
    road: "#3f3d3a", walk: "#aea08a", grass: "#7a9a4e", plaza: "#c2b294",
    tree: "autumn", edge: "hills", water: "#3a6a7a", moods: ["day", "dawn", "sunset", "night", "storm"], weather: "clear", hue: "#e8c890",
    band: "lofi", bpm: 86, root: 46, landmark: "stacks", height: [9, 30], neon: 0.12, parks: 0.12,
    districts: ["Parade Ground", "Rail Yard", "Brick Row", "Foundry Lane", "Mill Pond", "Watchtower Hill"], traffic: ["pickup", "suv", "truck", "hatch", "sedan"],
  },
  {
    id: "orbitcity", name: "Orbit City", blurb: "Hover lanes and holograms in a city of tomorrow",
    gang: "Null Byte Raiders", gangA: "#00f0ff", gangB: "#ff2a5a", leader: "Admiral Null", boss: "megatank", bossName: "Null's Plasma Titan",
    style: "future", walls: ["#e8eef8", "#c8d4e8", "#2a3048", "#f4f6fa", "#8a9ab8"], trim: "#00e8ff", roof: "#1a2030", glass: "#2a4a8a", win: "#7af0ff",
    road: "#262a36", walk: "#a8b4c8", grass: "#3ac8a0", plaza: "#d8e0ec",
    tree: "neon", edge: "skyline", water: "#1a3a8a", moods: ["night", "day", "sunset", "night", "dawn"], weather: "clear", hue: "#7ae8ff",
    band: "bossa", bpm: 118, root: 50, landmark: "ring", height: [30, 140], neon: 0.9, parks: 0.1,
    districts: ["Core Plaza", "Mag-Lev Hub", "Data Gardens", "Holo Strip", "Quantum Tower", "Sky Dock"], traffic: ["pod", "sedan", "taxi", "convert"],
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
