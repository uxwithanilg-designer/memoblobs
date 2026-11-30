// Gin Rummy Lounge — melds. Sets are 3 or 4 cards of one rank; runs are 3+ cards in a row of one suit (aces low:
// A-2-3 is a run, Q-K-A is not). A card counts in one meld only. `arrange` finds the arrangement with the least
// deadwood over every way of splitting the hand (a card that could go in a set or a run is tried both ways) with a
// subset DP over the hand's bitmask — fast enough to call thousands of times per computer turn.
import { rankOf, suitOf, valueOf, type Card } from "./cards";

export interface Meld { kind: "set" | "run"; cards: Card[] }
export interface Arrangement { melds: Meld[]; deadwood: Card[]; dw: number }
export interface Layoff { card: Card; meld: number }
export interface Defense { melds: Meld[]; layoffs: Layoff[]; deadwood: Card[]; dw: number; extended: Meld[] }

/** every set and run inside the hand (a 4-set also gives its four 3-sets; a long run gives every 3+ stretch) */
export function findMelds(hand: readonly Card[]): Meld[] {
  const out: Meld[] = [];
  const byRank: Card[][] = [[], [], [], [], [], [], [], [], [], [], [], [], [], []];
  const has = new Uint8Array(52);
  for (const c of hand) { byRank[rankOf(c)].push(c); has[c] = 1; }
  for (let r = 1; r <= 13; r++) {
    const g = byRank[r];
    if (g.length < 3) continue;
    const s = [...g].sort((a, b) => a - b);
    out.push({ kind: "set", cards: s });
    if (s.length === 4) for (let i = 0; i < 4; i++) out.push({ kind: "set", cards: s.filter((_, j) => j !== i) });
  }
  for (let su = 0; su < 4; su++) {
    let r = 1;
    while (r <= 13) {
      if (!has[su * 13 + r - 1]) { r++; continue; }
      let e = r;
      while (e < 13 && has[su * 13 + e]) e++;
      if (e - r >= 2) {
        for (let a = r; a <= e - 2; a++) for (let b = a + 2; b <= e; b++) {
          const cs: Card[] = [];
          for (let k = a; k <= b; k++) cs.push(su * 13 + k - 1);
          out.push({ kind: "run", cards: cs });
        }
      }
      r = e + 1;
    }
  }
  return out;
}

// shared scratch for the DP (arrange is never re-entered while it runs)
const MEMO = new Int16Array(1 << 13);
const CHOICE = new Int16Array(1 << 13);

/** the arrangement with the least deadwood (ties prefer melding) */
export function arrange(hand: readonly Card[]): Arrangement {
  const n = hand.length;
  if (n === 0) return { melds: [], deadwood: [], dw: 0 };
  if (n > 13) throw new Error("hand too big");
  const melds = findMelds(hand);
  const pos = new Int8Array(52).fill(-1);
  for (let i = 0; i < n; i++) pos[hand[i]] = i;
  const masks = melds.map((m) => m.cards.reduce((a, c) => a | (1 << pos[c]), 0));
  const byCard: number[][] = Array.from({ length: n }, () => []);
  for (let k = 0; k < masks.length; k++) for (let i = 0; i < n; i++) if (masks[k] & (1 << i)) byCard[i].push(k);
  const vals = hand.map(valueOf);
  const size = 1 << n;
  MEMO.fill(-1, 0, size);
  const f = (mask: number): number => {
    if (mask === 0) return 0;
    const m0 = MEMO[mask];
    if (m0 >= 0) return m0;
    const i = 31 - Math.clz32(mask & -mask);
    let best = vals[i] + f(mask & ~(1 << i)), ch = -1;
    const list = byCard[i];
    for (let j = 0; j < list.length; j++) {
      const m = masks[list[j]];
      if ((m & mask) !== m) continue;
      const v = f(mask & ~m);
      if (v < best || (v === best && ch === -1)) { best = v; ch = list[j]; }
    }
    MEMO[mask] = best; CHOICE[mask] = ch;
    return best;
  };
  const dw = f(size - 1);
  const out: Meld[] = [], dead: Card[] = [];
  let mask = size - 1;
  while (mask) {
    const i = 31 - Math.clz32(mask & -mask);
    f(mask);
    const ch = CHOICE[mask];
    if (ch < 0) { dead.push(hand[i]); mask &= ~(1 << i); }
    else { out.push(melds[ch]); mask &= ~masks[ch]; }
  }
  return { melds: out, deadwood: dead, dw };
}

/** deadwood of the best arrangement */
export const deadwood = (hand: readonly Card[]) => arrange(hand).dw;

