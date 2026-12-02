// Burrow Worms — the renderer. Everything is drawn into a small pixel buffer (about 300 px on the short side) that
// the browser scales up with no smoothing, so the whole world stays true pixel art. Back to front: the back wall of
// the earth (its own texture, with a little parallax, seen through every tunnel and cavern), the sky above the
// ground (a gradient, sun or moon, stars, three layers of the land's scenery at different depths, drifting clouds),
// surface props and the grass fringe, the painted earth chunks, cave props, the rising lava, food and pickups, the
// goal's things, worms (tail to head, with a crawling ripple down the body, googly eyes and hats), critters,
// particles, then the dark: the deeper you dig the darker it gets, with light cut out round worms, lamps, lava, glowing
// mushrooms and crystals. On top: name tags, the edge arrow toward the goal, letterbox bars and stage banners.
import { autoQuality, type Quality } from "@/lib/perf";
import type { Camera } from "./camera";
import { Rng, canvas, clamp, disc, lightBlob, mix, ring, shade, type Px } from "./core";
import { textSprite } from "./font";
import type { Fx } from "./fx";
import { HEROES, type Hero } from "./heroes";
import { LANDS, type Land, type Scenery } from "./lands";
import { ELIXIR_COLORS, babySprite, beaconSprite, caveSprite, chestSprite, coinSprite, coreSprite, critterSprite, crumbSprite, elixirSprite, eyeSprite, gemSprite, grubSprite, hatSprite, headSprite, nestSprite, pupilSprite, rockDrop, segSprite, segVariant, topSprite } from "./sprites";
import { CH, SKY, type Terrain } from "./terrain";
import type { World, Worm } from "./world";

export interface Banner { title: string; sub: string; sub2?: string; t: number; dur: number; color: string; kind: "start" | "clear" | "info" }

export class Renderer {
  readonly cv: HTMLCanvasElement;
  private b: CanvasRenderingContext2D;
  private light: Px; private l: CanvasRenderingContext2D;
  bw = 320; bh = 320; K = 2;
  quality: Quality;
  private land: Land = LANDS[0]; private skyL: Land = LANDS[0];
  private T: Terrain | null = null;
  private skyGrad: Px | null = null;
  private layers: { c: Px; k: number; y: number; col: string }[] = [];
  private backTile: Px | null = null;
  private clouds: { x: number; y: number; s: number; v: number }[] = [];
  private cloudSpr: Px[] = [];
  private stars: { x: number; y: number; p: number }[] = [];
  private motes: { x: number; y: number; ph: number }[] = [];
  private lightSpr: Px;
  private time = 0;
  view = { x: 0, y: 0, w: 1, h: 1, z: 1 };
  banner: Banner | null = null;
  pointer: { x: number; y: number; col: string } | null = null;
  danger = 0;
  /** how many chunks may be painted this frame */
  private paintBudget = 3;

  constructor(cv: HTMLCanvasElement) {
    this.cv = cv;
    this.b = cv.getContext("2d", { alpha: false })!;
    this.quality = autoQuality();
    this.light = canvas(320, 320); this.l = this.light.getContext("2d")!;
    this.lightSpr = lightBlob(64);
  }

  resize(cssW: number, cssH: number, pr: number) {
    const dw = Math.max(1, Math.round(cssW * pr)), dh = Math.max(1, Math.round(cssH * pr));
    const short = Math.min(dw, dh);
    const want = (this.quality === "low" ? 260 : 300) * (dw > dh * 1.2 ? 1.2 : 1);
    this.K = Math.max(1, Math.round(short / want));
    this.bw = Math.ceil(dw / this.K); this.bh = Math.ceil(dh / this.K);
    this.cv.width = this.bw; this.cv.height = this.bh;
    this.light.width = Math.ceil(this.bw / 2); this.light.height = Math.ceil(this.bh / 2);
  }

  // ---------------------------------------------------------------- per stage
  setWorld(w: World) {
    this.T = w.T; this.land = w.land; this.skyL = w.sky;
    const T = w.T, S = this.skyL, r = new Rng(w.def.n * 31 + 7);
    // the sky gradient
    const g = canvas(1, SKY + 80), gx = g.getContext("2d")!;
    const gr = gx.createLinearGradient(0, 0, 0, SKY + 80);
    gr.addColorStop(0, S.sky[0]); gr.addColorStop(0.6, S.sky[1]); gr.addColorStop(1, S.sky[2]);
    gx.fillStyle = gr; gx.fillRect(0, 0, 1, SKY + 80);
    this.skyGrad = g;
    // scenery: far, middle, near
    const haze = S.sky[2];
    this.layers = [
      { c: scenery(S.far, mix(S.hills[0], haze, 0.45), 512, 150, r.int(0, 1e6), S), k: 0.22, y: T.surfMin + 6, col: mix(S.hills[0], haze, 0.45) },
      { c: scenery(S.mid, mix(S.hills[1], haze, 0.18), 512, 110, r.int(0, 1e6), S), k: 0.48, y: T.surfMin + 4, col: mix(S.hills[1], haze, 0.18) },
      { c: scenery("hills", S.hills[2], 512, 40, r.int(0, 1e6), S), k: 0.75, y: T.surfMin + 3, col: S.hills[2] },
    ];
    this.backTile = backTile(this.land, r.int(0, 1e6));
    // clouds and stars
    this.cloudSpr = [0, 1, 2].map((i) => cloudSprite(S, i));
    this.clouds = [];
    if (S.id !== "moon" && S.id !== "coral") for (let i = 0; i < 9; i++) this.clouds.push({ x: r.range(-200, w.W + 200), y: r.range(-SKY + 30, -80), s: r.int(0, 2), v: r.range(3, 9) });
    this.stars = [];
    if (S.night || S.id === "moon") for (let i = 0; i < 90; i++) this.stars.push({ x: r.next(), y: r.range(-SKY, -40), p: r.next() * 6 });
    this.motes = [];
    for (let i = 0; i < 40; i++) this.motes.push({ x: r.next(), y: r.next(), ph: r.next() * 6 });
  }

