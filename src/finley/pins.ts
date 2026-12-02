// Finley's Reef Rescue — the pull-the-pin tanks. A tank is a stack of compartments (rows of one to three) behind glass,
// separated by stone walls and golden pins. Compartments hold water, lava, toxic ooze, treasure (pearls), sharks,
// piranhas, bombs, stone — and the fish to save, stranded in a dry compartment. Pull a pin and whatever was held up
// falls; open a side pin and the liquid spreads. Then the rules play out: water meets lava and turns to stone (steam),
// lava burns fish, sharks and treasure, ooze poisons whatever it touches and spoils water, a bomb in lava explodes, a
// predator that falls on the fish or can swim to it through water bites. The fish is saved when clean water reaches
// it with no predator able to reach it (and, on some stages, with the treasure in its compartment, every shark gone or
// every lava pool cooled). Each tank is generated from its seed and checked by a solver that tries every order of
// pins: it is kept only if it can be solved and if enough wrong orders fail, so the obvious first pull is often a trap.
import { rng, type Rng, shuffle } from "./util";

export type Liquid = "" | "water" | "lava" | "ooze";
export type Actor = "fish" | "shark" | "piranha" | "bomb" | "boss";
export interface Comp { id: number; x: number; y: number; w: number; h: number; row: number; liquid: Liquid; vol: number; gold: number; actors: Actor[]; stone: boolean }
export interface Pin { id: number; a: number; b: number; kind: "floor" | "wall"; x: number; y: number; len: number }
export type Goal = "save" | "gold" | "sharks" | "lava" | "boss";
export interface Tank { w: number; h: number; comps: Comp[]; pins: Pin[]; goal: Goal; needGold: number; solution: number[]; trap: number; seed: number; fish: number }

// ---------------------------------------------------------------- the rules
export interface State { comps: Comp[]; open: boolean[]; dead: boolean; won: boolean; why: string }
export type Ev =
  | { t: "fall"; from: number; to: number; liquid: Liquid; actors: Actor[]; gold: number }
  | { t: "spread"; from: number; to: number; liquid: Liquid }
  | { t: "react"; comp: number; kind: "stone" | "burn" | "melt" | "boom" | "poison" | "spoil" | "eat" | "strand" | "fizz"; who?: Actor }
  | { t: "win" } | { t: "fail"; why: string };

const clone = (c: Comp): Comp => ({ ...c, actors: [...c.actors] });
export function start(t: Tank): State { return { comps: t.comps.map(clone), open: t.pins.map(() => false), dead: false, won: false, why: "" }; }
const predator = (a: Actor) => a === "shark" || a === "piranha" || a === "boss";

/** a liquid this thin stays where it is (stops water ping-ponging through an open wall forever) */
const MIN_SPREAD = 4;

/** pull one pin; returns what happened, in order, for the animation */
export function pull(t: Tank, s: State, pin: number): Ev[] {
  const ev: Ev[] = [];
  if (s.open[pin] || s.dead || s.won) return ev;
  s.open[pin] = true;
  for (let guard = 0; guard < 8; guard++) {
    let moved = false;
    for (const p of t.pins) {
      if (!s.open[p.id]) continue;
      const A = s.comps[p.a], B = s.comps[p.b];
      if (p.kind === "floor") {
        // everything that isn't stone falls from the upper compartment into the lower one
        if (A.liquid || A.gold || A.actors.length) {
          ev.push({ t: "fall", from: A.id, to: B.id, liquid: A.liquid, actors: [...A.actors], gold: A.gold });
          mix(B, A.liquid, A.vol, ev);
          B.gold += A.gold; B.actors.push(...A.actors);
          A.liquid = ""; A.vol = 0; A.gold = 0; A.actors = [];
          react(B, ev);
          moved = true;
        }
      } else {
        // a side opening: liquid spreads into a dry neighbour, or two liquids meet
        if (A.liquid && !B.liquid && !B.stone && A.vol >= MIN_SPREAD) { const v = A.vol / 2; ev.push({ t: "spread", from: A.id, to: B.id, liquid: A.liquid }); B.liquid = A.liquid; B.vol = v; A.vol = v; react(B, ev); moved = true; }
        else if (B.liquid && !A.liquid && !A.stone && B.vol >= MIN_SPREAD) { const v = B.vol / 2; ev.push({ t: "spread", from: B.id, to: A.id, liquid: B.liquid }); A.liquid = B.liquid; A.vol = v; B.vol = v; react(A, ev); moved = true; }
        else if (A.liquid && B.liquid && A.liquid !== B.liquid) { ev.push({ t: "spread", from: A.id, to: B.id, liquid: A.liquid }); const l = A.liquid; mix(B, l, A.vol / 2, ev); mix(A, B.liquid || l, 0, ev); react(A, ev); react(B, ev); moved = true; }
      }
    }
    if (!moved) break;
  }
  // burned, poisoned or blown up?
  const dead = ev.find((e) => e.t === "react" && (e.kind === "burn" || e.kind === "poison" || e.kind === "boom") && e.who === "fish");
  if (dead) { s.dead = true; s.why = (dead as { kind: string }).kind; ev.push({ t: "fail", why: s.why }); return ev; }
  // predators swim through connected water to the fish; one that landed on the fish bites
  const fish = s.comps.find((c) => c.actors.includes("fish"));
  if (!fish) { s.dead = true; s.why = "lost"; ev.push({ t: "fail", why: "lost" }); return ev; }
  const region = waterRegion(t, s, fish.id);
  for (const c of s.comps) {
    if (!c.actors.some(predator)) continue;
    if (c.id === fish.id || (region.has(c.id) && c.liquid === "water" && fish.liquid === "water")) {
      ev.push({ t: "react", comp: fish.id, kind: "eat", who: c.actors.find(predator) });
      s.dead = true; s.why = "eaten"; ev.push({ t: "fail", why: "eaten" }); return ev;
    }
  }
  if (won(t, s, fish)) { s.won = true; ev.push({ t: "win" }); return ev; }
  if (s.open.every(Boolean)) { s.dead = true; s.why = "stuck"; ev.push({ t: "fail", why: "stuck" }); }
  return ev;
}

