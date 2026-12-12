// Codefall Racer — the track designer. Every stage's road is drawn from its seed: a point-to-point data highway of
// straights, long sweepers, corners, S-bends, chicanes, hairpins, hills and dips, with its heading kept inside a
// wide fan so it never crosses itself. Pieces of road carry "sets": shards to grab, boost pads and booster strips,
// turbo rings, hearts, fields of data mines, sweeping viruses, code blocks that fall
// from the sky as riders come near (a red shadow shows where), firewalls with a gap (moving at higher stages), data
// pillars to slalom, laser fences that switch sides, sweeping drones, ramps over glitch gaps, split roads round a
// hole, edges that have been deleted, narrow bridges with no rails, road tiles that drop away as you come, ring
// tunnels and stretches with no rails. Every set leaves a way through; a breather follows each one, shorter as the
// stages climb. Distances are metres; s runs along the road, u across it (+ = right), h up from the road.
import { Rng, clamp, lerp, smooth } from "./core";
import type { StageDef } from "./stages";

export const DS = 2;
export type OKind = "pad" | "bit" | "block" | "wall" | "laser" | "pillar" | "drone" | "gate" | "ring" | "mine" | "virus" | "heart" | "boost";
export interface Gap { c: number; hw: number; amp: number; f: number; ph: number }
export interface TObj {
  id: number; k: OKind; s: number; u: number;
  /** half size across the road and along it */
  w: number; l: number;
  /** block: trigger distance; laser: period; drone: sweep amplitude; bit: 1 = heist shard */
  a: number;
  /** block: fall time; laser: 0 = always on, 1 = switching halves; drone: frequency */
  b: number;
  /** laser: which half first (-1 left / 1 right / 0 full); ring: arch index */
  c: number;
  ph: number;
  gaps?: Gap[];
  alive: boolean;
  /** block: seconds since it started falling (-1 = waiting up in the code rain) */
  t: number;
}
export interface Hole { s0: number; s1: number; u0: number; u1: number; kind: "gap" | "tile" | "edge" | "split"; trig: number; t: number }
export interface Ramp { s0: number; s1: number; h: number }
export interface Piece { s0: number; s1: number; kind: string; set: string }
export interface Track {
  len: number; n: number;
  x: Float32Array; y: Float32Array; z: Float32Array; yaw: Float32Array; bank: Float32Array; W: Float32Array; k: Float32Array;
  railL: Uint8Array; railR: Uint8Array;
  holes: Hole[]; ramps: Ramp[]; objs: TObj[]; pieces: Piece[];
  start: number; finish: number;
  gates: number[]; tunnels: { s0: number; s1: number }[];
  /** obj indices per 20 m of road */
  buckets: number[][]; hb: number[][];
  bits: number;
}
export interface Frame { x: number; y: number; z: number; fx: number; fz: number; rx: number; rz: number; bank: number; yaw: number; W: number; k: number }
export const BUCKET = 20;
export const TILE_DELAY = 0.4;

export function frameAt(T: Track, s: number, o: Frame): Frame {
  const f = clamp(s / DS, 0, T.n - 1.001), i = Math.floor(f), t = f - i, j = i + 1;
  o.x = T.x[i] + (T.x[j] - T.x[i]) * t; o.y = T.y[i] + (T.y[j] - T.y[i]) * t; o.z = T.z[i] + (T.z[j] - T.z[i]) * t;
  o.yaw = T.yaw[i] + (T.yaw[j] - T.yaw[i]) * t;
  o.bank = T.bank[i] + (T.bank[j] - T.bank[i]) * t;
  o.W = T.W[i] + (T.W[j] - T.W[i]) * t; o.k = T.k[i] + (T.k[j] - T.k[i]) * t;
  o.fx = Math.sin(o.yaw); o.fz = -Math.cos(o.yaw); o.rx = Math.cos(o.yaw); o.rz = Math.sin(o.yaw);
  return o;
}
export const widthAt = (T: Track, s: number) => { const i = clamp(Math.round(s / DS), 0, T.n - 1); return T.W[i]; };
export const railAt = (T: Track, s: number, side: number) => { const i = clamp(Math.round(s / DS), 0, T.n - 1); return side < 0 ? T.railL[i] === 1 : T.railR[i] === 1; };
export const curveAt = (T: Track, s: number) => T.k[clamp(Math.round(s / DS), 0, T.n - 1)];
/** the road surface height (ramps) */
export function surfaceH(T: Track, s: number): { h: number; ramp: Ramp | null } {
  for (const r of T.ramps) if (s >= r.s0 && s <= r.s1) return { h: r.h * smooth((s - r.s0) / (r.s1 - r.s0)) * 0.35 + r.h * ((s - r.s0) / (r.s1 - r.s0)) * 0.65, ramp: r };
  return { h: 0, ramp: null };
}
/** is the road missing here? (open gaps, deleted edges, the hole of a split road, tiles that have dropped) */
export function holeAt(T: Track, s: number, u: number, margin = 0): Hole | null {
  const b = T.hb[Math.floor(s / BUCKET)];
  if (!b) return null;
  for (const i of b) {
    const h = T.holes[i];
    if (s < h.s0 - margin || s > h.s1 + margin || u < h.u0 - margin || u > h.u1 + margin) continue;
    if (h.kind === "tile" && (h.t < TILE_DELAY)) continue;
    return h;
  }
  return null;
}

