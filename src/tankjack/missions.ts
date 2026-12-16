// Tankjack City: the jobs. Each phase of a heist is one of thirteen kinds, set up in its district and played until its
// goal is met: steal the marked cars and drive them into your chop shop (Hot Wheels), wreck the rival crew's cars (Street
// War), run down a rival's getaway cars one after another (Payback Chase), blow up an armored convoy, race a stolen car
// through rings against the clock (Joyride), keep the rival crew off your garage, steal a tank from the army depot and
// flatten the rival hideouts (Tank Raid), grab cash bags before the rivals do, shoot police choppers and drones out of
// the sky, survive the whole city's heat, rob the armored train on the elevated loop, cause a wrecking spree — and
// last, the rival boss's war machine. Lieutenants (named heavies) join many jobs and must be taken down too. Nothing
// ever fails the stage: a lost car or a breached garage only costs time.
import { TANKS, type CarKind, type RaidKind } from "./models";
import { RW, roadX, HALF, RAIL_Y } from "./city";
import { freeCar, nextNode, paintCar, roadSpot, spawnCar } from "./drive";
import { addWarn, explode, hostile, spawnAir } from "./combat";
import { exitCar, nearestRide } from "./foot";
import { clamp } from "./rng";
import { RIVAL } from "./stages";
import { sfx } from "./sound";
import type { Air, Car, Raid, Ring } from "./types";
import type { Game } from "./game";

const GP = { x: 0, z: 0, y: 0 };
const BG = { x: 0, z: 0, stop: false, near: 0, enter: false };
let warnT = 0, supportT = 30, wanderT = 0, wanderI = 0, ltDead = false, nextGetT = 0, markT = 0, tankHint = 0;
const BOOST_KINDS: CarKind[] = ["racer", "muscle", "convert", "getaway", "suv", "pod", "pickup", "sedan", "taxi", "icecream", "van", "monster"];
const BOOST_PAINT = ["#ff2a5a", "#ffd23a", "#2ad8ff", "#7aff3a", "#ff7a1a", "#b06aff", "#f4f4f4", "#1a1c22"];

// ---------------------------------------------------------------- the rival crew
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
/** a rival car out on the roads (near a point, or out of sight around you) */
export function spawnGang(g: Game, nearX?: number, nearZ?: number, kind?: CarKind, role: Car["role"] = "gang") {
  const h = g.hero;
  const spot = nearX !== undefined && nearZ !== undefined ? roadSpot(g, nearX, nearZ, 40, h.x, h.z, 20, 260) : roadSpot(g, h.x, h.z, 170, h.x, h.z, 80, 175);
  if (!spot) return null;
  const k = kind ?? gangKind(g);
  const c = spawnCar(g, k, role, spot.x, spot.z, spot.yaw); if (!c) return null;
  dress(g, c, k, role);
  c.gx = g.gangGoalX; c.gz = g.gangGoalZ;
  const [i, j] = g.city.nearNode(spot.x, spot.z); nextNode(g, c, i, j);
  if (g.phase.kind === "cash" && role === "gang" && Math.random() < 0.4) c.carry = 1;
  return c;
}
/** a rival car on a given spot (the art scripts stage their shots with it) */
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
  g.ev({ k: "warn", text: `Lieutenant ${p.target} is here!` }); sfx("warn");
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

