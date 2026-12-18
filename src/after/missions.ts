// Afterglow Drive: the jobs. Each phase of a night is one of twelve kinds, set up in its district and played until its
// goal is met: sweep up trails of glowing diamonds, fly off the neon ramps for big air and barrel rolls in the stunt
// show, roll into a pink start ring and race the clock through every gate, hold long drifts while the multiplier climbs,
// flash through every light gate above the speed it wants, weave through night traffic for near misses, wreck a neon
// gang's cars, run down a gang racer's getaway car, blow up an armored convoy, shoot gang drones and choppers out of the
// sky, blow the hijacked sky train off its rails — and last, the gang boss's war machine. Lieutenants (named heavies)
// join many jobs and must be taken down too. Nothing ever fails the night: a slow job only costs time.
import { type CarKind } from "./models";
import { RW, roadX, HALF, RAIL_Y } from "./city";
import { freeCar, nextNode, paintCar, roadSpot, spawnCar } from "./drive";
import { addWarn, hostile, spawnAir } from "./combat";
import { clamp } from "./rng";
import { RIVAL } from "./stages";
import { sfx } from "./sound";
import type { Air, Car, Raid, Ring } from "./types";
import type { Game } from "./game";

const GP = { x: 0, z: 0, y: 0 };
const BG = { x: 0, z: 0, stop: false, near: 0, enter: false };
let warnT = 0, supportT = 30, wanderT = 0, wanderI = 0, ltDead = false, nextGetT = 0, bumpT = 0, rushI = 1;
/** the stop you're heading to (or docked at): its ring, the shelter, its id for the waiting passengers */
const ST = { on: false, x: 0, z: 0, sx: 0, sz: 0, id: 0, docked: false, dockT: 0, boarding: 0, ring: null as Ring | null, cine: false };
/** the parking bay: where, which way, how long you've held still in it, the two cars parked ahead and behind */
const BAY = { on: false, x: 0, z: 0, yaw: 0, len: 14, hold: 0, a: null as Car | null, b: null as Car | null };
/** a rescue: the broken bus, and whether its passengers are aboard and on the way to the station */
const RS = { bus: null as Car | null, leg: 0, aboard: 0, smokeT: 0 };
/** the drift zone: points, how long the slide has lasted, the multiplier, time since the last slide, points toward the next pop */
const DR = { pts: 0, chain: 0, mult: 1, idle: 0, bank: 0 };
/** light speed: where the light gate is, the speed it wants, whether you're passing it now */
const TR = { on: false, x: 0, z: 0, need: 100, inside: false, ring: null as Ring | null };

// ---------------------------------------------------------------- the street crews
const KMUL: Record<string, number> = { racer: 0.8, muscle: 1, gunner: 1.2, ram: 1.8, monster: 2.6, brute: 6, getaway: 1, cash: 1 };
const SPD: Record<string, number> = { racer: 1.12, muscle: 1.02, gunner: 0.9, ram: 0.95, monster: 0.82, brute: 0.92, getaway: 1, cash: 0.55 };
function gangKind(g: Game): CarKind {
  const n = g.stage, r = Math.random();
  if (n >= 6 && r < 0.12) return "monster";
  if (n >= 3 && r < 0.3) return "ram";
  if (n >= 2 && r < 0.55) return "gunner";
  return r < 0.78 ? "racer" : "muscle";
}
function dress(g: Game, c: Car, kind: CarKind, role: Car["role"]) {
  const gc = g.plan.gangCity, k = Math.min(1.6, g.plan.k), late = g.phaseI / g.plan.phases.length;
  c.body.set(role === "convoy" ? "#3a4048" : gc.gangA); c.trim.set(gc.gangB); paintCar(g, c);
  c.hp = c.max = Math.round(90 * (1 + k * 2.5) * (KMUL[kind] ?? 1) * (1 + late * 0.15));
  c.top = (22 + 10 * Math.min(1, k)) * (SPD[kind] ?? 1); c.acc = kind === "monster" ? 9 : 13; c.turn = 2.5;
  c.gun = kind === "gunner" ? (g.stage >= 8 && Math.random() < 0.35 ? 2 : 1) : kind === "muscle" && g.stage >= 2 ? 1 : kind === "brute" ? 2 : 0;
  c.nav = "toward"; c.lane = Math.random() < 0.5 ? 0 : 1;
}
/** a pirate car out on the roads (near a point, or out of sight around you) */
export function spawnGang(g: Game, nearX?: number, nearZ?: number, kind?: CarKind, role: Car["role"] = "gang") {
  const h = g.hero;
  const spot = nearX !== undefined && nearZ !== undefined ? roadSpot(g, nearX, nearZ, 40, h.x, h.z, 20, 260) : roadSpot(g, h.x, h.z, 170, h.x, h.z, 80, 175);
  if (!spot) return null;
  const k = kind ?? gangKind(g);
  const c = spawnCar(g, k, role, spot.x, spot.z, spot.yaw); if (!c) return null;
  dress(g, c, k, role);
  c.gx = g.gangGoalX; c.gz = g.gangGoalZ;
  const [i, j] = g.city.nearNode(spot.x, spot.z); nextNode(g, c, i, j);
  if (g.phase.kind === "luggage" && role === "gang" && Math.random() < 0.4) c.carry = 1;
  return c;
}
/** a pirate car on a given spot (the art scripts stage their shots with it) */
export function gangAt(g: Game, x: number, z: number, yaw: number, kind?: CarKind) {
  const k = kind ?? gangKind(g), c = spawnCar(g, k, "gang", x, z, yaw); if (!c) return null;
  dress(g, c, k, "gang"); c.gx = g.gangGoalX; c.gz = g.gangGoalZ;
  const [i, j] = g.city.nearNode(x, z); nextNode(g, c, i, j);
  return c;
}
function gangCount(g: Game) { let n = 0; for (const c of g.cars) if (c.on && c.wreck <= 0 && c.role === "gang") n++; return n; }
function spawnLt(g: Game) {
  const p = g.phase, c = spawnGang(g, undefined, undefined, "brute", "lt"); if (!c) return;
  c.hp = c.max = Math.round(c.max * (1 + g.stage * 0.004)); c.name = p.target; g.lt = c; g.ltSpawned = true;
  g.ev({ k: "warn", text: `Gang lieutenant ${p.target} is here!` }); sfx("warn");
}

