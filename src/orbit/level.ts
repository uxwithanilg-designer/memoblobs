// Orbit Up — building a stage: the road through space and everything on it.
// The road is a centre line sampled every metre (it winds left and right around a forward heading, rises and falls
// and banks into turns), with a width, rails, gaps and ramps per metre. A stage is 15-20 sectors of about a minute
// each. A sector has a kind (a highway of stardust, a rival field, a spinner alley, ice tunnels, black holes...) and
// is filled with patterns. Levels are worked out after the shapes: a sector has a budget of levels to give (stardust,
// smaller planets, gates, comets) and the expected level E grows as if the player collected a fair share of it.
// Red planets are bigger than E, guardians ask for most of E, and the Star Tower's blocks are measured against it.
import { Rng, clamp, hash, lerp } from "./core";
import type { StageDef } from "./stages";

export type SectorKind = "highway" | "field" | "gates" | "spinners" | "bars" | "warp" | "jumps" | "pendulums" | "ice" | "narrow" | "rollers" | "void" | "moons" | "flares" | "colors" | "guardian" | "boss";
export type ObjK = "rival" | "slab" | "spinner" | "pendulum" | "sweeper" | "slider" | "post" | "hole" | "vent" | "gate" | "pad" | "ramp" | "tunnel" | "cgate" | "ring" | "guardian" | "boss" | "tower" | "comet" | "power";
export type GateOp = "+" | "x" | "-";
export type Power = "magnet" | "shield" | "giant";

/** stardust: one grain */
export interface Dust { s: number; u: number; h: number; v: number; col: number; alive: boolean; sector: number; mark: number }
export interface Obj {
  id: number; k: ObjK; s: number; u: number; sector: number;
  /** kind-specific numbers (see the builders) */
  a: number; b: number; c: number; w: number; ph: number;
  /** level: rival/guardian/boss level, tunnel need, gate value (left) */
  L: number;
  /** gates: left op, right op and value */
  op: GateOp; op2: GateOp; L2: number;
  /** rival look, power kind index, colour */
  style: number;
  /** rival motion: 0 still, 1 sway, 2 roll at you, 3 orbit */
  move: number;
  /** starting place (motion and resets) */
  s0: number; u0: number;
  alive: boolean; used: boolean; awake: number;
  /** a roller's s when it woke */
  b2: number;
  /** the level the stage was built with (rivals are fitted to you as they come into view) */
  L0: number;
  name: string;
  mark: number;
}
export interface Sector { i: number; s0: number; s1: number; kind: SectorKind; E0: number; E1: number; guard: Obj | null }
export interface Layout {
  def: StageDef; len: number;
  /** centre line, per metre */
  px: Float32Array; py: Float32Array; pz: Float32Array; yaw: Float32Array; bank: Float32Array;
  /** per metre: width, rail (1), gap (1), ramp height, tunnel (1) */
  wid: Float32Array; rail: Uint8Array; gap: Uint8Array; ramp: Float32Array; tube: Uint8Array;
  sectors: Sector[]; objs: Obj[]; dust: Dust[];
  towerS: number; tower: number[]; endE: number;
  /** the level challenge's target (when the challenge is "level") */
  levelTarget: number;
  /** speed scale per metre (boss arenas slow down) */
  spd: Float32Array;
}

export const R_OF = (L: number) => clamp(0.3 + 0.085 * Math.log2(Math.max(1, L) + 1), 0.36, 1.7);
export const TOWER_LEN = 70, RUNOUT = 60;
const SECTOR_SEC = 60;

// when each sector kind first shows up, in "sectors played" (stage n starts at (n-1)*12)
const UNLOCK: Record<SectorKind, number> = { highway: 0, field: 0, gates: 1, spinners: 2, bars: 3, warp: 5, jumps: 6, pendulums: 8, ice: 10, narrow: 12, rollers: 16, void: 22, moons: 28, flares: 34, colors: 42, guardian: 0, boss: 0 };
const POOL: SectorKind[] = ["highway", "field", "gates", "spinners", "bars", "warp", "jumps", "pendulums", "ice", "narrow", "rollers", "void", "moons", "flares", "colors"];

