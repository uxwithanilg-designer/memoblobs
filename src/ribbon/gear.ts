// Ribbon Rush: what you can buy with coins — eight racing cars (faster, grippier, tougher), eight roof guns, six
// bombs, eight upgrades, and the power-ups waiting on the track.
export type CarStyle = "formula" | "wedge" | "rally" | "buggy" | "fins" | "muscle" | "hover" | "proto";
export type CarId = "comet" | "viper" | "hornet" | "dune" | "phantom" | "titan" | "nova" | "zenith";
export interface Car {
  id: CarId; name: string; blurb: string; price: number; style: CarStyle;
  top: number; accel: number; grip: number; armor: number; nitro: number; handling: number; air: number; body: string; trim: string;
}
export const CARS: readonly Car[] = [
  { id: "comet", name: "Comet F", blurb: "A nimble open-wheel racer. Light, quick and eager in the bends.", price: 0, style: "formula", top: 58, accel: 15, grip: 21, armor: 1, nitro: 1, handling: 1, air: 1, body: "#ff4d6d", trim: "#2af0ff" },
  { id: "viper", name: "Viper GT", blurb: "A low wedge supercar with a big rear wing. Strong top speed.", price: 5000, style: "wedge", top: 61, accel: 15.5, grip: 21.5, armor: 1.1, nitro: 1.05, handling: 1, air: 1, body: "#7cff4f", trim: "#16181e" },
  { id: "hornet", name: "Hornet Rally", blurb: "A rally hatch with a light bar. Grips like glue and takes a hit.", price: 12000, style: "rally", top: 60, accel: 17, grip: 23.5, armor: 1.35, nitro: 1.05, handling: 1.08, air: 1, body: "#ffd23a", trim: "#2a5aff" },
  { id: "dune", name: "Dune Hopper", blurb: "A roll-cage buggy on fat tyres: huge pickup and great air control.", price: 22000, style: "buggy", top: 59, accel: 18.5, grip: 22.5, armor: 1.5, nitro: 1.1, handling: 1.1, air: 1.6, body: "#ff8a1a", trim: "#ffffff" },
  { id: "phantom", name: "Phantom X", blurb: "A twin-fin hypercar. Slippery, fast and hungry for straights.", price: 36000, style: "fins", top: 66, accel: 16.5, grip: 22.5, armor: 1.2, nitro: 1.2, handling: 1.05, air: 1.1, body: "#b06aff", trim: "#2af0ff" },
  { id: "titan", name: "Titan V8", blurb: "An armoured muscle car with a bull bar. Shrugs off rivals and shots.", price: 54000, style: "muscle", top: 64, accel: 17.5, grip: 22, armor: 2.3, nitro: 1.15, handling: 0.96, air: 1, body: "#3a4458", trim: "#ffb02a" },
  { id: "nova", name: "Nova Glide", blurb: "A hover-styled concept with glowing rims. Floats through corners.", price: 80000, style: "hover", top: 69, accel: 18.5, grip: 25, armor: 1.6, nitro: 1.25, handling: 1.15, air: 1.3, body: "#f4f6f8", trim: "#ff3ab0" },
  { id: "zenith", name: "Zenith LMP", blurb: "An endurance prototype with a shark fin. The fastest car on the grid.", price: 120000, style: "proto", top: 73, accel: 20, grip: 26.5, armor: 1.8, nitro: 1.3, handling: 1.12, air: 1.2, body: "#16181e", trim: "#ffd23a" },
];
export const carOf = (id: CarId) => CARS.find((c) => c.id === id) ?? CARS[0];

export type GunId = "blaster" | "twin" | "scatter" | "rail" | "homing" | "arc" | "frost" | "plasma";
export interface Gun { id: GunId; name: string; blurb: string; price: number; dmg: number; rate: number; speed: number; range: number; splash: number; color: string; sfx: string; home: number; chain: number; slow: number; pellets: number; beam: boolean; size: number }
export const GUNS: readonly Gun[] = [
  { id: "blaster", name: "Pulse Blaster", blurb: "Quick glowing bolts. Never lets you down.", price: 0, dmg: 14, rate: 4.4, speed: 120, range: 90, splash: 0, color: "#2af0ff", sfx: "blaster", home: 0.6, chain: 0, slow: 0, pellets: 1, beam: false, size: 0.4 },
  { id: "twin", name: "Twin Repeater", blurb: "Two barrels, double the bolts.", price: 4500, dmg: 11, rate: 8.5, speed: 130, range: 90, splash: 0, color: "#7cff4f", sfx: "twin", home: 0.6, chain: 0, slow: 0, pellets: 1, beam: false, size: 0.34 },
  { id: "scatter", name: "Scatter Cannon", blurb: "A fan of pellets that shreds drones up close.", price: 10000, dmg: 9, rate: 2.2, speed: 110, range: 60, splash: 0, color: "#ffb02a", sfx: "scatter", home: 0.2, chain: 0, slow: 0, pellets: 7, beam: false, size: 0.3 },
  { id: "rail", name: "Rail Lance", blurb: "A piercing slug that punches through everything in a line.", price: 18000, dmg: 70, rate: 1.1, speed: 0, range: 140, splash: 0, color: "#ff3ab0", sfx: "rail", home: 0, chain: 0, slow: 0, pellets: 1, beam: true, size: 0.3 },
  { id: "homing", name: "Seeker Darts", blurb: "Little missiles that chase whatever they lock on to.", price: 28000, dmg: 34, rate: 2.0, speed: 70, range: 120, splash: 4, color: "#ff5a3a", sfx: "homing", home: 4, chain: 0, slow: 0, pellets: 2, beam: false, size: 0.42 },
  { id: "arc", name: "Arc Zapper", blurb: "Lightning that leaps from one target to the next.", price: 42000, dmg: 30, rate: 2.6, speed: 0, range: 70, splash: 0, color: "#9a8aff", sfx: "arc", home: 0, chain: 3, slow: 0, pellets: 1, beam: true, size: 0.3 },
  { id: "frost", name: "Frost Ray", blurb: "Freezing shards that slow rivals and stall drones.", price: 60000, dmg: 24, rate: 3.6, speed: 100, range: 90, splash: 3, color: "#bfeaff", sfx: "frost", home: 1, chain: 0, slow: 0.6, pellets: 1, beam: false, size: 0.46 },
  { id: "plasma", name: "Plasma Cannon", blurb: "Slow, huge balls of plasma that melt boss armour.", price: 90000, dmg: 110, rate: 1.3, speed: 85, range: 120, splash: 7, color: "#ffd23a", sfx: "plasma", home: 1.5, chain: 0, slow: 0, pellets: 1, beam: false, size: 0.9 },
];
export const gunOf = (id: GunId) => GUNS.find((g) => g.id === id) ?? GUNS[0];