// ---------------------------------------------------------------- set up a phase
export function setupPhase(g: Game) {
  const p = g.phase, d = g.city.districts[p.district], h = g.hero;
  g.gangGoalX = h.x; g.gangGoalZ = h.z; g.gangGoalHero = true;
  g.minStars = p.stars; if (g.heat < p.stars) g.heat = p.stars;
  ltDead = false; warnT = 0; nextGetT = 0; markT = 0; tankHint = 0; supportT = 35 + Math.random() * 30;
  g.train.reset(p.kind === "rail", p.hp, Math.min(8, Math.max(4, p.goal + 1)), h.x, h.z);
  switch (p.kind) {
    case "boost": {
      newRing(g, "garage", g.city.garage.rx, g.city.garage.rz, 7, "#3aff8a", 0.5);
      for (let q = 0; q < 2; q++) placeMarked(g);
      break;
    }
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
    case "rings": placeCheck(g); g.timer = p.time; break;
    case "defend": {
      const gr = g.city.garage, r = newRing(g, "garage", gr.rx, gr.rz, 12, "#ffb02a", 0);
      if (r) { g.vault = r; g.vaultHp = g.vaultMax = p.hp; }
      g.gangGoalX = gr.rx; g.gangGoalZ = gr.rz; g.gangGoalHero = false;
      break;
    }
    case "tankraid": {
      const kinds: RaidKind[] = ["turret", "shack", "stash", "turret", "mast", "shack", "stash", "turret"];
      for (let q = 0; q < 6; q++) placeRaid(g, kinds[q % kinds.length], d.x, d.z, q);
      break;
    }
    case "cash": for (let q = 0; q < 8; q++) placeBag(g); break;
    case "boss": {
      // a tank is waiting for the showdown, if you're on foot or in something small
      if (g.foot || !g.ride.tank) { const s = roadSpot(g, h.x, h.z, 30, h.x, h.z, 8, 40); if (s) { const c = spawnCar(g, g.stage > 300 ? "heavy" : "tank", "parked", s.x, s.z, s.yaw); if (c) { c.body.set(g.plan.gangCity.gangB); c.trim.set("#2a3020"); paintCar(g, c); c.mark = 1; c.hp = c.max = 400; g.ev({ k: "toast", text: "A battle tank is parked nearby: take it!", color: "#3aff8a" }); } } }
      break;
    }
  }
  // a few rival cars are already out
  const start = p.kind === "rings" || p.kind === "heat" ? 1 : p.kind === "boss" || p.kind === "boost" ? 2 : Math.min(4, Math.ceil(p.gang * 0.4));
  for (let q = 0; q < start; q++) spawnGang(g);
}
function truck(g: Game, c: Car, gx: number, gz: number) {
  const p = g.phase;
  dress(g, c, "cash", "convoy"); c.hp = c.max = p.hp; c.top = 13 + Math.min(6, g.stage * 0.05); c.acc = 7; c.nav = "wander"; c.name = "Armored truck"; c.gun = 0;
  c.gx = gx; c.gz = gz;
}
function runner(g: Game, x: number, z: number, yaw: number, name: string) {
  const p = g.phase, c = spawnCar(g, "getaway", "target", x, z, yaw); if (!c) return;
  dress(g, c, "getaway", "target"); c.hp = c.max = p.hp; c.top = 34 + Math.min(10, g.plan.k * 8); c.acc = 15; c.nav = "flee"; c.name = name; c.gun = g.stage >= 4 ? 1 : 0;
  c.body.set(g.plan.gangCity.gangB); c.trim.set(g.plan.gangCity.gangA); paintCar(g, c);
  const [i, j] = g.city.nearNode(x, z); nextNode(g, c, i, j); g.target = c;
}
/** a car on the wanted list, parked somewhere in the district, with a marker over it */
function placeMarked(g: Game) {
  const p = g.phase, d = g.city.districts[p.district], h = g.hero;
  for (let t = 0; t < 8; t++) {
    const s = roadSpot(g, d.x, d.z, 190, h.x, h.z, 40, 260); if (!s) continue;
    // pulled over on the curb side
    const [i, j] = g.city.nearNode(s.x, s.z), nx = roadX(i), nz = roadX(j), vert = Math.abs(s.x - nx) < RW + 0.1;
    const x = vert ? nx + Math.sign(s.x - nx || 1) * 6.2 : s.x, z = vert ? s.z : nz + Math.sign(s.z - nz || 1) * 6.2;
    if (Math.abs((vert ? z : x) - (vert ? nz : nx)) < 14) continue;
    const kind = BOOST_KINDS[Math.floor(Math.random() * Math.min(BOOST_KINDS.length, 6 + g.stage))];
    const c = spawnCar(g, kind, "parked", x, z, s.yaw); if (!c) return;
    c.body.set(BOOST_PAINT[Math.floor(Math.random() * BOOST_PAINT.length)]); c.trim.set("#16181e"); paintCar(g, c);
    c.mark = 1; c.hp = c.max = 400; c.name = "Wanted car";
    return;
  }
}
function markedCount(g: Game) { let n = 0; for (const c of g.cars) if (c.on && c.mark && c.wreck <= 0) n++; return n + (!g.foot && g.rideMark ? 1 : 0); }
function placeCheck(g: Game) {
  const h = g.hero, fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
  const s = ringSpot(g, h.x + fx * 100, h.z + fz * 100, 90, 70, 170) ?? ringSpot(g, h.x, h.z, 200, 60, 200); if (!s) return;
  newRing(g, "check", s.x, s.z, 7, "#ffe04a", 0);
}
function placeRaid(g: Game, kind: RaidKind, cx: number, cz: number, q: number) {
  const h = g.hero;
  for (let t = 0; t < 12; t++) {
    const s = roadSpot(g, cx, cz, 170, h.x, h.z, 45, 320); if (!s) continue;
    const [i, j] = g.city.nearNode(s.x, s.z), nx = roadX(i), nz = roadX(j);
    const vert = Math.abs(s.x - nx) < RW + 0.1;
    // on the curb side of the road, away from junctions
    const off = kind === "shack" ? 4.4 : 5.6;
    const x = vert ? nx + Math.sign(s.x - nx || 1) * off : s.x, z = vert ? s.z : nz + Math.sign(s.z - nz || 1) * off;
    if (Math.abs((vert ? z : x) - (vert ? nz : nx)) < 14) continue;
    let clash = false; for (const o of g.raids) if (o.on && Math.hypot(o.x - x, o.z - z) < 14) clash = true; if (clash) continue;
    if (Math.hypot(x - g.city.depot.x, z - g.city.depot.z) < 60) continue;
    const r = g.raids.find((o) => !o.on); if (!r) return;
    const pool = g.raidP.get(kind)!; const slot = pool.take(); if (slot < 0) return;
    const mul = kind === "shack" ? 1.6 : kind === "mast" ? 1.3 : kind === "stash" ? 0.8 : 1;
    r.on = true; r.kind = kind; r.x = x; r.z = z; r.y = 0; r.slot = slot; r.hp = r.max = Math.round(g.phase.hp * mul); r.cd = 2 + q * 0.4; r.flash = 0; r.top = -1;
    r.ry = vert ? (x > nx ? -Math.PI / 2 : Math.PI / 2) : z > nz ? Math.PI : 0; r.aim = r.ry;
    const gc = g.plan.gangCity; pool.paint(slot, gc.gangA, gc.gangB);
    return;
  }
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
  warnT -= dt;
  if (p.kind !== "defend") { g.gangGoalX = h.x; g.gangGoalZ = h.z; }
  // rival cars keep coming
  const want = Math.max(1, Math.round(p.gang * (p.kind === "street" || p.kind === "defend" ? 1 : p.kind === "rings" || p.kind === "heat" ? 0.3 : p.kind === "boss" || p.kind === "air" || p.kind === "rail" ? 0.3 : p.kind === "boost" ? 0.45 : 0.65) * (g.stage === 1 ? 0.7 : 1)));
  g.gangT -= dt;
  if (g.gangT <= 0) { g.gangT = p.every * (p.kind === "defend" ? 0.7 : 1); if (gangCount(g) < want) spawnGang(g); }
  // rival cars that fell far behind come round again
  for (const c of g.cars) if (c.on && c.role === "gang" && c.wreck <= 0 && Math.hypot(c.x - h.x, c.z - h.z) > 250) freeCar(g, c);
  // later stages: rival drones join in now and then
  if (p.kind !== "air" && p.kind !== "boss" && g.plan.k > 0.08) { supportT -= dt; if (supportT <= 0) { supportT = 45 + Math.random() * 30; let n = 0; for (const a of g.air) if (a.on && !a.cop) n++; if (n < 1 + Math.floor(g.plan.k * 2)) spawnAir(g, Math.random() < 0.25 + g.plan.k * 0.2 ? "chopper" : "drone", h.x + (Math.random() - 0.5) * 200, h.z + (Math.random() - 0.5) * 200); } }
  // lieutenant
  if (p.lieutenant && !g.ltSpawned && g.prog >= 0.4) spawnLt(g);
  let main = false;
  switch (p.kind) {
    case "boost": {
      const ring = ringOf(g, "garage");
      if (ring) {
        ring.t += dt;
        const inside = Math.hypot(h.x - ring.x, h.z - ring.z) < ring.r && !g.foot && g.rideMark;
        if (inside && Math.abs(h.speed) < 9) { ring.hold += dt; if (Math.floor(ring.hold * 4) !== Math.floor((ring.hold - dt) * 4)) sfx("beep", { rate: 1 + ring.hold }); } else ring.hold = Math.max(0, ring.hold - dt * 2);
        if (ring.hold >= ring.need) {
          ring.hold = 0; g.count++;
          const pay = Math.round((120 + Math.min(g.stage, 400) * 0.8) * (g.ride.tank ? 2 : 1) * clamp(h.hp / h.max, 0.4, 1));
          g.addCoins(pay); g.popAt(ring.x, 3, ring.z, `Delivered +${pay}`, "#3aff8a", true); sfx("deliver");
          g.ev({ k: "toast", text: g.count < p.goal ? `${g.ride.name} delivered! ${p.goal - g.count} more on the list` : `${g.ride.name} delivered!`, color: "#3aff8a" });
          g.deliverRide();
        }
      }
      markT -= dt;
      if (markT <= 0) { markT = 1; if (g.count + markedCount(g) < p.goal + 1 && markedCount(g) < 2) placeMarked(g); }
      // marked cars left far behind are moved closer
      for (const c of g.cars) if (c.on && c.mark && c.role === "parked" && Math.hypot(c.x - h.x, c.z - h.z) > 330) { freeCar(g, c); }
      g.prog = g.count / p.goal; main = g.count >= p.goal;
      break;
    }
    case "street": case "smash": g.prog = g.count / p.goal; main = g.count >= p.goal; break;
    case "chase": {
      const c = g.target;
      // the crew splits up: one getaway car after another
      if (!c || !c.on || c.wreck > 0) {
        g.prog = g.count / p.goal; main = g.count >= p.goal;
        if (!main && (nextGetT -= dt) <= 0) {
          nextGetT = 1.2; const was = g.target;
          const s = roadSpot(g, h.x, h.z, 200, h.x, h.z, 90, 180);
          if (s) runner(g, s.x, s.z, s.yaw, g.count > 0 ? RIVAL[(p.seed + g.count * 7) % RIVAL.length] : p.target);
          if (g.target && g.target !== was) { nextGetT = 99; g.ev({ k: "radio", text: `${g.target.name} is running in a ${g.plan.gangCity.gang} getaway car. Go!` }); }
        }
        break;
      }
      g.prog = (g.count + 1 - c.hp / c.max) / p.goal;
      const d = Math.hypot(c.x - h.x, c.z - h.z);
      if (d > 300 && warnT <= 0) { warnT = 9; g.ev({ k: "warn", text: g.foot ? `${c.name} is getting away! Grab a car!` : `${c.name} is getting away! Nitro!` }); sfx("warn"); }
      if (d > 430) { const s = roadSpot(g, h.x, h.z, 260, h.x, h.z, 160, 240); if (s) { c.x = s.x; c.z = s.z; c.yaw = s.yaw; c.kvx = c.kvz = 0; const [i, j] = g.city.nearNode(s.x, s.z); c.ni = i; c.nj = j; nextNode(g, c, i, j); } }
      // now and then the driver loses it on a corner: your chance to close in
      if (d < 110 && c.stun <= 0 && Math.random() < dt / 22) { c.stun = 1.5; c.speed *= 0.4; c.spin = 30; g.ev({ k: "toast", text: `${c.name} spun out! Close in!`, color: "#ffe04a" }); }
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
        if (s) { for (let q = 0; q < Math.min(6, p.goal - g.count); q++) { const x = s.x - Math.sin(s.yaw) * q * 13, z = s.z - Math.cos(s.yaw) * q * 13, c = spawnCar(g, "cash", "convoy", x, z, s.yaw); if (!c) break; truck(g, c, -h.x, -h.z); const [i, j] = g.city.nearNode(x, z); nextNode(g, c, i, j); } g.ev({ k: "radio", text: "Another armored convoy is rolling!" }); }
      }
      break;
    }
    case "rings": {
      for (const r of g.rings) {
        if (!r.on || r.kind !== "check") continue;
        r.t += dt;
        if (Math.hypot(h.x - r.x, h.z - r.z) < r.r && h.y < 3) {
          if (g.foot) { if (warnT <= 0) { warnT = 4; g.ev({ k: "toast", text: "Rings only count in a car: steal one!", color: "#ffe04a" }); } continue; }
          const add = Math.max(6, 11 - Math.min(1.6, g.plan.k) * 3);
          g.count++; g.timer += add; sfx("checkpoint"); g.popAt(r.x, 3, r.z, `+${Math.round(add)}s`, "#ffe04a", true); g.addCoins(Math.round(10 + Math.min(g.stage, 300) / 6)); g.freeRing(r);
          if (g.count < p.goal) placeCheck(g);
        }
      }
      if (!ringOf(g, "check") && g.count < p.goal) placeCheck(g);
      g.timer -= dt;
      if (g.timer <= 0) { g.count = Math.max(0, g.count - 3); g.timer = p.time * 0.6; g.ev({ k: "warn", text: "Too slow! The joyride slipped back 3 rings" }); sfx("fail"); }
      else if (g.timer < 6 && Math.floor(g.timer) !== Math.floor(g.timer + dt)) sfx("tick");
      g.prog = g.count / p.goal; main = g.count >= p.goal;
      break;
    }
    case "defend": {
      if (g.vault) {
        let pressing = 0;
        for (const c of g.cars) if (hostile(c) && c.role !== "cop" && Math.hypot(c.x - g.vault.x, c.z - g.vault.z) < 14) { pressing++; if (Math.random() < dt * 6) g.sparks.spawn(g.vault.x + (c.x - g.vault.x) * 0.5, 1.5, g.vault.z + (c.z - g.vault.z) * 0.5, (Math.random() - 0.5) * 6, 4, (Math.random() - 0.5) * 6, 0.4, 0.6, 0.1, 0xffc86a, 1, 18); }
        g.vaultHp -= pressing * dt * 16 * p.heat;
        if (pressing && warnT <= 0) { warnT = 7; g.ev({ k: "warn", text: "Rival cars at your garage!" }); sfx("alarm", { gain: 0.6 }); }
        if (g.vaultHp <= 0) { g.vaultHp = g.vaultMax * 0.6; g.extra -= p.goal * 0.15; g.ev({ k: "warn", text: "They broke into the garage! Hold on!" }); sfx("alarm"); explode(g, g.vault.x, 1, g.vault.z, 6, 0, false, true); }
      }
      g.extra += dt; g.prog = clamp(g.extra / p.goal, 0, 1); main = g.extra >= p.goal;
      break;
    }
    case "tankraid": {
      // the hideouts are solid
      for (const r of g.raids) if (r.on) { const rr = r.kind === "shack" ? 5.2 : 3.2, dx = h.x - r.x, dz = h.z - r.z, d = Math.hypot(dx, dz); if (d < rr && d > 0.01) { h.x = r.x + (dx / d) * rr; h.z = r.z + (dz / d) * rr; const vn = (h.vx * dx + h.vz * dz) / d; if (vn < 0) { h.vx -= (dx / d) * vn * 1.3; h.vz -= (dz / d) * vn * 1.3; } } }
      if ((g.foot || !g.ride.tank) && (tankHint -= dt) <= 0) { tankHint = 30; g.ev({ k: "radio", text: "Get to the army depot and steal a tank!" }); }
      g.prog = g.count / p.goal; main = g.count >= p.goal;
      let alive = 0; for (const r of g.raids) if (r.on) alive++;
      if (alive < 4 && !main) { const d = g.city.districts[p.district]; placeRaid(g, Math.random() < 0.5 ? "turret" : Math.random() < 0.5 ? "stash" : "shack", d.x, d.z, alive); }
      break;
    }
    case "cash": {
      let n = 0; for (const pk of g.picks) if (pk.on && pk.kind === "bag") n++;
      if (n < 8 && g.count + n < p.goal) placeBag(g);
      g.prog = g.count / p.goal; main = g.count >= p.goal;
      break;
    }
    case "air": {
      let alive = 0; for (const a of g.air) if (a.on && a.dead <= 0 && a.cop) alive++;
      g.airT -= dt;
      if (g.airT <= 0 && alive < Math.min(p.air, p.goal - g.count)) { g.airT = 3.5; const ang = Math.random() * 6.28; spawnAir(g, Math.random() < 0.35 + g.plan.k * 0.2 ? "chopper" : "drone", h.x + Math.cos(ang) * 120, h.z + Math.sin(ang) * 120, true); }
      g.prog = g.count / p.goal; main = g.count >= p.goal;
      break;
    }
    case "heat": {
      g.extra += dt; g.timer = Math.max(0, p.goal - g.extra);
      g.prog = clamp(g.extra / p.goal, 0, 1); main = g.extra >= p.goal;
      if (main) { g.minStars = 0; }
      break;
    }
    case "rail": g.prog = g.count / p.goal; main = g.count >= p.goal; break;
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
  if (c.role === "gang" && k === "street") g.count++;
  if (c.role === "gang" && k === "tankraid" && !g.foot && g.ride.tank) g.count++;
  if (c.role === "target" && k === "chase") {
    g.count++; nextGetT = 2.6;
    g.ev({ k: "toast", text: g.count < g.phase.goal ? `${c.name} wrecked! ${g.phase.goal - g.count} more in the crew` : `${c.name} wrecked!`, color: "#3aff8a" });
  }
  if (c.role === "convoy" && k === "convoy") { g.count++; for (let q = 0; q < 4; q++) g.addPick("cash", c.x, c.z, 25, null, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, 9); }
  if (k === "smash") g.havoc(c.role === "cop" ? 12 : 8, "");
}
export function onAirDown(g: Game, a: Air) { if (g.mode === "play" && g.phase.kind === "air" && a.cop) g.count++; if (g.mode === "play" && g.phase.kind === "smash") g.havoc(20, ""); }
export function onRaidDown(g: Game, r: Raid) {
  if (g.mode !== "play") return;
  if (g.phase.kind === "tankraid") g.count += 2;
  if (r.kind === "stash") for (let q = 0; q < 5; q++) g.addPick("cash", r.x, r.z, 25, null, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, 10);
}
/** a cash bag picked up */
export function onBag(g: Game) { if (g.mode === "play" && g.phase.kind === "cash") g.count++; }
export function onWagon(g: Game) { if (g.mode === "play" && g.phase.kind === "rail") g.count++; }
export function onHavoc(g: Game, n: number) { if (g.mode === "play" && g.phase.kind === "smash") g.count += n; }
export function onPhaseClear(g: Game) {
  for (const r of g.rings) g.freeRing(r);
  for (const p of g.picks) if (p.on && p.kind === "bag") g.freePick(p);
  for (const c of g.cars) if (c.on && c.mark && c.role === "parked") c.mark = 0;
  g.train.reset(false, 1, 6, g.hero.x, g.hero.z);
}

