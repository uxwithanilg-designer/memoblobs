// Blockbound — builds a stage's world out of blocks. A course is a chain of platforms (axis-aligned slabs of whole
// blocks) linked by jumps, laid out by pieces: hops, stairs, zigzags of single blocks, narrow beams, ferries and lifts
// that move, blocks that crumble under you, red/blue blocks that blink in turn, bounce pads, ice, conveyor belts, lava
// floors with one safe path and platforms swept by a spinning bar. Every jump is placed with `canJump()` from the
// physics and the stage's safety margin, so no stage ever asks for a jump Kubo can't make. Flags every few pieces are
// checkpoints. The other kinds build their own layouts: a climbing spiral for Lava Rise, a cluster of islands for Gloom
// Night, a line of islets with wide gaps to bridge for Beacon Bridge, a core island with bridges for Core Guard and a
// ring arena with switch pillars for the Golem. Decoration islands float around, too far away to reach.
import { Rng, clamp, hash } from "./core";
import { BOUNCE_V, R, RUN, canJump, designLead, designSpeed } from "./physics";
import type { StageDef } from "./stages";
import type { Mech } from "./worlds";

export type Kind = "ground" | "path" | "start" | "check" | "goal" | "ice" | "bounce" | "crumble" | "blinkA" | "blinkB" | "conveyor" | "lava" | "mover" | "bridge" | "stone" | "gold";
export interface Motion { ax: 0 | 1 | 2; amp: number; period: number; phase: number }
export interface Blink { period: number; on: number; phase: number }
export interface Plat {
  id: number; x0: number; x1: number; z0: number; z1: number; y: number; th: number;
  kind: Kind; mv: Motion | null; dir: number; blink: Blink | null;
  /** a decoration island (never on the way) */
  deco: boolean;
  /** how deep the island's roots hang (for the look) */
  roots: number;
  // live state (the sim moves these)
  ox: number; oy: number; oz: number; dx: number; dy: number; dz: number;
  solid: boolean; crumbT: number; downT: number;
}
export type ItemKind = "coin" | "star" | "heart" | "lantern" | "crate";
export interface Item { id: number; kind: ItemKind; x: number; y: number; z: number; plat: number; taken: boolean; n: number }
export interface Spinner { plat: number; cx: number; cz: number; y: number; len: number; speed: number; phase: number; arms: number }
export interface Course {
  plats: Plat[]; path: number[]; checks: number[]; startPlat: number; goalPlat: number;
  start: { x: number; y: number; z: number; yaw: number };
  items: Item[]; spinners: Spinner[];
  killY: number; minY: number; maxY: number;
  lava: { y0: number; speed: number; delay: number } | null;
  beacon: { x: number; y: number; z: number; plat: number } | null;
  core: { x: number; y: number; z: number; plat: number; lanes: { x: number; z: number }[][] } | null;
  boss: { cx: number; cy: number; cz: number; floorY: number; switches: { x: number; y: number; z: number; plat: number }[] } | null;
  islands: number[];
  spawns: { x: number; y: number; z: number }[];
  rivalsHome: { x: number; y: number; z: number }[];
}

/** headings: 0 → −z (forward), 1 → +x, 2 → +z, 3 → −x */
export const DIRS: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];

interface Rect { x0: number; x1: number; z0: number; z1: number }
function rectFor(hd: number, a0: number, len: number, lc: number, w: number): Rect {
  const l0 = lc - Math.floor((w - 1) / 2), l1 = l0 + w - 1;
  if (hd === 0) return { x0: l0, x1: l1, z0: a0 - len + 1, z1: a0 };
  if (hd === 1) return { x0: a0, x1: a0 + len - 1, z0: l0, z1: l1 };
  if (hd === 3) return { x0: a0 - len + 1, x1: a0, z0: l0, z1: l1 };
  return { x0: l0, x1: l1, z0: a0, z1: a0 + len - 1 };
}
const farAlong = (p: Rect, hd: number) => (hd === 0 ? p.z0 : hd === 1 ? p.x1 : hd === 3 ? p.x0 : p.z1);
const latMid = (p: Rect, hd: number) => (hd === 0 || hd === 2 ? Math.round((p.x0 + p.x1) / 2) : Math.round((p.z0 + p.z1) / 2));
const sgn = (hd: number) => (hd === 0 || hd === 3 ? -1 : 1);
/** the gap in blocks between two rects (edge to edge, through the air) */
export function rectGap(a: Rect, b: Rect): number {
  const dx = Math.max(0, b.x0 - 0.5 - (a.x1 + 0.5), a.x0 - 0.5 - (b.x1 + 0.5));
  const dz = Math.max(0, b.z0 - 0.5 - (a.z1 + 0.5), a.z0 - 0.5 - (b.z1 + 0.5));
  return Math.hypot(dx, dz);
}
/** a platform's rect where it is at time t (movers) */
export function rectAt(p: Plat, t: number, out: Rect): Rect {
  let ox = 0, oz = 0;
  if (p.mv) { const o = p.mv.amp * Math.sin((t / p.mv.period) * Math.PI * 2 + p.mv.phase); if (p.mv.ax === 0) ox = o; else if (p.mv.ax === 2) oz = o; }
  out.x0 = p.x0 + ox; out.x1 = p.x1 + ox; out.z0 = p.z0 + oz; out.z1 = p.z1 + oz;
  return out;
}
export function topAt(p: Plat, t: number): number {
  return p.mv && p.mv.ax === 1 ? p.y + p.mv.amp * Math.sin((t / p.mv.period) * Math.PI * 2 + p.mv.phase) : p.y;
}
export function blinkOn(b: Blink, t: number): boolean { const k = (((t + b.phase) % b.period) + b.period) % b.period; return k < b.on; }

