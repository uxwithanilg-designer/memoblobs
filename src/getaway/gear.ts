// Getaway Gunner's gear: the crew (six gunners, each with a signature gun, an ability and a knack), the Armory guns you
// carry in your two other slots (the Scattergun and the Hand Cannon to start with; more to unlock), the power weapons
// that drop from gun crates and supply drops (rockets, a minigun, a railgun, a flak cannon, a flamethrower, a thunder
// cannon, a laser, a cluster mortar, a twin gatling and the Doom launcher) — every gun has unlimited rounds — the bomb
// belt (unlimited: each kind recharges after a throw; frag grenades, sticky and cluster bombs to start, and napalm, EMP
// grenades, road mines, frost bombs, shock bombs, rocket barrages and Mega TNT to collect), the upgrades bought in the
// Garage and the crew's rides.
import type { CrewId, GunPart } from "./people";
import type { RideId } from "./cars";

export type SigId = "rifle" | "smg" | "hmg" | "launcher" | "marksman" | "tesla";
export type ArmoryId = "scatter" | "cannon" | "carbine" | "autoshot" | "repeater" | "lance" | "rotary";
export type GunId = SigId | ArmoryId;
export type PowerId = "rocket" | "minigun" | "rail" | "flak" | "inferno" | "thunder" | "laser" | "mortar" | "gatling" | "doom";
export type AbilityId = "nitro" | "drone" | "oil" | "airstrike" | "focus" | "emp";
export type BombId = "frag" | "sticky" | "cluster" | "fire" | "emp" | "mine" | "frost" | "shock" | "barrage" | "tnt";
export type UpgradeId = "dmg" | "rate" | "mag" | "armor" | "repair" | "grenades" | "ability" | "loot";

export interface Gun {
  id: GunId | PowerId; name: string; short: string; part: GunPart;
  /** damage per bullet (per pellet), rounds per minute, magazine (0 = power weapon: ammo instead), reload seconds */
  dmg: number; rpm: number; mag: number; reload: number;
  spread: number; pellets: number;
  /** explosion radius (0 = bullets), pierces through this many, chains to this many more */
  splash: number; pierce: number; chain: number;
  /** projectile speed (0 = instant), lobbed */
  speed: number; arc: boolean;
  crit: number; spinUp: number;
  /** a flamethrower's cone (metres), burning for seconds; a beam (drawn as a solid ray); bomblets on impact */
  flame: number; burn: number; beam: boolean; cluster: number;
  sfx: string; color: string;
}
const G = (g: Partial<Gun> & Pick<Gun, "id" | "name" | "short" | "part" | "dmg" | "rpm" | "mag" | "reload" | "sfx" | "color">): Gun =>
  ({ spread: 0.008, pellets: 1, splash: 0, pierce: 0, chain: 0, speed: 0, arc: false, crit: 2, spinUp: 0, flame: 0, burn: 0, beam: false, cluster: 0, ...g });
