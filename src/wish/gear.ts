// Everything you can own in Wishwater Isles: ten blasters, six bombs, the wardrobe (skin tones, outfits and hats for your
// islander), eight upgrades with eight levels each, and the eight power-ups that pop out of crates and raccoons.
export type GunId = "popper" | "twin" | "seed" | "starfish" | "coconut" | "firework" | "zap" | "beam" | "mortar" | "comet";
export interface Gun { id: GunId; name: string; blurb: string; price: number; dmg: number; rate: number; range: number; speed: number; pellets: number; spread: number; splash: number; pierce: number; home: boolean; chain: number; lob: boolean; color: string; color2: string; size: number; snd: string }
const G = (id: GunId, name: string, blurb: string, price: number, o: Partial<Gun>): Gun => ({ id, name, blurb, price, dmg: 10, rate: 5, range: 17, speed: 34, pellets: 1, spread: 0, splash: 0, pierce: 0, home: false, chain: 0, lob: false, color: "#5AD8FF", color2: "#FFFFFF", size: 0.32, snd: "pop", ...o });
export const GUNS: Gun[] = [
  G("popper", "Splash Popper", "A trusty water blaster: quick bubbly shots", 0, { dmg: 10, rate: 6, color: "#5AD8FF", color2: "#E8FBFF", snd: "pop" }),
  G("twin", "Twin Bubbler", "Two streams of bubbles side by side", 600, { dmg: 8, rate: 6.5, pellets: 2, color: "#8AF2FF", color2: "#FF9AD0", snd: "bubble" }),
  G("seed", "Seed Gatling", "Spins up and sprays seeds like rain", 1500, { dmg: 6, rate: 14, spread: 0.08, speed: 40, size: 0.22, color: "#9AE05A", color2: "#5A8A2A", snd: "seed" }),
  G("starfish", "Starfish Scatter", "Five spinning starfish in a wide fan", 2600, { dmg: 9, rate: 2.4, pellets: 5, spread: 0.32, range: 13, color: "#FF8A5A", color2: "#FFD0A0", snd: "scatter" }),
  G("coconut", "Coconut Cannon", "Heavy coconuts that burst on impact", 4000, { dmg: 45, rate: 1.4, splash: 3.2, speed: 26, size: 0.5, color: "#A8784A", color2: "#F2E2C8", snd: "cannon" }),
  G("firework", "Firework Launcher", "Homing rockets that pop into sparks", 6500, { dmg: 28, rate: 2.2, splash: 2.6, home: true, speed: 24, color: "#FF5AC8", color2: "#FFE07A", snd: "rocket" }),
  G("zap", "Zap Conch", "A shell that throws lightning from foe to foe", 9000, { dmg: 16, rate: 4, chain: 3, speed: 60, color: "#B8A0FF", color2: "#FFFFFF", snd: "zap" }),
  G("beam", "Rainbow Beam", "A bolt of rainbow that pierces a whole line", 12500, { dmg: 30, rate: 2.6, pierce: 6, speed: 80, range: 26, size: 0.28, color: "#FFE07A", color2: "#7AF2FF", snd: "beam" }),
  G("mortar", "Pineapple Mortar", "Lobs pineapples over walls and shields", 16000, { dmg: 60, rate: 1.0, splash: 4.5, lob: true, speed: 18, range: 22, size: 0.55, color: "#FFC23A", color2: "#4AA83A", snd: "mortar" }),
  G("comet", "Comet Caster", "Homing comets that burst in starlight", 22000, { dmg: 22, rate: 5, splash: 2.2, home: true, speed: 32, color: "#7AF2D8", color2: "#FFF6B0", snd: "comet" }),
];
export const gunOf = (id: GunId) => GUNS.find((g) => g.id === id) ?? GUNS[0];

