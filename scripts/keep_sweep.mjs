// Ashkeep balance sweep: builds stages and lets the autopilot play them as the player, start to finish
// (exploring room by room, searching, reading the Omen, timing the traps, flaring, running and hiding from what hunts
// it). It reports the result (escaped / caught out), time, hearts left, how often it was caught, seen and hurt by a
// trap, and what was left to do.
// skill < 1 makes the autopilot slower to react and sloppier (closer to a person); tries > 1 retries a lost stage with
// the game's own assist (as after failing it in the game).
//   node scripts/keep_sweep.mjs [from=1] [to=from] [step=1] [skill=1] [tries=1]     (TYPE=keys: only that stage type)
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [from = 1, to = from, step = 1, skill = 1, tries = 1] = process.argv.slice(2).map(Number);
const src = join(import.meta.dirname, "..", "src", "keep");
const dir = mkdtempSync(join(tmpdir(), "keep-"));
for (const f of ["core", "worlds", "stages", "path", "house", "sim"]) writeFileSync(join(dir, `${f}.ts`), readFileSync(join(src, `${f}.ts`), "utf8").replace(/from "\.\/(\w+)"/g, 'from "./$1.ts"'));
const { stageDef } = await import(pathToFileURL(join(dir, "stages.ts")).href);
const { Sim } = await import(pathToFileURL(join(dir, "sim.ts")).href);

let wins = 0, total = 0, firsts = 0, tsum = 0;
for (let n = from; n <= to; n += step) {
  const def = stageDef(n);
  if (process.env.TYPE && def.type !== process.env.TYPE) continue;
  total++;
  let line = "", won = false;
  for (let k = 0; k < tries && !won; k++) {
    const t0 = Date.now();
    const s = new Sim(def, { hearts: 3, assist: k * 0.34 });
    s.auto = true; s.autoSkill = skill;
    let steps = 0, escT = 0;
    while (!s.over && steps < 60 * 900) {
      s.step(1 / 60); steps++;
      if (s.escaping) { escT += 1 / 60; if (escT > 1.2) s.win(); }
      s.events.length = 0;
    }
    won = s.over === "win";
    if (won && k === 0) firsts++;
    if (won) tsum += s.time;
    const pr = s.progress();
    const h = s.h;
    line = `#${n} ${def.type.padEnd(7)} d=${def.d.toFixed(2)} ${def.W}x${def.H} rooms=${h.rooms.length} ${def.stalkers.map((x) => x.kind + (x.count > 1 ? "x" + x.count : "")).join("+")} ${(s.over ?? "timeout").toUpperCase()} t=${s.time.toFixed(0)}s hearts=${s.p.hearts} caught=${s.catches} seen=${s.seenCount} hid=${s.hidesUsed} trap=${s.trapHits} flare=${s.flares} traps=${["spike", "blade", "plate", "gate"].map((k) => def.traps[k]).join("/")} task=${pr.got}/${pr.need} seal=${s.sealOpen ? "open" : "shut"} ${s.failWhy ? "| " + s.failWhy : ""} try=${k + 1} (${Date.now() - t0}ms)`;
  }
  if (won) wins++;
  console.log(line);
}
console.log(`wins ${wins}/${total} (first try ${firsts}) avg time ${wins ? (tsum / wins).toFixed(0) : "-"}s`);
if (process.env.DUMP) {
  const s = new Sim(stageDef(Number(process.env.DUMP)), { hearts: 3, assist: 0 }), h = s.h;
  const ch = { bed: "b", cot: "b", wardrobe: "W", cabinet: "c", chest: "x", bookshelf: "#", table: "t", desk: "d", chair: "h", piano: "P", clock: "k", fireplace: "F", sofa: "s", barrel: "o", crate: "x", plant: "*", bust: "u", dollshelf: "y", pew: "=", organ: "O", coffin: "C", stove: "v", tub: "U", easel: "e", candelabra: "i", altar: "A", car: "H", rack: "Y", arcade: "S" };
  for (let y = 0; y < h.H; y++) {
    let row = "";
    for (let x = 0; x < h.W; x++) {
      const i = y * h.W + x, t = h.t[i];
      let c = t === 0 ? "█" : t === 2 ? (h.doors[h.doorAt[i] - 1].exit ? "E" : h.doors[h.doorAt[i] - 1].barred ? "X" : h.doors[h.doorAt[i] - 1].lock >= 0 ? "L" : "+") : "·";
      if (h.block[i]) c = ch[h.props[h.block[i] - 1].kind] ?? "?";
      const it = h.items.find((q) => Math.floor(q.x) === x && Math.floor(q.y) === y && q.prop < 0);
      if (it) c = { key: "K", note: "N", fuse: "f", mask: "M", musicbox: "♪", battery: "B", heart: "♥", shard: "◆" }[it.kind];
      if (h.trapAt[i]) c = { spike: "^", blade: "/", plate: "_", gate: "#" }[h.traps[h.trapAt[i] - 1].kind];
      if (t === 2 && h.doors[h.doorAt[i] - 1].arch && !h.trapAt[i]) c = "n";
      if (Math.floor(h.start.x) === x && Math.floor(h.start.y) === y) c = "@";
      for (const cr of s.cs) if (Math.floor(cr.x) === x && Math.floor(cr.y) === y) c = cr.kind[0].toUpperCase() === "G" ? "G" : cr.kind === "knight" ? "N" : "R";
      row += c;
    }
    console.log(row);
  }
  console.log(h.rooms.map((r) => `${r.id}:${r.kind}${r.lit ? "*" : ""}`).join(" "), "| start", h.startRoom, "exit", h.exitRoom, "keys", h.keys, "lamps", h.lamps.length, "props", h.props.length, "decos", h.decos.length);
}
