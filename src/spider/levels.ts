// Silkweb Spider Solitaire — winnable deals and the level path.
//
// The deal bank (public/games/silkweb-spider-solitaire/deals.json, made by scripts/spider_deals.mjs) holds deals the
// solver has won. Each one becomes many different-looking deals that are just as winnable: columns of the same height
// swap places together with the stock cards they'll receive, and suits are renamed — the game is the same game, so the
// same solution (with the columns renamed) still wins.
//
// Levels: 12 rooms × 100 named levels (1200), then endless remix levels. They start gentle — one suit — and ramp
// slowly: Spiderette joins in the 2nd room, two suits in the 3rd, four suits from the 7th. Each level is a
// proven-winnable deal with a bonus mission.
import { colCount, deal, rng, type Game, type Rules, type Suits, type Variant } from "./rules";
import type { Step } from "./solver";

export type Bank = Record<string, { s: number; n: number }[] | number>;
export const modeKey = (r: Pick<Rules, "variant" | "suits">) => `${r.variant}-${r.suits}`;
export const bankList = (bank: Bank, key: string) => (Array.isArray(bank[key]) ? (bank[key] as { s: number; n: number }[]) : []);

interface Perm { cols: number[]; suits: number[] }
function permOf(g: Game, v: number): Perm {
  const r = rng(v * 2654435761 + 7);
  const n = g.cols.length;
  const cols = Array.from({ length: n }, (_, i) => i);
  const shuf = (lo: number, hi: number) => { for (let i = hi; i > lo; i--) { const j = lo + Math.floor(r() * (i - lo + 1)); [cols[i], cols[j]] = [cols[j], cols[i]]; } };
  if (g.rules.variant === "spider") { shuf(0, 3); shuf(4, 9); } // columns of the same height only
  const present = g.rules.suits === 1 ? [0] : g.rules.suits === 2 ? [0, 1] : [0, 1, 2, 3];
  const shuffled = [...present];
  for (let i = shuffled.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]; }
  const suits = [0, 1, 2, 3];
  present.forEach((s, i) => { suits[s] = shuffled[i]; });
  return { cols, suits };
}
const mapCard = (c: number, p: Perm) => (c & ~0x30) | (p.suits[(c >> 4) & 3] << 4);

/** the same deal, looking different: variant 0 is the deal itself */
export function transformDeal(g: Game, v: number): Game {
  if (!v) return g;
  const p = permOf(g, v);
  const n = g.cols.length;
  const cols = g.cols.map(() => ({ down: [] as number[], up: [] as number[] }));
  g.cols.forEach((c, i) => { cols[p.cols[i]] = { down: c.down.map((x) => mapCard(x, p)), up: c.up.map((x) => mapCard(x, p)) }; });
  const L = g.stock.length;
  const stock = new Array<number>(L);
  // stock[L-1-r*n-c] is dealt to column c in deal r
  for (let k = 0; k < L; k++) {
    const fromTop = L - 1 - k, row = Math.floor(fromTop / n), c = fromTop % n;
    stock[L - 1 - (row * n + p.cols[c])] = mapCard(g.stock[k], p);
  }
  return { ...g, cols, stock, done: [], seed: g.seed * 1000 + v };
}
export function transformSteps(g: Game, v: number, steps: readonly Step[]): Step[] {
  if (!v) return [...steps];
  const p = permOf(g, v);
  return steps.map((s) => (s.kind === "deal" ? s : { kind: "move", from: p.cols[s.from], idx: s.idx, to: p.cols[s.to] }));
}

/** a winnable deal for these rules from the bank (or a plain random deal when the bank has none for this mode) */
export function winnableDeal(r: Rules, bank: Bank, pick: number, v: number): { game: Game; par: number | null } {
  const list = bankList(bank, modeKey(r));
  if (!list.length) return { game: deal(r, (pick * 7919 + v * 104729) >>> 0), par: null };
  const d = list[((pick % list.length) + list.length) % list.length];
  return { game: { ...transformDeal(deal(r, d.s), v), rules: { ...r } }, par: d.n };
}

