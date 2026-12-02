// Honk Out — a stage in play. The lots stand one after another up the street; you clear them in turn. Tap a car: if
// its way ahead is clear it drives off the lot, round the road and noses into a free pickup bay; if not, it lurches
// forward, bumps the car in its way and rolls back. Passengers come up the queue one by one and walk to a car of
// their colour; a full car honks, backs out and drives off. When every bay is taken and the next passenger has no
// car to go to, that's a JAM: a heart is lost and the emptiest car is towed back to its spot. Plain data; the
// renderer and the session read it.
import { Rng, clamp, hash } from "./core";
import { LANDS, type Land } from "./lands";
import type { PStyle } from "./models";
import { DIRS, VIP_COLOR, cellsOf, makeLot, pathOf, type LotData, type PCar } from "./puzzle";
import type { StageDef } from "./stages";

export const SPACING = 30;
/** the ring road's lane (from the lot edge), where the bays sit and where the queue stands (north of the lane) */
export const LANE = 1.15, BAY_DZ = 2.0, Q_DZ = 4.3;
const SPEED = 7.5;

export interface Car extends PCar {
  lot: number;
  state: "parked" | "bump" | "drive" | "bay" | "leave" | "gone" | "tow";
  px: number; pz: number; py: number; yaw: number;
  home: { px: number; pz: number; yaw: number };
  path: { x: number; z: number }[]; pi: number; v: number; reverse: boolean;
  t: number; bay: number; riders: number; booked: number;
  awake: boolean; bumpD: number; shake: number; mood: "idle" | "angry" | "happy" | "sleep"; moodT: number;
  coinsOnWay: number[];
}
export interface Person { id: number; color: number; style: PStyle; seed: number; x: number; z: number; tx: number; tz: number; state: "queue" | "walk" | "in"; car: Car | null; t: number; hop: number }
export interface Bay { x: number; z: number; car: Car | null }
export interface Traffic { s: number; v: number; color: string; x: number; z: number; yaw: number; honk: number }
export interface Lot { data: LotData; oz: number; cars: Car[]; coins: { x: number; y: number; got: boolean }[]; cones: { x: number; y: number }[]; bays: Bay[]; queue: Person[]; boarding: Person[]; cleared: boolean; w: number; h: number }
export type WorldEvent =
  | { t: "tap"; car: Car } | { t: "wake"; car: Car } | { t: "locked"; car: Car } | { t: "noBay"; car: Car }
  | { t: "bump"; car: Car; by: Car | null; x: number; z: number } | { t: "exit"; car: Car } | { t: "park"; car: Car }
  | { t: "board"; car: Car; p: Person } | { t: "full"; car: Car; combo: number } | { t: "coin"; x: number; z: number }
  | { t: "unlock"; car: Car } | { t: "jam"; car: Car | null } | { t: "crash"; car: Car; x: number; z: number }
  | { t: "lotClear"; lot: number } | { t: "goal" } | { t: "outOfMoves" } | { t: "timeUp" } | { t: "dead" };

export class World {
  def: StageDef; land: Land; street: Land; rng: Rng;
  lots: Lot[] = [];
  lotI = 0;
  /** x of the avenue that runs past every lot (full cars drive off up it) */
  xa = 8;
  hearts: number; maxHearts: number;
  moves = 0; movesMax: number;
  time: number; timeMax: number;
  coins = 0; vips = 0; combo = 0; comboT = -99; progress = 0;
  coinsGot = 0;
  carsOut = 0; ridersOut = 0;
  traffic: Traffic[] = [];
  events: WorldEvent[] = [];
  done = false;
  t = 0;
  /** input allowed (not between lots, not after a jam for a moment) */
  active = true;
  auto = false;
  private boardT = 0; private nextP = 1; private jamT = 0;

  constructor(def: StageDef, salt = 0) {
    this.def = def; this.land = LANDS[def.land]; this.street = LANDS[def.land2];
    this.rng = new Rng(hash(def.n, 0x4a7, salt));
    this.hearts = this.maxHearts = def.hearts;
    this.movesMax = def.moves; this.time = this.timeMax = def.time;
    this.xa = Math.max(...def.lots.map((l) => l.w)) / 2 + LANE * 2 + 2.3;
    def.lots.forEach((spec, i) => this.lots.push(this.buildLot(i, makeLot(spec, this.land.vehicles, hash(def.n, i, salt, 77)))));
    // targets that depend on what the lots really hold
    if (def.goal === "vip") def.target = Math.max(1, this.lots.reduce((s, l) => s + l.cars.filter((c) => c.color === VIP_COLOR).reduce((k, c) => k + c.seats, 0), 0));
    if (def.goal === "coins") def.target = Math.max(1, Math.round(this.lots.reduce((s, l) => s + l.coins.length, 0) * 0.8));
    this.openLot(0);
  }

