// Rustbowl Derby — the stages. 20 arenas × 50 designed stages, then endless remix stages that mix two arenas (one's
// sky and stands with another's floor plan and hazards) with new seeds, so stage 1001 and on never feel like a replay.
// Every stage is one of eight event types; they come in one by one over the first stages and then rotate so two
// stages in a row are never the same. Each arena has a Juggernaut boss in its middle (stage 25) and at its end (50).
// Difficulty climbs with the stage number (stage 1 is a warm-up), reaches its full design level at stage 300 and keeps
// creeping up to stage 1000 and through the remix: more rivals, tougher and smarter rivals who gang up on you, smaller
// arenas, more hazards, fewer repair kits, shorter clocks and an earlier ring of fire.
import { Rng, clamp, hash } from "./core";
import { BOSSES, BOSS_BODIES, RIVAL_NAMES, type BossBody } from "./cars";
import { DESIGNED, PER_WORLD, WORLDS, type Shape } from "./worlds";

export type StageType = "derby" | "race" | "hunt" | "crown" | "survive" | "duel" | "bomb" | "boss";

export interface StageDef {
  n: number;
  /** the arena (sky, stands, music); w2: the remix partner (its floor plan, walls and hazards) */
  w: number; w2: number;
  local: number;
  type: StageType;
  /** difficulty: 0.08 at stage 1 → 1 at stage 300 → 1.15 at 1000 → 1.3 */
  d: number;
  seed: number;
  /** rival cars at the start (and how many can be out at once in hunt / survive) */
  rivals: number; maxAlive: number;
  shape: Shape;
  /** the arena's radius (m) */
  size: number;
  /** race: the place you need; hunt: wrecks you need; crown: seconds to hold the crown; survive: seconds to last */
  goal: number;
  laps: number;
  /** a clock (s) for hunt; 0 = none */
  clock: number;
  /** when the ring of fire starts closing in (s; 0 = never) */
  ringAt: number;
  mirror: boolean;
  remix: boolean;
  title: string;
  /** 0 = no boss, 1 = mid-arena Juggernaut, 2 = the arena's last one */
  boss: 0 | 1 | 2;
  bossName: string; bossBody: BossBody; bossHp: number;
  /** the named rival (duel) */
  rival: string;
}

export const TYPE_NAME: Record<StageType, string> = {
  derby: "Last Car Standing", race: "Crash Race", hunt: "Wreck Hunt", crown: "King of the Ring", survive: "Survival", duel: "Grudge Match", bomb: "Hot Bomb", boss: "Juggernaut",
};
export const TYPE_ICON: Record<StageType, string> = {
  derby: "💥", race: "🏁", hunt: "🎯", crown: "👑", survive: "⏱️", duel: "⚔️", bomb: "💣", boss: "🦖",
};
/** what you have to do, as one short line */
export function goalText(d: StageDef): string {
  switch (d.type) {
    case "derby": return `Wreck all ${d.rivals} rivals. Be the last car running!`;
    case "race": return d.goal === 1 ? `Win the ${d.laps}-lap crash race` : `Finish the ${d.laps}-lap crash race in the top ${d.goal}`;
    case "hunt": return `Wreck ${d.goal} cars before the clock runs out`;
    case "crown": return `Hold the crown zone for ${d.goal} seconds`;
    case "survive": return `Survive ${d.goal} seconds against the waves`;
    case "duel": return `Wreck ${d.rival} one on one`;
    case "bomb": return "Pass the bomb by ramming. Don't be holding it at zero!";
    case "boss": return `Wreck ${d.bossName}. Hit its sides and back, not its front!`;
  }
}
export const TYPE_TIP: Record<StageType, { icon: string; text: string }> = {
  derby: { icon: "💥", text: "Ram rivals in the side or back with your front end. Your front bumper is the strongest part of your car." },
  race: { icon: "🏁", text: "Crash Race: the track crosses itself. Watch the crossings, and shove rivals into the walls." },
  hunt: { icon: "🎯", text: "Wreck Hunt: new cars keep driving in. Finish off the smoking ones first." },
  crown: { icon: "👑", text: "King of the Ring: you only score while you're alone in the zone. Knock everyone else out of it!" },
  survive: { icon: "⏱️", text: "Survival: waves keep coming. Keep moving, grab repair kits and use the walls." },
  duel: { icon: "⚔️", text: "Grudge Match: one big rival. Dodge its charge, then hit it in the side." },
  bomb: { icon: "💣", text: "Hot Bomb: ram another car to pass the bomb. Holding it? Hunt someone down, fast!" },
  boss: { icon: "🦖", text: "Juggernaut: dodge its charge. When it hits a wall it's stunned — slam its glowing back!" },
};

const FULL = 300;
const ADJ = ["Rusty", "Crunch", "Smash", "Dented", "Twisted", "Burning", "Grinding", "Savage", "Mighty", "Scrap", "Iron", "Muddy", "Roaring", "Wild", "Crazy", "Thunder", "Brutal", "Lucky", "Crooked", "Midnight", "Blazing", "Steel", "Rowdy", "Gritty", "Busted", "Turbo", "Raging", "Wrecking", "Golden", "Final"];
const NOUN = ["Brawl", "Bash", "Rumble", "Showdown", "Pileup", "Mayhem", "Melee", "Slam", "Clash", "Jamboree", "Ruckus", "Stampede", "Riot", "Crunch", "Scrap", "Frenzy", "Bowl", "Pit", "Throwdown", "Carnage", "Chaos", "Grind", "Havoc", "Smashup", "Rally", "Dustup", "Bonanza", "Stomp", "Jam", "Fury"];
const ORDER: StageType[] = ["derby", "race", "hunt", "derby", "crown", "bomb", "survive", "derby", "duel", "race", "crown", "hunt", "derby", "bomb", "survive", "race"];
/** the first stages bring the event types in one by one */
const EARLY: StageType[] = ["derby", "derby", "race", "derby", "hunt", "duel", "derby", "crown", "race", "derby", "survive", "bomb", "derby", "hunt", "race", "crown", "duel", "derby", "bomb", "survive", "race", "derby", "hunt", "crown"];