  // ---------------------------------------------------------------- the frame
  render(w: World, cam: Camera, fx: Fx, dt: number, title = false) {
    this.time += dt;
    const b = this.b, t = this.time, T = w.T, L = this.land, S = this.skyL;
    b.setTransform(1, 0, 0, 1, 0, 0);
    b.imageSmoothingEnabled = false;
    const z = cam.zoom;
    const vw = this.bw / z, vh = this.bh / z;
    let left = cam.x + cam.ox - vw / 2, top = cam.y + cam.oy - vh / 2;
    if (Math.abs(z - 1) < 0.02) { left = Math.round(left); top = Math.round(top); }
    this.view = { x: left, y: top, w: vw, h: vh, z };
    const vis = (x: number, y: number, m = 0) => x > left - m && x < left + vw + m && y > top - m && y < top + vh + m;
    const sy = (y: number) => (y - top) * z;

    // ---- the back wall (a little parallax: it is further away than the earth)
    b.fillStyle = L.back[1]; b.fillRect(0, 0, this.bw, this.bh);
    b.setTransform(z, 0, 0, z, -left * z, -top * z);
    if (sy(T.surfMin) < this.bh && this.backTile) {
      const bt = this.backTile, k = 0.85, tw = bt.width, th = bt.height;
      const ox = left * (1 - k), oy = top * (1 - k);
      const x0 = ox + Math.floor((left - ox) / tw) * tw, y0 = oy + Math.floor((Math.max(top, T.surfMin - th) - oy) / th) * th;
      for (let yy = y0; yy < top + vh; yy += th) for (let xx = x0; xx < left + vw; xx += tw) b.drawImage(bt, Math.round(xx), Math.round(yy));
    }

    // ---- the sky (clipped to above the ground)
    if (top < T.surfMax + 4) {
      b.save();
      b.beginPath(); b.rect(left - 2, top - 2, vw + 4, Math.max(1, T.surfMax + 2 - top)); b.clip();
      b.drawImage(this.skyGrad!, left - 2, -SKY - 40, vw + 4, SKY + 80 + Math.max(0, T.surfMax + 40));
      if (S.night || S.id === "moon") for (const s of this.stars) { if ((Math.floor(t * 2 + s.p) % 5) === 0) continue; const x = left + s.x * vw, y = s.y * 0.5 + top * 0.5; b.fillStyle = s.p > 4 ? "#ffffff" : "#c8c8ff"; b.fillRect(Math.round(x), Math.round(y), 1, 1); }
      // sun, moon or the Earth
      const sunX = left + vw * 0.72 - left * 0.03, sunY = -SKY + 70 + (top + SKY) * 0.1;
      if (S.id === "coral") { b.globalAlpha = 0.12; b.fillStyle = "#e0fbff"; for (let i = 0; i < 5; i++) { const x = left + ((i * 97 + t * 6) % (vw + 60)) - 30; b.beginPath(); b.moveTo(x, -SKY); b.lineTo(x + 18, -SKY); b.lineTo(x - 30, T.surfMin); b.lineTo(x - 44, T.surfMin); b.fill(); } b.globalAlpha = 1; }
      else if (S.id === "moon") { b.drawImage(disc(15, "#2a6aff"), sunX - 15, sunY - 15); b.drawImage(disc(7, "#4ae07a"), sunX - 9, sunY - 8); b.drawImage(disc(5, "#4ae07a"), sunX + 2, sunY + 1); b.drawImage(disc(4, "#ffffff"), sunX - 3, sunY - 13); }
      else { b.globalAlpha = 0.25; b.drawImage(disc(22, S.sun), sunX - 22, sunY - 22); b.globalAlpha = 1; b.drawImage(disc(13, S.sun), sunX - 13, sunY - 13); if (S.night) b.drawImage(disc(11, S.sky[1]), sunX - 7, sunY - 15); }
      // scenery layers
      for (const ly of this.layers) {
        const c = ly.c, k = ly.k, ox = left * (1 - k);
        const yy = ly.y - c.height + (top + vh / 2 - ly.y) * (1 - k) * 0.3;
        for (let x = ox + Math.floor((left - ox) / c.width) * c.width; x < left + vw; x += c.width) b.drawImage(c, Math.round(x), Math.round(yy));
        if (yy + c.height < T.surfMax + 2) { b.fillStyle = ly.col; b.fillRect(left - 1, Math.round(yy + c.height) - 1, vw + 2, T.surfMax + 3 - Math.round(yy + c.height)); }
      }
      // clouds
      for (const c of this.clouds) {
        c.x += c.v * dt; if (c.x > w.W + 260) c.x = -260;
        const spr = this.cloudSpr[c.s];
        const x = c.x + left * 0.3;
        if (x + spr.width < left || x > left + vw) continue;
        b.drawImage(spr, Math.round(x), Math.round(c.y + top * 0.1));
      }
      b.restore();
      // props on the ground and the grass fringe
      for (const p of T.topProps) {
        if (!vis(p.x, p.y - 30, 60)) continue;
        const spr = topSprite(L.props[p.k % L.props.length] ?? "bush", p.s, L);
        b.drawImage(spr, Math.round(p.x - spr.width / 2), Math.round(p.y - spr.height + 3));
      }
      b.drawImage(T.strip, 0, T.stripY);
      if (w.def.goal === "rescue") { const n = nestSprite(); b.drawImage(n, Math.round(w.nest.x - n.width / 2), Math.round(w.nest.y - n.height + 4)); }
    }

    // ---- the earth
    const farOut = z < 0.55;
    if (farOut) b.drawImage(T.overview, 0, -SKY, T.overview.width * 4, T.overview.height * 4);
    else {
      let budget = this.paintBudget;
      const ix0 = Math.max(0, Math.floor(left / CH)), ix1 = Math.min(Math.ceil(w.W / CH) - 1, Math.floor((left + vw) / CH));
      const iy0 = Math.max(0, Math.floor((top + SKY) / CH)), iy1 = Math.floor((top + vh + SKY) / CH);
      for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) {
        const has = T.has(ix, iy);
        const c = T.chunk(ix, iy, has || budget > 0);
        if (!has && c) budget--;
        if (c) b.drawImage(c, ix * CH, iy * CH - SKY);
        else b.drawImage(T.overview, (ix * CH) / 4, (iy * CH) / 4, CH / 4, CH / 4, ix * CH, iy * CH - SKY, CH, CH);
      }
      // paint the ring just outside the view while there's budget left
      if (budget > 0) for (const [ix, iy] of [[ix0 - 1, iy0], [ix1 + 1, iy0], [ix0, iy1 + 1], [ix1, iy1 + 1], [ix0, iy0 - 1], [ix0 - 1, iy1], [ix1 + 1, iy1]]) {
        if (budget <= 0) break;
        if (ix < 0 || iy < 0 || ix * CH >= w.W || T.has(ix, iy)) continue;
        T.chunk(ix, iy, true); budget--;
      }
    }

