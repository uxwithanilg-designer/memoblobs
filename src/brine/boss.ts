// Brinefire Corsairs' sea bosses, one at the end of every voyage. The Kraken surfaces and sends its tentacles up
// round your ship (a red ring warns where) and spits ink; the Sea Serpent and the Leviathan swim circles round you,
// dive and burst up beneath you, spitting acid or breathing frost; the Volcano Turtle lobs lava from the volcano on its
// shell and sends shock waves across the sea; the Ghost Galleon fades out and reappears on your other side with its
// broadsides; the Flagship pounds you with broadsides and mortars and calls its fleet. Every boss gets wilder at two
// thirds and one third of its health.
import * as THREE from "three";
import type { Game } from "./game";
import { Batch } from "./batch";
import { shipMat } from "./mat";
import { krakenHead, leviHead, leviSeg, leviTail, serpentHead, serpentSeg, tentacleSeg, turtleModel } from "./models";
import { BOSS, type BossKind } from "./seas";
import type { Ball } from "./shots";
import { FOE_SIDE } from "./fleet";
import { angDiff, clamp } from "./rng";

interface Tentacle { on: boolean; x: number; z: number; t: number; st: number; yaw: number; hit: boolean }
const NT = 8, TSEG = 10, NS = 16, TRAIL = 220;
const OUT = { x: 0, z: 0 }, cA = new THREE.Color(), cB = new THREE.Color(), cT = new THREE.Color(), cS = new THREE.Color(), cS2 = new THREE.Color(), cC = new THREE.Color();
const SKIN: Record<BossKind, [string, string]> = { kraken: ["#b8344a", "#f2a6a0"], serpent: ["#1e8a6a", "#e8d87a"], leviathan: ["#2a4a8a", "#c8e8ff"], turtle: ["#4a5a3a", "#c8a86a"], ghostship: ["#1a2a28", "#5affb0"], flagship: ["#3a1a1a", "#ffd23a"] };

export class Boss {
  on = false; kind: BossKind = "kraken"; name = ""; x = 0; y = 0; z = 0; yaw = 0; hp = 1; max = 1; r = 8; h = 8; phase = 0; t = 0; flash = 0;
  /** where the next strike lands (the bot steers clear of it) */
  ringX = 0; ringZ = 0; ringR = 0;
  ghost = 0; private fade = 0; private atkT = 3; private atk2 = 6; private diveT = 0; private dive = 0; private diveX = 0; private diveZ = 0; private orbit = 1; private speed = 9;
  private tent: Tentacle[] = []; private trail = new Float32Array(TRAIL * 3); private trailN = 0; private trailHead = 0; private trailAcc = 0;
  private segX = new Float32Array(NS); private segY = new Float32Array(NS); private segZ = new Float32Array(NS); private segYaw = new Float32Array(NS);
  private mat = shipMat("brine-boss"); private parts = new Map<string, Batch>(); private reloadL = 3; private reloadR = 4; private recoilL = 0; private recoilR = 0;
  constructor(private g: Game, private parent: THREE.Object3D) {
    for (let i = 0; i < NT; i++) this.tent.push({ on: false, x: 0, z: 0, t: 0, st: 0, yaw: 0, hit: false });
  }
  private part(key: string, make: () => THREE.BufferGeometry, cap: number) { let b = this.parts.get(key); if (!b) { b = new Batch(make(), this.mat, cap, this.parent, true); this.parts.set(key, b); } return b; }
  clear() { this.on = false; this.ringR = 0; for (const t of this.tent) t.on = false; for (const b of this.parts.values()) { b.begin(); b.end(); } }
  spawn(kind: BossKind, name: string, x: number, z: number, diff: number, remix: boolean, hull?: string, trim?: string) {
    const B = BOSS[kind];
    this.on = true; this.kind = kind; this.name = name; this.x = x; this.z = z; this.y = 0; this.yaw = Math.atan2(this.g.me.x - x, this.g.me.z - z);
    this.max = B.hp * 1.6 * (1 + diff * 0.32) * (remix ? 1.25 : 1); this.hp = this.max; this.r = B.r; this.phase = 0; this.t = 0; this.flash = 0; this.ringR = 0;
    this.h = kind === "kraken" ? 9 : kind === "turtle" ? 10 : kind === "leviathan" ? 7 : kind === "serpent" ? 5 : 14;
    this.ghost = kind === "ghostship" ? 0.65 : 0; this.fade = 0; this.atkT = 3.5; this.atk2 = 7; this.diveT = 9; this.dive = 0; this.orbit = Math.random() < 0.5 ? 1 : -1;
    this.speed = kind === "serpent" ? 13 : kind === "leviathan" ? 11 : kind === "turtle" ? 4 : kind === "kraken" ? 2 : 8;
    const [a, b] = SKIN[kind]; cA.set(hull && (kind === "ghostship" || kind === "flagship") ? hull : a); cB.set(trim && (kind === "ghostship" || kind === "flagship") ? trim : b);
    cT.set(kind === "ghostship" ? "#9ac8b8" : "#f4ead8"); cS.copy(cT); cS2.set(kind === "ghostship" ? "#2a6a5a" : "#a82a2a"); cC.set("#3a3a3a");
    for (const t of this.tent) t.on = false;
    this.trailN = 0; this.trailHead = 0; this.trailAcc = 0;
    for (let i = 0; i < NS; i++) { this.segX[i] = x; this.segY[i] = -2; this.segZ[i] = z - i * 3; this.segYaw[i] = 0; }
    this.reloadL = 3; this.reloadR = 4.5;
  }
  get alive() { return this.on && this.hp > 0; }

