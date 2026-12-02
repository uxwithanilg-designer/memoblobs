// Stormblade Royale's armory: the champions (their look, stats and special power), the weapons — great melee
// weapons that cut in wide arcs and guns, bows and magic that shoot — the bombs and the upgrades bought with gold.

export type ChampId = "ember" | "vex" | "bastion" | "drako" | "moira" | "ossian" | "kodiak" | "lumen" | "sable" | "rook" | "frostbeard" | "nyx";
export type SpecialId = "nova" | "blink" | "slam" | "javelin" | "storm" | "barrage" | "whirl" | "aegis" | "clones" | "grenades" | "freeze" | "rift";
export interface Champ {
  id: ChampId; name: string; title: string; blurb: string; price: number;
  hp: number; speed: number; dmg: number; size: number;
  special: SpecialId; specialName: string; cd: number;
  weapon: WeaponId; a: string; b: string; glow: string;
}
export const CHAMPS: Champ[] = [
  { id: "ember", name: "Ember", title: "Flame Knight", blurb: "Balanced, bursts into a fire nova", price: 0, hp: 1, speed: 1, dmg: 1, size: 1, special: "nova", specialName: "Fire Nova", cd: 8, weapon: "broadsword", a: "#c83a2a", b: "#ffb04a", glow: "#ffb04a" },
  { id: "vex", name: "Vex", title: "Fox Rogue", blurb: "Fast, blinks behind enemies", price: 1200, hp: 0.85, speed: 1.18, dmg: 1.05, size: 0.9, special: "blink", specialName: "Shadow Blink", cd: 6, weapon: "daggers", a: "#e8742a", b: "#f4efe6", glow: "#ffd27a" },
  { id: "bastion", name: "Bastion", title: "Stone Guardian", blurb: "Huge health, slams the ground", price: 2500, hp: 1.45, speed: 0.86, dmg: 1, size: 1.2, special: "slam", specialName: "Earth Slam", cd: 9, weapon: "hammer", a: "#7a8090", b: "#5ad8a0", glow: "#7affc8" },
  { id: "drako", name: "Drako", title: "Lizard Lancer", blurb: "Throws a piercing javelin", price: 4000, hp: 1.05, speed: 1.02, dmg: 1.08, size: 1, special: "javelin", specialName: "Storm Javelin", cd: 6, weapon: "spear", a: "#3aa85a", b: "#e8d08a", glow: "#b6ff5a" },
  { id: "moira", name: "Moira", title: "Storm Witch", blurb: "Calls a lightning storm", price: 6000, hp: 0.9, speed: 1, dmg: 1.12, size: 0.95, special: "storm", specialName: "Thunderstorm", cd: 10, weapon: "staff", a: "#5a3ab8", b: "#7ae8ff", glow: "#9af2ff" },
  { id: "ossian", name: "Ossian", title: "Bone Corsair", blurb: "Cannon barrage from his ghost ship", price: 8500, hp: 1, speed: 1, dmg: 1.1, size: 1, special: "barrage", specialName: "Cannon Barrage", cd: 11, weapon: "flintlock", a: "#2a2e3a", b: "#ece6d6", glow: "#7affb0" },
  { id: "kodiak", name: "Kodiak", title: "Bear Berserker", blurb: "Spins in a whirlwind of axes", price: 11000, hp: 1.3, speed: 0.95, dmg: 1.12, size: 1.15, special: "whirl", specialName: "Whirlwind", cd: 8, weapon: "axe", a: "#7a5032", b: "#c8c8d0", glow: "#ffcf3a" },
  { id: "lumen", name: "Lumen", title: "Sun Paladin", blurb: "Holy shield that heals", price: 14000, hp: 1.25, speed: 0.96, dmg: 1, size: 1.05, special: "aegis", specialName: "Sun Aegis", cd: 12, weapon: "mace", a: "#e8e4dc", b: "#ffcf3a", glow: "#fff2a0" },
  { id: "sable", name: "Sable", title: "Night Ninja", blurb: "Shadow clones strike with her", price: 18000, hp: 0.9, speed: 1.15, dmg: 1.15, size: 0.92, special: "clones", specialName: "Shadow Clones", cd: 10, weapon: "katana", a: "#1e1e2a", b: "#ff3a5a", glow: "#ff6a8a" },
  { id: "rook", name: "Rook", title: "Dwarf Gunner", blurb: "Lobs a volley of grenades", price: 23000, hp: 1.15, speed: 0.92, dmg: 1.12, size: 0.88, special: "grenades", specialName: "Grenade Volley", cd: 9, weapon: "blunderbuss", a: "#8a5a32", b: "#d8a84a", glow: "#ffb04a" },
  { id: "frostbeard", name: "Frostbeard", title: "Ice Jarl", blurb: "Freezes everything around him", price: 29000, hp: 1.35, speed: 0.92, dmg: 1.08, size: 1.18, special: "freeze", specialName: "Frost Ring", cd: 11, weapon: "cleaver", a: "#5a8ab8", b: "#e8f4ff", glow: "#9af2ff" },
  { id: "nyx", name: "Nyx", title: "Void Reaper", blurb: "Opens a rift that drags enemies in", price: 36000, hp: 1.05, speed: 1.05, dmg: 1.25, size: 1, special: "rift", specialName: "Void Rift", cd: 12, weapon: "scythe", a: "#2a1a3a", b: "#b04aff", glow: "#d08aff" },
];

