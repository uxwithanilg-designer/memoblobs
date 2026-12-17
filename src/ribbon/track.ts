// Ribbon Rush's tracks: a racing ribbon laid out in 3D by a seeded "turtle", one metre at a time — sweeping banked
// curves, chicanes, rolling hills and crests that throw you into the air, ramps over open gaps, full vertical loops,
// near-vertical wall rides, climbing helixes and neon light tunnels. Every new piece is tested against the track
// already laid (it climbs over or swings away instead of crossing), and the whole course stays inside its arena.
// Each sample stores its centre, its frame (T forward, N up off the surface, B to the right), its curvature and flags.
// A speed profile for a reference car gives the medal times, the gold ghost and the rivals' pace.
import { clamp, rng } from "./rng";

export const F_SURF = 1, F_WALL_L = 2, F_WALL_R = 4, F_BOOST = 8, F_LOOP = 16, F_TUNNEL = 32, F_LIP = 64, F_LAND = 128, F_WALLRIDE = 256, F_HELIX = 512, F_START = 1024, F_FINISH = 2048, F_CP = 4096;
export type SegKind = "start" | "finish" | "straight" | "curve" | "climb" | "hill" | "bump" | "chicane" | "loop" | "jump" | "wallride" | "helix" | "tunnel";
export interface Seg { kind: SegKind; s0: number; s1: number; dir: number }
export interface TrackSpec {
  seed: number; length: number; width: number; tight: number; hilly: number; walls: number;
  loops: number; jumps: number; wallrides: number; helixes: number; tunnels: number; boosts: number; bumps: number; cps: number; gap: number;
}
export interface Track {
  seed: number; n: number; half: number; width: number;
  P: Float32Array; T: Float32Array; N: Float32Array; B: Float32Array; kLat: Float32Array; kNor: Float32Array; flags: Uint16Array;
  vRef: Float32Array; tRef: Float32Array; segs: Seg[]; cps: number[]; boostPads: number[]; startS: number; gridS: number; finishS: number; ideal: number;
  minY: number; maxY: number; x0: number; x1: number; z0: number; z1: number;
}
export const G = 9.8 * 1.15, G_AIR = 9.8 * 1.5;

interface Step { dyaw: number; pitch: number; bank: number; shift: number; flags: number }
const smooth = (x: number) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- the piece makers
function curve(angle: number, R: number, dy: number, bankK: number, flags: number, ramp = 0.2, bankRamp = ramp): Step[] {
  const L = Math.max(24, Math.round(Math.abs(angle) * R)), out: Step[] = [];
  const peak = angle / (L * (1 - ramp));
  const bankMax = Math.sign(angle) * bankK;
  for (let j = 0; j < L; j++) {
    const t = (j + 0.5) / L, w = t < ramp ? t / ramp : t > 1 - ramp ? (1 - t) / ramp : 1, wb = t < bankRamp ? t / bankRamp : t > 1 - bankRamp ? (1 - t) / bankRamp : 1;
    out.push({ dyaw: -peak * w, pitch: Math.atan(((dy * Math.PI) / (2 * L)) * Math.sin(Math.PI * t)), bank: bankMax * smooth(wb), shift: 0, flags });
  }
  return out;
}
function straight(L: number, dy: number, flags: number): Step[] {
  const out: Step[] = [];
  for (let j = 0; j < L; j++) { const t = (j + 0.5) / L; out.push({ dyaw: 0, pitch: Math.atan(((dy * Math.PI) / (2 * L)) * Math.sin(Math.PI * t)), bank: 0, shift: 0, flags }); }
  return out;
}
function loop(L: number, shift: number): Step[] {
  const out: Step[] = [];
  for (let j = 0; j < L; j++) {
    const t0 = j / L, t1 = (j + 1) / L, t = (j + 0.5) / L;
    out.push({ dyaw: 0, pitch: 2 * Math.PI * (t - Math.sin(2 * Math.PI * t) / (2 * Math.PI)), bank: 0, shift: shift * (smooth(t1) - smooth(t0)), flags: F_SURF | F_LOOP | F_WALL_L | F_WALL_R });
  }
  return out;
}
function jump(gap: number): Step[] {
  const out: Step[] = [], up = (10 * Math.PI) / 180, down = (-7 * Math.PI) / 180;
  for (let j = 0; j < 36; j++) out.push({ dyaw: 0, pitch: up * smooth((j + 0.5) / 30), bank: 0, shift: 0, flags: F_SURF | (j >= 32 ? F_LIP : 0) });
  for (let j = 0; j < gap; j++) out.push({ dyaw: 0, pitch: up + (down - up) * ((j + 0.5) / gap), bank: 0, shift: 0, flags: 0 });
  for (let j = 0; j < 150; j++) { const t = j < 40 ? 0 : (j - 40) / 110; out.push({ dyaw: 0, pitch: down * (1 - smooth(t)), bank: 0, shift: 0, flags: F_SURF | (j < 70 ? F_LAND : 0) }); }
  return out;
}

