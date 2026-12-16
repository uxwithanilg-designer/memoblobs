// Coilfeast balance sweep: builds stages and lets your snake's autopilot play them with the game's own rules (the
// same steering and boost a player has). A death costs a heart and respawns you 1.7 s later, as in the game; no hearts
// left, or a lost match clock, is a loss. It reports the result, the time, hearts left and the progress made.
// skill < 1 makes the autopilot react later and steer sloppier (closer to a person); tries > 1 retries a lost stage
// with the game's own assist (as after failing it in the game).
//   node scripts/coil_sweep.mjs [from=1] [to=from] [step=1] [skill=1] [tries=1]     (KIND=royale: only that kind, V=1: every line)
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [from = 1, to = from, step = 1, skill = 1, tries = 1] = process.argv.slice(2).map(Number);
const src = join(import.meta.dirname, "..", "src", "coil");
const dir = mkdtempSync(join(tmpdir(), "coil-"));
for (const f of ["rng", "worlds", "skins", "stages", "world", "ai"]) writeFileSync(join(dir, `${f}.ts`), readFileSync(join(src, `${f}.ts`), "utf8").replace(/from "\.\/(\w+)"/g, 'from "./$1.ts"'));
const { stageDef } = await import(pathToFileURL(join(dir, "stages.ts")).href);
const { World } = await import(pathToFileURL(join(dir, "world.ts")).href);

const LIMIT = 420; // seconds of game time before we call it a timeout
const assistFor = (k) => (k >= 5 ? 1.2 : Math.min(1, Math.max(0, (k - 1) * 0.34)));
let wins = 0, total = 0, firsts = 0, timeouts = 0;
const byKind = {}, byBand = {};
for (let n = from; n <= to; n += step) {
  const def = stageDef(n);
  if (process.env.KIND && def.kind !== process.env.KIND) continue;
  total++;
  let line = "", won = false, out = "";
  let tt = 0;
  for (let k = 0; k < tries && !won; k++) {
    const t0 = Date.now();
    const w = new World(def, 0, { salt: k, assist: assistFor(k), hearts: 3 });
    w.auto = true; w.autoSkill = skill;
    let deadT = -1, deaths = 0;
    const causes = {};
    out = "timeout";
    while (w.t < LIMIT) {
      w.step(1 / 60, { ang: null, boost: false });
      for (const e of w.events) if (e.t === "dead") { deadT = 0; deaths++; causes[e.cause] = (causes[e.cause] ?? 0) + 1; }
      w.events.length = 0;
      if (w.done) { out = "win"; break; }
      if (w.failed) { out = "timeup"; break; }
      if (deadT >= 0) { deadT += 1 / 60; if (deadT > 1.7) { deadT = -1; if (w.respawnPlayer() === "restart") { out = "hearts"; break; } } }
    }
    won = out === "win";
    if (won && k === 0) firsts++;
    tt = w.t;
    const prog = def.kind === "arena" ? `rank=${w.rank}/${w.target}` : def.kind === "team" ? `blue=${Math.round(w.teamLen[1])} red=${Math.round(w.teamLen[2])}` : def.kind === "royale" ? `left=${w.progress}/${w.target}` : `prog=${Math.floor(w.progress)}/${w.target}`;
    line = `#${n} ${def.kind.padEnd(8)} d=${def.d.toFixed(2)} R=${def.arena} rivals=${def.rivals} ${out.toUpperCase()} t=${w.t.toFixed(0)}s hearts=${w.hearts} deaths=${deaths} ${JSON.stringify(causes)} ${prog} try=${k + 1} (${Date.now() - t0}ms)`;
  }
  if (won) wins++;
  if (out === "timeout") timeouts++;
  const band = Math.floor((n - 1) / 250);
  for (const [m, key] of [[byKind, def.kind], [byBand, band]]) {
    const e = (m[key] ??= { n: 0, w: 0, t: 0, to: 0, f: 0 });
    e.n++; if (won) { e.w++; e.t += tt; } if (out === "timeout") e.to++;
  }
  if (process.env.V || !won) console.log(line);
}
console.log(`wins ${wins}/${total} (first try ${firsts}) timeouts ${timeouts}`);
for (const [k, e] of Object.entries(byKind)) console.log(`  ${k.padEnd(9)} ${e.w}/${e.n} avg ${(e.t / Math.max(1, e.w)).toFixed(0)}s timeouts ${e.to}`);
for (const [k, e] of Object.entries(byBand)) console.log(`  ${String(Number(k) * 250 + 1).padStart(5)}+ ${e.w}/${e.n} avg ${(e.t / Math.max(1, e.w)).toFixed(0)}s timeouts ${e.to}`);
