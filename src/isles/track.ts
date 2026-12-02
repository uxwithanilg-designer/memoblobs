// Throttle Isles — the course. A stage's whole road is generated from its seed as a ribbon of nodes every 2 m: where
// the centre line is, which way it heads, how high it is, how wide, which of its five lanes have floor (holes and gaps
// are lanes with none) and what the surface is (planks, ice, mud, boost and bounce pads, tiles that crumble). Pieces
// are laid one after another — straights, sweeping curves, hills, ramps over gaps, step-downs, narrow beams, holey
// bridges, slaloms — tighter and further apart the harder the stage. Along it go the hazards (rolling barrels, sweeper
// bars, pistons, swinging hammers, moving platforms over gaps, fans, fire bars, spikes, lasers, falling rocks), the
// coins, stars, fuel cans and nitro, checkpoint flags and the gate at the end of every section. The game asks it
// "is there floor under (s, x)?" and it builds the voxel road one section at a time.
import * as THREE from "three";
import { Vox } from "./vox";
import { clamp, makeRng, mix, shade, type Rng } from "./util";
import type { Hazard, World } from "./worlds";
import type { StagePlan } from "./stages";

export const STEP = 2;          // metres between nodes
export const LANES = 5;
export const SURF = { plank: 0, ice: 1, boost: 2, bounce: 3, mud: 4, crumble: 5 } as const;

export interface HazardObj { kind: Hazard; s: number; x: number; y: number; a: number; b: number; ph: number; speed: number; alive: boolean; sec: number; s0: number }
export interface ItemObj { kind: "coin" | "star" | "fuel" | "nitro" | "shield" | "magnet" | "cannon"; s: number; x: number; y: number; taken: boolean; sec: number }
export interface GateObj { s: number; sec: number; end: boolean }
export interface IslandObj { s: number; x: number; dy: number; v: number; scale: number; ry: number }

export class Track {
  n = 0;
  px: Float32Array; py: Float32Array; pz: Float32Array; yaw: Float32Array; w: Float32Array; mask: Uint8Array; surf: Uint8Array; secOf: Uint16Array;
  /** when a crumbling tile falls (game time; 0 = standing) */
  fallT: Float32Array;
  hazards: HazardObj[] = []; items: ItemObj[] = []; gates: GateObj[] = []; islands: IslandObj[] = [];
  /** where each section starts and ends (metres) */
  secStart: number[] = []; secEnd: number[] = [];
  total = 0;
  constructor(readonly plan: StagePlan, readonly w0: World) {
    const total = plan.sections.reduce((a, s) => a + s.len, 0) + 120;
    const cap = Math.ceil(total / STEP) + 64;
    this.px = new Float32Array(cap); this.py = new Float32Array(cap); this.pz = new Float32Array(cap); this.yaw = new Float32Array(cap);
    this.w = new Float32Array(cap); this.mask = new Uint8Array(cap); this.surf = new Uint8Array(cap); this.secOf = new Uint16Array(cap); this.fallT = new Float32Array(cap);
    this.generate();
  }

