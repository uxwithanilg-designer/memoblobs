// Stickman Cube Hunter's armory: the stickman heroes (colour, perk), the guns (how they shoot and how hard), the bombs
// (thrown with the bomb button) and the upgrades bought with coins.

export interface Hero { id: string; name: string; color: string; glow: string; perk: string; price: number; hp: number; fuel: number; dmg: number; rate: number; coin: number; regen: number; armor: number; bomb: number }
export const HEROES: Hero[] = [
  { id: "blaze", name: "Blaze", color: "#ff2a2a", glow: "#ffd2a0", perk: "Balanced all-rounder", price: 0, hp: 1, fuel: 1, dmg: 1, rate: 1, coin: 1, regen: 0, armor: 0, bomb: 1 },
  { id: "tide", name: "Tide", color: "#2a8cff", glow: "#bfe6ff", perk: "Bigger jetpack tank", price: 1500, hp: 1, fuel: 1.6, dmg: 1, rate: 1, coin: 1, regen: 0, armor: 0, bomb: 1 },
  { id: "moss", name: "Moss", color: "#3ccf4a", glow: "#d8ffc0", perk: "Heals over time", price: 3000, hp: 1.05, fuel: 1, dmg: 1, rate: 1, coin: 1, regen: 6, armor: 0, bomb: 1 },
  { id: "volt", name: "Volt", color: "#ffd21e", glow: "#fff6b0", perk: "Fires 20% faster", price: 5000, hp: 1, fuel: 1, dmg: 1, rate: 1.2, coin: 1, regen: 0, armor: 0, bomb: 1 },
  { id: "ember", name: "Ember", color: "#ff7a1a", glow: "#ffd0a0", perk: "Bombs hit 50% harder", price: 8000, hp: 1, fuel: 1, dmg: 1.05, rate: 1, coin: 1, regen: 0, armor: 0, bomb: 1.5 },
  { id: "frost", name: "Frost", color: "#e8f4ff", glow: "#9af2ff", perk: "Takes 25% less damage", price: 12000, hp: 1.1, fuel: 1, dmg: 1, rate: 1, coin: 1, regen: 0, armor: 0.25, bomb: 1 },
  { id: "shade", name: "Shade", color: "#9a4aff", glow: "#e0c0ff", perk: "Hits 25% harder", price: 18000, hp: 1, fuel: 1.1, dmg: 1.25, rate: 1, coin: 1, regen: 0, armor: 0, bomb: 1 },
  { id: "onyx", name: "Onyx", color: "#23252e", glow: "#ffcf4a", perk: "Picks up 50% more coins", price: 26000, hp: 1.15, fuel: 1.1, dmg: 1.1, rate: 1.05, coin: 1.5, regen: 2, armor: 0.1, bomb: 1.1 },
];