export const GUNS: Record<GunId | PowerId, Gun> = {
  // the crew's signature guns
  rifle: G({ id: "rifle", name: "Road Rifle", short: "Rifle", part: "rifle", dmg: 17, rpm: 580, mag: 32, reload: 1.5, sfx: "rifle", color: "#FFD23F" }),
  smg: G({ id: "smg", name: "Twin Buzzers", short: "Buzzers", part: "smg", dmg: 9, rpm: 1200, mag: 56, reload: 1.3, spread: 0.02, crit: 1.8, sfx: "smg", color: "#FFB627" }),
  hmg: G({ id: "hmg", name: "Big Bertha", short: "Bertha", part: "hmg", dmg: 23, rpm: 660, mag: 100, reload: 2.4, spread: 0.016, spinUp: 0.5, sfx: "hmg", color: "#FF8A3D" }),
  launcher: G({ id: "launcher", name: "Boom Tube", short: "Boom Tube", part: "launcher", dmg: 105, rpm: 100, mag: 6, reload: 2.0, splash: 4.4, speed: 48, arc: true, crit: 1.3, sfx: "launcher", color: "#FF5A2A" }),
  marksman: G({ id: "marksman", name: "Long Shot", short: "Long Shot", part: "marksman", dmg: 92, rpm: 115, mag: 8, reload: 1.7, spread: 0.001, pierce: 2, crit: 3.2, sfx: "marksman", color: "#7CF5FF" }),
  tesla: G({ id: "tesla", name: "Tesla Coil", short: "Tesla", part: "tesla", dmg: 14, rpm: 720, mag: 64, reload: 1.6, spread: 0.006, chain: 2, crit: 1.6, sfx: "tesla", color: "#B6FF5C" }),
  // the Armory: two slots beside the signature gun
  scatter: G({ id: "scatter", name: "Scattergun", short: "Scatter", part: "scatter", dmg: 15, rpm: 90, mag: 6, reload: 1.8, spread: 0.055, pellets: 8, crit: 1.5, sfx: "scatter", color: "#FF8A3D" }),
  cannon: G({ id: "cannon", name: "Hand Cannon", short: "Cannon", part: "cannon", dmg: 78, rpm: 160, mag: 6, reload: 1.6, spread: 0.004, pierce: 1, crit: 2.8, sfx: "cannon", color: "#FFE45C" }),
  carbine: G({ id: "carbine", name: "Burst Carbine", short: "Carbine", part: "carbine", dmg: 24, rpm: 760, mag: 36, reload: 1.4, spread: 0.007, sfx: "carbine", color: "#5AF0FF" }),
  autoshot: G({ id: "autoshot", name: "Auto Shotgun", short: "Auto Shot", part: "autoshot", dmg: 14, rpm: 240, mag: 12, reload: 2.0, spread: 0.06, pellets: 9, crit: 1.5, sfx: "autoshot", color: "#FF6A3A" }),
  repeater: G({ id: "repeater", name: "Plasma Repeater", short: "Plasma", part: "repeater", dmg: 36, rpm: 500, mag: 40, reload: 1.7, splash: 1.8, speed: 90, crit: 1.4, sfx: "repeater", color: "#C88AFF" }),
  lance: G({ id: "lance", name: "Ion Lance", short: "Ion Lance", part: "lance", dmg: 170, rpm: 95, mag: 8, reload: 1.8, spread: 0, pierce: 6, crit: 3, beam: true, sfx: "lance", color: "#3DF5FF" }),
  rotary: G({ id: "rotary", name: "Twin Rotary", short: "Rotary", part: "rotary", dmg: 19, rpm: 1550, mag: 180, reload: 2.6, spread: 0.018, spinUp: 0.35, sfx: "rotary", color: "#FFB627" }),
  // power weapons (from gun crates and supply drops: limited ammo, no reloading)
  rocket: G({ id: "rocket", name: "Rocket Pod", short: "Rockets", part: "rocket", dmg: 300, rpm: 130, mag: 0, reload: 0, splash: 6.5, speed: 62, crit: 1.2, sfx: "rocket", color: "#FF5A2A" }),
  minigun: G({ id: "minigun", name: "Minigun", short: "Minigun", part: "minigun", dmg: 22, rpm: 1900, mag: 0, reload: 0, spread: 0.02, spinUp: 0.35, sfx: "minigun", color: "#FFB627" }),
  rail: G({ id: "rail", name: "Railgun", short: "Railgun", part: "rail", dmg: 480, rpm: 65, mag: 0, reload: 0, spread: 0, pierce: 8, crit: 2, beam: true, sfx: "rail", color: "#3DF5FF" }),
  flak: G({ id: "flak", name: "Flak Cannon", short: "Flak", part: "flak", dmg: 26, rpm: 160, mag: 0, reload: 0, spread: 0.07, pellets: 10, crit: 1.5, sfx: "flak", color: "#FF8A3D" }),
  inferno: G({ id: "inferno", name: "Inferno", short: "Inferno", part: "inferno", dmg: 30, rpm: 1100, mag: 0, reload: 0, spread: 0, flame: 22, burn: 5, sfx: "inferno", color: "#FF6A2A" }),
  thunder: G({ id: "thunder", name: "Thunder Cannon", short: "Thunder", part: "thunder", dmg: 85, rpm: 210, mag: 0, reload: 0, spread: 0.004, chain: 5, crit: 1.6, sfx: "thunder", color: "#B6FF5C" }),
  laser: G({ id: "laser", name: "Sun Laser", short: "Laser", part: "laser", dmg: 34, rpm: 1500, mag: 0, reload: 0, spread: 0, pierce: 3, crit: 1.8, beam: true, sfx: "laser", color: "#FF4AD8" }),
  mortar: G({ id: "mortar", name: "Cluster Mortar", short: "Mortar", part: "mortar", dmg: 220, rpm: 70, mag: 0, reload: 0, splash: 6, speed: 44, arc: true, cluster: 6, crit: 1.2, sfx: "mortar", color: "#FFD23F" }),
  gatling: G({ id: "gatling", name: "Twin Gatling", short: "Gatling", part: "gatling", dmg: 26, rpm: 2600, mag: 0, reload: 0, spread: 0.022, spinUp: 0.3, sfx: "gatling", color: "#FFD23F" }),
  doom: G({ id: "doom", name: "Doom Launcher", short: "DOOM", part: "doom", dmg: 2600, rpm: 40, mag: 0, reload: 0, splash: 17, speed: 40, crit: 1, sfx: "doom", color: "#FF3A5A" }),
};
/** shots a power weapon gives */
export const POWER_AMMO: Record<PowerId, number> = { rocket: 40, minigun: 1100, rail: 30, flak: 80, inferno: 700, thunder: 110, laser: 1300, mortar: 26, gatling: 1600, doom: 6 };
export const POWER_IDS: PowerId[] = ["rocket", "minigun", "rail", "flak", "inferno", "thunder", "laser", "mortar", "gatling", "doom"];
/** which power weapons a crate can hold, by how tough the run is (later runs give the big ones) */
export function powerPool(d: number): PowerId[] {
  const p: PowerId[] = ["flak", "minigun", "rocket", "inferno"];
  if (d > 0.25) p.push("rail", "thunder", "laser");
  if (d > 0.45) p.push("mortar", "gatling");
  if (d > 0.6) p.push("doom");
  return p;
}