function won(t: Tank, s: State, fish: Comp) {
  if (fish.liquid !== "water") return false;
  if (t.goal === "gold" && fish.gold < t.needGold) return false;
  if ((t.goal === "sharks" || t.goal === "boss") && s.comps.some((c) => c.actors.some(predator))) return false;
  if (t.goal === "lava" && s.comps.some((c) => c.liquid === "lava")) return false;
  return true;
}

function mix(c: Comp, l: Liquid, vol: number, ev: Ev[]) {
  if (!l) return;
  if (!c.liquid) { c.liquid = l; c.vol += vol; return; }
  if (c.liquid === l) { c.vol += vol; return; }
  const pair = c.liquid + "+" + l;
  if (pair === "water+lava" || pair === "lava+water") { c.liquid = ""; c.vol = 0; c.stone = true; ev.push({ t: "react", comp: c.id, kind: "stone" }); return; }
  if (pair === "water+ooze" || pair === "ooze+water") { c.liquid = "ooze"; c.vol += vol; ev.push({ t: "react", comp: c.id, kind: "spoil" }); return; }
  if (pair === "lava+ooze" || pair === "ooze+lava") { c.liquid = ""; c.vol = 0; ev.push({ t: "react", comp: c.id, kind: "fizz" }); return; }
}

/** what a liquid does to everything in its compartment */
function react(c: Comp, ev: Ev[]) {
  if (c.liquid === "lava") {
    if (c.actors.includes("bomb")) { ev.push({ t: "react", comp: c.id, kind: "boom" }); for (const a of c.actors) if (a !== "bomb") ev.push({ t: "react", comp: c.id, kind: "boom", who: a }); c.actors = []; c.liquid = ""; c.vol = 0; return; }
    for (const a of c.actors) ev.push({ t: "react", comp: c.id, kind: "burn", who: a });
    c.actors = [];
    if (c.gold) { ev.push({ t: "react", comp: c.id, kind: "melt" }); c.gold = 0; }
  } else if (c.liquid === "ooze") {
    for (const a of c.actors) if (a !== "bomb") ev.push({ t: "react", comp: c.id, kind: "poison", who: a });
    c.actors = c.actors.filter((a) => a === "bomb");
  } else if (!c.liquid) {
    for (const a of c.actors) if (predator(a) && !c.actors.includes("fish")) ev.push({ t: "react", comp: c.id, kind: "strand", who: a });
  }
  // a predator that lands in a dry compartment without the fish is stranded: harmless, and out of the fight
  if (!c.liquid && !c.actors.includes("fish")) c.actors = c.actors.filter((a) => !predator(a));
}

function waterRegion(t: Tank, s: State, from: number) {
  const seen = new Set<number>([from]), q = [from];
  while (q.length) {
    const id = q.pop()!;
    for (const p of t.pins) {
      if (!s.open[p.id]) continue;
      const o = p.a === id ? p.b : p.b === id ? p.a : -1;
      if (o < 0 || seen.has(o)) continue;
      if (s.comps[o].liquid !== "water" || s.comps[id].liquid !== "water") continue;
      seen.add(o); q.push(o);
    }
  }
  return seen;
}

