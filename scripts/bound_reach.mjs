// Blockbound reachability check: builds stages and proves, with the movement physics, that every one can be finished.
// For each stage it builds the platform graph (an edge wherever canJump() says Kubo can make the jump at some moment
// — movers are tried over their whole cycle) and checks that the goal, every checkpoint, star, lantern and switch can
// be reached from the start, that every hop along the course itself is makeable, and that a Beacon Bridge has enough
// blocks in its crates for every gap. Exits 1 if any stage fails.
//   node scripts/bound_reach.mjs [from=1] [to=from] [step=1]
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [from = 1, to = from, step = 1] = process.argv.slice(2).map(Number);
const src = join(import.meta.dirname, "..", "src", "bound");
const dir = mkdtempSync(join(tmpdir(), "bound-"));
for (const f of ["core", "worlds", "physics", "stages", "course"]) writeFileSync(join(dir, `${f}.ts`), readFileSync(join(src, `${f}.ts`), "utf8").replace(/from "\.\/(\w+)"/g, 'from "./$1.ts"'));
const { stageDef } = await import(pathToFileURL(join(dir, "stages.ts")).href);
const { buildCourse, jumpable, rectGap } = await import(pathToFileURL(join(dir, "course.ts")).href);
const { RUN, R } = await import(pathToFileURL(join(dir, "physics.ts")).href);

let bad = 0, total = 0, tBuild = 0;
const kinds = {};
for (let n = from; n <= to; n += step) {
  total++;
  const def = stageDef(n);
  const t0 = performance.now();
  let c;
  try { c = buildCourse(def); } catch (e) { console.log(`#${n} ${def.type} BUILD ERROR ${e.stack}`); bad++; continue; }
  tBuild += performance.now() - t0;
  const P = c.plats.filter((p) => !p.deco && p.kind !== "lava");
  const ids = new Set(P.map((p) => p.id));
  const probs = [];
  // every hop of the course itself (full physics)
  if (["run", "stars", "race", "tower"].includes(def.type)) {
    for (let i = 1; i < c.path.length; i++) {
      const a = c.plats[c.path[i - 1]], b = c.plats[c.path[i]];
      if (!jumpable(a, b, RUN, R - 0.02)) probs.push(`hop ${i} ${a.kind}->${b.kind} gap=${rectGap(a, b).toFixed(2)} dh=${(b.y - a.y).toFixed(1)}`);
    }
  }
  // graph reachability from the start
  const adj = new Map();
  for (const a of P) adj.set(a.id, P.filter((b) => b !== a && jumpable(a, b, RUN, R - 0.02)).map((b) => b.id));
  const seen = new Set([c.startPlat]);
  const q = [c.startPlat];
  while (q.length) { const a = q.shift(); for (const b of adj.get(a) ?? []) if (!seen.has(b)) { seen.add(b); q.push(b); } }
  const need = [];
  if (def.type !== "bridge") need.push(["goal", c.goalPlat]);
  for (const k of c.checks) need.push(["check", k]);
  for (const it of c.items) if (it.kind === "star" || it.kind === "lantern") need.push([it.kind, it.plat]);
  if (c.boss) for (const s of c.boss.switches) need.push(["switch", s.plat]);
  if (def.type === "bridge") {
    // each island in order must be bridgeable with the blocks banked so far
    let blocks = 0;
    const isl = c.islands.map((i) => c.plats[i]);
    for (let i = 0; i < isl.length - 1; i++) {
      for (const it of c.items) if (it.kind === "crate" && it.plat === isl[i].id) blocks += it.n;
      const g = Math.round(rectGap(isl[i], isl[i + 1]));
      if (blocks < g) probs.push(`bridge ${i}: needs ${g} blocks, has ${blocks}`);
      blocks -= g;
    }
  }
  for (const [what, id] of need) if (!seen.has(id) || !ids.has(id)) probs.push(`${what} plat ${id} unreachable`);
  // and the goal must be reachable back from every star (no one-way traps)
  if (def.type === "stars") {
    for (const it of c.items.filter((x) => x.kind === "star")) {
      const s2 = new Set([it.plat]), q2 = [it.plat];
      while (q2.length) { const a = q2.shift(); for (const b of adj.get(a) ?? []) if (!s2.has(b)) { s2.add(b); q2.push(b); } }
      if (!s2.has(c.goalPlat)) probs.push(`no way back from star on plat ${it.plat}`);
    }
  }
  kinds[def.type] = (kinds[def.type] ?? 0) + 1;
  if (probs.length) { bad++; console.log(`#${n} ${def.type} d=${def.d.toFixed(2)} plats=${P.length} FAIL: ${probs.slice(0, 4).join("; ")}${probs.length > 4 ? ` (+${probs.length - 4})` : ""}`); }
  else if (process.env.V) console.log(`#${n} ${def.type} d=${def.d.toFixed(2)} plats=${P.length} path=${c.path.length} items=${c.items.length} ok`);
}
console.log(`reach: ${total - bad}/${total} stages OK (${Object.entries(kinds).map(([k, v]) => `${k} ${v}`).join(", ")}), avg build ${(tBuild / total).toFixed(1)} ms`);
process.exit(bad ? 1 : 0);
