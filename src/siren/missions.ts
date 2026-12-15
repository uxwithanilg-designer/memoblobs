// Siren Strike: the missions. Each phase of an operation is one of eleven kinds, set up in its district and played
// until its goal is met: wreck the gang cars sweeping the streets, run down a named getaway car, stop an armored
// convoy, pick up hostages and drive them to safety, race through call-out rings against the clock, hold the gang
// off a vault, blow up hideouts, grab evidence before the gang does, park on ticking bombs to defuse them, shoot
// choppers and drones out of the sky, and last, the gang boss. Lieutenants (named heavies) join many phases and must
// be taken down too. Nothing ever fails the stage: a missed bomb or a breached vault only costs time.
import type { CarKind, RaidKind } from "./models";
import { RW, roadX, HALF } from "./city";
import { freeCar, nextNode, roadSpot, spawnCar } from "./drive";
import { addWarn, explode, hostile, spawnAir } from "./combat";
import { clamp } from "./rng";
import { SUSPECT } from "./stages";
import { sfx } from "./sound";
import type { Air, Car, Raid, Ring } from "./types";
import type { Game } from "./game";

const GP = { x: 0, z: 0, y: 0 };
const BG = { x: 0, z: 0, stop: false, near: 0 };
let warnT = 0, supportT = 30, wanderT = 0, wanderI = 0, ltDead = false, nextGetT = 0;
const SHIRTS = ["#e83a4a", "#3a8ae8", "#ffd23a", "#4ac86a", "#c86ae8", "#ff8a3a", "#f4f4f4", "#3ac8c8"];

// ---------------------------------------------------------------- the gang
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
  c.body.set(role === "convoy" ? "#3a4048" : gc.gangA); c.trim.set(gc.gangB); c.pool?.paint(c.slot, c.body, c.trim);
  c.hp = c.max = Math.round(90 * (1 + k * 2.5) * (KMUL[kind] ?? 1) * (1 + late * 0.15));
  c.top = (22 + 10 * Math.min(1, k)) * (SPD[kind] ?? 1); c.acc = kind === "monster" ? 9 : 13; c.turn = 2.5;
  c.gun = kind === "gunner" ? (g.stage >= 8 && Math.random() < 0.35 ? 2 : 1) : kind === "muscle" && g.stage >= 2 ? 1 : kind === "brute" ? 2 : 0;
  c.nav = "toward"; c.lane = Math.random() < 0.5 ? 0 : 1;
}
/** a gang car out on the roads (near a point, or out of sight around you) */
export function spawnGang(g: Game, nearX?: number, nearZ?: number, kind?: CarKind, role: Car["role"] = "gang") {
  const h = g.hero;
  const spot = nearX !== undefined && nearZ !== undefined ? roadSpot(g, nearX, nearZ, 40, h.x, h.z, 20, 260) : roadSpot(g, h.x, h.z, 170, h.x, h.z, 80, 175);
  if (!spot) return null;
  const k = kind ?? gangKind(g);
  const c = spawnCar(g, k, role, spot.x, spot.z, spot.yaw); if (!c) return null;
  dress(g, c, k, role);
  c.gx = g.gangGoalX; c.gz = g.gangGoalZ;
  const [i, j] = g.city.nearNode(spot.x, spot.z); nextNode(g, c, i, j);
  if (g.phase.kind === "evidence" && role === "gang" && Math.random() < 0.35) c.carry = 1;
  return c;
}
/** a gang car on a given spot (the art scripts stage their shots with it) */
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
  ring.on = true; ring.kind = kind; ring.x = x; ring.z = z; ring.r = r; ring.t = 0; ring.hold = 0; ring.need = need; ring.slot = slot; ring.timer = 0; ring.people.length = 0; ring.bomb = -1; ring.color = color;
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
function activeRing(g: Game): Ring | null { let best: Ring | null = null; for (const r of g.rings) if (r.on && (!best || (r.kind === "bomb" && r.timer < best.timer))) best = r; return best; }

