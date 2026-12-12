// Rustbowl Derby — the arena for a stage, built from its seed: the floor plan (a round bowl, an oval, a rounded
// square, an octagon, a stadium, a cross, a ring round an island, a peanut-shaped double bowl), its walls (and, in the
// rooftop, dock, quarry and lava arenas, stretches with no wall where a car can go over the edge), what stands in it
// (tyre stacks, concrete blocks, explosive barrels, wreck piles, hay bales, containers, rocks, snow banks), jump ramps,
// the hazards (oil, mud, fire jets, crusher presses, a wrecking ball, spike strips, conveyor belts), the spots where
// repair kits and power-ups drop and the starting grid. Crash races get a looping track that crosses itself (a figure
// eight, later a three-way trefoil) with walls cut open at the crossings.
import { Rng, clamp, hash } from "./core";
import type { StageDef } from "./stages";
import { GRIP, WORLDS, type Edge, type Ground, type HazKind, type Shape, type WallKind } from "./worlds";

export interface P2 { x: number; z: number }
/** a wall: from a to b, n points into the arena */
export interface Seg { ax: number; az: number; bx: number; bz: number; nx: number; nz: number; tx: number; tz: number; len: number; open: boolean }
export type ObsKind = "tyres" | "block" | "barrel" | "pillar" | "wreck" | "bale" | "container" | "rock" | "bank" | "post" | "island";
export interface Obs { id: number; k: ObsKind; x: number; z: number; r: number; box: boolean; hw: number; hd: number; rot: number; h: number; alive: boolean }
export interface Ramp { id: number; x: number; z: number; rot: number; hw: number; hl: number; h: number }
export type HazType = Exclude<HazKind, "barrels" | "rocks">;
export interface Haz { id: number; k: HazType; x: number; z: number; r: number; hw: number; hd: number; rot: number; per: number; ph: number; len: number; amp: number }
export interface Spawn { x: number; z: number; a: number }
export interface Track { pts: P2[]; cum: number[]; L: number; W: number }
export interface Arena {
  shape: Shape | "track"; R: number; poly: P2[]; segs: Seg[]; edge: Edge; wall: WallKind;
  obs: Obs[]; ramps: Ramp[]; haz: Haz[]; pads: P2[]; spawns: Spawn[]; track: Track | null;
  /** crown spots (the zone moves between them) */
  zones: P2[];
  ground: Ground; grip: number; drag: number;
  /** falling rocks in this arena */
  rocks: boolean;
  /** the bounding radius (for the camera, the stands, the ring of fire) */
  ext: number;
}

// ---------------------------------------------------------------- helpers
export function pointIn(poly: P2[], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}
/** distance from (x, z) to segment s, and how far along it */
export function segDist(s: Seg, x: number, z: number): number {
  const px = x - s.ax, pz = z - s.az;
  const t = clamp((px * s.tx + pz * s.tz) / s.len, 0, 1);
  return Math.hypot(px - s.tx * s.len * t, pz - s.tz * s.len * t);
}
function mkSeg(a: P2, b: P2, inward: 1 | -1, open = false): Seg {
  const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1;
  const tx = dx / len, tz = dz / len;
  // left normal of a→b is (-tz, tx); for a counter-clockwise polygon that points inside
  return { ax: a.x, az: a.z, bx: b.x, bz: b.z, tx, tz, len, nx: -tz * inward, nz: tx * inward, open };
}
/** how far from the middle the wall is, looking along angle t */
export function rayR(segs: Seg[], t: number): number {
  const dx = Math.cos(t), dz = Math.sin(t);
  let best = 1e9;
  for (const s of segs) {
    const ex = s.bx - s.ax, ez = s.bz - s.az, den = ex * dz - dx * ez;
    if (Math.abs(den) < 1e-9) continue;
    const u = (ex * s.az - s.ax * ez) / den, v = (dx * s.az - dz * s.ax) / den;
    if (u > 0 && v >= 0 && v <= 1) best = Math.min(best, u);
  }
  return best === 1e9 ? 20 : best;
}
function area(poly: P2[]) { let s = 0; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) s += (poly[j].x - poly[i].x) * (poly[j].z + poly[i].z); return s / 2; }

