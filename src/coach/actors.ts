// Cliffhanger Coach: everything on the road that isn't the coach or a rider. Traffic both ways (oncoming cars honk if
// you're in their lane, slow cars pull over when you honk), animals crossing in herds, speed bumps, jump ramps, falling
// rocks with red warning rings, goo puddles, coin lines, coin crates, hearts and power-up boxes, the Road Rascals (hook
// buggies, ram bikes, goo vans and claw drones that try to snatch riders), the stage boss, the roof turret's shots, the
// bombs that drop behind the coach, the bus shelters and the glowing stop bays. It also holds the autopilot driver used
// for the home screen, the cinematics and the preview clip. Everything is pooled: nothing is made while playing.
import * as THREE from "three";
import type { Game } from "./game";
import { Pool } from "./pool";
import { Builder } from "./geo";
import { BODY, GLOW, TRIM, bossModel, carModel, pickModel, raiderModel, type BossModel, type PickKind, type RaiderKind } from "./models";
import { CAR_LEN } from "./models";
import { animalModel, shelterModel } from "./props";
import { EDGE, LANE, roadPt } from "./road";
import { BOSS_NAME } from "./stages";
import { POWERS, POWER_COLOR, POWER_NAME, bombOf, type PowerId } from "./gear";
import { MAX_LIVES } from "./save";
import { sfx, type CoachSfx } from "./sound";
import { clamp, lerp } from "./rng";
import type { AnimalKind, BossKind, CarKind, Region } from "./regions";
import type { Animal, Car, Obst, ObstKind, Pick, Raider, Shot } from "./types";

const COACH_HW = 1.35;
const CAR_W: Partial<Record<CarKind, number>> = { truck: 2.4, camper: 2.3, van: 2.1, tractor: 2.0, tuk: 1.4, pickup: 2.0 };
const CAR_COLORS = ["#ff5a5a", "#3a8aff", "#ffd23a", "#3ad87a", "#f4f4f8", "#ff8a3a", "#b07aff", "#3ad8d8", "#2a2e38", "#ff6ab0"];
const RAIDER_COL: Record<RaiderKind, [string, string]> = { buggy: ["#7a3aff", "#ffd23a"], bike: ["#ff3a8a", "#ffe14a"], goo: ["#3acb5a", "#c8ff3a"], drone: ["#ff7a2a", "#5ad8ff"] };
const RAIDER_NAME: Record<RaiderKind, string> = { buggy: "Hook Buggy", bike: "Ram Bike", goo: "Goo Van", drone: "Claw Drone" };
const RAIDER_HP: Record<RaiderKind, number> = { buggy: 60, bike: 42, goo: 75, drone: 48 };
const ANIMALS: AnimalKind[] = ["sheep", "cow", "deer", "penguin", "goat"];
const ANIMAL_SFX: Record<AnimalKind, CoachSfx> = { sheep: "baa", cow: "moo", deer: "bonk", penguin: "bonk", goat: "baa" };
const FLYING: Record<BossKind, number> = { rig: 0, gyro: 8, dozer: 0, monster: 0, blimp: 15, walker: 0 };
const tV = new THREE.Vector3(), tV2 = new THREE.Vector3(), tM = new THREE.Matrix4(), tM2 = new THREE.Matrix4(), tQ = new THREE.Quaternion(), tE = new THREE.Euler(), tS = new THREE.Vector3(1, 1, 1);
type NX = { coin: number; crate: number; power: number; heart: number; bump: number; ramp: number; car: number; animal: number };
const tCol = new THREE.Color();
const SHOTS = 120, CARS = 26, ANIM = 16, OBST = 70, PICKS = 280, RAID = 16, WARNS = 40, BEAMS = 28;

interface BossKit { body: Pool; spin: Pool | null; m: BossModel }

export class Actors {
  private g: Game;
  cars: Car[] = []; animals: Animal[] = []; obst: Obst[] = []; picks: Pick[] = []; raiders: Raider[] = []; shots: Shot[] = [];
  private rvy = new Float32Array(RAID); private shotSlot = new Int16Array(SHOTS).fill(-1); private warnSlot = new Int16Array(WARNS).fill(-1); private beamSlot = new Int16Array(BEAMS).fill(-1);
  private carPools = new Map<CarKind, Pool>(); private animalPools = new Map<AnimalKind, Pool>();
  private raiderPools: Record<RaiderKind, Pool>; private pickPools: Record<PickKind, Pool>; private obstPools: Partial<Record<ObstKind, Pool>> = {};
  private shotPool: Pool; private ringPool: Pool; private beamPool: Pool; private shelterPool: Pool; private zonePool: Pool;
  private bossKits = new Map<BossKind, BossKit>(); private bossKit: BossKit | null = null;
  private rp = roadPt(); private rp2 = roadPt(); private pq = { s: 0, u: 0 }; private P = { x: 0, y: 0, z: 0, psi: 0 };
  private nx: NX = { coin: 0, crate: 0, power: 0, heart: 0, bump: 0, ramp: 0, car: 0, animal: 0 };
  raidersNear = 0; fireHeld = false; bossCleared = true; private bossSpawned = false; private raidLeft = 0; private raidT = 10; private legStartS = 0;
  private fireT = 0; private gunSfxT = 0; private hitSfxT = 0; private coinStreak = 0; private coinT = 0; private t = 0; private turretYaw = 0; private botLane = LANE; private botHornT = 0; private rockT = 4;
  private bot = { steer: 0, gas: 0, brake: 0 };
  private tgtKind = -1; private tgtI = -1;

  constructor(g: Game) {
    this.g = g;
    for (let i = 0; i < CARS; i++) this.cars.push({ on: false, kind: "sedan", slot: -1, s: 0, u: 0, v: 0, lane: 1, L: 4.5, W: 1.9, tu: 0, honkT: 0, wreck: 0, x: 0, y: 0, z: 0, wx: 0, wz: 0, wy: 0, yaw: 0, spin: 0, body: "#fff", flash: 0, hitT: 0 });
    for (let i = 0; i < ANIM; i++) this.animals.push({ on: false, kind: 0, slot: -1, s: 0, u: 0, du: 0, t: 0, hop: 0, flee: 0, yaw: 0, bonk: 0, x: 0, y: 0, z: 0, vy: 0, vx: 0, vz: 0 });
    for (let i = 0; i < OBST; i++) this.obst.push({ on: false, kind: "rock", slot: -1, s: 0, u: 0, w: 1, t: 0, life: 0, y: 0, vy: 0, hp: 0, fall: false, owner: -1 });
    for (let i = 0; i < PICKS; i++) this.picks.push({ on: false, kind: "coin", power: null, slot: -1, s: 0, u: 0, y: 0, t: 0, fly: 0, x: 0, z: 0 });
    for (let i = 0; i < RAID; i++) this.raiders.push({ on: false, kind: "buggy", slot: -1, s: 0, u: 0, v: 0, y: 0, hp: 1, max: 1, tu: 0, cd: 0, flash: 0, stun: 0, slow: 0, spin: 0, wreck: 0, x: 0, z: 0, wy: 0, yaw: 0, grab: 0, target: -1, side: 1, name: "", minion: false });
    for (let i = 0; i < SHOTS; i++) this.shots.push({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, dmg: 0, mine: false, splash: 0, home: 0, col: new THREE.Color(), size: 0.3, lob: false, tgt: -1, stun: 0, slow: 0 });
    const low = g.low;
    this.raiderPools = { buggy: this.mk(raiderModel("buggy", low), 8, true), bike: this.mk(raiderModel("bike", low), 8, true), goo: this.mk(raiderModel("goo", low), 6, true), drone: this.mk(raiderModel("drone", low), 8, false) };
    this.pickPools = { coin: this.mk(pickModel("coin"), 240), heart: this.mk(pickModel("heart"), 8), power: this.mk(pickModel("power"), 16), crate: this.mk(pickModel("crate"), 24, true) };
    this.obstPools.rock = this.mk(geoRock(), 24, true); this.obstPools.bump = this.mk(geoBump(), 12); this.obstPools.ramp = this.mk(geoRamp(), 10, true);
    this.obstPools.goo = this.mk(geoGoo(), 16); this.obstPools.peel = this.mk(geoPeel(), 18); this.obstPools.glue = this.mk(geoGlue(), 6);
    const sg = new Builder(); sg.ico(1, GLOW, {}, 1); this.shotPool = this.mk(sg.build(), SHOTS);
    const rg = new Builder(); rg.add(new THREE.RingGeometry(0.84, 1, 36).rotateX(-Math.PI / 2), GLOW); rg.add(new THREE.RingGeometry(0.32, 0.4, 24).rotateX(-Math.PI / 2), GLOW); this.ringPool = this.mk(rg.build(), WARNS);
    const bg = new Builder(); bg.box(1, 1, 1, GLOW, { z: 0.5 }); this.beamPool = this.mk(bg.build(), BEAMS);
    this.shelterPool = this.mk(shelterModel(), 10, true);
    this.zonePool = this.mk(geoZone(), 8);
    for (const p of [this.ringPool, this.zonePool]) p.mesh.renderOrder = 3;
  }
  private mk(geo: THREE.BufferGeometry, cap: number, shadow = false) { const p = new Pool(geo, this.g.vmat, cap, shadow && this.g.renderer.shadowMap.enabled); this.g.world.root.add(p.mesh); return p; }

  // ---------------------------------------------------------------- stage and leg
  clear() {
    for (const c of this.cars) c.on = false; for (const a of this.animals) a.on = false; for (const o of this.obst) o.on = false; for (const p of this.picks) p.on = false; for (const r of this.raiders) r.on = false; for (const s of this.shots) s.on = false;
    this.shotSlot.fill(-1); this.warnSlot.fill(-1); this.beamSlot.fill(-1);
    for (const p of this.carPools.values()) p.clear(); for (const p of this.animalPools.values()) p.clear();
    for (const p of Object.values(this.raiderPools)) p.clear(); for (const p of Object.values(this.pickPools)) p.clear(); for (const p of Object.values(this.obstPools)) p!.clear();
    this.shotPool.clear(); this.ringPool.clear(); this.beamPool.clear(); this.shelterPool.clear(); this.zonePool.clear();
    // the region's traffic and animals (built behind the stage fade)
    const rg = this.g.plan.region;
    for (const k of rg.traffic) if (!this.carPools.has(k)) this.carPools.set(k, this.mk(carModel(k, this.g.low), 10, true));
    for (const k of rg.animals) if (!this.animalPools.has(k)) this.animalPools.set(k, this.mk(animalModel(k), 12, false));
    this.raidersNear = 0; this.bossSpawned = false; this.bossCleared = true; this.g.boss.dead = 0; this.g.boss.on = false;
  }
  hideBoss() { if (this.bossKit) { this.bossKit.body.clear(); this.bossKit.spin?.clear(); } }
  onLeg() {
    const g = this.g, c = g.cs, leg = g.leg;
    const lo = c.s + 80, hi = c.s + 640;
    for (const k of Object.keys(this.nx) as (keyof NX)[]) this.nx[k] = clamp(this.nx[k], lo, hi);
    this.raidLeft = leg.raiders; this.raidT = 6 + g.R() * 6; this.legStartS = Math.max(c.s, g.road.legS[g.legI] ?? c.s);
    this.bossSpawned = false; this.bossCleared = leg.kind !== "boss"; this.rockT = 3;
  }

