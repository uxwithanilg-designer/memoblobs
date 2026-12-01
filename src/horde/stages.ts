// Horde Breakers' stage plans. Every stage is a long push along one region's road: a run of sectors (hordes, runner
// rushes, brutes, a siege at a barricade, survivor rescues, bloaters, armoured riot zombies, spitters, crow swarms,
// crawlers) that roll straight into each other, then a boss. 1200 stages are designed (100 per region, getting harder
// all the way); after that the remix stages never end, each mixing a region, a time of day, a run of sectors and a
// boss by its own number, so no two feel the same. The bosses are named here too.
import { DESIGNED_STAGES, REGIONS, STAGES_PER_REGION, type BossKind, type RegionId, type TimeOfDay } from "./regions";

export type ZKind = "walker" | "runner" | "crawler" | "brute" | "bloater" | "spitter" | "armored" | "crow";
export type SectorKind = "horde" | "rush" | "brutes" | "siege" | "rescue" | "bloaters" | "armored" | "spitters" | "crows" | "crawlers" | "boss";
export interface SectorPlan { kind: SectorKind; title: string; place: string; hint: string; goal: number; time: TimeOfDay; mix: Partial<Record<ZKind, number>>; rate: number }
export interface StagePlan { n: number; region: RegionId; remix: boolean; d: number; name: string; sectors: SectorPlan[]; boss: { kind: BossKind; name: string }; seed: number }

export function rng(seed: number) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return (s >>> 8) / 16777216; }; }

const BOSS: Record<BossKind, string[]> = {
  brute: ["the Mountain", "Big Knuckles", "the Butcher King", "Old Ironjaw"],
  queen: ["the Bloat Queen", "Mother Pustule", "the Swollen Matron", "Lady Gasbag"],
  colossus: ["the Bone Colossus", "the Tall Man", "the Ribcage Giant", "Skeleton King"],
  worm: ["the Burrower", "the Grave Worm", "the Sandmaw", "the Hive Wyrm"],
  dozer: ["the Dozer", "Rusty Rampage", "the Wreck Rider", "Bulldozer Bill"],
};
const OP = ["Push", "Breakout", "Run", "Stand", "March", "Rescue", "Sweep", "Last Stand", "Gauntlet", "Siege", "Escape", "Holdout"];
export const KIND_TITLE: Record<SectorKind, string> = {
  horde: "Horde", rush: "Runner rush", brutes: "Brutes", siege: "Siege", rescue: "Rescue", bloaters: "Bloaters", armored: "Riot horde", spitters: "Spitters", crows: "Crow swarm", crawlers: "Crawlers", boss: "Boss",
};
const HINT: Record<SectorKind, string> = {
  horde: "A big horde is coming up the road — hold the line!",
  rush: "Runners! They're fast — keep shooting",
  brutes: "Brutes take a lot of bullets — use your bombs",
  siege: "Hold the barricade against a huge horde",
  rescue: "Shoot the cages to free survivors — they join your squad",
  bloaters: "Bloaters explode — shoot them before they get close",
  armored: "Riot zombies with shields — rockets and grenades work best",
  spitters: "Spitters throw acid — move left and right to dodge",
  crows: "Zombie crows dive from the sky",
  crawlers: "Crawlers are low and quick — watch the road",
  boss: "Shoot its glowing weak spots and dodge its attacks",
};
const MIX: Record<Exclude<SectorKind, "boss">, Partial<Record<ZKind, number>>> = {
  horde: { walker: 8, runner: 1, crawler: 1 },
  rush: { runner: 6, walker: 3 },
  brutes: { brute: 2, walker: 6, runner: 1 },
  siege: { walker: 6, runner: 2, brute: 1, bloater: 1 },
  rescue: { walker: 6, runner: 2 },
  bloaters: { bloater: 3, walker: 5 },
  armored: { armored: 3, walker: 5, runner: 1 },
  spitters: { spitter: 2, walker: 6 },
  crows: { crow: 4, walker: 5 },
  crawlers: { crawler: 5, walker: 4, runner: 1 },
};

/** how hard a stage is, 0 (stage 1) to 1 (the last designed stages and every remix) */
export function difficulty(n: number) { return n >= DESIGNED_STAGES ? 1 : Math.pow((n - 1) / (DESIGNED_STAGES - 1), 0.85); }
/** fire power: bullets hit harder as the stages go on, so the toughening horde stays fair */
export function firePower(n: number) { return 1 + Math.min(n, DESIGNED_STAGES) / 400 + Math.max(0, n - DESIGNED_STAGES) / 2000; }

