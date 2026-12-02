// Moonblade Ninja — the ground and everything standing on it. The level is painted in 256-pixel chunks the first time
// the camera nears them (and forgotten when it's long gone): each land's own earth, bricks, rock, snow, roof tiles,
// planks, steel panels or crystal, a lit top edge with grass blades, snow or moss, darker the deeper underground, an
// outline on every open edge; one-way platforms of bamboo poles, planks, roof tiles, girders, rope bridges, stone slabs,
// crystal or ice; spike beds of bamboo stakes, iron, crystal, ice or bone; and the props behind and in front (stone
// lanterns, torii, shrines, jizo statues, bamboo, houses with lit shoji, banners, pines, cherry and maple trees,
// barrels, neon signs, temple bells, graves, crystals and mine carts).
import { Pix, C, blend } from "./pix";
import { finish } from "./rig";
import { T, SOLID, ONEWAY, SPIKE, type Level } from "./level";
import type { Prop, World } from "./worlds";
import { canvas, ctx2d, dither, hash2, mix, shade } from "./util";

export const CH = 256;
const OUTL = C("#0b0912");
interface Spr { img: HTMLCanvasElement; ox: number; oy: number }

export class TileArt {
  private cache = new Map<number, { img: HTMLCanvasElement; used: number }>();
  private props = new Map<string, Spr>();
  private tmp = new Pix(CH, CH);
  private tick = 0;
  private colors: Record<string, number>;
  constructor(private lv: Level, private w: World) {
    const g = w;
    this.colors = {
      top: C(g.top), topL: C(shade(g.top, 0.3)), topD: C(shade(g.top, -0.25)), body: C(g.body), body2: C(g.body2), edge: C(g.edge),
      bodyL: C(shade(g.body, 0.12)), bodyD: C(shade(g.body, -0.2)),
    };
  }
  t(c: number, r: number) { const L = this.lv; return c < 0 || c >= L.cols ? SOLID : r < 0 ? 0 : r >= L.rows ? SOLID : L.grid[r * L.cols + c]; }
  solid(c: number, r: number) { return this.t(c, r) === SOLID; }

  /** the chunk at (cx, cy) in chunk units, painted on first use */
  chunk(cx: number, cy: number): HTMLCanvasElement {
    const key = cy * 4096 + cx, hit = this.cache.get(key);
    this.tick++;
    if (hit) { hit.used = this.tick; return hit.img; }
    if (this.cache.size > 26) {
      let old = -1, oldT = Infinity;
      for (const [k, v] of this.cache) if (v.used < oldT) { oldT = v.used; old = k; }
      const v = this.cache.get(old)!; this.cache.delete(old);
      return this.paintChunk(cx, cy, key, v.img);
    }
    return this.paintChunk(cx, cy, key, canvas(CH, CH));
  }
  clearCache() { this.cache.clear(); }

