// Thunderback stages: 1200 designed rampages through the twelve cities (100 a city), then endless remixes that mix
// cities, titans, twists and sector orders so they never feel the same. Every stage is a named rampage down one long
// boulevard: five to eight sectors (wreck the blocks, beat the army waves, topple the crowned landmarks, stop a convoy,
// break a robot base) and a titan at the end — seeded, so the same stage is always built the same way, and saved
// sector by sector.
import { BOSS_IDS, FOES, REGIONS, type BossId, type FoeId, type RegionDef } from "./data";

export type SectorKind = "rampage" | "army" | "crown" | "convoy" | "siege" | "boss";
export type Twist = "none" | "night" | "storm" | "airraid" | "armor" | "swarm" | "artillery" | "mechs" | "fog" | "rush" | "goldrush";
export interface SectorPlan { kind: SectorKind; name: string; seed: number; blocks: number; target: number; waves: number; perWave: number; crowns: number; trucks: number; towers: number; foes: FoeId[] }
export interface StagePlan {
  n: number; region: RegionDef; codename: string; twist: Twist; twistText: string; sectors: SectorPlan[]; boss: BossId; bossHp: number;
  hpMul: number; dmgMul: number; label: string; endless: boolean; seed: number; night: boolean;
}
export const STAGES = 1200;
export const PER_REGION = 100;

const hash = (n: number) => { let x = (n * 2654435761) >>> 0; x ^= x >>> 16; x = Math.imul(x, 2246822507) >>> 0; x ^= x >>> 13; x = Math.imul(x, 3266489909) >>> 0; x ^= x >>> 16; return x >>> 0; };
const rng = (seed: number) => { let s = seed % 2147483647 || 7; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; };
const pick = <T,>(r: () => number, a: readonly T[]) => a[Math.floor(r() * a.length) % a.length];

const CODE_A = ["Thunder", "Iron", "Savage", "Crimson", "Golden", "Rumbling", "Shattered", "Frozen", "Burning", "Wild", "Storm", "Primal", "Rogue", "Mighty", "Solar", "Lunar", "Cobalt", "Static", "Copper", "Concrete", "Atomic", "Turbo", "Jungle", "Feral", "Midnight", "Roaring", "Echo", "Vortex", "Titan", "Blazing"];
const CODE_B = ["Rampage", "Stampede", "Uprising", "Smash", "Fury", "Quake", "Avalanche", "Riot", "Thunder", "Breaker", "Tempest", "Wrecking", "Crown", "Rumble", "Hammer", "Landslide", "Cyclone", "Takedown", "Downfall", "Meltdown", "Shockwave", "Eruption", "Payback", "Roar", "Overdrive", "Havoc", "Barrage", "Blitz", "Onslaught", "Uproar"];
const NAMES: Record<SectorKind, string[]> = {
  rampage: ["Main Street Smash", "Tower Topple", "Block Party", "Wrecking Row", "Rooftop Rumble", "Plaza Pound", "Downtown Demolition", "Skyline Shakedown", "Avenue Avalanche", "Market Mayhem"],
  army: ["Tank Ambush", "Chopper Swarm", "Crossfire Square", "Robot Barricade", "Bridge Battle", "Drop-Ship Landing", "Air Raid", "Armor Column", "Mech Patrol", "Last Line"],
  crown: ["Crown Jewels", "Landmark Takedown", "Royal Topple", "Golden Spires", "Crown Heist"],
  convoy: ["Gem Convoy", "Runaway Trucks", "Armored Escape", "Freight Chase", "Vault Trucks"],
  siege: ["Shield Base", "Generator Yard", "Turret Fortress", "Signal Station", "Robot Depot"],
  boss: ["Titan Showdown"],
};
const TWISTS: { id: Twist; text: string; from: number }[] = [
  { id: "none", text: "", from: 1 },
  { id: "night", text: "Night raid: the city lights are on", from: 5 },
  { id: "storm", text: "Thunderstorm: lightning strikes the streets", from: 8 },
  { id: "airraid", text: "Air raid: gunships and jets in every wave", from: 10 },
  { id: "armor", text: "Armor column: tanks lead the army", from: 4 },
  { id: "swarm", text: "Drone swarm: the sky buzzes", from: 7 },
  { id: "artillery", text: "Artillery: shells rain from afar", from: 14 },
  { id: "mechs", text: "Mech squad: walkers on the march", from: 22 },
  { id: "fog", text: "Thick fog over the streets", from: 12 },
  { id: "rush", text: "Rush hour: twice the traffic to throw", from: 3 },
  { id: "goldrush", text: "Gold rush: buildings drop extra coins", from: 6 },
];
const UNLOCK: [FoeId, number][] = [["trooper", 1], ["tank", 1], ["chopper", 2], ["turret", 3], ["drone", 4], ["rocketeer", 6], ["jet", 9], ["artillery", 13], ["walker", 18], ["mech", 24]];