const cache = new Map<number, StagePlan>();
export function stagePlan(n: number): StagePlan {
  n = Math.max(1, Math.floor(n));
  const hit = cache.get(n); if (hit) return hit;
  const remix = n > DESIGNED_STAGES;
  const seed = n * 6151 + 29;
  const R = rng(seed);
  const ri = remix ? Math.floor(R() * REGIONS.length) : Math.floor((n - 1) / STAGES_PER_REGION);
  const reg = REGIONS[ri];
  const d = difficulty(n);
  const count = 7 + Math.round(d * 4) + (n % 3 === 0 ? 1 : 0) + (remix ? 1 : 0);
  // the sectors: a horde first, then a shuffled run where no kind comes twice in a row, the new kinds unlocking early on
  const unlock: SectorKind[] = ["horde", "rush", "rescue", "brutes", "bloaters", "siege", "crawlers", "spitters", "crows", "armored"];
  const avail = unlock.slice(0, Math.min(unlock.length, 4 + Math.floor(n / 2)));
  const kinds: SectorKind[] = ["horde"];
  if (n === 1) kinds.push("rush", "rescue", "horde", "brutes", "rush");
  let sieges = 0;
  while (kinds.length < count) {
    let k = avail[Math.floor(R() * avail.length)];
    if (k === kinds[kinds.length - 1]) continue;
    if (k === "siege" && (sieges > 0 || kinds.length < 3)) k = "horde";
    if (k === "siege") sieges++;
    if (k === kinds[kinds.length - 1]) continue;
    kinds.push(k);
  }
  kinds.length = Math.min(kinds.length, count);
  const dark = reg.id === "cemetery" || reg.id === "carnival" || reg.id === "downtown";
  const times: TimeOfDay[] = dark ? ["dusk", "night", "night", "night"] : ["morning", "noon", "golden", "dusk", "night"];
  const t0 = dark ? 0 : Math.floor(R() * 2);
  const places = reg.places.slice().sort(() => R() - 0.5);
  const sectors: SectorPlan[] = kinds.map((kind, i) => {
    const ti = Math.min(times.length - 1, t0 + Math.floor((i / Math.max(1, count)) * (times.length - t0 - (dark ? 0 : 1.2))));
    return sectorOf(kind as Exclude<SectorKind, "boss">, d, n, places[i % places.length], times[ti], R);
  });
  const bk = reg.bosses[Math.floor(R() * reg.bosses.length)];
  const bossName = BOSS[bk][Math.floor(R() * BOSS[bk].length)];
  sectors.push({ kind: "boss", title: cap(bossName), place: places[count % places.length], hint: HINT.boss, goal: 1, time: dark ? "night" : R() < 0.5 ? "golden" : "dusk", mix: { walker: 6, runner: 2 }, rate: 0.5 + d * 0.6 });
  const name = `${OP[(n * 5 + ri) % OP.length]} at ${places[0]}`;
  const plan: StagePlan = { n, region: reg.id, remix, d, name: cap(name), sectors, boss: { kind: bk, name: bossName }, seed };
  cache.set(n, plan);
  if (cache.size > 64) cache.delete(cache.keys().next().value as number);
  return plan;
}
function cap(s: string) { return s.charAt(0).toUpperCase() + s.slice(1); }
function sectorOf(kind: Exclude<SectorKind, "boss">, d: number, n: number, place: string, time: TimeOfDay, R: () => number): SectorPlan {
  const j = R() * 0.2 - 0.1;
  const g = (a: number, b: number) => Math.max(1, Math.round((a + b * d) * (1 + j) * 7.5));
  // how many to put down: hordes are big, brutes and riot squads fewer but tougher
  const goal = kind === "horde" ? g(70, 150) : kind === "rush" ? g(60, 130) : kind === "brutes" ? g(40, 90) : kind === "siege" ? g(110, 220) : kind === "rescue" ? g(50, 110)
    : kind === "bloaters" ? g(50, 110) : kind === "armored" ? g(45, 100) : kind === "spitters" ? g(50, 110) : kind === "crows" ? g(55, 120) : g(60, 130);
  // the gentlest first stages: smaller sectors while you learn
  const k = n <= 3 ? 0.6 + n * 0.1 : 1;
  return { kind, title: `${KIND_TITLE[kind]} at ${place}`, place, hint: HINT[kind], goal: Math.round(goal * k), time, mix: MIX[kind], rate: (kind === "siege" ? 1.6 : kind === "rush" ? 1.3 : 1) * (0.9 + d * 1.6) };
}
export function whereOf(p: StagePlan) { const r = REGIONS.find((x) => x.id === p.region)!; return p.remix ? `Remix · ${r.name}` : r.name; }
export function stageLabel(n: number) { return n > DESIGNED_STAGES ? `Remix ${n - DESIGNED_STAGES}` : `Stage ${n}`; }