class Builder {
  plats: Plat[] = [];
  path: number[] = [];
  checks: number[] = [];
  items: Item[] = [];
  spinners: Spinner[] = [];
  cur!: Plat;
  hd = 0;
  /** the lateral line the next piece aims at (zigzags move it) */
  lat = 0;
  piecesSinceCheck = 0;
  readonly speed: number; readonly lead: number;
  tower = false;
  side = 0; sideLen = 2; turns = 0;
  readonly def: StageDef; readonly r: Rng;
  constructor(def: StageDef, r: Rng) {
    this.def = def; this.r = r;
    this.speed = designSpeed(def.d); this.lead = designLead(def.d);
  }
  add(rc: Rect, y: number, kind: Kind, o: Partial<Plat> = {}): Plat {
    const p: Plat = {
      id: this.plats.length, x0: rc.x0, x1: rc.x1, z0: rc.z0, z1: rc.z1, y, th: 1, kind, mv: null, dir: 0, blink: null, deco: false, roots: 0,
      ox: 0, oy: 0, oz: 0, dx: 0, dy: 0, dz: 0, solid: true, crumbT: -1, downT: 0, ...o,
    };
    const area = (p.x1 - p.x0 + 1) * (p.z1 - p.z0 + 1);
    if (!p.roots) p.roots = kind === "lava" || kind === "bridge" ? 0 : area >= 9 ? 3 : area >= 4 ? 2 : 1;
    this.plats.push(p);
    return p;
  }
  /** is this rect free (nothing within `pad` blocks around it, vertically close)? movers are checked over their whole sweep */
  free(rc: Rect, y: number, pad = 1, skip: Plat[] = [], mv: Motion | null = null): boolean {
    const ex = mv && mv.ax === 0 ? mv.amp : 0, ez = mv && mv.ax === 2 ? mv.amp : 0, ey = mv && mv.ax === 1 ? mv.amp : 0;
    const recent = this.path.slice(-4);
    for (const p of this.plats) {
      if (skip.includes(p)) continue;
      const px = p.mv && p.mv.ax === 0 ? p.mv.amp : 0, pz = p.mv && p.mv.ax === 2 ? p.mv.amp : 0, py = p.mv && p.mv.ax === 1 ? p.mv.amp : 0;
      // a platform overhead must leave room for a full jump (head clearance)
      const vy = this.tower ? 3.6 : 4;
      if (Math.abs(p.y - y) > vy + ey + py) continue;
      const pd = recent.includes(p.id) && Math.abs(p.y - y) < 0.5 ? 0 : pad;
      if (rc.x0 - pd - ex > p.x1 + px + 0.01 || rc.x1 + pd + ex < p.x0 - px - 0.01) continue;
      if (rc.z0 - pd - ez > p.z1 + pz + 0.01 || rc.z1 + pd + ez < p.z0 - pz - 0.01) continue;
      return false;
    }
    return true;
  }
  /** a jump from a to a rect at height y is fair for this stage */
  fair(a: Rect, ay: number, b: Rect, by: number, v = 0): boolean {
    const g = rectGap(a, b);
    return canJump(g, by - ay, this.speed, this.lead, v || undefined);
  }
  /** place the next platform along the heading: `gap` empty blocks after the current one, `dh` higher, `lat` blocks sideways */
  rectNext(from: Rect, gap: number, len: number, w: number, lat: number): Rect {
    const a0 = farAlong(from, this.hd) + sgn(this.hd) * (gap + 1);
    return rectFor(this.hd, a0, len, latMid(from, this.hd) + lat, w);
  }
  /** a plain platform, if it fits and the jump is fair; joins the path */
  hop(gap: number, len: number, w: number, dh: number, lat: number, kind: Kind = "ground", o: Partial<Plat> = {}): Plat | null {
    const rc = this.rectNext(this.cur, gap, len, w, lat);
    const y = this.cur.y + dh;
    if (!this.free(rc, y, 1, [this.cur], o.mv ?? null)) return null;
    if (!o.mv && !this.fair(this.cur, this.cur.y, rc, y, this.cur.kind === "bounce" ? BOUNCE_V : 0)) return null;
    const p = this.add(rc, y, kind, o);
    this.path.push(p.id);
    this.cur = p;
    return p;
  }
  coinsOn(p: Plat, n = 1) {
    const cx = (p.x0 + p.x1) / 2, cz = (p.z0 + p.z1) / 2;
    if (n <= 1) { this.item("coin", cx, p.y + 0.75, cz, p.id); return; }
    const along = this.hd === 0 || this.hd === 2;
    const L = along ? p.z1 - p.z0 : p.x1 - p.x0;
    for (let i = 0; i < n; i++) {
      const k = n === 1 ? 0.5 : i / (n - 1);
      this.item("coin", along ? cx : p.x0 + L * k, p.y + 0.75, along ? p.z0 + L * k : cz, p.id);
    }
  }
  item(kind: ItemKind, x: number, y: number, z: number, plat: number, n = 0) { this.items.push({ id: this.items.length, kind, x, y, z, plat, taken: false, n }); }
}

