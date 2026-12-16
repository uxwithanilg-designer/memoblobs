// Lanternlost balance sweep: builds stages and lets the autopilot play them as the player, start to finish
// (exploring cell by cell, collecting, running and hiding from what hunts it, using flares, dodging hazards). It
// reports the result (escaped / out of hearts / timeout), time, hearts left, how often it was caught, seen and hurt,
// and what was left to do. skill < 1 makes the autopilot slower to react and sloppier (closer to a person); tries > 1
// retries a lost stage with the game's own assist (as after failing it in the game).
//   node scripts/lantern_sweep.mjs [from=1] [to=from] [step=1] [skill=1] [tries=1]     (TYPE=keys: only that stage type)
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [from = 1, to = from, step = 1, skill = 1, tries = 1] = process.argv.slice(2).map(Number);
const src = join(import.meta.dirname, "..", "src", "lantern");
const dir = mkdtempSync(join(tmpdir(), "lantern-"));
for (const f of ["core", "worlds", "stages", "path", "level", "sim"]) writeFileSync(join(dir, `${f}.ts`), readFileSync(join(src, `${f}.ts`), "utf8").replace(/from "\.\/(\w+)"/g, 'from "./$1.ts"'));
const { stageDef } = await import(pathToFileURL(join(dir, "stages.ts")).href);
const { Sim } = await import(pathToFileURL(join(dir, "sim.ts")).href);

let wins = 0, total = 0, firsts = 0, tsum = 0;
for (let n = from; n <= to; n += step) {
  const def = stageDef(n);
  if (process.env.TYPE && def.type !== process.env.TYPE) continue;
  total++;
  let line = "", won = false;
  for (let k = 0; k < tries && !won; k++) {
    const t0 = Date.now();
    const s = new Sim(def, { hearts: 3, assist: k * 0.34 });
    s.auto = true; s.autoSkill = skill;
    let steps = 0, escT = 0;
    while (!s.over && steps < 60 * 600) {
      s.step(1 / 60); steps++;
      if (s.escaping) { escT += 1 / 60; if (escT > 1.0) s.win(); }
      s.events.length = 0;
    }
    won = s.over === "win";
    if (won && k === 0) firsts++;
    if (won) tsum += s.time;
    const pr = s.progress();
    line = `#${n} ${def.type.padEnd(8)} d=${def.d.toFixed(2)} ${s.W}x${s.H} ${def.mons.map((x) => x.kind + (x.count > 1 ? "x" + x.count : "")).join("+")} ${(s.over ?? "timeout").toUpperCase()} t=${s.time.toFixed(0)}s hearts=${s.p.hearts} caught=${s.catches} seen=${s.seenCount} hurt=${s.hurts} hid=${s.hidesUsed} flares=${s.flaresUsed} task=${pr.got}/${pr.need} open=${s.open ? "y" : "n"} ${s.failWhy ? "| " + s.failWhy : ""} try=${k + 1} (${Date.now() - t0}ms)`;
  }
  if (won) wins++;
  console.log(line);
}
console.log(`wins ${wins}/${total} (first try ${firsts}) avg time ${wins ? (tsum / wins).toFixed(0) : "-"}s`);
