// Afterglow Drive: combat. Your gun finds the nearest threat by itself — rival crew cars, police and army vehicles,
// choppers and drones, hideouts, the armored train's wagons, the boss — and fires whatever you carry: the street
// pistol, an SMG, a shotgun, a rifle, homing rockets, a rail gun that pierces a line of cars, a tesla arc that chains
// lightning, air-burst shells, a minigun and a melting laser. In a car you shoot out of the window; in a tank the
// cannon and its machine gun do the work. Bombs: grenades, sticky bombs, EMP, cluster bombs, mines, shockwaves, fire
// bombs and air strikes. The rival crew and the police shoot back from cars, choppers, drones, turrets and tanks;
// heavy hits are shown first as red rings on the road so you can dodge. Explosions throw cars, knock people over and
// chain into each other.
import { CAR_INFO } from "./models";
import { crushCivil } from "./drive";
import { addHeat } from "./police";
import { knockPed, panicAt } from "./peds";
import { SUPER_GUN, TANK_GUN, TANK_MG, bombOf, type BombDef, type Gun } from "./gear";
import { angDiff, clamp } from "./rng";
import { sfx, type AgSfx } from "./sound";
import type { Air, BombObj, Car, Raid, Shot } from "./types";
import type { Game } from "./game";

const out = { x: 0, z: 0, nx: 0, nz: 0 };
const COL = new Map<string, number>();
const hex = (s: string) => { let v = COL.get(s); if (v === undefined) { v = parseInt(s.slice(1), 16); COL.set(s, v); } return v; };
export const hostile = (c: Car) => c.on && c.wreck <= 0 && (c.role === "gang" || c.role === "lt" || c.role === "target" || c.role === "convoy" || c.role === "cop");

// the current auto-aim target
let tKind = 0, tIdx = -1, tId = 0, retarget = 0, barrel = 1, gunSndT = 0, beamSndT = 0, hurtT = 0, mgCD = 0, panicT = 0;
const T = { x: 0, y: 0, z: 0, vx: 0, vz: 0 };

function targetPos(g: Game): boolean {
  if (tKind === 1) { const c = g.cars[tIdx]; if (!c || c.id !== tId || !hostile(c)) return false; T.x = c.x; T.y = c.y + CAR_INFO[c.kind].H * 0.55; T.z = c.z; T.vx = Math.sin(c.yaw) * c.speed + c.kvx; T.vz = Math.cos(c.yaw) * c.speed + c.kvz; return true; }
  if (tKind === 2) { const a = g.air[tIdx]; if (!a || !a.on || a.dead > 0) return false; T.x = a.x; T.y = a.y; T.z = a.z; T.vx = a.vx; T.vz = a.vz; return true; }
  if (tKind === 3) { const r = g.raids[tIdx]; if (!r || !r.on) return false; T.x = r.x; T.y = r.y + 1.6; T.z = r.z; T.vx = 0; T.vz = 0; return true; }
  if (tKind === 4) { const b = g.boss; if (!b.on || b.hp <= 0) return false; T.x = b.x; T.y = b.y + b.aimY; T.z = b.z; T.vx = b.vx; T.vz = b.vz; return true; }
  if (tKind === 5) { const w = g.train.wagons[tIdx]; if (!w || !w.alive || !g.train.armored) return false; T.x = w.x; T.y = g.railY + 2.2; T.z = w.z; T.vx = Math.sin(w.yaw) * g.train.speed; T.vz = Math.cos(w.yaw) * g.train.speed; return true; }
  return false;
}
function pickTarget(g: Game, range: number, airK: number) {
  const h = g.hero, fy = g.foot ? h.yaw * 0.5 + g.camYaw * 0.5 : g.camYaw;
  let best = Infinity; tKind = 0; tIdx = -1;
  const consider = (kind: number, idx: number, id: number, x: number, y: number, z: number, bonus: number, los: boolean) => {
    const dx = x - h.x, dz = z - h.z, d = Math.hypot(dx, dz, (y - h.y) * 0.5);
    if (d > range) return;
    const ang = Math.abs(angDiff(fy, Math.atan2(dx, dz)));
    const s = d + ang * 22 - bonus;
    if (s >= best) return;
    if (los && g.city.blocked(h.x, h.z, x, z, Math.max(2.5, y))) return;
    best = s; tKind = kind; tIdx = idx; tId = id;
  };
  if (g.boss.on && g.boss.hp > 0) consider(4, 0, 0, g.boss.x, g.boss.y + g.boss.aimY, g.boss.z, 30, !g.boss.air);
  // the police only once they shoot at you (three stars and up), and after the crews
  const copsOk = g.heat >= 3;
  for (let i = 0; i < g.cars.length; i++) { const c = g.cars[i]; if (hostile(c) && (c.role !== "cop" || copsOk)) consider(1, i, c.id, c.x, c.y + 1, c.z, c.role === "target" || c.role === "lt" ? 18 : c.role === "convoy" ? 10 : c.role === "cop" ? -10 : 0, true); }
  for (let i = 0; i < g.air.length; i++) { const a = g.air[i]; if (a.on && a.dead <= 0 && (!a.cop || copsOk || g.phase.kind === "drones")) consider(2, i, 0, a.x, a.y, a.z, airK > 1.5 ? 25 : 6, false); }
  for (let i = 0; i < g.raids.length; i++) { const r = g.raids[i]; if (r.on) consider(3, i, 0, r.x, r.y + 1.5, r.z, r.kind === "turret" ? 8 : 0, true); }
  if (g.train.armored) for (let i = 0; i < g.train.wagons.length; i++) { const w = g.train.wagons[i]; if (w.alive && i < 8) consider(5, i, 0, w.x, g.railY + 2.2, w.z, 12, false); }
}

