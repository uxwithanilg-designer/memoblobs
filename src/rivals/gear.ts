// Blockshot Rivals — everything you fight with. Ten agents (each with a look, a perk and a power: Overdrive, Bubble
// Shield, Blink, Med Burst, Pulse Scan, Airstrike, Jetpack, Cloak, Shock Drone and Rocket Barrage), twelve primary guns
// and four sidearms (each with its own magazine, reload, recoil and sights), four blades for the melee button, six
// throwables (frag, flashbang, smoke, sticky, shock and lava jar), four power weapons that drop from the sky in supply
// crates, the Gun Game ladder, and the Locker upgrades bought with coins.

// ------------------------------------------------------------------ looks (shared by agents and rival crews)
export type HairStyle = "short" | "spiky" | "ponytail" | "mop" | "bob" | "buzz" | "braids" | "curly" | "mohawk" | "none";
export type HeadGear =
  | "visor" | "cap" | "beanie" | "headset" | "ninja" | "astro" | "samurai" | "wolf" | "bandana" | "tricorn" | "horns" | "robot"
  | "boonie" | "crown" | "pumpkin" | "shark" | "void" | "goggles" | "knight" | "gasmask" | "mohawk" | "none";
export type Top = "hoodie" | "vest" | "jacket" | "armor" | "jersey" | "suit" | "coat";
export type BackGear = "pack" | "jetpack" | "katana" | "antenna" | "cape" | "tank" | "fins" | "none";
export interface Look {
  skin: string; eye: string; hair: string; hairStyle: HairStyle;
  head: HeadGear; headC: string; headC2: string;
  top: Top; topC: string; topC2: string; pants: string; shoes: string; glove: string;
  back: BackGear; backC: string; accent: string; num?: number; big?: number;
}

// ------------------------------------------------------------------ agents
export type AgentId = "nova" | "brick" | "dash" | "patch" | "hawk" | "boom" | "jet" | "ghost" | "volt" | "blaze";
export type PowerId = "overdrive" | "bubble" | "blink" | "medburst" | "scan" | "airstrike" | "jetpack" | "cloak" | "drone" | "barrage";
export interface Power { id: PowerId; name: string; icon: string; cd: number; desc: string }
export interface Agent {
  id: AgentId; name: string; role: string; blurb: string; look: Look; power: PowerId; unlockAt: number; price: number;
  perk: { text: string; melee?: number; hp?: number; speed?: number; jump?: number; dmg?: number; head?: number; reload?: number; regen?: number; nade?: number; cd?: number; slide?: number };
}
export const POWERS: Record<PowerId, Power> = {
  overdrive: { id: "overdrive", name: "Overdrive", icon: "⚡", cd: 30, desc: "Fire 60% faster with a bottomless mag for 6 s" },
  bubble: { id: "bubble", name: "Bubble Shield", icon: "🛡️", cd: 32, desc: "A dome that soaks every bullet for 5 s" },
  blink: { id: "blink", name: "Blink", icon: "💨", cd: 14, desc: "Teleport-dash 10 m the way you look" },
  medburst: { id: "medburst", name: "Med Burst", icon: "💚", cd: 26, desc: "Heal you and your squad close by" },
  scan: { id: "scan", name: "Pulse Scan", icon: "📡", cd: 28, desc: "See every rival through walls for 8 s" },
  airstrike: { id: "airstrike", name: "Airstrike", icon: "✈️", cd: 40, desc: "Five bombs rain on the spot you aim at" },
  jetpack: { id: "jetpack", name: "Jetpack", icon: "🚀", cd: 18, desc: "Blast up high and hover for a few seconds" },
  cloak: { id: "cloak", name: "Cloak", icon: "👻", cd: 30, desc: "Vanish for 6 s — rivals lose you" },
  drone: { id: "drone", name: "Shock Drone", icon: "🤖", cd: 34, desc: "A hovering turret that zaps rivals for 14 s" },
  barrage: { id: "barrage", name: "Rocket Barrage", icon: "🎆", cd: 36, desc: "Eight mini rockets at the spot you aim at" },
};
const L = (o: Partial<Look> & Pick<Look, "skin" | "hair" | "hairStyle" | "head" | "headC" | "top" | "topC" | "topC2" | "pants" | "accent">): Look =>
  ({ eye: "#2A2A3A", headC2: "#FFFFFF", shoes: "#2A2A32", glove: "#2E2E36", back: "none", backC: "#3A3A44", ...o });
