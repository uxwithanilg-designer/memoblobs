// Gin Rummy Lounge — the rules. Pure state + actions (no UI), shared by the table, the computer players, the hints and
// scripts/gin_test.mjs. Default = standard tournament Gin:
//  - 52 cards, 10 each, the 21st card face up starts the discard pile. The dealer alternates (or the loser deals); after
//    a drawn hand the same dealer deals again.
//  - First-card offer: the non-dealer may take the up-card; if they pass the dealer may; if both pass, the non-dealer
//    draws from the stock.
//  - A turn: draw (stock or the top discard), then discard. The card just taken from the pile can't go straight back.
//  - Knock with 10 or less deadwood (optional — you may play on for Gin): the knock discard goes face down. The
//    defender lays off onto the knocker's melds (chains too) unless the knocker has Gin.
//  - Gin (0 deadwood) +25 (or 20) and no lay-offs; Big Gin (all 11 cards melded after drawing) +31.
//  - Undercut: the defender's deadwood is equal or lower → the defender scores the difference +25 (or 10/20).
//  - Two cards left in the stock and no knock → the hand is a draw.
//  - Match to 100 (150/250): game bonus +100, +25 per hand won (box), a shutout doubles the winner's total.
// Modes: Classic; Oklahoma (the up-card's value is the knock limit, an Ace means Gin only, a spade up-card doubles the
// hand); Straight Gin (no knocking); Hollywood (three games scored at once).
import { arrange, defend, knockerLayout, type Layoff, type Meld } from "./melds";
import { newDeck, rankOf, suitOf, valueOf, type Card, type Side } from "./cards";

export type Mode = "classic" | "oklahoma" | "straight" | "hollywood";
export interface Rules {
  mode: Mode;
  target: 100 | 150 | 250;
  ginBonus: 20 | 25;
  undercutBonus: 10 | 20 | 25;
  bigGin: boolean;
  dealer: "alternate" | "loser";
}
export const DEFAULT_RULES: Rules = { mode: "classic", target: 100, ginBonus: 25, undercutBonus: 25, bigGin: true, dealer: "alternate" };
export const BIG_GIN_BONUS = 31;
export const GAME_BONUS = 100;
export const BOX_BONUS = 25;
export const KNOCK_MAX = 10;
export const MODE_LABEL: Record<Mode, string> = { classic: "Classic", oklahoma: "Oklahoma", straight: "Straight Gin", hollywood: "Hollywood" };

/** public events, in order — what both players have seen (the computer and the hints track the cards from these) */
export interface Ev { p: Side; a: "up" | "pass" | "stock" | "pile" | "drop"; c?: Card; top?: Card | null }

export type Phase = "offer" | "draw" | "discard" | "over";
export type ResultKind = "knock" | "gin" | "biggin" | "undercut" | "draw";
export interface HandResult {
  kind: ResultKind;
  knocker: Side | null;
  winner: Side | null;
  points: number;
  /** the knocker's (or Gin player's) melds and deadwood */
  kMelds: Meld[];
  kDead: Card[];
  kDw: number;
  /** the defender's melds, lay-offs onto the knocker's melds and what's left */
  dMelds: Meld[];
  dDead: Card[];
  dDw: number;
  layoffs: Layoff[];
  extended: Meld[];
  lines: { label: string; pts: number }[];
  doubled: boolean;
  /** the knock / Gin discard (face down), null for Big Gin or a drawn hand */
  down: Card | null;
}

export interface HandState {
  deck: Card[];
  pile: Card[];
  hands: [Card[], Card[]];
  dealer: Side;
  turn: Side;
  phase: Phase;
  /** during the offer: 0 = the non-dealer decides, 1 = the dealer decides */
  offer: 0 | 1;
  /** both passed the up-card: the non-dealer's first draw must be from the stock */
  stockOnly: boolean;
  /** the card taken from the pile this turn (it can't be discarded straight back) */
  took: Card | null;
  upcard: Card;
  /** most deadwood you may knock with (0 = Gin only) */
  limit: number;
  /** Oklahoma: a spade up-card doubles the hand */
  double: boolean;
  /** completed turns (discards) */
  turns: number;
  history: Ev[];
  result: HandResult | null;
}

export const other = (s: Side): Side => (s === 0 ? 1 : 0);

