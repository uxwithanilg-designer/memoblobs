// Orbit Up — the cinematic camera. Normally it rides behind and above your planet, looking up the road (further back
// as you grow, wider when you warp). On top of that it plays shots: the drone fly-in at the start of a stage, a slow
// orbit when your planet evolves, a low side angle on jumps, the reveal of a guardian waiting at the end of the road,
// a pull-back as you smash into the Star Tower, a look down as you fall. Shakes on bumps, punches in on big gulps.
import * as THREE from "three";
import { angDiff, clamp, smooth } from "./core";

export interface Aim {
  /** angle round the planet from straight behind (radians, + = from the right) */
  yaw: number;
  /** height angle */
  pitch: number;
  dist: number;
  /** how far up the road the camera looks (m) */
  look: number;
  /** how high above the road it looks (m) */
  lift: number;
  fov: number;
}
interface Shot { aim: Aim; move: number; hold: number; t: number; from: Aim | null }

const lerpAim = (a: Aim, b: Aim, k: number): Aim => ({
  yaw: a.yaw + angDiff(a.yaw, b.yaw) * k, pitch: a.pitch + (b.pitch - a.pitch) * k, dist: a.dist + (b.dist - a.dist) * k,
  look: a.look + (b.look - a.look) * k, lift: a.lift + (b.lift - a.lift) * k, fov: a.fov + (b.fov - a.fov) * k,
});

export class OrbitCam {
  cur: Aim = { yaw: 0, pitch: 0.38, dist: 12, look: 14, lift: 0.8, fov: 58 };
  private shots: Shot[] = [];
  private heading = 0; private headInit = false;
  shake = 0; slow = 1; private slowT = 0; private slowTo = 1; private punch = 0;
  private t = 0;
  readonly pos = new THREE.Vector3();
  readonly at = new THREE.Vector3();

  shot(aim: Aim, move: number, hold: number) { this.shots.push({ aim, move, hold, t: 0, from: null }); }
  clearShots() { this.shots.length = 0; }
  get busy() { return this.shots.length > 0; }
  cut(aim: Aim) { this.cur = { ...aim }; }
  kick(s: number) { this.shake = Math.max(this.shake, s); }
  punchIn(k: number) { this.punch = Math.max(this.punch, k); }
  slowMo(k: number, sec: number) { this.slowTo = k; this.slowT = sec; }
  snapHeading(yaw: number) { this.heading = yaw; this.headInit = true; }

  /** ball: the planet's centre; yaw: the road's heading there; want: the chase framing */
  update(dt: number, ball: THREE.Vector3, yaw: number, want: Aim) {
    this.t += dt;
    if (this.slowT > 0) { this.slowT -= dt; this.slow += (this.slowTo - this.slow) * Math.min(1, dt * 12); }
    else this.slow += (1 - this.slow) * Math.min(1, dt * 4);
    this.punch = Math.max(0, this.punch - dt * 1.2);
    if (!this.headInit) { this.heading = yaw; this.headInit = true; }
    this.heading += angDiff(this.heading, yaw) * Math.min(1, dt * 3.2);
    const sh = this.shots[0];
    if (sh) {
      if (!sh.from) sh.from = { ...this.cur };
      sh.t += dt;
      const k = smooth(clamp(sh.t / Math.max(0.01, sh.move), 0, 1));
      this.cur = lerpAim(sh.from, sh.aim, k);
      if (sh.t >= sh.move + sh.hold) this.shots.shift();
    } else {
      this.cur = lerpAim(this.cur, { ...want, dist: want.dist * (1 - this.punch * 0.18) }, Math.min(1, dt * 2.6));
    }
    this.shake = Math.max(0, this.shake - dt * 2.4);
    // place it
    const c = this.cur, hy = this.heading + Math.PI + c.yaw;
    const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
    const s = this.shake * this.shake * 0.6;
    this.pos.set(ball.x + Math.sin(hy) * cp * c.dist + (Math.random() - 0.5) * s, ball.y + sp * c.dist + (Math.random() - 0.5) * s, ball.z - Math.cos(hy) * cp * c.dist + (Math.random() - 0.5) * s);
    this.at.set(ball.x + Math.sin(this.heading) * c.look, ball.y + c.lift, ball.z - Math.cos(this.heading) * c.look);
  }
  apply(cam: THREE.PerspectiveCamera) {
    cam.position.copy(this.pos);
    cam.lookAt(this.at);
    if (Math.abs(cam.fov - this.cur.fov) > 0.05) { cam.fov = this.cur.fov; cam.updateProjectionMatrix(); }
  }
}
