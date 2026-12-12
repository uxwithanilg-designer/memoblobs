// Rustbowl Derby — the match itself, as pure simulation (no drawing, no sound), so it runs the same in the browser and
// in the balance sweep. Cars are boxes on the arena floor with real momentum: they accelerate, grip and slide by the
// floor (ice slides, mud drags), spin when hit off-centre and fly off ramps. Crashes are resolved as impulses between
// the two boxes, and the damage each car takes depends on where it was hit: the front bumper is strong, the sides are
// weak, so T-boning a rival with your front end is how you win. Damage dents each corner of the car, sends parts
// flying, starts smoke and then fire, and at zero the car is wrecked. Every rival is driven by an AI that picks
// targets (the weakest, the nearest, whoever hit it last — and more and more often, you), lines up rams, turns its
// nose to meet a charge, backs out when stuck, grabs repair kits, dodges hazards and stays off open edges.
// The event types: last car standing, crash race, wreck hunt, king of the ring, survival, grudge match, hot bomb and
// the Juggernaut boss.
import { Rng, angDiff, clamp, hash, lerp } from "./core";
import { buildArena, pointIn, segDist, trackAt, trackS, type Arena, type Haz, type HazType, type Obs, type Seg } from "./arena";
import { BOSS_BODIES, CARS, PAINTS, RIVAL_NAMES, type CarModel } from "./cars";
import type { StageDef } from "./stages";

export type PickKind = "repair" | "nitro" | "armor" | "power";
export const ZONE_FRONT = 0, ZONE_REAR = 1, ZONE_LEFT = 2, ZONE_RIGHT = 3;
const GRAV = 26;

export interface Ai { side: boolean; target: Car | null; thinkT: number; aimX: number; aimZ: number; revT: number; stuckT: number; evadeT: number; boostT: number; skill: number; aggr: number; lane: number; mode: "fight" | "evade" | "repair" | "zone" | "flee" | "race"; noise: number }
export interface Car {
  i: number; me: boolean; boss: boolean; name: string; model: CarModel; col: string; col2: string;
  x: number; z: number; a: number; vx: number; vz: number; w: number; y: number; vy: number;
  hl: number; hw: number; mass: number; inv: number; invI: number;
  hp: number; max: number;
  /** damage per corner, 0..1: front, rear, left, right */
  dent: [number, number, number, number];
  alive: boolean; out: boolean; wreckT: number; falling: boolean; dropT: number;
  /** inputs: throttle -1..1, steer -1..1 (+ = right), boost */
  thr: number; steer: number; boostOn: boolean;
  fuel: number; boosting: boolean;
  top: number; accel: number; grip: number;
  lastBy: Car | null; lastByT: number;
  takedowns: number; dealt: number;
  oilT: number; spikeT: number; armorT: number; powerT: number; burnT: number; stunT: number; spinT: number; mudK: number;
  crushCycle: number; hazT: number; ballT: number; slamT: number;
  /** race */
  s: number; lap: number; done: boolean; finishT: number;
  place: number;
  bomb: boolean; crown: number;
  air: boolean; onRamp: number;
  ai: Ai;
  /** for the renderer: how hard it was hit last and where (local) */
  hitT: number; hitX: number; hitZ: number; hitK: number;
}
export type MEvent =
  | { t: "hit"; a: Car; b: Car; v: number; x: number; z: number; dmgA: number; dmgB: number; zoneA: number; zoneB: number }
  | { t: "wall"; c: Car; v: number; x: number; z: number; dmg: number }
  | { t: "obs"; c: Car; o: Obs; v: number; x: number; z: number }
  | { t: "wreck"; c: Car; by: Car | null; why: string }
  | { t: "fall"; c: Car }
  | { t: "boom"; x: number; z: number; big: boolean; c: Car | null }
  | { t: "pickup"; c: Car; k: PickKind }
  | { t: "boost"; c: Car }
  | { t: "jump"; c: Car }
  | { t: "land"; c: Car; v: number }
  | { t: "slam"; a: Car; b: Car }
  | { t: "haz"; c: Car; k: HazType | "ring" | "rock"; dmg: number }
  | { t: "spin"; c: Car }
  | { t: "spawn"; c: Car }
  | { t: "bomb"; c: Car; from: Car | null }
  | { t: "crown"; c: Car | null }
  | { t: "zone" }
  | { t: "ring" }
  | { t: "rock"; x: number; z: number }
  | { t: "lap"; c: Car; lap: number }
  | { t: "finish"; c: Car; place: number }
  | { t: "boss"; k: "roar" | "aim" | "charge" | "stun" | "hit" | "down"; v: number }
  | { t: "part"; c: Car; zone: number }
  | { t: "wave"; n: number };

export interface Pickup { x: number; z: number; k: PickKind; on: boolean; t: number }
export interface Rock { x: number; z: number; t: number; hit: boolean }
export interface MatchOpts { car?: number; assist?: number; hp?: number }

const fwdX = (a: number) => Math.sin(a), fwdZ = (a: number) => Math.cos(a);
/** the car's left side vector */
const sideX = (a: number) => Math.cos(a), sideZ = (a: number) => -Math.sin(a);
const cross = (rx: number, rz: number, nx: number, nz: number) => rz * nx - rx * nz;

export class Match {
  readonly def: StageDef;
  readonly A: Arena;
  cars: Car[] = [];
  me!: Car;
  boss: Car | null = null;
  time = 0;
  active = false;
  over: null | "win" | "fail" = null;
  failWhy = "";
  events: MEvent[] = [];
  auto = false; autoSkill = 1; immortal = false;
  readonly dk: number;
  readonly assist: number;
  pickups: Pickup[] = [];
  rocks: Rock[] = [];
  ring = { on: false, r: 0, r0: 0, r1: 0 };
  bomb = { t: 0, next: 3, max: 12, cd: 0 };
  crown = { i: 0, x: 0, z: 0, r: 6.5, t: 22, owner: null as Car | null };
  clock = 0;
  wrecks = 0;
  spawned = 0;
  finished = 0;
  bossAi = { phase: "chase" as "chase" | "aim" | "charge" | "stun", t: 4, ax: 0, az: 0 };
  private r: Rng;
  private pairT = new Map<number, number>();
  private rockT = 4;
  private waveT = 0;
  private nameI = 0;

  constructor(def: StageDef, o: MatchOpts = {}) {
    this.def = def;
    this.dk = Math.min(1, def.d);
    this.assist = o.assist ?? 0;
    this.r = new Rng(hash(def.seed, 0xca75));
    this.A = buildArena(def);
    const A = this.A;
    // you
    const pm = CARS[clamp(o.car ?? 0, 0, CARS.length - 1)];
    this.me = this.addCar(pm, true, A.spawns[0].x, A.spawns[0].z, A.spawns[0].a, pm.col, pm.col2, "YOU");
    if (o.hp !== undefined) this.me.hp = Math.min(this.me.max, o.hp);
    // the rivals
    if (def.type === "boss") {
      const B = BOSS_BODIES[def.bossBody];
      const bm: CarModel = { id: "boss", name: def.bossName, body: def.bossBody, len: B.len, wid: B.wid, mass: B.mass, top: B.top * (0.92 + this.dk * 0.12), accel: 9, grip: 1.2, hp: def.bossHp, armor: 1, boost: 4, cost: 0, col: B.col, col2: B.col2, blurb: "" };
      const s = A.spawns[1];
      this.boss = this.addCar(bm, false, s.x, s.z, s.a, B.col, B.col2, def.bossName);
      this.boss.boss = true; this.boss.hp = this.boss.max = def.bossHp;
      this.boss.ai.skill = 0.6 + this.dk * 0.3;
      for (let k = 0; k < def.rivals; k++) { const sp = A.spawns[Math.min(A.spawns.length - 1, 2 + k)]; this.addRival(sp.x, sp.z, sp.a); }
    } else {
      for (let k = 0; k < def.rivals; k++) { const sp = A.spawns[1 + (k % (A.spawns.length - 1))]; this.addRival(sp.x, sp.z, sp.a, def.type === "duel"); }
    }
    for (const c of this.cars) if (A.track) { const q = trackS(A.track, c.x, c.z, 0); c.s = q.s; c.lap = 0; }
    // pickups
    for (const p of A.pads) this.pickups.push({ x: p.x, z: p.z, k: this.pickKind(), on: false, t: this.r.range(2, 6) });
    if (def.type === "crown") { const z = A.zones[0]; this.crown.x = z.x; this.crown.z = z.z; }
    if (def.type === "hunt") this.clock = def.clock;
    if (def.type === "survive") { this.clock = def.goal; this.waveT = 10; }
    this.bomb.max = lerp(16, 11, this.dk);
    if (def.ringAt > 0) { this.ring.r0 = A.ext * 1.06; this.ring.r1 = Math.max(9, A.R * 0.36); this.ring.r = this.ring.r0; }
  }

