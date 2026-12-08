// Starjewel Blocks stages. 1000 designed stages (20 galaxies × 50), then endless remixes; stage n is built from its
// number, the same on every device.
//
//   • Every stage starts with a PATTERN of jewels already on the 8×8 board (mirrored shapes, rings, diamonds, hearts,
//     stripes …) and a set of GOALS: collect every star, collect jewels of certain colours, crack all the ice, smash
//     the stones, defuse the bombs, reach a score. You get a fixed number of PIECES to do it.
//   • It gets tougher every stage: busier boards, more goals at once, thicker ice and harder stones, more jewel
//     colours (colour goals get harder), bombs that tick faster, bigger pieces, and fewer spare pieces.
//   • THE CHECK: a bot plays every stage with the same dealer before you do. The piece count is the bot's count plus
//     a margin that shrinks from +60% to +12%; where the bot can't make it, the stage is eased until it can.
//   • Every 10th stage is a big one (three goals and bombs); every 50th is a galaxy finale.
import { rngFrom, type Rng } from "../sudoku/rng";
import { SHAPES, type Shape } from "../tide/shapes";
import { allPlaceable, canClearWith, cloneBoard, CELLS, emptyBoard, fillRatio, fitsAnywhere, N, place, positions, shapeOf, STONE, type Board, type PlaceResult } from "./board";

export interface World { id: string; name: string; sky: [string, string, string]; neb: string; accent: string; music: string }
export const WORLDS: World[] = [
  { id: "starlight", name: "Starlight Bay", sky: ["#1d3a8a", "#3a6ad8", "#7ab0ff"], neb: "#9ad0ff", accent: "#5ac8ff", music: "starlight" },
  { id: "nebula", name: "Nebula Garden", sky: ["#2a1a6a", "#6a3ac8", "#c08aff"], neb: "#ff9ae8", accent: "#c07aff", music: "nebula" },
  { id: "comet", name: "Comet Coast", sky: ["#0a3a5a", "#1a7aa8", "#6ae0ff"], neb: "#9affe8", accent: "#3ae0d0", music: "comet" },
  { id: "aurora", name: "Aurora Peaks", sky: ["#0a2a3a", "#1a6a6a", "#5affc0"], neb: "#a0ff9a", accent: "#4affa8", music: "aurora" },
  { id: "ruby", name: "Ruby Moon", sky: ["#3a0a2a", "#8a1a4a", "#ff6a8a"], neb: "#ffb0c0", accent: "#ff4a6a", music: "ruby" },
  { id: "sapphire", name: "Sapphire Rings", sky: ["#0a1a4a", "#1a3aa8", "#4a8aff"], neb: "#8ab8ff", accent: "#3a7aff", music: "sapphire" },
  { id: "emerald", name: "Emerald Orbit", sky: ["#0a2a1a", "#1a6a3a", "#4ad87a"], neb: "#b0ffb8", accent: "#2ad86a", music: "emerald" },
  { id: "topaz", name: "Topaz Dunes", sky: ["#3a1a0a", "#a85a1a", "#ffc05a"], neb: "#ffe0a0", accent: "#ffb02a", music: "topaz" },
  { id: "amethyst", name: "Amethyst Cloud", sky: ["#1a0a3a", "#5a2a9a", "#b07aff"], neb: "#e0b0ff", accent: "#a05aff", music: "amethyst" },
  { id: "opal", name: "Opal Reef", sky: ["#1a3a5a", "#4a8ab8", "#c0f0ff"], neb: "#ffd0f0", accent: "#7ad8ff", music: "opal" },
  { id: "crystal", name: "Crystal Comet", sky: ["#101a3a", "#2a4a8a", "#8ad8ff"], neb: "#d8f8ff", accent: "#8ae8ff", music: "crystal" },
  { id: "solar", name: "Solar Bloom", sky: ["#4a1a0a", "#c85a1a", "#ffd05a"], neb: "#fff0a0", accent: "#ff9a1a", music: "solar" },
  { id: "lunar", name: "Lunar Lagoon", sky: ["#0a1430", "#24406a", "#6a9ad0"], neb: "#c8e0ff", accent: "#9ac8ff", music: "lunar" },
  { id: "meteor", name: "Meteor Mine", sky: ["#1a1010", "#4a2a2a", "#a86a4a"], neb: "#ffb08a", accent: "#ff7a3a", music: "meteor" },
  { id: "pulsar", name: "Pulsar Park", sky: ["#0a0a2a", "#3a1a8a", "#ff5ad8"], neb: "#5af0ff", accent: "#ff5ad8", music: "pulsar" },
  { id: "quasar", name: "Quasar Gate", sky: ["#08102a", "#1a2a6a", "#5a5aff"], neb: "#ffe05a", accent: "#7a7aff", music: "quasar" },
  { id: "twilight", name: "Twilight Belt", sky: ["#2a0a3a", "#7a2a6a", "#ff9a7a"], neb: "#ffd0a0", accent: "#ff7aa8", music: "twilight" },
  { id: "diamond", name: "Diamond Drift", sky: ["#14203a", "#3a5a8a", "#e0f0ff"], neb: "#ffffff", accent: "#bfe8ff", music: "diamond" },
  { id: "supernova", name: "Supernova Spire", sky: ["#2a0808", "#a81a3a", "#ffb03a"], neb: "#ffe8a0", accent: "#ff5a3a", music: "supernova" },
  { id: "crown", name: "Crown Nebula", sky: ["#1a1040", "#5a3aa8", "#ffd86a"], neb: "#fff0b0", accent: "#ffd23a", music: "crown" },
];
export const STAGES_PER_WORLD = 50, DESIGNED = 1000;
export const passOf = (stage: number) => Math.floor((stage - 1) / DESIGNED);
export const worldIndex = (stage: number) => (Math.floor(((stage - 1) % DESIGNED) / STAGES_PER_WORLD) + passOf(stage) * 7) % WORLDS.length;
export const worldOf = (stage: number) => WORLDS[worldIndex(stage)];

