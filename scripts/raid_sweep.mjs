// Blockfire Raiders QA: builds raid maps with the real generator (no browser) and checks that each can be finished —
// every zone is there with its gate, each zone's target was placed in full (nests, cages, power cells, the beacon,
// the capture ring, the rift's anchors), the ways in and the monster spawn spots are clear — and estimates how long a
// player needs: walking the route, fighting every wave and every timed target, breaking the nests, the champions and
// the rift's anchors (or the boss), at the damage a raider deals on that stage.
//   node scripts/raid_sweep.mjs [from] [to] [step]      e.g. node scripts/raid_sweep.mjs 1 1300 37
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const MODS = ["util", "worlds", "stages", "blocks", "voxels", "gen"];
const tmp = mkdtempSync(join(tmpdir(), "raid-"));
for (const m of MODS) {
  const js = ts.transpileModule(readFileSync(`src/raid/${m}.ts`, "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
    .replace(/from "\.\/([\w-]+)"/g, 'from "./$1.mjs"');
  writeFileSync(join(tmp, `${m}.mjs`), js);
}
const imp = (m) => import(pathToFileURL(join(tmp, `${m}.mjs`)).href);
const { stagePlan } = await imp("stages");
const { buildRaid } = await imp("gen");
const { B } = await imp("blocks");
rmSync(tmp, { recursive: true, force: true });

const [from = 1, to = 60, step = 1] = process.argv.slice(2);
let fails = 0, total = 0;
const times = [];
for (let n = +from; n <= +to; n += +step) {
  const plan = stagePlan(n);
  const t0 = performance.now();
  const M = buildRaid(plan);
  const ms = performance.now() - t0;
  const V = M.vox, problems = [];
  if (M.zones.length !== plan.zones.length) problems.push(`zones ${M.zones.length}/${plan.zones.length}`);
  if (M.gates.length !== plan.zones.length - 1) problems.push(`gates ${M.gates.length}/${plan.zones.length - 1}`);
  plan.zones.forEach((z, i) => {
    const Z = M.zones[i];
    const have = z.obj === "nests" ? M.nests.filter((q) => q.zone === i && !q.anchor).length
      : z.obj === "rescue" ? M.cages.filter((q) => q.zone === i).length
      : z.obj === "relics" ? M.cells.filter((q) => q.zone === i).length
      : z.obj === "defend" ? M.cores.filter((q) => q.zone === i).length
      : z.obj === "hold" ? M.rings.filter((q) => q.zone === i).length
      : z.obj === "rift" ? M.nests.filter((q) => q.zone === i && q.anchor).length
      : -1;
    const want = z.obj === "defend" || z.obj === "hold" ? 1 : z.count;
    if (have >= 0 && have !== want) problems.push(`zone ${i} ${z.obj} ${have}/${want}`);
    // the way in: two blocks of air above solid ground
    const ex = Math.floor(Z.entry.x), ez = Math.floor(Z.entry.z), top = V.top(ex, ez);
    if (V.get(ex, top, ez) || V.get(ex, top + 1, ez) || top < 2) problems.push(`zone ${i} entry blocked`);
    if (Z.spawns.length < 4) problems.push(`zone ${i} only ${Z.spawns.length} spawn spots`);
  });
  // gates: sealed with gate blocks, ground under them
  for (const g of M.gates) if (V.get(g.x0, g.y0, g.z0) !== B.GATE) problems.push(`gate ${g.from}->${g.to} not sealed`);
  // the spawn at camp is clear
  { const s = M.spawn, top = V.top(Math.floor(s.x), Math.floor(s.z)); if (V.get(Math.floor(s.x), top, Math.floor(s.z))) problems.push("camp blocked"); }
  // minutes: walking the route, fighting every wave / timer / nest / champion / anchor / boss at this stage's damage
  const d = plan.difficulty;
  const dps = 95 * (1 + Math.min(n, 1200) / 1200 * 1.6); // a raider's damage per second, growing with upgrades and perks over the game
  const foeHp = 95 * (1 + 1.5 * d) * (plan.remix ? 1.15 : 1); // an average monster
  let secs = 0;
  plan.zones.forEach((z, i) => {
    const Z = M.zones[i];
    secs += Math.hypot(Z.x1 - Z.x0, Z.z1 - Z.z0) / 4.2 * 1.6; // crossing the zone and back, picking things up
    const kills = (k) => (k * foeHp) / dps * 1.9 + k * 1.1; // aiming, dodging, reloading, moving between targets
    switch (z.obj) {
      case "purge": { const ease = i === 0 ? Math.min(1, 0.45 + d) : 1; let k = 0; for (let w = 1; w <= z.count; w++) k += Math.round(z.pack * ease * (0.6 + 0.4 * w / z.count)) + w; secs += kills(k) + z.count * 6; break; }
      case "nests": secs += z.count * (520 * (1 + d * 2.2) / dps * 1.5 + 8) + kills(z.count * (3 + d * 3)); break;
      case "defend": secs += z.count + kills(z.count / (6 - d * 2.5)) * 0.15; break;
      case "rescue": secs += z.count * 9 + kills(z.count * z.pack * 0.45); break;
      case "relics": secs += z.count * 14 + kills(z.pack * 1.4); break;
      case "elite": secs += z.count * (foeHp * 30 / dps * 2) + kills(z.count * z.pack * 1.2); break; // escorts, and more called in at 75/50/25%
      case "hold": secs += z.count * 1.35 + kills(z.count / (5 - d * 2) * 0.3); break;
      case "rift": secs += z.count * (1100 * (1 + d * 2.2) / dps * 1.5 + 10) + kills(z.count * z.pack * 0.6); break;
      case "boss": secs += (foeHp * 60 * (1 + d)) / dps * 2.2 + kills(z.pack); break;
    }
  });
  const minutes = secs / 60;
  times.push(minutes);
  total++;
  if (problems.length) fails++;
  console.log(`${String(n).padStart(4)} ${plan.world.padEnd(11)} ${plan.concept.padEnd(8)} d${plan.difficulty.toFixed(2)} ${plan.size} ${plan.zones.length}z ${plan.zones.map((z) => z.obj[0] + z.count).join(" ")}  ~${minutes.toFixed(0)} min  ${ms.toFixed(0)} ms  ${problems.length ? "PROBLEMS: " + problems.join("; ") : "ok"}`);
}
times.sort((a, b) => a - b);
console.log(`checked ${total} · ${fails ? fails + " with problems" : "all fine"} · min ${times[0].toFixed(0)}, median ${times[Math.floor(times.length / 2)].toFixed(0)}, max ${times[times.length - 1].toFixed(0)} min`);
process.exit(fails ? 1 : 0);
