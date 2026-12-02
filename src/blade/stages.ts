// Stormblade Royale's stage plans. A stage is one war campaign across a realm: a run of battle rounds, each in its own
// ring of the battlefield, flowing straight into each other — a royale (be the last champion standing while the storm
// closes in), a horde (cut down the monster waves), hold the hill (stand in the crown circle until it's yours), a
// treasure hunt (smash the great chests before the rival champions do), a siege (topple the dark obelisks that call up
// monsters), a duel with a named warlord and his guards — and then a boss. 1,200 stages are designed (100 per realm,
// harder all the way); after that the remix stages never end, each mixing a realm, a time of day, a run of rounds and a
// boss by its own number, so no two feel the same.
import { DESIGNED_STAGES, REALMS, STAGES_PER_REALM, realmOf, type BossKind, type Mood, type MobKind, type RealmId } from "./realms";

export type RoundKind = "royale" | "horde" | "hill" | "treasure" | "siege" | "duel" | "boss";
export interface RoundPlan {
  kind: RoundKind; title: string; place: string; hint: string;
  /** rivals for a royale, kills for a horde, seconds for the hill, things for treasure / siege, guards for a duel */
  goal: number; rivals: number; mobs: Partial<Record<MobKind, number>>; rate: number; radius: number;
}
export interface StagePlan { n: number; realm: RealmId; remix: boolean; d: number; name: string; mood: Mood; rounds: RoundPlan[]; boss: { kind: BossKind; name: string }; seed: number }

export function rng(seed: number) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return (s >>> 8) / 16777216; }; }

export const BOSS_NAMES: Record<BossKind, string[]> = {
  behemoth: ["Gorvax the Behemoth", "the Infernal Brute", "Hellhorn", "the Burning Maw"],
  lich: ["the Lich of Ashes", "Mortheus", "the Bone Archon", "Grave-King Vael"],
  treant: ["Old Barkfather", "the Rootbound Titan", "Thornheart", "the Elder Treant"],
  wyrm: ["Skarvos the Wyrm", "the Storm Drake", "Nightwing", "the Crystal Wyrm"],
  colossus: ["the Stone Colossus", "Gatebreaker", "the Iron Titan", "Old Rumbleguard"],
  kraken: ["the Deep Kraken", "Mother Tide", "the Wreckmaker", "Thousand-Arms"],
};
const WARLORDS = ["Grimfang", "Lady Vesper", "Torvald", "Kael the Red", "Sister Nyra", "Bram Ironjaw", "Old Hask", "Zenna Storm", "Morrow", "The Pale Duke", "Raskal", "Ivy Thorn"];
const OP = ["War", "Siege", "Clash", "Raid", "Storm", "Reckoning", "March", "Last Stand", "Gauntlet", "Uprising", "Crusade", "Onslaught", "Bloodmoon", "Conquest"];
export const KIND_TITLE: Record<RoundKind, string> = {
  royale: "Royale", horde: "Horde", hill: "Hold the hill", treasure: "Treasure hunt", siege: "Siege", duel: "Duel", boss: "Boss",
};
const HINT: Record<RoundKind, string> = {
  royale: "Be the last champion standing — the storm closes in",
  horde: "Monster waves! Cut them all down",
  hill: "Stand in the crown circle until it's yours",
  treasure: "Smash the great chests before the rivals do",
  siege: "Topple the dark obelisks that call up monsters",
  duel: "A warlord challenges you — beat him and his guards",
  boss: "Watch the red marks, dodge, and strike back",
};
/** when each monster first turns up (stage) */
const FIRST: Record<MobKind, number> = { skeleton: 1, imp: 1, wolf: 1, spider: 1, slime: 1, bat: 2, cultist: 4, golem: 7 };

export function difficulty(n: number) { return n >= DESIGNED_STAGES ? 1 : Math.pow((n - 1) / (DESIGNED_STAGES - 1), 0.85); }
/** your hits get stronger as the stages go on, so the toughening enemies stay fair */
export function power(n: number) { return 1 + Math.min(n, DESIGNED_STAGES) / 260 + Math.max(0, n - DESIGNED_STAGES) / 1500; }
/** round sizes; tuned with the autopilot so a stage takes 20–30 minutes */
export const GOAL_K = 1.15;

