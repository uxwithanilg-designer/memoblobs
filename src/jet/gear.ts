// Jetstorm Squadron's arsenal: five guns (twin cannons, a gatling, a heavy autocannon, a plasma repeater, a rail lance),
// three missiles (seekers, swarm pods, the heavy Hammer for ships and bosses), five bombs (iron, cluster, napalm, EMP,
// the Mega bomb), flares against enemy missiles, the hangar upgrades, and the gun power that grows operation by
// operation (every hit of yours hits harder as the war goes on — and the Armada sends more).
export type GunId = "twin" | "gatling" | "heavy" | "plasma" | "rail";
export type MissileId = "seeker" | "swarm" | "hammer";
export type BombId = "iron" | "cluster" | "napalm" | "emp" | "mega";
export type UpgradeId = "armor" | "engine" | "missiles" | "bombs" | "magnet" | "wings";

export interface GunSpec { id: GunId; name: string; tagline: string; price: number; damage: number; rate: number; speed: number; spread: number; splash: number; color: number; beam?: boolean }
export const GUNS: GunSpec[] = [
  { id: "twin", name: "Twin Cannons", tagline: "Two fast cannons — steady and reliable", price: 0, damage: 9, rate: 16, speed: 950, spread: 0.006, splash: 0, color: 0xffe07a },
  { id: "gatling", name: "Storm Gatling", tagline: "A hail of rounds that shreds fighters", price: 6000, damage: 6, rate: 34, speed: 1000, spread: 0.012, splash: 0, color: 0xffc040 },
  { id: "heavy", name: "Heavy Autocannon", tagline: "Exploding shells that crack armour", price: 15000, damage: 28, rate: 7, speed: 850, spread: 0.008, splash: 8, color: 0xff8a3a },
  { id: "plasma", name: "Plasma Repeater", tagline: "Blue bolts that burn through ships", price: 32000, damage: 19, rate: 13, speed: 1150, spread: 0.005, splash: 5, color: 0x6ae8ff },
  { id: "rail", name: "Rail Lance", tagline: "A beam that pierces everything in its line", price: 60000, damage: 95, rate: 2.2, speed: 0, spread: 0, splash: 0, color: 0xc89aff, beam: true },
];
export interface MissileSpec { id: MissileId; name: string; tagline: string; price: number; damage: number; count: number; turn: number; speed: number; splash: number; lock: number }
export const MISSILES: MissileSpec[] = [
  { id: "seeker", name: "Seeker Missile", tagline: "Locks on and chases one target down", price: 0, damage: 190, count: 1, turn: 2.6, speed: 260, splash: 14, lock: 0.7 },
  { id: "swarm", name: "Swarm Pod", tagline: "Four mini-missiles at once — great against crowds", price: 9000, damage: 75, count: 4, turn: 3.2, speed: 240, splash: 10, lock: 0.45 },
  { id: "hammer", name: "Hammer Torpedo", tagline: "Slow and huge — sinks ships, guts bosses", price: 22000, damage: 700, count: 1, turn: 1.4, speed: 170, splash: 30, lock: 1.0 },
];
export interface BombSpec { id: BombId; name: string; tagline: string; price: number; damage: number; radius: number }
export const BOMBS: BombSpec[] = [
  { id: "iron", name: "Iron Bomb", tagline: "Drop it on ground targets and ships", price: 0, damage: 520, radius: 26 },
  { id: "cluster", name: "Cluster Bomb", tagline: "Six bomblets carpet a whole area", price: 7000, damage: 150, radius: 16 },
  { id: "napalm", name: "Napalm", tagline: "A sea of fire that keeps burning", price: 12000, damage: 60, radius: 40 },
  { id: "emp", name: "EMP Bomb", tagline: "Shuts down guns and engines for a while", price: 16000, damage: 80, radius: 70 },
  { id: "mega", name: "Mega Bomb", tagline: "The biggest blast in the arsenal", price: 45000, damage: 2200, radius: 75 },
];
export const UPGRADES: { id: UpgradeId; name: string; hint: string }[] = [
  { id: "armor", name: "Armour plating", hint: "More health" },
  { id: "engine", name: "Afterburner", hint: "Boost lasts longer and refills faster" },
  { id: "missiles", name: "Missile racks", hint: "Carry more missiles" },
  { id: "bombs", name: "Bomb bay", hint: "Carry more bombs" },
  { id: "magnet", name: "Coin magnet", hint: "Pick up coins from further away" },
  { id: "wings", name: "Wingmen", hint: "More wingmen fly with you" },
];
export const MAX_UP = 5;
export const upCost = (lv: number) => Math.round((700 * Math.pow(lv + 1, 1.75)) / 50) * 50;
export const gunOf = (id: GunId) => GUNS.find((g) => g.id === id) ?? GUNS[0];
export const missileOf = (id: MissileId) => MISSILES.find((m) => m.id === id) ?? MISSILES[0];
export const bombOf = (id: BombId) => BOMBS.find((b) => b.id === id) ?? BOMBS[0];
/** gun power for operation n: ×1.4 at the first, ×3.6 by 1200 (a little more in remixes) */
export function gunPower(n: number) { const t = Math.min(1, (n - 1) / 1199); return Math.round((1.4 * (1 + 1.6 * t) + Math.max(0, n - 1200) * 0.0015) * 100) / 100; }
export const maxHp = (armor: number, jetArmor: number) => Math.round((260 + armor * 60) * jetArmor);
export const missileCap = (lv: number) => 8 + lv * 3;
export const bombCap = (lv: number) => 6 + lv * 2;
export const wingCount = (lv: number) => 2 + Math.floor((lv + 1) / 2);
