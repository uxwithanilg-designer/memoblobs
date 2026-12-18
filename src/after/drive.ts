// Afterglow Drive: driving. Your bus drives with arcade physics (grip, handbrake slides, nitro, jump ramps, crashes into
// walls and street furniture) and its own feel: shuttles dart, coaches wallow, double-deckers lean, the bendy bus
// swings its long tail. A bus is long: points all along its body collide on their own. The autopilot drives the
// attract mode, tests and clips. Every other car in the city — traffic cruising its lanes (and pulling over when you
// sound the horn), pirate cars hunting you, getaways fleeing, convoys rolling — steers along the road grid junction to
// junction. Cars push each other by weight; a fast pass close by a car is a near miss.
import { CAR_INFO, TANKS, turretY, type CarKind } from "./models";
import { EDGE, HALF, N, RW, S as BLOCK, roadX } from "./city";
import { angDiff, clamp } from "./rng";
import { damageCar, damageHero, hostile } from "./combat";
import { addHeat } from "./police";
import { sfx } from "./sound";
import type { Car, Role } from "./types";
import type { Game } from "./game";

const out = { x: 0, z: 0, nx: 0, nz: 0 };
const GRAV = 24;
const LANE = [2, 6];
let smashT = 0, crashT = 0, skidSndT = 0;

