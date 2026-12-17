// Vaultstrike: everything the game knows by name — the twelve sky worlds (their blocks, skies, seas, landmarks, weather
// and music), the eight Vaultstrikers, the guns, cube bombs, powers and upgrades, the Glitch Legion's bots and the twelve
// vault bosses. Pure data, no three.js.

export type WorldId = "meadow" | "neon" | "candy" | "frost" | "forge" | "dunes" | "jungle" | "coral" | "orbit" | "hollow" | "crystal" | "citadel";
export type Sea = "clouds" | "grid" | "candy" | "ice" | "lava" | "sand" | "canopy" | "ocean" | "space" | "mist" | "cave" | "storm";
export type Weather = "none" | "pollen" | "rain" | "sparkle" | "snow" | "embers" | "dust" | "leaves" | "bubbles" | "stars" | "fireflies" | "motes" | "storm";
export type Band = "chip" | "synthwave" | "bubblegum" | "aurora" | "industrial" | "desert" | "tribal" | "dub" | "space" | "swing" | "glass" | "dnb";
export type Scale = "major" | "minor" | "dorian" | "mixo" | "lydian" | "penta" | "phryg" | "harm";

export interface WorldDef {
  id: WorldId; name: string; blurb: string; night: boolean;
  sky: [string, string, string]; fog: string; fogNear: number; fogFar: number;
  sun: string; sunI: number; sunDir: [number, number, number]; hemiTop: string; hemiBot: string; amb: number;
  top: [string, string, string]; side: [string, string]; deep: string; trim: string; glow: string;
  sea: Sea; seaA: string; seaB: string; weather: Weather; band: Band; scale: Scale; bpm: number; root: number;
  boss: BossId; foeTint: string; land: string;
}