/** jewel colours, index 1… (0 = empty, 8 = stone): [main, light, dark] */
export const JEWELS: [string, string, string][] = [
  ["", "", ""],
  ["#FF3B4E", "#FF9AA2", "#B0102A"], // ruby
  ["#FF9A1F", "#FFD08A", "#C05A00"], // amber
  ["#FFD60A", "#FFF29A", "#C09A00"], // citrine
  ["#2BD45A", "#A6F5B8", "#108A30"], // emerald
  ["#1FB6FF", "#A0E4FF", "#0A6AC0"], // aquamarine
  ["#3D5CFF", "#A8B8FF", "#1A2AB0"], // sapphire
  ["#C64BFF", "#E8B0FF", "#7A1AB8"], // amethyst
  ["#8E97AE", "#C8CED8", "#565E72"], // stone
];
export const JEWEL_NAMES = ["", "Ruby", "Amber", "Citrine", "Emerald", "Aqua", "Sapphire", "Amethyst"];

export type Goal =
  | { k: "star"; n: number } | { k: "color"; c: number; n: number } | { k: "ice"; n: number }
  | { k: "stone"; n: number } | { k: "bomb"; n: number } | { k: "score"; n: number };
export interface StageDef {
  stage: number; seed: string; board: Board; goals: Goal[]; moves: number; ncol: number; boss: boolean; big: boolean;
  /** pieces the bot needed */ par: number; eased: number; ok: boolean;
}
/** what the player has done toward the goals */
export interface Progress { star: number; color: Record<number, number>; ice: number; stone: number; bomb: number; score: number }
export const freshProgress = (): Progress => ({ star: 0, color: {}, ice: 0, stone: 0, bomb: 0, score: 0 });
export const goalHave = (g: Goal, p: Progress) => (g.k === "color" ? p.color[g.c] ?? 0 : p[g.k]);
export const goalsDone = (gs: Goal[], p: Progress) => gs.every((g) => goalHave(g, p) >= g.n);

