// Blockbound — the camera. In play it is a chase camera: behind and above Kubo, gliding after it, looking a little
// ahead of where it runs, swinging round behind it when it turns (unless you've just dragged the view yourself), and
// rising and pulling back on big drops. Drag the right side of the screen (or the mouse) to orbit. Between, it plays
// cinematic shots: points it moves through (a position, a spot to look at, a lens and a roll), each eased in and held,
// then it hands back to the chase. Shakes for impacts, a punch-in for hits and a slow-motion factor live here too.
import * as THREE from "three";
import { angDiff, clamp, lerp } from "./core";

export interface Shot { pos: THREE.Vector3; look: THREE.Vector3; fov: number; roll: number }
interface Queued { to: Shot; dur: number; hold: number; t: number; from: Shot | null; ease: "io" | "out" | "lin" }

const smooth = (t: number) => t * t * (3 - 2 * t);
const outE = (t: number) => 1 - (1 - t) * (1 - t);
const copy = (s: Shot): Shot => ({ pos: s.pos.clone(), look: s.look.clone(), fov: s.fov, roll: s.roll });
const _v = new THREE.Vector3();

export class BdCam {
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

/** the chase rig: where the camera wants to be behind Kubo this frame */
export class Chase {
  yaw = 0; pitch = 0.42; dist = 7;
  private tx = 0; private ty = 0; private tz = 0; private gy = 0;
  private dragT = 9; private aheadX = 0; private aheadZ = 0;
  private yawV = 0;
  readonly eyes: Shot = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 60, roll: 0 };

  snap(x: number, y: number, z: number, yaw: number) { this.tx = x; this.ty = y; this.tz = z; this.gy = y; this.yaw = yaw; this.aheadX = this.aheadZ = 0; this.dragT = 9; this.yawV = 0; }
  drag(dx: number, dy: number, mouse: boolean) {
    const k = mouse ? 0.0052 : 0.0068;
    this.yaw -= dx * k;
    this.pitch = clamp(this.pitch + dy * k * 0.7, 0.12, 1.15);
    this.dragT = 0;
  }
  /** camera-relative stick → world direction */
  toWorld(sx: number, sy: number): [number, number] {
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    return [rx * sx + fx * sy, rz * sx + fz * sy];
  }
  update(dt: number, x: number, y: number, z: number, vx: number, vz: number, grounded: boolean, aspect: number, steer: boolean) {
    this.dragT += dt;
    const k = 1 - Math.exp(-dt * 9);
    this.tx += (x - this.tx) * k; this.tz += (z - this.tz) * k;
    // the height follows where Kubo stands, and only part of a jump (so the view doesn't bob)
    if (grounded) this.gy += (y - this.gy) * (1 - Math.exp(-dt * 5));
    else if (y < this.gy - 1.2) this.gy += (y + 1.2 - this.gy) * (1 - Math.exp(-dt * 6));
    const want = this.gy + clamp(y - this.gy, -3, 1.4) * 0.45;
    this.ty += (want - this.ty) * (1 - Math.exp(-dt * 7));
    const sp = Math.hypot(vx, vz);
    // swing round behind the way Kubo runs (gently; not when it runs at the camera, and not right after a drag)
    if (steer && sp > 1.5 && this.dragT > 1.4) {
      const run = Math.atan2(-vx, -vz);
      const d = angDiff(this.yaw, run);
      if (Math.abs(d) < 2.3) {
        const rate = 1.1 * Math.min(1, sp / 6) * Math.min(1, (this.dragT - 1.4) / 1.2);
        this.yawV += (d * rate - this.yawV) * Math.min(1, dt * 6);
      } else this.yawV *= 1 - Math.min(1, dt * 6);
    } else this.yawV *= 1 - Math.min(1, dt * 6);
    this.yaw += this.yawV * dt;
    // look a little ahead of where it's going
    const ak = 1 - Math.exp(-dt * 3);
    this.aheadX += (vx * 0.22 - this.aheadX) * ak; this.aheadZ += (vz * 0.22 - this.aheadZ) * ak;
    // portrait phones see less across: pull back and widen
    const port = aspect < 1;
    const dist = this.dist * (port ? 1.12 : 1);
    const fov = port ? 66 : 56;
    const cp = Math.cos(this.pitch), spch = Math.sin(this.pitch);
    const lx = this.tx + this.aheadX, ly = this.ty + 0.9, lz = this.tz + this.aheadZ;
    this.eyes.pos.set(lx + Math.sin(this.yaw) * cp * dist, ly + spch * dist + 0.4, lz + Math.cos(this.yaw) * cp * dist);
    this.eyes.look.set(lx, ly + 0.2, lz);
    this.eyes.fov = fov; this.eyes.roll = 0;
    return this.eyes;
  }
}
