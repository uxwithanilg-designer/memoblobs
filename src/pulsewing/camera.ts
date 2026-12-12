// Pulsewing GP — the cinematic camera. It lives in the track's own frame (forward, up, right at your ship, smoothed),
// so it banks through corners and rolls with you up a wall ride and round a corkscrew. Normally it rides low behind
// your ship looking up the track, pulling back and widening as you go faster (wider still when you boost). On top of
// that it plays shots: the stage intro (a crane flyover of the grid, then a low angle for the countdown), slow-motion
// side angles for perfect rolls and overtakes, an orbit round a knockout, the lap banner, the Titan's reveal, the
// photo finish and the climb into the sky between stages.
import * as THREE from "three";
import { angDiff, clamp, smooth } from "./core";

export interface Aim {
  /** angle round the ship from straight behind (+ = from the right) */
  yaw: number;
  pitch: number;
  dist: number;
  /** how far up the track it looks, and how high */
  look: number; lift: number;
  fov: number;
  /** extra roll (radians) */
  roll: number;
  /** how much the camera's up follows the track's up (1 = all the way round a corkscrew) */
  upK: number;
}
interface Shot { aim: Aim; move: number; hold: number; t: number; from: Aim | null }
const lerpAim = (a: Aim, b: Aim, k: number): Aim => ({
  yaw: a.yaw + angDiff(a.yaw, b.yaw) * k, pitch: a.pitch + (b.pitch - a.pitch) * k, dist: a.dist + (b.dist - a.dist) * k,
  look: a.look + (b.look - a.look) * k, lift: a.lift + (b.lift - a.lift) * k, fov: a.fov + (b.fov - a.fov) * k, roll: a.roll + (b.roll - a.roll) * k,
  upK: a.upK + (b.upK - a.upK) * k,
});
const WUP = new THREE.Vector3(0, 1, 0);

export class PwCam {
  cur: Aim = { yaw: 0, pitch: 0.18, dist: 8, look: 22, lift: 1.4, fov: 66, roll: 0, upK: 0.85 };
  private shots: Shot[] = [];
  shake = 0; slow = 1; private slowT = 0; private slowTo = 1; private punch = 0;
  readonly pos = new THREE.Vector3();
  readonly at = new THREE.Vector3();
  readonly up = new THREE.Vector3(0, 1, 0);
  /** the smoothed track frame at the ship */
  readonly fT = new THREE.Vector3(0, 0, -1);
  readonly fN = new THREE.Vector3(0, 1, 0);
  private fR = new THREE.Vector3(1, 0, 0);
  private init = false;
  private _a = new THREE.Vector3(); private _b = new THREE.Vector3(); private _d = new THREE.Vector3();

  shot(aim: Aim, move: number, hold: number) { this.shots.push({ aim, move, hold, t: 0, from: null }); }
  clearShots() { this.shots.length = 0; }
  get busy() { return this.shots.length > 0; }
  cut(aim: Aim) { this.cur = { ...aim }; }
  kick(s: number) { this.shake = Math.max(this.shake, s); }
  punchIn(k: number) { this.punch = Math.max(this.punch, k); }
  slowMo(k: number, sec: number) { this.slowTo = k; this.slowT = sec; }
  snap() { this.init = false; }

  /** ship: where the ship is; T, N: the track's forward and up there */
  update(dt: number, ship: THREE.Vector3, T: THREE.Vector3, N: THREE.Vector3, want: Aim) {
    if (this.slowT > 0) { this.slowT -= dt; this.slow += (this.slowTo - this.slow) * Math.min(1, dt * 12); }
    else this.slow += (1 - this.slow) * Math.min(1, dt * 4);
    this.punch = Math.max(0, this.punch - dt * 1.4);
    if (!this.init) { this.fT.copy(T); this.fN.copy(N); this.init = true; }
    // the frame follows the track a little behind (smooth through kinks), up a bit slower than forward
    this.fT.lerp(T, Math.min(1, dt * 7)).normalize();
    this.fN.lerp(N, Math.min(1, dt * 4.5));
    this.fN.addScaledVector(this.fT, -this.fN.dot(this.fT)).normalize();
    this.fR.crossVectors(this.fT, this.fN).normalize();
    const sh = this.shots[0];
    if (sh) {
      if (!sh.from) sh.from = { ...this.cur };
      sh.t += dt;
      const k = smooth(clamp(sh.t / Math.max(0.01, sh.move), 0, 1));
      this.cur = lerpAim(sh.from, sh.aim, k);
      if (sh.t >= sh.move + sh.hold) this.shots.shift();
    } else {
      this.cur = lerpAim(this.cur, { ...want, dist: want.dist * (1 - this.punch * 0.22) }, Math.min(1, dt * 3.2));
    }
    this.shake = Math.max(0, this.shake - dt * 2.6);
    const c = this.cur;
    // the camera's own up: between the world's up and the track's
    const upk = clamp(c.upK, 0, 1);
    const U = this._a.copy(WUP).multiplyScalar(1 - upk).addScaledVector(this.fN, upk);
    if (U.lengthSq() < 1e-4) U.copy(this.fN);
    U.normalize();
    // the back direction, turned by yaw round the track's up, then raised by pitch
    const back = this._b.copy(this.fT).negate().multiplyScalar(Math.cos(c.yaw)).addScaledVector(this.fR, Math.sin(c.yaw));
    const off = this._d.copy(back).multiplyScalar(Math.cos(c.pitch)).addScaledVector(this.fN, Math.sin(c.pitch));
    const s = this.shake * this.shake * 0.6;
    this.pos.copy(ship).addScaledVector(off, c.dist);
    this.pos.x += (Math.random() - 0.5) * s; this.pos.y += (Math.random() - 0.5) * s; this.pos.z += (Math.random() - 0.5) * s;
    this.at.copy(ship).addScaledVector(this.fT, c.look).addScaledVector(this.fN, c.lift);
    // roll round the view direction
    const fw = this._b.subVectors(this.at, this.pos).normalize();
    const right = this._d.crossVectors(fw, U).normalize();
    const upv = this.up.crossVectors(right, fw).normalize();
    if (Math.abs(c.roll) > 0.001) upv.multiplyScalar(Math.cos(c.roll)).addScaledVector(right, Math.sin(c.roll)).normalize();
  }
  apply(cam: THREE.PerspectiveCamera) {
    cam.position.copy(this.pos);
    cam.up.copy(this.up);
    cam.lookAt(this.at);
    if (Math.abs(cam.fov - this.cur.fov) > 0.05) { cam.fov = this.cur.fov; cam.updateProjectionMatrix(); }
  }
}
