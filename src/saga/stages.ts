// Pixel Snake Saga — the stage plan. 1000 designed stages (20 lands × 50), then an endless saga of remix stages that
// blend two lands, mix their weather and pick fresh goals, so it never ends and never feels like a repeat.
// Every stage has one goal (its target); the stage is complete only when the target is reached.
import { DESIGNED, LANDS, STAGES_PER_LAND, type Mod } from "./lands";
import { Rng, clamp, hash } from "./rng";

export type Goal = "grow" | "feast" | "hunt" | "gems" | "rescue" | "rings" | "crown" | "survive" | "coins" | "lasso" | "king" | "boss";

export interface StageDef {
  n: number;
  land: number;
  /** remix stages paint the arena with a second land's colours */
  land2: number;
  remix: boolean;
  goal: Goal;
  target: number;
  /** a time limit (seconds) for ring runs; 0 = none */
  limit: number;
  rivals: number;
  /** rival skill 0..1 */
  skill: number;
  /** difficulty 0..1 */
  d: number;
  arena: number;
  mods: Mod[];
  boss: { tier: 1 | 2; hp: number; name: string; hero: number } | null;
  title: string;
}

export const GOAL_INFO: Record<Goal, { icon: string; label: string; tip: string }> = {
  grow: { icon: "🐍", label: "Grow to length", tip: "Eat food to grow longer. Reach the target length!" },
  feast: { icon: "🍎", label: "Eat feast fruit", tip: "Find and eat this land's feast fruit." },
  hunt: { icon: "⚔️", label: "Defeat rivals", tip: "Make rival snakes crash into your body." },
  gems: { icon: "💎", label: "Collect gems", tip: "Grab the shining gems all over the arena." },
  rescue: { icon: "🐣", label: "Rescue snakelings", tip: "Touch lost snakelings so they follow you, then bring them to the nest." },
  rings: { icon: "⭕", label: "Fly through rings", tip: "Race through the glowing rings in order before time runs out." },
  crown: { icon: "👑", label: "Hold the crown zone", tip: "Stay inside the golden zone. Rivals want it too!" },
  survive: { icon: "⛈️", label: "Survive the storm", tip: "Stay inside the safe circle and dodge falling rocks." },
  coins: { icon: "🪙", label: "Collect coins", tip: "Follow the coin trails and grab them all." },
  lasso: { icon: "🌀", label: "Loop the orbs", tip: "Circle around a glowing orb with your body to capture it." },
  king: { icon: "🏆", label: "Be the biggest snake", tip: "Become the longest snake in the arena and stay on top." },
  boss: { icon: "💀", label: "Defeat the boss", tip: "Make the boss crash its head into your body. Don't touch its head!" },
};

/** the goals a land mixes (boss stages are fixed at 25 and 50) */
const POOL: Goal[] = ["grow", "feast", "hunt", "gems", "rescue", "rings", "crown", "survive", "coins", "lasso", "king"];
/** when each goal first appears in the saga (gentle start: one new idea at a time) */
const FIRST: Record<Goal, number> = { grow: 1, feast: 2, coins: 3, gems: 4, hunt: 6, rings: 8, rescue: 11, crown: 14, lasso: 18, king: 22, survive: 31, boss: 25 };

/** difficulty: rises quickly at first, then slowly, with a breather every few stages */
export function difficulty(n: number): number {
  const base = 0.03 + 0.97 * (1 - Math.exp(-n / 280));
  const s = ((n - 1) % STAGES_PER_LAND) + 1;
  const breather = s % 5 === 4 ? 0.88 : 1;
  return clamp(base * breather, 0, 1);
}

