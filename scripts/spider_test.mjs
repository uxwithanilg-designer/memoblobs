// Silkweb Spider Solitaire — rule checks (moves, runs, completion, dealing, scoring, undo, variants), the winnable
// deal transforms, and the deal bank: every stored solution is replayed on its deal and must win.
//   node scripts/spider_test.mjs
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const MODS = ["rules", "solver", "levels"];
const tmp = mkdtempSync(join(tmpdir(), "spt-"));
for (const m of MODS) {
  const js = ts.transpileModule(readFileSync(`src/spider/${m}.ts`, "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
    .replace(/from "\.\/([\w-]+)"/g, 'from "./$1.mjs"');
  writeFileSync(join(tmp, `${m}.mjs`), js);
}
const imp = (m) => import(pathToFileURL(join(tmp, `${m}.mjs`)).href);
const R = await imp("rules"), S = await imp("solver"), L = await imp("levels");
rmSync(tmp, { recursive: true, force: true });

let pass = 0, failN = 0;
const ok = (c, name, extra = "") => { if (c) pass++; else { failN++; console.log(`  FAIL ${name} ${extra}`); } };
const eq = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), name, `got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);
const throws = (fn, name) => { try { fn(); ok(false, name, "(no error)"); } catch { ok(true, name); } };
const SU = { S: 0, H: 1, C: 2, D: 3 }, RK = { A: 1, J: 11, Q: 12, K: 13 };
let copy = 0;
const c = (s) => ((copy++ & 7) << 6) | (SU[s.slice(-1)] << 4) | (RK[s.slice(0, -1)] ?? Number(s.slice(0, -1)));
const cs = (s) => (s.trim() ? s.trim().split(/\s+/).map(c) : []);
const rules = (o = {}) => ({ ...R.DEFAULT_RULES, suits: 4, ...o });
/** a game from columns written as "down cards | up cards" */
function G(cols, stock = "", o = {}) {
  return { rules: rules(o), cols: cols.map((x) => { const [d, u] = x.split("|"); return { down: cs(d), up: cs(u) }; }), stock: cs(stock).reverse(), done: [], moves: 0, undos: 0, score: 500, seed: 0 };
}

console.log("deal");
{
  const g = R.deal(rules({ suits: 1 }), 42);
  eq(g.cols.map((x) => x.down.length + x.up.length), [6, 6, 6, 6, 5, 5, 5, 5, 5, 5], "Spider: 54 cards in 10 columns (6,6,6,6,5…)");
  eq(g.cols.every((x) => x.up.length === 1), true, "only the last card of each column is face up");
  eq(g.stock.length, 50, "50 cards in the stock (5 deals)");
  const all = [...g.stock, ...g.cols.flatMap((x) => [...x.down, ...x.up])];
  eq(new Set(all).size, 104, "104 different cards");
  for (const [suits, per] of [[1, [104, 0, 0, 0]], [2, [52, 52, 0, 0]], [4, [26, 26, 26, 26]]]) {
    const cards = R.makeCards(rules({ suits }));
    eq([0, 1, 2, 3].map((s) => cards.filter((x) => R.suitOf(x) === s).length), per, `${suits} suit(s): the suits shared out`);
    eq(cards.filter((x) => R.rankOf(x) === 13).length, 8, `${suits} suit(s): eight of every rank`);
  }
  const e = R.deal(rules({ variant: "spiderette" }), 7);
  eq(e.cols.map((x) => x.down.length + x.up.length), [1, 2, 3, 4, 5, 6, 7], "Spiderette: 28 cards dealt 1…7");
  eq(e.stock.length, 24, "Spiderette: 24 in the stock");
  eq(R.deal(rules(), 99).cols.map((x) => x.up[0]), R.deal(rules(), 99).cols.map((x) => x.up[0]), "the same seed deals the same game");
}

console.log("moves");
{
  const g = G(["|9H", "|10S", "|10H 9H 8H", "|", "5D|7C"]);
  ok(R.canMove(g, 4, 0, 2), "7♣ onto 8♥: one higher, any suit");
  ok(R.canMove(g, 2, 1, 1), "a same-suit run (9♥ 8♥) moves together onto 10♠");
  ok(!R.canMove(g, 2, 0, 1), "10♥ 9♥ 8♥ can't go on 10♠");
  const m = R.move(g, 2, 1, 1).game;
  eq(m.cols[1].up.map(R.label), ["10♠", "9♥", "8♥"], "the run arrives in order");
  eq([m.score, m.moves], [499, 1], "a move costs a point");
  const mixed = G(["|10S 9H 8H", "|JD"]);
  ok(!R.canMove(mixed, 0, 0, 1), "10♠ 9♥ 8♥ isn't a run (two suits) — can't move as one");
  ok(R.canMove(mixed, 0, 1, 1) === false, "9♥ on J♦ isn't one higher");
  ok(!R.canMove(G(["|AS", "|AH"]), 0, 0, 1), "nothing goes on an Ace");
  throws(() => R.move(G(["|5S", "|9H"]), 0, 0, 1), "an illegal move throws");
  const f = R.move(G(["KD 3C|7S", "|8D"]), 0, 0, 1).game;
  eq([f.cols[0].down.length, f.cols[0].up.map(R.label)], [1, ["3♣"]], "the card left on top turns face up");
  eq(R.runStart(cs("2S KH QH JH")), 1, "the movable run starts at the K♥");
  eq(R.isRun(cs("9H 8H 7H"), 0) && !R.isRun(cs("9H 8S 7H"), 0), true, "runs are one suit, descending");
}

console.log("completing runs");
{
  const run = "KS QS JS 10S 9S 8S 7S 6S 5S 4S 3S 2S";
  const g = G(["4D|" + run, "|AS"]);
  const r = R.move(g, 1, 0, 0);
  eq([r.completed, r.game.done.length, r.game.cols[0].up.map(R.label), r.game.score], [1, 1, ["4♦"], 599], "K…A of one suit completes: +100, the card under turns up");
  const mix = G(["|KS QS JS 10S 9S 8S 7S 6S 5S 4S 3S 2H", "|AH"]);
  eq(R.move(mix, 1, 0, 0).completed, 0, "a K…A with mixed suits does NOT complete in the classic rules");
  const mix2 = G(["|KS QS JS 10S 9S 8S 7S 6S 5S 4S 3S 2H", "|AH"], "", { mixed: true });
  eq(R.move(mix2, 1, 0, 0).completed, 1, "…but does with the mixed-suits option");
  const deep = G(["|KH QH JH 10H 9H 8H 7H 6H 5H 4H 3H 2H AH"]);
  eq(R.completedAt(deep.cols[0], false), true, "13 cards K…A at the end are a completed run");
  const viaDeal = G(["|KS QS JS 10S 9S 8S 7S 6S 5S 4S 3S 2S", "|5H", "|5H", "|5H", "|5H", "|5H", "|5H", "|5H", "|5H", "|5H"], "AS 6D 6D 6D 6D 6D 6D 6D 6D 6D");
  const d = R.dealRow(viaDeal);
  eq([d.completed, d.game.done.length, d.game.score], [1, 1, 599], "a dealt card can complete a run");
  ok(R.isWon({ ...G(["|"]), done: new Array(8).fill([]) }), "8 runs win Spider");
  ok(R.isWon({ ...G(["|"], "", { variant: "spiderette" }), done: new Array(4).fill([]) }), "4 runs win Spiderette");
}

console.log("dealing");
{
  const full = G(["|5S", "|5S", "|5S", "|5S", "|5S", "|5S", "|5S", "|5S", "|5S", "|5S"], "AS 2S 3S 4S 5S 6S 7S 8S 9S 10S JS QS");
  const d = R.dealRow(full).game;
  eq([d.stock.length, d.cols.map((x) => x.up.length).join("")], [2, "2222222222"], "a deal puts one card on every column");
  eq(d.cols[0].up[1] !== undefined && R.rankOf(d.cols[0].up[1]), 1, "the first card of the stock goes on the first column");
  eq([d.score, d.moves], [499, 1], "a deal costs a point");
  const hole = G(["|5S", "|", "|5S", "|5S", "|5S", "|5S", "|5S", "|5S", "|5S", "|5S"], "AS 2S 3S 4S 5S 6S 7S 8S 9S 10S");
  ok(!R.canDeal(hole), "no dealing while a column is empty");
  eq(R.dealError(hole), "Fill every empty column before you deal", "…and the player is told why");
  ok(R.canDeal({ ...hole, rules: { ...hole.rules, emptyDeal: true } }), "the relaxed rule allows it");
  ok(!R.canDeal(G(["|5S"])), "nothing to deal from an empty stock");
  const ette = R.deal(rules({ variant: "spiderette", suits: 1 }), 3);
  let e = ette;
  for (let k = 0; k < 3; k++) e = R.dealRow(e).game;
  eq(e.stock.length, 3, "Spiderette: three deals of seven");
  e = R.dealRow(e).game;
  eq([e.stock.length, e.cols.map((x) => x.up.length)], [0, [5, 5, 5, 4, 4, 4, 4]], "…and the last three cards go on the first three columns");
}

console.log("undo and score");
{
  const g0 = G(["3C|9H", "|10S"]);
  const g1 = R.move(g0, 0, 0, 1).game;
  const u = R.afterUndo(g0, g1);
  eq([u.cols[0].up.map(R.label), u.cols[0].down.length, u.score, u.undos, u.moves], [["9♥"], 1, 499, 1, 2], "undo restores the position; it costs a point and counts as a move");
  const g2 = R.move(u, 0, 0, 1).game;
  const u2 = R.afterUndo(u, g2);
  eq(u2.score, 498, "each undo costs another point");
}

console.log("hints and highlighting");
{
  const g = G(["3C|9H", "|10S", "|10H", "|2D"]);
  const h = R.hint(g);
  eq([h.kind, h.move && h.move.to], ["move", 2], "the hint prefers the same-suit build (9♥ on 10♥)");
  ok(R.movable(g).has("0:0"), "movable cards are found");
  eq(R.bestTarget(g, 0, 0), 2, "a tap sends the card to the same-suit column");
  const stuck = G(["|2S", "|9H"], "AS 2S");
  eq(R.hint(stuck).kind, "deal", "nothing to move: the hint says deal");
  eq(R.hint(G(["|2S", "|9H"])).kind, "none", "no moves and no stock: no hint");
}

console.log("winnable deal transforms");
{
  for (const variant of ["spider", "spiderette"]) for (const suits of [1, 2, 4]) {
    const r = rules({ variant, suits });
    const base = R.deal(r, 1234);
    for (const v of [1, 7, 99]) {
      const t = L.transformDeal(base, v);
      const sizes = (g) => g.cols.map((x) => x.down.length + x.up.length);
      eq(sizes(t), sizes(base), `${variant} ${suits}: same column shape (variant ${v})`);
      eq(t.stock.length, base.stock.length, `${variant} ${suits}: same stock size`);
      eq(new Set([...t.stock, ...t.cols.flatMap((x) => [...x.down, ...x.up])].map((x) => x & 63)).size, new Set([...base.stock, ...base.cols.flatMap((x) => [...x.down, ...x.up])].map((x) => x & 63)).size, `${variant} ${suits}: same cards (as suit+rank)`);
    }
  }
}

console.log("the deal bank");
{
  const file = "public/games/silkweb-spider-solitaire/deals.json";
  if (!existsSync(file)) ok(false, "deals.json exists");
  else {
    const bank = JSON.parse(readFileSync(file, "utf8"));
    for (const [mode, list] of Object.entries(bank)) {
      if (mode.includes(":")) continue;
      const [variant, s] = mode.split("-");
      let good = 0, checked = 0;
      for (const d of list) {
        const g = R.deal(rules({ variant, suits: +s }), d.s);
        const steps = d.p ? S.decodeSteps(d.p) : null;
        checked++;
        if (steps && steps.length === d.n && S.verify(g, steps)) {
          good++;
          // a transformed copy wins with the transformed solution
          for (const v of [3, 17, 404]) if (!S.verify(L.transformDeal(g, v), L.transformSteps(g, v, steps))) ok(false, `${mode} seed ${d.s}: transform ${v} wins with the transformed solution`);
        }
      }
      eq(good, checked, `${mode}: all ${list.length} banked solutions replay to a win (and so do their transformed copies)`);
    }
  }
}

console.log("levels");
{
  const bank = existsSync("public/games/silkweb-spider-solitaire/deals.json") ? JSON.parse(readFileSync("public/games/silkweb-spider-solitaire/deals.json", "utf8")) : {};
  const names = new Set();
  let bad = 0;
  for (let n = 1; n <= 1200; n++) {
    const lv = L.levelOf(n, bank);
    names.add(lv.name);
    if (!lv.name || !lv.mission || !lv.rules) bad++;
  }
  eq(bad, 0, "1200 levels, each named with rules and a mission");
  ok(names.size > 1000, "level names barely repeat", `(${names.size})`);
  eq(L.levelOf(1, bank).rules.suits, 1, "level 1 is one suit");
  ok(L.levelOf(1500, bank).remix, "after 1200: endless remix levels");
}

console.log(`\n${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);
