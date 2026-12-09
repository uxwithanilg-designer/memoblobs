// Orbit Up — the simulation, in road space: s along the road, u across it (right is +), h above the road.
// Your planet rolls forward by itself; you steer u. Stardust adds levels, smaller planets (green tags) are
// swallowed whole, bigger ones (red tags) and traps knock levels off, black holes pull and drain, gates add or
// multiply, ice walls break if you're big enough, ramps launch you over gaps. Fall off the road, drop to level 0
// or meet a guardian while too small and you go back to the last checkpoint ring with the level you had there.
// The autopilot looks ~1.3 s ahead along a handful of lanes and picks the best (title screen, previews, checks).
import { Rng, clamp, hash } from "./core";
import { R_OF, TOWER_LEN, buildStage, gapAt, niceRound, railAt, rampAt, widthAt, type Dust, type Layout, type Obj, type Power } from "./level";
import type { StageDef } from "./stages";

export const TIERS = [1, 20, 100, 500, 2000, 8000, 30000, 100000];
export const TIER_NAMES = ["Pebble", "Moon", "Rocky Planet", "Ocean Planet", "Ringed Planet", "Gas Giant", "Star", "Nova"];
export const tierOf = (L: number) => { let t = 0; for (let i = 0; i < TIERS.length; i++) if (L >= TIERS[i]) t = i; return t; };
export const POWERS: Power[] = ["magnet", "shield", "giant"];
export const ROW_GAP = 4.2;
const VLAT = 11, PULL = 3.2;
/** how far ahead rivals and gates get their numbers (their tags fade in a little closer) */
export const PREP = 62;

export type WEvent =
  | { t: "dust"; g: Dust; chain: number; wrong: boolean }
  | { t: "gulp"; o: Obj; big: boolean }
  | { t: "bump"; o: Obj | null; why: string; lost: number; shield: boolean }
  | { t: "evolve"; tier: number }
  | { t: "ring"; sector: number }
  | { t: "gate"; o: Obj; good: boolean; text: string }
  | { t: "pad" } | { t: "jump" } | { t: "land"; hard: boolean }
  | { t: "smash"; o: Obj } | { t: "crack"; o: Obj }
  | { t: "comet"; o: Obj } | { t: "power"; o: Obj; p: Power } | { t: "cgate"; col: number }
  | { t: "drain"; o: Obj }
  | { t: "pass"; o: Obj }
  | { t: "fall" }
  | { t: "fail"; why: string }
  | { t: "near"; o: Obj }
  | { t: "guardian"; o: Obj }
  | { t: "meteor"; o: Obj }
  | { t: "tower" } | { t: "block"; i: number; ok: boolean } | { t: "towerEnd"; rows: number };

interface Snap { s: number; level: number; gulps: number; dust: number; comets: number; bumps: number; sector: number }

/** where a rival is at time t */
export function rivalPos(o: Obj, t: number, out: { s: number; u: number }) {
  if (o.move === 1) { out.s = o.s; out.u = o.u0 + Math.sin(t * o.c + o.ph) * o.a; }
  else if (o.move === 3) { const a = t * o.c + o.ph; out.s = o.s0 + Math.cos(a) * o.a * 0.9; out.u = o.u0 + Math.sin(a) * o.a; }
  else if (o.move === 2 && o.awake > 0) { out.s = o.b2 - o.a * (t - o.awake); out.u = o.u; }
  else { out.s = o.s; out.u = o.u; }
  return out;
}
const _p = { s: 0, u: 0 };

/** distance from a point to a segment (2D) */
function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1) : 0;
  const qx = ax + dx * t - px, qy = ay + dy * t - py;
  return Math.sqrt(qx * qx + qy * qy);
}
/** pendulum bob: [u, y] */
export function bobAt(o: Obj, t: number): [number, number] {
  const phi = o.w * Math.sin(t * o.c + o.ph), hp = o.a + o.b + 0.15;
  return [o.a * Math.sin(phi), hp - o.a * Math.cos(phi)];
}
export const spinHub = (o: Obj) => o.a * 0.92 + 0.25;
export const ventOn = (o: Obj, t: number) => (((t + o.ph) % o.c) + o.c) % o.c / o.c < 0.4;
export const ventWarn = (o: Obj, t: number) => (((t + o.ph) % o.c) + o.c) % o.c / o.c > 0.78;
export const sliderU = (o: Obj, t: number) => o.a * Math.sin(t * o.c + o.ph);
export const sweepAng = (o: Obj, t: number) => o.ph + o.c * t;

