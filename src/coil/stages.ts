// Coilfeast — the stage plan. 1000 designed stages (20 worlds × 50), then endless remix stages that set two worlds'
// tables together, mix their hazards and pick fresh match types, so it never ends and never feels like a repeat.
// Every stage is one match with one goal; it gently opens with one new idea at a time, then every stage gets a little
// tougher: more rivals, smarter and bigger rivals, a bigger plate, tighter places to finish in, a faster zone.
import { DESIGNED, STAGES_PER_WORLD, WORLDS, type Mod } from "./worlds";
import { Rng, clamp, hash } from "./rng";

export type Kind = "grow" | "feast" | "takedown" | "arena" | "royale" | "team" | "plate" | "boss";

export interface StageDef {
  n: number;
  world: number;
  /** remix stages set a second world's table next to the first */
  world2: number;
  remix: boolean;
  kind: Kind;
  /** grow: length; feast: golden dishes; takedown: takedowns; plate: seconds; royale: the place to finish in (top N);
   *  arena: the place to finish in; team: 1; boss: 1 */
  target: number;
  /** a match clock (arena, team, plate stages get one too as a cap); 0 = none */
  limit: number;
  rivals: number;
  /** players per team in Team Clash (you included) */
  team: number;
  /** rival skill 0..1 */
  skill: number;
  /** difficulty 0..1 */
  d: number;
  /** the plate's radius */
  arena: number;
  mods: Mod[];
  boss: { tier: 1 | 2; hp: number; name: string; skin: number } | null;
  title: string;
}

export const KIND_INFO: Record<Kind, { icon: string; label: string; tip: string }> = {
  grow: { icon: "🐍", label: "Grow Sprint", tip: "Eat everything to grow. Reach the target length!" },
  feast: { icon: "🍽️", label: "Golden Feast", tip: "Golden dishes glow on the table. Eat them before the rivals do!" },
  takedown: { icon: "💥", label: "Takedowns", tip: "Get in front of a rival so its head hits your body. Boost to cut them off!" },
  arena: { icon: "🏆", label: "Arena Match", tip: "When the clock runs out, be high enough on the leaderboard." },
  royale: { icon: "🌀", label: "Royale", tip: "The safe zone keeps shrinking. Stay inside and be one of the last snakes left!" },
  team: { icon: "🤝", label: "Team Clash", tip: "Blue team vs red team. Grow your team bigger than theirs before time runs out." },
  plate: { icon: "👑", label: "King of the Plate", tip: "Stay on the golden plate with no rival on it. It moves now and then!" },
  boss: { icon: "💀", label: "Glutton King", tip: "Make the boss crash its head into your body. Never touch its head with yours!" },
};

/** when each kind first appears (gentle start: one new idea at a time) */
const FIRST: Record<Kind, number> = { grow: 1, feast: 2, takedown: 3, arena: 4, plate: 6, royale: 8, team: 11, boss: 25 };
const POOL: Kind[] = ["grow", "feast", "takedown", "arena", "royale", "team", "plate"];
const INTRO: Kind[] = ["grow", "feast", "takedown", "arena", "grow", "plate", "feast", "royale", "takedown", "arena", "team", "grow", "plate", "feast",
  "royale", "arena", "takedown", "team", "grow", "plate", "feast", "arena", "royale", "takedown", "boss", "team", "grow", "feast", "plate", "royale", "arena"];

/** difficulty: rises quickly at first, then slowly, with a breather every few stages */
export function difficulty(n: number): number {
  const base = 0.02 + 0.98 * (1 - Math.exp(-n / 520));
  const s = ((n - 1) % STAGES_PER_WORLD) + 1;
  const breather = s % 5 === 4 ? 0.88 : 1;
  return clamp(base * breather, 0, 1);
}