    // ---- cave props
    if (!farOut) for (const p of T.caveProps) {
      if (p.v < 0 || !vis(p.x, p.y, 30)) continue;
      const spr = caveSprite(p.kind, p.v, L);
      b.drawImage(spr, Math.round(p.x - spr.width / 2), Math.round(p.up ? p.y - spr.height + 1 : p.y - 1));
    }

    // ---- the rising lava
    if (w.floodOn && w.floodY < top + vh + 20) {
      const fy = w.floodY;
      b.fillStyle = "#c0301a"; b.fillRect(left - 2, fy + 6, vw + 4, top + vh - fy + 4);
      b.fillStyle = "#ff7a1a"; b.fillRect(left - 2, fy + 2, vw + 4, 8);
      for (let x = Math.floor(left / 3) * 3; x < left + vw + 3; x += 3) {
        const h = Math.round(Math.sin(x * 0.09 + t * 3) * 2 + Math.sin(x * 0.23 - t * 5) * 1.2);
        b.fillStyle = "#ffd04a"; b.fillRect(x, fy + h, 3, 3);
        b.fillStyle = "#fff0a0"; b.fillRect(x, fy + h, 3, 1);
      }
      for (let i = 0; i < 8; i++) { const bx = left + ((i * 71 + t * 30) % vw), by = fy + 12 + ((i * 37 + t * 12) % 40); b.fillStyle = "#ffd04a"; b.fillRect(Math.round(bx), Math.round(by), 2, 2); }
    }

    // ---- food
    for (const f of w.food) {
      if (!vis(f.x, f.y, 6)) continue;
      if (f.kind === 1) { const g = grubSprite(Math.floor(f.t * 3) % 2); b.drawImage(g, Math.round(f.x - 6), Math.round(f.y - 4)); continue; }
      const spr = crumbSprite(f.col, f.v >= 2);
      b.drawImage(spr, Math.round(f.x - spr.width / 2), Math.round(f.y - spr.height / 2 + Math.sin(f.t * 3) * 0.8));
    }
    // ---- pickups and the goal's things
    for (const p of w.picks) {
      if (!vis(p.x, p.y, 10)) continue;
      const bob = Math.round(Math.sin(p.t * 3) * 1.5);
      const spr = p.kind === "gem" ? gemSprite(p.col) : p.kind === "coin" ? coinSprite(Math.floor(p.t * 8) % 4) : elixirSprite(p.ex!);
      if (p.kind !== "coin") { b.globalAlpha = 0.35 + Math.sin(p.t * 5) * 0.15; const gl = ring(spr.width / 2 + 2, spr.width / 2 + 3, p.kind === "gem" ? p.col : ELIXIR_COLORS[p.ex!]); b.drawImage(gl, Math.round(p.x - gl.width / 2), Math.round(p.y - gl.height / 2 + bob)); b.globalAlpha = 1; }
      b.drawImage(spr, Math.round(p.x - spr.width / 2), Math.round(p.y - spr.height / 2 + bob));
    }
    for (const c of w.chests) if (vis(c.x, c.y, 12)) { const s = chestSprite(c.open); b.drawImage(s, Math.round(c.x - s.width / 2), Math.round(c.y - s.height / 2)); }
    if (w.def.goal === "beacons") w.beacons.forEach((bc, i) => {
      if (!vis(bc.x, bc.y, 14)) return;
      const st = bc.lit ? 2 : i === w.beaconI ? (Math.floor(t * 4) % 2 ? 1 : 2) : 0;
      const s = beaconSprite(st, L.glow);
      b.drawImage(s, Math.round(bc.x - s.width / 2), Math.round(bc.y - s.height + 8));
      if (i === w.beaconI) { const n = textSprite(String(i + 1), "#ffffff", 1); b.drawImage(n, Math.round(bc.x - n.width / 2), Math.round(bc.y - s.height - 2)); }
    });
    if (w.def.goal === "deep" && vis(w.core.x, w.core.y, 20)) { const s = coreSprite(Math.floor(t * 6) % 4, L.glow); b.drawImage(s, Math.round(w.core.x - 15), Math.round(w.core.y - 15)); }
    for (const bb of w.babies) {
      if (bb.saved || !vis(bb.x, bb.y, 10)) continue;
      const s = babySprite(Math.floor(bb.t * 5) % 2);
      b.save(); b.translate(Math.round(bb.x), Math.round(bb.y));
      if (bb.following && Math.cos(bb.ang) < 0) b.scale(-1, 1);
      b.drawImage(s, -8, -5); b.restore();
      if (bb.caged && Math.floor(t * 2) % 2) { const q = textSprite("!", "#ffd23f", 1); b.drawImage(q, Math.round(bb.x - 3), Math.round(bb.y - 16)); }
    }
    for (const d of w.drips) {
      if (!vis(d.x, d.y, 10)) continue;
      const s = rockDrop();
      const shake = d.state === 0 ? Math.round(Math.sin(t * 60) * 1) : 0;
      b.drawImage(s, Math.round(d.x - 4 + shake), Math.round(d.y - (d.state === 0 ? 10 : 7)));
    }

    // ---- worms (rivals, the boss, then you)
    for (const s of w.worms) if (s.alive && !s.player && !s.boss) this.worm(s, t, vis, w);
    if (w.boss && w.boss.alive) this.worm(w.boss, t, vis, w);
    if (w.player.alive) this.worm(w.player, t, vis, w);
    // the wormlings following you are drawn with the babies above

    // ---- critters
    const cc = S.critterCol;
    for (const c of w.critters) {
      if (!c.alive || !vis(c.x, c.y, 10)) continue;
      const s = critterSprite(S.critter, cc, Math.floor(c.t * 8) % 2);
      b.save(); b.translate(Math.round(c.x), Math.round(c.y));
      if (Math.cos(c.t * 1.3) * 18 + c.vx < 0) b.scale(-1, 1);
      b.drawImage(s, -Math.round(s.width / 2), -Math.round(s.height / 2)); b.restore();
    }

