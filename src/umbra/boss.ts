// Umbra Legion's realm lords, one at the end of every stage: the warlord, the lich, the golem, the dragon, the
// serpent and the spider queen, each painted in its realm's colours. A boss walks you down and swipes, then winds up
// its big moves with a red ring on the ground: a slam that shakes the field, fire breath, homing skulls, thrown
// rocks, a spinning charge, webs, a water spit. At two thirds and one third of its health it roars, grows faster and
// calls its soldiers. Your shadows fight it too.
import * as THREE from "three";
import type { Game } from "./game";
import { RigBatch, newPose, poseCast, poseDie, poseFlinch, poseQuad, poseReset, poseSlam, poseSwing, poseWalk, rigMaterial } from "./rig";
import { bossModel } from "./models";
import { BOSS, type BossKind } from "./realms";
import { FOE } from "./army";
import { angDiff, clamp } from "./rng";

type Move = "walk" | "swipe" | "slam" | "breath" | "skulls" | "rocks" | "charge" | "web" | "spit" | "roar";
const P = newPose();

export class Boss {
  on = false; kind: BossKind = "warlord"; name = ""; x = 0; z = 0; y = 0; yaw = 0; hp = 1; max = 1; r = 1; h = 2.6; scale = 1;
  phase = 0; move: Move = "walk"; t = 0; cd = 2; flash = 0; dead = 0; frozen = 0; private dmg = 20; private speed = 3; private spec = 0; private chargeX = 0; private chargeZ = 0; private hitOnce = false;
  ringX = 0; ringZ = 0; ringR = 0; ringT = 0;
  private batches = new Map<BossKind, RigBatch>(); private mat = rigMaterial("umbra-boss");
  private a = new THREE.Color(); private b = new THREE.Color();
  constructor(private g: Game, private parent: THREE.Object3D) {}
  private batch() {
    let b = this.batches.get(this.kind);
    if (!b) { b = new RigBatch(bossModel(this.kind), 1, this.mat, this.parent); this.batches.set(this.kind, b); }
    return b;
  }
  spawn(kind: BossKind, name: string, x: number, z: number, body: string, trim: string) {
    const g = this.g, B = BOSS[kind], d = g.diff;
    this.on = true; this.kind = kind; this.name = name; this.x = x; this.z = z; this.y = g.world.height(x, z); this.yaw = Math.PI;
    this.max = B.hp * 2.4 * (1 + d * 0.32) * (g.plan.remix ? 1.25 : 1); this.hp = this.max; this.scale = B.scale; this.r = 0.75 * B.scale; this.h = 1.2 * B.scale;
    this.dmg = B.dmg * (1 + d * 0.1); this.speed = B.speed; this.phase = 0; this.move = "roar"; this.t = 0; this.cd = 2.5; this.flash = 0; this.dead = 0; this.frozen = 0; this.ringR = 0;
    this.a.set(body); this.b.set(trim);
  }
  clear() { this.on = false; this.ringR = 0; for (const b of this.batches.values()) { b.begin(); b.end(); } }
  /** damage from the knight (src 0), a shadow (1) or a bomb / shot (2) */
  hit(dmg: number, fx: number, fz: number, src: number) {
    if (!this.on || this.hp <= 0) return;
    this.hp -= dmg; this.flash = 1;
    const g = this.g;
    if (Math.random() < 0.25) g.sfxAt("boss_hit", this.x, this.z, 0.6);
    const f = this.hp / this.max;
    if (this.phase === 0 && f < 0.66) this.toPhase(1);
    else if (this.phase === 1 && f < 0.33) this.toPhase(2);
    if (this.hp <= 0) { this.hp = 0; this.dead = 0.001; this.move = "walk"; this.ringR = 0; g.bossDown(); }
    void fx; void fz; void src;
  }
  private toPhase(n: number) {
    this.phase = n; this.move = "roar"; this.t = 0; this.ringR = 0;
    this.g.bossPhase(n);
  }
  update(dt: number) {
    if (!this.on) return;
    const g = this.g;
    this.flash = Math.max(0, this.flash - dt * 5);
    if (this.dead > 0) { this.dead += dt; if (this.dead > 3.2) { this.on = false; } return; }
    if (this.frozen > 0) { this.frozen -= dt; return; }
    this.t += dt; this.cd -= dt;
    const dx = g.kx - this.x, dz = g.kz - this.z, dist = Math.hypot(dx, dz), want = Math.atan2(dx, dz);
    const fast = 1 + this.phase * 0.22;
    const reach = this.r + 2.2;
    switch (this.move) {
      case "roar":
        if (this.t < 0.1) g.sfxAt("boss_roar", this.x, this.z, 1);
        this.yaw += angDiff(this.yaw, want) * Math.min(1, dt * 3);
        if (this.t > 1.6) { this.move = "walk"; this.t = 0; if (this.phase > 0) g.bossAdds(this.phase); }
        break;
      case "walk": {
        this.yaw += angDiff(this.yaw, want) * Math.min(1, dt * 3.5);
        if (dist > reach) { const sp = this.speed * fast; this.x += Math.sin(this.yaw) * sp * dt; this.z += Math.cos(this.yaw) * sp * dt; }
        if (this.cd <= 0) this.choose(dist);
        else if (dist < reach && this.t > 0.6) { this.move = "swipe"; this.t = 0; this.hitOnce = false; }
        break;
      }
      case "swipe":
        if (this.t > 0.5 && !this.hitOnce) {
          this.hitOnce = true; g.sfxAt("swing_heavy", this.x, this.z, 0.8);
          const fx = this.x + Math.sin(this.yaw) * reach * 0.6, fz = this.z + Math.cos(this.yaw) * reach * 0.6;
          g.aoe(FOE, fx, fz, reach * 0.75, this.dmg * 0.8, 6, "");
        }
        if (this.t > 1.0) { this.move = "walk"; this.t = 0; }
        break;
      case "slam": case "rocks": case "skulls": case "breath": case "spit": case "web": {
        // wind-up with a red ring, then the move
        const wind = this.move === "slam" ? 1.1 : 0.7;
        if (this.t < wind) { this.yaw += angDiff(this.yaw, want) * Math.min(1, dt * 4); this.ringT = this.t / wind; break; }
        if (!this.hitOnce) { this.hitOnce = true; this.ringR = 0; this.unleash(); }
        if (this.move === "breath" && this.t < wind + 1.4) { this.breath(dt); }
        if (this.t > wind + (this.move === "breath" ? 1.6 : 0.8)) { this.move = "walk"; this.t = 0; }
        break;
      }
      case "charge": {
        if (this.t < 0.8) { this.yaw += angDiff(this.yaw, want) * Math.min(1, dt * 6); this.chargeX = Math.sin(this.yaw); this.chargeZ = Math.cos(this.yaw); this.ringT = this.t / 0.8; break; }
        this.ringR = 0;
        const sp = 17 * fast; this.x += this.chargeX * sp * dt; this.z += this.chargeZ * sp * dt;
        if (!this.hitOnce && dist < this.r + 1.2) { this.hitOnce = true; g.hurtKnight(this.dmg * 1.2, this.x, this.z, 10); }
        g.aoe(FOE, this.x, this.z, this.r + 0.8, 0, 7, "", true);
        if (Math.random() < dt * 20) g.puffs.spawn(this.x, this.y + 0.2, this.z, 0, 1, 0, 0.8, 1, 2.5, 0x8a7a6a, 0.5);
        if (this.t > 1.9) { this.move = "walk"; this.t = 0; }
        break;
      }
    }
    // stay in the arena
    const Z = g.zone; if (Z) { const ax = this.x - Z.x, az = this.z - Z.z, ad = Math.hypot(ax, az); if (ad > Z.r - 2) { this.x = Z.x + (ax / ad) * (Z.r - 2); this.z = Z.z + (az / ad) * (Z.r - 2); } }
    this.y = g.world.height(this.x, this.z);
  }
  private choose(dist: number) {
    const k = this.kind, R = Math.random(), g = this.g;
    this.t = 0; this.hitOnce = false; this.cd = (5.2 - this.phase * 1.1) * (0.8 + Math.random() * 0.4);
    let m: Move = "slam";
    switch (k) {
      case "warlord": m = R < 0.4 ? "charge" : R < 0.75 ? "slam" : "rocks"; break;
      case "lich": m = R < 0.55 ? "skulls" : "slam"; break;
      case "golem": m = R < 0.5 ? "rocks" : "slam"; break;
      case "dragon": m = R < 0.55 ? "breath" : R < 0.8 ? "charge" : "slam"; break;
      case "serpent": m = R < 0.5 ? "spit" : R < 0.8 ? "charge" : "slam"; break;
      case "spider": m = R < 0.45 ? "web" : R < 0.75 ? "charge" : "slam"; break;
    }
    if (dist > 16 && m === "slam") m = k === "lich" ? "skulls" : "charge";
    this.move = m;
    // the red warning ring: where the slam lands, or a line for the charge
    if (m === "slam") { this.ringX = this.x; this.ringZ = this.z; this.ringR = 5.5 + this.scale; }
    else if (m === "rocks" || m === "skulls" || m === "spit" || m === "web") { this.ringX = g.kx; this.ringZ = g.kz; this.ringR = 2.6; }
    else if (m === "charge" || m === "breath") { this.ringX = this.x; this.ringZ = this.z; this.ringR = this.r + 1.5; }
    g.sfxAt("warn", this.x, this.z, 0.6);
  }
  private unleash() {
    const g = this.g, hx = this.x + Math.sin(this.yaw) * this.r, hz = this.z + Math.cos(this.yaw) * this.r, hy = this.y + this.h;
    switch (this.move) {
      case "slam":
        g.aoe(FOE, this.x, this.z, 5.5 + this.scale, this.dmg * 1.1, 9, "");
        g.boomAt(this.x, this.y, this.z, 4, 0xffb84a); g.shockRing(this.x, this.z, 9, 0xff7a3a); g.shakeAt(this.x, this.z, 0.9); g.sfxAt("boss_slam", this.x, this.z, 1);
        break;
      case "rocks":
        for (let i = 0; i < 2 + this.phase; i++) { const ox = (Math.random() - 0.5) * 4 * i, oz = (Math.random() - 0.5) * 4 * i; g.shots.fire(FOE, "rock", hx, hy + 1, hz, g.kx + ox, g.kY, g.kz + oz, 14, this.dmg * 0.7, { lob: true }); }
        g.sfxAt("boss_fire", this.x, this.z, 0.7);
        break;
      case "skulls":
        for (let i = 0; i < 3 + this.phase * 2; i++) { const a = (i - 2) * 0.35; g.shots.fire(FOE, "skull", hx, hy, hz, hx + Math.sin(this.yaw + a) * 10, hy, hz + Math.cos(this.yaw + a) * 10, 10, this.dmg * 0.5, { homing: true }); }
        g.sfxAt("boss_fire", this.x, this.z, 0.7);
        break;
      case "spit": case "web":
        for (let i = 0; i < 3 + this.phase; i++) g.shots.fire(FOE, this.move, hx, hy, hz, g.kx, g.kY + 0.8, g.kz, 18, this.dmg * 0.55, { spread: 0.25 });
        g.sfxAt("boss_fire", this.x, this.z, 0.7);
        break;
      case "breath": g.sfxAt("boss_fire", this.x, this.z, 1); break;
    }
  }
  private breathT = 0;
  private breath(dt: number) {
    const g = this.g;
    this.breathT -= dt; if (this.breathT > 0) return; this.breathT = 0.07;
    const hx = this.x + Math.sin(this.yaw) * this.r * 1.4, hz = this.z + Math.cos(this.yaw) * this.r * 1.4, hy = this.y + this.h * 0.8;
    const a = this.yaw + (Math.random() - 0.5) * 0.5;
    g.shots.fire(FOE, "fire", hx, hy, hz, hx + Math.sin(a) * 14, this.y, hz + Math.cos(a) * 14, 16, this.dmg * 0.25, { splash: 0 });
    g.glow.spawn(hx, hy, hz, Math.sin(a) * 9, -1, Math.cos(a) * 9, 0.7, 1.2, 3, 0xff7a2a, 0.9);
    this.yaw += angDiff(this.yaw, Math.atan2(g.kx - this.x, g.kz - this.z)) * Math.min(1, dt * 1.6);
  }
  draw() {
    for (const [k, b] of this.batches) { b.begin(); if (this.on && k === this.kind) this.pose(b); b.end(); }
  }
  private pose(b: RigBatch) {
    poseReset(P);
    P.x = this.x; P.y = this.y; P.z = this.z; P.yaw = this.yaw; P.s = this.scale;
    const t = this.t, quad = b.b.quad;
    const walkK = this.move === "walk" ? 1 : this.move === "charge" && t > 0.8 ? 1.6 : 0.2;
    if (quad) poseQuad(P, this.g.time * 6, walkK); else poseWalk(P, this.g.time * 5 * (this.phase * 0.2 + 1), walkK);
    if (this.dead > 0) { poseDie(P, Math.min(this.dead, 1.2)); P.y -= Math.max(0, this.dead - 1.5) * 0.8; }
    else switch (this.move) {
      case "roar": P.headPitch = -0.6; P.aLx = P.aRx = -2.2; P.aLz = P.aRz = 0.8; P.sy = 1 + Math.sin(t * 20) * 0.02; break;
      case "swipe": poseSwing(P, clamp(t / 1.0, 0, 1), 1, true); break;
      case "slam": poseSlam(P, clamp(t / 1.6, 0, 1)); break;
      case "skulls": case "spit": case "web": case "rocks": poseCast(P, t); break;
      case "breath": P.headPitch = 0.3; P.aLx = P.aRx = -0.6; break;
      case "charge": P.lean = t > 0.8 ? 0.6 : -0.2; break;
    }
    if (this.flash > 0) { poseFlinch(P, this.flash * 0.25); P.r = P.g = P.b = 1 + this.flash * 1.2; }
    if (this.frozen > 0) { P.r = 0.6; P.g = 0.85; P.b = 1.3; }
    if (this.dead > 1.2) { const f = Math.max(0.1, 1 - (this.dead - 1.2) / 2); P.r *= f; P.g *= f; P.b *= f; }
    b.add(P, this.a, this.b, 0);
  }
  dispose() { for (const b of this.batches.values()) b.dispose(); this.mat.dispose(); }
}