  // ---------------------------------------------------------------- lots
  private buildLot(i: number, data: LotData): Lot {
    const L: Lot = { data, oz: -i * SPACING, cars: [], coins: data.coins.map((c) => ({ ...c, got: false })), cones: data.cones, bays: [], queue: [], boarding: [], cleared: false, w: data.w, h: data.h };
    for (const c of data.cars) {
      const { x, z } = this.carCentre(L, c);
      const yaw = yawOf(c.dir);
      L.cars.push({ ...c, lot: i, state: "parked", px: x, pz: z, py: 0, yaw, home: { px: x, pz: z, yaw }, path: [], pi: 0, v: 0, reverse: false, t: 0, bay: -1, riders: 0, booked: 0, awake: !c.sleepy, bumpD: 0, shake: 0, mood: c.sleepy ? "sleep" : "idle", moodT: 0, coinsOnWay: [] });
    }
    const z0 = this.laneZ0(L);
    for (let b = 0; b < data.bays; b++) L.bays.push({ x: (b - (data.bays - 1) / 2) * 1.32, z: z0 - BAY_DZ, car: null });
    return L;
  }
  /** a lot's people walk up to its queue */
  private openLot(i: number) {
    this.lotI = i;
    const L = this.lots[i], r = this.rng;
    L.queue = L.data.queue.map((color) => ({ id: this.nextP++, color, style: color === VIP_COLOR ? "king" : r.pick(this.land.people), seed: r.int(1, 1e6), x: 0, z: 0, tx: 0, tz: 0, state: "queue", car: null, t: 0, hop: 0 }));
    L.queue.forEach((p, k) => { const q = this.queueSpot(L, k); p.x = q.x - 6 - k * 0.3; p.z = q.z; p.tx = q.x; p.tz = q.z; });
    // traffic on this lot's ring road
    this.traffic = [];
    if (this.def.traffic) {
      const per = this.perimeter(L), n = 2 + Math.round(this.def.d * 2);
      for (let k = 0; k < n; k++) this.traffic.push({ s: (per * k) / n, v: 3.2 + this.def.d * 1.6, color: r.pick(["#e8e8f0", "#8a8a9a", "#3a3a4a", "#c8a050"]), x: 0, z: 0, yaw: 0, honk: 0 });
    }
    this.active = true;
  }
  get lot() { return this.lots[this.lotI]; }
  carCentre(L: { w: number; h: number; oz: number }, c: { x: number; y: number; dir: number; len: number }) {
    const cells = cellsOf(c);
    let x = 0, z = 0;
    for (const [cx, cy] of cells) { x += cx - L.w / 2 + 0.5; z += cy - L.h / 2 + 0.5; }
    return { x: x / cells.length, z: L.oz + z / cells.length };
  }
  cellWorld(L: Lot, gx: number, gy: number) { return { x: gx - L.w / 2 + 0.5, z: L.oz + gy - L.h / 2 + 0.5 }; }
  laneZ0(L: { h: number; oz: number }) { return L.oz - L.h / 2 - LANE; }
  queueSpot(L: Lot, k: number) {
    // two rows snake back and forth by the bus stop; the rest of the line trails off to the west
    const x0 = L.bays[L.bays.length - 1].x + 1.6, z = this.laneZ0(L) - Q_DZ;
    if (k < 14) return { x: x0 - k * 0.52, z };
    if (k < 28) return { x: x0 - 13 * 0.52 + (k - 14) * 0.52, z: z - 0.62 };
    return { x: x0 - (k - 28) * 0.52, z: z - 1.24 };
  }
  private perimeter(L: Lot) { return 2 * (L.w + 2 * LANE) + 2 * (L.h + 2 * LANE); }
  /** a point on the ring road (counter-clockwise from the north-west corner) */
  ringPoint(L: Lot, s: number) {
    const x0 = -L.w / 2 - LANE, x1 = L.w / 2 + LANE, z0 = this.laneZ0(L), z1 = L.oz + L.h / 2 + LANE;
    const a = x1 - x0, b = z1 - z0;
    s = ((s % (2 * (a + b))) + 2 * (a + b)) % (2 * (a + b));
    if (s < b) return { x: x0, z: z0 + s, yaw: -Math.PI / 2 };
    s -= b; if (s < a) return { x: x0 + s, z: z1, yaw: 0 };
    s -= a; if (s < b) return { x: x1, z: z1 - s, yaw: Math.PI / 2 };
    s -= b; return { x: x1 - s, z: z0, yaw: Math.PI };
  }