// ---------------------------------------------------------------- the pieces of a course
type PieceFn = (b: Builder) => boolean;
const r2 = (b: Builder, a: number, c: number) => b.r.int(a, c);
/** gap sizes grow with difficulty: 1 early, up to 3 late (the fairness check trims what doesn't fit) */
function gapFor(b: Builder, max = 3): number {
  const d = Math.min(1, b.def.d);
  const hi = d < 0.08 ? 1 : d < 0.25 ? 2 : max;
  const g = b.r.next() < 0.35 + 0.4 * d ? hi : b.r.int(1, hi);
  return clamp(g, 1, max);
}
function widthFor(b: Builder): number {
  const d = Math.min(1, b.def.d);
  const r = b.r.next();
  if (d < 0.1) return r < 0.7 ? 3 : 2;
  if (d < 0.35) return r < 0.4 ? 3 : r < 0.85 ? 2 : 1;
  if (d < 0.7) return r < 0.25 ? 2 : r < 0.5 ? 3 : 1;
  return r < 0.65 ? 1 : 2;
}
function dhFor(b: Builder): number {
  const d = Math.min(1, b.def.d), r = b.r.next();
  if (b.tower) return r < 0.75 ? 1 : 0;
  if (d < 0.1) return r < 0.7 ? 0 : r < 0.85 ? 1 : -1;
  return r < 0.4 ? 0 : r < 0.72 ? 1 : -1;
}
/** try a placement with smaller gaps until one is fair */
function tryHop(b: Builder, gap: number, len: number, w: number, dh: number, lat: number, kind: Kind = "ground", o: Partial<Plat> = {}): Plat | null {
  for (let g = gap; g >= (o.mv ? gap : 1); g--) {
    const p = b.hop(g, len, w, dh, lat, kind, o);
    if (p) return p;
    if (dh > 0) { const q = b.hop(g, len, w, 0, lat, kind, o); if (q) return q; }
  }
  return null;
}

