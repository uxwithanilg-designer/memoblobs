// Pulsewing GP — the circuit. Every stage gets its own closed loop, drawn from its seed: a star-shaped ring of control
// points (some pinched in for hairpins), a centripetal Catmull–Rom spline through them, smoothed until no corner is
// tighter than the ships can take, scaled to the lap length, with rolling hills on top. The track floats above the
// land as a ribbon with a full 3D frame at every 2 m (position, forward, up, right), so it can bank into corners, roll
// up into wall rides, twist through 360° corkscrews and curl its edges into half-pipes. Lava jumps cut gaps in it.
// Each lap is laid out once (the same lap three times, so you learn it): boost pads, green boost arches, spiral roll
// gates, the energy strip, energy orbs and repair rings, and the world's hazards (geysers, falling rocks, laser
// fences, mines, crushers, pylons, slick patches). Hazards run on timers, never all at once across the track: there is
// always a way through. Objects sit at a lap position; pickups come back a few seconds after they are taken.
import { Rng, clamp, hash, lerp, smooth } from "./core";
import type { StageDef } from "./stages";
import { WORLDS, type HazKind } from "./worlds";

export const DS = 2;
export const BUCKET = 20;
/** the widest any object reaches along the track from its centre (zones): queries widen by this */
export const OBJ_REACH = 70;

export type OKind = "orb" | "repair" | "pad" | "arch" | "rollgate" | "strip" | "check" | "geyser" | "rock" | "laser" | "mine" | "crusher" | "pylon" | "slick";
export interface TObj {
  id: number; k: OKind;
  /** lap position (0..L) and across the track */
  s: number; u: number;
  /** half-width across, half-length along */
  w: number; l: number;
  /** per-kind: period, duration, side/flags, phase */
  a: number; b: number; c: number; ph: number;
  alive: boolean;
  /** pickups: when they come back; one-shot hazards (the Titan's rocks): when they were dropped */
  t: number;
  once?: boolean;
}
export type FeatKind = "wall" | "cork" | "pipe" | "jump" | "divider" | "tunnel" | "strip";
export interface Feat { k: FeatKind; s0: number; s1: number; side: number }

export interface Track {
  L: number; laps: number; finish: number; M: number;
  px: Float32Array; py: Float32Array; pz: Float32Array;
  tx: Float32Array; ty: Float32Array; tz: Float32Array;
  ux: Float32Array; uy: Float32Array; uz: Float32Array;
  rx: Float32Array; ry: Float32Array; rz: Float32Array;
  /** curvature towards +u (right), metres⁻¹ */
  k: Float32Array;
  /** half-width, roll (radians), edge curl (0 flat → 1 half-pipe) */
  W: Float32Array; roll: Float32Array; pipe: Float32Array;
  /** rails: 1 = there is a barrier on that edge */
  railL: Uint8Array; railR: Uint8Array;
  /** lava gap (no surface), kicker ramp height, centre divider, tunnel */
  gap: Uint8Array; ramp: Float32Array; div: Uint8Array; tun: Uint8Array;
  objs: TObj[]; buckets: number[][]; NB: number;
  feats: Feat[];
  /** checkpoints (lap positions) */
  checks: number[];
  /** what a clean lap can score in a Ring Run */
  ringScore: number;
  /** bounding box of the circuit (for the land and the camera) */
  box: { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number };
  hazards: HazKind[];
}

export const lapS = (T: Track, s: number) => ((s % T.L) + T.L) % T.L;
const idx = (T: Track, s: number) => { const ls = lapS(T, s) / DS; const i = Math.floor(ls); return { i: i % T.M, j: (i + 1) % T.M, f: ls - i }; };
export function widthAt(T: Track, s: number) { const q = idx(T, s); return T.W[q.i] + (T.W[q.j] - T.W[q.i]) * q.f; }
export function curveAt(T: Track, s: number) { const q = idx(T, s); return T.k[q.i] + (T.k[q.j] - T.k[q.i]) * q.f; }
export function pipeAt(T: Track, s: number) { const q = idx(T, s); return T.pipe[q.i] + (T.pipe[q.j] - T.pipe[q.i]) * q.f; }
export function rollAt(T: Track, s: number) { const q = idx(T, s); return T.roll[q.i] + (T.roll[q.j] - T.roll[q.i]) * q.f; }
export function railAt(T: Track, s: number, side: number) { const q = idx(T, s); return (side < 0 ? T.railL : T.railR)[q.f < 0.5 ? q.i : q.j] === 1; }
export function gapAt(T: Track, s: number) { const q = idx(T, s); return T.gap[q.f < 0.5 ? q.i : q.j] === 1; }
export function divAt(T: Track, s: number) { const q = idx(T, s); return T.div[q.f < 0.5 ? q.i : q.j] === 1; }
export function rampAt(T: Track, s: number) { const q = idx(T, s); return T.ramp[q.i] + (T.ramp[q.j] - T.ramp[q.i]) * q.f; }

