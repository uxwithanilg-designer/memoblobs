// Siren Strike's garage and arsenal: eight pursuit cars, ten roof guns, eight kinds of bombs and eight upgrades, plus
// the power-ups found on the streets. Prices are in coins.
export type RideId = "cruiser" | "hawk" | "rhino" | "thunder" | "phantom" | "bulwark" | "striker" | "nova";
export type GunId = "twin" | "hammer" | "scatter" | "rocket" | "rail" | "tesla" | "flak" | "plasma" | "gatling" | "sunbeam";
export type BombId = "spikes" | "sticky" | "emp" | "cluster" | "airstrike" | "mine" | "shock" | "flame";
export type UpgradeId = "armor" | "engine" | "nitro" | "power" | "rate" | "belt" | "magnet" | "luck";
export type PowerId = "shield" | "magnet" | "rage" | "rapid" | "nitro" | "super";

export interface Ride {
  id: RideId; name: string; blurb: string; price: number; hp: number; top: number; acc: number; grip: number; turn: number; mass: number;
  body: string; trim: string; glass: string; shape: "cruiser" | "hawk" | "suv" | "muscle" | "super" | "armored" | "gt" | "hyper";
}
export const RIDES: Ride[] = [
  { id: "cruiser", name: "Patrol Cruiser", blurb: "The trusty black-and-white", price: 0, hp: 620, top: 38, acc: 16, grip: 9, turn: 2.3, mass: 1, body: "#f4f6f8", trim: "#16202e", glass: "#1a2a3a", shape: "cruiser" },
  { id: "hawk", name: "Hawk Interceptor", blurb: "Quick, light and sharp in the turns", price: 3500, hp: 700, top: 42, acc: 18.5, grip: 9.6, turn: 2.45, mass: 1, body: "#2a6cf0", trim: "#f4f6f8", glass: "#14243a", shape: "hawk" },
  { id: "rhino", name: "Rhino SUV", blurb: "Heavy rams, thick armor", price: 8000, hp: 980, top: 37, acc: 15, grip: 8.6, turn: 2.1, mass: 1.45, body: "#20262e", trim: "#f4f6f8", glass: "#101820", shape: "suv" },
  { id: "thunder", name: "Thunder Muscle", blurb: "A roaring V8 with a gold stripe", price: 14000, hp: 800, top: 45, acc: 20, grip: 8.8, turn: 2.3, mass: 1.15, body: "#141418", trim: "#ffc83a", glass: "#181c24", shape: "muscle" },
  { id: "phantom", name: "Phantom Super", blurb: "Low, wide and very fast", price: 22000, hp: 760, top: 50, acc: 23, grip: 10.6, turn: 2.6, mass: 0.95, body: "#c8d4e4", trim: "#1a4ad8", glass: "#0e1a2a", shape: "super" },
  { id: "bulwark", name: "Bulwark Armored", blurb: "A rolling fortress with a ram plow", price: 32000, hp: 1550, top: 36, acc: 14.5, grip: 8.4, turn: 2.0, mass: 1.95, body: "#1e2a48", trim: "#ffd23a", glass: "#0e1420", shape: "armored" },
  { id: "striker", name: "Striker GT", blurb: "Race-bred pursuit special", price: 46000, hp: 980, top: 51, acc: 24, grip: 10.2, turn: 2.55, mass: 1.1, body: "#f4f4f4", trim: "#e8283a", glass: "#121a26", shape: "gt" },
  { id: "nova", name: "Nova Hypercar", blurb: "The fastest car on the force", price: 72000, hp: 1250, top: 56, acc: 27, grip: 11, turn: 2.7, mass: 1.2, body: "#0e1016", trim: "#22e8ff", glass: "#0a1a2a", shape: "hyper" },
];

