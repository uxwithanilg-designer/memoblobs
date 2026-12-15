// Skydart — one flight: your paper plane (and in a Sky Race the rival planes) gliding down a course. Gravity is the
// engine: nose down and you speed up, nose up and you slow down (a fat glider loses less), drag pulls you back towards
// your cruise speed, too slow and the nose drops (a stall). Wind streams pull you along fast, updrafts lift you, rings
// fling you forward, and the boost burns the gust you collect. Scraping a wall or bouncing off the floor costs speed;
// hitting an obstacle crumples your plane: a heart is lost, you blink for a moment and carry on from the safe line.
// The stage types add a clock (clocks add time, missed slalom gates take it), ring and glint goals, rivals racing to
// the finish, a storm chasing you, and the Origami Dragon: it flies ahead, drops glowing runes from its tail (fly
// through them to tear it) and breathes fireballs back at you.
// The match only reports events and sets `over` ("win" / "fail") with `failWhy`; the session turns it all into
// pictures, sounds and banners. With `auto` on, the autopilot flies your plane along the safe line.
// Your controls set a spot to fly to (`aimU`, `aimH`, off the course line): the plane flies there and holds it, so a
// drag moves it just as far as your thumb goes. While you're not steering, the guide drifts that spot back towards the
// safe line (strongly on the first stages, gently later), so letting go never flies you into a wall.
import { Rng, angDiff, clamp, lerp } from "./core";
import { DS, buildCourse, sampleAt, type Course, type Gate, type Obs, type Pick, type Ring } from "./course";
import { PLANES, RIVAL_PAINTS, type PlaneModel } from "./planes";
import type { StageDef } from "./stages";

export const PR = 0.55;
const G = 9.8 * 1.6;

export interface Plane {
  i: number; me: boolean; name: string; model: PlaneModel; col: string; col2: string; trail: string;
  s: number; u: number; h: number; v: number;
  /** pitch (world), yaw off the path, bank (for the picture) */
  th: number; dl: number; roll: number;
  inX: number; inY: number; boostOn: boolean; gust: number; boosting: boolean;
  hearts: number; inv: number;
  inWind: boolean; inDraft: boolean; stalled: boolean;
  done: boolean; finishT: number; place: number;
  /** rivals: their lane and height off the safe line, their pace */
  lane: number; hOff: number; pace: number; ph: number;
}
export type EvT = "glint" | "clock" | "gust" | "heart" | "ring" | "ringMiss" | "gate" | "gateMiss" | "crash" | "scrape" | "bounce" | "near" | "wind" | "draft" | "stall"
  | "drop" | "boltWarn" | "bolt" | "place" | "rune" | "runeMiss" | "fire" | "dragonHit" | "dragonDown" | "finish" | "lowTime" | "stormNear" | "rivalDone";
export interface Ev { t: EvT; s: number; u: number; h: number; k?: string; n?: number; p?: Plane; id?: number }
export interface Rune { id: number; s: number; u: number; h: number; r: number; got: boolean; miss: boolean; born: number }
export interface Fire { id: number; s: number; u: number; h: number; v: number; dead: boolean }
export interface Dragon { s: number; u: number; h: number; ahead: number; hp: number; max: number; t: number; nextRune: number; nextFire: number; down: boolean; downT: number; hurtT: number }

export class Flight {
  readonly def: StageDef;
  readonly c: Course;
  readonly planes: Plane[] = [];
  readonly me: Plane;
  events: Ev[] = [];
  over: "win" | "fail" | null = null;
  failWhy = "";
  active = false;
  auto = false; autoSkill = 1; immortal = false;
  /** where your plane is steering to (across, up — off the course line), and whether you're holding the controls */
  aimU = 0; aimH = 0; steering = false;
  /** how fast the aim drifts back to the safe line while you're not steering (1/s) */
  readonly guide: number;
  time = 0;
  /** the clock left (timed stages) */
  clock = 0;
  rings = 0; ringsMissed = 0; gates = 0; gatesMissed = 0; glints = 0; nears = 0; crashes = 0;
  storm: { s: number; v: number } | null = null;
  dragon: Dragon | null = null;
  runes: Rune[] = []; fires: Fire[] = [];
  finished = 0;
  readonly obs: Obs[]; readonly picks: Pick[];
  private oi = 0; private pi = 0; private ri = 0; private gi = 0;
  private r: Rng; private id = 1;
  private nearT = 0; private scrapeT = 0; private lastLow = 99; private stormT = 0;
  readonly assist: number;
  readonly vc: number;
  readonly ringGoal: number;

