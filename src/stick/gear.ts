// Stickman Neonstrike's gear: the stickman heroes (body colour, glow, trail and their strengths), the blades you swing,
// the guns that fire by themselves, the special bombs and the upgrades. Prices are in gems.

export interface Hero { id: string; name: string; tagline: string; body: string; glow: string; price: number; hp: number; dmg: number; speed: number }
export const HEROES: Hero[] = [
  { id: "nova", name: "Nova", tagline: "The white flash. Balanced and quick.", body: "#F4FBFF", glow: "#5AF0FF", price: 0, hp: 1, dmg: 1, speed: 1 },
  { id: "blaze", name: "Blaze", tagline: "Hot-headed. Hits harder.", body: "#FFB070", glow: "#FF6A2A", price: 2500, hp: 1, dmg: 1.15, speed: 1 },
  { id: "jade", name: "Jade", tagline: "Tough as bamboo.", body: "#9AFFC0", glow: "#2AE88A", price: 4000, hp: 1.25, dmg: 1, speed: 0.98 },
  { id: "vex", name: "Vex", tagline: "Fast feet, sharp edge.", body: "#FFB0EE", glow: "#FF4AD8", price: 6000, hp: 0.95, dmg: 1.1, speed: 1.15 },
  { id: "frost", name: "Frost", tagline: "Cold, calm, armoured.", body: "#D8F4FF", glow: "#7AC8FF", price: 9000, hp: 1.35, dmg: 1.05, speed: 1 },
  { id: "volt", name: "Volt", tagline: "Lightning reflexes.", body: "#FFF4A0", glow: "#FFE03A", price: 13000, hp: 1.1, dmg: 1.15, speed: 1.18 },
  { id: "ruby", name: "Ruby", tagline: "The crimson duelist.", body: "#FF9A9A", glow: "#FF3A4A", price: 18000, hp: 1.2, dmg: 1.3, speed: 1.05 },
  { id: "echo", name: "Echo", tagline: "Shadow of the void.", body: "#D8B8FF", glow: "#A05AFF", price: 25000, hp: 1.3, dmg: 1.3, speed: 1.12 },
  { id: "onyx", name: "Onyx", tagline: "Black steel, golden edge.", body: "#3A3A44", glow: "#FFC83A", price: 34000, hp: 1.5, dmg: 1.4, speed: 1.08 },
  { id: "prism", name: "Prism", tagline: "Every colour at once. The legend.", body: "#FFFFFF", glow: "#FF8AF0", price: 48000, hp: 1.6, dmg: 1.55, speed: 1.15 },
];
export const heroOf = (id: string) => HEROES.find((h) => h.id === id) ?? HEROES[0];

export type BladeId = "katana" | "daggers" | "spear" | "axe" | "scythe" | "hammer";
export interface Blade { id: BladeId; name: string; tagline: string; color: string; price: number; damage: number; reach: number; speed: number; len: number; wide: boolean }
export const BLADES: Blade[] = [
  { id: "katana", name: "Neon Katana", tagline: "Fast three-hit combos.", color: "#5AF0FF", price: 0, damage: 42, reach: 2.5, speed: 1, len: 1.25, wide: false },
  { id: "daggers", name: "Twin Fangs", tagline: "Very fast, short reach.", color: "#9AFF5A", price: 3000, damage: 30, reach: 2.1, speed: 1.6, len: 0.7, wide: false },
  { id: "spear", name: "Thunder Spear", tagline: "Long reach, pierces lines.", color: "#FFE03A", price: 7000, damage: 52, reach: 3.3, speed: 0.95, len: 2.1, wide: false },
  { id: "axe", name: "Plasma Axe", tagline: "Heavy hits that send them flying.", color: "#FF6A2A", price: 12000, damage: 78, reach: 2.7, speed: 0.78, len: 1.3, wide: false },
  { id: "scythe", name: "Void Scythe", tagline: "Hits all around you.", color: "#B06AFF", price: 20000, damage: 64, reach: 3.0, speed: 0.95, len: 1.8, wide: true },
  { id: "hammer", name: "Quake Hammer", tagline: "Slow, huge, shakes the ground.", color: "#FF3A6A", price: 30000, damage: 120, reach: 2.6, speed: 0.6, len: 1.4, wide: true },
];
export const bladeOf = (id: string) => BLADES.find((b) => b.id === id) ?? BLADES[0];

