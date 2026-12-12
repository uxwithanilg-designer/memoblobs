// Codefall Racer — the race: you and the rival riders on the stage's track, simulated at 60 steps a second (pure
// logic, no drawing, so the balance bot can run whole stages in node).
// Every bike rides forward by itself and climbs to its top speed. Riding in another bike's light trail drafts you
// (faster, and it charges OVERCLOCK); boost pads kick you forward; data shards and near misses charge OVERCLOCK too.
// OVERCLOCK is 3 seconds of extra speed in which you smash through code blocks, pillars, drones, data mines and
// viruses and take down any rider you hit. Without it, touching any of those (or a firewall or a laser) derezzes you
// and costs a heart (a second and a bit, then you come back slower); so do holes in the road, riding off an edge with
// no rail and being taken down. Out of hearts ends the stage. Hearts float on the road to pick up (up to 5); turbo
// rings give a bigger, longer boost than the pads. Rails let you scrape along (it
// slows you). In corners the inside line is shorter and the bike drifts out. The rules of the eight race types live
// here too: the clock of the uplink gates, the rider deleted every few seconds, the shards of a heist, the rogue you
// chase, the deleting wave behind you, the duel and the Sentinel boss with its attacks and its glowing core.
import { Rng, clamp, hash, lerp } from "./core";
import { RIVAL_NAMES, type StageDef } from "./stages";
import { BUCKET, TILE_DELAY, buildTrack, curveAt, holeAt, railAt, surfaceH, widthAt, type TObj, type Track } from "./track";

export const GRAV = 24;
export const TRAIL_N = 46, TRAIL_STEP = 2.6;
export const OC_TIME = 3.0;
const CF = 0.0072;
export const MAX_HEARTS = 5;
/** how fast a bike moves across the road (m/s) and how hard it steers towards its target line */
const LAT = 20, LAT_K = 10;
export const RIVAL_COLS = ["#ff3a4a", "#b45aff", "#b8ff2e", "#ff9a2a", "#ff5ad0", "#ffe23a", "#ffffff", "#3a7aff"];

export interface Rider {
  i: number; name: string; col: string; me: boolean;
  s: number; u: number; uT: number; v: number; h: number; vh: number; air: boolean;
  top: number; pace: number;
  pad: number; oc: number; meter: number; draft: number; drafting: boolean;
  crash: number; ghost: number; out: boolean; done: boolean; place: number; finishT: number;
  bits: number; takedowns: number; crashes: number;
  scrape: number; lean: number; fell: number;
  trail: Float32Array; tn: number; th: number; lastT: number;
  // the AI
  skill: number; think: number; aggro: number; ocWait: number; noise: number; rogue: boolean;
  /** a rival in OVERCLOCK going for the player: it locks onto the lane you were in (ramU) for ramT seconds;
   * ramOk: whether this OVERCLOCK may go for the player at all (rolled once when it starts) */
  ramT: number; ramU: number; ramOk: boolean;
  /** where to come back after a crash */
  backS: number; backU: number;
}
export type REvent =
  | { t: "pad"; r: Rider }
  | { t: "bit"; o: TObj; chain: number }
  | { t: "draft"; on: boolean }
  | { t: "ocReady" }
  | { t: "oc"; r: Rider }
  | { t: "scrape"; r: Rider; side: number }
  | { t: "bump"; a: Rider; b: Rider }
  | { t: "takedown"; by: Rider; v: Rider }
  | { t: "crash"; r: Rider; why: string }
  | { t: "respawn"; r: Rider }
  | { t: "reroute"; r: Rider }
  | { t: "hurt"; left: number; why: string }
  | { t: "heart"; left: number; full: boolean; o: TObj }
  | { t: "turbo"; r: Rider; o: TObj }
  | { t: "incoming"; r: Rider; side: number }
  | { t: "blockFall"; o: TObj }
  | { t: "blockLand"; o: TObj }
  | { t: "smash"; r: Rider; o: TObj }
  | { t: "tile"; s: number; u: number }
  | { t: "jump"; r: Rider }
  | { t: "land"; r: Rider; hard: boolean }
  | { t: "ring"; o: TObj }
  | { t: "near"; o: TObj }
  | { t: "gate"; add: number; i: number }
  | { t: "deleteWarn"; sec: number }
  | { t: "delete"; r: Rider }
  | { t: "place"; from: number; to: number }
  | { t: "finish"; r: Rider; place: number }
  | { t: "final" }
  | { t: "boss"; what: "arrive" | "attack" | "vuln" | "hit" | "down" | "bounce" | "drop" | "laser" }
  | { t: "wave"; gap: number }
  | { t: "fail"; why: string }
  | { t: "win" };

export interface Boss { s: number; u: number; h: number; hp: number; max: number; phase: "away" | "arrive" | "attack" | "vuln" | "recover" | "down"; t: number; gap: number; atk: number; flash: number; dead: number }

const _hit = { s: 0, u: 0 };

export class Race {
  readonly def: StageDef;
  readonly T: Track;
  riders: Rider[] = [];
  me!: Rider;
  time = 0;
  active = false;
  over: null | "win" | "fail" = null;
  failWhy = "";
  events: REvent[] = [];
  private r: Rng;
  /** the player is driven by the bot (title screen, preview clips, the balance sweep) */
  auto = false;
  /** the player can't crash (title screen) */
  immortal = false;
  autoSkill = 1;
  /** fails in a row on this stage: the rivals ease off a little */
  assist = 0;
  private order = 0;
  private finalSent = false;
  private chain = 0; private chainT = 0;
  private placeNow = 0;
  // delete run
  delNext = 0; delEvery = 0; private delWarn = 0;
  // uplink gates
  clock = 0; gateI = 0;
  // heist
  target = 0;
  // collapse
  wave = -140; waveV = 0;
  // boss
  boss: Boss | null = null;
  private ocReadySent = false;
  /** the player's hearts (lives): every crash costs one, none left ends the stage */
  hearts = 3;