/** the floor plan's outline, counter-clockwise, radius about R */
function outline(shape: Shape, R: number, r: Rng): P2[] {
  const out: P2[] = [];
  const polar = (n: number, f: (t: number) => number, sx = 1, sz = 1) => { for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2, k = f(t); out.push({ x: Math.cos(t) * k * sx, z: Math.sin(t) * k * sz }); } };
  switch (shape) {
    case "bowl": polar(44, () => R); break;
    case "oval": polar(48, () => R, 1.24, 0.82); break;
    case "octagon": { const ph = Math.PI / 8; for (let i = 0; i < 8; i++) { const t = ph + (i / 8) * Math.PI * 2; out.push({ x: Math.cos(t) * R * 1.04, z: Math.sin(t) * R * 1.04 }); } break; }
    case "square": {
      const h = R * 0.9, c = R * 0.28;
      for (let q = 0; q < 4; q++) {
        const cx = (q === 0 || q === 3 ? 1 : -1) * (h - c), cz = (q < 2 ? 1 : -1) * (h - c);
        const a0 = (q * Math.PI) / 2;
        for (let k = 0; k <= 5; k++) { const t = a0 + (k / 5) * (Math.PI / 2); out.push({ x: cx + Math.cos(t) * c, z: cz + Math.sin(t) * c }); }
      }
      break;
    }
    case "stadium": {
      const hl = R * 0.62, rr = R * 0.78;
      for (let k = 0; k <= 16; k++) { const t = -Math.PI / 2 + (k / 16) * Math.PI; out.push({ x: hl + Math.cos(t) * rr, z: Math.sin(t) * rr }); }
      for (let k = 0; k <= 16; k++) { const t = Math.PI / 2 + (k / 16) * Math.PI; out.push({ x: -hl + Math.cos(t) * rr, z: Math.sin(t) * rr }); }
      break;
    }
    case "cross": {
      const a = R * 0.52, b = R * 1.12;
      const pts: [number, number][] = [[b, -a], [b, a], [a, a], [a, b], [-a, b], [-a, a], [-b, a], [-b, -a], [-a, -a], [-a, -b], [a, -b], [a, -a]];
      // round the inside corners a little so cars don't wedge in them
      for (let i = 0; i < pts.length; i++) out.push({ x: pts[i][0], z: pts[i][1] });
      break;
    }
    case "ring": polar(44, () => R * 1.05); break;
    case "eight": polar(56, (t) => R * (0.78 + 0.3 * Math.cos(2 * t)), 1.18, 1); break;
  }
  void r;
  if (area(out) < 0) out.reverse();
  return out;
}

const KINDS: Record<WallKind, ObsKind[]> = {
  tyres: ["tyres", "block", "wreck"], concrete: ["block", "tyres", "pillar"], containers: ["container", "wreck", "block"], bales: ["bale", "tyres", "post"],
  snow: ["bank", "tyres", "rock"], rails: ["block", "container", "pillar"], fence: ["post", "wreck", "tyres"], logs: ["post", "wreck", "rock"], rock: ["rock", "block", "wreck"],
};

