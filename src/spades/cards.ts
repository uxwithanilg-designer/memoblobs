// Spades Night — the deck. A card is 0..51: suit * 13 + (rank - 2), with ranks 2..14 (the Ace is high). Suits run
// ♠ ♥ ♣ ♦ — spades are suit 0, the trump suit.
export type Card = number;
export type Seat = 0 | 1 | 2 | 3; // 0 = you (South), 1 = West, 2 = North (your partner), 3 = East — play goes clockwise

export const SUIT_GLYPH = ["♠", "♥", "♣", "♦"] as const;
export const SUIT_NAME = ["Spades", "Hearts", "Clubs", "Diamonds"] as const;
export const RANK_LABEL = ["", "", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"] as const;
export const SPADES = 0;

export const suitOf = (c: Card) => (c / 13) | 0;
export const rankOf = (c: Card) => (c % 13) + 2;
export const cardOf = (suit: number, rank: number): Card => suit * 13 + rank - 2;
export const isRed = (c: Card) => (suitOf(c) & 1) === 1;
export const label = (c: Card) => `${RANK_LABEL[rankOf(c)]}${SUIT_GLYPH[suitOf(c)]}`;
export const next = (s: Seat): Seat => ((s + 1) % 4) as Seat;
export const partnerOf = (s: Seat): Seat => ((s + 2) % 4) as Seat;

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
export function shuffled(rand: () => number): Card[] {
  const a = Array.from({ length: 52 }, (_, i) => i);
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}
/** a hand sorted for display: spades first, then hearts, clubs, diamonds (alternating colours), high to low */
export const handOrder = (a: Card, b: Card) => suitOf(a) - suitOf(b) || rankOf(b) - rankOf(a);
