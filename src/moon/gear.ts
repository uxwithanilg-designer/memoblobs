// Moonblade Ninja — the six ninjas of the Moonblade clan (each rescued from the Ashen Shogun along the way, or recruited
// with coins sooner), their weapons and their one big move, and the Dojo's training upgrades.
import type { Look } from "./rig";

export type HeroId = "kaito" | "aya" | "haru" | "ren" | "yuki" | "kage";
export type SkillId = "crescent" | "whirl" | "quake" | "inferno" | "frost" | "clone";
export interface Hero {
  id: HeroId; name: string; title: string; blurb: string; look: Look; scarf: string; skill: SkillId;
  speed: number; dmg: number; reach: number; hp: number; stars: number; unlockAt: number; price: number; color: string;
}
export const SKILLS: Record<SkillId, { name: string; icon: string; text: string }> = {
  crescent: { name: "Crescent Moon", icon: "🌙", text: "A giant moon-blade wave that cuts through every foe in its path." },
  whirl: { name: "Whirlwind", icon: "🌀", text: "Twin kama spin around you for three seconds, shredding all nearby." },
  quake: { name: "Earth Splitter", icon: "🪨", text: "Slam the naginata down: shockwaves race out both ways." },
  inferno: { name: "Inferno Dash", icon: "🔥", text: "A burning dash that scorches everything you pass, leaving fire behind." },
  frost: { name: "Frost Fan", icon: "❄️", text: "A fan of nine ice kunai that freeze foes solid." },
  clone: { name: "Shadow Clones", icon: "👥", text: "Two shadow clones fight beside you, copying every strike." },
};
export const HEROES: Hero[] = [
  { id: "kaito", name: "Kaito", title: "The Moonblade", blurb: "Last heir of the Moonblade clan. Balanced, fast and fearless.", scarf: "#e0324b", skill: "crescent", speed: 1, dmg: 1, reach: 0, hp: 0, stars: 0, unlockAt: 1, price: 0, color: "#5ab8ff",
    look: { scale: 1, skin: "#f0c8a0", suit: "#2a3566", suit2: "#1a1f3a", accent: "#e0324b", trim: "#c8a86a", eye: "#9fe8ff", head: "hood", body: "slim", weapon: "katana", blade: "#dff4ff" } },
  { id: "aya", name: "Aya", title: "Swiftwind Kunoichi", blurb: "The quickest blades in the clan: twin kama and a double-time dash.", scarf: "#ffc53a", skill: "whirl", speed: 1.12, dmg: 0.9, reach: -2, hp: 0, stars: 2, unlockAt: 6, price: 1800, color: "#3ae8c8",
    look: { scale: 1, skin: "#f2cca8", suit: "#1f6f6b", suit2: "#123a3a", accent: "#ffc53a", trim: "#c8a86a", eye: "#ffe08a", head: "pony", hair: "#2a1a2a", body: "slim", weapon: "kama", twin: true, blade: "#e8f0ff" } },
  { id: "haru", name: "Haru", title: "Ironleaf Ronin", blurb: "A wandering ronin with a long naginata: the widest reach of all.", scarf: "#e8742a", skill: "quake", speed: 0.94, dmg: 1.15, reach: 8, hp: 1, stars: -2, unlockAt: 16, price: 3500, color: "#c8d85a",
    look: { scale: 1, skin: "#e8bc94", suit: "#5a6a3a", suit2: "#2e3622", accent: "#c8642a", trim: "#d8b46a", eye: "#ffd27a", head: "kasa", body: "robe", weapon: "naginata", blade: "#e8eef4" } },
  { id: "ren", name: "Ren", title: "Emberfist", blurb: "Hot-headed and hard-hitting: a nodachi as long as he is tall.", scarf: "#ff8a1a", skill: "inferno", speed: 0.98, dmg: 1.3, reach: 6, hp: 0, stars: -1, unlockAt: 31, price: 6000, color: "#ff7a3a",
    look: { scale: 1, skin: "#e8b890", suit: "#8a2a1e", suit2: "#3a1410", accent: "#ffb02a", trim: "#c8a86a", eye: "#ffcf5a", head: "band", hair: "#1a0a0a", body: "slim", weapon: "nodachi", blade: "#ffe8d0" } },
  { id: "yuki", name: "Yuki", title: "Frostveil", blurb: "The clan's sharpshooter: throws two kunai at once and carries more.", scarf: "#5ab8ff", skill: "frost", speed: 1.05, dmg: 0.95, reach: -3, hp: 0, stars: 6, unlockAt: 51, price: 9000, color: "#a8e8ff",
    look: { scale: 1, skin: "#f6dcc4", suit: "#e8eef8", suit2: "#8aa0c8", accent: "#5ab8ff", trim: "#c8d8f0", eye: "#5af0ff", head: "hood", body: "slim", weapon: "kunai", twin: true, blade: "#e8f8ff" } },
  { id: "kage", name: "Kage", title: "The Living Shadow", blurb: "A ninja made of night. Strikes twice from every shadow.", scarf: "#9a4aff", skill: "clone", speed: 1.06, dmg: 1.1, reach: 2, hp: 1, stars: 2, unlockAt: 81, price: 14000, color: "#c87aff",
    look: { scale: 1, skin: "#3a3044", suit: "#18141f", suit2: "#0c0a12", accent: "#9a4aff", trim: "#5a4a7a", eye: "#c87aff", head: "hood", body: "slim", weapon: "katana", blade: "#c8a0ff" } },
];
export const heroOf = (id: string) => HEROES.find((h) => h.id === id) ?? HEROES[0];

export type UpgradeId = "hp" | "blade" | "pouch" | "dash" | "focus" | "magnet" | "will";
export const UPGRADES: { id: UpgradeId; name: string; icon: string; text: string; max: number; base: number }[] = [
  { id: "hp", name: "Spirit Heart", icon: "❤️", text: "+1 heart", max: 5, base: 450 },
  { id: "blade", name: "Blade Mastery", icon: "🗡️", text: "+15% blade damage", max: 8, base: 300 },
  { id: "pouch", name: "Shuriken Pouch", icon: "✴️", text: "+3 shuriken", max: 5, base: 260 },
  { id: "dash", name: "Shadow Step", icon: "💨", text: "Faster dash cooldown", max: 4, base: 380 },
  { id: "focus", name: "Moon Focus", icon: "🌙", text: "Special charges 15% faster", max: 5, base: 420 },
  { id: "magnet", name: "Coin Magnet", icon: "🧲", text: "Pull coins from further away", max: 4, base: 220 },
  { id: "will", name: "Iron Will", icon: "🛡️", text: "8% chance to shrug off a hit", max: 3, base: 700 },
];
export type Levels = Record<UpgradeId, number>;
export const NO_LEVELS: Levels = { hp: 0, blade: 0, pouch: 0, dash: 0, focus: 0, magnet: 0, will: 0 };
export const upgradeCost = (id: UpgradeId, lv: number) => Math.round(UPGRADES.find((u) => u.id === id)!.base * Math.pow(lv + 1, 1.45));
