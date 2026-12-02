// Last Block Standing — the squad, the guns and the upgrades. Ten pixel heroes (each with a look, a perk and an ability
// on a recharge), twelve Armory guns you carry two of, four power weapons that fall out of supply crates, six kinds of
// grenade (all unlimited, each on its own recharge) and six Workshop upgrades bought with the coins the horde drops.
// Heroes and guns join by themselves when you reach their stage, or can be bought early with coins.

export type HeroId = "jax" | "mira" | "bruno" | "zed" | "kai" | "pip" | "luna" | "rosa" | "ozzy" | "nova";
export type HairStyle = "short" | "buns" | "beard" | "spiky" | "ponytail" | "mop" | "bob" | "mohawk" | "none";
export type HeadGear = "cap" | "capback" | "hardhat" | "goggles" | "headband" | "astro" | "firehelm" | "hood" | "none";
export type Extra = "backpack" | "medbag" | "vest" | "scarf" | "armor" | "jetpack" | "tank" | "toolbelt" | "cape";
export interface HeroLook {
  skin: string; hair: string; hairStyle: HairStyle; gear: HeadGear; gearC: string;
  shirt: string; shirt2: string; pants: string; shoes: string; accent: string; extra: Extra; extraC: string; eye: string; big?: number;
}
export type AbilityId = "barrage" | "heal" | "slam" | "tesla" | "dash" | "decoy" | "orbital" | "flamering" | "turret" | "shadow";
export interface Ability { id: AbilityId; name: string; icon: string; cd: number; desc: string }
export interface Hero {
  id: HeroId; name: string; role: string; blurb: string; unlockAt: number; price: number; look: HeroLook; ability: AbilityId;
  perk: { text: string; hp?: number; speed?: number; regen?: number; dmg?: number; crit?: number; jump?: number; burn?: number; cd?: number; nade?: number };
}

export const ABILITIES: Record<AbilityId, Ability> = {
  barrage: { id: "barrage", name: "Frag Barrage", icon: "💣", cd: 22, desc: "Lobs a fan of six grenades into the pack" },
  heal: { id: "heal", name: "Heal Pulse", icon: "💚", cd: 26, desc: "Heals 40% and knocks the nearest creatures back" },
  slam: { id: "slam", name: "Ground Slam", icon: "💥", cd: 18, desc: "Leaps and smashes down — a shockwave flattens everything near" },
  tesla: { id: "tesla", name: "Tesla Field", icon: "⚡", cd: 24, desc: "Six seconds of lightning arcing into every creature around you" },
  dash: { id: "dash", name: "Blade Dash", icon: "🗡️", cd: 14, desc: "Dashes forward through the pack, slicing all in the way" },
  decoy: { id: "decoy", name: "Boom Dummy", icon: "🎯", cd: 20, desc: "Drops a dummy they can't resist — then it explodes" },
  orbital: { id: "orbital", name: "Orbital Strike", icon: "🛰️", cd: 30, desc: "A beam from orbit sweeps the ground where you aim" },
  flamering: { id: "flamering", name: "Flame Ring", icon: "🔥", cd: 22, desc: "A ring of fire bursts out and burns everything it touches" },
  turret: { id: "turret", name: "Auto Turret", icon: "🛠️", cd: 28, desc: "Builds a turret that shoots for 15 seconds" },
  shadow: { id: "shadow", name: "Shadow Step", icon: "🌑", cd: 26, desc: "Time slows for 5 seconds and every shot is a critical hit" },
};