export type BombId = "spike" | "oil" | "emp" | "cluster" | "shock" | "strike";
export interface Bomb { id: BombId; name: string; blurb: string; price: number; color: string; recharge: number; dmg: number; radius: number; ahead: boolean }
export const BOMBS: readonly Bomb[] = [
  { id: "spike", name: "Spike Mine", blurb: "Dropped behind you. Any chaser that hits it spins out.", price: 0, color: "#c8ccd4", recharge: 6, dmg: 60, radius: 4, ahead: false },
  { id: "oil", name: "Oil Slick", blurb: "A wide black slick behind you. Rivals slide and lose speed.", price: 0, color: "#6a5aff", recharge: 7, dmg: 20, radius: 6, ahead: false },
  { id: "emp", name: "EMP Pulse", blurb: "A blue pulse around the car. Drones drop and turrets go dark.", price: 8000, color: "#5ad8ff", recharge: 10, dmg: 90, radius: 26, ahead: false },
  { id: "cluster", name: "Cluster Bomb", blurb: "Lobbed ahead, it bursts into a carpet of blasts.", price: 20000, color: "#ff8a3a", recharge: 11, dmg: 120, radius: 9, ahead: true },
  { id: "shock", name: "Shock Ring", blurb: "A ring of force that hurls everything near you away.", price: 34000, color: "#b06aff", recharge: 13, dmg: 160, radius: 18, ahead: false },
  { id: "strike", name: "Air Strike", blurb: "Missiles rain from the sky on every target ahead.", price: 55000, color: "#ffd23a", recharge: 18, dmg: 240, radius: 10, ahead: true },
];
export const bombOf = (id: BombId) => BOMBS.find((b) => b.id === id) ?? BOMBS[0];
export const bombMax = (lv: number) => 2 + Math.floor(lv / 3);

export type UpgradeId = "engine" | "nitro" | "grip" | "armor" | "power" | "magnet" | "recharge" | "luck";
export const UPGRADES: readonly { id: UpgradeId; name: string; blurb: string }[] = [
  { id: "engine", name: "Engine", blurb: "Higher top speed and harder pickup" },
  { id: "nitro", name: "Nitro Tank", blurb: "Longer, stronger nitro" },
  { id: "grip", name: "Tyres", blurb: "More grip in fast bends" },
  { id: "armor", name: "Armour", blurb: "Shots, mines and crashes hurt less" },
  { id: "power", name: "Gun Power", blurb: "Every gun hits harder" },
  { id: "magnet", name: "Coin Magnet", blurb: "Pull coins from further away" },
  { id: "recharge", name: "Bomb Rack", blurb: "Bombs recharge faster and you carry more" },
  { id: "luck", name: "Lucky Charm", blurb: "More power-ups and bigger coin bonuses" },
];
export const MAX_UP = 10;
export const upCost = (lv: number) => Math.round((1200 * Math.pow(1.55, lv)) / 50) * 50;

export type PowerId = "shield" | "magnet" | "slowmo" | "ghost" | "double" | "overdrive";
export const POWERS: readonly PowerId[] = ["shield", "magnet", "slowmo", "ghost", "double", "overdrive"];
export const POWER_SECS: Record<PowerId, number> = { shield: 12, magnet: 14, slowmo: 5, ghost: 7, double: 15, overdrive: 10 };
export const POWER_NAME: Record<PowerId, string> = { shield: "Shield", magnet: "Coin Magnet", slowmo: "Slow-Mo", ghost: "Ghost Mode", double: "Double Coins", overdrive: "Gun Overdrive" };
export const POWER_COLOR: Record<PowerId, string> = { shield: "#5ad8ff", magnet: "#c07aff", slowmo: "#ffd23a", ghost: "#e8f0ff", double: "#ffb02a", overdrive: "#ff5a6a" };
