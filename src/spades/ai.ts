// Spades Night — the computer players (your partner and both opponents) and the hints (the Hard player in your seat).
// They only use what a player at the table knows: their own hand, the bids, and the cards played so far.
//  - Easy: bids roughly, plays the obvious card, sometimes wastes a high card or trumps when it needn't.
//  - Medium: bids from a proper count of sure and likely tricks, follows partner, covers a Nil partner, avoids bags
//    once the contract is made.
//  - Hard: also tracks every card played and which players are out of a suit, leads its winners, keeps from leading
//    into a void, protects its own Nil precisely, and goes after the opponents' Nil and contract.
import { SPADES, partnerOf, rankOf, suitOf, type Card, type Seat } from "./cards";
import { BLIND_NIL, NIL, blindAllowed, legalBids, legalPlays, partnered, teamOf, winning, type Bid, type HandState, type Rules } from "./rules";

export type Level = "easy" | "medium" | "hard";

/** how many tricks a hand should take (a careful count of sure and likely winners and trumping chances) */
export function estimate(hand: readonly Card[]): number {
  let t = 0;
  const bySuit: Card[][] = [[], [], [], []];
  for (const c of hand) bySuit[suitOf(c)].push(c);
  for (const s of bySuit) s.sort((a, b) => rankOf(b) - rankOf(a));
  const spades = bySuit[SPADES].length;
  for (let s = 1; s < 4; s++) {
    const cs = bySuit[s], L = cs.length, has = (r: number) => cs.some((c) => rankOf(c) === r);
    if (has(14)) t += L <= 6 ? 1 : 0.7;
    if (has(13)) t += has(14) ? (L <= 5 ? 0.9 : 0.5) : L >= 2 && L <= 4 ? 0.65 : L === 1 ? 0.2 : 0.4;
    if (has(12) && L >= 3 && L <= 4) t += has(14) && has(13) ? 0.6 : has(14) || has(13) ? 0.35 : 0.15;
    // short suits let spades trump
    if (L === 0) t += Math.min(spades, 2) * 0.75;
    else if (L === 1 && spades >= 3) t += 0.55;
    else if (L === 2 && spades >= 4) t += 0.25;
  }
  const sp = bySuit[SPADES], hasS = (r: number) => sp.some((c) => rankOf(c) === r);
  if (hasS(14)) t += 1;
  if (hasS(13)) t += spades >= 2 ? 0.95 : 0.6;
  if (hasS(12)) t += spades >= 3 ? 0.8 : 0.35;
  if (hasS(11)) t += spades >= 4 ? 0.5 : 0.15;
  if (spades > 3) t += (spades - 3) * 0.85;
  return t;
}

/** could this hand go Nil? (low spades, no aces or kings, short of high cards) */
export function nilRisk(hand: readonly Card[]): number {
  let risk = 0;
  const bySuit: Card[][] = [[], [], [], []];
  for (const c of hand) bySuit[suitOf(c)].push(c);
  for (const c of bySuit[SPADES]) risk += rankOf(c) >= 11 ? 3 : rankOf(c) >= 8 ? 1.2 : 0.4;
  if (bySuit[SPADES].length >= 4) risk += 2;
  for (let s = 1; s < 4; s++) {
    const cs = bySuit[s];
    const lows = cs.filter((c) => rankOf(c) <= 6).length;
    for (const c of cs) {
      const r = rankOf(c);
      if (r === 14) risk += 3; else if (r === 13) risk += 2; else if (r === 12) risk += 1.1; else if (r === 11) risk += 0.5;
    }
    if (cs.length && lows === 0) risk += 0.6; // no low card to duck with
  }
  return risk;
}

// ---------------------------------------------------------------- bidding
export function chooseBlind(r: Rules, h: HandState, s: Seat, scores: readonly number[], level: Level, rand: () => number): boolean {
  if (!blindAllowed(r, h, s, scores)) return false;
  const mine = scores[teamOf(r, s)], best = Math.max(...scores.filter((_, i) => i !== teamOf(r, s)));
  const behind = best - mine;
  const p = level === "easy" ? 0.04 : level === "medium" ? (behind >= 200 ? 0.18 : 0.06) : behind >= 250 ? 0.3 : behind >= 150 ? 0.12 : 0.03;
  return rand() < p;
}