  // ---------------------------------------------------------------- hits
  /** a player's ball reaching the boss (or a tentacle); returns true when it hit */
  hitTest(b: Ball) {
    if (!this.alive || this.fade > 0.5) return false;
    const dx = b.x - this.x, dz = b.z - this.z, dy = b.y - (this.y + this.h * 0.4);
    const k = this.kind;
    if (k === "ghostship" || k === "flagship") {
      const c = Math.cos(this.yaw), s = Math.sin(this.yaw), lz = dx * s + dz * c, lx = dx * c - dz * s;
      if (Math.abs(lz) < this.r * 1.3 && Math.abs(lx) < this.r * 0.36 && b.y < this.y + 6 && b.y > this.y - 1.5) { this.hit(b.dmg, b.x, b.z); return true; }
      return false;
    }
    if (dx * dx + dz * dz + dy * dy * 0.6 < this.r * this.r && this.y > -3) { this.hit(b.dmg, b.x, b.z); return true; }
    if (k === "serpent" || k === "leviathan") {
      const rr = k === "serpent" ? 2.2 : 3.6;
      for (let i = 0; i < (k === "serpent" ? 14 : 11); i++) { if (this.segY[i] < -2.5) continue; const ex = b.x - this.segX[i], ez = b.z - this.segZ[i], ey = b.y - this.segY[i]; if (ex * ex + ez * ez + ey * ey < rr * rr) { this.hit(b.dmg * 0.8, b.x, b.z); return true; } }
    }
    if (k === "kraken") for (const t of this.tent) { if (!t.on || t.st < 1 || t.st > 2) continue; if (Math.hypot(b.x - t.x, b.z - t.z) < 2.4 && b.y < 11) { this.hit(b.dmg * 0.75, b.x, b.z); return true; } }
    return false;
  }
  hit(dmg: number, fx: number, fz: number) {
    if (!this.alive) return;
    this.hp -= dmg; this.flash = 1;
    this.g.splinters(fx, this.y + this.h * 0.4, fz, 3, this.kind === "turtle" ? 0x6a5a3a : this.kind === "ghostship" ? 0x5affb0 : this.kind === "flagship" ? 0x8a5a2a : 0xff7a8a);
    const ph = this.hp < this.max / 3 ? 2 : this.hp < (this.max * 2) / 3 ? 1 : 0;
    if (ph > this.phase) { this.phase = ph; this.g.bossPhase(ph); this.atkT = 1.2; }
    if (this.hp <= 0) { this.hp = 0; this.dive = 0; this.g.bossDown(); }
  }

