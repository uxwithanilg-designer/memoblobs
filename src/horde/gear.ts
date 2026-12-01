// Horde Breakers' armory: 10 squad leaders (each with their own look and a strength), 8 guns, 6 special weapons and 7
// upgrades, with their prices and numbers.

export interface Hero { id: string; name: string; tagline: string; skin: string; uniform: string; trim: string; helmet: string; price: number; hp: number; dmg: number; rate: number }
export const HEROES: Hero[] = [
  { id: "ray", name: "Rookie Ray", tagline: "Fresh out of boot camp", skin: "#E8B48C", uniform: "#5A7A3A", trim: "#3A4A2A", helmet: "#4A5A34", price: 0, hp: 1, dmg: 1, rate: 1 },
  { id: "juno", name: "Medic Juno", tagline: "Tougher squad, +15% health", skin: "#C8906A", uniform: "#E8E4DC", trim: "#D83A3A", helmet: "#F2F2F2", price: 600, hp: 1.15, dmg: 1, rate: 1 },
  { id: "maddox", name: "Sarge Maddox", tagline: "Hits harder, +10% damage", skin: "#8A5A3A", uniform: "#6A6A4A", trim: "#2A2A22", helmet: "#3A3A2A", price: 1800, hp: 1.1, dmg: 1.1, rate: 1 },
  { id: "kit", name: "Ranger Kit", tagline: "Quick trigger, +10% fire rate", skin: "#F0C8A0", uniform: "#3A5A4A", trim: "#E8A030", helmet: "#2E4A3A", price: 4000, hp: 1.05, dmg: 1.05, rate: 1.1 },
  { id: "dex", name: "Demo Dex", tagline: "Bombs blast wider", skin: "#D8A078", uniform: "#C8782A", trim: "#2A2A2A", helmet: "#E8C040", price: 7500, hp: 1.15, dmg: 1.1, rate: 1.05 },
  { id: "vale", name: "Sniper Vale", tagline: "Long-range sharpshooter", skin: "#F2D0B0", uniform: "#4A5060", trim: "#9AD8FF", helmet: "#3A3E4A", price: 12000, hp: 1.1, dmg: 1.2, rate: 1.05 },
  { id: "holt", name: "Major Holt", tagline: "Veteran of a hundred hordes", skin: "#A0704A", uniform: "#2A3A5A", trim: "#F2C230", helmet: "#1E2A44", price: 20000, hp: 1.25, dmg: 1.2, rate: 1.1 },
  { id: "nova", name: "Nova", tagline: "Hazmat hero from Helix Labs", skin: "#E8C0A0", uniform: "#E8D830", trim: "#2A2A2A", helmet: "#F2F2E8", price: 32000, hp: 1.3, dmg: 1.25, rate: 1.12 },
  { id: "ghost", name: "Ghost", tagline: "Black-ops legend", skin: "#C89070", uniform: "#2A2E36", trim: "#5AE8D8", helmet: "#1A1E24", price: 50000, hp: 1.35, dmg: 1.35, rate: 1.15 },
  { id: "titan", name: "Titan", tagline: "Power armour, the last word", skin: "#B8805A", uniform: "#8A1E2A", trim: "#F2C230", helmet: "#C8C8D0", price: 80000, hp: 1.5, dmg: 1.45, rate: 1.2 },
];
export const heroOf = (id: string) => HEROES.find((h) => h.id === id) ?? HEROES[0];