export const AGENTS: Agent[] = [
  { id: "nova", name: "Nova", role: "All-rounder", blurb: "A rookie with a spark — fast hands, steady aim, never quits.", power: "overdrive", unlockAt: 1, price: 0,
    look: L({ skin: "#F2C9A0", hair: "#3A2418", hairStyle: "short", head: "headset", headC: "#2A2A34", headC2: "#3AF0FF", top: "hoodie", topC: "#2E7CF0", topC2: "#1E4AA8", pants: "#2A3448", accent: "#3AF0FF", back: "pack", backC: "#2A3448", num: 7 }),
    perk: { text: "+10% reload speed", reload: 0.9 } },
  { id: "brick", name: "Brick", role: "Tank", blurb: "Built like a wall, moves like one too. Soaks the hits so the squad can push.", power: "bubble", unlockAt: 3, price: 1200,
    look: L({ skin: "#8A5A3A", hair: "#1A1A1A", hairStyle: "buzz", head: "visor", headC: "#F0B030", headC2: "#2A2A34", top: "armor", topC: "#5A6A3A", topC2: "#3A4A2A", pants: "#3A3A2A", accent: "#F0B030", back: "pack", backC: "#4A5A2A", big: 1.12 }),
    perk: { text: "+30% health, 8% slower", hp: 1.3, speed: 0.92 } },
  { id: "dash", name: "Dash", role: "Runner", blurb: "First to the flag, first to the fight, first to the after-party.", power: "blink", unlockAt: 6, price: 1800,
    look: L({ skin: "#FFD8B8", hair: "#FF5A8A", hairStyle: "ponytail", head: "cap", headC: "#FFFFFF", headC2: "#FF5A8A", top: "jersey", topC: "#FF5A8A", topC2: "#FFFFFF", pants: "#2A2A3A", accent: "#FFD23F", num: 11 }),
    perk: { text: "+14% speed, longer slides", speed: 1.14, slide: 1.4 } },
  { id: "patch", name: "Patch", role: "Medic", blurb: "Keeps the squad standing. Heals while she shoots.", power: "medburst", unlockAt: 10, price: 2400,
    look: L({ skin: "#C88A5A", hair: "#2A1A10", hairStyle: "curly", head: "beanie", headC: "#F4F4F4", headC2: "#E8434A", top: "vest", topC: "#F4F4F4", topC2: "#E8434A", pants: "#3A4A5A", accent: "#3EE08F", back: "pack", backC: "#E8434A" }),
    perk: { text: "Heals 2% a second", regen: 0.02 } },
  { id: "hawk", name: "Hawk", role: "Marksman", blurb: "Sees you before you see him. Headshots hit a lot harder.", power: "scan", unlockAt: 15, price: 3200,
    look: L({ skin: "#E8B48A", hair: "#5A3A1E", hairStyle: "short", head: "boonie", headC: "#6A7A4A", headC2: "#4A5A3A", top: "coat", topC: "#5A6A42", topC2: "#3A4A2A", pants: "#4A4A3A", accent: "#9CF06A", back: "antenna", backC: "#3A3A34" }),
    perk: { text: "+35% headshot damage", head: 1.35 } },
  { id: "boom", name: "Boom", role: "Demolition", blurb: "Talks with her hands. Her hands are usually holding grenades.", power: "airstrike", unlockAt: 21, price: 4200,
    look: L({ skin: "#F0C098", hair: "#FF8A2A", hairStyle: "spiky", head: "goggles", headC: "#3A3A44", headC2: "#FF8A2A", top: "vest", topC: "#E8742A", topC2: "#3A3A44", pants: "#3A3A44", accent: "#FF8A2A", back: "tank", backC: "#E8434A" }),
    perk: { text: "Throwables recharge 30% faster", nade: 0.7 } },
  { id: "jet", name: "Jet", role: "Flyer", blurb: "Never on the ground for long. Jumps higher, lands on rooftops.", power: "jetpack", unlockAt: 28, price: 5400,
    look: L({ skin: "#FFE0C8", hair: "#F4F4F4", hairStyle: "mop", head: "astro", headC: "#F4F4F8", headC2: "#3A8AE8", top: "suit", topC: "#F4F4F8", topC2: "#FF8A2A", pants: "#E8E8F0", accent: "#FF8A2A", back: "jetpack", backC: "#9AA4B4" }),
    perk: { text: "+25% jump height", jump: 1.25 } },
  { id: "ghost", name: "Ghost", role: "Infiltrator", blurb: "You never hear her coming. Her knife hits twice as hard.", power: "cloak", unlockAt: 36, price: 6800,
    look: L({ skin: "#E8C8B0", hair: "#1A1A22", hairStyle: "none", head: "ninja", headC: "#1E1E28", headC2: "#E8434A", top: "suit", topC: "#22222C", topC2: "#E8434A", pants: "#1A1A22", accent: "#E8434A", back: "katana", backC: "#E8434A", glove: "#1A1A22" }),
    perk: { text: "Double melee damage", melee: 2 } },
  { id: "volt", name: "Volt", role: "Engineer", blurb: "Builds a drone out of a toaster mid-fight. Powers recharge faster.", power: "drone", unlockAt: 45, price: 8200,
    look: L({ skin: "#9AA4B4", hair: "#3A3A44", hairStyle: "none", head: "robot", headC: "#5A6A7A", headC2: "#3AF0FF", top: "armor", topC: "#3A4A5A", topC2: "#FFD23F", pants: "#2A3440", accent: "#FFD23F", back: "antenna", backC: "#5A6A7A", eye: "#3AF0FF" }),
    perk: { text: "Powers recharge 30% faster", cd: 0.7 } },
  { id: "blaze", name: "Blaze", role: "Champion", blurb: "Last season's champion, back for the belt. Hits harder, all of it.", power: "barrage", unlockAt: 60, price: 11000,
    look: L({ skin: "#D89A6A", hair: "#FFD23F", hairStyle: "mohawk", head: "crown", headC: "#FFD23F", headC2: "#E8434A", top: "jacket", topC: "#1E1E28", topC2: "#FFD23F", pants: "#2A2A34", accent: "#FF5A2A", back: "cape", backC: "#E8434A", num: 1 }),
    perk: { text: "+12% damage", dmg: 1.12 } },
];
const AGENT_BY = new Map(AGENTS.map((a) => [a.id, a]));
export const agentOf = (id: AgentId) => AGENT_BY.get(id) ?? AGENTS[0];

