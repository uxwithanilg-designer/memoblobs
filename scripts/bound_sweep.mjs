// Blockbound balance sweep: builds stages and lets Kubo's autopilot play them start to finish with the game's own
// physics (the same moves a player has: the stick, jump, bonk and build). It reports the result, the time, hearts
// left, falls and hits, and the progress made when it lost or ran out of time.
// skill < 1 makes the autopilot hesitate and land sloppier (closer to a person); tries > 1 retries a lost stage with
// the game's own assist (as after failing it in the game).
//   node scripts/bound_sweep.mjs [from=1] [to=from] [step=1] [skill=1] [tries=1]     (TYPE=race: only that stage type, V=1: every line)
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [from = 1, to = from, step = 1, skill = 1, tries = 1] = process.argv.slice(2).map(Number);
const src = join(import.meta.dirname, "..", "src", "bound");
const dir = mkdtempSync(join(tmpdir(), "bound-"));
for (const f of ["core", "worlds", "physics", "stages", "course", "bot", "sim"]) writeFileSync(join(dir, `${f}.ts`), readFileSync(join(src, `${f}.ts`), "utf8").replace(/from "\.\/(\w+)"/g, 'from "./$1.ts"'));
const { stageDef } = await import(pathToFileURL(join(dir, "stages.ts")).href);
const { Sim } = await import(pathToFileURL(join(dir, "sim.ts")).href);

const LIMIT = 600; // seconds of game time before we call it a timeout
let wins = 0, total = 0, firsts = 0, timeouts = 0;
const byType = {}, byBand = {};
for (let n = from; n <= to; n += step) {
  const def = stageDef(n);
  if (process.env.TYPE && def.type !== process.env.TYPE) continue;
  total++;
  let line = "", won = false, out = "";
  let tt = 0;
  for (let k = 0; k < tries && !won; k++) {
    const t0 = Date.now();
    const s = new Sim(def, { hearts: 3, assist: Math.min(1, k * 0.34) });
    s.auto = true; s.autoSkill = skill;
    while (!s.over && s.t < LIMIT) { s.step(); s.events.length = 0; }
    out = s.over ?? "timeout";
    won = out === "win";
    if (won && k === 0) firsts++;
    tt = s.t;
    const pr = s.progress();
    line = `#${n} ${def.type.padEnd(6)} d=${def.d.toFixed(2)} plats=${s.c.plats.filter((p) => !p.deco).length} ${out.toUpperCase()} t=${s.t.toFixed(0)}s hearts=${s.hearts} falls=${s.falls} hits=${s.hurts} prog=${pr.got}/${pr.need}${def.type === "race" ? ` place=${s.racePlace()}/${def.place}` : ""} ${s.failWhy ? "| " + s.failWhy : ""} try=${k + 1} (${Date.now() - t0}ms)`;
  }
  if (won) wins++;
  if (out === "timeout") timeouts++;
  const band = Math.floor((n - 1) / 100);
  for (const [m, key] of [[byType, def.type], [byBand, band]]) {
    const e = (m[key] ??= { n: 0, w: 0, t: 0, to: 0 });
    e.n++; if (won) { e.w++; e.t += tt; } if (out === "timeout") e.to++;
  }
  if (process.env.V || !won) console.log(line);
}
console.log(`wins ${wins}/${total} (first try ${firsts}) timeouts ${timeouts}`);
for (const [k, e] of Object.entries(byType)) console.log(`  ${k.padEnd(7)} ${e.w}/${e.n} avg ${(e.t / Math.max(1, e.w)).toFixed(0)}s timeouts ${e.to}`);
for (const [k, e] of Object.entries(byBand)) console.log(`  ${String(Number(k) * 100 + 1).padStart(5)}+ ${e.w}/${e.n} avg ${(e.t / Math.max(1, e.w)).toFixed(0)}s timeouts ${e.to}`);
