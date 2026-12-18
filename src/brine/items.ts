// Brinefire Corsairs' things on the water: floating plunder (gold coins, treasure barrels, chests), message bottles
// holding powers, heart buoys, planks from sunk ships, the treasure marks you haul up, the fort towers that shoot back,
// whirlpools, and flat rings on the water (the red warning where a shell or a monster will land, shock rings, the gold
// circle of a treasure mark). Everything bobs on the waves and is drawn as instanced meshes.
import * as THREE from "three";
import type { Game } from "./game";
import { Batch } from "./batch";
import { shipMat, landMat } from "./mat";
import { barrelModel, bottleModel, chestModel, coinModel, heartBuoy, markBuoy, plankModel, rubbleModel, towerModel } from "./models";
import { powerOf, type PowerId } from "./gear";

export type LootKind = "coin" | "barrel" | "chest" | "bottle" | "heart" | "plank";
interface Loot { on: boolean; kind: LootKind; x: number; y: number; z: number; vx: number; vz: number; vy: number; t: number; value: number; power: PowerId; spin: number; life: number }
export interface Tower { on: boolean; x: number; z: number; y: number; hp: number; max: number; reload: number; dead: boolean; t: number }
interface Mark { on: boolean; x: number; z: number; prog: number; done: boolean; t: number }
interface Whirl { on: boolean; x: number; z: number; r: number; t: number; life: number; dmg: number; side: number }
interface Ring { on: boolean; x: number; z: number; r0: number; r1: number; t: number; life: number; color: number; fixed: boolean }
const tc = new THREE.Color(), tc2 = new THREE.Color();

export class Items {
  readonly loot: Loot[] = []; readonly towers: Tower[] = []; readonly marks: Mark[] = []; readonly whirls: Whirl[] = []; private rings: Ring[] = [];
  private mat = shipMat("brine-items"); private land: THREE.Material; private ringMat: THREE.MeshBasicMaterial;
  private bCoin: Batch; private bBarrel: Batch; private bChest: Batch; private bBottle: Batch; private bHeart: Batch; private bPlank: Batch;
  private bTower: Batch | null = null; private bRubble: Batch | null = null; private bMark: Batch; private bRing: Batch; private bWhirl: Batch;
  constructor(private g: Game, private parent: THREE.Object3D, time: { value: number }) {
    this.land = landMat(time, "brine-forts");
    for (let i = 0; i < 160; i++) this.loot.push({ on: false, kind: "coin", x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, t: 0, value: 0, power: "wind", spin: 0, life: 45 });
    for (let i = 0; i < 8; i++) this.towers.push({ on: false, x: 0, z: 0, y: 0, hp: 1, max: 1, reload: 0, dead: false, t: 0 });
    for (let i = 0; i < 8; i++) this.marks.push({ on: false, x: 0, z: 0, prog: 0, done: false, t: 0 });
    for (let i = 0; i < 6; i++) this.whirls.push({ on: false, x: 0, z: 0, r: 10, t: 0, life: 1, dmg: 0, side: 0 });
    for (let i = 0; i < 40; i++) this.rings.push({ on: false, x: 0, z: 0, r0: 1, r1: 2, t: 0, life: 1, color: 0xffffff, fixed: false });
    this.bCoin = new Batch(coinModel(), this.mat, 120, parent, true); this.bBarrel = new Batch(barrelModel(), this.mat, 30, parent, true); this.bChest = new Batch(chestModel(), this.mat, 16, parent, true);
    this.bBottle = new Batch(bottleModel(), this.mat, 20, parent, true); this.bHeart = new Batch(heartBuoy(), this.mat, 8, parent, true); this.bPlank = new Batch(plankModel(), this.mat, 60, parent, true);
    this.bMark = new Batch(markBuoy(), this.mat, 8, parent, true);
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const rg = new THREE.RingGeometry(0.86, 1, 40, 1); rg.rotateX(-Math.PI / 2);
    this.bRing = new Batch(rg, this.ringMat, 40, parent); this.bRing.mesh.renderOrder = 4;
    const wg = new THREE.RingGeometry(0.1, 1, 36, 3, 0, Math.PI * 1.6); wg.rotateX(-Math.PI / 2);
    this.bWhirl = new Batch(wg, this.ringMat, 18, parent); this.bWhirl.mesh.renderOrder = 4;
  }
  paintForts(stone: string, flag: string) {
    this.bTower?.dispose(); this.bRubble?.dispose();
    this.bTower = new Batch(towerModel(stone, flag), this.land, 8, this.parent); this.bRubble = new Batch(rubbleModel(stone), this.land, 8, this.parent);
  }
  clear() { for (const l of this.loot) l.on = false; for (const t of this.towers) t.on = false; for (const m of this.marks) m.on = false; for (const w of this.whirls) w.on = false; for (const r of this.rings) r.on = false; }
  clearBattle() { for (const t of this.towers) t.on = false; for (const m of this.marks) m.on = false; for (const w of this.whirls) if (w.side === 0) w.on = false; }

