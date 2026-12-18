// Umbra Legion's battlefield objects: coins that burst out of fallen soldiers and fly to you, hearts, power orbs and
// treasure chests along the road; the prison cages of rescue battles (with their villagers, who cheer and run home
// when freed); the war totems of siege battles (while one stands, more soldiers keep coming); your war banner for hold
// battles; the relic cart of escort battles; and the rings painted on the ground (the boss's warnings, the banner's
// circle, the edge of the battle, the shock of a slam).
import * as THREE from "three";
import type { Game } from "./game";
import { POWERS, type PowerId } from "./gear";
import { bannerModel, cageModel, cartModel, chestModel, coinModel, heartModel, orbModel, totemModel, villagerModel } from "./models";
import { Batch, RigBatch, newPose, poseReset, poseWalk, rigMaterial } from "./rig";
import { bakeLivery } from "./kit";
import { swayMat } from "./mat";
import { clamp } from "./rng";

export type PickKind = "coin" | "heart" | "orb" | "chest";
interface Pick { on: boolean; kind: PickKind; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; value: number; power: PowerId; hp: number }
export interface Totem { on: boolean; x: number; z: number; hp: number; max: number; spawnT: number; flash: number }
interface Cage { on: boolean; x: number; z: number; hp: number; max: number; freed: number; flash: number; vx: number; vz: number; vyaw: number }
interface Ring { on: boolean; x: number; z: number; r: number; t: number; life: number; color: number; grow: number }
const P = newPose(), VA = new THREE.Color("#5a7ab8"), VB = new THREE.Color("#c8a26a"), tc = new THREE.Color();
const POWER_HEX: Record<PowerId, number> = Object.fromEntries(POWERS.map((p) => [p.id, new THREE.Color(p.color).getHex()])) as Record<PowerId, number>;

export class Items {
  private picks: Pick[] = []; totems: Totem[] = []; private cages: Cage[] = []; private rings: Ring[] = [];
  private coinB: Batch; private heartB: Batch; private orbB: Batch; private chestB: Batch; private cageB: Batch; private totemB: Batch | null = null; private bannerB: Batch; private cartB: Batch; private ringB: Batch;
  private vill: RigBatch; private vmat = rigMaterial("umbra-vill"); private mat: THREE.Material;
  cartOn = false; cartX = 0; cartZ = 0; cartYaw = 0; cartHp = 1; cartMax = 1; cartGo = 0; cartDist = 0; cartMoving = false;
  bannerOn = false; bannerX = 0; bannerZ = 0;
  constructor(private g: Game, private parent: THREE.Object3D, time: { value: number }) {
    this.mat = swayMat(time);
    for (let i = 0; i < 140; i++) this.picks.push({ on: false, kind: "coin", x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, value: 0, power: "rage", hp: 0 });
    for (let i = 0; i < 6; i++) this.totems.push({ on: false, x: 0, z: 0, hp: 1, max: 1, spawnT: 0, flash: 0 });
    for (let i = 0; i < 6; i++) this.cages.push({ on: false, x: 0, z: 0, hp: 1, max: 1, freed: 0, flash: 0, vx: 0, vz: 0, vyaw: 0 });
    for (let i = 0; i < 18; i++) this.rings.push({ on: false, x: 0, z: 0, r: 1, t: 0, life: 1, color: 0xffffff, grow: 0 });
    this.coinB = new Batch(coinModel(), this.mat, 120, parent);
    this.heartB = new Batch(heartModel(), this.mat, 12, parent);
    this.orbB = new Batch(orbModel(), this.mat, 12, parent);
    this.chestB = new Batch(chestModel(), this.mat, 16, parent);
    this.cageB = new Batch(cageModel(), this.mat, 6, parent);
    this.bannerB = new Batch(bannerModel(), this.mat, 1, parent);
    this.cartB = new Batch(cartModel(), this.mat, 1, parent);
    const rg = new THREE.RingGeometry(0.9, 1, 48); rg.rotateX(-Math.PI / 2);
    this.ringB = new Batch(rg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 18, parent); this.ringB.mesh.renderOrder = 3;
    this.vill = new RigBatch(villagerModel(), 6, this.vmat, parent);
  }
  /** the faction's war totem (painted in its colours) */
  paintTotems(body: string, trim: string) {
    if (this.totemB) this.totemB.dispose();
    this.totemB = new Batch(bakeLivery(totemModel(), body, trim), this.mat, 6, this.parent);
  }
  clear() {
    for (const p of this.picks) p.on = false; for (const t of this.totems) t.on = false; for (const c of this.cages) c.on = false; for (const r of this.rings) r.on = false;
    this.cartOn = false; this.bannerOn = false;
  }
  clearBattle() { for (const t of this.totems) t.on = false; for (const c of this.cages) if (c.freed <= 0) c.on = false; this.cartOn = false; this.bannerOn = false; }