export type GunId = "rifle" | "smg" | "shotgun" | "minigun" | "rocket" | "flamer" | "laser" | "tesla";
export interface Gun { id: GunId; name: string; tagline: string; damage: number; rate: number; speed: number; spread: number; pellets: number; range: number; splash: number; pierce: number; color: number; price: number; kind: "bullet" | "flame" | "beam" | "arc"; sound: "rifle" | "smg" | "shotgun" | "minigun" | "rocket" | "flamer" | "laser" | "tesla" }
export const GUNS: Gun[] = [
  { id: "rifle", name: "Battle Rifle", tagline: "Steady and reliable", damage: 14, rate: 5, speed: 120, spread: 0.02, pellets: 1, range: 90, splash: 0, pierce: 0, color: 0xffe27a, price: 0, kind: "bullet", sound: "rifle" },
  { id: "smg", name: "Buzz SMG", tagline: "A spray of fast bullets", damage: 8, rate: 11, speed: 120, spread: 0.05, pellets: 1, range: 80, splash: 0, pierce: 0, color: 0xffd04a, price: 900, kind: "bullet", sound: "smg" },
  { id: "shotgun", name: "Street Sweeper", tagline: "Seven pellets, wide spread", damage: 9, rate: 2.2, speed: 110, spread: 0.16, pellets: 7, range: 55, splash: 0, pierce: 0, color: 0xffa04a, price: 2500, kind: "bullet", sound: "shotgun" },
  { id: "minigun", name: "Thunder Minigun", tagline: "Bullets through the whole crowd", damage: 9, rate: 18, speed: 140, spread: 0.06, pellets: 1, range: 95, splash: 0, pierce: 1, color: 0xfff08a, price: 6500, kind: "bullet", sound: "minigun" },
  { id: "rocket", name: "Boom Tube", tagline: "Rockets that burst in a crowd", damage: 60, rate: 1.6, speed: 70, spread: 0.01, pellets: 1, range: 100, splash: 6, pierce: 0, color: 0xff8a3a, price: 12000, kind: "bullet", sound: "rocket" },
  { id: "flamer", name: "Dragon Flamer", tagline: "A river of fire", damage: 70, rate: 0, speed: 0, spread: 0, pellets: 1, range: 30, splash: 0, pierce: 99, color: 0xff7a2a, price: 20000, kind: "flame", sound: "flamer" },
  { id: "laser", name: "Prism Laser", tagline: "Burns through everything in a line", damage: 120, rate: 0, speed: 0, spread: 0, pellets: 1, range: 100, splash: 0, pierce: 99, color: 0x6af0ff, price: 32000, kind: "beam", sound: "laser" },
  { id: "tesla", name: "Storm Coil", tagline: "Lightning that jumps zombie to zombie", damage: 40, rate: 2.5, speed: 0, spread: 0, pellets: 1, range: 60, splash: 0, pierce: 0, color: 0xbfd8ff, price: 48000, kind: "arc", sound: "tesla" },
];
export const gunOf = (id: GunId) => GUNS.find((g) => g.id === id) ?? GUNS[0];

export type SpecialId = "grenade" | "airstrike" | "napalm" | "freeze" | "mortar" | "nuke";
export interface Special { id: SpecialId; name: string; tagline: string; damage: number; radius: number; price: number; color: string }
export const SPECIALS: Special[] = [
  { id: "grenade", name: "Grenade", tagline: "Thrown into the thickest crowd", damage: 260, radius: 7, price: 0, color: "#7AC84A" },
  { id: "airstrike", name: "Airstrike", tagline: "A line of bombs down the road", damage: 340, radius: 8, price: 3000, color: "#FF8A3A" },
  { id: "napalm", name: "Napalm", tagline: "Sets the road on fire", damage: 160, radius: 10, price: 9000, color: "#FF5A2A" },
  { id: "freeze", name: "Cryo Bomb", tagline: "Freezes the horde solid", damage: 80, radius: 14, price: 16000, color: "#7AD8FF" },
  { id: "mortar", name: "Mortar Barrage", tagline: "Shells rain on the whole road", damage: 220, radius: 7, price: 26000, color: "#E8C040" },
  { id: "nuke", name: "Mini Nuke", tagline: "Clears the screen", damage: 2400, radius: 60, price: 60000, color: "#FF4AA0" },
];
export const specialOf = (id: SpecialId) => SPECIALS.find((s) => s.id === id) ?? SPECIALS[0];

export type UpgradeId = "squad" | "armor" | "firepower" | "rate" | "bombs" | "magnet" | "medic";
export const MAX_UP = 8;
export const UPGRADES: { id: UpgradeId; name: string; hint: string }[] = [
  { id: "squad", name: "Bigger squad", hint: "Start every stage with more soldiers" },
  { id: "armor", name: "Body armour", hint: "More health for your squad" },
  { id: "firepower", name: "Firepower", hint: "Every gun hits harder" },
  { id: "rate", name: "Quick hands", hint: "Every gun fires faster" },
  { id: "bombs", name: "Bomb belt", hint: "Carry more special bombs" },
  { id: "magnet", name: "Coin magnet", hint: "Coins fly to you from farther" },
  { id: "medic", name: "Field medic", hint: "The squad heals slowly between fights" },
];
export const upCost = (lv: number) => Math.round((140 * Math.pow(1.75, lv)) / 10) * 10;
export const maxHp = (lv: number, hero: number) => Math.round(220 * hero * (1 + lv * 0.15));
export const startSquad = (lv: number) => 1 + lv;
export const bombCap = (lv: number) => 3 + lv;
export const magnetR = (lv: number) => 6 + lv * 2.5;
export const dmgUp = (lv: number) => 1 + lv * 0.12;
export const rateUp = (lv: number) => 1 + lv * 0.07;