  // ---------------------------------------------------------------- generation
  private generate() {
    const P = this.plan, r = makeRng(P.seed ^ 0x9e3779b9);
    let x = 0, y = 60, z = 0, yaw = 0, i = 0;
    const W0 = clamp(3.2 * P.widthK, 1.7, 3.4);
    const push = (w: number, mask = 31, surf: number = SURF.plank, dyaw = 0, dy = 0, sec = 0) => {
      yaw += dyaw; y += dy;
      this.px[i] = x; this.py[i] = y; this.pz[i] = z; this.yaw[i] = yaw; this.w[i] = w; this.mask[i] = mask; this.surf[i] = surf; this.secOf[i] = sec;
      x += Math.sin(yaw) * STEP; z += Math.cos(yaw) * STEP; i++;
    };
    // a calm run-up
    for (let k = 0; k < 20; k++) push(W0 + 0.6);
    P.sections.forEach((sec, si) => {
      this.secStart.push(i * STEP);
      const end = i * STEP + sec.len;
      const sr = makeRng(P.seed + si * 7717);
      const dens = sec.density;
      // a quiet stretch after every gate
      for (let k = 0; k < 18; k++) push(W0 + 0.4, 31, SURF.plank, 0, 0, si);
      // a calm warm-up on the first stages before anything gets in the way
      let lastHz = i * STEP + (P.n <= 3 && si === 0 ? 420 : P.n <= 10 && si === 0 ? 200 : 40);
      while (i * STEP < end - 50) {
        const roll = sr();
        const w = W0 * (0.85 + sr() * 0.3);
        const startS = i * STEP;
        // pick a piece: more jumps in trick sections, more hazards in ride sections
        const jumpW = sec.kind === "tricks" ? 0.34 : 0.16 + dens * 0.1;
        if (y < 42) { // the road has sunk low: a long climb back up between the islands
          const len = Math.round(22 + sr() * 14), ang = (sr() - 0.5) * 0.5;
          for (let k = 0; k < len; k++) push(w, 31, SURF.plank, ang / len, 0.42, si);
        } else if (y > 118 && roll < 0.5) { // too high: a long descent
          const len = Math.round(22 + sr() * 14);
          for (let k = 0; k < len; k++) push(w, 31, SURF.plank, 0, -0.42, si);
        } else if (roll < 0.16) { // sweeping curve
          const len = Math.round(20 + sr() * 25), ang = (sr() < 0.5 ? -1 : 1) * (0.25 + sr() * (0.5 + dens * 0.6));
          for (let k = 0; k < len; k++) push(w, 31, SURF.plank, ang / len, Math.sin((k / len) * Math.PI) * 0, si);
        } else if (roll < 0.16 + jumpW) { // ramp + gap + landing
          const rampN = 7, rise = 2 + sr() * 1.6;
          for (let k = 0; k < rampN; k++) push(w, 31, k >= rampN - 2 && sr() < 0.3 + dens * 0.4 ? SURF.boost : SURF.plank, 0, rise / rampN, si);
          const gap = Math.round(clamp((3 + dens * 4 + sr() * 3) * P.gapK, 3, 13));
          const drop = -(1 + sr() * 2.5);
          for (let k = 0; k < gap; k++) push(w, 0, SURF.plank, 0, drop / gap, si);
          for (let k = 0; k < 6; k++) push(w + 0.4, 31, SURF.plank, 0, -0.25, si);
          // a star or coins over the jump
          if (sec.kind === "stars" || sr() < 0.4) this.items.push({ kind: sec.kind === "stars" ? "star" : "coin", s: (i - gap / 2 - 6) * STEP, x: 0, y: y + 3.5, taken: false, sec: si });
        } else if (roll < 0.36 + jumpW) { // hill
          const len = Math.round(16 + sr() * 18), h = (sr() < 0.5 ? -1 : 1) * (2 + sr() * 5);
          for (let k = 0; k < len; k++) push(w, 31, SURF.plank, 0, (h * Math.PI / len) * Math.sin((k / len) * Math.PI * 2) * 0.5, si);
        } else if (roll < 0.46 + jumpW) { // narrow beam
          const len = Math.round(14 + sr() * (16 + dens * 20)), nw = clamp(w * (0.38 + (1 - dens) * 0.18), 0.85, 1.6);
          const ang = (sr() - 0.5) * 0.4;
          for (let k = 0; k < len; k++) push(nw, 31, SURF.plank, ang / len, 0, si);
        } else if (roll < 0.54 + jumpW) { // holey bridge: lanes missing in a pattern
          const len = Math.round(16 + sr() * 18);
          for (let k = 0; k < len; k++) {
            const row = Math.floor(k / 3);
            const m = row % 2 === 0 ? (sr() < 0.5 ? 0b11011 : 0b01110) : (sr() < 0.5 ? 0b10101 : 0b11100 >> (row % 3));
            push(w + 0.3, k % 3 === 2 ? 31 : m || 4, SURF.plank, 0, 0, si);
          }
        } else if (roll < 0.6 + jumpW) { // step-downs
          const steps = 3 + Math.floor(sr() * 3);
          for (let st = 0; st < steps; st++) { for (let k = 0; k < 4; k++) push(w, 31, SURF.plank, 0, 0, si); y -= 1.1; }
        } else if (roll < 0.68 + jumpW && sec.kind !== "collapse") { // a special surface strip
          const len = Math.round(10 + sr() * 14);
          const sf = this.plan.mods.includes("ice") || this.w0.track.slick > 0.3 ? SURF.ice : [SURF.ice, SURF.mud, SURF.boost, SURF.bounce][Math.floor(sr() * 4)];
          for (let k = 0; k < len; k++) push(w, 31, sf === SURF.bounce ? (k % 6 === 2 ? SURF.bounce : SURF.plank) : sf, 0, 0, si);
        } else { // straight
          const len = Math.round(12 + sr() * 22);
          const ang = (sr() - 0.5) * 0.25;
          for (let k = 0; k < len; k++) push(w, 31, sec.kind === "collapse" ? SURF.crumble : SURF.plank, ang / len, 0, si);
        }
        // hazards along what was just laid
        const span0 = startS, span1 = i * STEP;
        if (span1 - lastHz > 46 - dens * 22 && sec.hazards.length && sr() < 0.45 + dens * 0.45) {
          const kind = sec.hazards[Math.floor(sr() * sec.hazards.length)];
          const hs = (span0 + span1) / 2;
          const ni = Math.floor(hs / STEP);
          if (this.mask[ni] === 31 && kind !== "crumble" && kind !== "ice" && kind !== "mud") {
            this.hazards.push({ kind, s: hs, x: (sr() - 0.5) * this.w[ni], y: this.py[ni], a: this.w[ni], b: sr(), ph: sr() * 6, speed: 0.8 + dens * 0.9 + sr() * 0.4, alive: true, sec: si, s0: hs });
            lastHz = span1;
          }
        }
        // coins along straights; fuel and nitro now and then
        if (sr() < (sec.kind === "coins" ? 0.95 : 0.4)) {
          const n = 5 + Math.floor(sr() * 6), lx = (sr() - 0.5) * 1.6;
          for (let k = 0; k < n; k++) { const cs = span0 + 6 + k * 3.2; if (cs > span1) break; const ni = Math.floor(cs / STEP); if (!this.mask[ni]) continue; this.items.push({ kind: "coin", s: cs, x: lx * this.w[ni] * 0.5, y: this.py[ni] + 1.1, taken: false, sec: si }); }
        }
        if (sec.kind === "stars" && sr() < 0.55) { const cs = span0 + sr() * (span1 - span0), ni = Math.floor(cs / STEP); if (this.mask[ni]) this.items.push({ kind: "star", s: cs, x: (sr() < 0.5 ? -1 : 1) * this.w[ni] * 0.78, y: this.py[ni] + 1.3, taken: false, sec: si }); }
        if (sr() < (sec.kind === "fuel" ? 0.13 : 0.06)) { const cs = span1 - 4, ni = Math.floor(cs / STEP); if (this.mask[ni]) this.items.push({ kind: "fuel", s: cs, x: (sr() - 0.5) * this.w[ni], y: this.py[ni] + 1.0, taken: false, sec: si }); }
        if (sr() < 0.07) { const cs = span1 - 6, ni = Math.floor(cs / STEP); if (this.mask[ni]) this.items.push({ kind: sr() < 0.7 ? "nitro" : sr() < 0.5 ? "shield" : "magnet", s: cs, x: (sr() - 0.5) * this.w[ni], y: this.py[ni] + 1.0, taken: false, sec: si }); }
        // floating islands under and beside the road
        if (sr() < 0.5) this.islands.push({ s: (span0 + span1) / 2, x: (sr() < 0.5 ? -1 : 1) * (10 + sr() * 30), dy: -(8 + sr() * 22), v: Math.floor(sr() * 6), scale: 0.7 + sr() * 1.1, ry: sr() * 6.28 });
        // big islands further out, some of them above the road, for depth
        if (sr() < 0.32) this.islands.push({ s: (span0 + span1) / 2 + sr() * 30, x: (sr() < 0.5 ? -1 : 1) * (60 + sr() * 110), dy: -30 + sr() * 55, v: Math.floor(sr() * 6), scale: 2 + sr() * 2.4, ry: sr() * 6.28 });
      }
      // boss sections: three cannon pads; stars sections: top the stars up so the count is reachable
      if (sec.kind === "boss") for (let k = 0; k < 3; k++) { const cs = this.secStart[si] + 140 + (k + 0.5) * (end - this.secStart[si] - 200) / 3, ni = Math.floor(cs / STEP); this.mask[ni] = 31; this.items.push({ kind: "cannon", s: cs, x: 0, y: this.py[ni] + 0.15, taken: false, sec: si }); }
      if (sec.kind === "stars") {
        let have = this.items.filter((it) => it.sec === si && it.kind === "star").length;
        for (let tries = 0; have < Math.ceil(sec.count * 1.3) && tries < 400; tries++) { const cs = this.secStart[si] + 60 + sr() * (sec.len - 120), ni = Math.floor(cs / STEP); if (this.mask[ni] === 31) { this.items.push({ kind: "star", s: cs, x: (sr() - 0.5) * this.w[ni] * 1.5, y: this.py[ni] + 1.3, taken: false, sec: si }); have++; } }
      }
      if (sec.kind === "fuel") { /* fuel sections get the cans placed above; the drain is faster */ }
      // finish the section level for its gate
      while (i * STEP < end) push(W0 + 0.6, 31, SURF.plank, 0, 0, si);
      // checkpoint flags inside the section and the gate at its end
      for (let cs = this.secStart[si] + 430; cs < end - 150; cs += 430) this.gates.push({ s: cs, sec: si, end: false });
      this.gates.push({ s: end - 4, sec: si, end: true });
      this.secEnd.push(end);
    });
    for (let k = 0; k < 40; k++) push(W0 + 1, 31, SURF.plank, 0, 0, P.sections.length - 1);
    this.n = i; this.total = (i - 1) * STEP;
    // keep the islands clear of the road
    this.islands = this.islands.filter((o) => Math.abs(o.x) > 8).sort((a, b) => a.s - b.s);
    this.items.sort((a, b) => a.s - b.s);
    this.hazards.sort((a, b) => a.s - b.s);
    void r;
  }

