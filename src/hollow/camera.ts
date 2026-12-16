// Hollowmere Grand — the camera rig. In play it follows the shot the session asks for each frame (over Ivy's shoulder,
// a fixed corner of a big room, or her eyes from inside a hiding place), with a quick punch of the view when something
// sees her. Between, it plays cinematic shots: points in the house it moves through (a position, a spot to look at, a lens
// and a roll), each eased in and held, then it hands back to your eyes. Shakes for impacts and a slow-motion factor
// for the big moments live here too.
import * as THREE from "three";
import { clamp, lerp } from "./core";

export interface Shot { pos: THREE.Vector3; look: THREE.Vector3; fov: number; roll: number }
interface Queued { to: Shot; dur: number; hold: number; t: number; from: Shot | null; ease: "io" | "out" | "lin" }

const smooth = (t: number) => t * t * (3 - 2 * t);
const outE = (t: number) => 1 - (1 - t) * (1 - t);
const copy = (s: Shot): Shot => ({ pos: s.pos.clone(), look: s.look.clone(), fov: s.fov, roll: s.roll });

export class HmCam {
  /** where the camera is now (what was rendered, its view already opened up for the screen) */
  cur: Shot = { pos: new THREE.Vector3(), look: new THREE.Vector3(0, 0, -1), fov: 75, roll: 0 };
  private q: Queued[] = [];
  /** after the last shot, blend back to the eyes over this long */
  private back = 0; private backT = 0; private backFrom: Shot | null = null;
  private shakeK = 0; private shakeT = 0;
  slow = 1; private slowT = 0; private slowTo = 1;
  private punch = 0;
  /** the screen's width / height: on a tall phone screen a directed shot opens up so it still shows its subject side to side */
  aspect = 1;
  get busy() { return this.q.length > 0; }

  /** jump straight to a shot */
  cut(s: Shot) { this.q = []; this.cur = copy(s); this.backFrom = null; this.q.push({ to: copy(s), dur: 0, hold: 0, t: 0, from: copy(s), ease: "lin" }); }
  /** move to a shot over `dur` seconds, then hold it for `hold` */
  shot(s: Shot, dur: number, hold = 0, ease: Queued["ease"] = "io") { this.q.push({ to: copy(s), dur, hold, t: 0, from: null, ease }); }
  clearShots() { this.q = []; this.backFrom = null; this.back = 0; }
  /** hand back to the eyes smoothly (after a shot sequence that was cut short) */
  release(sec = 0.5) { if (!this.q.length) return; this.q = []; this.backFrom = copy(this.cur); this.back = sec; this.backT = 0; }
  kick(k: number) { this.shakeK = Math.max(this.shakeK, k); this.shakeT = 0; }
  /** a quick narrowing of the view (something saw you) */
  punchIn(k: number) { this.punch = Math.max(this.punch, k); }
  slowMo(k: number, sec: number) { this.slowTo = k; this.slowT = sec; }

  /** a shot's view (framed for a wide screen) on this screen: as wide side to side as on a 0.62 screen, up to 100° tall */
  wide(f: number) {
    const a = this.aspect;
    if (a >= 0.62) return f;
    return Math.min(100, Math.max(f, (2 * Math.atan((Math.tan((f * Math.PI) / 360) * 0.62) / a) * 180) / Math.PI));
  }
  /** advance; `eyes` is where your eyes are this frame */
  update(dt: number, eyes: Shot, cam: THREE.PerspectiveCamera) {
    // slow motion eases in and out
    if (this.slowT > 0) { this.slowT -= dt; this.slow += (this.slowTo - this.slow) * Math.min(1, dt * 10); } else this.slow += (1 - this.slow) * Math.min(1, dt * 4);
    let s: Shot;
    if (this.q.length) {
      const h = this.q[0];
      if (!h.from) h.from = copy(this.cur);
      h.t += dt;
      const k = h.dur <= 0 ? 1 : clamp(h.t / h.dur, 0, 1), e = h.ease === "io" ? smooth(k) : h.ease === "out" ? outE(k) : k;
      s = { pos: h.from.pos.clone().lerp(h.to.pos, e), look: h.from.look.clone().lerp(h.to.look, e), fov: lerp(h.from.fov, this.wide(h.to.fov), e), roll: lerp(h.from.roll, h.to.roll, e) };
      if (h.t >= h.dur + h.hold) {
        this.q.shift();
        if (!this.q.length) { this.backFrom = copy(s); this.back = 0.45; this.backT = 0; }
      }
    } else if (this.backFrom && this.backT < this.back) {
      this.backT += dt;
      const e = smooth(clamp(this.backT / this.back, 0, 1));
      s = { pos: this.backFrom.pos.clone().lerp(eyes.pos, e), look: this.backFrom.look.clone().lerp(eyes.look, e), fov: lerp(this.backFrom.fov, eyes.fov, e), roll: lerp(this.backFrom.roll, eyes.roll, e) };
    } else { this.backFrom = null; s = eyes; }
    this.cur = s;
    // shake
    this.shakeT += dt;
    const sk = this.shakeK * Math.exp(-this.shakeT * 5);
    if (sk < 0.002) this.shakeK = 0;
    this.punch = Math.max(0, this.punch - dt * 1.6);
    cam.position.copy(s.pos);
    if (sk > 0) cam.position.add(new THREE.Vector3(Math.sin(this.shakeT * 53) * sk * 0.08, Math.sin(this.shakeT * 67 + 1) * sk * 0.06, Math.cos(this.shakeT * 59) * sk * 0.08));
    cam.up.set(0, 1, 0);
    cam.lookAt(s.look);
    if (s.roll !== 0) cam.rotateZ(s.roll);
    const fov = s.fov * (1 - this.punch * 0.18);
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
}