    // ---- particles
    for (const p of fx.parts) {
      if (!p.on || !vis(p.x, p.y, 4)) continue;
      const a = Math.min(1, (p.life / p.max) * 1.6);
      b.globalAlpha = a; b.fillStyle = p.col;
      b.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    b.globalAlpha = 1;
    for (const s of fx.shocks) {
      if (!s.on) continue;
      b.globalAlpha = Math.max(0, 1 - s.t / 0.5);
      const rr = Math.max(2, Math.round(s.r));
      const rg = ring(rr - 1, rr, s.col);
      b.drawImage(rg, Math.round(s.x - rr), Math.round(s.y - rr));
    }
    b.globalAlpha = 1;
    // floating dust in the earth, pollen in the sky
    if (this.quality !== "low") {
      for (const m of this.motes) {
        const x = left + ((m.x * vw + t * 4 + Math.sin(t * 0.7 + m.ph) * 6) % vw), y = top + ((m.y * vh - t * 3) % vh + vh) % vh;
        const under = y > T.surfAt(x) + 4;
        b.globalAlpha = 0.35 + Math.sin(t * 2 + m.ph) * 0.2;
        b.fillStyle = under ? shade(L.back[2], 0.45) : S.id === "coral" ? "#e0fbff" : "#fffbe0";
        b.fillRect(Math.round(x), Math.round(y), 1, 1);
      }
      b.globalAlpha = 1;
    }

    // ---- floating text (world space)
    for (const f of fx.floats) {
      if (!f.on) continue;
      const spr = textSprite(f.text, f.col, f.big ? 2 : 1);
      const a = f.t < 0.15 ? f.t / 0.15 : Math.max(0, 1 - (f.t - (f.big ? 1.1 : 0.6)) / 0.5);
      b.globalAlpha = a;
      const sc = f.big && f.t < 0.2 ? 1 + (0.2 - f.t) * 2 : 1;
      b.drawImage(spr, Math.round(f.x - (spr.width * sc) / 2 / z), Math.round(f.y - (spr.height * sc) / 2 / z), (spr.width * sc) / z, (spr.height * sc) / z);
    }
    b.globalAlpha = 1;

    // ---- the dark
    b.setTransform(1, 0, 0, 1, 0, 0);
    this.lights(w, left, top, z, t);
    // name tags (screen space, crisp)
    if (!title && this.bw >= 220) {
      let n = 0;
      for (const s of w.worms) {
        if (!s.alive || s.player || n > 5 || !vis(s.x, s.y, 0)) continue;
        const tag = textSprite(s.boss ? s.name.toUpperCase() : s.name, s.boss ? "#ff6a7a" : "#ffffff", 1, "#140c24", false);
        b.globalAlpha = s.boss ? 1 : 0.75;
        b.drawImage(tag, Math.round((s.x - left) * z - tag.width / 2), Math.round((s.y - top) * z - s.r * 1.3 * z - tag.height - 6));
        n++;
      }
      b.globalAlpha = 1;
      if (w.def.goal === "crown" && w.crownId) {
        const c = w.worms.find((s) => s.id === w.crownId && s.alive);
        if (c) { const cs = crownIcon(); b.drawImage(cs, Math.round((c.x - left) * z - 5), Math.round((c.y - top) * z - c.r * 1.3 * z - (c.player ? 14 : 22) + Math.sin(t * 4) * 1.5)); }
      }
    }
    // danger: red edges
    if (this.danger > 0.02) {
      b.globalAlpha = this.danger * (0.6 + Math.sin(t * 9) * 0.2);
      b.fillStyle = "#ff2a3a";
      const e = 4;
      b.fillRect(0, 0, this.bw, e); b.fillRect(0, this.bh - e, this.bw, e); b.fillRect(0, 0, e, this.bh); b.fillRect(this.bw - e, 0, e, this.bh);
      b.globalAlpha = 1;
    }
    if (this.pointer) this.edgeArrow(this.pointer.x, this.pointer.y, this.pointer.col, left, top, z, t);
    // letterbox
    if (cam.letter > 0.01) { const h = Math.round(this.bh * 0.085 * cam.letter); b.fillStyle = "#07040f"; b.fillRect(0, 0, this.bw, h); b.fillRect(0, this.bh - h, this.bw, h); }
    if (this.banner) this.drawBanner(this.banner);
  }