// ---------------------------------------------------------------- the generator
const CELL = 32;
const key = (x: number, z: number) => ((Math.floor(x / CELL) + 2048) << 12) | (Math.floor(z / CELL) + 2048);

export function buildTrack(spec: TrackSpec): Track {
  const R = rng(spec.seed * 7919 + 13), W = spec.width, half = W / 2;
  const px: number[] = [], py: number[] = [], pz: number[] = [], yawA: number[] = [], pitchA: number[] = [], bankA: number[] = [], fl: number[] = [];
  const grid = new Map<number, number[]>(), segs: Seg[] = [];
  const st = { x: 0, y: 0, z: 0, yaw: 0 };
  const rSoft = 320 + spec.length * 0.11, rHard = rSoft * 1.45;
  const cand = { x: [] as number[], y: [] as number[], z: [] as number[], yaw: [] as number[] };

  const simulate = (steps: Step[]) => {
    cand.x.length = cand.y.length = cand.z.length = cand.yaw.length = 0;
    let x = st.x, y = st.y, z = st.z, yaw = st.yaw;
    for (const s of steps) {
      yaw += s.dyaw;
      const cp = Math.cos(s.pitch), sp = Math.sin(s.pitch), sy = Math.sin(yaw), cy = Math.cos(yaw);
      x += cp * sy - cy * s.shift; y += sp; z += cp * cy + sy * s.shift;
      cand.x.push(x); cand.y.push(y); cand.z.push(z); cand.yaw.push(yaw);
    }
  };
  const clear = (skip: number) => {
    const n = px.length, clr = W + 12, clr2 = clr * clr;
    for (let k = skip; k < cand.x.length; k += 3) {
      const x = cand.x[k], y = cand.y[k], z = cand.z[k];
      if (x * x + z * z > rHard * rHard || y < -30 || y > 80) return false;
      const ix = Math.floor(x / CELL), iz = Math.floor(z / CELL);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const list = grid.get(((ix + a + 2048) << 12) | (iz + b + 2048)); if (!list) continue;
        for (const j of list) {
          if (j > n - 70) continue;
          const dx = px[j] - x, dz = pz[j] - z, dy = py[j] - y;
          if (dx * dx + dz * dz < clr2 && Math.abs(dy) < 17) return false;
        }
      }
    }
    return true;
  };
  const commit = (steps: Step[], kind: SegKind, dir: number) => {
    const s0 = px.length;
    let yaw = st.yaw;
    for (let j = 0; j < steps.length; j++) {
      const s = steps[j]; yaw += s.dyaw;
      px.push(cand.x[j]); py.push(cand.y[j]); pz.push(cand.z[j]); yawA.push(yaw); pitchA.push(s.pitch); bankA.push(s.bank); fl.push(s.flags);
      if (j % 3 === 0) { const k = key(cand.x[j], cand.z[j]); let l = grid.get(k); if (!l) grid.set(k, (l = [])); l.push(px.length - 1); }
    }
    st.x = cand.x[cand.x.length - 1]; st.y = cand.y[cand.y.length - 1]; st.z = cand.z[cand.z.length - 1]; st.yaw = yaw;
    segs.push({ kind, s0, s1: px.length - 1, dir });
  };
  /** which way to turn to head home when far out (+1 right, -1 left) */
  const homeTurn = () => {
    const d = Math.hypot(st.x, st.z);
    if (d < rSoft * 0.55) return R() < 0.5 ? 1 : -1;
    // heading vs the way home: right is (-cos yaw, sin yaw)
    const hx = -st.x / d, hz = -st.z / d, rx = -Math.cos(st.yaw), rz = Math.sin(st.yaw);
    const side = hx * rx + hz * rz;
    return side > 0 ? 1 : -1;
  };
  const farOut = () => Math.hypot(st.x, st.z) > rSoft;
  const heightBias = () => (st.y > 40 ? -1 : st.y < -12 ? 1 : R() < 0.55 ? 1 : -1);
  const S = spec.walls;
  const wallFlags = (p: number) => (R() < p ? F_WALL_L | F_WALL_R : 0);
  const make = (kind: SegKind, dir: number, lift: number, scale: number): Step[] => {
    const tight = spec.tight, hil = spec.hilly;
    switch (kind) {
      case "curve": { const ang = dir * (0.6 + R() * 1.4) * scale, Rr = (150 - tight * 80) * (0.7 + R() * 0.7); return curve(ang, Rr, lift, clamp(20 / Rr, 0.08, 0.42), F_SURF | wallFlags(Rr < 70 ? 0.85 : S * 0.6)); }
      case "climb": { const ang = dir * (0.8 + R() * 1.2) * scale, Rr = (130 - tight * 60) * (0.8 + R() * 0.5), dy = (lift || heightBias() * (8 + R() * 14 * hil)); return curve(ang, Rr, dy, clamp(22 / Rr, 0.08, 0.4), F_SURF | wallFlags(S)); }
      case "hill": { const L = Math.round(140 + R() * 120), dy = (lift || heightBias() * (6 + R() * 16 * hil)); return straight(L, dy, F_SURF | wallFlags(S * 0.4)); }
      case "bump": { const h = 3 + R() * 3 * hil + spec.gap * 0.06, L = Math.round(40 + R() * 16), out = straight(24, 0, F_SURF); for (let j = 0; j < L; j++) out.push({ dyaw: 0, pitch: Math.atan(((h * Math.PI) / L) * Math.sin((2 * Math.PI * (j + 0.5)) / L)), bank: 0, shift: 0, flags: F_SURF }); return [...out, ...straight(40, 0, F_SURF)]; }
      case "chicane": { const a = (0.5 + R() * 0.45) * scale, Rr = (90 - tight * 35) * (0.8 + R() * 0.5), f = F_SURF | wallFlags(S * 0.8); return [...curve(dir * a, Rr, 0, clamp(20 / Rr, 0.1, 0.4), f), ...straight(10, 0, f), ...curve(-dir * a, Rr, 0, clamp(20 / Rr, 0.1, 0.4), f)]; }
      case "straight": return straight(Math.round(70 + R() * 110), lift, F_SURF | wallFlags(S * 0.3));
      case "loop": return [...straight(60, 0, F_SURF | F_WALL_L | F_WALL_R), ...loop(Math.round(126 + R() * 26), dir * (W + 7)), ...straight(50, 0, F_SURF | F_WALL_L | F_WALL_R)];
      case "jump": return [...straight(50, 0, F_SURF), ...jump(Math.round(16 + spec.gap * (0.5 + R() * 0.5)))];
      case "wallride": { const ang = dir * (1.4 + R() * 1.0) * scale, Rr = 46 + R() * 16; return [...straight(40, 0, F_SURF | F_WALL_L | F_WALL_R), ...curve(ang, Rr, 0, 1.2, F_SURF | F_WALL_L | F_WALL_R | F_WALLRIDE, 0.22, 0.34), ...straight(30, 0, F_SURF | F_WALL_L | F_WALL_R)]; }
      case "helix": { const ang = dir * (Math.PI * (1.6 + R() * 0.5)), Rr = 56 + R() * 16, dy = lift || heightBias() * (20 + R() * 8); return curve(ang, Rr, dy, 0.42, F_SURF | F_WALL_L | F_WALL_R | F_HELIX, 0.12); }
      case "tunnel": { const ang = dir * (0.3 + R() * 0.6) * scale; return curve(ang, 240 + R() * 160, lift, 0.08, F_SURF | F_TUNNEL | F_WALL_L | F_WALL_R); }
      default: return straight(60, 0, F_SURF);
    }
  };
  const place = (kind: SegKind): boolean => {
    let dir = kind === "loop" ? (R() < 0.5 ? 1 : -1) : homeTurn();
    if (farOut() && kind !== "loop") dir = homeTurn();
    const tries: [number, number, number][] = [[dir, 0, 1], [-dir, 0, 1], [dir, 18, 1], [-dir, 18, 1], [dir, -14, 1], [-dir, -14, 1], [dir, 0, 0.5], [-dir, 0, 0.5], [dir, 30, 0.7], [-dir, 30, 0.7], [dir, -24, 0.6], [-dir, 40, 0.4]];
    for (const [d, lift, sc] of tries) {
      const steps = make(kind, d, lift, sc);
      simulate(steps);
      if (clear(Math.min(30, steps.length >> 2))) { commit(steps, kind, d); return true; }
    }
    return false;
  };

  // the start straight, the planned features spread out, fillers between, the finish straight
  simulate(straight(80, 0, F_SURF | F_WALL_L | F_WALL_R)); commit(straight(80, 0, F_SURF | F_WALL_L | F_WALL_R), "start", 0);
  const feats: SegKind[] = [];
  for (let i = 0; i < spec.loops; i++) feats.push("loop");
  for (let i = 0; i < spec.jumps; i++) feats.push("jump");
  for (let i = 0; i < spec.wallrides; i++) feats.push("wallride");
  for (let i = 0; i < spec.helixes; i++) feats.push("helix");
  for (let i = 0; i < spec.tunnels; i++) feats.push("tunnel");
  for (let i = 0; i < spec.bumps; i++) feats.push("bump");
  for (let i = feats.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [feats[i], feats[j]] = [feats[j], feats[i]]; }
  const FEAT_LEN: Partial<Record<SegKind, number>> = { loop: 260, jump: 290, wallride: 230, helix: 240, tunnel: 170, bump: 110 };
  const featTotal = feats.reduce((a, k) => a + (FEAT_LEN[k] ?? 150), 0);
  const spacing = Math.max(140, (spec.length - featTotal - 220) / (feats.length + 1));
  let nextFeat = 80 + spacing * (0.5 + R() * 0.4), fails = 0, undos = 0;
  /** boxed in: take back the last piece (a feature goes back on the list) and grow the course another way */
  const undo = () => {
    if (segs.length <= 1) return false;
    const sg = segs.pop()!, s0 = sg.s0;
    if (sg.kind === "loop" || sg.kind === "jump" || sg.kind === "wallride" || sg.kind === "helix" || sg.kind === "tunnel" || sg.kind === "bump") feats.push(sg.kind);
    px.length = py.length = pz.length = yawA.length = pitchA.length = bankA.length = fl.length = s0;
    for (const l of grid.values()) { let w = 0; for (const j of l) if (j < s0) l[w++] = j; l.length = w; }
    const k = s0 - 1; st.x = px[k]; st.y = py[k]; st.z = pz[k]; st.yaw = yawA[k];
    nextFeat = px.length + 60;
    return true;
  };
  const FILL: [SegKind, number][] = [["curve", 4], ["climb", 2.2 + spec.hilly * 2], ["hill", 1 + spec.hilly * 2], ["chicane", 1.2 + spec.tight], ["straight", 1.2]];
  const fillTotal = FILL.reduce((a, [, w]) => a + w, 0);
  while ((px.length < spec.length - 140 || (feats.length > 0 && px.length < spec.length * 1.35)) && fails < 40) {
    let kind: SegKind; const isFeat = feats.length > 0 && (px.length >= nextFeat || px.length >= spec.length - 140);
    if (isFeat) kind = feats[feats.length - 1];
    else { let r = R() * fillTotal; kind = "curve"; for (const [k, w] of FILL) { r -= w; if (r <= 0) { kind = k; break; } } }
    if (place(kind)) { fails = 0; if (isFeat) { feats.pop(); nextFeat = px.length + spacing * (0.6 + R() * 0.6); } }
    else {
      fails++;
      if (isFeat) { nextFeat = px.length + 100; if (fails > 6) feats.pop(); }
      const filled = place("climb") || place("straight");
      // boxed in: back out of the corner (two pieces, up to 24 times a course)
      if (((!filled && fails % 3 === 0) || fails % 8 === 0) && undos < 24) { undo(); if (segs.length > 2) undo(); undos++; }
    }
  }
  simulate(straight(130, 0, F_SURF | F_WALL_L | F_WALL_R)); commit(straight(130, 0, F_SURF | F_WALL_L | F_WALL_R), "finish", 0);
  return finalize(spec, px, py, pz, yawA, pitchA, bankA, fl, segs, half, W);
}