  constructor(def: StageDef, opts: { skin?: string; assist?: number; hearts?: number } = {}) {
    this.def = def;
    this.T = buildTrack(def);
    this.r = new Rng(hash(def.seed, 0x7ace));
    this.assist = opts.assist ?? 0;
    const T = this.T, d = Math.min(1.3, def.d), dk = Math.min(1, d);
    const n = def.riders;
    const names = new Rng(hash(def.n, 0x4a3e)).shuffle([...RIVAL_NAMES]);
    const cols = new Rng(hash(def.n, 0xc01)).shuffle([...RIVAL_COLS]);
    // the pack is fast: past the first stages the rivals' own pace beats yours, so you have to draft, boost and
    // OVERCLOCK to win
    // after the same stage has beaten you a few times, you start it with a spare heart
    this.hearts = clamp(Math.round(opts.hearts ?? 3) + (this.assist >= 0.6 ? 1 : 0), 1, MAX_HEARTS);
    const base = lerp(0.915, 0.975, Math.sqrt(dk)) + Math.max(0, d - 1) * 0.06 - 0.026 * Math.min(3, this.assist);
    // the grid: you start near the back (you have to come through the pack)
    const meSlot = def.type === "duel" ? 0 : def.type === "boss" ? 0 : def.type === "pursuit" ? 0 : Math.max(0, n - 1 - (dk < 0.2 ? 2 : 1));
    for (let i = 0; i < n; i++) {
      const me = i === 0;
      const slot = me ? meSlot : i <= meSlot ? i - 1 : i;
      const row = Math.floor(slot / 2), side = slot % 2 ? 1 : -1;
      const rider: Rider = {
        i, me, name: me ? "YOU" : names[i - 1], col: me ? opts.skin ?? "#2ee6ff" : cols[(i - 1) % cols.length],
        s: 62 - row * 8.5, u: n === 1 ? 0 : side * 2.2, uT: 0, v: 0, h: 0, vh: 0, air: false,
        top: def.vTop, pace: 1, pad: 0, oc: 0, meter: 0, draft: 0, drafting: false,
        crash: 0, ghost: 0, out: false, done: false, place: 0, finishT: 0, bits: 0, takedowns: 0, crashes: 0,
        scrape: 0, lean: 0, fell: 0,
        trail: new Float32Array(TRAIL_N * 3), tn: 0, th: 0, lastT: -99,
        skill: me ? 1 : lerp(0.8, 0.98, dk) * this.r.range(0.95, 1.03), think: this.r.next() * 0.1, aggro: lerp(0.1, 0.9, dk) * this.r.range(0.6, 1.2), ocWait: this.r.range(0.5, 4), noise: 0, rogue: false, ramT: 0, ramU: 0, ramOk: false,
        backS: 0, backU: 0,
      };
      rider.uT = rider.u;
      if (!me) {
        const spread = n > 2 ? (i / (n - 1) - 0.5) * 0.065 : 0;
        rider.pace = base + spread;
      }
      this.riders.push(rider);
    }
    this.me = this.riders[0];
    if (def.type === "duel") { const rv = this.riders[1]; rv.name = def.rival; rv.pace = lerp(0.955, 1.0, Math.sqrt(dk)) + Math.max(0, d - 1) * 0.05 - 0.022 * Math.min(3, this.assist); rv.skill = lerp(0.88, 0.99, dk); }
    if (def.type === "pursuit") {
      const rv = this.riders[1]; rv.name = def.rival; rv.rogue = true; rv.s = 62 + lerp(80, 120, dk); rv.u = 0; rv.uT = 0;
      rv.pace = lerp(0.93, 0.985, dk) + Math.max(0, d - 1) * 0.03 - 0.02 * Math.min(3, this.assist); rv.skill = 0.99; rv.col = "#ff2e5a";
      // the other two riders are traffic in this chase: they race, but don't hunt you
      for (const o of this.riders) if (!o.me && !o.rogue) o.aggro = Math.min(o.aggro, 0.2);
    }
    // the clock, the deletes, the shards, the wave, the boss
    const est = (T.finish - 60) / (def.vTop * 0.93) + 6;
    if (def.type === "gates") { this.clock = (T.gates[0] - 60) / (def.vTop * lerp(0.74, 0.88, dk)) + 7; }
    if (def.type === "delete") { this.delEvery = (est * 0.86) / Math.max(1, n - 3); this.delNext = this.delEvery + 5; }
    if (def.type === "heist") this.target = Math.max(10, Math.round(T.bits * lerp(0.4, 0.56, dk)));
    if (def.type === "collapse") this.wave = -150;
    if (def.type === "boss") this.boss = { s: 300, u: 0, h: 30, hp: def.bossHp, max: def.bossHp, phase: "away", t: 0, gap: 60, atk: 2, flash: 0, dead: 0 };
  }

  // ---------------------------------------------------------------- input
  /** OVERCLOCK (when the meter is full) */
  overclock(): boolean {
    const m = this.me;
    if (m.meter < 1 || m.oc > 0 || m.crash > 0 || m.done || !this.active) return false;
    m.oc = OC_TIME; m.meter = 0; this.ocReadySent = false;
    this.events.push({ t: "oc", r: m });
    return true;
  }
  get place() { return this.placeNow; }
  /** where a rider's light trail was at road position s (NaN if it doesn't reach there) */
  trailU(R: Rider, s: number): number {
    const n = R.tn; if (n < 2) return NaN;
    const buf = R.trail;
    let prevS = NaN, prevU = 0;
    for (let k = 0; k < n; k++) {
      const j = ((R.th - 1 - k) % TRAIL_N + TRAIL_N) % TRAIL_N;
      const ts = buf[j * 3], tu = buf[j * 3 + 1];
      if (ts <= s) { if (prevS !== prevS) return NaN; const f = (s - ts) / Math.max(0.01, prevS - ts); return tu + (prevU - tu) * f; }
      prevS = ts; prevU = tu;
    }
    return NaN;
  }

  // ---------------------------------------------------------------- the step
  step(dt: number) {
    if (!this.active) return;
    this.time += dt;
    const T = this.T, d = this.def;
    // blocks fall as riders come near; tiles drop
    this.world(dt);
    for (const R of this.riders) this.ride(R, dt);
    this.contacts();
    this.rules(dt);
    // the player's place
    if (!this.over) {
      let p = 1;
      const m = this.me;
      for (const R of this.riders) if (R !== m && !R.out && (R.done ? !m.done || R.finishT < m.finishT : !m.done && R.s > m.s)) p++;
      if (this.placeNow && p !== this.placeNow) this.events.push({ t: "place", from: this.placeNow, to: p });
      this.placeNow = p;
      if (!this.finalSent && m.s > T.finish - 480) { this.finalSent = true; this.events.push({ t: "final" }); }
    }
    if (this.chainT > 0) { this.chainT -= dt; if (this.chainT <= 0) this.chain = 0; }
    if (!this.ocReadySent && this.me.meter >= 1 && this.me.oc <= 0) { this.ocReadySent = true; this.events.push({ t: "ocReady" }); }
    void d;
  }

