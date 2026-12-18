// Afterglow Drive: the train. A train runs the elevated loop on top of the city wall all the time, horn blaring at the
// corners. In a Rail Heist it's the rival crew's armored train: plated wagons with gun turrets and a gold strip, full
// of cash. Shoot the wagons off it one by one (each one bursts and rains cash bags onto the street below); when a
// whole train is gone, the next one comes round.
import { RAIL_LEN, RAIL_Y, railAt } from "./city";
import { explode, fireShot } from "./combat";
import { clamp } from "./rng";
import type { Game } from "./game";

const O = { x: 0, z: 0, yaw: 0 };
export const WAGON_L = 12, LOCO_L = 14, GAP = 1.2;
export interface Wagon { hp: number; max: number; x: number; z: number; yaw: number; flash: number; cd: number; alive: boolean; aim: number }

export class Train {
  s = 0; speed = 19; wagons: Wagon[] = []; armored = false; locoX = 0; locoZ = 0; locoYaw = 0; private hornT = 6; private rumbleT = 0; private respawnT = 0; private n = 6;
  constructor(private g: Game) { for (let k = 0; k < 8; k++) this.wagons.push({ hp: 1, max: 1, x: 0, z: 0, yaw: 0, flash: 0, cd: 2, alive: true, aim: 0 }); }
  /** a plain passenger train (most of the time) or the armored heist train (a Rail Heist) */
  reset(armored: boolean, hp: number, n: number, nearX: number, nearZ: number) {
    this.armored = armored; this.n = clamp(n, 3, 8);
    // start it a little way round the loop from you, so you see it coming
    let best = 0, bd = Infinity;
    for (let s = 0; s < RAIL_LEN; s += 20) { railAt(s, O); const d = Math.hypot(O.x - nearX, O.z - nearZ); if (d < bd) { bd = d; best = s; } }
    this.s = best - 260;
    for (let k = 0; k < this.wagons.length; k++) { const w = this.wagons[k]; w.alive = k < this.n; w.hp = w.max = hp; w.flash = 0; w.cd = 2 + k * 0.4; }
    this.speed = armored ? 21 : 17; this.respawnT = 0;
    this.paint();
  }
  private paint() {
    const g = this.g, gc = g.plan.gangCity;
    const body = this.armored ? gc.gangA : g.cityDef.style === "future" || g.cityDef.style === "neon" ? "#e8eef8" : "#d84a3a", trim = this.armored ? gc.gangB : "#f4f2ec";
    g.locoP.paint(0, body, trim);
    for (let k = 0; k < 8; k++) g.wagonP.paint(k, this.armored ? "#3a4048" : g.cityDef.style === "future" ? "#c8d4e8" : "#e8e4dc", trim);
  }
  get aliveCount() { let n = 0; for (let k = 0; k < this.n; k++) if (this.wagons[k].alive) n++; return n; }
  update(dt: number) {
    const g = this.g, h = g.hero;
    this.s += this.speed * dt;
    railAt(this.s, O); this.locoX = O.x; this.locoZ = O.z; this.locoYaw = O.yaw;
    g.locoP.place(0, O.x, RAIL_Y, O.z, O.yaw);
    for (let k = 0; k < 8; k++) {
      const w = this.wagons[k];
      if (k >= this.n || !w.alive) { g.wagonP.place(k, 0, -500, 0, 0, 0, 0, 0.001); continue; }
      railAt(this.s - LOCO_L / 2 - GAP - WAGON_L / 2 - k * (WAGON_L + GAP), O);
      w.x = O.x; w.z = O.z; w.yaw = O.yaw; w.flash = Math.max(0, w.flash - dt * 5);
      g.wagonP.place(k, w.x, RAIL_Y, w.z, w.yaw);
      g.wagonP.effects(k, w.flash, 0, 0, 0);
      // the heist train's turrets shoot at you
      if (this.armored && g.mode === "play") {
        const d = Math.hypot(h.x - w.x, h.z - w.z);
        w.aim = Math.atan2(h.x - w.x, h.z - w.z);
        if (d < 75) { w.cd -= dt; if (w.cd <= 0) { w.cd = 2.2 + Math.random() * 1.4; const sp = 70, y = RAIL_Y + 4.8, tt = d / sp, tx = h.x + h.vx * tt * 0.6, tz = h.z + h.vz * tt * 0.6, dx = tx - w.x, dy = h.y + 1 - y, dz = tz - w.z, dl = Math.hypot(dx, dy, dz) || 1; for (let q = 0; q < 3; q++) fireShot(g, w.x, y, w.z, (dx / dl + (Math.random() - 0.5) * 0.05) * sp, (dy / dl) * sp, (dz / dl + (Math.random() - 0.5) * 0.05) * sp, 2.6 * g.phase.heat, false, 0, 0, 0, 1, 0, 0xff6a4a, 0.32, 1.6 + q * 0.04); g.snd("enemy_mg", w.x, w.z, 0.5); } }
      }
    }
    g.locoP.commit(); g.wagonP.commit();
    // sounds: the rumble when it's near, the horn now and then
    const d = Math.hypot(h.x - this.locoX, h.z - this.locoZ);
    this.rumbleT -= dt; if (this.rumbleT <= 0 && d < 140) { this.rumbleT = 1.6; g.snd("train", this.locoX, this.locoZ, 0.7); }
    this.hornT -= dt; if (this.hornT <= 0) { this.hornT = 14 + Math.random() * 10; if (d < 220) g.snd("train_horn", this.locoX, this.locoZ, 0.9); }
    // all wagons gone: the next heist train comes round
    if (this.armored && this.aliveCount === 0) { this.respawnT += dt; if (this.respawnT > 7) { const hp = this.wagons[0].max; this.reset(true, hp, this.n, h.x, h.z); g.ev({ k: "radio", text: "Another armored train is coming round the loop!" }); } }
  }
  /** is a point inside a wagon (shots, blasts): its index or -1 */
  hit(x: number, y: number, z: number, pad: number): number {
    if (!this.armored || y < RAIL_Y - 1 - pad || y > RAIL_Y + 5.5 + pad) return -1;
    for (let k = 0; k < this.n; k++) {
      const w = this.wagons[k]; if (!w.alive) continue;
      const dx = x - w.x, dz = z - w.z, s = Math.sin(w.yaw), c = Math.cos(w.yaw), al = dx * s + dz * c, ac = dx * c - dz * s;
      if (Math.abs(al) < WAGON_L / 2 + pad && Math.abs(ac) < 1.6 + pad) return k;
    }
    return -1;
  }
  damage(k: number, dmg: number) {
    const w = this.wagons[k]; if (!w || !w.alive || !this.armored) return;
    w.hp -= dmg; w.flash = 1;
    if (w.hp <= 0) {
      w.alive = false; const g = this.g;
      explode(g, w.x, RAIL_Y + 2, w.z, 9, 0, true, true); explode(g, w.x + Math.sin(w.yaw) * 4, RAIL_Y + 2, w.z + Math.cos(w.yaw) * 4, 6, 0, true, false);
      // the cash rains down onto the street below
      for (let q = 0; q < 6; q++) { const a = Math.random() * 6.28, s = 3 + Math.random() * 6; g.addPick("bag", w.x, w.z, 30, null, Math.cos(a) * s, Math.sin(a) * s, 4, RAIL_Y + 2); }
      for (let q = 0; q < 10; q++) { const a = Math.random() * 6.28, s = 4 + Math.random() * 8; g.addPick("coin", w.x, w.z, 16, null, Math.cos(a) * s, Math.sin(a) * s, 6, RAIL_Y + 2); }
      g.wagonDown(w);
    }
  }
}
