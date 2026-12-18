// Umbra Legion's missiles: arrows and hexes from enemy archers and mages (and your shadow archers), the knight's
// sidearm bolts (crossbow bolts, seeking shadow orbs, rune arrows, cannon balls, soul repeater bolts, dragon fireballs,
// the eclipse orb), the boss's fire, skulls, rocks and webs. Each flies, seeks, pierces or bursts; all are drawn as two
// instanced meshes (wooden arrows, and glowing bolts tinted per shot) with glowing trails.
import * as THREE from "three";
import type { Game } from "./game";
import { FOE, SHADE, type Unit } from "./army";
import { arrowModel, boltModel } from "./models";
import { Batch } from "./rig";
import { swayMat } from "./mat";

export type ShotKind = "arrow" | "hex" | "bolt" | "orb" | "rune" | "ball" | "fire" | "eclipse" | "skull" | "rock" | "web" | "spit";
interface Shot {
  on: boolean; side: number; kind: ShotKind; x: number; y: number; z: number; vx: number; vy: number; vz: number; dmg: number; life: number;
  splash: number; pierce: number; homing: boolean; color: number; hits: number; lob: boolean; tx: number; tz: number; last: number; ownerShadow: boolean;
}
const COLOR: Record<ShotKind, number> = { arrow: 0xffffff, hex: 0xc84aff, bolt: 0xffe8b0, orb: 0xb48aff, rune: 0x4affd8, ball: 0x5a5a62, fire: 0xff7a2a, eclipse: 0xffd23a, skull: 0x7affb0, rock: 0x8a7a6a, web: 0xe8e8e8, spit: 0x4ad8ff };
const tc = new THREE.Color();

