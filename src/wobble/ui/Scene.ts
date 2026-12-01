// The Wobble Wheels stage, drawn in 2D on a canvas. Bright, chunky tracks: grass-topped ground over dirt, glossy ice,
// springy bounce pads, arrow boost pads, red hazard blocks with spikes, checkpoint flags, a chequered finish, spinning
// coins, and parallax scenery for each world (hills, pines, dunes, snow, a neon city, candy, the moon, lava, palms,
// clouds). The jelly car is drawn as a smooth squishy outline through its body points, with a window, a face and
// rolling wheels. The camera is cinematic: a fly-over of the stage from the finish back to the start, a follow that
// looks ahead and pulls back with speed, a shake on hard landings, a slow-motion push-in at the finish line, a pause on
// a crash. Physics run here at a fixed 120 Hz (physics.ts); the app hears about coins, checkpoints, crashes and the end.
import { BODY_N, DT, WHEEL_R, cloneCar, newCar, speedOf, step, TrackIndex, type Car, type CarEvent, type Input, type Seg, type Track } from "../physics";
import { Bot, groundAt, type World } from "../track";
import { SKINS, type Skin } from "./skins";

export type SceneEvent = { e: "coin"; n: number } | { e: "checkpoint"; n: number } | { e: "crash"; why: string } | { e: "finish"; time: number } | { e: "progress"; f: number; time: number };
export type SceneSound = "land" | "bounce" | "boost" | "crash" | "coin" | "checkpoint" | "finish" | "jump" | "respawn";
export interface SceneHooks { canPlay: () => boolean; event: (e: SceneEvent) => void; sound: (s: SceneSound, n?: number) => void }

interface Puff { x: number; y: number; vx: number; vy: number; life: number; c: string; r: number }

export class WobbleScene {
  private cv: HTMLCanvasElement; private g: CanvasRenderingContext2D;
  private dpr = 1; private w = 1; private h = 1;
  private track: Track | null = null; private ix: TrackIndex | null = null; private world: World | null = null; private skin: Skin = SKINS[0];
  private car: Car | null = null; private bot = new Bot(); private saved: Car | null = null;
  private got = new Set<number>(); private cpNext = 0;
  private puffs: Puff[] = [];
  private running = false; private acc = 0; private slow = 1; private ended = false; private crashT = -1; private lastProg = 0;
  input: Input = { gas: 0, tilt: 0 };
  auto = false;
  // camera
  private camX = 0; private camY = 0; private zoom = 1; private shake = 0; private introT = 99; private introLen = 2.6; private finishT = -1;
  private raf = 0; private last = 0; private disposed = false; private visible = true;
  private ro: ResizeObserver; private io: IntersectionObserver;
  private onEv = (e: CarEvent, x: number, y: number, n: number) => this.carEvent(e, x, y, n);