export const WORLDS: WorldDef[] = [
  { id: "meadow", name: "Skyblock Meadows", blurb: "Grass islands, waterfalls off every edge and windmills over a sea of clouds.", night: false,
    sky: ["#3E8BEA", "#8CC8FF", "#E8F6FF"], fog: "#CFE8FF", fogNear: 70, fogFar: 330, sun: "#FFF1D0", sunI: 2.3, sunDir: [-0.5, 0.8, -0.35], hemiTop: "#CFE8FF", hemiBot: "#7FAF5A", amb: 0.75,
    top: ["#6CC84A", "#5DB83E", "#84D85A"], side: ["#8A5A36", "#77492B"], deep: "#7C7C86", trim: "#FFD23A", glow: "#7CFFB0",
    sea: "clouds", seaA: "#FFFFFF", seaB: "#BFD8F2", weather: "pollen", band: "chip", scale: "major", bpm: 128, root: 60, boss: "megablip", foeTint: "#FF5A4A", land: "meadow" },
  { id: "neon", name: "Neon Grid City", blurb: "A synthwave night: neon towers, flying traffic and a striped sun on the grid.", night: true,
    sky: ["#0B0626", "#3A0E5A", "#FF3E9A"], fog: "#2A0E46", fogNear: 60, fogFar: 300, sun: "#FFB0E0", sunI: 1.4, sunDir: [0.3, 0.55, -0.8], hemiTop: "#7A4AFF", hemiBot: "#1A0A2A", amb: 0.85,
    top: ["#2A2A4A", "#33335A", "#242444"], side: ["#1A1A30", "#141426"], deep: "#0E0E1C", trim: "#2CF4FF", glow: "#FF2EC8",
    sea: "grid", seaA: "#FF2EC8", seaB: "#0A0418", weather: "rain", band: "synthwave", scale: "minor", bpm: 112, root: 57, boss: "hydra", foeTint: "#2CF4FF", land: "neon" },
  { id: "candy", name: "Sugarcloud Isles", blurb: "Pastel candy blocks, lollipop trees, donut islands and candy-cane spires.", night: false,
    sky: ["#FF8AC8", "#FFC0E0", "#FFF0D8"], fog: "#FFD8EC", fogNear: 70, fogFar: 320, sun: "#FFF6E8", sunI: 2.1, sunDir: [0.4, 0.75, -0.5], hemiTop: "#FFE0F0", hemiBot: "#C890E8", amb: 0.85,
    top: ["#FF9AD0", "#FFB8DE", "#F884C4"], side: ["#FFF0D8", "#F6D8B8"], deep: "#C890E8", trim: "#7CF0E0", glow: "#FFE04A",
    sea: "candy", seaA: "#FFE0F4", seaB: "#C8B0FF", weather: "sparkle", band: "bubblegum", scale: "lydian", bpm: 124, root: 62, boss: "golem", foeTint: "#7A4AFF", land: "candy" },
  { id: "frost", name: "Frostbyte Peaks", blurb: "Snow blocks and ice bridges under green aurora ribbons and ice spires.", night: true,
    sky: ["#081830", "#1E4A6E", "#7EC8C8"], fog: "#3E6A88", fogNear: 50, fogFar: 260, sun: "#CFF0FF", sunI: 1.3, sunDir: [-0.3, 0.6, -0.75], hemiTop: "#A8E0FF", hemiBot: "#2A4A6A", amb: 0.9,
    top: ["#F4FAFF", "#E4F0FA", "#FFFFFF"], side: ["#9ACCEA", "#86B8DA"], deep: "#5A7A9A", trim: "#7CF0FF", glow: "#7CFFC8",
    sea: "ice", seaA: "#DFF4FF", seaB: "#6AA8D8", weather: "snow", band: "aurora", scale: "dorian", bpm: 118, root: 59, boss: "titan", foeTint: "#FF7A2A", land: "frost" },
  { id: "forge", name: "Magma Forge", blurb: "Obsidian blocks over a lava sea, a roaring volcano and rivers of fire.", night: true,
    sky: ["#1A0606", "#5A140A", "#FF6A1A"], fog: "#4A140A", fogNear: 45, fogFar: 240, sun: "#FFB070", sunI: 1.6, sunDir: [0.5, 0.5, -0.6], hemiTop: "#FF8A4A", hemiBot: "#2A0A06", amb: 0.8,
    top: ["#3A2A2E", "#2E2226", "#46323A"], side: ["#22181C", "#1A1216"], deep: "#120C0E", trim: "#FF7A1A", glow: "#FFB02A",
    sea: "lava", seaA: "#FF5A0A", seaB: "#5A0A02", weather: "embers", band: "industrial", scale: "phryg", bpm: 136, root: 52, boss: "crusher", foeTint: "#5AF2FF", land: "forge" },
  { id: "dunes", name: "Data Dunes", blurb: "Sandstone vaults over a golden desert of voxel pyramids and heat haze.", night: false,
    sky: ["#3E9AE8", "#A8D8F0", "#FFE8B8"], fog: "#F2DEB0", fogNear: 60, fogFar: 300, sun: "#FFE8B0", sunI: 2.6, sunDir: [0.6, 0.85, -0.2], hemiTop: "#FFF0C8", hemiBot: "#C89A5A", amb: 0.7,
    top: ["#F2D08A", "#E8C478", "#F8DC9A"], side: ["#D8A860", "#C8984E"], deep: "#A8784A", trim: "#2CC8FF", glow: "#FFD23A",
    sea: "sand", seaA: "#F2C878", seaB: "#C88A48", weather: "dust", band: "desert", scale: "harm", bpm: 122, root: 57, boss: "sphinx", foeTint: "#9A4AFF", land: "dunes" },
  { id: "jungle", name: "Canopy Ruins", blurb: "Mossy temple blocks, giant trees, vines and waterfalls in a green haze.", night: false,
    sky: ["#4A9A7A", "#A8D8B0", "#E8F8D8"], fog: "#A8D0A0", fogNear: 45, fogFar: 230, sun: "#FFF4C8", sunI: 2.0, sunDir: [-0.4, 0.8, -0.4], hemiTop: "#D8F0C8", hemiBot: "#3A6A2A", amb: 0.75,
    top: ["#5AA83A", "#4A982E", "#6AB84A"], side: ["#8A8A72", "#7A7A62"], deep: "#5A5A4A", trim: "#FFB02A", glow: "#B0FF5A",
    sea: "canopy", seaA: "#3A7A2A", seaB: "#1E4A1A", weather: "leaves", band: "tribal", scale: "mixo", bpm: 120, root: 55, boss: "colossus", foeTint: "#FF4AA8", land: "jungle" },
  { id: "coral", name: "Coral Abyss", blurb: "Sunken coral blocks, light rays, giant jellyfish and rising bubbles.", night: false,
    sky: ["#04304A", "#0A6A8A", "#5AD8D0"], fog: "#0E6078", fogNear: 35, fogFar: 200, sun: "#C8FFF4", sunI: 1.6, sunDir: [0.2, 0.95, -0.2], hemiTop: "#7AF0E8", hemiBot: "#0A2A3A", amb: 0.95,
    top: ["#F27A6A", "#FF9A7A", "#E86A8A"], side: ["#E8D8B0", "#D8C89A"], deep: "#7A8A9A", trim: "#FFD23A", glow: "#5AF2FF",
    sea: "ocean", seaA: "#0A5A7A", seaB: "#02203A", weather: "bubbles", band: "dub", scale: "dorian", bpm: 100, root: 58, boss: "angler", foeTint: "#FFE04A", land: "coral" },
  { id: "orbit", name: "Cyber Orbit", blurb: "Station decks in orbit: a blue planet below, rings, satellites and stars.", night: true,
    sky: ["#02020A", "#0A0A24", "#1A2A5A"], fog: "#0A0E24", fogNear: 90, fogFar: 420, sun: "#FFFFFF", sunI: 2.4, sunDir: [0.7, 0.4, -0.4], hemiTop: "#9AB0FF", hemiBot: "#0A0A1A", amb: 0.7,
    top: ["#C8D0DA", "#B8C0CC", "#D8DEE8"], side: ["#5A6474", "#4A5464"], deep: "#2A3040", trim: "#FF8A1A", glow: "#5AA8FF",
    sea: "space", seaA: "#2A6AE8", seaB: "#0A1A4A", weather: "stars", band: "space", scale: "lydian", bpm: 130, root: 61, boss: "sentinel", foeTint: "#FF2E5A", land: "orbit" },
  { id: "hollow", name: "Haunted Hollow", blurb: "Purple night, a giant moon, crooked trees, floating lanterns and bats.", night: true,
    sky: ["#0E0620", "#2E1248", "#7A3A8A"], fog: "#2A1440", fogNear: 40, fogFar: 220, sun: "#E8D8FF", sunI: 1.2, sunDir: [-0.6, 0.6, -0.5], hemiTop: "#9A7AE8", hemiBot: "#1A0A2A", amb: 0.85,
    top: ["#4A3A5A", "#3E304E", "#564666"], side: ["#2E2436", "#261E2E"], deep: "#18121E", trim: "#FF8A1A", glow: "#7CFF5A",
    sea: "mist", seaA: "#5A3A7A", seaB: "#1A0A2A", weather: "fireflies", band: "swing", scale: "harm", bpm: 116, root: 56, boss: "king", foeTint: "#7CFF5A", land: "hollow" },
  { id: "crystal", name: "Crystal Caverns", blurb: "A cave the size of a sky: glowing crystal forests, stalactites and veins of light.", night: true,
    sky: ["#06041A", "#1A0E3A", "#3A2A7A"], fog: "#1E1446", fogNear: 40, fogFar: 230, sun: "#C8B0FF", sunI: 1.3, sunDir: [0.2, 0.9, -0.3], hemiTop: "#B09AFF", hemiBot: "#0A0820", amb: 0.95,
    top: ["#6A6A8A", "#5E5E7E", "#76769A"], side: ["#3E3A5A", "#34304E"], deep: "#201C34", trim: "#E85AFF", glow: "#5AF2FF",
    sea: "cave", seaA: "#7A4AFF", seaB: "#0A0620", weather: "motes", band: "glass", scale: "lydian", bpm: 126, root: 63, boss: "wyrm", foeTint: "#FFB02A", land: "crystal" },
  { id: "citadel", name: "Overclock Citadel", blurb: "The Legion's storm fortress: red tech towers, lightning and a giant clockwork core.", night: true,
    sky: ["#0A0406", "#2A0A10", "#8A1A1A"], fog: "#2A0A0E", fogNear: 45, fogFar: 250, sun: "#FFC0B0", sunI: 1.5, sunDir: [0.4, 0.6, -0.7], hemiTop: "#FF6A5A", hemiBot: "#1A0606", amb: 0.8,
    top: ["#4A4E58", "#3E424C", "#565A66"], side: ["#2A2C34", "#22242A"], deep: "#141418", trim: "#FF2E3A", glow: "#FFD23A",
    sea: "storm", seaA: "#3A0A10", seaB: "#0A0204", weather: "storm", band: "dnb", scale: "minor", bpm: 172, root: 53, boss: "overclock", foeTint: "#FFD23A", land: "citadel" },
];
export const worldById = (id: WorldId) => WORLDS.find((w) => w.id === id)!;

