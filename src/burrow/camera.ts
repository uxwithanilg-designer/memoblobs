// Burrow Worms — the cinematic camera: a smooth follow that looks ahead of the worm, zoom that breathes with its
// size and with leaps into the sky, punch-ins on knock-outs, screen shake, slow motion, letterbox bars, and scripted
// shots (the stage's sky-to-depth flyover, the boss breaching out of the ground, the stage-clear pull-back). The view
// never leaves the stage: it stops at the bedrock walls, the sky's top and the bottom of the world.
import { clamp } from "./core";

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
  /** the world box the view keeps inside */
  box = { x0: 0, x1: 800, y0: -300, y1: 1000 };

  shot(x: number, y: number, z: number, move: number, hold: number) { this.shots.push({ x, y, z, move, hold, t: 0 }); }
  clearShots() { this.shots.length = 0; }
  get busy() { return this.shots.length > 0; }
  cut(x: number, y: number, z: number) { this.x = x; this.y = y; this.zoom = this.tz = z; }
  kick(s: number) { this.shake = Math.max(this.shake, s); }
  punchIn(k: number) { this.punch = Math.max(this.punch, k); }
  slowMo(k: number, sec: number) { this.slowTo = k; this.slowT = sec; }
  bars(on: boolean) { this.letterTo = on ? 1 : 0; }

  /** fx, fy: the worm's head; vx, vy: where it's heading (look-ahead); want: the zoom the follow wants; bw, bh: the pixel buffer */
  update(dt: number, fx: number, fy: number, vx: number, vy: number, want: number, bw: number, bh: number) {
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
      const tx = fx + clamp(vx * 0.55, -70, 70), ty = fy + clamp(vy * 0.6, -110, 110);
      const r = Math.min(1, dt * 4);
      this.x += (tx - this.x) * r; this.y += (ty - this.y) * r;
      this.tz = want;
      this.zoom += (this.tz * (1 + this.punch * 0.22) - this.zoom) * Math.min(1, dt * 2.4);
    }
    // keep the view inside the world (on wide screens, never wider than the world)
    const B = this.box;
    this.zoom = Math.max(this.zoom, bw / (B.x1 - B.x0 + 24));
    const vw = bw / this.zoom, vh = bh / this.zoom;
    if (B.x1 - B.x0 > vw) this.x = clamp(this.x, B.x0 + vw / 2, B.x1 - vw / 2); else this.x = (B.x0 + B.x1) / 2;
    if (B.y1 - B.y0 > vh) this.y = clamp(this.y, B.y0 + vh / 2, B.y1 - vh / 2); else this.y = (B.y0 + B.y1) / 2;
    this.shake = Math.max(0, this.shake - dt * 2.4);
    const s = this.shake * this.shake * 7;
    this.ox = (Math.random() - 0.5) * s; this.oy = (Math.random() - 0.5) * s;
  }
}
