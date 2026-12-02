// Moonblade Ninja — the level builder. A stage is built from its seed one section at a time, piece by piece: runs of
// ground with rises and drops, spike beds, pits over water, lava or the void, platform stairs, wall-jump shafts, low
// tunnels, rope bridges, swing hooks, moving and crumbling platforms, springs up to high ledges, trap halls (saws,
// fire jets, swinging blades), ambush arenas that close behind you, and hidden upper routes. Each section starts at
// a checkpoint shrine; the mission puts its scrolls, cages, lanterns, lookouts, moon coins, duels and shrines along
// the way; the clan's soldiers and yokai stand guard; props and lanterns dress it; and the Moon Gate (or the boss's
// arena) waits at the end. Every jump fits the ninja's moves: steps of three, gaps of five, walls climbed by wall-jump.
import type { StagePlan } from "./stages";
import type { FoeId, Prop } from "./worlds";
import { clamp, irange, pick, rng, type Rng } from "./util";

export const T = 16, ROWS = 34;
export const EMPTY = 0, SOLID = 1, ONEWAY = 2, SPIKE = 3, CRUMBLE = 4, LIQUID = 5;
export type ThingKind = "coin" | "heart" | "stars" | "orb" | "scroll" | "mooncoin" | "cage" | "lantern" | "shrine" | "gate" | "pot" | "spring" | "hook" | "mover" | "saw" | "flame" | "pendulum" | "barrier" | "defend";
export interface Thing { kind: ThingKind; x: number; y: number; id: number; sec: number; a: number; b: number; c: number; on: boolean; t: number; hp: number; done: boolean; vx: number; vy: number }
export type Role = "" | "lookout" | "general" | "warden" | "wave" | "duel" | "guard";
export interface SpawnDef { kind: FoeId; x: number; y: number; sec: number; id: number; elite: boolean; role: Role; wave: number; arena: number }
export interface PropDef { kind: Prop; x: number; y: number; v: number; back: boolean }
export interface LightDef { x: number; y: number; r: number; c: string; fl: number }
export interface SectionDef { x0: number; x1: number; cpX: number; cpY: number }
export type ArenaKind = "ambush" | "defend" | "duel" | "boss" | "general";
export interface ArenaDef { id: number; x0: number; x1: number; floor: number; waves: number; kind: ArenaKind; sec: number }
export interface Level {
  cols: number; rows: number; grid: Uint8Array; spawns: SpawnDef[]; things: Thing[]; props: PropDef[]; lights: LightDef[];
  sections: SectionDef[]; arenas: ArenaDef[]; start: [number, number]; gate: [number, number]; placed: number;
}

