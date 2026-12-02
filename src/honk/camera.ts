// Honk Out — the cinematic camera. It hangs over the street looking down at the lot you are clearing, framed so the
// whole lot, the pickup bays and the queue always fit the screen (phone or desktop). It drifts a little so the city
// feels alive, shakes on bumps and crashes, punches in on full cars, and plays scripted shots: the swoop in from the
// skyline when a stage starts, the dolly up the avenue to the next lot, the slow orbit when a stage is cleared.
import type * as THREE from "three";
import { angDiff, clamp, smooth } from "./core";

export interface View { tx: number; tz: number; dist: number; yaw: number; pitch: number }
interface Shot extends View { move: number; hold: number; t: number; from: View | null }

export class Cam {
  tx = 0; tz = 0; dist = 30; yaw = 0; pitch = 0.98;
  fov = 35;
  shake = 0; slow = 1; private slowT = 0; private slowTo = 1; private punch = 0;
  private shots: Shot[] = [];
  private spinT = 0; private spinDur = 0; private spinAng = 0; private spinOff = 0;
  private sx = 0; private sy = 0; private t = 0;

  shot(v: View, move: number, hold: number) { this.shots.push({ ...v, move, hold, t: 0, from: null }); }
  clearShots() { this.shots.length = 0; }
  get busy() { return this.shots.length > 0; }
  cut(v: View) { this.tx = v.tx; this.tz = v.tz; this.dist = v.dist; this.yaw = v.yaw; this.pitch = v.pitch; }
  kick(s: number) { this.shake = Math.max(this.shake, s); }
  punchIn(k: number) { this.punch = Math.max(this.punch, k); }
  slowMo(k: number, sec: number) { this.slowTo = k; this.slowT = sec; }
  /** swing round the target by `ang` and back over `sec` */
  spin(ang: number, sec: number) { this.spinAng = ang; this.spinDur = sec; this.spinT = 0; }

  update(dt: number, want: View, drift: boolean) {
    this.t += dt;
    if (this.slowT > 0) { this.slowT -= dt; this.slow += (this.slowTo - this.slow) * Math.min(1, dt * 12); }
    else this.slow += (1 - this.slow) * Math.min(1, dt * 5);
    this.punch = Math.max(0, this.punch - dt * 0.9);
    const sh = this.shots[0];
    if (sh) {
      if (!sh.from) sh.from = { tx: this.tx, tz: this.tz, dist: this.dist, yaw: this.yaw, pitch: this.pitch };
      sh.t += dt;
      const k = smooth(clamp(sh.t / Math.max(0.01, sh.move), 0, 1)), f = sh.from;
      this.tx = f.tx + (sh.tx - f.tx) * k; this.tz = f.tz + (sh.tz - f.tz) * k;
      this.dist = f.dist + (sh.dist - f.dist) * k;
      this.yaw = f.yaw + angDiff(f.yaw, sh.yaw) * k; this.pitch = f.pitch + (sh.pitch - f.pitch) * k;
      if (sh.t >= sh.move + sh.hold) this.shots.shift();
    } else {
      const r = Math.min(1, dt * 3);
      this.tx += (want.tx - this.tx) * r; this.tz += (want.tz - this.tz) * r;
      this.dist += (want.dist * (1 - this.punch * 0.12) - this.dist) * Math.min(1, dt * 2.4);
      const yw = want.yaw + (drift ? Math.sin(this.t * 0.21) * 0.045 : 0);
      this.yaw += angDiff(this.yaw, yw) * Math.min(1, dt * 1.6);
      this.pitch += (want.pitch + (drift ? Math.sin(this.t * 0.17) * 0.015 : 0) - this.pitch) * Math.min(1, dt * 2);
    }
    this.spinOff = 0;
    if (this.spinDur > 0) {
      this.spinT += dt;
      const k = clamp(this.spinT / this.spinDur, 0, 1);
      this.spinOff = Math.sin(k * Math.PI) * this.spinAng;
      if (k >= 1) this.spinDur = 0;
    }
    this.shake = Math.max(0, this.shake - dt * 2.6);
    const s = this.shake * this.shake * 0.5;
    this.sx = (Math.random() - 0.5) * s; this.sy = (Math.random() - 0.5) * s;
  }
  apply(cam: THREE.PerspectiveCamera) {
    const yaw = this.yaw + this.spinOff, cp = Math.cos(this.pitch);
    const x = this.tx + this.sx, z = this.tz + this.sy;
    cam.position.set(x + Math.sin(yaw) * cp * this.dist, Math.sin(this.pitch) * this.dist, z + Math.cos(yaw) * cp * this.dist);
    cam.lookAt(x, 0, z);
    if (cam.fov !== this.fov) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }
}

/** how far back the camera must sit so a ground box (half-width hw, depth d, things up to height ht) fits the screen */
export function fitDist(hw: number, depth: number, ht: number, pitch: number, aspect: number, fov: number, padTop = 0.84) {
  const tan = Math.tan((fov * Math.PI) / 360);
  const byW = hw / (tan * aspect * 0.94);
  const byH = (depth * Math.sin(pitch) + ht * Math.cos(pitch)) / 2 / (tan * padTop);
  return Math.max(byW, byH) * 1.04;
}