// ---------------------------------------------------------------- where to go
function nearestCar(g: Game, role: Car["role"] | null): Car | null {
  const h = g.hero; let best = Infinity, b: Car | null = null;
  for (const c of g.cars) { if (!hostile(c) || (role && c.role !== role)) continue; const d = Math.hypot(c.x - h.x, c.z - h.z); if (d < best) { best = d; b = c; } }
  return b;
}
function nearestMarked(g: Game): Car | null {
  const h = g.hero; let best = Infinity, b: Car | null = null;
  for (const c of g.cars) if (c.on && c.mark && c.wreck <= 0 && c.role === "parked") { const d = Math.hypot(c.x - h.x, c.z - h.z); if (d < best) { best = d; b = c; } }
  return b;
}
function nearestTank(g: Game): Car | null {
  const h = g.hero; let best = Infinity, b: Car | null = null;
  for (const c of g.cars) if (c.on && c.wreck <= 0 && TANKS.has(c.kind) && c.role === "parked") { const d = Math.hypot(c.x - h.x, c.z - h.z); if (d < best) { best = d; b = c; } }
  return b;
}
/** the job's goal: the beacon, the guide arrow and the radar's green dot */
export function goalPoint(g: Game): { x: number; z: number; y: number } | null {
  if (g.mode === "attract" || !g.phase) return null;
  const p = g.phase, h = g.hero;
  GP.y = 0;
  if (g.lt && g.lt.on && g.lt.wreck <= 0 && (g.prog >= 0.9 || p.kind === "street")) { GP.x = g.lt.x; GP.z = g.lt.z; return GP; }
  switch (p.kind) {
    case "boost": {
      if (!g.foot && g.rideMark) { const r = ringOf(g, "garage"); if (r) { GP.x = r.x; GP.z = r.z; return GP; } }
      const c = nearestMarked(g); if (c) { GP.x = c.x; GP.z = c.z; return GP; } return null;
    }
    case "street": case "smash": case "heat": { const c = nearestCar(g, p.kind === "street" ? "gang" : null); if (!c) { const d = g.city.districts[p.district]; GP.x = d.x; GP.z = d.z; } else { GP.x = c.x; GP.z = c.z; } return GP; }
    case "chase": if (g.target && g.target.on) { GP.x = g.target.x; GP.z = g.target.z; return GP; } return null;
    case "convoy": { const c = nearestCar(g, "convoy"); if (!c) return null; GP.x = c.x; GP.z = c.z; return GP; }
    case "rings": { const r = ringOf(g, "check"); if (!r) return null; GP.x = r.x; GP.z = r.z; return GP; }
    case "defend": if (g.vault) { GP.x = g.vault.x; GP.z = g.vault.z; return GP; } return null;
    case "tankraid": {
      if (g.foot || !g.ride.tank) { const t = nearestTank(g); if (t && Math.hypot(t.x - g.city.depot.x, t.z - g.city.depot.z) < 80 || t && Math.hypot(t.x - h.x, t.z - h.z) < 60) { GP.x = t.x; GP.z = t.z; return GP; } GP.x = g.city.depot.x; GP.z = g.city.depot.z; return GP; }
      let best = Infinity, f = false; for (const r of g.raids) if (r.on) { const d = Math.hypot(r.x - h.x, r.z - h.z); if (d < best) { best = d; GP.x = r.x; GP.z = r.z; f = true; } } return f ? GP : null;
    }
    case "cash": { let best = Infinity, f = false; for (const pk of g.picks) if (pk.on && pk.kind === "bag") { const d = Math.hypot(pk.x - h.x, pk.z - h.z); if (d < best) { best = d; GP.x = pk.x; GP.z = pk.z; f = true; } } if (!f) { const c = g.cars.find((q) => q.on && q.carry && q.wreck <= 0); if (c) { GP.x = c.x; GP.z = c.z; f = true; } } return f ? GP : null; }
    case "air": { let best = Infinity, f = false; for (const a of g.air) if (a.on && a.dead <= 0) { const d = Math.hypot(a.x - h.x, a.z - h.z); if (d < best) { best = d; GP.x = a.x; GP.z = a.z; GP.y = a.y - 9; f = true; } } return f ? GP : null; }
    case "rail": { let best = Infinity, f = false; for (const w of g.train.wagons) if (w.alive && g.train.armored) { const d = Math.hypot(w.x - h.x, w.z - h.z); if (d < best) { best = d; GP.x = w.x; GP.z = w.z; GP.y = RAIL_Y - 2; f = true; } } return f ? GP : null; }
    case "boss": if (g.boss.on) { GP.x = g.boss.x; GP.z = g.boss.z; GP.y = g.boss.air ? g.boss.y - 6 : 2; return GP; } return null;
  }
  return null;
}
/** where the autopilot should go (whether to stop there, or to hop into a car there) — and it decides when to hop out */
export function botGoal(g: Game) {
  const h = g.hero;
  BG.stop = false; BG.near = 0; BG.enter = false;
  if (g.mode === "attract" || !g.phase) {
    if (g.foot) { const c = nearestRide(g, 60, true); if (c) { BG.x = c.x; BG.z = c.z; BG.enter = true; return BG; } }
    const d = g.city.districts[wanderI % g.city.districts.length]; BG.x = d.x; BG.z = d.z; return BG;
  }
  const k = g.phase.kind;
  // on foot: get the right ride first
  if (g.foot) {
    // the ride the job needs if it's close; else any car to get there faster (not a police car: that's more heat)
    if (k === "tankraid" || k === "boss") { const t = nearestTank(g); if (t && (k === "boss" || Math.hypot(t.x - h.x, t.z - h.z) < 50)) { BG.x = t.x; BG.z = t.z; BG.enter = true; return BG; } }
    if (k === "boost") { const c = nearestMarked(g); if (c && Math.hypot(c.x - h.x, c.z - h.z) < 50) { BG.x = c.x; BG.z = c.z; BG.enter = true; return BG; } }
    const c = nearestRide(g, 70, true); if (c) { BG.x = c.x; BG.z = c.z; BG.enter = true; return BG; }
    if (k === "tankraid" || k === "boss") { const t = nearestTank(g); if (t) { BG.x = t.x; BG.z = t.z; BG.enter = true; return BG; } }
    if (k === "boost") { const c2 = nearestMarked(g); if (c2) { BG.x = c2.x; BG.z = c2.z; BG.enter = true; return BG; } }
  } else if (g.mode === "play") {
    // in the wrong ride: hop out next to the right one
    if (k === "boost" && !g.rideMark) { const c = nearestMarked(g); if (c) { BG.x = c.x; BG.z = c.z; BG.stop = true; if (Math.hypot(c.x - h.x, c.z - h.z) < 9 && Math.abs(h.speed) < 3) exitCar(g); return BG; } }
    if ((k === "tankraid" || k === "boss") && !g.ride.tank) { const t = nearestTank(g); if (t && (k === "boss" || Math.hypot(t.x - h.x, t.z - h.z) < 260)) { BG.x = t.x; BG.z = t.z; BG.stop = true; if (Math.hypot(t.x - h.x, t.z - h.z) < 10 && Math.abs(h.speed) < 3) exitCar(g); return BG; } }
  }
  // too hot: a fresh coat at the paint shop loses the police (not in jobs that keep the heat on)
  if (!g.foot && g.mode === "play" && g.heat >= 4 && g.heat > g.minStars + 1 && k !== "boss" && k !== "heat" && !(k === "boost" && g.rideMark)) {
    const ps = g.city.paintShop; if (Math.hypot(ps.rx - h.x, ps.rz - h.z) < 300) { BG.x = ps.rx; BG.z = ps.rz; BG.stop = true; return BG; }
  }
  if (k === "defend" && g.vault) {
    let best = 40, c: Car | null = null; for (const q of g.cars) if (hostile(q)) { const d = Math.hypot(q.x - g.vault.x, q.z - g.vault.z); if (d < best) { best = d; c = q; } }
    if (c) { BG.x = c.x; BG.z = c.z; } else { BG.x = g.vault.x + 14; BG.z = g.vault.z; BG.near = 10; }
    return BG;
  }
  const gp = goalPoint(g);
  if (!gp) { const c = nearestCar(g, null); if (c) { BG.x = c.x; BG.z = c.z; } else { const d = g.city.districts[g.phase.district]; BG.x = d.x; BG.z = d.z; } return BG; }
  BG.x = gp.x; BG.z = gp.z;
  if (k === "boost" && g.rideMark) BG.stop = true;
  if (k === "tankraid" || k === "boss") BG.near = 26;
  if (k === "air") { const a = Math.atan2(h.x - gp.x, h.z - gp.z) + 0.6; BG.x = gp.x + Math.sin(a) * 30; BG.z = gp.z + Math.cos(a) * 30; }
  if (k === "rail") {
    // drive the outer road under the train
    const ax = Math.abs(gp.x) > Math.abs(gp.z); BG.x = ax ? Math.sign(gp.x) * HALF : gp.x; BG.z = ax ? gp.z : Math.sign(gp.z) * HALF; BG.near = 18;
  }
  if (k === "street" || k === "smash" || k === "heat") { const c = nearestCar(g, null); if (c) { BG.x = c.x; BG.z = c.z; } }
  return BG;
}
export function progText(g: Game): string {
  const p = g.phase;
  if (g.lt && g.lt.on && g.lt.wreck <= 0 && g.prog >= 0.9) return `Take down ${g.lt.name}!`;
  switch (p.kind) {
    case "boost": return `${g.count} / ${p.goal} cars delivered${!g.foot && g.rideMark ? " · to the chop shop!" : ""}`;
    case "street": return `${Math.min(g.count, p.goal)} / ${p.goal} rival cars`;
    case "chase": return g.target && g.target.on && g.target.wreck <= 0 ? `${g.target.name}: ${Math.round((g.target.hp / g.target.max) * 100)}% · runner ${g.count + 1} of ${p.goal}` : `${g.count} / ${p.goal} runners wrecked`;
    case "convoy": return `${g.count} / ${p.goal} armored trucks`;
    case "rings": return `${g.count} / ${p.goal} rings`;
    case "defend": { const left = Math.max(0, p.goal - g.extra); return `Hold ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, "0")} · garage ${Math.round((g.vaultHp / g.vaultMax) * 100)}%`; }
    case "tankraid": return g.foot || !g.ride.tank ? `Steal a tank at the depot · ${Math.min(g.count, p.goal)} / ${p.goal}` : `${Math.min(g.count, p.goal)} / ${p.goal} raid points`;
    case "cash": return `${g.count} / ${p.goal} cash bags`;
    case "air": return `${g.count} / ${p.goal} aircraft down`;
    case "heat": { const left = Math.max(0, p.goal - g.extra); return `Survive ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, "0")}`; }
    case "rail": return `${g.count} / ${p.goal} wagons`;
    case "smash": return `${Math.min(g.count, p.goal)} / ${p.goal} havoc`;
    case "boss": return `${g.boss.name}: ${Math.round((g.boss.hp / Math.max(1, g.boss.max)) * 100)}%`;
  }
  return "";
}
/** the big health bar under the job card: the getaway, a lieutenant or the garage */
export function hudTarget(g: Game): { name: string; hp: number } | null {
  if (g.lt && g.lt.on && g.lt.wreck <= 0) return { name: g.lt.name, hp: clamp(g.lt.hp / g.lt.max, 0, 1) };
  if (g.phase.kind === "chase" && g.target && g.target.on && g.target.wreck <= 0) return { name: g.target.name, hp: clamp(g.target.hp / g.target.max, 0, 1) };
  if (g.phase.kind === "defend" && g.vault) return { name: "Your garage", hp: clamp(g.vaultHp / g.vaultMax, 0, 1) };
  return null;
}
