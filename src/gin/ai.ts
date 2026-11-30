// Gin Rummy Lounge — the computer players (and the hints, which ask the Hard player what it would do in your seat).
// A player only sees what a real one would: its own hand, the discard pile, the stock count and the public events.
//  - Easy: a relaxed player. Takes a discard only when it makes a meld (and sometimes misses it), throws its biggest
//    loose card (now and then the wrong one), knocks as soon as it can — and sometimes forgets to.
//  - Medium: melds well, weighs the cards that could still come, avoids feeding cards next to the ones you picked up,
//    knocks sensibly (not with high deadwood late in the hand).
//  - Hard: tracks every card picked up, passed and discarded to guess your hand, rates how likely each discard is to
//    help you, times the knock with a Monte-Carlo look at hands you could hold (lay-offs included, so it avoids
//    undercuts) and holds out for Gin when the odds are good.
import { rankOf, rng, suitOf, valueOf, type Card, type Side } from "./cards";
import { arrange, knockerLayout, layOffDw, quickDw } from "./melds";
import { canBigGin, other, top, type Ev, type HandState, type Rules } from "./rules";

export type Level = "easy" | "medium" | "hard";
export type DrawChoice = "pile" | "stock";
export type Play = { kind: "discard" | "knock" | "gin"; card: Card } | { kind: "biggin" };

interface Know { unknown: Card[]; p: Float64Array; oppKnown: Card[]; thrown: Card[]; passed: Card[] }

/** what `me` knows about the other hand, from the public events alone */
export function knowledge(h: HandState, me: Side, track: boolean): Know {
  const opp = other(me);
  const mine = new Set(h.hands[me]);
  const pile = new Set(h.pile);
  const known = new Set<Card>();
  const thrown: Card[] = [], passed: Card[] = [];
  for (const e of h.history as Ev[]) {
    if (e.p !== opp) continue;
    if ((e.a === "up" || e.a === "pile") && e.c !== undefined) known.add(e.c);
    else if (e.a === "drop" && e.c !== undefined) { known.delete(e.c); thrown.push(e.c); }
    else if (e.a === "pass" && e.c !== undefined) passed.push(e.c);
    else if (e.a === "stock" && e.top != null) passed.push(e.top);
  }
  for (const c of [...known]) if (mine.has(c) || pile.has(c)) known.delete(c);
  const unknown: Card[] = [];
  for (let c = 0; c < 52; c++) if (!mine.has(c) && !pile.has(c) && !known.has(c)) unknown.push(c);
  const p = new Float64Array(52);
  for (const c of known) p[c] = 1;
  const slots = Math.max(0, h.hands[opp].length - (h.turn === opp && h.phase === "discard" ? 1 : 0) - known.size);
  const w = unknown.map((u) => {
    let x = 1;
    if (!track) return x;
    const ru = rankOf(u), su = suitOf(u);
    for (const t of thrown) { if (rankOf(t) === ru) x *= 0.55; else if (suitOf(t) === su && Math.abs(rankOf(t) - ru) <= 2) x *= 0.72; }
    for (const t of passed) { if (rankOf(t) === ru) x *= 0.7; else if (suitOf(t) === su && Math.abs(rankOf(t) - ru) <= 1) x *= 0.82; }
    for (const k of known) { if (rankOf(k) === ru) x *= 1.9; else if (suitOf(k) === su && Math.abs(rankOf(k) - ru) <= 2) x *= 1.5; }
    return x;
  });
  const ws = w.reduce((a, b) => a + b, 0) || 1;
  unknown.forEach((u, i) => { p[u] = Math.min(0.92, (slots * w[i]) / ws); });
  return { unknown, p, oppKnown: [...known], thrown, passed };
}