/** does a trap touch a ball at (s, u) with its centre y above the road, at time t */
export function trapHit(o: Obj, s: number, u: number, y: number, t: number, r: number): boolean {
  switch (o.k) {
    case "slab": { if (y - r > 0.8) return false; const ds = Math.max(Math.abs(s - o.s) - 0.35, 0), du = Math.max(Math.abs(u - o.u) - o.w / 2, 0); return ds * ds + du * du < r * r * 0.9; }
    case "post": return y - r < 1.4 && Math.hypot(s - o.s, u - o.u) < r + o.a;
    case "slider": return y - r < 1.0 && Math.abs(s - o.s) < r + 0.5 && Math.abs(u - sliderU(o, t)) < o.w / 2 + r * 0.9;
    case "spinner": {
      if (Math.abs(s - o.s) > r + 0.2) return false;
      const hub = spinHub(o), n = o.b, th = o.ph + o.c * t;
      for (let k = 0; k < n; k++) { const a = th + (k / n) * Math.PI * 2; if (segDist(u, y, 0, hub, Math.sin(a) * o.a, hub - Math.cos(a) * o.a) < r + 0.2) return true; }
      return false;
    }
    case "pendulum": { if (Math.abs(s - o.s) > r + o.b) return false; const [bu, by] = bobAt(o, t); return Math.hypot(u - bu, y - by) < r + o.b * 0.95; }
    case "sweeper": {
      if (y - r > 0.9) return false;
      const a = sweepAng(o, t), ds = Math.sin(a), du = -o.b * Math.cos(a);
      return segDist(s, u, o.s, o.u, o.s + ds * o.a, o.u + du * o.a) < r + 0.25;
    }
    case "vent": return ventOn(o, t) && y - r < 2.5 && Math.abs(s - o.s) < r + 0.55 && Math.abs(u - o.u) < o.w / 2 + r - 0.3;
    default: return false;
  }
}

export class World {
  readonly L: Layout;
  readonly def: StageDef;
  s = 0; u = 0; uT = 0; h = 0; vh = 0; v = 0;
  level = 1; r = R_OF(1); tier = 0; bestTier = 0;
  t = 0;
  active = false; auto = false; immortal = false;
  boost = 0; inv = 0; slow = 0; magnet = 0; shield = 0; giant = 0; col = 0;
  falling = false; failed = false;
  /** the Star Tower: 0 before, 1 rolling in, 2 done */
  tower = 0; towerRow = 0; towerT = 0;
  gulps = 0; dust = 0; comets = 0; bumps = 0; chain = 0; chainT = 0;
  sector = 0;
  events: WEvent[] = [];
  dyn: Obj[] = [];
  private snap: Snap;
  private oi = 0; private di = 0; private pi = 0;
  private air = false; private groundPrev = 0;
  private drainT = 0; private meteorT = 0;
  private botT = 0; private skill = 1; private botR = new Rng(7);
  private stamp = 1;
  private lastPass = new Set<number>();

  constructor(def: StageDef, salt = 0) {
    this.def = def;
    this.L = buildStage(def, salt);
    for (const o of this.L.objs) o.b2 = 0;
    this.v = def.speed;
    this.snap = { s: 0, level: 1, gulps: 0, dust: 0, comets: 0, bumps: 0, sector: 0 };
  }

