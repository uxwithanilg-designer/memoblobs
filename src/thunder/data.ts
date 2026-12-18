// Thunderback data: the twelve cities the Vexcorp robots took over (each with its own sky, weather, streets, buildings,
// landmark, army and music), the silverbacks you can play, storm gauntlets (the "guns" on your fists), throwable bombs,
// stored powers, upgrades, the robot army and the twelve titans that guard the stolen Storm Gems.

export type RegionId = "harbor" | "neon" | "maple" | "dunes" | "frost" | "sakura" | "canopy" | "canyon" | "tropic" | "foundry" | "skyline" | "citadel";
export type Weather = "none" | "rain" | "snow" | "mist" | "embers" | "leaves" | "petals" | "sparkle" | "dust" | "fireflies" | "bubbles" | "motes";
export type Style = "tower" | "office" | "apart" | "house" | "shop" | "factory" | "glass" | "temple";
export type Band = "rock" | "synth" | "taiko" | "brass" | "tribal" | "metal";

export interface RegionDef {
  id: RegionId; name: string; blurb: string; night: boolean;
  sky: [string, string, string]; fog: string; fogNear: number; fogFar: number; sun: string; sunI: number; sunDir: [number, number, number];
  hemiTop: string; hemiBot: string; amb: number;
  road: string; walk: string; grass: string; line: string;
  walls: string[]; roofs: string[]; glass: string; trim: string; glow: string;
  styles: Style[]; tall: number; weather: Weather; horizon: string; landmark: string;
  band: Band; scale: "major" | "minor" | "dorian" | "phryg"; bpm: number; root: number; titan: BossId;
}