  // ---------------------------------------------------------------- moving and attacking
  update(dt: number) {
    if (!this.on) return;
    this.t += dt; this.flash = Math.max(0, this.flash - dt * 5); this.recoilL = Math.max(0, this.recoilL - dt * 3); this.recoilR = Math.max(0, this.recoilR - dt * 3);
    const G = this.g, W = G.world, P = G.me;
    if (this.hp <= 0) { this.y -= dt * 2.2; if (Math.random() < dt * 30) G.bubble(this.x + (Math.random() - 0.5) * this.r * 2, this.z + (Math.random() - 0.5) * this.r * 2); if (this.t > 30) this.on = false; this.trailStep(dt); this.updateTentacles(dt); return; }
    if (G.cineHolds()) { this.float(dt); this.trailStep(dt); this.updateTentacles(dt); return; }
    const dx = P.x - this.x, dz = P.z - this.z, d = Math.hypot(dx, dz), bear = Math.atan2(dx, dz);
    const rage = 1 + this.phase * 0.35;
    switch (this.kind) {
      case "kraken": {
        // drift to keep about 40 m off and face the ship
        const want = d > 46 ? 1 : d < 30 ? -1 : 0;
        this.x += Math.sin(bear) * want * this.speed * dt; this.z += Math.cos(bear) * want * this.speed * dt; this.yaw += angDiff(this.yaw, bear) * Math.min(1, dt);
        this.atkT -= dt;
        if (this.atkT <= 0) { this.atkT = (5.2 - this.phase * 1.1) * (0.85 + Math.random() * 0.3); const n = 2 + this.phase; for (let k = 0; k < n; k++) { const a = Math.random() * 6.28, r = k === 0 ? 0 : 6 + Math.random() * 10; this.raise(P.x + P.vx * 1.5 + Math.sin(a) * r, P.z + P.vz * 1.5 + Math.cos(a) * r); } }
        this.atk2 -= dt;
        if (this.atk2 <= 0) { this.atk2 = 4.5 - this.phase * 0.8; this.spit("spit", 3 + this.phase * 2, 0.22, 13, 2.2); }
        break;
      }
      case "serpent": case "leviathan": {
        // swim round the ship, weaving; now and then dive and burst up under it
        if (this.dive > 0) {
          this.dive += dt;
          if (this.dive < 1.6) this.y -= dt * 4;
          else if (this.dive < 3.4) { this.x += (this.diveX - this.x) * Math.min(1, dt * 2); this.z += (this.diveZ - this.z) * Math.min(1, dt * 2); this.ringX = this.diveX; this.ringZ = this.diveZ; this.ringR = this.kind === "serpent" ? 7 : 10; }
          else if (this.dive < 3.6) { G.eruption(this.diveX, this.diveZ, this.ringR, (this.kind === "serpent" ? 70 : 95) * rage); this.ringR = 0; this.y = 2; }
          else this.dive = 0;
          if (this.dive > 0 && this.dive < 3.4) { this.trailStep(dt); this.segments(); return; }
        }
        const R0 = this.kind === "serpent" ? 34 : 42, a = bear + Math.PI + this.orbit * 0.35, tx = P.x + Math.sin(a + this.orbit * 0.9) * R0, tz = P.z + Math.cos(a + this.orbit * 0.9) * R0;
        const want = Math.atan2(tx - this.x, tz - this.z) + Math.sin(this.t * 1.7) * 0.35;
        this.yaw += clamp(angDiff(this.yaw, want), -1.6 * dt, 1.6 * dt);
        const sp = this.speed * rage;
        this.x += Math.sin(this.yaw) * sp * dt; this.z += Math.cos(this.yaw) * sp * dt;
        this.y += (Math.sin(this.t * 1.3) * 0.8 + 0.6 - this.y) * Math.min(1, dt * 2);
        this.atkT -= dt;
        if (this.atkT <= 0) {
          this.atkT = (4 - this.phase * 0.7) * (0.85 + Math.random() * 0.3);
          if (this.kind === "serpent") this.spit("spit", 3 + this.phase * 2, 0.18, 14, 1.6);
          else this.spit("frostbreath", 5 + this.phase * 2, 0.12, 12, 1.3);
        }
        this.diveT -= dt;
        if (this.diveT <= 0 && d < 90) { this.diveT = 12 - this.phase * 2.5; this.dive = 0.001; this.diveX = P.x + P.vx * 3.2; this.diveZ = P.z + P.vz * 3.2; G.bossCue("dive", this.x, this.z); }
        this.trailStep(dt); this.segments();
        return;
      }
      case "turtle": {
        const a = bear + Math.PI + this.orbit * 1.2, tx = P.x + Math.sin(a) * 52, tz = P.z + Math.cos(a) * 52, want = Math.atan2(tx - this.x, tz - this.z);
        this.yaw += clamp(angDiff(this.yaw, want), -0.4 * dt, 0.4 * dt);
        this.x += Math.sin(this.yaw) * this.speed * dt; this.z += Math.cos(this.yaw) * this.speed * dt;
        this.atkT -= dt;
        if (this.atkT <= 0) {
          this.atkT = (4.4 - this.phase * 0.8) * (0.85 + Math.random() * 0.3);
          const n = 4 + this.phase * 2;
          for (let k = 0; k < n; k++) { const a2 = Math.random() * 6.28, r = k === 0 ? 0 : 5 + Math.random() * 14, lx = P.x + P.vx * 2.4 + Math.sin(a2) * r, lz = P.z + P.vz * 2.4 + Math.cos(a2) * r; G.mortar(this.x, this.y + 9, this.z, lx, lz, 46 * rage, FOE_SIDE, "lava", 2.4 + Math.random() * 0.4); }
          G.bossCue("lava", this.x, this.z);
        }
        this.atk2 -= dt;
        if (this.atk2 <= 0 && this.phase > 0) { this.atk2 = 9 - this.phase * 1.5; G.shockWave(this.x, this.z, 70, 40 * rage); }
        break;
      }
      case "ghostship": case "flagship": {
        // sail broadside-on round the ship, firing both sides
        const keep = 40, corr = clamp((d - keep) / keep, -0.7, 0.7), want = bear + this.orbit * (Math.PI / 2 - corr);
        this.yaw += clamp(angDiff(this.yaw, want), -0.45 * dt, 0.45 * dt);
        const sp = this.speed * (this.phase > 1 ? 1.2 : 1);
        this.x += Math.sin(this.yaw) * sp * dt; this.z += Math.cos(this.yaw) * sp * dt;
        this.reloadL -= dt; this.reloadR -= dt;
        const rel = angDiff(this.yaw, bear), side = rel > 0 ? 1 : -1, ab = Math.abs(rel);
        if (ab > 0.6 && ab < 2.5 && d < 70) {
          if (side > 0 && this.reloadL <= 0) { this.reloadL = 3.6 - this.phase * 0.6; this.recoilL = 1; G.bossBroadside(this, side, 6 + this.phase * 2, 16 * rage); }
          if (side < 0 && this.reloadR <= 0) { this.reloadR = 3.6 - this.phase * 0.6; this.recoilR = 1; G.bossBroadside(this, side, 6 + this.phase * 2, 16 * rage); }
        }
        this.atkT -= dt;
        if (this.atkT <= 0) {
          this.atkT = (9 - this.phase * 1.6) * (0.85 + Math.random() * 0.3);
          if (this.kind === "ghostship") { this.fade = 0.001; G.bossCue("fade", this.x, this.z); }
          else { for (let k = 0; k < 4 + this.phase * 2; k++) { const a2 = Math.random() * 6.28, r = k === 0 ? 0 : 4 + Math.random() * 12; G.mortar(this.x, this.y + 5, this.z, P.x + P.vx * 2.4 + Math.sin(a2) * r, P.z + P.vz * 2.4 + Math.cos(a2) * r, 40 * rage, FOE_SIDE, "mortar", 2.6); } G.bossCue("mortar", this.x, this.z); }
        }
        this.atk2 -= dt;
        if (this.atk2 <= 0) { this.atk2 = 16 - this.phase * 3; G.bossAdds(this.phase); }
        if (this.fade > 0) {
          this.fade += dt;
          if (this.fade > 1.4 && this.fade < 1.5) { const a2 = bear + Math.PI * (0.7 + Math.random() * 0.6); this.x = P.x - Math.sin(a2) * 42; this.z = P.z - Math.cos(a2) * 42; this.yaw = a2 + Math.PI / 2 * this.orbit; this.fade = 1.5; }
          if (this.fade > 2.8) this.fade = 0;
        }
        this.ghost = this.kind === "ghostship" ? 0.65 + (this.fade > 0 ? Math.min(1, this.fade < 1.4 ? this.fade / 1.4 : (2.8 - this.fade) / 1.3) * 0.35 : 0) : 0;
        break;
      }
    }
    if (W.solid(this.x, this.z, this.r, OUT)) { this.x = OUT.x; this.z = OUT.z; }
    this.float(dt);
    this.updateTentacles(dt);
  }
  private float(dt: number) { if (this.kind === "serpent" || this.kind === "leviathan" || this.hp <= 0) return; const wy = this.g.world.waterY(this.x, this.z); this.y += (wy - (this.kind === "kraken" ? 2.6 : this.kind === "turtle" ? 1.5 : 0) - this.y) * Math.min(1, dt * 3); }
  /** a volley spat from the head toward the ship, spread in a fan */
  private spit(kind: "spit" | "frostbreath", n: number, spread: number, dmg: number, time: number) {
    const G = this.g, P = G.me, hy = this.kind === "kraken" ? this.y + 5 : this.y + 2.5;
    const hx = this.kind === "kraken" ? this.x + Math.sin(this.yaw) * 3 : this.x, hz = this.kind === "kraken" ? this.z + Math.cos(this.yaw) * 3 : this.z;
    const base = Math.atan2(P.x + P.vx * time - hx, P.z + P.vz * time - hz), d = Math.hypot(P.x + P.vx * time - hx, P.z + P.vz * time - hz);
    for (let k = 0; k < n; k++) { const a = base + (k - (n - 1) / 2) * spread; G.shots.fire(FOE_SIDE, kind, hx, hy, hz, hx + Math.sin(a) * d, 0.8, hz + Math.cos(a) * d, time + Math.random() * 0.2, dmg * (1 + G.diff * 0.2), { splash: 2, slow: kind === "frostbreath" ? 1.2 : 0, grav: 9, big: kind === "frostbreath" ? 1.6 : 1.3 }); }
    G.bossCue(kind, hx, hz);
  }
  private raise(x: number, z: number) {
    const t = this.tent.find((q) => !q.on); if (!t) return;
    t.on = true; t.x = x; t.z = z; t.t = 0; t.st = 0; t.yaw = Math.random() * 6.28; t.hit = false;
    this.g.items.ring(x, z, 5, 5, 1.4, 0xff3a3a, true);
    this.ringX = x; this.ringZ = z; this.ringR = 5.5;
  }
  private updateTentacles(dt: number) {
    const G = this.g, P = G.me;
    let any = false;
    for (const t of this.tent) {
      if (!t.on) continue;
      t.t += dt;
      if (this.hp <= 0 && t.st < 3) { t.st = 3; t.t = 0; }
      switch (t.st) {
        case 0: any = true; if (t.t > 1.4) { t.st = 1; t.t = 0; G.eruption(t.x, t.z, 5, 60 * (1 + this.phase * 0.3), true); } break;
        case 1: if (t.t > 3.5) { t.st = 2; t.t = 0; t.yaw = Math.atan2(P.x - t.x, P.z - t.z); } break;
        case 2: if (t.t > 0.55 && !t.hit) { t.hit = true; const ex = t.x + Math.sin(t.yaw) * 8, ez = t.z + Math.cos(t.yaw) * 8; G.eruption(ex, ez, 4.5, 50 * (1 + this.phase * 0.3), true); } if (t.t > 1.4) { t.st = 3; t.t = 0; } break;
        case 3: if (t.t > 1.2) t.on = false; break;
      }
    }
    if (!any && this.kind === "kraken") this.ringR = 0;
  }
  private trailStep(dt: number) {
    this.trailAcc += dt * (this.speed + 2);
    while (this.trailAcc > 0.8) {
      this.trailAcc -= 0.8;
      const i = this.trailHead % TRAIL; this.trail[i * 3] = this.x; this.trail[i * 3 + 1] = this.y; this.trail[i * 3 + 2] = this.z; this.trailHead++; this.trailN = Math.min(TRAIL, this.trailN + 1);
    }
  }
  /** the body follows the head's trail */
  private segments() {
    const gap = this.kind === "serpent" ? 3 : 5, n = this.kind === "serpent" ? 14 : 11;
    for (let i = 0; i < n; i++) {
      const back = Math.min(this.trailN - 1, Math.round(((i + 1) * gap) / 0.8));
      if (back < 1) { this.segX[i] = this.x - Math.sin(this.yaw) * gap * (i + 1); this.segZ[i] = this.z - Math.cos(this.yaw) * gap * (i + 1); this.segY[i] = this.y; continue; }
      const k = ((this.trailHead - 1 - back) % TRAIL + TRAIL) % TRAIL, k2 = ((this.trailHead - back) % TRAIL + TRAIL) % TRAIL;
      this.segX[i] = this.trail[k * 3]; this.segY[i] = this.trail[k * 3 + 1] + Math.sin(this.t * 3 - i * 0.6) * 0.4; this.segZ[i] = this.trail[k * 3 + 2];
      this.segYaw[i] = Math.atan2(this.trail[k2 * 3] - this.segX[i], this.trail[k2 * 3 + 2] - this.segZ[i]);
    }
  }