  // ---------------------------------------------------------------- input
  /** the parked car on (or nearest to) a ground point */
  carAt(x: number, z: number): Car | null {
    const L = this.lot;
    let best: Car | null = null, bd = 0.85;
    for (const c of L.cars) {
      if (c.state !== "parked" && c.state !== "bump") continue;
      for (const [cx, cy] of cellsOf(c)) { const p = this.cellWorld(L, cx, cy); const d = Math.max(Math.abs(p.x - x), Math.abs(p.z - z)); if (d < bd) { bd = d; best = c; } }
    }
    return best;
  }
  tap(c: Car) {
    if (!this.active || this.done || c.state !== "parked") return;
    const L = this.lot;
    this.events.push({ t: "tap", car: c });
    if (!c.awake) { c.awake = true; c.mood = "idle"; this.events.push({ t: "wake", car: c }); return; }
    if (c.locked) { c.shake = 0.4; this.events.push({ t: "locked", car: c }); return; }
    // what's in the way?
    const occ = this.occupancy(L);
    let free = 0, by: Car | null = null, blocked = false;
    for (const [px, py] of pathOf(c, L.w, L.h)) { const o = occ[py * L.w + px]; if (o !== -1) { blocked = true; by = o >= 0 ? L.cars.find((k) => k.id === o) ?? null : null; break; } free++; }
    if (blocked) {
      this.useMove();
      c.state = "bump"; c.t = 0; c.bumpD = free + 0.28; c.mood = "angry"; c.moodT = 1.2;
      const [dx, dy] = DIRS[c.dir];
      this.events.push({ t: "bump", car: c, by, x: c.px + dx * (free + c.len / 2), z: c.pz + dy * (free + c.len / 2) });
      if (by) by.shake = 0.5;
      return;
    }
    const bay = L.bays.findIndex((b) => !b.car);
    if (bay < 0) { c.shake = 0.4; this.events.push({ t: "noBay", car: c }); return; }
    this.useMove();
    L.bays[bay].car = c; c.bay = bay;
    c.state = "drive"; c.mood = "happy"; c.moodT = 1;
    c.path = this.routeToBay(L, c, L.bays[bay]); c.pi = 0; c.v = 1;
    // coins on the way out
    c.coinsOnWay = [];
    pathOf(c, L.w, L.h).forEach(([px, py]) => { const k = L.coins.findIndex((q) => !q.got && q.x === px && q.y === py); if (k >= 0) c.coinsOnWay.push(k); });
    this.events.push({ t: "exit", car: c });
    if (c.key) for (const o of L.cars) if (o.locked && o.state === "parked") { o.locked = false; o.shake = 0.5; this.events.push({ t: "unlock", car: o }); }
  }
  private useMove() {
    this.moves++;
    if (this.movesMax && this.moves >= this.movesMax && !this.lotDone(this.lot)) { this.events.push({ t: "outOfMoves" }); this.loseHeart(); this.movesMax += Math.max(4, Math.round(this.def.moves * 0.2)); }
  }
  /** which car (or a cone: −2) stands on every cell of the lot */
  occupancy(L: Lot) {
    const occ = new Int16Array(L.w * L.h).fill(-1);
    for (const k of L.cones) occ[k.y * L.w + k.x] = -2;
    for (const c of L.cars) if (c.state === "parked" || c.state === "bump" || c.state === "tow") for (const [cx, cy] of cellsOf(c)) occ[cy * L.w + cx] = c.id;
    return occ;
  }
  private routeToBay(L: Lot, c: Car, bay: Bay) {
    const x0 = -L.w / 2 - LANE, x1 = L.w / 2 + LANE, z0 = this.laneZ0(L), z1 = L.oz + L.h / 2 + LANE;
    const pts: { x: number; z: number }[] = [];
    const [dx, dy] = DIRS[c.dir];
    // straight out to the lane
    if (dx > 0) pts.push({ x: x1, z: c.pz }, { x: x1, z: z0 });
    else if (dx < 0) pts.push({ x: x0, z: c.pz }, { x: x0, z: z0 });
    else if (dy < 0) pts.push({ x: c.px, z: z0 });
    else { const side = c.px >= 0 ? x1 : x0; pts.push({ x: c.px, z: z1 }, { x: side, z: z1 }, { x: side, z: z0 }); }
    pts.push({ x: bay.x, z: z0 }, { x: bay.x, z: bay.z });
    return pts;
  }