  constructor(def: StageDef, o: { assist?: number; plane?: number } = {}) {
    this.def = def;
    this.assist = o.assist ?? 0;
    this.c = buildCourse(def, this.assist);
    this.r = new Rng(def.seed ^ 0x51ed);
    this.obs = [...this.c.obs].sort((a, b) => a.s - b.s);
    this.picks = [...this.c.picks].sort((a, b) => a.s - b.s);
    const pm = PLANES[clamp(o.plane ?? 0, 0, PLANES.length - 1)];
    this.vc = def.v0 * pm.speed;
    this.me = this.addPlane(pm, true, "YOU", pm.col, pm.col2, pm.trail, 0, 0);
    this.me.hearts = 3 + (this.assist >= 0.3 ? 1 : 0);
    if (def.type === "race") {
      const dk = Math.min(1, def.d), over = Math.max(0, def.d - 1);
      for (let k = 0; k < def.rivals; k++) {
        const paint = RIVAL_PAINTS[(def.seed + k * 3) % RIVAL_PAINTS.length];
        const lane = (k % 2 ? 1 : -1) * (2.2 + Math.floor(k / 2) * 2.4);
        const p = this.addPlane(PLANES[(k * 3 + def.n) % PLANES.length], false, def.rivalNames[k] ?? `RIVAL ${k + 1}`, paint[0], paint[1], paint[2], lane, 6 + k * 7);
        p.lane = lane; p.hOff = this.r.range(-1, 1.5);
        // the pace: the field spreads a little, the best of them a touch faster than your cruise at full level
        p.pace = (0.94 + dk * 0.07 + over * 0.05 - this.assist * 0.05) * (1 - k * 0.012 + this.r.range(-0.012, 0.012));
      }
    }
    if (def.timed) this.clock = this.c.time;
    if (def.type === "storm") this.storm = { s: -130, v: 0 };
    if (def.type === "boss") this.dragon = { s: 90, u: 0, h: 4, ahead: 90, hp: def.goal, max: def.goal, t: 0, nextRune: 3, nextFire: 4.5, down: false, downT: 0, hurtT: 0 };
    this.ringGoal = def.type === "rings" ? Math.min(def.goal, this.c.rings.length) : 0;
    // a helping hand on the first stages (and after a few fails); from the mid fifties on, your hands alone
    this.guide = clamp(lerp(0.9, 0, clamp(def.d / 0.5, 0, 1)) + this.assist * 0.9, 0, 2);
  }

  private addPlane(m: PlaneModel, me: boolean, name: string, col: string, col2: string, trail: string, u: number, s: number): Plane {
    const p: Plane = {
      i: this.planes.length, me, name, model: m, col, col2, trail,
      s, u, h: 0, v: this.vc * 0.85, th: 0, dl: 0, roll: 0, inX: 0, inY: 0, boostOn: false, gust: 0.35, boosting: false,
      hearts: 3, inv: 0, inWind: false, inDraft: false, stalled: false, done: false, finishT: 0, place: 1,
      lane: 0, hOff: 0, pace: 1, ph: this.r ? this.r.range(0, 6.28) : 0,
    };
    this.planes.push(p);
    return p;
  }

  private ev(t: EvT, s: number, u: number, h: number, x: Partial<Ev> = {}) { this.events.push({ t, s, u, h, ...x }); }
  get ringsLeft() { return this.c.rings.filter((r) => !r.got && !r.miss).length; }
  get glintsLeft() { let n = 0; for (const p of this.picks) if (p.k === "glint" && !p.got && p.s > this.me.s - 2) n++; return n; }
  /** your rivals' places (1 = leading) */
  placeOf(p: Plane) {
    if (p.done) return p.place;
    let n = 1;
    for (const q of this.planes) if (q !== p && (q.done || q.s > p.s)) n++;
    return n;
  }
  fail(why: string) { if (this.immortal || this.over) return; this.over = "fail"; this.failWhy = why; }
  /** after the stage is over: the planes glide on (a beaten plane spirals down) so the picture never freezes */
  coast(dt: number) {
    this.time += dt;
    for (const p of this.planes) {
      const down = p.me && this.over === "fail";
      p.s += p.v * Math.cos(p.th) * dt;
      p.th += ((down ? -0.5 : 0.08) - p.th) * Math.min(1, dt * 1.5);
      if (down) { p.h = Math.max(-sampleAt(this.c.F, p.s) + 0.6, p.h + Math.sin(p.th) * p.v * dt); p.roll += dt * 2.5; p.v = Math.max(this.vc * 0.5, p.v - dt * 4); }
      else { p.dl *= 1 - Math.min(1, dt * 2); p.roll *= 1 - Math.min(1, dt * 2); }
    }
    const D = this.dragon;
    if (D) { if (D.down) D.downT += dt; else { D.s += this.me.v * dt; D.t += dt; } }
  }

