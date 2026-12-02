// Pixel Snake Saga — the rival snakes' and the bosses' brains. A rival looks a few body-lengths ahead along a fan of
// directions, keeps clear of bodies, walls, lava, spikes, meteors and the storm, then goes for food, the stage's
// prize, or — when it is big and brave — cuts in front of the player. Better rivals react faster and look further.
// The same brain flies the player's snake on autopilot (title screen and preview clips), aiming at the stage goal.
import { LANDS } from "./lands";
import { angDiff } from "./rng";
import { spikeState, type Snake, type World } from "./world";

export interface Brain { t: number; aim: number; mode: "food" | "hunt" | "goal" | "wander"; tx: number; ty: number; skill: number; wobble: number }

const FAN = [0, 0.32, -0.32, 0.65, -0.65, 1.0, -1.0, 1.4, -1.4, 1.9, -1.9, Math.PI];

function blocked(w: World, s: Snake, x: number, y: number, pad: number): boolean {
  const R = w.R;
  if (Math.hypot(x, y) > R - s.r - pad) return true;
  if (w.storm.from && Math.hypot(x, y) > w.storm.r - 10) return true;
  for (const p of w.pools) if (p.kind === "lava" && Math.hypot(x - p.x, y - p.y) < p.r + s.r + pad) return true;
  for (const sp of w.spikes) if (spikeState(sp, w.t + 0.4) > 0 && Math.hypot(x - sp.x, y - sp.y) < 22 + s.r) return true;
  for (const m of w.meteors) if (Math.hypot(x - m.x, y - m.y) < m.r + s.r + 6) return true;
  return w.bodyNear(x, y, s.r + 5 + pad * 0.3, s) >= 0;
}

function steer(w: World, s: Snake, desired: number, look: number): number {
  let best = desired, bestScore = -Infinity;
  for (const off of FAN) {
    const a = desired + off;
    const ca = Math.cos(a), sa = Math.sin(a);
    let clear = 0;
    const steps = 4;
    for (let k = 1; k <= steps; k++) {
      const d = (look * k) / steps;
      if (blocked(w, s, s.x + ca * d, s.y + sa * d, k === 1 ? 4 : 10)) break;
      clear = k;
    }
    // prefer clear paths close to where we want to go (and close to where we already head)
    const score = clear * 10 - Math.abs(off) * 3.2 - Math.abs(angDiff(s.ang, a)) * 0.8;
    if (clear === steps && off === 0) return a;
    if (score > bestScore) { bestScore = score; best = a; }
  }
  return best;
}

export function thinkRival(w: World, s: Snake, dt: number, auto = false) {
  let b = s.brain;
  if (!b) { b = s.brain = { t: 0, aim: s.ang, mode: "food", tx: 0, ty: 0, skill: 0.95, wobble: 0 }; }
  b.t -= dt;
  s.want = b.aim;
  if (b.t > 0) return;
  b.t = auto ? 0.07 : 0.1 + (1 - b.skill) * 0.26;
  const P = w.player, R = w.R;
  let tx = b.tx, ty = b.ty;
  const fx = s.x + Math.cos(s.ang) * 50, fy = s.y + Math.sin(s.ang) * 50;
  s.boosting = false;
  if (auto) {
    const g = goalTarget(w, s);
    if (g) { tx = g.x; ty = g.y; b.mode = "goal"; }
    else {
      const fi = w.foodNear(fx, fy, 240);
      if (fi >= 0) { tx = w.food[fi].x; ty = w.food[fi].y; b.mode = "food"; }
      else if (b.mode !== "wander" || Math.hypot(tx - s.x, ty - s.y) < 40) { const p = w.freeSpot(R * 0.7, 40); tx = p.x; ty = p.y; b.mode = "wander"; }
    }
  } else {
    const dp = P.alive ? Math.hypot(P.x - s.x, P.y - s.y) : 1e9;
    const brave = s.len > P.len * 0.75 && b.skill > 0.35;
    if (P.alive && brave && dp < 120 + 260 * b.skill && P.invuln <= 0 && !s.minion) {
      // cut in front of the player's head
      const lead = 70 + P.r * 4;
      tx = P.x + Math.cos(P.ang) * lead; ty = P.y + Math.sin(P.ang) * lead; b.mode = "hunt";
      if (dp < 190 && s.energy > 0.35 && Math.random() < b.skill) s.boosting = true;
    } else if (s.minion && P.alive) { tx = P.x + Math.cos(P.ang) * 60; ty = P.y + Math.sin(P.ang) * 60; b.mode = "hunt"; }
    else if (w.def.goal === "crown" && b.wobble > 3.6) { tx = w.crown.x; ty = w.crown.y; b.mode = "goal"; }
    else if (w.def.goal === "gems" && b.wobble > 4.5 && w.picks.length) { const g = nearest(w.picks.filter((p) => p.kind === "gem"), s); if (g) { tx = g.x; ty = g.y; b.mode = "goal"; } }
    else {
      const fi = w.foodNear(fx, fy, 200 + 120 * b.skill);
      if (fi >= 0) { tx = w.food[fi].x; ty = w.food[fi].y; b.mode = "food"; }
      else if (b.mode !== "wander" || Math.hypot(tx - s.x, ty - s.y) < 40) { const p = w.freeSpot(R * 0.75, 40); tx = p.x; ty = p.y; b.mode = "wander"; }
    }
  }
  b.tx = tx; b.ty = ty;
  let desired = Math.atan2(ty - s.y, tx - s.x);
  if (!auto) desired += Math.sin(w.t * 1.7 + b.wobble) * (1 - b.skill) * 0.35;
  const look = s.r * 3 + 30 + (auto ? 90 : 40 + 80 * b.skill);
  b.aim = steer(w, s, desired, look);
  s.want = b.aim;
  if (auto && w.def.goal === "rings" && s.energy > 0.6) s.boosting = true;
}

