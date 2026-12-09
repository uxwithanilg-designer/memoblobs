// Orbit Up — the simulation, in road space: s along the road, u across it (right is +), h above the road.
// Your planet rolls forward by itself, faster sector by sector up to the stage's top speed; you steer u. Stardust adds
// levels, smaller planets (green tags) are swallowed whole, bigger ones (red tags) and traps cost a heart and some
// levels, black holes pull and drain, gates add, ice walls break if you're big enough, ramps launch you over gaps,
// pits and the road's edge drop you into space, solar wind shoves you, bumpers bounce you, asteroids fall where their
// shadows grow. Falling off or meeting a guardian while too small also costs a heart and puts you back at the last
// checkpoint ring. Out of hearts: back to the last guardian gate (every 5th ring) with fresh hearts. Hearts lie on
// the road in risky spots; swallowing a guardian gives one too.
// The autopilot looks ~1.3 s ahead along a handful of lanes and picks the best (title screen, previews, checks).
import { Rng, clamp, hash } from "./core";
import { R_OF, TOWER_LEN, buildStage, gapAt, niceRound, railAt, rampAt, widthAt, type Dust, type Layout, type Obj, type Power } from "./level";
import type { StageDef } from "./stages";

export const TIERS = [1, 20, 100, 500, 2000, 8000, 30000, 100000];
export const TIER_NAMES = ["Pebble", "Moon", "Rocky Planet", "Ocean Planet", "Ringed Planet", "Gas Giant", "Star", "Nova"];
export const tierOf = (L: number) => { let t = 0; for (let i = 0; i < TIERS.length; i++) if (L >= TIERS[i]) t = i; return t; };
export const POWERS: Power[] = ["magnet", "shield", "giant"];
export const ROW_GAP = 4.2;
export const START_HEARTS = 3, MAX_HEARTS = 5;
const PULL = 3.2;
/** how fast you can move across the road (a little quicker at speed) */
const vlatOf = (v: number) => 9.5 + v * 0.13;
/** how far ahead rivals and gates get their numbers (their tags fade in a little closer) */
export const PREP = 62;

