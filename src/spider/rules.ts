// Silkweb Spider Solitaire — the rules (no UI), shared by the table, the hints, the solver and scripts/spider_test.mjs.
//
// Spider (classic, Microsoft rules): two decks (104 cards) in 1, 2 or 4 suits. Ten columns: the first four get six
// cards, the other six get five, only the last card of each face up; 50 cards stay in the stock.
//  - Any face-up card goes on a card one rank higher, of any suit (K is high, A is low; nothing goes on an Ace).
//  - Several cards move together only as a run of one suit in descending order; any card or run may go into an
//    empty column.
//  - A face-down card left at the end of a column turns face up.
//  - A run K-Q-J-…-A of one suit at the end of a column is completed and leaves the table (with the "mixed suits"
//    option, a K-to-A run of any suits completes too).
//  - The stock deals one card face up onto every column, but not while a column is empty (the relaxed option allows
//    it). A dealt card can complete a run too.
//  - Win by completing all eight runs (four in Spiderette).
//  - Score: 500 to start, −1 for every move or deal (and every undo), +100 for every completed run.
// Spiderette: one deck, seven columns dealt 1…7 like Klondike (last card up), 24 in the stock, deals of seven (the
// last deal puts the three remaining cards on the first three columns), four runs to complete.

export type Card = number; // (copy << 6) | (suit << 4) | rank
export const rankOf = (c: Card) => c & 15;
export const suitOf = (c: Card) => (c >> 4) & 3;
export const SUIT_GLYPH = ["♠", "♥", "♣", "♦"] as const;
export const RANK_LABEL = ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"] as const;
export const label = (c: Card) => `${RANK_LABEL[rankOf(c)]}${SUIT_GLYPH[suitOf(c)]}`;
export const isRed = (c: Card) => (suitOf(c) & 1) === 1;

export type Suits = 1 | 2 | 4;
export type Variant = "spider" | "spiderette";
export interface Rules { variant: Variant; suits: Suits; mixed: boolean; emptyDeal: boolean }
export const DEFAULT_RULES: Rules = { variant: "spider", suits: 1, mixed: false, emptyDeal: false };

export interface Col { down: Card[]; up: Card[] }
export interface Game {
  rules: Rules;
  cols: Col[];
  stock: Card[];
  /** completed runs, in the order they were made (each K…A, K first) */
  done: Card[][];
  moves: number;
  undos: number;
  score: number;
  seed: number;
}

export const runsToWin = (r: Rules) => (r.variant === "spider" ? 8 : 4);
export const colCount = (r: Rules) => (r.variant === "spider" ? 10 : 7);

/** a fast seeded random source (mulberry32) */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** the cards of a game: 104 (Spider) or 52 (Spiderette), the suits shared out as the mode says */
export function makeCards(r: Rules): Card[] {
  const decks = r.variant === "spider" ? 2 : 1;
  const out: Card[] = [];
  const suitsList = r.suits === 1 ? [0] : r.suits === 2 ? [0, 1] : [0, 1, 2, 3];
  const copies = (decks * 4) / suitsList.length; // each suit is repeated this many times
  for (const s of suitsList) for (let k = 0; k < copies; k++) for (let rank = 1; rank <= 13; rank++) out.push((k << 6) | (s << 4) | rank);
  return out;
}

export function deal(r: Rules, seed: number): Game {
  const cards = makeCards(r);
  const rand = rng(seed);
  for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = cards[i]; cards[i] = cards[j]; cards[j] = t; }
  const n = colCount(r);
  const sizes = r.variant === "spider" ? [6, 6, 6, 6, 5, 5, 5, 5, 5, 5] : [1, 2, 3, 4, 5, 6, 7];
  const cols: Col[] = sizes.map(() => ({ down: [], up: [] }));
  let k = 0;
  // dealt round by round, like at a real table
  for (let row = 0; row < Math.max(...sizes); row++) for (let c = 0; c < n; c++) if (row < sizes[c]) cols[c].down.push(cards[k++]);
  for (const col of cols) col.up.push(col.down.pop()!);
  const stock = cards.slice(k).reverse(); // the top of the stock is the end of the array
  return { rules: { ...r }, cols, stock, done: [], moves: 0, undos: 0, score: 500, seed };
}

export const cloneGame = (g: Game): Game => ({ ...g, cols: g.cols.map((c) => ({ down: [...c.down], up: [...c.up] })), stock: [...g.stock], done: g.done.map((d) => [...d]) });