  // ---------------------------------------------------------------- pickups
  drop(kind: PickKind, x: number, y: number, z: number, value = 1, power: PowerId = "rage") {
    const p = this.picks.find((q) => !q.on); if (!p) return;
    const a = Math.random() * Math.PI * 2, s = kind === "chest" ? 0 : 1.5 + Math.random() * 2.5;
    p.on = true; p.kind = kind; p.x = x; p.y = y; p.z = z; p.vx = Math.cos(a) * s; p.vz = Math.sin(a) * s; p.vy = kind === "chest" ? 0 : 5 + Math.random() * 3; p.t = 0; p.value = value; p.power = power; p.hp = kind === "chest" ? 40 : 0;
  }
  coins(x: number, y: number, z: number, total: number) {
    const n = clamp(Math.round(total / 4), 1, 8), each = Math.max(1, Math.round(total / n));
    for (let i = 0; i < n; i++) this.drop("coin", x, y + 0.8, z, each);
  }
  /** a chest by the road (opened by a blow) */
  chest(x: number, z: number) { this.drop("chest", x, this.g.world.height(x, z), z); }
  /** a blow at (x, z) within r: opens chests and breaks cages; returns true when something was hit */
  strike(x: number, z: number, r: number, dmg: number) {
    let hit = false;
    for (const p of this.picks) if (p.on && p.kind === "chest" && Math.hypot(p.x - x, p.z - z) < r + 0.7) { hit = true; p.hp -= dmg; this.g.sparkAt(p.x, p.y + 0.6, p.z, 0xffd23a, 3); if (p.hp <= 0) this.openChest(p); }
    for (let i = 0; i < this.cages.length; i++) { const c = this.cages[i]; if (c.on && c.freed <= 0 && Math.hypot(c.x - x, c.z - z) < r + 1.1) { hit = true; this.hurtCage(i, dmg); } }
    return hit;
  }
  private openChest(p: Pick) {
    const g = this.g;
    p.on = false; g.sfxAt("chest", p.x, p.z, 0.9);
    this.coins(p.x, p.y, p.z, Math.round(30 + g.diff * 12));
    const r = Math.random();
    if (r < 0.3) this.drop("heart", p.x, p.y + 0.8, p.z);
    else if (r < 0.75) this.drop("orb", p.x, p.y + 0.8, p.z, 1, POWERS[Math.floor(Math.random() * POWERS.length)].id);
    g.glow.spawn(p.x, p.y + 0.8, p.z, 0, 2, 0, 0.6, 2.5, 0.5, 0xffd23a, 1);
    for (let k = 0; k < 10; k++) g.sparks.spawn(p.x, p.y + 0.8, p.z, (Math.random() - 0.5) * 6, 4 + Math.random() * 4, (Math.random() - 0.5) * 6, 0.8, 0.35, 0.05, 0xffe14a, 1, 12);
  }
  chestNear(x: number, z: number, r: number) { for (const p of this.picks) if (p.on && p.kind === "chest" && Math.hypot(p.x - x, p.z - z) < r) return p; return null; }

