// Gin Rummy Lounge — the deck. A card is a number 0..51: suit * 13 + (rank - 1). Suits run ♠ ♥ ♣ ♦ (black, red,
// black, red, so a hand sorted by suit alternates colours). Aces are low only: A = 1, J/Q/K = 10, the rest face value.
export type Card = number;
export type Side = 0 | 1;

export const SUIT_GLYPH = ["♠", "♥", "♣", "♦"] as const;
export const SUIT_NAME = ["Spades", "Hearts", "Clubs", "Diamonds"] as const;
export const RANK_LABEL = ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"] as const;
const RANK_WORD = ["", "Ace", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Jack", "Queen", "King"];

export const suitOf = (c: Card) => (c / 13) | 0;
export const rankOf = (c: Card) => (c % 13) + 1;
export const valueOf = (c: Card) => Math.min(10, (c % 13) + 1);
export const cardOf = (suit: number, rank: number): Card => suit * 13 + rank - 1;
export const isRed = (c: Card) => (suitOf(c) & 1) === 1;
export const label = (c: Card) => `${RANK_LABEL[rankOf(c)]}${SUIT_GLYPH[suitOf(c)]}`;
export const longLabel = (c: Card) => `${RANK_WORD[rankOf(c)]} of ${SUIT_NAME[suitOf(c)]}`;
export const sumValue = (cs: readonly Card[]) => cs.reduce((s, c) => s + valueOf(c), 0);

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

export function shuffle<T>(a: T[], rand: () => number): T[] {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}

/** a freshly shuffled 52-card deck; the top of the stock is the last element */
export const newDeck = (rand: () => number): Card[] => shuffle(Array.from({ length: 52 }, (_, i) => i), rand);

/** sort orders for the hand: by suit (then rank) or by rank (then suit) */
export const bySuit = (a: Card, b: Card) => suitOf(a) - suitOf(b) || rankOf(a) - rankOf(b);
export const byRank = (a: Card, b: Card) => rankOf(a) - rankOf(b) || suitOf(a) - suitOf(b);
