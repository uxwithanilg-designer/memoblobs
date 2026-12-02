// Cubeland Commando — the Guard, the guns and the upgrades. Ten pixel commandos (each with a look, a perk and a power on
// a recharge), twelve Armory guns you carry two of — every one with its own magazine and reload — four power weapons
// that drop out of supply crates and champions, six kinds of grenade (unlimited, each on its own recharge), a combat
// knife that's always in your hand, and six Forge upgrades bought with the gems the mobs drop. Commandos and guns join
// by themselves when you reach their stage, or can be bought early.

export type HeroId = "rook" | "ivy" | "brick" | "bolt" | "kit" | "mara" | "sol" | "ember" | "pixel" | "echo";
export type HairStyle = "short" | "beard" | "spiky" | "ponytail" | "mop" | "bob" | "flame" | "braids" | "none";
export type HeadGear = "minerlamp" | "leafhood" | "viking" | "goggles" | "foxhood" | "tricorn" | "knight" | "circlet" | "robot" | "voidhood";
export type Extra = "pickaxe" | "quiver" | "hammer" | "battery" | "tail" | "sash" | "cape" | "satchel" | "antenna" | "shards";
export interface HeroLook {
  skin: string; hair: string; hairStyle: HairStyle; gear: HeadGear; gearC: string; gearC2: string;
  shirt: string; shirt2: string; pants: string; shoes: string; glove: string; accent: string; extra: Extra; extraC: string; eye: string; big?: number;
}
export type AbilityId = "tnt" | "bloom" | "quake" | "storm" | "rush" | "keg" | "sunbeam" | "lavaring" | "sentry" | "warp";
export interface Ability { id: AbilityId; name: string; icon: string; cd: number; desc: string }
export interface Hero {
  id: HeroId; name: string; role: string; blurb: string; unlockAt: number; price: number; look: HeroLook; ability: AbilityId;
  perk: { text: string; hp?: number; speed?: number; regen?: number; dmg?: number; crit?: number; jump?: number; burn?: number; cd?: number; nade?: number; reload?: number; purify?: number };
}

export const ABILITIES: Record<AbilityId, Ability> = {
  tnt: { id: "tnt", name: "TNT Toss", icon: "🧨", cd: 22, desc: "Lobs a fan of six TNT blocks into the mob" },
  bloom: { id: "bloom", name: "Mend Bloom", icon: "🌸", cd: 26, desc: "Heals 40%, cleanses the Blight around you and blows the mob back" },
  quake: { id: "quake", name: "Quake Slam", icon: "💥", cd: 18, desc: "Leaps and smashes down — the ground cracks under everything near" },
  storm: { id: "storm", name: "Storm Coil", icon: "⚡", cd: 24, desc: "Six seconds of lightning arcing into every mob around you" },
  rush: { id: "rush", name: "Blade Rush", icon: "🗡️", cd: 14, desc: "Dashes forward through the mob, slicing all in the way" },
  keg: { id: "keg", name: "Powder Keg", icon: "🛢️", cd: 20, desc: "Drops a keg the mob can't resist — then it blows sky-high" },
  sunbeam: { id: "sunbeam", name: "Sunbeam Strike", icon: "☀️", cd: 30, desc: "A beam from the sun burns a path where you aim" },
  lavaring: { id: "lavaring", name: "Lava Ring", icon: "🔥", cd: 22, desc: "A ring of lava bursts out and burns everything it touches" },
  sentry: { id: "sentry", name: "Sentry Block", icon: "🛠️", cd: 28, desc: "Builds a block turret that shoots for 15 seconds" },
  warp: { id: "warp", name: "Time Warp", icon: "⏳", cd: 26, desc: "Time slows for 5 seconds and every shot is a critical hit" },
};