  private paintChunk(cx: number, cy: number, key: number, img: HTMLCanvasElement) {
    const x = ctx2d(img); x.clearRect(0, 0, CH, CH);
    const X0 = cx * CH, Y0 = cy * CH;
    // props behind the ground
    for (const p of this.lv.props) if (p.back && p.x > X0 - 80 && p.x < X0 + CH + 80) { const s = this.prop(p.kind, p.v, true); x.drawImage(s.img, Math.round(p.x - X0 - s.ox), Math.round(p.y - Y0 - s.oy)); }
    const px = this.tmp; px.clear();
    const c0 = Math.floor(X0 / T), r0 = Math.floor(Y0 / T), n = CH / T;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const c = c0 + i, r = r0 + j, v = this.t(c, r);
      if (v === SOLID) this.solidTile(px, c, r, i * T, j * T);
      else if (v === ONEWAY) this.platTile(px, c, r, i * T, j * T);
      else if (v === SPIKE) this.spikeTile(px, c, i * T, j * T);
      if (v !== SOLID && this.solid(c, r + 1) && this.t(c, r + 1) === SOLID) this.blades(px, c, i * T, j * T);
    }
    const tc = px.toCanvas(); x.drawImage(tc, 0, 0);
    for (const p of this.lv.props) if (!p.back && p.x > X0 - 60 && p.x < X0 + CH + 60) { const s = this.prop(p.kind, p.v, false); x.drawImage(s.img, Math.round(p.x - X0 - s.ox), Math.round(p.y - Y0 - s.oy)); }
    this.cache.set(key, { img, used: this.tick });
    return img;
  }

  private solidTile(px: Pix, c: number, r: number, ox: number, oy: number) {
    const k = this.colors, g = this.w.ground;
    const up = !this.solid(c, r - 1), dn = !this.solid(c, r + 1), lf = !this.solid(c - 1, r), rt = !this.solid(c + 1, r);
    let depth = 0; for (let d = 1; d <= 5; d++) { if (this.solid(c, r - d)) depth++; else break; }
    const dark = Math.min(0.62, depth * 0.13);
    for (let ly = 0; ly < T; ly++) for (let lx = 0; lx < T; lx++) {
      const wx = c * T + lx, wy = r * T + ly;
      let col = k.body;
      switch (g) {
        case "stone": case "tiles": { const row = wy >> 3, off = (row & 1) * 8, bx = (wx + off) >> 4; col = (wy & 7) === 0 || ((wx + off) & 15) === 0 ? k.body2 : hash2(bx, row) < 0.3 ? k.bodyL : k.body; break; }
        case "wood": col = wy % 6 === 0 ? k.body2 : ((wx + (wy / 6 | 0) * 7) % 23 === 0 ? k.bodyD : hash2(wx >> 3, wy) < 0.08 ? k.bodyL : k.body); break;
        case "metal": col = (wx & 15) === 0 || (wy & 15) === 0 ? k.body2 : ((wx & 15) === 2 && (wy & 15) === 2) || ((wx & 15) === 13 && (wy & 15) === 2) ? k.bodyL : k.body; break;
        case "rock": col = hash2(wx >> 2, wy >> 2) < 0.3 ? k.body2 : hash2(wx >> 3, wy >> 3) < 0.15 ? k.bodyL : k.body; break;
        case "crystal": col = ((wx + wy) % 11 === 0) ? k.bodyL : ((wx - wy) % 13 === 0 ? k.body2 : k.body); break;
        default: { const h = hash2(wx, wy * 3); col = h < 0.06 ? k.body2 : h < 0.085 ? k.bodyL : k.body; }
      }
      if (up) {
        const band = (g === "snow" ? 5 : g === "stone" || g === "tiles" || g === "metal" ? 3 : 4) + (hash2(wx, 1) < 0.4 ? 1 : 0);
        if (ly < band) col = ly === 0 ? k.topL : ly === band - 1 && g !== "snow" ? k.topD : k.top;
        else if (ly === band && hash2(wx, 2) < 0.5) col = k.topD;
      }
      if (dark > 0 && !(up && ly < 6)) { const lv = dark * (0.6 + ly / 40); if (dither(wx, wy) < lv * 1.6) col = blend(col, k.edge, Math.min(0.85, lv)); }
      if ((lf && lx === 0) || (rt && lx === T - 1) || (dn && ly === T - 1)) col = OUTL;
      else if ((lf && lx === 1) || (rt && lx === T - 2) || (dn && ly === T - 2)) col = blend(col, k.edge, 0.55);
      px.set(ox + lx, oy + ly, col);
    }
  }
  private blades(px: Pix, c: number, ox: number, oy: number) {
    const g = this.w.ground, k = this.colors;
    if (g === "stone" || g === "metal" || g === "tiles" || g === "wood") return;
    for (let lx = 0; lx < T; lx++) {
      const wx = c * T + lx, h = hash2(wx, 9);
      if (h > (g === "snow" ? 0.25 : 0.42)) continue;
      const len = 1 + Math.floor(hash2(wx, 11) * (g === "snow" ? 2 : g === "crystal" ? 3 : 4));
      for (let k2 = 0; k2 < len; k2++) px.set(ox + lx, oy + T - 1 - k2, k2 === len - 1 ? k.topL : k.top);
    }
  }
  private platTile(px: Pix, c: number, r: number, ox: number, oy: number) {
    const s = this.w.plat;
    const base = s === "bamboo" ? "#8aa84a" : s === "wood" || s === "rope" ? "#8a5a34" : s === "tile" ? "#3a4a5a" : s === "metal" ? "#6a6a80" : s === "stone" ? "#7a7068" : s === "crystal" ? "#7a5ad8" : "#a8d8f0";
    const b = C(base), l = C(shade(base, 0.3)), d = C(shade(base, -0.35));
    const h = s === "tile" ? 6 : 5;
    for (let ly = 0; ly < h; ly++) for (let lx = 0; lx < T; lx++) {
      const wx = c * T + lx;
      let col = ly === 0 ? l : ly === h - 1 ? d : b;
      if (s === "bamboo" && (wx % 12 === 0)) col = d;
      if ((s === "wood" || s === "rope") && wx % 8 === 0 && ly > 0) col = d;
      if (s === "tile" && ((wx + (ly > 2 ? 4 : 0)) % 8 === 0)) col = d;
      if (s === "metal" && ly === 2 && wx % 6 === 3) col = d;
      if ((s === "crystal" || s === "ice") && (wx + ly) % 9 === 0) col = l;
      if (lx === 0 && this.t(c - 1, r) !== ONEWAY) col = OUTL;
      if (lx === T - 1 && this.t(c + 1, r) !== ONEWAY) col = OUTL;
      px.set(ox + lx, oy + ly, col);
    }
    for (let lx = 0; lx < T; lx++) px.set(ox + lx, oy + h, OUTL);
    if (s === "bamboo" || s === "rope") for (let lx = 3; lx < T; lx += 8) { px.set(ox + lx, oy + 1, C("#d8c890")); px.set(ox + lx, oy + 2, C("#d8c890")); }
    if (!this.t(c, r + 1) && (c * 7 + r) % 5 === 0) for (let k = 1; k < 7; k++) px.set(ox + 4 + k, oy + h + k, d);
  }
  private spikeTile(px: Pix, c: number, ox: number, oy: number) {
    const s = this.w.spike;
    const base = s === "bamboo" ? "#c8c070" : s === "iron" ? "#8a8a9a" : s === "crystal" ? "#4ae8e0" : s === "ice" ? "#d8f0ff" : "#e8e0c8";
    const b = C(base), l = C(shade(base, 0.4)), d = C(shade(base, -0.4));
    for (let k = 0; k < 4; k++) {
      const x0 = ox + k * 4, ht = 8 + Math.floor(hash2(c * 4 + k, 3) * 4);
      for (let y = 0; y < ht; y++) {
        const w = Math.max(0, Math.round((y / ht) * 2.2));
        for (let dx = -w; dx <= w; dx++) px.set(x0 + 2 + dx, oy + T - ht + y, dx < 0 ? l : dx > 0 ? d : b);
      }
      px.set(x0 + 2, oy + T - ht - 1, OUTL);
    }
  }

  // ---------------------------------------------------------------- props
  prop(kind: Prop, v: number, back: boolean): Spr {
    const key = `${kind}:${v}:${back ? 1 : 0}`;
    let s = this.props.get(key);
    if (!s) { s = paintProp(kind, v, this.w, back); this.props.set(key, s); }
    return s;
  }
}

