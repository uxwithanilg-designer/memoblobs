// Chop Hop stages. 1000 designed stages, then endless remixes: stage n is built from its number (same for everyone).
//
//   • 20 worlds × 50 stages, each with its own sky, scenery, things to slice and music.
//   • A stage is a TRACK stitched from pieces: runs lined with things to slice, gaps (one hop, then two-tap hops),
//     steps up and down, pink crystal spikes (single, carpets, overhead), pillar hops over a pit, cash floating over
//     gaps. Pieces unlock gently and get bigger, closer together and more mixed as the stages go on.
//   • The finale is a row of multiplier pads (×2 … ×50, narrower as they grow; later ÷2 pads hide among them).
//   • Every 10th stage of a world is a BONUS run full of cash and gold bars (no spikes; a fall keeps the coins).
//   • THE SOLVER (engine.solve) plays every stage before you do. Where it gets stuck, the piece in its way is softened
//     (lower spikes, narrower gaps, higher ceilings) until the stage can be cleared — no impossible stage, ever.
import { rngFrom } from "../sudoku/rng";
import type { ItemId } from "../harvest/engine";
import { FOODS, PRODUCE_SCALE, solve, type Box, type Kind, type Level } from "./engine";
import { ITEMS } from "../harvest/engine";

export type Prop = "round" | "pine" | "palm" | "cactus" | "snow" | "candy" | "mushroom" | "crystal" | "lantern" | "sakura" | "cloud" | "autumn" | "rock" | "gold";
export interface World { id: string; name: string; sky: [string, string]; ground: string; track: string; accent: string; prop: Prop; items: Kind[]; night?: boolean }
export const WORLDS: World[] = [
  { id: "meadow", name: "Meadow Run", sky: ["#8fd8ff", "#e8fbff"], ground: "#7ad86a", track: "#ffffff", accent: "#ff5aa0", prop: "round", items: ["apple", "orange", "lemon", "peach", "watermelon"] },
  { id: "candy", name: "Candy Cliffs", sky: ["#ffb8e0", "#fff0f8"], ground: "#ff9ad0", track: "#fff6fb", accent: "#7a5aff", prop: "candy", items: ["donut", "cupcake", "cake", "strawberry", "melonslice"] },
  { id: "veggie", name: "Veggie Valley", sky: ["#a8e8ff", "#f4fff0"], ground: "#8ad85a", track: "#fffdf4", accent: "#ff7a3a", prop: "round", items: ["carrot", "tomato", "cucumber", "eggplant", "corn", "pepper"] },
  { id: "beach", name: "Sunny Beach", sky: ["#6ad0ff", "#fff8d8"], ground: "#ffe09a", track: "#ffffff", accent: "#ff6a5a", prop: "palm", items: ["coconut", "pineapple", "banana", "mango", "melonslice"] },
  { id: "snow", name: "Snow Peaks", sky: ["#a8c8ff", "#f4f8ff"], ground: "#f4f8ff", track: "#e8f0ff", accent: "#3a8aff", prop: "snow", items: ["apple", "beet", "onion", "bread", "cheese"] },
  { id: "burger", name: "Burger Bay", sky: ["#ffc88a", "#fff4e0"], ground: "#ffd06a", track: "#ffffff", accent: "#e83a2a", prop: "round", items: ["burger", "pizza", "cheese", "bread", "tomato"] },
  { id: "autumn", name: "Autumn Woods", sky: ["#ffb88a", "#fff0d8"], ground: "#e8a04a", track: "#fffaf0", accent: "#c83a1a", prop: "autumn", items: ["pumpkin", "apple", "corn", "pepper", "bread"] },
  { id: "sushi", name: "Sushi Garden", sky: ["#ffc8d8", "#fff8f0"], ground: "#a8e08a", track: "#ffffff", accent: "#e83a5a", prop: "sakura", items: ["sushi", "cucumber", "plum", "peach", "cake"] },
  { id: "desert", name: "Desert Dunes", sky: ["#ffd08a", "#fff8e8"], ground: "#f0c070", track: "#fffaf0", accent: "#e86a2a", prop: "cactus", items: ["watermelon", "melonslice", "mango", "pepper", "coconut"] },
  { id: "night", name: "Night Market", sky: ["#1a1a4a", "#5a3a8a"], ground: "#2a3a6a", track: "#e8e8ff", accent: "#ffd23a", prop: "lantern", items: ["donut", "cake", "burger", "pizza", "cash"], night: true },
  { id: "berry", name: "Berry Hills", sky: ["#d8b8ff", "#fff0fa"], ground: "#a8d86a", track: "#ffffff", accent: "#c83a8a", prop: "round", items: ["strawberry", "plum", "kiwi", "peach", "cupcake"] },
  { id: "mushroom", name: "Mushroom Grove", sky: ["#a8e8d8", "#f8fff0"], ground: "#6ac87a", track: "#fffdf8", accent: "#e8402a", prop: "mushroom", items: ["broccoli", "onion", "beet", "eggplant", "cheese"] },
  { id: "bakery", name: "Bakery Lane", sky: ["#ffd8a8", "#fffaf0"], ground: "#f0c890", track: "#ffffff", accent: "#c86a3a", prop: "candy", items: ["bread", "cake", "cupcake", "donut", "cheese"] },
  { id: "tropic", name: "Tropic Isle", sky: ["#5ad8e8", "#f0fff8"], ground: "#5ad87a", track: "#ffffff", accent: "#ff8a1a", prop: "palm", items: ["pineapple", "banana", "coconut", "kiwi", "mango"] },
  { id: "crystal", name: "Crystal Caves", sky: ["#4a2a8a", "#b88aff"], ground: "#5a3a9a", track: "#f4eeff", accent: "#3ae8ff", prop: "crystal", items: ["soap", "goldbar", "cash", "plum", "donut"], night: true },
  { id: "sakura", name: "Blossom Lane", sky: ["#ffc8e8", "#fff8fc"], ground: "#b8e88a", track: "#ffffff", accent: "#ff4a8a", prop: "sakura", items: ["strawberry", "peach", "sushi", "plum", "cupcake"] },
  { id: "volcano", name: "Volcano Rim", sky: ["#4a1a2a", "#ff7a3a"], ground: "#5a2a2a", track: "#fff0e8", accent: "#ffd23a", prop: "rock", items: ["pepper", "tomato", "pizza", "burger", "melonslice"], night: true },
  { id: "rainbow", name: "Rainbow Road", sky: ["#b8a8ff", "#fff0f8"], ground: "#8ae8c8", track: "#ffffff", accent: "#ff5a5a", prop: "cloud", items: ["watermelon", "strawberry", "lemon", "donut", "cake", "cash"] },
  { id: "cloud", name: "Cloud Kingdom", sky: ["#9ad8ff", "#ffffff"], ground: "#e8f4ff", track: "#ffffff", accent: "#7a8aff", prop: "cloud", items: ["cake", "cupcake", "donut", "melonslice", "peach"] },
  { id: "vault", name: "Golden Vault", sky: ["#ffd86a", "#fff8e0"], ground: "#e8b83a", track: "#fffaf0", accent: "#b8862a", prop: "gold", items: ["cash", "goldbar", "watermelon", "pineapple", "cake"] },
];
export const STAGES_PER_WORLD = 50;
export const DESIGNED = 1000;
export const passOf = (stage: number) => Math.floor((stage - 1) / DESIGNED);
/** the remixes go through the worlds in a different order each pass */
export const worldIndex = (stage: number) => { const base = Math.floor((((stage - 1) % DESIGNED)) / STAGES_PER_WORLD); const p = passOf(stage); return (base + p * 7) % WORLDS.length; };
export const worldOf = (stage: number) => WORLDS[worldIndex(stage)];