/** is up[from…] a run that may move as one (one suit, descending by one)? */
export function isRun(up: readonly Card[], from: number): boolean {
  for (let i = from + 1; i < up.length; i++) {
    const a = up[i - 1], b = up[i];
    if (suitOf(a) !== suitOf(b) || rankOf(a) !== rankOf(b) + 1) return false;
  }
  return from >= 0 && from < up.length;
}

/** the first index of the movable run at the end of a column (up.length when empty) */
export function runStart(up: readonly Card[]): number {
  if (!up.length) return 0;
  let i = up.length - 1;
  while (i > 0 && suitOf(up[i - 1]) === suitOf(up[i]) && rankOf(up[i - 1]) === rankOf(up[i]) + 1) i--;
  return i;
}

export const topOf = (col: Col): Card | null => (col.up.length ? col.up[col.up.length - 1] : null);
export const isEmpty = (col: Col) => col.up.length === 0 && col.down.length === 0;

/** may the cards from `idx` of column `from` go onto column `to`? */
export function canMove(g: Game, from: number, idx: number, to: number): boolean {
  if (from === to) return false;
  const src = g.cols[from], dst = g.cols[to];
  if (!src || !dst || !isRun(src.up, idx)) return false;
  const t = topOf(dst);
  if (t === null) return isEmpty(dst);
  return rankOf(t) === rankOf(src.up[idx]) + 1;
}

/** every column the cards from `idx` of column `from` may go to */
export function targets(g: Game, from: number, idx: number): number[] {
  const out: number[] = [];
  for (let to = 0; to < g.cols.length; to++) if (canMove(g, from, idx, to)) out.push(to);
  return out;
}

/** a completed run at the end of the column? (13 cards K…A, one suit unless mixed) */
export function completedAt(col: Col, mixed: boolean): boolean {
  const up = col.up, n = up.length;
  if (n < 13) return false;
  for (let i = 0; i < 13; i++) {
    const c = up[n - 13 + i];
    if (rankOf(c) !== 13 - i) return false;
    if (!mixed && suitOf(c) !== suitOf(up[n - 13])) return false;
  }
  return true;
}

function flip(col: Col): boolean {
  if (col.up.length === 0 && col.down.length) { col.up.push(col.down.pop()!); return true; }
  return false;
}

/** remove completed runs from a column (and turn up the card under them); returns how many were made */
function collect(g: Game, ci: number): number {
  const col = g.cols[ci];
  let n = 0;
  while (completedAt(col, g.rules.mixed)) {
    g.done.push(col.up.splice(col.up.length - 13, 13));
    g.score += 100;
    n++;
    flip(col);
  }
  return n;
}

export interface MoveResult { game: Game; flipped: boolean; completed: number }

export function move(g0: Game, from: number, idx: number, to: number): MoveResult {
  if (!canMove(g0, from, idx, to)) throw new Error("illegal move");
  const g = cloneGame(g0);
  const run = g.cols[from].up.splice(idx);
  g.cols[to].up.push(...run);
  const flipped = flip(g.cols[from]);
  g.moves++; g.score--;
  const completed = collect(g, to);
  return { game: g, flipped, completed };
}

export const canDeal = (g: Game) => g.stock.length > 0 && (g.rules.emptyDeal || !g.cols.some(isEmpty));
export function dealError(g: Game): string | null {
  if (!g.stock.length) return "The stock is empty";
  if (!g.rules.emptyDeal && g.cols.some(isEmpty)) return "Fill every empty column before you deal";
  return null;
}

/** deal a row from the stock: one card onto each column (fewer at the end of a Spiderette stock) */
export function dealRow(g0: Game): MoveResult {
  const err = dealError(g0);
  if (err) throw new Error(err);
  const g = cloneGame(g0);
  let completed = 0;
  for (let c = 0; c < g.cols.length && g.stock.length; c++) g.cols[c].up.push(g.stock.pop()!);
  g.moves++; g.score--;
  for (let c = 0; c < g.cols.length; c++) completed += collect(g, c);
  return { game: g, flipped: false, completed };
}

export const isWon = (g: Game) => g.done.length >= runsToWin(g.rules);

/** after an undo: the earlier position, with the move counters going on (an undo also costs a point) */
export function afterUndo(prev: Game, now: Game): Game {
  const g = cloneGame(prev);
  g.undos = now.undos + 1;
  g.moves = now.moves + 1;
  g.score = prev.score - (now.undos + 1 - prev.undos);
  return g;
}

