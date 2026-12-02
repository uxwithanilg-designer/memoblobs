// Pixel Snake Saga — the cinematic camera: a smooth follow with look-ahead, zoom that breathes with the snake's size
// and speed, punch-ins on kills, screen shake, slow motion, letterbox bars, and scripted shots (the stage flyover,
// the boss reveal, the stage-clear pull-back).
import { clamp } from "./rng";

interface Shot { x: number; y: number; z: number; hold: number; move: number; t: number }

export class Camera {
  x = 0; y = 0; zoom = 1;
  private tz = 1;
  shake = 0;
  ox = 0; oy = 0;
  /** time scale (slow motion) */
  slow = 1; private slowT = 0; private slowTo = 1;
  /** letterbox 0..1 */
  letter = 0; private letterTo = 0;
  private shots: Shot[] = [];
  private punch = 0;
  /** the zoom the follow wants (from the snake size); the session sets this from the viewport */
  base = 1;

  /** a scripted shot: glide to (x, y) at zoom z over `move` s, hold for `hold` s */
  shot(x: number, y: number, z: number, move: number, hold: number) { this.shots.push({ x, y, z, move, hold, t: 0 }); }
  clearShots() { this.shots.length = 0; }
  get busy() { return this.shots.length > 0; }
  cut(x: number, y: number, z: number) { this.x = x; this.y = y; this.zoom = this.tz = z; }
  kick(s: number) { this.shake = Math.max(this.shake, s); }
  punchIn(k: number) { this.punch = Math.max(this.punch, k); }
  slowMo(k: number, sec: number) { this.slowTo = k; this.slowT = sec; }
  bars(on: boolean) { this.letterTo = on ? 1 : 0; }

  update(dt: number, fx: number, fy: number, vx: number, vy: number, sizeZoom: number) {
    // slow motion eases in and out
    if (this.slowT > 0) { this.slowT -= dt; this.slow += (this.slowTo - this.slow) * Math.min(1, dt * 12); }
    else this.slow += (1 - this.slow) * Math.min(1, dt * 5);
    this.letter += (this.letterTo - this.letter) * Math.min(1, dt * 4);
    this.punch = Math.max(0, this.punch - dt * 0.9);
    const sh = this.shots[0];
    if (sh) {
      sh.t += dt;
      const k = clamp(sh.t / Math.max(0.01, sh.move), 0, 1), e = k * k * (3 - 2 * k);
      const rate = Math.min(1, dt * (2 + 6 * e));
      this.x += (sh.x - this.x) * rate; this.y += (sh.y - this.y) * rate;
      this.zoom += (sh.z - this.zoom) * Math.min(1, dt * 3.2);
      if (sh.t >= sh.move + sh.hold) this.shots.shift();
    } else {
      // follow with look-ahead
      const la = 0.5;
      const tx = fx + clamp(vx * la, -90, 90), ty = fy + clamp(vy * la, -110, 110);
      const r = Math.min(1, dt * 4.2);
      this.x += (tx - this.x) * r; this.y += (ty - this.y) * r;
      this.tz = this.base * sizeZoom;
      this.zoom += (this.tz * (1 + this.punch * 0.2) - this.zoom) * Math.min(1, dt * 2.6);
    }
    // shake
    this.shake = Math.max(0, this.shake - dt * 2.4);
    const s = this.shake * this.shake * 7;
    this.ox = (Math.random() - 0.5) * s; this.oy = (Math.random() - 0.5) * s;
  }
}
