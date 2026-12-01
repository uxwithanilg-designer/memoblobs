// Neon Ace Hold'em — the deck. A card is 0..51: suit * 13 + (rank - 2), with ranks 2..14 (the Ace is high, and also
// low in the A-2-3-4-5 straight). Suits run ♠ ♥ ♦ ♣.
export type Card = number;

export const SUIT_GLYPH = ["♠", "♥", "♦", "♣"] as const;
export const SUIT_NAME = ["spades", "hearts", "diamonds", "clubs"] as const;
export const RANK_LABEL = ["", "", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"] as const;
export const RANK_NAME = ["", "", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Jack", "Queen", "King", "Ace"] as const;
export const RANK_PLURAL = ["", "", "Twos", "Threes", "Fours", "Fives", "Sixes", "Sevens", "Eights", "Nines", "Tens", "Jacks", "Queens", "Kings", "Aces"] as const;

export const suitOf = (c: Card) => (c / 13) | 0;
export const rankOf = (c: Card) => (c % 13) + 2;
export const cardOf = (suit: number, rank: number): Card => suit * 13 + rank - 2;
export const isRed = (c: Card) => suitOf(c) === 1 || suitOf(c) === 2;
export const label = (c: Card) => `${RANK_LABEL[rankOf(c)]}${SUIT_GLYPH[suitOf(c)]}`;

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