  private worm(s: Worm, t: number, vis: (x: number, y: number, m?: number) => boolean, w: World) {
    const b = this.b, H = s.hero, seg = s.seg, n = s.n;
    if (!vis(s.x, s.y, 260) && !vis(seg[(n - 1) * 2], seg[(n - 1) * 2 + 1], 40)) return;
    const flash = s.invuln > 0 && !w.done && Math.floor(t * 12) % 2 === 0;
    if (flash) b.globalAlpha = 0.45;
    const moving = s.speed > 10 ? 1 : 0.3;
    const stride = !s.player && n > 60 ? 2 : 1;
    for (let i = n - 1; i >= 1; i -= stride) {
      const x = seg[i * 2], y = seg[i * 2 + 1];
      if (!vis(x, y, 14)) continue;
      const f = i / n;
      let r = s.r * (f > 0.68 ? 1 - (f - 0.68) * 1.45 : 1);
      r *= 1 + 0.08 * Math.sin(t * 10 - i * 0.55) * moving;
      const spr = segSprite(H, r, segVariant(H.pattern, i, f));
      b.drawImage(spr, Math.round(x - spr.width / 2), Math.round(y - spr.height / 2));
    }
    // the head
    const R = s.r * 1.22 * (s.eatT > 0 ? 1.08 : 1);
    const hs = headSprite(H, R);
    const hx = Math.round(s.x), hy = Math.round(s.y);
    b.drawImage(hs, Math.round(hx - hs.width / 2), Math.round(hy - hs.height / 2));
    const ca = Math.cos(s.ang), sa = Math.sin(s.ang);
    // the drill nose
    if (H.hat === "drill") {
      for (let k = 0; k < 4; k++) { const d = R * (0.95 + k * 0.32), rr = Math.max(1, R * (0.55 - k * 0.13)); const c = disc(rr, (k + Math.floor(t * 16)) % 2 ? "#ffd23f" : "#c89a2a"); b.drawImage(c, Math.round(hx + ca * d - rr), Math.round(hy + sa * d - rr)); }
    }
    // a ninja mask goes under the eyes
    const face = ca >= 0 ? 1 : -1;
    const hat = hatSprite(H, R);
    const drawHat = () => {
      if (H.hat === "bubble") { b.globalAlpha = 0.85; const rg = ring(R + 1.5, R + 2.5, "#bfe8ff"); b.drawImage(rg, Math.round(hx - rg.width / 2), Math.round(hy - rg.height / 2)); b.globalAlpha = 1; b.fillStyle = "#ffffff"; b.fillRect(Math.round(hx - R * 0.6), Math.round(hy - R * 0.85), 2, 1); b.fillStyle = "#9aa4b4"; b.fillRect(hx, Math.round(hy - R - 6), 1, 4); b.drawImage(disc(1.5, "#ff5a7a"), hx - 1, Math.round(hy - R - 8)); return; }
      if (!hat) return;
      b.save(); b.translate(hx, Math.round(hy - R * (H.hat === "mask" ? 0.05 : 0.55)));
      if (face < 0) b.scale(-1, 1);
      b.drawImage(hat, -Math.round(hat.width / 2), -hat.height + 1);
      b.restore();
    };
    if (H.hat === "mask") drawHat();
    // googly eyes: a pair, shifted toward where the worm is heading
    const re = Math.max(1.5, R * 0.36), rp = Math.max(1, re * 0.55);
    const ex = hx + ca * R * 0.32, ey = hy + sa * R * 0.3 - R * 0.18;
    const blink = s.blinkT < 0;
    for (const side of [-1, 1]) {
      const x = ex + side * R * 0.42;
      if (blink) { b.fillStyle = H.outline; b.fillRect(Math.round(x - re), Math.round(ey), Math.round(re * 2), 1); continue; }
      const e = eyeSprite(H, re);
      b.drawImage(e, Math.round(x - e.width / 2), Math.round(ey - e.height / 2));
      const p = pupilSprite(H, rp);
      b.drawImage(p, Math.round(x + ca * re * 0.4 - p.width / 2), Math.round(ey + sa * re * 0.4 - p.height / 2));
    }
    if (s.boss && s.boss.stun > 0) { const st = textSprite("@@", "#ffd23f", 1, "", false); b.drawImage(st, Math.round(hx - st.width / 2), Math.round(hy - R * 2.2)); }
    // the mouth (open while eating or digging)
    if (s.eatT > 0 || (s.digging > 0.6 && Math.floor(t * 8) % 2 === 0)) { const m = disc(Math.max(1, R * 0.28), "#2a0a14"); b.drawImage(m, Math.round(hx + ca * R * 0.72 - m.width / 2), Math.round(hy + sa * R * 0.72 + R * 0.12 - m.height / 2)); }
    if (H.hat !== "mask") drawHat();
    // shield bubble
    if (s.power.shield > 0) { b.globalAlpha = 0.5 + Math.sin(t * 8) * 0.2; const rg = ring(R + 3, R + 4, "#7af0ff"); b.drawImage(rg, Math.round(hx - rg.width / 2), Math.round(hy - rg.height / 2)); }
    b.globalAlpha = 1;
  }

  private lights(w: World, left: number, top: number, z: number, t: number) {
    const l = this.l, T = w.T, L = this.land, S = this.skyL;
    // the light layer is half size (cheaper, and its dithered edges come out chunkier, like the rest of the pixel art)
    l.setTransform(0.5, 0, 0, 0.5, 0, 0);
    l.globalCompositeOperation = "source-over";
    l.clearRect(0, 0, this.bw, this.bh);
    // darkness by depth (a gradient over the screen)
    const darkMod = w.def.mods.includes("dark") ? 0.1 : 0;
    const skyA = S.night || S.id === "moon" ? 0.28 : 0;
    const surf = T.surfMin;
    const alphaAt = (y: number) => (y < surf ? skyA : clamp((S.night ? 0.3 : 0.14) + ((y - surf) / w.H) * 0.5 + darkMod, 0, 0.78));
    const g = l.createLinearGradient(0, 0, 0, this.bh);
    const dark = mix("#05030a", L.back[1], 0.35);
    const [dr, dg, db] = [parseInt(dark.slice(1, 3), 16), parseInt(dark.slice(3, 5), 16), parseInt(dark.slice(5, 7), 16)];
    for (let i = 0; i <= 6; i++) {
      const y = top + (i / 6) * (this.bh / z);
      g.addColorStop(i / 6, `rgba(${dr},${dg},${db},${alphaAt(y).toFixed(3)})`);
    }
    if (surf > top && surf < top + this.bh / z) {
      const f = (surf - top) * z / this.bh;
      g.addColorStop(clamp(f - 0.001, 0, 1), `rgba(${dr},${dg},${db},${skyA})`);
      g.addColorStop(clamp(f + 0.02, 0, 1), `rgba(${dr},${dg},${db},${alphaAt(surf + 1).toFixed(3)})`);
    }
    l.fillStyle = g;
    l.fillRect(0, 0, this.bw, this.bh);
    l.globalCompositeOperation = "destination-out";
    const put = (x: number, y: number, r: number) => {
      const X = (x - left) * z, Y = (y - top) * z, R = r * z;
      if (X < -R || Y < -R || X > this.bw + R || Y > this.bh + R) return;
      l.drawImage(this.lightSpr, Math.round(X - R), Math.round(Y - R), Math.round(R * 2), Math.round(R * 2));
    };
    const P = w.player;
    if (P.alive) put(P.x, P.y, (P.hero.perk === "lamp" || P.hero.perk === "royal" ? 150 : 115) + (P.power.zoom > 0 ? 40 : 0));
    for (const s of w.worms) if (s.alive && !s.player) put(s.x, s.y, s.boss ? 80 : 34);
    for (const gl of T.glows) put(gl.x, gl.y, gl.r);
    let nf = 0;
    for (let i = 0; i < w.food.length && nf < 36; i++) { const f = w.food[i]; if (f.kind !== 1 && (f.v >= 2 || i % 2 === 0) && f.x > left && f.x < left + this.bw / z && f.y > top && f.y < top + this.bh / z) { put(f.x, f.y, f.v >= 2 ? 18 : 14); nf++; } }
    for (const p of w.picks) put(p.x, p.y, p.kind === "coin" ? 14 : 26);
    for (const c of w.chests) put(c.x, c.y, 34);
    if (w.def.goal === "beacons") w.beacons.forEach((bc, i) => { if (bc.lit || i === w.beaconI) put(bc.x, bc.y, bc.lit ? 60 : 40 + Math.sin(t * 6) * 6); });
    if (w.def.goal === "deep") put(w.core.x, w.core.y, 70 + Math.sin(t * 3) * 8);
    for (const bb of w.babies) if (!bb.saved) put(bb.x, bb.y, 24);
    if (w.floodOn) for (let x = left - 40; x < left + this.bw / z + 40; x += 50) put(x, w.floodY, 70);
    for (const c of w.critters) if (c.alive && (S.critter === "firefly" || S.night)) put(c.x, c.y, 18);
    l.globalCompositeOperation = "source-over";
    this.b.drawImage(this.light, 0, 0, this.light.width * 2, this.light.height * 2);
  }

