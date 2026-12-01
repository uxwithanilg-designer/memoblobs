// Neon Ace Hold'em — the computer players and the hints. They only use what a player at the table knows: their own two
// cards, the board, the bets and the stacks. Each decision deals out the rest of the hand a few hundred times
// (Monte Carlo) to measure how often its hand wins, then weighs that against the price of the call and the size of the
// pot.
//  - Easy: plays too many hands, calls too much, bets only with strong hands, sometimes makes a plain mistake.
//  - Medium: solid and honest — good starting hands, calls with the right price, bets its good hands, rarely bluffs.
//  - Hard: plays its position, reads the others' likely hands from how they bet (a raiser holds better cards than a
//    caller), bets for value and bluffs in balance, semi-bluffs draws, sizes its bets, and moves all-in or folds
//    correctly when its stack runs short in a tournament.
import { rankOf, suitOf, type Card } from "./cards";
import { evaluate, catOf } from "./eval";
import { legal, live, potTotal, type HandState, type Move } from "./rules";
import type { Level } from "./table";

interface Profile { loose: number; aggr: number; bluff: number; slip: number; iters: number; reads: 0 | 1 | 2; push: number; callMult: number; limp: number }
const PROFILE: Record<Level, Profile> = {
  easy: { loose: 0.42, aggr: 0.35, bluff: 0.03, slip: 0.12, iters: 160, reads: 0, push: 0, callMult: 0.72, limp: 0.85 },
  medium: { loose: 0.24, aggr: 0.55, bluff: 0.06, slip: 0.02, iters: 280, reads: 1, push: 8, callMult: 1.0, limp: 1.2 },
  hard: { loose: 0.2, aggr: 0.72, bluff: 0.12, slip: 0, iters: 420, reads: 2, push: 13, callMult: 1.0, limp: 1.3 },
};

// ---------------------------------------------------------------- starting hands
/** the Chen formula: a quick score of two hole cards */
export function chen(a: Card, b: Card): number {
  const ra = rankOf(a), rb = rankOf(b), hi = Math.max(ra, rb), lo = Math.min(ra, rb);
  const pts = (r: number) => (r === 14 ? 10 : r === 13 ? 8 : r === 12 ? 7 : r === 11 ? 6 : r / 2);
  let s = pts(hi);
  if (ra === rb) return Math.max(5, s * 2);
  if (suitOf(a) === suitOf(b)) s += 2;
  const gap = hi - lo - 1;
  s -= gap === 0 ? 0 : gap === 1 ? 1 : gap === 2 ? 2 : gap === 3 ? 4 : 5;
  if (gap <= 1 && hi < 12) s += 1;
  return Math.ceil(s);
}
let PCT: Float32Array | null = null;
/** how good two hole cards are among all 1,326 starting hands: 0 = the best (Aces) … 1 = the worst */
export function percentile(a: Card, b: Card): number {
  if (!PCT) {
    const all: [number, number, number][] = [];
    for (let x = 0; x < 52; x++) for (let y = x + 1; y < 52; y++) all.push([x, y, chen(x, y) + (Math.max(rankOf(x), rankOf(y)) / 100)]);
    all.sort((p, q) => q[2] - p[2]);
    PCT = new Float32Array(52 * 52);
    all.forEach(([x, y], i) => { PCT![x * 52 + y] = PCT![y * 52 + x] = i / all.length; });
  }
  return PCT[a * 52 + b];
}

// ---------------------------------------------------------------- equity
/** how likely these cards are to win (ties shared) against opponents whose hands come from their ranges (0..1 widths:
 *  1 = any two cards; `made` = they've bet after the flop, so they usually hold at least a pair) */
