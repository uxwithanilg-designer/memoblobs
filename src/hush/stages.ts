// Hushwater — the stages. Stage n always builds the same rooms (the seed is n), so a stage you come back to is the
// one you left. Fifty stages to a world, twenty worlds, then the remix: from stage 1001 on, every stage picks its
// room, its kind and a twist at random (fog, low tiles, two of them in the water, a longer way round, glass tiles…) at a
// steady, high difficulty — it never ends and never repeats the same way twice.
//
// The kinds: Crossings (tile to tile to the waterslide), Valves (turn three valves on side paths to open the slide),
// Blackouts (the lights keep cutting out), Floods (the water rises behind you), Currents (mats drift past on the flow),
// Chases (it hunts you from the start and the tiles sink behind you), Hunts (you are the Murk: catch the runners
// before they reach the slide) and, every 25th stage, the Deep (a giant one that smashes the tiles under you).
import { Rng, clamp, hash } from "./core";
import { WORLDS } from "./worlds";

export type Kind = "cross" | "valves" | "dark" | "flood" | "current" | "chase" | "hunt" | "deep";
export type Twist = "" | "fog" | "low" | "twin" | "long" | "glass" | "quick" | "dark";

export interface StageDef {
  n: number; w: number; w2: number; remix: boolean; kind: Kind; twist: Twist; d: number; seed: number;
  /** tiles on the main path */
  len: number;
  /** the share of each special tile (0..1) */
  sink: number; move: number; crumble: number; float: number; rope: number; board: number; walk: number;
  /** tile sizes and how high the tops stand over the water */
  tileMin: number; tileMax: number; topMin: number; topMax: number;
  /** the Murk: how fast it swims (patrolling / hunting), how far it hears, how bold it is round low tiles */
  murkPatrol: number; murkHunt: number; hear: number; bold: number; murks: number;
  /** fog: multiplier on the world's fog distance */
  fog: number;
  /** blackouts: seconds lit, seconds dark (0 = none) */
  litT: number; darkT: number;
  /** floods: how high the water rises, over how many seconds */
  floodTo: number; floodT: number;
  /** currents: speed of the flow */
  flow: number;
  /** hunts: runners, catches needed, escapes allowed, how often they slip */
  runners: number; need: number; escapes: number; slip: number;
  /** the Deep: its name, seconds between slams */
  boss: string; slamGap: number;
  breaths: number; pearls: number; valves: number;
}

export const KIND_NAME: Record<Kind, string> = { cross: "Crossing", valves: "Valves", dark: "Blackout", flood: "Flood", current: "Current", chase: "Chase", hunt: "Hunt", deep: "The Deep" };
export const KIND_ICON: Record<Kind, string> = { cross: "🌊", valves: "🔧", dark: "🔦", flood: "🌧️", current: "🌀", chase: "⚠️", hunt: "👁️", deep: "🌑" };
export const KIND_TIP: Record<Kind, string> = {
  cross: "Jump tile to tile to the waterslide. Don't fall in — it hears every splash.",
  valves: "Turn the 3 glowing valves on the side paths to open the waterslide gate.",
  dark: "The lights keep cutting out. Your glowstick is all you have — wait for the light, or go!",
  flood: "The water is rising! Low tiles go under — hurry to the high waterslide.",
  current: "The water flows. Floating mats drift past — jump on as one comes by.",
  chase: "It's hunting you already. Tiles sink behind you — keep moving!",
  hunt: "You are the Murk. ECHO to see them, hold LISTEN for footsteps, pull them in when they're close to the water.",
  deep: "Something huge is in the water. When a red ring glows under your tile — jump off!",
};
export const TWIST_NAME: Record<Twist, string> = { "": "", fog: "Thick Fog", low: "Low Tiles", twin: "Two in the Water", long: "Long Way", glass: "Glass Tiles", quick: "Quick Sink", dark: "Lights Out" };
const BOSSES = ["The Deep Murk", "Old Hush", "The Drowned Warden", "Mother Murk", "The Tidecaller", "The Pale King", "Grey Maw", "The Undertow"];
export const bossName = (n: number) => BOSSES[Math.floor(n / 25) % BOSSES.length];

/** how hard stage n is (0..1): a slow curve over the 1000, a small climb inside each world and a breather at the
 *  start of the next */
export function difficulty(n: number): number {
  if (n > 1000) return 0.66 + 0.26 * ((hash(n, 77) % 1000) / 1000);
  const base = 1 - Math.exp(-(n - 1) / 420);
  const inWorld = ((n - 1) % 50) / 49;
  return clamp(base * 0.86 + inWorld * 0.1, 0, 1);
}

function pickKind(n: number, r: Rng): Kind {
  if (n % 25 === 0) return "deep";
  if (n <= 3) return "cross";
  if (n >= 9 && n % 6 === 3) return "hunt";
  const opts: [Kind, number][] = [["cross", 3]];
  if (n >= 5) opts.push(["valves", 2]);
  if (n >= 12) opts.push(["dark", 1.6]);
  if (n >= 18) opts.push(["flood", 1.5]);
  if (n >= 30) opts.push(["current", 1.4]);
  if (n >= 40) opts.push(["chase", 1.3]);
  // the first time each kind turns up, it's the kind of that stage
  const first: Record<number, Kind> = { 5: "valves", 12: "dark", 18: "flood", 30: "current", 40: "chase" };
  if (first[n]) return first[n];
  let t = 0; for (const [, w] of opts) t += w;
  let x = r.range(0, t);
  for (const [k, w] of opts) { x -= w; if (x <= 0) return k; }
  return "cross";
}

