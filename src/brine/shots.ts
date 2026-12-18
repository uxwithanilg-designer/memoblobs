// Brinefire Corsairs' cannon fire: round shot, chain, grape, firebrands, frost cores, powder bombs, thunder and starfall
// shot, enemy balls, mortar shells, sea monster spit and lava bombs. Every ball flies a real arc under gravity from the
// gun's muzzle, smokes or glows along its way, and ends in a hull (splinters and fire), a fort tower, a sea monster, a
// rock or the sea (a tall white splash). Balls live in a fixed pool and are drawn as one instanced mesh.
import * as THREE from "three";
import type { Game } from "./game";
import { Batch } from "./batch";
import { ALLY, FOE_SIDE } from "./fleet";
import type { ShotId } from "./gear";

export type BallKind = ShotId | "foe" | "mortar" | "spit" | "lava" | "ghost" | "frostbreath";
export interface Ball { on: boolean; kind: BallKind; side: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; dmg: number; splash: number; slow: number; burn: number; chain: number; t: number; grav: number; color: number; big: number }
export const PLAYER = 2;
const COL: Record<BallKind, number> = { iron: 0x2a2a30, chain: 0x7a7a88, grape: 0x8a8a92, fire: 0xff7a2a, frost: 0x7ae8ff, bomb: 0x1a1a1a, thunder: 0xffe14a, star: 0xff8aff, foe: 0x2a2a30, mortar: 0x3a3436, spit: 0x7aff9a, lava: 0xff5a1a, ghost: 0x6affc0, frostbreath: 0xbff4ff };
const GLOW = new Set<BallKind>(["fire", "frost", "thunder", "star", "spit", "lava", "ghost", "frostbreath"]);
const tq = new THREE.Color();

export class Shots {
  readonly balls: Ball[] = [];
  private mesh: Batch;
  constructor(private g: Game, parent: THREE.Object3D, cap = 420) {
    for (let i = 0; i < cap; i++) this.balls.push({ on: false, kind: "iron", side: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, dmg: 0, splash: 0, slow: 0, burn: 0, chain: 0, t: 0, grav: 18, color: 0, big: 1 });
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.6 });
    this.mesh = new Batch(new THREE.IcosahedronGeometry(0.22, 1), m, cap, parent);
  }
  clear() { for (const b of this.balls) b.on = false; }
  /** fire one ball from (x, y, z) to land at (tx, ty, tz) after `time` seconds */
  fire(side: number, kind: BallKind, x: number, y: number, z: number, tx: number, ty: number, tz: number, time: number, dmg: number, o: { splash?: number; slow?: number; burn?: number; chain?: number; grav?: number; big?: number } = {}) {
    const b = this.balls.find((q) => !q.on); if (!b) return null;
    const g = o.grav ?? 18;
    b.on = true; b.kind = kind; b.side = side; b.x = x; b.y = y; b.z = z; b.t = 0; b.grav = g;
    b.vx = (tx - x) / time; b.vz = (tz - z) / time; b.vy = (ty - y) / time + 0.5 * g * time;
    b.dmg = dmg; b.splash = o.splash ?? 1.4; b.slow = o.slow ?? 0; b.burn = o.burn ?? 0; b.chain = o.chain ?? 0; b.big = o.big ?? 1; b.color = COL[kind];
    return b;
  }
  update(dt: number) {
    const G = this.g, W = G.world, F = G.fleet;
    for (const b of this.balls) {
      if (!b.on) continue;
      b.t += dt; b.vy -= b.grav * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (GLOW.has(b.kind)) { if (Math.random() < dt * 60) G.glow.spawn(b.x, b.y, b.z, 0, 0, 0, 0.25, 0.9 * b.big, 0.2, b.color, 0.9); }
      else if (Math.random() < dt * 22) G.puffs.spawn(b.x, b.y, b.z, 0, 0.3, 0, 0.5, 0.25 * b.big, 0.8 * b.big, 0xd8d4cc, 0.35);
      if (b.t > 8) { b.on = false; continue; }
      let hit = false;
      if (b.kind !== "mortar" && b.kind !== "lava") {
        // ships: the player's balls hit the enemy, the enemy's hit you and the merchant
        if (b.side === PLAYER) {
          for (const s of F.ships) {
            if (!s.on || s.sink > 0 || s.side !== FOE_SIDE) continue;
            if (this.inHull(b, s.x, s.y, s.z, s.yaw, s.len, s.beam)) { G.ballHitShip(b, s); hit = true; break; }
          }
          if (!hit) hit = G.ballHitOther(b);
        } else {
          const P = G.me;
          if (this.inHull(b, P.x, P.y, P.z, P.yaw, P.len, P.beam)) { G.ballHitMe(b); hit = true; }
          else for (const s of F.ships) { if (!s.on || s.sink > 0 || s.side !== ALLY) continue; if (this.inHull(b, s.x, s.y, s.z, s.yaw, s.len, s.beam)) { F.hit(s, b.dmg, b.x, b.z); G.splinters(b.x, b.y, b.z, 6); hit = true; break; } }
        }
      }
      if (hit) { b.on = false; continue; }
      // the sea or a rock
      const wy = W.waterY(b.x, b.z);
      if (b.y < wy) { b.on = false; G.ballLanded(b, wy); continue; }
    }
  }
  private inHull(b: Ball, x: number, y: number, z: number, yaw: number, len: number, beam: number) {
    const dx = b.x - x, dz = b.z - z; if (dx * dx + dz * dz > len * len * 0.3) return false;
    const c = Math.cos(yaw), s = Math.sin(yaw), lz = dx * s + dz * c, lx = dx * c - dz * s;
    return Math.abs(lz) < len * 0.5 && Math.abs(lx) < beam * 0.55 + 0.25 && b.y > y - 1 && b.y < y + 3.2;
  }
  draw() {
    const B = this.mesh; B.begin();
    for (const b of this.balls) { if (!b.on) continue; tq.setHex(b.color); const gl = GLOW.has(b.kind) ? 2.2 : 1; B.add(b.x, b.y, b.z, (b.kind === "mortar" || b.kind === "lava" ? 1.7 : b.kind === "grape" ? 0.6 : 1) * b.big, 0, 0, 0, undefined, undefined, 0, tq.r * gl, tq.g * gl, tq.b * gl); }
    B.end();
  }
  dispose() { (this.mesh.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}