export type WeaponId = "broadsword" | "daggers" | "hammer" | "spear" | "axe" | "mace" | "katana" | "cleaver" | "scythe" | "staff" | "flintlock" | "blunderbuss" | "crossbow" | "longbow" | "firewand" | "cannon";
export type WeaponKind = "melee" | "bolt" | "shot" | "magic" | "fire" | "cannon";
export interface Weapon {
  id: WeaponId; name: string; blurb: string; price: number; kind: WeaponKind;
  /** damage per hit, attacks per second, reach (melee) or range, arc (melee, radians), bullets per shot, spread, projectile speed, pierce, splash */
  dmg: number; rate: number; range: number; arc: number; pellets: number; spread: number; speed: number; pierce: number; splash: number;
  color: string;
}
export const WEAPONS: Weapon[] = [
  { id: "broadsword", name: "Emberbrand", blurb: "A broad blade, wide sweeping cuts", price: 0, kind: "melee", dmg: 46, rate: 2.2, range: 2.6, arc: 2.0, pellets: 1, spread: 0, speed: 0, pierce: 0, splash: 0, color: "#ffb04a" },
  { id: "daggers", name: "Twin Fangs", blurb: "Two daggers, very fast", price: 900, kind: "melee", dmg: 26, rate: 4.6, range: 2.0, arc: 1.6, pellets: 1, spread: 0, speed: 0, pierce: 0, splash: 0, color: "#ffd27a" },
  { id: "hammer", name: "Quakemaul", blurb: "Slow, crushing, knocks them flying", price: 2000, kind: "melee", dmg: 105, rate: 1.1, range: 2.8, arc: 2.2, pellets: 1, spread: 0, speed: 0, pierce: 0, splash: 1.6, color: "#7affc8" },
  { id: "spear", name: "Wyrmlance", blurb: "Long reach, narrow thrust", price: 3200, kind: "melee", dmg: 58, rate: 2.0, range: 3.8, arc: 0.7, pellets: 1, spread: 0, speed: 0, pierce: 0, splash: 0, color: "#b6ff5a" },
  { id: "axe", name: "Bearclaw Axes", blurb: "Twin axes, hit all around", price: 5000, kind: "melee", dmg: 52, rate: 2.4, range: 2.5, arc: 3.4, pellets: 1, spread: 0, speed: 0, pierce: 0, splash: 0, color: "#ffcf3a" },
  { id: "mace", name: "Dawnbreaker", blurb: "A holy mace with a burst of light", price: 7500, kind: "melee", dmg: 80, rate: 1.6, range: 2.7, arc: 2.1, pellets: 1, spread: 0, speed: 0, pierce: 0, splash: 1.2, color: "#fff2a0" },
  { id: "katana", name: "Nightedge", blurb: "Lightning-fast long cuts", price: 10500, kind: "melee", dmg: 62, rate: 2.8, range: 3.0, arc: 2.3, pellets: 1, spread: 0, speed: 0, pierce: 0, splash: 0, color: "#ff6a8a" },
  { id: "cleaver", name: "Glacier Cleaver", blurb: "Huge cleaver that chills on hit", price: 14000, kind: "melee", dmg: 120, rate: 1.3, range: 3.1, arc: 2.6, pellets: 1, spread: 0, speed: 0, pierce: 0, splash: 0, color: "#9af2ff" },
  { id: "scythe", name: "Void Scythe", blurb: "The widest, deadliest sweep", price: 19000, kind: "melee", dmg: 110, rate: 1.7, range: 3.4, arc: 3.0, pellets: 1, spread: 0, speed: 0, pierce: 0, splash: 0, color: "#d08aff" },
  { id: "flintlock", name: "Corsair Flintlock", blurb: "Quick pistol shots", price: 1500, kind: "shot", dmg: 34, rate: 3.6, range: 15, arc: 0, pellets: 1, spread: 0.04, speed: 32, pierce: 0, splash: 0, color: "#ffe27a" },
  { id: "crossbow", name: "Hunter's Crossbow", blurb: "Bolts that go through two foes", price: 3800, kind: "bolt", dmg: 58, rate: 2.2, range: 18, arc: 0, pellets: 1, spread: 0.02, speed: 36, pierce: 2, splash: 0, color: "#e8e0cc" },
  { id: "blunderbuss", name: "Thunder Blunderbuss", blurb: "Seven pellets at close range", price: 6500, kind: "shot", dmg: 22, rate: 1.5, range: 10, arc: 0, pellets: 7, spread: 0.32, speed: 28, pierce: 0, splash: 0, color: "#ffb04a" },
  { id: "staff", name: "Stormcaller Staff", blurb: "Seeking magic bolts", price: 9000, kind: "magic", dmg: 48, rate: 3.0, range: 16, arc: 0, pellets: 1, spread: 0, speed: 20, pierce: 0, splash: 0, color: "#9af2ff" },
  { id: "longbow", name: "Elven Longbow", blurb: "Long range arrows through a line", price: 12500, kind: "bolt", dmg: 95, rate: 1.4, range: 24, arc: 0, pellets: 1, spread: 0, speed: 44, pierce: 5, splash: 0, color: "#b6ff5a" },
  { id: "firewand", name: "Phoenix Wand", blurb: "Fireballs that burst and burn", price: 17000, kind: "fire", dmg: 70, rate: 2.2, range: 15, arc: 0, pellets: 1, spread: 0, speed: 18, pierce: 0, splash: 2.4, color: "#ff7a1a" },
  { id: "cannon", name: "Siege Hand-Cannon", blurb: "Cannonballs that blow up crowds", price: 24000, kind: "cannon", dmg: 160, rate: 0.9, range: 17, arc: 0, pellets: 1, spread: 0, speed: 22, pierce: 0, splash: 3.4, color: "#c8c8d0" },
];