export function equity(hole: Card[], board: Card[], opp: { width: number; made: boolean }[], iters: number, rand: () => number): number {
  const known = new Uint8Array(52);
  for (const c of hole) known[c] = 1;
  for (const c of board) known[c] = 1;
  const pool: Card[] = [];
  for (let c = 0; c < 52; c++) if (!known[c]) pool.push(c);
  let won = 0;
  const mine = new Array(7), theirs = new Array(7), bd = new Array(5);
  const used = new Uint8Array(52);
  for (let it = 0; it < iters; it++) {
    used.fill(0);
    const draw = () => { for (let t = 0; t < 60; t++) { const c = pool[Math.floor(rand() * pool.length)]; if (!used[c]) { used[c] = 1; return c; } } for (const c of pool) if (!used[c]) { used[c] = 1; return c; } return pool[0]; };
    for (let k = 0; k < board.length; k++) bd[k] = board[k];
    // opponents' cards first (from their ranges), then the rest of the board
    const hands: Card[][] = [];
    for (const o of opp) {
      let x = 0, y = 0;
      for (let t = 0; t < 12; t++) {
        x = draw(); y = draw();
        if ((o.width >= 1 || percentile(x, y) <= o.width) && (!o.made || board.length < 3 || madeHand(x, y, board) || rand() < 0.3)) break;
        used[x] = 0; used[y] = 0;
        if (t === 11) { x = draw(); y = draw(); }
      }
      hands.push([x, y]);
    }
    for (let k = board.length; k < 5; k++) bd[k] = draw();
    mine[0] = hole[0]; mine[1] = hole[1];
    for (let k = 0; k < 5; k++) mine[k + 2] = bd[k];
    const me = evaluate(mine);
    let best = -1, ties = 0;
    for (const hnd of hands) {
      theirs[0] = hnd[0]; theirs[1] = hnd[1];
      for (let k = 0; k < 5; k++) theirs[k + 2] = bd[k];
      const v = evaluate(theirs);
      if (v > best) { best = v; ties = 0; }
      if (v === best) ties++;
    }
    if (me > best) won += 1;
    else if (me === best) won += 1 / (ties + 1);
  }
  return won / iters;
}
/** do two cards make at least a pair with the board, or a big draw? */
function madeHand(x: Card, y: Card, board: Card[]): boolean {
  const v = evaluate([x, y, ...board]);
  if (catOf(v) >= 1) {
    // a pair only counts when it uses one of the hole cards
    return catOf(v) >= 2 || rankOf(x) === rankOf(y) || board.some((b) => rankOf(b) === rankOf(x) || rankOf(b) === rankOf(y));
  }
  const suits = [0, 0, 0, 0];
  for (const c of [x, y, ...board]) suits[suitOf(c)]++;
  return suits.some((n) => n >= 4);
}

// ---------------------------------------------------------------- reading the others
/** how wide each live opponent's range looks from what they did this hand */
function reads(h: HandState, me: number, depth: 1 | 2, loose: (i: number) => boolean): { width: number; made: boolean }[] {
  const out: { width: number; made: boolean }[] = [];
  for (const i of live(h)) {
    if (i === me) continue;
    let width = 1, made = false, raisesPre = 0, calledPre = false;
    for (const a of h.log) {
      if (a.seat !== i) continue;
      if (a.street === "preflop") {
        if (a.kind === "raise" || a.kind === "bet") raisesPre++;
        if (a.kind === "call") calledPre = true;
      } else if (a.kind === "bet" || a.kind === "raise") made = true;
    }
    if (depth === 1) { width = raisesPre >= 2 ? 0.12 : raisesPre === 1 ? 0.3 : 1; out.push({ width, made }); continue; }
    if (raisesPre >= 2) width = 0.05; else if (raisesPre === 1) width = 0.2; else if (calledPre) width = i === h.bb ? 0.75 : 0.45;
    // a short stack that moved all-in before the flop does it with many more hands
    const sb = (h.seats[i].total + h.seats[i].stack) / h.blinds.bb;
    if (raisesPre && h.seats[i].allIn && sb <= 16) width = Math.max(width, pushWidth(sb));
    // a player who plays lots of hands raises and bets with weaker ones too
    if (loose(i)) { width = Math.min(1, width * 2.2); made = false; }
    out.push({ width, made });
  }
  return out;
}

/** how wide a short stack moves all-in (big blinds in its stack) */
export const pushWidth = (stackBB: number) => Math.min(0.75, 1.6 / Math.max(1.5, stackBB) + 0.06);

// ---------------------------------------------------------------- the decision
/** `vpip`: how often each seat has put chips in voluntarily before the flop at this table so far (Hard watches it) */
export interface Ctx { level: Level; tournament: boolean; rand: () => number; iters?: number; scale?: number; vpip?: readonly (number | null)[] }
export interface Decision { move: Move; eq: number; why: string }