export const REGIONS: RegionDef[] = [
  { id: "harbor", name: "Sunset Harbor", blurb: "Cranes, container stacks and a lighthouse over a golden bay.", night: false,
    sky: ["#3A6AD8", "#FF9A6A", "#FFD8A0"], fog: "#F2C8A0", fogNear: 90, fogFar: 420, sun: "#FFD8A0", sunI: 2.2, sunDir: [-0.6, 0.35, -0.7], hemiTop: "#FFE0C8", hemiBot: "#6A7A8A", amb: 0.8,
    road: "#3A3E48", walk: "#B8B0A4", grass: "#6AA84A", line: "#FFE07A", walls: ["#E8D8C0", "#C8603A", "#6A9AC8", "#F2E2B8", "#9A6A5A", "#D8B070"], roofs: ["#8A3A2A", "#3A4A5A", "#5A6A7A"],
    glass: "#7AB8E8", trim: "#FFFFFF", glow: "#FFB05A", styles: ["office", "apart", "shop", "factory", "house"], tall: 0.8, weather: "motes", horizon: "harbor", landmark: "lighthouse",
    band: "rock", scale: "major", bpm: 132, root: 52, titan: "colossus" },
  { id: "neon", name: "Neon Downtown", blurb: "Rain-slick streets under glowing skyscrapers and a synthwave sky.", night: true,
    sky: ["#0A0420", "#3A1260", "#C83A8A"], fog: "#2A1040", fogNear: 70, fogFar: 380, sun: "#FF5AC8", sunI: 1.0, sunDir: [0.3, 0.5, -0.8], hemiTop: "#7A5AFF", hemiBot: "#1A0A2A", amb: 0.75,
    road: "#1E1A2A", walk: "#3A3448", grass: "#2A5A4A", line: "#2CF4FF", walls: ["#2A2A44", "#3A2A5A", "#1E2A4A", "#4A2A4A", "#2A3A5A"], roofs: ["#14141E", "#1E1E2A"],
    glass: "#5A7AFF", trim: "#FF3AC8", glow: "#2CF4FF", styles: ["tower", "glass", "office", "apart", "shop"], tall: 1.4, weather: "rain", horizon: "spires", landmark: "spire",
    band: "synth", scale: "minor", bpm: 124, root: 45, titan: "dragon" },
  { id: "maple", name: "Maple Suburbs", blurb: "Autumn streets of red-roofed houses, schools and a clock-tower square.", night: false,
    sky: ["#4A8AE8", "#A8D0F8", "#FFE8C8"], fog: "#F2DCC0", fogNear: 90, fogFar: 400, sun: "#FFF0D0", sunI: 2.3, sunDir: [0.5, 0.7, -0.4], hemiTop: "#FFF0D8", hemiBot: "#7A6A4A", amb: 0.8,
    road: "#4A4A50", walk: "#C8C0B0", grass: "#8AA84A", line: "#FFFFFF", walls: ["#F2E8D8", "#C8D8E8", "#E8C8A8", "#D8E8C8", "#F2D8D8", "#B87A5A"], roofs: ["#B83A2A", "#5A3A2A", "#3A5A8A", "#2A5A3A"],
    glass: "#9AC8E8", trim: "#FFFFFF", glow: "#FFB02A", styles: ["house", "shop", "apart", "office"], tall: 0.55, weather: "leaves", horizon: "hills", landmark: "clocktower",
    band: "rock", scale: "major", bpm: 138, root: 55, titan: "excavator" },
  { id: "dunes", name: "Dune City", blurb: "Sandstone towers, oil derricks and domes in a hot desert wind.", night: false,
    sky: ["#3A8AE8", "#9ACCF2", "#F8E0B0"], fog: "#F2D8A8", fogNear: 80, fogFar: 380, sun: "#FFF4D0", sunI: 2.6, sunDir: [-0.3, 0.85, -0.4], hemiTop: "#FFF0D0", hemiBot: "#C89A5A", amb: 0.85,
    road: "#6A5A48", walk: "#E8D0A0", grass: "#C8B070", line: "#FFFFFF", walls: ["#E8C88A", "#D8A868", "#F2DCA8", "#C88A5A", "#F2E8C8"], roofs: ["#C87A3A", "#2CA8C8", "#E8E0C8"],
    glass: "#5AC8E8", trim: "#2CA8C8", glow: "#FFD23A", styles: ["temple", "apart", "shop", "factory", "office"], tall: 0.75, weather: "dust", horizon: "dunes", landmark: "dome",
    band: "brass", scale: "phryg", bpm: 120, root: 50, titan: "scorpion" },
  { id: "frost", name: "Frostpeak Town", blurb: "A ski town of chalets and ice-blue towers under snowy peaks.", night: false,
    sky: ["#5A8AC8", "#B8D8F2", "#F4FAFF"], fog: "#E8F2FA", fogNear: 60, fogFar: 320, sun: "#F4FAFF", sunI: 2.0, sunDir: [0.4, 0.5, -0.7], hemiTop: "#F4FAFF", hemiBot: "#8AA0B8", amb: 0.9,
    road: "#5A626E", walk: "#E8F0F8", grass: "#F4F8FF", line: "#FFD23A", walls: ["#8A5A3A", "#F2F2F2", "#C83A3A", "#3A6A9A", "#E8D8C0"], roofs: ["#F8FCFF", "#E8F2FA"],
    glass: "#9AE0FF", trim: "#F8FCFF", glow: "#FFB05A", styles: ["house", "apart", "shop", "glass"], tall: 0.6, weather: "snow", horizon: "icepeaks", landmark: "skijump",
    band: "brass", scale: "minor", bpm: 128, root: 50, titan: "frostgolem" },
  { id: "sakura", name: "Sakura Heights", blurb: "Curved roofs, lantern streets and pink blossom on every wind.", night: false,
    sky: ["#6A7AE8", "#F2B8D8", "#FFE8F0"], fog: "#F8D8E8", fogNear: 80, fogFar: 380, sun: "#FFF0F4", sunI: 2.1, sunDir: [-0.5, 0.6, -0.5], hemiTop: "#FFF0F8", hemiBot: "#8A6A7A", amb: 0.85,
    road: "#4A4448", walk: "#D8C8C0", grass: "#7AB85A", line: "#FFFFFF", walls: ["#F4ECE0", "#C83A3A", "#3A3A3A", "#E8D8C8", "#8A3A2A"], roofs: ["#2A2A34", "#3A4A5A", "#8A2A2A"],
    glass: "#C8D8F2", trim: "#C83A3A", glow: "#FF9AC0", styles: ["temple", "house", "shop", "apart", "tower"], tall: 0.85, weather: "petals", horizon: "fuji", landmark: "pagoda",
    band: "taiko", scale: "phryg", bpm: 126, root: 52, titan: "hydra" },
  { id: "canopy", name: "Canopy Port", blurb: "A jungle river town of stilt houses, vines and old stone ruins.", night: false,
    sky: ["#3A9A8A", "#9AD8B8", "#E8F8D8"], fog: "#C8E8C0", fogNear: 50, fogFar: 300, sun: "#F2FFE0", sunI: 2.0, sunDir: [0.3, 0.8, -0.3], hemiTop: "#E8FFD8", hemiBot: "#3A5A2A", amb: 0.85,
    road: "#5A4A3A", walk: "#A89A7A", grass: "#4A983A", line: "#F2E2A8", walls: ["#C8A878", "#8A9A6A", "#B8784A", "#E8D8A8", "#7A8A7A"], roofs: ["#5A7A3A", "#8A5A2A", "#3A5A2A"],
    glass: "#8AD8B8", trim: "#F2E2A8", glow: "#D2FF7A", styles: ["temple", "house", "shop", "apart"], tall: 0.6, weather: "fireflies", horizon: "jungle", landmark: "ziggurat",
    band: "tribal", scale: "dorian", bpm: 118, root: 48, titan: "crab" },
  { id: "canyon", name: "Red Canyon Mines", blurb: "A mining boomtown of rail yards and water towers in red rock.", night: false,
    sky: ["#4A7AC8", "#F2A86A", "#FFD8A8"], fog: "#E8A87A", fogNear: 80, fogFar: 380, sun: "#FFE0B0", sunI: 2.4, sunDir: [-0.6, 0.5, -0.5], hemiTop: "#FFE0C0", hemiBot: "#8A4A2A", amb: 0.8,
    road: "#5A3A2A", walk: "#C88A5A", grass: "#A86A3A", line: "#FFE07A", walls: ["#B8683A", "#8A5A3A", "#D8A878", "#6A4A3A", "#C8C0B0"], roofs: ["#5A3A2A", "#7A7A7A", "#3A2A20"],
    glass: "#E8C89A", trim: "#2A2A2A", glow: "#FFB02A", styles: ["factory", "shop", "house", "apart"], tall: 0.55, weather: "dust", horizon: "mesas", landmark: "watertower",
    band: "metal", scale: "dorian", bpm: 140, root: 47, titan: "railtitan" },
  { id: "tropic", name: "Tropic Resort", blurb: "Beach hotels, palm boulevards and a giant pier wheel by turquoise water.", night: false,
    sky: ["#1A8AE8", "#7AD0F8", "#E8FAFF"], fog: "#C8F0FF", fogNear: 90, fogFar: 420, sun: "#FFFAE0", sunI: 2.5, sunDir: [0.4, 0.8, -0.3], hemiTop: "#F0FAFF", hemiBot: "#5AA8A8", amb: 0.85,
    road: "#4A4E58", walk: "#F2E8C8", grass: "#5AC85A", line: "#FFFFFF", walls: ["#FFFFFF", "#7AE0E8", "#FF9A8A", "#FFE07A", "#C8F0D8", "#F2C8F2"], roofs: ["#2CA8C8", "#FF7A5A", "#F2F2F2"],
    glass: "#5AD8F2", trim: "#FFFFFF", glow: "#FFE07A", styles: ["glass", "apart", "shop", "house", "office"], tall: 0.9, weather: "none", horizon: "sea", landmark: "wheel",
    band: "synth", scale: "major", bpm: 128, root: 53, titan: "gunship" },
  { id: "foundry", name: "Ashfall Foundry", blurb: "Steel mills and smokestacks under a glowing volcano and falling ash.", night: true,
    sky: ["#1A0A0A", "#5A1A12", "#C84A1A"], fog: "#3A1A14", fogNear: 60, fogFar: 320, sun: "#FF7A2A", sunI: 1.3, sunDir: [-0.4, 0.4, -0.8], hemiTop: "#FF9A5A", hemiBot: "#2A1212", amb: 0.7,
    road: "#2A2224", walk: "#4A3E3A", grass: "#3A2A22", line: "#FF7A1A", walls: ["#4A4448", "#6A4A3A", "#3A3A44", "#7A5A4A", "#5A5A5A"], roofs: ["#2A2224", "#3A2A22"],
    glass: "#FF9A3A", trim: "#FFB02A", glow: "#FF7A1A", styles: ["factory", "office", "apart", "tower"], tall: 0.9, weather: "embers", horizon: "volcano", landmark: "smelter",
    band: "metal", scale: "phryg", bpm: 136, root: 45, titan: "magma" },
  { id: "skyline", name: "Skyline Metro", blurb: "Glass towers, sky bridges and a monorail floating above the clouds.", night: false,
    sky: ["#2A6AE8", "#8AC0FF", "#E8F2FF"], fog: "#D8E8FF", fogNear: 100, fogFar: 460, sun: "#FFFFFF", sunI: 2.3, sunDir: [0.5, 0.75, -0.4], hemiTop: "#F0F6FF", hemiBot: "#6A7A9A", amb: 0.9,
    road: "#3A4250", walk: "#C8D0DC", grass: "#6AC87A", line: "#FFFFFF", walls: ["#D8E0EA", "#9AB0C8", "#F2F4F8", "#7A8AA8", "#C8D8E8"], roofs: ["#5A6A7A", "#3A4A5A"],
    glass: "#6AB8FF", trim: "#FFFFFF", glow: "#7AE8FF", styles: ["glass", "tower", "office", "apart"], tall: 1.6, weather: "sparkle", horizon: "clouds", landmark: "needle",
    band: "synth", scale: "dorian", bpm: 130, root: 50, titan: "fortress" },
  { id: "citadel", name: "Vexcorp Citadel", blurb: "The robot capital: black towers, red lights and a lightning storm.", night: true,
    sky: ["#08080E", "#2A1418", "#6A1A22"], fog: "#1A1014", fogNear: 60, fogFar: 340, sun: "#FF3A3A", sunI: 1.1, sunDir: [0.2, 0.6, -0.8], hemiTop: "#FF6A5A", hemiBot: "#14080A", amb: 0.65,
    road: "#18181E", walk: "#2A2A32", grass: "#1E1E24", line: "#FF2E3A", walls: ["#22242A", "#2A2C34", "#1A1A20", "#34343E"], roofs: ["#121216", "#1A1A20"],
    glass: "#FF3A4A", trim: "#FF2E3A", glow: "#FF2E3A", styles: ["tower", "glass", "factory", "office"], tall: 1.5, weather: "embers", horizon: "citadel", landmark: "vextower",
    band: "metal", scale: "minor", bpm: 144, root: 43, titan: "overlord" },
];
export const regionById = (id: RegionId) => REGIONS.find((r) => r.id === id)!;

