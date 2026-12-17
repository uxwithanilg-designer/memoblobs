// Route Rumble's garage and arsenal: nine buses you can own and drive (each with its own size, speed, handling and
// health), ten roof guns (every bus carries one; it aims by itself), eight kinds of bombs, eight upgrades and the
// power-ups found on the roads — plus how every other vehicle in the city drives. Prices in coins.
import type { CarKind } from "./models";

export type GunId = "pistol" | "smg" | "shotgun" | "rifle" | "rocket" | "rail" | "tesla" | "burst" | "minigun" | "laser";
export type BombId = "grenade" | "sticky" | "emp" | "cluster" | "airstrike" | "mine" | "shock" | "molotov";
export type UpgradeId = "armor" | "engine" | "nitro" | "power" | "rate" | "belt" | "magnet" | "luck";
export type PowerId = "shield" | "magnet" | "rage" | "rapid" | "nitro" | "super";
export type BusId = "city" | "shuttle" | "ebus" | "trolley" | "double" | "coach" | "artic" | "battle" | "gold";

/** a bus in your garage: what it is, its paint, what it costs (its handling and health are in RIDE_OF) */
export interface BusDef { id: BusId; kind: CarKind; name: string; blurb: string; price: number; body: string; trim: string; seats: number }
export const BUSES: BusDef[] = [
  { id: "city", kind: "city", name: "City Bus", blurb: "Your first bus: steady and tough", price: 0, body: "#ffb21a", trim: "#16408a", seats: 40 },
  { id: "shuttle", kind: "shuttle", name: "Airport Shuttle", blurb: "Short and nimble, quick off the line", price: 3500, body: "#f4f6f8", trim: "#2a8aff", seats: 24 },
  { id: "ebus", kind: "ebus", name: "Volt E-Bus", blurb: "Electric: instant power, glowing trim", price: 8500, body: "#eef4f2", trim: "#18c88a", seats: 44 },
  { id: "trolley", kind: "trolley", name: "Trolley Bus", blurb: "Twin poles on the roof, heavy armor", price: 14000, body: "#d8302a", trim: "#f4e8c8", seats: 44 },
  { id: "double", kind: "double", name: "Double-Decker", blurb: "Two decks of seats, lots of health", price: 21000, body: "#c81e2a", trim: "#16181e", seats: 72 },
  { id: "coach", kind: "coach", name: "Highway Coach", blurb: "The fastest on long straight roads", price: 30000, body: "#1e2a4a", trim: "#ffb02a", seats: 52 },
  { id: "artic", kind: "artic", name: "Bendy Bus", blurb: "Eighteen metres long: a moving wall", price: 42000, body: "#2a9a5a", trim: "#f4f4f4", seats: 110 },
  { id: "battle", kind: "battle", name: "Battle Bus", blurb: "Armor plates, a ram and a big roof gun", price: 58000, body: "#4a5a3a", trim: "#ffb02a", seats: 40 },
  { id: "gold", kind: "gold", name: "Gold Liner", blurb: "Luxury coach: fast, strong, all gold", price: 80000, body: "#ffc21a", trim: "#16181e", seats: 48 },
];
export const busOf = (id: string) => BUSES.find((b) => b.id === id) ?? BUSES[0];