// ---------------------------------------------------------------- set up a phase
export function setupPhase(g: Game) {
  const p = g.phase, d = g.city.districts[p.district], h = g.hero;
  g.gangGoalX = h.x; g.gangGoalZ = h.z; g.gangGoalHero = true;
  ltDead = false; warnT = 0; nextGetT = 0; supportT = 35 + Math.random() * 30;
  switch (p.kind) {
    case "pursuit": {
      const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
      const s = roadSpot(g, h.x + fx * 110, h.z + fz * 110, 50, h.x, h.z, 70, 170) ?? roadSpot(g, d.x, d.z, 120, h.x, h.z, 60, 220);
      if (s) {
        const c = spawnCar(g, "getaway", "target", s.x, s.z, s.yaw);
        if (c) { dress(g, c, "getaway", "target"); c.hp = c.max = p.hp; c.top = g.ride.top * 0.74; c.acc = 15; c.nav = "flee"; c.name = p.target; c.gun = g.stage >= 4 ? 1 : 0; c.body.set(g.plan.gangCity.gangB); c.trim.set(g.plan.gangCity.gangA); c.pool?.paint(c.slot, c.body, c.trim); const [i, j] = g.city.nearNode(s.x, s.z); nextNode(g, c, i, j); g.target = c; }
      }
      break;
    }
    case "convoy": {
      const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
      const s = roadSpot(g, h.x + fx * 120, h.z + fz * 120, 50, h.x, h.z, 80, 180) ?? roadSpot(g, d.x, d.z, 120, h.x, h.z, 60, 220);
      if (s) for (let q = 0; q < p.goal; q++) {
        const x = s.x - Math.sin(s.yaw) * q * 13, z = s.z - Math.cos(s.yaw) * q * 13;
        const c = spawnCar(g, "cash", "convoy", x, z, s.yaw); if (!c) break;
        dress(g, c, "cash", "convoy"); c.hp = c.max = p.hp; c.top = 13 + Math.min(6, g.stage * 0.05); c.acc = 7; c.nav = "wander"; c.name = "Armored truck"; c.gun = 0;
        c.gx = -h.x * 0.8; c.gz = -h.z * 0.8;
        const [i, j] = g.city.nearNode(x, z); nextNode(g, c, i, j);
      }
      for (let q = 0; q < 2; q++) spawnGang(g, s ? s.x : d.x, s ? s.z : d.z, "gunner");
      break;
    }
    case "rescue": placePickup(g); break;
    case "response": placeCheck(g); g.timer = p.time; break;
    case "defend": {
      const r = newRing(g, "vault", d.x, d.z, 12, "#ffb02a", 0);
      if (r) { g.vault = r; g.vaultHp = g.vaultMax = p.hp; }
      g.gangGoalX = d.x; g.gangGoalZ = d.z; g.gangGoalHero = false;
      break;
    }
    case "raid": {
      const kinds: RaidKind[] = ["turret", "turret", "shack", "stash", "mast", "turret", "stash", "shack"];
      for (let q = 0; q < p.goal; q++) placeRaid(g, kinds[q % kinds.length], d.x, d.z, q);
      break;
    }
    case "evidence": for (let q = 0; q < Math.min(8, p.goal); q++) placeEvidence(g); break;
    case "defuse": { const n = g.stage <= 3 ? 1 : 2; for (let q = 0; q < Math.min(n, p.goal); q++) placeBomb(g); g.timer = 0; break; }
    case "air": break;
    case "boss": break;
  }
  // a few gang cars are already out
  const start = p.kind === "response" ? 1 : p.kind === "boss" ? 2 : Math.min(4, Math.ceil(p.gang * 0.4));
  for (let q = 0; q < start; q++) spawnGang(g);
}
function placePickup(g: Game) {
  const p = g.phase, d = g.city.districts[p.district];
  const s = ringSpot(g, d.x, d.z, 160, 50, 210); if (!s) return;
  const r = newRing(g, "pickup", s.x, s.z, 6, "#3aff8a", 1.2); if (!r) return;
  const left = p.goal - g.count, n = Math.min(left, 1 + Math.floor(Math.random() * 3));
  for (let q = 0; q < n; q++) { const sl = g.personP.take(); if (sl >= 0) { r.people.push(sl); g.personP.paint(sl, SHIRTS[Math.floor(Math.random() * SHIRTS.length)], "#000"); } }
  if (!r.people.length) r.people.push(-1);
  g.extra = 0;
}
function placeDrop(g: Game) {
  const h = g.hero;
  const s = ringSpot(g, -h.x * 0.6, -h.z * 0.6, 240, 140, 300) ?? ringSpot(g, 0, 0, 300, 90, 400); if (!s) return;
  newRing(g, "drop", s.x, s.z, 7, "#4ab0ff", 1.2);
  g.extra = 1;
}
function placeCheck(g: Game) {
  const h = g.hero, fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
  const s = ringSpot(g, h.x + fx * 100, h.z + fz * 100, 90, 70, 170) ?? ringSpot(g, h.x, h.z, 200, 60, 200); if (!s) return;
  newRing(g, "check", s.x, s.z, 7, "#ffe04a", 0);
}
function placeBomb(g: Game) {
  const p = g.phase, d = g.city.districts[p.district];
  const s = ringSpot(g, d.x, d.z, 200, 60, 230); if (!s) return;
  const r = newRing(g, "bomb", s.x, s.z, 6, "#ff3a4a", 2.4); if (!r) return;
  r.timer = Math.max(34, p.time - Math.min(1.6, g.plan.k) * 20);
  const b = g.bombP.take(); if (b >= 0) { r.bomb = b; g.bombP.paint(b, "#ffffff", "#ff2a3a"); }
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
    const r = g.raids.find((o) => !o.on); if (!r) return;
    const pool = g.raidP.get(kind)!; const slot = pool.take(); if (slot < 0) return;
    const mul = kind === "shack" ? 1.6 : kind === "mast" ? 1.3 : kind === "stash" ? 0.8 : 1;
    r.on = true; r.kind = kind; r.x = x; r.z = z; r.y = 0; r.slot = slot; r.hp = r.max = Math.round(g.phase.hp * mul); r.cd = 2 + q * 0.4; r.flash = 0; r.top = -1;
    r.ry = vert ? (x > nx ? -Math.PI / 2 : Math.PI / 2) : z > nz ? Math.PI : 0; r.aim = r.ry;
    const gc = g.plan.gangCity; pool.paint(slot, gc.gangA, gc.gangB);
    return;
  }
}
function placeEvidence(g: Game) {
  const p = g.phase, d = g.city.districts[p.district], h = g.hero;
  const s = roadSpot(g, d.x, d.z, 200, h.x, h.z, 25, 260); if (!s) return;
  g.addPick("evidence", s.x, s.z, 0);
}

