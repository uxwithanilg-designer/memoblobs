// Neon Ace Hold'em — one hand of Texas Hold'em (no UI), shared by the table, the computer players and
// scripts/holdem_test.mjs.
//
//  - The button moves one live seat to the left each hand; the next two seats post the small and big blinds (heads-up,
//    the button posts the small blind). Antes, when the level has them, are posted by everyone first.
//  - Two hole cards each, then betting rounds: preflop (first to act is left of the big blind; heads-up, the button),
//    the flop (three cards), the turn and the river (one card each) — a card is burned before each. After the flop the
//    first live seat left of the button acts first.
//  - No-Limit: a bet is at least the big blind; a raise is at least the size of the last full bet or raise; any player
//    may go all-in. Pot-Limit: at most the pot (after calling). Fixed-Limit: bets and raises of one small bet preflop
//    and on the flop, two on the turn and river, capped at a bet and three raises a round.
//  - An all-in raise smaller than a full raise doesn't re-open the betting: players who already acted can only call or
//    fold. A player who is short may call all-in for less; side pots keep it fair. A bet nobody calls goes back.
//  - With one player left the pot is theirs; otherwise the best five-card hand from hole cards and board wins each pot
//    it's in (ties split, an odd chip to the first winner left of the button). With nobody left to bet, the hands are
//    turned up and the board is dealt out.
import { shuffled, type Card } from "./cards";
import { evaluate } from "./eval";

export type Limit = "nl" | "pl" | "fl";
export const LIMIT_LABEL: Record<Limit, string> = { nl: "No-Limit", pl: "Pot-Limit", fl: "Fixed-Limit" };
export interface Blinds { sb: number; bb: number; ante: number }
export type Street = "preflop" | "flop" | "turn" | "river" | "showdown";
export const STREETS: Street[] = ["preflop", "flop", "turn", "river", "showdown"];

export interface Seat {
  inHand: boolean;
  stack: number;
  cards: Card[];
  folded: boolean;
  allIn: boolean;
  /** chips put in on this street */
  bet: number;
  /** chips put in this hand (antes included) */
  total: number;
  /** the full-raise count when this player last acted on this street (-1: not yet) */
  acted: number;
}
export type ActKind = "ante" | "sb" | "bb" | "fold" | "check" | "call" | "bet" | "raise";
export interface Act { seat: number; kind: ActKind; amount: number; to: number; allIn: boolean; street: Street }
export interface PotResult { amount: number; eligible: number[]; winners: number[]; score: number; returned: boolean }
export interface HandResult { pots: PotResult[]; won: number[]; scores: (number | null)[]; uncontested: boolean; showdown: number[] }
export interface HandState {
  limit: Limit;
  blinds: Blinds;
  button: number;
  sb: number;
  bb: number;
  deck: Card[];
  board: Card[];
  burned: Card[];
  seats: Seat[];
  street: Street;
  /** the seat to act (-1: nobody) */
  turn: number;
  /** the highest bet on this street */
  current: number;
  /** the size of the last full bet or raise on this street (the smallest raise allowed) */
  minRaise: number;
  /** full bets and raises on this street (an incomplete all-in raise doesn't count) */
  raises: number;
  /** Fixed-Limit: bets and raises made on this street (capped at 4) */
  capCount: number;
  lastAggressor: number;
  /** nobody can bet any more: the hands are turned up and the board runs out */
  exposed: boolean;
  log: Act[];
  over: boolean;
  result: HandResult | null;
}

const fail = (m: string): never => { throw new Error(m); };
export const clone = (h: HandState): HandState => ({
  ...h, blinds: { ...h.blinds }, deck: [...h.deck], board: [...h.board], burned: [...h.burned], seats: h.seats.map((s) => ({ ...s, cards: [...s.cards] })), log: [...h.log],
  result: h.result,
});
export const live = (h: HandState) => h.seats.map((s, i) => (s.inHand && !s.folded ? i : -1)).filter((i) => i >= 0);
export const canBet = (h: HandState) => live(h).filter((i) => !h.seats[i].allIn);
/** the next seat clockwise from `from` (exclusive) that passes the test */
export function nextSeat(h: HandState, from: number, ok: (i: number) => boolean): number {
  const n = h.seats.length;
  for (let k = 1; k <= n; k++) { const i = (from + k) % n; if (ok(i)) return i; }
  return -1;
}
/** all the chips in the middle (bets on this street included) */
export const potTotal = (h: HandState) => h.seats.reduce((a, s) => a + s.total, 0);

function pay(h: HandState, i: number, amount: number) {
  const s = h.seats[i];
  const x = Math.min(amount, s.stack);
  s.stack -= x; s.bet += x; s.total += x;
  if (s.stack === 0) s.allIn = true;
  return x;
}