// ---------------------------------------------------------------- moves, for hints, highlighting and the solver
export interface Move { from: number; idx: number; to: number; score: number; why: string }

/** the legal moves worth considering, best first (deal is not included) */
export function moves(g: Game): Move[] {
  const out: Move[] = [];
  const n = g.cols.length;
  const empties: number[] = [];
  for (let c = 0; c < n; c++) if (isEmpty(g.cols[c])) empties.push(c);
  for (let from = 0; from < n; from++) {
    const src = g.cols[from];
    if (!src.up.length) continue;
    const s = runStart(src.up);
    for (let idx = s; idx < src.up.length; idx++) {
      const card = src.up[idx];
      const below = idx > 0 ? src.up[idx - 1] : null; // the card this run sits on now
      const wholeColumn = idx === 0 && src.down.length === 0;
      const exposes = idx === 0 && src.down.length > 0;
      const sitsSameSuit = below !== null && suitOf(below) === suitOf(card) && rankOf(below) === rankOf(card) + 1;
      const sitsOnParent = below !== null && rankOf(below) === rankOf(card) + 1;
      for (let to = 0; to < n; to++) {
        if (to === from) continue;
        const dst = g.cols[to];
        const t = topOf(dst);
        if (t === null) {
          if (!isEmpty(dst)) continue;
          if (wholeColumn) continue; // a whole column into an empty one changes nothing
          if (to !== empties[0]) continue; // all empty columns are alike
          let sc = 10 + (exposes ? 60 : 0) - (src.up.length - idx);
          if (!exposes && sitsOnParent) sc -= 30;
          out.push({ from, idx, to, score: sc, why: exposes ? "Move it to the empty column to turn up a card" : "Use the empty column" });
          continue;
        }
        if (rankOf(t) !== rankOf(card) + 1) continue;
        const same = suitOf(t) === suitOf(card);
        if (sitsSameSuit && !same) continue; // breaking a run to go off-suit is never better
        if (sitsSameSuit && same && idx > s) { out.push({ from, idx, to, score: 1, why: "Split the run" }); continue; }
        if (sitsOnParent && !same && !exposes && !wholeColumn) continue; // off-suit to off-suit: no gain
        let sc = same ? 50 : 20;
        if (exposes) sc += 40 + Math.min(10, src.down.length);
        if (wholeColumn) sc += 35;
        if (sitsOnParent && same) sc += 10; // from off-suit onto its own suit
        // the longer the same-suit run it joins, the better
        if (same) { const ds = runStart(dst.up); sc += Math.min(12, dst.up.length - ds); }
        out.push({ from, idx, to, score: sc, why: same ? "Build a same-suit run" : exposes ? "Turn up a hidden card" : wholeColumn ? "Empty a column" : "Build down" });
      }
    }
  }
  out.sort((a, b) => b.score - a.score);
  return out;
}

/** the cards you can pick up right now and move somewhere (for highlighting) */
export function movable(g: Game): Set<string> {
  const s = new Set<string>();
  for (let from = 0; from < g.cols.length; from++) {
    const up = g.cols[from].up;
    for (let idx = runStart(up); idx < up.length; idx++) if (targets(g, from, idx).length) s.add(`${from}:${idx}`);
  }
  return s;
}

/** where a tapped card should go: the best legal destination for the run starting at `idx` */
export function bestTarget(g: Game, from: number, idx: number): number | null {
  const src = g.cols[from];
  if (!isRun(src.up, idx)) return null;
  const card = src.up[idx];
  let best: number | null = null, bs = -Infinity;
  for (const to of targets(g, from, idx)) {
    const t = topOf(g.cols[to]);
    let sc = 0;
    if (t === null) sc = idx === 0 && src.down.length === 0 ? -100 : 5;
    else { sc = 20; if (suitOf(t) === suitOf(card)) sc += 40 + (g.cols[to].up.length - runStart(g.cols[to].up)); }
    if (sc > bs) { bs = sc; best = to; }
  }
  return best;
}

/** a hint: the best move, or a deal, or nothing left */
export type Hint = { kind: "move"; move: Move } | { kind: "deal" } | { kind: "none" };
export function hint(g: Game): Hint {
  const ms = moves(g).filter((m) => m.score > 1);
  if (ms.length) return { kind: "move", move: ms[0] };
  if (canDeal(g)) return { kind: "deal" };
  const any = moves(g);
  if (any.length) return { kind: "move", move: any[0] };
  return { kind: "none" };
}