  private edgeArrow(x: number, y: number, col: string, left: number, top: number, z: number, t: number) {
    const X = (x - left) * z, Y = (y - top) * z;
    const m = 16;
    if (X > m && Y > m && X < this.bw - m && Y < this.bh - m) return;
    const cx = this.bw / 2, cy = this.bh / 2;
    const a = Math.atan2(Y - cy, X - cx);
    const k = Math.min((cx - m) / Math.max(0.001, Math.abs(Math.cos(a))), (cy - m) / Math.max(0.001, Math.abs(Math.sin(a))));
    const px = cx + Math.cos(a) * k, py = cy + Math.sin(a) * k;
    const b = this.b;
    b.save(); b.translate(Math.round(px), Math.round(py)); b.rotate(a);
    const bob = Math.round(Math.sin(t * 8) * 1.5);
    b.fillStyle = "#140c24";
    for (let i = 0; i < 8; i++) b.fillRect(bob - 5 + i - 1, -(8 - i) / 2 - 1, 1, 8 - i + 2);
    b.fillStyle = col;
    for (let i = 0; i < 7; i++) b.fillRect(bob - 4 + i, -(7 - i) / 2, 1, 7 - i);
    b.restore();
  }
  private drawBanner(bn: Banner) {
    const b = this.b;
    const k = bn.t < 0.35 ? bn.t / 0.35 : bn.t > bn.dur - 0.4 ? Math.max(0, (bn.dur - bn.t) / 0.4) : 1;
    if (k <= 0) return;
    const big = this.bw < 240 ? 1 : 2;
    const tSpr = textSprite(bn.title, bn.color, big + (bn.kind === "clear" ? 1 : 0));
    const lines = [bn.sub2, bn.sub].filter((x): x is string => !!x).map((x, i) => textSprite(x, i === 0 && bn.sub2 ? bn.color : "#ffffff", 1));
    const cy = Math.round(this.bh * (bn.kind === "clear" ? 0.34 : 0.28));
    const slide = Math.round((1 - k) * -30);
    const fit = (w: number, h: number) => { const m = Math.min(1, (this.bw - 10) / w); return [w * m, h * m]; };
    const sc = bn.kind === "clear" && bn.t < 0.5 ? 1 + (0.5 - bn.t) * 0.6 : 1;
    const [tw, th] = fit(tSpr.width * sc, tSpr.height * sc);
    let bandH = th + 12;
    const sizes = lines.map((l) => fit(l.width, l.height));
    for (const [, h] of sizes) bandH += h + 3;
    b.globalAlpha = 0.66 * k; b.fillStyle = "#140c24";
    b.fillRect(0, cy - 6, this.bw, bandH);
    b.globalAlpha = k; b.fillStyle = bn.color; b.fillRect(0, cy - 6, this.bw, 1); b.fillRect(0, cy - 6 + bandH - 1, this.bw, 1);
    b.drawImage(tSpr, Math.round(this.bw / 2 - tw / 2 + slide), cy, Math.round(tw), Math.round(th));
    let y = cy + th + 4;
    lines.forEach((l, i) => { const [w, h] = sizes[i]; b.drawImage(l, Math.round(this.bw / 2 - w / 2 - slide), Math.round(y), Math.round(w), Math.round(h)); y += h + 3; });
    b.globalAlpha = 1;
  }

  /** a hero's portrait for the menus: the worm in an S curve with its hat */
  static portrait(i: number, r = 6): Px {
    const H: Hero = HEROES[i];
    const W = Math.round(r * 13), Hh = Math.round(r * 7.5);
    const c = canvas(W, Hh), x = c.getContext("2d")!;
    x.imageSmoothingEnabled = false;
    const n = 26;
    const pts: [number, number][] = [];
    for (let k = 0; k < n; k++) { const f = k / (n - 1); pts.push([W - r * 2.2 - f * (W - r * 3.6), Hh * 0.6 + Math.sin(f * Math.PI * 1.6 + 0.4) * r * 1.6]); }
    for (let k = n - 1; k >= 1; k--) {
      const f = k / n, rr = r * (f > 0.68 ? 1 - (f - 0.68) * 1.45 : 1);
      const s = segSprite(H, rr, segVariant(H.pattern, k, f));
      x.drawImage(s, Math.round(pts[k][0] - s.width / 2), Math.round(pts[k][1] - s.height / 2));
    }
    const R = r * 1.22, [hx, hy] = pts[0];
    const hs = headSprite(H, R);
    x.drawImage(hs, Math.round(hx - hs.width / 2), Math.round(hy - hs.height / 2));
    if (H.hat === "drill") for (let k = 0; k < 4; k++) { const d = R * (0.95 + k * 0.32), rr = Math.max(1, R * (0.55 - k * 0.13)); const dd = disc(rr, k % 2 ? "#ffd23f" : "#c89a2a"); x.drawImage(dd, Math.round(hx + d - rr), Math.round(hy - rr)); }
    const hat = hatSprite(H, R);
    const re = R * 0.36;
    const putHat = () => { if (H.hat === "bubble") { x.drawImage(ring(R + 1.5, R + 2.5, "#bfe8ff"), Math.round(hx - R - 2.5), Math.round(hy - R - 2.5)); x.fillStyle = "#9aa4b4"; x.fillRect(Math.round(hx), Math.round(hy - R - 6), 1, 4); x.drawImage(disc(1.5, "#ff5a7a"), Math.round(hx - 1), Math.round(hy - R - 8)); return; } if (hat) x.drawImage(hat, Math.round(hx - hat.width / 2), Math.round(hy - R * (H.hat === "mask" ? 0.05 : 0.55) - hat.height + 1)); };
    if (H.hat === "mask") putHat();
    for (const side of [-1, 1]) {
      const e = eyeSprite(H, re), ex = hx + R * 0.32 + side * R * 0.42, ey = hy - R * 0.18;
      x.drawImage(e, Math.round(ex - e.width / 2), Math.round(ey - e.height / 2));
      const p = pupilSprite(H, re * 0.55);
      x.drawImage(p, Math.round(ex + re * 0.4 - p.width / 2), Math.round(ey - p.height / 2));
    }
    const m = disc(Math.max(1, R * 0.26), "#2a0a14"); x.drawImage(m, Math.round(hx + R * 0.7 - m.width / 2), Math.round(hy + R * 0.2));
    if (H.hat !== "mask") putHat();
    return c;
  }
}

