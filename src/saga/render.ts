// Pixel Snake Saga — the renderer. Everything is drawn into a small pixel buffer (about 300 px on the short side) and
// scaled up by a whole number with no smoothing, so the whole world — ground, scenery, snakes, light — stays true
// pixel art. Layers, back to front: the land's border scenery with its own parallax (clouds far below, planets,
// waves, lava glow), the painted ground chunks, drifting cloud shadows, hazards and goal markers, food and pickups,
// shadows, snakes, the arena rim props, particles, weather, light (night lands get a dark veil with lights cut into
// it), god rays, a vignette, then the stage banners, letterbox bars and edge arrows.
import { autoQuality, type Quality } from "@/lib/perf";
import type { Camera } from "./camera";
import { textSprite } from "./font";
import type { Fx } from "./fx";
import { CHUNK, type Ground } from "./ground";
import { HEROES } from "./heroes";
import { LANDS, type Land } from "./lands";
import { HEAD_DIRS, babySprite, bodyFast, bodySprite, canvas, coinSprite, dotSprite, fruitSprite, gemSprite, glowSprite, headFast, headSprite, mix, nestSprite, orbSprite, powerSprite, rimSprite, shade, shadowFast, shadowSprite, type Px } from "./pixel";
import { Rng, clamp } from "./rng";
import { spikeState, type Snake, type World } from "./world";

export interface Banner { title: string; sub: string; sub2?: string; t: number; dur: number; color: string; kind: "start" | "clear" | "info" }

interface Ambient { x: number; y: number; vx: number; vy: number; ph: number; s: number }

export class Renderer {
  readonly cv: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private buf: Px; private b: CanvasRenderingContext2D;
  private light: Px; private l: CanvasRenderingContext2D;
  bw = 320; bh = 320; K = 2;
  quality: Quality;
  private world: World | null = null;
  private ground: Ground | null = null;
  private land: Land = LANDS[0];
  private rim: { x: number; y: number; v: number }[] = [];
  private edgePts: { x: number; y: number; ph: number }[] = [];
  private amb: Ambient[] = [];
  private clouds: { x: number; y: number; s: number }[] = [];
  private lightSpr: Px;
  private time = 0;
  /** the view rectangle in world units (for the session's pointer maths) */
  view = { x: 0, y: 0, w: 1, h: 1, z: 1 };
  banner: Banner | null = null;
  /** an arrow at the screen edge toward the goal's next target */
  pointer: { x: number; y: number; col: string } | null = null;
  danger = 0;
  private order: Snake[] = [];

  constructor(cv: HTMLCanvasElement) {
    this.cv = cv;
    this.ctx = cv.getContext("2d", { alpha: false })!;
    this.quality = autoQuality();
    // the visible canvas IS the pixel buffer: the browser scales it up (image-rendering: pixelated)
    this.buf = cv; this.b = this.ctx;
    this.light = canvas(320, 320); this.l = this.light.getContext("2d")!;
    this.lightSpr = canvas(1, 1);
    this.lightSpr = this.makeLight(64);
  }

  /** size the canvas: device pixels / K = the pixel buffer (~300 px on the short side) */
  resize(cssW: number, cssH: number, pr: number) {
    const dw = Math.max(1, Math.round(cssW * pr)), dh = Math.max(1, Math.round(cssH * pr));
    const short = Math.min(dw, dh);
    // ~310 px on a phone's short side; wide screens see a little more of the arena
    const want = (this.quality === "low" ? 270 : 310) * (dw > dh * 1.2 ? 1.18 : 1);
    this.K = Math.max(1, Math.round(short / want));
    this.bw = Math.ceil(dw / this.K); this.bh = Math.ceil(dh / this.K);
    this.cv.width = this.bw; this.cv.height = this.bh;
    this.light.width = this.bw; this.light.height = this.bh;
  }