  // ---------------------------------------------------------------- the step
  step(dt: number) {
    this.t += dt;
    const L = this.lot;
    if (this.timeMax && this.active && !this.done) {
      this.time -= dt;
      if (this.time <= 0) { this.events.push({ t: "timeUp" }); this.loseHeart(); this.time = Math.max(20, this.timeMax * 0.25); }
    }
    for (const c of L.cars) this.moveCar(L, c, dt);
    this.moveTraffic(L, dt);
    this.people(L, dt);
    // a jam: every bay taken, nobody can board, and the front passenger has nobody to go to
    if (this.jamT > 0) this.jamT -= dt;
    else if (L.queue.length && this.active && !this.done) {
      const allBays = L.bays.every((b) => b.car);
      const front = L.queue[0];
      const someoneCanBoard = L.bays.some((b) => b.car && b.car.color === front.color && b.car.booked < b.car.seats);
      const settled = L.bays.every((b) => !b.car || b.car.state === "bay");
      if (allBays && settled && !someoneCanBoard && L.boarding.length === 0) this.jam(L);
    }
    if (!L.cleared && this.lotDone(L)) {
      L.cleared = true;
      this.events.push({ t: "lotClear", lot: this.lotI });
      if (this.def.goal !== "coins" && this.def.goal !== "vip" && this.def.goal !== "combo") this.progress++;
      if (this.goalMet()) this.finish();
      else { this.active = false; }
    }
  }
  /** the session calls this when the camera has reached the next lot */
  nextLot(): boolean {
    if (this.lotI + 1 >= this.lots.length) {
      // goals that count something else keep the street going with a fresh lot
      const spec = this.def.lots[this.def.lots.length - 1];
      this.lots.push(this.buildLot(this.lots.length, makeLot(spec, this.land.vehicles, hash(this.def.n, this.lots.length, 991))));
    }
    this.openLot(this.lotI + 1);
    return true;
  }
  lotDone(L: Lot) { return L.cars.every((c) => c.state === "gone") && L.queue.length === 0 && L.boarding.length === 0; }
  goalMet() {
    const d = this.def;
    switch (d.goal) {
      case "coins": return this.coins >= d.target;
      case "vip": return this.vips >= d.target;
      case "combo": return this.progress >= d.target;
      case "boss": return this.lots.every((l) => l.cleared);
      default: return this.progress >= d.target;
    }
  }
  finish() { if (!this.done) { this.done = true; this.active = false; this.events.push({ t: "goal" }); } }
  private loseHeart() {
    if (this.done) return;
    this.hearts--;
    if (this.hearts <= 0) { this.active = false; this.events.push({ t: "dead" }); }
  }
  private jam(L: Lot) {
    // tow back the emptiest car in a bay
    let pick: Car | null = null;
    for (const b of L.bays) if (b.car && (!pick || b.car.booked < pick.booked)) pick = b.car;
    this.events.push({ t: "jam", car: pick });
    this.jamT = 1.2;
    this.loseHeart();
    if (pick) this.towBack(L, pick);
  }
  private towBack(L: Lot, c: Car) {
    // its riders get off again, to the front of the queue
    const back: Person[] = [];
    for (let i = 0; i < c.riders; i++) back.push({ id: this.nextP++, color: c.color, style: c.color === VIP_COLOR ? "king" : this.rng.pick(this.land.people), seed: this.rng.int(1, 1e6), x: c.px, z: c.pz, tx: 0, tz: 0, state: "queue", car: null, t: 0, hop: 0 });
    // anyone still walking over to it goes back to the line too
    for (let i = L.boarding.length - 1; i >= 0; i--) { const p = L.boarding[i]; if (p.car === c) { L.boarding.splice(i, 1); p.state = "queue"; p.car = null; back.push(p); } }
    L.queue.unshift(...back);
    if (c.bay >= 0) L.bays[c.bay].car = null;
    c.bay = -1; c.riders = 0; c.booked = 0;
    c.state = "tow"; c.t = 0; c.path = [{ x: c.px, z: c.pz }]; c.mood = "angry"; c.moodT = 1.5;
  }
  private moveCar(L: Lot, c: Car, dt: number) {
    c.shake = Math.max(0, c.shake - dt * 1.6);
    if (c.moodT > 0) { c.moodT -= dt; if (c.moodT <= 0 && c.mood !== "sleep") c.mood = c.awake ? "idle" : "sleep"; }
    switch (c.state) {
      case "bump": {
        c.t += dt / 0.55;
        const k = c.t < 0.5 ? Math.sin((c.t / 0.5) * Math.PI / 2) : Math.cos(((c.t - 0.5) / 0.5) * Math.PI / 2);
        const [dx, dy] = DIRS[c.dir];
        c.px = c.home.px + dx * c.bumpD * k; c.pz = c.home.pz + dy * c.bumpD * k;
        if (c.t >= 1) { c.state = "parked"; c.px = c.home.px; c.pz = c.home.pz; }
        break;
      }
      case "drive": case "leave": {
        if (c.pi >= c.path.length) { this.arrive(L, c); break; }
        c.v = Math.min(SPEED, c.v + dt * 14);
        let move = c.v * dt * (c.reverse ? 0.55 : 1);
        while (move > 0 && c.pi < c.path.length) {
          const p = c.path[c.pi], dx = p.x - c.px, dz = p.z - c.pz, d = Math.hypot(dx, dz);
          if (d <= move) { c.px = p.x; c.pz = p.z; move -= d; c.pi++; continue; }
          c.px += (dx / d) * move; c.pz += (dz / d) * move; move = 0;
          let want = Math.atan2(-dz, dx);
          if (c.reverse) want += Math.PI;
          let da = want - c.yaw; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
          c.yaw += da * Math.min(1, dt * 12);
        }
        // coins under the wheels
        if (c.coinsOnWay.length && c.state === "drive") for (let i = c.coinsOnWay.length - 1; i >= 0; i--) { const q = L.coins[c.coinsOnWay[i]], p = this.cellWorld(L, q.x, q.y); if (Math.hypot(p.x - c.px, p.z - c.pz) < 0.6) { q.got = true; this.coins++; this.coinsGot++; c.coinsOnWay.splice(i, 1); this.events.push({ t: "coin", x: p.x, z: p.z }); if (this.def.goal === "coins") { this.progress = this.coins; if (this.coins >= this.def.target) this.finish(); } } }
        // traffic
        if (c.state === "drive" && this.traffic.length && (Math.abs(c.px) > L.w / 2 + 0.3 || Math.abs(c.pz - L.oz) > L.h / 2 + 0.3)) {
          for (const tr of this.traffic) if (Math.hypot(tr.x - c.px, tr.z - c.pz) < 0.9) {
            this.events.push({ t: "crash", car: c, x: c.px, z: c.pz });
            tr.honk = 1; tr.s -= 1.5;
            this.loseHeart();
            this.towBack(L, c);
            break;
          }
        }
        break;
      }
      case "tow": {
        c.t += dt / 0.9;
        const k = Math.min(1, c.t), from = c.path[0];
        c.px = from.x + (c.home.px - from.x) * k; c.pz = from.z + (c.home.pz - from.z) * k;
        c.py = Math.sin(k * Math.PI) * 2.2;
        let da = c.home.yaw - c.yaw; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
        c.yaw += da * Math.min(1, dt * 6);
        if (k >= 1) { c.state = "parked"; c.py = 0; c.yaw = c.home.yaw; c.px = c.home.px; c.pz = c.home.pz; }
        break;
      }
      default: break;
    }
  }
  private arrive(L: Lot, c: Car) {
    if (c.state === "drive") { c.state = "bay"; c.yaw = Math.PI / 2; c.v = 0; this.events.push({ t: "park", car: c }); return; }
    if (c.state === "leave") {
      if (c.reverse) {
        // backed out: now drive off up the street
        c.reverse = false;
        const z0 = this.laneZ0(L), ax = this.xa - 0.5;
        c.path = [{ x: ax - 0.6, z: z0 }, { x: ax, z: z0 - 0.8 }, { x: ax, z: z0 - 36 }]; c.pi = 0;
      } else c.state = "gone";
    }
  }
  private moveTraffic(L: Lot, dt: number) {
    for (const tr of this.traffic) {
      tr.s += tr.v * dt; tr.honk = Math.max(0, tr.honk - dt);
      const p = this.ringPoint(L, tr.s);
      // keep out of the lane right in front of the bays while a car pulls in
      tr.x = p.x; tr.z = p.z; tr.yaw = p.yaw;
    }
  }

