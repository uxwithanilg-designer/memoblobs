// Hushwater — the camera. In play it is your eyes: first person, bobbing as you walk and harder as you sprint, dipping
// when you land, low at the water's surface when you swim (going under for a moment when you fall in), rising as
// you climb out; in a Hunt, the Murk's eyes, just over the water. Between, it plays cinematic shots: points it moves
// through (a position, a spot to look at, a lens and a roll), each eased in and held, then it hands back to your
// eyes — the fly-over of the flooded room before a stage, the grab when the Murk takes you, the ride down the
// waterslide, the Deep rising. Shakes, a punch-in for big moments and slow motion live here too.
import * as THREE from "three";
import { clamp, lerp } from "./core";

export interface Shot { pos: THREE.Vector3; look: THREE.Vector3; fov: number; roll: number }
interface Queued { to: Shot; dur: number; hold: number; t: number; from: Shot | null; ease: "io" | "out" | "lin" }

const smooth = (t: number) => t * t * (3 - 2 * t);
const outE = (t: number) => 1 - (1 - t) * (1 - t);
const copy = (s: Shot): Shot => ({ pos: s.pos.clone(), look: s.look.clone(), fov: s.fov, roll: s.roll });
const _v = new THREE.Vector3();

export class HwCam {
  /** where the camera is now (what was rendered) */
  cur: Shot = { pos: new THREE.Vector3(0, 5, 8), look: new THREE.Vector3(0, 0, 0), fov: 60, roll: 0 };
  private q: Queued[] = [];
  private back = 0; private backT = 0; private backFrom: Shot | null = null;
  private shakeK = 0; private shakeT = 0;
  slow = 1; private slowT = 0; private slowTo = 1;
  private punch = 0;
  get busy() { return this.q.length > 0; }

  cut(s: Shot) { this.q = []; this.cur = copy(s); this.backFrom = null; this.q.push({ to: copy(s), dur: 0, hold: 0, t: 0, from: copy(s), ease: "lin" }); }
  shot(s: Shot, dur: number, hold = 0, ease: Queued["ease"] = "io") { this.q.push({ to: copy(s), dur, hold, t: 0, from: null, ease }); }
  clearShots() { this.q = []; this.backFrom = null; this.back = 0; }
  release(sec = 0.5) { if (!this.q.length) return; this.q = []; this.backFrom = copy(this.cur); this.back = sec; this.backT = 0; }
  kick(k: number) { this.shakeK = Math.max(this.shakeK, k); this.shakeT = 0; }
  punchIn(k: number) { this.punch = Math.max(this.punch, k); }
  slowMo(k: number, sec: number) { this.slowTo = k; this.slowT = sec; }

  update(dt: number, eyes: Shot, cam: THREE.PerspectiveCamera) {
    if (this.slowT > 0) { this.slowT -= dt; this.slow += (this.slowTo - this.slow) * Math.min(1, dt * 10); } else this.slow += (1 - this.slow) * Math.min(1, dt * 4);
    let s: Shot;
    if (this.q.length) {
      const h = this.q[0];
      if (!h.from) h.from = copy(this.cur);
      h.t += dt;
      const k = h.dur <= 0 ? 1 : clamp(h.t / h.dur, 0, 1), e = h.ease === "io" ? smooth(k) : h.ease === "out" ? outE(k) : k;
      s = { pos: h.from.pos.clone().lerp(h.to.pos, e), look: h.from.look.clone().lerp(h.to.look, e), fov: lerp(h.from.fov, h.to.fov, e), roll: lerp(h.from.roll, h.to.roll, e) };
      if (h.t >= h.dur + h.hold) {
        this.q.shift();
        if (!this.q.length) { this.backFrom = copy(s); this.back = 0.7; this.backT = 0; }
      }
    } else if (this.backFrom && this.backT < this.back) {
      this.backT += dt;
      const e = smooth(clamp(this.backT / this.back, 0, 1));
      s = { pos: this.backFrom.pos.clone().lerp(eyes.pos, e), look: this.backFrom.look.clone().lerp(eyes.look, e), fov: lerp(this.backFrom.fov, eyes.fov, e), roll: lerp(this.backFrom.roll, eyes.roll, e) };
    } else { this.backFrom = null; s = eyes; }
    this.cur = s;
    this.shakeT += dt;
    const sk = this.shakeK * Math.exp(-this.shakeT * 5);
    if (sk < 0.002) this.shakeK = 0;
    this.punch = Math.max(0, this.punch - dt * 1.6);
    cam.position.copy(s.pos);
    if (sk > 0) cam.position.add(_v.set(Math.sin(this.shakeT * 53) * sk * 0.16, Math.sin(this.shakeT * 67 + 1) * sk * 0.12, Math.cos(this.shakeT * 59) * sk * 0.16));
    cam.up.set(0, 1, 0);
    cam.lookAt(s.look);
    if (s.roll !== 0) cam.rotateZ(s.roll);
    const fov = s.fov * (1 - this.punch * 0.14);
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
}

/** your eyes in first person: where they are this frame */
export class Eyes {
  readonly shot: Shot = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 74, roll: 0 };
  private bobT = 0; private bob = 0; private dip = 0; private dipV = 0; private roll = 0; private swimK = 0; private sprintK = 0;
  land(k: number) { this.dipV -= k; }
  /** x,y,z: the eye point; mode 0 on foot, 1 swimming, 2 climbing */
  update(dt: number, x: number, y: number, z: number, yaw: number, pitch: number, speed: number, ground: boolean, swim: number, sprint: boolean, strafe: number, aspect: number) {
    const run = ground ? Math.min(1, speed / 4.4) : 0;
    this.swimK += (swim - this.swimK) * Math.min(1, dt * 4);
    this.sprintK += ((sprint && run > 0.5 ? 1 : 0) - this.sprintK) * Math.min(1, dt * 4);
    this.bobT += dt * (ground ? 6.5 + speed * 1.4 : swim > 0.5 ? 2.6 : 0) * (run > 0.05 || swim > 0.5 ? 1 : 0);
    this.bob += (Math.max(run, this.swimK * 0.6) - this.bob) * Math.min(1, dt * 8);
    this.dipV += -this.dip * 150 * dt - this.dipV * 14 * dt;
    this.dip += this.dipV * dt;
    this.roll += (-strafe * 0.022 - this.roll) * Math.min(1, dt * 6);
    const sw = this.swimK;
    const by = (Math.abs(Math.sin(this.bobT)) * 0.05 * (1 + this.sprintK * 0.5)) * this.bob * (1 - sw) + Math.sin(this.bobT) * 0.035 * sw;
    const bx = Math.cos(this.bobT) * 0.028 * this.bob * (1 + this.sprintK * 0.4);
    const pt = clamp(pitch, -1.45, 1.45), cp = Math.cos(pt);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    this.shot.pos.set(x + rx * bx, y + by + this.dip, z + rz * bx);
    this.shot.look.set(this.shot.pos.x - Math.sin(yaw) * cp, this.shot.pos.y + Math.sin(pt), this.shot.pos.z - Math.cos(yaw) * cp);
    // portrait phones see less across: a wider lens; sprinting widens it a touch
    const base = aspect < 1 ? 84 : aspect < 1.5 ? 78 : 72;
    this.shot.fov = base + this.sprintK * 5;
    this.shot.roll = this.roll + Math.sin(this.bobT * 0.5) * 0.02 * sw;
    return this.shot;
  }
}