// ---------------------------------------------------------------- rings
function newRing(g: Game, kind: Ring["kind"], x: number, z: number, r: number, color: string, need: number): Ring | null {
  const ring = g.rings.find((q) => !q.on); if (!ring) return null;
  const slot = g.ringP.take(); if (slot < 0) return null;
  ring.on = true; ring.kind = kind; ring.x = x; ring.z = z; ring.r = r; ring.t = 0; ring.hold = 0; ring.need = need; ring.slot = slot; ring.timer = 0; ring.color = color;
  g.ringP.paint(slot, color, color);
  return ring;
}
function ringSpot(g: Game, cx: number, cz: number, spread: number, minD: number, maxD: number) {
  const h = g.hero;
  for (let t = 0; t < 6; t++) {
    const s = roadSpot(g, cx, cz, spread, h.x, h.z, minD, maxD); if (!s) continue;
    // centre of the road half, so a ring is easy to drive through
    const [i, j] = g.city.nearNode(s.x, s.z), nx = roadX(i), nz = roadX(j);
    const vert = Math.abs(s.x - nx) < RW + 0.1;
    return { x: vert ? nx + Math.sign(s.x - nx) * 4 : s.x, z: vert ? s.z : nz + Math.sign(s.z - nz) * 4 };
  }
  return null;
}
function ringOf(g: Game, kind: Ring["kind"]): Ring | null { for (const r of g.rings) if (r.on && r.kind === kind) return r; return null; }

// ---------------------------------------------------------------- bus stops
/** the next stop on the route: a bus shelter some way off (toward the district), a ring in the curb lane beside it and
 * a handful of passengers waiting */



