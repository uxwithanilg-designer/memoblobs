// Afterglow Drive's garage and arsenal: sixteen sports cars you can own and drive (each with its own speed, grip,
// handling and health), ten roof guns (every car carries one; it aims by itself), eight kinds of bombs, eight upgrades and the
// power-ups found on the roads — plus how every other vehicle in the city drives. Prices in coins.
import type { CarKind } from "./models";

export type GunId = "pistol" | "smg" | "shotgun" | "rifle" | "rocket" | "rail" | "tesla" | "burst" | "minigun" | "laser";
export type BombId = "grenade" | "sticky" | "emp" | "cluster" | "airstrike" | "mine" | "shock" | "molotov";
export type UpgradeId = "armor" | "engine" | "nitro" | "power" | "rate" | "belt" | "magnet" | "luck";
export type PowerId = "shield" | "magnet" | "rage" | "rapid" | "nitro" | "super";
export type CarId = "coupe" | "roadster" | "rally" | "muscle" | "ev" | "drift" | "retro" | "racer" | "gt" | "wedge" | "getaway" | "track" | "interceptor" | "hyper" | "phantom" | "aurum";

/** a car in your garage: what it is, its paint, what it costs (its handling and health are in RIDE_OF) */
export interface CarDef { id: CarId; kind: CarKind; name: string; blurb: string; price: number; body: string; trim: string; seats: number }
export const CARS: CarDef[] = [
  { id: "coupe", kind: "coupe", name: "Midnight Coupe", blurb: "Your first night ride: quick, light and forgiving", price: 0, body: "#ff3ab0", trim: "#2af0ff", seats: 2 },
  { id: "roadster", kind: "roadster", name: "Moonlight Roadster", blurb: "Open top, stars overhead, razor steering", price: 2500, body: "#2af0ff", trim: "#ff3ab0", seats: 2 },
  { id: "rally", kind: "rally", name: "Comet Rally", blurb: "Light bar, tough springs, made for big air", price: 5000, body: "#f4f6f8", trim: "#ff6a1a", seats: 2 },
  { id: "muscle", kind: "muscle", name: "Thunderbolt", blurb: "Huge V8 shove and heavy steel", price: 8000, body: "#ffb21a", trim: "#7a2aff", seats: 2 },
  { id: "ev", kind: "ev", name: "Volt Ghost", blurb: "Electric: instant power and a glowing face", price: 11000, body: "#eef4f2", trim: "#18c8ff", seats: 2 },
  { id: "drift", kind: "drift", name: "Afterburner", blurb: "Built to slide and fly: big wing, wide arches", price: 15000, body: "#9a5aff", trim: "#2af0ff", seats: 2 },
  { id: "retro", kind: "retro", name: "Synthwave '84", blurb: "Round lamps, chrome and a sunset paint job", price: 19000, body: "#ff6a8a", trim: "#ffd23a", seats: 2 },
  { id: "racer", kind: "racer", name: "Laser Racer", blurb: "Underglow, a stripe and a short wing", price: 24000, body: "#ff2a8a", trim: "#2af0ff", seats: 2 },
  { id: "gt", kind: "gt", name: "Night Tourer", blurb: "Long, fast and planted at any speed", price: 30000, body: "#1e2a4a", trim: "#ff3ab0", seats: 2 },
  { id: "wedge", kind: "wedge", name: "Vector Wedge", blurb: "Pop-up lights and pure eighties attitude", price: 37000, body: "#ff6a1a", trim: "#2af0ff", seats: 2 },
  { id: "getaway", kind: "getaway", name: "Blackout", blurb: "The quickest off the line", price: 45000, body: "#16181e", trim: "#ff3ab0", seats: 2 },
  { id: "track", kind: "track", name: "Grid Runner", blurb: "A race car with plates: grips like glue", price: 54000, body: "#f4f6f8", trim: "#7a2aff", seats: 2 },
  { id: "interceptor", kind: "interceptor", name: "Nightguard", blurb: "Armored interceptor with a heavy gun", price: 64000, body: "#2a3a4a", trim: "#2af0ff", seats: 2 },
  { id: "hyper", kind: "hyper", name: "Starlight Hyper", blurb: "Jet-like top speed on the ground", price: 76000, body: "#2a6aff", trim: "#ff3ab0", seats: 2 },
  { id: "phantom", kind: "phantom", name: "Phantom Neon", blurb: "Stealth black, neon edges, huge wing", price: 90000, body: "#101218", trim: "#ff3ab0", seats: 2 },
  { id: "aurum", kind: "aurum", name: "Golden Hour", blurb: "All gold: the fastest and the toughest", price: 110000, body: "#ffc21a", trim: "#ff3ab0", seats: 2 },
];
export const carOf = (id: string) => CARS.find((b) => b.id === id) ?? CARS[0];