  private world(dt: number) {
    const T = this.T;
    let lead = -1e9;
    for (const R of this.riders) if (!R.out && R.crash <= 0) lead = Math.max(lead, R.s);
    const lo = Math.floor((this.me.s - 40) / BUCKET), hi = Math.floor((lead + 300) / BUCKET);
    // falling blocks and dropping tiles trigger a set time before a bike gets there, so a boosted bike sets them off
    // from further away (the same warning at any speed)
    const vTop = this.def.vTop;
    const reach = (s: number, d: number) => { for (const R of this.riders) if (!R.out && R.crash <= 0 && R.s > s - d * Math.max(1, R.v / vTop)) return true; return false; };
    for (let b = Math.max(0, lo); b <= hi && b < T.buckets.length; b++) {
      for (const i of T.buckets[b]) {
        const o = T.objs[i];
        if (o.k !== "block" || !o.alive) continue;
        if (o.t < 0) { if (reach(o.s, o.a)) { o.t = 0; this.events.push({ t: "blockFall", o }); } }
        else if (o.t < o.b) { o.t += dt; if (o.t >= o.b) this.events.push({ t: "blockLand", o }); }
      }
    }
    for (let b = Math.max(0, lo); b <= hi && b < T.hb.length; b++) {
      for (const i of T.hb[b]) {
        const h = T.holes[i];
        if (h.kind !== "tile") continue;
        if (h.t < 0) { if (reach(h.s0, h.trig)) { h.t = 0; this.events.push({ t: "tile", s: (h.s0 + h.s1) / 2, u: (h.u0 + h.u1) / 2 }); } }
        else if (h.t < 5) h.t += dt;
      }
    }
  }

  private ride(R: Rider, dt: number) {
    const T = this.T, def = this.def;
    if (R.out) return;
    if (R.crash > 0) {
      R.crash -= dt;
      if (R.crash <= 0) this.respawn(R);
      return;
    }
    if (R.ghost > 0) R.ghost -= dt;
    if (R.ramT > 0) { R.ramT -= dt; if (R.oc <= 0) R.ramT = 0; }
    if (R.pad > 0) R.pad -= dt;
    if (R.oc > 0) R.oc -= dt;
    if (R.scrape > 0) R.scrape -= dt;
    // the AI (and the bot driving you)
    if (!R.me || this.auto) this.drive(R, dt);
    // speed
    let pace = R.me ? 1 : R.pace;
    if (!R.me && !R.rogue && def.type !== "duel") {
      const gap = R.s - this.me.s;
      // the pack stays close: a rider dropped far behind hunts you down, one far ahead only eases off a little
      if (gap > 160) pace -= 0.03 * Math.min(1, (gap - 160) / 200);
      else if (gap < -70) pace += 0.07 * Math.min(1, (-gap - 70) / 140);
    }
    if (R.rogue) {
      const gap = R.s - this.me.s;
      // far ahead (after you crashed) it eases off, so the chase is never lost in one mistake
      if (gap > 110) pace -= 0.09 * Math.min(1, (gap - 110) / 110);
      // passed it without the hit? it slipstreams back past you for another try
      else if (gap < -4) pace += 0.07 * Math.min(1, (-gap - 4) / 30);
      // the rogue bursts away when you get close (then needs a while to recharge) — but not once you're in OVERCLOCK:
      // then it's locked on and can only try to hold its line
      R.ocWait -= dt;
      if (gap > 4 && gap < 30 && R.ocWait <= 0 && R.pad <= 0 && this.me.oc <= 0) { R.pad = 1.4; R.ocWait = lerp(13, 9.5, Math.min(1, def.d)); this.events.push({ t: "pad", r: R }); }
    }
    if (R.done) pace *= 0.82;
    // a turbo ring sets pad above 1.3 s: a bigger kick while it lasts, then the usual pad boost fades out
    // boosts stack, but only up to +50% (OVERCLOCK on a turbo ring is not twice as fast)
    const boost = Math.min(0.5, (R.pad > 1.3 ? 0.46 : R.pad > 0 ? 0.3 * Math.min(1, R.pad / 0.5) : 0) + (R.oc > 0 ? 0.38 : 0) + 0.075 * R.draft);
    const vt = R.top * pace * (1 + boost);
    if (R.v < vt) R.v = Math.min(vt, R.v + (9 + (vt - R.v) * 0.55) * dt);
    else R.v = Math.max(vt, R.v - (R.v - vt) * 1.1 * dt);
    // steering: towards the target line; corners push you out
    const k = curveAt(T, R.s);
    if (R.me && !this.auto && !R.done) R.uT -= k * R.v * R.v * CF * dt;
    const W = widthAt(T, R.s), lim = W - 0.42;
    R.uT = clamp(R.uT, -W - 1.5, W + 1.5);
    const du = clamp((R.uT - R.u) * LAT_K, -LAT, LAT);
    R.u += du * dt;
    R.lean += (clamp(-du / LAT, -1, 1) * 0.55 - R.lean) * Math.min(1, dt * 8);
    // along the road (the inside line is shorter)
    const pf = clamp(1 / (1 - k * R.u), 0.86, 1.16);
    const s0 = R.s;
    R.s += R.v * pf * dt;
    // height: ramps and jumps
    const sf = surfaceH(T, R.s);
    if (R.air) {
      R.vh -= GRAV * dt; R.h += R.vh * dt;
      if (R.h <= sf.h) {
        R.h = sf.h; R.air = false;
        const hard = R.vh < -9;
        R.vh = 0;
        if (R.me || Math.abs(R.s - this.me.s) < 60) this.events.push({ t: "land", r: R, hard });
      }
    } else {
      const prev = surfaceH(T, s0);
      if (prev.ramp && !sf.ramp) {
        // off the lip of a ramp
        R.air = true; R.vh = Math.min(10.5, R.v * (prev.ramp.h / (prev.ramp.s1 - prev.ramp.s0)) * 1.1); R.h = prev.h;
        if (R.me || Math.abs(R.s - this.me.s) < 60) this.events.push({ t: "jump", r: R });
      } else R.h = sf.h;
      if (sf.ramp) R.v = Math.max(R.v, R.top * 0.93);
    }
    // the edges: rails or the drop
    if (Math.abs(R.u) > lim) {
      const side = Math.sign(R.u);
      if (railAt(T, R.s, side)) {
        R.u = side * lim; if (side * R.uT > lim) R.uT = side * (lim - 0.15);
        if (!R.air) { R.v *= 1 - 0.55 * dt; if (R.scrape <= 0) { R.scrape = 0.25; if (R.me) this.events.push({ t: "scrape", r: R, side }); } }
      } else if (!R.air && R.ghost < 0.7 && Math.abs(R.u) > W + 0.3) { this.crash(R, "Off the edge!", true); return; }
    }
    // holes
    if (!R.air && R.ghost < 0.7 && holeAt(T, R.s, R.u, -0.3)) { this.crash(R, "Into the glitch!", true); return; }
    // objects
    this.objects(R, s0, dt);
    if (R.crash > 0) return;
    // draft: riding in another bike's trail
    let df = false;
    if (!R.air) for (const O of this.riders) {
      if (O === R || O.out || O.crash > 0) continue;
      const g = O.s - R.s;
      if (g < 1.5 || g > 36) continue;
      const tu = this.trailU(O, R.s);
      if (tu === tu && Math.abs(tu - R.u) < 0.85) { df = true; break; }
    }
    if (df !== R.drafting) { R.drafting = df; if (R.me) this.events.push({ t: "draft", on: df }); }
    R.draft += ((df ? 1 : 0) - R.draft) * Math.min(1, dt * 3);
    if (df) R.meter = Math.min(1, R.meter + 0.085 * dt);
    if (!R.me) R.meter = Math.min(1, R.meter + (0.025 + 0.025 * Math.min(1, this.def.d)) * dt);
    // the trail
    if (R.s - R.lastT >= TRAIL_STEP) {
      R.lastT = R.s;
      const j = R.th * 3; R.trail[j] = R.s; R.trail[j + 1] = R.u; R.trail[j + 2] = R.h;
      R.th = (R.th + 1) % TRAIL_N; R.tn = Math.min(TRAIL_N, R.tn + 1);
    }
    // the finish
    if (!R.done && R.s >= T.finish) this.finish(R);
  }

