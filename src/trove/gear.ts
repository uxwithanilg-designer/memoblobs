// Treasure Smash's gear: the Gem Hammer and five guns (each with its own ammo you find on the site and in crates),
// three bombs, the upgrades you buy with coins, and the timed powers inside ? boxes.
import type { ToolKind } from "./blocks";

export type AmmoKind = "bullets" | "shells" | "rockets" | "cells";
export type BombKind = "dynamite" | "cluster" | "mega";
export interface ToolDef {
  id: ToolKind; name: string; short: string; ammo: AmmoKind | null;
  /** shots per second, damage to guardians per hit, how far it reaches */
  rate: number; dmg: number; reach: number; pellets?: number; spread?: number;
  color: string; line: string;
}
export const TOOLS: ToolDef[] = [
  { id: "hammer", name: "Gem Hammer", short: "Hammer", ammo: null, rate: 2.4, dmg: 34, reach: 2.7, color: "#FFD23F", line: "Smashes soil, sand, wood, pots and crates — chips stone" },
  { id: "pistol", name: "Pebble Pistol", short: "Pistol", ammo: "bullets", rate: 4, dmg: 16, reach: 46, color: "#FFE45C", line: "Gets through stone and even granite, one bullet at a time" },
  { id: "smg", name: "Rattler", short: "Rattler", ammo: "bullets", rate: 10, dmg: 9, reach: 40, color: "#FFB627", line: "A hail of bullets: shreds walls and swarms" },
  { id: "shotgun", name: "Boomstick", short: "Boomstick", ammo: "shells", rate: 1.4, dmg: 12, reach: 22, pellets: 7, spread: 0.11, color: "#FF8A3D", line: "Seven pellets: blasts a hole in a wall in one shot" },
  { id: "rocket", name: "Rock Breaker", short: "Rocket", ammo: "rockets", rate: 0.9, dmg: 90, reach: 60, color: "#FF5A2A", line: "Rockets blow up stone, granite — and dent iron" },
  { id: "laser", name: "Gem Laser", short: "Laser", ammo: "cells", rate: 20, dmg: 4, reach: 22, color: "#7CF5FF", line: "A beam that cuts through anything, iron and vault steel too" },
];
export const toolOf = (id: ToolKind) => TOOLS.find((t) => t.id === id)!;
export const AMMO: Record<AmmoKind, { name: string; per: number; max: number; color: string }> = {
  bullets: { name: "Bullets", per: 30, max: 240, color: "#FFE45C" },
  shells: { name: "Shells", per: 8, max: 48, color: "#FF8A3D" },
  rockets: { name: "Rockets", per: 3, max: 18, color: "#FF5A2A" },
  cells: { name: "Laser cells", per: 60, max: 400, color: "#7CF5FF" },
};
export const BOMBS: Record<BombKind, { name: string; radius: number; fuse: number; dmg: number; color: string; line: string }> = {
  dynamite: { name: "Dynamite", radius: 2.7, fuse: 1.6, dmg: 70, color: "#E23B3B", line: "Blows open iron safes and dents vault steel" },
  cluster: { name: "Cluster bomb", radius: 1.8, fuse: 1.4, dmg: 45, color: "#FFB627", line: "Splits into four small blasts" },
  mega: { name: "Mega TNT", radius: 4.3, fuse: 2.2, dmg: 140, color: "#FF5CE1", line: "Nothing stands up to it — not even the vault" },
};

export type UpgradeId = "hammer" | "guns" | "scanner" | "armor" | "pack" | "magnet";
export const MAX_LEVEL = 8;
export const UPGRADES: { id: UpgradeId; label: string; hint: string }[] = [
  { id: "hammer", label: "Hammer power", hint: "Each blow breaks blocks faster" },
  { id: "guns", label: "Gun power", hint: "Harder hits on blocks and guardians" },
  { id: "scanner", label: "Gold Sense", hint: "The scanner reaches further and recharges faster" },
  { id: "armor", label: "Armor", hint: "More health" },
  { id: "pack", label: "Bigger pack", hint: "Carry more ammo and bombs" },
  { id: "magnet", label: "Loot magnet", hint: "Pull coins and treasure in from further" },
];
export type Levels = Record<UpgradeId, number>;
export const NO_UPGRADES: Levels = { hammer: 0, guns: 0, scanner: 0, armor: 0, pack: 0, magnet: 0 };
export const upgradeCost = (level: number) => Math.round((150 * Math.pow(1.6, level)) / 10) * 10;
export interface Stats { hammer: number; guns: number; scanRange: number; scanRecharge: number; hp: number; pack: number; magnet: number }
export function statsFor(l: Levels): Stats {
  return {
    hammer: 1 + 0.18 * l.hammer, guns: 1 + 0.15 * l.guns, scanRange: 1 + 0.07 * l.scanner, scanRecharge: 1 - 0.05 * l.scanner,
    hp: 100 + 15 * l.armor, pack: 1 + 0.2 * l.pack, magnet: 1.4 + 0.35 * l.magnet,
  };
}

export type PowerId = "xray" | "mega" | "magnet" | "rapid" | "shield" | "sense";
export const POWERS: Record<PowerId, { name: string; secs: number; color: string; line: string }> = {
  xray: { name: "X-ray eyes", secs: 12, color: "#7CF5FF", line: "See every treasure near you through walls" },
  mega: { name: "Mega hammer", secs: 14, color: "#FFD23F", line: "Your hammer smashes even granite and iron" },
  magnet: { name: "Treasure magnet", secs: 16, color: "#3EE08F", line: "Coins, ammo and loose treasure fly to you" },
  rapid: { name: "Rapid fire", secs: 12, color: "#FF6A2B", line: "Every gun fires twice as fast and uses no ammo" },
  shield: { name: "Bubble shield", secs: 18, color: "#9FF0FF", line: "Guardians can't hurt you" },
  sense: { name: "Super sense", secs: 15, color: "#B98AFF", line: "The scanner recharges at once, every time" },
};
export const POWER_IDS = Object.keys(POWERS) as PowerId[];
