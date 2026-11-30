// Gin Rummy Lounge — rule and scoring checks, plus computer-vs-computer matches for the three levels.
//   node scripts/gin_test.mjs            every rule + scoring case, then 300 hands per pairing
//   HANDS=1000 node scripts/gin_test.mjs  more AI hands
// Exits non-zero when a check fails.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const MODS = ["cards", "melds", "rules", "ai", "circuit"];
const tmp = mkdtempSync(join(tmpdir(), "gin-"));
for (const m of MODS) {
  const js = ts.transpileModule(readFileSync(`src/gin/${m}.ts`, "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
    .replace(/from "\.\/([\w-]+)"/g, 'from "./$1.mjs"');
  writeFileSync(join(tmp, `${m}.mjs`), js);
}
const imp = (m) => import(pathToFileURL(join(tmp, `${m}.mjs`)).href);
const C = await imp("cards"), M = await imp("melds"), R = await imp("rules"), AI = await imp("ai"), CI = await imp("circuit");
rmSync(tmp, { recursive: true, force: true });

let pass = 0, failN = 0;
const ok = (cond, name, extra = "") => { if (cond) pass++; else { failN++; console.log(`  FAIL ${name} ${extra}`); } };
const eq = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), name, `got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);
const throws = (fn, name) => { try { fn(); ok(false, name, "(no error)"); } catch { ok(true, name); } };

// card helper: "7H", "10S", "AC", "KD"
const SU = { S: 0, H: 1, C: 2, D: 3 }, RK = { A: 1, J: 11, Q: 12, K: 13 };
const c = (s) => { const su = SU[s.slice(-1)], r = s.slice(0, -1); return C.cardOf(su, RK[r] ?? Number(r)); };
const cs = (s) => s.trim().split(/\s+/).map(c);
const dwOf = (s) => M.arrange(cs(s)).dw;

console.log("cards");
eq([1, 2, 10, 11, 12, 13].map((r) => C.valueOf(C.cardOf(0, r))), [1, 2, 10, 10, 10, 10], "A=1, 10/J/Q/K=10");
eq(new Set(C.newDeck(C.rng(1))).size, 52, "52 different cards, no jokers");

console.log("melds");
ok(M.findMelds(cs("AH 2H 3H")).some((m) => m.kind === "run"), "A-2-3 is a run");
ok(!M.findMelds(cs("QH KH AH")).length, "Q-K-A is not a run (aces low only)");
ok(!M.findMelds(cs("KH AH 2H")).length, "K-A-2 is not a run");
ok(!M.findMelds(cs("5H 6H 7S")).length, "a run is one suit");
eq(M.findMelds(cs("8S 8H 8D 8C")).length, 5, "a 4-set gives itself and four 3-sets");
eq(dwOf("5H 6H 7H 7S 7C"), 11, "7♥ goes in the set when that leaves less deadwood (5♥6♥ = 11)");
eq(dwOf("5H 6H 7H 7S 7C 8H"), 14, "...and in the run when that is better (5-6-7-8♥ run, 7♠7♣ loose)");
  eq(dwOf("5H 6H 7H 7S 7C 4H"), 0, "4-5-6♥ run + 7♥7♠7♣ set: Gin");
eq(dwOf("8S 8H 8D 8C 9H 10H"), 0, "a 4-set gives a card to a run: 8♠8♦8♣ + 8-9-10♥");
eq(dwOf("AS 2S 3S 4S 5S 6S 7S 8S 9S 10S"), 0, "a 10-card run is Gin");
eq(dwOf("3S 3H 3D 4S 5S 4H 5H 4D 5D KC"), 10, "three crossing sets/runs: best split leaves K♣");
eq(dwOf("KS KH QD JC 9S"), 49, "no melds: all deadwood");

console.log("lay-offs");
{
  const kn = [{ kind: "run", cards: cs("6H 7H 8H") }];
  const d = M.defend(kn, cs("9H 10H KC"));
  eq(d.dw, 10, "chain lay-off: 9♥ then 10♥ onto 6-7-8♥");
  eq(d.layoffs.map((x) => C.label(x.card)).sort(), ["10♥", "9♥"].sort(), "both cards laid off");
  const d2 = M.defend(kn, cs("5H 4H 3H"));
  eq(d2.dw, 0, "lay-offs below a run, chained (5, 4, 3)");
  const d3 = M.defend([{ kind: "set", cards: cs("QS QH QD") }], cs("QC 2S"));
  eq(d3.dw, 2, "the fourth card of a set lays off");
  const d4 = M.defend([{ kind: "run", cards: cs("AS 2S 3S") }], cs("KS 4S"));
  eq(d4.dw, 10, "nothing goes below an Ace or above a King (K♠ stays)");
  // keeping a card out of your own meld can be better: 9♠ 9♥ 9♦ set + lay 7♠ 8♠ on 4-5-6♠
  const d5 = M.defend([{ kind: "run", cards: cs("4S 5S 6S") }], cs("7S 8S 9S 9H 9D"));
  eq(d5.dw, 0, "defender re-melds to lay off more (9-set + 7♠8♠ on the run)");
  const d6 = M.defend(kn, cs("9H 10H KC"), false);
  eq(d6.dw, 29, "no lay-offs against Gin");
  const rr = C.rng(99); let same = 0;
  for (let i = 0; i < 200; i++) { const hh = C.newDeck(rr).slice(0, 10); if (M.knockerLayout(hh).dw === M.arrange(hh).dw) same++; }
  eq(same, 200, "knocker layout always keeps the least deadwood");
  const brute = (hand) => { let best = 999; const ms = M.findMelds(hand); const go = (i, used, dw) => { if (i === ms.length) { let d = 0; for (const x of hand) if (!used.has(x)) d += C.valueOf(x); best = Math.min(best, d); return; } go(i + 1, used, dw); if (ms[i].cards.every((x) => !used.has(x))) { const u2 = new Set(used); ms[i].cards.forEach((x) => u2.add(x)); go(i + 1, u2, dw); } }; go(0, new Set(), 0); return best; };
  let agree = 0;
  for (let i = 0; i < 300; i++) { const hh = C.newDeck(rr).slice(0, 10 + (i % 2)); if (brute(hh) === M.arrange(hh).dw) agree++; }
  eq(agree, 300, "the DP matches a brute-force search on 300 random hands");
}

const rules = (o = {}) => ({ ...R.DEFAULT_RULES, ...o });
/** build a hand state with given hands (and a stock of the rest) for showdown tests */
function state(h0, h1, o = {}) {
  const used = new Set([...h0, ...h1]);
  const deck = []; for (let x = 0; x < 52; x++) if (!used.has(x)) deck.push(x);
  const up = deck.pop();
  return { deck, pile: [up], hands: [[...h0], [...h1]], dealer: 1, turn: 0, phase: "discard", offer: 0, stockOnly: false, took: null, upcard: up, limit: 10, double: false, turns: 3, history: [], result: null, ...o };
}

console.log("knock / gin / undercut scoring");
{
  // P0 holds 11 (after a draw): melds A-2-3♠, 7♥7♣7♦, 9-10-J♦ + 2♥ 3♣ + K♣ to throw
  const p0 = cs("AS 2S 3S 7H 7C 7D 9D 10D JD 2H KC");
  const p1 = cs("4S 5S 6S KH QH JH 9C 8C 5H 4D");
  const h = state(p0, p1);
  const r = R.knock(rules(), h, 0, c("KC")).result;
  eq([r.kind, r.winner, r.kDw], ["knock", 0, 2], "knock with 2 deadwood");
  // defender: 4-5-6♠ lays off on A-2-3♠? yes (4♠ chain) — K♥Q♥J♥ run, 9♣ 8♣ 5♥ 4♦ loose → 26
  eq(r.dDw, 26, "defender lays 4-5-6♠ onto A-2-3♠ and melds K-Q-J♥");
  eq(r.points, 24, "knock scores the difference");
  const h2 = state(cs("AS 2S 3S 7H 7C 7D 9D 10D JD 5C KC"), cs("4S 5S 6S KH QH JH 9C 8C 4H 4D"));
  const r2 = R.knock(rules(), h2, 0, c("KC")).result;
  eq(r2.dDw, 25, "defender deadwood 25");
  const h3 = state(cs("AS 2S 3S 7H 7C 7D 9D 10D JD 9H KC"), cs("4S 5S 6S KH QH JH 2C AC AH 2D"));
  const r3 = R.knock(rules(), h3, 0, c("KC")).result;
  eq([r3.kind, r3.winner, r3.points], ["undercut", 1, 25 + 9 - 6], "undercut: defender 6 ≤ knocker 9 → difference + 25");
  const r3b = R.knock(rules({ undercutBonus: 10 }), h3, 0, c("KC")).result;
  eq(r3b.points, 13, "undercut bonus setting 10");
  const h4 = state(cs("AS 2S 3S 7H 7C 7D 9D 10D JD 9H KC"), cs("4S 5S 6S KH QH JH 2C 3D AH 3H"));
  const r4 = R.knock(rules(), h4, 0, c("KC")).result;
  eq([r4.kind, r4.winner, r4.points], ["undercut", 1, 25], "equal deadwood is an undercut");
  const h5 = state(cs("AS 2S 3S 7H 7C 7D 9D 10D JD QD KC"), cs("4S 5S 6S KH QH JH 9C 8C 5H 4D"));
  const r5 = R.knock(rules(), h5, 0, c("KC")).result;
  eq([r5.kind, r5.points], ["gin", 25 + 26], "Gin: +25 and the defender's full deadwood (no lay-offs)");
  eq(r5.layoffs.length, 0, "no lay-offs against Gin");
  eq(R.knock(rules({ ginBonus: 20 }), h5, 0, c("KC")).result.points, 20 + 26, "Gin bonus setting 20");
  const h6 = state(cs("AS 2S 3S 7H 7C 7D 9D 10D JD QD KD"), cs("4S 5S 6S KH QH JH 9C 8C 5H 4D"));
  ok(R.canBigGin(rules(), h6, 0), "11 melded cards can call Big Gin");
  const r6 = R.bigGin(rules(), h6, 0).result;
  eq([r6.kind, r6.points], ["biggin", 31 + 26], "Big Gin: +31 and the defender's deadwood");
  ok(!R.canBigGin(rules({ bigGin: false }), h6, 0), "Big Gin can be turned off");
  throws(() => R.knock(rules(), state(cs("AS 2S 3S 7H 7C 7D 9D 10D 6H KH KC"), p1), 0, c("KC")), "can't knock with 11+ deadwood");
  ok(!R.canKnockWith(state(cs("AS 2S 3S 7H 7C 7D 9D 10D 6H KH KC"), p1), 0, c("KC")), "canKnockWith says no at 35");
  ok(R.canKnockWith(state(cs("AS 2S 3S 7H 7C 7D 9D 10D JD KH KC"), p1), 0, c("KC")), "canKnockWith says yes at exactly 10");
}

console.log("turn rules");
{
  const h = R.deal(rules(), 1, C.rng(7));
  eq([h.hands[0].length, h.hands[1].length, h.pile.length, h.deck.length], [10, 10, 1, 31], "deal: 10 each, 1 up, 31 in the stock");
  eq([h.phase, h.turn], ["offer", 0], "the non-dealer is offered the up-card first");
  const a = R.passUpcard(h, 0);
  eq([a.phase, a.turn], ["offer", 1], "then the dealer");
  const b = R.passUpcard(a, 1);
  eq([b.phase, b.turn, b.stockOnly], ["draw", 0, true], "both passed: the non-dealer draws");
  throws(() => R.drawPile(b, 0), "after two passes the first draw must be from the stock");
  const t = R.takeUpcard(h, 0);
  eq([t.phase, t.hands[0].length, t.took], ["discard", 11, h.upcard], "taking the up-card");
  throws(() => R.discard(t, 0, h.upcard), "can't discard the card just taken from the pile");
  const t2 = R.discard(t, 0, t.hands[0].find((x) => x !== h.upcard));
  eq([t2.turn, t2.phase], [1, "draw"], "then the dealer's turn");
  const d = R.takeUpcard(a, 1);
  eq([d.turn, d.phase], [1, "discard"], "the dealer may take it after a pass");
  throws(() => R.drawStock(h, 0), "can't draw during the offer");
  // stock runs to two cards
  let s = R.drawStock(b, 0);
  let guard = 0;
  while (s.phase !== "over" && guard++ < 100) {
    const p = s.turn;
    if (s.phase === "draw") s = R.drawStock(s, p);
    else s = R.discard(s, p, s.hands[p].find((x) => x !== s.took));
  }
  eq([s.result.kind, s.deck.length, s.result.points], ["draw", 2, 0], "two cards left and no knock → a draw");
}

console.log("modes");
const upDeck = (up) => { const d = [...Array(52).keys()].filter((x) => x !== up); d.splice(31, 0, up); return d; };
{
  const ok7 = R.deal(rules({ mode: "oklahoma" }), 0, C.rng(1), upDeck(c("7H")));
  eq([ok7.upcard, ok7.limit, ok7.double], [c("7H"), 7, false], "Oklahoma: a 7 up-card → knock with 7 or less");
  const okA = R.deal(rules({ mode: "oklahoma" }), 0, C.rng(1), upDeck(c("AH")));
  eq(okA.limit, 0, "Oklahoma: an Ace up-card → Gin only");
  const okK = R.deal(rules({ mode: "oklahoma" }), 0, C.rng(1), upDeck(c("KS")));
  eq([okK.limit, okK.double], [10, true], "Oklahoma: a spade up-card doubles the hand");
  const h = state(cs("AS 2S 3S 7H 7C 7D 9D 10D JD 2H KC"), cs("4S 5S 6S KH QH JH 9C 8C 5H 4D"), { double: true });
  eq(R.knock(rules({ mode: "oklahoma" }), h, 0, c("KC")).result.points, 48, "doubled hand scores twice");
  const st = R.deal(rules({ mode: "straight" }), 0, C.rng(3));
  eq(st.limit, 0, "Straight Gin: no knocking");
  throws(() => R.knock(rules({ mode: "straight" }), state(cs("AS 2S 3S 7H 7C 7D 9D 10D JD 2H KC"), cs("4S 5S 6S KH QH JH 9C 8C 5H 4D"), { limit: 0 }), 0, c("KC")), "Straight Gin refuses a knock with 2");
  ok(R.knock(rules({ mode: "straight" }), state(cs("AS 2S 3S 7H 7C 7D 9D 10D JD QD KC"), cs("4S 5S 6S KH QH JH 9C 8C 5H 4D"), { limit: 0 }), 0, c("KC")).result.kind === "gin", "Straight Gin allows Gin");
}

console.log("match scoring");
{
  const res = (winner, points, kind = "knock") => ({ kind, winner, points });
  let m = R.newMatch(rules(), 0);
  m = R.scoreHand(m, res(0, 40), 0);
  eq([m.cols[0].score, m.cols[0].boxes, m.dealer], [[40, 0], [1, 0], 1], "a hand adds points and a box; the deal alternates");
  m = R.scoreHand(m, res(null, 0, "draw"), 1);
  eq(m.dealer, 1, "after a drawn hand the same dealer deals again");
  m = R.scoreHand(m, res(1, 20), 1);
  m = R.scoreHand(m, res(0, 70), 0);
  ok(m.over && m.winner === 0, "the match ends at 100");
  const t = m.totals[0];
  eq([t.total[0], t.total[1], t.shutout], [110 + 100 + 50, 20 + 25, false], "game bonus +100 and +25 per hand won");
  let s = R.newMatch(rules(), 0);
  s = R.scoreHand(s, res(0, 60), 0); s = R.scoreHand(s, res(0, 45), 1);
  eq([s.totals[0].shutout, s.totals[0].total[0]], [true, (105 + 100 + 50) * 2], "a shutout doubles the winner's total");
  let lo = R.newMatch(rules({ dealer: "loser" }), 0);
  lo = R.scoreHand(lo, res(0, 10), 0);
  eq(lo.dealer, 1, "loser deals: the loser (1) deals next");
  lo = R.scoreHand(lo, res(1, 10), 1);
  eq(lo.dealer, 0, "loser deals: now 0 lost and deals");
  let t150 = R.newMatch(rules({ target: 150 }), 0);
  t150 = R.scoreHand(t150, res(0, 120), 0);
  ok(!t150.over, "target 150: 120 isn't enough");
  // Hollywood
  let h = R.newMatch(rules({ mode: "hollywood" }), 0);
  eq(h.cols.length, 3, "Hollywood keeps three games");
  h = R.scoreHand(h, res(0, 30), 0);
  eq(h.cols.map((x) => x.score[0]), [30, 0, 0], "1st win → game 1");
  h = R.scoreHand(h, res(0, 20), 1);
  eq(h.cols.map((x) => x.score[0]), [50, 20, 0], "2nd win → games 1 and 2");
  h = R.scoreHand(h, res(0, 10), 0);
  eq(h.cols.map((x) => x.score[0]), [60, 30, 10], "3rd win → all three");
  h = R.scoreHand(h, res(1, 15), 1);
  eq(h.cols.map((x) => x.score[1]), [15, 0, 0], "the other player's 1st win → game 1");
  h = R.scoreHand(h, res(0, 45), 0);
  ok(h.cols[0].done && !h.over, "game 1 finishes on its own");
  h = R.scoreHand(h, res(0, 40), 1);
  eq(h.cols.map((x) => x.score[0]), [105, 115, 95], "closed games take no more points");
  h = R.scoreHand(h, res(1, 5), 0);
  eq(h.cols.map((x) => x.score[1]), [15, 0, 5], "next win goes to the first open game without a score (game 2 is closed)");
  h = R.scoreHand(h, res(0, 10), 1);
  ok(h.over && h.winner === 0, "Hollywood ends when all three games are done");
}

console.log("more rules");
{
  // the dealer takes the up-card after the non-dealer passes; then the non-dealer may draw either pile
  const h = R.deal(rules(), 1, C.rng(11));
  const a = R.takeUpcard(R.passUpcard(h, 0), 1);
  const b = R.discard(a, 1, a.hands[1].find((x) => x !== a.took));
  eq([b.turn, b.phase, R.canDrawPile(b)], [0, "draw", true], "after the dealer takes the up-card, the non-dealer draws as usual");
  // Big Gin off: 11 melded cards must still discard — then it's a plain Gin
  const bg = state(cs("AS 2S 3S 7H 7C 7D 9D 10D JD QD KD"), cs("4S 5S 6S KH QH JH 9C 8C 5H 4D"));
  const off = rules({ bigGin: false });
  throws(() => R.bigGin(off, bg, 0), "Big Gin can't be called when it's off");
  eq(R.knock(off, bg, 0, c("KD")).result.kind, "gin", "...the player discards and goes Gin instead");
  // Oklahoma, Ace up: a knock with 1 is refused, Gin is fine
  const oa = state(cs("AS 2S 3S 7H 7C 7D 9D 10D JD AH KC"), cs("4S 5S 6S KH QH JH 9C 8C 5H 4D"), { limit: 0 });
  throws(() => R.knock(rules({ mode: "oklahoma" }), oa, 0, c("KC")), "Oklahoma Ace: knocking with 1 is refused");
  // a doubled Gin doubles the bonus too
  const dg = state(cs("AS 2S 3S 7H 7C 7D 9D 10D JD QD KC"), cs("4S 5S 6S KH QH JH 9C 8C 5H 4D"), { double: true });
  eq(R.knock(rules({ mode: "oklahoma" }), dg, 0, c("KC")).result.points, (25 + 26) * 2, "Oklahoma spade: Gin bonus and deadwood doubled");
  // lay-offs onto both a set and a run at once
  const two = M.defend([{ kind: "set", cards: cs("8S 8H 8D") }, { kind: "run", cards: cs("3C 4C 5C") }], cs("8C 6C 7C KD"));
  eq(two.dw, 10, "lay-offs onto a set and a run (8♣ on the set, 6♣ 7♣ on the run)");
  // Hollywood: a shutout is judged game by game
  let hw = R.newMatch(rules({ mode: "hollywood" }), 0);
  hw = R.scoreHand(hw, { kind: "knock", winner: 0, points: 60 }, 0);
  hw = R.scoreHand(hw, { kind: "knock", winner: 0, points: 50 }, 1);
  ok(hw.cols[0].done && hw.totals[0].shutout && !hw.cols[1].done, "Hollywood: game 1 can end in a shutout while game 2 goes on");
  // hints are always legal moves
  let bad = 0;
  for (let i = 0; i < 60; i++) {
    let s = R.deal(rules(), i % 2, C.rng(400 + i));
    for (let k = 0; k < 14 && s.phase !== "over"; k++) {
      const p = s.turn;
      const hn = AI.hintFor(rules(), s, p);
      try {
        if (s.phase === "offer") s = hn.kind === "take" ? R.takeUpcard(s, p) : R.passUpcard(s, p);
        else if (s.phase === "draw") s = hn.kind === "pile" ? R.drawPile(s, p) : R.drawStock(s, p);
        else if (hn.kind === "biggin") s = R.bigGin(rules(), s, p);
        else if (hn.kind === "knock" || hn.kind === "gin") s = R.knock(rules(), s, p, hn.card);
        else s = R.discard(s, p, hn.card);
      } catch { bad++; break; }
    }
  }
  eq(bad, 0, "60 hands played by the hints alone: every hint is a legal move");
}

console.log("circuit");
{
  const seen = new Set();
  let names = 0;
  for (let t = 1; t <= 1200; t++) { const d = CI.tableOf(t); seen.add(d.name); if (d.name && d.opponent && d.level) names++; }
  eq(names, 1200, "1200 named tables, each with an opponent and a level");
  ok(seen.size > 900, "table names barely repeat", `(${seen.size} different)`);
  const r = CI.tableOf(1250);
  ok(r.remix && r.name, "after 1200: endless remix tables");
  ok(CI.tableOf(1).level === "easy" && CI.tableOf(1).rules.mode === "classic", "the circuit starts gentle: Easy, Classic");
}

// ---------------------------------------------------------------- computer vs computer
const HANDS = Number(process.env.HANDS ?? 300);
function playHand(lv, ru, dealer, seed) {
  const rand = C.rng(seed);
  let h = R.deal(ru, dealer, rand);
  let decisions = 0, ms = 0, guard = 0;
  while (h.phase !== "over" && guard++ < 400) {
    const p = h.turn, lvl = lv[p];
    const t0 = performance.now();
    if (h.phase === "offer") h = AI.chooseOffer(h, p, lvl, rand) ? R.takeUpcard(h, p) : R.passUpcard(h, p);
    else if (h.phase === "draw") h = AI.chooseDraw(h, p, lvl, rand) === "pile" && R.canDrawPile(h) ? R.drawPile(h, p) : R.drawStock(h, p);
    else {
      const pl = AI.choosePlay(ru, h, p, lvl, rand);
      if (pl.kind === "biggin") h = R.bigGin(ru, h, p);
      else if (pl.kind === "gin" || pl.kind === "knock") h = R.knock(ru, h, p, pl.card);
      else h = R.discard(h, p, pl.card);
    }
    ms = Math.max(ms, performance.now() - t0); decisions++;
  }
  return { r: h.result, decisions, ms, turns: h.turns };
}
console.log(`computer vs computer (${HANDS} hands per pairing)`);
for (const [a, b] of [["easy", "medium"], ["medium", "hard"], ["easy", "hard"], ["hard", "hard"]]) {
  const pts = [0, 0], wins = [0, 0], kinds = {};
  let slow = 0, turns = 0;
  for (let i = 0; i < HANDS; i++) {
    const swap = i % 2 === 1;
    const lv = swap ? [b, a] : [a, b];
    const { r, ms, turns: tn } = playHand(lv, rules(), i % 2, 1000 + i);
    slow = Math.max(slow, ms); turns += tn;
    kinds[r.kind] = (kinds[r.kind] ?? 0) + 1;
    if (r.winner === null) continue;
    const who = swap ? 1 - r.winner : r.winner; // 0 = a, 1 = b
    wins[who]++; pts[who] += r.points;
  }
  console.log(`  ${a} vs ${b}: hands won ${wins[0]}–${wins[1]}, points ${pts[0]}–${pts[1]}, avg turns ${(turns / HANDS).toFixed(1)}, slowest decision ${slow.toFixed(0)} ms, ${JSON.stringify(kinds)}`);
  if (a !== b) ok(pts[1] > pts[0], `${b} outscores ${a}`);
}
for (const mode of ["oklahoma", "straight", "hollywood"]) {
  let bad = 0;
  for (let i = 0; i < 40; i++) { const { r } = playHand(["hard", "medium"], rules({ mode }), i % 2, 77 + i); if (!r) bad++; }
  eq(bad, 0, `${mode}: 40 hands finish cleanly`);
}

console.log(`\n${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);