function baseD(n: number) {
  if (n > DESIGNED) return 1.15 + Math.min(0.15, (n - DESIGNED) / 3000);
  const k = n / FULL;
  return k <= 1 ? 0.08 + 0.92 * Math.pow(k, 0.55) : 1 + 0.15 * Math.min(1, (n - FULL) / (DESIGNED - FULL));
}

function typeFor(n: number, w: number, local: number, r: Rng): StageType {
  if (n <= DESIGNED && (local === 25 || local === 50)) return "boss";
  if (n > DESIGNED && n % 25 === 0) return "boss";
  if (n <= EARLY.length) return EARLY[n - 1];
  if (n > DESIGNED) return r.pick(ORDER);
  const at = (k: number) => ORDER[((k + w * 5) % ORDER.length + ORDER.length) % ORDER.length];
  let t = at(n);
  const prev = local === 26 || local === 1 ? null : at(n - 1);
  if (t === prev) t = at(n + 1);
  return t;
}

export function stageDef(n: number): StageDef {
  n = Math.max(1, Math.floor(n));
  const remix = n > DESIGNED;
  const r = new Rng(hash(n, 0xd3b1, 7));
  let w: number, w2: number, local: number;
  if (!remix) { w = Math.floor((n - 1) / PER_WORLD); local = ((n - 1) % PER_WORLD) + 1; w2 = w; }
  else {
    const R = n - DESIGNED - 1;
    local = (R % PER_WORLD) + 1;
    w = hash(Math.floor(R / 7), 43) % WORLDS.length;
    w2 = (w + 1 + (hash(R, 89) % (WORLDS.length - 1))) % WORLDS.length;
  }
  const type = typeFor(n, w, local, r);
  let d = baseD(n);
  if (!remix) d += (local / PER_WORLD - 0.5) * 0.05;
  if (n <= 3) d = 0.06 + n * 0.02;
  d = clamp(d, 0.06, 1.3);
  const dk = Math.min(1, d), over = Math.max(0, d - 1);
  const boss: 0 | 1 | 2 = type !== "boss" ? 0 : remix ? (n % 50 === 0 ? 2 : 1) : local === 50 ? 2 : 1;
  // the field grows from 3 rivals at the start to 9 at full level
  const base = Math.round(3 + dk * 5 + over * 4);
  const rivals = type === "duel" ? 1 : type === "boss" ? (dk < 0.5 ? 0 : dk < 0.9 ? 1 : 2) : type === "race" ? Math.min(9, base + 1) : type === "bomb" ? Math.min(8, base) : type === "hunt" || type === "survive" ? Math.min(6, 2 + Math.round(dk * 3)) : type === "crown" ? Math.min(6, 2 + Math.round(dk * 3 + over * 2)) : Math.min(10, base);
  const maxAlive = type === "hunt" ? Math.min(7, 3 + Math.round(dk * 3)) : type === "survive" ? Math.min(7, 2 + Math.round(dk * 3 + over * 2)) : rivals;
  const W = WORLDS[remix ? w2 : w];
  const shape = type === "race" ? "eight" : type === "duel" ? r.pick(["bowl", "octagon", "square"] as const) : r.pick(W.shapes);
  // smaller arenas as it gets harder (more crashes, less room to breathe)
  const size = Math.round(type === "duel" ? 24 - dk * 3 : type === "boss" ? 40 - dk * 3 : (26 + Math.sqrt(rivals) * 5.5) * (1.05 - dk * 0.12));
  const goal = type === "race" ? (dk < 0.3 ? 3 : dk < 0.65 ? 2 : 1)
    : type === "hunt" ? Math.round(3 + dk * 4 + over * 3)
    : type === "crown" ? Math.round(15 + dk * 8 + over * 6)
    : type === "survive" ? Math.round(40 + dk * 35 + over * 15)
    : 0;
  const clock = type === "hunt" ? Math.round(70 + goal * 9 - dk * 10) : 0;
  const ringAt = type === "derby" || type === "bomb" ? Math.round(lerpN(140, 80, dk) - over * 20) : type === "duel" ? Math.round(lerpN(110, 70, dk)) : type === "survive" ? 0 : 0;
  const bw = remix ? w2 : w, B = BOSSES[bw % BOSSES.length];
  const bossName = boss === 2 ? `${B.name} MK II` : B.name;
  const bossHp = Math.round((boss === 2 ? 560 : 420) * (0.75 + dk * 0.5 + over * 0.3));
  const name = `${r.pick(ADJ)} ${r.pick(NOUN)}`;
  return {
    n, w, w2, local, type, d, seed: hash(n, 0x5eed, remix ? 3 : 1), rivals, maxAlive, shape, size, goal, laps: type === "race" ? 3 : 0, clock, ringAt,
    mirror: remix ? r.chance(0.5) : r.chance(0.3), remix,
    title: type === "boss" ? bossName : name, boss, bossName, bossBody: B.body, bossHp,
    rival: RIVAL_NAMES[hash(n, 0x71) % RIVAL_NAMES.length],
  };
}
const lerpN = (a: number, b: number, t: number) => a + (b - a) * t;

export function worldLabel(d: StageDef) {
  return d.remix ? `${WORLDS[d.w].name.split(" ")[0]} × ${WORLDS[d.w2].name.split(" ").slice(-1)[0]}` : WORLDS[d.w].name;
}
export { BOSS_BODIES };