// ---------------------------------------------------------------- your weapons
export function heroWeapons(g: Game, dt: number) {
  const h = g.hero, m = g.man;
  if (g.mode !== "play" && g.mode !== "attract") { m.aiming = false; return; }
  const tank = !g.foot && g.ride.tank;
  const gun: Gun = tank ? TANK_GUN : g.powers.super > 0 ? SUPER_GUN : g.gun;
  const rate = gun.rate * (tank ? 1 : (1 + g.up("rate") * 0.07)) * (g.powers.rapid > 0 ? 1.7 : 1) * (!g.foot && !tank && !g.ride.mg ? 0.85 : 1);
  retarget -= dt;
  if (retarget <= 0 || !targetPos(g)) { retarget = 0.15; pickTarget(g, gun.range, gun.air); }
  const has = targetPos(g);
  // the muzzle: your hand on foot, the window or roof gun in a car, the turret on a tank
  const mx = h.x + Math.sin(h.yaw) * (g.foot ? 0 : g.heroCar.info.turretZ), my = h.y + (g.foot ? 1.3 : g.turretTop), mz = h.z + Math.cos(h.yaw) * (g.foot ? 0 : g.heroCar.info.turretZ);
  let want = h.yaw;
  if (has) want = Math.atan2(T.x - mx, T.z - mz);
  else if (g.lookBack) want = h.yaw + Math.PI;
  const slew = tank ? 2.4 : g.foot ? 20 : 14;
  h.gunYaw += clamp(angDiff(h.gunYaw, want), -slew * dt, slew * dt);
  m.aiming = g.foot && has && Math.hypot(T.x - mx, T.z - mz) < gun.range;
  m.aimYaw = h.gunYaw;
  h.gunCD -= dt; if (h.gunCD < -0.05) h.gunCD = -0.05;
  const fire = (g.autoFire || g.mode === "attract" || g.autopilot) ? has : g.fireHeld;
  // a tank's coaxial machine gun chatters at anything close
  if (tank && fire && has) { mgCD -= dt; if (mgCD <= 0 && Math.abs(angDiff(h.gunYaw, want)) < 0.3) { mgCD = 1 / TANK_MG.rate; shootGun(g, TANK_MG, TANK_MG.dmg * g.dmgK(), mx, my, mz, true, has); } }
  if (!fire || h.gunCD > 0) return;
  const err = has ? Math.abs(angDiff(h.gunYaw, want)) : 0;
  if (err > (tank ? 0.12 : 0.35)) return;
  h.gunCD += 1 / rate;
  const dmg = gun.dmg * g.dmgK() * (!g.foot && g.ride.mg && !tank ? 1.3 : 1);
  if (g.mode === "play" && (panicT -= 1) <= 0) { panicT = 6; panicAt(g, h.x, h.z, 30); }
  if (tank) { g.shake = Math.max(g.shake, 0.35); g.heroCar.recoil = 1; g.snd("cannon", h.x, h.z, 1); }
  shootGun(g, gun, dmg, mx, my, mz, has, has);
}
/** one trigger pull of a gun from a muzzle toward the auto-aim target (or straight ahead) */
function shootGun(g: Game, gun: Gun, dmg: number, mx: number, my: number, mz: number, loudSnd: boolean, has: boolean) {
  const h = g.hero, rate = gun.rate;
  const sx = Math.sin(h.gunYaw), sz = Math.cos(h.gunYaw);
  // where to aim: lead a moving target
  let ax: number, ay: number, az: number;
  if (has) {
    const d = Math.hypot(T.x - mx, T.z - mz), tt = gun.speed > 0 ? d / gun.speed : 0;
    ax = T.x + T.vx * tt; ay = T.y; az = T.z + T.vz * tt;
  } else { ax = mx + sx * gun.range; ay = my - 0.6; az = mz + sz * gun.range; }
  const loud = g.mode !== "attract" && loudSnd;
  if (gun.beam) { // the laser: a beam that burns through
    beamHit(g, mx, my, mz, ax, ay, az, gun, dmg, 0.42, 0.07);
    if (loud && (beamSndT -= 1 / rate) <= 0) { beamSndT = 0.16; sfx("laser", { gain: 0.5 }); }
    return;
  }
  if (gun.chain > 0) { tesla(g, mx, my, mz, gun, dmg); if (loud) sfx("tesla", { gain: 0.6, rate: 0.9 + Math.random() * 0.2 }); return; }
  if (gun.pierce > 0 && gun.speed > 300) { beamHit(g, mx, my, mz, ax, ay, az, gun, dmg, 0.55, 0.2); if (loud) sfx("rail", { gain: 0.8 }); g.shake = Math.max(g.shake, 0.12); return; }
  const dx = ax - mx, dy = ay - my, dz = az - mz, dl = Math.hypot(dx, dy, dz) || 1;
  barrel = -barrel;
  const off = g.foot ? 0.4 : 0.32, ox = Math.cos(h.gunYaw) * off * (g.foot ? -1 : barrel), oz = -Math.sin(h.gunYaw) * off * (g.foot ? -1 : barrel);
  const kind: 0 | 1 | 2 = gun.home > 1 ? 1 : 0;
  const fwd = g.foot ? 0.6 : g.ride.tank ? 4.6 : 2.2;
  for (let p = 0; p < gun.pellets; p++) {
    const sp = gun.spread, rx = (Math.random() - 0.5) * sp * 2, ry = (Math.random() - 0.5) * sp, rz = (Math.random() - 0.5) * sp * 2;
    const vx = (dx / dl + rx) * gun.speed, vy = (dy / dl + ry) * gun.speed, vz = (dz / dl + rz) * gun.speed;
    fireShot(g, mx + ox + sx * fwd, my, mz + oz + sz * fwd, vx, vy, vz, dmg, true, kind, gun.splash, gun.home, gun.air, gun.pierce, hex(gun.color), gun.size, gun.range / gun.speed * 1.15);
  }
  g.fire.spawn(mx + sx * (fwd + 0.4) + ox, my, mz + sz * (fwd + 0.4) + oz, sx * 4, 0, sz * 4, 0.06, gun.size * 3.2, gun.size * 1.5, hex(gun.color), 1);
  if (loud && gun !== TANK_GUN) { gunSndT -= 1 / rate; if (gunSndT <= 0) { gunSndT = gun.rate > 12 ? 0.075 : 0; sfx(gun.sfx as AgSfx, { gain: gun.rate > 12 ? 0.42 : 0.55, rate: 0.95 + Math.random() * 0.1 }); } }
}
/** a straight beam: damages everything near the line (rail lance, laser) */
function beamHit(g: Game, x0: number, y0: number, z0: number, ax: number, ay: number, az: number, gun: Gun, dmg: number, w: number, t: number) {
  const dx = ax - x0, dy = ay - y0, dz = az - z0, dl = Math.hypot(dx, dy, dz) || 1, ux = dx / dl, uy = dy / dl, uz = dz / dl;
  let len = gun.range, hits = 0;
  // stop at the first building
  for (let s = 4; s < gun.range; s += 4) { const x = x0 + ux * s, z = z0 + uz * s, y = y0 + uy * s; if (y < 0) { len = s; break; } if (g.city.collide(x, z, 0.05, out, y) > 0) { len = s; break; } }
  const max = gun.pierce + 1;
  for (const c of g.cars) {
    if (!hostile(c) || hits >= max) continue;
    const px = c.x - x0, pz = c.z - z0, al = px * ux + pz * uz; if (al < 0 || al > len) continue;
    const perp = Math.abs(px * uz - pz * ux); if (perp > c.r * 0.8 + 0.6) continue;
    damageCar(g, c, dmg, gun.beam ? "Melted" : "Railed", true); hits++;
    if (Math.random() < 0.5) g.sparks.spawn(c.x, c.y + 1.2, c.z, (Math.random() - 0.5) * 8, 4, (Math.random() - 0.5) * 8, 0.3, 0.6, 0.1, hex(gun.color), 1, 18);
  }
  for (const a of g.air) {
    if (!a.on || a.dead > 0 || hits >= max) continue;
    const px = a.x - x0, py = a.y - y0, pz = a.z - z0, al = px * ux + py * uy + pz * uz; if (al < 0 || al > gun.range) continue;
    const qx = px - ux * al, qy = py - uy * al, qz = pz - uz * al; if (qx * qx + qy * qy + qz * qz > 9) continue;
    damageAir(g, a, dmg * gun.air); hits++;
  }
  for (const r of g.raids) {
    if (!r.on || hits >= max) continue;
    const px = r.x - x0, pz = r.z - z0, al = px * ux + pz * uz; if (al < 0 || al > len + 3) continue;
    if (Math.abs(px * uz - pz * ux) > 3.2) continue;
    damageRaid(g, r, dmg); hits++;
  }
  if (g.boss.on && g.boss.hp > 0) { const b = g.boss, px = b.x - x0, pz = b.z - z0, al = px * ux + pz * uz; if (al > 0 && al < gun.range + 4 && Math.abs(px * uz - pz * ux) < b.r + 1) g.boss.damage(dmg); }
  if (g.train.armored) for (let k = 0; k < g.train.wagons.length && hits < max; k++) { const w = g.train.wagons[k]; if (!w.alive) continue; const px = w.x - x0, py = g.railY + 2 - y0, pz = w.z - z0, al = px * ux + py * uy + pz * uz; if (al < 0 || al > gun.range) continue; const qx = px - ux * al, qy = py - uy * al, qz = pz - uz * al; if (qx * qx + qy * qy + qz * qz < 16) { g.train.damage(k, dmg); hits++; } }
  addBeam(g, x0, y0, z0, x0 + ux * len, y0 + uy * len, z0 + uz * len, hex(gun.color), w, t);
}
/** lightning that jumps from the target to the next nearest, and on */
function tesla(g: Game, x0: number, y0: number, z0: number, gun: Gun, dmg: number) {
  let px = x0, py = y0, pz = z0, last = -1;
  if (!targetPos(g)) return;
  let cx = T.x, cy = T.y, cz = T.z;
  for (let k = 0; k <= gun.chain; k++) {
    addBeam(g, px, py, pz, cx, cy, cz, hex(gun.color), 0.28, 0.12);
    g.sparks.spawn(cx, cy, cz, 0, 2, 0, 0.25, 1.4, 0.2, 0xbfe4ff, 1);
    // damage what's there
    let hitIdx = -1;
    for (let i = 0; i < g.cars.length; i++) { const c = g.cars[i]; if (hostile(c) && Math.abs(c.x - cx) < 3 && Math.abs(c.z - cz) < 3) { damageCar(g, c, dmg, "Zapped", true); hitIdx = i; break; } }
    if (hitIdx < 0) { for (const a of g.air) if (a.on && a.dead <= 0 && Math.abs(a.x - cx) < 3 && Math.abs(a.z - cz) < 3 && Math.abs(a.y - cy) < 3) { damageAir(g, a, dmg * gun.air); break; } for (const r of g.raids) if (r.on && Math.abs(r.x - cx) < 3 && Math.abs(r.z - cz) < 3) { damageRaid(g, r, dmg); break; } if (g.boss.on && Math.hypot(g.boss.x - cx, g.boss.z - cz) < g.boss.r + 2) g.boss.damage(dmg); const wk = g.train.hit(cx, cy, cz, 2); if (wk >= 0) g.train.damage(wk, dmg); }
    last = hitIdx;
    // the next link
    let best = 16, nx = 0, ny = 0, nz = 0, found = false;
    for (let i = 0; i < g.cars.length; i++) { const c = g.cars[i]; if (i === last || !hostile(c)) continue; const d = Math.hypot(c.x - cx, c.z - cz); if (d < best && d > 1) { best = d; nx = c.x; ny = c.y + 1; nz = c.z; found = true; } }
    if (!found) break;
    px = cx; py = cy; pz = cz; cx = nx; cy = ny; cz = nz;
  }
}
export function addBeam(g: Game, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: number, w: number, t: number) {
  const b = g.beams.find((q) => !q.on) ?? g.beams[0];
  b.on = true; b.x0 = x0; b.y0 = y0; b.z0 = z0; b.x1 = x1; b.y1 = y1; b.z1 = z1; b.c.setHex(color); b.w = w; b.t = t;
}
/** one projectile; mine = yours */
export function fireShot(g: Game, x: number, y: number, z: number, vx: number, vy: number, vz: number, dmg: number, mine: boolean, kind: 0 | 1 | 2 | 3, splash: number, home: number, air: number, pierce: number, color: number, size: number, life: number, tx = 0, tz = 0) {
  let s: Shot | undefined; for (const q of g.shots) if (!q.on) { s = q; break; }
  if (!s) return null;
  s.on = true; s.x = x; s.y = y; s.z = z; s.vx = vx; s.vy = vy; s.vz = vz; s.dmg = dmg; s.mine = mine; s.kind = kind; s.splash = splash; s.home = home; s.air = air; s.pierce = pierce; s.col.setHex(color); s.size = size; s.life = life; s.tx = tx; s.tz = tz; s.hitId = -1;
  return s;
}