  private pickKind(): PickKind {
    const rep = lerp(0.38, 0.24, this.dk) + this.assist * 0.15;
    const x = this.r.next();
    return x < rep ? "repair" : x < rep + 0.3 ? "nitro" : x < rep + 0.5 ? "armor" : "power";
  }

  private addCar(m: CarModel, me: boolean, x: number, z: number, a: number, col: string, col2: string, name: string): Car {
    const hl = m.len / 2, hw = m.wid / 2, mass = m.mass;
    const I = (mass * (m.len * m.len + m.wid * m.wid)) / 12;
    const c: Car = {
      i: this.cars.length, me, boss: false, name, model: m, col, col2,
      x, z, a, vx: 0, vz: 0, w: 0, y: 0, vy: 0, hl, hw, mass, inv: 1 / mass, invI: 1 / I,
      hp: m.hp, max: m.hp, dent: [0, 0, 0, 0], alive: true, out: false, wreckT: 0, falling: false, dropT: 0,
      thr: 0, steer: 0, boostOn: false, fuel: 1, boosting: false, top: m.top, accel: m.accel, grip: m.grip,
      lastBy: null, lastByT: -99, takedowns: 0, dealt: 0,
      oilT: 0, spikeT: 0, armorT: 0, powerT: 0, burnT: 0, stunT: 0, spinT: 0, mudK: 0, crushCycle: -1, hazT: 0, ballT: 0, slamT: 0,
      s: 0, lap: 0, done: false, finishT: 0, place: 1, bomb: false, crown: 0, air: false, onRamp: 0,
      ai: { side: false, target: null, thinkT: Math.random() * 0.2, aimX: 0, aimZ: 0, revT: 0, stuckT: 0, evadeT: 0, boostT: 0, skill: 0.5, aggr: 0.5, lane: 0, mode: "fight", noise: 0 },
      hitT: 9, hitX: 0, hitZ: 0, hitK: 0,
    };
    this.cars.push(c);
    return c;
  }
  private addRival(x: number, z: number, a: number, duel = false): Car {
    const dk = this.dk, over = Math.max(0, this.def.d - 1), r = this.r;
    // early rivals drive the small cars; the heavy ones come later
    const top = clamp(Math.floor(1 + dk * 8 + over * 3), 1, CARS.length - 1);
    const m = duel ? CARS[clamp(3 + Math.round(dk * 6), 3, CARS.length - 1)] : CARS[r.int(0, top)];
    const p = PAINTS[(hash(this.def.seed, this.spawned, 5) % PAINTS.length)];
    const name = duel ? this.def.rival : RIVAL_NAMES[(hash(this.def.seed, 31) + this.nameI++ * 7) % RIVAL_NAMES.length];
    const c = this.addCar(m, false, x, z, a, p[0], p[1], name);
    this.spawned++;
    const T = this.def.type;
    const hpK = (duel ? 1.25 : T === "hunt" ? 0.75 : T === "survive" || T === "crown" ? 0.8 : T === "boss" ? 0.7 : 1) * (lerp(0.5, 0.88, dk) + over * 0.2) * (1 - this.assist * 0.12);
    c.hp = c.max = Math.round(m.hp * hpK);
    c.top = m.top * (lerp(0.84, 1, dk) + over * 0.05) * (this.def.type === "race" ? 0.95 : 1) * (1 - this.assist * 0.03);
    c.accel = m.accel * lerp(0.85, 1.02, dk);
    if (duel) { c.mass *= 1.25; c.inv = 1 / c.mass; c.invI /= 1.25; }
    c.ai.skill = clamp(lerp(0.3, 0.88, dk) + over * 0.12 + r.range(-0.08, 0.08), 0.15, 1);
    c.ai.aggr = clamp(lerp(0.35, 1, dk) + r.range(-0.1, 0.1), 0.2, 1.2);
    c.ai.lane = r.range(-3, 3);
    return c;
  }
  /** a new rival drives in (hunt, survival, crown): it drops in at a spot far from you */
  private dropIn(): Car | null {
    const A = this.A, me = this.me;
    let best = A.spawns[1], bd = -1;
    for (const s of A.spawns) {
      const d = Math.hypot(s.x - me.x, s.z - me.z);
      if (this.cars.some((c) => c.alive && !c.out && Math.hypot(c.x - s.x, c.z - s.z) < 5)) continue;
      if (d > bd) { bd = d; best = s; }
    }
    const c = this.addRival(best.x, best.z, best.a);
    c.dropT = 1.1; c.y = 14;
    if (A.track) { const q = trackS(A.track, c.x, c.z, me.s); c.s = q.s; }
    this.events.push({ t: "spawn", c });
    return c;
  }

  get alive() { return this.cars.filter((c) => c.alive && !c.out); }
  get rivalsLeft() { return this.cars.filter((c) => !c.me && c.alive && !c.out).length; }
  /** the crown zone: what state it is in (who's inside) */
  zoneCars() { return this.cars.filter((c) => c.alive && !c.out && Math.hypot(c.x - this.crown.x, c.z - this.crown.z) < this.crown.r); }

  // ================================================================= the step
  step(dt: number) {
    if (this.over && !this.immortal) { for (const c of this.cars) this.coast(c, dt); return; }
    if (!this.active) return;
    this.time += dt;
    for (const c of this.cars) {
      if (c.out) continue;
      if (c.alive && c.dropT <= 0) { if (!c.me || this.auto) this.drive(c, dt); }
      else if (!c.alive) { c.thr = 0; c.steer = 0; c.boostOn = false; }
      this.physics(c, dt);
    }
    this.collide(dt);
    this.hazards(dt);
    this.pickupsStep(dt);
    this.modes(dt);
    if (this.boss) this.bossStep(dt);
    for (const [k, t] of this.pairT) if (this.time - t > 2) this.pairT.delete(k);
  }
  /** after the end: cars roll to a stop */
  private coast(c: Car, dt: number) {
    if (c.out) return;
    c.thr = 0; c.steer = 0; c.boostOn = false;
    this.physics(c, dt);
  }

