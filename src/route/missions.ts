// Route Rumble: the jobs. Each phase of a stage is one of thirteen kinds, set up in its district and played until its
// goal is met: drive a city route and stop at every glowing bus stop while the passengers climb aboard (some step off
// too), race the express line through its gates against the timetable, back the bus into a marked bay between parked
// cars, weave through rush-hour traffic for near misses, wreck the road pirates' cars, run down a pirate's getaway car,
// blow up an armored convoy, keep the pirates off the bus terminal, pick up the suitcases that fell off the airport
// shuttle, shoot pirate drones and choppers out of the sky, blow the hijacked sky train off its rails, pick up the
// passengers of broken-down buses and bring them to the central station — and last, the pirate boss's war machine.
// Lieutenants (named heavies) join many jobs and must be taken down too. Nothing ever fails the stage: a missed stop
// or a breached terminal only costs time.
import { CAR_INFO, type CarKind } from "./models";
import { RW, roadX, HALF, RAIL_Y, S as BLOCK, N } from "./city";
import { freeCar, nextNode, paintCar, roadSpot, spawnCar } from "./drive";
import { addWarn, explode, hostile, spawnAir } from "./combat";
import { alight, boardStop, unboardStop, waitPed, waitingAt } from "./peds";
import { angDiff, clamp } from "./rng";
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
let stopSeq = 1;

// ---------------------------------------------------------------- the road pirates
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
  g.ev({ k: "warn", text: `Pirate lieutenant ${p.target} is here!` }); sfx("warn");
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
/** a spot in the curb lane, mid-block, pointing along the road: {x, z, yaw, nx, nz} with (nx, nz) toward the curb */
const CS = { x: 0, z: 0, yaw: 0, nx: 0, nz: 0 };
function curbSpot(g: Game, cx: number, cz: number, spread: number, minD: number, maxD: number, off = 5.2, clear = 20) {
  const h = g.hero;
  for (let t = 0; t < 14; t++) {
    const s = roadSpot(g, cx, cz, spread, h.x, h.z, minD, maxD); if (!s) continue;
    const [i, j] = g.city.nearNode(s.x, s.z), nx = roadX(i), nz = roadX(j), vert = Math.abs(s.x - nx) < RW + 0.1;
    const side = Math.sign((vert ? s.x - nx : s.z - nz) || 1);
    CS.x = vert ? nx + side * off : s.x; CS.z = vert ? s.z : nz + side * off;
    if (Math.abs((vert ? CS.z - nz : CS.x - nx)) < clear || Math.abs(CS.x) > HALF - 4 || Math.abs(CS.z) > HALF - 4) continue;
    CS.yaw = vert ? (side > 0 ? Math.PI : 0) : side > 0 ? Math.PI / 2 : -Math.PI / 2;
    CS.nx = vert ? side : 0; CS.nz = vert ? 0 : side;
    return CS;
  }
  return null;
}

// ---------------------------------------------------------------- bus stops
/** the next stop on the route: a bus shelter some way off (toward the district), a ring in the curb lane beside it and
 * a handful of passengers waiting */