// ---------------------------------------------------------------- damage
export function damageCar(g: Game, c: Car, dmg: number, how: string, byHero: boolean) {
  if (!c.on || c.wreck > 0) return;
  c.flash = 1;
  if (c.role === "traffic" || c.role === "parked") return;
  c.hp -= dmg;
  if (c.role === "cop" && byHero) addHeat(g, 0.004);
  if (c.role === "target" && c.hp > 0) {
    // the getaway car spills its loot as it's hit
    const step = c.max * 0.15; if (c.max - c.hp >= (c.bonus + 1) * step) { c.bonus++; g.addPick("cash", c.x - Math.sin(c.yaw) * 3, c.z - Math.cos(c.yaw) * 3, 25, null, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, 8); }
  }
  if (c.hp <= 0) wreckCar(g, c, how, byHero);
}
function wreckCar(g: Game, c: Car, how: string, byHero: boolean) {
  c.wreck = 0.01; c.hp = 0; c.vy = 5 + Math.random() * 3; c.spin = (Math.random() - 0.5) * 5; c.speed *= 0.5; c.stun = 0; c.burn = 0;
  explode(g, c.x, 1.2, c.z, 6.5, 30 * g.phase.heat * 0.6, true, c.role !== "gang");
  if (c.role === "cop" && byHero) addHeat(g, c.turretSlot >= 0 ? 0.35 : 0.16);
  if (byHero) g.takedown(c, how);
  g.carWrecked(c);
}
export function damageHero(g: Game, dmg: number, sx: number, sz: number, physical = false) {
  const h = g.hero, m = g.man;
  if (g.mode !== "play" || h.inv > 0 || dmg <= 0) return;
  if (g.powers.shield > 0) { g.sparks.spawn(h.x + (sx - h.x) * 0.3, h.y + 1.4, h.z + (sz - h.z) * 0.3, 0, 2, 0, 0.3, 2.4, 0.4, 0x5ad8ff, 1); return; }
  if (g.bot) dmg *= 0.75;
  g.shake = Math.max(g.shake, Math.min(0.5, dmg / 70));
  hurtT -= 1;
  if (hurtT <= 0) { hurtT = 4; g.ev({ k: "hurt" }); if (!physical) g.snd(g.foot ? "hit" : "hit_armor", h.x, h.z, 0.6); }
  if (g.foot) {
    // on foot you take the hit yourself (bullets hurt a person more than a car)
    m.hp -= dmg * 0.6; m.flash = Math.min(1, m.flash + 0.7);
    if (m.hp <= 0) { m.hp = 0; g.heroWasted(); }
  } else {
    h.hp -= dmg; h.flash = Math.min(1, h.flash + 0.6);
    if (h.hp <= 0) { h.hp = 0; g.rideWrecked(); }
  }
}
export function damageAir(g: Game, a: Air, dmg: number) {
  if (!a.on || a.dead > 0) return;
  a.hp -= dmg; a.flash = 1;
  if (a.hp <= 0) { a.dead = 0.01; a.vy = 0; if (a.cop) addHeat(g, 0.35); g.airDown(a); g.snd("boom", a.x, a.z, 0.8); for (let k = 0; k < 14; k++) g.fire.spawn(a.x, a.y, a.z, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, 0.6, 2.4, 0.6, 0xffa040, 1, 0, 2); }
}
export function damageRaid(g: Game, r: Raid, dmg: number) {
  if (!r.on) return;
  r.hp -= dmg; r.flash = 1;
  if (r.hp <= 0) {
    // gone first, then the blast (its blast may set off the next hideout, never itself again)
    const x = r.x, z = r.z;
    for (let k = 0; k < 10; k++) { const a = Math.random() * 6.28, s = 4 + Math.random() * 7; g.addPick("coin", x, z, 14, null, Math.cos(a) * s, Math.sin(a) * s, 8 + Math.random() * 5); }
    g.raidDown(r);
    g.freeRaid(r);
    explode(g, x, 1.5, z, 11, 60, true, true);
  }
}
/** a blast: fire, smoke, sparks, a shock ring, sound and shake; mine = it hurts the gang, else it hurts you */
export function explode(g: Game, x: number, y: number, z: number, r: number, dmg: number, mine: boolean, big: boolean) {
  const n = Math.min(big ? 30 : 16, Math.round(5 + r * 2.4)) * (g.low ? 0.6 : 1);
  for (let k = 0; k < n; k++) g.fire.spawn(x + (Math.random() - 0.5) * r * 0.4, y + Math.random() * 1.5, z + (Math.random() - 0.5) * r * 0.4, (Math.random() - 0.5) * r * 1.8, 2 + Math.random() * r * 1.2, (Math.random() - 0.5) * r * 1.8, 0.45 + Math.random() * 0.4, r * 0.55, r * 0.12, Math.random() < 0.5 ? 0xffa040 : 0xffd870, 1, -2, 3.2);
  for (let k = 0; k < n * 0.35; k++) g.smoke.spawn(x + (Math.random() - 0.5) * r * 0.6, y + Math.random() * 2, z + (Math.random() - 0.5) * r * 0.6, (Math.random() - 0.5) * 4, 2 + Math.random() * 3, (Math.random() - 0.5) * 4, 1.3 + Math.random() * 0.8, r * 0.35, r * 0.75, 0x3a3a40, 0.45, -0.5, 1);
  for (let k = 0; k < n * 0.5; k++) g.sparks.spawn(x, y + 0.5, z, (Math.random() - 0.5) * r * 4, Math.random() * r * 2.4, (Math.random() - 0.5) * r * 4, 0.6 + Math.random() * 0.4, 0.5, 0.1, 0xffe0a0, 1, 20);
  const s = g.shocks.find((q) => !q.on); if (s) { s.on = true; s.x = x; s.y = 0; s.z = z; s.t = 0; s.r = r * 1.7; s.c.setHex(mine ? 0xffb860 : 0xff5a3a); }
  g.snd(big ? "boom_big" : "boom", x, z, big ? 1 : 0.75, 0.9 + Math.random() * 0.2);
  const h = g.hero, dh = Math.hypot(x - h.x, z - h.z);
  if (dh < 45) g.shake = Math.max(g.shake, (big ? 0.75 : 0.35) * (1 - dh / 45));
  if (big) g.city.propsNear(x, z, r * 0.6, (p) => { g.city.smash(p); if (mine) g.havoc(2, ""); });
  // people nearby are knocked over, people further off run
  if (y < 4) for (const p of g.peds) if (p.on && p.state < 2) { const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); if (d < r * 1.1) knockPed(g, p, (dx / (d || 1)) * 9, (dz / (d || 1)) * 9, 6); }
  if (g.mode === "play") panicAt(g, x, z, r * 4 + 10);
  if (dmg <= 0) return;
  if (mine) {
    for (const c of g.cars) {
      if (!c.on || Math.abs(c.y - y) > r + 2) continue;
      const dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz), rr = r + c.r * 0.6; if (d > rr) continue;
      const f = 1 - (d / rr) * 0.5, kick = (big ? 16 : 9) * f / Math.max(0.6, c.mass);
      if (c.role !== "parked") { c.kvx += (dx / (d || 1)) * kick; c.kvz += (dz / (d || 1)) * kick; c.vy = Math.max(c.vy, (big ? 6 : 3) * f / Math.max(0.8, c.mass)); c.spin += (Math.random() - 0.5) * 4 * f; }
      if (hostile(c)) damageCar(g, c, dmg * f, "Blast", true);
      else { c.flash = 1; if (c.wreck <= 0 && (c.role === "traffic" || c.role === "parked")) { c.hp -= dmg * f * 1.5; if (c.hp <= 0) crushCivil(g, c); } }
    }
    if (g.train.armored && y > g.railY - r) for (let k = 0; k < g.train.wagons.length; k++) { const w = g.train.wagons[k]; if (w.alive && Math.hypot(w.x - x, w.z - z, (g.railY + 2 - y) * 0.7) < r + 5) g.train.damage(k, dmg * 0.8); }
    for (const a of g.air) { if (!a.on || a.dead > 0) continue; const d = Math.hypot(a.x - x, a.y - y, a.z - z); if (d < r * 1.3) damageAir(g, a, dmg * (1 - d / (r * 2.6))); }
    for (const q of g.raids) { if (!q.on) continue; const d = Math.hypot(q.x - x, q.z - z); if (d < r + 2.5) damageRaid(g, q, dmg * (1 - d / (r * 2 + 5))); }
    if (g.boss.on && g.boss.hp > 0) { const d = Math.hypot(g.boss.x - x, g.boss.z - z); if (d < r + g.boss.r && Math.abs(g.boss.y - y) < r + 6) g.boss.damage(dmg * (1 - d / ((r + g.boss.r) * 2))); }
  } else if (dh < r + 1.5 && Math.abs(h.y - y) < r + 1) {
    damageHero(g, dmg * (1 - (dh / (r + 1.5)) * 0.5), x, z);
    const k = 6 * (1 - dh / (r + 1.5)); h.vx += ((h.x - x) / (dh || 1)) * k; h.vz += ((h.z - z) / (dh || 1)) * k;
  }
}