export function knockLimit(rules: Rules, upcard: Card): number {
  if (rules.mode === "straight") return 0;
  if (rules.mode === "oklahoma") return rankOf(upcard) === 1 ? 0 : valueOf(upcard);
  return KNOCK_MAX;
}

/** deal a hand: 10 cards each, alternately from the non-dealer, then the up-card */
export function deal(rules: Rules, dealer: Side, rand: () => number = Math.random, deck: Card[] = newDeck(rand)): HandState {
  const d = [...deck];
  const hands: [Card[], Card[]] = [[], []];
  const first = other(dealer);
  for (let i = 0; i < 20; i++) hands[i % 2 === 0 ? first : dealer].push(d.pop()!);
  const up = d.pop()!;
  return {
    deck: d, pile: [up], hands, dealer, turn: first, phase: "offer", offer: 0, stockOnly: false, took: null,
    upcard: up, limit: knockLimit(rules, up), double: rules.mode === "oklahoma" && suitOf(up) === 0,
    turns: 0, history: [], result: null,
  };
}

const clone = (h: HandState): HandState => ({ ...h, deck: [...h.deck], pile: [...h.pile], hands: [[...h.hands[0]], [...h.hands[1]]], history: [...h.history] });
const fail = (msg: string): never => { throw new Error(msg); };
export const top = (h: HandState): Card | null => (h.pile.length ? h.pile[h.pile.length - 1] : null);

// ---------------------------------------------------------------- the first-card offer
export function takeUpcard(h0: HandState, p: Side): HandState {
  if (h0.phase !== "offer" || h0.turn !== p) fail("not your offer");
  const h = clone(h0);
  const c = h.pile.pop()!;
  h.hands[p].push(c); h.took = c; h.phase = "discard";
  h.history.push({ p, a: "up", c });
  return h;
}
export function passUpcard(h0: HandState, p: Side): HandState {
  if (h0.phase !== "offer" || h0.turn !== p) fail("not your offer");
  const h = clone(h0);
  h.history.push({ p, a: "pass", c: top(h)! });
  if (h.offer === 0) { h.offer = 1; h.turn = h.dealer; }
  else { h.phase = "draw"; h.turn = other(h.dealer); h.stockOnly = true; }
  return h;
}

// ---------------------------------------------------------------- draw
export const canDrawPile = (h: HandState) => h.phase === "draw" && !h.stockOnly && h.pile.length > 0;
export function drawStock(h0: HandState, p: Side): HandState {
  if (h0.phase !== "draw" || h0.turn !== p) fail("not your draw");
  if (h0.deck.length === 0) fail("stock is empty");
  const h = clone(h0);
  const c = h.deck.pop()!;
  h.history.push({ p, a: "stock", top: h.stockOnly ? null : top(h) });
  h.hands[p].push(c); h.took = null; h.stockOnly = false; h.phase = "discard";
  return h;
}
export function drawPile(h0: HandState, p: Side): HandState {
  if (h0.phase !== "draw" || h0.turn !== p) fail("not your draw");
  if (!canDrawPile(h0)) fail("you must draw from the stock");
  const h = clone(h0);
  const c = h.pile.pop()!;
  h.history.push({ p, a: "pile", c });
  h.hands[p].push(c); h.took = c; h.phase = "discard";
  return h;
}

// ---------------------------------------------------------------- discard / knock / gin
const handAfter = (h: HandState, p: Side, c: Card) => h.hands[p].filter((x) => x !== c);
export const canDiscard = (h: HandState, p: Side, c: Card) => h.phase === "discard" && h.turn === p && h.hands[p].includes(c) && c !== h.took;

/** what discarding `c` would leave: deadwood of the best arrangement of the other 10 */
export const deadwoodAfter = (h: HandState, p: Side, c: Card) => arrange(handAfter(h, p, c)).dw;

/** the discard that leaves the least deadwood (and its deadwood), or null outside the discard step */
export function bestKnock(h: HandState, p: Side): { card: Card; dw: number } | null {
  if (h.phase !== "discard" || h.turn !== p) return null;
  let best: { card: Card; dw: number } | null = null;
  for (const c of h.hands[p]) {
    if (c === h.took) continue;
    const dw = deadwoodAfter(h, p, c);
    if (!best || dw < best.dw || (dw === best.dw && valueOf(c) > valueOf(best.card))) best = { card: c, dw };
  }
  return best;
}
export const canKnockWith = (h: HandState, p: Side, c: Card) => canDiscard(h, p, c) && h.limit > 0 && deadwoodAfter(h, p, c) <= h.limit;
export const canGinWith = (h: HandState, p: Side, c: Card) => canDiscard(h, p, c) && deadwoodAfter(h, p, c) === 0;
export const canBigGin = (rules: Rules, h: HandState, p: Side) => rules.bigGin && h.phase === "discard" && h.turn === p && h.hands[p].length === 11 && arrange(h.hands[p]).dw === 0;