export const HEROES: Hero[] = [
  {
    id: "jax", name: "Jax", role: "Camp Scout", blurb: "First to the fire, last to sleep. Never drops his backpack.", unlockAt: 1, price: 0, ability: "barrage",
    perk: { text: "Balanced — grenades recharge 15% faster", nade: 0.85 },
    look: { skin: "#F2C8A0", hair: "#3A2A1E", hairStyle: "short", gear: "cap", gearC: "#E8343A", shirt: "#3A6FD0", shirt2: "#F4F4F4", pants: "#2E3A5A", shoes: "#F4F4F4", accent: "#FFD23F", extra: "backpack", extraC: "#E8A33A", eye: "#1E1E2A" },
  },
  {
    id: "mira", name: "Mira", role: "Camp Medic", blurb: "Patches everyone up by the firelight. Pink buns, steel nerves.", unlockAt: 4, price: 1500, ability: "heal",
    perk: { text: "Heals 1.5% of her health every second", regen: 0.015 },
    look: { skin: "#8A5A3A", hair: "#E86AA8", hairStyle: "buns", gear: "headband", gearC: "#2EC8B0", shirt: "#F4F4F4", shirt2: "#2EC8B0", pants: "#2EA898", shoes: "#3A3A48", accent: "#E8343A", extra: "medbag", extraC: "#E8343A", eye: "#1E1E2A" },
  },
  {
    id: "bruno", name: "Bruno", role: "Lumberjack", blurb: "Felled trees for thirty years. Now he fells whatever comes out of them.", unlockAt: 10, price: 3500, ability: "slam",
    perk: { text: "50% more health", hp: 1.5 },
    look: { skin: "#D8A07A", hair: "#6A3A1E", hairStyle: "beard", gear: "hardhat", gearC: "#FFD23F", shirt: "#FF7A2A", shirt2: "#FFE14A", pants: "#3A4A7A", shoes: "#5A3A2A", accent: "#FFE14A", extra: "vest", extraC: "#FF7A2A", eye: "#1E1E2A", big: 1.18 },
  },
  {
    id: "zed", name: "Zed", role: "Tinkerer", blurb: "Built his gadgets from the old ranger radio. They crackle.", unlockAt: 18, price: 6000, ability: "tesla",
    perk: { text: "Ability recharges 25% faster", cd: 0.75 },
    look: { skin: "#F0D0B0", hair: "#FFD23F", hairStyle: "spiky", gear: "goggles", gearC: "#3AF0FF", shirt: "#FFD23F", shirt2: "#2E2E3A", pants: "#2E2E3A", shoes: "#E84A3A", accent: "#3AF0FF", extra: "toolbelt", extraC: "#8A6A3A", eye: "#1E1E2A" },
  },
  {
    id: "kai", name: "Kai", role: "Wanderer", blurb: "Walked into camp out of the fog with a sword. Every shot lands harder.", unlockAt: 28, price: 9000, ability: "dash",
    perk: { text: "15% more damage", dmg: 1.15 },
    look: { skin: "#E8C09A", hair: "#16161E", hairStyle: "ponytail", gear: "headband", gearC: "#C8342E", shirt: "#C8342E", shirt2: "#2A2A30", pants: "#2A2A30", shoes: "#2A2A30", accent: "#FFD23F", extra: "armor", extraC: "#2A2A30", eye: "#1E1E2A" },
  },
  {
    id: "pip", name: "Pip", role: "Trail Runner", blurb: "Smallest in camp, fastest through the trees.", unlockAt: 40, price: 13000, ability: "decoy",
    perk: { text: "Runs 20% faster", speed: 1.2 },
    look: { skin: "#F4D8B8", hair: "#E8702A", hairStyle: "mop", gear: "capback", gearC: "#3E9A3A", shirt: "#7CC84A", shirt2: "#F4F4F4", pants: "#8A6A3A", shoes: "#3A3A48", accent: "#FFD23F", extra: "scarf", extraC: "#FFD23F", eye: "#1E1E2A", big: 0.9 },
  },
  {
    id: "luna", name: "Luna", role: "Stargazer", blurb: "Came down from the observatory to see what was moving in the dark.", unlockAt: 55, price: 18000, ability: "orbital",
    perk: { text: "Jumps 40% higher, 10% more damage", jump: 1.4, dmg: 1.1 },
    look: { skin: "#F2D0B8", hair: "#B8A8FF", hairStyle: "bob", gear: "astro", gearC: "#3AF0FF", shirt: "#F0F0F4", shirt2: "#8A6AE8", pants: "#E0E0EA", shoes: "#8A6AE8", accent: "#3AF0FF", extra: "jetpack", extraC: "#C8CCD8", eye: "#1E1E2A" },
  },
  {
    id: "rosa", name: "Rosa", role: "Firekeeper", blurb: "The fire never goes out on her watch. Brings it with her, too.", unlockAt: 75, price: 24000, ability: "flamering",
    perk: { text: "Every shot sets creatures on fire", burn: 1 },
    look: { skin: "#C88A64", hair: "#3A1E14", hairStyle: "ponytail", gear: "firehelm", gearC: "#C8342E", shirt: "#2E2E36", shirt2: "#FFE14A", pants: "#2E2E36", shoes: "#16161E", accent: "#FFE14A", extra: "tank", extraC: "#C8342E", eye: "#1E1E2A" },
  },
  {
    id: "ozzy", name: "Ozzy", role: "Mechanic", blurb: "Keeps the quads running. If it's broken he'll fix it, if it bites he'll fix that too.", unlockAt: 100, price: 32000, ability: "turret",
    perk: { text: "25% more health, turret on a short recharge", hp: 1.25, cd: 0.85 },
    look: { skin: "#6A4A32", hair: "#16161E", hairStyle: "short", gear: "capback", gearC: "#E8343A", shirt: "#3A6AA8", shirt2: "#F4F4F4", pants: "#3A6AA8", shoes: "#3A2A1E", accent: "#FFD23F", extra: "toolbelt", extraC: "#5A4A3A", eye: "#1E1E2A" },
  },
  {
    id: "nova", name: "Nova", role: "Shadow Ranger", blurb: "Nobody knows where she came from. The night knows to fear her.", unlockAt: 140, price: 45000, ability: "shadow",
    perk: { text: "25% critical hits, 10% more damage", crit: 0.25, dmg: 1.1 },
    look: { skin: "#E8C8B0", hair: "#E8E8F0", hairStyle: "bob", gear: "hood", gearC: "#1E1E2A", shirt: "#1E1E2A", shirt2: "#7CFF4F", pants: "#16161E", shoes: "#16161E", accent: "#7CFF4F", extra: "cape", extraC: "#1E1E2A", eye: "#7CFF4F" },
  },
];
const HERO_BY = new Map(HEROES.map((h) => [h.id, h] as const));
export const heroOf = (id: HeroId) => HERO_BY.get(id) ?? HEROES[0];