export function chooseBid(r: Rules, h: HandState, s: Seat, level: Level, rand: () => number): Bid {
  const legal = legalBids(r, h, s);
  if (legal.length === 1) return legal[0];
  const hand = h.hands[s];
  let est = estimate(hand);
  if (level === "easy") est += (rand() - 0.5) * 2.2;
  const risk = nilRisk(hand);
  const partner = partnered(r) ? h.bids[partnerOf(s)] : null;
  const opp = [1, 3].map((k) => h.bids[(s + k) % 4]).filter(Boolean) as Bid[];
  const nilOk = legal.some((b) => b.nil);
  // Nil: a weak hand with low cards; the Hard player also wants a partner who can cover
  let nilAt = level === "easy" ? 2.2 : level === "medium" ? 3.2 : 4.4;
  if (partner && !partner.nil && partner.n >= 4) nilAt += 1.2;
  if (partner?.nil) nilAt = -1; // never both Nil
  if (r.mode === "suicide") {
    const wantsNil = legal.every((b) => b.nil) || (legal.some((b) => b.nil) && (partner ? false : risk < est * 1.3 + 2));
    if (wantsNil) return NIL;
    const n = Math.max(4, Math.min(13, Math.round(est + (partner?.nil ? 0.8 : 0))));
    return legal.find((b) => !b.nil && b.n === n) ?? legal.filter((b) => !b.nil)[0];
  }
  if (nilOk && risk <= nilAt && est < 2.2) return NIL;
  let n = Math.round(est);
  if (level === "hard") {
    // the table can't make more than 13: trim when the bids already add up high
    const sum = h.bids.reduce((a, b) => a + (b && !b.nil ? b.n : 0), 0);
    if (sum + n > 13) n = Math.max(1, 13 - sum);
    if (partner && partner.nil) n = Math.round(est + 0.4); // covering a Nil partner: we need our own tricks
    if (opp.some((b) => b.nil)) n = Math.max(1, n); // keep enough to bust their Nil
  }
  n = Math.max(1, Math.min(13, n));
  return legal.find((b) => !b.nil && b.n === n) ?? legal.filter((b) => !b.nil).sort((a, b) => Math.abs(a.n - n) - Math.abs(b.n - n))[0] ?? legal[0];
}

/** Blind Nil swap: the Nil player gives away its two most dangerous cards (high spades first, then high cards); the
 *  partner gives back its two lowest side-suit cards (low cards help a Nil) */
export function chooseSwap(h: HandState, s: Seat, nilPlayer: boolean): Card[] {
  const danger = (c: Card) => rankOf(c) + (suitOf(c) === SPADES ? 6 : 0);
  const sorted = [...h.hands[s]].sort((a, b) => (nilPlayer ? danger(b) - danger(a) : danger(a) - danger(b)));
  return sorted.slice(0, 2);
}

// ---------------------------------------------------------------- what's known
interface Know { gone: Set<Card>; void: boolean[][]; spadesLeft: number }
function knowledge(h: HandState, s: Seat): Know {
  const gone = new Set<Card>(h.played.map((p) => p.card));
  for (const c of h.hands[s]) gone.add(c); // our own cards are "known" too
  const v = [0, 1, 2, 3].map(() => [false, false, false, false]);
  for (const p of h.played) if (suitOf(p.card) !== p.led) v[p.seat][p.led] = true;
  let spadesLeft = 13;
  for (const c of gone) if (suitOf(c) === SPADES) spadesLeft--;
  return { gone, void: v, spadesLeft };
}
/** is this card the highest of its suit still out (nobody else can beat it in that suit)? */
function topOfSuit(c: Card, K: Know): boolean {
  for (let r = rankOf(c) + 1; r <= 14; r++) if (!K.gone.has(suitOf(c) * 13 + r - 2)) return false;
  return true;
}