const P_HOP: PieceFn = (b) => {
  const w = widthFor(b), len = clamp(w + b.r.int(-1, 1), 1, 4);
  const p = tryHop(b, gapFor(b), len, w, dhFor(b), b.r.int(-1, 1) * (b.def.d > 0.3 ? 1 : 0));
  if (p && b.r.chance(0.6)) b.coinsOn(p, len >= 3 ? 2 : 1);
  return !!p;
};
const P_STEPS: PieceFn = (b) => {
  const n = r2(b, 3, b.def.d < 0.3 ? 3 : 5), w = b.def.d < 0.4 ? 2 : b.r.int(1, 2);
  let ok = 0;
  for (let i = 0; i < n; i++) {
    const p = tryHop(b, b.r.int(b.def.d < 0.2 ? 0 : 1, b.def.d < 0.2 ? 1 : 2), 1, w, b.tower || b.r.chance(0.75) ? 1 : 0, 0);
    if (!p) break;
    ok++;
    if (i === n - 1) b.coinsOn(p);
  }
  return ok > 0;
};
const P_ZIG: PieceFn = (b) => {
  const n = r2(b, 3, b.def.d < 0.3 ? 4 : 6);
  let side = b.r.chance(0.5) ? 1 : -1, ok = 0;
  for (let i = 0; i < n; i++) {
    const lat = side * b.r.int(1, b.def.d < 0.4 ? 1 : 2);
    const p = tryHop(b, b.r.int(1, b.def.d < 0.35 ? 1 : 2), 1, b.def.d < 0.2 ? 2 : 1, b.tower ? 1 : b.r.int(-1, 1) * (b.r.chance(0.5) ? 1 : 0), lat);
    if (!p) break;
    side = -side; ok++;
    if (b.r.chance(0.5)) b.coinsOn(p);
  }
  return ok > 0;
};
const P_BEAM: PieceFn = (b) => {
  const len = r2(b, 4, b.def.d < 0.4 ? 6 : 9);
  const p = tryHop(b, gapFor(b, 2), len, 1, 0, 0, "path");
  if (p) b.coinsOn(p, Math.min(4, Math.floor(len / 2)));
  return !!p;
};
const P_MOVER: PieceFn = (b) => {
  const d = Math.min(1, b.def.d);
  const amp = 1.5 + b.r.next() * (1 + 1.2 * d);
  const period = 3.4 - 1.0 * d + b.r.next() * 0.6;
  const kind = b.r.next();
  const start = b.cur, hd = b.hd;
  const sz = d < 0.5 ? 2 : b.r.int(1, 2);
  if (kind < 0.55) {
    // a ferry along the way: its near end comes within one block of here, its far end within one of the next platform
    const shift = Math.ceil(amp);
    const mid = b.rectNext(start, 1 + shift, sz, sz, 0);
    const ax: 0 | 2 = hd === 0 || hd === 2 ? 2 : 0;
    // phase so it starts at the near end: sin = -sgn → offset towards us
    const towardUs = -sgn(hd);
    const mv: Motion = { ax, amp: shift, period: Math.max(period, (Math.PI * 2 * shift) / (2.6 + 1.2 * d)), phase: towardUs > 0 ? Math.PI / 2 : -Math.PI / 2 };
    if (!b.free(mid, start.y, 1, [start], mv)) return false;
    const m = b.add(mid, start.y, "mover", { mv });
    b.path.push(m.id); b.cur = m;
    // the far platform: a 1-block gap past its far extreme
    const far = b.rectNext(m, 1 + shift, 2, Math.max(2, sz), 0);
    if (!b.free(far, start.y, 1, [m])) { b.plats.pop(); b.path.pop(); b.cur = start; return false; }
    const f = b.add(far, start.y, "ground");
    b.path.push(f.id); b.cur = f;
    b.coinsOn(m);
    return true;
  }
  if (kind < 0.85 || b.tower) {
    // sideways: it swings across the way; you jump on and off when it lines up
    const gap = b.r.int(1, 2);
    const rc = b.rectNext(start, gap, sz, sz, 0);
    const ax: 0 | 2 = hd === 0 || hd === 2 ? 0 : 2;
    const A = Math.max(1.5, amp);
    const mv: Motion = { ax, amp: A, period: Math.max(period, (Math.PI * 2 * A) / (2.6 + 1.2 * d)), phase: b.r.next() * 6.28 };
    if (!b.free(rc, start.y, 1, [start], mv)) return false;
    if (!b.fair(start, start.y, rc, start.y)) return false;
    const m = b.add(rc, start.y, "mover", { mv });
    b.path.push(m.id); b.cur = m;
    const f = tryHop(b, gap, 2, 2, b.tower ? 1 : 0, 0);
    if (!f) { b.plats.pop(); b.path.pop(); b.cur = start; return false; }
    b.coinsOn(m);
    return true;
  }
  // a lift: rides up to a higher ledge
  const up = Math.round(2 + b.r.next() * (1 + d));
  const rc = b.rectNext(start, 1, 2, 2, 0);
  const mv: Motion = { ax: 1, amp: up / 2, period: Math.max(period + 0.6, (Math.PI * up) / (1.8 + 0.8 * d)), phase: -Math.PI / 2 };
  const y = start.y + up / 2;
  if (!b.free(rc, y, 1, [start], mv)) return false;
  const m = b.add(rc, y, "mover", { mv });
  b.path.push(m.id); b.cur = m;
  const hi = b.rectNext(m, 1, 2, 3, 0);
  if (!b.free(hi, start.y + up, 1, [m])) { b.plats.pop(); b.path.pop(); b.cur = start; return false; }
  const f = b.add(hi, start.y + up, "ground");
  b.path.push(f.id); b.cur = f;
  return true;
};
const P_CRUMBLE: PieceFn = (b) => {
  const n = r2(b, 3, b.def.d < 0.4 ? 4 : 6);
  let ok = 0;
  for (let i = 0; i < n; i++) {
    const w = b.def.d < 0.3 ? 2 : 1;
    const p = tryHop(b, b.r.int(1, b.def.d < 0.3 ? 1 : 2), w, w, b.tower ? 1 : b.r.chance(0.3) ? b.r.int(-1, 1) : 0, b.def.d > 0.5 ? b.r.int(-1, 1) : 0, "crumble");
    if (!p) break;
    ok++;
    if (b.r.chance(0.4)) b.coinsOn(p);
  }
  if (ok) { const f = tryHop(b, 1, 2, 2, 0, 0); if (!f) return ok > 0; }
  return ok > 0;
};
const P_BLINK: PieceFn = (b) => {
  const n = r2(b, 3, b.def.d < 0.6 ? 4 : 6);
  const period = 3.4 - 0.6 * Math.min(1, b.def.d) + b.r.next() * 0.3;
  let ok = 0;
  for (let i = 0; i < n; i++) {
    const a = i % 2 === 0;
    const w = b.def.d < 0.5 ? 2 : 1;
    const bl: Blink = { period, on: period * 0.56, phase: a ? 0 : period * 0.5 };
    const p = tryHop(b, b.r.int(1, 2), w, w, b.tower ? 1 : 0, 0, a ? "blinkA" : "blinkB", { blink: bl });
    if (!p) break;
    ok++;
  }
  if (ok) tryHop(b, 1, 2, 2, 0, 0);
  return ok > 0;
};
const P_BOUNCE: PieceFn = (b) => {
  const start = b.cur;
  const pad = tryHop(b, b.r.int(1, 2), 1, b.def.d < 0.5 ? 2 : 1, b.r.chance(0.5) ? 0 : -1, 0, "bounce");
  if (!pad) return false;
  const up = b.r.int(2, 3);
  // nothing may hang above the pad
  const hi = tryHop(b, b.r.int(1, 2), 2, 2, up, 0);
  if (!hi || hi.y - pad.y < 2) {
    if (hi) { b.plats.pop(); b.path.pop(); }
    b.plats.pop(); b.path.pop(); b.cur = start; return false;
  }
  b.coinsOn(hi, 2);
  return true;
};
const P_ICE: PieceFn = (b) => {
  const len = r2(b, 4, 8), w = b.def.d < 0.6 ? 2 : 1;
  const p = tryHop(b, 1, len, w, 0, 0, "ice");
  if (!p) return false;
  b.coinsOn(p, 3);
  return !!tryHop(b, b.r.int(1, 2), 2, 2, 0, 0);
};
const P_BELT: PieceFn = (b) => {
  const len = r2(b, 4, 6);
  const side = b.r.next();
  const dir = side < 0.4 ? (b.hd + 2) % 4 : side < 0.7 ? (b.hd + 1) % 4 : (b.hd + 3) % 4;
  const p = tryHop(b, 1, len, 2, 0, 0, "conveyor", { dir });
  if (!p) return false;
  b.coinsOn(p, 2);
  return !!tryHop(b, 1, 2, 2, 0, 0);
};
const P_LAVA: PieceFn = (b) => {
  const W = b.def.d < 0.6 ? 3 : b.r.int(3, 5), L = r2(b, 5, 8);
  const start = b.cur;
  const area = b.rectNext(start, 1, L, W, 0);
  const y = start.y;
  if (!b.free(area, y, 1, [start])) return false;
  // a safe path from the near row to the far row, wandering sideways
  const cells: [number, number][] = [];
  let l = b.r.int(0, W - 1);
  for (let a = 0; a < L; a++) {
    cells.push([a, l]);
    if (a < L - 1 && b.r.chance(0.55)) {
      const nl = clamp(l + (b.r.chance(0.5) ? 1 : -1), 0, W - 1);
      if (nl !== l) { l = nl; cells.push([a, l]); }
    }
  }
  const lmin = latMid(area, b.hd) - Math.floor((W - 1) / 2);
  const cellRect = (a: number, li: number): Rect => rectFor(b.hd, farAlong(start, b.hd) + sgn(b.hd) * (2 + a), 1, lmin + li, 1);
  const safe = new Set(cells.map(([a, li]) => a * 16 + li));
  // the first safe cell must be a fair jump from here
  if (!b.fair(start, start.y, cellRect(cells[0][0], cells[0][1]), y)) return false;
  for (const [a, li] of cells) {
    const p = b.add(cellRect(a, li), y, "stone", { roots: 1 });
    b.path.push(p.id); b.cur = p;
  }
  for (let a = 0; a < L; a++) for (let li = 0; li < W; li++) if (!safe.has(a * 16 + li)) b.add(cellRect(a, li), y - 0.12, "lava", { roots: 1 });
  b.coinsOn(b.cur);
  return !!tryHop(b, 1, 2, Math.max(2, Math.min(3, W)), 0, 0);
};
const P_SPIN: PieceFn = (b) => {
  const big = b.def.d > 0.4 && b.r.chance(0.5);
  const s = big ? 5 : 3;
  const p = tryHop(b, b.r.int(1, 2), s, s, 0, 0);
  if (!p) return false;
  const d = Math.min(1, b.def.d);
  b.spinners.push({ plat: p.id, cx: (p.x0 + p.x1) / 2, cz: (p.z0 + p.z1) / 2, y: p.y, len: big ? 1.75 : 1.05, speed: (1.3 + 1.3 * d) * (b.r.chance(0.5) ? 1 : -1), phase: b.r.next() * 6.28, arms: d > 0.65 && big ? 2 : 1 });
  b.coinsOn(p);
  return true;
};
const PIECES: Record<Mech, PieceFn> = { steps: P_STEPS, zig: P_ZIG, beam: P_BEAM, mover: P_MOVER, lift: P_MOVER, crumble: P_CRUMBLE, blink: P_BLINK, bounce: P_BOUNCE, ice: P_ICE, conveyor: P_BELT, lava: P_LAVA, spinner: P_SPIN };