// ---------------------------------------------------------------- the level path
export interface Room { id: string; name: string; felt: [string, string]; accent: string; music: string }
export const ROOMS: Room[] = [
  { id: "study", name: "Morning Study", felt: ["#1f4f7a", "#0f2a45"], accent: "#cfe7ff", music: "nocturne" },
  { id: "linen", name: "Linen Room", felt: ["#2d5a6b", "#14323d"], accent: "#d8f3ee", music: "harp" },
  { id: "tea", name: "Tea Parlour", felt: ["#5a3d6e", "#2f1d3d"], accent: "#f1d6ff", music: "strings" },
  { id: "mill", name: "Silk Mill", felt: ["#2e4a7d", "#162648"], accent: "#c9dcff", music: "guitar" },
  { id: "clock", name: "Clock Tower", felt: ["#3d4c5c", "#1c2530"], accent: "#e3ecf5", music: "celesta" },
  { id: "lantern", name: "Lantern Hall", felt: ["#6b3a2e", "#3a1b14"], accent: "#ffd9c2", music: "cello" },
  { id: "library", name: "Velvet Library", felt: ["#204d4a", "#0e2a28"], accent: "#c8f5ea", music: "nocturne" },
  { id: "garden", name: "Night Garden", felt: ["#2b3f6b", "#121c38"], accent: "#d9e4ff", music: "harp" },
  { id: "observ", name: "Observatory", felt: ["#3a2f6b", "#1b1538"], accent: "#e2d9ff", music: "drift" },
  { id: "harbour", name: "Harbour Loft", felt: ["#1f5a6e", "#0d2d38"], accent: "#ccf1ff", music: "guitar" },
  { id: "opera", name: "Opera Box", felt: ["#6b2340", "#3a0f22"], accent: "#ffd1e0", music: "strings" },
  { id: "crown", name: "Silver Crown", felt: ["#2c3440", "#12161c"], accent: "#e8edf3", music: "cello" },
];
export const PER_ROOM = 100;
export const DESIGNED = ROOMS.length * PER_ROOM;

export type MissionId = "moves" | "noundo" | "nohint" | "time" | "score";
export interface Mission { id: MissionId; text: string; coins: number; target: number }
export interface Level { n: number; name: string; room: Room; rules: Rules; mission: Mission; coins: number; remix: boolean; pick: number; v: number }

const ADJ = ["Silver", "Quiet", "Morning", "Gilded", "Velvet", "Hidden", "Moonlit", "Woven", "Gentle", "Crystal", "Linen", "Amber", "Frosted", "Patient", "Silken", "Painted", "Distant", "Lantern", "Cobalt", "Ivory", "Dew", "Twilight", "Brass", "Pearl", "Willow", "Copper", "Feather", "Starlit", "Misty", "Golden"];
const NOUN = ["Thread", "Loom", "Spindle", "Lattice", "Ladder", "Garden", "Stair", "Weave", "Ribbon", "Spiral", "Window", "Bridge", "Lantern", "Needle", "Pattern", "Tapestry", "Chime", "Harbour", "Orchard", "Compass", "Bloom", "Gallery", "Meadow", "Cascade", "Arch", "Mosaic", "Quill", "Atrium", "Pavilion", "Canopy", "Mirror", "Fountain", "Sonnet", "Prism", "Lagoon", "Trellis", "Cloister", "Lullaby", "Riddle", "Veranda"];

function modeFor(room: number, i: number, rnd: () => number): { variant: Variant; suits: Suits } {
  if (room === 0) return { variant: "spider", suits: 1 };
  if (room === 1) return i % 4 === 0 ? { variant: "spiderette", suits: 1 } : { variant: "spider", suits: 1 };
  if (room === 2) return { variant: "spider", suits: i % 2 ? 2 : 1 };
  if (room === 3) return { variant: "spider", suits: i % 5 === 0 ? 1 : 2 };
  if (room === 4) return i % 4 === 0 ? { variant: "spiderette", suits: 2 } : { variant: "spider", suits: 2 };
  if (room === 5) return { variant: "spider", suits: 2 };
  if (room === 6) return { variant: "spider", suits: i % 5 === 0 ? 4 : 2 };
  if (room === 7) return i % 6 === 0 ? { variant: "spiderette", suits: 4 } : { variant: "spider", suits: i % 3 === 0 ? 4 : 2 };
  if (room === 8) return { variant: "spider", suits: i % 2 ? 4 : 2 };
  return rnd() < 0.15 ? { variant: "spiderette", suits: 4 } : { variant: "spider", suits: rnd() < 0.75 ? 4 : 2 };
}

