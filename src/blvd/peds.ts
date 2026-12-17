// Boulevard Blitz: the people. Each one walks the sidewalk loop round a block at their own pace, arms and legs swinging;
// buses racing up onto the curb, gunfire and blasts send them running with their arms up; a bus that clips one knocks
// them tumbling (no harm shown: they get back up, dust off and run). Passengers wait at the bus stops (and wave from
// broken-down buses), walk to your open doors and climb aboard; at the next stop some step off and walk away. Only
// the people near you exist; the rest of the city is left to imagine.
import { RW, S as BLOCK, N, roadX } from "./city";
import { angDiff, clamp } from "./rng";
import type { Ped } from "./types";
import type { Game } from "./game";

const IN = RW + 2.6, SIDE = BLOCK - 2 * IN, PER = SIDE * 4;
const out = { x: 0, z: 0, nx: 0, nz: 0 };
const P = { x: 0, z: 0, yaw: 0 };
const SHIRTS = ["#e8463a", "#3a8ae8", "#ffd23a", "#4ac86a", "#c86ae8", "#ff8a3a", "#f4f4f4", "#3ac8c8", "#2a2e36", "#e86aa8", "#8a5a3a", "#6a8ad8"];
const PANTS = ["#2a3a6a", "#1a1c22", "#5a4a3a", "#3a4a3a", "#c8b898", "#4a4e56", "#6a2a2a", "#2a2a3a"];

/** the point on block (bi, bj)'s sidewalk loop at distance t, and which way the walk faces there */
function loopAt(bi: number, bj: number, t: number, dir: number) {
  const x0 = roadX(bi) + IN, z0 = roadX(bj) + IN;
  t = ((t % PER) + PER) % PER;
  const side = Math.floor(t / SIDE), u = t - side * SIDE;
  if (side === 0) { P.x = x0 + u; P.z = z0; P.yaw = Math.PI / 2; }
  else if (side === 1) { P.x = x0 + SIDE; P.z = z0 + u; P.yaw = 0; }
  else if (side === 2) { P.x = x0 + SIDE - u; P.z = z0 + SIDE; P.yaw = -Math.PI / 2; }
  else { P.x = x0; P.z = z0 + SIDE - u; P.yaw = Math.PI; }
  if (dir < 0) P.yaw += Math.PI;
  return P;
}
/** the nearest point of a block's loop to (x, z): which block, and how far along */
function nearestLoop(x: number, z: number): [number, number, number] {
  const bi = clamp(Math.floor((x - roadX(0)) / BLOCK), 0, N - 1), bj = clamp(Math.floor((z - roadX(0)) / BLOCK), 0, N - 1);
  const x0 = roadX(bi) + IN, z0 = roadX(bj) + IN, lx = clamp(x - x0, 0, SIDE), lz = clamp(z - z0, 0, SIDE);
  const d0 = lz, d1 = SIDE - lx, d2 = SIDE - lz, d3 = lx, m = Math.min(d0, d1, d2, d3);
  const t = m === d0 ? lx : m === d1 ? SIDE + lz : m === d2 ? SIDE * 2 + (SIDE - lx) : SIDE * 3 + (SIDE - lz);
  return [bi, bj, t];
}

