// Spades Night — rule and scoring checks for every rule and variant, then computer-vs-computer matches between the
// three levels.   node scripts/spades_test.mjs     (HANDS=600 for more AI hands)
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const MODS = ["cards", "rules", "ai", "circuit"];
const tmp = mkdtempSync(join(tmpdir(), "spa-"));
for (const m of MODS) {
  const js = ts.transpileModule(readFileSync(`src/spades/${m}.ts`, "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
    .replace(/from "\.\/([\w-]+)"/g, 'from "./$1.mjs"');
  writeFileSync(join(tmp, `${m}.mjs`), js);
}
const imp = (m) => import(pathToFileURL(join(tmp, `${m}.mjs`)).href);
const C = await imp("cards"), R = await imp("rules"), AI = await imp("ai"), CI = await imp("circuit");
rmSync(tmp, { recursive: true, force: true });

let pass = 0, failN = 0;
const ok = (c, name, extra = "") => { if (c) pass++; else { failN++; console.log(`  FAIL ${name} ${extra}`); } };
const eq = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), name, `got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);
const throws = (fn, name) => { try { fn(); ok(false, name, "(no error)"); } catch { ok(true, name); } };
const SU = { S: 0, H: 1, C: 2, D: 3 }, RK = { J: 11, Q: 12, K: 13, A: 14 };
const c = (s) => C.cardOf(SU[s.slice(-1)], RK[s.slice(0, -1)] ?? Number(s.slice(0, -1)));
const cs = (s) => s.trim().split(/\s+/).map(c);
const rules = (o = {}) => ({ ...R.DEFAULT_RULES, ...o });
const bidN = (n) => ({ n, nil: false, blind: false });
/** a hand in the play phase with given cards and bids */
function H(hands, o = {}) {
  return { dealer: 3, hands: hands.map(cs), phase: "play", turn: 0, bids: [bidN(3), bidN(3), bidN(3), bidN(3)], looked: [true, true, true, true], swaps: [], trick: [], leader: 0, tricks: [0, 0, 0, 0], broken: false, played: [], trickNo: 0, last: null, ...o };
}

console.log("deal and bidding");
{
  const h = R.deal(3, C.rng(5));
  eq(h.hands.map((x) => x.length), [13, 13, 13, 13], "13 cards each");
  eq(new Set(h.hands.flat()).size, 52, "52 different cards");
  eq([h.phase, h.turn], ["bid", 0], "bidding starts left of the dealer (dealer East → you)");
  const legal = R.legalBids(rules(), h, 0);
  eq([legal.length, legal[0].nil], [14, true], "partners: Nil or 1–13");
  eq(R.legalBids(rules({ nil: false }), h, 0).some((b) => b.nil), false, "Nil can be switched off");
  let b = R.bid(rules(), h, 0, bidN(4));
  throws(() => R.bid(rules(), b, 0, bidN(3)), "can't bid out of turn");
  b = R.bid(rules(), b, 1, R.NIL); b = R.bid(rules(), b, 2, bidN(3)); b = R.bid(rules(), b, 3, bidN(5));
  eq([b.phase, b.turn, b.leader], ["play", 0, 0], "after four bids, the dealer's left leads");
  const two = R.deal(3, C.rng(5));
  let t = two; for (const s of [0, 1, 2, 3]) t = R.bid(rules({ twoClubs: true }), t, s, bidN(3));
  eq(t.hands[t.leader].includes(c("2C")), true, "2♣ option: the 2♣ holder leads");
  eq(R.legalPlays(rules({ twoClubs: true }), t, t.leader), [c("2C")], "…and must lead the 2♣");
}
{
  const h = R.deal(3, C.rng(9));
  ok(!R.blindAllowed(rules(), h, 0, [0, 0]), "no Blind Nil when not behind");
  ok(!R.blindAllowed(rules(), h, 0, [0, 90]), "…or less than 100 behind");
  ok(R.blindAllowed(rules(), h, 0, [0, 100]), "Blind Nil allowed 100 behind");
  ok(!R.blindAllowed(rules(), R.look(h, 0), 0, [0, 150]), "not after looking at the cards");
  ok(!R.blindAllowed(rules({ blindNil: false }), h, 0, [0, 150]), "Blind Nil can be switched off");
  throws(() => R.bid(rules(), h, 0, R.BLIND_NIL, [0, 0]), "a Blind Nil bid when not allowed is refused");
  // the swap
  let b = R.bid(rules(), h, 0, R.BLIND_NIL, [0, 200]);
  b = R.bid(rules(), b, 1, bidN(3)); b = R.bid(rules(), b, 2, bidN(4)); b = R.bid(rules(), b, 3, bidN(3));
  eq([b.phase, R.swapper(b)], ["exchange", 0], "after the bids, the Blind Nil player swaps first");
  const give = b.hands[0].slice(0, 2);
  throws(() => R.swap(rules(), b, 2, b.hands[2].slice(0, 2)), "the partner waits");
  const b2 = R.swap(rules(), b, 0, give);
  eq([R.swapper(b2), b2.hands[0].length, b2.hands[2].length, give.every((x) => b2.hands[2].includes(x))], [2, 11, 15, true], "two cards go to the partner");
  const back = b2.hands[2].filter((x) => !give.includes(x)).slice(0, 2);
  const b3 = R.swap(rules(), b2, 2, back);
  eq([b3.phase, b3.hands[0].length, b3.hands[2].length], ["play", 13, 13], "two come back, then play starts");
  let nx = R.deal(3, C.rng(9));
  nx = R.bid(rules({ exchange: false }), nx, 0, R.BLIND_NIL, [0, 200]);
  for (const s of [1, 2, 3]) nx = R.bid(rules({ exchange: false }), nx, s, bidN(3));
  eq(nx.phase, "play", "no swap when the exchange option is off");
}
{
  // variants
  const h = H(["AS KS 3S 2H 3H 4H 5H 6H 7H 8H 9H 10H JH", "2S 3C 4C 5C 6C 7C 8C 9C 10C JC QC KC AC", "QS JS 10S 9S 8S 7S 6S 5S 4S 2D 3D 4D 5D", "AD KD QD JD 10D 9D 8D 7D 6D QH KH AH 2C"], { phase: "bid", turn: 0, bids: [null, null, null, null] });
  eq(R.legalBids(rules({ mode: "whiz" }), h, 0).map((b) => (b.nil ? "nil" : b.n)), [3, "nil"], "Whiz: your spade count or Nil");
  eq(R.legalBids(rules({ mode: "mirror" }), h, 0).map((b) => (b.nil ? "nil" : b.n)), [3], "Mirror: exactly your spade count");
  eq(R.legalBids(rules({ mode: "mirror" }), { ...h, turn: 3 }, 3).map((b) => (b.nil ? "nil" : b.n)), ["nil"], "Mirror with no spades: Nil");
  eq(R.legalBids(rules({ mode: "suicide" }), h, 0).map((b) => (b.nil ? "nil" : b.n)).slice(0, 3), ["nil", 4, 5], "Suicide, first of the pair: Nil or 4+");
  const after = { ...h, bids: [null, null, R.NIL, null] };
  eq(R.legalBids(rules({ mode: "suicide" }), after, 0)[0].n, 4, "Suicide: partner bid Nil → at least 4");
  const after2 = { ...h, bids: [null, null, bidN(5), null] };
  eq(R.legalBids(rules({ mode: "suicide" }), after2, 0).map((b) => b.nil), [true], "Suicide: partner bid a number → Nil");
  eq(R.teamsOf(rules({ mode: "solo" })).length, 4, "Solo: four players for themselves");
  const fresh = { ...h, looked: [false, false, false, false] };
  ok(R.blindAllowed(rules({ mode: "suicide" }), fresh, 0, [0, 150]), "Suicide: Blind Nil is a way to be the pair's Nil");
  ok(!R.blindAllowed(rules({ mode: "suicide" }), { ...fresh, bids: [null, null, R.NIL, null] }, 0, [0, 150]), "Suicide: no Blind Nil once the partner is the Nil");
  ok(!R.blindAllowed(rules({ mode: "whiz" }), fresh, 0, [0, 150]) && !R.blindAllowed(rules({ mode: "mirror" }), fresh, 0, [0, 150]), "Whiz and Mirror: no Blind Nil");
  ok(R.blindPossible(rules(), { ...fresh, turn: 2 }, 0, [0, 150]) && !R.blindAllowed(rules(), { ...fresh, turn: 2 }, 0, [0, 150]), "Blind Nil stays possible (cards face down) until your turn to bid");
}

console.log("play");
{
  const h = H(["AS 2H 3C", "KS 4H 5C", "QS 6H 7C", "JS 8H 9C"].map((x) => x));
  eq(R.legalPlays(rules(), h, 0).map(C.label).sort(), ["2♥", "3♣"].sort(), "spades can't be led before they're broken");
  eq(R.legalPlays(rules({ breakSpades: false }), h, 0).length, 3, "…unless that rule is off");
  const only = H(["AS KS", "2H 3H", "4H 5H", "6H 7H"]);
  eq(R.legalPlays(rules(), only, 0).length, 2, "holding only spades: you may lead one");
  let p = R.playCard(rules(), h, 0, c("2H"));
  eq(R.legalPlays(rules(), p, 1).map(C.label), ["4♥"], "follow suit when you can");
  throws(() => R.playCard(rules(), p, 1, c("KS")), "trumping while holding the suit led is refused");
  const v = H(["2H AC 3C", "KS 5C 6C", "8H 9C 10C", "9H JC QC"]);
  let q = R.playCard(rules(), v, 0, c("2H"));
  eq(R.legalPlays(rules(), q, 1).length, 3, "void in the suit led: play anything");
  q = R.playCard(rules(), q, 1, c("KS"));
  ok(q.broken, "a spade played on another suit breaks spades");
  q = R.playCard(rules(), q, 2, c("8H")); q = R.playCard(rules(), q, 3, c("9H"));
  eq([q.last.winner, q.tricks[1], q.turn], [1, 1, 1], "the spade wins the trick and leads next");
  eq(R.winning([{ seat: 0, card: c("5D") }, { seat: 1, card: c("AC") }, { seat: 2, card: c("KD") }, { seat: 3, card: c("QD") }]).seat, 2, "off-suit cards never win: highest of the suit led");
  eq(R.winning([{ seat: 0, card: c("AD") }, { seat: 1, card: c("2S") }, { seat: 2, card: c("3S") }, { seat: 3, card: c("KD") }]).seat, 2, "the highest spade wins");
}

console.log("scoring");
{
  const done = (bids, tricks, o = {}) => ({ ...H(["", "", "", ""].map(() => "")), bids, tricks, phase: "over", ...o });
  const sc = (bids, tricks, opt = {}, bags = [0, 0]) => R.scoreHand(rules(opt), done(bids, tricks), bags);
  let s = sc([bidN(4), bidN(3), bidN(3), bidN(3)], [5, 3, 2, 3]);
  eq([s[0].points, s[0].bags, s[1].points], [70, 0, 60], "contract made exactly: 10 a trick (us 7 of 7, them 6 of 6)");
  s = sc([bidN(4), bidN(2), bidN(3), bidN(2)], [5, 2, 3, 3]);
  eq([s[0].points, s[0].bags, s[1].points, s[1].bags], [71, 1, 41, 1], "overtricks are bags: +1 each");
  s = sc([bidN(5), bidN(3), bidN(4), bidN(1)], [4, 4, 3, 2]);
  eq([s[0].points, s[0].set], [-90, true], "set: minus 10 a trick bid");
  s = sc([R.NIL, bidN(3), bidN(4), bidN(3)], [0, 4, 5, 4]);
  eq(s[0].points, 100 + 40 + 1, "Nil made +100 (partner's 5 of 4: +40 and a bag)");
  s = sc([R.NIL, bidN(3), bidN(4), bidN(3)], [2, 3, 4, 4]);
  eq([s[0].points, s[0].bags], [-100 + 40 + 2, 2], "Nil failed −100; its tricks are bags");
  s = sc([R.NIL, bidN(3), bidN(4), bidN(3)], [2, 3, 2, 6], { nilCounts: true });
  eq(s[0].points, -100 + 40, "option: a failed Nil's tricks count toward the partner's bid (2 + 2 = 4)");
  s = sc([R.BLIND_NIL, bidN(3), bidN(4), bidN(3)], [0, 4, 4, 5]);
  eq(s[0].points, 200 + 40, "Blind Nil made +200");
  s = sc([R.BLIND_NIL, bidN(3), bidN(4), bidN(3)], [1, 4, 4, 4]);
  eq(s[0].points, -200 + 40 + 1, "Blind Nil failed −200");
  s = sc([bidN(5), bidN(1), bidN(6), bidN(1)], [5, 1, 6, 1], { tenFor200: true });
  eq(s[0].points, 220, "10-for-200: a contract of 11 made scores double (220)");
  s = sc([bidN(4), bidN(1), bidN(3), bidN(1)], [6, 1, 5, 1], {}, [7, 0]);
  eq([s[0].bags, s[0].points], [4, 70 + 4 - 100], "10 bags cost 100 (7 carried + 4)");
  s = sc([bidN(4), bidN(1), bidN(3), bidN(1)], [6, 1, 5, 1], { bags: false }, [7, 0]);
  eq(s[0].points, 74, "no bag penalty when the option is off");
  s = sc([R.NIL, bidN(3), R.NIL, bidN(3)], [1, 6, 0, 6]);
  eq([s[0].points, s[0].bags], [-100 + 100 + 1, 1], "both partners Nil: each scored on its own; tricks are bags");
  const solo = R.scoreHand(rules({ mode: "solo" }), done([bidN(3), bidN(4), bidN(2), bidN(3)], [3, 5, 1, 4]), [0, 0, 0, 0]);
  eq(solo.map((t) => t.points), [30, 41, -20, 31], "Solo: every player scored alone");
}
{
  // the match
  const done = (bids, tricks) => ({ ...H(["", "", "", ""]), bids, tricks, phase: "over" });
  let m = R.newMatch(rules({ target: 250 }), 3);
  m = R.addHand(m, done([bidN(6), bidN(2), bidN(6), bidN(1)], [6, 1, 6, 0]));
  eq([m.scores, m.dealer, m.over], [[120, -30], 0, false], "scores add up; the deal moves clockwise");
  m = R.addHand(m, done([bidN(6), bidN(2), bidN(6), bidN(1)], [6, 1, 6, 0]));
  eq([m.over, m.winner], [false, null], "240 isn't 250");
  m = R.addHand(m, done([bidN(1), bidN(2), bidN(1), bidN(1)], [2, 5, 2, 4]));
  ok(m.over && m.winner === 0, "first to the target wins", JSON.stringify(m.scores));
  let tie = R.newMatch(rules({ target: 250 }), 3);
  tie = { ...tie, scores: [240, 240] };
  tie = R.addHand(tie, done([bidN(1), bidN(1), bidN(1), bidN(1)], [1, 1, 1, 1]));
  ok(!tie.over, "a tie at the target plays another hand", JSON.stringify(tie.scores));
  let mer = { ...R.newMatch(rules(), 3), scores: [-150, 50] };
  mer = R.addHand(mer, done([bidN(7), bidN(1), bidN(6), bidN(1)], [1, 6, 1, 5]));
  ok(mer.over && mer.winner === 1, "mercy: a team at −200 loses");
  let mer2 = { ...R.newMatch(rules({ mercy: false }), 3), scores: [-150, 50] };
  mer2 = R.addHand(mer2, done([bidN(7), bidN(1), bidN(6), bidN(1)], [1, 6, 1, 5]));
  ok(!mer2.over, "…unless the mercy rule is off");
  let bagged = { ...R.newMatch(rules(), 3), bags: [8, 0] };
  bagged = R.addHand(bagged, done([bidN(2), bidN(3), bidN(2), bidN(3)], [4, 3, 3, 3]));
  eq([bagged.bags[0], bagged.scores[0]], [1, 40 + 3 - 100], "bags roll over after the penalty (8 + 3 = 11 → 1)");
}

console.log("computer players");
const HANDS = Number(process.env.HANDS ?? 400);
function playHand(r, levels, dealer, seed, scores) {
  const rand = C.rng(seed);
  let h = R.deal(dealer, rand);
  let guard = 0;
  while (h.phase !== "over" && guard++ < 200) {
    const s = h.turn, lv = levels[s];
    if (h.phase === "bid") {
      if (AI.chooseBlind(r, h, s, scores, lv, rand)) h = R.bid(r, h, s, R.BLIND_NIL, scores);
      else h = R.bid(r, R.look(h, s), s, AI.chooseBid(r, h, s, lv, rand), scores);
    } else if (h.phase === "exchange") {
      const w = R.swapper(h);
      h = R.swap(r, h, w, AI.chooseSwap(h, w, h.swaps[0].step === 0));
    } else h = R.playCard(r, h, s, AI.choosePlay(r, h, s, lv, rand));
  }
  return h;
}
for (const [a, b] of [["easy", "medium"], ["medium", "hard"], ["easy", "hard"]]) {
  const r = rules();
  let pts = [0, 0], made = [0, 0], bids = [0, 0], nils = [0, 0], nilMade = [0, 0];
  // duplicate style: every deal is played twice with the teams' levels swapped, so luck of the cards cancels out
  for (let i = 0; i < HANDS * 2; i++) {
    const swap = i % 2;
    const levels = swap ? [b, a, b, a] : [a, b, a, b]; // team 0 = seats 0+2
    const h = playHand(r, levels, ((i >> 1) % 4), 777 + (i >> 1), [0, 0]);
    const res = R.scoreHand(r, h, [0, 0]);
    res.forEach((t) => {
      const who = (t.team === 0) !== !!swap ? 0 : 1; // 0 = level a, 1 = level b
      pts[who] += t.points; bids[who]++; if (!t.set) made[who]++;
      for (const n of t.nils) { nils[who]++; if (n.made) nilMade[who]++; }
    });
  }
  console.log(`  ${a} vs ${b}: points ${pts[0]}–${pts[1]} per hand ${(pts[0] / HANDS / 2).toFixed(1)}–${(pts[1] / HANDS / 2).toFixed(1)}, contracts made ${made[0]}/${bids[0]}–${made[1]}/${bids[1]}, nils ${nilMade[0]}/${nils[0]}–${nilMade[1]}/${nils[1]}`);
  ok(pts[1] > pts[0], `${b} outscores ${a}`);
}
{
  let bad = 0;
  for (const mode of ["solo", "whiz", "mirror", "suicide"]) for (let i = 0; i < 30; i++) { try { const h = playHand(rules({ mode, twoClubs: i % 2 === 1 }), ["hard", "medium", "easy", "hard"], i % 4, 100 + i, mode === "solo" ? [0, 0, 0, 0] : [0, 0]); if (h.phase !== "over") bad++; } catch (e) { bad++; if (bad < 3) console.log("   ", mode, e.message); } }
  eq(bad, 0, "Solo, Whiz, Mirror and Suicide hands all play to the end with legal moves");
  let blind = 0, bad2 = 0;
  for (let i = 0; i < 200; i++) { try { const h = playHand(rules(), ["hard", "hard", "hard", "hard"], i % 4, 5000 + i, [0, 300]); if (h.bids.some((b) => b.blind)) blind++; } catch { bad2++; } }
  ok(bad2 === 0 && blind > 0, "Blind Nil with the card swap plays through", `(${blind} blind nils, ${bad2} errors)`);
}

console.log("club ladder");
{
  const names = new Set();
  let bad = 0;
  for (let n = 1; n <= 1200; n++) { const t = CI.tableOf(n); names.add(t.name); if (!t.name || !t.partner || !t.mission) bad++; }
  eq(bad, 0, "1200 named tables with a partner, opponents and a mission");
  ok(names.size > 900, "names barely repeat", `(${names.size})`);
  ok(CI.tableOf(1300).remix, "after 1200: endless remix tables");
}

console.log(`\n${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);