  // ---------------------------------------------------------------- loot
  drop(kind: LootKind, x: number, z: number, value = 1, power: PowerId = "wind", life = 45, still = false) {
    const l = this.loot.find((q) => !q.on); if (!l) return;
    const a = Math.random() * 6.28, sp = still ? 0 : kind === "plank" ? 3 + Math.random() * 4 : 1 + Math.random() * 3; l.life = life;
    l.on = true; l.kind = kind; l.x = x; l.z = z; l.y = this.g.world.waterY(x, z) + 2; l.vy = 3 + Math.random() * 3; l.vx = Math.sin(a) * sp; l.vz = Math.cos(a) * sp; l.t = 0; l.value = value; l.power = power; l.spin = Math.random() * 6.28;
  }
  /** a burst of gold coins worth `total` */
  coins(x: number, z: number, total: number) { const n = Math.min(10, Math.max(1, Math.round(total / 6))); for (let i = 0; i < n; i++) this.drop("coin", x, z, total / n); }

  // ---------------------------------------------------------------- forts, marks, whirlpools, rings
  tower(x: number, z: number, y: number, hp: number) { const t = this.towers.find((q) => !q.on); if (!t) return; t.on = true; t.x = x; t.z = z; t.y = y; t.hp = hp; t.max = hp; t.reload = 2 + Math.random() * 3; t.dead = false; t.t = 0; }
  towersLeft() { let n = 0; for (const t of this.towers) if (t.on && !t.dead) n++; return n; }
  nearestTower(x: number, z: number, r: number) { let best = -1, bd = r; for (let i = 0; i < this.towers.length; i++) { const t = this.towers[i]; if (!t.on || t.dead) continue; const d = Math.hypot(t.x - x, t.z - z); if (d < bd) { bd = d; best = i; } } return best; }
  hurtTower(i: number, dmg: number) {
    const t = this.towers[i]; if (!t.on || t.dead) return;
    t.hp -= dmg; this.g.splinters(t.x, t.y + 6, t.z, 3, 0x8a8a8a);
    if (t.hp <= 0) { t.dead = true; t.t = 0; this.g.towerDown(t); }
  }
  mark(x: number, z: number) { const m = this.marks.find((q) => !q.on); if (!m) return; m.on = true; m.x = x; m.z = z; m.prog = 0; m.done = false; m.t = 0; }
  marksLeft() { let n = 0; for (const m of this.marks) if (m.on && !m.done) n++; return n; }
  nearestMark(x: number, z: number) { let best: Mark | null = null, bd = 1e9; for (const m of this.marks) { if (!m.on || m.done) continue; const d = Math.hypot(m.x - x, m.z - z); if (d < bd) { bd = d; best = m; } } return best; }
  whirl(x: number, z: number, r: number, life: number, dmg: number, side: number) { const w = this.whirls.find((q) => !q.on); if (!w) return; w.on = true; w.x = x; w.z = z; w.r = r; w.t = 0; w.life = life; w.dmg = dmg; w.side = side; }
  ring(x: number, z: number, r0: number, r1: number, life: number, color: number, fixed = false) { const q = this.rings.find((k) => !k.on); if (!q) return; q.on = true; q.x = x; q.z = z; q.r0 = r0; q.r1 = r1; q.t = 0; q.life = life; q.color = color; q.fixed = fixed; }