// ---------------------------------------------------------------- set up a phase
export function setupPhase(g: Game) {
  const p = g.phase, d = g.city.districts[p.district], h = g.hero;
  g.gangGoalX = h.x; g.gangGoalZ = h.z; g.gangGoalHero = true;
  ltDead = false; rushI = 1; warnT = 0; nextGetT = 0; bumpT = 0; supportT = 35 + Math.random() * 30;
  ST.on = false; ST.ring = null; ST.docked = false; BAY.on = false; RS.bus = null; RS.leg = 0;
  g.heroCar.doorWant = 0;
  g.train.reset(p.kind === "train", p.hp, Math.min(8, Math.max(4, p.goal + 1)), h.x, h.z);
  switch (p.kind) {
    case "drift": DR.pts = 0; DR.chain = 0; DR.mult = 1; DR.idle = 0; break;
    case "trap": placeTrap(g); break;
    case "chase": {
      const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
      const s = roadSpot(g, h.x + fx * 110, h.z + fz * 110, 50, h.x, h.z, 70, 170) ?? roadSpot(g, d.x, d.z, 120, h.x, h.z, 60, 220);
      if (s) runner(g, s.x, s.z, s.yaw, p.target);
      break;
    }
    case "convoy": {
      const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
      const s = roadSpot(g, h.x + fx * 120, h.z + fz * 120, 50, h.x, h.z, 80, 180) ?? roadSpot(g, d.x, d.z, 120, h.x, h.z, 60, 220);
      if (s) for (let q = 0; q < Math.min(8, p.goal); q++) {
        const x = s.x - Math.sin(s.yaw) * q * 13, z = s.z - Math.cos(s.yaw) * q * 13;
        const c = spawnCar(g, "cash", "convoy", x, z, s.yaw); if (!c) break;
        truck(g, c, -h.x * 0.8, -h.z * 0.8);
        const [i, j] = g.city.nearNode(x, z); nextNode(g, c, i, j);
      }
      for (let q = 0; q < 2; q++) spawnGang(g, s ? s.x : d.x, s ? s.z : d.z, "gunner");
      break;
    }
    case "express": EXR.go = false; placeStart(g); g.timer = p.time; break;
    case "terminal": SR.i = -1; SR.last = -1; SR.chain = 0; SR.t = 0; break;
    case "luggage": for (let q = 0; q < 2; q++) placeBag(g); break;
  }
  // a few pirate cars are already out
  const quiet = p.kind === "trap" || p.kind === "rush" || p.kind === "express" || p.kind === "drift";
  const start = quiet ? (g.stage > 2 ? 1 : 0) : p.kind === "boss" ? 1 : Math.min(4, Math.ceil(p.gang * 0.4));
  for (let q = 0; q < start; q++) spawnGang(g);
}
function truck(g: Game, c: Car, gx: number, gz: number) {
  const p = g.phase;
  dress(g, c, "cash", "convoy"); c.hp = c.max = p.hp; c.top = 13 + Math.min(6, g.stage * 0.05); c.acc = 7; c.nav = "wander"; c.name = "Armored truck"; c.gun = 0;
  c.gx = gx; c.gz = gz;
}
function runner(g: Game, x: number, z: number, yaw: number, name: string) {
  const p = g.phase, c = spawnCar(g, "getaway", "target", x, z, yaw); if (!c) return;
  dress(g, c, "getaway", "target"); c.hp = c.max = p.hp; c.top = 32 + Math.min(10, g.plan.k * 8); c.acc = 15; c.nav = "flee"; c.name = name; c.gun = g.stage >= 4 ? 1 : 0;
  c.body.set(g.plan.gangCity.gangB); c.trim.set(g.plan.gangCity.gangA); paintCar(g, c);
  const [i, j] = g.city.nearNode(x, z); nextNode(g, c, i, j); g.target = c;
}
function placeCheck(g: Game) {
  const h = g.hero, fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
  const s = ringSpot(g, h.x + fx * 100, h.z + fz * 100, 90, 70, 170) ?? ringSpot(g, h.x, h.z, 200, 60, 200); if (!s) return;
  newRing(g, "check", s.x, s.z, 7.5, "#ffe04a", 0);
}
function placeTrap(g: Game) {
  const h = g.hero, fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
  const s = ringSpot(g, h.x + fx * 220, h.z + fz * 220, 130, 160, 320) ?? ringSpot(g, h.x, h.z, 260, 120, 320); if (!s) { TR.on = false; return; }
  TR.on = true; TR.x = s.x; TR.z = s.z; TR.inside = false;
  TR.need = Math.round(Math.min(g.ride.top * 3.6 * 1.12, 100 + g.plan.k * 55 + g.count * 3 + Math.random() * 10) / 5) * 5;
  TR.ring = newRing(g, "trap", s.x, s.z, 7, "#ff5ad8", 0);
}
/** a trail of five diamonds down the middle of a lane, so you can sweep them up in one run */
function placeBag(g: Game) {
  const p = g.phase, d = g.city.districts[p.district], h = g.hero;
  const s = roadSpot(g, d.x, d.z, 200, h.x, h.z, 35, 260); if (!s) return;
  const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
  for (let q = 0; q < 5; q++) g.addPick("bag", s.x + fx * q * 6.5, s.z + fz * q * 6.5, 0);
}
/** the pink start ring of a neon race */
const EXR = { go: false };
function placeStart(g: Game) {
  const h = g.hero, fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
  const s = ringSpot(g, h.x + fx * 60, h.z + fz * 60, 50, 35, 120) ?? ringSpot(g, h.x, h.z, 100, 30, 140); if (!s) return;
  newRing(g, "stop", s.x, s.z, 8, "#ff3ab0", 0);
}
/** the stunt show: the ramp you're heading for, the last one you flew off, and the run of stunts without a crash */
const SR = { i: -1, last: -1, chain: 0, t: 0 };
function stuntRamp(g: Game) {
  const h = g.hero, rs = g.city.ramps;
  if (SR.i >= 0 && SR.i < rs.length) { const r = rs[SR.i], al = (h.x - r.x) * r.ax + (h.z - r.z) * r.az; if (al < 8) return r; SR.last = SR.i; SR.i = -1; }
  // the nearest ramp whose run-up is on a road, ramps ahead of you first (no U-turns if there's one in front)
  let best = Infinity; const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
  for (let i = 0; i < rs.length; i++) {
    if (i === SR.last) continue;
    const r = rs[i], ax = r.x - r.ax * 30, az = r.z - r.az * 30; if (!g.city.onRoad(ax, az)) continue;
    const d = Math.hypot(ax - h.x, az - h.z), cost = d * (((ax - h.x) * fx + (az - h.z) * fz) < 0 ? 1.6 : 1);
    if (cost < best) { best = cost; SR.i = i; }
  }
  return SR.i >= 0 ? rs[SR.i] : null;
}
/** you landed after a jump: air time and barrel rolls score in the stunt show, and pay a little anywhere */
export function onLand(g: Game, air: number, rolls: number) {
  if (g.mode !== "play" || air < 0.45) return;
  const show = g.phase.kind === "terminal";
  const pts = Math.round((air * 240 + rolls * 320) * (show ? 1 : 0.4));
  if (show) { SR.chain++; SR.t = 0; g.count += pts; }
  const coins = Math.round((6 + rolls * 10) * (1 + Math.min(g.stage, 300) / 150));
  g.addCoins(coins);
  const text = rolls >= 2 ? `Double barrel roll! +${pts}` : rolls === 1 ? `Barrel roll! +${pts}` : `Big air ${air.toFixed(1)}s +${pts}`;
  g.popAt(g.hero.x, 4, g.hero.z, show ? text : rolls ? "Barrel roll!" : "Big air!", rolls ? "#ff3ab0" : "#2af0ff", rolls > 0);
  sfx(rolls ? "flip" : "land", { gain: 0.8 });
}

