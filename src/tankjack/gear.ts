// Tankjack City's arsenal and wardrobe: ten guns you carry (they fire on foot and out of the window of whatever you
// drive), the tank cannon, eight kinds of bombs, eight crew outfits (more health and style), eight upgrades and the
// power-ups found on the streets — plus how every vehicle in the city drives once you've stolen it. Prices in coins.
import type { CarKind } from "./models";

export type GunId = "pistol" | "smg" | "shotgun" | "rifle" | "rocket" | "rail" | "tesla" | "burst" | "minigun" | "laser";
export type BombId = "grenade" | "sticky" | "emp" | "cluster" | "airstrike" | "mine" | "shock" | "molotov";
export type UpgradeId = "armor" | "engine" | "nitro" | "power" | "rate" | "belt" | "magnet" | "luck";
export type PowerId = "shield" | "magnet" | "rage" | "rapid" | "nitro" | "super";
export type OutfitId = "street" | "racer" | "nightops" | "desert" | "gold" | "neon" | "commander" | "legend";

export interface Outfit { id: OutfitId; name: string; blurb: string; price: number; hp: number; jacket: string; pants: string; cap: string; skin: string; trim: string; hair: string }
export const OUTFITS: Outfit[] = [
  { id: "street", name: "Street Jacket", blurb: "Red bomber, blue jeans", price: 0, hp: 0, jacket: "#e8303a", pants: "#2a4a8a", cap: "#16181e", skin: "#e8b48c", trim: "#ffd23a", hair: "#2a1a12" },
  { id: "racer", name: "Racer Suit", blurb: "Built for speed (+10% health)", price: 4000, hp: 0.1, jacket: "#f4f4f4", pants: "#1a1a22", cap: "#e83030", skin: "#c88a64", trim: "#2a6aff", hair: "#1a1210" },
  { id: "nightops", name: "Night Ops", blurb: "Black on black (+20% health)", price: 9000, hp: 0.2, jacket: "#1e2228", pants: "#14161a", cap: "#2a2e36", skin: "#a8704c", trim: "#3affb0", hair: "#0e0a08" },
  { id: "desert", name: "Desert Camo", blurb: "Sand-coloured armor (+30% health)", price: 15000, hp: 0.3, jacket: "#c8a46a", pants: "#8a6a42", cap: "#6a5432", skin: "#e8b48c", trim: "#4a5a2a", hair: "#4a2a1a" },
  { id: "gold", name: "Gold Rush", blurb: "Gold jacket, gold chain (+40% health)", price: 23000, hp: 0.4, jacket: "#ffc21a", pants: "#1a1a1a", cap: "#ffffff", skin: "#7a4a32", trim: "#ffffff", hair: "#0e0a08" },
  { id: "neon", name: "Neon Rider", blurb: "Glows in the dark (+50% health)", price: 33000, hp: 0.5, jacket: "#2a1a4a", pants: "#16142a", cap: "#ff2a9a", skin: "#e8c4a0", trim: "#2ae8ff", hair: "#ff5aa8" },
  { id: "commander", name: "Tank Commander", blurb: "Helmet and flak vest (+65% health)", price: 47000, hp: 0.65, jacket: "#4a5a32", pants: "#2e3a22", cap: "#3a4628", skin: "#c88a64", trim: "#ffd23a", hair: "#2a1a12" },
  { id: "legend", name: "City Legend", blurb: "White suit, red trim (+80% health)", price: 70000, hp: 0.8, jacket: "#f4f2ee", pants: "#f4f2ee", cap: "#e8303a", skin: "#e8b48c", trim: "#e8303a", hair: "#c8a050" },
];

