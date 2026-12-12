// Pulsewing GP — the race: you and the rival ships on the stage's circuit, simulated at 60 steps a second (pure logic,
// no drawing, so the balance bot can fly whole stages in node).
// Every ship flies forward by itself and climbs to its top speed. Flying close behind another ship is slipstream
// (faster, and it fills your energy); boost pads and green boost arches kick you forward; energy orbs, the energy
// strip, PERFECT ROLLS through the spiral roll gates and near misses fill energy too. BOOST spends one of its three
// cells for a burst of speed. A BARREL ROLL is a quick sideways dash: while you spin, laser fences and mines can't
// hurt you and any ship you touch is knocked off its line. Geysers, falling rocks, crushers, pylons, lasers and mines
// (and flying off an open edge or into a lava gap) cost a hull bar; none left ends the stage. Repair rings put one
// back (up to 5). Rails let you scrape along (it slows you); slick patches make you slide. The rules of the eight race
// types live here too: Grand Prix places, the Knockout's last place out every lap, the checkpoint clock, the duel,
// the Ring Run score, the melting track behind you, the Gauntlet and the Titan with its attacks and its glowing core.
import { Rng, clamp, hash, lerp } from "./core";
import { RIVAL_NAMES, type StageDef } from "./stages";
import { buildTrack, crusherH, curveAt, divAt, eachObj, gapAt, geyserState, lapS, laserSide, railAt, rampAt, rockState, widthAt, type TObj, type Track } from "./track";

export const GRAV = 30;
export const MAX_HULL = 5;
export const BOOST_T = 1.6, ROLL_T = 0.5, ROLL_CD = 1.3, ROLL_DASH = 3.4;
const CF = 0.004;
/** how fast a ship moves across the track (m/s) and how hard it steers towards its target line */
const LAT = 26, LAT_K = 9;
export const RIVAL_COLS = ["#ff3a4a", "#b45aff", "#7aff3a", "#ff9a2a", "#ff5ad0", "#ffe23a", "#ffffff", "#3a7aff"];

export interface Rider {
  i: number; name: string; col: string; me: boolean; ship: number;
  s: number; u: number; uT: number; v: number; h: number; vh: number; air: boolean;
  /** the speed it is heading for (boosts included) */
  vt: number;
  top: number; pace: number;
  /** boost timers: pad, arch (also a perfect roll), the energy burst */
  pad: number; arch: number; burst: number;
  /** energy 0..1 (three cells) */
  energy: number;
  slip: number; slipping: boolean;
  roll: number; rollDir: number; rollCd: number;
  crash: number; ghost: number; out: boolean; done: boolean; place: number; finishT: number;
  orbs: number; perfects: number; knocks: number; crashes: number; score: number;
  scrape: number; lean: number; fell: number; slide: number; onStrip: boolean;
  /** the AI */
  skill: number; think: number; aggro: number; noise: number; boostWait: number;
  backS: number; backU: number;
}
export type REvent =
  | { t: "pad"; r: Rider }
  | { t: "arch"; r: Rider; o: TObj }
  | { t: "orb"; o: TObj; chain: number }
  | { t: "slip"; on: boolean }
  | { t: "cell"; n: number }
  | { t: "boost"; r: Rider }
  | { t: "roll"; r: Rider; dir: number }
  | { t: "perfect"; r: Rider; o: TObj }
  | { t: "scrape"; r: Rider; side: number }
  | { t: "bump"; a: Rider; b: Rider }
  | { t: "knock"; by: Rider; v: Rider }
  | { t: "crash"; r: Rider; why: string }
  | { t: "respawn"; r: Rider }
  | { t: "hurt"; left: number; why: string }
  | { t: "repair"; left: number; full: boolean; o: TObj }
  | { t: "strip"; on: boolean }
  | { t: "slide"; on: boolean }
  | { t: "near"; o: TObj }
  | { t: "jump"; r: Rider }
  | { t: "land"; r: Rider; hard: boolean }
  | { t: "geyser"; o: TObj }
  | { t: "rock"; o: TObj }
  | { t: "crush"; o: TObj }
  | { t: "check"; add: number; i: number }
  | { t: "koWarn"; sec: number; last: boolean }
  | { t: "ko"; r: Rider }
  | { t: "lap"; n: number }
  | { t: "final" }
  | { t: "place"; from: number; to: number }
  | { t: "finish"; r: Rider; place: number }
  | { t: "boss"; what: "arrive" | "attack" | "vuln" | "hit" | "down" | "bounce" | "rock" | "laser" | "mines" }
  | { t: "fail"; why: string }
  | { t: "win" };

export interface Boss { s: number; u: number; h: number; hp: number; max: number; phase: "away" | "arrive" | "attack" | "vuln" | "recover" | "down"; t: number; atk: number; flash: number; dead: number }