function placeStop(g: Game) {
  const p = g.phase, d = g.city.districts[p.district], h = g.hero;
  let best = -1, bs = -Infinity;
  const props = g.city.props;
  for (let k = 0; k < props.length; k++) {
    const q = props[k]; if (q.kind !== "stop" || !q.alive) continue;
    const dh = Math.hypot(q.x - h.x, q.z - h.z); if (dh < 110 || dh > 340) continue;
    const s = -Math.abs(dh - 210) - Math.hypot(q.x - d.x, q.z - d.z) * 0.35 + Math.random() * 40;
    if (s > bs) { bs = s; best = k; }
  }
  ST.id = stopSeq++; ST.docked = false; ST.dockT = 0; ST.boarding = 0; ST.cine = false;
  let nx = 0, nz = 0;
  if (best >= 0) {
    const q = props[best], i = Math.round((q.x + HALF) / BLOCK), j = Math.round((q.z + HALF) / BLOCK), dx = q.x - roadX(clamp(i, 0, N)), dz = q.z - roadX(clamp(j, 0, N));
    const vert = Math.abs(Math.abs(dx) - 10.2) < 1.6;
    ST.sx = q.x; ST.sz = q.z;
    if (vert) { nx = Math.sign(dx); ST.x = roadX(clamp(i, 0, N)) + nx * 5.4; ST.z = q.z; }
    else { nz = Math.sign(dz); ST.x = q.x; ST.z = roadX(clamp(j, 0, N)) + nz * 5.4; }
  } else {
    const s = curbSpot(g, d.x, d.z, 200, 70, 240, 5.4); if (!s) { ST.on = false; return; }
    ST.x = s.x; ST.z = s.z; nx = s.nx; nz = s.nz; ST.sx = s.x + nx * 4.8; ST.sz = s.z + nz * 4.8;
  }
  ST.ring = newRing(g, "stop", ST.x, ST.z, 7, "#2a9aff", 0);
  ST.on = !!ST.ring;
  // the passengers: a few at first, more later, standing along the curb by the shelter, facing the road
  const n = Math.min(8, 2 + Math.floor(Math.random() * 3) + Math.floor(Math.min(g.stage, 200) / 60));
  const ax = -nz, az = nx;
  for (let k = 0; k < n; k++) {
    const along = (k - (n - 1) / 2) * 1.3 + (Math.random() - 0.5) * 0.5, out = 1.4 - Math.random() * 1.2;
    waitPed(g, ST.sx + ax * along - nx * out, ST.sz + az * along - nz * out, ST.x, ST.z, ST.id);
  }
}
/** docked in a stop's (or rescue's / station's) ring with the doors open: the passengers come aboard */
function dockUpdate(g: Game, dt: number, ring: Ring, onDone: () => void, dropAll: boolean) {
  const h = g.hero, inside = Math.hypot(h.x - ring.x, h.z - ring.z) < ring.r && Math.abs(h.speed) < 2.5;
  ring.t += dt;
  if (inside && !ST.docked) {
    ST.docked = true; ST.dockT = 0;
    g.heroCar.doorWant = 1; sfx("hiss"); sfx("door", { delay: 0.25 });
    // some passengers get off here (all of them at the station)
    const off = dropAll ? h.carry : Math.min(h.carry, Math.floor(Math.random() * 4));
    if (off > 0) { alight(g, Math.min(off, 8), ST.sx, ST.sz); h.carry -= off; }
    ST.boarding = boardStop(g, ST.id);
    if (!ST.cine && !g.cine && g.mode === "play") { ST.cine = true; g.stopCine(ST.sx, ST.sz); }
  }
  if (ST.docked) {
    ST.dockT += dt;
    if (!inside && (Math.abs(h.speed) > 3.5 || Math.hypot(h.x - ring.x, h.z - ring.z) > ring.r)) {
      ST.docked = false; g.heroCar.doorWant = 0; sfx("door");
      if (waitingAt(g, ST.id) > 0) { unboardStop(g, ST.id); if (warnT <= 0) { warnT = 4; g.ev({ k: "toast", text: "Wait for everyone to get on!", color: "#5ab8ff" }); } }
      return;
    }
    if (ST.dockT > 1.3 && waitingAt(g, ST.id) === 0) {
      ST.docked = false; g.heroCar.doorWant = 0; sfx("door"); sfx("bell", { delay: 0.35 });
      onDone();
    }
  }
}