// ------------------------------------------------------------------ guns
export type GunId =
  | "blaster" | "rattler" | "boomstick" | "ranger" | "twins" | "hammer" | "thumper" | "arc" | "frost" | "flamer" | "rail" | "plasma"
  | "minigun" | "rocket" | "laser" | "doom";
export type GunKind = "pistol" | "smg" | "shotgun" | "rifle" | "lmg" | "launcher" | "arc" | "beam" | "flame" | "rail" | "plasma" | "heavy";
export interface Gun {
  id: GunId; name: string; kind: GunKind; desc: string;
  dmg: number; rate: number; spread: number; pellets: number; range: number; pierce: number;
  /** projectile speed (0 = hitscan) and blast radius */
  proj: number; splash: number;
  effect?: "burn" | "freeze" | "shock"; chain?: number;
  color: string; kick: number; unlockAt: number; price: number; power?: boolean; dual?: boolean;
}
export const GUNS: Record<GunId, Gun> = {
  blaster: { id: "blaster", name: "Blaster", kind: "pistol", desc: "Trusty sidearm. Never runs dry.", dmg: 38, rate: 4.6, spread: 0.01, pellets: 1, range: 60, pierce: 0, proj: 0, splash: 0, color: "#FFD27A", kick: 0.5, unlockAt: 1, price: 0 },
  rattler: { id: "rattler", name: "Rattler SMG", kind: "smg", desc: "Sprays fast at close range.", dmg: 20, rate: 13, spread: 0.035, pellets: 1, range: 45, pierce: 0, proj: 0, splash: 0, color: "#FFE08A", kick: 0.3, unlockAt: 1, price: 0 },
  boomstick: { id: "boomstick", name: "Boomstick", kind: "shotgun", desc: "Eight pellets. Point at crowd. Pull.", dmg: 19, rate: 1.8, spread: 0.1, pellets: 8, range: 24, pierce: 0, proj: 0, splash: 0, color: "#FFC060", kick: 1.6, unlockAt: 3, price: 900 },
  ranger: { id: "ranger", name: "Ranger Rifle", kind: "rifle", desc: "Accurate, punchy, all-round.", dmg: 34, rate: 8.5, spread: 0.014, pellets: 1, range: 70, pierce: 1, proj: 0, splash: 0, color: "#FFD27A", kick: 0.5, unlockAt: 6, price: 1600 },
  twins: { id: "twins", name: "Twin Stingers", kind: "smg", desc: "Two machine pistols, one big mess.", dmg: 17, rate: 21, spread: 0.05, pellets: 1, range: 42, pierce: 0, proj: 0, splash: 0, color: "#7CF5FF", kick: 0.3, unlockAt: 12, price: 2600, dual: true },
  hammer: { id: "hammer", name: "Hammer LMG", kind: "lmg", desc: "A belt-fed wall of lead.", dmg: 38, rate: 11, spread: 0.028, pellets: 1, range: 62, pierce: 1, proj: 0, splash: 0, color: "#FFB060", kick: 0.6, unlockAt: 20, price: 4200 },
  thumper: { id: "thumper", name: "Thumper", kind: "launcher", desc: "Grenades that bounce once and blow.", dmg: 150, rate: 1.7, spread: 0.01, pellets: 1, range: 60, pierce: 0, proj: 32, splash: 4.6, color: "#FF8A3D", kick: 1.4, unlockAt: 26, price: 5200 },
  arc: { id: "arc", name: "Arc Caster", kind: "arc", desc: "Lightning that jumps from creature to creature.", dmg: 52, rate: 6, spread: 0, pellets: 1, range: 40, pierce: 0, proj: 0, splash: 0, effect: "shock", chain: 4, color: "#9AE8FF", kick: 0.4, unlockAt: 34, price: 6800 },
  frost: { id: "frost", name: "Frost Ray", kind: "beam", desc: "Freezes them slow, then solid.", dmg: 26, rate: 12, spread: 0.01, pellets: 1, range: 36, pierce: 2, proj: 0, splash: 0, effect: "freeze", color: "#8AF0FF", kick: 0.2, unlockAt: 44, price: 8200 },
  flamer: { id: "flamer", name: "Hellfire", kind: "flame", desc: "A cone of fire. They burn after.", dmg: 13, rate: 24, spread: 0.16, pellets: 2, range: 13, pierce: 3, proj: 0, splash: 0, effect: "burn", color: "#FF8A2A", kick: 0.15, unlockAt: 56, price: 9800 },
  rail: { id: "rail", name: "Railgun", kind: "rail", desc: "Goes through eight of them in a line.", dmg: 320, rate: 1.15, spread: 0, pellets: 1, range: 95, pierce: 8, proj: 0, splash: 0, color: "#B08AFF", kick: 1.8, unlockAt: 70, price: 12000 },
  plasma: { id: "plasma", name: "Plasma Cannon", kind: "plasma", desc: "Glowing bolts that pop in a blast.", dmg: 95, rate: 3.4, spread: 0.008, pellets: 1, range: 70, pierce: 0, proj: 48, splash: 3.2, color: "#7CFF4F", kick: 0.9, unlockAt: 88, price: 15000 },
  minigun: { id: "minigun", name: "Minigun", kind: "heavy", desc: "Power weapon — thirty rounds a second.", dmg: 34, rate: 28, spread: 0.035, pellets: 1, range: 60, pierce: 1, proj: 0, splash: 0, color: "#FFD27A", kick: 0.35, unlockAt: 1, price: 0, power: true },
  rocket: { id: "rocket", name: "Rocket Launcher", kind: "launcher", desc: "Power weapon — huge blasts.", dmg: 380, rate: 1.9, spread: 0, pellets: 1, range: 80, pierce: 0, proj: 42, splash: 6.8, color: "#FF6A2A", kick: 1.8, unlockAt: 1, price: 0, power: true },
  laser: { id: "laser", name: "Sun Laser", kind: "beam", desc: "Power weapon — a beam that cuts through all.", dmg: 30, rate: 30, spread: 0, pellets: 1, range: 70, pierce: 99, proj: 0, splash: 0, effect: "burn", color: "#FF4AD8", kick: 0.1, unlockAt: 1, price: 0, power: true },
  doom: { id: "doom", name: "Doom Cannon", kind: "launcher", desc: "Power weapon — wipes out a whole street.", dmg: 900, rate: 0.85, spread: 0, pellets: 1, range: 90, pierce: 0, proj: 36, splash: 11, color: "#C84AFF", kick: 2.4, unlockAt: 1, price: 0, power: true },
};
export type ArmoryId = Exclude<GunId, "minigun" | "rocket" | "laser" | "doom">;
export const ARMORY: ArmoryId[] = ["blaster", "rattler", "boomstick", "ranger", "twins", "hammer", "thumper", "arc", "frost", "flamer", "rail", "plasma"];
export type PowerId = "minigun" | "rocket" | "laser" | "doom";
export const POWERS: PowerId[] = ["minigun", "rocket", "laser", "doom"];
/** how long a power weapon from a crate lasts */
export const POWER_TIME = 25;

