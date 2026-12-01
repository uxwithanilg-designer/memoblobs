// Spades Night — the rules (no UI), shared by the table, the computer players and scripts/spades_test.mjs.
//
// Classic partnership Spades: four players, you and the player opposite against the two others. 13 cards each; the
// deal moves clockwise every hand.
//  - Bidding, clockwise from the dealer's left: how many tricks you'll take (1–13), or Nil (none at all). A player
//    whose team is 100 or more behind may bid Blind Nil before looking at the cards; then the Blind Nil player and the
//    partner swap two cards (option). Team contract = the two partners' bids added (Nil bids don't count).
//  - Play: the dealer's left leads (or the 2♣, option). Follow suit if you can; if you can't, play anything — a spade
//    trumps. Spades can't be led until one has been played on another suit ("broken"), unless you hold only spades.
//    The highest spade wins the trick, else the highest card of the suit led; the winner leads next.
//  - Score: contract made = 10 per trick bid, plus 1 per extra trick (a "bag"); missed = minus 10 per trick bid.
//    Every 10 bags cost 100. Nil: +100 (Blind +200) if the Nil player takes no trick, otherwise −100 (−200); a failed
//    Nil's tricks are bags (or count toward the partner's bid, option). 10-for-200 (option): a contract of 10 or
//    more scores double. First team to the target (500) wins; a team at −200 loses (option).
// Variants: Solo (cutthroat — everyone for themselves), Whiz (bid exactly your spades, or Nil), Mirror (bid exactly
// your spades), Suicide (in each team one partner bids Nil and the other at least 4).
import { SPADES, partnerOf, rankOf, shuffled, suitOf, type Card, type Seat, next } from "./cards";

export type Mode = "partners" | "solo" | "whiz" | "mirror" | "suicide";
export interface Rules {
  mode: Mode;
  target: 250 | 300 | 500 | 1000;
  mercy: boolean;        // a team (player) at −200 loses
  bags: boolean;         // every 10 bags cost 100
  nil: boolean;
  blindNil: boolean;     // only when your team is 100+ behind
  exchange: boolean;     // Blind Nil: swap two cards with your partner
  breakSpades: boolean;  // no leading spades until broken
  twoClubs: boolean;     // the 2♣ leads the first trick
  nilCounts: boolean;    // a failed Nil's tricks count toward the partner's bid (otherwise they're bags)
  tenFor200: boolean;    // a contract of 10+ scores double
}
export const DEFAULT_RULES: Rules = { mode: "partners", target: 500, mercy: true, bags: true, nil: true, blindNil: true, exchange: true, breakSpades: true, twoClubs: false, nilCounts: false, tenFor200: false };
export const MODE_LABEL: Record<Mode, string> = { partners: "Partners", solo: "Solo", whiz: "Whiz", mirror: "Mirror", suicide: "Suicide" };

export interface Bid { n: number; nil: boolean; blind: boolean }
export const NIL: Bid = { n: 0, nil: true, blind: false };
export const BLIND_NIL: Bid = { n: 0, nil: true, blind: true };
export interface Play { seat: Seat; card: Card }
export type Phase = "blind" | "bid" | "exchange" | "play" | "over";

export interface HandState {
  dealer: Seat;
  hands: Card[][];
  phase: Phase;
  turn: Seat;
  bids: (Bid | null)[];
  /** players who were offered Blind Nil and said no (they've seen their cards) */
  looked: boolean[];
  /** Blind Nil card swaps still to do: [nil player, step] — step 0 the Nil player gives two, step 1 the partner gives two back */
  swaps: { seat: Seat; step: 0 | 1; given: Card[] }[];
  trick: Play[];
  leader: Seat;
  tricks: number[];
  broken: boolean;
  /** every card played, in order, with the trick number (the computer players track cards from this) */
  played: { seat: Seat; card: Card; trick: number; led: number }[];
  trickNo: number;
  /** the last finished trick (for the table to show) */
  last: { plays: Play[]; winner: Seat } | null;
}

/** the "teams": two partnerships, or four players in Solo */
export const teamsOf = (r: Rules): Seat[][] => (r.mode === "solo" ? [[0], [1], [2], [3]] : [[0, 2], [1, 3]]);
export const teamOf = (r: Rules, s: Seat) => (r.mode === "solo" ? s : s % 2);
export const partnered = (r: Rules) => r.mode !== "solo";