// ---------------------------------------------------------------- the silverbacks
export type ApeId = "thunder" | "frost" | "ember" | "jade" | "gold" | "shadow" | "neon" | "iron";
export interface ApeDef { id: ApeId; name: string; title: string; perk: string; fur: string; fur2: string; back: string; skin: string; eye: string; gaunt: string; glow: string; price: number; gems: number; hp: number; power: number; speed: number }
export const APES: ApeDef[] = [
  { id: "thunder", name: "Thunderback", title: "The storm silverback", perk: "Balanced", fur: "#2A2A32", fur2: "#3A3A46", back: "#C8CCD8", skin: "#4A3E44", eye: "#5AE8FF", gaunt: "#3A6AE8", glow: "#5AE8FF", price: 0, gems: 0, hp: 1, power: 1, speed: 1 },
  { id: "frost", name: "Frostback", title: "Ice-peak brawler", perk: "+15% health", fur: "#E8F2FA", fur2: "#C8D8E8", back: "#9AE0FF", skin: "#7A8AA0", eye: "#2CA8FF", gaunt: "#5AC8FF", glow: "#9AF2FF", price: 2600, gems: 0, hp: 1.15, power: 1, speed: 0.98 },
  { id: "ember", name: "Emberback", title: "Volcano bruiser", perk: "+12% smash power", fur: "#3A1E1A", fur2: "#5A2A1E", back: "#FF7A2A", skin: "#5A3A2A", eye: "#FFB02A", gaunt: "#E84A1A", glow: "#FF9A3A", price: 4200, gems: 0, hp: 1, power: 1.12, speed: 1 },
  { id: "jade", name: "Jadeback", title: "Jungle sprinter", perk: "+12% speed", fur: "#1E3A2A", fur2: "#2A5A3A", back: "#7AE8A8", skin: "#3A4A3A", eye: "#B8FF5A", gaunt: "#2AA86A", glow: "#7AFFB0", price: 5200, gems: 0, hp: 1, power: 1, speed: 1.12 },
  { id: "gold", name: "Goldback", title: "Treasure titan", perk: "+20% coins", fur: "#5A4220", fur2: "#7A5A2A", back: "#FFD23A", skin: "#6A4A2A", eye: "#FFF27A", gaunt: "#E8A010", glow: "#FFE07A", price: 0, gems: 40, hp: 1.05, power: 1.05, speed: 1 },
  { id: "shadow", name: "Shadowback", title: "Night stalker", perk: "+10% power, +6% speed", fur: "#121218", fur2: "#1E1E28", back: "#6A5AAA", skin: "#2A2A34", eye: "#B07AFF", gaunt: "#5A3AC8", glow: "#B07AFF", price: 9000, gems: 0, hp: 1, power: 1.1, speed: 1.06 },
  { id: "neon", name: "Neonback", title: "Synthwave smasher", perk: "+25% gauntlet damage", fur: "#2A1A3A", fur2: "#3A2A5A", back: "#FF3AC8", skin: "#3A2A44", eye: "#2CF4FF", gaunt: "#FF3AC8", glow: "#2CF4FF", price: 0, gems: 90, hp: 1, power: 1, speed: 1.04 },
  { id: "iron", name: "Ironback", title: "Armored juggernaut", perk: "+30% health, -6% speed", fur: "#3A3A3A", fur2: "#4A4A4A", back: "#A8B0BC", skin: "#4A4A4A", eye: "#FF5A3A", gaunt: "#7A8090", glow: "#FF7A5A", price: 14000, gems: 0, hp: 1.3, power: 1.08, speed: 0.94 },
];
export const apeById = (id: ApeId) => APES.find((a) => a.id === id) ?? APES[0];