  // ---------------------------------------------------------------- drawing
  draw() {
    for (const b of this.parts.values()) b.begin();
    if (this.on) {
      const fl = 1 + this.flash * 1.4, k = this.kind;
      switch (k) {
        case "kraken": {
          this.part("kh", krakenHead, 1).add(this.x, this.y, this.z, 1, this.yaw, Math.sin(this.t * 0.8) * 0.05, Math.sin(this.t * 0.6) * 0.05, cA, cB, 0, fl, fl, fl);
          const seg = this.part("ts", tentacleSeg, NT * TSEG + 8 * 4);
          for (const t of this.tent) {
            if (!t.on) continue;
            let rise = 0;
            if (t.st === 0) rise = 0; else if (t.st === 1) rise = Math.min(1, t.t * 2.5); else if (t.st === 2) rise = 1; else rise = Math.max(0, 1 - t.t);
            if (rise <= 0) continue;
            const base = this.g.world.waterY(t.x, t.z) - 1;
            let px = t.x, py = base, pz = t.z, pitch = 0;
            for (let i = 0; i < TSEG; i++) {
              const u = i / TSEG, s = (1.6 - u * 1.1) * 1.4, curl = t.st === 2 ? Math.min(1, t.t * 2.2) * (0.25 + u * 0.35) : Math.sin(this.t * 2 + i * 0.5 + t.yaw) * 0.12 * u;
              pitch += curl;
              seg.add(px, py, pz, s, t.yaw, pitch, 0, cA, cB, 0, fl, fl, fl, s * rise);
              px += Math.sin(t.yaw) * Math.sin(pitch) * s * rise; pz += Math.cos(t.yaw) * Math.sin(pitch) * s * rise; py += Math.cos(pitch) * s * rise;
            }
          }
          // a few idle tentacles round the head
          for (let i = 0; i < 4; i++) {
            const a = this.yaw + Math.PI * (0.4 + i * 0.4), bx = this.x + Math.sin(a) * 5.5, bz = this.z + Math.cos(a) * 5.5;
            let px = bx, py = this.y, pz = bz, pitch = 0.5;
            for (let s2 = 0; s2 < 4; s2++) { const s = 1.4 - s2 * 0.25; pitch += 0.25 + Math.sin(this.t * 1.6 + i + s2) * 0.15; seg.add(px, py, pz, s, a, pitch, 0, cA, cB, 0, fl, fl, fl); px += Math.sin(a) * Math.sin(pitch) * s; pz += Math.cos(a) * Math.sin(pitch) * s; py += Math.cos(pitch) * s; }
          }
          break;
        }
        case "serpent": case "leviathan": {
          const sv = k === "serpent", n = sv ? 14 : 11;
          this.part(sv ? "sh" : "lh", sv ? serpentHead : leviHead, 1).add(this.x, this.y + (sv ? 1.8 : 2.5), this.z, 1, this.yaw, -0.12 + Math.sin(this.t * 2) * 0.06, 0, cA, cB, 0, fl, fl, fl);
          const sb = this.part(sv ? "ss" : "ls", sv ? serpentSeg : leviSeg, NS);
          for (let i = 0; i < n; i++) { const s = 1 - (i / n) * 0.45; sb.add(this.segX[i], this.segY[i] + (sv ? 1.2 : 1.6) * s, this.segZ[i], s, this.segYaw[i], 0, Math.sin(this.t * 2 - i) * 0.1, cA, cB, 0, fl, fl, fl); }
          if (!sv) this.part("lt", leviTail, 1).add(this.segX[n - 1] - Math.sin(this.segYaw[n - 1]) * 4, this.segY[n - 1] + 1.2, this.segZ[n - 1] - Math.cos(this.segYaw[n - 1]) * 4, 1, this.segYaw[n - 1], 0, Math.sin(this.t * 2.4) * 0.3, cA, cB, 0, fl, fl, fl);
          break;
        }
        case "turtle":
          this.part("tu", turtleModel, 1).add(this.x, this.y, this.z, 1.25, this.yaw, Math.sin(this.t * 0.7) * 0.03, Math.sin(this.t * 0.5) * 0.04, cA, cB, 0, fl, fl, fl);
          if (Math.random() < 0.4) this.g.puffs.spawn(this.x + (Math.random() - 0.5) * 2, this.y + 12, this.z - 0.8, 0.5, 4, 0.2, 3.5, 2, 6, 0x4a3e3e, 0.55);
          break;
      }
    }
    for (const b of this.parts.values()) b.end();
  }
  /** the ship bosses are drawn with the fleet's ships (called while the fleet draws) */
  drawAsShip() {
    if (!this.on || (this.kind !== "ghostship" && this.kind !== "flagship")) return;
    const fl = 1 + this.flash * 1.4;
    this.g.fleet.drawShip(this.kind === "ghostship" ? "phantom" : "flagship", this.x, this.y, this.z, this.yaw, Math.sin(this.t * 0.9) * 0.03, Math.sin(this.t * 0.7) * 0.05 + (this.recoilL - this.recoilR) * 0.06, cA, cB, cS, cS2, cC, 7, this.recoilL, this.recoilR, this.ghost, fl, this.hp > 0 ? 1 : 0, 1.7);
  }
  dispose() { for (const b of this.parts.values()) b.dispose(); this.mat.dispose(); }
}