export function stageDef(n: number): StageDef {
  n = Math.max(1, Math.floor(n));
  const seed = hash(n, 0x4857);
  const r = new Rng(seed);
  const remix = n > 1000;
  const w = remix ? r.int(0, WORLDS.length - 1) : Math.floor((n - 1) / 50) % WORLDS.length;
  const w2 = remix ? (w + r.int(1, WORLDS.length - 1)) % WORLDS.length : w;
  const kind = pickKind(n, r);
  const d = difficulty(n);
  let twist: Twist = "";
  if (remix && kind !== "deep" && kind !== "hunt" && r.chance(0.7)) twist = r.pick(["fog", "low", "twin", "long", "glass", "quick", "dark"] as Twist[]);
  const def: StageDef = {
    n, w, w2, remix, kind, twist, d, seed,
    len: Math.round(9 + 22 * d + r.range(-1, 2)),
    sink: 0, move: 0, crumble: 0, float: 0, rope: 0, board: 0, walk: 0,
    tileMin: 2.0 - 0.75 * d, tileMax: 2.6 - 0.9 * d, topMin: 0.42 - 0.12 * d, topMax: 0.85,
    murkPatrol: 1.3 + 0.9 * d, murkHunt: 3.0 + 2.4 * d, hear: 12 + 10 * d, bold: 0.25 + 0.75 * d, murks: 1,
    fog: 1 - 0.3 * d,
    litT: 0, darkT: 0, floodTo: 0, floodT: 0, flow: 0,
    runners: 0, need: 0, escapes: 0, slip: 0,
    boss: "", slamGap: 0,
    breaths: 3, pearls: 4 + Math.round(4 * d), valves: 0,
  };
  // special tiles come in one at a time over the first stages, then mix
  def.walk = n >= 2 ? 0.14 : 0;
  def.float = n >= 4 ? 0.06 + 0.08 * d : 0;
  def.sink = n >= 7 ? 0.06 + 0.12 * d : 0;
  def.rope = n >= 10 ? 0.04 + 0.06 * d : 0;
  def.move = n >= 14 ? 0.05 + 0.12 * d : 0;
  def.board = n >= 20 ? 0.05 : 0;
  def.crumble = n >= 26 ? 0.04 + 0.1 * d : 0;
  switch (kind) {
    case "valves": def.valves = 3; def.len = Math.max(9, Math.round(def.len * 0.85)); break;
    case "dark": def.litT = 8 - 3 * d; def.darkT = 2.6 + 2 * d; break;
    case "flood": def.floodTo = 0.5 + 0.25 * d; def.floodT = 34 + def.len * 2.2 - 10 * d; def.float += 0.04; break;
    case "current": def.flow = 1.1 + 1.0 * d; break;
    case "chase": def.murkHunt += 0.4; def.len = Math.max(9, Math.round(def.len * 0.85)); break;
    case "hunt": {
      def.runners = 3 + Math.round(2 * d) + (n > 200 ? 1 : 0);
      def.need = clamp(1 + Math.round(2.2 * d), 1, def.runners - 1);
      def.escapes = def.runners - def.need + 1;
      def.slip = 0.26 - 0.13 * d;
      def.topMin = 0.22; def.topMax = 0.6;
      def.sink += 0.06; def.float += 0.08; def.rope += 0.05;
      def.fog = 1.1 - 0.25 * d;
      break;
    }
    case "deep": def.boss = bossName(n); def.slamGap = 4.4 - 1.8 * d; def.len = Math.max(10, Math.round(def.len * 0.9)); def.breaths = 3; def.float += 0.04; break;
    default: break;
  }
  switch (twist) {
    case "fog": def.fog *= 0.55; break;
    case "low": def.topMin = 0.18; def.topMax = 0.45; def.bold = Math.min(1, def.bold + 0.2); break;
    case "twin": def.murks = 2; break;
    case "long": def.len = Math.round(def.len * 1.3); break;
    case "glass": def.crumble += 0.18; break;
    case "quick": def.sink += 0.2; break;
    case "dark": if (!def.litT) { def.litT = 7; def.darkT = 3.5; } break;
    default: break;
  }
  // the first few stages: wide tiles, short jumps, a sleepy Murk
  if (n <= 6) { def.murkHunt *= 0.75; def.hear *= 0.7; def.bold = 0.1; }
  if (n <= 2) { def.len = 7 + n; def.pearls = 3; }
  return def;
}

/** "Blue Tile Pools", or "Remix · Coral Grotto" after 1000 */
export const worldLabel = (d: StageDef) => (d.remix ? `Remix · ${WORLDS[d.w].name}` : WORLDS[d.w].name);
export function goalText(d: StageDef): string {
  switch (d.kind) {
    case "valves": return "Turn 3 valves, then reach the waterslide";
    case "dark": return "Cross in the blackouts to the waterslide";
    case "flood": return "Beat the rising water to the waterslide";
    case "current": return "Ride the drifting mats to the waterslide";
    case "chase": return "Outrun it to the waterslide";
    case "hunt": return `Catch ${d.need} of ${d.runners} runners before they escape`;
    case "deep": return `Escape ${d.boss}`;
    default: return "Reach the waterslide without a splash";
  }
}
export const ordinal = (k: number) => `${k}${k % 10 === 1 && k % 100 !== 11 ? "st" : k % 10 === 2 && k % 100 !== 12 ? "nd" : k % 10 === 3 && k % 100 !== 13 ? "rd" : "th"}`;