export const HEROES: Hero[] = [
  {
    id: "rook", name: "Rook", role: "Miner", blurb: "Dug the deepest mine in Cubeland. Knows a thing or two about TNT.", unlockAt: 1, price: 0, ability: "tnt",
    perk: { text: "Balanced — grenades recharge 15% faster", nade: 0.85 },
    look: { skin: "#E8B48A", hair: "#4A2E1E", hairStyle: "short", gear: "minerlamp", gearC: "#FFC21E", gearC2: "#FFF6C0", shirt: "#3A78C8", shirt2: "#FF8A1E", pants: "#3A4A6A", shoes: "#5A3A26", glove: "#8A5A32", accent: "#FFC21E", extra: "pickaxe", extraC: "#8A8A96", eye: "#1E1E2A" },
  },
  {
    id: "ivy", name: "Ivy", role: "Ranger", blurb: "Grew up in the forest canopy. The flowers bloom where she walks.", unlockAt: 4, price: 1500, ability: "bloom",
    perk: { text: "Heals 1.5% every second · cleanses Blight 50% faster", regen: 0.015, purify: 1.5 },
    look: { skin: "#C88A64", hair: "#E8A33A", hairStyle: "braids", gear: "leafhood", gearC: "#3E9A3A", gearC2: "#7CCF4A", shirt: "#2E6A3A", shirt2: "#C8E86A", pants: "#5A4A2E", shoes: "#3A2A1E", glove: "#5A7A2E", accent: "#FF8AC8", extra: "quiver", extraC: "#8A5A32", eye: "#1E3A1E" },
  },
  {
    id: "brick", name: "Brick", role: "Builder", blurb: "Built half the walls in Cubeland. Now he knocks things down.", unlockAt: 10, price: 3500, ability: "quake",
    perk: { text: "50% more health", hp: 1.5 },
    look: { skin: "#E0A882", hair: "#C8602A", hairStyle: "beard", gear: "viking", gearC: "#9AA0AC", gearC2: "#F4ECD8", shirt: "#8A3A2A", shirt2: "#E8C870", pants: "#4A3A2E", shoes: "#3A2A1E", glove: "#6A4A2E", accent: "#E8C870", extra: "hammer", extraC: "#7A7A86", eye: "#1E1E2A", big: 1.18 },
  },
  {
    id: "bolt", name: "Bolt", role: "Tinker", blurb: "Wired a lightning rod to a backpack. It mostly works.", unlockAt: 18, price: 6000, ability: "storm",
    perk: { text: "Power recharges 25% faster · reloads 15% faster", cd: 0.75, reload: 0.85 },
    look: { skin: "#F0D0B0", hair: "#3AD8FF", hairStyle: "spiky", gear: "goggles", gearC: "#FFD23F", gearC2: "#3AF0FF", shirt: "#FFD23F", shirt2: "#2E2E3A", pants: "#2E2E3A", shoes: "#E84A3A", glove: "#2E2E3A", accent: "#3AF0FF", extra: "battery", extraC: "#5A5A66", eye: "#1E1E2A" },
  },
  {
    id: "kit", name: "Kit", role: "Fox Scout", blurb: "Quickest paws in the valley. Never stops moving.", unlockAt: 28, price: 9000, ability: "rush",
    perk: { text: "Runs 20% faster, 10% more damage", speed: 1.2, dmg: 1.1 },
    look: { skin: "#F4D8B8", hair: "#E8702A", hairStyle: "mop", gear: "foxhood", gearC: "#E8702A", gearC2: "#F4F0E6", shirt: "#E8702A", shirt2: "#F4F0E6", pants: "#3A3A48", shoes: "#2A2A30", glove: "#3A3A48", accent: "#FFD23F", extra: "tail", extraC: "#E8702A", eye: "#2A5A1E", big: 0.92 },
  },
  {
    id: "mara", name: "Mara", role: "Corsair", blurb: "Sailed the Coral Coast before the Rift. Packs a lot of powder.", unlockAt: 40, price: 13000, ability: "keg",
    perk: { text: "Explosions hit 25% harder", nade: 0.9, burn: 0 },
    look: { skin: "#8A5A3A", hair: "#16161E", hairStyle: "ponytail", gear: "tricorn", gearC: "#2A2030", gearC2: "#FFD23F", shirt: "#F4F0E6", shirt2: "#C8342E", pants: "#2E2E48", shoes: "#3A2A1E", glove: "#5A3A26", accent: "#FFD23F", extra: "sash", extraC: "#C8342E", eye: "#1E1E2A" },
  },
  {
    id: "sol", name: "Sol", role: "Sun Knight", blurb: "Sworn to the sunrise. Her armour glows when the Blight is near.", unlockAt: 55, price: 18000, ability: "sunbeam",
    perk: { text: "25% more health, 10% more damage", hp: 1.25, dmg: 1.1 },
    look: { skin: "#F2D0B8", hair: "#FFE07A", hairStyle: "bob", gear: "knight", gearC: "#FFD23F", gearC2: "#FFFFFF", shirt: "#E8C850", shirt2: "#FFFFFF", pants: "#C8A040", shoes: "#8A6A2A", glove: "#C8A040", accent: "#FFF0A0", extra: "cape", extraC: "#E8434A", eye: "#3A5AB0" },
  },
  {
    id: "ember", name: "Ember", role: "Lava Mage", blurb: "Came out of the Emberforge with her hair still burning.", unlockAt: 75, price: 24000, ability: "lavaring",
    perk: { text: "Every shot sets mobs on fire", burn: 1 },
    look: { skin: "#E8B898", hair: "#FF6A1E", hairStyle: "flame", gear: "circlet", gearC: "#FFD23F", gearC2: "#FF3A1E", shirt: "#3A1E1E", shirt2: "#FF6A1E", pants: "#2A1A1A", shoes: "#16161E", glove: "#3A1E1E", accent: "#FFB03A", extra: "satchel", extraC: "#8A3A1E", eye: "#FF8A1E" },
  },
  {
    id: "pixel", name: "Pixel", role: "Bot", blurb: "A mining robot that decided it liked saving people more.", unlockAt: 100, price: 32000, ability: "sentry",
    perk: { text: "40% more health, power on a short recharge", hp: 1.4, cd: 0.85 },
    look: { skin: "#C8D0DC", hair: "#5A6A7A", hairStyle: "none", gear: "robot", gearC: "#3AF0FF", gearC2: "#2A3442", shirt: "#8A98AC", shirt2: "#3AF0FF", pants: "#5A6A7A", shoes: "#2A3442", glove: "#5A6A7A", accent: "#3AF0FF", extra: "antenna", extraC: "#FF3A6A", eye: "#3AF0FF" },
  },
  {
    id: "echo", name: "Echo", role: "Rift Walker", blurb: "Walked out of the Rift itself — and turned on it.", unlockAt: 140, price: 45000, ability: "warp",
    perk: { text: "25% critical hits, 10% more damage", crit: 0.25, dmg: 1.1 },
    look: { skin: "#D8C8E8", hair: "#F0E8FF", hairStyle: "bob", gear: "voidhood", gearC: "#2A1A44", gearC2: "#C84AFF", shirt: "#2A1A44", shirt2: "#C84AFF", pants: "#1A1228", shoes: "#16161E", glove: "#1A1228", accent: "#C84AFF", extra: "shards", extraC: "#C84AFF", eye: "#E08AFF" },
  },
];
const HERO_BY = new Map(HEROES.map((h) => [h.id, h] as const));
export const heroOf = (id: HeroId) => HERO_BY.get(id) ?? HEROES[0];