  step(dt: number) {
    if (!this.active || this.over) return;
    this.time += dt;
    const me = this.me;
    if (this.auto) this.autopilot(me); else this.steer(me, dt);
    this.fly(me, dt);
    for (const p of this.planes) if (!p.me) this.flyRival(p, dt);
    if (this.storm) this.stepStorm(dt);
    if (this.dragon) this.stepDragon(dt);
    // the clock
    if (this.def.timed && !me.done) {
      this.clock -= dt;
      const sec = Math.ceil(this.clock);
      if (sec <= 10 && sec < this.lastLow && sec > 0) { this.lastLow = sec; this.ev("lowTime", me.s, me.u, me.h, { n: sec }); }
      if (this.clock <= 0) { this.clock = 0; this.fail("Time's up! Grab the clocks and dive for speed."); }
    }
    // places
    if (this.def.type === "race") {
      const was = me.place; me.place = this.placeOf(me);
      if (me.place !== was) this.ev("place", me.s, me.u, me.h, { n: me.place, k: me.place < was ? "up" : "down" });
    }
    if (me.s >= this.c.finish && !me.done) this.finish();
    if (this.dragon?.down) { this.dragon.downT += dt; if (this.dragon.downT > 1.6 && !this.over) this.over = "win"; }
  }

  private finish() {
    const me = this.me, d = this.def;
    me.done = true; me.finishT = this.time;
    if (d.type === "race") { me.place = this.placeOf(me); this.finished++; }
    this.ev("finish", me.s, me.u, me.h, { n: me.place });
    if (this.immortal) { this.over = "win"; return; }
    switch (d.type) {
      case "rings": if (this.rings >= this.ringGoal) this.over = "win"; else this.fail(`Only ${this.rings} of ${this.ringGoal} rings! Fly through the middle.`); break;
      case "glints": if (this.glints >= d.goal) this.over = "win"; else this.fail(`Only ${this.glints} of ${d.goal} glints! Fly close for the clusters.`); break;
      case "race": if (me.place <= d.goal) this.over = "win"; else this.fail(d.goal === 1 ? `You finished P${me.place}. Win it!` : `You finished P${me.place}. You needed the top ${d.goal}!`); break;
      case "boss": if (this.dragon?.down) this.over = "win"; else this.fail(`${d.bossName} got away! Fly through its runes.`); break;
      default: this.over = "win";
    }
  }

