// Flarepoint Heroes — the camera. In play it is your eyes: first person, at eye height, bobbing a little as you run,
// dipping when you land, kicking up with each shot and zooming when you aim down the sights. Between, it plays
// cinematic shots: points it moves through (a position, a spot to look at, a lens and a roll), each eased in and held,
// then it hands back to your eyes — the fly-over of the arena before a match, the kill-cam that shows who took you
// down, the slow orbit round the final takedown and the win, the Warden's entrance. Shakes for blasts and hits, a
// punch-in for big moments and a slow-motion factor live here too.
import * as THREE from "three";
import { clamp, lerp } from "./core";

export interface Shot { pos: THREE.Vector3; look: THREE.Vector3; fov: number; roll: number }
interface Queued { to: Shot; dur: number; hold: number; t: number; from: Shot | null; ease: "io" | "out" | "lin" }

const smooth = (t: number) => t * t * (3 - 2 * t);
const outE = (t: number) => 1 - (1 - t) * (1 - t);
const copy = (s: Shot): Shot => ({ pos: s.pos.clone(), look: s.look.clone(), fov: s.fov, roll: s.roll });
const _v = new THREE.Vector3();

export class FpCam {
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

/** your eyes in first person: where they are this frame (with the bob, the landing dip and the gun's kick) */
export class Eyes {
  readonly shot: Shot = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 74, roll: 0 };
  private bobT = 0; private bob = 0; private dip = 0; private dipV = 0;
  kickP = 0; kickY = 0; private roll = 0;
  land(k: number) { this.dipV -= k; }
  kick(p: number, y: number) { this.kickP += p; this.kickY += y; }
  update(dt: number, x: number, y: number, z: number, yaw: number, pitch: number, speed: number, ground: boolean, zoom: number, strafe: number, aspect: number) {
    const run = ground ? Math.min(1, speed / 6) : 0;
    this.bobT += dt * (6 + speed * 1.2) * (run > 0.05 ? 1 : 0);
    this.bob += (run - this.bob) * Math.min(1, dt * 8);
    // a spring for the landing dip
    this.dipV += -this.dip * 140 * dt - this.dipV * 14 * dt;
    this.dip += this.dipV * dt;
    // the gun's kick settles back
    this.kickP *= Math.exp(-dt * 11); this.kickY *= Math.exp(-dt * 11);
    this.roll += (-strafe * 0.018 - this.roll) * Math.min(1, dt * 6);
    const by = Math.abs(Math.sin(this.bobT)) * 0.045 * this.bob, bx = Math.cos(this.bobT) * 0.025 * this.bob;
    const yw = yaw + this.kickY, pt = clamp(pitch + this.kickP, -1.45, 1.45);
    const cp = Math.cos(pt);
    const rx = Math.cos(yw), rz = -Math.sin(yw);
    this.shot.pos.set(x + rx * bx, y + by + this.dip, z + rz * bx);
    this.shot.look.set(this.shot.pos.x - Math.sin(yw) * cp, this.shot.pos.y + Math.sin(pt), this.shot.pos.z - Math.cos(yw) * cp);
    // portrait phones see less across: a wider lens
    const base = aspect < 1 ? 82 : aspect < 1.5 ? 76 : 72;
    this.shot.fov = base / zoom;
    this.shot.roll = this.roll;
    return this.shot;
  }
}