// ---------------------------------------------------------------- bombs
export function freeBomb(g: Game, b: BombObj) { if (b.slot >= 0) (b.pool === 1 ? g.barrierP : g.bombP).put(b.slot); b.slot = -1; b.pool = 0; b.on = false; }
function newBomb(g: Game, def: BombDef, x: number, y: number, z: number, pool: 0 | 1 | 2) {
  const b = g.bombs.find((q) => !q.on); if (!b) return null;
  b.on = true; b.def = def; b.x = x; b.y = y; b.z = z; b.vx = 0; b.vy = 0; b.vz = 0; b.t = 0; b.stick = -1; b.mine = true; b.state = 0; b.ax = 0; b.az = 0; b.life = 10; b.pool = 0; b.slot = -1;
  if (pool) { const p = pool === 1 ? g.barrierP : g.bombP; const s = p.take(); if (s >= 0) { b.slot = s; b.pool = pool; p.paint(s, "#ffffff", def.color); } }
  return b;
}
/** the nearest threat in front of you within range (for thrown bombs) */
function aimAhead(g: Game, range: number): { x: number; z: number; car: number } {
  const h = g.hero; let best = range, bx = h.x + Math.sin(h.yaw) * 26, bz = h.z + Math.cos(h.yaw) * 26, car = -1;
  for (let i = 0; i < g.cars.length; i++) { const c = g.cars[i]; if (!hostile(c) || (c.role === "cop" && g.heat < 3)) continue; const dx = c.x - h.x, dz = c.z - h.z, d = Math.hypot(dx, dz); if (d < best && Math.abs(angDiff(h.yaw, Math.atan2(dx, dz))) < 1.3) { best = d; bx = c.x + Math.sin(c.yaw) * c.speed * 0.6; bz = c.z + Math.cos(c.yaw) * c.speed * 0.6; car = i; } }
  if (car < 0 && g.boss.on && Math.hypot(g.boss.x - h.x, g.boss.z - h.z) < range) { bx = g.boss.x; bz = g.boss.z; }
  if (car < 0) for (const r of g.raids) if (r.on && Math.hypot(r.x - h.x, r.z - h.z) < best) { best = Math.hypot(r.x - h.x, r.z - h.z); bx = r.x; bz = r.z; }
  return { x: bx, z: bz, car };
}
export function dropBomb(g: Game) {
  if (g.mode !== "play") return;
  const id = g.bombSel, n = g.bombN.get(id) ?? 0, h = g.hero;
  if (n <= 0) { sfx("tick", { gain: 0.6 }); return; }
  const def = bombOf(id), k = Math.min(1.6, g.plan.k);
  const dmg = def.dmg * g.dmgK() * (1 + k * 1.5);
  g.bombN.set(id, n - 1);
  const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
  switch (def.kind) {
    case "drop": {
      const back = g.foot ? 1.2 : g.heroCar.info.L / 2 + 1.5;
      const b = newBomb(g, def, h.x - fx * back, 0, h.z - fz * back, id === "mine" ? 2 : 0); if (!b) return;
      b.state = 1; b.life = id === "mine" ? 40 : 6.5; b.ax = h.yaw; b.vx = dmg;
      sfx(id === "molotov" ? "flame" : "drop");
      break;
    }
    case "throw": {
      const a = aimAhead(g, 55), b = newBomb(g, def, h.x, h.y + (g.foot ? 1.8 : g.turretTop), h.z, 2); if (!b) return;
      const dx = a.x - h.x, dz = a.z - h.z, d = Math.hypot(dx, dz), t = clamp(d / 34, 0.45, 1.3);
      b.vx = dx / t; b.vz = dz / t; b.vy = (0.5 * 24 * t * t - 2.4) / t; b.state = 0; b.life = 3; b.ax = dmg; b.stick = -1;
      sfx("throw");
      break;
    }
    case "pulse": {
      const s = g.shocks.find((q) => !q.on); if (s) { s.on = true; s.x = h.x; s.y = h.y; s.z = h.z; s.t = 0; s.r = def.radius; s.c.setHex(hex(def.color)); }
      const s2 = g.shocks.find((q) => !q.on); if (s2) { s2.on = true; s2.x = h.x; s2.y = h.y + 1.5; s2.z = h.z; s2.t = -0.1; s2.r = def.radius * 0.7; s2.c.setHex(hex(def.color)); }
      sfx(id === "emp" ? "emp" : "shock"); g.shake = Math.max(g.shake, 0.4);
      for (let q = 0; q < 30; q++) { const a = (q / 30) * 6.28; g.sparks.spawn(h.x + Math.cos(a) * 3, h.y + 1, h.z + Math.sin(a) * 3, Math.cos(a) * def.radius * 1.6, 1, Math.sin(a) * def.radius * 1.6, 0.6, 1.2, 0.2, hex(def.color), 1); }
      for (const c of g.cars) {
        if (!c.on || c.wreck > 0) continue;
        const dx = c.x - h.x, dz = c.z - h.z, d = Math.hypot(dx, dz); if (d > def.radius) continue;
        if (!hostile(c)) { if (id === "shock" && c.role !== "parked") { c.kvx += (dx / (d || 1)) * 8; c.kvz += (dz / (d || 1)) * 8; } continue; }
        if (id === "emp") { c.stun = 4.5; c.speed *= 0.2; damageCar(g, c, dmg * 0.35, "EMP", true); }
        else { const f = 1 - d / def.radius * 0.5; c.kvx += (dx / (d || 1)) * 30 * f / c.mass; c.kvz += (dz / (d || 1)) * 30 * f / c.mass; c.vy = 7 * f / Math.max(1, c.mass * 0.7); c.spin += (Math.random() - 0.5) * 8; damageCar(g, c, dmg * f, "Shockwave", true); }
      }
      for (const a of g.air) if (a.on && a.dead <= 0 && Math.hypot(a.x - h.x, a.z - h.z) < def.radius * (id === "emp" ? 1.2 : 0.8)) damageAir(g, a, dmg * (id === "emp" && a.kind === "drone" ? 3 : 0.6));
      if (g.boss.on && Math.hypot(g.boss.x - h.x, g.boss.z - h.z) < def.radius + g.boss.r) { g.boss.damage(dmg * 0.6); if (id === "emp") g.boss.stun = 1.6; }
      for (const s3 of g.shots) if (s3.on && !s3.mine && Math.hypot(s3.x - h.x, s3.z - h.z) < def.radius * 0.6) s3.on = false;
      break;
    }
    case "call": {
      // an air strike: a jet streaks overhead and its bombs walk down the street ahead
      sfx("jet"); sfx("whistle", { delay: 0.35 });
      for (let i = 0; i < 9; i++) addWarn(g, h.x + fx * (14 + i * 10) + (Math.random() - 0.5) * 3, h.z + fz * (14 + i * 10) + (Math.random() - 0.5) * 3, def.radius, 0.9 + i * 0.13, dmg, true, 1);
      for (let q = 0; q < 26; q++) g.fire.spawn(h.x - fx * 40 + fx * q * 6, 42, h.z - fz * 40 + fz * q * 6, fx * 90, 0, fz * 90, 0.5 + q * 0.012, 3.2, 1, 0xfff0c0, 0.9);
      break;
    }
  }
}
export function addWarn(g: Game, x: number, z: number, r: number, delay: number, dmg: number, mine: boolean, kind: 0 | 1) {
  const w = g.warns.find((q) => !q.on); if (!w) return null;
  w.on = true; w.x = x; w.z = z; w.r = r; w.t = 0; w.max = delay; w.dmg = dmg; w.mine = mine; w.kind = kind;
  return w;
}
export function updateWarns(g: Game, dt: number) {
  for (const w of g.warns) {
    if (!w.on) continue;
    w.t += dt;
    if (w.t >= w.max) { w.on = false; if (w.dmg > 0) explode(g, w.x, 0.5, w.z, w.r, w.dmg, w.mine, w.r >= 8); }
  }
}
export function updateBombs(g: Game, dt: number) {
  const t = g.time;
  for (let i = 0; i < g.bombs.length; i++) {
    const b = g.bombs[i]; if (!b.on) continue;
    b.t += dt; b.life -= dt;
    const def = b.def;
    if (b.state === 0) { // thrown, in flight or stuck to a car
      if (b.stick >= 0) {
        const c = g.cars[b.stick];
        if (c && c.on) { b.x = c.x; b.z = c.z; b.y = c.y + 2; }
        if (b.life <= 1.3) { blowThrown(g, b); continue; }
      } else {
        b.vy -= 24 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        if (def.id === "sticky") for (let q = 0; q < g.cars.length; q++) { const c = g.cars[q]; if (hostile(c) && Math.abs(c.x - b.x) < c.r && Math.abs(c.z - b.z) < c.r && b.y < c.y + 3.5) { b.stick = q; b.life = 2.2; sfx("beep"); break; } }
        else if (def.id === "grenade") for (const c of g.cars) if (hostile(c) && Math.abs(c.x - b.x) < c.r && Math.abs(c.z - b.z) < c.r && b.y < c.y + 3) { b.life = 0.5; break; }
        if (b.stick < 0 && b.life > 0.6 && g.train.hit(b.x, b.y, b.z, 1) >= 0) { blowThrown(g, b); continue; }
        if (b.stick < 0 && g.boss.on && g.boss.hit(b.x, b.y, b.z, 1)) { blowThrown(g, b); continue; }
        if (b.y <= 0.4) { b.y = 0.4; b.vx = 0; b.vy = 0; b.vz = 0; if (b.life > 1.2) { b.life = 1.2; sfx("beep"); } }
        if (b.life <= 0.6 && b.stick < 0) { blowThrown(g, b); continue; }
      }
      if (b.slot >= 0) g.bombP.place(b.slot, b.x, b.y, b.z, t * 6, t * 4, 0, 0.42);
      continue;
    }
    // resting: mines and fire
    if (b.life <= 0) { freeBomb(g, b); continue; }
    const dmg = b.vx;
    if (def.id === "mine") {
      if (b.slot >= 0) g.bombP.place(b.slot, b.x, 0, b.z, b.ax, 0, 0, 0.6, 0.45, 0.6);
      if (Math.sin(t * 9) > 0.8) g.fire.spawn(b.x, 0.9, b.z, 0, 0, 0, 0.12, 1, 1, 0xff2a4a, 0.9);
      let boom = false;
      for (const c of g.cars) if (hostile(c) && Math.hypot(c.x - b.x, c.z - b.z) < 5.5) { boom = true; break; }
      if (!boom && g.boss.on && Math.hypot(g.boss.x - b.x, g.boss.z - b.z) < g.boss.r + 3) boom = true;
      if (boom) { explode(g, b.x, 0.6, b.z, def.radius, dmg, true, true); freeBomb(g, b); }
    } else if (def.id === "molotov") {
      const cx = Math.cos(b.ax), cz = -Math.sin(b.ax);
      for (let q = 0; q < 3; q++) { const o = (Math.random() - 0.5) * def.radius * 1.6; g.fire.spawn(b.x + cx * o, 0.3, b.z + cz * o, (Math.random() - 0.5), 3 + Math.random() * 3, (Math.random() - 0.5), 0.55, 1.8, 0.6, Math.random() < 0.5 ? 0xff7a1a : 0xffb02a, 0.95, -1, 1); }
      for (const c of g.cars) if (hostile(c)) { const dx = c.x - b.x, dz = c.z - b.z, al = Math.abs(dx * cx + dz * cz), ac = Math.abs(dx * cz - dz * cx); if (al < def.radius && ac < 3) { if (c.burn <= 0) damageCar(g, c, dmg * 0.4, "Torched", true); c.burn = 3; } }
      if (g.boss.on && Math.hypot(g.boss.x - b.x, g.boss.z - b.z) < def.radius + g.boss.r) g.boss.damage(dmg * dt * 0.8);
    }
  }
}
function blowThrown(g: Game, b: BombObj) {
  const def = b.def, dmg = b.ax;
  if (def.id === "cluster") {
    explode(g, b.x, b.y, b.z, def.radius, dmg, true, false);
    for (let q = 0; q < 7; q++) { const a = (q / 7) * 6.28 + Math.random() * 0.5, d = 5 + Math.random() * 6; addWarn(g, b.x + Math.cos(a) * d, b.z + Math.sin(a) * d, def.radius, 0.15 + q * 0.08, dmg, true, 1); }
    g.snd("cluster", b.x, b.z, 0.9);
  } else explode(g, b.x, b.y, b.z, def.radius, dmg, true, true);
  freeBomb(g, b);
}