export function deal(dealer: Seat, rand: () => number = Math.random, deck: Card[] = shuffled(rand)): HandState {
  const hands: Card[][] = [[], [], [], []];
  let s = next(dealer);
  for (const c of deck) { hands[s].push(c); s = next(s); }
  return {
    dealer, hands, phase: "bid", turn: next(dealer), bids: [null, null, null, null], looked: [false, false, false, false], swaps: [],
    trick: [], leader: next(dealer), tricks: [0, 0, 0, 0], broken: false, played: [], trickNo: 0, last: null,
  };
}
export const clone = (h: HandState): HandState => ({
  ...h, hands: h.hands.map((x) => [...x]), bids: [...h.bids], looked: [...h.looked], swaps: h.swaps.map((x) => ({ ...x, given: [...x.given] })),
  trick: [...h.trick], tricks: [...h.tricks], played: [...h.played], last: h.last ? { plays: [...h.last.plays], winner: h.last.winner } : null,
});
const fail = (m: string): never => { throw new Error(m); };

// ---------------------------------------------------------------- bidding
export const spadeCount = (hand: readonly Card[]) => hand.filter((c) => suitOf(c) === SPADES).length;

/** could this seat still bid Blind Nil this hand (it hasn't looked or bid, and its side is 100+ behind)? */
export function blindPossible(r: Rules, h: HandState, s: Seat, scores: readonly number[]): boolean {
  if (!r.nil || !r.blindNil || h.phase !== "bid" || h.looked[s] || h.bids[s]) return false;
  if (r.mode === "whiz" || r.mode === "mirror") return false;
  if (r.mode === "suicide" && h.bids[partnerOf(s)]?.nil) return false; // the partner is already the Nil of the pair
  const mine = scores[teamOf(r, s)];
  const best = Math.max(...scores.filter((_, i) => i !== teamOf(r, s)));
  return best - mine >= 100;
}
/** may this seat bid Blind Nil now (before looking at the cards)? `scores` are the team scores so far */
export const blindAllowed = (r: Rules, h: HandState, s: Seat, scores: readonly number[]) => h.turn === s && blindPossible(r, h, s, scores);

/** the bids this seat may make now (Blind Nil apart) */
export function legalBids(r: Rules, h: HandState, s: Seat): Bid[] {
  const sp = spadeCount(h.hands[s]);
  const nums = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => ({ n: from + i, nil: false, blind: false }));
  switch (r.mode) {
    case "whiz": return sp === 0 ? [NIL] : r.nil ? [{ n: sp, nil: false, blind: false }, NIL] : [{ n: sp, nil: false, blind: false }];
    case "mirror": return sp === 0 ? [NIL] : [{ n: sp, nil: false, blind: false }];
    case "suicide": {
      const p = h.bids[partnerOf(s)];
      if (!p) return [NIL, ...nums(4, 13)];          // first of the pair: Nil, or at least 4
      return p.nil ? nums(4, 13) : [NIL];             // the other one does the other
    }
    default: return r.nil ? [NIL, ...nums(1, 13)] : nums(1, 13);
  }
}
const sameBid = (a: Bid, b: Bid) => a.nil === b.nil && (a.nil || a.n === b.n);

export function bid(r: Rules, h0: HandState, s: Seat, b: Bid, scores: readonly number[] = [0, 0, 0, 0]): HandState {
  if (h0.phase !== "bid" || h0.turn !== s) fail("not your bid");
  if (b.blind) { if (!blindAllowed(r, h0, s, scores)) fail("Blind Nil isn't allowed now"); }
  else if (!legalBids(r, h0, s).some((x) => sameBid(x, b))) fail("that bid isn't allowed");
  const h = clone(h0);
  h.bids[s] = { n: b.nil ? 0 : b.n, nil: b.nil, blind: b.blind };
  h.looked[s] = true;
  h.turn = next(s);
  if (h.bids.every(Boolean)) {
    // Blind Nil swaps come next, then play
    if (r.exchange && partnered(r)) for (let k = 0; k < 4; k++) { const sk = ((next(h.dealer) + k) % 4) as Seat; if (h.bids[sk]!.blind) h.swaps.push({ seat: sk, step: 0, given: [] }); }
    if (h.swaps.length) { h.phase = "exchange"; h.turn = h.swaps[0].seat; }
    else startPlay(r, h);
  }
  return h;
}
/** a seat that has seen its cards can no longer bid Blind Nil */
export function look(h0: HandState, s: Seat): HandState { const h = clone(h0); h.looked[s] = true; return h; }