/** chance that the other player can use card `c` (a set with two of its rank, or a run with its neighbours) */
export function danger(c: Card, K: Know): number {
  const r = rankOf(c), s = suitOf(c);
  const q = (rk: number, su: number) => (rk < 1 || rk > 13 ? 0 : K.p[su * 13 + rk - 1]);
  const sp = [0, 1, 2, 3].filter((x) => x !== s).map((x) => q(r, x));
  // at least two of the other three of this rank
  const pSet = sp[0] * sp[1] + sp[0] * sp[2] + sp[1] * sp[2] - 2 * sp[0] * sp[1] * sp[2];
  const pr = 1 - (1 - q(r - 2, s) * q(r - 1, s)) * (1 - q(r - 1, s) * q(r + 1, s)) * (1 - q(r + 1, s) * q(r + 2, s));
  return Math.min(1, 1 - (1 - pSet) * (1 - pr));
}

/** the expected deadwood drop from one stock draw, and the weighted number of cards that would give Gin */
const QO = new Int32Array(2);
function potential(h10: Card[], dw0: number, K: Know): { gain: number; gin: number } {
  let sum = 0, ws = 0, gin = 0;
  const h11 = [...h10, 0];
  for (const u of K.unknown) {
    const w = 1 - K.p[u];
    if (w <= 0.01) continue;
    h11[10] = u;
    quickDw(h11, QO);
    const after = QO[0] - QO[1];
    if (after < dw0) sum += w * (dw0 - after);
    if (after === 0) gin += w;
    ws += w;
  }
  return { gain: ws ? sum / ws : 0, gin };
}

interface Tune { horizon: number; dangerW: number; track: boolean }
/** the Hard player's knobs (scripts/gin_test.mjs plays it against Medium) */
export const HARD = { samples: 32, under: 0.4, ev: 0, low: 0, ginOuts: 2.5, danger: 1, take: 8, steps: 3, horizon: 1.0, meldTake: 1 };
const TUNE: Record<Level, Tune> = {
  easy: { horizon: 0, dangerW: 0, track: false },
  medium: { horizon: 1.4, dangerW: 2.2, track: false },
  hard: { horizon: 2.3, dangerW: 1, track: true },
};

/** how good a 10-card hand is (lower is better): deadwood minus what the next draws should bring */
function value10(h10: Card[], K: Know, t: Tune): number {
  const dw = quickDw(h10);
  const hz = t.track ? HARD.horizon : t.horizon;
  if (!hz) return dw;
  return dw - hz * potential(h10, dw, K).gain;
}

function discardCost(h11: Card[], c: Card, K: Know, t: Tune, lvl: Level, deckLeft: number): number {
  const h10 = h11.filter((x) => x !== c);
  let cost = value10(h10, K, t);
  if (lvl === "medium") {
    // a simple memory: don't feed a card next to (or matching) one the other player picked up
    let risky = 0;
    for (const k of K.oppKnown) if (rankOf(k) === rankOf(c) || (suitOf(k) === suitOf(c) && Math.abs(rankOf(k) - rankOf(c)) <= 2)) risky = 1;
    cost += t.dangerW * risky;
  } else if (lvl === "hard") {
    const late = 1 - Math.min(1, deckLeft / 31);
    cost += HARD.danger * danger(c, K) * (3 + 7 * late) * (0.75 + valueOf(c) / 20);
  }
  return cost;
}

/** the best plain discard for `me` (cost-ranked), never the card just taken */
function pickDiscard(h: HandState, me: Side, lvl: Level, K: Know, rand: () => number): Card {
  const h11 = h.hands[me];
  const cand = h11.filter((c) => c !== h.took);
  if (lvl === "easy") {
    const a = arrange(h11);
    const loose = (a.deadwood.length ? a.deadwood : cand).filter((c) => c !== h.took);
    const pool = loose.length ? loose : cand;
    const sorted = [...pool].sort((x, y) => valueOf(y) - valueOf(x));
    const roll = rand();
    if (roll < 0.1) return cand[Math.floor(rand() * cand.length)]; // a simple mistake
    if (roll < 0.35 && sorted.length > 1) return sorted[1];
    return sorted[0];
  }
  const t = TUNE[lvl];
  let best = cand[0], bc = Infinity;
  for (const c of cand) {
    const v = discardCost(h11, c, K, t, lvl, h.deck.length);
    if (v < bc - 1e-9 || (Math.abs(v - bc) < 1e-9 && valueOf(c) > valueOf(best))) { bc = v; best = c; }
  }
  return best;
}

