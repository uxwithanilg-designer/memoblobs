// Vaultstrike missions: 1200 designed vault raids over the twelve worlds (100 a world), then endless remixes that mix
// worlds, bosses, twists and sector orders so they never feel repeated. Every stage is a named operation — a codename,
// six to nine sectors (parkour runs, arenas, climbs, gauntlets, defend-the-core holds) and a vault boss — seeded so the
// same stage is always built the same way, and saved sector by sector.
import { BOSSES, FOES, WORLDS, type BossId, type FoeId, type WorldDef } from "./data";

export type RoomKind = "run" | "arena" | "climb" | "gauntlet" | "defend" | "boss";
export type Twist = "none" | "lowgrav" | "swarm" | "snipers" | "brutes" | "crumble" | "conveyor" | "turrets" | "medics" | "elite" | "fast" | "spiders";
export interface RoomPlan { kind: RoomKind; name: string; seed: number; waves: number; perWave: number; beats: number; hold: number; foes: FoeId[] }
export interface StagePlan {
  n: number; world: WorldDef; codename: string; twist: Twist; twistText: string; rooms: RoomPlan[]; boss: BossId; bossHp: number;
  hpMul: number; dmgMul: number; label: string; endless: boolean; seed: number;
}
export const STAGES = 1200;
export const PER_WORLD = 100;

const hash = (n: number) => { let x = (n * 2654435761) >>> 0; x ^= x >>> 16; x = Math.imul(x, 2246822507) >>> 0; x ^= x >>> 13; x = Math.imul(x, 3266489909) >>> 0; x ^= x >>> 16; return x >>> 0; };
const rng = (seed: number) => { let s = seed % 2147483647 || 7; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; };
const pick = <T,>(r: () => number, a: readonly T[]) => a[Math.floor(r() * a.length) % a.length];

const CODE_A = ["Neon", "Iron", "Silent", "Crimson", "Golden", "Hollow", "Shattered", "Frozen", "Burning", "Velvet", "Thunder", "Prism", "Rogue", "Phantom", "Solar", "Lunar", "Cobalt", "Static", "Copper", "Glass", "Atomic", "Turbo", "Pixel", "Feral", "Midnight", "Savage", "Echo", "Vortex", "Quantum", "Blazing"];
const CODE_B = ["Thunder", "Vault", "Cascade", "Fang", "Circuit", "Meteor", "Harbor", "Lantern", "Monolith", "Spire", "Tempest", "Comet", "Citadel", "Rocket", "Anvil", "Crown", "Hammer", "Mirage", "Cyclone", "Signal", "Grid", "Sabre", "Breaker", "Overdrive", "Paradox", "Avalanche", "Ember", "Riptide", "Nova", "Glitch"];
const ROOM_NAMES: Record<RoomKind, string[]> = {
  run: ["Skybridge Run", "Stepping-Stone Sprint", "Pad Hop Causeway", "Crumble Line", "Floating Stairs", "Laser Lane", "Island Hopper", "Ring Dash", "Drift Blocks", "High Wire Walk"],
  arena: ["Blipbot Barracks", "Glitch Gate Arena", "Hangar Brawl", "Crossfire Plaza", "Portal Pit", "Legion Yard", "Scrapper Ring", "Drop Zone", "Holdout Deck", "Firestorm Court"],
  climb: ["Sniper Spire", "Updraft Tower", "Pad Ladder", "Watchtower Climb", "Spiral Ascent", "Drone Roost"],
  gauntlet: ["Conveyor Crush", "Turret Alley", "Piston Hall", "Laser Gauntlet", "Grinder Gate", "Pusher Run"],
  defend: ["Core Holdout", "Prism Defense", "Last Stand Deck", "Beacon Guard", "Vault Seal"],
  boss: ["Vault Chamber"],
};
const TWISTS: { id: Twist; text: string; from: number }[] = [
  { id: "none", text: "", from: 1 },
  { id: "lowgrav", text: "Low gravity: floaty jumps", from: 4 },
  { id: "swarm", text: "Drone swarm: the sky is full of Buzz", from: 6 },
  { id: "snipers", text: "Sniper nests on every ridge", from: 9 },
  { id: "turrets", text: "Sentry turrets guard the bridges", from: 3 },
  { id: "crumble", text: "Crumbling blocks everywhere", from: 7 },
  { id: "conveyor", text: "Conveyor belts push you back", from: 11 },
  { id: "brutes", text: "Smashers lead every wave", from: 26 },
  { id: "medics", text: "Patchbots heal the Legion", from: 21 },
  { id: "elite", text: "Elite bots with glowing armor", from: 16 },
  { id: "fast", text: "Overclocked: bots move faster", from: 18 },
  { id: "spiders", text: "Skitter nests hatch on the arenas", from: 15 },
];
const UNLOCK: [FoeId, number][] = [["grunt", 1], ["drone", 1], ["turret", 2], ["rusher", 3], ["sniper", 5], ["bomber", 8], ["bulwark", 12], ["spider", 15], ["medic", 20], ["brute", 25]];