const SIZE: Record<string, { w: number; h: number; coins: number }> = {};
for (const f of FOODS) SIZE[f.id] = { w: f.w, h: f.h, coins: f.coins };
for (const i of ITEMS) { const d = i.r * 2 * PRODUCE_SCALE; SIZE[i.id] = { w: d, h: d * (i.id === "carrot" || i.id === "pineapple" || i.id === "eggplant" ? 1.25 : 0.95), coins: Math.round(i.pts * 0.8) }; }
export const sizeOf = (k: Kind) => SIZE[k];

export interface StageDef { stage: number; seed: string; level: Level; boss: boolean; bonus: boolean; long: boolean; softened: number; hazards: number }

export function paramsOf(stage: number) {
  const pass = passOf(stage), n = ((stage - 1) % DESIGNED) + 1;
  const inW = (n - 1) % STAGES_PER_WORLD;
  const boss = inW === STAGES_PER_WORLD - 1, bonus = !boss && inW % 10 === 9, long = !boss && inW === 24;
  const nd = pass ? Math.max(n, 520 + (n % 480)) : n;
  return {
    n, nd, pass, boss, bonus, long,
    pieces: Math.round(Math.min(26, 7 + nd / 45 + (boss ? 6 : long ? 5 : 0))),
    hazard: bonus ? 0 : Math.min(0.78, 0.32 + nd / 900 + (boss ? 0.1 : 0)),   // share of pieces that are hazards
    spikeH: Math.min(2.3, 0.7 + nd / 260),                                          // tallest single spikes
    gapW: Math.min(4.2, 1.6 + nd / 160),                                            // one-hop gaps
    tier: nd < 3 ? 0 : nd < 6 ? 1 : nd < 12 ? 2 : nd < 22 ? 3 : nd < 35 ? 4 : nd < 55 ? 5 : nd < 90 ? 6 : 7,
    divide: nd >= 50,
  };
}