export interface Frame { px: number; py: number; pz: number; tx: number; ty: number; tz: number; ux: number; uy: number; uz: number; rx: number; ry: number; rz: number }
export const newFrame = (): Frame => ({ px: 0, py: 0, pz: 0, tx: 0, ty: 0, tz: -1, ux: 0, uy: 1, uz: 0, rx: 1, ry: 0, rz: 0 });
/** the track's frame at s (interpolated) */
export function frameAt(T: Track, s: number, F: Frame): Frame {
  const { i, j, f } = idx(T, s), g = 1 - f;
  F.px = T.px[i] * g + T.px[j] * f; F.py = T.py[i] * g + T.py[j] * f; F.pz = T.pz[i] * g + T.pz[j] * f;
  let x = T.tx[i] * g + T.tx[j] * f, y = T.ty[i] * g + T.ty[j] * f, z = T.tz[i] * g + T.tz[j] * f, n = Math.hypot(x, y, z) || 1;
  F.tx = x / n; F.ty = y / n; F.tz = z / n;
  x = T.ux[i] * g + T.ux[j] * f; y = T.uy[i] * g + T.uy[j] * f; z = T.uz[i] * g + T.uz[j] * f; n = Math.hypot(x, y, z) || 1;
  F.ux = x / n; F.uy = y / n; F.uz = z / n;
  // right = forward × up
  F.rx = F.ty * F.uz - F.tz * F.uy; F.ry = F.tz * F.ux - F.tx * F.uz; F.rz = F.tx * F.uy - F.ty * F.ux;
  return F;
}
/** the cross-section: where offset u lands (sideways, up) and the tilt of the surface there (the half-pipe curl) */
export function section(W: number, curl: number, u: number, out: { lat: number; up: number; phi: number }) {
  const au = Math.abs(u), sg = u < 0 ? -1 : 1;
  const ez = Math.min(W * 0.55, 4.5), flat = W - ez;
  if (curl < 0.01 || au <= flat) { out.lat = u; out.up = 0; out.phi = 0; return out; }
  const a = au - flat, k = (curl * Math.PI * 0.5) / ez, phi = a * k;
  out.lat = sg * (flat + Math.sin(phi) / k); out.up = (1 - Math.cos(phi)) / k; out.phi = sg * phi;
  return out;
}
const _sec = { lat: 0, up: 0, phi: 0 };
const _F = newFrame();
/** a world position at track position s, offset u, height h above the surface (along its normal) */
export function pointAt(T: Track, s: number, u: number, h: number, out: { x: number; y: number; z: number }, F: Frame = _F) {
  frameAt(T, s, F);
  const sc = section(widthAt(T, s), pipeAt(T, s), u, _sec);
  const c = Math.cos(sc.phi), sn = Math.sin(sc.phi);
  // the surface normal leans towards the middle on a curled edge
  const nx = F.ux * c - F.rx * sn, ny = F.uy * c - F.ry * sn, nz = F.uz * c - F.rz * sn;
  out.x = F.px + F.rx * sc.lat + F.ux * sc.up + nx * h;
  out.y = F.py + F.ry * sc.lat + F.uy * sc.up + ny * h;
  out.z = F.pz + F.rz * sc.lat + F.uz * sc.up + nz * h;
  return out;
}

// ---------------------------------------------------------------- the moving hazards (shared with the renderer)
/** a geyser: 0 quiet, 1 bubbling (about to blow), 2 erupting */
export function geyserState(o: TObj, t: number): number {
  const ph = ((t / o.a + o.ph) % 1 + 1) % 1, on = o.b / o.a, warn = 0.7 / o.a;
  if (ph < on) return 2;
  if (ph > 1 - warn) return 1;
  return 0;
}
/** a falling rock: 0 idle, 1 its shadow grows (k 0→1), 2 falling (k 0→1), 3 sitting on the track, 4 gone */
export function rockState(o: TObj, t: number): { st: number; k: number } {
  const WARN = 1.0, FALL = 0.28;
  let tt: number;
  if (o.once) { tt = t - o.t; if (tt < 0) return { st: 0, k: 0 }; if (tt > WARN + FALL + o.b) return { st: 4, k: 0 }; }
  else tt = ((t + o.ph * o.a) % o.a + o.a) % o.a - (o.a - WARN - FALL - o.b);
  if (tt < 0) return { st: 0, k: 0 };
  if (tt < WARN) return { st: 1, k: tt / WARN };
  if (tt < WARN + FALL) return { st: 2, k: (tt - WARN) / FALL };
  return { st: 3, k: (tt - WARN - FALL) / o.b };
}
/** a crusher's height: 1 up (safe) → 0 slammed down */
export function crusherH(o: TObj, t: number): number {
  const ph = ((t / o.a + o.ph) % 1 + 1) % 1, P = o.a;
  const down = 0.32 / P, hold = 0.5 / P, up = 0.55 / P;
  if (ph < down) return 1 - smooth(ph / down);
  if (ph < down + hold) return 0;
  if (ph < down + hold + up) return smooth((ph - down - hold) / up);
  return 1;
}
/** a crusher about to slam (the warning light), 0..1 */
export function crusherWarn(o: TObj, t: number): number {
  const ph = ((t / o.a + o.ph) % 1 + 1) % 1, w = 0.7 / o.a;
  return ph > 1 - w ? (ph - (1 - w)) / w : 0;
}
/** a laser fence: 0 = the whole fence is hot, -1 = the left half, 1 = the right half, 2 = off (between switches) */
export function laserSide(o: TObj, t: number): number {
  if (o.b === 0) return o.c;
  const ph = ((t / o.a + o.ph) % 1 + 1) % 1;
  if (ph < 0.44) return o.c;
  if (ph < 0.5) return 2;
  if (ph < 0.94) return -o.c;
  return 2;
}
export function laserWarn(o: TObj, t: number): number {
  if (o.b === 0) return 99;
  const ph = ((t / o.a + o.ph) % 1 + 1) % 1;
  return ph >= 0.36 && ph < 0.5 ? -o.c : ph >= 0.86 ? o.c : 99;
}