export type BombId = "coco" | "jelly" | "cluster" | "frost" | "thunder" | "nova";
export interface BombDef { id: BombId; name: string; blurb: string; price: number; dmg: number; radius: number; color: string; slow?: number; freeze?: number; stun?: number; cluster?: number }
export const BOMBS: BombDef[] = [
  { id: "coco", name: "Coconut Bomb", blurb: "A classic: one big bang", price: 0, dmg: 80, radius: 5.5, color: "#FF8A3A" },
  { id: "jelly", name: "Jelly Bomb", blurb: "Splats sticky jelly that slows the Gang", price: 1200, dmg: 55, radius: 6.5, color: "#FF5AB0", slow: 5 },
  { id: "cluster", name: "Firework Cluster", blurb: "Bursts into five bouncing fireworks", price: 3200, dmg: 60, radius: 4, color: "#FFE03A", cluster: 5 },
  { id: "frost", name: "Frost Bomb", blurb: "Freezes everything in a wide ring", price: 5600, dmg: 40, radius: 7.5, color: "#8AE8FF", freeze: 4 },
  { id: "thunder", name: "Thunder Bomb", blurb: "A crack of lightning that stuns", price: 9500, dmg: 130, radius: 8, color: "#B08AFF", stun: 2.5 },
  { id: "nova", name: "Wish Nova", blurb: "A burst of wishing light that clears the field", price: 15000, dmg: 280, radius: 12, color: "#7AFFD8" },
];
export const bombOf = (id: BombId) => BOMBS.find((b) => b.id === id) ?? BOMBS[0];

export type PowerId = "speed" | "shield" | "magnet" | "rapid" | "giant" | "spring" | "double" | "buddy";
export const POWERS: PowerId[] = ["speed", "shield", "magnet", "rapid", "giant", "spring", "double", "buddy"];
export const POWER_SECS: Record<PowerId, number> = { speed: 12, shield: 10, magnet: 14, rapid: 10, giant: 10, spring: 14, double: 14, buddy: 16 };
export const POWER_COLOR: Record<PowerId, string> = { speed: "#5AFF8A", shield: "#5AD8FF", magnet: "#B06AFF", rapid: "#FF5A8A", giant: "#FF9A2A", spring: "#FFE03A", double: "#FFC23A", buddy: "#7AF2D8" };
export const POWER_NAME: Record<PowerId, string> = { speed: "Sprint sneakers", shield: "Bubble shield", magnet: "Coin magnet", rapid: "Rapid fire", giant: "Giant mode", spring: "Spring boots", double: "Double coins", buddy: "Buddy bird" };

