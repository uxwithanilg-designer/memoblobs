// Grinjack's gear: eight light guns (each burns battery charge), six kinds of bomb (they recharge), the power-ups you
// find on the floor and the upgrades coins buy.
export type GunId = "flash" | "strobe" | "beam" | "prism" | "arc" | "flare" | "laser" | "sun";
export type BombId = "flashbang" | "glow" | "decoy" | "freeze" | "ward" | "nova";
export type PowerId = "sprint" | "ghost" | "radar" | "shield" | "magnet" | "double" | "stop";
export type UpgradeId = "legs" | "lungs" | "battery" | "armor" | "light" | "magnet" | "luck" | "ears";

export interface Gun {
  id: GunId; name: string; price: number; color: string; desc: string;
  dmg: number; rate: number; cost: number; range: number; pellets: number; spread: number; pierce: boolean; splash: number; chain: number; beam: boolean; stun: number; sfx: string;
}
export const GUNS: readonly Gun[] = [
  { id: "flash", name: "Flash Pistol", price: 0, color: "#FFE9A8", desc: "A trusty light pistol. Stings, stuns, never jams.", dmg: 16, rate: 0.26, cost: 0.8, range: 26, pellets: 1, spread: 0.01, pierce: false, splash: 0, chain: 0, beam: false, stun: 9, sfx: "flash" },
  { id: "strobe", name: "Strobe SMG", price: 1400, color: "#7AF0FF", desc: "Fast blinking bolts that shred hounds and moths.", dmg: 8, rate: 0.075, cost: 0.45, range: 22, pellets: 1, spread: 0.035, pierce: false, splash: 0, chain: 0, beam: false, stun: 5, sfx: "strobe" },
  { id: "beam", name: "Beam Rifle", price: 2600, color: "#B8FF6A", desc: "A long white beam that goes through everything in a row.", dmg: 58, rate: 0.7, cost: 2.6, range: 40, pellets: 1, spread: 0, pierce: true, splash: 0, chain: 0, beam: false, stun: 26, sfx: "beam" },
  { id: "prism", name: "Prism Shotgun", price: 3800, color: "#FF9AE6", desc: "Splits light into seven rainbow pellets. Up close it's brutal.", dmg: 10, rate: 0.72, cost: 2.2, range: 15, pellets: 7, spread: 0.12, pierce: false, splash: 0, chain: 0, beam: false, stun: 6, sfx: "prism" },
  { id: "arc", name: "Arc Lantern", price: 5200, color: "#8A9AFF", desc: "Lightning that leaps from one creature to the next.", dmg: 24, rate: 0.36, cost: 1.4, range: 20, pellets: 1, spread: 0, pierce: false, splash: 0, chain: 3, beam: false, stun: 12, sfx: "arc" },
  { id: "flare", name: "Flare Launcher", price: 6800, color: "#FF8A3A", desc: "Lobs bursting flares that blow up a whole pack.", dmg: 70, rate: 0.95, cost: 3.2, range: 30, pellets: 1, spread: 0, pierce: false, splash: 3.6, chain: 0, beam: false, stun: 30, sfx: "flare" },
  { id: "laser", name: "Laser Torch", price: 8600, color: "#FF4A6A", desc: "A steady laser you sweep across them. Thirsty.", dmg: 7, rate: 0.05, cost: 0.55, range: 28, pellets: 1, spread: 0, pierce: false, splash: 0, chain: 0, beam: true, stun: 3, sfx: "laser" },
  { id: "sun", name: "Sun Cannon", price: 11500, color: "#FFD23A", desc: "A slow ball of daylight that wipes out a room.", dmg: 170, rate: 1.4, cost: 6, range: 34, pellets: 1, spread: 0, pierce: false, splash: 5.5, chain: 0, beam: false, stun: 60, sfx: "sun" },
];
export const gunOf = (id: GunId) => GUNS.find((g) => g.id === id) ?? GUNS[0];

export interface Bomb { id: BombId; name: string; price: number; color: string; desc: string; recharge: number; radius: number }
export const BOMBS: readonly Bomb[] = [
  { id: "flashbang", name: "Flashbang", price: 0, color: "#FFF3B0", desc: "A blinding pop: everything nearby, Grinjack too, is stunned.", recharge: 22, radius: 10 },
  { id: "glow", name: "Glow Grenade", price: 0, color: "#7CFF8A", desc: "Bursts into green fire that burns creatures and lights the room.", recharge: 18, radius: 5.5 },
  { id: "decoy", name: "Music Box", price: 1800, color: "#FF9AE6", desc: "Plays his song. Grinjack and the hounds go to it instead of you.", recharge: 30, radius: 14 },
  { id: "freeze", name: "Freeze Foam", price: 2900, color: "#7AD8FF", desc: "Sticky frost that freezes everything in a ring for a few seconds.", recharge: 24, radius: 6.5 },
  { id: "ward", name: "Ward Mine", price: 4200, color: "#B06AFF", desc: "Sits on the floor until something walks over it. Then: light.", recharge: 16, radius: 4.5 },
  { id: "nova", name: "Light Nova", price: 7600, color: "#FFD23A", desc: "A sunrise in a can. Clears the room and stuns the boss.", recharge: 55, radius: 15 },
];
export const bombOf = (id: BombId) => BOMBS.find((b) => b.id === id) ?? BOMBS[0];
export const bombMax = (lv: number) => 2 + Math.floor(lv / 3);

export const POWERS: readonly PowerId[] = ["sprint", "ghost", "radar", "shield", "magnet", "double", "stop"];
export const POWER_NAME: Record<PowerId, string> = { sprint: "Rocket Shoes", ghost: "Ghost Mode", radar: "Radar", shield: "Shield", magnet: "Magnet", double: "Double Coins", stop: "Time Stop" };
export const POWER_COLOR: Record<PowerId, string> = { sprint: "#FF8A3A", ghost: "#C8D8FF", radar: "#2AF0FF", shield: "#7CFF8A", magnet: "#FF4D6D", double: "#FFD23A", stop: "#B06AFF" };
export const POWER_SECS: Record<PowerId, number> = { sprint: 16, ghost: 11, radar: 22, shield: 16, magnet: 18, double: 22, stop: 6 };

export interface Upgrade { id: UpgradeId; name: string; desc: string; color: string }
export const UPGRADES: readonly Upgrade[] = [
  { id: "legs", name: "Fast Legs", desc: "Walk and run faster", color: "#FF8A3A" },
  { id: "lungs", name: "Big Lungs", desc: "Sprint for longer", color: "#7AD8FF" },
  { id: "battery", name: "Battery Pack", desc: "Guns use less charge", color: "#FFE14A" },
  { id: "armor", name: "Padded Coat", desc: "Take less damage", color: "#7CFF8A" },
  { id: "light", name: "Brighter Bulbs", desc: "Light guns hit harder", color: "#FFF3B0" },
  { id: "magnet", name: "Coin Magnet", desc: "Pick things up from further away", color: "#FF4D6D" },
  { id: "luck", name: "Lucky Charm", desc: "More drops from creatures", color: "#B06AFF" },
  { id: "ears", name: "Sharp Ears", desc: "Hear Grinjack sooner on the map", color: "#2AF0FF" },
];
export const MAX_UP = 10;
export const upCost = (lv: number) => Math.round(250 * Math.pow(1.55, lv));