export interface ArmoryGun { id: ArmoryId; unlockAt: number; price: number; line: string }
export const ARMORY: ArmoryGun[] = [
  { id: "scatter", unlockAt: 1, price: 0, line: "Eight pellets: shreds anything close" },
  { id: "cannon", unlockAt: 1, price: 0, line: "Heavy rounds that punch through, big crits" },
  { id: "carbine", unlockAt: 8, price: 2400, line: "Fast and accurate at any range" },
  { id: "autoshot", unlockAt: 22, price: 5200, line: "A full-auto shotgun for packs that get close" },
  { id: "repeater", unlockAt: 40, price: 8800, line: "Plasma bolts that burst on impact" },
  { id: "lance", unlockAt: 65, price: 13500, line: "A beam that pierces six vehicles in a row" },
  { id: "rotary", unlockAt: 100, price: 21000, line: "Two spinning barrels, 180 rounds a belt" },
];

/** a bomb kind: once on your belt it's unlimited, `cd` seconds to recharge after each throw */
export interface Bomb { id: BombId; name: string; icon: string; color: string; dmg: number; radius: number; cd: number; line: string }
export const BOMBS: Record<BombId, Bomb> = {
  frag: { id: "frag", name: "Frag Grenade", icon: "💣", color: "#4E8E48", dmg: 280, radius: 6, cd: 0.6, line: "A classic: lob it into a pack" },
  sticky: { id: "sticky", name: "Sticky Bomb", icon: "🧲", color: "#FF5A3A", dmg: 620, radius: 5, cd: 1, line: "Sticks to a vehicle, then blows it apart" },
  cluster: { id: "cluster", name: "Cluster Bomb", icon: "🎆", color: "#FFD23F", dmg: 170, radius: 4.5, cd: 1.2, line: "Bursts into six bomblets across the road" },
  fire: { id: "fire", name: "Napalm", icon: "🔥", color: "#FF8A3A", dmg: 70, radius: 6, cd: 1.5, line: "A sea of fire: everything that drives in burns" },
  emp: { id: "emp", name: "EMP Grenade", icon: "⚡", color: "#7CF5FF", dmg: 60, radius: 13, cd: 3, line: "Stalls every engine near it, drops the drones" },
  mine: { id: "mine", name: "Road Mines", icon: "⛔", color: "#FF3A5A", dmg: 420, radius: 4.5, cd: 1.5, line: "Three mines dropped behind the truck" },
  frost: { id: "frost", name: "Frost Bomb", icon: "❄️", color: "#BFF4FF", dmg: 150, radius: 11, cd: 2.5, line: "Freezes every chaser in the blast: they stall and drop back" },
  shock: { id: "shock", name: "Shock Bomb", icon: "🌩️", color: "#B6FF5C", dmg: 300, radius: 14, cd: 2.5, line: "Lightning arcs to every vehicle near the blast" },
  barrage: { id: "barrage", name: "Rocket Barrage", icon: "🚀", color: "#FF7A3A", dmg: 520, radius: 7, cd: 4, line: "A flare marks the spot: eight rockets rain down on it" },
  tnt: { id: "tnt", name: "Mega TNT", icon: "🧨", color: "#E8402E", dmg: 1500, radius: 15, cd: 5, line: "The biggest bang on the road" },
};
export const BOMB_IDS: BombId[] = ["frag", "sticky", "cluster", "fire", "emp", "mine", "frost", "shock", "barrage", "tnt"];
/** the bomb kinds on your belt (1 = you have it; every kind you have is unlimited) */
export type Belt = Record<BombId, number>;
/** the bombs a crate can hold, by how tough the run is */
export function bombPool(d: number): BombId[] {
  const p: BombId[] = ["sticky", "cluster", "mine", "fire", "frost"];
  if (d > 0.12) p.push("emp", "shock");
  if (d > 0.25) p.push("barrage");
  if (d > 0.4) p.push("tnt");
  return p;
}