  // ---------------------------------------------------------------- queries
  /** world position of track-frame (s, x) at height y → out; returns the heading */
  at(s: number, x: number, y: number, out: THREE.Vector3) {
    const f = clamp(s / STEP, 0, this.n - 1.001), i = Math.floor(f), t = f - i;
    const yw = this.yaw[i] + (this.yaw[i + 1] - this.yaw[i]) * t;
    const cx = this.px[i] + (this.px[i + 1] - this.px[i]) * t, cz = this.pz[i] + (this.pz[i + 1] - this.pz[i]) * t;
    out.set(cx - Math.cos(yw) * x, y, cz + Math.sin(yw) * x);
    return yw;
  }
  heading(s: number) { const f = clamp(s / STEP, 0, this.n - 1.001), i = Math.floor(f), t = f - i; return this.yaw[i] + (this.yaw[i + 1] - this.yaw[i]) * t; }
  heightAt(s: number) { const f = clamp(s / STEP, 0, this.n - 1.001), i = Math.floor(f), t = f - i; return this.py[i] + (this.py[i + 1] - this.py[i]) * t; }
  widthAt(s: number) { const i = clamp(Math.floor(s / STEP), 0, this.n - 1); return this.w[i]; }
  surfAt(s: number) { const i = clamp(Math.floor(s / STEP), 0, this.n - 1); return this.surf[i]; }
  /** the floor height under (s, x), or NaN where there's none (a gap, a hole, off the edge, a fallen tile) */
  floor(s: number, x: number, now: number) {
    const f = s / STEP; if (f < 0 || f >= this.n - 1) return NaN;
    const i = Math.floor(f), t = f - i;
    const w = this.w[i];
    if (Math.abs(x) > w + 0.15) return NaN;
    const lane = clamp(Math.floor(((x + w) / (2 * w)) * LANES), 0, LANES - 1);
    if (!(this.mask[i] & (1 << lane))) return NaN;
    if (this.fallT[i] > 0 && now > this.fallT[i]) return NaN;
    return this.py[i] + (this.py[i + 1] - this.py[i]) * t;
  }
  /** mark tiles to fall a moment after the bike passes (crumble strips), or from `s0` up to `s1` (a collapse) */
  crumble(s0: number, s1: number, at: number) {
    for (let i = Math.max(0, Math.floor(s0 / STEP)); i <= Math.min(this.n - 1, Math.floor(s1 / STEP)); i++) if (!this.fallT[i]) this.fallT[i] = at;
  }
  resetSection(sec: number) {
    for (let i = 0; i < this.n; i++) if (this.secOf[i] === sec || (this.surf[i] === SURF.crumble && this.secOf[i] >= sec)) this.fallT[i] = 0;
    for (const it of this.items) if (it.sec === sec) it.taken = false;
    for (const h of this.hazards) if (h.sec === sec) { h.s = h.s0; h.alive = true; }
  }