  // ================================================================= car physics
  private physics(c: Car, dt: number) {
    const A = this.A;
    if (c.dropT > 0) {
      c.dropT -= dt; c.y = Math.max(0, 14 * (c.dropT / 1.1) ** 2);
      if (c.dropT <= 0) { c.y = 0; this.events.push({ t: "land", c, v: 12 }); }
      return;
    }
    if (c.falling) {
      c.vy -= GRAV * dt; c.y += c.vy * dt; c.x += c.vx * dt; c.z += c.vz * dt; c.a += c.w * dt;
      if (c.y < -7 && !c.out) { c.out = true; if (c.alive) this.wreck(c, c.lastBy && this.time - c.lastByT < 6 ? c.lastBy : null, c.me ? "Over the edge!" : "Over the edge!"); this.events.push({ t: "fall", c }); }
      return;
    }
    for (const k of ["oilT", "spikeT", "armorT", "powerT", "burnT", "stunT", "spinT", "slamT", "ballT", "hazT"] as const) if (c[k] > 0) c[k] = Math.max(0, c[k] - dt);
    c.hitT += dt;
    if (!c.alive) c.wreckT += dt;
    const fx = fwdX(c.a), fz = fwdZ(c.a), sx = sideX(c.a), sz = sideZ(c.a);
    let vf = c.vx * fx + c.vz * fz, vs = c.vx * sx + c.vz * sz;
    if (c.y > 0 || c.air) {
      // in the air: gravity, no grip
      c.vy -= GRAV * dt; c.y += c.vy * dt;
      if (c.y <= 0) {
        const v = -c.vy; c.y = 0; c.vy = 0; c.air = false;
        this.events.push({ t: "land", c, v });
        // landing on another car: an air slam
        for (const o of this.cars) if (o !== c && o.alive && !o.out && o.y < 0.5 && Math.hypot(o.x - c.x, o.z - c.z) < c.hl + o.hw && c.slamT <= 0) {
          c.slamT = 1;
          this.damage(o, 18 + v * 1.6, c, "Air slam!", ZONE_LEFT);
          this.events.push({ t: "slam", a: c, b: o });
          break;
        }
      }
      c.x += c.vx * dt; c.z += c.vz * dt; c.a += c.w * dt * 0.5;
      return;
    }
    // power: low health and burning engines lose some
    const hk = c.alive ? (c.hp / c.max < 0.25 ? 0.8 : 1) : 0;
    const mud = c.mudK;
    let top = c.top * (1 - mud * 0.42) * (c.spikeT > 0 ? 0.82 : 1) * (c.boss && this.bossAi.phase === "charge" ? 1.55 : 1) * (c.bomb ? 1.18 : 1);
    let acc = c.accel * hk * (c.bomb ? 1.3 : 1);
    c.boosting = false;
    if (c.boostOn && c.fuel > 0.01 && c.alive && c.thr > -0.1) {
      c.boosting = true; c.fuel = Math.max(0, c.fuel - dt / c.model.boost);
      top *= 1.38; acc *= 1.7;
    } else c.fuel = Math.min(1, c.fuel + dt * 0.035);
    const thr = c.boosting ? Math.max(c.thr, 1) : c.thr;
    if (thr > 0) {
      if (vf < 0) vf += Math.min(-vf, 24 * dt);
      else if (vf < top) vf = Math.min(top, vf + acc * thr * dt * (1 - (vf / top) * 0.55));
      else vf += (top - vf) * Math.min(1, dt * 2);
    } else if (thr < 0) {
      if (vf > 0.5) vf = Math.max(0, vf - 26 * dt * -thr);
      else vf = Math.max(-top * 0.42, vf - acc * 0.75 * -thr * dt);
    } else vf *= Math.exp(-dt * (0.7 + (c.alive ? 0 : 2.5)));
    // rolling drag, the floor's drag, mud
    vf *= Math.exp(-dt * (0.08 + A.drag * 0.5 + mud * 1.6));
    // grip: how fast sideways sliding dies
    let grip = 7.5 * A.grip * c.grip * (c.oilT > 0 ? 0.12 : 1) * (c.spikeT > 0 ? 0.7 : 1) * (c.alive ? 1 : 0.6);
    if (c.spinT > 0) grip *= 0.35;
    vs *= Math.exp(-dt * grip);
    c.vx = fx * vf + sx * vs; c.vz = fz * vf + sz * vs;
    // steering: the yaw rate the wheels want, faster at speed, reversed when backing up
    const sp = Math.abs(vf);
    const turn = (c.boss ? 1.25 : 2.55) * clamp(sp / 7, 0, 1) * (1 - clamp(sp / 60, 0, 0.3)) * (c.oilT > 0 ? 0.45 : 1);
    const wT = c.alive ? -c.steer * turn * Math.sign(vf || 1) : 0;
    const auth = (c.spinT > 0 ? 2 : 9) * Math.min(1.2, A.grip * c.grip + 0.2);
    c.w += (wT - c.w) * (1 - Math.exp(-dt * auth));
    c.a += c.w * dt;
    c.x += c.vx * dt; c.z += c.vz * dt;
    // ramps: up the slope, and off the top edge into the air
    c.onRamp = 0;
    for (const q of A.ramps) {
      const dx = c.x - q.x, dz = c.z - q.z, rf = fwdX(q.rot) * dx + fwdZ(q.rot) * dz, rs = sideX(q.rot) * dx + sideZ(q.rot) * dz;
      if (Math.abs(rs) > q.hw || rf < -q.hl || rf > q.hl + 0.6) continue;
      const along = c.vx * fwdX(q.rot) + c.vz * fwdZ(q.rot);
      if (rf <= q.hl) { c.onRamp = q.h * ((rf + q.hl) / (2 * q.hl)); continue; }
      if (along > 7) {
        c.air = true; c.y = q.h; c.vy = 3 + along * 0.3;
        const k = 1.08; c.vx *= k; c.vz *= k;
        this.events.push({ t: "jump", c });
      }
    }
    // falling off an open edge
    if (A.poly.length && !pointIn(A.poly, c.x, c.z)) {
      let best: Seg | null = null, bd = 1e9;
      for (const s of A.segs) { const d = segDist(s, c.x, c.z); if (d < bd) { bd = d; best = s; } }
      if (best?.open) { c.falling = true; c.vy = 0; c.w *= 0.5; if (c.me && this.immortal) { c.falling = false; this.pushIn(c, best); } }
      else if (best) this.pushIn(c, best);
    }
  }
  private pushIn(c: Car, s: Seg) {
    const px = c.x - s.ax, pz = c.z - s.az, t = clamp((px * s.tx + pz * s.tz) / s.len, 0, 1);
    c.x = s.ax + s.tx * s.len * t + s.nx * (c.hw + 0.3); c.z = s.az + s.tz * s.len * t + s.nz * (c.hw + 0.3);
    const vn = c.vx * s.nx + c.vz * s.nz;
    if (vn < 0) { c.vx -= vn * s.nx * 1.3; c.vz -= vn * s.nz * 1.3; }
  }

  // ================================================================= damage
  damage(c: Car, dmg: number, by: Car | null, why: string, zone: number) {
    if (!c.alive || c.out || dmg <= 0) return 0;
    if (c.me && this.immortal) return 0;
    if (c.armorT > 0) dmg *= 0.45;
    if (by && by.powerT > 0) dmg *= 1.8;
    // you hit a little harder than the rivals; rivals wreck each other faster (a derby thins itself out)
    if (by?.me) dmg *= 1.2;
    else if (by && !c.me && !c.boss && !by.boss) dmg *= 1.3;
    dmg *= c.model.armor;
    if (c.me) dmg *= (lerp(0.3, 0.44, this.dk) + Math.max(0, this.def.d - 1) * 0.06) * (1 - 0.13 * this.assist) * (this.def.type === "crown" ? (Math.hypot(c.x - this.crown.x, c.z - this.crown.z) < this.crown.r ? 0.45 : 0.62) : this.def.type === "survive" ? 0.7 : 1);
    if (this.def.type === "race") dmg *= 0.55;
    if (c.boss) dmg *= [0.15, 1.6, 1, 1][zone] * (c.stunT > 0 ? 2.5 : 1);
    const before = c.dent[zone];
    c.hp -= dmg;
    c.dent[zone] = Math.min(1, c.dent[zone] + dmg / (c.max * (c.boss ? 0.25 : 0.42)));
    if (before < 0.45 && c.dent[zone] >= 0.45) this.events.push({ t: "part", c, zone });
    if (before < 0.9 && c.dent[zone] >= 0.9) this.events.push({ t: "part", c, zone: zone + 4 });
    if (by && by !== c) { c.lastBy = by; c.lastByT = this.time; by.dealt += dmg; }
    if (c.boss && by?.me) this.events.push({ t: "boss", k: "hit", v: dmg });
    if (c.hp <= 0) this.wreck(c, by && by !== c ? by : c.lastBy && this.time - c.lastByT < 5 ? c.lastBy : null, why);
    return dmg;
  }
  wreck(c: Car, by: Car | null, why: string) {
    if (!c.alive) return;
    c.alive = false; c.hp = 0; c.wreckT = 0; c.boosting = false; c.boostOn = false;
    if (by && by !== c) { by.takedowns++; by.fuel = Math.min(1, by.fuel + 0.35); }
    if (c.me && !this.failWhy) this.failWhy = why;
    if (!c.me) this.wrecks++;
    if (c.bomb && this.def.type === "bomb") { c.bomb = false; this.bomb.next = 2.5; }
    this.events.push({ t: "wreck", c, by, why });
    if (c.boss) this.events.push({ t: "boss", k: "down", v: 0 });
    // wrecked cars are heavy, dead weight
    c.mass *= 2; c.inv = 1 / c.mass; c.invI /= 2;
  }