// ---------------------------------------------------------------- solving
export interface Solve { wins: number; total: number; shortest: number[]; trapFirst: number }
export function solve(t: Tank, s0: State = start(t)): Solve {
  let wins = 0, total = 0, shortest: number[] = [];
  const firstFail = new Set<number>();
  const go = (s: State, path: number[]) => {
    for (let i = 0; i < t.pins.length; i++) {
      if (s.open[i]) continue;
      const n: State = { comps: s.comps.map(clone), open: [...s.open], dead: false, won: false, why: "" };
      pull(t, n, i);
      const p = [...path, i];
      if (n.won) { wins++; total++; if (!shortest.length || p.length < shortest.length) shortest = p; continue; }
      if (n.dead) { total++; if (path.length === 0) firstFail.add(i); continue; }
      go(n, p);
    }
  };
  go(s0, []);
  return { wins, total, shortest, trapFirst: firstFail.size };
}

// ---------------------------------------------------------------- generating
export interface GenOpt { seed: number; d: number; goal: Goal; maxPins?: number; rows?: number }
const TANK_W = 10;

export function makeTank(o: GenOpt): Tank {
  const r = rng(o.seed);
  for (let attempt = 0; attempt < 220; attempt++) {
    const t = build(r, o, attempt);
    if (!t) continue;
    const sv = solve(t);
    if (!sv.wins) continue;
    const ratio = sv.wins / Math.max(1, sv.total);
    const maxRatio = 0.75 - o.d * 0.55 + attempt * 0.002;
    const minLen = o.d > 0.35 ? 3 : o.d > 0.12 ? 2 : 1;
    if (ratio > maxRatio && attempt < 180) continue;
    if (sv.shortest.length < minLen && attempt < 160) continue;
    if (o.d > 0.25 && sv.trapFirst === 0 && attempt < 120) continue;
    t.solution = sv.shortest; t.trap = sv.trapFirst;
    return t;
  }
  return fallback(o);
}

function build(r: Rng, o: GenOpt, attempt: number): Tank | null {
  const d = o.d;
  const rows = o.rows ?? Math.min(5, 2 + Math.floor(r() * (1.6 + d * 2.6)) + (attempt % 3 === 0 ? 0 : 0));
  const comps: Comp[] = [];
  let y = 0;
  const rowComps: number[][] = [];
  for (let row = 0; row < rows; row++) {
    const h = 2.2 + r() * 0.9;
    const cols = row === rows - 1 ? 1 + Math.floor(r() * 2) : 1 + Math.floor(r() * (d > 0.3 ? 3 : 2.2));
    const ids: number[] = [];
    let x = 0;
    for (let c = 0; c < cols; c++) {
      const w = c === cols - 1 ? TANK_W - x : Math.max(2.6, Math.min(TANK_W - x - 2.6 * (cols - c - 1), TANK_W / cols + (r() - 0.5) * 2));
      comps.push({ id: comps.length, x, y, w, h, row, liquid: "", vol: 0, gold: 0, actors: [], stone: false });
      ids.push(comps.length - 1);
      x += w;
    }
    rowComps.push(ids);
    y += h;
  }
  // candidate pins: floors between overlapping compartments of neighbouring rows, walls between neighbours in a row
  const cand: Pin[] = [];
  for (let row = 0; row + 1 < rows; row++) {
    for (const lo of rowComps[row]) for (const hi of rowComps[row + 1]) {
      const L = comps[lo], U = comps[hi];
      const x0 = Math.max(L.x, U.x), x1 = Math.min(L.x + L.w, U.x + U.w);
      if (x1 - x0 < 1.6) continue;
      cand.push({ id: 0, a: hi, b: lo, kind: "floor", x: (x0 + x1) / 2, y: U.y, len: x1 - x0 - 0.4 });
    }
  }
  for (const ids of rowComps) for (let k = 0; k + 1 < ids.length; k++) { const A = comps[ids[k]], B = comps[ids[k + 1]]; cand.push({ id: 0, a: A.id, b: B.id, kind: "wall", x: B.x, y: A.y + A.h / 2, len: A.h - 0.4 }); }
  // the fish waits in the bottom row (row 0), stranded and dry
  const bottom = rowComps[0];
  const fish = bottom[Math.floor(r() * bottom.length)];
  comps[fish].actors.push("fish");
  // pick the pins
  const maxPins = o.maxPins ?? Math.min(6, 2 + Math.floor(d * 4.5 + r() * 1.5));
  const pins: Pin[] = [];
  const shuffled = shuffle(cand, r);
  for (const p of shuffled) { if (pins.length >= maxPins) break; pins.push({ ...p, id: pins.length }); }
  if (pins.length < Math.min(2, cand.length)) return null;
  // fill the other compartments
  const others = comps.filter((c) => c.id !== fish);
  const pool: string[] = ["water", "water", "lava"];
  if (d > 0.08) pool.push("shark");
  if (d > 0.18) pool.push("lava", "piranha");
  if (d > 0.3) pool.push("bomb", "ooze");
  if (d > 0.5) pool.push("shark", "ooze");
  if (o.goal === "gold") pool.push("gold", "gold");
  if (o.goal === "sharks" || o.goal === "boss") pool.push("shark", "shark");
  if (o.goal === "lava") pool.push("lava", "lava");
  for (const c of others) {
    const pick = pool[Math.floor(r() * pool.length)];
    if (pick === "water" || pick === "lava" || pick === "ooze") { c.liquid = pick as Liquid; c.vol = c.w * c.h * 0.7; }
    else if (pick === "gold") c.gold = 2 + Math.floor(r() * 3);
    else if (pick === "shark" || pick === "piranha" || pick === "bomb") { c.actors.push(pick as Actor); if (r() < 0.6 || pick !== "bomb") { c.liquid = "water"; c.vol = c.w * c.h * 0.6; } }
  }
  if (o.goal === "boss") { const top = rowComps[rows - 1][0]; comps[top].actors = ["boss"]; comps[top].liquid = "water"; comps[top].vol = comps[top].w * comps[top].h * 0.6; }
  if (!comps.some((c) => c.liquid === "water")) return null;
  if (o.goal === "gold" && !comps.some((c) => c.gold)) return null;
  if ((o.goal === "sharks" || o.goal === "boss") && !comps.some((c) => c.actors.some(predator))) return null;
  if (o.goal === "lava" && !comps.some((c) => c.liquid === "lava")) return null;
  const needGold = o.goal === "gold" ? comps.reduce((n, c) => n + c.gold, 0) : 0;
  return { w: TANK_W, h: y, comps, pins, goal: o.goal, needGold, solution: [], trap: 0, seed: o.seed, fish };
}