export function paramsOf(stage: number) {
  const pass = passOf(stage), n = ((stage - 1) % DESIGNED) + 1, inW = (n - 1) % STAGES_PER_WORLD;
  const nd = pass ? Math.max(n, 520 + (n % 480)) : n;
  const k = Math.min(1, nd / 320);
  return {
    n, nd, k, pass,
    boss: inW === STAGES_PER_WORLD - 1,
    big: n % 10 === 0,
    ncol: Math.min(7, 4 + Math.floor(nd / 25)),
    margin: Math.max(1.12, 1.6 - k * 0.5),
  };
}

// ---------------------------------------------------------------- scoring
export const PRAISE = ["", "Nice!", "Great!", "Brilliant!", "Stellar!", "Supernova!", "Cosmic!"];
export function scoreMove(placed: number, lines: number, combo: number, res: PlaceResult) {
  const base = placed + res.stars.length * 50 + res.iceCracked.length * 15 + (res.stoneHit.length + res.stoneBroken.length) * 15 + res.bombsDefused.length * 80;
  const lineScore = lines ? (lines * lines * 10 + lines * 10) * Math.max(1, combo) : 0;
  return base + lineScore + (res.allClear ? 300 : 0);
}
/** update the progress for one move */
export function progressAfter(p: Progress, res: PlaceResult, points: number): Progress {
  const color = { ...p.color };
  for (const c of res.cleared) color[c.color] = (color[c.color] ?? 0) + 1;
  return { star: p.star + res.stars.length, color, ice: p.ice + res.iceCracked.length, stone: p.stone + res.stoneBroken.length, bomb: p.bomb + res.bombsDefused.length, score: p.score + points };
}

// ---------------------------------------------------------------- the dealer (fair, seeded, tougher as k climbs)
export interface Piece { shape: string; color: number; key: number }
let keySeq = 1;
function weightOf(s: Shape, diff: number, fill: number): number {
  const crowd = Math.max(0, fill - 0.45) * 2;
  const w = [1.0 + crowd * 1.4, 1.1 + diff * 0.3, 0.2 + diff * 0.6 - crowd * 0.15, 0.04 + diff * 0.22 - crowd * 0.1][s.tier];
  const count = SHAPES.filter((x) => x.tier === s.tier).length;
  return Math.max(0.01, w) / count * (s.tier === 0 && s.size === 1 ? 0.45 : 1);
}
function pickShape(rng: Rng, diff: number, fill: number, avoid: Set<string>): Shape {
  const pool = SHAPES.filter((s) => !avoid.has(s.id));
  const ws = pool.map((s) => weightOf(s, diff, fill));
  let t = rng.next() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) { t -= ws[i]; if (t <= 0) return pool[i]; }
  return pool[pool.length - 1];
}
export function deal(b: Board, rng: Rng, diff: number, ncol: number, want: number[]): Piece[] {
  const fill = fillRatio(b);
  let best: { ids: Shape[]; score: number } | null = null;
  for (let attempt = 0; attempt < 24; attempt++) {
    const ids: Shape[] = [], seen = new Set<string>();
    for (let k = 0; k < 3; k++) {
      let s = pickShape(rng, diff, fill, seen);
      for (let t = 0; t < 8 && !fitsAnywhere(b, s); t++) s = pickShape(rng, Math.max(0, diff - 0.4), fill + 0.2, seen);
      ids.push(s);
      if (rng.next() < 0.75) seen.add(s.id);
    }
    if (!ids.every((s) => fitsAnywhere(b, s))) continue;
    let score = rng.next() * 2;
    if (!allPlaceable(b, ids.map((s) => s.id))) score -= 6;
    if (fill > 0.4) score += ids.filter((s) => canClearWith(b, s)).length * (fill > 0.6 ? 3 : 1.5);
    score += new Set(ids.map((s) => s.tier)).size * 0.4;
    if (!best || score > best.score) best = { ids, score };
    if (attempt >= 4 && best.score > 0) break;
  }
  if (!best) {
    const small = SHAPES.filter((s) => s.tier === 0 && fitsAnywhere(b, s));
    best = { ids: [0, 1, 2].map(() => (small.length ? rng.pick(small) : SHAPES[0])), score: 0 };
  }
  // colours: the ones a colour goal still needs turn up a little more often
  const pal: number[] = [];
  for (let c = 1; c <= ncol; c++) { pal.push(c); if (want.includes(c)) pal.push(c); }
  return best.ids.map((s) => ({ shape: s.id, color: rng.pick(pal), key: keySeq++ }));
}
export const dealDiff = (k: number, moves: number) => Math.min(1, 0.15 + k * 0.75 + Math.min(0.15, moves / 400));

