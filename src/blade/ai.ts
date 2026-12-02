// Stormblade Royale's brains. Rival champions play the round like you do: they pick the nearest enemy (you, another
// rival or a monster — it's every champion for themself), close in or keep their distance by weapon, swing or shoot
// when ready, charge-dash from a few metres out, use their special power, back off when hurt, stay inside the storm,
// race you to the great chests and the crown circle. Monsters chase the nearest champion and fight their own way:
// skeletons and imps slash, wolves lunge, spiders leap, slimes hop, golems slam, bats swoop, cultists cast. Bosses run a
// loop of big moves, each shown first by red marks on the ground, and stagger at every quarter of their health.
import type { Game, Unit } from "./game";
import { WEAPONS } from "./gear";
import { sfx } from "./sound";
import type { BossKind } from "./realms";

const MOB = {
  skeleton: { range: 1.6, wind: 0.4, cd: 1.2, dmg: 10, speed: 3.2 },
  imp: { range: 1.4, wind: 0.3, cd: 1.0, dmg: 8, speed: 4.2 },
  wolf: { range: 3.2, wind: 0.45, cd: 1.6, dmg: 12, speed: 5.2 },
  cultist: { range: 11, wind: 0.7, cd: 2.2, dmg: 12, speed: 2.6 },
  golem: { range: 2.6, wind: 0.85, cd: 2.2, dmg: 26, speed: 2.1 },
  bat: { range: 1.2, wind: 0.3, cd: 1.4, dmg: 7, speed: 5.6 },
  spider: { range: 4, wind: 0.4, cd: 1.8, dmg: 10, speed: 4.4 },
  slime: { range: 1.2, wind: 0.2, cd: 1.0, dmg: 9, speed: 3 },
} as const;
export const MOB_STATS = MOB;

export function think(g: Game, u: Unit, dt: number) {
  if (u.kind === "boss") { boss(g, u, dt); return; }
  if (u.kind === "mob") { mob(g, u, dt); return; }
  rival(g, u, dt);
}

function steer(g: Game, u: Unit, tx: number, tz: number, speed: number, dt: number, keep = 0) {
  const dx = tx - u.x, dz = tz - u.z, d = Math.hypot(dx, dz) || 1;
  const want = d > keep ? 1 : d < keep * 0.6 ? -0.8 : 0;
  u.vx += ((dx / d) * speed * want - u.vx) * Math.min(1, dt * 8); u.vz += ((dz / d) * speed * want - u.vz) * Math.min(1, dt * 8);
}