// ---------------------------------------------------------------- the parking bay
function placeBay(g: Game) {
  const p = g.phase, d = g.city.districts[p.district], h = g.hero, L = CAR_INFO[g.ride.kind].L;
  const s = curbSpot(g, d.x, d.z, 180, 60, 220, 4.9, Math.max(20, L / 2 + 14)); if (!s) { BAY.on = false; return; }
  BAY.on = true; BAY.x = s.x; BAY.z = s.z; BAY.yaw = s.yaw; BAY.len = L + 6; BAY.hold = 0;
  newRing(g, "bay", s.x, s.z, 8, "#ffe04a", 0);
  // a car parked ahead and one behind: it's a real parallel park
  const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), gap = BAY.len / 2 + 3.2;
  const kinds: CarKind[] = ["sedan", "hatch", "suv", "taxi", "van"];
  const park = (k: number) => { const c = spawnCar(g, kinds[Math.floor(Math.random() * kinds.length)], "parked", s.x + fx * gap * k, s.z + fz * gap * k, s.yaw); if (c) { c.body.set(["#e8e8e8", "#c83a3a", "#3a6ac8", "#2a2a30", "#e8c83a"][Math.floor(Math.random() * 5)]); c.trim.set("#202428"); paintCar(g, c); c.mark = 3; c.speed = 0; c.top = 0; } return c; };
  BAY.a = park(1); BAY.b = park(-1);
  void h;
}
function bayFree(g: Game) {
  for (const c of [BAY.a, BAY.b]) if (c && c.on) c.mark = 0;
  BAY.a = BAY.b = null; BAY.on = false;
  const r = ringOf(g, "bay"); if (r) g.freeRing(r);
}

// ---------------------------------------------------------------- breakdown rescue
function placeRescue(g: Game) {
  const p = g.phase, d = g.city.districts[p.district];
  const s = curbSpot(g, d.x, d.z, 200, 80, 240, 5.4, 26); if (!s) return;
  const c = spawnCar(g, "bus", "parked", s.x, s.z, s.yaw); if (!c) return;
  c.body.set(g.cityDef.id === "harbor" || g.cityDef.id === "maplewood" ? "#d83a2a" : "#ffb02a"); c.trim.set("#202428"); paintCar(g, c);
  c.mark = 2; c.hp = c.max = 1e7; c.name = "Broken-down bus"; c.speed = 0; c.top = 0;
  RS.bus = c; RS.leg = 0; RS.aboard = 0;
  // pull up behind it; its passengers wave from the curb
  const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), L = CAR_INFO.bus.L;
  ST.id = stopSeq++; ST.docked = false; ST.dockT = 0; ST.cine = false;
  ST.x = s.x - fx * (L + 3); ST.z = s.z - fz * (L + 3); ST.sx = s.x + s.nx * 4.6; ST.sz = s.z + s.nz * 4.6;
  ST.ring = newRing(g, "rescue", ST.x, ST.z, 8, "#ff7a3a", 0); ST.on = !!ST.ring;
  const n = Math.min(7, 3 + Math.floor(Math.random() * 2) + Math.floor(Math.min(g.stage, 300) / 100));
  for (let k = 0; k < n; k++) { const along = (k - (n - 1) / 2) * 1.5; waitPed(g, s.x + s.nx * 4.4 + fx * along, s.z + s.nz * 4.4 + fz * along, s.x, s.z, ST.id, 1); }
}