// ---------------------------------------------------------------- patterns
type Mask = boolean[];
const at = (r: number, c: number) => r * N + c;
function patternMask(rng: Rng, kind: number, density: number): Mask {
  const m: Mask = new Array(CELLS).fill(false);
  const target = Math.round(density * CELLS);
  const count = () => m.filter(Boolean).length;
  const sym = (r: number, c: number, mode: number) => {
    m[at(r, c)] = true;
    if (mode >= 1) m[at(r, N - 1 - c)] = true;
    if (mode >= 2) { m[at(N - 1 - r, c)] = true; m[at(N - 1 - r, N - 1 - c)] = true; }
  };
  switch (kind % 8) {
    case 0: break; // mirrored scatter (filled below)
    case 1: { const d = rng.int(3); for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (Math.max(Math.abs(i - 3.5), Math.abs(j - 3.5)) === 3.5 - d) m[at(i, j)] = true; break; } // a ring
    case 2: for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (Math.abs(i - 3.5) + Math.abs(j - 3.5) <= 2 + rng.int(2)) m[at(i, j)] = true; break; // a diamond
    case 3: { const H = ["........", ".XX..XX.", "XXXXXXXX", "XXXXXXXX", ".XXXXXX.", "..XXXX..", "...XX...", "........"]; H.forEach((row, i) => [...row].forEach((ch, j) => { if (ch === "X") m[at(i, j)] = true; })); break; } // a heart
    case 4: { const off = rng.int(2); for (let i = off; i < N; i += 2) for (let j = 0; j < N; j++) if (rng.next() < 0.75) m[at(i, j)] = true; break; } // stripes
    case 5: for (let i = 0; i < N; i++) { m[at(i, i)] = true; m[at(i, N - 1 - i)] = true; if (i < N - 1) { m[at(i, i + 1)] = true; m[at(i + 1, N - 1 - i)] = true; } } break; // an X
    case 6: for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if ((i + j) % 2 === 0 && rng.next() < 0.8) m[at(i, j)] = true; break; // checks
    default: { const T = ["XXX..XXX", "X......X", "X.XXXX.X", "..X..X..", "..X..X..", "X.XXXX.X", "X......X", "XXX..XXX"]; T.forEach((row, i) => [...row].forEach((ch, j) => { if (ch === "X") m[at(i, j)] = true; })); } // a frame
  }
  // grow or thin to the target, keeping the mirror
  const mode = rng.next() < 0.5 ? 2 : 1;
  for (let g = 0; g < 200 && count() < target; g++) sym(rng.int(mode === 2 ? 4 : N), rng.int(4), mode);
  for (let g = 0; g < 200 && count() > target + 4; g++) { const i = rng.int(CELLS); if (m[i]) { const r = Math.floor(i / N), c = i % N; m[i] = false; m[at(r, N - 1 - c)] = false; } }
  // never a full line at the start
  for (let i = 0; i < N; i++) {
    let fr = true, fc = true;
    for (let j = 0; j < N; j++) { if (!m[at(i, j)]) fr = false; if (!m[at(j, i)]) fc = false; }
    if (fr) m[at(i, rng.int(N))] = false;
    if (fc) m[at(rng.int(N), i)] = false;
  }
  return m;
}

