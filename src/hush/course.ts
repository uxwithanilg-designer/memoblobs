// Hushwater — the level builder. A stage is one flooded room: you come in on the deck by the door, and a winding line
// of stepping places crosses the water to the waterslide on the far deck — square tiles on their pillars, walkways,
// float lines (beams), floating mats, tiles that sink when you stand on them, tiles that slide to and fro, glass that
// cracks, diving boards that fling you far, checkpoints with a lamp, valves on side paths, and in a current the mats
// that drift across on the flow. Every jump is checked against the real physics (physics.ts) with a margin for the
// stage's difficulty, and nothing is placed where it would crowd another piece. Then the room is fitted round it:
// walls, ceiling and lamps, columns standing in the water (where the Murk likes to hide), props, pearls and boosts.
import { Rng, clamp } from "./core";
import { BOARD_V, canJump, designLead, designSpeed, maxGap } from "./physics";
import type { StageDef } from "./stages";
import { WORLDS, type Prop } from "./worlds";

export type PKind = "deck" | "tile" | "walk" | "beam" | "float" | "sink" | "move" | "crumble" | "board" | "check" | "valve" | "exit" | "drift";
export interface Rect { x0: number; x1: number; z0: number; z1: number }
export interface Motion { ax: 0 | 2; amp: number; period: number; phase: number }
export interface Lane { ax: 0 | 2; v: number; lo: number; hi: number; size: number; at: number; mats: number[] }
export interface Plat extends Rect {
  id: number; kind: PKind; top: number;
  /** slabs (mats, beams, drifting mats) are thin; everything else stands on the pool floor */
  slab: boolean;
  mv: Motion | null; lane: number; lanePh: number;
  /** live: the offset from the rest place, and how far it moved this step (riders move with it) */
  ox: number; oy: number; oz: number; dx: number; dy: number; dz: number;
  /** live: 0 resting, 1 triggered (shaking), 2 down (sunk / broken), 3 coming back */
  st: 0 | 1 | 2 | 3; t: number; solid: boolean; stood: number;
  /** index on the main path (-1 off it) */
  main: number;
  valve: number; lit: boolean;
}
export interface Item { kind: "pearl" | "flare" | "glow" | "leap"; x: number; y: number; z: number; plat: number; got: boolean }
export interface Column { x: number; z: number; r: number; top: number; kind: "column" | "rock" | "pile" }
export interface PropAt { kind: Prop | "door" | "slide" | "gate" | "lamp"; x: number; y: number; z: number; ry: number; s: number; seed: number }
export interface Course {
  plats: Plat[]; path: number[]; seq: number[]; spurs: number[][]; lanes: Lane[];
  start: { x: number; y: number; z: number; yaw: number };
  startPlat: number; exitPlat: number;
  slide: { x: number; y: number; z: number; yaw: number };
  checks: number[]; valves: number[];
  items: Item[]; columns: Column[]; props: PropAt[]; hides: { x: number; z: number }[];
  room: { x0: number; x1: number; z0: number; z1: number; ceil: number };
  lamps: { x0: number; z0: number; sx: number; sz: number; lx: number; lz: number; single: boolean };
}

export const rectGap = (a: Rect, b: Rect) => Math.hypot(Math.max(0, b.x0 - a.x1, a.x0 - b.x1), Math.max(0, b.z0 - a.z1, a.z0 - b.z1));
/** the platform's rect where it is now */
export const prect = (p: Plat): Rect => ({ x0: p.x0 + p.ox, x1: p.x1 + p.ox, z0: p.z0 + p.oz, z1: p.z1 + p.oz });
export const ptop = (p: Plat) => p.top + p.oy;
export const pcx = (p: Plat) => (p.x0 + p.x1) / 2 + p.ox;
export const pcz = (p: Plat) => (p.z0 + p.z1) / 2 + p.oz;
/** how far (x, z) is outside the platform's rect now (0 = inside) */
export function outside(p: Plat, x: number, z: number) {
  const dx = Math.max(0, p.x0 + p.ox - x, x - (p.x1 + p.ox)), dz = Math.max(0, p.z0 + p.oz - z, z - (p.z1 + p.oz));
  return Math.hypot(dx, dz);
}
/** the point of the platform's rect nearest to (x, z), pulled `inset` metres inside */
export function nearestIn(p: Plat, x: number, z: number, inset: number): [number, number] {
  const x0 = p.x0 + p.ox, x1 = p.x1 + p.ox, z0 = p.z0 + p.oz, z1 = p.z1 + p.oz;
  const ix = Math.min(inset, (x1 - x0) / 2), iz = Math.min(inset, (z1 - z0) / 2);
  return [clamp(x, x0 + ix, x1 - ix), clamp(z, z0 + iz, z1 - iz)];
}

