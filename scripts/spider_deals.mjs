// Silkweb Spider Solitaire: the bank of proven-winnable deals (public/games/silkweb-spider-solitaire/deals.json).
// For each mode it deals seed after seed, runs the solver (src/spider/solver.ts) and keeps every deal it solves, with
// the solution's length (levels use it for move targets). Every solution is replayed and checked before it's kept.
// The game turns each base deal into many different-looking deals that are just as winnable (columns of the same
// height swapped together with their stock cards, suits renamed), so a few dozen per mode are plenty.
//   node scripts/spider_deals.mjs [mode=spider-1,spider-2,spider-4,spiderette-1,spiderette-2,spiderette-4] [minutes per mode]
// It adds to the existing file, so it can be run again to grow the bank.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const tmp = mkdtempSync(join(tmpdir(), "spd-"));
for (const m of ["rules", "solver"]) {
  const js = ts.transpileModule(readFileSync(`src/spider/${m}.ts`, "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
    .replace(/from "\.\/([\w-]+)"/g, 'from "./$1.mjs"');
  writeFileSync(join(tmp, `${m}.mjs`), js);
}
const R = await import(pathToFileURL(join(tmp, "rules.mjs")).href), S = await import(pathToFileURL(join(tmp, "solver.mjs")).href);
rmSync(tmp, { recursive: true, force: true });

const OUT = "public/games/silkweb-spider-solitaire/deals.json";
const WANT = { "spider-1": 48, "spider-2": 48, "spider-4": 40, "spiderette-1": 30, "spiderette-2": 30, "spiderette-4": 24 };
// the solver settings tried in turn for each deal (cheap first)
const TRIES = {
  1: [[{ cost: 0 }, 40000], [{ cost: 1.5 }, 120000]],
  2: [[{ cost: 1.5 }, 60000], [{ cost: 0 }, 60000], [{ cost: 1, run: 1.2, same: 6 }, 200000]],
  4: [[{ cost: 1.5 }, 120000], [{ cost: 1, run: 1.2, same: 6 }, 300000], [{ cost: 0, stock: 12 }, 300000]],
};
const BASE_W = { ...S.W };
const modes = (process.argv[2] ?? Object.keys(WANT).join(",")).split(",");
const minutes = Number(process.argv[3] ?? 20);
const bank = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : {};
// several runs can grow different modes at once: each save merges this run's modes into the file as it is now
const save = () => {
  const now = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : {};
  for (const m of modes) { if (bank[m]) now[m] = bank[m]; if (bank[`${m}:next`]) now[`${m}:next`] = bank[`${m}:next`]; }
  writeFileSync(OUT, JSON.stringify(now));
};

for (const mode of modes) {
  const [variant, suitsS] = mode.split("-");
  const suits = Number(suitsS);
  const list = (bank[mode] ??= []);
  const tried = new Set(list.map((d) => d.s));
  const end = Date.now() + minutes * 60000;
  let seed = bank[`${mode}:next`] ?? 1000;
  let attempts = 0;
  // back-fill: older entries without their solution get solved again (or dropped)
  for (let k = list.length - 1; k >= 0; k--) {
    if (list[k].p) continue;
    const g = R.deal({ ...R.DEFAULT_RULES, variant, suits }, list[k].s);
    let sol = null;
    for (const [w, limit] of TRIES[suits]) { Object.assign(S.W, BASE_W, w); sol = S.solve(g, limit); if (sol) break; }
    Object.assign(S.W, BASE_W);
    if (sol && S.verify(g, sol.steps)) list[k] = { s: list[k].s, n: sol.steps.length, p: S.encodeSteps(sol.steps) };
    else list.splice(k, 1);
  }
  save();
  while (list.length < WANT[mode] && Date.now() < end) {
    seed++; attempts++;
    if (tried.has(seed)) continue;
    const g = R.deal({ ...R.DEFAULT_RULES, variant, suits }, seed);
    let sol = null;
    for (const [w, limit] of TRIES[suits]) {
      Object.assign(S.W, BASE_W, w);
      sol = S.solve(g, limit);
      if (sol) break;
    }
    Object.assign(S.W, BASE_W);
    if (sol && S.verify(g, sol.steps)) {
      list.push({ s: seed, n: sol.steps.length, p: S.encodeSteps(sol.steps) });
      process.stdout.write(`${mode}: ${list.length}/${WANT[mode]} (seed ${seed}, ${sol.steps.length} moves, ${attempts} tried)\n`);
      save();
    }
    bank[`${mode}:next`] = seed;
  }
  save();
  console.log(`${mode}: ${list.length} winnable deals after ${attempts} tries`);
}
