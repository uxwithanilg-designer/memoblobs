// Flarepoint Heroes map check: builds the arena map of every stage in a range and makes sure it plays — every spawn
// can walk to every other (both teams' yards, both ways), and the objective can be reached from both sides: the Flare
// Point ring, the relic altar, every metre of the cart's road, the free-for-all spawns. Also reports the map's size,
// how much cover it has and how many jump pads, so odd maps stand out.
//   node scripts/flare_reach.mjs [from=1] [to=from]
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [from = 1, to = from] = process.argv.slice(2).map(Number);
const src = join(import.meta.dirname, "..", "src", "flare");
const dir = mkdtempSync(join(tmpdir(), "flare-"));
for (const f of ["core", "arenas", "gear", "stages", "map"]) writeFileSync(join(dir, `${f}.ts`), readFileSync(join(src, `${f}.ts`), "utf8").replace(/from "\.\/(\w+)"/g, 'from "./$1.ts"'));
const { stageDef } = await import(pathToFileURL(join(dir, "stages.ts")).href);
const { ArenaMap, reachFrom } = await import(pathToFileURL(join(dir, "map.ts")).href);

let bad = 0, n0 = 0;
const t0 = Date.now();
let minBlocks = 1e9, maxBlocks = 0, pads = 0, open = 0;
for (let n = from; n <= to; n++) {
  const def = stageDef(n);
  const m = new ArenaMap(def);
  n0++;
  const probs = [];
  const A = reachFrom(m, m.idx(m.spawns[0][0].x, m.spawns[0][0].z));
  const B = reachFrom(m, m.idx(m.spawns[1][0].x, m.spawns[1][0].z));
  const both = (x, z, what) => { const i = m.idx(x, z); if (!A[i] || !B[i]) probs.push(`${what} (${x.toFixed(1)},${z.toFixed(1)}) h=${m.h[i].toFixed(2)} from A ${A[i]} B ${B[i]}`); };
  for (const s of [...m.spawns[0], ...m.spawns[1]]) both(s.x, s.z, "spawn");
  if (def.mode === "point") both(m.zone.x, m.zone.z, "zone");
  if (def.mode === "relic") both(m.altar.x, m.altar.z, "altar");
  if (def.mode === "cart" || def.mode === "hold") { if (m.cart.length < 10) probs.push("short cart road"); for (const p of m.cart) both(p.x, p.z, "cart"); }
  if (def.mode === "ffa" || def.mode === "ladder") { if (m.ffa.length < 5) probs.push(`only ${m.ffa.length} ffa spawns`); for (const s of m.ffa) both(s.x, s.z, "ffa"); }
  if (def.mode === "boss") { for (let x = -8; x <= 8; x += 2) for (let z = -m.half + 8; z <= -2; z += 2) if (m.top(x, z) > 0.05) { probs.push(`boss walk blocked at ${x},${z}`); break; } }
  let walk = 0; for (let i = 0; i < m.N * m.N; i++) if (A[i]) walk++;
  open += walk / (m.N * m.N);
  const cover = m.blocks.filter((b) => b.kind !== "perim" && b.kind !== "fill").length;
  minBlocks = Math.min(minBlocks, cover); maxBlocks = Math.max(maxBlocks, cover); pads += m.pads.length;
  if (cover < def.size * 0.55) probs.push(`only ${cover} pieces of cover`);
  if (probs.length) { bad++; console.log(`#${n} ${def.mode} size ${def.size}: ${probs.slice(0, 4).join("; ")}${probs.length > 4 ? ` (+${probs.length - 4})` : ""}`); }
}
console.log(`${n0} maps, ${bad} with problems; cover ${minBlocks}..${maxBlocks} pieces, ${(pads / n0).toFixed(1)} jump pads and ${((open / n0) * 100).toFixed(0)}% walkable on average (${Date.now() - t0}ms)`);