  // ---------------------------------------------------------------- your plane
  private fly(p: Plane, dt: number) {
    const c = this.c, st = p.model, vc = this.vc;
    if (p.done) {
      // glide on through the finish
      p.s += p.v * dt; p.th += (0.1 - p.th) * dt; p.dl *= 1 - dt * 2; p.roll *= 1 - dt * 2;
      return;
    }
    const s0 = p.s;
    const W = sampleAt(c.W, p.s), F = sampleAt(c.F, p.s), C = sampleAt(c.C, p.s);
    const slope = (sampleAt(c.y, p.s + 1) - sampleAt(c.y, p.s - 1)) / 2;
    const pathAng = Math.atan(slope);
    const x = clamp(p.inX, -1, 1), y = clamp(p.inY, -1, 1);
    const turn = 4.6 * st.turn;
    p.dl += (x * 0.62 - p.dl) * Math.min(1, dt * turn);
    let thT = pathAng + y * 0.52;
    const stall = vc * 0.55;
    if (p.v < stall) {
      thT = Math.min(thT, pathAng - 0.08 - 0.45 * (1 - p.v / stall));
      if (!p.stalled) { p.stalled = true; this.ev("stall", p.s, p.u, p.h); }
    } else if (p.v > stall * 1.15) p.stalled = false;
    p.th += (thT - p.th) * Math.min(1, dt * 3.8 * st.turn);
    // speed: gravity, drag, wind, boost
    const sn = Math.sin(p.th);
    let a = -G * sn * (sn > 0 ? 1.12 / st.glide : 1);
    a += p.v > vc ? -(p.v - vc) * 0.3 : (vc - p.v) * 0.1;
    const lineU = sampleAt(c.su, p.s), lineH = sampleAt(c.sh, p.s);
    let inWind = false;
    for (const w of c.winds) if (p.s >= w.s0 && p.s <= w.s1 && Math.hypot(p.u - lineU, p.h - lineH) < w.r) { inWind = true; break; }
    if (inWind) { a += Math.max(0, vc * 1.5 - p.v) * 0.9; p.gust = Math.min(1, p.gust + dt * 0.08); }
    if (inWind && !p.inWind) this.ev("wind", p.s, p.u, p.h);
    p.inWind = inWind;
    let lift = 0, inDraft = false;
    for (const d of c.drafts) if (Math.abs(p.s - d.s) < d.r && Math.abs(p.u - d.u) < d.r) { inDraft = true; lift = 10; break; }
    if (inDraft && !p.inDraft) this.ev("draft", p.s, p.u, p.h);
    p.inDraft = inDraft;
    p.boosting = false;
    if (p.boostOn && p.gust > 0.01) {
      a += Math.max(0, vc * 1.62 - p.v) * 1.8; p.gust = Math.max(0, p.gust - dt / st.boost); p.boosting = true;
    }
    p.gust = Math.min(1, p.gust + dt * 0.012);
    p.v = clamp(p.v + a * dt, vc * 0.34, vc * 1.8);
    // move
    const ds = p.v * Math.cos(p.th) * Math.cos(p.dl) * dt;
    p.s += ds;
    p.u += p.v * Math.sin(p.dl) * dt;
    p.h += (p.v * sn + lift) * dt - slope * ds;
    p.roll += (-p.dl * 1.5 - x * 0.35 - p.roll) * Math.min(1, dt * 5);
    // the walls, floor and ceiling
    const lim = W - 0.8;
    if (Math.abs(p.u) > lim) {
      const sd = Math.sign(p.u);
      p.u = sd * lim;
      if (p.dl * sd > 0) {
        const k = Math.abs(p.dl);
        p.v *= 1 - Math.min(0.25, 0.08 + k * 0.35); p.dl = -p.dl * 0.3;
        if (this.time - this.scrapeT > 0.25) { this.scrapeT = this.time; this.ev("scrape", p.s, p.u, p.h, { n: k }); }
      }
    }
    if (p.h < -F + 0.8) { p.h = -F + 0.8; if (p.th < pathAng + 0.05) { p.th = pathAng + 0.14; p.v *= 0.93; if (this.time - this.scrapeT > 0.25) { this.scrapeT = this.time; this.ev("bounce", p.s, p.u, p.h); } } }
    if (p.h > C - 0.8) { p.h = C - 0.8; if (p.th > pathAng) { p.th = pathAng - 0.06; p.v *= 0.97; } }
    if (p.inv > 0) p.inv -= dt;
    this.collide(p, s0, dt);
    this.collect(p, s0);
  }

  private crash(p: Plane, o: { s: number; u: number; h: number; skin?: string; id?: number }) {
    if (p.inv > 0) return;
    this.crashes++;
    this.ev("crash", p.s, p.u, p.h, { k: o.skin ?? "", id: o.id, p });
    p.inv = 2;
    p.v = Math.max(this.vc * 0.62, p.v * 0.6);
    // back onto the safe line, nose level
    p.u = sampleAt(this.c.su, p.s); p.h = sampleAt(this.c.sh, p.s); p.dl = 0;
    if (p.me) { this.aimU = p.u; this.aimH = p.h; }
    p.th = Math.atan((sampleAt(this.c.y, p.s + 1) - sampleAt(this.c.y, p.s - 1)) / 2);
    if (this.immortal) return;
    p.hearts--;
    if (p.hearts <= 0) { p.hearts = 0; this.fail("Your plane crumpled! Small moves through the gaps."); }
  }