// ---------------------------------------------------------------- the gang shoots back
export function gangFire(g: Game, dt: number) {
  if (g.mode !== "play") return;
  const h = g.hero, heat = g.phase.heat;
  for (const c of g.cars) {
    if (!hostile(c) || c.gun === 0 || c.stun > 0) continue;
    c.gunCD -= dt; if (c.gunCD > 0) continue;
    const dx = h.x - c.x, dz = h.z - c.z, d = Math.hypot(dx, dz);
    if (d > 62) { c.gunCD = 0.6; continue; }
    if (g.city.blocked(c.x, c.z, h.x, h.z, 2.5)) { c.gunCD = 0.5; continue; }
    const y = c.y + CAR_INFO[c.kind].H + 0.2;
    if (c.gun === 1) {
      c.gunCD = 1.5 + Math.random() * 1.2 - Math.min(0.5, heat * 0.08);
      const sp = 72, tt = d / sp, ax = h.x + h.vx * tt * 0.7, az = h.z + h.vz * tt * 0.7, ad = Math.hypot(ax - c.x, az - c.z) || 1;
      for (let q = 0; q < 3; q++) fireShot(g, c.x, y, c.z, ((ax - c.x) / ad + (Math.random() - 0.5) * 0.08) * sp, -0.6 + (Math.random() - 0.5) * 2, ((az - c.z) / ad + (Math.random() - 0.5) * 0.08) * sp, 2.6 * heat, false, 0, 0, 0, 1, 0, 0xff6a4a, 0.3, 1.2 + q * 0.04);
      g.fire.spawn(c.x, y, c.z, 0, 0, 0, 0.08, 1.4, 0.6, 0xffb060, 1);
      g.snd("enemy_mg", c.x, c.z, 0.6);
    } else if (c.gun === 3) {
      // an army tank lobs a shell: a red ring shows where it lands
      c.gunCD = 4.2 + Math.random() * 1.8 - Math.min(1, heat * 0.1);
      const tt = 1.5, tx = h.x + h.vx * tt * 0.8, tz = h.z + h.vz * tt * 0.8;
      addWarn(g, tx, tz, 7, tt, 34 * heat, false, 0);
      const mx = c.x + Math.sin(c.turret) * 4, my = c.y + 2.6, mz = c.z + Math.cos(c.turret) * 4, ddx = tx - mx, ddz = tz - mz;
      fireShot(g, mx, my, mz, ddx / tt, (0.5 * 24 * tt * tt - my) / tt, ddz / tt, 0, false, 3, 0, 0, 1, 0, 0xffb04a, 0.55, tt);
      g.fire.spawn(mx, my, mz, Math.sin(c.turret) * 6, 1, Math.cos(c.turret) * 6, 0.15, 3.5, 1, 0xffc070, 1);
      for (let q = 0; q < 6; q++) g.smoke.spawn(mx, my, mz, Math.sin(c.turret) * 4 + (Math.random() - 0.5) * 2, 1, Math.cos(c.turret) * 4 + (Math.random() - 0.5) * 2, 1, 1.5, 4, 0xb8b0a8, 0.5);
      g.snd("cannon", c.x, c.z, 0.9);
    } else {
      c.gunCD = 4 + Math.random() * 2;
      const sp = 42, tt = d / sp, ax = h.x + h.vx * tt * 0.6, az = h.z + h.vz * tt * 0.6, ad = Math.hypot(ax - c.x, az - c.z) || 1;
      fireShot(g, c.x, y, c.z, ((ax - c.x) / ad) * sp, -1, ((az - c.z) / ad) * sp, 14 * heat, false, 1, 4, 0.6, 1, 0, 0xff8a3a, 0.5, 2.2);
      g.snd("enemy_rocket", c.x, c.z, 0.7);
    }
  }
}