function finalize(spec: TrackSpec, px: number[], py: number[], pz: number[], yawA: number[], pitchA: number[], bankA: number[], fl: number[], segs: Seg[], half: number, W: number): Track {
  const n = px.length;
  // centre the course in its arena
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, minY = 1e9, maxY = -1e9;
  for (let i = 0; i < n; i++) { x0 = Math.min(x0, px[i]); x1 = Math.max(x1, px[i]); z0 = Math.min(z0, pz[i]); z1 = Math.max(z1, pz[i]); minY = Math.min(minY, py[i]); maxY = Math.max(maxY, py[i]); }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const P = new Float32Array(n * 3), T = new Float32Array(n * 3), N = new Float32Array(n * 3), B = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { P[i * 3] = px[i] - cx; P[i * 3 + 1] = py[i]; P[i * 3 + 2] = pz[i] - cz; }
  // smooth the bank so the track never snaps from one roll to another
  const bank = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let k = -10; k <= 10; k++) { const j = i + k; if (j < 0 || j >= n) continue; s += bankA[j]; c++; } bank[i] = (fl[i] & F_LOOP) ? 0 : s / c; }
  const flags = new Uint16Array(n);
  for (let i = 0; i < n; i++) flags[i] = fl[i];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    let tx = P[b * 3] - P[a * 3], ty = P[b * 3 + 1] - P[a * 3 + 1], tz = P[b * 3 + 2] - P[a * 3 + 2];
    const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    // the turtle's up (pitch about its right axis), rolled by the bank, made square to the real tangent
    const yaw = yawA[i], pit = pitchA[i], bx = -Math.cos(yaw), bz = Math.sin(yaw);
    const ttx = Math.cos(pit) * Math.sin(yaw), tty = Math.sin(pit), ttz = Math.cos(pit) * Math.cos(yaw);
    // N0 = Bh x Tt
    let nx = 0 * ttz - bz * tty, ny = bz * ttx - bx * ttz, nz = bx * tty - 0 * ttx;
    const cb = Math.cos(bank[i]), sb = Math.sin(bank[i]);
    nx = nx * cb + bx * sb; ny = ny * cb; nz = nz * cb + bz * sb;
    const d = nx * tx + ny * ty + nz * tz; nx -= d * tx; ny -= d * ty; nz -= d * tz;
    const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    // B = T x N
    T[i * 3] = tx; T[i * 3 + 1] = ty; T[i * 3 + 2] = tz; N[i * 3] = nx; N[i * 3 + 1] = ny; N[i * 3 + 2] = nz;
    B[i * 3] = ty * nz - tz * ny; B[i * 3 + 1] = tz * nx - tx * nz; B[i * 3 + 2] = tx * ny - ty * nx;
  }
  const kLat = new Float32Array(n), kNor = new Float32Array(n);
  for (let i = 1; i < n - 1; i++) {
    const dx = (T[(i + 1) * 3] - T[(i - 1) * 3]) / 2, dy = (T[(i + 1) * 3 + 1] - T[(i - 1) * 3 + 1]) / 2, dz = (T[(i + 1) * 3 + 2] - T[(i - 1) * 3 + 2]) / 2;
    kLat[i] = dx * B[i * 3] + dy * B[i * 3 + 1] + dz * B[i * 3 + 2];
    kNor[i] = dx * N[i * 3] + dy * N[i * 3 + 1] + dz * N[i * 3 + 2];
  }
  // start line, grid, finish line
  const startS = 44, gridS = 34, finishS = n - 80;
  for (let i = startS - 2; i <= startS + 2; i++) flags[i] |= F_START;
  for (let i = finishS - 2; i <= finishS + 2; i++) flags[i] |= F_FINISH;
  // boost pads before loops, jumps and wall rides, and a few on long straights
  const boostPads: number[] = [];
  const pad = (at: number) => { at = Math.round(at); if (at < startS + 20 || at > finishS - 40) return; for (const b of boostPads) if (Math.abs(b - at) < 60) return; for (let i = at; i < at + 22 && i < n; i++) if (!(flags[i] & F_SURF)) return; for (let i = at; i < at + 22; i++) flags[i] |= F_BOOST; boostPads.push(at); };
  for (const sg of segs) {
    if (sg.kind === "loop") pad(sg.s0 + 6);
    else if (sg.kind === "jump") pad(sg.s0 + 4);
    else if (sg.kind === "wallride") pad(sg.s0 - 30);
  }
  const R = rng(spec.seed * 31 + 5);
  for (let k = 0; k < spec.boosts; k++) pad(startS + 120 + R() * (finishS - startS - 260));
  boostPads.sort((a, b) => a - b);
  // checkpoints evenly spread, moved to a calm, upright piece of track
  const cps: number[] = [];
  for (let k = 1; k <= spec.cps; k++) {
    const want = Math.round(startS + ((finishS - startS) * k) / (spec.cps + 1));
    let best = -1;
    for (let d = 0; d < 90 && best < 0; d++) for (const s of [want + d, want - d]) {
      if (s < startS + 60 || s > finishS - 60) continue;
      let ok = true;
      for (let j = s - 6; j <= s + 6; j++) if (!(flags[j] & F_SURF) || flags[j] & (F_LOOP | F_WALLRIDE | F_LIP | F_BOOST) || N[j * 3 + 1] < 0.85) { ok = false; break; }
      if (ok) { best = s; break; }
    }
    if (best >= 0 && (cps.length === 0 || best - cps[cps.length - 1] > 120)) { cps.push(best); for (let j = best - 1; j <= best + 1; j++) flags[j] |= F_CP; }
  }
  const tr: Track = {
    seed: spec.seed, n, half, width: W, P, T, N, B, kLat, kNor, flags, vRef: new Float32Array(n), tRef: new Float32Array(n), segs, cps, boostPads, startS, gridS, finishS, ideal: 0,
    minY, maxY, x0: x0 - cx, x1: x1 - cx, z0: z0 - cz, z1: z1 - cz,
  };
  return tr;
}