function checkpoint(b: Builder): boolean {
  const p = tryHop(b, 1, 3, 3, 0, 0, "check");
  if (!p) return false;
  b.checks.push(p.id);
  b.piecesSinceCheck = 0;
  return true;
}
/** when a piece won't fit: try plain hops in every allowed direction, gap and side offset until one does */
function rescue(b: Builder): boolean {
  const heads = b.tower ? [b.hd, (b.hd + 1) % 4, (b.hd + 3) % 4] : b.hd === 0 ? [0, 1, 3] : [0, b.hd];
  const lats = [0, 1, -1, 2, -2];
  for (const hd of heads) {
    b.hd = hd;
    for (const g of [1, 2, 3]) for (const lat of lats) for (const dh of b.tower ? [1, 0] : [0, 1, -1]) {
      const p = b.hop(g, 2, 2, dh, lat);
      if (p) return true;
    }
  }
  return false;
}
/** turn left or right sometimes; drift back towards the middle line */
function maybeTurn(b: Builder, startX: number) {
  if (b.tower) {
    // an outward spiral: each side a little longer than the one before, always turning the same way
    b.side++;
    if (b.side >= b.sideLen) { b.hd = (b.hd + 1) % 4; b.side = 0; b.turns++; if (b.turns % 2 === 0) b.sideLen++; }
    return;
  }
  const k = 0.22;
  if (b.hd === 0) {
    if (b.r.next() < k) {
      const toward = b.cur.x0 > startX + 10 ? 3 : b.cur.x1 < startX - 10 ? 1 : b.r.chance(0.5) ? 1 : 3;
      b.hd = b.tower ? 1 : toward;
    }
  } else if (b.r.next() < (b.tower ? 0.5 : 0.45)) b.hd = b.tower ? (b.hd + 1) % 4 : 0;
  if (!b.tower && b.hd === 2) b.hd = 0;
}

function pickMech(b: Builder): Mech | null {
  const w = b.def.mechs;
  let tot = 0;
  for (const k in w) tot += w[k as Mech] ?? 0;
  // plain hops still make up a good share of every course
  const plain = 1.2 + 2.2 * (1 - Math.min(1, b.def.d));
  let x = b.r.next() * (tot + plain);
  if (x < plain) return null;
  x -= plain;
  for (const k in w) { x -= w[k as Mech] ?? 0; if (x <= 0) return k as Mech; }
  return null;
}

function linear(b: Builder, pieces: number, opts: { wideStart?: boolean; tower?: boolean } = {}) {
  b.tower = !!opts.tower;
  const sw = opts.wideStart ? 7 : 3;
  const st = b.add({ x0: -Math.floor(sw / 2), x1: Math.floor(sw / 2), z0: -1, z1: 1 }, 0, "start");
  b.path.push(st.id); b.cur = st; b.hd = 0;
  const startX = 0;
  let placed = 0, guard = 0;
  while (placed < pieces && guard++ < pieces * 8) {
    if (b.piecesSinceCheck >= (b.def.d < 0.3 ? 4 : 6) && checkpoint(b)) { maybeTurn(b, startX); continue; }
    const m = b.tower ? (b.r.chance(0.5) ? null : pickMech(b)) : pickMech(b);
    const fn = m ? PIECES[m] : P_HOP;
    const before = b.plats.length;
    let ok = false;
    for (let t = 0; t < 3 && !ok; t++) ok = fn(b);
    if (!ok) ok = rescue(b);
    if (ok) { placed++; b.piecesSinceCheck++; }
    if (b.plats.length === before && !ok) break;
    maybeTurn(b, startX);
  }
  // the goal
  let g: Plat | null = null;
  for (let t = 0; t < 6 && !g; t++) { g = tryHop(b, 1, 3, 3, b.tower ? 1 : 0, 0, "goal"); if (!g) b.hd = t % 2 ? 0 : (b.hd + 1) % 4 === 2 ? 0 : 1; }
  if (!g) { b.hd = 0; g = b.add(b.rectNext(b.cur, 0, 3, 3, 0), b.cur.y, "goal"); b.path.push(g.id); b.cur = g; }
  return { st, g };
}