function rival(g: Game, u: Unit, dt: number) {
  const w = WEAPONS.find((q) => q.id === u.weapon)!, melee = w.kind === "melee";
  const speed = u.speed * (u.haste > 0 ? 1.35 : 1);
  u.think -= dt;
  if (u.think <= 0) {
    u.think = 0.35 + Math.random() * 0.3;
    u.target = g.pickTarget(u, 16);
  }
  const R = g.ring;
  // stay inside the storm / ring
  const rx = u.x - R.x, rz = u.z - R.z, rd = Math.hypot(rx, rz), lim = g.stormR > 0 ? g.stormR - 2 : R.r - 1.5;
  if (rd > lim) { steer(g, u, R.x, R.z, speed, dt); face(u, R.x - u.x, R.z - u.z, dt); return; }
  // hurt: back off for a moment
  if (u.hp < u.max * 0.22 && u.flee <= 0 && Math.random() < dt * 0.6) u.flee = 2.2;
  if (u.flee > 0) { u.flee -= dt; const t = u.target ? g.unit(u.target) : null; if (t) { steer(g, u, u.x - (t.x - u.x), u.z - (t.z - u.z), speed, dt); face(u, u.vx, u.vz, dt); return; } }
  const t = u.target ? g.unit(u.target) : null;
  // jobs: chests, the crown circle
  if (!t || Math.hypot(t.x - u.x, t.z - u.z) > 9) {
    const job = g.rivalJob(u);
    if (job) { steer(g, u, job.x, job.z, speed, dt, job.near); face(u, job.x - u.x, job.z - u.z, dt); if (job.hit && Math.hypot(job.x - u.x, job.z - u.z) < (melee ? w.range : w.range * 0.6) && u.atkCD <= 0) { u.aimX = job.x; u.aimZ = job.z; g.attack(u, false); } return; }
  }
  if (!t || t.dead) { steer(g, u, R.x + Math.sin(g.time * 0.3 + u.id) * R.r * 0.5, R.z + Math.cos(g.time * 0.27 + u.id) * R.r * 0.5, speed * 0.7, dt); face(u, u.vx, u.vz, dt); return; }
  const dx = t.x - u.x, dz = t.z - u.z, d = Math.hypot(dx, dz);
  u.aimX = t.x; u.aimZ = t.z;
  if (melee) {
    // close in, sometimes charge-dash
    if (d > 4 && d < 7.5 && u.atkCD <= 0 && u.dashCD <= 0 && Math.random() < dt * 1.5) { g.dash(u, 0.6 + Math.random() * 0.4); u.dashCD = 4 + Math.random() * 3; return; }
    steer(g, u, t.x, t.z, speed, dt, w.range * 0.75);
    if (d < w.range + t.r && u.atkCD <= 0) g.attack(u, false);
  } else {
    // keep a good distance and strafe
    const keep = w.range * 0.62;
    steer(g, u, t.x, t.z, speed, dt, keep);
    const side = ((u.id % 2) * 2 - 1) * 0.6;
    u.vx += -dz / (d || 1) * speed * side * 0.6 * dt * 6; u.vz += dx / (d || 1) * speed * side * 0.6 * dt * 6;
    if (d < w.range && u.atkCD <= 0) g.attack(u, false);
  }
  face(u, dx, dz, dt);
  if (u.specCD <= 0 && d < 7 && Math.random() < dt * 0.5) g.special(u);
}

function mob(g: Game, u: Unit, dt: number) {
  const S = MOB[u.mob!];
  u.think -= dt;
  if (u.think <= 0) { u.think = 0.4 + Math.random() * 0.3; u.target = g.pickTarget(u, 22, true); }
  const t = u.target ? g.unit(u.target) : null;
  const speed = S.speed * g.mobSpeedK * (u.elite ? 1.1 : 1);
  if (!t) { steer(g, u, g.ring.x, g.ring.z, speed * 0.5, dt, 4); face(u, u.vx, u.vz, dt); return; }
  const dx = t.x - u.x, dz = t.z - u.z, d = Math.hypot(dx, dz);
  if (u.st === 0) {
    if (u.mob === "cultist") steer(g, u, t.x, t.z, speed, dt, 8);
    else steer(g, u, t.x, t.z, speed, dt, S.range * 0.6);
    face(u, dx, dz, dt);
    if (d < S.range + t.r && u.atkCD <= 0) { u.st = 1; u.stT = 0; u.vx *= 0.3; u.vz *= 0.3; }
  } else if (u.st === 1) {
    u.vx *= 0.8; u.vz *= 0.8; face(u, dx, dz, dt);
    u.stT += dt;
    if (u.stT > S.wind) {
      u.st = 2; u.stT = 0;
      const dmg = S.dmg * g.dmgK * (u.elite ? 1.6 : 1);
      if (u.mob === "cultist") { g.shoot(u, t.x, t.z, 8, dmg, 3, 0, "#d08aff"); sfx("magic", { pan: g.pan(u.x), rate: 0.7 }); }
      else if (u.mob === "wolf" || u.mob === "spider") { const k = 13 / (d || 1); u.vx = dx * k * 0.7; u.vz = dz * k * 0.7; u.lunge = 0.35; sfx(u.mob === "wolf" ? "howl" : "screech", { pan: g.pan(u.x), gain: 0.6 }); }
      else if (u.mob === "golem") { g.warnCircle(u.x + Math.sin(u.face) * 1.6, u.z + Math.cos(u.face) * 1.6, 2.6, 0.01, dmg, u); }
      else { g.melee(u, S.range + 0.4, 1.8, dmg); }
    }
  } else {
    u.stT += dt;
    if (u.lunge > 0) { u.lunge -= dt; if (t && Math.hypot(t.x - u.x, t.z - u.z) < 1 + t.r) { g.hurt(t, S.dmg * g.dmgK, u); u.lunge = 0; } } else { u.vx *= 0.85; u.vz *= 0.85; }
    if (u.stT > 0.45) { u.st = 0; u.atkCD = S.cd * (0.8 + Math.random() * 0.4); }
  }
}

