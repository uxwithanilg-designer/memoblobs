// Codefall Racer — the cinematic camera. Normally it rides low behind your bike looking up the road, rolling into
// banked corners and leaning with you, pulling back and widening as you go faster (wider still in OVERCLOCK). On top
// of that it plays shots: the stage intro (high above the road as it rains down into place, then a dolly along the
// grid), slow-motion side angles for overtakes, an orbit round a takedown, a drone angle on jumps, a low tunnel cam,
// the Sentinel's reveal, the photo finish, and the dive up into the code between stages.
import * as THREE from "three";
import { angDiff, clamp, smooth } from "./core";

export interface Aim {
  /** angle round the bike from straight behind (+ = from the right) */
  yaw: number;
  pitch: number;
  dist: number;
  /** how far up the road it looks, and how high */
  look: number; lift: number;
  fov: number;
  /** roll (radians) */
  roll: number;
}
interface Shot { aim: Aim; move: number; hold: number; t: number; from: Aim | null }
const lerpAim = (a: Aim, b: Aim, k: number): Aim => ({
  yaw: a.yaw + angDiff(a.yaw, b.yaw) * k, pitch: a.pitch + (b.pitch - a.pitch) * k, dist: a.dist + (b.dist - a.dist) * k,
  look: a.look + (b.look - a.look) * k, lift: a.lift + (b.lift - a.lift) * k, fov: a.fov + (b.fov - a.fov) * k, roll: a.roll + (b.roll - a.roll) * k,
});

export class CfCam {
  cur: Aim = { yaw: 0, pitch: 0.2, dist: 6, look: 14, lift: 1, fov: 64, roll: 0 };
  private shots: Shot[] = [];
  private heading = 0; private headInit = false;
  shake = 0; slow = 1; private slowT = 0; private slowTo = 1; private punch = 0;
  readonly pos = new THREE.Vector3();
  readonly at = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);
  private fwd = new THREE.Vector3();

  shot(aim: Aim, move: number, hold: number) { this.shots.push({ aim, move, hold, t: 0, from: null }); }
  clearShots() { this.shots.length = 0; }
  get busy() { return this.shots.length > 0; }
  cut(aim: Aim) { this.cur = { ...aim }; }
  kick(s: number) { this.shake = Math.max(this.shake, s); }
  punchIn(k: number) { this.punch = Math.max(this.punch, k); }
  slowMo(k: number, sec: number) { this.slowTo = k; this.slowT = sec; }
  snapHeading(yaw: number) { this.heading = yaw; this.headInit = true; }

  update(dt: number, bike: THREE.Vector3, yaw: number, want: Aim) {
    if (this.slowT > 0) { this.slowT -= dt; this.slow += (this.slowTo - this.slow) * Math.min(1, dt * 12); }
    else this.slow += (1 - this.slow) * Math.min(1, dt * 4);
    this.punch = Math.max(0, this.punch - dt * 1.4);
    if (!this.headInit) { this.heading = yaw; this.headInit = true; }
    this.heading += angDiff(this.heading, yaw) * Math.min(1, dt * 4.5);
    const sh = this.shots[0];
    if (sh) {
      if (!sh.from) sh.from = { ...this.cur };
      sh.t += dt;
      const k = smooth(clamp(sh.t / Math.max(0.01, sh.move), 0, 1));
      this.cur = lerpAim(sh.from, sh.aim, k);
      if (sh.t >= sh.move + sh.hold) this.shots.shift();
    } else {
      this.cur = lerpAim(this.cur, { ...want, dist: want.dist * (1 - this.punch * 0.2) }, Math.min(1, dt * 3.2));
    }
    this.shake = Math.max(0, this.shake - dt * 2.6);
    const c = this.cur, hy = this.heading + Math.PI + c.yaw;
    const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
    const s = this.shake * this.shake * 0.5;
    this.pos.set(bike.x + Math.sin(hy) * cp * c.dist + (Math.random() - 0.5) * s, bike.y + sp * c.dist + (Math.random() - 0.5) * s, bike.z - Math.cos(hy) * cp * c.dist + (Math.random() - 0.5) * s);
    this.at.set(bike.x + Math.sin(this.heading) * c.look, bike.y + c.lift, bike.z - Math.cos(this.heading) * c.look);
  }
  apply(cam: THREE.PerspectiveCamera) {
    cam.position.copy(this.pos);
    // roll: tilt "up" round the view direction
    this.fwd.subVectors(this.at, this.pos).normalize();
    const r = this.cur.roll;
    if (Math.abs(r) > 0.001) {
      const right = new THREE.Vector3().crossVectors(this.fwd, new THREE.Vector3(0, 1, 0)).normalize();
      this.up.set(0, 1, 0).multiplyScalar(Math.cos(r)).addScaledVector(right, Math.sin(r));
    } else this.up.set(0, 1, 0);
    cam.up.copy(this.up);
    cam.lookAt(this.at);
    if (Math.abs(cam.fov - this.cur.fov) > 0.05) { cam.fov = this.cur.fov; cam.updateProjectionMatrix(); }
  }
}
