// Orbit Up balance sweep: builds stages and lets the autopilot play them start to finish, mortal: a fall or a lost
// heart is counted and the bot goes back to the ring (or, out of hearts, to the guardian gate) like a player would.
// skill < 1 makes it slower to react and sometimes pick a worse lane (closer to a person).
//   node scripts/orbit_sweep.mjs [from=1] [to=from] [step=1] [skill=1]
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const from = Number(process.argv[2] ?? 1), to = Number(process.argv[3] ?? from), step = Number(process.argv[4] ?? 1), skill = Number(process.argv[5] ?? 1);
const src = join(import.meta.dirname, "..", "src", "orbit");
const dir = mkdtempSync(join(tmpdir(), "orbit-"));
for (const f of ["core", "galaxies", "stages", "level", "world"]) writeFileSync(join(dir, `${f}.ts`), readFileSync(join(src, `${f}.ts`), "utf8").replace(/from "\.\/(\w+)"/g, 'from "./$1.ts"'));
const { stageDef } = await import(pathToFileURL(join(dir, "stages.ts")).href);
const { World } = await import(pathToFileURL(join(dir, "world.ts")).href);

for (let n = from; n <= to; n += step) {
  const t0 = Date.now();
  const def = stageDef(n);
  const w = new World(def);
  w.auto = true; w.active = true; w.setSkill(skill, n);
  const fails = {}; let failN = 0, steps = 0, bumps = 0, outs = 0, heartsGot = 0, vmax = 0;
  const kinds = w.L.sectors.map((s) => s.kind[0] + s.kind[1]).join(" ");
  const guards = [];
  while (!w.done && steps < 60 * 60 * 40) {
    w.step(1 / 60); steps++;
    for (const e of w.events) {
      if (e.t === "fail") { failN++; if (e.out) outs++; const k = e.out ? "OUT" : e.why.split(" ").slice(0, 3).join(" ") + (e.why.includes("bigger") ? " guard" : ""); fails[k] = (fails[k] || 0) + 1; if (failN > 80) break; w.respawn(); w.active = true; }
      if (e.t === "bump" && !e.shield) bumps++;
      if (e.t === "heart" && !e.full) heartsGot++;
      if (e.t === "guardian") guards.push(`${w.level}/${e.o.L}`);
    }
    w.events.length = 0;
    vmax = Math.max(vmax, w.v);
    if (failN > 80) break;
  }
  const sec = steps / 60;
  const hearts = w.L.objs.filter((o) => o.k === "heart").length;
  console.log(`stage ${n} d=${def.d.toFixed(2)} v=${Math.round(def.speed * 3.6)}->${Math.round(def.top * 3.6)}km/h sectors=${def.sectors} len=${(w.L.len / 1000).toFixed(1)}km  time=${(sec / 60).toFixed(1)}min  level=${w.level} endE=${Math.round(w.L.endE)} tower=${w.towerRow}/10 fails=${failN} outs=${outs} ${JSON.stringify(fails)} hits=${bumps} hearts+${heartsGot}/${hearts} gulps=${w.gulps} guards=[${guards.join(" ")}] objs=${w.L.objs.length} (${Date.now() - t0}ms)`);
  console.log(`   ${kinds}`);
}
