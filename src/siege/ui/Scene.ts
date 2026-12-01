// The Bubble Siege board, drawn flat in 2D on a canvas. Glossy bubbles fill the board edge to edge around a warm glow
// in the middle; the cannon is a ringed disc with the loaded bubble inside and a red arrow that points where you aim,
// with a soft danger ring around it that pulses faster as the storm closes in. Aim by pointing or dragging (a dotted
// path and a ghost bubble show where the shot will settle), release or click to fire. Pops burst into droplets,
// cut-loose bubbles fall off the screen, storm waves pop in along the edge of the storm, freed stars fly up, bombs
// flash; the view gives a little punch on big pops and a shake on waves and losses. The rules live in engine.ts /
// play.ts; the app plays a shot and hands the result here to animate.
import { BLAST, BOMB, DANGER, EMPTY, HALF_X, HALF_Y, RAINBOW, STAR, STONE, cOf, fly, posX, posY, rOf, valid, type Grid } from "../engine";
import type { ShotResult } from "../play";
import type { World } from "../stage";

export type SceneSound = "shoot" | "bounce" | "place" | "pop" | "drop" | "star" | "bomb" | "wave" | "swap";
export interface SceneHooks { canAim: () => boolean; fire: (angle: number) => void; swap: () => void; sound: (s: SceneSound, n?: number) => void; landed: () => void }

const R = 0.5;                                  // bubble radius in board units (the grid spacing is 1)
interface Fx { kind: "pop" | "drop" | "grow" | "star"; x: number; y: number; vx: number; vy: number; t: number; colour: number; cell: number; spin: number }
interface Dot { x: number; y: number; vx: number; vy: number; life: number; c: string; r: number }

export class SiegeScene {
  private cv: HTMLCanvasElement; private g: CanvasRenderingContext2D;
  private dpr = 1; private w = 1; private h = 1; private scale = 30; private ox = 0; private oy = 0;
  private world: World | null = null;
  private sprites: HTMLCanvasElement[] = [];      // 0–5 colours, 6 star, 7 bomb, 8 stone, 9 rainbow, 10 blast
  private grid: Grid | null = null;
  private hidden = new Set<number>();
  private fx: Fx[] = []; private dots: Dot[] = [];
  private cur = 0; private nxt = 1;
  private flight: { path: number[]; t: number; len: number; res: ShotResult } | null = null;
  private shotX = 0; private shotY = 0;
  private aim = Math.PI / 2; private aiming = false; private dragging = false; private isMouse = true;
  private aimPath: number[] = []; private ghost = -1;
  private pressure = 0; private punch = 0; private shake = 0; private winT = -1; private loseT = -1; private introT = 0;
  private pendingAfter: Grid | null = null;
  bot = false;
  private raf = 0; private last = 0; private disposed = false; private visible = true;
  private ro: ResizeObserver; private io: IntersectionObserver;