  // ---------------------------------------------------------------- cages (rescue)
  cage(x: number, z: number, hp: number) {
    const c = this.cages.find((q) => !q.on); if (!c) return;
    c.on = true; c.x = x; c.z = z; c.hp = hp; c.max = hp; c.freed = 0; c.flash = 0; c.vx = 0; c.vz = 0; c.vyaw = 0;
  }
  private hurtCage(i: number, dmg: number) {
    const c = this.cages[i], g = this.g;
    c.hp -= dmg; c.flash = 1;
    if (c.hp > 0) { if (Math.random() < 0.4) g.sfxAt("tower_hit", c.x, c.z, 0.5); return; }
    c.freed = 0.001; g.sfxAt("cage_open", c.x, c.z, 1); g.sfxAt("freed", c.x, c.z, 0.8);
    g.boomAt(c.x, g.world.height(c.x, c.z) + 1, c.z, 1.6, 0xffd27a);
    const away = g.world.roadYaw(c.z) + Math.PI;
    c.vx = Math.sin(away + (Math.random() - 0.5)) * 3.2; c.vz = Math.cos(away + (Math.random() - 0.5)) * 3.2; c.vyaw = Math.atan2(c.vx, c.vz);
    this.coins(c.x, g.world.height(c.x, c.z), c.z, Math.round(20 + g.diff * 8));
    g.cageFreed();
  }
  cagesLeft() { let n = 0; for (const c of this.cages) if (c.on && c.freed <= 0) n++; return n; }
  nearestCage(x: number, z: number, r: number) { let best: Cage | null = null, bd = r; for (const c of this.cages) { if (!c.on || c.freed > 0) continue; const d = Math.hypot(c.x - x, c.z - z); if (d < bd) { bd = d; best = c; } } return best; }

  // ---------------------------------------------------------------- totems (siege)
  totem(x: number, z: number, hp: number) {
    const t = this.totems.find((q) => !q.on); if (!t) return;
    t.on = true; t.x = x; t.z = z; t.hp = hp; t.max = hp; t.spawnT = 3 + Math.random() * 3; t.flash = 0;
  }
  totemAlive(i: number) { const t = this.totems[i]; return !!t && t.on && t.hp > 0; }
  nearestTotem(x: number, z: number, r: number) { let best = -1, bd = r; this.totems.forEach((t, i) => { if (!t.on || t.hp <= 0) return; const d = Math.hypot(t.x - x, t.z - z); if (d < bd) { bd = d; best = i; } }); return best; }
  totemAt(x: number, z: number, r: number) { for (let i = 0; i < this.totems.length; i++) { const t = this.totems[i]; if (t.on && t.hp > 0 && Math.hypot(t.x - x, t.z - z) < r) return i; } return -1; }
  hurtTotem(i: number, dmg: number) {
    const t = this.totems[i], g = this.g; if (!t || !t.on || t.hp <= 0) return;
    t.hp -= dmg; t.flash = 1;
    if (Math.random() < 0.3) g.sfxAt("tower_hit", t.x, t.z, 0.6);
    if (t.hp > 0) return;
    t.on = false; g.sfxAt("tower_fall", t.x, t.z, 1);
    const y = g.world.height(t.x, t.z);
    g.boomAt(t.x, y + 2, t.z, 4, 0xffb84a); g.boomAt(t.x, y + 4.5, t.z, 3, 0xff7a3a); g.shakeAt(t.x, t.z, 0.6);
    for (let k = 0; k < 14; k++) g.chips.spawn(t.x, y + 3, t.z, (Math.random() - 0.5) * 10, 5 + Math.random() * 6, (Math.random() - 0.5) * 10, 1.6, 0.5, 0.4, 0x6a4a2a, 1, 18, 0, 0, y);
    this.coins(t.x, y, t.z, Math.round(40 + g.diff * 15));
    g.totemDown();
  }
  totemsLeft() { let n = 0; for (const t of this.totems) if (t.on && t.hp > 0) n++; return n; }

  // ---------------------------------------------------------------- banner (hold) and cart (escort)
  banner(x: number, z: number) { this.bannerOn = true; this.bannerX = x; this.bannerZ = z; }
  cart(x: number, z: number, hp: number, go: number) { this.cartOn = true; this.cartX = x; this.cartZ = z; this.cartYaw = 0; this.cartHp = hp; this.cartMax = hp; this.cartGo = go; this.cartDist = 0; this.cartMoving = false; }
  hurtCart(dmg: number) {
    if (!this.cartOn) return;
    this.cartHp -= dmg; if (Math.random() < 0.2) this.g.sfxAt("tower_hit", this.cartX, this.cartZ, 0.4);
    if (this.cartHp <= 0) { this.cartHp = 0; this.cartOn = false; this.g.cartLost(); }
  }

  // ---------------------------------------------------------------- rings on the ground
  ring(x: number, z: number, r: number, color: number, life: number, grow = 0) {
    const q = this.rings.find((s) => !s.on); if (!q) return;
    q.on = true; q.x = x; q.z = z; q.r = r; q.t = 0; q.life = life; q.color = color; q.grow = grow;
  }