  // ================================================================= collisions
  private collide(dt: number) {
    const cars = this.cars, A = this.A;
    for (let i = 0; i < cars.length; i++) {
      const a = cars[i];
      if (a.out || a.falling || a.dropT > 0) continue;
      for (let j = i + 1; j < cars.length; j++) {
        const b = cars[j];
        if (b.out || b.falling || b.dropT > 0) continue;
        if (Math.abs(a.y - b.y) > 1.3) continue;
        const R = a.hl + b.hl + 0.5;
        if (Math.abs(a.x - b.x) > R || Math.abs(a.z - b.z) > R) continue;
        this.carCar(a, b);
      }
      this.walls(a, A.segs);
      for (const o of A.obs) if (o.alive) this.carObs(a, o);
    }
    void dt;
  }
  /** the four corners of a car (x, z pairs) */
  private corners(c: Car, out: number[]) {
    const fx = fwdX(c.a) * c.hl, fz = fwdZ(c.a) * c.hl, sx = sideX(c.a) * c.hw, sz = sideZ(c.a) * c.hw;
    out[0] = c.x + fx + sx; out[1] = c.z + fz + sz; out[2] = c.x + fx - sx; out[3] = c.z + fz - sz;
    out[4] = c.x - fx - sx; out[5] = c.z - fz - sz; out[6] = c.x - fx + sx; out[7] = c.z - fz + sz;
  }
  private zoneOf(c: Car, px: number, pz: number) {
    const dx = px - c.x, dz = pz - c.z;
    const lf = dx * fwdX(c.a) + dz * fwdZ(c.a), ls = dx * sideX(c.a) + dz * sideZ(c.a);
    if (lf > c.hl * 0.55) return ZONE_FRONT;
    if (lf < -c.hl * 0.55) return ZONE_REAR;
    return ls > 0 ? ZONE_LEFT : ZONE_RIGHT;
  }
  private _ca = [0, 0, 0, 0, 0, 0, 0, 0]; private _cb = [0, 0, 0, 0, 0, 0, 0, 0];
  private carCar(a: Car, b: Car) {
    const ca = this._ca, cb = this._cb;
    this.corners(a, ca); this.corners(b, cb);
    // separating axes: each car's forward and side
    const axes = [fwdX(a.a), fwdZ(a.a), sideX(a.a), sideZ(a.a), fwdX(b.a), fwdZ(b.a), sideX(b.a), sideZ(b.a)];
    let best = 1e9, nx = 0, nz = 0;
    for (let k = 0; k < 8; k += 2) {
      const ax = axes[k], az = axes[k + 1];
      let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
      for (let q = 0; q < 8; q += 2) { const pa = ca[q] * ax + ca[q + 1] * az, pb = cb[q] * ax + cb[q + 1] * az; if (pa < a0) a0 = pa; if (pa > a1) a1 = pa; if (pb < b0) b0 = pb; if (pb > b1) b1 = pb; }
      const o = Math.min(a1, b1) - Math.max(a0, b0);
      if (o <= 0) return;
      if (o < best) { best = o; nx = ax; nz = az; }
    }
    if ((b.x - a.x) * nx + (b.z - a.z) * nz < 0) { nx = -nx; nz = -nz; }
    // the contact point: corners of one car inside the other
    let px = 0, pz = 0, cnt = 0;
    const inside = (c: Car, x: number, z: number) => { const dx = x - c.x, dz = z - c.z; return Math.abs(dx * fwdX(c.a) + dz * fwdZ(c.a)) <= c.hl + 0.05 && Math.abs(dx * sideX(c.a) + dz * sideZ(c.a)) <= c.hw + 0.05; };
    for (let q = 0; q < 8; q += 2) { if (inside(a, cb[q], cb[q + 1])) { px += cb[q]; pz += cb[q + 1]; cnt++; } if (inside(b, ca[q], ca[q + 1])) { px += ca[q]; pz += ca[q + 1]; cnt++; } }
    if (cnt) { px /= cnt; pz /= cnt; } else { px = (a.x + b.x) / 2; pz = (a.z + b.z) / 2; }
    // push apart by the overlap, the lighter car more
    const ia = a.inv, ib = b.inv, sum = ia + ib;
    a.x -= nx * best * (ia / sum); a.z -= nz * best * (ia / sum);
    b.x += nx * best * (ib / sum); b.z += nz * best * (ib / sum);
    const rax = px - a.x, raz = pz - a.z, rbx = px - b.x, rbz = pz - b.z;
    const vax = a.vx + a.w * raz, vaz = a.vz - a.w * rax, vbx = b.vx + b.w * rbz, vbz = b.vz - b.w * rbx;
    const rvx = vbx - vax, rvz = vbz - vaz, vn = rvx * nx + rvz * nz;
    if (vn >= 0) return;
    const cra = cross(rax, raz, nx, nz), crb = cross(rbx, rbz, nx, nz);
    const e = 0.32;
    const j = (-(1 + e) * vn) / (ia + ib + cra * cra * a.invI + crb * crb * b.invI);
    a.vx -= j * nx * ia; a.vz -= j * nz * ia; a.w -= j * cra * a.invI;
    b.vx += j * nx * ib; b.vz += j * nz * ib; b.w += j * crb * b.invI;
    // a little friction along the contact, so glancing hits spin cars round
    const tx = -nz, tz = nx, vt = rvx * tx + rvz * tz;
    const crat = cross(rax, raz, tx, tz), crbt = cross(rbx, rbz, tx, tz);
    let jt = -vt / (ia + ib + crat * crat * a.invI + crbt * crbt * b.invI);
    jt = clamp(jt, -j * 0.35, j * 0.35);
    a.vx -= jt * tx * ia; a.vz -= jt * tz * ia; a.w -= jt * crat * a.invI;
    b.vx += jt * tx * ib; b.vz += jt * tz * ib; b.w += jt * crbt * b.invI;
    const close = -vn;
    if (close > 7) { a.spinT = Math.max(a.spinT, 0.25); b.spinT = Math.max(b.spinT, 0.25); }
    // the bomb jumps across
    if (this.def.type === "bomb" && this.bomb.cd <= 0 && close > 2 && a.alive && b.alive && (a.bomb !== b.bomb)) {
      const from = a.bomb ? a : b, to = a.bomb ? b : a;
      from.bomb = false; to.bomb = true; this.bomb.cd = 0.9; to.fuel = Math.max(to.fuel, 0.6);
      this.events.push({ t: "bomb", c: to, from });
    }
    // damage, at most once per pair every quarter second
    const key = a.i * 64 + b.i;
    if (close < 3 || this.time - (this.pairT.get(key) ?? -9) < 0.25) return;
    this.pairT.set(key, this.time);
    const za = this.zoneOf(a, px, pz), zb = this.zoneOf(b, px, pz);
    const ZK = [0.42, 1.0, 1.15, 1.15];
    const base = Math.pow(close - 2.5, 1.1) * 1.15 * (this.def.type === "bomb" ? 0.55 : 1);
    const mk = (x: Car, y: Car) => (x.boss ? 1 : Math.pow(clamp(y.mass / x.mass, 0.5, 2), 0.6) * (y.boss ? 0.6 : 1));
    const da = base * ZK[za] * mk(a, b);
    const db = base * ZK[zb] * mk(b, a);
    const lx = (c: Car) => (px - c.x) * sideX(c.a) + (pz - c.z) * sideZ(c.a), lz = (c: Car) => (px - c.x) * fwdX(c.a) + (pz - c.z) * fwdZ(c.a);
    a.hitT = 0; a.hitX = lx(a); a.hitZ = lz(a); a.hitK = Math.min(1, close / 25);
    b.hitT = 0; b.hitX = lx(b); b.hitZ = lz(b); b.hitK = Math.min(1, close / 25);
    const ga = this.damage(a, da, b, `${b.name} wrecked you!`, za), gb = this.damage(b, db, a, `${a.name} wrecked you!`, zb);
    this.events.push({ t: "hit", a, b, v: close, x: px, z: pz, dmgA: ga, dmgB: gb, zoneA: za, zoneB: zb });
    // a boss's charge ends when it hits something big
    if ((a.boss || b.boss) && this.bossAi.phase === "charge" && (a.me || b.me)) { this.bossAi.phase = "chase"; this.bossAi.t = lerp(5, 3.2, this.dk); }
  }
  private walls(c: Car, segs: Seg[]) {
    const cc = this._ca;
    this.corners(c, cc);
    let best = 0, bs: Seg | null = null, bx = 0, bz = 0;
    for (const s of segs) {
      if (s.open) continue;
      const mx = (s.ax + s.bx) / 2, mz = (s.az + s.bz) / 2, lim = s.len / 2 + c.hl + 1;
      if (Math.abs(mx - c.x) > lim || Math.abs(mz - c.z) > lim) continue;
      for (let q = 0; q < 8; q += 2) {
        const px = cc[q] - s.ax, pz = cc[q + 1] - s.az;
        const along = px * s.tx + pz * s.tz;
        if (along < -0.4 || along > s.len + 0.4) continue;
        const d = px * s.nx + pz * s.nz;
        if (d < 0 && d > -2.4 && -d > best) { best = -d; bs = s; bx = cc[q]; bz = cc[q + 1]; }
      }
    }
    if (bs) this.resolveStatic(c, bs.nx, bs.nz, best, bx, bz, null);
  }
  private carObs(c: Car, o: Obs) {
    const lim = c.hl + (o.box ? Math.max(o.hw, o.hd) : o.r) + 0.5;
    if (Math.abs(o.x - c.x) > lim || Math.abs(o.z - c.z) > lim) return;
    if (c.y > o.h + 0.3) return;
    if (!o.box) {
      // the closest point on the car's box to the circle's centre
      const dx = o.x - c.x, dz = o.z - c.z;
      const lf = clamp(dx * fwdX(c.a) + dz * fwdZ(c.a), -c.hl, c.hl), ls = clamp(dx * sideX(c.a) + dz * sideZ(c.a), -c.hw, c.hw);
      const qx = c.x + fwdX(c.a) * lf + sideX(c.a) * ls, qz = c.z + fwdZ(c.a) * lf + sideZ(c.a) * ls;
      let nx = qx - o.x, nz = qz - o.z;
      const d = Math.hypot(nx, nz);
      if (d >= o.r) return;
      if (d < 1e-4) { nx = c.x - o.x; nz = c.z - o.z; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; } else { nx /= d; nz /= d; }
      this.resolveStatic(c, nx, nz, o.r - d, qx, qz, o);
      return;
    }
    // a box: SAT against the static box
    const ca = this._ca; this.corners(c, ca);
    const bfx = Math.sin(o.rot), bfz = Math.cos(o.rot), bsx = Math.cos(o.rot), bsz = -Math.sin(o.rot);
    const cb = this._cb;
    cb[0] = o.x + bfx * o.hd + bsx * o.hw; cb[1] = o.z + bfz * o.hd + bsz * o.hw; cb[2] = o.x + bfx * o.hd - bsx * o.hw; cb[3] = o.z + bfz * o.hd - bsz * o.hw;
    cb[4] = o.x - bfx * o.hd - bsx * o.hw; cb[5] = o.z - bfz * o.hd - bsz * o.hw; cb[6] = o.x - bfx * o.hd + bsx * o.hw; cb[7] = o.z - bfz * o.hd + bsz * o.hw;
    const axes = [fwdX(c.a), fwdZ(c.a), sideX(c.a), sideZ(c.a), bfx, bfz, bsx, bsz];
    let best = 1e9, nx = 0, nz = 0;
    for (let k = 0; k < 8; k += 2) {
      const ax = axes[k], az = axes[k + 1];
      let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
      for (let q = 0; q < 8; q += 2) { const pa = ca[q] * ax + ca[q + 1] * az, pb = cb[q] * ax + cb[q + 1] * az; if (pa < a0) a0 = pa; if (pa > a1) a1 = pa; if (pb < b0) b0 = pb; if (pb > b1) b1 = pb; }
      const ov = Math.min(a1, b1) - Math.max(a0, b0);
      if (ov <= 0) return;
      if (ov < best) { best = ov; nx = ax; nz = az; }
    }
    // the normal points from the box to the car
    if ((c.x - o.x) * nx + (c.z - o.z) * nz < 0) { nx = -nx; nz = -nz; }
    let px = 0, pz = 0, cnt = 0;
    for (let q = 0; q < 8; q += 2) {
      const dx = ca[q] - o.x, dz = ca[q + 1] - o.z;
      if (Math.abs(dx * bfx + dz * bfz) <= o.hd + 0.05 && Math.abs(dx * bsx + dz * bsz) <= o.hw + 0.05) { px += ca[q]; pz += ca[q + 1]; cnt++; }
    }
    if (cnt) { px /= cnt; pz /= cnt; } else { px = c.x - nx * c.hw; pz = c.z - nz * c.hw; }
    this.resolveStatic(c, nx, nz, best, px, pz, o);
  }
  /** a car against something that doesn't move (a wall, a block): n points out of it, towards the car */
  private resolveStatic(c: Car, nx: number, nz: number, depth: number, px: number, pz: number, o: Obs | null) {
    c.x += nx * depth; c.z += nz * depth;
    const rx = px - c.x, rz = pz - c.z;
    const vpx = c.vx + c.w * rz, vpz = c.vz - c.w * rx, vn = vpx * nx + vpz * nz;
    if (vn >= 0) return;
    const cr = cross(rx, rz, nx, nz);
    const e = o && (o.k === "tyres" || o.k === "bale" || o.k === "bank") ? 0.45 : 0.22;
    const j = (-(1 + e) * vn) / (c.inv + cr * cr * c.invI);
    c.vx += j * nx * c.inv; c.vz += j * nz * c.inv; c.w += j * cr * c.invI;
    const tx = -nz, tz = nx, vt = vpx * tx + vpz * tz, crt = cross(rx, rz, tx, tz);
    const jt = clamp(-vt / (c.inv + crt * crt * c.invI), -j * 0.25, j * 0.25);
    c.vx += jt * tx * c.inv; c.vz += jt * tz * c.inv; c.w += jt * crt * c.invI;
    const close = -vn;
    if (o?.k === "barrel" && close > 4) { this.explode(o, c); return; }
    if (close < 4) return;
    const zone = this.zoneOf(c, px, pz);
    const soft = o && (o.k === "tyres" || o.k === "bale" || o.k === "bank") ? 0.45 : 1;
    const dmg = Math.pow(close - 3.5, 1.15) * 0.9 * soft * [0.45, 1, 1.2, 1.2][zone] * (this.A.track ? 0.45 : 1);
    c.hitT = 0; c.hitX = (px - c.x) * sideX(c.a) + (pz - c.z) * sideZ(c.a); c.hitZ = (px - c.x) * fwdX(c.a) + (pz - c.z) * fwdZ(c.a); c.hitK = Math.min(1, close / 25);
    const g = this.damage(c, dmg, c.lastBy && this.time - c.lastByT < 2 ? c.lastBy : null, o ? "Wrecked!" : "Smashed into the wall!", zone);
    if (o) this.events.push({ t: "obs", c, o, v: close, x: px, z: pz });
    else this.events.push({ t: "wall", c, v: close, x: px, z: pz, dmg: g });
    if (close > 6) c.spinT = Math.max(c.spinT, 0.2);
    // a charging boss that slams into a wall is stunned
    if (c.boss && this.bossAi.phase === "charge" && close > 9) { this.bossAi.phase = "stun"; this.bossAi.t = lerp(3.4, 2.3, this.dk); c.stunT = this.bossAi.t; this.events.push({ t: "boss", k: "stun", v: 0 }); }
  }
  private explode(o: Obs, by: Car | null) {
    o.alive = false;
    this.events.push({ t: "boom", x: o.x, z: o.z, big: false, c: null });
    this.blast(o.x, o.z, 7.5, 30, by);
    // a barrel next to it goes too
    for (const q of this.A.obs) if (q.alive && q.k === "barrel" && Math.hypot(q.x - o.x, q.z - o.z) < 2.8) { q.alive = false; this.events.push({ t: "boom", x: q.x, z: q.z, big: false, c: null }); this.blast(q.x, q.z, 6, 18, by); }
  }
  private blast(x: number, z: number, rad: number, dmg: number, by: Car | null) {
    for (const c of this.cars) {
      if (c.out || c.falling) continue;
      const d = Math.hypot(c.x - x, c.z - z);
      if (d > rad) continue;
      const k = 1 - d / rad, nx = (c.x - x) / (d || 1), nz = (c.z - z) / (d || 1);
      c.vx += nx * 16 * k * c.inv; c.vz += nz * 16 * k * c.inv; c.w += (Math.random() - 0.5) * 5 * k;
      if (c.y <= 0.1) { c.vy = 5 * k; c.y = 0.01; c.air = true; }
      c.burnT = Math.max(c.burnT, 1.5 * k);
      const zone = this.zoneOf(c, x, z);
      this.damage(c, dmg * k, by && by !== c ? by : null, "Blown up!", zone);
    }
  }