export interface Gun {
  id: GunId; name: string; blurb: string; price: number; dmg: number; rate: number; speed: number; spread: number; range: number;
  pellets: number; splash: number; home: number; pierce: number; chain: number; air: number; color: string; size: number; beam?: boolean; sfx: string;
}
export const GUNS: Gun[] = [
  { id: "pistol", name: "Roof Popper", blurb: "Quick and trusty", price: 0, dmg: 14, rate: 5, speed: 150, spread: 0.03, range: 62, pellets: 1, splash: 0, home: 0, pierce: 0, chain: 0, air: 1, color: "#ffe08a", size: 0.28, sfx: "pistol" },
  { id: "smg", name: "Rattle SMG", blurb: "A storm of light rounds", price: 2500, dmg: 11, rate: 13, speed: 150, spread: 0.06, range: 66, pellets: 1, splash: 0, home: 0, pierce: 0, chain: 0, air: 1, color: "#ffd25a", size: 0.28, sfx: "smg" },
  { id: "shotgun", name: "Scatter Blaster", blurb: "Eight pellets up close", price: 5500, dmg: 13, rate: 2.2, speed: 120, spread: 0.17, range: 40, pellets: 8, splash: 0, home: 0, pierce: 0, chain: 0, air: 1, color: "#ff9a4a", size: 0.3, sfx: "shotgun" },
  { id: "rifle", name: "Neon Rifle", blurb: "Hard-hitting bursts", price: 9000, dmg: 30, rate: 7, speed: 190, spread: 0.025, range: 90, pellets: 1, splash: 0, home: 0, pierce: 1, chain: 0, air: 1.1, color: "#9af0ff", size: 0.32, sfx: "rifle" },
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
  { id: "armor", name: "Armor plating", blurb: "+12% health for every car" },
  { id: "engine", name: "Engine tune", blurb: "Every car goes faster" },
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
  gunner: R("gunner", "Gun Pickup", 760, 37, 15, 8.6, 2.2, 1.3, false, true),
  ram: R("ram", "Armored Ram", 1300, 34, 13, 8.4, 2.0, 2.0), monster: R("monster", "Monster Truck", 1500, 36, 15, 8, 2.1, 2.2),
  cash: R("cash", "Cash Truck", 1800, 28, 9, 7.6, 1.7, 2.4), brute: R("brute", "Brute", 1400, 36, 14, 8.4, 2.0, 2.0, false, true),
  cop: R("cop", "Police Cruiser", 700, 44, 19, 9.6, 2.4, 1.1), swat: R("swat", "SWAT Truck", 1400, 34, 13, 8.2, 1.95, 2.1, false, true), jeep: R("jeep", "Army Jeep", 900, 40, 17, 9.2, 2.3, 1.3, false, true),
  tank: R("tank", "Battle Tank", 4200, 20, 9, 12, 1.5, 6, true), heavy: R("heavy", "Heavy Tank", 6400, 17, 7.5, 12, 1.3, 8, true),
  // your buses: long and heavy, they lean and wallow, but nothing on the road pushes them around
  city: R("city", "City Bus", 1500, 31, 10, 7.8, 1.75, 3.1), shuttle: R("shuttle", "Airport Shuttle", 1100, 35, 13, 8.6, 2.05, 2.2),
  ebus: R("ebus", "Volt E-Bus", 1650, 34, 14, 8, 1.8, 3.0), trolley: R("trolley", "Trolley Bus", 1900, 32, 11, 7.9, 1.75, 3.2),
  double: R("double", "Double-Decker", 2200, 31, 10, 7.4, 1.65, 3.6), coach: R("coach", "Highway Coach", 2400, 39, 12, 7.8, 1.65, 3.6),
  artic: R("artic", "Bendy Bus", 2900, 32, 9.5, 7.4, 1.55, 4.6), battle: R("battle", "Battle Bus", 3600, 35, 12, 8, 1.7, 4.4, false, true),
  gold: R("gold", "Gold Liner", 3400, 42, 15, 8.4, 1.8, 3.9, false, true),
  // your sports cars: quick, grippy and light on their feet; the later ones are armored for the street wars
  coupe: R("coupe", "Street Coupe", 1300, 46, 20, 10.2, 2.55, 1.15), roadster: R("roadster", "Breeze Roadster", 1250, 47, 21, 10.8, 2.75, 1.05),
  rally: R("rally", "Dirt Comet", 1550, 47, 22, 10, 2.6, 1.25), muscle: R("muscle", "Thunder Muscle", 1700, 50, 24, 9.2, 2.35, 1.4),
  ev: R("ev", "Volt Glide", 1650, 50, 27, 10.4, 2.5, 1.3), drift: R("drift", "Sidewinder", 1700, 51, 24, 9.6, 2.85, 1.2),
  retro: R("retro", "Sunset Classic", 1850, 52, 23, 10, 2.5, 1.3), racer: R("racer", "Neon Racer", 1900, 54, 25, 10.6, 2.65, 1.2),
  gt: R("gt", "Grand Tourer", 2150, 56, 25, 10.6, 2.45, 1.45), wedge: R("wedge", "Neon Wedge", 2200, 56, 26, 10.8, 2.6, 1.3),
  getaway: R("getaway", "Shadow Coupé", 2300, 57, 29, 10.8, 2.7, 1.25), track: R("track", "Apex Track", 2450, 58, 28, 12, 2.75, 1.3),
  interceptor: R("interceptor", "Ironclad", 3300, 54, 25, 10.4, 2.45, 2.0, false, true), hyper: R("hyper", "Stellar Hyper", 2800, 63, 31, 11.4, 2.7, 1.4),
  phantom: R("phantom", "Phantom X", 3000, 64, 32, 11.8, 2.8, 1.4, false, true), aurum: R("aurum", "Aurum", 3600, 66, 33, 12, 2.85, 1.55, false, true),
};
export const rideOf = (kind: CarKind) => RIDE_OF[kind] ?? RIDE_OF.sedan;
