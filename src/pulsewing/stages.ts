// Pulsewing GP — the stages. 20 worlds × 50 designed stages, then endless remix stages that mix two worlds, mirror the
// circuit and draw new seeds, so stage 1001 and on never feel like a replay. Every stage is one of eight race types;
// they come in one by one over the first stages and then rotate so two stages in a row are never the same type.
// Each world has a Titan boss in its middle (stage 25) and at its end (stage 50).
// Difficulty climbs with the stage number (gently at first: stage 1 is a warm-up), reaches its full design level at
// stage 300 and keeps creeping up to stage 1000 and through the remix: rival pace and aggression, how tight and twisty
// the circuit is (wall rides, corkscrews), how narrow, how many hazards and open edges, the place you need and the
// top speed: 420 km/h at stage 1, 650 km/h at full level, more in the remix.
import { Rng, clamp, hash } from "./core";
import { DESIGNED, PER_WORLD, WORLDS } from "./worlds";

export type StageType = "gp" | "ko" | "rush" | "duel" | "rings" | "melt" | "gauntlet" | "titan";

export interface StageDef {
  n: number;
  /** the world (sky, land, music); w2: the remix partner (its track colours and hazards) */
  w: number; w2: number;
  local: number;
  type: StageType;
  /** difficulty, 0.08 at stage 1 → 1 at stage 300 → 1.15 at 1000 → 1.3 */
  d: number;
  seed: number;
  /** ships on the grid, you included */
  riders: number;
  /** the finishing place you need (gp, gauntlet) */
  goal: number;
  laps: number;
  /** one lap of the circuit (metres) */
  lap: number;
  /** your top speed (m/s) */
  vTop: number;
  mirror: boolean;
  remix: boolean;
  title: string;
  /** 0 = no boss, 1 = mid-world Titan, 2 = the world's last Titan */
  boss: 0 | 1 | 2;
  bossName: string;
  bossHp: number;
  /** the named rival (duel) */
  rival: string;
}

export const TYPE_NAME: Record<StageType, string> = {
  gp: "Grand Prix", ko: "Knockout", rush: "Checkpoint Rush", duel: "Duel", rings: "Ring Run", melt: "Meltdown", gauntlet: "Gauntlet", titan: "Titan",
};
export const TYPE_ICON: Record<StageType, string> = {
  gp: "🏁", ko: "⛔", rush: "⏱️", duel: "⚔️", rings: "💫", melt: "🌋", gauntlet: "🛡️", titan: "🐉",
};
/** what you have to do, as one short line */
export function goalText(d: StageDef, target = 0): string {
  switch (d.type) {
    case "gp": return d.goal === 1 ? "Win the race" : `Finish in the top ${d.goal}`;
    case "ko": return "Last place is knocked out every lap. Survive!";
    case "rush": return "Hit the checkpoints before the clock runs out";
    case "duel": return `Beat ${d.rival} one on one`;
    case "rings": return `Score ${target || "enough"} points: arches, perfect rolls, orbs`;
    case "melt": return "The track is melting behind you. Stay ahead!";
    case "gauntlet": return `Survive the hazards and finish in the top ${d.goal}`;
    case "titan": return `Boost through ${d.bossName}'s core ${d.bossHp} times`;
  }
}
export const TYPE_TIP: Record<StageType, { icon: string; text: string }> = {
  gp: { icon: "🏁", text: "Fly in a rival's slipstream to fill your energy, then hold BOOST to blast past." },
  ko: { icon: "⛔", text: "Knockout: at the end of every lap the ship in last place is out. Stay out of last!" },
  rush: { icon: "⏱️", text: "Checkpoint Rush: every checkpoint adds time. Boost pads and arches save seconds." },
  duel: { icon: "⚔️", text: "Duel: one rival, one circuit. Roll into them to knock them off their line." },
  rings: { icon: "💫", text: "Ring Run: green arches, PERFECT ROLLS through the spiral gates and energy orbs all score." },
  melt: { icon: "🌋", text: "Meltdown: the track melts away behind you. Crashes cost time, so fly clean!" },
  gauntlet: { icon: "🛡️", text: "Gauntlet: the circuit is packed with hazards. Watch your hull and roll through the lasers." },
  titan: { icon: "🐉", text: "Titan: dodge its attacks. When its core drops to the track and glows, BOOST through it!" },
};