  constructor(private el: HTMLElement, private hooks: SceneHooks) {
    this.cv = document.createElement("canvas");
    Object.assign(this.cv.style, { display: "block", touchAction: "none", width: "100%", height: "100%" });
    el.appendChild(this.cv);
    this.g = this.cv.getContext("2d")!;
    const cv = this.cv;
    cv.addEventListener("pointerdown", (e) => {
      this.isMouse = e.pointerType === "mouse";
      cv.setPointerCapture(e.pointerId);
      if (this.overCannon(e.clientX, e.clientY)) { this.hooks.swap(); return; }
      this.dragging = true; this.pointAt(e.clientX, e.clientY);
    });
    cv.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" || this.dragging) this.pointAt(e.clientX, e.clientY); });
    cv.addEventListener("pointerup", () => { if (this.dragging && this.aiming && !this.flight && this.hooks.canAim()) this.hooks.fire(this.aim); this.dragging = false; if (!this.isMouse) this.aiming = false; this.updateAim(); });
    cv.addEventListener("pointerleave", () => { if (this.isMouse) { this.aiming = false; this.updateAim(); } });
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el);
    this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.kick(); }); this.io.observe(el);
    document.addEventListener("visibilitychange", this.kick);
    this.resize();
  }

  // ------------------------------------------------------------ layout
  private resize() {
    this.w = this.el.clientWidth || 360; this.h = this.el.clientHeight || 640;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cv.width = Math.round(this.w * this.dpr); this.cv.height = Math.round(this.h * this.dpr);
    // fit the board between the HUD (top) and the buttons (bottom)
    const top = this.w < this.h ? 106 : 100, bottom = this.w < this.h ? 96 : 84;
    const bw = HALF_X * 2 + 0.6, bh = HALF_Y * 2 + 0.6;
    this.scale = Math.min((this.w - 16) / bw, (this.h - top - bottom) / bh);
    this.ox = this.w / 2; this.oy = top + (this.h - top - bottom) / 2;
    this.makeSprites();
    this.kick();
  }
  private sx(x: number) { return this.ox + x * this.scale; }
  private sy(y: number) { return this.oy - y * this.scale; }
  private toBoard(cx: number, cy: number) { const r = this.cv.getBoundingClientRect(); return { x: (cx - r.left - this.ox) / this.scale, y: -(cy - r.top - this.oy) / this.scale }; }
  private overCannon(cx: number, cy: number) { const p = this.toBoard(cx, cy); return Math.hypot(p.x, p.y) < 0.95; }
  private pointAt(cx: number, cy: number) {
    const p = this.toBoard(cx, cy);
    if (Math.hypot(p.x, p.y) < 0.95) { this.aiming = false; this.updateAim(); return; }
    this.aim = Math.atan2(p.y, p.x); this.aiming = true; this.updateAim();
  }
  setAim(a: number, show = true) { this.aim = a; this.aiming = show; this.updateAim(); }
  private updateAim() {
    const show = this.aiming && !!this.grid && !this.flight && this.hooks.canAim();
    if (!show) { this.aimPath = []; this.ghost = -1; this.kick(); return; }
    const f = fly(this.grid!, this.aim);
    this.aimPath = f.path; this.ghost = f.cell;
    this.kick();
  }

  // ------------------------------------------------------------ the bubble sprites (drawn once per size and world)
  private makeSprites() {
    const cols = this.world?.colours ?? ["#ff3a3a", "#3a7aff", "#3ad05a", "#ffd23a", "#b05aff", "#ff8ad0"];
    const px = Math.max(8, Math.round(this.scale * R * 2 * this.dpr));
    const mk = (draw: (g: CanvasRenderingContext2D, s: number) => void) => { const c = document.createElement("canvas"); c.width = c.height = px; draw(c.getContext("2d")!, px); return c; };
    const ball = (base: string) => (g: CanvasRenderingContext2D, s: number) => {
      const r = s / 2;
      // body: a light top-left to a deep bottom-right
      const gr = g.createRadialGradient(r * 0.7, r * 0.6, r * 0.1, r, r, r);
      gr.addColorStop(0, mix(base, "#ffffff", 0.45)); gr.addColorStop(0.55, base); gr.addColorStop(1, mix(base, "#000000", 0.35));
      g.fillStyle = gr; g.beginPath(); g.arc(r, r, r * 0.96, 0, Math.PI * 2); g.fill();
      // a soft rim and the glossy highlight
      g.strokeStyle = mix(base, "#000000", 0.4); g.lineWidth = Math.max(1, s * 0.03); g.stroke();
      g.fillStyle = "rgba(255,255,255,.8)"; g.beginPath(); g.ellipse(r * 0.68, r * 0.55, r * 0.32, r * 0.2, -0.6, 0, Math.PI * 2); g.fill();
      g.fillStyle = "rgba(255,255,255,.35)"; g.beginPath(); g.arc(r * 1.35, r * 1.4, r * 0.1, 0, Math.PI * 2); g.fill();
    };
    this.sprites = cols.map((c) => mk(ball(c)));
    // a star in a glass bubble
    this.sprites[6] = mk((g, s) => {
      const r = s / 2;
      const gr = g.createRadialGradient(r * 0.7, r * 0.6, 0, r, r, r); gr.addColorStop(0, "rgba(255,255,255,.95)"); gr.addColorStop(1, "rgba(160,220,255,.55)");
      g.fillStyle = gr; g.beginPath(); g.arc(r, r, r * 0.96, 0, Math.PI * 2); g.fill(); g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = s * 0.04; g.stroke();
      g.fillStyle = "#ffcc1a"; g.strokeStyle = "#c87a00"; g.lineWidth = s * 0.03; g.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.27 : r * 0.62; const x = r + Math.cos(a) * rr, y = r + Math.sin(a) * rr; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
      g.closePath(); g.fill(); g.stroke();
    });
    // a bomb with a lit fuse
    this.sprites[7] = mk((g, s) => {
      const r = s / 2; ball("#3a3a4a")(g, s);
      g.strokeStyle = "#c8a06a"; g.lineWidth = s * 0.06; g.beginPath(); g.moveTo(r, r * 0.25); g.quadraticCurveTo(r * 1.3, 0, r * 1.5, r * 0.15); g.stroke();
      g.fillStyle = "#ffb03a"; g.beginPath(); g.arc(r * 1.55, r * 0.15, s * 0.07, 0, Math.PI * 2); g.fill();
    });
    // a stone
    this.sprites[8] = mk((g, s) => {
      const r = s / 2; g.fillStyle = "#8a8a9a"; g.beginPath();
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, rr = r * (0.86 + ((i * 37) % 10) / 100); const x = r + Math.cos(a) * rr, y = r + Math.sin(a) * rr; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
      g.closePath(); g.fill(); g.strokeStyle = "#5a5a6a"; g.lineWidth = s * 0.04; g.stroke();
      g.fillStyle = "rgba(255,255,255,.25)"; g.beginPath(); g.ellipse(r * 0.75, r * 0.65, r * 0.3, r * 0.16, -0.5, 0, Math.PI * 2); g.fill();
    });
    // the rainbow bubble and the blast
    this.sprites[9] = mk((g, s) => {
      const r = s / 2; const cg = typeof g.createConicGradient === "function" ? g.createConicGradient(0, r, r) : null;
      if (cg) { ["#ff3a3a", "#ffb01a", "#ffe03a", "#3ad05a", "#3a8aff", "#b04aff", "#ff3a3a"].forEach((c, i) => cg.addColorStop(i / 6, c)); g.fillStyle = cg; } else g.fillStyle = "#ff8aff";
      g.beginPath(); g.arc(r, r, r * 0.96, 0, Math.PI * 2); g.fill();
      g.fillStyle = "rgba(255,255,255,.75)"; g.beginPath(); g.ellipse(r * 0.68, r * 0.55, r * 0.32, r * 0.2, -0.6, 0, Math.PI * 2); g.fill();
    });
    this.sprites[10] = mk((g, s) => { ball("#ff6a2a")(g, s); const r = s / 2; g.fillStyle = "#fff3a0"; g.font = `900 ${Math.round(s * 0.55)}px system-ui`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("✸", r, r * 1.05); });
  }
  private spriteOf(v: number) { return v === STAR ? 6 : v === BOMB ? 7 : v === STONE ? 8 : v === RAINBOW ? 9 : v === BLAST ? 10 : Math.max(0, Math.min(5, v)); }

  // ------------------------------------------------------------ what the app sets
  setWorld(w: World) { this.world = w; this.makeSprites(); this.introT = 0; this.winT = -1; this.loseT = -1; this.fx = []; this.dots = []; this.hidden.clear(); this.kick(); }
  setGrid(g: Grid) { this.grid = g; this.updateAim(); }
  setLoaded(cur: number, nxt: number) { this.cur = cur; this.nxt = nxt; this.kick(); }
  setPressure(p: number) { this.pressure = p; }
  get busy() { return !!this.flight; }

  // ------------------------------------------------------------ a shot
  play(res: ShotResult, before: Grid, after: Grid) {
    this.grid = before;
    const path = res.flight.path; let len = 0; for (let i = 2; i < path.length; i += 2) len += Math.hypot(path[i] - path[i - 2], path[i + 1] - path[i - 1]);
    this.flight = { path, t: 0, len, res }; this.shotX = 0; this.shotY = 0;
    this.aimPath = []; this.ghost = -1;
    this.pendingAfter = after;
    this.hooks.sound("shoot");
    this.kick();
  }
  private land() {
    const f = this.flight!, res = f.res, out = res.out; this.flight = null;
    const before = this.grid!, after = this.pendingAfter!; this.pendingAfter = null;
    this.hooks.sound("place");
    const px = out.placed >= 0 ? posX(rOf(out.placed), cOf(out.placed)) : 0, py = out.placed >= 0 ? posY(rOf(out.placed)) : 0;
    const colourAt = (i: number) => (i === out.placed ? out.colour : before[i]);
    const popped = out.popped.slice().sort((a, b) => Math.hypot(posX(rOf(a), cOf(a)) - px, posY(rOf(a)) - py) - Math.hypot(posX(rOf(b), cOf(b)) - px, posY(rOf(b)) - py));
    popped.forEach((i, n) => this.add("pop", i, colourAt(i), n * 0.035));
    out.dropped.forEach((i, n) => this.add("drop", i, before[i], 0.1 + n * 0.008));
    out.stars.forEach((i, n) => this.add("star", i, STAR, 0.08 + n * 0.08));
    out.bombs.forEach((i) => { this.burst(posX(rOf(i), cOf(i)), posY(rOf(i)), "#ffb03a", 28, 1.4); this.shake = Math.max(this.shake, 0.6); });
    if (popped.length) this.hooks.sound("pop", popped.length);
    if (out.dropped.length) setTimeout(() => this.hooks.sound("drop", out.dropped.length), 140);
    if (out.stars.length) setTimeout(() => this.hooks.sound("star", out.stars.length), 200);
    if (out.bombs.length) this.hooks.sound("bomb");
    if (popped.length + out.dropped.length >= 10) this.punch = 1;
    // the new board; the placed bubble settles in, the wave pops in a moment later
    if (out.placed >= 0 && !out.popped.includes(out.placed)) { this.hidden.add(out.placed); this.add("grow", out.placed, after[out.placed], 0); }
    for (const i of res.wave) this.hidden.add(i);
    this.grid = after;
    if (res.wave.length) setTimeout(() => { if (this.disposed) return; this.hooks.sound("wave", res.wave.length); this.shake = Math.max(this.shake, 0.35); res.wave.forEach((i, n) => this.add("grow", i, after[i], n * 0.03)); }, 380);
    this.hooks.landed();
  }
  private add(kind: Fx["kind"], cell: number, colour: number, delay: number) {
    const x = posX(rOf(cell), cOf(cell)), y = posY(rOf(cell));
    this.fx.push({ kind, x, y, vx: (Math.random() - 0.5) * 3 + x * 0.25, vy: 2 + Math.random() * 3, t: -delay, colour, cell, spin: (Math.random() - 0.5) * 8 });
  }
  private burst(x: number, y: number, c: string, n: number, speed = 1) {
    for (let k = 0; k < n && this.dots.length < 400; k++) { const a = Math.random() * Math.PI * 2, s = (2 + Math.random() * 5) * speed; this.dots.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.35 + Math.random() * 0.35, c, r: 0.06 + Math.random() * 0.08 }); }
  }
  win(left: number[]) {
    if (this.grid) left.forEach((i, n) => { this.add("pop", i, this.grid![i], 0.1 + n * 0.04); this.hidden.add(i); });
    setTimeout(() => { if (this.grid) for (const i of left) { this.grid[i] = EMPTY; this.hidden.delete(i); } }, 200 + left.length * 40);
    this.winT = 0; this.kick();
  }
  lose() { this.loseT = 0; this.shake = 1; this.kick(); }

  // ------------------------------------------------------------ loop
  private inFrame = false; private again = false;
  private kick = () => { if (this.inFrame) { this.again = true; return; } if (!this.raf && !this.disposed && this.visible && !document.hidden) { this.last = performance.now(); this.raf = requestAnimationFrame(this.frame); } };
  private frame = (now: number) => {
    this.raf = 0;
    if (this.disposed) return;
    this.inFrame = true; this.again = false;
    const dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000)); this.last = now;
    const T = now / 1000;
    this.introT += dt; this.punch = Math.max(0, this.punch - dt * 2); this.shake = Math.max(0, this.shake - dt * 2);
    if (this.winT >= 0) this.winT += dt;
    if (this.loseT >= 0) this.loseT += dt;
    // the shot in flight
    if (this.flight) {
      const f = this.flight; f.t += dt * 24;
      let d = Math.min(f.t, f.len);
      for (let i = 2; i < f.path.length; i += 2) {
        const L = Math.hypot(f.path[i] - f.path[i - 2], f.path[i + 1] - f.path[i - 1]);
        if (d <= L || i + 2 >= f.path.length) { const u = L ? Math.min(1, d / L) : 1; this.shotX = f.path[i - 2] + (f.path[i] - f.path[i - 2]) * u; this.shotY = f.path[i - 1] + (f.path[i + 1] - f.path[i - 1]) * u; break; }
        d -= L;
      }
      if (f.t >= f.len) this.land();
    }
    for (let k = this.fx.length - 1; k >= 0; k--) {
      const e = this.fx[k]; e.t += dt;
      if (e.t < 0) continue;
      if (e.kind === "pop" && e.t > 0.16) { this.burst(e.x, e.y, this.colour(e.colour), 8); this.fx.splice(k, 1); }
      else if (e.kind === "drop") { e.vy -= 26 * dt; e.x += e.vx * dt; e.y += e.vy * dt; if (e.t > 1.4) this.fx.splice(k, 1); }
      else if (e.kind === "star") { e.y += dt * 7; if (e.t > 0.7) { this.burst(e.x, e.y, "#ffe45a", 14); this.fx.splice(k, 1); } }
      else if (e.kind === "grow" && e.t > 0.26) { this.hidden.delete(e.cell); this.fx.splice(k, 1); }
    }
    for (let k = this.dots.length - 1; k >= 0; k--) { const d = this.dots[k]; d.vy -= 9 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.life -= dt; if (d.life <= 0) this.dots.splice(k, 1); }
    this.draw(T);
    this.inFrame = false;
    if (!this.raf) this.raf = requestAnimationFrame(this.frame);
  };
  private colour(v: number) { return v >= 0 && v < 6 ? this.world?.colours[v] ?? "#fff" : v === STAR ? "#ffe45a" : v === BOMB ? "#ffb03a" : "#cccccc"; }

  private draw(T: number) {
    const g = this.g, s = this.scale;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    // the view: a punch on big pops, a shake on waves, a slow zoom-in on a loss, a pop-in at the start
    const intro = Math.min(1, this.introT / 0.6), ie = 1 - Math.pow(1 - intro, 3);
    const zoom = (0.92 + 0.08 * ie) * (1 + Math.sin(this.punch * Math.PI) * 0.025) * (this.loseT >= 0 ? 1 + Math.min(0.12, this.loseT * 0.08) : 1);
    const jx = (Math.random() - 0.5) * this.shake * 8, jy = (Math.random() - 0.5) * this.shake * 8;
    g.translate(this.ox + jx, this.oy + jy); g.scale(zoom, zoom); g.translate(-this.ox, -this.oy);
    g.globalAlpha = ie;
    const w = this.world, bx0 = this.sx(-HALF_X - 0.3), by0 = this.sy(HALF_Y + 0.3), bw = (HALF_X * 2 + 0.6) * s, bh = (HALF_Y * 2 + 0.6) * s;
    // the board: a warm panel, a glow in the middle, a frame with little teeth along the walls
    const panel = g.createRadialGradient(this.ox, this.oy, s * 0.5, this.ox, this.oy, Math.max(bw, bh) * 0.7);
    panel.addColorStop(0, w ? mix(w.bg[1], "#ffffff", 0.45) : "#ffe0b0"); panel.addColorStop(0.45, w ? w.bg[1] : "#ffb07a"); panel.addColorStop(1, w ? w.bg[0] : "#ff7a5a");
    g.fillStyle = panel; roundRect(g, bx0, by0, bw, bh, s * 0.5); g.fill();
    g.lineWidth = s * 0.22; g.strokeStyle = "rgba(255,255,255,.9)"; roundRect(g, bx0, by0, bw, bh, s * 0.5); g.stroke();
    g.fillStyle = "rgba(255,255,255,.55)";
    for (let x = bx0 + s * 0.5; x < bx0 + bw - s * 0.3; x += s * 0.55) { tri(g, x, by0 + s * 0.11, s * 0.18, 1); tri(g, x, by0 + bh - s * 0.11, s * 0.18, -1); }
    // the danger zone: a soft disc and a ring that pulses faster as the storm closes in
    const pr = 0.5 + 0.5 * Math.sin(T * (2.5 + this.pressure * 10));
    g.fillStyle = `rgba(255,255,255,${0.16 + this.pressure * 0.1})`; g.beginPath(); g.arc(this.ox, this.oy, DANGER * s, 0, Math.PI * 2); g.fill();
    g.lineWidth = s * (0.07 + this.pressure * 0.05); g.strokeStyle = w ? w.ring : "#ff3a5a"; g.globalAlpha = ie * (0.35 + 0.45 * pr * (0.3 + this.pressure));
    g.setLineDash([s * 0.35, s * 0.2]); g.lineDashOffset = -T * s * 0.6; g.beginPath(); g.arc(this.ox, this.oy, DANGER * s, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    g.globalAlpha = ie;
    // the bubbles
    const sz = s * R * 2, grid = this.grid;
    if (grid) for (let i = 0; i < grid.length; i++) {
      if (!valid(i) || grid[i] === EMPTY || this.hidden.has(i)) continue;
      const x = this.sx(posX(rOf(i), cOf(i))), y = this.sy(posY(rOf(i)));
      g.drawImage(this.sprites[this.spriteOf(grid[i])], x - sz / 2, y - sz / 2, sz, sz);
    }
    // animations
    for (const e of this.fx) {
      if (e.t < 0) continue;
      const x = this.sx(e.x), y = this.sy(e.y), spr = this.sprites[this.spriteOf(e.colour)];
      if (e.kind === "pop") { const u = e.t / 0.16, k = 1 + u * 0.35; g.globalAlpha = ie * (1 - u * 0.6); g.drawImage(spr, x - (sz * k) / 2, y - (sz * k) / 2, sz * k, sz * k); }
      else if (e.kind === "drop") { const k = Math.max(0.2, 1 - e.t * 0.35); g.globalAlpha = ie * Math.max(0, 1 - e.t * 0.7); g.save(); g.translate(x, y); g.rotate(e.t * e.spin); g.drawImage(spr, (-sz * k) / 2, (-sz * k) / 2, sz * k, sz * k); g.restore(); }
      else if (e.kind === "star") { const k = 1 + e.t * 1.2; g.globalAlpha = ie * Math.max(0, 1 - e.t); g.drawImage(spr, x - (sz * k) / 2, y - (sz * k) / 2, sz * k, sz * k); }
      else { const u = Math.min(1, e.t / 0.26), k = 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2); if (k > 0.02) g.drawImage(spr, x - (sz * k) / 2, y - (sz * k) / 2, sz * k, sz * k); }
      g.globalAlpha = ie;
    }
    for (const d of this.dots) { g.globalAlpha = ie * Math.min(1, d.life * 3); g.fillStyle = d.c; g.beginPath(); g.arc(this.sx(d.x), this.sy(d.y), d.r * s, 0, Math.PI * 2); g.fill(); }
    g.globalAlpha = ie;
    // the aim: a dotted path and a ghost bubble where the shot will settle
    if (this.aimPath.length > 2 && !this.flight) {
      g.fillStyle = "rgba(255,255,255,.9)";
      let acc = 0;
      for (let i = 2; i + 1 < this.aimPath.length; i += 2) {
        const x0 = this.aimPath[i - 2], y0 = this.aimPath[i - 1], x1 = this.aimPath[i], y1 = this.aimPath[i + 1], L = Math.hypot(x1 - x0, y1 - y0);
        for (let d = acc; d < L; d += 0.45) { const u = d / L, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u; if (Math.hypot(x, y) < 1.4) continue; g.beginPath(); g.arc(this.sx(x), this.sy(y), s * 0.08, 0, Math.PI * 2); g.fill(); }
        acc = ((acc - L) % 0.45 + 0.45) % 0.45;
      }
      if (this.ghost >= 0) { g.globalAlpha = ie * 0.45; g.drawImage(this.sprites[this.spriteOf(this.cur)], this.sx(posX(rOf(this.ghost), cOf(this.ghost))) - sz / 2, this.sy(posY(rOf(this.ghost))) - sz / 2, sz, sz); g.globalAlpha = ie; }
    }
    // the shot in flight
    if (this.flight) g.drawImage(this.sprites[this.spriteOf(this.cur)], this.sx(this.shotX) - sz / 2, this.sy(this.shotY) - sz / 2, sz, sz);
    // the cannon: a ringed disc, the loaded bubble, a red arrow at the rim pointing where you aim, the next bubble
    const cr = s * 0.95, breathe = 1 + Math.sin(T * 3) * 0.02;
    g.fillStyle = "rgba(42,32,90,.25)"; g.beginPath(); g.arc(this.ox, this.oy + s * 0.08, cr * 1.05, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#ffffff"; g.beginPath(); g.arc(this.ox, this.oy, cr * breathe, 0, Math.PI * 2); g.fill();
    g.lineWidth = s * 0.16; g.strokeStyle = "#3a2a8a"; g.beginPath(); g.arc(this.ox, this.oy, cr * 0.86 * breathe, 0, Math.PI * 2); g.stroke();
    g.lineWidth = s * 0.05; g.strokeStyle = "#7a6aff"; g.beginPath(); g.arc(this.ox, this.oy, cr * 0.86 * breathe, 0, Math.PI * 2); g.stroke();
    if (!this.flight) g.drawImage(this.sprites[this.spriteOf(this.cur)], this.ox - sz * 0.42, this.oy - sz * 0.42, sz * 0.84, sz * 0.84);
    const ax = this.ox + Math.cos(this.aim) * cr * 1.18, ay = this.oy - Math.sin(this.aim) * cr * 1.18;
    g.save(); g.translate(ax, ay); g.rotate(-this.aim); g.fillStyle = "#ff3a4a"; g.strokeStyle = "#ffffff"; g.lineWidth = s * 0.05;
    g.beginPath(); g.moveTo(s * 0.34, 0); g.lineTo(-s * 0.14, s * 0.24); g.lineTo(-s * 0.06, 0); g.lineTo(-s * 0.14, -s * 0.24); g.closePath(); g.fill(); g.stroke(); g.restore();
    const nx = this.ox - cr * 1.35, ny = this.oy + cr * 1.05;
    g.fillStyle = "rgba(255,255,255,.85)"; g.beginPath(); g.arc(nx, ny, sz * 0.36, 0, Math.PI * 2); g.fill();
    g.drawImage(this.sprites[this.spriteOf(this.nxt)], nx - sz * 0.28, ny - sz * 0.28, sz * 0.56, sz * 0.56);
    // a win: a soft white flash
    if (this.winT >= 0 && this.winT < 0.6) { g.globalAlpha = (0.6 - this.winT) * 0.6; g.fillStyle = "#ffffff"; g.fillRect(0, 0, this.w, this.h); }
    g.globalAlpha = 1;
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
  return `rgb(${r},${gg},${bl})`;
}
function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function tri(g: CanvasRenderingContext2D, x: number, y: number, s: number, dir: number) { g.beginPath(); g.moveTo(x - s / 2, y); g.lineTo(x + s / 2, y); g.lineTo(x, y + dir * s * 0.8); g.closePath(); g.fill(); }