// ------------------------------------------------------------------ guns
export type GunId =
  | "pebble" | "buzz" | "blockbuster" | "cobble" | "twins" | "longshot" | "drum" | "pumpkin" | "crystal" | "frost" | "lava" | "thunder"
  | "minigun" | "bazooka" | "tnt" | "star";
export type GunKind = "pistol" | "smg" | "shotgun" | "rifle" | "sniper" | "lmg" | "launcher" | "arc" | "beam" | "flame" | "rail" | "heavy";
export interface Gun {
  id: GunId; name: string; kind: GunKind; desc: string;
  dmg: number; rate: number; spread: number; pellets: number; range: number; pierce: number;
  /** projectile speed (0 = hitscan) and blast radius */
  proj: number; splash: number;
  /** rounds in a magazine and seconds to reload (power weapons: mag = 0, they never reload) */
  mag: number; reload: number;
  /** how far the sights zoom (1 = none) */
  zoom: number;
  effect?: "burn" | "freeze" | "shock"; chain?: number;
  color: string; kick: number; unlockAt: number; price: number; power?: boolean; dual?: boolean;
}
export const GUNS: Record<GunId, Gun> = {
  pebble: { id: "pebble", name: "Pebble Pistol", kind: "pistol", desc: "Snappy sidearm. Quick to reload.", dmg: 40, rate: 4.8, spread: 0.01, pellets: 1, range: 64, pierce: 0, proj: 0, splash: 0, mag: 12, reload: 1.0, zoom: 1.25, color: "#FFD27A", kick: 0.5, unlockAt: 1, price: 0 },
  buzz: { id: "buzz", name: "Buzzsaw SMG", kind: "smg", desc: "Sprays fast at close range.", dmg: 21, rate: 13, spread: 0.034, pellets: 1, range: 46, pierce: 0, proj: 0, splash: 0, mag: 34, reload: 1.5, zoom: 1.3, color: "#FFE08A", kick: 0.3, unlockAt: 1, price: 0 },
  blockbuster: { id: "blockbuster", name: "Blockbuster", kind: "shotgun", desc: "Eight pellets. Point at a crowd. Pull.", dmg: 20, rate: 1.7, spread: 0.1, pellets: 8, range: 24, pierce: 0, proj: 0, splash: 0, mag: 6, reload: 2.1, zoom: 1.15, color: "#FFC060", kick: 1.6, unlockAt: 3, price: 900 },
  cobble: { id: "cobble", name: "Cobble Rifle", kind: "rifle", desc: "Accurate, punchy, all-round.", dmg: 35, rate: 8.6, spread: 0.013, pellets: 1, range: 72, pierce: 1, proj: 0, splash: 0, mag: 30, reload: 1.8, zoom: 1.5, color: "#FFD27A", kick: 0.5, unlockAt: 6, price: 1600 },
  twins: { id: "twins", name: "Twin Peppers", kind: "smg", desc: "Two machine pistols, one big mess.", dmg: 18, rate: 21, spread: 0.05, pellets: 1, range: 42, pierce: 0, proj: 0, splash: 0, mag: 48, reload: 1.7, zoom: 1.2, color: "#7CF5FF", kick: 0.3, unlockAt: 12, price: 2600, dual: true },
  longshot: { id: "longshot", name: "Longshot", kind: "sniper", desc: "A scoped sniper — headshots pop anything.", dmg: 260, rate: 1.2, spread: 0, pellets: 1, range: 140, pierce: 3, proj: 0, splash: 0, mag: 5, reload: 2.3, zoom: 3.2, color: "#E8F4FF", kick: 1.7, unlockAt: 16, price: 3400 },
  drum: { id: "drum", name: "Drum LMG", kind: "lmg", desc: "A drum-fed wall of lead.", dmg: 37, rate: 11, spread: 0.028, pellets: 1, range: 64, pierce: 1, proj: 0, splash: 0, mag: 90, reload: 3.0, zoom: 1.4, color: "#FFB060", kick: 0.6, unlockAt: 22, price: 4200 },
  pumpkin: { id: "pumpkin", name: "Pumpkin Popper", kind: "launcher", desc: "Lobs exploding pumpkins. Craters guaranteed.", dmg: 160, rate: 1.6, spread: 0.01, pellets: 1, range: 60, pierce: 0, proj: 32, splash: 4.8, mag: 6, reload: 2.4, zoom: 1.2, color: "#FF8A3D", kick: 1.4, unlockAt: 28, price: 5200 },
  crystal: { id: "crystal", name: "Crystal Lance", kind: "arc", desc: "Amethyst lightning that jumps mob to mob.", dmg: 54, rate: 6, spread: 0, pellets: 1, range: 40, pierce: 0, proj: 0, splash: 0, mag: 36, reload: 1.9, zoom: 1.25, effect: "shock", chain: 4, color: "#D89AFF", kick: 0.4, unlockAt: 36, price: 6800 },
  frost: { id: "frost", name: "Frostbite", kind: "beam", desc: "Freezes them slow, then solid.", dmg: 27, rate: 12, spread: 0.01, pellets: 1, range: 36, pierce: 2, proj: 0, splash: 0, mag: 70, reload: 2.0, zoom: 1.2, effect: "freeze", color: "#8AF0FF", kick: 0.2, unlockAt: 46, price: 8200 },
  lava: { id: "lava", name: "Lava Hose", kind: "flame", desc: "A cone of lava spray. They burn after.", dmg: 14, rate: 24, spread: 0.16, pellets: 2, range: 13, pierce: 3, proj: 0, splash: 0, mag: 120, reload: 2.4, zoom: 1, effect: "burn", color: "#FF8A2A", kick: 0.15, unlockAt: 58, price: 9800 },
  thunder: { id: "thunder", name: "Thunder Rail", kind: "rail", desc: "Goes through eight of them in a line.", dmg: 330, rate: 1.15, spread: 0, pellets: 1, range: 100, pierce: 8, proj: 0, splash: 0, mag: 4, reload: 2.6, zoom: 2, color: "#B08AFF", kick: 1.8, unlockAt: 72, price: 12000 },
  minigun: { id: "minigun", name: "Mega Minigun", kind: "heavy", desc: "Power weapon — thirty rounds a second.", dmg: 35, rate: 28, spread: 0.035, pellets: 1, range: 62, pierce: 1, proj: 0, splash: 0, mag: 0, reload: 0, zoom: 1, color: "#FFD27A", kick: 0.35, unlockAt: 1, price: 0, power: true },
  bazooka: { id: "bazooka", name: "Block Bazooka", kind: "launcher", desc: "Power weapon — huge blasts.", dmg: 390, rate: 1.9, spread: 0, pellets: 1, range: 80, pierce: 0, proj: 42, splash: 6.8, mag: 0, reload: 0, zoom: 1.2, color: "#FF6A2A", kick: 1.8, unlockAt: 1, price: 0, power: true },
  star: { id: "star", name: "Star Laser", kind: "beam", desc: "Power weapon — a beam that cuts through all.", dmg: 31, rate: 30, spread: 0, pellets: 1, range: 72, pierce: 99, proj: 0, splash: 0, mag: 0, reload: 0, zoom: 1, effect: "burn", color: "#FF4AD8", kick: 0.1, unlockAt: 1, price: 0, power: true },
  tnt: { id: "tnt", name: "TNT Cannon", kind: "launcher", desc: "Power weapon — wipes out a whole field.", dmg: 920, rate: 0.85, spread: 0, pellets: 1, range: 90, pierce: 0, proj: 36, splash: 11, mag: 0, reload: 0, zoom: 1, color: "#FF3A3A", kick: 2.4, unlockAt: 1, price: 0, power: true },
};
export type ArmoryId = Exclude<GunId, "minigun" | "bazooka" | "star" | "tnt">;
export const ARMORY: ArmoryId[] = ["pebble", "buzz", "blockbuster", "cobble", "twins", "longshot", "drum", "pumpkin", "crystal", "frost", "lava", "thunder"];
export type PowerId = "minigun" | "bazooka" | "star" | "tnt";
export const POWERS: PowerId[] = ["minigun", "bazooka", "star", "tnt"];
/** how long a power weapon from a crate lasts */
export const POWER_TIME = 25;

