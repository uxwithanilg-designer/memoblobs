// Neon Ace Hold'em — checks for the hand ranking (every five-card hand), the betting rules (blinds, heads-up order,
// minimum raises, short all-ins, Pot-Limit and Fixed-Limit sizes), side pots and split pots, the tournament table and
// the computer players.   node scripts/holdem_test.mjs     (HANDS=4000 for more computer-player hands)
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const MODS = ["cards", "eval", "rules", "table", "ai", "circuit"].filter((m) => existsSync(`src/holdem/${m}.ts`));
const tmp = mkdtempSync(join(tmpdir(), "hold-"));
for (const m of MODS) {
  const js = ts.transpileModule(readFileSync(`src/holdem/${m}.ts`, "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
    .replace(/from "\.\/([\w-]+)"/g, 'from "./$1.mjs"');
  writeFileSync(join(tmp, `${m}.mjs`), js);
}
const imp = (m) => (MODS.includes(m) ? import(pathToFileURL(join(tmp, `${m}.mjs`)).href) : null);
const C = await imp("cards"), E = await imp("eval"), R = await imp("rules"), T = await imp("table"), AI = await imp("ai"), CI = await imp("circuit");
rmSync(tmp, { recursive: true, force: true });

let pass = 0, failN = 0;
const ok = (c, name, extra = "") => { if (c) pass++; else { failN++; console.log(`  FAIL ${name} ${extra}`); } };
const eq = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), name, `got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);
const throws = (fn, name) => { try { fn(); ok(false, name, "(no error)"); } catch { ok(true, name); } };
const SU = { s: 0, h: 1, d: 2, c: 3 }, RK = { T: 10, J: 11, Q: 12, K: 13, A: 14 };
const c = (x) => C.cardOf(SU[x.slice(-1)], RK[x.slice(0, -1)] ?? Number(x.slice(0, -1)));
const cs = (x) => x.trim().split(/\s+/).map(c);
const ev = (x) => E.evaluate(cs(x));

// ---------------------------------------------------------------- hand ranking
console.log("hand ranking");
{
  const cat = new Array(9).fill(0), distinct = new Set();
  const a = new Array(5);
  for (let i = 0; i < 52; i++) for (let j = i + 1; j < 52; j++) for (let k = j + 1; k < 52; k++) for (let l = k + 1; l < 52; l++) for (let m = l + 1; m < 52; m++) {
    a[0] = i; a[1] = j; a[2] = k; a[3] = l; a[4] = m;
    const v = E.evaluate(a); cat[v >> 20]++; distinct.add(v);
  }
  eq(cat, [1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 40], "all 2,598,960 five-card hands fall into the right categories");
  eq(distinct.size, 7462, "7,462 different hand values (every kicker counted right)");
}
ok(ev("Ah 2d 3c 4s 5h") < ev("2h 3d 4c 5s 6h"), "the wheel A-2-3-4-5 is the lowest straight");
ok(ev("Ah 2h 3h 4h 5h") >> 20 === 8 && ev("Ah 2h 3h 4h 5h") < ev("2s 3s 4s 5s 6s"), "steel wheel is a straight flush, the lowest one");
eq(E.handName(ev("Ah Kh Qh Jh Th")), "Royal Flush", "Royal Flush named");
ok(ev("Qs Qd 9c 9h Ah") > ev("Qs Qd 9c 9h Kh"), "two pair: the kicker decides");
ok(ev("Kd Kc Qs Qd Js Jd 2c") === ev("Kd Kc Qs Qd Jc"), "three pairs: the best two pairs and the best kicker");
ok(ev("Ah Ad Ac Kh Kd Ks 2c") === ev("Ah Ad Ac Kh Kd"), "two sets of trips make Aces full of Kings");
ok(ev("2h 5h 7h 9h Jh Kh Ah") === ev("Ah Kh Jh 9h 7h"), "six suited cards: the top five make the flush");
ok(ev("9h 9d 9c 9s Ah 2d 3c") > ev("9h 9d 9c 9s Kh 2d 3c"), "four of a kind: the kicker counts");
ok(ev("Ah Kd Qc Js Th 9h 8h") === ev("Ah Kd Qc Js Th"), "the best straight of a long run");
ok(ev("5h 6h 7h 8h 9h Th 2c") === ev("6h 7h 8h 9h Th"), "the best straight flush");
eq(E.handName(ev("Kd Kc Ks 5h 5d 2c 9h")), "Full House, Kings full of Fives", "full house named");
eq(E.handName(ev("Ah 2d 3c 4s 5h 9c Kd")), "Straight, Five high", "wheel named");
eq(E.handName(ev("Qs Qd 9c 9h Ah")), "Two Pair, Queens and Nines", "two pair named");
ok(E.playsBoard(cs("2c 3d"), cs("Ah Kh Qh Jh Th")), "the board plays (royal on the board)");
{
  // seven-card hands: the evaluator against the best of every five-card choice
  const r = C.rng(99); let bad = 0;
  for (let n = 0; n < 60000; n++) {
    const d = C.shuffled(r).slice(0, 7);
    let best = -1;
    for (let x = 0; x < 7; x++) for (let y = x + 1; y < 7; y++) { const v = E.evaluate(d.filter((_, i) => i !== x && i !== y)); if (v > best) best = v; }
    if (best !== E.evaluate(d)) bad++;
    if (n < 3000 && E.evaluate(E.bestFive(d)) !== best) bad++;
  }
  eq(bad, 0, "60,000 random seven-card hands score as their best five cards");
}

// ---------------------------------------------------------------- betting
console.log("betting");
const Bl = (sb, bb, ante = 0) => ({ sb, bb, ante });
/** a deck that deals these hole cards (by seat) and this board, for `stacks` with the button at `button` */
function rig(stacks, button, holes, board = []) {
  const n = stacks.length, seq = [];
  for (let round = 0; round < 2; round++) for (let k = 1; k <= n; k++) { const i = (button + k) % n; if (stacks[i] > 0) seq.push(holes[i] ? c(holes[i].split(" ")[round]) : null); }
  const b = board.length ? cs(board) : [];
  const tail = [null, b[0] ?? null, b[1] ?? null, b[2] ?? null, null, b[3] ?? null, null, b[4] ?? null];
  const want = [...seq, ...tail];
  const used = new Set(want.filter((x) => x !== null));
  const free = Array.from({ length: 52 }, (_, i) => i).filter((x) => !used.has(x));
  const order = want.map((x) => (x === null ? free.pop() : x));
  return [...free, ...order.reverse()];
}
const H = (stacks, button, opts = {}) => R.newHand(opts.limit ?? "nl", opts.blinds ?? Bl(10, 20), stacks, button, Math.random, rig(stacks, button, opts.holes ?? {}, opts.board ?? ""));
const A = (h, seat, kind, to) => R.act(h, seat, kind === "raise" ? { kind, to } : { kind });
{
  let h = H([1000, 1000, 1000, 1000], 0);
  eq([h.sb, h.bb, h.turn], [1, 2, 3], "blinds left of the button; first to act is left of the big blind");
  eq([h.seats[1].bet, h.seats[2].bet, h.current], [10, 20, 20], "blinds posted");
  const L = R.legal(h, 3);
  eq([L.call, L.minTo, L.maxTo, L.check, L.fold], [20, 40, 1000, false, true], "UTG: call 20, raise to 40..1000");
  h = A(h, 3, "call"); h = A(h, 0, "call"); h = A(h, 1, "call");
  eq(h.turn, 2, "everyone limps: the big blind has the option");
  const Lb = R.legal(h, 2);
  ok(Lb.check && Lb.raise && Lb.minTo === 40, "the big blind may check or raise");
  h = A(h, 2, "check");
  eq([h.street, h.board.length, h.turn, h.burned.length], ["flop", 3, 1, 1], "flop: a burn, three cards, first live seat left of the button acts");
  throws(() => A(h, 1, "fold"), "no folding when you can check");
  h = A(h, 1, "raise", 20);
  eq(R.legal(h, 2).minTo, 40, "after a bet of 20 the minimum raise is to 40");
  h = A(h, 2, "raise", 80);
  eq(R.legal(h, 3).minTo, 140, "a raise of 60 makes the next minimum raise to 140");
  throws(() => A(h, 3, "raise", 120), "a raise smaller than the last one is refused");
}
{
  // heads-up: the button posts the small blind and acts first before the flop, last after it
  let h = H([500, 500], 0);
  eq([h.sb, h.bb, h.turn], [0, 1, 0], "heads-up: the button is the small blind and acts first preflop");
  h = A(h, 0, "call"); h = A(h, 1, "check");
  eq([h.street, h.turn], ["flop", 1], "heads-up: the big blind acts first after the flop");
}
{
  // an all-in raise for less than a full raise doesn't re-open the betting
  let h = H([1000, 1000, 170, 1000], 3); // button 3: sb 0, bb 1, UTG 2
  h = A(h, 2, "call"); h = A(h, 3, "call"); h = A(h, 0, "call"); h = A(h, 1, "check");
  // flop: seat 0 first
  h = A(h, 0, "raise", 100);
  h = A(h, 1, "call");
  h = A(h, 2, "raise", 150); // all-in for 150: a raise of 50, less than 100
  ok(h.seats[2].allIn, "the short stack is all-in");
  const L3 = R.legal(h, 3);
  ok(L3.raise && L3.minTo === 250, "a player who hasn't acted may still raise (to 250)");
  h = A(h, 3, "call");
  const L0 = R.legal(h, 0);
  ok(!L0.raise && L0.call === 50, "the first bettor, facing only the short all-in, may call or fold but not raise");
}
{
  // three all-ins with different stacks: a main pot and side pots
  const holes = { 0: "Ah Ad", 1: "Kh Kd", 2: "Qh Qd" };
  let h = H([100, 300, 600], 2, { holes, board: "2c 7s 9d Jc 3h" }); // button 2, sb 0, bb 1
  h = A(h, 2, "raise", 600);
  h = A(h, 0, "call"); h = A(h, 1, "call");
  ok(h.over && h.exposed, "everyone all-in: the board runs out");
  eq(h.result.pots.map((p) => [p.amount, p.eligible, p.winners]), [[300, [0, 1, 2], [0]], [400, [1, 2], [1]], [300, [2], [2]]], "main pot to the aces, side pot to the kings, the rest back to the big stack");
  ok(h.result.pots[2].returned, "the bet nobody could call goes back");
  eq(h.seats.map((s) => s.stack), [300, 400, 300], "stacks after the side pots");
}
{
  // a split pot: the odd chip goes to the first winner left of the button
  const holes = { 0: "Ah 2c", 1: "Ad 3c", 2: "7h 8d" };
  let h = H([1000, 1000, 1000], 0, { holes, board: "Ks Qs Js Ts 4d", blinds: Bl(5, 10) }); // sb 1, bb 2
  h = A(h, 0, "raise", 25); h = A(h, 1, "call"); h = A(h, 2, "fold");
  for (let k = 0; k < 6 && !h.over; k++) h = A(h, h.turn, "check");
  ok(h.over, "checked down");
  eq(h.result.pots[0].winners, [1, 0], "both Aces make the straight: a split, left of the button first");
  eq([h.result.won[0], h.result.won[1]], [30, 30], "60 split evenly");
}
{
  let h = H([1000, 1000, 1000], 0, { holes: { 0: "Ah 2c", 1: "Ad 3c", 2: "7h 8d" }, board: "Ks Qs Js Ts 4d", blinds: Bl(5, 10) });
  h = A(h, 0, "call"); h = A(h, 1, "call"); h = A(h, 2, "check"); // pot 30 + nothing... then 2 folds later
  h = A(h, 1, "raise", 15); h = A(h, 2, "call"); h = A(h, 0, "call"); // pot 75
  for (let k = 0; k < 9 && !h.over; k++) h = A(h, h.turn, "check");
  eq([h.result.won[1], h.result.won[0], R.potTotal({ seats: h.seats })], [38, 37, 75], "odd chip of a split to the first winner left of the button");
}
{
  // everyone folds to a raise: the pot is won without a showdown
  let h = H([1000, 1000, 1000], 0, { blinds: Bl(10, 20, 5) });
  eq(R.potTotal(h), 45, "antes and blinds in the pot");
  h = A(h, 0, "raise", 60); h = A(h, 1, "fold"); h = A(h, 2, "fold");
  ok(h.over && h.result.uncontested, "won uncontested");
  eq(h.seats.map((s) => s.stack), [1040, 985, 975], "the winner gets the antes and blinds, and the raise back");
}
{
  // a short big blind: all-in for less, the others still call the full big blind
  let h = H([1000, 1000, 8], 0);
  ok(h.seats[2].allIn && h.seats[2].bet === 8, "the big blind is all-in for 8");
  eq(R.legal(h, 0).call, 20, "calling means the full big blind");
}
{
  // Pot-Limit and Fixed-Limit sizes
  let h = H([1000, 1000, 1000], 0, { limit: "pl" });
  eq(R.legal(h, 0).maxTo, 70, "Pot-Limit: the first raise preflop is at most to 70 (call 20, then the pot of 50)");
  h = A(h, 0, "raise", 70);
  eq(R.legal(h, 1).maxTo, 230, "Pot-Limit: the next raise at most to 230");
  let f = H([1000, 1000, 1000], 0, { limit: "fl" });
  eq([R.legal(f, 0).minTo, R.legal(f, 0).maxTo], [40, 40], "Fixed-Limit preflop: raise by one small bet");
  f = A(f, 0, "raise", 40); f = A(f, 1, "raise", 60); f = A(f, 2, "raise", 80);
  ok(!R.legal(f, 0).raise, "Fixed-Limit: capped at a bet and three raises");
  f = A(f, 0, "call"); f = A(f, 1, "call");
  eq(R.legal(f, 1).minTo, 20, "Fixed-Limit flop: a small bet");
  f = A(f, 1, "check"); f = A(f, 2, "check"); f = A(f, 0, "check");
  eq([f.street, R.legal(f, 1).minTo], ["turn", 40], "Fixed-Limit turn: a big bet");
}
{
  // a heads-up all-in where one stack covers the other: the extra goes back
  let h = H([1000, 300], 0, { holes: { 0: "2c 7d", 1: "Ah Ad" }, board: "Ks 9s 5h 4d 3c" });
  h = A(h, 0, "raise", 1000); h = A(h, 1, "call");
  eq(h.seats.map((s) => s.stack), [700, 600], "the covered player wins 600, the extra 700 goes back");
}
{
  // chips never appear or vanish, and every move the rules offer is accepted, over many random hands
  const r = C.rng(7); let bad = 0, hands = 0;
  for (let n = 0; n < 4000; n++) {
    const seats = 2 + Math.floor(r() * 5);
    const stacks = Array.from({ length: seats }, () => (r() < 0.12 ? 0 : 5 + Math.floor(r() * 600)));
    if (stacks.filter((x) => x > 0).length < 2) continue;
    const button = stacks.findIndex((x) => x > 0);
    const limit = ["nl", "pl", "fl"][n % 3];
    const total = stacks.reduce((a, b) => a + b, 0);
    try {
      let h = R.newHand(limit, Bl(5, 10, n % 4 === 0 ? 2 : 0), stacks, button, r);
      let guard = 0;
      while (!h.over && guard++ < 400) {
        const L = R.legal(h, h.turn);
        const opts = [];
        if (L.fold) opts.push({ kind: "fold" });
        if (L.check) opts.push({ kind: "check" });
        if (L.call > 0) opts.push({ kind: "call" }, { kind: "call" });
        if (L.raise) opts.push({ kind: "raise", to: L.minTo }, { kind: "raise", to: L.maxTo }, { kind: "raise", to: Math.round((L.minTo + L.maxTo) / 2) });
        h = R.act(h, h.turn, opts[Math.floor(r() * opts.length)]);
      }
      hands++;
      if (!h.over || h.seats.reduce((a, s) => a + s.stack, 0) !== total || h.seats.some((s) => s.stack < 0)) bad++;
    } catch (e) { bad++; if (bad < 4) console.log("   ", e.message); }
  }
  eq(bad, 0, `random hands: every legal move accepted, chips add up (${hands} hands)`);
}

// ---------------------------------------------------------------- the tournament table
console.log("tournament");
{
  const P = (id, level) => ({ id, name: id, initials: id.slice(0, 2), color: "#000", level });
  let g = T.newGame("sng", "nl", "hyper", [P("you", "you"), P("a", "easy"), P("b", "easy"), P("c", "easy")], C.rng(3));
  eq(g.players.map((p) => p.stack), [600, 600, 600, 600], "everyone starts with the same chips");
  const r = C.rng(11); let guard = 0;
  const startButton = g.button;
  while (!g.over && guard++ < 3000) {
    const h0 = T.deal(g, r);
    let h = h0;
    while (!h.over) {
      const L = R.legal(h, h.turn);
      h = R.act(h, h.turn, L.raise && r() < 0.12 ? { kind: "raise", to: r() < 0.2 ? L.maxTo : L.minTo } : L.call > 0 ? (r() < 0.6 ? { kind: "call" } : { kind: "fold" }) : { kind: "check" });
    }
    const before = g.players.map((p) => p.stack);
    g = T.settle(g, h, before);
    if (guard === 1) ok(g.button !== startButton, "the button moves after a hand");
  }
  ok(g.over, "the tournament ends");
  const total = g.players.reduce((a, p) => a + p.stack, 0);
  eq(total, 2400, "no chips lost over the tournament");
  const places = g.players.map((p) => p.place).filter((x) => x > 0).sort();
  ok(g.players[0].busted ? places.includes(g.players[0].place) : g.winner === 0, "your finishing place is known");
  ok(g.level > 0, "the blinds went up", `(level ${g.level})`);
}

if (AI) {
  console.log("computer players");
  const HANDS = Number(process.env.HANDS ?? 1200), SCALE = Number(process.env.SCALE ?? 0.4);
  /** heads-up, 100 big blinds each every hand; every deal is played twice with the seats swapped */
  function duel(a, b, seed0) {
    const won = { [a]: 0, [b]: 0 }; let bad = 0;
    for (let i = 0; i < HANDS; i++) {
      for (const swap of [0, 1]) {
        const lv = swap ? [b, a] : [a, b];
        const rand = C.rng(seed0 + i * 7 + swap * 0); // the same cards both times
        const deck = C.shuffled(C.rng(seed0 + i));
        let h = R.newHand("nl", Bl(10, 20), [2000, 2000], i % 2, rand, deck);
        const ai = C.rng(seed0 * 31 + i * 3 + swap);
        let guard = 0;
        try {
          while (!h.over && guard++ < 60) { const d = AI.decide(h, h.turn, { level: lv[h.turn], tournament: false, rand: ai, scale: SCALE }); h = R.act(h, h.turn, d.move); }
        } catch (e) { bad++; if (bad < 3) console.log("   ", e.message); break; }
        lv.forEach((l, s) => { won[l] += h.seats[s].stack - 2000; });
      }
    }
    return { won, bad };
  }
  for (const [a, b] of [["easy", "medium"], ["medium", "hard"], ["easy", "hard"]]) {
    const { won, bad } = duel(a, b, a === "easy" ? 101 : 202);
    const bb100 = (x) => ((x / 20) / (HANDS * 2)) * 100;
    console.log(`  ${a} vs ${b}: ${bb100(won[a]).toFixed(1)} vs ${bb100(won[b]).toFixed(1)} big blinds per 100 hands`);
    eq(bad, 0, `${a} vs ${b}: every move legal`);
    ok(won[b] > won[a], `${b} beats ${a} heads-up`);
  }
  {
    // six-handed tournaments, two players of each level, seats rotating: Hard finishes best, Easy worst
    const LV = ["easy", "medium", "hard"], place = { easy: [], medium: [], hard: [] }, wins = { easy: 0, medium: 0, hard: 0 };
    const N = Number(process.env.TOURNEYS ?? 120); let bad = 0;
    for (let t = 0; t < N; t++) {
      const order = [0, 1, 2, 0, 1, 2].map((k) => LV[(k + t) % 3]);
      const r = C.rng(1000 + t);
      let g = T.newGame("sng", "nl", "turbo", order.map((l, i) => ({ id: "p" + i, name: "p" + i, initials: "p", color: "#000", level: l })), r);
      let guard = 0;
      try {
        while (!g.over && guard++ < 800) {
          const before = g.players.map((p) => p.stack);
          let h = T.deal(g, r);
          while (!h.over) h = R.act(h, h.turn, AI.decide(h, h.turn, { level: order[h.turn], tournament: true, rand: r, scale: SCALE, vpip: T.vpipOf(g) }).move);
          g = T.settle(g, h, before);
          if (g.players[0].busted && T.alive(g).length > 1) g = { ...g, over: false };
        }
      } catch (e) { bad++; if (bad < 3) console.log("   ", e.message); }
      g.players.forEach((p, i) => { place[order[i]].push(p.place || 1); if (p.place === 1 || (!p.busted && g.winner === i)) wins[order[i]]++; });
    }
    const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    console.log(`  six-handed tournaments (${N}): average place easy ${avg(place.easy).toFixed(2)}, medium ${avg(place.medium).toFixed(2)}, hard ${avg(place.hard).toFixed(2)}; wins ${wins.easy} / ${wins.medium} / ${wins.hard}`);
    eq(bad, 0, "tournaments: every move legal");
    ok(avg(place.hard) < avg(place.medium) && avg(place.medium) < avg(place.easy), "Hard places best, then Medium, then Easy");
    ok(wins.hard > wins.easy && wins.medium > wins.easy, "Hard and Medium win more tournaments than Easy");
  }
}

if (CI) {
  console.log("casino tour");
  const names = new Set(); let bad = 0;
  for (let n = 1; n <= 1200; n++) {
    const e = CI.eventOf(n); names.add(e.name);
    if (!e.name || e.rivals.length !== e.seats - 1 || e.levels.length !== e.seats - 1 || new Set(e.rivals.map((x) => x.id)).size !== e.rivals.length || e.seats < 2 || e.seats > 6) bad++;
  }
  eq(bad, 0, "1200 events, each with distinct named rivals for every seat");
  ok(names.size > 900, "event names barely repeat", `(${names.size})`);
  ok(CI.eventOf(1).levels.every((l) => l === "easy") && CI.eventOf(1).seats === 3, "the tour starts three-handed against Easy rivals");
  ok(CI.eventOf(1250).remix, "after 1200: endless remix events");
}

console.log(`\n${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);