// ---------------------------------------------------------------- scenery and textures (made once per stage)
let crownC: Px | null = null;
function crownIcon(): Px {
  if (crownC) return crownC;
  const c = (crownC = canvas(11, 8)), g = c.getContext("2d")!;
  g.fillStyle = "#5a3a04"; g.fillRect(0, 2, 11, 6);
  g.fillStyle = "#ffd23f"; g.fillRect(1, 3, 9, 4); g.fillRect(1, 1, 1, 2); g.fillRect(5, 0, 1, 3); g.fillRect(9, 1, 1, 2);
  g.fillStyle = "#ff3a5a"; g.fillRect(5, 4, 1, 1);
  return c;
}

/** a tileable strip of scenery (512 wide), ground at the bottom */
function scenery(kind: Scenery, col: string, w: number, h: number, seed: number, S: Land): Px {
  const c = canvas(w, h), g = c.getContext("2d")!;
  const r = new Rng(seed);
  const hi = shade(col, 0.12), lo = shade(col, -0.12);
  g.fillStyle = col;
  const ridge = (amp: number, base: number, f1: number, f2: number) => { for (let x = 0; x < w; x++) { const y = base - (Math.sin((x / w) * Math.PI * 2 * f1 + seed) * 0.5 + 0.5) * amp - (Math.sin((x / w) * Math.PI * 2 * f2 + seed * 0.3) * 0.5 + 0.5) * amp * 0.4; g.fillStyle = col; g.fillRect(x, Math.round(y), 1, h - Math.round(y)); g.fillStyle = hi; g.fillRect(x, Math.round(y), 1, 1); } };
  const tri = (cx: number, base: number, hw: number, ht: number, cap?: string) => { for (let y = 0; y < ht; y++) { const ww = Math.round((y / ht) * hw); g.fillStyle = cap && y < ht * 0.25 ? cap : col; g.fillRect(cx - ww, base - ht + y, ww * 2 + 1, 1); g.fillStyle = lo; g.fillRect(cx + Math.round(ww * 0.4), base - ht + y, Math.max(0, ww - Math.round(ww * 0.4)), 1); } };
  const blob = (cx: number, cy: number, rr: number) => { g.drawImage(disc(rr, col), Math.round(cx - rr), Math.round(cy - rr)); g.drawImage(disc(Math.max(1, rr * 0.5), hi), Math.round(cx - rr * 0.7), Math.round(cy - rr * 0.75)); };
  const wrap = (fn: (x: number) => void, x: number) => { fn(x); if (x < 40) fn(x + w); if (x > w - 40) fn(x - w); };
  switch (kind) {
    case "hills": ridge(h * 0.55, h, 2, 5); break;
    case "dunes": ridge(h * 0.45, h, 1, 3); break;
    case "sea": g.fillStyle = col; g.fillRect(0, h - 26, w, 26); g.fillStyle = hi; for (let x = 0; x < w; x += 6) g.fillRect(x + (r.int(0, 3)), h - 26 + r.int(2, 22), 3, 1); break;
    case "mountains": case "volcano": case "pines": case "spires": case "pyramids": {
      if (kind === "pines") ridge(h * 0.2, h, 3, 7);
      const n = kind === "volcano" ? 2 : kind === "spires" ? 9 : kind === "pyramids" ? 3 : kind === "pines" ? 26 : 5;
      for (let i = 0; i < n; i++) {
        const cx = Math.round(((i + r.next() * 0.6) / n) * w), ht = kind === "spires" ? r.range(h * 0.4, h * 0.95) : kind === "pines" ? r.range(h * 0.25, h * 0.5) : r.range(h * 0.5, h * 0.95);
        const hw = kind === "spires" ? 5 : kind === "pines" ? 7 : kind === "pyramids" ? ht * 0.9 : ht * 0.8;
        wrap((x) => tri(x, h, hw, ht, kind === "mountains" && (S.id === "tundra" || S.id === "crystal") ? "#ffffff" : undefined), cx);
        if (kind === "volcano") wrap((x) => { g.fillStyle = "#ff7a2a"; g.fillRect(x - 3, h - ht, 7, 2); g.fillStyle = "rgba(60,40,50,0.5)"; for (let k = 0; k < 6; k++) g.drawImage(disc(5 + k * 2, "#4a3a44"), x - 5 - k * 2 + k * 4, h - ht - 10 - k * 9); }, cx);
      }
      break;
    }
    case "city": case "blocks": case "temples": case "ruins": {
      ridge(6, h, 2, 4);
      let x = 0;
      while (x < w) {
        const bw = kind === "blocks" ? r.int(14, 26) : r.int(10, 30), bh = kind === "temples" ? r.range(h * 0.3, h * 0.7) : r.range(h * 0.25, h * 0.85);
        if (kind === "temples") { for (let s = 0; s < 4; s++) { g.fillStyle = s % 2 ? hi : col; g.fillRect(x + s * 3, h - bh + (s * bh) / 4, bw * 2 - s * 6, bh - (s * bh) / 4); } x += bw * 2 + r.int(10, 40); continue; }
        if (kind === "ruins") { g.fillStyle = col; g.fillRect(x, h - bh, 6, bh); g.fillRect(x + bw, h - bh * 0.7, 6, bh * 0.7); if (r.chance(0.5)) g.fillRect(x - 2, h - bh, bw + 10, 4); x += bw + r.int(16, 40); continue; }
        g.fillStyle = kind === "blocks" ? [S.hills[0], S.hills[1], S.hills[2]][r.int(0, 2)] : col;
        g.fillRect(x, Math.round(h - bh), bw, Math.round(bh));
        if (kind === "city") for (let wy = h - bh + 4; wy < h - 4; wy += 5) for (let wx = x + 3; wx < x + bw - 3; wx += 4) if (r.chance(0.45)) { g.fillStyle = r.chance(0.5) ? "#ff4ad8" : "#ffe07a"; g.fillRect(wx, Math.round(wy), 1, 2); }
        if (kind === "blocks") { g.fillStyle = "rgba(255,255,255,0.35)"; g.fillRect(x, Math.round(h - bh), bw, 2); }
        x += bw + r.int(0, 8);
      }
      break;
    }
    case "trees": case "shrooms": case "candy": case "reef": case "ferns": case "graves": {
      ridge(h * 0.18, h, 2, 6);
      const n = kind === "graves" ? 14 : 18;
      for (let i = 0; i < n; i++) {
        const cx = ((i + r.next() * 0.7) / n) * w, ht = r.range(h * 0.3, h * 0.75), rr = r.range(9, 18);
        wrap((x) => {
          if (kind === "graves") { g.fillStyle = col; g.fillRect(Math.round(x - 4), Math.round(h - 18), 9, 14); g.drawImage(disc(4.5, col), Math.round(x - 4.5), Math.round(h - 22)); if (r.chance(0.3)) { g.fillRect(Math.round(x + 14), Math.round(h - ht), 2, ht); g.fillRect(Math.round(x + 9), Math.round(h - ht * 0.7), 12, 2); } return; }
          g.fillStyle = col; g.fillRect(Math.round(x - 1.5), Math.round(h - ht), 3, ht);
          if (kind === "ferns") { for (let k = 0; k < 6; k++) { const a = -Math.PI / 2 + (k - 2.5) * 0.4; for (let s = 0; s < rr * 1.3; s++) g.fillRect(Math.round(x + Math.cos(a) * s), Math.round(h - ht + Math.sin(a) * s + (s * s) / 40), 2, 2); } return; }
          if (kind === "shrooms") { for (let y = 0; y < rr; y++) { const ww = Math.round(Math.sqrt(Math.max(0, rr * rr - (rr - y) ** 2))); g.fillStyle = y < 2 ? hi : col; g.fillRect(Math.round(x - ww), Math.round(h - ht - rr + y), ww * 2, 1); } return; }
          if (kind === "candy") { g.fillStyle = "#ffffff"; g.fillRect(Math.round(x - 1), Math.round(h - ht), 2, ht); g.drawImage(disc(rr * 0.7, col), Math.round(x - rr * 0.7), Math.round(h - ht - rr * 0.7)); g.drawImage(ring(rr * 0.25, rr * 0.4, hi), Math.round(x - rr * 0.4), Math.round(h - ht - rr * 0.4)); return; }
          blob(x, h - ht, rr); blob(x - rr * 0.6, h - ht + rr * 0.4, rr * 0.7); blob(x + rr * 0.6, h - ht + rr * 0.4, rr * 0.7);
        }, cx);
      }
      break;
    }
    case "islands": {
      for (let i = 0; i < 4; i++) {
        const cx = ((i + r.next() * 0.5) / 4) * w, cy = r.range(h * 0.2, h * 0.6), rw = r.range(18, 40);
        wrap((x) => { for (let y = 0; y < rw * 0.6; y++) { const ww = Math.round(rw * (1 - y / (rw * 0.6))); g.fillStyle = y < 3 ? hi : col; g.fillRect(Math.round(x - ww), Math.round(cy + y), ww * 2, 1); } blob(x - rw * 0.3, cy - 6, 8); blob(x + rw * 0.4, cy - 4, 6); }, cx);
      }
      ridge(h * 0.12, h, 2, 5);
      break;
    }
    case "craters": {
      ridge(h * 0.25, h, 1, 4);
      for (let i = 0; i < 6; i++) { const cx = r.range(0, w), rw = r.range(8, 20); g.fillStyle = lo; g.fillRect(Math.round(cx - rw), Math.round(h - h * 0.12), Math.round(rw * 2), 2); }
      break;
    }
  }
  return c;
}

