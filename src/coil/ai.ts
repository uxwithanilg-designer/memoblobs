// Coilfeast — the brains of the rival snakes, your teammates and the Glutton bosses. A snake looks a few body-lengths
// ahead along a fan of directions, keeps clear of bodies, the rim, hot grills, fork stabs and the closing zone, then
// goes for food, the stage's prize, or — when it is big and brave — boosts to cut in front of you (or of the other
// team). Better rivals react faster, look further and hunt harder. The same brain flies your snake on autopilot
// (title screen, preview clips and the balance sweeps), aiming at the stage goal.
import { angDiff, clamp } from "./rng";
import { grillState, type Snake, type World } from "./world";

export interface Brain { t: number; aim: number; mode: "food" | "hunt" | "goal" | "wander"; tx: number; ty: number; skill: number; wobble: number }

const FAN = [0, 0.32, -0.32, 0.65, -0.65, 1.0, -1.0, 1.4, -1.4, 1.9, -1.9, Math.PI];

/** where the other heads near this snake will be a moment from now: a short capsule ahead of each head
 *  (a careful snake keeps out of them; a careless one only sees bodies) */
function headsAhead(w: World, s: Snake, care: number) {
  const out: number[] = [];
  if (care <= 0) return out;
  for (const o of w.snakes) {
    if (o === s || !o.alive || w.friends(o, s)) continue;
    const dx = o.x - s.x, dy = o.y - s.y;
    if (dx * dx + dy * dy > 260 * 260) continue;
    out.push(o.x, o.y, Math.cos(o.ang) * 55 * care, Math.sin(o.ang) * 55 * care, o.r + 10 * care);
  }
  return out;
}
let HEADS: number[] = [];
/** this rival doesn't watch for your body (takedown stages: some rivals are careless) */
let BLIND = false;
function nearHead(x: number, y: number, r: number): boolean {
  const h = HEADS;
  for (let i = 0; i < h.length; i += 5) {
    // distance from the point to the segment head → head + ahead
    const ax = h[i], ay = h[i + 1], vx = h[i + 2], vy = h[i + 3], rr = h[i + 4] + r;
    const L = vx * vx + vy * vy || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / L));
    const qx = ax + vx * t - x, qy = ay + vy * t - y;
    if (qx * qx + qy * qy < rr * rr) return true;
  }
  return false;
}

function blocked(w: World, s: Snake, x: number, y: number, pad: number): boolean {
  if (Math.hypot(x, y) > w.R - s.r - pad) return true;
  if (HEADS.length && nearHead(x, y, s.r)) return true;
  if (w.zone.on && Math.hypot(x, y) > w.zone.r - 14 && Math.hypot(s.x, s.y) < w.zone.r) return true;
  for (const p of w.pools) if (p.kind === "grill" && grillState(p, w.t + 0.6) > 0 && Math.hypot(x - p.x, y - p.y) < p.r + s.r + pad) return true;
  for (const m of w.stabs) if (Math.hypot(x - m.x, y - m.y) < m.r + s.r + 6) return true;
  return w.bodyNear(x, y, s.r + 5 + pad * 0.3, s, BLIND) >= 0;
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
    const score = clear * 10 - Math.abs(off) * 3.2 - Math.abs(angDiff(s.ang, a)) * 0.8;
    if (clear === steps && off === 0) return a;
    if (score > bestScore) { bestScore = score; best = a; }
  }
  return best;
}

function nearest<T extends { x: number; y: number }>(a: T[], s: Snake, max = Infinity): T | null {
  let best: T | null = null, bd = max * max;
  for (const p of a) { const d = (p.x - s.x) ** 2 + (p.y - s.y) ** 2; if (d < bd) { bd = d; best = p; } }
  return best;
}