/** deal a new hand. `stacks[i]` is each seat's chips (0 = empty seat / out); the button must be a seat with chips */
export function newHand(limit: Limit, blinds: Blinds, stacks: readonly number[], button: number, rand: () => number = Math.random, deck: Card[] = shuffled(rand)): HandState {
  const seats: Seat[] = stacks.map((st) => ({ inHand: st > 0, stack: st, cards: [], folded: false, allIn: false, bet: 0, total: 0, acted: -1 }));
  const h: HandState = {
    limit, blinds: { ...blinds }, button, sb: -1, bb: -1, deck: [...deck], board: [], burned: [], seats, street: "preflop", turn: -1,
    current: 0, minRaise: blinds.bb, raises: 0, capCount: 1, lastAggressor: -1, exposed: false, log: [], over: false, result: null,
  };
  const inHand = (i: number) => h.seats[i].inHand;
  if (seats.filter((s) => s.inHand).length < 2) fail("a hand needs two players");
  if (!inHand(button)) fail("the button must be on a player");
  // antes go straight into the pot (they don't count toward calling)
  if (blinds.ante > 0) for (let i = 0; i < seats.length; i++) if (inHand(i)) {
    const s = seats[i], x = Math.min(blinds.ante, s.stack);
    s.stack -= x; s.total += x; if (s.stack === 0) s.allIn = true;
    h.log.push({ seat: i, kind: "ante", amount: x, to: 0, allIn: s.allIn, street: "preflop" });
  }
  const heads = seats.filter((s) => s.inHand).length === 2;
  h.sb = heads ? button : nextSeat(h, button, inHand);
  h.bb = nextSeat(h, h.sb, inHand);
  const ps = pay(h, h.sb, blinds.sb); h.log.push({ seat: h.sb, kind: "sb", amount: ps, to: seats[h.sb].bet, allIn: seats[h.sb].allIn, street: "preflop" });
  const pb = pay(h, h.bb, blinds.bb); h.log.push({ seat: h.bb, kind: "bb", amount: pb, to: seats[h.bb].bet, allIn: seats[h.bb].allIn, street: "preflop" });
  h.current = blinds.bb; // a short big blind still means calling the full big blind
  // two cards each, one at a time, starting left of the button
  for (let round = 0; round < 2; round++) {
    let i = button;
    for (let k = 0; k < seats.length; k++) { i = (i + 1) % seats.length; if (inHand(i)) seats[i].cards.push(h.deck.pop()!); }
  }
  progress(h, true);
  return h;
}

export interface Legal { fold: boolean; check: boolean; call: number; raise: boolean; minTo: number; maxTo: number; allInTo: number; betWord: "bet" | "raise" }
/** what this seat may do now. Amounts for bets and raises are "to" amounts: the seat's total bet on this street */
export function legal(h: HandState, i: number): Legal {
  const s = h.seats[i];
  const none: Legal = { fold: false, check: false, call: 0, raise: false, minTo: 0, maxTo: 0, allInTo: 0, betWord: "bet" };
  if (h.over || h.turn !== i) return none;
  const toCall = Math.min(Math.max(0, h.current - s.bet), s.stack);
  const allInTo = s.bet + s.stack;
  // a raise needs chips beyond the call, someone left with chips to answer it, and the betting open to this seat (it
  // hasn't acted yet, or a full raise came since it did)
  const others = live(h).filter((k) => k !== i && !h.seats[k].allIn);
  let raise = s.stack > toCall && others.length > 0 && s.acted < h.raises;
  let minTo = h.current === 0 ? Math.max(h.blinds.bb, 1) : h.current + h.minRaise;
  let maxTo = allInTo;
  if (h.limit === "fl") {
    const unit = h.street === "turn" || h.street === "river" ? h.blinds.bb * 2 : h.blinds.bb;
    minTo = maxTo = h.current + unit;
    if (h.capCount >= 4) raise = false;
  } else if (h.limit === "pl") {
    const potAfterCall = potTotal(h) + (h.current - s.bet);
    maxTo = Math.max(minTo, h.current + potAfterCall);
  }
  maxTo = Math.min(maxTo, allInTo);
  if (minTo > allInTo) minTo = allInTo; // short: only all-in
  return { fold: toCall > 0, check: toCall === 0, call: toCall, raise, minTo, maxTo, allInTo, betWord: h.current === 0 ? "bet" : "raise" };
}

export type Move = { kind: "fold" } | { kind: "check" } | { kind: "call" } | { kind: "raise"; to: number };
export function act(h0: HandState, i: number, m: Move): HandState {
  const L = legal(h0, i);
  if (h0.turn !== i || h0.over) fail("not your turn");
  const h = clone(h0);
  const s = h.seats[i];
  const st = h.street;
  if (m.kind === "fold") {
    if (!L.fold) fail("nothing to fold to — check");
    s.folded = true;
    h.log.push({ seat: i, kind: "fold", amount: 0, to: s.bet, allIn: false, street: st });
  } else if (m.kind === "check") {
    if (!L.check) fail("there's a bet to call");
    h.log.push({ seat: i, kind: "check", amount: 0, to: s.bet, allIn: false, street: st });
  } else if (m.kind === "call") {
    if (L.call <= 0) fail("nothing to call — check");
    const x = pay(h, i, L.call);
    h.log.push({ seat: i, kind: "call", amount: x, to: s.bet, allIn: s.allIn, street: st });
  } else {
    if (!L.raise) fail("you can't raise now");
    const to = Math.round(m.to);
    if (!(to >= L.minTo && to <= L.maxTo) || to <= h.current) fail(`raise to between ${L.minTo} and ${L.maxTo}`);
    const size = to - h.current;
    // a full bet (at least the big blind) or a full raise (at least the last one) re-opens the betting; an all-in for
    // less doesn't
    const full = size >= (h.current === 0 ? h.blinds.bb : h.minRaise);
    const word: ActKind = h.current === 0 ? "bet" : "raise";
    const x = pay(h, i, to - s.bet);
    if (full) { h.minRaise = size; h.raises++; h.capCount++; }
    h.current = to;
    h.lastAggressor = i;
    h.log.push({ seat: i, kind: word, amount: x, to: s.bet, allIn: s.allIn, street: st });
  }
  s.acted = h.raises;
  progress(h, false);
  return h;
}