const cache = new Map<number, StagePlan>();
export function stagePlan(n: number): StagePlan {
  n = Math.max(1, Math.floor(n));
  const hit = cache.get(n); if (hit) return hit;
  const remix = n > DESIGNED_STAGES;
  const seed = n * 6151 + 977;
  const R = rng(seed);
  const r = realmOf(n);
  const d = difficulty(n);
  const inRealm = remix ? 50 : ((n - 1) % STAGES_PER_REALM) + 1;
  const count = 10 + Math.round(d * 5) + (n % 3 === 0 ? 1 : 0) + (remix ? 1 : 0);
  const unlock: RoundKind[] = ["royale", "horde", "treasure", "hill", "siege", "duel"];
  const avail = unlock.slice(0, Math.min(unlock.length, 3 + Math.floor(n / 2)));
  const kinds: RoundKind[] = ["horde"];
  if (n === 1) kinds.push("royale", "treasure", "horde", "royale", "treasure");
  let duels = 0;
  while (kinds.length < count) {
    const k = avail[Math.floor(R() * avail.length)];
    if (k === kinds[kinds.length - 1]) continue;
    if (k === "duel" && duels >= 2) continue;
    if (k === "duel") duels++;
    kinds.push(k);
  }
  kinds.length = Math.min(kinds.length, count);
  const moods: Mood[] = r.id === "crystal" || r.id === "void" ? ["night", "night", "storm"] : ["day", "dusk", "day", "night", "storm", "dusk"];
  const mood = n === 1 ? "day" : moods[Math.floor(R() * moods.length)];
  const places = r.places.slice().sort(() => R() - 0.5);
  const mobs = r.mobs.filter((m, i) => i < 2 + Math.floor(inRealm / 3) && n >= FIRST[m]);
  if (!mobs.length) mobs.push(r.mobs[0]);
  const rounds = kinds.map((k, i) => roundOf(k as Exclude<RoundKind, "boss">, d, n, places[i % places.length], mobs, R));
  const bk = r.bosses[Math.floor(R() * 2)];
  const bossName = BOSS_NAMES[bk][Math.floor(R() * BOSS_NAMES[bk].length)];
  const bm: Partial<Record<MobKind, number>> = {}; for (const m of mobs.slice(0, 3)) bm[m] = 1;
  rounds.push({ kind: "boss", title: cap(bossName), place: places[count % places.length], hint: HINT.boss, goal: 1, rivals: 0, mobs: bm, rate: 0.45 + d * 0.5, radius: 30 });
  const name = `${OP[(n * 5 + REALMS.indexOf(r)) % OP.length]} at ${places[0]}`;
  const plan: StagePlan = { n, realm: r.id, remix, d, name, mood, rounds, boss: { kind: bk, name: bossName }, seed };
  cache.set(n, plan);
  if (cache.size > 64) cache.delete(cache.keys().next().value as number);
  return plan;
}
function cap(s: string) { return s.charAt(0).toUpperCase() + s.slice(1); }
export function warlordName(n: number, i: number) { return WARLORDS[(n * 7 + i * 3) % WARLORDS.length]; }
function roundOf(kind: Exclude<RoundKind, "boss">, d: number, n: number, place: string, mobs: MobKind[], R: () => number): RoundPlan {
  const j = R() * 0.2 - 0.1, soft = n <= 3 ? 0.85 + n * 0.05 : 1;
  const g = (a: number, b: number) => Math.max(1, Math.round((a + b * d) * (1 + j) * GOAL_K * soft));
  const rivals = kind === "royale" ? 10 + Math.round(d * 10) + Math.floor(R() * 3) : kind === "treasure" || kind === "hill" ? 3 + Math.round(d * 4) : kind === "duel" ? 1 : 0;
  const goal = kind === "royale" ? rivals : kind === "horde" ? g(170, 190) : kind === "hill" ? g(100, 70) : kind === "treasure" ? g(9, 5) : kind === "siege" ? g(4, 3) : g(4, 8);
  const mix: Partial<Record<MobKind, number>> = {};
  for (const m of mobs) mix[m] = 1 + Math.floor(R() * 3);
  const rate = (kind === "horde" ? 1.4 : kind === "siege" ? 0.9 : kind === "royale" ? 0.35 : kind === "duel" ? 0.5 : 0.7) * (0.9 + d * 1.4);
  const radius = kind === "royale" ? 34 : kind === "horde" ? 24 : kind === "duel" ? 20 : 28;
  return { kind, title: `${KIND_TITLE[kind]} · ${place}`, place, hint: HINT[kind], goal, rivals, mobs: mix, rate, radius };
}
export function whereOf(p: StagePlan) { const r = REALMS.find((x) => x.id === p.realm)!; return p.remix ? `Remix · ${r.name}` : r.name; }
export function stageLabel(n: number) { return n > DESIGNED_STAGES ? `Remix ${n - DESIGNED_STAGES}` : `Stage ${n}`; }