export type SkinId = "peach" | "honey" | "cocoa" | "mint" | "lilac" | "sky" | "rose" | "gold";
export interface Skin { id: SkinId; name: string; color: string; price: number }
export const SKINS: Skin[] = [
  { id: "peach", name: "Peach", color: "#FFC9A0", price: 0 }, { id: "honey", name: "Honey", color: "#E8A86A", price: 0 }, { id: "cocoa", name: "Cocoa", color: "#9A6A4A", price: 0 },
  { id: "mint", name: "Mint", color: "#9AF2C8", price: 400 }, { id: "lilac", name: "Lilac", color: "#C8B0FF", price: 400 }, { id: "sky", name: "Sky", color: "#9AD8FF", price: 400 },
  { id: "rose", name: "Rose", color: "#FFA8C8", price: 800 }, { id: "gold", name: "Gold", color: "#FFD86A", price: 3000 },
];
export type OutfitId = "tee" | "sailor" | "explorer" | "hoodie" | "lifeguard" | "pirate" | "ninja" | "astro" | "royal" | "raincoat";
export interface Outfit { id: OutfitId; name: string; top: string; bottom: string; trim: string; price: number; pack: "none" | "bag" | "tank" | "cape" | "jet" }
export const OUTFITS: Outfit[] = [
  { id: "tee", name: "Sunny Tee", top: "#FFD23A", bottom: "#3A8AD8", trim: "#FFFFFF", price: 0, pack: "bag" },
  { id: "sailor", name: "Sailor Stripes", top: "#FFFFFF", bottom: "#2A4A8A", trim: "#E83A4A", price: 500, pack: "none" },
  { id: "explorer", name: "Island Explorer", top: "#C8A86A", bottom: "#6A5A3A", trim: "#3A8A5A", price: 900, pack: "bag" },
  { id: "hoodie", name: "Cosy Hoodie", top: "#FF6AA8", bottom: "#3A3A5A", trim: "#FFE0EE", price: 1200, pack: "none" },
  { id: "lifeguard", name: "Lifeguard", top: "#E83A3A", bottom: "#FFD23A", trim: "#FFFFFF", price: 1600, pack: "tank" },
  { id: "pirate", name: "Pirate Coat", top: "#8A2A3A", bottom: "#2A2A3A", trim: "#FFD23A", price: 2600, pack: "none" },
  { id: "ninja", name: "Shadow Ninja", top: "#2A2A3A", bottom: "#1A1A28", trim: "#E83A4A", price: 3600, pack: "cape" },
  { id: "astro", name: "Astro Suit", top: "#F2F4FF", bottom: "#C8D0E8", trim: "#5AB0FF", price: 5000, pack: "jet" },
  { id: "royal", name: "Royal Robe", top: "#7A3AC8", bottom: "#5A2A9A", trim: "#FFD23A", price: 7500, pack: "cape" },
  { id: "raincoat", name: "Rainy Day", top: "#FFE03A", bottom: "#3A6AC8", trim: "#2A2A3A", price: 1000, pack: "none" },
];
export type HatId = "sprout" | "straw" | "cap" | "bandana" | "flowers" | "pirate" | "viking" | "bunny" | "propeller" | "chef" | "crown" | "astro";
export interface Hat { id: HatId; name: string; price: number; color: string }
export const HATS: Hat[] = [
  { id: "sprout", name: "Lucky Sprout", price: 0, color: "#6AD84A" }, { id: "straw", name: "Straw Hat", price: 300, color: "#F2D27A" }, { id: "cap", name: "Sport Cap", price: 400, color: "#3A8AD8" },
  { id: "bandana", name: "Bandana", price: 500, color: "#E83A4A" }, { id: "flowers", name: "Flower Crown", price: 800, color: "#FF8AB8" }, { id: "pirate", name: "Pirate Hat", price: 1400, color: "#2A2A3A" },
  { id: "viking", name: "Viking Helmet", price: 2000, color: "#A8B0B8" }, { id: "bunny", name: "Bunny Ears", price: 1600, color: "#FFFFFF" }, { id: "propeller", name: "Propeller Cap", price: 2400, color: "#FF5A5A" },
  { id: "chef", name: "Chef Hat", price: 1800, color: "#FFFFFF" }, { id: "crown", name: "Golden Crown", price: 6000, color: "#FFD23A" }, { id: "astro", name: "Astro Helmet", price: 5200, color: "#E8F0FF" },
];
export const skinOf = (id: SkinId) => SKINS.find((s) => s.id === id) ?? SKINS[0];
export const outfitOf = (id: OutfitId) => OUTFITS.find((s) => s.id === id) ?? OUTFITS[0];
export const hatOf = (id: HatId) => HATS.find((s) => s.id === id) ?? HATS[0];

export type UpgradeId = "hearts" | "power" | "speed" | "magnet" | "bombs" | "coins" | "armor" | "jump";
export const UPGRADES: { id: UpgradeId; name: string; blurb: string }[] = [
  { id: "hearts", name: "Big Heart", blurb: "+15 health per level" }, { id: "power", name: "Blaster Power", blurb: "+12% damage per level" },
  { id: "speed", name: "Quick Feet", blurb: "Run faster" }, { id: "magnet", name: "Pocket Magnet", blurb: "Pick up coins from further away" },
  { id: "bombs", name: "Bomb Belt", blurb: "Carry one more bomb per level" }, { id: "coins", name: "Lucky Shell", blurb: "+10% coins per level" },
  { id: "armor", name: "Coconut Armour", blurb: "Take less damage" }, { id: "jump", name: "Bouncy Boots", blurb: "Jump higher" },
];
export const MAX_UP = 8;
export const upCost = (lv: number) => Math.round((220 * Math.pow(1.68, lv)) / 10) * 10;
export const bombCap = (lv: number) => 4 + lv;
export const maxHp = (lv: number) => 100 + lv * 15;