// ---------------------------------------------------------------- storm gauntlets (fire with FIRE)
export type GauntId = "storm" | "rocket" | "banana" | "arc" | "magma" | "frost" | "boulder" | "laser" | "gatling" | "nova";
export type ShotKind = "bolt" | "rocket" | "lob" | "chain" | "beam" | "gatling";
export interface GauntDef { id: GauntId; name: string; blurb: string; kind: ShotKind; dmg: number; rate: number; splash: number; speed: number; ammo: number; price: number; color: string; color2: string }
export const GAUNTS: GauntDef[] = [
  { id: "storm", name: "Storm Fists", blurb: "Lightning bolts from both fists", kind: "bolt", dmg: 34, rate: 4, splash: 2.5, speed: 70, ammo: 30, price: 0, color: "#5AE8FF", color2: "#2A6AE8" },
  { id: "rocket", name: "Rocket Knuckles", blurb: "Homing knuckle rockets", kind: "rocket", dmg: 70, rate: 1.6, splash: 6, speed: 40, ammo: 14, price: 1800, color: "#FF7A2A", color2: "#5A5A66" },
  { id: "banana", name: "Banana Blaster", blurb: "Lobs exploding bananas", kind: "lob", dmg: 85, rate: 1.4, splash: 7, speed: 30, ammo: 12, price: 2600, color: "#FFE03A", color2: "#7A5A1A" },
  { id: "arc", name: "Arc Chain", blurb: "Lightning that jumps to 4 targets", kind: "chain", dmg: 40, rate: 2.5, splash: 0, speed: 0, ammo: 20, price: 3800, color: "#B07AFF", color2: "#3A2A6A" },
  { id: "magma", name: "Magma Mitts", blurb: "Bursting fireballs", kind: "bolt", dmg: 52, rate: 3, splash: 4, speed: 55, ammo: 24, price: 4800, color: "#FF5A1A", color2: "#5A2A1A" },
  { id: "frost", name: "Frost Cannon", blurb: "Freezes what it hits", kind: "bolt", dmg: 44, rate: 2.8, splash: 3.5, speed: 60, ammo: 24, price: 6200, color: "#9AF2FF", color2: "#3A6A8A" },
  { id: "boulder", name: "Boulder Launcher", blurb: "Hurls huge rocks", kind: "lob", dmg: 160, rate: 0.8, splash: 8, speed: 32, ammo: 8, price: 8200, color: "#A8988A", color2: "#4A3E34" },
  { id: "laser", name: "Laser Eyes", blurb: "A burning beam while you hold", kind: "beam", dmg: 130, rate: 20, splash: 0, speed: 0, ammo: 60, price: 10500, color: "#FF3A5A", color2: "#5A1A2A" },
  { id: "gatling", name: "Volt Gatling", blurb: "A storm of sparks", kind: "gatling", dmg: 16, rate: 14, splash: 1.2, speed: 85, ammo: 120, price: 13000, color: "#FFE07A", color2: "#3A3A44" },
  { id: "nova", name: "Thunder Nova", blurb: "Giant storm orbs that burst", kind: "rocket", dmg: 220, rate: 0.6, splash: 11, speed: 34, ammo: 6, price: 18000, color: "#2CF4FF", color2: "#1A2A6A" },
];
export const gauntById = (id: GauntId) => GAUNTS.find((g) => g.id === id) ?? GAUNTS[0];