// ---------------------------------------------------------------- building it
/** centripetal Catmull–Rom through a closed ring of points */
function spline(P: [number, number][], per: number): [number, number][] {
  const n = P.length, out: [number, number][] = [];
  const tj = (ti: number, a: [number, number], b: [number, number]) => ti + Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.5);
  for (let i = 0; i < n; i++) {
    const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
    const t0 = 0, t1 = tj(t0, p0, p1), t2 = tj(t1, p1, p2), t3 = tj(t2, p2, p3);
    for (let k = 0; k < per; k++) {
      const t = t1 + ((t2 - t1) * k) / per;
      const L = (a: [number, number], b: [number, number], ta: number, tb: number): [number, number] => { const f = (t - ta) / (tb - ta || 1); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; };
      const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3);
      const B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3);
      out.push(L(B1, B2, t1, t2));
    }
  }
  return out;
}
function resample(pts: [number, number][], step: number): { x: Float64Array; z: Float64Array; len: number } {
  const n = pts.length;
  let len = 0;
  const cum = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; len += Math.hypot(b[0] - a[0], b[1] - a[1]); cum[i + 1] = len; }
  const M = Math.max(16, Math.round(len / step));
  const x = new Float64Array(M), z = new Float64Array(M);
  let j = 0;
  for (let k = 0; k < M; k++) {
    const d = (k / M) * len;
    while (j < n - 1 && cum[j + 1] < d) j++;
    const a = pts[j], b = pts[(j + 1) % n], f = (d - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
    x[k] = a[0] + (b[0] - a[0]) * f; z[k] = a[1] + (b[1] - a[1]) * f;
  }
  return { x, z, len };
}
/** signed plan-view curvature at every sample (+ = turning right, looking down with forward = −z) */
function planCurve(x: Float64Array, z: Float64Array, step: number): Float64Array {
  const M = x.length, k = new Float64Array(M);
  for (let i = 0; i < M; i++) {
    const a = (i - 1 + M) % M, b = (i + 1) % M;
    const h1 = Math.atan2(x[i] - x[a], -(z[i] - z[a])), h2 = Math.atan2(x[b] - x[i], -(z[b] - z[i]));
    let d = h2 - h1; if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
    k[i] = d / step;
  }
  return k;
}

interface Seg { k: string; s0: number; s1: number; side: number; hz?: HazKind; hz2?: HazKind }