  private collide(p: Plane, s0: number, dt: number) {
    const t = this.time, obs = this.obs;
    while (this.oi < obs.length && obs[this.oi].s < p.s - 30) this.oi++;
    for (let k = this.oi; k < obs.length; k++) {
      const o = obs[k];
      if (o.s > p.s + 80) break;
      const crossed = s0 < o.s && p.s >= o.s;
      switch (o.k) {
        case "col": case "slide": {
          const ou = o.k === "slide" ? o.u + o.R * Math.sin(t * o.w * 6.283 + o.ph) : o.u;
          const d = Math.hypot(p.s - o.s, p.u - ou);
          if (p.h > o.h0 - PR && p.h < o.h1 + PR) {
            // ice and rock cones taper to a point
            const kh = clamp((p.h - o.h0) / Math.max(0.1, o.h1 - o.h0), 0, 1);
            const rr = o.skin === "stalactite" ? o.r * kh : o.skin === "stalagmite" ? o.r * (1 - kh) : o.r;
            if (d < rr + PR) this.crash(p, o);
            else if (crossed && d < rr + PR + 1.3) this.near(p);
          }
          break;
        }
        case "bar": {
          if (crossed || Math.abs(p.s - o.s) < o.r) {
            const d = Math.abs(p.h - o.h);
            if (d < o.r + PR) this.crash(p, o); else if (crossed && d < o.r + PR + 1.2) this.near(p);
          }
          break;
        }
        case "wall": {
          if (crossed) {
            const d = Math.hypot(p.u - o.u, p.h - o.h);
            if (d > o.r - PR) this.crash(p, o); else if (d > o.r - PR - 1.1) this.near(p);
          }
          break;
        }
        case "spin": {
          if (crossed) {
            const du = p.u - o.u, dh = p.h - o.h, d = Math.hypot(du, dh);
            if (d < 1.1 + PR) { this.crash(p, o); break; }
            // the post it stands on
            if (dh < 0 && Math.abs(du) < (o.skin === "windmill" ? 0.9 : 0.35) + PR) { this.crash(p, o); break; }
            if (d < o.R + PR) {
              const ph = Math.atan2(dh, du), base = o.ph + o.w * t;
              let hit = false, close = 9;
              for (let b = 0; b < o.n; b++) { const off = Math.abs(angDiff(ph, base + (b * Math.PI * 2) / o.n)) * d; close = Math.min(close, off); if (off < 0.75 + PR) hit = true; }
              if (hit) this.crash(p, o); else if (close < 2.2) this.near(p);
            }
          }
          break;
        }
        case "drop": {
          if (o.at < 0 && p.s > o.s - 58) { o.at = t; this.ev("drop", o.s, o.u, o.h, { id: o.id }); }
          if (o.at >= 0) {
            const hy = o.h - 0.5 * 34 * (t - o.at) ** 2;
            if (Math.abs(p.s - o.s) < o.r + 0.6 && Math.abs(p.u - o.u) < o.r + PR && Math.abs(p.h - hy) < o.r + PR) this.crash(p, o);
          }
          break;
        }
        case "burst": {
          const on = (t + o.ph) % o.w < 1.05;
          if (on && Math.hypot(p.s - o.s, p.u - o.u) < o.r + PR && p.h < o.h1) this.crash(p, o);
          break;
        }
        case "bolt": {
          if (o.at < 0 && p.s > o.s - 75) { o.at = t; this.ev("boltWarn", o.s, o.u, 0, { id: o.id }); }
          if (o.at >= 0) {
            const k = t - o.at;
            if (k > 0.95 && k < 1.0 + dt) this.ev("bolt", o.s, o.u, 0, { id: o.id });
            if (k > 0.95 && k < 1.35 && Math.hypot(p.s - o.s, p.u - o.u) < o.r + PR) this.crash(p, o);
          }
          break;
        }
        case "birds": {
          const span = o.R * 2, bu = ((((o.u + o.w * t + o.R) % span) + span) % span) - o.R, bh = o.h + Math.sin(t * 3 + o.ph) * 0.4;
          if (Math.hypot(p.s - o.s, p.u - bu, p.h - bh) < o.r + PR) this.crash(p, o);
          break;
        }
        case "float": {
          const fh = o.h + Math.sin(t * o.w + o.ph) * o.R;
          const d = Math.hypot(p.s - o.s, p.u - o.u, p.h - fh);
          if (d < o.r + PR) this.crash(p, o); else if (crossed && d < o.r + PR + 1.2) this.near(p);
          break;
        }
      }
      if (this.over) return;
    }
  }

  private near(p: Plane) {
    if (p.inv > 0 || this.time - this.nearT < 0.6) return;
    this.nearT = this.time; this.nears++;
    p.gust = Math.min(1, p.gust + 0.1);
    this.ev("near", p.s, p.u, p.h);
  }