const _hit = { u: 0 };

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
  /** the player is flown by the bot (title screen, preview clips, the balance sweep) */
  auto = false;
  /** the player can't crash (title screen) */
  immortal = false;
  autoSkill = 1;
  /** fails in a row on this stage: the rivals ease off a little */
  assist = 0;
  private order = 0;
  private placeNow = 0;
  private chain = 0; private chainT = 0;
  private lapSent = 0;
  private cellsSent = 0;
  /** the player's hull bars (lives) */
  hull = 3;
  // knockout
  koDone = 0; private koWarnSec = 0;
  // checkpoint rush: every checkpoint over the whole race (absolute distance)
  clock = 0; checkI = 0; rushPts: number[] = [];
  // ring run
  target = 0;
  // meltdown
  wave = -260; waveV = 0;
  // titan
  boss: Boss | null = null;

  constructor(def: StageDef, opts: { skin?: string; ship?: number; assist?: number; hull?: number } = {}) {
    this.def = def;
    this.T = buildTrack(def);
    this.r = new Rng(hash(def.seed, 0x5a1e));
    this.assist = opts.assist ?? 0;
    const T = this.T, d = Math.min(1.3, def.d), dk = Math.min(1, d);
    const n = def.riders;
    const names = new Rng(hash(def.n, 0x4a3e)).shuffle([...RIVAL_NAMES]);
    const cols = new Rng(hash(def.n, 0xc01)).shuffle([...RIVAL_COLS]);
    // after the same stage has beaten you a few times, you start it with a spare hull bar
    this.hull = clamp(Math.round(opts.hull ?? 3) + (this.assist >= 0.6 ? 1 : 0), 1, MAX_HULL);
    // the pack is quick: past the first stages the rivals' own pace beats yours, so you have to slipstream, boost and
    // take the pads and arches to win
    const base = lerp(0.915, 0.975, Math.sqrt(dk)) + Math.max(0, d - 1) * 0.03 - 0.026 * Math.min(3, this.assist);
    // the grid: you start near the back (you have to come through the pack)
    const meSlot = def.type === "duel" || def.type === "titan" ? 0 : Math.max(0, n - 1 - (dk < 0.2 ? 2 : 1));
    for (let i = 0; i < n; i++) {
      const me = i === 0;
      const slot = me ? meSlot : i <= meSlot ? i - 1 : i;
      const row = Math.floor(slot / 2), side = slot % 2 ? 1 : -1;
      const rider: Rider = {
        i, me, name: me ? "YOU" : names[i - 1], col: me ? opts.skin ?? "#2ee6ff" : cols[(i - 1) % cols.length], ship: me ? opts.ship ?? 0 : hash(def.n, i) % 6,
        s: -18 - row * 13, u: n === 1 ? 0 : side * 3, uT: 0, v: 0, vt: 0, h: 0, vh: 0, air: false,
        top: def.vTop, pace: 1, pad: 0, arch: 0, burst: 0, energy: me ? 0.34 : 0.2, slip: 0, slipping: false,
        roll: 0, rollDir: 0, rollCd: 0,
        crash: 0, ghost: 0, out: false, done: false, place: 0, finishT: 0, orbs: 0, perfects: 0, knocks: 0, crashes: 0, score: 0,
        scrape: 0, lean: 0, fell: 0, slide: 0, onStrip: false,
        skill: me ? 1 : lerp(0.8, 0.98, dk) * this.r.range(0.95, 1.03), think: this.r.next() * 0.1, aggro: lerp(0.1, 0.9, dk) * this.r.range(0.6, 1.2), noise: 0, boostWait: this.r.range(1, 4),
        backS: 0, backU: 0,
      };
      rider.uT = rider.u;
      if (!me) { const spread = n > 2 ? (i / (n - 1) - 0.5) * 0.065 : 0; rider.pace = base + spread; }
      this.riders.push(rider);
    }
    this.me = this.riders[0];
    if (def.type === "duel") { const rv = this.riders[1]; rv.name = def.rival; rv.pace = lerp(0.94, 0.995, dk) + Math.max(0, d - 1) * 0.03 - 0.022 * Math.min(3, this.assist); rv.skill = lerp(0.88, 0.99, dk); }
    // the clock, the score, the wave, the Titan
    if (def.type === "rush") {
      for (let l = 0; l < def.laps; l++) for (const c of T.checks) if (l > 0 || c > 0) this.rushPts.push(l * T.L + c);
      this.clock = this.rushPts[0] / (def.vTop * lerp(0.72, 0.86, dk)) + 6;
    }
    if (def.type === "rings") this.target = Math.max(400, Math.round((T.ringScore * def.laps * lerp(0.36, 0.5, dk) * (1 - 0.06 * Math.min(3, this.assist))) / 10) * 10);
    if (def.type === "titan") this.boss = { s: 400, u: 0, h: 30, hp: def.bossHp, max: def.bossHp, phase: "away", t: 0, atk: 2, flash: 0, dead: 0 };
  }

  // ---------------------------------------------------------------- input
  /** BOOST: spend one energy cell for a burst (a second press while boosting adds to it) */
  boost(R: Rider = this.me): boolean {
    if (R.energy < 1 / 3 - 1e-6 || R.crash > 0 || R.done || !this.active || R.out) return false;
    R.energy -= 1 / 3; R.burst = Math.min(4, R.burst + BOOST_T);
    if (R.me) this.cellsSent = Math.floor(R.energy * 3 + 1e-6);
    if (R.me || Math.abs(R.s - this.me.s) < 80) this.events.push({ t: "boost", r: R });
    return true;
  }
  /** BARREL ROLL left (-1) or right (1) */
  roll(dir: number, R: Rider = this.me): boolean {
    if (R.rollCd > 0 || R.crash > 0 || R.done || !this.active || R.out) return false;
    R.roll = ROLL_T; R.rollDir = dir < 0 ? -1 : 1; R.rollCd = ROLL_CD;
    const W = widthAt(this.T, R.s) - 1;
    R.uT = clamp(R.u + R.rollDir * ROLL_DASH, -W - 0.5, W + 0.5);
    if (R.me || Math.abs(R.s - this.me.s) < 60) this.events.push({ t: "roll", r: R, dir: R.rollDir });
    return true;
  }
  get place() { return this.placeNow; }
  get cells() { return Math.floor(this.me.energy * 3 + 1e-6); }
  lapOf(R: Rider) { return clamp(Math.floor(Math.max(0, R.s) / this.T.L) + 1, 1, this.def.laps); }
  boosting(R: Rider) { return R.burst > 0 || R.pad > 0 || R.arch > 0; }

  // ---------------------------------------------------------------- the step
  step(dt: number) {
    if (!this.active) return;
    this.time += dt;
    const T = this.T, m = this.me;
    for (const R of this.riders) this.ride(R, dt);
    this.contacts();
    this.rules(dt);
    if (!this.over) {
      let p = 1;
      for (const R of this.riders) if (R !== m && !R.out && (R.done ? !m.done || R.finishT < m.finishT : !m.done && R.s > m.s)) p++;
      if (this.placeNow && p !== this.placeNow) this.events.push({ t: "place", from: this.placeNow, to: p });
      this.placeNow = p;
      const lap = this.lapOf(m);
      if (m.s > 0 && lap > this.lapSent && !m.done) {
        this.lapSent = lap;
        if (lap > 1) this.events.push({ t: "lap", n: lap });
        if (lap === this.def.laps && this.def.laps > 1) this.events.push({ t: "final" });
      }
    }
    if (this.chainT > 0) { this.chainT -= dt; if (this.chainT <= 0) this.chain = 0; }
    const c = this.cells;
    if (c > this.cellsSent) this.events.push({ t: "cell", n: c });
    this.cellsSent = c;
    void T;
  }

  private ride(R: Rider, dt: number) {
    const T = this.T, def = this.def;
    if (R.out) return;
    if (R.crash > 0) { R.crash -= dt; if (R.crash <= 0) this.respawn(R); return; }
    if (R.ghost > 0) R.ghost -= dt;
    if (R.pad > 0) R.pad -= dt;
    if (R.arch > 0) R.arch -= dt;
    if (R.burst > 0) R.burst -= dt;
    if (R.roll > 0) R.roll -= dt;
    if (R.rollCd > 0) R.rollCd -= dt;
    if (R.scrape > 0) R.scrape -= dt;
    // the AI (and the bot flying you)
    if (!R.me || this.auto) this.drive(R, dt);
    // speed
    let pace = R.me ? 1 : R.pace;
    if (!R.me && def.type !== "duel") {
      const gap = R.s - this.me.s;
      // the pack stays close: a ship dropped far behind hunts you down, one far ahead only eases off a little
      if (gap > 200) pace -= 0.03 * Math.min(1, (gap - 200) / 250);
      else if (gap < -90) pace += 0.07 * Math.min(1, (-gap - 90) / 180);
    }
    if (R.done) pace *= 0.8;
    const boost = Math.min(0.55, (R.arch > 0 ? 0.36 : 0) + (R.pad > 0 ? 0.26 * Math.min(1, R.pad / 0.4) : 0) + (R.burst > 0 ? 0.32 : 0) + 0.08 * R.slip);
    const vt = R.top * pace * (1 + boost) * (R.slide > 0 ? 0.97 : 1);
    R.vt = vt;
    if (R.v < vt) R.v = Math.min(vt, R.v + (14 + (vt - R.v) * 0.6) * dt);
    else R.v = Math.max(vt, R.v - (R.v - vt) * 1.0 * dt);
    // slick patches: you slide (slow steering, corners push harder)
    let slick = false;
    eachObj(T, R.s - 32, R.s + 32, (o, abs) => { if (o.k === "slick" && Math.abs(R.s - abs) < o.l && Math.abs(R.u - o.u) < o.w) { slick = true; return true; } });
    if (slick) { if (R.slide <= 0 && R.me) this.events.push({ t: "slide", on: true }); R.slide = 0.25; }
    else if (R.slide > 0) { R.slide -= dt; if (R.slide <= 0 && R.me) this.events.push({ t: "slide", on: false }); }
    // steering: towards the target line; corners push you out
    const k = curveAt(T, R.s);
    const push = k * R.v * R.v * CF * (R.slide > 0 ? 2.6 : 1);
    if (R.me && !this.auto && !R.done) R.uT -= push * dt;
    else if (R.slide > 0) R.uT -= push * dt * 0.5;
    const W = widthAt(T, R.s), lim = W - 0.95;
    R.uT = clamp(R.uT, -W - 1.5, W + 1.5);
    const kk = R.slide > 0 ? 2.6 : R.air ? 4 : LAT_K, cap = R.roll > 0 ? LAT * 1.7 : LAT;
    const du = clamp((R.uT - R.u) * kk, -cap, cap);
    R.u += du * dt;
    R.lean += (clamp(-du / LAT, -1, 1) * 0.6 - R.lean) * Math.min(1, dt * 8);
    // along the track (the inside line is shorter)
    const pf = clamp(1 / (1 - k * R.u), 0.9, 1.12);
    const s0 = R.s;
    R.s += R.v * pf * dt;
    // height: kicker ramps and jumps over the lava
    const rh = rampAt(T, R.s);
    if (R.air) {
      R.vh -= GRAV * dt; R.h += R.vh * dt;
      if (R.h <= rh) {
        R.h = rh; R.air = false;
        const hard = R.vh < -10;
        R.vh = 0;
        if (R.me || Math.abs(R.s - this.me.s) < 60) this.events.push({ t: "land", r: R, hard });
      }
    } else {
      const prev = rampAt(T, s0);
      if (prev > 0.4 && rh < prev - 1e-3 && gapAt(T, R.s + 6)) {
        R.air = true; R.vh = clamp(R.v * 0.072, 8.5, 13); R.h = prev;
        if (R.me || Math.abs(R.s - this.me.s) < 60) this.events.push({ t: "jump", r: R });
      } else R.h = rh;
      if (rh > 0.05) R.v = Math.max(R.v, R.top * 0.93);
    }
    // the edges: rails or the drop; the centre divider
    if (divAt(T, R.s) && Math.abs(R.u) < 1.15) {
      const side = R.u >= 0 ? 1 : -1;
      R.u = side * 1.15; if (side * R.uT < 1.3) R.uT = side * 1.5;
      R.v *= 1 - 0.5 * dt;
      if (R.scrape <= 0) { R.scrape = 0.25; if (R.me) this.events.push({ t: "scrape", r: R, side: -side }); }
    }
    if (Math.abs(R.u) > lim) {
      const side = Math.sign(R.u);
      if (railAt(T, R.s, side)) {
        R.u = side * lim; if (side * R.uT > lim) R.uT = side * (lim - 0.2);
        if (!R.air) { R.v *= 1 - 0.5 * dt; if (R.scrape <= 0) { R.scrape = 0.25; if (R.me) this.events.push({ t: "scrape", r: R, side }); } }
      } else if (!R.air && R.ghost < 0.7 && Math.abs(R.u) > W + 0.35) { this.crash(R, "Off the track!", true); return; }
    }
    // the lava gaps
    if (!R.air && R.ghost < 0.7 && gapAt(T, R.s) && !(R.me && this.immortal)) { this.crash(R, "Into the lava!", true); return; }
    if (R.me && this.immortal && gapAt(T, R.s) && !R.air) { R.air = true; R.vh = 9; }
    // objects
    this.objects(R, s0);
    if (R.crash > 0) return;
    // slipstream: close behind another ship
    let sl = false;
    if (!R.air) for (const O of this.riders) {
      if (O === R || O.out || O.crash > 0) continue;
      const g = O.s - R.s;
      if (g > 3 && g < 34 && Math.abs(O.u - R.u) < 1.35) { sl = true; break; }
    }
    if (sl !== R.slipping) { R.slipping = sl; if (R.me) this.events.push({ t: "slip", on: sl }); }
    R.slip += ((sl ? 1 : 0) - R.slip) * Math.min(1, dt * 3);
    if (sl) R.energy = Math.min(1, R.energy + 0.1 * dt);
    if (!R.me) R.energy = Math.min(1, R.energy + (0.028 + 0.02 * Math.min(1, def.d)) * dt);
    // the finish
    if (!R.done && R.s >= T.finish) this.finish(R);
  }

  private objects(R: Rider, s0: number) {
    const T = this.T, t = this.time;
    const ghost = R.ghost > 0 || (R.me && this.immortal), spin = R.roll > 0;
    let strip = false;
    eachObj(T, Math.min(s0, R.s) - 70, R.s + 70, (o, abs) => {
      if (!o.alive) { if ((o.k === "orb" || o.k === "repair") && o.t > 0 && t >= o.t) { o.alive = true; o.t = 0; } else return; }
      // zones
      if (o.k === "strip") { if (Math.abs(R.s - abs) < o.l && Math.abs(R.u - o.u) < o.w && !R.air) strip = true; return; }
      if (o.k === "slick") return;
      // crossed this frame (thin things) or overlapping
      const thin = o.k === "laser" || o.k === "arch" || o.k === "rollgate" || o.k === "check";
      const near = thin ? s0 < abs && R.s >= abs : R.s + 1.2 >= abs - o.l && s0 - 1.2 <= abs + o.l;
      if (!near) return;
      switch (o.k) {
        case "orb":
          if (R.me && Math.abs(R.u - o.u) < 1.5 && R.h < 3.4) {
            o.alive = false; o.t = t + 6; R.orbs++; this.chain++; this.chainT = 1.2;
            R.energy = Math.min(1, R.energy + 0.024); R.score += 10;
            this.events.push({ t: "orb", o, chain: this.chain });
          }
          break;
        case "repair":
          if (R.me && Math.abs(R.u - o.u) < 1.6 && R.h < 3.4) {
            o.alive = false; o.t = t + 25;
            const full = this.hull >= MAX_HULL;
            if (full) R.energy = Math.min(1, R.energy + 0.34); else this.hull++;
            this.events.push({ t: "repair", left: this.hull, full, o });
          }
          break;
        case "pad":
          if (!R.air && Math.abs(R.u - o.u) < o.w + 0.5 && R.pad < 0.6) {
            R.pad = 1.0; R.energy = Math.min(1, R.energy + (this.def.type === "titan" && R.me ? 0.2 : 0.02));
            if (R.me || Math.abs(R.s - this.me.s) < 40) this.events.push({ t: "pad", r: R });
          }
          break;
        case "arch":
          if (Math.abs(R.u - o.u) < o.w && R.h < 5) {
            R.arch = 1.25; R.energy = Math.min(1, R.energy + 0.06);
            if (R.me) R.score += 100;
            if (R.me || Math.abs(R.s - this.me.s) < 50) this.events.push({ t: "arch", r: R, o });
          }
          break;
        case "rollgate":
          if (Math.abs(R.u - o.u) < o.w + 0.4 && spin) {
            R.arch = Math.max(R.arch, 0.8); R.energy = Math.min(1, R.energy + 0.15); R.perfects++;
            if (R.me) R.score += 150;
            if (R.me || Math.abs(R.s - this.me.s) < 50) this.events.push({ t: "perfect", r: R, o });
          }
          break;
        case "geyser": case "rock": case "crusher": case "laser": case "mine": case "pylon": {
          if (ghost || R.done) break;
          if (o.once && (o.k === "rock" ? rockState(o, t).st === 4 : t > o.t + 3.5)) { o.alive = false; break; }
          if (!this.blocking(o, R, _hit)) {
            // a near miss fills energy
            if (R.me && o.k !== "laser" && abs <= R.s && abs > s0 && Math.abs(R.u - _hit.u) < o.w + 2) { R.energy = Math.min(1, R.energy + 0.03); this.events.push({ t: "near", o }); }
            break;
          }
          if (spin && (o.k === "laser" || o.k === "mine")) break;
          this.crash(R, o.k === "geyser" ? "Geyser!" : o.k === "rock" ? "Falling rock!" : o.k === "crusher" ? "Crusher!" : o.k === "laser" ? "Laser fence!" : o.k === "mine" ? "Mine!" : "Pylon!", false);
          return true;
        }
      }
    });
    if (R.me && strip !== R.onStrip) { this.events.push({ t: "strip", on: strip }); }
    R.onStrip = strip;
    if (strip) R.energy = Math.min(1, R.energy + 0.5 / 60);
  }

  /** does hazard o block rider R right now? (out.u: where it is across the track) */
  blocking(o: TObj, R: Rider, out: { u: number }): boolean {
    const t = this.time, ru = R.u, rh = R.h;
    out.u = o.u;
    switch (o.k) {
      case "geyser": return geyserState(o, t) === 2 && Math.abs(ru - o.u) < o.w + 0.8 && rh < 7;
      case "rock": { const st = rockState(o, t); return (st.st === 3 || (st.st === 2 && st.k > 0.8)) && Math.abs(ru - o.u) < o.w + 0.85 && rh < 2.6; }
      case "crusher": return crusherH(o, t) < 0.4 && Math.abs(ru - o.u) < o.w + 0.7 && rh < 4;
      case "mine": return Math.abs(ru - o.u) < o.w + 0.85 && rh < 1.6;
      case "pylon": return Math.abs(ru - o.u) < o.w + 0.85 && rh < 8;
      case "laser": {
        if (rh > 2.2) return false;
        const side = laserSide(o, t);
        if (side === 2) return false;
        if (side === 0) return true;
        out.u = side * o.w * 0.5;
        return side < 0 ? ru < 0.2 : ru > -0.2;
      }
    }
    return false;
  }

  private crash(R: Rider, why: string, fell: boolean) {
    if (R.crash > 0 || R.out) return;
    if (R.me && this.immortal) { R.u = 0; R.uT = 0; return; }
    R.crash = fell ? 1.35 : 1.15; R.crashes++; R.fell = fell ? 1 : 0;
    R.pad = 0; R.arch = 0; R.burst = 0; R.slip = 0; R.slipping = false; R.air = false; R.vh = 0; R.roll = 0;
    // where to come back: past a gap you fell into, else the nearest clear spot here or a little ahead
    let from = R.s;
    if (gapAt(this.T, R.s)) { while (gapAt(this.T, from) && from < R.s + 200) from += 4; from += 12; }
    const spot = this.safeSpot(from);
    R.backS = spot.s; R.backU = spot.u;
    this.events.push({ t: "crash", r: R, why });
    if (R.me && !this.over) {
      this.hull = Math.max(0, this.hull - 1);
      this.events.push({ t: "hurt", left: this.hull, why });
      if (this.hull <= 0) this.fail(`Hull destroyed! (${why.replace(/!$/, "")})`);
    }
  }
  private respawn(R: Rider) {
    R.s = Math.max(R.s, R.backS); R.u = R.backU; R.uT = R.backU; R.h = rampAt(this.T, R.s); R.air = false;
    R.v = R.top * 0.6; R.ghost = 1.6; R.crash = 0;
    if (this.boss && R.me && this.boss.phase === "vuln") { this.boss.phase = "recover"; this.boss.t = 0; }
    this.events.push({ t: "respawn", r: R });
  }
  /** the nearest clear place to put a ship back on the track, at s or up to 80 m ahead */
  safeSpot(s: number): { s: number; u: number } {
    let best = { s, u: 0 }, bestC = 1e9;
    for (let q = s; q <= s + 80; q += 5) {
      if (gapAt(this.T, q) || gapAt(this.T, q + 20)) continue;
      const r = this.laneAt(q, 24);
      const c = r.c + (q - s) * 0.3;
      if (c < bestC) { bestC = c; best = { s: q, u: r.u }; }
      if (r.c < 1) break;
    }
    return best;
  }
  /** the best lane at s: nothing in the way for `ahead` metres */
  laneAt(s: number, ahead = 24): { u: number; c: number } {
    const T = this.T, W = widthAt(T, s) - 1.2;
    let best = 0, bestC = 1e9;
    const div = divAt(T, s) || divAt(T, s + ahead);
    for (let u = -W; u <= W + 0.01; u += 0.75) {
      let c = Math.abs(u) * 0.05;
      if (div && Math.abs(u) < 1.6) c += 30;
      eachObj(T, s - 8, s + ahead, (o) => {
        if (!o.alive) return;
        if ((o.k === "pylon" || o.k === "mine" || o.k === "rock" || o.k === "geyser") && Math.abs(o.u - u) < o.w + 1.4) c += 40;
        if (o.k === "crusher" && Math.abs(o.u - u) < o.w + 1) c += 40;
        if (o.k === "laser") c += 3;
      });
      if (c < bestC) { bestC = c; best = u; }
    }
    return { u: best, c: bestC };
  }

  private contacts() {
    const rs = this.riders;
    for (let a = 0; a < rs.length; a++) {
      const A = rs[a];
      if (A.out || A.crash > 0 || A.ghost > 0) continue;
      for (let b = a + 1; b < rs.length; b++) {
        const B = rs[b];
        if (B.out || B.crash > 0 || B.ghost > 0) continue;
        const reach = A.roll > 0 || B.roll > 0 ? 1.6 : 1.05;
        if (Math.abs(A.s - B.s) > 2.2 || Math.abs(A.u - B.u) > reach * 1.4 || Math.abs(A.h - B.h) > 1.6) continue;
        const aR = A.roll > 0, bR = B.roll > 0;
        if (aR !== bR) {
          // a barrel roll knocks the other ship off its line
          const by = aR ? A : B, v = aR ? B : A;
          if (v.me && this.immortal) continue;
          const sg = v.u >= by.u ? 1 : -1;
          v.uT = v.u + sg * 3.2; v.u += sg * 0.8; v.v *= 0.9; by.knocks++; by.energy = Math.min(1, by.energy + 0.12);
          v.ghost = Math.max(v.ghost, 0.35);
          if (v.me || by.me) this.events.push({ t: "knock", by, v });
          continue;
        }
        // a bump: pushed apart, the one behind loses a little speed
        const sg = A.u >= B.u ? 1 : -1;
        A.u += sg * 0.35; A.uT = A.u + sg * 0.6; B.u -= sg * 0.35; B.uT = B.u - sg * 0.6;
        const back = A.s < B.s ? A : B; back.v *= 0.96;
        if (A.me || B.me) this.events.push({ t: "bump", a: A, b: B });
      }
    }
    // the Titan's core
    const bo = this.boss, m = this.me;
    if (bo && bo.phase === "vuln" && m.crash <= 0 && Math.abs(bo.s - m.s) < 3.6 && Math.abs(bo.u - m.u) < 2.6) {
      if (this.boosting(m)) {
        bo.hp--; bo.flash = 1; bo.phase = bo.hp <= 0 ? "down" : "recover"; bo.t = 0;
        this.events.push({ t: "boss", what: bo.hp <= 0 ? "down" : "hit" });
        if (bo.hp <= 0) this.win();
      } else {
        m.v *= 0.74; m.u += m.u > bo.u ? 1.6 : -1.6; m.uT = m.u; bo.phase = "recover"; bo.t = 0;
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
      if ((d.type === "gp" || d.type === "gauntlet") && R.place > d.goal) return this.fail(`You finished P${R.place}. You need the top ${d.goal}.`);
      if (d.type === "duel" && R.place > 1) return this.fail(`${d.rival} won the duel`);
      if (d.type === "rings" && R.score < this.target) return this.fail(`${R.score}/${this.target} points. Not enough!`);
      if (d.type === "titan" && this.boss && this.boss.hp > 0) return this.fail(`${d.bossName} got away`);
      return this.win();
    }
    if ((d.type === "gp" || d.type === "gauntlet") && this.order >= d.goal && !this.me.done) return this.fail(`${d.goal === 1 ? `${R.name} won` : `The top ${d.goal} have finished`}. Race again!`);
    if (d.type === "duel") return this.fail(`${R.name} crossed the line first`);
  }
  private win() { if (this.over) return; this.over = "win"; this.events.push({ t: "win" }); }
  private fail(why: string) { if (this.over) return; this.over = "fail"; this.failWhy = why; this.events.push({ t: "fail", why }); }

  private passCheck() {
    const T = this.T, d = this.def, dk = Math.min(1, d.d);
    const cur = this.rushPts[this.checkI], next = this.rushPts[this.checkI + 1] ?? T.finish;
    const add = (next - cur) / (d.vTop * lerp(0.76, 0.9, dk)) + (this.assist ? 1.5 * Math.min(3, this.assist) : 0);
    this.clock += add; this.checkI++;
    this.events.push({ t: "check", add, i: this.checkI });
  }

  private rules(dt: number) {
    const d = this.def, T = this.T, m = this.me;
    if (this.over) { if (this.boss) this.bossStep(dt); return; }
    switch (d.type) {
      case "rush":
        if (m.done) break;
        while (this.checkI < this.rushPts.length && m.s >= this.rushPts[this.checkI]) this.passCheck();
        this.clock -= dt;
        if (this.clock <= 0) { this.clock = 0; this.fail("Out of time!"); }
        break;
      case "ko": {
        // when the leader crosses the line, the ship in last place is out
        let lead: Rider | null = null;
        for (const R of this.riders) if (!R.out && (!lead || R.s > lead.s)) lead = R;
        if (!lead) break;
        const line = (this.koDone + 1) * T.L;
        const alive = this.riders.filter((R) => !R.out);
        if (alive.length <= 3) break;
        let last: Rider | null = null;
        for (const R of alive) if (!R.done && (!last || R.s < last.s)) last = R;
        const secs = (line - lead.s) / Math.max(30, lead.v);
        const sec = Math.ceil(secs);
        if (secs > 0 && secs <= 3 && sec !== this.koWarnSec) { this.koWarnSec = sec; this.events.push({ t: "koWarn", sec, last: last === m }); }
        if (lead.s >= line) {
          this.koDone++; this.koWarnSec = 0;
          if (last) {
            last.out = true; last.crash = 0;
            this.events.push({ t: "ko", r: last });
            if (last.me) this.fail("You were last. KNOCKED OUT!");
          }
        }
        break;
      }
      case "melt": {
        const p = clamp(m.s / T.finish, 0, 1), dk = Math.min(1, d.d);
        let v = d.vTop * (0.85 + 0.12 * p + Math.max(0, d.d - 1) * 0.06);
        // it starts slowly (the grid needs a few seconds to get going)
        v *= clamp((this.time - 2) / 6, 0, 1);
        const gap = m.s - this.wave;
        if (gap > lerp(400, 290, dk)) v = d.vTop * 1.3;
        // while you are down after a crash it eases off: one crash costs you a lot, two can finish you
        else if (m.crash > 0 || m.ghost > 0.8) v *= 0.55;
        if (this.assist) v -= d.vTop * 0.02 * Math.min(3, this.assist);
        this.waveV = v;
        this.wave += v * dt;
        for (const R of this.riders) if (!R.out && !R.done && R.s < this.wave) {
          R.out = true;
          if (R.me) this.fail("The meltdown caught you!");
        }
        break;
      }
    }
    if (this.boss) this.bossStep(dt);
  }

  private bossStep(dt: number) {
    const bo = this.boss!, m = this.me, d = this.def, T = this.T, dk = Math.min(1, d.d);
    bo.t += dt; bo.flash = Math.max(0, bo.flash - dt * 2);
    const keep = (gap: number, k: number) => { const cur = bo.s - m.s; const v = Math.max(m.v, d.vTop * 0.8) + (gap - cur) * k; bo.s = Math.min(T.finish - 30, bo.s + Math.max(0, v) * dt); };
    switch (bo.phase) {
      case "away": bo.s = m.s + 320; if (this.time > 4) { bo.phase = "arrive"; bo.t = 0; bo.s = m.s + 160; this.events.push({ t: "boss", what: "arrive" }); } break;
      case "arrive": keep(80, 1.0); bo.h += (14 - bo.h) * Math.min(1, dt * 1.5); if (bo.t > 3) { bo.phase = "attack"; bo.t = 0; bo.atk = 1; this.events.push({ t: "boss", what: "attack" }); } break;
      case "attack": {
        keep(lerp(84, 74, dk), 1.0); bo.h += (13 + Math.sin(this.time * 1.4) * 2 - bo.h) * Math.min(1, dt * 2);
        bo.u += (Math.sin(this.time * 0.5) * (widthAt(T, bo.s) - 2.5) - bo.u) * Math.min(1, dt * 1.2);
        bo.atk -= dt;
        if (bo.atk <= 0 && m.crash <= 0) { bo.atk = lerp(2.6, 1.8, dk) * (1 + 0.15 * Math.min(3, this.assist)); this.attack(); }
        if (bo.t > lerp(9, 7, dk)) {
          bo.phase = "vuln"; bo.t = 0;
          // boost pads just ahead, so you can hit the core boosting
          const s = m.s + Math.max(m.v, 60) * 1.5;
          for (const u of [-2.6, 2.6]) this.spawn("pad", s, u, 1.5, 3.2, {});
          this.events.push({ t: "boss", what: "vuln" });
        }
        break;
      }
      case "vuln":
        // it drops to the track and slows: catch it while boosting
        bo.s = Math.min(T.finish - 30, bo.s + d.vTop * 0.74 * dt);
        bo.h += (1.6 - bo.h) * Math.min(1, dt * 2);
        bo.u += (clamp(m.u, -widthAt(T, bo.s) + 2.5, widthAt(T, bo.s) - 2.5) * 0.7 - bo.u) * Math.min(1, dt * 0.9);
        if (bo.t > lerp(7, 5.5, dk) + Math.min(3, this.assist) * 0.6 || bo.s < m.s - 10) { bo.phase = "recover"; bo.t = 0; }
        break;
      case "recover": keep(110, 0.9); bo.h += (13 - bo.h) * Math.min(1, dt * 2); if (bo.t > 2.4) { bo.phase = "attack"; bo.t = 0; bo.atk = 1.2; this.events.push({ t: "boss", what: "attack" }); } break;
      case "down": bo.dead += dt; bo.h -= dt * 5; bo.s += m.v * dt * 0.6; break;
    }
  }
  /** the Titan throws a rock at you (its shadow shows where), a laser fence ahead, or a row of mines */
  private attack() {
    const m = this.me, T = this.T, dk = Math.min(1, this.def.d);
    const ahead = m.s + m.v * lerp(1.55, 1.35, dk);
    const W = widthAt(T, ahead) - 1.3;
    const roll = this.r.next();
    if (dk > 0.3 && roll < 0.22) {
      this.spawn("laser", ahead + m.v * 0.6, 0, W + 1.3, 0.3, { a: 0, b: 0, c: this.r.chance(0.5) ? 1 : -1, once: true, t: this.time });
      this.events.push({ t: "boss", what: "laser" });
    } else if (dk > 0.5 && roll < 0.38) {
      const free = this.r.range(-W, W) * 0.7;
      for (let u = -W; u <= W + 0.01; u += 2.4) if (Math.abs(u - free) > 3) this.spawn("mine", ahead + m.v * 0.5, u, 0.75, 0.75, { once: true, t: this.time });
      this.events.push({ t: "boss", what: "mines" });
    } else {
      const aim = this.r.chance(lerp(0.3, 0.5, dk)) ? m.u : this.r.range(-W, W);
      this.spawn("rock", ahead, clamp(aim, -W, W), 1.9, 2, { b: 1.6, once: true, t: this.time });
      this.events.push({ t: "boss", what: "rock" });
    }
  }
  private spawn(k: TObj["k"], s: number, u: number, w: number, l: number, extra: Partial<TObj>): TObj {
    const T = this.T;
    const o: TObj = { id: T.objs.length, k, s: lapS(T, s), u, w, l, a: 0, b: 0, c: 0, ph: 0, alive: true, t: 0, ...extra };
    T.objs.push(o);
    T.buckets[Math.min(T.NB - 1, Math.floor(o.s / 20))].push(o.id);
    return o;
  }

  // ---------------------------------------------------------------- the AI
  private drive(R: Rider, dt: number) {
    const T = this.T, m = this.me, d = this.def;
    if (R.done) { R.uT += (0 - R.uT) * Math.min(1, dt * 0.5); return; }
    R.think -= dt;
    const skill = R.me ? this.autoSkill : R.skill;
    // BOOST: on a clear stretch, when there's a cell to spend
    if (R.energy >= 1 / 3 && R.burst <= 0) {
      R.boostWait -= dt;
      let go = R.boostWait <= 0 && R.slide <= 0;
      if (R.me) {
        const bo = this.boss;
        if (bo) go = bo.phase === "vuln" ? bo.s - R.s < 60 && bo.s - R.s > 4 : R.energy > 0.99;
        else go = R.slide <= 0 && (R.energy > 0.66 || this.place > 1);
      } else if (d.d < 0.3 && Math.abs(m.s - R.s) < 30) go = false;
      // not just before something on a timer (the boost would get you there too early)
      if (go && !(this.boss && R.me)) eachObj(T, R.s, R.s + R.v * 2, (o) => { if (o.alive && (o.k === "laser" || o.k === "geyser" || o.k === "rock" || o.k === "crusher")) { go = false; return true; } });
      if (go) { this.boost(R); R.boostWait = R.me ? 0.3 : this.r.range(1.5, 5); }
    }
    if (R.think > 0) return;
    // the bot flying you with skill < 1 re-plans slower, like a person's reaction time
    R.think = R.me ? lerp(0.3, 0.05, skill) : lerp(0.2, 0.08, skill);
    const W = widthAt(T, R.s), lim = W - 1.2;
    const look = R.v * lerp(0.9, 1.5, skill) + 14;
    let best = R.u, bestC = 1e9;
    const k = curveAt(T, R.s + 30);
    const bo = this.boss;
    const div = divAt(T, R.s + 20) || divAt(T, R.s + look * 0.5);
    for (let cu = -lim; cu <= lim + 0.01; cu += 0.8) {
      let c = Math.abs(cu - R.u) * 0.22;
      c -= k * cu * 300 * (R.me ? 1 : 0.6);
      if (div && Math.abs(cu) < 1.8) c += 60;
      const hz = this.laneCost(R, cu, look);
      c += hz;
      for (const O of this.riders) {
        if (O === R || O.out || O.crash > 0) continue;
        const g = O.s - R.s;
        if (g > 3 && g < 34 && Math.abs(O.u - cu) < 1.0) c -= 4;
        if (g > -2 && g < 12 && Math.abs(O.u - cu) < 1.6) c += O.roll > 0 ? 25 : 5;
      }
      if (bo && R.me && bo.phase === "vuln" && this.boosting(R)) c -= Math.max(0, 34 - Math.abs(cu - bo.u) * 12);
      if (c < bestC) { bestC = c; best = cu; }
    }
    if (!R.me || skill < 1) { R.noise += (this.r.range(-1, 1) - R.noise) * 0.3; best += R.noise * (1 - skill) * (R.me ? 1.4 : 2.2); }
    R.uT = clamp(best, -lim, lim);
    // BARREL ROLL: through a laser fence or mines it can't steer round, through a roll gate, or into a rival alongside
    if (R.rollCd <= 0) {
      let why = 0, dir = Math.sign(best - R.u) || (R.u > 0 ? -1 : 1);
      if (this.spinSaves(R, R.uT, ROLL_T - 0.06)) why = 1;
      if (!why) eachObj(T, R.s + R.v * 0.08, R.s + R.v * 0.32, (o, abs) => {
        if (o.k === "rollgate" && Math.abs(o.u - R.uT) < o.w && (R.me ? this.r.next() < 0.4 + 0.6 * skill : this.r.next() < 0.5 * skill)) { why = 2; dir = Math.sign(o.u - R.u) || 1; void abs; return true; }
      });
      if (!why && !R.me && R.aggro > 0.4 && d.d > 0.25) {
        for (const O of this.riders) {
          if (O === R || O.out || O.crash > 0 || O.ghost > 0) continue;
          if (Math.abs(O.s - R.s) < 1.6 && Math.abs(O.u - R.u) < 2.6 && Math.abs(O.u - R.u) > 0.5 && this.r.next() < 0.25 * R.aggro) { why = 3; dir = Math.sign(O.u - R.u); break; }
        }
      }
      if (why) this.roll(dir, R);
    }
  }
  /** would a barrel roll now carry R through what's in lane cu over the next `win` seconds (lasers, mines)? */
  private spinSaves(R: Rider, cu: number, win: number): boolean {
    let hit = false, saved = true;
    eachObj(this.T, R.s, R.s + R.v * win, (o, abs) => {
      if (!o.alive) return;
      const ta = (abs - R.s) / Math.max(10, R.v);
      if (o.k === "laser") { const sd = laserSide(o, this.time + ta); if (sd === 0 || (sd === -1 && cu < 0.6) || (sd === 1 && cu > -0.6)) { hit = true; if (ta > ROLL_T - 0.05) saved = false; } }
      else if (o.k === "mine" && Math.abs(o.u - cu) < o.w + 1) { hit = true; if (ta > ROLL_T - 0.05) saved = false; }
      else if (o.k !== "orb" && o.k !== "pad" && o.k !== "arch" && o.k !== "rollgate" && o.k !== "strip" && o.k !== "repair" && o.k !== "check" && o.k !== "slick") {
        const out = { u: 0 };
        const fake = { ...R, u: cu } as Rider;
        const save = this.time; this.time += ta;
        if (this.blocking(o, fake, out)) saved = false;
        this.time = save;
      }
    });
    return hit && saved;
  }

  /** how bad is lane cu for rider R over the next `look` metres */
  private laneCost(R: Rider, cu: number, look: number): number {
    const T = this.T;
    let c = 0;
    const s0 = R.s, s1 = R.s + look;
    const v = Math.max(20, R.v + (R.vt - R.v) * 0.5);
    /** where the ship will be across the track after ta seconds of steering towards cu */
    const at = (ta: number) => { const du = cu - R.u, cap = LAT * ta; return R.u + clamp(du * (1 - Math.exp(-LAT_K * ta)), -cap, cap); };
    /** what is close in time matters most (the next think will re-plan what is further away) */
    const wt = (ta: number) => (ta < 0.45 ? 1 : Math.exp(-(ta - 0.45) / 0.45));
    // open edges
    for (let q = s0 + 6; q < s1; q += 10) {
      const wq = widthAt(T, q), ue = at((q - s0) / v);
      if (Math.abs(ue) > wq - 1.1 && !railAt(T, q, Math.sign(ue))) c += 60 * wt((q - s0) / v);
    }
    const spinOk = (ta: number) => R.roll > ta || (R.rollCd <= 0 && ta < ROLL_T);
    /** in the way at any moment while the ship passes it (it moves across the track while it goes by) */
    const hits = (ta: number, ou: number, r: number) => Math.abs(at(ta) - ou) < r || Math.abs(at(ta + 0.035) - ou) < r || Math.abs(at(Math.max(0, ta - 0.035)) - ou) < r;
    eachObj(T, s0 - 3, s1, (o, abs) => {
      if (!o.alive) return;
      const ta = Math.max(0, (abs - s0) / v), t = this.time + ta;
      const near = wt(ta), ue = at(ta);
      switch (o.k) {
        case "pad": if (Math.abs(cu - o.u) < o.w) c -= 7; break;
        case "arch": if (Math.abs(cu - o.u) < o.w - 0.4) c -= this.def.type === "rings" ? 18 : 10; break;
        case "orb": if (R.me && Math.abs(cu - o.u) < 1.2) c -= this.def.type === "rings" ? 3 : 1; break;
        case "repair": if (R.me && Math.abs(cu - o.u) < 1.2) c -= this.hull < 3 ? 14 : 4; break;
        case "rollgate": if (Math.abs(cu - o.u) < o.w) c -= this.def.type === "rings" ? 10 : 4; break;
        case "strip": if (Math.abs(cu - o.u) < o.w - 0.5 && abs - o.l < s0 + 40) c -= 6; break;
        case "slick": if (Math.abs(ue - o.u) < o.w) c += 4; break;
        case "mine": if (hits(ta, o.u, o.w + 1.1)) c += (spinOk(ta) ? 30 : 140) * near; break;
        case "pylon": if (hits(ta, o.u, o.w + 1.1)) c += 140 * near; break;
        case "geyser": {
          // will it be blowing when I get there (or a moment either side)?
          let hot = false;
          for (const e of [-0.22, -0.11, 0, 0.11, 0.22]) if (geyserState(o, t + e) === 2) hot = true;
          if (hot && hits(ta, o.u, o.w + 1.1)) c += 140 * near;
          break;
        }
        case "rock": {
          let hot = false;
          for (const e of [-0.2, -0.1, 0, 0.12, 0.24]) { const st = rockState(o, t + e); if (st.st === 3 || (st.st === 2 && st.k > 0.6)) hot = true; }
          if (hot && hits(ta, o.u, o.w + 1.15)) c += 140 * near;
          break;
        }
        case "crusher": {
          let hot = false;
          for (const e of [-0.22, -0.11, 0, 0.12, 0.24]) if (crusherH(o, t + e) < 0.5) hot = true;
          if (hot && hits(ta, o.u, o.w + 1.0)) c += 150 * near;
          break;
        }
        case "laser": {
          let hot = false;
          for (const e of [-0.08, 0, 0.1, 0.2]) { const sd = laserSide(o, t + e); if (sd === 0 || (sd === -1 && ue < 0.6) || (sd === 1 && ue > -0.6)) hot = true; }
          if (hot) c += (spinOk(ta) ? 35 : 150) * near;
          break;
        }
      }
    });
    return c;
  }
}