// ---------------------------------------------------------------- each frame
export function updatePhase(g: Game, dt: number) {
  const p = g.phase, h = g.hero, play = g.mode === "play";
  if (g.mode === "attract") { attract(g, dt); return; }
  if (!play) return;
  warnT -= dt; bumpT -= dt;
  if (p.kind !== "terminal") { g.gangGoalX = h.x; g.gangGoalZ = h.z; }
  // pirate cars keep coming
  const share = p.kind === "pirates" || p.kind === "terminal" ? 1 : p.kind === "drift" ? (g.stage > 2 ? 0.15 : 0) : p.kind === "rush" || p.kind === "express" || p.kind === "trap" ? 0.25 : p.kind === "boss" || p.kind === "drones" || p.kind === "train" ? 0.3 : 0.65;
  const want = share <= 0 ? 0 : Math.max(1, Math.round(p.gang * share * (g.stage === 1 ? 0.7 : 1)));
  g.gangT -= dt;
  if (g.gangT <= 0) { g.gangT = p.every * (p.kind === "terminal" ? 0.7 : 1); if (gangCount(g) < want) spawnGang(g); }
  // pirate cars that fell far behind come round again
  for (const c of g.cars) if (c.on && c.role === "gang" && c.wreck <= 0 && Math.hypot(c.x - h.x, c.z - h.z) > 250) freeCar(g, c);
  // later stages: pirate drones join in now and then
  if (p.kind !== "drones" && p.kind !== "boss" && p.kind !== "drift" && g.plan.k > 0.08) { supportT -= dt; if (supportT <= 0) { supportT = 45 + Math.random() * 30; let n = 0; for (const a of g.air) if (a.on && !a.cop) n++; if (n < 1 + Math.floor(g.plan.k * 2)) spawnAir(g, Math.random() < 0.25 + g.plan.k * 0.2 ? "chopper" : "drone", h.x + (Math.random() - 0.5) * 200, h.z + (Math.random() - 0.5) * 200); } }
  // lieutenant
  if (p.lieutenant && !g.ltSpawned && g.prog >= 0.4) spawnLt(g);
  let main = false;
  switch (p.kind) {
    case "drift": {
      // slides score: the longer and faster, the bigger the multiplier; a crash or a straight drive cools it off
      const sp = Math.hypot(h.vx, h.vz), sliding = h.drift > 2.4 && sp > 8 && h.y < 0.3;
      if (sliding) {
        DR.chain += dt; DR.idle = 0; DR.mult = Math.min(8, 1 + Math.floor(DR.chain / 1.2));
        const add = (h.drift * 1.3 + sp * 0.5) * dt * DR.mult * (g.bot ? 1.4 : 1);
        DR.pts += add; DR.bank += add;
        if (DR.bank >= 150) { DR.bank -= 150; g.popAt(h.x, 3.2, h.z, DR.mult > 1 ? `Drift x${DR.mult}` : "Drift!", "#c07aff"); sfx("whoosh", { gain: 0.5, rate: 0.9 + DR.mult * 0.06 }); }
      } else { DR.idle += dt; if (DR.idle > 1.5 && DR.chain > 0) { if (DR.chain > 3) { const pay = Math.round(DR.chain * 4 * DR.mult); g.addCoins(pay); g.popAt(h.x, 4, h.z, `Combo x${DR.mult} +${pay} coins`, "#ffd23a", DR.mult >= 4); } DR.chain = 0; DR.mult = 1; } }
      g.count = Math.floor(DR.pts); g.prog = DR.pts / p.goal; main = DR.pts >= p.goal;
      break;
    }
    case "trap": {
      if (!TR.on || !TR.ring || !TR.ring.on) { if (g.count < p.goal) placeTrap(g); break; }
      const d = Math.hypot(h.x - TR.x, h.z - TR.z), kmh = Math.round(Math.hypot(h.vx, h.vz) * 3.6);
      if (d < TR.ring.r + 1 && !TR.inside) {
        TR.inside = true;
        if (kmh >= TR.need || g.bot && kmh >= TR.need * 0.75) {
          g.count++;
          const pay = Math.round((50 + Math.min(g.stage, 400) * 0.35 + (kmh - TR.need) * 0.8) * (1 + g.up("luck") * 0.1));
          g.addCoins(pay); g.popAt(TR.x, 4.5, TR.z, `${kmh} km/h! Flash +${pay}`, "#ff5ad8", true); sfx("camera"); sfx("checkpoint", { rate: 1.15, delay: 0.15 });
          g.ev({ k: "flash" });
          g.freeRing(TR.ring); TR.on = false; TR.ring = null;
          if (g.count < p.goal) g.ev({ k: "toast", text: `Next light gate: ${p.goal - g.count} to go`, color: "#ff5ad8" });
        } else { g.popAt(TR.x, 4.5, TR.z, `${kmh} km/h — need ${TR.need}!`, "#ff9a5a"); sfx("fail", { gain: 0.5 }); }
      } else if (d > TR.ring.r + 8) TR.inside = false;
      g.prog = g.count / p.goal; main = g.count >= p.goal;
      break;
    }
    case "rush": {
      // the run goes from district to district: reach one and the next lights up across town
      const d = g.city.districts[(p.district + rushI) % g.city.districts.length];
      if (Math.hypot(h.x - d.x, h.z - d.z) < 36) { rushI += 1 + Math.floor(Math.random() * 2); const pay = Math.round(20 + Math.min(g.stage, 400) * 0.1); g.addCoins(pay); g.count += 2; g.popAt(h.x, 4, h.z, `Checkpoint +2 · +${pay} coins`, "#7af0ff"); sfx("checkpoint"); }
      g.prog = g.count / p.goal; main = g.count >= p.goal; break;
    }
    case "pirates": g.prog = g.count / p.goal; main = g.count >= p.goal; break;
    case "chase": {
      const c = g.target;
      // the crew splits up: one getaway car after another
      if (!c || !c.on || c.wreck > 0) {
        g.prog = g.count / p.goal; main = g.count >= p.goal;
        if (!main && (nextGetT -= dt) <= 0) {
          nextGetT = 1.2; const was = g.target;
          const s = roadSpot(g, h.x, h.z, 200, h.x, h.z, 90, 180);
          if (s) runner(g, s.x, s.z, s.yaw, g.count > 0 ? RIVAL[(p.seed + g.count * 7) % RIVAL.length] : p.target);
          if (g.target && g.target !== was) { nextGetT = 99; g.ev({ k: "radio", text: `${g.target.name} grabbed the diamond case and is running! Go!` }); }
        }
        break;
      }
      g.prog = (g.count + 1 - c.hp / c.max) / p.goal;
      const d = Math.hypot(c.x - h.x, c.z - h.z);
      if (d > 300 && warnT <= 0) { warnT = 9; g.ev({ k: "warn", text: `${c.name} is getting away! Nitro!` }); sfx("warn"); }
      if (d > 430) { const s = roadSpot(g, h.x, h.z, 260, h.x, h.z, 160, 240); if (s) { c.x = s.x; c.z = s.z; c.yaw = s.yaw; c.kvx = c.kvz = 0; const [i, j] = g.city.nearNode(s.x, s.z); c.ni = i; c.nj = j; nextNode(g, c, i, j); } }
      // now and then the driver loses it on a corner: your chance to close in
      if (d < 110 && c.stun <= 0 && Math.random() < dt / 20) { c.stun = 1.6; c.speed *= 0.4; c.spin = 30; g.ev({ k: "toast", text: `${c.name} spun out! Close in!`, color: "#ffe04a" }); }
      // close behind it: it fights dirty and drops bombs
      if (d < 30 && Math.random() < dt * 0.25 * Math.min(2, 1 + g.plan.k)) addWarn(g, c.x - Math.sin(c.yaw) * 6, c.z - Math.cos(c.yaw) * 6, 4.5, 0.9, 10 * p.heat, false, 0);
      break;
    }
    case "convoy": {
      let alive = 0;
      for (const c of g.cars) if (c.on && c.role === "convoy" && c.wreck <= 0) {
        alive++;
        if (Math.hypot(c.gx - c.x, c.gz - c.z) < 40) { c.gx = (Math.random() - 0.5) * HALF * 1.6; c.gz = (Math.random() - 0.5) * HALF * 1.6; }
        if (Math.hypot(c.x - h.x, c.z - h.z) > 380) { const s = roadSpot(g, h.x, h.z, 200, h.x, h.z, 140, 220); if (s) { c.x = s.x; c.z = s.z; c.yaw = s.yaw; const [i, j] = g.city.nearNode(s.x, s.z); c.ni = i; c.nj = j; nextNode(g, c, i, j); } }
      }
      g.prog = g.count / p.goal; main = g.count >= p.goal;
      if (alive === 0 && g.count < p.goal) {
        // the next convoy rolls in
        const s = roadSpot(g, h.x, h.z, 200, h.x, h.z, 120, 200);
        if (s) { for (let q = 0; q < Math.min(6, p.goal - g.count); q++) { const x = s.x - Math.sin(s.yaw) * q * 13, z = s.z - Math.cos(s.yaw) * q * 13, c = spawnCar(g, "cash", "convoy", x, z, s.yaw); if (!c) break; truck(g, c, -h.x, -h.z); const [i, j] = g.city.nearNode(x, z); nextNode(g, c, i, j); } g.ev({ k: "radio", text: "Another gang convoy is rolling!" }); }
      }
      break;
    }
    case "express": {
      // the race waits at the pink start ring; the clock only runs once you're through it
      if (!EXR.go) {
        const st = ringOf(g, "stop");
        if (!st) placeStart(g);
        else if (Math.hypot(h.x - st.x, h.z - st.z) < st.r + 1 && h.y < 3) { EXR.go = true; g.freeRing(st); placeCheck(g); g.timer = p.time; g.ev({ k: "toast", text: "GO! Race the clock", color: "#ff3ab0" }); sfx("checkpoint", { rate: 0.8 }); g.ev({ k: "flash" }); }
        g.prog = 0; break;
      }
      for (const r of g.rings) {
        if (!r.on || r.kind !== "check") continue;
        r.t += dt;
        if (Math.hypot(h.x - r.x, h.z - r.z) < r.r + 1 && h.y < 3) {
          const add = Math.max(6, 11 - Math.min(1.6, g.plan.k) * 3);
          g.count++; g.timer += add; sfx("checkpoint"); g.popAt(r.x, 4, r.z, `+${Math.round(add)}s`, "#ffe04a", true); g.addCoins(Math.round(10 + Math.min(g.stage, 300) / 6)); g.freeRing(r);
          if (g.count < p.goal) placeCheck(g);
        }
      }
      if (!ringOf(g, "check") && g.count < p.goal) placeCheck(g);
      g.timer -= dt;
      if (g.timer <= 0) { g.count = Math.max(0, g.count - 3); g.timer = p.time * 0.6; g.ev({ k: "warn", text: "Behind schedule! The express slipped back 3 gates" }); sfx("fail"); }
      else if (g.timer < 6 && Math.floor(g.timer) !== Math.floor(g.timer + dt)) sfx("tick");
      g.prog = g.count / p.goal; main = g.count >= p.goal;
      break;
    }
    case "terminal": {
      // stuck lining up one ramp? aim for another
      SR.t += dt; if (SR.t > 25) { SR.last = SR.i; SR.i = -1; SR.t = 0; }
      g.prog = clamp(g.count / p.goal, 0, 1); main = g.count >= p.goal;
      break;
    }
    case "luggage": {
      let n = 0; for (const pk of g.picks) if (pk.on && pk.kind === "bag") n++;
      if (n < 10 && g.count + n < p.goal) placeBag(g);
      g.prog = g.count / p.goal; main = g.count >= p.goal;
      break;
    }
    case "drones": {
      let alive = 0; for (const a of g.air) if (a.on && a.dead <= 0 && a.cop) alive++;
      g.airT -= dt;
      if (g.airT <= 0 && alive < Math.min(p.air, p.goal - g.count)) { g.airT = 3.5; const ang = Math.random() * 6.28; spawnAir(g, Math.random() < 0.35 + g.plan.k * 0.2 ? "chopper" : "drone", h.x + Math.cos(ang) * 120, h.z + Math.sin(ang) * 120, true); }
      g.prog = g.count / p.goal; main = g.count >= p.goal;
      break;
    }
    case "train": g.prog = g.count / p.goal; main = g.count >= p.goal; break;
    case "boss": g.prog = g.boss.max > 0 ? 1 - g.boss.hp / g.boss.max : 0; return; // the boss ends the phase itself
  }
  g.prog = Math.min(g.prog, 1);
  if (main) {
    if (p.lieutenant && !ltDead) {
      if (!g.ltSpawned) spawnLt(g);
      else if (!g.lt || !g.lt.on) { ltDead = true; }
      g.prog = Math.min(g.prog, 0.97);
      if (!ltDead) return;
    }
    g.phaseWon();
  }
}
function attract(g: Game, dt: number) {
  wanderT -= dt;
  if (wanderT <= 0) { wanderT = 18; wanderI = (wanderI + 1 + Math.floor(Math.random() * 4)) % g.city.districts.length; }
  g.gangGoalX = g.hero.x; g.gangGoalZ = g.hero.z;
  g.gangT -= dt;
  if (g.gangT <= 0) { g.gangT = 4; if (gangCount(g) < 4) spawnGang(g); }
}

