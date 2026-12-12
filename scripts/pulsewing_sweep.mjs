// Pulsewing GP balance sweep: builds stages and lets the bot fly them as the player, start to finish, against the real
// rivals (and the Titan, the meltdown, the clock). It reports the result (win / fail and why), your place, crashes and
// their causes, the race time and the closest gap. skill < 1 makes the bot slower to read the track (closer to a
// person); tries > 1 retries a lost stage with the game's own assist (as after failing it in the game).
//   node scripts/pulsewing_sweep.mjs [from=1] [to=from] [step=1] [skill=1] [tries=1]     (TYPE=titan: only that stage type)
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const from = Number(process.argv[2] ?? 1), to = Number(process.argv[3] ?? from), step = Number(process.argv[4] ?? 1), skill = Number(process.argv[5] ?? 1), tries = Number(process.argv[6] ?? 1);
const src = join(import.meta.dirname, "..", "src", "pulsewing");
const dir = mkdtempSync(join(tmpdir(), "pulsewing-"));
for (const f of ["core", "worlds", "stages", "track", "race"]) writeFileSync(join(dir, `${f}.ts`), readFileSync(join(src, `${f}.ts`), "utf8").replace(/from "\.\/(\w+)"/g, 'from "./$1.ts"'));
const { stageDef } = await import(pathToFileURL(join(dir, "stages.ts")).href);
const { Race } = await import(pathToFileURL(join(dir, "race.ts")).href);

let wins = 0, total = 0;
for (let n = from; n <= to; n += step) {
  const def = stageDef(n);
  if (process.env.TYPE && def.type !== process.env.TYPE) continue;
  total++;
  let line = "", won = false;
  for (let k = 0; k < tries && !won; k++) {
    const race = new Race(def, { assist: k * 0.34 });
    race.auto = true; race.autoSkill = skill; race.active = true;
    const why = {};
    let steps = 0;
    while (!race.over && steps < 60 * 600) {
      race.step(1 / 60); steps++;
      for (const e of race.events) if (e.t === "crash" && e.r.me) why[e.why] = (why[e.why] ?? 0) + 1;
      race.events.length = 0;
    }
    const m = race.me;
    won = race.over === "win";
    let gap = 1e9; for (const o of race.riders) if (o !== m && !o.out) gap = Math.min(gap, Math.abs(o.s - m.s));
    const extra = def.type === "rings" ? ` score=${m.score}/${race.target}` : def.type === "titan" ? ` titanHp=${race.boss.hp}/${race.boss.max}` : def.type === "rush" ? ` clock=${race.clock.toFixed(1)}s` : def.type === "melt" ? ` wave=${Math.round(m.s - race.wave)}m` : "";
    line = `stage ${n} ${def.type.padEnd(8)} d=${def.d.toFixed(2)} ${Math.round(def.vTop * 3.6)}km/h ${(race.over ?? "timeout").toUpperCase()}${race.failWhy ? ` (${race.failWhy})` : ""} P${m.place || race.place} t=${(steps / 60).toFixed(0)}s hull=${race.hull} crashes=${m.crashes} ${JSON.stringify(why)} perfects=${m.perfects} knocks=${m.knocks} gap=${gap === 1e9 ? "-" : Math.round(gap) + "m"}${extra} try=${k + 1}`;
  }
  if (won) wins++;
  console.log(line);
}
console.log(`wins ${wins}/${total}`);
