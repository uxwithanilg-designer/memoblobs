// Boulevard Blitz: the rival bosses. Every heist ends with the rival crew boss's war machine: the Juggernaut (a spiked
// armored rig with a twin cannon that charges you down the street), the Gunship (a heavy attack chopper with rocket
// salvos, a chain gun and drones), the Ironclad (a tracked land battleship with a huge cannon and mortar barrages), the
// Monster (a giant truck that leaps over the traffic and lands on you) or the Megatank (a twin-turret super tank that
// shells the street and rams through anything). Each gets angrier at two thirds and one
// third of its armor: faster attacks and fresh gang cars. Red rings on the road always show where heavy hits land.
import * as THREE from "three";
import { bossModel, type BossKind, type BossModel } from "./models";
import { vehicleMat } from "./mat";
import { addWarn, damageHero, explode, fireShot, spawnAir } from "./combat";
import { spawnGang } from "./missions";
import { HALF, N, roadX } from "./city";
import { angDiff, clamp } from "./rng";
import { sfx } from "./sound";
import type { Game } from "./game";

const out = { x: 0, z: 0, nx: 0, nz: 0 };
type Attack = "cannon" | "charge" | "spray" | "salvo" | "strafe" | "drones" | "mortar" | "bigshot" | "leap" | "barrels";
const ATTACKS: Record<BossKind, Attack[]> = {
  juggernaut: ["cannon", "spray", "charge", "cannon", "charge"],
  gunship: ["salvo", "strafe", "salvo", "drones", "strafe"],
  ironclad: ["bigshot", "mortar", "spray", "bigshot", "mortar"],
  monster: ["leap", "barrels", "charge", "leap", "spray"],
  megatank: ["bigshot", "cannon", "mortar", "spray", "charge"],
};