// ---------------------------------------------------------------- set up a phase
export function setupPhase(g: Game) {
  const p = g.phase, d = g.city.districts[p.district], h = g.hero;
  g.gangGoalX = h.x; g.gangGoalZ = h.z; g.gangGoalHero = true;
  ltDead = false; rushI = 1; warnT = 0; nextGetT = 0; bumpT = 0; supportT = 35 + Math.random() * 30;
  ST.on = false; ST.ring = null; ST.docked = false; BAY.on = false; RS.bus = null; RS.leg = 0;
  g.heroCar.doorWant = 0;
  g.train.reset(p.kind === "train", p.hp, Math.min(8, Math.max(4, p.goal + 1)), h.x, h.z);
  switch (p.kind) {
    case "route": placeStop(g); break;
    case "park": placeBay(g); break;
    case "rescue": placeRescue(g); break;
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
    case "express": placeCheck(g); g.timer = p.time; break;
    case "terminal": {
      const t = g.city.depot, r = newRing(g, "depot", t.rx, t.rz, 12, "#ffb02a", 0);
      if (r) { g.vault = r; g.vaultHp = g.vaultMax = p.hp; }
      g.gangGoalX = t.rx; g.gangGoalZ = t.rz; g.gangGoalHero = false;
      break;
    }
    case "luggage": for (let q = 0; q < 8; q++) placeBag(g); break;
  }
  // a few pirate cars are already out
  const quiet = p.kind === "park" || p.kind === "rush" || p.kind === "express";
  const start = quiet ? (g.stage > 2 ? 1 : 0) : p.kind === "boss" || p.kind === "route" || p.kind === "rescue" ? 1 : Math.min(4, Math.ceil(p.gang * 0.4));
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
function placeBag(g: Game) {
  const p = g.phase, d = g.city.districts[p.district], h = g.hero;
  const s = roadSpot(g, d.x, d.z, 200, h.x, h.z, 25, 260); if (!s) return;
  g.addPick("bag", s.x, s.z, 0);
}

// ---------------------------------------------------------------- each frame
export function updatePhase(g: Game, dt: number) {
  const p = g.phase, h = g.hero, play = g.mode === "play";
  if (g.mode === "attract") { attract(g, dt); return; }
  if (!play) return;
  warnT -= dt; bumpT -= dt;
  if (p.kind !== "terminal") { g.gangGoalX = h.x; g.gangGoalZ = h.z; }
  // pirate cars keep coming
  const share = p.kind === "pirates" || p.kind === "terminal" ? 1 : p.kind === "park" ? (g.stage > 2 ? 0.12 : 0) : p.kind === "rush" || p.kind === "express" ? 0.25 : p.kind === "boss" || p.kind === "drones" || p.kind === "train" ? 0.3 : p.kind === "route" || p.kind === "rescue" ? 0.4 : 0.65;
  const want = share <= 0 ? 0 : Math.max(1, Math.round(p.gang * share * (g.stage === 1 ? 0.7 : 1)));
  g.gangT -= dt;
  if (g.gangT <= 0) { g.gangT = p.every * (p.kind === "terminal" ? 0.7 : 1); if (gangCount(g) < want) spawnGang(g); }
  // pirate cars that fell far behind come round again
  for (const c of g.cars) if (c.on && c.role === "gang" && c.wreck <= 0 && Math.hypot(c.x - h.x, c.z - h.z) > 250) freeCar(g, c);
  // later stages: pirate drones join in now and then
  if (p.kind !== "drones" && p.kind !== "boss" && p.kind !== "park" && g.plan.k > 0.08) { supportT -= dt; if (supportT <= 0) { supportT = 45 + Math.random() * 30; let n = 0; for (const a of g.air) if (a.on && !a.cop) n++; if (n < 1 + Math.floor(g.plan.k * 2)) spawnAir(g, Math.random() < 0.25 + g.plan.k * 0.2 ? "chopper" : "drone", h.x + (Math.random() - 0.5) * 200, h.z + (Math.random() - 0.5) * 200); } }
  // lieutenant
  if (p.lieutenant && !g.ltSpawned && g.prog >= 0.4) spawnLt(g);
  let main = false;
  switch (p.kind) {
    case "route": {
      if (!ST.on || !ST.ring || !ST.ring.on) { if (g.count < p.goal) placeStop(g); break; }
      dockUpdate(g, dt, ST.ring, () => {
        g.count++;
        const pay = Math.round((40 + Math.min(g.stage, 400) * 0.3) * (1 + g.up("luck") * 0.1));
        g.addCoins(pay); g.popAt(ST.x, 4, ST.z, g.count < p.goal ? `Stop ${g.count} done +${pay}` : `Last stop! +${pay}`, "#5ab8ff", true);
        if (g.count < p.goal) g.ev({ k: "toast", text: `Next stop: ${p.goal - g.count} to go`, color: "#5ab8ff" });
        if (ST.ring) g.freeRing(ST.ring); ST.on = false; ST.ring = null;
      }, false);
      g.prog = (g.count + (ST.docked ? 0.5 : 0)) / p.goal; main = g.count >= p.goal;
      break;
    }
    case "park": {
      if (!BAY.on) { if (g.count < p.goal) placeBay(g); break; }
      const dx = h.x - BAY.x, dz = h.z - BAY.z, fx = Math.sin(BAY.yaw), fz = Math.cos(BAY.yaw);
      const along = dx * fx + dz * fz, lat = dx * fz - dz * fx, ang = Math.min(Math.abs(angDiff(h.yaw, BAY.yaw)), Math.abs(angDiff(h.yaw, BAY.yaw + Math.PI)));
      const tol = g.bot ? 2.4 : 1;
      const ok = Math.abs(lat) < 1.5 * tol && Math.abs(along) < 2.8 * tol && ang < 0.22 * tol && Math.abs(h.speed) < 1.2;
      if (ok) { BAY.hold += dt; if (Math.floor(BAY.hold * 4) !== Math.floor((BAY.hold - dt) * 4)) sfx("beep", { rate: 1 + BAY.hold }); } else BAY.hold = Math.max(0, BAY.hold - dt * 2);
      if (BAY.hold >= 1.1) {
        const q = Math.max(0, 1 - (Math.abs(lat) / 1.5 + Math.abs(along) / 2.8 + ang / 0.22) / 3);
        g.count++;
        const pay = Math.round((70 + Math.min(g.stage, 400) * 0.5) * (0.6 + q * 0.8) * (1 + g.up("luck") * 0.1));
        g.addCoins(pay); g.popAt(BAY.x, 4, BAY.z, `${q > 0.66 ? "Perfect parking!" : q > 0.33 ? "Nice parking!" : "Parked!"} +${pay}`, "#ffe04a", true);
        sfx("deliver"); g.heroCar.doorWant = 1; window.setTimeout(() => { g.heroCar.doorWant = 0; }, 900);
        bayFree(g);
      }
      g.prog = (g.count + Math.min(1, BAY.hold / 1.1) * 0.9) / p.goal; main = g.count >= p.goal;
      break;
    }
    case "rush": {
      // the run goes from district to district: reach one and the next lights up across town
      const d = g.city.districts[(p.district + rushI) % g.city.districts.length];
      if (Math.hypot(h.x - d.x, h.z - d.z) < 36) { rushI += 1 + Math.floor(Math.random() * 2); const pay = Math.round(20 + Math.min(g.stage, 400) * 0.1); g.addCoins(pay); g.count += 2; g.popAt(h.x, 4, h.z, `Checkpoint +2 · +${pay} coins`, "#7af0ff"); sfx("checkpoint"); }
      g.prog = g.count / p.goal; main = g.count >= p.goal; break;
    }
    case "pirates": g.prog = g.count / p.goal; main = g.count >= p.goal; break;
    case "rescue": {
      if (!RS.bus || !RS.bus.on) { if (RS.leg === 0) placeRescue(g); if (!RS.bus) break; }
      const b = RS.bus;
      // the broken bus smokes from its engine
      RS.smokeT -= dt;
      if (RS.leg === 0 && RS.smokeT <= 0 && b.on) { RS.smokeT = 0.12; g.smoke.spawn(b.x - Math.sin(b.yaw) * 5.4, 3.2, b.z - Math.cos(b.yaw) * 5.4, (Math.random() - 0.5), 2.5, (Math.random() - 0.5), 1.6, 1.3, 3.4, 0x3a3a40, 0.45); }
      if (RS.leg === 0 && ST.ring && ST.ring.on) {
        dockUpdate(g, dt, ST.ring, () => {
          g.freeRing(ST.ring!); ST.ring = null; b.mark = 0; RS.leg = 1;
          const st = g.city.garage; ST.id = stopSeq++; ST.sx = st.x; ST.sz = st.z + 7; ST.cine = false;
          ST.ring = newRing(g, "station", st.rx, st.rz, 9, "#ffd23a", 0);
          g.ev({ k: "toast", text: "All aboard! Take them to Central Station", color: "#ffd23a" }); sfx("bell");
        }, false);
      } else if (RS.leg === 1 && ST.ring && ST.ring.on) {
        dockUpdate(g, dt, ST.ring, () => {
          g.count++;
          const pay = Math.round((110 + Math.min(g.stage, 400) * 0.6) * (1 + g.up("luck") * 0.1));
          g.addCoins(pay); g.popAt(ST.ring!.x, 4, ST.ring!.z, `Rescued! +${pay}`, "#ffd23a", true); sfx("deliver");
          g.freeRing(ST.ring!); ST.ring = null; RS.leg = 0; RS.bus = null;
          if (g.count < p.goal) g.ev({ k: "toast", text: `Another bus broke down: ${p.goal - g.count} to go`, color: "#ff9a5a" });
        }, true);
      }
      g.prog = (g.count + (RS.leg === 1 ? 0.5 : 0)) / p.goal; main = g.count >= p.goal;
      break;
    }
    case "chase": {
      const c = g.target;
      // the crew splits up: one getaway car after another
      if (!c || !c.on || c.wreck > 0) {
        g.prog = g.count / p.goal; main = g.count >= p.goal;
        if (!main && (nextGetT -= dt) <= 0) {
          nextGetT = 1.2; const was = g.target;
          const s = roadSpot(g, h.x, h.z, 200, h.x, h.z, 90, 180);
          if (s) runner(g, s.x, s.z, s.yaw, g.count > 0 ? RIVAL[(p.seed + g.count * 7) % RIVAL.length] : p.target);
          if (g.target && g.target !== was) { nextGetT = 99; g.ev({ k: "radio", text: `${g.target.name} grabbed the fare box and is running! Go!` }); }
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
        if (s) { for (let q = 0; q < Math.min(6, p.goal - g.count); q++) { const x = s.x - Math.sin(s.yaw) * q * 13, z = s.z - Math.cos(s.yaw) * q * 13, c = spawnCar(g, "cash", "convoy", x, z, s.yaw); if (!c) break; truck(g, c, -h.x, -h.z); const [i, j] = g.city.nearNode(x, z); nextNode(g, c, i, j); } g.ev({ k: "radio", text: "Another pirate convoy is rolling!" }); }
      }
      break;
    }
    case "express": {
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
      if (g.vault) {
        let pressing = 0;
        for (const c of g.cars) if (hostile(c) && c.role !== "cop" && Math.hypot(c.x - g.vault.x, c.z - g.vault.z) < 16) { pressing++; if (Math.random() < dt * 6) g.sparks.spawn(g.vault.x + (c.x - g.vault.x) * 0.5, 1.5, g.vault.z + (c.z - g.vault.z) * 0.5, (Math.random() - 0.5) * 6, 4, (Math.random() - 0.5) * 6, 0.4, 0.6, 0.1, 0xffc86a, 1, 18); }
        g.vaultHp -= pressing * dt * 11 * p.heat;
        if (pressing && warnT <= 0) { warnT = 7; g.ev({ k: "warn", text: "Pirates at the bus terminal!" }); sfx("alarm", { gain: 0.6 }); }
        if (g.vaultHp <= 0) { g.vaultHp = g.vaultMax * 0.6; g.extra -= p.goal * 0.15; g.ev({ k: "warn", text: "They broke into the terminal! Hold on!" }); sfx("alarm"); explode(g, g.vault.x, 1, g.vault.z, 6, 0, false, true); }
      }
      g.extra += dt; g.prog = clamp(g.extra / p.goal, 0, 1); main = g.extra >= p.goal;
      break;
    }
    case "luggage": {
      let n = 0; for (const pk of g.picks) if (pk.on && pk.kind === "bag") n++;
      if (n < 8 && g.count + n < p.goal) placeBag(g);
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
  else if (k === "park" && rel > 3 && BAY.on && Math.hypot(g.hero.x - BAY.x, g.hero.z - BAY.z) < 24) { bumpT = 1.2; g.popAt(g.hero.x, 4, g.hero.z, "Bump!", "#ffb02a"); }
}
export function onPhaseClear(g: Game) {
  for (const r of g.rings) g.freeRing(r);
  for (const p of g.picks) if (p.on && p.kind === "bag") g.freePick(p);
  for (const c of g.cars) if (c.on && c.mark && c.role === "parked") c.mark = 0;
  for (const p of g.peds) if (p.on && (p.state === 4 || p.state === 5)) { p.state = 1; p.st = 2; p.fx = p.x + 1; p.fz = p.z; p.speed = 2; }
  ST.on = false; ST.ring = null; ST.docked = false; BAY.on = false; RS.bus = null; g.heroCar.doorWant = 0;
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
    case "route": case "rescue": if (ST.ring && ST.ring.on) { GP.x = ST.ring.x; GP.z = ST.ring.z; return GP; } return null;
    case "park": if (BAY.on) { GP.x = BAY.x; GP.z = BAY.z; return GP; } return null;
    case "rush": { const d = g.city.districts[(p.district + rushI) % g.city.districts.length]; GP.x = d.x; GP.z = d.z; return GP; }
    case "pirates": { const c = nearestCar(g, "gang"); if (!c) { const d = g.city.districts[p.district]; GP.x = d.x; GP.z = d.z; } else { GP.x = c.x; GP.z = c.z; } return GP; }
    case "chase": if (g.target && g.target.on) { GP.x = g.target.x; GP.z = g.target.z; return GP; } return null;
    case "convoy": { const c = nearestCar(g, "convoy"); if (!c) return null; GP.x = c.x; GP.z = c.z; return GP; }
    case "express": { const r = ringOf(g, "check"); if (!r) return null; GP.x = r.x; GP.z = r.z; return GP; }
    case "terminal": if (g.vault) { GP.x = g.vault.x; GP.z = g.vault.z; return GP; } return null;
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
  if (k === "park" && BAY.on) {
    // drive onto the bay's line from one end and follow it in, then stop in the middle
    const fx = Math.sin(BAY.yaw), fz = Math.cos(BAY.yaw), dx = h.x - BAY.x, dz = h.z - BAY.z;
    const along = dx * fx + dz * fz, lat = dx * fz - dz * fx, d = Math.hypot(dx, dz), s = along < 0 ? 1 : -1;
    if (d > 48 || (Math.abs(lat) > 2.2 && Math.abs(along) < 14)) { const e = -s * 26; BG.x = BAY.x + fx * e; BG.z = BAY.z + fz * e; return BG; }
    const look = Math.max(4, Math.min(12, Math.abs(lat) * 2.5 + 4)), ta = s > 0 ? Math.min(along + look, 3) : Math.max(along - look, -3);
    BG.x = BAY.x + fx * ta; BG.z = BAY.z + fz * ta; BG.stop = true;
    return BG;
  }
  const gp = goalPoint(g);
  if (!gp) { const c = nearestCar(g, null); if (c) { BG.x = c.x; BG.z = c.z; } else { const d = g.city.districts[g.phase.district]; BG.x = d.x; BG.z = d.z; } return BG; }
  BG.x = gp.x; BG.z = gp.z;
  if (k === "route" || k === "rescue" || k === "park") BG.stop = true;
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
    case "route": return ST.docked ? `Boarding… ${waitingAt(g, ST.id)} to go · stop ${g.count + 1} of ${p.goal}` : `${g.count} / ${p.goal} stops`;
    case "park": return BAY.hold > 0 ? `Hold still… ${Math.round(Math.min(1, BAY.hold / 1.1) * 100)}% · bay ${g.count + 1} of ${p.goal}` : `${g.count} / ${p.goal} bays`;
    case "rush": return `${Math.min(g.count, p.goal)} / ${p.goal} close calls`;
    case "pirates": return `${Math.min(g.count, p.goal)} / ${p.goal} pirate cars`;
    case "rescue": return RS.leg === 1 ? `To Central Station · ${g.count} / ${p.goal} rescued` : ST.docked ? `Boarding… ${waitingAt(g, ST.id)} to go` : `${g.count} / ${p.goal} rescued`;
    case "chase": return g.target && g.target.on && g.target.wreck <= 0 ? `${g.target.name}: ${Math.round((g.target.hp / g.target.max) * 100)}% · thief ${g.count + 1} of ${p.goal}` : `${g.count} / ${p.goal} thieves wrecked`;
    case "convoy": return `${g.count} / ${p.goal} armored trucks`;
    case "express": return `${g.count} / ${p.goal} gates`;
    case "terminal": { const left = Math.max(0, p.goal - g.extra); return `Hold ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, "0")} · terminal ${Math.round((g.vaultHp / g.vaultMax) * 100)}%`; }
    case "luggage": return `${g.count} / ${p.goal} suitcases`;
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
  if (g.phase.kind === "terminal" && g.vault) return { name: "Bus terminal", hp: clamp(g.vaultHp / g.vaultMax, 0, 1) };
  return null;
}
/** the parking bay, for the game to draw and to aim the parking camera */
export function bayInfo() { return BAY; }
/** the little guide over the controls while you pull in at a stop or back into a bay */
export function dockHud(g: Game): { text: string; k: number; ok: boolean } | null {
  const h = g.hero, k = g.phase?.kind;
  if (g.mode !== "play" || !k) return null;
  if ((k === "route" || k === "rescue") && ST.on && ST.ring) {
    if (ST.docked) { const n = waitingAt(g, ST.id); return { text: n > 0 ? `Doors open · ${n} boarding` : "All aboard! Off you go", k: n > 0 ? Math.min(0.92, ST.dockT / 4) : 1, ok: n === 0 }; }
    if (Math.hypot(h.x - ST.x, h.z - ST.z) < 24) return { text: Math.hypot(h.x - ST.x, h.z - ST.z) > ST.ring.r ? "Pull into the glowing ring" : Math.abs(h.speed) > 2.5 ? "Brake to a stop" : "Stopping…", k: 0, ok: false };
    return null;
  }
  if (k === "park" && BAY.on && Math.hypot(h.x - BAY.x, h.z - BAY.z) < 26) {
    const dx = h.x - BAY.x, dz = h.z - BAY.z, fx = Math.sin(BAY.yaw), fz = Math.cos(BAY.yaw);
    const along = dx * fx + dz * fz, lat = dx * fz - dz * fx, ang = Math.min(Math.abs(angDiff(h.yaw, BAY.yaw)), Math.abs(angDiff(h.yaw, BAY.yaw + Math.PI)));
    const ahead = dx * Math.sin(h.yaw) + dz * Math.cos(h.yaw);
    const text = BAY.hold > 0 ? "Hold still…" : ang > 0.22 ? "Straighten up" : Math.abs(lat) > 1.5 ? "Line up with the bay" : Math.abs(along) > 2.8 ? (ahead > 0 ? "Back up a little" : "Pull forward a little") : Math.abs(h.speed) > 1.2 ? "Brake to a stop" : "Nice…";
    const q = Math.max(0, 1 - (Math.min(1, Math.abs(lat) / 4) + Math.min(1, Math.abs(along) / 8) + Math.min(1, ang / 0.8)) / 3);
    return { text, k: BAY.hold > 0 ? 0.6 + Math.min(1, BAY.hold / 1.1) * 0.4 : q * 0.6, ok: BAY.hold > 0 };
  }
  return null;
}
/** the stop the bus is docked at (for the camera) */
export function dockInfo() { return ST; }