// ---------------------------------------------------------------- the arena
export function buildArena(def: StageDef): Arena {
  const r = new Rng(hash(def.seed, 0xa7e4));
  const W = WORLDS[def.w2];
  const G = GRIP[W.ground];
  if (def.type === "race") return buildTrack(def, r);
  const R = def.size, shape = def.shape;
  const poly = outline(shape, R, r);
  if (def.mirror) for (const p of poly) p.x = -p.x;
  if (area(poly) < 0) poly.reverse();
  const dk = Math.min(1, def.d);
  // open stretches (no wall) in the edge arenas: more of the rim opens up as it gets harder
  const n = poly.length;
  const openK = W.edge === "none" || def.type === "boss" ? 0 : W.edge === "roof" ? 0.35 + dk * 0.3 : W.edge === "water" ? 0.25 + dk * 0.2 : 0.18 + dk * 0.22;
  const openAt = new Array<boolean>(n).fill(false);
  if (openK > 0) {
    const arcs = W.edge === "roof" ? 3 : 2, per = Math.max(1, Math.round((n * openK) / arcs));
    for (let a = 0; a < arcs; a++) { const s0 = Math.floor(((a + r.range(0.1, 0.5)) / arcs) * n); for (let k = 0; k < per; k++) openAt[(s0 + k) % n] = true; }
    // never open right behind the player's spawn
    for (let i = 0; i < n; i++) { const p = poly[i]; if (p.z > R * 0.55 && Math.abs(p.x) < R * 0.5) openAt[i] = false; }
  }
  const segs: Seg[] = [];
  for (let i = 0; i < n; i++) segs.push(mkSeg(poly[i], poly[(i + 1) % n], 1, openAt[i]));
  const obs: Obs[] = [], ramps: Ramp[] = [], haz: Haz[] = [], pads: P2[] = [];
  let id = 1;
  const inside = (x: number, z: number, m: number) => pointIn(poly, x, z) && segs.every((s) => segDist(s, x, z) > m);
  const clear = (x: number, z: number, m: number) => obs.every((o) => Math.hypot(o.x - x, o.z - z) > m + (o.box ? Math.max(o.hw, o.hd) : o.r)) && ramps.every((q) => Math.hypot(q.x - x, q.z - z) > m + q.hl) && haz.every((h) => Math.hypot(h.x - x, h.z - z) > m + Math.max(h.r, h.hw, h.hd) * 0.8);
  // the grid: everyone on a circle facing the middle; you at the bottom (+z), rivals spread round
  const spawns: Spawn[] = [];
  const total = 1 + def.rivals + (def.type === "boss" ? 1 : 0);
  for (let i = 0; i < Math.max(total, 2); i++) {
    const t = Math.PI / 2 + (i / Math.max(total, 2)) * Math.PI * 2;
    const rr = rayR(segs, t) * 0.7;
    const x = Math.cos(t) * rr, z = Math.sin(t) * rr;
    spawns.push({ x, z, a: Math.atan2(-x, -z) });
  }
  const keep = (x: number, z: number, m: number) => spawns.every((s) => Math.hypot(s.x - x, s.z - z) > m) && Math.hypot(x, z) > 0;
  // the centre piece
  if (shape === "ring") obs.push({ id: id++, k: "island", x: 0, z: 0, r: R * 0.3, box: false, hw: 0, hd: 0, rot: 0, h: 1.4, alive: true });
  else if (def.type !== "crown" && r.chance(0.55)) {
    const k = r.pick(KINDS[W.wall]);
    if (k === "container" || k === "block") obs.push({ id: id++, k, x: 0, z: 0, r: 0, box: true, hw: k === "container" ? 6 : 3.2, hd: k === "container" ? 1.3 : 1.6, rot: r.range(0, Math.PI), h: k === "container" ? 2.6 : 1.2, alive: true });
    else obs.push({ id: id++, k: k === "post" ? "wreck" : k, x: 0, z: 0, r: k === "wreck" ? 2.8 : 2.4, box: false, hw: 0, hd: 0, rot: r.range(0, 6.28), h: 1.6, alive: true });
  }
  // obstacles round the arena
  const nObs = Math.round(2 + R / 14 + r.range(0, 2));
  for (let i = 0, tries = 0; i < nObs && tries < 200; tries++) {
    const t = r.range(0, Math.PI * 2), rr = R * r.range(0.25, 0.85);
    const x = Math.cos(t) * rr * (shape === "oval" ? 1.2 : 1), z = Math.sin(t) * rr * (shape === "oval" ? 0.8 : 1);
    if (!inside(x, z, 5) || !clear(x, z, 6) || !keep(x, z, 7)) continue;
    const k = r.pick(KINDS[W.wall]);
    if (k === "block" || k === "container") obs.push({ id: id++, k, x, z, r: 0, box: true, hw: k === "container" ? 3.2 : 1.8, hd: k === "container" ? 1.25 : 0.9, rot: r.range(0, Math.PI), h: k === "container" ? 2.6 : 1.1, alive: true });
    else obs.push({ id: id++, k, x, z, r: k === "post" ? 0.5 : k === "rock" ? r.range(1.4, 2.2) : k === "bank" ? 2.2 : k === "bale" ? 1.2 : k === "wreck" ? 2 : 1.3, box: false, hw: 0, hd: 0, rot: r.range(0, 6.28), h: k === "post" ? 2.2 : 1.3, alive: true });
    i++;
  }
  // explosive barrels in small groups
  if (W.hazards.includes("barrels")) {
    const groups = Math.round(1 + dk * 2);
    for (let g = 0, tries = 0; g < groups && tries < 100; tries++) {
      const t = r.range(0, Math.PI * 2), rr = R * r.range(0.3, 0.8), x = Math.cos(t) * rr, z = Math.sin(t) * rr;
      if (!inside(x, z, 4) || !clear(x, z, 4) || !keep(x, z, 7)) continue;
      const m = r.int(2, 3);
      for (let k = 0; k < m; k++) obs.push({ id: id++, k: "barrel", x: x + Math.cos(k * 2.1) * 1.3, z: z + Math.sin(k * 2.1) * 1.3, r: 0.55, box: false, hw: 0, hd: 0, rot: 0, h: 1.2, alive: true });
      g++;
    }
  }
  // jump ramps
  const nRamps = def.type === "boss" ? 1 : Math.round(r.range(0.6, 2.4));
  for (let i = 0, tries = 0; i < nRamps && tries < 120; tries++) {
    const t = r.range(0, Math.PI * 2), rr = R * r.range(0.3, 0.6), x = Math.cos(t) * rr, z = Math.sin(t) * rr;
    if (!inside(x, z, 9) || !clear(x, z, 7) || !keep(x, z, 8)) continue;
    // pointing roughly round the arena, so you can line up a jump at speed
    const rot = Math.atan2(-z, x) + (r.chance(0.5) ? 0 : Math.PI) + r.range(-0.4, 0.4);
    ramps.push({ id: id++, x, z, rot, hw: 2.6, hl: 3.2, h: 1.5 });
    i++;
  }
  // hazards
  const kinds = W.hazards.filter((k): k is HazType => k !== "barrels" && k !== "rocks");
  const nHaz = def.type === "duel" ? Math.round(dk * 2) : Math.round(0.6 + dk * 3.4 + Math.max(0, def.d - 1) * 3);
  for (let i = 0, tries = 0; i < nHaz && kinds.length && tries < 200; tries++) {
    const k = kinds[(i + r.int(0, kinds.length - 1)) % kinds.length];
    const t = r.range(0, Math.PI * 2), rr = R * r.range(0.2, 0.75), x = Math.cos(t) * rr * (shape === "oval" ? 1.2 : 1), z = Math.sin(t) * rr * (shape === "oval" ? 0.8 : 1);
    if (!inside(x, z, k === "ball" ? 4 : 6) || !clear(x, z, k === "ball" ? 4 : 5) || !keep(x, z, k === "fire" || k === "crusher" ? 9 : 6)) continue;
    const per = r.range(3.2, 5.5) - dk * 0.8, ph = r.range(0, 1);
    switch (k) {
      case "oil": haz.push({ id: id++, k, x, z, r: r.range(3, 4.6), hw: 0, hd: 0, rot: 0, per: 0, ph: 0, len: 0, amp: 0 }); break;
      case "mud": haz.push({ id: id++, k, x, z, r: r.range(4.5, 6.5), hw: 0, hd: 0, rot: 0, per: 0, ph: 0, len: 0, amp: 0 }); break;
      case "fire": haz.push({ id: id++, k, x, z, r: 2.3, hw: 0, hd: 0, rot: 0, per: per + 0.8, ph, len: 0, amp: 0 }); break;
      case "crusher": haz.push({ id: id++, k, x, z, r: 0, hw: 3.4, hd: 3.4, rot: r.range(0, 1.5), per: per + 1.5, ph, len: 0, amp: 0 }); break;
      case "spikes": haz.push({ id: id++, k, x, z, r: 0, hw: 4.2, hd: 0.55, rot: r.range(0, Math.PI), per: 0, ph: 0, len: 0, amp: 0 }); break;
      case "conveyor": haz.push({ id: id++, k, x, z, r: 0, hw: 3.2, hd: 9, rot: r.range(0, Math.PI * 2), per: 0, ph: 0, len: 0, amp: 0 }); break;
      case "ball": haz.push({ id: id++, k, x, z, r: 1.7, hw: 0, hd: 0, rot: r.range(0, Math.PI), per: r.range(3.6, 4.6), ph, len: 11, amp: 1.0 }); break;
    }
    i++;
  }
  // pickup spots
  for (let i = 0, tries = 0; i < 8 && tries < 200; tries++) {
    const t = (i / 8) * Math.PI * 2 + r.range(-0.3, 0.3), rr = R * r.range(0.3, 0.72), x = Math.cos(t) * rr * (shape === "oval" ? 1.2 : 1), z = Math.sin(t) * rr * (shape === "oval" ? 0.8 : 1);
    if (!inside(x, z, 4) || !clear(x, z, 3.5)) continue;
    pads.push({ x, z }); i++;
  }
  const zones: P2[] = [{ x: 0, z: 0 }];
  for (let i = 0, tries = 0; i < 3 && tries < 100; tries++) {
    const t = r.range(0, Math.PI * 2), rr = R * r.range(0.35, 0.55), x = Math.cos(t) * rr, z = Math.sin(t) * rr;
    if (!inside(x, z, 8) || !clear(x, z, 6)) continue;
    zones.push({ x, z }); i++;
  }
  if (def.type === "crown") for (let i = obs.length - 1; i >= 0; i--) if (zones.some((q) => Math.hypot(q.x - obs[i].x, q.z - obs[i].z) < 7.5 + obs[i].r)) obs.splice(i, 1);
  let ext = 0; for (const p of poly) ext = Math.max(ext, Math.hypot(p.x, p.z));
  return { shape, R, poly, segs, edge: openK > 0 ? W.edge : "none", wall: W.wall, obs, ramps, haz, pads, spawns, track: null, zones, ground: W.ground, grip: G.grip, drag: G.drag, rocks: W.hazards.includes("rocks"), ext };
}

