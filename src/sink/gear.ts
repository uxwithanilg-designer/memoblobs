// Sinkhole Havoc's shop: hole skins (a rim colour, a pattern colour and a pattern swirling down the well), the guns
// your hole spits the things it swallowed back out with, the bombs it throws, and the upgrades.
export type SkinId = "mint" | "lava" | "galaxy" | "candy" | "frost" | "toxic" | "gold" | "ocean" | "thunder" | "rainbow" | "shadow" | "plasma";
export interface Skin { id: SkinId; name: string; a: string; b: string; pattern: number; spin: number; price: number; blurb: string }
export const SKINS: Skin[] = [
  { id: "mint", name: "Mint Pulse", a: "#3af2c0", b: "#c8fff0", pattern: 0, spin: 1, price: 0, blurb: "Cool mint spirals" },
  { id: "candy", name: "Candy Swirl", a: "#ff5aa8", b: "#ffffff", pattern: 1, spin: 1.2, price: 1500, blurb: "Pink and white stripes" },
  { id: "galaxy", name: "Galaxy Core", a: "#9a5aff", b: "#ffffff", pattern: 2, spin: 0.6, price: 2500, blurb: "A starfield down the well" },
  { id: "lava", name: "Lava Maw", a: "#ff6a1a", b: "#ffd23a", pattern: 3, spin: 1.4, price: 4000, blurb: "Flames lick up the walls" },
  { id: "frost", name: "Frostbite", a: "#7ad8ff", b: "#e8faff", pattern: 4, spin: 0.8, price: 6000, blurb: "Rings of ice" },
  { id: "toxic", name: "Toxic Goo", a: "#9aff3a", b: "#3a8a1a", pattern: 5, spin: 1, price: 8500, blurb: "Bubbling green dots" },
  { id: "ocean", name: "Deep Ocean", a: "#2ab8ff", b: "#1a4ad8", pattern: 6, spin: 0.9, price: 11000, blurb: "Rolling blue bands" },
  { id: "thunder", name: "Thunderdome", a: "#ffe83a", b: "#3a8aff", pattern: 7, spin: 1.6, price: 15000, blurb: "Crackling lightning" },
  { id: "gold", name: "Gold Rush", a: "#ffcf3a", b: "#fff2b0", pattern: 0, spin: 1.1, price: 20000, blurb: "Pure gold" },
  { id: "shadow", name: "Shadow King", a: "#ff2a4a", b: "#2a0a10", pattern: 3, spin: 0.7, price: 26000, blurb: "Red fire in the dark" },
  { id: "plasma", name: "Plasma Storm", a: "#3affe8", b: "#ff3ad8", pattern: 7, spin: 2, price: 34000, blurb: "Cyan and magenta plasma" },
  { id: "rainbow", name: "Rainbow Vortex", a: "#ff3a3a", b: "#3aff8a", pattern: 6, spin: 1.3, price: 45000, blurb: "Every colour, always changing" },
];
export type GunId = "spitter" | "twin" | "scatter" | "rail" | "rocket" | "tesla" | "mortar";
export interface Gun { id: GunId; name: string; blurb: string; price: number; dmg: number; rate: number; pellets: number; spread: number; speed: number; range: number; pierce: number; splash: number; home: boolean; chain: number; lob: boolean; color: string }
export const GUNS: Gun[] = [
  { id: "spitter", name: "Junk Spitter", blurb: "Spits what you swallowed back out", price: 0, dmg: 12, rate: 2.6, pellets: 1, spread: 0, speed: 38, range: 26, pierce: 0, splash: 0, home: false, chain: 0, lob: false, color: "#ffd23a" },
  { id: "twin", name: "Twin Spitter", blurb: "Two shots at once", price: 2000, dmg: 11, rate: 3.0, pellets: 2, spread: 0.12, speed: 40, range: 27, pierce: 0, splash: 0, home: false, chain: 0, lob: false, color: "#7affb0" },
  { id: "scatter", name: "Scatter Burst", blurb: "Five pellets, close range", price: 4500, dmg: 9, rate: 1.9, pellets: 5, spread: 0.5, speed: 34, range: 18, pierce: 0, splash: 0, home: false, chain: 0, lob: false, color: "#ff8a3a" },
  { id: "rail", name: "Rail Spike", blurb: "Fast spikes that go through", price: 8000, dmg: 34, rate: 1.2, pellets: 1, spread: 0, speed: 80, range: 40, pierce: 3, splash: 0, home: false, chain: 0, lob: false, color: "#7ad8ff" },
  { id: "rocket", name: "Rocket Pod", blurb: "Homing rockets that blast", price: 13000, dmg: 26, rate: 1.4, pellets: 1, spread: 0, speed: 30, range: 34, pierce: 0, splash: 4, home: true, chain: 0, lob: false, color: "#ff5a3a" },
  { id: "tesla", name: "Tesla Coil", blurb: "Lightning that jumps between targets", price: 19000, dmg: 18, rate: 2.2, pellets: 1, spread: 0, speed: 0, range: 22, pierce: 0, splash: 0, home: false, chain: 3, lob: false, color: "#b07aff" },
  { id: "mortar", name: "Gravity Mortar", blurb: "Lobs a shell that pulls things together", price: 27000, dmg: 40, rate: 0.9, pellets: 1, spread: 0, speed: 24, range: 36, pierce: 0, splash: 7, home: false, chain: 0, lob: true, color: "#ff3ad8" },
];
export type BombId = "quake" | "freeze" | "magnet" | "nova";
export interface BombDef { id: BombId; name: string; blurb: string; price: number; radius: number; dmg: number; color: string }
export const BOMBS: BombDef[] = [
  { id: "quake", name: "Quake Bomb", blurb: "Topples buildings, shakes rivals down a size", price: 0, radius: 11, dmg: 260, color: "#ff8a2a" },
  { id: "freeze", name: "Freeze Bomb", blurb: "Freezes rival holes solid", price: 6000, radius: 13, dmg: 90, color: "#7ad8ff" },
  { id: "magnet", name: "Magnet Bomb", blurb: "Pulls everything round it into a pile", price: 10000, radius: 16, dmg: 60, color: "#b07aff" },
  { id: "nova", name: "Nova Bomb", blurb: "A huge blast that flattens blocks", price: 22000, radius: 18, dmg: 480, color: "#ffe83a" },
];
export type UpgradeId = "start" | "speed" | "magnet" | "power" | "ammo" | "bombs" | "coins" | "armor";
export const UPGRADES: { id: UpgradeId; name: string; blurb: string }[] = [
  { id: "start", name: "Head Start", blurb: "Start every phase a size bigger" },
  { id: "speed", name: "Speed", blurb: "Your hole moves faster" },
  { id: "magnet", name: "Pull", blurb: "Things near the rim slide in" },
  { id: "power", name: "Gun Power", blurb: "Every shot hits harder" },
  { id: "ammo", name: "Ammo Belt", blurb: "Carry more junk to spit" },
  { id: "bombs", name: "Bomb Belt", blurb: "Carry more bombs" },
  { id: "coins", name: "Lucky Coins", blurb: "More coins from everything" },
  { id: "armor", name: "Thick Rim", blurb: "Shots and stomps shrink you less" },
];
export const MAX_UP = 6;
export const upCost = (lv: number) => Math.round(400 * Math.pow(1.85, lv));
export const bombCap = (lv: number) => 3 + lv;
export const ammoCap = (lv: number) => 30 + lv * 10;
export const skinOf = (id: SkinId) => SKINS.find((s) => s.id === id) ?? SKINS[0];
export const gunOf = (id: GunId) => GUNS.find((g) => g.id === id) ?? GUNS[0];
export const bombOf = (id: BombId) => BOMBS.find((b) => b.id === id) ?? BOMBS[0];