// ------------------------------------------------------------------ guns
export type GunId =
  | "ar" | "burst" | "kilo" | "zip" | "boom" | "bolt" | "hammer" | "bow" | "splat" | "dmr" | "drum" | "pulse"
  | "pistol" | "cannon" | "stars" | "twins"
  | "minigun" | "rocket" | "popper" | "laser";
export type GunKind = "rifle" | "burst" | "smg" | "shotgun" | "sniper" | "lmg" | "bow" | "paint" | "pistol" | "revolver" | "throw" | "heavy" | "launcher" | "beam";
export interface Gun {
  id: GunId; name: string; kind: GunKind; desc: string;
  dmg: number; rate: number; spread: number; pellets: number; range: number; pierce: number;
  /** projectile speed (0 = hitscan), blast radius, gravity on the projectile */
  proj: number; splash: number; drop: number;
  mag: number; reload: number; zoom: number; burst?: number;
  color: string; kick: number; unlockAt: number; price: number; slot: "primary" | "secondary" | "power"; dual?: boolean;
  /** how far a rival with it likes to stand (m) */
  pref: number;
}
const G = (o: Omit<Gun, "pierce" | "drop" | "proj" | "splash" | "pellets"> & Partial<Pick<Gun, "pierce" | "drop" | "proj" | "splash" | "pellets">>): Gun => ({ pierce: 0, drop: 0, proj: 0, splash: 0, pellets: 1, ...o });
export const GUNS: Record<GunId, Gun> = {
  ar: G({ id: "ar", name: "Brick AR", kind: "rifle", desc: "The all-rounder. Steady, accurate, fast.", dmg: 26, rate: 9.5, spread: 0.014, range: 80, mag: 30, reload: 1.7, zoom: 1.5, color: "#FFD27A", kick: 0.45, unlockAt: 1, price: 0, slot: "primary", pref: 18 }),
  zip: G({ id: "zip", name: "Zip SMG", kind: "smg", desc: "Sprays like a garden hose. Best up close.", dmg: 17, rate: 15, spread: 0.032, range: 48, mag: 36, reload: 1.4, zoom: 1.3, color: "#7CF5FF", kick: 0.28, unlockAt: 1, price: 0, slot: "primary", pref: 10 }),
  boom: G({ id: "boom", name: "Boomstick", kind: "shotgun", desc: "Eight pellets of bad news. Point blank only.", dmg: 16, rate: 1.6, spread: 0.095, pellets: 8, range: 22, mag: 6, reload: 2.0, zoom: 1.15, color: "#FFC060", kick: 1.6, unlockAt: 3, price: 900, slot: "primary", pref: 5 }),
  burst: G({ id: "burst", name: "Tri-Burst", kind: "burst", desc: "Three-round bursts. One good burst, one less rival.", dmg: 31, rate: 13, burst: 3, spread: 0.01, range: 86, mag: 24, reload: 1.8, zoom: 1.6, color: "#FF8AE8", kick: 0.5, unlockAt: 5, price: 1400, slot: "primary", pref: 20 }),
  bolt: G({ id: "bolt", name: "Longbolt", kind: "sniper", desc: "A scoped sniper. One headshot drops anyone.", dmg: 120, rate: 1.1, spread: 0, range: 160, pierce: 1, mag: 5, reload: 2.3, zoom: 3.4, color: "#E8F4FF", kick: 1.8, unlockAt: 8, price: 2200, slot: "primary", pref: 40 }),
  kilo: G({ id: "kilo", name: "Kilo-47", kind: "rifle", desc: "Heavier rounds, heavier kick. Wins long fights.", dmg: 34, rate: 7.6, spread: 0.018, range: 84, mag: 30, reload: 2.0, zoom: 1.5, color: "#FFB060", kick: 0.7, unlockAt: 12, price: 2800, slot: "primary", pref: 22 }),
  hammer: G({ id: "hammer", name: "Hammer LMG", kind: "lmg", desc: "A hundred rounds before you need to think.", dmg: 24, rate: 11, spread: 0.026, range: 72, pierce: 1, mag: 100, reload: 3.2, zoom: 1.4, color: "#FFB060", kick: 0.55, unlockAt: 17, price: 3600, slot: "primary", pref: 20 }),
  bow: G({ id: "bow", name: "Neon Bow", kind: "bow", desc: "Silent arrows that drop with distance. Hit the head.", dmg: 95, rate: 1.4, spread: 0, range: 120, proj: 62, drop: 6, mag: 1, reload: 0.55, zoom: 1.8, color: "#3AF0FF", kick: 0.6, unlockAt: 23, price: 4400, slot: "primary", pref: 26 }),
  splat: G({ id: "splat", name: "Splat Cannon", kind: "paint", desc: "Paintballs that burst on hit and splash the crowd.", dmg: 42, rate: 3.2, spread: 0.008, range: 70, proj: 54, splash: 2.6, drop: 3, mag: 12, reload: 1.9, zoom: 1.3, color: "#FF4AD8", kick: 0.8, unlockAt: 30, price: 5600, slot: "primary", pref: 16 }),
  dmr: G({ id: "dmr", name: "Marksman 14", kind: "sniper", desc: "A semi-auto scope. Fast follow-up shots.", dmg: 62, rate: 3.4, spread: 0.002, range: 130, mag: 12, reload: 2.0, zoom: 2.4, color: "#9CF06A", kick: 0.9, unlockAt: 38, price: 6800, slot: "primary", pref: 32 }),
  drum: G({ id: "drum", name: "Drum Shotty", kind: "shotgun", desc: "A full-auto shotgun with a drum. Chaos in a box.", dmg: 12, rate: 4.2, spread: 0.11, pellets: 7, range: 18, mag: 16, reload: 2.6, zoom: 1.1, color: "#FF6A5A", kick: 1.0, unlockAt: 48, price: 8200, slot: "primary", pref: 6 }),
  pulse: G({ id: "pulse", name: "Pulse Rifle", kind: "rifle", desc: "Plasma rounds that go through a rival and keep going.", dmg: 30, rate: 10, spread: 0.012, range: 90, pierce: 2, mag: 40, reload: 1.9, zoom: 1.6, color: "#B08AFF", kick: 0.4, unlockAt: 62, price: 9800, slot: "primary", pref: 20 }),
  pistol: G({ id: "pistol", name: "Pocket Pistol", kind: "pistol", desc: "Snappy and quick to reload. Never runs out of reasons.", dmg: 28, rate: 5, spread: 0.01, range: 60, mag: 12, reload: 1.0, zoom: 1.25, color: "#FFD27A", kick: 0.5, unlockAt: 1, price: 0, slot: "secondary", pref: 12 }),
  cannon: G({ id: "cannon", name: "Hand Cannon", kind: "revolver", desc: "Six huge rounds. Two to the body, one to the head.", dmg: 68, rate: 2.0, spread: 0.006, range: 76, mag: 6, reload: 2.1, zoom: 1.35, color: "#FF8A3D", kick: 1.4, unlockAt: 9, price: 2000, slot: "secondary", pref: 16 }),
  stars: G({ id: "stars", name: "Star Throw", kind: "throw", desc: "Shurikens. Fast, quiet, they fly straight and true.", dmg: 48, rate: 3.6, spread: 0.004, range: 60, proj: 58, drop: 1.5, mag: 8, reload: 1.2, zoom: 1.2, color: "#D8DCE4", kick: 0.2, unlockAt: 20, price: 3800, slot: "secondary", pref: 12 }),
  twins: G({ id: "twins", name: "Twin Zips", kind: "smg", desc: "A machine pistol in each hand.", dmg: 14, rate: 20, spread: 0.05, range: 40, mag: 44, reload: 1.7, zoom: 1.2, color: "#7CF5FF", kick: 0.3, unlockAt: 34, price: 6000, slot: "secondary", dual: true, pref: 8 }),
  minigun: G({ id: "minigun", name: "Spinner", kind: "heavy", desc: "Supply drop — thirty rounds a second.", dmg: 22, rate: 26, spread: 0.032, range: 64, pierce: 1, mag: 0, reload: 0, zoom: 1, color: "#FFD27A", kick: 0.35, unlockAt: 1, price: 0, slot: "power", pref: 14 }),
  rocket: G({ id: "rocket", name: "Blockrocket", kind: "launcher", desc: "Supply drop — rockets with a big bang.", dmg: 210, rate: 1.4, spread: 0, range: 90, proj: 44, splash: 5.5, mag: 0, reload: 0, zoom: 1.2, color: "#FF6A2A", kick: 1.8, unlockAt: 1, price: 0, slot: "power", pref: 18 }),
  popper: G({ id: "popper", name: "Party Popper", kind: "launcher", desc: "Supply drop — bouncing confetti grenades.", dmg: 150, rate: 2.2, spread: 0.01, range: 60, proj: 32, splash: 4.4, drop: 14, mag: 0, reload: 0, zoom: 1.1, color: "#FFD23F", kick: 1.2, unlockAt: 1, price: 0, slot: "power", pref: 14 }),
  laser: G({ id: "laser", name: "Prism Beam", kind: "beam", desc: "Supply drop — a beam that melts through everyone in line.", dmg: 15, rate: 30, spread: 0, range: 80, pierce: 99, mag: 0, reload: 0, zoom: 1, color: "#FF4AD8", kick: 0.1, unlockAt: 1, price: 0, slot: "power", pref: 20 }),
};
export const PRIMARIES: GunId[] = ["ar", "zip", "boom", "burst", "bolt", "kilo", "hammer", "bow", "splat", "dmr", "drum", "pulse"];
export const SECONDARIES: GunId[] = ["pistol", "cannon", "stars", "twins"];
export const POWER_GUNS: GunId[] = ["minigun", "rocket", "popper", "laser"];
export const POWER_TIME = 25;
/** Gun Game: one kill on each, the last one with your blade */
export const GUN_LADDER: GunId[] = ["ar", "zip", "burst", "boom", "kilo", "dmr", "hammer", "splat", "drum", "bolt", "pulse", "bow", "cannon", "twins", "stars", "pistol"];