/** the reference car's best line speed at every sample (grip in bends, air over crests, braking ahead of both) and the time to get there */
export function speedProfile(tr: Track, top: number, accel: number, grip: number, boost: number) {
  const { n, kLat, kNor, N, B, T, flags, vRef, tRef } = tr, cap = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let c = top;
    const a = Math.abs(kLat[i]);
    if (a > 1e-4 && !(flags[i] & F_WALLRIDE)) {
      const help = -G * B[i * 3 + 1] * Math.sign(kLat[i]);
      c = Math.min(c, Math.sqrt(Math.max(4, grip + help) / a));
    }
    if (kNor[i] < -2e-4 && flags[i] & F_SURF && !(flags[i] & (F_LIP | F_LAND))) c = Math.min(c, Math.sqrt((G * Math.max(0.2, N[i * 3 + 1])) / -kNor[i]) * 1.25);
    cap[i] = Math.max(14, c);
  }
  let v = 0;
  for (let i = 0; i < n; i++) {
    if (i <= tr.gridS) { vRef[i] = 0; continue; }
    if (flags[i] & F_BOOST && !(flags[i - 1] & F_BOOST)) v = Math.min(boost, v + 20);
    if (flags[i] & F_SURF) {
      const acc = (v < top ? accel * (1 - v / top) + 0.8 : -6) - G * T[i * 3 + 1];
      v = Math.sqrt(Math.max(36, v * v + 2 * acc));
      if (cap[i] < top - 0.01) v = Math.min(v, cap[i]);
    }
    vRef[i] = Math.max(6, v);
  }
  for (let i = n - 2; i > tr.gridS; i--) if (flags[i] & F_SURF) vRef[i] = Math.min(vRef[i], Math.sqrt(vRef[i + 1] * vRef[i + 1] + 2 * 26));
  tRef[0] = 0;
  for (let i = 1; i < n; i++) tRef[i] = tRef[i - 1] + 1 / Math.max(6, (vRef[i] + vRef[i - 1]) / 2);
  tr.ideal = tRef[tr.finishS] - tRef[tr.startS];
}