/** the world a stage is in (endless stages wander) */
export function worldOf(n: number): WorldDef {
  if (n <= STAGES) return WORLDS[Math.floor((n - 1) / PER_WORLD) % WORLDS.length];
  return WORLDS[hash(n * 7 + 3) % WORLDS.length];
}

export function stagePlan(n: number): StagePlan {
  n = Math.max(1, Math.floor(n));
  const endless = n > STAGES, seed = hash(n * 101 + 17), r = rng(seed);
  const world = worldOf(n);
  const local = endless ? 60 + ((n - STAGES) % 40) : ((n - 1) % PER_WORLD) + 1; // 1..100 inside a world
  const eff = endless ? STAGES + (n - STAGES) * 0.6 : n; // how hard
  const loop = endless ? 1 + Math.floor((n - STAGES) / 200) : 0;
  const codename = `Operation ${pick(r, CODE_A)} ${pick(r, CODE_B)}`;
  const twists = TWISTS.filter((t) => eff >= t.from);
  const twist = n === 1 ? TWISTS[0] : r() < 0.28 ? TWISTS[0] : pick(r, twists);
  const foes = UNLOCK.filter(([, f]) => eff >= f).map(([id]) => id);
  // sectors: a long, mixed mission growing with the stage (6 sectors at first, up to 9) then the vault
  const nRooms = Math.min(9, 6 + Math.floor(Math.min(3, eff / 140 + (local > 50 ? 1 : 0))));
  const order: RoomKind[] = ["run", "arena"];
  const middle: RoomKind[] = ["run", "arena", "climb", "gauntlet", "defend"];
  while (order.length < nRooms - 1) {
    let k = pick(r, middle);
    if (k === order[order.length - 1]) k = k === "arena" ? "run" : "arena";
    if (n < 3 && (k === "defend" || k === "gauntlet")) k = "run";
    order.push(k);
  }
  if (!order.includes("defend") && eff >= 4) order[order.length - 1] = "defend";
  order.push("boss");
  const dens = Math.min(3.2, 1 + eff / 380);
  const rooms: RoomPlan[] = order.map((kind, i) => {
    const names = ROOM_NAMES[kind];
    const waves = kind === "arena" ? Math.min(9, 4 + Math.floor(eff / 120) + (r() < 0.3 ? 1 : 0)) : kind === "defend" ? Math.min(8, 4 + Math.floor(eff / 160)) : kind === "boss" ? 0 : 0;
    const perWave = kind === "arena" ? Math.round((7 + Math.min(12, eff / 30)) * Math.min(1.6, dens)) : kind === "defend" ? Math.round((6 + Math.min(10, eff / 40)) * Math.min(1.5, dens)) : 0;
    const beats = kind === "run" ? Math.round(24 + Math.min(24, eff / 25)) : kind === "gauntlet" ? Math.round(16 + Math.min(14, eff / 40)) : kind === "climb" ? Math.round(12 + Math.min(10, eff / 60)) : 0;
    const hold = kind === "defend" ? Math.round(80 + Math.min(100, eff / 6)) : 0;
    return { kind, name: `Sector ${String.fromCharCode(65 + i)} · ${kind === "boss" ? "Vault Chamber" : pick(r, names)}`, seed: hash(seed + i * 977), waves, perWave, beats, hold, foes };
  });
  const bossId: BossId = endless ? (Object.keys(BOSSES) as BossId[])[hash(n * 13) % 12] : world.boss;
  const bossHp = Math.round(BOSSES[bossId].hp * 2.5 * (1 + local * 0.025 + loop * 0.6 + Math.floor((Math.min(n, STAGES) - 1) / PER_WORLD) * 0.08));
  const hpMul = 1 + (eff - 1) * 0.0042 + loop * 0.4;
  // the first worlds ease you in: bot fire starts at a little over half strength and builds to full by stage 120
  const dmgMul = 0.55 + Math.min(0.45, (eff - 1) / 120 * 0.45) + (eff - 1) * 0.0012 + loop * 0.2;
  const label = endless ? `Endless ${n - STAGES}` : `Stage ${n}`;
  return { n, world, codename, twist: twist.id, twistText: twist.text, rooms, boss: bossId, bossHp, hpMul, dmgMul, label, endless, seed };
}

export const foeName = (id: FoeId) => FOES[id].name;