// ------------------------------------------------------------------ grenades
export type NadeId = "dynamite" | "firecharge" | "snowball" | "spark" | "firework" | "riftorb";
export interface Nade { id: NadeId; name: string; icon: string; cd: number; color: string; unlockAt: number; desc: string }
export const NADES: Record<NadeId, Nade> = {
  dynamite: { id: "dynamite", name: "Dynamite", icon: "🧨", cd: 3.5, color: "#FF5A3A", unlockAt: 1, desc: "A big bang that blows blocks out of the ground" },
  firecharge: { id: "firecharge", name: "Fire Charge", icon: "🔥", cd: 5, color: "#FF8A2A", unlockAt: 8, desc: "Leaves a pool of fire" },
  snowball: { id: "snowball", name: "Snow Bomb", icon: "❄️", cd: 6, color: "#BFF4FF", unlockAt: 15, desc: "Freezes everything near solid" },
  spark: { id: "spark", name: "Spark Orb", icon: "⚡", cd: 6, color: "#9AE8FF", unlockAt: 24, desc: "Stuns and chains lightning" },
  firework: { id: "firework", name: "Firework", icon: "🎆", cd: 8, color: "#FFD23F", unlockAt: 36, desc: "Splits into six crackling bomblets" },
  riftorb: { id: "riftorb", name: "Rift Orb", icon: "🌀", cd: 12, color: "#C84AFF", unlockAt: 60, desc: "Sucks them in, then pops" },
};
export const NADE_IDS: NadeId[] = ["dynamite", "firecharge", "snowball", "spark", "firework", "riftorb"];

