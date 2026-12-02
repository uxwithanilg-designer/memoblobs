// Stickman Cube Hunter's stage plans. A stage is one long journey across a world, made of zones that run straight into
// each other along the same blocky land. Every zone ends at a rune gate that opens when its job is done: clear the
// trail of monsters, smash the monster spawners, free the villagers from their cages, hold a beacon while it charges,
// grab the relics up on the floating blocks, blow up the monster towers, live through an ambush, hunt the crowned
// elites — and at the end of every stage a boss. 1,200 stages are designed (100 per world, harder all the way); after
// that the remix stages never end, each mixing a world, a time of day, a run of zones and a boss by its own number.
import { DESIGNED_STAGES, STAGES_PER_WORLD, WORLDS, worldOf, type BossKind, type Mood, type MonsterKind, type WorldId } from "./worlds";

export type ZoneKind = "trail" | "spawners" | "rescue" | "beacon" | "relics" | "towers" | "ambush" | "elites" | "boss";
export interface ZonePlan {
  kind: ZoneKind; title: string; place: string; hint: string;
  /** kills for trail / ambush, things to do for the others, charge seconds for the beacon */
  goal: number;
  /** how many spawners, cages, relics, towers or elites */
  extra: number;
  mix: Partial<Record<MonsterKind, number>>;
  /** spawn rate factor */
  rate: number;
  /** blocks of land */
  len: number;
}
export interface StagePlan { n: number; world: WorldId; remix: boolean; d: number; name: string; mood: Mood; zones: ZonePlan[]; boss: { kind: BossKind; name: string }; seed: number }

export function rng(seed: number) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return (s >>> 8) / 16777216; }; }

export const BOSS_NAMES: Record<BossKind, string[]> = {
  ogre: ["King Mossgut", "Old Rootfist", "the Mossy Giant", "Grumblebark"],
  slimequeen: ["Queen Gloop", "the Great Wobble", "Mother Jelly", "Slurpina"],
  pharaoh: ["the Sand Pharaoh", "King Sunscar", "the Golden Colossus", "Ra-Blok"],
  titan: ["the Frost Titan", "Old Avalanche", "the Glacier King", "Yeti Rex"],
  wyvern: ["Skyfang", "the Storm Wyvern", "Galewing", "the Cloud Drake"],
  matriarch: ["the Crystal Matriarch", "Gemweaver", "the Spider Queen", "Shardmother"],
  magma: ["the Magma Golem", "Cinderheart", "the Lava Lord", "Slagjaw"],
  hollow: ["the Hollow King", "Lord Obsidian", "the Void Crown", "King Umbra"],
};
const OP = ["Hunt", "Sweep", "Trek", "Raid", "Charge", "Rescue", "March", "Last Stand", "Gauntlet", "Siege", "Breakout", "Quest", "Rampage", "Run"];
export const KIND_TITLE: Record<ZoneKind, string> = {
  trail: "Clear the trail", spawners: "Smash the spawners", rescue: "Free the villagers", beacon: "Hold the beacon", relics: "Relic run",
  towers: "Topple the towers", ambush: "Ambush", elites: "Elite hunt", boss: "Boss",
};
const HINT: Record<ZoneKind, string> = {
  trail: "Blast your way along — the gate opens when the trail is clear",
  spawners: "Monster spawners keep popping out cubes — smash every one",
  rescue: "Shoot the cage locks — the villagers run home",
  beacon: "Stand by the beacon while it charges and keep the monsters off it",
  relics: "Relics float up on the high blocks — jetpack up and grab them",
  towers: "Shoot the TNT at the foot of each monster tower",
  ambush: "They come from both sides — keep your back covered",
  elites: "Crowned elites! Big, tough and they drop the best loot",
  boss: "Watch the red marks, dodge, and keep firing",
};
const MIX: Record<Exclude<ZoneKind, "boss">, number> = { trail: 1, spawners: 0.8, rescue: 0.9, beacon: 1.2, relics: 0.7, towers: 0.9, ambush: 1.35, elites: 0.8 };
/** when each monster first turns up (stage) */
const FIRST: Record<MonsterKind, number> = { mossling: 1, jelly: 1, glimwing: 2, fuse: 3, skulker: 4, clacker: 1, spinner: 1, mummy: 1, yeti: 1, ember: 1, knight: 6, brute: 8, shade: 12 };

/** how hard a stage is, 0 (stage 1) to 1 (the last designed stages and every remix) */
export function difficulty(n: number) { return n >= DESIGNED_STAGES ? 1 : Math.pow((n - 1) / (DESIGNED_STAGES - 1), 0.85); }
/** your shots get stronger as the stages go on, so the toughening monsters stay fair */
export function power(n: number) { return 1 + Math.min(n, DESIGNED_STAGES) / 260 + Math.max(0, n - DESIGNED_STAGES) / 1500; }
/** zone sizes; tuned with the autopilot so a stage takes 20–30 minutes */
export const GOAL_K = 2.4;