// ---------------------------------------------------------------- shots in flight
export function updateShots(g: Game, dt: number) {
  const h = g.hero;
  for (const s of g.shots) {
    if (!s.on) continue;
    s.life -= dt;
    if (s.life <= 0) { s.on = false; if (s.splash > 0 && s.kind !== 0) explode(g, s.x, s.y, s.z, s.splash, s.dmg * 0.6, s.mine, false); continue; }
    if (s.kind === 3) s.vy -= 24 * dt;
    // homing
    if (s.home > 0) {
      let tx = 0, ty = 0, tz = 0, found = false;
      if (s.mine) {
        let best = 45;
        for (const c of g.cars) if (hostile(c)) { const d = Math.hypot(c.x - s.x, c.z - s.z); if (d < best && (c.x - s.x) * s.vx + (c.z - s.z) * s.vz > 0) { best = d; tx = c.x; ty = c.y + 1; tz = c.z; found = true; } }
        for (const a of g.air) if (a.on && a.dead <= 0) { const d = Math.hypot(a.x - s.x, a.y - s.y, a.z - s.z); if (d < best) { best = d; tx = a.x; ty = a.y; tz = a.z; found = true; } }
        if (g.boss.on && Math.hypot(g.boss.x - s.x, g.boss.z - s.z) < best) { tx = g.boss.x; ty = g.boss.y + g.boss.aimY; tz = g.boss.z; found = true; }
      } else { tx = h.x; ty = h.y + 1; tz = h.z; found = true; }
      if (found) {
        const sp = Math.hypot(s.vx, s.vy, s.vz), dx = tx - s.x, dy = ty - s.y, dz = tz - s.z, dl = Math.hypot(dx, dy, dz) || 1, k = Math.min(1, s.home * dt);
        s.vx += (dx / dl * sp - s.vx) * k; s.vy += (dy / dl * sp - s.vy) * k; s.vz += (dz / dl * sp - s.vz) * k;
      }
    }
    s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
    // the ground and buildings
    if (s.y <= 0.15) { s.on = false; if (s.splash > 0) explode(g, s.x, 0.4, s.z, s.splash, s.dmg, s.mine, s.kind === 3); else g.sparks.spawn(s.x, 0.2, s.z, 0, 2, 0, 0.2, 0.6, 0.1, 0xffd08a, 1); continue; }
    if (g.city.collide(s.x, s.z, 0.05, out, s.y) > 0) { s.on = false; if (s.splash > 0) explode(g, s.x, s.y, s.z, s.splash, s.dmg * 0.7, s.mine, false); else for (let q = 0; q < 3; q++) g.sparks.spawn(s.x, s.y, s.z, (Math.random() - 0.5) * 6, Math.random() * 4, (Math.random() - 0.5) * 6, 0.25, 0.5, 0.1, 0xffd08a, 1, 18); continue; }
    if (s.mine) { if (shotHits(g, s)) continue; }
    else {
      // the bus is long: the nearest point on its spine
      const hr = g.foot ? 0.85 : g.rideR + 0.2, hy = g.foot ? 2.1 : g.turretTop, hfx = Math.sin(h.yaw), hfz = Math.cos(h.yaw), tq = clamp((s.x - h.x) * hfx + (s.z - h.z) * hfz, -g.rideHalf, g.rideHalf);
      const qx = h.x + hfx * tq, qz = h.z + hfz * tq;
      if (Math.abs(s.x - qx) < hr && Math.abs(s.z - qz) < hr && s.y > h.y - 0.5 && s.y < h.y + hy && g.mode === "play") {
        s.on = false;
        if (s.splash > 0) explode(g, s.x, s.y, s.z, s.splash, s.dmg, false, false); else { damageHero(g, s.dmg, s.x, s.z); g.sparks.spawn(s.x, s.y, s.z, 0, 2, 0, 0.25, 1, 0.2, 0xffc080, 1); }
      }
    }
  }
}
function shotHits(g: Game, s: Shot): boolean {
  // flak bursts near choppers and drones
  if (s.air >= 2) for (const a of g.air) if (a.on && a.dead <= 0 && Math.hypot(a.x - s.x, a.y - s.y, a.z - s.z) < 4.5) { s.on = false; explode(g, s.x, s.y, s.z, s.splash || 4, s.dmg * s.air, true, false); return true; }
  for (const c of g.cars) {
    if (!hostile(c) || c.id === s.hitId) continue;
    if (Math.abs(c.x - s.x) > c.r || Math.abs(c.z - s.z) > c.r || s.y < c.y - 0.2 || s.y > c.y + CAR_INFO[c.kind].H + 0.5) continue;
    if (Math.hypot(c.x - s.x, c.z - s.z) > c.r * 0.92) continue;
    hitFx(g, s);
    if (s.splash > 0) explode(g, s.x, s.y, s.z, s.splash, s.dmg * 0.55, true, false);
    damageCar(g, c, s.dmg, s.kind === 1 ? "Rocketed" : "Takedown", true);
    if (s.pierce > 0) { s.pierce--; s.hitId = c.id; return false; }
    s.on = false; return true;
  }
  for (const a of g.air) {
    if (!a.on || a.dead > 0) continue;
    if (Math.abs(a.x - s.x) > 3.2 || Math.abs(a.z - s.z) > 3.2 || Math.abs(a.y - s.y) > 2.4) continue;
    hitFx(g, s); damageAir(g, a, s.dmg * s.air); if (s.splash > 0) explode(g, s.x, s.y, s.z, s.splash, s.dmg * 0.4, true, false);
    s.on = false; return true;
  }
  for (const r of g.raids) {
    if (!r.on) continue;
    const rr = r.kind === "shack" ? 4.2 : r.kind === "stash" ? 2.6 : 2.2, hh = r.kind === "mast" ? 14 : r.kind === "shack" ? 4.6 : 3;
    if (Math.abs(r.x - s.x) > rr || Math.abs(r.z - s.z) > rr || s.y > r.y + hh) continue;
    hitFx(g, s); damageRaid(g, r, s.dmg); if (s.splash > 0) explode(g, s.x, s.y, s.z, s.splash, s.dmg * 0.4, true, false);
    s.on = false; return true;
  }
  const wk = g.train.hit(s.x, s.y, s.z, 0.3);
  if (wk >= 0) { hitFx(g, s); g.train.damage(wk, s.dmg); if (s.splash > 0) explode(g, s.x, s.y, s.z, s.splash, s.dmg * 0.4, true, false); s.on = false; return true; }
  if (g.boss.on && g.boss.hp > 0 && g.boss.hit(s.x, s.y, s.z, 0.4)) {
    hitFx(g, s); g.boss.damage(s.dmg); if (s.splash > 0) explode(g, s.x, s.y, s.z, s.splash, s.dmg * 0.3, true, false);
    s.on = false; return true;
  }
  return false;
}
function hitFx(g: Game, s: Shot) {
  const n = g.low ? 2 : 4;
  for (let q = 0; q < n; q++) g.sparks.spawn(s.x, s.y, s.z, (Math.random() - 0.5) * 9 - s.vx * 0.04, Math.random() * 5, (Math.random() - 0.5) * 9 - s.vz * 0.04, 0.3, 0.5, 0.1, 0xffe0a0, 1, 18);
  if (Math.random() < 0.18) g.snd(Math.random() < 0.5 ? "hit" : "ricochet", s.x, s.z, 0.45);
}