/** decoration islands round the course, never within reach */
function decorate(b: Builder, n: number) {
  const ps = b.plats.filter((p) => !p.deco);
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const p of ps) { x0 = Math.min(x0, p.x0); x1 = Math.max(x1, p.x1); z0 = Math.min(z0, p.z0); z1 = Math.max(z1, p.z1); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  let made = 0;
  for (let t = 0; t < n * 12 && made < n; t++) {
    const s = b.r.int(3, 7), s2 = b.r.int(3, 7);
    const x = Math.round(b.r.range(x0 - 22, x1 + 22)), z = Math.round(b.r.range(z0 - 22, z1 + 22));
    const y = Math.round(b.r.range(y0 - 6, y1 + 5));
    const rc = { x0: x, x1: x + s - 1, z0: z, z1: z + s2 - 1 };
    let ok = true;
    for (const p of b.plats) {
      const g = rectGap(rc, { x0: p.x0 - (p.mv?.ax === 0 ? p.mv.amp : 0), x1: p.x1 + (p.mv?.ax === 0 ? p.mv.amp : 0), z0: p.z0 - (p.mv?.ax === 2 ? p.mv.amp : 0), z1: p.z1 + (p.mv?.ax === 2 ? p.mv.amp : 0) });
      if (g < (p.deco ? 3 : 7) && Math.abs(p.y - y) < 14) { ok = false; break; }
    }
    if (!ok) continue;
    b.add(rc, y, "ground", { deco: true, roots: 3 + b.r.int(0, 3) });
    made++;
  }
}

function finish(b: Builder, st: Plat, goal: Plat, extra: Partial<Course> = {}): Course {
  let minY = 1e9, maxY = -1e9;
  for (const p of b.plats) if (!p.deco) { minY = Math.min(minY, p.y - (p.mv?.ax === 1 ? p.mv.amp : 0)); maxY = Math.max(maxY, p.y + (p.mv?.ax === 1 ? p.mv.amp : 0)); }
  const sx = (st.x0 + st.x1) / 2, sz = (st.z0 + st.z1) / 2;
  return {
    plats: b.plats, path: b.path, checks: b.checks, startPlat: st.id, goalPlat: goal.id,
    start: { x: sx, y: st.y, z: sz, yaw: 0 }, items: b.items, spinners: b.spinners,
    killY: minY - 9, minY, maxY, lava: null, beacon: null, core: null, boss: null, islands: [], spawns: [], rivalsHome: [],
    ...extra,
  };
}

