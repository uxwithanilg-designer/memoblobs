// Skybrawl Aces' hangar: 36 planes (12 airframes from wood-and-wire biplanes to rocket planes, three paint jobs each),
// 8 guns, 4 kinds of rockets, 4 kinds of bombs and 7 upgrades, with their prices and numbers.

export type FrameId = "sparrow" | "finch" | "swift" | "gull" | "hornet" | "falcon" | "pelican" | "mantis" | "bison" | "dart" | "arrow" | "comet";
export type Rarity = "common" | "rare" | "epic" | "legendary";
export interface Frame { id: FrameId; name: string; era: string; speed: number; turn: number; armor: number; props: number; span: number; len: number }
export interface Plane { id: string; frame: FrameId; name: string; tagline: string; a: string; b: string; rarity: Rarity; price: number; speed: number; turn: number; armor: number }

export const FRAMES: Frame[] = [
  { id: "sparrow", name: "Sparrow", era: "Wood-and-wire biplane", speed: 0.9, turn: 1.12, armor: 1.0, props: 1, span: 9, len: 7 },
  { id: "finch", name: "Finch", era: "Nimble triplane", speed: 0.88, turn: 1.25, armor: 0.95, props: 1, span: 8, len: 6.4 },
  { id: "swift", name: "Swift", era: "Parasol-wing scout", speed: 1.0, turn: 1.08, armor: 1.0, props: 1, span: 10, len: 7.4 },
  { id: "gull", name: "Gull", era: "Gull-wing fighter", speed: 1.06, turn: 1.1, armor: 1.12, props: 1, span: 10.5, len: 8 },
  { id: "hornet", name: "Hornet", era: "Air-race speedster", speed: 1.24, turn: 0.98, armor: 0.92, props: 1, span: 8, len: 7.6 },
  { id: "falcon", name: "Falcon", era: "Low-wing fighter", speed: 1.16, turn: 1.12, armor: 1.22, props: 1, span: 11, len: 9 },
  { id: "pelican", name: "Pelican", era: "Armoured seaplane", speed: 0.98, turn: 1.0, armor: 1.4, props: 1, span: 12, len: 9 },
  { id: "mantis", name: "Mantis", era: "Twin-boom hunter", speed: 1.16, turn: 1.16, armor: 1.28, props: 1, span: 12, len: 9 },
  { id: "bison", name: "Bison", era: "Heavy twin-engine", speed: 1.12, turn: 0.98, armor: 1.65, props: 2, span: 15, len: 11 },
  { id: "dart", name: "Dart", era: "Canard pusher", speed: 1.26, turn: 1.26, armor: 1.24, props: 1, span: 11, len: 9.5 },
  { id: "arrow", name: "Arrow", era: "Swept-wing jet", speed: 1.45, turn: 1.16, armor: 1.4, props: 0, span: 10, len: 11 },
  { id: "comet", name: "Comet", era: "Rocket interceptor", speed: 1.6, turn: 1.26, armor: 1.45, props: 0, span: 9, len: 10 },
];
export const frameOf = (id: FrameId) => FRAMES.find((f) => f.id === id) ?? FRAMES[0];