// ---------------------------------------------------------------- choppers and drones
export function spawnAir(g: Game, kind: "chopper" | "drone", x: number, z: number, cop = false) {
  const a = g.air.find((q) => !q.on); if (!a) return null;
  const pool = kind === "chopper" ? g.chopperP : g.droneP; const slot = pool.take(); if (slot < 0) return null;
  a.on = true; a.kind = kind; a.slot = slot; a.rot = kind === "chopper" ? g.rotorP.take() : -1;
  const k = Math.min(1.6, g.plan.k);
  a.x = x; a.z = z; a.y = kind === "chopper" ? 55 : 40; a.vy = 0; a.yaw = 0; a.vx = 0; a.vz = 0; a.hp = a.max = Math.round((kind === "chopper" ? 380 : 80) * (1 + k * 2.6)); a.t = 0;
  a.gunCD = 2 + Math.random() * 2; a.rocketCD = 5 + Math.random() * 3; a.flash = 0; a.orbit = Math.random() * 6.28; a.dead = 0; a.cop = cop;
  const gc = g.plan.gangCity;
  if (cop) pool.paint(slot, kind === "chopper" ? "#f4f6fa" : "#1e2430", "#1a3a9a");
  else pool.paint(slot, kind === "chopper" ? gc.gangA : "#2a2e36", gc.gangB);
  if (a.rot >= 0) g.rotorP.paint(a.rot, "#2a2e36", "#000000");
  g.snd("chopper", x, z, 0.7);
  return a;
}
export function updateAir(g: Game, dt: number) {
  const h = g.hero, heat = g.phase ? g.phase.heat : 1, play = g.mode === "play";
  for (const a of g.air) {
    if (!a.on) continue;
    a.t += dt; a.flash = Math.max(0, a.flash - dt * 5);
    const pool = a.kind === "chopper" ? g.chopperP : g.droneP;
    if (a.dead > 0) {
      a.dead += dt; a.vy -= 16 * dt; a.y += a.vy * dt; a.x += a.vx * dt; a.z += a.vz * dt; a.yaw += dt * 6;
      if (Math.random() < 0.7) g.smoke.spawn(a.x, a.y, a.z, 0, 1, 0, 1.4, 1.4, 4, 0x2a2a2e, 0.6);
      if (Math.random() < 0.5) g.fire.spawn(a.x, a.y, a.z, 0, 1, 0, 0.3, 1.6, 0.4, 0xff8a2a, 0.9);
      if (a.y <= 0.5 || a.dead > 5) { explode(g, a.x, 0.8, a.z, a.kind === "chopper" ? 9 : 5, 60, true, a.kind === "chopper"); g.freeAir(a); continue; }
      pool.place(a.slot, a.x, a.y, a.z, a.yaw, 0.4, 0.5); pool.effects(a.slot, 0, 0, 0, Math.min(1, a.dead));
      if (a.rot >= 0) g.rotorP.place(a.rot, a.x, a.y + 1.9, a.z, a.t * 12);
      continue;
    }
    // police that lost you fly away
    if (a.t < -50 || (a.cop && g.phase && g.phase.kind !== "drones" && g.mode === "play")) { a.vx += (a.x - h.x) * dt * 0.05; a.vz += (a.z - h.z) * dt * 0.05; a.x += a.vx * dt; a.z += a.vz * dt; a.y += dt * 6; if (Math.hypot(a.x - h.x, a.z - h.z) > 260) { g.freeAir(a); continue; } pool.place(a.slot, a.x, a.y, a.z, a.yaw, 0.2, 0); if (a.rot >= 0) g.rotorP.place(a.rot, a.x, a.y + 1.9, a.z, a.t * 28 + g.time * 28); continue; }
    // fly around you
    const chop = a.kind === "chopper";
    a.orbit += dt * (chop ? 0.22 : 0.5) * (a.slot % 2 ? 1 : -1);
    const R = chop ? 36 + Math.sin(a.t * 0.3) * 6 : 20 + Math.sin(a.t * 0.9 + a.slot) * 6, H = chop ? 24 + Math.sin(a.t * 0.5) * 3 : 12 + Math.sin(a.t * 1.3 + a.slot) * 2;
    const gx = h.x + Math.cos(a.orbit) * R + h.vx * 0.8, gz = h.z + Math.sin(a.orbit) * R + h.vz * 0.8;
    const sp = chop ? 26 : 34, dx = gx - a.x, dz = gz - a.z, dl = Math.hypot(dx, dz) || 1, v = Math.min(sp, dl * 1.5);
    a.vx += ((dx / dl) * v - a.vx) * Math.min(1, dt * 2); a.vz += ((dz / dl) * v - a.vz) * Math.min(1, dt * 2);
    a.x += a.vx * dt; a.z += a.vz * dt; a.y += (H - a.y) * Math.min(1, dt * 1.2);
    const face = Math.atan2(h.x - a.x, h.z - a.z); a.yaw += angDiff(a.yaw, face) * Math.min(1, dt * 3);
    // fire
    if (play && Math.hypot(h.x - a.x, h.z - a.z) < 75) {
      a.gunCD -= dt;
      if (a.gunCD <= 0) {
        a.gunCD = chop ? 2.2 + Math.random() * 1.4 : 1.5 + Math.random();
        const n = chop ? 4 : 1, sp2 = 70;
        for (let q = 0; q < n; q++) {
          const tx = h.x + h.vx * 0.5 + (Math.random() - 0.5) * 3, tz = h.z + h.vz * 0.5 + (Math.random() - 0.5) * 3, dx2 = tx - a.x, dy2 = h.y + 0.8 - a.y, dz2 = tz - a.z, d2 = Math.hypot(dx2, dy2, dz2) || 1;
          fireShot(g, a.x, a.y - 0.8, a.z, (dx2 / d2) * sp2, (dy2 / d2) * sp2, (dz2 / d2) * sp2, (chop ? 2.4 : 2.2) * heat, false, 0, 0, 0, 1, 0, 0xffb04a, 0.3, 1.5 + q * 0.05);
        }
        g.snd("enemy_mg", a.x, a.z, 0.5);
      }
      if (chop) {
        a.rocketCD -= dt;
        if (a.rocketCD <= 0) {
          a.rocketCD = 6.5 + Math.random() * 3 - Math.min(2.5, heat * 0.4);
          // a rocket salvo: red rings first, then the shells land on them
          for (let q = 0; q < 3; q++) {
            const tx = h.x + h.vx * 1.4 + (Math.random() - 0.5) * 10, tz = h.z + h.vz * 1.4 + (Math.random() - 0.5) * 10, tt = 1.3 + q * 0.18;
            addWarn(g, tx, tz, 5, tt, 0, false, 0);
            const vy = (0 - (a.y - 1) + 0.5 * 24 * tt * tt) / tt;
            fireShot(g, a.x, a.y - 1, a.z, (tx - a.x) / tt, vy, (tz - a.z) / tt, 13 * heat, false, 3, 5, 0, 1, 0, 0xff7a3a, 0.55, tt + 0.6);
          }
          g.snd("enemy_rocket", a.x, a.z, 0.8);
        }
      }
    }
    pool.place(a.slot, a.x, a.y, a.z, a.yaw, chop ? clamp(Math.hypot(a.vx, a.vz) * 0.012, 0, 0.25) : 0, 0);
    pool.effects(a.slot, a.flash, 0, 0, 0);
    if (a.rot >= 0) g.rotorP.place(a.rot, a.x, a.y + 1.9, a.z, a.t * 28);
  }
}

