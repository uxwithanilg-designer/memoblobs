// The Umbra Knight's gear: blades for close work, sidearms that fire on their own at anything out of reach, bombs,
// timed powers from glowing orbs, and the upgrades bought with coins. Prices climb so a long war always has a goal.

export type BladeId = "dusk" | "raven" | "moon" | "grave" | "titan" | "void" | "sun" | "abyss";
export type SideId = "xbow" | "staff" | "rune" | "cannon" | "storm" | "repeater" | "dragon" | "eclipse";
export type BombId = "soul" | "fire" | "frost" | "thunder" | "hole" | "meteor";
export type PowerId = "rage" | "haste" | "shield" | "magnet" | "double" | "frenzy" | "surge";
export type UpgradeId = "might" | "vitality" | "swift" | "legion" | "reach" | "command" | "greed" | "recharge";

export interface Blade { id: BladeId; name: string; price: number; color: string; glow: string; desc: string; dmg: number; rate: number; reach: number; arc: number; heavy: boolean; cleave: number; lunge: number }
export interface Side { id: SideId; name: string; price: number; color: string; desc: string; dmg: number; rate: number; range: number; speed: number; pellets: number; spread: number; splash: number; pierce: number; chain: number; homing: boolean; sfx: string }
export interface Bomb { id: BombId; name: string; price: number; color: string; desc: string; dmg: number; radius: number; recharge: number; sfx: string }
export interface Power { id: PowerId; name: string; color: string; secs: number; desc: string }
export interface Upgrade { id: UpgradeId; name: string; desc: string; max: number; base: number }

export const BLADES: readonly Blade[] = [
  { id: "dusk", name: "Dusk Blade", price: 0, color: "#8a7ab8", glow: "#b48aff", desc: "A plain knight's sword with a violet edge. Quick three-hit combo.", dmg: 22, rate: 0.42, reach: 2.2, arc: 1.9, heavy: false, cleave: 3, lunge: 0.4 },
  { id: "raven", name: "Raven Axe", price: 900, color: "#4a4a5a", glow: "#ff5a7a", desc: "Wide swings that knock grunts flat.", dmg: 34, rate: 0.55, reach: 2.4, arc: 2.4, heavy: false, cleave: 5, lunge: 0.3 },
  { id: "moon", name: "Moon Spear", price: 2200, color: "#c8d0e8", glow: "#7ad8ff", desc: "Long thrusts that pierce a whole line.", dmg: 30, rate: 0.4, reach: 3.6, arc: 0.9, heavy: false, cleave: 6, lunge: 0.8 },
  { id: "grave", name: "Grave Scythe", price: 4200, color: "#3a3a4a", glow: "#7aff9a", desc: "Spinning reaps all around you. Souls linger longer.", dmg: 36, rate: 0.6, reach: 3.0, arc: 6.3, heavy: false, cleave: 9, lunge: 0.2 },
  { id: "titan", name: "Titan Hammer", price: 6800, color: "#8a6a4a", glow: "#ffb84a", desc: "Slow slams that shake the ground and stun.", dmg: 78, rate: 0.95, reach: 2.8, arc: 3.4, heavy: true, cleave: 10, lunge: 0.2 },
  { id: "void", name: "Void Katana", price: 9800, color: "#1a1a2a", glow: "#c84aff", desc: "Blink-fast cuts that dash you through the crowd.", dmg: 42, rate: 0.3, reach: 2.6, arc: 1.6, heavy: false, cleave: 5, lunge: 1.6 },
  { id: "sun", name: "Sunbreaker", price: 14000, color: "#e8d08a", glow: "#fff0a8", desc: "A greatsword of trapped daylight. Every third swing bursts.", dmg: 70, rate: 0.7, reach: 3.2, arc: 2.6, heavy: true, cleave: 12, lunge: 0.4 },
  { id: "abyss", name: "Abyss Twinblades", price: 20000, color: "#2a1a3a", glow: "#ff3aff", desc: "Two blades, a storm of cuts, and a shadow clone on every kill.", dmg: 40, rate: 0.2, reach: 2.4, arc: 2.8, heavy: false, cleave: 7, lunge: 0.9 },
];