/** the stage's sector plan */
function planSectors(def: StageDef, r: Rng): SectorKind[] {
  const out: SectorKind[] = [];
  const base = (def.n - 1) * 12;
  for (let i = 0; i < def.sectors; i++) {
    if (i === def.sectors - 1 && def.boss) { out.push("boss"); continue; }
    if (i % 5 === 4) { out.push("guardian"); continue; }
    if (i === 0) { out.push(def.n === 1 ? "highway" : r.pick<SectorKind>(["highway", "field", "gates"])); continue; }
    const ug = base + i;
    const pool = POOL.filter((k) => UNLOCK[k] <= ug && k !== out[i - 1] && k !== out[i - 2]);
    // the newest kind gets a better chance, so each stage shows something fresh
    const fresh = pool.filter((k) => UNLOCK[k] > ug - 14 && UNLOCK[k] <= ug);
    out.push(fresh.length && r.chance(0.35) ? r.pick(fresh) : r.pick(pool));
  }
  return out;
}

interface Ctx {
  r: Rng; def: StageDef; L: Layout; si: number; d: number; v: number;
  objs: Obj[]; dust: Dust[];
  /** expected ball radius here (gaps are cut for it) */
  rb: number;
}
let OID = 1;
function obj(c: Ctx, k: ObjK, s: number, u: number, p: Partial<Obj> = {}): Obj {
  const o: Obj = { id: OID++, k, s, u, sector: c.si, a: 0, b: 0, c: 0, w: 0, ph: 0, L: 0, op: "+", op2: "+", L2: 0, style: 0, move: 0, s0: s, u0: u, alive: true, used: false, awake: 0, b2: 0, L0: 0, name: "", mark: 0, ...p };
  o.s0 = o.s; o.u0 = o.u;
  c.objs.push(o);
  return o;
}
function grain(c: Ctx, s: number, u: number, h = 0, col = 0) { c.dust.push({ s, u, h, v: 1, col, alive: true, sector: c.si, mark: 0 }); }
const W = (c: Ctx, s: number) => c.L.wid[clamp(Math.round(s), 0, c.L.len)];
function setWidth(c: Ctx, s0: number, s1: number, w: number, rail: boolean) {
  for (let i = Math.max(0, Math.floor(s0)); i <= Math.min(c.L.len, Math.ceil(s1)); i++) { c.L.wid[i] = w; c.L.rail[i] = rail ? 1 : 0; }
}