  // ---------------------------------------------------------------- every frame
  update(dt: number) {
    const g = this.g, W = g.world, kx = g.kx, kz = g.kz;
    const magnet = g.powers.magnet > 0 ? 12 : 3.2 + g.up("greed") * 0.2;
    this.coinB.begin(); this.heartB.begin(); this.orbB.begin(); this.chestB.begin();
    for (const p of this.picks) {
      if (!p.on) continue;
      p.t += dt;
      if (p.kind !== "chest") {
        const gy = W.height(p.x, p.z) + 0.45;
        p.vy -= 20 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.y < gy) { p.y = gy; p.vy = Math.abs(p.vy) > 2 ? -p.vy * 0.35 : 0; p.vx *= 0.6; p.vz *= 0.6; }
        const dx = kx - p.x, dz = kz - p.z, d = Math.hypot(dx, dz);
        if (p.t > 0.4 && d < magnet && g.kAlive) { const s = Math.min(1, dt * (6 + (magnet - d))); p.x += dx * s; p.z += dz * s; p.y += (g.kY + 1 - p.y) * s; }
        if (p.t > 0.3 && d < 0.9 && g.kAlive) { this.collect(p); continue; }
        if (p.t > 24) { p.on = false; continue; }
      }
      const spin = p.t * 3;
      if (p.kind === "coin") this.coinB.add(p.x, p.y, p.z, 1, spin);
      else if (p.kind === "heart") this.heartB.add(p.x, p.y + Math.sin(p.t * 3) * 0.1, p.z, 1.3, spin * 0.6);
      else if (p.kind === "orb") { tc.setHex(POWER_HEX[p.power]); this.orbB.add(p.x, p.y + 0.3 + Math.sin(p.t * 3) * 0.12, p.z, 1.1, spin, 0, tc.r * 1.6, tc.g * 1.6, tc.b * 1.6); if (Math.random() < dt * 5) g.glow.spawn(p.x, p.y + 0.3, p.z, 0, 0.6, 0, 0.6, 1.4, 0.2, POWER_HEX[p.power], 0.6); }
      else this.chestB.add(p.x, p.y, p.z, 1.1, 0.4);
    }
    this.coinB.end(); this.heartB.end(); this.orbB.end(); this.chestB.end();
    // cages and villagers
    this.cageB.begin(); this.vill.begin();
    for (const c of this.cages) {
      if (!c.on) continue;
      c.flash = Math.max(0, c.flash - dt * 5);
      const y = W.height(c.x, c.z);
      poseReset(P);
      if (c.freed <= 0) {
        this.cageB.add(c.x, y, c.z, 1, 0, 0, 1 + c.flash, 1 + c.flash, 1 + c.flash);
        P.x = c.x; P.y = y + 0.2; P.z = c.z; P.yaw = Math.atan2(kx - c.x, kz - c.z); P.aLx = P.aRx = -2.6 + Math.sin(g.time * 6 + c.x) * 0.3; P.aLz = P.aRz = 0.3;
      } else {
        c.freed += dt; c.x += c.vx * dt; c.z += c.vz * dt;
        P.x = c.x; P.y = W.height(c.x, c.z); P.z = c.z; P.yaw = c.vyaw; poseWalk(P, c.freed * 12, 1.2); P.aLx = -2.8; P.aRx = -2.8 + Math.sin(c.freed * 14) * 0.5;
        if (c.freed > 6) c.on = false;
      }
      this.vill.add(P, VA, VB, 0);
    }
    this.cageB.end(); this.vill.end();
    // totems keep sending soldiers
    const TB = this.totemB;
    if (TB) TB.begin();
    for (let i = 0; i < this.totems.length; i++) {
      const t = this.totems[i]; if (!t.on) continue;
      t.flash = Math.max(0, t.flash - dt * 5);
      t.spawnT -= dt;
      if (t.spawnT <= 0) { t.spawnT = 7.5 - Math.min(3, g.diff * 0.3); g.totemCall(t.x, t.z); }
      if (TB) TB.add(t.x, W.height(t.x, t.z), t.z, 1.05, g.time * 0.15, 0, 1 + t.flash, 1 + t.flash, 1 + t.flash);
      if (Math.random() < dt * 3) g.glow.spawn(t.x, W.height(t.x, t.z) + 5.2, t.z, 0, 0.5, 0, 0.6, 1.0, 0.2, 0xff4a3a, 0.7);
    }
    if (TB) TB.end();
    // the banner and the cart
    this.bannerB.begin(); if (this.bannerOn) this.bannerB.add(this.bannerX, W.height(this.bannerX, this.bannerZ), this.bannerZ, 1, Math.sin(g.time * 0.8) * 0.15); this.bannerB.end();
    this.cartB.begin();
    if (this.cartOn) {
      const near = Math.hypot(kx - this.cartX, kz - this.cartZ) < 10 && g.kAlive;
      const blocked = g.army.countNear(0, this.cartX, this.cartZ, 3.2) > 0;
      this.cartMoving = near && !blocked && this.cartDist < this.cartGo;
      if (this.cartMoving) {
        const z1 = this.cartZ + dt * 2.3, x1 = W.roadX(z1);
        this.cartYaw = Math.atan2(x1 - this.cartX, z1 - this.cartZ); this.cartDist += Math.hypot(x1 - this.cartX, z1 - this.cartZ); this.cartX = x1; this.cartZ = z1;
        if (Math.random() < dt * 6) g.puffs.spawn(this.cartX, W.height(this.cartX, this.cartZ) + 0.2, this.cartZ, 0, 0.6, 0, 0.7, 0.4, 1.2, 0x9a8a7a, 0.45);
      }
      if (Math.random() < dt * 4) g.glow.spawn(this.cartX, W.height(this.cartX, this.cartZ) + 1.9, this.cartZ, 0, 0.7, 0, 0.6, 1.2, 0.2, 0xb48aff, 0.8);
      this.cartB.add(this.cartX, W.height(this.cartX, this.cartZ), this.cartZ, 1, this.cartYaw);
    }
    this.cartB.end();
    // rings
    this.ringB.begin();
    for (const q of this.rings) {
      if (!q.on) continue;
      q.t += dt; if (q.t > q.life) { q.on = false; continue; }
      const k = q.t / q.life, r = q.r + q.grow * k, a = q.grow > 0 ? 1 - k : 0.6 + Math.sin(q.t * 10) * 0.3;
      tc.setHex(q.color);
      this.ringB.add(q.x, W.height(q.x, q.z) + 0.08, q.z, r, 0, 0, tc.r * a, tc.g * a, tc.b * a);
    }
    // the boss's warning, the banner's circle, the battle's edge
    const B = g.boss;
    if (B.on && B.ringR > 0) { const a = 0.5 + B.ringT * 0.8; this.ringB.add(B.ringX, W.height(B.ringX, B.ringZ) + 0.1, B.ringZ, B.ringR * (0.4 + B.ringT * 0.6), 0, 0, 1.4 * a, 0.15 * a, 0.1 * a); this.ringB.add(B.ringX, W.height(B.ringX, B.ringZ) + 0.1, B.ringZ, B.ringR, 0, 0, 0.9, 0.1, 0.08); }
    if (this.bannerOn) { const a = g.holdActive ? 1 : 0.45; this.ringB.add(this.bannerX, W.height(this.bannerX, this.bannerZ) + 0.08, this.bannerZ, g.holdR, g.time * 0.3, 0, 0.7 * a, 0.35 * a, 1.2 * a); }
    for (const c of this.cages) if (c.on && c.freed <= 0) this.ringB.add(c.x, W.height(c.x, c.z) + 0.08, c.z, 1.9 + Math.sin(g.time * 4) * 0.12, 0, 0, 1.0, 0.85, 0.3);
    this.ringB.end();
  }
  private collect(p: Pick) {
    const g = this.g;
    p.on = false;
    if (p.kind === "coin") { g.addCoins(p.value); g.sfxAt("coin", p.x, p.z, 0.6, 0.9 + Math.random() * 0.3); g.glow.spawn(p.x, p.y, p.z, 0, 1, 0, 0.25, 0.6, 0.1, 0xffd23a, 0.9); }
    else if (p.kind === "heart") g.gotHeart();
    else if (p.kind === "orb") g.gotPower(p.power);
  }
  cagePos(i: number) { const c = this.cages[i]; return c; }
  dispose() {
    for (const b of [this.coinB, this.heartB, this.orbB, this.chestB, this.cageB, this.bannerB, this.cartB, this.ringB]) b.dispose();
    this.totemB?.dispose(); this.vill.dispose(); this.vmat.dispose(); this.mat.dispose();
  }
}