export function decide(h: HandState, me: number, ctx: Ctx): Decision {
  const P = PROFILE[ctx.level];
  const r = ctx.rand;
  const L = legal(h, me);
  const s = h.seats[me];
  const bb = h.blinds.bb;
  const pot = potTotal(h);
  const toCall = L.call;
  const opps = live(h).filter((i) => i !== me);
  const n = opps.length;
  const pre = h.street === "preflop";
  const pct = percentile(s.cards[0], s.cards[1]);
  const free: Move = L.check ? { kind: "check" } : { kind: "fold" };
  const call: Move = toCall > 0 ? { kind: "call" } : { kind: "check" };
  const raiseTo = (to: number): Move => {
    if (!L.raise) return call;
    let t = Math.round(Math.max(L.minTo, Math.min(L.maxTo, to)));
    if (L.maxTo === L.allInTo && t > L.allInTo * 0.7) t = L.allInTo; // don't leave a few chips behind
    return { kind: "raise", to: t };
  };
  const potBet = (frac: number) => raiseTo(h.current + (pot + toCall) * frac);

  // a slip: an Easy player sometimes does something odd (never folding a free check)
  if (r() < P.slip) {
    const opts: Move[] = [call, call, free];
    if (L.raise) opts.push(raiseTo(L.minTo));
    return { move: opts[Math.floor(r() * opts.length)], eq: 0, why: "slip" };
  }

  // short-stacked in a tournament: all-in or fold
  const stackBB = (s.stack + s.bet) / bb;
  if (pre && ctx.tournament && P.push && stackBB <= P.push && L.raise !== undefined) {
    const behind = opps.length;
    const facingAllIn = toCall > 0 && h.current > bb * 1.01;
    const pushRange = Math.min(0.7, 1.6 / Math.max(1.5, stackBB) + 0.06) * (behind <= 1 ? 1.5 : behind <= 2 ? 1.15 : 1);
    const callRange = pushRange * (toCall >= s.stack ? 0.55 : 0.7) * (toCall / Math.max(1, pot) < 0.4 ? 1.3 : 1);
    if (facingAllIn && P.reads === 2) {
      // Hard: work out the shover's likely hands from its stack, and call when the price is right
      const odds0 = toCall / (pot + toCall);
      const e = equity(s.cards, h.board, reads(h, me, 2, () => false), Math.max(120, Math.round(P.iters * (ctx.scale ?? 1))), r);
      return { move: e >= odds0 + 0.02 ? (L.raise && e > 0.62 ? raiseTo(L.allInTo) : call) : free, eq: e, why: "push/fold" };
    }
    if (facingAllIn) return { move: pct <= callRange ? (L.raise && pct < callRange * 0.5 ? raiseTo(L.allInTo) : call) : free, eq: 1 - pct, why: "push/fold" };
    if (pct <= pushRange && L.raise) return { move: raiseTo(L.allInTo), eq: 1 - pct, why: "push" };
    if (L.check) return { move: free, eq: 1 - pct, why: "check" };
    return { move: pct <= pushRange * 0.6 ? call : free, eq: 1 - pct, why: "fold" };
  }

  // obvious trash before the flop: fold (or check for free)
  if (pre && toCall > 0 && pct > 0.35 + P.loose && !(h.bb === me && toCall <= bb * 0.01)) {
    if (!(ctx.level === "hard" && h.current <= bb && me === h.button && r() < 0.15)) return { move: free, eq: 0, why: "trash" };
  }

  // how often this hand wins
  // Hard watches the table: who plays too many hands (don't bluff them, bet bigger for value) and who plays too few
  const watch = ctx.level === "hard" && ctx.vpip ? ctx.vpip : null;
  const isLoose = (i: number) => !!watch && (watch[i] ?? 0) > 0.42;
  const isTight = (i: number) => !!watch && watch[i] !== null && (watch[i] ?? 1) < 0.24;
  const stations = opps.filter(isLoose).length;
  const range = P.reads ? reads(h, me, P.reads, isLoose) : opps.map(() => ({ width: 1, made: false }));
  const iters = ctx.iters ?? Math.max(40, Math.round(P.iters * (ctx.scale ?? 1)));
  const eq = equity(s.cards, h.board, range, iters, r);
  const rel = eq * (n + 1); // 1 = an average hand at this table
  const odds = toCall > 0 ? toCall / (pot + toCall) : 0;
  const late = me === h.button || (h.button + 1) % h.seats.length === me ? 1 : 0;
  // a flush or straight draw on the flop or turn: worth more than its raw chance (it gets paid when it hits)
  const draws = !pre && h.board.length < 5 && drawy(s.cards, h.board);
  const implied = draws ? 0.06 : 0;

  if (pre) {
    const behindTight = opps.every((i) => isTight(i) || h.seats[i].bet > 0);
    // fewer players means weaker hands are worth playing; Hard also steals from late position and from tight players
    const fewer = n === 1 ? 0.25 : n === 2 ? 0.05 : 0;
    const openRel = ctx.level === "hard"
      ? Math.max(n === 1 ? 0.9 : 1.08, 1.45 - late * 0.2 - (late && behindTight ? 0.1 : 0) - fewer)
      : ctx.level === "medium" ? 1.5 - fewer : 1.9 - fewer;
    if (toCall === 0 || h.current <= bb) {
      // nobody has raised yet
      if (rel >= openRel && L.raise && r() < 0.6 + P.aggr * 0.5) return { move: raiseTo(h.current + bb * (2 + n * 0.25) + (h.current > bb ? h.current : 0)), eq, why: "open" };
      if (toCall === 0) return { move: free, eq, why: "check" };
      // limp (or complete the small blind) only with a fair hand — or, for the small blind, a cheap price
      const sbCheap = me === h.sb && toCall <= bb / 2 + 0.01 && rel >= P.limp - 0.25;
      if (rel >= P.limp || sbCheap) return { move: call, eq, why: "limp" };
      return { move: free, eq, why: "fold" };
    }
    // facing a raise
    if (rel >= 2.2 - P.aggr * 0.4 && L.raise && r() < P.aggr) return { move: raiseTo(h.current * 2.8 + (pot - h.current) * 0.3), eq, why: "3-bet" };
    if (ctx.level === "hard" && L.raise && late && pct < 0.4 && pct > 0.15 && r() < P.bluff * 0.6 && toCall < s.stack * 0.15) return { move: raiseTo(h.current * 3), eq, why: "3-bet bluff" };
    if (eq >= odds * P.callMult + (ctx.level === "easy" ? -0.04 : 0.03)) return { move: call, eq, why: "call" };
    return { move: free, eq, why: "fold" };
  }

  // after the flop
  if (toCall === 0) {
    const valueRel = ctx.level === "hard" ? (stations === n ? 1.12 : 1.3) : ctx.level === "medium" ? 1.4 : 1.7;
    if (rel >= valueRel && L.raise && r() < 0.45 + P.aggr * 0.5) {
      // Hard sometimes checks a monster to trap
      if (ctx.level === "hard" && rel > 2.4 && h.street !== "river" && r() < 0.12) return { move: free, eq, why: "trap" };
      return { move: potBet(rel > 2 || stations === n ? 0.8 : 0.55 + r() * 0.15), eq, why: "value bet" };
    }
    const bluffy = (P.bluff * (n <= 1 ? 1.6 : n === 2 ? 0.9 : 0.35) * (late ? 1.4 : 1) + (draws ? 0.2 * P.aggr : 0)) * (stations ? 0.25 : 1);
    if (L.raise && r() < bluffy) return { move: potBet(0.5 + r() * 0.2), eq, why: draws ? "semi-bluff" : "bluff" };
    return { move: free, eq, why: "check" };
  }
  // facing a bet
  if (rel >= 1.9 - P.aggr * 0.3 && L.raise && r() < P.aggr * 0.8) return { move: raiseTo(h.current * 2.6 + pot * 0.2), eq, why: "raise" };
  if (ctx.level === "hard" && L.raise && n === 1 && h.street !== "river" && draws && r() < 0.18) return { move: raiseTo(h.current * 2.7), eq, why: "semi-bluff raise" };
  if (eq + implied >= odds * P.callMult + (ctx.level === "easy" ? -0.05 : 0.02)) return { move: call, eq, why: "call" };
  return { move: free, eq, why: "fold" };
}