type Dir = [number, number];
const PLUS_Z: Dir = [0, 1];

class Builder {
  plats: Plat[] = []; path: number[] = []; dirs: Dir[] = []; spurs: number[][] = []; lanes: Lane[] = [];
  blocks: Rect[] = []; skipBlock: Rect | null = null;
  cur!: Plat; dir: Dir = PLUS_Z; runX = 0;
  readonly speed: number; readonly lead: number; readonly halfW: number;
  readonly def: StageDef; readonly r: Rng;
  constructor(def: StageDef, r: Rng) {
    this.def = def; this.r = r;
    this.speed = designSpeed(def.d, false); this.lead = designLead(def.d);
    this.halfW = 4.5 + 5 * def.d + r.range(0, 2.5);
  }
  add(rc: Rect, top: number, kind: PKind, o: Partial<Plat> = {}): Plat {
    const p: Plat = {
      id: this.plats.length, kind, top, ...rc, slab: kind === "float" || kind === "beam" || kind === "drift" || kind === "board", mv: null, lane: -1, lanePh: 0,
      ox: 0, oy: 0, oz: 0, dx: 0, dy: 0, dz: 0, st: 0, t: 0, solid: true, stood: 0, main: -1, valve: -1, lit: false, ...o,
    };
    this.plats.push(p);
    return p;
  }
  /** nothing within `pad` metres of this rect (movers checked over their whole sweep) */
  free(rc: Rect, pad: number, skip: Plat[], mv: Motion | null = null): boolean {
    const ex = mv && mv.ax === 0 ? mv.amp : 0, ez = mv && mv.ax === 2 ? mv.amp : 0;
    const a = { x0: rc.x0 - ex, x1: rc.x1 + ex, z0: rc.z0 - ez, z1: rc.z1 + ez };
    for (const p of this.plats) {
      if (skip.includes(p) || p.kind === "drift") continue;
      const px = p.mv && p.mv.ax === 0 ? p.mv.amp : 0, pz = p.mv && p.mv.ax === 2 ? p.mv.amp : 0;
      const b = { x0: p.x0 - px, x1: p.x1 + px, z0: p.z0 - pz, z1: p.z1 + pz };
      if (rectGap(a, b) < pad) return false;
    }
    for (const b of this.blocks) if (b !== this.skipBlock && rectGap(a, b) < pad) return false;
    return true;
  }
  /** the rect of the next piece along `dir`: `gap` after the current one, `len` long, `w` wide, `lat` sideways */
  rectNext(from: Rect, dir: Dir, gap: number, len: number, w: number, lat: number): Rect {
    if (dir[1] !== 0) {
      const z0 = (dir[1] > 0 ? from.z1 + gap : from.z0 - gap - len), cx = (from.x0 + from.x1) / 2 + lat;
      return { x0: cx - w / 2, x1: cx + w / 2, z0, z1: z0 + len };
    }
    const x0 = dir[0] > 0 ? from.x1 + gap : from.x0 - gap - len, cz = (from.z0 + from.z1) / 2 + lat;
    return { x0, x1: x0 + len, z0: cz - w / 2, z1: cz + w / 2 };
  }
  latWidth(rc: Rect, dir: Dir) { return dir[1] !== 0 ? rc.x1 - rc.x0 : rc.z1 - rc.z0; }
  /** a fair jump from the current piece to a rect at `top` (the launch speed off a diving board) */
  fair(rc: Rect, top: number, slack = 1): boolean {
    const v = this.cur.kind === "board" ? BOARD_V : undefined;
    const g = rectGap(this.cur, rc);
    return canJump(g / slack, top - this.cur.top, this.speed, this.lead, v);
  }
}