class Gen {
  grid: Uint8Array; x = 0; gy = 24; id = 1; sec = 0;
  spawns: SpawnDef[] = []; things: Thing[] = []; props: PropDef[] = []; lights: LightDef[] = []; sections: SectionDef[] = []; arenas: ArenaDef[] = [];
  placed = 0; d = 0; foes: FoeId[] = [];
  constructor(public cols: number, public r: Rng, public p: StagePlan) { this.grid = new Uint8Array(cols * ROWS); this.d = p.d; this.foes = p.foes; }
  set(c: number, row: number, v: number) { if (c >= 0 && c < this.cols && row >= 0 && row < ROWS) this.grid[row * this.cols + c] = v; }
  get(c: number, row: number) { return c < 0 || c >= this.cols || row < 0 || row >= ROWS ? SOLID : this.grid[row * this.cols + c]; }
  col(c: number, top: number) { for (let row = 0; row < ROWS; row++) this.set(c, row, row >= top ? SOLID : EMPTY); }
  pitCol(c: number) {
    for (let row = 0; row < ROWS; row++) this.set(c, row, EMPTY);
    if (this.p.world.liquid !== "void") { this.set(c, ROWS - 2, LIQUID); this.set(c, ROWS - 1, LIQUID); }
  }
  thing(kind: ThingKind, x: number, y: number, a = 0, b = 0, c = 0): Thing {
    const t: Thing = { kind, x, y, id: this.id++, sec: this.sec, a, b, c, on: false, t: 0, hp: 0, done: false, vx: 0, vy: 0 };
    this.things.push(t); return t;
  }
  coin(x: number, y: number) { this.thing("coin", x, y); }
  coinArc(x0: number, x1: number, y: number, h: number) { const n = Math.max(3, Math.round((x1 - x0) / 14)); for (let i = 0; i <= n; i++) { const t = i / n; this.coin(x0 + (x1 - x0) * t, y - Math.sin(t * Math.PI) * h); } }
  coinLine(x0: number, x1: number, y: number) { for (let x = x0; x <= x1; x += 14) this.coin(x, y); }
  foe(x: number, row: number, o: Partial<SpawnDef> = {}) {
    const kind = o.kind ?? this.pickFoe();
    const fly = kind === "crow" || kind === "wisp";
    const y = fly ? row * T - 40 - this.r() * 40 : kind === "spider" && this.r() < 0.45 ? row * T - 70 : row * T;
    this.spawns.push({ kind, x, y, sec: this.sec, id: this.id++, elite: o.elite ?? this.r() < this.p.elite, role: o.role ?? "", wave: o.wave ?? 0, arena: o.arena ?? 0 });
  }
  pickFoe(): FoeId {
    const n = this.foes.length, r = this.r();
    const i = Math.min(n - 1, Math.floor(Math.pow(r, 1.15 - this.d * 0.6) * n));
    return this.foes[i];
  }
  prop(x: number, row: number, back: boolean) {
    const w = this.p.world, kind = pick(this.r, w.props);
    const isBack = back || kind === "torii" || kind === "house" || kind === "shrine" || kind === "pine" || kind === "sakura" || kind === "maple" || kind === "bamboo" || kind === "banner";
    this.props.push({ kind, x, y: row * T, v: Math.floor(this.r() * 4), back: isBack });
    if (kind === "lantern" || kind === "shrine" || kind === "sign") this.lights.push({ x, y: row * T - (kind === "lantern" ? 18 : 26), r: kind === "sign" ? 34 : 42, c: kind === "sign" ? pick(this.r, ["#ff4ad8", "#3af0ff", "#ffd23f"]) : w.light, fl: kind === "lantern" ? 0.15 : 0.05 });
  }
  /** a stretch of ground at the current height */
  flat(len: number, o: { foes?: boolean; props?: boolean; coins?: boolean } = {}) {
    const x0 = this.x;
    for (let i = 0; i < len; i++) this.col(this.x + i, this.gy);
    if (o.props !== false) for (let i = 2; i < len - 1; i += 3 + Math.floor(this.r() * 4)) if (this.r() < 0.55) this.prop((x0 + i) * T + 8, this.gy, false);
    if (o.foes !== false) this.guards(x0 + 2, x0 + len - 2);
    if (o.coins !== false && this.r() < 0.5) this.coinLine((x0 + 2) * T, (x0 + Math.min(len - 2, 8)) * T, this.gy * T - 14);
    this.x += len;
  }
  guards(c0: number, c1: number) {
    const per = (15 - this.d * 7) / (this.p.mods.includes("swarm") ? 1.5 : 1);
    for (let c = c0 + 3; c < c1; c += per * (0.7 + this.r() * 0.6)) if (this.r() < 0.78) this.foe(c * T + 8, this.gy);
  }
  step(dy: number) { this.gy = clamp(this.gy + dy, 13, 27); }
  pit(w: number) {
    const x0 = this.x;
    for (let i = 0; i < w; i++) this.pitCol(this.x + i);
    if (w >= 5) { const pc = this.x + Math.floor(w / 2) - 1; for (let k = 0; k < 2; k++) this.set(pc + k, this.gy - 1 - (this.r() < 0.5 ? 1 : 0), ONEWAY); }
    this.coinArc(x0 * T - 8, (x0 + w) * T + 8, this.gy * T - 20, 40);
    this.x += w;
  }
  spikes(len: number) {
    const x0 = this.x;
    for (let i = 0; i < len; i++) { this.col(this.x + i, this.gy); if (i > 1 && i < len - 2) this.set(this.x + i, this.gy - 1, SPIKE); }
    if (len > 7) for (let i = 3; i < len - 3; i += 4) { this.set(x0 + i, this.gy - 4, ONEWAY); this.set(x0 + i + 1, this.gy - 4, ONEWAY); this.coin((x0 + i + 1) * T, (this.gy - 5) * T); }
    this.x += len;
  }
  stairs() {
    const steps = 2 + Math.floor(this.r() * 3), x0 = this.x;
    const w = 6 + steps * 5; for (let i = 0; i < w; i++) this.pitCol(this.x + i);
    this.col(this.x, this.gy); this.col(this.x + 1, this.gy);
    let row = this.gy;
    for (let s = 0; s < steps; s++) { row -= 3; const c = x0 + 3 + s * 5; for (let k = 0; k < 3; k++) this.set(c + k, row, ONEWAY); this.coin((c + 1) * T + 8, (row - 1) * T); if (this.r() < 0.3) this.foe((c + 1) * T + 8, row, { kind: "archer" }); }
    this.x += w;
    this.gy = clamp(row + (this.r() < 0.5 ? 0 : 2), 13, 27);
  }
  /** a wall-jump chimney: in through the gap at the foot of the left wall, up between the walls, out on top */
  shaft() {
    const h = 7 + Math.floor(this.r() * 4);
    this.flat(3, { foes: false });
    const top = clamp(this.gy - h, 12, 27), a = this.x, b = this.x + 4;
    for (let i = 0; i < 4; i++) this.col(a + i, this.gy);
    for (let row = top - 2; row <= this.gy - 4; row++) this.set(a, row, SOLID);
    this.col(b, top);
    for (let k = 0; k < 3; k++) this.coin((a + 2) * T, (top + 1 + k * 2) * T);
    this.lights.push({ x: (a + 2) * T, y: (top + 1) * T, r: 36, c: this.p.world.light, fl: 0.1 });
    this.x = b + 1; this.gy = top;
    for (let i = 0; i < 6; i++) this.col(this.x + i, this.gy);
    this.x += 6;
  }
  tunnel(len: number) {
    const x0 = this.x;
    for (let i = 0; i < len; i++) { this.col(this.x + i, this.gy); for (let row = Math.max(0, this.gy - 12); row <= this.gy - 5; row++) this.set(this.x + i, row, SOLID); }
    if (this.r() < 0.5 + this.d * 0.4) this.thing("saw", (x0 + len / 2) * T, (this.gy - 3) * T, (len / 2 - 2) * T, 0, 1);
    this.guards(x0 + 1, x0 + len - 1);
    this.coinLine((x0 + 2) * T, (x0 + len - 2) * T, (this.gy - 2) * T + 4);
    this.x += len;
  }
  bridge(len: number) {
    const x0 = this.x;
    this.flat(2, { foes: false, props: false });
    for (let i = 0; i < len; i++) { this.pitCol(this.x + i); this.set(this.x + i, this.gy, ONEWAY); }
    this.lights.push({ x: (this.x + 1) * T, y: (this.gy - 2) * T, r: 30, c: this.p.world.light, fl: 0.2 });
    if (this.r() < 0.6) this.foe((this.x + len / 2) * T, this.gy, { kind: this.foes.includes("archer") ? "archer" : this.pickFoe() });
    this.coinLine((this.x + 1) * T, (this.x + len - 1) * T, (this.gy - 1) * T - 4);
    this.x += len;
    void x0;
  }
  hookGap() {
    const w = 8 + Math.floor(this.r() * 4);
    for (let i = 0; i < w; i++) this.pitCol(this.x + i);
    const hooks = w > 9 ? 2 : 1;
    for (let k = 0; k < hooks; k++) this.thing("hook", (this.x + ((k + 1) * w) / (hooks + 1)) * T, (this.gy - 6) * T);
    this.coinArc(this.x * T, (this.x + w) * T, (this.gy - 2) * T, 30);
    this.x += w;
  }
  moverGap() {
    const w = 8 + Math.floor(this.r() * 5);
    for (let i = 0; i < w; i++) this.pitCol(this.x + i);
    const vert = this.r() < 0.3;
    this.thing("mover", (this.x + 2) * T, this.gy * T, vert ? 0 : (w - 5) * T, vert ? 4 * T : 0, 40 + this.d * 30);
    if (vert) { this.gy = clamp(this.gy - 3, 13, 27); }
    this.x += w;
  }
  crumbleGap() {
    const w = 7 + Math.floor(this.r() * 5);
    for (let i = 0; i < w; i++) this.pitCol(this.x + i);
    for (let i = 1; i < w - 1; i++) if (i % 3 !== 0 || this.r() < 0.5) this.set(this.x + i, this.gy, CRUMBLE);
    this.coinLine((this.x + 1) * T, (this.x + w - 1) * T, (this.gy - 1) * T);
    this.x += w;
  }
  springUp() {
    this.flat(3, { foes: false });
    this.thing("spring", (this.x - 1) * T, this.gy * T);
    const h = 7 + Math.floor(this.r() * 3);
    this.gy = clamp(this.gy - h, 12, 27);
    for (let i = 0; i < 8; i++) this.col(this.x + i, this.gy);
    this.coinLine((this.x + 1) * T, (this.x + 6) * T, (this.gy - 1) * T);
    this.x += 8;
  }
  trapHall(len: number) {
    const x0 = this.x;
    for (let i = 0; i < len; i++) this.col(this.x + i, this.gy);
    const n = 2 + Math.floor(this.d * 3);
    for (let k = 0; k < n; k++) {
      const c = x0 + 4 + Math.floor(((k + 0.5) * (len - 8)) / n), t = this.r();
      if (t < 0.34) this.thing("flame", c * T + 8, this.gy * T, 1.2 + this.r(), this.r() * 2);
      else if (t < 0.67) this.thing("pendulum", c * T + 8, (this.gy - 9) * T, 7 * T, this.r() * 6, 1.6 + this.d * 0.8);
      else this.thing("saw", c * T + 8, (this.gy - 1) * T + 4, 3 * T, 0, 0.8 + this.d);
    }
    this.coinLine((x0 + 2) * T, (x0 + len - 2) * T, (this.gy - 3) * T);
    this.x += len;
  }
  upper(item: ThingKind | null) {
    const len = 26, x0 = this.x;
    for (let i = 0; i < len; i++) this.col(this.x + i, this.gy);
    const row = this.gy - 7;
    for (let i = 4; i < len - 3; i++) if (i % 6 !== 5) this.set(x0 + i, row - ((i / 6) | 0) % 2, ONEWAY);
    this.set(x0 + 2, this.gy - 1, SOLID); this.set(x0 + 2, this.gy - 2, SOLID); this.set(x0 + 3, this.gy - 1, SOLID); this.set(x0 + 3, this.gy - 2, SOLID);
    this.coinLine((x0 + 5) * T, (x0 + len - 6) * T, (row - 2) * T);
    if (item) { const t = this.thing(item, (x0 + len - 4) * T, (row - 2) * T); this.lights.push({ x: t.x, y: t.y, r: 40, c: item === "scroll" ? "#ffe08a" : "#bfe8ff", fl: 0.05 }); this.placed++; }
    this.guards(x0 + 4, x0 + len - 2);
    this.x += len;
  }
  arena(kind: ArenaKind, waves: number) {
    const len = kind === "boss" ? 46 : kind === "defend" ? 40 : 34, x0 = this.x;
    for (let i = 0; i < len; i++) this.col(this.x + i, this.gy);
    const id = this.id++;
    this.arenas.push({ id, x0: x0 * T, x1: (x0 + len) * T, floor: this.gy * T, waves, kind, sec: this.sec });
    this.thing("barrier", x0 * T + 4, this.gy * T, id); this.thing("barrier", (x0 + len) * T - 4, this.gy * T, id);
    if (kind === "defend") { const t = this.thing("defend", (x0 + len / 2) * T, this.gy * T, id); t.hp = 20; this.lights.push({ x: t.x, y: t.y - 30, r: 70, c: "#ffe08a", fl: 0.05 }); }
    if (kind === "ambush" || kind === "defend") for (let w = 0; w < waves; w++) { const n = 3 + Math.floor(this.d * 4) + w; for (let k = 0; k < n; k++) this.spawns.push({ kind: this.pickFoe(), x: (x0 + (k % 2 ? len - 4 : 4)) * T, y: this.gy * T, sec: this.sec, id: this.id++, elite: this.r() < this.p.elite + w * 0.05, role: "wave", wave: w, arena: id }); }
    if (kind === "duel") for (let w = 0; w < waves; w++) this.spawns.push({ kind: "ninja", x: (x0 + len - 6) * T, y: this.gy * T, sec: this.sec, id: this.id++, elite: true, role: "duel", wave: w, arena: id });
    this.lights.push({ x: (x0 + 1) * T, y: (this.gy - 3) * T, r: 40, c: this.p.world.light, fl: 0.15 }, { x: (x0 + len - 1) * T, y: (this.gy - 3) * T, r: 40, c: this.p.world.light, fl: 0.15 });
    this.x += len;
    return id;
  }
  shrine() {
    for (let i = 0; i < 8; i++) this.col(this.x + i, this.gy);
    const s = this.thing("shrine", (this.x + 3) * T + 8, this.gy * T);
    this.sections.push({ x0: this.x * T, x1: 0, cpX: s.x, cpY: s.y });
    this.lights.push({ x: s.x, y: s.y - 22, r: 52, c: "#ffe2a0", fl: 0.08 });
    this.x += 8;
  }
}