// ---------------------------------------------------------------- your ride
export function heroDrive(g: Game, dt: number, control: boolean) {
  const h = g.hero, ride = g.ride, k = g.keys, tank = ride.tank;
  let thr = 0, steer = 0, brake = false, nitro = false;
  if (control && g.autopilot) { const b = botInput(g, dt); thr = b.thr; steer = b.steer; brake = b.brake; nitro = b.nitro; }
  else if (control) {
    const up = k.has("w") || k.has("ArrowUp"), dn = k.has("s") || k.has("ArrowDown");
    thr = (up ? 1 : 0) - (dn ? 1 : 0);
    steer = ((k.has("a") || k.has("ArrowLeft")) ? 1 : 0) - ((k.has("d") || k.has("ArrowRight")) ? 1 : 0);
    brake = k.has(" ") || g.brakeHeld;
    if (g.axisX !== 0 || g.axisY !== 0) { steer = -g.axisX; thr = g.touchMode ? (g.axisY < -0.55 ? -1 : 1) : g.axisY; }
    else if (g.touchMode && !up && !dn) thr = 1; // phones: the gas is on by itself
    if (g.touchMode && g.brakeHeld && thr > 0 && Math.abs(steer) < 0.25) thr = 0; // the brake button stops — or, steering at speed, drifts with the gas still on
    nitro = k.has("Shift") || g.nitroHeld;
  } else brake = true;
  // nitro (tanks have none)
  const free = g.powers.nitro > 0;
  g.nitroOn = !tank && nitro && (free || h.nitro > 0.02) && h.airT <= 0 && thr >= 0 && g.mode !== "wrecked";
  if (g.nitroOn) { if (!free) h.nitro = Math.max(0, h.nitro - dt * 0.24); }
  else h.nitro = Math.min(h.nitroMax, h.nitro + dt * 0.045 * (1 + g.up("nitro") * 0.15));
  const top = ride.top * (1 + g.up("engine") * 0.035) * (g.nitroOn ? 1.32 : 1), acc = ride.acc * (1 + g.up("engine") * 0.05) * (g.nitroOn ? 1.7 : 1);
  // the car's frame
  const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw), rx = Math.cos(h.yaw), rz = -Math.sin(h.yaw);
  let vf = h.vx * fx + h.vz * fz, vl = h.vx * rx + h.vz * rz;
  const prev = vf, air = h.y > 0.05 || h.vy > 0;
  // a drift: brake + steer at speed swings the tail out and keeps most of your speed
  const drifting = brake && !tank && Math.abs(steer) > 0.25 && Math.abs(vf) > 9;
  if (!air) {
    if (thr > 0) vf += acc * thr * dt * Math.max(0.12, 1 - Math.max(0, vf) / top);
    else if (thr < 0) vf += (vf > 0.5 ? -34 : -12) * -thr * dt;
    else vf -= Math.sign(vf) * Math.min(Math.abs(vf), dt * (brake ? 0 : 3));
    if (vf < (tank ? -8 : -12)) vf = tank ? -8 : -12;
    if (vf > top) vf += (top - vf) * Math.min(1, dt * 2);
    if (brake) vf -= Math.sign(vf) * Math.min(Math.abs(vf), dt * (drifting ? 2.4 : control ? 9 : 16));
    // steering: sharper slow, gentler fast; the handbrake swings the tail out; tanks turn on the spot
    const sk = tank ? 1 : clamp(Math.abs(vf) / 7, 0, 1) / (1 + Math.abs(vf) / 70), turn = ride.turn * steer * sk * (tank ? 1 : Math.sign(vf || 1)) * (brake && !tank ? 1.45 : 1);
    h.yaw += turn * dt;
    // in a drift the body swings round but the car keeps sliding the way it was going: most of the turn doesn't carry
    // the speed with it, so the tail steps out (the low grip then lets it settle slowly)
    if (drifting) vl -= vf * Math.sin(turn * dt) * 0.8;
    const grip = ride.grip * (brake && Math.abs(vf) > 8 && !tank ? (drifting ? 0.24 : 0.16) : 1);
    vl *= Math.exp(-grip * dt);
    h.lat = tank ? 0 : turn * vf * 0.35 + vl * 0.4;
    h.drift = tank ? 0 : Math.abs(vl);
  } else { h.yaw += steer * dt * 0.5; h.lat *= 0.95; }
  h.accel = (vf - prev) / Math.max(1e-3, dt);
  h.steer += (steer - h.steer) * Math.min(1, dt * 10);
  const nfx = Math.sin(h.yaw), nfz = Math.cos(h.yaw), nrx = Math.cos(h.yaw), nrz = -Math.sin(h.yaw);
  h.vx = nfx * vf + nrx * vl; h.vz = nfz * vf + nrz * vl; h.speed = vf;
  h.x += h.vx * dt; h.z += h.vz * dt;
  // ramps lift you; leaving one launches you
  let onRamp = -1;
  if (h.y < 2.2 && !tank) for (let i = 0; i < g.city.ramps.length; i++) {
    const r = g.city.ramps[i], dx = h.x - r.x, dz = h.z - r.z, al = dx * r.ax + dz * r.az, ac = Math.abs(dx * r.az - dz * r.ax);
    if (al > -3.5 && al < 3.5 && ac < 2.1 && vf * (nfx * r.ax + nfz * r.az) > 6) { onRamp = i; const ry = ((al + 3.5) / 7) * 1.9; if (ry >= h.y - 0.3) { h.y = ry; h.vy = 0; } }
  }
  if (onRamp < 0 && h.onRamp >= 0 && Math.abs(vf) > 10) {
    h.vy = 4 + Math.abs(vf) * 0.32; h.airT = 0.01; sfx("jump");
    // fast off a ramp the car barrel-rolls: once over 22 m/s, twice over 34
    h.rolls = Math.abs(vf) > 34 ? 2 : Math.abs(vf) > 22 ? 1 : 0; h.rollDir = steer > 0.1 ? 1 : steer < -0.1 ? -1 : (Math.random() < 0.5 ? 1 : -1); h.rollDur = (2 * h.vy) / GRAV; h.rollA = 0;
    if (!g.cine && g.mode === "play" && Math.abs(vf) > 24 && !g.bot) g.cine = { kind: "jump", t: 0, dur: 1.1, x: h.x, z: h.z, y: 0, a: h.yaw + 1.4 };
    g.havoc(8, "Big air!");
  }
  h.onRamp = onRamp;
  if (onRamp < 0 && (h.y > 0 || h.vy > 0)) {
    h.vy -= GRAV * dt; h.y += h.vy * dt; h.airT += dt;
    if (h.rolls) { const k = Math.min(1, h.airT / (h.rollDur * 0.9)); h.rollA = h.rollDir * Math.PI * 2 * h.rolls * (k * k * (3 - 2 * k)); }
    if (h.y <= 0) { h.y = 0; if (h.vy < -9) { sfx("land", { gain: clamp(-h.vy / 20, 0.4, 1) }); g.shake = Math.max(g.shake, 0.35); for (let q = 0; q < 6; q++) g.smoke.spawn(h.x + (Math.random() - 0.5) * 3, 0.4, h.z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 4, 1, (Math.random() - 0.5) * 4, 0.8, 1.2, 3.5, 0xb8b0a8, 0.5); } if (h.airT > 0.3) g.onLand(h.airT, h.rolls); h.rolls = 0; h.rollA = 0; h.vy = 0; h.airT = 0; }
  }
  // walls and buildings: a bus is long, so points all along it each push off what they touch
  const steps = Math.max(1, Math.ceil(g.rideHalf / 1.3));
  for (let k2 = -steps; k2 <= steps; k2++) {
    const q = k2 / steps, sx = h.x + nfx * g.rideHalf * q, sz = h.z + nfz * g.rideHalf * q;
    const hit = g.city.collide(sx, sz, g.rideR, out, h.y);
    if (hit <= 0) continue;
    h.x += out.x - sx; h.z += out.z - sz;
    const vn = h.vx * out.nx + h.vz * out.nz;
    if (vn < 0) {
      h.vx -= out.nx * vn * (tank ? 1 : 1.25); h.vz -= out.nz * vn * (tank ? 1 : 1.25);
      h.vx *= 0.84; h.vz *= 0.84;
      // the tail swings off a wall it scrapes
      if (q !== 0) h.yaw += clamp((out.nx * nrx + out.nz * nrz) * q * 0.012 * Math.abs(vn), -0.05, 0.05);
      if (-vn > 9 && crashT <= 0 && !tank) {
        crashT = 0.35;
        sfx(-vn > 20 ? "crash_big" : "crash", { gain: clamp(-vn / 26, 0.4, 1) }); g.shake = Math.max(g.shake, clamp(-vn / 40, 0.15, 0.7));
        if (-vn > 14) damageHero(g, (-vn - 14) * 2.2 / ride.mass, sx + out.nx, sz + out.nz, true);
        g.onBump(-vn, true);
        for (let k3 = 0; k3 < 8; k3++) g.sparks.spawn(out.x - out.nx * 1.4, 0.8, out.z - out.nz * 1.4, (Math.random() - 0.5) * 10 + out.nx * 4, Math.random() * 6, (Math.random() - 0.5) * 10 + out.nz * 4, 0.4, 0.5, 0.1, 0xffc86a, 1, 18);
      } else if (-vn > 2 && Math.random() < 0.3) { sfx("scrape", { gain: 0.5 }); if (-vn > 4) g.onBump(-vn, true); }
    }
  }
  crashT -= dt;
  if (Math.abs(h.x) > EDGE || Math.abs(h.z) > EDGE) { h.x = clamp(h.x, -EDGE, EDGE); h.z = clamp(h.z, -EDGE, EDGE); }
  // street furniture goes flying
  smashT -= dt;
  for (let k2 = -steps; k2 <= steps; k2 += 2) g.city.propsNear(h.x + nfx * g.rideHalf * (k2 / steps), h.z + nfz * g.rideHalf * (k2 / steps), g.rideR + 0.3, (p) => {
    if (h.y > 3) return;
    g.city.smash(p);
    const heavy = p.kind === "lamp" || p.kind === "signal" || p.kind === "tree" || p.kind === "stop";
    if (heavy && !tank) { h.vx *= 0.9; h.vz *= 0.9; }
    for (let q = 0; q < (heavy ? 10 : 6); q++) g.sparks.spawn(p.x, 1 + Math.random() * 2, p.z, h.vx * 0.4 + (Math.random() - 0.5) * 9, 3 + Math.random() * 6, h.vz * 0.4 + (Math.random() - 0.5) * 9, 0.6, 0.6, 0.12, p.kind === "tree" ? 0x6ac85a : 0xffd08a, 1, 20);
    if (p.kind === "hydrant") for (let q = 0; q < 14; q++) g.smoke.spawn(p.x, 0.5, p.z, (Math.random() - 0.5) * 3, 9 + Math.random() * 6, (Math.random() - 0.5) * 3, 1.2, 0.8, 2.6, 0xe8f4ff, 0.7, 14);
    if (smashT <= 0) { smashT = 0.12; sfx(heavy ? "crash" : "scrape", { gain: heavy ? 0.7 : 0.6, rate: 0.9 + Math.random() * 0.3 }); }
    g.havoc(heavy ? 3 : 2, "");
  });
  // tyre smoke in drifts, a skid sound now and then; tank tracks rumble
  skidSndT -= dt;
  if (h.drift > 6 && !air) {
    for (const s of [-1, 1]) if (Math.random() < 0.6) g.smoke.spawn(h.x - nfx * 1.6 + nrx * s * 0.9, 0.3, h.z - nfz * 1.6 + nrz * s * 0.9, (Math.random() - 0.5), 0.8, (Math.random() - 0.5), 0.9, 0.8, 3.2, 0xd8d8d8, 0.42);
    if (skidSndT <= 0) { skidSndT = 0.5; sfx(h.drift > 9 ? "squeal" : "skid", { gain: clamp(h.drift / 14, 0.3, 0.8) }); }
  }
  if (tank && Math.abs(vf) > 2) { if (skidSndT <= 0) { skidSndT = 0.55; sfx("track", { gain: 0.5, rate: 0.85 + Math.abs(vf) / 40 }); } if (Math.random() < 0.3) g.smoke.spawn(h.x - nfx * 3.5, 0.3, h.z - nfz * 3.5, 0, 0.6, 0, 0.8, 1.2, 3, 0xb8b0a0, 0.3); }
  if (h.inv > 0) h.inv -= dt;
  if (h.resetT > 0) h.resetT -= dt;
}