export interface Gun {
  id: GunId; name: string; blurb: string; price: number; dmg: number; rate: number; speed: number; spread: number; range: number;
  pellets: number; splash: number; home: number; pierce: number; chain: number; air: number; color: string; size: number; beam?: boolean; sfx: string;
}
export const GUNS: Gun[] = [
  { id: "pistol", name: "Roof Popper", blurb: "Quick and trusty", price: 0, dmg: 14, rate: 5, speed: 150, spread: 0.03, range: 62, pellets: 1, splash: 0, home: 0, pierce: 0, chain: 0, air: 1, color: "#ffe08a", size: 0.28, sfx: "pistol" },
  { id: "smg", name: "Rattle SMG", blurb: "A storm of light rounds", price: 2500, dmg: 11, rate: 13, speed: 150, spread: 0.06, range: 66, pellets: 1, splash: 0, home: 0, pierce: 0, chain: 0, air: 1, color: "#ffd25a", size: 0.28, sfx: "smg" },
  { id: "shotgun", name: "Scatter Blaster", blurb: "Eight pellets up close", price: 5500, dmg: 13, rate: 2.2, speed: 120, spread: 0.17, range: 40, pellets: 8, splash: 0, home: 0, pierce: 0, chain: 0, air: 1, color: "#ff9a4a", size: 0.3, sfx: "shotgun" },
  { id: "rifle", name: "Route Rifle", blurb: "Hard-hitting bursts", price: 9000, dmg: 30, rate: 7, speed: 190, spread: 0.025, range: 90, pellets: 1, splash: 0, home: 0, pierce: 1, chain: 0, air: 1.1, color: "#9af0ff", size: 0.32, sfx: "rifle" },
  { id: "rocket", name: "Rocket Rack", blurb: "Homing rockets with a big blast", price: 14000, dmg: 90, rate: 1.6, speed: 70, spread: 0.06, range: 105, pellets: 1, splash: 7, home: 3.2, pierce: 0, chain: 0, air: 1.4, color: "#ff6a3a", size: 0.6, sfx: "rocket" },
  { id: "rail", name: "Rail Lance", blurb: "Pierces a whole line of cars", price: 20000, dmg: 160, rate: 1.3, speed: 420, spread: 0, range: 135, pellets: 1, splash: 0, home: 0, pierce: 6, chain: 0, air: 1, color: "#b88aff", size: 0.5, sfx: "rail" },
  { id: "tesla", name: "Tesla Pole", blurb: "Lightning jumps to four targets", price: 27000, dmg: 38, rate: 4, speed: 0, spread: 0, range: 48, pellets: 1, splash: 0, home: 0, pierce: 0, chain: 4, air: 1, color: "#8ac8ff", size: 0.4, sfx: "tesla" },
  { id: "burst", name: "Flak Burst", blurb: "Air-burst shells, deadly to drones", price: 34000, dmg: 30, rate: 4.6, speed: 115, spread: 0.05, range: 96, pellets: 1, splash: 5, home: 0, pierce: 0, chain: 0, air: 2.4, color: "#ffe07a", size: 0.42, sfx: "burst" },
  { id: "minigun", name: "Gatling Roof", blurb: "Twenty-five rounds a second", price: 46000, dmg: 15, rate: 25, speed: 160, spread: 0.06, range: 84, pellets: 1, splash: 0, home: 0, pierce: 0, chain: 0, air: 1.2, color: "#ffef9a", size: 0.3, sfx: "minigun" },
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
  { id: "mine", name: "Road Mine", blurb: "Waits behind you for a chaser", price: 13000, dmg: 340, radius: 10, cd: 6, color: "#ff3a6a", kind: "drop" },
  { id: "shock", name: "Horn Shockwave", blurb: "A blast of the horn throws cars away", price: 19000, dmg: 170, radius: 22, cd: 11, color: "#c08aff", kind: "pulse" },
  { id: "molotov", name: "Fire Trail", blurb: "A wall of fire across the road", price: 26000, dmg: 100, radius: 9, cd: 12, color: "#ff7a1a", kind: "drop" },
  { id: "airstrike", name: "Air Strike", blurb: "A jet carpet-bombs the street ahead", price: 38000, dmg: 300, radius: 10, cd: 20, color: "#ffe04a", kind: "call" },
];

export interface Upgrade { id: UpgradeId; name: string; blurb: string }
export const UPGRADES: Upgrade[] = [
  { id: "armor", name: "Armor plating", blurb: "+12% health for every bus" },
  { id: "engine", name: "Engine tune", blurb: "Every bus goes faster" },
  { id: "nitro", name: "Nitro kit", blurb: "More nitro, refills faster" },
  { id: "power", name: "Firepower", blurb: "+12% gun, cannon and bomb damage" },
  { id: "rate", name: "Quick hands", blurb: "+7% shots a second" },
  { id: "belt", name: "Bomb rack", blurb: "More bombs of every kind, faster recharge" },
  { id: "magnet", name: "Coin magnet", blurb: "Pull coins from further away" },
  { id: "luck", name: "Lucky dice", blurb: "+10% coins and more pickups" },
];
export const MAX_UP = 10;
export const upCost = (lv: number) => Math.round(450 * Math.pow(1.5, lv) / 50) * 50;
export const gunOf = (id: string) => GUNS.find((g) => g.id === id) ?? GUNS[0];
export const bombOf = (id: string) => BOMBS.find((b) => b.id === id) ?? BOMBS[0];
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
  // your buses: long and heavy, they lean and wallow, but nothing on the road pushes them around
  city: R("city", "City Bus", 1500, 31, 10, 7.8, 1.75, 3.1), shuttle: R("shuttle", "Airport Shuttle", 1100, 35, 13, 8.6, 2.05, 2.2),
  ebus: R("ebus", "Volt E-Bus", 1650, 34, 14, 8, 1.8, 3.0), trolley: R("trolley", "Trolley Bus", 1900, 32, 11, 7.9, 1.75, 3.2),
  double: R("double", "Double-Decker", 2200, 31, 10, 7.4, 1.65, 3.6), coach: R("coach", "Highway Coach", 2400, 39, 12, 7.8, 1.65, 3.6),
  artic: R("artic", "Bendy Bus", 2900, 32, 9.5, 7.4, 1.55, 4.6), battle: R("battle", "Battle Bus", 3600, 35, 12, 8, 1.7, 4.4, false, true),
  gold: R("gold", "Gold Liner", 3400, 42, 15, 8.4, 1.8, 3.9, false, true),
};
export const rideOf = (kind: CarKind) => RIDE_OF[kind] ?? RIDE_OF.sedan;
