// Lanternlost — the floor builder. Every stage builds a new floor of the halls from its seed:
//  · a grid of cells joined by a random maze (every cell reachable), with extra loops so you can run in circles,
//  · each cell a room or a long hall; neighbouring rooms often open into one big space, others meet at doorways,
//  · keycard doors cut the maze into zones (the card for each door lies before it; the last door leads to the lift),
//  · then the world's furniture (wall stubs, cubicles, pillars, pools, lockers, shelves, machines, seats …) placed so
//    it never cuts the floor in two, hiding places along the walls, ceiling lamps (some dead), the hazards of the world
//    (puddles, sparking wires, steam vents, ice, conveyor belts, train lanes), safe lamps (where you wake up after
//    being caught), the lift in the far wall of the exit room, and everything the stage asks you to find.
// On a Shifting Halls stage it also builds a second set of doorways: the halls swap between the two.
import { Rng } from "./core";
import { DIRS, bfs } from "./path";
import type { StageDef } from "./stages";
import { WORLDS, type Layout } from "./worlds";

export const WALL = 0, FLOOR = 1, DOOR = 2, WATER = 3;
export type PropKind = "pillar" | "desk" | "partition" | "planter" | "bench" | "rack" | "pit" | "plant" | "machine" | "bed" | "sofa" | "shelf" | "seat" | "crate" | "car" | "counter" | "table" | "nook" | "cart" | "fountain" | "locker" | "lounger";
export interface Prop { id: number; kind: PropKind; x: number; y: number; w: number; h: number; tall: boolean; v: number; nook: boolean; fx: number; fy: number }
export type ItemKind = "glimmer" | "key" | "fuse" | "battery" | "heart" | "flare" | "token";
export interface Item { id: number; kind: ItemKind; x: number; y: number; idx: number; taken: boolean }
export interface Lamp { x: number; y: number; r: number; clip: [number, number, number, number]; on: boolean; flick: number; dead: boolean }
export interface Door { x: number; y: number; key: number; open: number }
export type HazKind = "puddle" | "ice" | "sparks" | "steam" | "conveyor" | "train";
export interface Haz { id: number; kind: HazKind; x: number; y: number; w: number; h: number; dir: number; period: number; phase: number; dur: number; on: boolean; warn: boolean; t: number }
export interface Cell { cx: number; cy: number; hall: boolean; x0: number; y0: number; x1: number; y1: number; zone: number; dist: number }
export interface Pt { x: number; y: number }

export interface Level {
  W: number; H: number;
  t: Uint8Array;
  /** prop id + 1 on a tile it covers */
  block: Int16Array;
  /** hazard id + 1 */
  hazAt: Int16Array;
  /** cell index of a tile (-1 in walls) */
  cellOf: Int16Array;
  cells: Cell[]; cols: number; rows: number; cs: number;
  props: Prop[]; items: Item[]; lamps: Lamp[]; doors: Door[]; haz: Haz[];
  start: Pt; startCell: number;
  /** the lift: its wall tile and the pad in front of it */
  lift: { x: number; y: number; px: number; py: number };
  exitCell: number;
  box: Pt | null; breakers: Pt[]; beacons: Pt[]; safes: Pt[]; spawns: Pt[];
  /** arrows on the floor (The Chase), angle in radians */
  arrows: { x: number; y: number; a: number }[];
  /** Shifting Halls: tiles open in phase A only, tiles open in phase B only */
  shiftA: number[]; shiftB: number[];
  keys: number;
  /** decals: floor stains and marks (purely for looks) */
  decals: { x: number; y: number; k: number; s: number; a: number }[];
}

interface Edge { a: number; b: number; tree: boolean; lock: number; merge: boolean; shift: 0 | 1 | 2 }