export interface Gun {
  id: GunId; name: string; blurb: string; price: number; dmg: number; rate: number; speed: number; spread: number; range: number;
  pellets: number; splash: number; home: number; pierce: number; chain: number; air: number; color: string; size: number; beam?: boolean; sfx: string;
}
export const GUNS: Gun[] = [
  { id: "pistol", name: "Street Pistol", blurb: "Quick and trusty", price: 0, dmg: 14, rate: 5, speed: 150, spread: 0.03, range: 62, pellets: 1, splash: 0, home: 0, pierce: 0, chain: 0, air: 1, color: "#ffe08a", size: 0.28, sfx: "pistol" },
  { id: "smg", name: "Buzz SMG", blurb: "A storm of light rounds", price: 2500, dmg: 11, rate: 13, speed: 150, spread: 0.06, range: 66, pellets: 1, splash: 0, home: 0, pierce: 0, chain: 0, air: 1, color: "#ffd25a", size: 0.28, sfx: "smg" },
  { id: "shotgun", name: "Boomstick", blurb: "Eight pellets up close", price: 5500, dmg: 13, rate: 2.2, speed: 120, spread: 0.17, range: 40, pellets: 8, splash: 0, home: 0, pierce: 0, chain: 0, air: 1, color: "#ff9a4a", size: 0.3, sfx: "shotgun" },
  { id: "rifle", name: "Striker Rifle", blurb: "Hard-hitting bursts", price: 9000, dmg: 30, rate: 7, speed: 190, spread: 0.025, range: 90, pellets: 1, splash: 0, home: 0, pierce: 1, chain: 0, air: 1.1, color: "#9af0ff", size: 0.32, sfx: "rifle" },
  { id: "rocket", name: "Rocket Launcher", blurb: "Homing rockets with a big blast", price: 14000, dmg: 90, rate: 1.6, speed: 70, spread: 0.06, range: 105, pellets: 1, splash: 7, home: 3.2, pierce: 0, chain: 0, air: 1.4, color: "#ff6a3a", size: 0.6, sfx: "rocket" },
  { id: "rail", name: "Rail Gun", blurb: "Pierces a whole line of cars", price: 20000, dmg: 160, rate: 1.3, speed: 420, spread: 0, range: 135, pellets: 1, splash: 0, home: 0, pierce: 6, chain: 0, air: 1, color: "#b88aff", size: 0.5, sfx: "rail" },
  { id: "tesla", name: "Tesla Arc", blurb: "Lightning jumps to four targets", price: 27000, dmg: 38, rate: 4, speed: 0, spread: 0, range: 48, pellets: 1, splash: 0, home: 0, pierce: 0, chain: 4, air: 1, color: "#8ac8ff", size: 0.4, sfx: "tesla" },
  { id: "burst", name: "Burst Cannon", blurb: "Air-burst shells, deadly to choppers", price: 34000, dmg: 30, rate: 4.6, speed: 115, spread: 0.05, range: 96, pellets: 1, splash: 5, home: 0, pierce: 0, chain: 0, air: 2.4, color: "#ffe07a", size: 0.42, sfx: "burst" },
  { id: "minigun", name: "Minigun", blurb: "Twenty-five rounds a second", price: 46000, dmg: 15, rate: 25, speed: 160, spread: 0.06, range: 84, pellets: 1, splash: 0, home: 0, pierce: 0, chain: 0, air: 1.2, color: "#ffef9a", size: 0.3, sfx: "minigun" },
  { id: "laser", name: "Laser Beam", blurb: "A beam that melts armor", price: 64000, dmg: 14, rate: 30, speed: 0, spread: 0, range: 106, pellets: 1, splash: 0, home: 0, pierce: 3, chain: 0, air: 1.3, color: "#ff4a8a", size: 0.5, beam: true, sfx: "laser" },
];
/** the super gun a "super" power-up hands you for a while */
export const SUPER_GUN: Gun = { id: "minigun", name: "Golden Barrage", blurb: "", price: 0, dmg: 36, rate: 18, speed: 120, spread: 0.12, range: 96, pellets: 1, splash: 4.2, home: 1.5, pierce: 0, chain: 0, air: 2, color: "#ffb02a", size: 0.6, sfx: "barrage" };
/** a tank's main cannon: one big shell, a big blast */
export const TANK_GUN: Gun = { id: "rocket", name: "Tank Cannon", blurb: "", price: 0, dmg: 420, rate: 0.85, speed: 95, spread: 0.01, range: 120, pellets: 1, splash: 9, home: 0.6, pierce: 0, chain: 0, air: 1.2, color: "#ffb04a", size: 0.8, sfx: "cannon" };
/** the coaxial machine gun beside a tank's cannon */
export const TANK_MG: Gun = { id: "smg", name: "Coax MG", blurb: "", price: 0, dmg: 16, rate: 10, speed: 160, spread: 0.05, range: 80, pellets: 1, splash: 0, home: 0, pierce: 0, chain: 0, air: 1.3, color: "#ffe08a", size: 0.3, sfx: "smg" };