  private objects(R: Rider, s0: number, dt: number) {
    const T = this.T;
    const b0 = Math.floor((Math.min(s0, R.s) - 4) / BUCKET), b1 = Math.floor((R.s + 4) / BUCKET);
    const smash = R.oc > 0, ghost = R.ghost > 0 || (R.me && this.immortal);
    for (let b = Math.max(0, b0); b <= b1 && b < T.buckets.length; b++) {
      for (const i of T.buckets[b]) {
        const o = T.objs[i];
        if (!o.alive) continue;
        // crossed this frame (or overlapping)
        // thin barriers (firewalls, laser fences) only count on the frame you cross them: once through the gap you
        // are through, even if you steer away at once
        const near = o.k === "wall" || o.k === "laser" ? s0 < o.s && R.s >= o.s : R.s + 0.9 >= o.s - o.l && s0 - 0.9 <= o.s + o.l;
        if (!near) continue;
        switch (o.k) {
          case "bit":
            if (R.me && Math.abs(R.u - o.u) < 1.15 && R.h < 2.6) {
              o.alive = false; R.bits++; this.chain++; this.chainT = 1.2;
              R.meter = Math.min(1, R.meter + (this.def.type === "boss" ? 0.07 : 0.011));
              this.events.push({ t: "bit", o, chain: this.chain });
            }
            break;
          case "pad":
            if (!R.air && Math.abs(R.u - o.u) < o.w + 0.3 && R.pad < 0.9) {
              R.pad = 1.25; if (this.def.type === "boss" && R.me) R.meter = Math.min(1, R.meter + 0.34); else R.meter = Math.min(1, R.meter + 0.03);
              if (R.me || Math.abs(R.s - this.me.s) < 40) this.events.push({ t: "pad", r: R });
            }
            break;
          case "boost":
            // a turbo ring: fly through it
            if (Math.abs(R.u - o.u) < o.w && R.h < 3.6 && R.pad < 2) {
              R.pad = 2.4; if (R.me) R.meter = Math.min(1, R.meter + 0.08);
              if (R.me || Math.abs(R.s - this.me.s) < 50) this.events.push({ t: "turbo", r: R, o });
            }
            break;
          case "heart":
            if (R.me && Math.abs(R.u - o.u) < 1.3 && R.h < 2.8) {
              o.alive = false;
              const full = this.hearts >= MAX_HEARTS;
              if (full) R.meter = Math.min(1, R.meter + 0.3); else this.hearts++;
              this.events.push({ t: "heart", left: this.hearts, full, o });
            }
            break;
          case "ring": if (R.me && o.c % 3 === 0) { R.meter = Math.min(1, R.meter + 0.012); this.events.push({ t: "ring", o }); } break;
          case "gate":
            if (R.me && this.def.type === "gates" && o.s > (T.gates[this.gateI - 1] ?? 0) && o.s <= R.s) {
              const next = T.gates[this.gateI + 1] ?? T.finish, sp = next - o.s, dk = Math.min(1, this.def.d);
              const add = sp / (this.def.vTop * lerp(0.76, 0.9, dk)) + (this.assist ? 1.5 * Math.min(3, this.assist) : 0);
              this.clock += add; this.gateI++;
              o.alive = false;
              this.events.push({ t: "gate", add, i: this.gateI });
            }
            break;
          case "block": case "pillar": case "drone": case "wall": case "laser": case "mine": case "virus": {
            if (ghost || R.done) break;
            if (!this.blocking(o, R, _hit)) {
              // a near miss charges OVERCLOCK
              if (R.me && o.k !== "wall" && o.k !== "laser" && o.s <= R.s && o.s > s0 && Math.abs(R.u - _hit.u) < o.w + 1.4) { R.meter = Math.min(1, R.meter + 0.04); this.events.push({ t: "near", o }); }
              break;
            }
            if (smash && o.k !== "wall" && o.k !== "laser") { o.alive = false; if (R.me || Math.abs(R.s - this.me.s) < 50) this.events.push({ t: "smash", r: R, o }); break; }
            this.crash(R, o.k === "wall" ? "Firewall!" : o.k === "laser" ? "Laser fence!" : o.k === "block" ? "Code block!" : o.k === "drone" ? "Drone hit!" : o.k === "mine" ? "Data mine!" : o.k === "virus" ? "Virus hit!" : "Data pillar!", false);
            return;
          }
        }
      }
    }
    void dt;
  }

  /** does object o block rider R right now? (out.u: the object's lateral position) */
  blocking(o: TObj, R: Rider, out: { s: number; u: number }): boolean {
    const t = this.time;
    out.s = o.s; out.u = o.u;
    const ru = R.u, rh = R.h;
    switch (o.k) {
      case "block": if (o.t < o.b - 0.12) return false; return Math.abs(ru - o.u) < o.w + 0.42 && rh < o.w * 2 + 0.2;
      case "pillar": return Math.abs(ru - o.u) < o.w + 0.4 && rh < 3;
      case "drone": { const u = droneU(o, t); out.u = u; return Math.abs(ru - u) < o.w + 0.4 && rh < 2.2; }
      case "mine": return Math.abs(ru - o.u) < o.w + 0.38 && rh < 1.3;
      case "virus": { const u = droneU(o, t); out.u = u; return Math.abs(ru - u) < o.w + 0.38 && rh < 2.4; }
      case "wall": { if (rh > 2.6) return false; for (const g of o.gaps!) { const c = gapC(g, t); if (Math.abs(ru - c) < g.hw - 0.3) return false; } return true; }
      case "laser": { if (rh > 1.6) return false; const side = laserSide(o, t); if (side === 2) return false; if (side === 0) return true; out.u = side * o.w * 0.5; return side < 0 ? ru < 0.15 : ru > -0.15; }
    }
    return false;
  }