// ---------------------------------------------------------------- heroes
export type HeroId = "pixa" | "bricks" | "zed" | "mochi" | "juno" | "flint" | "ozzy" | "sable";
export type Hat = "cap" | "helmet" | "hood" | "bun" | "ears" | "mohawk" | "beanie" | "visor";
export interface HeroDef {
  id: HeroId; name: string; title: string; perk: string; price: number; gems: number;
  skin: string; hair: string; shirt: string; shirt2: string; pants: string; boots: string; eye: string; hat: Hat; hatC: string; hatC2: string;
  hp: number; hearts: number; speed: number; jump: number; dmg: number; reload: number; magnet: number; bombs: number; crit: number;
}
export const HEROES: HeroDef[] = [
  { id: "pixa", name: "Pixa", title: "Vault Runner", perk: "Balanced all-rounder", price: 0, gems: 0, skin: "#FFD2A8", hair: "#5A3A2A", shirt: "#2C8CFF", shirt2: "#FFD23A", pants: "#2A2E48", boots: "#1A1A24", eye: "#2A6AE8", hat: "cap", hatC: "#FF4A5A", hatC2: "#FFFFFF", hp: 100, hearts: 0, speed: 1, jump: 1, dmg: 1, reload: 1, magnet: 1, bombs: 0, crit: 0 },
  { id: "bricks", name: "Bricks", title: "Block Tank", perk: "+40 health, +1 heart", price: 2400, gems: 0, skin: "#C88A5A", hair: "#2A1A12", shirt: "#E8742A", shirt2: "#3A3A44", pants: "#3A4A2A", boots: "#2A1E14", eye: "#3A2A1A", hat: "helmet", hatC: "#FFC83A", hatC2: "#3A3A44", hp: 140, hearts: 1, speed: 0.94, jump: 0.96, dmg: 1, reload: 1, magnet: 1, bombs: 0, crit: 0 },
  { id: "zed", name: "Zed", title: "Speed Glitch", perk: "+15% speed, higher jumps", price: 3600, gems: 0, skin: "#F2C8A0", hair: "#E8E8F0", shirt: "#1E1E2A", shirt2: "#2CF4FF", pants: "#14141E", boots: "#2CF4FF", eye: "#2CF4FF", hat: "visor", hatC: "#2CF4FF", hatC2: "#14141E", hp: 95, hearts: 0, speed: 1.15, jump: 1.1, dmg: 1, reload: 1, magnet: 1, bombs: 0, crit: 0 },
  { id: "mochi", name: "Mochi", title: "Coin Cat", perk: "Big coin magnet, +10% coins", price: 4800, gems: 0, skin: "#FFE8D8", hair: "#FFFFFF", shirt: "#FF8AC8", shirt2: "#FFFFFF", pants: "#7A4AFF", boots: "#FFFFFF", eye: "#2A1A2A", hat: "ears", hatC: "#FFFFFF", hatC2: "#FF8AC8", hp: 100, hearts: 0, speed: 1.02, jump: 1, dmg: 1, reload: 1, magnet: 1.8, bombs: 0, crit: 0 },
  { id: "juno", name: "Juno", title: "Sky Acrobat", perk: "Triple jump, softer landings", price: 6400, gems: 0, skin: "#8A5A3A", hair: "#1A0E0A", shirt: "#5AF29A", shirt2: "#FFFFFF", pants: "#1E3A5A", boots: "#FFFFFF", eye: "#1A0E0A", hat: "bun", hatC: "#1A0E0A", hatC2: "#FF4A8A", hp: 100, hearts: 0, speed: 1.05, jump: 1.18, dmg: 1, reload: 1, magnet: 1, bombs: 0, crit: 0 },
  { id: "flint", name: "Flint", title: "Demolition Ace", perk: "+2 bomb slots, bigger blasts", price: 8000, gems: 0, skin: "#E8B088", hair: "#C83A1A", shirt: "#3A4A2A", shirt2: "#FF7A1A", pants: "#2A2A22", boots: "#1A1410", eye: "#2A6A2A", hat: "mohawk", hatC: "#FF5A1A", hatC2: "#C83A1A", hp: 110, hearts: 0, speed: 1, jump: 1, dmg: 1.05, reload: 1, magnet: 1, bombs: 2, crit: 0 },
  { id: "ozzy", name: "Ozzy", title: "Trigger Happy", perk: "Faster reloads and fire rate", price: 0, gems: 40, skin: "#FFD8B0", hair: "#3A2A5A", shirt: "#7A4AFF", shirt2: "#FFD23A", pants: "#2A1A3A", boots: "#FFD23A", eye: "#7A4AFF", hat: "beanie", hatC: "#FFD23A", hatC2: "#7A4AFF", hp: 100, hearts: 0, speed: 1.03, jump: 1, dmg: 1, reload: 0.7, magnet: 1, bombs: 0, crit: 0 },
  { id: "sable", name: "Sable", title: "Shadow Sniper", perk: "+25% damage, deadly headshots", price: 0, gems: 80, skin: "#C8A0E8", hair: "#14101E", shirt: "#14101E", shirt2: "#E85AFF", pants: "#0E0A14", boots: "#E85AFF", eye: "#E85AFF", hat: "hood", hatC: "#24182E", hatC2: "#E85AFF", hp: 105, hearts: 1, speed: 1.06, jump: 1.05, dmg: 1.25, reload: 1, magnet: 1, bombs: 0, crit: 0.5 },
];
export const heroById = (id: HeroId) => HEROES.find((h) => h.id === id) ?? HEROES[0];