function nearest<T extends { x: number; y: number }>(a: T[], s: Snake): T | null {
  let best: T | null = null, bd = Infinity;
  for (const p of a) { const d = (p.x - s.x) ** 2 + (p.y - s.y) ** 2; if (d < bd) { bd = d; best = p; } }
  return best;
}

/** where the autopilot goes for the stage's goal */
function goalTarget(w: World, s: Snake): { x: number; y: number } | null {
  switch (w.def.goal) {
    case "feast": { const f = nearest(w.food.filter((q) => q.kind === 1), s); return f; }
    case "gems": return nearest(w.picks.filter((p) => p.kind === "gem"), s);
    case "coins": return nearest(w.picks.filter((p) => p.kind === "coin"), s);
    case "rings": return w.rings[w.ringI] ?? null;
    case "crown": return { x: w.crown.x, y: w.crown.y };
    case "rescue": return w.train.length >= 3 || (w.train.length && !w.babies.some((b) => !b.saved && !b.following)) ? w.nest : nearest(w.babies.filter((b) => !b.saved && !b.following), s);
    case "lasso": {
      const o = nearest(w.picks.filter((p) => p.kind === "orb"), s);
      if (!o) return null;
      // circle round the orb
      const a = Math.atan2(s.y - o.y, s.x - o.x) + 0.9, rr = 30 + s.r * 2;
      return { x: o.x + Math.cos(a) * rr, y: o.y + Math.sin(a) * rr };
    }
    case "boss": { const B = w.boss; if (!B || !B.alive) return null; return { x: B.x - Math.cos(B.ang) * 120, y: B.y - Math.sin(B.ang) * 120 }; }
    default: return null;
  }
}

export function thinkBoss(w: World, s: Snake, dt: number) {
  const B = s.boss!, b = s.brain!, P = w.player;
  b.t -= dt;
  if (B.stun > 0) { s.want = s.ang + Math.sin(w.t * 5) * 0.4; return; }
  B.dashT -= dt;
  if (b.t > 0) { s.want = b.aim; return; }
  b.t = 0.12;
  let tx = 0, ty = 0;
  if (P.alive) {
    const lead = 80 + P.r * 4 + (B.tier === 2 ? 40 : 0);
    tx = P.x + Math.cos(P.ang) * lead; ty = P.y + Math.sin(P.ang) * lead;
    const dp = Math.hypot(P.x - s.x, P.y - s.y);
    if (B.dashT <= 0 && dp < 420 && dp > 90) { B.dash = 0.75 + (B.tier === 2 ? 0.25 : 0); B.dashT = (B.tier === 2 ? 4.2 : 5.6) - w.def.d * 1.2; }
  } else { const p = w.freeSpot(w.R * 0.5, 40); tx = p.x; ty = p.y; }
  b.aim = Math.atan2(ty - s.y, tx - s.x);
  // keep off the wall
  if (Math.hypot(s.x, s.y) > w.R - 140) b.aim = Math.atan2(-s.y, -s.x) + Math.sin(w.t) * 0.6;
  s.want = b.aim;
  void LANDS;
}