/** take the up-card / the top discard, or draw from the stock? */
export function chooseDraw(h: HandState, me: Side, lvl: Level, rand: () => number = Math.random): DrawChoice {
  const t0 = top(h);
  if (t0 === null || (h.phase === "draw" && h.stockOnly)) return "stock";
  const hand = h.hands[me];
  const with11 = [...hand, t0];
  const a = arrange(with11);
  const melds = a.melds.some((m) => m.cards.includes(t0));
  if (lvl === "easy") return melds && rand() < 0.8 ? "pile" : "stock";
  const K = knowledge(h, me, TUNE[lvl].track);
  const t = TUNE[lvl];
  const now = value10(hand, K, t);
  let after = Infinity;
  for (const c of hand) after = Math.min(after, value10(with11.filter((x) => x !== c), K, t));
  if (lvl === "medium") {
    if (melds && after < now) return "pile";
    return valueOf(t0) <= 2 && after < now - 5 ? "pile" : "stock";
  }
  // hard: taking shows the other player what you collect — ask for a clear gain
  if (melds && after <= now - HARD.meldTake) return "pile";
  return after < now - HARD.take ? "pile" : "stock";
}

/** Monte Carlo: hands the other player could hold now (their known cards + likely unknowns, improved over their turns) */
function sampleHands(h: HandState, me: Side, K: Know, n: number, rand: () => number): Card[][] {
  const opp = other(me);
  const size = h.hands[opp].length;
  const oppTurns = h.history.filter((e) => e.p === opp && e.a === "drop").length;
  const steps = Math.min(HARD.steps, oppTurns);
  const out: Card[][] = [];
  const pool0 = K.unknown;
  const w0 = pool0.map((u) => Math.max(0.02, K.p[u]));
  for (let s = 0; s < n; s++) {
    const hand = [...K.oppKnown];
    const pool = [...pool0], w = [...w0];
    const pull = () => {
      let tot = 0;
      for (const x of w) tot += x;
      let r = rand() * tot, i = 0;
      while (i < w.length - 1 && (r -= w[i]) > 0) i++;
      const c = pool[i]; pool.splice(i, 1); w.splice(i, 1);
      return c;
    };
    while (hand.length < size && pool.length) hand.push(pull());
    // they have been improving this hand for a while: replay a few draw-and-throw turns
    for (let k = 0; k < steps && pool.length; k++) {
      const i = Math.floor(rand() * pool.length);
      const c = pool[i]; pool.splice(i, 1); w.splice(i, 1);
      const before = quickDw(hand);
      hand.push(c);
      quickDw(hand, QO);
      if (QO[0] - QO[1] >= before) { hand.pop(); continue; } // no use: throw it straight back
      const a = arrange(hand);
      let worst = -1, wv = -1;
      for (const d of a.deadwood) if (valueOf(d) > wv) { wv = valueOf(d); worst = d; }
      hand.splice(hand.indexOf(worst >= 0 ? worst : c), 1);
    }
    out.push(hand);
  }
  return out;
}