  // ---------------------------------------------------------------- checkpoints
  private takeSnap(sector: number, s: number) { this.snap = { s, level: this.level, gulps: this.gulps, dust: this.dust, comets: this.comets, bumps: this.bumps, sector }; }
  get ringSnap(): Readonly<Snap> { return this.snap; }
  /** restart from the ring of `sector` with a saved level (a saved game) */
  restoreRing(sector: number, level: number, counts?: { gulps: number; dust: number; comets: number; bumps: number }) {
    const S = this.L.sectors[clamp(sector, 0, this.L.sectors.length - 1)];
    this.level = Math.max(1, level); this.r = R_OF(this.level); this.tier = this.bestTier = tierOf(this.level);
    if (counts) { this.gulps = counts.gulps; this.dust = counts.dust; this.comets = counts.comets; this.bumps = counts.bumps; }
    this.takeSnap(S.i, S.s0 + 7);
    this.respawn();
  }
  respawn() {
    const S = this.snap;
    this.s = S.s; this.u = 0; this.uT = 0; this.h = 0; this.vh = 0; this.air = false; this.falling = false; this.failed = false;
    this.level = S.level; this.r = R_OF(this.level); this.tier = tierOf(this.level);
    this.gulps = S.gulps; this.dust = S.dust; this.comets = S.comets; this.bumps = S.bumps;
    this.boost = 0; this.slow = 0; this.magnet = 0; this.giant = 0; this.shield = 0; this.col = 0; this.inv = 1.6; this.chain = 0;
    this.sector = S.sector; this.tower = 0; this.towerRow = 0;
    for (const o of this.L.objs) if (o.s0 >= S.s - 8) { o.alive = true; o.used = false; o.awake = 0; o.s = o.s0; o.u = o.u0; o.b2 = 0; o.L = o.L0; }
    for (const g of this.L.dust) if (g.s >= S.s - 2) g.alive = true;
    this.dyn.length = 0;
    this.oi = 0; this.di = 0; this.pi = 0;
    while (this.pi < this.L.objs.length && this.L.objs[this.pi].s0 < S.s - 8) this.pi++;
    this.v = this.def.speed;
    this.lastPass.clear();
  }

  // ---------------------------------------------------------------- the step
  get W() { return widthAt(this.L, this.s); }
  get done() { return this.tower === 2; }
  private setLevel(L: number) {
    this.level = Math.max(0, Math.round(L));
    this.r = R_OF(Math.max(1, this.level)) * (this.giant > 0 ? 1.35 : 1);
    const t = tierOf(Math.max(1, this.level));
    this.tier = t;
    if (t > this.bestTier) { this.bestTier = t; this.events.push({ t: "evolve", tier: t }); }
  }
  private bump(o: Obj | null, why: string, frac: number) {
    if (this.inv > 0 || this.immortal || this.tower) return;
    if (this.giant > 0) { this.events.push({ t: "bump", o, why, lost: 0, shield: true }); this.inv = 0.3; return; }
    if (this.shield > 0) { this.shield = 0; this.inv = 1.0; this.events.push({ t: "bump", o, why, lost: 0, shield: true }); return; }
    const lost = Math.max(2, Math.round(this.level * frac));
    this.setLevel(this.level - lost);
    this.bumps++;
    this.inv = 1.0; this.slow = 0.6;
    this.events.push({ t: "bump", o, why, lost, shield: false });
    if (this.level <= 0) this.fail("Your planet crumbled to dust!");
  }
  private fail(why: string) {
    if (this.failed) return;
    if (this.immortal) { this.respawnAhead(); return; }
    this.failed = true; this.active = false;
    this.events.push({ t: "fail", why });
  }
  /** the autopilot never fails: it is put back on the road a little ahead */
  private respawnAhead() {
    this.falling = false; this.air = false; this.h = 0; this.vh = 0; this.u = 0; this.uT = 0;
    let s = this.s + 6; while (gapAt(this.L, s) && s < this.L.len) s += 2;
    this.s = s; this.inv = 1.2; if (this.level <= 0) this.setLevel(1);
  }