function targetFor(kind: Kind, d: number, s: number, r: Rng): { target: number; limit: number } {
  const v = 0.92 + r.next() * 0.2;
  const late = 1 + Math.min(1, s / 50) * 0.2;
  switch (kind) {
    case "grow": return { target: Math.round((45 + 170 * d) * v * late), limit: 0 };
    case "feast": return { target: Math.max(3, Math.round((3 + 6 * d) * v)), limit: 0 };
    case "takedown": return { target: Math.max(2, Math.round((2 + 5 * d) * v)), limit: 0 };
    case "arena": return { target: d < 0.15 ? 5 : d < 0.45 ? 3 : d < 0.8 ? 2 : 1, limit: Math.round(75 + 55 * d) };
    case "royale": return { target: d < 0.15 ? 4 : d < 0.4 ? 3 : d < 0.7 ? 2 : 1, limit: 0 };
    case "team": return { target: 1, limit: Math.round(80 + 45 * d) };
    case "plate": return { target: Math.round((16 + 36 * d) * v), limit: 0 };
    case "boss": return { target: 1, limit: 0 };
  }
}

function modsFor(worldMods: Mod[], s: number, r: Rng, extra: Mod[]): Mod[] {
  // the world's hazards come in slowly: none in its first stages, one, then all of them late in the world
  const k = s <= 3 ? 0 : s <= 15 ? 1 : s <= 32 ? Math.min(2, worldMods.length) : worldMods.length;
  const pick = r.shuffle([...worldMods]).slice(0, k);
  for (const m of extra) if (!pick.includes(m) && s > 20 && r.chance(0.3)) pick.push(m);
  return pick;
}

function rivalsFor(kind: Kind, d: number, team: number): number {
  switch (kind) {
    case "grow": return 4 + Math.round(7 * d);
    case "feast": return 4 + Math.round(6 * d);
    case "takedown": return 6 + Math.round(7 * d);
    case "arena": return 6 + Math.round(8 * d);
    case "royale": return 8 + Math.round(8 * d);
    case "team": return team * 2 - 1;
    case "plate": return 3 + Math.round(6 * d);
    case "boss": return 2 + Math.round(4 * d);
  }
}

function arenaFor(kind: Kind, d: number): number {
  const base = 560 + 880 * d;
  return Math.round(kind === "royale" ? base + 200 : kind === "team" ? base + 120 : kind === "plate" ? base * 0.85 : kind === "boss" ? 700 + 300 * d : base);
}

const teamSize = (d: number) => 3 + Math.round(3 * d);

/** the stage with this number (1-based). n > 1000 are remix stages, forever. */
export function stageDef(n: number): StageDef {
  n = Math.max(1, Math.floor(n));
  if (n > DESIGNED) return remixDef(n);
  const r = new Rng(hash(n, 0xc011));
  const wi = Math.floor((n - 1) / STAGES_PER_WORLD), s = ((n - 1) % STAGES_PER_WORLD) + 1, world = WORLDS[wi];
  const d = difficulty(n);
  let kind: Kind;
  let boss: StageDef["boss"] = null;
  if (s === 25 || s === 50) {
    kind = "boss";
    const tier = s === 50 ? 2 : 1;
    boss = { tier, hp: Math.round((tier === 2 ? 5 : 3) + d * (tier === 2 ? 4 : 3)), name: world.bosses[tier - 1], skin: world.bossSkin[tier - 1] };
  } else if (n <= INTRO.length) kind = INTRO[n - 1];
  else if (s === 1) kind = "grow";
  else {
    // a world-seeded rotation of the kinds, never the same kind twice in a row
    const open = POOL.filter((k) => FIRST[k] <= n);
    const order = new Rng(hash(wi, 0x77)).shuffle([...open]);
    kind = order[(s * 5 + wi * 3) % order.length];
    const prev = kindAt(n - 1);
    if (kind === prev) kind = order[(s * 5 + wi * 3 + 1) % order.length];
  }
  const { target, limit } = targetFor(kind, d, s, r);
  const prevMods = wi > 0 ? WORLDS[wi - 1].mods : [];
  const mods = kind === "boss" ? modsFor(world.mods, Math.min(s, 15), r, []) : modsFor(world.mods, s, r, prevMods);
  const team = kind === "team" ? teamSize(d) : 0;
  return {
    n, world: wi, world2: wi, remix: false, kind, target, limit,
    rivals: rivalsFor(kind, d, team), team, skill: clamp(0.12 + 0.78 * d + (s / 50) * 0.06, 0, 1), d,
    arena: arenaFor(kind, d), mods, boss,
    title: boss ? (boss.tier === 2 ? `${boss.name}, Glutton King of ${world.name}` : `${boss.name}, Glutton of ${world.name}`) : world.name,
  };
}