export function freePed(g: Game, p: Ped) { if (!p.on) return; p.on = false; (p.slot >= 10000 ? g.pedP2 : g.pedP).put(p.slot % 10000); p.slot = -1; }
function newPed(g: Game): Ped | null {
  const p = g.peds.find((q) => !q.on); if (!p) return null;
  const hat = Math.random() < 0.35, pool = hat ? g.pedP2 : g.pedP, s = pool.take(); if (s < 0) return null;
  p.on = true; p.slot = s + (hat ? 10000 : 0);
  pool.paint(s, SHIRTS[Math.floor(Math.random() * SHIRTS.length)], PANTS[Math.floor(Math.random() * PANTS.length)]);
  p.state = 0; p.st = 0; p.y = 0; p.vy = 0; p.vx = 0; p.vz = 0; p.spin = 0; p.ph = Math.random() * 6; p.speed = 1.2 + Math.random() * 0.7; p.dir = Math.random() < 0.5 ? 1 : -1; p.wave = 0; p.stop = -1;
  return p;
}
/** a passenger waiting at (x, z) for the bus, facing the road (stranded ones wave) */
export function waitPed(g: Game, x: number, z: number, faceX: number, faceZ: number, stop: number, wave = 0): boolean {
  const p = newPed(g); if (!p) return false;
  p.x = x; p.z = z; p.state = 4; p.stop = stop; p.wave = wave; p.yaw = Math.atan2(faceX - x, faceZ - z); p.st = Math.random() * 3; p.fx = x; p.fz = z;
  return true;
}
/** the waiting passengers of a stop walk to the bus door one after another (each gets a little delay) */
export function boardStop(g: Game, stop: number) {
  let n = 0;
  for (const p of g.peds) if (p.on && p.state === 4 && p.stop === stop) { p.state = 5; p.st = -n * 0.45; p.speed = 2.6 + Math.random() * 0.6; n++; }
  return n;
}
/** the bus pulled away too soon: the ones still walking go back to waiting */
export function unboardStop(g: Game, stop: number) {
  for (const p of g.peds) if (p.on && p.state === 5 && p.stop === stop) { p.state = 4; p.st = 0; }
}
/** how many are still waiting or walking to the doors at a stop */
export function waitingAt(g: Game, stop: number) { let n = 0; for (const p of g.peds) if (p.on && (p.state === 4 || p.state === 5) && p.stop === stop) n++; return n; }
/** passengers stepping off: out of the door, then away toward (tx, tz) */
export function alight(g: Game, n: number, tx: number, tz: number) {
  for (let k = 0; k < n; k++) {
    const p = newPed(g); if (!p) return;
    g.doorPoint(tx, tz, k); p.x = DOOR.x; p.z = DOOR.z; p.state = 6; p.st = -k * 0.4; p.fx = tx + (Math.random() - 0.5) * 4; p.fz = tz + (Math.random() - 0.5) * 4; p.speed = 2.2 + Math.random() * 0.5; p.yaw = Math.atan2(p.fx - p.x, p.fz - p.z);
  }
}
/** where a door of your bus is (the game fills it in) */
export const DOOR = { x: 0, z: 0 };
/** passengers that can't be dropped (waiting, walking to or from the bus) */
const busy = (p: Ped) => p.state >= 4;
/** someone pulled out of a car you just stole: they run off, arms up */
export function pedFlee(g: Game, x: number, z: number, fromX: number, fromZ: number) {
  const p = newPed(g); if (!p) return;
  const [bi, bj, t] = nearestLoop(x, z); p.bi = bi; p.bj = bj; p.t = t;
  p.x = x; p.z = z; p.state = 1; p.st = 4; p.fx = fromX; p.fz = fromZ; p.speed = 5.6;
  p.yaw = Math.atan2(x - fromX, z - fromZ);
}
/** gunfire or a blast nearby: everyone close runs */
export function panicAt(g: Game, x: number, z: number, r: number) {
  for (const p of g.peds) if (p.on && p.state === 0 && Math.abs(p.x - x) < r && Math.abs(p.z - z) < r) { p.state = 1; p.st = 3 + Math.random() * 2; p.fx = x; p.fz = z; p.speed = 5 + Math.random() * 1.5; }
}
/** knocked over by a car or a blast */
export function knockPed(g: Game, p: Ped, vx: number, vz: number, up: number) {
  if (p.state === 2) return;
  p.state = 2; p.st = 2.6 + Math.random(); p.vx = vx; p.vz = vz; p.vy = up; p.y = Math.max(p.y, 0.05); p.spin = (Math.random() - 0.5) * 9;
}

