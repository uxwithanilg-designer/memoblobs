// Honk Out — the twenty districts. Each has its own sky and light, ground (grass, pavement, asphalt), the buildings,
// trees and street things round the parking lots, which vehicles and passengers live there, its weather, its band
// and its favourite twists. A district holds 50 stages.
import type { BStyle, PStyle, PropKind, TreeKind, VType } from "./models";

export type Band = "citypop" | "lofi" | "funk" | "surf" | "jazz" | "bossa" | "synthwave" | "country" | "shanty" | "folk" | "spooky" | "bubble" | "baroque" | "space" | "latin" | "jingle" | "tribal" | "electro" | "swing" | "epic";
export type Mode = "maj" | "min" | "dor" | "mix" | "lyd" | "phr" | "hmin" | "pent";
export type Weather = "none" | "snow" | "rain" | "leaves" | "petals" | "sparkles" | "stars" | "embers";

export interface Land {
  id: string; name: string;
  sky: [string, string]; night: boolean; sun: string; weather: Weather;
  grass: string; walk: string; asphalt: string; line: string;
  buildings: { s: BStyle; cols: string[] }[];
  trees: TreeKind[]; props: PropKind[];
  vehicles: VType[]; people: PStyle[];
  music: { band: Band; root: number; mode: Mode; bpm: number };
  bosses: [string, string];
}
export const STAGES_PER_LAND = 50;
export const DESIGNED = 1000;
/** the colours cars and passengers share (VIP gold is its own) */
export const COLORS = ["#ff4a4a", "#3a7aff", "#3ad05a", "#ffd23f", "#b45aff", "#ff8a2a", "#ff7ab8", "#3ae0e0"];
export const COLOR_NAMES = ["red", "blue", "green", "yellow", "purple", "orange", "pink", "cyan"];
export const VIP = "#ffc83a";

const B = (s: BStyle, ...cols: string[]) => ({ s, cols });