  constructor(private el: HTMLElement, private hooks: SceneHooks) {
    this.cv = document.createElement("canvas");
    Object.assign(this.cv.style, { display: "block", touchAction: "none", width: "100%", height: "100%" });
    el.appendChild(this.cv);
    this.g = this.cv.getContext("2d")!;
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el);
    this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.kick(); }); this.io.observe(el);
    document.addEventListener("visibilitychange", this.kick);
    this.resize();
  }
  private resize() {
    this.w = this.el.clientWidth || 360; this.h = this.el.clientHeight || 640;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cv.width = Math.round(this.w * this.dpr); this.cv.height = Math.round(this.h * this.dpr);
    this.kick();
  }
  /** metres across the screen (more on wide screens, a closer view on phones) */
  private viewW() { return (this.w > this.h ? 22 : 13.5) * this.zoom; }

  // ------------------------------------------------------------ a stage
  load(track: Track, world: World, skin: string) {
    this.track = track; this.ix = new TrackIndex(track); this.world = world; this.setSkin(skin);
    this.reset(true);
    this.introT = 0; this.finishT = -1;
    this.kick();
  }
  setSkin(id: string) { this.skin = SKINS.find((s) => s.id === id) ?? SKINS[0]; this.kick(); }
  private reset(full: boolean) {
    const tr = this.track!;
    if (full) { this.got.clear(); this.cpNext = 0; this.saved = null; }
    this.car = this.saved ? cloneCar(this.saved) : newCar(tr.start, tr.startY);
    this.acc = 0; this.ended = false; this.crashT = -1; this.slow = 1;
    if (full) { this.camX = this.car.cx; this.camY = this.car.cy; }
  }
  start() { this.running = true; this.introT = Math.max(this.introT, this.introLen); this.kick(); }
  stop() { this.running = false; }
  /** back to the last checkpoint (or the start) */
  respawn() { this.reset(false); this.running = true; this.hooks.sound("respawn"); this.kick(); }
  restart() { this.reset(true); this.running = true; this.kick(); }
  get time() { return this.car?.t ?? 0; }
  skipIntro() { if (this.introT < this.introLen) { this.introT = this.introLen; return true; } return false; }

  private carEvent(e: CarEvent, x: number, y: number, n: number) {
    if (e === "land") { this.shake = Math.min(1, this.shake + n * 0.03); this.dust(x, y, 6 + n, "#ffffff"); this.hooks.sound("land", n); }
    else if (e === "bounce") { this.dust(x, y, 14, "#ffe45a"); this.hooks.sound("bounce"); }
    else if (e === "boost") { this.dust(x, y, 16, "#5ae8ff"); this.hooks.sound("boost"); }
  }
  private dust(x: number, y: number, n: number, c: string) {
    for (let k = 0; k < n && this.puffs.length < 300; k++) this.puffs.push({ x, y, vx: (Math.random() - 0.5) * 6, vy: Math.random() * 4, life: 0.4 + Math.random() * 0.4, c, r: 0.12 + Math.random() * 0.2 });
  }
  private splat() {
    const c = this.car!;
    for (let i = 0; i < BODY_N; i++) for (let k = 0; k < 3; k++) this.puffs.push({ x: c.px[i], y: c.py[i], vx: (c.px[i] - c.cx) * 6 + (Math.random() - 0.5) * 5, vy: (c.py[i] - c.cy) * 6 + Math.random() * 6, life: 0.7 + Math.random() * 0.5, c: this.skin.body, r: 0.15 + Math.random() * 0.2 });
  }

  // ------------------------------------------------------------ loop
  private inFrame = false; private again = false;
  private kick = () => { if (this.inFrame) { this.again = true; return; } if (!this.raf && !this.disposed && this.visible && !document.hidden) { this.last = performance.now(); this.raf = requestAnimationFrame(this.frame); } };
  private frame = (now: number) => {
    this.raf = 0;
    if (this.disposed) return;
    this.inFrame = true; this.again = false;
    const rdt = Math.max(0, Math.min(0.05, (now - this.last) / 1000)); this.last = now;
    const c = this.car, tr = this.track, ix = this.ix;
    if (c && tr && ix) {
      // slow motion at the finish line and on a crash
      const target = this.finishT >= 0 ? 0.3 : this.crashT >= 0 ? 0.25 : 1;
      this.slow += (target - this.slow) * Math.min(1, rdt * 8);
      if (this.running && this.hooks.canPlay() && this.introT >= this.introLen && !this.ended && this.crashT < 0) {
        this.acc += rdt * this.slow;
        let n = 0;
        while (this.acc >= DT && n < 10) {
          this.acc -= DT; n++;
          const inp = this.auto ? this.bot.think(c, ix) : this.input;
          step(c, ix, inp, this.onEv);
          // coins and checkpoints
          for (let k = 0; k < tr.coins.length; k++) { if (this.got.has(k)) continue; const p = tr.coins[k]; if (Math.abs(p.x - c.cx) < 1.4 && Math.abs(p.y - c.cy) < 1.4) { this.got.add(k); this.hooks.event({ e: "coin", n: this.got.size }); this.hooks.sound("coin"); this.dust(p.x, p.y, 6, "#ffd23a"); } }
          while (this.cpNext < tr.checkpoints.length && c.cx > tr.checkpoints[this.cpNext]) {
            const fresh = newCar(tr.checkpoints[this.cpNext] + 1, groundAt(ix, tr.checkpoints[this.cpNext] + 1).y + 1.3);
            fresh.t = c.t; this.saved = fresh; this.cpNext++;
            this.hooks.event({ e: "checkpoint", n: this.cpNext }); this.hooks.sound("checkpoint");
          }
          if (c.dead) { this.crashT = 0; this.splat(); this.shake = 1; this.hooks.sound("crash"); this.hooks.event({ e: "crash", why: c.dead }); break; }
          if (c.done) { this.ended = true; this.finishT = 0; this.hooks.sound("finish"); this.hooks.event({ e: "finish", time: c.t }); break; }
        }
        if (c.cx > tr.finish - 6 && this.finishT < 0 && !this.ended) { /* the slow-mo starts right at the line */ }
        if (now - this.lastProg > 150) { this.lastProg = now; this.hooks.event({ e: "progress", f: Math.max(0, Math.min(1, (c.cx - tr.start) / (tr.finish - tr.start))), time: c.t }); }
      }
      if (this.crashT >= 0) { this.crashT += rdt; if (this.crashT > 0.9 && this.auto) this.respawn(); }
      if (this.finishT >= 0) { this.finishT += rdt; if (this.finishT < 2) { /* coast past the line */ const inp: Input = { gas: 0.4, tilt: 0 }; for (let k = 0; k < 2; k++) step(c, ix, inp); } }
    }
    for (let k = this.puffs.length - 1; k >= 0; k--) { const p = this.puffs[k]; p.vy -= 12 * rdt; p.x += p.vx * rdt; p.y += p.vy * rdt; p.life -= rdt; if (p.life <= 0) this.puffs.splice(k, 1); }
    this.updateCamera(rdt);
    this.draw(now / 1000);
    this.inFrame = false;
    if (!this.raf) this.raf = requestAnimationFrame(this.frame);
  };
  private updateCamera(dt: number) {
    const c = this.car, tr = this.track; if (!c || !tr) return;
    const v = speedOf(c);
    let tx = c.cx + Math.max(-2, Math.min(6, v * 0.38)), ty = c.cy + 1.2;
    let tz = 1 + Math.min(0.35, Math.abs(v) / 50) + Math.min(0.25, c.airT * 0.15);
    if (this.finishT >= 0) tz = 0.85;
    if (this.introT < this.introLen) {
      // the fly-over: from the finish back to the start, zoomed out
      this.introT += dt;
      const u = Math.min(1, this.introT / this.introLen), e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      tx = tr.finish + (c.cx + 3 - tr.finish) * e; ty = c.cy + 3 * (1 - e) + 1.2; tz = 1.6 - 0.6 * e;
      this.camX = tx; this.camY = ty; this.zoom = tz;
    } else {
      this.camX += (tx - this.camX) * Math.min(1, dt * 5); this.camY += (ty - this.camY) * Math.min(1, dt * 3.5); this.zoom += (tz - this.zoom) * Math.min(1, dt * 2);
    }
    this.shake = Math.max(0, this.shake - dt * 2.5);
  }

  // ------------------------------------------------------------ drawing
  private draw(T: number) {
    const g = this.g, w = this.w, h = this.h, W = this.world, tr = this.track, c = this.car;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // sky
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, W?.sky[0] ?? "#7ad0ff"); sky.addColorStop(1, W?.sky[1] ?? "#e8f8ff"); g.fillStyle = sky; g.fillRect(0, 0, w, h);
    if (!W || !tr || !c) return;
    const s = w / this.viewW();
    const jx = (Math.random() - 0.5) * this.shake * 10, jy = (Math.random() - 0.5) * this.shake * 10;
    const X = (x: number) => (x - this.camX) * s + w / 2 + jx, Y = (y: number) => h * 0.58 - (y - this.camY) * s + jy;
    this.parallax(T, s);
    // the track: solid shapes filled under the surface, then the surface bands
    const vx0 = this.camX - w / s / 2 - 4, vx1 = this.camX + w / s / 2 + 4;
    g.lineJoin = "round"; g.lineCap = "round";
    for (const sg of tr.segs) {
      if (Math.max(sg.ax, sg.bx) < vx0 || Math.min(sg.ax, sg.bx) > vx1) continue;
      if (sg.s === "red") continue;
      if (sg.ny > 0.3) {
        // a top surface: fill the dirt below it, a grass band on top
        const ox = 0.6 / s; g.fillStyle = W.dirt; g.beginPath(); g.moveTo(X(sg.ax) - 1, Y(sg.ay)); g.lineTo(X(sg.bx) + 1, Y(sg.by)); g.lineTo(X(sg.bx) + 1, Y(sg.by - 40)); g.lineTo(X(sg.ax) - 1, Y(sg.ay - 40)); g.closePath(); g.fill(); void ox;
        g.fillStyle = W.ground; g.beginPath(); g.moveTo(X(sg.ax) - 1, Y(sg.ay)); g.lineTo(X(sg.bx) + 1, Y(sg.by)); g.lineTo(X(sg.bx) + 1, Y(sg.by - 1.2)); g.lineTo(X(sg.ax) - 1, Y(sg.ay - 1.2)); g.closePath(); g.fill();
      }
    }
    for (const sg of tr.segs) {
      if (Math.max(sg.ax, sg.bx) < vx0 || Math.min(sg.ax, sg.bx) > vx1 || sg.s === "red") continue;
      const col = sg.s === "ice" ? "#bff4ff" : sg.s === "bounce" ? "#ffd23a" : sg.s === "boost" ? "#5ae8ff" : W.top;
      g.strokeStyle = col; g.lineWidth = Math.max(3, s * (sg.ny > 0.3 ? 0.32 : 0.18));
      g.beginPath(); g.moveTo(X(sg.ax), Y(sg.ay)); g.lineTo(X(sg.bx), Y(sg.by)); g.stroke();
      if (sg.s === "ice" && sg.ny > 0.3) { g.strokeStyle = "rgba(255,255,255,.8)"; g.lineWidth = Math.max(1, s * 0.06); g.beginPath(); g.moveTo(X(sg.ax), Y(sg.ay) + s * 0.04); g.lineTo(X(sg.bx), Y(sg.by) + s * 0.04); g.stroke(); }
      if (sg.s === "boost") { g.fillStyle = "#ffffff"; const L = Math.hypot(sg.bx - sg.ax, sg.by - sg.ay); for (let d = 0.5; d < L; d += 1.2) { const u = d / L, px = sg.ax + (sg.bx - sg.ax) * u, py = sg.ay + (sg.by - sg.ay) * u; const ph = ((T * 4 + d) % 1.2) / 1.2; g.globalAlpha = 0.5 + ph * 0.5; chevron(g, X(px), Y(py) - s * 0.25, s * 0.28); } g.globalAlpha = 1; }
      if (sg.s === "bounce") { g.fillStyle = "#ff8a1a"; const mx = (sg.ax + sg.bx) / 2, my = (sg.ay + sg.by) / 2; g.beginPath(); g.arc(X(mx), Y(my) - s * 0.05, s * 0.28 * (1 + Math.sin(T * 8) * 0.1), 0, Math.PI * 2); g.fill(); }
    }
    // red hazards: blocks with white stripes and spikes
    for (const sg of tr.segs) {
      if (sg.s !== "red" || !(sg.ny > 0.5) || Math.max(sg.ax, sg.bx) < vx0 || Math.min(sg.ax, sg.bx) > vx1) continue;
      const x0 = Math.min(sg.ax, sg.bx), x1 = Math.max(sg.ax, sg.bx), yTop = sg.ay;
      // its box: find the bottom edge (the matching red segment below)
      let yBot = yTop - 0.35; for (const o of tr.segs) if (o.s === "red" && o.ny < -0.5 && Math.abs(Math.min(o.ax, o.bx) - x0) < 0.01) yBot = o.ay;
      g.fillStyle = "#e8283a"; g.fillRect(X(x0), Y(yTop), (x1 - x0) * s, (yTop - yBot) * s);
      g.fillStyle = "rgba(255,255,255,.55)"; for (let xx = x0; xx < x1; xx += 0.7) { g.beginPath(); g.moveTo(X(xx), Y(yBot)); g.lineTo(X(Math.min(x1, xx + 0.3)), Y(yBot)); g.lineTo(X(Math.min(x1, xx + 0.55)), Y(yTop)); g.lineTo(X(Math.min(x1, xx + 0.25)), Y(yTop)); g.closePath(); g.fill(); }
      const under = groundAt(this.ix!, (x0 + x1) / 2).y, ceiling = under > -Infinity && yBot > under + 1;
      g.fillStyle = "#ff3a4a";
      if (ceiling) { for (let xx = x0; xx < x1 - 0.05; xx += 0.45) { g.beginPath(); g.moveTo(X(xx), Y(yBot)); g.lineTo(X(xx + 0.22), Y(yBot - 0.35)); g.lineTo(X(Math.min(x1, xx + 0.45)), Y(yBot)); g.closePath(); g.fill(); } }
      else { for (let xx = x0; xx < x1 - 0.05; xx += 0.45) { g.beginPath(); g.moveTo(X(xx), Y(yTop)); g.lineTo(X(xx + 0.22), Y(yTop + 0.35)); g.lineTo(X(Math.min(x1, xx + 0.45)), Y(yTop)); g.closePath(); g.fill(); } }
    }
    // checkpoints and the finish
    tr.checkpoints.forEach((cx, k) => { const gy = groundAt(this.ix!, cx).y; flag(g, X(cx), Y(gy), s, k < this.cpNext ? "#3ad05a" : "#ffffff", T); });
    { const gy = groundAt(this.ix!, tr.finish).y; finishArch(g, X(tr.finish), Y(gy), s, T); }
    // coins
    tr.coins.forEach((p, k) => { if (this.got.has(k) || p.x < vx0 || p.x > vx1) return; coin(g, X(p.x), Y(p.y + Math.sin(T * 3 + k) * 0.1), s * 0.38, T + k * 0.3); });
    // the car
    if (this.crashT < 0) this.drawCar(c, X, Y, s, T);
    // puffs
    for (const p of this.puffs) { g.globalAlpha = Math.min(1, p.life * 2.5); g.fillStyle = p.c; g.beginPath(); g.arc(X(p.x), Y(p.y), p.r * s, 0, Math.PI * 2); g.fill(); }
    g.globalAlpha = 1;
    // a soft vignette
    const vg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.max(w, h) * 0.75); vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,.18)"); g.fillStyle = vg; g.fillRect(0, 0, w, h);
  }
  private drawCar(c: Car, X: (x: number) => number, Y: (y: number) => number, s: number, T: number) {
    const g = this.g, sk = this.skin;
    // wheels behind the body
    for (const wh of c.w) {
      const wx = X(wh.x), wy = Y(wh.y), r = WHEEL_R * s;
      g.fillStyle = "#1e1e2a"; g.beginPath(); g.arc(wx, wy, r, 0, Math.PI * 2); g.fill();
      g.fillStyle = sk.rim; g.beginPath(); g.arc(wx, wy, r * 0.55, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "#1e1e2a"; g.lineWidth = Math.max(1.5, r * 0.14);
      for (let k = 0; k < 3; k++) { const a = -wh.a + (k * Math.PI * 2) / 3; g.beginPath(); g.moveTo(wx, wy); g.lineTo(wx + Math.cos(a) * r * 0.5, wy + Math.sin(a) * r * 0.5); g.stroke(); }
    }
    // the jelly body: a closed curve through the (squishing) outline points, lightly rounded so it stays car-shaped
    const n = BODY_N, pts: [number, number][] = [];
    for (let i = 0; i < n; i++) pts.push([X(c.px[i]), Y(c.py[i])]);
    const path = () => { g.beginPath(); for (let i = 0; i < n; i++) { const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n]; if (i === 0) g.moveTo(p1[0], p1[1]); g.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 9, p1[1] + (p2[1] - p0[1]) / 9, p2[0] - (p3[0] - p1[0]) / 9, p2[1] - (p3[1] - p1[1]) / 9, p2[0], p2[1]); } g.closePath(); };
    g.fillStyle = "rgba(0,0,0,.18)"; g.save(); g.translate(0, s * 0.1); path(); g.fill(); g.restore();
    const cx = X(c.cx), cy = Y(c.cy);
    const grad = g.createLinearGradient(cx, cy - s * 0.75, cx, cy + s * 0.45); grad.addColorStop(0, mix(sk.body, "#ffffff", 0.3)); grad.addColorStop(0.55, sk.body); grad.addColorStop(1, mix(sk.body, "#000000", 0.28));
    g.fillStyle = grad; path(); g.fill();
    const dark = mix(sk.body, "#000000", 0.5);
    g.strokeStyle = dark; g.lineWidth = Math.max(2, s * 0.07); g.lineJoin = "round"; path(); g.stroke();
    // the cabin glass: the windshield base (3), roof front (4), roof back (5) and rear-window base (6), pulled in a little
    const P = (i: number) => pts[i];
    const mid = [(P(3)[0] + P(4)[0] + P(5)[0] + P(6)[0]) / 4, (P(3)[1] + P(4)[1] + P(5)[1] + P(6)[1]) / 4];
    const inset = (p: [number, number], k: number): [number, number] => [p[0] + (mid[0] - p[0]) * k, p[1] + (mid[1] - p[1]) * k];
    const a = inset(P(3), 0.18), b = inset(P(4), 0.22), cc = inset(P(5), 0.22), d = inset(P(6), 0.18);
    // the pillar between the front and back windows
    const pt = [(b[0] + cc[0]) / 2 + (b[0] - cc[0]) * 0.08, (b[1] + cc[1]) / 2], pb = [(a[0] + d[0]) / 2 + (a[0] - d[0]) * 0.08, (a[1] + d[1]) / 2];
    g.fillStyle = "rgba(190,236,255,.95)"; g.strokeStyle = dark; g.lineWidth = Math.max(1.5, s * 0.045);
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(pt[0] + s * 0.04, pt[1]); g.lineTo(pb[0] + s * 0.04, pb[1]); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(pt[0] - s * 0.04, pt[1]); g.lineTo(cc[0], cc[1]); g.lineTo(d[0], d[1]); g.lineTo(pb[0] - s * 0.04, pb[1]); g.closePath(); g.fill(); g.stroke();
    // a shine across the glass
    g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = Math.max(1.5, s * 0.05); g.beginPath(); g.moveTo(a[0] + (b[0] - a[0]) * 0.3 + s * 0.06, a[1] + (b[1] - a[1]) * 0.3); g.lineTo(a[0] + (b[0] - a[0]) * 0.7 + s * 0.1, a[1] + (b[1] - a[1]) * 0.7); g.stroke();
    // the door line, the headlight at the front bumper (1), the taillight at the back (8), the body shine, the stripe
    g.save(); g.translate(cx, cy); g.rotate(-c.ang);
    g.strokeStyle = mix(sk.body, "#000000", 0.35); g.lineWidth = Math.max(1, s * 0.035);
    g.beginPath(); g.moveTo(-s * 0.05, -s * 0.05); g.lineTo(-s * 0.05, s * 0.3); g.stroke();
    g.fillStyle = dark; g.fillRect(s * 0.1, s * 0.05, s * 0.16, s * 0.04);
    if (sk.stripe) { g.fillStyle = sk.stripe; g.fillRect(-s * 1.05, s * 0.12, s * 2.1, s * 0.08); }
    g.fillStyle = "rgba(255,255,255,.35)"; g.beginPath(); g.ellipse(s * 0.75, -s * 0.12, s * 0.32, s * 0.05, -0.1, 0, Math.PI * 2); g.fill();
    g.restore();
    const hl = P(1), tl = P(8);
    g.fillStyle = "#fff6b0"; g.strokeStyle = dark; g.lineWidth = Math.max(1, s * 0.03); g.beginPath(); g.ellipse(hl[0] - s * 0.06, hl[1] + s * 0.06, s * 0.09, s * 0.07, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = "#ff3a3a"; g.beginPath(); g.ellipse(tl[0] + s * 0.06, tl[1] + s * 0.02, s * 0.07, s * 0.06, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    void T;
  }
  private parallax(T: number, s: number) {
    const g = this.g, W = this.world!, w = this.w, h = this.h;
    const far = mix(W.sky[1], W.ground, 0.35), near = mix(W.sky[1], W.ground, 0.6);
    const layer = (k: number, col: string, base: number, amp: number, wl: number) => {
      const off = this.camX * s * k;
      g.fillStyle = col; g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w + 20; x += 20) { const wx = (x + off) / (wl * s); g.lineTo(x, h * base - Math.sin(wx) * amp * s - Math.sin(wx * 2.3 + 1) * amp * 0.4 * s); }
      g.lineTo(w, h); g.closePath(); g.fill();
    };
    if (W.deco === "moon" || W.deco === "city" || W.deco === "lava") { g.fillStyle = "rgba(255,255,255,.7)"; for (let k = 0; k < 40; k++) { const x = ((k * 97 - this.camX * s * 0.02) % w + w) % w, y = (k * 53) % (h * 0.5); g.fillRect(x, y, 2, 2); } }
    if (W.deco === "clouds" || W.deco === "hills" || W.deco === "palms") { g.fillStyle = "rgba(255,255,255,.85)"; for (let k = 0; k < 5; k++) { const x = ((k * 260 - this.camX * s * 0.05 + T * 6) % (w + 300) + w + 300) % (w + 300) - 150, y = 40 + (k * 47) % (h * 0.3); cloud(g, x, y, 30 + (k % 3) * 14); } }
    if (W.deco === "city") { for (let k = 0; k < 18; k++) { const bw = 40 + (k * 37) % 50, bh = 80 + (k * 71) % 160, x = ((k * 90 - this.camX * s * 0.15) % (w + 200) + w + 200) % (w + 200) - 100; g.fillStyle = k % 2 ? "#2a1a4a" : "#3a2a6a"; g.fillRect(x, h * 0.6 - bh, bw, bh + h); g.fillStyle = "#ffe45a"; for (let y = h * 0.6 - bh + 10; y < h * 0.6; y += 18) for (let xx = x + 6; xx < x + bw - 6; xx += 12) if ((xx * 7 + y) % 5 < 2) g.fillRect(xx, y, 5, 7); } }
    layer(0.12, far, 0.5, 2.4, 9);
    layer(0.28, near, 0.6, 1.6, 5);
    if (W.deco === "pines" || W.deco === "snow") { g.fillStyle = W.deco === "snow" ? "#e8f4ff" : mix(W.ground, "#000000", 0.25); for (let k = 0; k < 14; k++) { const x = ((k * 110 - this.camX * s * 0.35) % (w + 200) + w + 200) % (w + 200) - 100, y = h * 0.64; g.beginPath(); g.moveTo(x, y - 70 - (k % 3) * 18); g.lineTo(x - 24, y); g.lineTo(x + 24, y); g.closePath(); g.fill(); } }
    if (W.deco === "palms") { g.strokeStyle = "#8a5a3a"; g.lineWidth = 6; g.fillStyle = "#3aa84a"; for (let k = 0; k < 8; k++) { const x = ((k * 190 - this.camX * s * 0.35) % (w + 300) + w + 300) % (w + 300) - 150, y = h * 0.64; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 10, y - 50, x + 4, y - 90); g.stroke(); for (let a = 0; a < 5; a++) { g.beginPath(); g.ellipse(x + 4 + Math.cos(a * 1.26) * 22, y - 92 + Math.sin(a * 1.26) * 8, 26, 7, a * 1.26, 0, Math.PI * 2); g.fill(); } } }
    if (W.deco === "candy") { for (let k = 0; k < 9; k++) { const x = ((k * 170 - this.camX * s * 0.35) % (w + 300) + w + 300) % (w + 300) - 150, y = h * 0.64; g.fillStyle = "#ffffff"; g.fillRect(x - 3, y - 80, 6, 80); g.fillStyle = ["#ff5aa0", "#5ad0ff", "#ffd23a"][k % 3]; g.beginPath(); g.arc(x, y - 86, 22, 0, Math.PI * 2); g.fill(); } }
    if (W.deco === "lava") { g.fillStyle = "rgba(255,120,40,.35)"; g.fillRect(0, h * 0.9, w, h * 0.1); }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect(); this.io.disconnect();
    document.removeEventListener("visibilitychange", this.kick);
    this.cv.remove();
  }
}