export function buildLevel(p: StagePlan): Level {
  const r = rng(p.seed);
  const extra = p.mission === "boss" ? 140 : 80;
  const g = new Gen(p.sections * (p.secLen + 70) + extra, r, p);
  // the mission's items, spread over the sections
  const perSec: number[] = new Array(p.sections).fill(0);
  const spread = (n: number, from = 0) => { for (let i = 0; i < n; i++) perSec[Math.min(p.sections - 1, from + Math.floor(((i + 0.5) * (p.sections - from)) / n))]++; };
  const m = p.mission;
  if (m === "scrolls" || m === "treasure" || m === "lanterns" || m === "rescue" || m === "stealth") spread(m === "stealth" ? p.target + 3 : p.target, m === "rescue" || m === "stealth" ? 1 : 0);
  const duelSecs = m === "duel" ? new Set(Array.from({ length: p.target }, (_, i) => Math.min(p.sections - 1, 1 + Math.floor(((i + 0.5) * (p.sections - 1)) / p.target)))) : new Set<number>();
  const defendSecs = m === "defend" ? new Set(Array.from({ length: p.target }, (_, i) => Math.min(p.sections - 1, 1 + Math.floor(((i + 0.5) * (p.sections - 1)) / p.target)))) : new Set<number>();
  const huntSecs = m === "hunt" ? new Set([Math.floor(p.sections * 0.3), Math.floor(p.sections * 0.6), p.sections - 1]) : new Set<number>();
  const crumbly = p.mods.includes("crumble") ? 3 : 1;

  g.gy = 24;
  for (let s = 0; s < p.sections; s++) {
    g.sec = s;
    g.d = clamp(p.d + (s / p.sections) * 0.12, 0, 1.2);
    const start = g.x;
    g.shrine();
    const end = start + p.secLen;
    const items = perSec[s];
    let given = 0;
    const gentle = p.n === 1 && s === 0;
    let n = 0;
    while (g.x < end - 30) {
      // the mission's own pieces first, somewhere in the section
      const mid = g.x > start + p.secLen * 0.35;
      if (mid && duelSecs.has(s)) { duelSecs.delete(s); g.arena("duel", 1); continue; }
      if (mid && defendSecs.has(s)) { defendSecs.delete(s); g.arena("defend", 2 + Math.floor(p.d * 2)); continue; }
      if (mid && huntSecs.has(s) && s !== p.sections - 1) { huntSecs.delete(s); const id = g.arena("general", 1); g.spawns.push({ kind: "ninja", x: g.x * T - 6 * T, y: g.gy * T, sec: s, id: g.id++, elite: true, role: "general", wave: 0, arena: id }); continue; }
      if (given < items && g.x > start + 14 + given * ((p.secLen - 40) / Math.max(1, items))) {
        given++;
        if (m === "scrolls" || m === "treasure") { g.upper(m === "scrolls" ? "scroll" : "mooncoin"); continue; }
        if (m === "rescue") { g.flat(4, { foes: false }); g.thing("cage", g.x * T, g.gy * T); g.placed++; g.foe(g.x * T + 40, g.gy, { role: "guard" }); g.foe(g.x * T - 50, g.gy, { role: "guard" }); g.flat(6, { foes: false }); continue; }
        if (m === "lanterns") { g.flat(5, { foes: false }); const hi = r() < 0.4; g.thing("lantern", g.x * T, (g.gy - (hi ? 5 : 0)) * T); if (hi) { g.set(g.x - 1, g.gy - 4, ONEWAY); g.set(g.x, g.gy - 4, ONEWAY); g.set(g.x + 1, g.gy - 4, ONEWAY); } g.placed++; g.flat(6); continue; }
        if (m === "stealth") { g.flat(6, { foes: false }); g.foe(g.x * T + 24, g.gy, { kind: "grunt", role: "lookout", elite: false }); g.placed++; g.flat(10, { foes: false }); continue; }
      }
      if (m === "treasure" && r() < 0.25) { g.thing("mooncoin", g.x * T + 8, (g.gy - 6) * T); }
      const pick = gentle ? choose(r, [["flat", 3], ["step", 2], ["pit", 1.2], ["stairs", 1]]) : choose(r, [
        ["flat", 2.6], ["step", 2], ["pit", 1.8 + g.d * 2], ["spikes", 1 + g.d * 2], ["stairs", 1.2], ["shaft", p.n > 1 ? 0.5 + g.d * 1.2 : 0],
        ["tunnel", 0.8], ["bridge", 0.8], ["hook", p.n > 2 ? 0.6 + g.d : 0], ["mover", p.n > 2 ? 0.6 + g.d : 0], ["crumble", p.n > 3 ? (0.4 + g.d) * crumbly : 0],
        ["spring", 0.5], ["ambush", p.n > 1 && n > 2 ? 0.35 + g.d * 0.7 : 0], ["traps", p.n > 2 ? 0.4 + g.d * 1.4 : 0], ["upper", 0.5],
      ]);
      n++;
      switch (pick) {
        case "flat": g.flat(8 + irange(r, 0, 10)); break;
        case "step": g.flat(3, { foes: false }); g.step(irange(r, -3, 3) || 2); g.flat(4 + irange(r, 0, 4)); break;
        case "pit": g.flat(3, { foes: false }); g.pit(clamp(2 + Math.floor(r() * (3 + g.d * 3)), 2, 6)); g.flat(4); break;
        case "spikes": g.spikes(6 + irange(r, 0, 6)); break;
        case "stairs": g.stairs(); g.flat(5); break;
        case "shaft": g.shaft(); g.flat(4); break;
        case "tunnel": g.tunnel(14 + irange(r, 0, 10)); break;
        case "bridge": g.bridge(9 + irange(r, 0, 8)); g.flat(4, { foes: false }); break;
        case "hook": g.flat(3, { foes: false }); g.hookGap(); g.flat(4); break;
        case "mover": g.flat(3, { foes: false }); g.moverGap(); g.flat(5); break;
        case "crumble": g.flat(3, { foes: false }); g.crumbleGap(); g.flat(4); break;
        case "spring": g.springUp(); g.flat(4); break;
        case "ambush": g.flat(2, { foes: false }); g.arena("ambush", 1 + Math.floor(g.d * 2)); g.flat(3, { foes: false }); break;
        case "traps": g.trapHall(16 + irange(r, 0, 12)); break;
        case "upper": g.upper(null); break;
      }
      if (g.x > end - 30 && given < items) { /* top up below */ }
      while (given < items && g.x >= end - 30) {
        given++;
        if (m === "scrolls" || m === "treasure") g.upper(m === "scrolls" ? "scroll" : "mooncoin");
        else { const kind: ThingKind = m === "rescue" ? "cage" : m === "lanterns" ? "lantern" : "coin"; g.flat(4, { foes: false }); if (m === "stealth") g.foe(g.x * T + 20, g.gy, { kind: "grunt", role: "lookout", elite: false }); else g.thing(kind, g.x * T, g.gy * T); g.placed++; g.flat(4, { foes: false }); }
      }
    }
    g.flat(Math.max(4, end - g.x), { foes: s > 0 });
    g.sections[s].x1 = g.x * T;
  }
  // the finale
  g.sec = p.sections - 1;
  if (m === "boss") { g.flat(6, { foes: false }); g.arena("boss", 1); }
  if (m === "hunt") { g.flat(4, { foes: false }); const id = g.arena("general", 1); g.spawns.push({ kind: "ninja", x: g.x * T - 8 * T, y: g.gy * T, sec: g.sec, id: g.id++, elite: true, role: "general", wave: 0, arena: id }); }
  g.flat(10, { foes: false });
  const gate = g.thing("gate", g.x * T, g.gy * T);
  g.lights.push({ x: gate.x, y: gate.y - 40, r: 90, c: "#cfe8ff", fl: 0.04 });
  g.flat(22, { foes: false, coins: false, props: false });
  // trim the grid to what was built
  const cols = Math.min(g.cols, g.x + 2), grid = new Uint8Array(cols * ROWS);
  for (let row = 0; row < ROWS; row++) grid.set(g.grid.subarray(row * g.cols, row * g.cols + cols), row * cols);
  for (let row = 0; row < ROWS; row++) for (let c = cols - 2; c < cols; c++) grid[row * cols + c] = SOLID;
  const sec0 = g.sections[0];
  return { cols, rows: ROWS, grid, spawns: g.spawns, things: g.things, props: g.props, lights: g.lights, sections: g.sections, arenas: g.arenas, start: [sec0.cpX + 24, sec0.cpY], gate: [gate.x, gate.y], placed: g.placed };
}

function choose(r: Rng, list: [string, number][]) {
  let sum = 0; for (const [, w] of list) sum += Math.max(0, w);
  let t = r() * sum;
  for (const [k, w] of list) { t -= Math.max(0, w); if (t <= 0) return k; }
  return list[0][0];
}