/** the city a stage is in (endless stages wander) */
export function regionOf(n: number): RegionDef {
  if (n <= STAGES) return REGIONS[Math.floor((n - 1) / PER_REGION) % REGIONS.length];
  return REGIONS[hash(n * 7 + 3) % REGIONS.length];
}

export function stagePlan(n: number): StagePlan {
  n = Math.max(1, Math.floor(n));
  const endless = n > STAGES, seed = hash(n * 131 + 29), r = rng(seed);
  const region = regionOf(n);
  const local = endless ? 60 + ((n - STAGES) % 40) : ((n - 1) % PER_REGION) + 1;
  const eff = endless ? STAGES + (n - STAGES) * 0.6 : n;
  const loop = endless ? 1 + Math.floor((n - STAGES) / 200) : 0;
  const codename = `Operation ${pick(r, CODE_A)} ${pick(r, CODE_B)}`;
  const twists = TWISTS.filter((t) => eff >= t.from && !(t.id === "night" && region.night));
  const twist = n === 1 ? TWISTS[0] : r() < 0.3 ? TWISTS[0] : pick(r, twists);
  const foes = UNLOCK.filter(([, f]) => eff >= f).map(([id]) => id);
  // sectors: rampage first, then a mix growing with the stage (5 at first, up to 8), then the titan
  const nSec = Math.min(8, 5 + Math.floor(Math.min(3, eff / 150 + (local > 50 ? 1 : 0))));
  const order: SectorKind[] = ["rampage", "army"];
  const middle: SectorKind[] = ["rampage", "army", "crown", "convoy", "siege", "rampage"];
  while (order.length < nSec - 1) {
    let k = pick(r, middle);
    if (k === order[order.length - 1]) k = k === "rampage" ? "army" : "rampage";
    if (n < 3 && (k === "siege" || k === "convoy")) k = "rampage";
    if (k === "crown" && order.includes("crown")) k = "army";
    order.push(k);
  }
  if (!order.includes("crown") && eff >= 2) order[Math.min(order.length - 1, 2)] = "crown";
  order.push("boss");
  const dens = Math.min(3, 1 + eff / 400);
  const sectors: SectorPlan[] = order.map((kind, i) => {
    const blocks = kind === "boss" ? 2 : kind === "rampage" ? 3 + (eff > 60 ? 1 : 0) : 2 + (r() < 0.4 ? 1 : 0);
    const target = kind === "rampage" ? Math.round(10 + Math.min(16, eff / 25)) : 0;
    const waves = kind === "army" ? Math.min(8, 3 + Math.floor(eff / 140) + (r() < 0.3 ? 1 : 0)) : kind === "crown" || kind === "siege" ? 2 + Math.floor(eff / 300) : 0;
    const perWave = kind === "army" ? Math.round((6 + Math.min(12, eff / 35)) * Math.min(1.5, dens)) : kind === "crown" || kind === "siege" ? Math.round((4 + Math.min(8, eff / 50)) * Math.min(1.4, dens)) : 0;
    const crowns = kind === "crown" ? Math.min(3, 2 + (eff > 40 ? 1 : 0)) : 0;
    const trucks = kind === "convoy" ? Math.min(7, 3 + Math.floor(eff / 150)) : 0;
    const towers = kind === "siege" ? Math.min(6, 3 + Math.floor(eff / 180)) : 0;
    return { kind, name: `Sector ${String.fromCharCode(65 + i)} · ${pick(r, NAMES[kind])}`, seed: hash(seed + i * 977), blocks, target, waves, perWave, crowns, trucks, towers, foes };
  });
  // the region's own titan every tenth stage and on its last; otherwise a titan from the region's rotation
  const ri = REGIONS.indexOf(region);
  const pool: BossId[] = [region.titan, BOSS_IDS[(ri + 3) % 12], BOSS_IDS[(ri + 7) % 12], BOSS_IDS[(ri + 5) % 12]];
  const boss: BossId = endless ? BOSS_IDS[hash(n * 13) % 12] : local % 10 === 0 || local === 1 ? region.titan : pick(r, pool);
  const bossHp = Math.round(5200 * (1 + local * 0.03 + loop * 0.6 + Math.floor((Math.min(n, STAGES) - 1) / PER_REGION) * 0.12) * (local % 10 === 0 ? 1.4 : 1));
  const hpMul = 1 + (eff - 1) * 0.004 + loop * 0.4;
  // the first cities ease you in: army fire starts a little over half strength and builds to full by stage 120
  const dmgMul = 0.55 + Math.min(0.45, (eff - 1) / 120 * 0.45) + (eff - 1) * 0.0012 + loop * 0.2;
  const label = endless ? `Endless ${n - STAGES}` : `Stage ${n}`;
  return { n, region, codename, twist: twist.id, twistText: twist.text, sectors, boss, bossHp, hpMul, dmgMul, label, endless, seed, night: region.night || twist.id === "night" };
}

export const foeName = (id: FoeId) => FOES[id].name;