// ---------------------------------------------------------------- the layouts
function buildRun(b: Builder): Course {
  const { st, g } = linear(b, b.def.pieces, { wideStart: b.def.type === "race" });
  const out = finish(b, st, g);
  if (b.def.type === "race") out.rivalsHome = [-3, -1.5, 1.5].map((x) => ({ x: x + 0.5, y: 0, z: 0 }));
  return out;
}
function buildStars(b: Builder): Course {
  const { st, g } = linear(b, b.def.pieces);
  // stars: about half on side spurs off the course (a few hops to a little island), the rest on the way
  const spurs = Math.ceil(b.def.stars / 2);
  let placed = 0;
  const cand = b.path.slice(2, -2).filter((id) => { const p = b.plats[id]; return !p.mv && !p.blink && p.kind !== "crumble" && p.kind !== "stone" && (p.x1 - p.x0 + 1) * (p.z1 - p.z0 + 1) >= 2; });
  b.r.shuffle(cand);
  for (const id of cand) {
    if (placed >= spurs) break;
    const base = b.plats[id];
    const saveCur = b.cur, saveHd = b.hd, savePath = b.path.length;
    b.cur = base;
    // sideways from the course
    const dirs = b.r.shuffle([1, 3, 0, 2]);
    let ok = false;
    for (const hd of dirs) {
      b.hd = hd;
      const hops = b.r.int(1, b.def.d < 0.4 ? 2 : 3);
      const made: Plat[] = [];
      for (let k = 0; k < hops; k++) {
        const p = tryHop(b, b.r.int(1, 2), 1, b.def.d < 0.4 ? 2 : 1, b.r.int(-1, 1) * (k === hops - 1 ? 1 : 0), 0);
        if (!p) break;
        made.push(p);
      }
      if (made.length === hops) {
        const last = made[made.length - 1];
        b.item("star", (last.x0 + last.x1) / 2, last.y + 0.9, (last.z0 + last.z1) / 2, last.id);
        ok = true;
        break;
      }
      // undo a part-built spur
      for (let k = 0; k < made.length; k++) b.plats.pop();
      b.cur = base;
    }
    b.path.length = savePath; b.cur = saveCur; b.hd = saveHd;
    if (ok) placed++;
  }
  // the rest along the course, spread out
  const left = b.def.stars - placed;
  const on = b.path.slice(3, -1).filter((id) => b.plats[id].kind !== "lava");
  for (let i = 0; i < left; i++) {
    const p = b.plats[on[Math.floor(((i + 1) / (left + 1)) * on.length)]];
    b.item("star", (p.x0 + p.x1) / 2, p.y + 0.9, (p.z0 + p.z1) / 2, p.id);
  }
  return finish(b, st, g);
}
function buildTower(b: Builder): Course {
  const { st, g } = linear(b, Math.round(b.def.pieces * 0.85), { tower: true });
  const out = finish(b, st, g);
  out.lava = { y0: st.y - 4.5, speed: b.def.lavaSpeed, delay: 3.5 };
  return out;
}
function buildNight(b: Builder): Course {
  const home = b.add({ x0: -2, x1: 2, z0: -2, z1: 2 }, 0, "start", { roots: 4 });
  const isl: Plat[] = [home];
  let tries = 0;
  while (isl.length < b.def.islands && tries++ < 400) {
    const from = b.r.pick(isl);
    const hd = b.r.int(0, 3);
    b.hd = hd; b.cur = from;
    const s = b.r.int(3, 5), s2 = b.r.int(3, 5);
    const gap = b.r.int(1, b.def.d < 0.4 ? 2 : 3);
    const rc = b.rectNext(from, gap, s, s2, b.r.int(-1, 1));
    const y = from.y + b.r.int(-1, 1);
    if (Math.abs(y) > 3) continue;
    if (!b.free(rc, y, 2, [from])) continue;
    if (!b.fair(from, from.y, rc, y)) continue;
    isl.push(b.add(rc, y, b.r.chance(0.25) ? "path" : "ground", { roots: 3 }));
  }
  // small stepping blocks between some islands make it busier
  for (const p of isl.slice(1)) b.coinsOn(p, 1);
  const order = b.r.shuffle(isl.slice(1));
  const lan = Math.min(b.def.lanterns, order.length);
  for (let i = 0; i < lan; i++) { const p = order[i]; b.item("lantern", (p.x0 + p.x1) / 2 + 0.5 * (b.r.next() - 0.5), p.y + 0.9, (p.z0 + p.z1) / 2, p.id); }
  // gloom portals: on the far islands
  const far = isl.slice(1).sort((a, c) => Math.hypot(c.x0, c.z0) - Math.hypot(a.x0, a.z0));
  const spawns = far.slice(0, Math.min(4, 2 + Math.round(2 * Math.min(1, b.def.d)))).map((p) => ({ x: (p.x0 + p.x1) / 2, y: p.y, z: (p.z0 + p.z1) / 2 }));
  if (b.r.chance(0.5)) { const p = order[order.length - 1]; if (p) b.item("heart", (p.x0 + p.x1) / 2, p.y + 0.9, (p.z0 + p.z1) / 2 + 0.6, p.id); }
  b.path = isl.map((p) => p.id);
  return finish(b, home, home, { islands: isl.map((p) => p.id), spawns });
}
function buildBridge(b: Builder): Course {
  const home = b.add({ x0: -2, x1: 2, z0: -2, z1: 2 }, 0, "start", { roots: 4 });
  b.cur = home; b.hd = 0;
  const isl: Plat[] = [home];
  let y = 0;
  const gaps: number[] = [];
  for (let i = 0; i < b.def.gaps; i++) {
    const gap = b.r.int(5, 6 + Math.round(2 * Math.min(1, b.def.d)));
    const s = b.r.int(3, 4);
    const dy = i > 0 && b.r.chance(0.3) ? b.r.int(-1, 1) : 0;
    const rc = b.rectNext(b.cur, gap, s, s, 0);
    const p = b.add(rc, y + dy, b.r.chance(0.3) ? "path" : "ground", { roots: 3 });
    y = p.y; gaps.push(gap); isl.push(p); b.cur = p;
  }
  const gap = b.r.int(5, 7);
  const foe = b.add(b.rectNext(b.cur, gap, 5, 5, 0), y, "path", { roots: 4 });
  gaps.push(gap); isl.push(foe);
  // crates: enough blocks for every gap with a few to spare
  for (let i = 0; i < isl.length - 1; i++) {
    const p = isl[i];
    const need = gaps[i] + 4;
    b.item("crate", (p.x0 + p.x1) / 2 + (i === 0 ? 1 : 0), p.y + 0.5, (p.z0 + p.z1) / 2 + (i === 0 ? 1 : 0), p.id, need);
    if (i > 0) b.coinsOn(p, 2);
  }
  const bx = (foe.x0 + foe.x1) / 2, bz = foe.z0 + 1;
  const rivalsHome = [];
  for (let i = 0; i < b.def.rivals; i++) rivalsHome.push({ x: bx - 1.5 + 1.5 * i, y: foe.y, z: foe.z1 - 1 });
  b.path = isl.map((p) => p.id);
  return finish(b, home, foe, { islands: isl.map((p) => p.id), beacon: { x: bx, y: foe.y, z: bz, plat: foe.id }, rivalsHome });
}
function buildGuard(b: Builder): Course {
  const core = b.add({ x0: -3, x1: 3, z0: -3, z1: 3 }, 0, "path", { roots: 4 });
  const lanes: { x: number; z: number }[][] = [];
  const dirs = b.r.shuffle([0, 1, 2, 3]).slice(0, b.def.lanes);
  const isl: Plat[] = [core];
  const spawns = [];
  for (const hd of dirs) {
    b.hd = hd; b.cur = core;
    const L = b.r.int(8, 11 + Math.round(2 * Math.min(1, b.def.d)));
    const br = b.rectNext(core, 0, L, 1, 0);
    b.add(br, 0, "bridge", { roots: 0 });
    const sp = b.rectNext(br, 0, 3, 3, 0);
    const s = b.add(sp, 0, "ground", { roots: 3 });
    isl.push(s);
    const [fx, fz] = DIRS[hd];
    const sx = (s.x0 + s.x1) / 2, sz = (s.z0 + s.z1) / 2;
    spawns.push({ x: sx, y: 0, z: sz });
    lanes.push([{ x: sx, z: sz }, { x: fx * 3.2, z: fz * 3.2 }, { x: fx * 1.1, z: fz * 1.1 }]);
  }
  // corner platforms to stand on
  for (const [cx, cz] of [[-5, -5], [5, 5], [5, -5], [-5, 5]]) if (b.r.chance(0.5)) { const rc = { x0: cx - 1, x1: cx, z0: cz - 1, z1: cz }; if (b.free(rc, 1, 0)) b.add(rc, 1, "ground", { roots: 2 }); }
  b.coinsOn(core, 1);
  b.path = [core.id];
  return finish(b, core, core, { core: { x: 0, y: 0, z: 0, plat: core.id, lanes }, islands: isl.map((p) => p.id), spawns });
}
function buildBoss(b: Builder): Course {
  const y = 0;
  const ring = [
    b.add({ x0: -9, x1: 9, z0: 7, z1: 9 }, y, "path", { roots: 3 }),
    b.add({ x0: -9, x1: 9, z0: -9, z1: -7 }, y, "path", { roots: 3 }),
    b.add({ x0: -9, x1: -7, z0: -6, z1: 6 }, y, "path", { roots: 3 }),
    b.add({ x0: 7, x1: 9, z0: -6, z1: 6 }, y, "path", { roots: 3 }),
  ];
  const pillar = b.add({ x0: -2, x1: 2, z0: -2, z1: 2 }, y + 3.5, "stone", { roots: 6 });
  void pillar;
  // switch pillars outside the ring, each reached by a step or two
  const n = b.def.switches;
  const sw: { x: number; y: number; z: number; plat: number }[] = [];
  const angles = [];
  for (let i = 0; i < n; i++) angles.push(((i + 0.5) / n) * Math.PI * 2 + Math.PI * 0.5 + b.r.range(-0.15, 0.15));
  for (const a of angles) {
    const ux = Math.cos(a), uz = Math.sin(a);
    // pick the side of the ring this angle leaves from
    const hd = Math.abs(ux) > Math.abs(uz) ? (ux > 0 ? 1 : 3) : uz > 0 ? 2 : 0;
    const base = hd === 2 ? ring[0] : hd === 0 ? ring[1] : hd === 3 ? ring[2] : ring[3];
    b.hd = hd; b.cur = base;
    // the step sits off the ring at this angle's position along the side
    const along = hd === 0 || hd === 2 ? Math.round(ux * 8) : Math.round(uz * 8);
    const lc = latMid(base, hd);
    const s1 = rectFor(hd, farAlong(base, hd) + sgn(hd) * 2, 1, along, 2);
    void lc;
    const hard = b.def.d > 0.55;
    const p1 = b.add(s1, y + 1, hard ? "crumble" : "ground", { roots: 2 });
    const s2 = rectFor(hd, farAlong(p1, hd) + sgn(hd) * 2, 2, along, 2);
    const p2 = b.add(s2, y + 2, "gold", { roots: 3 });
    sw.push({ x: (p2.x0 + p2.x1) / 2, y: p2.y, z: (p2.z0 + p2.z1) / 2, plat: p2.id });
  }
  b.coinsOn(ring[0], 1);
  b.path = ring.map((p) => p.id);
  const st = ring[0];
  const c = finish(b, st, st, { boss: { cx: 0, cy: y + 3.5, cz: 0, floorY: y, switches: sw }, islands: ring.map((p) => p.id) });
  c.start = { x: 0, y, z: 8, yaw: 0 };
  return c;
}