function drawy(hole: Card[], board: Card[]): boolean {
  const all = [...hole, ...board];
  const suits = [0, 0, 0, 0];
  for (const c of all) suits[suitOf(c)]++;
  if (suits.some((x, s) => x === 4 && hole.some((c) => suitOf(c) === s))) return true;
  let mask = 0;
  for (const c of all) mask |= 1 << rankOf(c);
  if (mask & (1 << 14)) mask |= 2;
  for (let lo = 1; lo <= 11; lo++) if (((mask >> lo) & 15) === 15) return true; // four in a row
  return false;
}

// ---------------------------------------------------------------- hints for you
export interface Hint { move: Move; text: string; eq: number }
export function hint(h: HandState, me: number, rand: () => number): Hint {
  const d = decide(h, me, { level: "hard", tournament: true, rand, iters: 900 });
  const pct = Math.round(d.eq * 100);
  const L = legal(h, me);
  const odds = L.call > 0 ? Math.round((L.call / (potTotal(h) + L.call)) * 100) : 0;
  const m = d.move;
  let text: string;
  if (m.kind === "fold") text = `Fold: you win about ${pct}% here, and calling needs ${odds}%.`;
  else if (m.kind === "check") text = d.why === "trap" ? "Check: you're very strong — let them bet into you." : `Check: about ${pct}% to win — no need to put more in.`;
  else if (m.kind === "call") text = L.call > 0 ? `Call: about ${pct}% to win, and the price needs only ${odds}%.` : "Check.";
  else text = d.why.includes("bluff") ? `${L.betWord === "bet" ? "Bet" : "Raise"}: a well-timed bluff can take this pot.` : `${L.betWord === "bet" ? "Bet" : "Raise"} to ${m.to}: about ${pct}% to win — make them pay.`;
  return { move: m, text, eq: d.eq };
}