  private collect(p: Plane, s0: number) {
    const c = this.c, picks = this.picks;
    while (this.pi < picks.length && picks[this.pi].s < p.s - 6) this.pi++;
    for (let k = this.pi; k < picks.length; k++) {
      const q = picks[k];
      if (q.s > p.s + 6) break;
      if (q.got) continue;
      const rr = q.k === "glint" ? 2.0 : 2.4;
      if (Math.hypot(p.s - q.s, p.u - q.u, p.h - q.h) < rr) {
        q.got = true;
        switch (q.k) {
          case "glint": this.glints++; break;
          case "clock": this.clock += 3; break;
          case "gust": p.gust = Math.min(1, p.gust + 0.4); break;
          case "heart": p.hearts = Math.min(5, p.hearts + 1); break;
        }
        this.ev(q.k, q.s, q.u, q.h, { n: q.k === "glint" ? this.glints : undefined, id: q.id });
      }
    }
    if (this.def.type === "glints" && !this.immortal && this.glints + this.glintsLeft < this.def.goal) this.fail(`Too many glints missed! You needed ${this.def.goal}.`);
    // rings
    const rings: Ring[] = c.rings;
    while (this.ri < rings.length && rings[this.ri].s < s0 - 1) this.ri++;
    for (let k = this.ri; k < rings.length; k++) {
      const g = rings[k];
      if (g.s > p.s) break;
      if (g.got || g.miss || !(s0 < g.s && p.s >= g.s)) continue;
      if (Math.hypot(p.u - g.u, p.h - g.h) < g.r - 0.15) {
        g.got = true; this.rings++;
        p.v = Math.max(p.v, this.vc * 1.28); p.gust = Math.min(1, p.gust + 0.12);
        if (this.def.timed) this.clock += 1;
        this.ev("ring", g.s, g.u, g.h, { n: this.rings, id: g.id });
      } else {
        g.miss = true; this.ringsMissed++;
        this.ev("ringMiss", g.s, g.u, g.h, { id: g.id });
        if (this.def.type === "rings" && this.rings + this.ringsLeft < this.ringGoal) this.fail(`Too many rings missed! You needed ${this.ringGoal}.`);
      }
    }
    // slalom gates
    const gates: Gate[] = c.gates;
    while (this.gi < gates.length && gates[this.gi].s < s0 - 1) this.gi++;
    for (let k = this.gi; k < gates.length; k++) {
      const g = gates[k];
      if (g.s > p.s) break;
      if (g.got || g.miss || !(s0 < g.s && p.s >= g.s)) continue;
      if (Math.abs(p.u - g.u) < g.w && Math.abs(p.h - g.h) < 7) { g.got = true; this.gates++; p.gust = Math.min(1, p.gust + 0.06); this.ev("gate", g.s, g.u, g.h, { n: this.gates, id: g.id }); }
      else { g.miss = true; this.gatesMissed++; this.clock = Math.max(0, this.clock - 3); this.ev("gateMiss", g.s, g.u, g.h, { id: g.id }); }
    }
    // dragon runes
    for (const g of this.runes) {
      if (g.got || g.miss || !(s0 < g.s && p.s >= g.s)) continue;
      if (Math.hypot(p.u - g.u, p.h - g.h) < g.r - 0.1 && this.dragon && !this.dragon.down) {
        g.got = true;
        const D = this.dragon;
        D.hp--; D.hurtT = 0.6;
        p.v = Math.max(p.v, this.vc * 1.2);
        this.ev("rune", g.s, g.u, g.h, { id: g.id });
        this.ev("dragonHit", D.s, D.u, D.h, { n: D.hp });
        if (D.hp <= 0) { D.down = true; D.hp = 0; this.ev("dragonDown", D.s, D.u, D.h); }
      } else { g.miss = true; this.ev("runeMiss", g.s, g.u, g.h, { id: g.id }); }
    }
  }