// ---------------------------------------------------------------- the stage
interface Plan { density: number; stars: number; ice: number; ice2: number; stones: number; hpMax: number; bombs: number; fuse: number; colorGoals: number; colorN: number; score: number }
function planOf(stage: number, rng: Rng): Plan {
  const p = paramsOf(stage), k = p.k, n = p.nd;
  // which goals this stage uses (a cycle of six flavours, a big one every 10th, a finale every 50th)
  const flavour = p.n <= 6 ? p.n - 1 : (p.n * 7 + passOf(stage) * 3) % 6;
  const use = { star: false, color: false, ice: false, stone: false, bomb: false, score: false };
  if (flavour === 0) use.star = true;
  else if (flavour === 1) use.color = true;
  else if (flavour === 2) { use.ice = true; use.star = n > 15; }
  else if (flavour === 3) { use.stone = n > 8; use.color = true; }
  else if (flavour === 4) { use.star = true; use.ice = n > 4; }
  else { use.score = n < 30; use.color = n >= 30; use.stone = n >= 30; use.star = n < 30; }
  if (p.big || p.boss) { use.star = true; use.ice = n > 6; use.color = n > 20; use.bomb = n > 25; }
  if (n >= 60 && rng.next() < k * 0.5) use.bomb = true;
  return {
    density: Math.min(0.58, 0.16 + k * 0.36 + rng.next() * 0.06 + (p.big ? 0.04 : 0)),
    stars: use.star ? Math.min(14, 3 + Math.round(k * 9) + rng.int(2) + (p.boss ? 2 : 0)) : 0,
    ice: use.ice ? Math.min(22, 5 + Math.round(k * 15) + rng.int(3)) : 0,
    ice2: use.ice ? Math.min(0.8, Math.max(0, (n - 25) / 250)) : 0,
    stones: use.stone ? Math.min(14, 3 + Math.round(k * 9)) : 0,
    hpMax: 1 + Math.min(2, Math.floor(n / 70)),
    bombs: use.bomb ? Math.min(4, 1 + Math.floor(k * 2.5) + (p.boss ? 1 : 0)) : 0,
    fuse: Math.max(7, Math.round(18 - k * 10)),
    colorGoals: use.color ? Math.min(3, 1 + Math.floor(k * 1.6) + (p.boss ? 1 : 0)) : 0,
    colorN: Math.round(10 + k * 28),
    score: use.score ? Math.round(600 + n * 90) : 0,
  };
}

function makeBoard(stage: number, plan: Plan, rng: Rng, ncol: number): Board {
  const b = emptyBoard();
  const mask = patternMask(rng, rng.int(8), plan.density);
  // colours run in symmetric bands so the pattern reads as a picture
  const band = rng.int(3), pal = rng.shuffle(Array.from({ length: ncol }, (_, i) => i + 1));
  for (let i = 0; i < CELLS; i++) {
    if (!mask[i]) continue;
    const r = Math.floor(i / N), c = i % N, d = band === 0 ? Math.min(r, N - 1 - r) : band === 1 ? Math.max(Math.abs(r - 3.5), Math.abs(c - 3.5)) | 0 : Math.min(c, N - 1 - c);
    b.color[i] = pal[(d + (rng.next() < 0.15 ? 1 : 0)) % pal.length];
  }
  const cells = rng.shuffle(b.color.map((x, i) => (x ? i : -1)).filter((i) => i >= 0));
  let q = 0;
  const take = () => (q < cells.length ? cells[q++] : -1);
  for (let s = 0; s < plan.stones; s++) { const i = take(); if (i < 0) break; b.color[i] = STONE; b.hp[i] = 1 + rng.int(plan.hpMax); }
  for (let s = 0; s < plan.stars; s++) { const i = take(); if (i < 0) break; b.star[i] = 1; }
  for (let s = 0; s < plan.ice; s++) { const i = take(); if (i < 0) break; b.ice[i] = rng.next() < plan.ice2 ? 2 : 1; }
  for (let s = 0; s < plan.bombs; s++) { const i = take(); if (i < 0) break; b.bomb[i] = plan.fuse + s * 3; }
  void stage;
  return b;
}