// ---------------------------------------------------------------- playing a card
export function choosePlay(r: Rules, h: HandState, s: Seat, level: Level, rand: () => number): Card {
  const legal = legalPlays(r, h, s);
  if (legal.length === 1) return legal[0];
  const low = (cs: Card[]) => [...cs].sort((a, b) => rankOf(a) - rankOf(b) || (suitOf(a) === SPADES ? 1 : 0) - (suitOf(b) === SPADES ? 1 : 0))[0];
  const high = (cs: Card[]) => [...cs].sort((a, b) => rankOf(b) - rankOf(a))[0];
  const bids = h.bids as Bid[];
  const me = bids[s], partner = partnered(r) ? partnerOf(s) : null;
  const pBid = partner !== null ? bids[partner] : null;
  const team = partner !== null ? [s, partner] : [s];
  const contract = team.reduce((a: number, k) => a + (bids[k].nil ? 0 : bids[k].n), 0);
  const won = team.reduce((a: number, k) => a + (bids[k].nil ? 0 : h.tricks[k]), 0);
  const need = contract - won;
  const opps = ([0, 1, 2, 3] as Seat[]).filter((k) => k !== s && k !== partner);
  const oppNil = opps.filter((k) => bids[k].nil && h.tricks[k] === 0);
  const K = knowledge(h, s);

  if (level === "easy" && rand() < 0.2) return legal[Math.floor(rand() * legal.length)]; // a slip

  // -------- leading
  if (!h.trick.length) {
    if (me.nil) {
      const pool = legal.filter((c) => suitOf(c) !== SPADES).length ? legal.filter((c) => suitOf(c) !== SPADES) : legal;
      if (level !== "hard") return low(pool);
      // the safest lead: the card with the most higher cards still out in its suit (and no one known to be void)
      const above = (c: Card) => { let k = 0; for (let q = rankOf(c) + 1; q <= 14; q++) if (!K.gone.has(suitOf(c) * 13 + q - 2)) k++; return k - (opps.some((o) => K.void[o][suitOf(c)]) ? 3 : 0); };
      return [...pool].sort((a, b) => above(b) - above(a) || rankOf(a) - rankOf(b))[0];
    }
    // Hard: going after an opponent's Nil comes first (busting it swings 200 points)
    if (level === "hard" && oppNil.length) {
      const live = legal.filter((c) => suitOf(c) !== SPADES && !oppNil.some((o) => K.void[o][suitOf(c)]));
      if (live.length) {
        // the lowest card relative to what's still out in its suit: fewest unseen cards below it
        const below = (c: Card) => { let k = 0; for (let q = 2; q < rankOf(c); q++) if (!K.gone.has(suitOf(c) * 13 + q - 2)) k++; return k; };
        return [...live].sort((a, b) => below(a) - below(b) || rankOf(a) - rankOf(b))[0];
      }
    }
    // cash a sure winner when we still need tricks
    if (need > 0 || level === "easy") {
      const sure = legal.filter((c) => (level === "hard" ? topOfSuit(c, K) : rankOf(c) === 14) && (suitOf(c) === SPADES || !opps.some((o) => K.void[o][suitOf(c)])));
      if (sure.length) return high(sure);
    }
    // partner is Nil: lead high in a suit so partner can duck under
    if (pBid?.nil && partner !== null && h.tricks[partner] === 0) {
      const safe = legal.filter((c) => suitOf(c) !== SPADES);
      if (safe.length) return high(safe);
    }
    // an opponent is Nil: lead low to make them win it (Hard: in a suit the Nil player still holds)
    if (oppNil.length) {
      const nonS = legal.filter((c) => suitOf(c) !== SPADES);
      const live = level === "hard" ? nonS.filter((c) => !oppNil.some((o) => K.void[o][suitOf(c)])) : nonS;
      if (live.length) return low(live);
      if (nonS.length) return low(nonS);
    }
    // Hard: partner is out of a suit the opponents still follow: lead it so partner can trump
    if (level === "hard" && need > 0 && partner !== null && !pBid?.nil && K.spadesLeft > 0) {
      const ruff = legal.filter((c) => suitOf(c) !== SPADES && K.void[partner][suitOf(c)] && !K.void[partner][SPADES] && !opps.some((o) => K.void[o][suitOf(c)]));
      if (ruff.length) return low(ruff);
    }
    // otherwise: lead low from the longest side suit (not into a known void), keeping spades
    const bySuit = new Map<number, Card[]>();
    for (const c of legal) { const su = suitOf(c); if (!bySuit.has(su)) bySuit.set(su, []); bySuit.get(su)!.push(c); }
    let best: Card[] | null = null;
    for (const [su, cs] of bySuit) {
      if (su === SPADES && bySuit.size > 1) continue;
      if (level === "hard" && opps.some((o) => K.void[o][su]) && bySuit.size > 1) continue;
      if (!best || cs.length > best.length) best = cs;
    }
    return low(best ?? legal);
  }

  // -------- following
  const led = suitOf(h.trick[0].card);
  const cur = winning(h.trick)!;
  const last = h.trick.length === 3;
  const beats = (c: Card) => winning([...h.trick, { seat: s, card: c }])!.seat === s;
  const winners = legal.filter(beats), losers = legal.filter((c) => !beats(c));
  const cheapest = (cs: Card[]) => [...cs].sort((a, b) => (suitOf(a) === SPADES ? 100 : 0) + rankOf(a) - ((suitOf(b) === SPADES ? 100 : 0) + rankOf(b)))[0];

  // our own Nil: stay under, and throw away the most dangerous cards when we can
  if (me.nil && h.tricks[s] === 0) {
    if (level === "hard") {
      // how likely a card is to win a trick later: high, few cards still out above it, spades worst of all
      const danger = (c: Card) => { let up = 0; for (let q = rankOf(c) + 1; q <= 14; q++) if (!K.gone.has(suitOf(c) * 13 + q - 2)) up++; return rankOf(c) + (suitOf(c) === SPADES ? 8 : 0) - up * 1.5; };
      if (losers.length) return [...losers].sort((a, b) => danger(b) - danger(a))[0];
      // forced over: if someone still plays after us they may go higher, so win as low as we can
      return last ? high(winners) : cheapest(winners);
    }
    if (losers.length) {
      const offSuit = losers.filter((c) => suitOf(c) !== led);
      return offSuit.length ? high(offSuit.filter((c) => suitOf(c) !== SPADES).length ? offSuit.filter((c) => suitOf(c) !== SPADES) : offSuit) : high(losers);
    }
    return high(winners); // forced to win: win with the highest, keep the low cards
  }
  // partner is Nil and could still be caught: win the trick over them (or above what they'll have to beat)
  if (pBid?.nil && partner !== null && h.tricks[partner] === 0) {
    const partnerWinning = cur.seat === partner;
    const partnerToPlay = !h.trick.some((p) => p.seat === partner);
    if ((partnerWinning || partnerToPlay) && winners.length) return partnerToPlay ? high(winners) : cheapest(winners);
    return low(legal);
  }
  // an opponent Nil is winning this trick: leave it with them
  if (oppNil.includes(cur.seat as Seat)) return losers.length ? high(losers) : cheapest(winners);
  // Hard: an opponent Nil still has to play to this trick: keep the bar low so they may have to go over it
  if (level === "hard" && oppNil.some((o) => !h.trick.some((p) => p.seat === o)) && losers.length) {
    const follow = losers.filter((c) => suitOf(c) === led);
    if (follow.length) return low(follow);
  }
  // partner already has it: don't waste a card
  const partnerHas = partner !== null && cur.seat === partner;
  const partnerSafe = partnerHas && (last || (level !== "easy" && (suitOf(cur.card) === SPADES ? topOfSuit(cur.card, K) : topOfSuit(cur.card, K) && !(K.spadesLeft > 0 && opps.some((o) => !h.trick.some((p) => p.seat === o) && K.void[o][led])))));
  if (partnerHas && (partnerSafe || level === "easy")) return losers.length ? low(losers.filter((c) => suitOf(c) !== SPADES).length ? losers.filter((c) => suitOf(c) !== SPADES) : losers) : cheapest(winners);
  // contract made: avoid bags (Medium/Hard) — but Hard keeps taking tricks when the other team is close to being set
  let hunt = false;
  if (level === "hard" && partner !== null) {
    const oc = opps.reduce((a: number, k) => a + (bids[k].nil ? 0 : bids[k].n), 0);
    const ow = opps.reduce((a: number, k) => a + (bids[k].nil && !r.nilCounts ? 0 : h.tricks[k]), 0);
    const left = 13 - h.trickNo;
    hunt = oc - ow > 0 && left - (oc - ow) + 1 <= 3;
  }
  const avoidBags = level !== "easy" && need <= 0 && r.bags && !hunt;
  if (avoidBags && losers.length) return high(losers.filter((c) => suitOf(c) !== SPADES).length ? losers.filter((c) => suitOf(c) !== SPADES) : losers);
  if (winners.length && (need > 0 || hunt || level === "easy" || !losers.length)) {
    // win as cheaply as possible; if more players follow, a sure winner is better than a cheap one
    if (!last && level === "hard") {
      const sure = winners.filter((c) => suitOf(c) === SPADES ? topOfSuit(c, K) : topOfSuit(c, K) && !opps.some((o) => !h.trick.some((p) => p.seat === o) && K.void[o][led] && K.spadesLeft > 0));
      if (sure.length) return cheapest(sure);
    }
    if (level === "easy" && rand() < 0.3) return high(winners);
    return cheapest(winners);
  }
  // can't (or don't want to) win: throw the least useful card
  const throwable = losers.length ? losers : legal;
  const nonSpade = throwable.filter((c) => suitOf(c) !== SPADES);
  if (level === "hard" && nonSpade.length && !nonSpade.some((c) => suitOf(c) === led)) {
    // a discard: keep sure winners, and empty the shortest side suit so our spades can trump it later
    const mine = h.hands[s];
    const len = (su: number) => mine.filter((c) => suitOf(c) === su).length;
    const keep = nonSpade.filter((c) => !topOfSuit(c, K));
    const pool = keep.length ? keep : nonSpade;
    return [...pool].sort((a, b) => len(suitOf(a)) - len(suitOf(b)) || rankOf(a) - rankOf(b))[0];
  }
  return low(nonSpade.length ? nonSpade : throwable);
}