export class Shots {
  private list: Shot[] = [];
  private arrows: Batch; private bolts: Batch;
  constructor(private g: Game, parent: THREE.Object3D, time: { value: number }) {
    for (let i = 0; i < 160; i++) this.list.push({ on: false, side: 0, kind: "arrow", x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, dmg: 0, life: 0, splash: 0, pierce: 0, homing: false, color: 0xffffff, hits: 0, lob: false, tx: 0, tz: 0, last: -1, ownerShadow: false });
    this.arrows = new Batch(arrowModel(), swayMat(time), 80, parent);
    this.bolts = new Batch(boltModel(), new THREE.MeshBasicMaterial({ color: 0xffffff }), 100, parent);
  }
  clear() { for (const s of this.list) s.on = false; }
  /** a missile from (x, y, z) toward (tx, ty, tz) */
  fire(side: number, kind: ShotKind, x: number, y: number, z: number, tx: number, ty: number, tz: number, speed: number, dmg: number, o: { splash?: number; pierce?: number; homing?: boolean; lob?: boolean; spread?: number; shadow?: boolean } = {}) {
    const s = this.list.find((q) => !q.on); if (!s) return;
    const dy = ty - y; let dx = tx - x, dz = tz - z; const d = Math.hypot(dx, dy, dz) || 1;
    if (o.spread) { const a = (Math.random() - 0.5) * o.spread * 2, c = Math.cos(a), sn = Math.sin(a); const nx = dx * c - dz * sn, nz = dx * sn + dz * c; dx = nx; dz = nz; }
    s.on = true; s.side = side; s.kind = kind; s.x = x; s.y = y; s.z = z; s.dmg = dmg; s.splash = o.splash ?? 0; s.pierce = o.pierce ?? 0; s.homing = !!o.homing; s.hits = 0; s.lob = !!o.lob; s.tx = tx; s.tz = tz; s.last = -1; s.ownerShadow = !!o.shadow;
    s.color = COLOR[kind];
    if (s.lob) { const flat = Math.hypot(dx, dz) || 1, T = Math.max(0.6, flat / speed); s.vx = dx / T; s.vz = dz / T; s.vy = (ty - y) / T + 0.5 * 22 * T; s.life = T + 0.2; }
    else { s.vx = (dx / d) * speed; s.vy = (dy / d) * speed; s.vz = (dz / d) * speed; s.life = 2.6; }
  }
  /** an archer's or mage's shot (either army) */
  fromUnit(u: Unit, tx: number, tz: number, dmg: number) {
    const g = this.g, y = u.y + 1.3 * u.scale, ty = g.world.height(tx, tz) + 1.0;
    const shadow = u.side === SHADE;
    this.fire(u.side === FOE ? FOE : SHADE, u.kind === "mage" ? "hex" : "arrow", u.x + Math.sin(u.yaw) * 0.5, y, u.z + Math.cos(u.yaw) * 0.5, tx, ty, tz, u.kind === "mage" ? 15 : 24, dmg, { homing: u.kind === "mage", spread: 0.04, shadow });
  }
  update(dt: number) {
    const g = this.g, A = g.army;
    this.arrows.begin(); this.bolts.begin();
    for (const s of this.list) {
      if (!s.on) continue;
      s.life -= dt;
      if (s.homing && !s.lob) {
        let hx = 0, hz = 0, ok = false;
        if (s.side === FOE) { hx = g.kx; hz = g.kz; ok = g.kAlive; }
        else { const i = A.nearest(FOE, s.x, s.z, 12); if (i >= 0) { hx = A.units[i].x; hz = A.units[i].z; ok = true; } else if (g.boss.on) { hx = g.boss.x; hz = g.boss.z; ok = true; } }
        if (ok) { const sp = Math.hypot(s.vx, s.vz) || 1, dx = hx - s.x, dz = hz - s.z, d = Math.hypot(dx, dz) || 1, k = Math.min(1, dt * 3.2); s.vx += ((dx / d) * sp - s.vx) * k; s.vz += ((dz / d) * sp - s.vz) * k; }
      }
      if (s.lob) s.vy -= 22 * dt;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      const gy = g.world.height(s.x, s.z);
      let boom = s.life <= 0 || s.y < gy;
      if (!boom) boom = this.collide(s);
      if (boom) { this.burst(s); s.on = false; continue; }
      // draw: arrows fly along their velocity, bolts glow in their colour
      const yaw = Math.atan2(s.vx, s.vz), pitch = -Math.atan2(s.vy, Math.hypot(s.vx, s.vz));
      if (s.kind === "arrow") this.arrows.add(s.x, s.y, s.z, 1, yaw, pitch);
      else {
        tc.setHex(s.color);
        const sz = s.kind === "ball" || s.kind === "rock" ? 1.6 : s.kind === "fire" || s.kind === "eclipse" ? 2.2 : s.kind === "orb" || s.kind === "skull" ? 1.5 : 1;
        this.bolts.add(s.x, s.y, s.z, sz, yaw, pitch, tc.r * 2, tc.g * 2, tc.b * 2);
        if (Math.random() < dt * 40) g.glow.spawn(s.x, s.y, s.z, 0, 0, 0, 0.3, sz * 0.7, sz * 0.1, s.color, 0.8);
      }
    }
    this.arrows.end(); this.bolts.end();
  }
  /** returns true when the shot is spent */
  private collide(s: Shot) {
    const g = this.g, A = g.army;
    if (s.lob) return false;
    if (s.side === FOE) {
      if (g.kAlive && Math.hypot(g.kx - s.x, g.kz - s.z) < 0.75 && s.y < g.kY + 2.2) { g.hurtKnight(s.dmg, s.x - s.vx * 0.1, s.z - s.vz * 0.1, 1); if (s.kind === "web") g.slowKnight(1.6); return true; }
      if (g.items.cartOn && Math.hypot(g.items.cartX - s.x, g.items.cartZ - s.z) < 1.6) { g.items.hurtCart(s.dmg); return true; }
      const i = A.nearest(SHADE, s.x, s.z, 1.2);
      if (i >= 0) { A.hit(A.units[i], s.dmg, s.x - s.vx, s.z - s.vz, 1, 2); return true; }
      return false;
    }
    // ours: enemies, the boss, the totems
    if (g.boss.on && g.boss.hp > 0 && Math.hypot(g.boss.x - s.x, g.boss.z - s.z) < g.boss.r + 0.4 && s.y < g.boss.y + g.boss.h + 0.5) {
      g.boss.hit(s.dmg, s.x - s.vx, s.z - s.vz, s.ownerShadow ? 1 : 2);
      if (s.splash > 0) return true;
      if (s.hits++ >= s.pierce) return true;
    }
    const t = g.items.totemAt(s.x, s.z, 1.5);
    if (t >= 0) { g.items.hurtTotem(t, s.dmg); return true; }
    const i = A.nearest(FOE, s.x, s.z, 1.3, s.last);
    if (i >= 0) {
      const u = A.units[i];
      if (s.splash > 0) return true;
      A.hit(u, s.dmg, s.x - s.vx * 0.1, s.z - s.vz * 0.1, 1.4, s.ownerShadow ? 1 : 2);
      g.sparkAt(u.x, u.y + 1, u.z, s.color, 2);
      s.last = i;
      if (s.hits++ >= s.pierce) return true;
    }
    return false;
  }
  private burst(s: Shot) {
    const g = this.g;
    if (s.splash > 0) {
      g.aoe(s.side === FOE ? FOE : SHADE, s.x, s.z, s.splash, s.dmg, 4, s.kind === "fire" ? "fire" : "");
      g.boomAt(s.x, Math.max(s.y, g.world.height(s.x, s.z)), s.z, s.splash, s.color);
      g.sfxAt(s.kind === "fire" ? "bomb_fire" : s.kind === "eclipse" ? "burst" : "cannon", s.x, s.z, 0.5);
    } else if (s.lob) {
      // a boss's rock or a giant's boulder lands
      g.aoe(FOE, s.x, s.z, 2.6, s.dmg, 5, "");
      g.boomAt(s.x, g.world.height(s.x, s.z), s.z, 2.4, 0x8a7a6a);
      g.shakeAt(s.x, s.z, 0.35);
    } else g.sparkAt(s.x, s.y, s.z, s.color, 3);
  }
  dispose() { this.arrows.dispose(); this.bolts.dispose(); }
}
