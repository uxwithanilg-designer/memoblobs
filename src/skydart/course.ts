// Skydart — a stage's course, built from its seed. The flight path winds, dips into dives and rises over crests
// through the world's land (a valley, a canyon, a cave with a ceiling, a sea, a city), getting narrower and twistier
// as the stages climb. Along it come "sets" of obstacles every 50–110 m: rock pillars and trees with one clear lane,
// walls with a hole to thread, beams to dive under or hop over, windmills turning, sliding blocks, falling rocks,
// geysers and lava jets, lightning, flocks of birds, balloons and drones. A safe line runs through every set (each
// set is placed round it, and it never moves faster than a plane can follow), so every course can be flown clean; the
// autopilot, the rivals and the wind streams use it too. Glints trail along it (and hide near the obstacles), clocks
// add time, gust orbs fill the boost, rings and slalom gates mark the way, and a few hearts float in the harder parts.
import { Rng, clamp, lerp, smooth } from "./core";
import type { StageDef } from "./stages";
import { WORLDS, type Terrain } from "./worlds";

/** path sample spacing (m) */
export const DS = 2;

export type ObsKind = "col" | "bar" | "wall" | "spin" | "slide" | "drop" | "burst" | "bolt" | "birds" | "float";
export interface Obs {
  id: number; k: ObsKind; s: number; u: number; h: number;
  /** radius (col / bar / float / bird), or the hole's radius (wall) */
  r: number;
  /** col: its vertical extent */
  h0: number; h1: number;
  /** spin: blade length, blade count, turn speed, phase; slide: half travel and period; burst: period; birds: speed */
  R: number; n: number; w: number; ph: number;
  /** what it looks like: a pillar, a stalactite, a geyser... */
  skin: string;
  /** a falling rock's trigger time (set while flying), a bolt's strike time */
  at: number;
}
export type PickKind = "glint" | "clock" | "gust" | "heart";
export interface Pick { id: number; k: PickKind; s: number; u: number; h: number; got: boolean }
export interface Ring { id: number; s: number; u: number; h: number; r: number; got: boolean; miss: boolean }
export interface Gate { id: number; s: number; u: number; h: number; w: number; got: boolean; miss: boolean }
export interface Wind { s0: number; s1: number; r: number }
export interface Draft { s: number; u: number; h0: number; h1: number; r: number }

export interface Course {
  len: number; finish: number; n: number;
  terrain: Terrain;
  x: Float32Array; y: Float32Array; z: Float32Array; yaw: Float32Array;
  /** half width, floor depth below the path, ceiling height above it */
  W: Float32Array; F: Float32Array; C: Float32Array;
  /** the safe line (lateral, height) at every sample */
  su: Float32Array; sh: Float32Array;
  obs: Obs[]; picks: Pick[]; rings: Ring[]; gates: Gate[]; winds: Wind[]; drafts: Draft[];
  /** the clock (s) for timed stages, 0 otherwise */
  time: number;
  glints: number;
}

const TERRAIN_W: Record<Terrain, [number, number]> = { valley: [22, 30], canyon: [14, 21], cave: [12, 16], sea: [19, 27], city: [13, 19] };
const TERRAIN_F: Record<Terrain, number> = { valley: 10, canyon: 10, cave: 8, sea: 9, city: 12 };

type Pat = "cols" | "wall" | "bars" | "teeth" | "spin" | "slide" | "drop" | "burst" | "bolt" | "birds" | "float";