const cache = new Map<number, StagePlan>();
export function stagePlan(n: number): StagePlan {
  n = Math.max(1, Math.floor(n));
  const hit = cache.get(n); if (hit) return hit;
  const remix = n > DESIGNED_STAGES;
  const seed = n * 7919 + 4243;
  const R = rng(seed);
  const w = worldOf(n);
  const d = difficulty(n);
  const inWorld = remix ? 50 : ((n - 1) % STAGES_PER_WORLD) + 1;
  const count = 7 + Math.round(d * 4) + (n % 3 === 0 ? 1 : 0) + (remix ? 1 : 0);
  const unlock: ZoneKind[] = ["trail", "spawners", "rescue", "relics", "ambush", "towers", "beacon", "elites"];
  const avail = unlock.slice(0, Math.min(unlock.length, 3 + Math.floor(n / 2)));
  const kinds: ZoneKind[] = ["trail"];
  if (n === 1) kinds.push("spawners", "trail", "rescue", "trail", "spawners");
  let big = 0;
  while (kinds.length < count) {
    const k = avail[Math.floor(R() * avail.length)];
    if (k === kinds[kinds.length - 1]) continue;
    if ((k === "elites" || k === "beacon") && big >= 2) continue;
    if (k === "elites" || k === "beacon") big++;
    kinds.push(k);
  }
  kinds.length = Math.min(kinds.length, count);
  const moods: Mood[] = w.id === "mines" || w.id === "citadel" ? ["night", "night", "storm"] : w.id === "bayou" ? ["night", "storm", "golden"] : ["day", "golden", "day", "night", "storm", "golden"];
  const mood = n === 1 ? "day" : moods[Math.floor(R() * moods.length)];
  const places = w.places.slice().sort(() => R() - 0.5);
  // the monsters this world has met so far (the first stages of a world bring them in one by one)
  const foes = w.foes.filter((f, i) => i < 2 + Math.floor(inWorld / 3) && n >= FIRST[f]);
  if (!foes.length) foes.push(w.foes[0]);
  const zones: ZonePlan[] = kinds.map((kind, i) => zoneOf(kind as Exclude<ZoneKind, "boss">, d, n, places[i % places.length], foes, R));
  const bk = w.bosses[Math.floor(R() * 2)];
  const bossName = BOSS_NAMES[bk][Math.floor(R() * BOSS_NAMES[bk].length)];
  const bmix: Partial<Record<MonsterKind, number>> = {}; for (const f of foes.slice(0, 3)) bmix[f] = 1;
  zones.push({ kind: "boss", title: cap(bossName), place: places[count % places.length], hint: HINT.boss, goal: 1, extra: 0, mix: bmix, rate: 0.45 + d * 0.5, len: 70 });
  const name = `Operation ${OP[(n * 5 + WORLDS.indexOf(w)) % OP.length]}: ${places[0]}`;
  const plan: StagePlan = { n, world: w.id, remix, d, name, mood, zones, boss: { kind: bk, name: bossName }, seed };
  cache.set(n, plan);
  if (cache.size > 64) cache.delete(cache.keys().next().value as number);
  return plan;
}
function cap(s: string) { return s.charAt(0).toUpperCase() + s.slice(1); }
function zoneOf(kind: Exclude<ZoneKind, "boss">, d: number, n: number, place: string, foes: MonsterKind[], R: () => number): ZonePlan {
  const j = R() * 0.2 - 0.1;
  const g = (a: number, b: number) => Math.max(1, Math.round((a + b * d) * (1 + j) * GOAL_K));
  // the first stages are gentler while you learn
  const soft = n <= 3 ? 0.85 + n * 0.05 : 1;
  const goal = kind === "trail" ? g(95, 300) : kind === "ambush" ? g(110, 320) : kind === "beacon" ? Math.round((60 + 70 * d) * (1 + j) * 1.5) : g(70, 220);
  const extra = kind === "spawners" ? 3 + Math.round(d * 5) : kind === "rescue" ? 4 + Math.round(d * 5) : kind === "relics" ? 6 + Math.round(d * 6)
    : kind === "towers" ? 3 + Math.round(d * 3) : kind === "elites" ? 2 + Math.round(d * 4) : 0;
  const mix: Partial<Record<MonsterKind, number>> = {};
  for (const f of foes) mix[f] = 1 + Math.floor(R() * 3);
  if (foes.includes("fuse") && (kind === "towers" || kind === "ambush")) mix.fuse = (mix.fuse ?? 0) + 2;
  const len = kind === "relics" ? 150 : kind === "beacon" ? 90 : kind === "ambush" ? 80 : kind === "towers" ? 160 : kind === "spawners" || kind === "rescue" ? 150 : 140;
  return {
    kind, title: `${KIND_TITLE[kind]} · ${place}`, place, hint: HINT[kind], goal: Math.max(1, Math.round(goal * soft)), extra: Math.max(1, Math.round(extra * GOAL_K * (n <= 2 ? 0.7 : 1))),
    mix, rate: MIX[kind] * (0.9 + d * 1.5), len: Math.round(len * (1 + d * 0.35)),
  };
}
export function whereOf(p: StagePlan) { const w = WORLDS.find((x) => x.id === p.world)!; return p.remix ? `Remix · ${w.name}` : w.name; }
export function stageLabel(n: number) { return n > DESIGNED_STAGES ? `Remix ${n - DESIGNED_STAGES}` : `Stage ${n}`; }
