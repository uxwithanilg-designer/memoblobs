// Cliffhanger Coach: what you can buy with fares and coins — eight open-deck coaches (more seats, faster engines,
// steadier decks), eight roof turrets, six bombs, eight upgrades and the six power-ups that lie on the road.
export type CoachId = "sunny" | "safari" | "trolley" | "alpine" | "party" | "thunder" | "skyliner" | "nova";
export type CoachStyle = "deck" | "safari" | "trolley" | "alpine" | "party" | "armor" | "lux" | "hover";
export interface Coach {
  id: CoachId; name: string; blurb: string; price: number; rows: number; top: number; accel: number; grip: number; armor: number; handling: number;
  body: string; trim: string; stripe: string; deck: string; seat: string; style: CoachStyle; len: number;
}
export const COACHES: readonly Coach[] = [
  { id: "sunny", name: "Sunny Deck", blurb: "The classic open-top double-decker. Cheerful and dependable.", price: 0, rows: 4, top: 21, accel: 5.2, grip: 1, armor: 1, handling: 1, body: "#ff5a3a", trim: "#fff4e0", stripe: "#ffd23a", deck: "#e8dcc8", seat: "#2f7fd0", style: "deck", len: 10.5 },
  { id: "safari", name: "Safari Rover", blurb: "A high open truck with roll bars. Shrugs off bumps.", price: 6000, rows: 4, top: 22.5, accel: 5.8, grip: 1.08, armor: 1.2, handling: 1.05, body: "#c8a860", trim: "#3a4a2a", stripe: "#6a8a3a", deck: "#8a6a40", seat: "#5a3a22", style: "safari", len: 10 },
  { id: "trolley", name: "Lagoon Trolley", blurb: "A breezy tram-style coach with ten seats and gentle springs.", price: 15000, rows: 5, top: 21.5, accel: 5.4, grip: 1.12, armor: 1, handling: 1, body: "#3ad8b8", trim: "#ffffff", stripe: "#ff8a5a", deck: "#d8c8a8", seat: "#ff6a6a", style: "trolley", len: 11.5 },
  { id: "alpine", name: "Alpine Cruiser", blurb: "Built for mountain passes: strong brakes and a planted deck.", price: 28000, rows: 5, top: 23.5, accel: 6.2, grip: 1.2, armor: 1.3, handling: 1.12, body: "#f4f4f8", trim: "#d82a3a", stripe: "#d82a3a", deck: "#c8c0b0", seat: "#2a3a5a", style: "alpine", len: 11.5 },
  { id: "party", name: "Party Float", blurb: "Disco lights and twelve seats. Riders tip extra on board.", price: 45000, rows: 6, top: 23, accel: 6, grip: 1.1, armor: 1.1, handling: 1.05, body: "#c84ad8", trim: "#ffd23a", stripe: "#3affd8", deck: "#2a2240", seat: "#ff4aa8", style: "party", len: 12.5 },
  { id: "thunder", name: "Thunder Tour", blurb: "Armour plates and a bigger turret mount for Rascal country.", price: 70000, rows: 5, top: 24.5, accel: 6.8, grip: 1.22, armor: 2, handling: 1.08, body: "#4a5262", trim: "#ffb02a", stripe: "#ffb02a", deck: "#3a3e48", seat: "#1a1e26", style: "armor", len: 12 },
  { id: "skyliner", name: "Sky Liner", blurb: "A golden luxury coach with twelve seats and a feather-soft ride.", price: 100000, rows: 6, top: 25.5, accel: 7, grip: 1.38, armor: 1.5, handling: 1.15, body: "#fff4dc", trim: "#d8a83a", stripe: "#d8a83a", deck: "#8a5a3a", seat: "#7a2a3a", style: "lux", len: 13 },
  { id: "nova", name: "Nova Hover", blurb: "Hovers on light. Fourteen seats, top speed and the steadiest deck.", price: 150000, rows: 7, top: 27.5, accel: 7.8, grip: 1.5, armor: 1.8, handling: 1.22, body: "#1a2240", trim: "#5af0ff", stripe: "#ff5ae0", deck: "#2a3458", seat: "#5af0ff", style: "hover", len: 13.5 },
];
export const coachOf = (id: CoachId) => COACHES.find((c) => c.id === id) ?? COACHES[0];