const PAINT: [string, string, string, Rarity][][] = [
  [["Sky Blue", "#2F7BD8", "#F2F4F8", "common"], ["Cherry", "#D8343C", "#F6E7C8", "rare"], ["Royal", "#4A3AA8", "#F2C230", "epic"]],
  [["Butter", "#F2C64A", "#2A4A8A", "common"], ["Jungle", "#3A8A4A", "#F2E4B0", "rare"], ["Crimson Ace", "#B81E2A", "#1A1A22", "epic"]],
  [["Seafoam", "#3AB8A8", "#F4F0E4", "common"], ["Tangerine", "#F2843A", "#2A2A3A", "rare"], ["Midnight", "#1E2A58", "#9AD8FF", "epic"]],
  [["Gull Grey", "#8A9AAA", "#F2F2F2", "common"], ["Pine", "#2E6A48", "#F2D25A", "rare"], ["Sunset", "#E8603A", "#6A2A8A", "epic"]],
  [["Racing Red", "#E0282E", "#FFFFFF", "rare"], ["Checker Gold", "#E8B830", "#1E1E1E", "epic"], ["Chrome Comet", "#C8D0DA", "#E83A5A", "legendary"]],
  [["Olive", "#6A7A3A", "#E8E0C0", "rare"], ["Shark", "#5A6A7A", "#E83A3A", "epic"], ["Arctic", "#EEF4F8", "#2A6AC8", "legendary"]],
  [["Coast Guard", "#F2F2F2", "#E8402A", "rare"], ["Lagoon", "#2AA8C8", "#F2E8B0", "epic"], ["Coral Queen", "#F27A8A", "#2A3A6A", "legendary"]],
  [["Mantis Green", "#5AB83A", "#2A2A2A", "rare"], ["Hornet", "#F2C030", "#1A1A1A", "epic"], ["Phantom", "#2A2A38", "#7AE8FF", "legendary"]],
  [["Thunder", "#3A4A6A", "#F2C230", "rare"], ["Desert", "#D8B878", "#7A4A2A", "epic"], ["Iron Bull", "#5A5A62", "#E84A2A", "legendary"]],
  [["Dart White", "#F4F6FA", "#2A8AE8", "epic"], ["Viper", "#2AB86A", "#F2F2F2", "epic"], ["Solar", "#F2A030", "#C82A4A", "legendary"]],
  [["Silver", "#B8C2CC", "#2A5AB8", "epic"], ["Stealth", "#3A4048", "#9A6AF2", "legendary"], ["Golden Arrow", "#E8C048", "#FFFFFF", "legendary"]],
  [["Rocket Red", "#E83A2A", "#F2F2F2", "epic"], ["Nebula", "#5A2AA8", "#3AE8E8", "legendary"], ["Supernova", "#F2F2FA", "#F2B830", "legendary"]],
];
const RAR_K: Record<Rarity, number> = { common: 1, rare: 1.04, epic: 1.08, legendary: 1.12 };
export const PLANES: Plane[] = FRAMES.flatMap((f, fi) => PAINT[fi].map(([nm, a, b, r], li) => {
  const k = fi * 3 + li, m = RAR_K[r];
  const price = k === 0 ? 0 : Math.round((40 * Math.pow(k, 2.2)) / 50) * 50;
  return { id: `${f.id}-${li}`, frame: f.id, name: `${f.name} ${nm}`, tagline: f.era, a, b, rarity: r, price, speed: f.speed * (1 + (m - 1) * 0.5), turn: f.turn * (1 + (m - 1) * 0.5), armor: f.armor * m };
}));
export const planeOf = (id: string) => PLANES.find((p) => p.id === id) ?? PLANES[0];

// ---------------------------------------------------------------- guns
export type GunId = "twin" | "quad" | "cannon" | "buzz" | "scatter" | "lance" | "tesla" | "sun";
export interface Gun { id: GunId; name: string; tagline: string; damage: number; rate: number; speed: number; spread: number; pellets: number; range: number; splash: number; color: number; price: number; kind: "bullet" | "arc" | "beam"; sound: "mg" | "mg2" | "cannon" | "buzz" | "scatter" | "lance" | "tesla" | "beam" }
export const GUNS: Gun[] = [
  { id: "twin", name: "Twin Peashooters", tagline: "Two trusty machine guns", damage: 9, rate: 10, speed: 560, spread: 0.012, pellets: 1, range: 650, splash: 0, color: 0xffe27a, price: 0, kind: "bullet", sound: "mg" },
  { id: "quad", name: "Quad Rattlers", tagline: "Four guns in the wings", damage: 8, rate: 17, speed: 560, spread: 0.016, pellets: 1, range: 650, splash: 0, color: 0xffd04a, price: 900, kind: "bullet", sound: "mg2" },
  { id: "cannon", name: "Thumper Cannon", tagline: "Slow, heavy, exploding shells", damage: 34, rate: 4.2, speed: 520, spread: 0.008, pellets: 1, range: 700, splash: 6, color: 0xff9a3a, price: 2500, kind: "bullet", sound: "cannon" },
  { id: "buzz", name: "Buzzsaw Gatling", tagline: "A spinning storm of lead", damage: 7, rate: 28, speed: 600, spread: 0.02, pellets: 1, range: 640, splash: 0, color: 0xfff08a, price: 6000, kind: "bullet", sound: "buzz" },
  { id: "scatter", name: "Scatter Flak", tagline: "Six pellets a shot, deadly up close", damage: 8, rate: 3.4, speed: 520, spread: 0.06, pellets: 6, range: 420, splash: 0, color: 0xff7a5a, price: 11000, kind: "bullet", sound: "scatter" },
  { id: "lance", name: "Tracer Lance", tagline: "Fast, far-reaching bolts", damage: 22, rate: 8, speed: 950, spread: 0.004, pellets: 1, range: 1000, splash: 0, color: 0x7af0ff, price: 18000, kind: "bullet", sound: "lance" },
  { id: "tesla", name: "Thunder Coil", tagline: "Lightning that jumps between planes", damage: 34, rate: 3, speed: 0, spread: 0, pellets: 1, range: 420, splash: 0, color: 0x9ac8ff, price: 30000, kind: "arc", sound: "tesla" },
  { id: "sun", name: "Sunbeam", tagline: "A burning beam of light", damage: 240, rate: 0, speed: 0, spread: 0, pellets: 1, range: 600, splash: 0, color: 0xffb04a, price: 48000, kind: "beam", sound: "beam" },
];
export const gunOf = (id: GunId) => GUNS.find((g) => g.id === id) ?? GUNS[0];