export function discard(h0: HandState, p: Side, c: Card): HandState {
  if (!canDiscard(h0, p, c)) fail(c === h0.took ? "you can't throw back the card you just took" : "can't discard that");
  const h = clone(h0);
  h.hands[p] = handAfter(h, p, c);
  h.pile.push(c); h.took = null; h.turns++;
  h.history.push({ p, a: "drop", c });
  if (h.deck.length <= 2) {
    h.phase = "over";
    h.result = drawnResult();
    return h;
  }
  h.turn = other(p); h.phase = "draw";
  return h;
}

function drawnResult(): HandResult {
  return { kind: "draw", knocker: null, winner: null, points: 0, kMelds: [], kDead: [], kDw: 0, dMelds: [], dDead: [], dDw: 0, layoffs: [], extended: [], lines: [{ label: "Only two cards left in the stock — no score", pts: 0 }], doubled: false, down: null };
}

/** knock (or go Gin, if the 10 left are all melded) discarding `c` face down */
export function knock(rules: Rules, h0: HandState, p: Side, c: Card): HandState {
  if (!canDiscard(h0, p, c)) fail("can't knock with that card");
  const rest = handAfter(h0, p, c);
  const kDw = arrange(rest).dw;
  if (kDw > 0 && (h0.limit === 0 || kDw > h0.limit)) fail(h0.limit === 0 ? "only Gin ends this hand" : `knock with ${h0.limit} or less`);
  const h = clone(h0);
  h.hands[p] = rest; h.took = null; h.turns++;
  h.phase = "over";
  h.result = showdown(rules, h, p, kDw === 0 ? "gin" : "knock", c);
  return h;
}
export function bigGin(rules: Rules, h0: HandState, p: Side): HandState {
  if (!canBigGin(rules, h0, p)) fail("not Big Gin");
  const h = clone(h0);
  h.phase = "over";
  h.result = showdown(rules, h, p, "biggin", null);
  return h;
}

/** score a knock / Gin / Big Gin against the defender's best answer */
export function showdown(rules: Rules, h: HandState, k: Side, kind: "knock" | "gin" | "biggin", down: Card | null): HandResult {
  const lay = knockerLayout(h.hands[k]);
  const d = other(k);
  const def = defend(lay.melds, h.hands[d], kind === "knock");
  const lines: { label: string; pts: number }[] = [];
  let winner: Side, points: number, rk: ResultKind = kind;
  if (kind === "gin" || kind === "biggin") {
    winner = k;
    const bonus = kind === "gin" ? rules.ginBonus : BIG_GIN_BONUS;
    lines.push({ label: kind === "gin" ? "Gin bonus" : "Big Gin bonus", pts: bonus });
    lines.push({ label: "Opponent's deadwood", pts: def.dw });
    points = bonus + def.dw;
  } else if (def.dw <= lay.dw) {
    rk = "undercut"; winner = d;
    lines.push({ label: "Undercut bonus", pts: rules.undercutBonus });
    lines.push({ label: `Deadwood difference (${lay.dw} − ${def.dw})`, pts: lay.dw - def.dw });
    points = rules.undercutBonus + lay.dw - def.dw;
  } else {
    winner = k;
    lines.push({ label: `Deadwood difference (${def.dw} − ${lay.dw})`, pts: def.dw - lay.dw });
    points = def.dw - lay.dw;
  }
  if (h.double) { lines.push({ label: "Spade up-card doubles", pts: points }); points *= 2; }
  return { kind: rk, knocker: k, winner, points, kMelds: lay.melds, kDead: lay.deadwood, kDw: lay.dw, dMelds: def.melds, dDead: def.deadwood, dDw: def.dw, layoffs: def.layoffs, extended: def.extended, lines, doubled: h.double, down };
}

