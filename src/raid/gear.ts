// Blockfire Raiders' heroes, guns, abilities, perk cards and upgrades.
//
// Six raiders, each with a signature gun (endless ammo, a magazine to reload), an ability on a cooldown and a passive:
//   Rook the rifleman (Hailstorm rifle, Frag Volley), Pip the scout (twin Buzzsaw SMGs, Blink Dash), Brick the heavy
//   (Thunder minigun, Bulwark shield dome), Nova the engineer (Plasma Caster, a Sentry turret), Fang the hunter
//   (Longshot rifle that pierces, Hunter's Mark: exploding shots) and Blaze the pyro (Dragonbreath flamer, Inferno Nova).
// Power weapons lie in weapon crates around the raids — the Scattergun, the Boomtube rocket launcher, the Arc Gun and the
// Railgun — with limited ammo; one rides in your second slot until it runs dry. Grenades are found and refilled at camp.
// Between zones you pick one of three perk cards (they stack, and last for the raid); coins buy permanent upgrades and
// unlock raiders early (each also joins by itself at a stage milestone).
import type { DmgClass } from "./blocks";

export type HeroId = "rook" | "pip" | "brick" | "nova" | "fang" | "blaze";
export type SigGun = "rifle" | "smg" | "minigun" | "plasma" | "sniper" | "flamer";
export type PowerGun = "shotgun" | "rocket" | "arc" | "rail";
export type GunId = SigGun | PowerGun;
export type AbilityId = "frag" | "dash" | "shield" | "turret" | "mark" | "nova";

export interface Gun {
  id: GunId; name: string; short: string;
  /** shots per second, damage per bullet (per pellet / per flame tick) */
  rate: number; dmg: number;
  /** magazine (signature guns; power weapons fire from their ammo) and reload seconds */
  mag: number; reload: number;
  spread: number; pellets?: number; range: number; cls: DmgClass; color: string;
  pierce?: number; splash?: number; spinUp?: number;
  /** power weapons: ammo in a fresh crate */
  ammo?: number;
  line: string;
}
export const GUNS: Record<GunId, Gun> = {
  rifle: { id: "rifle", name: "Hailstorm Rifle", short: "Rifle", rate: 9, dmg: 10, mag: 30, reload: 1.4, spread: 0.012, range: 60, cls: "bullet", color: "#FFE45C", line: "Steady full-auto, good at any range" },
  smg: { id: "smg", name: "Twin Buzzsaws", short: "SMGs", rate: 15, dmg: 6, mag: 48, reload: 1.2, spread: 0.035, range: 38, cls: "bullet", color: "#FFB627", line: "Two SMGs: a storm of bullets up close" },
  minigun: { id: "minigun", name: "Thunder Minigun", short: "Minigun", rate: 18, dmg: 7, mag: 150, reload: 2.6, spread: 0.04, range: 50, cls: "heavy", color: "#FF8A3D", spinUp: 0.45, line: "Spins up, then shreds walls and hordes alike" },
  plasma: { id: "plasma", name: "Plasma Caster", short: "Plasma", rate: 7, dmg: 13, mag: 24, reload: 1.5, spread: 0.01, range: 55, cls: "beam", color: "#B98AFF", splash: 1.2, line: "Bolts that burst and splash nearby monsters" },
  sniper: { id: "sniper", name: "Longshot", short: "Longshot", rate: 1.5, dmg: 62, mag: 6, reload: 1.8, spread: 0, range: 120, cls: "heavy", color: "#7CF5FF", pierce: 3, line: "Pierces three monsters; headshots hit double" },
  flamer: { id: "flamer", name: "Dragonbreath", short: "Flamer", rate: 20, dmg: 3.2, mag: 100, reload: 2, spread: 0.16, pellets: 2, range: 9, cls: "flame", color: "#FF6A2B", line: "A cone of fire that keeps them burning" },
  shotgun: { id: "shotgun", name: "Scattergun", short: "Scatter", rate: 1.4, dmg: 11, mag: 0, reload: 0, spread: 0.1, pellets: 8, range: 24, cls: "heavy", color: "#FF8A3D", ammo: 24, line: "Eight pellets: point-blank devastation" },
  rocket: { id: "rocket", name: "Boomtube", short: "Boomtube", rate: 1, dmg: 120, mag: 0, reload: 0, spread: 0, range: 70, cls: "blast", color: "#FF5A2A", ammo: 8, splash: 3, line: "Rockets: blow up crowds and the walls they hide behind" },
  arc: { id: "arc", name: "Arc Gun", short: "Arc", rate: 10, dmg: 9, mag: 0, reload: 0, spread: 0, range: 26, cls: "beam", color: "#5AD8FF", ammo: 140, line: "Lightning that jumps from monster to monster" },
  rail: { id: "rail", name: "Railgun", short: "Rail", rate: 0.8, dmg: 220, mag: 0, reload: 0, spread: 0, range: 140, cls: "beam", color: "#3DF5FF", ammo: 10, pierce: 99, line: "One beam through everything in a line" },
};
export const POWER_GUNS: PowerGun[] = ["shotgun", "rocket", "arc", "rail"];