// ------------------------------------------------------------------ the Forge
export type UpgradeId = "dmg" | "rate" | "hp" | "speed" | "nade" | "ability";
export interface Upgrade { id: UpgradeId; name: string; icon: string; max: number; per: string }
export const UPGRADES: Upgrade[] = [
  { id: "dmg", name: "Diamond Tips", icon: "💎", max: 30, per: "+8% damage" },
  { id: "rate", name: "Quick Hands", icon: "⚡", max: 25, per: "+4% fire rate, +3% reload speed" },
  { id: "hp", name: "Iron Plating", icon: "🛡️", max: 30, per: "+10% health" },
  { id: "speed", name: "Feather Boots", icon: "👟", max: 15, per: "+3% speed" },
  { id: "nade", name: "Bigger Bangs", icon: "🧨", max: 20, per: "+8% blast, 5% faster recharge" },
  { id: "ability", name: "Rift Battery", icon: "🔋", max: 20, per: "+8% power, 5% faster recharge" },
];
export type Levels = Record<UpgradeId, number>;
export const NO_LEVELS: Levels = { dmg: 0, rate: 0, hp: 0, speed: 0, nade: 0, ability: 0 };
export const upgradeCost = (id: UpgradeId, lv: number) => Math.round((id === "speed" ? 320 : 220) * Math.pow(1.27, lv) / 10) * 10;