// ---------------------------------------------------------------- patterns (each returns the metres it used)
/** a trail of stardust: a lane, a zig-zag, a wave, two lanes or a spiral */
function dustRun(c: Ctx, s: number, len: number, shape?: number) {
  const r = c.r, w = W(c, s) / 2 - 0.5;
  const sh = shape ?? r.int(0, 4);
  const lane = r.range(-w, w) * 0.8, gap = 2.2;
  for (let x = 0; x < len; x += gap) {
    const k = x / len;
    if (sh === 0) grain(c, s + x, lane);
    else if (sh === 1) grain(c, s + x, w * (Math.floor(x / 9) % 2 ? 0.7 : -0.7) * (1 - Math.abs(((x % 9) / 9) * 2 - 1)) * 1.2 - w * 0.1);
    else if (sh === 2) grain(c, s + x, Math.sin(k * Math.PI * 3 + lane) * w * 0.85);
    else if (sh === 3) { grain(c, s + x, -w * 0.6); grain(c, s + x, w * 0.6); }
    else grain(c, s + x, Math.sin(k * Math.PI * 6) * w * 0.7 * k + lane * (1 - k));
  }
  return len;
}
function rivals(c: Ctx, s: number, len: number, n: number, redP: number, moving: number) {
  const r = c.r;
  for (let i = 0; i < n; i++) {
    const w = W(c, s) / 2 - 0.4;
    const red = r.chance(redP);
    const o = obj(c, "rival", s + (i + r.range(0.2, 0.8)) * (len / n), r.range(-w, w) * 0.85, { style: r.int(0, 7), b: red ? 1 : 0 });
    if (r.chance(moving)) { o.move = 1; o.a = r.range(0.8, Math.min(2.4, w)); o.c = r.range(0.8, 1.8); o.ph = r.range(0, 6.28); o.u = o.u0 = clamp(o.u, -w + o.a, w - o.a); }
    // a little stardust around the green ones
    if (!red && r.chance(0.5)) for (let k = 1; k <= 4; k++) grain(c, o.s - k * 2.2, o.u);
  }
  return len;
}
function field(c: Ctx, s: number) {
  const len = 70 * c.v / 11;
  rivals(c, s, len, Math.round(5 + c.d * 4), 0.3 + c.d * 0.2, 0.15 + c.d * 0.4);
  dustRun(c, s + 4, len - 8, 2);
  return len;
}
function rollers(c: Ctx, s: number) {
  const r = c.r, len = 70 * c.v / 11, n = Math.round(4 + c.d * 4);
  for (let i = 0; i < n; i++) {
    const w = W(c, s) / 2 - 0.5, red = r.chance(0.55 + c.d * 0.15);
    obj(c, "rival", s + 20 + (i / n) * (len - 10), r.range(-w, w), { style: r.int(0, 7), b: red ? 1 : 0, move: 2, a: r.range(3.5, 5.5 + c.d * 3) });
  }
  dustRun(c, s, len, r.pick([0, 3]));
  return len;
}
function moons(c: Ctx, s: number) {
  const r = c.r, w = W(c, s) / 2;
  const cu = r.range(-w * 0.25, w * 0.25), R = Math.max(1.4, Math.min(2.6, w - Math.abs(cu) - 0.5));
  obj(c, "rival", s + 22, cu, { style: r.int(0, 7), b: 1, a: 1.6 });
  const n = r.int(3, 5), om = r.range(0.9, 1.5) * (r.chance(0.5) ? 1 : -1);
  for (let k = 0; k < n; k++) obj(c, "rival", s + 22, cu, { style: r.int(0, 7), move: 3, a: R, c: om, ph: (k / n) * Math.PI * 2, b: r.chance(0.2 + c.d * 0.2) ? 1 : 0 });
  dustRun(c, s, 14, 0);
  return 48;
}
/** rows of bars across the road with one gap each */
function bars(c: Ctx, s: number) {
  const r = c.r, rows = r.int(2, 3 + Math.round(c.d)), sp = r.range(11, 14) * c.v / 11;
  let gu = 0;
  for (let i = 0; i < rows; i++) {
    const w = W(c, s) / 2, gw = c.rb * 2 + 1.1 - c.d * 0.25;
    gu = clamp(gu + r.range(-w, w) * 0.9, -w + gw / 2 + 0.2, w - gw / 2 - 0.2);
    const ss = s + 6 + i * sp;
    if (gu - gw / 2 > -w) obj(c, "slab", ss, (-w + gu - gw / 2) / 2, { w: gu - gw / 2 + w });
    if (gu + gw / 2 < w) obj(c, "slab", ss, (w + gu + gw / 2) / 2, { w: w - gu - gw / 2 });
    for (let k = -2; k <= 1; k++) grain(c, ss + k * 2.2, gu);
    if (i === rows - 1 && r.chance(0.25)) obj(c, "comet", ss + 1.5, gu);
  }
  return 10 + rows * sp;
}
function sliders(c: Ctx, s: number) {
  const r = c.r, n = r.int(2, 4), sp = 12 * c.v / 11;
  for (let i = 0; i < n; i++) {
    const w = W(c, s) / 2, bw = r.range(1.4, 2.2);
    obj(c, "slider", s + 6 + i * sp, 0, { w: bw, a: w - bw / 2, c: r.range(1.0, 1.6 + c.d), ph: r.range(0, 6.28) });
    grain(c, s + 6 + i * sp - 4, 0);
  }
  return 10 + n * sp;
}
function spinner(c: Ctx, s: number) {
  const r = c.r, w = W(c, s) / 2;
  const arms = c.d > 0.15 && r.chance(0.5) ? 4 : 2;
  obj(c, "spinner", s + 14, 0, { a: w + 0.3, b: arms, c: r.range(1.3, 1.9 + c.d * 0.9) * (r.chance(0.5) ? 1 : -1), ph: r.range(0, 6.28) });
  dustRun(c, s, 26, r.pick([0, 2]));
  if (r.chance(0.2)) obj(c, "comet", s + 14, 0);
  return 30 * c.v / 11;
}
function pendulums(c: Ctx, s: number) {
  const r = c.r, n = r.int(1, 2 + Math.round(c.d)), sp = 13 * c.v / 11;
  for (let i = 0; i < n; i++) {
    const w = W(c, s) / 2;
    obj(c, "pendulum", s + 8 + i * sp, 0, { a: 5.2, b: Math.min(1.05, w * 0.33), c: r.range(1.6, 2.2 + c.d * 0.6), w: Math.min(0.95, Math.asin(Math.min(0.95, (w - 0.2) / 5.2))), ph: i * 1.7 + r.range(0, 1) });
    grain(c, s + 8 + i * sp - 3, r.range(-w, w) * 0.6);
  }
  dustRun(c, s, 8 + n * sp, 0);
  return 10 + n * sp;
}
function sweeper(c: Ctx, s: number) {
  const r = c.r, w = W(c, s) / 2, side = r.chance(0.5) ? 1 : -1;
  obj(c, "sweeper", s + 12, side * (w + 0.5), { a: w * 2 + 0.6, b: side, c: r.range(1.2, 1.8 + c.d * 0.8) * (r.chance(0.5) ? 1 : -1), ph: r.range(0, 6.28) });
  dustRun(c, s, 24, 1);
  return 28 * c.v / 11;
}
function posts(c: Ctx, s: number) {
  const r = c.r, n = r.int(6, 10), len = 60 * c.v / 11;
  for (let i = 0; i < n; i++) {
    // always leave a way past on the far side, wide enough for the ball expected here
    const w = W(c, s) / 2, lo = Math.max(0.2, 2 * c.rb + 1.0 - w), hi = w - 0.4;
    if (lo > hi) continue;
    obj(c, "post", s + 6 + (i / n) * (len - 8), (i % 2 ? 1 : -1) * r.range(lo, hi), { a: 0.35 });
  }
  dustRun(c, s, len, 2);
  return len;
}
function gates(c: Ctx, s: number) {
  obj(c, "gate", s + 16, 0, {});
  dustRun(c, s, 10, 3);
  return 26;
}
function warp(c: Ctx, s: number) {
  const r = c.r, w = W(c, s) / 2;
  const u = r.range(-w * 0.5, w * 0.5);
  obj(c, "pad", s + 6, u, { w: 2.0 });
  for (let x = 10; x < 46; x += 2.4) grain(c, s + x, u + Math.sin(x / 7) * 1.2);
  return 50 * c.v / 11;
}
function jump(c: Ctx, s: number) {
  const r = c.r, H = 1.3, rl = 7;
  // flight: launch speed from the ramp's slope, gap ≈ half the nominal flight
  const v = c.v, vh = v * (H / rl) * 1.5, g = c.def.lowGrav ? 13 : 24;
  const tf = (vh + Math.sqrt(vh * vh + 2 * g * H)) / g, dist = v * tf;
  const gap = clamp(dist * 0.48, 5, 16);
  const s1 = s + 6;
  obj(c, "ramp", s1, 0, { a: rl, b: H });
  for (let i = Math.ceil(s1); i < s1 + rl; i++) c.L.ramp[i] = ((i - s1) / rl) * H;
  for (let i = Math.ceil(s1 + rl); i < s1 + rl + gap; i++) c.L.gap[i] = 1;
  // a stardust arch over the gap
  const u = r.range(-1, 1) * (W(c, s) / 2 - 1);
  for (let x = 0; x < dist; x += 1.6) { const t = x / v; grain(c, s1 + rl + x, u, Math.max(0, H + vh * t - g * t * t / 2) * 0.9); }
  if (r.chance(0.3)) { const t = tf / 2; obj(c, "comet", s1 + rl + v * t, -u * 0.5, { a: Math.max(0.6, H + vh * t - g * t * t / 2) }); }
  return 6 + rl + dist + 10;
}
function tunnel(c: Ctx, s: number) {
  const r = c.r, len = r.range(50, 80) * c.v / 11;
  obj(c, "tunnel", s + 4, 0, { a: len });
  for (let i = Math.ceil(s + 4); i < s + 4 + len; i++) c.L.tube[i] = 1;
  dustRun(c, s + 8, len - 6, r.pick([1, 2, 4]));
  if (c.d > 0.2) rivals(c, s + 14, len - 18, r.int(1, 3), 0.6, 0.3);
  return len + 8;
}
function holes(c: Ctx, s: number) {
  const r = c.r, n = r.int(2, 3 + Math.round(c.d)), len = 64 * c.v / 11;
  for (let i = 0; i < n; i++) {
    const w = W(c, s) / 2;
    const o = obj(c, "hole", s + 10 + (i / n) * (len - 16), r.range(-w, w) * 0.55, { a: r.range(1.1, 1.5) });
    for (let k = 0; k < 6; k++) grain(c, o.s + Math.cos(k) * (o.a + 1.0), o.u + Math.sin(k) * (o.a + 1.0) * 0.7);
  }
  return len;
}
function vents(c: Ctx, s: number) {
  const r = c.r, rows = r.int(3, 4 + Math.round(c.d)), sp = 9 * c.v / 11;
  for (let i = 0; i < rows; i++) {
    const w = W(c, s) / 2, lanes = clamp(Math.floor((w * 2) / (c.rb * 2 + 0.9)), 2, 3), lw = (w * 2) / lanes;
    const off = r.int(0, lanes - 1), per = r.range(1.8, 2.4);
    for (let k = 0; k < lanes; k++) obj(c, "vent", s + 6 + i * sp, -w + lw * (k + 0.5), { w: lw, c: per, ph: ((k + off) % lanes) / lanes * per + i * 0.4 });
    grain(c, s + 6 + i * sp - 3, -w + lw * (r.int(0, lanes - 1) + 0.5));
  }
  return 10 + rows * sp;
}
function colors(c: Ctx, s: number) {
  const r = c.r, len = 60 * c.v / 11, col = r.int(1, 2);
  obj(c, "cgate", s + 4, 0, { style: col });
  const w = W(c, s) / 2 - 0.6;
  for (let x = 10; x < len; x += 2.2) {
    const flip = Math.floor(x / 14) % 2;
    grain(c, s + x, -w * 0.55, 0, flip ? col : 3 - col);
    grain(c, s + x, w * 0.55, 0, flip ? 3 - col : col);
  }
  obj(c, "cgate", s + len, 0, { style: 0 });
  return len + 4;
}
function power(c: Ctx, s: number) {
  const r = c.r, w = W(c, s) / 2;
  obj(c, "power", s + 4, r.range(-w, w) * 0.6, { style: r.int(0, 2) });
  return 10;
}