  private crash(R: Rider, why: string, fell: boolean) {
    if (R.crash > 0 || R.out) return;
    if (R.me && this.immortal) { R.u = 0; R.uT = 0; return; }
    R.crash = fell ? 1.35 : 1.15; R.crashes++; R.fell = fell ? 1 : 0;
    R.oc = 0; R.pad = 0; R.draft = 0; R.drafting = false; R.air = false; R.vh = 0;
    R.tn = 0; R.th = 0; R.lastT = -99;
    // where to come back: past a gap you fell into, else the nearest clear spot here or a little ahead
    const hole = fell ? holeAt(this.T, R.s, R.u, 0.2) : null;
    const from = hole && hole.kind === "gap" ? hole.s1 + 4 : R.s;
    const spot = this.safeSpot(from);
    R.backS = spot.s; R.backU = spot.u;
    this.events.push({ t: "crash", r: R, why });
    if (R.me && !this.over) {
      this.hearts = Math.max(0, this.hearts - 1);
      this.events.push({ t: "hurt", left: this.hearts, why });
      if (this.hearts <= 0) this.fail(`Out of hearts! (${why.replace(/!$/, "")})`);
    }
  }
  private respawn(R: Rider) {
    R.s = Math.max(R.s, R.backS); R.u = R.backU; R.uT = R.backU; R.h = 0; R.air = false;
    R.v = R.top * 0.6; R.ghost = 1.7; R.crash = 0;
    if (this.boss && R.me && this.boss.phase === "vuln") { this.boss.phase = "recover"; this.boss.t = 0; }
    this.events.push({ t: "respawn", r: R });
  }
  /** the nearest clear place to put a bike back on the road, at s or up to 60 m ahead */
  safeSpot(s: number): { s: number; u: number } {
    let best = { s, u: 0 }, bestC = 1e9;
    for (let q = s; q <= s + 60; q += 4) {
      const r = this.laneAt(q, 14);
      const c = r.c + (q - s) * 0.4;
      if (c < bestC) { bestC = c; best = { s: q, u: r.u }; }
      if (r.c < 1) break;
    }
    return best;
  }
  /** the best lane at s: no hole within `ahead` metres, no obstacle near */
  laneAt(s: number, ahead = 14): { u: number; c: number } {
    const T = this.T, W = widthAt(T, s) - 1.0;
    let best = 0, bestC = 1e9;
    for (let u = -W; u <= W + 0.01; u += 0.5) {
      let c = Math.abs(u) * 0.05;
      for (let q = s - 2; q < s + ahead; q += 2) if (holeAt(T, q, u, 0.9) || T.holes.some((h) => h.kind === "tile" && q >= h.s0 && q <= h.s1 && u >= h.u0 - 0.9 && u <= h.u1 + 0.9)) c += 50;
      if (Math.abs(u) > widthAt(T, s) - 1.2) c += 20;
      const b0 = Math.floor((s - 6) / BUCKET), b1 = Math.floor((s + 26) / BUCKET);
      for (let b = Math.max(0, b0); b <= b1 && b < T.buckets.length; b++) for (const i of T.buckets[b]) {
        const o = T.objs[i];
        if (!o.alive || o.s < s - 6 || o.s > s + 26) continue;
        if ((o.k === "block" || o.k === "pillar" || o.k === "mine") && Math.abs(o.u - u) < o.w + 1.2) c += 40;
        if (o.k === "virus") c += 6;
        if (o.k === "drone" || o.k === "laser" || o.k === "wall") c += 3;
      }
      if (c < bestC) { bestC = c; best = u; }
    }
    return { u: best, c: bestC };
  }
  safeU(s: number): number { return this.laneAt(s).u; }

  private contacts() {
    const rs = this.riders;
    for (let a = 0; a < rs.length; a++) {
      const A = rs[a];
      if (A.out || A.crash > 0 || A.ghost > 0) continue;
      for (let b = a + 1; b < rs.length; b++) {
        const B = rs[b];
        if (B.out || B.crash > 0 || B.ghost > 0) continue;
        // ramming the rogue in OVERCLOCK has a slightly bigger reach (the hit you've been chasing all race)
        const ram = (A.rogue && B.me && B.oc > 0) || (B.rogue && A.me && A.oc > 0);
        if (Math.abs(A.s - B.s) > (ram ? 2.6 : 1.8) || Math.abs(A.u - B.u) > (ram ? 1.6 : 0.95) || Math.abs(A.h - B.h) > 1.4) continue;
        const aOc = A.oc > 0, bOc = B.oc > 0;
        // a rival only takes the player down with a warned, locked-on ram; any other OVERCLOCK contact is a bump
        const fair = !((aOc && B.me && !A.me && A.ramT <= 0) || (bOc && A.me && !B.me && B.ramT <= 0));
        if (aOc !== bOc && fair) {
          const by = aOc ? A : B, v = aOc ? B : A;
          if (v.me && this.immortal) continue;
          by.takedowns++; by.meter = Math.min(1, by.meter + 0.25);
          this.events.push({ t: "takedown", by, v });
          this.crash(v, `Taken down by ${by.name}!`, false);
          if (v.rogue && by.me) this.win();
          continue;
        }
        // a bump: pushed apart, the one behind loses a little speed
        const sg = A.u >= B.u ? 1 : -1;
        A.u += sg * 0.35; A.uT = A.u + sg * 0.6; B.u -= sg * 0.35; B.uT = B.u - sg * 0.6;
        const back = A.s < B.s ? A : B; back.v *= 0.95;
        if (A.me || B.me) this.events.push({ t: "bump", a: A, b: B });
      }
    }
    // the Sentinel's core
    const bo = this.boss, m = this.me;
    if (bo && bo.phase === "vuln" && m.crash <= 0 && Math.abs(bo.s - m.s) < 3.2 && Math.abs(bo.u - m.u) < 2.3) {
      if (m.oc > 0) {
        bo.hp--; bo.flash = 1; bo.phase = bo.hp <= 0 ? "down" : "recover"; bo.t = 0;
        this.events.push({ t: "boss", what: bo.hp <= 0 ? "down" : "hit" });
      } else {
        m.v *= 0.72; m.u += m.u > bo.u ? 1.5 : -1.5; m.uT = m.u; bo.phase = "recover"; bo.t = 0;
        this.events.push({ t: "boss", what: "bounce" });
      }
    }
  }