// ------------------------------------------------------------------ grenades
export type NadeId = "frag" | "molotov" | "cryo" | "shock" | "cluster" | "vortex";
export interface Nade { id: NadeId; name: string; icon: string; cd: number; color: string; unlockAt: number; desc: string }
export const NADES: Record<NadeId, Nade> = {
  frag: { id: "frag", name: "Frag", icon: "💣", cd: 3.5, color: "#FFB060", unlockAt: 1, desc: "A big bang" },
  molotov: { id: "molotov", name: "Molotov", icon: "🔥", cd: 5, color: "#FF6A2A", unlockAt: 8, desc: "Leaves a pool of fire" },
  cryo: { id: "cryo", name: "Cryo", icon: "❄️", cd: 6, color: "#8AF0FF", unlockAt: 15, desc: "Freezes everything near solid" },
  shock: { id: "shock", name: "Shock", icon: "⚡", cd: 6, color: "#9AE8FF", unlockAt: 24, desc: "Stuns and chains lightning" },
  cluster: { id: "cluster", name: "Cluster", icon: "🎆", cd: 8, color: "#FFD23F", unlockAt: 36, desc: "Splits into six bomblets" },
  vortex: { id: "vortex", name: "Vortex", icon: "🌀", cd: 12, color: "#C84AFF", unlockAt: 60, desc: "Sucks them in, then pops" },
};
export const NADE_IDS: NadeId[] = ["frag", "molotov", "cryo", "shock", "cluster", "vortex"];