function targetFor(goal: Goal, d: number, s: number, r: Rng, boss: boolean): { target: number; limit: number } {
  const v = 0.9 + r.next() * 0.25;
  const late = 1 + Math.min(1, s / 50) * 0.25;
  switch (goal) {
    case "grow": return { target: Math.round((34 + 150 * d) * v * late), limit: 0 };
    case "feast": return { target: Math.round((10 + 34 * d) * v * late), limit: 0 };
    case "hunt": return { target: Math.max(2, Math.round((2 + 11 * d) * v)), limit: 0 };
    case "gems": return { target: Math.round((10 + 36 * d) * v * late), limit: 0 };
    case "rescue": return { target: Math.max(3, Math.round((3 + 9 * d) * v)), limit: 0 };
    case "rings": { const t = Math.round((7 + 14 * d) * v); return { target: t, limit: Math.round(t * (10.5 - 3.5 * d)) + 8 }; }
    case "crown": return { target: Math.round((25 + 70 * d) * v), limit: 0 };
    case "survive": return { target: Math.round((45 + 100 * d) * v), limit: 0 };
    case "coins": return { target: Math.round((30 + 130 * d) * v * late), limit: 0 };
    case "lasso": return { target: Math.max(3, Math.round((3 + 10 * d) * v)), limit: 0 };
    case "king": return { target: Math.round((15 + 45 * d) * v), limit: 0 };
    case "boss": return { target: boss ? 1 : 1, limit: 0 };
  }
}

function modsFor(landMods: Mod[], s: number, r: Rng, extra: Mod[]): Mod[] {
  // the land's weather comes in slowly: none in the first stages, one, then all of them late in the land
  const k = s <= 2 ? 0 : s <= 12 ? 1 : s <= 30 ? Math.min(2, landMods.length) : landMods.length;
  const pick = r.shuffle([...landMods]).slice(0, k);
  for (const m of extra) if (!pick.includes(m) && r.chance(0.35)) pick.push(m);
  return pick;
}

/** the stage with this number (1-based). n > 1000 are remix stages, forever. */
export function stageDef(n: number): StageDef {
  n = Math.max(1, Math.floor(n));
  if (n > DESIGNED) return remixDef(n);
  const r = new Rng(hash(n, 0x5a6a));
  const li = Math.floor((n - 1) / STAGES_PER_LAND), s = ((n - 1) % STAGES_PER_LAND) + 1, land = LANDS[li];
  const d = difficulty(n);
  let goal: Goal;
  let boss: StageDef["boss"] = null;
  if (s === 25 || s === 50) {
    goal = "boss";
    const tier = s === 50 ? 2 : 1;
    boss = { tier, hp: Math.round((tier === 2 ? 5 : 3) + d * (tier === 2 ? 5 : 3)), name: land.bosses[tier - 1], hero: land.bossHero[tier - 1] };
  } else if (s === 1) goal = "grow";
  else {
    // a land-seeded rotation of the goals open so far, never the same goal twice in a row
    const open = POOL.filter((g) => FIRST[g] <= n);
    const order = new Rng(hash(li, 77)).shuffle([...open]);
    goal = order[(s * 7 + li * 3) % order.length];
    const prev = s > 1 && s !== 26 ? prevGoal(n - 1) : null;
    if (goal === prev) goal = order[(s * 7 + li * 3 + 1) % order.length];
  }
  // early stages: one new idea at a time, in order
  if (n <= 31 && !boss) {
    const intro: Goal[] = ["grow", "feast", "coins", "gems", "grow", "hunt", "feast", "rings", "coins", "gems", "rescue", "hunt", "grow", "crown", "rings", "gems", "feast", "lasso", "hunt", "coins", "rescue", "king", "crown", "gems", "boss", "lasso", "rings", "feast", "king", "hunt", "survive"];
    goal = intro[n - 1];
  }
  const { target, limit } = targetFor(goal, d, s, r, !!boss);
  const prevLandMods = li > 0 ? LANDS[li - 1].mods : [];
  const mods = goal === "survive" ? Array.from(new Set<Mod>(["storm", ...modsFor(land.mods, s, r, prevLandMods)])) : modsFor(land.mods, s, r, prevLandMods);
  const rivals = boss ? 2 + Math.round(4 * d) : 3 + Math.round(10 * d) + (goal === "hunt" || goal === "king" ? 2 : 0);
  return {
    n, land: li, land2: li, remix: false, goal, target, limit,
    rivals, skill: clamp(0.15 + 0.75 * d + (s / 50) * 0.08, 0, 1), d,
    arena: Math.round(620 + 980 * d + (goal === "rings" || goal === "rescue" ? 160 : 0)),
    mods, boss, title: boss ? (boss.tier === 2 ? `${boss.name}, Warden of ${land.name}` : `${boss.name}, Guardian of ${land.name}`) : land.name,
  };
}