// ---------------------------------------------------------------- the fast path (no allocation) for the computer
const F_MASK = new Int32Array(96);
const F_VAL = new Int8Array(13);
const F_POS = new Int8Array(52);
const F_RANK = new Int32Array(14);
/**
 * Deadwood of the best arrangement, plus the highest deadwood card's value in it (what the best discard drops) —
 * the same DP as `arrange`, without building melds. `out[0]` = deadwood, `out[1]` = highest loose card value.
 */
export function quickDw(hand: readonly Card[], out?: Int32Array): number {
  const n = hand.length;
  if (n === 0) { if (out) { out[0] = 0; out[1] = 0; } return 0; }
  F_POS.fill(-1);
  F_RANK.fill(0);
  for (let i = 0; i < n; i++) { const c = hand[i]; F_POS[c] = i; F_VAL[i] = Math.min(10, (c % 13) + 1); F_RANK[(c % 13) + 1] |= 1 << i; }
  let k = 0;
  for (let r = 1; r <= 13; r++) {
    const m = F_RANK[r];
    const cnt = popcount(m);
    if (cnt < 3) continue;
    F_MASK[k++] = m;
    if (cnt === 4) { let x = m; while (x) { const b = x & -x; F_MASK[k++] = m & ~b; x &= ~b; } }
  }
  for (let su = 0; su < 4; su++) {
    let r = 1;
    while (r <= 13) {
      if (F_POS[su * 13 + r - 1] < 0) { r++; continue; }
      let e = r;
      while (e < 13 && F_POS[su * 13 + e] >= 0) e++;
      if (e - r >= 2) for (let a = r; a <= e - 2; a++) {
        let m = (1 << F_POS[su * 13 + a - 1]) | (1 << F_POS[su * 13 + a]);
        for (let b = a + 2; b <= e; b++) { m |= 1 << F_POS[su * 13 + b - 1]; F_MASK[k++] = m; }
      }
      r = e + 1;
    }
  }
  const size = 1 << n;
  MEMO.fill(-1, 0, size);
  const nm = k;
  const f = (mask: number): number => {
    if (mask === 0) return 0;
    const m0 = MEMO[mask];
    if (m0 >= 0) return m0;
    const lo = mask & -mask, i = 31 - Math.clz32(lo);
    let best = F_VAL[i] + f(mask & ~lo), ch = -1;
    for (let j = 0; j < nm; j++) {
      const m = F_MASK[j];
      if (!(m & lo) || (m & mask) !== m) continue;
      const v = f(mask & ~m);
      if (v < best || (v === best && ch === -1)) { best = v; ch = j; }
    }
    MEMO[mask] = best; CHOICE[mask] = ch;
    return best;
  };
  const dw = f(size - 1);
  if (out) {
    let mask = size - 1, hi = 0;
    while (mask) {
      const lo = mask & -mask, i = 31 - Math.clz32(lo);
      f(mask);
      const ch = CHOICE[mask];
      if (ch < 0) { if (F_VAL[i] > hi) hi = F_VAL[i]; mask &= ~lo; } else mask &= ~F_MASK[ch];
    }
    out[0] = dw; out[1] = hi;
  }
  return dw;
}
function popcount(x: number) { let c = 0; while (x) { x &= x - 1; c++; } return c; }

/** deadwood left after laying `cards` off on `melds` (a cheap estimate for the computer's look-ahead) */
export function layOffDw(melds: readonly Meld[], cards: readonly Card[]): number {
  let dw = 0;
  for (const c of layOff(melds, cards).rest) dw += valueOf(c);
  return dw;
}

/** every arrangement that reaches the least deadwood (capped), for picking the knocker's layout */
export function optimalArrangements(hand: readonly Card[], cap = 48): Arrangement[] {
  const best = arrange(hand).dw;
  const melds = findMelds(hand);
  const res: Arrangement[] = [];
  const used = new Set<Card>();
  const cards = [...hand];
  const go = (i: number, chosen: Meld[], dead: Card[], dwSoFar: number) => {
    if (res.length >= cap || dwSoFar > best) return;
    while (i < cards.length && used.has(cards[i])) i++;
    if (i >= cards.length) { if (dwSoFar === best) res.push({ melds: [...chosen], deadwood: [...dead], dw: best }); return; }
    const c = cards[i];
    for (const m of melds) {
      if (!m.cards.includes(c) || m.cards.some((x) => used.has(x))) continue;
      for (const x of m.cards) used.add(x);
      chosen.push(m); go(i + 1, chosen, dead, dwSoFar); chosen.pop();
      for (const x of m.cards) used.delete(x);
    }
    used.add(c); dead.push(c); go(i + 1, chosen, dead, dwSoFar + valueOf(c)); dead.pop(); used.delete(c);
  };
  go(0, [], [], 0);
  return res.length ? res : [arrange(hand)];
}