  // ================================================================= hazards
  /** a hazard's state now: fire 0 idle 1 warn 2 flame; crusher 0 up 1 warn 2 down */
  hazState(h: Haz, t = this.time): number {
    if (h.k !== "fire" && h.k !== "crusher") return 0;
    const f = ((t / h.per + h.ph) % 1 + 1) % 1;
    if (h.k === "fire") return f < 0.55 ? 0 : f < 0.72 ? 1 : 2;
    return f < 0.7 ? 0 : f < 0.86 ? 1 : 2;
  }
  /** the crusher's height (1 up, 0 down) */
  crusherH(h: Haz, t = this.time) {
    const f = ((t / h.per + h.ph) % 1 + 1) % 1;
    if (f < 0.7) return 1;
    if (f < 0.86) return 0.94 + Math.sin(f * 400) * 0.015;
    if (f < 0.89) return 0.94 * (1 - (f - 0.86) / 0.03);
    if (f < 0.95) return 0;
    return (f - 0.95) / 0.05;
  }
  /** where the wrecking ball is, and how fast it moves */
  ballPos(h: Haz, t = this.time) {
    const w = (Math.PI * 2) / h.per, th = h.amp * Math.sin(w * t + h.ph * 6.28), dth = h.amp * w * Math.cos(w * t + h.ph * 6.28);
    const dx = Math.cos(h.rot), dz = Math.sin(h.rot);
    const k = h.len * Math.sin(th), dk = h.len * Math.cos(th) * dth;
    return { x: h.x + dx * k, z: h.z + dz * k, vx: dx * dk, vz: dz * dk, lift: h.len * (1 - Math.cos(th)) };
  }
  private inBox(h: Haz, x: number, z: number, m = 0) {
    const dx = x - h.x, dz = z - h.z;
    return Math.abs(dx * fwdX(h.rot) + dz * fwdZ(h.rot)) <= h.hd + m && Math.abs(dx * sideX(h.rot) + dz * sideZ(h.rot)) <= h.hw + m;
  }
  private hazards(dt: number) {
    const A = this.A, t = this.time;
    for (const c of this.cars) {
      if (!c.alive || c.out || c.falling || c.dropT > 0) { c.mudK = 0; continue; }
      let mud = 0;
      const ground = c.y < 0.3;
      for (const h of A.haz) {
        const d = Math.hypot(c.x - h.x, c.z - h.z);
        switch (h.k) {
          case "oil": if (ground && d < h.r) { const sp = Math.hypot(c.vx, c.vz); if (c.oilT <= 0 && sp > 9) this.events.push({ t: "spin", c }); c.oilT = 0.7; } break;
          case "mud": if (ground && d < h.r) mud = Math.max(mud, 1 - (d / h.r) * 0.4); break;
          case "fire": if (d < h.r && this.hazState(h) === 2) { c.burnT = 1.2; this.hurt(c, 24 * dt, "fire", "Burned up!"); } break;
          case "crusher": {
            if (!this.inBox(h, c.x, c.z, -0.4)) break;
            const cyc = Math.floor(t / h.per + h.ph);
            if (this.hazState(h) === 2 && c.crushCycle !== cyc) { c.crushCycle = cyc; const g = this.damage(c, 42, null, "Crushed!", ZONE_LEFT); this.events.push({ t: "haz", c, k: "crusher", dmg: g }); c.vx *= 0.2; c.vz *= 0.2; }
            break;
          }
          case "spikes": if (ground && this.inBox(h, c.x, c.z) && c.spikeT < 2) { c.spikeT = 3; const g = this.damage(c, 6, null, "Shredded!", ZONE_FRONT); this.events.push({ t: "haz", c, k: "spikes", dmg: g }); } break;
          case "conveyor": if (ground && this.inBox(h, c.x, c.z)) { c.vx += fwdX(h.rot) * 9 * dt; c.vz += fwdZ(h.rot) * 9 * dt; } break;
          case "ball": {
            const b = this.ballPos(h);
            if (b.lift > 2.5 || c.ballT > 0) break;
            const bd = Math.hypot(c.x - b.x, c.z - b.z);
            const sp = Math.hypot(b.vx, b.vz);
            if (bd < h.r + c.hw + 0.3 && sp > 3) {
              c.ballT = 1.2;
              c.vx += (b.vx / sp) * sp * 1.25 * Math.min(1.4, c.inv * 1.2); c.vz += (b.vz / sp) * sp * 1.25 * Math.min(1.4, c.inv * 1.2); c.w += (Math.random() - 0.5) * 6; c.spinT = 0.5;
              const g = this.damage(c, 16 + sp * 0.9, null, "Wrecking ball!", this.zoneOf(c, b.x, b.z));
              this.events.push({ t: "haz", c, k: "ball", dmg: g });
            }
            break;
          }
        }
      }
      c.mudK = mud;
      // the ring of fire
      if (this.ring.on && Math.hypot(c.x, c.z) > this.ring.r) { c.burnT = 1; this.hurt(c, (this.def.type === "duel" ? 7 : 9) * dt, "ring", "Burned by the ring of fire!"); }
    }
    // falling rocks
    if (A.rocks && this.active) {
      this.rockT -= dt;
      if (this.rockT <= 0) {
        this.rockT = lerp(4.2, 1.8, this.dk) * this.r.range(0.7, 1.3);
        const tgt = this.r.chance(lerp(0.3, 0.55, this.dk)) ? this.me : this.r.pick(this.alive);
        if (tgt) {
          const lead = 1.1;
          let x = tgt.x + tgt.vx * lead * this.r.range(0.5, 1) + this.r.range(-4, 4), z = tgt.z + tgt.vz * lead * this.r.range(0.5, 1) + this.r.range(-4, 4);
          if (A.poly.length && !pointIn(A.poly, x, z)) { x *= 0.7; z *= 0.7; }
          this.rocks.push({ x, z, t: 0, hit: false });
        }
      }
      for (let i = this.rocks.length - 1; i >= 0; i--) {
        const k = this.rocks[i]; k.t += dt;
        if (!k.hit && k.t >= 1.15) {
          k.hit = true;
          this.events.push({ t: "rock", x: k.x, z: k.z });
          for (const c of this.cars) if (c.alive && !c.out && Math.hypot(c.x - k.x, c.z - k.z) < 2.8) { const g = this.damage(c, 30, null, "Flattened by a rock!", ZONE_LEFT); this.events.push({ t: "haz", c, k: "rock", dmg: g }); c.vx *= 0.4; c.vz *= 0.4; }
        }
        if (k.t > 2.4) this.rocks.splice(i, 1);
      }
    }
  }
  private hurt(c: Car, dmg: number, k: HazType | "ring", why: string) {
    const g = this.damage(c, dmg, null, why, ZONE_LEFT);
    if (c.hazT <= 0 && g > 0) { c.hazT = 0.5; this.events.push({ t: "haz", c, k, dmg: g }); }
  }

