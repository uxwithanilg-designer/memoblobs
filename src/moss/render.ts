// Mossblade — the renderer. Everything is drawn into a small pixel buffer (about 240 px across a phone, 250 px tall on
// a desktop) that the browser scales up with no smoothing, so the whole game stays true pixel art. Back to front: the
// sky, the sun or moon, far hills, four layers of the district's forest at different depths (with light shafts between
// them), the ground (baked once into 32-tile chunks: textured dirt, grass caps and blades, flowers, plank ledges,
// thorns), crumbling blocks, the stage's things, enemies and their shots, the boss, Pip with his dash trail and slash
// arcs, particles and floating numbers, the thorn wall of a chase stage, then the dark of a night stage (light cut out
// round Pip, lamps and seeds) and the weather.
import { Rng, canvas, clamp, mix, shade, type Px } from "./core";
import { bombSpr, bossSprite, cageSpr, crusherSpr, dirtTexture, doorSpr, flagSpr, foeSprite, forestLayer, hillsLayer, lampSpr, logSpr, pip, seedSpr, spikeTile, spriteCols, springSpr, type PipFrame } from "./art";
import type { Camera } from "./camera";
import { textSprite } from "./font";
import type { Foe, Land } from "./lands";
import { CRUMBLE, PLAT, ROWS, SOLID, SPIKE_D, SPIKE_L, SPIKE_R, SPIKE_U, TS } from "./level";
import { PH, type World } from "./world";

interface Part { x: number; y: number; vx: number; vy: number; life: number; max: number; col: string; s: number; g: number }
interface Txt { x: number; y: number; c: Px; t: number; life: number }
interface Arc { x: number; y: number; a: number; t: number; col: string; r: number }
export class Fx {
  parts: Part[] = []; texts: Txt[] = []; arcs: Arc[] = [];
  burst(x: number, y: number, col: string, n: number, sp = 80, s = 2, g = 200) {
    for (let i = 0; i < n; i++) { if (this.parts.length > 320) this.parts.shift(); const a = Math.random() * Math.PI * 2, v = sp * (0.3 + Math.random() * 0.8); this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - sp * 0.3, life: 0.4 + Math.random() * 0.5, max: 0.9, col, s, g }); }
  }
  dust(x: number, y: number, n = 4, col = "#e8e0d0") { for (let i = 0; i < n; i++) this.parts.push({ x: x + (Math.random() - 0.5) * 8, y, vx: (Math.random() - 0.5) * 50, vy: -Math.random() * 30, life: 0.35, max: 0.35, col, s: 2, g: -20 }); }
  text(x: number, y: number, t: string, col: string, big = false) { if (this.texts.length > 14) this.texts.shift(); this.texts.push({ x, y, c: textSprite(t, col, big ? 2 : 1), t: 0, life: big ? 1.3 : 0.9 }); }
  slash(x: number, y: number, a: number, col = "#ffffff", r = 14) { this.arcs.push({ x, y, a, t: 0, col, r }); }
  step(dt: number) {
    for (let i = this.parts.length - 1; i >= 0; i--) { const p = this.parts[i]; p.life -= dt; if (p.life <= 0) { this.parts.splice(i, 1); continue; } p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    for (let i = this.texts.length - 1; i >= 0; i--) { const t = this.texts[i]; t.t += dt; t.y -= dt * 22; if (t.t > t.life) this.texts.splice(i, 1); }
    for (let i = this.arcs.length - 1; i >= 0; i--) { const a = this.arcs[i]; a.t += dt; if (a.t > 0.18) this.arcs.splice(i, 1); }
  }
}

const CH = 32; // tiles per baked chunk
export class Renderer {
  readonly cv: HTMLCanvasElement;
  private b: CanvasRenderingContext2D;
  bw = 240; bh = 400;
  private land!: Land; private sky!: Land;
  private chunks = new Map<number, Px>();
  private dirt: Px | null = null;
  private spikes: Px[] = [];
  private layers: { c: Px; k: number }[] = [];
  private hills: Px | null = null;
  private skyG: Px | null = null;
  private pipF = new Map<string, Px>();
  private foeF = new Map<string, Px>();
  private bossF: Px[] = []; private bossW: Px[] = [];
  private things: Record<string, Px> = {};
  private dark: Px; private dk: CanvasRenderingContext2D;
  private wx: { x: number; y: number; v: number; p: number }[] = [];
  private time = 0;
  cloak = "#3ab84a";
  view = { x: 0, y: 0, w: 1, h: 1, z: 1 };