  step(dt: number) {
    if (!this.active || this.failed) return;
    const L = this.L;
    this.t += dt;
    const t = this.t;
    this.inv = Math.max(0, this.inv - dt); this.slow = Math.max(0, this.slow - dt); this.boost = Math.max(0, this.boost - dt);
    this.magnet = Math.max(0, this.magnet - dt);
    if (this.giant > 0) { this.giant = Math.max(0, this.giant - dt); if (this.giant === 0) this.setLevel(this.level); }
    this.chainT -= dt; if (this.chainT <= 0) this.chain = 0;
    // the Star Tower: rolls in by itself and smashes walls while it can
    if (this.tower === 1) { this.towerStep(dt); return; }
    if (this.auto) { this.botT -= dt; if (this.botT <= 0) { this.botT = 0.1 / this.skill; this.decide(); } }
    // speed
    const want = this.def.speed * L.spd[clamp(Math.round(this.s), 0, L.len)] * (this.boost > 0 ? 1.45 : 1) * (this.slow > 0 ? 0.72 : 1);
    this.v += (want - this.v) * Math.min(1, dt * (this.boost > 0 ? 4 : 2));
    const s0 = this.s;
    this.s += this.v * dt;
    // steering
    const Wd = widthAt(L, this.s), rail = railAt(L, this.s);
    const lim = Wd / 2 + (rail ? -this.r * 0.95 : 1.2);
    this.uT = clamp(this.uT, -lim, lim);
    const du = this.uT - this.u;
    this.u += clamp(du * Math.min(1, dt * 14), -VLAT * dt, VLAT * dt);
    if (rail) this.u = clamp(this.u, -Wd / 2 + this.r * 0.95, Wd / 2 - this.r * 0.95);
    // height: ramps launch, gaps and edges drop you
    const g = this.def.lowGrav ? 13 : 24;
    const off = !rail && Math.abs(this.u) > Wd / 2 + 0.05;
    const ground = gapAt(L, this.s) || off || this.falling ? -1e9 : rampAt(L, this.s);
    if (!this.air && ground < this.groundPrev - 0.35 && this.groundPrev > 0.3) {
      // off the top of a ramp
      const slope = this.groundPrev / 7;
      this.vh = this.v * slope * 1.5; this.h = this.groundPrev; this.air = true;
      this.events.push({ t: "jump" });
    }
    if (this.air || this.h > ground + 0.01) {
      this.air = true;
      this.vh -= g * dt; this.h += this.vh * dt;
      if (this.h <= ground) { const hard = this.vh < -9; this.h = ground; this.vh = 0; this.air = false; this.events.push({ t: "land", hard }); }
    } else this.h = ground;
    this.groundPrev = ground < -1e8 ? -1e9 : ground;
    if (ground < -1e8 && !this.air && !this.falling) { this.falling = true; this.air = true; this.vh = Math.min(this.vh, 0); this.events.push({ t: "fall" }); }
    if (off && !this.falling) { this.falling = true; this.air = true; this.events.push({ t: "fall" }); }
    if (this.h < -5) { this.fail("You rolled off into space!"); return; }
    // sector changes
    while (this.sector + 1 < L.sectors.length && this.s >= L.sectors[this.sector + 1].s0) this.sector++;
    // stardust
    this.pickDust();
    // rivals coming into view are fitted to you: red ones stay bigger than you, green ones stay smaller
    while (this.pi < L.objs.length && L.objs[this.pi].s0 < this.s + PREP) {
      const o = L.objs[this.pi++];
      if (o.k === "gate") {
        // a gate gives a share of your level, but never more than the stage expects here (no runaway growth)
        const base = Math.max(4, Math.min(this.level, o.c * 1.2));
        if (o.op === "+") o.L = Math.max(2, niceRound(base * o.a));
        if (o.op2 === "+") o.L2 = Math.max(2, niceRound(base * o.b));
        continue;
      }
      if (o.k !== "rival") continue;
      const k = hash(o.id, 31) / 4294967296;
      if (o.b) o.L = Math.max(o.L0, Math.round(this.level * (1.6 + k * (0.8 + this.def.d))));
      else if (o.L0 > this.level * 0.85) o.L = Math.max(1, Math.round(this.level * (0.3 + k * 0.45)));
    }
    // objects
    while (this.oi < L.objs.length && L.objs[this.oi].s0 < this.s - 14) this.oi++;
    const y = this.h + this.r;
    for (let i = this.oi; i < L.objs.length; i++) {
      const o = L.objs[i];
      if (o.s0 > this.s + 110) break;
      if (!o.alive) continue;
      this.touch(o, s0, y, t, dt);
      if (this.failed) return;
    }
    for (const o of this.dyn) if (o.alive) { this.touch(o, s0, y, t, dt); if (this.failed) return; }
    this.dyn = this.dyn.filter((o) => o.alive && o.s > this.s - 30);
    if (this.s >= L.towerS - 1 && !this.tower) { this.tower = 1; this.towerRow = 0; this.towerT = 0; this.events.push({ t: "tower" }); }
  }

