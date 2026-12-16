// Lanternlost — the camera. In play it hangs over Wren, a little ahead of where the lantern points, easing after
// you. Between, it plays cinematic shots: a point on the floor plan, a zoom and a tilt of the frame, each eased in and
// held, then it hands back to you: the opening glide from the lift to you past something waiting in the dark, the
// snap to a face when you're caught, a slow push on the lift as its doors close behind you. Shakes, a quick punch-in
// when something sees you and a slow-motion factor for the big moments live here too.
import { clamp, lerp } from "./core";

export interface Shot { x: number; y: number; zoom: number; rot: number }
interface Queued { to: Shot; dur: number; hold: number; t: number; from: Shot | null; ease: "io" | "out" | "lin" }

const smooth = (t: number) => t * t * (3 - 2 * t);
const outE = (t: number) => 1 - (1 - t) * (1 - t);
const copy = (s: Shot): Shot => ({ x: s.x, y: s.y, zoom: s.zoom, rot: s.rot });
const mix = (a: Shot, b: Shot, e: number): Shot => ({ x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e), zoom: lerp(a.zoom, b.zoom, e), rot: lerp(a.rot, b.rot, e) });

export class LnCam {
  /** where the camera is now (what was rendered), plus the shake offset in tiles */
  cur: Shot = { x: 0, y: 0, zoom: 1, rot: 0 };
  sx = 0; sy = 0;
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
  snap(s: Shot) { if (!this.q.length) { this.cur = copy(s); this.backFrom = null; } }

  /** advance; `follow` is where the camera wants to be in play this frame */
  update(dt: number, follow: Shot) {
    if (this.slowT > 0) { this.slowT -= dt; this.slow += (this.slowTo - this.slow) * Math.min(1, dt * 10); } else this.slow += (1 - this.slow) * Math.min(1, dt * 4);
    let s: Shot;
    if (this.q.length) {
      const h = this.q[0];
      if (!h.from) h.from = copy(this.cur);
      h.t += dt;
      const k = h.dur <= 0 ? 1 : clamp(h.t / h.dur, 0, 1), e = h.ease === "io" ? smooth(k) : h.ease === "out" ? outE(k) : k;
      s = mix(h.from, h.to, e);
      if (h.t >= h.dur + h.hold) {
        this.q.shift();
        if (!this.q.length) { this.backFrom = copy(s); this.back = 0.55; this.backT = 0; }
      }
    } else if (this.backFrom && this.backT < this.back) {
      this.backT += dt;
      s = mix(this.backFrom, follow, smooth(clamp(this.backT / this.back, 0, 1)));
    } else {
      this.backFrom = null;
      // play: ease after the follow point (quicker when far behind)
      const c = this.cur, d = Math.hypot(follow.x - c.x, follow.y - c.y), k = Math.min(1, dt * (4 + d * 0.6));
      s = { x: lerp(c.x, follow.x, k), y: lerp(c.y, follow.y, k), zoom: lerp(c.zoom, follow.zoom, Math.min(1, dt * 3)), rot: lerp(c.rot, follow.rot, Math.min(1, dt * 3)) };
    }
    this.cur = s;
    this.shakeT += dt;
    const sk = this.shakeK * Math.exp(-this.shakeT * 5);
    if (sk < 0.002) this.shakeK = 0;
    this.sx = sk > 0 ? Math.sin(this.shakeT * 53) * sk * 0.22 : 0;
    this.sy = sk > 0 ? Math.sin(this.shakeT * 67 + 1) * sk * 0.18 : 0;
    this.punch = Math.max(0, this.punch - dt * 1.8);
  }
  /** the zoom this frame, with the punch-in */
  get zoomNow() { return this.cur.zoom * (1 + this.punch * 0.16); }
}