// ---------------------------------------------------------------- what counts
export function onWreck(g: Game, c: Car) {
  if (c.carry) { g.addPick("bag", c.x, c.z, 0, null, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, 8); c.carry = 0; }
  if (g.mode !== "play") return;
  const k = g.phase.kind;
  if (c.role === "lt") { ltDead = true; g.ev({ k: "toast", text: `${c.name} is down!`, color: "#ffd23a" }); }
  if (c.role === "gang" && k === "pirates") g.count++;
  if (c.role === "target" && k === "chase") {
    g.count++; nextGetT = 2.6;
    g.ev({ k: "toast", text: g.count < g.phase.goal ? `${c.name} wrecked! ${g.phase.goal - g.count} more to catch` : `${c.name} wrecked!`, color: "#3aff8a" });
  }
  if (c.role === "convoy" && k === "convoy") { g.count++; for (let q = 0; q < 4; q++) g.addPick("cash", c.x, c.z, 25, null, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, 9); }
}
export function onAirDown(g: Game, a: Air) { if (g.mode === "play" && g.phase.kind === "drones" && a.cop) g.count++; }
export function onRaidDown(g: Game, r: Raid) {
  if (g.mode !== "play") return;
  if (r.kind === "stash") for (let q = 0; q < 5; q++) g.addPick("cash", r.x, r.z, 25, null, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, 10);
}
/** a suitcase picked up */
export function onBag(g: Game) { if (g.mode === "play" && g.phase.kind === "luggage") g.count++; }
export function stuntAim() { return SR; }
export function onWagon(g: Game) { if (g.mode === "play" && g.phase.kind === "train") g.count++; }
export function onHavoc(g: Game, n: number) { void g; void n; }
/** a close pass by a traffic car at speed */
export function onNearMiss(g: Game, c: Car) {
  if (g.mode !== "play" || g.phase.kind !== "rush") return;
  g.count++; g.combo++; g.comboT = 3;
  const coins = 2 + Math.min(6, Math.floor(g.combo / 3)); g.addCoins(coins);
  g.popAt(c.x, 3.4, c.z, g.combo > 2 ? `Close call x${g.combo}` : "Close call!", "#7af0ff", g.combo % 5 === 0);
  sfx("whoosh", { gain: 0.7, rate: 1 + Math.min(0.5, g.combo * 0.04) });
}
/** a bump: in rush hour a crash costs points; in a parking job it shakes the score */
export function onBump(g: Game, rel: number, wall = false) {
  if (g.mode !== "play" || bumpT > 0) return;
  const k = g.phase.kind;
  if (k === "rush" && rel > 5 && !wall) { bumpT = 1.5; g.count = Math.max(0, g.count - 1); g.combo = 0; g.popAt(g.hero.x, 4, g.hero.z, "Crash! -1", "#ff5a5a"); sfx("fail", { gain: 0.6 }); }
  else if (k === "drift" && rel > 4 && DR.chain > 0) { bumpT = 1; DR.chain = 0; DR.mult = 1; g.popAt(g.hero.x, 4, g.hero.z, "Crash! Combo lost", "#ff5a5a"); }
}
export function onPhaseClear(g: Game) {
  for (const r of g.rings) g.freeRing(r);
  for (const p of g.picks) if (p.on && p.kind === "bag") g.freePick(p);
  for (const c of g.cars) if (c.on && c.mark && c.role === "parked") c.mark = 0;
  for (const p of g.peds) if (p.on && (p.state === 4 || p.state === 5)) { p.state = 1; p.st = 2; p.fx = p.x + 1; p.fz = p.z; p.speed = 2; }
  ST.on = false; ST.ring = null; ST.docked = false; BAY.on = false; RS.bus = null; TR.on = false; TR.ring = null; EXR.go = false; SR.i = -1; g.heroCar.doorWant = 0;
  g.train.reset(false, 1, 6, g.hero.x, g.hero.z);
}