// ---------------------------------------------------------------- each frame
export function updatePhase(g: Game, dt: number) {
  const p = g.phase, h = g.hero, play = g.mode === "play";
  if (g.mode === "attract") { attract(g, dt); return; }
  if (!play) return;
  warnT -= dt;
  if (p.kind !== "defend") { g.gangGoalX = h.x; g.gangGoalZ = h.z; }
  // gang cars keep coming
  const want = Math.max(1, Math.round(p.gang * (p.kind === "sweep" || p.kind === "defend" ? 1 : p.kind === "response" ? 0.35 : p.kind === "boss" || p.kind === "air" ? 0.3 : 0.65) * (g.stage === 1 ? 0.7 : 1)));
  g.gangT -= dt;
  if (g.gangT <= 0) { g.gangT = p.every * (p.kind === "defend" ? 0.7 : 1); if (gangCount(g) < want) spawnGang(g); }
  // gang cars that fell far behind come round again
  for (const c of g.cars) if (c.on && c.role === "gang" && c.wreck <= 0 && Math.hypot(c.x - h.x, c.z - h.z) > 250) freeCar(g, c);
  // later stages: drones join in now and then
  if (p.kind !== "air" && p.kind !== "boss" && g.plan.k > 0.08) { supportT -= dt; if (supportT <= 0) { supportT = 45 + Math.random() * 30; let n = 0; for (const a of g.air) if (a.on) n++; if (n < 1 + Math.floor(g.plan.k * 2)) spawnAir(g, Math.random() < 0.25 + g.plan.k * 0.2 ? "chopper" : "drone", h.x + (Math.random() - 0.5) * 200, h.z + (Math.random() - 0.5) * 200); } }
  // lieutenant
  if (p.lieutenant && !g.ltSpawned && g.prog >= 0.4) spawnLt(g);
  let main = false;
  switch (p.kind) {
    case "sweep": g.prog = g.count / p.goal; main = g.count >= p.goal; break;
    case "pursuit": {
      const c = g.target;
      // the crew splits up: one getaway car after another
      if (!c || !c.on || c.wreck > 0) {
        g.prog = g.count / p.goal; main = g.count >= p.goal;
        if (!main && (nextGetT -= dt) <= 0) { nextGetT = 1.2; const was = g.target; reTarget(g); if (g.target && g.target !== was) { nextGetT = 99; g.ev({ k: "radio", text: `Another one's running: ${g.target.name} in the ${g.plan.gangCity.gang} getaway car. Go!` }); } }
        break;
      }
      g.prog = (g.count + 1 - c.hp / c.max) / p.goal;
      const d = Math.hypot(c.x - h.x, c.z - h.z);
      if (d > 300 && warnT <= 0) { warnT = 9; g.ev({ k: "warn", text: `${c.name} is getting away! Nitro!` }); sfx("warn"); }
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
      g.prog = g.count / p.goal; main = g.count >= p.goal || (alive === 0 && g.count > 0);
      if (alive === 0 && g.count < p.goal) { for (let q = g.count; q < p.goal; q++) { const c = spawnGang(g, undefined, undefined, "cash", "convoy"); if (c) { c.hp = c.max = p.hp; c.top = 13; c.acc = 7; c.nav = "wander"; c.name = "Armored truck"; c.gun = 0; c.body.set("#3a4048"); c.pool?.paint(c.slot, c.body, c.trim); } } }
      break;
    }
    case "rescue": case "defuse": case "response": rings(g, dt); main = g.count >= p.goal; g.prog = g.count / p.goal; break;
    case "defend": {
      if (g.vault) {
        let pressing = 0;
        for (const c of g.cars) if (hostile(c) && Math.hypot(c.x - g.vault.x, c.z - g.vault.z) < 14) { pressing++; if (Math.random() < dt * 6) g.sparks.spawn(g.vault.x + (c.x - g.vault.x) * 0.5, 1.5, g.vault.z + (c.z - g.vault.z) * 0.5, (Math.random() - 0.5) * 6, 4, (Math.random() - 0.5) * 6, 0.4, 0.6, 0.1, 0xffc86a, 1, 18); }
        g.vaultHp -= pressing * dt * 16 * p.heat;
        if (pressing && warnT <= 0) { warnT = 7; g.ev({ k: "warn", text: "Gang cars at the vault!" }); sfx("alarm", { gain: 0.6 }); }
        if (g.vaultHp <= 0) { g.vaultHp = g.vaultMax * 0.6; g.extra -= p.goal * 0.15; g.ev({ k: "warn", text: "The vault was breached! Hold on!" }); sfx("alarm"); explode(g, g.vault.x, 1, g.vault.z, 6, 0, false, true); }
      }
      g.extra += dt; g.prog = clamp(g.extra / p.goal, 0, 1); main = g.extra >= p.goal;
      break;
    }
    case "raid": {
      // the hideouts are solid
      for (const r of g.raids) if (r.on) { const rr = r.kind === "shack" ? 5.2 : 3.2, dx = h.x - r.x, dz = h.z - r.z, d = Math.hypot(dx, dz); if (d < rr && d > 0.01) { h.x = r.x + (dx / d) * rr; h.z = r.z + (dz / d) * rr; const vn = (h.vx * dx + h.vz * dz) / d; if (vn < 0) { h.vx -= (dx / d) * vn * 1.3; h.vz -= (dz / d) * vn * 1.3; } } }
      g.prog = g.count / p.goal; main = g.count >= p.goal;
      let alive = 0; for (const r of g.raids) if (r.on) alive++;
      if (!alive && !main) { const d = g.city.districts[p.district]; for (let q = g.count; q < p.goal; q++) placeRaid(g, q % 2 ? "turret" : "stash", d.x, d.z, q); }
      break;
    }
    case "evidence": {
      let n = 0; for (const pk of g.picks) if (pk.on && pk.kind === "evidence") n++;
      let carried = 0; for (const c of g.cars) if (c.on && c.carry && c.wreck <= 0) carried++;
      if (n + carried + g.count < p.goal && n < 8) placeEvidence(g);
      g.prog = g.count / p.goal; main = g.count >= p.goal;
      break;
    }
    case "air": {
      let alive = 0; for (const a of g.air) if (a.on && a.dead <= 0) alive++;
      g.airT -= dt;
      if (g.airT <= 0 && alive < Math.min(p.air, p.goal - g.count)) { g.airT = 3.5; const ang = Math.random() * 6.28; spawnAir(g, Math.random() < 0.35 + g.plan.k * 0.2 ? "chopper" : "drone", h.x + Math.cos(ang) * 120, h.z + Math.sin(ang) * 120); }
      g.prog = g.count / p.goal; main = g.count >= p.goal;
      break;
    }
    case "boss": g.prog = g.boss.max > 0 ? 1 - g.boss.hp / g.boss.max : 0; return; // the boss ends the phase itself
  }
  if (p.kind !== "sweep") g.prog = Math.min(g.prog, 1);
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
function reTarget(g: Game) {
  const p = g.phase, h = g.hero, s = roadSpot(g, h.x, h.z, 200, h.x, h.z, 90, 180); if (!s) return;
  const c = spawnCar(g, "getaway", "target", s.x, s.z, s.yaw); if (!c) return;
  dress(g, c, "getaway", "target"); c.hp = c.max = p.hp; c.top = g.ride.top * 0.74; c.acc = 15; c.nav = "flee";
  c.name = g.count > 0 ? SUSPECT[(p.seed + g.count * 7) % SUSPECT.length] : p.target; c.gun = g.stage >= 4 ? 1 : 0;
  c.body.set(g.plan.gangCity.gangB); c.trim.set(g.plan.gangCity.gangA); c.pool?.paint(c.slot, c.body, c.trim);
  const [i, j] = g.city.nearNode(s.x, s.z); nextNode(g, c, i, j); g.target = c;
}
/** rings you stop in (hostages, bombs) or drive through (call-outs) */
function rings(g: Game, dt: number) {
  const h = g.hero, p = g.phase, sp = Math.abs(h.speed);
  let minT = Infinity;
  for (const r of g.rings) {
    if (!r.on) continue;
    r.t += dt;
    const d = Math.hypot(h.x - r.x, h.z - r.z), inside = d < r.r && h.y < 2;
    if (r.kind === "check") {
      if (inside) { g.count++; g.timer += Math.max(6, 11 - Math.min(1.6, g.plan.k) * 3); sfx("checkpoint"); g.popAt(r.x, 3, r.z, `+${Math.round(Math.max(6, 11 - Math.min(1.6, g.plan.k) * 3))}s`, "#ffe04a", true); g.addCoins(Math.round(10 + Math.min(g.stage, 300) / 6)); g.freeRing(r); if (g.count < p.goal) placeCheck(g); }
      continue;
    }
    if (r.kind === "bomb") {
      r.timer -= dt; minT = Math.min(minT, r.timer);
      if (r.timer < 10 && Math.floor(r.timer * 2) !== Math.floor((r.timer + dt) * 2)) g.snd("tick", r.x, r.z, 0.7);
      if (r.timer <= 0) { explode(g, r.x, 1, r.z, 12, 40 * p.heat, false, true); g.ev({ k: "warn", text: "A bomb went off! Defuse the next one faster!" }); g.freeRing(r); placeBomb(g); continue; }
    }
    if (inside && sp < (r.kind === "bomb" ? 6 : 8)) { r.hold += dt; if (Math.floor(r.hold * 4) !== Math.floor((r.hold - dt) * 4)) sfx("beep", { rate: 1 + r.hold }); }
    else r.hold = Math.max(0, r.hold - dt * 2);
    if (r.hold >= r.need) {
      if (r.kind === "pickup") { h.carry += r.people.filter((s) => s >= 0).length || 1; sfx("pickup"); g.ev({ k: "pickup", what: `${h.carry} hostage${h.carry > 1 ? "s" : ""} aboard! To the safe zone!`, color: "#3aff8a" }); g.freeRing(r); placeDrop(g); }
      else if (r.kind === "drop") { g.count += h.carry; g.addCoins(h.carry * Math.round(20 + Math.min(g.stage, 300) / 5)); g.popAt(r.x, 3, r.z, `${h.carry} rescued!`, "#4ab0ff", true); h.carry = 0; sfx("deliver"); g.freeRing(r); if (g.count < p.goal) placePickup(g); }
      else if (r.kind === "bomb") { g.count++; g.addCoins(Math.round(30 + Math.min(g.stage, 300) / 5)); sfx("defused"); g.popAt(r.x, 3, r.z, "Defused!", "#3aff8a", true); g.freeRing(r); let act = 0; for (const q of g.rings) if (q.on) act++; if (g.count + act < p.goal) placeBomb(g); }
    }
  }
  if (p.kind === "response") {
    g.timer -= dt;
    if (g.timer <= 0) { g.count = Math.max(0, g.count - 3); g.timer = p.time * 0.6; g.ev({ k: "warn", text: "Too slow! The call-out chain slipped back" }); sfx("fail"); }
    else if (g.timer < 6 && Math.floor(g.timer) !== Math.floor(g.timer + dt)) sfx("tick");
  } else if (p.kind === "defuse") g.timer = minT === Infinity ? 0 : minT;
  else g.timer = 0;
  let any = false; for (const r of g.rings) if (r.on) any = true;
  if (!any && g.count < p.goal) { if (p.kind === "rescue") { if (h.carry > 0) placeDrop(g); else placePickup(g); } else if (p.kind === "response") placeCheck(g); else placeBomb(g); }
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
  if (c.carry) { g.addPick("evidence", c.x, c.z, 0, null, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, 8); c.carry = 0; }
  if (g.mode !== "play") return;
  const k = g.phase.kind;
  if (c.role === "lt") { ltDead = true; g.ev({ k: "toast", text: `${c.name} is down!`, color: "#ffd23a" }); }
  if (c.role === "gang" && k === "sweep") g.count++;
  if (c.role === "target" && k === "pursuit") {
    g.count++; nextGetT = 2.6;
    g.ev({ k: "toast", text: g.count < g.phase.goal ? `${c.name} arrested! ${g.phase.goal - g.count} more in the crew` : `${c.name} arrested!`, color: "#3aff8a" });
  }
  if (c.role === "convoy" && k === "convoy") { g.count++; for (let q = 0; q < 4; q++) g.addPick("cash", c.x, c.z, 25, null, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, 9); }
}
export function onAirDown(g: Game, a: Air) { if (g.mode === "play" && g.phase.kind === "air") g.count++; void a; }
export function onRaidDown(g: Game, r: Raid) {
  if (g.mode !== "play") return;
  if (g.phase.kind === "raid") g.count++;
  if (r.kind === "stash") for (let q = 0; q < 5; q++) g.addPick("cash", r.x, r.z, 25, null, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, 10);
}
export function onPhaseClear(g: Game) {
  for (const r of g.rings) g.freeRing(r);
  for (const p of g.picks) if (p.on && p.kind === "evidence") g.freePick(p);
  g.hero.carry = 0;
}

// ---------------------------------------------------------------- where to go
function nearestCar(g: Game, role: Car["role"] | null): Car | null {
  const h = g.hero; let best = Infinity, b: Car | null = null;
  for (const c of g.cars) { if (!hostile(c) || (role && c.role !== role)) continue; const d = Math.hypot(c.x - h.x, c.z - h.z); if (d < best) { best = d; b = c; } }
  return b;
}
/** the mission's goal: the beacon, the guide arrow and the radar's green dot */
export function goalPoint(g: Game): { x: number; z: number; y: number } | null {
  if (g.mode === "attract" || !g.phase) return null;
  const p = g.phase, h = g.hero;
  GP.y = 0;
  if (g.lt && g.lt.on && g.lt.wreck <= 0 && (g.prog >= 0.9 || p.kind === "sweep")) { GP.x = g.lt.x; GP.z = g.lt.z; return GP; }
  switch (p.kind) {
    case "sweep": { const c = nearestCar(g, "gang"); if (!c) { const d = g.city.districts[p.district]; GP.x = d.x; GP.z = d.z; } else { GP.x = c.x; GP.z = c.z; } return GP; }
    case "pursuit": if (g.target && g.target.on) { GP.x = g.target.x; GP.z = g.target.z; return GP; } return null;
    case "convoy": { const c = nearestCar(g, "convoy"); if (!c) return null; GP.x = c.x; GP.z = c.z; return GP; }
    case "rescue": case "response": case "defuse": { const r = activeRing(g); if (!r) return null; GP.x = r.x; GP.z = r.z; return GP; }
    case "defend": if (g.vault) { GP.x = g.vault.x; GP.z = g.vault.z; return GP; } return null;
    case "raid": { let best = Infinity, f = false; for (const r of g.raids) if (r.on) { const d = Math.hypot(r.x - h.x, r.z - h.z); if (d < best) { best = d; GP.x = r.x; GP.z = r.z; f = true; } } return f ? GP : null; }
    case "evidence": { let best = Infinity, f = false; for (const pk of g.picks) if (pk.on && pk.kind === "evidence") { const d = Math.hypot(pk.x - h.x, pk.z - h.z); if (d < best) { best = d; GP.x = pk.x; GP.z = pk.z; f = true; } } if (!f) { const c = g.cars.find((q) => q.on && q.carry && q.wreck <= 0); if (c) { GP.x = c.x; GP.z = c.z; f = true; } } return f ? GP : null; }
    case "air": { let best = Infinity, f = false; for (const a of g.air) if (a.on && a.dead <= 0) { const d = Math.hypot(a.x - h.x, a.z - h.z); if (d < best) { best = d; GP.x = a.x; GP.z = a.z; GP.y = a.y - 9; f = true; } } return f ? GP : null; }
    case "boss": if (g.boss.on) { GP.x = g.boss.x; GP.z = g.boss.z; GP.y = g.boss.air ? g.boss.y - 6 : 2; return GP; } return null;
  }
  return null;
}
/** where the autopilot should drive (and whether to stop there) */
export function botGoal(g: Game) {
  const h = g.hero;
  BG.stop = false; BG.near = 0;
  if (g.mode === "attract" || !g.phase) { const d = g.city.districts[wanderI % g.city.districts.length]; BG.x = d.x; BG.z = d.z; return BG; }
  const k = g.phase.kind;
  if (k === "defend" && g.vault) {
    let best = 40, c: Car | null = null; for (const q of g.cars) if (hostile(q)) { const d = Math.hypot(q.x - g.vault.x, q.z - g.vault.z); if (d < best) { best = d; c = q; } }
    if (c) { BG.x = c.x; BG.z = c.z; } else { BG.x = g.vault.x + 14; BG.z = g.vault.z; BG.near = 10; }
    return BG;
  }
  const gp = goalPoint(g);
  if (!gp) { const c = nearestCar(g, null); if (c) { BG.x = c.x; BG.z = c.z; } else { const d = g.city.districts[g.phase.district]; BG.x = d.x; BG.z = d.z; } return BG; }
  BG.x = gp.x; BG.z = gp.z;
  if (k === "rescue" || k === "defuse") BG.stop = true;
  if (k === "raid" || k === "boss") BG.near = 26;
  if (k === "air") { // circle under the choppers
    const a = Math.atan2(h.x - gp.x, h.z - gp.z) + 0.6; BG.x = gp.x + Math.sin(a) * 30; BG.z = gp.z + Math.cos(a) * 30;
  }
  if (k === "sweep" && g.count + 0 >= 0) { const c = nearestCar(g, null); if (c) { BG.x = c.x; BG.z = c.z; } }
  return BG;
}
export function progText(g: Game): string {
  const p = g.phase, h = g.hero;
  if (g.lt && g.lt.on && g.lt.wreck <= 0 && g.prog >= 0.9) return `Take down ${g.lt.name}!`;
  switch (p.kind) {
    case "sweep": return `${Math.min(g.count, p.goal)} / ${p.goal} gang cars`;
    case "pursuit": return g.target && g.target.on && g.target.wreck <= 0 ? `${g.target.name}: ${Math.round((g.target.hp / g.target.max) * 100)}% · suspect ${g.count + 1} of ${p.goal}` : `${g.count} / ${p.goal} suspects arrested`;
    case "convoy": return `${g.count} / ${p.goal} armored trucks`;
    case "rescue": return `${g.count} / ${p.goal} rescued${h.carry ? ` · ${h.carry} aboard` : ""}`;
    case "response": return `${g.count} / ${p.goal} call-outs`;
    case "defend": { const left = Math.max(0, p.goal - g.extra); return `Hold ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, "0")} · vault ${Math.round((g.vaultHp / g.vaultMax) * 100)}%`; }
    case "raid": return `${g.count} / ${p.goal} hideouts`;
    case "evidence": return `${g.count} / ${p.goal} evidence cases`;
    case "defuse": return `${g.count} / ${p.goal} bombs defused`;
    case "air": return `${g.count} / ${p.goal} aircraft down`;
    case "boss": return `${g.boss.name}: ${Math.round((g.boss.hp / Math.max(1, g.boss.max)) * 100)}%`;
  }
  return "";
}
/** the big health bar under the mission card: the getaway, a lieutenant or the vault */
export function hudTarget(g: Game): { name: string; hp: number } | null {
  if (g.lt && g.lt.on && g.lt.wreck <= 0) return { name: g.lt.name, hp: clamp(g.lt.hp / g.lt.max, 0, 1) };
  if (g.phase.kind === "pursuit" && g.target && g.target.on && g.target.wreck <= 0) return { name: g.target.name, hp: clamp(g.target.hp / g.target.max, 0, 1) };
  if (g.phase.kind === "defend" && g.vault) return { name: "Vault", hp: clamp(g.vaultHp / g.vaultMax, 0, 1) };
  return null;
}