  private finish(R: Rider) {
    R.done = true; R.place = ++this.order; R.finishT = this.time;
    this.events.push({ t: "finish", r: R, place: R.place });
    const d = this.def;
    if (this.over) return;
    if (R.me) {
      if (d.type === "sprint" && R.place > d.goal) return this.fail(`You finished P${R.place}. You need the top ${d.goal}.`);
      if (d.type === "duel" && R.place > 1) return this.fail(`${d.rival} won the duel`);
      if (d.type === "heist" && R.bits < this.target) return this.fail(`${R.bits}/${this.target} shards. Not enough data!`);
      if (d.type === "pursuit") return this.fail(`${d.rival} got away`);
      if (d.type === "boss" && this.boss && this.boss.hp > 0) return this.fail(`${d.bossName} escaped`);
      return this.win();
    }
    if (d.type === "sprint" && this.order >= d.goal && !this.me.done) return this.fail(`${d.goal === 1 ? `${R.name} won` : `The top ${d.goal} have finished`}. Ride again!`);
    if (d.type === "duel") return this.fail(`${R.name} crossed the line first`);
    if (d.type === "pursuit" && R.rogue) return this.fail(`${R.name} reached the exit`);
  }
  private win() { if (this.over) return; this.over = "win"; this.events.push({ t: "win" }); }
  private fail(why: string) { if (this.over) return; this.over = "fail"; this.failWhy = why; this.events.push({ t: "fail", why }); }

  private rules(dt: number) {
    const d = this.def, m = this.me, T = this.T;
    if (this.over) { if (this.boss) this.bossStep(dt); return; }
    // pursuit: if the rogue ends up well behind you (it crashed, or you flew past), it reroutes — glitches back onto
    // the road ahead of you, so the chase is always on
    if (d.type === "pursuit") {
      const rv = this.riders[1];
      if (!rv.out && !rv.done && rv.crash <= 0 && rv.s < m.s - 45 && m.s < T.finish - 400) {
        rv.s = m.s + 80; rv.u = 0; rv.uT = 0; rv.h = 0; rv.vh = 0; rv.air = false; rv.v = Math.max(rv.v, m.v * 0.92); rv.ghost = 1.2; rv.tn = 0; rv.th = 0; rv.lastT = -99;
        this.events.push({ t: "reroute", r: rv });
      }
    }
    switch (d.type) {
      case "gates":
        if (m.done) break;
        this.clock -= dt;
        if (this.clock <= 0) { this.clock = 0; this.fail("Out of time!"); }
        break;
      case "delete": {
        const alive = this.riders.filter((R) => !R.out && !R.done);
        if (alive.length <= 3 && !alive.includes(m)) break;
        if (this.riders.filter((R) => !R.out).length <= 3) break;
        const left = this.delNext - this.time;
        const sec = Math.ceil(left);
        if (left > 0 && left <= 3 && sec !== this.delWarn) { this.delWarn = sec; this.events.push({ t: "deleteWarn", sec }); }
        if (left <= 0) {
          this.delNext += this.delEvery; this.delWarn = 0;
          let last: Rider | null = null;
          for (const R of this.riders) if (!R.out && !R.done && (!last || R.s < last.s)) last = R;
          if (last) {
            last.out = true; last.crash = 0;
            this.events.push({ t: "delete", r: last });
            if (last.me) this.fail("You were last. DELETED!");
          }
        }
        break;
      }
      case "collapse": {
        const p = clamp(m.s / T.finish, 0, 1), dk = Math.min(1, d.d);
        let v = d.vTop * (0.86 + 0.12 * p + Math.max(0, d.d - 1) * 0.1);
        const gap = m.s - this.wave;
        if (gap > lerp(250, 160, dk)) v = d.vTop * 1.25;
        if (this.assist) v -= d.vTop * 0.02 * Math.min(3, this.assist);
        this.waveV = v;
        this.wave += v * dt;
        for (const R of this.riders) if (!R.out && !R.done && R.s < this.wave) {
          R.out = true; this.events.push({ t: "delete", r: R });
          if (R.me) this.fail("The collapse caught you!");
        }
        break;
      }
    }
    if (this.boss) this.bossStep(dt);
  }

  private bossStep(dt: number) {
    const bo = this.boss!, m = this.me, d = this.def, T = this.T, dk = Math.min(1, d.d);
    bo.t += dt; bo.flash = Math.max(0, bo.flash - dt * 2);
    /** keep about `gap` metres ahead of you */
    const keep = (gap: number, k: number) => { const cur = bo.s - m.s; const v = Math.max(m.v, d.vTop * 0.8) + (gap - cur) * k; bo.s = Math.min(T.finish - 20, bo.s + Math.max(0, v) * dt); };
    switch (bo.phase) {
      case "away": bo.s = m.s + 200; if (this.time > 4) { bo.phase = "arrive"; bo.t = 0; bo.s = m.s + 90; this.events.push({ t: "boss", what: "arrive" }); } break;
      case "arrive": keep(44, 1.2); bo.h += (6 - bo.h) * Math.min(1, dt * 1.5); if (bo.t > 3) { bo.phase = "attack"; bo.t = 0; bo.atk = 1; this.events.push({ t: "boss", what: "attack" }); } break;
      case "attack": {
        keep(lerp(46, 40, dk), 1.2); bo.h += (6 + Math.sin(this.time * 1.7) * 1.2 - bo.h) * Math.min(1, dt * 2);
        bo.u += (Math.sin(this.time * 0.6) * (widthAt(T, bo.s) - 2) - bo.u) * Math.min(1, dt * 1.5);
        bo.atk -= dt;
        if (bo.atk <= 0 && m.crash <= 0) {
          bo.atk = lerp(1.7, 1.05, dk) * (1 + 0.15 * Math.min(3, this.assist));
          this.attack();
        }
        if (bo.t > lerp(9, 7, dk)) {
          bo.phase = "vuln"; bo.t = 0;
          // charge pads just ahead so OVERCLOCK is ready for the core
          const s = m.s + Math.max(m.v, 30) * 1.4;
          for (const u of [-2.2, 2.2]) this.spawn("pad", s, u, 1.35, 4, {});
          this.events.push({ t: "boss", what: "vuln" });
        }
        break;
      }
      case "vuln":
        // it slows down and drops low: catch it
        bo.s = Math.min(T.finish - 20, bo.s + d.vTop * 0.7 * dt);
        bo.h += (1.4 - bo.h) * Math.min(1, dt * 2);
        bo.u += (clamp(m.u, -widthAt(T, bo.s) + 2, widthAt(T, bo.s) - 2) * 0.7 - bo.u) * Math.min(1, dt * 0.9);
        if (bo.t > lerp(7, 5.5, dk) + Math.min(3, this.assist) * 0.6 || bo.s < m.s - 8) { bo.phase = "recover"; bo.t = 0; }
        break;
      case "recover": keep(60, 0.9); bo.h += (6 - bo.h) * Math.min(1, dt * 2); if (bo.t > 2.4) { bo.phase = "attack"; bo.t = 0; bo.atk = 1.2; this.events.push({ t: "boss", what: "attack" }); } break;
      case "down": bo.dead += dt; bo.h -= dt * 6; bo.s += m.v * dt * 0.6; break;
    }
  }
  /** the Sentinel drops a code block near you, or throws a laser fence ahead */
  private attack() {
    const m = this.me, T = this.T, dk = Math.min(1, this.def.d);
    const W = widthAt(T, m.s + m.v * 2) - 1.0;
    if (dk > 0.3 && this.r.chance(0.3)) {
      const s = m.s + m.v * 2.3;
      this.spawn("laser", s, 0, W + 1, 0.25, { a: 2.4, b: 1, c: this.r.chance(0.5) ? 1 : -1, ph: this.r.next() });
      this.events.push({ t: "boss", what: "laser" });
    } else {
      const s = m.s + m.v * lerp(1.95, 1.65, dk), aim = this.r.chance(lerp(0.3, 0.6, dk)) ? m.u : this.r.range(-W, W);
      const o = this.spawn("block", s, clamp(aim, -W + 0.6, W - 0.6), 1.05, 1.05, { a: 9999, b: 0.85 });
      o.t = 0;
      this.events.push({ t: "boss", what: "drop" }); this.events.push({ t: "blockFall", o });
    }
  }
  private spawn(k: TObj["k"], s: number, u: number, w: number, l: number, extra: Partial<TObj>): TObj {
    const T = this.T;
    const o: TObj = { id: T.objs.length, k, s, u, w, l, a: 0, b: 0, c: 0, ph: 0, alive: true, t: -1, ...extra };
    T.objs.push(o);
    const b0 = Math.max(0, Math.floor((s - l - 2) / BUCKET)), b1 = Math.min(T.buckets.length - 1, Math.floor((s + l + 2) / BUCKET));
    for (let b = b0; b <= b1; b++) T.buckets[b].push(o.id);
    return o;
  }