/** the sample where the reference car is after `t` seconds from the start line, slowed by `k` */
export function sAtTime(tr: Track, t: number, k = 1) {
  const want = tr.tRef[tr.startS] + t / k;
  let lo = tr.startS, hi = tr.n - 1;
  if (want <= tr.tRef[lo]) return lo;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tr.tRef[m] < want) lo = m; else hi = m; }
  const a = tr.tRef[lo], b = tr.tRef[hi];
  return lo + (b > a ? (want - a) / (b - a) : 0);
}

export interface Frame { x: number; y: number; z: number; tx: number; ty: number; tz: number; nx: number; ny: number; nz: number; bx: number; by: number; bz: number; i: number }
export const frame = (): Frame => ({ x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 1, nx: 0, ny: 1, nz: 0, bx: -1, by: 0, bz: 0, i: 0 });
/** the frame at arc length s (metres), blended between samples */
export function frameAt(tr: Track, s: number, o: Frame) {
  const sc = clamp(s, 0, tr.n - 1.001), i = Math.floor(sc), f = sc - i, j = i + 1, P = tr.P, T = tr.T, N = tr.N, B = tr.B;
  const a = i * 3, b = j * 3;
  o.x = P[a] + (P[b] - P[a]) * f; o.y = P[a + 1] + (P[b + 1] - P[a + 1]) * f; o.z = P[a + 2] + (P[b + 2] - P[a + 2]) * f;
  const tx = T[a] + (T[b] - T[a]) * f, ty = T[a + 1] + (T[b + 1] - T[a + 1]) * f, tz = T[a + 2] + (T[b + 2] - T[a + 2]) * f; let l = Math.hypot(tx, ty, tz) || 1;
  o.tx = tx / l; o.ty = ty / l; o.tz = tz / l;
  const nx = N[a] + (N[b] - N[a]) * f, ny = N[a + 1] + (N[b + 1] - N[a + 1]) * f, nz = N[a + 2] + (N[b + 2] - N[a + 2]) * f; l = Math.hypot(nx, ny, nz) || 1;
  o.nx = nx / l; o.ny = ny / l; o.nz = nz / l;
  const bx = B[a] + (B[b] - B[a]) * f, by = B[a + 1] + (B[b + 1] - B[a + 1]) * f, bz = B[a + 2] + (B[b + 2] - B[a + 2]) * f; l = Math.hypot(bx, by, bz) || 1;
  o.bx = bx / l; o.by = by / l; o.bz = bz / l; o.i = i;
  return o;
}
/** a point on the track: s along, u to the right, h up off the surface */
export function pointAt(tr: Track, s: number, u: number, h: number, f: Frame) {
  frameAt(tr, s, f);
  f.x += f.bx * u + f.nx * h; f.y += f.by * u + f.ny * h; f.z += f.bz * u + f.nz * h;
  return f;
}
/** the sample nearest to a point, searching near a hint (the track can pass close to itself elsewhere) */
export function nearestS(tr: Track, x: number, y: number, z: number, hint: number, span = 60) {
  const P = tr.P; let best = hint, bd = 1e18;
  const a = Math.max(0, Math.floor(hint - span)), b = Math.min(tr.n - 1, Math.ceil(hint + span));
  for (let i = a; i <= b; i++) { const dx = P[i * 3] - x, dy = P[i * 3 + 1] - y, dz = P[i * 3 + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; best = i; } }
  // refine along the tangent
  const i = best, t = (x - P[i * 3]) * tr.T[i * 3] + (y - P[i * 3 + 1]) * tr.T[i * 3 + 1] + (z - P[i * 3 + 2]) * tr.T[i * 3 + 2];
  return clamp(i + clamp(t, -1, 1), 0, tr.n - 1.001);
}
export const surfAt = (tr: Track, s: number) => (tr.flags[clamp(Math.round(s), 0, tr.n - 1)] & F_SURF) !== 0;
export const flagsAt = (tr: Track, s: number) => tr.flags[clamp(Math.round(s), 0, tr.n - 1)];