  private pickDust() {
    const L = this.L, D = L.dust;
    while (this.di < D.length && D[this.di].s < this.s - 4) this.di++;
    const reach = this.magnet > 0 ? 4 : 0, rr = this.r + 0.38;
    for (let i = this.di; i < D.length; i++) {
      const g = D[i];
      if (g.s > this.s + 3 + reach) break;
      if (!g.alive) continue;
      const ds = g.s - this.s, du = g.u - this.u, dh = g.h + 0.3 - (this.h + this.r);
      const near = ds * ds + du * du + dh * dh < rr * rr || (reach > 0 && ds * ds + du * du < reach * reach && Math.abs(dh) < 3);
      if (!near) continue;
      g.alive = false;
      const wrong = g.col !== 0 && this.col !== 0 && g.col !== this.col;
      this.chain++; this.chainT = 0.7;
      if (wrong) this.setLevel(Math.max(1, this.level - g.v * 2));
      else { this.dust++; this.setLevel(this.level + g.v); }
      this.events.push({ t: "dust", g, chain: this.chain, wrong });
    }
  }

  private touch(o: Obj, sPrev: number, y: number, t: number, dt: number) {
    const s = this.s, u = this.u, r = this.r;
    const crossed = (x: number) => sPrev < x && s >= x;
    switch (o.k) {
      case "ring": if (crossed(o.s)) { this.takeSnap(o.sector, o.s + 1); this.events.push({ t: "ring", sector: o.sector }); } return;
      case "rival": {
        if (o.move === 2 && !o.awake && o.s0 - s < 70) { o.awake = t; o.b2 = o.s0; }
        rivalPos(o, t, _p); o.s = _p.s; o.u = _p.u;
        const rr = R_OF(o.L);
        if (this.h > rr * 2 + 0.3) return;
        if (Math.hypot(_p.s - s, _p.u - u) < r + rr * 0.92) {
          if (this.level >= o.L) { o.alive = false; this.gulps++; const big = o.L >= this.level * 0.3; this.setLevel(this.level + o.L); this.events.push({ t: "gulp", o, big }); }
          else if (this.inv <= 0 && this.giant <= 0) {
            this.bump(o, "planet", 0.3);
            // knocked aside
            this.uT = this.u + (u >= _p.u ? 1 : -1) * 1.6;
          }
        }
        return;
      }
      case "comet": case "power": {
        const cy = o.k === "comet" ? Math.max(0.6, o.a) : 0.6;
        if (Math.hypot(o.s - s, o.u - u, cy - y) < r + 0.6) {
          o.alive = false;
          if (o.k === "comet") { this.comets++; this.setLevel(this.level + o.L); this.events.push({ t: "comet", o }); }
          else { const p = POWERS[o.style]; if (p === "magnet") this.magnet = 8; else if (p === "shield") this.shield = 1; else { this.giant = 5; this.setLevel(this.level); } this.events.push({ t: "power", o, p }); }
        }
        return;
      }
      case "gate": if (crossed(o.s)) {
        o.used = true;
        const left = u < 0, op = left ? o.op : o.op2, val = left ? o.L : o.L2;
        const before = this.level;
        const after = op === "x" ? before * val : op === "+" ? before + val : before * (1 - val / 100);
        this.setLevel(Math.max(1, after));
        this.events.push({ t: "gate", o, good: after >= before, text: op === "x" ? `×${val}` : op === "+" ? `+${val}` : `-${val}%` });
      } return;
      case "pad": if (Math.abs(o.s - s) < 1.6 && Math.abs(o.u - u) < o.w / 2 + r * 0.5 && !o.used) { o.used = true; this.boost = 2.6; this.events.push({ t: "pad" }); } return;
      case "cgate": if (crossed(o.s)) { this.col = o.style; this.events.push({ t: "cgate", col: o.style }); } return;
      case "tunnel": if (crossed(o.s)) {
        o.used = true;
        if (this.level >= o.L || this.giant > 0) { this.setLevel(this.level + Math.round(o.L * 0.15)); this.events.push({ t: "smash", o }); }
        else { this.events.push({ t: "crack", o }); this.bump(o, "ice", 0.25); }
      } return;
      case "hole": {
        const d = Math.hypot(o.s - s, o.u - u);
        if (d < o.a + r * 0.5 && !this.air) {
          this.uT += Math.sign(o.u - u) * PULL * dt * 3; this.u += Math.sign(o.u - u) * PULL * dt * (1 - d / (o.a + r));
          this.drainT -= dt;
          if (this.drainT <= 0 && !this.immortal) { this.drainT = 0.35; this.setLevel(Math.max(1, this.level - Math.max(1, Math.round(this.level * 0.04)))); this.events.push({ t: "drain", o }); }
          if (d < o.a * 0.32 && this.giant <= 0) this.fail("Swallowed by a black hole!");
        }
        return;
      }
      case "guardian": case "boss": {
        if (o.k === "boss" && s > o.s - 125 && !o.used) {
          this.meteorT -= dt;
          if (this.meteorT <= 0) {
            this.meteorT = Math.max(0.9, 2.2 - this.def.d);
            const m: Obj = { ...o, id: -Math.floor(Math.random() * 1e9), k: "rival", s: o.s - 3, u: clamp(u + (Math.random() - 0.5) * 2.5, -this.W / 2 + 0.6, this.W / 2 - 0.6), L: Math.max(2, Math.round(o.L * (0.35 + Math.random() * 0.35))), move: 2, a: 6 + this.def.d * 3, awake: t, b2: o.s - 3, alive: true, used: false, style: (o.style + 3) % 8, name: "" };
            m.s0 = m.s; m.u0 = m.u;
            this.dyn.push(m);
            this.events.push({ t: "meteor", o: m });
          }
        }
        if (o.move === 0) { o.move = 1; o.u0 = 0; }
        o.u = o.u0 + Math.sin(t * o.c) * o.a;
        const R = R_OF(o.L) * 1.6;
        if (s >= o.s - R - r) {
          o.used = true;
          if (this.level >= o.L) { o.alive = false; this.gulps++; this.setLevel(this.level + Math.round(o.L * 0.6)); this.events.push({ t: "guardian", o }); }
          else {
            // each miss tires the guardian a little, so a stage never becomes a dead end
            o.L0 = Math.max(5, Math.round(o.L0 * 0.86));
            this.fail(`${o.name} is bigger than you! Grow to level ${o.L.toLocaleString("en-US")}.`);
          }
        }
        return;
      }
      default: {
        // traps
        if (o.k === "slab" || o.k === "post" || o.k === "slider" || o.k === "spinner" || o.k === "pendulum" || o.k === "sweeper" || o.k === "vent") {
          if (this.inv <= 0 && trapHit(o, s, u, y, t, r)) {
            this.bump(o, o.k, 0.2);
            if (o.k === "slab" || o.k === "post" || o.k === "slider") { this.s = sPrev - 0.4; this.v *= 0.5; }
            else this.uT = this.u + (Math.random() < 0.5 ? -1.4 : 1.4);
          } else if (crossed(o.s) && !this.lastPass.has(o.id)) { this.lastPass.add(o.id); if (this.lastPass.size > 60) this.lastPass.clear(); this.events.push({ t: "pass", o }); }
        }
      }
    }
  }