function goalsOf(b: Board, plan: Plan, rng: Rng, ncol: number): Goal[] {
  const g: Goal[] = [];
  const stars = b.star.reduce((s, x) => s + x, 0), ice = b.ice.reduce((s, x) => s + x, 0), stones = b.color.filter((x) => x === STONE).length, bombs = b.bomb.filter((x) => x > 0).length;
  if (stars) g.push({ k: "star", n: stars });
  if (plan.colorGoals) rng.shuffle(Array.from({ length: ncol }, (_, i) => i + 1)).slice(0, plan.colorGoals).forEach((c) => g.push({ k: "color", c, n: plan.colorN }));
  if (ice) g.push({ k: "ice", n: ice });
  if (stones) g.push({ k: "stone", n: stones });
  if (bombs) g.push({ k: "bomb", n: bombs });
  if (plan.score) g.push({ k: "score", n: plan.score });
  if (!g.length) g.push({ k: "score", n: 500 });
  return g;
}

// ---------------------------------------------------------------- the bot
/** how good a board is after a move, for the bot */
function evalMove(b: Board, res: PlaceResult, goals: Goal[], prog: Progress): number {
  let s = 0;
  const need = (k: Goal["k"], c = 0) => goals.some((g) => g.k === k && (g.k !== "color" || g.c === c) && goalHave(g, prog) < g.n);
  if (need("star")) s += res.stars.length * 60;
  for (const c of res.cleared) if (need("color", c.color)) s += 7;
  if (need("ice")) s += res.iceCracked.length * 16;
  if (need("stone")) s += res.stoneHit.length * 10 + res.stoneBroken.length * 24;
  s += res.bombsDefused.length * 90;
  const lines = res.rows.length + res.cols.length;
  s += lines * 12 + res.cleared.length * 0.6;
  if (res.boom >= 0) s -= 100000;
  // board shape: holes and ragged edges are bad, space is good; ticking bombs want their lines nearly full
  let holes = 0, rough = 0, empty = 0;
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const i = r * N + c;
    if (!b.color[i]) {
      empty++;
      const up = r === 0 || b.color[i - N], dn = r === N - 1 || b.color[i + N], lf = c === 0 || b.color[i - 1], rt = c === N - 1 || b.color[i + 1];
      if (up && dn && lf && rt) holes++;
    }
    if (c < N - 1 && !b.color[i] !== !b.color[i + 1]) rough++;
    if (r < N - 1 && !b.color[i] !== !b.color[i + N]) rough++;
    if (b.bomb[i]) {
      let fr = 0, fc = 0; for (let j = 0; j < N; j++) { if (b.color[r * N + j]) fr++; if (b.color[j * N + c]) fc++; }
      s += Math.max(fr, fc) * (b.bomb[i] <= 4 ? 6 : 1.5) - b.bomb[i] * 0;
      if (b.bomb[i] <= 2) s -= 40;
    }
  }
  return s - holes * 7 - rough * 0.8 + empty * 0.35;
}
export interface BotMove { slot: number; r: number; c: number }
/** the bot's pick for this tray: the best piece and spot (a 1-move lookahead with a quick board score) */
export function botPick(b: Board, tray: (Piece | null)[], goals: Goal[], prog: Progress): BotMove | null {
  let best: BotMove | null = null, bs = -Infinity;
  for (let slot = 0; slot < tray.length; slot++) {
    const p = tray[slot]; if (!p) continue;
    const s = shapeOf(p.shape);
    for (const pos of positions(b, s)) {
      const nb = cloneBoard(b), r = Math.floor(pos / N), c = pos % N;
      const res = place(nb, p.shape, p.color, r, c);
      let v = evalMove(nb, res, goals, prog);
      // the rest of the tray must still fit
      const rest = tray.filter((x, k) => x && k !== slot) as Piece[];
      if (rest.some((x) => !fitsAnywhere(nb, shapeOf(x.shape)))) v -= 500;
      if (v > bs) { bs = v; best = { slot, r, c }; }
    }
  }
  return best;
}
/** the bot plays a stage: how many pieces it needed (or failed) */
export function botPlay(d: Pick<StageDef, "board" | "goals" | "ncol" | "seed">, k: number, cap = 160): { ok: boolean; moves: number; why: string } {
  const b = cloneBoard(d.board);
  let prog = freshProgress(), deals = 0, moves = 0, combo = 0;
  const want = () => d.goals.filter((g) => g.k === "color" && goalHave(g, prog) < g.n).map((g) => (g as { c: number }).c);
  let tray: (Piece | null)[] = deal(b, rngFrom(`${d.seed}:deal:${deals++}`), dealDiff(k, 0), d.ncol, want());
  while (moves < cap) {
    const m = botPick(b, tray, d.goals, prog);
    if (!m) return { ok: false, moves, why: "stuck" };
    const p = tray[m.slot]!;
    const res = place(b, p.shape, p.color, m.r, m.c);
    moves++;
    const lines = res.rows.length + res.cols.length;
    combo = lines ? combo + 1 : 0;
    prog = progressAfter(prog, res, scoreMove(res.placed.length, lines, combo, res));
    if (res.boom >= 0) return { ok: false, moves, why: "boom" };
    if (goalsDone(d.goals, prog)) return { ok: true, moves, why: "" };
    tray[m.slot] = null;
    if (tray.every((x) => !x)) tray = deal(b, rngFrom(`${d.seed}:deal:${deals++}`), dealDiff(k, moves), d.ncol, want());
  }
  return { ok: false, moves, why: "cap" };
}