export function updatePeds(g: Game, dt: number) {
  const h = g.hero, want = g.low ? 18 : 34, far = 150;
  // keep a crowd around you
  let n = 0;
  for (const p of g.peds) if (p.on) { if (!busy(p) && (Math.abs(p.x - h.x) > far + 40 || Math.abs(p.z - h.z) > far + 40)) freePed(g, p); else n++; }
  if (n < want && g.mode !== "stageEnd") for (let k = 0; k < 3 && n < want; k++) {
    const p = newPed(g); if (!p) break;
    const bi = clamp(Math.floor((h.x - roadX(0)) / BLOCK) + Math.floor((Math.random() - 0.5) * 5), 0, N - 1), bj = clamp(Math.floor((h.z - roadX(0)) / BLOCK) + Math.floor((Math.random() - 0.5) * 5), 0, N - 1);
    p.bi = bi; p.bj = bj; p.t = Math.random() * PER;
    loopAt(bi, bj, p.t, p.dir); p.x = P.x; p.z = P.z; p.yaw = P.yaw;
    if (Math.hypot(p.x - h.x, p.z - h.z) < (g.loaded ? 45 : 8)) { freePed(g, p); continue; }
    n++;
  }
  const hv = g.foot ? 0 : Math.hypot(h.vx, h.vz), hr = g.foot ? 0 : g.rideR, hfx = Math.sin(h.yaw), hfz = Math.cos(h.yaw), hl = g.rideHalf;
  for (const p of g.peds) {
    if (!p.on) continue;
    const pool = p.slot >= 10000 ? g.pedP2 : g.pedP, slot = p.slot % 10000;
    let pose = 0, stride = 0, rx = 0;
    if (p.state === 2) {
      // tumbling, then lying there a moment
      p.st -= dt;
      p.vy -= 24 * dt; p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt;
      if (p.y <= 0) { p.y = 0; p.vy = 0; const f = Math.exp(-dt * 6); p.vx *= f; p.vz *= f; p.spin *= Math.exp(-dt * 5); }
      p.yaw += p.spin * dt;
      if (g.city.collide(p.x, p.z, 0.4, out, p.y) > 0) { p.x = out.x; p.z = out.z; p.vx *= -0.3; p.vz *= -0.3; }
      rx = p.y > 0.05 ? -1.2 - Math.min(1, Math.abs(p.vy) * 0.1) : -1.5; pose = 5;
      if (p.st <= 0) { p.state = 3; p.st = 0.7; }
    } else if (p.state === 3) {
      p.st -= dt; rx = -1.5 * Math.max(0, p.st / 0.7); pose = 5;
      if (p.st <= 0) { const [bi, bj, t] = nearestLoop(p.x, p.z); p.bi = bi; p.bj = bj; p.t = t; p.state = 1; p.st = 3; p.fx = h.x; p.fz = h.z; p.speed = 5.5; }
    } else if (p.state === 4) {
      // waiting: shifting from foot to foot, glancing up the road; the stranded ones wave their arms
      p.st += dt; p.x += (p.fx - p.x) * Math.min(1, dt * 3); p.z += (p.fz - p.z) * Math.min(1, dt * 3);
      p.ph += dt * (p.wave ? 7 : 0.8);
      stride = p.wave ? 0.5 : 0.08; pose = p.wave ? 1 : 0;
      rx = 0;
    } else if (p.state === 5 || p.state === 6) {
      // walking to the open door (and climbing aboard), or from it to the sidewalk
      p.st += dt;
      if (p.st < 0) { stride = 0.08; pose = 0; p.ph += dt; }
      else {
        if (p.state === 5) { g.doorPoint(p.x, p.z, 0); p.fx = DOOR.x; p.fz = DOOR.z; }
        const dx = p.fx - p.x, dz = p.fz - p.z, d = Math.hypot(dx, dz);
        if (d < 0.5) {
          if (p.state === 5) { freePed(g, p); g.boarded(); continue; }
          const [bi, bj, t] = nearestLoop(p.x, p.z); p.bi = bi; p.bj = bj; p.t = t; p.state = 0; p.speed = 1.2 + Math.random() * 0.6; p.stop = -1;
        } else {
          const s2 = Math.min(d, p.speed * dt); p.x += (dx / d) * s2; p.z += (dz / d) * s2;
          p.yaw += angDiff(p.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 10);
          p.ph += p.speed * dt * 3.2; stride = 0.75; pose = 0;
        }
      }
    } else {
      // walking the loop (or running it, away from trouble)
      if (p.state === 1) {
        p.st -= dt;
        // run the way round the loop that leads away
        loopAt(p.bi, p.bj, p.t, 1); const ax = Math.sin(P.yaw), az = Math.cos(P.yaw);
        p.dir = (ax * (P.x - p.fx) + az * (P.z - p.fz)) >= 0 ? 1 : -1;
        if (p.st <= 0) { p.state = 0; p.speed = 1.2 + Math.random() * 0.7; }
      }
      p.t += p.dir * p.speed * dt;
      loopAt(p.bi, p.bj, p.t, p.dir);
      // ease onto the loop (after a fall, or a driver who just jumped out)
      const k = Math.min(1, dt * (p.state === 1 ? 3 : 6));
      p.x += (P.x - p.x) * k; p.z += (P.z - p.z) * k;
      p.yaw += angDiff(p.yaw, P.yaw) * Math.min(1, dt * 10);
      p.ph += p.speed * dt * (p.state === 1 ? 2.4 : 3.6);
      stride = p.state === 1 ? 1 : clamp(p.speed / 2, 0.45, 0.8); pose = p.state === 1 ? 1 : 0;
      // a car coming at them: run (or get knocked over)
      if (!g.foot && hv > 4) {
        // the nearest point on the bus's spine
        const t2 = clamp((p.x - h.x) * hfx + (p.z - h.z) * hfz, -hl, hl), sx = h.x + hfx * t2, sz = h.z + hfz * t2;
        const dx = p.x - sx, dz = p.z - sz, d = Math.hypot(dx, dz);
        if (d < hr + 0.7 && h.y < 2) {
          const s = Math.min(hv, 30); knockPed(g, p, h.vx * 0.8 + (dx / (d || 1)) * 4, h.vz * 0.8 + (dz / (d || 1)) * 4, 3 + s * 0.22);
          g.pedHit(p);
        } else if (d < 14 && p.state === 0 && (h.vx * dx + h.vz * dz) > 0) { p.state = 1; p.st = 2.5; p.fx = h.x; p.fz = h.z; p.speed = 5.5; }
      }
      // other fast cars that jump the curb
      if (p.state === 0 && Math.random() < 0.2) for (const c of g.cars) if (c.on && c.wreck <= 0 && Math.abs(c.speed) > 6 && Math.abs(c.x - p.x) < 4 && Math.abs(c.z - p.z) < 4) { knockPed(g, p, Math.sin(c.yaw) * c.speed * 0.6, Math.cos(c.yaw) * c.speed * 0.6, 4); break; }
      // you on foot: they step round you
      if (g.foot) { const dx = p.x - h.x, dz = p.z - h.z, d = Math.hypot(dx, dz); if (d < 0.9 && d > 0.01) { p.x = h.x + (dx / d) * 0.9; p.z = h.z + (dz / d) * 0.9; } }
    }
    pool.place(slot, p.x, p.y + (p.state === 2 || p.state === 3 ? 0.15 : 0), p.z, p.yaw, rx, 0);
    pool.effects(slot, p.ph, stride, pose, 0);
  }
}
