// Blockbound — the navigator: how a bot gets from platform to platform with exactly the moves a player has (the stick
// and the jump button, the same physics). It walks to the edge nearest the next platform and jumps; for platforms
// that move or blink it stops at the edge and waits until a jump would land (it predicts where a mover will be when
// it comes down), and in the air it steers to land just inside the far edge. Bounce pads, lifts, ferries, ice and
// belts all fall out of the same rules. Kubo's autopilot (title screen, preview clips, the balance sweeps) and the
// race rivals use it; skill < 1 makes it hesitate and miss by a little, like a person.
import { Rng, clamp } from "./core";
import { blinkOn, rectAt, topAt, type Plat } from "./course";
import { APEX, BELT, BOUNCE_V, G_DOWN, G_UP, JUMP_V, R, airTime } from "./physics";
import type { Body, Sim } from "./sim";

export interface NavOut { mx: number; mz: number; jump: boolean }
interface Rc { x0: number; x1: number; z0: number; z1: number }
const _a: Rc = { x0: 0, x1: 0, z0: 0, z1: 0 }, _b: Rc = { x0: 0, x1: 0, z0: 0, z1: 0 }, _c: Rc = { x0: 0, x1: 0, z0: 0, z1: 0 };
/** the edges of a platform's top (blocks are ±0.5 round their cells), shrunk by `k` */
function edges(src: Rc, k: number, out: Rc): Rc {
  const cx = (src.x0 + src.x1) / 2, cz = (src.z0 + src.z1) / 2;
  const hx = Math.max(0.02, (src.x1 - src.x0) / 2 + 0.5 - k), hz = Math.max(0.02, (src.z1 - src.z0) / 2 + 0.5 - k);
  out.x0 = cx - hx; out.x1 = cx + hx; out.z0 = cz - hz; out.z1 = cz + hz;
  return out;
}
const clampTo = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/** is a spinner bar on platform `pid` sweeping near (x, z) at any moment of [t0, t1]? */
function barNear(s: Sim, pid: number, x: number, z: number, t0: number, t1: number): boolean {
  for (const q of s.c.spinners) {
    if (q.plat !== pid) continue;
    const dx = x - q.cx, dz = z - q.cz;
    for (let tt = t0; tt <= t1 + 1e-6; tt += 0.04) {
      for (let arm = 0; arm < q.arms; arm++) {
        const a = q.phase + q.speed * tt + (arm * Math.PI) / 2;
        const ux = Math.cos(a), uz = Math.sin(a);
        if (Math.abs(dx * ux + dz * uz) <= q.len + 0.35 && Math.abs(-dx * uz + dz * ux) < 0.2 + R + 0.25) return true;
      }
    }
  }
  return false;
}

export class Nav {
  plan: number[] = [];
  i = 1;
  /** seconds spent on the current hop (to notice when stuck) */
  hopT = 0;
  private waitT = 0; private jumped = false;
  private noiseX = 0; private noiseZ = 0; private lateJump = 0;
  private r: Rng;
  speed: number; skill: number;
  /** set by the owner: a jump straight up is needed now (a spinner bar or a shockwave is coming) */
  hopNow = false;
  /** a platform the bot stood on that isn't on its plan (it fell somewhere): re-plan from there */
  lost = false;
  constructor(seed: number, speed: number, skill = 1) { this.r = new Rng(seed); this.speed = speed; this.skill = skill; }
  setPlan(ids: number[], from = 0) {
    const same = this.plan.length > 0 && !this.done && this.target === ids[Math.min(ids.length - 1, from + 1)];
    this.plan = ids; this.i = Math.min(ids.length - 1, from + 1);
    if (same) return; // the same hop next: keep its timers
    this.hopT = 0; this.waitT = 0; this.jumped = false; this.newNoise();
  }
  get done() { return this.i >= this.plan.length; }
  get target(): number { return this.plan[Math.min(this.i, this.plan.length - 1)]; }
  private newNoise() {
    const k = 1 - this.skill;
    this.noiseX = (this.r.next() - 0.5) * k * 0.9; this.noiseZ = (this.r.next() - 0.5) * k * 0.9;
    this.lateJump = k > 0 ? this.r.next() * k * 0.32 : 0;
  }
  /** after a respawn on platform `id`: carry on from there */
  restartAt(id: number) {
    const k = this.plan.indexOf(id);
    this.i = k >= 0 ? Math.min(this.plan.length - 1, k + 1) : this.i;
    this.hopT = 0; this.waitT = 0; this.jumped = false;
  }