/** the autopilot behind the wheel: follows the roads to where the mission wants it, stops in rings, backs out of walls */
function botInput(g: Game, dt: number) {
  const h = g.hero, ap = g.ap, goal = g.botGoal();
  const wp = g.routeTo(goal.x, goal.z), dist = Math.hypot(goal.x - h.x, goal.z - h.z);
  // keep to the right-hand lane on the way, not the middle of the road
  let wx = wp.x, wz = wp.z; const dw = Math.hypot(wx - h.x, wz - h.z);
  if (dw > 18 && !(goal.stop && dist < 30)) { const ux = (wx - h.x) / dw, uz = (wz - h.z) / dw; wx -= uz * 3.6; wz += ux * 3.6; }
  let want = Math.atan2(wx - h.x, wz - h.z), d = angDiff(h.yaw, want);
  // a slow car in your lane ahead: pull out and pass it close (that's a near miss in rush hour)
  const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
  let block = 0, bAl = 99;
  if (Math.abs(d) < 0.5 && !(goal.stop && dist < 30)) for (const c of g.cars) {
    if (!c.on || c.wreck > 0 || c.role === "parked") continue;
    const dx = c.x - h.x, dz = c.z - h.z, al = dx * fx + dz * fz; if (al < 2 || al > 24 || al > bAl) continue;
    const lat = dx * fz - dz * fx; if (Math.abs(lat) < 3.4) { block = lat > 0 ? -1 : 1; bAl = al; }
  }
  if (block) { want = Math.atan2(fx * 14 + fz * block * 4.2, fz * 14 - fx * block * 4.2); d = angDiff(h.yaw, want); }
  let thr = block && bAl < 9 ? 0.4 : 1, steer = clamp(d * 2.4, -1, 1), brake = false;
  const sp = Math.abs(h.speed);
  if (Math.abs(d) > 0.9 && sp > 16) { thr = 0; brake = Math.abs(d) > 1.4; }
  if (goal.stop && dist < 14) { thr = dist < 5 ? 0 : 0.4; brake = sp > (dist < 6 ? 2 : 9); }
  else if (goal.near && dist < goal.near) { thr = sp > 12 ? 0 : 0.6; }
  if (Math.abs(d) > 2.4 && sp < 6) { thr = -1; steer = -steer; }
  // drift zone: hang the tail out on every corner, and flick it left and right on the straights
  if (g.mode === "play" && g.phase?.kind === "drift" && sp > 11 && !block && Math.abs(d) < 0.5) {
    ap.dT += dt; const ph = ap.dT % 2.6, dir = Math.floor(ap.dT / 2.6) % 2 ? 1 : -1;
    if (ph < 1.0) { brake = true; thr = 1; steer = dir * 0.55; }
    else if (ph < 1.5) steer = clamp(-dir * 0.5 + d * 2, -1, 1);
  }
  // stuck against something: back up and turn
  if (ap.back > 0) { ap.back -= dt; return { thr: -1, steer: -Math.sign(d || 1), brake: false, nitro: false }; }
  if (thr > 0.5 && sp < 2.5 && g.mode === "play") { ap.stuck += dt; if (ap.stuck > 1.1) { ap.stuck = 0; ap.back = 1.0; } } else ap.stuck = Math.max(0, ap.stuck - dt);
  const nitro = g.mode === "play" && Math.abs(d) < 0.15 && dist > 60 && h.nitro > 0.4;
  return { thr, steer, brake, nitro };
}