// ---------------------------------------------------------------- bombs (thrown with BOMB)
export type BombId = "barrel" | "storm" | "sticky" | "frost" | "cluster" | "vortex";
export interface BombDef { id: BombId; name: string; blurb: string; dmg: number; radius: number; price: number; pack: number; color: string }
export const BOMBS: BombDef[] = [
  { id: "barrel", name: "Fuel Barrel", blurb: "A big fiery blast", dmg: 240, radius: 9, price: 150, pack: 3, color: "#E84A2A" },
  { id: "storm", name: "Storm Keg", blurb: "Lightning blast that stuns", dmg: 200, radius: 10, price: 260, pack: 3, color: "#5AE8FF" },
  { id: "sticky", name: "Banana Bomb", blurb: "Sticks to anything, then pops", dmg: 300, radius: 7, price: 320, pack: 3, color: "#FFE03A" },
  { id: "frost", name: "Frost Keg", blurb: "Freezes the army solid", dmg: 160, radius: 12, price: 380, pack: 3, color: "#9AF2FF" },
  { id: "cluster", name: "Coconut Cluster", blurb: "Splits into six blasts", dmg: 160, radius: 6, price: 520, pack: 2, color: "#8A5A2A" },
  { id: "vortex", name: "Vortex Melon", blurb: "Sucks the army in, then bursts", dmg: 420, radius: 14, price: 900, pack: 2, color: "#5AC83A" },
];
export const bombById = (id: BombId) => BOMBS.find((b) => b.id === id) ?? BOMBS[0];