/** after a move: end the hand, end the street, or pass the turn */
function progress(h: HandState, dealt: boolean) {
  const lv = live(h);
  if (lv.length === 1) { finish(h, true); return; }
  const done = (i: number) => {
    const s = h.seats[i];
    return s.allIn || (s.acted >= 0 && s.acted === h.raises && s.bet >= h.current);
  };
  const actors = lv.filter((i) => !h.seats[i].allIn);
  // the street is settled when everyone with chips has acted on the last full raise and matched the bet — or when at
  // most one player has chips left and has matched the bet (nobody could answer a raise)
  const settled = actors.length <= 1 ? actors.length === 0 || h.seats[actors[0]].bet >= h.current : actors.every(done);
  if (!settled) {
    h.turn = nextSeat(h, dealt ? h.bb : h.turn, (k) => actors.includes(k) && !done(k));
    return;
  }
  // the street is over
  const more = actors.length >= 2;
  if (!more) h.exposed = true;
  while (true) {
    if (h.street === "river") { h.street = "showdown"; finish(h, false); return; }
    nextStreet(h);
    if (more) break;
  }
  h.turn = nextSeat(h, h.button, (k) => lv.includes(k) && !h.seats[k].allIn);
}

function nextStreet(h: HandState) {
  for (const s of h.seats) { s.bet = 0; s.acted = -1; }
  h.current = 0; h.minRaise = h.blinds.bb; h.raises = 0; h.capCount = 0; h.lastAggressor = -1;
  h.burned.push(h.deck.pop()!);
  if (h.street === "preflop") { h.board.push(h.deck.pop()!, h.deck.pop()!, h.deck.pop()!); h.street = "flop"; }
  else if (h.street === "flop") { h.board.push(h.deck.pop()!); h.street = "turn"; }
  else { h.board.push(h.deck.pop()!); h.street = "river"; }
}

/** the pots, main first: each level of contribution among the players still in, with who can win it. `solo` marks a
 *  pot only one player put chips into (a bet nobody called: it goes back) */
export function pots(h: HandState): { amount: number; eligible: number[]; solo: boolean }[] {
  const lv = live(h);
  const levels = [...new Set(lv.map((i) => h.seats[i].total))].sort((a, b) => a - b);
  const out: { amount: number; eligible: number[]; solo: boolean }[] = [];
  let prev = 0;
  levels.forEach((L, k) => {
    const top = k === levels.length - 1;
    let amount = 0, from = 0;
    for (const s of h.seats) {
      const x = top ? Math.max(0, s.total - prev) : Math.max(0, Math.min(s.total, L) - prev);
      if (x > 0) { amount += x; from++; }
    }
    if (amount > 0) out.push({ amount, eligible: lv.filter((i) => h.seats[i].total >= L), solo: from === 1 });
    prev = L;
  });
  return out;
}

function finish(h: HandState, uncontested: boolean) {
  h.turn = -1;
  h.over = true;
  const lv = live(h);
  const scores: (number | null)[] = h.seats.map((s, i) => (!uncontested && lv.includes(i) ? evaluate([...s.cards, ...h.board]) : null));
  const won = h.seats.map(() => 0);
  const res: PotResult[] = [];
  const n = h.seats.length;
  const order = Array.from({ length: n }, (_, k) => (h.button + 1 + k) % n); // left of the button first
  for (const p of pots(h)) {
    let winners: number[], score = 0;
    if (p.eligible.length === 1) winners = [...p.eligible];
    else {
      score = Math.max(...p.eligible.map((i) => scores[i] ?? -1));
      winners = order.filter((i) => p.eligible.includes(i) && scores[i] === score);
    }
    const share = Math.floor(p.amount / winners.length);
    let odd = p.amount - share * winners.length;
    for (const w of winners) { const x = share + (odd > 0 ? 1 : 0); if (odd > 0) odd--; won[w] += x; }
    res.push({ amount: p.amount, eligible: p.eligible, winners, score, returned: p.solo });
  }
  h.seats.forEach((s, i) => { s.stack += won[i]; });
  h.street = uncontested ? h.street : "showdown";
  h.result = { pots: res, won, scores, uncontested, showdown: uncontested ? [] : lv };
}

/** chips each seat has in front of it plus behind it: what the table shows */
export const inFront = (h: HandState, i: number) => h.seats[i].bet;
