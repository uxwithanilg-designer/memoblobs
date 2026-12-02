// Stickman Neonstrike's stage plans. A stage is one long run through a world, made of zones that roll straight into
// each other — assaults up the street, lockdowns behind laser walls, sniper nests, drone swarms, hostage rescues,
// defending a data core, blowing up reactor pylons, ninja ambushes, brute squads, a duel with an elite blade master —
// and then a boss. 1,200 stages are designed (100 per world, harder all the way); after that the remix stages never end,
// each mixing a world, a mood, a run of zones and a boss by its own number, so no two feel the same.
import { DESIGNED_STAGES, REGIONS, STAGES_PER_REGION, type BossKind, type Mood, type RegionId } from "./regions";

export type EKind = "grunt" | "blade" | "gunner" | "shield" | "ninja" | "brute" | "bomber" | "sniper" | "drone" | "jet" | "elite";
export type ZoneKind = "assault" | "lockdown" | "snipers" | "drones" | "rescue" | "defend" | "sabotage" | "ninjas" | "brutes" | "elite" | "boss";
export interface ZonePlan { kind: ZoneKind; title: string; place: string; hint: string; goal: number; mix: Partial<Record<EKind, number>>; rate: number; extra: number }
export interface StagePlan { n: number; region: RegionId; remix: boolean; d: number; name: string; mood: Mood; zones: ZonePlan[]; boss: { kind: BossKind; name: string }; seed: number }

export function rng(seed: number) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return (s >>> 8) / 16777216; }; }

const BOSS: Record<BossKind, string[]> = {
  titan: ["Colossus Prime", "the Giant Blade", "Big Shadow", "the Tower"],
  warlord: ["Warlord Kragg", "the Iron Wall", "General Bastion", "the Hammerlord"],
  twins: ["the Mirror Twins", "Flash & Flicker", "the Duo Blades", "Kira and Kai"],
  mech: ["the Strider Mk.IV", "Ironwalker", "the Crusher Rig", "Unit Zero"],
  wyrm: ["the Data Wyrm", "the Coil", "Serpentine", "the Sky Eel"],
};
const OP = ["Strike", "Breach", "Run", "Raid", "Storm", "Rescue", "Sweep", "Last Stand", "Gauntlet", "Siege", "Escape", "Takedown"];
export const KIND_TITLE: Record<ZoneKind, string> = {
  assault: "Assault", lockdown: "Lockdown", snipers: "Sniper nest", drones: "Drone swarm", rescue: "Rescue", defend: "Defend the core", sabotage: "Sabotage",
  ninjas: "Ninja ambush", brutes: "Brutes", elite: "Elite duel", boss: "Boss",
};
const HINT: Record<ZoneKind, string> = {
  assault: "Push up the street — slash, shoot and keep moving",
  lockdown: "Laser walls! Beat every wave to open them",
  snipers: "Snipers aim a red laser — jump or dash when it locks on",
  drones: "Drones fly high — your gun hits them, jump to slash",
  rescue: "Break the cages — freed stickmen fight beside you",
  defend: "Keep them away from the data core",
  sabotage: "Destroy the reactor pylons",
  ninjas: "Ninjas dash in fast — slash right back",
  brutes: "Brutes hit hard — dodge the slam, then strike",
  elite: "A blade master! Watch the flash, dash past, strike",
  boss: "Dodge the red marks, hit hard when it staggers",
};
const MIX: Record<Exclude<ZoneKind, "boss">, Partial<Record<EKind, number>>> = {
  assault: { grunt: 6, blade: 3, gunner: 2, shield: 1 },
  lockdown: { grunt: 5, blade: 3, gunner: 2, ninja: 1, bomber: 1 },
  snipers: { sniper: 2, gunner: 3, grunt: 4 },
  drones: { drone: 3, jet: 1, grunt: 4, gunner: 1 },
  rescue: { grunt: 5, blade: 3, gunner: 2 },
  defend: { grunt: 6, blade: 2, bomber: 1, shield: 1 },
  sabotage: { blade: 3, gunner: 3, shield: 2, grunt: 3 },
  ninjas: { ninja: 4, blade: 3, grunt: 2 },
  brutes: { brute: 2, grunt: 5, shield: 1 },
  elite: { grunt: 4, blade: 3 },
};
/** when each enemy first turns up */
const FIRST: Record<EKind, number> = { grunt: 1, blade: 1, gunner: 2, ninja: 3, shield: 4, brute: 5, bomber: 6, sniper: 7, drone: 9, jet: 13, elite: 1 };

/** how hard a stage is, 0 (stage 1) to 1 (the last designed stages and every remix) */
export function difficulty(n: number) { return n >= DESIGNED_STAGES ? 1 : Math.pow((n - 1) / (DESIGNED_STAGES - 1), 0.85); }
/** your hits get stronger as the stages go on, so the toughening enemies stay fair */
export function power(n: number) { return 1 + Math.min(n, DESIGNED_STAGES) / 300 + Math.max(0, n - DESIGNED_STAGES) / 1600; }
/** zone sizes; tuned with the autopilot so a stage takes 20–30 minutes */
export const GOAL_K = 7.6;