function prevGoal(n: number): Goal | null {
  if (n < 1) return null;
  const li = Math.floor((n - 1) / STAGES_PER_LAND), s = ((n - 1) % STAGES_PER_LAND) + 1;
  if (s === 25 || s === 50) return "boss";
  if (s === 1) return "grow";
  const open = POOL.filter((g) => FIRST[g] <= n);
  const order = new Rng(hash(li, 77)).shuffle([...open]);
  return order[(s * 7 + li * 3) % order.length];
}

const REMIX_WORDS = ["Twilight", "Echo", "Mirror", "Wild", "Golden", "Shadow", "Prism", "Storm", "Dream", "Frenzy", "Hyper", "Ancient"];
/** endless saga: two lands blended, mixed weather, fresh goals; difficulty stays high but breathes */
function remixDef(n: number): StageDef {
  const r = new Rng(hash(n, 0xbeef));
  const k = n - DESIGNED;
  const a = r.int(0, LANDS.length - 1);
  let b = r.int(0, LANDS.length - 1); if (b === a) b = (a + 7) % LANDS.length;
  const d = clamp(0.9 + 0.1 * Math.sin(k * 0.37) - (k % 5 === 4 ? 0.12 : 0), 0.7, 1);
  const isBoss = k % 25 === 0;
  let goal: Goal = isBoss ? "boss" : r.pick(POOL);
  const prev = new Rng(hash(n - 1, 0xbeef)); prev.int(0, 19); prev.int(0, 19);
  if (!isBoss && goal === prev.pick(POOL)) goal = POOL[(POOL.indexOf(goal) + 3) % POOL.length];
  const s = (k % 50) + 1;
  const { target, limit } = targetFor(goal, d, s, r, isBoss);
  const mix = Array.from(new Set<Mod>([...LANDS[a].mods, ...LANDS[b].mods]));
  const mods = r.shuffle(mix).slice(0, r.int(1, Math.min(3, Math.max(1, mix.length))));
  if (goal === "survive" && !mods.includes("storm")) mods.push("storm");
  const bh = r.int(0, 11);
  const boss = isBoss ? { tier: 2 as const, hp: 9 + Math.min(6, Math.floor(k / 200)), name: `${REMIX_WORDS[k % REMIX_WORDS.length]} ${LANDS[a].bosses[1]}`, hero: bh } : null;
  return {
    n, land: a, land2: b, remix: true, goal, target, limit,
    rivals: boss ? 5 : 10 + r.int(0, 4) + (goal === "hunt" || goal === "king" ? 2 : 0), skill: clamp(0.8 + r.next() * 0.2, 0, 1), d,
    arena: 1500 + r.int(0, 300) + (goal === "rings" || goal === "rescue" ? 160 : 0), mods, boss,
    title: boss ? boss.name : `${REMIX_WORDS[(k * 7) % REMIX_WORDS.length]} ${LANDS[a].name.split(" ")[0]} · ${LANDS[b].name.split(" ").slice(-1)[0]}`,
  };
}

/** the line under the stage name: what to do, with the number */
export function goalLine(s: StageDef): string {
  const L = LANDS[s.land];
  switch (s.goal) {
    case "grow": return `Grow to length ${s.target}`;
    case "feast": return `Eat ${s.target} ${L.fruit.name.toLowerCase()}${s.target > 1 ? "s" : ""}`;
    case "hunt": return `Defeat ${s.target} rival snake${s.target > 1 ? "s" : ""}`;
    case "gems": return `Collect ${s.target} gems`;
    case "rescue": return `Rescue ${s.target} snakelings`;
    case "rings": return `Fly through ${s.target} rings in ${s.limit}s`;
    case "crown": return `Hold the crown zone for ${s.target}s`;
    case "survive": return `Survive the storm for ${s.target}s`;
    case "coins": return `Collect ${s.target} coins`;
    case "lasso": return `Loop ${s.target} glowing orbs`;
    case "king": return `Be the biggest snake for ${s.target}s`;
    case "boss": return `Defeat ${s.boss?.name ?? "the boss"}`;
  }
}

export const landOf = (n: number) => (n > DESIGNED ? stageDef(n).land : Math.floor((n - 1) / STAGES_PER_LAND));