export type GunId = "blaster" | "smg" | "shotgun" | "rail" | "minigun" | "rocket" | "laser" | "tesla";
export interface Gun { id: GunId; name: string; tagline: string; color: number; price: number; damage: number; rate: number; range: number; pellets: number; spread: number; speed: number; kind: "bullet" | "rocket" | "beam" | "arc"; pierce: number }
export const GUNS: Gun[] = [
  { id: "blaster", name: "Pulse Blaster", tagline: "Steady shots that never run dry.", color: 0x5af0ff, price: 0, damage: 16, rate: 4, range: 17, pellets: 1, spread: 0.02, speed: 46, kind: "bullet", pierce: 0 },
  { id: "smg", name: "Vector SMG", tagline: "A hail of small shots.", color: 0x9aff5a, price: 2500, damage: 9, rate: 11, range: 15, pellets: 1, spread: 0.07, speed: 50, kind: "bullet", pierce: 0 },
  { id: "shotgun", name: "Scatter Cannon", tagline: "Close-range devastation.", color: 0xffb03a, price: 5000, damage: 12, rate: 1.6, range: 11, pellets: 7, spread: 0.2, speed: 42, kind: "bullet", pierce: 0 },
  { id: "rail", name: "Rail Rifle", tagline: "Pierces a whole line.", color: 0xe0a8ff, price: 9000, damage: 75, rate: 1.2, range: 28, pellets: 1, spread: 0, speed: 120, kind: "bullet", pierce: 6 },
  { id: "minigun", name: "Storm Minigun", tagline: "Never stops spinning.", color: 0xffe03a, price: 14000, damage: 9, rate: 20, range: 17, pellets: 1, spread: 0.06, speed: 55, kind: "bullet", pierce: 0 },
  { id: "rocket", name: "Nova Launcher", tagline: "Rockets that blast crowds.", color: 0xff6a2a, price: 19000, damage: 55, rate: 1.1, range: 22, pellets: 1, spread: 0, speed: 26, kind: "rocket", pierce: 0 },
  { id: "laser", name: "Photon Beam", tagline: "A continuous burning beam.", color: 0xff4ad8, price: 26000, damage: 110, rate: 0, range: 16, pellets: 1, spread: 0, speed: 0, kind: "beam", pierce: 0 },
  { id: "tesla", name: "Arc Caster", tagline: "Lightning jumps between them.", color: 0x8ad8ff, price: 34000, damage: 34, rate: 3, range: 15, pellets: 1, spread: 0, speed: 0, kind: "arc", pierce: 0 },
];
export const gunOf = (id: string) => GUNS.find((g) => g.id === id) ?? GUNS[0];

export type SpecialId = "grenade" | "cluster" | "emp" | "orbital" | "blackhole" | "clones";
export interface Special { id: SpecialId; name: string; tagline: string; color: string; price: number; damage: number; radius: number }
export const SPECIALS: Special[] = [
  { id: "grenade", name: "Plasma Grenade", tagline: "A big blast where it lands.", color: "#5AF0FF", price: 0, damage: 160, radius: 4.2 },
  { id: "cluster", name: "Cluster Bomb", tagline: "Splits into five blasts.", color: "#FFB03A", price: 4000, damage: 110, radius: 3.2 },
  { id: "emp", name: "EMP Burst", tagline: "Stuns everything near you, drones drop.", color: "#8AD8FF", price: 8000, damage: 70, radius: 11 },
  { id: "orbital", name: "Orbital Lance", tagline: "A laser from the sky sweeps the street.", color: "#FF4AD8", price: 14000, damage: 320, radius: 2.4 },
  { id: "blackhole", name: "Black Hole", tagline: "Sucks them in, then crushes them.", color: "#B06AFF", price: 22000, damage: 380, radius: 7 },
  { id: "clones", name: "Shadow Clones", tagline: "Three clones fight beside you.", color: "#9AFF5A", price: 30000, damage: 0, radius: 0 },
];
export const specialOf = (id: string) => SPECIALS.find((s) => s.id === id) ?? SPECIALS[0];

export type UpgradeId = "health" | "blade" | "gun" | "rate" | "armor" | "magnet" | "special";
export const UPGRADES: { id: UpgradeId; name: string; hint: string }[] = [
  { id: "health", name: "Health", hint: "+12% health a level" },
  { id: "blade", name: "Blade power", hint: "+12% blade damage a level" },
  { id: "gun", name: "Gun power", hint: "+12% gun damage a level" },
  { id: "rate", name: "Fire rate", hint: "+8% fire rate a level" },
  { id: "armor", name: "Armor", hint: "-6% damage taken a level" },
  { id: "magnet", name: "Gem magnet", hint: "Pull gems from further away" },
  { id: "special", name: "Bomb belt", hint: "+1 special charge a level" },
];
export const MAX_UP = 8;
export const upCost = (lv: number) => Math.round(400 * Math.pow(lv + 1, 1.7) / 50) * 50;
export const bombCap = (lv: number) => 3 + lv;
export const magnetR = (lv: number) => 3.5 + lv * 1.2;
export const hpOf = (hero: Hero, lv: number) => Math.round(260 * hero.hp * (1 + lv * 0.12));
