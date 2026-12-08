// Mossblade — the camera. It runs ahead of Pip in the direction he is going, keeps a little room above and below,
// never shows past the stage's ends, and plays scripted moments: the sweep in from the door at the start of a stage, the
// boss reveal, a punch-in and slow motion on big combos and boss hits, the zoom into the door at the end. It shakes
// on slams and hits.
import { clamp, lerp } from "./core";

interface Shot { x: number; y: number; z: number; move: number; hold: number; t: number; fx: number; fy: number; fz: number; started: boolean }
const smooth = (t: number) => t * t * (3 - 2 * t);

export class Camera {
  x = 0; y = 0; zoom = 1; ox = 0; oy = 0;
  slow = 1; private slowT = 0; private slowTo = 1;
  private shake = 0; private punch = 0; private look = 0;
  private shots: Shot[] = [];
  bounds = { x0: 0, x1: 1000, y0: 0, y1: 480 };

  get busy() { return this.shots.length > 0; }
  shot(x: number, y: number, z: number, move: number, hold: number) { this.shots.push({ x, y, z, move, hold, t: 0, fx: 0, fy: 0, fz: 1, started: false }); }
  clearShots() { this.shots.length = 0; }
  cut(x: number, y: number, z = 1) { this.x = x; this.y = y; this.zoom = z; }
  kick(s: number) { this.shake = Math.max(this.shake, s); }
  punchIn(k: number) { this.punch = Math.max(this.punch, k); }
  slowMo(k: number, sec: number) { this.slowTo = k; this.slowT = sec; }

  /** follow a point; vw, vh are the view's size in world pixels at zoom 1 */
  update(dt: number, px: number, py: number, vx: number, face: number, vw: number, vh: number, baseZoom: number) {
    if (this.slowT > 0) { this.slowT -= dt; this.slow += (this.slowTo - this.slow) * Math.min(1, dt * 14); } else this.slow += (1 - this.slow) * Math.min(1, dt * 6);
    this.punch = Math.max(0, this.punch - dt * 1.6);
    const sh = this.shots[0];
    if (sh) {
      if (!sh.started) { sh.started = true; sh.fx = this.x; sh.fy = this.y; sh.fz = this.zoom; }
      sh.t += dt;
      const k = smooth(clamp(sh.t / Math.max(0.01, sh.move), 0, 1));
      this.x = lerp(sh.fx, sh.x, k); this.y = lerp(sh.fy, sh.y, k); this.zoom = lerp(sh.fz, sh.z, k);
      if (sh.t >= sh.move + sh.hold) this.shots.shift();
    } else {
      this.look += ((Math.abs(vx) > 20 ? Math.sign(vx) : face) * vw * 0.16 - this.look) * Math.min(1, dt * 2.2);
      const tx = px + this.look, ty = py - vh * 0.06;
      this.x += (tx - this.x) * Math.min(1, dt * 6);
      const dy = ty - this.y;
      if (Math.abs(dy) > vh * 0.12) this.y += (dy - Math.sign(dy) * vh * 0.12) * Math.min(1, dt * 7);
      this.y += dy * Math.min(1, dt * 1.2);
      this.zoom += (baseZoom * (1 + this.punch * 0.12) - this.zoom) * Math.min(1, dt * 5);
    }
    // stay inside the stage
    const hw = vw / this.zoom / 2, hh = vh / this.zoom / 2, B = this.bounds;
    this.x = B.x1 - B.x0 > hw * 2 ? clamp(this.x, B.x0 + hw, B.x1 - hw) : (B.x0 + B.x1) / 2;
    this.y = Math.min(this.y, B.y1 - hh);
    this.shake = Math.max(0, this.shake - dt * 3);
    const s = this.shake * this.shake * 6;
    this.ox = (Math.random() - 0.5) * s; this.oy = (Math.random() - 0.5) * s;
  }
}