// ---------------------------------------------------------------- rockets and bombs
export type RocketId = "pop" | "seeker" | "swarm" | "bolt";
export interface Rocket { id: RocketId; name: string; tagline: string; damage: number; splash: number; count: number; homing: number; speed: number; price: number }
export const ROCKETS: Rocket[] = [
  { id: "pop", name: "Pop Rockets", tagline: "Two straight-flying rockets", damage: 70, splash: 12, count: 2, homing: 0, speed: 260, price: 0 },
  { id: "seeker", name: "Seeker", tagline: "Chases the plane in your sights", damage: 120, splash: 12, count: 1, homing: 2.2, speed: 230, price: 3000 },
  { id: "swarm", name: "Swarm Pod", tagline: "Six little homing rockets", damage: 44, splash: 8, count: 6, homing: 2.6, speed: 220, price: 12000 },
  { id: "bolt", name: "Thunderbolt", tagline: "Huge homing rocket for big targets", damage: 360, splash: 30, count: 1, homing: 1.6, speed: 210, price: 30000 },
];
export const rocketOf = (id: RocketId) => ROCKETS.find((r) => r.id === id) ?? ROCKETS[0];
export type BombId = "egg" | "cluster" | "fire" | "bertha";
export interface BombKind { id: BombId; name: string; tagline: string; damage: number; radius: number; price: number }
export const BOMBS: BombKind[] = [
  { id: "egg", name: "Iron Egg", tagline: "A plain, honest bomb", damage: 380, radius: 30, price: 0 },
  { id: "cluster", name: "Cluster Bomb", tagline: "Splits into six bomblets", damage: 110, radius: 18, price: 4000 },
  { id: "fire", name: "Fire Bomb", tagline: "Leaves the ground burning", damage: 200, radius: 40, price: 14000 },
  { id: "bertha", name: "Big Bertha", tagline: "The biggest bang in the hangar", damage: 1300, radius: 72, price: 36000 },
];
export const bombOf = (id: BombId) => BOMBS.find((b) => b.id === id) ?? BOMBS[0];

// ---------------------------------------------------------------- upgrades
export type UpgradeId = "armor" | "engine" | "guns" | "rockets" | "bombs" | "magnet" | "wingmen";
export const MAX_UP = 8;
export const UPGRADES: { id: UpgradeId; name: string; hint: string }[] = [
  { id: "armor", name: "Armour plates", hint: "More health for every plane" },
  { id: "engine", name: "Engine tune", hint: "Faster, and turbo refills sooner" },
  { id: "guns", name: "Gunsmith", hint: "Every gun hits harder" },
  { id: "rockets", name: "Rocket rack", hint: "Carry more rockets" },
  { id: "bombs", name: "Bomb bay", hint: "Carry more bombs" },
  { id: "magnet", name: "Coin magnet", hint: "Pull coins in from farther away" },
  { id: "wingmen", name: "Wingmen", hint: "Friendly pilots fly with you" },
];
export const upCost = (lv: number) => Math.round((120 * Math.pow(1.75, lv)) / 10) * 10;
export const maxHp = (armorLv: number, frameArmor: number) => Math.round(260 * frameArmor * (1 + armorLv * 0.16));
export const rocketCap = (lv: number) => 6 + lv * 2;
export const bombCap = (lv: number) => 4 + lv;
export const magnetR = (lv: number) => 45 + lv * 22;
export const wingCount = (lv: number) => (lv <= 0 ? 0 : Math.min(3, 1 + Math.floor(lv / 3)));
export const gunBoost = (lv: number) => 1 + lv * 0.12;