// ---------------------------------------------------------------- crash-race tracks
function buildTrack(def: StageDef, r: Rng): Arena {
  const W = WORLDS[def.w2], G = GRIP[W.ground];
  const dk = Math.min(1, def.d);
  const trefoil = dk > 0.45 && r.chance(0.45);
  const raw: P2[] = [];
  const N = 720;
  const A = r.range(82, 96), B = r.range(78, 92), K = r.range(24, 27), wob = r.range(0, 5);
  for (let i = 0; i < N; i++) {
    const t = (i / N) * Math.PI * 2;
    if (trefoil) raw.push({ x: K * (Math.sin(t) + 2 * Math.sin(2 * t)), z: K * (Math.cos(t) - 2 * Math.cos(2 * t)) });
    else raw.push({ x: A * Math.sin(t), z: (B * Math.sin(2 * t)) / 2 + Math.sin(t * 3) * wob });
  }
  if (def.mirror) for (const p of raw) p.x = -p.x;
  // resample every 2 m
  const pts: P2[] = [];
  let acc = 0;
  pts.push({ ...raw[0] });
  for (let i = 1; i <= N; i++) {
    const a = raw[i - 1], b = raw[i % N];
    let d = Math.hypot(b.x - a.x, b.z - a.z), sx = a.x, sz = a.z;
    while (acc + d >= 2) {
      const k = (2 - acc) / d;
      sx += (b.x - sx) * k; sz += (b.z - sz) * k;
      pts.push({ x: sx, z: sz });
      d = Math.hypot(b.x - sx, b.z - sz); acc = 0;
    }
    acc += d;
  }
  if (Math.hypot(pts[pts.length - 1].x - pts[0].x, pts[pts.length - 1].z - pts[0].z) < 1) pts.pop();
  const n = pts.length, cum: number[] = [0];
  for (let i = 1; i <= n; i++) cum.push(cum[i - 1] + Math.hypot(pts[i % n].x - pts[i - 1].x, pts[i % n].z - pts[i - 1].z));
  const L = cum[n];
  const Wd = 7.2 - dk * 0.8;
  // the two walls, cut open where the other part of the track crosses
  const nearOther = (x: number, z: number, i: number) => {
    for (let j = 0; j < n; j += 2) {
      const di = Math.min(Math.abs(j - i), n - Math.abs(j - i));
      if (di < 18) continue;
      if (Math.hypot(pts[j].x - x, pts[j].z - z) < Wd + 2.5) return true;
    }
    return false;
  };
  const segs: Seg[] = [];
  const side = (sgn: 1 | -1) => {
    const o: P2[] = [];
    for (let i = 0; i < n; i++) {
      const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
      const tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1;
      o.push({ x: pts[i].x + (-tz / l) * Wd * sgn, z: pts[i].z + (tx / l) * Wd * sgn });
    }
    for (let i = 0; i < n; i += 2) {
      const a = o[i], b = o[(i + 2) % n];
      const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
      if (nearOther(mx, mz, i)) continue;
      // a wall on the left side (sgn 1) faces right, into the track
      segs.push(mkSeg(a, b, sgn === 1 ? -1 : 1));
    }
  };
  side(1); side(-1);
  // the grid: two by two behind the start line, you at the back
  const spawns: Spawn[] = [];
  const total = def.rivals + 1;
  for (let i = 0; i < total; i++) {
    const row = Math.floor(i / 2), col = i % 2 ? 1 : -1;
    const k = (n - 4 - row * 4 + n) % n;
    const a = pts[(k - 1 + n) % n], b = pts[(k + 1) % n];
    const tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1;
    spawns.push({ x: pts[k].x + (-tz / l) * 2.6 * col, z: pts[k].z + (tx / l) * 2.6 * col, a: Math.atan2(tx, tz) });
  }
  // the player starts in the middle of the grid
  const mid = Math.floor(spawns.length / 2);
  spawns.unshift(spawns.splice(mid, 1)[0]);
  const obs: Obs[] = [], ramps: Ramp[] = [], haz: Haz[] = [], pads: P2[] = [];
  let id = 1;
  const at = (s: number, off: number) => {
    const i = Math.floor((((s % L) + L) % L) / 2) % n, a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1;
    return { x: pts[i].x + (-tz / l) * off, z: pts[i].z + (tx / l) * off, a: Math.atan2(tx, tz), i };
  };
  // hazards and pickups along the track, away from the crossings and the start
  const kinds = W.hazards.filter((k): k is HazType => k === "oil" || k === "spikes" || k === "mud");
  const nHaz = Math.round(2 + dk * 5);
  for (let i = 0; i < nHaz && kinds.length; i++) {
    const s = L * ((i + 0.5 + r.range(-0.2, 0.2)) / nHaz) + 40, p = at(s, r.range(-Wd * 0.45, Wd * 0.45));
    if (nearOther(p.x, p.z, p.i)) continue;
    const k = r.pick(kinds);
    if (k === "spikes") haz.push({ id: id++, k, x: p.x, z: p.z, r: 0, hw: Wd * 0.45, hd: 0.55, rot: p.a, per: 0, ph: 0, len: 0, amp: 0 });
    else haz.push({ id: id++, k, x: p.x, z: p.z, r: k === "mud" ? 4 : 3, hw: 0, hd: 0, rot: 0, per: 0, ph: 0, len: 0, amp: 0 });
  }
  if (W.hazards.includes("barrels")) for (let i = 0; i < 3; i++) {
    const p = at(L * r.range(0.1, 0.9), r.chance(0.5) ? Wd - 1.4 : -Wd + 1.4);
    if (!nearOther(p.x, p.z, p.i)) obs.push({ id: id++, k: "barrel", x: p.x, z: p.z, r: 0.55, box: false, hw: 0, hd: 0, rot: 0, h: 1.2, alive: true });
  }
  for (let i = 0; i < 2; i++) {
    const p = at(L * (0.3 + i * 0.4) + r.range(-30, 30), 0);
    if (!nearOther(p.x, p.z, p.i)) ramps.push({ id: id++, x: p.x, z: p.z, rot: p.a, hw: 2.8, hl: 3.2, h: 1.3 });
  }
  for (let i = 0; i < 8; i++) { const p = at(L * ((i + 0.25) / 8), r.range(-3, 3)); if (!nearOther(p.x, p.z, p.i)) pads.push({ x: p.x, z: p.z }); }
  let ext = 0; for (const p of pts) ext = Math.max(ext, Math.hypot(p.x, p.z) + Wd);
  return { shape: "track", R: ext, poly: [], segs, edge: "none", wall: W.wall, obs, ramps, haz, pads, spawns, track: { pts, cum, L, W: Wd }, zones: [], ground: W.ground, grip: G.grip, drag: G.drag, rocks: false, ext };
}