// ------------------------------------------------------------------ blades
export type BladeId = "karambit" | "katana" | "axe" | "scythe";
export interface Blade { id: BladeId; name: string; dmg: number; reach: number; time: number; color: string; unlockAt: number; price: number; desc: string }
export const BLADES: Record<BladeId, Blade> = {
  karambit: { id: "karambit", name: "Karambit", dmg: 75, reach: 2.4, time: 0.36, color: "#D8DCE4", unlockAt: 1, price: 0, desc: "Quick little slashes" },
  katana: { id: "katana", name: "Katana", dmg: 110, reach: 3.0, time: 0.46, color: "#F4F8FF", unlockAt: 7, price: 1600, desc: "Long reach, clean cuts" },
  axe: { id: "axe", name: "War Axe", dmg: 150, reach: 2.6, time: 0.6, color: "#B8B8C4", unlockAt: 18, price: 3600, desc: "Slow and brutal" },
  scythe: { id: "scythe", name: "Scythe", dmg: 125, reach: 3.4, time: 0.52, color: "#C84AFF", unlockAt: 40, price: 7200, desc: "Sweeps a wide arc" },
};
export const BLADE_IDS: BladeId[] = ["karambit", "katana", "axe", "scythe"];

// ------------------------------------------------------------------ throwables
export type NadeId = "frag" | "flash" | "smoke" | "sticky" | "shock" | "lava";
export interface Nade { id: NadeId; name: string; icon: string; cd: number; color: string; unlockAt: number; desc: string }
export const NADES: Record<NadeId, Nade> = {
  frag: { id: "frag", name: "Frag", icon: "💣", cd: 7, color: "#FF5A3A", unlockAt: 1, desc: "A big bang a second after it lands" },
  flash: { id: "flash", name: "Flashbang", icon: "✨", cd: 9, color: "#FFF6C8", unlockAt: 4, desc: "Blinds every rival who sees it" },
  smoke: { id: "smoke", name: "Smoke", icon: "💨", cd: 10, color: "#C8CCD8", unlockAt: 8, desc: "A wall of smoke nobody can see through" },
  sticky: { id: "sticky", name: "Sticky Bomb", icon: "🟢", cd: 9, color: "#7CFF4F", unlockAt: 14, desc: "Sticks to whoever it hits" },
  shock: { id: "shock", name: "Shock Orb", icon: "⚡", cd: 10, color: "#9AE8FF", unlockAt: 22, desc: "Stuns and chains lightning" },
  lava: { id: "lava", name: "Lava Jar", icon: "🔥", cd: 11, color: "#FF8A2A", unlockAt: 32, desc: "Leaves a pool of fire" },
};
export const NADE_IDS: NadeId[] = ["frag", "flash", "smoke", "sticky", "shock", "lava"];

