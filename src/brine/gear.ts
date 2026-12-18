// A corsair's kit: the ships you can buy (each with its own hull, sails and guns a side), the shot your broadsides load,
// the special weapons on the SPECIAL button, timed powers from floating bottles, and the upgrades bought with gold.
// Prices climb so a long voyage always has a goal.

export type HullId = "sloop" | "cutter" | "brigantine" | "frigate" | "galleon" | "corvette" | "phantom" | "wyrm";
export type ShotId = "iron" | "chain" | "grape" | "fire" | "frost" | "bomb" | "thunder" | "star";
export type SpecialId = "keg" | "barrels" | "mortar" | "chainstorm" | "thunder" | "whirl";
export type PowerId = "wind" | "iron" | "rapid" | "magnet" | "double" | "frenzy" | "repair";
export type UpgradeId = "cannons" | "hullplate" | "sails" | "reload" | "range" | "crew" | "greed" | "rudder";

export interface Hull { id: HullId; name: string; price: number; desc: string; hp: number; speed: number; turn: number; guns: number; len: number; masts: number; hull: string; trim: string; sail: string; sail2: string; glow?: string }
export interface Shot { id: ShotId; name: string; price: number; color: string; desc: string; dmg: number; reload: number; splash: number; slow: number; burn: number; pellets: number; chain: number; sfx: string }
export interface Special { id: SpecialId; name: string; price: number; color: string; desc: string; dmg: number; radius: number; recharge: number; sfx: string }
export interface Power { id: PowerId; name: string; color: string; secs: number; desc: string }
export interface Upgrade { id: UpgradeId; name: string; desc: string; max: number; base: number }

export const HULLS: readonly Hull[] = [
  { id: "sloop", name: "Saltwhisker Sloop", price: 0, desc: "A quick little sloop with two guns a side.", hp: 420, speed: 15, turn: 1.15, guns: 2, len: 11, masts: 1, hull: "#8a5530", trim: "#f2c45a", sail: "#f6efe2", sail2: "#2a8ad8" },
  { id: "cutter", name: "Gullwing Cutter", price: 1400, desc: "Faster, nimbler, three guns a side.", hp: 520, speed: 16.5, turn: 1.25, guns: 3, len: 12, masts: 1, hull: "#3a6a8a", trim: "#f4f4f4", sail: "#ffffff", sail2: "#ff7a3a" },
  { id: "brigantine", name: "Seahound Brigantine", price: 3200, desc: "Two masts and four guns a side.", hp: 760, speed: 15, turn: 1.0, guns: 4, len: 14, masts: 2, hull: "#6a3a26", trim: "#e8b84a", sail: "#f4ead8", sail2: "#d8342a" },
  { id: "frigate", name: "Tidecaller Frigate", price: 6200, desc: "Three masts, five guns a side, a stout hull.", hp: 1050, speed: 14.5, turn: 0.85, guns: 5, len: 17, masts: 3, hull: "#2a3a5a", trim: "#d8c890", sail: "#f2f0ea", sail2: "#2a5ab8" },
  { id: "galleon", name: "Goldmaw Galleon", price: 10500, desc: "A floating fortress: six guns a side and a castle stern.", hp: 1500, speed: 13, turn: 0.7, guns: 6, len: 20, masts: 3, hull: "#5a2a2a", trim: "#ffd23a", sail: "#fff4dc", sail2: "#a82a5a" },
  { id: "corvette", name: "Stormrider Corvette", price: 15000, desc: "Built for speed and storms, five guns a side.", hp: 1200, speed: 18, turn: 1.1, guns: 5, len: 16, masts: 2, hull: "#1e2a3a", trim: "#7ae8ff", sail: "#e8f4ff", sail2: "#1a6ae8", glow: "#7ae8ff" },
  { id: "phantom", name: "Phantom Tide", price: 21000, desc: "A ghost ship that shrugs off shot. Seven guns a side.", hp: 1900, speed: 15, turn: 0.9, guns: 7, len: 19, masts: 3, hull: "#1a2a28", trim: "#5affb0", sail: "#9ac8b8", sail2: "#2a6a5a", glow: "#5affb0" },
  { id: "wyrm", name: "Brinefire Wyrm", price: 30000, desc: "The dragon ship. Eight guns a side and a fire-breathing bow.", hp: 2400, speed: 16, turn: 0.95, guns: 8, len: 22, masts: 3, hull: "#2a0e0e", trim: "#ff8a2a", sail: "#3a1414", sail2: "#ff5a1a", glow: "#ff8a2a" },
];