// ------------------------------------------------------------------ bosses
const MOVES: Record<BossKind, string[]> = {
  behemoth: ["slam", "charge", "meteors", "slam", "summon", "charge"],
  lich: ["orbs", "summon", "nova", "orbs", "graves", "blink"],
  treant: ["roots", "slam", "summon", "roots", "sweep"],
  wyrm: ["breath", "dive", "meteors", "breath", "summon"],
  colossus: ["slam", "quake", "charge", "slam", "summon"],
  kraken: ["tentacles", "orbs", "tentacles", "summon", "wave"],
};
function boss(g: Game, u: Unit, dt: number) {
  const t = g.hero;
  const k = u.boss!, d = g.plan.d, tempo = 1 + d * 0.5 + (u.hp < u.max * 0.5 ? 0.25 : 0);
  const dmg = (a: number) => a * g.dmgK * (1 + d * 0.5);
  if (u.stun > 0) { u.stun -= dt; u.vx *= 0.9; u.vz *= 0.9; return; }
  const dx = t.x - u.x, dz = t.z - u.z;
  if (u.st === 0) {
    const want = k === "lich" || k === "kraken" ? 9 : k === "wyrm" ? 7 : 4;
    if (k !== "kraken") steer(g, u, t.x, t.z, u.speed * tempo, dt, want); else { u.vx = 0; u.vz = 0; }
    face(u, dx, dz, dt * 0.6);
    u.atkCD -= dt;
    if (u.atkCD <= 0) { u.st = 1; u.stT = 0; u.move = (u.move + 1) % MOVES[k].length; start(g, u, MOVES[k][u.move], dmg); }
    return;
  }
  u.stT += dt;
  const mv = MOVES[k][u.move];
  const end = () => { u.st = 0; u.atkCD = (1.4 + Math.random()) / tempo; };
  switch (mv) {
    case "slam": case "quake": case "meteors": case "roots": case "graves": case "tentacles": case "wave":
      u.vx *= 0.85; u.vz *= 0.85; if (u.stT > 1.3) { if (mv === "slam" || mv === "quake") { g.shake(0.8); sfx("boss_slam", { pan: g.pan(u.x) }); } end(); }
      break;
    case "charge": case "dive":
      if (u.stT > 0.8 && u.stT < 1.7) { const sp = 15 * tempo; u.vx = Math.sin(u.face) * sp; u.vz = Math.cos(u.face) * sp; if (Math.hypot(t.x - u.x, t.z - u.z) < u.r + t.r + 0.4) g.hurt(t, dmg(28), u); }
      else { u.vx *= 0.8; u.vz *= 0.8; }
      if (u.stT > 1.9) end();
      break;
    case "summon":
      if (u.stT > 0.6 && u.stT - dt <= 0.6) { const n = Math.min(3 + Math.round(d * 4), Math.max(0, 6 + Math.round(d * 6) - g.mobCount())); for (let i = 0; i < n; i++) g.spawnMob(g.summonKind(), u.x + (Math.random() - 0.5) * 8, u.z + (Math.random() - 0.5) * 8); sfx("spawn", { pan: g.pan(u.x) }); }
      if (u.stT > 1.1) end();
      break;
    case "orbs": case "breath": case "nova": {
      const n = mv === "nova" ? 16 : 7, every = mv === "nova" ? 0.02 : 0.16;
      const i = Math.floor((u.stT - 0.5) / every), j = Math.floor((u.stT - dt - 0.5) / every);
      if (u.stT > 0.5 && i !== j && i < n) {
        const a = mv === "nova" ? (i / n) * Math.PI * 2 : Math.atan2(dx, dz) + (i - n / 2) * 0.13;
        g.shoot(u, u.x + Math.sin(a) * 10, u.z + Math.cos(a) * 10, mv === "breath" ? 12 : 8, dmg(14), mv === "breath" ? 4 : 3, 0, mv === "breath" ? "#ff7a1a" : "#7affb0");
        sfx(mv === "breath" ? "fireball" : "magic", { pan: g.pan(u.x), gain: 0.6 });
      }
      if (u.stT > 0.5 + n * every + 0.4) end();
      break;
    }
    case "blink":
      if (u.stT > 0.4 && u.stT - dt <= 0.4) { g.burst(u.x, 1.5, u.z, 0xb04aff, 18); u.x = t.x + (Math.random() - 0.5) * 12; u.z = t.z + (Math.random() - 0.5) * 12; g.burst(u.x, 1.5, u.z, 0xb04aff, 18); sfx("blink", { pan: g.pan(u.x) }); }
      if (u.stT > 0.9) end();
      break;
    case "sweep":
      if (u.stT > 0.7 && u.stT - dt <= 0.7) g.melee(u, 5, 3.2, dmg(26));
      if (u.stT > 1.2) end();
      break;
    default: end();
  }
}
function start(g: Game, u: Unit, mv: string, dmg: (a: number) => number) {
  const t = g.hero;
  switch (mv) {
    case "slam": g.warnCircle(u.x, u.z, 5.2, 1.1, dmg(32), u); sfx("roar", { pan: g.pan(u.x), gain: 0.7 }); break;
    case "quake": for (let i = 0; i < 3; i++) g.warnCircle(u.x, u.z, 3 + i * 3, 0.8 + i * 0.35, dmg(18), u, true); sfx("roar", { pan: g.pan(u.x), gain: 0.7 }); break;
    case "meteors": case "graves": case "roots": case "tentacles": case "wave": {
      const n = mv === "wave" ? 8 : 5;
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = i === 0 ? 0 : 2 + Math.random() * 6; g.warnCircle(t.x + Math.sin(a) * r, t.z + Math.cos(a) * r, mv === "meteors" ? 2.4 : 1.9, 1.0 + i * 0.12, dmg(mv === "meteors" ? 26 : 20), u); }
      sfx("warn", { pan: g.pan(u.x) }); break;
    }
    case "charge": case "dive": u.face = Math.atan2(t.x - u.x, t.z - u.z); g.warnLine(u.x, u.z, u.face, 14, 2.4, 0.8, u); sfx("roar", { pan: g.pan(u.x), rate: 1.2, gain: 0.6 }); break;
    case "sweep": g.warnCircle(u.x, u.z, 5, 0.7, dmg(24), u); break;
    default: break;
  }
}
export function bossStagger(g: Game, u: Unit) {
  const q = 1 - u.hp / u.max, n = Math.floor(q * 4);
  if (n > u.staggers && u.hp > 0) { u.staggers = n; u.stun = 2.4; u.st = 0; u.atkCD = 2.6; g.onStagger(u); }
}
export function face(u: Unit, dx: number, dz: number, dt: number) {
  if (Math.abs(dx) + Math.abs(dz) < 0.01) return;
  const a = Math.atan2(dx, dz); let d = a - u.face; d = Math.atan2(Math.sin(d), Math.cos(d));
  u.face += d * Math.min(1, dt * 12);
}