// ---------------------------------------------------------------- the stage
export function buildStage(def: StageDef, salt = 0): Layout {
  const r = new Rng(hash(def.seed, salt, 77));
  const kinds = planSectors(def, r);
  const v = def.speed;
  const lens = kinds.map((k) => (k === "guardian" ? 70 + v * 50 : k === "boss" ? 110 + v * 52 : v * SECTOR_SEC));
  const total = Math.ceil(lens.reduce((a, b) => a + b, 0) + 40 + TOWER_LEN + RUNOUT);
  const n = total + 1;
  const L: Layout = {
    def, len: total, px: new Float32Array(n), py: new Float32Array(n), pz: new Float32Array(n), yaw: new Float32Array(n), bank: new Float32Array(n),
    wid: new Float32Array(n), rail: new Uint8Array(n), gap: new Uint8Array(n), ramp: new Float32Array(n), tube: new Uint8Array(n), spd: new Float32Array(n).fill(1),
    sectors: [], objs: [], dust: [], towerS: 0, tower: [], endE: 1, levelTarget: 0,
  };
  // the centre line: curvature pieces steered back toward the main heading, gentle hills, banked turns
  let yaw = 0, k = 0, kt = 0, nextK = 0, y = 0;
  const hill = [r.range(0, 6.28), r.range(0, 6.28), r.range(0, 6.28)];
  const kMax = (1 / 55) * (0.7 + def.d * 0.6);
  let x = 0, z = 0;
  for (let i = 0; i < n; i++) {
    if (i >= nextK) { nextK = i + r.range(40, 140); kt = r.chance(0.25) ? 0 : r.range(-kMax, kMax); if (Math.abs(yaw) > 0.8) kt = -Math.sign(yaw) * Math.abs(kt || kMax * 0.6); }
    // the start and the Star Tower's run-in are straight and level
    if (i < 50 || i > n - 240) kt = 0;
    k += (kt - k) * (i > n - 240 ? 0.08 : 0.03);
    yaw += k;
    const yy = (q: number) => Math.sin(q / 173 + hill[0]) * 9 + Math.sin(q / 61 + hill[1]) * 3 + Math.sin(q / 389 + hill[2]) * 16;
    y = i > n - 240 ? lerp(yy(i), yy(n - 240), clamp((i - (n - 240)) / 40, 0, 1)) : yy(i);
    L.px[i] = x; L.py[i] = y; L.pz[i] = z; L.yaw[i] = yaw; L.bank[i] = clamp(-k * 26, -0.22, 0.22);
    x += Math.sin(yaw); z -= Math.cos(yaw);
  }
  // sectors
  let s = 0, E = 1;
  const p = 0.45 + Math.min(1, def.d) * 0.15;
  const allObjs: Obj[] = [], allDust: Dust[] = [];
  for (let i = 0; i < kinds.length; i++) {
    const kind = kinds[i], len = lens[i], s0 = s, s1 = s + len;
    const d = clamp(def.d + 0.14 * (i / kinds.length), 0, 1.4);
    const rb = R_OF(E * 2.5);
    const baseW = 4.4 + 2.3 * R_OF(E * 1.6) - Math.min(1, d) * 0.5;
    const railP = kind === "guardian" || kind === "boss" ? 1 : clamp(1 - d * 0.75, 0.25, 1);
    const c: Ctx = { r, def, L, si: i, d, v, objs: [], dust: [], rb };
    setWidth(c, s0, s1, baseW, r.chance(railP));
    // the checkpoint ring and a calm run-in
    obj(c, "ring", s0 + 6, 0);
    let at = s0 + 26;
    const end = kind === "guardian" ? s1 - 60 : kind === "boss" ? s1 - 120 : s1 - 4;
    dustRun(c, s0 + 8, 16, 0);
    let flip = false;
    const fill = (fn: (c: Ctx, s: number) => number) => { const used = fn(c, at); at += used + r.range(6, 12) * v / 11; };
    while (at < end - 30) {
      flip = !flip;
      // patterns per sector kind (plus breathers of stardust and the odd power-up)
      const kk: SectorKind = kind === "guardian" || kind === "boss" ? r.pick<SectorKind>(["field", "highway", "gates"]) : kind;
      if (r.chance(0.12)) { fill(power); continue; }
      switch (kk) {
        case "highway": fill(r.chance(0.6) ? (cc, ss) => dustRun(cc, ss, r.range(40, 70) * v / 11) : (cc, ss) => { rivals(cc, ss, 40, r.int(2, 4), 0.3, 0.2); return dustRun(cc, ss, 40, 2); }); break;
        case "field": fill(flip ? field : (cc, ss) => dustRun(cc, ss, 30)); break;
        case "gates": fill(flip ? gates : field); break;
        case "spinners": fill(flip ? spinner : (cc, ss) => dustRun(cc, ss, 24, 2)); break;
        case "bars": fill(flip ? bars : d > 0.4 && r.chance(0.5) ? sliders : (cc, ss) => dustRun(cc, ss, 24)); break;
        case "warp": fill(flip ? warp : field); break;
        case "jumps": fill(flip ? jump : (cc, ss) => dustRun(cc, ss, 26)); break;
        case "pendulums": fill(flip ? pendulums : (cc, ss) => dustRun(cc, ss, 24)); break;
        case "ice": fill(flip ? tunnel : field); break;
        case "narrow": {
          const nw = Math.max(c.rb * 2 + 2.2, baseW * 0.62);
          setWidth(c, at, Math.min(end, at + 90 * v / 11), nw, r.chance(railP * 0.8));
          fill(flip ? (d > 0.1 && r.chance(0.6) ? sweeper : posts) : (cc, ss) => dustRun(cc, ss, 30, 2));
          break;
        }
        case "rollers": fill(flip ? rollers : (cc, ss) => dustRun(cc, ss, 24)); break;
        case "void": fill(flip ? holes : field); break;
        case "moons": fill(flip ? moons : field); break;
        case "flares": fill(flip ? vents : (cc, ss) => dustRun(cc, ss, 24)); break;
        case "colors": fill(flip ? colors : field); break;
        default: fill(field);
      }
    }
    // guardian / boss arenas: a wide railed bowl, the big planet at the far end
    let guard: Obj | null = null;
    if (kind === "guardian" || kind === "boss") {
      const a0 = kind === "boss" ? s1 - 120 : s1 - 60;
      setWidth(c, a0, s1, baseW + 3.2, true);
      dustRun(c, a0 + 4, 30, 3);
      if (kind === "boss") {
        for (let j = 0; j < 4; j++) rivals(c, a0 + 10 + j * 22, 20, 2, 0, 0.6);
        guard = obj(c, "boss", s1 - 18, 0, { name: def.boss!.name, style: r.int(0, 7), a: 2.2, c: 0.7, b: def.boss!.tier });
        for (let j = Math.floor(a0); j < s1; j++) L.spd[j] = 0.72;
      } else {
        rivals(c, a0 + 8, 30, 3, 0, 0.3);
        guard = obj(c, "guardian", s1 - 14, 0, { name: r.pick(["Grumble", "Big Bertha", "Rocko", "Gloom", "Moonface", "Old Crater", "Thud", "Boulderdash", "Hulk Moon", "Sir Lumpy"]), style: r.int(0, 7), a: 1.6, c: 0.6 });
      }
    }
    // ---------------------------------------------------------------- levels for this sector
    const A = E * 1.0 + 30;
    const grains = c.dust.length || 1;
    const greens = c.objs.filter((o) => o.k === "rival" && !o.b);
    const reds = c.objs.filter((o) => o.k === "rival" && o.b);
    const comets = c.objs.filter((o) => o.k === "comet");
    const gatesN = c.objs.filter((o) => o.k === "gate").length;
    const dv = Math.max(1, Math.round((A * 0.36) / grains));
    for (const g of c.dust) g.v = dv;
    const E1est = E + p * A;
    const Eat = (ss: number) => lerp(E, E1est, clamp((ss - s0) / len, 0, 1));
    let gsum = 0;
    for (const o of greens) { const share = (A * 0.4) / Math.max(1, greens.length) * r.range(0.5, 1.5); o.L = Math.max(1, Math.round(Math.min(share, Eat(o.s) * 0.55))); gsum += o.L; }
    for (const o of reds) o.L = Math.max(Math.round(Eat(o.s)) + 2, Math.round(Eat(o.s) * r.range(1.4, 2.2 + d * 1.2)));
    for (const o of comets) o.L = Math.max(3, Math.round(A * 0.07));
    for (const o of c.objs) {
      if (o.k === "tunnel") o.L = Math.max(3, Math.round(Eat(o.s) * r.range(0.45, 0.8 + d * 0.15)));
      if (o.k === "gate") {
        const e = Eat(o.s);
        // one good side, one weaker or a trap; which side is which changes. a/b keep the share of your level each
        // side gives (the numbers are fitted to you when the gate comes into view)
        const gk = r.range(0.3, 0.55), bk = r.range(0.06, 0.15);
        const good: [GateOp, number, number] = ["+", Math.max(5, niceRound(e * gk)), gk];
        const bad: [GateOp, number, number] = r.chance(0.35 + d * 0.3) ? ["-", r.pick([20, 25, 30, 40]), 0] : ["+", Math.max(2, niceRound(e * bk)), bk];
        const [lft, rgt] = r.chance(0.5) ? [good, bad] : [bad, good];
        o.op = lft[0]; o.L = lft[1]; o.a = lft[2]; o.op2 = rgt[0]; o.L2 = rgt[1]; o.b = rgt[2]; o.c = e;
      }
    }
    const gate = gatesN * E * 0.25;
    const got = dv * c.dust.length + gsum + comets.length * Math.max(3, Math.round(A * 0.07)) + gate;
    let E1 = E + p * got;
    if (guard) {
      const req = guard.k === "boss" ? 0.8 + Math.min(1, d) * 0.22 : 0.68 + Math.min(1, d) * 0.22;
      guard.L = Math.max(5, Math.round(E1 * req));
      E1 += guard.L * 0.5;
    }
    // reds near the end of the sector measured against the new E as well
    L.sectors.push({ i, s0, s1, kind, E0: E, E1, guard });
    allObjs.push(...c.objs); allDust.push(...c.dust);
    E = E1;
    s = s1;
  }
  // the Star Tower: a run-in, then ten crystal walls of growing numbers
  L.towerS = s + 30;
  L.endE = E;
  const mult = [0.05, 0.1, 0.18, 0.28, 0.4, 0.55, 0.72, 0.92, 1.15, 1.45];
  L.tower = mult.map((m) => Math.max(2, niceRound(E * m * (0.9 + def.d * 0.25))));
  setWidth({ L } as Ctx, s, L.len, 4.4 + 2.3 * R_OF(E * 1.6) + 1.5, true);
  const cT: Ctx = { r, def, L, si: kinds.length - 1, d: def.d, v, objs: [], dust: [], rb: R_OF(E) };
  dustRun(cT, s + 2, 24, 0);
  obj(cT, "tower", L.towerS, 0);
  for (const g of cT.dust) g.v = Math.max(1, Math.round(E * 0.004));
  allObjs.push(...cT.objs); allDust.push(...cT.dust);
  // keep every rival and trap inside the road it ended up on (narrow stretches came after the shapes)
  for (const o of allObjs) {
    if (o.k !== "rival" || o.move === 3) continue;
    const w = L.wid[clamp(Math.round(o.s), 0, L.len)] / 2 - R_OF(o.L) * 0.6;
    o.u = o.u0 = clamp(o.u, -w + (o.move === 1 ? o.a : 0), w - (o.move === 1 ? o.a : 0));
    if (o.move === 1 && w - o.a < -w + o.a) { o.move = 0; o.u = o.u0 = 0; }
  }
  for (const g of allDust) { const w = L.wid[clamp(Math.round(g.s), 0, L.len)] / 2 - 0.35; g.u = clamp(g.u, -w, w); }
  // smooth the width so the road's edges flow
  const sm = new Float32Array(L.wid);
  for (let i = 0; i < n; i++) { let a = 0, m = 0; for (let j = -6; j <= 6; j++) { const q = i + j; if (q >= 0 && q < n) { a += L.wid[q]; m++; } } sm[i] = a / m; }
  L.wid.set(sm);
  for (const o of allObjs) o.L0 = o.L;
  allObjs.sort((a, b) => a.s - b.s);
  allDust.sort((a, b) => a.s - b.s);
  L.objs = allObjs; L.dust = allDust;
  L.levelTarget = niceRound(E * 0.75);
  return L;
}