const SIZE: Partial<Record<PKind, [number, number]>> = { float: [1.55, 1.55], check: [2.6, 2.6], valve: [1.9, 1.9], board: [0.75, 2.6] };

function pickKind(b: Builder, i: number): PKind {
  const d = b.def, r = b.r, prev = b.cur.kind;
  if (i < 2) return i === 1 && d.walk > 0 && r.chance(0.4) ? "walk" : "tile";
  const afterRisky = prev === "sink" || prev === "crumble" || prev === "drift";
  const opts: [PKind, number][] = [["tile", 1], ["walk", d.walk], ["float", d.float], ["beam", d.rope], ["sink", d.sink], ["crumble", d.crumble]];
  if (!afterRisky) { opts.push(["move", d.move]); if (prev !== "board" && b.dir[1] > 0) opts.push(["board", d.board]); }
  let t = 0; for (const [, w] of opts) t += w;
  let x = r.range(0, t);
  for (const [k, w] of opts) { x -= w; if (x <= 0) return k; }
  return "tile";
}

function topFor(b: Builder, kind: PKind, i: number): number {
  const d = b.def, r = b.r;
  if (kind === "float" || kind === "drift") return 0.12;
  if (kind === "beam") return 0.14;
  if (kind === "board") return 1.0;
  if (kind === "check") return d.kind === "flood" ? Math.max(0.7, d.floodTo + 0.3) : 0.7;
  if (kind === "valve") return 0.6;
  // floods: the tops climb towards the waterslide, so the water takes the early ones first
  if (d.kind === "flood") return clamp(0.22 + 0.7 * (i / Math.max(1, d.len)) + r.range(-0.08, 0.08), 0.2, 0.92);
  const t = r.range(d.topMin, d.topMax);
  // no big steps up or down after one another
  return clamp(t, b.cur.top - 0.4, b.cur.top + 0.38);
}

/** one more piece on the main path; true if it fit */
function step(b: Builder, i: number, forceKind?: PKind): boolean {
  const d = b.def, r = b.r;
  for (let tries = 0; tries < 14; tries++) {
    const kind: PKind = forceKind ?? (tries > 8 ? "tile" : pickKind(b, i));
    let len: number, w: number;
    const sz = SIZE[kind];
    if (sz) { w = sz[0]; len = sz[1]; }
    else if (kind === "walk") { len = r.range(3, 5.2); w = r.range(1.05, 1.4); }
    else if (kind === "beam") { len = r.range(2.8, 4.4); w = 0.36; }
    else { w = r.range(Math.min(d.tileMin, d.tileMax), Math.max(d.tileMin, d.tileMax)); len = w; }
    if (kind === "board" && b.dir[1] === 0) continue;
    const top = topFor(b, kind, i);
    const fromBoard = b.cur.kind === "board";
    let gMin = 0.55 + 0.55 * d.d, gMax = 1.15 + 1.25 * d.d;
    if (i < 2) { gMin = 0.5; gMax = 0.9 + 0.4 * d.d; }
    if (fromBoard) { gMin = 2.3; gMax = 3.1; }
    if (b.cur.kind === "beam" || kind === "beam") gMax *= 0.8;
    if (b.cur.kind === "sink" || b.cur.kind === "crumble") gMax *= 0.9;
    const v = fromBoard ? BOARD_V : undefined;
    const cap = maxGap(top - b.cur.top, b.speed, b.lead, v) * 0.96;
    gMax = Math.min(gMax, cap); gMin = Math.min(gMin, gMax);
    const gap = r.range(gMin, gMax);
    // sideways: a wiggle, kept inside the room's width, always overlapping the piece before by ~0.6 m
    const cw = b.latWidth(b.cur, b.dir);
    const latMax = Math.max(0, (cw + w) / 2 - 0.65);
    let lat = r.range(-latMax, latMax) * (0.35 + 0.65 * d.d);
    if (b.dir[1] !== 0) {
      const cx = (b.cur.x0 + b.cur.x1) / 2;
      if (cx + lat > b.halfW) lat = -Math.abs(lat); else if (cx + lat < -b.halfW) lat = Math.abs(lat);
    }
    if (kind === "beam" || kind === "board") lat = clamp(lat, -Math.max(0, cw / 2 - 0.5), Math.max(0, cw / 2 - 0.5));
    const rc = b.rectNext(b.cur, b.dir, gap, len, w, lat);
    let mv: Motion | null = null;
    if (kind === "move") mv = { ax: b.dir[1] !== 0 ? 0 : 2, amp: r.range(0.7, 1.1 + 0.5 * d.d), period: r.range(5.2, 3.6) , phase: r.range(0, Math.PI * 2) };
    if (!b.free(rc, 1.0, [b.cur], mv)) continue;
    if (!b.fair(rc, top)) continue;
    const p = b.add(rc, top, kind, { mv, main: b.path.length });
    b.path.push(p.id); b.dirs.push(b.dir); b.cur = p; b.skipBlock = null;
    return true;
  }
  return false;
}