export interface Ability { id: AbilityId; name: string; cd: number; line: string }
export const ABILITIES: Record<AbilityId, Ability> = {
  frag: { id: "frag", name: "Frag Volley", cd: 16, line: "Lobs three grenades in a fan" },
  dash: { id: "dash", name: "Blink Dash", cd: 7, line: "A burst of speed — nothing can touch you for a moment" },
  shield: { id: "shield", name: "Bulwark", cd: 22, line: "A shield dome: blocks shots, halves damage, 6 seconds" },
  turret: { id: "turret", name: "Sentry", cd: 24, line: "Deploys a turret that fires on its own for 14 seconds" },
  mark: { id: "mark", name: "Hunter's Mark", cd: 15, line: "Your next six shots explode" },
  nova: { id: "nova", name: "Inferno Nova", cd: 18, line: "A ring of fire bursts out around you" },
};

/** a hero's colours (the rigs paint each raider in their own style) */
export interface Look { a: string; b: string; c: string; skin: string; glow: string; dark: string; hair: string }
export interface Hero {
  id: HeroId; name: string; role: string; gun: SigGun; ability: AbilityId; passive: string;
  hp: number; speed: number; dmg: number; crit: number; cdMul: number;
  price: number; unlockAt: number; look: Look; line: string;
}
export const HEROES: Hero[] = [
  { id: "rook", name: "Rook", role: "Rifleman", gun: "rifle", ability: "frag", passive: "+10% damage", hp: 120, speed: 1, dmg: 1.1, crit: 0.05, cdMul: 1, price: 0, unlockAt: 1,
    look: { a: "#4E8E48", b: "#3A5A3A", c: "#2E3A4A", skin: "#E8B48E", glow: "#B6FF5C", dark: "#1A2418", hair: "#3A2A1A" }, line: "A steady soldier with a rifle for every range" },
  { id: "pip", name: "Pip", role: "Scout", gun: "smg", ability: "dash", passive: "+15% speed", hp: 100, speed: 1.15, dmg: 1, crit: 0.08, cdMul: 1, price: 2500, unlockAt: 8,
    look: { a: "#FF8A3D", b: "#2A2A3A", c: "#3A3A5A", skin: "#F2C29B", glow: "#FFE45C", dark: "#14141E", hair: "#E8C25A" }, line: "Fast hands, faster feet: two SMGs and a blink dash" },
  { id: "brick", name: "Brick", role: "Heavy", gun: "minigun", ability: "shield", passive: "+40% health", hp: 168, speed: 0.92, dmg: 1, crit: 0.03, cdMul: 1, price: 5000, unlockAt: 20,
    look: { a: "#D8403A", b: "#5A5A66", c: "#2E2E3A", skin: "#C98E6A", glow: "#FF8A3D", dark: "#1A1A22", hair: "#1A1A1A" }, line: "Armour, a shield dome and a minigun" },
  { id: "nova", name: "Nova", role: "Engineer", gun: "plasma", ability: "turret", passive: "Abilities 25% faster", hp: 110, speed: 1, dmg: 1, crit: 0.05, cdMul: 0.75, price: 8000, unlockAt: 40,
    look: { a: "#9B5DE5", b: "#E8ECF5", c: "#2A2A44", skin: "#E8B48E", glow: "#7CF5FF", dark: "#161626", hair: "#5A3A8A" }, line: "Plasma bolts and a sentry turret that never sleeps" },
  { id: "fang", name: "Fang", role: "Hunter", gun: "sniper", ability: "mark", passive: "+15% critical hits", hp: 105, speed: 1.05, dmg: 1, crit: 0.2, cdMul: 1, price: 12000, unlockAt: 70,
    look: { a: "#2E6E5A", b: "#6A4A2E", c: "#2A3A2E", skin: "#D9A07A", glow: "#7CF5FF", dark: "#121A16", hair: "#E8E8F0" }, line: "Picks off champions from across the map" },
  { id: "blaze", name: "Blaze", role: "Pyro", gun: "flamer", ability: "nova", passive: "Heals a little on every kill", hp: 135, speed: 1, dmg: 1, crit: 0.04, cdMul: 1, price: 18000, unlockAt: 100,
    look: { a: "#FFB627", b: "#8A3A2A", c: "#3A2A2A", skin: "#E8B48E", glow: "#FF6A2B", dark: "#1A1210", hair: "#E8702A" }, line: "Burns the horde down with a flamethrower and a fire nova" },
];
export const heroOf = (id: HeroId | string) => HEROES.find((h) => h.id === id) ?? HEROES[0];