export function buildTrack(def: StageDef): Track {
  const r = new Rng(hash(def.seed, 0x7a4c));
  const d = def.d, dk = Math.min(1, d);
  const L0 = def.lap;
  const vTop = def.vTop;
  const hazards = WORLDS[def.w2].hazards;
  // the tightest corner the ships take at speed (radius, metres)
  const rMin = lerp(150, 105, dk) * Math.sqrt(vTop / 150);
  // ---- the plan: a star of control points, pinched here and there
  let X!: Float64Array, Z!: Float64Array, len = 0;
  for (let attempt = 0; attempt < 10; attempt++) {
    const n = r.int(9, 14);
    const ax = r.range(0.75, 1.3), az = 2 - ax;
    const rad: number[] = [];
    for (let i = 0; i < n; i++) rad.push(1 + r.range(-0.3, 0.3));
    const pinches = r.int(1, dk < 0.3 ? 2 : 3);
    for (let p = 0; p < pinches; p++) { const i = r.int(0, n - 1); rad[i] *= r.range(0.42, 0.62); }
    const P: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const th = ((i + r.range(-0.28, 0.28)) / n) * Math.PI * 2;
      P.push([Math.cos(th) * rad[i] * ax * 500, Math.sin(th) * rad[i] * az * 500]);
    }
    if (def.mirror) for (const p of P) p[0] = -p[0];
    // coarse points 16 m apart: widen every corner that is too tight (smoothing only there), keep the lap length
    const C = 16;
    let rs = resample(spline(P, 40), C);
    let cx = rs.x, cz = rs.z;
    const fit = () => { const q = resample(Array.from({ length: cx.length }, (_, i) => [cx[i], cz[i]] as [number, number]), C * (rs.len / L0)); const sc = L0 / q.len; cx = q.x; cz = q.z; for (let i = 0; i < cx.length; i++) { cx[i] *= sc; cz[i] *= sc; } rs = { x: cx, z: cz, len: L0 }; };
    { const sc = L0 / rs.len; for (let i = 0; i < cx.length; i++) { cx[i] *= sc; cz[i] *= sc; } rs.len = L0; fit(); }
    let ok = false;
    for (let it = 0; it < 400; it++) {
      const n = cx.length, k = planCurve(cx, cz, L0 / n);
      let worst = 0; for (let i = 0; i < n; i++) worst = Math.max(worst, Math.abs(k[i]));
      if (worst <= 0.92 / rMin) { ok = true; break; }
      const nx = Float64Array.from(cx), nz = Float64Array.from(cz);
      for (let i = 0; i < n; i++) {
        if (Math.abs(k[i]) < 0.7 / rMin) continue;
        for (let q = -1; q <= 1; q++) {
          const j = (i + q + n) % n, a2 = (j - 1 + n) % n, b2 = (j + 1) % n, f = q === 0 ? 0.5 : 0.2;
          nx[j] += ((cx[a2] + cx[b2]) / 2 - cx[j]) * f; nz[j] += ((cz[a2] + cz[b2]) / 2 - cz[j]) * f;
        }
      }
      cx = nx; cz = nz;
      if (it % 8 === 7) fit();
    }
    fit();
    // back to a fine line (a spline through the coarse points, then 2 m samples), a light final smoothing
    const fine = resample(spline(Array.from({ length: cx.length }, (_, i) => [cx[i], cz[i]] as [number, number]), 8), DS);
    {
      const n = fine.x.length, fx = fine.x, fz = fine.z;
      for (let pass = 0; pass < 2; pass++) {
        const ax = Float64Array.from(fx), az = Float64Array.from(fz);
        for (let i = 0; i < n; i++) { let sx = 0, sz = 0; for (let q = -4; q <= 4; q++) { sx += ax[(i + q + n) % n]; sz += az[(i + q + n) % n]; } fx[i] = sx / 9; fz[i] = sz / 9; }
      }
    }
    const fs = resample(Array.from({ length: fine.x.length }, (_, i) => [fine.x[i], fine.z[i]] as [number, number]), DS);
    const sc = L0 / fs.len;
    X = fs.x; Z = fs.z; len = fs.len * sc;
    for (let i = 0; i < X.length; i++) { X[i] *= sc; Z[i] *= sc; }
    // no part of the loop may come near another part of it
    let clash = false;
    const M = X.length, gapMin = 60;
    for (let i = 0; i < M && !clash; i += 6) for (let j = i + 60; j < M; j += 6) {
      if (M - (j - i) < 60) continue;
      if (Math.abs(X[i] - X[j]) < gapMin && Math.abs(Z[i] - Z[j]) < gapMin && Math.hypot(X[i] - X[j], Z[i] - Z[j]) < gapMin) { clash = true; break; }
    }
    if (ok && !clash) break;
  }
  const M = X.length;
  // ---- the start line goes on the straightest stretch
  let kp = planCurve(X, Z, len / M);
  {
    let best = 0, bestC = 1e9;
    const back = Math.round(140 / DS), fwd = Math.round(260 / DS);
    for (let i = 0; i < M; i += 4) {
      let c = 0; for (let q = -back; q <= fwd; q += 2) c += Math.abs(kp[(i + q + M) % M]);
      if (c < bestC) { bestC = c; best = i; }
    }
    const rot = (a: Float64Array) => { const b = new Float64Array(M); for (let i = 0; i < M; i++) b[i] = a[(i + best) % M]; return b; };
    X = rot(X); Z = rot(Z); kp = rot(kp);
  }
  const L = len, ds = L / M;
  // ---- width, rails, the lap plan
  const W = new Float32Array(M), roll = new Float32Array(M), pipe = new Float32Array(M), ramp = new Float32Array(M);
  const railL = new Uint8Array(M).fill(1), railR = new Uint8Array(M).fill(1), gap = new Uint8Array(M), div = new Uint8Array(M), tun = new Uint8Array(M);
  const W0 = lerp(10, 7.4, dk) - Math.max(0, d - 1) * 1.2;
  const wPh = r.next() * 6.28, wPh2 = r.next() * 6.28;
  for (let i = 0; i < M; i++) { const a = (i / M) * Math.PI * 2; W[i] = W0 + Math.sin(a * 3 + wPh) * 0.9 + Math.sin(a * 7 + wPh2) * 0.5; }
  const at = (s: number) => clamp(Math.round(s / ds), 0, M - 1);
  const straight = (s0: number, s1: number, lim: number) => { for (let s = s0; s <= s1; s += 6) if (Math.abs(kp[at(s)]) > lim) return false; return true; };
  const curvy = (s0: number, s1: number) => { let m = 0; for (let s = s0; s <= s1; s += 6) m = Math.max(m, Math.abs(kp[at(s)])); return m; };
  const sp = vTop; // metres per second at top speed
  const segs: Seg[] = [];
  const counts: Record<string, number> = {};
  const can = (k: string, max: number) => (counts[k] ?? 0) < max;
  let s = 300;
  const endS = L - 280;
  const gapK = lerp(2.4, 1.15, dk) - Math.max(0, d - 1) * 0.1;
  let lastK = "";
  while (s < endS - 200) {
    const room = endS - s;
    const opts: [string, number][] = [];
    const lenOf: Record<string, number> = {
      wall: sp * r.range(2.2, 3.2), cork: sp * r.range(2.4, 3.0), pipe: sp * r.range(2.2, 3.4), jump: 70 + sp * 0.9,
      divider: sp * r.range(2.4, 3.2), strip: 110 + sp * 0.4, gates: sp * 2.4, arches: sp * 2.2, haz: sp * r.range(1.8, 2.8), combo: sp * r.range(2.4, 3.2), breather: sp * r.range(1.3, 2.0),
    };
    const ok = (k: string) => lenOf[k] < room && k !== lastK;
    if (ok("wall") && can("wall", dk < 0.15 ? 1 : 2) && d > 0.07) opts.push(["wall", 1.2]);
    if (ok("cork") && can("cork", dk < 0.3 ? 1 : 2) && d > 0.12 && straight(s, s + lenOf.cork, 1 / 700)) opts.push(["cork", 1.6]);
    if (ok("pipe") && can("pipe", 2)) opts.push(["pipe", 0.8]);
    if (ok("jump") && can("jump", dk < 0.4 ? 1 : 2) && d > 0.09 && straight(s, s + lenOf.jump, 1 / 900)) opts.push(["jump", 1.3]);
    if (ok("divider") && can("divider", 1) && d > 0.2 && curvy(s, s + lenOf.divider) < 1 / 300) opts.push(["divider", 0.9]);
    if (ok("strip") && can("strip", 1) && straight(s, s + lenOf.strip, 1 / 500)) opts.push(["strip", 3]);
    if (ok("gates") && can("gates", 2)) opts.push(["gates", 0.9]);
    if (ok("arches") && can("arches", 2)) opts.push(["arches", 0.9]);
    // on a Titan stage the Titan is the danger: fewer hazards on the track, no combos
    const titan = def.type === "titan";
    if (ok("haz")) opts.push(["haz", titan ? lerp(0.5, 1.1, dk) : lerp(1.4, 3.2, dk)]);
    if (ok("combo") && d > 0.35 && !titan) opts.push(["combo", lerp(0.2, 1.6, dk)]);
    if (ok("breather")) opts.push(["breather", titan ? 1.6 : lerp(1.4, 0.5, dk)]);
    if (!opts.length) break;
    let tot = 0; for (const o of opts) tot += o[1];
    let pick = r.next() * tot, k = opts[0][0];
    for (const o of opts) { pick -= o[1]; if (pick <= 0) { k = o[0]; break; } }
    const ln = lenOf[k];
    const seg: Seg = { k, s0: s, s1: s + ln, side: r.chance(0.5) ? 1 : -1 };
    if (k === "haz" || k === "combo") { seg.hz = r.pick(hazards); if (k === "combo") { const others = hazards.filter((h) => h !== seg.hz); seg.hz2 = others.length ? r.pick(others) : seg.hz; } }
    if (k === "wall") { const kk = kp[at(s + ln / 2)]; if (Math.abs(kk) > 1 / 900) seg.side = kk > 0 ? 1 : -1; }
    segs.push(seg);
    counts[k] = (counts[k] ?? 0) + 1;
    lastK = k;
    s = seg.s1 + sp * gapK * r.range(0.6, 1.1);
  }
  // ---- geometry features: banking, wall rides, corkscrews, half-pipes, jumps, dividers, open edges
  const bankK = lerp(0.6, 1, dk);
  for (let i = 0; i < M; i++) roll[i] = clamp(kp[i] * 70, -0.5, 0.5) * bankK;
  // smooth the bank
  for (let pass = 0; pass < 3; pass++) { const c = Float32Array.from(roll); for (let i = 0; i < M; i++) { let a = 0; for (let q = -12; q <= 12; q++) a += c[(i + q + M) % M]; roll[i] = a / 25; } }
  const ramp01 = (s: number, s0: number, s1: number, e: number) => smooth(clamp(Math.min((s - s0) / e, (s1 - s) / e), 0, 1));
  const feats: Feat[] = [];
  for (const g of segs) {
    const i0 = at(g.s0), i1 = at(g.s1);
    switch (g.k) {
      case "wall": {
        const ang = g.side * lerp(1.1, 1.45, dk), e = Math.min(70, (g.s1 - g.s0) * 0.3);
        for (let i = i0; i <= i1; i++) { const k = ramp01(i * ds, g.s0, g.s1, e); roll[i] = roll[i] * (1 - k) + ang * k; }
        feats.push({ k: "wall", s0: g.s0, s1: g.s1, side: g.side });
        break;
      }
      case "cork": {
        const n = dk > 0.75 && r.chance(0.3) ? 2 : 1;
        for (let i = i0; i <= i1; i++) { const f = smooth(clamp((i * ds - g.s0) / (g.s1 - g.s0), 0, 1)); roll[i] = roll[i] * (1 - Math.sin(f * Math.PI)) + g.side * f * Math.PI * 2 * n; }
        feats.push({ k: "cork", s0: g.s0, s1: g.s1, side: g.side });
        break;
      }
      case "pipe": {
        const e = Math.min(60, (g.s1 - g.s0) * 0.25);
        for (let i = i0; i <= i1; i++) pipe[i] = Math.max(pipe[i], ramp01(i * ds, g.s0, g.s1, e));
        for (let i = i0; i <= i1; i++) W[i] = Math.max(W[i], W0 + 1.2);
        feats.push({ k: "pipe", s0: g.s0, s1: g.s1, side: 0 });
        break;
      }
      case "jump": {
        // a kicker ramp, then the lava gap
        const rs0 = g.s0, rs1 = g.s0 + 40, g0 = rs1 + 2, gl = clamp(vTop * lerp(0.22, 0.32, dk), 26, 62), g1 = g0 + gl;
        for (let i = at(rs0); i <= at(rs1); i++) ramp[i] = smooth((i * ds - rs0) / (rs1 - rs0)) * 2.6;
        for (let i = at(g0); i <= at(g1); i++) gap[i] = 1;
        g.s1 = g1 + 40;
        feats.push({ k: "jump", s0: rs0, s1: g1, side: 0 });
        break;
      }
      case "divider": {
        for (let i = at(g.s0 + 30); i <= at(g.s1 - 30); i++) div[i] = 1;
        for (let i = i0; i <= i1; i++) W[i] = Math.max(W[i], W0 + 2.2);
        feats.push({ k: "divider", s0: g.s0 + 30, s1: g.s1 - 30, side: g.side });
        break;
      }
      case "strip": feats.push({ k: "strip", s0: g.s0, s1: g.s1, side: g.side }); break;
      case "haz": case "breather": {
        // open edges (no barrier: fly off and you crash) come in with the difficulty
        if (d > 0.22 && r.chance(lerp(0.15, 0.5, dk))) {
          const arr = g.side < 0 ? railL : railR;
          for (let i = i0; i <= i1; i++) arr[i] = 0;
          if (d > 0.7 && r.chance(0.3)) { const o2 = g.side < 0 ? railR : railL; for (let i = i0; i <= i1; i++) o2[i] = 0; }
        }
        break;
      }
    }
  }
  // tunnels (scenery, and the camera loves them)
  const nt = r.int(1, 2);
  for (let q = 0; q < nt; q++) {
    const s0 = r.range(0.1, 0.85) * L, s1 = s0 + r.range(160, 320);
    if (segs.some((g) => (g.k === "cork" || g.k === "wall" || g.k === "jump") && g.s1 > s0 - 40 && g.s0 < s1 + 40)) continue;
    for (let i = at(s0); i <= at(s1); i++) tun[i] = 1;
    feats.push({ k: "tunnel", s0, s1, side: 0 });
  }
  // the half-width is smooth
  for (let pass = 0; pass < 2; pass++) { const c = Float32Array.from(W); for (let i = 0; i < M; i++) { let a = 0; for (let q = -10; q <= 10; q++) a += c[(i + q + M) % M]; W[i] = a / 21; } }
  // ---- height: rolling hills with a capped slope
  const Y = new Float64Array(M);
  {
    const waves: [number, number, number][] = [];
    for (const m of [2, 3, 5, 8]) waves.push([m, r.range(0.4, 1) * lerp(18, 46, dk), r.next() * Math.PI * 2]);
    let slope = 0; for (const [m, A] of waves) slope += (A * Math.PI * 2 * m) / L;
    const cap = lerp(0.07, 0.12, dk), kk = slope > cap ? cap / slope : 1;
    for (let i = 0; i < M; i++) { let y = 0; for (const [m, A, p] of waves) y += Math.sin((i / M) * Math.PI * 2 * m + p) * A * kk; Y[i] = y; }
    let lo = 1e9; for (let i = 0; i < M; i++) lo = Math.min(lo, Y[i]);
    for (let i = 0; i < M; i++) Y[i] += 24 - lo;
  }
  // ---- the frames
  const px = new Float32Array(M), py = new Float32Array(M), pz = new Float32Array(M);
  const tx = new Float32Array(M), ty = new Float32Array(M), tz = new Float32Array(M);
  const ux = new Float32Array(M), uy = new Float32Array(M), uz = new Float32Array(M);
  const rx = new Float32Array(M), ry = new Float32Array(M), rz = new Float32Array(M);
  const kl = new Float32Array(M);
  for (let i = 0; i < M; i++) { px[i] = X[i]; py[i] = Y[i]; pz[i] = Z[i]; }
  for (let i = 0; i < M; i++) {
    const a = (i - 1 + M) % M, b = (i + 1) % M;
    let x = px[b] - px[a], y = py[b] - py[a], z = pz[b] - pz[a], n = Math.hypot(x, y, z) || 1;
    x /= n; y /= n; z /= n; tx[i] = x; ty[i] = y; tz[i] = z;
    // world up made square to the track, then rolled round it
    let wx = -x * y, wy = 1 - y * y, wz = -z * y; n = Math.hypot(wx, wy, wz) || 1; wx /= n; wy /= n; wz /= n;
    const bx = y * wz - z * wy, by = z * wx - x * wz, bz = x * wy - y * wx; // right = t × up
    const c = Math.cos(roll[i]), sn = Math.sin(roll[i]);
    ux[i] = wx * c + bx * sn; uy[i] = wy * c + by * sn; uz[i] = wz * c + bz * sn;
    rx[i] = y * uz[i] - z * uy[i]; ry[i] = z * ux[i] - x * uz[i]; rz[i] = x * uy[i] - y * ux[i];
  }
  for (let i = 0; i < M; i++) {
    const a = (i - 1 + M) % M, b = (i + 1) % M;
    const cx = (tx[b] - tx[a]) / (2 * ds), cy = (ty[b] - ty[a]) / (2 * ds), cz = (tz[b] - tz[a]) / (2 * ds);
    kl[i] = cx * rx[i] + cy * ry[i] + cz * rz[i];
  }
  const T: Track = {
    L, laps: def.laps, finish: def.laps * L, M,
    px, py, pz, tx, ty, tz, ux, uy, uz, rx, ry, rz, k: kl, W, roll, pipe, railL, railR, gap, ramp, div, tun,
    objs: [], buckets: [], NB: Math.ceil(L / BUCKET), feats, checks: [], ringScore: 0,
    box: { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, y0: 1e9, y1: -1e9 }, hazards,
  };
  for (let i = 0; i < M; i++) {
    const B = T.box;
    B.x0 = Math.min(B.x0, px[i]); B.x1 = Math.max(B.x1, px[i]); B.z0 = Math.min(B.z0, pz[i]); B.z1 = Math.max(B.z1, pz[i]); B.y0 = Math.min(B.y0, py[i]); B.y1 = Math.max(B.y1, py[i]);
  }
  for (let b = 0; b < T.NB; b++) T.buckets.push([]);
  // ---- the objects
  const obj = (k: OKind, s: number, u: number, w: number, l: number, a = 0, b = 0, c = 0, ph = 0) => {
    const o: TObj = { id: T.objs.length, k, s: lapS(T, s), u, w, l, a, b, c, ph, alive: true, t: 0 };
    T.objs.push(o); T.buckets[Math.floor(o.s / BUCKET) % T.NB].push(o.id);
    return o;
  };
  const wAt = (s: number) => widthAt(T, s);
  const orbLine = (s0: number, n: number, u0: number, u1: number, step = 9) => { for (let q = 0; q < n; q++) { const f = n > 1 ? q / (n - 1) : 0.5; obj("orb", s0 + q * step, lerp(u0, u1, smooth(f)), 0.6, 0.6); } };
  const pads = (s0: number, u: number, n: number) => { for (let q = 0; q < n; q++) obj("pad", s0 + q * 26, u, 1.5, 3.2); };
  let ring = 0;
  const repairs = dk < 0.4 ? 2 : 1;
  let repairsLeft = repairs;
  // the start straight and the run to the line
  pads(140, 0, 3);
  orbLine(60, 6, -2, -2); orbLine(230, 6, 2.5, -2.5);
  orbLine(L - 240, 8, -3, 3);
  if (dk < 0.5) pads(L - 120, r.chance(0.5) ? -2.5 : 2.5, 2);
  // the checkpoints of a rush
  if (def.type === "rush") { const n = 4; for (let q = 0; q < n; q++) { const cs = q === 0 ? 0 : (q / n) * L; T.checks.push(cs); if (q) obj("check", cs, 0, wAt(cs), 1); } }
  const hazSet = (hz: HazKind, s0: number, s1: number) => {
    const ln = s1 - s0;
    const wl = (q: number) => wAt(q) - 1.2;
    switch (hz) {
      case "geyser": {
        // rows with one quiet lane, the rows' timings offset
        // (the quiet lane moves at most one lane from row to row, so you can always slide across in time)
        const rows = Math.max(2, Math.round(ln / (sp * lerp(0.78, 0.56, dk))));
        let free = -1;
        for (let q = 0; q < rows; q++) {
          const rs = s0 + (q + 0.5) * (ln / rows), w = wl(rs), n = w > 7 ? 4 : 3;
          free = free < 0 ? r.int(0, n - 1) : clamp(free + r.int(-1, 1), 0, n - 1);
          for (let c = 0; c < n; c++) {
            if (c === free) continue;
            const u = lerp(-w, w, n > 1 ? c / (n - 1) : 0.5);
            obj("geyser", rs + r.range(-6, 6), u, lerp(1.7, 2.1, dk), 2, lerp(3.4, 2.4, dk), lerp(0.9, 1.25, dk), 0, r.next());
          }
        }
        break;
      }
      case "rock": {
        const n = Math.max(3, Math.round(ln / (sp * lerp(0.5, 0.34, dk))));
        for (let q = 0; q < n; q++) { const rs = s0 + (q + r.range(0.2, 0.8)) * (ln / n), w = wl(rs); obj("rock", rs, r.range(-w, w) * 0.85, lerp(1.7, 2.2, dk), 2, r.range(3.2, 4.6), lerp(1.6, 2.4, dk), 0, r.next()); }
        break;
      }
      case "laser": {
        const n = Math.max(2, Math.round(ln / (sp * lerp(0.8, 0.55, dk))));
        for (let q = 0; q < n; q++) { const rs = s0 + (q + 0.5) * (ln / n); obj("laser", rs, 0, wAt(rs), 0.3, lerp(3.2, 2.4, dk), 1, r.chance(0.5) ? 1 : -1, r.next()); }
        break;
      }
      case "mine": {
        // rows of mines with one winding free lane
        const rows = Math.max(3, Math.round(ln / (sp * lerp(0.55, 0.4, dk))));
        // the free lane can only wander as far as a ship can slide across between two rows
        const shift = (26 * (ln / rows / (sp * 1.35)) * 0.45) / W0;
        let free = r.range(-0.5, 0.5);
        for (let q = 0; q < rows; q++) {
          const rs = s0 + (q + 0.5) * (ln / rows), w = wl(rs);
          free = clamp(free + r.range(-1, 1) * Math.min(0.45, shift), -0.75, 0.75);
          const fu = free * w, hole = lerp(3.4, 2.6, dk);
          for (let u = -w; u <= w + 0.01; u += lerp(2.6, 2.1, dk)) if (Math.abs(u - fu) > hole) obj("mine", rs + r.range(-2, 2), u, 0.75, 0.75);
        }
        break;
      }
      case "crusher": {
        // pistons over half the track, left and right taking turns
        const n = Math.max(2, Math.round(ln / (sp * lerp(0.8, 0.6, dk))));
        const P = lerp(2.8, 2.1, dk);
        for (let q = 0; q < n; q++) {
          const rs = s0 + (q + 0.5) * (ln / n), w = wAt(rs), side = q % 2 ? 1 : -1;
          obj("crusher", rs, side * w * 0.5, w * 0.5, 2.6, P, 0, side, (q % 2) * 0.5 + r.range(-0.05, 0.05));
        }
        break;
      }
      case "pylon": {
        // a slalom, always with a free line through it: the line wanders only as far as a ship can slide between two
        // pylons, and no pylon (with its reach and some room) covers it
        const n = Math.max(3, Math.round(ln / (sp * lerp(0.62, 0.46, dk))));
        const gap = ln / n, pw = lerp(1.1, 1.4, dk), reach = pw + 0.85 + 1.0;
        const drift = Math.min(1.8, 26 * (gap / (sp * 1.35)) * 0.45);
        let side = r.chance(0.5) ? 1 : -1, safe = r.range(-0.3, 0.3) * wl(s0);
        for (let q = 0; q < n; q++) {
          const rs = s0 + (q + 0.5) * gap, w = wl(rs);
          safe = clamp(safe + r.range(-1, 1) * drift, -w + 0.6, w - 0.6);
          let u = side * r.range(0.15, 0.6) * w;
          if (Math.abs(u - safe) < reach) {
            const dir = Math.sign(u - safe) || side;
            u = safe + dir * reach;
            if (Math.abs(u) > w + 0.3) u = safe - dir * reach;
            if (Math.abs(u) > w + 0.3) { side = -side; continue; }
          }
          obj("pylon", rs, u, pw, 1.1); side = -side;
        }
        break;
      }
      case "slick": {
        const n = Math.max(1, Math.round(ln / 80));
        for (let q = 0; q < n; q++) { const rs = s0 + (q + 0.5) * (ln / n), w = wAt(rs); obj("slick", rs, (r.chance(0.5) ? 1 : -1) * w * 0.45, w * 0.55, r.range(18, 30)); }
        // something to steer round while you slide
        if (d > 0.3) { const ps = s0 + ln * 0.6; obj("pylon", ps, r.range(-0.4, 0.4) * wAt(ps), 1.2, 1.1); }
        break;
      }
    }
  };
  for (const g of segs) {
    const ln = g.s1 - g.s0, mid = (g.s0 + g.s1) / 2;
    switch (g.k) {
      case "breather":
        orbLine(g.s0 + 10, 7, r.range(-4, 4), r.range(-4, 4));
        if (r.chance(0.5)) pads(mid, r.range(-0.5, 0.5) * wAt(mid), 2);
        if (repairsLeft > 0 && r.chance(0.6)) { obj("repair", g.s1 - 20, r.range(-0.6, 0.6) * wAt(g.s1), 0.9, 0.9); repairsLeft--; }
        break;
      case "haz": hazSet(g.hz!, g.s0, g.s1); orbLine(g.s0 - 40, 4, 0, 0); break;
      case "combo": hazSet(g.hz!, g.s0, mid); hazSet(g.hz2!, mid + 20, g.s1); break;
      case "wall": orbLine(g.s0 + 60, Math.round(ln / 22), g.side * 3, -g.side * 3, 18); if (d > 0.5) hazSet("pylon", g.s0 + ln * 0.3, g.s1 - ln * 0.2); break;
      case "cork": {
        // roll gates through the twist: roll as you go through for a PERFECT ROLL
        const n = Math.max(2, Math.round(ln / 110));
        for (let q = 0; q < n; q++) { const gs = g.s0 + (q + 0.5) * (ln / n); obj("rollgate", gs, r.range(-0.3, 0.3) * wAt(gs), 2.4, 0.5); ring += 150; }
        orbLine(g.s0 + 20, Math.round(ln / 30), 0, 0, 28);
        break;
      }
      case "pipe": orbLine(g.s0 + 30, Math.round(ln / 24), -wAt(mid) + 1, wAt(mid) - 1, 22); if (d > 0.25) hazSet(r.pick(hazards.filter((h) => h !== "slick")) ?? "pylon", g.s0 + ln * 0.35, g.s1 - ln * 0.15); break;
      case "jump": orbLine(g.s0 + 50, 6, 0, 0, 10); obj("arch", g.s0 + 20, 0, 3.2, 0.5); ring += 100; break;
      case "divider": {
        // one side: boost pads and an arch, but hazards; the other side clean
        const fast = g.side, s0 = g.s0 + 40, s1 = g.s1 - 40;
        for (let q = s0 + 10; q < s1 - 20; q += 70) obj("pad", q, fast * wAt(q) * 0.5, 1.4, 3.2);
        obj("arch", (s0 + s1) / 2, fast * wAt(mid) * 0.5, 2.4, 0.5); ring += 100;
        const hz = r.pick(hazards.filter((h) => h === "mine" || h === "pylon" || h === "rock")) ?? "pylon";
        for (let q = s0 + 35; q < s1 - 10; q += lerp(60, 40, dk)) {
          const w = wAt(q);
          if (hz === "rock") obj("rock", q, fast * w * r.range(0.25, 0.75), 1.6, 2, r.range(3, 4), 1.8, 0, r.next());
          else obj(hz === "mine" ? "mine" : "pylon", q, fast * w * r.range(0.25, 0.75), hz === "mine" ? 0.75 : 1.1, 1);
        }
        orbLine(s0, Math.round((s1 - s0) / 25), -fast * wAt(mid) * 0.5, -fast * wAt(mid) * 0.5, 25);
        break;
      }
      case "strip": obj("strip", mid, g.side * wAt(mid) * 0.5, wAt(mid) * 0.5, ln / 2); break;
      case "gates": {
        const n = 3;
        for (let q = 0; q < n; q++) { const gs = g.s0 + (q + 0.5) * (ln / n); obj("rollgate", gs, r.range(-0.55, 0.55) * wAt(gs), 2.4, 0.5); ring += 150; }
        break;
      }
      case "arches": {
        const n = 3;
        for (let q = 0; q < n; q++) { const as = g.s0 + (q + 0.5) * (ln / n), w = wAt(as); obj("arch", as, r.pick([-1, 0, 1]) * w * 0.5, w * 0.42, 0.5); ring += 100; }
        if (d > 0.4) hazSet(r.pick(hazards), g.s0 + ln * 0.15, g.s1 - ln * 0.1);
        break;
      }
    }
  }
  // repairs that didn't find a breather go before the line
  while (repairsLeft-- > 0) obj("repair", L - 300 - repairsLeft * 60, r.range(-0.5, 0.5) * wAt(L - 300), 0.9, 0.9);
  // the Ring Run scores arches, perfect rolls and orbs
  ring += T.objs.filter((o) => o.k === "orb").length * 10;
  T.ringScore = ring;
  return T;
}

/** call fn for every object whose lap position falls in [sA, sB] (absolute race distance), with that object's absolute s */
export function eachObj(T: Track, sA: number, sB: number, fn: (o: TObj, abs: number) => void | boolean) {
  if (sB < sA) return;
  const L = T.L;
  let base = Math.floor(sA / L) * L, ls = sA - base, left = sB - sA;
  for (let pass = 0; pass < 3 && left >= 0; pass++) {
    const end = Math.min(L, ls + left);
    const b0 = Math.floor(ls / BUCKET), b1 = Math.min(T.NB - 1, Math.floor(end / BUCKET));
    for (let b = b0; b <= b1; b++) {
      const list = T.buckets[b];
      for (let n = 0; n < list.length; n++) {
        const o = T.objs[list[n]];
        if (o.s < ls || o.s > end) continue;
        if (fn(o, base + o.s) === true) return;
      }
    }
    left -= end - ls; base += L; ls = 0;
    if (end < L) break;
  }
}