/** a lane of mats drifting across the room on the current (always crossing a +Z stretch) */
function lane(b: Builder): boolean {
  const d = b.def, r = b.r;
  const size = 1.6, gap = r.range(0.7, 1.0 + 0.4 * d.d);
  const rc = b.rectNext(b.cur, PLUS_Z, gap, size, size, 0);
  const strip = { x0: -999, x1: 999, z0: rc.z0, z1: rc.z1 };
  if (!b.free(strip, 1.0, [b.cur])) return false;
  const L: Lane = { ax: 0, v: d.flow * (r.chance(0.5) ? 1 : -1), lo: -b.halfW - 4, hi: b.halfW + 4, size, at: (rc.z0 + rc.z1) / 2, mats: [] };
  const li = b.lanes.length;
  const span = L.hi - L.lo, n = Math.max(3, Math.round(span / r.range(4.2, 5.6)));
  for (let k = 0; k < n; k++) {
    const p = b.add({ x0: -size / 2, x1: size / 2, z0: rc.z0, z1: rc.z1 }, 0.12, "drift", { lane: li, lanePh: k / n, main: -1 });
    L.mats.push(p.id);
  }
  b.lanes.push(L);
  b.blocks.push(strip); b.skipBlock = strip;
  // the path steps "through" the lane: a virtual piece for the next placement, centred where the last tile was
  const cx = (b.cur.x0 + b.cur.x1) / 2;
  const virt: Plat = { ...b.plats[L.mats[0]], x0: cx - size / 2, x1: cx + size / 2, id: -1 - li, kind: "drift", top: 0.12 };
  b.path.push(virt.id); b.dirs.push(PLUS_Z);
  b.cur = virt;
  return true;
}