/** where a car is along the race track: search near its last spot */
export function trackS(T: Track, x: number, z: number, near: number): { s: number; off: number } {
  const n = T.pts.length;
  const i0 = Math.round(near / 2);
  let best = 1e9, bi = i0;
  for (let k = -14; k <= 14; k++) {
    const i = ((i0 + k) % n + n) % n, p = T.pts[i];
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < best) { best = d; bi = i; }
  }
  const a = T.pts[(bi - 1 + n) % n], b = T.pts[(bi + 1) % n];
  const tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1;
  const off = ((x - T.pts[bi].x) * -tz + (z - T.pts[bi].z) * tx) / l;
  // keep laps counting: the s jumps by a lap when you cross the start
  let s = T.cum[bi];
  const lap = Math.floor(near / T.L);
  s += lap * T.L;
  if (s - near > T.L / 2) s -= T.L;
  if (near - s > T.L / 2) s += T.L;
  return { s, off };
}
/** a point on the track at distance s, offset sideways */
export function trackAt(T: Track, s: number, off = 0): { x: number; z: number; a: number } {
  const n = T.pts.length;
  const ss = ((s % T.L) + T.L) % T.L;
  const i = Math.min(n - 1, Math.floor(ss / 2));
  const a = T.pts[(i - 1 + n) % n], b = T.pts[(i + 1) % n];
  const tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1;
  return { x: T.pts[i].x + (-tz / l) * off, z: T.pts[i].z + (tx / l) * off, a: Math.atan2(tx, tz) };
}
