// Getaway Gunner's gear: the crew (six gunners, each with a signature gun, an ability and a knack), the power weapons
// that drop from supply crates, the upgrades bought in the Garage and the crew's rides.
import type { CrewId, GunPart } from "./people";
import type { RideId } from "./cars";

export type GunId = "rifle" | "smg" | "hmg" | "launcher" | "marksman" | "tesla";
export type PowerId = "rocket" | "minigun" | "rail" | "flak";
export type AbilityId = "nitro" | "drone" | "oil" | "airstrike" | "focus" | "emp";
export type UpgradeId = "dmg" | "rate" | "mag" | "armor" | "repair" | "grenades" | "ability" | "loot";

export interface Gun {
  id: GunId | PowerId; name: string; part: GunPart;
  /** damage per bullet (per pellet), rounds per minute, magazine (0 = endless), reload seconds */
  dmg: number; rpm: number; mag: number; reload: number;
  /** spread in radians, pellets per shot */
  spread: number; pellets: number;
  /** explosion radius (0 = bullets), pierces through this many, chains to this many more */
  splash: number; pierce: number; chain: number;
  /** projectile speed (0 = instant), arc (lobbed) */
  speed: number; arc: boolean;
  /** extra damage on weak spots (drivers, tyres, fuel tanks) */
  crit: number;
  /** the minigun needs a moment to spin up */
  spinUp: number;
  sfx: string; color: string;
}
const G = (g: Partial<Gun> & Pick<Gun, "id" | "name" | "part" | "dmg" | "rpm" | "mag" | "reload" | "sfx" | "color">): Gun => ({ spread: 0.008, pellets: 1, splash: 0, pierce: 0, chain: 0, speed: 0, arc: false, crit: 2, spinUp: 0, ...g });
export const GUNS: Record<GunId | PowerId, Gun> = {
  rifle: G({ id: "rifle", name: "Road Rifle", part: "rifle", dmg: 16, rpm: 560, mag: 30, reload: 1.5, sfx: "rifle", color: "#FFD23F" }),
  smg: G({ id: "smg", name: "Twin Buzzers", part: "smg", dmg: 8.5, rpm: 1150, mag: 50, reload: 1.3, spread: 0.02, crit: 1.8, sfx: "smg", color: "#FFB627" }),
  hmg: G({ id: "hmg", name: "Big Bertha", part: "hmg", dmg: 21, rpm: 640, mag: 90, reload: 2.4, spread: 0.016, spinUp: 0.5, sfx: "hmg", color: "#FF8A3D" }),
  launcher: G({ id: "launcher", name: "Boom Tube", part: "launcher", dmg: 95, rpm: 95, mag: 6, reload: 2.0, splash: 4.2, speed: 48, arc: true, crit: 1.3, sfx: "launcher", color: "#FF5A2A" }),
  marksman: G({ id: "marksman", name: "Long Shot", part: "marksman", dmg: 85, rpm: 110, mag: 8, reload: 1.7, spread: 0.001, pierce: 2, crit: 3.2, sfx: "marksman", color: "#7CF5FF" }),
  tesla: G({ id: "tesla", name: "Tesla Coil", part: "tesla", dmg: 13, rpm: 700, mag: 60, reload: 1.6, spread: 0.006, chain: 2, crit: 1.6, sfx: "tesla", color: "#B6FF5C" }),
  rocket: G({ id: "rocket", name: "Rocket Pod", part: "rocket", dmg: 260, rpm: 120, mag: 0, reload: 0, splash: 6, speed: 60, crit: 1.2, sfx: "rocket", color: "#FF5A2A" }),
  minigun: G({ id: "minigun", name: "Minigun", part: "minigun", dmg: 19, rpm: 1800, mag: 0, reload: 0, spread: 0.02, spinUp: 0.4, sfx: "minigun", color: "#FFB627" }),
  rail: G({ id: "rail", name: "Railgun", part: "rail", dmg: 420, rpm: 60, mag: 0, reload: 0, spread: 0, pierce: 8, crit: 2, sfx: "rail", color: "#3DF5FF" }),
  flak: G({ id: "flak", name: "Flak Cannon", part: "flak", dmg: 22, rpm: 150, mag: 0, reload: 0, spread: 0.07, pellets: 9, crit: 1.5, sfx: "flak", color: "#FF8A3D" }),
};
/** how many shots a power weapon gives */
export const POWER_AMMO: Record<PowerId, number> = { rocket: 14, minigun: 420, rail: 12, flak: 30 };
export const POWER_IDS: PowerId[] = ["rocket", "minigun", "rail", "flak"];

export interface Ability { id: AbilityId; name: string; cd: number; dur: number; line: string; icon: string }
export const ABILITIES: Record<AbilityId, Ability> = {
  nitro: { id: "nitro", name: "Nitro", cd: 22, dur: 4, line: "Rosa floors it: the chasers fall far behind and slam into each other", icon: "🔥" },
  drone: { id: "drone", name: "Wingman Drone", cd: 26, dur: 12, line: "A gun drone flies with you and shoots at the chasers", icon: "🛸" },
  oil: { id: "oil", name: "Oil Slick", cd: 20, dur: 0, line: "Dump oil on the road: whatever drives through it spins out", icon: "🛢️" },
  airstrike: { id: "airstrike", name: "Airstrike", cd: 30, dur: 0, line: "Bombs rain down on the road behind you", icon: "💣" },
  focus: { id: "focus", name: "Dead Eye", cd: 24, dur: 4, line: "Time slows down: every shot is a critical", icon: "🎯" },
  emp: { id: "emp", name: "EMP Blast", cd: 26, dur: 5, line: "Engines die, drones drop: the chase coasts to a stop", icon: "⚡" },
};