// ---------------------------------------------------------------- guns
export type GunId = "blip" | "pulse" | "scatter" | "bolt" | "brick" | "nova" | "rail" | "ember" | "volt" | "cube" | "prism" | "gloop";
export type GunKind = "hitscan" | "rocket" | "flame" | "beam" | "arc" | "gloop";
export interface GunDef {
  id: GunId; name: string; blurb: string; kind: GunKind; dmg: number; rpm: number; mag: number; reload: number; spread: number; pellets: number;
  range: number; auto: boolean; zoom: number; price: number; color: string; color2: string; recoil: number; pierce: number; splash: number; sound: string; len: number;
}
export const GUNS: GunDef[] = [
  { id: "blip", name: "Blip Pistol", blurb: "Snappy starter sidearm", kind: "hitscan", dmg: 22, rpm: 300, mag: 14, reload: 1.0, spread: 0.012, pellets: 1, range: 90, auto: false, zoom: 1.2, price: 0, color: "#2C8CFF", color2: "#FFD23A", recoil: 0.6, pierce: 0, splash: 0, sound: "blip", len: 0.5 },
  { id: "pulse", name: "Pulse SMG", blurb: "Hose of plasma pellets", kind: "hitscan", dmg: 13, rpm: 780, mag: 36, reload: 1.3, spread: 0.03, pellets: 1, range: 70, auto: true, zoom: 1.25, price: 900, color: "#5AF29A", color2: "#1E1E2A", recoil: 0.35, pierce: 0, splash: 0, sound: "pulse", len: 0.7 },
  { id: "scatter", name: "Scatter Cube", blurb: "Point-blank voxel shotgun", kind: "hitscan", dmg: 11, rpm: 80, mag: 6, reload: 1.6, spread: 0.11, pellets: 9, range: 32, auto: false, zoom: 1.15, price: 1500, color: "#FF7A1A", color2: "#3A2A1E", recoil: 2.6, pierce: 0, splash: 0, sound: "scatter", len: 0.85 },
  { id: "bolt", name: "Bolt Rifle", blurb: "Burst-accurate battle rifle", kind: "hitscan", dmg: 30, rpm: 460, mag: 24, reload: 1.5, spread: 0.008, pellets: 1, range: 120, auto: true, zoom: 1.6, price: 2200, color: "#FFD23A", color2: "#2A2E48", recoil: 0.8, pierce: 0, splash: 0, sound: "bolt", len: 0.95 },
  { id: "brick", name: "Brick Minigun", blurb: "Spins up a wall of lead", kind: "hitscan", dmg: 11, rpm: 1200, mag: 140, reload: 2.6, spread: 0.045, pellets: 1, range: 80, auto: true, zoom: 1.1, price: 3400, color: "#C8C8D8", color2: "#FF4A5A", recoil: 0.25, pierce: 0, splash: 0, sound: "brick", len: 1.0 },
  { id: "nova", name: "Nova Sniper", blurb: "One shot, one bot", kind: "hitscan", dmg: 150, rpm: 55, mag: 5, reload: 2.0, spread: 0.002, pellets: 1, range: 260, auto: false, zoom: 3.2, price: 4200, color: "#7A4AFF", color2: "#E8E8F0", recoil: 3.2, pierce: 1, splash: 0, sound: "nova", len: 1.25 },
  { id: "rail", name: "Rail Lancer", blurb: "Charged slug pierces lines of bots", kind: "hitscan", dmg: 90, rpm: 90, mag: 8, reload: 1.8, spread: 0.003, pellets: 1, range: 200, auto: false, zoom: 2.0, price: 5200, color: "#2CF4FF", color2: "#14141E", recoil: 2.4, pierce: 6, splash: 0, sound: "rail", len: 1.1 },
  { id: "ember", name: "Ember Thrower", blurb: "Short cone of voxel fire", kind: "flame", dmg: 7, rpm: 900, mag: 120, reload: 2.2, spread: 0.12, pellets: 1, range: 15, auto: true, zoom: 1.05, price: 3000, color: "#FF5A1A", color2: "#3A3A44", recoil: 0.1, pierce: 3, splash: 1.6, sound: "ember", len: 0.95 },
  { id: "volt", name: "Volt Arc", blurb: "Lightning that chains bot to bot", kind: "arc", dmg: 26, rpm: 360, mag: 30, reload: 1.6, spread: 0.0, pellets: 1, range: 40, auto: true, zoom: 1.15, price: 6000, color: "#BFD8FF", color2: "#2A3A6A", recoil: 0.4, pierce: 0, splash: 0, sound: "volt", len: 0.85 },
  { id: "cube", name: "Cube Launcher", blurb: "Rocket cubes with big splash", kind: "rocket", dmg: 120, rpm: 70, mag: 4, reload: 2.2, spread: 0.0, pellets: 1, range: 160, auto: false, zoom: 1.2, price: 6800, color: "#FF4A5A", color2: "#2A2A34", recoil: 2.8, pierce: 0, splash: 5, sound: "cube", len: 1.15 },
  { id: "prism", name: "Prism Beam", blurb: "Continuous laser that melts armor", kind: "beam", dmg: 140, rpm: 600, mag: 100, reload: 2.0, spread: 0.0, pellets: 1, range: 70, auto: true, zoom: 1.2, price: 8600, color: "#E85AFF", color2: "#FFFFFF", recoil: 0.05, pierce: 0, splash: 0, sound: "prism", len: 1.0 },
  { id: "gloop", name: "Gloop Cannon", blurb: "Sticky blobs slow and splash", kind: "gloop", dmg: 48, rpm: 200, mag: 12, reload: 1.7, spread: 0.01, pellets: 1, range: 90, auto: true, zoom: 1.15, price: 7400, color: "#B0FF5A", color2: "#3A2A5A", recoil: 1.2, pierce: 0, splash: 3, sound: "gloop", len: 0.95 },
];
export const gunById = (id: GunId) => GUNS.find((g) => g.id === id) ?? GUNS[0];