function startPlay(r: Rules, h: HandState) {
  h.phase = "play";
  if (r.twoClubs) {
    const two = 2 * 13; // 2♣ (suit 2, rank 2)
    h.leader = h.hands.findIndex((x) => x.includes(two)) as Seat;
  } else h.leader = next(h.dealer);
  h.turn = h.leader;
}

/** Blind Nil swap: the Nil player gives two cards, then the partner gives two back */
export function swap(r: Rules, h0: HandState, s: Seat, cards: Card[]): HandState {
  if (h0.phase !== "exchange") fail("no swap now");
  const x = h0.swaps[0];
  const giver = x.step === 0 ? x.seat : partnerOf(x.seat);
  if (s !== giver) fail("not your swap");
  if (cards.length !== 2 || new Set(cards).size !== 2 || !cards.every((c) => h0.hands[s].includes(c))) fail("pick two of your cards");
  const h = clone(h0);
  const to = partnerOf(s);
  h.hands[s] = h.hands[s].filter((c) => !cards.includes(c));
  h.hands[to].push(...cards);
  const cur = h.swaps[0];
  if (cur.step === 0) { cur.step = 1; cur.given = [...cards]; h.turn = partnerOf(cur.seat); }
  else { h.swaps.shift(); if (h.swaps.length) h.turn = h.swaps[0].seat; else startPlay(r, h); }
  return h;
}
/** which seat must swap now (and whether it's the Nil player or the partner) */
export const swapper = (h: HandState): Seat | null => (h.phase !== "exchange" || !h.swaps.length ? null : h.swaps[0].step === 0 ? h.swaps[0].seat : partnerOf(h.swaps[0].seat));

// ---------------------------------------------------------------- play
export const ledSuit = (h: HandState) => (h.trick.length ? suitOf(h.trick[0].card) : -1);

export function legalPlays(r: Rules, h: HandState, s: Seat): Card[] {
  if (h.phase !== "play" || h.turn !== s) return [];
  const hand = h.hands[s];
  if (!h.trick.length) {
    if (r.twoClubs && h.trickNo === 0) { const two = 26; if (hand.includes(two)) return [two]; }
    if (r.breakSpades && !h.broken) {
      const non = hand.filter((c) => suitOf(c) !== SPADES);
      if (non.length) return non; // spades not broken: lead anything else
    }
    return [...hand];
  }
  const led = ledSuit(h);
  const follow = hand.filter((c) => suitOf(c) === led);
  return follow.length ? follow : [...hand];
}

/** the seat winning the trick so far */
export function winning(trick: readonly Play[]): Play | null {
  if (!trick.length) return null;
  const led = suitOf(trick[0].card);
  let best = trick[0];
  for (const p of trick.slice(1)) {
    const bs = suitOf(best.card), ps = suitOf(p.card);
    if (ps === SPADES && bs !== SPADES) best = p;
    else if (ps === bs && rankOf(p.card) > rankOf(best.card)) best = p;
    else if (ps === led && bs === led && rankOf(p.card) > rankOf(best.card)) best = p;
  }
  return best;
}

export function playCard(r: Rules, h0: HandState, s: Seat, c: Card): HandState {
  if (!legalPlays(r, h0, s).includes(c)) fail(h0.phase !== "play" || h0.turn !== s ? "not your turn" : h0.trick.length ? "follow suit" : "spades aren't broken yet");
  const h = clone(h0);
  h.hands[s] = h.hands[s].filter((x) => x !== c);
  const led = h.trick.length ? suitOf(h.trick[0].card) : suitOf(c);
  h.trick.push({ seat: s, card: c });
  h.played.push({ seat: s, card: c, trick: h.trickNo, led });
  if (suitOf(c) === SPADES) h.broken = true; // leading a spade (only possible once broken or when holding only spades) or trumping
  if (h.trick.length < 4) { h.turn = next(s); return h; }
  const w = winning(h.trick)!.seat;
  h.tricks[w]++;
  h.last = { plays: h.trick, winner: w };
  h.trick = [];
  h.trickNo++;
  h.leader = w; h.turn = w;
  if (h.trickNo === 13) h.phase = "over";
  return h;
}