type Spec =
  | { t: "run"; len: number; items: number }
  | { t: "gap"; w: number; dh: number; cash: boolean }
  | { t: "spike"; w: number; h: number }
  | { t: "row"; len: number }
  | { t: "ceil"; len: number; h: number }
  | { t: "pillars"; n: number; w: number; gap: number };

let nextId = 1;
function layout(specs: Spec[], kinds: Kind[], rng: ReturnType<typeof rngFrom>, p: ReturnType<typeof paramsOf>): { level: Level; at: number[] } {
  const boxes: Box[] = [];
  const at: number[] = [];
  const B = (k: Box["k"], x0: number, x1: number, y0: number, y1: number, extra: Partial<Box> = {}) => { const b: Box = { k, x0, x1, y0, y1, id: nextId++, ...extra }; boxes.push(b); return b; };
  let x = 6, top = 0, segX = -4; // the platform being built starts at segX
  const close = () => { B("solid", segX, x, top - 7, top); };
  const item = (kind: Kind, cx: number, base: number) => { const s = SIZE[kind]; B("item", cx - s.w / 2, cx + s.w / 2, base, base + s.h, { item: kind, coins: s.coins }); };
  const pick = () => kinds[rng.int(kinds.length)];
  for (const s of specs) {
    at.push(x);
    if (s.t === "run") {
      const n = s.items;
      const gapX = s.len / (n + 1);
      for (let i = 0; i < n; i++) item(pick(), x + gapX * (i + 1), top);
      x += s.len;
    } else if (s.t === "gap") {
      close();
      if (s.cash) { const k: Kind = p.bonus ? (rng.next() < 0.3 ? "goldbar" : "cash") : pick(); item(k, x + s.w / 2, top + 1.3 + Math.max(0, s.dh) * 0.5); }
      x += s.w; top += s.dh; segX = x; x += 2.4;
    } else if (s.t === "spike") {
      x += 2.2; B("spike", x, x + s.w, top, top + s.h); x += s.w + 2.6;
    } else if (s.t === "row") {
      x += 2.2; B("spike", x, x + s.len, top, top + 0.5); x += s.len + 2.4;
    } else if (s.t === "ceil") {
      x += 1.5; B("spike", x, x + s.len, top + s.h, top + s.h + 1.2);
      const n = Math.floor(s.len / 1.6); for (let i = 0; i < n; i++) item(pick(), x + 0.8 + i * 1.6, top);
      x += s.len + 1.5;
    } else if (s.t === "pillars") {
      close();
      for (let i = 0; i < s.n; i++) { x += s.gap; B("solid", x, x + s.w, top - 7, top); if (rng.next() < 0.6) item(pick(), x + s.w / 2, top); x += s.w; }
      x += s.gap; segX = x; x += 2.4;
    }
  }
  // the finish line, then the multiplier pads and an end wall
  x += 2; const finish = x;
  x += 1.2; close();
  const mults = p.divide ? [2, 3, 0.5, 5, 10, 0.5, 25, 50] : [2, 3, 5, 10, 25, 50];
  const widths = p.divide ? [4.2, 3.0, 1.2, 2.4, 1.8, 1.1, 1.3, 1.0] : [4.4, 3.2, 2.4, 1.8, 1.3, 1.0];
  let px = x;
  for (let i = 0; i < mults.length; i++) { B("pad", px, px + widths[i], top - 7, top, { mult: mults[i] }); px += widths[i]; }
  // no wall: fly past the last pad and the knife drops off the end (the run still counts, at ×1)
  let items = 0, coins = 0; for (const b of boxes) if (b.k === "item") { items++; coins += b.coins ?? 0; }
  return { level: { boxes, finish, start: 4, end: px + 1, bonus: p.bonus, items, coins }, at };
}

