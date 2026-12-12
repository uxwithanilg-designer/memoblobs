// Codefall Racer balance sweep: builds stages and lets the bot ride them as the player, start to finish, against the
// real rivals. It reports the result (win / fail and why), your place, crashes and their causes, how far OVERCLOCK
// and the shards went, and the race time. skill < 1 makes the bot slower to read the road (closer to a person).
//   node scripts/codefall_sweep.mjs [from=1] [to=from] [step=1] [skill=1] [tries=1]     (TYPE=pursuit: only that stage type)
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const from = Number(process.argv[2] ?? 1), to = Number(process.argv[3] ?? from), step = Number(process.argv[4] ?? 1), skill = Number(process.argv[5] ?? 1), tries = Number(process.argv[6] ?? 1);
const src = join(import.meta.dirname, "..", "src", "codefall");
const dir = mkdtempSync(join(tmpdir(), "codefall-"));
for (const f of ["core", "worlds", "stages", "track", "race"]) writeFileSync(join(dir, `${f}.ts`), readFileSync(join(src, `${f}.ts`), "utf8").replace(/from "\.\/(\w+)"/g, 'from "./$1.ts"'));
const { stageDef } = await import(pathToFileURL(join(dir, "stages.ts")).href);
const { Race } = await import(pathToFileURL(join(dir, "race.ts")).href);

let wins = 0, total = 0;
for (let n = from; n <= to; n += step) {
  const def = stageDef(n);
  if (process.env.TYPE && def.type !== process.env.TYPE) continue;
  let res = "", line = "";
  for (let k = 0; k < tries; k++) {
    const t0 = Date.now();
    const race = new Race(def, { assist: k });
    race.auto = true; race.autoSkill = skill; race.active = true;
    let steps = 0;
    const why = {}, m0 = race.me;
    while (!race.over && steps < 60 * 60 * 12) {
      race.step(1 / 60); steps++;
      for (const e of race.events) if (e.t === "crash" && e.r.me) {
        // WHERE=1: also say which piece of road (set) each crash was in
        const pc = process.env.WHERE ? race.T.pieces.find((p) => m0.s >= p.s0 && m0.s < p.s1) : null;
        const key = pc ? `${e.why}@${pc.set}` : e.why;
        why[key] = (why[key] || 0) + 1;
      }
      race.events.length = 0;
    }
    const m = race.me;
    res = race.over ?? "timeout";
    const extra = def.type === "gates" ? ` clock=${race.clock.toFixed(1)}s gates=${race.gateI}/${race.T.gates.length}` : def.type === "heist" ? ` shards=${m.bits}/${race.target} of ${race.T.bits}` : def.type === "boss" ? ` bossHp=${race.boss.hp}/${race.boss.max}` : def.type === "collapse" ? ` wave=${Math.round(m.s - race.wave)}m` : "";
    // how close the race was: the nearest rival's gap (m) when you finished, + = behind you
    const riv = race.riders.filter((q) => !q.me && !q.out);
    const gap = riv.length ? Math.round(m.s - Math.max(...riv.map((q) => q.s))) : 0;
    const hl = ` hearts=${race.hearts} gap=${gap}m`;
    line = `stage ${n} ${def.type.padEnd(8)} d=${def.d.toFixed(2)} ${Math.round(def.vTop * 3.6)}km/h len=${(race.T.len / 1000).toFixed(1)}km riders=${def.riders} goal=${def.goal}  ${res.toUpperCase()}${race.failWhy ? ` (${race.failWhy})` : ""} place=${race.place} t=${(race.time / 60).toFixed(2)}min crashes=${m.crashes} ${JSON.stringify(why)} takedowns=${m.takedowns}${hl}${extra} try=${k + 1} (${Date.now() - t0}ms)`;
    if (res === "win") break;
  }
  total++; if (res === "win") wins++;
  console.log(line);
}
console.log(`wins ${wins}/${total}`);