function paintProp(kind: Prop, v: number, w: World, back: boolean): Spr {
  const W = 72, H = 96, px = new Pix(W, H), ox = W / 2, oy = H - 1;
  const k = (h: string) => C(back ? mix(h, w.layers[w.layers.length - 1].color, 0.45) : h);
  const stone = "#8a8478", wood = "#6a4428", red = "#c8302a";
  switch (kind) {
    case "lantern": { px.rect(ox - 5, oy - 3, 10, 3, k(stone)); px.rect(ox - 2, oy - 12, 4, 9, k(stone)); px.rect(ox - 5, oy - 15, 10, 3, k(stone)); px.rect(ox - 4, oy - 22, 8, 7, k("#6a645a")); px.rect(ox - 2, oy - 20, 4, 4, k("#ffd27a")); px.poly([ox - 7, oy - 22, ox + 7, oy - 22, ox, oy - 28], k(stone)); px.rect(ox - 1, oy - 30, 2, 2, k(stone)); break; }
    case "torii": { const s = 0.8 + v * 0.1, c = k(red); px.rect(ox - 18 * s, oy - 46 * s, 4, 46 * s, c); px.rect(ox + 14 * s, oy - 46 * s, 4, 46 * s, c); px.poly([ox - 26 * s, oy - 48 * s, ox + 26 * s, oy - 48 * s, ox + 23 * s, oy - 43 * s, ox - 23 * s, oy - 43 * s], k("#2a1a1a")); px.poly([ox - 26 * s, oy - 48 * s, ox - 29 * s, oy - 52 * s, ox - 21 * s, oy - 48 * s], k("#2a1a1a")); px.poly([ox + 26 * s, oy - 48 * s, ox + 29 * s, oy - 52 * s, ox + 21 * s, oy - 48 * s], k("#2a1a1a")); px.rect(ox - 21 * s, oy - 38 * s, 42 * s, 3, c); px.rect(ox - 2, oy - 43 * s, 4, 6, c); break; }
    case "shrine": { px.rect(ox - 12, oy - 4, 24, 4, k(stone)); px.rect(ox - 9, oy - 18, 18, 14, k(wood)); px.rect(ox - 6, oy - 15, 12, 9, k("#f2e2b8")); px.poly([ox - 15, oy - 18, ox + 15, oy - 18, ox + 9, oy - 26, ox - 9, oy - 26], k("#3a2a2a")); px.rect(ox - 1, oy - 30, 2, 4, k("#d8a838")); px.rect(ox - 8, oy - 6, 3, 2, k(red)); px.rect(ox + 5, oy - 6, 3, 2, k("#e8e8e8")); break; }
    case "statue": { if (v % 2) { px.ell(ox, oy - 4, 6, 4, k(stone)); px.ell(ox, oy - 11, 5, 6, k(stone)); px.disc(ox, oy - 19, 4, k(stone)); px.rect(ox - 4, oy - 13, 8, 3, k(red)); } else { px.rect(ox - 6, oy - 4, 12, 4, k(stone)); px.ell(ox, oy - 10, 4, 6, k("#a8a090")); px.poly([ox - 3, oy - 15, ox - 2, oy - 21, ox, oy - 16], k("#a8a090")); px.poly([ox + 3, oy - 15, ox + 2, oy - 21, ox, oy - 16], k("#a8a090")); px.rect(ox - 3, oy - 10, 6, 2, k(red)); } break; }
    case "bush": { const g = mix(w.top, "#1a3a1a", 0.35); px.disc(ox - 7, oy - 5, 6, k(g)); px.disc(ox + 6, oy - 5, 6, k(g)); px.disc(ox, oy - 8, 7, k(shade(g, 0.12))); break; }
    case "bamboo": for (let i = 0; i < 3 + v; i++) { const x = ox - 8 + i * 5, h = 50 + ((i * 13 + v * 7) % 30); px.rect(x, oy - h, 3, h, k("#5a8a3a")); for (let y = oy - h + 6; y < oy; y += 12) px.rect(x - 1, y, 5, 1, k("#8ab85a")); px.taper(x + 1, oy - h + 8, x + 10, oy - h + 14, 1.2, 0.2, k("#4a7a2a")); } break;
    case "rock": px.ell(ox, oy - 4, 8 + v, 5 + v * 0.5, k(stone)); px.ell(ox - 2, oy - 6, 4, 2, k(shade(stone, 0.2))); break;
    case "banner": { px.rect(ox - 1, oy - 44, 2, 44, k(wood)); px.rect(ox + 1, oy - 42, 9, 30, k(v % 2 ? red : "#2a3a6a")); px.disc(ox + 5, oy - 30, 3, k("#f2e8d0")); px.rect(ox + 1, oy - 42, 9, 2, k("#1a1a1a")); break; }
    case "house": { px.rect(ox - 26, oy - 26, 52, 26, k("#4a3428")); for (let i = 0; i < 4; i++) px.rect(ox - 22 + i * 12, oy - 22, 9, 16, k(i === 1 || i === 2 ? "#ffd890" : "#e8d8b0")); for (let i = 0; i < 4; i++) { px.rect(ox - 18 + i * 12, oy - 22, 1, 16, k("#4a3428")); px.rect(ox - 22 + i * 12, oy - 15, 9, 1, k("#4a3428")); } px.poly([ox - 32, oy - 26, ox + 32, oy - 26, ox + 22, oy - 40, ox - 22, oy - 40], k("#2a2a34")); px.rect(ox - 32, oy - 27, 64, 2, k("#4a4a5a")); break; }
    case "fence": for (let i = 0; i < 6; i++) px.rect(ox - 14 + i * 5, oy - 12, 2, 12, k(wood)); px.rect(ox - 15, oy - 10, 30, 2, k(wood)); px.rect(ox - 15, oy - 5, 30, 2, k(wood)); break;
    case "barrel": { px.ell(ox, oy - 7, 6, 7, k("#8a5a34")); px.rect(ox - 6, oy - 10, 12, 1, k("#3a2a1a")); px.rect(ox - 6, oy - 4, 12, 1, k("#3a2a1a")); px.rect(ox - 3, oy - 9, 6, 4, k("#f2e8d0")); px.rect(ox - 1, oy - 8, 2, 2, k(red)); break; }
    case "pine": { px.taper(ox, oy, ox + 4, oy - 26, 3, 1.5, k("#4a3020")); for (let i = 0; i < 3; i++) px.ell(ox - 8 + i * 9, oy - 26 - (i % 2) * 6, 10, 4, k(mix("#2a5a3a", w.top, 0.2))); px.ell(ox + 2, oy - 36, 8, 3, k("#3a6a4a")); break; }
    case "sakura": case "maple": { const c = kind === "sakura" ? "#f2a0c8" : "#e8602a"; px.taper(ox, oy, ox - 2, oy - 24, 3, 1.4, k("#3a2420")); px.taper(ox - 1, oy - 18, ox + 9, oy - 28, 1.4, 0.6, k("#3a2420")); for (let i = 0; i < 6; i++) px.disc(ox - 10 + (i % 3) * 10, oy - 30 - Math.floor(i / 3) * 8, 7, k(i % 2 ? c : shade(c, -0.2))); break; }
    case "crystal": { const c = v % 2 ? "#4ae8e0" : "#c84aff"; for (let i = 0; i < 3; i++) px.taper(ox - 4 + i * 4, oy, ox - 6 + i * 6, oy - 10 - i * 4, 2.6, 0.4, k(i === 1 ? shade(c, 0.3) : c)); break; }
    case "cart": { px.rect(ox - 9, oy - 11, 18, 8, k("#5a4a3a")); px.disc(ox - 5, oy - 3, 3, k("#2a2a2a")); px.disc(ox + 5, oy - 3, 3, k("#2a2a2a")); px.ell(ox, oy - 12, 7, 3, k("#7a6a8a")); break; }
    case "sign": { const c = ["#ff4ad8", "#3af0ff", "#ffd23f", "#7cff8a"][v % 4]; px.rect(ox - 1, oy - 30, 2, 30, k("#2a2a34")); px.rect(ox - 6, oy - 32, 12, 18, k("#1a1424")); px.rect(ox - 5, oy - 31, 10, 16, C(c)); for (let i = 0; i < 3; i++) px.rect(ox - 3, oy - 29 + i * 5, 6, 2, C(shade(c, -0.6))); break; }
    case "grave": px.rect(ox - 3, oy - 12, 6, 12, k(stone)); px.rect(ox - 4, oy - 2, 8, 2, k(shade(stone, -0.2))); px.rect(ox - 1, oy - 10, 2, 6, k(shade(stone, -0.3))); break;
    case "bell": { px.rect(ox - 11, oy - 30, 2, 30, k(wood)); px.rect(ox + 9, oy - 30, 2, 30, k(wood)); px.poly([ox - 14, oy - 30, ox + 14, oy - 30, ox + 10, oy - 35, ox - 10, oy - 35], k("#2a2a34")); px.ell(ox, oy - 18, 6, 8, k("#8a6a3a")); px.rect(ox - 6, oy - 12, 12, 2, k("#6a4a2a")); break; }
    case "chain": for (let y = oy - 60; y < oy; y += 4) px.ell(ox + ((y >> 2) & 1), y, 1.6, 2.4, k("#6a6a7a")); px.rect(ox - 3, oy - 62, 6, 3, k("#4a4a5a")); break;
  }
  if (!back) finish(px); else { px.rim(C(mix(w.sky[2], "#ffffff", 0.2)), 0.25); px.outline(C(mix("#0b0912", w.layers[w.layers.length - 1].color, 0.3))); }
  return { img: px.toCanvas(), ox, oy };
}