/** the back wall of the earth: a tile of dark stones, cracks, roots and old bones */
function backTile(L: Land, seed: number): Px {
  const s = 128, c = canvas(s, s), g = c.getContext("2d")!;
  const r = new Rng(seed);
  const [base, dark, light] = L.back;
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  const wrapDraw = (img: Px, x: number, y: number) => { for (const dx of [0, -s, s]) for (const dy of [0, -s, s]) g.drawImage(img, Math.round(x + dx), Math.round(y + dy)); };
  for (let i = 0; i < 26; i++) { const rr = r.range(3, 9); const st = canvas(rr * 2 + 2, rr * 2 + 2), sg = st.getContext("2d")!; sg.drawImage(disc(rr + 1, dark), 0, 0); sg.drawImage(disc(rr, mix(base, light, r.range(0.15, 0.5))), 1, 1); sg.drawImage(disc(Math.max(1, rr * 0.4), mix(base, light, 0.7)), rr * 0.5, rr * 0.4); wrapDraw(st, r.range(0, s), r.range(0, s)); }
  g.fillStyle = dark;
  for (let i = 0; i < 9; i++) { let x = r.range(0, s), y = r.range(0, s); for (let k = 0; k < 18; k++) { g.fillRect(Math.round(x) % s, Math.round(y) % s, 1, 1); x += r.range(-1, 1.6); y += r.range(0.2, 1.4); } }
  for (let i = 0; i < 90; i++) { g.fillStyle = r.chance(0.5) ? dark : light; g.fillRect(r.int(0, s - 1), r.int(0, s - 1), 1, 1); }
  return c;
}

function cloudSprite(S: Land, i: number): Px {
  const w = 40 + i * 12, h = 16 + i * 3;
  const c = canvas(w, h), g = c.getContext("2d")!;
  const col = S.night ? mix(S.sky[1], "#ffffff", 0.18) : S.id === "magma" || S.id === "dragon" ? mix(S.sky[1], "#3a2a2a", 0.5) : "#ffffff";
  const sh = S.night ? mix(S.sky[1], "#000000", 0.2) : shade(mix(col, S.sky[1], 0.35), -0.05);
  const bl = [[w * 0.3, h * 0.62, h * 0.38], [w * 0.52, h * 0.45, h * 0.46], [w * 0.72, h * 0.62, h * 0.36], [w * 0.15, h * 0.75, h * 0.24], [w * 0.88, h * 0.78, h * 0.22]];
  for (const [x, y, r] of bl) g.drawImage(disc(r, sh), Math.round(x - r), Math.round(y - r + 1));
  for (const [x, y, r] of bl) g.drawImage(disc(r * 0.92, col), Math.round(x - r * 0.92), Math.round(y - r * 0.92 - 1));
  g.fillStyle = sh; g.fillRect(Math.round(w * 0.12), Math.round(h * 0.86), Math.round(w * 0.78), 2);
  return c;
}