export const SHOTS: readonly Shot[] = [
  { id: "iron", name: "Iron Round Shot", price: 0, color: "#3a3a40", desc: "Plain cannonballs. Reliable.", dmg: 26, reload: 2.2, splash: 1.6, slow: 0, burn: 0, pellets: 1, chain: 0, sfx: "cannon" },
  { id: "chain", name: "Chain Shot", price: 1200, color: "#7a7a88", desc: "Tears sails: ships it hits slow right down.", dmg: 22, reload: 2.1, splash: 1.8, slow: 0.5, burn: 0, pellets: 1, chain: 0, sfx: "cannon_chain" },
  { id: "grape", name: "Grapeshot", price: 2600, color: "#a8a8b0", desc: "A spray of small shot, deadly up close.", dmg: 11, reload: 1.9, splash: 1.0, slow: 0, burn: 0, pellets: 3, chain: 0, sfx: "cannon_grape" },
  { id: "fire", name: "Firebrand Shot", price: 4400, color: "#ff7a2a", desc: "Sets ships ablaze; they burn for seconds.", dmg: 24, reload: 2.2, splash: 2.2, slow: 0, burn: 6, pellets: 1, chain: 0, sfx: "cannon_fire" },
  { id: "frost", name: "Frostcore Shot", price: 6800, color: "#7ae8ff", desc: "Freezes the water around a ship and slows it.", dmg: 30, reload: 2.3, splash: 2.6, slow: 0.7, burn: 0, pellets: 1, chain: 0, sfx: "cannon_frost" },
  { id: "bomb", name: "Powder Bombs", price: 9500, color: "#2a2a2a", desc: "Exploding shells with a wide blast.", dmg: 44, reload: 2.6, splash: 4.4, slow: 0, burn: 0, pellets: 1, chain: 0, sfx: "cannon_bomb" },
  { id: "thunder", name: "Thunder Shot", price: 13500, color: "#ffe14a", desc: "Lightning jumps from the hit to nearby ships.", dmg: 34, reload: 2.2, splash: 2.0, slow: 0, burn: 0, pellets: 1, chain: 3, sfx: "cannon_thunder" },
  { id: "star", name: "Starfall Shot", price: 19000, color: "#ff8aff", desc: "Shot of fallen stars: huge damage, quick reload.", dmg: 52, reload: 1.7, splash: 3.2, slow: 0, burn: 3, pellets: 1, chain: 0, sfx: "cannon_star" },
];

export const SPECIALS: readonly Special[] = [
  { id: "keg", name: "Powder Kegs", price: 0, color: "#c8843a", desc: "Drops three kegs in your wake. Chasers go boom.", dmg: 160, radius: 7, recharge: 10, sfx: "keg" },
  { id: "barrels", name: "Fire Barrels", price: 1600, color: "#ff5a1a", desc: "Hurls a fan of burning barrels ahead.", dmg: 90, radius: 6, recharge: 12, sfx: "barrels" },
  { id: "mortar", name: "Mortar Barrage", price: 3600, color: "#8a8a8a", desc: "Six shells rain on the biggest group.", dmg: 130, radius: 6.5, recharge: 14, sfx: "mortar" },
  { id: "chainstorm", name: "Chain Storm", price: 6000, color: "#a8b8c8", desc: "Every gun fires chain at once; all near ships slow.", dmg: 70, radius: 40, recharge: 15, sfx: "chainstorm" },
  { id: "thunder", name: "Thunder Call", price: 9800, color: "#ffe14a", desc: "Lightning strikes every enemy ship near you.", dmg: 220, radius: 46, recharge: 18, sfx: "thunder" },
  { id: "whirl", name: "Maelstrom", price: 15000, color: "#3ac8e8", desc: "A whirlpool drags ships in and smashes them together.", dmg: 380, radius: 14, recharge: 22, sfx: "whirl" },
];

export const POWERS: readonly Power[] = [
  { id: "wind", name: "Tailwind", color: "#a8f0ff", secs: 12, desc: "Full sails: 40% faster" },
  { id: "iron", name: "Iron Hull", color: "#c8c8d8", secs: 10, desc: "Take no damage" },
  { id: "rapid", name: "Rapid Fire", color: "#ff7a3a", secs: 10, desc: "Guns reload twice as fast" },
  { id: "magnet", name: "Magnet", color: "#ffd23a", secs: 14, desc: "Gold and loot float to you" },
  { id: "double", name: "Double Gold", color: "#ffb84a", secs: 15, desc: "Twice the gold" },
  { id: "frenzy", name: "Broadside Frenzy", color: "#ff5a8a", secs: 8, desc: "Every gun fires on both sides" },
  { id: "repair", name: "Shipwright", color: "#7aff9a", secs: 8, desc: "Repairs the hull fast" },
];

export const UPGRADES: readonly Upgrade[] = [
  { id: "cannons", name: "Cannons", desc: "+12% shot damage per level", max: 10, base: 400 },
  { id: "hullplate", name: "Hull Plating", desc: "+15% hull strength per level", max: 10, base: 350 },
  { id: "sails", name: "Sails", desc: "+5% speed per level", max: 8, base: 450 },
  { id: "reload", name: "Gun Crews", desc: "Guns reload 7% faster per level", max: 8, base: 500 },
  { id: "range", name: "Long Guns", desc: "+6% cannon range per level", max: 8, base: 450 },
  { id: "crew", name: "Bigger Crew", desc: "Start each voyage with +1 crew level (more guns)", max: 6, base: 700 },
  { id: "greed", name: "Plunder", desc: "+10% gold per level", max: 8, base: 500 },
  { id: "rudder", name: "Rudder", desc: "+7% turning per level", max: 8, base: 400 },
];

export const upgradeCost = (u: Upgrade, lv: number) => Math.round(u.base * Math.pow(1.55, lv));
export const hullOf = (id: HullId) => HULLS.find((h) => h.id === id) ?? HULLS[0];
export const shotOf = (id: ShotId) => SHOTS.find((s) => s.id === id) ?? SHOTS[0];
export const specialOf = (id: SpecialId) => SPECIALS.find((s) => s.id === id) ?? SPECIALS[0];
export const powerOf = (id: PowerId) => POWERS.find((p) => p.id === id) ?? POWERS[0];
/** plunder collected in a voyage raises the crew level: every level adds a gun a side and some hull */
export const CREW_MAX = 8;
export const crewNeed = (lv: number) => Math.round(40 * Math.pow(1.45, lv));