// ---------------------------------------------------------------- bombs
export type BombId = "frag" | "sticky" | "frost" | "shock" | "cluster" | "void";
export interface BombDef { id: BombId; name: string; blurb: string; price: number; pack: number; dmg: number; radius: number; color: string; fuse: number }
export const BOMBS: BombDef[] = [
  { id: "frag", name: "Frag Cube", blurb: "Classic boom", price: 120, pack: 3, dmg: 140, radius: 6, color: "#3A4A2A", fuse: 1.3 },
  { id: "sticky", name: "Sticky Cube", blurb: "Sticks to bots, then pops", price: 180, pack: 3, dmg: 170, radius: 5, color: "#B0FF5A", fuse: 1.4 },
  { id: "frost", name: "Frost Cube", blurb: "Freezes everything near it", price: 200, pack: 3, dmg: 60, radius: 7, color: "#9AE8FF", fuse: 1.1 },
  { id: "shock", name: "Shock Cube", blurb: "Chains lightning to every bot", price: 240, pack: 3, dmg: 110, radius: 9, color: "#BFD8FF", fuse: 1.1 },
  { id: "cluster", name: "Cluster Cube", blurb: "Splits into five blasts", price: 300, pack: 2, dmg: 90, radius: 5, color: "#FF7A1A", fuse: 1.2 },
  { id: "void", name: "Void Cube", blurb: "A tiny black hole pulls them in", price: 420, pack: 2, dmg: 220, radius: 10, color: "#7A4AFF", fuse: 1.6 },
];
export const bombById = (id: BombId) => BOMBS.find((b) => b.id === id) ?? BOMBS[0];

