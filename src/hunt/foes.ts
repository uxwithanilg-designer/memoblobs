// Stickman Cube Hunter's monster brains. Every monster walks (or flies, or hops) on the same blocky land as the hero —
// stepping up single blocks, jumping cliffs and pools — and fights its own way: Mosslings swing clubs, Skulkers keep
// their distance and shoot crossbow bolts, Jelly cubes hop at you and split in two when they burst, Fuse Crates run in
// and blow up (hurting other monsters too), Glimwings swoop, Brutes wind up a ground slam, Knights hide behind a shield
// until they lunge, Embers float and throw fireballs, Yetis lob snowballs, Spinners leap and spit webs, Mummies
// shamble and grab, Shades blink next to you and cast dark orbs, and Clackers pinch and hide in their shells. Bosses
// run a loop of big moves — each one shown first with red marks on the ground — and stagger at every quarter of their
// health.
import type { Game } from "./game";
import { sfx } from "./sound";
import type { BossKind, MonsterKind } from "./worlds";

export interface Foe {
  on: boolean; id: number; kind: MonsterKind; boss: BossKind | null; elite: boolean; small: boolean;
  x: number; y: number; vx: number; vy: number; face: number; grounded: boolean;
  hp: number; max: number; scale: number; flyer: boolean;
  st: number; t: number; cd: number; move: number; ph: number; flash: number; freeze: number; burn: number;
  spawnT: number; dead: boolean; deadT: number; value: number; hoverY: number; tx: number; ty: number; shell: number; seed: number; jumpCD: number; staggers: number; stun: number;
}
export interface FoeDef { hp: number; speed: number; dmg: number; range: number; wind: number; value: number; scale: number }
export const FOES: Record<MonsterKind, FoeDef> = {
  mossling: { hp: 60, speed: 2.4, dmg: 9, range: 1.3, wind: 0.45, value: 1, scale: 1 },
  skulker: { hp: 50, speed: 2.0, dmg: 8, range: 11, wind: 0.6, value: 2, scale: 1 },
  jelly: { hp: 80, speed: 2.6, dmg: 8, range: 0.9, wind: 0.3, value: 1, scale: 1 },
  fuse: { hp: 40, speed: 4.4, dmg: 34, range: 1.4, wind: 0.6, value: 2, scale: 1 },
  glimwing: { hp: 38, speed: 4.2, dmg: 7, range: 1, wind: 0.5, value: 2, scale: 1 },
  brute: { hp: 340, speed: 1.4, dmg: 22, range: 2.4, wind: 0.85, value: 6, scale: 1.25 },
  knight: { hp: 190, speed: 1.7, dmg: 14, range: 1.8, wind: 0.6, value: 4, scale: 1 },
  ember: { hp: 72, speed: 2.6, dmg: 9, range: 12, wind: 0.6, value: 3, scale: 1 },
  yeti: { hp: 230, speed: 1.7, dmg: 12, range: 10, wind: 0.7, value: 5, scale: 1.05 },
  spinner: { hp: 70, speed: 3.4, dmg: 8, range: 6, wind: 0.4, value: 2, scale: 1 },
  mummy: { hp: 160, speed: 1.15, dmg: 11, range: 1.2, wind: 0.5, value: 3, scale: 1 },
  shade: { hp: 95, speed: 2.4, dmg: 11, range: 12, wind: 0.8, value: 4, scale: 1 },
  clacker: { hp: 95, speed: 2.7, dmg: 9, range: 1.3, wind: 0.4, value: 2, scale: 1 },
};
export const BOSS_HP: Record<BossKind, number> = { ogre: 1, slimequeen: 0.9, pharaoh: 1, titan: 1.1, wyvern: 0.85, matriarch: 0.95, magma: 1.1, hollow: 1.15 };
export const BOSS_SCALE: Record<BossKind, number> = { ogre: 2.6, slimequeen: 4.2, pharaoh: 2.7, titan: 2.6, wyvern: 2.6, matriarch: 3, magma: 2.6, hollow: 2.4 };

/** a monster's hit box: half-width and height at its scale */
export function box(g: Game, f: Foe) { const b = g.builds.get(f.boss ?? f.kind); const s = f.scale; return { w: (b ? b.w : 0.4) * s, h: (b ? b.h : 1.6) * s }; }

