// Skydart balance sweep: builds stages and lets the autopilot fly them as the player, start to finish (against the
// clock, the rivals, the storm, the dragon). It reports the result (win / fail and why), time, hearts left, crashes
// and what caused them, rings / gates / glints, your place and the clock left. skill < 1 makes the autopilot slower
// to read the course and sloppier (closer to a person); tries > 1 retries a lost stage with the game's own assist (as
// after failing it in the game).
//   node scripts/skydart_sweep.mjs [from=1] [to=from] [step=1] [skill=1] [tries=1]     (TYPE=race: only that stage type; PLANE=3: that plane)
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [from = 1, to = from, step = 1, skill = 1, tries = 1] = process.argv.slice(2).map(Number);
const src = join(import.meta.dirname, "..", "src", "skydart");
const dir = mkdtempSync(join(tmpdir(), "skydart-"));
for (const f of ["core", "worlds", "planes", "stages", "course", "flight"]) writeFileSync(join(dir, `${f}.ts`), readFileSync(join(src, `${f}.ts`), "utf8").replace(/from "\.\/(\w+)"/g, 'from "./$1.ts"'));
const { stageDef } = await import(pathToFileURL(join(dir, "stages.ts")).href);
const { Flight } = await import(pathToFileURL(join(dir, "flight.ts")).href);

let wins = 0, total = 0, firsts = 0;
for (let n = from; n <= to; n += step) {
  const def = stageDef(n);
  if (process.env.TYPE && def.type !== process.env.TYPE) continue;
  total++;
  let line = "", won = false;
  for (let k = 0; k < tries && !won; k++) {
    const f = new Flight(def, { assist: k * 0.34, plane: Number(process.env.PLANE ?? 0) });
    f.auto = true; f.autoSkill = skill; f.active = true;
    const why = {};
    let steps = 0;
    while (!f.over && steps < 60 * 400) {
      f.step(1 / 60); steps++;
      for (const e of f.events) if (e.t === "crash") why[e.k || "?"] = (why[e.k || "?"] ?? 0) + 1;
      f.events.length = 0;
    }
    won = f.over === "win";
    if (won && k === 0) firsts++;
    const me = f.me;
    const extra = def.type === "race" ? ` P${me.place}/${def.goal}` : def.type === "rings" ? ` rings=${f.rings}/${f.ringGoal}of${f.c.rings.length}` : def.type === "glints" ? ` glints=${f.glints}/${def.goal}of${f.c.glints}`
      : def.type === "slalom" ? ` gates=${f.gates}/${f.c.gates.length}` : def.type === "boss" ? ` dragon=${f.dragon.hp}/${f.dragon.max} runes=${f.runes.length}` : def.type === "storm" ? ` storm=${Math.round(me.s - f.storm.s)}m` : "";
    line = `#${n} ${def.type.padEnd(6)} d=${def.d.toFixed(2)} len=${def.len} v0=${def.v0} ${(f.over ?? "timeout").toUpperCase()} t=${f.time.toFixed(0)}s${def.timed ? ` clock=${f.clock.toFixed(0)}/${f.c.time}` : ""} hearts=${me.hearts} crash=${f.crashes} near=${f.nears} glint=${f.glints}${extra} ${f.failWhy ? "| " + f.failWhy : ""} ${JSON.stringify(why)} try=${k + 1}`;
  }
  if (won) wins++;
  console.log(line);
}
console.log(`wins ${wins}/${total} (first try ${firsts})`);