// ------------------------------------------------------------------ perk cards (picked between zones, for the raid)
export type PerkId =
  | "hollow" | "trigger" | "iron" | "hands" | "mags" | "lucky" | "vamp" | "ricochet" | "boom" | "boots"
  | "grenadier" | "chip" | "magnet" | "thorns" | "second" | "pierce" | "frost" | "shock" | "regen" | "crit";
export interface Perk { id: PerkId; name: string; line: string; rarity: 0 | 1 | 2; max: number; icon: string }
export const PERKS: Perk[] = [
  { id: "hollow", name: "Hollow Points", line: "+15% damage", rarity: 0, max: 6, icon: "💥" },
  { id: "trigger", name: "Trigger Happy", line: "+14% fire rate", rarity: 0, max: 5, icon: "🔥" },
  { id: "iron", name: "Iron Skin", line: "+25 max health, healed now", rarity: 0, max: 6, icon: "🛡️" },
  { id: "hands", name: "Quick Hands", line: "Reload 30% faster", rarity: 0, max: 3, icon: "⚡" },
  { id: "mags", name: "Big Mags", line: "+40% magazine", rarity: 0, max: 3, icon: "📦" },
  { id: "boots", name: "Swift Boots", line: "+10% move speed", rarity: 0, max: 3, icon: "👟" },
  { id: "grenadier", name: "Grenadier", line: "+2 grenades, refilled", rarity: 0, max: 3, icon: "💣" },
  { id: "magnet", name: "Magnet", line: "Pickups fly to you from further", rarity: 0, max: 2, icon: "🧲" },
  { id: "regen", name: "Field Medic", line: "Regain 1 health a second", rarity: 0, max: 4, icon: "➕" },
  { id: "lucky", name: "Lucky Shot", line: "+8% critical hits", rarity: 1, max: 4, icon: "🍀" },
  { id: "crit", name: "Deadly Aim", line: "Critical hits do +40% more", rarity: 1, max: 3, icon: "🎯" },
  { id: "vamp", name: "Vampire Rounds", line: "Heal 2% of the damage you deal", rarity: 1, max: 3, icon: "🦇" },
  { id: "chip", name: "Overclock Chip", line: "Ability recharges 20% faster", rarity: 1, max: 3, icon: "🔋" },
  { id: "thorns", name: "Spiked Armour", line: "Monsters that hit you take damage", rarity: 1, max: 3, icon: "🌵" },
  { id: "pierce", name: "Piercing Rounds", line: "Bullets go through one more monster", rarity: 1, max: 2, icon: "➶" },
  { id: "frost", name: "Frost Rounds", line: "15% chance to freeze a monster", rarity: 1, max: 3, icon: "❄️" },
  { id: "ricochet", name: "Ricochet", line: "20% chance a bullet bounces to another", rarity: 2, max: 3, icon: "↯" },
  { id: "boom", name: "Explosive Rounds", line: "12% chance a hit explodes", rarity: 2, max: 3, icon: "💥" },
  { id: "shock", name: "Shock Rounds", line: "10% chance of chain lightning", rarity: 2, max: 3, icon: "🌩️" },
  { id: "second", name: "Second Wind", line: "Once per raid: get up at half health", rarity: 2, max: 1, icon: "💖" },
];
export const perkOf = (id: PerkId) => PERKS.find((p) => p.id === id)!;
export const RARITY = ["Common", "Rare", "Epic"] as const;
export const RARITY_COLOR = ["#7CC8FF", "#C88AFF", "#FFB627"] as const;