export function updateFoe(g: Game, f: Foe, dt: number) {
  const D = FOES[f.kind], hx = g.hx, hy = g.hy;
  f.t += dt; f.ph += dt; if (f.flash > 0) f.flash -= dt; if (f.cd > 0) f.cd -= dt; if (f.jumpCD > 0) f.jumpCD -= dt; if (f.shell > 0) f.shell -= dt;
  if (f.burn > 0) { f.burn -= dt; g.damage(f, 26 * g.hpK * dt, 0, false, true); if (Math.random() < dt * 12) g.glow.spawn(f.x + (Math.random() - 0.5) * 0.6, f.y + 0.4 + Math.random(), 0.2, 0, 1.5, 0, 0.4, 1.1, 0xff7a1a); if (!f.on || f.dead) return; }
  if (f.spawnT > 0) { f.spawnT -= dt; if (!f.flyer) { f.y = g.land.ground(f.x) - f.spawnT * 2.2; return; } }
  if (f.freeze > 0) { f.freeze -= dt; f.vx = 0; if (!f.flyer) gravity(g, f, dt); return; }
  if (f.stun > 0) { f.stun -= dt; f.vx *= 0.9; if (!f.flyer) gravity(g, f, dt); return; }
  const dx = hx - f.x, dy = hy - f.y, adx = Math.abs(dx);
  const speed = D.speed * (f.elite ? 1.1 : 1) * (f.small ? 1.3 : 1) * g.foeSpeedK;
  if (f.boss) { boss(g, f, dt); return; }
  switch (f.kind) {
    case "mossling": case "mummy": case "clacker": case "knight": {
      // walk up and swing when close
      if (f.st === 0) {
        f.face = dx >= 0 ? 1 : -1;
        if (f.kind === "clacker" && f.shell <= 0 && f.cd <= 0 && Math.random() < dt * 0.15) { f.shell = 1.6; f.cd = 4; sfx("clack", { pan: g.pan(f.x) }); }
        f.vx = f.shell > 0 ? 0 : f.face * speed * (adx < D.range * 0.8 ? 0 : 1);
        if (adx < D.range * f.scale + 0.3 && Math.abs(dy) < 1.6 && f.cd <= 0) { f.st = 1; f.t = 0; f.vx = 0; }
      } else if (f.st === 1) { f.vx = 0; if (f.t > D.wind) { f.st = 2; f.t = 0; if (f.kind === "knight") f.vx = f.face * 7; } }
      else if (f.st === 2) {
        if (f.t < 0.05) sfx(f.kind === "knight" ? "whoosh" : "whoosh", { pan: g.pan(f.x), rate: f.kind === "mummy" ? 0.8 : 1.1, gain: 0.6 });
        f.vx *= 0.85;
        if (f.t > 0.12 && f.t - dt <= 0.12 && Math.abs(g.hx - f.x) < D.range * f.scale + 0.5 && Math.abs(g.hy - f.y) < 1.8) g.hurt(D.dmg * g.dmgK * (f.elite ? 1.6 : 1), f.x);
        if (f.t > 0.4) { f.st = 0; f.cd = 1.1 + Math.random() * 0.8; }
      }
      walk(g, f, dt);
      break;
    }
    case "brute": {
      if (f.st === 0) {
        f.face = dx >= 0 ? 1 : -1; f.vx = f.face * speed * (adx < 1.8 ? 0 : 1);
        if (adx < D.range * f.scale && Math.abs(dy) < 2 && f.cd <= 0) { f.st = 1; f.t = 0; f.vx = 0; g.warn(f.x + f.face * 1.6 * f.scale, 3.6 * f.scale, D.wind, D.dmg * g.dmgK * (f.elite ? 1.5 : 1), "slam"); }
      } else if (f.st === 1) { f.vx = 0; if (f.t > D.wind) { f.st = 2; f.t = 0; } }
      else if (f.st === 2) { f.vx = 0; if (f.t > 0.5) { f.st = 0; f.cd = 1.4 + Math.random(); } }
      walk(g, f, dt);
      break;
    }
    case "skulker": case "yeti": {
      // keep a nice distance and shoot (yetis also punch when close)
      f.face = dx >= 0 ? 1 : -1;
      const want = f.kind === "yeti" ? 6 : 8.5;
      if (f.st === 0) {
        f.vx = adx > want + 1.5 ? f.face * speed : adx < want - 2.5 ? -f.face * speed * 0.8 : 0;
        if (f.cd <= 0 && adx < D.range && Math.abs(dy) < 6) { f.st = 1; f.t = 0; f.vx = 0; }
      } else if (f.st === 1) {
        f.vx = 0;
        if (f.t > D.wind) {
          if (f.kind === "skulker") { const a = Math.atan2(hy + 1 - (f.y + 1.3), dx); g.enemyShot(1, f.x + f.face * 0.6, f.y + 1.3, Math.cos(a) * 17, Math.sin(a) * 17, D.dmg * g.dmgK * (f.elite ? 1.5 : 1), 0); sfx("bolt", { pan: g.pan(f.x) }); }
          else { const t = Math.min(1.4, adx / 9 + 0.5), vx = dx / t, vy = (hy + 1 - (f.y + 2)) / t + 0.5 * 22 * t; g.enemyShot(3, f.x + f.face * 0.8, f.y + 2.2, vx, vy, D.dmg * g.dmgK, 22); sfx("throw", { pan: g.pan(f.x) }); }
          f.st = 2; f.t = 0;
        }
      } else if (f.st === 2) { if (f.t > 0.35) { f.st = 0; f.cd = (f.kind === "yeti" ? 2.2 : 1.7) + Math.random() * 0.8; } }
      walk(g, f, dt);
      break;
    }
    case "jelly": {
      if (f.grounded) {
        f.vx *= 0.8;
        if (f.cd <= 0) { f.face = dx >= 0 ? 1 : -1; f.vy = 7 + Math.random() * 2; f.vx = f.face * speed * (f.small ? 1.6 : 1.3); f.grounded = false; f.cd = 0.7 + Math.random() * 0.5; if (Math.random() < 0.4) sfx("squish", { pan: g.pan(f.x), rate: 1.2, gain: 0.5 }); }
      }
      if (adx < 0.8 * f.scale + 0.3 && dy > -0.5 && dy < 1.4 * f.scale) g.touch(f, D.dmg);
      physics(g, f, dt, true);
      break;
    }
    case "fuse": {
      f.face = dx >= 0 ? 1 : -1;
      if (f.st === 0) { f.vx = f.face * speed; if (adx < D.range && Math.abs(dy) < 1.6) { f.st = 1; f.t = 0; sfx("fuse", { pan: g.pan(f.x) }); } }
      else if (f.st === 1) { f.vx *= 0.9; if (f.t > D.wind) g.kill(f, 0, true); }
      if (Math.random() < dt * 10) g.glow.spawn(f.x, f.y + 1.3 * f.scale, 0.2, (Math.random() - 0.5) * 2, 2, 0, 0.3, 0.6, 0xffd23a);
      walk(g, f, dt);
      break;
    }
    case "glimwing": case "ember": case "shade": {
      // flyers: hover near the hero, swoop / shoot / blink
      if (f.kind === "glimwing") {
        if (f.st === 0) { f.tx = hx - Math.sign(dx || 1) * 4; f.ty = hy + 3.2 + Math.sin(f.ph * 1.7 + f.seed) * 0.8; if (f.cd <= 0 && adx < 7) { f.st = 1; f.t = 0; f.tx = hx; f.ty = hy + 0.8; sfx("bat", { pan: g.pan(f.x) }); } }
        else if (f.st === 1) { if (f.t > 0.9) { f.st = 0; f.cd = 1.8 + Math.random(); } if (Math.abs(g.hx - f.x) < 0.8 && Math.abs(g.hy + 0.9 - f.y) < 1) { g.touch(f, D.dmg); f.st = 0; f.cd = 2; } }
        fly(g, f, dt, f.st === 1 ? 9 : speed);
      } else if (f.kind === "ember") {
        f.tx = hx - Math.sign(dx || 1) * 6.5; f.ty = hy + 3.6 + Math.sin(f.ph * 1.3 + f.seed) * 0.7;
        if (f.cd <= 0 && adx < D.range) { const a = Math.atan2(hy + 1 - f.y, dx); g.enemyShot(2, f.x, f.y, Math.cos(a) * 9, Math.sin(a) * 9, D.dmg * g.dmgK * (f.elite ? 1.5 : 1), 0); f.cd = 2.1 + Math.random(); sfx("fireball", { pan: g.pan(f.x) }); }
        fly(g, f, dt, speed);
      } else {
        f.tx = hx - Math.sign(dx || 1) * 5; f.ty = hy + 2 + Math.sin(f.ph + f.seed) * 0.6;
        if (f.cd <= 0 && f.st === 0) {
          if (adx > 9 || Math.random() < 0.35) { const side = Math.random() < 0.5 ? -1 : 1; f.x = hx + side * (3.5 + Math.random() * 2); f.y = hy + 2.2; g.glow.burst(f.x, f.y, 0.2, 10, 3, 0.4, 1, 0xc86aff); sfx("teleport", { pan: g.pan(f.x) }); f.cd = 0.8; }
          else { f.st = 1; f.t = 0; }
        }
        if (f.st === 1 && f.t > D.wind) { const a = Math.atan2(hy + 1 - f.y, dx); g.enemyShot(4, f.x, f.y, Math.cos(a) * 6, Math.sin(a) * 6, D.dmg * g.dmgK, 0); f.st = 0; f.cd = 2.4 + Math.random(); sfx("teleport", { pan: g.pan(f.x), rate: 0.7 }); }
        fly(g, f, dt, speed);
      }
      break;
    }
    case "spinner": {
      if (f.st === 0) {
        f.face = dx >= 0 ? 1 : -1; f.vx = f.face * speed;
        if (f.cd <= 0 && adx < 6 && adx > 2.5 && f.grounded) {
          if (Math.random() < 0.35) { const a = Math.atan2(hy + 0.8 - f.y, dx); g.enemyShot(5, f.x + f.face * 0.5, f.y + 0.5, Math.cos(a) * 11, Math.sin(a) * 11, 4, 0); sfx("web", { pan: g.pan(f.x) }); f.cd = 2; }
          else { f.st = 4; f.t = 0; f.vy = 9; f.vx = dx * 1.4; f.grounded = false; f.cd = 2.2; sfx("whoosh", { pan: g.pan(f.x), rate: 1.4, gain: 0.5 }); }
        }
      } else if (f.st === 4) { if (Math.abs(g.hx - f.x) < 0.9 && Math.abs(g.hy - f.y) < 1.2) { g.touch(f, D.dmg); } if (f.grounded && f.t > 0.2) f.st = 0; }
      physics(g, f, dt, f.st === 4);
      break;
    }
  }
}