// ---------------------------------------------------------------- powers
export type PowerId = "overdrive" | "shield" | "haste" | "magnet" | "jetpack" | "bullettime" | "ghost" | "ammo";
export interface PowerDef { id: PowerId; name: string; blurb: string; dur: number; price: number; color: string; icon: string }
export const POWERS: PowerDef[] = [
  { id: "overdrive", name: "Overdrive", blurb: "Double damage", dur: 12, price: 260, color: "#FF4A5A", icon: "⚡" },
  { id: "shield", name: "Bubble Shield", blurb: "Blocks all damage", dur: 10, price: 240, color: "#5AF2FF", icon: "🛡" },
  { id: "haste", name: "Haste", blurb: "Run and jump faster", dur: 14, price: 180, color: "#FFD23A", icon: "»" },
  { id: "magnet", name: "Coin Magnet", blurb: "Pulls in every coin", dur: 18, price: 160, color: "#FFB02A", icon: "◎" },
  { id: "jetpack", name: "Jetpack", blurb: "Fly over the course", dur: 9, price: 320, color: "#FF8A1A", icon: "▲" },
  { id: "bullettime", name: "Bullet Time", blurb: "The world slows down", dur: 7, price: 300, color: "#B07AFF", icon: "◔" },
  { id: "ghost", name: "Glitch Cloak", blurb: "Bots lose sight of you", dur: 9, price: 280, color: "#C8C8FF", icon: "◌" },
  { id: "ammo", name: "Ammo Storm", blurb: "No reloads, faster fire", dur: 12, price: 220, color: "#5AF29A", icon: "∞" },
];
export const powerById = (id: PowerId) => POWERS.find((p) => p.id === id)!;