export interface Ability { id: AbilityId; name: string; cd: number; dur: number; line: string; icon: string }
export const ABILITIES: Record<AbilityId, Ability> = {
  nitro: { id: "nitro", name: "Nitro", cd: 22, dur: 4, line: "Rosa floors it: the chasers fall far behind and slam into each other", icon: "🔥" },
  drone: { id: "drone", name: "Wingman Drone", cd: 26, dur: 12, line: "A gun drone flies with you and shoots at the chasers", icon: "🛸" },
  oil: { id: "oil", name: "Oil Slick", cd: 20, dur: 0, line: "Dump oil on the road: whatever drives through it spins out", icon: "🛢️" },
  airstrike: { id: "airstrike", name: "Airstrike", cd: 30, dur: 0, line: "Bombs rain down on the road behind you", icon: "💣" },
  focus: { id: "focus", name: "Dead Eye", cd: 24, dur: 4, line: "Time slows down: every shot is a critical", icon: "🎯" },
  emp: { id: "emp", name: "EMP Blast", cd: 26, dur: 5, line: "Engines die, drones drop: the chase coasts to a stop", icon: "⚡" },
};

export interface Crew { id: CrewId; name: string; title: string; gun: SigId; ability: AbilityId; knack: string; unlockAt: number; price: number; color: string }
export const CREW: Crew[] = [
  { id: "ace", name: "Ace", title: "The Leader", gun: "rifle", ability: "nitro", knack: "+10% damage", unlockAt: 1, price: 0, color: "#D8342E" },
  { id: "juno", name: "Juno", title: "The Speed Demon", gun: "smg", ability: "drone", knack: "+15% fire rate", unlockAt: 6, price: 3000, color: "#FF6FB8" },
  { id: "moose", name: "Moose", title: "The Wall", gun: "hmg", ability: "oil", knack: "The truck takes 20% less damage", unlockAt: 18, price: 6000, color: "#4E8E48" },
  { id: "vee", name: "Vee", title: "The Demolisher", gun: "launcher", ability: "airstrike", knack: "Bigger explosions, bombs recharge 25% faster", unlockAt: 35, price: 9000, color: "#F0A83A" },
  { id: "hawk", name: "Hawk", title: "The Sharpshooter", gun: "marksman", ability: "focus", knack: "Weak-spot hits do 50% more", unlockAt: 60, price: 14000, color: "#A8542E" },
  { id: "sparks", name: "Sparks", title: "The Inventor", gun: "tesla", ability: "emp", knack: "Abilities recharge 25% faster", unlockAt: 90, price: 20000, color: "#B85AFF" },
];
export const crewOf = (id: CrewId) => CREW.find((c) => c.id === id)!;