export interface BombDef { id: BombId; name: string; blurb: string; price: number; dmg: number; radius: number; cd: number; color: string; kind: "drop" | "throw" | "pulse" | "call" }
export const BOMBS: BombDef[] = [
  { id: "grenade", name: "Grenade", blurb: "Thrown at the nearest target", price: 0, dmg: 220, radius: 8.5, cd: 6, color: "#6a8a3a", kind: "throw" },
  { id: "sticky", name: "Sticky Bomb", blurb: "Sticks to a car, then boom", price: 0, dmg: 260, radius: 9, cd: 7, color: "#ff5a3a", kind: "throw" },
  { id: "emp", name: "EMP Pulse", blurb: "Stalls every car around you", price: 4000, dmg: 70, radius: 34, cd: 15, color: "#5ac8ff", kind: "pulse" },
  { id: "cluster", name: "Cluster Bomb", blurb: "Bursts into seven bomblets", price: 9000, dmg: 130, radius: 6.5, cd: 12, color: "#ffb02a", kind: "throw" },
  { id: "mine", name: "Land Mine", blurb: "Waits behind you for a chaser", price: 13000, dmg: 340, radius: 10, cd: 6, color: "#ff3a6a", kind: "drop" },
  { id: "shock", name: "Shockwave", blurb: "Throws every car around you away", price: 19000, dmg: 170, radius: 22, cd: 11, color: "#c08aff", kind: "pulse" },
  { id: "molotov", name: "Fire Bomb", blurb: "A wall of fire across the road", price: 26000, dmg: 100, radius: 9, cd: 12, color: "#ff7a1a", kind: "drop" },
  { id: "airstrike", name: "Air Strike", blurb: "A jet carpet-bombs the street ahead", price: 38000, dmg: 300, radius: 10, cd: 20, color: "#ffe04a", kind: "call" },
];

export interface Upgrade { id: UpgradeId; name: string; blurb: string }
export const UPGRADES: Upgrade[] = [
  { id: "armor", name: "Body armor", blurb: "+12% health on foot and in cars" },
  { id: "engine", name: "Hot-wire tune", blurb: "Every car you steal goes faster" },
  { id: "nitro", name: "Nitro kit", blurb: "More nitro, refills faster" },
  { id: "power", name: "Firepower", blurb: "+12% gun, cannon and bomb damage" },
  { id: "rate", name: "Quick hands", blurb: "+7% shots a second" },
  { id: "belt", name: "Bomb bag", blurb: "More bombs of every kind, faster recharge" },
  { id: "magnet", name: "Coin magnet", blurb: "Pull coins from further away" },
  { id: "luck", name: "Lucky dice", blurb: "+10% coins and more pickups" },
];
export const MAX_UP = 10;
export const upCost = (lv: number) => Math.round(450 * Math.pow(1.5, lv) / 50) * 50;
export const gunOf = (id: string) => GUNS.find((g) => g.id === id) ?? GUNS[0];
export const bombOf = (id: string) => BOMBS.find((b) => b.id === id) ?? BOMBS[0];
export const outfitOf = (id: string) => OUTFITS.find((o) => o.id === id) ?? OUTFITS[0];
export const bombMax = (belt: number) => 2 + Math.floor(belt / 2);