export function buildStage(stage: number, log?: (s: string) => void): StageDef {
  const p = paramsOf(stage);
  const seed = `chop:${stage}`;
  const rng = rngFrom(seed);
  const world = worldOf(stage);
  const kinds: Kind[] = p.bonus ? ["cash", "cash", "goldbar", ...world.items.slice(0, 2)] : world.items;
  // the pieces: runs and hazards, mixed
  const specs: Spec[] = [{ t: "run", len: 4 + rng.int(3), items: 2 }];
  const pool: Spec["t"][] = [];
  if (p.tier >= 0) pool.push("gap");
  if (p.tier >= 1) pool.push("spike");
  if (p.tier >= 2) pool.push("gap", "spike");
  if (p.tier >= 3) pool.push("row");
  if (p.tier >= 4) pool.push("ceil");
  if (p.tier >= 5) pool.push("pillars", "gap");
  if (p.tier >= 6) pool.push("spike", "row", "pillars");
  let hazards = 0, lastT = "";
  for (let i = 0; i < p.pieces; i++) {
    const hz = p.bonus ? rng.next() < 0.45 : rng.next() < p.hazard;
    if (!hz || !pool.length) { specs.push({ t: "run", len: 3 + rng.next() * 4.5, items: 1 + rng.int(p.bonus ? 4 : 3) }); continue; }
    let t: Spec["t"] = p.bonus ? "gap" : pool[rng.int(pool.length)];
    if (t === lastT && rng.next() < 0.6) t = pool[rng.int(pool.length)];
    lastT = t; hazards++;
    const v = rng.next();
    if (t === "gap") {
      const two = p.tier >= 3 && rng.next() < Math.min(0.5, p.nd / 300);
      const dh = p.tier >= 2 && rng.next() < 0.45 ? (rng.next() < 0.55 ? -1 : 1) * (0.6 + rng.next() * Math.min(1.2, p.nd / 120)) : 0;
      specs.push({ t: "gap", w: two ? 4.5 + v * 2.5 : 1.2 + v * (p.gapW - 1.2), dh, cash: rng.next() < (p.bonus ? 0.9 : 0.35) });
    } else if (t === "spike") specs.push({ t: "spike", w: 0.6 + v * 0.9, h: 0.6 + rng.next() * (p.spikeH - 0.6) });
    else if (t === "row") specs.push({ t: "row", len: 1.6 + v * Math.min(4.5, 1 + p.nd / 60) });
    else if (t === "ceil") specs.push({ t: "ceil", len: 3 + v * 5, h: 3.75 - Math.min(0.25, p.nd / 600) - rng.next() * 0.1 });
    else specs.push({ t: "pillars", n: 2 + rng.int(Math.min(4, 1 + Math.floor(p.nd / 60))), w: Math.max(1.0, 2.2 - p.nd / 250 - rng.next() * 0.5), gap: 1.2 + rng.next() * Math.min(2.4, p.nd / 90) });
    // a breather with things to slice after most hazards
    if (rng.next() < 0.75) specs.push({ t: "run", len: 2.5 + rng.next() * 3, items: rng.int(3) });
  }
  specs.push({ t: "run", len: 4, items: 2 });
  // play it; soften the piece in the way until it can be cleared
  let softened = 0;
  for (let round = 0; ; round++) {
    const { level, at } = layout(specs, kinds, rngFrom(seed + ":items"), p);
    const r = solve(level);
    if (r.ok) return { stage, seed, level, boss: p.boss, bonus: p.bonus, long: p.long, softened, hazards };
    // the first hazard that reaches past where the solver got stuck (it may be standing inside one: a pillar run)
    let idx = -1;
    for (let i = 0; i < specs.length; i++) { const end = i + 1 < at.length ? at[i + 1] : level.finish; if (specs[i].t !== "run" && end > r.reach + 0.5) { idx = i; break; } }
    if (idx < 0 || round > 30) {
      // nothing left to soften (should not happen): drop every hazard
      for (let i = 0; i < specs.length; i++) if (specs[i].t !== "run") specs[i] = { t: "run", len: 3, items: 1 };
      continue;
    }
    softened++;
    const s = specs[idx];
    log?.(`round ${round} reach ${r.reach.toFixed(1)} soften #${idx} ${JSON.stringify(s)} at ${at[idx].toFixed(1)}`);
    if (s.t === "spike") { s.h *= 0.7; s.w *= 0.8; if (s.h < 0.45) specs[idx] = { t: "run", len: 3, items: 1 }; }
    else if (s.t === "gap") { s.w *= 0.75; s.dh *= 0.6; if (s.w < 0.8) specs[idx] = { t: "run", len: 3, items: 1 }; }
    else if (s.t === "row") { s.len *= 0.75; if (s.len < 1) specs[idx] = { t: "run", len: 3, items: 1 }; }
    else if (s.t === "ceil") { s.h += 0.35; if (s.h > 5) specs[idx] = { t: "run", len: 3, items: 1 }; }
    else if (s.t === "pillars") { s.gap *= 0.75; s.w += 0.3; s.n = Math.max(1, s.n - 1); if (s.gap < 0.6) specs[idx] = { t: "run", len: 3, items: 1 }; }
  }
}

/** stars from how much was sliced */
export const starsOf = (sliced: number, items: number) => (items <= 0 ? 3 : sliced / items >= 0.85 ? 3 : sliced / items >= 0.55 ? 2 : 1);
export type { ItemId };