/** after drawing: discard, knock, Gin or Big Gin */
export function choosePlay(rules: Rules, h: HandState, me: Side, lvl: Level, rand: () => number = Math.random): Play {
  const hand = h.hands[me];
  if (canBigGin(rules, h, me)) return { kind: "biggin" };
  // Gin whenever it's there
  let ginCard: Card | null = null, kCard: Card | null = null, kDw = Infinity;
  for (const c of hand) {
    if (c === h.took) continue;
    const dw = quickDw(hand.filter((x) => x !== c));
    if (dw === 0 && (ginCard === null || valueOf(c) > valueOf(ginCard))) ginCard = c;
    if (dw < kDw || (dw === kDw && kCard !== null && valueOf(c) > valueOf(kCard))) { kDw = dw; kCard = c; }
  }
  if (ginCard !== null) return { kind: "gin", card: ginCard };
  const K = knowledge(h, me, TUNE[lvl].track);
  const plain = pickDiscard(h, me, lvl, K, rand);
  const canKnock = h.limit > 0 && kCard !== null && kDw <= h.limit;
  if (!canKnock) return { kind: "discard", card: plain };
  if (lvl === "easy") return rand() < 0.82 ? { kind: "knock", card: kCard! } : { kind: "discard", card: plain };
  if (lvl === "medium") {
    const late = h.deck.length < 12;
    if (kDw <= 4 || !late || kDw <= 6) return { kind: "knock", card: kCard! };
    return { kind: "discard", card: plain };
  }
  // hard: what would a knock earn against the hands they could hold?
  const after = hand.filter((x) => x !== kCard);
  const lay = knockerLayout(after);
  const opp = sampleHands(h, me, K, HARD.samples, rand);
  let ev = 0, under = 0, close = 0;
  for (const oh of opp) {
    const a = arrange(oh);
    const dDw = layOffDw(lay.melds, a.deadwood);
    if (dDw <= lay.dw) { under++; ev -= lay.dw - dDw + rules.undercutBonus; }
    else ev += dDw - lay.dw;
    if (a.dw <= Math.max(h.limit, 6)) close++;
  }
  ev /= opp.length;
  const pUnder = under / opp.length, pClose = close / opp.length;
  // hold out for Gin with a strong hand early, while they are far from knocking
  if (kDw <= 4) {
    const pot = potential(after, kDw, K);
    if (pot.gin >= HARD.ginOuts && h.deck.length >= 14 && pClose < 0.2 && pUnder < 0.25) return { kind: "discard", card: plain };
  }
  if (kDw <= HARD.low) return { kind: "knock", card: kCard! };
  if (pUnder <= HARD.under && ev > HARD.ev) return { kind: "knock", card: kCard! };
  if (ev > 6 && pUnder <= 0.4) return { kind: "knock", card: kCard! };
  // late and they look close: knock anyway before they do, if it isn't a likely undercut
  if (h.deck.length < 8 && pUnder < 0.5 && ev > -4) return { kind: "knock", card: kCard! };
  return { kind: "discard", card: plain };
}

/** first-card offer: take the up-card? (same judgement as a draw from the pile) */
export const chooseOffer = (h: HandState, me: Side, lvl: Level, rand: () => number = Math.random): boolean => chooseDraw(h, me, lvl, rand) === "pile";

// ---------------------------------------------------------------- hints (the Hard player in your seat)
export interface Hint { kind: "take" | "pass" | "pile" | "stock" | "discard" | "knock" | "gin" | "biggin"; card?: Card; text: string }
export function hintFor(rules: Rules, h: HandState, me: Side): Hint | null {
  if (h.turn !== me || h.phase === "over") return null;
  const rand = rng(h.turns * 131 + h.deck.length * 7 + 3);
  if (h.phase === "offer") {
    const take = chooseOffer(h, me, "hard", rand);
    return take ? { kind: "take", card: top(h)!, text: "Take the up-card — it fits your hand." } : { kind: "pass", text: "Pass — the up-card doesn't help you." };
  }
  if (h.phase === "draw") {
    const d = chooseDraw(h, me, "hard", rand);
    return d === "pile" ? { kind: "pile", card: top(h)!, text: "Take the top discard — it helps your melds." } : { kind: "stock", text: "Draw from the deck." };
  }
  const p = choosePlay(rules, h, me, "hard", rand);
  if (p.kind === "biggin") return { kind: "biggin", text: "All 11 cards are melded — call Big Gin!" };
  if (p.kind === "gin") return { kind: "gin", card: p.card, text: "You have Gin! Discard this card and go Gin." };
  if (p.kind === "knock") return { kind: "knock", card: p.card, text: "Knock now, discarding this card face down." };
  return { kind: "discard", card: p.card, text: "Discard this card." };
}