  step(s: Sim, b: Body, out: NavOut): NavOut {
    this.inner(s, b, out);
    // on a belt the stick moves us relative to the belt: take its push off what we ask for
    if (b.ground >= 0) {
      const g = s.c.plats[b.ground];
      if (g.kind === "conveyor") {
        out.mx -= (DIRX[g.dir] * BELT) / this.speed; out.mz -= (DIRZ[g.dir] * BELT) / this.speed;
        const l = Math.hypot(out.mx, out.mz);
        if (l > 1) { out.mx /= l; out.mz /= l; }
      }
    }
    return out;
  }
  private simRef: Sim | null = null;
  private inner(s: Sim, b: Body, out: NavOut): NavOut {
    this.simRef = s;
    out.mx = 0; out.mz = 0; out.jump = false;
    if (this.done) return out;
    const plats = s.c.plats, t = s.t;
    const B = plats[this.target];
    this.hopT += s.dt;
    // arrived on the target platform: next hop
    if (b.ground === B.id || (B.kind === "bounce" && b.lastPlat === B.id && b.vy > 4)) {
      this.i++; this.hopT = 0; this.waitT = 0; this.jumped = false; this.newNoise();
      if (this.done) return out;
      return this.inner(s, b, out);
    }
    // standing somewhere else on the plan further along (a lift dropped us forward, a fall landed us ahead)
    if (b.ground >= 0 && b.ground !== this.plan[this.i - 1]) {
      const k = this.plan.indexOf(b.ground, Math.max(0, this.i - 3));
      if (k >= 0 && k !== this.i - 1) { this.i = k + 1; this.hopT = 0; this.jumped = false; return this.inner(s, b, out); }
      if (k < 0) this.lost = true;
    }
    const A = b.ground >= 0 ? plats[b.ground] : plats[this.plan[Math.max(0, this.i - 1)]];
    const sp = this.speed;
    // ---------------------------------------------------------------- in the air: steer to land inside B
    if (b.ground < 0) {
      // walked off the edge without jumping: a late jump still works for a moment (coyote time)
      if (!this.jumped && b.coyote > 0.02 && b.vy <= 0 && b.y > topAt(B, t) - 0.6) { out.jump = true; this.jumped = true; }
      // steer for B; if B is out of reach from here, come back down on the platform we left
      if (this.steer(b, B, t, sp, out, true)) return out;
      const back = plats[b.lastPlat >= 0 ? b.lastPlat : this.plan[Math.max(0, this.i - 1)]];
      if (back && back !== B) {
        // the spot on it nearest B (so a hop over a bar still gets us on our way)
        rectAt(B, t, _a);
        const bx = (_a.x0 + _a.x1) / 2, bz = (_a.z0 + _a.z1) / 2;
        this.steer(b, back, t, sp, out, false, bx, bz);
      }
      return out;
    }
    // ---------------------------------------------------------------- on the ground
    // a hop over a spinner bar or a shockwave (carrying on our way)
    if (this.hopNow) {
      this.hopNow = false; out.jump = true;
      rectAt(B, t, _b);
      const dx = (_b.x0 + _b.x1) / 2 - b.x, dz = (_b.z0 + _b.z1) / 2 - b.z, l = Math.hypot(dx, dz) || 1;
      // something to wait for over there: a small hop, staying on this platform
      const wait = !!(B.mv || B.blink || s.c.spinners.some((q) => q.plat === B.id));
      const k = wait ? 0.25 : 1;
      out.mx = (dx / l) * k; out.mz = (dz / l) * k;
      return out;
    }
    rectAt(A, t, _a); rectAt(B, t, _b);
    const ea = edges(_a, 0, { x0: 0, x1: 0, z0: 0, z1: 0 }), eb = edges(_b, 0, { x0: 0, x1: 0, z0: 0, z1: 0 });
    // closest points between the two tops
    const pax = clampTo((eb.x0 + eb.x1) / 2, ea.x0, ea.x1), paz = clampTo((eb.z0 + eb.z1) / 2, ea.z0, ea.z1);
    const pbx = clampTo(pax, eb.x0, eb.x1), pbz = clampTo(paz, eb.z0, eb.z1);
    const qax = clampTo(pbx, ea.x0, ea.x1), qaz = clampTo(pbz, ea.z0, ea.z1);
    const gx = pbx - qax, gz = pbz - qaz, gap = Math.hypot(gx, gz);
    const dh = topAt(B, t) - topAt(A, t);
    const touching = gap < 0.05;
    // touching and not higher: just walk on (a step up of a block needs a jump)
    if (touching && dh < 0.3) {
      edges(_b, 0.35, _c);
      const tx = clampTo(b.x, _c.x0, _c.x1), tz = clampTo(b.z, _c.z0, _c.z1);
      this.walkTo(b, tx + (tx === b.x ? 0 : 0), tz, out, false);
      // nudge right onto it
      const dx = ((_c.x0 + _c.x1) / 2 - b.x), dz = ((_c.z0 + _c.z1) / 2 - b.z), l = Math.hypot(dx, dz) || 1;
      if (Math.abs(out.mx) + Math.abs(out.mz) < 0.2) { out.mx = dx / l; out.mz = dz / l; }
      return out;
    }
    // which way B lies, and A's edge nearest it
    let ux: number, uz: number;
    if (gap > 0.01) { ux = gx / gap; uz = gz / gap; }
    else { const dx = (eb.x0 + eb.x1) / 2 - (ea.x0 + ea.x1) / 2, dz = (eb.z0 + eb.z1) / 2 - (ea.z0 + ea.z1) / 2, l = Math.hypot(dx, dz) || 1; ux = dx / l; uz = dz / l; }
    const spin = s.c.spinners.find((q) => q.plat === B.id) ?? null;
    const timed = !!(B.mv || B.blink || A.mv || spin);
    // timed hops line up on B's middle spot (a mover's rest place), not wherever it is this moment
    let ex = qax, ez = qaz;
    if (timed && B.mv) {
      const rb = { x0: B.x0, x1: B.x1, z0: B.z0, z1: B.z1 };
      edges(rb, 0, _c);
      const ea2 = edges(_a, 0, { x0: 0, x1: 0, z0: 0, z1: 0 });
      ex = clampTo((_c.x0 + _c.x1) / 2, ea2.x0, ea2.x1); ez = clampTo((_c.z0 + _c.z1) / 2, ea2.z0, ea2.z1);
      // only the lateral part changes: stay on the edge facing B
      if (Math.abs(ux) > Math.abs(uz)) ex = qax; else ez = qaz;
    }
    // across the way, keep well inside A (so a belt or a slant doesn't walk us off its side)
    {
      const ein = edges(_a, R + 0.12, { x0: 0, x1: 0, z0: 0, z1: 0 });
      if (Math.abs(ux) >= 0.7) ez = clampTo(ez, ein.z0, ein.z1);
      if (Math.abs(uz) >= 0.7) ex = clampTo(ex, ein.x0, ein.x1);
    }
    // how far past A's edge we are (negative: still inside), along the way to B
    const sPast = (b.x - ex) * ux + (b.z - ez) * uz;
    const lat = Math.abs(-(b.x - ex) * uz + (b.z - ez) * ux);
    // run-up: aim a little past the edge so we leave it at speed, and jump as the feet reach it
    const lead = touching ? -0.22 : R - 0.1;
    if (!timed) {
      const tx = ex + ux * (lead + 0.4), tz = ez + uz * (lead + 0.4);
      this.walkTo(b, tx, tz, out, false);
      // about to step off A anyway (a corner, a slant): jump now
      const ov = Math.min(b.x + b.r - ea.x0, ea.x1 - (b.x - b.r), b.z + b.r - ea.z0, ea.z1 - (b.z - b.r));
      const ready = (sPast >= lead - 0.05 && (lat < 0.45 || sPast >= lead + 0.02)) || (!touching && ov < 0.1);
      if (!ready) return out;
      if (this.lateJump > 0) { this.lateJump -= s.dt; return out; }
      out.jump = true; this.jumped = true;
      return out;
    }
    // timed: stand at the edge and wait for the moment
    const hold = A.kind === "ice" ? -0.8 : R - 0.22;
    const hx = ex + ux * hold, hz = ez + uz * hold;
    const dist = Math.hypot(hx - b.x, hz - b.z);
    if (dist > 0.22) { this.walkTo(b, hx, hz, out, true); return out; }
    // waited ages: go for it anyway (a person would)
    if (!this.ready(s, b, A, B) && !(this.waitT > 6 && !B.blink)) {
      this.waitT += s.dt;
      // hold still (on a belt, lean against it)
      this.walkTo(b, hx, hz, out, true);
      return out;
    }
    if (this.lateJump > 0) { this.lateJump -= s.dt; this.walkTo(b, hx, hz, out, true); return out; }
    // jump towards where B will be
    let T = airTime(topAt(B, t) - b.y); if (T < 0) T = 0.5;
    rectAt(B, t + T, _b);
    edges(_b, 0.4, _c);
    const lx = clampTo(b.x, _c.x0, _c.x1), lz = clampTo(b.z, _c.z0, _c.z1);
    const dx = lx - b.x, dz = lz - b.z, dl = Math.hypot(dx, dz) || 1;
    out.mx = dx / dl; out.mz = dz / dl; out.jump = true;
    this.jumped = true;
    return out;
  }
  /** in the air: steer to land inside platform P; returns false if it can't be reached (when `must`) */
  private steer(b: Body, P: Plat, t: number, sp: number, out: NavOut, must: boolean, towardX = NaN, towardZ = NaN): boolean {
    const top = topAt(P, t);
    const vy = b.vy;
    let tr: number;
    if (vy <= 0) { const v0 = -vy, h = b.y - top; tr = h < -0.02 ? -1 : (-v0 + Math.sqrt(v0 * v0 + 2 * G_DOWN * Math.max(0, h))) / G_DOWN; }
    else {
      const apexY = b.y + (vy * vy) / (2 * G_UP);
      tr = apexY < top - 0.02 ? -1 : vy / G_UP + Math.sqrt(Math.max(0, (2 * (apexY - top)) / G_DOWN));
    }
    if (tr < 0 && must) return false;
    const T = tr > 0 ? tr : 0.25;
    // it won't be there to land on (blinked out, crumbled away)
    if (must && P.blink && !blinkOn(P.blink, t + T + 0.12) && !blinkOn(P.blink, t + T + 0.3)) return false;
    if (must && P.kind === "crumble" && !P.solid) return false;
    if (must && this.simRef && barNear(this.simRef, P.id, clampTo(b.x, P.x0 - 0.2, P.x1 + 0.2), clampTo(b.z, P.z0 - 0.2, P.z1 + 0.2), t + T - 0.06, t + T + 0.1)) return false;
    rectAt(P, t + T, _b);
    edges(_b, Math.min(0.55, R + 0.12 + 0.1 * (1 - this.skill)), _c);
    // aim at the near part of P (from where we are), a little inside
    const ax = Number.isNaN(towardX) ? b.x : towardX, az = Number.isNaN(towardZ) ? b.z : towardZ;
    const lx = clampTo(ax, _c.x0, _c.x1) + this.noiseX, lz = clampTo(az, _c.z0, _c.z1) + this.noiseZ;
    const dx = lx - b.x, dz = lz - b.z, dl = Math.hypot(dx, dz);
    // reachable? (the very edge counts: our box overlapping it is enough)
    if (must) {
      edges(_b, -R + 0.05, _c);
      const ex = clampTo(b.x, _c.x0, _c.x1) - b.x, ez = clampTo(b.z, _c.z0, _c.z1) - b.z;
      if (Math.hypot(ex, ez) > sp * T + 0.05) return false;
    }
    if (dl > 0.02) {
      const want = Math.min(sp, dl / Math.max(0.06, T));
      out.mx = (dx / dl) * (want / sp); out.mz = (dz / dl) * (want / sp);
    }
    return true;
  }
  /** will a jump right now come down on B (where it will be by then), with B solid, and A still under us? */
  private ready(s: Sim, b: Body, A: Plat, B: Plat): boolean {
    const t = s.t;
    if (A.blink && !blinkOn(A.blink, t + 0.05)) return false;
    let T = airTime(topAt(B, t) - b.y);
    if (T < 0) return false;
    T = airTime(topAt(B, t + T) - b.y);
    if (T < 0) return false;
    if (B.blink && (!blinkOn(B.blink, t + T - 0.12) || !blinkOn(B.blink, t + T + 0.5))) return false;
    if (B.kind === "crumble" && !B.solid) return false;
    rectAt(B, t + T, _b);
    edges(_b, 0.25, _c);
    const lx = clampTo(b.x, _c.x0, _c.x1), lz = clampTo(b.z, _c.z0, _c.z1);
    // a spinner bar on B: don't come down where it's about to sweep
    if (barNear(s, B.id, lx, lz, t + T - 0.06, t + T + 0.14)) return false;
    // A moving under us carries us during the jump too (we leave with its speed)
    const need = Math.hypot(lx - (b.x + A.dx / s.dt * T * 0), lz - b.z);
    return need <= this.speed * 0.9 * T;
  }
  private walkTo(b: Body, x: number, z: number, out: NavOut, slow: boolean) {
    const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz);
    if (d < 0.03) return;
    const k = slow ? clamp(d / 0.55, 0.18, 1) : 1;
    out.mx = (dx / d) * k; out.mz = (dz / d) * k;
  }
}
const DIRX = [0, 1, 0, -1], DIRZ = [-1, 0, 1, 0];
export const APEX_H = APEX;
export const JV = JUMP_V, BV = BOUNCE_V;