type Set = "bits" | "pads" | "mines" | "viruses" | "blocks" | "pillars" | "jump" | "tunnel" | "walls" | "split" | "edges" | "lasers" | "bridge" | "drones" | "tiles" | "norail" | "combo" | "hairpin";
const MIN_D: Record<Set, number> = { bits: 0, pads: 0, mines: 0.06, viruses: 0.3, tunnel: 0, blocks: 0.1, pillars: 0.18, jump: 0.16, walls: 0.28, split: 0.34, edges: 0.4, lasers: 0.42, bridge: 0.48, hairpin: 0.45, drones: 0.5, tiles: 0.55, norail: 0.6, combo: 0.74 };

export function buildTrack(def: StageDef): Track {
  const r = new Rng(def.seed);
  const d = Math.min(1.3, def.d), dk = Math.min(1, d);
  // the bikes are faster on later stages: spacing grows a little with speed (sp), so the time between hazards still
  // shrinks as the stages climb; things timed in seconds (falling blocks, tiles) scale fully (spF)
  const spF = def.vTop / 64, sp = Math.sqrt(spF);
  const W0 = def.riders <= 2 ? 5.0 : def.riders <= 5 ? 5.8 : 6.4;
  const cap = Math.ceil((def.length + 1600) / DS) + 64;
  const X = new Float32Array(cap), Y = new Float32Array(cap), Z = new Float32Array(cap), YAW = new Float32Array(cap), K = new Float32Array(cap), WA = new Float32Array(cap);
  const RL = new Uint8Array(cap), RR = new Uint8Array(cap);
  const holes: Hole[] = [], ramps: Ramp[] = [], objs: TObj[] = [], pieces: Piece[] = [], tunnels: { s0: number; s1: number }[] = [];
  let n = 0, yaw = 0, x = 0, y = 0, z = 0, curW = W0;
  const sNow = () => n * DS;
  const push = (k: number, slope: number, W: number, rl: number, rr: number) => {
    if (n >= cap - 1) return;
    X[n] = x; Y[n] = y; Z[n] = z; YAW[n] = yaw; K[n] = k; WA[n] = W; RL[n] = rl; RR[n] = rr; n++;
    yaw += k * DS; x += Math.sin(yaw) * DS; z -= Math.cos(yaw) * DS; y += slope * DS;
  };
  /** lay road: len metres; k(t), slope(t); the width eases from the last piece's over the first 24 m */
  const run = (len: number, kf: (t: number) => number, sf: (t: number) => number, W: number, rails = true) => {
    const steps = Math.max(1, Math.round(len / DS)), w0 = curW;
    for (let i = 0; i < steps; i++) {
      const t = i / steps, ease = smooth(clamp((i * DS) / 24, 0, 1));
      const ww = lerp(w0, W, ease);
      push(kf(t), sf(t), ww, rails ? 1 : 0, rails ? 1 : 0);
    }
    curW = W;
  };
  const ramped = (t: number, edge = 0.25) => (t < edge ? smooth(t / edge) : t > 1 - edge ? smooth((1 - t) / edge) : 1);
  /** pick a turn direction that keeps the heading inside ±1.9 rad */
  const turn = (angle: number) => {
    const a = r.chance(0.5) ? 1 : -1;
    for (const sg of [a, -a]) if (Math.abs(yaw + sg * angle) <= 1.9) return sg;
    return yaw > 0 ? -1 : 1;
  };
  /** a little height change for any piece */
  const hillF = (amp: number) => {
    const sg = y > 40 ? -1 : y < -20 ? 1 : r.chance(0.5) ? 1 : -1;
    return (t: number) => sg * amp * Math.sin(t * Math.PI * 2) * 0.5;
  };
  let id = 0;
  const obj = (k: OKind, s: number, u: number, w: number, l: number, extra: Partial<TObj> = {}) => { const o: TObj = { id: id++, k, s, u, w, l, a: 0, b: 0, c: 0, ph: 0, alive: true, t: -1, ...extra }; objs.push(o); return o; };
  const lanes = (s: number) => { const W = WA[clamp(Math.round(s / DS), 0, n - 1)] || curW; return W - 1.0; };
  const bits = (s0: number, s1: number, pattern: "line" | "snake" | "zig" | "inside", u0: number, heist = false) => {
    const step = 6.5;
    for (let s = s0; s < s1; s += step) {
      const lim = lanes(s), t = (s - s0) / Math.max(1, s1 - s0);
      let u = u0;
      if (pattern === "snake") u = u0 + Math.sin(t * Math.PI * 3) * lim * 0.6;
      else if (pattern === "zig") u = u0 + ((Math.floor(t * 4) % 2) * 2 - 1) * lim * 0.5;
      else if (pattern === "inside") { const k = K[clamp(Math.round(s / DS), 0, n - 1)]; u = Math.sign(k) * lim * 0.72; }
      obj("bit", s, clamp(u, -lim, lim), 0.5, 0.6, { a: heist ? 1 : 0 });
    }
  };
  const pad = (s: number, u: number) => obj("pad", s, u, 1.35, 4);
  /** a turbo ring hovering over a lane: fly through it for a big, long boost */
  const ring = (s: number, u: number) => obj("boost", s, u, 2.0, 1.0);
  const heart = (s: number, u: number) => obj("heart", s, u, 0.7, 0.9);

  // ---------------------------------------------------------------- geometry kinds
  const geo = {
    straight: (len: number, W = W0, rails = true) => run(len, () => 0, r.chance(0.35) ? hillF(r.range(0.04, 0.08)) : () => 0, W, rails),
    sweep: (len: number, W = W0, rails = true) => { const ang = r.range(0.5, 1.1) * (0.6 + 0.4 * dk); const sg = turn(ang); const kk = (sg * ang) / (len * 0.8); run(len, (t) => kk * ramped(t), r.chance(0.3) ? hillF(r.range(0.03, 0.07)) : () => 0, W, rails); },
    corner: (len: number, W = W0, rails = true) => { const ang = r.range(0.8, 1.5); const sg = turn(ang); const kk = (sg * ang) / (len * 0.75); run(len, (t) => kk * ramped(t, 0.3), () => 0, W, rails); },
    sbend: (len: number, W = W0, rails = true) => { const ang = r.range(0.45, 0.85); const sg = turn(0.01) || 1; const kk = (ang) / (len * 0.4); run(len, (t) => sg * kk * (t < 0.5 ? ramped(t * 2, 0.3) : -ramped((t - 0.5) * 2, 0.3)), () => 0, W, rails); },
    hill: (len: number, W = W0, rails = true) => run(len, () => 0, hillF(r.range(0.07, 0.12)), W, rails),
    hairpin: (len: number, W = W0, rails = true) => { const ang = r.range(2.3, 2.8); const sg = Math.abs(yaw + ang) <= 1.9 ? 1 : Math.abs(yaw - ang) <= 1.9 ? -1 : yaw > 0 ? -1 : 1; const kk = (sg * ang) / (len * 0.7); run(len, (t) => kk * ramped(t, 0.2), () => 0, W, rails); },
  };
  type Geo = keyof typeof geo;
  const anyGeo = (len: number, W = W0, rails = true, allow: Geo[] = ["straight", "sweep", "sweep", "corner", "sbend", "hill"]) => {
    let g = r.pick(allow);
    if (g === "corner" && dk < 0.25) g = "sweep";
    if (g === "sbend" && dk < 0.15) g = "sweep";
    geo[g](len, W, rails);
    return g;
  };

  // ---------------------------------------------------------------- the sets
  const setLen: Partial<Record<Set, () => number>> = {};
  void setLen;
  const place = (set: Set, s0: number, s1: number) => {
    const span = s1 - s0;
    switch (set) {
      case "bits": bits(s0 + 10, s1 - 10, r.pick(["line", "snake", "zig", "inside"] as const), r.range(-2.5, 2.5), def.type === "heist"); break;
      case "pads": {
        // a booster strip down the middle of the road (three or four pads in a row), and a turbo ring after it
        const u = r.range(-1.6, 1.6), s = s0 + 26, cnt = r.int(3, 4), gapP = 20 * sp;
        bits(s - 40, s - 6, "line", u);
        for (let i = 0; i < cnt; i++) pad(s + i * gapP, u);
        const sr = s + cnt * gapP + 30 * sp;
        if (sr < s1 - 10) ring(sr, clamp(u + r.range(-2.5, 2.5), -lanes(sr) + 1.2, lanes(sr) - 1.2));
        if (span > 200 && r.chance(0.6)) { const s2 = s0 + span * 0.78, u2 = r.range(-lanes(s2) + 0.6, lanes(s2) - 0.6); pad(s2, u2); bits(s2 - 34, s2 - 6, "line", u2); }
        break;
      }
      case "mines": {
        // rows of data mines; the free lane snakes across the road (wide at first, narrower and with more mines later)
        const gapM = lerp(46, 30, dk) * sp, free = lerp(4.6, 3.0, dk);
        let cu = r.range(-1, 1), dir = r.chance(0.5) ? 1 : -1, i = 0;
        for (let s = s0 + 22; s < s1 - 12; s += gapM * r.range(0.85, 1.15), i++) {
          const lim = lanes(s);
          cu += dir * r.range(0.8, 2.2) * (0.6 + dk * 0.5);
          if (Math.abs(cu) > lim - free / 2) { cu = clamp(cu, -lim + free / 2, lim - free / 2); dir = -dir; }
          // mines either side of the free lane, 2.1 m apart (a bike can't fit between two of them)
          const per = dk < 0.25 ? 1 : dk < 0.55 ? 2 : 3;
          let placed = 0;
          for (let k = 0; k < 6 && placed < per; k++) {
            const side = (k % 2 ? 1 : -1) * (r.chance(0.5) ? 1 : -1);
            const um = cu + side * (free / 2 + 0.75 + Math.floor(k / 2) * 2.1);
            if (Math.abs(um) > lim + 0.6) continue;
            obj("mine", s + r.range(-1.5, 1.5), um, 0.62, 0.62, { ph: r.next() });
            placed++;
          }
          if (i % 2 === 0) obj("bit", s, cu, 0.5, 0.6, { a: def.type === "heist" ? 1 : 0 });
          // a heart in the middle of a mine field: worth the risk
          if (i === 3 && r.chance(lerp(0.25, 0.12, dk))) heart(s + gapM * 0.5, cu);
        }
        break;
      }
      case "viruses": {
        // big glitch viruses sweeping across the road; later on two at a time, crossing each other
        const cnt = Math.max(2, Math.floor(span / (56 * sp)));
        for (let i = 0; i < cnt; i++) {
          const s = s0 + 25 + (i * (span - 40)) / Math.max(1, cnt - 1);
          const lim = lanes(s), f = r.range(0.28, 0.5) * (0.85 + dk * 0.4), ph = r.range(0, Math.PI * 2);
          obj("virus", s, 0, r.range(0.85, 1.05), 0.9, { a: lim - 0.5, b: f, ph });
          if (dk > 0.6 && r.chance(0.5)) obj("virus", s + 4, 0, 0.85, 0.9, { a: (lim - 0.5) * 0.7, b: f, ph: ph + Math.PI });
        }
        bits(s0 + 15, s1 - 10, "snake", 0);
        break;
      }
      case "tunnel": {
        tunnels.push({ s0, s1 });
        for (let s = s0, i = 0; s <= s1; s += 11, i++) obj("ring", s, 0, 0, 0.3, { c: i });
        bits(s0 + 8, s1 - 8, r.chance(0.5) ? "line" : "snake", 0, def.type === "heist");
        if (r.chance(0.5)) pad(s0 + span * 0.5, 0);
        break;
      }
      case "blocks": {
        const gap = lerp(60, 38, dk) * sp;
        for (let s = s0 + 20; s < s1 - 10; s += gap * r.range(0.85, 1.15)) {
          const lim = lanes(s), two = dk > 0.38 && r.chance(0.25 + dk * 0.4) && lim > 4;
          const u1 = r.range(-lim + 0.6, lim - 0.6), sz = r.range(0.85, 1.25);
          obj("block", s, u1, sz, sz, { a: r.range(95, 125) * spF, b: 0.95, ph: r.next() });
          if (two) {
            // the second block leaves a free lane of at least 3 m somewhere
            let u2 = u1 > 0 ? u1 - r.range(3.6, 5.5) : u1 + r.range(3.6, 5.5);
            u2 = clamp(u2, -lim + 0.6, lim - 0.6);
            if (Math.abs(u2 - u1) > 3.4) obj("block", s + r.range(-3, 3), u2, sz, sz, { a: r.range(95, 125) * spF, b: 0.95, ph: r.next() });
          }
          if (def.type === "heist" && r.chance(0.5)) obj("bit", s, clamp(u1 + (u1 > 0 ? -2.6 : 2.6), -lim, lim), 0.5, 0.6, { a: 1 });
        }
        break;
      }
      case "pillars": {
        let side = r.chance(0.5) ? 1 : -1;
        for (let s = s0 + 20; s < s1 - 10; s += r.range(26, 40) * (1.1 - dk * 0.2) * sp) {
          const lim = lanes(s);
          obj("pillar", s, side * r.range(0.25, 0.6) * lim, r.range(0.6, 0.85), 0.7);
          side = -side;
        }
        bits(s0 + 20, s1 - 10, "snake", 0);
        break;
      }
      case "walls": {
        const cnt = Math.max(2, Math.floor(span / (lerp(80, 58, dk) * sp)));
        const hw = lerp(2.8, 1.8, dk), mv = dk > 0.55 ? lerp(0, 1.6, (dk - 0.55) / 0.45) : 0;
        let c = 0;
        for (let i = 0; i < cnt; i++) {
          const s = s0 + 25 + (i * (span - 40)) / Math.max(1, cnt - 1 || 1);
          const lim = lanes(s) + 1.0 - hw - 0.4 - mv;
          // the next gap is a few metres over from the last one (a swerve you can make at this speed)
          c = clamp(i === 0 ? r.range(-lim, lim) : c - Math.sign(c || (r.chance(0.5) ? 1 : -1)) * r.range(2.5, 5.0), -lim, lim);
          const amp = mv * r.range(0.5, 1);
          obj("wall", s, 0, lanes(s) + 1.2, 0.5, { gaps: [{ c, hw, amp, f: r.range(0.22, 0.42), ph: r.range(0, Math.PI * 2) }] });
          if (def.type === "heist" || r.chance(0.4)) obj("bit", s, c, 0.5, 0.6, { a: def.type === "heist" ? 1 : 0 });
        }
        break;
      }
      case "lasers": {
        const cnt = Math.max(2, Math.floor(span / (lerp(85, 60, dk) * sp)));
        const switching = dk > 0.5;
        for (let i = 0; i < cnt; i++) {
          const s = s0 + 25 + (i * (span - 40)) / Math.max(1, cnt - 1);
          obj("laser", s, 0, lanes(s) + 1.0, 0.25, { a: lerp(3.2, 2.5, dk), b: switching ? 1 : 0, c: r.chance(0.5) ? 1 : -1, ph: r.next() });
        }
        break;
      }
      case "drones": {
        const cnt = Math.max(2, Math.floor(span / (48 * sp)));
        for (let i = 0; i < cnt; i++) {
          const s = s0 + 25 + (i * (span - 40)) / Math.max(1, cnt - 1);
          obj("drone", s, 0, 0.75, 0.75, { a: lanes(s) - 0.4, b: r.range(0.28, 0.5) * (0.8 + dk * 0.3), ph: r.range(0, Math.PI * 2) });
        }
        bits(s0 + 15, s1 - 10, "line", r.range(-2, 2));
        break;
      }
      case "jump": break; // laid with its own geometry
      case "split": {
        const hw = r.range(1.6, 2.3), a = s0 + 26, b = s1 - 26;
        holes.push({ s0: a, s1: b, u0: -hw, u1: hw, kind: "split", trig: 0, t: 99 });
        const side = r.chance(0.5) ? 1 : -1, lim = lanes((a + b) / 2);
        bits(a + 6, b - 6, "line", side * (hw + lim) / 2, def.type === "heist");
        if (r.chance(0.6)) pad((a + b) / 2, -side * (hw + lim) / 2);
        break;
      }
      case "edges": {
        let side = r.chance(0.5) ? 1 : -1;
        for (let s = s0 + 20; s < s1 - 30;) {
          const len = r.range(28, 46) * sp, W = lanes(s) + 1.0, depth = W * 2 * r.range(0.26, 0.33 + dk * 0.05);
          holes.push(side < 0 ? { s0: s, s1: s + len, u0: -W - 1, u1: -W + depth, kind: "edge", trig: 0, t: 99 } : { s0: s, s1: s + len, u0: W - depth, u1: W + 1, kind: "edge", trig: 0, t: 99 });
          for (let q = Math.round(s / DS); q <= Math.round((s + len) / DS) && q < n; q++) { if (side < 0) RL[q] = 0; else RR[q] = 0; }
          s += len + r.range(12, 24) * (1.2 - dk * 0.3) * sp;
          side = -side;
        }
        break;
      }
      case "tiles": {
        // three tiles across every 12 m; the safe column holds for a few rows, and before it moves over the next
        // column is safe too for two rows, so there is always time to change lanes
        const rowL = 12 * spF, rows = Math.floor((span - 30) / rowL), dist = lerp(90, 66, dk) * spF;
        let safe = r.int(0, 2), run = r.int(3, 5), next = safe;
        for (let i = 0; i < rows; i++) {
          const s = s0 + 15 + i * rowL, W = lanes(s) + 1.0, cw = (W * 2) / 3;
          if (run === 3) next = safe === 0 ? 1 : safe === 2 ? 1 : r.chance(0.5) ? 0 : 2;
          for (let c = 0; c < 3; c++) {
            if (c === safe || (run <= 3 && c === next) || (dk < 0.75 && r.chance(0.3))) continue;
            holes.push({ s0: s, s1: s + rowL - 0.6, u0: -W + c * cw, u1: -W + (c + 1) * cw, kind: "tile", trig: dist + r.range(-6, 6), t: -1 });
          }
          if (i % 2 === 0) obj("bit", s + rowL / 2, -W + (safe + 0.5) * cw, 0.5, 0.6, { a: def.type === "heist" ? 1 : 0 });
          run--;
          if (run <= 0) { safe = next; run = r.int(4, 6); }
        }
        break;
      }
      case "bridge": bits(s0 + 20, s1 - 20, "line", 0, def.type === "heist"); break;
      case "norail": bits(s0 + 10, s1 - 10, "inside", 0); break;
      case "hairpin": bits(s0 + 10, s1 - 10, "inside", 0); break;
      case "combo": {
        const kind = r.pick(["wb", "dp", "lb", "mv"] as const);
        const gap = lerp(70, 52, dk) * sp;
        let side = 1, c = 0;
        for (let s = s0 + 20, i = 0; s < s1 - 15; s += gap, i++) {
          const lim = lanes(s);
          if (kind === "wb") {
            if (i % 2 === 0) { const hw = lerp(2.4, 1.7, dk); c = clamp(-Math.sign(c || 1) * r.range(0.3, 1) * (lim - hw), -lim + hw, lim - hw); obj("wall", s, 0, lim + 1.2, 0.5, { gaps: [{ c, hw, amp: 0, f: 0, ph: 0 }] }); }
            else obj("block", s, clamp(c + side * r.range(2.6, 3.6), -lim + 0.6, lim - 0.6), 1, 1, { a: 100 * spF, b: 0.95 });
          } else if (kind === "dp") {
            if (i % 2 === 0) obj("drone", s, 0, 0.75, 0.75, { a: lim - 0.4, b: r.range(0.3, 0.45), ph: r.range(0, 6.28) });
            else obj("pillar", s, side * lim * 0.5, 0.75, 0.7);
          } else if (kind === "lb") {
            if (i % 2 === 0) obj("laser", s, 0, lim + 1, 0.25, { a: 2.6, b: dk > 0.5 ? 1 : 0, c: side, ph: r.next() });
            else obj("block", s, -side * lim * r.range(0.2, 0.6), 1, 1, { a: 100 * spF, b: 0.95 });
          } else {
            // a virus sweeping over a pair of mines (the mines leave a 3.4 m lane on one side)
            if (i % 2 === 0) obj("virus", s, 0, 0.9, 0.9, { a: lim - 0.5, b: r.range(0.3, 0.45), ph: r.range(0, 6.28) });
            else { const cu = side * lim * 0.45; obj("mine", s, -cu, 0.62, 0.62); obj("mine", s + 1, -cu + side * 2.1, 0.62, 0.62); }
          }
          side = -side;
        }
        break;
      }
    }
  };

  // ---------------------------------------------------------------- lay the stage
  const L = def.length;
  const boss = def.type === "boss";
  run(220, () => 0, () => 0, W0, true);
  pieces.push({ s0: 0, s1: 220, kind: "straight", set: "start" });
  bits(150, 215, "line", 0);
  let last: Set | null = null;
  const weights = (): [Set, number][] => {
    const w: [Set, number][] = [
      ["bits", 1.0 - dk * 0.5], ["pads", 1.2 - dk * 0.3], ["mines", 1.3], ["viruses", 1.0], ["tunnel", 0.8], ["blocks", 1.4], ["pillars", 1.0], ["jump", 0.9], ["walls", 1.3], ["split", 0.9],
      ["edges", 0.9], ["lasers", 1.1], ["bridge", 0.8], ["hairpin", 0.6], ["drones", 1.0], ["tiles", 1.0], ["norail", 0.7], ["combo", 1.4 * dk],
    ];
    return w.filter(([s, v]) => v > 0 && MIN_D[s] <= d + 0.001 && s !== last && !(boss && (s === "combo" || s === "walls" || s === "tiles" || s === "lasers")) && !(def.type === "heist" && s === "norail"))
      .map(([s, v]) => [s, def.type === "heist" && (s === "bits" || s === "tunnel") ? v * 2 : v] as [Set, number]);
  };
  const pickSet = (): Set => {
    const w = weights(), tot = w.reduce((a, b) => a + b[1], 0);
    let q = r.next() * tot;
    for (const [s, v] of w) { q -= v; if (q <= 0) return s; }
    return "bits";
  };
  while (sNow() < L - 420) {
    // a breather first (shorter as the stages climb)
    const br = lerp(170, 70, dk) * sp * r.range(0.8, 1.2);
    const b0 = sNow();
    const bg = anyGeo(br, W0, true, ["straight", "sweep", "sweep", "hill"]);
    const b1 = sNow();
    if (r.chance(0.6)) place(r.chance(0.5) ? "bits" : "pads", b0, b1);
    else if (r.chance(0.45)) { const sm = (b0 + b1) / 2; ring(sm, r.range(-lanes(sm) + 1.2, lanes(sm) - 1.2)); }
    // hearts to pick up (rarer as the stages climb)
    if (r.chance(lerp(0.24, 0.11, dk))) { const sh = b0 + (b1 - b0) * r.range(0.3, 0.7); heart(sh, r.range(-lanes(sh) + 0.8, lanes(sh) - 0.8)); }
    pieces.push({ s0: b0, s1: sNow(), kind: bg, set: "breather" });
    if (sNow() >= L - 420) break;
    const set = pickSet();
    last = set;
    const s0 = sNow();
    const len = clamp((set === "jump" ? 0 : r.range(150, 240) * (0.85 + dk * 0.35) * sp), 0, Math.max(120, L - 300 - s0));
    let kind: string = "straight";
    switch (set) {
      case "jump": {
        run(40, () => 0, () => 0, W0, true);
        const rs = sNow();
        run(16, () => 0, () => 0, W0, true);
        ramps.push({ s0: rs, s1: rs + 16, h: 2.6 });
        const gap = lerp(20, 34, dk);
        const g0 = sNow();
        run(gap, () => 0, () => 0, W0, false);
        holes.push({ s0: g0 + 0.5, s1: sNow() - 0.5, u0: -40, u1: 40, kind: "gap", trig: 0, t: 99 });
        run(70, () => 0, () => 0, W0, true);
        obj("pad", rs + 8, 0, W0 - 0.6, 8);
        bits(rs + 22, rs + 22 + gap, "line", 0);
        kind = "jump";
        break;
      }
      case "split": kind = anyGeo(len, W0 + 2.2, true, ["straight", "sweep", "hill"]); break;
      case "bridge": kind = anyGeo(len, lerp(3.4, 2.6, dk), false, ["straight", "sweep", "sbend"]); break;
      case "norail": kind = anyGeo(len, W0, false, ["sweep", "corner", "sbend"]); break;
      case "hairpin": run(30, () => 0, () => 0, W0 + 0.6, true); geo.hairpin(r.range(120, 170), W0 + 0.6, true); run(30, () => 0, () => 0, W0, true); kind = "hairpin"; break;
      case "tiles": kind = anyGeo(len, W0, true, ["straight", "sweep"]); break;
      case "walls": case "lasers": kind = anyGeo(len, W0, true, ["straight", "sweep", "hill"]); break;
      case "tunnel": kind = anyGeo(len, W0, true, ["straight", "sweep", "hill", "sbend"]); break;
      default: kind = anyGeo(len, W0, true); break;
    }
    const s1 = sNow();
    place(set, s0, s1);
    pieces.push({ s0, s1, kind, set });
  }
  const f0 = sNow();
  run(Math.max(260, L - f0), () => 0, () => 0, W0, true);
  bits(f0 + 20, sNow() - 40, "line", 0);
  const finish = sNow() - 10;
  run(260, () => 0, () => 0, W0, true);
  pieces.push({ s0: f0, s1: sNow(), kind: "straight", set: "finish" });

  // gates for the uplink stages
  const gates: number[] = [];
  if (def.type === "gates") { const sp = lerp(700, 560, dk); for (let s = 220 + sp; s < finish - 120; s += sp) { gates.push(s); obj("gate", s, 0, 9, 0.5); } }
  // banking from the curvature (smoothed)
  const bank = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let a = 0, c = 0;
    for (let j = Math.max(0, i - 12); j <= Math.min(n - 1, i + 12); j++) { a += K[j]; c++; }
    bank[i] = -clamp((a / c) * 15, -0.34, 0.34);
  }
  objs.sort((a, b) => a.s - b.s);
  const nb = Math.ceil((n * DS) / BUCKET) + 2;
  const buckets: number[][] = Array.from({ length: nb }, () => []);
  objs.forEach((o, i) => { o.id = i; const b0 = Math.max(0, Math.floor((o.s - o.l - 2) / BUCKET)), b1 = Math.min(nb - 1, Math.floor((o.s + o.l + 2) / BUCKET)); for (let b = b0; b <= b1; b++) buckets[b].push(i); });
  const hb: number[][] = Array.from({ length: nb }, () => []);
  holes.forEach((h, i) => { for (let b = Math.max(0, Math.floor(h.s0 / BUCKET)); b <= Math.min(nb - 1, Math.floor(h.s1 / BUCKET)); b++) hb[b].push(i); });
  // no rails beside open holes at the road edge (split holes are in the middle)
  for (const h of holes) if (h.kind === "tile" || h.kind === "gap") for (let q = Math.floor(h.s0 / DS); q <= Math.ceil(h.s1 / DS) && q < n; q++) { if (h.u0 <= -WA[q] + 0.5) RL[q] = 0; if (h.u1 >= WA[q] - 0.5) RR[q] = 0; }
  return {
    len: n * DS, n, x: X.subarray(0, n), y: Y.subarray(0, n), z: Z.subarray(0, n), yaw: YAW.subarray(0, n), bank, W: WA.subarray(0, n), k: K.subarray(0, n),
    railL: RL.subarray(0, n), railR: RR.subarray(0, n), holes, ramps, objs, pieces, start: 60, finish, gates, tunnels, buckets, hb,
    bits: objs.filter((o) => o.k === "bit").length,
  };
}