function gravity(g: Game, f: Foe, dt: number) {
  f.vy -= 30 * dt; f.y += f.vy * dt;
  const fl = g.land.floor(f.x, f.y, 0.3, 0.2);
  if (f.y <= fl) { f.y = fl; f.vy = 0; f.grounded = true; }
}
/** walkers: step up single blocks, jump walls up to three and gaps */
function walk(g: Game, f: Foe, dt: number) {
  const L = g.land, s = f.scale;
  if (f.grounded && f.vx !== 0) {
    const ahead = f.x + Math.sign(f.vx) * (0.5 * s + 0.15), gi = Math.floor(ahead), top = L.ground(gi);
    if (top > f.y + 1.05 && top <= f.y + 3.2 && f.jumpCD <= 0) { f.vy = 12.5; f.grounded = false; f.jumpCD = 0.6; }
    else if (L.ground(gi) < f.y - 1.6 && L.ground(gi + Math.sign(f.vx) * 2) >= f.y - 1 && f.jumpCD <= 0) { f.vy = 8.5; f.vx = Math.sign(f.vx) * Math.max(Math.abs(f.vx), 4.5); f.grounded = false; f.jumpCD = 0.8; }
  }
  physics(g, f, dt, false);
}
export function physics(g: Game, f: Foe, dt: number, airDrift: boolean) {
  const L = g.land, s = f.scale, hw = 0.32 * s;
  f.vy -= 30 * dt;
  let nx = f.x + f.vx * dt;
  // walls
  const lead = nx + Math.sign(f.vx) * hw;
  if (f.vx !== 0 && L.ground(Math.floor(lead)) > f.y + (f.grounded ? 1.05 : 0.15)) { nx = f.x; if (!airDrift) f.vx = 0; }
  else if (f.grounded && f.vx !== 0 && L.ground(Math.floor(lead)) > f.y + 0.05) f.y = L.ground(Math.floor(lead));
  nx = Math.max(g.zoneMin + 0.5, Math.min(g.gateX - 0.6, nx));
  f.x = nx;
  f.y += f.vy * dt;
  let fl = L.floor(f.x, f.y - f.vy * dt, hw, 0.25);
  // wedged under a block edge (nothing below to stand on): pop back up onto the column
  const gc = L.ground(f.x);
  if (fl < -50 || f.y < gc - 1.2) fl = Math.max(fl, gc);
  if (f.y <= fl) { f.y = fl; if (f.vy < -14 && f.boss) g.shake(0.5); f.vy = 0; f.grounded = true; } else f.grounded = false;
  if (f.y < -30) { if (f.boss) { f.y = gc + 3; f.vy = 0; } else f.on = false; }
  // liquids
  const lq = L.liquidAt(f.x);
  if (lq > -90 && f.y < lq && !f.boss && L.liquid !== "water") { g.kill(f, 0, false); }
}
function fly(g: Game, f: Foe, dt: number, speed: number) {
  const dx = f.tx - f.x, dy = f.ty - f.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
  const k = Math.min(1, d / 2);
  f.vx += ((dx / d) * speed * k - f.vx) * Math.min(1, dt * 3); f.vy += ((dy / d) * speed * k - f.vy) * Math.min(1, dt * 3);
  f.x += f.vx * dt; f.y += f.vy * dt;
  const gr = g.land.ground(f.x) + 0.8; if (f.y < gr) { f.y = gr; f.vy = Math.max(0, f.vy); }
  f.x = Math.max(g.zoneMin + 0.5, Math.min(g.gateX - 0.6, f.x));
  f.face = g.hx >= f.x ? 1 : -1;
}