// ---------------------------------------------------------------- powers
export type PowerId = "rage" | "clap" | "hide" | "storm" | "feast" | "magnet" | "titan" | "slowmo";
export interface PowerDef { id: PowerId; name: string; blurb: string; dur: number; price: number; color: string }
export const POWERS: PowerDef[] = [
  { id: "rage", name: "Rage Mode", blurb: "Double smash damage and faster punches", dur: 12, price: 300, color: "#FF3A3A" },
  { id: "clap", name: "Thunder Clap", blurb: "A shockwave that flattens everything near", dur: 0, price: 260, color: "#5AE8FF" },
  { id: "hide", name: "Iron Hide", blurb: "Take no damage", dur: 10, price: 340, color: "#C8D0DA" },
  { id: "storm", name: "Storm Call", blurb: "Lightning strikes the whole army", dur: 6, price: 480, color: "#B07AFF" },
  { id: "feast", name: "Banana Feast", blurb: "Heals you to full", dur: 0, price: 220, color: "#FFE03A" },
  { id: "magnet", name: "Coin Magnet", blurb: "Pulls in coins from far away", dur: 20, price: 180, color: "#FFB02A" },
  { id: "titan", name: "Titan Size", blurb: "Grow huge: bigger hits, bigger reach", dur: 14, price: 560, color: "#7AFF9A" },
  { id: "slowmo", name: "Time Warp", blurb: "Everything but you slows down", dur: 8, price: 420, color: "#FF9AE8" },
];