// ---------------------------------------------------------------- the match
export interface Column { score: [number, number]; boxes: [number, number]; done: boolean; winner: Side | null }
export interface HandRecord { n: number; kind: ResultKind; winner: Side | null; points: number; cols: number[]; dealer: Side }
export interface ColumnTotal { winner: Side; points: [number, number]; bonus: number; boxes: [number, number]; shutout: boolean; total: [number, number]; net: number }
export interface MatchState {
  rules: Rules;
  /** the dealer of the next (or current) hand */
  dealer: Side;
  cols: Column[];
  wins: [number, number];
  hands: HandRecord[];
  over: boolean;
  winner: Side | null;
  totals: ColumnTotal[];
}

export function newMatch(rules: Rules, firstDealer: Side): MatchState {
  const n = rules.mode === "hollywood" ? 3 : 1;
  return { rules, dealer: firstDealer, cols: Array.from({ length: n }, () => ({ score: [0, 0], boxes: [0, 0], done: false, winner: null })), wins: [0, 0], hands: [], over: false, winner: null, totals: [] };
}

/**
 * Which games (columns) a hand won by `w` is scored in. Hollywood: every open game where `w` is already on the board,
 * plus the first open game where they aren't yet — so the 1st win goes to game 1, the 2nd to games 1–2, the 3rd and
 * later to all three, and once a game closes the wins move on to the games still open.
 */
export function creditColumns(m: MatchState, w: Side): number[] {
  if (m.cols.length === 1) return m.cols[0].done ? [] : [0];
  const out: number[] = [];
  let fresh = false;
  m.cols.forEach((c, i) => {
    if (c.done) return;
    if (c.boxes[w] > 0) out.push(i);
    else if (!fresh) { out.push(i); fresh = true; }
  });
  return out;
}

export function columnTotal(c: Column, w: Side): ColumnTotal {
  const l = other(w);
  const shutout = c.score[l] === 0;
  const total: [number, number] = [0, 0];
  total[w] = c.score[w] + GAME_BONUS + c.boxes[w] * BOX_BONUS;
  total[l] = c.score[l] + c.boxes[l] * BOX_BONUS;
  if (shutout) total[w] *= 2;
  return { winner: w, points: [...c.score] as [number, number], bonus: GAME_BONUS, boxes: [...c.boxes] as [number, number], shutout, total, net: total[w] - total[l] };
}

/** add a finished hand to the match; returns the new match */
export function scoreHand(m0: MatchState, r: HandResult, handDealer: Side): MatchState {
  const m: MatchState = { ...m0, cols: m0.cols.map((c) => ({ ...c, score: [...c.score] as [number, number], boxes: [...c.boxes] as [number, number] })), wins: [...m0.wins] as [number, number], hands: [...m0.hands], totals: [...m0.totals] };
  const n = m.hands.length + 1;
  if (r.winner === null) {
    m.hands.push({ n, kind: r.kind, winner: null, points: 0, cols: [], dealer: handDealer });
    m.dealer = handDealer; // a drawn hand is dealt again by the same dealer
    return m;
  }
  const w = r.winner;
  const cols = creditColumns(m, w);
  m.wins[w]++;
  for (const i of cols) {
    const c = m.cols[i];
    c.score[w] += r.points; c.boxes[w]++;
    if (c.score[w] >= m.rules.target) { c.done = true; c.winner = w; m.totals[i] = columnTotal(c, w); }
  }
  m.hands.push({ n, kind: r.kind, winner: w, points: r.points, cols, dealer: handDealer });
  m.dealer = m.rules.dealer === "loser" ? other(w) : other(handDealer);
  if (m.cols.every((c) => c.done)) {
    m.over = true;
    const sum: [number, number] = [0, 0];
    for (const t of m.totals) { sum[0] += t.total[0]; sum[1] += t.total[1]; }
    const games: [number, number] = [0, 0];
    for (const c of m.cols) games[c.winner!]++;
    m.winner = sum[0] !== sum[1] ? (sum[0] > sum[1] ? 0 : 1) : games[0] >= games[1] ? 0 : 1;
  }
  return m;
}

/** the match totals so far (for the score sheet): per column, a running total with bonuses when finished */
export function grandTotal(m: MatchState): [number, number] {
  const s: [number, number] = [0, 0];
  m.cols.forEach((c, i) => {
    const t = m.totals[i];
    if (t) { s[0] += t.total[0]; s[1] += t.total[1]; }
    else { s[0] += c.score[0]; s[1] += c.score[1]; }
  });
  return s;
}