export function buildLevel(def: StageDef): Level {
  const r = new Rng(def.seed);
  const PW = WORLDS[def.w2];
  const cs = def.cell, C = def.cols, R = def.rows, N = C * R;
  const W = C * cs + 1, H = R * cs + 1;
  const t = new Uint8Array(W * H);
  const cellOf = new Int16Array(W * H).fill(-1);
  const ci = (cx: number, cy: number) => cy * C + cx;
  const cells: Cell[] = [];
  for (let cy = 0; cy < R; cy++) for (let cx = 0; cx < C; cx++) cells.push({ cx, cy, hall: false, x0: cx * cs + 1, y0: cy * cs + 1, x1: cx * cs + cs - 1, y1: cy * cs + cs - 1, zone: 0, dist: 0 });

  // ---------------------------------------------------------------- the maze over the cells
  const edges: Edge[] = [];
  const edgeAt = new Map<number, Edge>();
  const key = (a: number, b: number) => (a < b ? a * 4096 + b : b * 4096 + a);
  const nbrs = (c: number) => { const cx = c % C, cy = (c / C) | 0, out: number[] = []; for (const [dx, dy] of DIRS) { const x = cx + dx, y = cy + dy; if (x >= 0 && y >= 0 && x < C && y < R) out.push(ci(x, y)); } return out; };
  let startCell: number;
  if (def.type === "chase") startCell = ci(0, r.int(0, R - 1));
  else startCell = r.pick([ci(0, 0), ci(C - 1, 0), ci(0, R - 1), ci(C - 1, R - 1), ci(r.int(0, C - 1), R - 1)]);
  {
    // a growing tree: mostly the newest cell (long winding halls), sometimes a random one (branches)
    const seen = new Uint8Array(N), list = [startCell];
    seen[startCell] = 1;
    const newest = def.type === "chase" ? 0.92 : 0.6 + r.range(-0.15, 0.2);
    while (list.length) {
      const k = r.chance(newest) ? list.length - 1 : r.int(0, list.length - 1);
      const c = list[k];
      const free = nbrs(c).filter((n) => !seen[n]);
      if (!free.length) { list.splice(k, 1); continue; }
      const n = r.pick(free);
      seen[n] = 1; list.push(n);
      const e: Edge = { a: c, b: n, tree: true, lock: -1, merge: false, shift: 0 };
      edges.push(e); edgeAt.set(key(c, n), e);
    }
  }
  const treeAdj = (c: number) => edges.filter((e) => e.tree && (e.a === c || e.b === c)).map((e) => (e.a === c ? e.b : e.a));
  // distances along the tree from the start
  const tdist = new Int32Array(N).fill(-1), tprev = new Int32Array(N).fill(-1);
  { const q = [startCell]; tdist[startCell] = 0; while (q.length) { const c = q.shift()!; for (const n of treeAdj(c)) if (tdist[n] < 0) { tdist[n] = tdist[c] + 1; tprev[n] = c; q.push(n); } } }
  let maxD = 0; for (let i = 0; i < N; i++) maxD = Math.max(maxD, tdist[i]);
  let exitCell: number;
  {
    const far = cells.map((_, i) => i).filter((i) => tdist[i] >= (def.type === "chase" ? maxD : Math.max(2, Math.floor(maxD * 0.7))));
    // the lift goes in a top wall: prefer cells whose top neighbour is not the way in
    exitCell = def.type === "chase" ? far.sort((a, b) => tdist[b] - tdist[a])[0] : r.pick(far);
  }
  for (let i = 0; i < N; i++) cells[i].dist = tdist[i];
  const path: number[] = [];
  for (let c = exitCell; c >= 0; c = tprev[c]) path.unshift(c);

  // ---------------------------------------------------------------- keycard doors cut the path into zones
  let keys = def.type === "keys" ? Math.min(def.keys, path.length - 1) : 0;
  if (keys > 0) {
    const L = path.length - 1;
    const at = new Set<number>();
    for (let k = 0; k < keys; k++) {
      let p = Math.max(1, Math.min(L, Math.round(((k + 1) * L) / (keys + 0.6))));
      while (at.has(p) && p < L) p++;
      if (at.has(p)) continue;
      at.add(p);
    }
    const ps = [...at].sort((a, b) => a - b);
    keys = ps.length;
    ps.forEach((p, k) => { const e = edgeAt.get(key(path[p - 1], path[p]))!; e.lock = k; });
  }
  // zones: flood the tree without crossing locked edges
  {
    const zone = new Int32Array(N).fill(-1);
    const flood = (from: number, z: number) => { const q = [from]; zone[from] = z; while (q.length) { const c = q.shift()!; for (const e of edges) { if (!e.tree || e.lock >= 0) continue; const n = e.a === c ? e.b : e.b === c ? e.a : -1; if (n >= 0 && zone[n] < 0) { zone[n] = z; q.push(n); } } } };
    flood(startCell, 0);
    for (const e of edges.filter((x) => x.lock >= 0).sort((a, b) => a.lock - b.lock)) { const far = tdist[e.a] > tdist[e.b] ? e.a : e.b; if (zone[far] < 0) flood(far, e.lock + 1); }
    for (let i = 0; i < N; i++) cells[i].zone = Math.max(0, zone[i]);
  }
  // loops: extra doorways between neighbours of the same zone
  {
    const braid = def.type === "chase" ? 0.08 : def.type === "shift" ? PW.braid + 0.35 : PW.braid;
    const want = Math.round(N * braid);
    const cand: [number, number][] = [];
    for (let c = 0; c < N; c++) for (const n of nbrs(c)) if (n > c && !edgeAt.has(key(c, n)) && cells[c].zone === cells[n].zone) cand.push([c, n]);
    r.shuffle(cand);
    for (let k = 0; k < Math.min(want, cand.length); k++) { const [a, b] = cand[k]; const e: Edge = { a, b, tree: false, lock: -1, merge: false, shift: 0 }; edges.push(e); edgeAt.set(key(a, b), e); }
    // Shifting Halls: half the loops are open in phase A only, and new doorways open in phase B only
    if (def.type === "shift") {
      const loops = edges.filter((e) => !e.tree);
      for (const e of loops) if (r.chance(0.5)) e.shift = 1;
      const nA = loops.filter((e) => e.shift === 1).length;
      const more: [number, number][] = [];
      for (let c = 0; c < N; c++) for (const n of nbrs(c)) if (n > c && !edgeAt.has(key(c, n))) more.push([c, n]);
      r.shuffle(more);
      for (let k = 0; k < Math.max(2, nA) && k < more.length; k++) { const [a, b] = more[k]; const e: Edge = { a, b, tree: false, lock: -1, merge: false, shift: 2 }; edges.push(e); edgeAt.set(key(a, b), e); }
    }
  }
  // halls and rooms
  for (let i = 0; i < N; i++) cells[i].hall = i !== startCell && i !== exitCell && r.chance(PW.hall + (def.type === "chase" ? 0.25 : 0));
  // rooms that open into one another (never through a lock, never the lift's wall, never on a shifting edge)
  for (const e of edges) {
    if (e.lock >= 0 || e.shift || cells[e.a].hall || cells[e.b].hall) continue;
    const top = Math.min(e.a, e.b), bot = Math.max(e.a, e.b);
    if (bot - top === C && bot === exitCell) continue;
    e.merge = r.chance(PW.merge);
  }

  // ---------------------------------------------------------------- carve
  const set = (x: number, y: number, v: number) => { if (x > 0 && y > 0 && x < W - 1 && y < H - 1) t[y * W + x] = v; };
  const hallW = (c: Cell) => { const n = c.x1 - c.x0 + 1; return n >= 7 ? 3 : n >= 5 ? (((c.cx * 7 + c.cy * 3 + def.seed) & 3) === 0 ? 1 : 3) : 1; };
  const span = (c: Cell, w: number) => { const n = c.x1 - c.x0 + 1, o = Math.floor((n - w) / 2); return [o, o + w - 1]; };
  for (let i = 0; i < N; i++) {
    const c = cells[i];
    if (!c.hall) { for (let y = c.y0; y <= c.y1; y++) for (let x = c.x0; x <= c.x1; x++) { set(x, y, FLOOR); cellOf[y * W + x] = i; } continue; }
    // a hall: a centre square and a corridor to each joined side
    const w = hallW(c), [a, b] = span(c, w);
    const conn = edges.filter((e) => e.a === i || e.b === i);
    const fill = (x0: number, y0: number, x1: number, y1: number) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { set(x, y, FLOOR); cellOf[y * W + x] = i; } };
    fill(c.x0 + a, c.y0 + a, c.x0 + b, c.y0 + b);
    for (const e of conn) {
      const n = e.a === i ? e.b : e.a, dx = cells[n].cx - c.cx, dy = cells[n].cy - c.cy;
      if (dx === 1) fill(c.x0 + a, c.y0 + a, c.x1, c.y0 + b);
      if (dx === -1) fill(c.x0, c.y0 + a, c.x0 + b, c.y0 + b);
      if (dy === 1) fill(c.x0 + a, c.y0 + a, c.x0 + b, c.y1);
      if (dy === -1) fill(c.x0 + a, c.y0, c.x0 + b, c.y0 + b);
    }
  }
  const doors: Door[] = [];
  const shiftA: number[] = [], shiftB: number[] = [];
  const keep = new Uint8Array(W * H);
  for (const e of edges) {
    const A = cells[Math.min(e.a, e.b)], B = cells[Math.max(e.a, e.b)];
    const horiz = B.cx !== A.cx; // the wall between them is vertical (x fixed)
    const wallX = B.x0 - 1, wallY = B.y0 - 1;
    const n = A.x1 - A.x0 + 1;
    let o0: number, o1: number;
    if (e.merge) { o0 = 0; o1 = n - 1; }
    else if (A.hall || B.hall) { const hc = A.hall ? A : B, w = hallW(hc); [o0, o1] = span(hc, w); }
    else if (e.lock >= 0) { o0 = o1 = Math.floor(n / 2) + r.int(-1, 1); }
    else { const w = Math.min(n, r.pick([1, 2, 2, 3, 3])); o0 = r.int(0, n - w); o1 = o0 + w - 1; }
    for (let k = o0; k <= o1; k++) {
      const x = horiz ? wallX : A.x0 + k, y = horiz ? A.y0 + k : wallY, i = y * W + x;
      if (e.lock >= 0) { t[i] = DOOR; doors.push({ x, y, key: e.lock, open: 0 }); }
      else if (e.shift === 2) { shiftB.push(i); }
      else { t[i] = FLOOR; if (e.shift === 1) shiftA.push(i); }
      cellOf[i] = Math.min(e.a, e.b);
      // keep the tiles either side of a doorway clear
      if (horiz) { keep[i - 1] = 1; keep[i + 1] = 1; } else { keep[i - W] = 1; keep[i + W] = 1; }
      keep[i] = 1;
    }
  }
  // hall corridors stay clear
  for (let i = 0; i < W * H; i++) { const c = cellOf[i]; if (c >= 0 && cells[c].hall) keep[i] = 1; }

  // ---------------------------------------------------------------- the lift (in the exit room's top wall)
  const X = cells[exitCell];
  let lift = { x: X.x0 + 1, y: X.y0 - 1, px: X.x0 + 1, py: X.y0 };
  {
    const opts: number[] = [];
    for (let x = X.x0 + 1; x <= X.x1 - 1; x++) if (t[(X.y0 - 1) * W + x] === WALL && t[(X.y0 - 1) * W + x - 1] === WALL && t[(X.y0 - 1) * W + x + 1] === WALL) opts.push(x);
    if (!opts.length) for (let x = X.x0; x <= X.x1; x++) if (t[(X.y0 - 1) * W + x] === WALL) opts.push(x);
    const lx = opts.length ? r.pick(opts) : X.x0 + Math.floor((X.x1 - X.x0) / 2);
    t[(X.y0 - 1) * W + lx] = WALL;
    lift = { x: lx, y: X.y0 - 1, px: lx, py: X.y0 };
    keep[X.y0 * W + lx] = 1; keep[(X.y0 + 1) * W + lx] = 1;
  }
  const S = cells[startCell];
  const start = { x: Math.floor((S.x0 + S.x1) / 2) + 0.5, y: Math.floor((S.y0 + S.y1) / 2) + 0.5 };
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) keep[(Math.floor(start.y) + dy) * W + Math.floor(start.x) + dx] = 1;

  // ---------------------------------------------------------------- furniture (never cutting the floor in two)
  const block = new Int16Array(W * H);
  const props: Prop[] = [];
  // (on a Shifting Halls floor the furniture must leave every place reachable in both phases: check with the
  // phase-A-only doorways shut)
  for (const i of shiftA) t[i] = WALL;
  const dist = new Int32Array(W * H), q = new Int32Array(W * H);
  const pass = (i: number) => (t[i] === FLOOR || t[i] === DOOR) && !block[i];
  const reachCount = () => { bfs(W, H, pass, Math.floor(start.y) * W + Math.floor(start.x), dist, q); let n = 0; for (let i = 0; i < W * H; i++) if (dist[i] >= 0) n++; return n; };
  let reach = reachCount();
  const free = (x: number, y: number, w: number, h: number, pad = false) => {
    for (let yy = y - (pad ? 1 : 0); yy < y + h + (pad ? 1 : 0); yy++) for (let xx = x - (pad ? 1 : 0); xx < x + w + (pad ? 1 : 0); xx++) {
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) return false;
      const i = yy * W + xx;
      const inner = xx >= x && xx < x + w && yy >= y && yy < y + h;
      if (inner && (t[i] !== FLOOR || block[i] || keep[i])) return false;
      if (!inner && pad && block[i]) return false;
    }
    return true;
  };
  const place = (kind: PropKind, x: number, y: number, w: number, h: number, tall: boolean, nook = false, pad = false): Prop | null => {
    if (!free(x, y, w, h, pad)) return null;
    if (nook) { const fi = (y + h) * W + x; if (y + h >= H || t[fi] !== FLOOR || block[fi]) return null; }
    const id = props.length;
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) block[yy * W + xx] = id + 1;
    const n = reachCount();
    if (n !== reach - w * h) { for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) block[yy * W + xx] = 0; return null; }
    reach = n;
    const p: Prop = { id, kind, x, y, w, h, tall, v: r.int(0, 7), nook, fx: x + 0.5, fy: y + h + 0.5 };
    props.push(p);
    if (nook) keep[(y + h) * W + x] = 1;
    return p;
  };
  const stub = (x: number, y: number, w: number, h: number) => {
    if (!free(x, y, w, h, true)) return false;
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) t[yy * W + xx] = WALL;
    const n = reachCount();
    if (n !== reach - w * h) { for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) t[yy * W + xx] = FLOOR; return false; }
    reach = n; return true;
  };
  const water = (x: number, y: number, w: number, h: number) => {
    if (!free(x, y, w, h, true)) return false;
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) t[yy * W + xx] = WATER;
    const n = reachCount();
    if (n !== reach - w * h) { for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) t[yy * W + xx] = FLOOR; return false; }
    reach = n; return true;
  };
  const rooms = cells.map((c, i) => ({ c, i })).filter(({ c }) => !c.hall);
  const LAYOUTS: Layout[] = ["stubs", "cubicles", "pillars", "planters", "lockers", "racks", "pits", "plants", "machines", "beds", "cabins", "shelves", "seats"];
  for (const { c, i } of rooms) {
    const lay: Layout = PW.layout === "mixed" ? LAYOUTS[(i * 7 + def.seed) % LAYOUTS.length] : PW.layout;
    const w = c.x1 - c.x0 + 1, h = c.y1 - c.y0 + 1;
    const rx = (a = 0, b = 0) => c.x0 + r.int(a, w - 1 - b), ry = (a = 0, b = 0) => c.y0 + r.int(a, h - 1 - b);
    const tries = (n: number, f: () => unknown) => { for (let k = 0; k < n; k++) f(); };
    if (i === startCell) continue;
    switch (lay) {
      case "stubs": tries(3, () => { const horiz = r.chance(0.5), L = r.int(1, 3); stub(rx(1, horiz ? L : 1), ry(1, horiz ? 1 : L), horiz ? L : 1, horiz ? 1 : L); }); break;
      case "pools": if (w >= 5 && h >= 5 && r.chance(0.8)) water(c.x0 + 1 + r.int(0, 1), c.y0 + 1 + r.int(0, 1), w - 3 - r.int(0, 1), h - 3 - r.int(0, 1)); tries(2, () => place("lounger", rx(), ry(), 1, 1, false)); break;
      case "cubicles": for (let y = c.y0 + 1; y < c.y1; y += 2) for (let x = c.x0 + 1; x < c.x1; x += 3) { if (r.chance(0.7)) place("partition", x, y, 2, 1, false); } tries(2, () => place("desk", rx(), ry(), 1, 1, false)); break;
      case "pillars": for (let y = c.y0 + 1; y < c.y1; y += 3) for (let x = c.x0 + 1; x < c.x1; x += 3) place("pillar", x, y, 1, 1, true); tries(2, () => place("car", rx(0, 1), ry(), 2, 1, false, r.chance(0.5))); break;
      case "planters": tries(3, () => place(r.chance(0.6) ? "planter" : "bench", rx(1, 1), ry(1, 1), r.chance(0.5) ? 2 : 1, 1, false, false, true)); if (w >= 6 && h >= 6 && r.chance(0.4)) place("fountain", c.x0 + Math.floor(w / 2) - 1, c.y0 + Math.floor(h / 2) - 1, 2, 2, false); break;
      case "lockers": for (let x = c.x0 + 1; x < c.x1; x++) if (r.chance(0.5)) place("locker", x, c.y0, 1, 1, true, r.chance(0.35)); for (let y = c.y0 + 2; y < c.y1 - 1; y += 2) for (let x = c.x0 + 1; x < c.x1; x += 2) if (r.chance(0.55)) place("desk", x, y, 1, 1, false); break;
      case "doors": tries(2, () => place(r.chance(0.5) ? "bed" : "cart", rx(1, 2), ry(1, 1), r.chance(0.6) ? 2 : 1, 1, false)); break;
      case "racks": for (let x = c.x0 + 1; x < c.x1; x += 2) { const y0 = c.y0 + r.int(0, 1), L = h - 2 - r.int(0, 1); if (L >= 2 && r.chance(0.8)) place("rack", x, y0, 1, L, true); } break;
      case "pits": tries(2, () => place("pit", rx(1, 2), ry(1, 2), 2, 2, false, false, true)); tries(2, () => place("crate", rx(), ry(), 1, 1, false)); break;
      case "plants": tries(5, () => place("plant", rx(), ry(), 1, 1, true, false, true)); break;
      case "machines": for (let x = c.x0; x <= c.x1; x++) if (r.chance(0.6)) place("machine", x, c.y0, 1, 1, false, r.chance(0.2)); tries(2, () => place("counter", rx(1, 2), ry(2, 1), 2, 1, false)); break;
      case "platform": tries(3, () => place(r.chance(0.5) ? "bench" : "pillar", rx(1, 1), ry(1, 1), 1, 1, r.chance(0.3), false, true)); break;
      case "beds": for (let x = c.x0 + 1; x < c.x1; x += 2) if (r.chance(0.6)) place("bed", x, c.y0, 1, 2, false); break;
      case "cabins": tries(3, () => place(r.chance(0.5) ? "sofa" : "table", rx(1, 2), ry(1, 1), r.chance(0.5) ? 2 : 1, 1, false, false, true)); break;
      case "shelves": for (let y = c.y0 + 1; y < c.y1; y += 2) { const x0 = c.x0 + r.int(0, 1), L = w - 2 - r.int(0, 1); if (L >= 2 && r.chance(0.85)) place("shelf", x0, y, L, 1, true); } break;
      case "baths": if (w >= 5 && h >= 5 && r.chance(0.7)) water(c.x0 + 1, c.y0 + 1, w - 3, Math.max(2, h - 4)); tries(2, () => place("bench", rx(), ry(), 2, 1, false)); break;
      case "seats": for (let y = c.y0 + 1; y < c.y1; y += 2) for (let x = c.x0; x <= c.x1 - 1; x += 3) if (r.chance(0.85)) place("seat", x, y, 2, 1, false); break;
      case "belts": tries(3, () => place("crate", rx(), ry(), 1, 1, true, false, true)); break;
      case "mixed": break;
    }
  }
  // hiding places along the walls (a cabinet, a locker, a booth: the world names it)
  {
    const want = Math.max(2, Math.round((rooms.length * 0.7 + 1) * def.hide));
    let got = props.filter((p) => p.nook).length;
    for (let k = 0; k < 220 && got < want; k++) {
      const c = cells[r.int(0, N - 1)];
      if (c.zone > 0 && r.chance(0.3)) continue;
      const x = c.x0 + r.int(0, c.x1 - c.x0), y = c.y0;
      if (t[(y - 1) * W + x] !== WALL) continue;
      if (Math.abs(x - start.x) + Math.abs(y - start.y) < 3) continue;
      const p = place("nook", x, y, 1, 1, true, true);
      if (p) got++;
    }
  }
  for (const p of props) { if (p.nook) { p.fx = p.x + 0.5; p.fy = p.y + p.h + 0.5; } }
  for (const i of shiftA) t[i] = FLOOR;

  // ---------------------------------------------------------------- lamps: one in each room, some dead or flickering
  const lamps: Lamp[] = [];
  const merged = (a: number, dx: number, dy: number) => { const c = cells[a], nx = c.cx + dx, ny = c.cy + dy; if (nx < 0 || ny < 0 || nx >= C || ny >= R) return false; const e = edgeAt.get(key(a, ci(nx, ny))); return !!e && e.merge; };
  for (let i = 0; i < N; i++) {
    const c = cells[i];
    const on = i === startCell ? def.type !== "blackout" : r.chance(c.hall ? def.lit * 0.7 : def.lit);
    const clip: [number, number, number, number] = [c.x0 - (merged(i, -1, 0) ? 1 : 0), c.y0 - (merged(i, 0, -1) ? 1 : 0), c.x1 + 1 + (merged(i, 1, 0) ? 1 : 0), c.y1 + 1 + (merged(i, 0, 1) ? 1 : 0)];
    lamps.push({ x: (c.x0 + c.x1 + 1) / 2, y: (c.y0 + c.y1 + 1) / 2, r: (c.x1 - c.x0 + 1) * 0.72 + 0.6, clip, on, flick: r.chance(PW.flicker) ? r.range(0.3, 1) : 0, dead: !on });
  }

  // ---------------------------------------------------------------- where things can go
  bfs(W, H, pass, Math.floor(start.y) * W + Math.floor(start.x), dist, q);
  const spots = (cellIdx: number, minD = 5): Pt[] => {
    const c = cells[cellIdx], out: Pt[] = [];
    for (let y = c.y0; y <= c.y1; y++) for (let x = c.x0; x <= c.x1; x++) { const i = y * W + x; if (t[i] === FLOOR && !block[i] && dist[i] >= minD) out.push({ x: x + 0.5, y: y + 0.5 }); }
    return out;
  };
  const used = new Set<number>();
  const takeIn = (cellIdx: number, minD = 5): Pt | null => {
    const s = spots(cellIdx, minD).filter((p) => !used.has(Math.floor(p.y) * W + Math.floor(p.x)) && !(Math.floor(p.x) === lift.px && Math.abs(Math.floor(p.y) - lift.py) <= 1));
    if (!s.length) return null;
    const p = r.pick(s);
    used.add(Math.floor(p.y) * W + Math.floor(p.x));
    // nothing right next to another thing
    for (const [dx, dy] of DIRS) used.add((Math.floor(p.y) + dy) * W + Math.floor(p.x) + dx);
    return p;
  };
  const cellOrder = (zone = -1, avoid: number[] = []) => r.shuffle(cells.map((_, i) => i).filter((i) => (zone < 0 || cells[i].zone === zone) && !avoid.includes(i)));
  const items: Item[] = [];
  const addItem = (kind: ItemKind, p: Pt | null, idx = 0) => { if (p) items.push({ id: items.length, kind, x: p.x, y: p.y, idx, taken: false }); return !!p; };
  /** spread n things over different cells (far ones first in the order, the start room last) */
  const spread = (kind: ItemKind, n: number, minD = 6, zone = -1) => {
    let order = cellOrder(zone, [startCell]);
    order.sort((a, b) => cells[b].dist - cells[a].dist + r.range(-2.5, 2.5));
    let k = 0, guard = 0;
    while (k < n && guard < 400) { guard++; const cIdx = order[(k + guard) % Math.max(1, order.length)]; if (cIdx === undefined) break; if (addItem(kind, takeIn(cIdx, minD))) k++; if (guard % order.length === 0) order = r.shuffle(order); }
    return k;
  };
  if (def.glimmers) spread("glimmer", def.glimmers, def.n <= 2 ? 4 : 6);
  if (keys) for (let k = 0; k < keys; k++) {
    const zc = cellOrder(k).sort((a, b) => (treeAdj(b).length === 1 ? 1 : 0) - (treeAdj(a).length === 1 ? 1 : 0) + r.range(-0.6, 0.6));
    let ok = false;
    for (const cIdx of zc) if (cIdx !== startCell || zc.length === 1) { if (addItem("key", takeIn(cIdx, 4), k)) { ok = true; break; } }
    if (!ok) for (const cIdx of zc) if (addItem("key", takeIn(cIdx, 1), k)) break;
  }
  if (def.fuses) spread("fuse", def.fuses, 6);
  let box: Pt | null = null;
  if (def.type === "blackout") { box = takeIn(exitCell, 0) ?? takeIn(path[Math.max(0, path.length - 2)], 0); }
  const breakers: Pt[] = [];
  if (def.type === "boss") {
    const order = cellOrder(-1, [startCell, exitCell]).sort((a, b) => cells[b].dist - cells[a].dist);
    const thirds = [order.slice(0, Math.ceil(order.length / 3)), order.slice(Math.ceil(order.length / 3), Math.ceil((order.length * 2) / 3)), order.slice(Math.ceil((order.length * 2) / 3))];
    for (const th of thirds) { for (const cIdx of r.shuffle(th.slice())) { const p = takeIn(cIdx, 5); if (p) { breakers.push(p); break; } } }
  }
  const beacons: Pt[] = [];
  if (def.beacons) {
    let from = startCell;
    for (let k = 0; k < def.beacons; k++) {
      const fc = cells[from];
      const off = (i: number) => Math.abs(Math.abs(cells[i].cx - fc.cx) + Math.abs(cells[i].cy - fc.cy) - 3) + r.range(0, 1.5);
      const order = cellOrder(-1, [startCell]).filter((i) => !beacons.some((b) => cellOf[Math.floor(b.y) * W + Math.floor(b.x)] === i)).map((i) => ({ i, o: off(i) })).sort((a, b) => a.o - b.o).map((x) => x.i);
      for (const cIdx of order) { const p = takeIn(cIdx, 4); if (p) { beacons.push(p); from = cIdx; break; } }
    }
  }
  spread("battery", def.batteries, 6);
  spread("flare", def.flares, 8);
  if (def.hearts) spread("heart", def.hearts, 10);
  spread("token", def.tokens, 3);

  // ---------------------------------------------------------------- safe lamps (you wake up at the last one you passed)
  const safes: Pt[] = [{ x: start.x, y: start.y }];
  {
    const step = Math.max(2, Math.round(path.length / 3));
    for (let k = step; k < path.length - 1; k += step) { const p = takeIn(path[k], 0); if (p) safes.push(p); }
    for (const cIdx of cellOrder(-1, [startCell, exitCell])) {
      if (safes.length > 2 + Math.round(N / 6)) break;
      const c = cells[cIdx];
      if (safes.some((s) => Math.hypot(s.x - (c.x0 + c.x1) / 2, s.y - (c.y0 + c.y1) / 2) < cs * 1.8)) continue;
      const p = takeIn(cIdx, 0); if (p) safes.push(p);
    }
  }
  // where things start out: far from you
  const spawns: Pt[] = [];
  for (let i = 0; i < N; i++) {
    if (i === startCell) continue;
    const s = spots(i, 0).filter((p) => dist[Math.floor(p.y) * W + Math.floor(p.x)] >= Math.min(14, maxD * cs * 0.5));
    if (s.length) spawns.push(r.pick(s));
  }
  if (!spawns.length) for (let i = 0; i < N; i++) if (i !== startCell) { const s = spots(i, 0); if (s.length) spawns.push(r.pick(s)); }

  // ---------------------------------------------------------------- hazards
  const haz: Haz[] = [];
  const hazAt = new Int16Array(W * H);
  if (def.haz > 0 && PW.hazard !== "none") {
    const kind = PW.hazard;
    const nCells = Math.round(N * (0.18 + def.haz * 0.4));
    const clearOf = (x: number, y: number, w: number, h: number, soft: boolean) => {
      for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
        const i = yy * W + xx;
        if (xx <= 0 || yy <= 0 || xx >= W - 1 || yy >= H - 1) return false;
        if (t[i] !== FLOOR || block[i] || hazAt[i]) return false;
        if (Math.abs(xx + 0.5 - start.x) + Math.abs(yy + 0.5 - start.y) < 5) return false;
        if (xx === lift.px && Math.abs(yy - lift.py) <= 1) return false;
        if (!soft && items.some((it) => Math.floor(it.x) === xx && Math.floor(it.y) === yy)) return false;
        if (!soft && safes.some((s) => Math.floor(s.x) === xx && Math.floor(s.y) === yy)) return false;
      }
      return true;
    };
    const add = (k: Haz["kind"], x: number, y: number, w: number, h: number, dir = 0) => {
      const id = haz.length;
      const period = k === "sparks" ? r.range(2.9, 3.9) - def.d * 0.4 : k === "steam" ? r.range(3.1, 4.0) - def.d * 0.45 : k === "train" ? r.range(8, 11) - def.d * 1.5 : 0;
      const dur = k === "sparks" ? 0.7 + Math.min(1, def.d) * 0.2 : k === "steam" ? 0.9 + Math.min(1, def.d) * 0.3 : k === "train" ? 0.9 : 0;
      haz.push({ id, kind: k, x, y, w, h, dir, period: Math.max(dur + (k === "train" ? 4.5 : 1.7), period), phase: r.range(0, 10), dur, on: false, warn: false, t: 0 });
      for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) hazAt[yy * W + xx] = id + 1;
    };
    const order = cellOrder(-1, [startCell]).slice(0, nCells);
    for (const cIdx of order) {
      const c = cells[cIdx], w = c.x1 - c.x0 + 1, h = c.y1 - c.y0 + 1;
      for (let tr = 0; tr < 8; tr++) {
        if (kind === "puddle" || kind === "ice") {
          const pw = r.int(2, kind === "ice" ? 4 : 3), ph = r.int(2, 3), x = c.x0 + r.int(0, Math.max(0, w - pw)), y = c.y0 + r.int(0, Math.max(0, h - ph));
          if (clearOf(x, y, pw, ph, true)) { add(kind, x, y, pw, ph); break; }
        } else if (kind === "sparks" || kind === "steam") {
          const horiz = r.chance(0.5), L = kind === "steam" ? 1 : r.int(1, 2), x = c.x0 + r.int(0, w - (horiz ? L : 1)), y = c.y0 + r.int(0, h - (horiz ? 1 : L));
          if (clearOf(x, y, horiz ? L : 1, horiz ? 1 : L, false)) { add(kind, x, y, horiz ? L : 1, horiz ? 1 : L); if (r.chance(def.haz * 0.4)) continue; break; }
        } else if (kind === "conveyor") {
          // a belt along the room (pushes you along it)
          const horiz = r.chance(0.5), L = Math.max(3, (horiz ? w : h) - r.int(0, 2)), x = horiz ? c.x0 + r.int(0, w - L) : c.x0 + r.int(0, w - 1), y = horiz ? c.y0 + r.int(0, h - 1) : c.y0 + r.int(0, h - L);
          if (clearOf(x, y, horiz ? L : 1, horiz ? 1 : L, true)) { add("conveyor", x, y, horiz ? L : 1, horiz ? 1 : L, horiz ? (r.chance(0.5) ? 1 : 3) : r.chance(0.5) ? 2 : 0); break; }
        } else if (kind === "train") {
          // a lane straight across the room; a train runs it now and then (lights warn you)
          if (c.hall) break;
          const y = c.y0 + r.int(1, h - 2);
          if (clearOf(c.x0, y, w, 1, true)) { add("train", c.x0, y, w, 1, r.chance(0.5) ? 1 : 3); break; }
        }
      }
    }
  }

  // ---------------------------------------------------------------- The Chase: arrows along the way
  const arrows: { x: number; y: number; a: number }[] = [];
  if (def.type === "chase") {
    const lp = lift.py * W + lift.px;
    bfs(W, H, pass, lp, dist, q);
    let i = Math.floor(start.y) * W + Math.floor(start.x), k = 0;
    while (dist[i] > 0 && k < 2000) {
      const x = i % W, y = (i / W) | 0;
      let nx = -1;
      for (const [dx, dy] of DIRS) { const j = (y + dy) * W + x + dx; if (dist[j] === dist[i] - 1) { nx = j; break; } }
      if (nx < 0) break;
      if (k % 4 === 2) arrows.push({ x: x + 0.5, y: y + 0.5, a: Math.atan2(((nx / W) | 0) - y, (nx % W) - x) });
      i = nx; k++;
    }
  }
  // stains and marks on the floor
  const decals: Level["decals"] = [];
  for (let k = 0; k < Math.round(W * H * 0.02); k++) { const x = r.int(1, W - 2), y = r.int(1, H - 2); if (t[y * W + x] === FLOOR) decals.push({ x: x + r.range(0, 1), y: y + r.range(0, 1), k: r.int(0, 3), s: r.range(0.4, 1.3), a: r.range(0, Math.PI * 2) }); }

  return {
    W, H, t, block, hazAt, cellOf, cells, cols: C, rows: R, cs, props, items, lamps, doors, haz,
    start, startCell, lift, exitCell, box, breakers, beacons, safes, spawns, arrows, shiftA, shiftB, keys, decals,
  };
}

/** a tile's centre is on the floor and free */
export function walkable(L: Level, x: number, y: number) {
  if (x < 0 || y < 0 || x >= L.W || y >= L.H) return false;
  const i = y * L.W + x;
  return L.t[i] === FLOOR && !L.block[i];
}
