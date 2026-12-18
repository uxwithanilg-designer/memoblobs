// Brinefire Corsairs' ships at sea: the enemy fleets, the merchant you escort and the treasure galleon you chase. Each
// ship sails like one: it turns at its own rate, picks up and loses speed, heels into its turns, rides the waves
// (pitch and roll from the water's slope under its bow, stern and both rails) and rocks when its broadside fires.
// Raiders close in and then wheel round to bring a broadside to bear, holding their distance; fireships run straight in
// and blow up; gunboats hang back and lob mortar shells; the treasure galleon flees up the lane. They steer round
// islands and each other. Hit ships smoke, burn and slow; a ship at zero sinks: it lists, its bow rises, it goes down
// in bubbles and leaves planks and floating loot. Hulls, sails, guns and crews are drawn as instanced meshes.
import * as THREE from "three";
import type { Game } from "./game";
import { FOE, type FoeKind } from "./seas";
import { cannonModel, gunAt, sailorModel, shipModel, type ShipKind, type ShipModel } from "./models";
import { Batch, ShipBatch, partMatrix, shipMatrix } from "./batch";
import { shipMat, sailMat } from "./mat";
import { angDiff, clamp } from "./rng";

export const FOE_SIDE = 0, ALLY = 1;
export type ShipRole = "raider" | "merchant" | "treasure";
export interface Ship {
  on: boolean; i: number; side: number; role: ShipRole; kind: FoeKind; model: ShipKind; elite: boolean;
  x: number; y: number; z: number; yaw: number; speed: number; want: number; kx: number; kz: number;
  pitch: number; roll: number; heel: number; rock: number; len: number; beam: number; r: number;
  hp: number; max: number; guns: number; dmg: number; range: number; reloadL: number; reloadR: number; recoilL: number; recoilR: number; mortar: number;
  maxSpeed: number; turn: number; burn: number; slow: number; stun: number; sink: number; flash: number; fuse: number;
  orbit: number; think: number; tx: number; tz: number; gold: number; leg: number; smokeT: number; wakeT: number;
  hull: THREE.Color; trim: THREE.Color; sail: THREE.Color; sail2: THREE.Color; crew: THREE.Color; ghost: number;
}
const MODEL: Record<FoeKind, ShipKind> = { skiff: "skiff", sloop: "sloop", brig: "brig", frigate: "frigate", galleon: "galleon", fireship: "fireship", gunboat: "gunboat" };
const tm = new THREE.Matrix4(), tp = new THREE.Matrix4(), OUT = { x: 0, z: 0 };