// ---------------------------------------------------------------- upgrades
export type UpgradeId = "health" | "hearts" | "power" | "smash" | "speed" | "throw" | "gaunt" | "armor" | "magnet" | "roar";
export interface UpgradeDef { id: UpgradeId; name: string; blurb: string }
export const UPGRADES: UpgradeDef[] = [
  { id: "health", name: "Health", blurb: "+12% health a level" },
  { id: "hearts", name: "Extra hearts", blurb: "+1 heart a level" },
  { id: "power", name: "Strength", blurb: "+10% punch damage a level" },
  { id: "smash", name: "Smash radius", blurb: "Wider slams and claps" },
  { id: "speed", name: "Speed", blurb: "+4% run speed a level" },
  { id: "throw", name: "Throw power", blurb: "+12% thrown car damage a level" },
  { id: "gaunt", name: "Gauntlet power", blurb: "+10% gauntlet damage a level" },
  { id: "armor", name: "Thick fur", blurb: "-5% damage taken a level" },
  { id: "magnet", name: "Coin reach", blurb: "Pick up coins from further away" },
  { id: "roar", name: "Roar", blurb: "The roar recharges faster and reaches further" },
];
export const MAX_UP = 8;
export const upCost = (lv: number) => Math.round(220 * Math.pow(1.62, lv));
export const START_HEARTS = 3;
export const heartsMax = (lv: number) => START_HEARTS + lv;

// ---------------------------------------------------------------- the Vexcorp army
export type FoeId = "trooper" | "rocketeer" | "turret" | "tank" | "artillery" | "chopper" | "jet" | "drone" | "mech" | "walker";
export interface FoeDef { id: FoeId; name: string; hp: number; dmg: number; range: number; rate: number; speed: number; coins: number; air: boolean; size: number; score: number }
export const FOES: Record<FoeId, FoeDef> = {
  trooper: { id: "trooper", name: "Trooper bot", hp: 30, dmg: 4, range: 34, rate: 1.1, speed: 3.2, coins: 4, air: false, size: 1, score: 10 },
  rocketeer: { id: "rocketeer", name: "Rocket bot", hp: 45, dmg: 10, range: 48, rate: 0.35, speed: 2.6, coins: 6, air: false, size: 1.1, score: 15 },
  turret: { id: "turret", name: "Roof turret", hp: 120, dmg: 7, range: 55, rate: 0.9, speed: 0, coins: 12, air: false, size: 1, score: 30 },
  tank: { id: "tank", name: "Battle tank", hp: 320, dmg: 16, range: 60, rate: 0.32, speed: 5, coins: 30, air: false, size: 1, score: 80 },
  artillery: { id: "artillery", name: "Artillery truck", hp: 220, dmg: 22, range: 95, rate: 0.2, speed: 4, coins: 26, air: false, size: 1, score: 70 },
  chopper: { id: "chopper", name: "Gunship", hp: 260, dmg: 6, range: 70, rate: 1.4, speed: 11, coins: 34, air: true, size: 1, score: 90 },
  jet: { id: "jet", name: "Strike jet", hp: 200, dmg: 20, range: 120, rate: 0.25, speed: 46, coins: 40, air: true, size: 1, score: 110 },
  drone: { id: "drone", name: "Swarm drone", hp: 24, dmg: 9, range: 6, rate: 1, speed: 14, coins: 5, air: true, size: 1, score: 12 },
  mech: { id: "mech", name: "Battle mech", hp: 700, dmg: 20, range: 55, rate: 0.5, speed: 3.4, coins: 70, air: false, size: 1, score: 200 },
  walker: { id: "walker", name: "Spider walker", hp: 480, dmg: 14, range: 40, rate: 0.6, speed: 4.6, coins: 50, air: false, size: 1, score: 150 },
};