/** a simple tank that always works (water above the fish, behind one pin) */
function fallback(o: GenOpt): Tank {
  if (o.goal === "sharks" || o.goal === "boss") {
    // the predator waits over a lava pit: drop it in first, then the water to the fish
    const pred: Actor = o.goal === "boss" ? "boss" : "shark";
    const cs: Comp[] = [
      { id: 0, x: 0, y: 0, w: 5, h: 2.6, row: 0, liquid: "", vol: 0, gold: 0, actors: ["fish"], stone: false },
      { id: 1, x: 5, y: 0, w: 5, h: 2.6, row: 0, liquid: "lava", vol: 6, gold: 0, actors: [], stone: false },
      { id: 2, x: 0, y: 2.6, w: 5, h: 2.6, row: 1, liquid: "water", vol: 9, gold: 0, actors: [], stone: false },
      { id: 3, x: 5, y: 2.6, w: 5, h: 2.6, row: 1, liquid: "water", vol: 9, gold: 0, actors: [pred], stone: false },
    ];
    const t: Tank = { w: TANK_W, h: 5.2, comps: cs, pins: [{ id: 0, a: 2, b: 0, kind: "floor", x: 2.5, y: 2.6, len: 4 }, { id: 1, a: 3, b: 1, kind: "floor", x: 7.5, y: 2.6, len: 4 }], goal: o.goal, needGold: 0, solution: [1, 0], trap: 0, seed: o.seed, fish: 0 };
    const sv = solve(t);
    if (sv.wins) { t.solution = sv.shortest; return t; }
  }
  const comps: Comp[] = [
    { id: 0, x: 0, y: 0, w: TANK_W, h: 2.6, row: 0, liquid: "", vol: 0, gold: 0, actors: ["fish"], stone: false },
    { id: 1, x: 0, y: 2.6, w: TANK_W, h: 2.6, row: 1, liquid: "water", vol: 18, gold: o.goal === "gold" ? 3 : 0, actors: [], stone: false },
  ];
  return { w: TANK_W, h: 5.2, comps, pins: [{ id: 0, a: 1, b: 0, kind: "floor", x: 5, y: 2.6, len: 9 }], goal: o.goal === "gold" ? "gold" : "save", needGold: o.goal === "gold" ? 3 : 0, solution: [0], trap: 0, seed: o.seed, fish: 0 };
}