// ---------------------------------------------------------------- the other cars
/** put a car in the street (null when the pool is full) */
export function spawnCar(g: Game, kind: CarKind, role: Role, x: number, z: number, yaw: number): Car | null {
  const c = g.cars.find((q) => !q.on); if (!c) return null;
  const pool = g.carPools.get(kind); if (!pool) return null;
  const slot = pool.take(); if (slot < 0) return null;
  let ts = -1;
  if (TANKS.has(kind)) { const tp = g.turretP.get(kind); ts = tp ? tp.take() : -1; if (ts < 0) { pool.put(slot); return null; } }
  const info = CAR_INFO[kind];
  c.on = true; c.kind = kind; c.role = role; c.pool = pool; c.slot = slot; c.x = x; c.z = z; c.y = 0; c.vy = 0; c.yaw = yaw; c.speed = 0; c.kvx = 0; c.kvz = 0; c.spin = 0;
  c.r = info.r; c.mass = info.mass; c.L = info.L; c.top = 14; c.acc = 9; c.turn = 2.2; c.hp = c.max = role === "traffic" || role === "parked" ? 400 : 100;
  c.nav = "cruise"; c.lane = Math.random() < 0.5 ? 0 : 1; c.think = 0; c.stuck = 0; c.back = 0; c.direct = false; c.gx = x; c.gz = z;
  c.gunCD = 1 + Math.random() * 2; c.gun = 0; c.dmg = 0; c.stun = 0; c.slow = 0; c.burn = 0; c.flash = 0; c.wreck = 0; c.carry = 0; c.name = ""; c.bonus = 0; c.hitBy = 0; c.airT = 0; c.siren = 0;
  c.mark = 0; c.turret = yaw; c.turretSlot = ts;
  const [i, j] = g.city.nearNode(x, z); c.pi = i; c.pj = j; c.ni = i; c.nj = j;
  c.body.set("#d8d8d8"); c.trim.set("#202428"); pool.paint(slot, c.body, c.trim); pool.effects(slot, 0, 0, Math.random() * 6, 0);
  pool.place(slot, x, 0, z, yaw);
  if (ts >= 0) { const tp = g.turretP.get(kind)!; tp.paint(ts, c.body, c.trim); tp.place(ts, x, turretY(kind), z, yaw); }
  c.id = g.idGen++;
  return c;
}
/** paint a car (and its turret) */
export function paintCar(g: Game, c: Car) { c.pool?.paint(c.slot, c.body, c.trim); if (c.turretSlot >= 0) g.turretP.get(c.kind)?.paint(c.turretSlot, c.body, c.trim); }
export function freeCar(g: Game, c: Car) {
  if (!c.on) return;
  c.on = false; c.pool?.put(c.slot); c.slot = -1; c.pool = null;
  if (c.turretSlot >= 0) { g.turretP.get(c.kind)?.put(c.turretSlot); c.turretSlot = -1; }
  if (g.target === c) g.target = null; if (g.lt === c) g.lt = null;
}