  constructor(cv: HTMLCanvasElement) {
    this.cv = cv;
    this.b = cv.getContext("2d", { alpha: false })!;
    this.dark = canvas(240, 400); this.dk = this.dark.getContext("2d")!;
  }
  resize(cssW: number, cssH: number) {
    const a = cssW / Math.max(1, cssH);
    if (a < 1) { this.bw = 196; this.bh = Math.round(196 / a); } else { this.bh = 252; this.bw = Math.round(252 * a); }
    this.cv.width = this.bw; this.cv.height = this.bh;
    this.dark.width = Math.ceil(this.bw / 2); this.dark.height = Math.ceil(this.bh / 2);
  }

  setWorld(w: World) {
    this.land = w.land; this.sky = w.sky;
    const L = w.land, S = w.sky, r = new Rng(w.def.seed);
    this.chunks.clear();
    this.dirt = dirtTexture(L, r.int(0, 999));
    this.spikes = [0, 1, 2, 3].map((d) => spikeTile(d));
    const LH = ROWS * TS;
    this.skyG = canvas(1, 256); const g = this.skyG.getContext("2d")!, gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, S.sky[0]); gr.addColorStop(0.55, S.sky[1]); gr.addColorStop(1, S.sky[2]); g.fillStyle = gr; g.fillRect(0, 0, 1, 256);
    this.hills = hillsLayer(S, 512, 220, r.int(0, 99));
    const sk = { ...S, tree: L.tree, trunk: L.trunk, leaf: L.leaf };
    this.layers = [0, 1, 2, 3].map((d) => ({ c: forestLayer(sk, d, [512, 480, 448, 416][d], LH, r.int(0, 1e6)), k: [0.14, 0.3, 0.5, 0.72][d] }));
    this.pipF.clear(); this.foeF.clear();
    const kinds: Foe[] = ["goblin", "frog", "drone", "mine", "turret", "bat", "knight", "wisp", "slime", "minislime", "hedgehog", "archer", "gunner", "hornet", "golem"];
    for (const k of kinds) for (const f of [0, 1]) this.foeF.set(`${k}${f}`, foeSprite(k, f, L));
    if (w.boss) { this.bossF = [0, 1, 2].map((f) => bossSprite(w.boss!.kind, f, L)); this.bossW = this.bossF.map((c) => whiten(c)); }
    this.things = {
      lamp1: lampSpr(true), lamp0: lampSpr(false), bomb1: bombSpr(true), bomb0: bombSpr(false), spring0: springSpr(false), spring1: springSpr(true),
      seed0: seedSpr(0), seed1: seedSpr(1), flag0: flagSpr(false, L.accent), flag1: flagSpr(true, L.accent), door0: doorSpr(false), door1: doorSpr(true),
      crusher: crusherSpr(), log: logSpr(L.plank), cage1: cageSpr(true, "#ffffff"),
    };
    spriteCols.forEach((c, i) => { this.things[`cage0_${i}`] = cageSpr(false, c); });
    this.wx = [];
    const n = L.weather === "rain" ? 110 : L.weather === "none" ? 0 : 60;
    for (let i = 0; i < n; i++) this.wx.push({ x: r.next(), y: r.next(), v: 0.6 + r.next() * 0.8, p: r.next() * 6 });
  }
  private pipFrame(f: PipFrame) { const k = `${f}|${this.cloak}`; let c = this.pipF.get(k); if (!c) { c = pip(f, this.cloak); this.pipF.set(k, c); } return c; }

  // ---------------------------------------------------------------- the ground, baked in chunks
  private chunk(w: World, ci: number): Px {
    let c = this.chunks.get(ci);
    if (c) return c;
    c = canvas(CH * TS, ROWS * TS + 8);
    const x = c.getContext("2d")!, L = this.land, x0 = ci * CH;
    const T = (tx: number, ty: number) => w.tile(tx, ty);
    const sol = (v: number) => v === SOLID;
    const r = new Rng(ci * 977 + w.def.seed);
    for (let ty = 0; ty < ROWS; ty++) for (let i = 0; i < CH; i++) {
      const tx = x0 + i, v = T(tx, ty);
      if (tx >= w.w) continue;
      const X = i * TS, Y = ty * TS;
      if (v === SOLID) {
        x.drawImage(this.dirt!, (tx * TS) % 64, (ty * TS) % 64, TS, TS, X, Y, TS, TS);
        const up = sol(T(tx, ty - 1)), dn = sol(T(tx, ty + 1)), lf = sol(T(tx - 1, ty)), rt = sol(T(tx + 1, ty));
        x.fillStyle = shade(L.dirt[1], -0.25);
        if (!lf) { x.fillRect(X, Y, 1, TS); x.fillStyle = L.dirt[1]; x.fillRect(X + 1, Y, 2, TS); x.fillStyle = shade(L.dirt[1], -0.25); }
        if (!rt) { x.fillRect(X + TS - 1, Y, 1, TS); x.fillStyle = L.dirt[1]; x.fillRect(X + TS - 3, Y, 2, TS); x.fillStyle = shade(L.dirt[1], -0.25); }
        if (!dn) { x.fillRect(X, Y + TS - 1, TS, 1); x.fillStyle = L.dirt[1]; x.fillRect(X, Y + TS - 3, TS, 2); }
        if (!up && T(tx, ty - 1) !== PLAT) {
          // the grass cap: a band, a highlight, blades sticking up and hanging over the edges
          x.fillStyle = shade(L.grass[0], -0.3); x.fillRect(X, Y + 3, TS, 2);
          x.fillStyle = L.grass[0]; x.fillRect(X, Y, TS, 4);
          x.fillStyle = L.grass[1]; x.fillRect(X, Y, TS, 1);
          for (let k = 0; k < 6; k++) { const bx = X + ((k * 5 + tx * 3) % TS), bh = 1 + ((k + tx + ty) % 3); x.fillStyle = k % 2 ? L.grass[1] : L.grass[0]; x.fillRect(bx, Y - bh, 1, bh); }
          if (!lf) { x.fillStyle = L.grass[0]; x.fillRect(X - 1, Y, 1, 5); }
          if (!rt) { x.fillStyle = L.grass[0]; x.fillRect(X + TS, Y, 1, 5); }
          // flowers, mushrooms and stones on top now and then
          const roll = r.next();
          if (roll < 0.12) { const fx = X + r.int(2, 13); x.fillStyle = "#3a8a3a"; x.fillRect(fx, Y - 4, 1, 4); x.fillStyle = r.pick([L.accent, "#ffffff", "#ff7ab8", "#ffd23f"]); x.fillRect(fx - 1, Y - 6, 3, 2); }
          else if (roll < 0.17) { const fx = X + r.int(2, 11); x.fillStyle = "#f0e0c8"; x.fillRect(fx + 1, Y - 3, 2, 3); x.fillStyle = "#e84a4a"; x.fillRect(fx, Y - 5, 4, 2); x.fillStyle = "#ffffff"; x.fillRect(fx + 1, Y - 5, 1, 1); }
          else if (roll < 0.2) { const fx = X + r.int(1, 10); x.fillStyle = "#8a8a9a"; x.fillRect(fx, Y - 3, 5, 3); x.fillStyle = "#b8b8c8"; x.fillRect(fx + 1, Y - 3, 3, 1); }
        }
      } else if (v === PLAT) {
        x.fillStyle = L.plank; x.fillRect(X, Y, TS, 5);
        x.fillStyle = shade(L.plank, 0.25); x.fillRect(X, Y, TS, 1);
        x.fillStyle = shade(L.plank, -0.35); x.fillRect(X, Y + 5, TS, 1); x.fillRect(X + 7, Y + 1, 1, 4);
        x.fillStyle = L.grass[0]; x.fillRect(X, Y - 1, TS, 1);
        if (T(tx - 1, ty) !== PLAT) { x.fillStyle = shade(L.plank, -0.4); x.fillRect(X + 2, Y + 5, 2, 4); }
      } else if (v === SPIKE_U || v === SPIKE_D || v === SPIKE_L || v === SPIKE_R) {
        x.drawImage(this.spikes[v === SPIKE_U ? 0 : v === SPIKE_D ? 1 : v === SPIKE_L ? 2 : 3], X, Y);
      }
    }
    this.chunks.set(ci, c);
    return c;
  }

  // ---------------------------------------------------------------- the frame
  render(w: World, cam: Camera, fx: Fx, dt: number) {
    this.time += dt;
    const b = this.b, t = this.time, L = this.land, S = this.sky, P = w.P;
    // the world changed (crumbled blocks, the boss gate): repaint those chunks
    if (w.dirty.size) { for (const i of w.dirty) this.chunks.delete(Math.floor((i % w.w) / CH)); w.dirty.clear(); }
    b.setTransform(1, 0, 0, 1, 0, 0);
    b.imageSmoothingEnabled = false;
    const z = cam.zoom, vw = this.bw / z, vh = this.bh / z;
    let left = cam.x + cam.ox - vw / 2, top = cam.y + cam.oy - vh / 2;
    if (Math.abs(z - 1) < 0.01) { left = Math.round(left); top = Math.round(top); }
    this.view = { x: left, y: top, w: vw, h: vh, z };
    // sky, sun, hills
    b.drawImage(this.skyG!, 0, 0, 1, 256, 0, 0, this.bw, this.bh);
    if (S.sun) { const sx = this.bw * 0.72, sy = this.bh * 0.16; b.fillStyle = mix(S.sun, S.sky[1], 0.6); b.beginPath(); b.arc(sx, sy, 22, 0, Math.PI * 2); b.fill(); b.fillStyle = S.sun; b.beginPath(); b.arc(sx, sy, 14, 0, Math.PI * 2); b.fill(); }
    const LH = ROWS * TS;
    const layerY = (k: number) => Math.round(-top * (0.3 + k * 0.6) * z);
    if (this.hills) { const hw = this.hills.width, ox = -((left * 0.06 * z) % hw); for (let x = ox - hw; x < this.bw; x += hw) b.drawImage(this.hills, Math.round(x), layerY(0.05) + Math.round(LH * 0.18 * z), hw, this.hills.height * z * 1.2); }
    this.layers.forEach((Ly, i) => {
      const lw = Ly.c.width, ox = -(((left * Ly.k * z) % lw) + lw) % lw;
      for (let x = ox - lw; x < this.bw; x += lw) b.drawImage(Ly.c, Math.round(x), layerY(Ly.k), lw, Ly.c.height * z);
      if (i === 1 && !S.night) {
        // light shafts between the far and the middle wood
        b.globalAlpha = 0.09; b.fillStyle = "#fffbe0";
        for (let k = 0; k < 4; k++) { const sx = ((k * 97 - left * 0.4 * z) % (this.bw + 160) + this.bw + 160) % (this.bw + 160) - 80; b.beginPath(); b.moveTo(sx, 0); b.lineTo(sx + 26, 0); b.lineTo(sx + 26 + this.bh * 0.5, this.bh); b.lineTo(sx + this.bh * 0.5, this.bh); b.fill(); }
        b.globalAlpha = 1;
      }
    });
    // a haze between the forest and the stage
    b.fillStyle = mix(S.fog, "#000000", S.night ? 0.5 : 0); b.globalAlpha = 0.18; b.fillRect(0, 0, this.bw, this.bh); b.globalAlpha = 1;

    // ---- the world
    b.setTransform(z, 0, 0, z, -left * z, -top * z);
    const c0 = Math.max(0, Math.floor(left / (CH * TS))), c1 = Math.min(Math.ceil(w.w / CH), Math.floor((left + vw) / (CH * TS)) + 1);
    for (let ci = c0; ci < c1; ci++) b.drawImage(this.chunk(w, ci), ci * CH * TS, 0);
    if (this.chunks.size > 10) for (const k of this.chunks.keys()) if (k < c0 - 2 || k > c1 + 2) this.chunks.delete(k);
    // crumbling blocks
    const tx0 = Math.max(0, Math.floor(left / TS)), tx1 = Math.min(w.w, Math.ceil((left + vw) / TS) + 1);
    for (let ty = Math.max(0, Math.floor(top / TS)); ty < Math.min(ROWS, Math.ceil((top + vh) / TS) + 1); ty++) for (let tx = tx0; tx < tx1; tx++) if (w.tile(tx, ty) === CRUMBLE) {
      const cr = w.crumbles.find((q) => q.i === ty * w.w + tx), j = cr && cr.t > 0 ? Math.round(Math.sin(t * 60) * 1) : 0;
      b.fillStyle = mix(L.dirt[2], "#c8b898", 0.4); b.fillRect(tx * TS + j, ty * TS, TS, TS - 4);
      b.fillStyle = shade(L.dirt[2], -0.3); b.fillRect(tx * TS + 5 + j, ty * TS + 2, 1, 6); b.fillRect(tx * TS + 6 + j, ty * TS + 7, 4, 1); b.fillRect(tx * TS + j, ty * TS + TS - 5, TS, 1);
      b.fillStyle = L.grass[0]; b.fillRect(tx * TS + j, ty * TS, TS, 2);
    }
    const on = (x: number, y: number, m = 40) => x > left - m && x < left + vw + m && y > top - m && y < top + vh + m;
    const draw = (c: Px, x: number, y: number, flip = false) => { if (flip) { b.save(); b.translate(Math.round(x) + c.width, Math.round(y)); b.scale(-1, 1); b.drawImage(c, 0, 0); b.restore(); } else b.drawImage(c, Math.round(x), Math.round(y)); };
    // things
    let ci = 0;
    for (const k of w.things) {
      if (!on(k.x, k.y, 60)) { if (k.k === "cage") ci++; continue; }
      switch (k.k) {
        case "lamp": { const rd = k.cd <= 0; if (rd) glow(b, k.x, k.y - 4, 16 + Math.sin(t * 4) * 2, "#bfe8ff", 0.35); draw(this.things[rd ? "lamp1" : "lamp0"], k.x - 6, k.y - 7); break; }
        case "bomb": { const rd = k.cd <= 0; draw(this.things[rd ? "bomb1" : "bomb0"], k.x - 8, k.y - 8 + (rd ? Math.sin(t * 3 + k.x) : 0)); break; }
        case "spring": draw(this.things[k.cd > 0 ? "spring1" : "spring0"], k.x - 8, k.y + (k.cd > 0 ? -4 : 0)); break;
        case "seed": if (!k.on) { glow(b, k.x, k.y, 9, "#ffe07a", 0.3); draw(this.things[`seed${Math.floor(t * 3 + k.x) % 2}`], k.x - 5, k.y - 6 + Math.sin(t * 3 + k.x) * 2); } break;
        case "cage": draw(this.things[k.on ? "cage1" : `cage0_${ci % 4}`], k.x - 8, k.y - 8); ci++; break;
        case "flag": draw(this.things[k.on ? "flag1" : "flag0"], k.x - 3, k.y - 10); break;
        case "door": { const open = w.doorOpen(); if (open) glow(b, k.x, k.y - 4, 30 + Math.sin(t * 3) * 3, "#ffe8a0", 0.35); draw(this.things[open ? "door1" : "door0"], k.x - 15, k.y - 21); break; }
        case "crusher": { b.fillStyle = "#4a4a5a"; for (let y = k.y - 2; y > k.py - 40 && y > k.y - 40; y -= 4) b.fillRect(k.x - 1, Math.min(k.py, y), 2, 3); b.fillStyle = "#3a3a4a"; b.fillRect(k.x - 1, k.y - 30, 2, Math.max(0, k.py - k.y + 30)); draw(this.things.crusher, k.x - 15, k.py - 2); break; }
        case "mover": draw(this.things.log, k.x, k.y - 1); break;
      }
    }
    // enemies and shots
    for (const f of w.foes) {
      if (!f.alive || !on(f.x, f.y)) continue;
      const hop = f.k === "frog" || f.k === "slime" || f.k === "minislime";
      const fr = this.foeF.get(`${f.k}${(hop ? f.vy !== 0 : f.k === "hedgehog" ? f.state > 0 : f.k === "gunner" ? f.state > 0 : Math.floor(f.t * (f.k === "bat" || f.k === "drone" || f.k === "hornet" ? 12 : 5)) % 2) ? 1 : 0}`)!;
      if (f.k === "hornet" && f.state === 1) { b.fillStyle = "#ff3a3a"; b.fillRect(f.x - 1, f.y - 12, 2, 3); }
      if (f.k === "golem" && f.state === 1) { b.fillStyle = "#ff7a3a"; b.fillRect(f.x - 1, f.y - 20, 2, 4); }
      if (f.k === "wisp") glow(b, f.x, f.y, 14, "#8af0ff", 0.25);
      if (f.k === "knight" && f.state === 1) { b.fillStyle = "#ff3a3a"; b.fillRect(f.x - 1, f.y - 16, 2, 4); }
      draw(f.flash > 0 ? whiten(fr) : fr, f.x - fr.width / 2, f.y - fr.height / 2 + (f.k === "knight" || f.k === "goblin" || f.k === "archer" || f.k === "golem" ? 1 : 0), f.dir < 0 && f.k !== "mine" && !(f.k === "hedgehog" && f.state > 0));
      if (f.max > 2 && f.hp < f.max) { b.fillStyle = "#1a0a10"; b.fillRect(f.x - 7, f.y - f.h / 2 - 5, 14, 2); b.fillStyle = "#ff4a5a"; b.fillRect(f.x - 7, f.y - f.h / 2 - 5, Math.round(14 * f.hp / f.max), 2); }
    }
    for (const s of w.shots) { if (!on(s.x, s.y)) continue; b.fillStyle = s.big ? "#ffb03a" : "#ff5a7a"; b.fillRect(Math.round(s.x) - (s.big ? 4 : 2), Math.round(s.y) - (s.big ? 4 : 2), s.big ? 8 : 4, s.big ? 8 : 4); b.fillStyle = "#ffffff"; b.fillRect(Math.round(s.x) - 1, Math.round(s.y) - 1, 2, 2); }
    // the boss
    const B = w.boss;
    if (B && B.alive && on(B.x, B.y, 80) && !(B.kind === "wyrm" && B.state === "under")) {
      const f = B.stun > 0 ? 1 : B.state === "charge" || B.state === "wind" || B.state === "dive" || B.state === "burst" ? 2 : Math.floor(t * 3) % 2;
      const spr = (B.flash > 0 ? this.bossW : this.bossF)[Math.min(f, this.bossF.length - 1)];
      draw(spr, B.x - spr.width / 2, B.y - spr.height / 2, B.kind === "queen" ? B.vx < 0 : B.kind === "knight" ? B.dir < 0 : false);
      if (B.stun > 0) for (let k = 0; k < 3; k++) { const a = t * 5 + k * 2.1; b.fillStyle = "#ffe04a"; b.fillRect(Math.round(B.x + Math.cos(a) * 12), Math.round(B.y - B.h / 2 - 6 + Math.sin(a) * 3), 2, 2); }
    }
    if (B && B.kind === "wyrm" && B.alive && B.state === "under" && B.t > 0.1) { b.fillStyle = "#8a6a4a"; for (let k = 0; k < 5; k++) b.fillRect(B.tx - 10 + k * 5 + Math.round(Math.sin(t * 40 + k) * 1), 20 * TS - 3, 3, 3); }
    // Pip
    if (P.alive) {
      for (const q of P.trail) { b.globalAlpha = clamp(q.t / 0.22, 0, 1) * 0.45; draw(this.pipFrame("dash"), q.x - 9, q.y - 17, P.face < 0); }
      b.globalAlpha = 1;
      let f: PipFrame;
      if (P.dashT > 0) f = "dash"; else if (!P.ground) f = P.wall && P.vy > 0 ? "wall" : P.vy < 0 ? "jump" : "fall";
      else if (Math.abs(P.vx) > 20) f = (["run0", "run1", "run2", "run3"] as PipFrame[])[Math.floor(P.anim * Math.abs(P.vx) / 9) % 4]; else f = Math.floor(P.anim * 2) % 2 ? "idle1" : "idle0";
      if (!(P.inv > 0 && Math.floor(t * 20) % 2)) {
        const spr = this.pipFrame(f), sq = P.land * 0.25;
        if (P.dashes > 0 && !P.ground) glow(b, P.x, P.y - PH / 2, 9, "#bff0a0", 0.18);
        b.save(); b.translate(Math.round(P.x), Math.round(P.y));
        if (f === "wall" ? P.wall < 0 : P.face < 0) b.scale(-1, 1);
        b.drawImage(spr, -9 - sq * 4, -17 + sq * 17 * 0.3, 18 + sq * 8, 18 - sq * 5);
        b.restore();
      }
    }
    for (const q of w.bullets) { if (!on(q.x, q.y, 10)) continue; b.fillStyle = "#fff4a0"; b.fillRect(Math.round(q.x) - 2, Math.round(q.y) - 1, 4, 3); b.fillStyle = "#ffffff"; b.fillRect(Math.round(q.x) - 1, Math.round(q.y), 2, 1); b.globalAlpha = 0.5; b.fillStyle = "#bff0a0"; b.fillRect(Math.round(q.x - q.vx * 0.012) - 1, Math.round(q.y - q.vy * 0.012), 2, 2); b.globalAlpha = 1; }
    if (P.alive && P.shotT > 0) {
      const gx = Math.round(P.x + P.sx * 8), gy = Math.round(P.y - PH / 2 + P.sy * 6);
      b.fillStyle = "#4a4a5a"; b.fillRect(gx - 2, gy - 1, 5, 3); b.fillStyle = "#8af06a"; b.fillRect(gx - 1, gy - 1, 2, 1);
      if (P.shotT > 0.07) { b.fillStyle = "#fff4a0"; b.fillRect(Math.round(gx + P.sx * 4) - 1, Math.round(gy + P.sy * 4) - 1, 3, 3); }
    }
    // particles, slash arcs, floating text
    for (const p of fx.parts) { if (!on(p.x, p.y, 10)) continue; b.globalAlpha = clamp(p.life / p.max * 1.6, 0, 1); b.fillStyle = p.col; b.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s); }
    b.globalAlpha = 1;
    for (const a of fx.arcs) {
      const k = a.t / 0.18; b.strokeStyle = a.col; b.globalAlpha = 1 - k; b.lineWidth = 3 - k * 2;
      b.beginPath(); b.arc(a.x, a.y, a.r * (0.8 + k * 0.5), a.a - 1.2, a.a + 1.2); b.stroke();
    }
    b.globalAlpha = 1;
    for (const tx of fx.texts) { b.globalAlpha = tx.t > tx.life - 0.25 ? (tx.life - tx.t) / 0.25 : 1; b.drawImage(tx.c, Math.round(tx.x - tx.c.width / 2), Math.round(tx.y - tx.c.height / 2)); }
    b.globalAlpha = 1;
    // the thorn wall of a chase
    if (w.thornV && w.thorn > left - 40) {
      const X = w.thorn;
      b.fillStyle = "#2a1a1a"; b.fillRect(left - 10, top, X - left + 10, vh);
      for (let y = Math.floor(top / 6) * 6; y < top + vh; y += 6) { const j = Math.sin(y * 0.3 + t * 6) * 3; b.fillStyle = "#4a2a2a"; b.fillRect(X - 6 + j, y, 8, 5); b.fillStyle = "#c8ccd8"; b.fillRect(X + 2 + j, y + 2, 4, 1); b.fillStyle = "#6a3a3a"; b.fillRect(X - 12 + j * 0.5, y + 3, 5, 2); }
    }
    // ---- screen space: the dark, the weather
    b.setTransform(1, 0, 0, 1, 0, 0);
    if (w.def.goal === "dark" || S.night) {
      const d = this.dk, dw = this.dark.width, dh = this.dark.height, k = 0.5 * z;
      d.globalCompositeOperation = "source-over"; d.clearRect(0, 0, dw, dh);
      d.fillStyle = w.def.goal === "dark" ? "rgba(6,4,16,0.9)" : "rgba(6,8,24,0.45)"; d.fillRect(0, 0, dw, dh);
      d.globalCompositeOperation = "destination-out";
      const hole = (x: number, y: number, rad: number) => { const g = d.createRadialGradient((x - left) * k, (y - top) * k, 0, (x - left) * k, (y - top) * k, rad * k); g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(0.65, "rgba(0,0,0,0.85)"); g.addColorStop(1, "rgba(0,0,0,0)"); d.fillStyle = g; d.fillRect((x - left - rad) * k, (y - top - rad) * k, rad * 2 * k, rad * 2 * k); };
      hole(P.x, P.y - 8, 78);
      for (const q of w.things) if ((q.k === "lamp" && q.cd <= 0) || (q.k === "seed" && !q.on) || q.k === "door" || (q.k === "flag" && q.on)) if (on(q.x, q.y, 60)) hole(q.x, q.y, q.k === "lamp" ? 46 : q.k === "door" ? 50 : 22);
      for (const s of w.shots) if (on(s.x, s.y)) hole(s.x, s.y, 14);
      for (const f of w.foes) if (f.alive && f.k === "wisp" && on(f.x, f.y)) hole(f.x, f.y, 26);
      b.imageSmoothingEnabled = true; b.drawImage(this.dark, 0, 0, this.bw, this.bh); b.imageSmoothingEnabled = false;
    }
    if (this.wx.length) {
      const kind = L.weather, col = { leaves: L.leaf[2], snow: "#ffffff", rain: "#bfe0ff", fireflies: "#e8ff7a", petals: "#ffb0d0", embers: "#ffa04a", spores: "#e8d0ff", sparkles: "#ffffff", sand: "#f0d8a0", bubbles: "#c8f8ff", none: "#ffffff" }[kind];
      for (const q of this.wx) {
        q.y += dt * q.v * (kind === "rain" ? 1.8 : kind === "embers" || kind === "bubbles" || kind === "fireflies" || kind === "sparkles" ? -0.08 : 0.12);
        if (q.y > 1) q.y -= 1; if (q.y < 0) q.y += 1;
        const sx = ((q.x * (this.bw + 40) - left * 0.6 * z + Math.sin(t * 0.8 + q.p) * 10) % (this.bw + 40) + this.bw + 40) % (this.bw + 40) - 20, sy = q.y * this.bh;
        if (kind === "fireflies" || kind === "sparkles") { b.globalAlpha = 0.5 + Math.sin(t * 3 + q.p) * 0.5; b.fillStyle = col; b.fillRect(Math.round(sx), Math.round(sy), 1, 1); }
        else if (kind === "rain") { b.globalAlpha = 0.5; b.fillStyle = col; b.fillRect(Math.round(sx), Math.round(sy), 1, 5); }
        else { b.globalAlpha = 0.8; b.fillStyle = col; b.fillRect(Math.round(sx), Math.round(sy), kind === "leaves" || kind === "petals" ? 2 : 1, 1 + (q.p > 3 ? 1 : 0)); }
      }
      b.globalAlpha = 1;
    }
  }
  /** world → CSS position fraction (for the edge arrow) */
  toScreen(x: number, y: number) { const v = this.view; return { x: (x - v.x) / v.w, y: (y - v.y) / v.h }; }
}

function glow(b: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, a: number) {
  const g = b.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col); g.addColorStop(1, "rgba(0,0,0,0)");
  b.globalAlpha = a; b.fillStyle = g; b.fillRect(x - r, y - r, r * 2, r * 2); b.globalAlpha = 1;
}
const whites = new WeakMap<Px, Px>();
function whiten(c: Px): Px {
  let o = whites.get(c);
  if (o) return o;
  o = canvas(c.width, c.height); const x = o.getContext("2d")!;
  x.drawImage(c, 0, 0); x.globalCompositeOperation = "source-in"; x.fillStyle = "#ffffff"; x.fillRect(0, 0, c.width, c.height);
  whites.set(c, o);
  return o;
}
