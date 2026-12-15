// Featherbolt Wars: the journey. 12 lands × 100 stages = 1200 designed stages, then endless remixes that shuffle the
// lands, flip day and night, mirror the forts and keep raising the stakes. A stage is a march along one valley: 7 to 13
// forts with named missions (siege, tower topple, egg rescue, cannon duel, airship raid, treasure vault, bridge
// breaker) and a boss machine guarding the last one. Each fort is a checkpoint: leave and you come back to it.
import { BOSSES, DESIGNED_STAGES, LANDS, MISSION, STAGES_PER_LAND, type BossDef, type Land, type Mission } from "./data";

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const hash = (a: number, b = 0) => { let h = (a * 374761393 + b * 668265263) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
const pick = <T,>(r: () => number, a: readonly T[]) => a[Math.floor(r() * a.length) % a.length];

export interface FortPlan { i: number; mission: Mission; name: string; seed: number; d: number; boss: BossDef | null; mirror: boolean }
export interface StagePlan {
  n: number; land: Land; landI: number; inLand: number; label: string; name: string; d: number; remix: number;
  night: boolean; forts: FortPlan[]; seed: number;
}

/** when each mission first appears */
const MISSION_FROM: Record<Exclude<Mission, "boss">, number> = { siege: 1, topple: 2, rescue: 4, vault: 5, bridge: 8, duel: 12, airship: 18 };
/** each land leans on a few missions */
const LAND_LEAN: Record<string, Partial<Record<Mission, number>>> = {
  meadow: { siege: 1.4, rescue: 1.3 }, canyon: { bridge: 1.8, topple: 1.3 }, jungle: { rescue: 1.5, topple: 1.3 }, frost: { siege: 1.3, topple: 1.4 },
  cove: { duel: 2, vault: 1.4 }, crater: { duel: 1.5, bridge: 1.4 }, autumn: { siege: 1.4, vault: 1.2 }, bog: { bridge: 1.5, rescue: 1.3 },
  blossom: { topple: 1.6, rescue: 1.3 }, crystal: { vault: 2, siege: 1.2 }, cloud: { airship: 2.4, bridge: 1.2 }, citadel: { duel: 1.6, siege: 1.4, airship: 1.2 },
};
const NAME_A: Record<string, string[]> = {
  meadow: ["Clover", "Thistle", "Buttercup", "Dandelion", "Honeybrook", "Mossy", "Bramble", "Sunny"], canyon: ["Redrock", "Sandstone", "Coyote", "Rattler", "Dustbowl", "Scorch", "Mesa", "Cactus"],
  jungle: ["Vinewrap", "Mango", "Orchid", "Banyan", "Monsoon", "Jade", "Parrot", "Liana"], frost: ["Icicle", "Snowdrift", "Pinecone", "Glacier", "Frostbite", "Whiteout", "Hailstone", "Yeti"],
  cove: ["Driftwood", "Barnacle", "Seashell", "Coral", "Saltspray", "Anchor", "Gullwing", "Kelp"], crater: ["Cinder", "Basalt", "Obsidian", "Smokestack", "Ashfall", "Magma", "Brimstone", "Furnace"],
  autumn: ["Pumpkin", "Acorn", "Maple", "Harvest", "Cider", "Haystack", "Chestnut", "Russet"], bog: ["Murkwater", "Toadstool", "Willow", "Lantern", "Cattail", "Mudpuddle", "Gloom", "Firefly"],
  blossom: ["Sakura", "Lotus", "Paper Lantern", "Bamboo", "Plum", "Koi", "Petal", "Moonbridge"], crystal: ["Amethyst", "Geode", "Prism", "Quartz", "Sapphire", "Glimmer", "Echo", "Opal"],
  cloud: ["Skyhook", "Cumulus", "Breezy", "Zephyr", "Stormcap", "Featherfall", "Highwind", "Nimbus"], citadel: ["Ironclaw", "Blackfang", "Gearwhisker", "Rustgate", "Warcrown", "Grimtail", "Steelburrow", "Doomsnout"],
};
const NAME_B: Record<Mission, string[]> = {
  siege: ["Keep", "Hold", "Outpost", "Stockade", "Barracks", "Camp", "Fort", "Den"], topple: ["Tower", "Spire", "Lookout", "Steeple", "Watchtower", "Pinnacle"],
  rescue: ["Hatchery", "Coop", "Cage Yard", "Nest Prison", "Egg Pen", "Lockup"], duel: ["Battery", "Gun Deck", "Cannon Hill", "Bastion", "Redoubt"],
  airship: ["Airfield", "Skydock", "Balloon Yard", "Mooring", "Hangar"], vault: ["Vault", "Treasury", "Hoard", "Strongroom", "Coffers"],
  bridge: ["Bridge", "Crossing", "Gorge", "Span", "Ford", "Trestle"], boss: ["Stronghold", "Throne", "Workshop", "Lair", "War Camp"],
};
const STAGE_NAME: Record<string, string[]> = {
  meadow: ["The First Feathers", "Clover Crossing", "Hedgerow Hustle", "Windmill Road", "Buttercup Brawl", "Picnic Panic", "Rolling Green", "Brookside Rumble"],
  canyon: ["Dust Devil Run", "The Long Mesa", "Rattlesnake Ridge", "Sunstroke Gulch", "Arches of Fire", "Coyote Pass", "Red Sky Raid"],
  jungle: ["Into the Mist", "Temple Run", "Vine Swing Valley", "Monsoon March", "The Hidden Idol", "Canopy Clash", "Orchid Ambush"],
  frost: ["Snowbound", "The Frozen Pass", "Avalanche Alley", "Pine Needle Push", "Icefall Assault", "Blizzard Break", "Summit Siege"],
  cove: ["Pirate Shores", "Shipwreck Bay", "Tidal Charge", "Plank Walk", "Seagull Strike", "Low Tide Raid", "Treasure Isle"],
  crater: ["Into the Crater", "Lava Lane", "Forge Fury", "Smoke Signals", "Molten March", "Cinder Storm", "The Furnace Gate"],
  autumn: ["Leaf Fall", "Pumpkin Patch Panic", "Harvest Moon", "Windmill Wars", "Cornfield Chase", "Scarecrow Hill", "Golden Woods"],
  bog: ["Moonlit March", "Stilt Town", "Swamp Lights", "Croak Hollow", "Mudslide", "Lantern Row", "Gloomwater"],
  blossom: ["Petal Storm", "Lantern Festival", "Terrace Climb", "Koi Pond Crossing", "Bamboo Grove", "Plum Rain", "Moon Gate"],
  crystal: ["Glimmer Deep", "Echo Caves", "Prism Hall", "Gem Mine Mayhem", "Crystal Clash", "The Shining Dark", "Geode Gauntlet"],
  cloud: ["Above the Clouds", "Sky Bridge", "Airship Armada", "Thunderhead", "Featherfall", "Highwind Harbor", "Cloud Nine"],
  citadel: ["The Iron Gates", "Rust and Ruin", "Gearworks", "The War Room", "Black Banner", "Citadel Walls", "Snatchwhisker's Hoard"],
};

/** difficulty 0..1 across the designed journey, a slow wave on top so it breathes; remixes ride near the top */
export function difficulty(n: number) {
  if (n > DESIGNED_STAGES) { const k = n - DESIGNED_STAGES; return Math.min(1, 0.82 + 0.1 * Math.sin(k * 0.37) + Math.min(0.08, k / 4000)); }
  const landI = Math.floor((n - 1) / STAGES_PER_LAND), inLand = (n - 1) % STAGES_PER_LAND;
  const base = 0.04 + landI * 0.074 + (inLand / STAGES_PER_LAND) * 0.11;
  return Math.max(0, Math.min(1, base + 0.025 * Math.sin(n * 0.9)));
}
export const stageLabel = (n: number) => (n > DESIGNED_STAGES ? `Remix ${n - DESIGNED_STAGES}` : `Stage ${n}`);

export function stagePlan(n: number): StagePlan {
  n = Math.max(1, Math.floor(n));
  const remix = n > DESIGNED_STAGES ? n - DESIGNED_STAGES : 0;
  // remixes visit the lands out of order (7 is coprime with 12, so all twelve come round)
  const landI = remix ? ((remix - 1) * 7 + 3) % LANDS.length : Math.floor((n - 1) / STAGES_PER_LAND);
  const inLand = remix ? remix : (n - 1) % STAGES_PER_LAND;
  const land = LANDS[landI], seed = hash(n, 911), r = rng(seed), d = difficulty(n);
  const night = remix ? (land.night ? r() < 0.75 : r() < 0.35) : land.night;
  const count = 7 + Math.round(Math.min(1, n / 260) * 5) + (inLand % 10 === 9 ? 1 : 0);
  const lean = LAND_LEAN[land.id] ?? {};
  const pool = (Object.keys(MISSION_FROM) as Exclude<Mission, "boss">[]).filter((m) => MISSION_FROM[m] <= Math.max(n, remix ? 999 : 0));
  const forts: FortPlan[] = [];
  let last: Mission | "" = "", prev: Mission | "" = "";
  const used = new Set<string>();
  for (let i = 0; i < count; i++) {
    let m: Mission;
    if (n === 1 && i < 2) m = "siege";
    else {
      // weighted pick, never the same mission twice in a row and rarely three of a kind in four
      let tot = 0; const w = pool.map((p) => { const v = p === last ? 0 : (lean[p] ?? 1) * (p === prev ? 0.5 : 1) * (p === "siege" ? 1.2 : 1); tot += v; return v; });
      let x = r() * tot, k = 0; while (k < w.length - 1 && x > w[k]) { x -= w[k]; k++; }
      m = pool[k];
    }
    prev = last; last = m;
    let name = ""; for (let t = 0; t < 6 && (!name || used.has(name)); t++) name = `${pick(r, NAME_A[land.id])} ${pick(r, NAME_B[m])}`;
    used.add(name);
    const fd = Math.min(1, d + (i / count) * 0.06);
    forts.push({ i, mission: m, name, seed: hash(seed, i + 1), d: fd, boss: null, mirror: remix > 0 && r() < 0.4 });
  }
  const boss = BOSSES[land.boss];
  forts.push({ i: count, mission: "boss", name: `${pick(r, NAME_A[land.id])} ${pick(r, NAME_B.boss)}`, seed: hash(seed, 99), d: Math.min(1, d + 0.08), boss, mirror: false });
  const nameList = STAGE_NAME[land.id];
  const name = remix ? `${pick(r, nameList)} (Remix)` : nameList[inLand % nameList.length] + (inLand >= nameList.length ? ` ${roman(Math.floor(inLand / nameList.length) + 1)}` : "");
  return { n, land, landI, inLand, label: stageLabel(n), name, d, remix, night, forts, seed };
}
function roman(k: number) { const r = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV"]; return r[k] ?? String(k); }
export const missionTitle = (m: Mission) => MISSION[m].title;
