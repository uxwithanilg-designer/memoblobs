// Tankjack City: on foot. You run the sidewalks and streets (the stick moves you the way the camera looks; sprint
// with the boost button), jump, and shoot with the gun in your hand (it finds the nearest threat by itself). Walk up
// to anything with wheels or tracks — a parked car, a car in traffic (its driver jumps out and runs), a rival crew
// car, a police cruiser, an army tank — and hop in. Hop out wherever you like; bail out at speed and you tumble.
// Cars that hit you knock you down; on foot your health is your life, so a stolen car is also armor.
import { CAR_INFO, TANKS } from "./models";
import { EDGE } from "./city";
import { angDiff, clamp } from "./rng";
import { damageHero } from "./combat";
import { freeCar, paintCar, spawnCar } from "./drive";
import { addHeat } from "./police";
import { pedFlee } from "./peds";
import { rideOf } from "./gear";
import { sfx } from "./sound";
import type { Car } from "./types";
import type { Game } from "./game";

const out = { x: 0, z: 0, nx: 0, nz: 0 };
const GRAV = 24;
let stepT = 0;

export function footMove(g: Game, dt: number, control: boolean) {
  const h = g.hero, m = g.man, k = g.keys;
  let fwd = 0, side = 0, sprint = false, jump = false;
  if (control && g.autopilot) { const b = botFoot(g); fwd = b.fwd; side = b.side; sprint = b.sprint; }
  else if (control) {
    fwd = ((k.has("w") || k.has("ArrowUp")) ? 1 : 0) - ((k.has("s") || k.has("ArrowDown")) ? 1 : 0);
    side = ((k.has("d") || k.has("ArrowRight")) ? 1 : 0) - ((k.has("a") || k.has("ArrowLeft")) ? 1 : 0);
    if (g.axisX !== 0 || g.axisY !== 0) { side = g.axisX; fwd = g.axisY; }
    sprint = k.has("Shift") || g.nitroHeld;
    jump = g.jumpQueued; g.jumpQueued = false;
  }
  // knocked down: tumble, then up again
  if (m.knock > 0) {
    m.knock -= dt; fwd = 0; side = 0; jump = false;
    h.vx *= Math.exp(-dt * 3); h.vz *= Math.exp(-dt * 3);
  }
  const len = Math.min(1, Math.hypot(fwd, side));
  const c = Math.cos(g.camYaw), s = Math.sin(g.camYaw);
  // the camera's forward is (sin, cos); its right is (-cos, sin)
  let wx = s * fwd - c * side, wz = c * fwd + s * side;
  const wl = Math.hypot(wx, wz); if (wl > 1e-3) { wx /= wl; wz /= wl; }
  const top = (sprint ? 10.5 : len > 0.7 ? 7.4 : 4.2) * (g.powers.nitro > 0 ? 1.25 : 1);
  const ground = h.y <= 0.001;
  if (m.knock <= 0) {
    const tvx = wx * top * len, tvz = wz * top * len, a = ground ? 14 : 4;
    h.vx += (tvx - h.vx) * Math.min(1, dt * a); h.vz += (tvz - h.vz) * Math.min(1, dt * a);
  }
  if (jump && ground && m.knock <= 0) { h.vy = 8.6; sfx("hop"); }
  h.x += h.vx * dt; h.z += h.vz * dt;
  if (!ground || h.vy > 0) { h.vy -= GRAV * dt; h.y += h.vy * dt; if (h.y <= 0) { h.y = 0; if (h.vy < -6) sfx("land_foot"); h.vy = 0; } }
  // facing: where you run, or at what you shoot
  const sp = Math.hypot(h.vx, h.vz);
  let face = h.yaw;
  if (m.aiming) face = m.aimYaw; else if (sp > 0.6) face = Math.atan2(h.vx, h.vz);
  h.yaw += angDiff(h.yaw, face) * Math.min(1, dt * (m.aiming ? 16 : 11));
  h.speed = sp;
  // buildings, walls, cars in the way
  if (g.city.collide(h.x, h.z, 0.5, out, h.y) > 0) { h.x = out.x; h.z = out.z; const vn = h.vx * out.nx + h.vz * out.nz; if (vn < 0) { h.vx -= out.nx * vn; h.vz -= out.nz * vn; } }
  h.x = clamp(h.x, -EDGE, EDGE); h.z = clamp(h.z, -EDGE, EDGE);
  for (const car of g.cars) {
    if (!car.on || Math.abs(car.y - h.y) > 2.2) continue;
    const dx = h.x - car.x, dz = h.z - car.z, rr = car.r * 0.8 + 0.5;
    if (Math.abs(dx) > rr || Math.abs(dz) > rr) continue;
    const d = Math.hypot(dx, dz); if (d >= rr || d < 1e-4) continue;
    const nx = dx / d, nz = dz / d;
    h.x = car.x + nx * rr; h.z = car.z + nz * rr;
    const cvx = Math.sin(car.yaw) * car.speed + car.kvx, cvz = Math.cos(car.yaw) * car.speed + car.kvz, rel = cvx * nx + cvz * nz;
    // hit by a moving car: knocked flying
    if (rel > 6 && m.knock <= 0 && g.mode === "play") {
      m.knock = 1.4; h.vx = cvx * 0.8 + nx * 4; h.vz = cvz * 0.8 + nz * 4; h.vy = 4 + rel * 0.15;
      damageHero(g, rel * (car.role === "cop" || car.role === "gang" || car.role === "lt" ? 2.4 : 1.4) * car.mass, car.x, car.z, true);
      g.snd("hurt", h.x, h.z, 0.8); g.shake = Math.max(g.shake, 0.3);
    }
  }
  // footsteps
  if (ground && sp > 1.5) { m.ph += sp * dt * (sp > 8 ? 1.25 : 1.5); stepT -= dt * sp; if (stepT <= 0) { stepT = 2.4; sfx("step", { gain: 0.5, rate: 0.9 + Math.random() * 0.2 }); } }
  m.stride = ground ? clamp(sp / 7.5, 0, 1) : 0;
  m.pose = m.knock > 0 ? 5 : !ground ? 3 : m.aiming ? 2 : 0;
  if (h.inv > 0) h.inv -= dt;
  h.nitro = Math.min(h.nitroMax, h.nitro + dt * 0.045);
}