export type WEvent =
  | { t: "dust"; g: Dust; chain: number; wrong: boolean }
  | { t: "gulp"; o: Obj; big: boolean }
  | { t: "bump"; o: Obj | null; why: string; lost: number; shield: boolean; hearts: number }
  | { t: "evolve"; tier: number }
  | { t: "ring"; sector: number }
  | { t: "gate"; o: Obj; good: boolean; text: string }
  | { t: "pad" } | { t: "jump" } | { t: "land"; hard: boolean }
  | { t: "smash"; o: Obj } | { t: "crack"; o: Obj }
  | { t: "comet"; o: Obj } | { t: "power"; o: Obj; p: Power } | { t: "cgate"; col: number }
  | { t: "drain"; o: Obj }
  | { t: "pass"; o: Obj }
  | { t: "fall" }
  | { t: "fail"; why: string; hearts: number; out: boolean }
  | { t: "heart"; o: Obj; full: boolean; bonus: number }
  | { t: "bumper"; o: Obj } | { t: "whistle"; o: Obj } | { t: "impact"; o: Obj; near: boolean } | { t: "gust"; o: Obj }
  | { t: "speed"; v: number; top: boolean }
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
/** solar wind: the gust's phase (0..1); it blows over the first third of each period */
export const gustPhase = (o: Obj, t: number) => ((((t + o.ph) % o.w) + o.w) % o.w) / o.w;
export const windForce = (o: Obj, t: number) => { const p = gustPhase(o, t); return p < 0.32 ? o.c * Math.sin((p / 0.32) * Math.PI) : 0; };
/** a falling rock: 0 asleep, 0..1 falling, ≥1 landed */
export const rockFall = (o: Obj, t: number) => (o.awake ? Math.min(1, (t - o.awake) / o.b) : 0);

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
    case "pendulum": { if (Math.abs(s - o.s) > r + o.b) return false; const [bu, by] = bobAt(o, t); return Math.hypot(s - o.s, u - bu, y - by) < r + o.b * 0.95; }
    case "sweeper": {
      if (y - r > 0.9) return false;
      const a = sweepAng(o, t), ds = Math.sin(a), du = -o.b * Math.cos(a);
      return segDist(s, u, o.s, o.u, o.s + ds * o.a, o.u + du * o.a) < r + 0.25;
    }
    case "vent": return ventOn(o, t) && y - r < 2.5 && Math.abs(s - o.s) < r * 0.7 + 0.5 && Math.abs(u - o.u) < o.w / 2 + r * 0.45 - 0.15;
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
  /** when a rock last took aim at you: the next one waits a moment, so two never land on you together */
  private aimT = -9;
  sector = 0;
  hearts = START_HEARTS; outOfHearts = false;
  /** the stage's starting speed and top speed (the HUD's speed meter) */
  v0 = 0; top = 0;
  events: WEvent[] = [];
  dyn: Obj[] = [];
  private snap: Snap;
  /** the last guardian gate (every 5th ring): where you go back to when you run out of hearts */
  private ms: Snap;
  private oi = 0; private di = 0; private pi = 0; private zi = 0;
  private pitFall = false; private fallWhy = "";
  private air = false; private groundPrev = 0;
  private drainT = 0; private meteorT = 0;
  private botT = 0; private skill = 1; private botR = new Rng(7);
  /** a less skilled bot acts like a person: it reacts late and its aim is a little off */
  private botQ: { t: number; u: number }[] = [];
  private stamp = 1;
  private lastPass = new Set<number>();

  constructor(def: StageDef, salt = 0) {
    this.def = def;
    this.L = buildStage(def, salt);
    for (const o of this.L.objs) o.b2 = 0;
    this.v0 = def.speed; this.top = this.L.top;
    this.v = this.L.spd[0];
    this.snap = { s: 0, level: 1, gulps: 0, dust: 0, comets: 0, bumps: 0, sector: 0 };
    this.ms = { ...this.snap };
  }

  // ---------------------------------------------------------------- checkpoints
  private takeSnap(sector: number, s: number) { this.snap = { s, level: this.level, gulps: this.gulps, dust: this.dust, comets: this.comets, bumps: this.bumps, sector }; }
  get ringSnap(): Readonly<Snap> { return this.snap; }
  get gateSnap(): Readonly<Snap> { return this.ms; }
  /** restart from the ring of `sector` with a saved level (a saved game); `gate`: the guardian gate to fall back to */
  restoreRing(sector: number, level: number, counts?: { gulps: number; dust: number; comets: number; bumps: number }, hearts?: number, gate?: { sector: number; level: number }) {
    const S = this.L.sectors[clamp(sector, 0, this.L.sectors.length - 1)];
    this.level = Math.max(1, level); this.r = R_OF(this.level); this.tier = this.bestTier = tierOf(this.level);
    if (counts) { this.gulps = counts.gulps; this.dust = counts.dust; this.comets = counts.comets; this.bumps = counts.bumps; }
    if (hearts !== undefined) this.hearts = clamp(Math.round(hearts), 1, MAX_HEARTS);
    this.takeSnap(S.i, S.s0 + 7);
    this.ms = { ...this.snap };
    if (gate && gate.sector < S.i) { const G = this.L.sectors[clamp(gate.sector, 0, S.i)]; this.ms = { ...this.snap, s: G.s0 + 7, sector: G.i, level: Math.max(1, gate.level) }; }
    this.respawn();
  }
  respawn() {
    // out of hearts: back to the last guardian gate with fresh hearts
    if (this.outOfHearts) { this.snap = { ...this.ms }; this.hearts = START_HEARTS; this.outOfHearts = false; }
    const S = this.snap;
    this.s = S.s; this.u = 0; this.uT = 0; this.h = 0; this.vh = 0; this.air = false; this.falling = false; this.failed = false;
    this.level = S.level; this.r = R_OF(this.level); this.tier = tierOf(this.level);
    this.gulps = S.gulps; this.dust = S.dust; this.comets = S.comets; this.bumps = S.bumps;
    this.boost = 0; this.slow = 0; this.magnet = 0; this.giant = 0; this.shield = 0; this.col = 0; this.inv = 1.8; this.chain = 0; this.pitFall = false;
    this.sector = S.sector; this.tower = 0; this.towerRow = 0;
    for (const o of this.L.objs) if (o.s0 >= S.s - 8) { o.alive = true; o.used = false; o.awake = 0; o.s = o.s0; o.u = o.u0; o.b2 = 0; o.L = o.L0; }
    for (const g of this.L.dust) if (g.s >= S.s - 2) g.alive = true;
    this.dyn.length = 0; this.botQ.length = 0;
    this.oi = 0; this.di = 0; this.pi = 0; this.zi = 0;
    while (this.pi < this.L.objs.length && this.L.objs[this.pi].s0 < S.s - 8) this.pi++;
    this.v = this.L.spd[clamp(Math.round(S.s), 0, this.L.len)];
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
  /** a hit: a heart and some levels (a shield or the giant power blocks it) */
  private bump(o: Obj | null, why: string, frac: number) {
    if (this.inv > 0 || this.immortal || this.tower) return;
    if (this.giant > 0) { this.events.push({ t: "bump", o, why, lost: 0, shield: true, hearts: this.hearts }); this.inv = 0.3; return; }
    if (this.shield > 0) { this.shield = 0; this.inv = 1.0; this.events.push({ t: "bump", o, why, lost: 0, shield: true, hearts: this.hearts }); return; }
    const lost = Math.max(1, Math.round(this.level * frac));
    this.setLevel(this.level - lost);
    this.bumps++;
    this.hearts = Math.max(0, this.hearts - 1);
    this.inv = 1.4; this.slow = 0.6;
    this.events.push({ t: "bump", o, why, lost, shield: false, hearts: this.hearts });
    if (this.hearts <= 0) this.lose("Out of hearts!");
    else if (this.level <= 0) this.fail("Your planet crumbled to dust!");
  }
  /** a fall, a black hole or a guardian too big: a heart, and back to the last ring */
  private fail(why: string) {
    if (this.failed) return;
    if (this.immortal) { this.respawnAhead(); return; }
    this.hearts = Math.max(0, this.hearts - 1);
    if (this.hearts <= 0) { this.lose(why); return; }
    this.failed = true; this.active = false;
    this.events.push({ t: "fail", why, hearts: this.hearts, out: false });
  }
  private lose(why: string) {
    if (this.failed) return;
    this.failed = true; this.active = false; this.outOfHearts = true; this.hearts = 0;
    this.events.push({ t: "fail", why, hearts: 0, out: true });
  }
  /** the autopilot never fails: it is put back on the road a little ahead */
  private respawnAhead() {
    this.falling = false; this.air = false; this.h = 0; this.vh = 0; this.u = 0; this.uT = 0; this.pitFall = false;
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
    if (this.auto) {
      this.botT -= dt; if (this.botT <= 0) { this.botT = 0.1 / this.skill; this.decide(); }
      while (this.botQ.length && this.botQ[0].t <= t) this.uT = this.botQ.shift()!.u;
    }
    // speed
    const want = this.pitFall ? 0 : L.spd[clamp(Math.round(this.s), 0, L.len)] * (this.boost > 0 ? 1.3 : 1) * (this.slow > 0 ? 0.72 : 1);
    this.v += (want - this.v) * Math.min(1, dt * (this.pitFall ? 8 : this.boost > 0 ? 4 : 2));
    const s0 = this.s;
    this.s += this.v * dt;
    // steering
    const Wd = widthAt(L, this.s), rail = railAt(L, this.s);
    const lim = Wd / 2 + (rail ? -this.r * 0.95 : 1.2);
    this.uT = clamp(this.uT, -lim, lim);
    const du = this.uT - this.u, vl = vlatOf(this.v);
    this.u += clamp(du * Math.min(1, dt * 14), -vl * dt, vl * dt);
    // bends swing you a little toward the outside at speed
    if (!this.air) { const i = clamp(Math.floor(this.s), 0, L.len - 1); this.u += clamp(-(L.yaw[i + 1] - L.yaw[i]) * this.v * this.v * 0.22, -7, 7) * dt; }
    // solar wind and pits (long things: checked by range)
    this.zones(dt);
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
    if (ground < -1e8 && !this.air && !this.falling) { this.falling = true; this.air = true; this.vh = Math.min(this.vh, 0); this.fallWhy = "You fell into a gap!"; this.events.push({ t: "fall" }); }
    if (off && !this.falling) { this.falling = true; this.air = true; this.fallWhy = "You rolled off into space!"; this.events.push({ t: "fall" }); }
    if (this.h < -5) { this.fail(this.fallWhy || "You rolled off into space!"); return; }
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

  /** pits and solar wind under you */
  private zones(dt: number) {
    const Z = this.L.zones, s = this.s, u = this.u, r = this.r;
    while (this.zi < Z.length && Z[this.zi].s0 + Z[this.zi].a < s - 2) this.zi++;
    for (let i = this.zi; i < Z.length; i++) {
      const z = Z[i];
      if (z.s0 > s + 1) break;
      if (s < z.s0 || s > z.s0 + z.a) continue;
      if (z.k === "wind") {
        const f = windForce(z, this.t);
        if (f !== 0) {
          this.uT += f * dt;
          const g = Math.floor((this.t + z.ph) / z.w);
          if (g !== z.b2) { z.b2 = g; this.events.push({ t: "gust", o: z }); }
        }
      } else if (z.k === "pit" && !this.air && !this.falling && this.h < 0.05 && this.giant <= 0 &&
        Math.abs(u - z.u) < z.w / 2 - r * 0.3 && s > z.s0 + r * 0.3 && s < z.s0 + z.a - r * 0.3) {
        if (this.immortal) continue;
        this.falling = true; this.air = true; this.pitFall = true; this.vh = 0; this.fallWhy = "You fell into a hole!";
        this.events.push({ t: "fall" });
      }
    }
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
      case "ring": if (crossed(o.s)) {
        this.takeSnap(o.sector, o.s + 1);
        if (o.sector % 5 === 0) this.ms = { ...this.snap };
        this.events.push({ t: "ring", sector: o.sector });
        const S = this.L.sectors[o.sector], P = this.L.sectors[o.sector - 1];
        if (P && S.v > P.v + 0.2) this.events.push({ t: "speed", v: S.v, top: S.v >= this.top - 0.05 });
      } return;
      case "rival": {
        if (o.move === 2 && !o.awake && o.s0 - s < 70) { o.awake = t; o.b2 = o.s0; }
        rivalPos(o, t, _p); o.s = _p.s; o.u = _p.u;
        const rr = R_OF(o.L);
        if (this.h > rr * 2 + 0.3) return;
        if (Math.hypot(_p.s - s, _p.u - u) < r + rr * 0.88) {
          if (this.level >= o.L) { o.alive = false; this.gulps++; const big = o.L >= this.level * 0.3; this.setLevel(this.level + o.L); this.events.push({ t: "gulp", o, big }); }
          else if (this.inv <= 0 && this.giant <= 0) {
            this.bump(o, "planet", 0.12);
            // knocked aside
            this.uT = this.u + (u >= _p.u ? 1 : -1) * 1.6;
          }
        }
        return;
      }
      case "comet": case "power": case "heart": {
        const cy = o.k === "power" ? 0.6 : Math.max(0.6, o.a);
        if (Math.hypot(o.s - s, o.u - u, cy - y) < r + 0.6) {
          o.alive = false;
          if (o.k === "heart") {
            const full = this.hearts >= MAX_HEARTS, bonus = full ? Math.max(5, Math.round(this.level * 0.1)) : 0;
            if (full) this.setLevel(this.level + bonus); else this.hearts++;
            this.events.push({ t: "heart", o, full, bonus });
          } else if (o.k === "comet") { this.comets++; this.setLevel(this.level + o.L); this.events.push({ t: "comet", o }); }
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
      case "bumper": {
        if (y - r > 0.9) return;
        if (Math.hypot(o.s - s, o.u - u) < r + o.a && (!o.awake || t - o.awake > 0.35)) {
          o.awake = t;
          // a hard shove sideways, but never straight off the road: it throws you into whatever is next to it
          const dir = u >= o.u ? 1 : -1, edge = widthAt(this.L, s) / 2 - r * 0.6;
          this.uT = clamp(this.u + dir * (2.1 + Math.min(1.3, this.def.d) * 0.8), -edge, edge);
          this.u = clamp(this.u + dir * 0.25, -edge, edge);
          this.events.push({ t: "bumper", o });
        }
        return;
      }
      case "rock": {
        if (!o.awake) {
          // wakes so it lands just before you'd get there; some aim at where you are
          if ((o.s0 - s) / Math.max(4, this.v) <= o.b + 0.15) {
            o.awake = t;
            if (o.c && t - this.aimT > 0.7) { this.aimT = t; const w = widthAt(this.L, o.s0) / 2 - o.a; o.u = clamp(u + (Math.random() - 0.5) * 0.8, -w, w); }
            this.events.push({ t: "whistle", o });
          }
          return;
        }
        if (rockFall(o, t) < 1) return;
        const d = Math.hypot(o.s - s, o.u - u);
        if (!o.used) { o.used = true; this.events.push({ t: "impact", o, near: d < 6 }); }
        if (this.inv <= 0 && d < r + o.a * 0.8 && y - r < o.a * 1.4) { this.bump(o, "rock", 0.08); this.s = sPrev - 0.3; this.v *= 0.5; this.uT = this.u + (u >= o.u ? 1 : -1) * 1.2; }
        else if (crossed(o.s) && !this.lastPass.has(o.id)) { this.lastPass.add(o.id); this.events.push({ t: "pass", o }); }
        return;
      }
      case "pad": if (Math.abs(o.s - s) < 1.6 && Math.abs(o.u - u) < o.w / 2 + r * 0.5 && !o.used) { o.used = true; this.boost = 2.6; this.events.push({ t: "pad" }); } return;
      case "cgate": if (crossed(o.s)) { this.col = o.style; this.events.push({ t: "cgate", col: o.style }); } return;
      case "tunnel": if (crossed(o.s)) {
        o.used = true;
        if (this.level >= o.L || this.giant > 0) { this.setLevel(this.level + Math.round(o.L * 0.15)); this.events.push({ t: "smash", o }); }
        else { this.events.push({ t: "crack", o }); this.bump(o, "ice", 0.1); }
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
          if (this.level >= o.L) { o.alive = false; this.gulps++; this.setLevel(this.level + Math.round(o.L * 0.6)); this.hearts = Math.min(MAX_HEARTS, this.hearts + 1); this.events.push({ t: "guardian", o }); }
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
            this.bump(o, o.k, 0.08);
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
    const want = this.towerRow >= L.tower.length ? 0 : Math.max(6, this.v0 * 0.5);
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
    const half = Wd / 2 - this.r * (rail ? 1 : 0.55);
    const cands: number[] = [this.u];
    const n = 13;
    for (let k = 0; k < n; k++) cands.push(-half + (2 * half * k) / (n - 1));
    // stardust marks the way through gaps: try those lines too
    const D = this.L.dust;
    for (let i = this.di, m = 0; i < D.length && m < 5; i++) {
      const g = D[i]; if (g.s > this.s + 40) break;
      if (g.s > this.s + 4 && g.alive && Math.abs(g.u) <= half && !cands.some((c) => Math.abs(c - g.u) < 0.2)) { cands.push(g.u); m++; }
    }
    let best = this.u, bestS = -Infinity;
    const scores = cands.map((c) => this.score(c, 0));
    scores.forEach((sc, i) => { if (sc > bestS) { bestS = sc; best = cands[i]; } });
    // or hold the line a moment longer and go after (squeezing past one thing before heading for the next)
    if (bestS < -300) { let hold = -Infinity; for (const c of cands) hold = Math.max(hold, this.score(c, 0.2)); if (hold > bestS + 200) best = this.uT; }
    // a less skilled bot sometimes takes a worse line (but not one it can see is far worse)
    if (this.skill < 1 && this.botR.chance((1 - this.skill) * 0.25)) { const ok = cands.filter((_, i) => scores[i] > bestS - 1800); best = this.botR.pick(ok); }
    if (this.skill >= 1) { this.uT = best; return; }
    const miss = 1 - this.skill;
    this.botQ.push({ t: this.t + miss * 0.6, u: best + (this.botR.next() + this.botR.next() - 1) * miss * 1.6 });
  }
  private score(uc: number, hold: number): number {
    const L = this.L, D = L.dust;
    const st = ++this.stamp;
    const lvl = this.level;
    let sc = 0, ss = this.s, uu = this.u, tt = this.t, h = this.h, ut = hold > 0 ? this.uT : uc;
    // looks 1.4 s ahead in steps of two frames (fine enough not to step over a short flame or a bar at full speed);
    // the first step is a single frame, so what you're rolling through right now counts too
    const N = 42, r = this.r, vl = vlatOf(this.v), Z = L.zones;
    let oi = this.oi, di = this.di;
    for (let k = 1; k <= N; k++) {
      const dt = k === 1 ? 1 / 60 : 1 / 30;
      ss += this.v * dt; tt += dt;
      if (hold > 0 && tt - this.t >= hold && tt - this.t < hold + dt) ut = uc;
      // solar wind moves where you are heading (you'd steer again, but not instantly)
      for (let i = this.zi; i < Z.length; i++) { const z = Z[i]; if (z.s0 > ss) break; if (z.k === "wind" && ss <= z.s0 + z.a) ut += windForce(z, tt) * dt * 0.7; }
      // the same easing the ball gets at 60 fps (two frames per plan step)
      uu += clamp((ut - uu) * (k === 1 ? 0.233 : 0.412), -vl * dt, vl * dt);
      if (h < 0.1) { const yi = clamp(Math.floor(ss), 0, L.len - 1); uu += clamp(-(L.yaw[yi + 1] - L.yaw[yi]) * this.v * this.v * 0.22, -7, 7) * dt; }
      const wgt = 1.15 - (k / N) * 0.6;
      const Wd = widthAt(L, ss), rail = railAt(L, ss);
      if (!rail && Math.abs(uu) > Wd / 2 - r * 0.15) { sc -= 4000 * wgt; break; }
      if (h < 0.1) for (let i = this.zi; i < Z.length; i++) { const z = Z[i]; if (z.s0 > ss + 0.5) break; if (z.k === "pit" && ss > z.s0 - 0.3 && ss < z.s0 + z.a + 0.3 && Math.abs(uu - z.u) < z.w / 2 + 0.1) { sc -= 5000 * wgt; k = N; break; } }
      if (rail) uu = clamp(uu, -Wd / 2 + r, Wd / 2 - r);
      h = Math.max(0, h - dt * 8);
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
        if (Math.hypot(p.s - ss, p.u - uu) < r + rr + 0.15) { o.mark = st; return lvl >= o.L ? 260 + 300 * Math.min(1, o.L / lvl) : -2500 * wgt; }
        return 0;
      }
      case "slab": case "post": case "slider": case "spinner": case "pendulum": case "sweeper": case "vent":
        // each thing counts once per plan: the bot plans again 10 times a second, so a later hit weighs less
        if (o.mark === st || !trapHit(o, ss, uu, y, tt, r + 0.22)) return 0;
        o.mark = st; return -2500 * wgt;
      case "hole": { const d = Math.hypot(o.s - ss, o.u - uu); return d < o.a * 0.5 ? -3000 * wgt : d < o.a + r ? -140 * wgt : 0; }
      case "gate": {
        if (o.mark === st || Math.abs(o.s - ss) > 0.5) return 0;
        o.mark = st;
        const left = uu < 0, op = left ? o.op : o.op2, val = left ? o.L : o.L2;
        const after = op === "x" ? lvl * val : op === "+" ? lvl + val : lvl * (1 - val / 100);
        return (after / Math.max(1, lvl) - 1) * 500;
      }
      case "comet": case "power": case "heart": { if (o.mark === st) return 0; if (Math.hypot(o.s - ss, o.u - uu) < r + 0.7) { o.mark = st; return o.k === "comet" ? 420 : o.k === "heart" ? (this.hearts < MAX_HEARTS ? 600 : 150) : 200; } return 0; }
      case "bumper": if (o.mark !== st && Math.hypot(o.s - ss, o.u - uu) < r + o.a + 0.2) { o.mark = st; return -500 * wgt; } return 0;
      case "rock": {
        // a shadow on the road: keep off it (an aimed rock only picks its spot when it wakes)
        if ((!o.awake && o.c) || o.mark === st) return 0;
        if (Math.hypot(o.s - ss, o.u - uu) < r + o.a * 0.8 + 0.22) { o.mark = st; return -2500 * wgt; }
        return 0;
      }
      case "pad": return Math.abs(o.s - ss) < 1.5 && Math.abs(o.u - uu) < o.w / 2 ? 30 : 0;
      default: return 0;
    }
  }
}