export type GunId = "pistol" | "smg" | "shotgun" | "rifle" | "minigun" | "sniper" | "rocket" | "laser" | "flamer" | "tesla" | "plasma";
export interface Gun {
  id: GunId; name: string; blurb: string; price: number;
  /** damage per bullet (per second for beams), shots per second, bullets per clip, reload seconds */
  dmg: number; rate: number; clip: number; reload: number;
  /** pellets per shot, spread (radians), bullet speed, bullets that go through, splash radius */
  pellets: number; spread: number; speed: number; pierce: number; splash: number;
  kind: "bullet" | "rocket" | "beam" | "flame" | "arc" | "orb";
  color: string; size: number; kick: number; range: number;
}
export const GUNS: Gun[] = [
  { id: "pistol", name: "Pocket Blaster", blurb: "Trusty and quick to reload", price: 0, dmg: 24, rate: 4.2, clip: 12, reload: 0.9, pellets: 1, spread: 0.02, speed: 42, pierce: 0, splash: 0, kind: "bullet", color: "#ffe27a", size: 1, kick: 0.15, range: 26 },
  { id: "smg", name: "Buzz SMG", blurb: "A hail of little bullets", price: 900, dmg: 15, rate: 12, clip: 36, reload: 1.2, pellets: 1, spread: 0.07, speed: 44, pierce: 0, splash: 0, kind: "bullet", color: "#ffd25a", size: 0.85, kick: 0.08, range: 24 },
  { id: "shotgun", name: "Thunder Pump", blurb: "Six pellets, close and loud", price: 2200, dmg: 17, rate: 1.7, clip: 6, reload: 1.4, pellets: 6, spread: 0.2, speed: 38, pierce: 0, splash: 0, kind: "bullet", color: "#ffb04a", size: 0.9, kick: 0.45, range: 16 },
  { id: "rifle", name: "Ranger AR", blurb: "Hard hits, long range", price: 4000, dmg: 34, rate: 8, clip: 30, reload: 1.3, pellets: 1, spread: 0.03, speed: 52, pierce: 0, splash: 0, kind: "bullet", color: "#fff0a0", size: 1, kick: 0.12, range: 32 },
  { id: "minigun", name: "Bulldozer Minigun", blurb: "Spins up into a storm of lead", price: 7000, dmg: 19, rate: 22, clip: 150, reload: 2.2, pellets: 1, spread: 0.08, speed: 48, pierce: 0, splash: 0, kind: "bullet", color: "#ffcf5a", size: 0.9, kick: 0.06, range: 28 },
  { id: "sniper", name: "Longshot", blurb: "One shot goes through a whole line", price: 9500, dmg: 210, rate: 1.3, clip: 5, reload: 1.6, pellets: 1, spread: 0, speed: 90, pierce: 6, splash: 0, kind: "bullet", color: "#a8f6ff", size: 1.5, kick: 0.6, range: 44 },
  { id: "rocket", name: "Boomstick RPG", blurb: "Rockets that blow up crowds", price: 13000, dmg: 150, rate: 1.25, clip: 4, reload: 1.8, pellets: 1, spread: 0, speed: 26, pierce: 0, splash: 3.6, kind: "rocket", color: "#ff8a3a", size: 1.4, kick: 0.7, range: 34 },
  { id: "laser", name: "Photon Beam", blurb: "A steady beam that melts cubes", price: 17000, dmg: 260, rate: 10, clip: 60, reload: 1.6, pellets: 1, spread: 0, speed: 0, pierce: 3, splash: 0, kind: "beam", color: "#ff3a6a", size: 1, kick: 0, range: 22 },
  { id: "flamer", name: "Dragon Breath", blurb: "A roaring cone of fire", price: 22000, dmg: 230, rate: 12, clip: 80, reload: 1.7, pellets: 1, spread: 0.35, speed: 16, pierce: 9, splash: 0, kind: "flame", color: "#ff7a1a", size: 1, kick: 0, range: 9 },
  { id: "tesla", name: "Arc Coil", blurb: "Lightning that jumps between monsters", price: 28000, dmg: 95, rate: 5, clip: 24, reload: 1.5, pellets: 1, spread: 0, speed: 0, pierce: 4, splash: 0, kind: "arc", color: "#7ae8ff", size: 1, kick: 0.1, range: 18 },
  { id: "plasma", name: "Nova Cannon", blurb: "Plasma orbs that burst into sparks", price: 36000, dmg: 130, rate: 3.2, clip: 16, reload: 1.6, pellets: 1, spread: 0, speed: 30, pierce: 1, splash: 2.6, kind: "orb", color: "#b06aff", size: 1.5, kick: 0.35, range: 30 },
];

export type BombId = "grenade" | "cluster" | "freeze" | "tnt" | "airstrike" | "turret";
export interface Bomb { id: BombId; name: string; blurb: string; price: number; dmg: number; radius: number }
export const BOMBS: Bomb[] = [
  { id: "grenade", name: "Frag Grenade", blurb: "A bouncing boom", price: 0, dmg: 260, radius: 4 },
  { id: "cluster", name: "Cluster Bomb", blurb: "Bursts into five little bombs", price: 2500, dmg: 170, radius: 3 },
  { id: "freeze", name: "Frost Bomb", blurb: "Freezes every monster nearby solid", price: 5500, dmg: 120, radius: 6 },
  { id: "tnt", name: "Mega TNT", blurb: "Drop it, run, watch the cubes fly", price: 9000, dmg: 620, radius: 6.5 },
  { id: "airstrike", name: "Meteor Strike", blurb: "Calls burning rocks down ahead of you", price: 15000, dmg: 380, radius: 4 },
  { id: "turret", name: "Sentry Bot", blurb: "A little gun that fights beside you", price: 21000, dmg: 30, radius: 18 },
];

export type UpgradeId = "health" | "damage" | "rate" | "clip" | "fuel" | "armor" | "magnet" | "bombs";
export const UPGRADES: { id: UpgradeId; name: string; blurb: string }[] = [
  { id: "health", name: "Health", blurb: "+15% health" },
  { id: "damage", name: "Damage", blurb: "+12% gun damage" },
  { id: "rate", name: "Fire rate", blurb: "+6% faster shooting" },
  { id: "clip", name: "Big clips", blurb: "+15% bullets, quicker reload" },
  { id: "fuel", name: "Jetpack", blurb: "+15% jetpack fuel" },
  { id: "armor", name: "Armor", blurb: "-6% damage taken" },
  { id: "magnet", name: "Coin magnet", blurb: "Pulls coins from further" },
  { id: "bombs", name: "Bomb bag", blurb: "+1 bomb you can carry" },
];
export const MAX_UP = 10;
export const upCost = (lv: number) => Math.round(250 * Math.pow(1.62, lv));
export const bombCap = (lv: number) => 3 + lv;
export const magnetR = (lv: number) => 2.4 + lv * 0.55;
export const hpOf = (h: Hero, lv: number) => Math.round(380 * h.hp * (1 + lv * 0.15));