function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t), gg = Math.round(((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t), bl = Math.round((pa & 255) * (1 - t) + (pb & 255) * t);
  return `#${((1 << 24) | (r << 16) | (gg << 8) | bl).toString(16).slice(1)}`;
}
function chevron(g: CanvasRenderingContext2D, x: number, y: number, r: number) { g.beginPath(); g.moveTo(x - r * 0.5, y - r * 0.6); g.lineTo(x + r * 0.4, y); g.lineTo(x - r * 0.5, y + r * 0.6); g.lineTo(x - r * 0.2, y); g.closePath(); g.fill(); }
function cloud(g: CanvasRenderingContext2D, x: number, y: number, r: number) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.arc(x + r * 0.9, y + r * 0.2, r * 0.75, 0, Math.PI * 2); g.arc(x - r * 0.9, y + r * 0.25, r * 0.7, 0, Math.PI * 2); g.fill(); }
function coin(g: CanvasRenderingContext2D, x: number, y: number, r: number, t: number) {
  const sx = Math.abs(Math.cos(t * 3)) * 0.85 + 0.15;
  g.fillStyle = "#c88a00"; g.beginPath(); g.ellipse(x, y + r * 0.08, r * sx, r, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#ffd23a"; g.beginPath(); g.ellipse(x, y, r * sx, r, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#fff4b0"; g.beginPath(); g.ellipse(x - r * 0.25 * sx, y - r * 0.3, r * 0.2 * sx, r * 0.3, 0, 0, Math.PI * 2); g.fill();
}
function flag(g: CanvasRenderingContext2D, x: number, y: number, s: number, col: string, t: number) {
  g.strokeStyle = "#5a5a6a"; g.lineWidth = Math.max(2, s * 0.08); g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - s * 2.6); g.stroke();
  g.fillStyle = col; g.beginPath(); g.moveTo(x, y - s * 2.6); g.quadraticCurveTo(x + s * 0.6, y - s * (2.45 + Math.sin(t * 5) * 0.08), x + s * 1.1, y - s * 2.3); g.lineTo(x, y - s * 1.95); g.closePath(); g.fill();
  g.strokeStyle = "rgba(0,0,0,.25)"; g.lineWidth = 1; g.stroke();
}
function finishArch(g: CanvasRenderingContext2D, x: number, y: number, s: number, t: number) {
  const hgt = s * 4.2, half = s * 0.8;
  g.fillStyle = "#3a3a4a"; g.fillRect(x - half - s * 0.12, y - hgt, s * 0.24, hgt); g.fillRect(x + half - s * 0.12, y - hgt, s * 0.24, hgt);
  const cells = 8, cw = (half * 2) / cells;
  for (let i = 0; i < cells; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? "#1e1e2a" : "#ffffff"; g.fillRect(x - half + i * cw, y - hgt - s * 0.2 + j * cw + Math.sin(t * 4 + i * 0.6) * s * 0.05, cw, cw); }
}
export type { Seg };
