// Burrow Worms — the rival worms' minds (and the autopilot's). A few times a second each worm picks something to go
// for — the best food nearby, a spot just ahead of your head when it feels brave enough to cut you off, or a
// wander point (often near you, so the action stays where you are) — then looks along a fan of directions and takes
// the one that heads there while keeping clear of rock, lava, the rising flood and other worms' bodies. Rivals stay
// underground; the autopilot may leap out. The boss hunts your head, lunges, and breaks through rock.
import { angDiff } from "./core";
import { LAVA, ROCK, SKYC, SOIL } from "./terrain";
import type { World, Worm } from "./world";

export interface Brain { t: number; tx: number; ty: number; mode: "wander" | "food" | "hunt" | "goal"; boostT: number; wanderT: number; aggro: number }

export function thinkRival(w: World, s: Worm, dt: number) {
  const B = s.brain!;
  B.t -= dt; B.boostT -= dt; B.wanderT -= dt;
  if (s.air) return;
  if (B.t > 0) { s.boosting = B.boostT > 0 && (s.len > 18 || s.power.speed > 0); return; }
  B.t = 0.12 + Math.random() * 0.08;
  const P = w.player;
  if (B.mode !== "goal") {
    let busy = false;
    // brave enough? aim just ahead of the player's head to cut it off
    if (!s.player && P.alive && !P.air && Math.random() < B.aggro * 0.55) {
      const dx = P.x - s.x, dy = P.y - s.y;
      if (Math.abs(dx) < 170 && Math.abs(dy) < 170 && s.len > P.len * 0.7) {
        const lead = 34 + P.r * 3;
        B.tx = P.x + Math.cos(P.ang) * lead; B.ty = P.y + Math.sin(P.ang) * lead; B.mode = "hunt"; busy = true;
        if (Math.random() < 0.3 * B.aggro) B.boostT = 0.5;
      }
    }
    if (!busy) {
      const fi = w.foodNear(s.x, s.y, 130);
      if (fi >= 0) { const f = w.food[fi]; B.tx = f.x; B.ty = f.y; B.mode = "food"; }
      else if (B.wanderT <= 0 || Math.hypot(B.tx - s.x, B.ty - s.y) < 24) {
        B.wanderT = 2.5 + Math.random() * 3; B.mode = "wander";
        if (P.alive && Math.random() < 0.55) { B.tx = P.x + (Math.random() - 0.5) * 440; B.ty = P.y + (Math.random() - 0.5) * 440; }
        else { B.tx = 20 + Math.random() * (w.W - 40); B.ty = 30 + Math.random() * (w.H - 60); }
      }
    }
  }
  steer(w, s, Math.atan2(B.ty - s.y, B.tx - s.x));
  s.boosting = B.boostT > 0 && (s.len > 18 || s.power.speed > 0);
}

/** look along a fan of directions; take the best one toward `base` */
function steer(w: World, s: Worm, base: number) {
  const T = w.T;
  let best = s.ang, bs = -1e9;
  for (let k = -4; k <= 4; k++) {
    const a = s.ang + k * 0.33;
    const ca = Math.cos(a), sa = Math.sin(a);
    let sc = Math.cos(angDiff(a, base)) * 2.2 - Math.abs(k) * 0.05;
    for (const dist of [s.r * 2 + 8, s.r * 4 + 20]) {
      const x = s.x + ca * dist, y = s.y + sa * dist;
      const v = T.at(x, y);
      if (v === ROCK) sc -= dist < 20 ? 3 : 1.4;
      else if (v === LAVA) sc -= 14;
      else if (v === SKYC) sc -= s.player ? 0 : 2.5;
      else if (v === SOIL) sc -= 0.15;
      if (y > w.floodY - 34) sc -= 12;
      const bn = w.bodyNear(x, y, 14, s);
      if (bn >= 0) sc -= (14 - bn) * 0.9;
    }
    if (sc > bs) { bs = sc; best = a; }
  }
  s.want = best;
  const B = s.brain!;
  if (bs < -6 && s.len > 20 && Math.random() < 0.3) B.boostT = 0.4;
}

export function thinkBoss(w: World, s: Worm, dt: number) {
  const B = s.brain!, b = s.boss!;
  B.t -= dt; b.dashT -= dt;
  if (s.air) return;
  if (B.t > 0) return;
  B.t = 0.1;
  const P = w.player;
  if (P.alive) {
    const lead = 0.45;
    B.tx = P.x + Math.cos(P.ang) * P.speed * lead; B.ty = P.y + Math.sin(P.ang) * P.speed * lead;
  } else if (Math.hypot(B.tx - s.x, B.ty - s.y) < 30) { B.tx = 40 + Math.random() * (w.W - 80); B.ty = 60 + Math.random() * (w.H - 120); }
  let want = Math.atan2(B.ty - s.y, B.tx - s.x);
  // stay underground unless chasing you into the sky; keep off the walls
  if (!P.air && s.y < w.T.surfAt(s.x) + 40 && Math.sin(want) < 0) want = Math.atan2(Math.abs(Math.sin(want)) * 0.6, Math.cos(want));
  if (s.x < 40) want = 0; else if (s.x > w.W - 40) want = Math.PI;
  s.want = want;
  if (b.dashT <= 0 && b.stun <= 0 && P.alive && Math.hypot(P.x - s.x, P.y - s.y) < 260) {
    b.dash = 0.8 + b.tier * 0.2;
    b.dashT = 4.6 - w.def.d * 1.6 + Math.random() * 2;
  }
}