/** the junction after (i, j) for a car on its way: traffic picks at random, hunters close in, getaways run */
export function nextNode(g: Game, c: Car, i: number, j: number) {
  const pi = c.ni === i && c.nj === j ? c.pi : c.ni, pj = c.ni === i && c.nj === j ? c.pj : c.nj;
  c.pi = i; c.pj = j;
  let best = -Infinity, bi = i, bj = j;
  const h = g.hero, gx = c.nav === "toward" ? c.gx : h.x, gz = c.nav === "toward" ? c.gz : h.z;
  for (const [di, dj] of DIRS) {
    const a = i + di, b = j + dj; if (a < 0 || b < 0 || a > N || b > N) continue;
    const back = a === pi && b === pj;
    const nx = roadX(a), nz = roadX(b);
    let s = Math.random() * 10;
    if (c.nav === "toward") s = -Math.hypot(nx - gx, nz - gz) + Math.random() * 6;
    else if (c.nav === "flee") s = Math.hypot(nx - h.x, nz - h.z) * 1.4 - Math.hypot(nx, nz) * 0.35 + Math.random() * 40;
    else if (c.nav === "wander") s = -Math.hypot(nx - c.gx, nz - c.gz) * 0.35 + Math.random() * 60;
    if (back) s -= 1000;
    if (s > best) { best = s; bi = a; bj = b; }
  }
  c.ni = bi; c.nj = bj;
}
const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function drawTurret(g: Game, c: Car) {
  if (c.turretSlot < 0) return;
  const tp = g.turretP.get(c.kind)!;
  tp.place(c.turretSlot, c.x, c.y + turretY(c.kind), c.z, c.turret, 0, 0);
  tp.effects(c.turretSlot, c.flash, 0, 0, c.wreck > 0 ? Math.min(1, c.wreck * 2) : 0);
}
export function updateCars(g: Game, dt: number) {
  const h = g.hero, city = g.city;
  for (const c of g.cars) {
    if (!c.on) continue;
    const pool = c.pool!;
    if (c.flash > 0) c.flash = Math.max(0, c.flash - dt * 5);
    // wrecked: it burns, then it's towed away
    if (c.wreck > 0) {
      c.wreck += dt;
      c.speed *= Math.exp(-dt * 2.5);
      // a thin column of smoke that dies down, so a street of wrecks never hides the fight
      if (c.wreck < 4 && Math.random() < dt * (c.wreck < 1.5 ? 8 : 3.5)) g.smoke.spawn(c.x + (Math.random() - 0.5) * 1.2, c.y + 1.6, c.z + (Math.random() - 0.5) * 1.2, (Math.random() - 0.5), 3 + Math.random() * 2, (Math.random() - 0.5), 1.8, 1.2, 3.8, 0x34343a, 0.4);
      if (c.wreck < 3 && Math.random() < dt * 18) g.fire.spawn(c.x + (Math.random() - 0.5) * 1.6, c.y + 1.2, c.z + (Math.random() - 0.5) * 1.6, 0, 2.5, 0, 0.5, 1.6, 0.5, 0xff8a2a, 0.9);
      if (c.wreck > 7 || (c.wreck > 2 && Math.hypot(c.x - h.x, c.z - h.z) > 160)) { freeCar(g, c); continue; }
      moveBody(g, c, dt);
      pool.place(c.slot, c.x, c.y, c.z, c.yaw, 0, Math.min(0.25, c.wreck * 0.4));
      pool.effects(c.slot, 0, 0, 0, Math.min(1, c.wreck * 2));
      drawTurret(g, c);
      continue;
    }
    if (c.role === "parked") { if (c.kvx || c.kvz || c.y > 0) moveBody(g, c, dt); pool.place(c.slot, c.x, c.y, c.z, c.yaw); pool.effects(c.slot, c.flash, c.mark ? 1 : 0, c.id, 0); drawTurret(g, c); continue; }
    if (c.stun > 0) c.stun -= dt;
    if (c.slow > 0) c.slow -= dt;
    if (c.burn > 0) { c.burn -= dt; if (c.role !== "traffic") damageCar(g, c, dt * 30 * g.dmgK(), "Burned out", true); if (Math.random() < dt * 20) g.fire.spawn(c.x, c.y + 1.4, c.z, 0, 2, 0, 0.5, 1.4, 0.4, 0xff7a1a, 0.9); if (!c.on || c.wreck > 0) continue; }
    // where it's going
    const far = Math.hypot(c.x - h.x, c.z - h.z), tank = c.turretSlot >= 0;
    let tx: number, tz: number, want = c.top * (c.slow > 0 ? 0.4 : 1);
    // a chase, not a race: the getaway runs flat out while you're on its tail and eases off once it's well ahead
    if (c.role === "target") want *= far > 120 ? 0.55 : far > 75 ? 0.8 : 1;
    if (c.nav === "toward" && (c.role === "gang" || c.role === "lt")) { c.gx = g.gangGoalX; c.gz = g.gangGoalZ; }
    c.think -= dt;
    if (c.think <= 0) {
      c.think = 0.45 + Math.random() * 0.3;
      const dg = Math.hypot(c.gx - c.x, c.gz - c.z);
      c.direct = c.nav === "toward" && dg < 70 && !city.blocked(c.x, c.z, c.gx, c.gz, 2);
    }
    if (c.direct) {
      tx = c.gx; tz = c.gz;
      if (c.role === "gang" && g.gangGoalHero && far < 14 && !isRammer(c.kind)) want = Math.min(want, Math.abs(h.speed) + 2);
      // army tanks and gun jeeps hold off and shoot
      if (c.role === "cop" && tank && far < 38) want = 0;
      if (c.role === "cop" && c.kind === "jeep" && far < 18) want = Math.min(want, Math.abs(h.speed) + 3);
    } else {
      const nx = roadX(c.ni), nz = roadX(c.nj);
      let dx = Math.sign(c.ni - c.pi), dz = Math.sign(c.nj - c.pj);
      if (dx === 0 && dz === 0) { nextNode(g, c, c.ni, c.nj); dx = Math.sign(c.ni - c.pi); dz = Math.sign(c.nj - c.pj); }
      const lo = LANE[c.lane];
      tx = roadX(c.ni) - dz * lo; tz = roadX(c.nj) + dx * lo; // keep right
      const dn = Math.hypot(nx - c.x, nz - c.z);
      if (dn < 9) { nextNode(g, c, c.ni, c.nj); }
      // slow for the turn ahead
      const ta = Math.atan2(tx - c.x, tz - c.z);
      if (Math.abs(angDiff(c.yaw, ta)) > 0.7) want *= 0.45;
    }
    // traffic keeps its distance from the car ahead (and from you)
    if (c.role === "traffic") {
      const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
      const ax = h.x - c.x, az = h.z - c.z, al = ax * fx + az * fz;
      const hal = al - g.rideHalf; if (al > 0 && hal < 11 && Math.abs(ax * fz - az * fx) < 3.2) want = Math.min(want, Math.max(0, (hal - 5) * 1.5));
      if (c.slow > 0) { c.lane = 1; want = Math.min(want, 6); }
      if (far < 120) for (const o of g.cars) {
        if (o === c || !o.on || o.role === "parked") continue;
        const bx = o.x - c.x, bz = o.z - c.z; if (Math.abs(bx) > 12 || Math.abs(bz) > 12) continue;
        const bl = bx * fx + bz * fz; if (bl > 0 && bl < 10 && Math.abs(bx * fz - bz * fx) < 2.6) want = Math.min(want, Math.max(0, (bl - 5) * 1.6));
      }
      c.siren = 0;
    }
    if (c.stun > 0) want = 0;
    // steering and speed
    if (c.back > 0) { c.back -= dt; c.speed += (-6 - c.speed) * Math.min(1, dt * 3); c.yaw -= Math.sign(angDiff(c.yaw, Math.atan2(tx - c.x, tz - c.z)) || 1) * c.turn * 0.6 * dt; }
    else {
      const ta = Math.atan2(tx - c.x, tz - c.z), d = angDiff(c.yaw, ta), turn = c.turn * dt * (tank ? 1 : clamp(Math.abs(c.speed) / 5, 0.25, 1));
      c.yaw += clamp(d, -turn, turn);
      c.speed += (want - c.speed) * Math.min(1, dt * c.acc / 8);
    }
    moveBody(g, c, dt);
    // walls: blocked for long → back out
    const hit = city.collide(c.x, c.z, c.r * 0.75, out, c.y);
    if (hit > 0) { c.x = out.x; c.z = out.z; const vn = Math.sin(c.yaw) * out.nx + Math.cos(c.yaw) * out.nz; if (vn < -0.3) c.speed *= 0.9; }
    if (want > 3 && Math.abs(c.speed) < 1.5 && c.back <= 0 && c.stun <= 0) { c.stuck += dt; if (c.stuck > 1.4) { c.stuck = 0; c.back = 1.1; } } else c.stuck = Math.max(0, c.stuck - dt * 0.5);
    if (Math.abs(c.x) > EDGE - 1 || Math.abs(c.z) > EDGE - 1) { c.x = clamp(c.x, -EDGE + 1, EDGE - 1); c.z = clamp(c.z, -EDGE + 1, EDGE - 1); }
    // hunters near you smash the furniture too
    if (c.role !== "traffic" && far < 110 && Math.abs(c.speed) > 6) city.propsNear(c.x, c.z, c.r * 0.6, (p) => { city.smash(p); for (let q = 0; q < 5; q++) g.sparks.spawn(p.x, 1.2, p.z, (Math.random() - 0.5) * 8, 3 + Math.random() * 4, (Math.random() - 0.5) * 8, 0.5, 0.5, 0.1, 0xffd08a, 1, 20); });
    // a tank's turret swings toward you
    if (tank) c.turret += clamp(angDiff(c.turret, c.role === "cop" ? Math.atan2(h.x - c.x, h.z - c.z) : c.yaw), -dt * 1.6, dt * 1.6);
    // draw
    const roll = clamp(c.spin * 0.04, -0.2, 0.2);
    pool.place(c.slot, c.x, c.y, c.z, c.yaw, c.y > 0.2 ? -0.12 : 0, roll);
    pool.effects(c.slot, c.flash, c.siren || c.mark, c.id * 1.3, 0);
    drawTurret(g, c);
  }
}
function isRammer(k: CarKind) { return k === "racer" || k === "ram" || k === "monster" || k === "brute"; }
/** move by its own speed plus whatever knocked it, fall if it's in the air */
function moveBody(g: Game, c: Car, dt: number) {
  c.x += (Math.sin(c.yaw) * c.speed + c.kvx) * dt; c.z += (Math.cos(c.yaw) * c.speed + c.kvz) * dt;
  const kd = Math.exp(-dt * 2.6); c.kvx *= kd; c.kvz *= kd;
  if (Math.abs(c.kvx) < 0.05) c.kvx = 0; if (Math.abs(c.kvz) < 0.05) c.kvz = 0;
  c.yaw += c.spin * dt; c.spin *= Math.exp(-dt * 3); if (Math.abs(c.spin) < 0.02) c.spin = 0;
  if (c.y > 0 || c.vy > 0) { c.vy -= GRAV * dt; c.y += c.vy * dt; if (c.y <= 0) { c.y = 0; if (c.vy < -8) g.smoke.spawn(c.x, 0.4, c.z, 0, 1, 0, 0.8, 2, 4, 0xb8b0a8, 0.45); c.vy = 0; } }
  if (c.wreck > 0 || c.role === "parked") { const hit = g.city.collide(c.x, c.z, c.r * 0.75, out, c.y); if (hit > 0) { c.x = out.x; c.z = out.z; c.kvx *= 0.5; c.kvz *= 0.5; } }
}

