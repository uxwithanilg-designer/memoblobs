// Cliffhanger Coach's road: one endless winding mountain road per stage, built a sample every two metres ahead of the
// coach — eased bends (tight hairpins on the passes), smooth climbs and dips, banked turns, bridges over gorges and sea
// inlets, and straight, flat bays at every stop where a little town sits by the road. Each side of the road has its
// own shape that changes as you go — a rock wall, a cliff dropping to the sea (with a guard rail), rolling hills, or a
// flat town — and the land around the road is worked out from the nearest point of the road, so the terrain always
// meets the road cleanly. The road never crosses itself: it may swing up to sixty degrees off the stage's direction.
import type { Region } from "./regions";
import type { StagePlan } from "./stages";
import { clamp, fbm, rng, smooth } from "./rng";

export const DS = 2, HW = 4, SH = 1.3, EDGE = HW + SH, LANE = 1.75, INFL = 230;
const CAP = 4096, MASK = CAP - 1, NP = 7, MAXDEV = 1.05;
// side params: wall, drop, slope, town, wall height, rail, tilt
const P_WALL = 0, P_DROP = 1, P_SLOPE = 2, P_TOWN = 3, P_H = 4, P_RAIL = 5, P_TILT = 6;

export interface StopInfo { id: number; s: number; leg: number; terminal: boolean; depart: boolean; slot: boolean; label: number }
export interface RoadPt { x: number; z: number; y: number; psi: number; k: number; bank: number; br: number }
export interface TerrainQ { h: number; a: number; u: number; wall: number; town: number; drop: number; yq: number; br: number; near: boolean }
export const roadPt = (): RoadPt => ({ x: 0, z: 0, y: 0, psi: 0, k: 0, bank: 0, br: 0 });