export type GunId = "pop" | "bubble" | "pie" | "paint" | "rocket" | "zap" | "snow" | "star";
export interface Gun { id: GunId; name: string; blurb: string; price: number; dmg: number; rate: number; speed: number; range: number; splash: number; color: string; sfx: string; stun: number; slow: number; chain: number; home: number; beam: boolean; size: number; arc: boolean }
export const GUNS: readonly Gun[] = [
  { id: "pop", name: "Pop Blaster", blurb: "Quick glowing pops. Reliable.", price: 0, dmg: 14, rate: 4.2, speed: 70, range: 60, splash: 0, color: "#ffe14a", sfx: "pop", stun: 0, slow: 0, chain: 0, home: 0, beam: false, size: 0.32, arc: false },
  { id: "bubble", name: "Bubble Burst", blurb: "Bubbles that trap raiders for a moment.", price: 4000, dmg: 12, rate: 3.4, speed: 42, range: 50, splash: 2.5, color: "#7ae0ff", sfx: "bubble", stun: 0.9, slow: 0, chain: 0, home: 0.6, beam: false, size: 0.55, arc: false },
  { id: "pie", name: "Pie Lobber", blurb: "Lobs cream pies that splat in a wide circle.", price: 9000, dmg: 34, rate: 1.6, speed: 34, range: 55, splash: 5, color: "#fff4d8", sfx: "pie", stun: 0.5, slow: 0.4, chain: 0, home: 0, beam: false, size: 0.6, arc: true },
  { id: "paint", name: "Paint Gatling", blurb: "A storm of paintballs. Rainbow everywhere.", price: 16000, dmg: 8, rate: 12, speed: 80, range: 58, splash: 0, color: "#ff5ad8", sfx: "paint", stun: 0, slow: 0, chain: 0, home: 0, beam: false, size: 0.26, arc: false },
  { id: "rocket", name: "Rocket Pod", blurb: "Homing rockets with a big bang.", price: 26000, dmg: 46, rate: 1.4, speed: 44, range: 80, splash: 6, color: "#ff8a3a", sfx: "rocket", stun: 0, slow: 0, chain: 0, home: 3, beam: false, size: 0.4, arc: false },
  { id: "zap", name: "Zap Coil", blurb: "Lightning that jumps between raiders.", price: 40000, dmg: 30, rate: 2.4, speed: 0, range: 46, splash: 0, color: "#9a8aff", sfx: "zap", stun: 0.3, slow: 0, chain: 3, home: 0, beam: true, size: 0.3, arc: false },
  { id: "snow", name: "Snow Cannon", blurb: "Snowballs that freeze raiders in their tracks.", price: 60000, dmg: 26, rate: 3, speed: 55, range: 60, splash: 3.5, color: "#e8f6ff", sfx: "snow", stun: 0, slow: 0.7, chain: 0, home: 0.8, beam: false, size: 0.5, arc: false },
  { id: "star", name: "Star Laser", blurb: "A golden beam that melts boss armour.", price: 90000, dmg: 95, rate: 6, speed: 0, range: 70, splash: 0, color: "#ffd23a", sfx: "laser", stun: 0, slow: 0, chain: 0, home: 0, beam: true, size: 0.35, arc: false },
];
export const gunOf = (id: GunId) => GUNS.find((g) => g.id === id) ?? GUNS[0];

export type BombId = "banana" | "boom" | "glue" | "firework" | "thunder" | "airdrop";
export interface Bomb { id: BombId; name: string; blurb: string; price: number; color: string; recharge: number; dmg: number; radius: number; ahead: boolean }
export const BOMBS: readonly Bomb[] = [
  { id: "banana", name: "Banana Peels", blurb: "A trail of peels behind the coach. Chasers spin out.", price: 0, color: "#ffd23a", recharge: 6, dmg: 40, radius: 4, ahead: false },
  { id: "boom", name: "Boom Crate", blurb: "Drops a crate that blows up anything close.", price: 0, color: "#ff6a3a", recharge: 8, dmg: 120, radius: 8, ahead: false },
  { id: "glue", name: "Glue Puddle", blurb: "A sticky puddle that holds chasers back.", price: 7000, color: "#7aff6a", recharge: 9, dmg: 20, radius: 7, ahead: false },
  { id: "firework", name: "Firework Rack", blurb: "Throws a rack ahead: a burst of homing fireworks.", price: 18000, color: "#ff5ad8", recharge: 11, dmg: 70, radius: 6, ahead: true },
  { id: "thunder", name: "Thunder Drum", blurb: "A shockwave all around the coach. Clears boulders too.", price: 34000, color: "#7ac8ff", recharge: 14, dmg: 160, radius: 16, ahead: false },
  { id: "airdrop", name: "Air Drop", blurb: "A friendly plane bombs the road ahead and behind.", price: 55000, color: "#ffb02a", recharge: 18, dmg: 260, radius: 12, ahead: true },
];
export const bombOf = (id: BombId) => BOMBS.find((b) => b.id === id) ?? BOMBS[0];
export const bombMax = (belt: number) => 2 + Math.floor(belt / 2);

export type UpgradeId = "grip" | "springs" | "engine" | "brakes" | "armor" | "power" | "magnet" | "luck";
export const UPGRADES: readonly { id: UpgradeId; name: string; blurb: string }[] = [
  { id: "grip", name: "Handrails", blurb: "Riders hold on tighter in bends" },
  { id: "springs", name: "Soft Springs", blurb: "Bumps and landings shake the deck less" },
  { id: "engine", name: "Engine", blurb: "More speed and pickup" },
  { id: "brakes", name: "Brakes", blurb: "Stop shorter, smoother" },
  { id: "armor", name: "Bumpers", blurb: "Crashes and rams hurt less" },
  { id: "power", name: "Turret Power", blurb: "Every gun hits harder" },
  { id: "magnet", name: "Coin Magnet", blurb: "Pull coins from further away" },
  { id: "luck", name: "Lucky Charm", blurb: "More power-ups and bigger tips" },
];
export const MAX_UP = 8;
export const upCost = (lv: number) => Math.round((1500 * Math.pow(1.62, lv)) / 50) * 50;

export type PowerId = "belt" | "magnet" | "shield" | "slowmo" | "double" | "rapid";
export const POWERS: readonly PowerId[] = ["belt", "magnet", "shield", "slowmo", "double", "rapid"];
export const POWER_SECS: Record<PowerId, number> = { belt: 12, magnet: 14, shield: 12, slowmo: 6, double: 15, rapid: 10 };
export const POWER_NAME: Record<PowerId, string> = { belt: "Seatbelts", magnet: "Coin Magnet", shield: "Bumper Bubble", slowmo: "Slow-Mo", double: "Double Fares", rapid: "Turret Overdrive" };
export const POWER_COLOR: Record<PowerId, string> = { belt: "#3aff8a", magnet: "#c07aff", shield: "#5ad8ff", slowmo: "#ffd23a", double: "#ffb02a", rapid: "#ff5a6a" };
