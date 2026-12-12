// Codefall Racer — the stages. 20 worlds × 50 designed stages, then endless remix stages that mix two worlds, mirror
// the track and draw new seeds, so stage 1001 and on never feel like a replay. Every stage is one of eight race types;
// they unlock one by one over the first 20 stages and then rotate so two stages in a row are never the same type.
// Each world has a Sentinel boss in its middle (stage 25) and at its end (stage 50).
// Difficulty climbs with the stage number (gently at first: stage 1 is a tutorial ride), reaches its full design
// level at stage 300 and keeps creeping up to stage 1000 and through the remix: rival pace, how tight the corners
// are, how many hazards, how much of the road has rails, the finishing place you need and the top speed. The bikes
// are fast from the start (230 km/h) and reach 325 km/h at full level; the roads are long (9 km at stage 1, 17+ later).
import { Rng, clamp, hash } from "./core";
import { DESIGNED, PER_WORLD, WORLDS } from "./worlds";

export type StageType = "sprint" | "delete" | "gates" | "heist" | "pursuit" | "collapse" | "duel" | "boss";

export interface StageDef {
  n: number;
  /** the world (its look and music); w2: the remix partner (its road and code) */
  w: number; w2: number;
  local: number;
  type: StageType;
  /** difficulty, 0.08 at stage 1 → 1 at stage 300 → 1.15 at 1000 → 1.3 */
  d: number;
  seed: number;
  /** riders on the grid, you included */
  riders: number;
  /** the finishing place you need (sprint) */
  goal: number;
  /** track length in metres */
  length: number;
  /** your top speed (m/s) */
  vTop: number;
  mirror: boolean;
  remix: boolean;
  title: string;
  /** 0 = no boss, 1 = mid-world Sentinel, 2 = the world's last Sentinel */
  boss: 0 | 1 | 2;
  bossName: string;
  bossHp: number;
  /** the named rival (duel, pursuit) */
  rival: string;
}

export const TYPE_NAME: Record<StageType, string> = {
  sprint: "Sprint", delete: "Delete Run", gates: "Uplink Gates", heist: "Data Heist", pursuit: "Pursuit", collapse: "Collapse", duel: "Duel", boss: "Sentinel",
};
export const TYPE_ICON: Record<StageType, string> = {
  sprint: "🏁", delete: "⛔", gates: "⏱️", heist: "💠", pursuit: "🎯", collapse: "🌋", duel: "⚔️", boss: "👁️",
};
/** what you have to do, as one short line */
export function goalText(d: StageDef, target = 0): string {
  switch (d.type) {
    case "sprint": return d.goal === 1 ? "Win the race" : `Finish in the top ${d.goal}`;
    case "delete": return "The last rider is deleted every few seconds. Don't be last!";
    case "gates": return "Reach each uplink gate before the clock runs out";
    case "heist": return `Grab ${target || "enough"} data shards before the finish`;
    case "pursuit": return `Catch ${d.rival} and hit them with OVERCLOCK`;
    case "collapse": return "The road is deleting behind you. Stay ahead!";
    case "duel": return `Beat ${d.rival} one on one`;
    case "boss": return `Hit ${d.bossName} ${d.bossHp} times with OVERCLOCK`;
  }
}
export const TYPE_TIP: Record<StageType, { icon: string; text: string }> = {
  sprint: { icon: "🏁", text: "Ride in a rival's light trail to draft: you go faster and charge OVERCLOCK." },
  delete: { icon: "⛔", text: "Delete Run: every few seconds the rider in last place is deleted. Keep out of last!" },
  gates: { icon: "⏱️", text: "Uplink Gates: each gate adds time to the clock. Boost pads and drafting save seconds." },
  heist: { icon: "💠", text: "Data Heist: grab the glowing shards. You need enough of them by the finish line." },
  pursuit: { icon: "🎯", text: "Pursuit: draft and boost to catch the rogue rider, then OVERCLOCK into them." },
  collapse: { icon: "🌋", text: "Collapse: the road falls away behind you. Crashes cost time, so ride clean!" },
  duel: { icon: "⚔️", text: "Duel: one rival, one road. Use their trail to draft past them." },
  boss: { icon: "👁️", text: "Sentinel: dodge its attacks. When its core glows, OVERCLOCK into it!" },
};