  // ---------------------------------------------------------------- the AI
  private drive(R: Rider, dt: number) {
    const T = this.T, m = this.me;
    if (R.done) { R.uT += (0 - R.uT) * Math.min(1, dt * 0.5); return; }
    R.think -= dt;
    // OVERCLOCK
    if (R.meter >= 1 && R.oc <= 0 && !R.rogue) {
      R.ocWait -= dt;
      let go = R.ocWait <= 0;
      if (R.me) {
        const bo = this.boss;
        go = bo ? bo.phase === "vuln" && bo.s - R.s < 34 && bo.s - R.s > 4 : this.def.type === "pursuit" ? this.riders[1].s - R.s < 48 && this.riders[1].s - R.s > 2 && !this.riders[1].out && this.riders[1].crash <= 0 : true;
      } else if (this.def.d < 0.3 && Math.abs(m.s - R.s) < 30) go = false;
      if (go) {
        R.oc = OC_TIME; R.meter = 0; R.ocWait = this.r.range(1, 5);
        R.ramOk = !R.me && this.r.next() < R.aggro * 0.6;
        if (R.me) { this.ocReadySent = false; this.events.push({ t: "oc", r: R }); }
        else if (Math.abs(R.s - m.s) < 80) this.events.push({ t: "oc", r: R });
      }
    }
    // a rival in OVERCLOCK can go for you: it locks onto the lane you are in now and comes through it (you get a
    // warning and can steer out of the way); one at a time, and not in the first stages
    if (!R.me && R.oc > 0.8 && R.ramOk && R.ramT <= 0 && !m.out && m.crash <= 0 && m.ghost <= 0 && !this.immortal && this.def.d >= 0.3 && R.aggro > 0.35 && m.oc <= 0) {
      const g = m.s - R.s;
      // far enough back that you get at least half a second of warning
      if (g > Math.max(14, (R.v - m.v) * 0.55 + 6) && g < 44 && Math.abs(m.u - R.u) < 4 && !this.riders.some((q) => q.ramT > 0)) {
        R.ramOk = false;
        R.ramT = Math.min(R.oc, 1.4); R.ramU = m.u;
        this.events.push({ t: "incoming", r: R, side: Math.sign(R.u - m.u) || 1 });
      }
    }
    if (R.think > 0) return;
    const skill = R.me ? this.autoSkill : R.skill;
    // the player's bot (QA sweeps) with skill < 1 re-plans slower, like a person's reaction time
    R.think = R.me ? lerp(0.3, 0.05, skill) : lerp(0.2, 0.08, skill);
    const W = widthAt(T, R.s), lim = W - 0.75;
    const look = R.v * lerp(0.9, 1.5, skill) + 12;
    let best = R.u, bestC = 1e9;
    const k = curveAt(T, R.s + 20);
    const bo = this.boss;
    let holdBest = false;
    for (let cu = -lim; cu <= lim + 0.01; cu += 0.7) {
      let c = Math.abs(cu - R.u) * 0.25;
      c -= k * cu * 260 * (R.me ? 1 : 0.6);
      let hc = this.laneCost(R, cu, look), held = false;
      // the bot can also wait a moment before it moves over (stay in the safe lane, then switch)
      if (R.me && Math.abs(cu - R.u) > 0.5) { const h2 = this.laneCost(R, cu, look, 0.22); if (h2 < hc - 1) { hc = h2; held = true; } }
      c += hc;
      // drafting: get into someone's trail
      for (const O of this.riders) {
        if (O === R || O.out || O.crash > 0) continue;
        const g = O.s - R.s;
        if (g > 3 && g < 40) { const tu = this.trailU(O, R.s + 2); if (tu === tu && Math.abs(tu - cu) < 0.6) c -= 4; }
        if (g > -2 && g < 14 && Math.abs(O.u - cu) < 1.3) {
          // in OVERCLOCK, ride into other rivals (not the player: that's the locked ram below)
          if (R.oc > 0 && !O.me && O.oc <= 0) c -= 8 * (R.me ? 1 : R.aggro);
          else if (O.oc > 0 && !R.rogue) c += 30; else c += 5;
        }
        // a rival in OVERCLOCK (not locked on) steers round the player instead of ploughing through
        if (!R.me && O.me && R.oc > 0 && R.ramT <= 0 && g > -2 && g < 26 && Math.abs(O.u - cu) < 1.6) c += 28;
        // the player's bot: keep out of the lane of an OVERCLOCK rival coming up behind (locked on or not)
        if (R.me && O.oc > 0 && g < 0 && g > -40 && Math.abs((O.ramT > 0 ? O.ramU : O.u) - cu) < 1.5) c += O.ramT > 0 ? 45 : 20;
      }
      if (!R.me && R.ramT > 0 && Math.abs(R.ramU - cu) < 1.3) c -= 10 * R.aggro;
      // the Sentinel's core when it glows
      if (bo && R.me && bo.phase === "vuln" && R.oc > 0) c -= Math.max(0, 30 - Math.abs(cu - bo.u) * 12);
      // the rogue: in OVERCLOCK, ram it
      if (R.me && this.def.type === "pursuit" && R.oc > 0) { const rv = this.riders[1]; const g = rv.s - R.s; if (g > -1 && g < 40 && rv.crash <= 0) c -= Math.max(0, 34 - Math.abs(cu - rv.u) * 13); }
      if (c < bestC) { bestC = c; best = cu; holdBest = held; }
    }
    if (holdBest) { R.uT = R.u; return; }
    if (!R.me || skill < 1) { R.noise += (this.r.range(-1, 1) - R.noise) * 0.3; best += R.noise * (1 - skill) * (R.me ? 1.4 : 2.2); }
    R.uT = clamp(best, -lim, lim);
  }

