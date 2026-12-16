// Flarepoint Heroes balance sweep: builds stages and lets the autopilot play you through each match with the game's
// own rules (the same stick, aim, trigger, powers and cards a player has), against the stage's rivals and with its
// team-mates. Reports the result, the clock, your takedowns and knockouts, the score and the cart or Warden. Every
// match ends on its own clock, so a "stall" here means a match where nobody got anywhere for a long time.
// skill is the autopilot's sharpness (0..1, a person on a phone with aim help is about 0.45-0.6); tries > 1 retries a
// lost stage with the game's own assist (as after failing it in the game).
//   node scripts/flare_sweep.mjs [from=1] [to=from] [step=1] [skill=0.5] [tries=1]     (MODE=point: only that type, V=1: every line)
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [from = 1, to = from, step = 1, skill = 0.5, tries = 1] = process.argv.slice(2).map(Number);
const src = join(import.meta.dirname, "..", "src", "flare");
const dir = mkdtempSync(join(tmpdir(), "flare-"));
for (const f of ["core", "arenas", "gear", "stages", "map", "sim", "bots"]) writeFileSync(join(dir, `${f}.ts`), readFileSync(join(src, `${f}.ts`), "utf8").replace(/from "\.\/(\w+)"/g, 'from "./$1.ts"'));
const { stageDef } = await import(pathToFileURL(join(dir, "stages.ts")).href);
const { Sim } = await import(pathToFileURL(join(dir, "sim.ts")).href);
const HEROES = ["brix", "sora", "rook", "nova"], GUNS = ["ranger", "hornet", "striker", "thunder", "longshot", "brute"];

let wins = 0, total = 0, firsts = 0, stalls = 0, broken = 0;
const byMode = {}, byBand = {};
for (let n = from; n <= to; n += step) {
  const def = stageDef(n);
  if (process.env.MODE && def.mode !== process.env.MODE) continue;
  total++;
  let line = "", won = false, tt = 0, stalled = false;
  for (let k = 0; k < tries && !won; k++) {
    const t0 = Date.now();
    const hero = HEROES[n % 4];
    const unlocked = GUNS.filter((g) => ({ ranger: 0, hornet: 3, striker: 5, thunder: 8, longshot: 12, brute: 16 })[g] <= n);
    const gun = unlocked[(n * 7) % unlocked.length];
    const s = new Sim(def, { hero, skin: hero, gun, assist: Math.min(1, k * 0.34), auto: true });
    s.me.brain.skill = skill;
    let lastEvent = 0, longest = 0;
    while (!s.over && s.t < def.time + 200) {
      s.step();
      for (const e of s.events) if (e.k === "ko" || e.k === "relic_bank" || e.k === "boss_hit" || e.k === "checkpoint") { longest = Math.max(longest, s.t - lastEvent); lastEvent = s.t; }
      s.events.length = 0;
    }
    longest = Math.max(longest, s.t - lastEvent);
    if (!s.over) broken++;
    won = !!s.over?.win;
    if (won && k === 0) firsts++;
    stalled = longest > 45;
    tt = s.t;
    const me = s.me;
    const extra = def.mode === "cart" || def.mode === "hold" ? ` cart=${(s.cartK * 100).toFixed(0)}%` : def.mode === "boss" ? ` warden=${Math.round(s.boss.hp)}/${s.boss.maxHp}` : def.mode === "ffa" || def.mode === "ladder" ? ` place=${s.placeOf(me)}/${def.place}${def.mode === "ladder" ? ` rung=${me.rung}` : ""}` : ` score=${s.score.map((v) => Math.floor(v)).join(":")}/${def.target}`;
    line = `#${n} ${def.mode.padEnd(6)} ${def.us}v${def.them} sk=${def.skill.toFixed(2)} ${hero}/${gun} ${s.over ? (won ? "WIN " : "LOSE") + " " + s.over.why : "NO END"} t=${s.t.toFixed(0)}s k${me.kills}/d${me.deaths}${extra}${def.mutators.length ? " [" + def.mutators.join(",") + "]" : ""}${stalled ? ` STALL ${longest.toFixed(0)}s` : ""} try=${k + 1} (${Date.now() - t0}ms)`;
  }
  if (won) wins++;
  if (stalled) stalls++;
  const band = Math.floor((n - 1) / 100);
  for (const [m, key] of [[byMode, def.mode], [byBand, band]]) {
    const e = (m[key] ??= { n: 0, w: 0, t: 0 });
    e.n++; e.t += tt; if (won) e.w++;
  }
  if (process.env.V || !won || stalled) console.log(line);
}
console.log(`wins ${wins}/${total} (first try ${firsts}) stalls ${stalls} no-end ${broken}`);
for (const [k, e] of Object.entries(byMode)) console.log(`  ${k.padEnd(7)} ${e.w}/${e.n} avg ${(e.t / e.n).toFixed(0)}s`);
for (const [k, e] of Object.entries(byBand)) console.log(`  ${String(Number(k) * 100 + 1).padStart(5)}+ ${e.w}/${e.n} (${((e.w / e.n) * 100).toFixed(0)}%) avg ${(e.t / e.n).toFixed(0)}s`);