export type BombId = "firebomb" | "frostbomb" | "thunder" | "poison" | "cluster" | "holy";
export interface Bomb { id: BombId; name: string; blurb: string; price: number; dmg: number; radius: number; color: string }
export const BOMBS: Bomb[] = [
  { id: "firebomb", name: "Fire Bomb", blurb: "A burst of flame", price: 0, dmg: 220, radius: 3.6, color: "#ff7a1a" },
  { id: "frostbomb", name: "Frost Bomb", blurb: "Freezes everything near", price: 2200, dmg: 110, radius: 4.6, color: "#9af2ff" },
  { id: "thunder", name: "Thunder Orb", blurb: "Lightning strikes all around", price: 5000, dmg: 260, radius: 5, color: "#ffe27a" },
  { id: "poison", name: "Plague Flask", blurb: "A cloud that eats away at them", price: 8000, dmg: 420, radius: 4.2, color: "#7aff6a" },
  { id: "cluster", name: "Cluster Bomb", blurb: "Bursts into six small bombs", price: 12000, dmg: 160, radius: 2.8, color: "#ffb04a" },
  { id: "holy", name: "Sun Relic", blurb: "Holy light that heals you and burns them", price: 17000, dmg: 380, radius: 6, color: "#fff2a0" },
];

export type UpgradeId = "health" | "damage" | "speed" | "armor" | "special" | "lifesteal" | "magnet" | "bombs";
export const UPGRADES: { id: UpgradeId; name: string; blurb: string }[] = [
  { id: "health", name: "Vitality", blurb: "+12% health" },
  { id: "damage", name: "Might", blurb: "+10% damage" },
  { id: "speed", name: "Swiftness", blurb: "+4% speed and attack speed" },
  { id: "armor", name: "Armor", blurb: "-5% damage taken" },
  { id: "special", name: "Mastery", blurb: "Special power ready 6% sooner, hits harder" },
  { id: "lifesteal", name: "Bloodthirst", blurb: "Heal a little on every hit" },
  { id: "magnet", name: "Gold magnet", blurb: "Pulls gold from further" },
  { id: "bombs", name: "Bomb belt", blurb: "+1 bomb you can carry" },
];
export const MAX_UP = 10;
export const upCost = (lv: number) => Math.round(260 * Math.pow(1.6, lv));
export const bombCap = (lv: number) => 3 + lv;
export const magnetR = (lv: number) => 3 + lv * 0.6;
export const hpOf = (c: Champ, lv: number) => Math.round(420 * c.hp * (1 + lv * 0.12));
export const champOf = (id: string) => CHAMPS.find((c) => c.id === id) ?? CHAMPS[0];
export const weaponOf = (id: string) => WEAPONS.find((w) => w.id === id) ?? WEAPONS[0];
export const bombOf = (id: string) => BOMBS.find((b) => b.id === id) ?? BOMBS[0];