export class Fleet {
  readonly ships: Ship[] = []; foes = 0;
  private batches = new Map<ShipKind, ShipBatch>(); private models = new Map<ShipKind, ShipModel>();
  private hullMat = shipMat("brine-hull"); private sailM: THREE.Material; readonly wind = { value: 0.6 };
  private cannons: Batch; private crew: Batch;
  constructor(private g: Game, private parent: THREE.Object3D, cap: number, time: { value: number }) {
    this.sailM = sailMat(time, this.wind);
    for (let i = 0; i < cap; i++) this.ships.push(this.blank(i));
    this.cannons = new Batch(cannonModel(), this.hullMat, 360, parent, true);
    this.crew = new Batch(sailorModel(), this.hullMat, 260, parent, true);
  }
  private blank(i: number): Ship {
    return { on: false, i, side: 0, role: "raider", kind: "sloop", model: "sloop", elite: false, x: 0, y: 0, z: 0, yaw: 0, speed: 0, want: 0, kx: 0, kz: 0, pitch: 0, roll: 0, heel: 0, rock: 0, len: 10, beam: 3, r: 4,
      hp: 1, max: 1, guns: 2, dmg: 8, range: 40, reloadL: 0, reloadR: 0, recoilL: 0, recoilR: 0, mortar: 0, maxSpeed: 10, turn: 1, burn: 0, slow: 0, stun: 0, sink: 0, flash: 0, fuse: 0,
      orbit: 1, think: 0, tx: 0, tz: 0, gold: 0, leg: 0, smokeT: 0, wakeT: 0, hull: new THREE.Color(), trim: new THREE.Color(), sail: new THREE.Color(), sail2: new THREE.Color(), crew: new THREE.Color(), ghost: 0 };
  }
  model(k: ShipKind) { let m = this.models.get(k); if (!m) { m = shipModel(k); this.models.set(k, m); } return m; }
  private batch(k: ShipKind) {
    let b = this.batches.get(k);
    if (!b) { const m = this.model(k); b = new ShipBatch(m.body, m.sails, this.hullMat, this.sailM, k === "flagship" || k === "merchant" || k === "galleon" || k === "wyrm" || k === "phantom" ? 6 : 24, this.parent); this.batches.set(k, b); }
    return b;
  }
  clear() { for (const s of this.ships) s.on = false; this.foes = 0; }
  spawn(kind: FoeKind, role: ShipRole, x: number, z: number, yaw: number, colors: { hull: string; trim: string; sail: string; sail2: string; crew: string }, diff: number, elite: boolean, leg: number) {
    const s = this.ships.find((q) => !q.on); if (!s) return null;
    const F = FOE[kind], m = role === "merchant" ? this.model("merchant") : role === "treasure" ? this.model("galleon") : this.model(MODEL[kind]);
    s.on = true; s.side = role === "merchant" ? ALLY : FOE_SIDE; s.role = role; s.kind = kind; s.model = role === "merchant" ? "merchant" : role === "treasure" ? "galleon" : MODEL[kind]; s.elite = elite;
    s.x = x; s.z = z; s.y = 0; s.yaw = yaw; s.speed = F.speed * 0.6; s.want = F.speed; s.kx = 0; s.kz = 0; s.pitch = 0; s.roll = 0; s.heel = 0; s.rock = 0;
    s.len = m.len; s.beam = m.beam; s.r = m.len * 0.42;
    const hpK = (1 + diff * 0.32) * (elite ? 2.2 : 1) * (role === "merchant" ? 5 : role === "treasure" ? 6 : 1);
    s.max = F.hp * hpK; s.hp = s.max;
    s.guns = role === "treasure" ? 4 : F.guns + (elite ? 1 : 0); s.dmg = 8 * (1 + diff * 0.2) * (elite ? 1.4 : 1); s.range = F.range * (1 + diff * 0.02);
    s.reloadL = 1 + Math.random() * 2; s.reloadR = 1 + Math.random() * 2; s.recoilL = 0; s.recoilR = 0; s.mortar = 2 + Math.random() * 3;
    s.maxSpeed = (role === "merchant" ? 6 : role === "treasure" ? 12.5 : F.speed) * (1 + diff * 0.015); s.turn = F.turn * (role === "raider" ? 1 : 0.7);
    s.burn = 0; s.slow = 0; s.stun = 0; s.sink = 0; s.flash = 0; s.fuse = 0; s.orbit = Math.random() < 0.5 ? 1 : -1; s.think = Math.random() * 0.4; s.tx = x; s.tz = z;
    s.gold = Math.round(F.gold * (1 + diff * 0.15) * (elite ? 3 : 1) * (role === "treasure" ? 12 : 1)); s.leg = leg; s.smokeT = 0; s.wakeT = 0;
    s.hull.set(colors.hull); s.trim.set(elite ? "#ffd23a" : colors.trim); s.sail.set(colors.sail); s.sail2.set(colors.sail2); s.crew.set(colors.crew); s.ghost = 0;
    if (s.side === FOE_SIDE) this.foes++;
    return s;
  }
  nearest(side: number, x: number, z: number, range: number, skip = -1) {
    let best = -1, bd = range * range;
    for (const s of this.ships) { if (!s.on || s.sink > 0 || s.side !== side || s.i === skip) continue; const d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < bd) { bd = d; best = s.i; } }
    return best;
  }
  each(side: number, x: number, z: number, r: number, fn: (s: Ship, d: number) => void) {
    for (const s of this.ships) { if (!s.on || s.sink > 0 || s.side !== side) continue; const d = Math.hypot(s.x - x, s.z - z); if (d < r + s.r) fn(s, d); }
  }
  countNear(side: number, x: number, z: number, r: number) { let n = 0; for (const s of this.ships) if (s.on && s.sink <= 0 && s.side === side && Math.hypot(s.x - x, s.z - z) < r) n++; return n; }
  /** damage a ship; returns true when it starts to sink */
  hit(s: Ship, dmg: number, fx: number, fz: number, push = 0, slow = 0, burn = 0) {
    if (!s.on || s.sink > 0) return false;
    s.hp -= dmg; s.flash = 1;
    if (push > 0) { const dx = s.x - fx, dz = s.z - fz, d = Math.hypot(dx, dz) || 1; s.kx += (dx / d) * push; s.kz += (dz / d) * push; s.rock += push * 0.03; }
    if (slow > 0) s.slow = Math.max(s.slow, slow);
    if (burn > 0) s.burn = Math.max(s.burn, burn);
    if (s.hp <= 0) { s.hp = 0; s.sink = 0.001; if (s.side === FOE_SIDE) this.foes = Math.max(0, this.foes - 1); this.g.shipSunk(s); return true; }
    return false;
  }

  // ---------------------------------------------------------------- sailing and fighting
  update(dt: number) {
    const G = this.g, W = G.world;
    for (const s of this.ships) {
      if (!s.on) continue;
      s.flash = Math.max(0, s.flash - dt * 5); s.recoilL = Math.max(0, s.recoilL - dt * 3); s.recoilR = Math.max(0, s.recoilR - dt * 3); s.rock *= Math.max(0, 1 - dt * 2.5);
      if (s.sink > 0) { this.sinking(s, dt); continue; }
      s.stun = Math.max(0, s.stun - dt); s.slow = Math.max(0, s.slow - dt);
      if (s.burn > 0) { s.burn -= dt; s.hp -= s.max * 0.012 * dt + 3 * dt; if (Math.random() < dt * 18) G.fireAt(s.x + (Math.random() - 0.5) * s.beam, s.y + 1.4, s.z + (Math.random() - 0.5) * s.len * 0.6); if (s.hp <= 0) { this.hit(s, 1, s.x, s.z); continue; } }
      // smoke from a badly hurt hull
      if (s.hp < s.max * 0.5) { s.smokeT -= dt; if (s.smokeT <= 0) { s.smokeT = 0.18; G.puffs.spawn(s.x + (Math.random() - 0.5) * 2, s.y + 2, s.z, 0.4, 2.6, 0.2, 2.4, 1.2, 4, 0x3a3436, 0.5); } }
      s.think -= dt; if (s.think <= 0) { s.think = 0.25 + Math.random() * 0.15; this.decide(s); }
      // steer toward the chosen point, round islands and other ships
      let want = Math.atan2(s.tx - s.x, s.tz - s.z);
      const ahead = s.len * 0.8 + s.speed * 1.6, ax = s.x + Math.sin(s.yaw) * ahead, az = s.z + Math.cos(s.yaw) * ahead;
      const isl = W.solid(ax, az, s.r + 4, OUT);
      if (isl) { const away = Math.atan2(ax - isl.x, az - isl.z); want = s.yaw + clamp(angDiff(s.yaw, away), -1.2, 1.2) * 1.4; }
      const turn = s.turn * (s.slow > 0 ? 0.6 : 1) * (s.stun > 0 ? 0 : 1);
      const d = angDiff(s.yaw, want), yawRate = clamp(d * 2, -turn, turn) * (0.4 + Math.min(1, s.speed / 6) * 0.6);
      s.yaw += yawRate * dt;
      s.heel += (-yawRate * 0.16 * Math.min(1, s.speed / 8) - s.heel) * Math.min(1, dt * 2);
      const top = s.maxSpeed * (s.slow > 0 ? 0.45 : 1) * (s.stun > 0 ? 0.2 : 1) * G.foeSlow, ws = clamp(s.want, 0, top);
      s.speed += (ws - s.speed) * Math.min(1, dt * 0.8);
      s.x += (Math.sin(s.yaw) * s.speed + s.kx) * dt; s.z += (Math.cos(s.yaw) * s.speed + s.kz) * dt;
      s.kx *= Math.max(0, 1 - dt * 1.5); s.kz *= Math.max(0, 1 - dt * 1.5);
      if (W.solid(s.x, s.z, s.r, OUT)) { s.x = OUT.x; s.z = OUT.z; s.speed *= 0.6; }
      // keep apart
      for (const o of this.ships) {
        if (o === s || !o.on || o.sink > 0) continue;
        const dx = s.x - o.x, dz = s.z - o.z, rr = (s.r + o.r) * 0.8, d2 = dx * dx + dz * dz;
        if (d2 < rr * rr && d2 > 1e-4) { const dd = Math.sqrt(d2), k = ((rr - dd) / dd) * 0.5; s.x += dx * k; s.z += dz * k; }
      }
      this.float(s, dt);
      if (!G.cineHolds()) this.fight(s, dt);
      // the wake
      s.wakeT -= dt; if (s.wakeT <= 0 && s.speed > 3) { s.wakeT = 0.12; G.foamAt(s.x - Math.sin(s.yaw) * s.len * 0.45, s.z - Math.cos(s.yaw) * s.len * 0.45, s.beam * 0.5, s.speed); }
    }
  }
  /** pick where to sail: close in, then hold a broadside distance (or ram, or hang back, or flee) */
  private decide(s: Ship) {
    const G = this.g;
    if (s.role === "merchant") { const p = G.convoyGoal(); s.tx = p.x; s.tz = p.z; s.want = G.convoyGo ? s.maxSpeed : 0; return; }
    if (s.role === "treasure") { const z = s.z + 60; s.tx = G.world.laneX(z) + Math.sin(G.time * 0.3 + s.i) * 30; s.tz = z; s.want = s.maxSpeed * G.chaseSpeed; return; }
    const T = G.targetFor(s); const dx = T.x - s.x, dz = T.z - s.z, d = Math.hypot(dx, dz), bear = Math.atan2(dx, dz);
    if (s.kind === "fireship") { s.tx = T.x + T.vx * 0.8; s.tz = T.z + T.vz * 0.8; s.want = s.maxSpeed; return; }
    if (s.kind === "gunboat") { const keep = s.range * 0.75, k = d > keep ? 1 : d < keep * 0.7 ? -1 : 0; s.tx = s.x + Math.sin(bear) * k * 20 + Math.sin(bear + Math.PI / 2 * s.orbit) * 12; s.tz = s.z + Math.cos(bear) * k * 20 + Math.cos(bear + Math.PI / 2 * s.orbit) * 12; s.want = s.maxSpeed * (k === 0 ? 0.4 : 0.9); return; }
    if (d > s.range * 1.15) { s.tx = T.x; s.tz = T.z; s.want = s.maxSpeed; return; }
    // a broadside run: sail across the target's bow, a little in or out to hold the distance
    const keep = s.range * 0.62, corr = clamp((d - keep) / keep, -0.6, 0.6);
    const a = bear + s.orbit * (Math.PI / 2 - corr);
    s.tx = s.x + Math.sin(a) * 40; s.tz = s.z + Math.cos(a) * 40; s.want = s.maxSpeed * 0.75;
    if (Math.random() < 0.02) s.orbit = -s.orbit;
  }
  /** ride the waves: height, pitch and roll from the water under the ship */
  private float(s: Ship, dt: number) {
    const W = this.g.world, c = Math.sin(s.yaw), co = Math.cos(s.yaw), hl = s.len * 0.38, hb = s.beam * 0.45;
    const hBow = W.waterY(s.x + c * hl, s.z + co * hl), hSt = W.waterY(s.x - c * hl, s.z - co * hl);
    const hL = W.waterY(s.x + co * hb, s.z - c * hb), hR = W.waterY(s.x - co * hb, s.z + c * hb);
    const y = (hBow + hSt + hL + hR) / 4, k = Math.min(1, dt * 6);
    s.y += (y - s.y) * k;
    s.pitch += (-Math.atan2(hBow - hSt, hl * 2) * 0.85 - s.pitch) * k;
    s.roll += (Math.atan2(hL - hR, hb * 2) * 0.7 - s.roll) * k;
  }
  private fight(s: Ship, dt: number) {
    const G = this.g;
    if (s.role === "merchant") return;
    const T = G.targetFor(s), dx = T.x - s.x, dz = T.z - s.z, d = Math.hypot(dx, dz);
    if (s.kind === "fireship") {
      if (d < s.r + T.r + 2) { G.fireshipBlast(s); }
      else if (d < 30 && Math.random() < dt * 20) G.fireAt(s.x, s.y + 2.4, s.z);
      return;
    }
    if (s.kind === "gunboat") {
      s.mortar -= dt;
      if (s.mortar <= 0 && d < s.range && !G.world.blocked(s.x, s.z, T.x, T.z)) { s.mortar = 3.6 + Math.random() * 1.6; G.mortar(s.x, s.y + 1.6, s.z, T.x + T.vx * 2.4, T.z + T.vz * 2.4, s.dmg * 3.2, FOE_SIDE); s.rock += 0.2; }
      return;
    }
    if (d > s.range * 1.05 || s.stun > 0 || G.world.blocked(s.x, s.z, T.x, T.z)) return;
    const rel = angDiff(s.yaw, Math.atan2(dx, dz)), side = rel > 0 ? 1 : -1, a = Math.abs(rel);
    s.reloadL -= dt; s.reloadR -= dt;
    if (a < 0.55 || a > 2.6) return;
    if (side > 0 && s.reloadL > 0) return;
    if (side < 0 && s.reloadR > 0) return;
    const rl = 3.4 + Math.random() * 1.4;
    if (side > 0) { s.reloadL = rl; s.recoilL = 1; } else { s.reloadR = rl; s.recoilR = 1; }
    s.rock += side * 0.08 * s.guns;
    G.broadside(s, side, T, s.guns, s.dmg);
  }
  /** the world positions of a ship's guns on one side (+1 port / -1 starboard) */
  gunPos(m: ShipModel, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, side: number, n: number, out: THREE.Vector3[]) {
    shipMatrix(tm, x, y, z, yaw, pitch, roll);
    for (let i = 0; i < n; i++) { const gz = gunAt(m, i, n), t = (gz + m.len / 2) / m.len, bx = (m.beam / 2) * (t < 0.42 ? 0.7 + 0.3 * Math.sin((t / 0.42) * Math.PI / 2) : Math.max(0.1, Math.cos(((t - 0.42) / 0.58) * Math.PI / 2))); out[i].set(side * (bx + 0.8), m.gunY, gz).applyMatrix4(tm); }
  }
  private sinking(s: Ship, dt: number) {
    const G = this.g;
    s.sink += dt;
    const t = s.sink;
    s.y -= dt * (0.6 + t * 0.5); s.pitch += dt * 0.12 * (s.i % 2 ? 1 : -1); s.roll += dt * 0.2 * (s.i % 3 === 0 ? -1 : 1); s.speed *= Math.max(0, 1 - dt);
    s.x += Math.sin(s.yaw) * s.speed * dt; s.z += Math.cos(s.yaw) * s.speed * dt;
    if (Math.random() < dt * 30) G.bubble(s.x + (Math.random() - 0.5) * s.beam * 1.5, s.z + (Math.random() - 0.5) * s.len);
    if (t < 1.5 && Math.random() < dt * 14) G.fireAt(s.x + (Math.random() - 0.5) * s.beam, s.y + 2, s.z + (Math.random() - 0.5) * s.len * 0.6);
    if (t > 5) s.on = false;
  }

  // ---------------------------------------------------------------- drawing
  draw() {
    for (const b of this.batches.values()) b.begin();
    this.cannons.begin(); this.crew.begin();
    for (const s of this.ships) {
      if (!s.on) continue;
      this.drawShip(s.model, s.x, s.y, s.z, s.yaw, s.pitch + s.rock * 0.1, s.roll + s.heel + s.rock * 0.6, s.hull, s.trim, s.sail, s.sail2, s.crew, s.guns, s.recoilL, s.recoilR, s.ghost, 1 + s.flash * 1.5, s.sink > 0 ? 0 : 1);
    }
    this.g.drawOwnShips();
    for (const b of this.batches.values()) b.end();
    this.cannons.end(); this.crew.end();
  }
  /** draw one ship (any model) with its guns and crew; `crewOn` 0 hides the crew (a sinking ship) */
  drawShip(k: ShipKind, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, hull: THREE.Color, trim: THREE.Color, sail: THREE.Color, sail2: THREE.Color, crew: THREE.Color, guns: number, recL: number, recR: number, ghost: number, flash: number, crewOn: number, s = 1) {
    const m = this.model(k), b = this.batch(k);
    shipMatrix(tm, x, y, z, yaw, pitch, roll, s);
    b.add(tm, hull, trim, sail, sail2, ghost, flash);
    if (guns > 0) {
      for (const side of [1, -1]) {
        const rec = side > 0 ? recL : recR;
        for (let i = 0; i < guns; i++) {
          const gz = gunAt(m, i, guns), t = (gz + m.len / 2) / m.len, bx = (m.beam / 2) * (t < 0.42 ? 0.7 + 0.3 * Math.sin((t / 0.42) * Math.PI / 2) : Math.max(0.1, Math.cos(((t - 0.42) / 0.58) * Math.PI / 2)));
          partMatrix(tp, tm, side * (bx - 0.75 - rec * 0.35), m.gunY, gz, side > 0 ? 0 : Math.PI, m.len > 15 ? 1.15 : 1);
          this.cannons.addM(tp, trim, trim, ghost);
        }
      }
    }
    if (crewOn > 0) {
      for (const [cx, cy, cz] of m.crew) { partMatrix(tp, tm, cx, cy, cz, (cx > 0 ? 1 : -1) * 0.6, 1); this.crew.addM(tp, crew, trim, ghost); }
    }
  }
  dispose() {
    for (const b of this.batches.values()) b.dispose();
    for (const m of this.models.values()) { m.body.dispose(); m.sails.dispose(); }
    this.cannons.dispose(); this.crew.dispose(); this.hullMat.dispose(); this.sailM.dispose();
  }
}