/** a snake that this one may hunt (the other team, or anyone in free-for-all) */
function prey(w: World, s: Snake, range: number, smallerOnly: boolean): Snake | null {
  let best: Snake | null = null, bd = range;
  for (const o of w.snakes) {
    if (o === s || !o.alive || o.boss || o.invuln > 0 || w.friends(o, s)) continue;
    if (smallerOnly && o.len > s.len * 1.6) continue;
    const d = Math.hypot(o.x - s.x, o.y - s.y);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}

export function thinkRival(w: World, s: Snake, dt: number, auto = false) {
  let b = s.brain;
  if (!b) { b = s.brain = { t: 0, aim: s.ang, mode: "food", tx: 0, ty: 0, skill: w.autoSkill, wobble: 0 }; }
  b.t -= dt;
  s.want = b.aim;
  if (b.t > 0) return;
  const skill = auto ? w.autoSkill : b.skill;
  b.t = auto ? 0.06 + (1 - skill) * 0.2 : 0.1 + (1 - skill) * 0.26;
  const P = w.player, R = w.R, k = w.def.kind;
  let tx = b.tx, ty = b.ty;
  const fx = s.x + Math.cos(s.ang) * 50, fy = s.y + Math.sin(s.ang) * 50;
  s.boosting = false;
  const zoneR = w.zone.on ? w.zone.r : R;
  const dCenter = Math.hypot(s.x, s.y);
  const food = (range: number) => {
    const fi = w.foodNear(fx, fy, range);
    // a careful snake leaves food that lies right against another body
    if (fi >= 0 && (skill < 0.45 || w.bodyNear(w.food[fi].x, w.food[fi].y, s.r + 14, s) < 0)) { tx = w.food[fi].x; ty = w.food[fi].y; b!.mode = "food"; return true; }
    return false;
  };
  const wander = () => { if (b!.mode !== "wander" || Math.hypot(tx - s.x, ty - s.y) < 40) { const p = w.freeSpot(Math.min(R, zoneR) * 0.7, 40); tx = p.x; ty = p.y; b!.mode = "wander"; } };
  const cutOff = (o: Snake, boostChance: number) => {
    const lead = 70 + o.r * 4;
    tx = o.x + Math.cos(o.ang) * lead; ty = o.y + Math.sin(o.ang) * lead; b!.mode = "hunt";
    const d = Math.hypot(o.x - s.x, o.y - s.y);
    if (d < 200 && s.energy > 0.35 && Math.random() < boostChance) s.boosting = true;
  };

  if (w.zone.on && dCenter > zoneR * (w.zone.phase > 0 || w.zone.from !== w.zone.to ? 0.78 : 0.95)) {
    // back into the zone: each snake to its own spot inside it (not all to the middle at once)
    const a = b.wobble + (auto ? 0 : w.t * 0.05);
    tx = Math.cos(a) * zoneR * 0.4; ty = Math.sin(a) * zoneR * 0.4; b.mode = "goal";
    if (dCenter > zoneR * 0.97 && s.energy > 0.3) s.boosting = true;
  }
  else if (auto) {
    switch (k) {
      case "feast": { const g = nearest(w.food.filter((f) => f.kind === 1), s); if (g) { tx = g.x; ty = g.y; b.mode = "goal"; if (skill > 0.5 && Math.hypot(g.x - s.x, g.y - s.y) < 260 && s.energy > 0.5) s.boosting = true; } else if (!food(240)) wander(); break; }
      case "takedown": {
        const o = s.len > 26 ? prey(w, s, 300 + 200 * skill, true) : null;
        if (o && Math.random() < 0.3 + skill * 0.7) cutOff(o, skill * 0.8);
        else if (!food(240)) wander();
        break;
      }
      case "plate": {
        const pl = w.plate, d = Math.hypot(pl.x - s.x, pl.y - s.y);
        if (d > pl.r * 0.5) { tx = pl.x; ty = pl.y; b.mode = "goal"; if (d > 300 && s.energy > 0.6 && skill > 0.4) s.boosting = true; }
        else { const a = Math.atan2(s.y - pl.y, s.x - pl.x) + 0.9; tx = pl.x + Math.cos(a) * pl.r * 0.45; ty = pl.y + Math.sin(a) * pl.r * 0.45; b.mode = "goal"; }
        break;
      }
      case "boss": {
        const B = w.boss;
        if (B && B.alive) {
          // get across the boss's path a little ahead of it, so it runs into your body
          const side = Math.sin(w.t * 0.5) > 0 ? 1 : -1, ahead = 140 + B.r * 3;
          tx = B.x + Math.cos(B.ang) * ahead + Math.cos(B.ang + Math.PI / 2) * side * 60; ty = B.y + Math.sin(B.ang) * ahead + Math.sin(B.ang + Math.PI / 2) * side * 60;
          b.mode = "goal";
          if (s.len < 40 && Math.hypot(B.x - s.x, B.y - s.y) > 260) { if (!food(200)) wander(); }
        } else if (!food(240)) wander();
        break;
      }
      case "team": {
        const o = s.len > 40 ? prey(w, s, 260 * skill, true) : null;
        if (o && Math.random() < skill * 0.5) cutOff(o, skill * 0.6); else if (!food(260)) wander();
        break;
      }
      default: if (!food(260)) wander();
    }
  } else {
    // rivals: hunt you (or the other team) when big and brave enough, else feed, sometimes go for the prize
    const target = w.def.kind === "team" ? prey(w, s, 140 + 260 * b.skill, false) : P.alive && !w.friends(P, s) ? P : null;
    const dp = target ? Math.hypot(target.x - s.x, target.y - s.y) : 1e9;
    const brave = target && s.len > target.len * 0.75 && b.skill > 0.3;
    // only some rivals are hunters (more of them later on), and only a few hunt at once — the rest feed
    const hunter = b.wobble / 6 < 0.16 + w.def.d * 0.34 - w.assist * 0.1;
    let hunters = 0;
    if (hunter && b.mode !== "hunt") for (const o of w.snakes) if (o !== s && o.alive && o.brain && !o.minion && o.brain.mode === "hunt") hunters++;
    const room = b.mode === "hunt" || hunters < 1 + Math.floor(w.def.d * 2.5);
    if (target && brave && hunter && room && dp < 110 + 230 * b.skill && target.invuln <= 0 && !s.minion) cutOff(target, b.skill * 0.85);
    else if (s.minion && P.alive) { tx = P.x + Math.cos(P.ang) * 60; ty = P.y + Math.sin(P.ang) * 60; b.mode = "hunt"; }
    else if (k === "plate" && b.wobble / 6 < 0.08 + w.def.d * 0.3 - w.assist * 0.08) {
      // contest the plate: ride round inside it (not all piled on the middle)
      const pl = w.plate, d = Math.hypot(pl.x - s.x, pl.y - s.y);
      if (d > pl.r * 0.7) { tx = pl.x; ty = pl.y; } else { const a = Math.atan2(s.y - pl.y, s.x - pl.x) + 0.8; tx = pl.x + Math.cos(a) * pl.r * 0.55; ty = pl.y + Math.sin(a) * pl.r * 0.55; }
      b.mode = "goal";
    }
    else if (k === "feast" && b.wobble > 2.6) { const g = nearest(w.food.filter((f) => f.kind === 1), s, 520); if (g) { tx = g.x; ty = g.y; b.mode = "goal"; } else if (!food(200 + 120 * b.skill)) wander(); }
    else if (!food(200 + 120 * b.skill)) wander();
  }
  b.tx = tx; b.ty = ty;
  HEADS = headsAhead(w, s, auto ? 0.4 + skill * 0.6 : 0.35 + b.skill * 0.55);
  BLIND = !auto && k === "takedown" && b.wobble / 6 < 0.75 - w.def.d * 0.3;
  let desired = Math.atan2(ty - s.y, tx - s.x);
  desired += Math.sin(w.t * 1.7 + b.wobble) * (1 - skill) * (auto ? 0.5 : 0.35);
  const look = s.r * 3 + 30 + (auto ? 40 + 70 * skill : 40 + 80 * b.skill);
  b.aim = steer(w, s, desired, look);
  HEADS = []; BLIND = false;
  s.want = b.aim;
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
    if (B.dashT <= 0 && dp < 420 && dp > 90) { B.dash = 0.75 + (B.tier === 2 ? 0.25 : 0); B.dashT = clamp((B.tier === 2 ? 4.2 : 5.6) - w.def.d * 1.2 + w.assist * 1.5, 2.5, 9); }
  } else { const p = w.freeSpot(w.R * 0.5, 40); tx = p.x; ty = p.y; }
  b.aim = Math.atan2(ty - s.y, tx - s.x);
  if (Math.hypot(s.x, s.y) > w.R - 140) b.aim = Math.atan2(-s.y, -s.x) + Math.sin(w.t) * 0.6;
  s.want = b.aim;
}