// ------------------------------------------------------------------ bosses
/** moves: 0 walk, then by kind */
const MOVES: Record<BossKind, string[]> = {
  ogre: ["slam", "boulders", "charge", "summon", "slam", "boulders"],
  slimequeen: ["hop", "rain", "hop", "split", "spit", "hop"],
  pharaoh: ["laser", "summon", "slam", "laser", "tornado"],
  titan: ["boulders", "stomp", "icicles", "slam", "boulders"],
  wyvern: ["swoop", "breath", "summon", "swoop", "breath"],
  matriarch: ["leap", "spikes", "summon", "leap", "web"],
  magma: ["volley", "eruption", "slam", "volley", "summon"],
  hollow: ["blink", "orbs", "dash", "summon", "orbs", "dash"],
};
function boss(g: Game, f: Foe, dt: number) {
  const k = f.boss!, s = f.scale, dx = g.hx - f.x, adx = Math.abs(dx), d = g.plan.d, dmg = (a: number) => a * g.dmgK * (1 + d * 0.6);
  const flyer = k === "wyvern";
  const tempo = 1 + d * 0.5 + (f.hp < f.max * 0.5 ? 0.25 : 0);
  if (f.st === 0) {
    // reposition
    f.face = dx >= 0 ? 1 : -1;
    const want = k === "pharaoh" || k === "wyvern" || k === "hollow" ? 8 : k === "magma" || k === "titan" ? 6 : 4.5;
    if (flyer) { f.tx = g.hx - f.face * want; f.ty = g.hy + 5.5 + Math.sin(f.ph) * 0.8; fly(g, f, dt, 5); }
    else { f.vx = adx > want + 1 ? f.face * 2.2 * tempo : adx < want - 2 ? -f.face * 1.6 : 0; if (k === "slimequeen") f.vx = 0; walk(g, f, dt); }
    if (f.cd <= 0) { f.st = 1; f.t = 0; f.move = (f.move + 1) % MOVES[k].length; startMove(g, f, MOVES[k][f.move], dmg); }
    return;
  }
  const mv = MOVES[k][f.move];
  if (f.st === 1) {
    // wind-up / the move itself
    if (!flyer && mv !== "charge" && mv !== "dash" && mv !== "hop" && mv !== "leap") { f.vx *= 0.85; }
    runMove(g, f, mv, dt, dmg, tempo);
    if (flyer && mv !== "swoop") { f.tx = g.hx - f.face * 7; f.ty = g.hy + 6; fly(g, f, dt, 4); }
    else if (!flyer) physics(g, f, dt, mv === "hop" || mv === "leap");
  } else if (f.st === 3) {
    if (!flyer) { f.vx *= 0.9; physics(g, f, dt, false); } else { f.tx = g.hx - f.face * 7; f.ty = g.hy + 6; fly(g, f, dt, 4); }
    if (f.t > 0.8 / tempo) { f.st = 0; f.cd = (1.2 + Math.random() * 0.8) / tempo; }
  }
  void s;
}
function startMove(g: Game, f: Foe, mv: string, dmg: (a: number) => number) {
  const s = f.scale;
  switch (mv) {
    case "slam": case "stomp": g.warn(f.x, 7 * s * 0.6, 1.0, dmg(34), mv === "stomp" ? "ice" : "slam"); sfx("growl", { pan: g.pan(f.x), rate: 0.6, gain: 1 }); break;
    case "boulders": case "icicles": case "rain": case "eruption": case "spikes": {
      const n = mv === "boulders" ? 3 : 5;
      for (let i = 0; i < n; i++) { const x = g.hx + (i - (n - 1) / 2) * (mv === "boulders" ? 3.5 : 2.6) + (Math.random() - 0.5) * 1.2; g.warn(x, 2.2, 1.1 + i * 0.15, dmg(mv === "boulders" ? 30 : 22), mv === "boulders" ? "boulder" : mv === "icicles" ? "icicle" : mv === "rain" ? "slime" : mv === "eruption" ? "lava" : "crystal"); }
      sfx("roar", { pan: g.pan(f.x), gain: 0.7 }); break;
    }
    case "charge": case "dash": g.warnLine(f.x, g.hx + Math.sign(g.hx - f.x) * 4, 0.8, dmg(30)); sfx("growl", { pan: g.pan(f.x), rate: 0.8 }); break;
    case "laser": g.warnLine(f.x - 14, f.x + 14, 1.1, dmg(26), g.hy + 0.9); sfx("warn", { pan: g.pan(f.x) }); break;
    case "hop": case "leap": g.warn(g.hx, 4.5, 1.15, dmg(30), "slam"); sfx("growl", { pan: g.pan(f.x), rate: 1.2 }); break;
    case "swoop": g.warnLine(f.x, g.hx + Math.sign(g.hx - f.x) * 6, 1, dmg(26), g.hy + 0.5); sfx("roar", { pan: g.pan(f.x), rate: 1.2, gain: 0.7 }); break;
    case "tornado": g.warn(f.x + f.face * 3, 2.4, 0.8, dmg(18), "slam"); break;
    default: break;
  }
}
function runMove(g: Game, f: Foe, mv: string, dt: number, dmg: (a: number) => number, tempo: number) {
  const s = f.scale, k = f.boss!;
  const end = () => { f.st = 3; f.t = 0; };
  switch (mv) {
    case "slam": case "stomp": case "boulders": case "icicles": case "rain": case "eruption": case "spikes":
      if (f.t > 1.2) { if (mv === "slam" || mv === "stomp") { g.shake(0.8); sfx("slam", { pan: g.pan(f.x) }); } end(); }
      break;
    case "summon":
      if (f.t > 0.5 && f.t - dt <= 0.5) {
        const n = 2 + Math.round(g.plan.d * 3);
        for (let i = 0; i < n; i++) g.spawnFoe(g.summonKind(k), f.x + (Math.random() - 0.5) * 8, { drop: true });
        sfx("spawn", { pan: g.pan(f.x) });
      }
      if (f.t > 1) end();
      break;
    case "split": if (f.t > 0.5 && f.t - dt <= 0.5) { for (let i = 0; i < 3; i++) g.spawnFoe("jelly", f.x + (i - 1) * 2, { drop: true }); sfx("squish", { pan: g.pan(f.x), rate: 0.6 }); } if (f.t > 1) end(); break;
    case "charge": case "dash":
      if (f.t > 0.8 && f.t < 1.6) { f.vx = f.face * 13 * tempo; if (Math.abs(g.hx - f.x) < 1.2 * s * 0.5 + 0.6 && Math.abs(g.hy - f.y) < 2.5) g.hurt(dmg(28), f.x); if (Math.random() < dt * 20) g.fx.spawn(f.x, f.y + 0.2, 0.4, -f.vx * 0.1, 1, 0, 0.6, 1.4, 0xb0a080, 0, 1.5, 2, 0.7); }
      if (f.t > 1.7) { f.vx = 0; end(); }
      break;
    case "laser":
      if (f.t > 1.1 && f.t < 1.6) g.bossBeam(f, g.hy + 0.9);
      if (f.t > 1.7) end();
      break;
    case "hop": case "leap":
      if (f.t > 0.35 && f.t - dt <= 0.35) { const tx = g.warnX(), t = 0.75; f.vx = (tx - f.x) / t; f.vy = 15; f.grounded = false; sfx("whoosh", { pan: g.pan(f.x), rate: 0.6 }); }
      if (f.t > 0.4 && f.grounded) { f.vx = 0; g.shake(0.9); sfx("slam", { pan: g.pan(f.x) }); g.blasts.boom(f.x, f.y + 0.3, 0.6, 1.5, 0, 0, 0, 2); end(); }
      if (f.t > 2.4) end();
      break;
    case "spit": case "web": case "volley": case "orbs": case "breath": {
      const n = mv === "breath" ? 6 : 5, every = 0.22;
      const i = Math.floor((f.t - 0.5) / every), j = Math.floor((f.t - dt - 0.5) / every);
      if (f.t > 0.5 && i !== j && i < n) {
        const ox = f.x + f.face * 1.2 * s * 0.4, oy = f.y + (k === "wyvern" ? 0 : 1.4 * s * 0.5);
        const a = Math.atan2(g.hy + 1 - oy, g.hx - ox) + (i - n / 2) * 0.12;
        const kind = mv === "web" ? 5 : mv === "orbs" ? 4 : mv === "spit" ? 6 : 2;
        g.enemyShot(kind, ox, oy, Math.cos(a) * (mv === "orbs" ? 6 : 11), Math.sin(a) * (mv === "orbs" ? 6 : 11), mv === "web" ? 4 : dmg(15), mv === "spit" ? 12 : 0);
        sfx(mv === "web" ? "web" : mv === "orbs" ? "teleport" : "fireball", { pan: g.pan(f.x) });
      }
      if (f.t > 0.5 + n * every + 0.3) end();
      break;
    }
    case "swoop": {
      if (f.t > 1 && f.t < 2.2) { f.tx = g.hx + f.face * 8; f.ty = g.hy + 0.6; fly(g, f, dt, 16); if (Math.abs(g.hx - f.x) < 1.6 && Math.abs(g.hy + 0.8 - f.y) < 1.6) g.hurt(dmg(26), f.x); }
      else if (f.t <= 1) { f.tx = f.x; f.ty = g.hy + 6; fly(g, f, dt, 3); }
      if (f.t > 2.3) end();
      break;
    }
    case "blink":
      if (f.t > 0.4 && f.t - dt <= 0.4) { g.glow.burst(f.x, f.y + 1.5, 0.2, 16, 4, 0.5, 1.4, 0xc86aff); f.x = Math.max(g.zoneMin + 2, Math.min(g.gateX - 2, g.hx - g.heroFace * 4)); f.y = g.land.ground(f.x); g.glow.burst(f.x, f.y + 1.5, 0.2, 16, 4, 0.5, 1.4, 0xc86aff); sfx("teleport", { pan: g.pan(f.x) }); }
      if (f.t > 0.9) end();
      break;
    case "tornado": if (f.t > 0.8 && f.t < 3) { g.tornado(f.x + f.face * (3 + (f.t - 0.8) * 5), dmg(12) * dt * 4); } if (f.t > 3.1) end(); break;
    default: end();
  }
}
/** a few seconds of being stunned at every quarter of the boss's health */
export function bossStagger(g: Game, f: Foe) {
  const q = 1 - f.hp / f.max, n = Math.floor(q * 4);
  if (n > f.staggers && f.hp > 0) { f.staggers = n; f.stun = 2.4; f.st = 0; f.cd = 2.6; f.vx = 0; g.onStagger(f); }
}
