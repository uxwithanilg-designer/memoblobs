// Coilfeast — the cinematic camera. In play it hangs above and behind your snake, north-up (so the screen direction
// you drag is the direction you go), leaning ahead of where you're heading and pulling back as you grow and when you
// boost. Scripted shots glide it anywhere with any height, tilt and turn: the opening crane over the whole plate that
// swoops down to you, the boss reveal at the boss's eye level, the zone pull-back, the slow-motion takedown orbit and
// the victory orbit round your snake. Shake, slow motion, punch-ins and letterbox bars on top.
import { clamp } from "./rng";

/** a camera pose: what it looks at (sim units), how far back (sim units), its tilt down (rad) and its turn (rad) */
export interface Pose { x: number; y: number; dist: number; pitch: number; yaw: number }
interface Shot extends Pose { move: number; hold: number; t: number; orbit: number }

export class CoilCam {
  x = 0; y = 0; dist = 420; pitch = 0.98; yaw = 0;
  shake = 0; ox = 0; oy = 0;
  /** time scale (slow motion) */
  slow = 1; private slowT = 0; private slowTo = 1;
  letter = 0; private letterTo = 0;
  private punch = 0;
  private shots: Shot[] = [];
  private from: Pose | null = null;
  /** play pose settings (the session sets the base distance from the screen size) */
  base = 420;
  pitchPlay = 0.98;
  /** a slow turn the follow adds (title screen) */
  drift = 0;

  shot(p: Partial<Pose> & { x: number; y: number }, move: number, hold: number, orbit = 0) {
    this.shots.push({ x: p.x, y: p.y, dist: p.dist ?? this.base, pitch: p.pitch ?? this.pitchPlay, yaw: p.yaw ?? 0, move, hold, t: 0, orbit });
  }
  clearShots() { this.shots.length = 0; this.from = null; }
  get busy() { return this.shots.length > 0; }
  cut(p: Partial<Pose> & { x: number; y: number }) { this.x = p.x; this.y = p.y; if (p.dist) this.dist = p.dist; if (p.pitch !== undefined) this.pitch = p.pitch; if (p.yaw !== undefined) this.yaw = p.yaw; }
  kick(s: number) { this.shake = Math.max(this.shake, s); }
  punchIn(k: number) { this.punch = Math.max(this.punch, k); }
  slowMo(k: number, sec: number) { this.slowTo = k; this.slowT = sec; }
  bars(on: boolean) { this.letterTo = on ? 1 : 0; }

  /** fx, fy: the snake's head; vx, vy: where it's going (look-ahead); size: the snake's radius in sim units */
  update(dt: number, fx: number, fy: number, vx: number, vy: number, zoomK: number) {
    if (this.slowT > 0) { this.slowT -= dt; this.slow += (this.slowTo - this.slow) * Math.min(1, dt * 12); }
    else this.slow += (1 - this.slow) * Math.min(1, dt * 4);
    this.letter += (this.letterTo - this.letter) * Math.min(1, dt * 4);
    this.punch = Math.max(0, this.punch - dt * 0.9);
    const sh = this.shots[0];
    if (sh) {
      if (!this.from) this.from = { x: this.x, y: this.y, dist: this.dist, pitch: this.pitch, yaw: this.yaw };
      sh.t += dt;
      const k = clamp(sh.t / Math.max(0.01, sh.move), 0, 1), e = k * k * (3 - 2 * k);
      const f = this.from;
      this.x = f.x + (sh.x - f.x) * e; this.y = f.y + (sh.y - f.y) * e;
      this.dist = f.dist + (sh.dist - f.dist) * e; this.pitch = f.pitch + (sh.pitch - f.pitch) * e;
      this.yaw = f.yaw + (sh.yaw - f.yaw) * e + sh.orbit * Math.max(0, sh.t - sh.move * 0.5);
      if (sh.t >= sh.move + sh.hold) { this.shots.shift(); this.from = null; }
    } else {
      const la = 0.55;
      const tx = fx + clamp(vx * la, -110, 110), ty = fy + clamp(vy * la, -110, 110);
      const r = Math.min(1, dt * 4);
      this.x += (tx - this.x) * r; this.y += (ty - this.y) * r;
      const want = this.base * zoomK * (1 - this.punch * 0.22);
      this.dist += (want - this.dist) * Math.min(1, dt * 2.2);
      this.pitch += (this.pitchPlay - this.pitch) * Math.min(1, dt * 2.5);
      // back to north-up (the shortest way round), or a slow drift on the title screen
      if (this.drift) this.yaw += this.drift * dt;
      else { let d = -this.yaw % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; this.yaw += d * Math.min(1, dt * 2.5); }
    }
    this.shake = Math.max(0, this.shake - dt * 2.4);
    const s = this.shake * this.shake * 9;
    this.ox = (Math.random() - 0.5) * s; this.oy = (Math.random() - 0.5) * s;
  }
}