// ---------------------------------------------------------------- bumping: your ride into cars, cars into cars
export function collideAll(g: Game, dt: number) {
  const h = g.hero, cars = g.cars, tank = g.ride.tank, heroM = g.ride.mass * 1.7, heroR = g.rideR, hl = g.rideHalf;
  const hfx = Math.sin(h.yaw), hfz = Math.cos(h.yaw), hsp = Math.hypot(h.vx, h.vz);
  void dt;
  if (g.mode !== "wrecked" && !g.foot) for (const c of cars) {
    if (!c.on || Math.abs(c.y - h.y) > 2.6) continue;
    const rr = heroR + c.r * 0.6;
    if (Math.abs(c.x - h.x) > rr + hl + 3 || Math.abs(c.z - h.z) > rr + hl + 3) continue;
    // the closest point on the bus's spine
    const t = clamp((c.x - h.x) * hfx + (c.z - h.z) * hfz, -hl, hl), px = h.x + hfx * t, pz = h.z + hfz * t;
    const dx = c.x - px, dz = c.z - pz;
    const d = Math.hypot(dx, dz);
    // rush hour: a fast pass close by (no touch) is a near miss
    if (c.role === "traffic" && c.wreck <= 0 && c.bonus === 0 && d >= rr && d < rr + 2.8 && hsp > 8) { c.bonus = 1; g.nearMiss(c); }
    if (d >= rr || d < 1e-4) continue;
    if (c.role === "traffic") c.bonus = 2;
    const nx = dx / d, nz = dz / d, pen = rr - d;
    void px;
    const cTank = c.turretSlot >= 0;
    const cm = (c.role === "parked" ? c.mass * 1.2 : c.mass) * (cTank ? 3 : 1), tot = heroM + cm;
    h.x -= nx * pen * (cm / tot); h.z -= nz * pen * (cm / tot); c.x += nx * pen * (heroM / tot); c.z += nz * pen * (heroM / tot);
    const cvx = Math.sin(c.yaw) * c.speed + c.kvx, cvz = Math.cos(c.yaw) * c.speed + c.kvz;
    const rel = (h.vx - cvx) * nx + (h.vz - cvz) * nz;
    // a tank rolls right over cars: crushed flat
    if (tank && !cTank && c.wreck <= 0 && (rel > 1.5 || Math.abs(h.speed) > 3)) {
      c.flash = 1; c.hp = Math.min(c.hp, 1);
      if (hostile(c)) damageCar(g, c, 1e6, "Crushed", true);
      else { crushCivil(g, c); }
      g.snd("crash_big", c.x, c.z, 0.8); g.shake = Math.max(g.shake, 0.3);
      continue;
    }
    if (rel <= 0) continue;
    // the push: you keep most of your speed against light cars
    h.vx -= nx * rel * (cm / tot) * 1.1; h.vz -= nz * rel * (cm / tot) * 1.1;
    const kick = rel * (heroM / tot) * 1.15;
    c.kvx += nx * kick; c.kvz += nz * kick; c.spin += (Math.random() - 0.5) * rel * 0.25; c.speed *= 0.6;
    if (rel > 6) {
      c.flash = 1;
      if (rel > 10 && crashT <= 0) { crashT = 0.25; g.snd(rel > 22 ? "crash_big" : "crash", c.x, c.z, clamp(rel / 26, 0.45, 1)); g.shake = Math.max(g.shake, clamp(rel / 50, 0.1, 0.55)); }
      g.onBump(rel); for (let q = 0; q < Math.min(12, rel * 0.5); q++) g.sparks.spawn(px + nx * heroR, 0.9, pz + nz * heroR, (Math.random() - 0.5) * 10, Math.random() * 6, (Math.random() - 0.5) * 10, 0.4, 0.5, 0.1, 0xffc86a, 1, 18);
      if (hostile(c)) {
        const dmg = (rel - 5) * 9 * g.ride.mass * (g.nitroOn ? 2.2 : 1) * (1 + g.up("power") * 0.06);
        damageCar(g, c, dmg, g.nitroOn ? "Nitro ram" : "Ram takedown", true);
        if (rel > 12) damageHero(g, (rel - 12) * (c.mass / g.ride.mass) * 1.1, c.x, c.z, true);
        if (c.role === "cop" && Math.abs(h.speed) > Math.abs(c.speed)) addHeat(g, 0.05);
      } else if (rel > 10) {
        // traffic and parked cars: a crash, a little heat, havoc points
        g.havoc(rel > 18 ? 6 : 3, rel > 18 ? "Smash!" : "");
        addHeat(g, 0.025);
        if (rel > 16 && c.role === "traffic") c.vy = Math.min(7, (rel - 16) * 0.5);
        if (rel > 26 && (c.role === "traffic" || c.role === "parked")) { c.hp -= (rel - 20) * 30; if (c.hp <= 0) crushCivil(g, c); }
      }
    }
  }
  // cars push each other (only near you; far away nobody sees)
  for (let i = 0; i < cars.length; i++) {
    const a = cars[i]; if (!a.on) continue;
    if (Math.abs(a.x - h.x) > 170 || Math.abs(a.z - h.z) > 170) continue;
    for (let j = i + 1; j < cars.length; j++) {
      const b = cars[j]; if (!b.on || (a.role === "parked" && b.role === "parked")) continue;
      const dx = b.x - a.x, dz = b.z - a.z, rr = (a.r + b.r) * 0.78;
      if (Math.abs(dx) > rr || Math.abs(dz) > rr || Math.abs(a.y - b.y) > 2.5) continue;
      const d = Math.hypot(dx, dz); if (d >= rr || d < 1e-4) continue;
      const nx = dx / d, nz = dz / d, pen = rr - d, am = a.role === "parked" ? 6 : a.mass * (a.turretSlot >= 0 ? 3 : 1), bm = b.role === "parked" ? 6 : b.mass * (b.turretSlot >= 0 ? 3 : 1), t = am + bm;
      a.x -= nx * pen * (bm / t); a.z -= nz * pen * (bm / t); b.x += nx * pen * (am / t); b.z += nz * pen * (am / t);
      const avx = Math.sin(a.yaw) * a.speed + a.kvx, avz = Math.cos(a.yaw) * a.speed + a.kvz, bvx = Math.sin(b.yaw) * b.speed + b.kvx, bvz = Math.cos(b.yaw) * b.speed + b.kvz;
      const rel = (avx - bvx) * nx + (avz - bvz) * nz;
      if (rel > 0) {
        if (a.role !== "parked") { a.kvx -= nx * rel * (bm / t); a.kvz -= nz * rel * (bm / t); }
        if (b.role !== "parked") { b.kvx += nx * rel * (am / t); b.kvz += nz * rel * (am / t); }
        // wrecks thrown by explosions hurt the hunters they hit
        if (rel > 14) { if (a.wreck > 0 && hostile(b)) damageCar(g, b, rel * 4, "Pile-up", true); if (b.wreck > 0 && hostile(a)) damageCar(g, a, rel * 4, "Pile-up", true); }
      }
    }
  }
}
/** a traffic or parked car destroyed by you (crushed by a tank, blown up): it burns, heat goes up, havoc points */
export function crushCivil(g: Game, c: Car) {
  if (c.wreck > 0) return;
  c.wreck = 0.01; c.hp = 0; c.vy = 2; c.speed = 0; c.flash = 1;
  g.havoc(15, "Wrecked!");
  addHeat(g, 0.15);
  g.civilWrecked(c);
}

/** a free spot on a road between minD and maxD from (fx, fz), within spread of (cx, cz); with the lane's heading */
export function roadSpot(g: Game, cx: number, cz: number, spread: number, fx: number, fz: number, minD: number, maxD: number) {
  for (let t = 0; t < 30; t++) {
    const vert = Math.random() < 0.5;
    const i = Math.round((cx + HALF) / BLOCK + (Math.random() - 0.5) * (spread / BLOCK) * 2);
    if (i < 0 || i > N) continue;
    const along = (vert ? cz : cx) + (Math.random() - 0.5) * spread * 2;
    if (Math.abs(along) > HALF) continue;
    const dir = Math.random() < 0.5 ? 1 : -1, lane = LANE[Math.random() < 0.5 ? 0 : 1];
    const x = vert ? roadX(i) - dir * lane : along, z = vert ? along : roadX(i) + dir * lane;
    const d = Math.hypot(x - fx, z - fz);
    if (d < minD || d > maxD) continue;
    const yaw = vert ? (dir > 0 ? 0 : Math.PI) : dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    return { x, z, yaw };
  }
  return null;
}
export { RW };