// ---------------------------------------------------------------- gang hideouts
export function updateRaids(g: Game, dt: number) {
  const h = g.hero, heat = g.phase ? g.phase.heat : 1, play = g.mode === "play";
  for (const r of g.raids) {
    if (!r.on) continue;
    r.flash = Math.max(0, r.flash - dt * 5);
    const pool = g.raidP.get(r.kind)!;
    const d = Math.hypot(h.x - r.x, h.z - r.z);
    if (r.kind === "turret") {
      const want = Math.atan2(h.x - r.x, h.z - r.z);
      if (d < 80) r.aim += clamp(angDiff(r.aim, want), -dt * 2.2, dt * 2.2);
      if (play && d < 70) {
        r.cd -= dt;
        if (r.cd <= 0) {
          if (!g.city.blocked(r.x, r.z, h.x, h.z, 2.5) && Math.abs(angDiff(r.aim, want)) < 0.3) {
            r.cd = 1.8 + Math.random() * 0.8 - Math.min(0.6, heat * 0.1);
            const sp = 75, tt = d / sp, tx = h.x + h.vx * tt * 0.6, tz = h.z + h.vz * tt * 0.6, dd = Math.hypot(tx - r.x, tz - r.z) || 1;
            for (let q = 0; q < 3; q++) fireShot(g, r.x + Math.sin(r.aim) * 1.8, r.y + 2.2, r.z + Math.cos(r.aim) * 1.8, ((tx - r.x) / dd + (Math.random() - 0.5) * 0.06) * sp, -1.2, ((tz - r.z) / dd + (Math.random() - 0.5) * 0.06) * sp, 3 * heat, false, 0, 0, 0, 1, 0, 0xff5a3a, 0.34, 1.3 + q * 0.05);
            g.fire.spawn(r.x + Math.sin(r.aim) * 2.2, r.y + 2.2, r.z + Math.cos(r.aim) * 2.2, 0, 0, 0, 0.08, 1.6, 0.6, 0xffb060, 1);
            g.snd("enemy_mg", r.x, r.z, 0.6);
          } else r.cd = 0.4;
        }
      }
      pool.place(r.slot, r.x, r.y, r.z, r.aim);
    } else {
      // shacks and masts call gang cars out while you're near
      if (play && (r.kind === "shack" || r.kind === "mast") && d < 140) { r.cd -= dt; if (r.cd <= 0) { r.cd = r.kind === "mast" ? 11 : 15; g.gangFrom(r.x, r.z); } }
      pool.place(r.slot, r.x, r.y, r.z, r.ry);
    }
    pool.effects(r.slot, r.flash, 0, 0, 0);
  }
}