/** the kind of a designed stage (for "not twice in a row") */
function kindAt(n: number): Kind | null {
  if (n < 1 || n > DESIGNED) return null;
  const wi = Math.floor((n - 1) / STAGES_PER_WORLD), s = ((n - 1) % STAGES_PER_WORLD) + 1;
  if (s === 25 || s === 50) return "boss";
  if (n <= INTRO.length) return INTRO[n - 1];
  if (s === 1) return "grow";
  const open = POOL.filter((k) => FIRST[k] <= n);
  const order = new Rng(hash(wi, 0x77)).shuffle([...open]);
  return order[(s * 5 + wi * 3) % order.length];
}

const REMIX_WORDS = ["Midnight", "Spicy", "Double", "Golden", "Wild", "Sugar", "Royal", "Turbo", "Twisted", "Grand", "Mega", "Fusion"];
/** endless feast: two worlds' tables together, mixed hazards, fresh kinds; difficulty stays high but breathes */
function remixDef(n: number): StageDef {
  const r = new Rng(hash(n, 0xfea5));
  const k = n - DESIGNED;
  const a = r.int(0, WORLDS.length - 1);
  let b = r.int(0, WORLDS.length - 1); if (b === a) b = (a + 7) % WORLDS.length;
  const d = clamp(0.9 + 0.1 * Math.sin(k * 0.37) - (k % 5 === 4 ? 0.12 : 0), 0.72, 1);
  const isBoss = k % 25 === 0;
  let kind: Kind = isBoss ? "boss" : r.pick(POOL);
  const pr = new Rng(hash(n - 1, 0xfea5)); pr.int(0, 19); pr.int(0, 19);
  if (!isBoss && kind === pr.pick(POOL)) kind = POOL[(POOL.indexOf(kind) + 3) % POOL.length];
  const s = (k % 50) + 1;
  const { target, limit } = targetFor(kind, d, s, r);
  const mix = Array.from(new Set<Mod>([...WORLDS[a].mods, ...WORLDS[b].mods]));
  const mods = r.shuffle(mix).slice(0, r.int(1, Math.min(3, Math.max(1, mix.length))));
  const word = REMIX_WORDS[(k * 7) % REMIX_WORDS.length];
  const boss = isBoss ? { tier: 2 as const, hp: 8 + Math.min(5, Math.floor(k / 250)), name: `${word} ${WORLDS[a].bosses[1]}`, skin: WORLDS[a].bossSkin[r.int(0, 1)] } : null;
  const team = kind === "team" ? 6 : 0;
  return {
    n, world: a, world2: b, remix: true, kind, target, limit,
    rivals: rivalsFor(kind, d, team), team, skill: clamp(0.84 + r.next() * 0.16, 0, 1), d,
    arena: arenaFor(kind, d) + r.int(0, 160), mods, boss,
    title: boss ? boss.name : `${word} ${WORLDS[a].name.split(" ")[0]} · ${WORLDS[b].name.split(" ").slice(-1)[0]}`,
  };
}

/** the line under the stage name: what to do, with the number */
export function goalLine(s: StageDef): string {
  switch (s.kind) {
    case "grow": return `Grow to length ${s.target}`;
    case "feast": return `Eat ${s.target} golden ${WORLDS[s.world].golden === "cake" ? "cakes" : "dishes"}`;
    case "takedown": return `Take down ${s.target} rival snake${s.target > 1 ? "s" : ""}`;
    case "arena": return s.target === 1 ? `Be #1 when the ${s.limit}s match ends` : `Finish in the top ${s.target} in ${s.limit}s`;
    case "royale": return s.target === 1 ? "Be the last snake on the plate" : `Be one of the last ${s.target} snakes`;
    case "team": return `Out-grow the red team in ${s.limit}s`;
    case "plate": return `Hold the golden plate for ${s.target}s`;
    case "boss": return `Defeat ${s.boss?.name ?? "the Glutton"}`;
  }
}

export const worldOf = (n: number) => stageDef(n).world;