export function buildCourse(def: StageDef, assist = 0): Course {
  const r = new Rng(def.seed);
  const W0 = WORLDS[def.w2];
  const terrain = W0.terrain;
  const dk = Math.min(1, def.d) * (1 - assist * 0.35), over = Math.max(0, def.d - 1) * (1 - assist);
  const len = def.len;
  const finish = len - 30;
  const N = Math.ceil((len + 260) / DS) + 2;
  const x = new Float32Array(N), y = new Float32Array(N), z = new Float32Array(N), yaw = new Float32Array(N);
  const W = new Float32Array(N), F = new Float32Array(N), C = new Float32Array(N);
  // ---- the path: segments of turns, dives and climbs
  const [wLo, wHi] = TERRAIN_W[terrain];
  const narrow = 1.08 - dk * 0.24 - over * 0.08;
  let px = 0, py = 80, pz = 0, ps = 0, k = 0, kT = 0, sl = -0.04, slT = -0.04, wd = (wLo + wHi) / 2, wdT = wd, ce = terrain === "cave" ? 11 : 14, ceT = ce;
  let segLeft = 0;
  const mir = def.mirror ? -1 : 1;
  for (let i = 0; i < N; i++) {
    const s = i * DS;
    if (segLeft <= 0) {
      segLeft = r.range(110, 300);
      const calm = s < 140 || s > finish - 60;
      kT = calm ? 0 : r.range(-1, 1) * (0.0025 + dk * 0.0045) * mir;
      const roll = r.next();
      slT = calm ? -0.03 : roll < 0.22 ? r.range(-0.2, -0.12) : roll < 0.38 ? r.range(0.03, 0.07) : r.range(-0.07, -0.02);
      wdT = lerp(wLo, wHi, r.next()) * narrow;
      ceT = terrain === "cave" ? r.range(9.5, 12.5) - dk * 1.2 : 14;
    }
    segLeft -= DS;
    k += (kT - k) * 0.03; sl += (slT - sl) * 0.025; wd += (wdT - wd) * 0.02; ce += (ceT - ce) * 0.03;
    x[i] = px; y[i] = py; z[i] = pz; yaw[i] = ps;
    W[i] = wd; F[i] = TERRAIN_F[terrain]; C[i] = ce;
    ps += k * DS; px += Math.sin(ps) * DS; pz += Math.cos(ps) * DS; py += sl * DS;
  }
  const at = (s: number) => clamp(Math.round(s / DS), 0, N - 1);
  // ---- sets along the safe line
  const obs: Obs[] = [], picks: Pick[] = [], rings: Ring[] = [], gates: Gate[] = [], winds: Wind[] = [], drafts: Draft[] = [];
  let id = 1;
  const O = (o: Partial<Obs> & { k: ObsKind; s: number; u: number; h: number }): Obs => {
    const ob: Obs = { id: id++, r: 1.5, h0: -40, h1: 40, R: 0, n: 0, w: 0, ph: 0, skin: "", at: -1, ...o };
    obs.push(ob); return ob;
  };
  const P = (kk: PickKind, s: number, u: number, h: number) => { picks.push({ id: id++, k: kk, s, u, h, got: false }); };
  const pts: { s: number; u: number; h: number }[] = [{ s: 0, u: 0, h: 0 }];
  const cl = lerp(5.2, 3.5, dk) - over * 0.3 + assist * 0.8;
  const pats: [Pat, number][] = (() => {
    const hz = W0.haz;
    const base: [Pat, number][] = [["cols", 3], ["wall", 1.6 + dk], ["bars", 1.4], ["spin", 0.9], ["slide", 0.5 + dk * 0.8]];
    if (terrain === "cave") base.push(["teeth", 2]);
    if (hz.includes("rocks")) base.push(["drop", 0.6 + dk * 0.8]);
    if (hz.includes("geyser") || hz.includes("lava") || hz.includes("spores")) base.push(["burst", 0.7 + dk * 0.8]);
    if (hz.includes("lightning")) base.push(["bolt", 0.6 + dk * 0.6]);
    if (hz.includes("birds")) base.push(["birds", 0.7]);
    if (hz.includes("balloons") || hz.includes("drones")) base.push(["float", 0.9]);
    if (def.type === "needle") { for (const b of base) if (b[0] === "wall" || b[0] === "teeth" || b[0] === "bars") b[1] *= 2.2; base.push(["wall", 2]); }
    return base;
  })();
  const pickPat = (): Pat => { let t = 0; for (const p of pats) t += p[1]; let x2 = r.next() * t; for (const p of pats) { x2 -= p[1]; if (x2 <= 0) return p[0]; } return "cols"; };
  const sparse = def.type === "boss" ? 0.55 : def.type === "race" || def.type === "storm" ? 0.82 : def.type === "needle" ? 1.25 : 1;
  // the countdown ends near s = 160: a few seconds of open sky after "FLY!" before the first obstacles
  const start = 160 + def.v0 * (4.2 + assist * 1.5);
  let s = start, su = 0, sh = 0, lastWind = -400, lastClock = 0, lastGust = 0;
  const ringEvery = def.type === "rings" ? (finish - start - 90) / def.total : 0;
  let nextRing = def.type === "rings" ? start + 50 : 1e9;
  const gateEvery = lerp(120, 95, dk);
  let nextGate = def.type === "slalom" ? start + 60 : 1e9;
  while (s < finish - 90) {
    const i = at(s), w = W[i] - 2.5, fl = -F[i] + 2.6, ceil = C[i] - 2.6;
    const gap = (lerp(115, 70, dk) - over * 8) / sparse * r.range(0.88, 1.15) + assist * 18;
    // the next safe point: within easy reach of the last one (the line never turns harder than ~0.35 rad)
    const du = Math.min(w * 1.6, gap * (0.2 + dk * 0.04)), dh = gap * 0.15;
    const nu = clamp(su + r.range(-1, 1) * du, -w, w);
    // prefer the middle heights; dives are free, climbs cost speed
    const nh = clamp(sh + r.range(-1, 0.7) * dh + (2 - sh) * 0.15, fl, Math.min(ceil, 10));
    su = nu; sh = nh;
    pts.push({ s, u: su, h: sh });
    const isRing = s >= nextRing && rings.length < def.total;
    const isGate = s >= nextGate;
    if (isRing) { rings.push({ id: id++, s, u: su, h: sh, r: lerp(3.6, 2.6, dk) - over * 0.2 + assist * 0.5, got: false, miss: false }); nextRing += ringEvery; }
    if (isGate) { gates.push({ id: id++, s, u: su, h: sh, w: lerp(5, 3.2, dk) - over * 0.3 + assist * 0.6, got: false, miss: false }); nextGate += gateEvery; }
    // the obstacle set (rings and gates get a lighter one next to them)
    const pat = isRing || isGate ? (r.chance(0.5) ? "cols" : "float") : pickPat();
    placeSet(pat, s, su, sh, w, fl, ceil, i);
    // glints between sets: a trail along the line, now and then a daring cluster near the obstacle
    if (r.chance(def.type === "glints" ? 0.95 : 0.7)) {
      const n = def.type === "glints" ? r.int(6, 9) : r.int(4, 7);
      const s0 = s - gap * r.range(0.35, 0.6);
      for (let j = 0; j < n; j++) { const ss = s0 + j * 3.2, a = (ss - pts[pts.length - 2].s) / Math.max(1, s - pts[pts.length - 2].s), kk = smooth(clamp(a, 0, 1)); P("glint", ss, lerp(pts[pts.length - 2].u, su, kk), lerp(pts[pts.length - 2].h, sh, kk)); }
    }
    if (r.chance(def.type === "glints" ? 0.5 : 0.25)) { const ang = r.range(0, 6.28); for (let j = 0; j < 3; j++) P("glint", s + 1.5 + j * 2.5, su + Math.cos(ang) * (cl - 1.1), sh + Math.sin(ang) * (cl - 1.1)); }
    // clocks, gusts, hearts on the line
    if (def.timed && s - lastClock > lerp(330, 470, dk)) { P("clock", s + gap * 0.5, (su + clamp(su + r.range(-4, 4), -w, w)) / 2, sh); lastClock = s; }
    if (s - lastGust > lerp(260, 380, dk)) { P("gust", s + gap * 0.45, su, sh + r.range(-1, 1)); lastGust = s; }
    if (r.chance(lerp(0.05, 0.022, dk) + assist * 0.04) && s > 400) P("heart", s + gap * 0.5, su, sh);
    // a wind stream along the line every few sets
    if (s - lastWind > lerp(380, 520, dk) / (def.type === "race" || def.type === "storm" ? 1.4 : 1) && r.chance(0.55)) {
      winds.push({ s0: s + 6, s1: Math.min(finish - 40, s + r.range(110, 220)), r: lerp(4.2, 3.4, dk) });
      lastWind = s;
    }
    s += gap;
  }
  pts.push({ s: finish + 200, u: 0, h: 0 });
  // ---- the safe line at every sample
  const sU = new Float32Array(N), sH = new Float32Array(N);
  let pi = 0;
  for (let i = 0; i < N; i++) {
    const ss = i * DS;
    while (pi < pts.length - 2 && pts[pi + 1].s < ss) pi++;
    const a = pts[pi], b = pts[pi + 1];
    const kk = smooth(clamp((ss - a.s) / Math.max(1, b.s - a.s), 0, 1));
    sU[i] = lerp(a.u, b.u, kk); sH[i] = lerp(a.h, b.h, kk);
  }
  // updrafts where the line climbs a lot
  for (let j = 1; j < pts.length - 1; j++) if (pts[j + 1].h - pts[j].h > 4 && r.chance(0.6)) {
    const ss = (pts[j].s + pts[j + 1].s) / 2, ii = at(ss);
    drafts.push({ s: ss, u: sU[ii], h0: -F[ii], h1: C[ii], r: 4.5 });
  }
  const glints = picks.filter((p) => p.k === "glint").length;
  const clocks = picks.filter((p) => p.k === "clock").length;
  const time = def.timed ? Math.round(finish / def.v0 * (1.16 - 0.24 * dk - 0.08 * over + assist * 0.18) - clocks * 0.4) : 0;
  return { len, finish, n: N, terrain, x, y, z, yaw, W, F, C, su: sU, sh: sH, obs, picks, rings, gates, winds, drafts, time, glints };

  // ---------------------------------------------------------------- a set of obstacles round the safe point
  function placeSet(pat: Pat, s0: number, u: number, h: number, w: number, fl: number, ceil: number, i: number) {
    const top = C[i] + 10, bot = -F[i] - 2;
    const col = W0.col;
    const keep = (uu: number, hh: number, rr: number) => Math.hypot(uu - u, hh - h) > cl + rr;
    switch (pat) {
      case "cols": {
        const n = 2 + Math.floor(dk * 3 + r.next() * 2);
        let placed = 0;
        for (let t = 0; t < n * 6 && placed < n; t++) {
          const rr = r.range(1.3, 2.4), uu = r.range(-W[i] + 1, W[i] - 1), ds = r.range(-6, 6);
          if (Math.abs(uu - u) < cl + rr) continue;
          O({ k: "col", s: s0 + ds, u: uu, h: 0, r: rr, h0: bot, h1: top, skin: col }); placed++;
        }
        break;
      }
      case "teeth": {
        // stalactites from the ceiling and stalagmites from the floor, a gap at the safe height
        const n = 3 + Math.floor(dk * 3);
        for (let j = 0; j < n; j++) {
          const uu = -W[i] + 2 + (j + r.range(0.2, 0.8)) * ((W[i] * 2 - 4) / n), rr = r.range(1.2, 2);
          const ds = r.range(-4, 4);
          if (Math.abs(uu - u) < cl + rr) { O({ k: "col", s: s0 + ds, u: uu, h: 0, r: rr, h0: h + cl + 0.4, h1: top, skin: "stalactite" }); O({ k: "col", s: s0 + ds, u: uu, h: 0, r: rr, h0: bot, h1: h - cl - 0.4, skin: "stalagmite" }); }
          else O({ k: "col", s: s0 + ds, u: uu, h: 0, r: rr, h0: r.chance(0.5) ? bot : h - 1, h1: r.chance(0.5) ? top : h + 1, skin: r.chance(0.5) ? "stalactite" : "stalagmite" });
        }
        break;
      }
      case "wall": {
        const hr = lerp(4.8, 2.9, dk) - over * 0.3 + assist * 0.7;
        O({ k: "wall", s: s0, u, h, r: hr, skin: col });
        break;
      }
      case "bars": {
        const rr = 1.0;
        const two = dk > 0.25 && r.chance(0.5);
        const above = h + cl + rr, below = h - cl - rr;
        if (two || (above < C[i] - 1 && below > -F[i] + 1 && r.chance(0.5))) {
          if (above < C[i] + 2) O({ k: "bar", s: s0, u: 0, h: above, r: rr, skin: W0.bar });
          if (below > -F[i] - 1) O({ k: "bar", s: s0, u: 0, h: below, r: rr, skin: W0.bar });
        } else if (above < C[i] - 0.5) O({ k: "bar", s: s0, u: 0, h: above, r: rr, skin: W0.bar });
        else O({ k: "bar", s: s0, u: 0, h: below, r: rr, skin: W0.bar });
        break;
      }
      case "spin": {
        const R = r.range(5, 7.5) + dk * 1.5;
        // the hub off to one side so the line stays clear of the blades
        const side = u > 0 ? -1 : 1;
        const cu = clamp(u + side * (R + cl + 0.6), -W[i] - 2, W[i] + 2), ch = clamp(h + r.range(-2, 2), -F[i] + 2, C[i] + 1);
        if (Math.hypot(cu - u, ch - h) > R + cl) O({ k: "spin", s: s0, u: cu, h: ch, r: 0.7, R, n: r.pick([3, 4]), w: r.range(0.8, 1.6) * (1 + dk * 0.6) * (r.chance(0.5) ? 1 : -1), ph: r.range(0, 6.28), skin: W0.spin });
        else placeSet("cols", s0, u, h, w, fl, ceil, i);
        break;
      }
      case "slide": {
        const rr = 1.7;
        const lo = -W[i] + 1, hi = W[i] - 1;
        const L1: [number, number] = [lo, u - cl - rr], R1: [number, number] = [u + cl + rr, hi];
        for (const [a, b] of [L1, R1]) if (b - a > 4) {
          const mid = (a + b) / 2, amp = (b - a) / 2;
          O({ k: "slide", s: s0 + r.range(-3, 3), u: mid, h: 0, r: rr, h0: bot, h1: top, R: amp, w: r.range(0.25, 0.45) * (1 + dk * 0.5), ph: r.range(0, 6.28), skin: col });
        }
        break;
      }
      case "drop": {
        const n = 1 + Math.floor(dk * 2.5 + r.next());
        for (let j = 0; j < n; j++) {
          const uu = r.range(-W[i] + 2, W[i] - 2);
          if (Math.abs(uu - u) < cl + 2.2) continue;
          O({ k: "drop", s: s0 + r.range(-8, 8), u: uu, h: top, r: r.range(1.6, 2.4), skin: "rock" });
        }
        break;
      }
      case "burst": {
        const n = 2 + Math.floor(dk * 2);
        for (let j = 0; j < n; j++) {
          const uu = r.range(-W[i] + 2, W[i] - 2);
          if (Math.abs(uu - u) < cl + 2) continue;
          O({ k: "burst", s: s0 + r.range(-6, 6), u: uu, h: 0, r: 1.8, h0: -F[i], h1: C[i] + 6, w: r.range(2.2, 3), ph: r.range(0, 3), skin: W0.haz.includes("lava") ? "lava" : W0.haz.includes("spores") ? "spores" : "geyser" });
        }
        break;
      }
      case "bolt": {
        const n = 1 + Math.floor(dk * 1.6 + r.next());
        for (let j = 0; j < n; j++) {
          const uu = r.range(-W[i] + 2, W[i] - 2);
          if (Math.abs(uu - u) < cl + 2.4) continue;
          O({ k: "bolt", s: s0 + r.range(-4, 4), u: uu, h: 0, r: 1.6, h0: -F[i], h1: C[i] + 30, skin: "bolt" });
        }
        break;
      }
      case "birds": {
        const n = 4 + Math.floor(dk * 4);
        const hh = h + (r.chance(0.5) ? 1 : -1) * (cl + 1.2);
        const hb = clamp(hh, -F[i] + 1, C[i] - 1);
        if (Math.abs(hb - h) < cl + 0.6) { placeSet("cols", s0, u, h, w, fl, ceil, i); break; }
        const dir = r.chance(0.5) ? 1 : -1, sp = r.range(5, 9) * (1 + dk * 0.4);
        for (let j = 0; j < n; j++) O({ k: "birds", s: s0 + r.range(-5, 5), u: r.range(-W[i], W[i]), h: hb + r.range(-0.8, 0.8), r: 0.8, w: sp * dir, R: W[i] + 4, ph: r.range(0, 6.28), skin: "bird" });
        break;
      }
      case "float": {
        const n = 3 + Math.floor(dk * 4);
        let placed = 0;
        for (let t = 0; t < n * 6 && placed < n; t++) {
          const rr = r.range(1.4, 2.2), uu = r.range(-W[i] + 1, W[i] - 1), hh = r.range(-F[i] + 2, C[i] - 1), bob = r.range(0.6, 1.4);
          if (!keep(uu, hh, rr + bob + 0.4)) continue;
          O({ k: "float", s: s0 + r.range(-8, 8), u: uu, h: hh, r: rr, R: bob, w: r.range(0.6, 1.4), ph: r.range(0, 6.28), skin: W0.haz.includes("drones") ? "drone" : "balloon" });
          placed++;
        }
        break;
      }
    }
  }
}

/** a point of the course in the world: (s along the path, u to the right, h up) */
export function courseAt(c: Course, s: number, u: number, h: number, out: { x: number; y: number; z: number }) {
  const f = clamp(s / DS, 0, c.n - 1.001), i = Math.floor(f), t = f - i;
  const yw = c.yaw[i] + (c.yaw[i + 1] - c.yaw[i]) * t;
  const px = c.x[i] + (c.x[i + 1] - c.x[i]) * t, py = c.y[i] + (c.y[i + 1] - c.y[i]) * t, pz = c.z[i] + (c.z[i + 1] - c.z[i]) * t;
  out.x = px - Math.cos(yw) * u; out.y = py + h; out.z = pz + Math.sin(yw) * u;
  return out;
}
/** sample a course array at s (linear) */
export function sampleAt(a: Float32Array, s: number) {
  const f = clamp(s / DS, 0, a.length - 1.001), i = Math.floor(f), t = f - i;
  return a[i] + (a[i + 1] - a[i]) * t;
}