export interface Ride { id: RideId; name: string; line: string; hp: number; unlockAt: number; price: number; color: string; accent: string }
export const RIDES: Ride[] = [
  { id: "pickup", name: "Getaway Raptor", line: "The crew's off-road pickup", hp: 1, unlockAt: 1, price: 0, color: "#2E8AE8", accent: "#FFD23F" },
  { id: "rally", name: "Rally Raider", line: "Light and quick: nitro lasts longer", hp: 1.1, unlockAt: 10, price: 2500, color: "#F0D23A", accent: "#E8402E" },
  { id: "van", name: "Armoured Van", line: "Thick doors: +25% truck health", hp: 1.25, unlockAt: 25, price: 6000, color: "#4A5A6A", accent: "#FF8A3D" },
  { id: "monster", name: "Big Foot", line: "Monster wheels: +40% health, rams hurt more", hp: 1.4, unlockAt: 45, price: 11000, color: "#7A3AA8", accent: "#3AE8A0" },
  { id: "halftrack", name: "Road Fortress", line: "Tracks and plates: +60% health", hp: 1.6, unlockAt: 80, price: 17000, color: "#5A6A3A", accent: "#E8C83A" },
  { id: "hover", name: "Hover Hauler", line: "From the future: +50% health", hp: 1.5, unlockAt: 140, price: 26000, color: "#2A2A40", accent: "#5AF0FF" },
];
export const rideOf = (id: RideId) => RIDES.find((r) => r.id === id)!;

export interface Upgrade { id: UpgradeId; name: string; line: string; max: number; base: number }
export const UPGRADES: Upgrade[] = [
  { id: "dmg", name: "Firepower", line: "+7% damage per level, every gun", max: 12, base: 220 },
  { id: "rate", name: "Hair Trigger", line: "+4% fire rate per level", max: 10, base: 260 },
  { id: "mag", name: "Heart Locket", line: "Hearts heal 12% more per level", max: 8, base: 200 },
  { id: "armor", name: "Armour Plating", line: "+10% truck health per level", max: 12, base: 240 },
  { id: "repair", name: "Toolbox", line: "Repair kits fix 15% more per level", max: 6, base: 220 },
  { id: "grenades", name: "Bomb Belt", line: "Bigger blasts and 6% faster bomb recharge per level", max: 6, base: 260 },
  { id: "ability", name: "Turbo Charger", line: "Abilities recharge 6% faster per level", max: 8, base: 300 },
  { id: "loot", name: "Scrap Magnet", line: "+8% coins per level", max: 8, base: 280 },
];
export type Levels = Record<UpgradeId, number>;
export const NO_LEVELS: Levels = { dmg: 0, rate: 0, mag: 0, armor: 0, repair: 0, grenades: 0, ability: 0, loot: 0 };
export const upgradeCost = (id: UpgradeId, lv: number) => Math.round(UPGRADES.find((u) => u.id === id)!.base * Math.pow(1.5, lv));

export interface Stats { dmg: number; rate: number; mag: number; hp: number; repair: number; bombCd: number; cd: number; loot: number; reload: number; armor: number; splash: number; crit: number; bombDmg: number }
export function statsFor(crew: CrewId, L: Levels, ride: RideId): Stats {
  const c = crewOf(crew);
  return {
    dmg: (1 + L.dmg * 0.07) * (c.id === "ace" ? 1.1 : 1),
    rate: (1 + L.rate * 0.04) * (c.id === "juno" ? 1.15 : 1),
    mag: 1 + L.mag * 0.12,
    hp: Math.round(1500 * (1 + L.armor * 0.1) * rideOf(ride).hp),
    repair: 0.3 * (1 + L.repair * 0.15),
    bombCd: (1 - L.grenades * 0.06) * (c.id === "vee" ? 0.75 : 1),
    cd: (1 - L.ability * 0.06) * (c.id === "sparks" ? 0.75 : 1),
    loot: 1 + L.loot * 0.08,
    reload: c.id === "juno" ? 0.7 : 1,
    armor: c.id === "moose" ? 0.8 : 1,
    splash: c.id === "vee" ? 1.3 : 1,
    crit: c.id === "hawk" ? 1.5 : 1,
    bombDmg: (1 + L.grenades * 0.08) * (c.id === "vee" ? 1.25 : 1),
  };
}
/** the bomb kinds a run starts with (the rest are collected from crates and supply drops) */
export function startBelt(): Belt { return { frag: 1, sticky: 1, cluster: 1, fire: 0, emp: 0, mine: 0, frost: 0, shock: 0, barrage: 0, tnt: 0 }; }