export const LANDS: Land[] = [
  { id: "maple", name: "Maple Street", sky: ["#5ab8ff", "#d8f0ff"], night: false, sun: "#fff4d0", weather: "none", grass: "#6ad05a", walk: "#d8d4c8", asphalt: "#4a4a56", line: "#ffffff",
    buildings: [B("house", "#f0e0c0", "#c0503a"), B("house", "#c8e0f0", "#3a5a8a"), B("house", "#f0d0d8", "#8a3a5a"), B("shop", "#f0e8d8", "#5a5a6a", "#ff5a5a")], trees: ["round", "round", "blossom"], props: ["lamp", "bench", "hydrant", "mailbox", "bush", "flowers"],
    vehicles: ["sedan", "hatch", "mini", "van", "pickup", "jeep", "sport"], people: ["adult", "kid", "granny", "cap", "bun"], music: { band: "citypop", root: 62, mode: "maj", bpm: 112 }, bosses: ["Monday Rush", "Block Party Jam"] },
  { id: "downtown", name: "Downtown", sky: ["#6ab0f0", "#e0eef8"], night: false, sun: "#ffffff", weather: "none", grass: "#5ab05a", walk: "#c8c8d0", asphalt: "#3e3e4a", line: "#ffffff",
    buildings: [B("tower", "#8a9ab0", "#5a6a80"), B("tower", "#b0b8c8", "#6a7a90"), B("apartment", "#c8a888", "#7a5a4a"), B("shop", "#e0d8c8", "#4a4a5a", "#3a7aff")], trees: ["round"], props: ["lamp", "hydrant", "trash", "bench", "sign", "planter"],
    vehicles: ["taxi", "sedan", "bus", "van", "police", "hatch", "truck"], people: ["adult", "cap", "bun", "worker", "punk"], music: { band: "funk", root: 60, mode: "dor", bpm: 108 }, bosses: ["Rush Hour", "Gridlock King"] },
  { id: "beach", name: "Beach Boulevard", sky: ["#3ac8ff", "#fff4d8"], night: false, sun: "#fffbe0", weather: "none", grass: "#f0dca0", walk: "#f8ecc8", asphalt: "#5a5a64", line: "#ffffff",
    buildings: [B("hut", "#c8a070", "#e0c070"), B("shop", "#ffffff", "#3ac8ff", "#ff7ab8"), B("house", "#a0e0f0", "#ff8a5a")], trees: ["palm", "palm"], props: ["umbrella", "bench", "crate", "lamp", "flowers"],
    vehicles: ["jeep", "camper", "icecream", "mini", "sport", "van", "tuktuk"], people: ["tourist", "kid", "cap", "adult", "bun"], music: { band: "surf", root: 64, mode: "mix", bpm: 126 }, bosses: ["Sunburn Jam", "Wave Rider Rush"] },
  { id: "snow", name: "Snowy Village", sky: ["#a8c8e8", "#f0f6ff"], night: false, sun: "#ffffff", weather: "snow", grass: "#f4f8ff", walk: "#d8e0ec", asphalt: "#5a6070", line: "#ffffff",
    buildings: [B("cabin", "#8a5a3a", "#ffffff"), B("house", "#c84a3a", "#ffffff"), B("cabin", "#6a4a3a", "#ffffff")], trees: ["snow", "snow", "pine"], props: ["snowman", "lamp", "bench", "crate"],
    vehicles: ["jeep", "van", "pickup", "truck", "sedan", "bus"], people: ["beanie", "kid", "granny", "adult"], music: { band: "jingle", root: 65, mode: "maj", bpm: 104 }, bosses: ["Blizzard Bottleneck", "Avalanche Jam"] },
  { id: "desert", name: "Desert Outpost", sky: ["#ffb45a", "#fff0c8"], night: false, sun: "#fffbe0", weather: "none", grass: "#e8c88a", walk: "#d8b880", asphalt: "#6a5a50", line: "#fff0d0",
    buildings: [B("adobe", "#e0b47a"), B("adobe", "#d8a068"), B("shop", "#e8d0a0", "#8a5a2a", "#3ac8a0")], trees: ["cactus", "cactus", "palm"], props: ["crate", "sign", "barrier"],
    vehicles: ["jeep", "pickup", "truck", "camper", "tractor", "mini"], people: ["cowboy", "adult", "tourist", "kid"], music: { band: "country", root: 62, mode: "mix", bpm: 116 }, bosses: ["Dust Storm Jam", "Sundown Showdown"] },
  { id: "blossom", name: "Blossom Town", sky: ["#ffc8e8", "#fff4fa"], night: false, sun: "#ffffff", weather: "petals", grass: "#9ae07a", walk: "#e8dcd8", asphalt: "#4e4a58", line: "#ffffff",
    buildings: [B("pagoda", "#e8d0c0", "#c03a3a", "#ffd23f"), B("house", "#f8e8e0", "#5a3a3a"), B("shop", "#f0e0d0", "#3a3a4a", "#ff5a8a")], trees: ["blossom", "blossom", "round"], props: ["lamp", "bench", "flowers", "planter"],
    vehicles: ["mini", "tuktuk", "hatch", "taxi", "van", "bus"], people: ["bun", "kid", "adult", "granny", "chef"], music: { band: "bossa", root: 65, mode: "pent", bpm: 96 }, bosses: ["Petal Pileup", "Lantern Festival Jam"] },
  { id: "neon", name: "Neon City", sky: ["#0a0a2a", "#3a1a5a"], night: true, sun: "#e0e0ff", weather: "rain", grass: "#2a2a3a", walk: "#3a3a4e", asphalt: "#1a1a24", line: "#4af0ff",
    buildings: [B("neon", "#2a2a3a", "#1a1a24"), B("neon", "#22222e", "#14141e"), B("tower", "#3a3a5a", "#2a2a3a")], trees: ["crystal"], props: ["lamp", "sign", "barrier", "trash"],
    vehicles: ["sport", "taxi", "police", "van", "mini", "limo", "bus"], people: ["punk", "robot", "adult", "cap"], music: { band: "synthwave", root: 57, mode: "min", bpm: 118 }, bosses: ["Midnight Gridlock", "Neon Overload"] },
  { id: "farm", name: "Farmville", sky: ["#7ac8ff", "#f0f8e0"], night: false, sun: "#fff4c0", weather: "none", grass: "#8ad04a", walk: "#c8b890", asphalt: "#5a5048", line: "#ffffff",
    buildings: [B("barn", "#c83a2a", "#6a3a2a"), B("house", "#f0e0b0", "#8a5a2a"), B("barn", "#b0402a", "#5a5a6a")], trees: ["round", "round", "autumn"], props: ["crate", "flowers", "bush", "sign"],
    vehicles: ["tractor", "pickup", "truck", "jeep", "van", "mini"], people: ["cowboy", "kid", "granny", "adult"], music: { band: "folk", root: 60, mode: "maj", bpm: 112 }, bosses: ["Harvest Hold-up", "Hay Bale Havoc"] },
  { id: "harbor", name: "Harbor Docks", sky: ["#6ab4e0", "#e8f4f8"], night: false, sun: "#ffffff", weather: "none", grass: "#6ab07a", walk: "#b8b4a8", asphalt: "#46464e", line: "#ffd23f",
    buildings: [B("lighthouse", "#ffffff"), B("apartment", "#a8b8c8", "#4a5a6a"), B("shop", "#d8c8a8", "#5a4a3a", "#3a7aff")], trees: ["round", "pine"], props: ["crate", "barrier", "lamp", "bench"],
    vehicles: ["truck", "van", "pickup", "garbage", "sedan", "bus"], people: ["worker", "cap", "adult", "beanie"], music: { band: "shanty", root: 62, mode: "dor", bpm: 120 }, bosses: ["Dockside Deadlock", "Container Chaos"] },
  { id: "autumn", name: "Autumn Hills", sky: ["#ff9a6a", "#ffe8d0"], night: false, sun: "#fff0c0", weather: "leaves", grass: "#c8a04a", walk: "#d8c8b0", asphalt: "#4e4848", line: "#ffffff",
    buildings: [B("house", "#e0c0a0", "#8a3a2a"), B("cabin", "#8a5a3a", "#c05a2a"), B("shop", "#f0e0c8", "#5a3a2a", "#ff8a2a")], trees: ["autumn", "autumn", "round"], props: ["pumpkin", "bench", "lamp", "bush"],
    vehicles: ["sedan", "hatch", "jeep", "school", "van", "pickup"], people: ["beanie", "kid", "adult", "granny"], music: { band: "lofi", root: 57, mode: "dor", bpm: 86 }, bosses: ["Leaf Pile Pileup", "Harvest Moon Jam"] },
  { id: "spooky", name: "Spooky Hollow", sky: ["#1a0a2a", "#5a2a5a"], night: true, sun: "#e8ffd0", weather: "embers", grass: "#3a4a3a", walk: "#4a4058", asphalt: "#24202c", line: "#a0ff7a",
    buildings: [B("spooky", "#4a3a5a"), B("spooky", "#3a2a4a"), B("castle", "#4a4a58", "#2a2a3a", "#a0ff7a")], trees: ["dead", "dead", "pine"], props: ["pumpkin", "lamp", "sign", "barrier"],
    vehicles: ["limo", "van", "camper", "hatch", "sedan", "garbage"], people: ["witch", "kid", "granny", "punk"], music: { band: "spooky", root: 52, mode: "hmin", bpm: 100 }, bosses: ["Haunted Hold-up", "Midnight Monster Jam"] },
  { id: "candy", name: "Candy Town", sky: ["#ffb8e0", "#fff0fa"], night: false, sun: "#ffffff", weather: "sparkles", grass: "#ffd0e8", walk: "#fff0f8", asphalt: "#7a5a8a", line: "#ffffff",
    buildings: [B("ginger", "#c07a3a"), B("house", "#ffd0e0", "#ff5ab4"), B("shop", "#fff0d0", "#ff7ab8", "#7af0ff")], trees: ["candy", "candy", "blossom"], props: ["flowers", "umbrella", "bench", "lamp"],
    vehicles: ["icecream", "mini", "tuktuk", "van", "bus", "camper"], people: ["kid", "chef", "bun", "adult"], music: { band: "bubble", root: 67, mode: "maj", bpm: 120 }, bosses: ["Sugar Rush Jam", "Gumdrop Gridlock"] },
  { id: "castle", name: "Castle Square", sky: ["#8ab8e8", "#f0f0e8"], night: false, sun: "#fff8e0", weather: "none", grass: "#6ab05a", walk: "#b0a890", asphalt: "#5a5650", line: "#e8e0c8",
    buildings: [B("castle", "#a8a090", "#6a6458", "#c03a3a"), B("house", "#e0d0b0", "#6a4a3a"), B("castle", "#9a9484", "#5a564c", "#3a5ac0")], trees: ["round", "pine"], props: ["fountain", "lamp", "barrier", "flowers"],
    vehicles: ["limo", "sedan", "van", "truck", "mini", "bus"], people: ["king", "adult", "granny", "kid"], music: { band: "baroque", root: 62, mode: "maj", bpm: 104 }, bosses: ["Royal Parade Jam", "Coronation Crush"] },
  { id: "moon", name: "Moon Base", sky: ["#04040e", "#1a1a3a"], night: true, sun: "#ffffff", weather: "stars", grass: "#7a7a8a", walk: "#9a9aac", asphalt: "#3a3a46", line: "#7aff9a",
    buildings: [B("dome", "#d8dce8", "#9aa4b4", "#7aff9a"), B("dome", "#c8ccd8", "#8a94a4", "#3af0ff"), B("tower", "#b4bcc8", "#6a7480")], trees: ["crystal", "crystal"], props: ["lamp", "sign", "crate"],
    vehicles: ["mini", "van", "truck", "sport", "jeep", "bus"], people: ["astro", "robot", "astro"], music: { band: "space", root: 57, mode: "lyd", bpm: 90 }, bosses: ["Crater Crunch", "Lunar Lockdown"] },
  { id: "market", name: "Market Plaza", sky: ["#5ac0ff", "#fff8e8"], night: false, sun: "#fffbe0", weather: "none", grass: "#7ad05a", walk: "#e0c8a8", asphalt: "#4e4a50", line: "#ffffff",
    buildings: [B("shop", "#f0d8b0", "#c05a2a", "#3ad05a"), B("shop", "#e0f0f8", "#3a5a8a", "#ffd23f"), B("apartment", "#f0c8a0", "#8a4a2a")], trees: ["round", "palm"], props: ["umbrella", "fountain", "crate", "flowers", "bench"],
    vehicles: ["tuktuk", "van", "pickup", "icecream", "mini", "truck"], people: ["chef", "adult", "kid", "tourist", "bun"], music: { band: "latin", root: 62, mode: "mix", bpm: 118 }, bosses: ["Market Day Mayhem", "Bazaar Bottleneck"] },
  { id: "xmas", name: "Christmas Market", sky: ["#1a2a5a", "#5a6aa0"], night: true, sun: "#fff4d0", weather: "snow", grass: "#f0f4ff", walk: "#c8d0e0", asphalt: "#3a3e4e", line: "#ff5a5a",
    buildings: [B("cabin", "#8a4a2a", "#ffffff"), B("ginger", "#c07a3a"), B("house", "#c83a3a", "#ffffff")], trees: ["snow", "snow", "pine"], props: ["snowman", "lamp", "crate", "bench"],
    vehicles: ["truck", "van", "bus", "sedan", "mini", "camper"], people: ["elf", "beanie", "kid", "granny"], music: { band: "jingle", root: 64, mode: "maj", bpm: 112 }, bosses: ["Sleigh Bell Snarl", "Christmas Eve Crush"] },
  { id: "jungle", name: "Jungle Village", sky: ["#4ac0a0", "#e0fff0"], night: false, sun: "#fffbd0", weather: "none", grass: "#4aa83a", walk: "#b8a070", asphalt: "#4a4a40", line: "#ffffff",
    buildings: [B("hut", "#a8804a", "#c8a050"), B("hut", "#8a6a3a", "#b89040"), B("adobe", "#c8a070")], trees: ["palm", "palm", "round"], props: ["crate", "flowers", "bush", "sign"],
    vehicles: ["jeep", "tuktuk", "pickup", "truck", "tractor", "mini"], people: ["tourist", "adult", "kid", "cap"], music: { band: "tribal", root: 57, mode: "dor", bpm: 108 }, bosses: ["Vine Tangle Jam", "Temple Run Rush"] },
  { id: "tech", name: "Tech Park", sky: ["#7ad0ff", "#f0fcff"], night: false, sun: "#ffffff", weather: "none", grass: "#5ac87a", walk: "#d8e0e8", asphalt: "#3a4048", line: "#3ae0e0",
    buildings: [B("tower", "#c8d8e8", "#5a8ab0"), B("neon", "#3a4a5a", "#2a3a4a"), B("dome", "#e0e8f0", "#9ab0c8", "#3ae0e0")], trees: ["round", "crystal"], props: ["planter", "lamp", "bench", "sign"],
    vehicles: ["sport", "mini", "van", "sedan", "bus", "truck"], people: ["robot", "adult", "cap", "punk"], music: { band: "electro", root: 60, mode: "min", bpm: 124 }, bosses: ["Server Crash", "Glitch Gridlock"] },
  { id: "oldtown", name: "Old Town", sky: ["#8ac0e8", "#f8f0e0"], night: false, sun: "#fff0c8", weather: "rain", grass: "#6aa05a", walk: "#c0b0a0", asphalt: "#4a4650", line: "#ffffff",
    buildings: [B("apartment", "#d8b090", "#7a4a3a"), B("house", "#e0d0b8", "#4a5a6a"), B("shop", "#c8d8c0", "#3a4a3a", "#c03a3a")], trees: ["round", "pine"], props: ["lamp", "bench", "mailbox", "planter", "hydrant"],
    vehicles: ["hatch", "sedan", "mini", "taxi", "bus", "van"], people: ["granny", "adult", "beanie", "cap", "bun"], music: { band: "swing", root: 62, mode: "mix", bpm: 132 }, bosses: ["Cobblestone Crawl", "Clocktower Jam"] },
  { id: "grand", name: "Grand Avenue", sky: ["#3a2a6a", "#ff9a6a"], night: false, sun: "#ffd8a0", weather: "sparkles", grass: "#5ab05a", walk: "#e8e0d0", asphalt: "#36343e", line: "#ffd23f",
    buildings: [B("tower", "#e8e0d0", "#c8a050"), B("tower", "#d0c0b0", "#8a6a4a"), B("castle", "#e0d8c8", "#c8a050", "#ffd23f")], trees: ["round", "palm"], props: ["fountain", "lamp", "planter", "flowers"],
    vehicles: ["limo", "sport", "taxi", "police", "bus", "fire", "ambulance"], people: ["king", "adult", "tourist", "cap"], music: { band: "epic", root: 60, mode: "hmin", bpm: 124 }, bosses: ["Premiere Night Jam", "The Grand Gridlock"] },
];