// ---------------------------------------------------------------- scoring
export interface TeamResult { team: number; seats: Seat[]; bid: number; won: number; points: number; bags: number; lines: { label: string; pts: number }[]; nils: { seat: Seat; blind: boolean; made: boolean }[]; set: boolean }
export interface MatchState { rules: Rules; scores: number[]; bags: number[]; dealer: Seat; hands: { results: TeamResult[]; bids: Bid[]; tricks: number[] }[]; over: boolean; winner: number | null }

export function newMatch(r: Rules, dealer: Seat): MatchState {
  const n = teamsOf(r).length;
  return { rules: r, scores: new Array(n).fill(0), bags: new Array(n).fill(0), dealer, hands: [], over: false, winner: null };
}

/** score a finished hand for every team (the bag count carried in is used for the penalty) */
export function scoreHand(r: Rules, h: HandState, carriedBags: readonly number[]): TeamResult[] {
  return teamsOf(r).map((seats, team) => {
    const lines: { label: string; pts: number }[] = [];
    let points = 0, bags = 0;
    const nils: TeamResult["nils"] = [];
    let contract = 0, won = 0;
    for (const s of seats) {
      const b = h.bids[s]!;
      if (b.nil) {
        const made = h.tricks[s] === 0;
        nils.push({ seat: s, blind: b.blind, made });
        const v = b.blind ? 200 : 100;
        points += made ? v : -v;
        lines.push({ label: `${b.blind ? "Blind Nil" : "Nil"} ${made ? "made" : "failed"}`, pts: made ? v : -v });
        if (!made) { if (r.nilCounts) won += h.tricks[s]; else bags += h.tricks[s]; }
      } else { contract += b.n; won += h.tricks[s]; }
    }
    let set = false;
    if (contract > 0) {
      const k = r.tenFor200 && contract >= 10 ? 20 : 10;
      if (won >= contract) {
        points += k * contract; lines.push({ label: `Contract ${contract} made`, pts: k * contract });
        bags += won - contract;
      } else { set = true; points -= k * contract; lines.push({ label: `Set: took ${won} of ${contract}`, pts: -k * contract }); }
    } else bags += won; // a team of Nil bids: any tricks are bags
    if (bags) lines.push({ label: `${bags} bag${bags > 1 ? "s" : ""}`, pts: bags });
    points += bags;
    if (r.bags) {
      const total = carriedBags[team] + bags;
      const pen = Math.floor(total / 10);
      if (pen) { points -= 100 * pen; lines.push({ label: `${pen * 10} bags penalty`, pts: -100 * pen }); }
    }
    return { team, seats, bid: contract, won, points, bags, lines, nils, set };
  });
}

/** add a scored hand to the match; returns the new match */
export function addHand(m0: MatchState, h: HandState): MatchState {
  const r = m0.rules;
  const results = scoreHand(r, h, m0.bags);
  const m: MatchState = { ...m0, scores: [...m0.scores], bags: [...m0.bags], hands: [...m0.hands] };
  results.forEach((t) => {
    m.scores[t.team] += t.points;
    m.bags[t.team] = r.bags ? (m.bags[t.team] + t.bags) % 10 : m.bags[t.team] + t.bags;
  });
  m.hands.push({ results, bids: h.bids.map((b) => b!), tricks: [...h.tricks] });
  m.dealer = next(m0.dealer);
  // the end: someone at the target with the clear lead, or (mercy) someone down at −200
  const top = Math.max(...m.scores);
  const leaders = m.scores.map((s, i) => [s, i]).filter(([s]) => s === top).map(([, i]) => i);
  if (top >= r.target && leaders.length === 1) { m.over = true; m.winner = leaders[0]; }
  else if (r.mercy && m.scores.some((s) => s <= -200)) {
    if (leaders.length === 1) { m.over = true; m.winner = leaders[0]; }
  }
  return m;
}