export class BossCtl {
  on = false; kind: BossKind = "juggernaut"; name = ""; x = 0; y = 0; z = 0; yaw = 0; vx = 0; vz = 0; speed = 0; hp = 1; max = 1; r = 5; aimY = 2; air = false; stun = 0; H = 4;
  private L = 10; private W = 4; private flash = 0; private dying = 0; private rage = 0; private atk = 0; private atkT = 3; private state: Attack | "" = ""; private stT = 0;
  private aim = 0; private jumpVy = 0; private tx = 0; private tz = 0; private spin = 0; private boomT = 0; private ni = -1; private nj = -1;
  private group = new THREE.Group(); private body: THREE.Mesh; private top: THREE.Mesh; private mat; private cache = new Map<BossKind, BossModel>(); private model: BossModel | null = null;
  constructor(private g: Game) {
    this.mat = vehicleMat(g.S, false, "#ffffff", "#000000");
    this.body = new THREE.Mesh(new THREE.BufferGeometry(), this.mat.mat); this.top = new THREE.Mesh(new THREE.BufferGeometry(), this.mat.mat);
    const sh = g.renderer.shadowMap.enabled; this.body.castShadow = sh; this.top.castShadow = sh;
    this.group.add(this.body); this.group.add(this.top); this.group.visible = false; g.scene.add(this.group);
  }
  /** the boss rolls (or flies) in, with its own camera moment */
  spawn() {
    const g = this.g, plan = g.plan, gc = plan.gangCity, h = g.hero;
    this.kind = gc.boss; this.name = plan.boss.name;
    let m = this.cache.get(this.kind); if (!m) { m = bossModel(this.kind); this.cache.set(this.kind, m); }
    this.model = m; this.body.geometry = m.body; this.top.geometry = m.top; this.top.position.set(0, m.topY, m.topZ);
    this.mat.own.uBody.value.set(gc.gangA); this.mat.own.uTrim.value.set(gc.gangB);
    this.L = m.L; this.W = m.W; this.air = m.air; this.r = m.r;
    this.H = this.kind === "monster" ? 5.4 : this.kind === "juggernaut" ? 4.8 : this.kind === "ironclad" ? 3.8 : this.kind === "megatank" ? 4.6 : 3.4;
    this.aimY = this.air ? 0 : this.H * 0.55;
    this.hp = this.max = plan.boss.hp; this.flash = 0; this.dying = 0; this.rage = 0; this.atk = 0; this.atkT = 3.5; this.state = ""; this.stT = 0; this.stun = 0; this.spin = 0; this.ni = -1;
    const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
    if (this.air) { this.x = h.x + fx * 70; this.z = h.z + fz * 70; this.y = 34; }
    else {
      const [i, j] = g.city.nearNode(h.x + fx * 80, h.z + fz * 80);
      this.x = roadX(i); this.z = roadX(j); this.y = 0;
      if (Math.hypot(this.x - h.x, this.z - h.z) < 40) { this.x = roadX(clamp(i + (i < N / 2 ? 1 : -1), 0, N)); }
    }
    this.yaw = Math.atan2(h.x - this.x, h.z - this.z); this.aim = this.yaw; this.vx = 0; this.vz = 0; this.speed = 0;
    this.on = true; this.group.visible = true;
    g.cine = { kind: "boss", t: 0, dur: 3.4, x: this.x, z: this.z, y: this.y, a: Math.atan2(h.x - this.x, h.z - this.z) - 0.5 };
    g.ev({ k: "boss", name: this.name }); sfx("boss"); sfx("siren", { gain: 0.5, delay: 0.4 });
    this.draw(0);
  }
  /** a point inside the boss's body (an oriented box around it) */
  hit(x: number, y: number, z: number, pad: number): boolean {
    if (!this.on || this.dying > 0) return false;
    const dx = x - this.x, dz = z - this.z, s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const al = dx * s + dz * c, ac = dx * c - dz * s;
    const L = this.air ? this.L * 0.55 : this.L * 0.5, W = this.W * 0.5;
    if (Math.abs(al) > L + pad || Math.abs(ac) > W + pad) return false;
    const y0 = this.air ? this.y - 2 : this.y - 0.3, y1 = this.air ? this.y + 2.5 : this.y + this.H;
    return y >= y0 - pad && y <= y1 + pad;
  }
  damage(dmg: number) {
    if (!this.on || this.dying > 0 || dmg <= 0) return;
    // the war machines are armored against tank shells: a hijacked tank still hits hardest, just not in seconds
    if (!this.g.foot && this.g.ride.tank) dmg *= 0.55;
    this.hp -= dmg; this.flash = Math.min(1, this.flash + 0.5);
    const g = this.g;
    const lvl = this.hp < this.max * 0.33 ? 2 : this.hp < this.max * 0.66 ? 1 : 0;
    if (lvl > this.rage) {
      this.rage = lvl;
      g.ev({ k: "warn", text: lvl === 1 ? `${this.name} is getting angry!` : `${this.name} is in a rage!` }); sfx("warn"); sfx("boss", { gain: 0.7 });
      for (let q = 0; q < 2 + lvl; q++) spawnGang(g);
      if (this.kind === "gunship") for (let q = 0; q < lvl + 1; q++) spawnAir(g, "drone", this.x + (Math.random() - 0.5) * 30, this.z + (Math.random() - 0.5) * 30);
      g.shake = Math.max(g.shake, 0.4);
    }
    if (this.hp <= 0) { this.hp = 0; this.dying = 0.01; this.state = ""; for (const w of g.warns) if (!w.mine) w.on = false; }
  }
  update(dt: number) {
    if (!this.on) return;
    const g = this.g, h = g.hero, heat = g.phase.heat;
    this.flash = Math.max(0, this.flash - dt * 4);
    // going down: a chain of blasts, then the big one
    if (this.dying > 0) {
      this.dying += dt; this.boomT -= dt;
      if (this.air) { this.y = Math.max(1, this.y - dt * (6 + this.dying * 8)); this.yaw += dt * 3; }
      if (this.boomT <= 0) { this.boomT = 0.22; explode(g, this.x + (Math.random() - 0.5) * this.L * 0.6, this.y + 1 + Math.random() * 2, this.z + (Math.random() - 0.5) * this.L * 0.6, 5, 0, true, false); }
      if (this.dying > 2.2) {
        explode(g, this.x, this.y + 1, this.z, 16, 200, true, true); explode(g, this.x, this.y + 3, this.z, 10, 0, true, true);
        for (let q = 0; q < 30; q++) { const a = Math.random() * 6.28, s = 5 + Math.random() * 9; g.addPick(q % 6 ? "coin" : "cash", this.x, this.z, 20, null, Math.cos(a) * s, Math.sin(a) * s, 10 + Math.random() * 6); }
        g.addPick("power", this.x, this.z, 25, "super", 0, 4, 12);
        g.ev({ k: "bossDown", name: this.name }); sfx("boom_big", { gain: 1 });
        g.takedowns += 10;
        this.on = false; this.group.visible = false;
        g.phaseWon();
        return;
      }
      this.draw(dt);
      return;
    }
    if (g.mode !== "play" && g.mode !== "intro") { this.draw(dt); return; }
    if (this.stun > 0) { this.stun -= dt; this.speed *= 0.9; this.draw(dt); return; }
    const dx = h.x - this.x, dz = h.z - this.z, d = Math.hypot(dx, dz);
    this.aim += clamp(angDiff(this.aim, Math.atan2(dx, dz)), -dt * 2.5, dt * 2.5);
    // moving
    if (this.air) {
      const a = Math.atan2(this.x - h.x, this.z - h.z) + dt * (0.18 + this.rage * 0.06), R = 40 + Math.sin(g.time * 0.4) * 8;
      const gx = h.x + Math.sin(a) * R + h.vx * 0.6, gz = h.z + Math.cos(a) * R + h.vz * 0.6;
      this.vx += ((gx - this.x) * 1.2 - this.vx) * Math.min(1, dt * 1.5); this.vz += ((gz - this.z) * 1.2 - this.vz) * Math.min(1, dt * 1.5);
      const sp = Math.hypot(this.vx, this.vz), mx = 30; if (sp > mx) { this.vx *= mx / sp; this.vz *= mx / sp; }
      this.x += this.vx * dt; this.z += this.vz * dt; this.y += (26 + Math.sin(g.time * 0.7) * 3 - this.y) * Math.min(1, dt);
      this.yaw += angDiff(this.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 2);
    } else if (this.state === "charge" && this.stT > 1) {
      // the charge: straight at where you were
      this.speed = Math.min(36 + this.rage * 4, this.speed + dt * 60);
      this.move(dt, Math.atan2(this.tx - this.x, this.tz - this.z), 0.8);
    } else if (this.state === "leap" && this.stT > 0.6) {
      this.jumpVy -= 24 * dt; this.y += this.jumpVy * dt;
      const k = Math.min(1, dt * 1.6); this.x += (this.tx - this.x) * k; this.z += (this.tz - this.z) * k;
      if (this.y <= 0 && this.jumpVy < 0) { this.y = 0; explode(g, this.x, 0.5, this.z, 10, 26 * heat, false, true); g.shake = 0.9; this.state = ""; this.atkT = 2.2 - this.rage * 0.4; for (const c of g.cars) if (c.on && c.wreck <= 0 && Math.hypot(c.x - this.x, c.z - this.z) < 14) { c.vy = 6; c.kvx += (c.x - this.x) * 1.2; c.kvz += (c.z - this.z) * 1.2; } }
    } else if (this.state !== "charge" && this.state !== "leap") {
      const want = d > 30 ? (this.kind === "ironclad" || this.kind === "megatank" ? 9 : this.kind === "monster" ? 22 : 16) + this.rage * 2 : d < 16 ? -4 : 4;
      this.speed += (want - this.speed) * Math.min(1, dt * 1.5);
      this.move(dt, this.navYaw(h.x, h.z, d), 1);
    } else this.speed *= Math.exp(-dt * 4);
    // bumping into you
    if (!this.air && this.y < 3 && g.mode === "play") {
      const rr = Math.max(this.W * 0.5, Math.min(this.L * 0.5, this.r)) + 2;
      if (d < rr && d > 0.01) {
        const nx = dx / d, nz = dz / d, pen = rr - d;
        h.x += nx * pen; h.z += nz * pen;
        const bvx = Math.sin(this.yaw) * this.speed, bvz = Math.cos(this.yaw) * this.speed, rel = (bvx - h.vx) * nx + (bvz - h.vz) * nz;
        if (rel > 0) { h.vx += nx * rel * 1.4; h.vz += nz * rel * 1.4; }
        const hit = Math.abs(rel);
        if (hit > 8) {
          if (this.state === "charge") { damageHero(g, 34 * heat, this.x, this.z, true); this.state = ""; this.atkT = 2.5; this.speed = 0; sfx("slam"); g.shake = 0.8; }
          else if (rel > 10) damageHero(g, (rel - 8) * 1.5 * heat, this.x, this.z, true);
          const my = (h.vx * -nx + h.vz * -nz);
          if (my > 10 && !g.foot) { this.damage((my - 8) * 12 * g.ride.mass * (g.nitroOn ? 2.4 : 1)); sfx("crash_big"); g.shake = Math.max(g.shake, 0.5); }
        }
      }
    }
    // attacks
    if (g.mode === "play") this.attack(dt, heat, d);
    this.draw(dt);
  }
  /** steer along the roads toward a point (straight when the way is clear) */
  private navYaw(tx: number, tz: number, d: number) {
    const g = this.g;
    if (d < 90 && !g.city.blocked(this.x, this.z, tx, tz, 3)) return Math.atan2(tx - this.x, tz - this.z);
    const [i, j] = g.city.nearNode(this.x, this.z);
    const nx = roadX(i), nz = roadX(j);
    if (Math.hypot(nx - this.x, nz - this.z) > 10 && this.ni < 0) return Math.atan2(nx - this.x, nz - this.z);
    let best = Infinity, bi = i, bj = j;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const a = i + di, b = j + dj; if (a < 0 || b < 0 || a > N || b > N) continue;
      const dd = Math.hypot(roadX(a) - tx, roadX(b) - tz); if (dd < best) { best = dd; bi = a; bj = b; }
    }
    this.ni = Math.hypot(nx - this.x, nz - this.z) < 10 ? bi : this.ni; this.nj = Math.hypot(nx - this.x, nz - this.z) < 10 ? bj : this.nj;
    if (this.ni >= 0) { const gx = roadX(this.ni), gz = roadX(this.nj); if (Math.hypot(gx - this.x, gz - this.z) < 8) this.ni = -1; return Math.atan2(gx - this.x, gz - this.z); }
    return Math.atan2(tx - this.x, tz - this.z);
  }
  private move(dt: number, want: number, turnK: number) {
    const g = this.g;
    this.yaw += clamp(angDiff(this.yaw, want), -dt * 1.4 * turnK, dt * 1.4 * turnK);
    this.vx = Math.sin(this.yaw) * this.speed; this.vz = Math.cos(this.yaw) * this.speed;
    this.x += this.vx * dt; this.z += this.vz * dt;
    if (g.city.collide(this.x, this.z, Math.min(4, this.W * 0.75), out, 0) > 0) { this.x = out.x; this.z = out.z; if (this.state === "charge") { this.state = ""; this.atkT = 2; sfx("crash_big"); explode(g, this.x, 1, this.z, 5, 0, true, false); } }
    this.x = clamp(this.x, -HALF - 6, HALF + 6); this.z = clamp(this.z, -HALF - 6, HALF + 6);
    // the boss ploughs the traffic out of its way
    for (const c of g.cars) if (c.on && c.wreck <= 0 && c.role !== "lt" && c.role !== "gang") { const ex = c.x - this.x, ez = c.z - this.z, dd = Math.hypot(ex, ez), rr = this.r + c.r * 0.6; if (dd < rr && dd > 0.01) { c.kvx += (ex / dd) * 12; c.kvz += (ez / dd) * 12; c.vy = Math.max(c.vy, 3); c.flash = 1; } }
    g.city.propsNear(this.x, this.z, this.r * 0.8, (p) => g.city.smash(p));
  }
  private attack(dt: number, heat: number, d: number) {
    const g = this.g, h = g.hero, list = ATTACKS[this.kind];
    if (this.state) { this.stT += dt; this.runState(dt, heat); return; }
    this.atkT -= dt * (1 + this.rage * 0.35);
    if (this.atkT > 0 || d > 120) return;
    this.state = list[this.atk % list.length]; this.atk++; this.stT = 0;
    this.tx = h.x + h.vx * 0.8; this.tz = h.z + h.vz * 0.8;
    if (this.state === "charge") { sfx("rev"); g.ev({ k: "warn", text: `${this.name} is charging!` }); addWarn(g, this.tx, this.tz, 6, 1.2, 0, false, 0); }
    if (this.state === "leap") { sfx("rev"); this.jumpVy = 0; }
    void dt;
  }
  private runState(dt: number, heat: number) {
    const g = this.g, h = g.hero, t = this.stT, st = this.state;
    const mx = this.x + Math.sin(this.aim) * 2, my = this.y + (this.air ? -1 : this.H + 0.4), mz = this.z + Math.cos(this.aim) * 2;
    const done = (cool: number) => { this.state = ""; this.atkT = cool - this.rage * 0.5; };
    switch (st) {
      case "cannon": case "bigshot": {
        // shells lobbed onto red rings around you
        const n = st === "bigshot" ? 1 : 3, step = 0.35;
        const k = Math.floor(t / step), prev = Math.floor((t - dt) / step);
        if (k !== prev && k <= n && k >= 1) {
          const tt = 1.5, big = st === "bigshot", tx = h.x + h.vx * tt * 0.9 + (big ? 0 : (Math.random() - 0.5) * 8), tz = h.z + h.vz * tt * 0.9 + (big ? 0 : (Math.random() - 0.5) * 8);
          addWarn(g, tx, tz, big ? 9 : 5.5, tt, 0, false, 0);
          fireShot(g, mx, my, mz, (tx - mx) / tt, (0 - my + 12 * tt * tt) / tt, (tz - mz) / tt, (big ? 40 : 18) * heat, false, 3, big ? 9 : 5.5, 0, 1, 0, 0xff7a2a, big ? 1.1 : 0.7, tt + 0.5);
          sfx("cannon"); g.shake = Math.max(g.shake, 0.2); g.fire.spawn(mx, my, mz, 0, 2, 0, 0.2, 4, 1, 0xffb060, 1);
        }
        if (t > n * step + 0.6) done(st === "bigshot" ? 3.2 : 3.4);
        break;
      }
      case "spray": case "strafe": {
        // a fan of bullets
        const rate = st === "strafe" ? 0.06 : 0.09, k = Math.floor(t / rate), prev = Math.floor((t - dt) / rate);
        if (k !== prev) {
          const sweep = Math.sin(t * 2.4) * 0.5, a = Math.atan2(h.x - mx, h.z - mz) + sweep, sp = 70;
          const dy = (h.y + 0.8 - my) / Math.max(10, Math.hypot(h.x - mx, h.z - mz));
          fireShot(g, mx, my, mz, Math.sin(a) * sp, dy * sp, Math.cos(a) * sp, 3 * heat, false, 0, 0, 0, 1, 0, 0xff5a3a, 0.36, 1.6);
          if (k % 3 === 0) g.snd("enemy_mg", mx, mz, 0.7);
        }
        if (t > (st === "strafe" ? 2.2 : 1.8)) done(2.6);
        break;
      }
      case "salvo": case "mortar": {
        // a barrage of red rings all around you
        const n = st === "salvo" ? 6 : 8;
        if (t < dt * 1.5) for (let q = 0; q < n; q++) {
          const tt = (st === "mortar" ? 1.6 : 1.2) + q * 0.12, a = Math.random() * 6.28, rr = q === 0 ? 0 : 4 + Math.random() * 14;
          const tx = h.x + h.vx * tt * 0.8 + Math.cos(a) * rr, tz = h.z + h.vz * tt * 0.8 + Math.sin(a) * rr;
          addWarn(g, tx, tz, 5.5, tt, 0, false, 0);
          fireShot(g, mx, my, mz, (tx - mx) / tt, (0 - my + 12 * tt * tt) / tt, (tz - mz) / tt, 15 * heat, false, 3, 5.5, 0, 1, 0, 0xff8a3a, 0.6, tt + 0.5);
        }
        if (t < dt * 1.5) sfx(st === "salvo" ? "enemy_rocket" : "cannon");
        if (t > 2.4) done(3.2);
        break;
      }
      case "drones": {
        if (t < dt * 1.5) for (let q = 0; q < 2 + this.rage; q++) spawnAir(g, "drone", this.x + (Math.random() - 0.5) * 10, this.z + (Math.random() - 0.5) * 10);
        if (t > 1) done(3);
        break;
      }
      case "barrels": {
        const step = 0.4, k = Math.floor(t / step), prev = Math.floor((t - dt) / step);
        if (k !== prev && k >= 1 && k <= 3) {
          const tt = 1.3, tx = h.x + h.vx * tt + (Math.random() - 0.5) * 6, tz = h.z + h.vz * tt + (Math.random() - 0.5) * 6;
          addWarn(g, tx, tz, 6, tt, 0, false, 0);
          fireShot(g, mx, my, mz, (tx - mx) / tt, (0 - my + 12 * tt * tt) / tt, (tz - mz) / tt, 20 * heat, false, 3, 6, 0, 1, 0, 0xffb02a, 0.9, tt + 0.5);
          sfx("throw");
        }
        if (t > 1.8) done(3);
        break;
      }
      case "charge": {
        // wind up (it flashes), then the dash runs in update()
        if (t <= 1) { this.flash = Math.max(this.flash, Math.sin(t * 30) > 0 ? 0.6 : 0); this.speed *= 0.9; this.tx = h.x + h.vx * 0.5; this.tz = h.z + h.vz * 0.5; }
        if (t > 1 && t - dt <= 1) sfx("horn");
        if (t > 2.4) done(2.4);
        break;
      }
      case "leap": {
        if (t <= 0.6) { this.flash = Math.max(this.flash, Math.sin(t * 30) > 0 ? 0.5 : 0); this.tx = h.x + h.vx * 1.4; this.tz = h.z + h.vz * 1.4; }
        if (t > 0.6 && t - dt <= 0.6) { this.jumpVy = 17; addWarn(g, this.tx, this.tz, 10, 1.4, 0, false, 0); sfx("jump"); }
        if (t > 4) { this.y = 0; done(2.5); }
        break;
      }
    }
  }
  private draw(dt: number) {
    const m = this.model; if (!m) return;
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.set(this.air ? clamp(Math.hypot(this.vx, this.vz) * 0.008, 0, 0.2) : 0, this.yaw, this.air ? Math.sin(this.g.time * 0.8) * 0.06 : 0);
    if (m.rotor) { this.spin += dt * 26; this.top.rotation.set(0, this.spin, 0); }
    else this.top.rotation.set(0, this.aim - this.yaw, 0);
    this.mat.own.uFx.value.set(this.flash, 1, 0, this.dying > 0 ? Math.min(0.85, this.dying * 0.5) : 0);
  }
  clear() { this.on = false; this.group.visible = false; this.dying = 0; this.state = ""; }
  dispose() { for (const m of this.cache.values()) { m.body.dispose(); m.top.dispose(); } this.cache.clear(); this.mat.mat.dispose(); this.group.removeFromParent(); }
}
