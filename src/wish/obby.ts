// The Sky Obby: a floating parkour course that leaves the beach and arcs over the sea, climbing as it goes — round
// pads, sliding pads, lifts, crumbling pads, spring mushrooms that fling you high, pads swept by spinning bars,
// checkpoint pads with flags and stars to grab — to a finish islet with the flag. Every course is built from the
// phase's seed so it never repeats, and every gap is in reach of a running jump (spring pads cover the big climbs).
import { rng } from "./stages";
import type { World } from "./world";
import type { Island } from "./islands";

export type PieceKind = "pad" | "mover" | "lift" | "crumble" | "bounce" | "spin" | "check" | "finish";
export interface Piece {
  kind: PieceKind; x: number; y: number; z: number; r: number; bx: number; by: number; bz: number;
  ax: number; az: number; amp: number; spd: number; ph: number; spinA: number; fall: number; down: number; slot: number; bar: number; star: boolean; got: boolean; starSlot: number;
}
export class Course {
  pieces: Piece[] = []; lastCheck = 0; done = false;
  build(world: World, isl: Island, sx: number, sz: number, heading: number, len: number, d: number, seed: number) {
    const R = rng(seed ^ 0x5eed), P: Piece[] = [];
    const padB = world.batch("pad", 130), bounceB = world.batch("bouncer", 24), barB = world.batch("spinbar", 24), flagB = world.batch("flag", 2), chkB = world.batch("checkpoint", 22), starB = world.batch("star", 64);
    let x = sx, z = sz, y = 0.9, h = heading, prevR = 2.2;
    const tangent = heading + (R() < 0.5 ? 1 : -1) * Math.PI / 2;
    const mk = (kind: PieceKind, r: number): Piece => ({ kind, x, y, z, r, bx: x, by: y, bz: z, ax: 0, az: 0, amp: 0, spd: 0, ph: R() * 6.28, spinA: R() * 6.28, fall: 0, down: 0, slot: -1, bar: -1, star: false, got: false, starSlot: -1 });
    P.push(mk("check", 2.6));
    let sinceCheck = 0, sinceBounce = 3;
    for (let i = 1; i <= len; i++) {
      const last = i === len;
      let kind: PieceKind = "pad";
      const roll = R();
      if (last) kind = "finish";
      else if (sinceCheck >= 6) kind = "check";
      else if (sinceBounce > 4 && roll < 0.14 + d * 0.06) kind = "bounce";
      else if (i > 2 && roll < 0.3 + d * 0.15) kind = "mover";
      else if (i > 3 && roll < 0.42 + d * 0.15) kind = "crumble";
      else if (i > 4 && roll < 0.5 + d * 0.15) kind = "lift";
      else if (i > 5 && roll < 0.58 + d * 0.15) kind = "spin";
      const r = kind === "finish" ? 5 : kind === "check" ? 2.6 : kind === "spin" ? 2.6 : kind === "bounce" ? 1.5 : 1.5 + R() * (1.0 - d * 0.4);
      // steer: out to sea first, then along the coast in a lazy arc
      const want = i < 4 ? heading : tangent + Math.sin(i * 0.11 + seed) * 1.25 + Math.sin(i * 0.37) * 0.3;
      let dh = want - h; while (dh > Math.PI) dh -= Math.PI * 2; while (dh < -Math.PI) dh += Math.PI * 2;
      h += dh * 0.35 + (R() - 0.5) * 0.5;
      const prev = P[P.length - 1], gap = (prev.kind === "bounce" ? 3.4 : 1.3 + d * 1.4 + R() * 0.9) * (kind === "mover" ? 0.9 : 1);
      const dist = prevR + r + gap;
      x += Math.cos(h) * dist; z += Math.sin(h) * dist;
      y = prev.kind === "bounce" ? y + 3.0 + R() * 0.8 : Math.max(0.9, y + (R() < 0.6 ? 0.3 + R() * 0.9 : -0.4 - R() * 0.4));
      const p = mk(kind, r); p.y = p.by = y; p.x = p.bx = x; p.z = p.bz = z;
      if (kind === "mover") { const a = h + Math.PI / 2; p.ax = Math.cos(a); p.az = Math.sin(a); p.amp = 2 + R() * 2 + d * 1.5; p.spd = 0.7 + d * 0.6; }
      if (kind === "lift") { p.amp = 1.2 + R() * 0.8; p.spd = 0.8 + d * 0.5; }
      if (kind === "spin") p.spd = (R() < 0.5 ? 1 : -1) * (1.2 + d * 1.3);
      if (kind !== "finish" && kind !== "check" && R() < 0.4) p.star = true;
      P.push(p); prevR = r;
      sinceCheck = kind === "check" ? 0 : sinceCheck + 1; sinceBounce = kind === "bounce" ? 0 : sinceBounce + 1;
    }
    // draw it
    const top = isl.grass, side = isl.rock, dots = isl.houseB[0];
    for (const p of P) {
      if (p.kind === "bounce") p.slot = bounceB.add(p.x, p.y, p.z, 0, p.r, "#FF6AA8", "#7A5AC8", undefined, 1);
      else p.slot = padB.add(p.x, p.y, p.z, p.ph, p.r, p.kind === "crumble" ? "#D8B88A" : p.kind === "check" ? "#7AE0C8" : top, p.kind === "crumble" ? "#A8784A" : side, p.kind === "crumble" ? "#8A5A3A" : dots, 1);
      if (p.kind === "spin") p.bar = barB.add(p.x, p.y + 0.1, p.z, p.spinA, p.r * 0.95, undefined, undefined, undefined, 1);
      if (p.kind === "check" && p !== P[0]) chkB.add(p.x + p.r * 0.6, p.y + 0.1, p.z, 0, 1, "#7AF2D8");
      if (p.kind === "finish") flagB.add(p.x, p.y + 0.15, p.z, 0, 1.4, "#FF5A8A", "#FFD23A");
      if (p.star) p.starSlot = starB.add(p.x, p.y + 1.6, p.z, 0, 1);
    }
    this.pieces = P; this.lastCheck = 0; this.done = false;
  }
  update(dt: number, t: number, world: World) {
    const padB = world.get("pad"), barB = world.get("spinbar"), bounceB = world.get("bouncer"), starB = world.get("star");
    for (const p of this.pieces) {
      const ox = p.x, oz = p.z, oy = p.y;
      if (p.kind === "mover") { const s = Math.sin(t * p.spd + p.ph) * p.amp; p.x = p.bx + p.ax * s; p.z = p.bz + p.az * s; }
      if (p.kind === "lift") p.y = p.by + (Math.sin(t * p.spd + p.ph) * 0.5 + 0.5) * p.amp;
      if (p.kind === "crumble") {
        if (p.fall > 0) { p.fall -= dt; if (p.fall <= 0) p.down = 3.2; }
        if (p.down > 0) { p.down -= dt; p.y = p.by - Math.min(12, (3.2 - p.down) * 10); if (p.down <= 0) p.y = p.by; }
      }
      if (p.kind === "spin") { p.spinA += p.spd * dt; barB?.place(p.bar, p.x, p.y + 0.1, p.z, p.spinA, p.r * 0.95, 1); }
      if (ox !== p.x || oz !== p.z || oy !== p.y || (p.kind === "crumble" && p.fall > 0)) {
        const shake = p.kind === "crumble" && p.fall > 0 ? Math.sin(t * 60) * 0.06 : 0;
        if (p.kind === "bounce") bounceB?.place(p.slot, p.x, p.y, p.z, 0, p.r, 1); else padB?.place(p.slot, p.x + shake, p.y, p.z, p.ph, p.r, 1);
      }
      if (p.star && !p.got && starB) starB.place(p.starSlot, p.x, p.y + 1.6 + Math.sin(t * 3 + p.ph) * 0.15, p.z, t * 2.5, 1);
    }
  }
  /** the top of whatever pad is under (x, z) at or below height y (with a step-up margin); -99 if none */
  ground(x: number, z: number, y: number, r: number): { top: number; p: Piece | null } {
    let best = -99, bp: Piece | null = null;
    for (const p of this.pieces) {
      if (p.kind === "crumble" && p.down > 0) continue;
      const dx = x - p.x, dz = z - p.z, rr = p.r + r * 0.5;
      if (dx * dx + dz * dz > rr * rr) continue;
      const top = p.y + (p.kind === "bounce" ? 0.8 : 0.14);
      if (top <= y + 0.45 && top > best) { best = top; bp = p; }
    }
    return { top: best, p: bp };
  }
  /** pads you would run into from the side: push out */
  pushOut(pos: { x: number; y: number; z: number }, r: number) {
    for (const p of this.pieces) {
      if (p.kind === "crumble" && p.down > 0) continue;
      const top = p.y + 0.14; if (pos.y >= top - 0.45 || pos.y < p.y - 1.2) continue;
      const dx = pos.x - p.x, dz = pos.z - p.z, rr = p.r + r, d2 = dx * dx + dz * dz;
      if (d2 < rr * rr) { const d = Math.sqrt(d2) || 0.01; pos.x = p.x + (dx / d) * rr; pos.z = p.z + (dz / d) * rr; }
    }
  }
  /** a spinning bar sweeping across (x, z) at feet height y: the push direction, or null */
  barHit(x: number, z: number, y: number): [number, number] | null {
    for (const p of this.pieces) {
      if (p.kind !== "spin" || y > p.y + 1.2 || y < p.y - 0.3) continue;
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d > p.r * 1.95 + 0.4 || d < 0.5) continue;
      const ca = Math.cos(p.spinA), sa = Math.sin(p.spinA);
      // the bar runs along its local x axis (turned by spinA about y): distance of the point from that line
      const along = dx * ca - dz * sa, off = dx * sa + dz * ca;
      if (Math.abs(off) < 0.55 && Math.abs(along) < p.r * 0.95 * 2) { const s = Math.sign(p.spd) * Math.sign(along || 1); return [sa * s * 9, ca * s * 9]; }
    }
    return null;
  }
}