// ---------------------------------------------------------------- hints for you
export interface Hint { text: string; bid?: Bid; card?: Card }
export function hintBid(r: Rules, h: HandState, s: Seat, rand: () => number): Hint {
  const b = chooseBid(r, h, s, "hard", rand);
  const est = estimate(h.hands[s]);
  return { bid: b, text: b.nil ? "Your hand is weak in high cards: Nil looks good." : `Count your winners: about ${est.toFixed(1)} tricks — bid ${b.n}.` };
}
export function hintPlay(r: Rules, h: HandState, s: Seat, rand: () => number): Hint {
  const c = choosePlay(r, h, s, "hard", rand);
  const b = h.bids[s] as Bid, p = partnered(r) ? partnerOf(s) : null;
  const team = p !== null ? [s, p] : [s];
  const need = team.reduce((a: number, k) => a + ((h.bids[k] as Bid).nil ? 0 : (h.bids[k] as Bid).n - h.tricks[k]), 0);
  const K = knowledge(h, s);
  let text: string;
  if (b.nil && h.tricks[s] === 0) text = h.trick.length ? "You're Nil: play the highest card that still loses this trick." : "You're Nil: lead the card least likely to win.";
  else if (!h.trick.length) text = topOfSuit(c, K) && need > 0 ? "Cash a sure winner: nobody can beat this card in its suit." : "Lead low and keep your high cards and spades for later.";
  else {
    const wins = winning([...h.trick, { seat: s, card: c }])!.seat === s;
    const pWin = p !== null && winning(h.trick)!.seat === p;
    if (wins) text = suitOf(c) === SPADES && ledSuitOf(h) !== SPADES ? "Trump it with a spade to take the trick." : need > 0 ? "Take the trick as cheaply as you can." : "Take it: this one stops the other team.";
    else if (pWin) text = "Your partner has this trick: play low.";
    else text = need <= 0 ? "Your bid is made: duck under to avoid bags." : "You can't win this one: throw your least useful card.";
  }
  return { card: c, text };
}
const ledSuitOf = (h: HandState) => (h.trick.length ? suitOf(h.trick[0].card) : -1);
export { BLIND_NIL };