// ------------------------------------------------------------------ the Workshop
export type UpgradeId = "dmg" | "rate" | "hp" | "speed" | "nade" | "ability";
export interface Upgrade { id: UpgradeId; name: string; icon: string; max: number; per: string }
export const UPGRADES: Upgrade[] = [
  { id: "dmg", name: "Hollow Points", icon: "🎯", max: 30, per: "+8% damage" },
  { id: "rate", name: "Quick Hands", icon: "⚡", max: 25, per: "+4% fire rate" },
  { id: "hp", name: "Body Armour", icon: "🛡️", max: 30, per: "+10% health" },
  { id: "speed", name: "Sneakers", icon: "👟", max: 15, per: "+3% speed" },
  { id: "nade", name: "Bigger Bangs", icon: "💣", max: 20, per: "+8% blast, 5% faster recharge" },
  { id: "ability", name: "Battery Pack", icon: "🔋", max: 20, per: "+8% ability power, 5% faster recharge" },
];
export type Levels = Record<UpgradeId, number>;
export const NO_LEVELS: Levels = { dmg: 0, rate: 0, hp: 0, speed: 0, nade: 0, ability: 0 };
export const upgradeCost = (id: UpgradeId, lv: number) => Math.round((id === "speed" ? 320 : 220) * Math.pow(1.27, lv) / 10) * 10;

export interface Stats { hp: number; speed: number; jump: number; dmg: number; rate: number; crit: number; regen: number; burn: number; nadeCd: number; nadeK: number; abilityCd: number; abilityK: number }
export function statsFor(hero: HeroId, L: Levels): Stats {
  const h = heroOf(hero), p = h.perk;
  return {
    hp: Math.round(600 * (1 + L.hp * 0.1) * (p.hp ?? 1)),
    speed: 6.6 * (1 + L.speed * 0.03) * (p.speed ?? 1),
    jump: 8.4 * (p.jump ?? 1),
    dmg: (1 + L.dmg * 0.08) * (p.dmg ?? 1),
    rate: 1 + L.rate * 0.04,
    crit: 0.06 + (p.crit ?? 0),
    regen: p.regen ?? 0,
    burn: p.burn ?? 0,
    nadeCd: (1 - L.nade * 0.05) * (p.nade ?? 1),
    nadeK: 1 + L.nade * 0.08,
    abilityCd: (1 - L.ability * 0.05) * (p.cd ?? 1),
    abilityK: 1 + L.ability * 0.08,
  };
}