  // ---------------------------------------------------------------- per frame
  update(dt: number) {
    const g = this.g;
    this.t += dt;
    if (g.mode !== "fail") this.spawn(dt);
    this.updCars(dt); this.updAnimals(dt); this.updObst(dt); this.updPicks(dt); this.updRaiders(dt); this.updBoss(dt);
    this.updTurret(dt); this.updShots(dt); this.updWarns(dt); this.updBeams(dt);
    const zp = 1.6 + Math.sin(this.t * 4) * 0.8;
    for (let i = 0; i < this.zonePool.inUse; i++) this.zonePool.effects(i, 0, zp);
    for (const p of this.carPools.values()) p.commit(); for (const p of this.animalPools.values()) p.commit();
    for (const p of Object.values(this.raiderPools)) p.commit(); for (const p of Object.values(this.pickPools)) p.commit(); for (const p of Object.values(this.obstPools)) p!.commit();
    this.shotPool.commit(); this.ringPool.commit(); this.beamPool.commit(); this.shelterPool.commit(); this.zonePool.commit();
    if (this.bossKit) { this.bossKit.body.commit(); this.bossKit.spin?.commit(); }
  }
  /** road point (s, u) to world */
  private pos(s: number, u: number) {
    const rp = this.g.road.at(s, this.rp), P = this.P;
    P.x = rp.x - Math.cos(rp.psi) * u; P.z = rp.z + Math.sin(rp.psi) * u; P.y = rp.y + u * rp.bank; P.psi = rp.psi;
    return P;
  }
  private nearStop(s: number, m: number) { for (const st of this.g.road.stops) if (Math.abs(st.s - s) < m) return true; return false; }
  private straight(s: number) { const road = this.g.road; for (let d = -30; d <= 30; d += 10) { road.at(s + d, this.rp2); if (Math.abs(this.rp2.k) > 0.007 || this.rp2.br > 0.4) return false; } return true; }