  // ---------------------------------------------------------------- passengers
  private people(L: Lot, dt: number) {
    // the queue shuffles forward
    L.queue.forEach((p, k) => { const q = this.queueSpot(L, k); p.tx = q.x; p.tz = q.z; this.walk(p, dt, 2.6); p.t += dt; });
    // the front passenger heads for a car of their colour
    this.boardT -= dt;
    if (this.boardT <= 0 && L.queue.length) {
      const p = L.queue[0];
      const bay = L.bays.find((b) => b.car && b.car.state === "bay" && b.car.color === p.color && b.car.booked < b.car.seats);
      if (bay && bay.car) {
        this.boardT = 0.16;
        L.queue.shift();
        p.state = "walk"; p.car = bay.car; bay.car.booked++;
        L.boarding.push(p);
      }
    }
    for (let i = L.boarding.length - 1; i >= 0; i--) {
      const p = L.boarding[i], c = p.car!;
      p.tx = c.px + 0.52; p.tz = c.pz - 0.15;
      p.t += dt;
      if (this.walk(p, dt, 4.2) < 0.25) {
        // hop in
        L.boarding.splice(i, 1);
        p.state = "in";
        c.riders++;
        c.shake = 0.25;
        this.events.push({ t: "board", car: c, p });
        if (c.color === VIP_COLOR) { this.vips++; if (this.def.goal === "vip") { this.progress = this.vips; if (this.vips >= this.def.target) this.finish(); } }
        if (c.riders >= c.seats) this.full(L, c);
      }
    }
  }
  private walk(p: Person, dt: number, v: number) {
    const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz);
    if (d > 0.01) { const m = Math.min(d, v * dt); p.x += (dx / d) * m; p.z += (dz / d) * m; p.hop += dt * 10 * (m > 0 ? 1 : 0); }
    return d;
  }
  private full(L: Lot, c: Car) {
    this.combo = this.t - this.comboT < 6 ? this.combo + 1 : 1; this.comboT = this.t;
    this.carsOut++; this.ridersOut += c.riders;
    if (this.def.goal === "combo") { this.progress = Math.max(this.progress, this.combo); if (this.progress >= this.def.target) this.finish(); }
    if (this.timeMax) this.time = Math.min(this.timeMax, this.time + 2.5);
    this.events.push({ t: "full", car: c, combo: this.combo });
    L.bays[c.bay].car = null;
    c.state = "leave"; c.reverse = true; c.v = 1; c.mood = "happy"; c.moodT = 3;
    c.path = [{ x: L.bays[c.bay].x, z: this.laneZ0(L) }]; c.pi = 0;
    c.bay = -1;
  }

  /** autopilot (title screen, preview clips): taps a car that can leave, preferring the queue's front colour */
  autoplay() {
    if (!this.active || this.done) return;
    const L = this.lot;
    if (!L.bays.some((b) => !b.car)) return;
    const occ = this.occupancy(L);
    const front = L.queue[0]?.color;
    const free = (c: Car) => pathOf(c, L.w, L.h).every(([px, py]) => occ[py * L.w + px] === -1);
    const want = L.cars.filter((c) => c.state === "parked" && !c.locked && free(c));
    if (!want.length) return;
    const good = want.find((c) => c.color === front) ?? want.find((c) => L.queue.some((p) => p.color === c.color)) ?? want[0];
    if (this.traffic.length) { const near = this.traffic.some((tr) => Math.hypot(tr.x - good.px, tr.z - good.pz) < 4); if (near) return; }
    this.tap(good);
  }
}

export const yawOf = (dir: number) => (dir === 0 ? Math.PI / 2 : dir === 1 ? 0 : dir === 2 ? -Math.PI / 2 : Math.PI);
export { clamp };
