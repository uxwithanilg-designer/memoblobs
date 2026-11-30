// Treasure Smash QA: builds dig sites with the real generator (no browser) and checks that each can be finished —
// every piece of gold, every diamond and all three map pieces are placed in a breakable block inside the site, none
// sits in the vault, the Grand Diamond Chest and its vault are there, the camp is clear — and estimates how long a
// player needs: walking a tour of the hoard, digging down to each piece with the tools of that stage, searching with
// the detector and scanner, and fighting the guardians on the way.
//   node scripts/trove_sweep.mjs [from] [to] [step]      e.g. node scripts/trove_sweep.mjs 1 1300 37
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const MODS = ["util", "worlds", "stages", "blocks", "voxels", "gen"];
const tmp = mkdtempSync(join(tmpdir(), "trove-"));
for (const m of MODS) {
  const js = ts.transpileModule(readFileSync(`src/trove/${m}.ts`, "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
    .replace(/from "\.\/([\w-]+)"/g, 'from "./$1.mjs"');
  writeFileSync(join(tmp, `${m}.mjs`), js);
}
const imp = (m) => import(pathToFileURL(join(tmp, `${m}.mjs`)).href);
const { stagePlan, TOOL_UNLOCK } = await imp("stages");
const { buildSite } = await imp("gen");
const { B, BLOCKS, TOOL_DMG } = await imp("blocks");
rmSync(tmp, { recursive: true, force: true });

const [from = 1, to = 60, step = 1] = process.argv.slice(2);
let fails = 0, total = 0;
const times = [];
for (let n = +from; n <= +to; n += +step) {
  const plan = stagePlan(n);
  const tl = (t) => TOOL_UNLOCK[t] <= n;
  const t0 = performance.now();
  const S = buildSite(plan, { rocket: tl("rocket"), laser: tl("laser"), shotgun: tl("shotgun"), smg: tl("smg") });
  const ms = performance.now() - t0;
  const V = S.vox, problems = [];
  const want = plan.gold + plan.diamonds + plan.maps;
  if (S.treasures.length !== want) problems.push(`placed ${S.treasures.length}/${want}`);
  const hides = {};
  for (const t of S.treasures) {
    hides[t.hide] = (hides[t.hide] ?? 0) + 1;
    const id = V.get(t.x, t.y, t.z);
    if (!id || id === B.BEDROCK || id === B.GRAND) problems.push(`treasure in ${id ? BLOCKS[id].name : "air"} at ${t.x},${t.y},${t.z}`);
    if (t.x < 0 || t.z < 0 || t.x >= S.size || t.z >= S.size || t.y < 1) problems.push("treasure outside the site");
    if (S.cell.get(V.idx(t.x, t.y, t.z)) === undefined) problems.push("treasure missing from the cell map");
  }
  let grand = 0;
  const c = S.chest;
  for (let y = c.y; y < c.y + 2; y++) for (let z = c.z; z <= c.z + 2; z++) for (let x = c.x; x <= c.x + 2; x++) if (V.get(x, y, z) === B.GRAND) grand++;
  if (grand !== 18) problems.push(`grand chest blocks ${grand}/18`);
  let vault = 0;
  for (let y = c.y - 2; y < c.y + 8; y++) for (let z = c.z - 6; z < c.z + 9; z++) for (let x = c.x - 6; x < c.x + 9; x++) if (V.get(x, y, z) === B.VAULT) vault++;
  if (vault < 60) problems.push(`vault walls ${vault}`);
  const sp = S.spawn;
  if (V.get(Math.floor(sp.x), Math.floor(sp.y), Math.floor(sp.z)) || V.get(Math.floor(sp.x), Math.floor(sp.y) + 1, Math.floor(sp.z))) problems.push("spawn inside blocks");
  // ---------------------------------------------------------------- how long it takes (a careful player's estimate)
  const tools = ["hammer", "pistol", ...(tl("smg") ? ["smg"] : []), ...(tl("shotgun") ? ["shotgun"] : []), ...(tl("laser") ? ["laser"] : [])];
  const rate = { hammer: 2.4, pistol: 4, smg: 10, shotgun: 1.4 * 3, laser: 20 };
  /** seconds to break one block with the best tool (bombs for iron: ~4 s to throw and wait) */
  const breakT = (id) => {
    if (!id || id === B.BEDROCK) return 0;
    const def = BLOCKS[id];
    let best = 1e9;
    for (const tool of tools) { const d = TOOL_DMG[tool][def.mat]; if (d > 0) best = Math.min(best, Math.ceil(def.hp / d) / rate[tool]); }
    if (def.mat === "metal") best = Math.min(best, 4);
    if (def.mat === "vault") best = Math.min(best, 8);
    return best === 1e9 ? 8 : best;
  };
  let dig = 0;
  for (const t of S.treasures) {
    // break the blocks above it (a shaft) or beside it (a tunnel in from the nearest side), then the block itself
    let above = 0, aboveT = 0;
    for (let y = t.y + 1; y < V.Y; y++) { const id = V.get(t.x, y, t.z); if (!id) { if (V.get(t.x, y + 1, t.z) === 0) break; continue; } above++; aboveT += breakT(id); }
    dig += Math.min(aboveT, above * 1.2 + 2) + breakT(V.get(t.x, t.y, t.z)) + (above > 3 ? 4 : 0);
  }
  // the vault: two layers of metal/vault steel around the chest
  dig += 30;
  // a tour of the hoard
  let px = sp.x, pz = sp.z, walk = 0;
  const left = S.treasures.map((t) => [t.x + 0.5, t.z + 0.5]);
  while (left.length) { let bi = 0, bd = 1e9; left.forEach(([x, z], i) => { const d = Math.hypot(x - px, z - pz); if (d < bd) { bd = d; bi = i; } }); walk += bd; [px, pz] = left[bi]; left.splice(bi, 1); }
  walk += Math.hypot(c.x - px, c.z - pz);
  const walkT = walk / 4.2;
  // searching: scans, sweeps with the detector, checking crates and walls that turn out empty
  const search = S.treasures.length * (22 + plan.difficulty * 26) * (plan.mods.includes("fog") || plan.mods.includes("night") ? 1.15 : 1);
  const fight = plan.guardCount * (7 + plan.difficulty * 8);
  const est = (walkT + dig + search + fight) / 60;
  times.push({ n, est });
  total++;
  if (problems.length) fails++;
  console.log(JSON.stringify({ n, world: plan.world, size: plan.size, zones: plan.zones.length, gold: plan.gold, diamonds: plan.diamonds, guards: plan.guardCount, hides, estMin: Math.round(est), genMs: Math.round(ms), ...(problems.length ? { problems: problems.slice(0, 4) } : {}) }));
}
const ests = times.map((t) => t.est).sort((a, b) => a - b);
console.log(`checked ${total} · ${fails ? `${fails} with problems` : "all fine"} · estimated minutes: min ${Math.round(ests[0])}, median ${Math.round(ests[Math.floor(ests.length / 2)])}, max ${Math.round(ests[ests.length - 1])}`);