  // ---------------------------------------------------------------- spawning along the road
  private spawn(dt: number) {
    const g = this.g, c = g.cs, leg = g.leg, R = g.R, nx = this.nx;
    const lim = Math.min(c.s + 620, g.road.sHead - 20);
    while (nx.coin < lim) { this.coinLine(nx.coin); nx.coin += (150 + R() * 170) / leg.coins; }
    while (nx.crate < lim) { if (!this.nearStop(nx.crate, 35)) this.addPick("crate", nx.crate, R() < 0.7 ? LANE : -LANE, 0.55, null); nx.crate += 360 + R() * 420; }
    while (nx.power < lim) { if (!this.nearStop(nx.power, 30)) this.addPick("power", nx.power, R() < 0.65 ? LANE : -LANE, 1.6, POWERS[Math.floor(R() * POWERS.length)]); nx.power += 380 + R() * 360; }
    while (nx.heart < lim) { if (g.lives < MAX_LIVES && !this.nearStop(nx.heart, 30)) this.addPick("heart", nx.heart, R() < 0.6 ? LANE : -LANE, 1.7, null); nx.heart += 1250 + R() * 900; }
    while (nx.bump < lim) { if (!this.nearStop(nx.bump, 55) && this.g.road.at(nx.bump, this.rp2).br < 0.3) this.addObst("bump", nx.bump, 0, 4.2, 0, 1); nx.bump += (1000 / (leg.bumps * 2.2 + 0.05)) * (0.6 + R() * 0.8); }
    while (nx.ramp < lim) {
      if (leg.ramps > 0 && !this.nearStop(nx.ramp, 90) && this.straight(nx.ramp)) {
        const u = R() < 0.75 ? LANE : -LANE; this.addObst("ramp", nx.ramp, u, 1.5, 0, 1);
        for (let i = 0; i < 7; i++) this.addPick("coin", nx.ramp + 7 + i * 3.4, u, 2 + Math.sin(((i + 0.5) / 7) * Math.PI) * 3.4, null);
      }
      nx.ramp += leg.ramps > 0 ? (1000 / (leg.ramps * 2.4)) * (0.6 + R() * 0.8) : 700;
    }
    while (nx.car < lim) { this.spawnCar(nx.car); nx.car += (1000 / Math.max(1, leg.traffic)) * (0.5 + R()); }
    while (nx.animal < lim) { if (leg.animals > 0) this.spawnAnimals(nx.animal); nx.animal += leg.animals > 0 ? (1000 / (leg.animals * 2.2)) * (0.6 + R() * 0.8) : 700; }
    if (g.mode !== "play") return;
    // falling rocks on rockslide legs
    if (leg.rocks > 0 && c.dock < 0) {
      this.rockT -= dt;
      if (this.rockT <= 0) {
        this.rockT = (5.5 + R() * 4) / leg.rocks;
        const s = c.s + 25 + Math.max(0, c.v) * 2.2 + R() * 25;
        if (!this.nearStop(s, 40)) this.dropRock(s, (R() < 0.6 ? c.u : R() < 0.5 ? LANE : -LANE) + (R() - 0.5) * 1.5, 1.4);
      }
    }
    // Road Rascal waves
    if (this.raidLeft > 0 && c.dock < 0 && c.s > this.legStartS + 150) {
      this.raidT -= dt;
      let alive = 0; for (const r of this.raiders) if (r.on && r.wreck <= 0) alive++;
      if (this.raidT <= 0 && alive < 2 + Math.floor(leg.raidLevel * 3)) { this.wave(); this.raidT = 13 + R() * 10 - leg.raidLevel * 5; }
    }
  }
  private coinLine(s0: number) {
    if (this.nearStop(s0, 45)) return;
    const R = this.g.R, n = 6 + Math.floor(R() * 7), pat = Math.floor(R() * 4), lane = R() < 0.72 ? LANE : -LANE;
    for (let i = 0; i < n; i++) {
      const k = i / Math.max(1, n - 1);
      const u = pat === 0 ? lane : pat === 1 ? LANE * Math.cos(i * 0.6) : pat === 2 ? lerp(LANE, -LANE, k * k * (3 - 2 * k)) : lane;
      this.addPick("coin", s0 + i * 3.4, u, 1.3 + (pat === 3 ? Math.sin(k * Math.PI) * 1.4 : 0), null);
    }
  }
  private addPick(kind: PickKind, s: number, u: number, y: number, power: PowerId | null) {
    const p = this.picks.find((q) => !q.on); if (!p) return;
    const slot = this.pickPools[kind].take(); if (slot < 0) return;
    p.on = true; p.kind = kind; p.power = power; p.slot = slot; p.s = s; p.u = u; p.y = y; p.t = Math.random() * 6; p.fly = 0;
    if (kind === "power" && power) this.pickPools.power.paint(slot, POWER_COLOR[power], "#ffffff");
    if (kind === "power") this.pickPools.power.effects(slot, 0, 2.5);
  }
  private addObst(kind: ObstKind, s: number, u: number, w: number, life: number, hp: number) {
    const o = this.obst.find((q) => !q.on); const pool = this.obstPools[kind]; if (!o || !pool) return null;
    const slot = pool.take(); if (slot < 0) return null;
    o.on = true; o.kind = kind; o.slot = slot; o.s = s; o.u = u; o.w = w; o.t = 0; o.life = life; o.y = 0; o.vy = 0; o.hp = hp; o.fall = false; o.owner = -1;
    if (kind === "rock") { const rg = this.g.plan.region; pool.paint(slot, rg.rock, rg.rock2); }
    if (kind === "ramp") pool.paint(slot, "#ff8a2a", "#ffe14a");
    return o;
  }
  private dropRock(s: number, u: number, w: number) {
    u = clamp(u, -EDGE + 1.2, EDGE - 1.2);
    const o = this.addObst("rock", s, u, w, 0, 30); if (!o) return;
    o.fall = true; o.y = 34; o.t = 0;
    this.warn(s, u, w + 1.2, 1.35, 0, 1);
    this.g.snd("rocks", this.pos(s, u).x, this.P.z, 0.8);
  }
  warn(s: number, u: number, r: number, max: number, dmg: number, kind: 0 | 1 | 2) {
    const ws = this.g.warns;
    for (let i = 0; i < ws.length; i++) {
      const w = ws[i]; if (w.on) continue;
      const slot = this.ringPool.take(); if (slot < 0) return;
      w.on = true; w.s = s; w.u = u; w.r = r; w.t = 0; w.max = max; w.dmg = dmg; w.kind = kind; this.warnSlot[i] = slot;
      this.ringPool.paint(slot, "#ffffff", kind === 2 ? "#3aff8a" : "#ff3a3a");
      return;
    }
  }
  private addBeam(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: string, w: number, t: number) {
    const bs = this.g.beams;
    for (let i = 0; i < bs.length; i++) {
      const b = bs[i]; if (b.on) continue;
      const slot = this.beamPool.take(); if (slot < 0) return;
      b.on = true; b.x0 = x0; b.y0 = y0; b.z0 = z0; b.x1 = x1; b.y1 = y1; b.z1 = z1; b.t = t; b.w = w; b.c.set(color); this.beamSlot[i] = slot;
      this.beamPool.paint(slot, "#ffffff", b.c); this.beamPool.effects(slot, 0, 6);
      this.drawBeam(slot, b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, w);
      return;
    }
  }
  private drawBeam(slot: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, w: number) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, h = Math.hypot(dx, dz), L = Math.hypot(h, dy);
    this.beamPool.place(slot, x0, y0, z0, Math.atan2(dx, dz), -Math.atan2(dy, h), 0, w, w, Math.max(0.01, L));
  }

  // ---------------------------------------------------------------- traffic
  private spawnCar(s: number) {
    const g = this.g, R = g.R, leg = g.leg, rg = g.plan.region;
    if (this.nearStop(s, 20)) return;
    const slow = R() < Math.min(0.6, 0.22 + 0.2 * leg.slow);
    const u = slow ? LANE : -LANE;
    for (const q of this.cars) if (q.on && Math.abs(q.s - s) < 16 && Math.abs(q.u - u) < 1.5) return;
    const car = this.cars.find((q) => !q.on); if (!car) return;
    const kind = rg.traffic[Math.floor(R() * rg.traffic.length)];
    const pool = this.carPools.get(kind); if (!pool) return;
    const slot = pool.take(); if (slot < 0) return;
    car.on = true; car.kind = kind; car.slot = slot; car.s = s; car.u = u; car.tu = u; car.lane = slow ? 1 : -1;
    car.v = slow ? 4.5 + R() * 4 : -(9 + R() * 6 + g.plan.diff * 3);
    if (kind === "tractor") car.v = slow ? 3.2 : -5;
    car.L = CAR_LEN[kind]; car.W = CAR_W[kind] ?? 1.9; car.honkT = 0; car.wreck = 0; car.y = 0; car.wy = 0; car.spin = 0; car.flash = 0; car.hitT = 0;
    car.body = kind === "taxi" ? "#ffd23a" : kind === "hover" ? "#5ad8ff" : CAR_COLORS[Math.floor(R() * CAR_COLORS.length)];
    pool.paint(slot, car.body, kind === "hover" ? "#ff3ab0" : "#ffffff");
  }
  private freeCar(car: Car) { car.on = false; this.carPools.get(car.kind)?.put(car.slot); car.slot = -1; }
  private updCars(dt: number) {
    const g = this.g, c = g.cs, cm = g.cm;
    for (const car of this.cars) {
      if (!car.on) continue;
      const pool = this.carPools.get(car.kind)!;
      if (car.wreck > 0) {
        car.wreck += dt; car.wy -= 20 * dt; car.y += car.wy * dt;
        if (car.y < 0) { car.y = 0; car.wy = Math.abs(car.wy) * 0.3; car.spin *= 0.6; }
        car.s += car.v * dt; car.v *= 1 - Math.min(1, dt * 1.2); car.u += car.tu * dt; car.tu *= 1 - Math.min(1, dt * 1.5); car.yaw += car.spin * dt;
        const P = this.pos(car.s, car.u);
        pool.place(car.slot, P.x, P.y + car.y, P.z, P.psi + car.yaw, car.wreck * 1.5 * Math.sign(car.spin), 0);
        if (car.wreck > 3.2 || car.s < c.s - 120) this.freeCar(car);
        continue;
      }
      car.s += car.v * dt;
      if (car.honkT > 0) car.honkT -= dt;
      // oncoming cars: honk and squeeze onto their shoulder when you're in their lane
      if (car.v < 0) {
        const d = car.s - c.s;
        if (d > 0 && d < 75 && c.u < 0.4 && car.honkT <= 0 && g.mode === "play") { car.honkT = 2.4; g.snd("horn_car", this.pos(car.s, car.u).x, this.P.z, 0.75); }
        car.tu = d > 0 && d < 45 && c.u < -0.2 ? -(EDGE - car.W / 2 - 0.2) : -LANE;
      } else if (car.hitT > 0) { car.hitT -= dt; if (car.hitT <= 0) car.tu = LANE; }
      // slow cars don't run into each other
      if (car.v > 0) for (const q of this.cars) if (q !== car && q.on && q.wreck <= 0 && q.v > 0 && q.s > car.s && q.s - car.s < q.L / 2 + car.L / 2 + 3 && Math.abs(q.u - car.u) < 1.5) { car.v = Math.min(car.v, q.v); break; }
      car.u += (car.tu - car.u) * Math.min(1, dt * 1.6);
      const ds = car.s - c.s, du = car.u - c.u;
      if (Math.abs(ds) < car.L / 2 + cm.len / 2 && Math.abs(du) < car.W / 2 + COACH_HW && !(c.air && c.lift > 1.6) && g.mode !== "attract") this.crashCar(car);
      else if (ds < -120 || ds > 950) { this.freeCar(car); continue; }
      const P = this.pos(car.s, car.u);
      pool.place(car.slot, P.x, P.y, P.z, P.psi + (car.v < 0 ? Math.PI : 0) - (car.tu - car.u) * 0.12 * Math.sign(car.v), -g.grade(car.s) * Math.sign(car.v), 0);
    }
  }
  private crashCar(car: Car) {
    const g = this.g, c = g.cs, R = g.R;
    const vr = c.v - car.v, imp = Math.abs(vr), side = Math.sign(car.u - c.u) || 1;
    const shield = g.powers.shield > 0;
    car.wreck = 0.001; car.wy = 4 + imp * 0.22; car.spin = (R() < 0.5 ? -1 : 1) * (2 + imp * 0.14); car.tu = side * (2 + imp * 0.1);
    const ahead = car.s > c.s;
    if (car.v > 0 && ahead) { c.v = Math.max(car.v * 0.8, c.v * 0.5); car.v = c.v + 4; }
    else if (car.v < 0) { c.v *= 0.25; car.v = c.v + 2; }
    else car.v = c.v * 0.6;
    const P = this.pos(car.s, car.u); car.x = P.x; car.z = P.z;
    if (!shield) { g.jolt(-side * imp * 0.12, imp * 0.32, imp * 0.08); g.hurt(imp * 1.6 + 4, car.x, car.z); }
    g.shake = Math.max(g.shake, Math.min(1, imp / 18));
    g.snd(imp > 16 ? "crash_big" : "crash", P.x, P.z);
    g.sparkBurst(P.x, P.y + 1, P.z, 0xffc070, 14);
    for (let i = 0; i < 8; i++) g.smoke.spawn(P.x, P.y + 1, P.z, (Math.random() - 0.5) * 5, 1 + Math.random() * 2, (Math.random() - 0.5) * 5, 1.4, 1, 3, 0x5a5a60, 0.6, 0, 0.8);
    if (!shield && imp > 6) g.ev({ k: "warn", text: car.v < 0 ? "Head-on crash! Stay in your lane" : "Crash! Pass slow cars in the other lane" });
  }
  // ---------------------------------------------------------------- animals
  private spawnAnimals(s: number) {
    const g = this.g, R = g.R, rg = g.plan.region;
    if (!rg.animals.length || this.nearStop(s, 45)) return;
    const kind = rg.animals[Math.floor(R() * rg.animals.length)], pool = this.animalPools.get(kind); if (!pool) return;
    const n = kind === "cow" ? 1 + Math.floor(R() * 2) : 1 + Math.floor(R() * 3), side = R() < 0.5 ? -1 : 1;
    for (let i = 0; i < n; i++) {
      const a = this.animals.find((q) => !q.on); if (!a) return;
      const slot = pool.take(); if (slot < 0) return;
      a.on = true; a.kind = ANIMALS.indexOf(kind); a.slot = slot; a.s = s + i * 2.4 + R(); a.u = side * (EDGE + 2.5 + i * 0.9); a.du = -side * (1.1 + R() * 0.6); a.t = 0; a.flee = 0; a.bonk = 0; a.hop = R() * 6; a.vy = 0;
    }
  }
  private updAnimals(dt: number) {
    const g = this.g, c = g.cs, cm = g.cm;
    for (const a of this.animals) {
      if (!a.on) continue;
      const kind = ANIMALS[a.kind], pool = this.animalPools.get(kind);
      if (!pool) { a.on = false; continue; }
      if (a.bonk > 0) {
        a.bonk += dt; a.vy -= 18 * dt; a.x += a.vx * dt; a.z += a.vz * dt; a.y += a.vy * dt;
        const gy = this.groundY(a.x, a.z);
        if (a.y < gy) { a.y = gy; a.vy = a.vy < -3 ? -a.vy * 0.35 : 0; a.vx *= 0.5; a.vz *= 0.5; }
        const sp = a.vy !== 0 ? a.bonk * 9 : 0;
        pool.place(a.slot, a.x, a.y, a.z, a.yaw + sp, sp * 0.6, 0);
        if (a.bonk > 3.5) { a.on = false; pool.put(a.slot); }
        continue;
      }
      const ds = a.s - c.s;
      if (ds < 110) a.t += dt;
      const moving = a.t > 0;
      if (moving) a.u += a.du * dt * (a.flee > 0 ? 3.2 : 1);
      if ((Math.abs(a.u) > EDGE + 5 && Math.sign(a.u) === Math.sign(a.du)) || ds < -60) { a.on = false; pool.put(a.slot); continue; }
      const du = a.u - c.u;
      if (Math.abs(ds) < cm.len / 2 + 0.7 && Math.abs(du) < COACH_HW + 0.5 && !(c.air && c.lift > 1.2) && g.mode !== "attract") {
        const P = this.pos(a.s, a.u);
        a.bonk = 0.001; a.x = P.x; a.y = P.y; a.z = P.z;
        const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), side = Math.sign(du) || 1;
        a.vx = fx * c.v * 0.7 - Math.cos(c.yaw) * side * 3; a.vz = fz * c.v * 0.7 + Math.sin(c.yaw) * side * 3; a.vy = 6 + Math.abs(c.v) * 0.2;
        g.snd(ANIMAL_SFX[kind], P.x, P.z); g.snd("bonk", P.x, P.z, 0.8);
        g.jolt(0, Math.abs(c.v) * 0.06, 0.45); g.hurt(3); c.v *= 0.9;
        g.popAt(P.x, P.y + 2, P.z, "Bonk!", "#ffd23a");
        continue;
      }
      const P = this.pos(a.s, a.u);
      const rx = -Math.cos(P.psi) * Math.sign(a.du), rz = Math.sin(P.psi) * Math.sign(a.du);
      a.yaw = Math.atan2(rx, rz);
      const hop = moving ? Math.abs(Math.sin(a.t * (kind === "penguin" ? 12 : 8) + a.hop)) * (kind === "deer" || kind === "goat" ? 0.25 : 0.1) : 0;
      const y = Math.abs(a.u) < EDGE + 0.3 ? P.y : this.groundY(P.x, P.z);
      pool.place(a.slot, P.x, y + hop, P.z, a.yaw + (kind === "penguin" && moving ? Math.sin(a.t * 12) * 0.2 : 0), 0, 0);
    }
  }
  private groundY(x: number, z: number) {
    const g = this.g, p = g.road.project(x, z, g.cs.s, this.pq);
    if (Math.abs(p.u) < EDGE + 0.2) { const rp = g.road.at(p.s, this.rp2); return rp.y + p.u * rp.bank; }
    const h = g.world.groundAt(x, z), fl = g.plan.region.floor;
    return fl === "sea" || fl === "lava" ? Math.max(h, -0.5) : fl === "cloud" ? Math.max(h, -6) : h;
  }

  // ---------------------------------------------------------------- obstacles
  private updObst(dt: number) {
    const g = this.g, c = g.cs, cm = g.cm;
    for (let i = 0; i < this.obst.length; i++) {
      const o = this.obst[i];
      if (!o.on) continue;
      const pool = this.obstPools[o.kind]!;
      o.t += dt;
      if (o.life > 0 && o.t > o.life) { this.freeObst(o); continue; }
      const ds = o.s - c.s, du = o.u - c.u;
      if (ds < -80) { this.freeObst(o); continue; }
      const P = this.pos(o.s, o.u);
      switch (o.kind) {
        case "rock": {
          if (o.fall) {
            const k = Math.min(1, o.t / 1.35); o.y = 34 * (1 - k * k);
            if (k >= 1) {
              o.fall = false; o.y = 0;
              g.snd("thud", P.x, P.z); g.dust(P.x, P.y, P.z, 8);
              for (let n = 0; n < 8; n++) g.chips.spawn(P.x, P.y + 0.5, P.z, (Math.random() - 0.5) * 8, 3 + Math.random() * 4, (Math.random() - 0.5) * 8, 1, 0.4, 0.4, 0x8a7a6a, 1, 18, 0.3, 0, P.y);
              if (Math.abs(ds) < cm.len / 2 + o.w && Math.abs(du) < COACH_HW + o.w * 0.8) { g.hurt(18); g.jolt(0, 0, 4); g.snd("crash", P.x, P.z); this.shatter(o, false); continue; }
            }
          } else if (Math.abs(ds) < cm.len / 2 + o.w * 0.8 && Math.abs(du) < COACH_HW + o.w * 0.75 && !(c.air && c.lift > 1.5) && g.mode !== "attract") {
            g.hurt(10 + Math.abs(c.v) * 1.1); g.jolt(0, Math.abs(c.v) * 0.33, 1.5); c.v *= 0.35; g.snd("crash", P.x, P.z); g.shake = Math.max(g.shake, 0.6);
            this.shatter(o, false); continue;
          }
          pool.place(o.slot, P.x, P.y + o.y + o.w * 0.75, P.z, o.t * (o.fall ? 3 : 0) + i, o.fall ? o.t * 4 : 0, 0, o.w);
          break;
        }
        case "bump": {
          if (o.hp > 0 && Math.abs(ds) < 1.2 && g.mode !== "attract") {
            o.hp = 0;
            if (c.v > 7) { c.jUp += (c.v - 7) * 0.55; g.snd("bump", P.x, P.z, clamp((c.v - 7) / 8, 0.4, 1)); } else g.snd("bump", P.x, P.z, 0.25);
          }
          pool.place(o.slot, P.x, P.y + 0.02, P.z, P.psi, 0, 0);
          break;
        }
        case "ramp": {
          if (o.hp > 0 && Math.abs(ds) < 1.5 && Math.abs(du) < 1.7 && c.v > 5 && !c.air) { o.hp = 0; g.jump(3 + c.v * 0.32); }
          pool.place(o.slot, P.x, P.y + 0.01, P.z, P.psi, 0, 0);
          break;
        }
        case "goo": {
          if (o.hp > 0 && Math.abs(ds) < cm.len / 2 && Math.abs(du) < COACH_HW + o.w * 0.6 && !c.air) {
            o.hp = 0; c.slip = 1.3; g.jolt((Math.random() - 0.5) * 6, 0, 0); g.snd("goo", P.x, P.z);
            g.ev({ k: "warn", text: "Goo! The wheels are slipping" });
          }
          pool.place(o.slot, P.x, P.y + 0.03, P.z, i, 0, 0, o.w, 1, o.w);
          break;
        }
        case "peel": pool.place(o.slot, P.x, P.y + 0.05, P.z, i * 1.7, 0, 0); break;
        case "glue": pool.place(o.slot, P.x, P.y + 0.04, P.z, i, 0, 0, o.w * Math.min(1, o.t * 3), 1, o.w * Math.min(1, o.t * 3)); break;
        default: break;
      }
    }
  }
  private freeObst(o: Obst) { o.on = false; this.obstPools[o.kind]?.put(o.slot); o.slot = -1; }
  private shatter(o: Obst, reward: boolean) {
    const g = this.g, P = this.pos(o.s, o.u);
    for (let n = 0; n < 14; n++) g.chips.spawn(P.x, P.y + 1, P.z, (Math.random() - 0.5) * 10, 2 + Math.random() * 6, (Math.random() - 0.5) * 10, 1.2, 0.6, 0.5, 0x8a7a6a, 1, 18, 0.3, 0, P.y);
    g.dust(P.x, P.y, P.z, 8); g.snd("rocks", P.x, P.z, 0.8);
    if (reward) { const n = 5 + Math.floor(g.stage / 120); g.addCoins(n); g.popAt(P.x, P.y + 2, P.z, `+${n}`, "#ffd23a"); }
    this.freeObst(o);
  }

  // ---------------------------------------------------------------- pickups
  private updPicks(dt: number) {
    const g = this.g, c = g.cs, cm = g.cm;
    this.coinT -= dt; if (this.coinT <= 0) this.coinStreak = 0;
    const mag = g.powers.magnet > 0 ? 12 : 1 + g.up("magnet") * 1.2;
    for (const p of this.picks) {
      if (!p.on) continue;
      const pool = this.pickPools[p.kind];
      p.t += dt;
      if (p.fly > 0) {
        p.fly += dt;
        tV.set(0, cm.deckY, 0).applyMatrix4(g.coachM);
        const k = Math.min(1, dt * (8 + p.fly * 30));
        p.x += (tV.x - p.x) * k; p.z += (tV.z - p.z) * k; p.y += (tV.y - p.y) * k;
        pool.place(p.slot, p.x, p.y, p.z, p.t * 10, 0, 0, Math.max(0.3, 1 - p.fly * 1.5));
        if (p.fly > 0.4 || Math.hypot(tV.x - p.x, tV.z - p.z) < 0.8) this.collect(p);
        continue;
      }
      const ds = p.s - c.s, du = p.u - c.u;
      if (ds < -40) { p.on = false; pool.put(p.slot); continue; }
      if (g.mode === "attract") { /* the home screen just shows them */ }
      else if (Math.abs(ds) < cm.len / 2 + 0.6 && Math.abs(du) < COACH_HW + 0.7) { const P = this.pos(p.s, p.u); p.x = P.x; p.z = P.z; p.y = P.y + p.y; this.collect(p); continue; }
      else if (p.kind === "coin" && Math.abs(ds) < cm.len / 2 + mag && Math.abs(du) < COACH_HW + mag) { const P = this.pos(p.s, p.u); p.x = P.x; p.z = P.z; p.y = P.y + p.y; p.fly = 0.001; continue; }
      const P = this.pos(p.s, p.u);
      const bob = Math.sin(p.t * 3) * 0.15;
      if (p.kind === "crate") pool.place(p.slot, P.x, P.y + p.y, P.z, P.psi + 0.3, 0, 0, 1.1);
      else pool.place(p.slot, P.x, P.y + p.y + bob, P.z, p.t * (p.kind === "coin" ? 3.2 : 1.6), 0, 0, p.kind === "coin" ? 1 : 1.25);
    }
  }
  private collect(p: Pick) {
    const g = this.g, pool = this.pickPools[p.kind];
    p.on = false; pool.put(p.slot);
    switch (p.kind) {
      case "coin": {
        const v = 2 + Math.floor(Math.min(g.stage, 1200) / 80);
        g.addCoins(v); this.coinStreak++; this.coinT = 0.6;
        sfx("coin", { rate: 1 + Math.min(12, this.coinStreak) * 0.035, gain: 0.55 });
        g.fire.spawn(p.x, p.y, p.z, 0, 1.5, 0, 0.35, 0.9, 0.1, 0xffd23a, 1);
        break;
      }
      case "heart":
        g.lives = Math.min(MAX_LIVES, g.lives + 1); g.opts.onLives(g.lives); sfx("heart");
        g.ev({ k: "pickup", what: "+1 heart", color: "#ff3a5a" }); g.popAt(p.x, p.y + 1, p.z, "+1 heart", "#ff5a7a", true);
        break;
      case "power":
        if (p.power) { g.givePower(p.power); g.popAt(p.x, p.y + 1, p.z, POWER_NAME[p.power], POWER_COLOR[p.power], true); }
        for (let i = 0; i < 16; i++) g.fire.spawn(p.x, p.y, p.z, (Math.random() - 0.5) * 8, Math.random() * 6, (Math.random() - 0.5) * 8, 0.6, 0.8, 0.1, p.power ? tCol.set(POWER_COLOR[p.power]).getHex() : 0xffffff, 1, 4, 1);
        break;
      case "crate": {
        const n = 10 + Math.floor(Math.min(g.stage, 1200) * 0.2);
        g.addCoins(n); sfx("crate"); g.popAt(p.x, p.y + 1.5, p.z, `+${n}`, "#ffd23a", true);
        for (let i = 0; i < 14; i++) g.chips.spawn(p.x, p.y + 0.5, p.z, (Math.random() - 0.5) * 9, 2 + Math.random() * 5, (Math.random() - 0.5) * 9, 1.2, 0.5, 0.4, 0xc8823a, 1, 16, 0.4, 0, p.y - 0.6);
        break;
      }
    }
  }

  // ---------------------------------------------------------------- Road Rascals
  private wave() {
    const g = this.g, R = g.R, d = g.leg.raidLevel;
    const n = Math.min(this.raidLeft, 1 + Math.floor(R() * (1 + d * 2.2)));
    for (let i = 0; i < n; i++) {
      const w: [RaiderKind, number][] = [["buggy", 3], ["bike", d > 0.08 ? 2 : 0], ["goo", d > 0.18 ? 1.5 : 0], ["drone", d > 0.3 ? 1.6 : 0]];
      let sum = 0; for (const [, x] of w) sum += x;
      let r = R() * sum, kind: RaiderKind = "buggy"; for (const [k, x] of w) { r -= x; if (r <= 0) { kind = k; break; } }
      this.spawnRaider(kind, false, i);
    }
    this.raidLeft -= n;
    g.ev({ k: "warn", text: n > 1 ? `${n} Road Rascals behind you!` : "A Road Rascal is coming!" }); sfx("rascal");
    g.playMusic();
  }
  spawnRaider(kind: RaiderKind, minion: boolean, i = 0) {
    const g = this.g, c = g.cs, R = g.R, d = g.leg.raidLevel;
    const idx = this.raiders.findIndex((q) => !q.on); if (idx < 0) return;
    const r = this.raiders[idx], pool = this.raiderPools[kind], slot = pool.take(); if (slot < 0) return;
    r.on = true; r.kind = kind; r.slot = slot; r.s = c.s - 45 - R() * 25 - i * 12; r.u = R() < 0.5 ? -LANE : LANE; r.v = c.v + 7;
    r.y = kind === "drone" ? 9 : 0; r.max = r.hp = Math.round(RAIDER_HP[kind] * (1 + d * 5.5) * (minion ? 0.7 : 1));
    r.tu = r.u; r.cd = 1.5 + R() * 2; r.flash = 0; r.stun = 0; r.slow = 0; r.spin = 0; r.wreck = 0; r.grab = 0; r.target = -1;
    r.side = c.u + 3.6 > EDGE - 0.9 ? -1 : R() < 0.5 ? -1 : 1; r.name = RAIDER_NAME[kind]; r.minion = minion; this.rvy[idx] = 0;
    pool.paint(slot, RAIDER_COL[kind][0], RAIDER_COL[kind][1]);
  }
  private freeRaider(r: Raider) { r.on = false; this.raiderPools[r.kind].put(r.slot); r.slot = -1; }
  /** a seated rider on the coach's side nearest a snatcher (side +1 = right) */
  private victim(side: number) {
    const g = this.g; let any = -1;
    for (const r of g.riders.list) {
      if (!r.on || r.st !== "seat" || r.seat < 0) continue;
      any = r.id;
      if (side === 0 || Math.sign(-g.cm.seats[r.seat].x) === side) return r.id;
    }
    return any;
  }
  private snatch(fromX: number, fromY: number, fromZ: number, side: number) {
    const g = this.g, id = this.victim(side); if (id < 0) return false;
    const rd = g.riders.list[id], dx = fromX - rd.x, dz = fromZ - rd.z, d = Math.hypot(dx, dz) || 1;
    g.fling(rd, true, (dx / d) * 5 + Math.sin(g.cs.yaw) * g.cs.v, (dz / d) * 5 + Math.cos(g.cs.yaw) * g.cs.v);
    void fromY; return true;
  }
  private updRaiders(dt: number) {
    const g = this.g, c = g.cs, cm = g.cm;
    let near = 0;
    for (let i = 0; i < this.raiders.length; i++) {
      const r = this.raiders[i];
      if (!r.on) continue;
      const pool = this.raiderPools[r.kind];
      if (r.wreck > 0) {
        r.wreck += dt; this.rvy[i] -= 20 * dt; r.y += this.rvy[i] * dt;
        if (r.y < 0) { if (r.kind === "drone") { this.blast(r.x, r.wy, r.z, false); this.freeRaider(r); continue; } r.y = 0; this.rvy[i] = Math.abs(this.rvy[i]) * 0.3; }
        r.s += r.v * dt; r.v *= 1 - Math.min(1, dt * 0.9); r.u = clamp(r.u + r.tu * dt, -EDGE - 3, EDGE + 3); r.spin += dt * 7;
        const P = this.pos(r.s, r.u); r.x = P.x; r.z = P.z; r.wy = P.y + r.y;
        if (Math.random() < 0.5) g.smoke.spawn(r.x, r.wy + 1, r.z, 0, 2, 0, 1.2, 0.8, 2.4, 0x3a3a40, 0.6);
        pool.place(r.slot, r.x, r.wy, r.z, P.psi + r.spin, r.spin * 0.5, 0);
        if (r.wreck > 2.6) this.freeRaider(r);
        continue;
      }
      if (r.slow > 0) r.slow -= dt;
      r.flash = Math.max(0, r.flash - dt * 4);
      const spd = r.slow > 0 ? 0.45 : 1;
      let tS = c.s + 1.5, tu = c.u, lunge = false;
      const fleeing = r.target === -2;
      if (r.stun > 0) { r.stun -= dt; r.spin += dt * 11; tS = r.s - 20; }
      else {
        r.spin *= 1 - Math.min(1, dt * 6);
        r.cd -= dt;
        switch (r.kind) {
          case "buggy": {
            tu = c.u + r.side * (COACH_HW + 1.6);
            if (Math.abs(tu) > EDGE - 0.9) { r.side = -r.side; tu = c.u + r.side * (COACH_HW + 1.6); }
            tS = c.s + (r.grab > 0 ? 0 : 1);
            break;
          }
          case "bike": {
            tS = c.s + 1; tu = c.u + r.side * 3;
            if (Math.abs(tu) > EDGE - 0.6) { r.side = -r.side; tu = c.u + r.side * 3; }
            if (r.cd < 0 && Math.abs(r.s - c.s) < 3) { lunge = true; tu = c.u + r.side * 1.6; if (r.cd < -0.7) r.cd = 2.4 + g.R() * 1.6; }
            break;
          }
          case "goo": {
            tS = c.s + 26 + Math.sin(this.t * 0.7 + i) * 4; tu = clamp(c.u, -EDGE + 1.4, EDGE - 1.4);
            if (r.cd < 0 && Math.abs(r.s - tS) < 10) { r.cd = 2.6 + g.R() * 1.2; this.addObst("goo", r.s - 3, r.u, 1.4, 22, 1); g.snd("goo", r.x, r.z, 0.7); }
            break;
          }
          case "drone": tS = c.s + 0.5; tu = c.u; break;
        }
        if (fleeing) { tS = c.s + 140; tu = r.u; }
      }
      const vd = c.v + clamp((tS - r.s) * 0.9, -9, fleeing ? 20 : 12) * spd;
      r.v += (vd - r.v) * Math.min(1, dt * 2.5); r.s += r.v * dt;
      r.u += clamp(tu - r.u, -1.2, 1.2) * dt * (lunge ? 7 : 3.2);
      if (r.kind !== "drone") r.u = clamp(r.u, -EDGE + 0.8, EDGE - 0.8);
      // drones hover above the coach and lower a claw; buggies swing a hook from alongside
      if (r.kind === "drone") { const want = (r.grab > 0 ? cm.deckY + 2.4 : cm.deckY + 6.5) + c.lift; r.y += (want - r.y) * Math.min(1, dt * 2); if (fleeing) r.y += dt * 6; }
      const ds = r.s - c.s, du = r.u - c.u;
      const grabbing = (r.kind === "buggy" && Math.abs(ds) < 2.5 && Math.abs(du - r.side * (COACH_HW + 1.6)) < 0.8) || (r.kind === "drone" && Math.abs(ds) < 2.2 && Math.abs(du) < 1.2);
      if (!fleeing && r.stun <= 0 && grabbing && g.mode === "play" && c.dock < 0 && this.victim(0) >= 0) {
        if (r.grab <= 0) { r.grab = 0.001; g.snd("hook", r.x, r.z); g.ev({ k: "warn", text: r.kind === "drone" ? "Claw drone overhead! Shoot it down" : "Hook buggy alongside! Swerve into it" }); }
        r.grab += dt;
        if (r.grab > 2.4) { if (this.snatch(r.x, r.wy, r.z, r.kind === "drone" ? 0 : r.side)) { r.target = -2; } r.grab = 0; }
      } else if (r.grab > 0) r.grab = Math.max(0, r.grab - dt * 2);
      // bumping the coach (bikes ram on purpose; you can swerve into buggies)
      if (r.kind !== "drone" && Math.abs(ds) < cm.len / 2 + 1.6 && Math.abs(du) < COACH_HW + 0.85 && g.mode === "play") {
        const side = Math.sign(du) || 1, lat = Math.abs(c.v * Math.sin(c.th)) + (lunge ? 3 : 0);
        r.u = c.u + side * (COACH_HW + 0.9);
        if (lunge) { const k = 0.65 + g.plan.diff * 0.45; g.jolt(side * 3.2 * k, 0, 0.5 * k); g.hurt(4); r.cd = 2.6 + g.R(); }
        this.hitRaider(r, 10 + lat * 7, 0.5, 0);
        g.snd("thud", r.x, r.z, 0.8); g.sparkBurst(r.x, r.wy + 0.8, r.z, 0xffd080, 6);
        if (!r.on || r.wreck > 0) continue;
      }
      // banana peels and glue behind the coach
      for (const o of this.obst) {
        if (!o.on || (o.kind !== "peel" && o.kind !== "glue") || r.kind === "drone") continue;
        if (Math.abs(o.s - r.s) < (o.kind === "glue" ? o.w : 1.8) && Math.abs(o.u - r.u) < o.w + 0.8) {
          if (o.kind === "peel") { r.stun = 1.7; this.hitRaider(r, o.hp, 0, 0); g.snd("banana", r.x, r.z); this.freeObst(o); }
          else r.slow = 3;
          if (!r.on || r.wreck > 0) break;
        }
      }
      if (!r.on || r.wreck > 0) continue;
      if (ds < -170 || ds > 220) { this.freeRaider(r); continue; }
      if (Math.abs(ds) < 120) near++;
      const P = this.pos(r.s, r.u); r.x = P.x; r.z = P.z; r.wy = P.y + r.y;
      const bob = r.kind === "drone" ? Math.sin(this.t * 3 + i) * 0.25 : r.kind === "bike" ? 0 : Math.abs(Math.sin(this.t * 14 + i)) * 0.04;
      const lean = r.kind === "bike" ? clamp((tu - r.u) * -0.25, -0.5, 0.5) : 0;
      r.yaw = P.psi - clamp((tu - r.u) * 0.12, -0.3, 0.3) + r.spin;
      pool.place(r.slot, r.x, r.wy + bob, r.z, r.yaw, 0, lean);
      pool.effects(r.slot, r.flash, 2);
      // the hook / claw line while grabbing
      if (r.grab > 0) {
        const k = Math.min(1, r.grab / 2.4);
        if (r.kind === "drone") this.addBeam(r.x, r.wy - 0.3, r.z, r.x, r.wy - 0.3 - k * 2.6, r.z, "#ffd23a", 0.1, 0.0001);
        else { tV.set(-r.side * COACH_HW * 0.3, cm.deckY + 0.6, 0).applyMatrix4(g.coachM); this.addBeam(r.x, r.wy + 1.6, r.z, lerp(r.x, tV.x, k), lerp(r.wy + 1.6, tV.y, k), lerp(r.z, tV.z, k), "#ffd23a", 0.1, 0.0001); }
      }
    }
    this.raidersNear = near + (g.boss.on ? 2 : 0);
  }
  hitRaider(r: Raider, dmg: number, stun: number, slow: number) {
    if (!r.on || r.wreck > 0) return;
    r.hp -= dmg; r.flash = 1;
    if (stun > 0) r.stun = Math.max(r.stun, stun); if (slow > 0) r.slow = Math.max(r.slow, slow);
    if (this.hitSfxT <= 0) { this.hitSfxT = 0.08; this.g.snd("hit", r.x, r.z, 0.6); }
    if (r.hp <= 0) this.wreckRaider(r, true);
  }
  wreckRaider(r: Raider, reward: boolean) {
    if (!r.on || r.wreck > 0) return;
    const g = this.g, i = this.raiders.indexOf(r);
    r.wreck = 0.001; this.rvy[i] = 7; r.tu = (Math.random() - 0.5) * 6; r.grab = 0;
    this.blast(r.x, r.wy + 0.8, r.z, false);
    if (reward && g.mode === "play") {
      const coins = Math.round((18 + Math.min(g.stage, 1200) * 0.35) * (1 + g.up("luck") * 0.06) * (g.powers.double > 0 ? 2 : 1));
      g.addCoins(coins); g.combo++; g.comboT = 6;
      g.popAt(r.x, r.wy + 2.5, r.z, `+${coins}`, "#ffd23a", true);
      g.ev({ k: "takedown", text: `${r.name} down!`, combo: g.combo });
      sfx("takedown"); if (g.combo >= 3) sfx("combo", { delay: 0.1 });
    }
  }
  private blast(x: number, y: number, z: number, big: boolean) {
    const g = this.g, n = big ? 34 : 18;
    for (let k = 0; k < n; k++) g.fire.spawn(x, y, z, (Math.random() - 0.5) * (big ? 16 : 10), Math.random() * (big ? 10 : 6), (Math.random() - 0.5) * (big ? 16 : 10), 0.5 + Math.random() * 0.4, big ? 2.6 : 1.6, 0.3, k % 3 ? 0xff9a2a : 0xffe14a, 1, -2, 1.5);
    for (let k = 0; k < (big ? 12 : 6); k++) g.smoke.spawn(x, y, z, (Math.random() - 0.5) * 6, 1 + Math.random() * 3, (Math.random() - 0.5) * 6, 1.6, 1.5, big ? 5 : 3.4, 0x4a4a50, 0.7, -1, 0.8);
    g.sparkBurst(x, y, z, 0xffd080, big ? 16 : 8);
    g.snd(big ? "boom_big" : "boom", x, z, big ? 1 : 0.8);
    const d = Math.hypot(x - g.cs.x, z - g.cs.z); if (d < 30) g.shake = Math.max(g.shake, (big ? 0.6 : 0.3) * (1 - d / 30));
  }

  // ---------------------------------------------------------------- the boss
  private kit(k: BossKind) {
    let kt = this.bossKits.get(k);
    if (!kt) {
      const m = bossModel(k, this.g.low);
      kt = { m, body: this.mk(m.body, 1, true), spin: m.spin ? this.mk(m.spin, 1, false) : null };
      this.bossKits.set(k, kt);
    }
    return kt;
  }
  private spawnBoss() {
    const g = this.g, c = g.cs, b = g.boss, leg = g.leg;
    if (!leg.boss) return;
    this.bossSpawned = true;
    const kt = this.kit(leg.boss); this.bossKit = kt; kt.body.clear(); kt.spin?.clear(); kt.body.take(); kt.spin?.take();
    Object.assign(b, { on: true, kind: leg.boss, name: BOSS_NAME[leg.boss], s: c.s - 45, u: -LANE - 0.4, v: c.v + 9, y: FLYING[leg.boss], hp: leg.bossHp, max: leg.bossHp, phase: 0, t: 0, cd: 4, flash: 0, dead: 0, spin: 0, tu: -LANE - 0.4, ramT: 0, hook: 0, intro: true, wy: 0 });
    g.ev({ k: "boss", name: b.name }); sfx("boss");
    g.startBossCine(); g.playMusic();
  }
  private updBoss(dt: number) {
    const g = this.g, c = g.cs, b = g.boss, leg = g.leg, R = g.R;
    if (!b.on && !this.bossSpawned && leg.kind === "boss" && g.mode === "play" && c.dock < 0 && c.s > (g.road.legS[g.legI] ?? 0) + 220) this.spawnBoss();
    const kt = this.bossKit;
    if (!kt) return;
    const m = kt.m;
    if (!b.on) {
      if (b.dead <= 0) return;
      b.dead += dt; b.y -= dt * (FLYING[b.kind] ? 6 : 0.6); b.spin += dt * 2; b.s += b.v * dt; b.v *= 1 - Math.min(1, dt * 0.8);
      if (Math.random() < 0.3) this.blast(b.x + (Math.random() - 0.5) * m.width, b.wy + Math.random() * m.height, b.z + (Math.random() - 0.5) * m.len * 0.5, false);
      this.drawBoss(kt, b.dead * 0.3);
      if (b.dead > 3.2) { b.dead = 0; kt.body.clear(); kt.spin?.clear(); }
      return;
    }
    b.t += dt; b.flash = Math.max(0, b.flash - dt * 4);
    const fly = FLYING[b.kind] > 0, half = b.hp < b.max * 0.5;
    let tS = c.s + (fly ? 3 : 14) + Math.sin(b.t * 0.45) * 6;
    if (b.ramT > 0) { b.ramT -= dt; tS = c.s; b.tu = c.u - (m.width / 2 + COACH_HW) + 0.7; if (b.ramT <= 0) b.tu = -LANE - 0.4; }
    if (b.hook > 0) { tS = c.s; b.tu = fly ? c.u : c.u - (m.width / 2 + COACH_HW + 0.8); }
    if (fly && b.hook <= 0) b.tu = c.u + Math.sin(b.t * 0.7) * 2.5;
    const vd = c.v + clamp((tS - b.s) * 0.6, -8, 13);
    b.v += (vd - b.v) * Math.min(1, dt * 1.5); b.s += b.v * dt;
    b.u += clamp(b.tu - b.u, -1, 1) * dt * 2.5;
    if (!fly) b.u = clamp(b.u, -EDGE - 1.5, EDGE - m.width / 2);
    b.y = fly ? FLYING[b.kind] + Math.sin(b.t * 1.4) * 0.6 + (b.hook > 0 ? -2.5 : 0) + c.lift : b.kind === "monster" ? Math.abs(Math.sin(b.t * 2.2)) * 0.35 : 0;
    // attacks
    if (g.mode === "play" && !g.cine && c.dock < 0) b.cd -= dt * (half ? 1.5 : 1); // it waits while riders hop on and off
    if (b.cd <= 0) {
      b.cd = (half ? 2.8 : 4) + R() * 1.6;
      const roll = R();
      const canHook = (b.kind === "rig" || b.kind === "gyro" || b.kind === "blimp") && this.victim(0) >= 0;
      if (canHook && roll < 0.3) { b.hook = 3.2; g.ev({ k: "warn", text: `${b.name} is reaching for your riders!` }); g.snd("hook", b.x, b.z); }
      else if (roll < 0.55 && (b.kind === "rig" || b.kind === "monster" || b.kind === "dozer" || b.kind === "walker")) { const n = half ? 2 : 1; for (let i = 0; i < n; i++) this.spawnRaider(R() < 0.6 ? "buggy" : "bike", true, i); g.ev({ k: "warn", text: "Minions incoming!" }); }
      else if (roll < 0.72 && !fly) { b.ramT = 2.6; g.ev({ k: "warn", text: `${b.name} is swerving at you!` }); sfx("horn_car", { rate: 0.6 }); }
      else if (b.kind === "dozer" && roll < 0.86) { for (let i = 0; i < (half ? 3 : 2); i++) this.dropRock(c.s + 35 + i * 14 + R() * 10, (R() - 0.5) * 6, 1.3); g.ev({ k: "warn", text: "Boulders! Dodge the red rings" }); }
      else if (b.kind === "walker" || b.kind === "monster") {
        for (let i = 0; i < 4; i++) this.warn(c.s + c.v * (1.3 + i * 0.35) + i * 3, c.u + (R() - 0.5) * 1.2, 2.4, 1.5 + i * 0.3, 16, 0);
        g.ev({ k: "warn", text: "Stomp! Change lanes" }); g.snd("slam", b.x, b.z, 0.6);
      } else {
        // a volley down your lane, ahead of you: change lanes to dodge it (when it's hurt, a second one follows down the other lane)
        const lane = c.u >= 0 ? LANE : -LANE, n = half ? 6 : 4, ahead = Math.max(14, c.v * 1.7);
        for (let i = 0; i < 4; i++) this.warn(c.s + ahead + i * 9, lane + (R() - 0.5) * 0.8, 2.4, 1.5 + i * 0.12, 12, 0);
        if (half) for (let i = 0; i < 2; i++) this.warn(c.s + ahead + 46 + i * 9, -lane + (R() - 0.5) * 0.8, 2.4, 2.6 + i * 0.12, 12, 0);
        g.ev({ k: "warn", text: "Incoming! Dodge the red rings" }); g.snd("rocket", b.x, b.z);
        for (let i = 0; i < n; i++) g.fire.spawn(b.x, b.wy + m.height, b.z, (Math.random() - 0.5) * 6, 14, (Math.random() - 0.5) * 6, 0.6, 1.2, 0.4, 0xff7a2a, 1, 10, 0.3, 1.5);
      }
    }
    // the hook
    if (b.hook > 0) {
      b.hook -= dt;
      const close = Math.abs(b.s - c.s) < 3.5 && (fly ? Math.abs(b.u - c.u) < 2 : Math.abs(b.u - c.u) < m.width / 2 + COACH_HW + 1.6);
      if (close) {
        tV.set(0, g.cm.deckY + 0.6, 0).applyMatrix4(g.coachM);
        this.addBeam(b.x, b.wy + m.height * 0.6, b.z, tV.x, tV.y, tV.z, "#ff5a3a", 0.16, 0.0001);
        b.phase += dt;
        if (b.phase > 1.6) { b.phase = 0; b.hook = 0; this.snatch(b.x, b.y, b.z, fly ? 0 : -1); if (half) this.snatch(b.x, b.y, b.z, 0); }
      }
      if (b.hook <= 0) b.phase = 0;
    }
    // ground bosses shove the coach and flatten traffic
    if (!fly) {
      const ds = b.s - c.s, du = b.u - c.u;
      if (Math.abs(ds) < m.len / 2 + g.cm.len / 2 && Math.abs(du) < m.width / 2 + COACH_HW && g.mode === "play") {
        const side = Math.sign(du) || -1;
        b.u = c.u + side * (m.width / 2 + COACH_HW + 0.3);
        const k = 0.55 + g.plan.diff * 0.5; // early bosses nudge, late ones slam
        g.hurt(14, b.x, b.z); g.jolt(side * 4 * k, 0, k); c.v *= 0.9; b.ramT = 0; b.tu = -LANE - 0.4;
        g.snd("crash_big", b.x, b.z); g.sparkBurst(b.x, b.y + 1, b.z, 0xffd080, 14);
      }
      for (const car of this.cars) if (car.on && car.wreck <= 0 && Math.abs(car.s - b.s) < m.len / 2 + car.L / 2 && Math.abs(car.u - b.u) < m.width / 2 + car.W / 2) {
        car.wreck = 0.001; car.wy = 7; car.spin = 4; car.tu = 4 * (Math.sign(car.u - b.u) || 1); car.v = b.v + 3; g.snd("crash", b.x, b.z, 0.7);
      }
    }
    this.drawBoss(kt, 0);
  }
  private drawBoss(kt: BossKit, tilt: number) {
    const g = this.g, b = g.boss, m = kt.m;
    const P = this.pos(b.s, b.u); b.x = P.x; b.z = P.z;
    const y = P.y + b.y; b.yaw = P.psi - clamp((b.tu - b.u) * 0.08, -0.25, 0.25) + b.spin;
    tQ.setFromEuler(tE.set(tilt, b.yaw, Math.sin(b.t * 1.3) * (FLYING[b.kind] ? 0.05 : 0.01), "YXZ")); tM.compose(tV.set(P.x, y, P.z), tQ, tS.set(1, 1, 1));
    kt.body.placeM(0, tM); kt.body.effects(0, b.flash, 2);
    b.wy = y;
    if (kt.spin) {
      tQ.setFromEuler(m.spinAxis === "y" ? tE.set(0, b.t * 22, 0) : tE.set(b.t * 6, 0, 0)); tM2.compose(tV2.set(m.spinAt[0], m.spinAt[1], m.spinAt[2]), tQ, tS);
      tM2.premultiply(tM); kt.spin.placeM(0, tM2);
    }
  }
  hitBoss(dmg: number) {
    const g = this.g, b = g.boss; if (!b.on) return;
    b.hp -= dmg; b.flash = 1;
    if (this.hitSfxT <= 0) { this.hitSfxT = 0.08; g.snd("hit", b.x, b.z, 0.7); }
    if (b.hp <= 0) this.bossDown();
  }
  private bossDown() {
    const g = this.g, b = g.boss;
    b.on = false; b.dead = 0.001; b.hook = 0; this.bossCleared = true;
    const coins = Math.round((300 + Math.min(g.stage, 1200) * 2.5) * (1 + g.up("luck") * 0.06));
    g.addCoins(coins); g.combo++; g.comboT = 6;
    g.popAt(b.x, b.wy + 6, b.z, `+${coins}`, "#ffd23a", true);
    this.blast(b.x, b.wy + 2, b.z, true);
    g.ev({ k: "bossDown", name: b.name }); g.ev({ k: "takedown", text: `${b.name} defeated!`, combo: g.combo });
    sfx("boom_big"); sfx("cheer", { delay: 0.5 });
    for (const r of this.raiders) if (r.on && r.wreck <= 0 && r.minion) this.wreckRaider(r, false);
    g.startBossDownCine(); g.openTerminal(); g.playMusic();
  }

  // ---------------------------------------------------------------- the roof turret
  private tgtPos(kind: number, i: number, out: THREE.Vector3) {
    const g = this.g;
    if (kind === 0) { const r = this.raiders[i]; if (!r || !r.on || r.wreck > 0) return false; out.set(r.x, r.wy + 0.8, r.z); return true; }
    if (kind === 1) { const b = g.boss; if (!b.on) return false; const m = this.bossKit!.m; out.set(b.x, b.wy + m.height * 0.5, b.z); return true; }
    if (kind === 2) { const o = this.obst[i]; if (!o || !o.on || o.kind !== "rock") return false; const P = this.pos(o.s, o.u); out.set(P.x, P.y + o.y + o.w * 0.7, P.z); return true; }
    return false;
  }
  private findTarget(range: number) {
    const g = this.g, c = g.cs; let best = range * range; this.tgtKind = -1; this.tgtI = -1;
    for (let i = 0; i < this.raiders.length; i++) { const r = this.raiders[i]; if (!r.on || r.wreck > 0) continue; const d = (r.x - c.x) ** 2 + (r.z - c.z) ** 2; if (d < best) { best = d; this.tgtKind = 0; this.tgtI = i; } }
    if (this.tgtKind < 0 && g.boss.on) { const b = g.boss, d = (b.x - c.x) ** 2 + (b.z - c.z) ** 2; if (d < (range + 6) ** 2) { this.tgtKind = 1; this.tgtI = 0; } }
    if (this.tgtKind < 0) for (let i = 0; i < this.obst.length; i++) { const o = this.obst[i]; if (!o.on || o.kind !== "rock" || o.s < c.s + 4 || o.s > c.s + range) continue; this.tgtKind = 2; this.tgtI = i; break; }
  }
  private updTurret(dt: number) {
    const g = this.g, c = g.cs, gun = g.gun, tur = g.turret;
    this.fireT -= dt; this.gunSfxT -= dt; this.hitSfxT -= dt;
    if (g.mode !== "play" && g.mode !== "attract") return;
    this.findTarget(gun.range);
    const has = this.tgtKind >= 0 && this.tgtPos(this.tgtKind, this.tgtI, tV2);
    // the turret swings toward its target (or faces forward)
    const muzzle = tV.set(g.cm.turret.x, g.cm.turret.y + 0.55, g.cm.turret.z).applyMatrix4(g.coachM);
    const aim = has ? Math.atan2(tV2.x - muzzle.x, tV2.z - muzzle.z) - c.yaw : 0;
    let d = aim - this.turretYaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    this.turretYaw += d * Math.min(1, dt * 10);
    if (tur) tur.rotation.y = this.turretYaw;
    const firing = g.mode === "play" && ((g.autoFire && has) || this.fireHeld);
    if (!firing || this.fireT > 0) return;
    this.fireT = 1 / (gun.rate * (g.powers.rapid > 0 ? 2 : 1));
    const yaw = c.yaw + this.turretYaw, fx = Math.sin(yaw), fz = Math.cos(yaw);
    const mx = muzzle.x + fx * 1.1, my = muzzle.y, mz = muzzle.z + fz * 1.1;
    const col = tCol.set(gun.color).getHex();
    for (let k = 0; k < 3; k++) g.fire.spawn(mx, my, mz, fx * 6 + (Math.random() - 0.5) * 2, Math.random(), fz * 6 + (Math.random() - 0.5) * 2, 0.12, 0.9, 0.2, col, 1);
    if (this.gunSfxT <= 0) { this.gunSfxT = 0.075; g.snd(gun.sfx as CoachSfx, mx, mz, 0.55); }
    const dmg = gun.dmg * (1 + g.up("power") * 0.1);
    if (gun.beam) {
      if (!has) { this.addBeam(mx, my, mz, mx + fx * gun.range * 0.5, my, mz + fz * gun.range * 0.5, gun.color, 0.14, 0.08); return; }
      this.addBeam(mx, my, mz, tV2.x, tV2.y, tV2.z, gun.color, gun.size * 0.5, 0.09);
      this.damage(this.tgtKind, this.tgtI, dmg, gun.stun, gun.slow, tV2.x, tV2.y, tV2.z);
      // chain lightning to the next Rascals
      let lx = tV2.x, ly = tV2.y, lz = tV2.z, last = this.tgtKind === 0 ? this.tgtI : -1;
      for (let n = 0; n < gun.chain; n++) {
        let bi = -1, bd = 14 * 14;
        for (let i = 0; i < this.raiders.length; i++) { const r = this.raiders[i]; if (!r.on || r.wreck > 0 || i === last) continue; const dd = (r.x - lx) ** 2 + (r.z - lz) ** 2; if (dd < bd) { bd = dd; bi = i; } }
        if (bi < 0) break;
        const r = this.raiders[bi]; this.addBeam(lx, ly, lz, r.x, r.wy + 0.8, r.z, gun.color, gun.size * 0.4, 0.09);
        lx = r.x; ly = r.wy + 0.8; lz = r.z; last = bi; this.hitRaider(r, dmg * 0.7, gun.stun, gun.slow);
      }
      return;
    }
    // a projectile: lead the target a little
    let tx = mx + fx * 40, ty = my, tz = mz + fz * 40;
    if (has) { const t = Math.hypot(tV2.x - mx, tV2.z - mz) / gun.speed; const sp = this.tgtKind === 0 ? this.raiders[this.tgtI].v : this.tgtKind === 1 ? g.boss.v : 0; tx = tV2.x + Math.sin(c.yaw) * sp * t * 0.8; ty = tV2.y; tz = tV2.z + Math.cos(c.yaw) * sp * t * 0.8; }
    this.shoot(mx, my, mz, tx, ty, tz, gun.speed, dmg, gun.splash, gun.home, gun.color, gun.size, gun.arc, has ? (this.tgtKind === 0 ? this.tgtI : this.tgtKind === 1 ? 100 : 200 + this.tgtI) : -1, gun.stun, gun.slow, false, gun.range / gun.speed + 0.6);
  }
  private shoot(x: number, y: number, z: number, tx: number, ty: number, tz: number, speed: number, dmg: number, splash: number, home: number, color: string, size: number, lob: boolean, tgt: number, stun: number, slow: number, mine: boolean, life: number) {
    const i = this.shots.findIndex((q) => !q.on); if (i < 0) return;
    const slot = this.shotPool.take(); if (slot < 0) return;
    const s = this.shots[i]; this.shotSlot[i] = slot;
    const dx = tx - x, dy = ty - y, dz = tz - z, h = Math.hypot(dx, dz) || 1;
    s.on = true; s.x = x; s.y = y; s.z = z; s.dmg = dmg; s.splash = splash; s.home = home; s.col.set(color); s.size = size; s.lob = lob; s.tgt = tgt; s.stun = stun; s.slow = slow; s.mine = mine; s.life = life;
    if (lob) { const t = h / speed; s.vx = dx / t; s.vz = dz / t; s.vy = (dy + 0.5 * 16 * t * t) / t; }
    else { const L = Math.hypot(h, dy) || 1; s.vx = (dx / L) * speed; s.vy = (dy / L) * speed; s.vz = (dz / L) * speed; }
    this.shotPool.paint(slot, "#ffffff", s.col); this.shotPool.effects(slot, 0, 4);
  }
  private damage(kind: number, i: number, dmg: number, stun: number, slow: number, x: number, y: number, z: number) {
    if (kind === 0) this.hitRaider(this.raiders[i], dmg, stun, slow);
    else if (kind === 1) this.hitBoss(dmg);
    else if (kind === 2) { const o = this.obst[i]; if (o.on) { o.hp -= dmg; if (o.hp <= 0) this.shatter(o, true); } }
    this.g.sparkBurst(x, y, z, 0xffffff, 4);
  }
  private splash(x: number, y: number, z: number, r: number, dmg: number, stun: number) {
    const g = this.g;
    for (const rd of this.raiders) if (rd.on && rd.wreck <= 0 && (rd.x - x) ** 2 + (rd.wy - y) ** 2 + (rd.z - z) ** 2 < r * r) this.hitRaider(rd, dmg, stun, 0);
    if (g.boss.on && this.bossKit && (g.boss.x - x) ** 2 + (g.boss.z - z) ** 2 < (r + this.bossKit.m.width) ** 2) this.hitBoss(dmg);
    for (const o of this.obst) if (o.on && o.kind === "rock" && !o.fall) { const P = this.pos(o.s, o.u); if ((P.x - x) ** 2 + (P.z - z) ** 2 < r * r) this.shatter(o, true); }
  }
  private updShots(dt: number) {
    const g = this.g;
    for (let i = 0; i < this.shots.length; i++) {
      const s = this.shots[i];
      if (!s.on) continue;
      const slot = this.shotSlot[i];
      s.life -= dt;
      if (s.home > 0 && s.tgt >= 0) {
        const kind = s.tgt >= 200 ? 2 : s.tgt === 100 ? 1 : 0, idx = s.tgt >= 200 ? s.tgt - 200 : s.tgt;
        if (this.tgtPos(kind, idx, tV2)) {
          const sp = Math.hypot(s.vx, s.vy, s.vz) || 1, dx = tV2.x - s.x, dy = tV2.y - s.y, dz = tV2.z - s.z, L = Math.hypot(dx, dy, dz) || 1, k = Math.min(1, dt * s.home * 3);
          s.vx += ((dx / L) * sp - s.vx) * k; s.vy += ((dy / L) * sp - s.vy) * k; s.vz += ((dz / L) * sp - s.vz) * k;
        }
      }
      if (s.lob || s.mine) s.vy -= 16 * dt;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      let hit = false;
      if (!s.mine) {
        for (let j = 0; j < this.raiders.length && !hit; j++) {
          const r = this.raiders[j]; if (!r.on || r.wreck > 0) continue;
          const rr = r.kind === "drone" ? 1.6 : 2; if ((r.x - s.x) ** 2 + (r.wy + 0.8 - s.y) ** 2 + (r.z - s.z) ** 2 < rr * rr) { hit = true; if (s.splash <= 0) this.hitRaider(r, s.dmg, s.stun, s.slow); }
        }
        if (!hit && g.boss.on && this.bossKit) { const m = this.bossKit.m, by = g.boss.wy; if ((g.boss.x - s.x) ** 2 + (g.boss.z - s.z) ** 2 < (m.width * 0.6 + 1) ** 2 && s.y > by - 0.5 && s.y < by + m.height + 1) { hit = true; if (s.splash <= 0) this.hitBoss(s.dmg); } }
        if (!hit && s.tgt >= 200) { const o = this.obst[s.tgt - 200]; if (o.on && o.kind === "rock") { const P = this.pos(o.s, o.u); if ((P.x - s.x) ** 2 + (P.y + o.y + o.w * 0.7 - s.y) ** 2 + (P.z - s.z) ** 2 < (o.w + 0.6) ** 2) { hit = true; o.hp -= s.dmg; if (o.hp <= 0) this.shatter(o, true); } } }
      }
      if (!hit && (s.lob || s.mine) && s.vy < 0 && s.y < this.groundY(s.x, s.z) + 0.2) hit = true;
      if (hit || s.life <= 0) {
        if (hit || s.mine) {
          if (s.splash > 0) { this.splash(s.x, s.y, s.z, s.splash, s.dmg, s.stun); if (s.mine || s.splash > 3) this.blast(s.x, s.y, s.z, s.splash > 5); }
          const col = s.col.getHex();
          for (let k = 0; k < 8; k++) g.fire.spawn(s.x, s.y, s.z, (Math.random() - 0.5) * 6, Math.random() * 4, (Math.random() - 0.5) * 6, 0.3, 0.9, 0.1, col, 1, 4, 1);
        }
        s.on = false; this.shotPool.put(slot); this.shotSlot[i] = -1;
        continue;
      }
      this.shotPool.place(slot, s.x, s.y, s.z, 0, 0, 0, s.size * (s.mine ? 2.2 : 1));
      if (!g.low || (i + Math.floor(this.t * 60)) % 2 === 0) g.fire.spawn(s.x, s.y, s.z, 0, 0, 0, 0.18, s.size * 2.4, 0.05, s.col.getHex(), 0.8);
    }
  }
  // ---------------------------------------------------------------- warning rings and beams
  private updWarns(dt: number) {
    const g = this.g, c = g.cs, ws = g.warns;
    for (let i = 0; i < ws.length; i++) {
      const w = ws[i]; if (!w.on) continue;
      const slot = this.warnSlot[i];
      w.t += dt;
      const P = this.pos(w.s, w.u);
      if (w.t >= w.max) {
        w.on = false; this.ringPool.put(slot); this.warnSlot[i] = -1;
        if (w.kind === 0) {
          this.blast(P.x, P.y + 0.5, P.z, false);
          const ds = Math.max(0, Math.abs(w.s - c.s) - g.cm.len / 2), du = Math.max(0, Math.abs(w.u - c.u) - COACH_HW);
          if (Math.hypot(ds, du) < w.r && g.mode === "play") { g.hurt(w.dmg, P.x, P.z); const k = 0.55 + g.plan.diff * 0.5; g.jolt(Math.sign(c.u - w.u) * 2.5 * k, 0, 3 * k); }
        } else if (w.kind === 2) { this.blast(P.x, P.y + 0.5, P.z, true); this.splash(P.x, P.y + 1, P.z, w.r, w.dmg, 0.6); }
        continue;
      }
      const k = w.t / w.max, pulse = 1 + Math.sin(w.t * (8 + k * 14)) * 0.08;
      this.ringPool.place(slot, P.x, P.y + 0.08, P.z, P.psi, 0, 0, w.r * pulse, 1, w.r * pulse);
      this.ringPool.effects(slot, 0, 2 + k * 5);
      if (w.kind === 2 && w.t > w.max - 0.5) g.fire.spawn(P.x, P.y + 30 * (w.max - w.t) * 2, P.z, 0, -40, 0, 0.1, 1.2, 1.2, 0xffe14a, 1);
    }
  }
  private updBeams(dt: number) {
    const bs = this.g.beams;
    for (let i = 0; i < bs.length; i++) {
      const b = bs[i]; if (!b.on) continue;
      b.t -= dt;
      if (b.t <= 0) { b.on = false; this.beamPool.put(this.beamSlot[i]); this.beamSlot[i] = -1; }
    }
  }

  // ---------------------------------------------------------------- bombs and the horn
  dropBomb() {
    const g = this.g, c = g.cs;
    if (g.mode !== "play") return;
    const id = g.bombSel, n = g.bombN.get(id) ?? 0;
    if (n <= 0) { sfx("tap"); g.ev({ k: "toast", text: "Bomb recharging…", color: "#ffffff" }); return; }
    g.bombN.set(id, n - 1);
    const B = bombOf(id), dmg = B.dmg * (1 + g.up("power") * 0.12), behind = c.s - g.cm.len / 2 - 2;
    sfx("drop");
    switch (id) {
      case "banana":
        for (const k of [-1, 0, 1]) { const o = this.addObst("peel", behind - Math.abs(k) * 1.6, clamp(c.u + k * 1.7, -EDGE + 0.8, EDGE - 0.8), 0.9, 30, 1); if (o) o.hp = dmg; }
        sfx("banana", { delay: 0.1 });
        break;
      case "boom": {
        const P = this.pos(behind, c.u);
        this.shoot(P.x, P.y + 2.5, P.z, P.x - Math.sin(c.yaw) * 6, P.y, P.z - Math.cos(c.yaw) * 6, 6, dmg, B.radius, 0, B.color, 0.5, true, -1, 0.5, 0, true, 6);
        break;
      }
      case "glue": this.addObst("glue", behind - 3, c.u, B.radius, 9, 1); sfx("glue", { delay: 0.1 }); break;
      case "firework": {
        tV.set(0, g.cm.deckY + 1, 0).applyMatrix4(g.coachM);
        let fired = 0;
        for (let i = 0; i < this.raiders.length && fired < 6; i++) { const r = this.raiders[i]; if (!r.on || r.wreck > 0 || Math.hypot(r.x - c.x, r.z - c.z) > 100) continue; this.rocket(tV, i, dmg, B.color, fired); fired++; }
        if (g.boss.on) for (let k = 0; k < 6 - fired; k++) { this.rocket(tV, 100, dmg, B.color, fired + k); }
        else if (!fired) for (let k = 0; k < 4; k++) this.rocket(tV, -1, dmg, B.color, k);
        sfx("firework");
        break;
      }
      case "thunder": {
        let any = false;
        for (const r of this.raiders) { if (!r.on || r.wreck > 0 || Math.hypot(r.x - c.x, r.z - c.z) > B.radius) continue; this.addBeam(r.x + 3, r.wy + 40, r.z, r.x, r.wy, r.z, "#cfe8ff", 0.5, 0.25); this.hitRaider(r, dmg, 1.2, 0); any = true; }
        if (g.boss.on && Math.hypot(g.boss.x - c.x, g.boss.z - c.z) < B.radius + 10) { const by = g.boss.wy; this.addBeam(g.boss.x + 3, by + 45, g.boss.z, g.boss.x, by + 2, g.boss.z, "#cfe8ff", 0.7, 0.3); this.hitBoss(dmg); any = true; }
        if (!any) { tV.set(0, 0, -20).applyMatrix4(g.coachM); this.addBeam(tV.x + 3, tV.y + 40, tV.z, tV.x, tV.y, tV.z, "#cfe8ff", 0.5, 0.25); }
        sfx("storm"); g.shake = Math.max(g.shake, 0.35);
        break;
      }
      case "airdrop": {
        sfx("plane");
        let n2 = 0;
        for (const r of this.raiders) { if (!r.on || r.wreck > 0 || Math.abs(r.s - c.s) > 120 || n2 >= 6) continue; this.warn(r.s + r.v * (0.9 + n2 * 0.25), r.u, B.radius, 0.9 + n2 * 0.25, dmg, 2); n2++; }
        if (g.boss.on) for (let k = 0; n2 < 6; k++, n2++) this.warn(g.boss.s + g.boss.v * (0.9 + n2 * 0.25) + (k - 1) * 3, g.boss.u, B.radius, 0.9 + n2 * 0.25, dmg, 2);
        if (!n2) for (let k = 0; k < 4; k++) this.warn(c.s - 25 - k * 12, (k % 2 ? 1 : -1) * LANE, B.radius, 0.9 + k * 0.25, dmg, 2);
        break;
      }
    }
  }
  private rocket(from: THREE.Vector3, tgt: number, dmg: number, color: string, k: number) {
    const a = k * 1.3, x = from.x + Math.sin(a) * 0.6, z = from.z + Math.cos(a) * 0.6;
    this.shoot(x, from.y, z, x + Math.sin(a) * 4, from.y + 14, z + Math.cos(a) * 4, 34, dmg, 3, tgt >= 0 ? 2.4 : 0, color, 0.42, false, tgt, 0.4, 0, false, tgt >= 0 ? 3.5 : 1.2);
  }
  honk() {
    const g = this.g, c = g.cs;
    for (const car of this.cars) if (car.on && car.wreck <= 0 && car.v > 0 && car.s > c.s && car.s - c.s < 70) { car.tu = EDGE - car.W / 2 - 0.2; car.hitT = 7; }
    for (const a of this.animals) if (a.on && Math.abs(a.s - c.s) < 80) a.flee = 1;
    for (const r of this.raiders) if (r.on && r.wreck <= 0 && Math.abs(r.s - c.s) < 12 && r.kind !== "drone") r.stun = Math.max(r.stun, 0.3);
  }

  // ---------------------------------------------------------------- stops: shelters and bays
  shelter(x: number, y: number, z: number, yaw: number, scale: number, region: Region) {
    const slot = this.shelterPool.take(); if (slot < 0) return -1;
    this.shelterPool.place(slot, x, y, z, yaw, 0, 0, scale);
    const roof = region.roofColors[Math.floor(Math.abs(Math.sin(x * 0.13 + z * 0.07)) * region.roofColors.length) % region.roofColors.length];
    this.shelterPool.paint(slot, roof, "#ffffff");
    return slot;
  }
  freeShelter(slot: number) { this.shelterPool.put(slot); }
  zone(x: number, y: number, z: number, psi: number) {
    const slot = this.zonePool.take(); if (slot < 0) return -1;
    this.zonePool.place(slot, x, y, z, psi, 0, 0); this.zonePool.paint(slot, "#ffffff", "#3aff8a");
    return slot;
  }
  freeZone(slot: number) { this.zonePool.put(slot); }

  // ---------------------------------------------------------------- the autopilot
  botDrive() {
    const g = this.g, c = g.cs, road = g.road, top = g.coachTop(), rp = this.rp2;
    let vT = top * 0.86;
    // slow for the bends ahead (gentle on the riders)
    for (let d = 4; d < 34 + c.v * 3; d += 4) {
      road.at(c.s + d, rp); const k = Math.abs(rp.k);
      if (k > 1e-4) { const vm = Math.sqrt(2.3 / k), allow = Math.sqrt(vm * vm + 2 * 2.4 * d); if (allow < vT) vT = allow; }
    }
    // overtake slow cars when the other lane is clear, otherwise follow
    let lane = this.botLane, block = -1, gap = 1e9;
    for (let i = 0; i < this.cars.length; i++) { const q = this.cars[i]; if (!q.on || q.wreck > 0 || q.v <= 0 || Math.abs(q.u - LANE) > 1.3) continue; const d = q.s - c.s; if (d > -g.cm.len && d < gap) { gap = d; block = i; } }
    let oncoming = 1e9; for (const q of this.cars) if (q.on && q.wreck <= 0 && q.v < 0) { const d = q.s - c.s; if (d > -6 && d < oncoming) oncoming = d; }
    const stopNear = g.mode !== "attract" && this.nearStop(c.s + 60, 110);
    if (block >= 0 && gap < 70 && gap > -2) {
      const q = this.cars[block], need = gap + q.L + g.cm.len + 25;
      if (oncoming > need * 2.2 && !stopNear) lane = -LANE;
      else { lane = LANE; const room = gap - g.cm.len / 2 - q.L / 2 - 5; vT = Math.min(vT, q.v + Math.sqrt(Math.max(0, 2 * 2.6 * room))); }
    } else if (lane < 0 && (block < 0 || gap < -g.cm.len / 2 - 5 || gap > 55)) lane = LANE;
    // never run into the back of a car we're still beside (pulling out or back in)
    for (const q of this.cars) { if (!q.on || q.wreck > 0 || q.v <= 0) continue; const d = q.s - c.s; if (d > 0 && d < 60 && Math.abs(q.u - c.u) < q.W / 2 + 1.6) { const room = d - g.cm.len / 2 - q.L / 2 - 4; vT = Math.min(vT, q.v + Math.sqrt(Math.max(0, 2 * 3 * room)) - (room < 0 ? 2 : 0)); } }
    // gusts: ease off before they hit; ramps: take them at a gentle speed
    if (g.gustPh > -2 && g.gustPh < 1.8) vT = Math.min(vT, g.coachTop() * 0.45);
    for (const o of this.obst) if (o.on && o.kind === "ramp" && o.hp > 0) { const d = o.s - c.s; if (d > -2 && d < 50 && Math.abs(o.u - c.u) < 2.6) vT = Math.min(vT, 10.5 + Math.max(0, d - 8) * 0.3); }
    // animals on the road: honk and ease off until they're gone
    for (const a of this.animals) {
      if (!a.on || a.bonk > 0) continue;
      const d = a.s - c.s;
      if (d > -2 && d < 75 && Math.abs(a.u) < EDGE + 1.5) {
        vT = Math.min(vT, Math.max(0, (d - g.cm.len / 2 - 4) * 0.45));
        if (g.mode === "play" && this.botHornT <= 0 && d < 60) { this.botHornT = 2.2; g.horn(); }
      }
    }
    this.botHornT -= 1 / 30;
    // speed bumps: ease over them
    for (const o of this.obst) if (o.on && o.kind === "bump" && o.hp > 0) { const d = o.s - c.s; if (d > -2 && d < 40) vT = Math.min(vT, 7 + Math.max(0, d - 6) * 0.25); }
    if (lane < 0 && oncoming < 50) lane = LANE;
    // dodge rocks, goo and warning rings in our lane
    for (const o of this.obst) { if (!o.on || (o.kind !== "rock" && o.kind !== "goo") || (o.kind === "goo" && o.hp <= 0)) continue; const d = o.s - c.s; if (d > 0 && d < 45 && Math.abs(o.u - lane) < 2) { lane = -lane; break; } }
    for (const w of g.warns) { if (!w.on || w.kind === 2) continue; const d = w.s - c.s; if (d > -3 && d < 40 && Math.abs(w.u - lane) < w.r + 1.2) { lane = -lane; break; } }
    this.botLane = lane;
    let uT = lane;
    // stop at every stop (not on the home screen)
    if (g.mode !== "attract") for (const st of g.stops) {
      if (st.state !== "ahead" || (st.info.terminal && !this.bossCleared)) continue;
      const d = st.info.s - c.s;
      if (d < 160) uT = LANE;
      const vs = d > 4 ? Math.sqrt(2 * 2 * (d - 4)) + 0.6 : 0.6;
      if (vs < vT) vT = vs;
      break;
    }
    // a red ring beats everything, even lining up for a stop
    for (const w of g.warns) { if (!w.on || w.kind !== 0) continue; const d = w.s - c.s; if (d > -4 && d < 38 && Math.abs(w.u - uT) < w.r + 1.2) { uT = -Math.sign(w.u || 1) * LANE; break; } }
    // never pull back in on top of a car we're still beside: hold the lane, and drop back behind it if something's coming
    if (uT > 0 && c.u < 1.2) for (const q of this.cars) {
      if (!q.on || q.wreck > 0 || q.v <= 0 || q.u < 0.4) continue;
      const d = q.s - c.s, clear = g.cm.len / 2 + q.L / 2 + 3;
      if (d > -clear && d < clear + 3) { uT = Math.min(uT, c.u); if (oncoming < 70 || stopNear) vT = Math.min(vT, Math.max(0, q.v - (oncoming < 45 ? 9 : 4))); break; }
    }
    const steer = clamp((uT - c.u) * 0.5 - c.th * 2.4, -0.85, 0.85); // smooth lane changes: kind to the riders
    let gas = 0, brake = 0;
    if (c.v < vT - 0.3) gas = clamp((vT - c.v) * 0.6, 0.25, 1);
    else if (c.v > vT + 0.5 && c.v > 0.8) brake = clamp((c.v - vT) * 0.3, 0.12, c.v > vT + 4 ? 1 : 0.55);
    this.bot.steer = steer; this.bot.gas = gas; this.bot.brake = brake;
    return this.bot;
  }

  dispose() {
    for (const p of this.carPools.values()) p.dispose(); for (const p of this.animalPools.values()) p.dispose();
    for (const p of Object.values(this.raiderPools)) p.dispose(); for (const p of Object.values(this.pickPools)) p.dispose(); for (const p of Object.values(this.obstPools)) p!.dispose();
    for (const kt of this.bossKits.values()) { kt.body.dispose(); kt.spin?.dispose(); }
    for (const p of [this.shotPool, this.ringPool, this.beamPool, this.shelterPool, this.zonePool]) p.dispose();
  }
}