  /** how bad is lane cu for rider R over the next `look` metres */
  private laneCost(R: Rider, cu: number, look: number, hold = 0): number {
    const T = this.T;
    let c = 0;
    const s0 = R.s, s1 = R.s + look;
    const W = widthAt(T, R.s);
    const v = Math.max(10, R.v);
    /** where the bike will be across the road after ta seconds of steering towards cu */
    const at = (ta: number) => { const tm = ta - hold; if (tm <= 0) return R.u; const du = cu - R.u, cap = LAT * tm; return R.u + clamp(du * (1 - Math.exp(-LAT_K * tm)), -cap, cap); };
    /** what is close in time matters most (the next think will re-plan what is further away) */
    const wt = (ta: number) => (ta < 0.45 ? 1 : Math.exp(-(ta - 0.45) / 0.45));
    // holes, and the open edges
    for (let q = s0 + 3; q < s1; q += 4) {
      const wq = widthAt(T, q), ue = at((q - s0) / v);
      if (Math.abs(ue) > wq - 0.6) c += 40;
      const b = T.hb[Math.floor(q / BUCKET)];
      if (b) for (const i of b) {
        const h = T.holes[i];
        if (q < h.s0 - 1 || q > h.s1 + 1 || ue < h.u0 - 0.6 || ue > h.u1 + 0.6) continue;
        if (h.kind === "gap") continue;
        if (h.kind === "tile" && h.t < 0 && R.s < h.s0 - h.trig - 30 && !R.me) continue;
        // holes: the next 0.3 s count fully, later ones fade fast (a lane can zig-zag through dropping tiles)
        const th = (q - s0) / v;
        c += 120 * (th < 0.3 ? 1 : Math.exp(-(th - 0.3) / 0.22));
      }
    }
    if (Math.abs(cu) > W - 1.0 && !railAt(T, R.s + 10, Math.sign(cu))) c += 25;
    const b0 = Math.floor((s0 - 3) / BUCKET), b1 = Math.floor(s1 / BUCKET);
    for (let b = Math.max(0, b0); b <= b1 && b < T.buckets.length; b++) {
      for (const i of T.buckets[b]) {
        const o = T.objs[i];
        if (!o.alive || o.s < s0 - o.l - 1.2 || o.s > s1) continue;
        const ta = Math.max(0, (o.s - s0) / v), t = this.time + ta;
        const near = wt(ta);
        const ue = at(ta);
        switch (o.k) {
          case "pad": if (Math.abs(cu - o.u) < o.w) c -= 7; break;
          case "boost": if (Math.abs(cu - o.u) < o.w - 0.3) c -= 11; break;
          case "heart": if (R.me && Math.abs(cu - o.u) < 1.1) c -= this.hearts < 3 ? 12 : 5; break;
          case "mine": if (Math.abs(ue - o.u) < o.w + 0.9) c += (R.oc > ta ? -2 : 140) * near; break;
          case "virus": { const u = droneU(o, t); if (Math.abs(ue - u) < o.w + 1.0) c += (R.oc > ta ? -2 : 140) * near; break; }
          case "bit": if (R.me && Math.abs(cu - o.u) < 1) c -= this.def.type === "heist" ? 4 : 1.2; break;
          case "block": {
            const falls = o.t >= 0 || (o.a < 9000 && ta > 0.4);
            if (falls && Math.abs(ue - o.u) < o.w + 0.95) c += (R.oc > ta ? -2 : 140) * near;
            break;
          }
          case "pillar": if (Math.abs(ue - o.u) < o.w + 0.95) c += (R.oc > ta ? -2 : 140) * near; break;
          case "drone": { const u = droneU(o, t); if (Math.abs(ue - u) < o.w + 1.0) c += (R.oc > ta ? -2 : 140) * near; break; }
          case "wall": { let ok = false; for (const g of o.gaps!) if (Math.abs(ue - gapC(g, t)) < g.hw - 0.6) ok = true; if (!ok) c += 160 * near; break; }
          case "laser": {
            // hot at the moment you get there, or a moment either side of it
            let hot = false;
            for (const dtL of [-0.08, 0, 0.1, 0.2]) { const sd = laserSide(o, t + dtL); if (sd === 0 || (sd === -1 && ue < 0.6) || (sd === 1 && ue > -0.6)) hot = true; }
            if (hot) c += 150 * near;
            break;
          }
        }
      }
    }
    return c;
  }
}

// ---------------------------------------------------------------- moving hazards (shared with the renderer)
export const droneU = (o: TObj, t: number) => o.u + o.a * Math.sin(t * o.b * Math.PI * 2 + o.ph);
export const gapC = (g: { c: number; amp: number; f: number; ph: number }, t: number) => g.c + g.amp * Math.sin(t * g.f * Math.PI * 2 + g.ph);
/** a laser fence: 0 = the whole fence is hot, -1 = the left half, 1 = the right half, 2 = off (between switches) */
export function laserSide(o: TObj, t: number): number {
  if (o.b === 0) return o.c === 0 ? 0 : o.c;
  const P = o.a, ph = ((t / P + o.ph) % 1 + 1) % 1;
  if (ph < 0.44) return o.c;
  if (ph < 0.5) return 2;
  if (ph < 0.94) return -o.c;
  return 2;
}
/** a laser half that is about to switch on (for the warning flicker) */
export function laserWarn(o: TObj, t: number): number {
  if (o.b === 0) return 99;
  const P = o.a, ph = ((t / P + o.ph) % 1 + 1) % 1;
  return ph >= 0.36 && ph < 0.5 ? -o.c : ph >= 0.86 || ph < 0.0 ? o.c : 99;
}
export { TILE_DELAY };