  private towerStep(dt: number) {
    const L = this.L;
    this.towerT += dt;
    const rowS = L.towerS + 6 + this.towerRow * ROW_GAP;
    const want = this.towerRow >= L.tower.length ? 0 : Math.max(5, this.def.speed * 0.6);
    this.v += (want - this.v) * Math.min(1, dt * 3);
    this.s += this.v * dt;
    this.u += (0 - this.u) * Math.min(1, dt * 3); this.uT = this.u;
    this.h = 0; this.air = false;
    if (this.towerRow < L.tower.length && this.s + this.r >= rowS) {
      const need = L.tower[this.towerRow];
      if (this.level >= need) { this.events.push({ t: "block", i: this.towerRow, ok: true }); this.towerRow++; this.v *= 0.82; }
      else { this.events.push({ t: "block", i: this.towerRow, ok: false }); this.tower = 2; this.v = 0; this.events.push({ t: "towerEnd", rows: this.towerRow }); }
    }
    if (this.towerRow >= L.tower.length && this.tower === 1) { this.tower = 2; this.events.push({ t: "towerEnd", rows: this.towerRow }); }
    if (this.s > L.towerS + TOWER_LEN) this.v = 0;
  }

  // ---------------------------------------------------------------- the autopilot
  setSkill(k: number, seed = 7) { this.skill = clamp(k, 0.3, 1); this.botR = new Rng(hash(seed, 99)); }
  private decide() {
    const L = this.L, Wd = widthAt(L, this.s + 8), rail = railAt(L, this.s + 8);
    const half = Wd / 2 - this.r * (rail ? 1 : 1.2);
    const cands: number[] = [this.u];
    const n = 11;
    for (let k = 0; k < n; k++) cands.push(-half + (2 * half * k) / (n - 1));
    let best = this.u, bestS = -Infinity;
    for (const c of cands) { const sc = this.score(c); if (sc > bestS) { bestS = sc; best = c; } }
    if (this.skill < 1 && this.botR.chance((1 - this.skill) * 0.25)) best = this.botR.pick(cands);
    this.uT = best;
  }
  private score(uc: number): number {
    const L = this.L, D = L.dust;
    const st = ++this.stamp;
    const lvl = this.level;
    let sc = 0, ss = this.s, uu = this.u, tt = this.t, h = this.h;
    const dt = 0.05, N = 28, r = this.r;
    let oi = this.oi, di = this.di;
    for (let k = 1; k <= N; k++) {
      ss += this.v * dt; tt += dt;
      uu += clamp((uc - uu) * Math.min(1, dt * 14), -VLAT * dt, VLAT * dt);
      const wgt = 1.15 - (k / N) * 0.6;
      const Wd = widthAt(L, ss), rail = railAt(L, ss);
      if (!rail && Math.abs(uu) > Wd / 2 - r * 0.15) { sc -= 4000 * wgt; break; }
      if (rail) uu = clamp(uu, -Wd / 2 + r, Wd / 2 - r);
      h = Math.max(0, h - 0.4);
      const y = h + r;
      while (oi < L.objs.length && L.objs[oi].s0 < ss - 14) oi++;
      for (let i = oi; i < L.objs.length; i++) {
        const o = L.objs[i];
        if (o.s0 > ss + 80) break;
        if (!o.alive) continue;
        sc += this.judge(o, ss, uu, y, tt, r, lvl, wgt, st);
      }
      for (const o of this.dyn) if (o.alive) sc += this.judge(o, ss, uu, y, tt, r, lvl, wgt, st);
      while (di < D.length && D[di].s < ss - 3) di++;
      for (let i = di; i < D.length; i++) {
        const g = D[i]; if (g.s > ss + 1.5) break;
        if (!g.alive || g.mark === st) continue;
        if (Math.abs(g.s - ss) < r + 0.5 && Math.abs(g.u - uu) < r + 0.4) { g.mark = st; sc += g.col && this.col && g.col !== this.col ? -60 : 14; }
      }
    }
    return sc - Math.abs(uc - this.u) * 3 - Math.abs(uc) * 0.8;
  }
  private judge(o: Obj, ss: number, uu: number, y: number, tt: number, r: number, lvl: number, wgt: number, st: number): number {
    switch (o.k) {
      case "rival": {
        if (o.mark === st) return 0;
        const p = rivalPos(o, tt, _p);
        const rr = R_OF(o.L);
        if (Math.hypot(p.s - ss, p.u - uu) < r + rr + 0.15) { o.mark = st; return lvl >= o.L ? 260 + 300 * Math.min(1, o.L / lvl) : -1100 * wgt; }
        return 0;
      }
      case "slab": case "post": case "slider": case "spinner": case "pendulum": case "sweeper": case "vent":
        return trapHit(o, ss, uu, y, tt, r + 0.12) ? -1200 * wgt : 0;
      case "hole": { const d = Math.hypot(o.s - ss, o.u - uu); return d < o.a * 0.5 ? -3000 * wgt : d < o.a + r ? -140 * wgt : 0; }
      case "gate": {
        if (o.mark === st || Math.abs(o.s - ss) > 0.5) return 0;
        o.mark = st;
        const left = uu < 0, op = left ? o.op : o.op2, val = left ? o.L : o.L2;
        const after = op === "x" ? lvl * val : op === "+" ? lvl + val : lvl * (1 - val / 100);
        return (after / Math.max(1, lvl) - 1) * 500;
      }
      case "comet": case "power": { if (o.mark === st) return 0; if (Math.hypot(o.s - ss, o.u - uu) < r + 0.7) { o.mark = st; return o.k === "comet" ? 420 : 200; } return 0; }
      case "pad": return Math.abs(o.s - ss) < 1.5 && Math.abs(o.u - uu) < o.w / 2 ? 30 : 0;
      default: return 0;
    }
  }
}