// ---------------------------------------------------------------- the titans
export type BossId = "colossus" | "dragon" | "excavator" | "scorpion" | "frostgolem" | "hydra" | "crab" | "railtitan" | "gunship" | "magma" | "fortress" | "overlord";
export interface BossDef { id: BossId; name: string; title: string; fly: boolean; size: number; color: string; color2: string; glow: string; moves: string[] }
export const BOSSES: Record<BossId, BossDef> = {
  colossus: { id: "colossus", name: "Iron Colossus", title: "The harbor's giant mech", fly: false, size: 1.1, color: "#5A6A7A", color2: "#E8A02A", glow: "#FF5A2A", moves: ["missiles", "stomp", "laser", "charge"] },
  dragon: { id: "dragon", name: "Neon Wyvern", title: "A robot dragon of light", fly: true, size: 1, color: "#2A2A44", color2: "#FF3AC8", glow: "#2CF4FF", moves: ["breath", "dive", "missiles", "drones"] },
  excavator: { id: "excavator", name: "Digger King", title: "The claw that eats houses", fly: false, size: 1.05, color: "#E8B02A", color2: "#3A3A3A", glow: "#FF5A2A", moves: ["claw", "rocks", "charge", "stomp"] },
  scorpion: { id: "scorpion", name: "Sand Scorpion", title: "Tank with a stinger cannon", fly: false, size: 1, color: "#C89A5A", color2: "#5A4A3A", glow: "#FFD23A", moves: ["sting", "missiles", "charge", "burrow"] },
  frostgolem: { id: "frostgolem", name: "Glacier Golem", title: "A mech of living ice", fly: false, size: 1.1, color: "#9ACCE8", color2: "#F4FAFF", glow: "#2CA8FF", moves: ["icicles", "stomp", "laser", "freeze"] },
  hydra: { id: "hydra", name: "Hydra Core", title: "Three cannon heads on one core", fly: false, size: 1, color: "#3A3A44", color2: "#C83A3A", glow: "#FF9AC0", moves: ["volley", "laser", "missiles", "drones"] },
  crab: { id: "crab", name: "Reef Crusher", title: "A walking fortress crab", fly: false, size: 1.05, color: "#C8503A", color2: "#F2E2A8", glow: "#D2FF7A", moves: ["claw", "bubbles", "charge", "stomp"] },
  railtitan: { id: "railtitan", name: "Rail Titan", title: "An armored engine off its tracks", fly: false, size: 1, color: "#3A3A3A", color2: "#C83A2A", glow: "#FFB02A", moves: ["charge", "cannon", "missiles", "steam"] },
  gunship: { id: "gunship", name: "Thunderbird", title: "The giant twin-rotor gunship", fly: true, size: 1, color: "#3A4A3A", color2: "#E8E0C8", glow: "#FFE07A", moves: ["gatling", "missiles", "drop", "drones"] },
  magma: { id: "magma", name: "Magma Walker", title: "Four legs of molten steel", fly: false, size: 1.05, color: "#2A2224", color2: "#FF5A1A", glow: "#FF7A1A", moves: ["lava", "stomp", "missiles", "laser"] },
  fortress: { id: "fortress", name: "Sky Fortress", title: "An airship bristling with guns", fly: true, size: 1.1, color: "#C8D0DC", color2: "#3A6AE8", glow: "#7AE8FF", moves: ["broadside", "missiles", "laser", "drones"] },
  overlord: { id: "overlord", name: "Vex Overlord", title: "The robot king in the storm", fly: false, size: 1.2, color: "#1A1A20", color2: "#FF2E3A", glow: "#FF2E3A", moves: ["laser", "missiles", "stomp", "drones", "charge"] },
};
export const BOSS_IDS = Object.keys(BOSSES) as BossId[];