export const SIDES: readonly Side[] = [
  { id: "xbow", name: "Hand Crossbow", price: 0, color: "#a88a5a", desc: "Bolts at whatever's out of sword reach.", dmg: 16, rate: 0.55, range: 18, speed: 40, pellets: 1, spread: 0.02, splash: 0, pierce: 0, chain: 0, homing: false, sfx: "xbow" },
  { id: "staff", name: "Shadow Staff", price: 1200, color: "#7a4ac8", desc: "Slow seeking orbs of shadow.", dmg: 26, rate: 0.7, range: 20, speed: 18, pellets: 1, spread: 0, splash: 1.6, pierce: 0, chain: 0, homing: true, sfx: "staff" },
  { id: "rune", name: "Rune Bow", price: 2800, color: "#4ab8a8", desc: "Three glowing arrows at once.", dmg: 14, rate: 0.6, range: 22, speed: 46, pellets: 3, spread: 0.16, splash: 0, pierce: 1, chain: 0, homing: false, sfx: "rune" },
  { id: "cannon", name: "Hand Cannon", price: 4600, color: "#5a5a62", desc: "A blackpowder blast that bowls over a crowd.", dmg: 60, rate: 1.1, range: 16, speed: 34, pellets: 1, spread: 0, splash: 3.2, pierce: 0, chain: 0, homing: false, sfx: "cannon" },
  { id: "storm", name: "Storm Wand", price: 7200, color: "#7ab8ff", desc: "Lightning that leaps between foes.", dmg: 30, rate: 0.5, range: 18, speed: 0, pellets: 1, spread: 0, splash: 0, pierce: 0, chain: 4, homing: false, sfx: "storm" },
  { id: "repeater", name: "Soul Repeater", price: 10500, color: "#b48aff", desc: "A rattling stream of soul bolts.", dmg: 11, rate: 0.09, range: 20, speed: 50, pellets: 1, spread: 0.06, splash: 0, pierce: 0, chain: 0, homing: false, sfx: "repeat" },
  { id: "dragon", name: "Dragon Cannon", price: 15000, color: "#e8683a", desc: "Fireballs that burst into flame rings.", dmg: 110, rate: 1.3, range: 24, speed: 26, pellets: 1, spread: 0, splash: 4.8, pierce: 0, chain: 0, homing: false, sfx: "dragon" },
  { id: "eclipse", name: "Eclipse Orb", price: 21000, color: "#ffd23a", desc: "A black sun that pierces everything in a line.", dmg: 90, rate: 0.9, range: 28, speed: 30, pellets: 1, spread: 0, splash: 2.4, pierce: 8, chain: 0, homing: false, sfx: "eclipse" },
];

export const BOMBS: readonly Bomb[] = [
  { id: "soul", name: "Soul Bomb", price: 0, color: "#b48aff", desc: "A burst of shadow that hurts and knocks back.", dmg: 120, radius: 5, recharge: 12, sfx: "bomb_soul" },
  { id: "fire", name: "Fire Flask", price: 1500, color: "#ff7a2a", desc: "A pool of flame that burns for seconds.", dmg: 40, radius: 4.5, recharge: 13, sfx: "bomb_fire" },
  { id: "frost", name: "Frost Orb", price: 3200, color: "#7ae8ff", desc: "Freezes everything around in ice.", dmg: 60, radius: 6, recharge: 15, sfx: "bomb_frost" },
  { id: "thunder", name: "Thunder Rune", price: 5600, color: "#ffe14a", desc: "Calls lightning down on a ring of foes.", dmg: 180, radius: 6.5, recharge: 16, sfx: "bomb_thunder" },
  { id: "hole", name: "Black Hole", price: 9000, color: "#6a3aff", desc: "Pulls a whole squad together, then pops.", dmg: 240, radius: 8, recharge: 20, sfx: "bomb_hole" },
  { id: "meteor", name: "Meteor Call", price: 14000, color: "#ff4a3a", desc: "Three meteors from the sky. The ground shakes.", dmg: 420, radius: 7.5, recharge: 24, sfx: "bomb_meteor" },
];

export const POWERS: readonly Power[] = [
  { id: "rage", name: "Rage", color: "#ff4a5a", secs: 10, desc: "Double damage" },
  { id: "haste", name: "Haste", color: "#4affd8", secs: 10, desc: "Run and swing faster" },
  { id: "shield", name: "Aegis", color: "#7ab8ff", secs: 12, desc: "Take no damage" },
  { id: "magnet", name: "Magnet", color: "#ffd23a", secs: 14, desc: "Coins and souls fly to you" },
  { id: "double", name: "Double Gold", color: "#ffb84a", secs: 15, desc: "Twice the coins" },
  { id: "frenzy", name: "Frenzy", color: "#ff7aff", secs: 9, desc: "Sidearm fires three times as fast" },
  { id: "surge", name: "Legion Surge", color: "#b48aff", secs: 12, desc: "Your shadows hit twice as hard" },
];

export const UPGRADES: readonly Upgrade[] = [
  { id: "might", name: "Might", desc: "+12% weapon damage per level", max: 10, base: 400 },
  { id: "vitality", name: "Vitality", desc: "+15% health per level", max: 10, base: 350 },
  { id: "swift", name: "Swiftness", desc: "+5% run and swing speed per level", max: 8, base: 450 },
  { id: "legion", name: "Legion", desc: "+4 shadow soldiers in your army per level", max: 12, base: 600 },
  { id: "reach", name: "Soul Reach", desc: "Raise souls from farther away; at level 4 they rise on their own", max: 8, base: 500 },
  { id: "command", name: "Command", desc: "+12% shadow damage and health per level", max: 10, base: 550 },
  { id: "greed", name: "Greed", desc: "+10% coins per level", max: 8, base: 500 },
  { id: "recharge", name: "Recharge", desc: "Bombs and the Umbral Burst refill 8% faster per level", max: 8, base: 450 },
];

export const upgradeCost = (u: Upgrade, lv: number) => Math.round(u.base * Math.pow(1.55, lv));
export const bladeOf = (id: BladeId) => BLADES.find((b) => b.id === id) ?? BLADES[0];
export const sideOf = (id: SideId) => SIDES.find((s) => s.id === id) ?? SIDES[0];
export const bombOf = (id: BombId) => BOMBS.find((b) => b.id === id) ?? BOMBS[0];
export const powerOf = (id: PowerId) => POWERS.find((p) => p.id === id) ?? POWERS[0];
export const armyCap = (legion: number) => 8 + legion * 4;