// ------------------------------------------------------------------ upgrades (coins, permanent)
export type UpgradeId = "hp" | "dmg" | "crit" | "cd" | "grenades" | "magnet";
export type Levels = Record<UpgradeId, number>;
export const UPGRADES: { id: UpgradeId; name: string; line: string; max: number; base: number }[] = [
  { id: "hp", name: "Vitality", line: "+8% health per level", max: 10, base: 200 },
  { id: "dmg", name: "Firepower", line: "+6% damage per level", max: 10, base: 260 },
  { id: "crit", name: "Precision", line: "+2% critical hits per level", max: 8, base: 300 },
  { id: "cd", name: "Focus", line: "Abilities recharge 5% faster per level", max: 8, base: 280 },
  { id: "grenades", name: "Bandolier", line: "+1 grenade capacity per level", max: 5, base: 240 },
  { id: "magnet", name: "Scavenger", line: "Pickups fly to you from further", max: 5, base: 180 },
];
export const upgradeCost = (id: UpgradeId, level: number) => { const u = UPGRADES.find((x) => x.id === id)!; return Math.round(u.base * Math.pow(1.55, level)); };
export const NO_LEVELS: Levels = { hp: 0, dmg: 0, crit: 0, cd: 0, grenades: 0, magnet: 0 };

export interface Stats {
  hp: number; dmg: number; rate: number; crit: number; critMul: number; reload: number; mag: number; speed: number; cd: number;
  grenades: number; magnet: number; vamp: number; thorns: number; pierce: number; ricochet: number; boom: number; frost: number; shock: number; regen: number; second: boolean;
}
/** everything that changes how a raider fights: the hero, the upgrades and the perks picked this raid */
export function statsFor(heroId: HeroId | string, L: Levels, perks: Partial<Record<PerkId, number>>): Stats {
  const h = heroOf(heroId);
  const p = (id: PerkId) => perks[id] ?? 0;
  return {
    hp: Math.round(h.hp * (1 + L.hp * 0.08) + p("iron") * 25),
    dmg: h.dmg * (1 + L.dmg * 0.06) * (1 + p("hollow") * 0.15),
    rate: 1 + p("trigger") * 0.14,
    crit: h.crit + L.crit * 0.02 + p("lucky") * 0.08,
    critMul: 2 + p("crit") * 0.4,
    reload: 1 / (1 + p("hands") * 0.3),
    mag: 1 + p("mags") * 0.4,
    speed: h.speed * (1 + p("boots") * 0.1),
    cd: h.cdMul * (1 - L.cd * 0.05) * (1 - p("chip") * 0.2),
    grenades: 3 + L.grenades + p("grenadier") * 2,
    magnet: 1.6 + L.magnet * 0.5 + p("magnet") * 2,
    vamp: p("vamp") * 0.02, thorns: p("thorns") * 8, pierce: p("pierce"), ricochet: p("ricochet") * 0.2,
    boom: p("boom") * 0.12, frost: p("frost") * 0.15, shock: p("shock") * 0.1, regen: p("regen") + (h.id === "blaze" ? 0.5 : 0),
    second: p("second") > 0,
  };
}