  // ---------------------------------------------------------------- the voxel road for one section
  buildSection(sec: number, mats: { lit: THREE.Material; glow: THREE.Material }, night: boolean): THREE.Group {
    const W = this.w0, T = W.track, v = new Vox(), g = new Vox(), r: Rng = makeRng(this.plan.seed + sec * 131);
    const i0 = Math.max(0, Math.floor((sec === 0 ? 0 : this.secStart[sec]) / STEP) - 1), i1 = Math.min(this.n - 2, Math.floor((sec === this.plan.sections.length - 1 ? this.total : this.secEnd[sec]) / STEP) + 1);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    const cols = [T.a, T.b, T.c];
    for (let i = i0; i < i1; i++) {
      if (!this.mask[i]) { continue; }
      const dx = this.px[i + 1] - this.px[i], dz = this.pz[i + 1] - this.pz[i], dy = this.py[i + 1] - this.py[i];
      const len = Math.hypot(dx, dz) + 0.06, pitch = -Math.atan2(dy, len);
      e.set(pitch, this.yaw[i], 0, "YXZ"); q.setFromEuler(e); p.set(this.px[i], this.py[i], this.pz[i]);
      m.compose(p, q, one); v.m = m; g.m = m;
      const w = this.w[i], sf = this.surf[i], lw = (2 * w) / LANES;
      const plank = sf === SURF.ice ? mix(cols[i % 3], "#CDEFFF", 0.65) : sf === SURF.mud ? mix(cols[i % 3], "#5A3E22", 0.7) : sf === SURF.crumble ? shade(cols[i % 3], -0.18) : cols[i % 3];
      // lanes with floor, merged into runs
      let lane = 0;
      while (lane < LANES) {
        if (!(this.mask[i] & (1 << lane))) { lane++; continue; }
        let end = lane; while (end + 1 < LANES && (this.mask[i] & (1 << (end + 1)))) end++;
        const xa = -w + lane * lw, xb = -w + (end + 1) * lw;
        v.box(-xb, -0.7, 0, -xa, 0, len, shade(plank, (r() - 0.5) * 0.08), { ao: 0.25, top: shade(plank, 0.06 + (r() - 0.5) * 0.06) });
        // the plank seam
        v.box(-xb + 0.02, -0.02, len - 0.12, -xa - 0.02, 0.005, len - 0.04, shade(plank, -0.25), { ao: 0 });
        lane = end + 1;
      }
      if (this.mask[i] === 31) {
        // curbs on the edges and glowing lane marks on some
        v.box(w - 0.02, 0, 0, w + 0.16, 0.16, len, T.edge, { ao: 0.1 }); v.box(-w - 0.16, 0, 0, -w + 0.02, 0.16, len, T.edge, { ao: 0.1 });
        if (i % 4 === 0) g.box(-0.08, 0.005, 0.2, 0.08, 0.02, 1.0, T.mark, { ao: 0 });
        if (sf === SURF.boost) { g.box(-w * 0.6, 0.01, 0.3, w * 0.6, 0.03, 0.6, "#FFD23F", { ao: 0 }); g.box(-w * 0.4, 0.01, 0.9, w * 0.4, 0.03, 1.2, "#FF8A2A", { ao: 0 }); }
        if (sf === SURF.bounce) { g.box(-w * 0.7, 0, 0.2, w * 0.7, 0.12, 1.8, "#3AF0FF", { ao: 0 }); v.box(-w * 0.75, -0.02, 0.1, w * 0.75, 0.06, 1.9, "#2A2A30"); }
        if (sf === SURF.crumble && i % 2) v.box(-w * 0.3, -0.01, 0.4, w * 0.2, 0.01, 0.5, shade(plank, -0.4), { ao: 0 });
        // supports down to nowhere, every 24 m
        if (i % 12 === 0) {
          const H = 6 + (i % 5) * 2.4;
          for (let k = 0; k < 4; k++) { const s2 = 0.55 - k * 0.1; v.box(-s2, -0.7 - (k + 1) * H / 4, len / 2 - s2, s2, -0.7 - k * H / 4, len / 2 + s2, k % 2 ? W.island.rock : W.island.rock2, { ao: 0.15 }); }
        }
        // lamps along the road at night
        if (night && i % 16 === 8) { v.box(w + 0.2, 0, 0.4, w + 0.4, 2.6, 0.6, "#3A3A44"); g.box(w - 0.1, 2.5, 0.3, w + 0.45, 2.75, 0.7, "#FFE8A8"); }
      }
    }
    v.m = null; g.m = null;
    // checkpoint flags and gates
    for (const gt of this.gates) {
      if (gt.sec !== sec) continue;
      const yw = this.at(gt.s, 0, 0, p), y = this.heightAt(gt.s), w = this.widthAt(gt.s) + 0.4;
      e.set(0, yw, 0); q.setFromEuler(e); p.y = y; m.compose(p, q, one); v.m = m; g.m = m;
      if (gt.end) {
        for (const sx of [-1, 1]) { v.box(sx * w - 0.4, 0, -0.4, sx * w + 0.4, 6.2, 0.4, W.track.edge, { ao: 0.15 }); v.box(sx * w - 0.55, 0, -0.55, sx * w + 0.55, 0.6, 0.55, shade(W.track.edge, -0.2)); }
        v.box(-w - 0.5, 6.2, -0.5, w + 0.5, 7.4, 0.5, W.track.edge);
        for (let k = 0; k < 10; k++) g.box(-w + (k + 0.5) * (2 * w / 10) - 0.18, 6.4, 0.5, -w + (k + 0.5) * (2 * w / 10) + 0.18, 7.2, 0.56, k % 2 ? W.accent : "#FFFFFF");
        g.box(-w + 0.1, 0.02, -0.3, w - 0.1, 0.05, 0.3, "#FFFFFF");
      } else {
        for (const sx of [-1, 1]) { v.box(sx * (w + 0.3) - 0.08, 0, -0.08, sx * (w + 0.3) + 0.08, 4.9, 0.08, "#8A8A96"); g.box(sx * (w + 0.3) + (sx > 0 ? -1.3 : 0.1), 4.0, -0.03, sx * (w + 0.3) + (sx > 0 ? -0.1 : 1.3), 4.8, 0.03, "#FF3A3A"); }
      }
      v.m = null; g.m = null;
    }
    const grp = new THREE.Group();
    const lit = new THREE.Mesh(v.geometry(), mats.lit); lit.castShadow = false; lit.receiveShadow = true; lit.frustumCulled = false;
    const glow = new THREE.Mesh(g.empty ? new THREE.BufferGeometry() : g.geometry(), mats.glow); glow.frustumCulled = false;
    grp.add(lit, glow);
    return grp;
  }
}