  // ---------------------------------------------------------------- the rivals
  private flyRival(p: Plane, dt: number) {
    const c = this.c, me = this.me;
    if (p.done) { p.s += p.v * dt; return; }
    const slope = (sampleAt(c.y, p.s + 1) - sampleAt(c.y, p.s - 1)) / 2 + (sampleAt(c.sh, p.s + 2) - sampleAt(c.sh, p.s - 2)) / 4;
    const vc = this.def.v0 * p.pace;
    let a = -G * Math.sin(Math.atan(slope)) * 0.9;
    a += p.v > vc ? -(p.v - vc) * 0.3 : (vc - p.v) * 0.12;
    let inWind = false;
    for (const w of c.winds) if (p.s >= w.s0 && p.s <= w.s1) { inWind = true; break; }
    if (inWind) a += Math.max(0, vc * 1.42 - p.v) * 0.8;
    // keep the race close: a rival far behind you pushes a little, one far ahead eases off
    const gap = p.s - me.s;
    const rb = gap < -90 ? 1.05 : gap > 140 ? 0.96 : 1;
    p.v = clamp(p.v + a * dt, vc * 0.6, vc * 1.7) * (1 + (rb - 1) * dt);
    const ds = p.v * dt;
    p.s += ds;
    const wob = Math.sin(this.time * 0.7 + p.ph) * 1.2;
    const lu = sampleAt(c.su, p.s + 8) + p.lane * 0.45 + wob, lh = sampleAt(c.sh, p.s + 8) + p.hOff * 0.5;
    const nu = p.u + (lu - p.u) * Math.min(1, dt * 2.2), nh = p.h + (lh - p.h) * Math.min(1, dt * 2.2);
    p.dl = Math.atan2(nu - p.u, Math.max(0.01, ds)); p.th = Math.atan2(nh - p.h, Math.max(0.01, ds)) + Math.atan(slope) * 0.3;
    p.u = nu; p.h = nh;
    p.roll += (-p.dl * 2 - p.roll) * Math.min(1, dt * 4);
    p.inWind = inWind; p.boosting = inWind;
    if (p.s >= c.finish) { p.done = true; p.finishT = this.time; this.finished++; p.place = this.finished + (me.done ? 0 : 0); this.ev("rivalDone", p.s, p.u, p.h, { p, n: p.place }); }
  }

  // ---------------------------------------------------------------- the storm
  private stepStorm(dt: number) {
    const S = this.storm!, me = this.me;
    S.v = this.vc * this.def.stormK * (1 + Math.min(0.12, this.time / 600)) * (1 - this.assist * 0.08);
    // it's slow to get going, and it never falls hopelessly far behind
    S.s += S.v * dt * Math.min(1, this.time / 6) * (0.88 + 0.12 * Math.min(1, this.time / 15));
    const cap = 170 - Math.min(1, this.def.d) * 50;
    if (me.s - S.s > cap) S.s = me.s - cap;
    const gap = me.s - S.s;
    if (gap < 45 && this.time - this.stormT > 2.5) { this.stormT = this.time; this.ev("stormNear", S.s, 0, 0, { n: gap }); }
    if (gap < 3 && !me.done) this.fail("The storm caught you! Keep your speed up — dive and boost.");
  }

  // ---------------------------------------------------------------- the Origami Dragon
  private stepDragon(dt: number) {
    const D = this.dragon!, me = this.me, c = this.c, dk = Math.min(1, this.def.d);
    D.t += dt; D.hurtT = Math.max(0, D.hurtT - dt);
    const ahead = D.down ? 45 : 72 + Math.sin(D.t * 0.4) * 8;
    D.ahead += (ahead - D.ahead) * Math.min(1, dt * 1.2);
    D.s = Math.min(me.s + D.ahead, c.finish + 160);
    const W = sampleAt(c.W, D.s);
    D.u = clamp(sampleAt(c.su, D.s) + Math.sin(D.t * 0.7) * W * 0.3, -W + 3, W - 3);
    D.h = sampleAt(c.sh, D.s) + 3.5 + Math.sin(D.t * 0.9) * 2;
    if (D.down) return;
    // a rune drops from its tail onto the line behind it
    D.nextRune -= dt;
    if (D.nextRune <= 0 && D.s < c.finish - 60) {
      D.nextRune = lerp(5.2, 3.8, dk) - this.assist;
      const s = D.s - 14;
      if (s > me.s + 30) {
        const lu = sampleAt(c.su, s), lh = sampleAt(c.sh, s);
        this.runes.push({ id: this.id++, s, u: lu, h: lh, r: lerp(3.4, 2.7, dk) + this.assist * 0.5, got: false, miss: false, born: this.time });
      }
    }
    // fireballs, aimed where you are
    D.nextFire -= dt;
    if (D.nextFire <= 0) {
      D.nextFire = 0.4;
      // only where there's room to dodge: no obstacle near where it would reach you
      const fv = 5 + dk * 9, T = (D.s - 4 - me.s) / Math.max(1, me.v + fv), meet = me.s + me.v * T;
      let room = true;
      for (let k = this.oi; k < this.obs.length; k++) { const o = this.obs[k]; if (o.s > meet + 25) break; if (o.s > me.s + 4) { room = false; break; } }
      if (room) {
      D.nextFire = lerp(3.4, 1.9, dk) + this.assist * 1.2;
      this.fires.push({ id: this.id++, s: D.s - 4, u: me.u + this.r.range(-1, 1), h: me.h + this.r.range(-0.8, 0.8), v: fv, dead: false });
      this.ev("fire", D.s, D.u, D.h);
      }
    }
    for (const f of this.fires) {
      if (f.dead) continue;
      f.s -= f.v * dt;
      if (Math.hypot(me.s - f.s, me.u - f.u, me.h - f.h) < 1.4 + PR) { f.dead = true; this.crash(me, { s: f.s, u: f.u, h: f.h, skin: "fire" }); }
      if (f.s < me.s - 20) f.dead = true;
    }
    this.fires = this.fires.filter((f) => !f.dead || f.s > me.s - 25).slice(-12);
  }