export const POWER_SECS: Record<PowerId, number> = { shield: 8, magnet: 14, rage: 11, rapid: 11, nitro: 7, super: 13 };
export const POWER_COLOR: Record<PowerId, string> = { shield: "#5ad8ff", magnet: "#c07aff", rage: "#ff4a5a", rapid: "#ffd23a", nitro: "#3affb0", super: "#ff8a2a" };
export const POWER_NAME: Record<PowerId, string> = { shield: "Shield", magnet: "Coin magnet", rage: "Double damage", rapid: "Rapid fire", nitro: "Endless nitro", super: "Golden Barrage" };
export const POWERS: PowerId[] = ["shield", "magnet", "rage", "rapid", "nitro", "super"];

// ---------------------------------------------------------------- what every vehicle is like to drive
export interface Ride { kind: CarKind; name: string; hp: number; top: number; acc: number; grip: number; turn: number; mass: number; tank: boolean; mg: boolean }
const R = (kind: CarKind, name: string, hp: number, top: number, acc: number, grip: number, turn: number, mass: number, tank = false, mg = false): Ride => ({ kind, name, hp, top, acc, grip, turn, mass, tank, mg });
export const RIDE_OF: Record<CarKind, Ride> = {
  hatch: R("hatch", "Hatchback", 420, 34, 15, 9, 2.4, 0.85), sedan: R("sedan", "Sedan", 480, 37, 15.5, 9, 2.3, 1), taxi: R("taxi", "Taxi", 500, 37, 15.5, 9, 2.3, 1),
  van: R("van", "Delivery Van", 640, 31, 12, 8, 2.0, 1.35), bus: R("bus", "City Bus", 1300, 26, 8, 7.2, 1.55, 3.1), convert: R("convert", "Convertible", 440, 42, 18, 9.6, 2.45, 0.95),
  icecream: R("icecream", "Ice-Cream Van", 600, 29, 11, 8, 2.0, 1.35), pickup: R("pickup", "Pickup", 620, 35, 14, 8.6, 2.2, 1.3), suv: R("suv", "SUV", 680, 36, 14.5, 8.8, 2.2, 1.3),
  truck: R("truck", "Box Truck", 1100, 27, 9, 7.6, 1.7, 2.5), pod: R("pod", "Hover Pod", 480, 44, 19, 10.6, 2.6, 0.9),
  racer: R("racer", "Street Racer", 520, 47, 21, 10.4, 2.6, 1), muscle: R("muscle", "Muscle Car", 600, 46, 21, 9, 2.35, 1.15), gunner: R("gunner", "Gun Pickup", 760, 37, 15, 8.6, 2.2, 1.3, false, true),
  ram: R("ram", "Armored Ram", 1300, 34, 13, 8.4, 2.0, 2.0), monster: R("monster", "Monster Truck", 1500, 36, 15, 8, 2.1, 2.2), getaway: R("getaway", "Getaway Coupé", 560, 50, 23, 10.6, 2.6, 1),
  cash: R("cash", "Cash Truck", 1800, 28, 9, 7.6, 1.7, 2.4), brute: R("brute", "Brute", 1400, 36, 14, 8.4, 2.0, 2.0, false, true),
  cop: R("cop", "Police Cruiser", 700, 44, 19, 9.6, 2.4, 1.1), swat: R("swat", "SWAT Truck", 1400, 34, 13, 8.2, 1.95, 2.1, false, true), jeep: R("jeep", "Army Jeep", 900, 40, 17, 9.2, 2.3, 1.3, false, true),
  tank: R("tank", "Battle Tank", 4200, 20, 9, 12, 1.5, 6, true), heavy: R("heavy", "Heavy Tank", 6400, 17, 7.5, 12, 1.3, 8, true),
};
export const rideOf = (kind: CarKind) => RIDE_OF[kind] ?? RIDE_OF.sedan;