// ---------------------------------------------------------------- upgrades
export type UpgradeId = "health" | "hearts" | "damage" | "reload" | "ammo" | "speed" | "jump" | "magnet" | "bombs" | "armor";
export interface UpgradeDef { id: UpgradeId; name: string; blurb: string }
export const UPGRADES: UpgradeDef[] = [
  { id: "health", name: "Health", blurb: "+12 max health a level" },
  { id: "hearts", name: "Extra Heart", blurb: "+1 heart (respawn) a level" },
  { id: "damage", name: "Damage", blurb: "+8% gun damage a level" },
  { id: "reload", name: "Reload", blurb: "-7% reload time a level" },
  { id: "ammo", name: "Mag Size", blurb: "+10% magazine a level" },
  { id: "speed", name: "Sprint", blurb: "+3% run speed a level" },
  { id: "jump", name: "Jet Boots", blurb: "+4% jump a level" },
  { id: "magnet", name: "Magnet", blurb: "Collect coins from further" },
  { id: "bombs", name: "Bomb Belt", blurb: "+1 free Frag Cube every stage a level" },
  { id: "armor", name: "Armor", blurb: "-5% damage taken a level" },
];
export const MAX_UP = 8;
export const upCost = (lv: number) => Math.round(260 * Math.pow(1.62, lv));
export const START_HEARTS = 3;
export const heartsMax = (lv: number, hero: HeroId) => START_HEARTS + lv + heroById(hero).hearts;

// ---------------------------------------------------------------- the Glitch Legion
export type FoeId = "grunt" | "rusher" | "sniper" | "bulwark" | "drone" | "bomber" | "turret" | "brute" | "medic" | "spider";
export interface FoeDef {
  id: FoeId; name: string; hp: number; speed: number; dmg: number; range: number; rate: number; fly: boolean; size: number; coins: number;
  shot: "bolt" | "laser" | "lob" | "melee" | "spray" | "none"; color: string; color2: string; eye: string;
}
export const FOES: Record<FoeId, FoeDef> = {
  grunt: { id: "grunt", name: "Blipbot", hp: 60, speed: 3.2, dmg: 7, range: 40, rate: 1.6, fly: false, size: 1, coins: 3, shot: "bolt", color: "#D8DEE8", color2: "#5A6474", eye: "#FF3A3A" },
  rusher: { id: "rusher", name: "Zipper", hp: 45, speed: 8.5, dmg: 14, range: 2.2, rate: 0.9, fly: false, size: 0.85, coins: 3, shot: "melee", color: "#FFD23A", color2: "#3A3A44", eye: "#FF3A3A" },
  sniper: { id: "sniper", name: "Longeye", hp: 55, speed: 2.2, dmg: 26, range: 120, rate: 4.2, fly: false, size: 1.05, coins: 5, shot: "laser", color: "#3A4A6A", color2: "#9AB0D0", eye: "#FF2E5A" },
  bulwark: { id: "bulwark", name: "Bulwark", hp: 220, speed: 2.0, dmg: 10, range: 30, rate: 1.4, fly: false, size: 1.35, coins: 8, shot: "spray", color: "#5A6A4A", color2: "#C8C8A0", eye: "#FFB02A" },
  drone: { id: "drone", name: "Buzz", hp: 35, speed: 6, dmg: 6, range: 35, rate: 1.1, fly: true, size: 0.7, coins: 3, shot: "bolt", color: "#E8E8F0", color2: "#2A2E48", eye: "#2CF4FF" },
  bomber: { id: "bomber", name: "Boomcap", hp: 80, speed: 2.6, dmg: 22, range: 32, rate: 3.0, fly: false, size: 1.1, coins: 5, shot: "lob", color: "#C83A2A", color2: "#2A2A2A", eye: "#FFD23A" },
  turret: { id: "turret", name: "Sentry", hp: 120, speed: 0, dmg: 6, range: 55, rate: 0.35, fly: false, size: 1, coins: 6, shot: "bolt", color: "#5A6474", color2: "#FFD23A", eye: "#FF3A3A" },
  brute: { id: "brute", name: "Smasher", hp: 420, speed: 3.6, dmg: 30, range: 3.2, rate: 1.6, fly: false, size: 1.9, coins: 14, shot: "melee", color: "#7A3A3A", color2: "#2A1A1A", eye: "#FFD23A" },
  medic: { id: "medic", name: "Patchbot", hp: 70, speed: 3, dmg: 4, range: 30, rate: 1.8, fly: false, size: 0.95, coins: 6, shot: "bolt", color: "#F4F4F8", color2: "#5AF29A", eye: "#5AF29A" },
  spider: { id: "spider", name: "Skitter", hp: 30, speed: 7.5, dmg: 18, range: 2.4, rate: 0.8, fly: false, size: 0.7, coins: 2, shot: "melee", color: "#2A2A34", color2: "#FF4A5A", eye: "#FF4A5A" },
};