export interface Stats { hp: number; speed: number; jump: number; dmg: number; rate: number; reload: number; crit: number; regen: number; burn: number; nadeCd: number; nadeK: number; abilityCd: number; abilityK: number; purify: number }
export function statsFor(hero: HeroId, L: Levels): Stats {
  const h = heroOf(hero), p = h.perk;
  return {
    hp: Math.round(600 * (1 + L.hp * 0.1) * (p.hp ?? 1)),
    speed: 6.4 * (1 + L.speed * 0.03) * (p.speed ?? 1),
    jump: 8.2 * (p.jump ?? 1),
    dmg: (1 + L.dmg * 0.08) * (p.dmg ?? 1),
    rate: 1 + L.rate * 0.04,
    reload: (1 - L.rate * 0.03) * (p.reload ?? 1),
    crit: 0.06 + (p.crit ?? 0),
    regen: p.regen ?? 0,
    burn: p.burn ?? 0,
    nadeCd: (1 - L.nade * 0.05) * (p.nade ?? 1),
    nadeK: (1 + L.nade * 0.08) * (h.id === "mara" ? 1.25 : 1),
    abilityCd: (1 - L.ability * 0.05) * (p.cd ?? 1),
    abilityK: 1 + L.ability * 0.08,
    purify: p.purify ?? 1,
  };
}