const cache = new Map<number, StagePlan>();
export function stagePlan(n: number): StagePlan {
  n = Math.max(1, Math.floor(n));
  const hit = cache.get(n); if (hit) return hit;
  const remix = n > DESIGNED_STAGES;
  const seed = n * 7919 + 101;
  const R = rng(seed);
  const ri = remix ? Math.floor(R() * REGIONS.length) : Math.floor((n - 1) / STAGES_PER_REGION);
  const reg = REGIONS[ri];
  const d = difficulty(n);
  const count = 7 + Math.round(d * 4) + (n % 3 === 0 ? 1 : 0) + (remix ? 1 : 0);
  const unlock: ZoneKind[] = ["assault", "lockdown", "rescue", "ninjas", "snipers", "brutes", "drones", "defend", "sabotage", "elite"];
  const avail = unlock.slice(0, Math.min(unlock.length, 3 + Math.floor(n / 2)));
  const kinds: ZoneKind[] = ["assault"];
  if (n === 1) kinds.push("lockdown", "rescue", "assault", "lockdown", "assault");
  let big = 0;
  while (kinds.length < count) {
    const k = avail[Math.floor(R() * avail.length)];
    if (k === kinds[kinds.length - 1]) continue;
    if ((k === "elite" || k === "defend") && big >= 2) continue;
    if (k === "elite" || k === "defend") big++;
    kinds.push(k);
  }
  kinds.length = Math.min(kinds.length, count);
  const moods: Mood[] = reg.id === "void" || reg.id === "rain" || reg.id === "sewer" ? ["night", "storm", "night", "dusk"] : ["dusk", "night", "dawn", "storm", "dusk"];
  const mood = moods[Math.floor(R() * moods.length)];
  const places = reg.places.slice().sort(() => R() - 0.5);
  const zones: ZonePlan[] = kinds.map((kind, i) => zoneOf(kind as Exclude<ZoneKind, "boss">, d, n, places[i % places.length], R));
  const bk = reg.bosses[Math.floor(R() * reg.bosses.length)];
  const bossName = BOSS[bk][Math.floor(R() * BOSS[bk].length)];
  zones.push({ kind: "boss", title: cap(bossName), place: places[count % places.length], hint: HINT.boss, goal: 1, mix: { grunt: 6, blade: 2 }, rate: 0.5 + d * 0.5, extra: 0 });
  const name = `Operation ${OP[(n * 5 + ri) % OP.length]}: ${places[0]}`;
  const plan: StagePlan = { n, region: reg.id, remix, d, name, mood, zones, boss: { kind: bk, name: bossName }, seed };
  cache.set(n, plan);
  if (cache.size > 64) cache.delete(cache.keys().next().value as number);
  return plan;
}
function cap(s: string) { return s.charAt(0).toUpperCase() + s.slice(1); }
function zoneOf(kind: Exclude<ZoneKind, "boss">, d: number, n: number, place: string, R: () => number): ZonePlan {
  const j = R() * 0.2 - 0.1;
  const g = (a: number, b: number) => Math.max(1, Math.round((a + b * d) * (1 + j) * GOAL_K));
  const goal = kind === "assault" ? g(60, 130) : kind === "lockdown" ? g(55, 120) : kind === "snipers" ? g(40, 90) : kind === "drones" ? g(45, 100) : kind === "rescue" ? g(45, 100)
    : kind === "defend" ? g(45, 100) : kind === "sabotage" ? g(40, 90) : kind === "ninjas" ? g(45, 100) : kind === "brutes" ? g(35, 80) : g(30, 60);
  // the first stages are gentler while you learn
  const k = n <= 3 ? 0.55 + n * 0.1 : 1;
  // the enemies this zone can bring, only the ones that have turned up by now
  const mix: Partial<Record<EKind, number>> = {};
  for (const [e, w] of Object.entries(MIX[kind]) as [EKind, number][]) if (n >= FIRST[e] || kind === "snipers" || kind === "drones" || kind === "brutes" || kind === "ninjas") mix[e] = w;
  if (n >= FIRST.bomber && kind !== "drones" && R() < 0.4) mix.bomber = 1;
  if (n >= FIRST.shield && R() < 0.35) mix.shield = (mix.shield ?? 0) + 1;
  // extra: how many cages, pylons or elites the zone has
  const extra = kind === "rescue" ? 3 + Math.round(d * 3) : kind === "sabotage" ? 3 + Math.round(d * 2) : kind === "elite" ? 1 + Math.round(d * 2) : 0;
  return { kind, title: `${KIND_TITLE[kind]} at ${place}`, place, hint: HINT[kind], goal: Math.round(goal * k), mix, rate: (kind === "lockdown" || kind === "defend" ? 1.3 : kind === "ninjas" ? 1.2 : 1) * (0.9 + d * 1.5), extra };
}
export function whereOf(p: StagePlan) { const r = REGIONS.find((x) => x.id === p.region)!; return p.remix ? `Remix · ${r.name}` : r.name; }
export function stageLabel(n: number) { return n > DESIGNED_STAGES ? `Remix ${n - DESIGNED_STAGES}` : `Stage ${n}`; }