export function niceRound(v: number) {
  if (v < 20) return Math.round(v);
  const p = Math.pow(10, Math.floor(Math.log10(v)) - 1);
  return Math.round(v / p) * p;
}

// ---------------------------------------------------------------- reading the road
export interface Frame { x: number; y: number; z: number; fx: number; fz: number; rx: number; rz: number; bank: number; yaw: number }
/** the road's frame at s (interpolated between samples) */
export function frameAt(L: Layout, s: number, out: Frame): Frame {
  const sc = clamp(s, 0, L.len - 1.001), i = Math.floor(sc), t = sc - i;
  const yaw = L.yaw[i] + (L.yaw[i + 1] - L.yaw[i]) * t;
  out.x = L.px[i] + (L.px[i + 1] - L.px[i]) * t;
  out.y = L.py[i] + (L.py[i + 1] - L.py[i]) * t;
  out.z = L.pz[i] + (L.pz[i + 1] - L.pz[i]) * t;
  // past the ends: carry on straight
  if (s > L.len - 1) { const e = s - (L.len - 1); out.x += Math.sin(yaw) * e; out.z -= Math.cos(yaw) * e; }
  if (s < 0) { out.x += Math.sin(yaw) * s; out.z -= Math.cos(yaw) * s; }
  out.fx = Math.sin(yaw); out.fz = -Math.cos(yaw);
  out.rx = Math.cos(yaw); out.rz = Math.sin(yaw);
  out.bank = L.bank[i] + (L.bank[i + 1] - L.bank[i]) * t;
  out.yaw = yaw;
  return out;
}
export const widthAt = (L: Layout, s: number) => L.wid[clamp(Math.round(s), 0, L.len)];
export const railAt = (L: Layout, s: number) => L.rail[clamp(Math.round(s), 0, L.len)] === 1 || L.tube[clamp(Math.round(s), 0, L.len)] === 1;
export const gapAt = (L: Layout, s: number) => s >= 0 && s <= L.len && L.gap[clamp(Math.floor(s), 0, L.len)] === 1;
export const rampAt = (L: Layout, s: number) => { const i = clamp(Math.floor(s), 0, L.len - 1), t = s - i; return L.ramp[i] + (L.ramp[i + 1] - L.ramp[i]) * clamp(t, 0, 1); };
export const sectorAt = (L: Layout, s: number) => { for (let i = L.sectors.length - 1; i >= 0; i--) if (s >= L.sectors[i].s0) return L.sectors[i]; return L.sectors[0]; };