// ---------------------------------------------------------------- small road things
function geoRock() { const b = new Builder(); b.ico(1, BODY, { sy: 0.85 }, 1); b.ico(0.55, TRIM, { x: 0.6, y: -0.35, z: 0.45 }, 0); b.ico(0.4, BODY, { x: -0.55, y: -0.4, z: -0.3 }, 0); return b.build(); }
function geoBump() {
  const b = new Builder();
  for (let i = -4; i < 4; i++) b.box(1.05, 0.16, 0.9, i % 2 ? "#ffd23a" : "#2a2a30", { x: i * 1.05 + 0.525, y: 0.08 }, 0.06);
  return b.build();
}
function geoRamp() {
  const b = new Builder();
  b.extrude([[-1.7, 0], [1.7, 0], [1.7, 0.95]], 2.6, BODY, { ry: -Math.PI / 2 });
  for (let i = 0; i < 3; i++) { const z = -1 + i * 1.0, y = ((z + 1.7) / 3.4) * 0.95 + 0.03; b.box(1.9, 0.04, 0.32, GLOW, { y, z, rx: -0.27 }); }
  b.box(2.7, 0.08, 0.12, "#2a2a30", { y: 0.95, z: 1.68 });
  return b.build();
}
function geoGoo() { const b = new Builder(); b.cyl(1, 1.1, 0.06, "#3ad86a", {}, 18); b.sphere(0.22, "#7aff8a", { x: 0.3, y: 0.05, z: 0.2 }, 8, 6); b.sphere(0.15, "#7aff8a", { x: -0.4, y: 0.04, z: -0.3 }, 8, 6); b.cyl(0.55, 0.6, 0.08, "#5aff7a", { x: 0.1, z: -0.1 }, 14); return b.build(); }
function geoPeel() {
  const b = new Builder();
  b.sphere(0.32, "#ffd23a", { y: 0.12, sy: 0.6 }, 10, 6);
  for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; b.capsule(0.12, 0.45, "#ffe14a", { x: Math.sin(a) * 0.35, y: 0.08, z: Math.cos(a) * 0.35, rx: Math.PI / 2 - 0.25, ry: a }, 6); }
  b.cyl(0.05, 0.07, 0.18, "#6a4a2a", { y: 0.32 }, 6);
  return b.build();
}
function geoGlue() { const b = new Builder(); b.cyl(1, 1, 0.05, "#b07aff", {}, 24); b.torus(0.92, 0.06, GLOW, { rx: Math.PI / 2, y: 0.04 }, Math.PI * 2, 24); for (let k = 0; k < 5; k++) b.sphere(0.12, "#d8b0ff", { x: Math.sin(k * 1.9) * 0.6, y: 0.04, z: Math.cos(k * 1.9) * 0.6 }, 6, 4); return b.build(); }
/** the glowing bay painted on the road at a stop */
function geoZone() {
  const b = new Builder(), L = 14, W = 3.1;
  for (const x of [-W / 2, W / 2]) b.box(0.16, 0.03, L, GLOW, { x, y: 0.02 });
  for (const z of [-L / 2, L / 2]) b.box(W, 0.03, 0.16, GLOW, { y: 0.02, z });
  for (let i = 0; i < 3; i++) { const z = -3 + i * 3; b.box(1.3, 0.03, 0.22, GLOW, { x: -0.45, y: 0.025, z, ry: 0.6 }); b.box(1.3, 0.03, 0.22, GLOW, { x: 0.45, y: 0.025, z, ry: -0.6 }); }
  b.box(W - 0.3, 0.012, L - 0.3, "#1a3a2a", { y: 0.012 });
  return b.build();
}