/** the easiest available mode at or below the wanted one (a mode without banked deals falls back) */
function available(bank: Bank, m: { variant: Variant; suits: Suits }): { variant: Variant; suits: Suits } {
  const order: Suits[] = m.suits === 4 ? [4, 2, 1] : m.suits === 2 ? [2, 1] : [1];
  for (const s of order) if (bankList(bank, `${m.variant}-${s}`).length) return { variant: m.variant, suits: s };
  for (const s of order) if (bankList(bank, `spider-${s}`).length) return { variant: "spider", suits: s };
  return m;
}

export function levelOf(n: number, bank: Bank): Level {
  const remix = n > DESIGNED;
  const rnd = rng(n * 40503 + 11);
  const ri = remix ? 6 + Math.floor(rnd() * 6) : Math.floor((n - 1) / PER_ROOM);
  const i = ((n - 1) % PER_ROOM) + 1;
  const room = ROOMS[ri];
  const m = available(bank, remix ? modeFor(9, i, rnd) : modeFor(ri, i, rnd));
  const rules: Rules = { variant: m.variant, suits: m.suits, mixed: false, emptyDeal: false };
  const list = bankList(bank, modeKey(rules));
  const pick = (n * 7 + ri * 13) % Math.max(1, list.length);
  const par = list.length ? list[pick].n : 200;
  // missions: a move target from the solver's own solution, no undo, no hints, a time or a score
  const kinds: MissionId[] = ["moves", "noundo", "nohint", "time", "score"];
  const id = kinds[Math.floor(rnd() * kinds.length)];
  const suitsF = m.suits === 1 ? 1 : m.suits === 2 ? 1.6 : 2.4;
  const mission: Mission =
    id === "moves" ? { id, target: Math.round(par * 1.6 + 40), text: "", coins: 30 }
    : id === "noundo" ? { id, target: 0, text: "Win without using Undo", coins: 35 }
    : id === "nohint" ? { id, target: 0, text: "Win without a hint", coins: 25 }
    : id === "time" ? { id, target: Math.round((m.variant === "spiderette" ? 6 : 10) * suitsF) * 60, text: "", coins: 30 }
    : { id, target: m.variant === "spiderette" ? 600 : 1000 + (m.suits - 1) * 30, text: "", coins: 30 };
  if (id === "moves") mission.text = `Win in ${mission.target} moves or fewer`;
  if (id === "time") mission.text = `Win in under ${Math.round(mission.target / 60)} minutes`;
  if (id === "score") mission.text = `Finish with a score of ${mission.target} or more`;
  const k = ((n - 1) * 7919) % (ADJ.length * NOUN.length);
  const name = `${ADJ[k % ADJ.length]} ${NOUN[Math.floor(k / ADJ.length) % NOUN.length]}`;
  const coins = Math.round(({ 1: 20, 2: 40, 4: 80 } as const)[m.suits] * (m.variant === "spiderette" ? 0.8 : 1));
  return { n, name: remix ? `Remix · ${name}` : name, room, rules, mission, coins, remix, pick, v: n };
}

/** today's deal: the same for everyone on the day (two suits) */
export function dailyOf(day: string, bank: Bank): { rules: Rules; pick: number; v: number } {
  let h = 2166136261;
  for (const ch of day) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  const rules: Rules = { variant: "spider", suits: bankList(bank, "spider-2").length ? 2 : 1, mixed: false, emptyDeal: false };
  return { rules, pick: (h >>> 0) % 997, v: ((h >>> 8) % 50000) + 1 };
}
export { colCount };