export function buildCourse(def: StageDef): Course {
  const r = new Rng(def.seed ^ 0x51a7);
  const W = WORLDS[def.w];
  const b = new Builder(def, r);
  // the deck you come in on, against the back wall
  const deckW = 4.6, deckD = 3.4;
  const start = b.add({ x0: -deckW / 2, x1: deckW / 2, z0: -deckD, z1: 0 }, 0.9, "deck", { main: 0 });
  b.path.push(start.id); b.dirs.push(PLUS_Z); b.cur = start;
  const checksAt = def.len >= 14 ? [Math.round(def.len / 3), Math.round((def.len * 2) / 3)] : [Math.round(def.len / 2)];
  const laneAt = def.kind === "current" ? (def.len >= 16 ? [Math.round(def.len * 0.3), Math.round(def.len * 0.68)] : [Math.round(def.len * 0.45)]) : [];
  let lanesLeft = laneAt.length;
  for (let i = 0; i < def.len; i++) {
    // turns: a short run sideways now and then, back to +Z near the walls
    if (b.dir[1] !== 0 && i >= 3 && i < def.len - 2 && b.cur.kind !== "drift" && r.chance(0.1 + 0.16 * def.d)) {
      const cx = (b.cur.x0 + b.cur.x1) / 2;
      b.dir = cx > b.halfW * 0.3 ? [-1, 0] : cx < -b.halfW * 0.3 ? [1, 0] : r.chance(0.5) ? [1, 0] : [-1, 0];
      b.runX = r.int(1, 3);
    } else if (b.dir[1] === 0) {
      const cx = (b.cur.x0 + b.cur.x1) / 2;
      if (--b.runX <= 0 || Math.abs(cx) > b.halfW) b.dir = PLUS_Z;
    }
    if (lanesLeft > 0 && i >= laneAt[laneAt.length - lanesLeft] && b.dir[1] > 0 && i < def.len - 1 && (b.cur.kind === "tile" || b.cur.kind === "walk" || b.cur.kind === "check")) { if (lane(b)) { lanesLeft--; continue; } }
    const ok = step(b, i, checksAt.includes(i) ? "check" : undefined);
    if (!ok) {
      // stuck: turn back to +Z and place a plain tile
      b.dir = PLUS_Z;
      if (!step(b, i, "tile")) break;
    }
  }
  // the far deck with the waterslide (always ahead, +Z)
  if (b.dir[1] === 0 || b.cur.kind === "drift" || b.cur.kind === "board") { b.dir = PLUS_Z; step(b, def.len, "tile"); }
  b.dir = PLUS_Z;
  let exit: Plat | null = null;
  for (let tries = 0; tries < 20 && !exit; tries++) {
    const gap = r.range(0.6, 1.0 + 0.5 * def.d) * (tries > 10 ? 0.6 : 1);
    const lat = r.range(-0.8, 0.8);
    const rc = b.rectNext(b.cur, PLUS_Z, gap, 3.4, 4.6, lat);
    if (!b.free(rc, tries > 12 ? 0.6 : 1.0, [b.cur]) || !b.fair(rc, 0.9)) continue;
    exit = b.add(rc, 0.9, "exit", { main: b.path.length });
  }
  if (!exit) { const rc = b.rectNext(b.cur, PLUS_Z, 0.5, 3.4, 4.6, 0); exit = b.add(rc, 0.9, "exit", { main: b.path.length }); }
  b.path.push(exit.id); b.dirs.push(PLUS_Z);
  const mainIds = b.path.filter((id) => id >= 0);

  // side paths: the valves, and a detour or two with pearls (the forks)
  const valves: number[] = [];
  const spurFrom = (frac: number, n: number, endKind: PKind): number[] | null => {
    const cand = mainIds.map((id) => b.plats[id]).filter((p) => p.main >= 2 && p.main < b.path.length - 2 && (p.kind === "tile" || p.kind === "walk" || p.kind === "check"));
    cand.sort((a, c) => Math.abs(a.main / b.path.length - frac) - Math.abs(c.main / b.path.length - frac));
    for (const root of cand.slice(0, 6)) {
      const md = b.dirs[root.main];
      const sides: Dir[] = md[1] !== 0 ? (r.chance(0.5) ? [[1, 0], [-1, 0]] : [[-1, 0], [1, 0]]) : [PLUS_Z, [0, -1]];
      for (const sd of sides) {
        const saveCur = b.cur, savePlats = b.plats.length;
        b.cur = root;
        const ids: number[] = [];
        let ok = true;
        for (let k = 0; k < n && ok; k++) {
          const kind: PKind = k === n - 1 ? endKind : "tile";
          const w = kind === "valve" ? 1.9 : r.range(1.3, 1.9);
          const top = kind === "valve" ? 0.6 : clamp(r.range(def.topMin, def.topMax), b.cur.top - 0.3, b.cur.top + 0.3);
          let placed = false;
          for (let t = 0; t < 8 && !placed; t++) {
            const gap = r.range(0.6, 0.9 + 0.8 * def.d);
            const cw = b.latWidth(b.cur, sd), latMax = Math.max(0, (cw + w) / 2 - 0.7);
            const rc = b.rectNext(b.cur, sd, Math.min(gap, maxGap(top - b.cur.top, b.speed, b.lead) * 0.9), w, w, r.range(-latMax, latMax) * 0.5);
            if (!b.free(rc, 1.1, [b.cur]) || !b.fair(rc, top)) continue;
            const p = b.add(rc, top, kind);
            ids.push(p.id); b.cur = p; placed = true;
          }
          if (!placed) ok = false;
        }
        b.cur = saveCur;
        if (ok) return [root.id, ...ids];
        b.plats.length = savePlats;
      }
    }
    return null;
  };
  if (def.valves) {
    for (const f of [0.28, 0.52, 0.76]) {
      const s = spurFrom(f, def.d < 0.4 ? 2 : 3, "valve");
      if (s) { b.spurs.push(s); const v = b.plats[s[s.length - 1]]; v.valve = valves.length; valves.push(v.id); }
    }
    // couldn't fit a side path: the valve stands on the main path instead
    const cand = mainIds.map((id) => b.plats[id]).filter((p) => p.main >= 2 && p.kind !== "exit" && (p.kind === "tile" || p.kind === "walk" || p.kind === "check"));
    for (let k = 0; valves.length < 3 && cand.length; k++) {
      const p = cand.splice(Math.min(cand.length - 1, Math.floor(cand.length * (k % 2 ? 0.7 : 0.35))), 1)[0];
      if (p.valve < 0) { p.valve = valves.length; valves.push(p.id); }
    }
  }
  const pearlSpurs = def.n >= 8 && def.kind !== "hunt" ? (def.d > 0.4 ? 2 : 1) : 0;
  const detours: number[][] = [];
  for (let k = 0; k < pearlSpurs; k++) { const s = spurFrom(k === 0 ? 0.42 : 0.66, r.int(1, 2), "tile"); if (s) { b.spurs.push(s); detours.push(s); } }

  // the room round it all
  let minX = 1e9, maxX = -1e9, maxZ = -1e9;
  for (const p of b.plats) {
    if (p.kind === "drift") continue;
    const ex = p.mv && p.mv.ax === 0 ? p.mv.amp : 0, ez = p.mv && p.mv.ax === 2 ? p.mv.amp : 0;
    minX = Math.min(minX, p.x0 - ex); maxX = Math.max(maxX, p.x1 + ex); maxZ = Math.max(maxZ, p.z1 + ez);
  }
  const mx = 2.6 + r.range(0, 1.8);
  const room = { x0: Math.min(minX - mx, -deckW / 2 - 3), x1: Math.max(maxX + mx, deckW / 2 + 3), z0: -deckD, z1: maxZ + 2.4 + r.range(0, 1.5), ceil: W.ceil };
  for (const L of b.lanes) { L.lo = room.x0 - L.size - 0.4; L.hi = room.x1 + 0.4; }
  for (const p of b.plats) if (p.kind === "drift") { const L = b.lanes[p.lane]; p.lanePh *= L.hi - L.lo; }

  // columns standing in the water, clear of every path (the Murk hides behind them)
  const columns: Column[] = [];
  const colKind: Column["kind"] = W.props.includes("rock") && !W.props.includes("column") ? "rock" : W.props.includes("pipe") && !W.props.includes("column") ? "pile" : "column";
  const sp = r.range(5.5, 7.5);
  for (let x = room.x0 + sp * 0.6; x < room.x1 - 1; x += sp) for (let z = room.z0 + 4.5; z < room.z1 - 1.5; z += sp) {
    const cx = x + r.range(-1.2, 1.2), cz = z + r.range(-1.2, 1.2), cr = colKind === "rock" ? r.range(0.5, 0.9) : r.range(0.35, 0.55);
    const near = b.plats.some((p) => p.kind !== "drift" && rectGap({ x0: p.x0 - (p.mv?.ax === 0 ? p.mv.amp : 0), x1: p.x1 + (p.mv?.ax === 0 ? p.mv.amp : 0), z0: p.z0 - (p.mv?.ax === 2 ? p.mv.amp : 0), z1: p.z1 + (p.mv?.ax === 2 ? p.mv.amp : 0) }, { x0: cx - cr, x1: cx + cr, z0: cz - cr, z1: cz + cr }) < 1.7)
      || b.lanes.some((L) => Math.abs(cz - L.at) < L.size / 2 + cr + 1.2) || cx - cr < room.x0 + 0.6 || cx + cr > room.x1 - 0.6;
    if (near || r.chance(0.25)) continue;
    columns.push({ x: cx, z: cz, r: cr, top: colKind === "column" ? room.ceil : colKind === "pile" ? r.range(1.1, 1.8) : r.range(0.9, 1.6), kind: colKind });
  }
  const hides = columns.map((c) => ({ x: c.x, z: c.z }));
  for (let k = 0; k < 6; k++) hides.push({ x: r.range(room.x0 + 1, room.x1 - 1), z: r.range(room.z0 + 5, room.z1 - 1) });

  // pearls: on tiles along the way, over a few gaps (grab them mid-jump) and at the end of each detour
  const items: Item[] = [];
  const onMain = mainIds.map((id) => b.plats[id]).filter((p) => p.main > 1 && p.kind !== "exit" && p.kind !== "sink" && p.kind !== "crumble" && p.kind !== "drift");
  r.shuffle(onMain);
  let pearls = def.kind === "hunt" ? 0 : def.pearls - detours.length;
  for (const p of onMain) {
    if (pearls <= 0) break;
    const prev = b.plats[b.path[p.main - 1]];
    if (prev && prev.id >= 0 && r.chance(0.4) && p.kind !== "board") {
      // over the gap before it, at jump height
      const ax = (Math.max(prev.x0, p.x0) + Math.min(prev.x1, p.x1)) / 2, az = (Math.max(prev.z0, p.z0) + Math.min(prev.z1, p.z1)) / 2;
      const gx = prev.x1 < p.x0 ? (prev.x1 + p.x0) / 2 : p.x1 < prev.x0 ? (p.x1 + prev.x0) / 2 : ax;
      const gz = prev.z1 < p.z0 ? (prev.z1 + p.z0) / 2 : p.z1 < prev.z0 ? (p.z1 + prev.z0) / 2 : az;
      items.push({ kind: "pearl", x: gx, y: Math.max(prev.top, p.top) + 0.95, z: gz, plat: p.id, got: false });
    } else items.push({ kind: "pearl", x: pcx(p), y: p.top + 0.75, z: pcz(p), plat: p.id, got: false });
    pearls--;
  }
  for (const s of detours) { const p = b.plats[s[s.length - 1]]; for (let k = 0; k < 3; k++) items.push({ kind: "pearl", x: pcx(p) + (k - 1) * 0.45, y: p.top + 0.75, z: pcz(p), plat: p.id, got: false }); }
  // boosts: a flare or two, a glowstick charge in the dark, now and then a leap
  if (def.kind !== "hunt") {
    const spots = onMain.filter((p) => !items.some((it) => it.plat === p.id) && p.kind !== "float" && p.kind !== "beam" && p.kind !== "board");
    const want: Item["kind"][] = [];
    if (def.n >= 6) want.push("flare");
    if (def.d > 0.45) want.push(r.chance(0.5) ? "flare" : "leap");
    if (def.litT > 0) want.push("glow");
    for (const k of want) { const p = spots.pop(); if (p) items.push({ kind: k, x: pcx(p), y: p.top + 0.55, z: pcz(p), plat: p.id, got: false }); }
  }

  // props: lamps over the water, the door behind you, the slide, things on the decks, things in the water
  const props: PropAt[] = [];
  const ex = b.plats[exit.id];
  const slide = { x: pcx(ex), y: ex.top, z: ex.z1 - 1.0, yaw: 0 };
  props.push({ kind: "door", x: 0, y: 0.9, z: room.z0, ry: 0, s: 1, seed: r.int(0, 1e6) });
  props.push({ kind: "slide", x: slide.x, y: slide.y, z: slide.z, ry: 0, s: 1, seed: r.int(0, 1e6) });
  if (def.valves) props.push({ kind: "gate", x: slide.x, y: slide.y, z: slide.z - 0.9, ry: 0, s: 1, seed: 0 });
  const deckProps = W.props.filter((k) => k === "chair" || k === "plant" || k === "bench" || k === "statue" || k === "lantern");
  for (const dk of [start, ex]) {
    for (let k = 0; k < 2 && deckProps.length; k++) {
      const kind = r.pick(deckProps), side = k === 0 ? -1 : 1;
      props.push({ kind, x: pcx(dk) + side * ((dk.x1 - dk.x0) / 2 - 0.55), y: dk.top, z: dk === start ? dk.z0 + 0.7 : dk.z1 - 0.5, ry: dk === start ? 0 : Math.PI, s: 1, seed: r.int(0, 1e6) });
    }
    // a pool ladder over the side of the deck (never across the way on)
    if (W.props.includes("ladder")) {
      const side = r.chance(0.5) ? -1 : 1;
      props.push({ kind: "ladder", x: side < 0 ? dk.x0 : dk.x1, y: dk.top, z: dk === start ? dk.z0 + 1.0 : dk.z0 + 0.9, ry: side * Math.PI / 2, s: 1, seed: 0 });
    }
  }
  const waterProps = W.props.filter((k) => k === "buoy" || k === "lily" || k === "floe" || k === "kelp" || k === "coral");
  for (let k = 0; k < 10 && waterProps.length; k++) {
    const x = r.range(room.x0 + 0.8, room.x1 - 0.8), z = r.range(room.z0 + 4, room.z1 - 1);
    const clear = !b.plats.some((p) => p.kind !== "drift" && rectGap(p, { x0: x - 0.6, x1: x + 0.6, z0: z - 0.6, z1: z + 0.6 }) < 0.9) && !b.lanes.some((L) => Math.abs(z - L.at) < 1.8);
    if (clear) props.push({ kind: r.pick(waterProps), x, y: 0, z, ry: r.range(0, 6.28), s: r.range(0.8, 1.2), seed: r.int(0, 1e6) });
  }
  const wallProps = W.props.filter((k) => k === "shelf" || k === "sign" || k === "pipe" || k === "car" || k === "tank");
  for (const kind of wallProps) {
    const n = kind === "car" ? 1 : kind === "sign" ? 3 : 4;
    for (let k = 0; k < n; k++) {
      const side = r.chance(0.5) ? -1 : 1, z = r.range(room.z0 + 5, room.z1 - 3);
      const x = side < 0 ? room.x0 : room.x1;
      if (kind !== "sign" && b.plats.some((p) => rectGap(p, { x0: x - 1.6, x1: x + 1.6, z0: z - 2, z1: z + 2 }) < 0.6)) continue;
      props.push({ kind, x, y: 0, z, ry: side < 0 ? Math.PI / 2 : -Math.PI / 2, s: 1, seed: r.int(0, 1e6) });
    }
  }
  if (W.props.includes("lantern")) for (const id of mainIds) { const p = b.plats[id]; if (p.main % 4 === 2) props.push({ kind: "lantern", x: pcx(p), y: Math.min(room.ceil - 0.4, p.top + 3.2), z: pcz(p), ry: 0, s: 1, seed: id }); }

  // the lamp grid on the ceiling (the water reflects the same grid)
  const lampSx = W.lamp === "strip" ? r.range(3.6, 4.6) : W.lamp === "square" ? r.range(4.5, 6) : r.range(6, 8);
  const lampSz = W.lamp === "strip" ? r.range(6, 9) : lampSx;
  const lamps = {
    x0: room.x0 + ((room.x1 - room.x0) % lampSx) / 2 + lampSx / 2, z0: room.z0 + 2 + lampSz / 2, sx: lampSx, sz: lampSz,
    lx: W.lamp === "strip" ? 0.28 : W.lamp === "square" ? 1.4 : W.lamp === "skylight" ? 2.6 : 0.5,
    lz: W.lamp === "strip" ? Math.min(4.6, lampSz * 0.6) : W.lamp === "square" ? 1.4 : W.lamp === "skylight" ? 2.6 : 0.5,
    single: W.lamp === "moon",
  };

  const st = b.plats[start.id];
  return {
    plats: b.plats, path: mainIds, seq: b.path.slice(), spurs: b.spurs, lanes: b.lanes,
    start: { x: pcx(st), y: st.top, z: st.z0 + 1.0, yaw: Math.PI },
    startPlat: st.id, exitPlat: ex.id, slide,
    checks: mainIds.filter((id) => b.plats[id].kind === "check"), valves,
    items, columns, props, hides, room, lamps,
  };
}

/** the way the pilot walks it: platform ids along the main path, -1-lane for "any mat of that lane", and the side
 *  paths (out and back) when it has to visit them */
export function routeOf(c: Course, withSpurs: boolean): number[] {
  const out: number[] = [];
  for (const id of c.seq) {
    out.push(id);
    if (withSpurs && id >= 0) for (const s of c.spurs) if (s[0] === id) { for (let k = 1; k < s.length; k++) out.push(s[k]); for (let k = s.length - 2; k >= 0; k--) out.push(s[k]); }
  }
  return out;
}