interface Open { kind: "set" | "run"; suit: number; rank: number; lo: number; hi: number; size: number }
const openOf = (m: Meld): Open => {
  const rs = m.cards.map(rankOf);
  return { kind: m.kind, suit: suitOf(m.cards[0]), rank: rs[0], lo: Math.min(...rs), hi: Math.max(...rs), size: m.cards.length };
};
/** which knocker meld this card can go on (runs first: a run end can open a chain, a set's 4th slot never does) */
function fits(c: Card, open: Open[]): number {
  const r = rankOf(c), s = suitOf(c);
  for (let k = 0; k < open.length; k++) { const o = open[k]; if (o.kind === "run" && o.suit === s && (r === o.lo - 1 || r === o.hi + 1)) return k; }
  for (let k = 0; k < open.length; k++) { const o = open[k]; if (o.kind === "set" && o.rank === r && o.size < 4) return k; }
  return -1;
}

/** lay `cards` off onto `melds` as far as they go, chains included (9 then 10 onto 6-7-8) */
export function layOff(melds: readonly Meld[], cards: readonly Card[]): { layoffs: Layoff[]; rest: Card[]; extended: Meld[] } {
  const open = melds.map(openOf);
  const ext = melds.map((m) => ({ kind: m.kind, cards: [...m.cards] }));
  let rest = [...cards];
  const lay: Layoff[] = [];
  let changed = true;
  while (changed) {
    changed = false;
    const keep: Card[] = [];
    for (const c of rest) {
      const k = fits(c, open);
      if (k < 0) { keep.push(c); continue; }
      const o = open[k], r = rankOf(c);
      if (o.kind === "run") { if (r < o.lo) { o.lo = r; ext[k].cards.unshift(c); } else { o.hi = r; ext[k].cards.push(c); } }
      else { o.size++; ext[k].cards.push(c); }
      lay.push({ card: c, meld: k });
      changed = true;
    }
    rest = keep;
  }
  return { layoffs: lay, rest, extended: ext };
}

/**
 * The defender's best answer to a knock: over every way to meld their own hand (not only the least-deadwood one —
 * keeping a card out of a meld can let it go on the knocker's), lay off what fits and keep the lowest deadwood.
 * With `allowLayoff` false (the knocker went Gin) it is just the defender's best arrangement.
 */
export function defend(knocker: readonly Meld[], hand: readonly Card[], allowLayoff = true): Defense {
  if (!allowLayoff || !knocker.length) {
    const a = arrange(hand);
    return { melds: a.melds, layoffs: [], deadwood: a.deadwood, dw: a.dw, extended: knocker.map((m) => ({ kind: m.kind, cards: [...m.cards] })) };
  }
  const melds = findMelds(hand);
  const cards = [...hand];
  const used = new Set<Card>();
  let best: Defense | null = null;
  const go = (i: number, chosen: Meld[], free: Card[]) => {
    while (i < cards.length && used.has(cards[i])) i++;
    if (i >= cards.length) {
      const l = layOff(knocker, free);
      let dw = 0;
      for (const c of l.rest) dw += valueOf(c);
      if (!best || dw < best.dw || (dw === best.dw && l.layoffs.length < best.layoffs.length)) best = { melds: [...chosen], layoffs: l.layoffs, deadwood: l.rest, dw, extended: l.extended };
      return;
    }
    const c = cards[i];
    for (const m of melds) {
      if (m.cards[0] !== c && !m.cards.includes(c)) continue;
      if (m.cards.some((x) => used.has(x))) continue;
      for (const x of m.cards) used.add(x);
      chosen.push(m); go(i + 1, chosen, free); chosen.pop();
      for (const x of m.cards) used.delete(x);
    }
    used.add(c); free.push(c); go(i + 1, chosen, free); free.pop(); used.delete(c);
  };
  go(0, [], []);
  return best!;
}

/**
 * The knocker's layout: the least deadwood, and among equal layouts the one that leaves the fewest open spots for
 * lay-offs (counted against every card the knocker can't see — no peeking at the defender's hand).
 */
export function knockerLayout(hand: readonly Card[]): Arrangement {
  const all = optimalArrangements(hand);
  if (all.length === 1) return all[0];
  const mine = new Set(hand);
  const others: Card[] = [];
  for (let c = 0; c < 52; c++) if (!mine.has(c)) others.push(c);
  let best = all[0], bestN = Infinity;
  for (const a of all) {
    const n = layOff(a.melds, others).layoffs.length;
    if (n < bestN || (n === bestN && a.melds.length < best.melds.length)) { best = a; bestN = n; }
  }
  return best;
}

/** cards of `hand` that sit in a meld of its best arrangement */
export function meldedSet(hand: readonly Card[]): Set<Card> {
  const s = new Set<Card>();
  for (const m of arrange(hand).melds) for (const c of m.cards) s.add(c);
  return s;
}