/** build stage n: pattern, goals, then the bot check sets the piece count (easing the stage if the bot can't win) */
export function buildStage(stage: number): StageDef {
  const p = paramsOf(stage), rng = rngFrom(`starjewel:${stage}`);
  const plan = planOf(stage, rng);
  let eased = 0;
  for (let round = 0; ; round++) {
    const seed = `sj${stage}:${round}`;
    const board = makeBoard(stage, plan, rngFrom(`${seed}:board`), p.ncol);
    const goals = goalsOf(board, plan, rngFrom(`${seed}:goals`), p.ncol);
    const r = botPlay({ board, goals, ncol: p.ncol, seed }, p.k);
    const cap = 40 + p.nd * 0.12;
    if ((r.ok && r.moves <= cap) || round >= 8) {
      const moves = r.ok ? Math.max(8, Math.ceil(r.moves * p.margin) + (p.n <= 5 ? 6 : 1)) : 60;
      return { stage, seed, board, goals, moves, ncol: p.ncol, boss: p.boss, big: p.big, par: r.moves, eased, ok: r.ok };
    }
    // ease: fewer and softer obstacles, smaller asks
    eased++;
    plan.colorN = Math.max(6, Math.round(plan.colorN * 0.8));
    plan.score = Math.round(plan.score * 0.8);
    if (r.why === "boom") { plan.fuse += 4; if (round > 2) plan.bombs = Math.max(0, plan.bombs - 1); }
    plan.stars = Math.max(2, plan.stars - 1);
    plan.ice = Math.max(0, plan.ice - 3); plan.ice2 *= 0.6;
    plan.stones = Math.max(0, plan.stones - 2); if (round > 3) plan.hpMax = 1;
    plan.density = Math.max(0.12, plan.density - 0.04);
  }
}

/** stars for a clear: 3 for matching the bot, 2 for using under 70% of the spare pieces, else 1 */
export function starsFor(d: StageDef, used: number) { const spare = Math.max(1, d.moves - d.par); return used <= d.par ? 3 : used <= d.par + spare * 0.7 ? 2 : 1; }
