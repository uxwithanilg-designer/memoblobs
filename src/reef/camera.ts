// Chomp Reef — the cinematic camera. It follows your fish from the side, looking a little ahead of where you swim
// and pulling back as you grow; it leans a touch with your speed, punches in on big bites, shakes on hits, slows
// time for the big moments and plays scripted shots: the stage's swoop down from the surface, the boss reveal, a
// half orbit round your fish when you grow a size, the pull-back when a stage is cleared. It never leaves the sea.
import type * as THREE from "three";
import { clamp, smooth } from "./core";

interface Shot { x: number; y: number; dist: number; yaw: number; pitch: number; move: number; hold: number; t: number }

export class Cam3 {
  x = 0; y = 0; dist = 20; yaw = 0; pitch = 0.1;
  shake = 0; slow = 1; private slowT = 0; private slowTo = 1; private punch = 0;
  private shots: Shot[] = [];
  private spinT = 0; private spinDur = 0; private spinAng = 0;
  box = { x0: 0, x1: 200, y0: -60, y1: 0 };
  fov = 45;
  private sx = 0; private sy = 0;

  shot(x: number, y: number, dist: number, move: number, hold: number, yaw = 0, pitch = 0.1) { this.shots.push({ x, y, dist, yaw, pitch, move, hold, t: 0 }); }
  clearShots() { this.shots.length = 0; }
  get busy() { return this.shots.length > 0; }
  cut(x: number, y: number, dist: number, yaw = 0, pitch = 0.1) { this.x = x; this.y = y; this.dist = dist; this.yaw = yaw; this.pitch = pitch; }
  kick(s: number) { this.shake = Math.max(this.shake, s); }
  punchIn(k: number) { this.punch = Math.max(this.punch, k); }
  slowMo(k: number, sec: number) { this.slowTo = k; this.slowT = sec; }
  /** a half orbit round the target and back */
  spin(ang: number, sec: number) { this.spinAng = ang; this.spinDur = sec; this.spinT = 0; }

  update(dt: number, fx: number, fy: number, vx: number, vy: number, want: number, aspect: number) {
    if (this.slowT > 0) { this.slowT -= dt; this.slow += (this.slowTo - this.slow) * Math.min(1, dt * 12); }
    else this.slow += (1 - this.slow) * Math.min(1, dt * 5);
    this.punch = Math.max(0, this.punch - dt * 0.9);
    const sh = this.shots[0];
    let yawWant = 0, pitchWant = 0.1;
    if (sh) {
      sh.t += dt;
      const k = smooth(clamp(sh.t / Math.max(0.01, sh.move), 0, 1));
      const rate = Math.min(1, dt * (1.8 + 6 * k));
      this.x += (sh.x - this.x) * rate; this.y += (sh.y - this.y) * rate;
      this.dist += (sh.dist - this.dist) * Math.min(1, dt * 2.6);
      yawWant = sh.yaw; pitchWant = sh.pitch;
      if (sh.t >= sh.move + sh.hold) this.shots.shift();
    } else {
      const tx = fx + clamp(vx * 0.45, -5, 5), ty = fy + clamp(vy * 0.3, -3, 3);
      const r = Math.min(1, dt * 3.2);
      this.x += (tx - this.x) * r; this.y += (ty - this.y) * r;
      this.dist += (want * (1 - this.punch * 0.2) - this.dist) * Math.min(1, dt * 2);
      yawWant = clamp(-vx * 0.006, -0.07, 0.07);
      pitchWant = 0.1 + clamp(-vy * 0.004, -0.05, 0.05);
    }
    if (this.spinDur > 0) {
      this.spinT += dt;
      const k = clamp(this.spinT / this.spinDur, 0, 1);
      yawWant += Math.sin(k * Math.PI) * this.spinAng;
      if (k >= 1) this.spinDur = 0;
    }
    this.yaw += (yawWant - this.yaw) * Math.min(1, dt * 3);
    this.pitch += (pitchWant - this.pitch) * Math.min(1, dt * 3);
    // stay in the sea
    const halfH = this.dist * Math.tan((this.fov * Math.PI) / 360), halfW = halfH * aspect;
    const B = this.box;
    this.x = B.x1 - B.x0 > halfW * 2 ? clamp(this.x, B.x0 + halfW * 0.85, B.x1 - halfW * 0.85) : (B.x0 + B.x1) / 2;
    this.y = clamp(this.y, B.y0 + halfH * 0.75, B.y1 - halfH * 0.55);
    this.shake = Math.max(0, this.shake - dt * 2.4);
    const s = this.shake * this.shake * 0.6;
    this.sx = (Math.random() - 0.5) * s; this.sy = (Math.random() - 0.5) * s;
  }
  apply(cam: THREE.PerspectiveCamera) {
    const cx = this.x + this.sx, cy = this.y + this.sy;
    cam.position.set(cx + Math.sin(this.yaw) * this.dist, cy + Math.sin(this.pitch) * this.dist, Math.cos(this.yaw) * Math.cos(this.pitch) * this.dist);
    cam.lookAt(cx, cy, 0);
    if (cam.fov !== this.fov) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }
}