  // ---------------------------------------------------------------- the autopilot (preview, sweep, title demo)
  /** fly your plane to the aim spot (your controls move it; off the controls the guide brings it back to the line) */
  private steer(p: Plane, dt: number) {
    const c = this.c, v = Math.max(10, p.v);
    if (!this.steering) {
      const lead = p.s + v * 0.7, k = Math.min(1, dt * this.guide);
      this.aimU += (sampleAt(c.su, lead) - this.aimU) * k;
      this.aimH += (sampleAt(c.sh, lead) - this.aimH) * k;
    }
    const ahead = p.s + v * 0.4;
    const W = Math.min(sampleAt(c.W, p.s), sampleAt(c.W, ahead)) - 1.2;
    const lo = -Math.min(sampleAt(c.F, p.s), sampleAt(c.F, ahead)) + 1.3, hi = Math.max(lo + 0.2, Math.min(sampleAt(c.C, p.s), sampleAt(c.C, ahead), 60) - 1.3);
    this.aimU = clamp(this.aimU, -W, W);
    this.aimH = clamp(this.aimH, lo, hi);
    const tau = 0.38;
    p.inX = clamp((this.aimU - p.u) / (v * tau), -0.62, 0.62) / 0.62;
    p.inY = clamp(clamp((this.aimH - p.h) / (v * tau), -0.45, 0.45) / 0.52, -1, 1);
  }

  private autopilot(p: Plane) {
    const c = this.c, sk = this.autoSkill, v = Math.max(10, p.v);
    // read the line a moment ahead (the plane answers the stick with a lag); a sloppier pilot reads it later
    const lead = v * (0.12 - (1 - sk) * 0.4);
    let tu = sampleAt(c.su, p.s + lead), th = sampleAt(c.sh, p.s + lead);
    const su2 = (sampleAt(c.su, p.s + lead + 3) - sampleAt(c.su, p.s + lead - 3)) / 6;
    const sh2 = (sampleAt(c.sh, p.s + lead + 3) - sampleAt(c.sh, p.s + lead - 3)) / 6;
    if (sk < 1) { tu += Math.sin(this.time * 1.3 + 1) * (1 - sk) * 2.6; th += Math.sin(this.time * 0.9) * (1 - sk) * 1.6; }
    // dodge a fireball heading your way: sideways, to whichever side you're already on (unless that's the wall)
    let dodge = false;
    for (const f of this.fires) if (!f.dead && f.s > p.s && f.s - p.s < 50 * sk + 12 && Math.abs(f.u - p.u) < 3.4 && Math.abs(f.h - p.h) < 3.4) {
      const W = sampleAt(c.W, p.s);
      let side = p.u >= f.u ? 1 : -1;
      if (Math.abs(f.u + side * 4.2) > W - 1.5) side = -side;
      tu = f.u + side * 4.2; th = f.h; dodge = true;
      break;
    }
    const tau = dodge ? 0.25 : 0.55 + (1 - sk) * 0.35;
    const dlT = clamp((dodge ? 0 : Math.atan(su2)) + clamp((tu - p.u) / (v * tau), -0.6, 0.6), -0.62, 0.62);
    p.inX = clamp(dlT / 0.62, -1, 1);
    const pathAng = Math.atan((sampleAt(c.y, p.s + 1) - sampleAt(c.y, p.s - 1)) / 2);
    const thT = Math.atan(sh2) + clamp((th - p.h) / (v * tau), -0.45, 0.45);
    void pathAng;
    p.inY = clamp(thT / 0.52, -1, 1);
    p.boostOn = p.gust > 0.55 && p.v < this.vc * 1.35 && (this.def.timed || this.def.type === "race" || this.def.type === "storm" || this.def.type === "boss");
  }
}
export { DS };