/** the nearest thing you could hop into, and how far it is */
export function nearestRide(g: Game, range = 3.6, noCops = false): Car | null {
  const h = g.hero; let best = Infinity, b: Car | null = null;
  for (const c of g.cars) {
    if (!c.on || c.wreck > 0 || c.y > 1.5) continue;
    if (noCops && (c.role === "cop" || c.role === "target" || c.role === "convoy" || c.role === "lt")) continue;
    const d = Math.hypot(c.x - h.x, c.z - h.z) - c.r * 0.7;
    if (d < range && d < best) { best = d; b = c; }
  }
  return b;
}
/** jump into a car: its driver (if any) runs off, the car becomes yours */
export function enterCar(g: Game, c: Car) {
  const h = g.hero;
  // the rival crew's armored targets are locked: wreck them instead
  if (c.role === "target" || c.role === "convoy" || c.role === "lt") { g.ev({ k: "toast", text: "Locked and armored! Wreck it instead", color: "#ff7a5a" }); sfx("tick"); return false; }
  const driver = c.role !== "parked";
  const ride = rideOf(c.kind);
  const frac = c.role === "parked" || c.role === "traffic" ? clamp(c.hp / c.max, 0.3, 1) : clamp(c.hp / c.max, 0.25, 1);
  if (driver) pedFlee(g, c.x + Math.cos(c.yaw) * 2.4, c.z - Math.sin(c.yaw) * 2.4, h.x, h.z);
  // stealing in front of the police, or stealing from the police, the army or the rival crew
  if (c.role === "cop") addHeat(g, TANKS.has(c.kind) ? 1.5 : 0.8);
  else if (TANKS.has(c.kind)) addHeat(g, Math.max(0, 2 - g.heat));
  else if (driver) addHeat(g, copNear(g) ? 0.6 : 0.22);
  else if (copNear(g)) addHeat(g, 0.4);
  if (c.role === "gang") g.carJacked(c);
  const mark = c.mark;
  g.rideIn(ride, c.body, c.trim, frac, c.x, c.z, c.yaw, mark > 0);
  freeCar(g, c);
  sfx("door"); sfx(driver ? "jack" : "ignite", { delay: 0.15 });
  g.stolen++;
  if (!g.bot && g.mode === "play") g.cine = { kind: "steal", t: 0, dur: 1.15, x: h.x, z: h.z, y: 0, a: h.yaw + 0.9 };
  g.ev({ k: "stole", name: ride.name, tank: ride.tank });
  return true;
}
function copNear(g: Game) { const h = g.hero; for (const c of g.cars) if (c.on && c.role === "cop" && c.wreck <= 0 && Math.hypot(c.x - h.x, c.z - h.z) < 45) return true; return false; }
/** hop out: the car stays where you leave it (rolling on if you bail out at speed) */
export function exitCar(g: Game) {
  const h = g.hero, ride = g.ride, sp = Math.abs(h.speed);
  const info = CAR_INFO[ride.kind];
  const c = spawnCar(g, ride.kind, "parked", h.x, h.z, h.yaw);
  if (c) {
    c.body.copy(g.rideBody); c.trim.copy(g.rideTrim); paintCar(g, c);
    c.hp = c.max = 400; c.hp = Math.max(40, c.max * clamp(h.hp / h.max, 0, 1));
    c.kvx = h.vx * 0.9; c.kvz = h.vz * 0.9; c.mark = g.rideMark ? 1 : 0;
  }
  // out of the door on the left side
  const ox = Math.cos(h.yaw) * (info.W / 2 + 1.1), oz = -Math.sin(h.yaw) * (info.W / 2 + 1.1);
  g.onFoot(h.x + ox, h.z + oz, h.yaw);
  if (sp > 9) { g.man.knock = 1.2; h.vx = Math.sin(h.yaw) * sp * 0.4 + ox; h.vz = Math.cos(h.yaw) * sp * 0.4 + oz; h.vy = 3; damageHero(g, sp * 0.8, h.x, h.z, true); sfx("hurt"); }
  sfx("door");
}

/** the autopilot on foot: run to the car the mission wants (or the nearest one) and hop in */
function botFoot(g: Game) {
  const h = g.hero, goal = g.botGoal();
  const wp = g.routeTo(goal.x, goal.z);
  const want = Math.atan2(wp.x - h.x, wp.z - h.z), rel = angDiff(g.camYaw, want);
  const d = Math.hypot(goal.x - h.x, goal.z - h.z);
  // the car the goal sits on (not just the nearest one: that may be the car you just got out of)
  if (goal.enter && d < 4.5) { let c: Car | null = null, cd = 2.5; for (const o of g.cars) if (o.on && o.wreck <= 0) { const q = Math.hypot(o.x - goal.x, o.z - goal.z); if (q < cd) { cd = q; c = o; } } if (c) enterCar(g, c); }
  return { fwd: Math.cos(rel) * (d > 1.5 ? 1 : 0), side: -Math.sin(rel) * (d > 1.5 ? 1 : 0), sprint: d > 20 };
}