export interface Crew { id: CrewId; name: string; title: string; gun: GunId; ability: AbilityId; knack: string; unlockAt: number; price: number; color: string }
export const CREW: Crew[] = [
  { id: "ace", name: "Ace", title: "The Leader", gun: "rifle", ability: "nitro", knack: "+10% damage", unlockAt: 1, price: 0, color: "#D8342E" },
  { id: "juno", name: "Juno", title: "The Speed Demon", gun: "smg", ability: "drone", knack: "Reloads 30% faster", unlockAt: 6, price: 3000, color: "#FF6FB8" },
  { id: "moose", name: "Moose", title: "The Wall", gun: "hmg", ability: "oil", knack: "The truck takes 20% less damage", unlockAt: 18, price: 6000, color: "#4E8E48" },
  { id: "vee", name: "Vee", title: "The Demolisher", gun: "launcher", ability: "airstrike", knack: "Bigger explosions", unlockAt: 35, price: 9000, color: "#F0A83A" },
  { id: "hawk", name: "Hawk", title: "The Sharpshooter", gun: "marksman", ability: "focus", knack: "Weak-spot hits do 50% more", unlockAt: 60, price: 14000, color: "#A8542E" },
  { id: "sparks", name: "Sparks", title: "The Inventor", gun: "tesla", ability: "emp", knack: "Abilities recharge 25% faster", unlockAt: 90, price: 20000, color: "#B85AFF" },
];
export const crewOf = (id: CrewId) => CREW.find((c) => c.id === id)!;

export interface Ride { id: RideId; name: string; line: string; hp: number; unlockAt: number; price: number; color: string; accent: string }
export const RIDES: Ride[] = [
  { id: "pickup", name: "Getaway Pickup", line: "The crew's trusty truck", hp: 1, unlockAt: 1, price: 0, color: "#2E8AE8", accent: "#FFD23F" },
  { id: "rally", name: "Rally Raider", line: "Light and quick: nitro lasts longer", hp: 1.1, unlockAt: 10, price: 2500, color: "#F0D23A", accent: "#E8402E" },
  { id: "van", name: "Armoured Van", line: "Thick doors: +25% truck health", hp: 1.25, unlockAt: 25, price: 6000, color: "#4A5A6A", accent: "#FF8A3D" },
  { id: "monster", name: "Big Foot", line: "Monster wheels: +40% health, rams hurt more", hp: 1.4, unlockAt: 45, price: 11000, color: "#7A3AA8", accent: "#3AE8A0" },
  { id: "halftrack", name: "Road Fortress", line: "Tracks and plates: +60% health", hp: 1.6, unlockAt: 80, price: 17000, color: "#5A6A3A", accent: "#E8C83A" },
  { id: "hover", name: "Hover Hauler", line: "From the future: +50% health, shield recharges", hp: 1.5, unlockAt: 140, price: 26000, color: "#2A2A40", accent: "#5AF0FF" },
];
export const rideOf = (id: RideId) => RIDES.find((r) => r.id === id)!;

export interface Upgrade { id: UpgradeId; name: string; line: string; max: number; base: number }
export const UPGRADES: Upgrade[] = [
  { id: "dmg", name: "Firepower", line: "+7% damage per level", max: 12, base: 220 },
  { id: "rate", name: "Hair Trigger", line: "+4% fire rate per level", max: 10, base: 260 },
  { id: "mag", name: "Ammo Belt", line: "+12% magazine per level", max: 8, base: 200 },
  { id: "armor", name: "Armour Plating", line: "+10% truck health per level", max: 12, base: 240 },
  { id: "repair", name: "Toolbox", line: "Repair kits fix 15% more per level", max: 6, base: 220 },
  { id: "grenades", name: "Grenade Bag", line: "+1 grenade per level", max: 5, base: 260 },
  { id: "ability", name: "Turbo Charger", line: "Abilities recharge 6% faster per level", max: 8, base: 300 },
  { id: "loot", name: "Scrap Magnet", line: "+8% coins per level", max: 8, base: 280 },
];
export type Levels = Record<UpgradeId, number>;
export const NO_LEVELS: Levels = { dmg: 0, rate: 0, mag: 0, armor: 0, repair: 0, grenades: 0, ability: 0, loot: 0 };
export const upgradeCost = (id: UpgradeId, lv: number) => Math.round(UPGRADES.find((u) => u.id === id)!.base * Math.pow(1.5, lv));

export interface Stats { dmg: number; rate: number; mag: number; hp: number; repair: number; grenades: number; cd: number; loot: number; reload: number; armor: number; splash: number; crit: number }
export function statsFor(crew: CrewId, L: Levels, ride: RideId): Stats {
  const c = crewOf(crew);
  return {
    dmg: (1 + L.dmg * 0.07) * (c.id === "ace" ? 1.1 : 1),
    rate: 1 + L.rate * 0.04,
    mag: 1 + L.mag * 0.12,
    hp: Math.round(240 * (1 + L.armor * 0.1) * rideOf(ride).hp),
    repair: 0.3 * (1 + L.repair * 0.15),
    grenades: 3 + L.grenades,
    cd: (1 - L.ability * 0.06) * (c.id === "sparks" ? 0.75 : 1),
    loot: 1 + L.loot * 0.08,
    reload: c.id === "juno" ? 0.7 : 1,
    armor: c.id === "moose" ? 0.8 : 1,
    splash: c.id === "vee" ? 1.3 : 1,
    crit: c.id === "hawk" ? 1.5 : 1,
  };
}