export interface Gun {
  id: GunId; name: string; blurb: string; price: number; dmg: number; rate: number; speed: number; spread: number; range: number;
  pellets: number; splash: number; home: number; pierce: number; chain: number; air: number; color: string; size: number; beam?: boolean; sfx: string;
}
export const GUNS: Gun[] = [
  { id: "twin", name: "Twin Repeater", blurb: "Two quick barrels", price: 0, dmg: 9, rate: 8, speed: 140, spread: 0.035, range: 72, pellets: 1, splash: 0, home: 0, pierce: 0, chain: 0, air: 1, color: "#7af0ff", size: 0.32, sfx: "twin" },
  { id: "hammer", name: "Hammer MG", blurb: "Heavy rounds, steady stream", price: 2500, dmg: 15, rate: 9, speed: 150, spread: 0.045, range: 80, pellets: 1, splash: 0, home: 0, pierce: 0, chain: 0, air: 1, color: "#ffd25a", size: 0.36, sfx: "hammer" },
  { id: "scatter", name: "Scatter Cannon", blurb: "Seven pellets at close range", price: 5500, dmg: 11, rate: 2.4, speed: 120, spread: 0.17, range: 44, pellets: 7, splash: 0, home: 0, pierce: 0, chain: 0, air: 1, color: "#ff9a4a", size: 0.3, sfx: "scatter" },
  { id: "rocket", name: "Rocket Pods", blurb: "Homing rockets with a blast", price: 9500, dmg: 62, rate: 2.2, speed: 70, spread: 0.08, range: 100, pellets: 1, splash: 6.5, home: 3.2, pierce: 0, chain: 0, air: 1.3, color: "#ff6a3a", size: 0.55, sfx: "rocket" },
  { id: "rail", name: "Rail Lance", blurb: "Pierces a whole line of cars", price: 15000, dmg: 150, rate: 1.35, speed: 420, spread: 0, range: 135, pellets: 1, splash: 0, home: 0, pierce: 6, chain: 0, air: 1, color: "#b88aff", size: 0.5, sfx: "rail" },
  { id: "tesla", name: "Tesla Coil", blurb: "Lightning jumps to four targets", price: 21000, dmg: 34, rate: 4, speed: 0, spread: 0, range: 46, pellets: 1, splash: 0, home: 0, pierce: 0, chain: 4, air: 1, color: "#8ac8ff", size: 0.4, sfx: "tesla" },
  { id: "flak", name: "Flak Burst", blurb: "Air-burst shells, deadly to choppers", price: 27000, dmg: 28, rate: 4.6, speed: 110, spread: 0.05, range: 95, pellets: 1, splash: 5, home: 0, pierce: 0, chain: 0, air: 2.4, color: "#ffe07a", size: 0.42, sfx: "flak" },
  { id: "plasma", name: "Plasma Caster", blurb: "Glowing bolts that burst", price: 35000, dmg: 58, rate: 4, speed: 95, spread: 0.03, range: 95, pellets: 1, splash: 3.8, home: 0.8, pierce: 0, chain: 0, air: 1.2, color: "#5affb0", size: 0.7, sfx: "plasma" },
  { id: "gatling", name: "Storm Gatling", blurb: "Twenty-six rounds a second", price: 46000, dmg: 14, rate: 26, speed: 160, spread: 0.06, range: 82, pellets: 1, splash: 0, home: 0, pierce: 0, chain: 0, air: 1.2, color: "#ffef9a", size: 0.3, sfx: "gatling" },
  { id: "sunbeam", name: "Sunbeam Laser", blurb: "A beam that melts armor", price: 62000, dmg: 13, rate: 30, speed: 0, spread: 0, range: 105, pellets: 1, splash: 0, home: 0, pierce: 3, chain: 0, air: 1.3, color: "#ff4a8a", size: 0.5, beam: true, sfx: "laser" },
];
/** the super gun a "super" power-up hands you for a while */
export const SUPER_GUN: Gun = { id: "gatling", name: "Thunder Barrage", blurb: "", price: 0, dmg: 34, rate: 18, speed: 120, spread: 0.12, range: 95, pellets: 1, splash: 4.2, home: 1.5, pierce: 0, chain: 0, air: 2, color: "#ff8a2a", size: 0.6, sfx: "barrage" };

