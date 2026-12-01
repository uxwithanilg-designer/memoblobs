// Neon Ace Hold'em — hand ranking. evaluate() scores the best five-card hand inside any 5, 6 or 7 cards as one number:
// a bigger number is a better hand, equal numbers tie (a split pot). The category sits in bits 20–23 and the five
// deciding ranks (the hand, then its kickers) in the nibbles below, so comparing two scores compares the hands exactly
// as the rules do: the category first, then the ranks that make it, then the kickers.
import { RANK_NAME, RANK_PLURAL, rankOf, suitOf, type Card } from "./cards";

export const CATEGORY = ["High Card", "One Pair", "Two Pair", "Three of a Kind", "Straight", "Flush", "Full House", "Four of a Kind", "Straight Flush"] as const;
export const catOf = (score: number) => score >> 20;

const counts = new Int8Array(15);
const suitMask = new Int32Array(4);
const suitCnt = new Int8Array(4);

/** the highest card of a straight inside a 15-bit rank mask (bit r = rank r), or 0; the Ace also plays low (A-2-3-4-5) */
function straightHigh(mask: number): number {
  if (mask & (1 << 14)) mask |= 1 << 1;
  for (let hi = 14; hi >= 5; hi--) if (((mask >> (hi - 4)) & 31) === 31) return hi;
  return 0;
}
function pack(cat: number, r: number[]): number {
  return (cat << 20) | ((r[0] ?? 0) << 16) | ((r[1] ?? 0) << 12) | ((r[2] ?? 0) << 8) | ((r[3] ?? 0) << 4) | (r[4] ?? 0);
}

export function evaluate(cards: readonly Card[]): number {
  counts.fill(0); suitMask.fill(0); suitCnt.fill(0);
  let rankMask = 0;
  for (let i = 0; i < cards.length; i++) {
    const c = cards[i], r = (c % 13) + 2, s = (c / 13) | 0;
    counts[r]++; suitMask[s] |= 1 << r; suitCnt[s]++; rankMask |= 1 << r;
  }
  let flush = 0;
  for (let s = 0; s < 4; s++) {
    if (suitCnt[s] < 5) continue;
    const sf = straightHigh(suitMask[s]);
    if (sf) return pack(8, [sf]);
    flush = suitMask[s];
  }
  let quad = 0; const trips: number[] = [], pairs: number[] = [];
  for (let r = 14; r >= 2; r--) {
    const n = counts[r];
    if (n === 4) quad = r; else if (n === 3) trips.push(r); else if (n === 2) pairs.push(r);
  }
  const kick = (skip: number[], k: number) => { const out: number[] = []; for (let r = 14; r >= 2 && out.length < k; r--) if (counts[r] && !skip.includes(r)) out.push(r); return out; };
  if (quad) return pack(7, [quad, ...kick([quad], 1)]);
  if (trips.length && (trips.length > 1 || pairs.length)) return pack(6, [trips[0], Math.max(trips[1] ?? 0, pairs[0] ?? 0)]);
  if (flush) { const r: number[] = []; for (let x = 14; x >= 2 && r.length < 5; x--) if (flush & (1 << x)) r.push(x); return pack(5, r); }
  const st = straightHigh(rankMask);
  if (st) return pack(4, [st]);
  if (trips.length) return pack(3, [trips[0], ...kick([trips[0]], 2)]);
  if (pairs.length >= 2) return pack(2, [pairs[0], pairs[1], ...kick([pairs[0], pairs[1]], 1)]);
  if (pairs.length) return pack(1, [pairs[0], ...kick([pairs[0]], 3)]);
  return pack(0, kick([], 5));
}

/** the five cards that make the best hand (for lighting them up at the showdown) */
export function bestFive(cards: readonly Card[]): Card[] {
  const n = cards.length;
  if (n <= 5) return [...cards];
  let best = -1, out: Card[] = [];
  const pick: Card[] = [];
  const rec = (from: number) => {
    if (pick.length === 5) { const v = evaluate(pick); if (v > best) { best = v; out = [...pick]; } return; }
    for (let i = from; i <= n - (5 - pick.length); i++) { pick.push(cards[i]); rec(i + 1); pick.pop(); }
  };
  rec(0);
  return out;
}

const r = (score: number, k: number) => (score >> (16 - 4 * k)) & 15;
/** "Full House, Kings full of Fives", "Straight, Five high", "Pair of Aces"... */
export function handName(score: number): string {
  const c = catOf(score), a = r(score, 0), b = r(score, 1);
  switch (c) {
    case 8: return a === 14 ? "Royal Flush" : `Straight Flush, ${RANK_NAME[a]} high`;
    case 7: return `Four of a Kind, ${RANK_PLURAL[a]}`;
    case 6: return `Full House, ${RANK_PLURAL[a]} full of ${RANK_PLURAL[b]}`;
    case 5: return `Flush, ${RANK_NAME[a]} high`;
    case 4: return `Straight, ${RANK_NAME[a]} high`;
    case 3: return `Three of a Kind, ${RANK_PLURAL[a]}`;
    case 2: return `Two Pair, ${RANK_PLURAL[a]} and ${RANK_PLURAL[b]}`;
    case 1: return `Pair of ${RANK_PLURAL[a]}`;
    default: return `High Card, ${RANK_NAME[a]}`;
  }
}
/** a short name for small labels */
export function shortName(score: number): string {
  const c = catOf(score);
  return c === 8 && r(score, 0) === 14 ? "Royal Flush" : CATEGORY[c];
}
/** does a hand use only the board (every player plays the board)? */
export const playsBoard = (hole: readonly Card[], board: readonly Card[]) => board.length === 5 && evaluate([...hole, ...board]) === evaluate(board);
export { rankOf, suitOf };