// ---------------------------------------------------------------- where to go
function nearestCar(g: Game, role: Car["role"] | null): Car | null {
  const h = g.hero; let best = Infinity, b: Car | null = null;
  for (const c of g.cars) { if (!hostile(c) || (role && c.role !== role)) continue; const d = Math.hypot(c.x - h.x, c.z - h.z); if (d < best) { best = d; b = c; } }
  return b;
}
/** the job's goal: the beacon, the guide arrow and the radar's green dot */
export function goalPoint(g: Game): { x: number; z: number; y: number } | null {
  if (g.mode === "attract" || !g.phase) return null;
  const p = g.phase, h = g.hero;
  GP.y = 0;
  if (g.lt && g.lt.on && g.lt.wreck <= 0 && (g.prog >= 0.9 || p.kind === "pirates")) { GP.x = g.lt.x; GP.z = g.lt.z; return GP; }
  switch (p.kind) {
    case "drift": { const d = g.city.districts[(p.district + wanderI) % g.city.districts.length]; GP.x = d.x; GP.z = d.z; return GP; }
    case "trap": if (TR.on && TR.ring && TR.ring.on) { GP.x = TR.x; GP.z = TR.z; return GP; } return null;
    case "rush": { const d = g.city.districts[(p.district + rushI) % g.city.districts.length]; GP.x = d.x; GP.z = d.z; return GP; }
    case "pirates": { const c = nearestCar(g, "gang"); if (!c) { const d = g.city.districts[p.district]; GP.x = d.x; GP.z = d.z; } else { GP.x = c.x; GP.z = c.z; } return GP; }
    case "chase": if (g.target && g.target.on) { GP.x = g.target.x; GP.z = g.target.z; return GP; } return null;
    case "convoy": { const c = nearestCar(g, "convoy"); if (!c) return null; GP.x = c.x; GP.z = c.z; return GP; }
    case "express": { const r = ringOf(g, EXR.go ? "check" : "stop"); if (!r) return null; GP.x = r.x; GP.z = r.z; return GP; }
    case "terminal": {
      // line up behind the ramp, then straight over it
      const r = stuntRamp(g); if (!r) return null;
      const dx = h.x - r.x, dz = h.z - r.z, al = dx * r.ax + dz * r.az, lat = Math.abs(dx * r.az - dz * r.ax);
      if (al > -42 && al < 6 && lat < 2.6) { GP.x = r.x + r.ax * 30; GP.z = r.z + r.az * 30; } else { GP.x = r.x - r.ax * 30; GP.z = r.z - r.az * 30; }
      return GP;
    }
    case "luggage": { let best = Infinity, f = false; for (const pk of g.picks) if (pk.on && pk.kind === "bag") { const d = Math.hypot(pk.x - h.x, pk.z - h.z); if (d < best) { best = d; GP.x = pk.x; GP.z = pk.z; f = true; } } if (!f) { const c = g.cars.find((q) => q.on && q.carry && q.wreck <= 0); if (c) { GP.x = c.x; GP.z = c.z; f = true; } } return f ? GP : null; }
    case "drones": { let best = Infinity, f = false; for (const a of g.air) if (a.on && a.dead <= 0) { const d = Math.hypot(a.x - h.x, a.z - h.z); if (d < best) { best = d; GP.x = a.x; GP.z = a.z; GP.y = a.y - 9; f = true; } } return f ? GP : null; }
    case "train": { let best = Infinity, f = false; for (const w of g.train.wagons) if (w.alive && g.train.armored) { const d = Math.hypot(w.x - h.x, w.z - h.z); if (d < best) { best = d; GP.x = w.x; GP.z = w.z; GP.y = RAIL_Y - 2; f = true; } } return f ? GP : null; }
    case "boss": if (g.boss.on) { GP.x = g.boss.x; GP.z = g.boss.z; GP.y = g.boss.air ? g.boss.y - 6 : 2; return GP; } return null;
  }
  return null;
}
/** where the autopilot should go (and whether to stop there) */
export function botGoal(g: Game) {
  const h = g.hero;
  BG.stop = false; BG.near = 0; BG.enter = false;
  if (g.mode === "attract" || !g.phase) { const d = g.city.districts[wanderI % g.city.districts.length]; BG.x = d.x; BG.z = d.z; return BG; }
  const k = g.phase.kind;
  if (k === "terminal" && g.vault) {
    let best = 40, c: Car | null = null; for (const q of g.cars) if (hostile(q)) { const d = Math.hypot(q.x - g.vault.x, q.z - g.vault.z); if (d < best) { best = d; c = q; } }
    if (c) { BG.x = c.x; BG.z = c.z; } else { BG.x = g.vault.x + 14; BG.z = g.vault.z; BG.near = 10; }
    return BG;
  }
  if (k === "drift") {
    // the autopilot drifts round the blocks of the district it's heading for
    const d = g.city.districts[(g.phase.district + wanderI) % g.city.districts.length];
    if (Math.hypot(h.x - d.x, h.z - d.z) < 40) wanderI++;
  }
  const gp = goalPoint(g);
  if (!gp) { const c = nearestCar(g, null); if (c) { BG.x = c.x; BG.z = c.z; } else { const d = g.city.districts[g.phase.district]; BG.x = d.x; BG.z = d.z; } return BG; }
  BG.x = gp.x; BG.z = gp.z;
  if (k === "boss") BG.near = 26;
  if (k === "drones") { const a = Math.atan2(h.x - gp.x, h.z - gp.z) + 0.6; BG.x = gp.x + Math.sin(a) * 30; BG.z = gp.z + Math.cos(a) * 30; }
  if (k === "train") {
    // drive the outer road under the train
    const ax = Math.abs(gp.x) > Math.abs(gp.z); BG.x = ax ? Math.sign(gp.x) * HALF : gp.x; BG.z = ax ? gp.z : Math.sign(gp.z) * HALF; BG.near = 18;
  }
  if (k === "pirates") { const c = nearestCar(g, null); if (c) { BG.x = c.x; BG.z = c.z; } }
  return BG;
}
export function progText(g: Game): string {
  const p = g.phase;
  if (g.lt && g.lt.on && g.lt.wreck <= 0 && g.prog >= 0.9) return `Take down ${g.lt.name}!`;
  switch (p.kind) {
    case "drift": return `${Math.min(g.count, p.goal).toLocaleString()} / ${p.goal.toLocaleString()} drift points`;
    case "trap": return TR.on ? `${g.count} / ${p.goal} light gates · this one wants ${TR.need} km/h` : `${g.count} / ${p.goal} light gates`;
    case "rush": return `${Math.min(g.count, p.goal)} / ${p.goal} close calls`;
    case "pirates": return `${Math.min(g.count, p.goal)} / ${p.goal} crew cars`;
    case "chase": return g.target && g.target.on && g.target.wreck <= 0 ? `${g.target.name}: ${Math.round((g.target.hp / g.target.max) * 100)}% · thief ${g.count + 1} of ${p.goal}` : `${g.count} / ${p.goal} thieves wrecked`;
    case "convoy": return `${g.count} / ${p.goal} armored trucks`;
    case "express": return EXR.go ? `${g.count} / ${p.goal} gates` : "Drive into the pink start ring";
    case "terminal": return `${Math.min(g.count, p.goal).toLocaleString()} / ${p.goal.toLocaleString()} stunt points · hit the ramps fast`;
    case "luggage": return `${g.count} / ${p.goal} diamonds`;
    case "drones": return `${g.count} / ${p.goal} drones down`;
    case "train": return `${g.count} / ${p.goal} wagons`;
    case "boss": return `${g.boss.name}: ${Math.round((g.boss.hp / Math.max(1, g.boss.max)) * 100)}%`;
  }
  return "";
}
/** the big health bar under the job card: the thief, a lieutenant or the terminal */
export function hudTarget(g: Game): { name: string; hp: number } | null {
  if (g.lt && g.lt.on && g.lt.wreck <= 0) return { name: g.lt.name, hp: clamp(g.lt.hp / g.lt.max, 0, 1) };
  if (g.phase.kind === "chase" && g.target && g.target.on && g.target.wreck <= 0) return { name: g.target.name, hp: clamp(g.target.hp / g.target.max, 0, 1) };
  return null;
}
/** the parking bay, for the game to draw and to aim the parking camera */
export function bayInfo() { return BAY; }
/** the little guide over the controls while you pull in at a stop or back into a bay */
export function dockHud(g: Game): { text: string; k: number; ok: boolean } | null {
  const h = g.hero, k = g.phase?.kind;
  if (g.mode !== "play" || !k) return null;
  if (k === "drift") {
    if (DR.chain > 0.15) return { text: `Drifting x${DR.mult} · ${Math.floor(DR.chain * 10) / 10}s`, k: Math.min(1, (DR.chain % 1.2) / 1.2), ok: true };
    return { text: "Brake + steer at speed to slide", k: 0, ok: false };
  }
  if (k === "trap" && TR.on) {
    const d = Math.hypot(h.x - TR.x, h.z - TR.z); if (d > 140) return null;
    const kmh = Math.round(Math.hypot(h.vx, h.vz) * 3.6);
    return { text: kmh >= TR.need ? `${kmh} km/h · fast enough!` : `${kmh} / ${TR.need} km/h · floor it`, k: Math.min(1, kmh / TR.need), ok: kmh >= TR.need };
  }
  return null;
}
/** the stop the bus is docked at (for the camera) */
export function dockInfo() { return ST; }