export interface BombDef { id: BombId; name: string; blurb: string; price: number; dmg: number; radius: number; cd: number; color: string; kind: "drop" | "throw" | "pulse" | "call" }
export const BOMBS: BombDef[] = [
  { id: "spikes", name: "Spike Strip", blurb: "Drop it behind you: tires pop, cars spin out", price: 0, dmg: 140, radius: 6, cd: 8, color: "#c8d0dc", kind: "drop" },
  { id: "sticky", name: "Sticky Bomb", blurb: "Thrown at the nearest gang car", price: 0, dmg: 240, radius: 9, cd: 7, color: "#ff5a3a", kind: "throw" },
  { id: "emp", name: "EMP Pulse", blurb: "Stalls every car around you", price: 4000, dmg: 70, radius: 34, cd: 15, color: "#5ac8ff", kind: "pulse" },
  { id: "cluster", name: "Cluster Bomb", blurb: "Bursts into seven bomblets", price: 9000, dmg: 120, radius: 6.5, cd: 12, color: "#ffb02a", kind: "throw" },
  { id: "mine", name: "Proximity Mine", blurb: "Waits behind you for a chaser", price: 13000, dmg: 320, radius: 10, cd: 6, color: "#ff3a6a", kind: "drop" },
  { id: "shock", name: "Shockwave", blurb: "Throws every car around you away", price: 19000, dmg: 160, radius: 22, cd: 11, color: "#c08aff", kind: "pulse" },
  { id: "flame", name: "Flame Trap", blurb: "A wall of fire across the road", price: 26000, dmg: 95, radius: 9, cd: 12, color: "#ff7a1a", kind: "drop" },
  { id: "airstrike", name: "Air Strike", blurb: "A jet carpet-bombs the street ahead", price: 38000, dmg: 280, radius: 10, cd: 20, color: "#ffe04a", kind: "call" },
];

export interface Upgrade { id: UpgradeId; name: string; blurb: string }
export const UPGRADES: Upgrade[] = [
  { id: "armor", name: "Armor plating", blurb: "+12% car health per level" },
  { id: "engine", name: "Engine tune", blurb: "Faster top speed and pick-up" },
  { id: "nitro", name: "Nitro tank", blurb: "More nitro, refills faster" },
  { id: "power", name: "Firepower", blurb: "+12% gun and bomb damage" },
  { id: "rate", name: "Fire rate", blurb: "+7% shots a second" },
  { id: "belt", name: "Bomb belt", blurb: "More bombs of every kind, faster recharge" },
  { id: "magnet", name: "Coin magnet", blurb: "Pull coins from further away" },
  { id: "luck", name: "Lucky badge", blurb: "+10% coins and more pickups" },
];
export const MAX_UP = 10;
export const upCost = (lv: number) => Math.round(450 * Math.pow(1.5, lv) / 50) * 50;
export const rideOf = (id: string) => RIDES.find((r) => r.id === id) ?? RIDES[0];
export const gunOf = (id: string) => GUNS.find((g) => g.id === id) ?? GUNS[0];
export const bombOf = (id: string) => BOMBS.find((b) => b.id === id) ?? BOMBS[0];
export const bombMax = (belt: number) => 2 + Math.floor(belt / 2);

export const POWER_SECS: Record<PowerId, number> = { shield: 8, magnet: 14, rage: 11, rapid: 11, nitro: 7, super: 13 };
export const POWER_COLOR: Record<PowerId, string> = { shield: "#5ad8ff", magnet: "#c07aff", rage: "#ff4a5a", rapid: "#ffd23a", nitro: "#3affb0", super: "#ff8a2a" };
export const POWER_NAME: Record<PowerId, string> = { shield: "Shield", magnet: "Coin magnet", rage: "Double damage", rapid: "Rapid fire", nitro: "Endless nitro", super: "Thunder Barrage" };
export const POWERS: PowerId[] = ["shield", "magnet", "rage", "rapid", "nitro", "super"];