  setWorld(w: World, g: Ground) {
    this.world = w; this.ground = g; this.land = LANDS[w.def.land];
    const r = new Rng(w.def.n * 31 + 7);
    // rim props every ~26 px round the arena
    this.rim = [];
    const n = Math.floor((Math.PI * 2 * w.R) / 26);
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + r.next() * 0.01; const rr = w.R + 10 + r.next() * 6; this.rim.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr, v: r.int(0, 2) }); }
    // animated points in the border scenery (waves, lava bubbles, sparkles)
    this.edgePts = [];
    for (let i = 0; i < 900; i++) { const a = r.next() * Math.PI * 2, rr = w.R + 30 + Math.pow(r.next(), 0.7) * 520; this.edgePts.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr, ph: r.next() * 10 }); }
    this.clouds = [];
    for (let i = 0; i < 26; i++) this.clouds.push({ x: (r.next() - 0.5) * w.R * 3.4, y: (r.next() - 0.5) * w.R * 3.4, s: 0.6 + r.next() * 0.9 });
    this.amb = [];
    const count = this.quality === "low" ? 40 : 80;
    for (let i = 0; i < count; i++) this.amb.push({ x: r.next() * 600, y: r.next() * 600, vx: 0, vy: 0, ph: r.next() * 10, s: r.next() });
  }

  private makeLight(r: number): Px {
    const c = canvas(r * 2, r * 2), x = c.getContext("2d")!;
    const img = x.createImageData(r * 2, r * 2);
    const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    for (let y = 0; y < r * 2; y++) for (let xx = 0; xx < r * 2; xx++) {
      const d = Math.hypot(xx + 0.5 - r, y + 0.5 - r) / r;
      const a = clamp(1.15 - d * 1.15, 0, 1);
      const th = (B[(y & 3) * 4 + (xx & 3)] + 0.5) / 16;
      const v = a > th ? 1 : a > th * 0.6 ? 0.55 : 0;
      img.data[(y * r * 2 + xx) * 4 + 3] = Math.round(v * 255);
    }
    x.putImageData(img, 0, 0);
    return c;
  }
  // ---------------------------------------------------------------- the frame
  render(w: World, cam: Camera, fx: Fx, dt: number, title = false) {
    this.time += dt;
    const b = this.b, L = this.land, t = this.time;
    b.setTransform(1, 0, 0, 1, 0, 0);
    b.imageSmoothingEnabled = false;
    const z = cam.zoom;
    const vw = this.bw / z, vh = this.bh / z;
    let left = cam.x + cam.ox - vw / 2, top = cam.y + cam.oy - vh / 2;
    if (Math.abs(z - 1) < 0.02) { left = Math.round(left); top = Math.round(top); }
    this.view = { x: left, y: top, w: vw, h: vh, z };
    const E = L.edgeColors;
    b.fillStyle = E[0]; b.fillRect(0, 0, this.bw, this.bh);
    b.setTransform(z, 0, 0, z, -left * z, -top * z);
    const vx0 = left - 40, vy0 = top - 40, vx1 = left + vw + 40, vy1 = top + vh + 40;
    const vis = (x: number, y: number, m = 0) => x > vx0 - m && x < vx1 + m && y > vy0 - m && y < vy1 + m;

    // ---- ground chunks
    const g = this.ground!, ov = g.overview;
    if (z < 0.42) b.drawImage(ov.c, ov.x0, ov.x0, ov.size * ov.scale, ov.size * ov.scale);
    else for (let cy = Math.floor(top / CHUNK); cy <= Math.floor((top + vh) / CHUNK); cy++) for (let cx = Math.floor(left / CHUNK); cx <= Math.floor((left + vw) / CHUNK); cx++) {
      const c = g.get(cx, cy);
      if (c) b.drawImage(c, cx * CHUNK, cy * CHUNK);
      else {
        // not painted yet: the overview stands in (a blurrier copy of the same ground)
        const sx = (cx * CHUNK - ov.x0) / ov.scale, sy = (cy * CHUNK - ov.x0) / ov.scale, ss = CHUNK / ov.scale;
        if (sx >= 0 && sy >= 0 && sx + ss <= ov.size && sy + ss <= ov.size) b.drawImage(ov.c, sx, sy, ss, ss, cx * CHUNK, cy * CHUNK, CHUNK, CHUNK);
        else { b.fillStyle = L.edgeColors[0]; b.fillRect(cx * CHUNK, cy * CHUNK, CHUNK, CHUNK); }
      }
    }
    // also ask for the ring of chunks just outside the view (so walking never shows a gap)
    for (let cy = Math.floor(top / CHUNK) - 1; cy <= Math.floor((top + vh) / CHUNK) + 1; cy++) { g.get(Math.floor(left / CHUNK) - 1, cy); g.get(Math.floor((left + vw) / CHUNK) + 1, cy); }

    // ---- border scenery life (outside the arena): parallax clouds, planets, waves, lava
    this.edgeLife(w, t, vis);
    // ---- cloud shadows drifting over day lands
    if (L.dark < 0.2 && L.edge !== "space") {
      b.globalAlpha = 0.16;
      const sp = glowSprite("#1a1430", 40);
      for (const c of this.clouds) {
        const x = c.x + t * 9 + (w.wind.x * t * 0.2), y = c.y + t * 4;
        const X = ((x + w.R * 1.7) % (w.R * 3.4)) - w.R * 1.7, Y = ((y + w.R * 1.7) % (w.R * 3.4)) - w.R * 1.7;
        if (!vis(X, Y, 120)) continue;
        b.drawImage(sp, X - 40 * c.s * 2, Y - 40 * c.s, 80 * c.s * 2, 80 * c.s);
      }
      b.globalAlpha = 1;
    }

    // ---- hazards and goal markers
    for (const p of w.pools) {
      if (!vis(p.x, p.y, p.r)) continue;
      if (p.kind === "lava") this.lavaPool(p.x, p.y, p.r, t);
      else if (p.kind === "mud") this.mudPool(p.x, p.y, p.r);
      else this.pad(p.x, p.y, p.ang, t);
    }
    for (const sp of w.spikes) if (vis(sp.x, sp.y, 20)) this.spike(sp.x, sp.y, spikeState(sp, w.t), t);
    const goal = w.def.goal;
    if (goal === "crown") this.crownZone(w, t);
    if (goal === "rescue") b.drawImage(nestSprite(), Math.round(w.nest.x - 20), Math.round(w.nest.y - 15));
    if (goal === "rings") this.rings(w, t);
    if (w.storm.from) this.storm(w, t);
    for (const m of w.meteors) this.meteorWarn(m.x, m.y, m.r, m.t, t);

    // ---- food and pickups
    for (const f of w.food) {
      if (!vis(f.x, f.y)) continue;
      const bob = Math.sin(t * 3 + f.x * 0.05) * 0.8;
      let sp = f.spr as Px | undefined, gl = f.glow as Px | undefined;
      if (!sp) {
        if (f.kind === 1) { sp = fruitSprite(this.land.fruit.colors); gl = glowSprite(this.land.fruit.colors[0], 9); }
        else if (f.kind === 2) { sp = dotSprite(f.col, 2.6); gl = glowSprite(f.col, 6); }
        else sp = dotSprite(f.col, 1.6);
        f.spr = sp; f.glow = gl;
      }
      if (gl) b.drawImage(gl, Math.round(f.x - gl.width / 2), Math.round(f.y - gl.height / 2));
      b.drawImage(sp, Math.round(f.x - sp.width / 2), Math.round(f.y - sp.height / 2 + bob));
    }
    for (const p of w.picks) {
      if (!vis(p.x, p.y)) continue;
      const bob = Math.round(Math.sin(t * 3.4 + p.x) * 1.5);
      if (p.kind === "gem") { b.drawImage(glowSprite(p.col, 10), Math.round(p.x - 10), Math.round(p.y - 10)); b.drawImage(gemSprite(p.col, Math.floor(t * 6 + p.x) & 3), Math.round(p.x - 6), Math.round(p.y - 7 + bob)); }
      else if (p.kind === "coin") { b.drawImage(coinSprite(Math.floor(t * 8 + p.t * 10) & 3), Math.round(p.x - 5), Math.round(p.y - 5 + bob)); }
      else if (p.kind === "orb") { const s = orbSprite(p.col, Math.floor(t * 6) & 3); b.drawImage(glowSprite(p.col, 16), Math.round(p.x - 16), Math.round(p.y - 16)); b.drawImage(s, Math.round(p.x - 7), Math.round(p.y - 7 + bob)); }
      else if (p.power) { b.drawImage(glowSprite("#ffffff", 13), Math.round(p.x - 13), Math.round(p.y - 13)); b.drawImage(powerSprite(p.power), Math.round(p.x - 8), Math.round(p.y - 8 + bob)); }
    }
    for (const bb of w.babies) { if (!vis(bb.x, bb.y)) continue; b.drawImage(babySprite(bb.col), Math.round(bb.x - 5), Math.round(bb.y - 5 + Math.sin(t * 8 + bb.t) * 0.8)); }

    // ---- snakes: shadows, then bodies (rivals, the boss, the player on top)
    const order = this.order; order.length = 0;
    for (const s of w.snakes) if (s.alive && !s.player) order.push(s);
    if (w.player.alive) order.push(w.player);
    if (this.quality !== "low") for (const s of order) this.snakeShadow(s, vis);
    for (const s of order) this.snake(w, s, t, vis);

    // ---- the arena rim
    for (const p of this.rim) {
      if (!vis(p.x, p.y, 30)) continue;
      const s = rimSprite(L.rim, L.rimColors, p.v);
      b.drawImage(shadowSprite(9), Math.round(p.x - 10), Math.round(p.y - 2));
      b.drawImage(s, Math.round(p.x - 12), Math.round(p.y - 28));
    }

    // ---- particles, shock rings, floating text
    for (const s of fx.shocks) {
      if (!s.on) continue;
      b.globalAlpha = 1 - s.t / 0.5; this.circle(s.x, s.y, s.r, s.col); b.globalAlpha = 1;
    }
    for (const p of fx.parts) {
      if (!p.on || !vis(p.x, p.y)) continue;
      const k = p.life / p.max;
      b.globalAlpha = k < 0.3 ? k / 0.3 : 1;
      b.fillStyle = p.col;
      const sz = p.size * (k > 0.5 ? 1 : 0.7) + 0.4;
      b.fillRect(Math.round(p.x), Math.round(p.y), Math.ceil(sz), Math.ceil(sz));
    }
    b.globalAlpha = 1;
    for (const f of fx.floats) {
      if (!f.on) continue;
      const sp = textSprite(f.text, f.col, f.big ? 2 : 1);
      b.globalAlpha = clamp(((f.big ? 1.6 : 1) - f.t) * 4, 0, 1);
      b.drawImage(sp, Math.round(f.x - sp.width / 2), Math.round(f.y - sp.height / 2));
      b.globalAlpha = 1;
    }
    // name tags: the boss and the nearest rivals
    if (!title) for (const s of order) {
      if (s.player || !vis(s.x, s.y)) continue;
      if (!s.boss && Math.hypot(s.x - w.player.x, s.y - w.player.y) > 150) continue;
      const tag = textSprite(s.boss ? s.name : `${s.name} ${s.size}`, s.boss ? "#ffd84a" : "#ffffff", 1, "#140c24", false);
      b.globalAlpha = 0.85; b.drawImage(tag, Math.round(s.x - tag.width / 2), Math.round(s.y - s.r * 1.4 - 14)); b.globalAlpha = 1;
    }

    // ---- weather (screen-wrapped, drawn in world space so it drifts with the view)
    this.weather(w, t, left, top, vw, vh, dt);

    // ---- light: dark lands and night get a veil with lights cut into it
    b.setTransform(1, 0, 0, 1, 0, 0);
    const night = L.dark + (w.mods.has("night") ? 0.32 : 0) + (w.mods.has("fog") ? 0.12 : 0);
    if (night > 0.04) this.lights(w, night, left, top, z);
    // ---- god rays on bright lands
    if (L.dark < 0.1 && this.quality !== "low" && (L.edge === "water" || L.edge === "sea" || L.edge === "clouds")) this.rays(t);
    // (the warm tint and the vignette are a CSS layer over the canvas: free for the GPU)
    // danger glow when near the wall / outside the storm
    if (this.danger > 0.02) {
      b.globalAlpha = this.danger * (0.5 + 0.5 * Math.sin(t * 12));
      b.fillStyle = "#ff2a3a";
      const e = 3;
      b.fillRect(0, 0, this.bw, e); b.fillRect(0, this.bh - e, this.bw, e); b.fillRect(0, 0, e, this.bh); b.fillRect(this.bw - e, 0, e, this.bh);
      b.globalAlpha = 1;
    }
    // ---- the edge arrow toward the next target
    if (this.pointer && !title) this.edgeArrow(this.pointer.x, this.pointer.y, this.pointer.col, left, top, z, t);
    // ---- letterbox bars and the banner
    if (cam.letter > 0.01) { const h = Math.round(this.bh * 0.11 * cam.letter); b.fillStyle = "#07040f"; b.fillRect(0, 0, this.bw, h); b.fillRect(0, this.bh - h, this.bw, h); }
    if (this.banner) this.drawBanner(this.banner);
  }

  // ---------------------------------------------------------------- pieces
  /** a 1 px ring — only the part on screen is drawn (the storm ring is thousands of pixels round) */
  private circle(x: number, y: number, r: number, col: string) {
    const b = this.b, v = this.view;
    if (x + r < v.x - 4 || x - r > v.x + v.w + 4 || y + r < v.y - 4 || y - r > v.y + v.h + 4) return;
    b.fillStyle = col;
    const n = Math.max(12, Math.round(r * 1.6));
    const big = r > 300;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (big && (px < v.x - 2 || px > v.x + v.w + 2 || py < v.y - 2 || py > v.y + v.h + 2)) continue;
      b.fillRect(Math.round(px), Math.round(py), 1, 1);
    }
  }
  private edgeLife(w: World, t: number, vis: (x: number, y: number, m?: number) => boolean) {
    const b = this.b, L = this.land, E = L.edgeColors;
    const e = L.edge;
    // parallax layer: things far below / far away move slower than the ground
    if (e === "clouds" || e === "space" || e === "void" || e === "neon" || e === "pit") {
      b.save();
      b.beginPath(); b.rect(this.view.x - 50, this.view.y - 50, this.view.w + 100, this.view.h + 100); b.arc(0, 0, w.R + 3, 0, Math.PI * 2, true); b.clip();
      const px = this.view.x + this.view.w / 2, py = this.view.y + this.view.h / 2;
      const k = 0.45;
      for (let i = 0; i < this.clouds.length; i++) {
        const c = this.clouds[i];
        const x = c.x * 0.8 + px * k + Math.sin(t * 0.05 + i) * 20, y = c.y * 0.8 + py * k;
        if (!vis(x, y, 120)) continue;
        if (e === "clouds") { b.globalAlpha = 0.85; b.drawImage(rimSprite("puffs", ["#ffffff", "#eaf4ff", "#c4dcf6"], 0), x, y, 48 * c.s * 2, 60 * c.s * 2); }
        else if (e === "space") { if (i % 6 === 0) { const r = 10 + c.s * 18; this.planet(x, y, r, i); } else { b.globalAlpha = 0.6 + 0.4 * Math.sin(t * 2 + i); b.fillStyle = "#ffffff"; b.fillRect(Math.round(x), Math.round(y), 1, 1); } }
        else if (e === "neon") { b.globalAlpha = 0.5; b.fillStyle = i % 2 ? E[2] : "#3ff0ff"; const hgt = 30 + c.s * 60; b.fillRect(Math.round(x), Math.round(y - hgt), 12 + Math.round(c.s * 10), hgt); b.fillStyle = "#0a0b1e"; for (let k2 = 0; k2 < hgt; k2 += 5) b.fillRect(Math.round(x + 3), Math.round(y - hgt + k2 + 2), 6, 2); }
        else { b.globalAlpha = 0.5; b.fillStyle = i % 3 ? "#ffffff" : E[2]; b.fillRect(Math.round(x), Math.round(y), 1, 1); }
        b.globalAlpha = 1;
      }
      b.restore();
    }
    // animated points: waves, bubbles, embers, twinkles
    b.globalAlpha = 1;
    for (const p of this.edgePts) {
      if (!vis(p.x, p.y)) continue;
      const ph = (t * 1.2 + p.ph) % 4;
      switch (e) {
        case "water": case "sea": case "toxic": case "candy": {
          if (ph > 2) break;
          const k = ph / 2, len = 3 + Math.round(k * 4);
          b.globalAlpha = 1 - k; b.fillStyle = E[2];
          b.fillRect(Math.round(p.x - len / 2 + Math.sin(t + p.ph) * 3), Math.round(p.y), len, 1);
          break;
        }
        case "lava": {
          if (ph > 1.5) break;
          const r = 1 + ph * 1.6;
          b.globalAlpha = 1 - ph / 1.5; b.fillStyle = ph < 0.6 ? E[2] : E[1];
          b.fillRect(Math.round(p.x - r), Math.round(p.y - r), Math.round(r * 2), Math.round(r * 2));
          break;
        }
        case "ice": case "fog": case "dunes": if (ph < 0.6) { b.globalAlpha = 1 - ph / 0.6; b.fillStyle = E[2]; b.fillRect(Math.round(p.x), Math.round(p.y), 1, 1); } break;
        default: if (ph < 1) { b.globalAlpha = 0.5 + 0.5 * Math.sin(ph * Math.PI); b.fillStyle = "#ffffff"; b.fillRect(Math.round(p.x), Math.round(p.y), 1, 1); }
      }
    }
    b.globalAlpha = 1;
  }
  private planet(x: number, y: number, r: number, i: number) {
    const cols = [["#ff8a5a", "#c44a2a"], ["#7ad6ff", "#3a6ab4"], ["#c9a4ff", "#6a4ab4"], ["#ffd86a", "#c48a2a"]][i % 4];
    const sp = dotSprite(cols[0], Math.round(r));
    this.b.globalAlpha = 0.95;
    this.b.drawImage(sp, Math.round(x - sp.width / 2), Math.round(y - sp.height / 2));
    if (i % 12 === 0) { this.b.fillStyle = cols[1]; this.b.fillRect(Math.round(x - r * 1.7), Math.round(y), Math.round(r * 3.4), 1); }
  }
  private lavaPool(x: number, y: number, r: number, t: number) {
    const b = this.b;
    b.drawImage(glowSprite("#ff6a1a", Math.round(r + 14)), Math.round(x - r - 14), Math.round(y - r - 14));
    b.drawImage(dotSprite("#d6361a", Math.round(r)), Math.round(x - r - 1.5), Math.round(y - r - 1.5));
    for (let i = 0; i < 5; i++) {
      const ph = (t * 0.8 + i * 0.37) % 1, a = i * 2.4 + Math.floor(t * 0.8 + i * 0.37) * 1.3, d = r * 0.6 * ((i * 0.37) % 1);
      b.fillStyle = ph < 0.5 ? "#ffe07a" : "#ff9a2a";
      const s = Math.round(1 + ph * 3);
      b.fillRect(Math.round(x + Math.cos(a) * d - s / 2), Math.round(y + Math.sin(a) * d - s / 2), s, s);
    }
  }
  private mudPool(x: number, y: number, r: number) {
    const b = this.b;
    const sp = glowSprite("#5a3a1e", Math.round(r));
    b.globalAlpha = 0.95; b.drawImage(sp, Math.round(x - r), Math.round(y - r));
    b.drawImage(glowSprite("#3a2410", Math.round(r * 0.6)), Math.round(x - r * 0.6), Math.round(y - r * 0.6)); b.globalAlpha = 1;
  }
  private pad(x: number, y: number, ang: number, t: number) {
    const b = this.b;
    b.save(); b.translate(Math.round(x), Math.round(y)); b.rotate(ang);
    b.fillStyle = "#1a2a4a"; b.fillRect(-14, -9, 28, 18);
    for (let i = 0; i < 3; i++) {
      const on = Math.floor(t * 6) % 3 === i;
      b.fillStyle = on ? "#7affff" : "#2a8aff";
      for (let k = 0; k < 5; k++) { b.fillRect(-10 + i * 8 + k, -5 + k, 2, 1); b.fillRect(-10 + i * 8 + k, 5 - k, 2, 1); }
    }
    b.restore();
  }
  private spike(x: number, y: number, st: 0 | 1 | 2, t: number) {
    const b = this.b, X = Math.round(x), Y = Math.round(y);
    b.fillStyle = "#3a3448"; b.fillRect(X - 11, Y - 11, 22, 22);
    b.fillStyle = st === 1 && Math.floor(t * 10) % 2 ? "#ff4a4a" : "#5a5468"; b.fillRect(X - 10, Y - 10, 20, 20);
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      const px = X - 7 + i * 7, py = Y - 7 + j * 7;
      if (st === 2) { b.fillStyle = "#e8e8f0"; b.fillRect(px - 1, py - 3, 2, 4); b.fillStyle = "#ffffff"; b.fillRect(px - 1, py - 4, 1, 1); b.fillStyle = "#8a8aa0"; b.fillRect(px, py - 2, 1, 3); }
      else { b.fillStyle = "#2a2438"; b.fillRect(px - 1, py - 1, 2, 2); }
    }
  }
  private crownZone(w: World, t: number) {
    const b = this.b, c = w.crown;
    const col = c.contested ? "#ff6a5a" : "#ffd84a";
    b.globalAlpha = 0.22 + 0.06 * Math.sin(t * 4);
    b.drawImage(glowSprite(col, Math.round(c.r)), Math.round(c.x - c.r), Math.round(c.y - c.r));
    b.globalAlpha = 1;
    this.circle(c.x, c.y, c.r, col);
    this.circle(c.x, c.y, c.r - 3 + Math.sin(t * 3) * 2, shade(col, 0.4));
    // a little crown hovering in the middle
    const y = Math.round(c.y - 6 + Math.sin(t * 2.5) * 2);
    b.fillStyle = "#ffd84a"; b.fillRect(Math.round(c.x - 7), y, 14, 5);
    b.fillRect(Math.round(c.x - 7), y - 4, 3, 4); b.fillRect(Math.round(c.x - 1.5), y - 6, 3, 6); b.fillRect(Math.round(c.x + 4), y - 4, 3, 4);
    b.fillStyle = "#ff4a6a"; b.fillRect(Math.round(c.x - 1), y + 1, 2, 2);
    b.fillStyle = "#fff6c4"; b.fillRect(Math.round(c.x - 6), y, 3, 1);
  }
  private rings(w: World, t: number) {
    const b = this.b;
    for (let i = w.ringI; i < Math.min(w.rings.length, w.ringI + 3); i++) {
      const r = w.rings[i], cur = i === w.ringI;
      const col = cur ? "#7affff" : "#ffffff";
      b.globalAlpha = cur ? 1 : 0.45;
      if (cur) b.drawImage(glowSprite("#7affff", 34), Math.round(r.x - 34), Math.round(r.y - 34));
      const rr = 28 + (cur ? Math.sin(t * 6) * 2 : 0);
      this.circle(r.x, r.y, rr, col); this.circle(r.x, r.y, rr - 2, shade(col, -0.2));
      const n = textSprite(String(i + 1), col, 1);
      b.drawImage(n, Math.round(r.x - n.width / 2), Math.round(r.y - rr - 10));
      b.globalAlpha = 1;
    }
  }
  private storm(w: World, t: number) {
    const b = this.b, r = w.storm.r;
    b.save();
    b.beginPath(); b.rect(this.view.x - 50, this.view.y - 50, this.view.w + 100, this.view.h + 100); b.arc(0, 0, r, 0, Math.PI * 2, true); b.clip();
    b.globalAlpha = 0.38; b.fillStyle = "#3a1a6a"; b.fillRect(this.view.x - 50, this.view.y - 50, this.view.w + 100, this.view.h + 100);
    b.globalAlpha = 0.5; b.fillStyle = "#b48aff";
    for (let i = 0; i < 40; i++) { const x = this.view.x + ((i * 97 + t * 60) % this.view.w), y = this.view.y + ((i * 53 + t * 140) % this.view.h); b.fillRect(Math.round(x), Math.round(y), 1, 4); }
    b.restore();
    b.globalAlpha = 1;
    this.circle(0, 0, r, "#d4b4ff"); this.circle(0, 0, r + 2, "#7a4ad6");
  }
  private meteorWarn(x: number, y: number, r: number, left: number, t: number) {
    const b = this.b;
    const k = 1 - left / 1.4;
    b.globalAlpha = 0.35 + 0.4 * (Math.floor(t * 12) % 2);
    this.circle(x, y, r, "#ff3a3a"); this.circle(x, y, r * k, "#ffb04a");
    b.globalAlpha = 1;
    if (left < 0.45) {
      const f = left / 0.45, mx = x + 90 * f, my = y - 140 * f;
      b.drawImage(glowSprite("#ff8a2a", 10), Math.round(mx - 10), Math.round(my - 10));
      b.drawImage(dotSprite("#6a4a3a", 5), Math.round(mx - 6), Math.round(my - 6));
      b.fillStyle = "#ffd04a"; for (let i = 1; i < 6; i++) b.fillRect(Math.round(mx + i * 4), Math.round(my - i * 6), 2, 2);
    }
  }
  private snakeShadow(s: Snake, vis: (x: number, y: number, m?: number) => boolean) {
    const b = this.b, sp = shadowFast(s.r), o = s.r * 0.45;
    const step = s.n > 160 ? 3 : 2;
    for (let i = s.n - 1; i >= 0; i -= step) {
      const x = s.seg[i * 2], y = s.seg[i * 2 + 1];
      if (!vis(x, y, 20)) continue;
      b.drawImage(sp, Math.round(x - sp.width / 2 + o), Math.round(y - sp.height / 2 + o + 2));
    }
  }
  private snake(w: World, s: Snake, t: number, vis: (x: number, y: number, m?: number) => boolean) {
    const b = this.b, H = s.hero;
    if (s.invuln > 0 && !s.boss && Math.floor(t * 12) % 2 === 0) b.globalAlpha = 0.45;
    if (s.ghost > 0) b.globalAlpha = 0.5;
    const tint: 0 | 1 | 2 = s.boss && s.boss.hurt > 0 && Math.floor(t * 20) % 2 ? 1 : !s.player && w.frozen > 0 ? 2 : 0;
    const r = s.r;
    const gulpAt = s.gulp > 0 ? Math.floor(s.gulp) : -1;
    if (gulpAt >= s.n) s.gulp = 0;
    for (let i = s.n - 1; i >= 1; i--) {
      const x = s.seg[i * 2], y = s.seg[i * 2 + 1];
      if (!vis(x, y, 20)) continue;
      // the tail tapers, a gulp bulges along the body
      const taper = i > s.n - 6 ? 1 - (i - (s.n - 6)) * 0.11 : 1;
      const bulge = gulpAt >= 0 && Math.abs(i - gulpAt) < 3 ? 1.5 - Math.abs(i - gulpAt) * 0.4 : 0;
      const rr = r * taper + bulge;
      const sp = bodyFast(s.heroI, H, rr, ((i >> 1) & 1) === 1, tint);
      b.drawImage(sp, Math.round(x - sp.width / 2), Math.round(y - sp.height / 2));
    }
    // boost trail
    if ((s.boosting || s.boostFree > 0) && Math.random() < 0.8) {
      const i = Math.min(s.n - 1, 3 + Math.floor(Math.random() * 6));
      const x = s.seg[i * 2], y = s.seg[i * 2 + 1];
      b.fillStyle = Math.random() < 0.5 ? "#ffffff" : H.acc;
      b.fillRect(Math.round(x + (Math.random() - 0.5) * r * 2), Math.round(y + (Math.random() - 0.5) * r * 2), 1, 1);
    }
    // the head
    const k = ((Math.round(s.ang / ((Math.PI * 2) / HEAD_DIRS)) % HEAD_DIRS) + HEAD_DIRS) % HEAD_DIRS;
    const look: 0 | 1 | 2 = s.eatT > 0 ? 1 : s.blinkT < 0 ? 2 : 0;
    const hs = headFast(s.heroI, H, r, k, look, H.accessory === "flame" ? Math.floor(t * 8) % 2 : 0);
    if (vis(s.x, s.y, 30)) b.drawImage(hs, Math.round(s.x - hs.width / 2), Math.round(s.y - hs.height / 2));
    b.globalAlpha = 1;
    // shield bubble
    if (s.shield > 0 && (s.shield > 2 || Math.floor(t * 8) % 2)) { b.globalAlpha = 0.7; this.circle(s.x, s.y, r * 1.9 + Math.sin(t * 6), "#7ae8ff"); this.circle(s.x, s.y, r * 1.9 - 1, "#ffffff"); b.globalAlpha = 1; }
    if (s.magnet > 0) { b.globalAlpha = 0.25; this.circle(s.x, s.y, s.r + 40 + Math.sin(t * 5) * 6, "#ff6a8a"); b.globalAlpha = 1; }
    if (s.boss && s.boss.stun > 0) for (let i = 0; i < 3; i++) { const a = t * 6 + i * 2.1; b.fillStyle = "#ffe25c"; b.fillRect(Math.round(s.x + Math.cos(a) * r * 1.4), Math.round(s.y - r * 1.6 + Math.sin(a) * 3), 2, 2); }
  }
  private weather(w: World, t: number, left: number, top: number, vw: number, vh: number, dt: number) {
    const b = this.b, L = this.land, kind = L.ambient, col = L.ambientColor;
    const W = Math.max(vw, 1), Hh = Math.max(vh, 1);
    for (const a of this.amb) {
      let vx = 0, vy = 0;
      switch (kind) {
        case "snow": vx = Math.sin(t + a.ph) * 8; vy = 18 + a.s * 14; break;
        case "rain": vx = -20; vy = 160 + a.s * 60; break;
        case "embers": case "sparkle": case "stars": vx = Math.sin(t * 0.7 + a.ph) * 6; vy = -10 - a.s * 14; break;
        case "petals": case "leaves": case "confetti": case "feathers": vx = 16 + a.s * 10; vy = 8 + Math.sin(t * 2 + a.ph) * 10; break;
        case "sand": case "dust": vx = 40 + a.s * 30; vy = Math.sin(t + a.ph) * 4; break;
        case "bubbles": case "steam": vx = Math.sin(t + a.ph) * 5; vy = -14 - a.s * 10; break;
        default: vx = Math.sin(t * 0.6 + a.ph) * 10; vy = Math.cos(t * 0.5 + a.ph) * 10;
      }
      vx += w.wind.x; vy += w.wind.y;
      a.x += vx * dt; a.y += vy * dt;
      const x = left + (((a.x % W) + W) % W), y = top + (((a.y % Hh) + Hh) % Hh);
      const tw = 0.5 + 0.5 * Math.sin(t * 3 + a.ph * 5);
      switch (kind) {
        case "rain": b.globalAlpha = 0.45; b.fillStyle = col; b.fillRect(Math.round(x), Math.round(y), 1, 4); break;
        case "fireflies": case "wisps": case "neon": b.globalAlpha = tw; b.fillStyle = col; b.fillRect(Math.round(x), Math.round(y), 1, 1); if (tw > 0.7) { b.globalAlpha = 0.3; b.fillRect(Math.round(x) - 1, Math.round(y), 3, 1); b.fillRect(Math.round(x), Math.round(y) - 1, 1, 3); } break;
        case "confetti": b.globalAlpha = 0.9; b.fillStyle = ["#ff4a4a", "#4a8aff", "#ffd04a", "#4ad66a"][Math.floor(a.ph * 4) % 4]; b.fillRect(Math.round(x), Math.round(y), tw > 0.5 ? 2 : 1, tw > 0.5 ? 1 : 2); break;
        case "petals": case "leaves": b.globalAlpha = 0.85; b.fillStyle = col; b.fillRect(Math.round(x), Math.round(y), 2, 1); if (tw > 0.5) b.fillRect(Math.round(x) + 1, Math.round(y) + 1, 1, 1); break;
        default: b.globalAlpha = 0.6 + tw * 0.4; b.fillStyle = col; b.fillRect(Math.round(x), Math.round(y), a.s > 0.7 ? 2 : 1, a.s > 0.7 ? 2 : 1);
      }
    }
    b.globalAlpha = 1;
  }
  private lights(w: World, amount: number, left: number, top: number, z: number) {
    const l = this.l, b = this.b;
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.globalCompositeOperation = "source-over";
    l.clearRect(0, 0, this.bw, this.bh);
    l.fillStyle = mix("#07040f", this.land.edgeColors[0], 0.25);
    l.globalAlpha = clamp(amount, 0, 0.74);
    l.fillRect(0, 0, this.bw, this.bh);
    l.globalAlpha = 1;
    l.globalCompositeOperation = "destination-out";
    const P = w.player;
    const put = (x: number, y: number, r: number) => {
      const X = (x - left) * z, Y = (y - top) * z, R = r * z;
      if (X < -R || Y < -R || X > this.bw + R || Y > this.bh + R) return;
      l.drawImage(this.lightSpr, Math.round(X - R), Math.round(Y - R), Math.round(R * 2), Math.round(R * 2));
    };
    if (P.alive) put(P.x, P.y, (P.hero.perk === "glow" || P.hero.perk === "royal" ? 200 : 150) + (w.mods.has("fog") ? -20 : 0));
    for (const s of w.snakes) if (s.alive && !s.player) put(s.x, s.y, s.boss ? 70 : 34);
    for (const p of w.picks) if (p.kind !== "coin") put(p.x, p.y, 30);
    for (const p of w.pools) if (p.kind === "lava") put(p.x, p.y, p.r + 40);
    for (const f of w.food) if (f.kind > 0) put(f.x, f.y, 22);
    if (w.def.goal === "crown") put(w.crown.x, w.crown.y, w.crown.r + 30);
    if (w.def.goal === "rings" && w.rings[w.ringI]) put(w.rings[w.ringI].x, w.rings[w.ringI].y, 60);
    if (w.def.goal === "rescue") put(w.nest.x, w.nest.y, 70);
    l.globalCompositeOperation = "source-over";
    b.drawImage(this.light, 0, 0);
  }
  private rays(t: number) {
    const b = this.b;
    b.save();
    b.globalAlpha = 0.07;
    b.fillStyle = "#fffbe0";
    for (let i = 0; i < 4; i++) {
      const x = ((i * 0.31 + t * 0.006) % 1.4 - 0.2) * this.bw;
      b.setTransform(1, 0, -0.55, 1, x, 0);
      b.fillRect(0, 0, 10 + i * 6, this.bh);
    }
    b.restore();
  }
  private edgeArrow(x: number, y: number, col: string, left: number, top: number, z: number, t: number) {
    const X = (x - left) * z, Y = (y - top) * z;
    const m = 14;
    if (X > m && Y > m && X < this.bw - m && Y < this.bh - m) return;
    const cx = this.bw / 2, cy = this.bh / 2;
    const a = Math.atan2(Y - cy, X - cx);
    const k = Math.min((cx - m) / Math.max(0.001, Math.abs(Math.cos(a))), (cy - m) / Math.max(0.001, Math.abs(Math.sin(a))));
    const px = cx + Math.cos(a) * k, py = cy + Math.sin(a) * k;
    const b = this.b;
    b.save(); b.translate(Math.round(px), Math.round(py)); b.rotate(a);
    const bob = Math.round(Math.sin(t * 8) * 1.5);
    b.fillStyle = "#140c24";
    for (let i = 0; i < 7; i++) b.fillRect(bob - 5 + i - 1, -(7 - i) / 2 - 1, 1, 7 - i + 2);
    b.fillStyle = col;
    for (let i = 0; i < 6; i++) b.fillRect(bob - 4 + i, -(6 - i) / 2, 1, 6 - i);
    b.restore();
  }
  private drawBanner(bn: Banner) {
    const b = this.b;
    const k = bn.t < 0.35 ? bn.t / 0.35 : bn.t > bn.dur - 0.4 ? Math.max(0, (bn.dur - bn.t) / 0.4) : 1;
    if (k <= 0) return;
    const big = this.bw < 240 ? 1 : 2;
    const tSpr = textSprite(bn.title, bn.color, big + (bn.kind === "clear" ? 1 : 0));
    const lines = [bn.sub2, bn.sub].filter((x): x is string => !!x).map((x, i) => textSprite(x, i === 0 && bn.sub2 ? bn.color : "#ffffff", 1));
    const cy = Math.round(this.bh * (bn.kind === "clear" ? 0.36 : 0.3));
    const slide = Math.round((1 - k) * -30);
    // fit a sprite into the width, keeping its shape (scale both ways)
    const fit = (w: number, h: number) => { const m = Math.min(1, (this.bw - 10) / w); return [w * m, h * m]; };
    const sc = bn.kind === "clear" && bn.t < 0.5 ? 1 + (0.5 - bn.t) * 0.6 : 1;
    const [tw, th] = fit(tSpr.width * sc, tSpr.height * sc);
    let bandH = th + 12;
    const sizes = lines.map((l) => fit(l.width, l.height));
    for (const [, h] of sizes) bandH += h + 3;
    b.globalAlpha = 0.62 * k; b.fillStyle = "#140c24";
    b.fillRect(0, cy - 6, this.bw, bandH);
    b.globalAlpha = k; b.fillStyle = bn.color; b.fillRect(0, cy - 6, this.bw, 1); b.fillRect(0, cy - 6 + bandH - 1, this.bw, 1);
    b.drawImage(tSpr, Math.round(this.bw / 2 - tw / 2 + slide), cy, Math.round(tw), Math.round(th));
    let y = cy + th + 4;
    lines.forEach((l, i) => { const [w, h] = sizes[i]; b.drawImage(l, Math.round(this.bw / 2 - w / 2 - slide), Math.round(y), Math.round(w), Math.round(h)); y += h + 3; });
    b.globalAlpha = 1;
  }

  /** a hero's portrait for the menus (bigger, facing right) */
  static portrait(i: number, r = 9): Px {
    const H = HEROES[i];
    const c = canvas(r * 9, r * 4), x = c.getContext("2d")!;
    x.imageSmoothingEnabled = false;
    for (let k = 6; k >= 1; k--) {
      const sp = bodySprite(H, r, (k >> 1) % 2 === 1);
      x.drawImage(sp, Math.round(r * 2.2 + k * r * 0.95 - sp.width / 2 + 0 * k), Math.round(r * 2 + Math.sin(k * 0.9) * r * 0.6 - sp.height / 2));
    }
    const hs = headSprite(H, r, 8, 0);
    x.drawImage(hs, Math.round(r * 2.2 - hs.width / 2), Math.round(r * 2 - hs.height / 2));
    return c;
  }
}