// ---------------------------------------------------------------- vault bosses
export type BossId = "megablip" | "hydra" | "golem" | "titan" | "crusher" | "sphinx" | "colossus" | "angler" | "sentinel" | "king" | "wyrm" | "overclock";
export type BossMove = "ring" | "spray" | "slam" | "sweep" | "missiles" | "summon" | "charge" | "rain" | "nova";
export interface BossDef { id: BossId; name: string; title: string; hp: number; color: string; color2: string; glow: string; moves: BossMove[]; size: number; fly: boolean }
export const BOSSES: Record<BossId, BossDef> = {
  megablip: { id: "megablip", name: "MEGA BLIP", title: "Guardian of the Meadow Vault", hp: 2600, color: "#D8DEE8", color2: "#5A6474", glow: "#FF3A3A", moves: ["spray", "slam", "summon", "ring"], size: 1, fly: false },
  hydra: { id: "hydra", name: "NEON HYDRA", title: "Three heads, one grid", hp: 3000, color: "#2A2A4A", color2: "#FF2EC8", glow: "#2CF4FF", moves: ["sweep", "spray", "missiles", "ring"], size: 1.1, fly: true },
  golem: { id: "golem", name: "SUGAR GOLEM", title: "Sweetest crush in the sky", hp: 3400, color: "#FF9AD0", color2: "#FFF0D8", glow: "#FFE04A", moves: ["slam", "rain", "summon", "charge"], size: 1.2, fly: false },
  titan: { id: "titan", name: "FROST TITAN", title: "The cold core of Frostbyte", hp: 3800, color: "#E4F0FA", color2: "#6AA8D8", glow: "#7CF0FF", moves: ["rain", "slam", "sweep", "ring"], size: 1.25, fly: false },
  crusher: { id: "crusher", name: "MAGMA CRUSHER", title: "Forge-born demolisher", hp: 4300, color: "#3A2A2E", color2: "#FF7A1A", glow: "#FFB02A", moves: ["charge", "slam", "missiles", "nova"], size: 1.3, fly: false },
  sphinx: { id: "sphinx", name: "DATA SPHINX", title: "Riddle of the dunes", hp: 4700, color: "#F2D08A", color2: "#2CC8FF", glow: "#2CC8FF", moves: ["sweep", "summon", "ring", "rain"], size: 1.3, fly: false },
  colossus: { id: "colossus", name: "VINE COLOSSUS", title: "Root of the canopy", hp: 5200, color: "#4A982E", color2: "#8A8A72", glow: "#B0FF5A", moves: ["slam", "spray", "summon", "nova"], size: 1.35, fly: false },
  angler: { id: "angler", name: "ABYSS ANGLER", title: "Lure of the deep", hp: 5600, color: "#0A4A6A", color2: "#F27A6A", glow: "#FFE04A", moves: ["charge", "ring", "missiles", "sweep"], size: 1.3, fly: true },
  sentinel: { id: "sentinel", name: "ORBIT SENTINEL", title: "Eye above the planet", hp: 6100, color: "#C8D0DA", color2: "#FF8A1A", glow: "#5AA8FF", moves: ["sweep", "missiles", "nova", "ring"], size: 1.3, fly: true },
  king: { id: "king", name: "HOLLOW KING", title: "Crowned in lantern light", hp: 6600, color: "#3E304E", color2: "#FF8A1A", glow: "#7CFF5A", moves: ["summon", "rain", "ring", "charge"], size: 1.35, fly: false },
  wyrm: { id: "wyrm", name: "PRISM WYRM", title: "Coils of living crystal", hp: 7200, color: "#6A6A8A", color2: "#E85AFF", glow: "#5AF2FF", moves: ["sweep", "nova", "missiles", "rain"], size: 1.4, fly: true },
  overclock: { id: "overclock", name: "THE OVERCLOCK", title: "Master of the Glitch Legion", hp: 8200, color: "#2A2C34", color2: "#FF2E3A", glow: "#FFD23A", moves: ["nova", "sweep", "missiles", "summon", "slam", "ring"], size: 1.5, fly: false },
};

export const SHOP_GEMS_PER_BOSS = 2;