  // ================================================================= pickups
  private pickupsStep(dt: number) {
    for (const p of this.pickups) {
      if (!p.on) { p.t -= dt; if (p.t <= 0) { p.on = true; p.k = this.pickKind(); } continue; }
      for (const c of this.cars) {
        if (!c.alive || c.out || c.dropT > 0 || c.y > 2 || Math.hypot(c.x - p.x, c.z - p.z) > 2.6 || c.boss) continue;
        p.on = false; p.t = lerp(9, 16, this.dk) * this.r.range(0.8, 1.2) * (1 - this.assist * 0.25);
        if (p.k === "repair") c.hp = Math.min(c.max, c.hp + c.max * 0.35);
        if (p.k === "repair") for (let z = 0; z < 4; z++) c.dent[z] *= 0.7;
        if (p.k === "nitro") c.fuel = 1;
        if (p.k === "armor") c.armorT = 8;
        if (p.k === "power") c.powerT = 8;
        this.events.push({ t: "pickup", c, k: p.k });
        break;
      }
    }
  }

  // ================================================================= the event rules
  private modes(dt: number) {
    const def = this.def, me = this.me, A = this.A;
    if (this.bomb.cd > 0) this.bomb.cd -= dt;
    // the ring of fire starts closing
    if (def.ringAt > 0 && this.time > def.ringAt) {
      if (!this.ring.on) { this.ring.on = true; this.events.push({ t: "ring" }); }
      this.ring.r = Math.max(this.ring.r1, this.ring.r - dt * ((this.ring.r0 - this.ring.r1) / 45));
    }
    // wrecks are towed out after a while in the modes that keep bringing new cars
    const tow = def.type === "hunt" || def.type === "survive" || def.type === "crown" || def.type === "race";
    for (const c of this.cars) if (!c.alive && !c.out && !c.me && tow && c.wreckT > 5) c.out = true;
    if (this.over) return;
    const fail = (why: string) => { if (this.immortal) return; this.over = "fail"; this.failWhy = why; };
    const win = () => { this.over = "win"; };
    if (!me.alive && !this.immortal) { fail(this.failWhy || "Wrecked!"); return; }
    const left = this.rivalsLeft;
    switch (def.type) {
      case "derby": case "duel": if (left === 0) win(); break;
      case "boss": if (this.boss && !this.boss.alive) win(); break;
      case "hunt": {
        this.clock -= dt;
        if (me.takedowns >= def.goal) { win(); break; }
        if (this.clock <= 0) { fail(`Time's up! ${me.takedowns}/${def.goal} wrecks`); break; }
        this.keepField(def.maxAlive, 3);
        break;
      }
      case "survive": {
        this.clock -= dt;
        if (this.clock <= 0) { win(); break; }
        this.waveT -= dt;
        const n = this.rivalsLeft;
        if (this.waveT <= 0 || n < 2) {
          this.waveT = lerp(13, 8, this.dk);
          const add = Math.min(def.maxAlive - n, 1 + Math.round(this.dk * 2));
          for (let k = 0; k < add; k++) this.dropIn();
          if (add > 0) this.events.push({ t: "wave", n: add });
        }
        break;
      }
      case "crown": {
        // the car nearest the middle of the zone scores: full speed alone, half speed when it's contested
        const inZ = this.zoneCars();
        let owner: Car | null = null;
        for (const c of inZ) if (!owner || Math.hypot(c.x - this.crown.x, c.z - this.crown.z) < Math.hypot(owner.x - this.crown.x, owner.z - this.crown.z)) owner = c;
        if (owner !== this.crown.owner) { this.crown.owner = owner; this.events.push({ t: "crown", c: owner }); }
        if (owner) owner.crown += dt * (inZ.length === 1 || owner.me ? 1 : 0.5);
        if (me.crown >= def.goal) { win(); break; }
        const lead = this.cars.find((c) => !c.me && c.crown >= def.goal);
        if (lead) { fail(`${lead.name} took the crown!`); break; }
        this.crown.t -= dt;
        if (this.crown.t <= 0 && A.zones.length > 1) {
          this.crown.t = lerp(24, 15, this.dk);
          this.crown.i = (this.crown.i + 1 + this.r.int(0, A.zones.length - 2)) % A.zones.length;
          this.crown.x = A.zones[this.crown.i].x; this.crown.z = A.zones[this.crown.i].z;
          this.events.push({ t: "zone" });
        }
        this.keepField(def.rivals, def.rivals);
        break;
      }
      case "bomb": {
        if (left === 0) { win(); break; }
        const carrier = this.cars.find((c) => c.bomb && c.alive && !c.out);
        if (!carrier) {
          this.bomb.next -= dt;
          if (this.bomb.next <= 0) {
            const pool = this.alive;
            // the bomb goes to someone near the middle of the pack (sometimes you)
            const pick = this.r.chance(this.me.alive ? lerp(0.25, 0.4, this.dk) : 0) ? this.me : this.r.pick(pool.filter((c) => !c.me)) ?? this.me;
            pick.bomb = true; this.bomb.t = this.bomb.max; this.bomb.cd = 1.2; pick.fuel = Math.max(pick.fuel, 0.6);
            this.events.push({ t: "bomb", c: pick, from: null });
          }
        } else {
          this.bomb.t -= dt;
          if (this.bomb.t <= 0) {
            carrier.bomb = false;
            this.events.push({ t: "boom", x: carrier.x, z: carrier.z, big: true, c: carrier });
            this.blast(carrier.x, carrier.z, 8, 22, carrier);
            if (carrier.me) {
              // your armour soaks most of it: a huge hit, not an instant wreck
              carrier.hp -= carrier.max * (0.42 + this.dk * 0.18 + Math.max(0, this.def.d - 1) * 0.2) * (1 - this.assist * 0.1);
              carrier.vy = 7; carrier.spinT = 1;
              if (carrier.hp <= 0 && !this.immortal) { carrier.hp = 0; this.wreck(carrier, null, "The bomb went off in your car!"); this.over = "fail"; return; }
            } else this.wreck(carrier, carrier.lastBy && this.time - carrier.lastByT < 3 ? carrier.lastBy : null, "The bomb went off!");
            this.bomb.next = 2.5;
            this.bomb.max = Math.max(8, this.bomb.max - 0.5);
          }
        }
        break;
      }
      case "race": this.raceStep(); break;
    }
    if (this.time > 330 && !this.over) fail("Out of time!");
  }
  /** keep enough rivals in the arena (new ones drive in) */
  private keepField(max: number, min: number) {
    const n = this.rivalsLeft + this.cars.filter((c) => !c.me && c.dropT > 0).length;
    if (n < min || (n < max && this.r.chance(0.004))) this.dropIn();
  }
  private raceStep() {
    const T = this.A.track!, def = this.def;
    for (const c of this.cars) {
      if (c.out || c.done) continue;
      const q = trackS(T, c.x, c.z, c.s);
      if (Math.abs(q.s - c.s) < 30) c.s = q.s;
      const lap = Math.max(0, Math.floor(c.s / T.L));
      if (lap > c.lap) { c.lap = lap; if (lap < def.laps) this.events.push({ t: "lap", c, lap: lap + 1 }); }
      if (c.s >= def.laps * T.L && c.alive) { c.done = true; c.finishT = this.time; this.finished++; c.place = this.finished; this.events.push({ t: "finish", c, place: c.place }); }
    }
    // places: finished first, then by distance; wrecked cars last
    const order = this.cars.filter((c) => !c.boss).slice().sort((a, b) => (a.done !== b.done ? (a.done ? -1 : 1) : a.done ? a.place - b.place : !a.alive !== !b.alive ? (a.alive ? -1 : 1) : b.s - a.s));
    order.forEach((c, i) => { if (!c.done) c.place = i + 1; });
    const me = this.me;
    if (me.done) { if (me.place <= def.goal) this.over = "win"; else if (!this.immortal) { this.over = "fail"; this.failWhy = `You finished P${me.place}. You needed the top ${def.goal}!`; } }
    else {
      // too many rivals have already finished for you to make it
      if (this.finished >= def.goal && !this.immortal) { this.over = "fail"; this.failWhy = `${def.goal === 1 ? "Someone else won" : `The top ${def.goal} are full`}. Race again!`; }
    }
  }