export class Road {
  readonly x = new Float64Array(CAP); readonly z = new Float64Array(CAP); readonly y = new Float64Array(CAP); readonly psi = new Float64Array(CAP);
  readonly k = new Float32Array(CAP); readonly bank = new Float32Array(CAP); readonly br = new Float32Array(CAP);
  readonly L = new Float32Array(CAP * NP); readonly R = new Float32Array(CAP * NP);
  readonly corr = new Uint8Array(CAP);
  first = 0; head = 0;
  readonly stops: StopInfo[] = [];
  /** where each leg starts and ends (arc length); the boss leg runs on until the boss is beaten */
  readonly legS: number[] = []; readonly legE: number[] = [];
  readonly floorY: number; readonly bedY: number; readonly region: Region;
  readonly slotsFrom: number;
  private gx = 0; private gz = 0; private gy: number; private gpsi: number; private gk = 0; private kT = 0; private segLeft = 0; private grade = 0; private gT = 0; private gLeft = 0;
  private curL = new Float32Array(NP); private curR = new Float32Array(NP); private tgtL = new Float32Array(NP); private tgtR = new Float32Array(NP); private keyLeft = 0;
  private brOn = false; private brLeft = 0; private brCur = 0;
  private R0: () => number; readonly seed: number; private axis: number; private hill: number;
  constructor(readonly plan: StagePlan, readonly startLeg: number) {
    this.region = plan.region; this.axis = plan.axis; this.gpsi = plan.axis; this.seed = plan.seed + startLeg * 101;
    this.R0 = rng(this.seed); this.hill = plan.region.hill;
    const rg = plan.region;
    this.floorY = rg.floor === "dry" ? rg.roadY[0] - 28 : 0;
    this.bedY = rg.floor === "sea" ? -7 : rg.floor === "lava" ? -5 : rg.floor === "cloud" ? -60 : this.floorY;
    this.gy = (rg.roadY[0] + rg.roadY[1]) / 2;
    // legs and stops: the coach starts at the departure stop
    let s = 120; let id = 0, label = 1;
    this.stops.push({ id: id++, s, leg: startLeg, terminal: false, depart: true, slot: false, label: 0 });
    const SR = rng(this.seed + 7);
    for (let li = startLeg; li < plan.legs.length; li++) {
      const leg = plan.legs[li]; this.legS[li] = s; this.legE[li] = s + leg.len;
      for (let i = 0; i < leg.stops; i++) {
        const last = i === leg.stops - 1;
        const at = last ? s + leg.len : s + (leg.len * (i + 1)) / leg.stops + (SR() - 0.5) * leg.len * 0.1;
        this.stops.push({ id: id++, s: Math.round(at / DS) * DS, leg: li, terminal: last && leg.kind === "boss", depart: false, slot: false, label: label++ });
      }
      s += leg.len;
    }
    this.slotsFrom = s;
    this.curL[P_SLOPE] = this.tgtL[P_SLOPE] = 1; this.curL[P_TILT] = this.tgtL[P_TILT] = 1; this.curR[P_TOWN] = this.tgtR[P_TOWN] = 1; this.curL[P_H] = this.curR[P_H] = 20;
    // a little road behind the start
    this.gx = -Math.sin(this.axis) * 120; this.gz = -Math.cos(this.axis) * 120;
    this.ensure(2400);
  }
  get sHead() { return (this.head - 1) * DS; }
  get sFirst() { return this.first * DS; }
  /** the stop (or, past the boss leg's end, a spare terminal slot) near arc s */
  stopNear(s: number, ahead = 140, behind = 80): StopInfo | null {
    for (const st of this.stops) if (st.s - s < ahead && s - st.s < behind) return st;
    if (s > this.slotsFrom - 200) {
      const k = Math.round((s - this.slotsFrom) / 700), ss = this.slotsFrom + k * 700;
      if (k >= 1 && ss - s < ahead && s - ss < behind) return { id: -1, s: ss, leg: -1, terminal: true, depart: false, slot: true, label: 0 };
    }
    return null;
  }
  /** the next spare terminal slot at least `gap` metres past arc s */
  slotAfter(s: number, gap: number) { const k = Math.max(1, Math.ceil((s + gap - this.slotsFrom) / 700)); return this.slotsFrom + k * 700; }
  /** the leg plan index at arc s (the boss leg runs on) */
  legAt(s: number) {
    for (let li = this.startLeg; li < this.plan.legs.length; li++) if (s < this.legE[li]) return li;
    return this.plan.legs.length - 1;
  }
  /** build the road up to arc s, and forget what's far behind `keepFrom` */
  ensure(s: number, keepFrom = -1e9) {
    const want = Math.ceil(s / DS) + 1;
    while (this.head < want) this.gen();
    const drop = Math.floor(keepFrom / DS);
    if (drop > this.first) this.first = Math.min(drop, this.head - 2);
    if (this.head - this.first > CAP - 8) this.first = this.head - (CAP - 8);
  }
  private gen() {
    const i = this.head, s = i * DS, m = i & MASK, R = this.R0, rg = this.region;
    const leg = this.plan.legs[this.legAt(Math.max(0, s))];
    const st = this.stopNear(s, 150, 70);
    const corridor = !!st && Math.abs(st.s - s) < 70;
    // ---- bends: straights and eased curves, hairpins on the passes; flat and straight at the stops
    if (st) { this.kT = 0; this.segLeft = 0; }
    else if (this.segLeft <= 0) {
      const dev = this.gpsi - this.axis;
      if (R() > leg.curvy * 0.9 + 0.1) { this.kT = 0; this.segLeft = 40 + R() * 140; }
      else {
        const tight = leg.kind === "hairpin";
        const kmax = 1 / (tight ? 26 + R() * 14 : 38 + (1 - leg.curvy) * 70 + R() * 50);
        let sign = R() < 0.5 ? -1 : 1;
        if (dev > MAXDEV * 0.35) sign = -1; else if (dev < -MAXDEV * 0.35) sign = 1;
        const room = MAXDEV - sign * dev;
        const ang = Math.max(0.15, Math.min(room * 0.95, 0.4 + R() * (tight ? 1.6 : 1.1)));
        this.kT = sign * kmax; this.segLeft = Math.max(20, ang / kmax);
      }
    }
    this.segLeft -= DS;
    const dev = this.gpsi - this.axis;
    if (dev > MAXDEV && this.kT > 0) this.kT = -Math.abs(this.kT) * 0.5;
    if (dev < -MAXDEV && this.kT < 0) this.kT = Math.abs(this.kT) * 0.5;
    const rate = (leg.kind === "hairpin" ? 0.0018 : 0.0011) * DS;
    this.gk += clamp(this.kT - this.gk, -rate, rate);
    if (st && Math.abs(st.s - s) < 130) this.gk *= 0.9;
    this.gpsi += this.gk * DS;
    this.gx += Math.sin(this.gpsi) * DS; this.gz += Math.cos(this.gpsi) * DS;
    // ---- climbs and dips, kept inside the region's height band; level at the stops
    if (this.gLeft <= 0) {
      const g = 0.015 + leg.hilly * 0.055;
      const mid = (rg.roadY[0] + rg.roadY[1]) / 2, span = (rg.roadY[1] - rg.roadY[0]) / 2;
      const bias = -(this.gy - mid) / span;
      this.gT = clamp((R() * 2 - 1 + bias * 0.9) * g, -0.075, 0.075); this.gLeft = 80 + R() * 240;
    }
    this.gLeft -= DS;
    let gT = this.gT;
    if (st) gT = 0;
    if (this.gy < rg.roadY[0] && gT < 0) gT = 0.01;
    if (this.gy > rg.roadY[1] && gT > 0) gT = -0.01;
    this.grade += clamp(gT - this.grade, -0.0009 * DS, 0.0009 * DS);
    this.gy += this.grade * DS;
    // ---- the sides of the road
    this.keyLeft -= DS;
    if (this.keyLeft <= 0 && !st && !this.brOn) {
      this.keyLeft = 110 + R() * 260;
      const nextStop = this.stopNear(s, 460, 0);
      if (!nextStop && R() < leg.bridges && s > 300) { this.brOn = true; this.brLeft = 60 + R() * 150; }
      else { this.pickSide(this.tgtL, R); this.pickSide(this.tgtR, R); if (this.tgtL[P_DROP] > 0.5 && this.tgtR[P_DROP] > 0.5 && R() < 0.75) this.pickSide(this.tgtR, R, true); }
    }
    if (this.brOn) {
      this.brLeft -= DS;
      for (const t of [this.tgtL, this.tgtR]) { t.fill(0); t[P_DROP] = 1; t[P_RAIL] = 1; t[P_H] = 20; }
      if (this.brLeft <= 0) { this.brOn = false; this.keyLeft = 0; }
    }
    if (st && Math.abs(st.s - s) < 110) {
      const t = this.tgtR; t.fill(0); t[P_TOWN] = 1; t[P_H] = 14;
      const l = this.tgtL; if (l[P_DROP] > 0.5 || l[P_WALL] > 0.5) { l.fill(0); l[P_SLOPE] = 0.4; l[P_TOWN] = 0.6; l[P_H] = 14; l[P_TILT] = 1; }
    }
    this.brCur = clamp(this.brCur + (this.brOn ? 1 : -1) * (DS / 16), 0, 1);
    const kk = Math.min(1, DS / 26);
    for (let p = 0; p < NP; p++) { this.curL[p] += (this.tgtL[p] - this.curL[p]) * kk; this.curR[p] += (this.tgtR[p] - this.curR[p]) * kk; }
    // ---- store
    this.x[m] = this.gx; this.z[m] = this.gz; this.y[m] = this.gy; this.psi[m] = this.gpsi; this.k[m] = this.gk;
    this.bank[m] = clamp(this.gk * 3.2, -0.07, 0.07); this.br[m] = this.brCur; this.corr[m] = corridor ? 1 : 0;
    this.L.set(this.curL, m * NP); this.R.set(this.curR, m * NP);
    this.head++;
  }
  private pickSide(t: Float32Array, R: () => number, noDrop = false) {
    const sd = this.region.sides;
    const w = noDrop ? sd.wall + sd.slope : sd.wall + sd.drop + sd.slope;
    let r = R() * w;
    t.fill(0);
    if ((r -= sd.wall) < 0) { t[P_WALL] = 1; t[P_H] = this.region.wallH[0] + R() * (this.region.wallH[1] - this.region.wallH[0]); }
    else if (!noDrop && (r -= sd.drop) < 0) { t[P_DROP] = 1; t[P_RAIL] = 1; t[P_H] = 20; }
    else { t[P_SLOPE] = 1; t[P_H] = 16; t[P_TILT] = R() < 0.6 ? 1 : -1; }
  }
  // ---------------------------------------------------------------- reading the road
  /** the road at arc s (between samples) */
  at(s: number, o: RoadPt) {
    let f = s / DS; f = clamp(f, this.first, this.head - 1.001);
    const i = Math.floor(f), t = f - i, a = i & MASK, b = (i + 1) & MASK;
    o.x = this.x[a] + (this.x[b] - this.x[a]) * t; o.z = this.z[a] + (this.z[b] - this.z[a]) * t; o.y = this.y[a] + (this.y[b] - this.y[a]) * t;
    o.psi = this.psi[a] + (this.psi[b] - this.psi[a]) * t; o.k = this.k[a] + (this.k[b] - this.k[a]) * t; o.bank = this.bank[a] + (this.bank[b] - this.bank[a]) * t; o.br = this.br[a] + (this.br[b] - this.br[a]) * t;
    return o;
  }
  private si(s: number) { return clamp(Math.round(s / DS), this.first, this.head - 1) & MASK; }
  /** a side's shape at arc s: dir 1 right, -1 left */
  side(s: number, dir: number, p: number) { return (dir > 0 ? this.R : this.L)[this.si(s) * NP + p]; }
  rail(s: number, dir: number) { return this.side(s, dir, P_RAIL) > 0.5; }
  wall(s: number, dir: number) { return this.side(s, dir, P_WALL); }
  town(s: number, dir: number) { return this.side(s, dir, P_TOWN); }
  drop(s: number, dir: number) { return this.side(s, dir, P_DROP); }
  wallH(s: number, dir: number) { return this.side(s, dir, P_H); }
  /** world position of a point u metres right of the centre line at arc s (with the bank) */
  point(s: number, u: number, out: { x: number; y: number; z: number }, tmp: RoadPt) {
    this.at(s, tmp);
    out.x = tmp.x - Math.cos(tmp.psi) * u; out.z = tmp.z + Math.sin(tmp.psi) * u; out.y = tmp.y + u * tmp.bank;
    return out;
  }
  /** the arc length and side offset of a world point, searching near a guess */
  project(px: number, pz: number, guess: number, out: { s: number; u: number }) {
    let bi = clamp(Math.round(guess / DS), this.first, this.head - 2), bd = 1e18;
    const lo = Math.max(this.first, bi - 40), hi = Math.min(this.head - 1, bi + 40);
    for (let i = lo; i < hi; i++) {
      const m = i & MASK, dx = this.x[m] - px, dz = this.z[m] - pz, d = dx * dx + dz * dz;
      if (d < bd) { bd = d; bi = i; }
    }
    if (bi >= this.head - 1) bi = this.head - 2;
    const m = bi & MASK, n = (bi + 1) & MASK, ex = this.x[n] - this.x[m], ez = this.z[n] - this.z[m];
    let t = ((px - this.x[m]) * ex + (pz - this.z[m]) * ez) / (ex * ex + ez * ez);
    if (t < 0 && bi > this.first) { bi--; t += 1; }
    t = clamp(t, 0, 1);
    const mm = bi & MASK, nn = (bi + 1) & MASK, qx = this.x[mm] + (this.x[nn] - this.x[mm]) * t, qz = this.z[mm] + (this.z[nn] - this.z[mm]) * t, ps = this.psi[mm];
    out.s = (bi + t) * DS; out.u = (px - qx) * -Math.cos(ps) + (pz - qz) * Math.sin(ps);
    return out;
  }
  // ---------------------------------------------------------------- the land around the road
  private cand = new Int32Array(2048); private nc = 0;
  /** gather the road samples that can shape the land inside a box */
  prepare(x0: number, z0: number, x1: number, z1: number) {
    const R = INFL + 30; this.nc = 0;
    const a = Math.ceil(this.first / 4) * 4;
    for (let i = a; i < this.head - 1 && this.nc < this.cand.length; i += 4) {
      const m = i & MASK, px = this.x[m], pz = this.z[m];
      if (px > x0 - R && px < x1 + R && pz > z0 - R && pz < z1 + R) this.cand[this.nc++] = i;
    }
    return this.nc;
  }
  /** the far land, away from the road: islands in the sea, lava mounds, foothills */
  farH(px: number, pz: number) {
    const n = fbm(px * 0.0032, pz * 0.0032, 3, this.seed & 1023), f = this.region.floor;
    if (f === "sea") return this.bedY + Math.max(0, n - 0.18) * 240;
    if (f === "lava") return this.bedY + Math.max(0, n - 0.12) * 170;
    if (f === "cloud") return this.bedY + Math.max(0, n - 0.22) * 380;
    return this.floorY + (n * 0.5 + 0.4) * this.hill * 3.2;
  }
  /** the height of the land at a world point (after prepare) */
  terrain(px: number, pz: number, q: TerrainQ) {
    let bd = 1e18, bi = -1;
    const c = this.cand;
    for (let j = 0; j < this.nc; j++) {
      const m = c[j] & MASK, dx = this.x[m] - px, dz = this.z[m] - pz, d = dx * dx + dz * dz;
      if (d < bd) { bd = d; bi = c[j]; }
    }
    q.near = false; q.wall = 0; q.town = 0; q.drop = 0; q.br = 0; q.a = 999; q.u = 999;
    if (bi < 0 || bd > (INFL + 10) * (INFL + 10)) { q.h = this.farH(px, pz); q.yq = q.h; return q; }
    // refine on the segments around the nearest coarse sample
    let best = 1e18, si = bi, st = 0;
    for (let i = Math.max(this.first, bi - 5); i < Math.min(this.head - 1, bi + 5); i++) {
      const m = i & MASK, n = (i + 1) & MASK, ex = this.x[n] - this.x[m], ez = this.z[n] - this.z[m];
      const t = clamp(((px - this.x[m]) * ex + (pz - this.z[m]) * ez) / (ex * ex + ez * ez), 0, 1);
      const qx = this.x[m] + ex * t - px, qz = this.z[m] + ez * t - pz, d = qx * qx + qz * qz;
      if (d < best) { best = d; si = i; st = t; }
    }
    const m = si & MASK, n = (si + 1) & MASK;
    const qx = this.x[m] + (this.x[n] - this.x[m]) * st, qz = this.z[m] + (this.z[n] - this.z[m]) * st, ps = this.psi[m];
    const u = (px - qx) * -Math.cos(ps) + (pz - qz) * Math.sin(ps);
    const yq = this.y[m] + (this.y[n] - this.y[m]) * st, bank = this.bank[m], br = this.br[m] + (this.br[n] - this.br[m]) * st;
    const S = u > 0 ? this.R : this.L, o = m * NP;
    const wW = S[o + P_WALL], wD = S[o + P_DROP], wS = S[o + P_SLOPE], wT = S[o + P_TOWN], H = S[o + P_H], tilt = S[o + P_TILT];
    const au = Math.abs(u), a = au - EDGE;
    q.near = true; q.u = u; q.a = a; q.yq = yq; q.br = br; q.wall = wW; q.town = wT; q.drop = wD;
    let h: number;
    if (a <= 0) h = yq + u * bank - 0.4;
    else {
      const nz = fbm(px * 0.035, pz * 0.035, 2, 31);
      let sum = 0; h = 0;
      if (wW > 0.01) {
        const run = Math.max(4, H / 2.3), t = clamp((a - 1.8) / run, 0, 1), sh = t * t * (3 - 2 * t);
        const hw = yq + H * sh * (0.88 + 0.24 * nz) + Math.max(0, a - 1.8 - run) * 0.32 * (0.7 + 0.5 * nz) + (a < 1.8 ? -0.35 : 0);
        h += hw * wW; sum += wW;
      }
      if (wD > 0.01) { h += this.dropFloor(px, pz, yq, a) * wD; sum += wD; }
      if (wS > 0.01) {
        const hs = yq - 0.2 + tilt * this.hill * 2.4 * smooth(3, 80, a) + this.hill * 0.7 * nz * smooth(4, 30, a);
        h += Math.max(this.bedY + 2, hs) * wS; sum += wS;
      }
      if (wT > 0.01) {
        const ht = yq - 0.3 + smooth(42, 95, a) * (this.hill * 1.4 * (0.6 + 0.5 * nz));
        h += ht * wT; sum += wT;
      }
      h = sum > 0 ? h / sum : yq;
      const f = smooth(INFL - 90, INFL, au);
      if (f > 0) h += (this.farH(px, pz) - h) * f;
    }
    if (br > 0.001) h += (Math.min(h, this.dropFloor(px, pz, yq, Math.max(a, 30))) - h) * br;
    q.h = h;
    return q;
  }
  /** a cliff falling from the road to the sea, lava, clouds or a valley floor */
  private dropFloor(px: number, pz: number, yq: number, a: number) {
    const bottom = this.region.floor === "dry" ? this.floorY + 2 + fbm(px * 0.01, pz * 0.01, 2, 9) * this.hill * 0.8 : this.bedY;
    const fall = yq - bottom, run = Math.max(6, fall / 2.1);
    const t = clamp((a - 1.0) / run, 0, 1), sh = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const ledge = fbm(px * 0.06, pz * 0.06, 2, 5) * 2.2 * (1 - Math.abs(t - 0.5) * 2);
    return yq - 0.3 - fall * sh + ledge;
  }
}
