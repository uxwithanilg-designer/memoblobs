// Rustbowl Derby balance sweep: builds stages and lets the bot drive them as the player, start to finish, against the real
// rivals (and the Juggernaut, the hazards, the clock). It reports the result (win / fail and why), time, health left,
// takedowns, hits and the hazards that hurt you. skill < 1 makes the bot slower and sloppier (closer to a person);
// tries > 1 retries a lost stage with the game's own assist (as after failing it in the game).
//   node scripts/rustbowl_sweep.mjs [from=1] [to=from] [step=1] [skill=1] [tries=1]     (TYPE=derby: only that stage type; CAR=3: that garage car)
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [from = 1, to = from, step = 1, skill = 1, tries = 1] = process.argv.slice(2);
const src = join(import.meta.dirname, "..", "src", "rustbowl");
const dir = mkdtempSync(join(tmpdir(), "rustbowl-"));
for (const f of ["core", "worlds", "cars", "stages", "arena", "derby"]) { const p = join(src, `${f}.ts`); if (existsSync(p)) writeFileSync(join(dir, `${f}.ts`), readFileSync(p, "utf8").replace(/from "\.\/(\w+)"/g, 'from "./$1.ts"')); }
const M = { ...(await import(pathToFileURL(join(dir, "stages.ts")).href)), ...(await import(pathToFileURL(join(dir, "derby.ts")).href)) };

let wins = 0, total = 0;
for (let n = +from; n <= +to; n += +step) {
  const def = M.stageDef(n);
  if (process.env.TYPE && def.type !== process.env.TYPE) continue;
  total++;
  let line = "", won = false;
  for (let k = 0; k < +tries && !won; k++) {
    const m = new M.Match(def, { assist: k * 0.34, car: +(process.env.CAR ?? 0) });
    m.auto = true; m.autoSkill = +skill; m.active = true;
    const why = {}; let steps = 0, hits = 0;
    while (!m.over && steps < 60 * 400) {
      m.step(1 / 60); steps++;
      for (const e of m.events) { if (e.t === "haz" && e.c.me) why[e.k] = (why[e.k] ?? 0) + 1; if (e.t === "hit" && (e.a.me || e.b.me)) hits++; }
      m.events.length = 0;
    }
    won = m.over === "win";
    const me = m.me;
    const extra = def.type === "race" ? ` P${me.place}/${def.goal}` : def.type === "hunt" ? ` wrecks=${me.takedowns}/${def.goal} clock=${m.clock.toFixed(0)}` : def.type === "crown" ? ` crown=${me.crown.toFixed(0)}/${def.goal} best=${Math.max(...m.cars.filter(c=>!c.me).map(c=>c.crown)).toFixed(0)}` : def.type === "boss" ? ` boss=${Math.round(m.boss.hp)}/${m.boss.max}` : def.type === "survive" ? ` clock=${m.clock.toFixed(0)}` : "";
    line = `#${n} ${def.type.padEnd(7)} d=${def.d.toFixed(2)} ${def.shape.padEnd(7)} R=${def.size} riv=${def.rivals} ${(m.over ?? "timeout").toUpperCase()} t=${(steps / 60).toFixed(0)}s hp=${Math.round(me.hp)}/${me.max} td=${me.takedowns} hits=${hits} left=${m.rivalsLeft}${extra} ${m.failWhy ? "| " + m.failWhy : ""} ${JSON.stringify(why)} try=${k + 1}`;
  }
  if (won) wins++;
  console.log(line);
}
console.log(`wins ${wins}/${total}`);