const FULL = 300;
const RIVALS = ["VEXA", "K-0", "NULLBYTE", "ORIN", "PIXL", "JUNO", "RAZOR", "HALO", "ECHO-9", "SABLE", "NYX", "BOLT", "ZERO", "CYPHER", "KAI", "LUMA", "TANGO", "VOLT", "RIFT", "ONYX", "MIRA", "DASH", "GLINT", "QUBIT"];
const BOSSES = ["RAIN WARDEN", "GRID HUNTER", "DUSK STALKER", "TERMINUS", "FROST DAEMON", "BLAZE WALL", "QUANTA", "GILDED CORE", "TIDE ENGINE", "VINE HYDRA", "SAND SPHINX", "HIGH SCORE", "NULL KING", "PRISMATA", "THUNDERHEAD", "BLOSSOM SHADE", "VENOM VAT", "REFLEKTOR", "SUNFORGE", "ROOT ADMIN"];
const ADJ = ["Neon", "Binary", "Ghost", "Static", "Silent", "Midnight", "Hollow", "Prime", "Rogue", "Fractal", "Echo", "Zero", "Hyper", "Lucid", "Feral", "Vapor", "Quantum", "Broken", "Wired", "Crystal", "Lost", "Final", "Shadow", "Turbo", "Glass", "Hidden", "Burning", "Frozen", "Endless", "Electric"];
const NOUN = ["Run", "Stream", "Loop", "Spiral", "Cascade", "Circuit", "Signal", "Pulse", "Overflow", "Protocol", "Vector", "Kernel", "Cipher", "Relay", "Drift", "Uplink", "Sector", "Buffer", "Payload", "Array", "Thread", "Socket", "Cache", "Gateway", "Matrix", "Firewall", "Daemon", "Packet", "Index", "Shell"];
const ORDER: StageType[] = ["sprint", "delete", "gates", "sprint", "heist", "duel", "collapse", "sprint", "pursuit", "gates", "delete", "heist", "sprint", "collapse", "duel", "pursuit"];
/** the first 24 stages bring the race types in one by one */
const EARLY: StageType[] = ["sprint", "sprint", "sprint", "delete", "sprint", "duel", "sprint", "delete", "gates", "sprint", "duel", "heist", "sprint", "gates", "delete", "collapse", "sprint", "heist", "duel", "pursuit", "sprint", "gates", "collapse", "delete"];

function baseD(n: number) {
  if (n > DESIGNED) return 1.15 + Math.min(0.15, (n - DESIGNED) / 3000);
  const k = n / FULL;
  const base = k <= 1 ? 0.08 + 0.92 * Math.pow(k, 0.55) : 1 + 0.15 * Math.min(1, (n - FULL) / (DESIGNED - FULL));
  return base;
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
  const r = new Rng(hash(n, 0xc0de, 7));
  let w: number, w2: number, local: number;
  if (!remix) { w = Math.floor((n - 1) / PER_WORLD); local = ((n - 1) % PER_WORLD) + 1; w2 = w; }
  else {
    const R = n - DESIGNED - 1;
    local = (R % PER_WORLD) + 1;
    w = hash(Math.floor(R / 7), 31) % WORLDS.length;
    w2 = (w + 1 + (hash(R, 77) % (WORLDS.length - 1))) % WORLDS.length;
  }
  const type = typeFor(n, w, local, r);
  let d = baseD(n);
  if (!remix) d += (local / PER_WORLD - 0.5) * 0.05;
  if (n <= 3) d = 0.06 + n * 0.02;
  d = clamp(d, 0.06, 1.3);
  const dk = Math.min(1, d);
  const boss: 0 | 1 | 2 = type !== "boss" ? 0 : remix ? (n % 50 === 0 ? 2 : 1) : local === 50 ? 2 : 1;
  const riders = type === "duel" ? 2 : type === "pursuit" ? 4 : type === "boss" ? 4 : type === "gates" ? 5 : type === "delete" ? 8 : 6 + Math.round(dk * 2);
  const goal = type !== "sprint" ? 1 : dk < 0.3 ? 3 : dk < 0.62 ? 2 : 1;
  const lenK = type === "delete" ? 1.12 : type === "boss" ? 1.22 : type === "collapse" || type === "duel" ? 0.9 : 1;
  // long roads (about 2.5 min at stage 1, nearly 4 at the top) and fast bikes: 230 km/h at stage 1, 325 at d = 1
  const length = Math.round((9000 + 8000 * dk + (d > 1 ? 2000 : 0)) * lenK / 10) * 10;
  const vTop = 64 + 26 * dk + Math.max(0, d - 1) * 30;
  const name = `${r.pick(ADJ)} ${r.pick(NOUN)}`;
  const bw = remix ? w2 : w;
  const bossName = boss === 2 ? `${BOSSES[bw]} PRIME` : BOSSES[bw];
  return {
    n, w, w2, local, type, d, seed: hash(n, 0x5eed, remix ? 2 : 1), riders, goal, length, vTop,
    mirror: remix ? r.chance(0.5) : w % 2 === 1 && r.chance(0.35), remix,
    title: type === "boss" ? bossName : name, boss, bossName, bossHp: boss === 2 ? 4 + (dk > 0.6 ? 1 : 0) : 3 + (dk > 0.7 ? 1 : 0),
    rival: RIVALS[hash(n, 0x71) % RIVALS.length],
  };
}

export function worldLabel(d: StageDef) {
  return d.remix ? `${WORLDS[d.w].name.split(" ")[0]} × ${WORLDS[d.w2].name.split(" ").slice(-1)[0]}` : WORLDS[d.w].name;
}
export const RIVAL_NAMES = RIVALS;