  update(dt: number) {
    const G = this.g, W = G.world, P = G.me;
    const mag = G.magnetR();
    for (const l of this.loot) {
      if (!l.on) continue;
      l.t += dt; l.spin += dt * (l.kind === "coin" ? 4 : 0.6);
      const wy = W.waterY(l.x, l.z) + (l.kind === "coin" ? 0.5 : l.kind === "plank" ? 0.05 : 0.3);
      if (l.y > wy + 0.05 || l.vy > 0) { l.vy -= 16 * dt; l.y += l.vy * dt; if (l.y < wy) { l.y = wy; l.vy = 0; } } else l.y += (wy - l.y) * Math.min(1, dt * 5);
      l.x += l.vx * dt; l.z += l.vz * dt; l.vx *= Math.max(0, 1 - dt * 1.2); l.vz *= Math.max(0, 1 - dt * 1.2);
      if (l.kind === "plank") { if (l.t > 9) l.on = false; continue; }
      if (l.t > l.life || l.z < P.z - 220) { l.on = false; continue; }
      const dx = P.x - l.x, dz = P.z - l.z, d = Math.hypot(dx, dz);
      if (l.t > 0.6 && d < mag) { const k = (1 - d / mag) * 40 + 8; l.x += (dx / d) * k * dt; l.z += (dz / d) * k * dt; }
      if (l.t > 0.4 && d < P.r + 2.2) { l.on = false; G.collect(l.kind, l.value, l.power, l.x, l.y, l.z); }
    }
    for (const t of this.towers) {
      if (!t.on) continue;
      t.t += dt;
      if (t.dead) continue;
      t.reload -= dt;
      const d = Math.hypot(P.x - t.x, P.z - t.z);
      if (t.reload <= 0 && d < (G.mode === "attract" ? 90 : 120) && !G.cineHolds()) {
        t.reload = 3.2 + Math.random() * 1.8 - Math.min(1.2, G.diff * 0.12);
        G.towerFire(t);
      }
    }
    for (const m of this.marks) {
      if (!m.on) continue;
      m.t += dt;
      if (m.done) { if (m.t > 3) m.on = false; continue; }
      const d = Math.hypot(P.x - m.x, P.z - m.z);
      if (d < 11 && P.alive) { m.prog = Math.min(1, m.prog + dt / 3.2); if (m.prog >= 1) { m.done = true; m.t = 0; G.markHauled(m.x, m.z); } }
      else m.prog = Math.max(0, m.prog - dt * 0.15);
    }
    for (const w of this.whirls) {
      if (!w.on) continue;
      w.t += dt; if (w.t > w.life) { w.on = false; continue; }
      G.whirlPull(w.x, w.z, w.r, w.dmg, w.side, dt);
      if (Math.random() < dt * 30) { const a = Math.random() * 6.28, r = w.r * (0.3 + Math.random() * 0.8); G.puffs.spawn(w.x + Math.sin(a) * r, W.waterY(w.x, w.z) + 0.2, w.z + Math.cos(a) * r, Math.cos(a) * r * 0.6, 0.4, -Math.sin(a) * r * 0.6, 1.2, 1.2, 2.4, 0xeef8ff, 0.4); }
    }
    for (const r of this.rings) { if (!r.on) continue; r.t += dt; if (r.t > r.life) r.on = false; }
  }
  draw() {
    const W = this.g.world, t = this.g.time;
    for (const b of [this.bCoin, this.bBarrel, this.bChest, this.bBottle, this.bHeart, this.bPlank, this.bMark, this.bRing, this.bWhirl]) b.begin();
    this.bTower?.begin(); this.bRubble?.begin();
    for (const l of this.loot) {
      if (!l.on) continue;
      const bob = Math.sin(t * 2 + l.spin) * 0.1, fade = l.kind === "plank" ? Math.max(0, 1 - Math.max(0, l.t - 7) / 2) : 1;
      switch (l.kind) {
        case "coin": this.bCoin.add(l.x, l.y + bob + 0.3, l.z, 1.1, l.spin, 0, 0); break;
        case "barrel": this.bBarrel.add(l.x, l.y + bob, l.z, 1.1, l.spin * 0.3, 0, Math.sin(t + l.spin) * 0.3); break;
        case "chest": this.bChest.add(l.x, l.y + bob - 0.2, l.z, 1.3, l.spin * 0.2, Math.sin(t * 1.3) * 0.1, 0); break;
        case "bottle": { tc.set(powerOf(l.power).color); this.bBottle.add(l.x, l.y + bob + 0.2, l.z, 1.3, l.spin * 0.5, 0.5 + Math.sin(t * 2) * 0.2, 0, tc, tc); break; }
        case "heart": this.bHeart.add(l.x, l.y + bob + 0.6, l.z, 1.3, l.spin, 0, 0); break;
        case "plank": this.bPlank.add(l.x, l.y, l.z, fade, l.spin, 0, Math.sin(l.spin) * 0.2); break;
      }
    }
    for (const k of this.g.kegsOn()) if (k.on) this.bBarrel.add(k.x, W.waterY(k.x, k.z) + 0.2 + Math.sin(t * 3 + k.x) * 0.1, k.z, 1.3, k.t, 0, Math.sin(t * 2 + k.z) * 0.3, undefined, undefined, 0, 1.5, 0.8, 0.5);
    for (const T of this.towers) {
      if (!T.on) continue;
      if (!T.dead) this.bTower?.add(T.x, T.y, T.z, 1, Math.atan2(this.g.me.x - T.x, this.g.me.z - T.z), 0, 0, undefined, undefined, 0, 1 + (T.hp < T.max * 0.3 ? 0.4 : 0), 1, 1);
      else { const k = Math.min(1, T.t / 1.2); this.bRubble?.add(T.x, T.y - k * 0.5, T.z, 1, 0, 0, 0); if (T.t < 1.2) this.bTower?.add(T.x, T.y - k * 9, T.z, 1, 0, k * 0.4, k * 0.3); }
    }
    for (const m of this.marks) {
      if (!m.on) continue;
      const y = W.waterY(m.x, m.z);
      if (!m.done) { this.bMark.add(m.x, y + Math.sin(t * 2) * 0.15, m.z, 1.3, t * 0.5, 0, 0); tc.setHex(0xffd23a).multiplyScalar(0.45 + Math.sin(t * 4) * 0.15); this.bRing.add(m.x, y + 0.25, m.z, 11, 0, 0, 0, undefined, undefined, 0, tc.r, tc.g, tc.b); if (m.prog > 0) { tc2.setHex(0x7cff8a).multiplyScalar(0.8); this.bRing.add(m.x, y + 0.3, m.z, 11 * m.prog, 0, 0, 0, undefined, undefined, 0, tc2.r, tc2.g, tc2.b); } }
      else if (m.t < 2) this.bChest.add(m.x, y + Math.min(2.5, m.t * 3), m.z, 1.6, t, 0, 0);
    }
    for (const w of this.whirls) {
      if (!w.on) continue;
      const y = W.waterY(w.x, w.z) + 0.2, a = Math.min(1, w.t * 2, (w.life - w.t) * 2);
      for (let k = 0; k < 3; k++) { tc.set(w.side === 0 ? "#bfe8ff" : "#7ae8ff").multiplyScalar(0.35 * a); this.bWhirl.add(w.x, y + k * 0.05, w.z, w.r * (1 - k * 0.28), -t * (2.4 + k), 0, 0, undefined, undefined, 0, tc.r, tc.g, tc.b); }
    }
    for (const r of this.rings) {
      if (!r.on) continue;
      const u = r.t / r.life, rr = r.fixed ? r.r1 : r.r0 + (r.r1 - r.r0) * (1 - (1 - u) * (1 - u)), a = r.fixed ? 0.55 + Math.sin(r.t * 14) * 0.25 : 1 - u;
      tc.setHex(r.color).multiplyScalar(a);
      this.bRing.add(r.x, W.waterY(r.x, r.z) + 0.3, r.z, rr, 0, 0, 0, undefined, undefined, 0, tc.r, tc.g, tc.b);
    }
    for (const b of [this.bCoin, this.bBarrel, this.bChest, this.bBottle, this.bHeart, this.bPlank, this.bMark, this.bRing, this.bWhirl]) b.end();
    this.bTower?.end(); this.bRubble?.end();
  }
  dispose() {
    for (const b of [this.bCoin, this.bBarrel, this.bChest, this.bBottle, this.bHeart, this.bPlank, this.bMark, this.bRing, this.bWhirl]) b.dispose();
    this.bTower?.dispose(); this.bRubble?.dispose(); this.mat.dispose(); this.land.dispose(); this.ringMat.dispose();
  }
}