export function buildCourse(def: StageDef): Course {
  const b = new Builder(def, new Rng(def.seed));
  let c: Course;
  switch (def.type) {
    case "stars": c = buildStars(b); break;
    case "tower": c = buildTower(b); break;
    case "night": c = buildNight(b); break;
    case "bridge": c = buildBridge(b); break;
    case "guard": c = buildGuard(b); break;
    case "boss": c = buildBoss(b); break;
    default: c = buildRun(b);
  }
  // hearts now and then on long courses
  if ((def.type === "run" || def.type === "stars" || def.type === "race" || def.type === "tower") && c.path.length > 24) {
    const r = new Rng(hash(def.seed, 0x4ea7));
    if (r.chance(0.45)) { const p = c.plats[c.path[Math.floor(c.path.length * r.range(0.4, 0.7))]]; if (p.kind !== "lava") c.items.push({ id: c.items.length, kind: "heart", x: (p.x0 + p.x1) / 2, y: p.y + 0.9, z: (p.z0 + p.z1) / 2, plat: p.id, taken: false, n: 0 }); }
  }
  // nothing worth chasing sits in a spinner's sweep: it moves to a corner of the platform, out of the bar's reach
  for (const s of c.spinners) for (const it of c.items) {
    if (it.plat !== s.plat || it.kind === "coin" || Math.hypot(it.x - s.cx, it.z - s.cz) > s.len + 0.45) continue;
    const p = c.plats[s.plat], k = hash(def.seed, it.id) % 4;
    it.x = k & 1 ? p.x1 : p.x0; it.z = k & 2 ? p.z1 : p.z0;
  }
  decorate(b, def.type === "boss" ? 6 : 8 + Math.min(10, Math.round(c.path.length / 6)));
  return c;
}
/** can Kubo jump from a to b at some moment (movers are tried over their whole cycle)? */
export function jumpable(a: Plat, b: Plat, speed = JUMP_SLACK.speed, lead = JUMP_SLACK.lead): boolean {
  const v = a.kind === "bounce" ? BOUNCE_V : undefined;
  if (!a.mv && !b.mv) return canJump(rectGap(a, b), b.y - a.y, speed, lead, v);
  const ra = { x0: 0, x1: 0, z0: 0, z1: 0 }, rb = { x0: 0, x1: 0, z0: 0, z1: 0 };
  const per = (a.mv?.period ?? 1) * (b.mv?.period ?? 1) * (a.mv && b.mv ? 1 : 1);
  const P = a.mv && b.mv ? 160 : 48;
  for (let i = 0; i < P; i++) {
    const t = (i / P) * per;
    rectAt(a, t, ra); rectAt(b, t, rb);
    if (canJump(rectGap(ra, rb), topAt(b, t) - topAt(a, t), speed, lead, v)) return true;
  }
  return false;
}
export const JUMP_SLACK = { speed: RUN * 0.97, lead: R - 0.06 };