// ------------------------------------------------------------------ the Locker
export type UpgradeId = "dmg" | "hp" | "rate" | "speed" | "nade" | "power";
export interface Upgrade { id: UpgradeId; name: string; icon: string; max: number; per: string }
export const UPGRADES: Upgrade[] = [
  { id: "dmg", name: "Hot Rounds", icon: "🎯", max: 30, per: "+6% damage" },
  { id: "hp", name: "Armor Plates", icon: "🛡️", max: 30, per: "+8% health" },
  { id: "rate", name: "Quick Hands", icon: "⚡", max: 25, per: "+3% fire rate, +3% reload speed" },
  { id: "speed", name: "Sneakers", icon: "👟", max: 15, per: "+3% speed" },
  { id: "nade", name: "Pocket Bombs", icon: "💣", max: 20, per: "+8% blast, 5% faster recharge" },
  { id: "power", name: "Battery Pack", icon: "🔋", max: 20, per: "+8% power, 5% faster recharge" },
];
export type Levels = Record<UpgradeId, number>;
export const NO_LEVELS: Levels = { dmg: 0, hp: 0, rate: 0, speed: 0, nade: 0, power: 0 };
export const upgradeCost = (id: UpgradeId, lv: number) => Math.round((id === "speed" ? 320 : 220) * Math.pow(1.27, lv) / 10) * 10;

export interface Stats { hp: number; speed: number; jump: number; dmg: number; head: number; rate: number; reload: number; regen: number; melee: number; nadeCd: number; nadeK: number; powerCd: number; powerK: number; slide: number }
export function statsFor(agent: AgentId, lv: Levels): Stats {
  const a = agentOf(agent), p = a.perk;
  return {
    hp: Math.round(200 * (1 + lv.hp * 0.08) * (p.hp ?? 1)),
    speed: 6.6 * (1 + lv.speed * 0.03) * (p.speed ?? 1),
    jump: 8.4 * (p.jump ?? 1),
    dmg: (1 + lv.dmg * 0.06) * (p.dmg ?? 1),
    head: p.head ?? 1,
    rate: 1 + lv.rate * 0.03,
    reload: (1 - lv.rate * 0.03) * (p.reload ?? 1),
    regen: p.regen ?? 0,
    melee: p.melee ?? 1,
    nadeCd: (1 - lv.nade * 0.05) * (p.nade ?? 1),
    nadeK: 1 + lv.nade * 0.08,
    powerCd: (1 - lv.power * 0.05) * (p.cd ?? 1),
    powerK: 1 + lv.power * 0.08,
    slide: p.slide ?? 1,
  };
}