const FULL = 300;
const RIVALS = ["AXEL", "NOVA", "RYKER", "SOL", "VEGA", "KIRA", "DRAX", "LYRA", "ZANE", "ORION", "JETT", "MAKO", "RAVEN", "SKYE", "TITUS", "ECHO", "BLAZE", "IRIS", "KODA", "NYX", "STORM", "VIPER", "ASTRA", "FLINT"];
const BOSSES = ["MAGMAWYRM", "FROSTFANG", "DEEP LEVIATHAN", "DUNE COLOSSUS", "NEON HYDRA", "THUNDERBIRD", "IDOL GOLEM", "VOID SERPENT", "PRISM DRAKE", "HELIOS ENGINE", "AURORA WRAITH", "BLOSSOM ONI", "BOG BEHEMOTH", "LUNAR MANTIS", "RING REAPER", "VOLT TYRANT", "CORE TITAN", "GLACIER KRAKEN", "PHARAOH MECH", "RIFT EMPEROR"];
const ADJ = ["Blazing", "Silver", "Crimson", "Hyper", "Solar", "Rapid", "Iron", "Storm", "Golden", "Velvet", "Burning", "Frozen", "Thunder", "Shadow", "Neon", "Atomic", "Lunar", "Savage", "Crystal", "Turbo", "Wild", "Phantom", "Royal", "Molten", "Electric", "Cosmic", "Feral", "Swift", "Titan", "Final"];
const NOUN = ["Circuit", "Loop", "Spiral", "Canyon", "Run", "Ring", "Corkscrew", "Slipstream", "Rush", "Gauntlet", "Arc", "Orbit", "Vortex", "Sweep", "Chicane", "Drop", "Rift", "Strait", "Cyclone", "Comet", "Streak", "Dash", "Spire", "Halo", "Pass", "Track", "Crown", "Bend", "Twist", "Mile"];
const ORDER: StageType[] = ["gp", "ko", "rush", "gp", "rings", "duel", "melt", "gp", "gauntlet", "rush", "ko", "rings", "gp", "melt", "duel", "gauntlet"];
/** the first stages bring the race types in one by one */
const EARLY: StageType[] = ["gp", "gp", "gp", "ko", "gp", "duel", "gp", "rings", "ko", "gp", "rush", "duel", "gp", "rings", "melt", "gp", "ko", "gauntlet", "rush", "gp", "duel", "melt", "rings", "gauntlet"];

function baseD(n: number) {
  if (n > DESIGNED) return 1.15 + Math.min(0.15, (n - DESIGNED) / 3000);
  const k = n / FULL;
  return k <= 1 ? 0.08 + 0.92 * Math.pow(k, 0.55) : 1 + 0.15 * Math.min(1, (n - FULL) / (DESIGNED - FULL));
}

function typeFor(n: number, w: number, local: number, r: Rng): StageType {
  if (n <= DESIGNED && (local === 25 || local === 50)) return "titan";
  if (n > DESIGNED && n % 25 === 0) return "titan";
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
  const r = new Rng(hash(n, 0x9a1e, 11));
  let w: number, w2: number, local: number;
  if (!remix) { w = Math.floor((n - 1) / PER_WORLD); local = ((n - 1) % PER_WORLD) + 1; w2 = w; }
  else {
    const R = n - DESIGNED - 1;
    local = (R % PER_WORLD) + 1;
    w = hash(Math.floor(R / 7), 41) % WORLDS.length;
    w2 = (w + 1 + (hash(R, 87) % (WORLDS.length - 1))) % WORLDS.length;
  }
  const type = typeFor(n, w, local, r);
  let d = baseD(n);
  if (!remix) d += (local / PER_WORLD - 0.5) * 0.05;
  if (n <= 3) d = 0.06 + n * 0.02;
  d = clamp(d, 0.06, 1.3);
  const dk = Math.min(1, d);
  const boss: 0 | 1 | 2 = type !== "titan" ? 0 : remix ? (n % 50 === 0 ? 2 : 1) : local === 50 ? 2 : 1;
  const riders = type === "duel" ? 2 : type === "titan" ? 4 : type === "rush" || type === "rings" ? 5 : type === "ko" ? 7 : 6;
  const goal = type === "gauntlet" ? (dk < 0.5 ? 4 : 3) : type !== "gp" ? 1 : dk < 0.3 ? 3 : dk < 0.62 ? 2 : 1;
  const laps = type === "rush" || type === "rings" || type === "melt" ? 2 : type === "ko" ? riders - 3 : 3;
  // fast ships: 420 km/h at stage 1, 650 at d = 1; one lap is about 40 s at top speed, so a race is about 2 minutes
  const vTop = 117 + 64 * dk + Math.max(0, d - 1) * 25;
  const lap = Math.round(vTop * (36 + 8 * dk) * (type === "ko" ? 0.8 : 1) / 10) * 10;
  const name = `${r.pick(ADJ)} ${r.pick(NOUN)}`;
  const bw = remix ? w2 : w;
  const bossName = boss === 2 ? `${BOSSES[bw]} PRIME` : BOSSES[bw];
  return {
    n, w, w2, local, type, d, seed: hash(n, 0x5eed, remix ? 3 : 1), riders, goal, laps, lap, vTop,
    mirror: remix ? r.chance(0.5) : w % 2 === 1 && r.chance(0.35), remix,
    title: type === "titan" ? bossName : name, boss, bossName, bossHp: boss === 2 ? 5 + (dk > 0.6 ? 1 : 0) : 4 + (dk > 0.7 ? 1 : 0),
    rival: RIVALS[hash(n, 0x71) % RIVALS.length],
  };
}

export function worldLabel(d: StageDef) {
  return d.remix ? `${WORLDS[d.w].name.split(" ")[0]} × ${WORLDS[d.w2].name.split(" ").slice(-1)[0]}` : WORLDS[d.w].name;
}
export const RIVAL_NAMES = RIVALS;