  // ================================================================= the Juggernaut
  private bossStep(dt: number) {
    const B = this.boss!, ai = this.bossAi, me = this.me;
    if (!B.alive) return;
    ai.t -= dt;
    switch (ai.phase) {
      case "chase":
        if (ai.t <= 0) { ai.phase = "aim"; ai.t = lerp(1.25, 0.9, this.dk); this.events.push({ t: "boss", k: "aim", v: 0 }); }
        break;
      case "aim": {
        // it locks on: where you'll be
        ai.ax = me.x + me.vx * 0.35; ai.az = me.z + me.vz * 0.35;
        if (ai.t <= 0) { ai.phase = "charge"; ai.t = 2.4; B.fuel = 1; this.events.push({ t: "boss", k: "charge", v: 0 }); }
        break;
      }
      case "charge": if (ai.t <= 0) { ai.phase = "chase"; ai.t = lerp(5.5, 3.4, this.dk); } break;
      case "stun": if (ai.t <= 0) { ai.phase = "chase"; ai.t = lerp(4.5, 3, this.dk); } break;
    }
  }

  // ================================================================= driving (AI and autopilot)
  private drive(c: Car, dt: number) {
    const ai = c.ai;
    if (c.me) { ai.skill = this.autoSkill; ai.aggr = 1; }
    if (c.boss) { this.driveBoss(c, dt); return; }
    ai.thinkT -= dt;
    if (ai.thinkT <= 0) { ai.thinkT = lerp(0.42, 0.12, ai.skill) * this.r.range(0.8, 1.2); this.think(c); ai.noise = (this.r.next() - 0.5) * (1 - ai.skill) * 0.9; }
    if (ai.boostT > 0) ai.boostT -= dt;
    if (ai.evadeT > 0) ai.evadeT -= dt;
    // aim
    let tx = ai.aimX, tz = ai.aimZ;
    if (ai.mode === "fight" && ai.target && ai.target.alive) {
      const T = ai.target, d = Math.hypot(T.x - c.x, T.z - c.z), sp = Math.max(8, Math.hypot(c.vx, c.vz));
      const lead = clamp(d / sp, 0, 1.1) * (0.4 + ai.skill * 0.6);
      tx = T.x + T.vx * lead; tz = T.z + T.vz * lead;
      // smart drivers swing wide and come in at the target's side, not its armoured nose
      if (ai.side && d > 5) {
        const sx = sideX(T.a), sz = sideZ(T.a), sg = Math.sign((c.x - T.x) * sx + (c.z - T.z) * sz) || 1;
        const k = clamp((d - 5) / 10, 0, 1) * (T.hw + 3);
        tx += sx * sg * k; tz += sz * sg * k;
      }
    }
    if (ai.mode === "race") { const T = this.A.track!; const sp = Math.hypot(c.vx, c.vz); const p = trackAt(T, c.s + 9 + sp * 0.55, ai.lane); tx = p.x; tz = p.z; if (ai.target && ai.target.alive && Math.hypot(ai.target.x - c.x, ai.target.z - c.z) < 11) { const k = 0.6; tx = tx * (1 - k) + ai.target.x * k; tz = tz * (1 - k) + ai.target.z * k; } }
    const want = Math.atan2(tx - c.x, tz - c.z) + ai.noise;
    const dA = angDiff(c.a, want);
    const dist = Math.hypot(tx - c.x, tz - c.z);
    let thr = 1, steer = clamp(-dA * 2.4, -1, 1);
    const vf = c.vx * fwdX(c.a) + c.vz * fwdZ(c.a);
    // the target is behind and close: back up and swing round
    if (Math.abs(dA) > 2.1 && dist < 13 && ai.mode !== "race") { thr = -1; steer = clamp(dA * 2.4, -1, 1); }
    // stuck against something: reverse out
    if (thr > 0 && Math.abs(vf) < 1.3 && this.time > 2) { ai.stuckT += dt; if (ai.stuckT > 0.8) { ai.revT = 0.9; ai.stuckT = 0; } } else ai.stuckT = Math.max(0, ai.stuckT - dt);
    if (ai.revT > 0) { ai.revT -= dt; thr = -1; steer = -Math.sign(dA || 1); }
    // keep away from open edges, the ring of fire and active hazards
    const av = this.avoid(c);
    if (av !== null) {
      const dd = angDiff(c.a, av);
      if (this.r.next() < 0.35 + ai.skill * 0.65) { steer = clamp(-dd * 2.6, -1, 1); if (Math.abs(dd) > 1.2 && thr > 0) thr = 0.3; }
    }
    c.thr = thr; c.steer = steer;
    // boost into a lined-up ram
    if (ai.boostT <= 0 && c.fuel > 0.3 && ai.mode === "fight" && Math.abs(dA) < 0.16 && dist > 5 && dist < 24 && this.r.next() < ai.skill * 0.05 * ai.aggr) ai.boostT = this.r.range(0.5, 1.1);
    if (ai.mode === "race" && ai.boostT <= 0 && c.fuel > 0.5 && Math.abs(dA) < 0.1 && this.r.next() < ai.skill * 0.01) ai.boostT = 1;
    if (ai.mode === "flee" && c.me && c.fuel > 0.3 && this.r.next() < 0.02) ai.boostT = 0.6;
    if (ai.mode === "race" && c.me && ai.boostT <= 0 && c.fuel > 0.45 && Math.abs(dA) < 0.12 && this.r.next() < ai.skill * 0.04) ai.boostT = 1.2;
    c.boostOn = ai.boostT > 0;
  }
  /** a direction away from trouble ahead, or null */
  private avoid(c: Car): number | null {
    const A = this.A, sp = Math.hypot(c.vx, c.vz);
    const look = 3 + sp * 0.5;
    const px = c.x + fwdX(c.a) * look, pz = c.z + fwdZ(c.a) * look;
    const toMid = Math.atan2(-c.x, -c.z);
    if (A.poly.length && A.edge !== "none") {
      for (const s of A.segs) if (s.open && (segDist(s, px, pz) < 4.5 || !pointIn(A.poly, px, pz))) return toMid;
    }
    if (this.ring.on && Math.hypot(px, pz) > this.ring.r - 3) return toMid;
    for (const h of A.haz) {
      const dangerous = (h.k === "fire" && this.hazState(h) >= 1) || (h.k === "crusher" && this.hazState(h) >= 1) || h.k === "oil" || (h.k === "spikes" && c.ai.skill > 0.5);
      if (!dangerous) continue;
      const rr = h.k === "crusher" ? 4.6 : h.k === "spikes" ? h.hw : h.r + 1.2;
      if (Math.hypot(px - h.x, pz - h.z) < rr) return Math.atan2(c.x - h.x, c.z - h.z);
    }
    for (const k of this.rocks) if (!k.hit && Math.hypot(px - k.x, pz - k.z) < 3.5) return Math.atan2(c.x - k.x, c.z - k.z);
    return null;
  }
  private think(c: Car) {
    const ai = c.ai, def = this.def, me = this.me;
    const others = this.cars.filter((o) => o !== c && o.alive && !o.out && o.dropT <= 0);
    if (def.type === "race") {
      ai.mode = "race";
      ai.lane = clamp(ai.lane + this.r.range(-1.5, 1.5), -this.A.track!.W * 0.55, this.A.track!.W * 0.55);
      // a rival near you may try to shove you
      ai.target = !c.me && this.r.chance(ai.aggr * 0.5) && Math.abs(me.s - c.s) < 14 ? me : null;
      return;
    }
    // defend: a car charging at your side — turn your nose to it
    for (const o of others) {
      const dx = c.x - o.x, dz = c.z - o.z, d = Math.hypot(dx, dz);
      if (d > 15 || d < 3) continue;
      const ov = Math.hypot(o.vx, o.vz);
      if (ov < 9) continue;
      const head = Math.abs(angDiff(Math.atan2(o.vx, o.vz), Math.atan2(dx, dz)));
      if (head < 0.35 && this.r.next() < ai.skill * 0.55) { ai.mode = "evade"; ai.evadeT = 0.6; ai.aimX = o.x; ai.aimZ = o.z; ai.target = o; return; }
    }
    if (ai.evadeT > 0) return;
    // the autopilot in survival: run from the pack while hurt
    if (c.me && def.type === "survive" && c.hp / c.max < 0.5) {
      let near: Car | null = null, nd = 22;
      for (const o of others) { const d = Math.hypot(o.x - c.x, o.z - c.z); if (d < nd) { nd = d; near = o; } }
      if (near) { const ang = Math.atan2(c.x - near.x, c.z - near.z) + (Math.hypot(c.x, c.z) > this.A.R * 0.55 ? 1.1 : 0); ai.mode = "flee"; ai.aimX = c.x + Math.sin(ang) * 14; ai.aimZ = c.z + Math.cos(ang) * 14; ai.target = null; return; }
    }
    // repair kits when hurt
    if (c.hp / c.max < 0.38) {
      let best: Pickup | null = null, bd = 30;
      for (const p of this.pickups) if (p.on && p.k === "repair") { const d = Math.hypot(p.x - c.x, p.z - c.z); if (d < bd) { bd = d; best = p; } }
      if (best && this.r.next() < 0.6) { ai.mode = "repair"; ai.aimX = best.x; ai.aimZ = best.z; return; }
    }
    if (def.type === "crown") {
      const zx = this.crown.x, zz = this.crown.z, inZ = Math.hypot(c.x - zx, c.z - zz) < this.crown.r;
      const rivalsIn = this.zoneCars().filter((o) => o !== c);
      // not every rival cares about the crown: some just brawl (more go for it as it gets harder)
      if (!c.me && !inZ && this.r.next() > lerp(0.45, 0.85, this.dk)) { /* fall through to a normal target */ }
      else if (rivalsIn.length && (inZ ? !c.me || rivalsIn.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < 9) : this.r.chance(0.6))) { ai.mode = "fight"; ai.target = rivalsIn.reduce((a, b) => (Math.hypot(a.x - c.x, a.z - c.z) < Math.hypot(b.x - c.x, b.z - c.z) ? a : b)); return; }
      else { ai.mode = "zone"; ai.aimX = zx + this.r.range(-2, 2); ai.aimZ = zz + this.r.range(-2, 2); ai.target = null; return; }
    }
    if (def.type === "bomb") {
      const carrier = others.find((o) => o.bomb);
      if (c.bomb) { ai.mode = "fight"; ai.target = others.reduce<Car | null>((a, b) => (!a || Math.hypot(b.x - c.x, b.z - c.z) < Math.hypot(a.x - c.x, a.z - c.z) ? b : a), null); return; }
      if (carrier && Math.hypot(carrier.x - c.x, carrier.z - c.z) < 22 && (c.me || this.r.next() < ai.skill * 0.7)) {
        ai.mode = "flee";
        // run away from the bomb, round the arena rather than into a wall
        const ang = Math.atan2(c.x - carrier.x, c.z - carrier.z) + (Math.hypot(c.x, c.z) > this.A.R * 0.6 ? 0.9 : 0);
        ai.aimX = c.x + Math.sin(ang) * 14; ai.aimZ = c.z + Math.cos(ang) * 14; ai.target = null;
        return;
      }
    }
    // pick a target: weak, near, whoever hit you last — and you, more as it gets harder
    let best: Car | null = null, bs = 1e9;
    const left = others.length;
    const hunted = def.type === "hunt" || def.type === "survive";
    // only a few rivals gang up on you at once (more as it gets harder)
    const cap = this.time < 4 ? 0 : 1 + Math.floor(this.dk * 1.6 + Math.max(0, def.d - 1) * 2);
    let onMe = 0; for (const o of others) if (!o.me && o.ai.target === me && o.ai.mode === "fight") onMe++;
    if (c.ai.target === me) onMe--;
    for (const o of others) {
      let s = Math.hypot(o.x - c.x, o.z - c.z) / 30 + (o.hp / o.max) * (c.me ? 1.2 : 0.6);
      if (o === c.lastBy && this.time - c.lastByT < 6) s -= 0.5;
      if (o.me && !c.me) s -= (lerp(0.1, 0.75, this.dk) + (left <= 2 ? 0.45 : 0) + (hunted ? 0.5 : 0)) * ai.aggr - (onMe >= cap ? 1.5 : 0);
      if (c.me && o.boss) s -= o.stunT > 0 ? 2.5 : 0.7;
      if (s < bs) { bs = s; best = o; }
    }
    ai.mode = "fight"; ai.target = best;
    ai.side = this.r.next() < (c.me ? ai.skill : ai.skill * 0.8);
    if (!best) { ai.aimX = 0; ai.aimZ = 0; }
  }
  private driveBoss(c: Car, dt: number) {
    const ai = this.bossAi, me = this.me;
    void dt;
    let tx = me.x + me.vx * 0.6, tz = me.z + me.vz * 0.6;
    if (ai.phase === "aim" || ai.phase === "charge") { tx = ai.ax; tz = ai.az; }
    const want = Math.atan2(tx - c.x, tz - c.z);
    const dA = angDiff(c.a, want);
    if (ai.phase === "stun") { c.thr = 0; c.steer = 0; c.boostOn = false; return; }
    if (ai.phase === "aim") { c.thr = -0.25; c.steer = clamp(-dA * 2, -1, 1); c.boostOn = false; return; }
    if (ai.phase === "charge") { c.thr = 1; c.steer = clamp(-dA * 0.25, -0.15, 0.15); c.boostOn = false; return; }
    c.thr = Math.abs(dA) > 2.2 ? -0.6 : 0.75; c.steer = clamp(-dA * 2.2, -1, 1) * (c.thr < 0 ? -1 : 1); c.boostOn = false;
    const av = this.avoid(c);
    if (av !== null) c.steer = clamp(-angDiff(c.a, av) * 2, -1, 1);
  }

  /** for the HUD: the car that is after you, if any */
  get hunter(): Car | null {
    // only a real threat: a rival charging at you, closing fast, about to hit within a second and a half
    const me = this.me;
    for (const c of this.cars) {
      if (c.me || !c.alive || c.out || c.ai.target !== me || c.ai.mode !== "fight") continue;
      const dx = me.x - c.x, dz = me.z - c.z, d = Math.hypot(dx, dz);
      if (d > 24 || d < 0.1) continue;
      const close = ((c.vx - me.vx) * dx + (c.vz - me.vz) * dz) / d;
      if (close > 9 && d / close < 1.5) return c;
    }
    return null;
  }
}
